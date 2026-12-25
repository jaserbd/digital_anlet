import type { Request, Response } from 'express';
import { z } from 'zod';
import { requireParam } from '../../lib/params';
import { canViewOrganization } from '../../lib/projectAccess';
import { insightsScope } from '../insights/insights.controller';
import { QuestionnaireNotFoundError, type InsightsScope } from '../insights/insights.service';
import { AcceptanceClosedError, ForbiddenError, ResponseNotFoundError } from '../responses/responses.service';
import {
  getOrganizationGap,
  getResponseGap,
  getTargets,
  InvalidTargetScopeError,
  setExpectation,
  updateTargets,
} from './targets.service';

const levelSchema = z.number().int().min(1).max(4);
const targetSchema = z.object({ level: levelSchema, year: z.number().int().min(2020).max(2100).nullable() }).nullable();
const updateTargetsSchema = z.object({
  questionnaireCode: z.string().min(1),
  target: targetSchema,
  natCos: z.array(z.object({ opCoId: z.string().min(1), target: targetSchema })).max(500),
});
const expectationSchema = z.object({ level: levelSchema.nullable() });

export function handleKnownErrors(err: unknown, res: Response): void {
  if (err instanceof QuestionnaireNotFoundError || err instanceof ResponseNotFoundError) {
    res.status(404).json({ error: 'Not found' });
  } else if (err instanceof ForbiddenError) {
    res.status(403).json({ error: 'Forbidden' });
  } else if (err instanceof AcceptanceClosedError) {
    res.status(409).json({ error: 'This questionnaire is no longer accepting responses' });
  } else if (err instanceof InvalidTargetScopeError) {
    res.status(400).json({ error: 'This NatCo or project does not belong to the organization' });
  } else {
    throw err;
  }
}

/** Executives and Project Admins: their active organization and project. Application Admins: any. */
export function authorizedScope(req: Request, res: Response): InsightsScope | null {
  const orgId = requireParam(req, 'orgId');
  if (!canViewOrganization(req.user!, orgId)) {
    res.status(403).json({ error: 'Forbidden' });
    return null;
  }
  return insightsScope(req, orgId);
}

export function requireCode(req: Request, res: Response): string | null {
  const code = req.query.questionnaireCode;
  if (typeof code === 'string' && code) return code;
  res.status(400).json({ error: 'questionnaireCode query param is required' });
  return null;
}

export async function getTargetsHandler(req: Request, res: Response) {
  const scope = authorizedScope(req, res);
  const code = scope && requireCode(req, res);
  if (!scope || !code) return;
  try {
    res.json(await getTargets(scope, code));
  } catch (err) {
    handleKnownErrors(err, res);
  }
}

export async function updateTargetsHandler(req: Request, res: Response) {
  const scope = authorizedScope(req, res);
  if (!scope) return;
  const parsed = updateTargetsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Choose a level from 1 to 4 and a valid year' });
    return;
  }
  try {
    res.json(await updateTargets(scope, parsed.data));
  } catch (err) {
    handleKnownErrors(err, res);
  }
}

export async function getOrganizationGapHandler(req: Request, res: Response) {
  const scope = authorizedScope(req, res);
  const code = scope && requireCode(req, res);
  if (!scope || !code) return;
  const opCoId = typeof req.query.opCoId === 'string' && req.query.opCoId ? req.query.opCoId : null;
  try {
    res.json(await getOrganizationGap(scope, code, opCoId));
  } catch (err) {
    handleKnownErrors(err, res);
  }
}

export async function getResponseGapHandler(req: Request, res: Response) {
  try {
    res.json(await getResponseGap(requireParam(req, 'id'), req.user!.sub));
  } catch (err) {
    handleKnownErrors(err, res);
  }
}

export async function setExpectationHandler(req: Request, res: Response) {
  const parsed = expectationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Choose a level from 1 to 4' });
    return;
  }
  try {
    await setExpectation(requireParam(req, 'id'), req.user!.sub, parsed.data.level);
    res.status(204).end();
  } catch (err) {
    handleKnownErrors(err, res);
  }
}
