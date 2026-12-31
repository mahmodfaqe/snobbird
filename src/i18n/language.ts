import '../app/moved.ts';
import { all } from '../shared/dom.ts';

export type Lang = 'en' | 'ckb' | 'ar' | 'tr' | 'fa';
/** The English words, and what stands for them. */
export type Words = Record<string, string>;

/** Each under its own name. */
export const LANGS: Record<Lang, string> = { ckb: 'کوردی', ar: 'العربية', tr: 'Türkçe', fa: 'فارسی', en: 'English' };
const KEY = 'snobbird-lang';
const isLang = (name: unknown): name is Lang => typeof name === 'string' && Object.keys(LANGS).includes(name);

/** What the visitor has chosen, or the first language of the browser that the page knows. */
function choose(): Lang {
  const asked = new URLSearchParams(location.search).get('lang');
  if (isLang(asked)) return asked;
  try {
    const kept = localStorage.getItem(KEY);
    if (isLang(kept)) return kept;
  } catch {
    // without storage the browser decides each time
  }
  for (const name of navigator.languages ?? []) {
    const short = name.toLowerCase().split('-')[0];
    if (short === 'ku') return 'ckb';
    if (isLang(short)) return short;
  }
  return 'en';
}

export let lang = choose();

const BOOKS: Partial<Record<Lang, () => Promise<{ default: Words }>>> = {
  ckb: () => import('./ckb.ts'), ar: () => import('./ar.ts'), tr: () => import('./tr.ts'), fa: () => import('./fa.ts'),
};
let words: Words = {};
try {
  words = (await BOOKS[lang]?.())?.default ?? {};
} catch (error) {
  // English from left to right is better than English in a page for another language
  console.warn('Translation unavailable', error);
  lang = 'en';
}
/** Written from right to left, in letters that are joined. */
export const joined = lang === 'ckb' || lang === 'ar' || lang === 'fa';
document.documentElement.lang = lang;
document.documentElement.dir = joined ? 'rtl' : 'ltr';

// the other page has the same choice of languages, and this one may have been kept for the way back
addEventListener('pageshow', (e) => {
  if (e.persisted && choose() !== lang) location.reload();
});

const DIGITS: Partial<Record<Lang, string>> = { ckb: '٠١٢٣٤٥٦٧٨٩', ar: '٠١٢٣٤٥٦٧٨٩', fa: '۰۱۲۳۴۵۶۷۸۹' };

/** The digits and the marks between them as the language writes them; the figures come in the English way. */
export function figures(text: string): string {
  if (lang === 'tr') return text.replace(/[.,]/g, (mark) => (mark === '.' ? ',' : '.'));
  const digits = DIGITS[lang];
  return digits ? text.replace(/[0-9]/g, (d) => digits[Number(d)]).replace(/,/g, '٬').replace(/\./g, '٫') : text;
}

export const num = (n: number): string => figures(n.toLocaleString('en'));

/**
 * The words for an English text, with what belongs into its {places}. Two meanings of the same English words
 * are told apart by something behind a #, which is never shown.
 */
export function t(text: string, places: Record<string, string | number> = {}): string {
  if (!text) return '';
  if (import.meta.env?.DEV && lang !== 'en' && !(text in words)) console.warn(`No ${lang} for: ${text}`);
  return (words[text] ?? text.replace(/#\w+$/, ''))
    .replace(/\{(\w+)\}/g, (_, name: string) => {
      const value = places[name] ?? '';
      return typeof value === 'number' ? num(value) : value;
    });
}

export const comma = joined ? '، ' : ', ';
/** Kurdish is unknown to some browsers here, and it has no capitals anyway. */
const cased = lang === 'ckb' ? 'en' : lang;
export const lower = (text: string): string => text.toLocaleLowerCase(cased);
/** With a capital at the beginning. */
export const capital = (text: string): string => text.charAt(0).toLocaleUpperCase(cased) + text.slice(1);

/** Attributes that hold words. The last two are shown by the style sheet. */
const SPOKEN = ['aria-label', 'placeholder', 'alt', 'data-yes', 'data-no'];

/** Translates what stands in the page itself. Whatever is not in the book, such as names and numbers, stays. */
export function translate(root: Element): void {
  if (lang === 'en') return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue ?? '';
    const key = text.trim();
    if (key && key in words && !node.parentElement?.closest('[data-letters], script, style')) {
      node.nodeValue = text.replace(key, () => words[key]);
    }
  }
  for (const name of SPOKEN) {
    for (const element of all(`[${name}]`, root)) {
      const key = element.getAttribute(name) ?? '';
      // a heading has its two lines in one entry
      if (key in words) element.setAttribute(name, words[key].replace('|', ' '));
    }
  }
}

/** The two lines of a heading. */
export const lines = (heading: string): string[] => (words[`${heading}#lines`] ?? words[heading] ?? '').split('|');

/** Opens the list of languages. The page starts again in the one that is picked. */
export function setUpLanguages(button: HTMLButtonElement, list: HTMLElement): void {
  const show = (on: boolean): void => {
    list.hidden = !on;
    button.setAttribute('aria-expanded', String(on));
  };
  list.replaceChildren(...(Object.keys(LANGS) as Lang[]).map((name) => {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.lang = name;
    choice.textContent = LANGS[name];
    if (name === lang) choice.setAttribute('aria-current', 'true');
    choice.addEventListener('click', () => {
      show(false);
      if (name === lang) return;
      try {
        localStorage.setItem(KEY, name);
      } catch {
        // then the address has to say it
      }
      const to = new URL(location.href);
      to.searchParams.delete('lang');
      try {
        if (localStorage.getItem(KEY) !== name) to.searchParams.set('lang', name);
      } catch {
        to.searchParams.set('lang', name);
      }
      history.replaceState(history.state, '', to);
      location.reload();
    });
    const li = document.createElement('li');
    li.append(choice);
    return li;
  }));
  button.addEventListener('click', () => show(list.hidden !== false));
  document.addEventListener('pointerdown', (e) => {
    if (!list.hidden && e.target instanceof Node && !list.contains(e.target) && !button.contains(e.target)) show(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || list.hidden) return;
    show(false);
    button.focus();
  });
}
