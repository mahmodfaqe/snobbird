import {
  BoxGeometry, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, LatheGeometry,
  PlaneGeometry, RingGeometry, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { random } from '../../shared/random.ts';
import { mix, smoothstep } from './sdf.ts';
import { compose, type Piece, type Triple } from './toys.ts';

/** Shapes of everything on the menu. Up is the end that goes into the bill first. */

const DOUGH = 0xd9a45c;
const CRUST = 0xc4833c;
const CHEESE = 0xf3bf52;
const RED = 0xc8341f;
const LEAF = 0x5f9a3c;
const CREAM = 0xfbf6e6;

const blend = (from: number, to: number, k: number): number =>
  [16, 8, 0].reduce((sum, bit) => sum + (Math.round(mix((from >> bit) & 255, (to >> bit) & 255, k)) << bit), 0);

/** Soft darker spots, as heat leaves them on dough. */
const toasted = (light: number, dark: number, scale: number) => (x: number, y: number, z: number): number => {
  const s = Math.sin(x * scale + 1.3) * Math.sin(y * scale * 1.17 + z * scale) + Math.sin(z * scale * 0.83 - y * scale * 0.6) * 0.6;
  return blend(light, dark, smoothstep(0.35, 1.25, s));
};

/** Bread from the press: spots, and slanting lines of the hot iron. */
const pressed = (x: number, y: number, z: number): number => {
  const line = Math.abs((((Math.atan2(z, x) * 0.2 + y) * 8.5 + 60) % 1) - 0.5);
  return blend(toasted(0xeac892, 0xcf9a56, 13)(x, y, z), 0x8f5a2a, (1 - smoothstep(0.05, 0.16, line)) * 0.8);
};

/** A slice with its point upwards. */
export function pizza(): BufferGeometry {
  const rand = random(5);
  const long = 0.86;
  const half = 0.36;
  const tip = 0.44;
  const slice = new Shape();
  slice.moveTo(0, tip);
  slice.lineTo(-Math.sin(half) * long, tip - Math.cos(half) * long);
  for (let i = 1; i <= 12; i++) {
    const a = -half + (i / 12) * half * 2;
    slice.lineTo(Math.sin(a) * long, tip - Math.cos(a) * long);
  }
  slice.lineTo(0, tip);
  const slab = (inset: number, depth: number): ExtrudeGeometry => new ExtrudeGeometry(slice, {
    depth, bevelEnabled: true, bevelSize: 0.014 - inset, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 12,
  });
  const arc = Array.from({ length: 11 }, (_, i) => {
    const a = -half * 1.03 + (i / 10) * half * 2.06;
    return new Vector3(Math.sin(a) * long, tip - Math.cos(a) * long, 0.03);
  });
  const on = (down: number, side: number): Triple => [Math.sin(side) * down, tip - Math.cos(side) * down, 0.075];
  const pieces: Piece[] = [
    { shape: slab(0, 0.03), paint: toasted(DOUGH, CRUST, 34), gloss: 0.12 },
    { shape: slab(0.012, 0.02), paint: (x, y) => (Math.sin(x * 31) * Math.sin(y * 27 + 1) > 0.52 ? 0xe89f3a : CHEESE), at: [0, 0, 0.045], gloss: 0.62 },
    { shape: new TubeGeometry(new CatmullRomCurve3(arc), 90, 0.062, 26), paint: toasted(0xd29447, 0x94571f, 21), gloss: 0.22 },
    { shape: new SphereGeometry(0.062, 18, 14), paint: CRUST, at: [arc[0].x, arc[0].y, arc[0].z], gloss: 0.22 },
    { shape: new SphereGeometry(0.062, 18, 14), paint: CRUST, at: [arc[10].x, arc[10].y, arc[10].z], gloss: 0.22 },
  ];
  for (const [down, side, r] of [[0.25, 0.03, 0.058], [0.44, -0.17, 0.074], [0.47, 0.19, 0.07], [0.67, -0.02, 0.078], [0.7, -0.27, 0.064], [0.69, 0.26, 0.066]]) {
    pieces.push(
      { shape: new SphereGeometry(r, 26, 14), paint: 0xa92a1c, at: on(down, side), size: [1, 1, 0.24], gloss: 0.7 },
      { shape: new TorusGeometry(r * 0.94, 0.009, 8, 30), paint: 0x7f1c12, at: [on(down, side)[0], on(down, side)[1], 0.084], gloss: 0.5 },
    );
  }
  for (const [down, side, turn] of [[0.35, 0.13, 0.7], [0.56, 0.02, -0.5], [0.57, -0.29, 0.2]]) {
    pieces.push({ shape: new SphereGeometry(0.05, 18, 10), paint: LEAF, at: [on(down, side)[0], on(down, side)[1], 0.09], turn: [0.2, 0.2, turn], size: [0.55, 1.15, 0.16], gloss: 0.45 });
  }
  // cheese that ran over the edge
  for (let i = 0; i < 9; i++) {
    const down = 0.14 + rand() * 0.6;
    const side = (rand() < 0.5 ? -1 : 1) * half * 0.99;
    pieces.push({ shape: new CapsuleGeometry(0.014 + rand() * 0.01, 0.03 + rand() * 0.05, 5, 10), paint: CHEESE, at: [Math.sin(side) * down, tip - Math.cos(side) * down - 0.02, 0.035], gloss: 0.6 });
  }
  return compose(pieces);
}

/** Meat, salad and garlic sauce in flat bread, the open end upwards. */
export function shawarma(): BufferGeometry {
  const rand = random(8);
  const stripes = (x: number, y: number, z: number): number =>
    (((Math.atan2(z, x) / Math.PI) * 4 + y * 9 + 40) % 2 < 0.62 ? 0xe9603c : CREAM);
  const pieces: Piece[] = [
    { shape: new CylinderGeometry(0.2, 0.15, 0.74, 72, 60, true), paint: pressed, at: [0, 0.02, 0], gloss: 0.12 },
    { shape: new TorusGeometry(0.197, 0.022, 12, 44), paint: 0xdcae72, at: [0, 0.39, 0], turn: [Math.PI / 2, 0, 0], gloss: 0.12 },
    // the loose end of the bread
    { shape: new CylinderGeometry(0.217, 0.166, 0.72, 24, 60, true, 0.3, 1.5), paint: pressed, at: [0, 0.02, 0], gloss: 0.12 },
    { shape: new CylinderGeometry(0.21, 0.172, 0.46, 96, 60, true), paint: stripes, at: [0, -0.18, 0], gloss: 0.35 },
    { shape: new SphereGeometry(0.172, 36, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), paint: CREAM, at: [0, -0.405, 0], size: [1, 0.35, 1], gloss: 0.35 },
    { shape: new CylinderGeometry(0.185, 0.185, 0.05, 40), paint: 0x7a3f1d, at: [0, 0.33, 0], gloss: 0.3 },
  ];
  const put = (many: number, reach: number, make: (at: Triple, i: number) => Piece): void => {
    for (let i = 0; i < many; i++) {
      const a = (i / many) * Math.PI * 2 + rand() * 0.7;
      const r = reach * Math.sqrt(0.15 + rand() * 0.85);
      pieces.push(make([Math.cos(a) * r, 0.4 + rand() * 0.05, Math.sin(a) * r], i));
    }
  };
  const lean = (k: number): Triple => [(rand() - 0.5) * k, rand() * 3, (rand() - 0.5) * k];
  put(13, 0.14, (at, i) => ({ shape: new CapsuleGeometry(0.03, 0.1, 6, 12), paint: [0x8a4420, 0xa85c2a, 0x6f3416][i % 3], at, turn: lean(1.7), size: [1, 1, 0.6], gloss: 0.45 }));
  put(9, 0.16, (at) => ({ shape: new SphereGeometry(0.062, 14, 10), paint: rand() < 0.5 ? 0x8cc04a : LEAF, at: [at[0], at[1] + 0.02, at[2]], turn: lean(2), size: [1.2, 0.28, 0.85], gloss: 0.4 }));
  put(5, 0.13, (at) => ({ shape: new CylinderGeometry(0.052, 0.052, 0.02, 22), paint: 0xd63a26, at: [at[0], at[1] + 0.035, at[2]], turn: lean(1.6), gloss: 0.7 }));
  put(4, 0.13, (at) => ({ shape: new BoxGeometry(0.026, 0.15, 0.026), paint: 0xe4587f, at: [at[0], at[1] + 0.03, at[2]], turn: lean(1.3), gloss: 0.6 }));
  put(7, 0.14, (at) => ({ shape: new SphereGeometry(0.036, 14, 10), paint: CREAM, at: [at[0], at[1] + 0.045, at[2]], size: [1.3, 0.7, 1.1], gloss: 0.85 }));
  for (const [a, long] of [[1.1, 0.16], [1.75, 0.09], [2.3, 0.12]]) {
    pieces.push({ shape: new CapsuleGeometry(0.021, long, 6, 12), paint: CREAM, at: [Math.cos(a) * 0.213, 0.36 - long / 2, Math.sin(a) * 0.213], gloss: 0.85 });
  }
  return compose(pieces);
}

/** Only the bowl. The spaghetti in it gets less with every mouthful. */
export function bowl(): BufferGeometry {
  const profile = [[0, -0.2], [0.17, -0.2], [0.19, -0.185], [0.19, -0.165], [0.3, -0.11], [0.41, 0.0], [0.455, 0.1], [0.468, 0.106], [0.44, 0.1], [0.39, 0.0], [0.28, -0.09], [0, -0.12]]
    .map(([x, y]) => new Vector2(x, y));
  return compose([
    { shape: new LatheGeometry(profile, 72), paint: CREAM, gloss: 0.85 },
    { shape: new TorusGeometry(0.42, 0.012, 10, 72), paint: 0xe9603c, at: [0, 0.035, 0], turn: [Math.PI / 2, 0, 0], gloss: 0.7 },
  ]);
}

export function spaghetti(): BufferGeometry {
  const rand = random(21);
  const pieces: Piece[] = [{ shape: new SphereGeometry(0.36, 40, 20), paint: 0xd9a03a, at: [0, 0.0, 0], size: [1, 0.36, 1], gloss: 0.4 }];
  for (let i = 0; i < 30; i++) {
    const turns = 1.2 + rand() * 1.1;
    const from = rand() * 6.3;
    const high = rand();
    const path = Array.from({ length: 14 }, (_, k) => {
      const t = k / 13;
      const a = from + t * turns * Math.PI * 2 * (i % 2 ? 1 : -1);
      const r = (0.36 - high * 0.25) * (0.8 + 0.25 * Math.sin(t * 7 + i));
      return new Vector3(Math.cos(a) * r, 0.02 + high * 0.15 + Math.sin(t * 9 + i * 2) * 0.022, Math.sin(a) * r);
    });
    pieces.push({ shape: new TubeGeometry(new CatmullRomCurve3(path), 60, 0.0175, 7), paint: [0xf2cd6c, 0xecc05a, 0xf6d880][i % 3], gloss: 0.6 });
  }
  pieces.push({ shape: new SphereGeometry(0.2, 36, 18), paint: RED, at: [0.01, 0.17, 0.02], size: [1, 0.3, 0.95], gloss: 0.75 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + rand() * 0.4;
    pieces.push({ shape: new SphereGeometry(0.05 + rand() * 0.03, 16, 12), paint: i % 2 ? RED : 0xb52a18, at: [Math.cos(a) * 0.19, 0.145, Math.sin(a) * 0.18], size: [1.1, 0.42, 1], gloss: 0.75 });
  }
  for (const [x, z, r] of [[-0.1, 0.09, 0.078], [0.12, 0.07, 0.072], [0.0, -0.09, 0.076]]) {
    pieces.push({ shape: new SphereGeometry(r, 24, 18), paint: toasted(0x7c3d20, 0x5d2a14, 60), at: [x, 0.235, z], gloss: 0.4 });
  }
  for (const [x, z, turn] of [[0.02, 0.05, 0.6], [0.075, -0.03, 2.4]]) {
    pieces.push({ shape: new SphereGeometry(0.06, 18, 10), paint: LEAF, at: [x, 0.3, z], turn: [0.3, turn, 0.2], size: [1.2, 0.14, 0.62], gloss: 0.5 });
  }
  for (let i = 0; i < 22; i++) {
    const a = rand() * 6.3;
    const r = rand() * 0.24;
    pieces.push({ shape: new BoxGeometry(0.022, 0.006, 0.01), paint: 0xfff6d8, at: [Math.cos(a) * r, 0.225 + rand() * 0.03, Math.sin(a) * r], turn: [rand(), rand() * 3, rand()], gloss: 0.3 });
  }
  return compose(pieces);
}

const turned = (points: [number, number][], around = 72): LatheGeometry =>
  new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), around);

