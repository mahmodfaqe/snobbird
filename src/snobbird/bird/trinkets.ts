import {
  BufferGeometry, CapsuleGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry,
  Float32BufferAttribute, IcosahedronGeometry, Mesh, OctahedronGeometry, ShaderMaterial, Shape, SphereGeometry,
  TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { along, hanging, laid, place, shade, thread, type Line, type Surface } from './jewels.ts';
import { mix } from './sdf.ts';
import { STUDIO, vec3 } from './shaders.ts';
import { chest } from './sweater.ts';
import { compose, type Piece, type Triple } from './toys.ts';
import { TROVE, type Slot, type Trinket } from '../trove.ts';

/** What a piece is made of. Up to 1 the number means what it means for the toys, from felt to metal. */
const METAL = 1;
export const PEARL = 2;
const GEM = 3;
/** glass that shows every colour, a different one from each side */
const AURORA = 4;
const LAMP = 5;
export const SATIN = 6;
const MOON = 7;

const GOLD = 0xe3a93a;
const ROSE_GOLD = 0xd99a6c;
const SILVER = 0xdfe4ec;
const OLD_SILVER = 0xa3a1a6;
const WHITE = 0xf8f1e6;

const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** seconds, for everything that twinkles */
const clock = { value: 0 };
export function twinkle(): void {
  if (!still) clock.value = (performance.now() / 1000) % 600;
}

/** Metal, pearls, stones and satin in the same studio light as the bird. */
export const trinketMaterial = (): ShaderMaterial => new ShaderMaterial({
  side: DoubleSide,
  uniforms: { uTime: clock, uLit: { value: 0.35 } },
  vertexShader: /* glsl */ `
    attribute vec3 tint;
    attribute float gloss;
    varying vec3 vNormal;
    varying vec3 vWorld;
    varying vec3 vTint;
    varying vec3 vRest;
    varying float vGloss;
    void main() {
      vRest = position;
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      vNormal = normalize(mat3(modelMatrix) * normal);
      vTint = tint;
      vGloss = gloss;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uLit;
    varying vec3 vNormal;
    varying vec3 vWorld;
    varying vec3 vTint;
    varying vec3 vRest;
    varying float vGloss;
    ${STUDIO}
    float chance(vec3 p) {
      return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    }
    /** a stone: every facet throws the light panels somewhere else */
    vec3 stone(vec3 tint, vec3 v) {
      vec3 f = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
      if (dot(f, v) < 0.0) f = -f;
      vec3 inside = refract(-v, f, 0.62);
      vec3 floor_ = normalize(vec3(sin(f.x * 9.0 + vRest.y * 14.0), cos(f.y * 8.0 + vRest.x * 13.0), 0.8));
      vec3 back = reflect(inside, floor_);
      vec3 c = tint * (0.34 + reflection(back, 0.3) * 0.95);
      c += reflection(reflect(-v, f), 0.05) * (0.12 + 0.8 * pow(1.0 - max(dot(f, v), 0.0), 3.0));
      float own = chance(floor(vRest * 60.0) + floor(f * 3.0));
      float flash = pow(max(0.0, sin(uTime * 1.6 + own * 50.0)), 30.0) * step(0.5, own);
      return c + KEY_COLOR * flash * 1.8;
    }
    void main() {
      vec3 n = normalize(vNormal);
      if (!gl_FrontFacing) n = -n;
      vec3 v = normalize(cameraPosition - vWorld);
      vec3 r = reflect(-v, n);
      float edge = 1.0 - max(dot(n, v), 0.0);
      vec3 c;
      if (vGloss < 1.5) {
        c = vTint * daylight(n, 0.24, 1.0) * 1.12;
        c += reflection(r, mix(0.75, 0.05, vGloss)) * (0.045 + 0.6 * pow(edge, 4.0)) * vGloss;
        c = mix(c, reflection(r, 0.12) * vTint * 1.5 + c * 0.25, smoothstep(0.9, 1.0, vGloss));
        c += KEY_COLOR * panel(r, KEY, KEY_U, KEY_V, vec2(0.34, 0.3), mix(0.6, 0.1, vGloss)) * 0.24 * vGloss;
      } else if (vGloss < 2.5) {
        // mother of pearl is a little pink on one side and a little green on the other
        vec3 lustre = 1.0 + 0.09 * cos(vec3(0.0, 2.1, 4.2) + edge * 5.0 + n.y * 2.0);
        c = vTint * lustre * daylight(n, 0.4, 1.0) * 1.1;
        c += reflection(r, 0.35) * (0.05 + 0.4 * pow(edge, 3.0)) * 0.8;
        c += KEY_COLOR * panel(r, KEY, KEY_U, KEY_V, vec2(0.2, 0.18), 0.16) * 0.42;
      } else if (vGloss < 3.5) {
        c = stone(vTint, v);
      } else if (vGloss < 4.5) {
        vec3 f = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        vec3 all = 0.55 + 0.45 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + abs(dot(f, v)) * 1.4 + vRest.x * 5.0 + vRest.y * 3.0));
        c = stone(mix(vTint, all, 0.7) * 1.15, v);
      } else if (vGloss < 5.5) {
        c = vTint * (0.8 + 2.6 * uLit * (0.86 + 0.14 * sin(uTime * 2.3))) * (0.7 + 0.5 * max(dot(n, v), 0.0));
      } else if (vGloss < 6.5) {
        float sheen = pow(max(dot(n, normalize(KEY + v)), 0.0), 5.0);
        c = vTint * daylight(n, 0.42, 1.0) * 1.12 + mix(vTint, vec3(1.0), 0.6) * (sheen * 0.4 + edge * edge * 0.16);
      } else {
        // the light inside a moonstone wanders
        vec3 drift = normalize(vec3(0.4 * sin(uTime * 0.7), 0.28, 1.0));
        float glow = pow(max(dot(n, drift), 0.0), 6.0);
        c = mix(vTint * 0.55, ${vec3(0x9cc4ff)}, glow * 0.85) * (0.45 + 0.6 * daylight(n, 0.5, 1.0));
        c += reflection(r, 0.06) * (0.06 + 0.75 * pow(edge, 3.0));
      }
      gl_FragColor = vec4(display(c), 1.0);
    }
  `,
});

type Path = Triple[];

const wire = (points: Path, thick: number, paint: number, gloss = METAL, closed = false, steps = points.length * 7): Piece => ({
  shape: new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed), steps, thick, 6, closed), paint, gloss,
});
const bead = (r: number, at: Triple, paint: number, gloss: number, size?: Triple): Piece => ({
  shape: new SphereGeometry(r, r > 0.04 ? 26 : 14, r > 0.04 ? 18 : 10), at, paint, gloss, size,
});
const gem = (r: number, at: Triple, paint: number, gloss = GEM, turn?: Triple): Piece => ({
  shape: new IcosahedronGeometry(r, 0), at, paint, gloss, turn,
});
const loop = (r: number, thick: number, at: Triple, paint: number, turn: Triple = [0, 0, 0], size?: Triple): Piece => ({
  shape: new TorusGeometry(r, thick, 8, Math.max(16, Math.round(r * 220))), at, turn, paint, size, gloss: METAL,
});

