// Questionnaires from the TM Forum files downloaded on 2026-12-25 (TMF_UPDATES_PLAN.md):
// - UPDATED_QUESTIONNAIRES: new versions of questionnaires already in the app. Each is a
//   questionnaire of its own that shares only the `family` with its predecessor
//   (QUESTIONNAIRE_VERSIONS_PLAN.md). RAN FM v3.0.1 has its own parser.
// - NEW_QUESTIONNAIRES: assessments the app didn't have.
// Dev/seed-time script only — see parseRanFmXlsx.ts's header comment.
//
// The "(R)" tag follows TM Forum's maturity: Alpha has it, Beta and GA don't.
//
// Source notes (criteria come from the Scoring sheet and the general scoring rule applies, as ever):
// - GB1502D: no leading scenario column; the Guideline numbers the two sub-scenarios in the
//   opposite order to the answer columns, so descriptions are matched by name, never by number.
// - GB1525D: Intent scores A=4, B=3, C=0 (no 2). The workbook also holds copies of the Core
//   questionnaires ("…_Orange" sheets), which are ignored.
// - GB1523D: one Guideline sheet for Microwave and OTN; each questionnaire keeps only its own
//   sub-scenario list. OTN's list describes the three categories, not its sub-scenarios.
// - GB1503D: only its OTN sheet is new; its IP sheet updates GB1503H in place
//   (parseReviewQuestionnaires.ts). OTN has its sub-scenario "Optical Negtwork Availability" spelled as on its Scoring sheet.
// - GB1503A, GB1524D: the Scoring sheets blend capability and indicator scores into a "High Value
//   Scenario score" — the KEI score stays separate here, as for every questionnaire.
// - GB1525E: "Other Subscenario" now weighs 0.1 (0 and dropped in v2.0.1), so it is answered.
// - GB1502B: the source answers its four KEIs once per sub-scenario; here, as everywhere, once per
//   response.
// - GB1524D: "Other sub-scenarios to be defined" has weight 0 and is dropped.
import type { ParsedQuestionnaire } from './parsedQuestionnaire.types';
import { extractNumberedSubScenarioLines, readFmSheets, readKeis, type FmSheetLayout, type KeiLayout } from './fmSheetParser';
import { readStandardGuideline } from './standardGuideline';
import { joinColumnText, readSheetRows, repoRootXlsxPath, toSubScenarioCode } from './xlsxParseUtils';
import { readWorkbook } from './readWorkbook';
import { PRIVATE_LINE_ASSURANCE_FILE, UPDATES_DIR } from './parseReviewQuestionnaires';

export { UPDATES_DIR };

