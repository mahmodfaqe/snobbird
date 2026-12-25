import {
  BufferAttribute, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, ShaderMaterial, type IUniform,
} from 'three';
import type { Strands } from './fur.ts';
import type { Sculpt } from './meshFile.ts';
import { BILL, PLUMAGE, POSE, STUDIO, vec3 } from './shaders.ts';

export type Uniforms = Record<string, IUniform>;

const f = (n: number): string => n.toFixed(1);
/** The same line as mouth() in BILL. */
const mouthLine = (x: number): number =>
  -0.352 - 0.03 * Math.exp((-x * x) / 0.016) - 0.135 * (Math.abs(x) / 0.7) ** 2.6;

function geometry(mesh: Sculpt): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(mesh.positions, 3));
  g.setAttribute('normal', new BufferAttribute(mesh.normals, 3));
  g.setAttribute('open', new BufferAttribute(mesh.occlusion, 1));
  g.setAttribute('cover', new BufferAttribute(mesh.fur, 1));
  g.setIndex(new BufferAttribute(mesh.indices, 1));
  return g;
}

export function createSkin(head: Sculpt, uniforms: Uniforms): Mesh {
  const mesh = new Mesh(geometry(head), new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float open;
      attribute float cover;
      varying vec3 vNormal;
      varying vec3 vColor;
      varying float vOpen;
      ${POSE}
      ${PLUMAGE}
      uniform vec3 uBare;
      void main() {
        vec3 p = position;
        vec3 n = normal;
        vec3 t = vec3(0.0);
        vColor = mix(uBare, plumage(p) * 0.78, smoothstep(0.0, 0.25, cover));
        pose(p, n, t);
        vOpen = open * open * shelter(position);
        vNormal = mat3(modelMatrix) * n;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vColor;
      varying float vOpen;
      ${STUDIO}
      void main() {
        vec3 c = vColor * daylight(normalize(vNormal), 0.16, vOpen) * 1.1 * mix(0.45, 1.0, vOpen);
        gl_FragColor = vec4(display(c), 1.0);
      }
    `,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

export function createFur(strands: Strands, uniforms: Uniforms): Mesh {
  const steps = 4;
  const position: number[] = [];
  const index: number[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    if (s === steps) position.push(0, t, 0);
    else position.push(-1, t, 0, 1, t, 0);
    if (s < steps - 1) index.push(s * 2, s * 2 + 1, s * 2 + 2, s * 2 + 2, s * 2 + 1, s * 2 + 3);
    else if (s === steps - 1) index.push(s * 2, s * 2 + 1, s * 2 + 2);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.setAttribute('root', new InstancedBufferAttribute(strands.root, 3));
  g.setAttribute('reach', new InstancedBufferAttribute(strands.reach, 3));
  g.setAttribute('curl', new InstancedBufferAttribute(strands.curl, 3));
  g.setAttribute('face', new InstancedBufferAttribute(strands.normal, 3));
  g.setAttribute('look', new InstancedBufferAttribute(strands.look, 4));
  g.instanceCount = strands.count;

  const mesh = new Mesh(g, new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 root;
      attribute vec3 reach;
      attribute vec3 curl;
      attribute vec3 face;
      attribute vec4 look;
      uniform vec3 uDrag;
      uniform float uThin;
      varying vec3 vColor;
      ${POSE}
      ${PLUMAGE}
      ${STUDIO}
      void main() {
        float t = position.y;
        float reachLength = length(reach);
        vec3 p = root + reach * t + (curl + uDrag * look.w * reachLength) * t * t;
        vec3 tangent = reach + 2.0 * curl * t;
        vec3 n = face;
        vec3 base = plumage(root);
        pose(p, n, tangent);
        tangent = normalize(mat3(modelMatrix) * tangent);
        n = normalize(mat3(modelMatrix) * n);
        vec4 world = modelMatrix * vec4(p, 1.0);
        vec3 v = normalize(cameraPosition - world.xyz);
        vec3 side = normalize(cross(tangent, v) + vec3(1e-5));
        float width = look.y * uThin * (1.0 - t * 0.75);
        world.xyz += side * position.x * width;

        float open = look.x * look.x * shelter(root);
        float depth = mix(0.5, 1.0, smoothstep(0.0, 0.7, t));
        vec3 combed = normalize(n - tangent * dot(n, tangent) + vec3(1e-5));
        vec3 shadeNormal = normalize(mix(n, combed, 0.45));
        vec3 tint = base * mix(0.74, 1.28, look.z);
        tint = mix(tint, tint * vec3(1.16, 1.08, 1.06) + 0.02, t * t);
        vec3 c = tint * daylight(shadeNormal, 0.16, open) * 1.14 * depth * mix(0.55, 1.0, open);

        vec3 h = normalize(KEY + v);
        float shine = sqrt(max(0.0, 1.0 - pow(dot(tangent, h), 2.0)));
        c += KEY_COLOR * pow(shine, 26.0) * 0.055 * open * t * max(dot(n, KEY) + 0.35, 0.0);
        float edge = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        c += GLOW * tint * edge * 0.55 * t * open;
        vColor = display(c);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        gl_FragColor = vec4(vColor, 1.0);
      }
    `,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

const WHOLE = 0;
const UPPER = 1;
const LOWER = 2;

/** The bill in one piece while it is shut, and in two halves with the mouth between them while it is open. */
export function createBeak(beak: Sculpt, uniforms: Uniforms): Beak {
  const shape = geometry(beak);
  const [whole, upper, lower] = [WHOLE, UPPER, LOWER].map((half) => new Mesh(shape, horn(half, uniforms)));
  const inside = new Mesh(gap(beak), throat(uniforms));
  const group = new Group();
  group.add(whole, upper, lower, inside);
  for (const mesh of [whole, upper, lower, inside]) mesh.frustumCulled = false;
  const open = (on: boolean): void => {
    whole.visible = !on;
    upper.visible = lower.visible = inside.visible = on;
  };
  open(false);
  return { group, open };
}

export interface Beak {
  group: Group;
  open(on: boolean): void;
}

function horn(half: number, uniforms: Uniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...uniforms, uHalf: { value: half } },
    vertexShader: /* glsl */ `
      attribute float open;
      varying vec3 vNormal;
      varying vec3 vWorld;
      varying vec3 vRest;
      varying float vOpen;
      uniform float uHalf;
      ${BILL}
      void main() {
        vRest = position;
        vOpen = open;
        vNormal = mat3(modelMatrix) * normal;
        vec3 p = position;
        if (uHalf == ${f(UPPER)}) p += raise(p);
        if (uHalf == ${f(LOWER)}) p += jaw(p.x);
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorld;
      varying vec3 vRest;
      varying float vOpen;
      uniform float uHalf;
      uniform vec3 uHorn;
      uniform vec3 uHornEdge;
      uniform vec3 uHornTop;
      uniform vec3 uCrease;
      ${STUDIO}
      ${BILL}
      float hash(vec3 p) {
        return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
      }
      float noise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
          f.z);
      }
      void main() {
        float line = vRest.y - mouth(vRest.x);
        if (uHalf != ${f(WHOLE)}) {
          bool below = line < 0.0 && abs(vRest.x) < 0.66;
          if (below != (uHalf == ${f(LOWER)})) discard;
        }
        vec3 n = normalize(vNormal);
        vec3 v = normalize(cameraPosition - vWorld);
        float grain = noise(vRest * 34.0) * 0.6 + noise(vRest * 90.0) * 0.4;
        n = normalize(n + (vec3(noise(vRest * 60.0), noise(vRest * 60.0 + 9.0), noise(vRest * 60.0 + 17.0)) - 0.5) * 0.012);
        float open = vOpen;
        float reach = smoothstep(0.7, 0.6, abs(vRest.x)) * step(0.3, vRest.z);
        float gap = smoothstep(0.013, 0.003, abs(line + 0.004)) * reach * (1.0 - smoothstep(0.0, 0.12, uGape.x));
        float lipShade = smoothstep(0.075, 0.0, -line) * step(line, 0.0) * reach * (1.0 - uGape.x);
        vec3 horn = mix(uHorn, uHornEdge, smoothstep(0.25, 0.7, abs(vRest.x)));
        horn = mix(horn, uHornTop, smoothstep(-0.12, 0.06, vRest.y) * 0.5);
        horn *= 0.93 + grain * 0.14;
        vec3 crease = uCrease;
        horn = mix(crease, horn, smoothstep(0.12, 0.62, open));
        horn = mix(horn, crease * 0.5, gap * 0.92);
        open *= 1.0 - 0.62 * lipShade;
        vec3 light = daylight(n, 0.42, mix(open, 1.0, 0.08));
        vec3 c = horn * light;
        c += ${vec3(0xff5a22)} * 0.06 * open * (1.0 - max(dot(n, v), 0.0));
        float fresnel = 0.04 + 0.42 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 r = reflect(-v, n);
        r.z = abs(r.z);
        c += reflection(r, 0.3) * fresnel * open * 1.1;
        vec3 overhead = normalize(vec3(-0.05, 0.5, 0.86));
        float satin = max(dot(r, overhead), 0.0);
        c += KEY_COLOR * (pow(satin, 9.0) * 0.17 + pow(satin, 34.0) * 0.16) * open * (1.0 - gap);
        c += KEY_COLOR * panel(r, KEY, KEY_U, KEY_V, vec2(0.45, 0.4), 0.75) * 0.1 * open * (1.0 - gap);
        c += SIDE_COLOR * panel(r, SIDE, SIDE_U, SIDE_V, vec2(0.1, 0.5), 0.16) * 0.5 * open * (1.0 - gap);
        gl_FragColor = vec4(display(c), 1.0);
      }
    `,
  });
}

