import { exportCode } from '../lib/versions';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { GapDto, QuestionnaireDto, ResponseDto, ScoreResultDto } from '@anlet/shared';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import LinearProgress from '@mui/material/LinearProgress';
import { SectionCard } from './SectionCard';
import { ScoreBreakdownTable } from './ScoreBreakdownTable';
import { E2EChecklistTable } from './E2EChecklistTable';
import { GroupedCommentsList } from './GroupedCommentsList';
import { PersonalCognitiveActivityRadar } from './PersonalCognitiveActivityRadar';
import { computeCognitiveActivityAverages, formatQuestionLabel, groupByCognitiveActivity } from '../lib/cognitiveActivity';
import { buildCognitiveActivityPdfSections } from '../lib/pdfSections';
import { exportSectionsToPdf, type PdfSection } from '../lib/exportPdf';
import { formatSubScenarioLabel } from '../lib/subScenarioCategories';
import { questionPdfLines } from '../lib/questionText';
import { SectionNote } from './SectionNote';
import { KeiResultsTable } from './KeiResultsTable';
import { buildKeiResultsPdfSection } from '../lib/kei';
import { responseGapQueryKey, targetsApi } from '../api/targetsApi';
import { buildGapPdfSections } from '../lib/gap';
import { InlineLoading } from './Loading';
import { PersonalGap } from './PersonalGap';
import { PageTabs, type PageTab } from './PageTabs';
import Alert from '@mui/material/Alert';
import { withReviewTag } from '../lib/inReview';

