import type {
  AnswerOption,
  CoreDomainSummaryDto,
  KeiAnswerDto,
  PreviousAnswersDto,
  QuestionCommentDto,
  ResponseDto,
  ScoreResultDto,
  UncoveredSkipDto,
} from '@anlet/shared';
import { prisma } from '../../lib/prisma';
import { round4 } from '../../lib/rounding';
import {
  computeScoreResult,
  type ScoringAnswerInput,
  type ScoringIndicatorInput,
  type ScoringQuestionInput,
  type ScoringSubScenarioInput,
} from '../scoring/scoring';
import {
  QuestionnaireNotFoundError,
  getAcceptingResponses,
  getAllowedQuestionnaireIds,
} from '../questionnaire/questionnaire.service';
import { findSupersedingVersion, versionLabel } from '../questionnaire/versions';
import { CORE_FAULT_MANAGEMENT_CODE, CORE_STABILITY_CODE } from '../questionnaire/hvsGroups';

export class ResponseNotFoundError extends Error {}
export class ForbiddenError extends Error {}
export class ResultNotAvailableError extends Error {}

// Thrown when a mutation (answer/delete-answer/comment/submit) is attempted while the
// caller's own organization's Admin-controlled acceptingResponses flag for this
// questionnaire is false (THIRD_REVIEW.md item 7 — per-organization, not global) — replaces
// the old "already submitted" guard entirely (SECOND_REVIEW.md item 1): while a
// questionnaire is still accepting responses for that org, a SUBMITTED response stays fully
// mutable (including re-submitting); once closed, every mutation is blocked regardless of
// status.
export class AcceptanceClosedError extends Error {}
// Starting a questionnaire the organization's project doesn't include (PROJECT_QUESTIONNAIRES_PLAN.md).
export class QuestionnaireNotInProjectError extends Error {}
// Resetting a response is for Application Admins and Project Admins only (PROJECTS_PLAN.md).
export class ResetNotAllowedError extends Error {}

// Answering needs an organization membership (MULTI_ORG_PLAN.md) — the admin context, or a
// user with no membership, can't start a response.
export class NoMembershipError extends Error {}

// Thrown at submit time when one or more unanswered (question, subScenario) pairs have no
// covering comment — carries the specific list so the frontend can show exactly what's
// missing (mirrors the client-side warning computed from the same data). An unanswered pair
// that *does* have a covering comment is a "skip" and submits fine — see schema.prisma's
// QuestionComment doc comment for the terminology distinction.
// Also carries the ids of Key Effectiveness Indicators that are neither answered nor
// explained by a comment (NEW_HVS_PLAN.md Phase B — same rule as questions).
export class UncoveredSkipError extends Error {
  constructor(
    public readonly missing: UncoveredSkipDto[],
    public readonly missingKeis: string[] = [],
  ) {
    super(
      `${missing.length} unanswered question(s) and ${missingKeis.length} unanswered KEI(s) are missing a covering comment`,
    );
  }
}

// A KEI write naming an indicator outside this response's questionnaire, or an option that
// indicator doesn't offer.
export class InvalidKeiError extends Error {}

type CommentWithTags = {
  questionId: string;
  commentText: string;
  appliesToNone: boolean;
  subScenarios: { subScenarioId: string }[];
};

function toCommentDto(comment: CommentWithTags): QuestionCommentDto {
  return {
    questionId: comment.questionId,
    commentText: comment.commentText,
    appliesToNone: comment.appliesToNone,
    subScenarioIds: comment.subScenarios.map((s) => s.subScenarioId),
  };
}

type KeiRow = {
  indicatorId: string;
  selectedOption: AnswerOption | null;
  indicatorValue: string | null;
  comment: string | null;
};

function toKeiAnswerDto(k: KeiRow): KeiAnswerDto {
  return {
    indicatorId: k.indicatorId,
    selectedOption: k.selectedOption,
    indicatorValue: k.indicatorValue,
    comment: k.comment,
  };
}

