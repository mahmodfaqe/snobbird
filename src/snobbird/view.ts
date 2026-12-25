import { find } from '../shared/dom.ts';
import type { Bird } from './bird/Bird.ts';
import { fetchParts } from './bird/parts.ts';
import type { Performer } from './performer.ts';

const MOST_PIXELS = 6e6;

/** Where the bird stands in the window and how sharply it is drawn. */
export class View {
  /** The point between its eyes and half the width of its head, in page pixels. */
  readonly head = { x: 0, y: 0, unit: 1 };
  readonly compact = matchMedia('(max-width: 899px), (max-height: 519px)');
  bird: Bird | null = null;
  /** During the game the bird steps back to make room. */
  playing = false;
  private readonly box = find<HTMLElement>('#bird');
  private readonly stage = find<HTMLElement>('#stage');
  private readonly canvas = find<HTMLCanvasElement>('#canvas');
  private readonly light: boolean;
  private area = { left: 0, top: 0, width: 1, height: 1 };
  private readonly goal = { x: 0, y: 0, unit: 1 };
  private settled = false;
  private visible = true;
  private ratio = Math.min(2, Math.max(devicePixelRatio, 1.25));
  private slow = 0;

  constructor(touch: boolean) {
    this.light = touch || (navigator.hardwareConcurrency ?? 8) <= 4;
    const measure = (): void => this.measure();
    new ResizeObserver(measure).observe(this.box);
    addEventListener('resize', measure);
    addEventListener('scroll', measure, { passive: true });
    new IntersectionObserver((entries) => {
      this.visible = entries[entries.length - 1].isIntersecting;
    }).observe(this.box);
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.box.classList.remove('is-live');
    });
    this.canvas.addEventListener('webglcontextrestored', () => this.box.classList.add('is-live'));
    this.measure();
  }

  async wake(performer: Performer): Promise<void> {
    const [{ Bird: Model }, parts] = await Promise.all([
      import('./bird/Bird.ts'),
      fetchParts(`${import.meta.env.BASE_URL}bird.bin`, this.light ? 34000 : 70000),
    ]);
    const model = new Model(this.canvas, parts);
    await model.ready();
    this.bird = model;
    this.layout();
    model.setPose(performer.pose);
    model.render();
    this.box.classList.add('is-live');
  }

  setPlaying(on: boolean): void {
    this.playing = on;
    this.measure();
  }

  measure(): void {
    const { left, top, width, height } = this.box.getBoundingClientRect();
    this.area = { left, top, width, height };
    const { goal } = this;
    if (this.compact.matches) {
      goal.unit = this.playing ? Math.min(height * 0.15, width * 0.2) : Math.min(height * 0.27, width * 0.31);
      goal.y = top + (this.playing ? height * 0.56 : goal.unit * 1.36);
      goal.x = left + width / 2;
    } else {
      const u = Math.min(innerWidth / 1920, innerHeight / 1080);
      goal.unit = u * (this.playing ? 205 : 267);
      goal.y = top + (this.playing ? height * 0.44 : Math.min(height * 0.361, goal.unit * 1.75));
      goal.x = innerWidth * (this.playing ? 0.5 : 0.5182);
    }
    const from = this.stage.getBoundingClientRect().top;
    this.stage.style.setProperty('--bird-head', `${Math.round(top - from)}px`);
    this.stage.style.setProperty('--bird-foot', `${Math.round(top + height - from)}px`);
    this.box.style.setProperty('--bird-unit', `${goal.unit.toFixed(2)}px`);
    this.box.style.setProperty('--bird-eye', `${(goal.y - top).toFixed(1)}px`);
    if (!this.settled) {
      Object.assign(this.head, goal);
      this.layout();
    }
  }

  /** Lets the bird glide to its new place instead of jumping there. */
  glide(on: boolean): void {
    this.settled = on;
  }

  frame(ms: number, performer: Performer): void {
    const { head, goal } = this;
    if (this.settled) {
      const k = 1 - Math.exp(-Math.min(ms, 100) / 130);
      head.x += (goal.x - head.x) * k;
      head.y += (goal.y - head.y) * k;
      head.unit += (goal.unit - head.unit) * k;
      if (Math.abs(goal.unit - head.unit) + Math.abs(goal.x - head.x) + Math.abs(goal.y - head.y) < 0.2) {
        Object.assign(head, goal);
        if (!this.playing) this.settled = false;
      }
      this.layout();
    }
    if (!this.bird || !this.visible) return;
    this.bird.setPose(performer.update(Math.min(ms / 1000, 0.1)));
    this.bird.render();
    this.watch(ms);
  }

  private layout(): void {
    const { width, height, left, top } = this.area;
    const { x, y, unit } = this.head;
    if (width < 2 || height < 2) return;
    this.bird?.layout(
      { width, height, scale: unit, x: x - left, y: y - top },
      Math.min(this.ratio, Math.sqrt(MOST_PIXELS / (width * height))),
    );
  }

  /** Lowers the pixel ratio when most frames take too long. */
  private watch(ms: number): void {
    if (document.hidden || ms > 200) return;
    this.slow = this.slow * 0.96 + (ms > 24 ? 0.04 : 0);
    if (this.slow < 0.55 || this.ratio <= 1) return;
    this.ratio = Math.max(1, this.ratio * 0.82);
    this.slow = 0;
    this.layout();
  }
}
