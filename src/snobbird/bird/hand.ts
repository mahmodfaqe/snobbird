import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute, Mesh, ShaderMaterial } from 'three';
import { random } from '../../shared/random.ts';
import { ribbons, type Uniforms } from './body.ts';
import type { Strands } from './fur.ts';
import { SHELTER } from './knit.ts';
import type { ArmPose } from './pose.ts';
import { clamp, mix, smoothstep } from './sdf.ts';
import { STRAND, STUDIO } from './shaders.ts';

/**
 * A wing that serves as a hand: four long feathers and a short one stand for the fingers. The wrist is the
 * origin, y points along the fingers, z out of the back of the hand and x to the thumb.
 */
interface Finger { x: number; y: number; z: number; fan: number; long: number; half: number }

const FINGERS: Finger[] = [
  { x: 0.1, y: 0.225, z: 0.0, fan: 0.1, long: 0.43, half: 0.071 },
  { x: 0.034, y: 0.255, z: 0.014, fan: 0.02, long: 0.5, half: 0.075 },
  { x: -0.036, y: 0.24, z: 0.006, fan: -0.07, long: 0.45, half: 0.072 },
  { x: -0.1, y: 0.2, z: -0.008, fan: -0.17, long: 0.36, half: 0.064 },
  { x: 0.105, y: 0.06, z: -0.03, fan: 0.6, long: 0.31, half: 0.056 },
];
const PALM = { y: 0.12, rx: 0.14, ry: 0.205, rz: 0.082 };
/** How much of the spread each finger takes. */
const SPREAD = [0.16, 0.05, -0.09, -0.22, 0.25];
/** The feather that wears a ring, and how far from its base. */
const LONGEST = 1;
const RING = 0.1;
/** Radians from straight to a fist. */
const FIST = 2.7;

/** Half the width and half the thickness of a feather, s from 0 at its base to 1 at its tip. */
const wide = (f: Finger, s: number): number =>
  f.half * mix(0.7, 1, smoothstep(0, 0.55, s)) * Math.sqrt(Math.max(0, 1 - clamp((s - 0.5) / 0.5, 0, 1) ** 2));
const thick = (f: Finger, s: number): number => wide(f, s) * mix(0.6, 0.26, s);

/** Lays a point of a straight feather onto the bent one. */
const CROOK = /* glsl */ `
/** place of the base, then the angle in the plane of the hand; the last one is the palm itself */
uniform vec4 uSeat[6];
/** radians per unit of length */
uniform float uBend[6];

vec3 fanned(vec3 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(c * v.x + s * v.y, c * v.y - s * v.x, v.z);
}
void crook(inout vec3 p, inout vec3 n, inout vec3 t, float digit) {
  int i = int(digit + 0.5);
  if (i == 5) return;
  float k = uBend[i];
  float a = k * max(p.y, 0.0);
  vec2 way = vec2(cos(a), -sin(a));
  vec2 up = vec2(sin(a), cos(a));
  vec2 line = abs(k) < 0.02 ? vec2(max(p.y, 0.0), 0.0) : vec2(sin(a), cos(a) - 1.0) / k;
  line += way * min(p.y, 0.0) + up * p.z;
  vec4 seat = uSeat[i];
  p = seat.xyz + fanned(vec3(p.x, line), seat.w);
  n = fanned(vec3(n.x, way * n.y + up * n.z), seat.w);
  t = fanned(vec3(t.x, way * t.y + up * t.z), seat.w);
}
`;

const COLOUR = /* glsl */ `
uniform vec3 uDown;
uniform vec3 uDownCool;
uniform vec3 uDownNeck;
/** along runs from 0 at the wrist to 1 at the tips */
vec3 vane(float along) {
  vec3 c = mix(uDownNeck, uDown, smoothstep(0.0, 0.4, along));
  return mix(c, uDownCool * 0.5, smoothstep(0.72, 1.0, along) * 0.85);
}
`;

