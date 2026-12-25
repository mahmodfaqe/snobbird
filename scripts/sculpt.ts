/** Builds public/bird.bin from the distance fields: `npm run sculpt`. */
import { mkdirSync, writeFileSync } from 'node:fs';
import {
  bareDistance, beakField, bodyField, furLength, headField,
} from '../src/snobbird/bird/anatomy.ts';
import { encode, type Sculpt } from '../src/snobbird/bird/meshFile.ts';
import { smoothstep, type Field } from '../src/snobbird/bird/sdf.ts';
import { polygonize } from '../src/snobbird/bird/surfaceNets.ts';

const RAYS = 40;
const REACH = 0.7;

const rays: [number, number, number][] = [];
for (let i = 0; i < RAYS; i++) {
  const u = (i + 0.5) / RAYS;
  const phi = i * Math.PI * (3 - Math.sqrt(5));
  const r = Math.sqrt(u);
  rays.push([r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(1 - u)]);
}

/** Cosine-weighted share of the hemisphere that sees past the body. */
function occlusion(field: Field, p: Float32Array, n: Float32Array): number {
  const [nx, ny, nz] = n;
  const s = nz >= 0 ? 1 : -1;
  const a = -1 / (s + nz);
  const b = nx * ny * a;
  const t = [1 + s * nx * nx * a, s * b, -s * nx];
  const q = [b, s + ny * ny * a, -ny];
  let open = 0;
  for (const [x, y, z] of rays) {
    const dx = t[0] * x + q[0] * y + nx * z;
    const dy = t[1] * x + q[1] * y + ny * z;
    const dz = t[2] * x + q[2] * y + nz * z;
    let h = 0.03;
    let light = 1;
    while (h < REACH) {
      const d = field(p[0] + dx * h, p[1] + dy * h, p[2] + dz * h);
      if (d < 0.002) {
        light = Math.min(1, h / REACH) ** 2 * 0.6;
        break;
      }
      h += Math.max(d, 0.02);
    }
    open += light;
  }
  return open / RAYS;
}

function sculpt(
  field: Field,
  min: [number, number, number],
  max: [number, number, number],
  cell: number,
  fur: boolean,
): Sculpt {
  const surface = polygonize(field, min, max, cell);
  const count = surface.positions.length / 3;
  const shade = new Float32Array(count);
  const length = new Float32Array(count);
  for (let v = 0; v < count; v++) {
    const p = surface.positions.subarray(v * 3, v * 3 + 3);
    if (p[0] < -cell) continue;
    shade[v] = occlusion(bodyField, p, surface.normals.subarray(v * 3, v * 3 + 3));
    if (fur) {
      const bare = smoothstep(-0.035, 0.05, bareDistance(p[0], p[1], p[2]));
      length[v] = furLength(p[0], p[1], p[2]) * bare;
    }
  }
  return {
    positions: surface.positions,
    normals: surface.normals,
    occlusion: shade,
    fur: length,
    indices: new Uint16Array(surface.indices),
  };
}

const started = performance.now();
const head = sculpt(headField, [-1.08, -1.98, -0.81], [1.08, 0.9, 0.9], 0.036, true);
const beak = sculpt(beakField, [-0.801, -0.63, 0.18], [0.801, 0.15, 1.02], 0.0163, false);
const file = encode([head, beak]);
mkdirSync('public', { recursive: true });
writeFileSync('public/bird.bin', new Uint8Array(file));
console.log(
  `head ${head.positions.length / 3} vertices, beak ${beak.positions.length / 3} vertices, `
  + `${(file.byteLength / 1024).toFixed(0)} KB, ${((performance.now() - started) / 1000).toFixed(1)} s`,
);
