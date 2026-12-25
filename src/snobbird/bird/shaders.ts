import { JOINT_HEAD, JOINT_NECK, NECK } from './anatomy.ts';

const f = (n: number): string => n.toFixed(4);

/** Colours are written as sRGB hex and used as linear light. */
export const linear = (hex: number): string => {
  const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => {
    const s = v / 255;
    return f(s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
  });
  return `vec3(${c.join(', ')})`;
};

/** Studio lighting shared by every material. The camera looks down -z and never moves. */
export const STUDIO = /* glsl */ `
const vec3 KEY = normalize(vec3(-0.46, 0.68, 0.62));
const vec3 KEY_U = normalize(cross(vec3(0.0, 1.0, 0.0), KEY));
const vec3 KEY_V = cross(KEY, KEY_U);
const vec3 SIDE = normalize(vec3(0.95, 0.28, 0.12));
const vec3 SIDE_U = normalize(cross(vec3(0.0, 1.0, 0.0), SIDE));
const vec3 SIDE_V = cross(SIDE, SIDE_U);
const vec3 KEY_COLOR = vec3(1.0, 0.94, 0.86);
const vec3 SIDE_COLOR = vec3(0.86, 0.92, 1.0);
const vec3 GLOW = ${linear(0xf0de98)};
const vec3 FLOOR = ${linear(0x6d4a24)};

float panel(vec3 r, vec3 c, vec3 u, vec3 v, vec2 size, float blur) {
  float d = dot(r, c);
  vec2 p = vec2(dot(r, u), dot(r, v)) / max(d, 1e-3);
  vec2 q = abs(p) - size;
  float e = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  return smoothstep(blur, -blur, e) * step(0.0, d);
}

/** What a surface sees in direction r. blur widens the edges of the light panels. */
vec3 reflection(vec3 r, float blur) {
  float up = smoothstep(-0.7, 0.8, r.y);
  float behind = smoothstep(0.35, -0.6, r.z);
  vec3 c = mix(FLOOR * 0.35, vec3(0.42, 0.34, 0.2), up);
  c = mix(c, GLOW * 0.85, behind * 0.75);
  float spread = 1.0 / (1.0 + blur * 2.4);
  c += KEY_COLOR * 2.6 * spread * panel(r, KEY, KEY_U, KEY_V, vec2(0.42, 0.34), 0.05 + blur);
  c += SIDE_COLOR * 1.9 * spread * panel(r, SIDE, SIDE_U, SIDE_V, vec2(0.13, 0.5), 0.04 + blur);
  return c;
}

/** Diffuse light for a normal. wrap softens the terminator on skin and down. */
vec3 daylight(vec3 n, float wrap, float open) {
  float key = max((dot(n, KEY) + wrap) / (1.0 + wrap), 0.0);
  float side = max((dot(n, SIDE) + 0.25) / 1.25, 0.0);
  float front = max(dot(n, normalize(vec3(-0.12, 0.05, 1.0))), 0.0);
  float back = max(-n.z * 0.75 + 0.18, 0.0);
  vec3 ambient = mix(FLOOR * 0.42, vec3(0.3, 0.255, 0.2), smoothstep(-1.0, 0.8, n.y));
  vec3 c = ambient * open;
  c += KEY_COLOR * key * 1.0 * mix(open, 1.0, 0.2);
  c += SIDE_COLOR * side * side * 0.16 * open;
  c += vec3(1.0, 0.9, 0.76) * front * 0.17 * open;
  c += GLOW * back * 0.4 * open;
  return c * (1.0 - 0.2 * smoothstep(0.15, 0.95, n.x));
}

vec3 display(vec3 c) {
  c = c * 1.02;
  c = c * (1.0 + c * 0.12) / (1.0 + c * 0.42);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
`;

/** Bends the neck. weight runs from 0 in the collar to 1 in the skull. */
export const POSE = /* glsl */ `
uniform vec4 uHeadTurn;
uniform vec4 uNeckTurn;

vec3 turn(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
vec4 part(vec4 q, float w) {
  return normalize(vec4(q.xyz * w, mix(1.0, q.w, w)));
}
void bend(inout vec3 p, inout vec3 n, inout vec3 t, vec4 q, float low, float high) {
  float h = p.y - low;
  if (h <= 0.0) return;
  float span = high - low;
  float k = min(h / span, 1.0);
  float w = k * k * (3.0 - 2.0 * k);
  float turned = h < span ? span * (k * k * k - 0.5 * k * k * k * k) : span * 0.5 + (h - span);
  vec4 r = part(q, w);
  vec3 axis = vec3(0.0, low + h - turned, ${f(NECK.z)}) + turn(q, vec3(0.0, turned, 0.0));
  p = axis + turn(r, vec3(p.x, 0.0, p.z - (${f(NECK.z)})));
  n = turn(r, n);
  t = turn(r, t);
}
void pose(inout vec3 p, inout vec3 n, inout vec3 t) {
  bend(p, n, t, uHeadTurn, ${f(JOINT_HEAD.low)}, ${f(JOINT_HEAD.high)});
  bend(p, n, t, uNeckTurn, ${f(JOINT_NECK.low)}, ${f(JOINT_NECK.high)});
}
`;

/** Colour of the down by region, and the shade the head throws on the neck. */
export const PLUMAGE = /* glsl */ `
const vec3 DOWN = ${linear(0xc48d7f)};
const vec3 DOWN_COOL = ${linear(0xa2747a)};
const vec3 DOWN_JAW = ${linear(0x93430f)};
const vec3 DOWN_NECK = ${linear(0x9a6a58)};

float shelter(vec3 p) {
  float under = smoothstep(-0.56, -0.74, p.y) * smoothstep(0.62, 0.3, length(p.xz * vec2(1.0, 0.9)));
  return 1.0 - 0.62 * under * smoothstep(-1.5, -0.86, p.y);
}

vec3 plumage(vec3 p) {
  vec3 c = mix(DOWN, DOWN_COOL, smoothstep(0.3, 1.0, abs(p.x)) * 0.35);
  c = mix(c, DOWN_NECK, smoothstep(-0.62, -0.95, p.y) * 0.7);
  float jaw = smoothstep(-0.38, -0.5, p.y) * smoothstep(-1.02, -0.7, p.y)
    * smoothstep(0.78, 0.3, abs(p.x)) * smoothstep(-0.1, 0.3, p.z);
  return mix(c, DOWN_JAW, jaw * 0.95);
}
`;
