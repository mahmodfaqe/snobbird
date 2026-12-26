import { Group, Vector3 } from 'three';
import type { Bird } from './bird/Bird.ts';
import { colour, createGiftbox, createJar, createRays, createTable, Glints, type Giftbox, type Jar } from './bird/jar.ts';
import { facing, type ArmPose } from './bird/pose.ts';
import { clamp, mix, smoothstep } from './bird/sdf.ts';
import { createShown, createSmallChange, createWorn, SPARKS, type Bauble } from './bird/trinkets.ts';
import type { Sounds } from './game/sounds.ts';
import type { Gesture } from './gestures.ts';
import type { Performer } from './performer.ts';
import type { Catch } from './rooms.ts';
import { TRINKETS, TROVE, type Slot, type Trinket } from './trove.ts';

/** One part of the show: k runs from 0 to 1 while it lasts. */
interface Step {
  seconds: number;
  begin?(): void;
  during?(k: number): void;
}

/** The top of the table, seen from between the eyes, on the side where there are no words. */
const TABLE = { x: 1.2, y: -3.02, z: 0.95 };
/** Where a piece is shown around. */
const STAGE = new Vector3(0, -1.6, 2.2);
/** How deep a hand goes: over the jar, and among the pearls. */
const OVER = -0.98;
const DEEP = -1.5;
/** the light behind each rank, and how much of it comes in beams */
const HALO: [number, number, number][] = [[0xffe9c0, 0.6, 0.3], [0xf7c2d8, 0.75, 0.7], [0xffd27a, 1, 1]];
const FANS = [0xf0bd52, 0xffe2a0, 0xffffff];

/** Where each piece ends up on the bird, for the light that flies there; the wing with ring and bracelet lies on top. */
const GOAL: Record<Slot, [number, number, number][]> = {
  ears: [[-0.98, -0.36, 0.4], [0.98, -0.36, 0.4]], neck: [[0, -1.85, 0.8]], chest: [[0.4, -1.95, 0.7]],
  wrist: [[0.04, -2.42, 1.2]], finger: [[0.48, -2.24, 1.2]], hair: [[0.6, 0.6, 0.6]],
};
/** What the bird does with itself when it has something new on. */
const POSES: Record<Slot, [Gesture, number]> = {
  ears: ['preen', 2.4], hair: ['preen', 2.4], neck: ['hips', 2.6], chest: ['hips', 2.6], wrist: ['flaunt', 2.8], finger: ['flaunt', 2.8],
};

const ease = (k: number): number => smoothstep(0, 1, k);
/** Falls, and jumps up again a little. */
const drop = (k: number): number => (k < 0.7 ? (k / 0.7) ** 2 : 1 - 0.32 * Math.sin(((k - 0.7) / 0.3) * Math.PI) * (1 - k));

/** The table beside the bird, the box on it, and the hand that goes into the jar. */
export class Unboxing {
  private readonly bird: Bird;
  private readonly performer: Performer;
  private readonly sounds: Sounds;
  private readonly calm: boolean;
  /** 1 when the table stands on the viewer's right, and the arm on that side */
  private readonly side: number;
  private readonly arm: number;
  private readonly table = new Group();
  private readonly glints = new Glints();
  private readonly rays = createRays();
  private jar: Jar | null = null;
  private gift: Giftbox | null = null;
  private piece: Bauble | null = null;
  private steps: Step[] = [];
  private spent = 0;
  private time = 0;
  private here = false;
  private risen = 0;
  private wrapped = true;
  /** the hand in the jar, in the space of its arm */
  private readonly hand = new Vector3();
  private readonly at = new Vector3();
  private finish: () => void = () => {};

  constructor(bird: Bird, performer: Performer, sounds: Sounds, side: number, calm: boolean) {
    this.bird = bird;
    this.performer = performer;
    this.sounds = sounds;
    this.side = side;
    this.arm = side > 0 ? 1 : 0;
    this.calm = calm;
    this.table.visible = false;
    this.rays.position.copy(STAGE).setZ(1.7);
    this.rays.scale.setScalar(4.6);
    bird.table.add(this.table, this.rays, this.glints.mesh);
  }

  get busy(): boolean {
    return this.steps.length > 0;
  }

