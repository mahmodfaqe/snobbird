import {
  Euler, Group, LinearFilter, Matrix4, Mesh, OrthographicCamera, PerspectiveCamera,
  PlaneGeometry, Quaternion, Scene, ShaderMaterial, Vector3, Vector4,
  WebGLRenderer, WebGLRenderTarget, NoBlending, CustomBlending, OneFactor, OneMinusSrcAlphaFactor,
} from 'three';
import { EYE, JOINT_HEAD, JOINT_NECK, NECK } from './anatomy.ts';
import { createBeak, createFur, createSkin, type Uniforms } from './body.ts';
import { Eye } from './eyes.ts';
import { growFur } from './fur.ts';
import { decode } from './meshFile.ts';
import type { Pose } from './pose.ts';
import { createCollar, createShoulders } from './sweater.ts';

export interface Frame {
  /** Size of the canvas in CSS pixels. */
  width: number;
  height: number;
  /** Pixels per unit and the pixel position of the point between the eyes. */
  scale: number;
  x: number;
  y: number;
}

const FOV = 20;
const SOFT_TOP = -1.3;

export class Bird {
  readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(FOV, 1, 1, 60);
  private readonly scene = new Scene();
  private readonly woolScene = new Scene();
  private readonly head = new Group();
  private readonly eyes: [Eye, Eye];
  private readonly uniforms: Uniforms = {
    uHeadTurn: { value: new Vector4(0, 0, 0, 1) },
    uNeckTurn: { value: new Vector4(0, 0, 0, 1) },
    uDrag: { value: new Vector3() },
    uThin: { value: 1 },
  };
  private readonly wool: WebGLRenderTarget;
  private readonly woolBlur: WebGLRenderTarget;
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly blurScene = new Scene();
  private readonly blurMaterial: ShaderMaterial;
  private readonly pasteScene = new Scene();
  private readonly pasteMaterial: ShaderMaterial;
  private readonly headTurn = new Quaternion();
  private readonly neckTurn = new Quaternion();
  private readonly euler = new Euler(0, 0, 0, 'YXZ');
  private readonly gaze = new Vector3();
  private readonly spare = new Quaternion();
  private frame: Frame = { width: 1, height: 1, scale: 1, x: 0, y: 0 };

  constructor(canvas: HTMLCanvasElement, sculpt: ArrayBuffer, strands: number) {
    this.renderer = new WebGLRenderer({
      canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;

    const [headMesh, beakMesh] = decode(sculpt);
    this.scene.add(createCollar(Math.PI * 0.42, Math.PI * 1.58, -Math.PI * 0.62));
    this.scene.add(createSkin(headMesh, this.uniforms));
    this.scene.add(createFur(growFur(headMesh, strands), this.uniforms));
    this.eyes = [new Eye(-1), new Eye(1)];
    this.head.add(createBeak(beakMesh), this.eyes[0].group, this.eyes[1].group);
    this.head.matrixAutoUpdate = false;
    this.scene.add(this.head);

    this.woolScene.add(createShoulders(), createCollar(-Math.PI * 0.62, Math.PI * 0.62, -Math.PI * 0.27));
    const options = { minFilter: LinearFilter, magFilter: LinearFilter, samples: 4 };
    this.wool = new WebGLRenderTarget(4, 4, options);
    this.woolBlur = new WebGLRenderTarget(4, 4, { ...options, samples: 0 });

    const plane = new PlaneGeometry(2, 2);
    const vertexShader = /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `;
    this.blurMaterial = new ShaderMaterial({
      vertexShader,
      uniforms: { uMap: { value: null }, uStep: { value: new Vector4() }, uSoft: { value: new Vector4() } },
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D uMap;
        uniform vec4 uStep;
        uniform vec4 uSoft;
        void main() {
          float radius = mix(uSoft.x, uSoft.y, smoothstep(uSoft.z, uSoft.w, vUv.y));
          vec4 sum = vec4(0.0);
          float weight = 0.0;
          for (int i = -10; i <= 10; i++) {
            float k = float(i) / 10.0;
            float w = exp(-k * k * 3.2);
            sum += texture2D(uMap, vUv + uStep.xy * k * radius) * w;
            weight += w;
          }
          gl_FragColor = sum / weight;
        }
      `,
      depthTest: false, depthWrite: false, blending: NoBlending,
    });
    this.blurScene.add(new Mesh(plane, this.blurMaterial));
    this.pasteMaterial = new ShaderMaterial({
      vertexShader,
      uniforms: this.blurMaterial.uniforms,
      fragmentShader: this.blurMaterial.fragmentShader,
      depthTest: false, depthWrite: false, transparent: true,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
    });
    this.pasteScene.add(new Mesh(plane, this.pasteMaterial));
    for (const s of [this.blurScene, this.pasteScene]) s.children[0].frustumCulled = false;
  }