/** A ring of rope around the y axis: strands that run around it many times. */
function rope(r: number, thick: number, twists: number, deep = 0.3): BufferGeometry {
  const g = new TorusGeometry(r, thick, 8, twists * 5);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(y, x);
    const [cx, cy] = [Math.cos(a) * r, Math.sin(a) * r];
    const b = Math.atan2(z, Math.hypot(x, y) - r);
    const k = 1 + deep * Math.cos(a * twists + b * 2);
    p.setXYZ(i, cx + (x - cx) * k, cy + (y - cy) * k, z * k);
  }
  g.computeVertexNormals();
  return g.rotateX(Math.PI / 2);
}

/** Points spread evenly over a ball, from its top down to so much of its height. */
const spread = (many: number, down = 2): Vector3[] => Array.from({ length: many }, (_, i) => {
  const y = 1 - ((i + 0.5) / many) * down;
  const a = i * 2.39996;
  const r = Math.sqrt(1 - y * y);
  return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
});

/* What hangs from an ear begins at its hook. */

/** A little cage of gold wire with a lamp in it, and tassels of coral and pearls. */
function lantern(): Piece[] {
  const middle = -0.27;
  const cage = (a: number, k: number): Triple => {
    const y = 1 - 2 * k;
    const r = 0.034 + 0.082 * Math.sqrt(Math.max(0, 1 - y * y));
    return [Math.sin(a) * r, middle + y * 0.128, Math.cos(a) * r];
  };
  const pieces: Piece[] = [
    loop(0.022, 0.006, [0, -0.018, 0], GOLD), bead(0.04, [0, -0.075, 0], 0xb0162b, 0.92),
    { shape: new ConeGeometry(0.05, 0.04, 20, 1, true), at: [0, -0.125, 0], paint: GOLD, gloss: METAL },
    { shape: new SphereGeometry(0.078, 24, 18), at: [0, middle, 0], size: [1, 1.3, 1], paint: 0xffb12a, gloss: LAMP },
    loop(0.04, 0.008, [0, middle - 0.13, 0], GOLD, [Math.PI / 2, 0, 0]),
  ];
  for (let i = 0; i < 9; i++) {
    for (const way of [1, -1]) {
      pieces.push(wire(Array.from({ length: 8 }, (_, k) => cage((i / 9) * Math.PI * 2 + way * (k / 7) * 2.2, k / 7)), 0.0052, GOLD, METAL, false, 22));
    }
  }
  [[0.4, 0.42, 0x3c8a46], [2.6, 0.6, 0xd9587c], [4.4, 0.36, 0x3c8a46], [5.6, 0.62, 0xd9587c]].forEach(([a, k, paint]) => {
    const [x, y, z] = cage(a, k);
    pieces.push({ shape: new SphereGeometry(0.02, 12, 8), at: [x * 1.06, y, z * 1.06], turn: [0, a, 0.6], size: [1.3, 0.7, 0.45], paint, gloss: 0.9 });
  });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const [x, z] = [Math.sin(a) * 0.042, Math.cos(a) * 0.042];
    let y = middle - 0.152;
    for (let k = 0; k < 8; k++) {
      const r = k < 3 ? 0.0195 : 0.0145;
      y -= r * 1.05;
      pieces.push(bead(r, [x * (1 + k * 0.05), y, z * (1 + k * 0.05)], k < 3 ? 0xa81a2e : WHITE, k < 3 ? 0.92 : PEARL));
      y -= r * 1.05;
    }
  }
  return pieces;
}

/** A thin hoop with cuts that catch the light. */
const hoop = (): Piece[] => [
  loop(0.014, 0.005, [0, -0.012, 0], GOLD, [0, Math.PI / 2, 0]),
  { shape: rope(0.168, 0.0125, 44, 0.24).rotateX(Math.PI / 2), at: [0, -0.19, 0], paint: 0xf0bd52, gloss: METAL },
];

