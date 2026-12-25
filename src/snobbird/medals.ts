import { EXTRAS, KNITS } from './closet.ts';
import { DISHES, times, TOYS, type Tally } from './game/rules.ts';
import { names } from '../veldrah/names.ts';
import { keep, type Save } from './save.ts';

/** What has happened in the game that is running, or in none. */
export interface Deeds {
  tally: Tally | null;
  /** judged one after the other without a hit or a broken heart */
  row: number;
  hits: number;
  mirrors: number;
}

export interface Medal {
  id: string;
  name: string;
  how: string;
  /** strokes of its sign in a box of 24 by 24 */
  sign: string;
  won(save: Save, deeds: Deeds): boolean;
}

const EYE = 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z';

export const MEDALS: Medal[] = [
  {
    id: 'first', name: 'First glare', how: 'Judge something.',
    sign: `${EYE}M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z`,
    won: (save, { tally }) => (tally?.judged ?? 0) > 0 || Object.values(save.judged).some((many) => many > 0),
  },
  {
    id: 'row', name: 'Cold eye', how: 'Judge 15 in a row.',
    sign: 'M2.5 10.5h19M5 10.5a7 7 0 0 0 14 0M9.5 10.5a2.5 2.5 0 0 0 5 0M12 20.5v-1.5M6.5 19l.8-1.3M17.5 19l-.8-1.3',
    won: (_, { row }) => row >= 15,
  },
  {
    id: 'drama', name: 'Drama queen', how: 'Reach x5.',
    sign: 'M4.5 4.5c4.5 1.8 10.5 1.8 15 0V12c0 4.5-3.2 8-7.5 8s-7.5-3.5-7.5-8zM8 10h2.5M13.5 10H16M8.8 15.5c2-1.8 4.4-1.8 6.4 0',
    won: (_, { tally }) => times(tally?.drama ?? 0) >= 5,
  },
  {
    id: 'calm', name: 'Untouchable', how: 'Reach level 4 without a hit.',
    sign: 'M4.5 20C5 11 10 4.5 20 4c0 9.5-6 13-12.5 13M4.5 20 13 11',
    won: (_, { tally, hits }) => (tally?.level ?? 0) >= 4 && hits === 0,
  },
  {
    id: 'dinner', name: 'Fine dining', how: 'Eat pasta, shawarma and pizza.',
    sign: 'M3 17.5h18M5 17.5a7 7 0 0 1 14 0M12 10.5V8.6M10.6 7.2a1.4 1.4 0 1 1 2.8 0 1.4 1.4 0 0 1-2.8 0M4.5 20.5h15',
    won: (save) => DISHES.every((dish) => (save.eaten[dish] ?? 0) > 0),
  },
  {
    id: 'vain', name: 'Mirror, mirror', how: 'Look into the mirror.',
    sign: 'M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 15v6M9.5 9.5l3-3',
    won: (_, { mirrors }) => mirrors > 0,
  },
  {
    id: 'all', name: 'Connoisseur', how: 'Judge 10 of every kind.',
    sign: 'M11 4a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM16.5 10.5c3 3 3 7.5-1 10M8.5 9.5a2.5 2.5 0 0 1 2.5-2.5',
    won: (save) => TOYS.every((kind) => (save.judged[kind] ?? 0) >= 10),
  },
  {
    id: 'famous', name: 'Famous', how: 'Win 10,000 fans in one game.',
    sign: 'M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.1L6.4 20l1.3-6.2L3 9.5l6.3-.7z',
    won: (save, { tally }) => Math.max(save.best, tally?.score ?? 0) >= 10000,
  },
  {
    id: 'closet', name: 'Full closet', how: 'Own everything in the shop.',
    sign: 'M10 6a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9v1.4L3.5 16.5c-.9.7-.4 2 .7 2h15.6c1.1 0 1.6-1.3.7-2L12 10.2',
    won: (save) => [...KNITS, ...EXTRAS].every(({ id }) => save.owned.includes(id)),
  },
  {
    id: 'ember', name: 'Fire keeper', how: 'Give the fire of Veldrah a name.',
    sign: 'M12 3c.6 3.6 6 5.6 6 11a6 6 0 0 1-12 0c0-2.4 1.2-3.8 2.4-5 .3 1.6 1 2.4 1.9 2.7C10 8.6 10.6 5.4 12 3zM12 20c-1.6 0-2.6-1.1-2.6-2.6 0-1.6 1.5-2.3 2.6-3.9 1.1 1.6 2.6 2.3 2.6 3.9 0 1.5-1 2.6-2.6 2.6z',
    won: () => names().length > 0,
  },
];

export const NO_DEEDS: Deeds = { tally: null, row: 0, hits: 0, mirrors: 0 };

/** Hands out what has been earned and returns the first new medal. */
export function award(save: Save, deeds: Deeds): Medal | undefined {
  const fresh = MEDALS.filter((m) => !save.medals.includes(m.id) && m.won(save, deeds));
  if (fresh.length === 0) return undefined;
  save.medals.push(...fresh.map((m) => m.id));
  keep(save);
  return fresh[0];
}
