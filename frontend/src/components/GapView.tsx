import { useEffect, useRef, useState } from 'react';
import type { GapDto, QuestionnaireDto } from '@anlet/shared';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import Typography from '@mui/material/Typography';
import type { SxProps, Theme } from '@mui/material/styles';
import { gapRows, type GapRow, type LevelTile } from '../lib/gap';
import { LevelRows } from './LevelRows';
import { SectionCard } from './SectionCard';

// Today, target and gap, the three capabilities with the biggest effect, then all of them
// (PRE_CONSULTANT_PLAN.md M1). Used for one person's result and for an organization.

export function LevelTiles({ tiles }: { tiles: LevelTile[] }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))`, gap: { xs: 1, sm: 1.5 } }}>
      {tiles.map((tile) => (
        <Box key={tile.label} sx={{ bgcolor: '#faf6f8', borderRadius: 1.5, px: 0.5, py: 2, textAlign: 'center' }}>
          <Typography variant="subtitle1" sx={{ whiteSpace: 'nowrap', fontSize: { xs: '0.9rem', sm: '1.1rem' } }}>
            {tile.label}
          </Typography>
          <Typography variant="h3" component="div" sx={{ mt: 0.5, color: tile.highlight ? 'primary.main' : undefined }}>
            {tile.value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

function CapabilityCard({ row, rank, capped }: { row: GapRow; rank: number; capped: boolean }) {
  const [open, setOpen] = useState(false);
  // TM Forum's options run from one line to a page; the button only shows when a text is cut off.
  const [isCut, setIsCut] = useState(false);
  const todayRef = useRef<HTMLParagraphElement>(null);
  const neededRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (open) return;
    const measure = () =>
      setIsCut([todayRef, neededRef].some(({ current: el }) => !!el && el.scrollHeight > el.clientHeight + 1));
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open, row]);
  const clamp: SxProps<Theme> = open
    ? { whiteSpace: 'pre-wrap' }
    : { display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical', overflow: 'hidden' };
  const textSx = { lineHeight: 1.55, ...clamp } as SxProps<Theme>;
  const stage = { borderRadius: 1.5, p: 2, textAlign: 'center' } as const;
  return (
    <Box
      sx={{
        border: '1px solid #ebe4e8',
        borderRadius: 1.5,
        p: 2,
        pt: 0,
        display: 'grid',
        gridRow: 'span 5',
        gridTemplateRows: 'subgrid',
        rowGap: 0,
        minWidth: 0,
        overflow: 'hidden',
        textAlign: 'center',
      }}
    >
      <Box sx={{ mx: -2, mb: 2, p: 2, bgcolor: '#fbeef5', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
        <Box sx={{ display: 'grid', placeItems: 'center', width: 34, height: 34, borderRadius: '50%', bgcolor: 'primary.main', color: '#fff', fontWeight: 800 }}>
          {rank}
        </Box>
        <Typography component="h3" variant="subtitle1" sx={{ my: 'auto' }}>
          {row.label}
        </Typography>
      </Box>
      <Box sx={{ ...stage, bgcolor: '#faf6f8' }}>
        <StageTitle name="Today" level={row.todayLevel?.toFixed(2) ?? '—'} />
        <Typography ref={todayRef} sx={textSx}>
          {row.todayText}
        </Typography>
      </Box>
      <ArrowDownwardIcon sx={{ mx: 'auto', my: 0.75, color: 'primary.main' }} />
      <Box sx={{ ...stage, bgcolor: '#fff', border: '2px solid', borderColor: 'primary.main' }}>
        <StageTitle name="Target" level={String(row.targetLevel)} target />
        <Typography ref={neededRef} sx={textSx}>
          {row.neededText}
        </Typography>
        {capped && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Level {row.targetLevel} is the highest for this capability.
          </Typography>
        )}
      </Box>
      <Box sx={{ alignSelf: 'end', pt: 1.5 }}>
        {(isCut || open) && (
          <Button onClick={() => setOpen((o) => !o)} sx={{ minHeight: 44 }}>
            {open ? 'Show less' : 'Show full text'}
          </Button>
        )}
        <Typography variant="h4" component="div" color="primary">
          +{row.scoreEffect.toFixed(2)}</Typography>
        <Typography variant="body2">on the total score</Typography>
      </Box>
    </Box>
  );
}

function StageTitle({ name, level, target = false }: { name: string; level: string; target?: boolean }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 1, mb: 1 }}>
      <Typography sx={{ fontWeight: 700 }}>{name}</Typography>
      <Box
        component="span"
        sx={{ px: 1.25, py: 0.25, borderRadius: 4, fontWeight: 700, fontSize: '0.9rem', bgcolor: target ? 'primary.main' : '#666666', color: '#fff' }}
      >
        Level {level}
      </Box>
    </Box>
  );
}

/** Why these are the biggest gaps: the first one worked out as a sum. */
function GapExplanation({ gap, example }: { gap: GapDto; example: GapRow }) {
  const [open, setOpen] = useState(false);
  const today = gap.todayScore.toFixed(2);
  const rise = example.scoreEffect.toFixed(2);
  // Adds up what is shown, so rounding can't make the sum look wrong.
  const result = (Number(today) + Number(rise)).toFixed(2);
  return (
    <Box sx={{ textAlign: 'center', mb: 2.5 }}>
      <Typography>The capabilities that would raise the score most.</Typography>
      <Typography variant="body2" color="text.secondary">
        &ldquo;Today&rdquo; describes the most common answer below the target.
      </Typography>
      <Button onClick={() => setOpen((o) => !o)} aria-expanded={open} sx={{ minHeight: 44 }}>
        {open ? 'Hide the calculation' : 'How is this calculated?'}
      </Button>
      {open && (
        <Box sx={{ border: '1px solid #ebe4e8', borderRadius: 1.5, p: { xs: 2, sm: 3 }, mt: 1, maxWidth: 820, mx: 'auto' }}>
          <Typography sx={{ fontWeight: 700, mb: 2 }}>Example: {example.label}</Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr)' },
              alignItems: 'stretch',
              gap: 1.5,
            }}
          >
            <SumTile value={today} label="Score today" />
            <SumSign>+</SumSign>
            <SumTile value={rise} label={`From level ${example.todayLevel?.toFixed(2)} to ${example.targetLevel}`} />
            <SumSign>=</SumSign>
            <SumTile value={result} label="New score" highlight />
          </Box>
          <Typography sx={{ mt: 2.5 }}>
            We do this for every capability, <strong>one at a time</strong>. The biggest rise comes first.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            The rise depends on the distance to the target and on the capability&apos;s weight, here{' '}
            {(example.weight * 100).toFixed(0)}%. TM Forum sets the weights and balances capabilities that end below level 4, so
            the rises don&apos;t add up exactly to the gap.
          </Typography>
        </Box>
      )}
    </Box>
  );
}

function SumTile({ value, label, highlight = false }: { value: string; label: string; highlight?: boolean }) {
  return (
    <Box sx={{ borderRadius: 1.5, px: 1, py: 2, bgcolor: highlight ? 'primary.main' : '#faf6f8', color: highlight ? '#fff' : 'text.primary' }}>
      <Typography variant="h4" component="div">{value}</Typography>
      <Typography variant="body2">{label}</Typography>
    </Box>
  );
}

function SumSign({ children }: { children: string }) {
  return <Typography variant="h4" component="div" sx={{ alignSelf: 'center' }}>{children}</Typography>;
}

export function GapCapabilities({ gap, questionnaire }: { gap: GapDto; questionnaire: QuestionnaireDto }) {
  const rows = gapRows(gap, questionnaire);
  const top = rows.filter((r) => r.todayText && r.scoreEffect > 0).slice(0, 3);
  const capped = rows.filter((r) => r.targetLevel < gap.targetLevel);
  return (
    <>
      <SectionCard centered title="Biggest gaps" collapseKey={`${questionnaire.code}:Biggest gaps`}>
        {top.length > 0 ? (
          <>
            <GapExplanation gap={gap} example={top[0]!} />
            {/* The cards share their rows (subgrid), so the same part starts at the same height in each. */}
            <Box
              sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: `repeat(${top.length}, minmax(0, 1fr))` }, gap: 1.75 }}
            >
              {top.map((row, i) => (
                <CapabilityCard key={row.questionId} row={row} rank={i + 1} capped={row.targetLevel < gap.targetLevel} />
              ))}
            </Box>
          </>
        ) : (
          <Typography sx={{ textAlign: 'center', py: 2 }}>Every answered capability has reached the target.</Typography>
        )}
      </SectionCard>
      <SectionCard centered title="All capabilities" collapseKey={`${questionnaire.code}:All capabilities`}>
        <LevelRows
          valueHeader="Score effect"
          rows={rows.map((r) => ({
            key: r.questionId,
            label: r.label,
            today: r.todayLevel,
            target: r.targetLevel,
            value: r.todayLevel == null ? '—' : `+${r.scoreEffect.toFixed(2)}`,
          }))}
        />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: 'center' }}>
          Score effect: how much the score rises if only this capability reaches its target.
          {capped.length > 0 && ' Some capabilities end below the target level in this questionnaire, so their own target is lower.'}
        </Typography>
      </SectionCard>
    </>
  );
}