/** The solid core under the barbs, all feathers and the palm in one mesh. */
function core(): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const digit: number[] = [];
  const index: number[] = [];
  const around = 12;
  const sheet = (rows: number, which: number, at: (s: number, a: number) => [number, number, number]): void => {
    const start = position.length / 3;
    const e = 1e-3;
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= around; c++) {
        const s = r / rows;
        const a = (c / around) * Math.PI * 2;
        const p = at(s, a);
        const [u0, u1] = [at(s, a - e), at(s, a + e)];
        const [v0, v1] = [at(Math.max(0, s - e), a), at(Math.min(1, s + e), a)];
        const u = u1.map((v, k) => v - u0[k]);
        const v = v1.map((w, k) => w - v0[k]);
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const l = Math.hypot(...n) || 1;
        position.push(...p);
        normal.push(n[0] / l, n[1] / l, n[2] / l);
        digit.push(which, which === 5 ? 0.25 * s : 0.3 + 0.7 * s);
        if (r < rows && c < around) {
          const i = start + r * (around + 1) + c;
          const j = i + around + 1;
          index.push(i, i + 1, j, j, i + 1, j + 1);
        }
      }
    }
  };
  FINGERS.forEach((f, i) => {
    sheet(18, i, (s, a) => {
      const at = Math.min(0.9995, s * 1.12 - 0.12);
      const body = Math.max(0, at);
      return [Math.sin(a) * wide(f, body), at * f.long, Math.cos(a) * thick(f, body)];
    });
  });
  sheet(14, 5, (s, a) => {
    const b = (0.02 + s * 0.96) * Math.PI;
    return [Math.sin(a) * Math.sin(b) * PALM.rx, PALM.y - Math.cos(b) * PALM.ry, Math.cos(a) * Math.sin(b) * PALM.rz];
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('digit', new Float32BufferAttribute(digit, 2));
  g.setIndex(index);
  return g;
}

/** Barbs on both faces of every feather, a shaft down its middle, and down on the palm and the wrist. thin leaves some out. */
function barbs(thin: number): BufferGeometry {
  const rand = random(31);
  const root: number[] = [];
  const reach: number[] = [];
  const curl: number[] = [];
  const face: number[] = [];
  const look: number[] = [];
  const digit: number[] = [];
  const add = (which: number, along: number, p: number[], d: number[], c: number[], n: number[], open: number, width: number, shade: number): void => {
    root.push(...p);
    reach.push(...d);
    curl.push(...c);
    face.push(...n);
    look.push(open, width, shade, 0);
    digit.push(which, along);
  };
  FINGERS.forEach((f, i) => {
    for (const up of [1, -1]) {
      const many = Math.round((up > 0 ? 420 : 240) * thin);
      for (let k = 0; k < many; k++) {
        const s = ((k + rand()) / many) * 0.97;
        const side = k % 2 ? 1 : -1;
        const w = wide(f, s);
        const u = rand() * 0.62;
        const x = side * u * w;
        const bow = Math.sqrt(1 - u * u);
        const z = up * thick(f, s) * bow;
        const a = mix(0.3, 0.52, rand()) * mix(1, 0.3, smoothstep(0.7, 1, s));
        const long = mix(0.09, 0.14, rand()) * mix(1.05, 0.6, s) * (f.long / 0.45);
        const n = [side * u * 0.55, 0, up * bow];
        add(i, 0.3 + 0.7 * s, [x, s * f.long, z], [
          Math.sin(a) * side * long, Math.cos(a) * long, up * 0.05 * long,
        ], [
          -side * 0.18 * long, 0.12 * long, -up * mix(0.1, 0.24, rand()) * long,
        ], n, mix(0.72, 1, s), mix(0.0032, 0.0052, rand()) / thin, clamp(0.5 + (rand() - 0.5) * 0.6 + 0.16 * Math.sin(s * 60), 0, 1));
      }
      for (let k = 0; k < 5; k++) {
        const s = k * 0.19;
        const z = up * (thick(f, s) + 0.003);
        const next = up * (thick(f, s + 0.2) + 0.003);
        add(i, 0.42, [0, s * f.long, z], [0, 0.2 * f.long, next - z], [0, 0, 0], [0, 0, up], 1, mix(0.0078, 0.0035, s), 0.9);
      }
    }
  });
  const covers = Math.round(1500 * thin);
  for (let k = 0; k < covers; k++) {
    // none at the upper end, which is hidden between the fingers
    const b = Math.acos(1 - 1.72 * ((k + rand()) / covers));
    const a = rand() * Math.PI * 2;
    const n = [Math.sin(a) * Math.sin(b) / PALM.rx, -Math.cos(b) / PALM.ry, Math.cos(a) * Math.sin(b) / PALM.rz];
    const l = Math.hypot(...n);
    n.forEach((v, j) => { n[j] = v / l; });
    const p = [Math.sin(a) * Math.sin(b) * PALM.rx, PALM.y - Math.cos(b) * PALM.ry, Math.cos(a) * Math.sin(b) * PALM.rz];
    const g = [p[0] * 0.9, 1, 0.1 * n[2]];
    const d = g[0] * n[0] + g[1] * n[1] + g[2] * n[2];
    const lay = g.map((v, j) => v - n[j] * d * 0.8);
    const m = Math.hypot(...lay) || 1;
    const long = mix(0.08, 0.15, rand());
    const lift = mix(0.1, 0.24, rand());
    add(5, clamp((p[1] + 0.05) / 0.4, 0, 0.5), p, lay.map((v, j) => (v / m + n[j] * lift + (rand() - 0.5) * 0.35) * long),
      n.map((v, j) => (-v * 0.24 + (rand() - 0.5) * 0.2 + (j === 1 ? 0.1 : 0)) * long), n, mix(0.8, 1, rand()),
      mix(0.0026, 0.0044, rand()) / thin, rand());
  }
  const strands: Strands = {
    count: root.length / 3,
    root: new Float32Array(root),
    reach: new Float32Array(reach),
    curl: new Float32Array(curl),
    normal: new Float32Array(face),
    look: new Float32Array(look),
  };
  const g = ribbons(strands);
  g.setAttribute('digit', new InstancedBufferAttribute(new Float32Array(digit), 2));
  return g;
}

const flesh = (uniforms: Uniforms): ShaderMaterial => new ShaderMaterial({
  uniforms,
  side: DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec2 digit;
    uniform float uOwn;
    varying vec3 vNormal;
    varying vec3 vColor;
    varying vec2 vLit;
    ${STUDIO}
    ${SHELTER}
    ${CROOK}
    ${COLOUR}
    void main() {
      vec3 p = position;
      vec3 n = normal;
      vec3 t = vec3(0.0);
      crook(p, n, t, digit.x);
      vNormal = normalize(mat3(modelMatrix) * n);
      vec4 world = modelMatrix * vec4(p, 1.0);
      vLit = shelterFrom(world.xyz, vNormal, uOwn);
      vColor = vane(digit.y) * 0.9;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vColor;
    varying vec2 vLit;
    ${STUDIO}
    void main() {
      gl_FragColor = vec4(display(vColor * daylight(normalize(vNormal), 0.2, vLit.x, vLit.y)), 1.0);
    }
  `,
});

const plume = (uniforms: Uniforms): ShaderMaterial => new ShaderMaterial({
  uniforms,
  side: DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec3 root;
    attribute vec3 reach;
    attribute vec3 curl;
    attribute vec3 face;
    attribute vec4 look;
    attribute vec2 digit;
    uniform float uOwn;
    uniform float uThin;
    varying vec3 vColor;
    ${STUDIO}
    ${SHELTER}
    ${CROOK}
    ${COLOUR}
    ${STRAND}
    void main() {
      float t = position.y;
      vec3 p = root + reach * t + curl * t * t;
      vec3 tangent = reach + 2.0 * curl * t;
      vec3 n = face;
      crook(p, n, tangent, digit.x);
      tangent = normalize(mat3(modelMatrix) * tangent);
      n = normalize(mat3(modelMatrix) * n);
      vec4 world = modelMatrix * vec4(p, 1.0);
      vec3 v = normalize(cameraPosition - world.xyz);
      vec3 side = normalize(cross(tangent, v) + vec3(1e-5));
      world.xyz += side * position.x * look.y * mix(1.0, uThin, 0.6) * (1.0 - t * 0.6);
      vec2 lit = shelterFrom(world.xyz, n, uOwn);
      vColor = display(strand(vane(digit.y + 0.1 * t), look.z, n, tangent, v, mix(0.3, 1.0, t), look.x * lit.x, lit.y));
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vColor;
    void main() {
      gl_FragColor = vec4(vColor, 1.0);
    }
  `,
});

export interface Hand {
  group: Group;
  /** the place of a ring on the longest feather: y runs along it, z out of the back of the hand */
  finger: Group;
  set(bend: ArmPose['bend'], fan: number): void;
}

let shapes: { core: BufferGeometry; barbs: BufferGeometry } | null = null;

export function createHand(own: number, shared: Uniforms, thin: number): Hand {
  shapes ??= { core: core(), barbs: barbs(thin) };
  const seat = [...FINGERS.flatMap((f) => [f.x, f.y, f.z, f.fan]), 0, 0, 0, 0];
  const crooked = new Array<number>(6).fill(0);
  const uniforms: Uniforms = { ...shared, uOwn: { value: own }, uSeat: { value: seat }, uBend: { value: crooked } };
  const group = new Group();
  group.matrixAutoUpdate = false;
  for (const [shape, material] of [[shapes.core, flesh(uniforms)], [shapes.barbs, plume(uniforms)]] as const) {
    const mesh = new Mesh(shape, material);
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  const finger = new Group();
  finger.rotation.order = 'ZXY';
  group.add(finger);
  return {
    group,
    finger,
    set(bend, fan) {
      FINGERS.forEach((f, i) => {
        crooked[i] = (0.22 + bend[i] * FIST) / f.long;
        seat[i * 4 + 3] = f.fan + SPREAD[i] * fan;
      });
      // the same bend as in the shader, at one place of one feather
      const { x, y, z } = FINGERS[LONGEST];
      const [k, turned] = [crooked[LONGEST], seat[LONGEST * 4 + 3]];
      const a = k * RING;
      const ahead = Math.sin(a) / k;
      finger.position.set(x + Math.sin(turned) * ahead, y + Math.cos(turned) * ahead, z + (Math.cos(a) - 1) / k);
      finger.rotation.set(-a, 0, -turned);
    },
  };
}
