import { Vector3, type Object3D, type Vector4 } from 'three';
import type { Bird } from './bird/Bird.ts';
import { createDish, createFork, CRUMBS, noodles, ROLLS, SERVED, type Edible } from './bird/food.ts';
import { grasp, type Hold } from './bird/grasp.ts';
import { mix, smoothstep } from './bird/sdf.ts';
import { Feathers } from './game/feathers.ts';
import { DISHES, type Dish } from './game/rules.ts';
import type { Sounds } from './game/sounds.ts';
import { Performer } from './performer.ts';

/** One part of the meal: k runs from 0 to 1 while it lasts. */
interface Step {
  seconds: number;
  begin?(): void;
  during?(k: number): void;
}

/** What is eaten as it is, bite by bite from its upper end. */
type Bitten = Exclude<Dish, 'pasta' | 'dolma'>;

const BELOW = -3.7;
const PLATE: Record<Dish, Vector3> = {
  pasta: new Vector3(-0.08, -1.5, 1.32), shawarma: new Vector3(0, -1.12, 1.26), pizza: new Vector3(0, -1.08, 1.26),
  burger: new Vector3(0, -1.28, 1.34), dolma: new Vector3(-0.1, -1.5, 1.36), gelato: new Vector3(0.02, -1.34, 1.26),
};
const MOUTHFULS = 3;
/** For each bite the height of the point that goes into the bill first, in the food's own space, and the size of the hole. */
const EDGE: Record<Bitten, { at: number[]; hole: number }> = {
  shawarma: { at: [0.45, 0.27, 0.12], hole: 0.185 }, pizza: { at: [0.43, 0.24, 0.04], hole: 0.185 },
  burger: { at: [0.24, 0.05, -0.1], hole: 0.24 }, gelato: { at: [0.72, 0.5, 0.27], hole: 0.21 },
};

const RIGHT = 1;
const LEFT = 0;
/** Around something upright, the thumb on the bird's side. */
const around = (at: number, thick: number, bend: number): Hold => ({
  at: [0, at, 0], inHand: [0.02, 0.27, -0.075 - thick], along: [-0.42, 0.36, 0.83], back: [0.86, 0.1, 0.4],
  bend: [bend, bend + 0.02, bend + 0.04, bend + 0.08, 0.3], fan: 0.05, steady: true,
});
const TRAY: Hold = { at: [0, -0.2, 0], inHand: [0, 0.32, -0.05], along: [0.78, 0, 0.62], back: [0, -1, 0], bend: [0.08, 0.06, 0.08, 0.1, 0.1], fan: 0.6 };
const HOLDS: Record<Dish, [Hold | null, Hold | null]> = {
  pasta: [TRAY, null],
  dolma: [{ ...TRAY, at: [0, -0.1, 0] }, null],
  pizza: [null, { at: [0.09, -0.4, 0.0], inHand: [0.03, 0.33, -0.085], along: [-0.66, 0.74, 0.1], back: [0.1, 0, -1], bend: [0.05, 0.03, 0.05, 0.08, 0.42], fan: 0.3 }],
  shawarma: [null, around(-0.16, 0.19, 0.5)],
  burger: [
    { at: [-0.4, -0.02, 0], inHand: [0, 0.3, -0.07], along: [0.24, 0.42, 0.87], back: [-0.92, 0.32, 0.1], bend: [0.3, 0.3, 0.32, 0.36, 0.2], fan: 0.35, steady: true },
    { at: [0.4, -0.02, 0], inHand: [0, 0.3, -0.07], along: [-0.24, 0.42, 0.87], back: [0.92, 0.32, 0.1], bend: [0.3, 0.3, 0.32, 0.36, 0.2], fan: 0.35, steady: true },
  ],
  gelato: [null, around(-0.14, 0.13, 0.6)],
};
const FORK: Hold = { at: [0, -0.34, 0], inHand: [0.05, 0.3, -0.1], along: [-0.5, 0.25, 0.83], back: [0.72, 0.42, 0.3], bend: [0.52, 0.62, 0.68, 0.74, 0.42], steady: true };
const PINCH: Hold = { at: [0.17, 0.03, 0.02], inHand: [0.16, 0.55, -0.27], along: [-0.72, 0.36, 0.58], back: [0.35, 0.8, 0.2], bend: [0.42, 0.47, 0.52, 0.58, 0.4], fan: 0.1, steady: true };

const ease = (k: number): number => smoothstep(0, 1, k);
/** Arrives a little too far and comes back. */
const spring = (k: number): number => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;

