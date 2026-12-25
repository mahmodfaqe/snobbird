import { Vector3, type Vector4 } from 'three';
import type { Bird } from './bird/Bird.ts';
import { createDish, CRUMBS, noodles, SERVED, type Edible } from './bird/food.ts';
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

const PLATE = new Vector3(0, -1.04, 1.26);
const BELOW = new Vector3(0, -3.6, 1.3);
const MOUTHFULS = 3;
/** Height of the point that goes into the bill first, for each bite, in the food's own space. */
const EDGE: Record<Exclude<Dish, 'pasta'>, number[]> = { shawarma: [0.45, 0.27, 0.12], pizza: [0.43, 0.24, 0.04] };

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
  private readonly dishes = new Map<Dish, Edible>();
  private readonly from = new Vector3();
  private readonly at = new Vector3();
  private steps: Step[] = [];
  private spent = 0;
  private time = 0;
  private nom: () => void = () => {};
  private done: () => void = () => {};

  constructor(bird: Bird, performer: Performer, sounds: Sounds) {
    this.bird = bird;
    this.performer = performer;
    this.sounds = sounds;
    this.strands.visible = false;
    bird.table.add(this.strands);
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
    food.visible = true;
    food.scale.setScalar(1);
    food.rotation.set(...SERVED[dish]);
    for (const bite of bites(food)) bite.set(0, 0, 0, 0);
    this.steps = [
      { seconds: 0.9, during: (k) => {
        food.position.lerpVectors(BELOW, PLATE, spring(k));
        this.performer.watch(0, -1.9);
      } },
      { seconds: 0.55, begin: () => {
        this.sounds.plate();
        this.performer.watch(0, 0.1);
      } },
      { seconds: 0.5, begin: () => this.performer.watch(0.1, -1.7) },
      ...(dish === 'pasta' ? this.slurp(food) : this.bite(food, dish)),
      { seconds: 0.3 },
    ];
    this.enter();
  }

  /** Clears the table at once. */
  stop(): void {
    this.steps = [];
    this.strands.visible = false;
    this.performer.open(0);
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
    if (this.strands.visible) this.strands.position.copy(this.bird.mouth).add(HANG);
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

  /** Pizza and shawarma: two bites, and then all that is left. */
  private bite(food: Edible, dish: Exclude<Dish, 'pasta'>): Step[] {
    const chew = 0.95;
    const lift = (k: number, edge: number, deep: number): void => {
      this.at.set(0, edge, 0).applyEuler(food.rotation).multiplyScalar(food.scale.x);
      this.at.subVectors(this.bird.mouth, this.at).setZ(this.bird.mouth.z - deep);
      this.at.y += 0.02;
      food.position.lerpVectors(this.from, this.at, ease(k));
    };
    return Array.from({ length: MOUTHFULS }, (_, i): Step[] => {
      const edge = EDGE[dish][i];
      const last = i === MOUTHFULS - 1;
      return [
        { seconds: 0.5, begin: () => {
          this.from.copy(food.position);
          this.performer.open(1);
          this.performer.watch(0, -0.9);
        }, during: (k) => lift(k, edge, 0.02) },
        ...(last ? [{ seconds: 0.2, during: (k: number) => {
          food.scale.setScalar(mix(1, 0.24, k));
          lift(1, edge, 0.02 + k * 0.3);
        } }] : []),
        { seconds: 0.36, begin: () => {
          if (last) food.visible = false;
          else bites(food)[i].set(i % 2 ? 0.03 : -0.02, edge + 0.02, 0, 0.185);
          this.munch(dish, chew);
          this.from.copy(food.position);
        }, during: (k) => { if (!last) food.position.lerpVectors(this.from, PLATE, ease(k)); } },
        { seconds: Performer.meal(chew) - (last ? 0.2 : 0.75), begin: () => this.performer.watch(last ? 0 : 0.5, last ? 0 : -1.2) },
      ];
    }).flat();
  }

  /** Pasta: down to the bowl, up again, and in with it. */
  private slurp(plate: Edible): Step[] {
    const nest = plate.children[0];
    const { uLong, uSwing } = this.strands.material.uniforms;
    const heap = (n: number): void => { nest.scale.set(mix(0.45, 1, n), n, mix(0.45, 1, n)); };
    heap(1);
    nest.visible = true;
    const chew = 0.75;
    let long = 0;
    const steps = Array.from({ length: MOUTHFULS }, (_, i): Step[] => [
      { seconds: 0.55, begin: () => {
        this.performer.watch(0, -4.5);
        this.performer.open(0.4);
      }, during: (k) => { plate.position.y = PLATE.y + ease(k) * 0.12; } },
      { seconds: 0.6, begin: () => {
        this.strands.visible = true;
        uSwing.value = 0.25;
        this.performer.watch(0, 1.6);
      }, during: (k) => {
        plate.position.y = PLATE.y + mix(0.12, -0.26, ease(k));
        long = Math.max(0.1, (this.bird.mouth.y - plate.position.y - 0.1) / 0.95);
        uLong.value = long;
      } },
      { seconds: 0.95, begin: () => {
        this.sounds.slurp(0.9);
        this.performer.open(0.24);
      }, during: (k) => {
        uLong.value = long * (1 - k * k);
        uSwing.value = 0.3 + 2.6 * k;
        heap(1 - (i + k) / MOUTHFULS);
        plate.position.y = PLATE.y - (1 - ease(k)) * 0.26;
      } },
      { seconds: Performer.meal(chew) - 0.6, begin: () => {
        this.strands.visible = false;
        if (i === MOUTHFULS - 1) nest.visible = false;
        this.munch('pasta', chew);
        this.performer.watch(i % 2 ? 0.8 : -0.7, -0.6);
      } },
    ]).flat();
    return [...steps, { seconds: 0.6, begin: () => this.performer.watch(0, 0), during: (k) => plate.position.lerpVectors(PLATE, BELOW, k * k) }];
  }

  private munch(dish: Dish, chew: number): void {
    const { mouth } = this.bird;
    const k = this.bird.depth(1);
    this.crumbs.burst(mouth.x * k, (mouth.y - 0.05) * k, 1, dish === 'pasta' ? 7 : 11, CRUMBS[dish]);
    if (dish !== 'pasta') this.sounds.crunch();
    this.performer.bite(chew);
    this.sounds.gulp(chew);
    this.nom();
  }
}

/** how far before the bill the strands hang */
const HANG = new Vector3(0, 0, 0.03);

const bites = (food: Edible): Vector4[] => food.material.uniforms.uBite.value;
