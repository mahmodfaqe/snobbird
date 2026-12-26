import {
  CapsuleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, ShaderMaterial, SphereGeometry, Vector3,
  type Object3D,
} from 'three';
import { random } from '../../shared/random.ts';
import { ribbons, type Uniforms } from './body.ts';
import type { Strands } from './fur.ts';
import { SHELTER } from './knit.ts';
import { mix } from './sdf.ts';
import { STRAND, STUDIO } from './shaders.ts';

/** What tall windows and the runway show below the sweater: a cloud of long plumes on two thin legs. */
const BODY = { y: -3.92, rx: 0.98, ry: 0.72, rz: 0.72 };

function plumes(thin: number): Strands {
  const rand = random(44);
  const many = Math.round(5200 * thin);
  const out: Strands = {
    count: many,
    root: new Float32Array(many * 3), reach: new Float32Array(many * 3), curl: new Float32Array(many * 3),
    normal: new Float32Array(many * 3), look: new Float32Array(many * 4),
  };
  for (let i = 0; i < many; i++) {
    // thin out towards the back, which nobody sees
    const a = (rand() + rand() - 1) * Math.PI * 0.98;
    const b = mix(0.22, 0.97, (i + rand()) / many) * Math.PI;
    const n = [(Math.sin(a) * Math.sin(b)) / BODY.rx, Math.cos(b) / BODY.ry, (Math.cos(a) * Math.sin(b)) / BODY.rz];
    const l = Math.hypot(...n);
    const tuft = Math.sin(a * 13 + Math.sin(b * 9) * 2) * Math.sin(b * 17 + a * 5);
    const long = mix(0.24, 0.46, rand()) * mix(0.8, 1.1, Math.sin(b));
    n.forEach((v, k) => {
      const away = v / l;
      const down = k === 1 ? -1 : 0;
      const stray = (rand() - 0.5) * 0.5;
      out.root[i * 3 + k] = [Math.sin(a) * Math.sin(b) * BODY.rx, BODY.y + Math.cos(b) * BODY.ry, Math.cos(a) * Math.sin(b) * BODY.rz][k];
      out.reach[i * 3 + k] = (away * 0.62 + down * 0.7 + stray) * long;
      out.curl[i * 3 + k] = (away * (0.15 + tuft * 0.3) + down * 0.45 + stray * 0.5) * long;
      out.normal[i * 3 + k] = away;
    });
    out.look.set([mix(0.55, 1, rand()) * mix(1, 0.7, Math.max(0, tuft)), mix(0.004, 0.0075, rand()) / thin, mix(0.1, 0.9, 0.5 + tuft * 0.4 + (rand() - 0.5) * 0.3), 0], i * 4);
  }
  return out;
}

