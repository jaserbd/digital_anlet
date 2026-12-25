import type { ValueAssumptionsDto, ValueEffect, ValueInputsDto, ValueRangeDto, ValueStep } from '@anlet/shared';

// Value calculator (PRE_CONSULTANT_PLAN.md M3): the client's numbers x the improvement a higher
// level brings. Pure, so it runs on every keystroke. The formulas follow TM Forum's Level 4
// blueprint (page 22); the evidence is in the M3 draft document.

/** The questionnaires with value content so far: the pilot, RAN Fault Management v2.0.0 and v3.0.1.
 * Listed by code, so a new version gets it only after someone has checked that it still fits. */
export const hasValueContent = (code: string) => ['RAN_FM_GB1059A', 'RAN_FM_GB1523A_V3'].includes(code);

const INFORM = 'https://inform.tmforum.org/research-and-analysis/';
const CHINA_MOBILE = `${INFORM}case-studies/china-mobile-achieves-level-4-an-in-network-operation-center-with-intelligent-agents/`;
const INDOSAT_2025 = `${INFORM}proofs-of-concept/level-4-autonomy-starts-with-showing-the-value/`;
const INDOSAT_2026 = `${INFORM}proofs-of-concept/anl4-deployment-at-scale-is-limited-until-it-can-be-trusted`;
const INDOSAT_FIELD = `${INFORM}case-studies/ioh-automates-wireless-access-fault-resolution-with-agentic-ai`;
const TM_FORUM_CTO = 'https://rcrwireless.com/20260519/carriers/road-to-level-4-point-solutions-wall-to-wall-autonomy-tm-forum';

/** The effects, with published results for the step from level 3 to 4 in percent (null = none that
 * fits). "x% more efficient" is converted: 20% more work done = 17% less time for the same work.
 * "Office" is all work without a site visit, in every team. Its figures are totals of a whole
 * operation centre, so they already contain faults that are prevented or solved by the system;
 * that is why those are not counted a second time. */
export const EFFECTS: {
  key: 'officeTime' | 'forwarding' | 'fieldTime' | 'siteVisits' | 'repairTime';
  label: string;
  published: ValueRangeDto | null;
  note?: string;
  sources: { label: string; url: string }[];
}[] = [
  {
    key: 'officeTime',
    label: 'Less work in the teams',
    published: { low: 17, expected: 23, high: 30 },
    note: 'Whole operation centres, not only RAN and not split by team, so every team gets the same. Includes faults that are prevented or solved by the system.',
    sources: [
      { label: 'Indosat, 20% more efficient', url: INDOSAT_2025 },
      { label: 'Indosat, 30% more efficient', url: INDOSAT_2026 },
      { label: 'China Mobile, 30% less staff time', url: CHINA_MOBILE },
    ],
  },
  {
    key: 'forwarding',
    label: 'Fewer tickets forwarded by the NOC',
    published: null,
    note: 'No published figure, so nothing is counted until a Project Admin enters one. The teams after the NOC count this or “Less work in the teams”, whichever is larger, never both.',
    sources: [],
  },
  {
    key: 'fieldTime',
    label: 'Less field time per visit',
    published: { low: 17, expected: 20, high: 23 },
    sources: [{ label: 'Indosat, 20-30% more productive', url: INDOSAT_FIELD }],
  },
  {
    key: 'siteVisits',
    label: 'Fewer site visits',
    published: null,
    note: 'No published figure for site visits, so nothing is counted until a Project Admin enters one. For orientation, tickets and incidents in general:',
    sources: [
      { label: 'TM Forum, 15% fewer tickets', url: TM_FORUM_CTO },
      { label: 'Indosat, 19% fewer incidents', url: INDOSAT_2026 },
    ],
  },
  {
    key: 'repairTime',
    label: 'Shorter repair time',
    published: { low: 15, expected: 20, high: 27 },
    sources: [
      { label: 'Indosat, 15%', url: INDOSAT_2025 },
      { label: 'Indosat, 20%', url: INDOSAT_2026 },
      { label: 'China Mobile, 27%', url: CHINA_MOBILE },
    ],
  },
];

