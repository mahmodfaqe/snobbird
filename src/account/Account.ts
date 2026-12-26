import { fresh, keep, repair, whenKept, type Save } from '../snobbird/save.ts';
import { enter, enterWithGoogle, erase, forgot, renew, type Visitor } from './firebase.ts';
import { read, wipe, write } from './firestore.ts';
import { merge, pack, words, type Kept } from './merge.ts';
import { Refused, type Trouble } from './trouble.ts';

const KEY = 'snobbird-account';
/** milliseconds from a change until it is sent, so that several go together */
const PAUSE = 2000;
/** a visitor who comes back after this long may have played elsewhere */
const AWAY = 60000;
const RETRY = 30000;

/** What this device knows about the account it belongs to. */
interface Link {
  uid: string;
  email: string;
  /** empty once Firebase has ended the session; the link stays, so that signing in again loses nothing */
  refresh: string;
  /** signed in through Google, so there is no password to ask for */
  google: boolean;
  /** what device and account last agreed on */
  base: Kept;
  /** the version of the document that was */
  seen: string | null;
  /** the marks that stood in it */
  marks?: string[];
  /** sent, but the answer has not come yet, or never will because the page was closed */
  sent?: Letter[];
}

/** What was sent once, and the mark by which it can be found again in the document. */
interface Letter {
  mark: string;
  /** what this device had then, and what it sent, which holds the news of other devices too */
  here: Kept;
  kept: Kept;
}

/** marks that stay in a document, and letters a device waits for */
const MARKS = 20;
const LETTERS = 3;

const marksOf = (data: object): string[] => {
  const { marks } = data as { marks?: unknown };
  return Array.isArray(marks) ? marks.filter((m): m is string => typeof m === 'string') : [];
};

export type State = 'out' | 'kept' | 'saving' | 'waiting' | 'again';

function recall(): Link | null {
  try {
    const link = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Link | null;
    if (!link?.uid) return null;
    const sent = (link.sent ?? []).map(({ mark, here, kept }) => ({ mark, here: pack(repair(here)), kept: pack(repair(kept)) }));
    return { ...link, base: pack(repair(link.base)), sent };
  } catch {
    return null;
  }
}

function remember(link: Link | null): void {
  if (link) localStorage.setItem(KEY, JSON.stringify(link));
  else localStorage.removeItem(KEY);
}

let queue: Promise<unknown> = Promise.resolve();

/** Two windows of one browser must not send the same news twice. Safari before 15.4 can only keep one window in order. */
const alone = <T>(work: () => Promise<T>): Promise<T> => {
  if ('locks' in navigator) return navigator.locks.request(KEY, work) as Promise<T>;
  const mine = queue.then(work);
  queue = mine.catch(() => undefined);
  return mine;
};

/** Keeps the saved state of this device and that of the account the same. */
export class Account {
  state: State = 'out';
  private readonly save: Save;
  /** something came from the account */
  private readonly changed: () => void;
  /** the state is another one now */
  private readonly told: () => void;
  private token = { value: '', until: 0 };
  private timer = 0;
  private hidden = 0;

  constructor(save: Save, changed: () => void, told: () => void) {
    this.save = save;
    this.changed = changed;
    this.told = told;
  }

