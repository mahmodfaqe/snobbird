import {
  BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, ConeGeometry,
  CylinderGeometry, DoubleSide, Euler, ExtrudeGeometry, Matrix4, Mesh, Quaternion, ShaderMaterial,
  Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, Vector4,
} from 'three';
import { random } from '../../shared/random.ts';
import type { Dish, Kind, Toy } from '../game/rules.ts';
import { linear } from './plumes.ts';
import { STUDIO, vec3 } from './shaders.ts';

const GOLD = 0xe3a93a;

export type Triple = [number, number, number];
type Paint = number | ((x: number, y: number, z: number) => number);

export interface Piece {
  shape: BufferGeometry;
  paint: Paint;
  at?: Triple;
  turn?: Triple;
  size?: Triple;
  /** 0 is felt, 1 is lacquer */
  gloss?: number;
}

/** Joins coloured pieces into one mesh. */
export function compose(pieces: Piece[]): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const tint: number[] = [];
  const gloss: number[] = [];
  const index: number[] = [];
  const p = new Vector3();
  const n = new Vector3();
  const place = new Matrix4();
  for (const piece of pieces) {
    const { shape } = piece;
    const start = position.length / 3;
    place.compose(
      new Vector3(...(piece.at ?? [0, 0, 0])),
      new Quaternion().setFromEuler(new Euler(...(piece.turn ?? [0, 0, 0]), 'YXZ')),
      new Vector3(...(piece.size ?? [1, 1, 1])),
    );
    const bend = place.clone().invert().transpose();
    const from = shape.getAttribute('position');
    const facing = shape.getAttribute('normal');
    for (let i = 0; i < from.count; i++) {
      p.fromBufferAttribute(from, i);
      const colour = typeof piece.paint === 'number' ? piece.paint : piece.paint(p.x, p.y, p.z);
      p.applyMatrix4(place);
      n.fromBufferAttribute(facing, i).transformDirection(bend);
      position.push(p.x, p.y, p.z);
      normal.push(n.x, n.y, n.z);
      tint.push(...linear(colour));
      gloss.push(piece.gloss ?? 0.5);
    }
    const order = shape.getIndex();
    if (order) for (let i = 0; i < order.count; i++) index.push(order.getX(i) + start);
    else for (let i = 0; i < from.count; i++) index.push(i + start);
    shape.dispose();
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('tint', new BufferAttribute(new Float32Array(tint), 3));
  g.setAttribute('gloss', new BufferAttribute(new Float32Array(gloss), 1));
  g.setIndex(index);
  return g;
}

/**
 * Lacquer, rubber or felt in the same studio light as the bird. With a colour for the inside it is food:
 * each bite is a ball, centre and radius, that takes a piece away.
 */
