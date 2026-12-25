import { describe, expect, it } from 'vitest';
import type { ParsedQuestionnaire } from './parsedQuestionnaire.types';
import { scoreAnswers, scoreDemoAnswers } from './demoAnswers.testUtils';
import { parseFixedAccessXlsx } from './parseFixedAccessXlsx';
import { parseReviewQuestionnaires } from './parseReviewQuestionnaires';
import { parseTransportMicrowaveXlsx, parseTransportOtnXlsx } from './parseTransportXlsx';
import {
  NEW_QUESTIONNAIRES,
  UPDATED_QUESTIONNAIRES,
  UPDATES_DIR,
  parseNewQuestionnaires,
  parseUpdatedQuestionnaires,
} from './parseUpdatedQuestionnaires';

const updated = Object.fromEntries(parseUpdatedQuestionnaires().map((p) => [p.family!, p]));
const first = Object.fromEntries(
  [parseFixedAccessXlsx(), parseTransportMicrowaveXlsx(), parseTransportOtnXlsx(), ...parseReviewQuestionnaires()].map((p) => [p.code, p]),
) as Record<string, ParsedQuestionnaire>;

// [family, questions, sub-scenario weights, top score per question, KEI weights, demo score cached by Excel, E2E]
const EXPECTED: [string, number[], number[], number[], number, number][] = [
  ['FIXED_ACCESS_FM_GB1523C', [0.4, 0.3, 0.15, 0.15], [4, 3, 4, 4, 4, 4, 4, 4, 2], [], 4, 1],
  // Excel caches 2.41: its 4th column answers D on two A-C questions, which the app can't produce.
  ['TRANSPORT_MW_FM_GB1523D', [0.3, 0.2, 0.3, 0.2], [4, 3, 4, 4, 4, 4, 4, 2], [0.6, 0.4], 2.45, 0.3],
  ['TRANSPORT_OTN_FM_GB1523D', [0.1, 0.45, 0.2, 0.1, 0.1, 0.05], [4, 3, 4, 4, 4, 4, 4, 3], [0.3, 0.3, 0.2, 0.2], 0.9, 0],
  ['TRANSPORT_OTN_QUALITY_OPT_GB1525D', [0.6, 0.25, 0.15], [4, 3, 4, 4, 4, 4, 4, 2], [], 1.35, 0],
  ['SERVICE_DELIVERY_PRIVATE_LINE_GB1502D', [0.5, 0.5], [4, 3, 4, 4, 4, 2, 4, 3], [], 3.555, 0],
  ['COMPLAINT_HANDLING_HBB_GB1504B', [0.4, 0.35, 0.25], [4, 3, 4, 4, 4, 4, 4, 3], [], 4, 1],
  ['SERVICE_ASSURANCE_INDIVIDUAL_GB1503A', [0.2, 0.4, 0.4], [4, 3, 4, 4, 4, 4, 4, 2], [0.5, 0.5], 4, 1],
  ['IP_QUALITY_OPT_GB1525E', [0.3, 0.4, 0.2, 0.1], [4, 4, 3, 4, 4, 4, 3], [1], 1, 0],
];