const ACROSS = 64;
const DOWN = 10;

/** A curtain between the lips: x across, y from the upper lip at 0 to the lower one at 1, z where the lips are. */
function gap(beak: Sculpt): BufferGeometry {
  const front = lips(beak);
  const place: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= ACROSS; i++) {
    const x = ((i / ACROSS) * 2 - 1) * 0.66;
    for (let j = 0; j <= DOWN; j++) place.push(x, j / DOWN, front(x));
  }
  for (let i = 0; i < ACROSS; i++) {
    for (let j = 0; j < DOWN; j++) {
      const a = i * (DOWN + 1) + j;
      const b = a + DOWN + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(place, 3));
  g.setIndex(index);
  return g;
}

/** How far the line between the lips stands out, measured on the sculpt and smoothed. */
function lips({ positions }: Sculpt): (x: number) => number {
  const many = 23;
  const at = (x: number): number => ((Math.abs(x) / 0.66) * (many - 1));
  const most = new Array<number>(many).fill(0);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    if (Math.abs(x) > 0.67 || Math.abs(y - mouthLine(x)) > 0.014) continue;
    const k = Math.min(many - 1, Math.round(at(x)));
    most[k] = Math.max(most[k], positions[i + 2]);
  }
  const even = most.map((z, k) => (z + (most[k - 1] ?? z) + (most[k + 1] ?? z)) / 3);
  return (x) => {
    const k = Math.min(many - 1.001, at(x));
    const n = Math.floor(k);
    return even[n] + (even[n + 1] - even[n]) * (k - n);
  };
}