/** A thin sheet, bent by moving every one of its points. */
function sheet(across: number, along: number, bend: (u: number, v: number) => Triple): BufferGeometry {
  const g = new PlaneGeometry(1, 1, across, along);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...bend(p.getX(i) + 0.5, p.getY(i) + 0.5));
  g.computeVertexNormals();
  return g;
}

/** Sesame bun, tomato, cheese, meat and salad. */
export function burger(): BufferGeometry {
  const rand = random(14);
  const dome = (a: number): [number, number] => [0.41 * Math.sin(a) ** 0.86, -0.005 + 0.255 * Math.cos(a)];
  const upper: [number, number][] = [
    [0, -0.045], [0.36, -0.045], [0.4, -0.03], ...Array.from({ length: 17 }, (_, i) => dome(1.54 - (i / 16) * 1.52)),
  ];
  const crust = (x: number, y: number, z: number): number =>
    blend(blend(0xf0c27a, 0xcf7f35, smoothstep(-0.03, 0.15, y)), 0xa95a22, smoothstep(0.5, 1.5, Math.sin(x * 7 + 1) + Math.sin(z * 6 + y * 5)) * 0.4);
  const meat = (x: number, y: number, z: number): number =>
    blend(0x6b3a1e, 0x3f1f10, smoothstep(-0.2, 1, Math.sin(x * 47 + z * 13) * Math.sin(z * 51 - x * 17 + y * 60)));
  const pieces: Piece[] = [
    { shape: turned([[0, -0.31], [0.34, -0.31], [0.375, -0.285], [0.39, -0.24], [0.38, -0.2], [0, -0.2]]), paint: 0xd99a50, gloss: 0.25 },
    { shape: turned([[0, -0.185], [0.35, -0.185], [0.39, -0.165], [0.402, -0.13], [0.39, -0.095], [0.35, -0.08], [0, -0.08]]), paint: meat, gloss: 0.45 },
    { shape: turned(upper), paint: crust, gloss: 0.62 },
    {
      shape: sheet(150, 6, (u, v) => {
        const a = u * Math.PI * 2;
        const wave = 0.036 * Math.sin(a * 9) + 0.022 * Math.sin(a * 16 + 1.3);
        return [Math.cos(a) * (0.3 + 0.15 * v), -0.19 - 0.03 * v * v + wave * v, Math.sin(a) * (0.3 + 0.15 * v)];
      }),
      paint: (x, _y, z) => blend(0x9ccc4e, 0x55922f, smoothstep(0.46, 0.34, Math.hypot(x, z))), gloss: 0.4,
    },
    {
      shape: sheet(24, 24, (u, v) => {
        const [x, z] = [(u - 0.5) * 0.7, (v - 0.5) * 0.7];
        const over = Math.max(0, Math.hypot(x, z) - 0.36);
        return [(z - x) * 0.7071 * (1 - over * 0.9), -0.066 - over * 1.35, (x + z) * 0.7071 * (1 - over * 0.9)];
      }),
      paint: 0xf5a91f, gloss: 0.6,
    },
  ];
  for (const [a, r] of [[1.0, 0.26], [2.2, 0.25], [4.1, 0.25], [5.4, 0.26]]) {
    pieces.push({ shape: new CylinderGeometry(0.155, 0.155, 0.034, 36), paint: (x, _y, z) => (Math.hypot(x, z) > 0.135 ? 0xc22a1a : 0xe0563c), at: [Math.cos(a) * r, -0.048, Math.sin(a) * r], gloss: 0.7 });
  }
  for (let i = 0; i < 74; i++) {
    const tilt = 0.12 + Math.sqrt(rand()) * 0.95;
    const a = rand() * Math.PI * 2;
    const [r, y] = dome(tilt);
    pieces.push({ shape: new SphereGeometry(0.017, 10, 8), paint: 0xfbeecb, at: [Math.cos(a) * r, y + 0.004, Math.sin(a) * r], turn: [Math.sin(a) * tilt, rand() * 3, -Math.cos(a) * tilt], size: [0.7, 0.45, 1.25], gloss: 0.5 });
  }
  return compose(pieces);
}

