// New versions of questionnaires already in the app, from the TM Forum files downloaded on
// 2026-12-25 (TMF_UPDATES_PLAN.md). Each is a questionnaire of its own that shares only the
// `family` with its predecessor (QUESTIONNAIRE_VERSIONS_PLAN.md). RAN FM v3.0.1 has its own parser.
// Dev/seed-time script only — see parseRanFmXlsx.ts's header comment.
//
// Approved at TM Forum with maturity Beta, so none carries the "(R)" tag — unlike the first
// versions of GB1502D, GB1504B and GB1525D.
//
// Source notes (criteria come from the Scoring sheet and the general scoring rule applies, as ever):
// - GB1502D: no leading scenario column; the Guideline numbers the two sub-scenarios in the
//   opposite order to the answer columns, so descriptions are matched by name, never by number.
// - GB1525D: Intent scores A=4, B=3, C=0 (no 2). The workbook also holds copies of the Core
//   questionnaires ("…_Orange" sheets), which are ignored.
// - GB1523D: one Guideline sheet for Microwave and OTN; each questionnaire keeps only its own
//   sub-scenario list. OTN's list describes the three categories, not its sub-scenarios.
import type { ParsedQuestionnaire } from './parsedQuestionnaire.types';
import { readFmSheets, readKeis, type FmSheetLayout, type KeiLayout } from './fmSheetParser';
import { readStandardGuideline } from './standardGuideline';
import { joinColumnText, readSheetRows, repoRootXlsxPath } from './xlsxParseUtils';
import { readWorkbook } from './readWorkbook';

export const UPDATES_DIR = 'tmf_updates/2026-12-25';

export interface UpdatedQuestionnaireConfig {
  code: string;
  /** Code of the first version, which names the family. */
  family: string;
  sourceVersion: string;
  name: string;
  networkType: string;
  hvsCategory: string;
  hasE2ECheck: boolean;
  fileName: string;
  layout: Omit<FmSheetLayout, 'fileLabel'>;
  kei?: Omit<KeiLayout, 'fileLabel' | 'questionSheet' | 'scoringSheet'>;
  /** Per question: the sortOrder of its equivalent in the previous version, or null. */
  previous: (number | null)[];
  /** Context text from these Guideline rows (first column) instead of everything before the
   * answering table. */
  guidelineTextRows?: [number, number][];
  /** Service Capability used by the Guideline sheet, where it differs from the questionnaire's. */
  guidelineCapability?: Record<number, string>;
}

const COMMON = { categoryRow: null, complianceColumn: null, standardSourceColumn: null };
const TRANSPORT_FM_FILE = 'GB1523D_Transport_Network_Fault_Management_Microwave_OTN_Questionnaire_v2.1.1.xlsx';

