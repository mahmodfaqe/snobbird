import { facing, folded, type ArmPose, type Triple } from './bird/pose.ts';
import { mix, smoothstep } from './bird/sdf.ts';
import { TEMPO } from './dance.ts';
import { BURST, heave, SPENT } from './laugh.ts';

/** What both arms and the trunk do at one moment. */
export interface Stance {
  arms: [ArmPose, ArmPose];
  /** How hurried the arms are, 1 is leisurely. */
  haste?: number;
  shrug?: number;
  turn?: number;
  tip?: number;
}

type Bend = ArmPose['bend'];
const OPEN: Bend = [0.03, 0.02, 0.03, 0.05, 0.05];
const EASY: Bend = [0.14, 0.12, 0.13, 0.16, 0.12];

/** Coordinates are those of the pose: x outwards from the middle, y up, z to the viewer. */
export const arm = (wrist: Triple, along: Triple, back: Triple, more: Partial<ArmPose> = {}): ArmPose => ({
  wrist, turn: facing(along, back), elbow: [1, -0.8, 0.1], bend: EASY, fan: 0.4, onHead: 0, ...more,
});

const HIP = arm([0.84, -2.82, 0.36], [-0.42, -0.4, 0.8], [0.85, 0.15, 0.5], { elbow: [0.9, 0.15, -0.7], bend: [0.4, 0.4, 0.4, 0.4, 0.1] });
const LOOSE = arm([0.98, -3.2, 0.34], [0.05, -1, 0.15], [0.9, 0, 0.4], { elbow: [0.8, 0, -0.7], bend: [0.2, 0.2, 0.2, 0.2, 0.1] });
/** Lies across the belly and carries the other elbow. */
const ACROSS = arm([-0.02, -2.74, 0.84], [-0.95, 0.12, -0.25], [-0.2, 0.25, 0.95]);

/** The arm that leads, and what the other one does meanwhile. */
const one = (which: number, active: ArmPose, other: ArmPose): [ArmPose, ArmPose] => (which ? [other, active] : [active, other]);

/** 0 to 1 and back between four moments. */
export const swell = (t: number, a: number, b: number, c: number, d: number): number =>
  smoothstep(a, b, t) * (1 - smoothstep(c, d, t));