/** Three small silver doilies, one below the other. */
function lace(): Piece[] {
  const pieces: Piece[] = [loop(0.014, 0.0045, [0, -0.012, 0], SILVER)];
  [[-0.094, 0.064], [-0.232, 0.07], [-0.376, 0.07]].forEach(([y, r], n) => {
    const z = 0.006 * n;
    pieces.push(
      loop(r, 0.0052, [0, y, z], SILVER), loop(r * 0.52, 0.0042, [0, y, z], SILVER), loop(r * 0.2, 0.004, [0, y, z], SILVER),
      loop(0.009, 0.0035, [0, y + r + 0.006, z], SILVER, [0, Math.PI / 2, 0]),
    );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const [x, up] = [Math.sin(a), Math.cos(a)];
      pieces.push(
        loop(r * 0.19, 0.0034, [x * r * 0.77, y + up * r * 0.77, z], SILVER),
        { shape: new CylinderGeometry(0.0028, 0.0028, r * 0.34, 5), at: [x * r * 0.36, y + up * r * 0.36, z], turn: [0, 0, -a], paint: SILVER, gloss: METAL },
      );
      if (i % 2) pieces.push(bead(0.006, [x * r * 1.09, y + up * r * 1.09, z], SILVER, METAL));
    }
  });
  return pieces;
}

/** Beads of dark steel close together. Somebody's coat may be missing it. */
function button(): Piece[] {
  const y = -0.07;
  const pieces: Piece[] = [
    { shape: new SphereGeometry(0.08, 30, 12, 0, Math.PI * 2, 0, 1.2).rotateX(Math.PI / 2), at: [0, y, -0.02], size: [1, 1, 0.55], paint: 0x23242b, gloss: 0.7 },
  ];
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996;
    const r = 0.0108 * Math.sqrt(i) * 0.98;
    pieces.push(bead(0.0108, [Math.sin(a) * r, y + Math.cos(a) * r, 0.026 - r * r * 4], i % 5 ? 0x5a5d69 : 0x8a8f9f, METAL));
  }
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    pieces.push(bead(0.0095, [Math.sin(a) * 0.085, y + Math.cos(a) * 0.085, -0.004], 0x7c808e, METAL));
  }
  return pieces;
}

/* A bracelet goes around the y axis, its front looks along z. */

/** wide enough for the ribs of a sleeve */
const SLEEVE = 0.183;

/** Suede with rows of chain sewn on. */
function wrap(): Piece[] {
  const pieces: Piece[] = [
    { shape: new CylinderGeometry(SLEEVE, SLEEVE, 0.178, 56, 1, true), paint: 0xb98a63, gloss: 0.12 },
    { shape: new CylinderGeometry(SLEEVE - 0.008, SLEEVE - 0.008, 0.178, 56, 1, true), paint: 0x7d573b, gloss: 0.05 },
  ];
  [-0.072, -0.036, 0.036, 0.072].forEach((y) => {
    pieces.push({ shape: rope(SLEEVE + 0.008, 0.0125, 46), at: [0, y, 0], paint: y > 0 ? ROSE_GOLD : 0xe0b070, gloss: METAL });
  });
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    pieces.push(gem(0.0125, [Math.sin(a) * (SLEEVE + 0.007), 0, Math.cos(a) * (SLEEVE + 0.007)], 0xf7e4d6, GEM, [0, a, 0]));
  }
  return pieces;
}

/** White leather with four letters on it. */
function love(): Piece[] {
  const r = SLEEVE + 0.012;
  const pieces: Piece[] = [
    { shape: new CylinderGeometry(r, r, 0.118, 60, 1, true), paint: 0xf4eee6, gloss: 0.45 },
    { shape: new CylinderGeometry(r - 0.012, r - 0.012, 0.118, 60, 1, true), paint: 0xcfc4b8, gloss: 0.1 },
    ...[-0.058, 0.058].map((y): Piece => ({ shape: rope(r - 0.004, 0.0085, 60, 0.2), at: [0, y, 0], paint: SILVER, gloss: METAL })),
  ];
  const [h, w, thick] = [0.032, 0.021, 0.0062];
  const letters: Path[][] = [
    [[[-w, h, 0], [-w, 0, 0], [-w, -h, 0]], [[-w, -h, 0], [0, -h, 0], [w * 0.9, -h, 0]]],
    [Array.from({ length: 13 }, (_, i): Triple => [Math.sin((i / 12) * Math.PI * 2) * w * 1.15, Math.cos((i / 12) * Math.PI * 2) * h, 0])],
    [[[-w, h, 0], [-w / 2, 0, 0], [0, -h, 0]], [[0, -h, 0], [w / 2, 0, 0], [w, h, 0]]],
    [[[-w, h, 0], [-w, 0, 0], [-w, -h, 0]], [[-w, h, 0], [0, h, 0], [w * 0.9, h, 0]], [[-w, 0, 0], [0, 0, 0], [w * 0.7, 0, 0]], [[-w, -h, 0], [0, -h, 0], [w * 0.9, -h, 0]]],
  ];
  letters.forEach((strokes, i) => {
    const a = (i - 1.5) * 0.31;
    for (const stroke of strokes) {
      pieces.push({ ...wire(stroke, thick, 0xc9973c, METAL, false, 14), at: [Math.sin(a) * (r + 0.003), 0, Math.cos(a) * (r + 0.003)], turn: [0, a, 0] });
    }
  });
  return pieces;
}

