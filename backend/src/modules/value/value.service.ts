import type {
  Role,
  UpdateValueAssumptionsDto,
  UpdateValueInputsDto,
  ValueAssumptionsDto,
  ValueCaseDto,
  ValueInputsDto,
} from '@anlet/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { QuestionnaireNotFoundError, type InsightsScope } from '../insights/insights.service';
import { InvalidTargetScopeError } from '../targets/targets.service';

// Value calculator (PRE_CONSULTANT_PLAN.md M3): stores the client's numbers and the percentages.
// The calculation itself is shown live in the browser (frontend lib/value.ts) and never stored.
// Callers authorize the scope.

const NO_INPUTS: ValueInputsDto = {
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

/** Whether someone acting in this role and organization sees the value pilot. */
export async function canSeeValue(role: Role, organizationId: string): Promise<boolean> {
  if (role === 'ADMIN') return true;
  const organization = await prisma.organization.findUnique({ where: { id: organizationId }, select: { valueEnabled: true } });
  return organization?.valueEnabled ?? false;
}

async function familyOf(questionnaireCode: string): Promise<string> {
  const questionnaire = await prisma.questionnaire.findUnique({ where: { code: questionnaireCode }, select: { family: true } });
  if (!questionnaire) throw new QuestionnaireNotFoundError();
  return questionnaire.family;
}

async function assertScope(scope: InsightsScope, opCoId: string | null): Promise<void> {
  const [opCo, link] = await Promise.all([
    opCoId ? prisma.opCo.count({ where: { id: opCoId, organizationId: scope.organizationId } }) : 1,
    scope.projectId
      ? prisma.projectOrganization.count({ where: { projectId: scope.projectId, organizationId: scope.organizationId } })
      : 1,
  ]);
  if (!opCo || !link) throw new InvalidTargetScopeError();
}

export async function getValueCase(
  scope: InsightsScope,
  questionnaireCode: string,
  opCoId: string | null = null,
): Promise<ValueCaseDto> {
  const family = await familyOf(questionnaireCode);
  await assertScope(scope, opCoId);
  const rows = await prisma.valueCase.findMany({
    where: { ...scope, family, OR: [{ opCoId: null }, ...(opCoId ? [{ opCoId }] : [])] },
  });
  const whole = rows.find((r) => r.opCoId === null);
  const own = rows.find((r) => r.opCoId === opCoId);
  return {
    inputs: { ...NO_INPUTS, ...((own?.inputs ?? {}) as Partial<ValueInputsDto>) },
    currency: own?.currency ?? whole?.currency ?? 'EUR',
    assumptions: (whole?.assumptions ?? null) as ValueAssumptionsDto | null,
    approvedAt: whole?.approvedAt?.toISOString() ?? null,
    approvedBy: whole?.approvedBy ?? null,
  };
}

/** Prisma's upsert can't address a unique key that contains nulls. */
async function save(
  key: { organizationId: string; projectId: string | null; opCoId: string | null; family: string },
  data: Omit<Prisma.ValueCaseUncheckedCreateInput, 'organizationId' | 'projectId' | 'opCoId' | 'family'>,
): Promise<void> {
  const { count } = await prisma.valueCase.updateMany({ where: key, data });
  if (count === 0) await prisma.valueCase.create({ data: { ...key, ...data } });
}

export async function updateValueInputs(scope: InsightsScope, input: UpdateValueInputsDto): Promise<ValueCaseDto> {
  const family = await familyOf(input.questionnaireCode);
  await assertScope(scope, input.opCoId);
  await save(
    { organizationId: scope.organizationId, projectId: scope.projectId, opCoId: input.opCoId, family },
    { inputs: input.inputs as unknown as Prisma.InputJsonObject, currency: input.currency },
  );
  return getValueCase(scope, input.questionnaireCode, input.opCoId);
}

/** Saves the percentages for the whole scope. An approval covers exactly what is saved with it. */
export async function updateValueAssumptions(
  scope: InsightsScope,
  input: UpdateValueAssumptionsDto,
  approver: string,
): Promise<ValueCaseDto> {
  const family = await familyOf(input.questionnaireCode);
  await assertScope(scope, null);
  await save(
    { organizationId: scope.organizationId, projectId: scope.projectId, opCoId: null, family },
    {
      assumptions: input.assumptions
        ? (input.assumptions as Prisma.InputJsonObject)
        : Prisma.DbNull,
      approvedAt: input.approved ? new Date() : null,
      approvedBy: input.approved ? approver : null,
    },
  );
  return getValueCase(scope, input.questionnaireCode);
}
