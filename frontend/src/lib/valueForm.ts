import type { ValueCostItemDto, ValueCostKind, ValueInputsDto, ValueRevenueItemDto, ValueStep, ValueTeamDto } from '@anlet/shared';
import { OFFICE_STEPS, STEPS } from './value';

// The value calculator's numbers as typed text, under one flat key each ("faultTickets",
// "<team id>.minutes"). The form, the Excel template and the list of estimates share these keys.

export const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'AED', 'CZK', 'HUF', 'IDR', 'MYR', 'PLN', 'QAR', 'RON', 'SAR'];
export const MAX_TEAMS = 8;
export const MAX_COST_ITEMS = 40;
export const MAX_REVENUE_ITEMS = 20;

type GeneralKey = Exclude<keyof ValueInputsDto, 'detailed' | 'teams' | 'costItems' | 'revenueItems' | 'estimates'>;
type TeamKey = Exclude<keyof ValueTeamDto, 'id' | 'name' | 'level' | 'stepMinutes'> | ValueStep;

export interface NumberField<K extends string = string> {
  key: K;
  label: string;
  /** "currency" stands for the chosen one. */
  unit?: string;
  max: number;
}

export const GENERAL_SECTIONS: { title: string; fields: NumberField<GeneralKey>[] }[] = [
  { title: 'Tickets', fields: [{ key: 'faultTickets', label: 'Fault tickets per year', max: 1e9 }] },
  {
    title: 'Field team',
    fields: [
      { key: 'ticketsPerYear', label: 'Tickets that need a site visit', max: 1e9 },
      { key: 'fieldHoursPerTicket', label: 'Working hours per visit, with travel', unit: 'h', max: 1e4 },
      { key: 'fieldWaitingHours', label: 'Waiting time per visit', unit: 'h', max: 8760 },
      { key: 'costPerHour', label: 'Cost per hour', unit: 'currency', max: 1e9 },
    ],
  },
  {
    title: 'Customers',
    fields: [
      { key: 'repairHours', label: 'Average repair time', unit: 'h', max: 8760 },
      { key: 'outageMinutes', label: 'Minutes without service per year', unit: 'min', max: 525600 },
      { key: 'customers', label: 'Number of customers', max: 1e10 },
      { key: 'monthlyRevenue', label: 'Monthly revenue per customer', unit: 'currency', max: 1e9 },
    ],
  },
  {
    title: 'Cost of getting there',
    fields: [
      { key: 'oneTimeCost', label: 'One-time cost', unit: 'currency', max: 1e12 },
      { key: 'runningCost', label: 'New running cost per year', unit: 'currency', max: 1e12 },
      { key: 'hoursToBudget', label: 'Freed hours that lower the budget', unit: '%', max: 100 },
    ],
  },
];
export const COST_FIELDS: NumberField<'costToday' | 'costAtTarget'>[] = [
  { key: 'costToday', label: 'Cost per year today', unit: 'currency', max: 1e12 },
  { key: 'costAtTarget', label: 'Cost per year at the target', unit: 'currency', max: 1e12 },
];
export const REVENUE_FIELDS: NumberField<'customers' | 'monthlyRevenue'>[] = [
  { key: 'customers', label: 'Customers', max: 1e10 },
  { key: 'monthlyRevenue', label: 'Monthly revenue per customer', unit: 'currency', max: 1e9 },
];
export const COST_KINDS: Record<ValueCostKind, string> = {
  tool: 'Tool',
  interface: 'Interface',
  contract: 'Contract',
  penalty: 'Penalty',
  other: 'Other',
};
export const STEP_FIELDS: NumberField<ValueStep>[] = STEPS.flatMap((s) =>
  s.minutesLabel ? [{ key: s.key as ValueStep, label: s.minutesLabel, unit: 'min', max: 1e5 }] : [],
);
export const TEAM_FIELDS: NumberField<TeamKey>[] = [
  { key: 'ticketShare', label: 'Tickets that reach this team', unit: '%', max: 100 },
  { key: 'minutes', label: 'Working minutes per ticket', unit: 'min', max: 1e5 },
  { key: 'waitingHours', label: 'Waiting time per ticket', unit: 'h', max: 8760 },
  { key: 'costPerHour', label: 'Cost per hour', unit: 'currency', max: 1e9 },
];

export type TeamInfo = Pick<ValueTeamDto, 'id' | 'name' | 'level'>;
export type CostItemInfo = Pick<ValueCostItemDto, 'id' | 'name' | 'kind' | 'vendor'>;
export type RevenueItemInfo = Pick<ValueRevenueItemDto, 'id' | 'name'>;
export interface ValueForm {
  currency: string;
  detailed: boolean;
  teams: TeamInfo[];
  costItems: CostItemInfo[];
  revenueItems: RevenueItemInfo[];
  /** Missing = empty. */
  values: Record<string, string>;
  estimates: string[];
}

