import {
  AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CylinderGeometry, DoubleSide, FrontSide, Group, IcosahedronGeometry,
  InstancedBufferAttribute, InstancedMesh, LatheGeometry, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry,
  Vector2, Vector3, type Side,
} from 'three';
import { random } from '../../shared/random.ts';
import { linear } from './plumes.ts';
import { STUDIO } from './shaders.ts';
import { compose, type Piece, type Triple } from './toys.ts';
import { blend, bowknot, PEARL, PINK, ribbon, SATIN, trinketMaterial } from './trinkets.ts';

const GOLD = 0xe3a93a;
const SILVER = 0xdfe4ec;
const LILAC = 0xe6d3ee;

/** The jar stands on y = 0. How much of it is full, for each of the layers from the ground up. */
const LAYERS: [number, number][] = [[0.09, 0.36], [0.36, 0.63], [0.63, 0.88]];

const solid = (pieces: Piece[]): Mesh<BufferGeometry, ShaderMaterial> => {
  const mesh = new Mesh(compose(pieces), trinketMaterial());
  mesh.frustumCulled = false;
  return mesh;
};

/** Clear glass: hardly there in the middle, grey at the edges, with the windows of the studio in it. */
const glass = (side: Side): ShaderMaterial => new ShaderMaterial({
  side, transparent: true, depthWrite: false, premultipliedAlpha: true,
  vertexShader: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vWorld;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      vNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vWorld;
    ${STUDIO}
    void main() {
      vec3 n = normalize(vNormal);
      vec3 v = normalize(cameraPosition - vWorld);
      if (dot(n, v) < 0.0) n = -n;
      float edge = 1.0 - dot(n, v);
      vec3 r = reflect(-v, n);
      float body = 0.055 + 0.5 * pow(edge, 3.0);
      vec3 c = mix(vec3(0.86, 0.94, 0.93), vec3(0.42, 0.5, 0.5), smoothstep(0.55, 1.0, edge)) * body;
      vec3 light = KEY_COLOR * panel(r, KEY, KEY_U, KEY_V, vec2(0.17, 0.66), 0.06) * 0.85;
      light += SIDE_COLOR * panel(r, SIDE, SIDE_U, SIDE_V, vec2(0.12, 0.8), 0.05) * 0.55;
      light += GLOW * pow(edge, 5.0) * 0.35;
      float a = clamp(body + max(light.r, max(light.g, light.b)) * 0.85, 0.0, 1.0);
      gl_FragColor = vec4(min(c + light, vec3(a)), a);
    }
  `,
});

const PROFILE: [number, number][] = [
  [0, 0.025], [0.32, 0.025], [0.375, 0.045], [0.402, 0.1], [0.41, 0.18], [0.41, 0.91], [0.396, 0.98], [0.348, 1.035], [0.337, 1.06], [0.337, 1.145],
  [0.352, 1.165], [0.363, 1.19], [0.361, 1.22], [0.345, 1.238], [0.325, 1.234], [0.315, 1.21], [0.313, 1.07], [0.326, 1.03], [0.376, 0.968], [0.39, 0.91],
  [0.39, 0.13], [0.365, 0.085], [0, 0.072],
];

type Rand = () => number;

/** One thing nobody has worn for years, somewhere in the jar. a is the way it looks out of the glass. */
const ODDS: ((at: Triple, a: number, rand: Rand, layer: number) => Piece[])[] = [
  (at, _a, rand) => [{ shape: new SphereGeometry(0.028 + rand() * 0.032, 16, 11), at, paint: [0xf8f1e6, 0xf6e3df, 0xf4ead2][Math.floor(rand() * 3)], gloss: PEARL }],
  (at, a, rand, layer) => [{
    shape: new TorusGeometry(0.036 + rand() * 0.034, 0.009 + rand() * 0.007, 7, 24), at, turn: [rand() * 1.4 - 0.7, a + rand() - 0.5, 0],
    paint: [GOLD, 0xd99a6c, SILVER][layer], gloss: 1,
  }],
  (at, a, rand, layer) => {
    const r = 0.042 + rand() * 0.02;
    const turn: Triple = [rand() * 0.7 - 0.35, a + rand() * 0.6 - 0.3, 0];
    return [
      { shape: new CylinderGeometry(r, r, 0.012, 24).rotateX(Math.PI / 2), at, turn, paint: [0xe9d9bb, 0xf0e4d4, 0x77747a][layer], gloss: layer === 2 ? 1 : 0.7 },
      { shape: new TorusGeometry(r, 0.007, 6, 24), at, turn, paint: [GOLD, 0xd99a6c, 0xc9c7cb][layer], gloss: 1 },
    ];
  },
  (at, _a, rand) => [{ shape: new SphereGeometry(0.02 + rand() * 0.013, 12, 9), at, paint: [0xb0162b, 0x7c2f55, 0x2f7a3a, 0x3c6fb5][Math.floor(rand() * 4)], gloss: 0.93 }],
  (at, a, rand) => [{ shape: new IcosahedronGeometry(0.02 + rand() * 0.013, 0), at, turn: [rand() * 3, a, 0], paint: [0xf4f9ff, 0xf6d3e4, 0xbcd6ff][Math.floor(rand() * 3)], gloss: 3 }],
];
/** how many of each of them a layer has at the glass */
const SHARE = [[26, 17, 7, 6, 8], [20, 12, 11, 9, 10], [16, 9, 13, 11, 12]];

/** What lies in the jar, in three layers: gold at the bottom, cream and rose gold in the middle, old silver on top. */
function filling(layer: number): Piece[] {
  const [low, high] = LAYERS[layer];
  const rand = random(41 + layer * 7);
  const pieces: Piece[] = [
    // the dark between them
    { shape: new CylinderGeometry(0.27, 0.27, high - low - 0.02, 24), at: [0, (low + high) / 2 - 0.01, 0], paint: [0x7a5626, 0x7d543d, 0x55505a][layer], gloss: 0.55 },
  ];
  ODDS.forEach((make, n) => {
    const many = SHARE[layer][n];
    for (let i = 0; i < many; i++) {
      const a = ((i + rand() * 0.9) / many) * Math.PI * 2 + n;
      const r = 0.345 - rand() * 0.04;
      pieces.push(...make([Math.sin(a) * r, low + 0.03 + rand() * (high - low - 0.04), Math.cos(a) * r], a, rand, layer));
    }
    // fewer behind these, and some on top, where the layer above may be gone
    for (let i = 0; i < many * 0.9; i++) {
      const a = rand() * Math.PI * 2;
      const on = i % 2 === 0;
      const r = on ? Math.sqrt(rand()) * 0.3 : 0.29;
      pieces.push(...make([Math.sin(a) * r, on ? high - 0.01 + rand() * 0.03 : low + rand() * (high - low), Math.cos(a) * r], on ? rand() * 6 : a, rand, layer));
    }
  });
  // chains that wind around everything else
  for (let n = 0; n < [2, 3, 5][layer]; n++) {
    const from = rand() * Math.PI * 2;
    const y = low + 0.05 + rand() * (high - low - 0.1);
    for (let i = 0; i < 34; i++) {
      const a = from + i * 0.107;
      const up = y + Math.sin(i * 0.23 + n * 2) * 0.05;
      pieces.push({
        shape: new TorusGeometry(0.019, 0.0066, 6, 13), at: [Math.sin(a) * 0.364, up, Math.cos(a) * 0.364], turn: [i % 2 ? 0.9 : -0.5, a, Math.cos(i * 0.23 + n * 2) * 0.5], size: [1.35, 1, 1],
        paint: layer === 0 ? GOLD : layer === 1 ? [0xd99a6c, SILVER][n % 2] : [0xa3a1a6, SILVER][n % 2], gloss: 1,
      });
    }
  }
  // a strap of suede has gone in as well
  if (layer === 1) {
    pieces.push({
      shape: ribbon((s, k) => {
        const a = -0.55 + s * 1.25;
        return [Math.sin(a) * 0.374, low + 0.13 + k * 0.055 + Math.sin(s * 3) * 0.02, Math.cos(a) * 0.374];
      }, 24, 4), paint: 0xc49a76, gloss: 0.12,
    });
  }
  return pieces;
}

export interface Jar {
  group: Group;
  /** the layers of what is in it, from the ground up, and what fills each of them */
  layers: Mesh[];
  fill: (() => void)[];
  /** the ribbon around its neck */
  bow: Mesh;
}

export function createJar(): Jar {
  const group = new Group();
  const layers = LAYERS.map(() => {
    const mesh = new Mesh(new BufferGeometry(), trinketMaterial());
    mesh.frustumCulled = false;
    return mesh;
  });
  const shape = new LatheGeometry(PROFILE.map(([r, y]) => new Vector2(r, y)), 80);
  const [back, front] = [BackSide, FrontSide].map((side, i) => {
    const mesh = new Mesh(shape, glass(side));
    mesh.frustumCulled = false;
    mesh.renderOrder = 5 + i;
    return mesh;
  });
  const turned = 0.18;
  const bow = solid([
    { shape: ribbon((s, k) => {
      const a = s * Math.PI * 2;
      return [Math.sin(a) * 0.346, 1.1 + k * 0.047, Math.cos(a) * 0.346];
    }, 72, 2), paint: PINK, gloss: SATIN },
    ...bowknot({ paint: PINK, long: 0.32, wide: 0.105, tails: [0.62, 0.74] }).map((piece): Piece => {
      const [x, y, z] = piece.at ?? [0, 0, 0];
      return { ...piece, at: [x + turned * 0.3, y + 1.1, z + 0.34] };
    }),
  ]);
  group.add(...layers, back, front, bow);
  return { group, layers, fill: layers.map((layer, i) => () => { layer.geometry = compose(filling(i)); }), bow };
}

/** A small round table of marble and gold. Its top is at y = 0. */
export function createTable(): Group {
  const group = new Group();
  const vein = (x: number, z: number): number => {
    const w = Math.abs(Math.sin(x * 5.2 + Math.sin(z * 6.4 + 1.3) * 1.6 + z * 2.1));
    return blend(0xb98d86, 0xf7efe6, Math.min(1, w * 5 + 0.15));
  };
  const top = new LatheGeometry([[0, 0], [0.63, 0], [0.652, -0.008], [0.66, -0.026], [0.652, -0.046], [0.62, -0.056], [0, -0.056]].map(([r, y]) => new Vector2(r, y)), 80);
  group.add(solid([
    { shape: subdivided(top), paint: (x, _y, z) => vein(x, z), gloss: 0.72 },
    { shape: new TorusGeometry(0.655, 0.012, 10, 90).rotateX(Math.PI / 2), at: [0, -0.052, 0], paint: GOLD, gloss: 1 },
    { shape: new LatheGeometry([[0.2, -0.06], [0.09, -0.1], [0.05, -0.16], [0.043, -0.42], [0.075, -0.47], [0.043, -0.52], [0.04, -1.4]].map(([r, y]) => new Vector2(r, y)), 36), paint: GOLD, gloss: 1 },
  ]), pool(0.52));
  return group;
}

/** A disc with rings of points close enough together for a drawing on it. */
function subdivided(top: BufferGeometry): BufferGeometry {
  const rings: [number, number][] = Array.from({ length: 26 }, (_, i) => [(i / 25) * 0.63, 0]);
  const flat = new LatheGeometry(rings.map(([r, y]) => new Vector2(r, y + 0.0006)), 110);
  const g = compose([{ shape: top, paint: 0 }, { shape: flat, paint: 0 }]);
  return g;
}

/** The soft shade under whatever stands there. */
function pool(r: number): Mesh {
  const mesh = new Mesh(new PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main() { float d = length(vUv); gl_FragColor = vec4(0.16, 0.06, 0.05, smoothstep(1.0, 0.55, d) * 0.5); }',
  }));
  mesh.position.y = 0.003;
  mesh.renderOrder = 1;
  return mesh;
}

export interface Giftbox {
  group: Group;
  /** each turns around the edge it stands on: front, right, back, left */
  walls: Group[];
  lid: Group;
}

const BOX = { wide: 0.98, high: 1.36 };

/** Pink paper and a ribbon. The jar fits in. */
export function createGiftbox(): Giftbox {
  const { wide, high } = BOX;
  const group = new Group();
  const paper = (_x: number, y: number): number => blend(0xb8357a, 0xe45a9e, Math.min(1, Math.max(0, y / high)));
  const walls = Array.from({ length: 4 }, (_, i) => {
    const turned = new Group();
    turned.rotation.y = (i * Math.PI) / 2;
    const wall = new Group();
    wall.position.z = wide / 2;
    wall.add(solid([
      { shape: new BoxGeometry(wide, high, 0.022, 1, 12, 1).translate(0, high / 2, 0), paint: paper, gloss: 0.5 },
      { shape: new BoxGeometry(0.15, high, 0.006).translate(0, high / 2, 0.015), paint: LILAC, gloss: SATIN },
    ]));
    turned.add(wall);
    group.add(turned);
    return wall;
  });
  const lid = new Group();
  const side = wide + 0.05;
  // where it lies, for whoever puts it back
  lid.position.y = lid.userData.y = high;
  lid.add(solid([
    { shape: new BoxGeometry(side, 0.2, side), at: [0, -0.06, 0], paint: 0xe45a9e, gloss: 0.5 },
    { shape: new BoxGeometry(0.15, 0.206, side + 0.012), at: [0, -0.06, 0], paint: LILAC, gloss: SATIN },
    { shape: new BoxGeometry(side + 0.012, 0.206, 0.15), at: [0, -0.06, 0], paint: LILAC, gloss: SATIN },
    ...bowknot({ paint: LILAC, long: 0.44, wide: 0.15, tails: [0.46, 0.56] }).map((piece): Piece => {
      const [x, y, z] = piece.at ?? [0, 0, 0];
      // its knot sits on the edge, so that the ends fall down in front
      return { ...piece, at: [x, y + 0.08, z + side / 2 + 0.01] };
    }),
  ]));
  group.add(lid);
  return { group, walls, lid };
}

/** Beams that turn slowly behind something worth looking at. */
export function createRays(): Mesh<BufferGeometry, ShaderMaterial> {
  const mesh = new Mesh<BufferGeometry, ShaderMaterial>(new PlaneGeometry(1, 1), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uBeams: { value: 1 }, uColour: { value: new Vector3(1, 1, 1) } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uShow;
      uniform float uBeams;
      uniform vec3 uColour;
      varying vec2 vAt;
      void main() {
        float d = length(vAt);
        float a = atan(vAt.y, vAt.x);
        float beams = pow(0.5 + 0.5 * sin(a * 9.0 + uTime * 0.5), 3.0) * 0.6 + pow(0.5 + 0.5 * sin(a * 5.0 - uTime * 0.35 + 1.0), 4.0) * 0.5;
        float glow = pow(max(0.0, 1.0 - d), 2.2);
        float light = glow * 0.55 + beams * pow(max(0.0, 1.0 - d), 1.4) * uBeams * 0.55;
        gl_FragColor = vec4(uColour, light * uShow);
      }
    `,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

export const colour = (hex: number): Vector3 => new Vector3(...linear(hex));

const MANY = 90;

/** Small stars that flash up and go out, thrown from a place or scattered around it. */
export class Glints {
  readonly mesh: InstancedMesh;
  private readonly pool = Array.from({ length: MANY }, () => ({ at: new Vector3(), speed: new Vector3(), age: 1, life: 0, size: 0, spin: 0 }));
  private next = 0;
  private readonly tone: InstancedBufferAttribute;
  private readonly matrix = new Matrix4();
  private readonly turn = new Matrix4();

  constructor() {
    const g = new PlaneGeometry(1, 1);
    this.tone = new InstancedBufferAttribute(new Float32Array(MANY * 3).fill(1), 3);
    g.setAttribute('tone', this.tone);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
      vertexShader: 'attribute vec3 tone; varying vec2 vAt; varying vec3 vTone; void main() { vAt = uv * 2.0 - 1.0; vTone = tone; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vAt;
        varying vec3 vTone;
        void main() {
          vec2 p = abs(vAt);
          float star = 0.012 / (p.x * p.y + 0.012) * smoothstep(1.0, 0.1, length(vAt));
          float core = smoothstep(0.34, 0.0, length(vAt));
          float a = clamp(star * star * 0.9 + core, 0.0, 1.0);
          gl_FragColor = vec4(mix(vTone, vec3(1.0), core * 0.8), a);
        }
      `,
    }), MANY);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 9;
  }

  /** far is how fast they fly off, or, when they only twinkle, how wide they are scattered */
  burst(at: Vector3, many: number, colours: number[], far: number, twinkling = false): void {
    for (let i = 0; i < many; i++) {
      const glint = this.pool[this.next];
      const a = Math.random() * Math.PI * 2;
      const r = far * (0.3 + Math.random() * 0.7);
      glint.at.copy(at);
      if (twinkling) {
        glint.at.x += Math.cos(a) * r;
        glint.at.y += Math.sin(a) * r;
        glint.speed.set(0, 0.05, 0);
      } else glint.speed.set(Math.cos(a) * r, Math.sin(a) * r + 0.25, 0.3);
      glint.age = twinkling ? -Math.random() * 0.7 : 0;
      glint.life = 0.45 + Math.random() * 0.55;
      glint.size = 0.1 + Math.random() * 0.17;
      glint.spin = Math.random() * 0.6 - 0.3;
      this.tone.setXYZ(this.next, ...linear(colours[Math.floor(Math.random() * colours.length)]));
      this.next = (this.next + 1) % MANY;
    }
    this.tone.needsUpdate = true;
  }

  update(dt: number): void {
    let any = false;
    this.pool.forEach((glint, i) => {
      glint.age += dt;
      const k = glint.age / glint.life;
      const size = k > 0 && k < 1 ? glint.size * Math.sin(k * Math.PI) : 0;
      if (k < 1) {
        any = true;
        glint.speed.multiplyScalar(Math.exp(-dt * 2.2));
        if (k > 0) glint.at.addScaledVector(glint.speed, dt);
      }
      this.matrix.makeScale(size, size, size).premultiply(this.turn.makeRotationZ(glint.spin * k)).setPosition(glint.at);
      this.mesh.setMatrixAt(i, this.matrix);
    });
    this.mesh.visible = any;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear(): void {
    for (const glint of this.pool) glint.age = glint.life;
  }
}
