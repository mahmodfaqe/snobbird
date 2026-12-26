import {
  BufferGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, Quaternion, Vector3, Vector4, type ShaderMaterial,
} from 'three';
import type { Uniforms } from './body.ts';
import { createHand, type Hand } from './hand.ts';
import { knitted, PLAIN, STITCH } from './knit.ts';
import type { ArmPose } from './pose.ts';

const SHOULDER = new Vector3(0.585, -2.055, -0.02);
const UPPER = 0.95;
const LOWER = 0.98;
const RIBS = 22;
/** From the wrist back to the middle of the ribs. */
const CUFF = 0.085;
/** Radius of the round end that lies in the shoulder. */
const ROUND = 0.262;

/** Along the arm from 0 at the shoulder to 1 at the wrist: radius, ribs, darkness. */
interface Ring { t: number; r: number; ribs: number; dark: number }

const PROFILE: Ring[] = [
  ...Array.from({ length: 9 }, (_, i) => {
    const a = ((i + 0.4) / 9) * Math.PI * 0.5;
    return { t: (-ROUND * Math.cos(a)) / (2 * UPPER), r: ROUND * Math.sin(a), ribs: 0, dark: 0 };
  }),
  ...sleeve(),
  ...([
    [0.915, 0.148, 0], [0.922, 0.158, 0], [0.94, 0.162, 0], [0.96, 0.162, 0], [0.98, 0.16, 0], [0.994, 0.154, 0],
    [1.0, 0.144, 0], [0.998, 0.132, 0.5], [0.985, 0.124, 1], [0.94, 0.12, 1],
  ] as const).map(([t, r, dark]) => ({ t, r, ribs: 1, dark })),
];

function sleeve(): Ring[] {
  const knots: [number, number][] = [
    [0, 0.262], [0.14, 0.255], [0.3, 0.238], [0.5, 0.222], [0.64, 0.216], [0.76, 0.218], [0.84, 0.212], [0.885, 0.19], [0.915, 0.15],
  ];
  return Array.from({ length: 34 }, (_, i) => {
    const t = (i / 33) * 0.915;
    const n = Math.max(0, knots.findIndex(([at]) => at >= t) - 1);
    const [[t0, r0], [t1, r1]] = [knots[n], knots[n + 1]];
    const k = (t - t0) / (t1 - t0);
    const ease = k * k * (3 - 2 * k);
    return { t, r: r0 + (r1 - r0) * (k * 0.5 + ease * 0.5), ribs: 0, dark: 0 };
  });
}

