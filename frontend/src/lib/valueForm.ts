import type { ValueInputsDto, ValueStep, ValueTeamDto } from '@anlet/shared';
import { OFFICE_STEPS, STEPS } from './value';

// The value calculator's numbers as typed text, under one flat key each ("faultTickets",
// "<team id>.minutes"). The form, the Excel template and the list of estimates share these keys.

export const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'AED', 'CZK', 'HUF', 'IDR', 'MYR', 'PLN', 'QAR', 'RON', 'SAR'];
export const MAX_TEAMS = 8;

type GeneralKey = Exclude<keyof ValueInputsDto, 'detailed' | 'teams' | 'estimates'>;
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
];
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
export interface ValueForm {
  currency: string;
  detailed: boolean;
  teams: TeamInfo[];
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

/** Every number of the form, with the section it stands in. */
export function allFields(teams: TeamInfo[]): { key: string; section: string; field: NumberField }[] {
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
  return {
    currency,
    detailed: inputs.detailed,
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
  const known = new Set(allFields(form.teams).map((f) => f.key));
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
    estimates: form.estimates.filter((key) => known.has(key) && parse(form.values[key]) != null),
  };
}

/** Compared by capitals, spacing and punctuation ignored. */
export const nameKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Problems that block saving, by key ("<team id>.name" for a team's name). */
export function formErrors(form: ValueForm): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const { key, field } of allFields(form.teams)) {
    const value = parse(form.values[key]);
    if (!isGood(value, field.max)) errors[key] = field.max <= 100 ? `Enter 0 to ${field.max}` : value! > field.max ? 'Too large' : 'Enter 0 or more';
  }
  const [tickets, visits] = [parse(form.values.faultTickets), parse(form.values.ticketsPerYear)];
  if (tickets != null && visits != null && visits > tickets) errors.ticketsPerYear ??= 'More than all fault tickets';
  const taken = new Set(GENERAL_SECTIONS.map((s) => nameKey(s.title)));
  for (const team of form.teams) {
    const key = nameKey(team.name);
    if (!key) errors[`${team.id}.name`] = 'Enter a name';
    else if (team.name.trim().length > 60) errors[`${team.id}.name`] = 'Too long';
    else if (taken.has(key)) errors[`${team.id}.name`] = 'This name is already used';
    taken.add(key);
  }
  return errors;
}
