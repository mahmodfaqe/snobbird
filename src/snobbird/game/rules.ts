/** Everything that can come at the bird, in the order of the pictures in thumbs.webp. */
export const TOYS = ['cone', 'cactus', 'donut', 'duck', 'clock', 'ball', 'sandal', 'disco'] as const;
export type Toy = (typeof TOYS)[number];

export interface Tally {
  score: number;
  judged: number;
  level: number;
  /** all three from 0 to 100 */
  patience: number;
  drama: number;
  judgement: number;
}

/** patience lost with every hit */
export const HIT = 34;
/** fans and patience for letting a heart through */
export const LOVE = 100;
export const COMFORT = 17;
/** how many have to be judged before the next level */
export const PER_LEVEL = 8;

/** Points are multiplied by one more for every quarter of drama. */
export const times = (drama: number): number => 1 + Math.min(4, Math.floor(drama / 25));
