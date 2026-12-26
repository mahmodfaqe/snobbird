import type { ArmPose } from './bird/pose.ts';
import { clamp, mix, smoothstep } from './bird/sdf.ts';

const WRIST = 0;
const TURN = 3;
const ELBOW = 7;
const BEND = 10;
const FAN = 15;
const HEAD = 16;
const SIZE = 17;
/** seconds until a hand has closed around what it is given */
const REACH = 0.42;

function write({ wrist, turn, elbow, bend, fan, onHead }: ArmPose, out: Float64Array): void {
  out.set(wrist, WRIST);
  out.set(turn, TURN);
  out.set(elbow, ELBOW);
  out.set(bend, BEND);
  out[FAN] = fan;
  out[HEAD] = onHead;
}

/** A turn and its negative are the same; this picks the one that is nearer. */
function nearer(turn: Float64Array, to: Float64Array): void {
  let along = 0;
  for (let i = TURN; i < ELBOW; i++) along += turn[i] * to[i];
  if (along < 0) for (let i = TURN; i < ELBOW; i++) turn[i] = -turn[i];
}

/** One arm on its way from pose to pose, every number on a spring of its own. */
export class Limb {
  private readonly value = new Float64Array(SIZE);
  private readonly speed = new Float64Array(SIZE);
  private readonly goal = new Float64Array(SIZE);
  private readonly grip = new Float64Array(SIZE);
  private held = false;
  private hold = 0;

  constructor(pose: ArmPose) {
    write(pose, this.value);
  }

  get busy(): boolean {
    return this.held;
  }

  /** Ties the hand to a thing that moves by itself. Without one it lets go. */
  take(pose: ArmPose | null): void {
    if (pose) {
      write(pose, this.grip);
      nearer(this.grip, this.value);
      this.held = true;
      return;
    }
    if (!this.held) return;
    this.held = false;
    // goes on from where the thing has left it
    for (let i = 0; i < SIZE; i++) this.value[i] = this.at(i);
    this.speed.fill(0);
    this.hold = 0;
  }

  aim(pose: ArmPose): void {
    write(pose, this.goal);
    nearer(this.goal, this.value);
  }

  step(dt: number, haste: number): void {
    if (this.held) this.hold = Math.min(1, this.hold + dt / REACH);
    for (let i = 0; i < SIZE; i++) {
      const pace = i >= BEND && i < FAN ? 2.7 : i >= TURN && i < ELBOW ? 1.8 : 1.5;
      const w = clamp(pace * haste, 0.4, 7) * Math.PI * 2;
      this.speed[i] += (w * w * (this.goal[i] - this.value[i]) - 2 * 0.78 * w * this.speed[i]) * dt;
      this.value[i] += this.speed[i] * dt;
    }
  }

  private at(i: number): number {
    return this.hold > 0 ? mix(this.value[i], this.grip[i], smoothstep(0, 1, this.hold)) : this.value[i];
  }

  read(out: ArmPose): void {
    for (let i = 0; i < 3; i++) {
      out.wrist[i] = this.at(WRIST + i);
      out.elbow[i] = this.at(ELBOW + i);
    }
    for (let i = 0; i < 4; i++) out.turn[i] = this.at(TURN + i);
    for (let i = 0; i < 5; i++) out.bend[i] = clamp(this.at(BEND + i), -0.06, 1);
    out.fan = this.at(FAN);
    out.onHead = clamp(this.at(HEAD), 0, 1);
  }
}
