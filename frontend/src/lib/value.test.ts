import { describe, expect, it } from 'vitest';
import type { ValueInputsDto, ValueTeamDto } from '@anlet/shared';
import { calculateValue, effectOf, formatMoney, formatRange, hasValueContent, isValidRange, ownOnly, publishedShare } from './value';

const NO_STEPS = { detect: null, assign: null, analyse: null, decide: null, repair: null, close: null };
const team = (id: string, level: 1 | 2 | 3, ticketShare: number | null, minutes: number | null, costPerHour: number | null): ValueTeamDto => ({
  id,
  name: id,
  level,
  ticketShare,
  minutes,
  stepMinutes: NO_STEPS,
  waitingHours: null,
  costPerHour,
});

// Invented example, calculated by hand. 100,000 fault tickets:
// NOC      100% x 15 min = 25,000 h at 40 = 1,000,000
// RAN team  60% x 45 min = 45,000 h at 50 = 2,250,000
// Vendor     5% x 60 min =  5,000 h at 100 = 500,000
// Together 75,000 h and 3.75 million; field: 24,000 visits of 2.5 h at 45 (60,000 h, 2.7 million).
const inputs: ValueInputsDto = {
  detailed: false,
  faultTickets: 100_000,
  teams: [team('NOC', 1, 100, 15, 40), team('RAN', 2, 60, 45, 50), team('Vendor', 3, 5, 60, 100)],
  ticketsPerYear: 24_000,
  fieldHoursPerTicket: 2.5,
  fieldWaitingHours: null,
  costPerHour: 45,
  repairHours: 4,
  outageMinutes: 60,
  customers: 2_000_000,
  monthlyRevenue: 15,
  costItems: null,
  revenueItems: null,
  hoursToBudget: null,
  oneTimeCost: null,
  runningCost: null,
  estimates: [],
};
const withTeam = (index: number, change: Partial<ValueTeamDto>): ValueInputsDto => ({
  ...inputs,
  teams: inputs.teams.map((t, i) => (i === index ? { ...t, ...change } : t)),
});