// Row and column numbers below are 0-based (row 4 = spreadsheet row 5, column 9 = J).
export const UPDATED_QUESTIONNAIRES: UpdatedQuestionnaireConfig[] = [
  {
    code: 'FIXED_ACCESS_FM_GB1523C_V1_1',
    family: 'FIXED_ACCESS_FM_GB1523C',
    sourceVersion: '1.1.0',
    name: 'Fixed Access Network Fault Management',
    networkType: 'Fixed Access',
    hvsCategory: 'Fault Management',
    hasE2ECheck: true,
    fileName: 'GB1523C_Fixed Access Network Fault Management Questionnaire_v1.1.0 (Beta).xlsx',
    layout: {
      ...COMMON,
      questionSheet: 'Questionnaire',
      scoringSheet: 'Scoring',
      subScenarioNameRow: 2,
      subScenarioWeightRow: 3,
      subScenarioColumnStart: 9, // J
      subScenarioCount: 4,
      questionRows: [4, 12],
      scoringRowOffset: -1,
      scoringTextCheckColumn: [2, 4],
      standardSourceColumn: 13, // N "Reference"
    },
    previous: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  },
  {
    code: 'TRANSPORT_MW_FM_GB1523D_V2_1_1',
    family: 'TRANSPORT_MW_FM_GB1523D',
    sourceVersion: '2.1.1',
    name: 'Transport Microwave Fault Management',
    networkType: 'Transport',
    hvsCategory: 'Fault Management',
    hasE2ECheck: false,
    fileName: TRANSPORT_FM_FILE,
    layout: {
      questionSheet: 'Questionnaire Microwave',
      scoringSheet: 'Scoring_Microwave',
      categoryRow: 1,
      subScenarioNameRow: 2,
      subScenarioWeightRow: 3,
      subScenarioColumnStart: 11, // L
      subScenarioCount: 4,
      questionRows: [4, 11],
      scoringRowOffset: -1,
      scoringTextCheckColumn: [2, 4],
      complianceColumn: 9,
      standardSourceColumn: 10,
    },
    kei: { rows: [15, 16], scoringRowOffset: -1, scoringCriteriaColumn: 5, noteRow: 18 },
    // "Intent Translation" and "Intent Fulfilment" (0 and 1) became one question.
    previous: [0, 2, 3, 4, 5, 6, 7, 8],
    guidelineTextRows: [[1, 13], [16, 21], [40, 46]],
  },
  {
    code: 'TRANSPORT_OTN_FM_GB1523D_V2_1_1',
    family: 'TRANSPORT_OTN_FM_GB1523D',
    sourceVersion: '2.1.1',
    name: 'Transport OTN Fault Management',
    networkType: 'Transport',
    hvsCategory: 'Fault Management',
    hasE2ECheck: false,
    fileName: TRANSPORT_FM_FILE,
    layout: {
      questionSheet: 'OTN Questionnaire',
      scoringSheet: 'Scoring_OTN',
      categoryRow: 1,
      subScenarioNameRow: 2,
      subScenarioWeightRow: 3,
      subScenarioColumnStart: 11, // L
      subScenarioCount: 6,
      questionRows: [4, 11],
      scoringRowOffset: 0,
      scoringTextCheckColumn: [2, 4],
      complianceColumn: 9,
      standardSourceColumn: 10,
    },
    kei: { rows: [15, 18], scoringRowOffset: 0, scoringCriteriaColumn: 5, noteRow: 20 },
    previous: [0, 1, 2, 3, 4, 5, 6, 7],
    guidelineTextRows: [[1, 13], [23, 26], [40, 46]],
    guidelineCapability: { 0: 'Intent Translation & Fulfilment', 6: 'Evaluation and decision-making' },
  },
  {
    code: 'TRANSPORT_OTN_QUALITY_OPT_GB1525D_V2',
    family: 'TRANSPORT_OTN_QUALITY_OPT_GB1525D',
    sourceVersion: '2.0.0',
    name: 'Transport (OTN) Network Quality Optimization',
    networkType: 'Transport',
    hvsCategory: 'Quality Optimization',
    hasE2ECheck: false,
    fileName: 'GB1525D Transport Network Quality Optimization Questionnaire v2.0.0.xlsx',
    layout: {
      ...COMMON,
      questionSheet: 'OTN Quality Optimization',
      scoringSheet: 'Scoring',
      subScenarioNameRow: 1,
      subScenarioWeightRow: 2,
      subScenarioColumnStart: 9, // J
      subScenarioCount: 3,
      questionRows: [3, 10],
      scoringRowOffset: 1,
      scoringTextCheckColumn: [2, 4],
    },
    previous: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  {
    code: 'SERVICE_DELIVERY_PRIVATE_LINE_GB1502D_V1_1',
    family: 'SERVICE_DELIVERY_PRIVATE_LINE_GB1502D',
    sourceVersion: '1.1.0',
    name: 'Private Line Service Delivery',
    networkType: 'Private Line',
    hvsCategory: 'Service Delivery',
    hasE2ECheck: false,
    fileName: 'GB1502D_Private_Line_Service_Delivery_Questionnaire_v1.1.0.xlsx',
    layout: {
      ...COMMON,
      questionSheet: 'Service Delivery Questionnaire',
      scoringSheet: 'Scoring',
      questionColumnShift: -1,
      subScenarioNameRow: 1,
      subScenarioWeightRow: 2,
      subScenarioColumnStart: 8, // I
      subScenarioCount: 2,
      questionRows: [3, 10],
      scoringRowOffset: 0,
      scoringTextCheckColumn: [2, 4],
    },
    // "Networking Scheme Generation" replaces two configuration questions — no single predecessor.
    previous: [0, 1, null, 2, 5, 6, 7, 8],
  },
  {
    code: 'COMPLAINT_HANDLING_HBB_GB1504B_V3',
    family: 'COMPLAINT_HANDLING_HBB_GB1504B',
    sourceVersion: '3.0.0',
    name: 'Home Broadband Complaint Handling',
    networkType: 'Home Broadband',
    hvsCategory: 'Complaint Handling',
    hasE2ECheck: true,
    fileName: 'GB1504B_HBB_Complaint_Handling_Questionnaire_v3.0.0.xlsx',
    layout: {
      ...COMMON,
      questionSheet: 'HBB Complaint Handling',
      scoringSheet: 'Scoring',
      subScenarioNameRow: 1,
      subScenarioWeightRow: 2,
      subScenarioColumnStart: 13, // N (J-M hold inline criteria)
      subScenarioCount: 3,
      questionRows: [3, 10],
      scoringRowOffset: 1,
      scoringTextCheckColumn: [2, 4],
    },
    // Two questions are new; "Self-Diagnosis" and "Continuous Learning" were dropped.
    previous: [0, 2, null, 3, 4, null, 6, 7],
  },
];

const normalized = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** The Guideline line describing a sub-scenario, found by its name ("Name: …", "Name.…"). */
function describedAs(name: string, guidelineText: string | null): string | null {
  for (const line of (guidelineText ?? '').split(/\r?\n/)) {
    const text = line.replace(/^\s*Sub-?scenario[\s-]*\d+\s*[:.]\s*/i, '').trim();
    if (text.length > name.length && normalized(text).startsWith(normalized(name))) return text;
  }
  return null;
}

export function parseUpdatedQuestionnaire(config: UpdatedQuestionnaireConfig): ParsedQuestionnaire {
  const fileLabel = config.fileName;
  const workbook = readWorkbook(repoRootXlsxPath(`${UPDATES_DIR}/${config.fileName}`));
  const { subScenarios, questions } = readFmSheets(workbook, { fileLabel, ...config.layout });
  if (questions.length !== config.previous.length) {
    throw new Error(`${fileLabel}: ${questions.length} questions, but ${config.previous.length} predecessors configured`);
  }

  const guideline = readStandardGuideline(
    workbook,
    fileLabel,
    questions.map((q) => ({
      ...q,
      serviceCapability: config.guidelineCapability?.[q.sortOrder] ?? q.serviceCapability,
    })),
  );
  const guidelineText = config.guidelineTextRows
    ? joinColumnText(readSheetRows(workbook, 'Guideline', fileLabel), 0, config.guidelineTextRows)
    : guideline.text;

  return {
    code: config.code,
    family: config.family,
    version: 2,
    sourceVersion: config.sourceVersion,
    name: config.name,
    networkType: config.networkType,
    hvsCategory: config.hvsCategory,
    hasE2ECheck: config.hasE2ECheck,
    guidelineText,
    subScenarios: subScenarios.map((s) => ({
      ...s,
      description: describedAs(s.name, guidelineText) ?? s.description,
    })),
    questions: questions.map((q) => ({
      ...q,
      serviceCapability: q.serviceCapability.replace(/\s+/g, ' '), // GB1502D wraps them by hand
      answeringGuideline: guideline.answeringGuidelines.get(q.sortOrder) ?? null,
      previousSortOrder: config.previous[q.sortOrder] ?? null,
    })),
    ...(config.kei
      ? readKeis(workbook, {
          fileLabel,
          questionSheet: config.layout.questionSheet,
          scoringSheet: config.layout.scoringSheet,
          ...config.kei,
        })
      : { effectivenessIndicators: [], keiNote: null }),
  };
}

export function parseUpdatedQuestionnaires(): ParsedQuestionnaire[] {
  return UPDATED_QUESTIONNAIRES.map(parseUpdatedQuestionnaire);
}
