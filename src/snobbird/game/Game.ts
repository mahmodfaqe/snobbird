import type { Mesh, Scene, ShaderMaterial } from 'three';
import { createDish, CRUMBS, SERVED } from '../bird/food.ts';
import { clamp, mix } from '../bird/sdf.ts';
import { createToy, STANCE } from '../bird/toys.ts';
import { Feathers } from './feathers.ts';
import {
  CARAT, CHARGE, COMFORT, DENT, DISHES, GIANT, GOLDEN, HIT, isDish, LOVE, PER_LEVEL, RUSH, SLOW, times, TOYS, VANITY,
  type Dish, type Kind, type Rare, type Tally, type Toy,
} from './rules.ts';

/** Edges of the window in head units, measured from the point between the eyes, +y up. */
export interface Arena { left: number; right: number; top: number; bottom: number }

export interface Hooks {
  arena(): Arena;
  /** Shrinks positions so that something at depth z still lands on its place in the window. */
  depth(z: number): number;
  sent(kind: Kind, rare: Rare): void;
  judged(kind: Toy, x: number, y: number, points: number, row: number, rare: Rare): void;
  hit(side: number): void;
  loved(x: number, y: number): void;
  ate(dish: Dish, x: number, y: number): void;
  /** a heart or a dish was judged, which nobody should do */
  broke(kind: Dish | 'heart'): void;
  /** the bird has seen itself in the mirror */
  admired(): void;
  levelled(level: number): void;
  over(tally: Tally): void;
}

interface Item {
  kind: Kind;
  /** gold is in more of a hurry, a giant takes its time */
  rare: Rare;
  mesh: Mesh & { material: ShaderMaterial };
  x: number;
  y: number;
  doom: number;
  tough: number;
  speed: number;
  phase: number;
  tilt: number;
  age: number;
  /** the way a mirror takes across the window, 1 is to the right */
  way: number;
}

