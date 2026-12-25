/**
 * Compact container for the sculpted meshes. Both are mirror images across
 * x = 0, so only the +x half is stored and the other half is rebuilt on load.
 */

export interface Sculpt {
  positions: Float32Array;
  normals: Float32Array;
  occlusion: Float32Array;
  fur: Float32Array;
  indices: Uint16Array;
}

const HEADER_WORDS = 9;
const STRIDE = 14;

export function encode(meshes: Sculpt[]): ArrayBuffer {
  const halves = meshes.map(half);
  const bytes = halves.reduce(
    (sum, m) => align(sum + HEADER_WORDS * 4 + m.count * STRIDE + m.indices.length * 2),
    4,
  );
  const buffer = new ArrayBuffer(bytes);
  const view = new DataView(buffer);
  view.setUint32(0, halves.length, true);
  let o = 4;
  for (const m of halves) {
    view.setUint32(o, m.count, true);
    view.setUint32(o + 4, m.indices.length, true);
    view.setUint32(o + 8, m.seam, true);
    for (let a = 0; a < 3; a++) {
      view.setFloat32(o + 12 + a * 4, m.min[a], true);
      view.setFloat32(o + 24 + a * 4, m.size[a], true);
    }
    o += HEADER_WORDS * 4;
    for (let v = 0; v < m.count; v++) {
      for (let a = 0; a < 3; a++) {
        const unit = (m.positions[v * 3 + a] - m.min[a]) / m.size[a];
        view.setUint16(o + a * 2, Math.round(unit * 65535), true);
        view.setInt16(o + 6 + a * 2, Math.round(m.normals[v * 3 + a] * 32767), true);
      }
      view.setUint8(o + 12, Math.round(m.occlusion[v] * 255));
      view.setUint8(o + 13, Math.round(m.fur[v] * 255));
      o += STRIDE;
    }
    for (const i of m.indices) {
      view.setUint16(o, i, true);
      o += 2;
    }
    o = align(o);
  }
  return buffer;
}

export function decode(buffer: ArrayBuffer): Sculpt[] {
  const view = new DataView(buffer);
  const out: Sculpt[] = [];
  let o = 4;
  for (let n = view.getUint32(0, true); n > 0; n--) {
    const count = view.getUint32(o, true);
    const indexCount = view.getUint32(o + 4, true);
    const seam = view.getUint32(o + 8, true);
    const min = [0, 1, 2].map((a) => view.getFloat32(o + 12 + a * 4, true));
    const size = [0, 1, 2].map((a) => view.getFloat32(o + 24 + a * 4, true));
    o += HEADER_WORDS * 4;
    const positions = new Float32Array(count * 6);
    const normals = new Float32Array(count * 6);
    const occlusion = new Float32Array(count * 2);
    const fur = new Float32Array(count * 2);
    for (let v = 0; v < count; v++, o += STRIDE) {
      const m = v + count;
      for (let a = 0; a < 3; a++) {
        const sign = a === 0 ? -1 : 1;
        const p = min[a] + (view.getUint16(o + a * 2, true) / 65535) * size[a];
        const g = view.getInt16(o + 6 + a * 2, true) / 32767;
        positions[v * 3 + a] = p;
        positions[m * 3 + a] = p * sign;
        normals[v * 3 + a] = g;
        normals[m * 3 + a] = g * sign;
      }
      occlusion[v] = occlusion[m] = view.getUint8(o + 12) / 255;
      fur[v] = fur[m] = view.getUint8(o + 13) / 255;
    }
    const indices = new Uint16Array(indexCount * 2 - seam);
    for (let i = 0; i < indexCount; i++) indices[i] = view.getUint16(o + i * 2, true);
    let w = indexCount;
    for (let i = seam; i < indexCount; i += 3) {
      indices[w++] = indices[i] + count;
      indices[w++] = indices[i + 2] + count;
      indices[w++] = indices[i + 1] + count;
    }
    o = align(o + indexCount * 2);
    out.push({ positions, normals, occlusion, fur, indices });
  }
  return out;
}

const align = (n: number): number => (n + 3) & ~3;

interface Half {
  count: number;
  seam: number;
  min: number[];
  size: number[];
  positions: number[];
  normals: number[];
  occlusion: number[];
  fur: number[];
  indices: number[];
}

function half(mesh: Sculpt): Half {
  const total = mesh.positions.length / 3;
  const key = (x: number, y: number, z: number): string =>
    `${Math.round(x * 4e3)},${Math.round(y * 4e3)},${Math.round(z * 4e3)}`;
  const slot = new Int32Array(total).fill(-1);
  const out: Half = {
    count: 0, seam: 0, min: [], size: [],
    positions: [], normals: [], occlusion: [], fur: [], indices: [],
  };
  const bySpot = new Map<string, number>();
  for (let v = 0; v < total; v++) {
    const [x, y, z] = mesh.positions.subarray(v * 3, v * 3 + 3);
    if (x <= 0) continue;
    slot[v] = out.count;
    bySpot.set(key(x, y, z), out.count);
    out.count++;
    out.positions.push(x, y, z);
    out.normals.push(...mesh.normals.subarray(v * 3, v * 3 + 3));
    out.occlusion.push(mesh.occlusion[v]);
    out.fur.push(mesh.fur[v]);
  }
  for (let v = 0; v < total; v++) {
    if (slot[v] >= 0) continue;
    const [x, y, z] = mesh.positions.subarray(v * 3, v * 3 + 3);
    let twin = bySpot.get(key(-x, y, z));
    if (twin === undefined) {
      let best = 1e9;
      for (let s = 0; s < out.count; s++) {
        const d = (out.positions[s * 3] + x) ** 2
          + (out.positions[s * 3 + 1] - y) ** 2 + (out.positions[s * 3 + 2] - z) ** 2;
        if (d < best) {
          best = d;
          twin = s;
        }
      }
    }
    slot[v] = (twin ?? 0) + out.count;
  }
  const seam: number[] = [];
  const rest: number[] = [];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const tri = [slot[mesh.indices[i]], slot[mesh.indices[i + 1]], slot[mesh.indices[i + 2]]];
    const mirrored = tri.filter((s) => s >= out.count).length;
    if (mirrored === 0) rest.push(...tri);
    else if (mirrored < 3) seam.push(...tri);
  }
  out.seam = seam.length;
  out.indices = [...seam, ...rest];
  for (let a = 0; a < 3; a++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let v = 0; v < out.count; v++) {
      lo = Math.min(lo, out.positions[v * 3 + a]);
      hi = Math.max(hi, out.positions[v * 3 + a]);
    }
    out.min[a] = lo;
    out.size[a] = hi - lo || 1;
  }
  return out;
}
