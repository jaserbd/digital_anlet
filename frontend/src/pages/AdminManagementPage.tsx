import { MIN_PASSWORD_LENGTH } from '@anlet/shared';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OrganizationDto, Role } from '@anlet/shared';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Paper from '@mui/material/Paper';
import Switch from '@mui/material/Switch';
import { organizationsApi } from '../api/organizationsApi';
import { opCoApi } from '../api/opCoApi';
import { usersApi } from '../api/usersApi';
import { projectsApi } from '../api/projectsApi';
import { questionnaireApi } from '../api/questionnaireApi';
import { ApiError } from '../api/client';
import { PageTabs } from '../components/PageTabs';
import { useViewParam } from '../lib/useViewParam';
import { PageShell } from '../components/PageShell';
import { SectionCard } from '../components/SectionCard';
import { ManageUsersSection } from '../components/ManageUsersSection';
import { ReferenceListSelect } from '../components/ReferenceListSelect';
import { ManageReferenceListSection } from '../components/ManageReferenceListSection';
import { CollapsibleTable } from '../components/CollapsibleTable';
import { ProjectsSection } from '../components/ProjectsSection';
import { EmailDeliverySection } from '../components/EmailDeliverySection';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABELS, assignableRoles } from '../lib/roles';
import { useManageableOrganizations } from '../lib/manageableOrganizations';
import { placementKey, placementLabel, usePlacements } from '../lib/placements';
import { accountEmailOutcomeText, useWelcomeEmailChoice } from '../lib/accountEmails';
import { WelcomeEmailCheckbox } from '../components/WelcomeEmailCheckbox';
import { InlineLoading } from '../components/Loading';

// Management Console (ADMIN.md item 1) — create/delete for Organization, OpCo, and User, on
// its own route separate from /admin's Benchmarking/Organizations views. Delete is blocked
// (not cascaded) server-side whenever the target still has dependents (see
// organizations.service.ts/opcos.service.ts/users.service.ts's *HasDependentsError types) —
// the 409's message is surfaced inline, same ApiError-handling convention every create form
// here already uses.
export function AdminManagementPage() {
  const navigate = useNavigate();
  const [view, setView] = useViewParam();
  return (
    <PageShell title="Management Console" maxWidth={1400}>
      <Button onClick={() => navigate('/admin')} sx={{ mb: 3 }}>
        ← Back to Admin
      </Button>
      <PageTabs
        value={view}
        onChange={setView}
        tabs={[
          { key: 'projects', label: 'Projects', single: true, content: <ProjectsSection /> },
          { key: 'organizations', label: 'Organizations', single: true, content: <ManageOrganizationsSection /> },
          { key: 'natcos', label: 'NatCos', single: true, content: <ManageOpCosSection /> },
          { key: 'users', label: 'Users', single: true, content: <ManageUsersSection /> },
          { key: 'create-user', label: 'Create user', single: true, content: <CreateUserForm /> },
          { key: 'questionnaires', label: 'Questionnaires', single: true, content: <QuestionnaireSettingsSection /> },
          {
            key: 'lists',
            label: 'Lists',
            content: (
              <>
                <ManageReferenceListSection title="Countries" category="COUNTRY" />
                <ManageReferenceListSection title="Working Domains" category="WORKING_DOMAIN" />
                <ManageReferenceListSection title="Designations" category="DESIGNATION" />
              </>
            ),
          },
          { key: 'email', label: 'Email', single: true, content: <EmailDeliverySection /> },
        ]}
      />
    </PageShell>
  );
}

