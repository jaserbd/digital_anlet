import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import { opCoApi } from '../api/opCoApi';
import { authApi } from '../api/authApi';
import { ApiError } from '../api/client';
import { ME_QUERY_KEY, useAuth } from '../context/AuthContext';
import { PageShell } from '../components/PageShell';
import { SectionCard } from '../components/SectionCard';
import { ReferenceListSelect } from '../components/ReferenceListSelect';

// One-time profile completion for a NORMAL_USER or EXECUTIVE before they can reach the
// domain picker (see ProtectedRoute.tsx — a user missing required profile fields is routed
// here, but only from the participation routes, not from their dashboard/Home). The
// NatCo is the network they assess, never where they work: vendors in several countries assess
// one network, and asking for "country / company" split it into one result per country. OpCo is mandatory for a NORMAL_USER but optional for an
// EXECUTIVE (MANAGEMENT_REVIEW2.md item 2) — an Executive can skip NatCo entirely.
//
// Now wrapped in PageShell (OVERVIEW.md item 5) — previously the only page with no shared
// header/footer/nav at all.
const networkLabel = (o: { name: string; country: string }) => (o.name.includes(o.country) ? o.name : `${o.name} (${o.country})`);

export function ProfilePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const isExecutive = user!.role === 'EXECUTIVE';

  const opCosQuery = useQuery({
    queryKey: ['opcos', user!.organizationId],
    queryFn: () => opCoApi.list(user!.organizationId),
  });

  // With a single network there is nothing to choose.
  const onlyNetwork = opCosQuery.data?.length === 1 ? opCosQuery.data[0] : undefined;

  // Prefilled with whatever an Excel import already set (PROJECT_ADMIN_IMPORT_PLAN.md).
  const [opCoId, setOpCoId] = useState(user!.opCoId ?? '');
  const [location, setLocation] = useState(user!.location ?? '');
  const [workingDomain, setWorkingDomain] = useState(user!.workingDomain ?? '');
  const [designation, setDesignation] = useState(user!.designation ?? '');
  const [error, setError] = useState<string | null>(null);

  const updateProfile = useMutation({
    mutationFn: () => authApi.updateProfile({ opCoId: onlyNetwork?.id ?? (opCoId || undefined), location: location || undefined, workingDomain, designation }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
      navigate('/domains', { replace: true });
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : 'Failed to save profile');
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    updateProfile.mutate();
  }

  return (
    <PageShell title="Complete your profile" maxWidth={560}>
      <SectionCard>
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          Before starting an assessment, tell us a bit about yourself.
        </Typography>
        <Box component="form" onSubmit={handleSubmit}>
          <Stack spacing={2.5}>
            {onlyNetwork ? (
              <Alert severity="info" icon={false} sx={{ justifyContent: 'center', textAlign: 'center' }}>
                You are assessing the network <strong>{networkLabel(onlyNetwork)}</strong>.
              </Alert>
            ) : (
              <TextField
                select
                label={`Which network are you assessing?${isExecutive ? ' (optional)' : ''}`}
                required={!isExecutive}
                value={opCoId}
                onChange={(e) => setOpCoId(e.target.value)}
                fullWidth
                helperText={
                  opCosQuery.data?.length === 0
                    ? 'No networks exist for your organization yet. Ask your Admin to create one.'
                    : 'Not where you work: choose the network your answers are about.'
                }
              >
                <MenuItem value="">
                  <em>{opCosQuery.isLoading ? 'Loading…' : isExecutive ? 'Skip' : 'Select the network'}</em>
                </MenuItem>
                {opCosQuery.data?.map((opCo) => (
                  <MenuItem key={opCo.id} value={opCo.id}>
                    {networkLabel(opCo)}
                  </MenuItem>
                ))}
              </TextField>
            )}
            <ReferenceListSelect
              category="COUNTRY"
              label="Where do you work?"
              value={location}
              onChange={setLocation}
              fullWidth
            />
            <ReferenceListSelect
              category="WORKING_DOMAIN"
              required
              value={workingDomain}
              onChange={setWorkingDomain}
              fullWidth
            />
            <ReferenceListSelect
              category="DESIGNATION"
              required
              value={designation}
              onChange={setDesignation}
              fullWidth
            />
            {error && <Alert severity="error">{error}</Alert>}
            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={updateProfile.isPending || (!isExecutive && !opCoId && !onlyNetwork)}
            >
              {updateProfile.isPending ? 'Saving…' : 'Continue'}
            </Button>
          </Stack>
        </Box>
      </SectionCard>
    </PageShell>
  );
}
