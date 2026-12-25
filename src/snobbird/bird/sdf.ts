/** Signed distance helpers used to sculpt the bird. Negative means inside. */

export type Field = (x: number, y: number, z: number) => number;

export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export const smoothstep = (lo: number, hi: number, v: number): number => {
  const t = clamp((v - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

export const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

export const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

export const sphere = (x: number, y: number, z: number, r: number): number =>
  Math.sqrt(x * x + y * y + z * z) - r;

export const ellipsoid = (
  x: number, y: number, z: number,
  rx: number, ry: number, rz: number,
): number => {
  const ax = x / rx;
  const ay = y / ry;
  const az = z / rz;
  const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
  const bx = ax / rx;
  const by = ay / ry;
  const bz = az / rz;
  const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};

/** Box-like ellipsoid. Exponent 2 is a plain ellipsoid, higher is squarer. */
export const superellipsoid = (
  x: number, y: number, z: number,
  rx: number, ry: number, rz: number,
  n: number,
): number => {
  const ax = Math.abs(x) / rx;
  const ay = Math.abs(y) / ry;
  const az = Math.abs(z) / rz;
  const px = Math.pow(ax, n - 1);
  const py = Math.pow(ay, n - 1);
  const pz = Math.pow(az, n - 1);
  const s = px * ax + py * ay + pz * az;
  if (s < 1e-9) return -Math.min(rx, ry, rz);
  const r = Math.pow(s, 1 / n);
  const g = r / s;
  const gx = (g * px) / rx;
  const gy = (g * py) / ry;
  const gz = (g * pz) / rz;
  return (r - 1) / Math.max(Math.sqrt(gx * gx + gy * gy + gz * gz), 1e-6);
};

export const capsule = (
  x: number, y: number, z: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  ra: number, rb: number,
): number => {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const px = x - ax;
  const py = y - ay;
  const pz = z - az;
  const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  const qx = px - dx * t;
  const qy = py - dy * t;
  const qz = pz - dz * t;
  return Math.sqrt(qx * qx + qy * qy + qz * qz) - ra - (rb - ra) * t;
};

export const gradient = (
  f: Field, x: number, y: number, z: number, e: number, out: Float32Array | number[],
): void => {
  const gx = f(x + e, y, z) - f(x - e, y, z);
  const gy = f(x, y + e, z) - f(x, y - e, z);
  const gz = f(x, y, z + e) - f(x, y, z - e);
  const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
  out[0] = gx / l;
  out[1] = gy / l;
  out[2] = gz / l;
};
