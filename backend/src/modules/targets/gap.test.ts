import { describe, expect, it } from 'vitest';
import type { AnswerOption } from '@anlet/shared';
import type { ScoringAnswerInput, ScoringQuestionInput } from '../scoring/scoring';
import { computeGap, neededOption, questionTarget } from './gap';

const question = (id: string, weight: number, optionCriteria: ScoringQuestionInput['optionCriteria']): ScoringQuestionInput => ({
  id,
  weight,
  optionCriteria,
  includeInE2ECheck: true,
});
const TOP4 = { A: 4, B: 3, C: 2, D: 1 };
const TOP3 = { A: 3, B: 2, C: 1 };
const questions = [question('q1', 0.5, TOP4), question('q2', 0.3, TOP4), question('q3', 0.2, TOP3)];
const subScenarios = [
  { id: 's1', code: 'S1', faultDistributionWeight: 0.75 },
  { id: 's2', code: 'S2', faultDistributionWeight: 0.25 },
];
/** One string per question, one letter per sub-scenario; "-" = skipped. */
const answers = (...rows: string[]): ScoringAnswerInput[] =>
  rows.flatMap((row, q) =>
    [...row].flatMap((o, s) =>
      o === '-' ? [] : [{ questionId: `q${q + 1}`, subScenarioId: `s${s + 1}`, selectedOption: o as AnswerOption }],
    ),
  );
const gapOf = (targetLevel: number, ...responses: ScoringAnswerInput[][]) =>
  computeGap({ questions, subScenarios, responses, targetLevel })!;

describe('neededOption', () => {
  it('is the least demanding option that reaches the target, capped at the question’s own top', () => {
    expect(neededOption(questions[0]!, 3)).toBe('B');
    expect(neededOption(questions[2]!, 4)).toBe('A');
    expect(questionTarget(questions[2]!, 4)).toBe(3);
    // Uneven criteria: nothing scores exactly 2, so the next one up is needed.
    expect(neededOption(question('q', 1, { A: 4, B: 3, C: 0 }), 2)).toBe('B');
  });
});

describe('computeGap', () => {
  it('matches a hand calculation', () => {
    // Every answer scores 2: q1/q2 = C, q3 = B. Score 2. Target 4.
    const gap = gapOf(4, answers('CC', 'CC', 'BB'));
    expect(gap).toMatchObject({ todayScore: 2, gap: 2, targetLevel: 4 });
    const effects = Object.fromEntries(gap.questions.map((q) => [q.questionId, q.scoreEffect]));
    // q1: +2 × 0.5; q2: +2 × 0.3; q3: 2 → 3 at its own top, and the top-4 average (2) is no higher
    // so nothing is compensated: +1 × 0.2.
    expect(effects).toEqual({ q1: 1, q2: 0.6, q3: 0.2 });
    expect(gap.questions.map((q) => q.questionId)).toEqual(['q1', 'q2', 'q3']);
    expect(gap.questions[0]).toMatchObject({ todayLevel: 2, targetLevel: 4, todayOption: 'C', neededOption: 'A' });
  });

  it('weights sub-scenarios in today’s level and picks the weightiest answer below target', () => {
    // q1: B (3) in s1 at 0.75, D (1) in s2 at 0.25 → 2.5.
    const q1 = gapOf(4, answers('BD', 'AA', 'AA')).questions.find((q) => q.questionId === 'q1')!;
    expect(q1.todayLevel).toBe(2.5);
    expect(q1.todayOption).toBe('B');
    // Target 3: only the D is below it.
    expect(gapOf(3, answers('BD', 'AA', 'AA')).questions.find((q) => q.questionId === 'q1')!.todayOption).toBe('D');
  });

  it('is zero at or above the target, never negative', () => {
    const gap = gapOf(3, answers('AA', 'AA', 'AA'));
    expect(gap).toMatchObject({ todayScore: 4, gap: 0 });
    expect(gap.questions.every((q) => q.scoreEffect === 0 && q.todayOption === null)).toBe(true);
  });

  it('leaves skipped answers skipped', () => {
    const gap = gapOf(4, answers('CC', '--', 'AA'));
    expect(gap.questions.find((q) => q.questionId === 'q2')).toMatchObject({ todayLevel: null, scoreEffect: 0, todayOption: null });
  });

  it('averages several responses', () => {
    const [a, b] = [answers('CC', 'CC', 'BB'), answers('AA', 'AA', 'AA')];
    const both = gapOf(4, a, b);
    expect(both).toMatchObject({ todayScore: 3, gap: 1 });
    expect(both.questions[0]).toMatchObject({ questionId: 'q1', todayLevel: 3, scoreEffect: 0.5 });
  });

  it('has nothing to say without responses', () => {
    expect(computeGap({ questions, subScenarios, responses: [], targetLevel: 4 })).toBeNull();
  });
});
