import type { AnswerOption, GapDto, GapQuestionDto } from '@anlet/shared';
import { round4 } from '../../lib/rounding';
import {
  computeScoreResult,
  type ScoringAnswerInput,
  type ScoringQuestionInput,
  type ScoringSubScenarioInput,
} from '../scoring/scoring';

// Gap between today's answers and a target level (PRE_CONSULTANT_PLAN.md M1). Pure, like
// scoring.ts, and built on it: "what would the score be if this question reached its target?"
// is answered by scoring the same response with those answers raised.

const OPTIONS: AnswerOption[] = ['A', 'B', 'C', 'D'];

/** Some questions end below the target level — they can't be asked for more than their own top. */
export function questionTarget(question: ScoringQuestionInput, targetLevel: number): number {
  return Math.min(targetLevel, Math.max(...Object.values(question.optionCriteria)));
}

/** The least demanding option that reaches the question's target. */
export function neededOption(question: ScoringQuestionInput, targetLevel: number): AnswerOption {
  const target = questionTarget(question, targetLevel);
  return OPTIONS.filter((o) => (question.optionCriteria[o] ?? -1) >= target).reduce((best, o) =>
    question.optionCriteria[o]! < question.optionCriteria[best]! ? o : best,
  );
}

interface GapInput {
  questions: ScoringQuestionInput[];
  subScenarios: ScoringSubScenarioInput[];
  /** One entry per submitted response. Skipped answers are simply absent and stay skipped. */
  responses: ScoringAnswerInput[][];
  targetLevel: number;
}

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Null without responses. For several responses, every number is the average over them. */
export function computeGap({ questions, subScenarios, responses, targetLevel }: GapInput): GapDto | null {
  if (responses.length === 0) return null;
  const score = (answers: ScoringAnswerInput[]) => computeScoreResult({ questions, subScenarios, answers }).finalScore;
  const weightOf = new Map(subScenarios.map((s) => [s.id, s.faultDistributionWeight]));
  const baseScores = responses.map(score);

  const rows: GapQuestionDto[] = questions.map((question) => {
    const target = questionTarget(question, targetLevel);
    const needed = neededOption(question, targetLevel);
    const isBelow = (a: ScoringAnswerInput) => a.questionId === question.id && question.optionCriteria[a.selectedOption]! < target;

    const levels: number[] = [];
    const belowWeight = new Map<AnswerOption, number>();
    for (const answers of responses) {
      let sum = 0;
      let weights = 0;
      for (const a of answers) {
        if (a.questionId !== question.id) continue;
        const weight = weightOf.get(a.subScenarioId) ?? 0;
        sum += question.optionCriteria[a.selectedOption]! * weight;
        weights += weight;
        if (isBelow(a)) belowWeight.set(a.selectedOption, (belowWeight.get(a.selectedOption) ?? 0) + weight);
      }
      if (weights > 0) levels.push(sum / weights);
    }

    const effects = responses.map((answers, i) =>
      answers.some(isBelow)
        ? score(answers.map((a) => (isBelow(a) ? { ...a, selectedOption: needed } : a))) - baseScores[i]!
        : 0,
    );
    const mostFrequent = [...belowWeight].sort((a, b) => b[1] - a[1])[0];
    return {
      questionId: question.id,
      todayLevel: levels.length > 0 ? round4(mean(levels)) : null,
      targetLevel: target,
      scoreEffect: round4(mean(effects)),
      todayOption: mostFrequent?.[0] ?? null,
      neededOption: needed,
    };
  });

  const todayScore = round4(mean(baseScores));
  return {
    targetLevel,
    todayScore,
    gap: round4(Math.max(0, targetLevel - todayScore)),
    // Array.sort is stable: equal effects keep the questionnaire's order.
    questions: rows.sort((a, b) => b.scoreEffect - a.scoreEffect),
  };
}
