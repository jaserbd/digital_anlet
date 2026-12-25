import * as XLSX from 'xlsx';
import { allFields, CURRENCIES, LEVEL_NAMES, MAX_TEAMS, nameKey, STEP_FIELDS, type TeamInfo, type ValueForm } from './valueForm';

// The Excel file that carries the client's numbers into the value calculator, filled in by hand or
// by ChatGPT. Everything it brings is checked here and shown before anything is saved.

const TEAM_HEADERS = ['Team', 'Level'];
const NUMBER_HEADERS = ['Section', 'Number', 'Unit', 'Value', 'Source', 'Note'];
const SOURCES = ['From the client', 'Estimate'];

/** What to tell ChatGPT together with the empty template. */
export const chatGptPrompt = (assessment: string) => `I am a consultant and want to describe how a telecom operator handles tickets for ${assessment}. The attached Excel file is a template. Please fill it in from what I tell you.

How to work:
1. Read my description of the teams and how they handle tickets. It may be meeting notes.
2. Ask me about what is missing, at most five questions at a time. Start with: fault tickets per year, the share of tickets that reaches each team, the working minutes per ticket and the cost per hour.
3. When I say it is complete, give me the filled-in Excel file (.xlsx) to download.

Rules for the numbers:
- Never guess. If I did not give you a number, leave its Value empty.
- In the Source column write "From the client" for numbers from the client. Write "Estimate" for numbers that I estimate or that you work out from others, and say how in the Note column.
- Working minutes are only the time somebody really works on the ticket, on average for the tickets that reach that team. Time in a queue belongs in "Waiting time per ticket". If I only give you a total time or an SLA, ask me how much of it is work.
- "Tickets that reach this team" is the percentage of all fault tickets. A ticket can pass several teams, so together they can be more than 100.
- The minutes per step ("Detect and check alarms" and so on) are optional. Fill them in only if I give them.
- Write plain numbers with a decimal point: 2.5, not "2,5 h". For 30% write 30.

Rules for the file:
- The Teams sheet lists the teams and their level (1 = NOC, 2 = domain team, 3 = specialists or vendor). You may rename, add or remove teams there. Then use the same team names in the Section column of the Numbers sheet; for a new team, copy the rows of another team.
- Do not change the sheet names, the column headings or the texts in the Number column.
- Do not write names of companies or people into the file.`;

export async function buildValueTemplate(teams: TeamInfo[], currency: string, assessment: string) {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();

  const help = workbook.addWorksheet('Instructions');
  help.columns = [{ width: 120 }];
  [
    `Value calculator: the client's numbers for ${assessment}`,
    '',
    'Fill in the Value column of the Numbers sheet. Leave a number empty if you do not know it.',
    'Upload the file in the app under Value > Import. You see everything before it is saved.',
    '',
    'To fill it in with ChatGPT, attach this file and paste the following text:',
    '',
    ...chatGptPrompt(assessment).split('\n'),
  ].forEach((line) => {
    help.addRow([line]).alignment = { wrapText: true, vertical: 'top' };
  });
  help.getRow(1).font = { bold: true, size: 14 };

  const teamSheet = workbook.addWorksheet('Teams');
  teamSheet.columns = [{ width: 34 }, { width: 12 }];
  teamSheet.addRow(TEAM_HEADERS);
  teams.forEach((t) => teamSheet.addRow([t.name, t.level]));

  const sheet = workbook.addWorksheet('Numbers');
  sheet.columns = [28, 40, 12, 16, 20, 50].map((width) => ({ width }));
  sheet.addRow(NUMBER_HEADERS);
  sheet.addRow(['Tickets', 'Currency', '', currency, '', '']);
  const optional = new Set<string>(STEP_FIELDS.map((f) => f.label));
  for (const { section, field } of allFields(teams)) {
    sheet.addRow([section, field.label, field.unit === 'currency' ? 'Currency' : (field.unit ?? ''), null, '', optional.has(field.label) ? 'Optional' : '']);
  }
  for (const target of [teamSheet, sheet]) {
    target.getRow(1).font = { bold: true };
    target.views = [{ state: 'frozen', ySplit: 1 }];
  }
  for (let row = 2; row <= sheet.rowCount; row++) {
    sheet.getCell(row, 4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFBEEF5' } };
    if (row > 2)
      sheet.getCell(row, 5).dataValidation = { type: 'list', allowBlank: true, formulae: [`"${SOURCES.join(',')}"`] };
  }
  return workbook;
}

export interface NumberChange {
  key: string;
  section: string;
  label: string;
  unit?: string;
  before: string | null;
  after: string;
  estimate: boolean;
}

export interface ParsedValueFile {
  /** The current form with the file's numbers in it; null when the file can't be used. */
  form: ValueForm | null;
  errors: string[];
  /** Rows left out, with the reason. */
  skipped: string[];
  changes: NumberChange[];
  addedTeams: string[];
  removedTeams: string[];
  /** Numbers of the file that stay empty in the app too. */
  stillEmpty: number;
}

type Row = { row: number; values: Record<string, unknown> };

/** Rows keyed by header, in any column order; a string is the problem. */
function readRows(workbook: XLSX.WorkBook, name: string, headers: string[]): Row[] | string {
  const actual = workbook.SheetNames.find((n) => nameKey(n) === nameKey(name));
  if (!actual) return `The “${name}” sheet is missing. Please use the template.`;
  const grid = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[actual]!, { header: 1, blankrows: true, defval: '' });
  const found = (grid[0] ?? []).map((c) => nameKey(String(c)));
  const missing = headers.filter((h) => !found.includes(nameKey(h)));
  if (missing.length) return `The “${name}” sheet has no column ${missing.map((h) => `“${h}”`).join(', ')}.`;
  return grid.slice(1).flatMap((cells, i) => {
    const values = Object.fromEntries(headers.map((h) => [h, cells[found.indexOf(nameKey(h))] ?? '']));
    return Object.values(values).some((v) => String(v).trim() !== '') ? [{ row: i + 2, values }] : [];
  });
}

