import type {
  AnswerDrilldownEntryDto,
  CommentDrilldownEntryDto,
  BenchmarkRowDto,
  CombinedBenchmarkRowDto,
  NatCoStatusDto,
  QuestionDto,
  RespondentSummaryDto,
  SubScenarioDto,
} from '@anlet/shared';
import type { CommentCollectionRow } from '../components/CommentCollectionTable';
import type { PdfSection } from './exportPdf';
import {
  ANSWER_OPTIONS,
  buildOptionCountsChartData,
  formatCommentSubScenarios,
  indexAnswerDistribution,
} from './answerDistribution';
import { captureChartImage } from './chartCapture';
import { ScoreBarChart, computeScoreBarChartHeight } from '../components/charts/ScoreBarChart';
import { OptionCountsChart, OPTION_COUNTS_CHART_HEIGHT } from '../components/charts/OptionCountsChart';
import { CognitiveActivityChart, MIN_RADAR_AXES, RADAR_CHART_HEIGHT, type RadarScoreChartRow } from '../components/charts/RadarScoreChart';
import { formatQuestionNumberLabel } from './cognitiveActivity';
import { formatSubScenarioLabel } from './subScenarioCategories';
import { questionPdfLines } from './questionText';
import { respondentColumnHeader } from './respondentIdentity';

const STATUS_LABEL: Record<string, string> = {
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  SUBMITTED: 'Submitted',
};

// Fixed capture width for every chart embedded in a report — wide enough for legends/labels,
// then scaled down by exportPdf.ts to fit the page width while preserving aspect ratio.
const CHART_CAPTURE_WIDTH = 640;

// Dashboard PDF report (MANAGEMENT_REVIEW_3.md item 5, extended by MANAGEMENT_REVIEW_4.md
// item 2) — mirrors sheetBuilders.ts's Excel sheets one-for-one, plus (per MANAGEMENT_REVIEW_4.md)
// a captured chart image next to each table and, for Answer distribution, the full
// per-respondent breakdown that's normally only reachable by clicking a count on screen —
// a PDF has no interactivity, so nothing can be left behind a click.
// The Cognitive Activity spider diagram (EXECUTIVE_FEEDBACK_PLAN.md) — or its bar-chart
// fallback for fewer than 3 activities, exactly like on screen. `lines` describe the scope
// (score, filter) above the image. Shared by the personal results PDF and the dashboard report.
export async function buildCognitiveActivityPdfSections(axes: RadarScoreChartRow[], lines: string[]): Promise<PdfSection[]> {
  const heading = 'Cognitive Activity scores';
  if (axes.length === 0) return [{ kind: 'text', heading, lines: [...lines, 'No Cognitive Activity scores yet.'] }];
  const height = axes.length >= MIN_RADAR_AXES ? RADAR_CHART_HEIGHT : computeScoreBarChartHeight(axes.length);
  const image = await captureChartImage(<CognitiveActivityChart axes={axes} />, CHART_CAPTURE_WIDTH, height);
  return [
    { kind: 'text', heading, lines },
    { kind: 'image', dataUrl: image.dataUrl, width: image.width, height: image.height },
  ];
}

export function buildRespondentsPdfSection(respondents: RespondentSummaryDto[]): PdfSection {
  return {
    kind: 'table',
    heading: 'Respondents',
    head: [['Email', 'NatCo', 'Country', 'Working Domain', 'Designation', 'Status', 'Final score']],
    body: respondents.map((r) => [
      r.email,
      r.opCoName ?? '—',
      r.country ?? '—',
      r.workingDomain ?? '—',
      r.designation ?? '—',
      STATUS_LABEL[r.status] ?? r.status,
      r.finalScore != null ? r.finalScore.toFixed(2) : '—',
    ]),
  };
}

