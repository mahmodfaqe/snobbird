import { restPose, type ArmPose, type Pose } from './bird/pose.ts';
import { clamp, mix, smoothstep } from './bird/sdf.ts';
import { VANITY } from './game/rules.ts';
import { DANCE, PACE, TEMPO } from './dance.ts';
import { GESTURES, swell, type Gesture, type Stance } from './gestures.ts';
import { BURST, heave, LAUGH, SOBER, SPENT } from './laugh.ts';
import { Limb } from './limb.ts';

export type Mood = 'hmph' | 'ugh' | 'nope' | 'pfft';
export type Act = 'roll' | 'gasp' | 'side' | 'faint' | 'stop' | 'clap' | 'laugh' | 'sneeze' | 'dance' | 'halparke' | 'strut' | 'vain' | 'freeze';

const ACT_LENGTH: Record<Act, number> = {
  roll: 2.3, gasp: 2.2, side: 2.8, faint: 4.2, stop: 3, clap: 4.1, laugh: LAUGH, sneeze: 3.4, dance: DANCE + 0.6, halparke: DANCE + 0.6, strut: 9.6, vain: VANITY, freeze: 1.7,
};
/** What the arms do in an act: the gesture, when it begins and ends, and which arm leads. */
/** seconds until the sneeze is out */
export const CHOO = 1.55;
const ACT_ARMS: Record<Act, [Gesture, number, number, number]> = {
  roll: ['whatever', 0.1, 1.6, 0], gasp: ['cheeks', 0, 1.9, 0], side: ['judge', 0, 2.5, 1], faint: ['brow', 0.1, 3.3, 0],
  stop: ['stop', 0, 2.7, 0], clap: ['clap', 0, 3.8, 0], laugh: ['laugh', 0, SOBER, 0], sneeze: ['clutch', CHOO + 0.15, 3, 0], dance: ['dance', 0, DANCE, 0], halparke: ['halparke', 0, DANCE, 1], freeze: ['temples', 0, 1.4, 0], strut: ['strut', 0, 9.2, 0], vain: ['preen', 0, VANITY - 0.4, 1],
};
/** The same for a mood, with the seconds it lasts. */
const MOOD_ARMS: Record<Mood, [Gesture, number]> = {
  hmph: ['flick', 0.75], ugh: ['whatever', 1.5], nope: ['wag', 1.4], pfft: ['flick', 0.8],
};
/** What it does with its hands while it waits. */
const IDLE: [Gesture, number][] = [['drum', 2.2], ['spread', 3.4], ['nails', 3.6], ['drum', 1.6], ['hips', 4.2], ['spread', 3.4], ['judge', 3.4]];