/** Everything the wings can say. t is the time since the gesture began, in seconds, and which is the arm that leads. */
export const GESTURES = {
  folded: () => ({ arms: folded() }),
  /** Fingers drumming on the sleeve. */
  drum: (t: number) => {
    const arms = folded();
    arms[0].bend = arms[0].bend.map((b, i) => (i === 4 ? b : b + 0.17 * Math.max(0, Math.sin(t * 15 + i * 0.95)))) as Bend;
    return { arms, haste: 2.6 };
  },
  hips: (t: number) => ({ arms: [HIP, HIP], tip: Math.sin(t * 2.6) * 0.03 }),
  /** Talk to the hand. */
  stop: (t: number, which: number) => {
    const push = smoothstep(0.1, 0.3, t) - smoothstep(0.3, 0.55, t) * 0.25;
    return {
      arms: one(which, arm([0.98, -1.75, 0.95 + 0.4 * push], [0.05, 1, 0.1], [0, 0.12, -1], { bend: OPEN, fan: 0.95 }), HIP),
      haste: 1.8, turn: (which ? -1 : 1) * 0.12,
    };
  },
  /** No, no, no. */
  wag: (t: number, which: number) => ({
    arms: one(which, arm(
      [0.95, -1.78, 1.05], [Math.sin(t * 11) * 0.42, 1, 0.1], [0, 0.1, -1], { bend: [0, 0.8, 0.85, 0.9, 0.75], fan: 0.1 },
    ), HIP),
    haste: 2.4,
  }),
  cheeks: (t: number) => {
    const side = arm([0.99, -1.02, 0.6], [-0.1, 1, 0.03], [0.93, 0, 0.42], { bend: [0.16, 0.14, 0.15, 0.18, 0.1], fan: 0.75, onHead: 0.9 });
    side.wrist = [side.wrist[0] + Math.sin(t * 31) * 0.006, side.wrist[1], side.wrist[2]];
    return { arms: [side, side], haste: 2.4, shrug: 0.1 };
  },
  /** Too cold, too fast. */
  temples: (t: number) => {
    const side = arm([0.99, -0.66 + Math.sin(t * 40) * 0.006, 0.62], [-0.32, 0.94, 0.06], [0.8, 0, 0.6], { bend: [0.2, 0.2, 0.2, 0.2, 0.1], fan: 0.5, onHead: 1 });
    return { arms: [side, side], haste: 2.4, shrug: 0.13 };
  },
  /** The hand flies to the necklace, or to where one would be. */
  clutch: (_t: number, which: number) => ({
    arms: one(which, arm([0.24, -2.3, 0.98], [-0.66, 0.74, -0.12], [0.05, 0.12, 1], { bend: [0.12, 0.1, 0.12, 0.16, 0.05], fan: 0.75 }),
      arm([0.99, -1.02, 0.6], [-0.1, 1, 0.03], [0.93, 0, 0.42], { bend: OPEN, fan: 0.75, onHead: 0.9 })),
    haste: 2.4, shrug: 0.08,
  }),
  /** The back of the hand on the forehead. */
  brow: (_t: number, which: number) => ({
    arms: one(which, arm([0.8, 0.0, 0.92], [-0.78, 0.6, -0.04], [0, 0, -1], { bend: EASY, fan: 0.5, onHead: 1, elbow: [1, 0.2, 0.2] }), LOOSE),
    haste: 1.5,
  }),
  whatever: () => {
    const palm = arm([1.1, -2.42, 0.78], [0.82, 0.36, 0.42], [0.1, -1, -0.15], { bend: [0.1, 0.07, 0.1, 0.16, 0.05], fan: 0.8, elbow: [0.6, -1, -0.3] });
    return { arms: [palm, palm], haste: 1.8, shrug: 0.17 };
  },
  /** Something beneath its notice is brushed aside. */
  flick: (t: number, which: number) => {
    const k = smoothstep(0.14, 0.32, t);
    return {
      arms: one(which, arm(
        [mix(0.72, 1.08, k), mix(-2.18, -1.95, k), 1.08],
        [mix(-0.35, 0.86, k), mix(0.7, 0.5, k), 0.4], [mix(0.2, 0.1, k), mix(0.2, 0.85, k), mix(0.95, -0.3, k)],
        { bend: k > 0.5 ? OPEN : [0.4, 0.42, 0.44, 0.46, 0.3], fan: mix(0.1, 0.8, k) },
      ), folded()[which ? 0 : 1]),
      haste: 3,
    };
  },
  /** Slow, and not meant kindly. */
  clap: (t: number) => {
    const gap = 0.5 - 0.5 * Math.cos(Math.max(0, t - 0.45) * Math.PI * 2 * 1.05);
    const open = t < 0.45 ? 1 : 1 - gap ** 3;
    const hand = arm([0.12 + 0.42 * open, -2.35, 1.12], [-0.12 - 0.1 * open, 0.8, 0.6], [1, 0.12, 0.1 * open], { bend: OPEN, fan: 0.2 });
    return { arms: [hand, { ...hand, wrist: [hand.wrist[0], hand.wrist[1] - 0.05, hand.wrist[2]] }], haste: 3 };
  },
  /** A hand over the bill until it is too late, then both on the belly, and a tear to wipe off. */
  laugh: (t: number, which: number) => {
    const shake = heave(t);
    const belly = arm([0.2, -2.72 + shake * 0.07, 1.0], [-0.92, 0.2, -0.2], [-0.1, 0.2, 0.95], { fan: 0.5 });
    const lead = t < BURST
      ? arm([0.34, -1.3, 1.25], [-0.5, 0.86, 0.02], [0.1, 0, 1], { fan: 0.15, onHead: 1 })
      : t < SPENT
        ? arm([0.24, -2.38 + shake * 0.07, 1.1], [-0.85, 0.42, -0.2], [0, 0.2, 0.95], { fan: 0.6 })
        : arm([0.86 + Math.sin(t * 9) * 0.04, -0.72, 0.92], [-0.3, 0.95, 0.02], [0.6, 0, 0.8], { bend: [0.05, 0.6, 0.66, 0.7, 0.4], fan: 0.1, onHead: 1 });
    return { arms: one(which, lead, belly), haste: 2.4, shrug: t < BURST ? 0.1 + Math.sin(t * 42) * 0.02 : shake * 0.16 };
  },
  /** One wing up and the other on the hip, and the other way round every two beats. */
  dance: (t: number) => {
    const beat = t * TEMPO;
    const up = Math.floor(beat / 2) % 2;
    const wave = Math.sin(beat * Math.PI * 2) * 0.09;
    const high = arm([1.14, -1.2 + wave, 0.7], [0.26 + wave * 2, 1, 0.12], [0, 0.1, -1], { bend: OPEN, fan: 0.9 });
    return {
      arms: Math.floor(beat / 8) % 2 ? [high, high] : one(up, high, HIP),
      haste: 2.4, tip: Math.sin(beat * Math.PI) * 0.09, turn: Math.sin((beat * Math.PI) / 2) * 0.14, shrug: Math.abs(wave) * 0.6,
    };
  },
  /** The first in the row waves its wing in circles, and the shoulders go up and down with every beat. */
  halparke: (t: number, which: number) => {
    const beat = t * TEMPO;
    const round = beat * Math.PI * 2;
    const high = arm(
      [1.12 + Math.cos(round) * 0.13, -1.12 + Math.sin(round) * 0.13, 0.7], [0.2 + Math.cos(round) * 0.34, 1, 0.15], [0, 0.1, -1],
      { bend: [0.5, 0.45, 0.45, 0.5, 0.3], fan: 0.3 },
    );
    const low = arm([1.12, -2.72, 0.6], [0.62, -0.62, 0.45], [0.3, 0.5, 0.8], { elbow: [0.9, 0, -0.5], bend: [0.35, 0.35, 0.35, 0.35, 0.2] });
    return { arms: one(which, high, low), haste: 3, tip: Math.sin(round / 4) * 0.07, shrug: 0.02 + Math.abs(Math.sin(round / 2)) * 0.2 };
  },
  /** Chin on the hand, a finger along the cheek. */
  judge: (_t: number, which: number) => ({
    arms: one(which, arm([0.5, -1.17, 0.94], [0.16, 0.98, 0.04], [0.55, -0.05, 0.84], { bend: [0.02, 0.6, 0.66, 0.72, 0.3], fan: 0.15, onHead: 0.9, elbow: [0.5, -1, 0.4] }), ACROSS),
    haste: 1.2,
  }),
  /** A long look at its own feathers. */
  nails: (t: number, which: number) => ({
    arms: one(which, arm([0.5, -1.98, 1.12], [-0.12 + Math.sin(t * 1.7) * 0.16, 0.95, 0.3], [0.1 + Math.sin(t * 1.7) * 0.3, 0.2, -1], { bend: [0.2, 0.17, 0.2, 0.24, 0.12], fan: 0.55, elbow: [0.6, -1, 0.2] }), ACROSS),
  }),
  startle: () => {
    const up = arm([1.12, -1.42, 0.66], [0.22, 1, 0.12], [0, 0.1, -1], { bend: OPEN, fan: 1 });
    return { arms: [up, up], haste: 3.2, shrug: 0.12 };
  },
  /** Pats its hair, as far as it can reach. */
  preen: (t: number, which: number) => ({
    arms: one(which, arm(
      [1.02, -0.4 + Math.sin(t * 5.2) * 0.06, 0.34], [-0.26, 0.96, -0.1], [0.82, 0.1, 0.5], { bend: [0.22, 0.2, 0.2, 0.22, 0.1], fan: 0.4, onHead: 1 },
    ), HIP),
    haste: 1.4,
  }),
  /** There, look at it. */
  present: (_t: number, which: number) => ({
    arms: one(which, arm([1.2, -1.9, 0.85], [0.75, 0.62, 0.3], [-0.1, -0.35, -0.9], { bend: OPEN, fan: 0.7 }), HIP),
    haste: 1.5,
  }),
  /** Both hands on the heart, before anybody sees it. */
  touched: () => ({
    arms: [
      arm([0.2, -2.2, 1.02], [-0.72, 0.66, -0.2], [0.05, 0.12, 1], { bend: EASY, fan: 0.55 }),
      arm([0.16, -2.32, 0.86], [-0.8, 0.52, -0.2], [0.05, 0.12, 1], { bend: EASY, fan: 0.55 }),
    ],
    haste: 1.8, shrug: 0.05,
  }),
  /** Rubs off the crumbs. */
  dust: (t: number) => {
    const rub = Math.sin(t * 17) * 0.13;
    const hand = (up: number): ArmPose => arm([0.17, -2.28 + up, 1.1], [-0.2, 0.55, 0.8], [1, 0.1, 0.1], { bend: OPEN, fan: 0.15 });
    return { arms: [hand(rub), hand(-rub)], haste: 3.2 };
  },
  /** Goes down to fetch something from below the picture. */
  fetch: (_t: number, which: number) => ({
    arms: one(which, arm([0.5, -3.5, 1.1], [-0.3, -0.8, 0.5], [0.6, 0.2, 0.8]), HIP),
    haste: 1.9,
  }),
  /** One pose for every look on the runway. */
  strut: (t: number): Stance => {
    const look = Math.max(0, Math.floor((t - 0.35) / 1.78));
    const sway = { haste: 1.5 };
    const show = (which: number): ArmPose => (which === look % 2 ? arm([1.22, -1.85, 0.8], [0.72, 0.66, 0.25], [-0.1, -0.35, -0.9], { bend: OPEN, fan: 0.7 }) : HIP);
    if (look === 2) return { arms: [HIP, arm([1.0, -0.42, 0.36], [-0.26, 0.96, -0.1], [0.82, 0.1, 0.5], { onHead: 1 })], ...sway };
    if (look === 4) return { arms: [show(0), { ...show(0) }], ...sway };
    return { arms: look % 2 ? [show(0), show(1)] : [HIP, HIP], ...sway };
  },
} satisfies Record<string, (t: number, which: number) => Stance>;

export type Gesture = keyof typeof GESTURES;
