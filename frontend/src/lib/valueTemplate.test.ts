import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import type { ValueInputsDto } from '@anlet/shared';
import { formErrors, setDetailed, toForm, toInputs, type ValueForm } from './valueForm';
import { buildValueTemplate, parseValueWorkbook } from './valueTemplate';

const EMPTY: ValueInputsDto = {
  detailed: false,
  faultTickets: null,
  teams: [],
  ticketsPerYear: null,
  fieldHoursPerTicket: null,
  fieldWaitingHours: null,
  costPerHour: null,
  repairHours: null,
  outageMinutes: null,
  customers: null,
  monthlyRevenue: null,
  estimates: [],
};
const start = () => toForm(EMPTY, 'EUR', 'RAN');

/** The real template with some cells filled in, read back like an upload. */
async function upload(
  form: ValueForm,
  cells: [section: string, number: string, value: unknown, source?: string][],
  teams?: unknown[][],
  extraRows: unknown[][] = [],
) {
  const built = await buildValueTemplate(form.teams, form.currency, 'RAN Fault Management');
  const workbook = XLSX.read(await built.xlsx.writeBuffer(), { type: 'array' });
  const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets.Numbers!, { header: 1, defval: '' });
  for (const [section, number, value, source = 'From the client'] of cells) {
    const row = rows.find((r) => r[0] === section && r[1] === number)!;
    row[3] = value;
    row[4] = source;
  }
  workbook.Sheets.Numbers = XLSX.utils.aoa_to_sheet([...rows, ...extraRows]);
  if (teams) workbook.Sheets.Teams = XLSX.utils.aoa_to_sheet([['Team', 'Level'], ...teams]);
  return parseValueWorkbook(workbook, form);
}

describe('value template', () => {
  it('brings numbers and their source into the form', async () => {
    const parsed = await upload(start(), [
      ['Tickets', 'Fault tickets per year', 100000],
      ['RAN team', 'Tickets that reach this team', '60', 'Estimate'],
      ['RAN team', 'Working minutes per ticket', 45, ''],
    ]);
    expect(parsed).toMatchObject({ errors: [], skipped: [], addedTeams: [], removedTeams: [] });
    expect(parsed.changes.map((c) => [c.section, c.after, c.estimate])).toEqual([
      ['Tickets', '100000', false],
      ['RAN team', '60', true],
      ['RAN team', '45', true], // no source given, so not presented as a fact
    ]);
    const inputs = toInputs(parsed.form!);
    expect(inputs.faultTickets).toBe(100000);
    expect(inputs.teams[1]).toMatchObject({ name: 'RAN team', level: 2, ticketShare: 60, minutes: 45, costPerHour: null });
    expect(inputs.estimates).toEqual(['domain.ticketShare', 'domain.minutes']);
    expect(inputs.detailed).toBe(false);
  });

  it('changes nothing with the empty template', async () => {
    const form = { ...start(), values: { faultTickets: '5', 'noc.minutes': '7' } };
    const parsed = await upload(form, []);
    expect(parsed.changes).toEqual([]);
    expect(parsed.form).toEqual(form);
  });

  it('leaves out what it cannot read safely', async () => {
    const parsed = await upload(
      start(),
      [
        ['NOC', 'Working minutes per ticket', '2,5'],
        ['NOC', 'Tickets that reach this team', 0.3],
        ['RAN team', 'Tickets that reach this team', 130],
        ['Customers', 'Average repair time', -4],
        ['Tickets', 'Currency', 'Taler'],
      ],
      undefined,
      [['Core team', 'Working minutes per ticket', 'min', 5, '', ''], ['NOC', 'Coffee breaks', '', 5, '', '']],
    );
    expect(parsed.changes).toEqual([]);
    expect(parsed.form!.currency).toBe('EUR');
    expect(parsed.skipped).toHaveLength(7);
    expect(parsed.skipped.join()).toContain('for 30% write 30');
    expect(parsed.skipped.join()).toContain('“Core team” is not on the Teams sheet');
  });

  it('takes over the teams of the file and keeps the numbers of those that stay', async () => {
    const form = { ...start(), values: { 'noc.minutes': '7', 'domain.minutes': '9' } };
    const parsed = await upload(
      form,
      [],
      [['noc', 1], ['Transport', 'Level 2']],
      [['Transport', 'Find the root cause', 'min', 12, 'From the client', '']],
    );
    expect(parsed).toMatchObject({ errors: [], addedTeams: ['Transport'], removedTeams: ['RAN team', 'Specialists or vendor'] });
    const inputs = toInputs(parsed.form!);
    expect(inputs.teams.map((t) => [t.name, t.minutes, t.stepMinutes.analyse])).toEqual([['noc', 7, null], ['Transport', null, 12]]);
    expect(inputs.detailed).toBe(true);
  });

  it('refuses a file with wrong sheets or teams', async () => {
    expect(parseValueWorkbook(XLSX.utils.book_new(XLSX.utils.aoa_to_sheet([['x']]), 'Other'), start()).errors).toHaveLength(2);
    const parsed = await upload(start(), [], [['NOC', 4], ['A', 2], ['a', 2]]);
    expect(parsed.form).toBeNull();
    expect(parsed.errors).toHaveLength(2);
  });
});

describe('value form', () => {
  it('survives saving and loading', () => {
    const form = { ...start(), detailed: true, values: { faultTickets: '10', 'noc.detect': '3', costPerHour: '45' }, estimates: ['noc.detect'] };
    expect(toForm(toInputs(form), 'EUR', 'RAN')).toEqual(form);
  });

  it('adds up the steps when going to Quick, but never replaces a total', () => {
    const form = {
      ...start(),
      detailed: true,
      values: { 'noc.detect': '3', 'noc.close': '2.5', 'domain.detect': '9', 'domain.minutes': '20' },
      estimates: ['noc.close'],
    };
    const quick = setDetailed(form, false);
    expect([quick.values['noc.minutes'], quick.values['domain.minutes']]).toEqual(['5.5', '20']);
    expect(quick.estimates).toEqual(['noc.close', 'noc.minutes']);
  });

  it('names what blocks saving', () => {
    const form = start();
    form.teams[1]!.name = 'noc';
    form.teams[2]!.name = 'Customers';
    form.values = { faultTickets: '10', ticketsPerYear: '11', 'noc.ticketShare': '101', 'noc.minutes': '-1' };
    expect(Object.keys(formErrors(form)).sort()).toEqual(['domain.name', 'noc.minutes', 'noc.ticketShare', 'specialists.name', 'ticketsPerYear']);
    expect(formErrors(start())).toEqual({});
  });
});