export const toyMaterial = (inside?: number): ShaderMaterial => new ShaderMaterial({
  side: DoubleSide,
  defines: inside === undefined ? {} : { BITTEN: 1 },
  uniforms: {
    uDoom: { value: 0 },
    uGold: { value: 0 },
    uTime: { value: 0 },
    uBite: { value: [0, 1, 2].map(() => new Vector4(0, 0, 0, 0)) },
    uInside: { value: new Vector3(...linear(inside ?? 0)) },
  },
  vertexShader: /* glsl */ `
    attribute vec3 tint;
    attribute float gloss;
    uniform float uDoom;
    uniform float uTime;
    varying vec3 vNormal;
    varying vec3 vWorld;
    varying vec3 vTint;
    varying vec3 vRest;
    varying float vGloss;
    void main() {
      vec3 p = position;
      vRest = position;
      p += sin(vec3(63.0, 71.0, 57.0) * uTime + p.yzx * 11.0) * 0.011 * uDoom;
      vec4 world = modelMatrix * vec4(p, 1.0);
      vWorld = world.xyz;
      vNormal = normalize(mat3(modelMatrix) * normal);
      vTint = tint;
      vGloss = gloss;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uDoom;
    uniform float uGold;
    uniform vec4 uBite[3];
    uniform vec3 uInside;
    varying vec3 vNormal;
    varying vec3 vWorld;
    varying vec3 vTint;
    varying vec3 vRest;
    varying float vGloss;
    ${STUDIO}
    void main() {
      vec3 n = normalize(vNormal);
      // whatever it was made of, now it is solid gold
      vec3 tint = mix(vTint, ${vec3(GOLD)} * (0.75 + 0.7 * dot(vTint, vec3(0.32, 0.5, 0.18))), uGold);
      float shine = max(vGloss, uGold);
      float rim = 1.0;
      #ifdef BITTEN
        for (int i = 0; i < 3; i++) {
          if (uBite[i].w <= 0.0) continue;
          vec2 d = vRest.xy - uBite[i].xy;
          float away = length(d) - uBite[i].w * (1.0 + 0.055 * sin(atan(d.y, d.x) * 13.0));
          if (away < 0.0) discard;
          rim = min(rim, smoothstep(0.0, 0.03, away));
        }
        if (!gl_FrontFacing) {
          float crumb = fract(sin(dot(floor(vRest * 26.0), vec3(12.9, 78.2, 37.7))) * 43758.5);
          tint = uInside * (0.55 + crumb * 0.75);
        }
      #endif
      if (!gl_FrontFacing) n = -n;
      vec3 v = normalize(cameraPosition - vWorld);
      vec3 c = tint * daylight(n, 0.24, 1.0) * 1.12;
      vec3 r = reflect(-v, n);
      float fresnel = 0.045 + 0.6 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
      c += reflection(r, mix(0.75, 0.05, shine)) * fresnel * shine;
      float metal = smoothstep(0.9, 1.0, shine);
      c = mix(c, reflection(r, 0.12) * tint * 1.5 + c * 0.25, metal);
      c += KEY_COLOR * panel(r, KEY, KEY_U, KEY_V, vec2(0.34, 0.3), mix(0.6, 0.1, shine)) * 0.24 * shine;
      float grey = dot(c, vec3(0.32, 0.5, 0.18));
      c = mix(c, vec3(0.72, 0.64, 0.7) * grey * 0.6, uDoom * 0.9) * mix(0.72, 1.0, rim);
      gl_FragColor = vec4(display(c), 1.0);
    }
  `,
});

const CORAL = 0xe9603c;
const CREAM = 0xf7f0dc;
const INK = 0x1d1210;

const slant = (y: number): number => 0.2 - (0.168 * (y + 0.22)) / 0.5;

function cone(): BufferGeometry {
  const band = (y: number, h: number): Piece => ({
    shape: new CylinderGeometry(slant(y + h / 2) + 0.004, slant(y - h / 2) + 0.004, h, 40, 1, true),
    paint: CREAM, at: [0, y, 0], gloss: 0.6,
  });
  return compose([
    { shape: new CylinderGeometry(slant(0.28), slant(-0.22), 0.5, 40), paint: 0xee6326, at: [0, 0.03, 0], gloss: 0.55 },
    { shape: new SphereGeometry(slant(0.28) * 1.02, 24, 12), paint: 0xee6326, at: [0, 0.28, 0], size: [1, 0.6, 1] },
    band(-0.06, 0.1), band(0.12, 0.07),
    { shape: new BoxGeometry(0.5, 0.05, 0.5), paint: 0xd9541c, at: [0, -0.245, 0], gloss: 0.4 },
  ]);
}

function cactus(): BufferGeometry {
  const green = (x: number, _y: number, z: number): number =>
    Math.cos(Math.atan2(z, x) * 9) > 0.15 ? 0x74a548 : 0x4c7a35;
  const limb = (r: number, l: number): BufferGeometry => {
    const g = new CapsuleGeometry(r, l, 10, 54, 8);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.075 * Math.cos(Math.atan2(p.getZ(i), p.getX(i)) * 9);
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const petals: Piece[] = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return {
      shape: new SphereGeometry(0.034, 12, 8), paint: 0xf06a8e,
      at: [Math.cos(a) * 0.036, 0.325, Math.sin(a) * 0.036] as Triple, size: [1, 0.6, 1] as Triple,
    };
  });
  return compose([
    { shape: new CylinderGeometry(0.16, 0.115, 0.2, 36), paint: 0xb9582f, at: [0, -0.2, 0], gloss: 0.3 },
    { shape: new CylinderGeometry(0.18, 0.175, 0.055, 36), paint: 0xc7663a, at: [0, -0.095, 0], gloss: 0.3 },
    { shape: limb(0.112, 0.25), paint: green, at: [0, 0.09, 0], gloss: 0.2 },
    { shape: limb(0.05, 0.09), paint: green, at: [-0.15, 0.06, 0], turn: [0, 0, Math.PI / 2], gloss: 0.2 },
    { shape: limb(0.052, 0.1), paint: green, at: [-0.205, 0.125, 0], gloss: 0.2 },
    { shape: limb(0.046, 0.08), paint: green, at: [0.145, 0.0, 0], turn: [0, 0, Math.PI / 2], gloss: 0.2 },
    { shape: limb(0.048, 0.07), paint: green, at: [0.195, 0.05, 0], gloss: 0.2 },
    ...petals,
    { shape: new SphereGeometry(0.024, 12, 8), paint: 0xf4c843, at: [0, 0.335, 0] },
  ]);
}

