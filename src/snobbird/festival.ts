import { figures, t } from '../i18n/language.ts';
import { find } from '../shared/dom.ts';

export type Feast = 'new year' | 'newroz';

/** seconds a celebration takes */
export const LENGTH = 20;
const GREETING: Record<Feast, () => string> = {
  // on the last day of the year it is the next one that is welcome
  'new year': () => t('Happy new year {year}', { year: figures(String(new Date(Date.now() + 7 * 864e5).getFullYear())) }),
  // in Kurdish on the English page too
  newroz: () => t('نەورۆزتان پیرۆز بێت'),
};
const FIRES = ['255 132 38', '226 66 24', '255 176 70'];
const ROCKETS = ['#ffd98a', '#f4845a', '#ff9fb6', '#9fd8ff', '#c6a4ff', '#a8f0b4'];

/** The feast of today, if it is one. */
export function feast(now = new Date()): Feast | null {
  const day = `${now.getMonth() + 1}-${now.getDate()}`;
  if (['12-31', '1-1'].includes(day)) return 'new year';
  return ['3-20', '3-21', '3-22'].includes(day) ? 'newroz' : null;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** seconds it has lived and will live */
  age: number;
  life: number;
  size: number;
  colour: string;
}

interface Rocket { x: number; y: number; top: number; colour: string }

/** Where the bird stands: the point between its eyes and half the width of its head, in pixels. */
interface Head { x: number; y: number; unit: number }

/** Fireworks or a great fire behind the bird, while the hall is dark. */
export class Festival {
  private readonly stage = find<HTMLElement>('#stage');
  private readonly tag = find<HTMLElement>('#lobby-tag');
  private readonly canvas = find<HTMLCanvasElement>('#festival');
  private readonly pen = this.canvas.getContext('2d');
  private readonly glows = new Map<string, HTMLCanvasElement>();
  private readonly calm: boolean;
  private readonly burst: () => void;
  private now: Feast | null = null;
  private left = 0;
  private wait = 0;
  private sparks: Spark[] = [];
  private rockets: Rocket[] = [];
  private words = '';
  private width = 0;
  private height = 0;

  /** burst is called for every rocket that goes off */
  constructor(calm: boolean, burst: () => void) {
    this.calm = calm;
    this.burst = burst;
  }

  get on(): boolean {
    return this.now !== null;
  }

  start(which: Feast): void {
    if (!this.now) this.words = this.tag.textContent;
    this.now = which;
    this.left = LENGTH;
    this.wait = 0.3;
    this.sparks = [];
    this.rockets = [];
    this.tag.textContent = GREETING[which]();
    if (this.calm) return;
    this.stage.classList.add('is-eve');
    document.documentElement.classList.add('is-eve');
  }

  private stop(): void {
    this.now = null;
    this.tag.textContent = this.words;
    this.stage.classList.remove('is-eve');
    document.documentElement.classList.remove('is-eve');
    this.sparks = [];
    this.rockets = [];
    this.pen?.clearRect(0, 0, this.width, this.height);
  }

  /** here is false when the visitor has left the lobby, which ends the feast. */
  update(dt: number, here: boolean, head: Head): void {
    const { pen, now } = this;
    if (!now) return;
    this.left -= dt;
    if (!here || this.left <= 0) {
      this.stop();
      return;
    }
    if (!pen || this.calm) return;
    this.fit();
    pen.clearRect(0, 0, this.width, this.height);
    pen.globalCompositeOperation = 'lighter';
    if (now === 'newroz') this.burn(dt, head);
    else this.shoot(dt);
    this.sparks = this.sparks.filter((spark) => spark.age < spark.life);
    pen.globalAlpha = 1;
  }

