import {
  CapsuleGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, Group, Mesh, SphereGeometry,
  TorusGeometry, TubeGeometry, Vector3, type BufferGeometry, type Object3D,
} from 'three';
import { EYE } from './anatomy.ts';
import { createNecklace, NECKLACES, type Necklace } from './jewels.ts';
import { chest } from './sweater.ts';
import { compose, toyMaterial, type Triple } from './toys.ts';
import { EAR } from './traits.ts';
import { createWorn } from './trinkets.ts';
import { isTrinket, TROVE, type Trinket } from '../trove.ts';

export type Extra = 'shades' | 'bow' | 'crown' | Necklace | Trinket;

const GOLD = 0xe3a93a;
const LENS = 0.45;
const RIM = 1.0;

type Pieces = Parameters<typeof compose>[0];

/** Mixes two hex colours, t from 0 to 1. */
const fade = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return [16, 8, 0].reduce((sum, s) => {
    const from = (a >> s) & 255;
    return sum + (Math.round(from + (((b >> s) & 255) - from) * k) << s);
  }, 0);
};

function shades(): BufferGeometry {
  const pieces: Pieces = [];
  for (const side of [-1, 1]) {
    const at: [number, number, number] = [EYE.x * side, EYE.y + 0.02, EYE.z + 0.02];
    const turn: [number, number, number] = [0, 0.2 * side, 0.07 * side];
    const facing = new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), turn[1]);
    const far = LENS * Math.cos(RIM);
    pieces.push(
      // the pole of a sphere is +y, so the cap is tipped forward
      {
        shape: new SphereGeometry(LENS, 48, 20, 0, Math.PI * 2, 0, RIM).rotateX(Math.PI / 2),
        paint: (_x, y) => fade(0x5e2d1e, 0x180c10, (y + 0.34) / 0.56), at, turn, gloss: 0.88,
      },
      {
        shape: new TorusGeometry(LENS * Math.sin(RIM), 0.026, 16, 64), paint: GOLD, turn, gloss: 1,
        at: [at[0] + facing.x * far, at[1], at[2] + facing.z * far],
      },
      {
        shape: new TubeGeometry(new CatmullRomCurve3([
          new Vector3(0.93 * side, 0.12, 0.47), new Vector3(1.0 * side, 0.12, 0.2),
          new Vector3(0.95 * side, 0.09, -0.2), new Vector3(0.7 * side, 0.04, -0.55),
        ]), 30, 0.022, 10), paint: GOLD, gloss: 1,
      },
    );
  }
  pieces.push({
    shape: new TubeGeometry(new CatmullRomCurve3([
      new Vector3(-0.24, 0.12, 0.69), new Vector3(-0.1, 0.2, 0.77), new Vector3(0.1, 0.2, 0.77),
      new Vector3(0.24, 0.12, 0.69),
    ]), 24, 0.026, 12), paint: GOLD, gloss: 1,
  });
  return compose(pieces);
}

function crown(): BufferGeometry {
  const gems = [0xe9603c, 0x3f9f97, 0xf0486e, 0x3f9f97];
  const pieces: Pieces = [
    { shape: new CylinderGeometry(0.29, 0.262, 0.12, 64, 1, true), paint: GOLD, gloss: 1 },
    { shape: new TorusGeometry(0.264, 0.02, 12, 64), paint: GOLD, at: [0, -0.06, 0], turn: [Math.PI / 2, 0, 0], gloss: 1 },
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.sin(a);
    const z = Math.cos(a);
    pieces.push(
      { shape: new ConeGeometry(0.082, 0.17, 4), paint: GOLD, at: [x * 0.292, 0.13, z * 0.292], turn: [0.12, a, 0], size: [1, 1, 0.3], gloss: 1 },
      { shape: new SphereGeometry(0.027, 16, 12), paint: GOLD, at: [x * 0.306, 0.225, z * 0.306], gloss: 1 },
      { shape: new SphereGeometry(0.026, 16, 12), paint: gems[i % 4], at: [x * 0.284, 0.0, z * 0.284], gloss: 0.88 },
    );
  }
  return compose(pieces);
}

function bow(): BufferGeometry {
  const red = 0xd92f52;
  const pieces: Pieces = [{ shape: new SphereGeometry(0.062, 24, 18), paint: 0xb92142, size: [0.9, 1.1, 0.9], gloss: 0.6 }];
  for (const s of [-1, 1]) {
    pieces.push(
      { shape: new SphereGeometry(0.15, 36, 24), paint: red, at: [0.165 * s, 0.035, 0], turn: [0, 0, 0.32 * s], size: [1.05, 0.72, 0.42], gloss: 0.6 },
      { shape: new SphereGeometry(0.075, 24, 18), paint: 0x9b1836, at: [0.215 * s, 0.045, 0.045], turn: [0, 0, 0.32 * s], size: [1, 0.55, 0.32], gloss: 0.3 },
      { shape: new CapsuleGeometry(0.045, 0.15, 8, 18), paint: red, at: [0.085 * s, -0.125, 0], turn: [0, 0, 0.5 * s], size: [1, 1, 0.35], gloss: 0.6 },
    );
  }
  return compose(pieces);
}