/** One row of stones, each in a cup of silver. */
function tennis(): Piece[] {
  const many = 38;
  return Array.from({ length: many }, (_, i): Piece[] => {
    const a = (i / many) * Math.PI * 2;
    const at = (r: number): Triple => [Math.sin(a) * r, 0, Math.cos(a) * r];
    return [
      { shape: new CylinderGeometry(0.0165, 0.0105, 0.016, 10).rotateX(Math.PI / 2), at: at(SLEEVE + 0.002), turn: [0, a, 0], paint: SILVER, gloss: METAL },
      { shape: new CylinderGeometry(0.0085, 0.0155, 0.009, 8).rotateX(Math.PI / 2), at: at(SLEEVE + 0.014), turn: [0, a, 0], paint: 0xf1f7ff, gloss: GEM },
    ];
  }).flat();
}

/* A ring goes around the y axis too, and its stone looks along z. A feather is flat, and so is the ring. */

const FINGER = 0.092;
const FLAT: Triple = [1, 1, 0.72];

/** A ball of glass splinters, as big as good taste allows. */
function glitter(): Piece[] {
  const [r, z] = [0.092, FINGER * 0.72 + 0.075];
  return [
    { shape: new TorusGeometry(FINGER, 0.0125, 10, 40).rotateX(Math.PI / 2), size: FLAT, paint: SILVER, gloss: METAL },
    { shape: new SphereGeometry(r * 0.93, 24, 18), at: [0, 0, z], paint: 0xcbb6b4, gloss: 0.6 },
    ...spread(120).map((p, i): Piece => ({
      shape: new IcosahedronGeometry(0.0165, 0), at: [p.x * r, p.y * r, z + p.z * r], turn: [p.y * 3, p.x * 3 + i, 0], paint: 0xf6ecf4, gloss: AURORA,
    })),
  ];
}

/** A drop of moonlight between scrolls of silver. */
function moonstone(): Piece[] {
  const z = FINGER * 0.72 + 0.026;
  const pieces: Piece[] = [
    { shape: new TorusGeometry(FINGER, 0.0115, 10, 40).rotateX(Math.PI / 2), size: FLAT, paint: SILVER, gloss: METAL },
    { shape: new SphereGeometry(0.078, 36, 24), at: [0, 0, z + 0.012], size: [0.92, 1.08, 0.66], paint: 0xb9cdea, gloss: MOON },
    { shape: rope(0.078, 0.0095, 40, 0.22).rotateX(Math.PI / 2), at: [0, 0, z], size: [0.95, 1.1, 1], paint: SILVER, gloss: METAL },
  ];
  for (const side of [-1, 1]) {
    pieces.push(
      loop(0.02, 0.0062, [side * 0.09, 0.022, z - 0.02], SILVER, [0, side * 0.7, 0]),
      loop(0.02, 0.0062, [side * 0.09, -0.022, z - 0.02], SILVER, [0, side * 0.7, 0]),
      bead(0.0105, [side * 0.104, 0, z - 0.03], SILVER, METAL),
    );
  }
  return pieces;
}

/* Pins and clips look along z. */

interface Bloom { at: Triple; r: number; petals: number; inner: number; outer: number; heart: number; tilt?: number }

/** A flower of enamel petals around a small gold heart. */
function flower({ at: [x, y, z], r, petals, inner, outer, heart, tilt = 0 }: Bloom): Piece[] {
  return [
    ...Array.from({ length: petals }, (_, i): Piece => {
      const a = (i / petals) * Math.PI * 2 + tilt;
      return {
        shape: new SphereGeometry(r * 0.52, 18, 12), at: [x + Math.sin(a) * r * 0.6, y + Math.cos(a) * r * 0.6, z],
        turn: [-0.22 * Math.cos(a), 0.22 * Math.sin(a), -a], size: [0.78, 1, 0.24],
        paint: (_x, up) => (up < -r * 0.16 ? inner : outer), gloss: 0.88,
      };
    }),
    ...Array.from({ length: 6 }, (_, i): Piece => {
      const a = (i / 6) * Math.PI * 2;
      return bead(r * 0.075, [x + Math.sin(a) * r * 0.2, y + Math.cos(a) * r * 0.2, z + r * 0.16], heart, METAL);
    }),
    bead(r * 0.12, [x, y, z + r * 0.16], heart, METAL),
  ];
}

const leaf = (at: Triple, turn: number, long: number): Piece[] => [
  { shape: new SphereGeometry(long / 2, 18, 12), at, turn: [0, 0.3, turn], size: [0.46, 1, 0.16], paint: (x) => (Math.abs(x) < long * 0.05 ? 0xa8cf74 : 0x2f7a3a), gloss: 0.92 },
  { shape: new TorusGeometry(long / 2, long * 0.03, 6, 26), at: [at[0], at[1], at[2] - long * 0.02], turn: [0, 0.3, turn], size: [0.47, 1.01, 1], paint: GOLD, gloss: METAL },
];