const Z = 1.05;
/** how far the bill is below the point between the eyes */
const MOUTH = 0.42;
const COLOURS: Record<Kind, number[]> = {
  mirror: [0xe3a93a, 0xf7f0dc, 0xcfe0ea],
  cone: [0xee6326, 0xf7f0dc], cactus: [0x74a548, 0x4c7a35, 0xf06a8e], donut: [0xf08bab, 0xd49650, 0xf4c843],
  duck: [0xf3c22c, 0xee7a24], clock: [0xe3a93a, 0xf7f0dc], ball: [0xe9603c, 0x3f9f97, 0xf7f0dc],
  sandal: [0x57b8ab, 0xe9603c], disco: [0xe6e8f0, 0xf6c7d4], heart: [0xf0486e, 0xf9a3b8], ...CRUMBS,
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
  private charge = 0;
  private rush = false;
  /** a giant is due */
  private giant = false;
  private time = 0;
  private sent = 0;
  private nextToy = 0;
  private nextHeart = 0;
  private nextDish = 0;
  private nextMirror = 0;
  private vanity = 0;
  /** how fast time goes for everything but the stare */
  private rate = 1;
  private last: Toy | null = null;

  constructor(front: Scene, hooks: Hooks) {
    this.front = front;
    this.hooks = hooks;
    // one hidden toy keeps the shader compiled while no other is around
    const keeper = createToy('ball');
    keeper.visible = false;
    front.add(this.feathers.mesh, keeper);
  }

  start(rush = false): void {
    this.rush = rush;
    this.clear();
    this.tally = blank();
    this.running = true;
    this.row = 0;
    this.charge = 0;
    this.giant = false;
    this.time = 0;
    // whoever wants a rush knows how it works
    this.sent = rush ? 6 : 0;
    this.nextToy = 0.9;
    this.nextHeart = rush ? 8 : 16;
    this.nextDish = rush ? 5 : 9;
    this.nextMirror = rush ? 14 : 22;
    this.vanity = 0;
    this.rate = 1;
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
      if (welcome(item.kind) || item.kind === 'mirror') continue;
      const left = closeness(item) / item.speed;
      if (left < least) {
        least = left;
        best = item;
      }
    }
    return best;
  }

  /** How near the next dish is, 0 to 1. The bill opens for it. */
  get appetite(): number {
    return this.items.reduce((most, item) => (isDish(item.kind) ? Math.max(most, clamp((4.5 - closeness(item)) / 3, 0, 1)) : most), 0);
  }

  /** How much is left of the slow time, 1 to 0. */
  get vain(): number {
    return this.vanity / VANITY;
  }

  /** The level that sets the speed. */
  private get pace(): number {
    return this.tally.level + (this.rush ? RUSH.ahead : 0);
  }

  /** How full the glare is, 0 to 1. */
  get power(): number {
    return this.charge / CHARGE;
  }

  /** One look, and everything unwelcome in sight gives up at once. False while it is not ready. */
  glare(): boolean {
    if (!this.running || this.charge < CHARGE) return false;
    const { left, right, top, bottom } = this.hooks.arena();
    const seen = this.items.filter(({ kind, x, y }) => !welcome(kind) && kind !== 'mirror' && x > left && x < right && y < top && y > bottom);
    if (seen.length === 0) return false;
    this.charge = 0;
    for (const item of seen) {
      if (item.rare === 'giant' && item.doom < 1 - DENT) item.doom += DENT;
      else this.judge(item);
    }
    return true;
  }

  get staring(): boolean {
    return this.target !== null;
  }

  update(dt: number): void {
    this.feathers.update(dt);
    if (!this.running) return;
    this.vanity = Math.max(0, this.vanity - dt);
    this.rate += ((this.vanity > 0 ? SLOW : 1) - this.rate) * (1 - Math.exp(-dt * 6));
    const flow = dt * this.rate;
    this.time += flow;
    const { tally } = this;
    // the first few come one by one, so that there is time to see how it works
    const learning = Math.max(0, 3 - this.sent) / 3;

    if (this.time > this.nextToy && this.items.length < Math.min(6, 2 + this.pace * 0.5)) {
      this.send(this.pick());
      this.sent++;
      const gap = Math.max(0.62, 1.95 * Math.pow(0.92, this.pace - 1)) + learning * 2.4;
      this.nextToy = this.time + gap * mix(0.75, 1.25, Math.random());
    }
    if (this.giant) {
      this.giant = false;
      this.send(this.pick(), 'giant');
    }
    if (this.time > this.nextHeart) {
      this.send('heart');
      this.nextHeart = this.time + mix(8, 13, Math.random());
    }
    if (this.time > this.nextDish) {
      this.send(DISHES[Math.floor(Math.random() * DISHES.length)]);
      this.nextDish = this.time + mix(12, 18, Math.random());
    }
    if (this.time > this.nextMirror) {
      this.send('mirror');
      this.nextMirror = this.time + mix(20, 30, Math.random());
    }

    this.target = this.aimed();
    let ended = false;
    for (const item of [...this.items]) {
      item.age += flow;
      const held = item === this.target;
      if (held) item.doom += dt / item.tough;
      else item.doom = Math.max(0, item.doom - flow * 0.35);
      if (item.doom >= 1) {
        this.judge(item);
        continue;
      }
      if (item.kind === 'mirror') {
        this.pass(item, flow * (held ? 0.3 : 1));
        continue;
      }
      const down = item.y + (isDish(item.kind) ? MOUTH : 0.08);
      const away = Math.hypot(item.x, down) || 1;
      const go = item.speed * (held ? 0.24 : 1) * Math.min(1, item.age * 1.6);
      const weave = Math.cos(item.age * 1.9 + item.phase) * 0.22 * clamp(away - 0.9, 0, 1);
      item.x += (-item.x / away) * go * flow + (down / away) * weave * flow;
      item.y += (-down / away) * go * flow - (item.x / away) * weave * flow;
      this.show(item);
      if (closeness(item) <= 0) ended = this.arrive(item) || ended;
    }
    tally.judgement = this.target ? this.target.doom * 100 : 0;
    tally.drama = Math.max(0, tally.drama - flow * 3.4);
    if (this.rush) {
      tally.patience = Math.max(0, tally.patience - (flow * 100) / RUSH.seconds);
      ended ||= tally.patience <= 0;
    }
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

  private send(kind: Kind, rare: Rare = null): void {
    const { left, right, top, bottom } = this.hooks.arena();
    const tall = top - bottom > (right - left) * 1.1;
    // away from the two buttons in the upper right corner, which a tap would press instead
    const dice = Math.random();
    const out = 0.34 * this.size * (rare === 'giant' ? GIANT.size : 1);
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
    const way = Math.random() < 0.5 ? 1 : -1;
    if (kind === 'mirror') {
      // it crosses above the head and never comes near
      x = way > 0 ? left - out : right + out;
      y = tall ? mix(1.5, top * 0.6, Math.random()) : Math.min(1.5, top * 0.62);
    }
    const mesh = isDish(kind) ? createDish(kind) : createToy(kind);
    const level = this.pace;
    // not among the first, which are there to learn from
    if (!rare && !welcome(kind) && kind !== 'mirror' && this.sent > 5 && Math.random() < (this.rush ? RUSH.gold : GOLDEN)) rare = 'gold';
    mesh.material.uniforms.uGold.value = Number(rare === 'gold');
    const seconds = (Math.max(3, 6.8 * Math.pow(0.93, level - 1)) + Math.max(0, 3 - this.sent)) * (welcome(kind) ? 1.15 : rare === 'gold' ? 0.8 : rare === 'giant' ? 2 : 1);
    const item: Item = {
      kind, rare, mesh, x, y, way, doom: 0, age: 0,
      tough: rare === 'giant' ? GIANT.tough : welcome(kind) || kind === 'mirror' ? 0.75 : Math.min(0.95, 0.46 + level * 0.035 + Math.random() * 0.14),
      speed: kind === 'mirror' ? (right - left + out * 2) / 7.5 : Math.hypot(x, y) / seconds,
      phase: Math.random() * 6.3,
      tilt: Math.random() - 0.5,
    };
    this.items.push(item);
    this.front.add(mesh);
    this.show(item);
    this.hooks.sent(kind, rare);
  }

  /** Carries a mirror on its way and takes it away at the other side. */
  private pass(item: Item, flow: number): void {
    const { left, right } = this.hooks.arena();
    item.x += item.way * item.speed * flow;
    item.y += Math.cos(item.age * 1.6 + item.phase) * 0.12 * flow;
    if (item.way > 0 ? item.x > right + 0.6 : item.x < left - 0.6) this.remove(item);
    else this.show(item);
  }

  private aimed(): Item | null {
    let best: Item | null = null;
    let least = this.reach + 0.24 * this.size;
    const { left, right, top, bottom } = this.hooks.arena();
    for (const item of this.items) {
      // nobody can stare at what has not come into the window yet
      if (Math.min(item.x - left, right - item.x, top - item.y, item.y - bottom) < 0.08) continue;
      // whatever is already being judged keeps a little advantage
      const d = Math.hypot(item.x - this.aim.x, item.y - this.aim.y) - (item === this.target ? 0.14 : 0)
        - (item.rare === 'giant' ? 0.24 * this.size : 0);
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
    const [a, b, c] = item.kind === 'heart' ? [0.05, 0, 0] : isDish(item.kind) ? SERVED[item.kind] : STANCE[item.kind];
    const facing = item.x > 0 && item.kind === 'duck' ? Math.PI + 0.7 : 0;
    mesh.rotation.set(
      a + Math.sin(age * 1.3 + phase) * 0.24,
      b + facing + Math.sin(age * 0.9 + phase) * 0.5,
      c + tilt * 0.6 + Math.sin(age * 1.7 + phase) * 0.16,
    );
    // a heart beats, a dish gets small enough for the bill
    const beat = item.kind === 'heart' ? 1 + Math.sin(age * 7) * 0.05 : isDish(item.kind) ? clamp(0.3 + closeness(item) * 0.12, 0.3, 0.92) : 1;
    // whatever is judged shrinks and loses its colour, a mirror only gets bigger
    const vain = item.kind === 'mirror';
    mesh.scale.setScalar(this.size * k * beat * (item.rare === 'giant' ? GIANT.size : 1) * (1 + item.doom * (vain ? 0.25 : -0.3)));
    mesh.material.uniforms.uDoom.value = vain ? 0 : clamp(item.doom * 1.15, 0, 1);
    mesh.material.uniforms.uTime.value = age;
  }

  private judge(item: Item): void {
    const { tally } = this;
    const k = this.hooks.depth(Z);
    this.feathers.burst(item.x * k, item.y * k, Z, welcome(item.kind) ? 12 : item.rare ? 30 : 16, item.rare === 'gold' ? [0xe3a93a, 0xf6dc93, 0xfff3cf] : COLOURS[item.kind]);
    this.remove(item);
    if (item.kind === 'mirror') {
      this.vanity = VANITY;
      this.hooks.admired();
      return;
    }
    if (welcome(item.kind)) {
      this.row = 0;
      tally.drama *= 0.4;
      this.hooks.broke(item.kind);
      return;
    }
    this.row++;
    tally.drama = Math.min(100, tally.drama + 15);
    const points = (25 + tally.level * 5) * times(tally.drama) * (item.rare === 'gold' ? CARAT : item.rare === 'giant' ? GIANT.worth : 1);
    this.charge = Math.min(CHARGE, this.charge + 1);
    tally.score += points;
    tally.judged++;
    this.hooks.judged(item.kind, item.x, item.y, points, this.row, item.rare);
    if (tally.judged % PER_LEVEL === 0) {
      tally.level++;
      this.giant = tally.level % GIANT.every === 0;
      this.hooks.levelled(tally.level);
    }
  }

  /** Returns true when that was one too many. */
  private arrive(item: Item): boolean {
    const { tally } = this;
    const k = this.hooks.depth(Z);
    this.remove(item);
    if (welcome(item.kind)) {
      tally.patience = Math.min(100, tally.patience + (this.rush ? RUSH.comfort : COMFORT));
      tally.score += LOVE;
      this.feathers.burst(item.x * k, item.y * k, Z, 10, COLOURS[item.kind]);
      if (item.kind === 'heart') this.hooks.loved(item.x, item.y);
      else this.hooks.ate(item.kind, item.x, item.y);
      return false;
    }
    this.row = 0;
    tally.drama = 0;
    tally.patience = Math.max(0, tally.patience - (this.rush ? RUSH.hit : HIT));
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

/** What the bird is glad to see. */
const welcome = (kind: Kind): kind is Dish | 'heart' => kind === 'heart' || isDish(kind);

/** How far something is from touching the face, or food from the bill. Zero or less when it does. */
const closeness = ({ kind, rare, x, y }: Pick<Item, 'kind' | 'rare' | 'x' | 'y'>): number =>
  (isDish(kind) ? Math.hypot(x, y + MOUTH) / 0.2 : Math.hypot(x / 1.05, (y + 0.1) / 0.86)) - (rare === 'giant' ? 1.3 : 1);
