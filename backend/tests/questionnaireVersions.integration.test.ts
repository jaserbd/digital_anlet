import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma';
import {
  getAcceptingResponses,
  getQuestionnaireByCode,
  listHvsEntries,
  listQuestionnaires,
} from '../src/modules/questionnaire/questionnaire.service';
import {
  AcceptanceClosedError,
  QuestionnaireNotInProjectError,
  deleteAnswer,
  getOrCreateResponse,
  getPreviousAnswers,
  getResult,
  submitResponse,
  upsertAnswer,
  upsertComment,
} from '../src/modules/responses/responses.service';
import { getOpCoBenchmarkingSummary } from '../src/modules/insights/insights.service';
import { InvalidQuestionnaireSelectionError, createProject, updateProject } from '../src/modules/projects/projects.service';

// QUESTIONNAIRE_VERSIONS_PLAN.md against the real local Postgres: a project on the old version
// (with a submitted and an unsubmitted response) is moved to the new one.

const PREFIX = '__integration-test-versions';
const V2 = 'RAN_FM_GB1059A';
const V3 = 'RAN_FM_GB1523A_V3';

let orgId: string;
let projectId: string;
let submitter: { sub: string; membershipId: string };
let starter: { sub: string; membershipId: string };
let submittedId: string;
let startedId: string;

async function member(label: string, project: string | null) {
  const user = await prisma.user.create({
    data: { email: `${PREFIX}-${label}__@example.com`, passwordHash: 'x', role: 'NORMAL_USER', organizationId: orgId },
  });
  const membership = await prisma.membership.create({
    data: { userId: user.id, organizationId: orgId, projectId: project, role: 'NORMAL_USER' },
  });
  return { sub: user.id, membershipId: membership.id };
}

function structure(code: string) {
  return prisma.questionnaire.findUniqueOrThrow({
    where: { code },
    include: { questions: { orderBy: { sortOrder: 'asc' } }, subScenarios: { orderBy: { sortOrder: 'asc' } } },
  });
}

const ranOf = <T extends { family: string }>(items: T[]) => items.filter((i) => i.family === V2);
const executive = () => ({ membershipId: starter.membershipId, organizationId: orgId });

beforeAll(async () => {
  orgId = (await prisma.organization.create({ data: { name: `${PREFIX}-org__` } })).id;
  projectId = (await createProject(`${PREFIX}-project__`)).id;
  await updateProject(projectId, { organizationIds: [orgId], questionnaireCodes: [V2] });
  submitter = await member('submitter', projectId);
  starter = await member('starter', projectId);

  const v2 = await structure(V2);
  submittedId = (await getOrCreateResponse(submitter, V2)).id;
  for (const q of v2.questions) {
    for (const s of v2.subScenarios) {
      await upsertAnswer(submittedId, submitter.sub, { questionId: q.id, subScenarioId: s.id, selectedOption: 'B' });
    }
  }
  await upsertComment(submittedId, submitter.sub, {
    questionId: v2.questions[2]!.id,
    commentText: 'Only for two vendors',
    subScenarioIds: [],
    appliesToNone: true,
  });
  await submitResponse(submittedId, submitter.sub);
  startedId = (await getOrCreateResponse(starter, V2)).id;
});

afterAll(async () => {
  const users = await prisma.user.findMany({ where: { email: { startsWith: PREFIX } }, select: { id: true } });
  const userIds = users.map((u) => u.id);
  await prisma.questionnaireResponse.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.membership.deleteMany({ where: { organizationId: orgId } });
  await prisma.questionnaireProjectSetting.deleteMany({ where: { organizationId: orgId } });
  await prisma.projectOrganization.deleteMany({ where: { organizationId: orgId } });
  await prisma.project.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.organization.delete({ where: { id: orgId } });
  await prisma.$disconnect();
});

