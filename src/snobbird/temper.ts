import { figures, t } from '../i18n/language.ts';
import { find } from '../shared/dom.ts';
import type { Mood } from './performer.ts';

const REST = 30;
const SPENT = 2;
const HOLD = 2800;
const RECOVERY = 9000;
const COUNT_TIME = 550;

/** All that ever comes out of its bill. */
export type Word = Mood | 'nom' | 'meh' | 'ha ha ha' | 'choo' | 'zzz';

const LEAN: Record<Word, string> = { hmph: '-5deg', ugh: '9deg', pfft: '-7deg', nope: '6deg', nom: '-4deg', meh: '7deg', 'ha ha ha': '-6deg', choo: '8deg', zzz: '-4deg' };

/** One line of the stats card. */
export class Gauge {
  private readonly row: HTMLElement;
  private readonly figure: HTMLElement;
  private shown: number;
  private value: number;
  private counting = 0;

  constructor(id: string) {
    // not the bare word, which is the address of a room and would make the browser scroll here
    this.row = find<HTMLElement>(`#gauge-${id}`);
    this.figure = find<HTMLElement>('b', this.row);
    this.value = this.shown = parseInt(this.figure.textContent, 10);
    this.write();
  }

  /** Moves there with a count, for changes that happen now and then. */
  set(value: number): void {
    this.value = value;
    this.row.style.setProperty('--v', String(value / 100));
    cancelAnimationFrame(this.counting);
    const from = this.shown;
    const start = performance.now();
    const count = (now: number): void => {
      const t = Math.min(1, Math.max(0, now - start) / COUNT_TIME);
      this.print(from + (value - from) * t);
      if (t < 1) this.counting = requestAnimationFrame(count);
    };
    this.counting = requestAnimationFrame(count);
  }

  /** Goes there at once, for values that change with every frame. */
  put(value: number): void {
    if (value === this.value) return;
    cancelAnimationFrame(this.counting);
    this.value = value;
    this.row.style.setProperty('--v', (value / 100).toFixed(3));
    this.print(value);
  }

  private print(value: number): void {
    const next = Math.round(value);
    if (next === this.shown) return;
    this.shown = next;
    this.write();
  }

  private write(): void {
    this.figure.textContent = t('{n}%', { n: figures(String(this.shown)) });
  }
}

/** What the bird says, and what is left of its patience in the lobby. */
export class Temper {
  readonly judgement = new Gauge('judgement');
  readonly drama = new Gauge('drama');
  readonly gauge = new Gauge('patience');
  private readonly bubble = find<HTMLElement>('#bubble');
  private readonly says = find<HTMLElement>('#says');
  private patience = REST;
  private hideTimer = 0;
  private calmTimer = 0;

  say(word: Word, hold = HOLD): void {
    this.speak(`${t(word)}.`, LEAN[word], hold);
  }

  /** Calls somebody by their name. */
  call(name: string, hold = HOLD): void {
    this.speak(`@${name}.`, LEAN.hmph, hold, name.length > 8);
  }

  /** A whole sentence, for once. */
  reply(words: string): void {
    this.speak(words, LEAN.hmph, 4200, true);
  }

  private speak(words: string, lean: string, hold: number, long = false): void {
    this.bubble.classList.remove('is-said');
    this.bubble.classList.toggle('is-long', long);
    void this.bubble.offsetWidth;
    this.bubble.textContent = words;
    this.says.textContent = words;
    this.bubble.style.setProperty('--lean', lean);
    this.bubble.classList.add('is-said');
    clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => this.hush(), hold);
  }

  /** Says something only to people who hear the page. */
  announce(words: string): void {
    this.says.textContent = words;
  }

  hush(): void {
    clearTimeout(this.hideTimer);
    this.bubble.classList.remove('is-said');
  }

  spend(cost: number): void {
    this.patience = Math.max(SPENT, this.patience - cost);
    this.gauge.set(this.patience);
    clearTimeout(this.calmTimer);
    this.calmTimer = window.setTimeout(() => this.recover(), RECOVERY);
  }

  /** Back to the numbers the page opens with. */
  reset(): void {
    this.pause();
    this.patience = REST;
    this.gauge.set(REST);
    this.judgement.set(98);
    this.drama.set(87);
  }

  /** The game keeps its own numbers, so the slow recovery has to stop. */
  pause(): void {
    clearTimeout(this.calmTimer);
  }

  private recover(): void {
    if (this.patience >= REST) return;
    this.patience = Math.min(REST, this.patience + 7);
    this.gauge.set(this.patience);
    this.calmTimer = window.setTimeout(() => this.recover(), 1400);
  }
}