/** The plate, with lemon and a bowl of yoghurt. The rolls lie on it one by one. */
export function platter(): BufferGeometry {
  const pieces: Piece[] = [
    { shape: turned([[0, -0.1], [0.22, -0.1], [0.24, -0.085], [0.38, -0.035], [0.45, 0.012], [0.458, 0.022], [0.44, 0.024], [0.36, -0.012], [0.23, -0.05], [0, -0.055]]), paint: CREAM, gloss: 0.85 },
    { shape: new TorusGeometry(0.4, 0.009, 8, 72), paint: 0x3f8f86, at: [0, 0.008, 0], turn: [Math.PI / 2, 0, 0], gloss: 0.7 },
    { shape: turned([[0, -0.05], [0.07, -0.05], [0.105, 0.0], [0.118, 0.045], [0.108, 0.045], [0.095, 0.02], [0, 0.02]], 40), paint: 0x3f8f86, at: [-0.27, 0.0, 0.2], gloss: 0.8 },
    { shape: new SphereGeometry(0.1, 28, 14), paint: 0xfffaf0, at: [-0.27, 0.03, 0.2], size: [1, 0.3, 1], gloss: 0.75 },
  ];
  const citrus = (x: number, y: number): number => {
    const r = Math.hypot(x, y) / 0.092;
    const wedge = Math.abs((((Math.atan2(y, x) / Math.PI) * 4 + 8) % 1) - 0.5);
    return r > 0.9 ? 0xeab512 : r > 0.76 || wedge > 0.4 || r < 0.08 ? 0xfff6cf : 0xf7d63c;
  };
  for (const [x, y, z, lean, turn] of [[0.29, 0.03, 0.12, -1.1, 0.5], [0.2, 0.035, 0.25, -1.2, 0.1], [0.31, 0.02, -0.03, -1.15, 0.9]]) {
    pieces.push(
      { shape: new RingGeometry(0.0, 0.092, 64, 12), paint: citrus, at: [x, y, z], turn: [lean, turn, 0], gloss: 0.6 },
      { shape: new CylinderGeometry(0.093, 0.093, 0.022, 40).rotateX(Math.PI / 2).translate(0, 0, -0.012), paint: 0xeab512, at: [x, y, z], turn: [lean, turn, 0], gloss: 0.5 },
    );
  }
  for (const [x, z, turn] of [[-0.3, -0.05, 0.4], [-0.26, -0.13, 1.6], [-0.34, -0.12, 2.6], [0.05, 0.31, 0.9]]) {
    pieces.push({ shape: new SphereGeometry(0.05, 16, 8), paint: LEAF, at: [x, 0.03, z], turn: [0.3, turn, 0.3], size: [1.2, 0.2, 0.7], gloss: 0.4 });
  }
  return compose(pieces);
}