export interface UpdatedQuestionnaireConfig {
  code: string;
  /** New versions: code of the first version, which names the family. */
  family?: string;
  /** Maturity Alpha at TM Forum: tagged "(R)", opt-in per project. */
  inReview?: boolean;
  sourceVersion: string;
  name: string;
  networkType: string;
  hvsCategory: string;
  hasE2ECheck: boolean;
  fileName: string;
  layout: Omit<FmSheetLayout, 'fileLabel'>;
  kei?: Omit<KeiLayout, 'fileLabel' | 'questionSheet' | 'scoringSheet'>;
  /** New versions, per question: the sortOrder of its equivalent in the previous one, or null. */
  previous?: (number | null)[];
  /** Context text from these Guideline rows (first column) instead of everything before the
   * answering table. */
  guidelineTextRows?: [number, number][];
  /** Service Capability used by the Guideline sheet, where it differs from the questionnaire's. */
  guidelineCapability?: Record<number, string>;
  /** Sheet with only a numbered introduction (first column), where there is no Guideline sheet. */
  introduction?: { sheet: string; rows: [number, number] };
  /** The Guideline's "Sub-scenario N" lines follow the answer columns but not their names. */
  numberedDescriptions?: boolean;
  /** Long column headers: "Name (scope note)" becomes "Name"; the note stays in the description. */
  shortSubScenarioNames?: boolean;
  renameSubScenarios?: Record<string, string>;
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
  {
    code: 'SERVICE_ASSURANCE_INDIVIDUAL_GB1503A_V2_1',
    family: 'SERVICE_ASSURANCE_INDIVIDUAL_GB1503A',
    sourceVersion: '2.1.0',
    name: 'Individual Services Service Assurance',
    networkType: 'Individual Services',
    hvsCategory: 'Service Assurance',
    hasE2ECheck: false,
    fileName: 'GB1503A_Individual_Services_Service_Assurance_Questionnaire_v2.1.0.xlsx',
    layout: {
      ...COMMON,
      questionSheet: 'Questionnaire',
      scoringSheet: 'Scoring',
      subScenarioNameRow: 1,
      subScenarioWeightRow: 2,
      subScenarioColumnStart: 10, // K
      subScenarioCount: 3,
      questionRows: [3, 10],
      scoringRowOffset: 1,
      scoringTextCheckColumn: [2, 4],
      standardSourceColumn: 9,
    },
    kei: { rows: [14, 15], scoringRowOffset: 0, scoringCriteriaColumn: 5, noteRow: 18 },
    previous: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  {
    code: 'IP_QUALITY_OPT_GB1525E_V2_0_2',
    family: 'IP_QUALITY_OPT_GB1525E',
    sourceVersion: '2.0.2',
    name: 'IP Network Quality Optimization',
    networkType: 'IP',
    hvsCategory: 'Quality Optimization',
    hasE2ECheck: true,
    fileName: 'GB1525E_IP_Network_Quality_Optimization_Questionnaire_v2.0.2.xlsx',
    layout: {
      ...COMMON,
      questionSheet: 'IP Network-Quality Optimization',
      scoringSheet: 'Scoring',
      subScenarioNameRow: 1,
      subScenarioWeightRow: 2,
      subScenarioColumnStart: 15, // P
      subScenarioCount: 4,
      questionRows: [3, 9],
      scoringRowOffset: 1,
      complianceColumn: 9,
      standardSourceColumn: 10,
    },
    kei: { rows: [14, 14], scoringRowOffset: 4, scoringCriteriaColumn: 4, noteRow: null },
    introduction: { sheet: 'Introduction', rows: [1, 5] },
    renameSubScenarios: { 'Other Subscenario': 'Other sub-scenario' },
    previous: [0, 1, 2, 3, 4, 5, 6],
  },
];

export const NEW_QUESTIONNAIRES: UpdatedQuestionnaireConfig[] = [
  {
    code: 'SERVICE_ASSURANCE_OTN_PRIVATE_LINE_GB1503D',
    sourceVersion: '2.0.0',
    name: 'OTN Private Line Service Assurance',
    networkType: 'OTN Private Line',
    hvsCategory: 'Service Assurance',
    hasE2ECheck: false,
    fileName: PRIVATE_LINE_ASSURANCE_FILE,
    layout: {
      ...COMMON,
      questionSheet: 'OTN PL Service Assurance',
      scoringSheet: 'Scoring-OTN PL',
      subScenarioNameRow: 1,
      subScenarioWeightRow: 2,
      subScenarioColumnStart: 9, // J
      subScenarioCount: 4,
      questionRows: [3, 10],
      scoringRowOffset: 0,
      scoringTextCheckColumn: [2, 4],
    },
    renameSubScenarios: { 'Optical Negtwork Availability': 'Optical Network Availability' },
  },
  {
    code: 'SERVICE_DELIVERY_INDIVIDUAL_GB1502A',
    sourceVersion: '1.0.0',
    inReview: true,
    name: 'Individual Services Service Delivery',
    networkType: 'Individual Services',
    hvsCategory: 'Service Delivery',
    hasE2ECheck: true,
    fileName: 'GB1502A_Individual_Services_Delivery_Questionnaire_v1.0.0-20260122.xlsx',
    layout: {
      ...COMMON,
      questionSheet: 'Service Delivery Questionnaire',
      scoringSheet: 'Scoring',
      subScenarioNameRow: 1,
      subScenarioWeightRow: 2,
      subScenarioColumnStart: 9, // J
      subScenarioCount: 4,
      questionRows: [3, 9],
      scoringRowOffset: 1,
      scoringTextCheckColumn: [2, 4],
    },
    numberedDescriptions: true,
    shortSubScenarioNames: true,
  },
  {
    code: 'SERVICE_DELIVERY_HBB_GB1502B',
    sourceVersion: '1.0.0',
    inReview: true,
    name: 'Home Broadband Service Delivery',
    networkType: 'Home Broadband',
    hvsCategory: 'Service Delivery',
    hasE2ECheck: false,
    fileName: 'GB1502B_Home_Broadband_Service_Delivery_Questionnaire_v1.0.0.xlsx',
    layout: {
      ...COMMON,
      questionSheet: 'HBB Service Delivery',
      scoringSheet: 'Scoring',
      subScenarioNameRow: 1,
      subScenarioWeightRow: 2,
      subScenarioColumnStart: 9, // J
      subScenarioCount: 6,
      questionRows: [3, 11],
      scoringRowOffset: 1,
      scoringTextCheckColumn: [2, 4],
    },
    kei: { rows: [15, 18], scoringRowOffset: 2, scoringCriteriaColumn: 5, noteRow: 20 },
    shortSubScenarioNames: true,
    renameSubScenarios: {
      'Access technology migration for an existing customer/Service relocation with access re-provisioning':
        'Access technology migration or service relocation',
    },
  },
  {
    code: 'PROBLEM_MGMT_HBB_GB1505B',
    sourceVersion: '1.0.0',
    inReview: true,
    name: 'Home Broadband Problem Management',
    networkType: 'Home Broadband',
    hvsCategory: 'Problem Management',
    hasE2ECheck: true,
    fileName: 'GB1505B_Home Broadband_Problem_Management_Questionnaire_v1.0.0.xlsx',
    layout: {
      ...COMMON,
      questionSheet: 'Problem Management',
      scoringSheet: 'Scoring',
      subScenarioNameRow: 1,
      subScenarioWeightRow: 2,
      subScenarioColumnStart: 11, // L
      subScenarioCount: 2,
      questionRows: [3, 10],
      scoringRowOffset: 1,
      scoringTextCheckColumn: [2, 4],
      complianceColumn: 9,
      standardSourceColumn: 10,
    },
    numberedDescriptions: true,
  },
  {
    code: 'TRANSPORT_CHANGE_MGMT_GB1524D',
    sourceVersion: '1.1.0',
    inReview: true,
    name: 'Transport Network Change Management',
    networkType: 'Transport',
    hvsCategory: 'Change Management',
    hasE2ECheck: false,
    fileName: 'GB1524D_Transport_Network_Change_Management_Questionnaire_v1.1.0.xlsx',
    layout: {
      ...COMMON,
      questionSheet: 'Questionnaire',
      scoringSheet: 'Scoring',
      subScenarioNameRow: 1,
      subScenarioWeightRow: 2,
      subScenarioColumnStart: 10, // K
      subScenarioCount: 5,
      dropPlaceholderSubScenarios: true,
      questionRows: [3, 11],
      scoringRowOffset: 1,
      scoringTextCheckColumn: [2, 4],
      standardSourceColumn: 9,
    },
    kei: { rows: [16, 17], scoringRowOffset: -1, scoringCriteriaColumn: 5, noteRow: null },
  },
];

const normalized = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** The Guideline line describing a sub-scenario, found by its name ("Name: …", "Name.…"). GB1502B
 * ends that line with the weight and describes the sub-scenario in the next one. */
function describedAs(name: string, guidelineText: string | null): string | null {
  const lines = (guidelineText ?? '').split(/\r?\n/).filter((line) => line.trim());
  for (const [i, line] of lines.entries()) {
    const text = line.replace(/^\s*Sub-?scenario[\s-]*\d+\s*[:.]\s*/i, '').trim();
    if (text.length <= name.length || !normalized(text).startsWith(normalized(name).replace(/s$/, ''))) continue;
    const heading = /^(.*?)\s*\(weight [^)]*\)$/.exec(text);
    return heading ? `${heading[1]}: ${lines[i + 1]!.trim()}` : text;
  }
  return null;
}