function ManageOrganizationsSection() {
  const queryClient = useQueryClient();
  const orgsQuery = useQuery({ queryKey: ['organizations'], queryFn: organizationsApi.list });
  const [name, setName] = useState('');
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [rowMessage, setRowMessage] = useState<{ id: string; text: string } | null>(null);

  const createOrg = useMutation({
    mutationFn: () => organizationsApi.create(name),
    onSuccess: (org) => {
      setMessage({ kind: 'success', text: `Created organization "${org.name}"` });
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
    },
    onError: (err) => {
      setMessage({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to create organization',
      });
    },
  });

  const deleteOrg = useMutation({
    mutationFn: (id: string) => organizationsApi.delete(id),
    onSuccess: () => {
      setRowMessage(null);
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
    },
    onError: (err, id) => {
      setRowMessage({
        id,
        text: err instanceof ApiError ? err.message : 'Failed to delete organization',
      });
    },
  });

  const setValue = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => organizationsApi.setValueEnabled(id, enabled),
    onSuccess: () => {
      setRowMessage(null);
      return queryClient.invalidateQueries({ queryKey: ['organizations'] });
    },
    onError: (err, { id }) => setRowMessage({ id, text: err instanceof ApiError ? err.message : 'Failed to change the value pilot' }),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    createOrg.mutate();
  }

  function handleDelete(org: OrganizationDto) {
    if (!window.confirm(`Delete organization "${org.name}"? This cannot be undone.`)) return;
    setRowMessage(null);
    deleteOrg.mutate(org.id);
  }

  return (
    <SectionCard title="Organizations">
      <Stack component="form" onSubmit={handleSubmit} direction="row" spacing={1.5} sx={{ mb: 2 }}>
        <TextField
          required
          placeholder="Organization name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          size="small"
        />
        <Button type="submit" variant="contained" disabled={createOrg.isPending}>
          {createOrg.isPending ? 'Creating…' : 'Create'}
        </Button>
      </Stack>
      {message && (
        <Alert severity={message.kind === 'error' ? 'error' : 'success'} sx={{ mb: 2 }}>
          {message.text}
        </Alert>
      )}
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Value (pilot): when it is on, the organization&apos;s Executives and Project Admins see the value calculator, and its users see what
        each level means, without money. Application Admins always see it.
      </Typography>
      <CollapsibleTable forceOpen label="Organizations" count={orgsQuery.data?.length ?? 0}>
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell align="center">Value (pilot)</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {orgsQuery.data?.map((org) => (
                <TableRow key={org.id}>
                  <TableCell>{org.name}</TableCell>
                  <TableCell align="center">
                    <Switch
                      checked={org.valueEnabled}
                      disabled={setValue.isPending}
                      onChange={(_e, enabled) => setValue.mutate({ id: org.id, enabled })}
                      slotProps={{ input: { 'aria-label': `Value pilot for ${org.name}` } }}
                    />
                  </TableCell>
                  <TableCell>
                    <Button
                      size="small"
                      color="error"
                      variant="outlined"
                      disabled={deleteOrg.isPending}
                      onClick={() => handleDelete(org)}
                    >
                      Delete
                    </Button>
                    {rowMessage?.id === org.id && (
                      <Typography component="span" variant="caption" color="error" sx={{ ml: 1 }}>
                        {rowMessage.text}
                      </Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {orgsQuery.data?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3}>No organizations yet.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </CollapsibleTable>
    </SectionCard>
  );
}

// Also rendered on the Project Admin's Manage project page (PROJECTS_PLAN.md), where the only
// manageable organization is preselected.
export function ManageOpCosSection() {
  const queryClient = useQueryClient();
  const orgs = useManageableOrganizations();

  const [selectedOrganizationId, setOrganizationId] = useState('');
  const organizationId =
    selectedOrganizationId || (orgs.fixedOrganization?.id ?? '');
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [rowMessage, setRowMessage] = useState<{ id: string; text: string } | null>(null);

  const opCosQuery = useQuery({
    queryKey: ['opcos', organizationId],
    queryFn: () => opCoApi.list(organizationId),
    enabled: !!organizationId,
  });

  const createOpCo = useMutation({
    mutationFn: () => opCoApi.create({ name, country, organizationId }),
    onSuccess: (opCo) => {
      setMessage({ kind: 'success', text: `Created OpCo "${opCo.name}" (${opCo.country})` });
      setName('');
      setCountry('');
      void queryClient.invalidateQueries({ queryKey: ['opcos', organizationId] });
    },
    onError: (err) => {
      setMessage({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to create OpCo',
      });
    },
  });

  const deleteOpCo = useMutation({
    mutationFn: (id: string) => opCoApi.delete(id),
    onSuccess: () => {
      setRowMessage(null);
      void queryClient.invalidateQueries({ queryKey: ['opcos', organizationId] });
    },
    onError: (err, id) => {
      setRowMessage({ id, text: err instanceof ApiError ? err.message : 'Failed to delete OpCo' });
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    createOpCo.mutate();
  }

  function handleDelete(opCo: { id: string; name: string }) {
    if (!window.confirm(`Delete OpCo "${opCo.name}"? This cannot be undone.`)) return;
    setRowMessage(null);
    deleteOpCo.mutate(opCo.id);
  }

  return (
    <SectionCard title="OpCos">
      <Stack spacing={2} sx={{ maxWidth: 360, mb: 2 }}>
        <TextField
          select
          label="Organization"
          required
          value={organizationId}
          onChange={(e) => setOrganizationId(e.target.value)}
        >
          <MenuItem value="" disabled>
            {orgs.isLoading ? 'Loading…' : 'Select an organization'}
          </MenuItem>
          {orgs.organizations?.map((org) => (
            <MenuItem key={org.id} value={org.id}>
              {org.name}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      {organizationId && (
        <ManageReferenceListSection
          title="NatCo Names for this organization"
          category="NATCO_NAME"
          organizationId={organizationId}
        />
      )}
      <Stack component="form" onSubmit={handleSubmit} spacing={2} sx={{ maxWidth: 360, mb: 2 }}>
        <ReferenceListSelect
          category="NATCO_NAME"
          label="OpCo / NatCo name"
          organizationId={organizationId}
          required
          value={name}
          onChange={setName}
        />
        <ReferenceListSelect category="COUNTRY" required value={country} onChange={setCountry} />
        <Button
          type="submit"
          variant="contained"
          disabled={createOpCo.isPending || !organizationId}
        >
          {createOpCo.isPending ? 'Creating…' : 'Create OpCo'}
        </Button>
      </Stack>
      {message && (
        <Alert severity={message.kind === 'error' ? 'error' : 'success'} sx={{ mb: 2 }}>
          {message.text}
        </Alert>
      )}
      {organizationId && (
        <CollapsibleTable label="OpCos" count={opCosQuery.data?.length ?? 0}>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Country</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {opCosQuery.data?.map((opCo) => (
                  <TableRow key={opCo.id}>
                    <TableCell>{opCo.name}</TableCell>
                    <TableCell>{opCo.country}</TableCell>
                    <TableCell>
                      <Button
                        size="small"
                        color="error"
                        variant="outlined"
                        disabled={deleteOpCo.isPending}
                        onClick={() => handleDelete(opCo)}
                      >
                        Delete
                      </Button>
                      {rowMessage?.id === opCo.id && (
                        <Typography component="span" variant="caption" color="error" sx={{ ml: 1 }}>
                          {rowMessage.text}
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {opCosQuery.data?.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3}>No OpCos for this organization yet.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CollapsibleTable>
      )}
    </SectionCard>
  );
}

// Admin-controlled open/close toggle per (questionnaire, organization) pair (THIRD_REVIEW.md
// item 7 — was a single global toggle; moved here from the main /admin page by ADMIN_2.md
// item 2, alongside the rest of this page's admin-setup actions). While accepting, users in
// that organization can edit and re-submit their responses at any time; once closed, every
// response for that organization locks permanently (matches the app's original behavior),
// independently of every other organization.
export function QuestionnaireSettingsSection() {
  const queryClient = useQueryClient();
  const questionnairesQuery = useQuery({
    queryKey: ['questionnaires'],
    queryFn: questionnaireApi.list,
  });
  const places = usePlacements();
  const [questionnaireCode, setQuestionnaireCode] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  // Open/close is per project + organization (PROJECTS_V2_PLAN.md); a Project Admin's is fixed.
  const placement = places.fixed ?? places.placements?.find((p) => placementKey(p) === selectedKey) ?? null;
  const effectiveCode = questionnaireCode || questionnairesQuery.data?.[0]?.code || '';
  const statusKey = ['accepting-status', effectiveCode, placement && placementKey(placement)];

  const statusQuery = useQuery({
    queryKey: statusKey,
    queryFn: () => questionnaireApi.getAcceptingStatus(effectiveCode, placement!.organizationId, placement!.projectId),
    enabled: !!effectiveCode && !!placement,
  });

  const toggleMutation = useMutation({
    mutationFn: (accepting: boolean) =>
      questionnaireApi.setAcceptingResponses(effectiveCode, placement!.organizationId, accepting, placement!.projectId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: statusKey });
      void queryClient.invalidateQueries({ queryKey: ['questionnaire', effectiveCode] });
    },
  });

  if (questionnairesQuery.isLoading || places.isLoading) {
    return (
      <SectionCard title="Questionnaire settings">
        <InlineLoading />
      </SectionCard>
    );
  }

  return (
    <SectionCard title="Questionnaire settings">
      <Stack spacing={2} sx={{ maxWidth: 420, mb: 2 }}>
        <TextField
          select
          label="Assessment"
          value={effectiveCode}
          onChange={(e) => setQuestionnaireCode(e.target.value)}
        >
          {questionnairesQuery.data?.map((q) => (
            <MenuItem key={q.code} value={q.code}>
              {q.name}
            </MenuItem>
          ))}
        </TextField>
        {!places.fixed && (
          <TextField
            select
            label="Project · Organization"
            value={selectedKey}
            onChange={(e) => setSelectedKey(e.target.value)}
          >
            {places.placements?.map((p) => (
              <MenuItem key={placementKey(p)} value={placementKey(p)}>
                {placementLabel(p)}
              </MenuItem>
            ))}
          </TextField>
        )}
      </Stack>
      {placement && statusQuery.data?.replacedBy && (
        <Typography sx={{ mb: 2 }}>
          <strong>{placementLabel(placement)}</strong> has moved to {statusQuery.data.replacedBy}: this version is
          read-only there, and its results stay visible.
        </Typography>
      )}
      {placement && statusQuery.data && !statusQuery.data.replacedBy && (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2 }}>
          <Typography>
            Status for <strong>{placementLabel(placement)}</strong>:{' '}
            <strong>
              {statusQuery.data.acceptingResponses ? 'Accepting responses' : 'Closed'}
            </strong>
          </Typography>
          <Button
            variant="contained"
            color={statusQuery.data.acceptingResponses ? 'error' : 'primary'}
            disabled={toggleMutation.isPending}
            onClick={() => toggleMutation.mutate(!statusQuery.data!.acceptingResponses)}
          >
            {toggleMutation.isPending
              ? 'Saving…'
              : statusQuery.data.acceptingResponses
                ? 'Close (lock all responses here)'
                : 'Reopen'}
          </Button>
        </Stack>
      )}
      <Typography variant="body2" color="text.secondary">
        Open/close is per project and organization. While accepting, its members can edit and
        re-submit their responses at any time; once closed, every response there locks — other
        projects and organizations are unaffected.
      </Typography>
    </SectionCard>
  );
}

// Same organization name the backend uses for Project Admin candidates (projects.service.ts).
const CONSULTANCY_ORGANIZATION_NAME = 'Detecon';

/** A random 12-character password, like the server-generated temporary ones. */
function randomPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_');
}

export function CreateUserForm() {
  const places = usePlacements();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  // Welcome email with a set-password link (ONBOARDING_SECURITY_PLAN.md Phase 3) — on by default
  // whenever the server sends emails; without it, a password to forward as before.
  const { sendWelcome, setSendWelcome, mailEnabled } = useWelcomeEmailChoice();
  const { user: currentUser } = useAuth();
  const isApplicationAdmin = currentUser?.role === 'ADMIN';
  const [role, setRole] = useState<Role>('NORMAL_USER');
  const [selectedKey, setSelectedKey] = useState('');
  const [adminOfProjectIds, setAdminOfProjectIds] = useState<string[]>([]);
  const placement = places.fixed ?? places.placements?.find((p) => placementKey(p) === selectedKey) ?? null;
  const [message, setMessage] = useState<{ kind: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const projectsQuery = useQuery({ queryKey: ['projects'], queryFn: projectsApi.list, enabled: isApplicationAdmin });

  // New Detecon consultants (and Application Admins) can be made Project Admins right away
  // (ADMIN_DASHBOARD_PLAN.md).
  const canBeProjectAdmin =
    isApplicationAdmin && (role === 'ADMIN' || placement?.organizationName === CONSULTANCY_ORGANIZATION_NAME);

  const createUser = useMutation({
    mutationFn: async () => {
      const result = await usersApi.create({
        email,
        ...(sendWelcome ? { sendWelcomeEmail: true } : { password }),
        role,
        organizationId: placement!.organizationId,
        projectId: role === 'ADMIN' ? null : placement!.projectId,
      });
      const added: string[] = [];
      const failed: string[] = [];
      for (const projectId of canBeProjectAdmin ? adminOfProjectIds : []) {
        const name = projectsQuery.data?.find((p) => p.id === projectId)?.name ?? projectId;
        try {
          await projectsApi.addProjectAdmin(projectId, result.user.id);
          added.push(name);
        } catch (err) {
          failed.push(`${name}${err instanceof ApiError ? ` (${err.message})` : ''}`);
        }
      }
      return { result, added, failed, generatedPassword: !sendWelcome && showPassword ? password : null };
    },
    onSuccess: ({ result, added, failed, generatedPassword }) => {
      const created =
        result.status === 'membership-added'
          ? `"${result.user.email}" already existed — added to ${placementLabel(placement!)} (password unchanged)`
          : `Created user "${result.user.email}"${generatedPassword ? ` with password ${generatedPassword} (to be changed at first login)` : ''}`;
      const admin = added.length > 0 ? `. Project Admin of ${added.join(', ')}` : '';
      const welcome = result.welcomeEmail;
      const welcomeText = welcome
        ? welcome.outcome === 'sent'
          ? '. Welcome email sent with a link to set their password (valid 7 days)'
          : `. ${accountEmailOutcomeText(welcome)} — use "Temporary password" in Existing users instead`
        : '';
      setMessage({
        kind: failed.length > 0 || (welcome && welcome.outcome !== 'sent') ? 'warning' : 'success',
        text: `${created}${admin}${welcomeText}${failed.length > 0 ? `. Not added as Project Admin of ${failed.join(', ')}` : ''}.`,
      });
      setEmail('');
      setPassword('');
      setShowPassword(false);
      setAdminOfProjectIds([]);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['project-admin-candidates'] });
    },
    onError: (err) => {
      setMessage({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to create user',
      });
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    createUser.mutate();
  }

  function handleGenerate() {
    setPassword(randomPassword());
    setShowPassword(true);
  }

  return (
    <SectionCard title="Create user">
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Adds one person to a project and organization (or an organization outside projects, e.g.
        Detecon). An existing email is simply added there. A new person gets a welcome email with a
        link to set their own password — or, without it, a one-time password (Generate) to forward;
        they set their own at first login.
        {isApplicationAdmin && ' A new Detecon consultant can be made Project Admin of projects right away.'}
      </Typography>
      <Stack component="form" onSubmit={handleSubmit} spacing={2} sx={{ maxWidth: 420 }}>
        <TextField
          label="Email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <WelcomeEmailCheckbox checked={sendWelcome} onChange={setSendWelcome} mailEnabled={mailEnabled} />
        {!sendWelcome && (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
            <TextField
              label="Password"
              type={showPassword ? 'text' : 'password'}
              required
              fullWidth
              slotProps={{ htmlInput: { minLength: MIN_PASSWORD_LENGTH, style: showPassword ? { fontFamily: 'monospace' } : undefined } }}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button variant="outlined" onClick={handleGenerate} sx={{ height: 56, flexShrink: 0 }}>
              Generate
            </Button>
            {showPassword && password && (
              <Button
                onClick={() => void navigator.clipboard?.writeText(password).catch(() => undefined)}
                sx={{ height: 56, flexShrink: 0 }}
              >
                Copy
              </Button>
            )}
          </Stack>
        )}
        <TextField
          select
          label="Role"
          value={role}
          onChange={(e) => setRole(e.target.value as typeof role)}
        >
          {assignableRoles({ role: currentUser!.role, isSuperAdmin: !!currentUser?.isSuperAdmin }).map((r) => (
            <MenuItem key={r} value={r}>
              {ROLE_LABELS[r]}
            </MenuItem>
          ))}
        </TextField>
        {places.fixed ? (
          <TextField label="Project · Organization" value={placementLabel(places.fixed)} disabled />
        ) : (
          <TextField
            select
            label={role === 'ADMIN' ? 'Home organization' : 'Project · Organization'}
            required
            value={selectedKey}
            onChange={(e) => setSelectedKey(e.target.value)}
          >
            <MenuItem value="" disabled>
              {places.isLoading ? 'Loading…' : 'Select where to add the user'}
            </MenuItem>
            {places.placements?.map((p) => (
              <MenuItem key={placementKey(p)} value={placementKey(p)}>
                {placementLabel(p)}
              </MenuItem>
            ))}
          </TextField>
        )}
        {canBeProjectAdmin && (
          <TextField
            select
            label="Project Admin of (optional)"
            value={adminOfProjectIds}
            onChange={(e) => {
              const value = e.target.value as unknown as string[] | string;
              setAdminOfProjectIds(typeof value === 'string' ? value.split(',') : value);
            }}
            slotProps={{
              select: {
                multiple: true,
                renderValue: (selected) =>
                  (selected as string[]).map((id) => projectsQuery.data?.find((p) => p.id === id)?.name ?? id).join(', '),
              },
            }}
            helperText="Gives them Project Admin rights in every organization of these projects."
          >
            {projectsQuery.data?.map((p) => (
              <MenuItem key={p.id} value={p.id}>
                {p.name}
              </MenuItem>
            ))}
          </TextField>
        )}
        <Button type="submit" variant="contained" disabled={createUser.isPending || !placement}>
          {createUser.isPending ? 'Creating…' : 'Create user'}
        </Button>
      </Stack>
      {message && (
        <Alert severity={message.kind} sx={{ mt: 2 }}>
          {message.text}
        </Alert>
      )}
    </SectionCard>
  );
}
