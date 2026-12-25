import { random } from '../../shared/random.ts';
import { EYE } from './anatomy.ts';
import type { Sculpt } from './meshFile.ts';
import { clamp, mix, smoothstep } from './sdf.ts';

/** Per-strand data. A strand is root + reach * t + curl * t^2 for t from 0 to 1. */
export interface Strands {
  count: number;
  root: Float32Array;
  reach: Float32Array;
  curl: Float32Array;
  normal: Float32Array;
  /** occlusion, width, shade, looseness */
  look: Float32Array;
}

const LENGTH = 0.115;
const TUFT_WISPS = 17;
const TUFT_STRANDS = 44;

/** Lie of the down: away from the bill, falling with gravity below the eyes. */
function groom(x: number, y: number, z: number, n: ArrayLike<number>, out: number[]): void {
  const side = Math.abs(x) - EYE.x;
  const nearEye = smoothstep(0.62, 0.36, Math.hypot(side, y - EYE.y, z - EYE.z));
  let gx = x * 0.95;
  let gy = y + 0.12;
  let gz = (z - 0.72) * 0.7;
  const fall = smoothstep(0.12, -0.45, y);
  const l = Math.hypot(gx, gy, gz) || 1;
  gx /= l;
  gy /= l;
  gz /= l;
  gy = mix(gy, -1, fall * 0.72);
  gx = mix(gx, 0, smoothstep(-0.6, -0.9, y));
  gx += Math.sign(x) * nearEye * 0.55;
  gy += (y > EYE.y ? 1 : -1) * nearEye * 0.35;
  const d = gx * n[0] + gy * n[1] + gz * n[2];
  gx -= n[0] * d;
  gy -= n[1] * d;
  gz -= n[2] * d;
  const m = Math.hypot(gx, gy, gz) || 1;
  out[0] = gx / m;
  out[1] = gy / m;
  out[2] = gz / m;
}

/** Smooth pseudo-random field, used to gather neighbouring strands into clumps. */
const ripple = (x: number, y: number, z: number, k: number): number =>
  Math.sin(x * 23.1 + k * 1.7 + Math.sin(y * 17.3 + k) * 1.6)
  * Math.sin(y * 21.7 - k * 2.3 + Math.sin(z * 19.1 + k * 0.7) * 1.6)
  + 0.5 * Math.sin(x * 47 + y * 39 + z * 43 + k * 3.1);

