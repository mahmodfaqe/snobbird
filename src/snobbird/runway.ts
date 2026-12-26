import { comma, lower, t } from '../i18n/index.ts';
import { find } from '../shared/dom.ts';
import type { Bird } from './bird/Bird.ts';
import type { Extra } from './bird/wardrobe.ts';
import { EXTRAS, KNITS, type Character } from './closet.ts';
import type { Performer } from './performer.ts';
import type { View } from './view.ts';

const LOOKS: { knit: string; extras: Extra[] }[] = [
  { knit: 'ink', extras: ['shades', 'chain'] },
  { knit: 'mustard', extras: ['bow', 'pearls'] },
  { knit: 'cream', extras: ['crown', 'eye'] },
  { knit: 'bottle', extras: ['bow', 'coins'] },
  { knit: 'cherry', extras: ['crown', 'shades', 'diamond'] },
];

/** seconds in which it stays far away, and until it has arrived */
const FAR = 1.6;
const NEAR = 8.7;

/** The show: lights down, five looks, a flash for each. */
export class Runway {
  private readonly stage = find<HTMLElement>('#stage');
  private readonly flash = find<HTMLElement>('#flash');
  private readonly look = find<HTMLElement>('#look');
  private timers: number[] = [];
  private readonly calm: boolean;
  private readonly view: View;
  private since = 0;

  constructor(calm: boolean, view: View) {
    this.calm = calm;
    this.view = view;
  }

  get walking(): boolean {
    return this.timers.length > 0;
  }

  start(bird: Bird, performer: Performer, character: Character, done: () => void): number {
    this.stop();
    this.stage.classList.add('is-show');
    document.documentElement.classList.add('is-dim');
    this.since = 0;
    if (!this.calm) {
      this.view.way = 0;
      this.view.glide(true);
    }
    const length = performer.perform('strut') * 1000;
    const beat = (length - 700) / LOOKS.length;
    LOOKS.forEach(({ knit, extras }, i) => {
      this.timers.push(window.setTimeout(() => {
        const wool = KNITS.find((k) => k.id === knit) ?? KNITS[0];
        bird.dress(character.coat, wool.wool);
        bird.wardrobe.wear(extras);
        const names = extras.map((id) => lower(t(EXTRAS.find((x) => x.id === id)?.name ?? '')));
        this.look.textContent = [t(wool.name), ...names].join(comma);
        this.fire();
      }, 350 + i * beat));
    });
    this.timers.push(window.setTimeout(() => {
      this.stop();
      done();
    }, length));
    return length / 1000;
  }

  /** Brings the bird nearer with every step. */
  update(dt: number): void {
    if (this.view.way === null) return;
    this.since += dt;
    this.view.way = Math.min(1, Math.max(0, (this.since - FAR) / (NEAR - FAR)));
    this.view.measure();
  }

  /** The flash of a camera. */
  fire(): void {
    if (this.calm) return;
    this.flash.classList.remove('is-fired');
    void this.flash.offsetWidth;
    this.flash.classList.add('is-fired');
  }

  stop(): void {
    this.timers.forEach((id) => clearTimeout(id));
    this.timers = [];
    this.stage.classList.remove('is-show');
    document.documentElement.classList.remove('is-dim');
    if (this.view.way !== null) {
      this.view.way = null;
      this.view.glide(true);
      this.view.measure();
    }
    this.look.textContent = '';
  }
}
