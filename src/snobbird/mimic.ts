import { t } from '../i18n/language.ts';
import { all, find } from '../shared/dom.ts';
import type { Gesture } from './gestures.ts';
import type { Act } from './performer.ts';

/** The short form of each act of the drama club, and the arm that leads. */
const SIGNS: [Act, Gesture, number][] = [
  ['side', 'judge', 1], ['roll', 'whatever', 0], ['gasp', 'cheeks', 0], ['faint', 'brow', 0], ['stop', 'stop', 0],
  ['clap', 'clap', 0], ['laugh', 'laugh', 0], ['sneeze', 'clutch', 0], ['dance', 'dance', 0],
];
/** fans for each sign of a finished row */
const PAY = 40;
/** seconds for one sign: the first row, what every further sign takes off, and the shortest */
const PACE = { first: 1.05, faster: 0.05, least: 0.6 };

export interface MimicHooks {
  began(): void;
  /** One sign is made, by the bird or by the visitor. The number is its place among the acts. */
  sign(gesture: Gesture, seconds: number, which: number, n: number): void;
  /** Tells people who hear the page what others see. */
  tell(words: string): void;
  /** A whole row was right. */
  right(length: number, fans: number): void;
  wrong(): void;
  ended(): void;
}

/** The bird makes a row of signs, the visitor repeats it on the buttons of the drama club, and it grows by one. */
export class Mimic {
  on = false;
  private row: number[] = [];
  /** how many of the row the visitor has repeated, or -1 while the bird is showing it */
  private at = -1;
  private timers: number[] = [];
  private readonly hooks: MimicHooks;
  private readonly toggle = find<HTMLButtonElement>('#mimic');
  private readonly line = find<HTMLElement>('#mimic-line');
  private readonly list = find<HTMLElement>('.acts');
  private readonly buttons = SIGNS.map(([act]) => find<HTMLButtonElement>(`[data-act="${act}"]`, this.list));

  constructor(hooks: MimicHooks) {
    this.hooks = hooks;
    this.toggle.addEventListener('click', () => {
      if (this.on) this.stop();
      else this.start();
    });
    // whoever looked away has missed some of the row
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.on && this.at < 0) this.show();
    });
  }

  press(act: Act): void {
    if (this.at < 0) return;
    const n = SIGNS.findIndex(([name]) => name === act);
    if (n !== this.row[this.at]) {
      const done = this.row.length - 1;
      this.stop();
      this.line.textContent = done ? t('Wrong. You copied a row of {n}.', { n: done }) : t('Wrong. That was the first one.');
      this.hooks.wrong();
      return;
    }
    this.make(n, 0.7);
    this.at++;
    if (this.at < this.row.length) return;
    const { length } = this.row;
    this.at = -1;
    this.line.textContent = t('Row of {n}. {fans} new fans.', { n: length, fans: length * PAY });
    this.grow();
    this.wait(1.5, () => this.show());
    this.hooks.right(length, length * PAY);
  }

  stop(): void {
    if (!this.on) return;
    this.on = false;
    this.at = -1;
    this.clear();
    this.label();
    this.line.textContent = '';
    this.hooks.ended();
  }

  private start(): void {
    this.on = true;
    this.row = [];
    this.label();
    this.hooks.began();
    this.grow();
    this.line.textContent = t('Watch.');
    this.wait(0.7, () => this.show());
  }

  /** One more sign, never the same twice running. */
  private grow(): void {
    const last: number | undefined = this.row[this.row.length - 1];
    let n = Math.floor(Math.random() * (SIGNS.length - (last === undefined ? 0 : 1)));
    if (last !== undefined && n >= last) n++;
    this.row.push(n);
  }

  private show(): void {
    this.clear();
    this.line.textContent = t('Watch.');
    const step = Math.max(PACE.least, PACE.first - PACE.faster * (this.row.length - 1));
    this.row.forEach((n, i) => this.wait(i * step, () => {
      this.make(n, step * 0.8);
      this.hooks.tell(this.buttons[n].textContent);
    }));
    this.wait(this.row.length * step, () => {
      this.at = 0;
      this.line.textContent = t('Your turn.');
    });
  }

  private make(n: number, seconds: number): void {
    const [, gesture, which] = SIGNS[n];
    this.dim();
    this.buttons[n].classList.add('is-shown');
    this.wait(seconds, () => this.buttons[n].classList.remove('is-shown'));
    this.hooks.sign(gesture, seconds + 0.25, which, n);
  }

  private wait(seconds: number, then: () => void): void {
    this.timers.push(window.setTimeout(then, seconds * 1000));
  }

  private clear(): void {
    this.timers.forEach((id) => clearTimeout(id));
    this.timers = [];
    this.dim();
  }

  private dim(): void {
    all('.is-shown', this.list).forEach((button) => button.classList.remove('is-shown'));
  }

  private label(): void {
    this.toggle.textContent = t(this.on ? 'Enough' : 'Copy the bird');
  }
}
