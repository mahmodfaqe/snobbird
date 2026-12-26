import { BufferAttribute, BufferGeometry, DoubleSide, ShaderMaterial } from 'three';
import type { Uniforms } from './body.ts';
import { STUDIO } from './shaders.ts';

/** Size of one stitch. Everything knitted is measured in these. */
export const STITCH = { wide: 0.058, high: 0.046 };
/** A lane far away from any cable. */
export const PLAIN = 99;

/** The shade that arms, hands, trunk and head throw on wool and feathers. x: open sky, y: light from the window */
export const SHELTER = /* glsl */ `
uniform vec4 uBone[4];
uniform vec4 uBoneEnd[4];
uniform vec4 uPalm[2];

/** How much of the sky over a surface is hidden by a limb from a to b. */
float veil(vec3 p, vec3 n, vec3 a, vec3 b, float r) {
  vec3 ba = b - a;
  vec3 pa = p - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  vec3 d = h * ba - pa;
  float l = length(d);
  return clamp((dot(d, n) / l + 0.3) / 1.3, 0.0, 1.0) * clamp(r * r / (l * l), 0.0, 1.0);
}

/** What the same limb leaves of the key light: 0 in its shadow, 1 outside, with a soft edge. */
float eclipse(vec3 p, vec3 a, vec3 b, float r, float hard) {
  vec3 ba = b - a;
  vec3 oa = p - a;
  float oad = dot(oa, KEY);
  float dba = dot(KEY, ba);
  float baba = dot(ba, ba);
  float oaba = dot(oa, ba);
  float bend = max(baba - dba * dba, 1e-4);
  float far = max((dba * oaba - oad * baba) / bend, 1e-3);
  float along = clamp((oaba - oad * dba) / bend, 0.0, 1.0);
  float d = length(a + ba * along - p - KEY * far) - r;
  return smoothstep(-0.5, 0.5, hard * d / far);
}

/** own is the arm that the surface belongs to, 0 or 1, or 2 for the trunk. */
vec2 shelterFrom(vec3 p, vec3 n, float own) {
  vec2 lit = vec2(1.0);
  for (int i = 0; i < 4; i++) {
    if (abs(floor(float(i) * 0.5) - own) < 0.5) continue;
    lit.x *= 1.0 - 0.9 * veil(p, n, uBone[i].xyz, uBoneEnd[i].xyz, uBone[i].w);
    lit.y *= eclipse(p, uBone[i].xyz, uBoneEnd[i].xyz, uBone[i].w * 0.92, 2.6);
  }
  for (int i = 0; i < 2; i++) {
    if (abs(float(i) - own) < 0.5) continue;
    vec3 tip = uPalm[i].xyz + vec3(0.0, 0.01, 0.0);
    lit.x *= 1.0 - 0.75 * veil(p, n, uPalm[i].xyz, tip, uPalm[i].w);
    lit.y *= eclipse(p, uPalm[i].xyz, tip, uPalm[i].w * 0.9, 2.2);
  }
  if (own < 1.5) {
    lit.x *= 1.0 - 0.75 * veil(p, n, vec3(0.0, -2.35, 0.05), vec3(0.0, -4.0, 0.0), 0.8);
    lit.y *= eclipse(p, vec3(0.0, -2.45, 0.0), vec3(0.0, -4.0, 0.0), 0.7, 1.6);
  }
  lit.x *= 1.0 - 0.8 * veil(p, n, vec3(0.0, -0.2, 0.0), vec3(0.0, -0.1, 0.0), 0.95);
  return lit;
}
`;

