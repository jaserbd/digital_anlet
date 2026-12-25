// Run in a Chrome tab on projects.tmforum.org, signed in (read-only: one GET request to TM Forum).
// Set SINCE to the date in last-check.txt. Lists questionnaire Excel files added or changed since then.
const SINCE = '2026-12-25';
const filesRes = await fetch(
  '/wiki/rest/api/content/search?limit=100&expand=version,container&cql=' +
    encodeURIComponent(`space=ANP and type=attachment and title ~ "GB1*" and lastmodified >= "${SINCE}" order by lastmodified desc`),
  { credentials: 'same-origin' },
);
const files = filesRes.ok ? (await filesRes.json()).results : [];
[
  `http ${filesRes.status}, ${files.length} attachments`,
  ...files
    .filter((f) => /\.xls[xm]?$/i.test(f.title))
    .map((f) => `${f.title} | ${f.version.when.slice(0, 10)} | ${f.container?.title ?? ''}`),
];
