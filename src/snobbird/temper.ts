import { find } from '../shared/dom.ts';
import type { Mood } from './performer.ts';

const REST = 30;
const SPENT = 2;
const HOLD = 2800;
const RECOVERY = 9000;

const WORDS: Record<Mood, { text: string; lean: string }> = {
  hmph: { text: 'hmph.', lean: '-5deg' },
  ugh: { text: 'ugh.', lean: '9deg' },
  pfft: { text: 'pfft.', lean: '-7deg' },
  nope: { text: 'nope.', lean: '6deg' },
};

/** What the bird says, and what is left of its patience. */
export class Temper {
  private readonly bubble = find<HTMLElement>('#bubble');
  private readonly row = find<HTMLElement>('#patience');
  private readonly figure = find<HTMLElement>('#patience b');
  private patience = REST;
  private shown = REST;
  private hideTimer = 0;
  private calmTimer = 0;
  private counting = 0;

  say(mood: Mood): void {
    const { text, lean } = WORDS[mood];
    this.bubble.classList.remove('is-said');
    void this.bubble.offsetWidth;
    this.bubble.textContent = text;
    this.bubble.style.setProperty('--lean', lean);
    this.bubble.classList.add('is-said');
    clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => this.bubble.classList.remove('is-said'), HOLD);
  }

  hush(): void {
    clearTimeout(this.hideTimer);
    this.bubble.classList.remove('is-said');
  }

  spend(cost: number): void {
    this.set(Math.max(SPENT, this.patience - cost));
    clearTimeout(this.calmTimer);
    this.calmTimer = window.setTimeout(() => this.recover(), RECOVERY);
  }

  reset(): void {
    clearTimeout(this.calmTimer);
    this.set(REST);
  }

  private recover(): void {
    if (this.patience >= REST) return;
    this.set(Math.min(REST, this.patience + 7));
    this.calmTimer = window.setTimeout(() => this.recover(), 1400);
  }

  private set(value: number): void {
    this.patience = value;
    this.row.style.setProperty('--v', String(value / 100));
    cancelAnimationFrame(this.counting);
    const count = (): void => {
      const step = Math.sign(this.patience - this.shown);
      if (step === 0) return;
      this.shown += step;
      this.figure.textContent = `${this.shown}%`;
      this.counting = requestAnimationFrame(count);
    };
    count();
  }
}
