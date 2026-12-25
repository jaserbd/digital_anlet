import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AnswerOption, KeiAnswerDto } from '@anlet/shared';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import LinearProgress from '@mui/material/LinearProgress';
import Accordion from '@mui/material/Accordion';
import AccordionSummary from '@mui/material/AccordionSummary';
import AccordionDetails from '@mui/material/AccordionDetails';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { questionnaireApi } from '../api/questionnaireApi';
import { responsesApi } from '../api/responsesApi';
import { responseGapQueryKey, targetsApi } from '../api/targetsApi';
import { ExpectationPicker } from '../components/PersonalGap';
import { ApiError } from '../api/client';
import { QuestionCard } from '../components/QuestionCard';
import { PreviousAnswer } from '../components/PreviousAnswer';
import { QuestionStepper } from '../components/QuestionStepper';
import { EMPTY_COMMENT, type CommentState } from '../components/QuestionCommentEditor';
import { ReviewStep, type UncoveredGap, type UncoveredKei } from '../components/ReviewStep';
import { KeiStep } from '../components/KeiStep';
import type { CommentEntry } from '../components/GroupedCommentsList';
import { PageShell } from '../components/PageShell';
import { ResetAnswersButton } from '../components/ResetAnswersButton';
import { useAuth } from '../context/AuthContext';
import { formatQuestionLabel } from '../lib/cognitiveActivity';
import { emptyKeiAnswer, isKeiCovered } from '../lib/kei';
import { KeiCard } from '../components/KeiCard';
import { PageLoading } from '../components/Loading';

function answerKey(questionId: string, subScenarioId: string) {
  return `${questionId}:${subScenarioId}`;
}

