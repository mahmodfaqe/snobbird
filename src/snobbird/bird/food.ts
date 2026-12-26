import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial } from 'three';
import type { Dish } from '../game/rules.ts';
import { bowl, burger, fork, gelato, pizza, platter, roll, shawarma, spaghetti, twirl } from './recipes.ts';
import { STUDIO, vec3 } from './shaders.ts';
import { toyMaterial, type Triple } from './toys.ts';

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

/** Places of the rolls on their plate, the ones on top first. */
export const ROLLS: { at: Triple; turn: Triple }[] = [
  { at: [0.0, 0.135, -0.03], turn: [0, 0.3, 0] },
  { at: [-0.01, 0.022, 0.08], turn: [0, 0.1, 0] },
  { at: [0.0, 0.022, -0.12], turn: [0, -0.08, 0] },
];

/** A dish as it is carried in. What lies on a plate or in a bowl is its child. */
export function createDish(dish: Dish): Edible {
  if (dish === 'pizza') return shaped(dish, pizza, toyMaterial(0xe9b04a));
  if (dish === 'shawarma') return shaped(dish, shawarma, toyMaterial(0x9a5226));
  if (dish === 'burger') return shaped(dish, burger, toyMaterial(0x8a4a22));
  if (dish === 'gelato') return shaped(dish, gelato, toyMaterial(0xf3c9cf));
  if (dish === 'pasta') {
    const plate = shaped('bowl', bowl, toyMaterial(0xd9a03a));
    plate.add(shaped('spaghetti', spaghetti, plate.material));
    return plate;
  }
  const plate = shaped('platter', platter, toyMaterial(0xf3ead2));
  for (const { at, turn } of ROLLS) {
    const one = shaped('roll', roll, plate.material);
    one.position.set(...at);
    one.rotation.set(...turn);
    plate.add(one);
  }
  return plate;
}

/** A fork with what is wound around it as its child. */
export function createFork(): Edible {
  const mesh = shaped('fork', fork, toyMaterial());
  const load = shaped('twirl', twirl, toyMaterial());
  load.position.set(0, 0.3, 0);
  mesh.add(load);
  return mesh;
}

/** How each dish is turned towards the viewer. */
export const SERVED: Record<Dish, Triple> = {
  pasta: [0.62, 0, 0], shawarma: [0.42, 0.5, -0.32], pizza: [-0.42, 0.16, 0.06],
  burger: [0.2, 0.35, 0.05], dolma: [0.75, 0, 0], gelato: [0.16, 0.3, -0.12],
};

/** What flies about when it is eaten. */
export const CRUMBS: Record<Dish, number[]> = {
  pasta: [0xd63a22, 0xb52a18, 0xf2cd6c], shawarma: [0x8a4420, 0x8cc04a, 0xfbf6e6, 0xe7c08a], pizza: [0xf3bf52, 0xc4833c, 0xa92a1c],
  burger: [0xd99a50, 0x9ccc4e, 0xf5a91f, 0x6b3a1e], dolma: [0x4d6426, 0x93a35a, 0xf7f0dc], gelato: [0xef8fa8, 0xf6ead0, 0xa9cb8c],
};
