import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ValueAssumptionsDto, ValueCaseDto, ValueInputsDto, ValueRangeDto } from '@anlet/shared';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import InputAdornment from '@mui/material/InputAdornment';
import Link from '@mui/material/Link';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { organizationGapQuery } from '../api/targetsApi';
import { valueApi } from '../api/valueApi';
import { useAuth } from '../context/AuthContext';
import {
  appliedShare,
  calculateValue,
  DEFAULT_ASSUMPTIONS,
  EVIDENCE,
  formatMoney,
  formatNumber,
  formatRange,
  isDefault,
  isValidRange,
} from '../lib/value';
import { LevelPicker } from './LevelPicker';
import { LevelValues } from './LevelValues';
import { InlineLoading } from './Loading';
import { SectionCard } from './SectionCard';

// The Value sub-page of the dashboards (PRE_CONSULTANT_PLAN.md M3): type the client's numbers and
// see at once what the target level is worth. Money, so never shown to Normal Users.

const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'AED', 'CZK', 'HUF', 'IDR', 'MYR', 'PLN', 'QAR', 'RON', 'SAR'];

type Draft = Record<keyof ValueInputsDto, string>;
const FIELDS: { title: string; fields: { key: keyof ValueInputsDto; label: string; unit?: string }[] }[] = [
  {
    title: 'Field work',
    fields: [
      { key: 'ticketsPerYear', label: 'Field tickets per year' },
      { key: 'fieldHoursPerTicket', label: 'Field hours per ticket, with travel', unit: 'h' },
      { key: 'costPerHour', label: 'Cost per field hour', unit: 'currency' },
    ],
  },
  {
    title: 'Faults and customers',
    fields: [
      { key: 'repairHours', label: 'Average repair time', unit: 'h' },
      { key: 'outageMinutes', label: 'Minutes without service per customer and year', unit: 'min' },
      { key: 'customers', label: 'Number of customers' },
      { key: 'monthlyRevenue', label: 'Monthly revenue per customer', unit: 'currency' },
    ],
  },
];
const KEYS = FIELDS.flatMap((g) => g.fields.map((f) => f.key));

const toDraft = (inputs: ValueInputsDto) => Object.fromEntries(KEYS.map((k) => [k, inputs[k]?.toString() ?? ''])) as Draft;
const parse = (text: string) => (text.trim() === '' ? null : Number(text));
const toInputs = (draft: Draft) => Object.fromEntries(KEYS.map((k) => [k, parse(draft[k])])) as unknown as ValueInputsDto;
const isBad = (text: string) => !(Number(text) >= 0);

export function ValueCalculator({
  organizationId,
  questionnaireCode,
  projectId,
}: {
  organizationId: string;
  questionnaireCode: string;
  projectId?: string | null;
}) {
  const [opCoId, setOpCoId] = useState<string | null>(null);
  const wholeGap = useQuery(organizationGapQuery(organizationId, questionnaireCode, projectId));
  const gapQuery = useQuery(organizationGapQuery(organizationId, questionnaireCode, projectId, opCoId));
  const queryKey = ['value-case', organizationId, questionnaireCode, projectId ?? null, opCoId];
  const valueQuery = useQuery({
    queryKey,
    queryFn: () => valueApi.get(organizationId, questionnaireCode, projectId, opCoId),
    // Refetching while someone types would only cost requests; saving updates the cache.
    refetchOnWindowFocus: false,
  });
  const natCos = (wholeGap.data?.natCos ?? []).filter((n) => n.opCoId);

  const picker = natCos.length > 1 && (
    <TextField
      select
      label="Calculate for"
      value={opCoId ?? 'all'}
      onChange={(e) => setOpCoId(e.target.value === 'all' ? null : e.target.value)}
      sx={{ display: 'flex', maxWidth: 340, mx: 'auto', mb: 3 }}
    >
      <MenuItem value="all">Whole organization</MenuItem>
      {natCos.map((n) => (
        <MenuItem key={n.opCoId} value={n.opCoId!}>
          {n.opCoName}
        </MenuItem>
      ))}
    </TextField>
  );

  if (valueQuery.isError || gapQuery.isError) return <Alert severity="error">The value page couldn&apos;t be loaded.</Alert>;
  return (
    <>
      {picker}
      {valueQuery.data && gapQuery.data ? (
        <Calculator
          key={queryKey.join()}
          organizationId={organizationId}
          questionnaireCode={questionnaireCode}
          projectId={projectId}
          opCoId={opCoId}
          queryKey={queryKey}
          saved={valueQuery.data}
          today={gapQuery.data.todayScore}
          officialTarget={gapQuery.data.target?.level ?? null}
        />
      ) : (
        <InlineLoading />
      )}
    </>
  );
}

