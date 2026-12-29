import { figures, t } from '../i18n/language.ts';
import type { Extra } from './bird/wardrobe.ts';
import type { Dish, Toy } from './game/rules.ts';
import { day, type Mail } from './mail.ts';

/** What is kept between visits, on this device and in the account if there is one. */
export interface Save {
  fans: number;
  best: number;
  /** the most fans won in one rush */
  rush: number;
  /** the longest row of signs repeated without a mistake */
  copied: number;
  judged: Partial<Record<Toy, number>>;
  eaten: Partial<Record<Dish, number>>;
  owned: string[];
  bird: string;
  knit: string;
  extras: Extra[];
  medals: string[];
  /** missions that have been paid */
  missions: string[];
  /** acts and other things that have happened at least once */
  seen: string[];
  mail: Mail;
  /** the day on which the box was last unwrapped, as in mail */
  box: string;
  sound: boolean;
}

const KEY = 'snobbird';

export const fresh = (): Save => ({
  fans: 12400, best: 0, rush: 0, copied: 0, judged: {}, eaten: {}, owned: ['cherry'], bird: 'snobsworth', knit: 'cherry', extras: [], medals: [], missions: [], seen: [], mail: { day: '', row: 0 }, box: '', sound: true,
});

function stored(): Save | null {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (kept && typeof kept === 'object') return repair(kept);
  } catch {
    // private windows may refuse storage; the page then starts afresh each time
  }
  return null;
}

export const load = (): Save => stored() ?? fresh();

/** Takes over only what has the expected type, so that a damaged entry cannot stop the page. */
export function repair(kept: Partial<Save>): Save {
  const save = fresh();
  for (const key of Object.keys(save) as (keyof Save)[]) {
    const value = kept[key];
    const usual = save[key];
    if (value && typeof value === typeof usual && Array.isArray(value) === Array.isArray(usual)) {
      Object.assign(save, { [key]: value });
    }
  }
  // the same inside the lists and the counts
  for (const list of ['owned', 'extras', 'medals', 'missions', 'seen'] as const) {
    Object.assign(save, { [list]: (save[list] as unknown[]).filter((id) => typeof id === 'string') });
  }
  for (const counts of ['judged', 'eaten'] as const) {
    Object.assign(save, { [counts]: Object.fromEntries(Object.entries(save[counts]).filter(([, n]) => Number.isFinite(n) && n > 0)) });
  }
  // a clock that once ran far ahead must not keep the mail and the box away for years
  const latest = day(1);
  if (typeof save.mail.day !== 'string' || save.mail.day > latest || !(save.mail.row >= 0)) save.mail = fresh().mail;
  if (save.box > latest) save.box = '';
  if (kept.sound === false) save.sound = false;
  if (kept.fans === 0) save.fans = 0;
  return save;
}

const listeners: (() => void)[] = [];

/** Calls back each time something was saved. */
export const whenKept = (listener: () => void): void => { listeners.push(listener); };

export function keep(save: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // nothing to do: the visit goes on without being remembered
  }
  for (const listener of listeners) listener();
}

/** Keeps up with a second window of the same browser, so that neither undoes what the other did. */
export function follow(save: Save, changed: () => void): void {
  const again = (): void => {
    Object.assign(save, stored());
    changed();
  };
  addEventListener('storage', (e) => {
    if (e.key === KEY) again();
  });
  // a page that the browser has kept for the way back has slept through all of that
  addEventListener('pageshow', (e) => {
    if (e.persisted) again();
  });
}

/** 950, 12.4k, 1.2m */
export function short(n: number): string {
  if (n < 1000) return figures(String(n));
  if (n < 999950) return t('{n}k', { n: figures((Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, '')) });
  return t('{n}m', { n: figures((Math.floor(n / 1e5) / 10).toFixed(1).replace(/\.0$/, '')) });
}
