import { useContext } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartAnimationContext } from './chartAnimation';

export interface ScoreBarChartSeries {
  key: string;
  name: string;
  color?: string;
}

export interface ScoreBarChartRow {
  label: string;
  [seriesKey: string]: number | string | null;
}

// Brand accent (ADMIN_3.md item 5, Telekom Magenta) leads the categorical order; the other
// two are unchanged and already validated together via the dataviz skill's palette script.
const DEFAULT_COLORS = ['#e20074', '#1baf7a', '#eda100'];
// Tall enough that names and bars don't crowd; the maximum still fits on one PDF page.
const MAX_HEIGHT = 900;
const AXIS_SPACE = 44;

// Exported so pdfSections.ts's chart-image capture can size its off-screen container to
// match this component's own on-screen height exactly.
export function computeScoreBarChartHeight(rowCount: number, seriesCount = 1): number {
  const rowHeight = seriesCount > 1 ? seriesCount * 20 + 24 : rowCount <= 10 ? 46 : 32;
  return Math.min(MAX_HEIGHT, rowCount * rowHeight + AXIS_SPACE + (seriesCount > 1 ? 32 : 0));
}

// Score-comparison bar chart (MANAGEMENT_REVIEW_3.md item 2) — one horizontal bar per row,
// fixed 0–maxValue domain so bar length stays comparable across charts. Horizontal layout
// (category axis on Y) rather than vertical columns so it stays legible with a variable,
// potentially long list of respondents/NatCos without rotating axis labels. A single series
// gets no legend (per the dataviz skill's rule); 2+ series (e.g. Fault Mgmt/Stability/
// Combined) use the fixed categorical color order and a legend.
export function ScoreBarChart({
  data,
  series,
  maxValue = 4,
}: {
  data: ScoreBarChartRow[];
  series: ScoreBarChartSeries[];
  maxValue?: number;
}) {
  const animate = useContext(ChartAnimationContext);
  if (data.length === 0) {
    return null;
  }
  const height = computeScoreBarChartHeight(data.length, series.length);
  const barSize = Math.min(series.length > 1 ? 16 : 20, Math.max(4, ((height - AXIS_SPACE) / data.length / series.length) * 0.65));
  // Labels (e.g. "OrgName — NatCoName") were clipping against a fixed width — size the axis
  // to the longest label instead, capped so a single outlier doesn't crowd out the bars.
  const longestLabelLength = Math.max(...data.map((d) => d.label.length));
  const yAxisWidth = Math.min(250, Math.max(100, longestLabelLength * 7.5 + 24));

  return (
    <div style={{ width: '100%', height, minWidth: 260 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 52, bottom: 4, left: 4 }} barGap={4}>
          <CartesianGrid stroke="#e1e0d9" strokeWidth={1} horizontal={false} />
          <XAxis
            type="number"
            domain={[0, maxValue]}
            ticks={Array.from({ length: maxValue + 1 }, (_, level) => level)}
            tick={{ fill: '#6b6966', fontSize: 13 }}
            axisLine={{ stroke: '#c3c2b7' }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={yAxisWidth}
            tick={{ fill: '#1c1c1c', fontSize: 14 }}
            axisLine={{ stroke: '#c3c2b7' }}
            tickLine={false}
            interval={0}
          />
          <Tooltip
            formatter={(value) => (typeof value === 'number' ? value.toFixed(2) : String(value ?? '—'))}
            contentStyle={{ fontSize: 13, borderRadius: 4, border: '1px solid #e1e0d9' }}
          />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 14 }} />}
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.name}
              fill={s.color ?? DEFAULT_COLORS[i % DEFAULT_COLORS.length]}
              radius={[0, 4, 4, 0]}
              barSize={barSize}
              isAnimationActive={animate}
            >
              <LabelList
                dataKey={s.key}
                position="right"
                formatter={(value) => (typeof value === 'number' ? value.toFixed(2) : '')}
                style={{ fill: '#1c1c1c', fontSize: 13, fontWeight: 700 }}
              />
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
