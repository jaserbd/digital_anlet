import type { HvsListItemDto } from '@anlet/shared';
import { assessments, versionsOf } from './versions';

// A project's questionnaire choice per assessment, not per version (QUESTIONNAIRE_VERSIONS_PLAN.md).
export interface ProjectAssessment {
  family: string;
  versions: HvsListItemDto[]; // newest first
  latest: HvsListItemDto;
  selected: HvsListItemDto | null; // the version the project works with
}

export function projectSelection(entries: HvsListItemDto[], codes: string[]): ProjectAssessment[] {
  return assessments(entries).map(({ family }) => {
    const versions = versionsOf(entries, family);
    return {
      family,
      versions,
      latest: versions[0]!,
      selected: versions.find((v) => v.questionnaireCodes.every((code) => codes.includes(code))) ?? null,
    };
  });
}

/** The project's codes with one version of an assessment replaced by another. */
export function switchVersion(codes: string[], from: HvsListItemDto, to: HvsListItemDto): string[] {
  return [...codes.filter((code) => !from.questionnaireCodes.includes(code)), ...to.questionnaireCodes];
}
