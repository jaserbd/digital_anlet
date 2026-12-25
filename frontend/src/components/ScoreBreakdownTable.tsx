import type { QuestionDto, QuestionScore, SubScenarioDto, SubScenarioScore } from '@anlet/shared';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { groupSubScenariosByCategory, hasSubScenarioCategories } from '../lib/subScenarioCategories';

interface ScoreBreakdownTableProps {
  questions: QuestionDto[];
  subScenarios: SubScenarioDto[];
  questionScores: QuestionScore[];
  subScenarioScores: SubScenarioScore[];
}

const colourMapSx = {
  overflowX: 'auto',
  '& table': { width: '100%', borderCollapse: 'separate', borderSpacing: '4px' },
  '& th': { fontSize: '0.9rem', fontWeight: 600, p: 0.75, textAlign: 'center', verticalAlign: 'middle', bgcolor: '#fbeef5', color: '#5c0030', borderRadius: '8px' },
  '& small': { display: 'block', fontWeight: 400, color: '#666666' },
  '& td': { minWidth: 62, py: 1.1, px: 0.5, textAlign: 'center', borderRadius: '8px', fontWeight: 700 },
  // The names stay in view while the scores scroll sideways on a phone.
  '& .capability': {
    position: 'sticky',
    left: 0,
    minWidth: { xs: 130, sm: 220 },
    maxWidth: { xs: 130, sm: 320 },
  },
} as const;

// The results page's primary table (SECOND_REVIEW.md item 7) as a grid of boxes: one row per
// question, one column per sub-scenario, cell = the compensated score that feeds the
// sub-scenario's weighted average (scoring.ts). A skipped cell shows "—", never
// 0. With sub-scenario categories a second header row groups the columns.
export function ScoreBreakdownTable({ questions, subScenarios, questionScores, subScenarioScores }: ScoreBreakdownTableProps) {
  const scoreByKey = new Map(questionScores.map((qs) => [`${qs.questionId}:${qs.subScenarioId}`, qs.compensatedScore]));
  const totalByCode = new Map(subScenarioScores.map((s) => [s.subScenarioCode, s.overallScore]));
  const showCategories = hasSubScenarioCategories(subScenarios);
  const headerRowSpan = showCategories ? 2 : 1;

  const subScenarioHeaders = subScenarios.map((s) => (
    <th key={s.id} scope="col">
      {s.name}
      <small>{(s.faultDistributionWeight * 100).toFixed(0)}%</small>
    </th>
  ));

  return (
    <div>
      <Box sx={colourMapSx}>
        <table>
          <thead>
            <tr>
              <th scope="col" rowSpan={headerRowSpan} className="capability">
                Capability
                <small>Share of the score</small>
              </th>
              {showCategories
                ? groupSubScenariosByCategory(subScenarios).map((g, i) => (
                    <th key={`${g.category}-${i}`} scope="colgroup" colSpan={g.subScenarios.length}>
                      {g.category ?? ''}
                    </th>
                  ))
                : subScenarioHeaders}
            </tr>
            {showCategories && <tr>{subScenarioHeaders}</tr>}
          </thead>
          <tbody>
            {questions.map((q) => (
              <tr key={q.id}>
                <th scope="row" className="capability">
                  {q.serviceCapability}
                  <small>
                    {q.cognitiveActivity} · {(q.weight * 100).toFixed(0)}%
                  </small>
                </th>
                {subScenarios.map((s) => (
                  <ScoreCell key={s.id} score={scoreByKey.get(`${q.id}:${s.id}`)} colored />
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row" className="capability">Score</th>
              {subScenarios.map((s) => (
                <ScoreCell key={s.id} score={totalByCode.get(s.code)} />
              ))}
            </tr>
          </tbody>
        </table>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: 'center' }}>
        Scores include TM Forum&apos;s compensation rule; &ldquo;—&rdquo; means skipped.
      </Typography>
    </div>
  );
}

const SCORE_COLORS = { background: '#e20074', color: '#ffffff' };

export function ScoreCell({ score, colored = false }: { score: number | null | undefined; colored?: boolean }) {
  return <td style={score != null && colored ? SCORE_COLORS : { background: '#faf6f8' }}>{score?.toFixed(2) ?? '—'}</td>;
}