function Calculator({
  organizationId,
  questionnaireCode,
  projectId,
  opCoId,
  queryKey,
  saved,
  today,
  officialTarget,
}: {
  organizationId: string;
  questionnaireCode: string;
  projectId?: string | null;
  opCoId: string | null;
  queryKey: (string | null)[];
  saved: ValueCaseDto;
  today: number | null;
  officialTarget: number | null;
}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canSetPercentages = user?.role === 'PROJECT_ADMIN' || user?.role === 'ADMIN';
  const [draft, setDraft] = useState(() => toDraft(saved.inputs));
  const [currency, setCurrency] = useState(saved.currency);
  const [otherStart, setOtherStart] = useState<number | null>(null);
  const [otherTarget, setOtherTarget] = useState<number | null>(null);

  const start = today ?? otherStart;
  const target = otherTarget ?? officialTarget;
  const assumptions = saved.assumptions ?? DEFAULT_ASSUMPTIONS;
  const own = !!saved.assumptions;
  const share = start != null && target != null ? appliedShare(start, target, own) : 0;
  const hasError = KEYS.some((k) => isBad(draft[k]));
  const inputs = toInputs(draft);
  const result = calculateValue(
    Object.fromEntries(KEYS.map((k) => [k, isBad(draft[k]) ? null : inputs[k]])) as unknown as ValueInputsDto,
    assumptions,
    share,
  );
  const savedDraft = toDraft(saved.inputs);
  const isDirty = currency !== saved.currency || KEYS.some((k) => parse(draft[k]) !== parse(savedDraft[k]));

  const saveMutation = useMutation({
    mutationFn: () => valueApi.updateInputs(organizationId, projectId, { questionnaireCode, opCoId, inputs, currency }),
    onSuccess: (data) => queryClient.setQueryData(queryKey, data),
  });

  const money = (v: number) => formatMoney(v, currency);
  // Without an effect to apply there is no figure, which is not the same as a value of 0.
  const noFigure =
    share > 0 ? null : start == null || target == null ? 'Choose both levels first' : target <= start ? 'Target already reached' : 'No published figure for this target';
  const status = saved.approvedAt ? 'Percentages approved' : 'Draft: percentages not approved yet';

  return (
    <>
      <SectionCard centered title="What is the target worth?" collapsible={false}>
        <Box sx={{ textAlign: 'center', mb: 2.5 }}>
          <Chip label="Pilot" color="primary" sx={{ fontWeight: 700 }} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
            Covers field work and service interruptions so far, not yet the work done in the office.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: { xs: 2, sm: 5 }, mb: 2.5, textAlign: 'center' }}>
          <Box sx={{ minWidth: 200 }}>
            <Typography variant="subtitle1">Today</Typography>
            {today != null ? (
              <Typography variant="h3" component="div" color="primary">
                {today.toFixed(2)}
              </Typography>
            ) : (
              <>
                <LevelPicker label="Level today" value={otherStart} onChange={setOtherStart} />
                <Typography variant="body2" color="text.secondary">
                  Nobody has submitted yet, so choose a level.
                </Typography>
              </>
            )}
          </Box>
          <Box sx={{ minWidth: 200 }}>
            <Typography variant="subtitle1" sx={{ mb: 0.5 }}>
              Target
            </Typography>
            <LevelPicker label="Target level" value={target} onChange={setOtherTarget} />
            {otherTarget != null && otherTarget !== officialTarget && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {officialTarget ? `Only to try out. The official target is ${officialTarget}.` : 'Only to try out. No official target is set.'}
              </Typography>
            )}
          </Box>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 5fr) minmax(0, 6fr)' }, gap: 3, alignItems: 'start' }}>
          <Box
            component="form"
            onSubmit={(e) => {
              e.preventDefault();
              if (isDirty && !hasError) saveMutation.mutate();
            }}
            sx={{ display: 'grid', gap: 1.75 }}
          >
            {FIELDS.map((group) => (
              <Box key={group.title} sx={{ display: 'grid', gap: 1.75 }}>
                <Typography component="h3" variant="subtitle1" sx={{ textAlign: 'center' }}>
                  {group.title}
                </Typography>
                {group.fields.map((f) => (
                  <TextField
                    key={f.key}
                    label={f.label}
                    type="number"
                    value={draft[f.key]}
                    onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                    // Scrolling the page must not change a number.
                    onWheel={(e) => (e.target as HTMLElement).blur()}
                    error={isBad(draft[f.key])}
                    helperText={isBad(draft[f.key]) ? 'Enter 0 or more' : undefined}
                    slotProps={{
                      htmlInput: { min: 0, step: 'any', inputMode: 'decimal' },
                      input: f.unit
                        ? { endAdornment: <InputAdornment position="end">{f.unit === 'currency' ? currency : f.unit}</InputAdornment> }
                        : undefined,
                    }}
                  />
                ))}
              </Box>
            ))}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 1.5 }}>
              <TextField select label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} sx={{ minWidth: 110 }}>
                {[...new Set([...CURRENCIES, currency])].map((c) => (
                  <MenuItem key={c} value={c}>
                    {c}
                  </MenuItem>
                ))}
              </TextField>
              <Button type="submit" variant="contained" disabled={!isDirty || hasError || saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving…' : isDirty ? 'Save numbers' : 'Saved'}
              </Button>
            </Box>
            {saveMutation.isError && <Alert severity="error">{saveMutation.error.message}</Alert>}
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5 }} aria-live="polite">
            <Result
              wide
              title="Lower field cost per year"
              range={noFigure ? null : result.fieldCostSaved}
              format={money}
              detail={result.fieldCostToday != null && `Today ${money(result.fieldCostToday)}`}
              missing={noFigure ?? 'Fill in the three field work numbers'}
            />
            <Result
              title="Working hours set free"
              range={noFigure ? null : result.hoursFreed}
              format={formatNumber}
              detail="The same saving, shown in hours"
              missing={noFigure ?? 'Needs tickets and hours'}
            />
            <Result
              title="Average repair time"
              range={noFigure ? null : result.repairHours}
              format={(v) => `${formatNumber(v)} h`}
              detail={inputs.repairHours != null && !isBad(draft.repairHours) && `Today ${formatNumber(inputs.repairHours)} h`}
              missing={noFigure ?? 'Needs the repair time'}
            />
            <Result
              title="Minutes without service"
              range={noFigure ? null : result.outageMinutes}
              format={formatNumber}
              detail={inputs.outageMinutes != null && !isBad(draft.outageMinutes) && `Today ${formatNumber(inputs.outageMinutes)} per customer`}
              missing={noFigure ?? 'Needs the minutes today'}
            />
            <Result
              title="Revenue protected"
              range={noFigure ? null : result.revenueProtected}
              format={money}
              detail={result.revenueAtRiskToday != null && `Today ${money(result.revenueAtRiskToday)} at risk`}
              missing={noFigure ?? 'Needs minutes, customers and revenue'}
            />
            <Typography variant="body2" sx={{ gridColumn: '1 / -1', textAlign: 'center', fontWeight: 700 }}>
              {status}
            </Typography>
            <ShareNote start={start} target={target} share={share} own={own} isTryingOut={otherTarget != null && otherTarget !== officialTarget} />
          </Box>
        </Box>
      </SectionCard>
      <Percentages
        key={JSON.stringify([saved.assumptions, saved.approvedAt])}
        saved={saved}
        canEdit={canSetPercentages}
        save={async (next, approved) => {
          await valueApi.updateAssumptions(organizationId, projectId, { questionnaireCode, assumptions: next, approved });
          // The percentages are shared with every NatCo.
          await queryClient.invalidateQueries({ queryKey: ['value-case', organizationId] });
        }}
      />
      <LevelValues today={start} target={target} />
    </>
  );
}