function toResponseDto(response: {
  id: string;
  status: 'IN_PROGRESS' | 'SUBMITTED';
  questionnaire: { code: string };
  answers: { questionId: string; subScenarioId: string; selectedOption: AnswerOption }[];
  comments: CommentWithTags[];
  keis: KeiRow[];
}): ResponseDto {
  return {
    id: response.id,
    status: response.status,
    questionnaireCode: response.questionnaire.code,
    answers: response.answers.map((a) => ({
      questionId: a.questionId,
      subScenarioId: a.subScenarioId,
      selectedOption: a.selectedOption,
    })),
    comments: response.comments.map(toCommentDto),
    keiAnswers: response.keis.map(toKeiAnswerDto),
  };
}

const RESPONSE_INCLUDE = {
  questionnaire: true,
  // The organization the response counts toward — its open/closed setting governs edits.
  membership: { select: { organizationId: true, projectId: true } },
  answers: true,
  comments: { include: { subScenarios: true } },
  keis: true,
} as const;

async function loadOwnedResponse(responseId: string, userId: string) {
  const response = await prisma.questionnaireResponse.findUnique({
    where: { id: responseId },
    include: RESPONSE_INCLUDE,
  });
  if (!response) {
    throw new ResponseNotFoundError();
  }
  if (response.userId !== userId) {
    throw new ForbiddenError();
  }
  return response;
}

// Resolves the accepting-responses flag of the organization (and project — PROJECTS_V2_PLAN.md)
// this response counts toward (THIRD_REVIEW.md item 7). It's the response's own membership, not the caller's
// active context (MULTI_ORG_PLAN.md) — otherwise switching to another organization could
// edit a response whose own organization has closed. Shared by all mutation guards below.
async function assertAccepting(
  questionnaireId: string,
  membership: { organizationId: string; projectId: string | null },
): Promise<void> {
  if (!(await getAcceptingResponses(questionnaireId, membership.organizationId, membership.projectId))) {
    throw new AcceptanceClosedError();
  }
}

/**
 * Returns the user's existing response for this questionnaire (IN_PROGRESS or
 * SUBMITTED) if one exists, creating a new one only if they've never started it.
 * Single-shot for MVP — see CLAUDE.md/plan: retake support is a later phase, so this
 * deliberately does not create a second response once one has been submitted. The
 * caller (QuestionnairePage) redirects to /results when it sees a SUBMITTED response.
 */
export async function getOrCreateResponse(
  caller: { sub: string; membershipId: string | null },
  questionnaireCode: string,
): Promise<ResponseDto> {
  if (!caller.membershipId) {
    throw new NoMembershipError();
  }
  const membershipId = caller.membershipId;
  const questionnaire = await prisma.questionnaire.findUnique({
    where: { code: questionnaireCode },
  });
  if (!questionnaire || !questionnaire.isActive) {
    throw new QuestionnaireNotFoundError();
  }

  // One response per membership per questionnaire — answers are separate per organization.
  const existing = await prisma.questionnaireResponse.findUnique({
    where: { membershipId_questionnaireId: { membershipId, questionnaireId: questionnaire.id } },
    include: RESPONSE_INCLUDE,
  });
  if (existing) {
    return toResponseDto(existing);
  }

  // A response that already exists stays reachable (above) even if the questionnaire was later
  // removed from the project; only starting a new one is refused.
  const membership = await prisma.membership.findUniqueOrThrow({
    where: { id: membershipId },
    select: { projectId: true },
  });
  const allowed = await getAllowedQuestionnaireIds(membership.projectId);
  if (allowed && !allowed.has(questionnaire.id)) {
    throw new QuestionnaireNotInProjectError();
  }
  if (await findSupersedingVersion(questionnaire.id, membership.projectId)) {
    throw new QuestionnaireNotInProjectError();
  }

  const created = await prisma.questionnaireResponse.create({
    data: { userId: caller.sub, membershipId, questionnaireId: questionnaire.id },
    include: RESPONSE_INCLUDE,
  });
  return toResponseDto(created);
}

/**
 * "Reset my answers" (PROJECTS_PLAN.md): deletes the caller's own response — answers, comments,
 * KEIs and score — so the next visit starts fresh. For testing only, so reserved for Application
 * Admins and for responses given as a Project Admin; only while the questionnaire is accepting.
 */
