import {
  capsule, clamp, ellipsoid, mix, smax, smin, smoothstep, sphere, superellipsoid, type Field,
} from './sdf.ts';

/**
 * Proportions of the bird. One unit is half the width of the head, the origin
 * sits between the eyes, +y is up and +z points at the viewer.
 */
export const EYE = { x: 0.565, y: 0.015, z: 0.36, ball: 0.318, lid: 0.35, splay: 0.3, roll: 0.2 };
export const NECK = { radius: 0.187, z: -0.06 };
/** Two bending zones: the skull on the neck, and the neck in the collar. */
export const JOINT_HEAD = { low: -1.0, high: -0.56 };
export const JOINT_NECK = { low: -1.8, high: -1.2 };

const lipY = (x: number): number => {
  const a = Math.abs(x);
  return -0.35 - 0.03 * Math.exp(-(x * x) / 0.016) - 0.135 * Math.pow(a / 0.7, 2.6);
};
const lipZ = (x: number): number =>
  0.38 + 0.46 * Math.sqrt(Math.max(0, 1 - (x / 0.76) ** 2));

const LIP_HALF = 0.65;

interface LipNode { x: number; y: number; z: number; upper: number; lower: number }

const LIP: LipNode[] = [];
const LIP_STEPS = 18;
for (let i = -1; i <= LIP_STEPS; i++) {
  const x = Math.sin((i / LIP_STEPS) * Math.PI * 0.47) * LIP_HALF;
  const t = Math.abs(x) / LIP_HALF;
  LIP.push({
    x,
    y: lipY(x),
    z: lipZ(x),
    upper: mix(0.094, 0.048, smoothstep(0.1, 1, t)),
    lower: mix(0.048, 0.034, smoothstep(0.3, 1, t)),
  });
}

/** Rounded rim of the bill. Takes |x|, and only looks at the nearest links. */
const lipChain = (ax: number, y: number, z: number, upper: boolean): number => {
  let near = 0;
  while (near < LIP.length - 2 && ax > LIP[near + 1].x) near++;
  const dy = upper ? 0.92 : -0.88;
  const dz = upper ? -0.035 : -0.05;
  let d = 1e3;
  for (let i = Math.max(0, near - 2); i <= Math.min(LIP.length - 2, near + 2); i++) {
    const a = LIP[i];
    const b = LIP[i + 1];
    const ra = upper ? a.upper : a.lower;
    const rb = upper ? b.upper : b.lower;
    const v = capsule(
      ax, y, z,
      a.x, a.y + ra * dy, a.z + dz,
      b.x, b.y + rb * dy, b.z + dz,
      ra, rb,
    );
    d = Math.min(d, v);
  }
  return d;
};

export const beakField: Field = (x, y, z) => {
  const ax = Math.abs(x);
  const bridge = ellipsoid(x, y + 0.16, z - 0.6, 0.225, 0.235, 0.3);
  const web = ellipsoid(x, y + 0.29 + 0.16 * ax * ax, z - 0.56, 0.5, 0.135, 0.27);
  let upper = smin(bridge, web, 0.13);
  upper = smin(upper, lipChain(ax, y, z, true), 0.1);
  const nostril = ellipsoid(ax - 0.178, y + 0.205, z - 0.855, 0.036, 0.052, 0.085);
  const flare = ellipsoid(ax - 0.178, y + 0.205, z - 0.79, 0.085, 0.1, 0.06);
  upper = smin(upper, flare, 0.06);
  upper = smax(upper, -nostril, 0.03);
  const lower = lipChain(ax, y, z, false);
  const end = LIP[LIP.length - 1];
  const corner = sphere(ax - end.x + 0.006, y - end.y - 0.004, z - end.z + 0.05, 0.06);
  return smin(smin(upper, lower, 0.022), corner, 0.035);
};

const OPENING = { x: 0.2, y: 0.3, z: 0.93, half: 1.13 };

/** Positive inside the cone around the eye where the lids show. */
const eyeOpening = (ax: number, y: number, z: number): number => {
  const dx = ax - EYE.x;
  const dy = y - EYE.y;
  const dz = z - EYE.z;
  const r = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
  const c = (dx * OPENING.x + dy * OPENING.y + dz * OPENING.z) / r;
  return (OPENING.half - Math.acos(clamp(c, -1, 1))) * r;
};

export const headField: Field = (x, y, z) => {
  const ax = Math.abs(x);
  let d = superellipsoid(x, y - 0.045, z + 0.02, 0.87, 0.635, 0.6, 2.75);
  d = smin(d, ellipsoid(x, y - 0.36, z + 0.02, 0.6, 0.35, 0.5), 0.2);
  d = smin(d, ellipsoid(ax - 0.54, y + 0.32, z - 0.14, 0.4, 0.33, 0.42), 0.18);
  d = smin(d, ellipsoid(x, y + 0.42, z - 0.1, 0.6, 0.27, 0.48), 0.16);
  const brow = capsule(ax, y, z, 0.16, 0.26, 0.5, 0.67, 0.41, 0.32, 0.1, 0.105);
  d = smin(d, brow, 0.22);
  d = smin(d, sphere(ax - EYE.x, y - EYE.y, z - EYE.z, EYE.lid + 0.012), 0.1);
  d = smax(d, eyeOpening(ax, y, z), 0.05);
  const neck = capsule(x, y, z, 0, -0.5, -0.03, 0, -1.9, NECK.z, 0.215, NECK.radius);
  d = smin(d, neck, 0.3);
  return d;
};

export const bodyField: Field = (x, y, z) => {
  const eye = sphere(Math.abs(x) - EYE.x, y - EYE.y, z - EYE.z, EYE.lid);
  return Math.min(headField(x, y, z), beakField(x, y, z), eye);
};

/** Distance to the closest bare part: the eye opening and the bill. */
export const bareDistance = (x: number, y: number, z: number): number => {
  const ax = Math.abs(x);
  const near = sphere(ax - EYE.x, y - EYE.y, z - EYE.z, 0.5);
  const lids = near > 0 ? near + 0.1 : -eyeOpening(ax, y, z);
  return Math.min(lids, beakField(x, y, z));
};

/** Length of the down, 0 to 1, before it is shortened around the bare parts. */
export const furLength = (x: number, y: number, z: number): number => {
  const jaw = smoothstep(-0.25, -0.62, y) * smoothstep(-1.0, -0.7, y);
  const neck = smoothstep(-0.8, -1.05, y);
  const crown = smoothstep(0.35, 0.66, y);
  const back = smoothstep(-0.1, -0.5, z);
  const chin = smoothstep(0.62, 0.3, Math.abs(x)) * smoothstep(0.05, 0.3, z)
    * smoothstep(-0.3, -0.42, y) * smoothstep(-0.86, -0.66, y);
  return clamp((0.72 + 0.28 * jaw - 0.1 * neck - 0.12 * crown + 0.1 * back) * (1 - 0.55 * chin), 0, 1);
};