export function growFur(head: Sculpt, wanted: number): Strands {
  const rand = random(7);
  const tri = head.indices.length / 3;
  const area = new Float32Array(tri);
  let total = 0;
  const { positions: P, normals: N, indices: I, fur, occlusion } = head;
  for (let t = 0; t < tri; t++) {
    const a = I[t * 3] * 3;
    const b = I[t * 3 + 1] * 3;
    const c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a];
    const uy = P[b + 1] - P[a + 1];
    const uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a];
    const vy = P[c + 1] - P[a + 1];
    const vz = P[c + 2] - P[a + 2];
    const s = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    const z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
    const y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3;
    const cover = (fur[I[t * 3]] + fur[I[t * 3 + 1]] + fur[I[t * 3 + 2]]) / 3;
    const seen = mix(0.12, 1, smoothstep(-0.55, -0.05, z)) * smoothstep(-1.62, -1.5, y);
    total += cover < 0.015 ? 0 : s * seen * mix(1.5, 1, smoothstep(0, 0.6, cover));
    area[t] = total;
  }

  const tuft = TUFT_WISPS * TUFT_STRANDS;
  const count = wanted + tuft;
  const out: Strands = {
    count,
    root: new Float32Array(count * 3),
    reach: new Float32Array(count * 3),
    curl: new Float32Array(count * 3),
    normal: new Float32Array(count * 3),
    look: new Float32Array(count * 4),
  };
  const g = [0, 0, 0];
  const n = [0, 0, 0];

  for (let i = 0; i < wanted; i++) {
    const pick = ((i + rand()) / wanted) * total;
    let lo = 0;
    let hi = tri - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (area[mid] < pick) lo = mid + 1;
      else hi = mid;
    }
    const ia = I[lo * 3];
    const ib = I[lo * 3 + 1];
    const ic = I[lo * 3 + 2];
    const r = Math.sqrt(rand());
    const wa = 1 - r;
    const wb = r * (1 - rand());
    const wc = 1 - wa - wb;
    const at = (src: Float32Array, k: number): number =>
      src[ia * 3 + k] * wa + src[ib * 3 + k] * wb + src[ic * 3 + k] * wc;
    const x = at(P, 0);
    const y = at(P, 1);
    const z = at(P, 2);
    const nl = Math.hypot(at(N, 0), at(N, 1), at(N, 2)) || 1;
    for (let k = 0; k < 3; k++) n[k] = at(N, k) / nl;
    const cover = fur[ia] * wa + fur[ib] * wb + fur[ic] * wc;
    groom(x, y, z, n, g);

    const stray = rand() < 0.06 ? 1 : 0;
    const length = LENGTH * cover * mix(0.62, 1.12, rand()) * (1 + stray * 0.45) + 0.012;
    const lift = mix(0.3, 0.62, rand() * rand()) + stray * 0.3;
    const sway = 0.3 + stray * 0.4;
    const neck = smoothstep(-0.8, -1.05, y);
    for (let k = 0; k < 3; k++) {
      const clump = ripple(x, y, z, k * 4.3) * 0.3 + (rand() - 0.5) * sway;
      const dir = g[k] * (1 - lift * 0.45) + n[k] * lift + clump * 0.55;
      out.root[i * 3 + k] = (k === 0 ? x : k === 1 ? y : z) - n[k] * 0.006;
      out.reach[i * 3 + k] = dir * length;
      const drop = k === 1 ? -0.16 - neck * 0.2 : 0;
      out.curl[i * 3 + k] = (g[k] * 0.42 - n[k] * 0.3 + drop + clump * 0.35) * length;
      out.normal[i * 3 + k] = n[k];
    }
    out.look[i * 4] = occlusion[ia] * wa + occlusion[ib] * wb + occlusion[ic] * wc;
    out.look[i * 4 + 1] = mix(0.0018, 0.0031, rand()) * mix(0.75, 1, cover);
    out.look[i * 4 + 2] = clamp(0.5 + ripple(x, y, z, 9) * 0.22 + (rand() - 0.5) * 0.7, 0, 1);
    out.look[i * 4 + 3] = 0.25 + stray * 0.3;
  }

  let i = wanted;
  for (let w = 0; w < TUFT_WISPS; w++) {
    const fan = (w / (TUFT_WISPS - 1)) * 2 - 1;
    const tall = 1 - 0.42 * Math.abs(fan - 0.08);
    const long = mix(0.2, 0.46, tall * mix(0.62, 1, rand()));
    const cx = fan * 0.07 + (rand() - 0.5) * 0.04;
    const cz = 0.05 + (rand() - 0.5) * 0.13;
    const dx = fan * 0.5 + (rand() - 0.5) * 0.24;
    const dy = 1 - 0.36 * fan * fan;
    const dz = (rand() - 0.45) * 0.4;
    const hook = mix(-0.34, 0.46, smoothstep(-0.75, 0.25, fan)) * mix(0.35, 1.25, rand());
    const sag = -0.16 * Math.abs(fan) - 0.12 * rand();
    for (let s = 0; s < TUFT_STRANDS; s++, i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 0.026;
      const ox = Math.cos(a) * r;
      const oz = Math.sin(a) * r;
      const l = long * mix(0.42, 1, Math.pow(rand(), 0.6));
      const x = cx + ox;
      const z = cz + oz;
      const fly = 0.13 * l;
      out.root.set([x, 0.668 - x * x * 0.4, z], i * 3);
      out.reach.set([dx * l, dy * l, dz * l], i * 3);
      out.curl.set([
        hook * l - ox * 0.75 + (rand() - 0.5) * fly,
        sag * l + (rand() - 0.5) * fly,
        -oz * 0.75 + (rand() - 0.5) * fly,
      ], i * 3);
      const nx = ox * 14 + dx * 0.4;
      const nz = 0.6 + oz * 10;
      const nn = Math.hypot(nx, 0.5, nz);
      out.normal.set([nx / nn, 0.5 / nn, nz / nn], i * 3);
      out.look.set([mix(0.6, 0.98, rand()), mix(0.0017, 0.003, rand()), mix(0, 0.72, rand()), 1], i * 4);
    }
  }
  return out;
}