export async function resetResponse(responseId: string, caller: { sub: string; isAdmin: boolean }): Promise<void> {
  const response = await loadOwnedResponse(responseId, caller.sub);
  const membership = await prisma.membership.findUnique({
    where: { id: response.membershipId },
    select: { role: true },
  });
  if (!caller.isAdmin && membership?.role !== 'PROJECT_ADMIN') {
    throw new ResetNotAllowedError();
  }
  await assertAccepting(response.questionnaireId, response.membership);
  await prisma.questionnaireResponse.delete({ where: { id: responseId } });
}

export async function upsertAnswer(
  responseId: string,
  userId: string,
  input: { questionId: string; subScenarioId: string; selectedOption: AnswerOption },
): Promise<void> {
  const response = await loadOwnedResponse(responseId, userId);
  await assertAccepting(response.questionnaireId, response.membership);

  await prisma.answer.upsert({
    where: {
      responseId_questionId_subScenarioId: {
        responseId,
        questionId: input.questionId,
        subScenarioId: input.subScenarioId,
      },
    },
    update: { selectedOption: input.selectedOption },
    create: {
      responseId,
      questionId: input.questionId,
      subScenarioId: input.subScenarioId,
      selectedOption: input.selectedOption,
    },
  });
}

// Un-answers a (question, subScenario) cell — lets a user who already picked an option
// revert to "unanswered" (see QuestionCard.tsx's "not answered" dropdown option). A no-op if
// the cell was never answered.
export async function deleteAnswer(
  responseId: string,
  userId: string,
  input: { questionId: string; subScenarioId: string },
): Promise<void> {
  const response = await loadOwnedResponse(responseId, userId);
  await assertAccepting(response.questionnaireId, response.membership);

  await prisma.answer.deleteMany({
    where: { responseId, questionId: input.questionId, subScenarioId: input.subScenarioId },
  });
}

export async function upsertComment(
  responseId: string,
  userId: string,
  input: {
    questionId: string;
    commentText: string;
    subScenarioIds: string[];
    appliesToNone: boolean;
  },
): Promise<void> {
  const response = await loadOwnedResponse(responseId, userId);
  await assertAccepting(response.questionnaireId, response.membership);

  await prisma.$transaction(async (tx) => {
    const comment = await tx.questionComment.upsert({
      where: { responseId_questionId: { responseId, questionId: input.questionId } },
      update: { commentText: input.commentText, appliesToNone: input.appliesToNone },
      create: {
        responseId,
        questionId: input.questionId,
        commentText: input.commentText,
        appliesToNone: input.appliesToNone,
      },
    });
    await tx.questionCommentSubScenario.deleteMany({ where: { commentId: comment.id } });
    if (input.subScenarioIds.length > 0) {
      await tx.questionCommentSubScenario.createMany({
        data: input.subScenarioIds.map((subScenarioId) => ({ commentId: comment.id, subScenarioId })),
      });
    }
  });
}

