import { describe, expect, it } from 'vitest';
import type { ParsedQuestionnaire } from './parsedQuestionnaire.types';
import { scoreAnswers, scoreDemoAnswers } from './demoAnswers.testUtils';
import { parseFixedAccessXlsx } from './parseFixedAccessXlsx';
import { parseReviewQuestionnaires } from './parseReviewQuestionnaires';
import { parseTransportMicrowaveXlsx, parseTransportOtnXlsx } from './parseTransportXlsx';
import { UPDATED_QUESTIONNAIRES, UPDATES_DIR, parseUpdatedQuestionnaires } from './parseUpdatedQuestionnaires';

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
];

describe('parseUpdatedQuestionnaires', () => {
  it('covers the six updates, each once', () => {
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
      expect(p.questions.every((q) => !!q.answeringGuideline)).toBe(true);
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