/** Porcelain blossoms, enamel leaves and berries of glass on a golden twig. */
function bouquet(): Piece[] {
  const pieces: Piece[] = [
    wire([[0.02, -0.34, 0], [-0.03, -0.18, 0.01], [-0.12, 0.0, 0.0], [-0.19, 0.2, 0]], 0.0125, GOLD),
    wire([[0.02, -0.34, 0], [0.03, -0.15, 0.015], [0.03, 0.05, 0.0], [0.0, 0.3, -0.01]], 0.0125, GOLD),
    wire([[0.02, -0.34, 0], [0.1, -0.16, 0.01], [0.2, 0.0, 0.0], [0.26, 0.22, 0]], 0.011, GOLD),
    wire([[0.03, 0.05, 0], [-0.03, 0.2, 0], [-0.07, 0.34, 0]], 0.008, GOLD),
    { shape: rope(0.02, 0.008, 14).rotateX(0.3), at: [0.02, -0.25, 0.01], paint: GOLD, gloss: METAL },
  ];
  // a fan of golden lace behind the blossoms
  for (let i = 0; i < 9; i++) {
    const a = (i - 4) * 0.27;
    const at: Triple = [0.02 + Math.sin(a) * 0.23, 0.1 + Math.cos(a) * 0.2, -0.02];
    pieces.push(loop(0.034, 0.0055, at, GOLD), bead(0.0175, [at[0], at[1], at[2] + 0.006], WHITE, PEARL));
  }
  pieces.push(
    ...flower({ at: [0.04, 0.04, 0.05], r: 0.125, petals: 5, inner: 0xf3c4cf, outer: 0xfbf6ee, heart: 0xf0bd52 }),
    ...flower({ at: [-0.19, 0.19, 0.035], r: 0.115, petals: 7, inner: 0xe79bb0, outer: 0xf6d3dc, heart: 0xf0bd52 }),
    ...flower({ at: [-0.19, 0.19, 0.055], r: 0.07, petals: 5, inner: 0xdd86a0, outer: 0xf1bdcb, heart: 0xf0bd52, tilt: 0.6 }),
    ...flower({ at: [0.13, -0.12, 0.04], r: 0.07, petals: 5, inner: 0xb04a86, outer: 0xdf9ac4, heart: 0xf0bd52, tilt: 0.3 }),
    ...[[0.27, 0.23, 0.0, 0.058], [0.25, 0.06, 0.03, 0.052], [-0.07, 0.36, 0.0, 0.036]].flatMap(([x, y, z, r]): Piece[] => [
      bead(r, [x, y, z], 0x7c2f55, 0.93),
      { shape: new ConeGeometry(r * 0.75, r * 0.6, 8, 1, true), at: [x - r * 0.1, y - r * 0.8, z], paint: GOLD, gloss: METAL },
    ]),
    ...leaf([-0.09, -0.06, 0.045], 0.95, 0.17), ...leaf([-0.22, 0.03, 0.03], 1.5, 0.14), ...leaf([0.2, -0.05, 0.02], -0.9, 0.13),
    ...leaf([0.13, 0.2, 0.03], -0.5, 0.14), ...leaf([-0.03, -0.2, 0.025], 0.7, 0.12),
    gem(0.021, [0.15, 0.1, 0.05], 0xbcd6ff), gem(0.018, [-0.1, 0.12, 0.06], 0xffe9f1), gem(0.018, [-0.06, 0.24, 0.03], 0xbcd6ff),
  );
  return pieces;
}

/** Gold wire for the wings, pearls in them, and more pearls that swing below. */
function butterfly(): Piece[] {
  const pieces: Piece[] = [
    { shape: new CapsuleGeometry(0.018, 0.2, 6, 14), at: [0, -0.01, 0.03], paint: GOLD, gloss: METAL },
    ...Array.from({ length: 7 }, (_, i) => gem(0.019, [0, 0.09 - i * 0.034, 0.05], 0xf4f9ff)),
  ];
  for (const s of [-1, 1]) {
    const upper: Path = [[0.02 * s, 0.05, 0.02], [0.12 * s, 0.2, 0.05], [0.29 * s, 0.27, 0.07], [0.37 * s, 0.18, 0.07], [0.3 * s, 0.04, 0.05], [0.14 * s, 0.0, 0.03]];
    const lower: Path = [[0.02 * s, -0.02, 0.02], [0.15 * s, -0.02, 0.04], [0.27 * s, -0.08, 0.05], [0.24 * s, -0.21, 0.05], [0.13 * s, -0.2, 0.04], [0.05 * s, -0.12, 0.03]];
    pieces.push(
      wire(upper, 0.0125, GOLD, METAL, true, 60), wire(lower, 0.0115, GOLD, METAL, true, 54),
      wire([[0.03 * s, 0.05, 0.03], [0.15 * s, 0.13, 0.055], [0.3 * s, 0.2, 0.07]], 0.0075, GOLD), wire([[0.03 * s, -0.03, 0.03], [0.13 * s, -0.09, 0.045], [0.22 * s, -0.15, 0.05]], 0.007, GOLD),
      wire([[0.01 * s, 0.1, 0.03], [0.035 * s, 0.18, 0.05], [0.085 * s, 0.24, 0.06]], 0.0055, GOLD), bead(0.014, [0.088 * s, 0.245, 0.06], WHITE, PEARL),
      bead(0.05, [0.26 * s, 0.2, 0.072], WHITE, PEARL, [0.86, 1.1, 0.7]), bead(0.043, [0.28 * s, 0.1, 0.068], WHITE, PEARL, [0.9, 1.05, 0.7]),
      bead(0.036, [0.17 * s, 0.14, 0.058], WHITE, PEARL, [1, 1, 0.7]), bead(0.037, [0.2 * s, -0.08, 0.055], WHITE, PEARL, [1, 1, 0.7]),
      ...Array.from({ length: 6 }, (_, i) => gem(0.0135, [(0.09 + i * 0.026) * s, 0.045 - Math.abs(i - 2) * 0.004, 0.052], 0xf6fbff)),
      ...Array.from({ length: 4 }, (_, i) => gem(0.0125, [(0.11 + i * 0.025) * s, -0.155 - (i % 2) * 0.012, 0.05], 0xf7e3ee)),
    );
  }
  // two of different length, on the same side
  [[-0.2, 0.13, 0.036], [-0.11, 0.2, 0.031]].forEach(([x, down, r]) => {
    const top = -0.2;
    pieces.push(
      { shape: new CylinderGeometry(0.003, 0.003, down, 5), at: [x, top - down / 2, 0.045], paint: GOLD, gloss: METAL },
      bead(r, [x, top - down - r, 0.045], WHITE, PEARL),
    );
  });
  return pieces;
}