function blankToNull(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Saves one KEI's full state (answer, measured value, comment) in a single write — the
 * frontend keeps all three in one local state object with a single debounced save path, so
 * there's never more than one in-flight save per indicator (the same lesson as
 * QuestionCommentEditor's tag/text race, see CLAUDE.md). A state with all three fields empty
 * deletes the row, returning the KEI to "unanswered".
 */
export async function upsertKei(
  responseId: string,
  userId: string,
  input: KeiAnswerDto,
): Promise<void> {
  const response = await loadOwnedResponse(responseId, userId);
  await assertAccepting(response.questionnaireId, response.membership);

  const indicator = await prisma.effectivenessIndicator.findUnique({ where: { id: input.indicatorId } });
  if (!indicator || indicator.questionnaireId !== response.questionnaireId) {
    throw new InvalidKeiError();
  }
  const criteriaByOption: Record<AnswerOption, unknown> = {
    A: indicator.optionACriteria,
    B: indicator.optionBCriteria,
    C: indicator.optionCCriteria,
    D: indicator.optionDCriteria,
  };
  if (input.selectedOption && criteriaByOption[input.selectedOption] == null) {
    throw new InvalidKeiError();
  }

  const data = {
    selectedOption: input.selectedOption,
    indicatorValue: blankToNull(input.indicatorValue),
    comment: blankToNull(input.comment),
  };
  const where = { responseId_indicatorId: { responseId, indicatorId: input.indicatorId } };
  if (!data.selectedOption && !data.indicatorValue && !data.comment) {
    await prisma.responseKei.deleteMany({ where: { responseId, indicatorId: input.indicatorId } });
    return;
  }
  await prisma.responseKei.upsert({
    where,
    update: data,
    create: { responseId, indicatorId: input.indicatorId, ...data },
  });
}

// A response's status stays SUBMITTED (never reverts to IN_PROGRESS) while its
// questionnaire keeps accepting responses — calling this again on an already-SUBMITTED
// response is a legal "re-submit" (SECOND_REVIEW.md item 1): recomputes the score from
// whatever answers/comments are current and replaces the prior ScoreResult snapshot,
// updating submittedAt. Blocked entirely once the questionnaire's acceptingResponses is
// false, regardless of the response's own status.
export async function submitResponse(
  responseId: string,
  userId: string,
): Promise<ScoreResultDto> {
  const response = await loadOwnedResponse(responseId, userId);
  await assertAccepting(response.questionnaireId, response.membership);

  const questionnaire = await prisma.questionnaire.findUniqueOrThrow({
    where: { id: response.questionnaireId },
    include: {
      questions: { orderBy: { sortOrder: 'asc' } },
      subScenarios: { orderBy: { sortOrder: 'asc' } },
      effectivenessIndicators: { orderBy: { sortOrder: 'asc' } },
    },
  });

  const answeredKeys = new Set(response.answers.map((a) => `${a.questionId}:${a.subScenarioId}`));
  const commentCoverage = new Map<string, { appliesToNone: boolean; subScenarioIds: Set<string> }>();
  for (const comment of response.comments) {
    commentCoverage.set(comment.questionId, {
      appliesToNone: comment.appliesToNone,
      subScenarioIds: new Set(comment.subScenarios.map((s) => s.subScenarioId)),
    });
  }

  const uncovered: UncoveredSkipDto[] = [];
  for (const question of questionnaire.questions) {
    for (const subScenario of questionnaire.subScenarios) {
      if (answeredKeys.has(`${question.id}:${subScenario.id}`)) continue;
      // Only an explicit tag on this specific sub-scenario counts as coverage
      // (THIRD_REVIEW.md item 1) — a generic appliesToNone comment no longer excuses an
      // actual skip. appliesToNone stays persisted/storable for a genuinely general comment
      // on a question with nothing unanswered.
      const coverage = commentCoverage.get(question.id);
      const covered = coverage?.subScenarioIds.has(subScenario.id) ?? false;
      if (!covered) {
        uncovered.push({ questionId: question.id, subScenarioId: subScenario.id });
      }
    }
  }
  // A KEI is covered by an answer or by a non-empty comment explaining why it isn't known.
  const keiById = new Map(response.keis.map((k) => [k.indicatorId, k]));
  const uncoveredKeis = questionnaire.effectivenessIndicators
    .filter((indicator) => {
      const kei = keiById.get(indicator.id);
      return !kei?.selectedOption && !kei?.comment?.trim();
    })
    .map((indicator) => indicator.id);

  if (uncovered.length > 0 || uncoveredKeis.length > 0) {
    throw new UncoveredSkipError(uncovered, uncoveredKeis);
  }

  const questions: ScoringQuestionInput[] = questionnaire.questions.map((q) => ({
    id: q.id,
    weight: Number(q.weight),
    optionCriteria: {
      ...(q.optionACriteria != null && { A: Number(q.optionACriteria) }),
      ...(q.optionBCriteria != null && { B: Number(q.optionBCriteria) }),
      ...(q.optionCCriteria != null && { C: Number(q.optionCCriteria) }),
      ...(q.optionDCriteria != null && { D: Number(q.optionDCriteria) }),
    },
    includeInE2ECheck: q.includeInE2ECheck,
  }));

  const subScenarios: ScoringSubScenarioInput[] = questionnaire.subScenarios.map((s) => ({
    id: s.id,
    code: s.code,
    faultDistributionWeight: Number(s.faultDistributionWeight),
  }));

  const answers: ScoringAnswerInput[] = response.answers.map((a) => ({
    questionId: a.questionId,
    subScenarioId: a.subScenarioId,
    selectedOption: a.selectedOption,
  }));

  const indicators: ScoringIndicatorInput[] = questionnaire.effectivenessIndicators.map((k) => ({
    id: k.id,
    weight: Number(k.weight),
    optionCriteria: {
      ...(k.optionACriteria != null && { A: Number(k.optionACriteria) }),
      ...(k.optionBCriteria != null && { B: Number(k.optionBCriteria) }),
      ...(k.optionCCriteria != null && { C: Number(k.optionCCriteria) }),
      ...(k.optionDCriteria != null && { D: Number(k.optionDCriteria) }),
    },
  }));
  const keiAnswers = response.keis.flatMap((k) =>
    k.selectedOption ? [{ indicatorId: k.indicatorId, selectedOption: k.selectedOption }] : [],
  );

  const result = computeScoreResult({ questions, subScenarios, answers, indicators, keiAnswers });

  const subScenarioIdByCode = new Map(questionnaire.subScenarios.map((s) => [s.code, s.id]));

  await prisma.$transaction([
    prisma.questionnaireResponse.update({
      where: { id: responseId },
      data: { status: 'SUBMITTED', submittedAt: new Date() },
    }),
    // A re-submit (response already SUBMITTED, questionnaire still accepting responses —
    // see AcceptanceClosedError above) replaces the prior ScoreResult snapshot outright
    // rather than upserting it in place: deleteMany is a no-op on a first submit (nothing to
    // delete), and cascades to the child SubScenarioScoreResult/QuestionScoreResult rows on
    // a re-submit, so the fresh `create` below never collides with stale rows.
    prisma.scoreResult.deleteMany({ where: { responseId } }),
    prisma.scoreResult.create({
      data: {
        responseId,
        finalScore: result.finalScore,
        e2eAutomationRate: result.e2eAutomationRate,
        keiScore: result.keiScore,
        subScenarioScores: {
          create: result.subScenarioScores.map((s) => ({
            subScenarioId: subScenarioIdByCode.get(s.subScenarioCode)!,
            overallScore: s.overallScore,
            e2eAchieved: s.e2eAchieved,
          })),
        },
        questionScores: {
          create: result.questionScores.map((qs) => ({
            questionId: qs.questionId,
            subScenarioId: qs.subScenarioId,
            originalScore: qs.originalScore,
            compensatedScore: qs.compensatedScore,
          })),
        },
      },
    }),
  ]);

  return result;
}

export async function getResponse(responseId: string, userId: string): Promise<ResponseDto> {
  const response = await loadOwnedResponse(responseId, userId);
  return toResponseDto(response);
}

export async function getResult(responseId: string, userId: string): Promise<ScoreResultDto> {
  await loadOwnedResponse(responseId, userId);

  const result = await prisma.scoreResult.findUnique({
    where: { responseId },
    include: {
      subScenarioScores: {
        include: { subScenario: true },
        orderBy: { subScenario: { sortOrder: 'asc' } },
      },
      // Ordered to match computeScoreResult's emission order (subScenario-outer,
      // question-inner) — Postgres doesn't otherwise guarantee row order on read, and this
      // DTO is compared for exact equality against the freshly-computed result in tests.
      questionScores: {
        orderBy: [{ subScenario: { sortOrder: 'asc' } }, { question: { sortOrder: 'asc' } }],
      },
    },
  });
  if (!result) {
    throw new ResultNotAvailableError();
  }

  return {
    finalScore: Number(result.finalScore),
    e2eAutomationRate: Number(result.e2eAutomationRate),
    keiScore: result.keiScore != null ? Number(result.keiScore) : null,
    subScenarioScores: result.subScenarioScores.map((s) => ({
      subScenarioCode: s.subScenario.code,
      overallScore: s.overallScore != null ? Number(s.overallScore) : null,
      e2eAchieved: s.e2eAchieved,
    })),
    questionScores: result.questionScores.map((qs) => ({
      questionId: qs.questionId,
      subScenarioId: qs.subScenarioId,
      originalScore: qs.originalScore != null ? Number(qs.originalScore) : null,
      compensatedScore: qs.compensatedScore != null ? Number(qs.compensatedScore) : null,
    })),
  };
}

async function getLatestSubmittedResultByCode(
  membershipId: string,
  questionnaireCode: string,
): Promise<ScoreResultDto | null> {
  const response = await prisma.questionnaireResponse.findFirst({
    where: { membershipId, status: 'SUBMITTED', questionnaire: { code: questionnaireCode } },
    orderBy: { submittedAt: 'desc' },
    include: { result: { include: { subScenarioScores: { include: { subScenario: true } } } } },
  });
  if (!response?.result) {
    return null;
  }

  return {
    finalScore: Number(response.result.finalScore),
    e2eAutomationRate: Number(response.result.e2eAutomationRate),
    keiScore: response.result.keiScore != null ? Number(response.result.keiScore) : null,
    subScenarioScores: response.result.subScenarioScores.map((s) => ({
      subScenarioCode: s.subScenario.code,
      overallScore: s.overallScore != null ? Number(s.overallScore) : null,
      e2eAchieved: s.e2eAchieved,
    })),
    // getCoreDomainSummary (the only caller) only needs finalScore — not fetched here to
    // avoid an unused extra include.
    questionScores: [],
  };
}

/**
 * Combines a user's Core Fault Management and Core Stability results per CORE_FM.xlsx's
 * Guideline point 7: "final score = 50% * fault management score + 50% * stability
 * score." Either half may not have been submitted yet — combinedScore is only present
 * once both are.
 */
export async function getCoreDomainSummary(membershipId: string | null): Promise<CoreDomainSummaryDto> {
  // Per active membership (MULTI_ORG_PLAN.md) — the admin context has no answers of its own.
  const [faultManagement, stability] = membershipId
    ? await Promise.all([
        getLatestSubmittedResultByCode(membershipId, CORE_FAULT_MANAGEMENT_CODE),
        getLatestSubmittedResultByCode(membershipId, CORE_STABILITY_CODE),
      ])
    : [null, null];

  const combinedScore =
    faultManagement && stability
      ? round4(0.5 * faultManagement.finalScore + 0.5 * stability.finalScore)
      : null;

  return {
    faultManagement,
    faultManagementQuestionnaireCode: CORE_FAULT_MANAGEMENT_CODE,
    stability,
    stabilityQuestionnaireCode: CORE_STABILITY_CODE,
    combinedScore,
  };
}

/**
 * What the caller answered in the previous version of this questionnaire, matched question by
 * question (Question.previousSortOrder) and sub-scenario by code — a reminder while answering the
 * new version, which always starts empty (QUESTIONNAIRE_VERSIONS_PLAN.md). Null without one.
 */
export async function getPreviousAnswers(
  membershipId: string | null,
  questionnaireCode: string,
): Promise<PreviousAnswersDto | null> {
  if (!membershipId) return null;
  const questionnaire = await prisma.questionnaire.findUnique({
    where: { code: questionnaireCode },
    include: { questions: { orderBy: { sortOrder: 'asc' } }, subScenarios: true },
  });
  if (!questionnaire) throw new QuestionnaireNotFoundError();

  const previous = await prisma.questionnaireResponse.findFirst({
    where: { membershipId, questionnaire: { family: questionnaire.family, version: questionnaire.version - 1 } },
    include: {
      questionnaire: true,
      answers: { include: { question: true, subScenario: true } },
      comments: { include: { question: true } },
    },
  });
  if (!previous) return null;

  const questions = questionnaire.questions.flatMap((q) => {
    const answers = previous.answers.filter((a) => a.question.sortOrder === q.previousSortOrder);
    const comment = previous.comments.find((c) => c.question.sortOrder === q.previousSortOrder);
    const previousText = answers[0]?.question.questionText ?? comment?.question.questionText;
    if (!previousText) return [];
    return [
      {
        questionId: q.id,
        previousQuestionText: previousText,
        answers: [...questionnaire.subScenarios]
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .flatMap((s) => {
            const answer = answers.find((a) => a.subScenario.code === s.code);
            if (!answer) return [];
            const optionText = {
              A: answer.question.optionAText,
              B: answer.question.optionBText,
              C: answer.question.optionCText,
              D: answer.question.optionDText,
            }[answer.selectedOption];
            return [{ subScenarioId: s.id, selectedOption: answer.selectedOption, optionText: optionText ?? '' }];
          }),
        comment: comment?.commentText.trim() || null,
      },
    ];
  });
  return questions.length > 0 ? { versionLabel: versionLabel(previous.questionnaire), questions } : null;
}
