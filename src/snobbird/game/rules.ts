/** Everything that can come at the bird, in the order of the pictures in thumbs.webp. */
export const TOYS = ['cone', 'cactus', 'donut', 'duck', 'clock', 'ball', 'sandal', 'disco'] as const;
export type Toy = (typeof TOYS)[number];
/** What the bird eats, in the order of the menu. */
export const DISHES = ['pasta', 'shawarma', 'pizza', 'burger', 'dolma', 'gelato'] as const;
export type Dish = (typeof DISHES)[number];
export const isDish = (kind: string): kind is Dish => (DISHES as readonly string[]).includes(kind);
/** All that moves in the game. Hearts and dishes are let through, the mirror only passes by. */
export type Kind = Toy | Dish | 'heart' | 'mirror';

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
/** seconds for which a look into the mirror slows everything else, and how slow */
export const VANITY = 5;
export const SLOW = 0.3;
/** how many have to be judged before the next level */
export const PER_LEVEL = 8;

/** how often what comes is made of gold, and how many times the fans it brings */
export const GOLDEN = 0.08;
export const CARAT = 5;
/** every so many levels a giant comes: its size, the seconds of staring it takes, and how many times the fans it brings */
export const GIANT = { every: 3, size: 2.1, tough: 2.8, worth: 10 };
/** how much of a giant the glare takes away */
export const DENT = 0.6;
/** What makes a thing special. */
export type Rare = 'gold' | 'giant' | null;
/** how many have to be judged before the glare is ready */
export const CHARGE = 12;

/**
 * A rush lasts as long as the patience, which runs out by itself after so many seconds. A hit costs a part of
 * it, hearts and food give some back, there is more gold, and it begins as fast as a later level.
 */
export const RUSH = { seconds: 60, hit: 9, comfort: 5, gold: 0.2, ahead: 3 };

/** Points are multiplied by one more for every quarter of drama. */
export const times = (drama: number): number => 1 + Math.min(4, Math.floor(drama / 25));
