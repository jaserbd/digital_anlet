import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Link from '@mui/material/Link';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { organizationsApi } from '../api/organizationsApi';
import { insightsApi } from '../api/insightsApi';
import { HvsSelector } from '../components/HvsSelector';
import { VersionComparison, VersionNotice } from '../components/VersionNotice';
import { exportCode } from '../lib/versions';
import { useHvsSelection } from '../lib/useHvsSelection';
import { questionnaireApi } from '../api/questionnaireApi';
import { PageShell } from '../components/PageShell';
import { MemberPicker, PageTabs } from '../components/PageTabs';
import { useViewParam } from '../lib/useViewParam';
import { ValuePilotSwitch } from '../components/ValuePilotSwitch';
import { SectionCard } from '../components/SectionCard';
import { ProjectDashboardSection } from '../components/ProjectDashboardSection';
import { BenchmarkTable } from '../components/BenchmarkTable';
import { CombinedBenchmarkTable } from '../components/CombinedBenchmarkTable';
import { buildCrossOrgCommentCollectionRows, CommentCollectionTable } from '../components/CommentCollectionTable';
import { buildCrossOrgKeiCommentRows } from '../lib/keiDistribution';
import { withReviewTag } from '../lib/inReview';
import { InlineLoading, PageLoading } from '../components/Loading';

export function AdminPage() {
  const navigate = useNavigate();
  const [view, setView] = useViewParam();
  return (
    <PageShell title="Admin" maxWidth={1400}>
      <Button variant="contained" onClick={() => navigate('/admin/management')} sx={{ mb: 3 }}>
        Management Console →
      </Button>
      <PageTabs
        value={view}
        onChange={setView}
        tabs={[
          { key: 'projects', label: 'Projects', single: true, content: <ProjectDashboardSection /> },
          { key: 'organizations', label: 'Organizations', single: true, content: <OrganizationsSection /> },
          { key: 'benchmarking', label: 'Benchmarking', single: true, content: <BenchmarkingSection /> },
          { key: 'comments', label: 'Comments', single: true, content: <CommentsSection /> },
        ]}
      />
    </PageShell>
  );
}

// Plain organization directory (ADMIN.md item 2) — a direct entry point into
// OrganizationDeepDivePage's Executive-parity view for any organization, alongside the
// existing Benchmarking table's org autocomplete/click-through (which stays working too).
// A dense list, not ChoiceCard tiles (OVERVIEW.md item 5) — that treatment is reserved for
// few-option "pick your path" screens, not admin directories that can grow arbitrarily long.
function OrganizationsSection() {
  const navigate = useNavigate();
  const orgsQuery = useQuery({ queryKey: ['organizations'], queryFn: organizationsApi.list });

  return (
    <SectionCard title="Organizations" centered>
      {orgsQuery.isLoading ? (
        <InlineLoading />
      ) : (
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell align="center">Organization</TableCell>
                <TableCell align="center">Value (pilot)</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {orgsQuery.data?.map((org) => (
                <TableRow key={org.id}>
                  <TableCell align="center">
                    <Link component="button" type="button" onClick={() => navigate(`/admin/organizations/${org.id}`)}>
                      {org.name}
                    </Link>
                  </TableCell>
                  <TableCell align="center">
                    <ValuePilotSwitch organization={org} />
                  </TableCell>
                </TableRow>
              ))}
              {orgsQuery.data?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={2} align="center">
                    No organizations yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </SectionCard>
  );
}

function BenchmarkingSection() {
  const navigate = useNavigate();
  // listHvsEntries (FORTH_REVIEW.md items 5/6) collapses Core Fault Management + Stability
  // into one selectable "Core Network Fault Management & Stability Assessment" entry instead
  // of two independent questionnaire rows — everything else keeps working exactly as before.
  const hvsEntriesQuery = useQuery({ queryKey: ['hvs-entries'], queryFn: questionnaireApi.listHvsEntries });
  const orgsQuery = useQuery({ queryKey: ['organizations'], queryFn: organizationsApi.list });
  const selection = useHvsSelection(hvsEntriesQuery.data);

  const effectiveEntry = selection.entry;
  const isGroup = effectiveEntry?.kind === 'group';

  const questionnaireQuery = useQuery({
    queryKey: ['questionnaire', effectiveEntry?.key],
    queryFn: () => questionnaireApi.get(effectiveEntry!.questionnaireCodes[0]!),
    enabled: !!effectiveEntry && !isGroup,
  });
  const benchmarkQuery = useQuery({
    queryKey: ['benchmarking', effectiveEntry?.key],
    queryFn: () => insightsApi.getBenchmarkingSummary(effectiveEntry!.key),
    enabled: !!effectiveEntry && !isGroup,
  });
  const combinedQuery = useQuery({
    queryKey: ['combined-benchmarking', effectiveEntry?.key],
    queryFn: () => insightsApi.getCombinedBenchmarkingSummary(effectiveEntry!.key),
    enabled: !!effectiveEntry && isGroup,
  });

  if (hvsEntriesQuery.isLoading) {
    return (
      <SectionCard title="Benchmarking" centered>
        <InlineLoading />
      </SectionCard>
    );
  }

  return (
    <SectionCard title="Benchmarking" centered>
      <Stack direction="row" sx={{ flexWrap: 'wrap', justifyContent: 'center', gap: 2, mb: 3 }}>
        <HvsSelector selection={selection} />
      </Stack>
      <VersionNotice selection={selection} />
      <VersionComparison selection={selection} nested />
      {isGroup ? (
        combinedQuery.data ? (
          <>
            <CombinedBenchmarkTable
              rows={combinedQuery.data.rows}
              exportFileNamePrefix={`admin-${effectiveEntry?.key ?? 'benchmarking'}`}
            />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: 'center' }}>
              Combined is the 50/50 blend of Fault Management and Stability per the Core
              Domain guideline; either half shows "—" for a row with no submissions yet.
            </Typography>
          </>
        ) : (
          <InlineLoading />
        )
      ) : questionnaireQuery.data && benchmarkQuery.data ? (
        <>
          <BenchmarkTable
            rows={benchmarkQuery.data.rows}
            subScenarios={questionnaireQuery.data.subScenarios}
            showKeiColumn={questionnaireQuery.data.effectivenessIndicators.length > 0}
            organizations={orgsQuery.data ?? []}
            onOrganizationSelect={(org) => navigate(`/admin/organizations/${org.id}`)}
            exportFileNamePrefix={`admin-${exportCode(questionnaireQuery.data)}`}
          />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: 'center' }}>
            Type an organization's name in the Organization filter (or click its name in a
            row) to open its Deep-Dive page — NatCos, comments, and per-question breakdowns.
            Averages here are computed over submitted responses only; a row with none shows
            "—" rather than a misleading zero. A blank OpCo/Country means the respondent(s)
            haven't been assigned an OpCo yet — for a small organization with no OpCos at
            all, the NatCo column shows the organization's own name.
          </Typography>
        </>
      ) : (
        <InlineLoading />
      )}
    </SectionCard>
  );
}

