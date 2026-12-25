import { useState } from 'react';
import type { CombinedBenchmarkRowDto } from '@anlet/shared';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { ScoreBar } from './ScoreBar';
import { SortableTable, type SortableTableColumn } from './SortableTable';
import { ScoreBarChart } from './charts/ScoreBarChart';
import { ContentBlock } from './ContentBlock';
import { exportRowsToXlsx } from '../lib/exportXlsx';
import { buildCombinedBenchmarkSheet } from '../lib/sheetBuilders';

// The org/OpCo-wide combined view for an HVS group (today, only Core Fault Management +
// Stability — FORTH_REVIEW.md items 5/6): one row per (Organization, OpCo) pair, showing
// both halves' averages alongside the 50/50 combined average, so Admin/Executive no longer
// have to pick one questionnaire at a time to see the full picture.
export function CombinedBenchmarkTable({
  rows,
  hideOrganizationColumn,
  title,
  exportFileNamePrefix,
  exportOrganization,
}: {
  rows: CombinedBenchmarkRowDto[];
  hideOrganizationColumn?: boolean;
  // Shows an "Export to Excel" button exporting exactly the currently filtered/sorted rows
  // (MANAGEMENT_VIEW.md item 1) — omitted (no button) when not supplied.
  // In one line with the export button.
  title?: string;
  exportFileNamePrefix?: string;
  // Keeps Project / Organization in the Excel file when the table hides them.
  exportOrganization?: boolean;
}) {
  const [visibleRows, setVisibleRows] = useState<CombinedBenchmarkRowDto[]>(rows);

  const columns: SortableTableColumn<CombinedBenchmarkRowDto>[] = [
    ...(hideOrganizationColumn
      ? []
      : [
          // Rows are per project + organization (PROJECTS_V2_PLAN.md).
          {
            key: 'project',
            header: 'Project',
            getValue: (r: CombinedBenchmarkRowDto) => r.projectName ?? '—',
            filterType: 'multiselect' as const,
          },
          {
            key: 'organization',
            header: 'Organization',
            getValue: (r: CombinedBenchmarkRowDto) => r.organizationName,
            filterType: 'multiselect' as const,
          },
        ]),
    { key: 'opCo', header: 'NatCo', getValue: (r) => r.opCoName, filterType: 'multiselect' as const },
    { key: 'country', header: 'Country', getValue: (r) => r.country, filterType: 'multiselect' as const },
    {
      key: 'faultManagement',
      header: 'Fault Management',
      getValue: (r) => r.faultManagement.averageFinalScore,
      render: (r) => <ScoreBar value={r.faultManagement.averageFinalScore} />,
    },
    {
      key: 'stability',
      header: 'Stability',
      getValue: (r) => r.stability.averageFinalScore,
      render: (r) => <ScoreBar value={r.stability.averageFinalScore} />,
    },
    {
      key: 'combined',
      header: 'Combined',
      getValue: (r) => r.combinedAverageFinalScore,
      render: (r) => (
        <strong>
          <ScoreBar value={r.combinedAverageFinalScore} />
        </strong>
      ),
    },
  ];

  function handleExport() {
    if (!exportFileNamePrefix) return;
    exportRowsToXlsx(`${exportFileNamePrefix}-combined-benchmarking`, [
      buildCombinedBenchmarkSheet(visibleRows, hideOrganizationColumn && !exportOrganization),
    ]);
  }

  return (
    <div>
      {exportFileNamePrefix && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr auto 1fr' }, alignItems: 'center', gap: 1, mb: 2 }}>
          <Typography component="h2" variant="h6" sx={{ fontWeight: 700, textAlign: 'center', gridColumn: { sm: 2 } }}>
            {title}
          </Typography>
          <Button sx={{ justifySelf: { xs: 'center', sm: 'end' } }} variant="outlined" onClick={handleExport} disabled={visibleRows.length === 0}>
            Export to Excel
          </Button>
        </Box>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        <SortableTable
          columns={columns}
          rows={rows}
          rowKey={(r) => `${r.projectId ?? 'none'}:${r.organizationId}:${r.opCoId ?? 'none'}`}
          emptyMessage="No data yet."
          onFilteredRowsChange={setVisibleRows}
        />
        {/* One bar would only repeat the table. */}
        {visibleRows.filter((r) => r.faultManagement.averageFinalScore != null || r.stability.averageFinalScore != null).length > 1 && (
          <ContentBlock title="Comparison">
            <ScoreBarChart
              data={visibleRows.map((r) => ({
                label: hideOrganizationColumn
                  ? r.opCoName
                  : `${r.projectName ? `${r.projectName} · ` : ''}${r.organizationName} — ${r.opCoName}`,
                faultManagement: r.faultManagement.averageFinalScore,
                stability: r.stability.averageFinalScore,
                combined: r.combinedAverageFinalScore,
              }))}
              series={[
                { key: 'faultManagement', name: 'Fault Management' },
                { key: 'stability', name: 'Stability' },
                { key: 'combined', name: 'Combined' },
              ]}
            />
          </ContentBlock>
        )}
      </div>
    </div>
  );
}
