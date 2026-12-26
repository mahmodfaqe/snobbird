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
/** Thrown up and away from the body, as far as the window allows. */
const thrown = (wide: number): ArmPose => arm(
  [mix(1.16, 1.6, wide), -1.1, 0.62], [mix(0.16, 0.5, wide), 1, 0.12], [0, 0.1, -1], { bend: OPEN, fan: 1, elbow: [mix(0.5, 1, wide), -1, -0.2] },
);
/** Out to the side with the palm to the viewer: there, look at it. */
const shown = (wide: number): ArmPose => arm(
  [mix(1.0, 1.6, wide), mix(-1.58, -1.72, wide), 0.85], [mix(0.42, 0.82, wide), mix(0.9, 0.62, wide), 0.25], [-0.1, -0.35, -0.9],
  { bend: OPEN, fan: 0.8 },
);
/** Lies across the belly and carries the other elbow. */
const ACROSS = arm([-0.02, -2.74, 0.84], [-0.95, 0.12, -0.25], [-0.2, 0.25, 0.95]);

/** The arm that leads, and what the other one does meanwhile. */
const one = (which: number, active: ArmPose, other: ArmPose): [ArmPose, ArmPose] => (which ? [other, active] : [active, other]);

/** 0 to 1 and back between four moments. */
export const swell = (t: number, a: number, b: number, c: number, d: number): number =>
  smoothstep(a, b, t) * (1 - smoothstep(c, d, t));

/**
 * Everything the wings can say. t is the time since the gesture began, in seconds, and which is the arm that leads.
 * wide is the room beside the bird: 0 where the window ends next to it, 1 where both wings can be spread. Without
 * room they go up instead of out.
 */
