import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { HvsListItemDto } from '@anlet/shared';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import { questionnaireApi } from '../api/questionnaireApi';
import { PageShell } from '../components/PageShell';
import { ChoiceCard } from '../components/ChoiceCard';
import { domainIcon } from '../lib/choiceIcons';
import { PageLoading } from '../components/Loading';

// Domain -> HVS picker for viewing results (FORTH_REVIEW.md items 5/6) — a structural copy
// of DomainPickerPage.tsx's click-based two-level list, but sourced from listHvsEntries so
// Core Fault Management + Stability collapse into one HVS entry here (unlike
// DomainPickerPage, which keeps them separate since they're independently answerable).
// ChoiceCard tiles (OVERVIEW.md item 5) replace the original plain stacked buttons.
export function ResultsPickerPage() {
  const navigate = useNavigate();
  const [selectedDomain, setSelectedDomain] = useState<string | null>(null);

  const hvsEntriesQuery = useQuery({ queryKey: ['hvs-entries'], queryFn: questionnaireApi.listHvsEntries });

  if (hvsEntriesQuery.isLoading) {
    return <PageLoading />;
  }
  if (!hvsEntriesQuery.data) {
    return <p>Something went wrong loading the available assessments.</p>;
  }

  // Only what this person started or submitted, in any version.
  const entries = hvsEntriesQuery.data.filter((e) => e.myStatus);
  const domains = [...new Set(entries.map((e) => e.networkType))];
  const entriesInDomain = entries.filter((e) => e.networkType === selectedDomain);

  function goToEntry(entry: HvsListItemDto) {
    if (entry.kind === 'group') navigate(`/results/hvs/${entry.key}`);
    // Nothing to show before submitting: straight back to the answers.
    else navigate(entry.myStatus === 'SUBMITTED' ? `/results/questionnaire/${entry.key}` : `/questionnaire/${entry.key}`);
  }

  if (entries.length === 0) {
    return (
      <PageShell title="Results" maxWidth={700}>
        <Typography sx={{ mb: 2 }}>No results yet. Your assessments appear here once you start answering.</Typography>
        <Button variant="contained" onClick={() => navigate('/domains')}>
          Choose an assessment
        </Button>
      </PageShell>
    );
  }

  return (
    <PageShell title="Results" maxWidth={700}>
      {!selectedDomain ? (
        <>
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
            Choose a domain
          </Typography>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2 }}>
            {domains.map((domain) => (
              <ChoiceCard key={domain} label={`${domain} Domain`} icon={domainIcon(domain)} onClick={() => setSelectedDomain(domain)} />
            ))}
          </Stack>
        </>
      ) : (
        <>
          <Button onClick={() => setSelectedDomain(null)} sx={{ mb: 2 }}>
            ← Back to domains
          </Button>
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
            {selectedDomain} Domain — choose an assessment
          </Typography>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2 }}>
            {entriesInDomain.map((entry) => (
              <ChoiceCard
                key={entry.key}
                label={entry.name}
                icon={domainIcon(entry.networkType)}
                description={`${entry.isCurrent ? '' : 'Previous version · '}${entry.myStatus === 'SUBMITTED' ? 'Submitted' : 'Started, not submitted'}`}
                onClick={() => goToEntry(entry)}
              />
            ))}
          </Stack>
        </>
      )}
    </PageShell>
  );
}