/** A tube that the shader lays along the arm. */
function tube(): BufferGeometry {
  const columns = 110;
  const ring: number[] = [];
  const drift: number[] = [];
  const weave: number[] = [];
  const index: number[] = [];
  PROFILE.forEach(({ t, r, ribs, dark }, row) => {
    const before = PROFILE[Math.max(0, row - 1)];
    const after = PROFILE[Math.min(PROFILE.length - 1, row + 1)];
    for (let c = 0; c <= columns; c++) {
      const a = ((c / columns) * 2 - 1) * Math.PI;
      const across = ribs ? (a * RIBS) / (Math.PI * 2) + 0.5 : (a * r) / STITCH.wide;
      ring.push(t, a, r, ribs);
      drift.push(after.t - before.t, after.r - before.r, dark);
      weave.push(across, (-t * (UPPER + LOWER)) / STITCH.high, ribs ? PLAIN : across);
      if (row < PROFILE.length - 1 && c < columns) {
        const p = row * (columns + 1) + c;
        const q = p + columns + 1;
        index.push(p, q, p + 1, p + 1, q, q + 1);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(new Float32Array((ring.length / 4) * 3), 3));
  g.setAttribute('ring', new Float32BufferAttribute(ring, 4));
  g.setAttribute('drift', new Float32BufferAttribute(drift, 3));
  g.setAttribute('weave', new Float32BufferAttribute(weave, 3));
  g.setIndex(index);
  return g;
}

const LAID = /* glsl */ `
attribute vec4 ring;
attribute vec3 drift;
attribute vec3 weave;
/** shoulder, elbow, wrist, and the direction across the bend */
uniform vec3 uJoint[4];
varying vec3 vNormal;
varying vec3 vAcross;
varying vec3 vWorld;
varying vec3 vWeave;
varying float vInside;

const float SOFT = 0.17;

vec3 lay(float t, float a, float r) {
  vec3 upper = uJoint[1] - uJoint[0];
  vec3 lower = uJoint[2] - uJoint[1];
  float x = clamp((t - 0.5 + SOFT) / (2.0 * SOFT), 0.0, 1.0);
  float past = t > 0.5 + SOFT ? 2.0 * t - 1.0 : 4.0 * SOFT * (x * x * x - 0.5 * x * x * x * x);
  float turned = x * x * (3.0 - 2.0 * x);
  vec3 middle = uJoint[0] + upper * (2.0 * t - past) + lower * past;
  vec3 ahead = normalize(mix(upper, lower, turned));
  vec3 back = cross(uJoint[3], ahead);
  // the wool is pressed together in the crook of the arm
  float bent = 0.5 - 0.5 * dot(normalize(upper), normalize(lower));
  float crook = exp(-pow((t - 0.5) / 0.13, 2.0)) * bent;
  float within = smoothstep(0.2, -0.9, sin(a));
  r *= 1.0 - 0.3 * crook * within + 0.1 * crook * (1.0 - within);
  r += 0.016 * sin((t - 0.5) * 74.0 + sin(a) * 1.4) * crook * smoothstep(0.75, -0.2, sin(a));
  return middle + (cos(a) * uJoint[3] + sin(a) * back) * r;
}

void main() {
  float r = ring.z + ring.w * 0.0055 * cos(ring.y * ${RIBS.toFixed(1)});
  vec3 p = lay(ring.x, ring.y, r);
  vec2 nudge = normalize(drift.xy) * 0.006;
  vec3 down = lay(ring.x + nudge.x, ring.y, r + nudge.y) - lay(ring.x - nudge.x, ring.y, r - nudge.y);
  float e = 0.03;
  float ribs = ring.w * 0.0055;
  vec3 around = lay(ring.x, ring.y + e, ring.z + ribs * cos((ring.y + e) * ${RIBS.toFixed(1)}))
    - lay(ring.x, ring.y - e, ring.z + ribs * cos((ring.y - e) * ${RIBS.toFixed(1)}));
  vNormal = mat3(modelMatrix) * normalize(cross(down, around));
  vAcross = mat3(modelMatrix) * normalize(around);
  vWeave = weave;
  vInside = drift.z;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/** One arm in the space where x runs outwards. Its holder mirrors the one on the left. */
class Arm {
  readonly holder = new Group();
  readonly hand: Hand;
  /** the ribs of the sleeve, for a bracelet: y runs along the arm and z to where the back of the hand looks */
  readonly cuff = new Group();
  private readonly joints = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  private readonly side: number;

  constructor(which: number, shape: BufferGeometry, uniforms: Uniforms, thin: number) {
    this.side = which ? 1 : -1;
    const wool: ShaderMaterial = knitted({ ...uniforms, uJoint: { value: this.joints } }, LAID, which, this.side);
    const mesh = new Mesh(shape, wool);
    mesh.frustumCulled = false;
    this.hand = createHand(which, uniforms, thin);
    this.cuff.matrixAutoUpdate = false;
    this.holder.add(mesh, this.hand.group, this.cuff);
    this.holder.scale.x = this.side;
  }

  /** onto leads from the space of the head to that of the trunk. */
  set({ wrist, turn, elbow, bend, fan, onHead }: ArmPose, shrug: number, onto: Matrix4): void {
    const [from, joint, to, across] = this.joints;
    from.copy(SHOULDER);
    from.y += shrug;
    to.set(...wrist);
    const hand = this.hand.group.matrix.makeRotationFromQuaternion(quaternion.set(...turn).normalize());
    if (onHead > 0.001) {
      // the same place seen from the head, which may have turned away
      mirrored.makeScale(this.side, 1, 1).multiply(onto).multiply(flip.makeScale(this.side, 1, 1));
      to.lerp(one.copy(to).applyMatrix4(mirrored), onHead);
      quaternion.slerp(other.setFromRotationMatrix(mirrored).multiply(quaternion), onHead);
      hand.makeRotationFromQuaternion(quaternion);
    }
    const way = one.subVectors(to, from);
    // out of reach the arm stretches a little, as arms in cartoons do
    const wish = way.length();
    const stretch = Math.min(1.24, Math.max(1, wish / ((UPPER + LOWER) * 0.985)));
    const upper = UPPER * stretch;
    const lower = LOWER * stretch;
    const far = Math.min((upper + lower) * 0.997, Math.max(0.3, wish));
    way.normalize();
    to.copy(from).addScaledVector(way, far);
    const up = (upper * upper + far * far - lower * lower) / (2 * far);
    const give = two.set(...elbow);
    give.addScaledVector(way, -give.dot(way)).normalize();
    joint.copy(from).addScaledVector(way, up).addScaledVector(give, Math.sqrt(Math.max(0, upper * upper - up * up)));
    across.crossVectors(way, give);
    hand.setPosition(to);
    this.hand.set(bend, fan);
    if (this.cuff.children.length === 0) return;
    const ahead = one.subVectors(to, joint).normalize();
    const front = two.setFromMatrixColumn(hand, 2);
    front.addScaledVector(ahead, -front.dot(ahead)).normalize();
    // what is written on a bracelet must not be mirrored along with the arm
    this.cuff.matrix.makeBasis(three.crossVectors(ahead, front).multiplyScalar(this.side), ahead, front);
    this.cuff.matrix.setPosition(four.copy(to).addScaledVector(ahead, -CUFF));
  }

  /** Tells the others where this arm throws its shade. */
  shade(bones: Vector4[], ends: Vector4[], palm: Vector4, first: number, trunk: Matrix4): void {
    const [from, joint, to] = this.joints;
    const place = (out: Vector4, p: Vector3, r: number): void => {
      one.set(p.x * this.side, p.y, p.z).applyMatrix4(trunk);
      out.set(one.x, one.y, one.z, r);
    };
    place(bones[first], from, 0.235);
    place(ends[first], joint, 0.235);
    place(bones[first + 1], joint, 0.205);
    place(ends[first + 1], to, 0.205);
    two.set(0, 0.24, 0).applyMatrix4(this.hand.group.matrix);
    place(palm, two, 0.19);
  }
}

const one = new Vector3();
const two = new Vector3();
const three = new Vector3();
const four = new Vector3();
const quaternion = new Quaternion();
const other = new Quaternion();
const mirrored = new Matrix4();
const flip = new Matrix4();
const onto = new Matrix4();

export class Arms {
  readonly group = new Group();
  private readonly arms: Arm[];
  private readonly uniforms: Uniforms;

  /** thin is the share of the strands that a light device gets */
  constructor(uniforms: Uniforms, thin: number) {
    this.uniforms = uniforms;
    const shape = tube();
    this.arms = [0, 1].map((which) => new Arm(which, shape, uniforms, thin));
    this.group.add(...this.arms.map((arm) => arm.holder));
  }

  /** Where bracelets and rings are worn: on the arm that lies on top. */
  get places(): { cuff: Group; finger: Group } {
    const { cuff, hand } = this.arms[0];
    return { cuff, finger: hand.finger };
  }

  /** trunk is the matrix that the group stands under, head that of the skull. */
  set(poses: readonly ArmPose[], shrug: number, trunk: Matrix4, head: Matrix4): void {
    onto.copy(trunk).invert().multiply(head);
    this.arms.forEach((arm, i) => {
      arm.set(poses[i], shrug, onto);
      arm.shade(this.uniforms.uBone.value, this.uniforms.uBoneEnd.value, this.uniforms.uPalm.value[i], i * 2, trunk);
    });
  }
}
