import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  GapDto,
  UpdateValueInputsDto,
  QuestionnaireDto,
  ValueAssumptionsDto,
  ValueCaseDto,
  ValueEffect,
  ValueRangeDto,
} from '@anlet/shared';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import InputAdornment from '@mui/material/InputAdornment';
import Link from '@mui/material/Link';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { questionnaireApi } from '../api/questionnaireApi';
import { organizationGapQuery } from '../api/targetsApi';
import { valueApi } from '../api/valueApi';
import { useViewParam } from '../lib/useViewParam';
import { useAuth } from '../context/AuthContext';
import {
  calculateValue,
  EFFECTS,
  formatMoney,
  formatNumber,
  formatRange,
  isValidRange,
  ownOnly,
  publishedShare,
  STEPS,
  type ValuePart,
  type ValueResult,
} from '../lib/value';
import { formErrors, LEVEL_NAMES, STEP_FIELDS, toForm, toInputs, type ValueForm } from '../lib/valueForm';
import { ValueCosts } from './ValueCosts';
import { ValueImport } from './ValueImport';
import { ValueNumbers } from './ValueNumbers';
import { InnerTabs } from './PageTabs';
import { LevelPicker } from './LevelPicker';
import { LevelIndicators, LevelValues } from './LevelValues';
import { InlineLoading } from './Loading';
import { SectionCard } from './SectionCard';