/** Brings the dishes and lets the bird eat them. */
export class Dinner {
  private readonly bird: Bird;
  private readonly performer: Performer;
  private readonly sounds: Sounds;
  private readonly crumbs = new Feathers();
  private readonly strands = noodles();
  private readonly fork = createFork();
  private readonly dishes = new Map<Dish, Edible>();
  private readonly from = new Vector3();
  private readonly at = new Vector3();
  private readonly held: [(() => void) | null, (() => void) | null] = [null, null];
  private steps: Step[] = [];
  private spent = 0;
  private time = 0;
  private nom: () => void = () => {};
  private done: () => void = () => {};

  constructor(bird: Bird, performer: Performer, sounds: Sounds) {
    this.bird = bird;
    this.performer = performer;
    this.sounds = sounds;
    this.strands.visible = this.fork.visible = false;
    bird.table.add(this.strands, this.fork);
    bird.front.add(this.crumbs.mesh);
  }

  get busy(): boolean {
    return this.steps.length > 0;
  }

  /** Builds the dishes one by one, so that none of them holds up a frame. */
  async prepare(): Promise<void> {
    for (const dish of DISHES) {
      await new Promise((r) => { setTimeout(r, 60); });
      this.cook(dish);
    }
    await this.bird.warm();
  }

  private cook(dish: Dish): Edible {
    let food = this.dishes.get(dish);
    if (!food) {
      food = createDish(dish);
      food.visible = false;
      this.dishes.set(dish, food);
      this.bird.table.add(food);
    }
    return food;
  }

  /** nom is called with every mouthful, done when the plate is empty. */
  serve(dish: Dish, nom: () => void, done: () => void): void {
    const food = this.cook(dish);
    this.stop();
    this.nom = nom;
    this.done = done;
    food.scale.setScalar(1);
    food.rotation.set(...SERVED[dish]);
    food.position.copy(PLATE[dish]).setY(BELOW);
    for (const bite of bites(food)) bite.set(0, 0, 0, 0);
    const holds = HOLDS[dish];
    this.steps = [
      { seconds: 0.4, begin: () => {
        this.performer.sign('fetch', 1.4, holds[RIGHT] ? RIGHT : LEFT);
        this.performer.watch(0, -2.6);
      } },
      { seconds: 0.95, begin: () => {
        food.visible = true;
        holds.forEach((hold, i) => { if (hold) this.grip(i, food, hold); });
      }, during: (k) => {
        food.position.y = mix(BELOW, PLATE[dish].y, spring(k));
        this.performer.watch(0, -1.9);
      } },
      { seconds: 0.55, begin: () => {
        this.sounds.plate();
        this.performer.watch(0, 0.1);
      } },
      ...(dish === 'pasta' ? this.twist(food) : dish === 'dolma' ? this.pick(food) : this.bite(food, dish)),
      { seconds: 0.75, begin: () => {
        this.letGo();
        this.performer.sign('dust', 0.7);
      } },
    ];
    this.enter();
  }

  /** Clears the table at once. */
  stop(): void {
    this.steps = [];
    this.strands.visible = this.fork.visible = false;
    this.performer.open(0);
    this.letGo();
    for (const food of this.dishes.values()) food.visible = false;
  }

  update(dt: number): void {
    this.crumbs.update(dt);
    if (!this.busy) return;
    this.time += dt;
    this.spent += dt;
    this.strands.material.uniforms.uTime.value = this.time;
    const step = this.steps[0];
    step.during?.(Math.min(1, this.spent / step.seconds));
    for (const follow of this.held) follow?.();
    if (this.spent < step.seconds) return;
    this.steps.shift();
    if (this.busy) {
      this.enter();
      return;
    }
    this.stop();
    this.done();
  }

  private enter(): void {
    this.spent = 0;
    this.steps[0].begin?.();
  }

  /** Closes a hand around something, which it then follows. */
  private grip(which: number, thing: Object3D, hold: Hold): void {
    this.held[which] = () => this.performer.hold(which, grasp(which, thing, hold));
  }

  private letGo(which?: number): void {
    for (const i of which === undefined ? [LEFT, RIGHT] : [which]) {
      this.held[i] = null;
      this.performer.hold(i, null);
    }
  }

