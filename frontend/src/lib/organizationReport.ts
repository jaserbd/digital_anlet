import type {
  AnswerDrilldownDto,
  BenchmarkRowDto,
  CognitiveActivitySummaryDto,
  CombinedBenchmarkRowDto,
  OrganizationGapDto,
  OrganizationQuestionnaireSummaryDto,
  QuestionnaireDto,
  SubScenarioDto,
} from '@anlet/shared';
import { buildCommentCollectionRows, buildCommentCollectionSheet } from '../components/CommentCollectionTable';
import { buildKeiCommentRows, buildKeiDistributionPdfSections, buildKeiResponsesSheet } from './keiDistribution';
import { buildAnswerMatrix } from './answerMatrix';
import { questionnaireInitials } from './questionnaireInitials';
import { buildBenchmarkSheet, buildCombinedBenchmarkSheet, buildNatCoStatusSheet, buildRespondentsSheet } from './sheetBuilders';
import { buildOrganizationGapPdfSections, buildOrganizationGapSheets } from './gap';
import type { XlsxSheet } from './exportXlsx';
import {
  buildAnswerDistributionPdfSections,
  buildBenchmarkPdfSections,
  buildCognitiveActivityPdfSections,
  buildCombinedBenchmarkPdfSections,
  buildCommentCollectionPdfSection,
  buildNatCoStatusPdfSections,
  buildRespondentsPdfSections,
} from './pdfSections';
import type { PdfSection } from './exportPdf';

// One loaded member questionnaire's worth of data — the same shape
// QuestionnaireExecutiveDetail.tsx's useQuestionnaireExecutiveData resolves to once all three
// of its queries have data (callers check readiness before building a report).
export interface OrganizationReportDetail {
  questionnaire: QuestionnaireDto;
  summary: OrganizationQuestionnaireSummaryDto;
  drilldown: AnswerDrilldownDto | undefined;
  // Targets and gap of the whole organization (PRE_CONSULTANT_PLAN.md M1).
  gap?: OrganizationGapDto;
  // The spider chart's data for its current NatCo/Country filter, and that filter in words
  // ("All NatCos · All countries") — PDF only (EXECUTIVE_FEEDBACK_PLAN.md). `summary` is null
  // when it couldn't be loaded, which the PDF says rather than silently leaving the chart out.
  cognitiveActivity?: { summary: CognitiveActivitySummaryDto | null; filterLabel: string };
}

// "NatCo: X · Country: Y" for the spider chart's filter ('' = all).
export function cognitiveFilterLabel(filters: { opCoId: string; country: string }, opCoName: (opCoId: string) => string | undefined): string {
  const natCo = filters.opCoId ? (opCoName(filters.opCoId) ?? 'selected NatCo') : 'All NatCos';
  const country = filters.country || 'All countries';
  return `${natCo} · ${country}`;
}

export type OrganizationReportBenchmarkPart =
  | { kind: 'single'; rows: BenchmarkRowDto[]; subScenarios: SubScenarioDto[]; showKeiColumn?: boolean }
  | { kind: 'combined'; rows: CombinedBenchmarkRowDto[] }
  | null;

// Shared by ExecutivePage.tsx (own org) and OrganizationDeepDivePage.tsx (any org) — both
// bundle the same shape of "organization overview" report: an optional benchmark/combined
// table, plus one Respondents + Comment Collection + Answer Matrix set per member
// questionnaire (1 for a plain HVS, 2 for the Core FM+Stability group). Only
// `hideOrganizationColumn` differs between the two callers (Executive's own-org view shows
// it, Deep-Dive's single-org view hides it, matching each page's on-screen table).
// Question comments followed by Key Effectiveness Indicator comments (NEW_HVS_PLAN.md Phase B).
function reportCommentRows(questionnaire: QuestionnaireDto, drilldown: AnswerDrilldownDto | undefined) {
  return [
    ...buildCommentCollectionRows(drilldown?.comments ?? [], questionnaire.questions, questionnaire.subScenarios),
    ...buildKeiCommentRows(drilldown?.keiResponses ?? [], questionnaire.effectivenessIndicators),
  ];
}

