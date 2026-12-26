import { t } from '../i18n/language.ts';
import { find, verbatim } from '../shared/dom.ts';

const ADDRESS = 'https://mahmodfaqe.github.io/snobbird/';
const KEY = 'snobbird-handle';
const LONGEST = 16;

export interface Dare {
  /** who is meant, and who says so */
  to: string;
  from: string;
  /** fans to beat, or 0 */
  beat: number;
}

/** What is left of a name when it can be shown anywhere: letters, digits and the signs of a handle. */
export const handle = (name: string): string =>
  [...name.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}_.\-\u200c]/gu, '')].slice(0, LONGEST).join('');

/**
 * Takes a mention out of the address, before anything takes it for the name of a room. The names stand
 * behind the # because that part of an address is never sent to a server.
 */
export function receive(): Dare | null {
  const said = new URLSearchParams(location.hash.slice(1));
  if (!said.has('to')) return null;
  history.replaceState(null, '', location.pathname + location.search);
  const to = handle(said.get('to') ?? '');
  const beat = Math.floor(Number(said.get('beat')));
  return to ? { to, from: handle(said.get('from') ?? ''), beat: beat > 0 && beat < 1e7 ? beat : 0 } : null;
}

function link({ to, from, beat }: Dare): string {
  const words = new URLSearchParams({ to });
  if (from) words.set('from', from);
  if (beat) words.set('beat', String(beat));
  return `${ADDRESS}#${words}`;
}

export interface MentionHooks {
  /** the best game so far */
  best(): number;
  bird(): string;
  mentioned(name: string): void;
  missing(): void;
}

/** The form that writes a mention. It is the visitor who sends it, through an app of their own. */
export function setUpMention({ best, bird, mentioned, missing }: MentionHooks): void {
  const form = find<HTMLFormElement>('#mention-form');
  const friend = find<HTMLInputElement>('#friend');
  const self = find<HTMLInputElement>('#self');
  const note = find<HTMLElement>('#mention-note');
  verbatim(friend);
  verbatim(self);
  try {
    self.value = localStorage.getItem(KEY) ?? '';
  } catch {
    // without storage the name is asked for each time
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const to = handle(friend.value);
    const from = handle(self.value);
    friend.value = to;
    self.value = from;
    if (!to) {
      note.textContent = t('It needs a name to look down on.');
      friend.focus();
      missing();
      return;
    }
    try {
      localStorage.setItem(KEY, from);
    } catch {
      // see above
    }
    const beat = best();
    const url = link({ to, from, beat });
    const text = `${t('{friend}, {bird} is judging you.', { friend: `@${to}`, bird: bird() })}${beat ? ` ${t('Beat {n} fans.', { n: beat })}` : ''}`;
    note.textContent = '';
    const done = (): void => mentioned(to);
    const copy = (): void => {
      const fail = (): void => { note.textContent = url; };
      if (!navigator.clipboard) {
        fail();
        done();
        return;
      }
      navigator.clipboard.writeText(`${text} ${url}`).then(() => { note.textContent = t('Copied. Paste it wherever they will see it.'); }, fail).then(done);
    };
    if (matchMedia('(pointer: coarse)').matches && navigator.share) {
      navigator.share({ text, url }).then(done, (error: unknown) => {
        // the visitor may change their mind in the system's sheet
        if (!(error instanceof DOMException && error.name === 'AbortError')) copy();
      });
    } else copy();
  });
}