  /** Two bites, and then all that is left. */
  private bite(food: Edible, dish: Bitten): Step[] {
    const chew = 0.95;
    const { at, hole } = EDGE[dish];
    const plate = PLATE[dish];
    const lift = (k: number, edge: number, deep: number): void => {
      this.at.set(0, edge, 0).applyEuler(food.rotation).multiplyScalar(food.scale.x);
      this.at.subVectors(this.bird.mouth, this.at).setZ(this.bird.mouth.z - deep);
      this.at.y += 0.02;
      food.position.lerpVectors(this.from, this.at, ease(k));
    };
    return [
      { seconds: 0.45, begin: () => this.performer.watch(0.1, -1.7) },
      ...Array.from({ length: MOUTHFULS }, (_, i): Step[] => {
        const last = i === MOUTHFULS - 1;
        return [
          { seconds: 0.5, begin: () => {
            this.from.copy(food.position);
            this.performer.open(1);
            this.performer.watch(0, -0.9);
          }, during: (k) => lift(k, at[i], 0.02) },
          ...(last ? [{ seconds: 0.2, during: (k: number) => {
            food.scale.setScalar(mix(1, 0.24, k));
            lift(1, at[i], 0.02 + k * 0.3);
          } }] : []),
          { seconds: 0.36, begin: () => {
            if (last) {
              food.visible = false;
              this.letGo();
            } else bites(food)[i].set(i % 2 ? 0.03 : -0.02, at[i] + 0.02, 0, hole);
            this.munch(dish, chew);
            this.from.copy(food.position);
          }, during: (k) => { if (!last) food.position.lerpVectors(this.from, plate, ease(k)); } },
          { seconds: Performer.meal(chew) - (last ? 0.2 : 0.75), begin: () => this.performer.watch(last ? 0 : 0.5, last ? 0 : -1.2) },
        ];
      }).flat(),
      ...(dish === 'gelato' ? [{ seconds: 1.7, begin: () => { this.performer.perform('freeze'); } }] : []),
    ];
  }

  /** Dolma: one roll after the other between two fingers. */
  private pick(plate: Edible): Step[] {
    const chew = 0.9;
    const rolls = plate.children;
    ROLLS.forEach(({ at, turn }, i) => {
      rolls[i].visible = true;
      rolls[i].position.set(...at);
      rolls[i].rotation.set(...turn);
    });
    const start = new Vector3();
    const goal = new Vector3();
    const steps = rolls.map((roll, i): Step[] => [
      { seconds: 0.5, begin: () => {
        this.performer.watch(0.2, -4);
        this.grip(RIGHT, roll, PINCH);
      } },
      { seconds: 0.62, begin: () => {
        start.copy(roll.position);
        this.performer.watch(0, 0.4);
        this.performer.open(1);
      }, during: (k) => {
        // its end goes into the bill first, so on the way it turns upright
        roll.rotation.set(0, mix(ROLLS[i].turn[1], 0, k), mix(0, Math.PI * 0.42, ease(k)));
        goal.set(0.02, -0.15, 0).add(this.bird.mouth).setZ(this.bird.mouth.z + 0.06);
        plate.updateWorldMatrix(true, false);
        plate.worldToLocal(goal);
        roll.position.lerpVectors(start, goal, ease(k));
        roll.position.y += Math.sin(k * Math.PI) * 0.12;
      } },
      { seconds: 0.16, begin: () => { start.copy(roll.position); }, during: (k) => {
        goal.copy(this.bird.mouth).setZ(this.bird.mouth.z - 0.25);
        plate.worldToLocal(goal);
        roll.position.lerpVectors(start, goal, k);
      } },
      { seconds: 0.4, begin: () => {
        roll.visible = false;
        this.letGo(RIGHT);
        this.munch('dolma', chew);
      } },
      { seconds: Performer.meal(chew) - 0.6, begin: () => this.performer.watch(i % 2 ? -0.8 : 0.7, -0.4) },
    ]);
    return [...steps.flat(), this.clear(plate, 'dolma')];
  }