function donut(): BufferGeometry {
  const rand = random(12);
  const icing = new TorusGeometry(0.165, 0.108, 24, 90);
  const p = icing.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getY(i), p.getX(i));
    const edge = 0.004 + 0.02 * Math.sin(a * 7) + 0.012 * Math.sin(a * 11 + 1);
    if (p.getZ(i) < edge) {
      const cx = Math.cos(a) * 0.165;
      const cy = Math.sin(a) * 0.165;
      p.setXYZ(i, cx + (p.getX(i) - cx) * 0.86, cy + (p.getY(i) - cy) * 0.86, Math.min(p.getZ(i), edge));
    }
  }
  icing.computeVertexNormals();
  const colours = [0xf7f0dc, 0xf4c843, 0x4fb0a5, 0xe9603c, 0x6b1d3a];
  const sprinkles: Piece[] = Array.from({ length: 46 }, () => {
    const a = rand() * Math.PI * 2;
    const b = (rand() - 0.5) * 1.9;
    const r = 0.165 + Math.sin(b) * 0.11;
    return {
      shape: new CapsuleGeometry(0.0085, 0.028, 4, 8), paint: colours[Math.floor(rand() * colours.length)],
      at: [Math.cos(a) * r, Math.sin(a) * r, Math.cos(b) * 0.11] as Triple,
      turn: [0, 0, rand() * Math.PI] as Triple, gloss: 0.7,
    };
  });
  return compose([
    { shape: new TorusGeometry(0.165, 0.1, 24, 64), paint: 0xd49650, gloss: 0.15 },
    { shape: icing, paint: 0xf08bab, gloss: 0.85 },
    ...sprinkles,
  ]);
}

function duck(): BufferGeometry {
  const yellow = 0xf3c22c;
  return compose([
    { shape: new SphereGeometry(0.24, 40, 28), paint: yellow, at: [-0.02, -0.12, 0], size: [1, 0.72, 0.82], gloss: 0.75 },
    { shape: new ConeGeometry(0.1, 0.2, 24), paint: yellow, at: [-0.235, -0.02, 0], turn: [0, 0, 0.9], size: [1, 1, 0.8], gloss: 0.75 },
    { shape: new SphereGeometry(0.148, 36, 26), paint: yellow, at: [0.1, 0.12, 0], gloss: 0.75 },
    { shape: new SphereGeometry(0.075, 24, 16), paint: 0xee7a24, at: [0.25, 0.1, 0], size: [1.05, 0.34, 0.95], gloss: 0.7 },
    { shape: new SphereGeometry(0.075, 24, 16), paint: 0xdc6516, at: [0.235, 0.072, 0], size: [0.85, 0.28, 0.8], gloss: 0.7 },
    { shape: new SphereGeometry(0.105, 24, 16), paint: 0xe6b11f, at: [-0.05, -0.1, 0.17], size: [1.15, 0.72, 0.4], gloss: 0.75 },
    { shape: new SphereGeometry(0.105, 24, 16), paint: 0xe6b11f, at: [-0.05, -0.1, -0.17], size: [1.15, 0.72, 0.4], gloss: 0.75 },
    ...[1, -1].flatMap((s): Piece[] => [
      { shape: new SphereGeometry(0.027, 16, 12), paint: INK, at: [0.19, 0.17, 0.085 * s], gloss: 0.9 },
      { shape: new SphereGeometry(0.008, 8, 6), paint: 0xffffff, at: [0.208, 0.184, 0.092 * s] },
    ]),
  ]);
}

