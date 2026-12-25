import { describe, expect, it } from 'vitest';
import type { HvsListItemDto } from '@anlet/shared';
import { assessmentName, assessments, defaultVersion, versionRole, versionsOf } from './versions';

const item = (key: string, family: string, version: number, isCurrent: boolean, submittedCount: number | null = null) =>
  ({ key, family, version, isCurrent, submittedCount }) as HvsListItemDto;

const moved = [item('ran3', 'ran', 2, true, 0), item('ran2', 'ran', 1, false, 18), item('ip', 'ip', 1, true)];

describe('questionnaire versions', () => {
  it('lists each assessment once, as its current version', () => {
    expect(assessments(moved).map((i) => i.key)).toEqual(['ran3', 'ip']);
    const notMoved = [item('ran3', 'ran', 2, false, 0), item('ran2', 'ran', 1, true, 18)];
    expect(assessments(notMoved).map((i) => i.key)).toEqual(['ran2']);
  });

  it('opens on the newest version that has results', () => {
    expect(defaultVersion(moved, 'ran')?.key).toBe('ran2');
    expect(defaultVersion([item('ran3', 'ran', 2, true, 1), moved[1]!], 'ran')?.key).toBe('ran3');
  });

  it('opens on the current version when nobody has submitted anything', () => {
    expect(defaultVersion([item('ran3', 'ran', 2, false, 0), item('ran2', 'ran', 1, true, 0)], 'ran')?.key).toBe('ran2');
    expect(defaultVersion(moved, 'ip')?.key).toBe('ip');
  });

  it('drops the version from a name, keeping the review tag', () => {
    expect(assessmentName({ name: 'RAN Fault Management v3.0.1 (R)', versionLabel: 'v3.0.1' })).toBe('RAN Fault Management (R)');
    expect(assessmentName({ name: 'IP Network Fault Management', versionLabel: 'v1' })).toBe('IP Network Fault Management');
  });

  it('names versions relative to the current one', () => {
    const versions = versionsOf(moved, 'ran');
    expect(versions.map((v) => versionRole(v, versions))).toEqual(['Current version', 'Previous version']);
    const older = [item('ran3', 'ran', 2, false), item('ran2', 'ran', 1, true)];
    expect(versionRole(older[0]!, older)).toBe('Newer version');
  });
});
