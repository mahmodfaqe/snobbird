import {
  Euler, Group, Matrix4, PerspectiveCamera, Quaternion, Scene, Vector3, Vector4, WebGLRenderer,
} from 'three';
import { JOINT_HEAD, JOINT_NECK, NECK } from './anatomy.ts';
import { Arms } from './arms.ts';
import { createBeak, createFur, createSkin, type Beak, type Uniforms } from './body.ts';
import { Eye } from './eyes.ts';
import type { BirdParts } from './parts.ts';
import { CHERRY, linear, PINK, type Coat, type Wool } from './plumes.ts';
import type { Pose } from './pose.ts';
import { createSkirt, type Skirt } from './skirt.ts';
import { createCollar, createHem, createTrunk } from './sweater.ts';
import { LASHES, Traits } from './traits.ts';
import { twinkle } from './trinkets.ts';
import { Wardrobe } from './wardrobe.ts';

export interface Frame {
  /** Size of the canvas in CSS pixels. */
  width: number;
  height: number;
  /** Pixels per unit and the pixel position of the point between the eyes. */
  scale: number;
  x: number;
  y: number;
}

/** What belongs to a bird itself, whatever it wears. */
export interface Looks {
  coat: Coat;
  lady: boolean;
  /** colour of moustache and brows */
  hair: number;
}

const FOV = 20;
/** The trunk turns and sways around this point in the collar. */
const WAIST = new Vector3(0, -1.5, NECK.z);

const COAT: Record<keyof Coat, string> = {
  down: 'uDown', cool: 'uDownCool', jaw: 'uDownJaw', neck: 'uDownNeck', bare: 'uBare',
  lid: 'uLid', lidDeep: 'uLidDeep',
  horn: 'uHorn', hornEdge: 'uHornEdge', hornTop: 'uHornTop', crease: 'uCrease',
  iris: 'uIris', irisLight: 'uIrisLight', irisDeep: 'uIrisDeep',
};
const WOOL: Record<keyof Wool, string> = { lit: 'uWool', deep: 'uWoolDeep', mist: 'uWoolMist' };

export class Bird {
  readonly renderer: WebGLRenderer;
  /** Things that hang in front of the bird, in head units from the point between its eyes. */
  readonly front = new Scene();
  /** Food. Unlike the things in front it can disappear behind the bill. */
  readonly table = new Scene();
  /** Where the bill opens, in head units, wherever the head has turned to. */
  readonly mouth = new Vector3();
  private readonly camera = new PerspectiveCamera(FOV, 1, 1, 60);
  private readonly scene = new Scene();
  readonly wardrobe = new Wardrobe();
  private readonly traits = new Traits();
  private readonly head = new Group();
  private readonly trunk = new Group();
  private readonly arms: Arms;
  private skirt: Skirt | null = null;
  private readonly thin: number;
  private readonly eyes: [Eye, Eye];
  private readonly beak: Beak;
  private readonly uniforms: Uniforms = {
    uHeadTurn: { value: new Vector4(0, 0, 0, 1) },
    uNeckTurn: { value: new Vector4(0, 0, 0, 1) },
    uDrag: { value: new Vector3() },
    uGape: { value: new Vector3() },
    uMeal: { value: new Vector3() },
    uThin: { value: 1 },
    uLash: { value: 1 },
    uBone: { value: Array.from({ length: 4 }, () => new Vector4(0, -50, 0, 0.1)) },
    uBoneEnd: { value: Array.from({ length: 4 }, () => new Vector4(0, -51, 0, 0.1)) },
    uPalm: { value: Array.from({ length: 2 }, () => new Vector4(0, -50, 0, 0.1)) },
    ...paint(COAT, PINK),
    ...paint(WOOL, CHERRY),
  };
  private readonly headTurn = new Quaternion();
  private readonly neckTurn = new Quaternion();
  private readonly euler = new Euler(0, 0, 0, 'YXZ');
  private readonly gaze = new Vector3();
  private readonly spare = new Quaternion();
  private frame: Frame = { width: 1, height: 1, scale: 1, x: 0, y: 0 };
  private laidOut = '';
  private sized = '';

