import { useState } from 'react';
import type { BenchmarkRowDto, OrganizationDto, SubScenarioDto } from '@anlet/shared';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Link from '@mui/material/Link';
import { ScoreBar } from './ScoreBar';
import { SortableTable, type SortableTableColumn } from './SortableTable';
import { OrganizationAutocomplete } from './OrganizationAutocomplete';
import { ScoreBarChart } from './charts/ScoreBarChart';
import { ContentBlock } from './ContentBlock';
import { exportRowsToXlsx } from '../lib/exportXlsx';
import { buildBenchmarkSheet } from '../lib/sheetBuilders';
import { SubScenarioMap } from './SubScenarioMap';

// Shared by AdminPage's cross-org benchmarking table and ExecutivePage's own-org OpCo
// table (SECOND_REVIEW.md item 9) — both consume the same flat BenchmarkRowDto shape, one
// row per (Organization, OpCo) pair, so Organization/NatCo/Country/scores are always shown
// together with sort/filter, not behind an exclusive grouping-mode toggle.
export function BenchmarkTable({
  rows,
  subScenarios,
  hideOrganizationColumn,
  organizations,
  onOrganizationSelect,
  onRowClick,
  showCommentsColumn,
  onCommentsClick,
  title,
  exportFileNamePrefix,
  exportOrganization,
  showKeiColumn,
}: {
  rows: BenchmarkRowDto[];
  subScenarios: SubScenarioDto[];
  hideOrganizationColumn?: boolean;
  // Only used when !hideOrganizationColumn (THIRD_REVIEW.md item 8) — an autocomplete
  // replaces the plain substring filter for the Organization column, and selecting a match
  // navigates to that organization's Deep-Dive page instead of just filtering rows.
  organizations?: OrganizationDto[];
  onOrganizationSelect?: (org: OrganizationDto) => void;
  // Row/NatCo click-through — used by the Organization Deep-Dive page to drill into a
  // specific NatCo's per-question answer distribution.
  onRowClick?: (row: BenchmarkRowDto) => void;
  showCommentsColumn?: boolean;
  onCommentsClick?: (row: BenchmarkRowDto) => void;
  // Shows an "Export to Excel" button exporting exactly the currently filtered/sorted rows
  // (MANAGEMENT_VIEW.md item 1) — omitted (no button) when not supplied.
  // In one line with the export button.
  title?: string;
  exportFileNamePrefix?: string;
  // Keeps Project / Organization in the Excel file when the table hides them.
  exportOrganization?: boolean;
  // Adds an "Avg. KEI score" column — for questionnaires with Key Effectiveness Indicators
  // (NEW_HVS_PLAN.md Phase B), whose separate score is never blended into the final score.
  showKeiColumn?: boolean;
}) {
  const [visibleRows, setVisibleRows] = useState<BenchmarkRowDto[]>(rows);
  const columns: SortableTableColumn<BenchmarkRowDto>[] = [
    ...(hideOrganizationColumn
      ? []
      : [
          // Rows are per project + organization (PROJECTS_V2_PLAN.md).
          {
            key: 'project',
            header: 'Project',
            getValue: (r: BenchmarkRowDto) => r.projectName ?? '—',
            filterType: 'multiselect' as const,
          },
          {
            key: 'organization',
            header: 'Organization',
            getValue: (r: BenchmarkRowDto) => r.organizationName,
            // A checkbox dropdown of the organizations in the table, unless Admin's
            // navigate-to-Deep-Dive autocomplete (filterRenderer below) replaces it.
            filterType: 'multiselect' as const,
            filterRenderer:
              organizations && onOrganizationSelect
                ? () => (
                    <OrganizationAutocomplete
                      organizations={organizations}
                      onSelect={onOrganizationSelect}
                      placeholder="Type to find an organization…"
                    />
                  )
                : undefined,
            render: onOrganizationSelect
              ? (r: BenchmarkRowDto) => (
                  <Link
                    component="button"
                    type="button"
                    underline="hover"
                    onClick={() =>
                      onOrganizationSelect({ id: r.organizationId, name: r.organizationName })
                    }
                  >
                    {r.organizationName}
                  </Link>
                )
              : undefined,
          },
        ]),
    {
      key: 'opCo',
      header: 'NatCo',
      getValue: (r) => r.opCoName,
      filterType: 'multiselect',
      render: onRowClick
        ? (r) => (
            <Link component="button" type="button" underline="hover" onClick={() => onRowClick(r)}>
              {r.opCoName}
            </Link>
          )
        : undefined,
    },
    { key: 'country', header: 'Country', getValue: (r) => r.country, filterType: 'multiselect' },
    {
      key: 'submitted',
      header: 'Submitted',
      getValue: (r) => r.submittedCount,
      render: (r) => `${r.submittedCount} of ${r.respondentCount}`,
    },
    {
      key: 'finalScore',
      header: 'Average score',
      getValue: (r) => r.averageFinalScore,
      render: (r) => <ScoreBar value={r.averageFinalScore} />,
    },
    {
      key: 'e2eRate',
      header: 'E2E automation',
      getValue: (r) => r.averageE2eAutomationRate,
      render: (r) =>
        r.averageE2eAutomationRate != null ? `${(r.averageE2eAutomationRate * 100).toFixed(0)}%` : '—',
    },
    ...(showKeiColumn
      ? [
          {
            key: 'keiScore',
            header: 'KEI score',
            getValue: (r: BenchmarkRowDto) => r.averageKeiScore,
            render: (r: BenchmarkRowDto) => (r.averageKeiScore != null ? r.averageKeiScore.toFixed(2) : '—'),
          },
        ]
      : []),
    ...(showCommentsColumn
      ? [
          {
            key: 'comments',
            header: 'Comments',
            getValue: (r: BenchmarkRowDto) => r.commentCount,
            render: (r: BenchmarkRowDto) =>
              r.commentCount > 0 ? (
                <Link
                  component="button"
                  type="button"
                  underline="hover"
                  onClick={() => onCommentsClick?.(r)}
                  title="Click to see these comments"
                >
                  {r.commentCount}
                </Link>
              ) : (
                0
              ),
          },
        ]
      : []),
  ];

  const rowLabel = (r: BenchmarkRowDto) =>
    hideOrganizationColumn
      ? r.opCoName
      : `${r.projectName ? `${r.projectName} · ` : ''}${r.organizationName} — ${r.opCoName}`;

  function handleExport() {
    if (!exportFileNamePrefix) return;
    exportRowsToXlsx(`${exportFileNamePrefix}-benchmarking`, [
      buildBenchmarkSheet(visibleRows, subScenarios, hideOrganizationColumn && !exportOrganization, showKeiColumn),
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
        <SubScenarioMap rows={visibleRows} subScenarios={subScenarios} rowLabel={rowLabel} />
        {/* One bar would only repeat the table. */}
        {visibleRows.filter((r) => r.averageFinalScore != null).length > 1 && (
          <ContentBlock title="Comparison">
            <ScoreBarChart
              data={visibleRows.map((r) => ({ label: rowLabel(r), score: r.averageFinalScore }))}
              series={[{ key: 'score', name: 'Average score' }]}
            />
          </ContentBlock>
        )}
      </div>
    </div>
  );
}