  /** Builds everything part by part, so that no part of it holds up a frame. */
  async prepare(): Promise<void> {
    const pause = (): Promise<void> => new Promise((r) => { setTimeout(r, 60); });
    await pause();
    this.table.add(createTable());
    await pause();
    this.jar = createJar();
    for (const fill of this.jar.fill) {
      await pause();
      fill();
    }
    await pause();
    this.gift = createGiftbox();
    this.table.add(this.jar.group, this.gift.group);
    await this.bird.warm();
  }

  /** What stands on the table: the wrapped box, or the jar with whatever is left in it. */
  set(wrapped: boolean, found: number): void {
    if (this.busy) return;
    this.wrapped = wrapped;
    if (!this.jar || !this.gift) return;
    this.gift.group.visible = wrapped;
    this.jar.group.visible = !wrapped;
    this.empty(found);
    this.close();
  }

  /** Makes what will come out next while nobody is waiting for it. */
  expect(next: Trinket | null): void {
    window.setTimeout(() => {
      if (!next || this.busy) return;
      createShown(next).material.dispose();
      createWorn(next).material.dispose();
    }, 400);
  }

  private empty(found: number): void {
    const { layers, bow } = this.jar!;
    // the lowest layer stays: nobody ever gets to the bottom of such a jar
    layers.forEach((layer, i) => { layer.visible = i === 0 || found < [0, 10, 5][i]; });
    bow.visible = found < TRINKETS.length;
  }

  /** Puts the lid back and the walls up, for the next day. */
  private close(): void {
    const { group, lid, walls } = this.gift!;
    group.rotation.z = 0;
    lid.position.set(0, lid.userData.y as number, 0);
    lid.rotation.set(0, 0, 0);
    lid.scale.setScalar(1);
    for (const wall of walls) {
      wall.rotation.x = 0;
      wall.scale.setScalar(1);
    }
    this.jar!.group.scale.setScalar(1);
    this.jar!.group.rotation.set(0, 0, 0);
  }

  enter(): void {
    this.here = true;
  }

  /** Clears everything away. Whatever was on its way counts as arrived. */
  leave(): void {
    this.here = false;
    this.stop();
  }

  private stop(): void {
    if (this.busy) {
      this.steps = [];
      this.finish();
    }
    this.drop();
    this.rays.visible = false;
    this.performer.hold(this.arm, null);
  }

  private drop(): void {
    if (!this.piece) return;
    this.bird.table.remove(this.piece);
    this.piece.material.dispose();
    this.piece = null;
  }

