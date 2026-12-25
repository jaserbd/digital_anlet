import { Router } from 'express';
import { asyncHandler } from '../../lib/asyncHandler';
import { authenticate } from '../../middleware/auth';
import { getResponseGapHandler, setExpectationHandler } from '../targets/targets.controller';
import {
  createResponseHandler,
  deleteAnswerHandler,
  getCoreDomainSummaryHandler,
  getPreviousAnswersHandler,
  getResponseHandler,
  getResultHandler,
  resetResponseHandler,
  submitResponseHandler,
  upsertAnswerHandler,
  upsertCommentHandler,
  upsertKeiHandler,
} from './responses.controller';

export const responsesRouter = Router();

responsesRouter.use(authenticate);
responsesRouter.post('/', asyncHandler(createResponseHandler));
// Registered before /:id — otherwise the :id wildcard would swallow this literal path.
responsesRouter.get('/core-domain-summary', asyncHandler(getCoreDomainSummaryHandler));
responsesRouter.get('/previous-answers', asyncHandler(getPreviousAnswersHandler));
responsesRouter.get('/:id', asyncHandler(getResponseHandler));
responsesRouter.delete('/:id', asyncHandler(resetResponseHandler));
responsesRouter.put('/:id/answers', asyncHandler(upsertAnswerHandler));
responsesRouter.delete('/:id/answers/:questionId/:subScenarioId', asyncHandler(deleteAnswerHandler));
responsesRouter.put('/:id/comments', asyncHandler(upsertCommentHandler));
responsesRouter.put('/:id/kei', asyncHandler(upsertKeiHandler));
responsesRouter.post('/:id/submit', asyncHandler(submitResponseHandler));
responsesRouter.get('/:id/result', asyncHandler(getResultHandler));
responsesRouter.get('/:id/gap', asyncHandler(getResponseGapHandler));
responsesRouter.put('/:id/expectation', asyncHandler(setExpectationHandler));
