import { MAX_COMMENT_LENGTH } from '../../lib/limits';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { requireParam } from '../../lib/params';
import { QuestionnaireNotFoundError } from '../questionnaire/questionnaire.service';
import {
  AcceptanceClosedError,
  ForbiddenError,
  InvalidKeiError,
  NoMembershipError,
  QuestionnaireNotInProjectError,
  ResetNotAllowedError,
  ResponseNotFoundError,
  ResultNotAvailableError,
  UncoveredSkipError,
  deleteAnswer,
  getCoreDomainSummary,
  getOrCreateResponse,
  getPreviousAnswers,
  getResponse,
  getResult,
  resetResponse,
  submitResponse,
  upsertAnswer,
  upsertComment,
  upsertKei,
} from './responses.service';

const createResponseSchema = z.object({
  questionnaireCode: z.string().min(1),
});

const upsertAnswerSchema = z.object({
  questionId: z.string().min(1),
  subScenarioId: z.string().min(1),
  selectedOption: z.enum(['A', 'B', 'C', 'D']),
});

const upsertCommentSchema = z.object({
  questionId: z.string().min(1),
  commentText: z.string().min(1).max(MAX_COMMENT_LENGTH),
  subScenarioIds: z.array(z.string().min(1)),
  appliesToNone: z.boolean(),
});

const upsertKeiSchema = z.object({
  indicatorId: z.string().min(1),
  selectedOption: z.enum(['A', 'B', 'C', 'D']).nullable(),
  indicatorValue: z.string().max(200).nullable(),
  comment: z.string().max(MAX_COMMENT_LENGTH).nullable(),
});

function handleKnownErrors(err: unknown, res: Response): boolean {
  if (err instanceof ResponseNotFoundError || err instanceof QuestionnaireNotFoundError) {
    res.status(404).json({ error: 'Not found' });
    return true;
  }
  if (err instanceof ForbiddenError) {
    res.status(403).json({ error: 'Forbidden' });
    return true;
  }
  if (err instanceof AcceptanceClosedError) {
    res.status(409).json({ error: 'This questionnaire is no longer accepting responses' });
    return true;
  }
  if (err instanceof UncoveredSkipError) {
    res.status(422).json({
      error: 'Some unanswered questions are missing a covering comment',
      missing: err.missing,
      missingKeis: err.missingKeis,
    });
    return true;
  }
  if (err instanceof NoMembershipError) {
    res.status(403).json({ error: 'Switch to an organization to answer questionnaires' });
    return true;
  }
  if (err instanceof InvalidKeiError) {
    res.status(400).json({ error: 'Invalid effectiveness indicator or option' });
    return true;
  }
  if (err instanceof QuestionnaireNotInProjectError) {
    res.status(403).json({ error: 'This assessment is not part of your project' });
    return true;
  }
  if (err instanceof ResetNotAllowedError) {
    res.status(403).json({ error: 'Only Application Admins and Project Admins can reset their answers' });
    return true;
  }
  if (err instanceof ResultNotAvailableError) {
    res.status(404).json({ error: 'Result not available' });
    return true;
  }
  return false;
}

export async function createResponseHandler(req: Request, res: Response) {
  const parsed = createResponseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request body' });
    return;
  }

  try {
    const response = await getOrCreateResponse(req.user!, parsed.data.questionnaireCode);
    res.status(200).json(response);
  } catch (err) {
    if (!handleKnownErrors(err, res)) throw err;
  }
}

export async function getResponseHandler(req: Request, res: Response) {
  try {
    const response = await getResponse(requireParam(req, 'id'), req.user!.sub);
    res.json(response);
  } catch (err) {
    if (!handleKnownErrors(err, res)) throw err;
  }
}

export async function resetResponseHandler(req: Request, res: Response) {
  try {
    await resetResponse(requireParam(req, 'id'), req.user!);
    res.status(204).end();
  } catch (err) {
    if (!handleKnownErrors(err, res)) throw err;
  }
}

export async function upsertAnswerHandler(req: Request, res: Response) {
  const parsed = upsertAnswerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request body' });
    return;
  }

  try {
    await upsertAnswer(requireParam(req, 'id'), req.user!.sub, parsed.data);
    res.status(204).end();
  } catch (err) {
    if (!handleKnownErrors(err, res)) throw err;
  }
}

export async function deleteAnswerHandler(req: Request, res: Response) {
  try {
    await deleteAnswer(requireParam(req, 'id'), req.user!.sub, {
      questionId: requireParam(req, 'questionId'),
      subScenarioId: requireParam(req, 'subScenarioId'),
    });
    res.status(204).end();
  } catch (err) {
    if (!handleKnownErrors(err, res)) throw err;
  }
}

export async function upsertCommentHandler(req: Request, res: Response) {
  const parsed = upsertCommentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request body' });
    return;
  }

  try {
    await upsertComment(requireParam(req, 'id'), req.user!.sub, parsed.data);
    res.status(204).end();
  } catch (err) {
    if (!handleKnownErrors(err, res)) throw err;
  }
}

export async function upsertKeiHandler(req: Request, res: Response) {
  const parsed = upsertKeiSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request body' });
    return;
  }

  try {
    await upsertKei(requireParam(req, 'id'), req.user!.sub, parsed.data);
    res.status(204).end();
  } catch (err) {
    if (!handleKnownErrors(err, res)) throw err;
  }
}

export async function submitResponseHandler(req: Request, res: Response) {
  try {
    const result = await submitResponse(requireParam(req, 'id'), req.user!.sub);
    res.json(result);
  } catch (err) {
    if (!handleKnownErrors(err, res)) throw err;
  }
}

export async function getResultHandler(req: Request, res: Response) {
  try {
    const result = await getResult(requireParam(req, 'id'), req.user!.sub);
    res.json(result);
  } catch (err) {
    if (!handleKnownErrors(err, res)) throw err;
  }
}

export async function getCoreDomainSummaryHandler(req: Request, res: Response) {
  const summary = await getCoreDomainSummary(req.user!.membershipId);
  res.json(summary);
}

export async function getPreviousAnswersHandler(req: Request, res: Response) {
  const code = req.query.questionnaireCode;
  if (typeof code !== 'string') {
    res.status(400).json({ error: 'questionnaireCode query param is required' });
    return;
  }
  try {
    res.json(await getPreviousAnswers(req.user!.membershipId, code));
  } catch (err) {
    if (handleKnownErrors(err, res)) return;
    throw err;
  }
}
