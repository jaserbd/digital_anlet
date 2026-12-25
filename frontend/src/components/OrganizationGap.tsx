import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { QuestionnaireDto } from '@anlet/shared';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { organizationGapQuery } from '../api/targetsApi';
import { gapTiles, shownGap } from '../lib/gap';
import { GapCapabilities, LevelTiles } from './GapView';
import { LevelRows, type LevelRow } from './LevelRows';
import { InlineLoading } from './Loading';
import { SectionCard } from './SectionCard';

/** Today, target and gap of an organization and its NatCos; tapping a NatCo shows its
 * capabilities. `canSetTargets`: Executives and Project Admins, who have the Targets page. */
export function OrganizationGap({
  organizationId,
  questionnaire,
  projectId,
  canSetTargets,
}: {
  organizationId: string;
  questionnaire: QuestionnaireDto;
  projectId?: string | null;
  canSetTargets: boolean;
}) {
  const [opCoId, setOpCoId] = useState<string | null>(null);
  const wholeQuery = useQuery(organizationGapQuery(organizationId, questionnaire.code, projectId));
  const natCoQuery = useQuery({
    ...organizationGapQuery(organizationId, questionnaire.code, projectId, opCoId),
    enabled: !!opCoId,
  });
  const whole = wholeQuery.data;
  const shown = opCoId ? natCoQuery.data : whole;

  if (wholeQuery.isLoading) return <InlineLoading />;
  if (!whole) return <Typography sx={{ mb: 3 }}>The targets couldn&apos;t be loaded.</Typography>;

  const hasTarget = !!whole.target || whole.natCos.some((n) => n.target);
  const row = (today: number | null, target: number | null, count: number): Pick<LevelRow, 'today' | 'target' | 'value' | 'detail'> => ({
    today,
    target,
    value: today != null && target != null ? shownGap(today, target) : '—',
    detail: count === 1 ? '1 submitted' : `${count} submitted`,
  });
  const natCoName = whole.natCos.find((n) => n.opCoId === opCoId)?.opCoName;

  return (
    <>
      <SectionCard
        title="Today and target"
        centered
        collapseKey={`${questionnaire.code}:Today and target`}
        action={
          canSetTargets && (
            <Button component={RouterLink} to={`/targets?assessment=${encodeURIComponent(questionnaire.code)}`} variant="outlined">
              {hasTarget ? 'Change targets' : 'Set a target'}
            </Button>
          )
        }
      >
        {!hasTarget && (
          <Typography color="text.secondary" sx={{ mb: 2, textAlign: 'center' }}>
            Set a target to see the gap and what is needed to close it.
          </Typography>
        )}
        {shown?.gap && <LevelTiles tiles={gapTiles(shown.gap.todayScore, shown.gap.targetLevel, shown.target?.year)} />}
        {whole.natCos.length > 1 && (
          <div style={{ marginTop: 20 }}>
            <LevelRows
              valueHeader="Gap"
              rows={[
                {
                  key: 'all',
                  label: 'Whole organization',
                  ...row(whole.todayScore, whole.target?.level ?? null, whole.submittedCount),
                  onClick: () => setOpCoId(null),
                  selected: !opCoId,
                },
                ...whole.natCos.map((n) => ({
                  key: n.opCoId ?? 'none',
                  label: n.opCoName ?? 'No NatCo yet',
                  ...row(n.todayScore, n.target?.level ?? null, n.submittedCount),
                  onClick: n.opCoId ? () => setOpCoId(n.opCoId) : undefined,
                  selected: !!n.opCoId && n.opCoId === opCoId,
                })),
              ]}
            />
          </div>
        )}
        {opCoId && natCoQuery.isLoading && <InlineLoading />}
        {opCoId && natCoQuery.isError && <Typography>This NatCo couldn&apos;t be loaded.</Typography>}
        {hasTarget && shown && !shown.gap && (
          <Typography color="text.secondary" sx={{ mt: 2, textAlign: 'center' }}>
            {shown.submittedCount === 0
              ? `No one${natCoName ? ` in ${natCoName}` : ''} has submitted this assessment yet.`
              : 'There is no target for the whole organization. Choose a NatCo to see its gap.'}
          </Typography>
        )}
      </SectionCard>
      {shown?.gap && (
        <>
          {natCoName && (
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5, textAlign: 'center' }}>
              {natCoName}
            </Typography>
          )}
          <GapCapabilities gap={shown.gap} questionnaire={questionnaire} />
        </>
      )}
    </>
  );
}
