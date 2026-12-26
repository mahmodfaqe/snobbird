export type Triple = [number, number, number];

/** x, y, z, w */
export type Turn = [number, number, number, number];

/** One arm. x runs from the middle of the body outwards, so the same numbers fit both sides. */
export interface ArmPose {
  /** Where the wrist is, in head units. */
  wrist: Triple;
  /** How the hand is turned. Without a turn the fingers point up and the back of the hand looks at the viewer. */
  turn: Turn;
  /** The side to which the elbow gives way. */
  elbow: Triple;
  /** How far each finger is bent, the thumb last. 0 is straight, 1 a fist. */
  bend: [number, number, number, number, number];
  /** How far the fingers are spread, 0 to 1. */
  fan: number;
  /** 0 when the hand belongs to the body, 1 when it moves along with the head. */
  onHead: number;
}

/** The turn of a hand whose fingers point along one way and whose back looks another. */
export function facing(along: Triple, back: Triple): Turn {
  const l = Math.hypot(...along);
  const y = along.map((v) => v / l);
  const d = back[0] * y[0] + back[1] * y[1] + back[2] * y[2];
  const flat = back.map((v, i) => v - y[i] * d);
  const m = Math.hypot(...flat);
  const z = flat.map((v) => v / m);
  const x = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
  const w = Math.sqrt(Math.max(0, 1 + x[0] + y[1] + z[2])) / 2;
  if (w > 0.05) return [(y[2] - z[1]) / (4 * w), (z[0] - x[2]) / (4 * w), (x[1] - y[0]) / (4 * w), w];
  const part = (a: number, b: number, c: number): number => Math.sqrt(Math.max(0, 1 + a - b - c)) / 2;
  const [a, b, c] = [part(x[0], y[1], z[2]), part(y[1], x[0], z[2]), part(z[2], x[0], y[1])];
  if (a >= b && a >= c) return [a, (x[1] + y[0]) / (4 * a), (z[0] + x[2]) / (4 * a), (y[2] - z[1]) / (4 * a)];
  if (b >= c) return [(x[1] + y[0]) / (4 * b), b, (y[2] + z[1]) / (4 * b), (z[0] - x[2]) / (4 * b)];
  return [(z[0] + x[2]) / (4 * c), (y[2] + z[1]) / (4 * c), c, (x[1] - y[0]) / (4 * c)];
}

/** Arms folded, which is how a snob waits. The left one lies on top. */
export const folded = (): [ArmPose, ArmPose] => [
  {
    wrist: [-0.12, -2.38, 1.0], turn: facing([-0.9, 0.2, -0.42], [-0.35, 0.2, 0.9]), elbow: [1, -0.8, 0.1],
    bend: [0.14, 0.12, 0.13, 0.16, 0.12], fan: 0.45, onHead: 0,
  },
  {
    wrist: [-0.12, -2.42, 0.74], turn: facing([-0.82, 0.42, -0.36], [-0.3, 0.2, 0.93]), elbow: [1, -0.8, 0.1],
    bend: [0.14, 0.12, 0.13, 0.16, 0.12], fan: 0.45, onHead: 0,
  },
];

export interface Pose {
  /** Head on the neck, radians. */
  yaw: number;
  pitch: number;
  roll: number;
  /** Neck in the collar, radians. */
  lean: number;
  bow: number;
  /** Where the eyes point, radians away from straight ahead. */
  gazeX: number;
  gazeY: number;
  /** Eyelids, 0 shut to 1 wide, for the viewer's left and right eye. */
  leftLid: number;
  rightLid: number;
  squint: number;
  pupil: number;
  /** Pull on the tips of the down, sideways and upwards. */
  dragX: number;
  dragY: number;
  breath: number;
  /** How far the bill is open, 0 to 1, and how far the lower half is pushed aside while chewing. */
  gape: number;
  chew: number;
  /** Corners of the bill lifted, 0 to 1. */
  smile: number;
  /** Full cheeks, 0 to 1. */
  stuffed: number;
  /** Something on its way down the neck: its height in head units and its size, 0 to 1. */
  gulp: number;
  lump: number;
  /** Trunk: turned around the neck, tipped to the side, shoulders lifted. */
  turn: number;
  tip: number;
  shrug: number;
  /** Walking: steps so far, and from 0 to 1 how far they reach. */
  step: number;
  stride: number;
  /** The arm on the viewer's left and the one on the right. */
  arms: [ArmPose, ArmPose];
}

export const restPose = (): Pose => ({
  yaw: 0, pitch: 0, roll: 0, lean: 0, bow: 0, gazeX: 0, gazeY: 0,
  leftLid: 0.64, rightLid: 0.64, squint: 0.3, pupil: 0.435,
  dragX: 0, dragY: 0, breath: 0, gape: 0, chew: 0, smile: 0, stuffed: 0, gulp: -0.7, lump: 0,
  turn: 0, tip: 0, shrug: 0, step: 0, stride: 0, arms: folded(),
});