  layout(frame: Frame, pixelRatio: number): void {
    this.frame = frame;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(frame.width, frame.height, false);
    const small = Math.min(1, 520 / frame.height);
    this.wool.setSize(Math.round(frame.width * small), Math.round(frame.height * small));
    this.woolBlur.setSize(this.wool.width, this.wool.height);

    const visible = frame.height / frame.scale;
    const distance = visible / 2 / Math.tan((FOV * Math.PI) / 360);
    this.camera.aspect = frame.width / frame.height;
    this.camera.near = distance - 4;
    this.camera.far = distance + 4;
    this.camera.position.set(0, 0, distance);
    this.camera.setViewOffset(
      frame.width, frame.height,
      frame.width / 2 - frame.x, frame.height / 2 - frame.y,
      frame.width, frame.height,
    );
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    const strandPixels = 0.005 * frame.scale * pixelRatio;
    this.uniforms.uThin.value = Math.max(1, 1.2 / strandPixels);
  }

  setPose(pose: Pose): void {
    this.headTurn.setFromEuler(this.euler.set(-pose.pitch, pose.yaw, -pose.roll));
    this.neckTurn.setFromEuler(this.euler.set(pose.bow, pose.lean * 0.25, -pose.lean));
    (this.uniforms.uHeadTurn.value as Vector4).copy(this.headTurn as unknown as Vector4);
    (this.uniforms.uNeckTurn.value as Vector4).copy(this.neckTurn as unknown as Vector4);
    (this.uniforms.uDrag.value as Vector3).set(pose.dragX, pose.dragY, 0);

    joint(this.head.matrix, this.headTurn, JOINT_HEAD.low, JOINT_HEAD.high);
    this.head.matrix.premultiply(joint(scratch, this.neckTurn, JOINT_NECK.low, JOINT_NECK.high));
    this.head.matrixWorldNeedsUpdate = true;

    const lids = [pose.leftLid, pose.rightLid];
    this.eyes.forEach((eye, i) => {
      eye.setLids(lids[i], pose.squint);
      eye.setPupil(pose.pupil);
      this.gaze.set(
        Math.sin(pose.gazeX) * Math.cos(pose.gazeY),
        Math.sin(pose.gazeY),
        Math.cos(pose.gazeX) * Math.cos(pose.gazeY),
      );
      this.gaze.applyQuaternion(this.spare.copy(eye.group.quaternion).invert()).normalize();
      eye.look(this.gaze);
    });
    this.scene.position.y = this.woolScene.position.y = pose.breath;
  }

  render(): void {
    const { renderer } = this;
    renderer.setRenderTarget(this.wool);
    renderer.clear();
    renderer.render(this.woolScene, this.camera);

    const { scale, height, y } = this.frame;
    const at = (unit: number): number => 1 - (y - unit * scale) / height;
    const soft = this.blurMaterial.uniforms.uSoft.value as Vector4;
    soft.set(0.005, 0.1, at(SOFT_TOP), at(-2.45));
    const step = this.blurMaterial.uniforms.uStep.value as Vector4;
    this.blurMaterial.uniforms.uMap.value = this.wool.texture;
    step.set((scale * 3.2) / this.frame.width, 0, 0, 0);
    renderer.setRenderTarget(this.woolBlur);
    renderer.clear();
    renderer.render(this.blurScene, this.flat);

    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    this.blurMaterial.uniforms.uMap.value = this.woolBlur.texture;
    step.set(0, (scale * 3.2) / height, 0, 0);
    renderer.render(this.pasteScene, this.flat);
  }

  /** Centre of an eye in canvas pixels, for aiming the gaze. */
  eyePosition(side: 0 | 1, out: Vector3): Vector3 {
    out.set(EYE.x * (side === 0 ? -1 : 1), EYE.y, EYE.z).applyMatrix4(this.head.matrix);
    out.project(this.camera);
    out.x = (out.x * 0.5 + 0.5) * this.frame.width;
    out.y = (0.5 - out.y * 0.5) * this.frame.height;
    return out;
  }

  dispose(): void {
    this.renderer.dispose();
    this.wool.dispose();
    this.woolBlur.dispose();
  }
}

const scratch = new Matrix4();
const lift = new Matrix4();

/** The rigid motion a neck joint gives to everything above it. */
function joint(out: Matrix4, turn: Quaternion, low: number, high: number): Matrix4 {
  const pivot = (low + high) / 2;
  out.makeRotationFromQuaternion(turn);
  out.multiply(lift.makeTranslation(0, -pivot, -NECK.z));
  return out.premultiply(lift.makeTranslation(0, pivot, NECK.z));
}
