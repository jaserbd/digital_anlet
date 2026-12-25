import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { QuestionnaireSummaryDto } from '@anlet/shared';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { ChoiceCard } from './ChoiceCard';

// One assessment on the picker: its current version and, underneath, the person's own answers to
// other versions (QUESTIONNAIRE_VERSIONS_PLAN.md) — an updated questionnaire never makes an
// earlier result disappear.
export function AssessmentCard({
  current,
  others,
  label,
  icon,
}: {
  current: QuestionnaireSummaryDto;
  // Other versions this person has a response to, newest first.
  others: QuestionnaireSummaryDto[];
  label: string;
  icon: ReactNode;
}) {
  const navigate = useNavigate();
  const isUpdate = others.some((q) => q.version < current.version);
  const isNew = isUpdate && !current.myResponse;

  return (
    <Box sx={{ width: { xs: '100%', sm: others.length > 0 ? 420 : 'auto' } }}>
      <ChoiceCard
        label={
          isNew ? (
            <Stack component="span" direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <span>{label}</span>
              <Chip component="span" size="small" color="primary" label="NEW" />
            </Stack>
          ) : (
            label
          )
        }
        description={isUpdate ? `${current.versionLabel} — TM Forum has updated this questionnaire.` : undefined}
        icon={icon}
        onClick={() => navigate(`/questionnaire/${current.code}`)}
        sx={others.length > 0 ? { width: '100%' } : undefined}
      />
      {others.map((q) => (
        <PreviousVersion key={q.code} questionnaire={q} current={current} />
      ))}
    </Box>
  );
}

function PreviousVersion({ questionnaire: q, current }: { questionnaire: QuestionnaireSummaryDto; current: QuestionnaireSummaryDto }) {
  const navigate = useNavigate();
  const response = q.myResponse;
  if (!response) return null;
  const submitted = response.status === 'SUBMITTED';
  const date = response.submittedAt && new Date(response.submittedAt).toLocaleDateString(undefined, { dateStyle: 'medium' });
  return (
    <Paper variant="outlined" sx={{ mt: 1, p: 1.5, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
      <Box sx={{ flexGrow: 1, minWidth: 180 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {q.version < current.version ? 'Previous version' : 'Other version'} ({q.versionLabel})
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {submitted
            ? `Submitted${date ? ` ${date}` : ''}${response.finalScore != null ? ` · Score ${response.finalScore.toFixed(2)}` : ''}`
            : 'Started, not submitted'}
        </Typography>
      </Box>
      <Button size="small" onClick={() => navigate(submitted ? `/results/${response.id}` : `/questionnaire/${q.code}`)}>
        {submitted ? 'View my result' : 'Open'}
      </Button>
    </Paper>
  );
}
