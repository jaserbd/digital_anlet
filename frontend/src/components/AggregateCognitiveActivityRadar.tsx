import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { OrganizationDto } from '@anlet/shared';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import { opCoApi } from '../api/opCoApi';
import { insightsApi } from '../api/insightsApi';
import { CognitiveActivityChart, type RadarScoreChartRow } from './charts/RadarScoreChart';
import { ScoreBar } from './ScoreBar';
import {
  cognitiveActivitySummaryQueryKey,
  NO_COGNITIVE_ACTIVITY_FILTERS,
  type CognitiveActivityFilters,
} from '../lib/cognitiveActivityFilters';
import { InlineLoading } from './Loading';

export interface OrganizationSwitcher {
  organizations: OrganizationDto[];
  currentOrganizationId: string;
  onChange: (organizationId: string) => void;
}

// Executive/Admin aggregate IAADE/Cognitive-Activity spider chart (ADMIN_2.md item 1), shown
// at the top of each questionnaire's org-overview section — averaged across that
// organization's SUBMITTED responses, filterable by NatCo/Country (independent dropdowns,
// per product decision). `organizationSwitcher` is only passed by OrganizationDeepDivePage
// (Admin) — ExecutivePage has no need to switch organizations.
export function AggregateCognitiveActivityRadar({
  organizationId,
  questionnaireCode,
  projectId,
  organizationSwitcher,
  filters: controlledFilters,
  onFiltersChange,
}: {
  organizationId: string;
  questionnaireCode: string;
  // The project an Application Admin looks at (PROJECTS_V2_PLAN.md); see QuestionnaireExecutiveDetail.
  projectId?: string | null;
  organizationSwitcher?: OrganizationSwitcher;
  // Controlled filter (both or neither); otherwise the component keeps its own.
  filters?: CognitiveActivityFilters;
  onFiltersChange?: (filters: CognitiveActivityFilters) => void;
}) {
  const [ownFilters, setOwnFilters] = useState(NO_COGNITIVE_ACTIVITY_FILTERS);
  const filters = controlledFilters ?? ownFilters;
  const setFilters = onFiltersChange ?? setOwnFilters;
  const { opCoId, country } = filters;
  const setOpCoId = (value: string) => setFilters({ ...filters, opCoId: value });
  const setCountry = (value: string) => setFilters({ ...filters, country: value });

  const opCosQuery = useQuery({
    queryKey: ['opcos', organizationId],
    queryFn: () => opCoApi.list(organizationId),
  });
  const countries = useMemo(
    () => [...new Set((opCosQuery.data ?? []).map((o) => o.country))].sort(),
    [opCosQuery.data],
  );

  const summaryQuery = useQuery({
    queryKey: cognitiveActivitySummaryQueryKey(organizationId, questionnaireCode, filters, projectId),
    queryFn: () =>
      insightsApi.getCognitiveActivitySummary(
        organizationId,
        questionnaireCode,
        { opCoId: opCoId || undefined, country: country || undefined },
        projectId,
      ),
  });

  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 2, mb: 3 }}>
        {organizationSwitcher && (
          <TextField
            select
            label="Organization"
            size="small"
            value={organizationSwitcher.currentOrganizationId}
            onChange={(e) => organizationSwitcher.onChange(e.target.value)}
            sx={{ minWidth: 200 }}
          >
            {organizationSwitcher.organizations.map((org) => (
              <MenuItem key={org.id} value={org.id}>
                {org.name}
              </MenuItem>
            ))}
          </TextField>
        )}
        <TextField
          select
          label="NatCo"
          size="small"
          value={opCoId}
          onChange={(e) => setOpCoId(e.target.value)}
          sx={{ minWidth: 180 }}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
        >
          <MenuItem value="">All NatCos</MenuItem>
          {(opCosQuery.data ?? []).map((o) => (
            <MenuItem key={o.id} value={o.id}>
              {o.name}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Country"
          size="small"
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          sx={{ minWidth: 180 }}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
        >
          <MenuItem value="">All countries</MenuItem>
          {countries.map((c) => (
            <MenuItem key={c} value={c}>
              {c}
            </MenuItem>
          ))}
        </TextField>
      </Box>

      {summaryQuery.isLoading ? (
        <InlineLoading />
      ) : !summaryQuery.data || summaryQuery.data.sampleSize === 0 ? (
        <Typography color="text.secondary" sx={{ textAlign: 'center' }}>No submitted responses match this filter yet.</Typography>
      ) : (
        <ActivityScores
          axes={summaryQuery.data.activities
            .filter((a) => a.averageScore != null)
            .map((a) => ({ axis: a.cognitiveActivity, value: a.averageScore }))}
          average={summaryQuery.data.averageFinalScore}
          sampleSize={summaryQuery.data.sampleSize}
        />
      )}
    </Box>
  );
}

/** The diagram with the same scores as numbers beside it. */
function ActivityScores({ axes, average, sampleSize }: { axes: RadarScoreChartRow[]; average: number | null; sampleSize: number }) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1.3fr) minmax(0, 1fr)' },
        alignItems: 'center',
        gap: 4,
        maxWidth: 1060,
        mx: 'auto',
      }}
    >
      <CognitiveActivityChart axes={axes} />
      <Box>
        <Box sx={{ bgcolor: '#faf6f8', borderRadius: 1.5, py: 2, px: 1, textAlign: 'center', mb: 2 }}>
          <Typography variant="subtitle1">Average score</Typography>
          <Typography variant="h3" component="div" color="primary">
            {average?.toFixed(2) ?? '—'}
            <Typography component="span" color="text.secondary" sx={{ fontWeight: 600, ml: 0.75 }}>
              / 4
            </Typography>
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {sampleSize} submitted
          </Typography>
        </Box>
        {axes.map((a) => (
          <Box
            key={a.axis}
            sx={{ display: 'grid', gridTemplateColumns: '1fr auto', alignItems: 'center', gap: 2, py: 1.1, px: 1, borderTop: '1px solid #ebe4e8' }}
          >
            <Typography sx={{ fontWeight: 600 }}>{a.axis}</Typography>
            <ScoreBar value={a.value} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