export function buildOrganizationReportSheets(
  benchmark: OrganizationReportBenchmarkPart,
  details: OrganizationReportDetail[],
  options?: { hideOrganizationColumn?: boolean },
): XlsxSheet[] {
  const sheets: XlsxSheet[] = [];
  // Says which version the numbers belong to (QUESTIONNAIRE_VERSIONS_PLAN.md).
  const versioned = details.filter((d) => d.questionnaire.versionLabel);
  if (versioned.length > 0) {
    sheets.push({
      name: 'Version',
      columns: [
        { header: 'Assessment', key: 'name' },
        { header: 'Version', key: 'version' },
      ],
      rows: versioned.map((d) => ({ name: d.questionnaire.name, version: d.questionnaire.versionLabel })),
    });
  }
  if (benchmark?.kind === 'combined') {
    sheets.push(buildCombinedBenchmarkSheet(benchmark.rows, options?.hideOrganizationColumn));
  } else if (benchmark?.kind === 'single') {
    sheets.push(
      buildBenchmarkSheet(benchmark.rows, benchmark.subScenarios, options?.hideOrganizationColumn, benchmark.showKeiColumn),
    );
  }
  for (const { questionnaire, summary, drilldown, gap } of details) {
    // Executives get anonymized data (ANONYMOUS_EXECUTIVE_PLAN.md): participation per NatCo, pseudonyms.
    const anonymized = summary.anonymized;
    const own: XlsxSheet[] = [
      ...(gap ? buildOrganizationGapSheets(gap, questionnaire) : []),
      anonymized ? buildNatCoStatusSheet(summary.natCoStatus) : buildRespondentsSheet(summary.respondents),
      buildCommentCollectionSheet(reportCommentRows(questionnaire, drilldown), false, anonymized),
      ...buildAnswerMatrix(questionnaire.questions, questionnaire.subScenarios, drilldown?.entries ?? [], anonymized),
    ];
    if (questionnaire.effectivenessIndicators.length > 0) {
      own.push(buildKeiResponsesSheet(questionnaire.effectivenessIndicators, drilldown?.keiResponses ?? [], anonymized));
    }
    // A combined view (Core FM + Stability) has the same sheets once per questionnaire — Excel
    // refuses duplicate names, so each is prefixed with its questionnaire ("Core-FM Respondents").
    const prefix = details.length > 1 ? `${questionnaireInitials(questionnaire)} ` : '';
    sheets.push(...own.map((sheet) => ({ ...sheet, name: `${prefix}${sheet.name}` })));
  }
  return sheets;
}

export async function buildOrganizationReportPdfSections(
  benchmark: OrganizationReportBenchmarkPart,
  details: OrganizationReportDetail[],
  options?: { hideOrganizationColumn?: boolean },
): Promise<PdfSection[]> {
  const sections: PdfSection[] = [];
  if (benchmark?.kind === 'combined') {
    sections.push(...(await buildCombinedBenchmarkPdfSections(benchmark.rows, options?.hideOrganizationColumn)));
  } else if (benchmark?.kind === 'single') {
    sections.push(
      ...(await buildBenchmarkPdfSections(
        benchmark.rows,
        benchmark.subScenarios,
        options?.hideOrganizationColumn,
        benchmark.showKeiColumn,
      )),
    );
  }
  for (const { questionnaire, summary, drilldown, cognitiveActivity, gap } of details) {
    const anonymized = summary.anonymized;
    if (gap) sections.push(...buildOrganizationGapPdfSections(gap, questionnaire));
    if (cognitiveActivity && !cognitiveActivity.summary) {
      sections.push({
        kind: 'text',
        heading: 'Cognitive Activity scores',
        lines: [`${questionnaire.name} — ${cognitiveActivity.filterLabel}`, 'The scores could not be loaded.'],
      });
    } else if (cognitiveActivity?.summary) {
      const { summary: ca, filterLabel } = cognitiveActivity;
      sections.push(
        ...(await buildCognitiveActivityPdfSections(
          ca.activities.filter((a) => a.averageScore != null).map((a) => ({ axis: a.cognitiveActivity, value: a.averageScore })),
          [
            `${questionnaire.name} — ${filterLabel}`,
            ...(ca.sampleSize > 0 ? [`Average: ${ca.averageFinalScore?.toFixed(2) ?? '—'} / 4 (${ca.sampleSize} submitted)`] : []),
          ],
        )),
      );
    }
    sections.push(
      ...(anonymized
        ? await buildNatCoStatusPdfSections(summary.natCoStatus)
        : await buildRespondentsPdfSections(summary.respondents)),
    );
    sections.push(buildCommentCollectionPdfSection(reportCommentRows(questionnaire, drilldown), anonymized));
    sections.push(
      ...(await buildAnswerDistributionPdfSections(
        questionnaire.questions,
        questionnaire.subScenarios,
        drilldown?.entries ?? [],
        undefined,
        anonymized,
        drilldown?.comments ?? [],
      )),
    );
    sections.push(...buildKeiDistributionPdfSections(questionnaire.effectivenessIndicators, drilldown?.keiResponses ?? [], anonymized));
  }
  return sections;
}
