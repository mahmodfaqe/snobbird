import { random } from '../../shared/random.ts';
import { growTree, type Node } from './grow.ts';

/** Everything the painter needs, as flat arrays that move cheaply between threads. */
export interface TreeParts {
  from: Float32Array;
  to: Float32Array;
  /** radius at both ends, then the distance from the base at both ends */
  girth: Float32Array;
  spot: Float32Array;
  /** size, turn and picture of each blossom */
  look: Float32Array;
  tint: Float32Array;
  /** x, y pairs of blossoms bright enough to sparkle */
  sparks: Float32Array;
}

function limbs(nodes: Node[]): Pick<TreeParts, 'from' | 'to' | 'girth'> {
  const run = new Float32Array(nodes.length);
  const from: number[] = [];
  const to: number[] = [];
  const girth: number[] = [];
  nodes.forEach((n, i) => {
    if (n.parent < 0) return;
    const p = nodes[n.parent];
    run[i] = run[n.parent] + Math.hypot(n.x - p.x, n.y - p.y);
    from.push(p.x, p.y, p.z);
    to.push(n.x, n.y, n.z);
    girth.push(p.radius, n.radius, run[n.parent], run[i]);
  });
  return { from: new Float32Array(from), to: new Float32Array(to), girth: new Float32Array(girth) };
}

interface Lump { x: number; y: number; z: number; r: number }

const RAMP: [number, number, number, number][] = [
  [0, 30, 6, 6], [0.2, 84, 17, 12], [0.4, 150, 36, 24], [0.6, 205, 74, 46], [0.8, 240, 128, 88], [1, 255, 194, 152],
];

function tone(v: number, out: Float32Array, o: number, warm: number, pink: number): void {
  const t = Math.min(0.9999, Math.max(0, v));
  let i = 0;
  while (RAMP[i + 1][0] < t) i++;
  const [a, r0, g0, b0] = RAMP[i];
  const [b, r1, g1, b1] = RAMP[i + 1];
  const k = (t - a) / (b - a);
  out[o] = (r0 + (r1 - r0) * k) / 255 + warm * 0.18;
  out[o + 1] = ((g0 + (g1 - g0) * k) / 255) * (1 - pink * 0.14) + warm * 0.11;
  out[o + 2] = ((b0 + (b1 - b0) * k) / 255) * (1 + pink * 0.5) - warm * 0.02;
}

const smooth = (lo: number, hi: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

/** Slow ripples across the crown, 0 to 1; low values become holes. */
const gaps = (x: number, y: number): number =>
  0.5 + 0.27 * Math.sin(x * 0.047 + Math.sin(y * 0.031) * 2.1)
  * Math.sin(y * 0.058 + Math.sin(x * 0.023) * 2.4)
  + 0.23 * Math.sin(x * 0.113 + y * 0.071 + Math.sin(y * 0.09) * 1.4);

function blossoms(nodes: Node[], dense: number): Pick<TreeParts, 'spot' | 'look' | 'tint' | 'sparks'> {
  const rand = random(23);
  const gauss = (): number => (rand() + rand() + rand() - 1.5) * 1.15;
  const twigs = nodes.filter((n) => n.radius < 3.4 && n.parent >= 0 && n.y < 800);

  const lumps: Lump[] = [];
  for (let tries = 0; tries < 6000 && lumps.length < 230; tries++) {
    const n = twigs[Math.floor(rand() * twigs.length)];
    const r = 34 + rand() * 40;
    if (lumps.every((l) => Math.hypot(l.x - n.x, l.y - n.y, (l.z - n.z) * 0.5) > (l.r + r) * 0.62)) {
      lumps.push({ x: n.x, y: n.y, z: n.z, r });
    }
  }

  // lumps by neighbourhood, so each blossom only compares the few around it
  const cell = 90;
  const near9 = new Map<number, Lump[]>();
  const key9 = (x: number, y: number): number => Math.floor(x / cell) * 64 + Math.floor(y / cell);
  for (const l of lumps) {
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const k = key9(l.x + i * cell, l.y + j * cell);
        const list = near9.get(k);
        if (list) list.push(l);
        else near9.set(k, [l]);
      }
    }
  }

  const spot: number[] = [];
  const look: number[] = [];
  const colour: number[] = [];
  const sparks: number[] = [];
  const c = new Float32Array(3);
  const per = dense / twigs.length;
  for (const n of twigs) {
    const many = Math.floor(per + rand());
    const spread = 9 + 9 * rand();
    for (let i = 0; i < many; i++) {
      const x = n.x + gauss() * spread;
      const y = n.y + gauss() * spread * 0.86 - 2;
      const z = n.z + gauss() * spread * 1.4;
      // open the heart of the tree and its skirts, so limbs and sky show through
      const heart = Math.hypot((x - 925) / 330, (y - 590) / 235);
      const front = z > -20 ? 1 : 0.55;
      if (heart < 1 && rand() < (1 - heart * heart) * 0.94 * front) continue;
      const skirt = smooth(610, 700, y);
      if (rand() < skirt * (z > 24 ? 0.5 : 0.74)) continue;
      if (gaps(x, y) < 0.3 + rand() * 0.2 && rand() < 0.86) continue;

      let near = 1e9;
      let lump = lumps[0];
      for (const l of near9.get(key9(x, y)) ?? lumps) {
        const d = ((l.x - x) ** 2 + (l.y - y) ** 2 + ((l.z - z) * 0.7) ** 2) / (l.r * l.r);
        if (d < near) {
          near = d;
          lump = l;
        }
      }
      const lx = (x - lump.x) / lump.r;
      const ly = (y - lump.y) / lump.r;
      const lz = (z - lump.z) / lump.r + 0.35;
      const cx = (x - 890) / 720;
      const cy = (y - 610) / 500;
      const cz = z / 190;
      let nx = lx * 0.8 + cx * 0.75;
      let ny = ly * 0.8 + cy * 0.95;
      let nz = lz * 0.7 + cz * 0.5;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      const key = Math.max(0, nx * -0.46 + ny * -0.76 + nz * 0.46);
      const fill = Math.max(0, nx * 0.72 + ny * -0.5 + nz * 0.48);
      const outer = Math.min(1, Math.hypot(cx, cy));
      const deep = z < 0 ? Math.max(-0.2, z / 700) : 0;
      let v = 0.03 + key * 0.62 + fill * 0.17 + outer * 0.14 + deep + (rand() - 0.5) * 0.3;
      v *= 0.5 + 0.5 * Math.min(1, near * 0.9 + 0.2);
      const glow = Math.exp(-(((x - 900) / 430) ** 2 + ((y - 640) / 150) ** 2)) * (z < 20 ? 0.8 : 0.35);
      v += glow * 0.22;
      tone(v, c, 0, glow * 0.75 * rand(), rand() * (0.4 + 0.6 * Math.max(0, cx)));
      spot.push(x, y, z);
      look.push(4.6 + rand() * rand() * 6.8, rand() * Math.PI * 2, Math.floor(rand() * 16));
      colour.push(c[0], c[1], c[2]);
      if (v > 0.3 && rand() < 0.012) sparks.push(x, y);
    }
  }

  return {
    spot: new Float32Array(spot),
    look: new Float32Array(look),
    tint: new Float32Array(colour),
    sparks: new Float32Array(sparks),
  };
}

export function arrangeTree(dense: number): TreeParts {
  const nodes = growTree();
  return { ...limbs(nodes), ...blossoms(nodes, dense) };
}