  /** Pasta: fork into the bowl, turn it, up to the bill, and the ends are pulled in. */
  private twist(plate: Edible): Step[] {
    const nest = plate.children[0];
    const { fork } = this;
    const load = fork.children[0];
    const { uLong, uSwing } = this.strands.material.uniforms;
    const heap = (n: number): void => { nest.scale.set(mix(0.45, 1, n), Math.max(0.001, n), mix(0.45, 1, n)); };
    heap(1);
    nest.visible = true;
    const chew = 0.75;
    /** where the fork is, given the place of its tines, and how far it leans to the right */
    const tines = (x: number, y: number, z: number, lean: number, nod: number, turn = 0): void => {
      fork.rotation.set(nod, turn, lean, 'ZXY');
      this.at.set(0, 0.33, 0).applyEuler(fork.rotation);
      fork.position.set(x - this.at.x, y - this.at.y, z - this.at.z);
    };
    const inBowl = { x: PLATE.pasta.x + 0.1, y: PLATE.pasta.y + 0.2, z: PLATE.pasta.z + 0.02, lean: 2.35, nod: 0.25 };
    const beside = { x: 0.68, y: -1.22, z: 1.4, lean: 0.36, nod: 0.12 };
    const go = (a: typeof inBowl, b: typeof inBowl, k: number, turn = 0): void =>
      tines(mix(a.x, b.x, k), mix(a.y, b.y, k), mix(a.z, b.z, k), mix(a.lean, b.lean, k), mix(a.nod, b.nod, k), turn);
    const atBill = (deep: number): typeof inBowl =>
      ({ x: this.bird.mouth.x, y: this.bird.mouth.y - 0.02, z: this.bird.mouth.z + 0.14 - deep, lean: 1.25, nod: -0.75 });
    const steps = Array.from({ length: MOUTHFULS }, (_, i): Step[] => [
      { seconds: 0.5, begin: () => this.performer.watch(0, -4.2), during: (k) => go(beside, inBowl, ease(k)) },
      { seconds: 0.5, begin: () => { load.visible = true; }, during: (k) => {
        go(inBowl, inBowl, 0, k * Math.PI * 5);
        load.scale.setScalar(mix(0.2, 1, ease(k)));
        heap(1 - (i + k) / MOUTHFULS);
        if (k > 0.98 && i === MOUTHFULS - 1) nest.visible = false;
      } },
      { seconds: 0.55, begin: () => {
        this.strands.visible = true;
        uSwing.value = 0.5;
        this.performer.watch(0, 0.5);
        this.performer.open(0.85);
      }, during: (k) => {
        go(inBowl, atBill(0), ease(k));
        uLong.value = 0.62 * smoothstep(0.1, 0.6, k);
        this.hang(load);
      } },
      { seconds: 0.18, during: (k) => {
        go(atBill(0), atBill(0.3), k);
        load.scale.setScalar(mix(1, 0.55, k));
        this.hang(this.bird.mouth);
      } },
      { seconds: 0.62, begin: () => {
        load.visible = false;
        this.sounds.slurp(0.6);
        this.performer.open(0.2);
      }, during: (k) => {
        go(atBill(0.2), beside, ease(Math.min(1, k * 1.3)));
        this.hang(this.bird.mouth);
        uLong.value = 0.62 * (1 - k * k);
        uSwing.value = 0.4 + 2.6 * k;
      } },
      { seconds: Performer.meal(chew) - 1, begin: () => {
        this.strands.visible = false;
        this.munch('pasta', chew);
        this.performer.watch(i % 2 ? 0.8 : -0.7, -0.6);
      }, during: () => go(beside, beside, 0) },
    ]).flat();
    const take: Step[] = [
      { seconds: 0.4, begin: () => {
        this.performer.sign('fetch', 0.5, RIGHT);
        this.performer.watch(1.2, -3);
      } },
      { seconds: 0.55, begin: () => {
        load.visible = false;
        fork.visible = true;
        this.grip(RIGHT, fork, FORK);
      }, during: (k) => go({ ...beside, y: BELOW }, beside, ease(k)) },
    ];
    return [...take, ...steps, this.clear(plate, 'pasta', fork)];
  }

  /** Lets the ends of the spaghetti hang from a thing or a place. */
  private hang(from: Object3D | Vector3): void {
    if (from instanceof Vector3) this.strands.position.copy(from);
    else from.getWorldPosition(this.strands.position);
    this.strands.position.z += 0.03;
  }

  /** The empty plate goes down again. */
  private clear(plate: Edible, dish: Dish, fork?: Edible): Step {
    const at = new Vector3();
    return { seconds: 0.6, begin: () => {
      this.performer.watch(0, 0);
      if (fork) at.copy(fork.position);
    }, during: (k) => {
      plate.position.y = mix(PLATE[dish].y, BELOW, k * k);
      if (fork) fork.position.y = at.y - k * k * 2.2;
    } };
  }

  private munch(dish: Dish, chew: number): void {
    const { mouth } = this.bird;
    const k = this.bird.depth(1);
    this.crumbs.burst(mouth.x * k, (mouth.y - 0.05) * k, 1, dish === 'pasta' ? 7 : 11, CRUMBS[dish]);
    if (dish !== 'pasta' && dish !== 'gelato') this.sounds.crunch();
    this.performer.bite(chew);
    this.sounds.gulp(chew);
    this.nom();
  }
}

const bites = (food: Edible): Vector4[] => food.material.uniforms.uBite.value;