  /** Flames as wide as the bird, and embers that fly on. */
  private burn(dt: number, { x, y, unit }: Head): void {
    // on a phone the words begin where the picture of the bird ends
    const low = this.height > this.width;
    const foot = Math.min(this.height, y + unit * (low ? 2.5 : 3.4));
    // the last seconds only glow
    this.wait -= this.left > 2.5 ? dt : 0;
    while (this.wait < 0) {
      this.wait += 0.02;
      const ember = Math.random() < 0.24;
      const off = (Math.random() + Math.random() - 1) * 2.5;
      this.sparks.push({
        x: x + off * unit, y: foot + unit * 0.2, age: 0,
        vx: -off * unit * 0.16 + (Math.random() - 0.5) * unit * 0.5,
        vy: -unit * (ember ? 2.4 : 1.7 - Math.abs(off) * 0.3) * (0.7 + Math.random() * 0.6),
        life: ember ? 2.6 : 1.5 + Math.random() * 0.6,
        size: ember ? unit * 0.05 : unit * (0.6 + Math.random() * 0.5) * (low ? 0.8 : 1),
        colour: FIRES[Math.floor(Math.random() * FIRES.length)],
      });
    }
    for (const spark of this.sparks) {
      spark.age += dt;
      const k = spark.age / spark.life;
      spark.x += (spark.vx + Math.sin(spark.age * 5 + spark.size) * unit * 0.2) * dt;
      spark.y += spark.vy * dt;
      this.dab(spark, spark.size * (1 - k * 0.6), Math.min(1, spark.age * 6) * (1 - k) * (spark.size < unit * 0.1 ? 1 : 0.3));
    }
  }

  private shoot(dt: number): void {
    const { width, height } = this;
    this.wait -= dt;
    if (this.wait < 0 && this.left > 2.5) {
      this.wait = 0.25 + Math.random() * 0.5;
      this.rockets.push({
        x: width * (0.08 + Math.random() * 0.84), y: height, top: height * (0.1 + Math.random() * 0.36),
        colour: ROCKETS[Math.floor(Math.random() * ROCKETS.length)],
      });
    }
    const reach = Math.min(width, height);
    for (const rocket of this.rockets) {
      rocket.y -= height * 0.95 * dt;
      this.sparks.push({ x: rocket.x, y: rocket.y, vx: 0, vy: 30, age: 0, life: 0.35, size: 5, colour: rocket.colour });
      if (rocket.y > rocket.top) continue;
      this.burst();
      for (let i = 0; i < 54; i++) {
        const a = (i / 54) * Math.PI * 2;
        const speed = reach * (i % 3 ? 0.36 : 0.2) * (0.86 + Math.random() * 0.28);
        this.sparks.push({
          x: rocket.x, y: rocket.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
          age: 0, life: 1.1 + Math.random() * 0.8, size: 6 + Math.random() * 7, colour: rocket.colour,
        });
      }
    }
    this.rockets = this.rockets.filter((rocket) => rocket.y > rocket.top);
    const slow = Math.exp(-dt * 1.9);
    for (const spark of this.sparks) {
      spark.age += dt;
      spark.vx *= slow;
      spark.vy = spark.vy * slow + reach * 0.16 * dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      this.dab(spark, spark.size, Math.max(0, 1 - spark.age / spark.life));
    }
  }

  private dab({ x, y, colour }: Spark, size: number, strength: number): void {
    const { pen } = this;
    if (!pen || strength <= 0) return;
    pen.globalAlpha = strength;
    pen.drawImage(this.glow(colour), x - size, y - size, size * 2, size * 2);
  }

  /** A soft ball of light, painted once for each colour. */
  private glow(colour: string): HTMLCanvasElement {
    let ball = this.glows.get(colour);
    if (ball) return ball;
    ball = document.createElement('canvas');
    ball.width = ball.height = 64;
    const c = ball.getContext('2d')!;
    const light = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    const [solid, clear] = colour.startsWith('#') ? [colour, `${colour}00`] : [`rgb(${colour})`, `rgb(${colour} / 0)`];
    light.addColorStop(0, solid);
    light.addColorStop(colour.startsWith('#') ? 0.35 : 0, solid);
    light.addColorStop(1, clear);
    c.fillStyle = light;
    c.fillRect(0, 0, 64, 64);
    this.glows.set(colour, ball);
    return ball;
  }

  private fit(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    // soft light needs no fine grid
    const ratio = 0.75;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.pen?.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
}