const GENERAL_FIELDS = GENERAL_SECTIONS.flatMap((s) => s.fields);
const ALL_TEAM_FIELDS: NumberField<TeamKey>[] = [...TEAM_FIELDS, ...STEP_FIELDS];

export const LEVEL_NAMES = { 1: 'Level 1', 2: 'Level 2', 3: 'Level 3' } as const;

/** A usual starting point; every operator can change it. */
export const defaultTeams = (networkType: string): TeamInfo[] => [
  { id: 'noc', name: 'NOC', level: 1 },
  { id: 'domain', name: `${networkType} team`, level: 2 },
  { id: 'specialists', name: 'Specialists or vendor', level: 3 },
];

/** Placeholders: tools differ from client to client, so only typical names and no prices. */
const DEFAULT_COST_ITEMS: CostItemInfo[] = [
  { id: 'alarms', name: 'Alarm management tool', kind: 'tool', vendor: '' },
  { id: 'tickets', name: 'Ticket tool', kind: 'tool', vendor: '' },
  { id: 'interfaces', name: 'Interfaces between tools', kind: 'interface', vendor: '' },
  { id: 'support', name: 'Vendor support contract', kind: 'contract', vendor: '' },
  { id: 'penalties', name: 'SLA penalties', kind: 'penalty', vendor: '' },
];
const DEFAULT_REVENUE_ITEMS: RevenueItemInfo[] = [
  { id: 'premium', name: 'Premium service with a guaranteed SLA' },
  { id: 'kept', name: 'Customers who stay' },
];

export interface FormField {
  key: string;
  section: string;
  field: NumberField;
}

/** The numbers of the two open lists. */
export const listFields = (form: Pick<ValueForm, 'costItems' | 'revenueItems'>): FormField[] => [
  ...form.costItems.flatMap((i) => COST_FIELDS.map((field) => ({ key: `${i.id}.${field.key}`, section: i.name, field: field as NumberField }))),
  ...form.revenueItems.flatMap((i) => REVENUE_FIELDS.map((field) => ({ key: `${i.id}.${field.key}`, section: i.name, field: field as NumberField }))),
];

/** Every number of the form, with the section it stands in. */
export const allFields = (form: Pick<ValueForm, 'teams' | 'costItems' | 'revenueItems'>): FormField[] => [
  ...numberFields(form.teams),
  ...listFields(form),
];

/** The general numbers and those of the teams. */
export function numberFields(teams: TeamInfo[]): FormField[] {
  return [
    ...GENERAL_SECTIONS.flatMap((s) => s.fields.map((field) => ({ key: field.key as string, section: s.title, field: field as NumberField }))),
    ...teams.flatMap((t) => ALL_TEAM_FIELDS.map((field) => ({ key: `${t.id}.${field.key}`, section: t.name, field: field as NumberField }))),
  ];
}

export function toForm(inputs: ValueInputsDto, currency: string, networkType: string): ValueForm {
  const values: Record<string, string> = {};
  const set = (key: string, value: number | null) => {
    if (value != null) values[key] = String(value);
  };
  GENERAL_FIELDS.forEach((f) => set(f.key, inputs[f.key]));
  for (const team of inputs.teams) {
    TEAM_FIELDS.forEach((f) => set(`${team.id}.${f.key}`, team[f.key as 'minutes']));
    OFFICE_STEPS.forEach((step) => set(`${team.id}.${step}`, team.stepMinutes[step]));
  }
  for (const item of inputs.costItems ?? []) COST_FIELDS.forEach((f) => set(`${item.id}.${f.key}`, item[f.key]));
  for (const item of inputs.revenueItems ?? []) REVENUE_FIELDS.forEach((f) => set(`${item.id}.${f.key}`, item[f.key]));
  return {
    currency,
    detailed: inputs.detailed,
    costItems: inputs.costItems?.map(({ id, name, kind, vendor }) => ({ id, name, kind, vendor })) ?? DEFAULT_COST_ITEMS,
    revenueItems: inputs.revenueItems?.map(({ id, name }) => ({ id, name })) ?? DEFAULT_REVENUE_ITEMS,
    teams: inputs.teams.length ? inputs.teams.map(({ id, name, level }) => ({ id, name, level })) : defaultTeams(networkType),
    values,
    estimates: inputs.estimates,
  };
}

