import type {
  AnswerOption,
  EffectivenessIndicatorDto,
  HvsListItemDto,
  MyResponseDto,
  QuestionDto,
  QuestionOptionDto,
  QuestionnaireDto,
  QuestionnaireSummaryDto,
  ResponseStatus,
} from '@anlet/shared';
import { prisma } from '../../lib/prisma';
import { RESPONSE_WITH_DATA } from '../../lib/responseData';
import { round4 } from '../../lib/rounding';
import { HVS_GROUPS } from './hvsGroups';
import { findSupersedingVersion, newestPerFamily, versionLabel, versionedName } from './versions';

export class QuestionnaireNotFoundError extends Error {}
export class OrganizationNotFoundError extends Error {}

const OPTION_LETTERS: AnswerOption[] = ['A', 'B', 'C', 'D'];

// Prisma Decimal columns (or plain numbers) — Number() converts either.
type NumberLike = number | { toString(): string };

// The option A-D text/criteria column shape shared by Question and EffectivenessIndicator.
interface OptionColumns {
  optionAText: string;
  optionBText: string | null;
  optionCText: string | null;
  optionDText: string | null;
  optionACriteria: NumberLike | null;
  optionBCriteria: NumberLike | null;
  optionCCriteria: NumberLike | null;
  optionDCriteria: NumberLike | null;
}

// Criteria numbers are intentionally exposed to the client (SECOND_REVIEW.md item 6) so
// users can see each option's score while answering — a deliberate reversal of the prior
// anti-gaming stance (criteria used to be stripped so users couldn't just pick the
// highest-scoring option without reasoning about the question).
function toOptionDtos(row: OptionColumns): QuestionOptionDto[] {
  const optionText = [row.optionAText, row.optionBText, row.optionCText, row.optionDText];
  const optionCriteria = [row.optionACriteria, row.optionBCriteria, row.optionCCriteria, row.optionDCriteria];
  return OPTION_LETTERS.map((option, i) => ({
    option,
    text: optionText[i],
    criteria: optionCriteria[i] != null ? Number(optionCriteria[i]) : null,
  })).filter(
    (o): o is { option: AnswerOption; text: string; criteria: number } => o.text != null && o.criteria != null,
  );
}

/**
 * The questionnaire ids a project works with (PROJECT_QUESTIONNAIRES_PLAN.md), or null (= every
 * questionnaire) for no project — a membership outside projects, or the admin context.
 */
export async function getAllowedQuestionnaireIds(projectId: string | null): Promise<Set<string> | null> {
  if (!projectId) return null;
  const rows = await prisma.projectQuestionnaire.findMany({ where: { projectId }, select: { questionnaireId: true } });
  return new Set(rows.map((q) => q.questionnaireId));
}

/** Whose view a listing is. */
export interface ListingViewer {
  // The caller's active membership: marks their own responses.
  membershipId?: string | null;
  // The organization whose results the caller may see — null for Normal Users.
  organizationId?: string | null;
  // Every assessment, not just the project's (Application Admins, questionnaire selection).
  allAssessments?: boolean;
  // Every version too, whether or not it holds results (Application Admins across projects).
  allVersions?: boolean;
  // Submitted counts and averages over every organization — Application Admins only.
  allResults?: boolean;
}

interface OrgResults {
  submittedCount: number;
  averageScore: number | null;
}

