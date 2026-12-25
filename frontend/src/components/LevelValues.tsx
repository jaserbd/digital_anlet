import type { EffectivenessIndicatorDto } from '@anlet/shared';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { LEVEL_VALUES } from '../lib/value';
import { SectionCard } from './SectionCard';

const ROWS = [
  ['operations', 'Operations'],
  ['customers', 'Customers'],
  ['cost', 'Cost'],
] as const;

/** What each level means for operations, customers and cost: words only, so everyone may see it. */
export function LevelValues({ today, target }: { today: number | null; target: number | null }) {
  const todayLevel = today == null ? null : Math.max(1, Math.floor(today));
  return (
    <SectionCard centered title="What each level means" collapsible={false}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' }, gap: 1.75 }}>
        {LEVEL_VALUES.map((v) => {
          const isTarget = v.level === target;
          const marks = [v.level === todayLevel && 'Today', isTarget && 'Target'].filter(Boolean).join(' · ');
          return (
            <Box
              key={v.level}
              sx={{
                border: isTarget ? '2px solid' : '1px solid',
                borderColor: isTarget ? 'primary.main' : '#ebe4e8',
                borderRadius: 1.5,
                overflow: 'hidden',
                textAlign: 'center',
                display: 'grid',
                gridRow: 'span 4',
                gridTemplateRows: 'subgrid',
                rowGap: 0,
              }}
            >
              <Box sx={{ bgcolor: isTarget ? 'primary.main' : '#fbeef5', color: isTarget ? '#fff' : 'text.primary', p: 1.5 }}>
                <Typography component="h3" variant="subtitle1">
                  Level {v.level}
                </Typography>
                <Typography variant="body2" sx={{ minHeight: '1.5em', fontWeight: 700 }}>
                  {marks}
                </Typography>
              </Box>
              {ROWS.map(([key, label]) => (
                <Box key={key} sx={{ px: 1.5, py: 1.25 }}>
                  <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 700 }}>
                    {label}
                  </Typography>
                  <Typography>{v[key]}</Typography>
                </Box>
              ))}
            </Box>
          );
        })}
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: 'center' }}>
        General descriptions for RAN Fault Management, still a draft.
      </Typography>
    </SectionCard>
  );
}

/** TM Forum's own measured results per level, from the questionnaire's indicators. */
export function LevelIndicators({ indicators, target }: { indicators: EffectivenessIndicatorDto[]; target: number | null }) {
  const levels = [...new Set(indicators.flatMap((i) => i.options.map((o) => o.criteria)))].sort((a, b) => a - b);
  if (levels.length === 0) return null;
  return (
    <SectionCard centered title="How TM Forum measures it" collapsible={false}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: `repeat(${Math.min(3, indicators.length)}, minmax(0, 1fr))` }, gap: 1.75 }}>
        {indicators.map((indicator) => (
          <Box key={indicator.id} sx={{ border: '1px solid #ebe4e8', borderRadius: 1.5, p: 1.75, textAlign: 'center', display: 'grid', gridRow: 'span 2', gridTemplateRows: 'subgrid', rowGap: 1.25 }}>
            <Typography component="h3" sx={{ fontWeight: 700, alignSelf: 'center' }}>
              {indicator.name}
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${levels.length}, minmax(0, 1fr))`, gap: 1 }}>
              {levels.map((level) => (
                <Box
                  key={level}
                  sx={{ bgcolor: level === target ? 'primary.main' : '#faf6f8', color: level === target ? '#fff' : 'text.primary', borderRadius: 1.5, p: 1 }}
                >
                  <Typography variant="body2">Score {level}</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                    {indicator.options.find((o) => o.criteria === level)?.text.replaceAll('<=', '≤').replaceAll('>=', '≥') ?? '–'}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
        ))}
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: 'center' }}>
        From TM Forum&apos;s questionnaire, where these values are for pilot use.
      </Typography>
    </SectionCard>
  );
}