/** Rice in a vine leaf, lying along x, with a few grains that got out at the end. */
export function roll(): BufferGeometry {
  const rand = random(6);
  const long = 0.24;
  const leaf = (x: number, y: number, z: number): number => {
    const a = Math.atan2(z, y);
    const side = Math.abs((((x * 7.5 + Math.abs(a - 0.4) * 1.1 + 40) % 1) - 0.5));
    const rib = Math.abs(a - 0.4);
    const shade = blend(0x6d6f30, 0x454b1d, smoothstep(-0.7, 0.9, Math.sin(x * 17 + a) * Math.sin(a * 3 + 1)));
    const lines = Math.max((1 - smoothstep(0.02, 0.1, side)) * 0.55, (1 - smoothstep(0.03, 0.1, rib)) * 0.8);
    return blend(shade, 0x9c9a55, lines);
  };
  const body = new CapsuleGeometry(0.07, long, 14, 72, 48);
  const p = body.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    // the edge of the leaf winds around it, and the ends are tucked in
    const edge = ((a / Math.PI + 1) * 0.5 + y * 1.1 + 4) % 1;
    const end = smoothstep(long * 0.4, long * 0.5 + 0.07, Math.abs(y));
    const k = 1 + 0.13 * edge ** 3 + 0.035 * Math.sin(y * 41 + a * 2) + end * 0.12 * Math.sin(a * 3 + y * 9);
    p.setXYZ(i, x * k, y * (1 - end * 0.16), z * k);
  }
  body.rotateZ(Math.PI / 2);
  body.computeVertexNormals();
  const pieces: Piece[] = [{ shape: body, paint: leaf, gloss: 0.5 }];
  for (let i = 0; i < 13; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 0.034;
    pieces.push({ shape: new CapsuleGeometry(0.0085, 0.022, 4, 8), paint: i % 5 ? 0xf6ecd2 : 0xd9622c, at: [long * 0.5 + 0.05 + rand() * 0.012, Math.cos(a) * r, Math.sin(a) * r], turn: [rand() * 3, rand() * 3, rand() * 3], gloss: 0.4 });
  }
  return compose(pieces);
}