describe('questionnaire versions (real DB)', () => {
  it('changes nothing for a project still on the old version', async () => {
    const listed = ranOf(await listQuestionnaires(projectId, { membershipId: submitter.membershipId }));
    expect(listed.map((q) => [q.code, q.name, q.isCurrent, q.isLatest])).toEqual([
      [V2, 'RAN Fault Management v2.0.0', true, false],
    ]);
    const v2 = await structure(V2);
    expect(await getAcceptingResponses(v2.id, orgId, projectId)).toBe(true);
    expect((await getQuestionnaireByCode(V2, orgId, projectId)).currentVersion).toBeNull();
    await expect(getOrCreateResponse(submitter, V3)).rejects.toBeInstanceOf(QuestionnaireNotInProjectError);
  });

  it('refuses two versions of one assessment in a project', async () => {
    await expect(updateProject(projectId, { questionnaireCodes: [V2, V3] })).rejects.toBeInstanceOf(
      InvalidQuestionnaireSelectionError,
    );
  });

  it('makes the old version read-only after moving, keeping its results visible', async () => {
    const before = await getResult(submittedId, submitter.sub);
    await updateProject(projectId, { questionnaireCodes: [V3] });

    const v2 = await structure(V2);
    const answer = { questionId: v2.questions[0]!.id, subScenarioId: v2.subScenarios[0]!.id, selectedOption: 'A' as const };
    await expect(upsertAnswer(submittedId, submitter.sub, answer)).rejects.toBeInstanceOf(AcceptanceClosedError);
    await expect(submitResponse(startedId, starter.sub)).rejects.toBeInstanceOf(AcceptanceClosedError);
    expect(await getResult(submittedId, submitter.sub)).toEqual(before);

    const dto = await getQuestionnaireByCode(V2, orgId, projectId);
    expect(dto.acceptingResponses).toBe(false);
    expect(dto.currentVersion).toEqual({ code: V3, versionLabel: 'v3.0.1', isNewer: true });

    const mine = ranOf(await listQuestionnaires(projectId, { membershipId: submitter.membershipId }));
    expect(mine.map((q) => [q.code, q.isCurrent, q.myResponse?.status ?? null])).toEqual([
      [V3, true, null],
      [V2, false, 'SUBMITTED'],
    ]);
    expect(mine[1]!.myResponse!.finalScore).toBe(before.finalScore);
  });

  it('shows dashboards both versions, with separate counts and averages', async () => {
    const entries = ranOf(await listHvsEntries(projectId, executive()));
    expect(entries.map((e) => [e.key, e.submittedCount, e.averageScore])).toEqual([
      [V3, 0, null],
      [V2, 1, (await getResult(submittedId, submitter.sub)).finalScore],
    ]);
    const scope = { organizationId: orgId, projectId };
    expect((await getOpCoBenchmarkingSummary(scope, V3)).rows.every((r) => r.averageFinalScore === null)).toBe(true);
    expect((await getOpCoBenchmarkingSummary(scope, V2)).rows.some((r) => r.averageFinalScore !== null)).toBe(true);
  });

  it('gives Normal Users no organization-wide counts', async () => {
    const entries = ranOf(await listHvsEntries(projectId, { membershipId: submitter.membershipId }));
    expect(entries.map((e) => [e.submittedCount, e.averageScore, e.myStatus])).toEqual([
      [null, null, null],
      [null, null, 'SUBMITTED'],
    ]);
  });

  it("counts an assessment as the person's own only once something is answered, not when just opened", async () => {
    const viewer = { membershipId: submitter.membershipId };
    const status = async () => ranOf(await listHvsEntries(projectId, viewer)).find((e) => e.key === V3)!.myStatus;
    const opened = await getOrCreateResponse(submitter, V3);
    expect(await status()).toBeNull();

    const v3 = await structure(V3);
    const pair = { questionId: v3.questions[0]!.id, subScenarioId: v3.subScenarios[0]!.id };
    await upsertAnswer(opened.id, submitter.sub, { ...pair, selectedOption: 'A' });
    expect(await status()).toBe('IN_PROGRESS');
    await deleteAnswer(opened.id, submitter.sub, pair);
    expect(await status()).toBeNull();

    // The other member only opened v2: no longer listed beside the current version.
    const others = ranOf(await listQuestionnaires(projectId, { membershipId: starter.membershipId }));
    expect(others.map((q) => q.code)).toEqual([V3]);
  });

  it('starts the new version empty and offers the earlier answers beside each question', async () => {
    const response = await getOrCreateResponse(submitter, V3);
    expect([response.answers, response.comments]).toEqual([[], []]);
    const previous = await getPreviousAnswers(submitter.membershipId, V3);
    const v3 = await structure(V3);
    expect(previous!.versionLabel).toBe('v2.0.0');
    expect(previous!.questions.map((q) => q.questionId)).toEqual(v3.questions.map((q) => q.id));
    expect(previous!.questions[0]!.answers).toHaveLength(5);
    expect(previous!.questions[0]!.answers.every((a) => a.selectedOption === 'B' && a.optionText.length > 0)).toBe(true);
    expect(previous!.questions[2]!.comment).toBe('Only for two vendors');
    expect(await getPreviousAnswers(submitter.membershipId, V2)).toBeNull();
  });

  it('can be moved back, making the old version editable again', async () => {
    const started = await getOrCreateResponse(submitter, V3);
    const v3 = await structure(V3);
    await upsertAnswer(started.id, submitter.sub, {
      questionId: v3.questions[0]!.id,
      subScenarioId: v3.subScenarios[0]!.id,
      selectedOption: 'A',
    });
    await updateProject(projectId, { questionnaireCodes: [V2] });
    expect((await getQuestionnaireByCode(V2, orgId, projectId)).acceptingResponses).toBe(true);
    // The new version was started, so it stays listed — as another version, read-only.
    const mine = ranOf(await listQuestionnaires(projectId, { membershipId: submitter.membershipId }));
    expect(mine.map((q) => [q.code, q.isCurrent])).toEqual([[V3, false], [V2, true]]);
    expect((await getQuestionnaireByCode(V3, orgId, projectId)).acceptingResponses).toBe(false);
  });

  it('offers the newest version outside projects without locking the older one', async () => {
    const outside = await member('outside', null);
    const old = await getOrCreateResponse(outside, V2);
    const v2 = await structure(V2);
    await upsertAnswer(old.id, outside.sub, {
      questionId: v2.questions[0]!.id,
      subScenarioId: v2.subScenarios[0]!.id,
      selectedOption: 'A',
    });
    const mine = ranOf(await listQuestionnaires(null, { membershipId: outside.membershipId }));
    expect(mine.map((q) => [q.code, q.isCurrent])).toEqual([[V3, true], [V2, false]]);
  });
});