/** A fault from start to finish. `questions`: numbers of the RAN questions that measure the step. */
export const STEPS: { key: ValueStep | 'prevent' | 'visit'; label: string; minutesLabel?: string; questions: number[] }[] = [
  { key: 'detect', label: 'Detect', minutesLabel: 'Detect and check alarms', questions: [2] },
  { key: 'prevent', label: 'Prevent', questions: [3] },
  { key: 'assign', label: 'Create and assign the ticket', minutesLabel: 'Create and assign the ticket', questions: [4] },
  { key: 'analyse', label: 'Find the root cause', minutesLabel: 'Find the root cause', questions: [5] },
  { key: 'decide', label: 'Choose the solution', minutesLabel: 'Choose the solution', questions: [6, 7] },
  { key: 'repair', label: 'Repair remotely', minutesLabel: 'Repair remotely', questions: [8] },
  { key: 'visit', label: 'Visit the site', questions: [8] },
  { key: 'close', label: 'Check and close', minutesLabel: 'Check and close', questions: [] },
];
export const OFFICE_STEPS: ValueStep[] = ['detect', 'assign', 'analyse', 'decide', 'repair', 'close'];

export const LEVEL_VALUES = [
  {
    level: 1,
    operations: 'Slow, and depends on a few experts',
    customers: 'Often notice a fault before it is repaired',
    cost: 'Grows with the number of faults',
  },
  {
    level: 2,
    operations: 'Known faults are handled faster, new ones still need experts',
    customers: 'Shorter interruptions for common faults',
    cost: 'Less routine work',
  },
  {
    level: 3,
    operations: 'Faster diagnosis and better prepared site visits',
    customers: 'Shorter interruptions, some faults prevented',
    cost: 'Less working time per fault',
  },
  {
    level: 4,
    operations: 'Ideally one visit per site fault, people supervise',
    customers: 'Many faults are solved before they notice',
    cost: 'Fewer hours per fault, staff free for other work',
  },
];

/** How much of the published percentages applies: they describe the step from 3 to 4 only, so they
 * count in proportion to the part of that step still ahead. */
export function publishedShare(today: number, target: number): number {
  return target <= today ? 0 : Math.min(1, Math.max(0, Math.min(4, target) - Math.max(3, today)));
}

const map = (r: ValueRangeDto, f: (value: number) => number): ValueRangeDto => ({
  low: f(r.low),
  expected: f(r.expected),
  high: f(r.high),
});
const combine = (a: ValueRangeDto, b: ValueRangeDto, f: (a: number, b: number) => number): ValueRangeDto => ({
  low: f(a.low, b.low),
  expected: f(a.expected, b.expected),
  high: f(a.high, b.high),
});
const add = (a: ValueRangeDto | null, b: ValueRangeDto | null) => (a && b ? combine(a, b, (x, y) => x + y) : (a ?? b));

/** The percentages in force between two levels. Own ones describe the client's whole way to the
 * target. Null = nothing to count: no figure, or the target is reached. */
export function effectOf(key: ValueEffect, own: ValueAssumptionsDto | null, today: number, target: number): ValueRangeDto | null {
  if (target <= today) return null;
  if (own?.[key]) return own[key];
  const effect = EFFECTS.find((e) => e.key === key);
  if (!effect) return effectOf('officeTime', own, today, target);
  const share = publishedShare(today, target);
  return effect.published && share > 0 ? map(effect.published, (p) => p * share) : null;
}

export interface ValuePart {
  hoursToday: number;
  /** Null without a cost per hour. */
  costToday: number | null;
  /** Null = no percentage to apply. */
  hoursSaved: ValueRangeDto | null;
  costSaved: ValueRangeDto | null;
}

export interface TeamResult {
  id: string;
  name: string;
  /** Null while a number it needs is missing. */
  part: ValuePart | null;
}

