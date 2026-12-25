import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import type { HvsSelection } from '../lib/useHvsSelection';
import { SectionCard } from './SectionCard';
import { versionRole } from '../lib/versions';

// Above a dashboard's tables (QUESTIONNAIRE_VERSIONS_PLAN.md): says which version is on screen,
// and points to the other one's results.
export function VersionNotice({ selection }: { selection: HvsSelection }) {
  const { versions, entry, selectVersion } = selection;
  if (!entry || versions.length < 2) return null;
  const count = (n: number | null) => n ?? 0;
  const current = versions.find((v) => v.isCurrent);
  const role = versionRole(entry, versions);
  const withResults = versions.filter((v) => count(v.submittedCount) > 0);
  const other = withResults.find((v) => v.key !== entry.key);
  const results = (n: number) => `${n} submitted result${n === 1 ? '' : 's'}`;

  if (count(entry.submittedCount) === 0 && other) {
    return (
      <Alert
        severity="info"
        sx={{ mb: 3 }}
        action={
          <Button color="inherit" size="small" onClick={() => selectVersion(other.key)}>
            Show them
          </Button>
        }
      >
        No one has submitted {entry.versionLabel} yet. {results(count(other.submittedCount))} available in{' '}
        {versionRole(other, versions).toLowerCase()} {other.versionLabel}.
      </Alert>
    );
  }
  if (role === 'Current version' || !current) return null;
  return (
    <Alert
      severity="info"
      sx={{ mb: 3 }}
      action={
        <Button color="inherit" size="small" onClick={() => selectVersion(current.key)}>
          Show {current.versionLabel}
        </Button>
      }
    >
      These results are from {role === 'Previous version' ? 'the previous' : 'a newer'} version ({entry.versionLabel}) of the
      questionnaire. The current version is {current.versionLabel} —{' '}
      {count(current.submittedCount) === 0 ? 'no one has submitted it yet' : results(count(current.submittedCount))}.
    </Alert>
  );
}

/** `nested`: already inside a card. The versions as tiles, once more than one has results; tapping one shows its results. */
export function VersionComparison({ selection, nested = false }: { selection: HvsSelection; nested?: boolean }) {
  const { versions, entry, selectVersion } = selection;
  const withResults = versions.filter((v) => (v.submittedCount ?? 0) > 0);
  if (!entry || withResults.length < 2) return null;
  const content = (
    <>
      <Typography component="h2" variant={nested ? 'subtitle1' : 'h6'} sx={{ textAlign: 'center' }}>
        Results by questionnaire version
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', mb: 2 }}>
        Questions and scoring differ, so compare the scores with care.
      </Typography>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: `repeat(${Math.min(withResults.length, 3)}, minmax(0, 300px))` },
          justifyContent: 'center',
          gap: 2,
        }}
      >
        {withResults.map((v) => {
          const shown = v.key === entry.key;
          return (
            <ButtonBase
              key={v.key}
              onClick={() => selectVersion(v.key)}
              aria-pressed={shown}
              sx={{
                display: 'block',
                p: 2,
                borderRadius: 1.5,
                border: '2px solid',
                borderColor: shown ? 'primary.main' : '#ebe4e8',
                bgcolor: shown ? '#fbeef5' : 'background.paper',
                textAlign: 'center',
                '&:hover': { borderColor: 'primary.main' },
              }}
            >
              <Typography sx={{ fontWeight: 700 }}>{versionRole(v, versions)}</Typography>
              <Typography variant="body2" color="text.secondary">
                {v.versionLabel}
              </Typography>
              <Typography variant="h3" component="div" sx={{ my: 0.5, color: shown ? 'primary.main' : 'text.primary' }}>
                {v.averageScore?.toFixed(2) ?? '—'}
              </Typography>
              <Typography variant="body2">{v.submittedCount} submitted</Typography>
              <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 700, color: '#a40058' }}>
                {shown ? 'Showing now' : 'Show'}
              </Typography>
            </ButtonBase>
          );
        })}
      </Box>
    </>
  );
  return nested ? <Box sx={{ mb: 3 }}>{content}</Box> : <SectionCard>{content}</SectionCard>;
}