/* Necklaces lie on a line, on the chest or in the air. */

/** A flat shape with soft edges, for a moon or a star. */
const cut = (shape: Shape, deep: number, soft = 3): ExtrudeGeometry => new ExtrudeGeometry(shape, {
  depth: deep, bevelEnabled: true, bevelSize: deep * 0.5, bevelThickness: deep * 0.5, bevelSegments: soft, curveSegments: 20,
});

function star(r: number): Shape {
  const s = new Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const far = i % 2 ? r * 0.45 : r;
    if (i === 0) s.moveTo(0, r);
    else s.lineTo(Math.sin(a) * far, Math.cos(a) * far);
  }
  s.closePath();
  return s;
}

function crescent(r: number): Shape {
  const s = new Shape();
  s.absarc(0, 0, r, 0.62, Math.PI * 2 - 0.62, false);
  s.absarc(r * 0.5, 0, r * 0.68, Math.PI * 2 - 1.03, 1.03, true);
  return s;
}

/** A moon, stars and drops of crystal on a chain as thin as a hair. */
function charms(line: Line, on: Surface): Piece[] {
  const pieces: Piece[] = [thread(line, 0.0068, SILVER)];
  const spots = along(line, 0.062, on);
  const middle = (spots.length - 1) / 2;
  spots.forEach((spot, i) => {
    const from = i - middle;
    pieces.push(bead(0.0092, place(spot), SILVER, METAL));
    if (Math.abs(from) > 7 || from % 2) return;
    const step = Math.abs(from) / 2;
    const down = step === 0 ? 0.125 : 0.066;
    const y = spot.at.y - down;
    const at: Triple = [spot.at.x, y, on(spot.at.x, y) + 0.03];
    pieces.push({ shape: new CylinderGeometry(0.0032, 0.0032, down - 0.02, 5), at: [at[0], spot.at.y - down / 2 + 0.01, at[2] - 0.006], paint: SILVER, gloss: METAL });
    if (step === 0) pieces.push({ shape: cut(crescent(0.078), 0.016), at: [at[0] - 0.012, at[1], at[2] - 0.01], turn: [0, 0, 0.5], paint: SILVER, gloss: METAL }, gem(0.021, [at[0] + 0.034, at[1] + 0.012, at[2] + 0.012], 0xbfe0ff));
    else if (step % 2) pieces.push({ shape: cut(star(0.04), 0.01), at: [at[0], at[1], at[2] - 0.005], turn: [0, 0, from * 0.12], paint: SILVER, gloss: METAL });
    else pieces.push({ shape: new OctahedronGeometry(0.031, 0), at, size: [0.72, 1.35, 0.72], paint: 0xcfe6ff, gloss: GEM });
  });
  return pieces;
}

/** Somebody of rank, seen from the side: hair tied up, a nose held high. */
function profile(r: number): Shape {
  const s = new Shape();
  const line: [number, number][] = [
    [0.34, -0.92], [-0.3, -0.98], [-0.2, -0.62], [-0.42, -0.56], [-0.47, -0.4], [-0.44, -0.3], [-0.5, -0.24], [-0.45, -0.14], [-0.64, -0.02], [-0.48, 0.2],
    [-0.46, 0.46], [-0.22, 0.74], [0.14, 0.8], [0.4, 0.62], [0.66, 0.5], [0.74, 0.24], [0.54, 0.1], [0.4, -0.08], [0.3, -0.4],
  ];
  line.forEach(([x, y], i) => (i ? s.lineTo(x * r, y * r) : s.moveTo(x * r, y * r)));
  s.closePath();
  return s;
}

/** Old coins under a row of studs. */
function medallions(line: Line, on: Surface): Piece[] {
  const pieces: Piece[] = along(line, 0.047, on).map((spot, i) => ({
    shape: new TorusGeometry(0.027, 0.0112, 8, 18), at: place(spot), turn: laid(spot, i % 2 ? 0.8 : -0.8), size: [1.25, 1, 1], paint: OLD_SILVER, gloss: METAL,
  }));
  const spots = along(line, 0.106, on);
  const middle = (spots.length - 1) / 2;
  spots.forEach((spot, i) => {
    const from = Math.abs(i - middle);
    if (i === 0 || i === spots.length - 1) return;
    const r = from === 0 ? 0.084 : i % 2 ? 0.05 : 0.064;
    const y = spot.at.y - 0.036 - r;
    const at: Triple = [spot.at.x * 1.03, y, on(spot.at.x, y) + 0.034];
    const turn: Triple = [-0.1, Math.atan2(spot.out.x, spot.out.z) * 0.8, -spot.at.x * 0.4];
    const over = (off: number): Triple => [at[0], at[1], at[2] + off];
    pieces.push(
      { shape: new ConeGeometry(0.034, 0.03, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2), at: place(spot, 0, 0.026), turn: [0, turn[1], turn[2]], paint: 0xc9c7cb, gloss: METAL },
      { shape: new CylinderGeometry(r, r, 0.012, 36).rotateX(Math.PI / 2), at, turn, paint: 0x8b888f, gloss: 0.8 },
      { shape: new TorusGeometry(r * 0.94, r * 0.075, 8, 36), at: over(0.005), turn, paint: 0xd2cfd3, gloss: METAL },
      { shape: cut(profile(r * 0.78), r * 0.07, 1), at: over(0.006), turn, paint: 0xe2dfe2, gloss: 0.94 },
    );
  });
  return pieces;
}

