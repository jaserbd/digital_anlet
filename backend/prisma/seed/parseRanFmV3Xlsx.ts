// Parses RAN Fault Management v3.0.1 (TM Forum GB1523A, GA) out of RAN_FM_v3.0.1.xlsx — the
// successor of RAN_FM.xlsx (GB1059A v2.0.0, parseRanFmXlsx.ts). Every question was reworded and
// options, weights and criteria changed, so it is a second *version* of the same assessment, a
// questionnaire of its own that shares only the family (QUESTIONNAIRE_VERSIONS_PLAN.md).
// Dev/seed-time script only — see parseRanFmXlsx.ts's header comment.
//
// Source notes: some weights are typed as text ("15%\n", read by parseWeight); the workbook also
// keeps the superseded v2.1 sheet ("RAN - Fault Management V2.1 Rev"), which is ignored; the
// Scoring sheet calls the first KEI "Predtiction Tickets Ratio" where the questionnaire says
// "Proactive Maintenance Ticket Ratio" — same row, weight and description.
import type { ParsedQuestionnaire } from './parsedQuestionnaire.types';
import { readFmSheets, readKeis } from './fmSheetParser';
import { readStandardGuideline } from './standardGuideline';
import { repoRootXlsxPath } from './xlsxParseUtils';
import { readWorkbook } from './readWorkbook';

export const RAN_FM_V3_FILE = 'RAN_FM_v3.0.1.xlsx';
const QUESTION_SHEET = 'RAN - Fault Management';

export function parseRanFmV3Xlsx(xlsxPath?: string): ParsedQuestionnaire {
  const workbook = readWorkbook(xlsxPath ?? repoRootXlsxPath(RAN_FM_V3_FILE));

  const { subScenarios, questions } = readFmSheets(workbook, {
    fileLabel: RAN_FM_V3_FILE,
    questionSheet: QUESTION_SHEET,
    scoringSheet: 'Scoring',
    categoryRow: null,
    subScenarioNameRow: 1,
    subScenarioWeightRow: 2,
    subScenarioColumnStart: 11, // L
    subScenarioCount: 5,
    questionRows: [3, 10], // rows 4-11
    scoringRowOffset: 1,
    scoringTextCheckColumn: [2, 4],
    complianceColumn: 9,
    standardSourceColumn: 10,
  });
  const guideline = readStandardGuideline(workbook, RAN_FM_V3_FILE, questions);

  return {
    code: 'RAN_FM_GB1523A_V3',
    family: 'RAN_FM_GB1059A',
    version: 2,
    sourceVersion: '3.0.1',
    name: 'RAN Fault Management',
    networkType: 'RAN',
    hvsCategory: 'Fault Management',
    hasE2ECheck: true,
    guidelineText: guideline.text,
    subScenarios,
    // The same 8 capabilities in the same order as v2, so each question has a predecessor.
    questions: questions.map((q) => ({
      ...q,
      answeringGuideline: guideline.answeringGuidelines.get(q.sortOrder) ?? null,
      previousSortOrder: q.sortOrder,
    })),
    ...readKeis(workbook, {
      fileLabel: RAN_FM_V3_FILE,
      questionSheet: QUESTION_SHEET,
      scoringSheet: 'Scoring',
      rows: [14, 16], // rows 15-17
      scoringRowOffset: 1,
      scoringCriteriaColumn: 5,
      fixedCriteria: { A: 4, B: 3, C: 2 }, // = Scoring!F16:H18; skips the name check, see above
      noteRow: 18,
    }),
  };
}
