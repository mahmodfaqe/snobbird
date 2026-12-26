import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, ShaderMaterial, SphereGeometry, Vector3, type IUniform,
} from 'three';
import { random } from '../../shared/random.ts';
import { EYE } from './anatomy.ts';
import type { Uniforms } from './body.ts';
import { STUDIO, vec3 } from './shaders.ts';

/**
 * Lids are stretched, not rotated: each point sits on a dome around the ball at
 * an elevation between the rim and the crease, so closing one pulls its skin down.
 * `along` runs from the inner to the outer corner, `up` from the rim to the crease.
 */
const LID = /* glsl */ `
uniform float uRim;
uniform float uCrease;
uniform float uSide;

const float CORNER = -0.1;

/** Rim height at a point along the lid; both rims meet at the corners. */
float rimAt(float along) {
  float c = abs(along - 0.5) * 3.14159265 / 1.3;
  float shape = pow(max(0.0, 1.0 - c * c), 0.42);
  return mix(CORNER, uRim, shape);
}

vec3 dome(float along, float elevation) {
  float a = along * 3.14159265;
  return vec3(-cos(a) * uSide, sin(a) * sin(elevation), sin(a) * cos(elevation));
}
`;

const lidVertex = /* glsl */ `
attribute vec3 place;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vPlace;
${LID}
void main() {
  float along = place.x;
  float up = place.y;
  float fold = place.z;
  float width = sin(along * 3.14159265);
  float upper = sign(uCrease - uRim);
  float elevation = mix(rimAt(along), uCrease, up);
  float puff = 0.014 * sin(up * 3.14159265) + (upper < 0.0 ? 0.016 * smoothstep(0.0, 0.16, up) * smoothstep(0.5, 0.2, up) : 0.0);
  float radius = ${EYE.lid.toFixed(4)} + puff * width;
  float thick = ${(EYE.lid - EYE.ball).toFixed(4)} + 0.004;
  float roll = fold * 3.14159265;
  radius -= thick * 0.5 * (1.0 - cos(roll));
  elevation -= upper * sin(roll) * thick * 0.6 / ${EYE.lid.toFixed(4)};
  vec3 out3 = dome(along, elevation);
  vec3 rise = dome(along, elevation + 1.5707963) ;
  rise = normalize(rise - out3 * dot(rise, out3) + vec3(1e-5));
  vec3 n = normalize(out3 * cos(roll) - rise * upper * sin(roll));
  vec4 world = modelMatrix * vec4(out3 * radius, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * n);
  vPlace = vec3(along, up, fold);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const lidFragment = /* glsl */ `
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vPlace;
uniform float uCrease;
uniform float uRim;
uniform vec3 uLid;
uniform vec3 uLidDeep;
${STUDIO}
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vWorld);
  float upper = step(uRim, uCrease);
  float wrinkle = sin(vPlace.y * 46.0 + sin(vPlace.x * 9.0) * 1.6) * 0.012 * smoothstep(0.35, 0.75, vPlace.y);
  n = normalize(n + vec3(0.0, wrinkle, 0.0));
  float open = mix(0.5, 1.0, smoothstep(0.6, 0.46, vPlace.y));
  open *= mix(0.55, 1.0, smoothstep(0.14, 0.42, vPlace.x));
  open *= mix(0.6, 1.0, upper);
  vec3 skin = mix(uLidDeep, uLid, upper * smoothstep(0.0, 0.36, vPlace.y));
  float liner = smoothstep(0.1, 0.45, vPlace.z) * smoothstep(0.12, 0.5, vPlace.x);
  skin = mix(skin, uLidDeep * 0.55, smoothstep(0.3, 1.0, vPlace.z) * 0.8);
  liner = max(liner, smoothstep(0.045, 0.0, vPlace.y) * smoothstep(0.1, 0.4, vPlace.x) * 0.85);
  skin = mix(skin, ${vec3(0x1c0f0d)}, liner * upper * 0.95);
  skin = mix(uLidDeep * 0.8, skin, max(upper, smoothstep(0.2, 0.02, vPlace.y)));
  vec3 c = skin * daylight(n, 0.12, open);
  float fresnel = 0.035 + 0.3 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
  vec3 r = reflect(-v, n);
  r.z = abs(r.z);
  c += reflection(r, 0.42) * fresnel * open;
  c += KEY_COLOR * pow(max(dot(n, normalize(KEY + v)), 0.0), 18.0) * 0.13 * open * upper;
  gl_FragColor = vec4(display(c), 1.0);
}
`;

const ballVertex = /* glsl */ `
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  vLocal = normalize(position);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const ballFragment = /* glsl */ `
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vWorld;
uniform vec3 uGaze;
uniform float uUpperRim;
uniform float uLowerRim;
uniform float uPupil;
uniform vec3 uIris;
uniform vec3 uIrisLight;
uniform vec3 uIrisDeep;
${STUDIO}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  vec3 l = normalize(vLocal);
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vWorld);

  float along = dot(l, uGaze);
  vec3 flat3 = l - uGaze * along;
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), uGaze));
  vec3 up = cross(uGaze, right);
  vec2 disc = vec2(dot(flat3, right), dot(flat3, up));
  float r = along > 0.0 ? length(disc) : 2.0;
  float angle = atan(disc.y, disc.x);

  float iris = 0.665;
  float fibre = noise(vec2(angle * 26.0, r * 5.0)) * 0.6 + noise(vec2(angle * 61.0, r * 9.0)) * 0.4;
  float ring = smoothstep(uPupil, iris, r);
  vec3 amber = mix(uIrisDeep, uIris, smoothstep(0.05, 0.5, ring));
  amber = mix(amber, uIrisLight, smoothstep(0.35, 0.7, ring) * (0.35 + fibre * 0.6));
  amber *= 0.86 + fibre * 0.5;
  amber = mix(amber, ${vec3(0x2c1509)}, smoothstep(0.74, 0.98, ring));
  float caustic = smoothstep(0.1, -0.5, disc.y) * 0.95 + 0.45;
  amber *= caustic;

  vec3 white = ${vec3(0xe9e6da)};
  white = mix(white, ${vec3(0xc9a596)}, smoothstep(0.72, 1.0, abs(l.x)) * 0.5);
  vec3 c = mix(amber, white, smoothstep(iris - 0.02, iris + 0.025, r));
  c = mix(${vec3(0x0c0705)}, c, smoothstep(uPupil - 0.03, uPupil + 0.025, r));

  float elevation = atan(l.y, max(l.z, 1e-3));
  float across = asin(clamp(l.x, -1.0, 1.0)) / 1.3;
  float shape = pow(max(0.0, 1.0 - across * across), 0.42);
  float underLid = smoothstep(0.02, 0.42, mix(-0.1, uUpperRim, shape) - elevation);
  float overLid = smoothstep(-0.02, 0.3, elevation - mix(-0.1, uLowerRim, shape));
  float corner = smoothstep(1.0, 0.72, abs(l.x));
  float open = mix(0.2, 1.0, underLid) * mix(0.42, 1.0, overLid) * mix(0.4, 1.0, corner);

  vec3 lit = c * (daylight(n, 0.5, 1.0) * 1.02) * open;

  vec3 mirror = reflect(-v, n);
  float fresnel = 0.05 + 0.5 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
  float shade = smoothstep(0.0, 0.1, mix(-0.1, uUpperRim, shape) - elevation) * mix(0.3, 1.0, overLid);
  vec2 lamp = vec2(dot(mirror, KEY_U), dot(mirror, KEY_V)) / max(dot(mirror, KEY), 0.05);
  vec3 glint = KEY_COLOR * smoothstep(0.42, 0.3, length(lamp)) * step(0.0, dot(mirror, KEY)) * 0.62;
  glint += SIDE_COLOR * panel(mirror, SIDE, SIDE_U, SIDE_V, vec2(0.1, 0.34), 0.03) * 0.75;
  lit += glint * shade;
  mirror.z = abs(mirror.z);
  lit += reflection(mirror, 0.6) * fresnel * open * 0.55;
  gl_FragColor = vec4(display(lit), 1.0);
}
`;