/** "Quick" and "Every step" describe the same minutes: going to Quick fills in missing totals. */
export function setDetailed(form: ValueForm, detailed: boolean): ValueForm {
  if (detailed) return { ...form, detailed };
  const values = { ...form.values };
  let { estimates } = form;
  for (const { id } of form.teams) {
    const given = OFFICE_STEPS.map((step) => `${id}.${step}`).filter((key) => form.values[key]?.trim());
    if (given.length === 0 || values[`${id}.minutes`]?.trim()) continue;
    const sum = given.reduce((total, key) => total + Number(form.values[key]), 0);
    if (!Number.isFinite(sum)) continue;
    values[`${id}.minutes`] = String(sum);
    if (given.some((key) => estimates.includes(key))) estimates = [...estimates, `${id}.minutes`];
  }
  return { ...form, detailed, values, estimates };
}

const parse = (text: string | undefined) => (text == null || text.trim() === '' ? null : Number(text));
const isGood = (value: number | null, max: number) => value == null || (value >= 0 && value <= max);

/** What can't be read as a number counts as not given. */
export function toInputs(form: ValueForm): ValueInputsDto {
  const read = (key: string, max: number) => {
    const value = parse(form.values[key]);
    return isGood(value, max) ? value : null;
  };
  const known = new Set(allFields(form).map((f) => f.key));
  return {
    detailed: form.detailed,
    ...(Object.fromEntries(GENERAL_FIELDS.map((f) => [f.key, read(f.key, f.max)])) as Record<GeneralKey, number | null>),
    teams: form.teams.map((t) => ({
      id: t.id,
      name: t.name.trim(),
      level: t.level,
      ...(Object.fromEntries(TEAM_FIELDS.map((f) => [f.key, read(`${t.id}.${f.key}`, f.max)])) as Pick<
        ValueTeamDto,
        'ticketShare' | 'minutes' | 'waitingHours' | 'costPerHour'
      >),
      stepMinutes: Object.fromEntries(STEP_FIELDS.map((f) => [f.key, read(`${t.id}.${f.key}`, f.max)])) as ValueTeamDto['stepMinutes'],
    })),
    // Fixed key order: unsaved changes are found by comparing the JSON.
    costItems: form.costItems.map((i) => ({
      id: i.id,
      name: i.name.trim(),
      kind: i.kind,
      vendor: i.vendor.trim(),
      ...(Object.fromEntries(COST_FIELDS.map((f) => [f.key, read(`${i.id}.${f.key}`, f.max)])) as Pick<ValueCostItemDto, 'costToday' | 'costAtTarget'>),
    })),
    revenueItems: form.revenueItems.map((i) => ({
      id: i.id,
      name: i.name.trim(),
      ...(Object.fromEntries(REVENUE_FIELDS.map((f) => [f.key, read(`${i.id}.${f.key}`, f.max)])) as Pick<
        ValueRevenueItemDto,
        'customers' | 'monthlyRevenue'
      >),
    })),
    estimates: form.estimates.filter((key) => known.has(key) && parse(form.values[key]) != null),
  };
}

/** Compared by capitals, spacing and punctuation ignored. */
export const nameKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Problems that block saving, by key ("<team id>.name" for a team's name). */
export function formErrors(form: ValueForm): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const { key, field } of allFields(form)) {
    const value = parse(form.values[key]);
    if (!isGood(value, field.max)) errors[key] = field.max <= 100 ? `Enter 0 to ${field.max}` : value! > field.max ? 'Too large' : 'Enter 0 or more';
  }
  const [tickets, visits] = [parse(form.values.faultTickets), parse(form.values.ticketsPerYear)];
  if (tickets != null && visits != null && visits > tickets) errors.ticketsPerYear ??= 'More than all fault tickets';
  const checkNames = (list: { id: string; name: string }[], maxLength: number, reserved: string[] = []) => {
    const taken = new Set(reserved.map(nameKey));
    for (const { id, name } of list) {
      const key = nameKey(name);
      if (!key) errors[`${id}.name`] = 'Enter a name';
      else if (name.trim().length > maxLength) errors[`${id}.name`] = 'Too long';
      else if (taken.has(key)) errors[`${id}.name`] = 'This name is already used';
      taken.add(key);
    }
  };
  checkNames(form.teams, 60, GENERAL_SECTIONS.map((s) => s.title));
  checkNames(form.costItems, 80);
  checkNames(form.revenueItems, 80);
  for (const item of form.costItems) if (item.vendor.trim().length > 80) errors[`${item.id}.vendor`] = 'Too long';
  return errors;
}