async function loadListing(projectId: string | null, viewer: ListingViewer) {
  const allowed = await getAllowedQuestionnaireIds(projectId);
  const all = await prisma.questionnaire.findMany({
    where: { isActive: true },
    orderBy: [{ networkType: 'asc' }, { hvsCategory: 'asc' }, { family: 'asc' }, { version: 'desc' }],
  });
  const familySize = new Map<string, number>();
  for (const q of all) familySize.set(q.family, (familySize.get(q.family) ?? 0) + 1);

  const latestIds = new Set(newestPerFamily(all).map((q) => q.id));
  // Current = the project's version; the newest for assessments the project doesn't include.
  const selected = allowed ? newestPerFamily(all.filter((q) => allowed.has(q.id))) : [];
  const selectedFamilies = new Set(selected.map((q) => q.family));
  const currentIds = new Set([
    ...selected.map((q) => q.id),
    ...all.filter((q) => latestIds.has(q.id) && !selectedFamilies.has(q.family)).map((q) => q.id),
  ]);

  // Only what the caller really started — merely opening a questionnaire creates an empty response.
  const mine = viewer.membershipId
    ? await prisma.questionnaireResponse.findMany({
        where: { membershipId: viewer.membershipId, ...RESPONSE_WITH_DATA },
        select: { id: true, questionnaireId: true, status: true, submittedAt: true, result: { select: { finalScore: true } } },
      })
    : [];
  const myResponses = new Map<string, MyResponseDto>(
    mine.map((r) => [
      r.questionnaireId,
      {
        id: r.id,
        status: r.status,
        submittedAt: r.submittedAt?.toISOString() ?? null,
        finalScore: r.status === 'SUBMITTED' && r.result ? Number(r.result.finalScore) : null,
      },
    ]),
  );

  // Results per version — only needed where there is more than one.
  const versionedIds = all.filter((q) => familySize.get(q.family)! > 1).map((q) => q.id);
  const orgResults = new Map<string, OrgResults>();
  if (versionedIds.length > 0 && (viewer.organizationId || viewer.allResults)) {
    const submitted = await prisma.questionnaireResponse.findMany({
      where: {
        status: 'SUBMITTED',
        questionnaireId: { in: versionedIds },
        membership: {
          role: { in: ['NORMAL_USER', 'EXECUTIVE'] }, // Project Admins' test answers never count
          ...(viewer.organizationId ? { organizationId: viewer.organizationId, projectId } : {}),
        },
      },
      select: { questionnaireId: true, result: { select: { finalScore: true } } },
    });
    for (const id of versionedIds) {
      const own = submitted.filter((r) => r.questionnaireId === id);
      const scores = own.flatMap((r) => (r.result ? [Number(r.result.finalScore)] : []));
      orgResults.set(id, {
        submittedCount: own.length,
        averageScore: scores.length > 0 ? round4(scores.reduce((sum, v) => sum + v, 0) / scores.length) : null,
      });
    }
  }

  const listed = all.filter((q) => {
    if (currentIds.has(q.id)) return viewer.allAssessments || !allowed || allowed.has(q.id);
    if (viewer.allVersions) return true;
    // An earlier version stays listed while it holds results the caller may see — but only beside
    // a version the project works with (a deselected assessment disappears as a whole).
    const familyListed = viewer.allAssessments || !allowed || selectedFamilies.has(q.family);
    return familyListed && (myResponses.has(q.id) || (orgResults.get(q.id)?.submittedCount ?? 0) > 0);
  });

  const summaries: QuestionnaireSummaryDto[] = listed.map((q) => ({
    code: q.code,
    name: versionedName(q, familySize.get(q.family)!),
    networkType: q.networkType,
    hvsCategory: q.hvsCategory,
    inReview: q.inReview,
    family: q.family,
    version: q.version,
    versionLabel: versionLabel(q),
    isCurrent: currentIds.has(q.id),
    isLatest: latestIds.has(q.id),
    myResponse: myResponses.get(q.id) ?? null,
  }));
  return { summaries, orgResultsByCode: new Map(listed.map((q) => [q.code, orgResults.get(q.id) ?? null])) };
}

// `projectId`: the project whose questionnaires are listed (the caller's active membership's
// project); null for the admin context and project-less memberships. Earlier versions with results
// the viewer may see are listed too, marked `isCurrent: false`.
export async function listQuestionnaires(
  projectId: string | null = null,
  viewer: ListingViewer = {},
): Promise<QuestionnaireSummaryDto[]> {
  return (await loadListing(projectId, viewer)).summaries;
}

/**
 * Domain -> HVS picker listing (FORTH_REVIEW.md items 5/6) — additive alongside
 * listQuestionnaires, which keeps driving the assessment-taking picker (DomainPickerPage)
 * unchanged, since Core Fault Management and Stability must stay separately answerable
 * there. This is for results-viewing/benchmarking contexts, where the two should present as
 * one "Core Network Fault Management & Stability Assessment" HVS entry.
 */
export async function listHvsEntries(
  projectId: string | null = null,
  viewer: ListingViewer = {},
): Promise<HvsListItemDto[]> {
  const { summaries: questionnaires, orgResultsByCode } = await loadListing(projectId, viewer);
  const byCode = new Map(questionnaires.map((q) => [q.code, q]));
  const grouped = new Set(HVS_GROUPS.flatMap((g) => g.questionnaireCodes));
  // Submitted once any of an entry's questionnaires is; null when none was started.
  const myStatus = (codes: string[]): ResponseStatus | null => {
    const statuses = codes.flatMap((code) => byCode.get(code)?.myResponse?.status ?? []);
    return statuses.includes('SUBMITTED') ? 'SUBMITTED' : (statuses[0] ?? null);
  };
  // A group is selected for a project as a whole (both halves), so it's listed only when all of
  // its questionnaires are available. Its version is its first member's.
  const groups = HVS_GROUPS.filter((g) => g.questionnaireCodes.every((code) => byCode.has(code)));
  const items: HvsListItemDto[] = groups.map((g) => {
    const first = byCode.get(g.questionnaireCodes[0]!)!;
    return {
      kind: 'group' as const,
      key: g.groupCode,
      name: g.groupName,
      networkType: g.networkType,
      questionnaireCodes: g.questionnaireCodes,
      family: g.groupCode,
      version: first.version,
      versionLabel: first.versionLabel,
      isCurrent: first.isCurrent,
      isLatest: first.isLatest,
      submittedCount: null,
      averageScore: null,
      myStatus: myStatus(g.questionnaireCodes),
    };
  });
  for (const q of questionnaires) {
    if (grouped.has(q.code)) continue;
    const results = orgResultsByCode.get(q.code) ?? null;
    items.push({
      kind: 'single',
      key: q.code,
      name: q.name,
      networkType: q.networkType,
      questionnaireCodes: [q.code],
      family: q.family,
      version: q.version,
      versionLabel: q.versionLabel,
      isCurrent: q.isCurrent,
      isLatest: q.isLatest,
      submittedCount: results?.submittedCount ?? null,
      averageScore: results?.averageScore ?? null,
      myStatus: myStatus([q.code]),
    });
  }
  return items;
}