const lashVertex = /* glsl */ `
attribute vec4 lash;
attribute vec2 bow;
varying float vTip;
varying vec3 vNormal;
uniform float uLash;
${LID}
void main() {
  float t = position.y;
  float size = lash.y * uLash;
  float a = lash.x * 3.14159265;
  float rim = rimAt(lash.x) - 0.03;
  vec3 root = dome(lash.x, rim);
  vec3 rise = vec3(0.0, cos(rim), -sin(rim));
  float sweep = smoothstep(0.4, 0.86, lash.x);
  vec3 dir = normalize(root + vec3(uSide * (0.15 + 1.15 * sweep), 0.0, 0.0) + rise * bow.x);
  vec3 p = root * ${(EYE.lid - 0.006).toFixed(4)} + dir * size * t + rise * size * bow.y * t * t;
  vec3 tangent = normalize(dir + rise * bow.y * 2.0 * t);
  vec4 world = modelMatrix * vec4(p, 1.0);
  vec3 tw = normalize(mat3(modelMatrix) * tangent);
  vec3 v = normalize(cameraPosition - world.xyz);
  vec3 side = normalize(cross(tw, v));
  float w = lash.z * (1.0 - t * t * 0.92);
  world.xyz += side * position.x * w;
  vTip = t;
  vNormal = normalize(side * position.x * 0.8 + v);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const lashFragment = /* glsl */ `
