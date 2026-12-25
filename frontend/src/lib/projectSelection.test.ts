import { describe, expect, it } from 'vitest';
import type { HvsListItemDto } from '@anlet/shared';
import { projectSelection, switchVersion } from './projectSelection';

const entry = (code: string, family: string, version: number, questionnaireCodes = [code]) =>
  ({ key: code, family, version, isCurrent: false, questionnaireCodes }) as HvsListItemDto;
const ran2 = entry('RAN2', 'RAN', 1);
const ran3 = entry('RAN3', 'RAN', 2);
const core = entry('CORE', 'CORE', 1, ['FM', 'ST']);

describe('projectSelection', () => {
  it('offers each assessment once, with the version the project uses', () => {
    const items = projectSelection([ran3, ran2, core], ['RAN2', 'FM', 'ST']);
    expect(items.map((i) => [i.family, i.selected?.key, i.latest.key])).toEqual([
      ['RAN', 'RAN2', 'RAN3'],
      ['CORE', 'CORE', 'CORE'],
    ]);
    expect(projectSelection([ran3, ran2, core], ['FM'])[1]!.selected).toBeNull();
  });

  it('switches one assessment and leaves the others alone', () => {
    expect(switchVersion(['FM', 'RAN2', 'ST'], ran2, ran3)).toEqual(['FM', 'ST', 'RAN3']);
  });
});