const WOOL = /* glsl */ `
uniform vec3 uWool;
uniform vec3 uWoolDeep;
uniform vec3 uWoolMist;

/** Plain knitting: slope of the relief along x and y, then its height. One stitch is 1 wide and 1 high. */
vec3 stitches(vec2 p) {
  vec2 f = fract(p) - 0.5;
  vec3 top = vec3(0.0, 0.0, 0.3);
  for (int i = 0; i < 6; i++) {
    float side = i < 3 ? -1.0 : 1.0;
    float v = f.y - float(i < 3 ? i - 1 : i - 4);
    float u = f.x - side * (0.25 + 0.21 * v);
    vec2 k = vec2(u / 0.0729, v / 0.6);
    float h = 1.0 - u * k.x - v * k.y;
    if (h <= top.z * top.z) continue;
    h = sqrt(h);
    top = vec3(-k.x / h, (side * 0.21 * k.x - k.y) / h, h);
  }
  return top;
}

/** Three strands plaited around x = 0: slope, height above the ground, and in w the middle of the strand on top. */
vec4 plait(vec2 p) {
  const float TURN = 6.28319 / 21.0;
  vec4 top = vec4(0.0);
  for (int k = 0; k < 3; k++) {
    float a = p.y * TURN + float(k) * 2.0944;
    float c = 2.35 * sin(a);
    float q = (p.x - c) / 1.85;
    float s = 1.0 - q * q;
    if (s <= 0.0) continue;
    s = sqrt(s);
    float h = s * 1.5 + 1.0 + 0.95 * sin(2.0 * a);
    if (h <= top.z) continue;
    float slope = 1.5 * q / (1.85 * max(s, 0.42));
    top = vec4(-slope, slope * 2.35 * cos(a) * TURN + 1.9 * cos(2.0 * a) * TURN, h, c);
  }
  return top;
}

/** weave: stitch across, stitch up, and stitches to the middle of the nearest cable. */
vec3 wool(vec3 n, vec3 t, vec3 weave, vec3 world, vec2 lit, float flip) {
  vec2 p = weave.xy;
  vec2 slope = vec2(0.0);
  float deep = 1.0;
  if (abs(weave.z) < 5.6) {
    vec4 cable = plait(vec2(weave.z, p.y));
    slope = cable.xy * 0.75;
    deep = mix(0.42, 1.0, smoothstep(0.2, 2.6, cable.z));
    p.x = cable.z > 0.0 ? weave.z - cable.w : weave.z;
  }
  vec2 dots = max(abs(dFdx(weave.xy)), abs(dFdy(weave.xy)));
  float fine = 1.0 - smoothstep(0.22, 0.6, max(dots.x, dots.y));
  vec3 loop = stitches(p);
  slope += loop.xy * 0.36 * fine;
  deep *= mix(0.86, mix(0.5, 1.06, smoothstep(0.3, 0.95, loop.z)), fine);

  vec3 b = cross(n, t) * flip;
  vec3 m = normalize(n - t * slope.x - b * slope.y);
  vec3 v = normalize(cameraPosition - world);
  vec3 dye = mix(uWool, uWoolDeep, smoothstep(-0.55, 0.95, world.x + 0.3 * n.x) * 0.92);
  vec3 light = daylight(m, 0.22, lit.x * deep, lit.y);
  vec3 c = dye * light * 1.16;
  float edge = pow(1.0 - max(dot(n, v), 0.0), 2.6);
  c += dye * (0.3 + 0.7 * light) * edge * 0.7 * lit.x;
  return c * mix(0.72, 1.0, smoothstep(-3.7, -2.5, world.y));
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vAcross;
varying vec3 vWorld;
varying vec3 vWeave;
varying float vInside;
uniform float uOwn;
uniform float uFlip;
${STUDIO}
${SHELTER}
${WOOL}
void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 t = normalize(vAcross - n * dot(vAcross, n));
  vec3 c = wool(n, t, vWeave, vWorld, shelterFrom(vWorld, n, uOwn), uFlip) * mix(1.0, 0.2, vInside);
  gl_FragColor = vec4(display(c), 1.0);
}
`;

/** Wool. own is the arm it covers, or 2 for the trunk; flip is -1 on a mirrored arm. */
export const knitted = (uniforms: Uniforms, vertexShader = STILL, own = 2, flip = 1): ShaderMaterial => new ShaderMaterial({
  uniforms: { ...uniforms, uOwn: { value: own }, uFlip: { value: flip } },
  side: DoubleSide,
  vertexShader,
  fragmentShader: FRAGMENT,
});

const STILL = /* glsl */ `
attribute vec3 across;
attribute vec3 weave;
attribute float inside;
varying vec3 vNormal;
varying vec3 vAcross;
varying vec3 vWorld;
varying vec3 vWeave;
varying float vInside;
void main() {
  vWeave = weave;
  vInside = inside;
  vNormal = mat3(modelMatrix) * normal;
  vAcross = mat3(modelMatrix) * across;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export interface Cloth {
  rows: number;
  columns: number;
  /** place, stitch, and how dark it is inside, for a point from 0 to 1 downwards and across */
  point(row: number, column: number): { at: [number, number, number]; weave: [number, number, number]; inside?: number };
}

/** A sheet of wool. Rows run downwards, columns to the right as seen from outside. */
export function cloth({ rows, columns, point }: Cloth): BufferGeometry {
  const wide = columns + 1;
  const many = (rows + 1) * wide;
  const position = new Float32Array(many * 3);
  const weave = new Float32Array(many * 3);
  const across = new Float32Array(many * 3);
  const inside = new Float32Array(many);
  const index = new Uint16Array(rows * columns * 6);
  let n = 0;
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= columns; c++) {
      const i = r * wide + c;
      const spot = point(r / rows, c / columns);
      position.set(spot.at, i * 3);
      weave.set(spot.weave, i * 3);
      inside[i] = spot.inside ?? 0;
      if (r === rows || c === columns) continue;
      index[n++] = i;
      index[n++] = i + wide;
      index[n++] = i + 1;
      index[n++] = i + 1;
      index[n++] = i + wide;
      index[n++] = i + wide + 1;
    }
  }
  for (let i = 0; i < many; i++) {
    const c = i % wide;
    const a = (i - (c > 0 ? 1 : 0)) * 3;
    const b = (i + (c < columns ? 1 : 0)) * 3;
    const [x, y, z] = [position[b] - position[a], position[b + 1] - position[a + 1], position[b + 2] - position[a + 2]];
    const l = Math.hypot(x, y, z) || 1;
    across[i * 3] = x / l;
    across[i * 3 + 1] = y / l;
    across[i * 3 + 2] = z / l;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('weave', new BufferAttribute(weave, 3));
  g.setAttribute('across', new BufferAttribute(across, 3));
  g.setAttribute('inside', new BufferAttribute(inside, 1));
  g.setIndex(new BufferAttribute(index, 1));
  g.computeVertexNormals();
  return g;
}
