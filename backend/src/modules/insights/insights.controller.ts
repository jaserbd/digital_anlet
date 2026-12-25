import type { Request, Response } from 'express';
import { requireParam } from '../../lib/params';
import { canViewOrganization, optionalProjectId } from '../../lib/projectAccess';
import { findHvsGroupByCode, type HvsGroupDefinition } from '../questionnaire/hvsGroups';
import {
  getAnswerDrilldown,
  getBenchmarkingSummary,
  getCognitiveActivitySummary,
  getCombinedBenchmarkingSummary,
  getCrossOrgCommentCollection,
  getOpCoBenchmarkingSummary,
  getOrganizationQuestionnaireSummary,
  QuestionnaireNotFoundError,
  type InsightsScope,
} from './insights.service';

// The (organization, project) a dashboard request looks at (PROJECTS_V2_PLAN.md): Executives and
// Project Admins always see their active membership's project; Application Admins choose it with
// the `projectId` query param (absent = the organization's memberships outside projects).
export function insightsScope(req: Request, organizationId: string): InsightsScope {
  const projectId = req.user!.role === 'ADMIN' ? optionalProjectId(req.query.projectId) : req.user!.projectId;
  return { organizationId, projectId };
}

function requireHvsGroup(req: Request, res: Response): HvsGroupDefinition | null {
  const groupCode = req.query.groupCode;
  if (typeof groupCode !== 'string') {
    res.status(400).json({ error: 'groupCode query param is required' });
    return null;
  }
  const group = findHvsGroupByCode(groupCode);
  if (!group) {
    res.status(404).json({ error: 'HVS group not found' });
    return null;
  }
  return group;
}

export async function getOrganizationQuestionnaireSummaryHandler(req: Request, res: Response) {
  const orgId = requireParam(req, 'orgId');
  const questionnaireCode = req.query.questionnaireCode;
  if (typeof questionnaireCode !== 'string') {
    res.status(400).json({ error: 'questionnaireCode query param is required' });
    return;
  }

  // Executive / Project Admin: own organization only. Admin: any organization.
  if (!canViewOrganization(req.user!, orgId)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  try {
    const summary = await getOrganizationQuestionnaireSummary(insightsScope(req, orgId), questionnaireCode, {
      anonymize: req.user!.role === 'EXECUTIVE',
    });
    res.json(summary);
  } catch (err) {
    if (err instanceof QuestionnaireNotFoundError) {
      res.status(404).json({ error: 'Questionnaire not found' });
      return;
    }
    throw err;
  }
}

export async function getBenchmarkingSummaryHandler(req: Request, res: Response) {
  const questionnaireCode = req.query.questionnaireCode;
  if (typeof questionnaireCode !== 'string') {
    res.status(400).json({ error: 'questionnaireCode query param is required' });
    return;
  }

  try {
    const summary = await getBenchmarkingSummary(questionnaireCode);
    res.json(summary);
  } catch (err) {
    if (err instanceof QuestionnaireNotFoundError) {
      res.status(404).json({ error: 'Questionnaire not found' });
      return;
    }
    throw err;
  }
}

export async function getOpCoBenchmarkingSummaryHandler(req: Request, res: Response) {
  const orgId = requireParam(req, 'orgId');
  const questionnaireCode = req.query.questionnaireCode;
  if (typeof questionnaireCode !== 'string') {
    res.status(400).json({ error: 'questionnaireCode query param is required' });
    return;
  }

  // Executive / Project Admin: own organization only. Admin: any organization.
  if (!canViewOrganization(req.user!, orgId)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  try {
    const summary = await getOpCoBenchmarkingSummary(insightsScope(req, orgId), questionnaireCode);
    res.json(summary);
  } catch (err) {
    if (err instanceof QuestionnaireNotFoundError) {
      res.status(404).json({ error: 'Questionnaire not found' });
      return;
    }
    throw err;
  }
}

export async function getAnswerDrilldownHandler(req: Request, res: Response) {
  const orgId = requireParam(req, 'orgId');
  const questionnaireCode = req.query.questionnaireCode;
  if (typeof questionnaireCode !== 'string') {
    res.status(400).json({ error: 'questionnaireCode query param is required' });
    return;
  }

  // Executive / Project Admin: own organization only. Admin: any organization.
  if (!canViewOrganization(req.user!, orgId)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  try {
    // Executives see participants as pseudonyms (ANONYMOUS_EXECUTIVE_PLAN.md); Admins see identities.
    const drilldown = await getAnswerDrilldown(insightsScope(req, orgId), questionnaireCode, { anonymize: req.user!.role === 'EXECUTIVE' });
    res.json(drilldown);
  } catch (err) {
    if (err instanceof QuestionnaireNotFoundError) {
      res.status(404).json({ error: 'Questionnaire not found' });
      return;
    }
    throw err;
  }
}

export async function getCognitiveActivitySummaryHandler(req: Request, res: Response) {
  const orgId = requireParam(req, 'orgId');
  const questionnaireCode = req.query.questionnaireCode;
  if (typeof questionnaireCode !== 'string') {
    res.status(400).json({ error: 'questionnaireCode query param is required' });
    return;
  }
  const opCoId = typeof req.query.opCoId === 'string' ? req.query.opCoId : undefined;
  const country = typeof req.query.country === 'string' ? req.query.country : undefined;

  // Executive / Project Admin: own organization only. Admin: any organization.
  if (!canViewOrganization(req.user!, orgId)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  try {
    const summary = await getCognitiveActivitySummary(insightsScope(req, orgId), questionnaireCode, { opCoId, country });
    res.json(summary);
  } catch (err) {
    if (err instanceof QuestionnaireNotFoundError) {
      res.status(404).json({ error: 'Questionnaire not found' });
      return;
    }
    throw err;
  }
}

export async function getCrossOrgCommentCollectionHandler(req: Request, res: Response) {
  const questionnaireCode = req.query.questionnaireCode;
  if (typeof questionnaireCode !== 'string') {
    res.status(400).json({ error: 'questionnaireCode query param is required' });
    return;
  }

  try {
    const collection = await getCrossOrgCommentCollection(questionnaireCode);
    res.json(collection);
  } catch (err) {
    if (err instanceof QuestionnaireNotFoundError) {
      res.status(404).json({ error: 'Questionnaire not found' });
      return;
    }
    throw err;
  }
}

export async function getCombinedBenchmarkingSummaryHandler(req: Request, res: Response) {
  const group = requireHvsGroup(req, res);
  if (!group) return;

  try {
    const summary = await getCombinedBenchmarkingSummary(group);
    res.json(summary);
  } catch (err) {
    if (err instanceof QuestionnaireNotFoundError) {
      res.status(404).json({ error: 'Questionnaire not found' });
      return;
    }
    throw err;
  }
}

export async function getCombinedOpCoBenchmarkingSummaryHandler(req: Request, res: Response) {
  const orgId = requireParam(req, 'orgId');
  const group = requireHvsGroup(req, res);
  if (!group) return;

  // Executive / Project Admin: own organization only. Admin: any organization.
  if (!canViewOrganization(req.user!, orgId)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  try {
    const summary = await getCombinedBenchmarkingSummary(group, insightsScope(req, orgId));
    res.json(summary);
  } catch (err) {
    if (err instanceof QuestionnaireNotFoundError) {
      res.status(404).json({ error: 'Questionnaire not found' });
      return;
    }
    throw err;
  }
}
