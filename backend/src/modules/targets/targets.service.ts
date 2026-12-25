import type {
  AnswerOption,
  NatCoGapDto,
  OrganizationGapDto,
  OrganizationTargetsDto,
  ResponseGapDto,
  TargetDto,
  UpdateTargetsDto,
} from '@anlet/shared';
import { prisma } from '../../lib/prisma';
import { round4 } from '../../lib/rounding';
import { QuestionnaireNotFoundError, scopedMembership, soleOpCo, type InsightsScope } from '../insights/insights.service';
import { assertAccepting, loadOwnedResponse } from '../responses/responses.service';
import type { ScoringAnswerInput, ScoringQuestionInput } from '../scoring/scoring';
import { toScoringQuestion, toScoringSubScenario } from '../scoring/scoringInputs';
import { computeGap } from './gap';

// Target levels and gap (PRE_CONSULTANT_PLAN.md M1). Callers authorize the scope.

/** A NatCo of another organization, or an organization that isn't in the project. */
export class InvalidTargetScopeError extends Error {}

async function loadStructure(questionnaireCode: string) {
  const questionnaire = await prisma.questionnaire.findUnique({
    where: { code: questionnaireCode },
    include: { questions: { orderBy: { sortOrder: 'asc' } }, subScenarios: { orderBy: { sortOrder: 'asc' } } },
  });
  if (!questionnaire) throw new QuestionnaireNotFoundError();
  return {
    id: questionnaire.id,
    family: questionnaire.family,
    questions: questionnaire.questions.map(toScoringQuestion),
    subScenarios: questionnaire.subScenarios.map(toScoringSubScenario),
  };
}

const toTargetDto = (row: { level: number; year: number | null } | undefined): TargetDto | null =>
  row ? { level: row.level, year: row.year } : null;

/** The scope's targets for one assessment, by NatCo id (null = the whole organization). */
async function loadTargets(scope: InsightsScope, family: string): Promise<Map<string | null, TargetDto>> {
  const rows = await prisma.target.findMany({
    where: { organizationId: scope.organizationId, projectId: scope.projectId, family },
  });
  return new Map(rows.map((r) => [r.opCoId, toTargetDto(r)!]));
}

const targetFor = (targets: Map<string | null, TargetDto>, opCoId: string | null) =>
  targets.get(opCoId) ?? targets.get(null) ?? null;

export async function getTargets(scope: InsightsScope, questionnaireCode: string): Promise<OrganizationTargetsDto> {
  const questionnaire = await prisma.questionnaire.findUnique({ where: { code: questionnaireCode }, select: { family: true } });
  if (!questionnaire) throw new QuestionnaireNotFoundError();
  const [organization, targets] = await Promise.all([
    prisma.organization.findUniqueOrThrow({
      where: { id: scope.organizationId },
      select: { name: true, opCos: { orderBy: { name: 'asc' } } },
    }),
    loadTargets(scope, questionnaire.family),
  ]);
  return {
    questionnaireCode,
    organizationName: organization.name,
    target: targets.get(null) ?? null,
    natCos: organization.opCos.map((o) => ({
      opCoId: o.id,
      opCoName: o.name,
      country: o.country,
      target: targets.get(o.id) ?? null,
    })),
  };
}

/** Replaces the assessment's targets in this scope; a null target removes it. */
export async function updateTargets(scope: InsightsScope, input: UpdateTargetsDto): Promise<OrganizationTargetsDto> {
  const questionnaire = await prisma.questionnaire.findUnique({
    where: { code: input.questionnaireCode },
    select: { family: true },
  });
  if (!questionnaire) throw new QuestionnaireNotFoundError();
  const { family } = questionnaire;

  const opCoIds = [...new Set(input.natCos.map((n) => n.opCoId))];
  const [known, link] = await Promise.all([
    prisma.opCo.count({ where: { id: { in: opCoIds }, organizationId: scope.organizationId } }),
    scope.projectId
      ? prisma.projectOrganization.findUnique({
          where: { projectId_organizationId: { projectId: scope.projectId, organizationId: scope.organizationId } },
        })
      : true,
  ]);
  if (known !== input.natCos.length || !link) throw new InvalidTargetScopeError();

  const { organizationId, projectId } = scope;
  const entries = [{ opCoId: null, target: input.target }, ...input.natCos];
  await prisma.$transaction([
    prisma.target.deleteMany({ where: { organizationId, projectId, family } }),
    prisma.target.createMany({
      data: entries.flatMap(({ opCoId, target }) => (target ? [{ organizationId, projectId, family, opCoId, ...target }] : [])),
    }),
  ]);
  return getTargets(scope, input.questionnaireCode);
}

// The answers behind a submitted score. Editing a submitted response changes its answers at once,
// but its score only on re-submit — so the gap uses the scores saved at submit time. The live
// answer only decides between options that carry the same score.
const RESULT_SELECT = {
  finalScore: true,
  questionScores: { select: { questionId: true, subScenarioId: true, originalScore: true } },
} as const;