// Builds the PDF export's content (MANAGEMENT_VIEW.md item 1) purely from data already on
// this page — headline score, guideline text, per-question options/criteria, score
// breakdown, sub-scenario summary, E2E checklist (when present), and comments grouped by
// Cognitive Activity, mirroring the on-screen sections (including the collapsible Guideline
// and per-question option lists, previously omitted from the export — MANAGEMENT_REVIEW_3.md
// item 5) one-for-one.
async function buildPdfSections(
  questionnaire: QuestionnaireDto,
  response: ResponseDto,
  result: ScoreResultDto,
  gap: GapDto | null,
): Promise<PdfSection[]> {
  const sections: PdfSection[] = [
    {
      kind: 'text',
      lines: [
        `Final score: ${result.finalScore.toFixed(2)} / 4`,
        ...(questionnaire.effectivenessIndicators.length > 0
          ? [`Effective Indicator score: ${result.keiScore != null ? result.keiScore.toFixed(2) : '—'} / 4`]
          : []),
      ],
    },
    // The same spider diagram as at the top of the page (EXECUTIVE_FEEDBACK_PLAN.md).
    ...(await buildCognitiveActivityPdfSections(
      computeCognitiveActivityAverages(questionnaire.questions, result.questionScores),
      [],
    )),
    ...(gap ? buildGapPdfSections(gap, questionnaire) : []),
  ];

  if (questionnaire.guidelineText) {
    sections.push({
      kind: 'text',
      heading: 'Guideline',
      lines: questionnaire.guidelineText.split('\n'),
    });
  }

  // One block per question in the question / note / option look (QUESTION_STYLING_PLAN.md),
  // rather than a table, so the three read as distinctly in the PDF as on screen.
  sections.push({ kind: 'text', heading: 'Questions & options', lines: [] });
  questionnaire.questions.forEach((q, index) => {
    sections.push({
      kind: 'text',
      heading: `${index + 1}. ${formatQuestionLabel(q)}`,
      lines: [
        ...questionPdfLines(q.questionText, q.options),
        ...(q.answeringGuideline ? [{ text: `Guideline: ${q.answeringGuideline}`, style: 'note' as const }] : []),
      ],
    });
  });

  const scoreByKey = new Map(result.questionScores.map((qs) => [`${qs.questionId}:${qs.subScenarioId}`, qs]));
  sections.push({
    kind: 'table',
    heading: 'Score breakdown',
    head: [['Cognitive Activity', 'Service Capability', 'Weight', ...questionnaire.subScenarios.map(formatSubScenarioLabel)]],
    body: questionnaire.questions.map((q) => [
      q.cognitiveActivity,
      q.serviceCapability,
      `${(q.weight * 100).toFixed(0)}%`,
      ...questionnaire.subScenarios.map((s) => {
        const qs = scoreByKey.get(`${q.id}:${s.id}`);
        return qs?.compensatedScore != null ? qs.compensatedScore.toFixed(2) : '—';
      }),
    ]),
  });

  const scoreByCode = new Map(result.subScenarioScores.map((s) => [s.subScenarioCode, s]));
  sections.push({
    kind: 'table',
    heading: 'Sub-scenario summary',
    head: [['Sub-scenario', 'Weight', 'Score']],
    body: questionnaire.subScenarios.map((s) => [
      formatSubScenarioLabel(s),
      `${(s.faultDistributionWeight * 100).toFixed(0)}%`,
      scoreByCode.get(s.code)?.overallScore?.toFixed(2) ?? '—',
    ]),
  });

  if (questionnaire.effectivenessIndicators.length > 0) {
    sections.push(buildKeiResultsPdfSection(questionnaire.effectivenessIndicators, response.keiAnswers, result.keiScore));
  }

  if (questionnaire.hasE2ECheck) {
    const answerByKey = new Map(response.answers.map((a) => [`${a.questionId}:${a.subScenarioId}`, a.selectedOption]));
    sections.push({
      kind: 'table',
      heading: `E2E automation checklist (rate: ${(result.e2eAutomationRate * 100).toFixed(1)}%)`,
      head: [['Cognitive Activity', 'Service Capability', ...questionnaire.subScenarios.map(formatSubScenarioLabel)]],
      body: questionnaire.questions.map((q) => [
        q.cognitiveActivity,
        q.serviceCapability,
        ...questionnaire.subScenarios.map((s) => {
          const selected = answerByKey.get(`${q.id}:${s.id}`);
          return selected === 'A' ? 'S' : selected ? 'P' : '–';
        }),
      ]),
    });
  }

  if (response.comments.length > 0) {
    const commentsByQuestionId = new Map<string, ResponseDto['comments']>();
    for (const c of response.comments) {
      const list = commentsByQuestionId.get(c.questionId) ?? [];
      list.push(c);
      commentsByQuestionId.set(c.questionId, list);
    }
    const lines: string[] = [];
    for (const group of groupByCognitiveActivity(questionnaire.questions)) {
      const groupQuestions = group.questions.filter((q) => (commentsByQuestionId.get(q.id)?.length ?? 0) > 0);
      if (groupQuestions.length === 0) continue;
      lines.push(group.name);
      for (const q of groupQuestions) {
        for (const c of commentsByQuestionId.get(q.id)!) {
          const tags = c.subScenarioIds
            .map((id) => questionnaire.subScenarios.find((s) => s.id === id)?.name)
            .filter((n): n is string => !!n);
          lines.push(`  ${formatQuestionLabel(q)} — ${tags.join(', ') || (c.appliesToNone ? 'General remark' : '—')}`);
          lines.push(`    ${c.commentText}`);
        }
      }
    }
    sections.push({ kind: 'text', heading: 'Your comments', lines });
  }

  return sections;
}

