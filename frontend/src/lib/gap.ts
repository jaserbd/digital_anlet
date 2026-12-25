import type { GapDto, OrganizationGapDto, QuestionnaireDto } from '@anlet/shared';
import { formatQuestionNumberLabel } from './cognitiveActivity';
import type { PdfSection } from './exportPdf';
import type { XlsxSheet } from './exportXlsx';

// Gap as shown on screen and in exports (PRE_CONSULTANT_PLAN.md M1).

export interface GapRow {
  questionId: string;
  label: string;
  todayLevel: number | null;
  targetLevel: number;
  scoreEffect: number;
  /** The question's share of the score, 0-1. */
  weight: number;
  /** TM Forum's own wording; null when nothing is below the target. */
  todayText: string | null;
  neededText: string;
}

export function gapRows(gap: GapDto, questionnaire: QuestionnaireDto): GapRow[] {
  return gap.questions.flatMap((row) => {
    const index = questionnaire.questions.findIndex((q) => q.id === row.questionId);
    const question = questionnaire.questions[index];
    if (!question) return [];
    const text = (option: string | null) => question.options.find((o) => o.option === option)?.text ?? null;
    return [
      {
        questionId: row.questionId,
        label: formatQuestionNumberLabel(index + 1, question),
        todayLevel: row.todayLevel,
        targetLevel: row.targetLevel,
        scoreEffect: row.scoreEffect,
        weight: question.weight,
        todayText: text(row.todayOption),
        neededText: text(row.neededOption) ?? '',
      },
    ];
  });
}

/** Today and target can each round differently from their distance, so subtract what is shown. */
export function shownGap(today: number, target: number): string {
  return Math.max(0, target - Number(today.toFixed(2))).toFixed(2);
}

const effect = (value: number) => `+${value.toFixed(2)}`;

export function buildGapPdfSections(gap: GapDto, questionnaire: QuestionnaireDto): PdfSection[] {
  return [
    {
      kind: 'text',
      heading: 'Gap to target',
      lines: [`Today: ${gap.todayScore.toFixed(2)} · Target: ${gap.targetLevel} · Gap: ${shownGap(gap.todayScore, gap.targetLevel)}`],
    },
    {
      kind: 'table',
      head: [['Capability', 'Today', 'Target', 'Score effect', 'Needed for the target']],
      body: gapRows(gap, questionnaire).map((r) => [
        r.label,
        r.todayLevel?.toFixed(2) ?? '—',
        r.targetLevel,
        effect(r.scoreEffect),
        r.todayText ? r.neededText : 'Reached',
      ]),
    },
  ];
}

const natCoTable = (data: OrganizationGapDto) =>
  data.natCos.map((n) => ({
    natCo: n.opCoName ?? 'No NatCo yet',
    submitted: n.submittedCount,
    today: n.todayScore != null ? Number(n.todayScore.toFixed(2)) : '',
    target: n.target?.level ?? '',
    year: n.target?.year ?? '',
    gap: n.todayScore != null && n.target ? Number(Math.max(0, n.target.level - n.todayScore).toFixed(2)) : '',
  }));

export function buildOrganizationGapSheets(data: OrganizationGapDto, questionnaire: QuestionnaireDto): XlsxSheet[] {
  const sheets: XlsxSheet[] = [];
  if (data.natCos.some((n) => n.target)) {
    sheets.push({
      name: 'Targets',
      columns: [
        { header: 'NatCo', key: 'natCo' },
        { header: 'Submitted', key: 'submitted' },
        { header: 'Today', key: 'today' },
        { header: 'Target', key: 'target' },
        { header: 'Year', key: 'year' },
        { header: 'Gap', key: 'gap' },
      ],
      rows: natCoTable(data),
    });
  }
  if (data.gap) {
    sheets.push({
      name: 'Gap',
      columns: [
        { header: 'Capability', key: 'label' },
        { header: 'Today', key: 'today' },
        { header: 'Target', key: 'target' },
        { header: 'Score effect', key: 'effect' },
        { header: 'Today (most frequent)', key: 'todayText' },
        { header: 'Needed for the target', key: 'neededText' },
      ],
      rows: gapRows(data.gap, questionnaire).map((r) => ({
        label: r.label,
        today: r.todayLevel != null ? Number(r.todayLevel.toFixed(2)) : '',
        target: r.targetLevel,
        effect: Number(r.scoreEffect.toFixed(2)),
        todayText: r.todayText ?? 'Reached',
        neededText: r.neededText,
      })),
    });
  }
  return sheets;
}

export function buildOrganizationGapPdfSections(data: OrganizationGapDto, questionnaire: QuestionnaireDto): PdfSection[] {
  const sections: PdfSection[] = data.gap ? buildGapPdfSections(data.gap, questionnaire) : [];
  if (data.natCos.some((n) => n.target)) {
    sections.push({
      kind: 'table',
      heading: 'Target per NatCo',
      head: [['NatCo', 'Submitted', 'Today', 'Target', 'Year', 'Gap']],
      body: natCoTable(data).map((r) => [r.natCo, r.submitted, r.today, r.target, r.year, r.gap].map((v) => (v === '' ? '—' : v))),
    });
  }
  return sections;
}

export interface LevelTile {
  label: string;
  value: string;
  highlight?: boolean;
}

export function gapTiles(today: number, target: number, year?: number | null): LevelTile[] {
  return [
    { label: 'Today', value: today.toFixed(2), highlight: true },
    { label: year ? `Target ${year}` : 'Target', value: String(target) },
    { label: 'Gap', value: shownGap(today, target) },
  ];
}
