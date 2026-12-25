import type { ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import {
  CURRENCIES,
  GENERAL_SECTIONS,
  LEVEL_NAMES,
  MAX_TEAMS,
  setDetailed,
  STEP_FIELDS,
  TEAM_FIELDS,
  type NumberField,
  type TeamInfo,
  type ValueForm,
} from '../lib/valueForm';
import { SectionCard } from './SectionCard';

const [TICKETS, FIELD_TEAM, CUSTOMERS] = GENERAL_SECTIONS as [
  (typeof GENERAL_SECTIONS)[number],
  (typeof GENERAL_SECTIONS)[number],
  (typeof GENERAL_SECTIONS)[number],
];

/** The client's numbers, team by team. */
export function ValueNumbers({
  form,
  onChange,
  errors,
  summary,
  isDirty,
  isSaving,
  saveError,
  onSave,
}: {
  form: ValueForm;
  onChange: (form: ValueForm) => void;
  errors: Record<string, string>;
  summary: ReactNode;
  isDirty: boolean;
  isSaving: boolean;
  saveError: string | null;
  onSave: () => void;
}) {
  const canSave = isDirty && !isSaving && Object.keys(errors).length === 0;
  const setTeam = (id: string, change: Partial<TeamInfo>) =>
    onChange({ ...form, teams: form.teams.map((t) => (t.id === id ? { ...t, ...change } : t)) });

  const field = (key: string, f: NumberField) => (
    <TextField
      key={key}
      label={f.label}
      type="number"
      value={form.values[key] ?? ''}
      // Typing a number confirms it, so it is no longer an estimate.
      onChange={(e) =>
        onChange({ ...form, values: { ...form.values, [key]: e.target.value }, estimates: form.estimates.filter((k) => k !== key) })
      }
      // Scrolling the page must not change a number.
      onWheel={(e) => (e.target as HTMLElement).blur()}
      error={!!errors[key]}
      helperText={errors[key] ?? (form.estimates.includes(key) ? 'Estimate' : undefined)}
      slotProps={{
        htmlInput: { min: 0, max: f.max, step: 'any', inputMode: 'decimal' },
        input: f.unit
          ? { endAdornment: <InputAdornment position="end">{f.unit === 'currency' ? form.currency : f.unit}</InputAdornment> }
          : undefined,
      }}
    />
  );

  return (
    <SectionCard centered title="The client's numbers" collapsible={false}>
      <Typography sx={{ textAlign: 'center', mb: 2.5 }} aria-live="polite">
        {summary}
      </Typography>
      <Box
        component="form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) onSave();
        }}
      >
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 110px', gap: 1.5, maxWidth: 480, mx: 'auto', mb: 3, alignItems: 'start' }}>
          {TICKETS.fields.map((f) => field(f.key, f))}
          <TextField select label="Currency" value={form.currency} onChange={(e) => onChange({ ...form, currency: e.target.value })}>
            {[...new Set([...CURRENCIES, form.currency])].map((c) => (
              <MenuItem key={c} value={c}>
                {c}
              </MenuItem>
            ))}
          </TextField>
        </Box>

        <Typography component="h3" variant="subtitle1" sx={{ textAlign: 'center', mb: 1 }}>
          Teams
        </Typography>
        <ToggleButtonGroup
          exclusive
          value={form.detailed}
          onChange={(_e, next: boolean | null) => next != null && onChange(setDetailed(form, next))}
          aria-label="How to enter the working minutes"
          sx={{
            display: 'flex',
            width: 'fit-content',
            mx: 'auto',
            mb: 2,
            '& .MuiToggleButton-root': { minHeight: 44, px: 2.5, textTransform: 'none', fontWeight: 700, color: 'text.primary' },
            '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': { bgcolor: '#f8cde2', color: 'text.primary' },
          }}
        >
          <ToggleButton value={false}>Quick</ToggleButton>
          <ToggleButton value={true}>Every step</ToggleButton>
        </ToggleButtonGroup>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
            gap: 1.75,
          }}
        >
          {form.teams.map((team) => (
            <TeamBox key={team.id} label={team.name || 'New team'}>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 0.5, alignItems: 'center' }}>
                <TextField
                  label="Team"
                  value={team.name}
                  onChange={(e) => setTeam(team.id, { name: e.target.value })}
                  error={!!errors[`${team.id}.name`]}
                  helperText={errors[`${team.id}.name`]}
                />
                <IconButton
                  aria-label={`Remove ${team.name || 'this team'}`}
                  disabled={form.teams.length === 1}
                  onClick={() => onChange({ ...form, teams: form.teams.filter((t) => t.id !== team.id) })}
                  sx={{ width: 44, height: 44 }}
                >
                  <DeleteOutlineIcon />
                </IconButton>
              </Box>
              <TextField
                select
                label="Support level"
                value={team.level}
                onChange={(e) => setTeam(team.id, { level: Number(e.target.value) as TeamInfo['level'] })}
              >
                {Object.entries(LEVEL_NAMES).map(([level, name]) => (
                  <MenuItem key={level} value={Number(level)}>
                    {name}
                  </MenuItem>
                ))}
              </TextField>
              {TEAM_FIELDS.flatMap((f) =>
                f.key === 'minutes' && form.detailed
                  ? [
                      <Typography key="steps" variant="body2" sx={{ textAlign: 'center', fontWeight: 700 }}>
                        Working minutes per ticket
                      </Typography>,
                      ...STEP_FIELDS.map((step) => field(`${team.id}.${step.key}`, step)),
                      ...(form.values[`${team.id}.minutes`]?.trim() && !STEP_FIELDS.some((step) => form.values[`${team.id}.${step.key}`]?.trim())
                        ? [
                            <Typography key="total" variant="body2" sx={{ textAlign: 'center' }}>
                              Not split yet, so the total of {form.values[`${team.id}.minutes`]} min counts.
                            </Typography>,
                          ]
                        : []),
                    ]
                  : [field(`${team.id}.${f.key}`, f)],
              )}
            </TeamBox>
          ))}
          <TeamBox label={FIELD_TEAM.title}>
            <Typography component="h4" sx={{ fontWeight: 700, textAlign: 'center', minHeight: 56, display: 'grid', placeItems: 'center' }}>
              {FIELD_TEAM.title}
            </Typography>
            {FIELD_TEAM.fields.map((f) => field(f.key, f))}
          </TeamBox>
        </Box>
        <Box sx={{ textAlign: 'center', mt: 1 }}>
          <Button
            disabled={form.teams.length >= MAX_TEAMS}
            onClick={() => onChange({ ...form, teams: [...form.teams, { id: crypto.randomUUID(), name: '', level: 2 }] })}
            sx={{ minHeight: 44 }}
          >
            Add a team
          </Button>
          <Typography variant="body2" color="text.secondary">
            A ticket can pass several teams, so their shares can add up to more than 100%. Waiting time is only for information: it costs no
            work, but makes the repair longer.
          </Typography>
        </Box>

        <Typography component="h3" variant="subtitle1" sx={{ textAlign: 'center', mt: 3, mb: 1.75 }}>
          {CUSTOMERS.title}
        </Typography>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
            gap: 1.75,
          }}
        >
          {CUSTOMERS.fields.map((f) => field(f.key, f))}
        </Box>

        <Box sx={{ display: 'grid', maxWidth: 480, mx: 'auto', mt: 3 }}>
          <Button type="submit" variant="contained" disabled={!canSave}>
            {isSaving ? 'Saving…' : isDirty ? 'Save numbers' : 'Saved'}
          </Button>
        </Box>
        {saveError && (
          <Alert severity="error" sx={{ mt: 1.5 }}>
            {saveError}
          </Alert>
        )}
      </Box>
    </SectionCard>
  );
}

function TeamBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box
      role="group"
      aria-label={label}
      sx={{ border: '1px solid #ebe4e8', borderRadius: 1.5, p: 1.75, display: 'grid', gap: 1.75, alignContent: 'start' }}
    >
      {children}
    </Box>
  );
}