const PLACE: Record<'shades' | 'crown' | 'bow', { make: () => BufferGeometry; at: [number, number, number]; turn: [number, number, number] }> = {
  shades: { make: shades, at: [0, 0, 0], turn: [0, 0, 0] },
  crown: { make: crown, at: [0.0, 0.765, 0.02], turn: [0.12, 0, -0.1] },
  bow: { make: bow, at: [0.36, 0.765, 0.2], turn: [-0.1, 0.22, -0.3] },
};

const isNecklace = (name: Extra): name is Necklace => (NECKLACES as string[]).includes(name);

/** Size, place and turn of what comes out of the box; whatever is not here is made where it is worn. */
const WORN: Partial<Record<Trinket, { size: number; at?: Triple; turn?: Triple }>> = {
  lantern: { size: 0.8 }, hoops: { size: 0.95, at: [0.02, 0, 0.03] }, lace: { size: 0.98, at: [0.045, 0, 0.06] }, button: { size: 1, at: [0.01, 0, 0.03], turn: [0, 0.62, 0] },
  bouquet: { size: 0.62, at: [0.39, -1.9, chest(0.39, -1.9) + 0.035], turn: [-0.12, 0.5, -0.16] },
  butterfly: { size: 0.66, at: [0.6, 0.6, 0.33], turn: [-0.3, 0.45, -0.38] },
  glitter: { size: 0.94 }, moonstone: { size: 0.94 },
};

/** Things the bird can put on. Each is built the first time it is worn. */
export class Wardrobe {
  /** what sits on the head */
  readonly group = new Group();
  /** what hangs on the chest */
  readonly chest = new Group();
  /** what goes around the sleeve and on a finger; the arm puts these where they belong */
  readonly cuff = new Group();
  readonly finger = new Group();
  /** called with true when something else hangs from the ears */
  onEars: (taken: boolean) => void = () => {};
  /** the hooks of the ears, which always hang straight down */
  private readonly hooks = [-1, 1].map((side) => {
    const hook = new Group();
    hook.position.set(EAR[0] * side, EAR[1], EAR[2]);
    this.group.add(hook);
    return hook;
  });
  private readonly made = new Map<Extra, Object3D[]>();

  wear(extras: readonly Extra[]): void {
    for (const name of extras) {
      if (!this.made.has(name)) this.make(name);
    }
    for (const [name, meshes] of this.made) for (const mesh of meshes) mesh.visible = extras.includes(name);
    this.onEars(extras.some((name) => isTrinket(name) && TROVE[name].slot === 'ears'));
  }

  private make(name: Extra): void {
    if (isNecklace(name)) {
      const necklace = createNecklace(name);
      this.made.set(name, [necklace]);
      this.chest.add(necklace);
    } else if (isTrinket(name)) this.made.set(name, this.trinket(name));
    // a newer version of the page may have sold something that this one does not know
    else if (name in PLACE) {
      const { make, at, turn } = PLACE[name];
      const mesh = new Mesh(make(), toyMaterial());
      mesh.position.set(...at);
      mesh.rotation.set(...turn);
      mesh.frustumCulled = false;
      this.made.set(name, [mesh]);
      this.group.add(mesh);
    }
  }

  private trinket(name: Trinket): Object3D[] {
    const { size, at = [0, 0, 0], turn = [0, 0, 0] } = WORN[name] ?? { size: 1 };
    const homes = {
      ears: this.hooks, neck: [this.chest], chest: [this.chest], hair: [this.group], wrist: [this.cuff], finger: [this.finger],
    }[TROVE[name].slot];
    return homes.map((home, i) => {
      const mesh = createWorn(name);
      mesh.scale.setScalar(size);
      // the left ear is the right one in a mirror
      const side = homes.length > 1 && i === 0 ? -1 : 1;
      mesh.position.set(at[0] * side, at[1], at[2]);
      mesh.rotation.set(turn[0], turn[1] * side, turn[2], 'YXZ');
      home.add(mesh);
      return mesh;
    });
  }

  /** Keeps the earrings upright, whatever the head does, and lets them swing when it has moved. */
  sway(roll: number, pitch: number, dragX: number, dragY: number): void {
    for (const hook of this.hooks) hook.rotation.set(pitch + dragY * 0.3, 0, roll + dragX * 0.42);
  }
}