/* Ribbons. */

/** A cloth between two edges: at says where a point is, s runs along it and k from -1 to 1 across. */
export function ribbon(at: (s: number, k: number) => Triple, rows: number, columns = 8): BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= columns; j++) {
      position.push(...at(i / rows, (j / columns) * 2 - 1));
      if (i === rows || j === columns) continue;
      const a = i * (columns + 1) + j;
      const b = a + columns + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

interface Knot {
  paint: number;
  /** how far each bow reaches, half its width at the end, and how long the ends hang */
  long: number;
  wide: number;
  tails: [number, number];
}

/** A bow with two ends, its knot at the origin, facing the viewer. */
export function bowknot({ paint, long, wide, tails }: Knot): Piece[] {
  const pieces: Piece[] = [
    { shape: new SphereGeometry(wide * 0.52, 20, 16), at: [0, 0, wide * 0.24], size: [0.78, 0.98, 0.6], paint, gloss: SATIN },
  ];
  for (const s of [-1, 1]) {
    pieces.push({
      shape: ribbon((t, k) => {
        const a = t * Math.PI * 2;
        const out = 0.5 - 0.5 * Math.cos(a);
        const open = 0.3 + 0.7 * Math.sin(t * Math.PI) ** 0.85;
        // it is gathered at the knot, and the folds run out along the cloth
        const fold = Math.cos(k * Math.PI * 2.5) * wide * 0.13 * (1 - out) ** 1.4;
        const depth = Math.sin(a) * long * 0.2 * (0.75 + 0.25 * k);
        // the back half lies a little lower, so that one can look into the bow
        return [
          s * (out * long * (1 - 0.2 * k * k - 0.05 * k) + 0.012), k * wide * open + out * long * 0.2 - out * out * long * 0.2 - Math.max(0, t - 0.45) * out * wide * 0.75,
          depth + fold + wide * 0.16,
        ];
      }, 40, 12),
      paint, gloss: SATIN,
    });
    const length = tails[s < 0 ? 0 : 1];
    pieces.push({
      shape: ribbon((t, k) => {
        const spreadOut = 0.35 + 0.65 * Math.min(1, t * 3.4);
        const turn = 0.5 * Math.sin(t * 3.6 + (s > 0 ? 0.5 : 0)) * t;
        const across = k * wide * 0.52 * spreadOut;
        // each end is cut at a slant
        const down = t * length + (t > 0.98 ? k * wide * 0.36 * s : 0);
        return [
          s * (0.02 + long * (0.12 + 0.3 * t + 0.07 * Math.sin(t * 5))) + across * Math.cos(turn), -down - wide * 0.1,
          wide * 0.12 + across * Math.sin(turn) + Math.sin(t * 6.5 + s) * wide * 0.17 * t + Math.cos(k * 4) * wide * 0.05 * (1 - t),
        ];
      }, 40, 6),
      paint, gloss: SATIN,
    });
  }
  return pieces;
}

export const PINK = 0xf2a3c0;

/** Around the roll of the collar, which is lower in front. */
const collar = (): Piece => ({
  shape: ribbon((s, k) => {
    const a = s * Math.PI * 2;
    const [x, z] = [Math.sin(a) * 0.468, Math.cos(a) * 0.468 * 0.92 - 0.03];
    return [x, -1.425 + k * 0.042 - z * 0.317, z];
  }, 90, 2),
  paint: PINK, gloss: SATIN,
});

/** Moves a part of the bow to the collar; its ends lie on the chest, wherever that is. */
function laidDown(piece: Piece): Piece {
  const [x, y, z] = piece.at ?? [0, 0, 0];
  if (piece.size) return { ...piece, at: [x, y - 1.53, z + 0.43] };
  const { shape: cloth } = piece;
  const p = cloth.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [px, py, pz] = [p.getX(i), p.getY(i) - 1.53, p.getZ(i)];
    const lies = py < -1.6 ? chest(px, py) + 0.03 + pz * 0.5 : 0;
    p.setXYZ(i, px, py, Math.max(pz + 0.43, lies));
  }
  cloth.computeVertexNormals();
  return piece;
}

/* How a piece is worn, and how it is shown. */

const MODELS: Record<Exclude<Trinket, 'charms' | 'medallions' | 'ribbon'>, () => Piece[]> = {
  lantern, hoops: hoop, lace, button, bouquet, wrap, love, tennis, glitter, moonstone, butterfly,
};

/** The same necklace on the chest and as it hangs from a hand. */
const CHESTS: Record<'charms' | 'medallions', { make: (line: Line, on: Surface) => Piece[]; deep: number; pendant: [number, number] }> = {
  charms: { make: charms, deep: 0.46, pendant: [-2.08, 0.08] }, medallions: { make: medallions, deep: 0.38, pendant: [-2.0, 0.09] },
};
const air: Surface = () => 0;
/** A loop that hangs from one point. */
const held: Line = (k) => {
  const a = k * Math.PI;
  return new Vector3(Math.sin(a) * 0.36 * (1 - 0.24 * Math.cos(a / 2 + 0.2 * Math.abs(k))), -Math.cos(a) * 0.4 + 0.08 * Math.abs(k), 0);
};

const made = new Map<string, BufferGeometry>();

function shape(name: string, make: () => Piece[]): BufferGeometry {
  let geometry = made.get(name);
  if (!geometry) made.set(name, geometry = compose(make()));
  return geometry;
}

export type Bauble = Mesh<BufferGeometry, ShaderMaterial>;