describe('parseUpdatedQuestionnaires', () => {
  it('covers the eight updates, each once', () => {
    expect(Object.keys(updated).sort()).toEqual(EXPECTED.map(([family]) => family).sort());
  });

  describe.each(EXPECTED)('%s', (family, subScenarioWeights, topScores, keiWeights, demoScore, demoE2E) => {
    const p = updated[family]!;
    const previous = first[family]!;

    it('is a second version beside the first one, without the review tag', () => {
      expect(p.code).not.toBe(previous.code);
      expect([p.version, p.inReview ?? false]).toEqual([2, false]);
      expect(previous.sourceVersion).toBeTruthy();
      expect(p.sourceVersion).not.toBe(previous.sourceVersion);
      expect([p.name, p.networkType, p.hvsCategory, p.hasE2ECheck]).toEqual([
        previous.name, previous.networkType, previous.hvsCategory, previous.hasE2ECheck,
      ]);
    });

    it('reads questions, sub-scenarios and KEIs with their weights and top scores', () => {
      expect(p.subScenarios.map((s) => s.faultDistributionWeight)).toEqual(subScenarioWeights);
      expect(p.questions.map((q) => q.optionCriteria.A)).toEqual(topScores);
      expect(p.questions.reduce((sum, q) => sum + q.weight, 0)).toBeCloseTo(1, 6);
      expect(p.effectivenessIndicators.map((k) => k.weight)).toEqual(keiWeights);
      for (const q of p.questions) expect(Object.keys(q.optionCriteria)).toEqual(Object.keys(q.optionText));
      // GB1525E has an Introduction sheet only, no guidance per question.
      expect(p.questions.every((q) => !!q.answeringGuideline)).toBe(family !== 'IP_QUALITY_OPT_GB1525E');
    });

    it('links questions only to a predecessor with the same Cognitive Activity, each at most once', () => {
      const linked = p.questions.filter((q) => q.previousSortOrder != null);
      expect(new Set(linked.map((q) => q.previousSortOrder)).size).toBe(linked.length);
      for (const q of linked) {
        const before = previous.questions[q.previousSortOrder!]!;
        // Fixed Access moved Fault Prediction from Awareness to Analysis.
        if (/^Fault Prediction$/.test(q.serviceCapability)) expect(before.serviceCapability).toBe(q.serviceCapability);
        else expect(before.cognitiveActivity).toBe(q.cognitiveActivity);
      }
    });

    it("scores the workbook's demo answers as Excel does, and 4 when everything is A", () => {
      const config = UPDATED_QUESTIONNAIRES.find((c) => c.family === family)!;
      const demo = scoreDemoAnswers(p, {
        fileName: `${UPDATES_DIR}/${config.fileName}`,
        questionSheet: config.layout.questionSheet,
        firstQuestionRow: config.layout.questionRows[0],
        firstSubScenarioColumn: config.layout.subScenarioColumnStart,
      });
      expect(demo.finalScore).toBeCloseTo(demoScore, 4);
      expect(demo.e2eAutomationRate).toBeCloseTo(demoE2E, 4);
      const allA = p.questions.flatMap((q) =>
        p.subScenarios.map((s) => ({ questionId: `q${q.sortOrder}`, subScenarioId: s.code, selectedOption: 'A' as const })),
      );
      expect(scoreAnswers(p, allA).finalScore).toBeCloseTo(4, 6);
    });
  });

  it('describes sub-scenarios by name (GB1502D numbers them in another order than its columns)', () => {
    const [internet, data] = updated.SERVICE_DELIVERY_PRIVATE_LINE_GB1502D!.subScenarios;
    expect(internet!.description).toMatch(/^Internet Private Line.*Internet access/s);
    expect(data!.description).toMatch(/^Data Private line.*transport network/s);
  });

  it('gives Microwave and OTN only their own sub-scenario list from the shared Guideline sheet', () => {
    expect(updated.TRANSPORT_MW_FM_GB1523D!.guidelineText).not.toContain('Transport (OTN) fault management');
    expect(updated.TRANSPORT_OTN_FM_GB1523D!.guidelineText).not.toContain('Transport (Microwave) Fault Management');
  });
});

// [code, "(R)", E2E checklist, sub-scenarios, top score per question, KEI weights, demo score (null: no demo answers), E2E]
const NEW_EXPECTED: [string, boolean, boolean, [string, number][], number[], number[], number | null, number][] = [
  ['SERVICE_ASSURANCE_OTN_PRIVATE_LINE_GB1503D', false, false, [['Bandwidth Usage', 0.1], ['Optical Network Availability', 0.3], ['Enterprise PL Service Availability', 0.3], ['Latency', 0.3]], [4, 4, 4, 4, 4, 4, 3, 3], [], 1.8, 0],
  ['SERVICE_DELIVERY_INDIVIDUAL_GB1502A', true, true, [['Latency sensitive mobile services', 0.2], ['Bandwidth sensitive mobile services', 0.4], ['Both latency and bandwidth sensitive mobile services', 0.3], ['Other services', 0.1]], [4, 4, 3, 4, 4, 4, 2], [], 3.97, 0.9],
  ['SERVICE_DELIVERY_HBB_GB1502B', true, false, [['Self-install on lit or pre-provisioned access', 0.25], ['Technician install', 0.25], ['Change orders', 0.2], ['Orders fulfilled over a wholesale or partner access network', 0.1], ['Access migration from another provider', 0.1], ['Access technology migration or service relocation', 0.1]], [4, 4, 3, 4, 4, 4, 2, 2, 4], [0.25, 0.25, 0.25, 0.25], null, 0],
  ['PROBLEM_MGMT_HBB_GB1505B', true, true, [['Service outages', 0.9], ['Service degradation', 0.1]], [4, 3, 4, 4, 4, 4, 4, 3], [], 4, 1],
  // Excel caches 2.48: its 4th column answers D on an A-C question, which the app can't produce.
  ['TRANSPORT_CHANGE_MGMT_GB1524D', true, false, [['Configuration Changes', 0.4], ['Software Upgrade & Patch Management', 0.1], ['Capacity Expansion (Links/Spectrum/Interfaces)', 0.3], ['Traffic Routing & Path Reconfiguration', 0.2]], [4, 3, 3, 4, 4, 4, 4, 2, 4], [0.6, 0.4], 2.4956, 0.4],
];

