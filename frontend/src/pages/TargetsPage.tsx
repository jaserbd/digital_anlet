import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Box from '@mui/material/Box';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { questionnaireApi } from '../api/questionnaireApi';
import { InlineLoading, PageLoading } from '../components/Loading';
import { PageShell } from '../components/PageShell';
import { SectionCard } from '../components/SectionCard';
import { TargetEditor } from '../components/TargetEditor';
import { useAuth } from '../context/AuthContext';
import { LEVEL_MEANINGS, LEVELS } from '../lib/levels';
import { assessmentName, assessments } from '../lib/versions';

/** Where Executives and Project Admins set target levels (PRE_CONSULTANT_PLAN.md M1). A target
 * belongs to the assessment, not to one version of it. */
export function TargetsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const entriesQuery = useQuery({ queryKey: ['hvs-entries'], queryFn: questionnaireApi.listHvsEntries });
  const questionnairesQuery = useQuery({ queryKey: ['questionnaires'], queryFn: questionnaireApi.list });

  if (entriesQuery.isLoading) return <PageLoading />;
  const entries = entriesQuery.data ?? [];
  const options = assessments(entries);
  const wanted = params.get('assessment');
  const family = entries.find((e) => wanted && e.questionnaireCodes.includes(wanted))?.family;
  const entry = options.find((o) => o.family === family) ?? options[0];
  const nameOf = (code: string) =>
    entry && entry.kind === 'single' ? assessmentName(entry) : (questionnairesQuery.data?.find((q) => q.code === code)?.name ?? '');

  return (
    <PageShell title="Targets">
      {!entry ? (
        <Typography>There are no assessments in this project yet.</Typography>
      ) : (
        <>
          <TextField
            select
            fullWidth
            label="Assessment"
            value={entry.questionnaireCodes[0]}
            onChange={(e) => setParams({ assessment: e.target.value }, { replace: true })}
            sx={{ mb: 3 }}
          >
            {options.map((o) => (
              <MenuItem key={o.key} value={o.questionnaireCodes[0]}>
                {assessmentName(o)}
              </MenuItem>
            ))}
          </TextField>
          {entry.kind === 'group' && questionnairesQuery.isLoading ? (
            <InlineLoading />
          ) : (
            entry.questionnaireCodes.map((code) => (
              <TargetEditor
                key={code}
                organizationId={user!.organizationId}
                questionnaireCode={code}
                title={entry.kind === 'group' ? nameOf(code) : 'Where do you want to be?'}
              />
            ))
          )}
          <SectionCard title="What the levels mean" collapsible={false} centered>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 1.25 }}>
              {LEVELS.map((level) => (
                <Box key={level} sx={{ bgcolor: '#faf6f8', borderRadius: 1.5, p: 1.75, textAlign: 'center' }}>
                  <Typography sx={{ fontWeight: 700 }}>Level {level}</Typography>
                  <Typography variant="body2">{LEVEL_MEANINGS[level]}</Typography>
                </Box>
              ))}
            </Box>
          </SectionCard>
        </>
      )}
    </PageShell>
  );
}
