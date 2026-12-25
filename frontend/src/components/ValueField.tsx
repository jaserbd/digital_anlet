import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import type { NumberField, ValueForm } from '../lib/valueForm';

export interface ValueEditorProps {
  form: ValueForm;
  onChange: (form: ValueForm) => void;
  errors: Record<string, string>;
  isDirty: boolean;
  isSaving: boolean;
  saveError: string | null;
  onSave: () => void;
}

/** One number of the value form. */
export function ValueField({
  id,
  field,
  label = field.label,
  form,
  onChange,
  errors,
}: Pick<ValueEditorProps, 'form' | 'onChange' | 'errors'> & { id: string; field: NumberField; label?: string }) {
  return (
    <TextField
      label={label}
      type="number"
      value={form.values[id] ?? ''}
      // Typing a number confirms it, so it is no longer an estimate.
      onChange={(e) =>
        onChange({ ...form, values: { ...form.values, [id]: e.target.value }, estimates: form.estimates.filter((k) => k !== id) })
      }
      // Scrolling the page must not change a number.
      onWheel={(e) => (e.target as HTMLElement).blur()}
      error={!!errors[id]}
      helperText={errors[id] ?? (form.estimates.includes(id) ? 'Estimate' : undefined)}
      slotProps={{
        htmlInput: { min: 0, max: field.max, step: 'any', inputMode: 'decimal' },
        input: field.unit
          ? { endAdornment: <InputAdornment position="end">{field.unit === 'currency' ? form.currency : field.unit}</InputAdornment> }
          : undefined,
      }}
    />
  );
}

/** Saves the whole form: Numbers and Costs share it. */
export function SaveBar({ errors, isDirty, isSaving, saveError }: Pick<ValueEditorProps, 'errors' | 'isDirty' | 'isSaving' | 'saveError'>) {
  const hasErrors = Object.keys(errors).length > 0;
  return (
    <>
      <Box sx={{ display: 'grid', maxWidth: 480, mx: 'auto', mt: 3 }}>
        <Button type="submit" variant="contained" disabled={!isDirty || isSaving || hasErrors}>
          {isSaving ? 'Saving…' : isDirty ? 'Save numbers' : 'Saved'}
        </Button>
      </Box>
      {(saveError || (isDirty && hasErrors)) && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {saveError ?? 'Some fields under Numbers or Costs need a correction before you can save.'}
        </Alert>
      )}
    </>
  );
}