type Sign = (t: number, which: number, wide: number) => Stance;
const mirrored = ({ arms: [a, b], turn = 0, tip = 0, ...rest }: Stance): Stance => ({ ...rest, arms: [b, a], turn: -turn, tip: -tip });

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
/** seconds a mouthful needs down the neck */
const GULP = 0.85;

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
  private act: Act | null = null;
  private actFrom = 0;
  /** 0 to 1 while the bird stares something down. */
  private stare = 0;
  private stareTo = 0;
  private gape = 0;
  private gapeTo = 0;
  /** how far a laugh opens the bill, and the air held back before it */
  private laughing = 0;
  private bursting = 0;
  private amused = 0;
  /** 0 awake, 1 fast asleep */
  private drowse = 0;
  private asleep = false;
  private biteAt = -99;
  private chewing = 0;
  private readonly turn = new Spring(0.9, 0.8);
  private readonly tip = new Spring(1.1, 0.7);
  private readonly shrug = new Spring(1.9, 0.6);
  private readonly limbs = this.pose.arms.map((arm) => new Limb(arm));
  private gesture: { name: Gesture; from: number; until: number; which: number } | null = null;
  private idleAt = 9;
  private idle = 0;
  /** Off while the hands have something better to do than to fill the time. */
  waiting = true;
  /** With a necklace on, a shock is answered by a hand on the pearls. */
  jewelled = false;
  /** Room beside the bird from 0 to 1, see GESTURES. */
  wide = 1;
  /** Plays the scenes the other way round, for pages whose words stand on the left: the hand that leads is on the side without words. */
  mirror = false;
  /** The arm that has something standing beside it. It stays where it is unless it is told to reach there. */
  beside: number | null = null;
  private readonly calm: boolean;

  constructor(calm: boolean) {
    this.calm = calm;
  }

  /** Lets the wings speak for a while. which is the arm that leads: 0 on the viewer's left, 1 on the right. */
  sign(name: Gesture, seconds: number, which = 0): void {
    this.gesture = { name, from: this.time, until: this.time + seconds, which };
    this.idleAt = this.time + seconds + mix(6, 12, Math.random());
  }

  /** Closes a hand around a thing, which it follows until it is let go with null. */
  hold(which: number, pose: ArmPose | null): void {
    this.limbs[which].take(pose);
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
    const [name, seconds] = MOOD_ARMS[mood];
    this.sign(name, seconds, side < 0 ? 0 : 1);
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

  /** Plays a scene. Returns how long it takes, in seconds. */
  perform(act: Act): number {
    this.act = act;
    this.actFrom = this.time;
    this.gesture = null;
    this.idleAt = this.time + ACT_LENGTH[act] + 8;
    this.glareUntil = 0;
    this.blinkAt = this.time + ACT_LENGTH[act] + 0.6;
    return ACT_LENGTH[act];
  }

  get acting(): boolean {
    return this.act !== null;
  }

  endAct(): void {
    this.act = null;
  }

  /** Nods off, or wakes up with a start. */
  sleep(on: boolean): void {
    if (this.asleep === on) return;
    this.asleep = on;
    if (on) {
      this.gesture = null;
      return;
    }
    this.sign('startle', 0.8);
    this.widen = 0.4;
    this.pitch.speed += this.calm ? 0.4 : 2.4;
  }

  setStare(on: boolean): void {
    this.stareTo = on ? 1 : 0;
  }

  /** Opens the bill, 0 to 1. It stays like that until it is told otherwise or bites. */
  open(wide: number): void {
    this.gapeTo = wide;
  }

  /** Snaps shut, chews for so many seconds and swallows. */
  bite(chew: number): void {
    this.gapeTo = 0;
    this.gape *= 0.35;
    this.biteAt = this.time;
    this.chewing = chew;
  }

  /** Seconds a mouthful takes from the bite until it is down. */
  static meal(chew: number): number {
    return chew + GULP;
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
    // it takes its time to fall asleep and none to wake up
    this.drowse = clamp(this.drowse + (this.asleep ? dt / 2.6 : -dt * 7), 0, 1);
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
    const way = this.mirror && this.act ? -1 : 1;
    const scene = this.direct(yawTo * way, pitchTo);
    scene.yaw *= way;
    scene.roll *= way;
    scene.lean *= way;
    scene.gazeX *= way;
    const yaw = this.yaw.step(scene.yaw, dt);
    const pitch = this.pitch.step(scene.pitch, dt);
    const roll = this.roll.step(yaw * (0.1 + pitch * 0.4) + scene.roll + Math.sin(time * 0.47) * 0.012 * idle, dt);
    const lean = this.lean.step(yaw * 0.15 + scene.lean, dt);
    const bow = this.bow.step(-pitch * 0.18 + Math.abs(yaw) * 0.05 + scene.bow, dt);
    this.stare += (this.stareTo - this.stare) * (1 - Math.exp(-dt * 9));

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
    toGazeX = mix(toGazeX, scene.gazeX, scene.eyes);
    toY = mix(toY, scene.gazeY, scene.eyes);
    const quick = 1 - Math.exp(-dt * 20);
    this.gazeX += (toGazeX - this.gazeX) * quick;
    this.gazeY += (toY - this.gazeY) * quick;

    this.widen *= Math.exp(-dt * 2.4);
    if (time > this.blinkAt && this.stare < 0.4) {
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
    shut = Math.max(shut, scene.shut);
    const base = 0.64 + this.gazeY * 0.32 + this.widen - glare * 0.05 - this.stare * 0.09 + scene.lids;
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
    pose.squint = 0.3 + glare * 0.22 + shut * 0.35 + this.stare * 0.34 + scene.squint;
    pose.pupil = 0.435 - glare * 0.03 + this.widen * 0.06 - this.stare * 0.05 + scene.pupil;
    pose.dragX = pullX;
    pose.dragY = pullY;
    pose.breath = Math.sin(time * 1.35) * 0.006 * idle;
    const walks = this.act === 'strut' && !this.calm && time - this.actFrom < ACT_LENGTH.strut - 0.9;
    pose.stride += ((walks ? 1 : 0) - pose.stride) * (1 - Math.exp(-dt * 5));
    if (pose.stride > 0.01) pose.step += dt * PACE * pose.stride;
    this.swallow(dt);
    this.gesticulate(dt, yaw, idle);
  }

  /** Trunk and arms: an act comes first, then a gesture, and otherwise the arms are folded. */
  private gesticulate(dt: number, yaw: number, idle: number): void {
    const { time, pose } = this;
    if (this.waiting && !this.asleep && !this.act && !this.gesture && !this.calm && time > this.idleAt) {
      const [name, seconds] = IDLE[this.idle++ % IDLE.length];
      this.sign(name, seconds, Math.random() < 0.5 ? 0 : 1);
    }
    if (this.gesture && time > this.gesture.until) this.gesture = null;
    const stance = this.stance();
    const haste = stance.haste ?? 1;
    // whoever holds something keeps still
    const loose = this.limbs.some((limb) => limb.busy) ? 0 : 1;
    pose.turn = this.turn.step((yaw * 0.22 + (stance.turn ?? 0)) * loose, dt);
    const hips = Math.cos(pose.step * Math.PI) * 0.075 * pose.stride;
    pose.tip = this.tip.step(((stance.tip ?? 0) + pose.lean * 0.12 - hips) * loose, dt);
    pose.shrug = this.shrug.step((stance.shrug ?? 0) + Math.sin(time * 1.35 - 0.4) * 0.011 * idle, dt);
    this.limbs.forEach((limb, i) => {
      limb.aim(stance.arms[i]);
      limb.step(dt, haste);
      limb.read(pose.arms[i]);
    });
  }

  private stance(): Stance {
    const stance = this.wish();
    const { beside } = this;
    if (beside === null || this.act) return stance;
    const [out, , ahead] = stance.arms[beside].wrist;
    if (out < 0.7 || ahead < 0.3) return stance;
    const arms: Stance['arms'] = [...stance.arms];
    arms[beside] = GESTURES.folded().arms[beside];
    return { ...stance, arms };
  }

  private wish(): Stance {
    const { time, gesture } = this;
    const wide = this.calm ? 0 : this.wide;
    if (this.act) {
      const t = time - this.actFrom;
      const [name, from, until, which] = ACT_ARMS[this.act];
      if (t >= from && t < until) {
        const shown = name === 'cheeks' && this.jewelled ? 'clutch' : name;
        const stance = (GESTURES[shown] as Sign)(t - from, which, wide);
        return this.mirror ? mirrored(stance) : stance;
      }
    } else if (gesture) return (GESTURES[gesture.name] as Sign)(time - gesture.from, gesture.which, wide);
    return GESTURES.folded();
  }

  /** Bill, cheeks and neck while something is eaten. */
  private swallow(dt: number): void {
    const { pose } = this;
    this.gape += (this.gapeTo - this.gape) * (1 - Math.exp(-dt * (this.gapeTo > this.gape ? 15 : 24)));
    const t = this.time - this.biteAt;
    const full = this.chewing > 0 ? smoothstep(0, 0.1, t) * (1 - smoothstep(this.chewing - 0.1, this.chewing + 0.12, t)) : 0;
    const beat = t * 17;
    pose.gape = Math.max(this.gape, this.laughing) + full * 0.13 * (0.5 + 0.5 * Math.sin(beat));
    pose.smile = this.amused;
    pose.chew = full * Math.sin(beat * 0.5);
    pose.stuffed = Math.max(full * (0.7 + 0.3 * Math.sin(beat)), this.bursting);
    const down = clamp((t - this.chewing) / GULP, 0, 1);
    pose.gulp = mix(-0.72, -1.6, down);
    pose.lump = Math.max(0, Math.sin(down * Math.PI)) ** 0.6;
  }

  /** What the running act changes; without one, the head goes where it was going. */
  private direct(yaw: number, pitch: number): Scene {
    const s: Scene = {
      yaw, pitch, roll: 0, lean: 0, bow: 0, eyes: 0, gazeX: 0, gazeY: 0, lids: 0, shut: 0, squint: 0, pupil: 0,
    };
    this.laughing = this.bursting = this.amused = 0;
    if (!this.act) {
      const k = smoothstep(0, 1, this.drowse);
      if (k === 0) return s;
      // the head sinks to one side, and the bill opens a little with every breath out
      const breath = Math.sin(this.time * 1.5);
      s.yaw = mix(yaw, 0.12, k);
      s.pitch = mix(pitch, -0.24 + breath * 0.035, k);
      s.roll = 0.24 * k;
      s.lean = 0.1 * k;
      s.bow = 0.12 * k;
      s.eyes = k;
      s.gazeY = -0.2;
      s.shut = smoothstep(0.25, 0.9, this.drowse);
      this.laughing = Math.max(0, -breath) * 0.13 * k;
      return s;
    }
    const t = this.time - this.actFrom;
    const force = this.calm ? 0.4 : 1;
    if (t > ACT_LENGTH[this.act]) {
      this.act = null;
      return s;
    }
    if (this.act === 'roll') {
      const k = swell(t, 0, 0.25, 1.8, 2.3);
      const a = smoothstep(0.2, 1.75, t) * Math.PI * 1.5;
      s.yaw = mix(yaw, 0.1, k);
      s.pitch = mix(pitch, 0.16, k);
      s.roll = -0.09 * k * force;
      s.eyes = k;
      s.gazeX = -Math.cos(a) * 0.44;
      s.gazeY = Math.sin(a) * 0.4 + 0.06;
      s.lids = 0.26 * k;
    } else if (this.act === 'gasp') {
      const k = swell(t, 0.05, 0.22, 1.5, 2.2);
      s.yaw = mix(yaw, -0.06, k);
      s.pitch = mix(pitch, 0.24, k);
      s.lean = -0.12 * k * force;
      s.bow = -0.16 * k * force;
      s.eyes = k;
      s.gazeX = Math.sin(t * 34) * 0.012 * k;
      s.lids = 0.5 * k;
      s.pupil = -0.17 * k;
      s.squint = -0.3 * k;
    } else if (this.act === 'side') {
      const k = swell(t, 0, 0.4, 2.2, 2.8);
      s.yaw = mix(yaw, -0.46, k);
      s.pitch = mix(pitch, 0.02, k);
      s.eyes = k;
      s.gazeX = 0.5;
      s.gazeY = -0.02;
      s.lids = -0.06 * k;
      s.squint = 0.3 * k;
    } else if (this.act === 'faint') {
      const sway = smoothstep(0, 0.8, t) * (1 - smoothstep(0.8, 1.0, t));
      const down = swell(t, 0.8, 1.25, 3.1, 3.4);
      s.yaw = mix(yaw, -0.1, down);
      s.pitch = mix(pitch, -0.12, down);
      s.roll = (Math.sin(t * 9) * 0.12 * sway - 0.62 * down) * force;
      // beside a narrow window it falls less far, or its head would leave the picture
      s.lean = (Math.sin(t * 9 + 0.6) * 0.09 * sway - mix(0.28, 0.5, this.wide) * down) * force;
      s.bow = 0.16 * down * force;
      s.eyes = Math.max(sway, down);
      s.gazeY = 0.34;
      s.shut = swell(t, 0.75, 1.1, 3.2, 3.5);
      s.lids = 0.28 * swell(t, 3.35, 3.5, 3.8, 4.2);
    } else if (this.act === 'stop') {
      // looks the other way with its eyes shut while the hand does the talking
      const k = swell(t, 0.05, 0.45, 2.4, 3);
      s.yaw = mix(yaw, 0.52, k);
      s.pitch = mix(pitch, 0.17, k);
      s.roll = 0.07 * k * force;
      s.eyes = k;
      s.gazeX = 0.2;
      s.shut = swell(t, 0.35, 0.6, 2.1, 2.4);
    } else if (this.act === 'freeze') {
      const k = swell(t, 0, 0.12, 1.3, 1.7);
      s.yaw = mix(yaw, Math.sin(t * 47) * 0.03, k);
      s.pitch = mix(pitch, -0.06, k);
      s.roll = Math.sin(t * 39) * 0.02 * k * force;
      s.shut = swell(t, 0.08, 0.16, 1.15, 1.4);
      s.squint = 0.6 * k;
      s.lids = 0.3 * swell(t, 1.2, 1.35, 1.5, 1.7);
    } else if (this.act === 'clap') {
      const k = swell(t, 0, 0.4, 3.5, 4.1);
      s.yaw = mix(yaw, 0, k);
      s.pitch = mix(pitch, 0.1, k);
      s.roll = -0.1 * k * force;
      s.bow = Math.sin(Math.max(0, t - 0.45) * Math.PI * 2 * 1.05 - 0.7) * 0.022 * k * force;
      s.eyes = k;
      s.gazeY = -0.05;
      s.lids = -0.17 * k;
      s.squint = 0.2 * k;
    } else if (this.act === 'laugh') {
      const holding = swell(t, 0.05, 0.3, BURST - 0.06, BURST);
      const all = swell(t, 0.05, 0.3, LAUGH - 0.3, LAUGH);
      const loose = swell(t, BURST - 0.04, BURST + 0.12, SPENT, SOBER);
      const proud = swell(t, SOBER - 0.2, SOBER + 0.05, LAUGH - 0.3, LAUGH);
      const ha = heave(t);
      this.laughing = ha * 0.85;
      this.bursting = Math.max(holding * 0.8, loose * 0.3);
      this.amused = Math.max(holding * 0.45, swell(t, BURST - 0.04, BURST + 0.1, SOBER - 0.35, SOBER - 0.05));
      s.yaw = mix(yaw, Math.sin(t * 2.3) * 0.12, all);
      s.pitch = mix(pitch, 0.2 * loose + 0.12 * proud - 0.1 * holding, all) + ha * 0.16 * force;
      s.roll = (Math.sin(t * 2.9) * 0.13 * loose + Math.sin(t * 42) * 0.018 * holding) * force;
      s.bow = -ha * 0.07 * force;
      s.eyes = all;
      s.lids = 0.3 * holding - 0.12 * proud;
      s.squint = 0.55 * loose + 0.3 * proud;
      s.shut = 0.94 * swell(t, BURST, BURST + 0.1, SPENT + 0.5, SOBER);
    } else if (this.act === 'sneeze') {
      const k = swell(t, 0, 0.3, 2.8, 3.4);
      // two breaths in, each deeper than the last
      const breath = 0.55 * swell(t, 0.15, 0.5, 0.62, 0.78) + swell(t, 0.8, 1.35, CHOO - 0.06, CHOO);
      const out = swell(t, CHOO - 0.03, CHOO + 0.03, CHOO + 0.2, CHOO + 0.5);
      this.laughing = Math.max(breath * 0.45, out * 0.9 * (1 - smoothstep(CHOO + 0.1, CHOO + 0.3, t)));
      s.yaw = mix(yaw, 0, k);
      s.pitch = mix(pitch, 0.04, k) + (breath * 0.3 - out * 0.62) * force;
      s.bow = (out * 0.3 - breath * 0.1) * force;
      s.eyes = k;
      s.gazeX = 0;
      s.gazeY = breath * 0.2;
      s.shut = Math.max(breath * 0.62, swell(t, CHOO - 0.08, CHOO, CHOO + 0.45, CHOO + 0.75));
      s.squint = 0.4 * Math.max(breath, out);
      s.lids = 0.2 * swell(t, CHOO + 0.7, CHOO + 0.9, 2.6, 3.2);
    } else if (this.act === 'dance') {
      const k = swell(t, 0, 0.35, DANCE - 0.2, DANCE + 0.5);
      const beat = t * TEMPO * Math.PI;
      s.yaw = mix(yaw, Math.sin(beat / 4) * 0.3, k);
      s.pitch = mix(pitch, 0.12, k) + Math.abs(Math.sin(beat)) * 0.09 * k * force;
      s.roll = Math.sin(beat) * 0.2 * k * force;
      s.lean = -Math.sin(beat) * 0.17 * k * force;
      s.eyes = k;
      s.gazeX = Math.sin(beat / 4) * 0.2;
      s.gazeY = 0.02;
      s.lids = -0.16 * k;
      s.squint = 0.25 * k;
      this.amused = 0.55 * k;
    } else if (this.act === 'halparke') {
      const k = swell(t, 0, 0.35, DANCE - 0.2, DANCE + 0.5);
      const beat = t * TEMPO * Math.PI;
      s.yaw = mix(yaw, -0.22 + Math.sin(beat / 4) * 0.16, k);
      s.pitch = mix(pitch, 0.15, k) + Math.abs(Math.sin(beat)) * 0.13 * k * force;
      s.roll = Math.sin(beat / 2) * 0.12 * k * force;
      s.lean = -Math.sin(beat / 2) * 0.12 * k * force;
      s.eyes = k;
      s.gazeX = -0.12;
      s.gazeY = 0.05;
      s.lids = 0.04 * k;
      s.squint = 0.3 * k;
      this.amused = 0.75 * k;
    } else if (this.act === 'vain') {
      // goes on looking where it was looking, only rather pleased with itself
      const k = swell(t, 0, 0.5, VANITY - 0.8, VANITY);
      s.pitch = pitch + 0.13 * k;
      s.roll = Math.sin(t * 1.5) * 0.12 * k * force;
      s.lids = -0.13 * k;
      s.squint = 0.25 * k;
    } else {
      const k = swell(t, 0, 0.7, 8.9, 9.6);
      const look = Math.sin((t / 9.6) * Math.PI * 5);
      s.yaw = mix(yaw, look * 0.52, k);
      s.pitch = mix(pitch, 0.17, k);
      s.lean = Math.cos(this.pose.step * Math.PI) * 0.055 * k * force;
      s.eyes = k;
      s.gazeX = -look * 0.3;
      s.gazeY = -0.1;
      s.lids = -0.1 * k;
    }
    return s;
  }
}

interface Scene {
  yaw: number;
  pitch: number;
  roll: number;
  lean: number;
  bow: number;
  /** how far the act takes over the eyes, then where they point */
  eyes: number;
  gazeX: number;
  gazeY: number;
  lids: number;
  shut: number;
  squint: number;
  pupil: number;
}