export function QuestionnairePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { code } = useParams<{ code: string }>();
  const questionnaireCode = code!;
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<Map<string, AnswerOption>>(new Map());
  const [comments, setComments] = useState<Map<string, CommentState>>(new Map());
  // Key Effectiveness Indicator state, keyed by indicatorId (NEW_HVS_PLAN.md Phase B).
  const [keis, setKeis] = useState<Map<string, KeiAnswerDto>>(new Map());
  const [hydrated, setHydrated] = useState(false);

  const questionnaireQuery = useQuery({
    queryKey: ['questionnaire', questionnaireCode],
    queryFn: () => questionnaireApi.get(questionnaireCode),
  });

  const responseQuery = useQuery({
    queryKey: ['response', questionnaireCode],
    queryFn: () => responsesApi.getOrCreate(questionnaireCode),
  });

  // Only a reminder beside the questions, so the page neither waits for it nor fails with it.
  const previousAnswersQuery = useQuery({
    queryKey: ['previous-answers', questionnaireCode],
    queryFn: () => responsesApi.getPreviousAnswers(questionnaireCode),
  });
  const previousAnswers = previousAnswersQuery.data;

  // Hydrate local answer/comment state from the server once, on first load (resume support).
  useEffect(() => {
    if (!hydrated && responseQuery.data) {
      setAnswers(
        new Map(
          responseQuery.data.answers.map((a) => [
            answerKey(a.questionId, a.subScenarioId),
            a.selectedOption,
          ]),
        ),
      );
      setComments(
        new Map(
          responseQuery.data.comments.map((c) => [
            c.questionId,
            { commentText: c.commentText, subScenarioIds: c.subScenarioIds, appliesToNone: c.appliesToNone },
          ]),
        ),
      );
      setKeis(new Map(responseQuery.data.keiAnswers.map((k) => [k.indicatorId, k])));
      setHydrated(true);
    }
  }, [hydrated, responseQuery.data]);

  // Once an Admin closes this questionnaire for the user's organization mid-edit (item 7 made
  // acceptance per-org, so this can now happen to an IN_PROGRESS response, not just a
  // SUBMITTED one), a save can 409 without the user otherwise noticing — surface it and
  // refetch the questionnaire so the closed-guard below takes over on the next render.
  const [mutationError, setMutationError] = useState<string | null>(null);
  function handleMutationError(err: unknown) {
    if (err instanceof ApiError && err.status === 409) {
      setMutationError('This assessment was just closed by an admin. Your last change was not saved.');
      void questionnaireQuery.refetch();
    } else {
      setMutationError('Failed to save. Please try again.');
    }
  }

  const answerMutation = useMutation({
    mutationFn: (vars: {
      questionId: string;
      subScenarioId: string;
      selectedOption: AnswerOption;
    }) => responsesApi.upsertAnswer(responseQuery.data!.id, vars),
    onError: handleMutationError,
  });

  const deleteAnswerMutation = useMutation({
    mutationFn: (vars: { questionId: string; subScenarioId: string }) =>
      responsesApi.deleteAnswer(responseQuery.data!.id, vars.questionId, vars.subScenarioId),
    onError: handleMutationError,
  });

  const commentMutation = useMutation({
    mutationFn: (vars: {
      questionId: string;
      commentText: string;
      subScenarioIds: string[];
      appliesToNone: boolean;
    }) => responsesApi.upsertComment(responseQuery.data!.id, vars),
    onError: handleMutationError,
  });

  const keiMutation = useMutation({
    mutationFn: (kei: KeiAnswerDto) => responsesApi.upsertKei(responseQuery.data!.id, kei),
    onError: handleMutationError,
  });

  const [submitError, setSubmitError] = useState<string | null>(null);
  // The person's own expected level (PRE_CONSULTANT_PLAN.md M1); the official target stays hidden here.
  const responseId = responseQuery.data?.id;
  const expectationQuery = useQuery({
    queryKey: responseGapQueryKey(responseId ?? ''),
    queryFn: () => targetsApi.getResponseGap(responseId!),
    enabled: !!responseId,
  });

  const submitMutation = useMutation({
    mutationFn: () => responsesApi.submit(responseQuery.data!.id),
    onSuccess: () => {
      // The gap cached while answering has no official target yet.
      queryClient.removeQueries({ queryKey: responseGapQueryKey(responseQuery.data!.id) });
      navigate(`/results/${responseQuery.data!.id}`);
    },
    onError: (err) => {
      setSubmitError(
        err instanceof ApiError && err.status === 422
          ? 'Some unanswered questions or effectiveness indicators are missing a covering comment. Please check the Review step.'
          : 'Failed to submit. Please try again.',
      );
    },
  });

  const totalRequired = useMemo(
    () =>
      questionnaireQuery.data
        ? questionnaireQuery.data.questions.length * questionnaireQuery.data.subScenarios.length
        : 0,
    [questionnaireQuery.data],
  );
  const answeredCount = answers.size;
  const totalUnanswered = totalRequired - answeredCount;

  const uncovered = useMemo<UncoveredGap[]>(() => {
    if (!questionnaireQuery.data) return [];
    const { questions, subScenarios } = questionnaireQuery.data;
    const result: UncoveredGap[] = [];
    for (const q of questions) {
      const comment = comments.get(q.id);
      for (const s of subScenarios) {
        if (answers.has(answerKey(q.id, s.id))) continue;
        const covered =
          !!comment && comment.commentText.trim().length > 0 && comment.subScenarioIds.includes(s.id);
        if (!covered) {
          result.push({
            questionId: q.id,
            questionLabel: formatQuestionLabel(q),
            subScenarioId: s.id,
            subScenarioLabel: s.name,
          });
        }
      }
    }
    return result;
  }, [questionnaireQuery.data, answers, comments]);

  const uncoveredKeis = useMemo<UncoveredKei[]>(
    () =>
      (questionnaireQuery.data?.effectivenessIndicators ?? [])
        .filter((k) => !isKeiCovered(keis.get(k.id)))
        .map((k) => ({ indicatorId: k.id, name: k.name })),
    [questionnaireQuery.data, keis],
  );

  const coverageByQuestionId = useMemo(() => {
    const map = new Map<string, { answeredCount: number; total: number }>();
    if (!questionnaireQuery.data) return map;
    const { questions, subScenarios } = questionnaireQuery.data;
    for (const q of questions) {
      let answeredCount = 0;
      for (const s of subScenarios) {
        if (answers.has(answerKey(q.id, s.id))) answeredCount++;
      }
      map.set(q.id, { answeredCount, total: subScenarios.length });
    }
    return map;
  }, [questionnaireQuery.data, answers]);

  const commentEntries = useMemo<CommentEntry[]>(() => {
    if (!questionnaireQuery.data) return [];
    return questionnaireQuery.data.questions
      .filter((q) => comments.has(q.id) && comments.get(q.id)!.commentText.trim().length > 0)
      .map((q) => {
        const c = comments.get(q.id)!;
        return {
          questionId: q.id,
          commentText: c.commentText,
          subScenarioIds: c.subScenarioIds,
          appliesToNone: c.appliesToNone,
        };
      });
  }, [questionnaireQuery.data, comments]);

  // Errors first: a refused response never hydrates, so waiting for that would load forever.
  const loadError = questionnaireQuery.error ?? responseQuery.error;
  if (loadError) {
    return (
      <PageShell title={questionnaireQuery.data?.name ?? 'Assessment'} maxWidth={800}>
        <Alert
          severity="info"
          action={
            <Button color="inherit" size="small" onClick={() => navigate('/domains')}>
              All assessments
            </Button>
          }
        >
          {loadError instanceof ApiError && loadError.status < 500
            ? `${loadError.message}.`
            : 'Something went wrong loading the questionnaire.'}
        </Alert>
      </PageShell>
    );
  }
  if (!questionnaireQuery.data || !responseQuery.data || !hydrated) {
    return <PageLoading />;
  }

  const questionnaire = questionnaireQuery.data;

  // Once the questionnaire closes for this user's organization (Admin toggle, now
  // per-organization — THIRD_REVIEW.md item 7), a SUBMITTED response is locked exactly like
  // before — redirect straight to results. An IN_PROGRESS response has no results to show,
  // so it gets a plain closed notice instead. While still open, a SUBMITTED user is let back
  // in to keep editing and re-submit (SECOND_REVIEW.md item 1).
  if (!questionnaire.acceptingResponses) {
    if (responseQuery.data.status === 'SUBMITTED') {
      navigate(`/results/${responseQuery.data.id}`, { replace: true });
      return null;
    }
    return (
      <PageShell title={questionnaire.name} maxWidth={800}>
        {questionnaire.currentVersion ? (
          <Alert
            severity="info"
            sx={{ mb: 2 }}
            action={
              <Button color="inherit" size="small" onClick={() => navigate(`/questionnaire/${questionnaire.currentVersion!.code}`)}>
                Start {questionnaire.currentVersion.versionLabel}
              </Button>
            }
          >
            {questionnaire.currentVersion.isNewer && 'TM Forum has updated this questionnaire. '}
            Your project now uses {questionnaire.currentVersion.versionLabel}. You hadn&apos;t submitted this version, so it
            has no result.
            {questionnaire.currentVersion.isNewer && ' The answers you gave are shown beside the new questions.'}
          </Alert>
        ) : (
          <Alert severity="warning" sx={{ mb: 2 }}>
            This assessment is currently closed for your organization and no longer accepting
            responses.
          </Alert>
        )}
        <Button variant="outlined" onClick={() => navigate('/domains')}>
          ← All assessments
        </Button>
      </PageShell>
    );
  }
  const isEditingSubmitted = responseQuery.data.status === 'SUBMITTED';
  // Steps: one per question, then the KEI step (only when the questionnaire has KEIs), then Review.
  const indicators = questionnaire.effectivenessIndicators;
  const keiStepIndex = indicators.length > 0 ? questionnaire.questions.length : null;
  const reviewStepIndex = questionnaire.questions.length + (keiStepIndex != null ? 1 : 0);
  const isKeiStep = stepIndex === keiStepIndex;
  const isReviewStep = stepIndex === reviewStepIndex;
  const keiAnsweredCount = indicators.filter((k) => keis.get(k.id)?.selectedOption).length;
  const currentQuestion = questionnaire.questions[stepIndex];

  function handleSelect(questionId: string, subScenarioId: string, option: AnswerOption | null) {
    setAnswers((prev) => {
      const next = new Map(prev);
      if (option) {
        next.set(answerKey(questionId, subScenarioId), option);
      } else {
        next.delete(answerKey(questionId, subScenarioId));
      }
      return next;
    });
    if (option) {
      answerMutation.mutate({ questionId, subScenarioId, selectedOption: option });
    } else {
      deleteAnswerMutation.mutate({ questionId, subScenarioId });
    }
  }

  function handleCommentChange(questionId: string, comment: CommentState) {
    setComments((prev) => new Map(prev).set(questionId, comment));
    if (comment.commentText.trim().length > 0) {
      commentMutation.mutate({
        questionId,
        commentText: comment.commentText,
        subScenarioIds: comment.subScenarioIds,
        appliesToNone: comment.appliesToNone,
      });
    }
  }

  function answersForQuestion(questionId: string): Map<string, AnswerOption> {
    const map = new Map<string, AnswerOption>();
    for (const s of questionnaire.subScenarios) {
      const v = answers.get(answerKey(questionId, s.id));
      if (v) map.set(s.id, v);
    }
    return map;
  }

  // The answering card for one question — the step view and the Review step's inline editing
  // share it, so both use the same state and saves.
  function renderQuestionCard(questionId: string) {
    const index = questionnaire.questions.findIndex((q) => q.id === questionId);
    const question = questionnaire.questions[index];
    if (!question) return null;
    const previous = previousAnswers?.questions.find((p) => p.questionId === question.id);
    return (
      <QuestionCard
        key={question.id}
        question={question}
        ordinal={index + 1}
        subScenarios={questionnaire.subScenarios}
        answers={answersForQuestion(question.id)}
        comment={comments.get(question.id) ?? EMPTY_COMMENT}
        onSelect={(subScenarioId, option) => handleSelect(question.id, subScenarioId, option)}
        onCommentChange={(comment) => handleCommentChange(question.id, comment)}
        previousAnswer={
          previous && (
            <PreviousAnswer
              previous={previous}
              versionLabel={previousAnswers!.versionLabel}
              subScenarios={questionnaire.subScenarios}
            />
          )
        }
      />
    );
  }

  function renderKeiCard(indicatorId: string) {
    const index = indicators.findIndex((k) => k.id === indicatorId);
    const indicator = indicators[index];
    if (!indicator) return null;
    return (
      <KeiCard
        key={indicator.id}
        indicator={indicator}
        ordinal={index + 1}
        answer={keis.get(indicator.id) ?? emptyKeiAnswer(indicator.id)}
        onChange={handleKeiChange}
      />
    );
  }

  function handleKeiChange(kei: KeiAnswerDto) {
    setKeis((prev) => new Map(prev).set(kei.indicatorId, kei));
    keiMutation.mutate(kei);
  }

  function isQuestionComplete(questionId: string) {
    return !uncovered.some((g) => g.questionId === questionId);
  }

  function jumpToQuestion(questionId: string) {
    const idx = questionnaire.questions.findIndex((q) => q.id === questionId);
    if (idx >= 0) setStepIndex(idx);
  }

  return (
    <PageShell title={questionnaire.name} maxWidth={800}>
      <Button onClick={() => navigate('/domains')} sx={{ mb: 2 }}>
        ← All assessments
      </Button>
      {user?.role === 'PROJECT_ADMIN' ? (
        // PROJECTS_PLAN.md: a Project Admin's answers are test answers, excluded from every result.
        <Alert severity="info" sx={{ mb: 2 }}>
          You are answering as Project Admin: these are test answers — they are not counted in any
          results of your organization — and you can reset them at any time.
        </Alert>
      ) : (
        /* ANONYMOUS_EXECUTIVE_PLAN.md: tells participants what their management can see. */
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Your organization&apos;s executives see your answers and comments without your name or email — only
          your NatCo, country and working domain.
        </Typography>
      )}
      <Stack direction="row" sx={{ mb: 2, '&:empty': { display: 'none' } }}>
        <ResetAnswersButton
          responseId={responseQuery.data.id}
          questionnaireCode={questionnaireCode}
          onReset={() => {
            setAnswers(new Map());
            setComments(new Map());
            setKeis(new Map());
            setStepIndex(0);
            setHydrated(false);
          }}
        />
      </Stack>
      {previousAnswers && !isEditingSubmitted && (
        <Alert severity="info" sx={{ mb: 2 }}>
          TM Forum has updated this questionnaire. It starts empty because questions and scoring changed; your earlier
          answers ({previousAnswers.versionLabel}) are shown inside each question.
        </Alert>
      )}
      {isEditingSubmitted && (
        <Alert severity="info" sx={{ mb: 2 }}>
          You already submitted this response. You can keep editing and re-submit until an
          admin closes this assessment.
        </Alert>
      )}
      {questionnaire.guidelineText && (
        <Accordion sx={{ mb: 2 }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography sx={{ fontWeight: 700 }}>Guideline</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
              {questionnaire.guidelineText}
            </Typography>
          </AccordionDetails>
        </Accordion>
      )}
      {stepIndex === 0 && expectationQuery.data && (
        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <ExpectationPicker responseId={responseQuery.data.id} value={expectationQuery.data.expectedLevel} />
        </Paper>
      )}
      {/* Done = answered or covered by a comment, i.e. what still blocks Submit is the rest. */}
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 0.75 }}>
        <LinearProgress
          variant="determinate"
          value={totalRequired > 0 ? ((totalRequired - uncovered.length) / totalRequired) * 100 : 0}
          sx={{ flexGrow: 1 }}
          aria-label="Questionnaire progress"
        />
        <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 40, textAlign: 'right' }}>
          {totalRequired > 0 ? Math.round(((totalRequired - uncovered.length) / totalRequired) * 100) : 0}%
        </Typography>
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {answeredCount} / {totalRequired} answered
        {totalUnanswered - uncovered.length > 0 &&
          ` · ${totalUnanswered - uncovered.length} skipped (covered by a comment)`}
        {uncovered.length > 0 && ` · ${uncovered.length} unanswered, needs a covering comment`}
        {indicators.length > 0 && ` · ${keiAnsweredCount} / ${indicators.length} effectiveness indicators answered`}
      </Typography>
      <QuestionStepper
        questions={questionnaire.questions}
        currentIndex={stepIndex}
        isComplete={isQuestionComplete}
        onSelect={setStepIndex}
        coverageByQuestionId={coverageByQuestionId}
        keiStep={
          keiStepIndex != null
            ? {
                index: keiStepIndex,
                answeredCount: keiAnsweredCount,
                total: indicators.length,
                complete: uncoveredKeis.length === 0,
              }
            : undefined
        }
      />

      {isKeiStep && (
        <KeiStep indicators={indicators} note={questionnaire.keiNote} answers={keis} onChange={handleKeiChange} />
      )}

      {!isReviewStep && currentQuestion && renderQuestionCard(currentQuestion.id)}

      {isReviewStep && (
        <ReviewStep
          uncovered={uncovered}
          skippedCoveredCount={totalUnanswered - uncovered.length}
          questions={questionnaire.questions}
          subScenarios={questionnaire.subScenarios}
          comments={commentEntries}
          onJumpTo={jumpToQuestion}
          uncoveredKeis={uncoveredKeis}
          keiComments={indicators.flatMap((k) => {
            const comment = keis.get(k.id)?.comment?.trim();
            return comment ? [{ indicatorId: k.id, name: k.name, comment }] : [];
          })}
          onJumpToKeis={() => keiStepIndex != null && setStepIndex(keiStepIndex)}
          renderQuestion={renderQuestionCard}
          renderKei={renderKeiCard}
          indicatorNames={new Map(indicators.map((k) => [k.id, k.name]))}
        />
      )}

      <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 2 }}>
        <Button variant="outlined" disabled={stepIndex === 0} onClick={() => setStepIndex((i) => i - 1)}>
          Previous
        </Button>
        {!isReviewStep ? (
          <Button variant="contained" onClick={() => setStepIndex((i) => i + 1)}>
            Next
          </Button>
        ) : (
          <Button
            variant="contained"
            disabled={uncovered.length > 0 || uncoveredKeis.length > 0 || submitMutation.isPending}
            onClick={() => {
              setSubmitError(null);
              submitMutation.mutate();
            }}
          >
            {submitMutation.isPending
              ? isEditingSubmitted
                ? 'Updating…'
                : 'Submitting…'
              : isEditingSubmitted
                ? 'Update submission'
                : 'Submit'}
          </Button>
        )}
      </Stack>
      {submitError && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {submitError}
        </Alert>
      )}
      {mutationError && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {mutationError}
        </Alert>
      )}
    </PageShell>
  );
}
