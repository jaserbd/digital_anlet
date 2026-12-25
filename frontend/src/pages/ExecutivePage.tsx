import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { useAuth } from '../context/AuthContext';
import { questionnaireApi } from '../api/questionnaireApi';
import { insightsApi } from '../api/insightsApi';
import { HvsSelector } from '../components/HvsSelector';
import { VersionComparison, VersionNotice } from '../components/VersionNotice';
import { exportCode, exportKey } from '../lib/versions';
import { useHvsSelection } from '../lib/useHvsSelection';
import { opCoApi } from '../api/opCoApi';
import { PageShell } from '../components/PageShell';
import { SectionCard } from '../components/SectionCard';
import { BenchmarkTable } from '../components/BenchmarkTable';
import { CombinedBenchmarkTable } from '../components/CombinedBenchmarkTable';
import { MemberPicker, PageTabs } from '../components/PageTabs';
import { useViewParam } from '../lib/useViewParam';
import { hasValueContent } from '../lib/value';
import { ValueCalculator } from '../components/ValueCalculator';
import {
  QuestionnaireExecutiveDetail,
  type ExecutiveSection,
  useQuestionnaireExecutiveData,
} from '../components/QuestionnaireExecutiveDetail';
import { useCognitiveFilterState } from '../lib/cognitiveActivityFilters';
import { exportRowsToXlsx } from '../lib/exportXlsx';
import {
  buildOrganizationReportPdfSections,
  buildOrganizationReportSheets,
  cognitiveFilterLabel,
  type OrganizationReportBenchmarkPart,
  type OrganizationReportDetail,
} from '../lib/organizationReport';
import { exportSectionsToPdf } from '../lib/exportPdf';
import { InlineLoading, PageLoading } from '../components/Loading';

