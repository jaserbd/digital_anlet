import type { PreviousAnswersDto, SubScenarioDto } from '@anlet/shared';

// What the person answered to the matching question of the previous version
// (QUESTIONNAIRE_VERSIONS_PLAN.md): a reminder only — wording and scoring changed, so nothing is
// copied into the new answer. Collapsed, like the question's guideline.
export function PreviousAnswer({
  previous,
  versionLabel,
  subScenarios,
}: {
  previous: PreviousAnswersDto['questions'][number];
  versionLabel: string;
  subScenarios: SubScenarioDto[];
}) {
  const nameById = new Map(subScenarios.map((s) => [s.id, s.name]));
  // One line per chosen option, listing its sub-scenarios.
  const byOption = new Map<string, { text: string; names: string[] }>();
  for (const a of previous.answers) {
    const entry = byOption.get(a.selectedOption) ?? { text: a.optionText, names: [] };
    entry.names.push(nameById.get(a.subScenarioId) ?? '');
    byOption.set(a.selectedOption, entry);
  }
  return (
    <details style={{ margin: '0 0 1rem', border: '1px solid #ddd', borderRadius: 4, padding: '0.4rem 0.6rem' }}>
      <summary style={{ cursor: 'pointer', fontWeight: 'bold' }}>Your answer in the previous version ({versionLabel})</summary>
      <div style={{ fontSize: '0.9rem' }}>
        <p style={{ whiteSpace: 'pre-wrap', color: '#666666' }}>{previous.previousQuestionText}</p>
        <ul style={{ paddingLeft: '1.2rem' }}>
          {[...byOption].sort(([a], [b]) => a.localeCompare(b)).map(([option, { text, names }]) => (
            <li key={option} style={{ marginBottom: '0.4rem' }}>
              <strong>
                {option} — {names.join(', ')}
              </strong>
              <div style={{ whiteSpace: 'pre-wrap' }}>{text}</div>
            </li>
          ))}
        </ul>
        {previous.comment && (
          <p style={{ whiteSpace: 'pre-wrap' }}>
            <strong>Your comment:</strong> {previous.comment}
          </p>
        )}
      </div>
    </details>
  );
}