export interface ValueResult {
  /** All teams together without site visits, as far as known. */
  office: ValuePart | null;
  teams: TeamResult[];
  field: ValuePart | null;
  steps: Partial<Record<ValueStep, ValuePart>>;
  /** Work of teams that gave only their total although others are split by step. */
  unsplit: ValuePart | null;
  /** Teams that have some numbers but not enough to count their cost. */
  incomplete: string[];
  /** Office and field together, as far as known. */
  costToday: number | null;
  costSaved: ValueRangeDto | null;
  hoursSaved: ValueRangeDto | null;
  /** What is left at the target; "low" belongs to the low percentage, so it is the largest. */
  repairHours: ValueRangeDto | null;
  outageMinutes: ValueRangeDto | null;
  revenueAtRiskToday: number | null;
  revenueProtected: ValueRangeDto | null;
  /** Lower cost per item; null while one of its two costs is missing. */
  items: { id: string; name: string; saved: number | null }[];
  /** Money that really leaves the budget: the items, and the agreed part of the freed hours. */
  budgetSaved: ValueRangeDto | null;
  /** The part of `costSaved` that is in `budgetSaved`. */
  hoursInBudget: ValueRangeDto | null;
  /** The rest of `costSaved`: people have time for other work. */
  capacity: ValueRangeDto | null;
  /** `budgetSaved` minus the yearly cost of the new solution. */
  netPerYear: ValueRangeDto | null;
  /** Null without a one-time cost, or when it is never paid back. */
  paybackYears: number | null;
  /** The same if the freed capacity counted as money too. */
  paybackWithCapacity: number | null;
  revenuePerItem: Record<string, number | null>;
  /** Yearly revenue of new or kept customers. Never part of a saving. */
  growth: number | null;
}

const MINUTES_PER_YEAR = 365 * 24 * 60;

const product = (...factors: (number | null)[]): number | null =>
  factors.reduce<number | null>((total, f) => (total == null || f == null ? null : total * f), 1);

function part(hoursToday: number | null, costPerHour: number | null, effect: ValueRangeDto | null): ValuePart | null {
  if (hoursToday == null) return null;
  const hoursSaved = effect && map(effect, (p) => (hoursToday * p) / 100);
  return {
    hoursToday,
    costToday: product(hoursToday, costPerHour),
    hoursSaved,
    costSaved: hoursSaved && costPerHour != null ? map(hoursSaved, (h) => h * costPerHour) : null,
  };
}

const sumParts = (parts: ValuePart[]): ValuePart | null =>
  parts.length === 0
    ? null
    : parts.reduce((a, b) => ({
        hoursToday: a.hoursToday + b.hoursToday,
        costToday: a.costToday == null && b.costToday == null ? null : (a.costToday ?? 0) + (b.costToday ?? 0),
        hoursSaved: add(a.hoursSaved, b.hoursSaved),
        costSaved: add(a.costSaved, b.costSaved),
      }));

