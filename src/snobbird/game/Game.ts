import type { Mesh, Scene, ShaderMaterial } from 'three';
import { clamp, mix } from '../bird/sdf.ts';
import { createToy, STANCE } from '../bird/toys.ts';
import { Feathers } from './feathers.ts';
import { COMFORT, HIT, LOVE, PER_LEVEL, times, TOYS, type Tally, type Toy } from './rules.ts';

/** Edges of the window in head units, measured from the point between the eyes, +y up. */
export interface Arena { left: number; right: number; top: number; bottom: number }

export interface Hooks {
  arena(): Arena;
  /** Shrinks positions so that something at depth z still lands on its place in the window. */
  depth(z: number): number;
  sent(kind: Toy | 'heart'): void;
  judged(kind: Toy, x: number, y: number, points: number, row: number): void;
  hit(side: number): void;
  loved(x: number, y: number): void;
  broke(): void;
  levelled(level: number): void;
  over(tally: Tally): void;
}

interface Item {
  kind: Toy | 'heart';
  mesh: Mesh & { material: ShaderMaterial };
  x: number;
  y: number;
  doom: number;
  tough: number;
  speed: number;
  phase: number;
  tilt: number;
  age: number;
}

const Z = 1.05;
const COLOURS: Record<Toy | 'heart', number[]> = {
  cone: [0xee6326, 0xf7f0dc], cactus: [0x74a548, 0x4c7a35, 0xf06a8e], donut: [0xf08bab, 0xd49650, 0xf4c843],
  duck: [0xf3c22c, 0xee7a24], clock: [0xe3a93a, 0xf7f0dc], ball: [0xe9603c, 0x3f9f97, 0xf7f0dc],
  sandal: [0x57b8ab, 0xe9603c], disco: [0xe6e8f0, 0xf6c7d4], heart: [0xf0486e, 0xf9a3b8],
};

/** Everything that comes near gets judged: hold the stare on it until it gives up. */
export class Game {
  running = false;
  readonly aim = { x: 0, y: 0 };
  /** how far around the aim the stare still catches something */
  reach = 0.5;
  size = 1.2;
  tally: Tally = blank();
  private readonly hooks: Hooks;
  private readonly front: Scene;
  private readonly feathers = new Feathers();
  private items: Item[] = [];
  private target: Item | null = null;
  private row = 0;
  private time = 0;
  private sent = 0;
  private nextToy = 0;
  private nextHeart = 0;
  private last: Toy | null = null;

  constructor(front: Scene, hooks: Hooks) {
    this.front = front;
    this.hooks = hooks;
    // one hidden toy keeps the shader compiled while no other is around
    const keeper = createToy('ball');
    keeper.visible = false;
    front.add(this.feathers.mesh, keeper);
  }

  start(): void {
    this.clear();
    this.tally = blank();
    this.running = true;
    this.row = 0;
    this.time = 0;
    this.sent = 0;
    this.nextToy = 0.9;
    this.nextHeart = 14;
  }

  stop(): void {
    this.running = false;
    this.clear();
  }

  /** The thing that will reach the bird first. */
  get urgent(): { x: number; y: number } | null {
    let best: Item | null = null;
    let least = Infinity;
    for (const item of this.items) {
      if (item.kind === 'heart') continue;
      const left = closeness(item) / item.speed;
      if (left < least) {
        least = left;
        best = item;
      }
    }
    return best;
  }

  get staring(): boolean {
    return this.target !== null;
  }

  update(dt: number): void {
    this.feathers.update(dt);
    if (!this.running) return;
    this.time += dt;
    const { tally } = this;
    // the first few come one by one, so that there is time to see how it works
    const learning = Math.max(0, 3 - this.sent) / 3;

    if (this.time > this.nextToy && this.items.length < Math.min(6, 2 + tally.level * 0.5)) {
      this.send(this.pick());
      this.sent++;
      const gap = Math.max(0.62, 1.95 * Math.pow(0.92, tally.level - 1)) + learning * 2.4;
      this.nextToy = this.time + gap * mix(0.75, 1.25, Math.random());
    }
    if (this.time > this.nextHeart) {
      this.send('heart');
      this.nextHeart = this.time + mix(8, 13, Math.random());
    }

    this.target = this.aimed();
    let ended = false;
    for (const item of [...this.items]) {
      item.age += dt;
      const held = item === this.target;
      if (held) item.doom += dt / item.tough;
      else item.doom = Math.max(0, item.doom - dt * 0.35);
      if (item.doom >= 1) {
        this.judge(item);
        continue;
      }
      const away = Math.hypot(item.x, item.y + 0.08) || 1;
      const go = item.speed * (held ? 0.24 : 1) * Math.min(1, item.age * 1.6);
      const weave = Math.cos(item.age * 1.9 + item.phase) * 0.22 * Math.min(1, away - 0.9);
      item.x += (-item.x / away) * go * dt + ((item.y + 0.08) / away) * weave * dt;
      item.y += (-(item.y + 0.08) / away) * go * dt - (item.x / away) * weave * dt;
      this.show(item);
      if (closeness(item) <= 0) ended = this.arrive(item) || ended;
    }
    tally.judgement = this.target ? this.target.doom * 100 : 0;
    tally.drama = Math.max(0, tally.drama - dt * 3.4);
    if (ended) {
      this.running = false;
      for (const item of [...this.items]) this.remove(item);
      this.hooks.over(tally);
    }
  }

  private pick(): Toy {
    let kind = TOYS[Math.floor(Math.random() * TOYS.length)];
    if (kind === this.last) kind = TOYS[(TOYS.indexOf(kind) + 1 + Math.floor(Math.random() * (TOYS.length - 1))) % TOYS.length];
    this.last = kind;
    return kind;
  }