// The per-questionnaire result body (headline score, score breakdown, sub-scenario summary,
// E2E checklist, comments) — extracted from ResultsPage.tsx (FORTH_REVIEW.md items 5/6) so
// the Core HVS results page can render this same detail once per member questionnaire
// (Fault Management, Stability) without duplicating the JSX.
export function QuestionnaireResultDetail({
  questionnaire,
  response,
  result,
}: {
  questionnaire: QuestionnaireDto;
  response: ResponseDto;
  result: ScoreResultDto;
}) {
  const hasKeis = questionnaire.effectivenessIndicators.length > 0;
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [chosenTab, setTab] = useState<string | null>(null);
  const gapQuery = useQuery({
    queryKey: responseGapQueryKey(response.id),
    queryFn: () => targetsApi.getResponseGap(response.id),
  });
  // Without a target there is no gap to show, so the page opens on the score itself.
  const tab = chosenTab ?? (gapQuery.isLoading || gapQuery.data?.gap ? 'gap' : 'score');

  async function handleExportPdf() {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    try {
      exportSectionsToPdf(
        `${exportCode(questionnaire)}-results`,
        `${questionnaire.name} — Results`,
        await buildPdfSections(questionnaire, response, result, gapQuery.data?.gap ?? null),
      );
    } finally {
      setIsGeneratingPdf(false);
    }
  }

  const tabs: PageTab[] = [
    {
      key: 'gap',
      label: 'Gap',
      content: gapQuery.data ? (
        <PersonalGap responseId={response.id} questionnaire={questionnaire} data={gapQuery.data} />
      ) : gapQuery.isError ? (
        <Alert severity="error">The gap couldn&apos;t be loaded. Your score is under Score.</Alert>
      ) : (
        <InlineLoading />
      ),
    },
    {
      key: 'score',
      label: 'Score',
      content: (
        <>
          <SectionCard collapsible={false}>
            <Box
              sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 6, rowGap: 2 }}
            >
              <Box sx={{ flex: '0 1 280px', textAlign: 'center' }}>
                <Typography variant="subtitle1">
                  {hasKeis ? 'Capability score' : 'Your score'}
                </Typography>
                <Typography variant="h3" component="div" color="primary">
                  {result.finalScore.toFixed(2)}
                  <Typography component="span" sx={{ fontWeight: 600, ml: 0.75 }} color="text.secondary">
                    / 4
                  </Typography>
                </Typography>
                <LinearProgress
                  variant="determinate"
                  value={(result.finalScore / 4) * 100}
                  sx={{ mt: 1, mb: 2, maxWidth: 260, mx: 'auto' }}
                  aria-label="Score out of 4"
                />
                {/* The Effective Indicator (KEI) score is a separate measure, never blended into
                the capability score above (NEW_HVS_PLAN.md Phase B). */}
                {hasKeis && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle1">
                      Effective indicator score
                    </Typography>
                    <Typography variant="h4" component="div">
                      {result.keiScore != null ? result.keiScore.toFixed(2) : '—'}
                      <Typography component="span" sx={{ fontWeight: 600, ml: 0.75 }} color="text.secondary">
                        / 4
                      </Typography>
                    </Typography>
                  </Box>
                )}
                <Button variant="outlined" onClick={handleExportPdf} disabled={isGeneratingPdf || gapQuery.isLoading}>
                  {isGeneratingPdf ? 'Generating PDF…' : 'Export to PDF'}
                </Button>
              </Box>
              <Box sx={{ flex: '1 1 340px', maxWidth: 560 }}>
                <PersonalCognitiveActivityRadar questions={questionnaire.questions} questionScores={result.questionScores} />
              </Box>
            </Box>
          </SectionCard>
          <SectionCard centered title="Score breakdown" collapseKey={`${questionnaire.code}:Score breakdown`}>
            <ScoreBreakdownTable
              questions={questionnaire.questions}
              subScenarios={questionnaire.subScenarios}
              questionScores={result.questionScores}
              subScenarioScores={result.subScenarioScores}
            />
          </SectionCard>
        </>
      ),
    },
  ];
  if (hasKeis) {
    tabs.push({
      key: 'indicators',
      label: 'Indicators',
      single: true,
      content: (
        <SectionCard centered title="Key Effectiveness Indicators" collapseKey={`${questionnaire.code}:Key Effectiveness Indicators`}>
          <SectionNote kind="indicators" />
          <KeiResultsTable indicators={questionnaire.effectivenessIndicators} answers={response.keiAnswers} />
        </SectionCard>
      ),
    });
  }
  if (questionnaire.hasE2ECheck) {
    tabs.push({
      key: 'automation',
      label: 'Automation',
      single: true,
      content: (
        <SectionCard centered title="E2E automation checklist" collapseKey={`${questionnaire.code}:E2E automation checklist`}>
          <E2EChecklistTable
            questions={questionnaire.questions}
            subScenarios={questionnaire.subScenarios}
            answers={response.answers}
            subScenarioScores={result.subScenarioScores}
            e2eAutomationRate={result.e2eAutomationRate}
          />
        </SectionCard>
      ),
    });
  }
  if (response.comments.length > 0) {
    tabs.push({
      key: 'comments',
      label: 'Comments',
      single: true,
      content: (
        <SectionCard centered title="Your comments" collapseKey={`${questionnaire.code}:Your comments`}>
          <GroupedCommentsList
            questions={questionnaire.questions}
            subScenarios={questionnaire.subScenarios}
            comments={response.comments}
            domain={questionnaire.networkType}
            hvs={withReviewTag(questionnaire.hvsCategory, questionnaire.inReview)}
          />
        </SectionCard>
      ),
    });
  }
  return <PageTabs tabs={tabs} value={tab} onChange={setTab} />;
}
