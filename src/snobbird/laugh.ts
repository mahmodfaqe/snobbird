import { smoothstep } from './bird/sdf.ts';

/** Seconds from the start: when it can no longer hold the laugh in, when it needs a rest, and when it remembers who it is. */
export const BURST = 0.62;
export const SPENT = 3.25;
export const SOBER = 4.35;
export const LAUGH = 5;

export interface Ha {
  at: number;
  length: number;
  /** pitch in hertz */
  pitch: number;
  loud: number;
}

const ha = (at: number, pitch: number, loud: number, length = 0.17): Ha => ({ at, length, pitch, loud });

/** One peal, a breath, a second one, and what is left of it. The bill and the sound both go by this list. */
export const HAS: Ha[] = [
  ha(BURST, 520, 1, 0.24), ha(0.9, 480, 0.95), ha(1.1, 455, 0.9), ha(1.3, 430, 0.85), ha(1.5, 405, 0.75),
  ha(1.98, 560, 1, 0.24), ha(2.26, 505, 0.95), ha(2.46, 470, 0.88), ha(2.66, 440, 0.78), ha(2.86, 410, 0.66),
  ha(3.42, 380, 0.42), ha(3.76, 350, 0.3),
];
/** It gasps for air before the second peal. */
export const GASP = 1.74;

/** How hard it laughs at this moment, 0 to 1: up with every ha and down again. */
export function heave(t: number): number {
  let most = 0;
  for (const { at, length, loud } of HAS) {
    most = Math.max(most, loud * smoothstep(at - 0.03, at + 0.045, t) * (1 - smoothstep(at + length * 0.5, at + length + 0.06, t)));
  }
  return most;
}
