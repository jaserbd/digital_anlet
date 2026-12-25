import type { Request, Response } from 'express';
import { z } from 'zod';
import { authorizedScope, handleKnownErrors, requireCode } from '../targets/targets.controller';
import { getValueCase, updateValueAssumptions, updateValueInputs } from './value.service';

const amount = (max: number) => z.number().finite().min(0).max(max).nullable();
const inputsSchema = z.object({
  questionnaireCode: z.string().min(1),
  opCoId: z.string().min(1).nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  inputs: z.object({
    ticketsPerYear: amount(1e9),
    fieldHoursPerTicket: amount(1e4),
    costPerHour: amount(1e9),
    repairHours: amount(8760),
    outageMinutes: amount(525600),
    customers: amount(1e10),
    monthlyRevenue: amount(1e9),
  }),
});
const percent = z.number().min(0).max(100);
const rangeSchema = z
  .object({ low: percent, expected: percent, high: percent })
  .refine((r) => r.low <= r.expected && r.expected <= r.high);
const assumptionsSchema = z.object({
  questionnaireCode: z.string().min(1),
  assumptions: z.object({ repairTime: rangeSchema, fieldTime: rangeSchema }).nullable(),
  approved: z.boolean(),
});

export async function getValueCaseHandler(req: Request, res: Response) {
  const scope = authorizedScope(req, res);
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
  const scope = authorizedScope(req, res);
  if (!scope) return;
  const parsed = inputsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'One of the numbers is negative or too large' });
    return;
  }
  try {
    res.json(await updateValueInputs(scope, parsed.data));
  } catch (err) {
    handleKnownErrors(err, res);
  }
}

export async function updateValueAssumptionsHandler(req: Request, res: Response) {
  const scope = authorizedScope(req, res);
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
