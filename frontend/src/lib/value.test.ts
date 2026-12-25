import { describe, expect, it } from 'vitest';
import { appliedShare, calculateValue, DEFAULT_ASSUMPTIONS, formatMoney, formatRange, hasValueContent, isValidRange } from './value';

// The example of the M3 draft document, calculated by hand.
const inputs = {
  ticketsPerYear: 24000,
  fieldHoursPerTicket: 2.5,
  costPerHour: 45,
  repairHours: 4,
  outageMinutes: 60,
  customers: 2_000_000,
  monthlyRevenue: 15,
};

describe('value calculation', () => {
  it('matches the worked example', () => {
    const r = calculateValue(inputs, DEFAULT_ASSUMPTIONS, 1);
    expect(r.fieldHoursToday).toBe(60000);
    expect(r.fieldCostToday).toBe(2_700_000);
    expect(r.fieldCostSaved!.low).toBeCloseTo(459_000);
    expect(r.fieldCostSaved!.expected).toBeCloseTo(540_000);
    expect(r.fieldCostSaved!.high).toBeCloseTo(621_000);
    expect(r.hoursFreed!.expected).toBeCloseTo(12_000);
    expect(r.revenueAtRiskToday).toBeCloseTo(41_095.89);
    expect(r.revenueProtected!.expected).toBeCloseTo(8_219.18);
    expect(r.repairHours!.expected).toBeCloseTo(3.2);
    expect(r.outageMinutes!.high).toBeCloseTo(43.8);
  });

  it('shows only what the given numbers allow, and a real zero as zero', () => {
    const r = calculateValue({ ...inputs, costPerHour: null, customers: null, repairHours: 0 }, DEFAULT_ASSUMPTIONS, 1);
    expect(r.fieldCostSaved).toBeNull();
    expect(r.revenueProtected).toBeNull();
    expect(r.hoursFreed!.expected).toBeCloseTo(12_000);
    expect(r.repairHours!.expected).toBe(0);
  });

  it('counts the published percentages only for the part of the step from 3 to 4', () => {
    expect(appliedShare(2.65, 4, false)).toBe(1);
    expect(appliedShare(3.25, 4, false)).toBe(0.75);
    expect(appliedShare(1.8, 3, false)).toBe(0);
    expect(appliedShare(3.5, 3, false)).toBe(0);
    expect(calculateValue(inputs, DEFAULT_ASSUMPTIONS, 0.75).fieldTime.expected).toBe(15);
  });

  it('counts own percentages for the whole way, but never beyond the target', () => {
    expect(appliedShare(1.8, 3, true)).toBe(1);
    expect(appliedShare(3, 3, true)).toBe(0);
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
    expect(isValidRange(DEFAULT_ASSUMPTIONS.fieldTime)).toBe(true);
    expect(hasValueContent('RAN_FM_GB1523A_V3')).toBe(true);
    expect(hasValueContent('IP_FM_GB1523E')).toBe(false);
  });
});
