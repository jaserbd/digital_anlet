import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { levelPercent, MAX_LEVEL } from '../lib/levels';

// Today → target on a 0-4 scale, one row per capability or NatCo (PRE_CONSULTANT_PLAN.md M1).
// Filled dot = today, ring = target, so the two differ in shape as well as colour.

const DOT = 18;
const marker = { width: DOT, height: DOT, borderRadius: '50%', boxSizing: 'border-box' } as const;
const todayMarker = { ...marker, bgcolor: 'primary.main', border: '2px solid #fff' } as const;
const targetMarker = { ...marker, bgcolor: '#fff', border: '3.5px solid #1c1c1c' } as const;
const columns = { xs: 'minmax(0, 1fr) auto', md: 'minmax(0, 280px) minmax(0, 1fr) 90px' };

export interface LevelRow {
  key: string;
  label: string;
  detail?: ReactNode;
  today: number | null;
  target: number | null;
  value: string;
  onClick?: () => void;
  selected?: boolean;
}

function Track({ today, target }: { today: number | null; target: number | null }) {
  const at = (level: number, top: number) => ({ position: 'absolute', left: `${levelPercent(level)}%`, top, transform: 'translateX(-50%)' });
  const summary = [
    today != null ? `Today ${today.toFixed(2)}` : 'No answers yet',
    target != null ? `Target ${target}` : 'No target yet',
  ].join(' · ');
  return (
    <Tooltip title={summary}>
      <Box role="img" aria-label={summary} sx={{ position: 'relative', height: 28, mx: `${DOT / 2}px` }}>
        <Box sx={{ position: 'absolute', left: 0, right: 0, top: 13, height: 2, bgcolor: '#e9e2e6' }} />
        {Array.from({ length: MAX_LEVEL + 1 }, (_, level) => (
          <Box key={level} sx={{ ...at(level, 9), width: 2, height: 10, bgcolor: '#e0d7dc' }} />
        ))}
        {today != null && target != null && target > today && (
          <Box
            sx={{
              position: 'absolute',
              top: 10,
              height: 8,
              left: `${levelPercent(today)}%`,
              width: `${levelPercent(target) - levelPercent(today)}%`,
              bgcolor: '#f8cde2',
            }}
          />
        )}
        {target != null && <Box sx={{ ...at(target, 5), ...targetMarker }} />}
        {today != null && <Box sx={{ ...at(today, 5), ...todayMarker }} />}
      </Box>
    </Tooltip>
  );
}

export function LevelRows({ rows, valueHeader }: { rows: LevelRow[]; valueHeader: string }) {
  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2.5, alignItems: 'center', justifyContent: 'center', mb: 1 }}>
        <Box sx={todayMarker} />
        <Typography variant="body2" sx={{ ml: -1.75 }}>Today</Typography>
        <Box sx={targetMarker} />
        <Typography variant="body2" sx={{ ml: -1.75 }}>Target</Typography>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: columns, columnGap: 2.5, px: 1, color: 'text.secondary', fontSize: '0.9rem' }}>
        <Box sx={{ display: { xs: 'none', md: 'block' } }} />
        <Box sx={{ position: 'relative', height: 20, mx: `${DOT / 2}px`, gridColumn: { xs: '1 / -1', md: 'auto' }, gridRow: { xs: 2, md: 'auto' } }}>
          {Array.from({ length: MAX_LEVEL + 1 }, (_, level) => (
            <Box key={level} component="span" sx={{ position: 'absolute', left: `${levelPercent(level)}%`, transform: 'translateX(-50%)' }}>
              {level}
            </Box>
          ))}
        </Box>
        <Box sx={{ textAlign: 'right', gridColumn: { xs: '1 / -1', md: 'auto' } }}>{valueHeader}</Box>
      </Box>
      {rows.map((row) => {
        const content = (
          <>
            <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              <Typography sx={{ fontWeight: 600, lineHeight: 1.35 }}>{row.label}</Typography>
              {row.detail && (
                <Typography variant="body2" color="text.secondary">
                  {row.detail}
                </Typography>
              )}
            </Box>
            <Box sx={{ gridColumn: { xs: '1 / -1', md: 'auto' }, gridRow: { xs: 2, md: 'auto' } }}>
              <Track today={row.today} target={row.target} />
            </Box>
            <Typography sx={{ fontWeight: 700, textAlign: 'right' }}>{row.value}</Typography>
          </>
        );
        const style = {
          display: 'grid',
          width: '100%',
          textAlign: 'left',
          gridTemplateColumns: columns,
          columnGap: 2.5,
          alignItems: 'center',
          px: 1,
          py: 1.25,
          minHeight: 48,
          borderTop: '1px solid #ebe4e8',
          borderRadius: row.selected ? 1.25 : 0,
          bgcolor: row.selected ? '#fbeef5' : undefined,
        } as const;
        return row.onClick ? (
          <ButtonBase key={row.key} onClick={row.onClick} aria-pressed={!!row.selected} sx={{ ...style, '&:hover': { bgcolor: '#fbeef5' } }}>
            {content}
          </ButtonBase>
        ) : (
          <Box key={row.key} sx={style}>
            {content}
          </Box>
        );
      })}
    </Box>
  );
}