/** Three scoops in a cone. */
export function gelato(): BufferGeometry {
  const rand = random(3);
  const waffle = (x: number, y: number, z: number): number => {
    const a = Math.atan2(z, x) / Math.PI;
    const line = Math.min(Math.abs(((a * 5 + y * 9 + 40) % 1) - 0.5), Math.abs(((a * 5 - y * 9 + 40) % 1) - 0.5));
    return blend(0x8f5220, 0xe0a65b, smoothstep(0.03, 0.17, line));
  };
  const scoop = (y: number, r: number, light: number, dark: number, seed: number): Piece[] => {
    const ball = new SphereGeometry(r, 48, 32);
    const p = ball.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, h, z] = [p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r];
      const a = Math.atan2(z, x);
      const rough = 0.02 * Math.sin(a * 5 + h * 9 + seed) + 0.016 * Math.sin(a * 11 - h * 15 + seed * 2);
      const skirt = 0.15 * Math.exp(-(((h + 0.62) / 0.16) ** 2)) * (1 + 0.45 * Math.sin(a * 8 + seed));
      const k = r * (1 + rough + skirt);
      p.setXYZ(i, x * k, Math.max(h, -0.78) * r, z * k);
    }
    ball.computeVertexNormals();
    return [{ shape: ball, paint: (x, h, z) => blend(light, dark, smoothstep(0.2, 1.1, Math.sin(x * 40 + seed) * Math.sin(h * 37 + z * 29))), at: [0, y, 0], gloss: 0.55 }];
  };
  const pieces: Piece[] = [
    { shape: new CylinderGeometry(0.185, 0.02, 0.56, 120, 56, true), paint: waffle, at: [0, -0.26, 0], gloss: 0.2 },
    { shape: new TorusGeometry(0.183, 0.018, 10, 60), paint: 0xc98a43, at: [0, 0.018, 0], turn: [Math.PI / 2, 0, 0], gloss: 0.2 },
    { shape: new CylinderGeometry(0.17, 0.17, 0.02, 40), paint: 0xe9d7a8, at: [0, 0.0, 0], gloss: 0.3 },
    ...scoop(0.13, 0.195, 0xf6ead0, 0xe2cf9f, 1),
    ...scoop(0.36, 0.178, 0xef8fa8, 0xd45f7f, 3),
    ...scoop(0.565, 0.155, 0xa9cb8c, 0x7da562, 5),
    { shape: new SphereGeometry(0.058, 24, 18), paint: 0xb5122b, at: [0.02, 0.735, 0.02], gloss: 0.88 },
    { shape: new TubeGeometry(new CatmullRomCurve3([new Vector3(0.02, 0.78, 0.02), new Vector3(0.04, 0.85, 0.02), new Vector3(0.1, 0.9, 0.0)]), 16, 0.007, 6), paint: 0x5a7a32, gloss: 0.4 },
    { shape: new CylinderGeometry(0.026, 0.026, 0.36, 18), paint: (x, y, z) => (((Math.atan2(z, x) / Math.PI) + y * 13 + 40) % 1 < 0.42 ? 0x6b3517 : 0xe3b16c), at: [-0.15, 0.62, -0.06], turn: [-0.2, 0, 0.38], gloss: 0.3 },
  ];
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const up = 0.35 + rand() * 1.0;
    pieces.push({ shape: new BoxGeometry(0.02, 0.012, 0.013), paint: [0x5d7f3b, 0xc9dba4][i % 2], at: [Math.cos(a) * Math.sin(up) * 0.157, 0.565 + Math.cos(up) * 0.157, Math.sin(a) * Math.sin(up) * 0.157], turn: [rand() * 3, rand() * 3, rand() * 3], gloss: 0.3 });
  }
  return compose(pieces);
}

