import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial,
} from 'three';
import type { Uniforms } from './body.ts';
import { STUDIO } from './shaders.ts';

const KNIT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vWorld;
varying vec2 vUv;
varying float vInside;
uniform vec3 uWool;
uniform vec3 uWoolDeep;
uniform vec3 uWoolMist;
${STUDIO}
void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 wool = mix(uWool, uWoolDeep, smoothstep(-0.55, 0.6, vWorld.x));
  vec3 light = daylight(n, 0.15, 0.85);
  vec3 c = wool * light;
  c *= mix(1.0, 0.2, vInside);
  c = mix(c, uWoolMist * (0.42 + 0.5 * light), smoothstep(-1.75, -2.6, vWorld.y) * 0.9);
  gl_FragColor = vec4(display(c), 1.0);
}
`;

interface Rings { rows: number; columns: number; point: (row: number, column: number) => [number, number, number, number] }

function skin({ rows, columns, point }: Rings): BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const inside: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= columns; c++) {
      const [x, y, z, dark] = point(r / rows, c / columns);
      position.push(x, y, z);
      uv.push(c / columns, r / rows);
      inside.push(dark);
      if (r < rows && c < columns) {
        const a = r * (columns + 1) + c;
        const b = a + columns + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('inside', new Float32BufferAttribute(inside, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const material = (uniforms: Uniforms): ShaderMaterial => new ShaderMaterial({
  uniforms,
  side: DoubleSide,
  vertexShader: /* glsl */ `
    attribute float inside;
    varying vec3 vNormal;
    varying vec3 vWorld;
    varying vec2 vUv;
    varying float vInside;
    void main() {
      vUv = uv;
      vInside = inside;
      vNormal = mat3(modelMatrix) * normal;
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: KNIT,
});

const TILT = 0.34;

/**
 * Rolled collar. `from` and `to` are angles around the neck, 0 at the viewer.
 * `start` is where the roll begins; the front half leaves out its hidden inner wall.
 */
export function createCollar(from: number, to: number, start: number, uniforms: Uniforms): Mesh {
  const geometry = skin({
    rows: 40,
    columns: 240,
    point: (row, column) => {
      const a = from + (to - from) * column;
      const ribs = Math.cos(a * 46);
      const roll = start + row * (Math.PI * 0.98 - start);
      const lip = Math.max(0, Math.cos(roll - 0.15));
      const twist = Math.cos(a * 23 + roll * 0.9) * 0.014 * lip;
      const tube = 0.082 + ribs * 0.0045 + twist;
      const major = 0.368;
      const out = major + Math.sin(roll) * tube;
      const up = Math.cos(roll) * tube * 1.25 - Math.max(0, roll - 1.2) * 0.05;
      const x = Math.sin(a) * out;
      const z = Math.cos(a) * out * 0.92;
      const y = -1.385 + up - z * Math.sin(TILT) * 0.95;
      return [x, y, z - 0.03, Math.max(0, Math.min(1, (-roll - 0.5) * 1.8)) * Math.max(0, -Math.cos(a) + 0.3)];
    },
  });
  const mesh = new Mesh(geometry, material(uniforms));
  mesh.frustumCulled = false;
  return mesh;
}

export function createShoulders(uniforms: Uniforms): Mesh {
  const profile: [number, number][] = [
    [-1.4, 0.42], [-1.5, 0.43], [-1.6, 0.47], [-1.74, 0.57], [-1.92, 0.75],
    [-2.14, 0.95], [-2.36, 1.15], [-2.62, 1.34], [-3.0, 1.52], [-3.8, 1.72], [-5.2, 1.86],
  ];
  const geometry = skin({
    rows: 60,
    columns: 96,
    point: (row, column) => {
      const f = row * (profile.length - 1);
      const i = Math.min(profile.length - 2, Math.floor(f));
      const k = f - i;
      const s = k * k * (3 - 2 * k) * 0.35 + k * 0.65;
      const y = profile[i][0] + (profile[i + 1][0] - profile[i][0]) * s;
      const r = profile[i][1] + (profile[i + 1][1] - profile[i][1]) * s;
      const a = (column - 0.5) * Math.PI * 1.04;
      const depth = 0.92 - 0.3 * Math.min(1, Math.max(0, (-1.5 - y) / 1.0));
      const front = Math.max(0, 1 - (y + 1.45) / -0.5) * 0.1;
      return [Math.sin(a) * r, y - Math.cos(a) * front, Math.cos(a) * r * depth - 0.04, 0];
    },
  });
  const mesh = new Mesh(geometry, material(uniforms));
  mesh.frustumCulled = false;
  return mesh;
}