// The Value sub-page of the dashboards (PRE_CONSULTANT_PLAN.md M3): type the client's numbers and
// see at once what the target level is worth. Money, so never shown to Normal Users.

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
  const questionnaireQuery = useQuery({
    queryKey: ['questionnaire', questionnaireCode],
    queryFn: () => questionnaireApi.get(questionnaireCode),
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

  if (valueQuery.isError || gapQuery.isError || questionnaireQuery.isError) return <Alert severity="error">The value page couldn&apos;t be loaded.</Alert>;
  return (
    <>
      {picker}
      {valueQuery.data && gapQuery.data && questionnaireQuery.data ? (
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
          gap={gapQuery.data.gap}
          questionnaire={questionnaireQuery.data}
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
  gap,
  questionnaire,
}: {
  organizationId: string;
  questionnaireCode: string;
  projectId?: string | null;
  opCoId: string | null;
  queryKey: (string | null)[];
  saved: ValueCaseDto;
  today: number | null;
  officialTarget: number | null;
  gap: GapDto | null;
  questionnaire: QuestionnaireDto;
}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canSetPercentages = user?.role === 'PROJECT_ADMIN' || user?.role === 'ADMIN';
  const [form, setForm] = useState(() => toForm(saved.inputs, saved.currency, questionnaire.networkType));
  const [otherStart, setOtherStart] = useState<number | null>(null);
  const [otherTarget, setOtherTarget] = useState<number | null>(null);

  const [part, setPart] = useViewParam('part');

  const start = today ?? otherStart;
  const target = otherTarget ?? officialTarget;
  const own = saved.assumptions;
  const { currency } = form;
  const inputs = toInputs(form);
  const result = calculateValue(inputs, own, start, target);
  const errors = formErrors(form);
  const serialize = (f: ValueForm) => JSON.stringify([f.currency, toInputs(f), Object.keys(formErrors(f))]);
  const savedForm = toForm(saved.inputs, saved.currency, questionnaire.networkType);
  const isDirty = serialize(form) !== serialize(savedForm);
  // Numbers and Costs are saved together; the tabs show which of them has changes.
  const costPart = (f: ValueForm) => {
    const { costItems, revenueItems, oneTimeCost, runningCost, hoursToBudget } = toInputs(f);
    return JSON.stringify([costItems, revenueItems, oneTimeCost, runningCost, hoursToBudget]);
  };
  const costsDirty = isDirty && costPart(form) !== costPart(savedForm);
  const numbersDirty = isDirty && serialize({ ...form, costItems: [], revenueItems: [] }) !== serialize({ ...savedForm, costItems: [], revenueItems: [] });

  const saveMutation = useMutation({
    mutationFn: (data: Pick<UpdateValueInputsDto, 'inputs' | 'currency'>) =>
      valueApi.updateInputs(organizationId, projectId, { questionnaireCode, opCoId, ...data }),
    onSuccess: (data) => queryClient.setQueryData(queryKey, data),
  });
  const save = (next: ValueForm, done?: () => void) =>
    saveMutation.mutate(
      { inputs: toInputs(next), currency: next.currency },
      {
        onSuccess: () => {
          setForm(next);
          done?.();
        },
      },
    );

  const money = (v: number) => formatMoney(v, currency);
  // Without a percentage to apply there is no figure, which is not the same as a value of 0.
  const noFigure =
    start == null || target == null
      ? 'Choose both levels first'
      : target <= start
        ? 'Target already reached'
        : 'No published figure for this target';
  const partTile = (title: string, part: ValuePart | null, missing: string) => (
    <Result
      title={title}
      range={part?.costSaved ?? null}
      format={money}
      detail={part?.costToday != null && `Today ${money(part.costToday)}`}
      missing={part?.costToday == null ? missing : noFigure}
    />
  );
  const onlyPart = result.office?.costSaved == null ? 'Field team only' : result.field?.costSaved == null ? 'Teams only' : null;
  const teamNames = inputs.teams.length <= 2 ? inputs.teams.map((t) => t.name).join(' and ') : 'NOC and expert teams';
  const estimateCount = inputs.estimates.length;

  const resultPage = (
      <SectionCard centered title="What is the target worth?" collapsible={false}>
        <Box sx={{ textAlign: 'center', mb: 2.5 }}>
          <Chip label="Pilot" color="primary" sx={{ fontWeight: 700 }} />
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: { xs: 2, sm: 5 }, mb: 3, textAlign: 'center' }}>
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

        <Box
          sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(6, minmax(0, 1fr))' }, gap: 1.5, mb: 3 }}
          aria-live="polite"
        >
          <Result
            main
            title="Budget savings"
            range={result.budgetSaved}
            format={money}
            detail={result.hoursInBudget ? `${money(result.hoursInBudget.expected)} of it from freed hours` : 'Tools, contracts, penalties'}
            missing="Enter tools and contracts under Costs"
          />
          <Result
            main
            title="Freed capacity"
            range={result.capacity}
            format={money}
            detail={`${onlyPart ? `${onlyPart}. ` : ''}Working time for other tasks`}
            missing={result.costToday == null ? 'Enter the client’s numbers' : noFigure}
          />
          <Result
            main
            title="Growth potential"
            range={result.growth == null ? null : { low: result.growth, expected: result.growth, high: result.growth }}
            format={money}
            detail="New revenue, not a saving"
            missing="Enter new revenue under Costs"
          />
          <Typography variant="body2" color="text.secondary" sx={{ gridColumn: '1 / -1', textAlign: 'center' }}>
            All per year. The three are different kinds of value, so we don&apos;t add them up.
          </Typography>
          <Result
            half
            title="Net budget saving per year"
            range={result.netPerYear}
            format={money}
            detail={inputs.runningCost == null ? 'New running cost not given yet' : `After ${money(inputs.runningCost)} new running cost`}
            missing="Needs the budget savings"
          />
          <Result
            half
            title="Payback time"
            range={result.paybackYears == null ? null : { low: result.paybackYears, expected: result.paybackYears, high: result.paybackYears }}
            format={formatYears}
            detail={`${inputs.oneTimeCost != null ? `For ${money(inputs.oneTimeCost)} one-time cost` : ''}${
              result.paybackWithCapacity != null ? `. With freed capacity: ${formatYears(result.paybackWithCapacity)}` : ''
            }`}
            missing={
              inputs.oneTimeCost == null
                ? 'Needs the one-time cost under Costs'
                : result.netPerYear == null
                  ? 'Needs the budget savings'
                  : 'The budget savings alone don’t pay it back'
            }
          />
          <Typography component="h3" variant="subtitle1" sx={{ gridColumn: '1 / -1', textAlign: 'center', mt: 1.5 }}>
            Value of the freed working time
          </Typography>
          {partTile(teamNames, result.office, 'Needs the numbers of the teams')}
          {partTile('Field team', result.field, 'Needs the field numbers')}
          <Result
            fillsRow
            title="Working hours set free"
            range={result.hoursSaved}
            format={formatNumber}
            detail="The same saving, in hours"
            missing={result.office || result.field ? noFigure : 'Needs tickets and time'}
          />
          <Typography component="h3" variant="subtitle1" sx={{ gridColumn: '1 / -1', textAlign: 'center', mt: 1.5 }}>
            For the customers
          </Typography>
          <Result
            title="Average repair time"
            range={result.repairHours}
            format={(v) => `${formatNumber(v)} h`}
            detail={inputs.repairHours != null && `Today ${formatNumber(inputs.repairHours)} h`}
            missing={inputs.repairHours == null ? 'Needs the repair time' : noFigure}
          />
          <Result
            title="Minutes without service"
            range={result.outageMinutes}
            format={formatNumber}
            detail={inputs.outageMinutes != null && `Today ${formatNumber(inputs.outageMinutes)} per customer`}
            missing={inputs.outageMinutes == null ? 'Needs the minutes today' : noFigure}
          />
          <Result
            fillsRow
            title="Revenue protected"
            range={result.revenueProtected}
            format={money}
            detail={result.revenueAtRiskToday != null && `Today ${money(result.revenueAtRiskToday)} at risk`}
            missing={result.revenueAtRiskToday == null ? 'Needs minutes, customers and revenue' : noFigure}
          />
          <Box sx={{ gridColumn: '1 / -1', textAlign: 'center' }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {saved.approvedAt ? 'Percentages approved' : 'Draft: percentages not approved yet'}
            </Typography>
            {estimateCount > 0 && (
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {estimateCount === 1 ? '1 of the numbers is an estimate' : `${estimateCount} of the numbers are estimates`}
              </Typography>
            )}
            {result.incomplete.length > 0 && (
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                Not counted yet, numbers missing: {result.incomplete.join(', ')}
              </Typography>
            )}
            <ShareNote start={start} target={target} own={own} isTryingOut={otherTarget != null && otherTarget !== officialTarget} />
          </Box>
        </Box>

        {result.costToday == null && result.budgetSaved == null && (
          <Box sx={{ textAlign: 'center' }}>
            <Button variant="contained" onClick={() => setPart('numbers')}>
              Enter the client&apos;s numbers
            </Button>
          </Box>
        )}
      </SectionCard>
  );

  const saveError = saveMutation.isError ? saveMutation.error.message : null;

  return (
    <InnerTabs
      label="Parts of the value"
      value={part}
      onChange={setPart}
      tabs={[
        { key: 'result', label: 'Result', content: resultPage },
        {
          key: 'numbers',
          label: numbersDirty ? 'Numbers (not saved)' : 'Numbers',
          content: (
            <ValueNumbers
              form={form}
              onChange={setForm}
              errors={errors}
              isDirty={isDirty}
              isSaving={saveMutation.isPending}
              saveError={saveError}
              onSave={() => save(form)}
              summary={
                <>
                  Value of the freed working time per year:{' '}
                  <strong>
                    {result.costSaved ? money(result.costSaved.expected) : result.costToday == null ? 'enter numbers to see it' : noFigure}
                  </strong>
                </>
              }
            />
          ),
        },
        {
          key: 'costs',
          label: costsDirty ? 'Costs (not saved)' : 'Costs',
          content: (
            <ValueCosts
              form={form}
              onChange={setForm}
              errors={errors}
              isDirty={isDirty}
              isSaving={saveMutation.isPending}
              saveError={saveError}
              onSave={() => save(form)}
              savedPerItem={Object.fromEntries(result.items.map((i) => [i.id, i.saved]))}
              revenuePerItem={result.revenuePerItem}
              money={money}
            />
          ),
        },
        {
          key: 'import',
          label: 'Import',
          content: (
            <ValueImport form={form} assessment={questionnaire.name} onUse={save} isSaving={saveMutation.isPending} saveError={saveError} />
          ),
        },
        {
          key: 'steps',
          label: 'Savings',
          content: (
            <Savings
              result={result}
              inputs={inputs}
              money={money}
              gap={gap}
              questionnaire={questionnaire}
              target={target}
              missing={result.costToday == null ? 'Enter the client’s numbers first.' : `${noFigure}.`}
            />
          ),
        },
        {
          key: 'calculation',
          label: 'Calculation',
          content: (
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
          ),
        },
        {
          key: 'levels',
          label: 'Levels',
          content: (
            <>
              <LevelValues today={start} target={target} />
              <LevelIndicators indicators={questionnaire.effectivenessIndicators} target={target} />
            </>
          ),
        },
      ]}
    />
  );
}

function ShareNote({
  start,
  target,
  own,
  isTryingOut,
}: {
  start: number | null;
  target: number | null;
  own: ValueAssumptionsDto | null;
  isTryingOut: boolean;
}) {
  if (start == null || target == null || target <= start) return null;
  const share = publishedShare(start, target);
  const notes: string[] = [];
  if (share === 0)
    notes.push('We use published results only for the step from level 3 to 4. For this target, a Project Admin can enter own percentages under Calculation.');
  else if (start < 3)
    notes.push('Published results are counted only for the step from level 3 to 4. Getting to level 3 brings more, but there are no reliable figures for it.');
  else if (share < 1)
    notes.push(`You are already part of the way from level 3 to 4, so ${Math.round(share * 100)}% of the published effect is counted.`);
  if (own && isTryingOut) notes.push('Own percentages stay the same for every target you try out.');
  return notes.map((text) => (
    <Typography key={text} variant="body2" color="text.secondary">
      {text}
    </Typography>
  ));
}

interface BarRow {
  key: string;
  label: string;
  note?: string | null;
  value: number | null;
  /** Shown instead of a value. */
  empty: string;
}

/** One bar per row, all on the same scale. */
function Bars({ label, rows, format }: { label: string; rows: BarRow[]; format: (value: number) => string }) {
  const biggest = Math.max(0, ...rows.map((r) => r.value ?? 0));
  return (
    <Box role="table" aria-label={label} sx={{ maxWidth: 900, mx: 'auto' }}>
      {rows.map((r) => (
        <Box
          role="row"
          key={r.key}
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', sm: 'minmax(0, 260px) minmax(0, 1fr) 190px' },
            alignItems: 'center',
            columnGap: 2,
            rowGap: 0.5,
            py: 1.25,
            borderBottom: '1px solid #ebe4e8',
          }}
        >
          <Box role="cell" sx={{ overflowWrap: 'anywhere' }}>
            <Typography sx={{ fontWeight: 700 }}>{r.label}</Typography>
            {r.note && (
              <Typography variant="body2" color="text.secondary">
                {r.note}
              </Typography>
            )}
          </Box>
          <Box role="cell" aria-hidden sx={{ order: { xs: 3, sm: 0 }, gridColumn: { xs: '1 / -1', sm: 'auto' } }}>
            {r.value != null && biggest > 0 && (
              <Box
                sx={{ height: 16, borderRadius: '0 4px 4px 0', bgcolor: 'primary.main', width: `${(Math.max(0, r.value) / biggest) * 100}%`, minWidth: r.value > 0 ? 2 : 0 }}
              />
            )}
          </Box>
          <Typography role="cell" sx={{ textAlign: 'center', fontWeight: r.value != null ? 700 : 400 }}>
            {r.value != null ? format(r.value) : r.empty}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

/** Where the saving comes from: per team, per step of a fault, and where tickets wait. */
function Savings({
  result,
  inputs,
  money,
  gap,
  questionnaire,
  target,
  missing,
}: {
  result: ValueResult;
  inputs: UpdateValueInputsDto['inputs'];
  money: (value: number) => string;
  gap: GapDto | null;
  questionnaire: QuestionnaireDto;
  target: number | null;
  /** Shown instead of the bars while there is nothing to show. */
  missing: string;
}) {
  const levelNote = (numbers: number[]) => {
    const levels = numbers.flatMap((n) => {
      const id = questionnaire.questions[n - 1]?.id;
      return gap?.questions.find((q) => q.questionId === id)?.todayLevel ?? [];
    });
    return levels.length ? `Level today ${(levels.reduce((a, b) => a + b, 0) / levels.length).toFixed(2)}` : null;
  };
  const saved = (part: ValuePart | null | undefined) => part?.costSaved?.expected ?? null;
  const teams: BarRow[] = [
    ...result.teams.map((t, i) => ({
      key: t.id,
      label: t.name,
      note: `Support ${LEVEL_NAMES[inputs.teams[i]!.level].toLowerCase()}`,
      value: saved(t.part),
      empty: 'No figure yet',
    })),
    { key: 'field', label: 'Field team', value: saved(result.field), empty: 'No figure yet' },
  ];
  const steps: BarRow[] = STEPS.map((s) => ({
    key: s.key,
    label: s.label,
    note: levelNote(s.questions),
    value: s.key === 'prevent' ? null : saved(s.key === 'visit' ? result.field : result.steps[s.key]),
    empty: s.key === 'prevent' ? 'Included in the other steps' : 'No figure yet',
  }));
  if (result.unsplit) steps.push({ key: 'unsplit', label: 'Not split by step', value: saved(result.unsplit), empty: 'No figure yet' });
  const waiting: BarRow[] = [
    ...inputs.teams.map((t) => ({ key: t.id, label: t.name, value: t.waitingHours, empty: 'Not given' })),
    { key: 'field', label: 'Field team', value: inputs.fieldWaitingHours, empty: 'Not given' },
  ];
  const hasSteps = Object.keys(result.steps).length > 0;
  const costs: BarRow[] = result.items.filter((i) => i.saved != null).map((i) => ({ key: i.id, label: i.name, value: i.saved, empty: '' }));
  if (result.hoursInBudget) costs.push({ key: 'hours', label: 'Freed hours that lower the budget', value: result.hoursInBudget.expected, empty: '' });
  return (
    <>
      {costs.length > 0 && (
        <SectionCard centered title="Which costs go down?" collapsible={false}>
          <Bars label="Budget saving per cost" rows={costs} format={money} />
          {costs.some((c) => c.value! < 0) && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: 'center' }}>
              A minus means that this cost goes up.
            </Typography>
          )}
        </SectionCard>
      )}
      <SectionCard centered title="Which team gets the most time back?" collapsible={false}>
        {result.costSaved ? (
          <>
            <Bars label="Saving per team" rows={teams} format={money} />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: 'center' }}>
              Value of the working time per year at level {target}.{!hasSteps && ' To see it per step as well, choose “Every step” under Numbers.'}
            </Typography>
          </>
        ) : (
          <Typography sx={{ textAlign: 'center' }}>{missing}</Typography>
        )}
      </SectionCard>
      {result.costSaved && hasSteps && (
        <SectionCard centered title="Which step frees the most time?" collapsible={false}>
          <Bars label="Saving per step" rows={steps} format={money} />
        </SectionCard>
      )}
      {waiting.some((w) => w.value != null) && (
        <SectionCard centered title="Where do tickets wait?" collapsible={false}>
          <Bars label="Waiting time per ticket" rows={waiting} format={(v) => `${formatNumber(v)} h`} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: 'center' }}>
            Per ticket that reaches the team. Waiting costs no work, so it is not part of the saving. It makes the repair longer and can break
            the SLA.
          </Typography>
        </SectionCard>
      )}
    </>
  );
}

