import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { QuestionnaireDto, ResponseGapDto } from '@anlet/shared';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { responseGapQueryKey, targetsApi } from '../api/targetsApi';
import { gapTiles } from '../lib/gap';
import { GapCapabilities, LevelTiles } from './GapView';
import { LevelPicker } from './LevelPicker';
import { useAuth } from '../context/AuthContext';
import { LevelValues } from './LevelValues';
import { hasValueContent } from '../lib/value';
import { SectionCard } from './SectionCard';

/** "Which level do you expect?" — the person's own view, kept apart from the official target. */
export function ExpectationPicker({ responseId, value }: { responseId: string; value: number | null }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (level: number | null) => targetsApi.setExpectation(responseId, level),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: responseGapQueryKey(responseId) }),
  });
  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
        <Typography sx={{ fontWeight: 600 }}>
          Which level do you expect to reach?{' '}
          <Typography component="span" color="text.secondary">
            (optional)
          </Typography>
        </Typography>
        <Box sx={{ width: { xs: '100%', sm: 240 } }}>
          <LevelPicker
            label="Expected level"
            value={mutation.isPending ? mutation.variables : value}
            onChange={(level) => mutation.mutate(level)}
            disabled={mutation.isPending}
          />
        </Box>
      </Box>
      {mutation.isError && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          Your choice couldn&apos;t be saved. Please try again.
        </Alert>
      )}
    </Box>
  );
}

/** The Gap tab of a personal result. */
export function PersonalGap({
  responseId,
  questionnaire,
  data,
}: {
  responseId: string;
  questionnaire: QuestionnaireDto;
  data: ResponseGapDto;
}) {
  const { user } = useAuth();
  const { gap, officialTarget, expectedLevel } = data;
  return (
    <>
      {gap && (
        <SectionCard collapsible={false}>
          <LevelTiles tiles={gapTiles(gap.todayScore, gap.targetLevel, officialTarget?.year)} />
          <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', mt: 1.5 }}>
            {officialTarget
              ? `Your organization's target${expectedLevel ? `. You expected level ${expectedLevel}.` : '.'}`
              : 'Measured against your own expectation. Your organization has not set a target yet.'}
          </Typography>
        </SectionCard>
      )}
      {!officialTarget && (questionnaire.acceptingResponses || !gap) && (
        <SectionCard collapsible={false}>
          {questionnaire.acceptingResponses ? (
            <ExpectationPicker responseId={responseId} value={expectedLevel} />
          ) : (
            <Typography sx={{ textAlign: 'center' }}>Your organization has not set a target yet.</Typography>
          )}
        </SectionCard>
      )}
      {gap && <GapCapabilities gap={gap} questionnaire={questionnaire} />}
      {gap && user?.canSeeValue && hasValueContent(questionnaire.code) && <LevelValues today={gap.todayScore} target={gap.targetLevel} />}
    </>
  );
}
