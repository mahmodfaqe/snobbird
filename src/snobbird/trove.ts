import { day } from './mail.ts';
import type { Save } from './save.ts';

/** Everything that comes out of the box, in the order of the pictures in trove.webp. */
export const TRINKETS = [
  'lantern', 'hoops', 'lace', 'button', 'charms', 'medallions', 'bouquet',
  'wrap', 'love', 'tennis', 'glitter', 'moonstone', 'butterfly', 'ribbon',
] as const;
export type Trinket = (typeof TRINKETS)[number];
export const isTrinket = (name: string): name is Trinket => (TRINKETS as readonly string[]).includes(name);

/** Where on the body a piece goes. Only one can be worn in each place. */
export type Slot = 'ears' | 'neck' | 'chest' | 'wrist' | 'finger' | 'hair';

interface Found {
  name: string;
  slot: Slot;
  /** 0 is found often, 1 less often, and 2 is a treasure */
  rank: 0 | 1 | 2;
  /** what its new owner has to say about it */
  words: string;
}

export const TROVE: Record<Trinket, Found> = {
  lantern: { name: 'Lantern earrings', slot: 'ears', rank: 2, words: 'They light up when they see me.' },
  hoops: { name: 'Hoop earrings', slot: 'ears', rank: 0, words: 'A parrot could sit in there. It may not.' },
  lace: { name: 'Lace earrings', slot: 'ears', rank: 1, words: 'Somebody is missing a tablecloth.' },
  button: { name: 'Button earrings', slot: 'ears', rank: 0, words: 'Somewhere a coat hangs open.' },
  charms: { name: 'Moon and stars', slot: 'neck', rank: 1, words: 'The sun was taken. By me.' },
  medallions: { name: 'Coin chain', slot: 'neck', rank: 1, words: 'So many heads, and none of them is mine.' },
  bouquet: { name: 'Flower brooch', slot: 'chest', rank: 2, words: 'At last, flowers that survive my glance.' },
  wrap: { name: 'Wrap bracelet', slot: 'wrist', rank: 0, words: 'It goes around me. Everything does.' },
  love: { name: 'LOVE bracelet', slot: 'wrist', rank: 0, words: 'It says LOVE. It means me.' },
  tennis: { name: 'Tennis bracelet', slot: 'wrist', rank: 1, words: 'I do not play. I win.' },
  glitter: { name: 'Disco ring', slot: 'finger', rank: 1, words: 'It can be seen from the moon. Good evening, moon.' },
  moonstone: { name: 'Moonstone ring', slot: 'finger', rank: 2, words: 'Cold, pale and beautiful. We are related.' },
  butterfly: { name: 'Butterfly clip', slot: 'hair', rank: 2, words: 'It has landed on the right head.' },
  ribbon: { name: 'The ribbon', slot: 'neck', rank: 2, words: 'Now the jar has nothing on.' },
};

/** What a second look into the box costs on the same day, in fans. The first one is free. */
export const PRICE = 2500;
/** how often each rank comes, and what it counts for the jury, in fans */
const OFTEN = [5, 3, 1.6];
export const WORTH = [4000, 8000, 15000];

export const found = ({ owned }: Save): Trinket[] => TRINKETS.filter((id) => owned.includes(id));

/** What comes out next: something that has not come before, and last of all the ribbon. Nothing, when the jar is empty. */
export function draw(save: Save): Trinket | null {
  const left = TRINKETS.filter((id) => id !== 'ribbon' && !save.owned.includes(id));
  if (left.length === 0) return save.owned.includes('ribbon') ? null : 'ribbon';
  let at = Math.random() * left.reduce((sum, id) => sum + OFTEN[TROVE[id].rank], 0);
  return left.find((id) => (at -= OFTEN[TROVE[id].rank]) < 0) ?? left[0];
}

/** Whether the box of today is still wrapped. A clock that was put back brings no second one. */
export const isWrapped = ({ box }: Save): boolean => box < day();

/** The fans that lie in the box when all the rest has been found: another number every day, the same on every device. */
export const leftover = (on: string): number =>
  500 + ([...on].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7) % 26) * 100;
