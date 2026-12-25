import { useNavigate, useParams } from 'react-router-dom';
import { Link as RouterLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import { questionnaireApi } from '../api/questionnaireApi';
import { responsesApi } from '../api/responsesApi';
import { CoreDomainSummary } from '../components/CoreDomainSummary';
import { PageShell } from '../components/PageShell';
import { QuestionnaireResultDetail } from '../components/QuestionnaireResultDetail';
import { ResetAnswersButton } from '../components/ResetAnswersButton';
import { PageLoading } from '../components/Loading';

export function ResultsPage() {
  const { responseId } = useParams<{ responseId: string }>();
  const navigate = useNavigate();

  const responseQuery = useQuery({
    queryKey: ['response-by-id', responseId],
    queryFn: () => responsesApi.get(responseId!),
    enabled: !!responseId,
  });

  const resultQuery = useQuery({
    queryKey: ['result', responseId],
    queryFn: () => responsesApi.getResult(responseId!),
    enabled: !!responseId,
  });

  const questionnaireQuery = useQuery({
    queryKey: ['questionnaire', responseQuery.data?.questionnaireCode],
    queryFn: () => questionnaireApi.get(responseQuery.data!.questionnaireCode),
    enabled: !!responseQuery.data,
  });

  if (responseQuery.isLoading || resultQuery.isLoading || questionnaireQuery.isLoading) {
    return <PageLoading />;
  }
  if (
    !responseQuery.data ||
    !resultQuery.data ||
    !questionnaireQuery.data ||
    responseQuery.isError ||
    resultQuery.isError ||
    questionnaireQuery.isError
  ) {
    return <Typography color="text.secondary">Results aren&apos;t available for this response.</Typography>;
  }

  const { data: response } = responseQuery;
  const { data: result } = resultQuery;
  const { data: questionnaire } = questionnaireQuery;

  return (
    <PageShell title={`${questionnaire.name} — Results`} maxWidth={1400}>
      {questionnaire.currentVersion && (
        <Alert severity="info" sx={{ mb: 3 }}>
          This result is from {questionnaire.currentVersion.isNewer ? 'the previous' : 'another'} version of the questionnaire
          {questionnaire.versionLabel && ` (${questionnaire.versionLabel})`} and can no longer be changed.{' '}
          <Link component={RouterLink} to={`/questionnaire/${questionnaire.currentVersion.code}`}>
            Go to the current version ({questionnaire.currentVersion.versionLabel})
          </Link>
        </Alert>
      )}

      {questionnaire.acceptingResponses && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <Link component={RouterLink} to={`/questionnaire/${questionnaire.code}`}>
            Review / edit your answers
          </Link>{' '}
          — this assessment is still open; re-submitting recomputes your score.{' '}
          <ResetAnswersButton
            responseId={response.id}
            questionnaireCode={questionnaire.code}
            onReset={() => navigate(`/questionnaire/${questionnaire.code}`)}
          />
        </Alert>
      )}

      <QuestionnaireResultDetail questionnaire={questionnaire} response={response} result={result} />

      {questionnaire.networkType === 'Core' && <CoreDomainSummary questionnaireCode={questionnaire.code} />}
    </PageShell>
  );
}