describe('parseNewQuestionnaires', () => {
  const parsed = parseNewQuestionnaires();

  it('covers five new assessments, each a family of its own', () => {
    expect(parsed.map((p) => p.code)).toEqual(NEW_EXPECTED.map(([code]) => code));
    expect(parsed.every((p) => p.family === undefined && !(p.code in first))).toBe(true);
    expect(parsed.every((p) => p.questions.every((q) => q.previousSortOrder == null))).toBe(true);
  });

  it.each(NEW_EXPECTED)('%s', (code, inReview, hasE2ECheck, subScenarios, topScores, keiWeights, demoScore, demoE2E) => {
    const p = parsed.find((x) => x.code === code)!;
    expect([p.inReview, p.hasE2ECheck]).toEqual([inReview, hasE2ECheck]);
    expect(p.subScenarios.map((s) => [s.name, s.faultDistributionWeight])).toEqual(subScenarios);
    expect(p.subScenarios.every((s) => !!s.description)).toBe(true);
    expect(p.questions.map((q) => q.optionCriteria.A)).toEqual(topScores);
    expect(p.questions.reduce((sum, q) => sum + q.weight, 0)).toBeCloseTo(1, 6);
    expect(p.questions.every((q) => !!q.answeringGuideline)).toBe(true);
    for (const q of p.questions) expect(Object.keys(q.optionCriteria)).toEqual(Object.keys(q.optionText));
    expect(p.effectivenessIndicators.map((k) => k.weight)).toEqual(keiWeights);

    const config = NEW_QUESTIONNAIRES.find((c) => c.code === code)!;
    const allA = p.questions.flatMap((q) =>
      p.subScenarios.map((s) => ({ questionId: `q${q.sortOrder}`, subScenarioId: s.code, selectedOption: 'A' as const })),
    );
    expect(scoreAnswers(p, allA).finalScore).toBeCloseTo(4, 6);
    if (demoScore === null) return;
    const demo = scoreDemoAnswers(p, {
      fileName: `${UPDATES_DIR}/${config.fileName}`,
      questionSheet: config.layout.questionSheet,
      firstQuestionRow: config.layout.questionRows[0],
      firstSubScenarioColumn: config.layout.subScenarioColumnStart,
    });
    expect(demo.finalScore).toBeCloseTo(demoScore, 4);
    expect(demo.e2eAutomationRate).toBeCloseTo(demoE2E, 4);
  });

  it('describes GB1502B sub-scenarios with the paragraph below each heading', () => {
    const hbb = parsed.find((p) => p.code === 'SERVICE_DELIVERY_HBB_GB1502B')!;
    expect(hbb.subScenarios[1]!.description).toMatch(/^Technician install \(first activation.*\): This scenario covers a new service/s);
    expect(hbb.subScenarios[5]!.description).toMatch(/^Access technology migration for an existing customer.*: This scenario covers an existing customer/s);
  });

  it('leaves the change history out of the GB1503D guidance', () => {
    const otn = parsed.find((p) => p.code === 'SERVICE_ASSURANCE_OTN_PRIVATE_LINE_GB1503D')!;
    expect(otn.questions.at(-1)!.answeringGuideline).not.toContain('Initial version');
  });
});
