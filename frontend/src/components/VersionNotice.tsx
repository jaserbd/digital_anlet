import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import type { HvsSelection } from '../lib/useHvsSelection';
import { versionRole } from '../lib/versions';

// Above a dashboard's tables (QUESTIONNAIRE_VERSIONS_PLAN.md): says which version is on screen,
// points to the other one's results, and compares the versions once both have some.
export function VersionNotice({ selection }: { selection: HvsSelection }) {
  const { versions, entry, selectVersion } = selection;
  if (!entry || versions.length < 2) return null;
  const count = (n: number | null) => n ?? 0;
  const current = versions.find((v) => v.isCurrent);
  const role = versionRole(entry, versions);
  const withResults = versions.filter((v) => count(v.submittedCount) > 0);
  const other = withResults.find((v) => v.key !== entry.key);
  const results = (n: number) => `${n} submitted result${n === 1 ? '' : 's'}`;

  return (
    <Box sx={{ mb: 3 }}>
      {count(entry.submittedCount) === 0 && other ? (
        <Alert
          severity="info"
          action={
            <Button color="inherit" size="small" onClick={() => selectVersion(other.key)}>
              Show them
            </Button>
          }
        >
          No one has submitted {entry.versionLabel} yet. {results(count(other.submittedCount))} available in{' '}
          {versionRole(other, versions).toLowerCase()} {other.versionLabel}.
        </Alert>
      ) : (
        role !== 'Current version' &&
        current && (
          <Alert
            severity="info"
            action={
              <Button color="inherit" size="small" onClick={() => selectVersion(current.key)}>
                Show {current.versionLabel}
              </Button>
            }
          >
            These results are from {role === 'Previous version' ? 'the previous' : 'a newer'} version (
            {entry.versionLabel}) of the questionnaire. The current version is {current.versionLabel} —{' '}
            {count(current.submittedCount) === 0 ? 'no one has submitted it yet' : results(count(current.submittedCount))}.
          </Alert>
        )
      )}
      {withResults.length > 1 && (
        <Box sx={{ mt: 2, maxWidth: 560 }}>
          <Table size="small" aria-label="Versions side by side">
            <TableHead>
              <TableRow>
                <TableCell>Version</TableCell>
                <TableCell align="right">Submitted</TableCell>
                <TableCell align="right">Average score</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {withResults.map((v) => (
                <TableRow key={v.key} selected={v.key === entry.key}>
                  <TableCell>
                    {v.versionLabel} · {versionRole(v, versions)}
                  </TableCell>
                  <TableCell align="right">{v.submittedCount}</TableCell>
                  <TableCell align="right">{v.averageScore?.toFixed(2) ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Typography variant="caption" color="text.secondary">
            Questions and scoring differ between versions, so the scores aren&apos;t directly comparable.
          </Typography>
        </Box>
      )}
    </Box>
  );
}
