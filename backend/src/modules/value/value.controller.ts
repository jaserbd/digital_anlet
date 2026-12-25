import type { Request, Response } from 'express';
import { z } from 'zod';
import { authorizedScope, handleKnownErrors, requireCode } from '../targets/targets.controller';
import type { InsightsScope } from '../insights/insights.service';
import { canSeeValue, getValueCase, updateValueAssumptions, updateValueInputs } from './value.service';

const amount = (max: number) => z.number().finite().min(0).max(max).nullable();
const minutes = amount(1e5);
const itemId = z.string().min(1).max(40);
const itemName = z.string().trim().min(1).max(80);
const inputsSchema = z.object({
  questionnaireCode: z.string().min(1),
  opCoId: z.string().min(1).nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  inputs: z.object({
    detailed: z.boolean(),
    faultTickets: amount(1e9),
    teams: z
      .array(
        z.object({
          id: z.string().min(1).max(40),
          name: z.string().trim().min(1).max(60),
          level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
          ticketShare: amount(100),
          minutes,
          stepMinutes: z.object({ detect: minutes, assign: minutes, analyse: minutes, decide: minutes, repair: minutes, close: minutes }),
          waitingHours: amount(8760),
          costPerHour: amount(1e9),
        }),
      )
      .max(8),
    ticketsPerYear: amount(1e9),
    fieldHoursPerTicket: amount(1e4),
    fieldWaitingHours: amount(8760),
    costPerHour: amount(1e9),
    repairHours: amount(8760),
    outageMinutes: amount(525600),
    customers: amount(1e10),
    monthlyRevenue: amount(1e9),
    costItems: z
      .array(
        z.object({
          id: itemId,
          name: itemName,
          kind: z.enum(['tool', 'interface', 'contract', 'penalty', 'other']),
          vendor: z.string().trim().max(80),
          costToday: amount(1e12),
          costAtTarget: amount(1e12),
        }),
      )
      .max(40)
      .nullable(),
    revenueItems: z
      .array(z.object({ id: itemId, name: itemName, customers: amount(1e10), monthlyRevenue: amount(1e9) }))
      .max(20)
      .nullable(),
    hoursToBudget: amount(100),
    oneTimeCost: amount(1e12),
    runningCost: amount(1e12),
    estimates: z.array(z.string().max(64)).max(300),
  }),
});
const percent = z.number().min(0).max(100);
const rangeSchema = z
  .object({ low: percent, expected: percent, high: percent })
  .refine((r) => r.low <= r.expected && r.expected <= r.high);
const assumptionsSchema = z.object({
  questionnaireCode: z.string().min(1),
  assumptions: z
    .object({
      officeTime: rangeSchema,
      forwarding: rangeSchema,
      level1: rangeSchema,
      level2: rangeSchema,
      level3: rangeSchema,
      fieldTime: rangeSchema,
      siteVisits: rangeSchema,
      repairTime: rangeSchema,
      detect: rangeSchema,
      assign: rangeSchema,
      analyse: rangeSchema,
      decide: rangeSchema,
      repair: rangeSchema,
      close: rangeSchema,
    })
    .partial()
    .nullable(),
  approved: z.boolean(),
});

/** The pilot is switched on per organization; Application Admins can always prepare it. */
async function valueScope(req: Request, res: Response): Promise<InsightsScope | null> {
  const scope = authorizedScope(req, res);
  if (!scope || (await canSeeValue(req.user!.role, scope.organizationId))) return scope;
  res.status(403).json({ error: 'The value pilot is not switched on for this organization' });
  return null;
}

export async function getValueCaseHandler(req: Request, res: Response) {
  const scope = await valueScope(req, res);
  const code = scope && requireCode(req, res);
  if (!scope || !code) return;
  const opCoId = typeof req.query.opCoId === 'string' && req.query.opCoId ? req.query.opCoId : null;
  try {
    res.json(await getValueCase(scope, code, opCoId));
  } catch (err) {
    handleKnownErrors(err, res);
  }
}

export async function updateValueInputsHandler(req: Request, res: Response) {
  const scope = await valueScope(req, res);
  if (!scope) return;
  const parsed = inputsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'One of the numbers is negative or too large, or something has no name' });
    return;
  }
  try {
    res.json(await updateValueInputs(scope, parsed.data));
  } catch (err) {
    handleKnownErrors(err, res);
  }
}

export async function updateValueAssumptionsHandler(req: Request, res: Response) {
  const scope = await valueScope(req, res);
  if (!scope) return;
  const parsed = assumptionsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Percentages go from 0 to 100, with low, expected and high in this order' });
    return;
  }
  try {
    res.json(await updateValueAssumptions(scope, parsed.data, req.user!.email));
  } catch (err) {
    handleKnownErrors(err, res);
  }
}