function clock(): BufferGeometry {
  const flat: Triple = [Math.PI / 2, 0, 0];
  const ticks: Piece[] = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return {
      shape: new BoxGeometry(0.012, i % 3 ? 0.022 : 0.036, 0.01), paint: INK,
      at: [Math.sin(a) * 0.145, Math.cos(a) * 0.145, 0.072] as Triple, turn: [0, 0, -a] as Triple,
    };
  });
  return compose([
    { shape: new CylinderGeometry(0.2, 0.2, 0.11, 56), paint: CORAL, turn: flat, gloss: 0.8 },
    { shape: new TorusGeometry(0.19, 0.022, 14, 56), paint: GOLD, at: [0, 0, 0.055], gloss: 1 },
    { shape: new CylinderGeometry(0.178, 0.178, 0.125, 56), paint: CREAM, turn: flat, gloss: 0.3 },
    ...ticks,
    { shape: new BoxGeometry(0.018, 0.092, 0.01), paint: INK, at: [-0.03, 0.028, 0.076], turn: [0, 0, 0.9] },
    { shape: new BoxGeometry(0.013, 0.128, 0.01), paint: INK, at: [0.03, 0.05, 0.08], turn: [0, 0, -0.55] },
    { shape: new SphereGeometry(0.016, 14, 10), paint: CORAL, at: [0, 0, 0.082] },
    ...[1, -1].flatMap((s): Piece[] => [
      { shape: new SphereGeometry(0.088, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), paint: GOLD, at: [0.115 * s, 0.19, 0], turn: [0, 0, -0.52 * s], gloss: 1 },
      { shape: new CapsuleGeometry(0.018, 0.075, 6, 14), paint: GOLD, at: [0.125 * s, -0.215, 0], turn: [0, 0, 0.5 * s], gloss: 1 },
    ]),
    { shape: new CapsuleGeometry(0.012, 0.07, 6, 12), paint: GOLD, at: [0, 0.235, 0], gloss: 1 },
    { shape: new SphereGeometry(0.026, 16, 12), paint: GOLD, at: [0, 0.285, 0], gloss: 1 },
  ]);
}

function ball(): BufferGeometry {
  const stripes = [CORAL, CREAM, 0xf3c22c, CREAM, 0x3f9f97, CREAM];
  return compose([{
    shape: new SphereGeometry(0.255, 72, 40), gloss: 0.8,
    paint: (x, y, z) => (Math.abs(y) > 0.243 ? CREAM
      : stripes[Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 5.9999)]),
  }]);
}

function sandal(): BufferGeometry {
  const sole = new Shape();
  sole.moveTo(-0.3, 0);
  sole.bezierCurveTo(-0.31, 0.1, -0.18, 0.115, -0.05, 0.088);
  sole.bezierCurveTo(0.08, 0.075, 0.16, 0.14, 0.25, 0.115);
  sole.bezierCurveTo(0.34, 0.08, 0.335, -0.09, 0.22, -0.115);
  sole.bezierCurveTo(0.1, -0.135, 0.04, -0.07, -0.06, -0.082);
  sole.bezierCurveTo(-0.2, -0.105, -0.3, -0.1, -0.3, 0);
  const slab = (depth: number): ExtrudeGeometry => new ExtrudeGeometry(sole, {
    depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 4, curveSegments: 26,
  });
  const strap = (side: number): Piece => ({
    shape: new TubeGeometry(new CatmullRomCurve3([
      new Vector3(0.2, 0, 0.07), new Vector3(0.16, 0.03 * side, 0.145), new Vector3(0.06, 0.085 * side, 0.135),
      new Vector3(-0.05, 0.1 * side, 0.06),
    ]), 30, 0.02, 12), paint: CORAL, size: [1, 1, 1], gloss: 0.7,
  });
  return compose([
    { shape: slab(0.03), paint: 0x2b6f6a, gloss: 0.3 },
    { shape: slab(0.018), paint: 0x57b8ab, at: [0, 0, 0.042], size: [0.985, 0.97, 1], gloss: 0.35 },
    strap(1), strap(-1),
    { shape: new SphereGeometry(0.026, 16, 12), paint: CORAL, at: [0.2, 0, 0.085], gloss: 0.7 },
  ]);
}

