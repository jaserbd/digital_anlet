import type { BenchmarkRowDto, SubScenarioDto } from '@anlet/shared';
import Box from '@mui/material/Box';
import { formatSubScenarioLabel } from '../lib/subScenarioCategories';
import { ContentBlock } from './ContentBlock';
import { ScoreCell } from './ScoreBreakdownTable';

const LABEL_WIDTH = 230;

/** Average score per sub-scenario and NatCo as a grid of boxes. The shorter list goes across, so it
 * rarely has to scroll sideways. */
export function SubScenarioMap({
  rows,
  subScenarios,
  rowLabel,
}: {
  rows: BenchmarkRowDto[];
  subScenarios: SubScenarioDto[];
  rowLabel: (row: BenchmarkRowDto) => string;
}) {
  const scored = rows.filter((r) => r.averageFinalScore != null);
  // A questionnaire without sub-scenarios has one stand-in, which repeats the final score.
  if (scored.length === 0 || subScenarios.length < 2) return null;

  const natCos = scored.map((r) => ({
    key: `${r.projectId ?? 'none'}:${r.organizationId}:${r.opCoId ?? 'none'}`,
    label: rowLabel(r),
    row: r,
  }));
  const scenarios = subScenarios.map((s) => ({ key: s.id, label: formatSubScenarioLabel(s), code: s.code }));
  const score = (row: BenchmarkRowDto, code: string) =>
    row.subScenarioAverages.find((a) => a.subScenarioCode === code)?.averageScore ?? null;
  const natCosAcross = natCos.length <= scenarios.length;
  const across = natCosAcross ? natCos : scenarios;
  const down = natCosAcross
    ? scenarios.map((s) => ({ ...s, scores: natCos.map((n) => score(n.row, s.code)) }))
    : natCos.map((n) => ({ ...n, scores: scenarios.map((s) => score(n.row, s.code)) }));

  return (
    <ContentBlock title="Average score per sub-scenario" maxWidth={LABEL_WIDTH + across.length * 190}>
      <Box
        sx={{
          overflowX: 'auto',
          '& table': { width: '100%', minWidth: 130 + across.length * 84, tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: '4px' },
          '& th, & td': { p: 1, height: 46, borderRadius: '8px', textAlign: 'center', verticalAlign: 'middle', fontSize: '0.9rem' },
          '& th': { bgcolor: '#fbeef5', color: '#5c0030', fontWeight: 600, overflowWrap: 'anywhere' },
          '& td': { fontWeight: 700 },
          // The names stay in view while the scores scroll sideways on a phone.
          '& th:first-of-type': { position: 'sticky', left: 0 },
        }}
      >
        <table>
          <colgroup>
            <Box component="col" sx={{ width: { xs: 130, sm: LABEL_WIDTH } }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{natCosAcross ? 'Sub-scenario' : 'NatCo'}</th>
              {across.map((a) => (
                <th key={a.key} scope="col">
                  {a.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {down.map((d) => (
              <tr key={d.key}>
                <th scope="row">{d.label}</th>
                {d.scores.map((s, i) => (
                  <ScoreCell key={across[i]!.key} score={s} colored />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Box>
    </ContentBlock>
  );
}
