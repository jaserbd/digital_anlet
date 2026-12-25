import { describe, expect, it } from 'vitest';
import { parseRanFmXlsx } from './parseRanFmXlsx';
import { parseRanFmV3Xlsx } from './parseRanFmV3Xlsx';
import { scoreDemoAnswers } from './demoAnswers.testUtils';
import { computeKeiScore } from '../../src/modules/scoring/scoring';

describe('parseRanFmV3Xlsx', () => {
  const parsed = parseRanFmV3Xlsx();
  const previous = parseRanFmXlsx();

  it('is the second version of RAN Fault Management', () => {
    expect(parsed.code).not.toBe(previous.code);
    expect([parsed.family, parsed.version, parsed.sourceVersion]).toEqual([previous.code, 2, '3.0.1']);
  });

  it('keeps the sub-scenarios, so earlier answers can be shown beside the new questions', () => {
    const key = (p: typeof parsed) => p.subScenarios.map((s) => [s.code, s.faultDistributionWeight]);
    expect(key(parsed)).toEqual(key(previous));
    expect(parsed.questions.map((q) => q.previousSortOrder)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('reads the 8 questions, text weights ("15%") included, with criteria from the Scoring sheet', () => {
    expect(parsed.questions.map((q) => q.weight)).toEqual([0.1, 0.1, 0.15, 0.15, 0.2, 0.1, 0.1, 0.1]);
    const four = { A: 4, B: 3, C: 2, D: 1 };
    const three = { A: 3, B: 2, C: 1 };
    expect(parsed.questions.map((q) => q.optionCriteria)).toEqual([four, three, four, four, four, four, four, three]);
    expect(parsed.questions.every((q) => !!q.answeringGuideline)).toBe(true);
  });

  it("reproduces the workbook's cached demo results (4.0, E2E 1, KEI 3.6)", () => {
    const result = scoreDemoAnswers(parsed, {
      fileName: 'RAN_FM_v3.0.1.xlsx',
      questionSheet: 'RAN - Fault Management',
      firstQuestionRow: 3,
      firstSubScenarioColumn: 11,
    });
    expect(result.finalScore).toBeCloseTo(4, 4);
    expect(result.e2eAutomationRate).toBeCloseTo(1, 4);
    expect(parsed.effectivenessIndicators.map((k) => k.weight)).toEqual([0.3, 0.4, 0.3]);
    const kei = computeKeiScore(
      parsed.effectivenessIndicators.map((k) => ({ id: `k${k.sortOrder}`, weight: k.weight, optionCriteria: k.optionCriteria })),
      (['A', 'B', 'A'] as const).map((selectedOption, i) => ({ indicatorId: `k${i}`, selectedOption })),
    );
    expect(kei).toBeCloseTo(3.6, 4);
  });
});
