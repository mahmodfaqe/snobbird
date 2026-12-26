import { comma, t } from '../i18n/language.ts';

const KEY = 'veldrah';
const MOST = 60;
/** how many are called by name, the others are only counted */
const CALLED = 3;

/** The names given to the fire, on this device only. */
export function names(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(kept) ? kept.filter((n): n is string => typeof n === 'string' && n !== '') : [];
  } catch {
    return [];
  }
}

/** Keeps a name; one that is given again moves to the end. */
export function take(name: string): string[] {
  const all = [...names().filter((n) => n !== name), name].slice(-MOST);
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // private windows may refuse storage; then the name lasts as long as the visit
  }
  return all;
}

/** "Dara, Sara and 4 more". Marks around each name keep right-to-left names in their place. */
export function list(all: string[]): string {
  const called = all.slice(-CALLED).reverse().map((n) => `\u2068${n}\u2069`);
  const more = all.length - called.length;
  if (more > 0) called.push(t('{n} more', { n: more }));
  const last = called.pop() ?? '';
  return called.length ? t('{names} and {last}', { names: called.join(comma), last }) : last;
}
