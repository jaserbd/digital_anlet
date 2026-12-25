import type { AnswerOption } from '@anlet/shared';
import type { ScoringQuestionInput, ScoringSubScenarioInput } from './scoring';

// Database rows (Prisma Decimals) → the scoring engine's plain inputs.

interface QuestionRow {
  id: string;
  weight: unknown;
  optionACriteria: unknown;
  optionBCriteria: unknown;
  optionCCriteria: unknown;
  optionDCriteria: unknown;
  includeInE2ECheck: boolean;
}

export function toScoringQuestion(q: QuestionRow): ScoringQuestionInput {
  const optionCriteria: Partial<Record<AnswerOption, number>> = {};
  if (q.optionACriteria != null) optionCriteria.A = Number(q.optionACriteria);
  if (q.optionBCriteria != null) optionCriteria.B = Number(q.optionBCriteria);
  if (q.optionCCriteria != null) optionCriteria.C = Number(q.optionCCriteria);
  if (q.optionDCriteria != null) optionCriteria.D = Number(q.optionDCriteria);
  return { id: q.id, weight: Number(q.weight), optionCriteria, includeInE2ECheck: q.includeInE2ECheck };
}

export function toScoringSubScenario(s: { id: string; code: string; faultDistributionWeight: unknown }): ScoringSubScenarioInput {
  return { id: s.id, code: s.code, faultDistributionWeight: Number(s.faultDistributionWeight) };
}