function readContext(
  workbook: ReturnType<typeof readWorkbook>,
  config: UpdatedQuestionnaireConfig,
  questions: ReturnType<typeof readFmSheets>['questions'],
): { text: string | null; answeringGuidelines: Map<number, string> } {
  if (config.introduction) {
    const rows = readSheetRows(workbook, config.introduction.sheet, config.fileName);
    return { text: joinColumnText(rows, 0, [config.introduction.rows]), answeringGuidelines: new Map() };
  }
  const guideline = readStandardGuideline(
    workbook,
    config.fileName,
    questions.map((q) => ({
      ...q,
      serviceCapability: config.guidelineCapability?.[q.sortOrder] ?? q.serviceCapability,
    })),
  );
  if (!config.guidelineTextRows) return guideline;
  const rows = readSheetRows(workbook, 'Guideline', config.fileName);
  return { ...guideline, text: joinColumnText(rows, 0, config.guidelineTextRows) };
}

export function parseUpdatedQuestionnaire(config: UpdatedQuestionnaireConfig): ParsedQuestionnaire {
  const fileLabel = config.fileName;
  const workbook = readWorkbook(repoRootXlsxPath(`${UPDATES_DIR}/${config.fileName}`));
  const { subScenarios, questions } = readFmSheets(workbook, { fileLabel, ...config.layout });
  if (config.previous && questions.length !== config.previous.length) {
    throw new Error(`${fileLabel}: ${questions.length} questions, but ${config.previous.length} predecessors configured`);
  }
  const { text: guidelineText, answeringGuidelines } = readContext(workbook, config, questions);
  const numberedLines = config.numberedDescriptions
    ? extractNumberedSubScenarioLines((guidelineText ?? '').split('\n\n'))
    : new Map<number, string>();

  return {
    code: config.code,
    ...(config.family ? { family: config.family, version: 2 } : {}),
    sourceVersion: config.sourceVersion,
    inReview: config.inReview ?? false,
    name: config.name,
    networkType: config.networkType,
    hvsCategory: config.hvsCategory,
    hasE2ECheck: config.hasE2ECheck,
    guidelineText,
    subScenarios: subScenarios.map((s) => {
      const renamed = config.renameSubScenarios?.[s.name] ?? s.name;
      const name = config.shortSubScenarioNames ? renamed.replace(/\s*\([^)]*\)$/, '') : renamed;
      const description = numberedLines.get(s.sortOrder + 1) ?? describedAs(name, guidelineText) ?? describedAs(s.name, guidelineText);
      return {
        ...s,
        name,
        code: toSubScenarioCode(name),
        description: description ?? (renamed === s.name ? s.description : renamed),
      };
    }),
    questions: questions.map((q) => ({
      ...q,
      serviceCapability: q.serviceCapability.replace(/\s+/g, ' '), // GB1502D wraps them by hand
      answeringGuideline: answeringGuidelines.get(q.sortOrder) ?? null,
      previousSortOrder: config.previous?.[q.sortOrder] ?? null,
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

export function parseNewQuestionnaires(): ParsedQuestionnaire[] {
  return NEW_QUESTIONNAIRES.map(parseUpdatedQuestionnaire);
}