function Result({
  title,
  range,
  format,
  detail,
  missing,
  main = false,
  half = false,
  fillsRow = false,
}: {
  title: string;
  range: ValueRangeDto | null;
  format: (value: number) => string;
  detail: ReactNode;
  missing: string;
  /** One of the three kinds of value. */
  main?: boolean;
  half?: boolean;
  /** The odd one out in the two columns of a phone. */
  fillsRow?: boolean;
}) {
  return (
    <Box
      sx={{
        gridColumn: main ? { xs: '1 / -1', md: 'span 2' } : { xs: fillsRow ? '1 / -1' : 'auto', md: half ? 'span 3' : 'span 2' },
        borderRadius: 1.5,
        px: 1,
        py: 2,
        textAlign: 'center',
        bgcolor: main ? 'primary.main' : '#faf6f8',
        color: main ? '#fff' : 'text.primary',
        overflowWrap: 'anywhere',
      }}
    >
      <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
      {range ? (
        <>
          <Typography variant={main ? 'h3' : 'h4'} component="div" sx={{ my: 0.5 }}>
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

const formatYears = (years: number) =>
  years < 1 ? `${Math.max(1, Math.round(years * 12))} months` : `${years.toFixed(1)} years`;

const COLUMNS = ['low', 'expected', 'high'] as const;
type RangeText = Record<(typeof COLUMNS)[number], string>;
const EMPTY_RANGE: RangeText = { low: '', expected: '', high: '' };
const LEVEL_FIELDS = ([1, 2, 3] as const).map((level) => ({
  key: `level${level}` as ValueEffect,
  label: `Support ${LEVEL_NAMES[level].toLowerCase()}, ${['NOC', 'domain team', 'specialists or vendor'][level - 1]}`,
}));
const DETAIL_FIELDS: { key: ValueEffect; label: string }[] = [...LEVEL_FIELDS, ...STEP_FIELDS];
const EFFECT_KEYS: ValueEffect[] = [...EFFECTS.map((e) => e.key), ...DETAIL_FIELDS.map((f) => f.key)];

const toPercentDraft = (own: ValueAssumptionsDto | null) =>
  Object.fromEntries(
    EFFECT_KEYS.map((key) => {
      const r = own?.[key] ?? EFFECTS.find((e) => e.key === key)?.published;
      return [key, r ? { low: `${r.low}`, expected: `${r.expected}`, high: `${r.high}` } : EMPTY_RANGE];
    }),
  ) as Record<ValueEffect, RangeText>;
const isEmpty = (r: RangeText) => COLUMNS.every((c) => r[c].trim() === '');
const toRange = (r: RangeText) =>
  Object.fromEntries(COLUMNS.map((c) => [c, r[c].trim() === '' ? NaN : Number(r[c])])) as unknown as ValueRangeDto;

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
  const initial = toPercentDraft(saved.assumptions);
  const [draft, setDraft] = useState(initial);
  const [showDetails, setShowDetails] = useState(DETAIL_FIELDS.some((f) => saved.assumptions?.[f.key]));
  const filled = EFFECT_KEYS.filter((k) => !isEmpty(draft[k]));
  // An emptied row falls back to the published figure, if there is one.
  const values = ownOnly(Object.fromEntries(filled.map((k) => [k, toRange(draft[k])])));
  const isValid = filled.every((k) => isValidRange(toRange(draft[k])));
  const isDirty = EFFECT_KEYS.some((k) => COLUMNS.some((c) => draft[k][c].trim() !== initial[k][c]));
  const mutation = useMutation({ mutationFn: ({ approved }: { approved: boolean }) => save(values, approved) });

  const row = (key: ValueEffect, label: string, fallback: string) => (
    <>
      <Typography sx={{ fontWeight: 700, mb: 1 }}>
        {label}
        {saved.assumptions?.[key] && ' (own percentages)'}
      </Typography>
      {canEdit ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.25, maxWidth: 480, mx: 'auto' }}>
          {COLUMNS.map((c) => (
            <TextField
              key={c}
              label={c[0]!.toUpperCase() + c.slice(1)}
              type="number"
              value={draft[key][c]}
              onChange={(e) => setDraft((d) => ({ ...d, [key]: { ...d[key], [c]: e.target.value } }))}
              onWheel={(e) => (e.target as HTMLElement).blur()}
              error={!isEmpty(draft[key]) && !isValidRange(toRange(draft[key]))}
              slotProps={{
                htmlInput: { min: 0, max: 100, step: 'any', 'aria-label': `${label}, ${c}` },
                input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
              }}
            />
          ))}
        </Box>
      ) : isEmpty(initial[key]) ? (
        <Typography>{fallback}</Typography>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.25, maxWidth: 480, mx: 'auto' }}>
          {COLUMNS.map((c) => (
            <Box key={c}>
              <Typography variant="body2" color="text.secondary">
                {c[0]!.toUpperCase() + c.slice(1)}
              </Typography>
              <Typography variant="h4" component="div">
                {initial[key][c]}%
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    </>
  );

  return (
    <SectionCard centered title="How is this calculated?" collapseKey="value:How is this calculated?">
      <Box sx={{ maxWidth: 900, mx: 'auto', textAlign: 'center' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1.5, mb: 2 }}>
          {[
            ['Each team', 'tickets that reach it × working minutes × cost per hour × less work'],
            ['Field team', 'visits × hours × cost per hour × fewer and shorter visits'],
            ['Budget savings', 'cost today − cost at the target, plus the freed hours that lower the budget'],
            ['Payback time', 'one-time cost ÷ (budget savings − new running cost)'],
            ['Growth potential', 'customers × monthly revenue × 12'],
            ['Revenue protected', 'customers × yearly revenue × share of the year without service × shorter repair time'],
          ].map(([title, formula]) => (
            <Box key={title} sx={{ bgcolor: '#faf6f8', borderRadius: 1.5, p: 1.75 }}>
              <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
              <Typography variant="body2">{formula}</Typography>
            </Box>
          ))}
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Our own calculation, based on the value formulas in{' '}
          <Link
            href="https://eantc.de/wp-content/uploads/2024/11/TMForum__Autonomous_networks_level_4_industry_blueprint_11_24__S01PLni.pdf"
            target="_blank"
            rel="noreferrer"
          >
            TM Forum&apos;s Level 4 blueprint
          </Link>{' '}
          (page 22). It is not an official TM Forum calculator.
        </Typography>
        <Typography component="h3" variant="subtitle1">
          Percentages used
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Published results are reported by the operators themselves, who rarely say where they started. We assume they describe the step
          from level 3 to 4. Own percentages count for the whole way from today to the target.
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, columnGap: 4, rowGap: 3 }}>
          {EFFECTS.map((e) => (
            <Box key={e.key}>
              {row(e.key, e.label, 'Not counted')}
              {e.note && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  {e.note}
                </Typography>
              )}
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                {e.sources.map((source, i) => (
                  <span key={source.label}>
                    {i > 0 && ' · '}
                    <Link href={source.url} target="_blank" rel="noreferrer">
                      {source.label}
                    </Link>
                  </span>
                ))}
              </Typography>
            </Box>
          ))}
        </Box>
        <Button onClick={() => setShowDetails((o) => !o)} aria-expanded={showDetails} sx={{ minHeight: 44, mt: 2 }}>
          {showDetails ? 'Hide teams and steps' : 'Percentages per team and step'}
        </Button>
        {showDetails && (
          <>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Without own percentages, all of them use “Less work in the teams”. A step&apos;s percentages win over a team&apos;s.
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, columnGap: 4, rowGap: 3 }}>
              {DETAIL_FIELDS.map((f) => (
                <Box key={f.key}>{row(f.key, f.label, 'Same as “Less work in the teams”')}</Box>
              ))}
            </Box>
          </>
        )}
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
            {values && <Button onClick={() => setDraft(toPercentDraft(null))}>Use the published ones</Button>}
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
