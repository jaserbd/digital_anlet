import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { HvsListItemDto } from '@anlet/shared';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { ApiError } from '../api/client';
import { projectSelection, switchVersion, type ProjectAssessment } from '../lib/projectSelection';

// A project's questionnaires (PROJECT_QUESTIONNAIRES_PLAN.md), chosen per HVS item — Core
// Fault Management + Stability is one item, since the Core Domain score needs both halves.
// Shared by the Application Admin's Projects list and the Project Admin's Manage project page
// (PROJECT_ADMIN_QUESTIONNAIRES_PLAN.md); `onSave` sends the selection to the right endpoint.
// An assessment with several versions is one item too: ticking it takes the newest, and a project
// on an earlier one is moved on purpose, with a confirmation (QUESTIONNAIRE_VERSIONS_PLAN.md).
export function QuestionnaireSelection({
  selectedCodes,
  hvsEntries,
  onSave,
  onSaved,
  showSelectedChips = false,
}: {
  selectedCodes: string[];
  hvsEntries: HvsListItemDto[];
  onSave: (questionnaireCodes: string[]) => Promise<unknown>;
  onSaved: () => void;
  // List the selected items even when all are selected (a page with room for it).
  showSelectedChips?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [moving, setMoving] = useState<{ from: HvsListItemDto; to: HvsListItemDto } | null>(null);
  const save = useMutation({
    mutationFn: (codes: string[]) => onSave(codes),
    onSuccess: () => {
      setEditing(false);
      setMoving(null);
      onSaved();
    },
    onError: (err) => {
      setMoving(null);
      setError(err instanceof ApiError ? err.message : 'Failed to save questionnaires');
    },
  });

  const items = projectSelection(hvsEntries, selectedCodes);
  const selected = items.filter((i) => i.selected);
  const versioned = selected.filter((i) => i.versions.length > 1);
  const errorLine = error && (
    <Typography variant="caption" color="error">
      {error}
    </Typography>
  );

  if (!editing) {
    return (
      <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
        <Typography variant="body2" color="text.secondary">
          {selected.length === items.length ? `All (${items.length})` : `${selected.length} of ${items.length}`}
        </Typography>
        {(showSelectedChips || selected.length < items.length) && (
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5 }}>
            {selected.map((i) => (
              <Chip key={i.family} size="small" label={i.selected!.name} />
            ))}
          </Stack>
        )}
        {versioned.map((i) => (
          <VersionLine
            key={i.family}
            item={i}
            onMove={(to) => {
              setError(null);
              setMoving({ from: i.selected!, to });
            }}
          />
        ))}
        <Button
          size="small"
          onClick={() => {
            setDraft(selectedCodes);
            setError(null);
            setEditing(true);
          }}
        >
          Edit questionnaires
        </Button>
        {errorLine}
        <MoveDialog
          moving={moving}
          pending={save.isPending}
          onCancel={() => setMoving(null)}
          onConfirm={() => moving && save.mutate(switchVersion(selectedCodes, moving.from, moving.to))}
        />
      </Stack>
    );
  }

  return (
    <Stack sx={{ alignItems: 'flex-start' }}>
      {projectSelection(hvsEntries, draft).map((item) => {
        // What ticking the box selects: the version the project already had, else the newest.
        const entry = item.selected ?? items.find((i) => i.family === item.family)?.selected ?? item.latest;
        return (
          <FormControlLabel
            key={item.family}
            label={<Typography variant="body2">{entry.name}</Typography>}
            control={
              <Checkbox
                size="small"
                checked={!!item.selected}
                onChange={(e) =>
                  setDraft((current) =>
                    e.target.checked
                      ? [...new Set([...current, ...entry.questionnaireCodes])]
                      : current.filter((code) => !entry.questionnaireCodes.includes(code)),
                  )
                }
              />
            }
          />
        );
      })}
      <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
        <Button size="small" variant="contained" disabled={draft.length === 0 || save.isPending} onClick={() => save.mutate(draft)}>
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
        <Button size="small" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </Stack>
      {errorLine}
    </Stack>
  );
}

function VersionLine({ item, onMove }: { item: ProjectAssessment; onMove: (to: HvsListItemDto) => void }) {
  const selected = item.selected!;
  const outdated = selected.version < item.latest.version;
  const previous = item.versions.find((v) => v.version < selected.version);
  return (
    <Box sx={{ py: 0.5 }}>
      <Typography variant="body2">
        {selected.name}
        {outdated && ` — TM Forum has a newer version (${item.latest.versionLabel})`}
      </Typography>
      {outdated ? (
        <Button size="small" variant="outlined" onClick={() => onMove(item.latest)}>
          Move to {item.latest.versionLabel}
        </Button>
      ) : (
        previous && (
          <Button size="small" color="inherit" onClick={() => onMove(previous)}>
            Go back to {previous.versionLabel}
          </Button>
        )
      )}
    </Box>
  );
}

function MoveDialog({
  moving,
  pending,
  onCancel,
  onConfirm,
}: {
  moving: { from: HvsListItemDto; to: HvsListItemDto } | null;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!moving) return null;
  const { from, to } = moving;
  return (
    <Dialog open onClose={onCancel}>
      <DialogTitle>
        {to.version > from.version ? 'Move to' : 'Go back to'} {to.name}?
      </DialogTitle>
      <DialogContent>
        <DialogContentText>
          Everyone in this project answers {to.versionLabel} from now on. {from.versionLabel} becomes read-only: its
          results stay visible, marked as another version, and answers not submitted yet can no longer be submitted. You
          can switch back at any time — no answers are deleted.
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="contained" disabled={pending} onClick={onConfirm}>
          {pending ? 'Saving…' : `Use ${to.versionLabel}`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
