import { useState } from 'react';
import type { HvsListItemDto } from '@anlet/shared';
import { assessments, defaultVersion, versionsOf } from './versions';

/** A dashboard's assessment + version choice (QUESTIONNAIRE_VERSIONS_PLAN.md). Picking another
 * assessment goes back to that assessment's default version. */
export function useHvsSelection(entries: HvsListItemDto[] | undefined) {
  const [family, setFamily] = useState('');
  const [versionKey, setVersionKey] = useState('');
  const items = entries ?? [];
  const options = assessments(items);
  const selected = options.find((o) => o.family === family) ?? options[0];
  const versions = selected ? versionsOf(items, selected.family) : [];
  const entry = versions.find((v) => v.key === versionKey) ?? (selected && defaultVersion(items, selected.family));
  return {
    options,
    versions,
    entry,
    selectAssessment: (nextFamily: string) => {
      setFamily(nextFamily);
      setVersionKey('');
    },
    selectVersion: setVersionKey,
  };
}

export type HvsSelection = ReturnType<typeof useHvsSelection>;