  /** Shows how a piece comes to light. seen is called when it can be recognised, worn when the bird puts it on, done at the end. */
  open({ what, wrapped }: Catch, found: number, seen: () => void, worn: () => void, done: () => void): void {
    this.stop();
    let state = 0;
    const next = (to: number): void => {
      while (state < to) [seen, worn, done][state++]();
    };
    this.finish = () => next(3);
    const rank = what ? TROVE[what].rank : 0;
    const colours = what ? SPARKS[TROVE[what].slot] : FANS;
    const piece = this.piece = what ? createShown(what) : createSmallChange();
    const [size, turned] = [piece.scale.x * 1.12, piece.rotation.y];
    piece.visible = false;
    this.bird.table.add(piece);
    this.wrapped = false;
    // it is still in there
    this.empty(what ? found - 1 : found);
    const show: Step[] = [
      { seconds: this.calm ? 0.2 : 0.6, begin: () => {
        piece.visible = true;
        this.empty(found);
        this.at.copy(piece.position);
        this.performer.hold(this.arm, null);
        this.performer.watch(0, -1.5);
        this.light(rank);
        this.sounds.reveal(rank);
      }, during: (k) => {
        piece.position.lerpVectors(this.at, STAGE, ease(k));
        piece.position.y += Math.sin(k * Math.PI) * 0.28;
        piece.scale.setScalar(size * mix(0.3, 1, ease(k)));
        piece.rotation.y = turned + (1 - ease(k)) * Math.PI * 2 * -this.side;
        this.rays.material.uniforms.uShow.value = HALO[rank][1] * k;
      } },
      { seconds: 1.7 + rank * 0.3, begin: () => {
        next(1);
        this.glints.burst(STAGE, 14 + rank * 10, colours, 1.5 + rank * 0.4);
        if (rank === 2) this.performer.watch(0, -1.2);
      }, during: (k) => {
        const t = this.time;
        piece.position.y = STAGE.y + Math.sin(t * 2.1) * 0.025;
        piece.rotation.y = turned + Math.sin(k * Math.PI * 2) * 0.55;
        if (!this.calm && Math.random() < 0.16 + rank * 0.1) this.glints.burst(this.at.copy(STAGE).setZ(2.4), 1, colours, 0.55, true);
      } },
      { seconds: 0.45, during: (k) => {
        piece.scale.setScalar(size * (1 - ease(k)) + 0.0001);
        piece.rotation.y = turned + k * k * 5;
        this.rays.material.uniforms.uShow.value = HALO[rank][1] * (1 - k);
        for (const goal of what ? GOAL[TROVE[what].slot] : []) {
          this.at.set(...goal);
          this.at.lerpVectors(STAGE, this.at, ease(k));
          this.glints.burst(this.at, 1, colours, 0.05, true);
        }
      } },
      // the bird shows itself off for longer than that, but the next hand may already go into the jar
      { seconds: 0.5, begin: () => {
        this.drop();
        this.rays.visible = false;
        next(2);
        if (!what) return;
        const { slot } = TROVE[what];
        for (const goal of GOAL[slot]) this.glints.burst(this.at.set(...goal), 9 + rank * 4, colours, 0.8);
        this.sounds.worn();
        this.performer.release();
        const [gesture, seconds] = POSES[slot];
        this.performer.sign(gesture, seconds, slot === 'wrist' || slot === 'finger' ? 0 : 1 - this.arm);
      } },
    ];
    this.steps = [...(wrapped ? this.unwrap() : []), ...(this.calm ? [] : this.reach(piece, size, found, what === 'ribbon')), ...show];
    if (this.calm) piece.position.copy(STAGE);
    this.begin();
  }

  /** The lid flies off, the walls fall open, and there it stands. */
  private unwrap(): Step[] {
    const { group, lid, walls } = this.gift!;
    const jar = this.jar!.group;
    const { side } = this;
    const y = lid.userData.y as number;
    this.close();
    group.visible = true;
    jar.visible = true;
    return [
      { seconds: this.calm ? 0.1 : 0.7, begin: () => {
        this.performer.watch(side * 1.6, -1.6);
        this.sounds.unwrap();
      }, during: (k) => {
        group.rotation.z = Math.sin(k * Math.PI * 9) * 0.035 * Math.sin(k * Math.PI);
        lid.position.y = y + Math.abs(Math.sin(k * Math.PI * 4.5)) * 0.05 * k;
      } },
      { seconds: this.calm ? 0.1 : 0.85, begin: () => {
        this.at.set(TABLE.x * side, TABLE.y + y + 0.1, TABLE.z + 0.5);
        this.glints.burst(this.at, 26, [0xf6b6d2, 0xffffff, 0xe6d3ee, 0xf0bd52], 2.3);
        this.sounds.pop(7);
      }, during: (k) => {
        lid.position.set(side * k * 1.5, y + k * 2.6 - k * k * 1.7, -k * 0.6);
        lid.rotation.set(k * 0.7, 0, -side * k * 2.4);
        lid.scale.setScalar(1 - 0.999 * smoothstep(0.55, 1, k));
        walls.forEach((wall, i) => { wall.rotation.x = drop(clamp(k * 1.5 - i * 0.12, 0, 1)) * 1.62; });
        jar.scale.setScalar(1 + 0.05 * Math.sin(k * Math.PI * 3) * (1 - k));
      } },
      { seconds: 0.3, during: (k) => {
        for (const wall of walls) wall.scale.set(1, 1 - 0.999 * k, 1);
      } },
      { seconds: 0.05, begin: () => { group.visible = false; } },
    ];
  }

