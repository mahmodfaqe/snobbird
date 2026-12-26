import { Mesh } from 'three';
import type { Uniforms } from './body.ts';
import { cloth, knitted, PLAIN, STITCH } from './knit.ts';
import { smoothstep } from './sdf.ts';

const TILT = 0.34;
const RIBS = 46;

/** The rolled collar, inner wall included. */
export function createCollar(uniforms: Uniforms): Mesh {
  const start = -Math.PI * 0.62;
  const end = Math.PI * 0.98;
  const geometry = cloth({
    rows: 32,
    columns: 276,
    point: (row, column) => {
      const a = (column * 2 - 1) * Math.PI;
      const ribs = Math.cos(a * RIBS);
      const roll = start + row * (end - start);
      const lip = Math.max(0, Math.cos(roll - 0.15));
      const twist = Math.cos((a * RIBS) / 2 + roll * 0.9) * 0.012 * lip;
      const tube = 0.082 + ribs * 0.006 + twist;
      const out = 0.368 + Math.sin(roll) * tube;
      const up = Math.cos(roll) * tube * 1.25 - Math.max(0, roll - 1.2) * 0.05;
      const x = Math.sin(a) * out;
      const z = Math.cos(a) * out * 0.92;
      return {
        at: [x, -1.385 + up - z * Math.sin(TILT) * 0.95, z - 0.03],
        weave: [(a * RIBS) / (Math.PI * 2) + 0.5, -(roll * 0.082) / STITCH.high, PLAIN],
        inside: Math.max(0, Math.min(1, (-roll - 0.5) * 1.8)),
      };
    },
  });
  const mesh = new Mesh(geometry, knitted(uniforms));
  mesh.frustumCulled = false;
  return mesh;
}

/** Height, half the width, and how far the trunk reaches to the front and to the back. */
const TRUNK: [number, number, number, number][] = [
  [-1.40, 0.41, 0.40, 0.34], [-1.52, 0.44, 0.41, 0.35], [-1.63, 0.52, 0.43, 0.37], [-1.74, 0.65, 0.48, 0.39],
  [-1.88, 0.76, 0.58, 0.42], [-2.08, 0.79, 0.68, 0.45], [-2.34, 0.785, 0.7, 0.47], [-2.64, 0.785, 0.65, 0.48],
  [-2.94, 0.8, 0.63, 0.49], [-3.18, 0.82, 0.645, 0.5], [-3.31, 0.805, 0.63, 0.49], [-3.38, 0.755, 0.58, 0.45],
];

/** A smooth line through the rows of the table. */
function outline(row: number): number[] {
  const f = row * (TRUNK.length - 1);
  const i = Math.min(TRUNK.length - 2, Math.floor(f));
  const k = f - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((n) => TRUNK[Math.min(TRUNK.length - 1, Math.max(0, i + n))]);
  return b.map((v, n) => v + 0.5 * k * (c[n] - a[n] + k * (2 * a[n] - 5 * v + 4 * c[n] - d[n] + k * (3 * (v - c[n]) + d[n] - a[n]))));
}

/** The ribbed band at the lower end. */
export function createHem(uniforms: Uniforms): Mesh {
  const ribs = 58;
  const rows: [number, number, number][] = [
    [-3.32, 0.0, 0], [-3.36, 0.012, 0], [-3.45, 0.016, 0], [-3.56, 0.012, 0], [-3.62, 0.0, 0], [-3.635, -0.02, 0.4], [-3.6, -0.05, 1],
  ];
  const geometry = cloth({
    rows: 14,
    columns: 290,
    point: (row, column) => {
      const f = row * (rows.length - 1);
      const n = Math.min(rows.length - 2, Math.floor(f));
      const [y, r, dark] = rows[n].map((v, i) => v + (rows[n + 1][i] - v) * (f - n));
      const a = (column * 2 - 1) * Math.PI;
      const out = r + 0.009 * Math.cos(a * ribs);
      const c = Math.cos(a);
      return {
        at: [Math.sin(a) * (0.765 + out), y, c * ((c > 0 ? 0.59 : 0.46) + out) - 0.04],
        weave: [(a * ribs) / (Math.PI * 2) + 0.5, y / STITCH.high, PLAIN], inside: dark,
      };
    },
  });
  const mesh = new Mesh(geometry, knitted(uniforms));
  mesh.frustumCulled = false;
  return mesh;
}

/** How far the wool stands out at a place on the front. */
export function chest(x: number, y: number): number {
  let n = 0;
  while (n < TRUNK.length - 2 && TRUNK[n + 1][0] > y) n++;
  const [, wide, front] = outline(Math.max(0, n + (y - TRUNK[n][0]) / (TRUNK[n + 1][0] - TRUNK[n][0])) / (TRUNK.length - 1));
  return front * Math.sqrt(Math.max(0.02, 1 - (x / wide) ** 2)) - 0.04;
}

export function createTrunk(uniforms: Uniforms): Mesh {
  const geometry = cloth({
    rows: 72,
    columns: 88,
    point: (row, column) => {
      const [y, wide, front, back] = outline(row);
      const a = (column * 2 - 1) * Math.PI;
      const c = Math.cos(a);
      const x = Math.sin(a) * wide;
      const neck = Math.max(0, 1 - (y + 1.45) / -0.5) * 0.1;
      const s = (a * (wide + front) * 0.5) / STITCH.wide;
      return {
        at: [x, y - c * neck, c * (c > 0 ? front : back) - 0.04],
        weave: [s, (y + 1.4) / STITCH.high, Math.abs(s) - 7.6],
        // in the shade of the collar
        inside: 0.62 * (1 - smoothstep(-1.52, -1.86, y)),
      };
    },
  });
  const mesh = new Mesh(geometry, knitted(uniforms));
  mesh.frustumCulled = false;
  return mesh;
}