function submittedAnswers(
  questions: ScoringQuestionInput[],
  questionScores: { questionId: string; subScenarioId: string; originalScore: unknown }[],
  liveAnswers: { questionId: string; subScenarioId: string; selectedOption: AnswerOption }[],
): ScoringAnswerInput[] {
  const questionById = new Map(questions.map((q) => [q.id, q]));
  const live = new Map(liveAnswers.map((a) => [`${a.questionId}:${a.subScenarioId}`, a.selectedOption]));
  return questionScores.flatMap(({ questionId, subScenarioId, originalScore }) => {
    const criteria = questionById.get(questionId)?.optionCriteria;
    if (!criteria || originalScore == null) return []; // skipped
    const matches = (Object.keys(criteria) as AnswerOption[]).filter((o) => criteria[o] === Number(originalScore));
    const current = live.get(`${questionId}:${subScenarioId}`);
    const selectedOption = current && matches.includes(current) ? current : matches[0];
    return selectedOption ? [{ questionId, subScenarioId, selectedOption }] : [];
  });
}

/** One person's own gap: against the official target once they have submitted, otherwise nothing —
 * seeing it earlier could influence their answers. */
export async function getResponseGap(responseId: string, userId: string): Promise<ResponseGapDto> {
  const response = await loadOwnedResponse(responseId, userId);
  const { expectedLevel } = response;
  if (response.status !== 'SUBMITTED') return { officialTarget: null, expectedLevel, gap: null };

  const scope = { organizationId: response.membership.organizationId, projectId: response.membership.projectId };
  const [structure, membership, result, fallbackOpCo] = await Promise.all([
    loadStructure(response.questionnaire.code),
    prisma.membership.findUniqueOrThrow({ where: { id: response.membershipId }, select: { opCoId: true } }),
    prisma.scoreResult.findUnique({ where: { responseId }, select: RESULT_SELECT }),
    soleOpCo(scope.organizationId),
  ]);
  const targets = await loadTargets(scope, structure.family);
  const officialTarget = targetFor(targets, membership.opCoId ?? fallbackOpCo?.id ?? null);
  const targetLevel = officialTarget?.level ?? expectedLevel;
  const gap =
    targetLevel && result
      ? computeGap({
          ...structure,
          responses: [submittedAnswers(structure.questions, result.questionScores, response.answers)],
          targetLevel,
        })
      : null;
  return { officialTarget, expectedLevel, gap };
}

export async function setExpectation(responseId: string, userId: string, level: number | null): Promise<void> {
  const response = await loadOwnedResponse(responseId, userId);
  await assertAccepting(response.questionnaireId, response.membership);
  await prisma.questionnaireResponse.update({ where: { id: responseId }, data: { expectedLevel: level } });
}

/** An organization's gap from its submitted responses — averages only, no identities. `opCoId`
 * narrows the capabilities to one NatCo and its target; the NatCo list is always complete. */
export async function getOrganizationGap(
  scope: InsightsScope,
  questionnaireCode: string,
  opCoId: string | null = null,
): Promise<OrganizationGapDto> {
  const structure = await loadStructure(questionnaireCode);
  const [organization, targets, fallbackOpCo, responses] = await Promise.all([
    prisma.organization.findUniqueOrThrow({
      where: { id: scope.organizationId },
      select: { opCos: { select: { id: true, name: true }, orderBy: { name: 'asc' } } },
    }),
    loadTargets(scope, structure.family),
    soleOpCo(scope.organizationId),
    prisma.questionnaireResponse.findMany({
      where: { questionnaireId: structure.id, status: 'SUBMITTED', result: { isNot: null }, membership: scopedMembership(scope) },
      select: {
        membership: { select: { opCoId: true } },
        answers: { select: { questionId: true, subScenarioId: true, selectedOption: true } },
        result: { select: RESULT_SELECT },
      },
    }),
  ]);
  if (opCoId && !organization.opCos.some((o) => o.id === opCoId)) throw new InvalidTargetScopeError();

  const items = responses.map((r) => ({
    opCoId: r.membership.opCoId ?? fallbackOpCo?.id ?? null,
    score: Number(r.result!.finalScore),
    answers: submittedAnswers(structure.questions, r.result!.questionScores, r.answers),
  }));
  const average = (list: typeof items) =>
    list.length > 0 ? round4(list.reduce((sum, i) => sum + i.score, 0) / list.length) : null;

  const natCoRow = (id: string | null, name: string | null): NatCoGapDto => {
    const own = items.filter((i) => i.opCoId === id);
    return { opCoId: id, opCoName: name, submittedCount: own.length, todayScore: average(own), target: targetFor(targets, id) };
  };
  const natCos = organization.opCos.map((o) => natCoRow(o.id, o.name));
  // People without a NatCo, only when they submitted something (same rule as the benchmark table).
  if (natCos.length > 0 && items.some((i) => i.opCoId === null)) natCos.push(natCoRow(null, null));

  const selected = opCoId ? items.filter((i) => i.opCoId === opCoId) : items;
  const target = targetFor(targets, opCoId);
  return {
    questionnaireCode,
    target,
    submittedCount: selected.length,
    todayScore: average(selected),
    gap: target ? computeGap({ ...structure, responses: selected.map((i) => i.answers), targetLevel: target.level }) : null,
    natCos,
  };
}