// Executive counterpart of the Respondents table (ANONYMOUS_EXECUTIVE_PLAN.md).
export async function buildNatCoStatusPdfSections(rows: NatCoStatusDto[]): Promise<PdfSection[]> {
  const table: PdfSection = {
    kind: 'table',
    heading: 'Participation by NatCo',
    head: [['NatCo', 'Country', 'Participants', 'Submitted', 'In progress', 'Not started', 'Avg. final score']],
    body: rows.map((r) => [
      r.opCoName ?? 'No NatCo yet',
      r.country ?? '—',
      String(r.participantCount),
      String(r.submittedCount),
      String(r.inProgressCount),
      String(r.notStartedCount),
      r.averageFinalScore != null ? r.averageFinalScore.toFixed(2) : '—',
    ]),
  };
  if (rows.length === 0) return [table];
  const image = await captureChartImage(
    <ScoreBarChart
      data={rows.map((r) => ({ label: r.opCoName ?? 'No NatCo yet', score: r.averageFinalScore }))}
      series={[{ key: 'score', name: 'Avg. final score' }]}
    />,
    CHART_CAPTURE_WIDTH,
    computeScoreBarChartHeight(rows.length),
  );
  return [table, { kind: 'image', dataUrl: image.dataUrl, width: image.width, height: image.height }];
}

export async function buildRespondentsPdfSections(respondents: RespondentSummaryDto[]): Promise<PdfSection[]> {
  const table = buildRespondentsPdfSection(respondents);
  if (respondents.length === 0) return [table];
  const chartData = respondents.map((r) => ({ label: r.email, score: r.finalScore }));
  const height = computeScoreBarChartHeight(respondents.length);
  const image = await captureChartImage(
    <ScoreBarChart data={chartData} series={[{ key: 'score', name: 'Final score' }]} />,
    CHART_CAPTURE_WIDTH,
    height,
  );
  return [table, { kind: 'image', dataUrl: image.dataUrl, width: image.width, height: image.height }];
}

export function buildBenchmarkPdfSection(
  rows: BenchmarkRowDto[],
  subScenarios: SubScenarioDto[],
  hideOrganizationColumn?: boolean,
  // True for questionnaires with Key Effectiveness Indicators (NEW_HVS_PLAN.md Phase B).
  showKeiColumn?: boolean,
): PdfSection {
  return {
    kind: 'table',
    heading: 'Benchmarking',
    head: [
      [
        ...(hideOrganizationColumn ? [] : ['Organization']),
        'NatCo',
        'Country',
        'Respondents',
        'Submitted',
        'Avg. final score',
        'Avg. E2E rate',
        ...(showKeiColumn ? ['Avg. KEI score'] : []),
        ...subScenarios.map(formatSubScenarioLabel),
      ],
    ],
    body: rows.map((r) => [
      ...(hideOrganizationColumn ? [] : [r.organizationName]),
      r.opCoName,
      r.country ?? '—',
      r.respondentCount,
      r.submittedCount,
      r.averageFinalScore != null ? r.averageFinalScore.toFixed(2) : '—',
      r.averageE2eAutomationRate != null ? `${(r.averageE2eAutomationRate * 100).toFixed(0)}%` : '—',
      ...(showKeiColumn ? [r.averageKeiScore != null ? r.averageKeiScore.toFixed(2) : '—'] : []),
      ...subScenarios.map((s) => {
        const avg = r.subScenarioAverages.find((a) => a.subScenarioCode === s.code)?.averageScore;
        return avg != null ? avg.toFixed(2) : '—';
      }),
    ]),
  };
}

