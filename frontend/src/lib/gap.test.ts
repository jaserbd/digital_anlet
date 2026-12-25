import { describe, expect, it } from 'vitest';
import type { OrganizationGapDto, QuestionnaireDto } from '@anlet/shared';
import { buildGapPdfSections, buildOrganizationGapSheets, gapRows, shownGap } from './gap';

const questionnaire = {
  questions: [
    { id: 'a', serviceCapability: 'Prediction', options: [{ option: 'A', criteria: 4, text: 'Automatic' }, { option: 'B', criteria: 3, text: 'Assisted' }] },
    { id: 'b', serviceCapability: 'Locating', options: [{ option: 'A', criteria: 4, text: 'By itself' }] },
  ],
} as unknown as QuestionnaireDto;
const gap = {
  targetLevel: 4,
  todayScore: 2.0825,
  gap: 1.9175,
  questions: [
    { questionId: 'b', todayLevel: 4, targetLevel: 4, scoreEffect: 0, todayOption: null, neededOption: 'A' as const },
    { questionId: 'a', todayLevel: 3, targetLevel: 4, scoreEffect: 0.5, todayOption: 'B' as const, neededOption: 'A' as const },
  ],
};

describe('gap', () => {
  it('keeps the given order and the questionnaire’s own numbers and wording', () => {
    expect(gapRows(gap, questionnaire)).toMatchObject([
      { label: 'Q2 · Locating', todayText: null, neededText: 'By itself' },
      { label: 'Q1 · Prediction', todayText: 'Assisted', neededText: 'Automatic' },
    ]);
  });

  it('shows a gap that adds up with the rounded score', () => {
    expect(shownGap(2.0825, 4)).toBe('1.92');
    expect(shownGap(2.75, 4)).toBe((4 - Number((2.75).toFixed(2))).toFixed(2));
    expect(shownGap(4, 3)).toBe('0.00');
  });

  it('exports the gap, and nothing without a target', () => {
    expect(JSON.stringify(buildGapPdfSections(gap, questionnaire))).toContain('Today: 2.08 · Target: 4 · Gap: 1.92');
    const base: OrganizationGapDto = { questionnaireCode: 'x', target: null, submittedCount: 1, todayScore: 2, gap: null, natCos: [] };
    expect(buildOrganizationGapSheets(base, questionnaire)).toEqual([]);
    expect(
      buildOrganizationGapSheets(
        { ...base, gap, natCos: [{ opCoId: 'k', opCoName: 'Kenya', submittedCount: 1, todayScore: 2.5, target: { level: 4, year: null } }] },
        questionnaire,
      ).map((s) => s.name),
    ).toEqual(['Targets', 'Gap']);
  });
});