function bauble(name: string, make: () => Piece[]): Bauble {
  const mesh = new Mesh(shape(name, make), trinketMaterial());
  mesh.frustumCulled = false;
  return mesh;
}

/** A piece as it is worn; what belongs to an ear is made for one ear. */
export function createWorn(name: Trinket): Bauble {
  if (name === 'charms' || name === 'medallions') {
    const { make, deep, pendant } = CHESTS[name];
    const mesh = bauble(`${name}-worn`, () => make(hanging(deep, 0.016), chest));
    mesh.add(shade([hanging(deep + (name === 'charms' ? 0 : 0.06), 0)], pendant));
    return mesh;
  }
  if (name === 'ribbon') {
    const mesh = bauble('ribbon-worn', () => [collar(), ...bowknot({ paint: PINK, long: 0.4, wide: 0.13, tails: [0.56, 0.68] }).map(laidDown)]);
    mesh.add(shade([], [-1.66, 0.24]));
    return mesh;
  }
  return bauble(name, MODELS[name]);
}

/** Size and turn of each piece when it is shown around, so that all of them look equally important. */
const SHOWN: Record<Trinket, { size: number; turn: Triple }> = {
  lantern: { size: 1.5, turn: [0.05, 0, 0] }, hoops: { size: 2.1, turn: [0.05, 0.35, 0] }, lace: { size: 2.0, turn: [0, 0.1, 0] }, button: { size: 2.9, turn: [0.1, -0.2, 0] },
  charms: { size: 1.25, turn: [0, 0, 0] }, medallions: { size: 1.2, turn: [0, 0, 0] }, bouquet: { size: 1.5, turn: [0, 0, 0] },
  wrap: { size: 2.5, turn: [0.5, -0.3, 0.12] }, love: { size: 2.5, turn: [0.42, 0, 0] }, tennis: { size: 2.6, turn: [0.62, 0.2, 0.1] },
  glitter: { size: 3.6, turn: [0.25, -0.45, 0] }, moonstone: { size: 3.8, turn: [0.12, -0.42, 0] }, butterfly: { size: 1.55, turn: [0.05, -0.15, 0] },
  ribbon: { size: 1.35, turn: [0, 0, 0] },
};

/** A piece to look at, in the middle of its own space: earrings as a pair, necklaces as a loop. */
export function createShown(name: Trinket): Bauble {
  const { size, turn } = SHOWN[name];
  let mesh: Bauble;
  if (name === 'charms' || name === 'medallions') mesh = bauble(`${name}-shown`, () => CHESTS[name].make(held, air));
  else if (name === 'ribbon') mesh = bauble('ribbon-shown', () => bowknot({ paint: PINK, long: 0.42, wide: 0.14, tails: [0.5, 0.6] }).map((p) => ({ ...p, at: [p.at?.[0] ?? 0, (p.at?.[1] ?? 0) + 0.16, p.at?.[2] ?? 0] })));
  else if (TROVE[name].slot === 'ears') {
    const [apart, up] = { lantern: [0.17, 0.34], hoops: [0.2, 0.18], lace: [0.12, 0.23], button: [0.11, 0.07] }[name as 'lantern'];
    mesh = bauble(`${name}-pair`, () => [-1, 1].flatMap((side) => MODELS[name as 'lantern']().map((p): Piece => {
      const [x, y, z] = p.at ?? [0, 0, 0];
      return { ...p, at: [x + side * apart, y + up, z] };
    })));
  } else mesh = bauble(name, MODELS[name as 'bouquet']);
  mesh.scale.setScalar(size);
  mesh.rotation.set(...turn, 'YXZ');
  return mesh;
}

/** A few gold coins, for a jar that has nothing better left. */
export const createSmallChange = (): Bauble => {
  const mesh = bauble('change', () => [[-0.16, -0.06, 0, 0.3], [0.13, -0.1, 0.02, -0.4], [-0.02, 0.1, 0.05, 0.1], [0.17, 0.12, -0.04, 0.6], [-0.2, 0.17, -0.03, -0.5]].flatMap(([x, y, z, a]): Piece[] => [
    { shape: new CylinderGeometry(0.13, 0.13, 0.026, 44).rotateX(Math.PI / 2), at: [x, y, z], turn: [a * 0.5, a, 0], paint: GOLD, gloss: 0.97 },
    { shape: new TorusGeometry(0.124, 0.011, 10, 44), at: [x, y, z + 0.008], turn: [a * 0.5, a, 0], paint: 0xf6c75c, gloss: METAL },
    { shape: cut(star(0.07), 0.01), at: [x, y, z + 0.012], turn: [a * 0.5, a, 0], paint: 0xf6c75c, gloss: METAL },
  ]));
  mesh.scale.setScalar(1.7);
  return mesh;
};

/** The colours of the light that flies off a piece. */
export const SPARKS: Record<Slot, number[]> = {
  ears: [0xffe2a0, 0xffffff, 0xf0bd52], neck: [0xffffff, 0xcfe0ff, 0xdfe4ec], chest: [0xf6d3dc, 0x7fbf6a, 0xf0bd52],
  wrist: [0xffe9d6, 0xffffff, 0xd99a6c], finger: [0xcfe0ff, 0xf6d3f4, 0xffffff], hair: [0xffe2a0, 0xffffff, 0xf6d3dc],
};

/** Mixes two hex colours, k from 0 to 1. */
export const blend = (a: number, b: number, k: number): number =>
  [16, 8, 0].reduce((sum, s) => sum + (Math.round(mix((a >> s) & 255, (b >> s) & 255, k)) << s), 0);