varying float vTip;
varying vec3 vNormal;
${STUDIO}
void main() {
  vec3 n = normalize(vNormal);
  vec3 c = ${vec3(0x120b0a)} * daylight(n, 0.4, 1.0) + vec3(0.02) * pow(max(dot(n, KEY), 0.0), 6.0);
  gl_FragColor = vec4(display(c), 1.0);
}
`;

function lidGeometry(): BufferGeometry {
  const across = 56;
  const rings = [1, 0.8, 0.6, 0.4, 0.2].map((fold) => [0, fold])
    .concat([0, 0.03, 0.08, 0.15, 0.24, 0.34, 0.45, 0.57, 0.7, 0.84, 1].map((up) => [up, 0]));
  const place: number[] = [];
  const index: number[] = [];
  rings.forEach(([up, fold], j) => {
    for (let i = 0; i <= across; i++) {
      place.push(i / across, up, fold);
      if (i < across && j < rings.length - 1) {
        const a = j * (across + 1) + i;
        const b = a + across + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('place', new Float32BufferAttribute(place, 3));
  g.setAttribute('position', new Float32BufferAttribute(new Float32Array(place.length), 3));
  g.setIndex(index);
  return g;
}

function lashGeometry(): InstancedBufferGeometry {
  const steps = 7;
  const position: number[] = [];
  const index: number[] = [];
  for (let s = 0; s <= steps; s++) {
    position.push(-1, s / steps, 0, 1, s / steps, 0);
    if (s < steps) {
      const a = s * 2;
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const rand = random(21);
  const lash: number[] = [];
  const bow: number[] = [];
  const many = 52;
  for (let i = 0; i < many; i++) {
    const t = i / (many - 1);
    const along = 0.13 + 0.77 * Math.pow(t, 0.74);
    const outer = Math.min(1, Math.max(0, (along - 0.42) / 0.36));
    const long = 0.026 + 0.016 * t + 0.092 * outer * (1 - 0.35 * Math.max(0, along - 0.82) / 0.08);
    lash.push(along + (rand() - 0.5) * 0.014, long * (0.7 + rand() * 0.5), 0.0026 + rand() * 0.0018 + outer * 0.001, 0);
    bow.push(-0.42 + rand() * 0.42 + outer * 0.05, 0.3 + rand() * 0.3);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('lash', new InstancedBufferAttribute(new Float32Array(lash), 4));
  g.setAttribute('bow', new InstancedBufferAttribute(new Float32Array(bow), 2));
  g.setIndex(index);
  g.instanceCount = many;
  return g;
}

export class Eye {
  readonly group = new Group();
  readonly side: 1 | -1;
  private readonly upperRim: IUniform<number> = { value: 0.45 };
  private readonly lowerRim: IUniform<number> = { value: -0.72 };
  private readonly gaze: IUniform<Vector3> = { value: new Vector3(0, 0, 1) };
  private readonly pupil: IUniform<number> = { value: 0.435 };

  constructor(side: 1 | -1, shared: Uniforms) {
    this.side = side;
    const uSide = { value: side };
    this.group.position.set(EYE.x * side, EYE.y, EYE.z);
    this.group.rotation.set(0, EYE.splay * side, EYE.roll * side, 'YXZ');

    const ball = new Mesh(
      new SphereGeometry(EYE.ball, 64, 48),
      new ShaderMaterial({
        vertexShader: ballVertex,
        fragmentShader: ballFragment,
        uniforms: {
          uGaze: this.gaze, uUpperRim: this.upperRim, uLowerRim: this.lowerRim,
          uPupil: this.pupil, uIris: shared.uIris, uIrisLight: shared.uIrisLight,
          uIrisDeep: shared.uIrisDeep,
        },
      }),
    );
    const lids = lidGeometry();
    const lid = (rim: IUniform<number>, crease: number): Mesh => new Mesh(
      lids,
      new ShaderMaterial({
        vertexShader: lidVertex,
        fragmentShader: lidFragment,
        side: DoubleSide,
        uniforms: {
          uRim: rim, uCrease: { value: crease }, uSide, uLid: shared.uLid, uLidDeep: shared.uLidDeep,
        },
      }),
    );
    const lashes = new Mesh(
      lashGeometry(),
      new ShaderMaterial({
        vertexShader: lashVertex,
        fragmentShader: lashFragment,
        side: DoubleSide,
        uniforms: { uRim: this.upperRim, uCrease: { value: 0 }, uSide, uLash: shared.uLash },
      }),
    );
    this.group.add(ball, lid(this.upperRim, 2.0), lid(this.lowerRim, -2.0), lashes);
    this.group.traverse((o) => {
      o.frustumCulled = false;
    });
  }

  /** open: 0 shut, 1 as wide as it goes. */
  setLids(open: number, squint: number): void {
    this.upperRim.value = -0.66 + open * 1.62;
    this.lowerRim.value = -0.74 + squint * 0.3 + Math.max(0, 0.18 - open) * 0.2;
  }

  setPupil(size: number): void {
    this.pupil.value = size;
  }

  /** Direction in the space of the socket. */
  look(direction: Vector3): void {
    this.gaze.value.copy(direction);
  }
}