export function calculateValue(
  inputs: ValueInputsDto,
  own: ValueAssumptionsDto | null,
  today: number | null,
  target: number | null,
): ValueResult {
  const effect = (key: ValueEffect) => (today == null || target == null ? null : effectOf(key, own, today, target));
  /** A step's own percentages win over the team level's, those over the general ones. */
  const teamEffect = (level: 1 | 2 | 3, step?: ValueStep) => {
    const less = step && own?.[step] ? effect(step) : effect(`level${level}`);
    const forwarded = level > 1 ? effect('forwarding') : null;
    // Both describe the team's total time, so adding them would count the same tickets twice.
    return less && forwarded ? combine(less, forwarded, Math.max) : (less ?? forwarded);
  };

  const steps: ValueResult['steps'] = {};
  const unsplit: ValuePart[] = [];
  const teams: TeamResult[] = inputs.teams.map((team) => {
    const work = (minutes: number | null, step?: ValueStep) =>
      part(
        product(inputs.faultTickets, team.ticketShare == null ? null : team.ticketShare / 100, minutes == null ? null : minutes / 60),
        team.costPerHour,
        teamEffect(team.level, step),
      );
    const split = inputs.detailed && OFFICE_STEPS.some((step) => team.stepMinutes[step] != null);
    if (!split) {
      const total = work(team.minutes);
      if (inputs.detailed && total) unsplit.push(total);
      return { id: team.id, name: team.name, part: total };
    }
    const parts = OFFICE_STEPS.flatMap((step) => {
      const result = work(team.stepMinutes[step], step);
      if (!result) return [];
      steps[step] = steps[step] ? sumParts([steps[step], result])! : result;
      return [result];
    });
    return { id: team.id, name: team.name, part: sumParts(parts) };
  });
  const office = sumParts(teams.flatMap((t) => t.part ?? []));
  const incomplete = inputs.teams
    .filter((t, i) => teams[i]!.part?.costToday == null && [t.ticketShare, t.minutes, t.costPerHour, ...Object.values(t.stepMinutes)].some((n) => n != null))
    .map((t) => t.name);

  // Fewer visits, and less time for each one that is left.
  const [visits, time] = [effect('siteVisits'), effect('fieldTime')];
  const fieldEffect = visits && time ? combine(visits, time, (v, t) => 100 - ((100 - v) * (100 - t)) / 100) : (visits ?? time);
  const field = part(product(inputs.ticketsPerYear, inputs.fieldHoursPerTicket), inputs.costPerHour, fieldEffect);

  const repairTime = effect('repairTime');
  const left = (base: number | null) => (base == null || !repairTime ? null : map(repairTime, (p) => base * (1 - p / 100)));
  const revenueAtRiskToday = product(
    inputs.customers,
    inputs.monthlyRevenue,
    12,
    inputs.outageMinutes == null ? null : inputs.outageMinutes / MINUTES_PER_YEAR,
  );
  const costs = [office?.costToday, field?.costToday].filter((c) => c != null);
  const costSaved = add(office?.costSaved ?? null, field?.costSaved ?? null);

  const items = (inputs.costItems ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    saved: item.costToday == null || item.costAtTarget == null ? null : item.costToday - item.costAtTarget,
  }));
  const known = items.flatMap((item) => item.saved ?? []);
  const itemsSaved = known.length ? known.reduce((a, b) => a + b, 0) : null;
  const share = (inputs.hoursToBudget ?? 0) / 100;
  const hoursInBudget = costSaved && share > 0 ? map(costSaved, (v) => v * share) : null;
  const capacity = costSaved && map(costSaved, (v) => v * (1 - share));
  const budgetSaved = add(itemsSaved == null ? null : map({ low: 1, expected: 1, high: 1 }, () => itemsSaved), hoursInBudget);
  const netPerYear = budgetSaved && map(budgetSaved, (v) => v - (inputs.runningCost ?? 0));
  const payback = (perYear: number | undefined) =>
    inputs.oneTimeCost == null || perYear == null || perYear <= 0 ? null : inputs.oneTimeCost / perYear;
  const revenuePerItem = Object.fromEntries((inputs.revenueItems ?? []).map((r) => [r.id, product(r.customers, r.monthlyRevenue, 12)]));
  const revenues = Object.values(revenuePerItem).filter((v) => v != null);
  return {
    items,
    revenuePerItem,
    budgetSaved,
    hoursInBudget,
    capacity,
    netPerYear,
    paybackYears: payback(netPerYear?.expected),
    paybackWithCapacity: capacity ? payback((budgetSaved?.expected ?? 0) - (inputs.runningCost ?? 0) + capacity.expected) : null,
    growth: revenues.length ? revenues.reduce((a, b) => a + b, 0) : null,
    office,
    teams,
    field,
    steps,
    unsplit: sumParts(unsplit),
    incomplete,
    costToday: costs.length ? costs.reduce((a, b) => a + b, 0) : null,
    costSaved,
    hoursSaved: add(office?.hoursSaved ?? null, field?.hoursSaved ?? null),
    repairHours: left(inputs.repairHours),
    outageMinutes: left(inputs.outageMinutes),
    revenueAtRiskToday,
    revenueProtected: revenueAtRiskToday == null || !repairTime ? null : map(repairTime, (p) => (revenueAtRiskToday * p) / 100),
  };
}

/** Three significant digits: the percentages don't support more. */
export const formatNumber = (value: number) =>
  new Intl.NumberFormat('en-GB', { maximumSignificantDigits: 3 }).format(value);

export const formatMoney = (value: number, currency: string) =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumSignificantDigits: 3, minimumSignificantDigits: 1 }).format(value);

/** "17% to 23%" with the smaller number first, or one value when both look the same. */
export function formatRange(range: ValueRangeDto, format: (value: number) => string): string {
  const [from, to] = [Math.min(range.low, range.high), Math.max(range.low, range.high)].map(format) as [string, string];
  return from === to ? from : `${from} to ${to}`;
}

export const isValidRange = (r: ValueRangeDto) =>
  [r.low, r.expected, r.high].every((p) => Number.isFinite(p) && p >= 0 && p <= 100) && r.low <= r.expected && r.expected <= r.high;

/** Leaves out what equals the published figure, so it keeps following it. */
export function ownOnly(all: ValueAssumptionsDto): ValueAssumptionsDto | null {
  const own = Object.entries(all).filter(([key, r]) => {
    const published = EFFECTS.find((e) => e.key === key)?.published;
    return !published || r.low !== published.low || r.expected !== published.expected || r.high !== published.high;
  });
  return own.length ? (Object.fromEntries(own) as ValueAssumptionsDto) : null;
}