export function parseValueWorkbook(workbook: XLSX.WorkBook, current: ValueForm): ParsedValueFile {
  const result: ParsedValueFile = { form: null, errors: [], skipped: [], changes: [], addedTeams: [], removedTeams: [], stillEmpty: 0 };
  const teamRows = readRows(workbook, 'Teams', TEAM_HEADERS);
  const numberRows = readRows(workbook, 'Numbers', ['Section', 'Number', 'Value', 'Source']);
  for (const rows of [teamRows, numberRows]) if (typeof rows === 'string') result.errors.push(rows);
  if (typeof teamRows === 'string' || typeof numberRows === 'string') return result;

  // Teams keep their id, and so their numbers, when the name is the same.
  const teams: TeamInfo[] = [];
  for (const { row, values } of teamRows) {
    const name = String(values.Team).trim();
    const level = Number(String(values.Level).replace(/\D/g, ''));
    if (!name || name.length > 60) result.errors.push(`Teams, row ${row}: the team needs a name of up to 60 characters.`);
    else if (!(level in LEVEL_NAMES)) result.errors.push(`Teams, row ${row}: the level of “${name}” must be 1, 2 or 3.`);
    else if (teams.some((t) => nameKey(t.name) === nameKey(name))) result.errors.push(`Teams, row ${row}: “${name}” is listed twice.`);
    else {
      const existing = current.teams.find((t) => nameKey(t.name) === nameKey(name));
      if (!existing) result.addedTeams.push(name);
      teams.push({ id: existing?.id ?? crypto.randomUUID(), name, level: level as TeamInfo['level'] });
    }
  }
  if (teamRows.length === 0) result.errors.push('The “Teams” sheet lists no team.');
  if (teams.length > MAX_TEAMS) result.errors.push(`At most ${MAX_TEAMS} teams are possible.`);
  if (result.errors.length) return result;
  result.removedTeams = current.teams.filter((t) => !teams.some((n) => n.id === t.id)).map((t) => t.name);

  const form: ValueForm = { ...current, teams, values: { ...current.values }, estimates: [...current.estimates] };
  const fields = new Map(allFields(teams).map((f) => [`${nameKey(f.section)}|${nameKey(f.field.label)}`, f]));
  const sections = new Set([...fields.values()].map((f) => nameKey(f.section)));
  const steps = new Set(STEP_FIELDS.map((f) => f.key as string));
  const seen = new Set<string>();
  let hasSteps = false;

  for (const { row, values } of numberRows) {
    const [section, label] = [String(values.Section).trim(), String(values.Number).trim()];
    const raw = typeof values.Value === 'number' ? values.Value : String(values.Value).trim();
    const skip = (reason: string) => result.skipped.push(`Row ${row}, ${section || '?'} · ${label || '?'}: ${reason}`);
    if (nameKey(label) === 'currency') {
      const currency = String(raw).toUpperCase();
      if (CURRENCIES.includes(currency) || currency === current.currency) form.currency = currency;
      else if (raw !== '') skip(`the app does not know the currency “${raw}”`);
      continue;
    }
    const known = fields.get(`${nameKey(section)}|${nameKey(label)}`);
    if (raw === '') {
      if (known && !steps.has(known.field.key) && !form.values[known.key]) result.stillEmpty++;
      continue;
    }
    if (!known) {
      skip(sections.has(nameKey(section)) ? 'the app does not know this number' : `“${section}” is not on the Teams sheet`);
      continue;
    }
    if (seen.has(known.key)) {
      skip('listed twice, the first one counts');
      continue;
    }
    // Text like "2,5" or "1,200" is ambiguous, so it is refused rather than guessed.
    const value = typeof raw === 'number' ? raw : /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isFinite(value)) {
      skip(`“${raw}” is not a plain number like 2.5`);
      continue;
    }
    if (value < 0 || value > known.field.max) {
      skip(`${value} is outside 0 to ${known.field.max.toLocaleString('en-GB')}`);
      continue;
    }
    // 0.3 in a percent column is almost always 30% written as an Excel percentage.
    if (known.field.unit === '%' && value > 0 && value < 1) {
      skip(`${value}% looks wrong; for ${Math.round(value * 100)}% write ${Math.round(value * 100)}`);
      continue;
    }
    seen.add(known.key);
    if (steps.has(known.field.key)) hasSteps = true;
    // Only what is marked as coming from the client counts as such.
    const estimate = nameKey(String(values.Source)) !== nameKey(SOURCES[0]!);
    const after = String(value);
    const before = form.values[known.key]?.trim() || null;
    if (before == null || Number(before) !== value || form.estimates.includes(known.key) !== estimate) {
      result.changes.push({ key: known.key, section: known.section, label: known.field.label, unit: known.field.unit, before, after, estimate });
    }
    form.values[known.key] = after;
    form.estimates = [...form.estimates.filter((k) => k !== known.key), ...(estimate ? [known.key] : [])];
  }
  if (hasSteps) form.detailed = true;
  return { ...result, form };
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;

export async function readValueFile(file: File, current: ValueForm): Promise<ParsedValueFile> {
  if (file.size > MAX_FILE_BYTES) throw new Error('This file is larger than 5 MB.');
  return parseValueWorkbook(XLSX.read(await file.arrayBuffer(), { type: 'array' }), current);
}