const plumage = (uniforms: Uniforms): ShaderMaterial => new ShaderMaterial({
  uniforms,
  side: DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec3 root;
    attribute vec3 reach;
    attribute vec3 curl;
    attribute vec3 face;
    attribute vec4 look;
    uniform vec3 uDown;
    uniform vec3 uDownCool;
    uniform float uThin;
    varying vec3 vColor;
    ${STUDIO}
    ${SHELTER}
    ${STRAND}
    void main() {
      float t = position.y;
      vec4 world = modelMatrix * vec4(root + reach * t + curl * t * t, 1.0);
      vec3 tangent = normalize(mat3(modelMatrix) * (reach + 2.0 * curl * t));
      vec3 n = normalize(mat3(modelMatrix) * face);
      vec3 v = normalize(cameraPosition - world.xyz);
      world.xyz += normalize(cross(tangent, v) + vec3(1e-5)) * position.x * look.y * mix(1.0, uThin, 0.6) * (1.0 - t * 0.6);
      vec2 lit = shelterFrom(world.xyz, n, 2.0);
      // the hem of the sweater throws its shade on the first of them
      float open = look.x * lit.x * smoothstep(-3.42, -3.9, world.y);
      vec3 base = mix(uDownCool * 0.42, uDown * 0.95, smoothstep(0.2, 1.0, t) * 0.7);
      vColor = display(strand(base, look.z, n, tangent, v, t, mix(0.25, 1.0, open), lit.y));
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: 'varying vec3 vColor; void main() { gl_FragColor = vec4(vColor, 1.0); }',
});

/** Bare skin with rings of scales, and the dark ball under the plumes. */
const bare = (uniforms: Uniforms, part: string, dark: number, rings: number): ShaderMaterial => new ShaderMaterial({
  uniforms,
  vertexShader: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vRest;
    varying float vHeight;
    void main() {
      vRest = position;
      vNormal = mat3(modelMatrix) * normal;
      vec4 world = modelMatrix * vec4(position, 1.0);
      vHeight = world.y;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vRest;
    varying float vHeight;
    uniform vec3 ${part};
    ${STUDIO}
    void main() {
      vec3 n = normalize(vNormal);
      float ring = abs(fract(vRest.y * 9.0 + 0.04 * sin(vRest.x * 60.0)) - 0.5);
      n.y += (ring - 0.25) * 0.7 * ${rings.toFixed(1)};
      vec3 c = ${part} * ${dark.toFixed(2)} * daylight(normalize(n), 0.2, smoothstep(-4.4, -5.1, vHeight) * 0.7 + 0.3);
      gl_FragColor = vec4(display(c * mix(1.0, mix(0.7, 1.0, smoothstep(0.02, 0.12, ring)), ${rings.toFixed(1)})), 1.0);
    }
  `,
});

const HIP = { x: 0.33, y: -4.22 };
const THIGH = 1.52;
const SHANK = 1.46;
/** Height of the ankle when the foot stands on the ground. */
const GROUND = -7.12;

/** Two toes, as an ostrich has them, and the shank above them. The ankle is the origin. */
function foot(skin: ShaderMaterial, horn: ShaderMaterial): Group {
  const group = new Group();
  const toe = (x: number, turn: number, long: number, thick: number): void => {
    const shape = new CapsuleGeometry(thick, long, 10, 20).rotateX(Math.PI / 2).translate(0, 0, long / 2);
    const claw = new ConeGeometry(thick * 0.62, thick * 1.9, 14).rotateX(Math.PI / 2 + 0.25).translate(0, -thick * 0.15, long + thick * 1.5);
    for (const [g, material] of [[shape, skin], [claw, horn]] as const) {
      const mesh = new Mesh(g.scale(1.1, 0.72, 1).rotateY(turn).translate(x, -0.03, 0.02), material);
      mesh.frustumCulled = false;
      group.add(mesh);
    }
  };
  toe(-0.035, -0.1, 0.36, 0.095);
  toe(0.09, 0.42, 0.22, 0.066);
  return group;
}

const from = new Vector3();
const to = new Vector3();
const knee = new Vector3();
const up = new Vector3(0, 1, 0);

/** One leg: two straight parts, a joint that gives way to the back, and a foot. */
class Leg {
  readonly parts: Object3D[];
  private readonly thigh: Mesh;
  private readonly shank: Mesh;
  private readonly joint: Mesh;
  private readonly foot: Group;
  private readonly side: number;

  constructor(side: number, skin: ShaderMaterial, horn: ShaderMaterial) {
    this.side = side;
    this.thigh = new Mesh(new CylinderGeometry(0.135, 0.092, THIGH, 24, 20).translate(0, -THIGH / 2, 0), skin);
    this.shank = new Mesh(new CylinderGeometry(0.088, 0.08, SHANK, 24, 20).translate(0, -SHANK / 2, 0), skin);
    this.joint = new Mesh(new SphereGeometry(0.128, 24, 18).scale(1, 1.2, 1.05), skin);
    this.foot = foot(skin, horn);
    this.foot.scale.x = side;
    this.parts = [this.thigh, this.shank, this.joint, this.foot];
    for (const mesh of [this.thigh, this.shank, this.joint]) mesh.frustumCulled = false;
  }

  /** phase from 0 to 1 is one step of this leg: in the first half it is in the air. */
  set(phase: number, stride: number, bob: number): void {
    const air = phase < 0.5;
    const k = air ? phase * 2 : phase * 2 - 1;
    const ahead = air ? -Math.cos(k * Math.PI) : Math.cos(k * Math.PI);
    const lifted = air ? Math.sin(k * Math.PI) * 0.62 * stride : 0;
    from.set(HIP.x * this.side, HIP.y, 0);
    // on a catwalk each foot is set down in front of the other
    to.set(mix(0.36, 0.13, stride) * this.side, GROUND - bob + lifted, ahead * 0.42 * stride);
    const way = to.clone().sub(from);
    const far = Math.min((THIGH + SHANK) * 0.999, way.length());
    way.normalize();
    to.copy(from).addScaledVector(way, far);
    const along = (THIGH * THIGH + far * far - SHANK * SHANK) / (2 * far);
    knee.set(0.12 * this.side, 0, -1);
    knee.addScaledVector(way, -knee.dot(way)).normalize().multiplyScalar(Math.sqrt(Math.max(0, THIGH * THIGH - along * along)));
    knee.addScaledVector(way, along).add(from);
    this.thigh.position.copy(from);
    this.thigh.quaternion.setFromUnitVectors(up, from.clone().sub(knee).normalize());
    this.shank.position.copy(knee);
    this.shank.quaternion.setFromUnitVectors(up, knee.clone().sub(to).normalize());
    this.joint.position.copy(knee);
    this.foot.position.copy(to);
    this.foot.rotation.x = air ? Math.sin(k * Math.PI) * 0.75 * stride : 0;
  }
}

export interface Skirt {
  group: Group;
  /** step counts the steps, stride runs from standing at 0 to a full walk at 1, bob is how far the body has sunk. */
  walk(step: number, stride: number, bob: number): void;
}

export function createSkirt(uniforms: Uniforms, thin: number): Skirt {
  const group = new Group();
  const ball = new SphereGeometry(1, 40, 24).scale(BODY.rx * 0.97, BODY.ry * 0.97, BODY.rz * 0.97).translate(0, BODY.y, 0);
  group.add(new Mesh(ribbons(plumes(thin)), plumage(uniforms)), new Mesh(ball, bare(uniforms, 'uDownCool', 0.25, 0)));
  for (const mesh of group.children) mesh.frustumCulled = false;
  const skin = bare(uniforms, 'uBare', 1, 1);
  const horn = bare(uniforms, 'uHornEdge', 0.7, 0);
  const legs = [-1, 1].map((side) => new Leg(side, skin, horn));
  group.add(...legs.flatMap((leg) => leg.parts));
  const walk = (step: number, stride: number, bob: number): void =>
    legs.forEach((leg, i) => leg.set((((step / 2 + i / 2) % 1) + 1) % 1, stride, bob));
  walk(0, 0, 0);
  return { group, walk };
}