  constructor(canvas: HTMLCanvasElement, parts: BirdParts) {
    // without a graphics card a picture takes seconds, and the page is better off with the still one
    this.renderer = new WebGLRenderer({
      canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;

    this.thin = parts.down.count < 50000 ? 0.6 : 1;
    this.arms = new Arms(this.uniforms, this.thin);
    const { cuff, finger } = this.arms.places;
    cuff.add(this.wardrobe.cuff);
    finger.add(this.wardrobe.finger);
    this.wardrobe.onEars = (taken) => this.traits.bare(taken);
    this.trunk.add(createCollar(this.uniforms), createTrunk(this.uniforms), this.arms.group, this.wardrobe.chest);
    this.trunk.matrixAutoUpdate = false;
    this.scene.add(this.trunk);
    this.scene.add(createSkin(parts.head, this.uniforms));
    this.scene.add(createFur(parts.down, this.uniforms));
    this.eyes = [new Eye(-1, this.uniforms), new Eye(1, this.uniforms)];
    this.beak = createBeak(parts.beak, this.uniforms);
    this.head.add(this.beak.group, this.eyes[0].group, this.eyes[1].group, this.wardrobe.group, this.traits.group);
    this.head.matrixAutoUpdate = false;
    this.scene.add(this.head);
  }

  /** Compiles every shader without holding up the page. */
  async ready(): Promise<void> {
    this.traits.prepare();
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  /** Builds what only tall windows and the runway show, before it is needed. */
  async grow(): Promise<void> {
    await this.renderer.compileAsync(this.lower().group, this.camera, this.scene);
  }

  /** Everything from the hem down. */
  private lower(): Skirt {
    if (!this.skirt) {
      this.skirt = createSkirt(this.uniforms, this.thin);
      this.skirt.group.add(createHem(this.uniforms));
      this.skirt.group.visible = false;
      this.trunk.add(this.skirt.group);
    }
    return this.skirt;
  }

  /** The same for whatever hangs in front, before it is needed. */
  async warm(): Promise<void> {
    await Promise.all([this.front, this.table].map((scene) => this.renderer.compileAsync(scene, this.camera)));
  }

  dress({ coat, lady, hair }: Looks, wool: Wool): void {
    this.traits.show(lady, hair);
    this.uniforms.uLash.value = lady ? LASHES.she : LASHES.he;
    for (const [names, colours] of [[COAT, coat], [WOOL, wool]] as const) {
      for (const [part, name] of Object.entries(names)) {
        (this.uniforms[name].value as Vector3).set(...linear((colours as unknown as Record<string, number>)[part]));
      }
    }
  }

  layout(frame: Frame, pixelRatio: number): void {
    const key = [...Object.values(frame), pixelRatio].map((v: number) => v.toFixed(2)).join();
    if (key === this.laidOut) return;
    this.laidOut = key;
    this.frame = frame;
    const size = `${frame.width.toFixed(1)},${frame.height.toFixed(1)},${pixelRatio.toFixed(3)}`;
    if (size !== this.sized) {
      this.sized = size;
      this.renderer.setPixelRatio(pixelRatio);
      this.renderer.setSize(frame.width, frame.height, false);
    }

    const visible = frame.height / frame.scale;
    // most windows end above the hem
    const deep = (frame.height - frame.y) / frame.scale > 3.2;
    if (deep || this.skirt) this.lower().group.visible = deep;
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
    this.beak.open(pose.gape > 0.004);
    this.traits.follow(pose.gape, pose.smile);
    this.wardrobe.sway(pose.roll + pose.lean, pose.pitch - pose.bow, pose.dragX, pose.dragY);
    (this.uniforms.uGape.value as Vector3).set(pose.gape, pose.chew, pose.smile);
    (this.uniforms.uMeal.value as Vector3).set(pose.gulp, pose.lump, pose.stuffed);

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
    // the body is lowest when both feet are on the ground
    const bob = -0.07 * pose.stride * Math.abs(Math.cos(pose.step * Math.PI));
    if (this.skirt?.group.visible) this.skirt.walk(pose.step, pose.stride, bob);
    this.scene.position.y = pose.breath + bob;
    this.trunk.matrix.makeRotationFromEuler(this.euler.set(0, pose.turn, -pose.tip));
    this.trunk.matrix.multiply(lift.makeTranslation(-WAIST.x, -WAIST.y, -WAIST.z));
    this.trunk.matrix.premultiply(lift.makeTranslation(WAIST.x, WAIST.y, WAIST.z));
    this.trunk.matrixWorldNeedsUpdate = true;
    this.arms.set(pose.arms, pose.shrug, this.trunk.matrix, this.head.matrix);
    this.mouth.set(0, -0.42 - pose.gape * 0.1, 0.78).applyMatrix4(this.head.matrix);
    this.mouth.y += pose.breath + bob;
  }

  /** One picture of any size, for a poster, that fades out between two parts of its height. What is on the page stays as it was. */
  picture(width: number, height: number, place: { x: number; y: number; scale: number }, pose: Pose, [from, to] = [0.78, 0.99]): HTMLCanvasElement {
    const { frame, renderer } = this;
    const ratio = renderer.getPixelRatio();
    this.front.visible = this.table.visible = false;
    this.layout({ width, height, ...place }, 1.5);
    this.setPose(pose);
    this.render();
    const copy = document.createElement('canvas');
    copy.width = renderer.domElement.width;
    copy.height = renderer.domElement.height;
    const c = copy.getContext('2d')!;
    c.drawImage(renderer.domElement, 0, 0);
    // the shoulders fade out where the name will stand
    const fade = c.createLinearGradient(0, copy.height * from, 0, copy.height * to);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, 'transparent');
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = fade;
    c.fillRect(0, 0, copy.width, copy.height);
    this.front.visible = this.table.visible = true;
    this.layout(frame, ratio);
    this.render();
    return copy;
  }

  render(): void {
    const { renderer } = this;
    twinkle();
    renderer.clear();
    renderer.render(this.scene, this.camera);
    if (this.table.children.length > 0) renderer.render(this.table, this.camera);
    if (this.front.children.length > 0) {
      renderer.clearDepth();
      renderer.render(this.front, this.camera);
    }
  }

  /** Things nearer to the viewer look bigger; this undoes it for their position. */
  depth(z: number): number {
    return 1 - z / this.camera.position.z;
  }
}

function paint<T extends object>(names: Record<keyof T, string>, colours: T): Uniforms {
  return Object.fromEntries(Object.entries(names).map(([part, name]) => [
    name, { value: new Vector3(...linear((colours as Record<string, number>)[part])) },
  ]));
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
