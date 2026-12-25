// Run in a Chrome tab on projects.tmforum.org, signed in (read-only: GET requests to TM Forum only).
// Returns every questionnaire version in TM Forum's "ANLET Questionnaire Table" as
// "code: version | status | maturity | approved | comments ; next version ..." lines.
const tmfRes = await fetch(
  '/wiki/rest/api/content?spaceKey=ANP&title=' + encodeURIComponent('ANLET Questionnaire Table') + '&expand=body.view,version',
  { credentials: 'same-origin' },
);
const tmfPage = tmfRes.ok ? (await tmfRes.json()).results?.[0] : null;
const tmfText = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const tmfRows = new Map();
if (tmfPage) {
  const doc = new DOMParser().parseFromString(tmfPage.body.view.value, 'text/html');
  for (const table of doc.querySelectorAll('table')) {
    const rows = [...table.rows];
    const head = [...(rows[0]?.cells ?? [])].map(tmfText);
    if (table.querySelector('table') || !head.includes('Maturity')) continue;
    const cell = table.parentElement.closest('td, th');
    const code = tmfText(cell).match(/GB\d{4}(?:(?!Version)[A-Z])?/)?.[0] ?? '?';
    const col = (row, name) => tmfText(row.cells[head.indexOf(name)]);
    for (const row of rows.slice(1)) {
      const version = tmfText(row.cells[0]);
      if (!version) continue;
      const cols = ['Version status', 'Maturity', 'Team approval', 'Comments'].map((name) => col(row, name));
      tmfRows.set(code, [...(tmfRows.get(code) ?? []), [version, ...cols].join(' | ')]);
    }
  }
}
// One line per questionnaire: the browser tool cuts strings at 1,000 characters and lists at 100 items.
[`http ${tmfRes.status}`, `page changed ${tmfPage?.version.when ?? 'not found'}`, ...[...tmfRows].map(([code, v]) => `${code}: ${v.join(' ; ')}`)];
