import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OrganizationTargetsDto, TargetDto } from '@anlet/shared';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { targetsApi } from '../api/targetsApi';
import { LevelPicker } from './LevelPicker';
import { InlineLoading } from './Loading';
import { SectionCard } from './SectionCard';

const YEARS_AHEAD = 10;

function TargetRow({
  name,
  detail,
  value,
  inherited,
  indent,
  onChange,
}: {
  name: string;
  detail: string;
  value: TargetDto | null;
  // The organization's target, shown muted while a NatCo has none of its own.
  inherited?: TargetDto | null;
  indent?: boolean;
  onChange: (target: TargetDto | null) => void;
}) {
  const shown = value ?? inherited ?? null;
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: YEARS_AHEAD + 1 }, (_, i) => thisYear + i);
  if (shown?.year && !years.includes(shown.year)) years.unshift(shown.year);
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'minmax(0, 1fr) 108px', sm: 'minmax(0, 1fr) 240px 120px' },
        gap: { xs: 1, sm: 2 },
        alignItems: 'center',
        py: 1.75,
        pl: { sm: indent ? 3 : 0 },
        borderTop: '1px solid #ebe4e8',
      }}
    >
      <Box sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' }, minWidth: 0, overflowWrap: 'anywhere' }}>
        <Typography sx={{ fontWeight: 700 }}>{name}</Typography>
        <Typography variant="body2" color="text.secondary">
          {detail}
        </Typography>
      </Box>
      <LevelPicker
        label={`Target level for ${name}`}
        value={shown?.level ?? null}
        muted={!value}
        // Tapping an inherited level makes it this NatCo's own; tapping an own level removes it.
        onChange={(level) => {
          const next = level ?? (value ? null : (shown?.level ?? null));
          onChange(next ? { level: next, year: shown?.year ?? null } : null);
        }}
      />
      <TextField
        select
        size="small"
        value={shown?.year ?? ''}
        disabled={!value}
        onChange={(e) => value && onChange({ ...value, year: e.target.value ? Number(e.target.value) : null })}
        slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': `Target year for ${name}` } }}
        sx={{ '& .MuiInputBase-root': { height: 46 } }}
      >
        <MenuItem value="">No year</MenuItem>
        {years.map((year) => (
          <MenuItem key={year} value={year}>
            {year}
          </MenuItem>
        ))}
      </TextField>
    </Box>
  );
}

function TargetForm({ organizationId, title, initial }: { organizationId: string; title: string; initial: OrganizationTargetsDto }) {
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const mutation = useMutation({
    mutationFn: () =>
      targetsApi.update(organizationId, {
        questionnaireCode: draft.questionnaireCode,
        target: draft.target,
        natCos: draft.natCos.map(({ opCoId, target }) => ({ opCoId, target })),
      }),
    onSuccess: async (result) => {
      setSaved(result);
      setDraft(result);
      queryClient.setQueryData(['targets', organizationId, result.questionnaireCode], result);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['organization-gap', organizationId] }),
        queryClient.invalidateQueries({ queryKey: ['response-gap'] }),
      ]);
    },
  });
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const edit = (next: OrganizationTargetsDto) => {
    mutation.reset();
    setDraft(next);
  };

  return (
    <SectionCard title={title} collapsible={false} centered>
      <TargetRow
        name={draft.organizationName}
        detail="Whole organization"
        value={draft.target}
        onChange={(target) => edit({ ...draft, target })}
      />
      {draft.natCos.map((natCo) => (
        <TargetRow
          key={natCo.opCoId}
          indent
          name={natCo.opCoName}
          detail={natCo.target ? 'Own target' : draft.target ? 'Follows the organization' : 'No target'}
          value={natCo.target}
          inherited={draft.target}
          onChange={(target) =>
            edit({ ...draft, natCos: draft.natCos.map((n) => (n.opCoId === natCo.opCoId ? { ...n, target } : n)) })
          }
        />
      ))}
      <Button
        fullWidth
        variant="contained"
        size="large"
        disabled={!changed || mutation.isPending}
        onClick={() => mutation.mutate()}
        sx={{ mt: 2 }}
      >
        {mutation.isPending ? 'Saving…' : mutation.isSuccess && !changed ? 'Saved' : 'Save targets'}
      </Button>
      {mutation.isError && (
        <Alert severity="error" sx={{ mt: 2 }}>
          The targets couldn&apos;t be saved. Please try again.
        </Alert>
      )}
    </SectionCard>
  );
}

/** Official target levels of one assessment, for the organization and its NatCos. */
export function TargetEditor({ organizationId, questionnaireCode, title }: { organizationId: string; questionnaireCode: string; title: string }) {
  const query = useQuery({
    queryKey: ['targets', organizationId, questionnaireCode],
    queryFn: () => targetsApi.get(organizationId, questionnaireCode),
    // A refetch must not replace what is being edited (the form copies the data once).
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  if (query.isLoading) return <InlineLoading />;
  if (!query.data) return <Alert severity="error">The targets couldn&apos;t be loaded.</Alert>;
  return <TargetForm key={questionnaireCode} organizationId={organizationId} title={title} initial={query.data} />;
}
