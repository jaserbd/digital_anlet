import type { ValueAssumptionsDto, ValueInputsDto, ValueRangeDto } from '@anlet/shared';

// Value calculator (PRE_CONSULTANT_PLAN.md M3): the client's numbers x the improvement a higher
// level brings. Pure, so it runs on every keystroke. The formulas follow TM Forum's Level 4
// blueprint (page 22); the evidence is in the M3 draft document.

/** The questionnaires with value content so far: the pilot, RAN Fault Management v2.0.0 and v3.0.1.
 * Listed by code, so a new version gets it only after someone has checked that it still fits. */
export const hasValueContent = (code: string) => ['RAN_FM_GB1059A', 'RAN_FM_GB1523A_V3'].includes(code);

/** Published results for the step from level 3 to level 4, in percent. */
export const DEFAULT_ASSUMPTIONS: ValueAssumptionsDto = {
  repairTime: { low: 15, expected: 20, high: 27 },
  fieldTime: { low: 17, expected: 20, high: 23 },
};

export const EVIDENCE = {
  repairTime: [
    {
      label: 'China Mobile, 27%',
      url: 'https://inform.tmforum.org/research-and-analysis/case-studies/china-mobile-achieves-level-4-an-in-network-operation-center-with-intelligent-agents/',
    },
    {
      label: 'Indosat, 20%',
      url: 'https://inform.tmforum.org/research-and-analysis/proofs-of-concept/anl4-deployment-at-scale-is-limited-until-it-can-be-trusted',
    },
    {
      label: 'Indosat, 15%',
      url: 'https://inform.tmforum.org/research-and-analysis/proofs-of-concept/level-4-autonomy-starts-with-showing-the-value/',
    },
  ],
  fieldTime: [
    {
      label: 'Indosat, 20-30% more productivity',
      url: 'https://inform.tmforum.org/research-and-analysis/case-studies/ioh-automates-wireless-access-fault-resolution-with-agentic-ai',
    },
  ],
};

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
    cost: 'Less back-office time per fault',
  },
  {
    level: 4,
    operations: 'Ideally one visit per site fault, people supervise',
    customers: 'Many faults are solved before they notice',
    cost: 'Fewer hours per fault, staff free for other work',
  },
];

/** How much of the percentages applies. The published ones describe the step from 3 to 4 only, so
 * they count in proportion to the part of that step still ahead; a consultant's own percentages
 * describe this client's whole way to the target. */
export function appliedShare(today: number, target: number, ownPercentages: boolean): number {
  if (target <= today) return 0;
  if (ownPercentages) return 1;
  return Math.min(1, Math.max(0, Math.min(4, target) - Math.max(3, today)));
}

export interface ValueResult {
  /** Percent, after `appliedShare`. */
  repairTime: ValueRangeDto;
  fieldTime: ValueRangeDto;
  /** Null while one of the numbers it needs is missing. */
  fieldHoursToday: number | null;
  fieldCostToday: number | null;
  revenueAtRiskToday: number | null;
  hoursFreed: ValueRangeDto | null;
  fieldCostSaved: ValueRangeDto | null;
  revenueProtected: ValueRangeDto | null;
  /** What is left at the target; "low" belongs to the low percentage, so it is the largest. */
  repairHours: ValueRangeDto | null;
  outageMinutes: ValueRangeDto | null;
}

const MINUTES_PER_YEAR = 365 * 24 * 60;

const map = (r: ValueRangeDto, f: (percent: number) => number): ValueRangeDto => ({
  low: f(r.low),
  expected: f(r.expected),
  high: f(r.high),
});

const product = (...factors: (number | null)[]): number | null =>
  factors.reduce<number | null>((total, f) => (total == null || f == null ? null : total * f), 1);

export function calculateValue(inputs: ValueInputsDto, assumptions: ValueAssumptionsDto, share: number): ValueResult {
  const repairTime = map(assumptions.repairTime, (p) => p * share);
  const fieldTime = map(assumptions.fieldTime, (p) => p * share);
  const saved = (base: number | null, range: ValueRangeDto) => (base == null ? null : map(range, (p) => (base * p) / 100));
  const left = (base: number | null, range: ValueRangeDto) => (base == null ? null : map(range, (p) => base * (1 - p / 100)));

  const fieldHoursToday = product(inputs.ticketsPerYear, inputs.fieldHoursPerTicket);
  const fieldCostToday = product(fieldHoursToday, inputs.costPerHour);
  const yearlyRevenue = product(inputs.customers, inputs.monthlyRevenue, 12);
  const revenueAtRiskToday = product(yearlyRevenue, inputs.outageMinutes == null ? null : inputs.outageMinutes / MINUTES_PER_YEAR);
  return {
    repairTime,
    fieldTime,
    fieldHoursToday,
    fieldCostToday,
    revenueAtRiskToday,
    hoursFreed: saved(fieldHoursToday, fieldTime),
    fieldCostSaved: saved(fieldCostToday, fieldTime),
    revenueProtected: saved(revenueAtRiskToday, repairTime),
    repairHours: left(inputs.repairHours, repairTime),
    outageMinutes: left(inputs.outageMinutes, repairTime),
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

const sameRange = (a: ValueRangeDto, b: ValueRangeDto) => a.low === b.low && a.expected === b.expected && a.high === b.high;
export const isDefault = (a: ValueAssumptionsDto) =>
  sameRange(a.repairTime, DEFAULT_ASSUMPTIONS.repairTime) && sameRange(a.fieldTime, DEFAULT_ASSUMPTIONS.fieldTime);