// The assessment choice is in the address (useHvsSelection), so it is shared with Benchmarking.
function CommentsSection() {
  const hvsEntriesQuery = useQuery({ queryKey: ['hvs-entries'], queryFn: questionnaireApi.listHvsEntries });
  const selection = useHvsSelection(hvsEntriesQuery.data);
  const codes = selection.entry?.questionnaireCodes ?? [];
  const questionnairesQuery = useQuery({ queryKey: ['questionnaires'], queryFn: questionnaireApi.list });
  const [chosenMember, setChosenMember] = useState<string | null>(null);
  const memberCode = codes.find((c) => c === chosenMember) ?? codes[0];
  return (
    <SectionCard title="Comments of all organizations" centered>
      <Stack direction="row" sx={{ flexWrap: 'wrap', justifyContent: 'center', gap: 2, mb: 3 }}>
        <HvsSelector selection={selection} />
      </Stack>
      {memberCode ? (
        <>
          <MemberPicker
            members={(questionnairesQuery.data ?? []).filter((q) => codes.includes(q.code))}
            value={memberCode}
            onChange={setChosenMember}
          />
          <CrossOrgCommentCollectionSection questionnaireCode={memberCode} />
        </>
      ) : (
        <InlineLoading />
      )}
    </SectionCard>
  );
}

// Cross-organization Comment Collection (ADMIN.md item 3) — every comment for this
// questionnaire across every organization at once, with Organization as the first column.
// Rendered for one questionnaire: comments of a pair (Core FM + Stability) aren't blended.
function CrossOrgCommentCollectionSection({ questionnaireCode }: { questionnaireCode: string }) {
  const questionnaireQuery = useQuery({
    queryKey: ['questionnaire', questionnaireCode],
    queryFn: () => questionnaireApi.get(questionnaireCode),
  });
  const commentsQuery = useQuery({
    queryKey: ['cross-org-comment-collection', questionnaireCode],
    queryFn: () => insightsApi.getCrossOrgCommentCollection(questionnaireCode),
  });

  if (questionnaireQuery.isLoading) {
    return <PageLoading />;
  }
  if (!questionnaireQuery.data) {
    return null;
  }
  const questionnaire = questionnaireQuery.data;
  const rows = [
    ...buildCrossOrgCommentCollectionRows(
      commentsQuery.data?.comments ?? [],
      questionnaire.questions,
      questionnaire.subScenarios,
    ),
    ...buildCrossOrgKeiCommentRows(commentsQuery.data?.keiComments ?? [], questionnaire.effectivenessIndicators),
  ];

  return (
    <CommentCollectionTable
      rows={rows}
      domain={questionnaire.networkType}
      hvs={withReviewTag(questionnaire.hvsCategory, questionnaire.inReview)}
      title={`${questionnaire.name} — Comment Collection (all organizations)`}
      showOrganizationColumn
      exportFileNamePrefix={`admin-${exportCode(questionnaire)}`}
    />
  );
}
