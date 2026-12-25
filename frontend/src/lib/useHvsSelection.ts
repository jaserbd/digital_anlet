import { useSearchParams } from 'react-router-dom';
import type { HvsListItemDto } from '@anlet/shared';
import { assessments, defaultVersion, versionsOf } from './versions';

/** A dashboard's assessment + version choice (QUESTIONNAIRE_VERSIONS_PLAN.md). Picking another
 * assessment goes back to that assessment's default version. Kept in the address, so Back (e.g. from the
 * Targets page) and refresh return to the same assessment. */
export function useHvsSelection(entries: HvsListItemDto[] | undefined) {
  const [params, setParams] = useSearchParams();
  const family = params.get('hvs');
  const versionKey = params.get('version');
  const update = (changes: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  const items = entries ?? [];
  const options = assessments(items);
  const selected = options.find((o) => o.family === family) ?? options[0];
  const versions = selected ? versionsOf(items, selected.family) : [];
  const entry = versions.find((v) => v.key === versionKey) ?? (selected && defaultVersion(items, selected.family));
  return {
    options,
    versions,
    entry,
    selectAssessment: (nextFamily: string) => update({ hvs: nextFamily, version: null }),
    selectVersion: (key: string) => update({ version: key }),
  };
}

export type HvsSelection = ReturnType<typeof useHvsSelection>;
