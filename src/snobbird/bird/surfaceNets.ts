import { gradient, type Field } from './sdf.ts';

export interface Surface {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
}

type Vec3 = readonly [number, number, number];

const BLOCK = 6;

/**
 * Naive surface nets. Blocks of cells that the distance value proves empty are
 * skipped, so only a thin shell around the surface is evaluated in full.
 */
export function polygonize(field: Field, min: Vec3, max: Vec3, cell: number): Surface {
  const nx = Math.ceil((max[0] - min[0]) / cell / BLOCK) * BLOCK + 1;
  const ny = Math.ceil((max[1] - min[1]) / cell / BLOCK) * BLOCK + 1;
  const nz = Math.ceil((max[2] - min[2]) / cell / BLOCK) * BLOCK + 1;
  const sx = 1;
  const sy = nx;
  const sz = nx * ny;
  const grid = new Float32Array(nx * ny * nz).fill(1e3);

  const reach = (BLOCK * cell * Math.sqrt(3)) / 2 + cell;
  const half = (BLOCK * cell) / 2;
  const evaluated = new Uint8Array(grid.length);
  for (let bz = 0; bz < nz - 1; bz += BLOCK) {
    for (let by = 0; by < ny - 1; by += BLOCK) {
      for (let bx = 0; bx < nx - 1; bx += BLOCK) {
        const d = field(
          min[0] + bx * cell + half,
          min[1] + by * cell + half,
          min[2] + bz * cell + half,
        );
        if (Math.abs(d) > reach * 1.5) {
          if (d < 0) fillBlock(grid, bx, by, bz, nx, ny, nz, d);
          continue;
        }
        for (let z = bz; z <= bz + BLOCK; z++) {
          for (let y = by; y <= by + BLOCK; y++) {
            for (let x = bx; x <= bx + BLOCK; x++) {
              const i = x * sx + y * sy + z * sz;
              if (evaluated[i]) continue;
              evaluated[i] = 1;
              grid[i] = field(min[0] + x * cell, min[1] + y * cell, min[2] + z * cell);
            }
          }
        }
      }
    }
  }

  const vertexOf = new Int32Array(nx * ny * nz).fill(-1);
  const positions: number[] = [];
  const corner = new Float64Array(8);

  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const i = x * sx + y * sy + z * sz;
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const v = grid[i + (c & 1) * sx + ((c >> 1) & 1) * sy + ((c >> 2) & 1) * sz];
          corner[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let px = 0;
        let py = 0;
        let pz = 0;
        let n = 0;
        for (let a = 0; a < 8; a++) {
          for (let axis = 1; axis < 8; axis <<= 1) {
            if (a & axis) continue;
            const b = a | axis;
            const va = corner[a];
            const vb = corner[b];
            if (va < 0 === vb < 0) continue;
            const t = va / (va - vb);
            px += (a & 1) + (axis === 1 ? t : 0);
            py += ((a >> 1) & 1) + (axis === 2 ? t : 0);
            pz += ((a >> 2) & 1) + (axis === 4 ? t : 0);
            n++;
          }
        }
        vertexOf[i] = positions.length / 3;
        positions.push(
          min[0] + (x + px / n) * cell,
          min[1] + (y + py / n) * cell,
          min[2] + (z + pz / n) * cell,
        );
      }
    }
  }

  const indices: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) indices.push(a, c, b, a, d, c);
    else indices.push(a, b, c, a, c, d);
  };
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const i = x * sx + y * sy + z * sz;
        const inside = grid[i] < 0;
        if (inside !== grid[i + sx] < 0) {
          quad(vertexOf[i], vertexOf[i - sz], vertexOf[i - sy - sz], vertexOf[i - sy], inside);
        }
        if (inside !== grid[i + sy] < 0) {
          quad(vertexOf[i], vertexOf[i - sx], vertexOf[i - sx - sz], vertexOf[i - sz], inside);
        }
        if (inside !== grid[i + sz] < 0) {
          quad(vertexOf[i], vertexOf[i - sy], vertexOf[i - sx - sy], vertexOf[i - sx], inside);
        }
      }
    }
  }

  const count = positions.length / 3;
  const outPositions = new Float32Array(positions);
  const outNormals = new Float32Array(count * 3);
  const g = [0, 0, 0];
  const e = cell * 0.35;
  for (let v = 0; v < count; v++) {
    const o = v * 3;
    let x = outPositions[o];
    let y = outPositions[o + 1];
    let z = outPositions[o + 2];
    for (let step = 0; step < 2; step++) {
      const d = field(x, y, z);
      gradient(field, x, y, z, e, g);
      const move = Math.max(-cell, Math.min(cell, d)) * 0.9;
      x -= g[0] * move;
      y -= g[1] * move;
      z -= g[2] * move;
    }
    gradient(field, x, y, z, e, g);
    outPositions[o] = x;
    outPositions[o + 1] = y;
    outPositions[o + 2] = z;
    outNormals[o] = g[0];
    outNormals[o + 1] = g[1];
    outNormals[o + 2] = g[2];
  }
  return { positions: outPositions, normals: outNormals, indices: new Uint32Array(indices) };
}

function fillBlock(
  grid: Float32Array,
  bx: number, by: number, bz: number,
  nx: number, ny: number, nz: number,
  value: number,
): void {
  for (let z = bz; z <= Math.min(bz + BLOCK, nz - 1); z++) {
    for (let y = by; y <= Math.min(by + BLOCK, ny - 1); y++) {
      for (let x = bx; x <= Math.min(bx + BLOCK, nx - 1); x++) {
        const i = x + y * nx + z * nx * ny;
        if (grid[i] > 500) grid[i] = value;
      }
    }
  }
}
