import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma';
import { createProject, updateProject } from '../src/modules/projects/projects.service';
import { ForbiddenError, getOrCreateResponse, submitResponse, upsertAnswer } from '../src/modules/responses/responses.service';
import {
  getOrganizationGap,
  getResponseGap,
  getTargets,
  InvalidTargetScopeError,
  setExpectation,
  updateTargets,
} from '../src/modules/targets/targets.service';

// Target levels and gap (PRE_CONSULTANT_PLAN.md M1) against the real local Postgres.

const PREFIX = '__integration-test-targets';
const V2 = 'RAN_FM_GB1059A';
const CODE = 'RAN_FM_GB1523A_V3';
const T4 = { level: 4, year: 2028 };
const T3 = { level: 3, year: 2027 };

let orgId: string;
let projectId: string;
let natCos: { id: string }[];
let engineer: { sub: string; membershipId: string };
let other: { sub: string; membershipId: string };
let responseId: string;

const scope = () => ({ organizationId: orgId, projectId });
const save = (target: typeof T4 | null, own: Record<number, typeof T4 | null> = {}) =>
  updateTargets(scope(), {
    questionnaireCode: CODE,
    target,
    natCos: natCos.map((n, i) => ({ opCoId: n.id, target: own[i] ?? null })),
  });

async function member(label: string, opCoId: string) {
  const user = await prisma.user.create({
    data: { email: `${PREFIX}-${label}__@example.com`, passwordHash: 'x', role: 'NORMAL_USER', organizationId: orgId },
  });
  const m = await prisma.membership.create({
    data: { userId: user.id, organizationId: orgId, projectId, role: 'NORMAL_USER', opCoId },
  });
  return { sub: user.id, membershipId: m.id };
}

async function answerAll(caller: typeof engineer, option: 'B' | 'C') {
  const { id } = await getOrCreateResponse(caller, CODE);
  const q = await prisma.questionnaire.findUniqueOrThrow({ where: { code: CODE }, include: { questions: true, subScenarios: true, effectivenessIndicators: true } });
  await prisma.responseKei.createMany({
    data: q.effectivenessIndicators.map((k) => ({ responseId: id, indicatorId: k.id, comment: 'not measured' })),
  });
  await prisma.answer.createMany({
    data: q.questions.flatMap((question) =>
      q.subScenarios.map((s) => ({ responseId: id, questionId: question.id, subScenarioId: s.id, selectedOption: option })),
    ),
  });
  return { id, question: q.questions.find((x) => x.sortOrder === 0)!, subScenario: q.subScenarios[0]! };
}

beforeAll(async () => {
  orgId = (await prisma.organization.create({ data: { name: `${PREFIX}-org__` } })).id;
  natCos = [];
  for (const name of ['Alpha', 'Beta']) {
    natCos.push(await prisma.opCo.create({ data: { name, country: 'Germany', organizationId: orgId } }));
  }
  projectId = (await createProject(`${PREFIX}-project__`)).id;
  await updateProject(projectId, { organizationIds: [orgId], questionnaireCodes: [CODE] });
  engineer = await member('one', natCos[0]!.id);
  other = await member('two', natCos[1]!.id);
});

afterAll(async () => {
  await prisma.questionnaireResponse.deleteMany({ where: { membership: { organizationId: orgId } } });
  await prisma.membership.deleteMany({ where: { organizationId: orgId } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.project.delete({ where: { id: projectId } });
  await prisma.opCo.deleteMany({ where: { organizationId: orgId } });
  await prisma.organization.delete({ where: { id: orgId } });
});

describe('targets', () => {
  it('saves one for the organization and one for a NatCo, for every version of the assessment', async () => {
    await save(T4, { 1: T3 });
    const saved = await getTargets(scope(), V2);
    expect(saved.target).toEqual(T4);
    expect(saved.natCos.map((n) => n.target)).toEqual([null, T3]);
    // Another project of the same organization has its own targets.
    expect((await getTargets({ organizationId: orgId, projectId: null }, CODE)).target).toBeNull();
  });

  it('refuses a NatCo of another organization and a project the organization is not in', async () => {
    const stranger = await prisma.opCo.findFirst({ where: { organizationId: { not: orgId } } });
    await expect(
      updateTargets(scope(), { questionnaireCode: CODE, target: T4, natCos: [{ opCoId: stranger?.id ?? 'none', target: T3 }] }),
    ).rejects.toThrow(InvalidTargetScopeError);
    await expect(
      updateTargets({ organizationId: orgId, projectId: 'none' }, { questionnaireCode: CODE, target: T4, natCos: [] }),
    ).rejects.toThrow(InvalidTargetScopeError);
    expect((await getTargets(scope(), CODE)).target).toEqual(T4);
  });
});

describe('gap', () => {
  it('hides the official target until the person has submitted', async () => {
    const answered = await answerAll(engineer, 'B');
    responseId = answered.id;
    await setExpectation(responseId, engineer.sub, 3);
    expect(await getResponseGap(responseId, engineer.sub)).toEqual({ officialTarget: null, expectedLevel: 3, gap: null });

    await submitResponse(responseId, engineer.sub);
    const gap = await getResponseGap(responseId, engineer.sub);
    expect(gap.officialTarget).toEqual(T4);
    // All B: six questions at 3 and two (top 3, weight 0.2) at 2 → 2.8.
    expect(gap.gap).toMatchObject({ targetLevel: 4, todayScore: 2.8, gap: 1.2 });
    expect(gap.gap!.questions).toHaveLength(8);
    expect(gap.gap!.questions[0]).toMatchObject({ todayOption: 'B', neededOption: 'A', scoreEffect: 0.2 });

    // An unsubmitted edit changes neither the score nor the gap.
    await upsertAnswer(responseId, engineer.sub, {
      questionId: answered.question.id,
      subScenarioId: answered.subScenario.id,
      selectedOption: 'D',
    });
    expect((await getResponseGap(responseId, engineer.sub)).gap!.todayScore).toBe(2.8);
  });

  it('is only for the person themself', async () => {
    await expect(getResponseGap(responseId, other.sub)).rejects.toThrow(ForbiddenError);
    await expect(setExpectation(responseId, other.sub, 1)).rejects.toThrow(ForbiddenError);
  });

  it('averages an organization and narrows to a NatCo with its own target', async () => {
    const { id } = await answerAll(other, 'C');
    await submitResponse(id, other.sub);
    // All C: 2 × 0.8 + 1 × 0.2 = 1.8.
    const whole = await getOrganizationGap(scope(), CODE);
    expect(whole).toMatchObject({ target: T4, submittedCount: 2, todayScore: 2.3 });
    expect(whole.gap).toMatchObject({ todayScore: 2.3, gap: 1.7 });
    expect(whole.natCos.map((n) => [n.opCoName, n.submittedCount, n.todayScore, n.target?.level])).toEqual([
      ['Alpha', 1, 2.8, 4],
      ['Beta', 1, 1.8, 3],
    ]);
    const beta = await getOrganizationGap(scope(), CODE, natCos[1]!.id);
    expect(beta.gap).toMatchObject({ targetLevel: 3, todayScore: 1.8, gap: 1.2 });
  });

  it('falls back to the person’s own expectation without an official target', async () => {
    await save(null);
    const gap = await getResponseGap(responseId, engineer.sub);
    expect(gap.officialTarget).toBeNull();
    expect(gap.gap).toMatchObject({ targetLevel: 3 });
    expect(gap.gap!.gap).toBeCloseTo(0.2);
    expect(await getOrganizationGap(scope(), CODE)).toMatchObject({ target: null, gap: null, todayScore: 2.3 });
  });
});
