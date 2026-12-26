import { EXTRAS, KNITS } from '../snobbird/closet.ts';
import { worth } from '../snobbird/mail.ts';
import { HOUSE } from '../snobbird/mansion.ts';
import { pay } from '../snobbird/missions.ts';
import type { Save } from '../snobbird/save.ts';
import { leftover, PRICE, TRINKETS } from '../snobbird/trove.ts';

/** What an account keeps. Whether there is sound is up to each device. */
export type Kept = Omit<Save, 'sound'>;

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export const pack = ({ sound: _, ...kept }: Save): Kept => copy(kept);

type Counts = Partial<Record<string, number>>;

function count(base: Counts, here: Counts, there: Counts): Counts {
  const names = new Set([...Object.keys(here), ...Object.keys(there)]);
  return Object.fromEntries([...names].map((n) => [n, Math.max(0, (there[n] ?? 0) + (here[n] ?? 0) - (base[n] ?? 0))]));
}

const join = (a: string[], b: string[]): string[] => [...new Set([...a, ...b])];

/** The same content in the same words, whatever order the names are in. */
export const words = (value: unknown): string => JSON.stringify(value, (_, part: unknown) => (
  part && typeof part === 'object' && !Array.isArray(part)
    ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
    : part
));

/**
 * Brings together what this device and the account have changed since they last agreed on base.
 * Numbers add up, collections are joined, and where only one can win it is the latest choice made here.
 */
export function merge(base: Kept, here: Kept, there: Kept): Kept {
  const choose = <K extends 'bird' | 'knit' | 'extras'>(key: K): Kept[K] =>
    (words(here[key]) === words(base[key]) ? there[key] : here[key]);
  // bought on two devices, paid once
  const back = [...KNITS, ...EXTRAS, ...HOUSE, ...TRINKETS.map((id) => ({ id: id as string, price: PRICE }))]
    .filter(({ id }) => here.owned.includes(id) && there.owned.includes(id) && !base.owned.includes(id))
    .reduce((sum, { price }) => sum + price, 0);
  // and a mission done on both pays once
  const twice = here.missions
    .filter((id) => there.missions.includes(id) && !base.missions.includes(id))
    .reduce((sum, id) => sum + pay(id), 0);
  // the same goes for the fan mail of one day
  const again = here.mail.day === there.mail.day && here.mail.day !== base.mail.day
    ? worth(Math.min(here.mail.row, there.mail.row)) : 0;
  // and for the fans at the bottom of an empty jar
  const same = here.box === there.box && here.box !== base.box && TRINKETS.every((id) => base.owned.includes(id)) ? leftover(here.box) : 0;
  const mail = here.mail.day === there.mail.day
    ? (here.mail.row > there.mail.row ? here.mail : there.mail)
    : here.mail.day > there.mail.day ? here.mail : there.mail;
  return copy({
    fans: Math.max(0, there.fans + here.fans - base.fans + back - twice - again - same),
    best: Math.max(here.best, there.best),
    rush: Math.max(here.rush, there.rush),
    copied: Math.max(here.copied, there.copied),
    judged: count(base.judged, here.judged, there.judged),
    eaten: count(base.eaten, here.eaten, there.eaten),
    owned: join(there.owned, here.owned),
    medals: join(there.medals, here.medals),
    missions: join(there.missions, here.missions),
    seen: join(there.seen, here.seen),
    mail,
    box: here.box > there.box ? here.box : there.box,
    bird: choose('bird'),
    knit: choose('knit'),
    extras: choose('extras'),
  });
}