  /** Looks who was here last and begins to keep up. */
  start(): void {
    whenKept(() => this.soon(PAUSE));
    addEventListener('online', () => this.soon(0, true));
    addEventListener('storage', (e) => {
      if (e.key === KEY) this.look();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.hidden = Date.now();
        // whatever is waiting goes now, there may be no later
        if (this.timer) this.soon(0);
      } else if (Date.now() - this.hidden > AWAY) this.soon(0, true);
    });
    this.look();
    if (this.state !== 'out') this.soon(0, true);
  }

  get email(): string {
    return recall()?.email ?? '';
  }

  /** Whether this account was opened through Google. */
  get google(): boolean {
    return recall()?.google === true;
  }

  async enter(create: boolean, email: string, password: string): Promise<void> {
    await this.admit(await enter(create, email, password), false);
  }

  async enterWithGoogle(googleToken: string): Promise<void> {
    await this.admit(await enterWithGoogle(googleToken), true);
  }

  private async admit(visitor: Visitor, google: boolean): Promise<void> {
    const old = recall();
    const mine = old?.uid === visitor.uid;
    // what another account has left on this device does not belong to this one
    if (old && !mine) this.put(pack(fresh()));
    remember({
      uid: visitor.uid, email: visitor.email, refresh: visitor.refresh, google,
      base: mine ? old.base : pack(fresh()), seen: mine ? old.seen : null,
      marks: mine ? old.marks : [], sent: mine ? old.sent : [],
    });
    this.token = { value: visitor.token, until: visitor.until };
    this.tell('saving');
    await this.exchange(true);
  }

  forgot(email: string): Promise<void> {
    return forgot(email);
  }

  /** The device goes back to how it was before anybody played on it. */
  async leave(): Promise<void> {
    if (this.state !== 'again') await this.exchange(false);
    this.forget();
    this.put(pack(fresh()));
  }

  /** Removes the account and everything it kept. What is on this device stays. */
  async erase(password: string): Promise<void> {
    await this.remove(await enter(false, this.email, password));
  }

  async eraseWithGoogle(googleToken: string): Promise<void> {
    await this.remove(await enterWithGoogle(googleToken));
  }

  private async remove({ token, uid, isNew }: Visitor): Promise<void> {
    // somebody may have picked another account at Google than the one that is open here
    if (recall()?.uid !== uid) {
      if (isNew) await erase(token);
      throw new Refused('another');
    }
    await alone(async () => {
      await wipe(token, uid);
      await erase(token);
      this.forget();
    });
  }

  private forget(): void {
    clearTimeout(this.timer);
    this.timer = 0;
    this.token = { value: '', until: 0 };
    remember(null);
    this.tell('out');
  }

  private look(): void {
    const link = recall();
    this.tell(!link ? 'out' : !link.refresh ? 'again' : words(pack(this.save)) === words(link.base) ? 'kept' : 'saving');
  }

  private tell(state: State): void {
    if (state === this.state) return;
    this.state = state;
    this.told();
  }

  private soon(ms: number, pull = false): void {
    if (this.state === 'out' || this.state === 'again') return;
    clearTimeout(this.timer);
    const go = (): void => {
      this.timer = 0;
      this.exchange(pull).catch((error: unknown) => {
        if (this.state !== 'waiting') return;
        console.warn('Not saved to the account yet', error);
        this.timer = window.setTimeout(go, RETRY);
      });
    };
    if (ms === 0) go();
    else this.timer = window.setTimeout(go, ms);
  }

  /** Sends what is new here. With pull it first looks whether another device has sent something. */
  private async exchange(pull: boolean): Promise<void> {
    try {
      await alone(() => this.agree(pull));
      this.tell('kept');
    } catch (error) {
      const trouble: Trouble = error instanceof Refused ? error.trouble : 'other';
      if (trouble === 'again') {
        const link = recall();
        if (link) remember({ ...link, refresh: '' });
        this.tell('again');
      } else this.tell('waiting');
      throw error;
    }
  }

  private async agree(pull: boolean): Promise<void> {
    // read anew each time, another window may have been here
    const link = recall();
    if (!link?.refresh) return;
    if (!pull && words(pack(this.save)) === words(link.base)) return;
    this.tell('saving');
    try {
      await this.trade(link, await this.pass(link), pull);
    } catch (error) {
      if (!(error instanceof Refused) || error.trouble !== 'stale') throw error;
      this.token.until = 0;
      await this.trade(recall() ?? link, await this.pass(link), true);
    }
  }

  private async trade(link: Link, token: string, pull: boolean): Promise<void> {
    let { base, seen, marks = [], sent = [] } = link;
    // without an answer to the last letter nobody knows whether the account has it
    let look = pull || seen === null || sent.length > 0;
    for (let tries = 0; tries < 5; tries++) {
      let there = base;
      if (look) {
        const stored = await read(token, link.uid);
        there = pack(stored ? repair(stored.data) : fresh());
        seen = stored?.seen ?? null;
        marks = stored ? marksOf(stored.data) : [];
        // a letter that did arrive must not be counted once more: catch up with what follows its answer
        const arrived = sent.filter(({ mark }) => marks.includes(mark)).pop();
        if (arrived) {
          this.put(merge(arrived.here, pack(this.save), arrived.kept));
          base = arrived.kept;
          sent = sent.slice(sent.indexOf(arrived) + 1);
          remember({ ...(recall() ?? link), base, seen, marks, sent });
        }
        // an account that is still empty takes over this device as it is
        if (!stored) base = there;
      }
      const here = pack(this.save);
      const both = merge(base, here, there);
      const known = seen !== null && words(both) === words(there);
      let now = seen;
      if (!known) {
        const mark = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
        sent = [...sent, { mark, here, kept: both }].slice(-LETTERS);
        remember({ ...(recall() ?? link), sent });
        marks = [...marks, mark].slice(-MARKS);
        now = await write(token, link.uid, { ...both, marks }, seen);
      }
      if (now) {
        // the game went on while this was on its way
        const latest = merge(here, pack(this.save), both);
        remember({ ...link, refresh: recall()?.refresh ?? link.refresh, base: both, seen: now, marks, sent: [] });
        if (words(latest) !== words(pack(this.save))) this.put(latest);
        return;
      }
      look = true;
    }
    throw new Refused('other', 'the document keeps changing');
  }

  private async pass(link: Link): Promise<string> {
    if (this.token.value && Date.now() < this.token.until) return this.token.value;
    const { token, until, refresh } = await renew(link.refresh);
    this.token = { value: token, until };
    if (refresh !== link.refresh) remember({ ...link, refresh });
    return token;
  }

  private put(kept: Kept): void {
    Object.assign(this.save, kept);
    keep(this.save);
    this.changed();
  }
}