  private send(kind: Toy | 'heart'): void {
    const { left, right, top, bottom } = this.hooks.arena();
    const tall = top - bottom > (right - left) * 1.1;
    // away from the two buttons in the upper right corner, which a tap would press instead
    const dice = Math.random();
    const out = 0.34 * this.size;
    let x: number;
    let y: number;
    // on a phone few come from the sides: a finger that starts at the edge means Back there
    if (dice < (tall ? 0.7 : 0.22)) {
      x = mix(left, right, mix(0.12, tall ? 0.66 : 0.88, Math.random()));
      y = top + out;
    } else if (!tall && dice < 0.3) {
      x = (Math.random() < 0.5 ? left : right) * mix(0.55, 0.95, Math.random());
      y = bottom - out;
    } else {
      x = Math.random() < 0.5 ? left - out : right + out;
      y = mix(bottom * (tall ? 0.42 : 0.72), top * 0.74, Math.random());
    }
    const mesh = createToy(kind) as Item['mesh'];
    const level = this.tally.level;
    const seconds = (Math.max(3, 6.8 * Math.pow(0.93, level - 1)) + Math.max(0, 3 - this.sent)) * (kind === 'heart' ? 1.15 : 1);
    const item: Item = {
      kind, mesh, x, y, doom: 0, age: 0,
      tough: kind === 'heart' ? 0.75 : Math.min(0.95, 0.46 + level * 0.035 + Math.random() * 0.14),
      speed: Math.hypot(x, y) / seconds,
      phase: Math.random() * 6.3,
      tilt: Math.random() - 0.5,
    };
    this.items.push(item);
    this.front.add(mesh);
    this.show(item);
    this.hooks.sent(kind);
  }

  private aimed(): Item | null {
    let best: Item | null = null;
    let least = this.reach + 0.24 * this.size;
    const { left, right, top, bottom } = this.hooks.arena();
    for (const item of this.items) {
      // nobody can stare at what has not come into the window yet
      if (Math.min(item.x - left, right - item.x, top - item.y, item.y - bottom) < 0.08) continue;
      // whatever is already being judged keeps a little advantage
      const d = Math.hypot(item.x - this.aim.x, item.y - this.aim.y) - (item === this.target ? 0.14 : 0);
      if (d < least) {
        least = d;
        best = item;
      }
    }
    return best;
  }

  private show(item: Item): void {
    const { mesh, age, phase, tilt } = item;
    const k = this.hooks.depth(Z);
    mesh.position.set(item.x * k, item.y * k, Z);
    const [a, b, c] = item.kind === 'heart' ? [0.05, 0, 0] : STANCE[item.kind];
    const facing = item.x > 0 && item.kind === 'duck' ? Math.PI + 0.7 : 0;
    mesh.rotation.set(
      a + Math.sin(age * 1.3 + phase) * 0.24,
      b + facing + Math.sin(age * 0.9 + phase) * 0.5,
      c + tilt * 0.6 + Math.sin(age * 1.7 + phase) * 0.16,
    );
    const beat = item.kind === 'heart' ? 1 + Math.sin(age * 7) * 0.05 : 1;
    mesh.scale.setScalar(this.size * k * beat * (1 - item.doom * 0.3));
    mesh.material.uniforms.uDoom.value = clamp(item.doom * 1.15, 0, 1);
    mesh.material.uniforms.uTime.value = age;
  }

  private judge(item: Item): void {
    const { tally } = this;
    const k = this.hooks.depth(Z);
    this.feathers.burst(item.x * k, item.y * k, Z, item.kind === 'heart' ? 12 : 16, COLOURS[item.kind]);
    this.remove(item);
    if (item.kind === 'heart') {
      this.row = 0;
      tally.drama *= 0.4;
      this.hooks.broke();
      return;
    }
    this.row++;
    tally.drama = Math.min(100, tally.drama + 15);
    const points = (25 + tally.level * 5) * times(tally.drama);
    tally.score += points;
    tally.judged++;
    this.hooks.judged(item.kind, item.x, item.y, points, this.row);
    if (tally.judged % PER_LEVEL === 0) {
      tally.level++;
      this.hooks.levelled(tally.level);
    }
  }

  /** Returns true when that was one too many. */
  private arrive(item: Item): boolean {
    const { tally } = this;
    const k = this.hooks.depth(Z);
    this.remove(item);
    if (item.kind === 'heart') {
      tally.patience = Math.min(100, tally.patience + COMFORT);
      tally.score += LOVE;
      this.feathers.burst(item.x * k, item.y * k, Z, 10, COLOURS.heart);
      this.hooks.loved(item.x, item.y);
      return false;
    }
    this.row = 0;
    tally.drama = 0;
    tally.patience = Math.max(0, tally.patience - HIT);
    this.feathers.burst(item.x * k, item.y * k, Z, 22, [0xd9a99b, 0xc48d7f, 0xf0cfc4]);
    this.hooks.hit(item.x < 0 ? -1 : 1);
    return tally.patience <= 0;
  }

  private remove(item: Item): void {
    item.mesh.removeFromParent();
    item.mesh.material.dispose();
    this.items = this.items.filter((i) => i !== item);
    if (this.target === item) this.target = null;
  }

  private clear(): void {
    for (const item of [...this.items]) this.remove(item);
    this.feathers.clear();
  }
}

const blank = (): Tally => ({ score: 0, judged: 0, level: 1, patience: 100, drama: 0, judgement: 0 });

/** How far something is from touching the face, zero or less when it does. */
const closeness = (item: { x: number; y: number }): number =>
  Math.hypot(item.x / 1.05, (item.y + 0.1) / 0.86) - 1;
