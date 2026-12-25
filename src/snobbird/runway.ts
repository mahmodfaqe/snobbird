import { find } from '../shared/dom.ts';
import type { Bird } from './bird/Bird.ts';
import type { Extra } from './bird/wardrobe.ts';
import { EXTRAS, KNITS, type Character } from './closet.ts';
import type { Performer } from './performer.ts';

const LOOKS: { knit: string; extras: Extra[] }[] = [
  { knit: 'ink', extras: ['shades'] },
  { knit: 'mustard', extras: ['bow'] },
  { knit: 'cream', extras: ['crown'] },
  { knit: 'bottle', extras: ['shades', 'bow'] },
  { knit: 'cherry', extras: ['crown', 'shades'] },
];

/** The show: lights down, five looks, a flash for each. */
export class Runway {
  private readonly stage = find<HTMLElement>('#stage');
  private readonly flash = find<HTMLElement>('#flash');
  private readonly look = find<HTMLElement>('#look');
  private timers: number[] = [];
  private readonly calm: boolean;

  constructor(calm: boolean) {
    this.calm = calm;
  }

  get walking(): boolean {
    return this.timers.length > 0;
  }

  start(bird: Bird, performer: Performer, character: Character, done: () => void): void {
    this.stop();
    this.stage.classList.add('is-show');
    const length = performer.perform('strut') * 1000;
    const beat = (length - 700) / LOOKS.length;
    LOOKS.forEach(({ knit, extras }, i) => {
      this.timers.push(window.setTimeout(() => {
        const wool = KNITS.find((k) => k.id === knit) ?? KNITS[0];
        bird.dress(character.coat, wool.wool);
        bird.wardrobe.wear(extras);
        const names = extras.map((id) => EXTRAS.find((x) => x.id === id)?.name.toLowerCase());
        this.look.textContent = [wool.name, ...names].join(', ');
        this.fire();
      }, 350 + i * beat));
    });
    this.timers.push(window.setTimeout(() => {
      this.stop();
      done();
    }, length));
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
    this.look.textContent = '';
  }
}