export async function buildBenchmarkPdfSections(
  rows: BenchmarkRowDto[],
  subScenarios: SubScenarioDto[],
  hideOrganizationColumn?: boolean,
  showKeiColumn?: boolean,
): Promise<PdfSection[]> {
  const table = buildBenchmarkPdfSection(rows, subScenarios, hideOrganizationColumn, showKeiColumn);
  if (rows.length === 0) return [table];
  const chartData = rows.map((r) => ({
    label: hideOrganizationColumn ? r.opCoName : `${r.organizationName} — ${r.opCoName}`,
    score: r.averageFinalScore,
  }));
  const height = computeScoreBarChartHeight(rows.length);
  const image = await captureChartImage(
    <ScoreBarChart data={chartData} series={[{ key: 'score', name: 'Avg. final score' }]} />,
    CHART_CAPTURE_WIDTH,
    height,
  );
  return [table, { kind: 'image', dataUrl: image.dataUrl, width: image.width, height: image.height }];
}

export function buildCombinedBenchmarkPdfSection(
  rows: CombinedBenchmarkRowDto[],
  hideOrganizationColumn?: boolean,
): PdfSection {
  return {
    kind: 'table',
    heading: 'Combined benchmarking',
    head: [
      [
        ...(hideOrganizationColumn ? [] : ['Organization']),
        'NatCo',
        'Country',
        'Fault Mgmt avg',
        'Stability avg',
        'Combined avg',
      ],
    ],
    body: rows.map((r) => [
      ...(hideOrganizationColumn ? [] : [r.organizationName]),
      r.opCoName,
      r.country ?? '—',
      r.faultManagement.averageFinalScore != null ? r.faultManagement.averageFinalScore.toFixed(2) : '—',
      r.stability.averageFinalScore != null ? r.stability.averageFinalScore.toFixed(2) : '—',
      r.combinedAverageFinalScore != null ? r.combinedAverageFinalScore.toFixed(2) : '—',
    ]),
  };
}

export async function buildCombinedBenchmarkPdfSections(
  rows: CombinedBenchmarkRowDto[],
  hideOrganizationColumn?: boolean,
): Promise<PdfSection[]> {
  const table = buildCombinedBenchmarkPdfSection(rows, hideOrganizationColumn);
  if (rows.length === 0) return [table];
  const chartData = rows.map((r) => ({
    label: hideOrganizationColumn ? r.opCoName : `${r.organizationName} — ${r.opCoName}`,
    faultManagement: r.faultManagement.averageFinalScore,
    stability: r.stability.averageFinalScore,
    combined: r.combinedAverageFinalScore,
  }));
  const height = computeScoreBarChartHeight(rows.length, 3);
  const image = await captureChartImage(
    <ScoreBarChart
      data={chartData}
      series={[
        { key: 'faultManagement', name: 'Fault Mgmt avg' },
        { key: 'stability', name: 'Stability avg' },
        { key: 'combined', name: 'Combined avg' },
      ]}
    />,
    CHART_CAPTURE_WIDTH,
    height,
  );
  return [table, { kind: 'image', dataUrl: image.dataUrl, width: image.width, height: image.height }];
}

export function buildCommentCollectionPdfSection(rows: CommentCollectionRow[], anonymized?: boolean): PdfSection {
  if (anonymized) {
    return {
      kind: 'table',
      heading: 'Comment Collection',
      head: [[respondentColumnHeader(true), 'NatCo', 'Country', 'Cognitive Activity', 'Question', 'Sub Scenario', 'Comment']],
      body: rows.map((r) => [r.email, r.opCoName ?? '—', r.country ?? '—', r.cognitiveActivity, r.question, r.subScenario, r.comment]),
    };
  }
  return {
    kind: 'table',
    heading: 'Comment Collection',
    head: [['Email', 'NatCo', 'Country', 'Designation', 'Cognitive Activity', 'Question', 'Sub Scenario', 'Comment']],
    body: rows.map((r) => [
      r.email,
      r.opCoName ?? '—',
      r.country ?? '—',
      r.designation ?? '—',
      r.cognitiveActivity,
      r.question,
      r.subScenario,
      r.comment,
    ]),
  };
}

