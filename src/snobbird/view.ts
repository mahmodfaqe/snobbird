import { find } from '../shared/dom.ts';
import { Sharpness } from '../shared/sharpness.ts';
import type { Bird } from './bird/Bird.ts';
import sculpt from './bird/bird.bin?url';
import { fetchParts } from './bird/parts.ts';
import { clamp, smoothstep } from './bird/sdf.ts';
import type { Performer } from './performer.ts';

const MOST_PIXELS = 6e6;
/** its size after it has stepped back */
const AWAY = 0.84;

/** Where the bird stands in the window and how sharply it is drawn. */
export class View {
  /** The point between its eyes and half the width of its head, in page pixels. */
  readonly head = { x: 0, y: 0, unit: 1 };
  readonly compact = matchMedia('(max-width: 899px), (max-height: 519px), (max-aspect-ratio: 1/1)');
  bird: Bird | null = null;
  /** During the game the bird steps back to make room. */
  playing = false;
  /** On the runway it comes from afar: 0 is its whole figure, 1 where it always stands. */
  way: number | null = null;
  private readonly box = find<HTMLElement>('#bird');
  private readonly stage = find<HTMLElement>('#stage');
  private readonly canvas = find<HTMLCanvasElement>('#canvas');
  private readonly light: boolean;
  private area = { left: 0, top: 0, width: 1, height: 1 };
  private readonly goal = { x: 0, y: 0, unit: 1 };
  /** how far the wings can go, from 0 where the window ends right beside the bird to 1 */
  private wide = 1;
  private settled = false;
  /** it has stepped back, to make room for a table */
  private away = false;
  private visible = true;
  private readonly sharp = new Sharpness(Math.min(2, Math.max(devicePixelRatio, 1.25)), 1);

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
      fetchParts(sculpt, this.light ? 34000 : 70000),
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

  /** Steps back until there is room for a table beside the bird, or comes near again. */
  withdraw(on: boolean): void {
    if (this.away === on) return;
    this.away = on;
    this.glide(true);
    this.measure();
  }

  measure(): void {
    const { left, top, width, height } = this.box.getBoundingClientRect();
    this.area = { left, top, width, height };
    const { goal } = this;
    const away = this.away && !this.playing ? AWAY : 1;
    if (this.compact.matches) {
      goal.unit = this.playing ? Math.min(height * 0.15, width * 0.2) : Math.min(height * 0.236, width * 0.28) * away;
      goal.y = top + (this.playing ? height * 0.56 : goal.unit * 1.2);
      goal.x = left + width / 2;
      if (this.way !== null) this.stepBack(height / 9.2, top + height * 0.162);
    } else {
      const u = Math.min(innerWidth / 1920, innerHeight / 1080);
      goal.unit = u * (this.playing ? 205 : 230) * away;
      goal.y = top + (this.playing ? height * 0.44 : Math.min(height * 0.345, goal.unit * 1.75));
      goal.x = innerWidth * (this.playing ? 0.5 : 0.5182);
      if (this.way !== null) this.stepBack(u * 116, top + u * 214);
    }
    // both wings spread take 2.6 head units to each side, and 1.8 is the least there ever is
    this.wide = clamp((Math.min(goal.x - left, left + width - goal.x) / goal.unit - 1.8) / 0.8, 0, 1);
    const from = this.stage.getBoundingClientRect().top;
    this.stage.style.setProperty('--bird-head', `${Math.round(top - from)}px`);
    this.stage.style.setProperty('--bird-mid', `${Math.round(goal.x)}px`);
    this.stage.style.setProperty('--bird-foot', `${Math.round(top + height - from)}px`);
    this.box.style.setProperty('--bird-unit', `${goal.unit.toFixed(2)}px`);
    this.box.style.setProperty('--bird-eye', `${(goal.y - top).toFixed(1)}px`);
    if (!this.settled) {
      Object.assign(this.head, goal);
      this.layout();
    }
  }

  private stepBack(unit: number, y: number): void {
    const { goal } = this;
    const k = smoothstep(0, 1, this.way ?? 1);
    // sizes grow by the same factor in the same time, as they do when somebody walks up
    const near = goal.unit;
    goal.unit = unit * (near / unit) ** k;
    goal.y = y + ((goal.y - y) * (goal.unit - unit)) / (near - unit);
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
    performer.wide = this.wide;
    this.bird.setPose(performer.update(Math.min(ms / 1000, 0.1)));
    this.bird.render();
    if (!document.hidden && this.sharp.feed(ms)) this.layout();
  }

  private layout(): void {
    const { width, height, left, top } = this.area;
    const { x, y, unit } = this.head;
    if (width < 2 || height < 2) return;
    this.bird?.layout(
      { width, height, scale: unit, x: x - left, y: y - top },
      Math.min(this.sharp.ratio, Math.sqrt(MOST_PIXELS / (width * height))),
    );
  }
}