/** The handle hangs down, the tines point up. */
export function fork(): BufferGeometry {
  const steel = 0xe3e6ee;
  const spine = new CatmullRomCurve3([
    new Vector3(0, -0.46, 0.012), new Vector3(0, -0.3, 0.02), new Vector3(0, -0.05, 0.0), new Vector3(0, 0.1, -0.016), new Vector3(0, 0.18, -0.02),
  ]);
  const pieces: Piece[] = [
    { shape: new TubeGeometry(spine, 60, 0.0165, 12), paint: steel, size: [1.25, 1, 0.8], gloss: 1 },
    { shape: new SphereGeometry(0.034, 20, 14), paint: steel, at: [0, -0.45, 0.012], size: [0.95, 1.5, 0.45], gloss: 1 },
    { shape: new SphereGeometry(0.068, 28, 18), paint: steel, at: [0, 0.2, -0.02], size: [1, 0.72, 0.26], gloss: 1 },
  ];
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.034;
    pieces.push({ shape: new TubeGeometry(new CatmullRomCurve3([new Vector3(x * 0.9, 0.2, -0.02), new Vector3(x, 0.28, -0.018), new Vector3(x, 0.37, 0.004)]), 14, 0.0085, 8), paint: steel, gloss: 1 });
  }
  return compose(pieces);
}

/** Spaghetti wound around the tines. */
export function twirl(): BufferGeometry {
  const rand = random(9);
  const pieces: Piece[] = [{ shape: new SphereGeometry(0.075, 24, 18), paint: 0xdca63e, size: [1, 1.15, 1], gloss: 0.4 }];
  for (let i = 0; i < 9; i++) {
    const from = rand() * 6.3;
    const lean = (rand() - 0.5) * 0.9;
    const path = Array.from({ length: 26 }, (_, k) => {
      const t = k / 25;
      const a = from + t * Math.PI * 5;
      const h = (t - 0.5) * 0.17;
      const r = 0.098 * Math.sqrt(Math.max(0.12, 1 - (h / 0.115) ** 2)) + 0.006 * Math.sin(k + i);
      return new Vector3(Math.cos(a) * r, h + Math.cos(a) * r * lean * 0.5, Math.sin(a) * r);
    });
    pieces.push({ shape: new TubeGeometry(new CatmullRomCurve3(path), 90, 0.0165, 7), paint: [0xf2cd6c, 0xecc05a, 0xd9622c, 0xf6d880][i % 4], gloss: 0.6 });
  }
  return compose(pieces);
}