function ShareNote({
  start,
  target,
  share,
  own,
  isTryingOut,
}: {
  start: number | null;
  target: number | null;
  share: number;
  own: boolean;
  isTryingOut: boolean;
}) {
  let text: string | null = null;
  if (start == null) text = 'Choose the level today to see the value.';
  else if (target == null) text = 'Choose a target to see the value.';
  else if (target <= start) text = 'The target is already reached, so there is no further value to show.';
  else if (own && isTryingOut) text = 'The own percentages stay the same for every target you try out.';
  else if (!own && share === 0)
    text = 'We only have published results for the step from level 3 to 4. For this target, a Project Admin can enter own percentages below.';
  else if (!own && start < 3) text = 'Only the step from level 3 to 4 is counted. Getting to level 3 brings more, but there are no reliable figures for it.';
  else if (!own && share < 1) text = `You are already part of the way from level 3 to 4, so ${Math.round(share * 100)}% of the published effect is counted.`;
  return text ? (
    <Typography variant="body2" color="text.secondary" sx={{ gridColumn: '1 / -1', textAlign: 'center' }}>
      {text}
    </Typography>
  ) : null;
}

function Result({
  title,
  range,
  format,
  detail,
  missing,
  wide = false,
}: {
  title: string;
  range: ValueRangeDto | null;
  format: (value: number) => string;
  detail: ReactNode;
  missing: string;
  wide?: boolean;
}) {
  return (
    <Box
      sx={{
        gridColumn: wide ? '1 / -1' : undefined,
        borderRadius: 1.5,
        px: 1,
        py: 2,
        textAlign: 'center',
        bgcolor: wide ? 'primary.main' : '#faf6f8',
        color: wide ? '#fff' : 'text.primary',
        overflowWrap: 'anywhere',
      }}
    >
      <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
      {range ? (
        <>
          <Typography variant={wide ? 'h3' : 'h4'} component="div" sx={{ my: 0.5 }}>
            {format(range.expected)}
          </Typography>
          {range.low !== range.high && <Typography variant="body2">{formatRange(range, format)}</Typography>}
          {detail && <Typography variant="body2">{detail}</Typography>}
        </>
      ) : (
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          {missing}
        </Typography>
      )}
    </Box>
  );
}

