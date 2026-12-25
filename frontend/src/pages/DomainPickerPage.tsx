import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { QuestionnaireSummaryDto } from '@anlet/shared';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import { questionnaireApi } from '../api/questionnaireApi';
import { PageShell } from '../components/PageShell';
import { AssessmentCard } from '../components/AssessmentCard';
import { ChoiceCard } from '../components/ChoiceCard';
import { assessments, versionsOf } from '../lib/versions';
import { domainIcon, hvsIcon } from '../lib/choiceIcons';
import { IN_REVIEW_TOOLTIP, hvsLabel, withReviewTag } from '../lib/inReview';
import { PageLoading } from '../components/Loading';

// HVS-category-first, then Domain (OVERVIEW.md item 1 — was Domain-first). Selecting a
// (hvsCategory, networkType) pair resolves straight to its questionnaire when there's exactly
// one match (true for all questionnaires today); a future HVS with multiple matching
// questionnaires per domain falls back to a plain assessment-picker list instead of guessing.
// ChoiceCard tiles (OVERVIEW.md item 5) replace the original plain stacked buttons.
export function DomainPickerPage() {
  const [selectedHvs, setSelectedHvs] = useState<string | null>(null);

  const questionnairesQuery = useQuery({
    queryKey: ['questionnaires'],
    queryFn: questionnaireApi.list,
  });

  if (questionnairesQuery.isLoading) {
    return <PageLoading />;
  }
  if (!questionnairesQuery.data) {
    return <p>Something went wrong loading the available assessments.</p>;
  }

  // One entry per assessment — its current version; other versions the person answered show under it.
  const current = assessments(questionnairesQuery.data);
  const hvsCategories = [...new Set(current.map((q) => q.hvsCategory))];
  const questionnairesInHvs = current.filter((q) => q.hvsCategory === selectedHvs);
  const domainsInHvs = [...new Set(questionnairesInHvs.map((q) => q.networkType))];

  function assessmentCard(q: QuestionnaireSummaryDto, label: string) {
    const others = versionsOf(questionnairesQuery.data!, q.family).filter((v) => v.code !== q.code && v.myResponse);
    return <AssessmentCard key={q.code} current={q} others={others} label={label} icon={domainIcon(q.networkType)} />;
  }

  return (
    <PageShell title="Anlet" maxWidth={700}>
      {!selectedHvs ? (
        <>
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
            Choose an HVS
          </Typography>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2 }}>
            {hvsCategories.map((hvs) => {
              const label = hvsLabel(hvs, questionnairesQuery.data);
              return (
                <ChoiceCard
                  key={hvs}
                  label={label}
                  icon={hvsIcon(hvs)}
                  description={label !== hvs ? IN_REVIEW_TOOLTIP : undefined}
                  onClick={() => setSelectedHvs(hvs)}
                />
              );
            })}
          </Stack>
        </>
      ) : (
        <>
          <Button onClick={() => setSelectedHvs(null)} sx={{ mb: 2 }}>
            ← Back to HVS
          </Button>
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
            {hvsLabel(selectedHvs, questionnairesQuery.data)} — choose a domain
          </Typography>
          <Stack spacing={3}>
            {domainsInHvs.map((domain) => {
              const matches = questionnairesInHvs.filter((q) => q.networkType === domain);
              return matches.length === 1 ? (
                assessmentCard(matches[0]!, withReviewTag(`${domain} Domain`, matches[0]!.inReview))
              ) : (
                <Box key={domain}>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                    {domain} Domain — choose an assessment
                  </Typography>
                  <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2 }}>
                    {matches.map((q) => assessmentCard(q, q.name))}
                  </Stack>
                </Box>
              );
            })}
            {domainsInHvs.length === 0 && <Typography>No assessments available for this HVS yet.</Typography>}
          </Stack>
        </>
      )}
    </PageShell>
  );
}