export function ExecutivePage() {
  const { user } = useAuth();
  const organizationId = user!.organizationId;
  const [view, setView] = useViewParam();
  const [chosenMember, setChosenMember] = useState<string | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  // A synchronous guard, not just the isGeneratingPdf state: a single click can dispatch two
  // click events in the same tick, both of which would see the pre-update `isGeneratingPdf`
  // value (React hasn't re-rendered with the disabled button yet) and start a second,
  // overlapping report generation.
  const isGeneratingPdfRef = useRef(false);

  // listHvsEntries (FORTH_REVIEW.md items 5/6) collapses Core Fault Management + Stability
  // into one selectable HVS entry — see AdminPage.tsx's BenchmarkingSection for the same
  // pattern.
  const hvsEntriesQuery = useQuery({ queryKey: ['hvs-entries'], queryFn: questionnaireApi.listHvsEntries });
  const selection = useHvsSelection(hvsEntriesQuery.data);
  const effectiveEntry = selection.entry;
  const isGroup = effectiveEntry?.kind === 'group';

  const opCoBenchmarkQuery = useQuery({
    queryKey: ['opco-benchmarking', organizationId, effectiveEntry?.key],
    queryFn: () => insightsApi.getOpCoBenchmarkingSummary(organizationId, effectiveEntry!.key),
    enabled: !!effectiveEntry && !isGroup,
  });
  const combinedQuery = useQuery({
    queryKey: ['combined-opco-benchmarking', organizationId, effectiveEntry?.key],
    queryFn: () => insightsApi.getCombinedOpCoBenchmarkingSummary(organizationId, effectiveEntry!.key),
    enabled: !!effectiveEntry && isGroup,
  });
  const questionnaireQuery = useQuery({
    queryKey: ['questionnaire', effectiveEntry?.key],
    queryFn: () => questionnaireApi.get(effectiveEntry!.questionnaireCodes[0]!),
    enabled: !!effectiveEntry && !isGroup,
  });

  // Same two query-key slots regardless of branch (Rules of Hooks) — codeB is simply
  // undefined (queries disabled) outside the Core FM+Stability group case.
  const codeA = effectiveEntry?.questionnaireCodes[0];
  const codeB = effectiveEntry?.questionnaireCodes[1];
  const { filtersFor, setFiltersFor } = useCognitiveFilterState(organizationId);
  const detailA = useQuestionnaireExecutiveData(organizationId, codeA, undefined, filtersFor(codeA));
  const detailB = useQuestionnaireExecutiveData(organizationId, isGroup ? codeB : undefined, undefined, filtersFor(codeB));
  // NatCo names for the spider chart's filter label in the PDF (same query as the chart's own).
  const opCosQuery = useQuery({ queryKey: ['opcos', organizationId], queryFn: () => opCoApi.list(organizationId) });
  const details = isGroup ? [detailA, detailB] : [detailA];

  const benchmarkReady = isGroup ? !!combinedQuery.data : !!(opCoBenchmarkQuery.data && questionnaireQuery.data);
  // The spider chart's data too (its PDF section) — or its error, which the PDF then reports.
  const detailsReady = details.every(
    (d) =>
      d.questionnaireQuery.data &&
      d.summaryQuery.data &&
      d.drilldownQuery.data &&
      (d.gapQuery.data || d.gapQuery.isError) &&
      (d.cognitiveActivityQuery.data || d.cognitiveActivityQuery.isError),
  );
  const reportReady = !!effectiveEntry && benchmarkReady && detailsReady;

  function reportInputs(): { benchmark: OrganizationReportBenchmarkPart; details: OrganizationReportDetail[] } {
    const benchmark: OrganizationReportBenchmarkPart =
      isGroup && combinedQuery.data
        ? { kind: 'combined', rows: combinedQuery.data.rows }
        : opCoBenchmarkQuery.data && questionnaireQuery.data
          ? {
              kind: 'single',
              rows: opCoBenchmarkQuery.data.rows,
              subScenarios: questionnaireQuery.data.subScenarios,
              showKeiColumn: questionnaireQuery.data.effectivenessIndicators.length > 0,
            }
          : null;
    const reportDetails: OrganizationReportDetail[] = details.map((d) => {
      const questionnaire = d.questionnaireQuery.data!;
      return {
        questionnaire,
        summary: d.summaryQuery.data!,
        drilldown: d.drilldownQuery.data,
        gap: d.gapQuery.data,
        cognitiveActivity: {
          summary: d.cognitiveActivityQuery.data ?? null,
          filterLabel: cognitiveFilterLabel(
            filtersFor(questionnaire.code),
            (id) => opCosQuery.data?.find((o) => o.id === id)?.name,
          ),
        },
      };
    });
    return { benchmark, details: reportDetails };
  }

  function handleDownloadAll() {
    if (!effectiveEntry || !reportReady) return;
    const { benchmark, details: reportDetails } = reportInputs();
    const sheets = buildOrganizationReportSheets(benchmark, reportDetails);
    exportRowsToXlsx(`executive-${exportKey(effectiveEntry, selection.versions)}-all`, sheets);
  }

  async function handleDownloadPdf() {
    if (!effectiveEntry || !reportReady || isGeneratingPdfRef.current) return;
    isGeneratingPdfRef.current = true;
    setIsGeneratingPdf(true);
    try {
      const { benchmark, details: reportDetails } = reportInputs();
      const sections = await buildOrganizationReportPdfSections(benchmark, reportDetails);
      exportSectionsToPdf(
        `executive-${exportKey(effectiveEntry, selection.versions)}-report`,
        `${effectiveEntry.name} — Organization report`,
        sections,
      );
    } finally {
      isGeneratingPdfRef.current = false;
      setIsGeneratingPdf(false);
    }
  }

  // A pair (Core FM + Stability) shows one of its questionnaires at a time.
  const codes = effectiveEntry?.questionnaireCodes ?? [];
  const memberCode = codes.find((c) => c === chosenMember) ?? codes[0];
  const members = details.flatMap((d) => (d.questionnaireQuery.data ? [d.questionnaireQuery.data] : []));
  const anonymized = !!detailA.summaryQuery.data?.anonymized;
  const hasIndicators = members.some((m) => m.effectivenessIndicators.length > 0);
  const section = (name: ExecutiveSection) =>
    memberCode && (
      <>
        <MemberPicker members={members} value={memberCode} onChange={setChosenMember} />
        <QuestionnaireExecutiveDetail
          section={name}
          organizationId={organizationId}
          questionnaireCode={memberCode}
          cognitiveFilters={filtersFor(memberCode)}
          onCognitiveFiltersChange={setFiltersFor(memberCode)}
        />
      </>
    );

  if (hvsEntriesQuery.isLoading) {
    return <PageLoading />;
  }

  return (
    <PageShell title="Organization Overview" maxWidth={1400}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2 }}>
          <HvsSelector selection={selection} />
        </Stack>
        <Stack direction="row" spacing={1.5}>
          <Button variant="outlined" onClick={handleDownloadAll} disabled={!reportReady}>
            Download all (Excel)
          </Button>
          <Button variant="contained" onClick={handleDownloadPdf} disabled={!reportReady || isGeneratingPdf}>
            {isGeneratingPdf ? 'Generating PDF…' : 'Download PDF report'}
          </Button>
        </Stack>
      </Stack>

      <VersionNotice selection={selection} />

      {effectiveEntry && memberCode ? (
        <PageTabs
          value={view}
          onChange={setView}
          tabs={[
            {
              key: 'overview',
              label: 'Overview',
              content: (
                <>
                  <SectionCard>
                    {isGroup && combinedQuery.data ? (
                      <>
                        <CombinedBenchmarkTable
                          title="NatCo comparison"
                          rows={combinedQuery.data.rows}
                          hideOrganizationColumn
                          exportOrganization
                          exportFileNamePrefix={`executive-${effectiveEntry.key}`}
                        />
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: 'center' }}>
                          Combined is the 50/50 blend of Fault Management and Stability per the Core Domain guideline.
                        </Typography>
                      </>
                    ) : !isGroup && questionnaireQuery.data && opCoBenchmarkQuery.data ? (
                      <BenchmarkTable
                        title="NatCo comparison"
                        rows={opCoBenchmarkQuery.data.rows}
                        subScenarios={questionnaireQuery.data.subScenarios}
                        showKeiColumn={questionnaireQuery.data.effectivenessIndicators.length > 0}
                        hideOrganizationColumn
                        exportOrganization
                        exportFileNamePrefix={`executive-${exportCode(questionnaireQuery.data)}`}
                      />
                    ) : (
                      <InlineLoading />
                    )}
                  </SectionCard>
                  <VersionComparison selection={selection} />
                  {section('activities')}
                </>
              ),
            },
            { key: 'gap', label: 'Gap', content: section('gap') },
            ...(memberCode && user?.canSeeValue && hasValueContent(memberCode)
              ? [
                  {
                    key: 'value',
                    label: 'Value',
                    content: <ValueCalculator organizationId={organizationId} questionnaireCode={memberCode} />,
                  },
                ]
              : []),
            { key: 'people', label: anonymized ? 'Participation' : 'Respondents', single: true, content: section('people') },
            { key: 'answers', label: 'Answers', single: true, content: section('answers') },
            ...(hasIndicators ? [{ key: 'indicators', label: 'Indicators', single: true, content: section('indicators') }] : []),
            { key: 'comments', label: 'Comments', single: true, content: section('comments') },
          ]}
        />
      ) : (
        <Typography color="text.secondary">There are no assessments in this project yet.</Typography>
      )}
    </PageShell>
  );
}