function disco(): BufferGeometry {
  const rows = 17;
  const mirrors: Piece[] = [];
  for (let r = 1; r < rows; r++) {
    const down = (r / rows) * Math.PI;
    const many = Math.max(6, Math.round(Math.sin(down) * 34));
    for (let i = 0; i < many; i++) {
      const a = (i / many) * Math.PI * 2;
      const wide = (Math.PI * 2 * Math.sin(down) * 0.235) / many - 0.006;
      mirrors.push({
        shape: new BoxGeometry(wide, 0.037, 0.008), paint: (i * 7 + r * 13) % 9 ? 0xdfe2ee : 0xf6c7d4,
        at: [Math.sin(down) * Math.sin(a) * 0.233, Math.cos(down) * 0.233, Math.sin(down) * Math.cos(a) * 0.233],
        turn: [down - Math.PI / 2, a, 0], gloss: 1,
      });
    }
  }
  return compose([
    { shape: new SphereGeometry(0.228, 32, 22), paint: 0x3a3038, gloss: 0.4 },
    ...mirrors,
    { shape: new CylinderGeometry(0.03, 0.045, 0.045, 20), paint: GOLD, at: [0, 0.25, 0], gloss: 1 },
    { shape: new TorusGeometry(0.026, 0.008, 10, 24), paint: GOLD, at: [0, 0.29, 0], gloss: 1 },
  ]);
}

export function heart(): BufferGeometry {
  const s = new Shape();
  s.moveTo(0, -0.2);
  s.bezierCurveTo(-0.06, -0.13, -0.225, -0.04, -0.225, 0.08);
  s.bezierCurveTo(-0.225, 0.2, -0.05, 0.22, 0, 0.1);
  s.bezierCurveTo(0.05, 0.22, 0.225, 0.2, 0.225, 0.08);
  s.bezierCurveTo(0.225, -0.04, 0.06, -0.13, 0, -0.2);
  const g = new ExtrudeGeometry(s, {
    depth: 0.05, bevelEnabled: true, bevelSize: 0.045, bevelThickness: 0.06, bevelSegments: 9, curveSegments: 26,
  });
  g.translate(0, 0, -0.025);
  g.computeVertexNormals();
  return compose([{ shape: g, paint: 0xf0486e, gloss: 0.9 }]);
}

function mirror(): BufferGeometry {
  const flat: Triple = [Math.PI / 2, 0, 0];
  const glint = (x: number, y: number, long: number): Piece => ({
    shape: new BoxGeometry(0.018, long, 0.004), paint: 0xffffff, at: [x, y, 0.016], turn: [0, 0, -0.7], gloss: 0.2,
  });
  return compose([
    { shape: new TorusGeometry(0.19, 0.03, 18, 72), paint: GOLD, at: [0, 0.1, 0], size: [0.88, 1.04, 1], gloss: 1 },
    { shape: new CylinderGeometry(0.19, 0.19, 0.024, 64), paint: 0xcfe0ea, at: [0, 0.1, 0], turn: flat, size: [0.88, 1, 1.04], gloss: 0.9 },
    glint(-0.05, 0.15, 0.13), glint(-0.01, 0.13, 0.07),
    { shape: new SphereGeometry(0.036, 20, 14), paint: 0xf0486e, at: [0, 0.325, 0], gloss: 0.9 },
    { shape: new CapsuleGeometry(0.032, 0.17, 8, 20), paint: GOLD, at: [0, -0.23, 0], gloss: 1 },
    { shape: new SphereGeometry(0.042, 20, 14), paint: GOLD, at: [0, -0.35, 0], gloss: 1 },
  ]);
}

/** Everything but the food, which has models of its own in food.ts. */
type Thing = Exclude<Kind, Dish>;

const MAKERS: Record<Thing, () => BufferGeometry> = { cone, cactus, donut, duck, clock, ball, sandal, disco, heart, mirror };

/** How each toy is turned when it is shown to the viewer. */
export const STANCE: Record<Toy | 'mirror', Triple> = {
  mirror: [0.08, 0.3, -0.4],
  cone: [0.28, 0.5, 0], cactus: [0.2, 0.2, 0], donut: [-0.35, 0.4, 0], duck: [0.2, -0.7, 0],
  clock: [0.1, -0.35, 0.08], ball: [0.35, 0.4, 0.3], sandal: [-0.75, 0.3, 0.5], disco: [0.25, 0.2, 0],
};

const made = new Map<string, BufferGeometry>();

export function createToy(kind: Thing): Mesh<BufferGeometry, ShaderMaterial> {
  let geometry = made.get(kind);
  if (!geometry) {
    geometry = MAKERS[kind]();
    made.set(kind, geometry);
  }
  const mesh = new Mesh(geometry, toyMaterial());
  mesh.frustumCulled = false;
  return mesh;
}