const PERCENT_ROWS = [
  { key: 'repairTime', label: 'Shorter repair time' },
  { key: 'fieldTime', label: 'Less field time per fault' },
] as const;
const COLUMNS = ['low', 'expected', 'high'] as const;

const textRange = (r: ValueRangeDto) => ({ low: `${r.low}`, expected: `${r.expected}`, high: `${r.high}` });
const percentDraft = (a: ValueAssumptionsDto) => ({ repairTime: textRange(a.repairTime), fieldTime: textRange(a.fieldTime) });

/** The percentages behind the result, their sources and approval, and the formulas. */
function Percentages({
  saved,
  canEdit,
  save,
}: {
  saved: ValueCaseDto;
  canEdit: boolean;
  save: (assumptions: ValueAssumptionsDto | null, approved: boolean) => Promise<void>;
}) {
  const initial = saved.assumptions ?? DEFAULT_ASSUMPTIONS;
  const [draft, setDraft] = useState(() => percentDraft(initial));
  const mutation = useMutation({ mutationFn: ({ approved }: { approved: boolean }) => save(isDefault(values) ? null : values, approved) });
  const number = (text: string) => (text.trim() === '' ? NaN : Number(text));
  const rangeOf = (key: 'repairTime' | 'fieldTime'): ValueRangeDto => ({
    low: number(draft[key].low),
    expected: number(draft[key].expected),
    high: number(draft[key].high),
  });
  const values: ValueAssumptionsDto = { repairTime: rangeOf('repairTime'), fieldTime: rangeOf('fieldTime') };
  const isValid = isValidRange(values.repairTime) && isValidRange(values.fieldTime);
  const isDirty = PERCENT_ROWS.some(({ key }) => COLUMNS.some((c) => values[key][c] !== initial[key][c]));

  return (
    <SectionCard centered title="How is this calculated?" collapseKey="value:How is this calculated?">
      <Box sx={{ maxWidth: 820, mx: 'auto', textAlign: 'center' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1.5, mb: 3 }}>
          {[
            ['Lower field cost', 'tickets × hours × cost per hour × less field time'],
            ['Working hours set free', 'tickets × hours × less field time'],
            ['Revenue protected', 'customers × yearly revenue × share of the year without service × shorter repair time'],
          ].map(([title, formula]) => (
            <Box key={title} sx={{ bgcolor: '#faf6f8', borderRadius: 1.5, p: 1.75 }}>
              <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
              <Typography variant="body2">{formula}</Typography>
            </Box>
          ))}
        </Box>
        <Typography component="h3" variant="subtitle1">
          Percentages used
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {saved.assumptions
            ? 'Own percentages of this project, for the whole way from today to the target.'
            : 'Published results for the step from level 3 to 4, reported by the operators themselves.'}
        </Typography>
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          {PERCENT_ROWS.map(({ key, label }) => (
            <Box key={key}>
              <Typography sx={{ fontWeight: 700, mb: 1 }}>{label}</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.25, maxWidth: 480, mx: 'auto' }}>
                {COLUMNS.map((c) => {
                  const name = c[0]!.toUpperCase() + c.slice(1);
                  return canEdit ? (
                    <TextField
                      key={c}
                      label={name}
                      type="number"
                      value={draft[key][c]}
                      onChange={(e) => setDraft((d) => ({ ...d, [key]: { ...d[key], [c]: e.target.value } }))}
                      onWheel={(e) => (e.target as HTMLElement).blur()}
                      error={!isValidRange(values[key])}
                      slotProps={{
                        htmlInput: { min: 0, max: 100, step: 'any', 'aria-label': `${label}, ${c}` },
                        input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                      }}
                    />
                  ) : (
                    <Box key={c}>
                      <Typography variant="body2" color="text.secondary">
                        {name}
                      </Typography>
                      <Typography variant="h4" component="div">
                        {initial[key][c]}%
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
              {!saved.assumptions && (
                <Typography variant="body2" sx={{ mt: 1 }}>
                  {EVIDENCE[key].map((s, i) => (
                    <span key={s.url}>
                      {i > 0 && ' · '}
                      <Link href={s.url} target="_blank" rel="noreferrer">
                        {s.label}
                      </Link>
                    </span>
                  ))}
                </Typography>
              )}
            </Box>
          ))}
        </Box>
        {canEdit && !isValid && (
          <Typography color="error" variant="body2" sx={{ mt: 1.5 }}>
            Use 0 to 100, with low, expected and high in this order.
          </Typography>
        )}
        <Typography variant="body2" sx={{ mt: 2.5, fontWeight: 700 }}>
          {saved.approvedAt
            ? `Approved by ${saved.approvedBy} on ${new Date(saved.approvedAt).toLocaleDateString('en-GB', { dateStyle: 'long' })}`
            : 'Draft: a Project Admin has not approved these percentages yet.'}
        </Typography>
        {canEdit && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 1.5, mt: 1.5 }}>
            {isDirty && (
              <Button variant="outlined" disabled={!isValid || mutation.isPending} onClick={() => mutation.mutate({ approved: false })}>
                Save as draft
              </Button>
            )}
            {saved.approvedAt && !isDirty ? (
              <Button variant="outlined" disabled={mutation.isPending} onClick={() => mutation.mutate({ approved: false })}>
                Withdraw approval
              </Button>
            ) : (
              <Button variant="outlined" disabled={!isValid || mutation.isPending} onClick={() => mutation.mutate({ approved: true })}>
                {isDirty ? 'Save and approve' : 'Approve percentages'}
              </Button>
            )}
            {!isDefault(values) && (
              <Button onClick={() => setDraft(percentDraft(DEFAULT_ASSUMPTIONS))}>Use the published ones</Button>
            )}
          </Box>
        )}
        {mutation.isError && (
          <Alert severity="error" sx={{ mt: 1.5 }}>
            {mutation.error.message}
          </Alert>
        )}
      </Box>
    </SectionCard>
  );
}
