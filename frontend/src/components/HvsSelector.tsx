import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import type { HvsSelection } from '../lib/useHvsSelection';
import { assessmentName, versionRole } from '../lib/versions';

// The dashboards' "Assessment" drop-down, plus a "Version" one when the assessment has results in
// more than one version (QUESTIONNAIRE_VERSIONS_PLAN.md).
export function HvsSelector({ selection }: { selection: HvsSelection }) {
  const { options, versions, entry, selectAssessment, selectVersion } = selection;
  return (
    <>
      <TextField
        select
        label={`Assessment · ${options.length} available`}
        value={entry?.family ?? ''}
        onChange={(e) => selectAssessment(e.target.value)}
        sx={{ minWidth: { xs: '100%', sm: 320 } }}
      >
        {options.map((option) => (
          <MenuItem key={option.family} value={option.family}>
            {assessmentName(option)}
          </MenuItem>
        ))}
      </TextField>
      {versions.length > 1 && entry && (
        <TextField
          select
          label="Version"
          value={entry.key}
          onChange={(e) => selectVersion(e.target.value)}
          sx={{ minWidth: { xs: '100%', sm: 280 } }}
        >
          {versions.map((v) => (
            <MenuItem key={v.key} value={v.key}>
              {v.versionLabel} · {versionRole(v, versions)}
              {v.submittedCount != null && ` · ${v.submittedCount} submitted`}
            </MenuItem>
          ))}
        </TextField>
      )}
    </>
  );
}
