import {
  BoxGeometry, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, ExtrudeGeometry,
  Float32BufferAttribute, LatheGeometry, Mesh, ShaderMaterial, Shape, SphereGeometry, TorusGeometry,
  TubeGeometry, Vector2, Vector3,
} from 'three';
import { random } from '../../shared/random.ts';
import type { Dish } from '../game/rules.ts';
import { mix, smoothstep } from './sdf.ts';
import { STUDIO, vec3 } from './shaders.ts';
import { compose, toyMaterial, type Piece, type Triple } from './toys.ts';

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
function pizza(): BufferGeometry {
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
function shawarma(): BufferGeometry {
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
function bowl(): BufferGeometry {
  const profile = [[0, -0.2], [0.17, -0.2], [0.19, -0.185], [0.19, -0.165], [0.3, -0.11], [0.41, 0.0], [0.455, 0.1], [0.468, 0.106], [0.44, 0.1], [0.39, 0.0], [0.28, -0.09], [0, -0.12]]
    .map(([x, y]) => new Vector2(x, y));
  return compose([
    { shape: new LatheGeometry(profile, 72), paint: CREAM, gloss: 0.85 },
    { shape: new TorusGeometry(0.42, 0.012, 10, 72), paint: 0xe9603c, at: [0, 0.035, 0], turn: [Math.PI / 2, 0, 0], gloss: 0.7 },
  ]);
}

function spaghetti(): BufferGeometry {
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

/** Strands that hang out of the bill, uLong units down, and swing while they are pulled in. */
export function noodles(): Mesh<BufferGeometry, ShaderMaterial> {
  const strands = 7;
  const along = 30;
  const around = 6;
  const place: number[] = [];
  const index: number[] = [];
  for (let s = 0; s < strands; s++) {
    const base = place.length / 3;
    for (let i = 0; i <= along; i++) {
      for (let j = 0; j < around; j++) place.push(s, i / along, (j / around) * Math.PI * 2);
    }
    for (let i = 0; i < along; i++) {
      for (let j = 0; j < around; j++) {
        const a = base + i * around + j;
        const b = base + i * around + ((j + 1) % around);
        index.push(a, a + around, b, b, a + around, b + around);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(place, 3));
  g.setIndex(index);
  const mesh = new Mesh(g, new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uLong: { value: 0 }, uTime: { value: 0 }, uSwing: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float uLong;
      uniform float uTime;
      uniform float uSwing;
      varying vec3 vNormal;
      varying vec3 vWorld;
      varying float vAt;
      void main() {
        float s = position.x;
        float t = position.y;
        float own = fract(sin(s * 12.9898) * 43758.5453);
        float far = t * uLong * (0.72 + 0.4 * own);
        vec3 p = vec3((s - 3.0) * 0.03, -far, own * 0.05);
        float wild = uSwing * far;
        p.x += sin(far * 7.0 - uTime * (15.0 + own * 6.0) + s * 1.9) * 0.16 * wild + (s - 3.0) * 0.014 * far;
        p.z += cos(far * 6.0 - uTime * (13.0 + own * 5.0) + s) * 0.1 * wild;
        vec3 n = vec3(cos(position.z), 0.0, sin(position.z));
        p += n * 0.0185 * step(0.001, uLong);
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        vNormal = mat3(modelMatrix) * n;
        vAt = t;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorld;
      varying float vAt;
      ${STUDIO}
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(cameraPosition - vWorld);
        vec3 tint = mix(${vec3(0xf2cd6c)}, ${vec3(0xd9622c)}, smoothstep(0.35, 1.0, vAt) * 0.75);
        vec3 c = tint * daylight(n, 0.35, 1.0) * 1.18;
        c += KEY_COLOR * panel(reflect(-v, n), KEY, KEY_U, KEY_V, vec2(0.4, 0.4), 0.3) * 0.16;
        gl_FragColor = vec4(display(c), 1.0);
      }
    `,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

export type Edible = Mesh<BufferGeometry, ShaderMaterial>;

const made = new Map<string, BufferGeometry>();

function shaped(name: string, make: () => BufferGeometry, material: ShaderMaterial): Edible {
  let geometry = made.get(name);
  if (!geometry) made.set(name, geometry = make());
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

/** A dish as it is carried in. Pasta comes as a bowl with the spaghetti as its child. */
export function createDish(dish: Dish): Edible {
  if (dish === 'pizza') return shaped('pizza', pizza, toyMaterial(0xe9b04a));
  if (dish === 'shawarma') return shaped('shawarma', shawarma, toyMaterial(0x9a5226));
  const plate = shaped('bowl', bowl, toyMaterial(0xd9a03a));
  plate.add(shaped('spaghetti', spaghetti, plate.material));
  return plate;
}

/** How each dish is turned towards the viewer. */
export const SERVED: Record<Dish, Triple> = { pasta: [0.62, 0, 0], shawarma: [0.42, 0.5, -0.32], pizza: [-0.42, 0.16, 0.06] };

/** What flies about when it is eaten. */
export const CRUMBS: Record<Dish, number[]> = {
  pasta: [0xd63a22, 0xb52a18, 0xf2cd6c], shawarma: [0x8a4420, 0x8cc04a, 0xfbf6e6, 0xe7c08a], pizza: [0xf3bf52, 0xc4833c, 0xa92a1c],
};