describe('value calculation', () => {
  it('matches the worked example', () => {
    const r = calculateValue(inputs, null, 2.65, 4);
    expect(r.teams.map((t) => t.part!.costToday)).toEqual([1_000_000, 2_250_000, 500_000]);
    expect(r.teams[1]!.part!.costSaved!.expected).toBeCloseTo(517_500);
    expect(r.incomplete).toEqual([]);
    expect(r.office!.costToday).toBe(3_750_000);
    expect(r.office!.costSaved!.low).toBeCloseTo(637_500);
    expect(r.office!.costSaved!.expected).toBeCloseTo(862_500);
    expect(r.office!.costSaved!.high).toBeCloseTo(1_125_000);
    expect(r.field!.costSaved!.expected).toBeCloseTo(540_000);
    expect(r.costToday).toBe(6_450_000);
    expect(r.costSaved!.expected).toBeCloseTo(1_402_500);
    expect(r.hoursSaved!.expected).toBeCloseTo(17_250 + 12_000);
    expect(r.repairHours!.expected).toBeCloseTo(3.2);
    expect(r.outageMinutes!.high).toBeCloseTo(43.8);
    expect(r.revenueAtRiskToday).toBeCloseTo(41_095.89);
    expect(r.revenueProtected!.expected).toBeCloseTo(8_219.18);
  });

  it('adds up a step over the teams, and keeps a team without steps apart', () => {
    const steps = { ...NO_STEPS, assign: 5, analyse: 40 };
    const split = { ...withTeam(1, { minutes: null, stepMinutes: steps }), detailed: true };
    const r = calculateValue(split, null, 2.65, 4);
    expect(r.office!.costSaved!.expected).toBeCloseTo(862_500); // the same 45 minutes
    expect(r.steps.analyse!.costSaved!.expected).toBeCloseTo(460_000); // 40,000 h at 50, 23%
    expect(r.unsplit!.costToday).toBe(1_500_000); // NOC and vendor

    const both = { ...split, teams: split.teams.map((t) => ({ ...t, stepMinutes: { ...NO_STEPS, assign: 6 } })) };
    // 10,000 h at 40 + 6,000 h at 50 + 500 h at 100
    expect(calculateValue(both, null, 2.65, 4).steps.assign!.costToday).toBeCloseTo(750_000);
  });

  it('prefers the percentages of a step over those of a level, and those over the general ones', () => {
    const range = (n: number) => ({ low: n, expected: n, high: n });
    const own = { level2: range(50), analyse: range(80) };
    const split = { ...withTeam(1, { stepMinutes: { ...NO_STEPS, assign: 15, analyse: 30 } }), detailed: true };
    const [noc, ran] = calculateValue(split, own, 2.65, 4).teams;
    expect(noc!.part!.costSaved!.expected).toBeCloseTo(230_000);
    expect(ran!.part!.costSaved!.expected).toBeCloseTo(750_000 * 0.5 + 1_500_000 * 0.8);
  });

  it('counts fewer forwarded tickets from level 2 on, and never on top of less work', () => {
    const own = { forwarding: { low: 10, expected: 40, high: 60 } };
    const [noc, ran] = calculateValue(inputs, own, 2.65, 4).teams;
    expect(noc!.part!.costSaved!.expected).toBeCloseTo(230_000);
    expect(ran!.part!.costSaved!.low).toBeCloseTo(2_250_000 * 0.17);
    expect(ran!.part!.costSaved!.expected).toBeCloseTo(900_000);
  });

  it('leaves an incomplete team out of the cost and says so', () => {
    const r = calculateValue(withTeam(1, { costPerHour: null }), null, 2.65, 4);
    expect(r.incomplete).toEqual(['RAN']);
    expect(r.office!.costToday).toBe(1_500_000);
    expect(calculateValue(withTeam(2, { ticketShare: null, minutes: null, costPerHour: null }), null, 2.65, 4).incomplete).toEqual([]);
  });

  // Tool 300,000 -> 0, contract 500,000 -> 400,000, a tool with an unknown future: 400,000 a year.
  const costItems: ValueInputsDto['costItems'] = [
    { id: 'a', name: 'Tool', kind: 'tool', vendor: '', costToday: 300_000, costAtTarget: 0 },
    { id: 'b', name: 'Contract', kind: 'contract', vendor: '', costToday: 500_000, costAtTarget: 400_000 },
    { id: 'c', name: 'Unknown', kind: 'tool', vendor: '', costToday: 200_000, costAtTarget: null },
  ];

  it('keeps budget savings, freed capacity and growth apart', () => {
    const revenueItems = [{ id: 'r', name: 'Premium', customers: 1_000, monthlyRevenue: 20 }];
    const r = calculateValue({ ...inputs, costItems, revenueItems, runningCost: 150_000, oneTimeCost: 500_000 }, null, 2.65, 4);
    expect(r.items.map((i) => i.saved)).toEqual([300_000, 100_000, null]);
    expect(r.budgetSaved!.expected).toBe(400_000);
    expect(r.hoursInBudget).toBeNull();
    expect(r.capacity!.expected).toBeCloseTo(1_402_500);
    expect(r.netPerYear!.expected).toBe(250_000);
    expect(r.paybackYears).toBe(2);
    expect(r.paybackWithCapacity).toBeCloseTo(500_000 / 1_652_500);
    expect(r.growth).toBe(240_000);
  });

  it('moves the agreed part of the freed hours into the budget, never counting it twice', () => {
    const r = calculateValue({ ...inputs, costItems, hoursToBudget: 20 }, null, 2.65, 4);
    expect(r.hoursInBudget!.expected).toBeCloseTo(280_500);
    expect(r.budgetSaved!.expected).toBeCloseTo(680_500);
    expect(r.budgetSaved!.expected - 400_000 + r.capacity!.expected).toBeCloseTo(r.costSaved!.expected);
  });

  it('shows a loss as a loss, without a payback time', () => {
    const r = calculateValue({ ...inputs, costItems, runningCost: 450_000, oneTimeCost: 100 }, null, 2.65, 4);
    expect(r.netPerYear!.expected).toBe(-50_000);
    expect(r.paybackYears).toBeNull();
    expect(calculateValue(inputs, null, 2.65, 4)).toMatchObject({ budgetSaved: null, netPerYear: null, growth: null });
  });

  it('never counts waiting time', () => {
    expect(calculateValue(withTeam(1, { waitingHours: 24 }), null, 2.65, 4).costSaved).toEqual(calculateValue(inputs, null, 2.65, 4).costSaved);
  });

  it('never counts a visit that no longer happens as a shorter visit too', () => {
    const own = { siteVisits: { low: 0, expected: 50, high: 100 } };
    const saved = calculateValue(inputs, own, 2.65, 4).field!.costSaved!;
    expect(saved.low).toBeCloseTo(459_000);
    expect(saved.expected).toBeCloseTo(1_620_000); // half gone, 20% of the other half
    expect(saved.high).toBeCloseTo(2_700_000);
  });

  it('shows only what the given numbers allow, and a real zero as zero', () => {
    const r = calculateValue({ ...inputs, faultTickets: null, costPerHour: null, customers: null, repairHours: 0 }, null, 2.65, 4);
    expect(r.office).toBeNull();
    expect(r.costSaved).toBeNull();
    expect(r.hoursSaved!.expected).toBeCloseTo(12_000);
    expect(r.revenueProtected).toBeNull();
    expect(r.repairHours!.expected).toBe(0);
  });

  it('counts published percentages only for the part of the step from 3 to 4', () => {
    expect(publishedShare(2.65, 4)).toBe(1);
    expect(publishedShare(3.25, 4)).toBe(0.75);
    expect(publishedShare(1.8, 3)).toBe(0);
    expect(effectOf('fieldTime', null, 3.25, 4)!.expected).toBe(15);
    expect(calculateValue(inputs, null, 1.8, 3).costSaved).toBeNull();
    expect(calculateValue(inputs, null, null, 4).costSaved).toBeNull();
  });

  it('counts own percentages for the whole way, but nothing once the target is reached', () => {
    const own = { officeTime: { low: 1, expected: 2, high: 3 } };
    expect(effectOf('officeTime', own, 1.8, 3)).toEqual(own.officeTime);
    expect(effectOf('detect', own, 1.8, 3)).toEqual(own.officeTime);
    expect(effectOf('officeTime', own, 3, 3)).toBeNull();
    expect(effectOf('siteVisits', null, 2, 4)).toBeNull();
  });

  it('keeps only percentages that differ from the published ones', () => {
    const fieldTime = { low: 17, expected: 20, high: 23 };
    expect(ownOnly({ fieldTime })).toBeNull();
    expect(ownOnly({ fieldTime, siteVisits: fieldTime })).toEqual({ siteVisits: fieldTime });
  });

  it('rounds and orders what it shows', () => {
    expect(formatMoney(8219.18, 'EUR')).toBe('€8,220');
    expect(formatRange({ low: 51, expected: 48, high: 43.8 }, String)).toBe('43.8 to 51');
    expect(formatRange({ low: 5, expected: 5, high: 5 }, String)).toBe('5');
  });

  it('refuses percentages out of order and knows its assessments', () => {
    expect(isValidRange({ low: 20, expected: 10, high: 30 })).toBe(false);
    expect(isValidRange({ low: 0, expected: 10, high: 101 })).toBe(false);
    expect(isValidRange({ low: 0, expected: NaN, high: 100 })).toBe(false);
    expect(hasValueContent('RAN_FM_GB1523A_V3')).toBe(true);
    expect(hasValueContent('IP_FM_GB1523E')).toBe(false);
  });
});