  /** A wing goes over the rim, feels about, and comes back with something. The ribbon is the only thing it finds outside. */
  private reach(piece: Bauble, size: number, found: number, outside: boolean): Step[] {
    const { hand, side } = this;
    const { group, layers, bow } = this.jar!;
    const [deep, front] = outside ? [-1.32, TABLE.z + 0.5] : [DEEP, TABLE.z];
    const put = (close: number): void => {
      this.performer.hold(this.arm, wing(hand, close));
      // what hangs from the tips
      piece.position.set((hand.x - 0.04) * side, hand.y - 0.6, hand.z + 0.06);
    };
    return [
      { seconds: 0.55, begin: () => {
        hand.set(TABLE.x, OVER, front);
        this.performer.watch(side * 1.5, -1.9);
      }, during: () => put(0.1) },
      { seconds: 0.34, during: (k) => {
        hand.y = mix(OVER, deep, ease(k));
        put(0.1);
      } },
      { seconds: outside ? 0.6 : 0.95, begin: () => (outside ? this.sounds.unwrap() : this.sounds.rummage()), during: (k) => {
        const t = k * Math.PI * 2;
        const wild = Math.sin(k * Math.PI);
        hand.set(TABLE.x + Math.sin(t * 2.5) * 0.055 * wild, deep + Math.sin(t * 4) * 0.045 * wild, front + Math.cos(t * 2.5) * 0.05 * wild);
        group.rotation.z = Math.sin(t * 5) * 0.014 * wild;
        if (outside) bow.rotation.y = Math.sin(t * 3) * 0.12 * wild;
        else layers.forEach((layer, i) => {
          layer.rotation.y = Math.sin(t * 2 + i) * 0.05 * wild;
          layer.position.y = Math.abs(Math.sin(t * 5 + i * 2)) * 0.012 * wild;
        });
        put(0.15 + 0.4 * Math.abs(Math.sin(t * 3)));
      } },
      { seconds: 0.5, begin: () => {
        piece.visible = true;
        this.empty(found);
        this.sounds.key(5);
      }, during: (k) => {
        hand.set(mix(TABLE.x, 0.86, ease(k)), mix(deep, OVER + 0.12, ease(k)), mix(front, 1.35, ease(k)));
        put(0.55);
        piece.scale.setScalar(size * mix(0.05, 0.3, ease(k)));
        this.performer.watch(side * mix(1.5, 0.7, k), mix(-1.9, -1, k));
      } },
    ];
  }

  private light(rank: number): void {
    const { rays } = this;
    const [hex, , beams] = HALO[rank];
    rays.visible = true;
    rays.material.uniforms.uColour.value.copy(colour(hex));
    rays.material.uniforms.uBeams.value = beams;
  }

  private begin(): void {
    this.spent = 0;
    this.steps[0].begin?.();
  }

  update(dt: number): void {
    const { performer, table } = this;
    this.time += dt;
    // a scene needs both wings, so the table makes room for it
    const goal = this.here && this.gift && !performer.acting ? 1 : 0;
    this.risen = this.calm ? goal : this.risen + (goal - this.risen) * (1 - Math.exp(-dt * 5.5));
    table.visible = this.risen > 0.01;
    performer.beside = this.risen > 0.25 ? this.arm : null;
    this.glints.update(dt);
    if (table.visible) table.position.set(TABLE.x * this.side, mix(TABLE.y - 2.4, TABLE.y, this.risen), TABLE.z);
    this.rays.material.uniforms.uTime.value = this.time;
    if (!this.busy) {
      if (this.wrapped && table.visible && this.gift && !this.calm) this.fidget();
      return;
    }
    this.spent += dt;
    const step = this.steps[0];
    step.during?.(Math.min(1, this.spent / step.seconds));
    if (this.spent < step.seconds) return;
    this.steps.shift();
    if (this.busy) this.begin();
    else this.finish();
  }

  /** Something in there cannot wait. */
  private fidget(): void {
    const { group, lid } = this.gift!;
    const t = this.time % 5;
    const k = t < 0.8 ? Math.sin((t / 0.8) * Math.PI) : 0;
    group.rotation.z = Math.sin(t * 38) * 0.018 * k;
    lid.position.y = (lid.userData.y as number) + Math.abs(Math.sin(t * 19)) * 0.035 * k;
  }
}

/** The pose of an arm whose hand hangs down into something. */
function wing({ x, y, z }: Vector3, close: number): ArmPose {
  return {
    wrist: [x, y, z], turn: facing([-0.05, -1, 0.1], [0, 0.12, 1]), elbow: [1, 0.75, -0.25],
    bend: [close * 0.5, close * 0.46, close * 0.5, close * 0.56, close * 0.8], fan: 0.1, onHead: 0,
  };
}