export const GESTURES = {
  folded: () => ({ arms: folded() }),
  /** Fingers drumming on the sleeve. */
  drum: (t: number) => {
    const arms = folded();
    arms[0].bend = arms[0].bend.map((b, i) => (i === 4 ? b : b + 0.26 * Math.max(0, Math.sin(t * 15 + i * 0.95)))) as Bend;
    return { arms, haste: 2.6 };
  },
  hips: (t: number) => ({ arms: [HIP, HIP], tip: Math.sin(t * 2.6) * 0.065, turn: Math.sin(t * 1.3) * 0.09 }),
  /** Talk to the hand, which comes from the chest straight at the viewer. */
  stop: (t: number, which: number, wide: number) => {
    const push = smoothstep(0.08, 0.32, t) - smoothstep(0.32, 0.6, t) * 0.18;
    return {
      arms: one(which, arm(
        [mix(0.6, mix(1.02, 1.34, wide), push), mix(-2.15, -1.46, push), 0.62 + 0.8 * push], [mix(0.04, 0.16, wide), 1, 0.1], [0, 0.12, -1], { bend: OPEN, fan: 0.95 },
      ), HIP),
      haste: 1.8, turn: (which ? -1 : 1) * 0.16,
    };
  },
  /** No, no, no: the whole forearm says it. */
  wag: (t: number, which: number, wide: number) => {
    const swing = Math.sin(t * 9.5);
    return {
      arms: one(which, arm(
        [mix(1.02, 1.26, wide) + swing * mix(0.17, 0.34, wide), -1.56 - Math.abs(swing) * 0.07, 1.02], [swing * 0.66, 1, 0.1], [0, 0.1, -1],
        { bend: [0, 0.8, 0.85, 0.9, 0.75], fan: 0.1 },
      ), HIP),
      haste: 2.7,
    };
  },
  /** Both hands fly up and land on the cheeks. */
  cheeks: (t: number, _which: number, wide: number) => {
    if (t < 0.24) return { arms: [thrown(wide), thrown(wide)], haste: 3, shrug: 0.14 };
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
  /** The back of the hand on the forehead. The other arm is flung aside and drops when nobody comes to catch the bird. */
  brow: (t: number, which: number, wide: number) => ({
    arms: one(which, arm([0.8, 0.0, 0.92], [-0.78, 0.6, -0.04], [0, 0, -1], { bend: EASY, fan: 0.5, onHead: 1, elbow: [1, 0.2, 0.2] }),
      t < 1.05 ? arm([mix(1.04, 1.62, wide), mix(-1.72, -1.85, wide), 0.5], [mix(0.45, 0.88, wide), 0.7, 0.1], [0, 0.3, -1], { bend: EASY, fan: 0.8 }) : LOOSE),
    haste: 1.6,
  }),
  /** Both palms up and out: is that my problem? */
  whatever: (t: number, _which: number, wide: number) => {
    const lift = Math.sin(smoothstep(0, 1.4, t) * Math.PI * 2) * 0.11;
    const palm = arm(
      [mix(0.98, 1.54, wide), mix(-1.98, -2.02, wide) + lift, 0.82], [mix(0.5, 0.88, wide), mix(0.8, 0.52, wide), 0.36], [0.1, -1, -0.15],
      { bend: [0.1, 0.07, 0.1, 0.16, 0.05], fan: 0.9, elbow: [0.6, -1, -0.3] },
    );
    return { arms: [palm, palm], haste: 2, shrug: 0.2 };
  },
  /** Something beneath its notice is swept aside, all the way from the other shoulder. */
  flick: (t: number, which: number, wide: number) => {
    const k = smoothstep(0.12, 0.36, t);
    return {
      arms: one(which, arm(
        [mix(0.26, mix(1.02, 1.62, wide), k), mix(-2.2, mix(-1.66, -1.8, wide), k) + 0.18 * Math.sin(k * Math.PI), mix(1.2, 0.95, k)],
        [mix(-0.7, mix(0.46, 0.88, wide), k), mix(0.72, mix(0.88, 0.5, wide), k), 0.36],
        [mix(0.15, 0.1, k), mix(0.2, 0.85, k), mix(0.95, -0.3, k)],
        { bend: k > 0.5 ? OPEN : [0.4, 0.42, 0.44, 0.46, 0.3], fan: mix(0.1, 0.9, k) },
      ), folded()[which ? 0 : 1]),
      haste: 3,
    };
  },
  /** Slow, and not meant kindly. */
  clap: (t: number, _which: number, wide: number) => {
    const gap = 0.5 - 0.5 * Math.cos(Math.max(0, t - 0.45) * Math.PI * 2 * 1.05);
    const open = t < 0.45 ? 1 : 1 - gap ** 3;
    const hand = arm(
      [0.1 + mix(0.7, 1.02, wide) * open, -2.35 + 0.22 * open, 1.12 - 0.16 * open], [-0.12 + 0.34 * open, 0.8, 0.6 - 0.2 * open], [1, 0.12, 0.1 * open],
      { bend: OPEN, fan: 0.2 + 0.4 * open },
    );
    return { arms: [hand, { ...hand, wrist: [hand.wrist[0], hand.wrist[1] - 0.05, hand.wrist[2]] }], haste: 3.4 };
  },
  /** A hand over the bill until it is too late, then both beat the belly, and a tear to wipe off. */
  laugh: (t: number, which: number, wide: number) => {
    const shake = heave(t);
    const off = shake * mix(0.4, 0.62, wide);
    const belly = arm([0.2 + off * 0.7, -2.72 + shake * 0.16, 1.0 + shake * 0.12], [-0.92 + off, 0.2 + off * 0.6, -0.2], [-0.1, 0.2, 0.95], { fan: 0.5 });
    const lead = t < BURST
      ? arm([0.34, -1.3, 1.25], [-0.5, 0.86, 0.02], [0.1, 0, 1], { fan: 0.15, onHead: 1 })
      : t < SPENT
        ? arm([0.24 + off, -2.38 + shake * 0.24, 1.1 + shake * 0.12], [-0.85 + off * 1.2, 0.42 + off * 0.5, -0.2], [0, 0.2, 0.95], { fan: 0.6 })
        : arm([0.86 + Math.sin(t * 9) * 0.07, -0.72, 0.92], [-0.3, 0.95, 0.02], [0.6, 0, 0.8], { bend: [0.05, 0.6, 0.66, 0.7, 0.4], fan: 0.1, onHead: 1 });
    return { arms: one(which, lead, belly), haste: 2.8, shrug: t < BURST ? 0.1 + Math.sin(t * 42) * 0.02 : shake * 0.18 };
  },
  /** One wing up and the other down, and the other way round every two beats; then it beats both, as if it could fly. */
  dance: (t: number, _which: number, wide: number) => {
    const beat = t * TEMPO;
    const wave = Math.sin(beat * Math.PI * 2) * 0.13;
    const room = mix(0.3, 1, wide);
    const sway = {
      haste: 2.6, tip: Math.sin(beat * Math.PI) * 0.11 * room, turn: Math.sin((beat * Math.PI) / 2) * 0.17 * room, shrug: Math.abs(wave) * 0.6,
    };
    const more = { bend: OPEN, fan: 0.95, elbow: [mix(0.4, 1, wide), -1, -0.2] as Triple };
    if (Math.floor(beat / 8) % 2) {
      const up = 0.5 - 0.5 * Math.cos(beat * Math.PI);
      const wing = arm(
        [mix(0.87, 1.6, wide) + 0.12 * wide * Math.sin(up * Math.PI), mix(-2.4, -0.9, up), 0.6], [mix(mix(0.28, 0.8, wide), mix(0.1, 0.42, wide), up), mix(-0.25, 1, up), 0.15],
        [0, 0.1, -1], more,
      );
      return { arms: [wing, wing], ...sway };
    }
    const high = arm([mix(1.04, 1.56, wide), -0.94 + wave, 0.66], [mix(0.1, 0.4, wide) + wave * 1.6 * room, 1, 0.12], [0, 0.1, -1], more);
    const low = arm([mix(0.8, 1.56, wide), -2.5 - wave, 0.6], [mix(0.2, 0.8, wide), -0.55, 0.2], [0, 0.1, -1], { ...more, elbow: [0.8, 0.1, -0.7] });
    return { arms: one(Math.floor(beat / 2) % 2, high, low), ...sway };
  },
  /** The first in the row whirls its wing in wide circles, the other arm swings along, and the shoulders go up and down with every beat. */
  halparke: (t: number, which: number, wide: number) => {
    const beat = t * TEMPO;
    const round = beat * Math.PI * 2;
    const far = mix(0.17, 0.33, wide);
    const high = arm(
      [mix(1.12, 1.44, wide) + Math.cos(round) * far, -1.02 + Math.sin(round) * far, 0.7], [mix(0.1, 0.24, wide) + Math.cos(round) * 0.4, 1, 0.15], [0, 0.1, -1],
      { bend: [0.5, 0.45, 0.45, 0.5, 0.3], fan: 0.3, elbow: [mix(0.5, 1, wide), -1, -0.2] },
    );
    const step = Math.sin(round / 2);
    const low = arm(
      [mix(1.02, 1.28, wide) + step * 0.14, -2.62 + Math.abs(step) * 0.2, 0.6 + step * 0.22], [mix(0.42, 0.62, wide), -0.62, 0.45], [0.3, 0.5, 0.8],
      { elbow: [0.9, 0, -0.5], bend: [0.35, 0.35, 0.35, 0.35, 0.2] },
    );
    return { arms: one(which, high, low), haste: 3.2, tip: Math.sin(round / 4) * 0.08, shrug: 0.02 + Math.abs(step) * 0.2 };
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
  /** The back of the hand held out to everybody, with whatever shines on it. */
  flaunt: (t: number, which: number) => ({
    arms: one(which, arm(
      [0.3 + Math.sin(t * 2.2) * 0.04, -1.98 + Math.sin(t * 1.6) * 0.05, 1.25], [-0.3 + Math.sin(t * 2.2) * 0.22, 0.95, 0.08], [Math.sin(t * 2.6) * 0.3, 0.05, 1],
      { bend: [0.16, 0.05, 0.12, 0.2, 0.2], fan: 0.75, elbow: [0.9, -1, 0.1] },
    ), folded()[which ? 0 : 1]),
    haste: 1.7,
  }),
  startle: (_t: number, _which: number, wide: number) => ({ arms: [thrown(wide), thrown(wide)], haste: 3.2, shrug: 0.14 }),
  /** Pats its hair, as far as it can reach. */
  preen: (t: number, which: number) => ({
    arms: one(which, arm(
      [1.02, -0.4 + Math.sin(t * 5.2) * 0.06, 0.34], [-0.26, 0.96, -0.1], [0.82, 0.1, 0.5], { bend: [0.22, 0.2, 0.2, 0.22, 0.1], fan: 0.4, onHead: 1 },
    ), HIP),
    haste: 1.4,
  }),
  /** Spreads both wings, for no other reason than that they are beautiful. */
  spread: (t: number, _which: number, wide: number) => {
    const k = swell(t, 0.3, 1, 2.5, 3.3);
    const wing = arm(
      [mix(0.62, mix(1.12, 1.66, wide), k), mix(-2.12, mix(-1.12, -1.32, wide), k) + Math.sin(t * 3.4) * 0.13 * k, mix(0.98, 0.5, k)],
      [mix(-0.2, mix(0.2, 0.78, wide), k), mix(0.95, mix(1, 0.62, wide), k), 0.12], [mix(0.4, 0, k), 0.12, mix(0.9, -1, k)],
      { bend: k > 0.4 ? OPEN : [0.75, 0.75, 0.75, 0.75, 0.5], fan: k, elbow: [1, -0.8, -0.1] },
    );
    return { arms: [wing, wing], haste: 1.5, shrug: 0.12 * k };
  },
  /** Opens its arms, and then has both hands on the heart before anybody sees it. */
  touched: (t: number, _which: number, wide: number) => ({
    arms: t < 0.26 ? [shown(wide), shown(wide)] : [
      arm([0.2, -2.2, 1.02], [-0.72, 0.66, -0.2], [0.05, 0.12, 1], { bend: EASY, fan: 0.55 }),
      arm([0.16, -2.32, 0.86], [-0.8, 0.52, -0.2], [0.05, 0.12, 1], { bend: EASY, fan: 0.55 }),
    ],
    haste: 2.2, shrug: 0.05,
  }),
  /** Rubs off the crumbs. */
  dust: (t: number) => {
    const rub = Math.sin(t * 15) * 0.21;
    const hand = (up: number): ArmPose => arm([0.17, -2.28 + up, 1.1], [-0.2, 0.55, 0.8], [1, 0.1, 0.1], { bend: OPEN, fan: 0.15 });
    return { arms: [hand(rub), hand(-rub)], haste: 3.4 };
  },
  /** Goes down to fetch something from below the picture. */
  fetch: (_t: number, which: number) => ({
    arms: one(which, arm([0.5, -3.5, 1.1], [-0.3, -0.8, 0.5], [0.6, 0.2, 0.8]), HIP),
    haste: 1.9,
  }),
  /** One pose for every look on the runway. */
  strut: (t: number, _which: number, wide: number): Stance => {
    const look = Math.max(0, Math.floor((t - 0.35) / 1.78));
    const sway = { haste: 1.5 };
    const show = (which: number): ArmPose => (which === look % 2 ? shown(wide) : HIP);
    if (look === 2) return { arms: [HIP, arm([1.0, -0.42, 0.36], [-0.26, 0.96, -0.1], [0.82, 0.1, 0.5], { onHead: 1 })], ...sway };
    if (look === 4) return { arms: [shown(wide), shown(wide)], ...sway };
    return { arms: look % 2 ? [show(0), show(1)] : [HIP, HIP], ...sway };
  },
} satisfies Record<string, (t: number, which: number, wide: number) => Stance>;

export type Gesture = keyof typeof GESTURES;
