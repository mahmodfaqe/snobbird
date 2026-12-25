import {
  BufferAttribute, BufferGeometry, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, ShaderMaterial, type IUniform,
} from 'three';
import type { Strands } from './fur.ts';
import type { Sculpt } from './meshFile.ts';
import { PLUMAGE, POSE, STUDIO, vec3 } from './shaders.ts';

export type Uniforms = Record<string, IUniform>;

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

export function createBeak(beak: Sculpt, uniforms: Uniforms): Mesh {
  const mesh = new Mesh(geometry(beak), new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float open;
      varying vec3 vNormal;
      varying vec3 vWorld;
      varying vec3 vRest;
      varying float vOpen;
      void main() {
        vRest = position;
        vOpen = open;
        vNormal = mat3(modelMatrix) * normal;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorld;
      varying vec3 vRest;
      varying float vOpen;
      uniform vec3 uHorn;
      uniform vec3 uHornEdge;
      uniform vec3 uHornTop;
      uniform vec3 uCrease;
      ${STUDIO}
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
      float mouth(float x) {
        float a = abs(x);
        return -0.352 - 0.03 * exp(-x * x / 0.016) - 0.135 * pow(a / 0.7, 2.6);
      }
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(cameraPosition - vWorld);
        float grain = noise(vRest * 34.0) * 0.6 + noise(vRest * 90.0) * 0.4;
        n = normalize(n + (vec3(noise(vRest * 60.0), noise(vRest * 60.0 + 9.0), noise(vRest * 60.0 + 17.0)) - 0.5) * 0.012);
        float open = vOpen;
        float line = vRest.y - mouth(vRest.x);
        float reach = smoothstep(0.7, 0.6, abs(vRest.x)) * step(0.3, vRest.z);
        float gap = smoothstep(0.013, 0.003, abs(line + 0.004)) * reach;
        float lipShade = smoothstep(0.075, 0.0, -line) * step(line, 0.0) * reach;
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
  }));
  mesh.frustumCulled = false;
  return mesh;
}
