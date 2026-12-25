import { restPose, type Pose } from './bird/pose.ts';
import { clamp, mix, smoothstep } from './bird/sdf.ts';

export type Mood = 'hmph' | 'ugh' | 'nope' | 'pfft';

/** Damped spring that follows a moving target. */
class Spring {
  value = 0;
  speed = 0;
  private readonly stiffness: number;
  private readonly damping: number;

  constructor(frequency: number, damping: number) {
    const w = frequency * Math.PI * 2;
    this.stiffness = w * w;
    this.damping = 2 * damping * w;
  }

  step(target: number, dt: number): number {
    this.speed += (this.stiffness * (target - this.value) - this.damping * this.speed) * dt;
    this.value += this.speed * dt;
    return this.value;
  }
}

const MAX_STEP = 1 / 120;

/** Turns what the visitor does into poses for the bird. */
export class Performer {
  readonly pose: Pose = restPose();
  private readonly yaw = new Spring(1.55, 0.72);
  private readonly pitch = new Spring(1.6, 0.8);
  private readonly roll = new Spring(1.35, 0.62);
  private readonly lean = new Spring(1.5, 0.52);
  private readonly bow = new Spring(1.3, 0.7);
  private readonly dragX = new Spring(3.2, 0.32);
  private readonly dragY = new Spring(3.2, 0.32);
  private lookX = 0;
  private lookY = 0;
  private gazeX = 0;
  private gazeY = 0;
  private lids = 0.64;
  private widen = 0;
  private time = 0;
  private blinkAt = 1.6;
  private blinkStart = -1;
  private blinkLong = false;
  private glareUntil = 0;
  private rollEyesFrom = -1;
  private shakeFrom = -1;
  private wanderAt = 0;
  private wanderX = 0;
  private wanderY = 0;
  private following = false;
  private readonly calm: boolean;

  constructor(calm: boolean) {
    this.calm = calm;
  }

  /** Point of interest in head-widths from the eyes, +y up. */
  watch(x: number, y: number): void {
    const jump = Math.hypot(x - this.lookX, y - this.lookY);
    this.widen = Math.min(0.32, this.widen + jump * 0.05);
    this.lookX = x;
    this.lookY = y;
    this.following = true;
  }

  /** Nothing to look at: the gaze wanders by itself. */
  release(): void {
    this.following = false;
    this.wanderAt = this.time + 0.6;
  }

  /** side: -1 when the poke comes from the viewer's left, 1 from the right. */
  react(mood: Mood, side: number): void {
    const force = this.calm ? 0.25 : 1;
    if (mood === 'hmph') {
      this.lean.speed += -side * 6.2 * force;
      this.roll.speed += -side * 3.4 * force;
      this.yaw.speed += -side * 3 * force;
      this.pitch.speed += 1.6 * force;
      this.widen = 0.36;
      this.glareUntil = this.time + 3;
      this.blinkAt = this.time + 1.4;
    } else if (mood === 'ugh') {
      this.blink(true);
      this.rollEyesFrom = this.time + 0.1;
      this.glareUntil = this.time + 3;
      this.bow.speed += 1.1 * force;
    } else if (mood === 'nope') {
      this.shakeFrom = this.time;
      this.glareUntil = this.time + 1.8;
    } else {
      this.pitch.speed += 3.4 * force;
      this.roll.speed += side * 2.6 * force;
      this.blink(false);
      this.glareUntil = this.time + 1.6;
    }
  }

  private blink(long: boolean): void {
    this.blinkStart = this.time;
    this.blinkLong = long;
  }

  update(delta: number): Pose {
    let left = Math.min(delta, 0.1);
    while (left > 0) {
      const dt = Math.min(left, MAX_STEP);
      this.advance(dt);
      left -= dt;
    }
    return this.pose;
  }

  private advance(dt: number): void {
    this.time += dt;
    const { time, pose } = this;
    const glare = smoothstep(0, 0.35, this.glareUntil - time);

    if (!this.following && time > this.wanderAt) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const front = Math.random() < 0.4;
      this.wanderX = front ? 0 : side * mix(0.9, 2.6, Math.random());
      this.wanderY = front ? 0.05 : mix(-1.1, 0.7, Math.random());
      this.wanderAt = time + mix(1.4, 3.4, Math.random());
    }
    const x = mix(this.following ? this.lookX : this.wanderX, 0, glare);
    const y = mix(this.following ? this.lookY : this.wanderY, 0, glare);

