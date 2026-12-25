import type { HvsListItemDto, QuestionnaireVersionInfoDto } from '@anlet/shared';

// Questionnaire versions (QUESTIONNAIRE_VERSIONS_PLAN.md): a listing holds a project's current
// version of each assessment plus other versions that still hold results. Scores of different
// versions are shown side by side, never mixed.

/** One item per assessment — its current version — in the listing's order. */
export function assessments<T extends QuestionnaireVersionInfoDto>(items: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    if (seen.has(item.family)) continue;
    seen.add(item.family);
    result.push(items.find((i) => i.family === item.family && i.isCurrent) ?? item);
  }
  return result;
}

/** All listed versions of one assessment, newest first. */
export function versionsOf<T extends QuestionnaireVersionInfoDto>(items: T[], family: string): T[] {
  return items.filter((i) => i.family === family).sort((a, b) => b.version - a.version);
}

/** The version a dashboard opens on: the newest with results, so it is never empty while an
 * earlier version has some; the current one when none has any. */
export function defaultVersion(items: HvsListItemDto[], family: string): HvsListItemDto | undefined {
  const versions = versionsOf(items, family);
  return versions.find((v) => (v.submittedCount ?? 0) > 0) ?? versions.find((v) => v.isCurrent) ?? versions[0];
}

/** "Current version" / "Previous version" / "Newer version", relative to the project's own. */
export function versionRole(item: QuestionnaireVersionInfoDto, versions: QuestionnaireVersionInfoDto[]): string {
  if (item.isCurrent) return 'Current version';
  const current = versions.find((v) => v.isCurrent);
  return current && item.version > current.version ? 'Newer version' : 'Previous version';
}

/** The assessment's name without its version, where the version is shown separately. */
export function assessmentName(item: Pick<HvsListItemDto, 'name' | 'versionLabel'>): string {
  return item.name.replace(` ${item.versionLabel}`, '');
}

/** File-name part for exports: the questionnaire's code, plus its version when it has several. */
export function exportCode(q: { code: string; versionLabel: string | null }): string {
  return q.versionLabel ? `${q.code}-${q.versionLabel}` : q.code;
}

/** The same for a dashboard entry (a questionnaire or an HVS group). */
export function exportKey(entry: HvsListItemDto, versions: HvsListItemDto[]): string {
  return versions.length > 1 ? `${entry.key}-${entry.versionLabel}` : entry.key;
}