/** The inside of the bill: dark towards the throat, with a tongue lying on the lower half. */
function throat(uniforms: Uniforms): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      ${BILL}
      void main() {
        vAt = position.xy;
        float lip = mouth(position.x);
        // both edges reach behind the lips, so that no gap shows when the head turns
        float hide = smoothstep(0.66, 0.5, abs(position.x));
        vec3 high = vec3(position.x, lip + 0.03 * hide, position.z - 0.03);
        vec3 low = vec3(position.x, lip - 0.035 * hide, position.z - 0.045) + jaw(position.x);
        vec3 p = mix(high + raise(high), low, position.y);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vAt;
      ${STUDIO}
      void main() {
        float x = vAt.x;
        float y = vAt.y;
        float depth = sin(y * 3.1416) * smoothstep(0.6, 0.12, abs(x));
        vec3 c = mix(${vec3(0x7a2a2c)}, ${vec3(0x1f0508)}, smoothstep(0.08, 0.8, depth));
        c *= mix(0.55, 1.0, smoothstep(0.0, 0.3, y));
        float edge = 0.4 - 0.05 * y;
        float hump = 0.6 + 0.35 * pow(abs(x) / edge, 4.0) + 0.05 * exp(-x * x / 0.002);
        float tongue = smoothstep(hump, hump + 0.07, y) * smoothstep(edge, edge - 0.03, abs(x));
        float shine = exp(-pow((y - 0.79) / 0.07, 2.0)) * smoothstep(0.2, 0.05, abs(x + 0.1));
        c = mix(c, ${vec3(0xb8504f)} * (0.62 + 0.5 * y) + shine * 0.12, tongue);
        gl_FragColor = vec4(display(c), 1.0);
      }
    `,
  });
}
