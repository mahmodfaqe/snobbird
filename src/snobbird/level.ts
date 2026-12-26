import type { Save } from './save.ts';

const WORTH = { judged: 10, eaten: 25, medal: 150, mission: 100 };
/** The step from level n to the next one takes n times as much. */
const STEP = 100;

export interface Standing {
  level: number;
  /** points since the last level, and how many the next one takes */
  has: number;
  needs: number;
}

const sum = (counts: Partial<Record<string, number>>): number => Object.values(counts).reduce<number>((all, n) => all + (n ?? 0), 0);

/** The level follows from what has been done, so it needs no place of its own in what is saved. */
export function standing(save: Save): Standing {
  const points = sum(save.judged) * WORTH.judged + sum(save.eaten) * WORTH.eaten
    + save.medals.length * WORTH.medal + save.missions.length * WORTH.mission;
  const level = Math.floor((1 + Math.sqrt(1 + (8 * points) / STEP)) / 2);
  return { level, has: points - (STEP * level * (level - 1)) / 2, needs: STEP * level };
}
