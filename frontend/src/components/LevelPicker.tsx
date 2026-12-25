import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { LEVELS } from '../lib/levels';

/** Level 1-4; tapping the chosen level again clears it. `muted` shows an inherited value. */
export function LevelPicker({
  value,
  onChange,
  label,
  muted = false,
  disabled = false,
}: {
  value: number | null;
  onChange: (level: number | null) => void;
  label: string;
  muted?: boolean;
  disabled?: boolean;
}) {
  return (
    <ToggleButtonGroup
      exclusive
      fullWidth
      value={value}
      onChange={(_e, next: number | null) => onChange(next)}
      aria-label={label}
      disabled={disabled}
      sx={{
        maxWidth: { sm: 240 },
        bgcolor: 'background.paper',
        '& .MuiToggleButton-root': { height: 46, fontWeight: 700, fontSize: '1rem', color: 'text.primary' },
        '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': muted
          ? { bgcolor: '#f8cde2', color: 'text.primary' }
          : { bgcolor: 'primary.main', color: '#fff' },
      }}
    >
      {LEVELS.map((level) => (
        <ToggleButton key={level} value={level} aria-label={`Level ${level}`}>
          {level}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
