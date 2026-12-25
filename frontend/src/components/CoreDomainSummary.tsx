import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { responsesApi } from '../api/responsesApi';
import { LevelTiles } from './GapView';
import { SectionCard } from './SectionCard';

// `questionnaireCode`: hides the section unless it is one of the two halves of the Core Domain
// score (Fault Management + Stability) — other Core questionnaires (e.g. Core Change Management
// (R)) share networkType 'Core' but aren't part of it. Omitted on the combined Core HVS page.
export function CoreDomainSummary({ questionnaireCode }: { questionnaireCode?: string }) {
  const query = useQuery({
    queryKey: ['core-domain-summary'],
    queryFn: responsesApi.getCoreDomainSummary,
  });

  if (query.isLoading || !query.data) {
    return null;
  }

  const {
    faultManagement,
    faultManagementQuestionnaireCode,
    stability,
    stabilityQuestionnaireCode,
    combinedScore,
  } = query.data;
  if (
    questionnaireCode &&
    questionnaireCode !== faultManagementQuestionnaireCode && questionnaireCode !== stabilityQuestionnaireCode
  ) {
    return null;
  }

  const missing = [
    ...(faultManagement == null ? [{ code: faultManagementQuestionnaireCode, name: 'Core Fault Management' }] : []),
    ...(stability == null ? [{ code: stabilityQuestionnaireCode, name: 'Core Stability' }] : []),
  ];
  const tile = (value: number | null) => value?.toFixed(2) ?? '—';
  return (
    <SectionCard title="Core Domain combined score" collapsible={false} centered>
      <LevelTiles
        tiles={[
          { label: 'Fault Management', value: tile(faultManagement?.finalScore ?? null) },
          { label: 'Stability', value: tile(stability?.finalScore ?? null) },
          { label: 'Combined', value: tile(combinedScore), highlight: true },
        ]}
      />
      <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', mt: 1.5 }}>
        Combined is half Fault Management and half Stability, as in the Core Domain guideline.
      </Typography>
      {missing.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 1.5, mt: 2 }}>
          {missing.map((m) => (
            <Button key={m.code} component={Link} to={`/questionnaire/${m.code}`} variant="outlined">
              Open {m.name}
            </Button>
          ))}
        </Box>
      )}
    </SectionCard>
  );
}