// One heading + counts table + chart image per question (mirroring AnswerDistributionDrilldown's
// collapsible per-question layout on screen), plus — since a PDF can't be clicked — a
// respondent table under every (sub-scenario, option) cell that has at least one respondent,
// mirroring the on-screen click-to-expand RespondentTable.
export async function buildAnswerDistributionPdfSections(
  questions: QuestionDto[],
  subScenarios: SubScenarioDto[],
  entries: AnswerDrilldownEntryDto[],
  opCoScopeId?: string | null,
  anonymized?: boolean,
  // Each question's comments, listed under its block (EXECUTIVE_FEEDBACK_PLAN.md).
  comments: CommentDrilldownEntryDto[] = [],
): Promise<PdfSection[]> {
  const { countsByKey, respondentsByKey } = indexAnswerDistribution(entries, opCoScopeId);
  const scopedComments = opCoScopeId ? comments.filter((c) => c.respondent.opCoId === opCoScopeId) : comments;

  const sections: PdfSection[] = [{ kind: 'text', heading: 'Answer distribution', lines: [] }];
  for (const [index, q] of questions.entries()) {
    const availableOptions = new Set(q.options.map((o) => o.option));
    const availableOptionsOrdered = ANSWER_OPTIONS.filter((o) => availableOptions.has(o));

    sections.push({
      kind: 'text',
      heading: `${q.cognitiveActivity} — ${formatQuestionNumberLabel(index + 1, q)}`,
      lines: questionPdfLines(q.questionText, q.options),
    });
    sections.push({
      kind: 'table',
      head: [['Sub-scenario', ...ANSWER_OPTIONS.map((o) => `Option ${o}`)]],
      body: subScenarios.map((s) => {
        const counts = countsByKey.get(`${q.id}:${s.id}`);
        return [formatSubScenarioLabel(s), ...ANSWER_OPTIONS.map((o) => (availableOptions.has(o) ? String(counts?.[o] ?? 0) : '—'))];
      }),
    });

    const chartData = buildOptionCountsChartData(q, subScenarios, countsByKey, availableOptionsOrdered);
    const hasAnyCounts = chartData.some((row) => availableOptionsOrdered.some((o) => Number(row[o] ?? 0) > 0));
    if (hasAnyCounts) {
      const image = await captureChartImage(
        <OptionCountsChart data={chartData} options={availableOptionsOrdered} />,
        CHART_CAPTURE_WIDTH,
        OPTION_COUNTS_CHART_HEIGHT,
      );
      sections.push({ kind: 'image', dataUrl: image.dataUrl, width: image.width, height: image.height });
    }

    for (const s of subScenarios) {
      for (const o of availableOptionsOrdered) {
        const respondents = respondentsByKey.get(`${q.id}:${s.id}:${o}`) ?? [];
        if (respondents.length === 0) continue;
        sections.push({
          kind: 'table',
          heading: `${formatSubScenarioLabel(s)} — Option ${o} respondents`,
          head: [
            [respondentColumnHeader(anonymized), 'NatCo', 'Country', 'Working Domain', ...(anonymized ? [] : ['Designation']), 'Comment'],
          ],
          body: respondents.map((r) => [
            r.email,
            r.opCoName ?? '—',
            r.country ?? '—',
            r.workingDomain ?? '—',
            ...(anonymized ? [] : [r.designation ?? '—']),
            r.comment ?? '—',
          ]),
        });
      }
    }

    const questionComments = scopedComments.filter((c) => c.questionId === q.id);
    if (questionComments.length > 0) {
      sections.push({
        kind: 'table',
        heading: `Comments on ${formatQuestionNumberLabel(index + 1, q)}`,
        head: [[respondentColumnHeader(anonymized), 'NatCo', 'Sub Scenario', 'Comment']],
        body: questionComments.map((c) => [
          c.respondent.email,
          c.respondent.opCoName ?? '—',
          formatCommentSubScenarios(c, subScenarios),
          c.commentText,
        ]),
      });
    }
  }
  return sections;
}
