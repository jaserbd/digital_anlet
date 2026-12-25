import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma';
import { createProject, updateProject } from '../src/modules/projects/projects.service';
import { InvalidTargetScopeError } from '../src/modules/targets/targets.service';
import { setValueEnabled, listOrganizations } from '../src/modules/organizations/organizations.service';
import { canSeeValue, getValueCase, updateValueAssumptions, updateValueInputs } from '../src/modules/value/value.service';

// Value calculator storage (PRE_CONSULTANT_PLAN.md M3) against the real local Postgres.

const PREFIX = '__integration-test-value';
const V2 = 'RAN_FM_GB1059A';
const CODE = 'RAN_FM_GB1523A_V3';
const EMPTY = {
  detailed: false,
  faultTickets: null,
  teams: [],
  ticketsPerYear: null,
  fieldHoursPerTicket: null,
  fieldWaitingHours: null,
  costPerHour: null,
  repairHours: null,
  outageMinutes: null,
  customers: null,
  monthlyRevenue: null,
  costItems: null,
  revenueItems: null,
  hoursToBudget: null,
  oneTimeCost: null,
  runningCost: null,
  estimates: [],
};
const OWN = { repairTime: { low: 5, expected: 10, high: 15 }, fieldTime: { low: 1, expected: 2, high: 3 } };

let orgId: string;
let projectId: string;
let natCoId: string;
const scope = () => ({ organizationId: orgId, projectId });

beforeAll(async () => {
  orgId = (await prisma.organization.create({ data: { name: `${PREFIX}-org__` } })).id;
  natCoId = (await prisma.opCo.create({ data: { name: 'Alpha', country: 'Germany', organizationId: orgId } })).id;
  projectId = (await createProject(`${PREFIX}-project__`)).id;
  await updateProject(projectId, { organizationIds: [orgId], questionnaireCodes: [CODE] });
});

afterAll(async () => {
  await prisma.project.delete({ where: { id: projectId } });
  await prisma.opCo.deleteMany({ where: { organizationId: orgId } });
  await prisma.organization.delete({ where: { id: orgId } });
});

describe('value pilot', () => {
  it('is off for a new organization, switched per organization, and always on for Application Admins', async () => {
    const other = await prisma.organization.create({ data: { name: `${PREFIX}-other__` } });
    try {
      expect([await canSeeValue('EXECUTIVE', orgId), await canSeeValue('PROJECT_ADMIN', orgId), await canSeeValue('ADMIN', orgId)]).toEqual([false, false, true]);
      expect(await setValueEnabled(orgId, true)).toMatchObject({ id: orgId, valueEnabled: true });
      expect([await canSeeValue('EXECUTIVE', orgId), await canSeeValue('EXECUTIVE', other.id)]).toEqual([true, false]);
      expect((await listOrganizations()).find((o) => o.id === orgId)?.valueEnabled).toBe(true);
      await setValueEnabled(orgId, false);
      expect(await canSeeValue('EXECUTIVE', orgId)).toBe(false);
      await expect(setValueEnabled('none', true)).rejects.toThrow();
    } finally {
      await prisma.organization.delete({ where: { id: other.id } });
    }
  });
});

describe('value case', () => {
  it('starts empty, as a draft with the published percentages', async () => {
    expect(await getValueCase(scope(), CODE)).toEqual({
      inputs: EMPTY,
      currency: 'EUR',
      assumptions: null,
      approvedAt: null,
      approvedBy: null,
    });
  });

  it('keeps the numbers of the organization and a NatCo apart, for every version', async () => {
    const save = (opCoId: string | null, ticketsPerYear: number) =>
      updateValueInputs(scope(), { questionnaireCode: CODE, opCoId, currency: 'USD', inputs: { ...EMPTY, ticketsPerYear } });
    await save(null, 100);
    await save(null, 200);
    await save(natCoId, 0);
    expect((await getValueCase(scope(), V2)).inputs.ticketsPerYear).toBe(200);
    expect((await getValueCase(scope(), CODE, natCoId)).inputs.ticketsPerYear).toBe(0);
    expect((await getValueCase({ organizationId: orgId, projectId: null }, CODE)).inputs).toEqual(EMPTY);
    expect(await prisma.valueCase.count({ where: { organizationId: orgId } })).toBe(2);
  });

  it('fills in numbers that a case saved earlier does not have yet', async () => {
    await prisma.valueCase.updateMany({ where: { organizationId: orgId, opCoId: natCoId }, data: { inputs: { ticketsPerYear: 5 } } });
    expect((await getValueCase(scope(), CODE, natCoId)).inputs).toEqual({ ...EMPTY, ticketsPerYear: 5 });
  });

  it('shares the percentages with every NatCo, and a change withdraws the approval', async () => {
    await updateValueAssumptions(scope(), { questionnaireCode: CODE, assumptions: OWN, approved: true }, 'pa@example.com');
    const natCo = await getValueCase(scope(), CODE, natCoId);
    expect(natCo).toMatchObject({ assumptions: OWN, approvedBy: 'pa@example.com' });
    expect(natCo.approvedAt).not.toBeNull();
    // Client numbers don't touch the approval.
    await updateValueInputs(scope(), { questionnaireCode: CODE, opCoId: null, currency: 'USD', inputs: EMPTY });
    expect((await getValueCase(scope(), CODE)).approvedBy).toBe('pa@example.com');

    await updateValueAssumptions(scope(), { questionnaireCode: CODE, assumptions: null, approved: false }, 'pa@example.com');
    expect(await getValueCase(scope(), CODE)).toMatchObject({ assumptions: null, approvedAt: null, approvedBy: null });
  });

  it('refuses a NatCo of another organization and a project the organization is not in', async () => {
    await expect(
      updateValueInputs(scope(), { questionnaireCode: CODE, opCoId: 'none', currency: 'EUR', inputs: EMPTY }),
    ).rejects.toThrow(InvalidTargetScopeError);
    await expect(getValueCase({ organizationId: orgId, projectId: 'none' }, CODE)).rejects.toThrow(InvalidTargetScopeError);
  });
});
