import { levelPercent } from '../lib/levels';

/** A score out of 4 in a table cell: number first, so numbers line up, then a bar with a mark at
 * each level. */
export function ScoreBar({ value }: { value: number | null }) {
  if (value == null) return <span style={{ color: '#666666' }}>—</span>;
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
      <strong style={{ minWidth: '2.2rem', fontVariantNumeric: 'tabular-nums' }}>{value.toFixed(2)}</strong>
      <div style={{ position: 'relative', width: 104, height: 10, borderRadius: 5, background: '#f3e6ed', overflow: 'hidden', flexShrink: 0 }}>
        <div style={{ background: '#e20074', height: '100%', width: `${levelPercent(value)}%`, borderRadius: '0 4px 4px 0' }} />
        {[1, 2, 3].map((level) => (
          <div key={level} style={{ position: 'absolute', top: 0, bottom: 0, left: `${levelPercent(level)}%`, width: 2, marginLeft: -1, background: '#fff' }} />
        ))}
      </div>
    </div>
  );
}
