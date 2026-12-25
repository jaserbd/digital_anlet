// Levels 1-4 in plain words (PRE_CONSULTANT_PLAN.md M1). The questionnaires end
// at 4, so level 5 can't be a target.
export const LEVELS = [1, 2, 3, 4] as const;
export const MAX_LEVEL = 4;

export const LEVEL_MEANINGS: Record<(typeof LEVELS)[number], string> = {
  1: 'People do the work, tools help',
  2: 'Systems follow rules that people define',
  3: 'Intelligent models advise, people confirm',
  4: 'Systems act by themselves in most tasks',
};

/** Position on a 0-4 scale, in percent. */
export function levelPercent(level: number): number {
  return Math.min(100, Math.max(0, (level / MAX_LEVEL) * 100));
}
