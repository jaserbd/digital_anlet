import type { CSSProperties } from 'react';
import type { AnswerDto, QuestionDto, SubScenarioDto, SubScenarioScore } from '@anlet/shared';
import { groupSubScenariosByCategory, hasSubScenarioCategories } from '../lib/subScenarioCategories';

interface E2EChecklistTableProps {
  questions: QuestionDto[];
  subScenarios: SubScenarioDto[];
  answers: AnswerDto[];
  subScenarioScores: SubScenarioScore[];
  e2eAutomationRate: number;
}

export function E2EChecklistTable({
  questions,
  subScenarios,
  answers,
  subScenarioScores,
  e2eAutomationRate,
}: E2EChecklistTableProps) {
  const answerByKey = new Map(
    answers.map((a) => [`${a.questionId}:${a.subScenarioId}`, a.selectedOption]),
  );
  const scoreByCode = new Map(subScenarioScores.map((s) => [s.subScenarioCode, s]));
  const hasExcludedQuestion = questions.some((q) => !q.includeInE2ECheck);
  const showCategories = hasSubScenarioCategories(subScenarios);
  const headerRowSpan = showCategories ? 2 : 1;

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th style={headCellStyle} rowSpan={headerRowSpan}>
              Cognitive Activity
            </th>
            <th style={headCellStyle} rowSpan={headerRowSpan}>
              Service Capability
            </th>
            {showCategories
              ? groupSubScenariosByCategory(subScenarios).map((g, i) => (
                  <th key={`${g.category}-${i}`} style={headCellStyle} colSpan={g.subScenarios.length}>
                    {g.category ?? ''}
                  </th>
                ))
              : subScenarios.map((s) => (
                  <th key={s.id} style={headCellStyle}>
                    {s.name}
                  </th>
                ))}
          </tr>
          {showCategories && (
            <tr>
              {subScenarios.map((s) => (
                <th key={s.id} style={headCellStyle}>
                  {s.name}
                </th>
              ))}
            </tr>
          )}
        </thead>
        <tbody>
          {questions.map((q) => (
            <tr key={q.id}>
              <td style={cellStyle}>{q.cognitiveActivity}</td>
              <td style={cellStyle}>
                {q.serviceCapability}
                {!q.includeInE2ECheck && ' *'}
              </td>
              {subScenarios.map((s) => {
                const selected = answerByKey.get(`${q.id}:${s.id}`);
                return (
                  <td key={s.id} style={cellStyle}>
                    {selected === 'A' ? (
                      'S'
                    ) : selected ? (
                      'P'
                    ) : (
                      <span style={{ color: '#666666' }}>–</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <td style={cellStyle} colSpan={2}>
              <strong>End-to-end automation achieved</strong>
            </td>
            {subScenarios.map((s) => (
              <td key={s.id} style={cellStyle}>
                <strong>{scoreByCode.get(s.code)?.e2eAchieved ? 'Y' : 'N'}</strong>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <p style={{ fontSize: '0.9rem', color: '#666666', textAlign: 'center' }}>
        S = System, P = People, – = skipped (unanswered, covered by a comment — counts as
        not-System for the E2E determination).
        {hasExcludedQuestion &&
          ' * Excluded from the end-to-end automation determination (Intent is assessed separately).'}
      </p>
      <p style={{ textAlign: 'center' }}>
        <strong>E2E automation rate: {(e2eAutomationRate * 100).toFixed(1)}%</strong>
      </p>
    </div>
  );
}

const cellStyle: CSSProperties = {
  border: '1px solid #ebe4e8',
  padding: '0.4rem 0.6rem',
  textAlign: 'center',
  fontSize: '0.9rem',
};

// Same soft brand header as the MUI tables (theme.ts).
const headCellStyle: CSSProperties = {
  ...cellStyle,
  background: '#fbeef5',
  color: '#5c0030',
  borderBottom: '2px solid #e20074',
};