    const idle = this.calm ? 0 : 1;
    const swayX = Math.sin(time * 0.62) * 0.02 * idle;
    const swayY = Math.sin(time * 0.83 + 1) * 0.014 * idle;
    let yawTo = 0.62 * Math.tanh(x / 2.5) + swayX;
    const pitchTo = 0.34 * Math.tanh(y / 2.3) + swayY + glare * 0.03;
    if (this.shakeFrom >= 0) {
      const t = time - this.shakeFrom;
      if (t > 1) this.shakeFrom = -1;
      else yawTo += Math.sin(t * Math.PI * 2 * 2) * 0.42 * (1 - t);
    }
    const yaw = this.yaw.step(yawTo, dt);
    const pitch = this.pitch.step(pitchTo, dt);
    const roll = this.roll.step(yaw * (0.1 + pitch * 0.4) + Math.sin(time * 0.47) * 0.012 * idle, dt);
    const lean = this.lean.step(yaw * 0.15, dt);
    const bow = this.bow.step(-pitch * 0.18 + Math.abs(yaw) * 0.05, dt);

    // the eyes get there first, then the head takes over
    const toX = clamp(Math.atan2(x, 2.7) - yaw * 0.92, -0.5, 0.5);
    let toY = clamp(Math.atan2(y, 2.9) - pitch * 0.92, -0.36, 0.34);
    let toGazeX = toX;
    if (this.rollEyesFrom >= 0) {
      const t = (time - this.rollEyesFrom) / 1.15;
      if (t > 1) this.rollEyesFrom = -1;
      else if (t > 0.35) {
        const k = Math.sin(((t - 0.35) / 0.65) * Math.PI);
        toY = mix(toY, 0.42, k);
        toGazeX = mix(toX, Math.sin((t - 0.35) * 5) * 0.4, k);
      }
    }
    const quick = 1 - Math.exp(-dt * 20);
    this.gazeX += (toGazeX - this.gazeX) * quick;
    this.gazeY += (toY - this.gazeY) * quick;

    this.widen *= Math.exp(-dt * 2.4);
    if (time > this.blinkAt) {
      this.blink(false);
      this.blinkAt = time + (Math.random() < 0.16 ? 0.35 : mix(2.4, 6, Math.random()));
    }
    let shut = 0;
    if (this.blinkStart >= 0) {
      const t = time - this.blinkStart;
      const [close, hold, open] = this.blinkLong ? [0.22, 0.42, 0.5] : [0.075, 0.03, 0.17];
      if (t < close) shut = smoothstep(0, close, t);
      else if (t < close + hold) shut = 1;
      else if (t < close + hold + open) shut = 1 - smoothstep(0, open, t - close - hold);
      else this.blinkStart = -1;
    }
    const base = 0.64 + this.gazeY * 0.32 + this.widen - glare * 0.05;
    this.lids += (base - this.lids) * (1 - Math.exp(-dt * 11));
    const nearLeft = Math.max(0, yaw) * 0.42;
    const nearRight = Math.max(0, -yaw) * 0.42;

    const pullX = this.dragX.step(clamp(-(this.yaw.speed * 0.1 + this.lean.speed * 0.16), -1.1, 1.1), dt);
    const pullY = this.dragY.step(clamp(-this.pitch.speed * 0.12, -0.7, 0.7), dt);

    pose.yaw = yaw;
    pose.pitch = pitch;
    pose.roll = roll;
    pose.lean = lean;
    pose.bow = bow;
    pose.gazeX = this.gazeX;
    pose.gazeY = this.gazeY;
    pose.leftLid = clamp(this.lids + nearLeft, 0.3, 1) * (1 - shut);
    pose.rightLid = clamp(this.lids + nearRight, 0.3, 1) * (1 - shut);
    pose.squint = 0.3 + glare * 0.22 + shut * 0.35;
    pose.pupil = 0.435 - glare * 0.03 + this.widen * 0.06;
    pose.dragX = pullX;
    pose.dragY = pullY;
    pose.breath = Math.sin(time * 1.35) * 0.006 * idle;
  }
}
