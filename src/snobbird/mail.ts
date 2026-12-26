import type { Save } from './save.ts';

export interface Mail {
  /** the day it was last opened, as 2026-12-26, or nothing */
  day: string;
  /** days in a row */
  row: number;
}

const FANS = 250;
const WEEK = 7;

/** The visitor's own calendar day, so many days from now. */
export function day(from = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + from);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

/** More for every day in a row, up to a week. */
export const worth = (row: number): number => FANS * Math.min(Math.max(row, 1), WEEK);

/** The fan mail of today: which day in a row it is and whether it still waits. A clock that was put back brings no second one. */
export function today({ mail }: Save): { row: number; waits: boolean } {
  if (mail.day >= day()) return { row: mail.row, waits: false };
  return { row: mail.day === day(-1) ? mail.row + 1 : 1, waits: true };
}

export function openMail(save: Save): void {
  const { row, waits } = today(save);
  if (!waits) return;
  save.mail = { day: day(), row };
  save.fans += worth(row);
}