/**
 * Accepting-responses flag (THIRD_REVIEW.md item 7) — per project + organization for memberships
 * in a project (QuestionnaireProjectSetting, PROJECTS_V2_PLAN.md), per organization otherwise
 * (QuestionnaireOrgSetting). Defaults to true when no row exists. Always false for a version the
 * project has moved on from (QUESTIONNAIRE_VERSIONS_PLAN.md): its answers are read-only.
 */
export async function getAcceptingResponses(
  questionnaireId: string,
  organizationId: string,
  projectId: string | null = null,
): Promise<boolean> {
  if (await findSupersedingVersion(questionnaireId, projectId)) return false;
  const setting = projectId
    ? await prisma.questionnaireProjectSetting.findUnique({
        where: { projectId_organizationId_questionnaireId: { projectId, organizationId, questionnaireId } },
      })
    : await prisma.questionnaireOrgSetting.findUnique({
        where: { questionnaireId_organizationId: { questionnaireId, organizationId } },
      });
  return setting?.acceptingResponses ?? true;
}

/** Admin-only: toggles whether a questionnaire still accepts response mutations/submissions
 * for one specific organization — see responses.service.ts's AcceptanceClosedError. */
export async function setAcceptingResponses(
  code: string,
  organizationId: string,
  acceptingResponses: boolean,
  projectId: string | null = null,
): Promise<void> {
  const questionnaire = await prisma.questionnaire.findUnique({ where: { code } });
  if (!questionnaire) {
    throw new QuestionnaireNotFoundError();
  }
  const organization = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!organization) {
    throw new OrganizationNotFoundError();
  }
  if (projectId) {
    await prisma.questionnaireProjectSetting.upsert({
      where: {
        projectId_organizationId_questionnaireId: { projectId, organizationId, questionnaireId: questionnaire.id },
      },
      update: { acceptingResponses },
      create: { projectId, organizationId, questionnaireId: questionnaire.id, acceptingResponses },
    });
    return;
  }
  await prisma.questionnaireOrgSetting.upsert({
    where: { questionnaireId_organizationId: { questionnaireId: questionnaire.id, organizationId } },
    update: { acceptingResponses },
    create: { questionnaireId: questionnaire.id, organizationId, acceptingResponses },
  });
}

export async function getQuestionnaireByCode(
  code: string,
  organizationId: string,
  projectId: string | null = null,
): Promise<QuestionnaireDto> {
  const questionnaire = await prisma.questionnaire.findUnique({
    where: { code },
    include: {
      subScenarios: { orderBy: { sortOrder: 'asc' } },
      questions: { orderBy: { sortOrder: 'asc' } },
      effectivenessIndicators: { orderBy: { sortOrder: 'asc' } },
    },
  });

  if (!questionnaire || !questionnaire.isActive) {
    throw new QuestionnaireNotFoundError();
  }

  const [acceptingResponses, superseding, familySize] = await Promise.all([
    getAcceptingResponses(questionnaire.id, organizationId, projectId),
    findSupersedingVersion(questionnaire.id, projectId),
    prisma.questionnaire.count({ where: { family: questionnaire.family, isActive: true } }),
  ]);

  const questions: QuestionDto[] = questionnaire.questions.map((q) => {
    const options = toOptionDtos(q);
    return {
      id: q.id,
      sortOrder: q.sortOrder,
      cognitiveActivity: q.cognitiveActivity,
      serviceCapability: q.serviceCapability,
      questionText: q.questionText,
      weight: Number(q.weight),
      includeInE2ECheck: q.includeInE2ECheck,
      options,
      answeringGuideline: q.answeringGuideline,
    };
  });

  return {
    id: questionnaire.id,
    code: questionnaire.code,
    name: versionedName(questionnaire, familySize),
    networkType: questionnaire.networkType,
    hvsCategory: questionnaire.hvsCategory,
    hasE2ECheck: questionnaire.hasE2ECheck,
    inReview: questionnaire.inReview,
    guidelineText: questionnaire.guidelineText,
    acceptingResponses,
    subScenarios: questionnaire.subScenarios.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      description: s.description ?? '',
      category: s.category,
      faultDistributionWeight: Number(s.faultDistributionWeight),
      sortOrder: s.sortOrder,
    })),
    questions,
    effectivenessIndicators: questionnaire.effectivenessIndicators.map(
      (k): EffectivenessIndicatorDto => ({
        id: k.id,
        sortOrder: k.sortOrder,
        name: k.name,
        description: k.description,
        weight: Number(k.weight),
        options: toOptionDtos(k),
      }),
    ),
    keiNote: questionnaire.keiNote,
    currentVersion: superseding ? {
          code: superseding.code,
          versionLabel: versionLabel(superseding),
          isNewer: superseding.version > questionnaire.version,
        }
      : null,
    versionLabel: familySize > 1 ? versionLabel(questionnaire) : null,
  };
}
