import { prisma } from '../../lib/prisma';

// Questionnaire versions (QUESTIONNAIRE_VERSIONS_PLAN.md). Each version is its own Questionnaire
// row, tied together by `family`. A project works with at most one version per family — its
// "current" one. Once an Admin moves it to another version, the old one is read-only there: its
// results stay visible, but answers can't be started or changed. Outside projects the newest is
// offered, but nobody decides on a move there, so nothing is ever locked.

interface VersionFields {
  name: string;
  version: number;
  sourceVersion: string | null;
}

export function versionLabel(q: Pick<VersionFields, 'version' | 'sourceVersion'>): string {
  return `v${q.sourceVersion ?? q.version}`;
}

/** The name with its version ("RAN Fault Management v3.0.1"), only when there are several versions.
 * The "(R)" tag stays last. */
export function versionedName(q: VersionFields, familySize: number): string {
  if (familySize < 2) return q.name;
  const [, base, tag] = /^(.*?)(\s*\(R\))?$/.exec(q.name)!;
  return `${base} ${versionLabel(q)}${tag ?? ''}`;
}

/** The newest item of each family. */
export function newestPerFamily<T extends { family: string; version: number }>(items: T[]): T[] {
  const byFamily = new Map<string, T>();
  for (const item of items) {
    const known = byFamily.get(item.family);
    if (!known || item.version > known.version) byFamily.set(item.family, item);
  }
  return [...byFamily.values()];
}

/**
 * The version that replaces this questionnaire in a project, or null if it is the current one, if
 * there is no project (nothing is locked outside projects) — or if the project has no version of this assessment selected at all:
 * deselecting an assessment has never locked the answers already given.
 */
export async function findSupersedingVersion(questionnaireId: string, projectId: string | null) {
  if (!projectId) return null;
  const own = await prisma.questionnaire.findUniqueOrThrow({
    where: { id: questionnaireId },
    select: { family: true },
  });
  const current = await prisma.questionnaire.findFirst({
    where: { family: own.family, isActive: true, projects: { some: { projectId } } },
    orderBy: { version: 'desc' },
    select: { id: true, code: true, version: true, sourceVersion: true },
  });
  return current && current.id !== questionnaireId ? current : null;
}
