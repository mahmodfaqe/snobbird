import {
  CapsuleGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, Group, Mesh, SphereGeometry,
  TorusGeometry, TubeGeometry, Vector3, type BufferGeometry,
} from 'three';
import { EYE } from './anatomy.ts';
import { createNecklace, NECKLACES, type Necklace } from './jewels.ts';
import { compose, toyMaterial } from './toys.ts';

export type Extra = 'shades' | 'bow' | 'crown' | Necklace;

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

const PLACE: Record<Exclude<Extra, Necklace>, { make: () => BufferGeometry; at: [number, number, number]; turn: [number, number, number] }> = {
  shades: { make: shades, at: [0, 0, 0], turn: [0, 0, 0] },
  crown: { make: crown, at: [0.0, 0.765, 0.02], turn: [0.12, 0, -0.1] },
  bow: { make: bow, at: [0.36, 0.765, 0.2], turn: [-0.1, 0.22, -0.3] },
};

const isNecklace = (name: Extra): name is Necklace => (NECKLACES as string[]).includes(name);

/** Things the bird can put on. Each is built the first time it is worn. */
export class Wardrobe {
  /** what sits on the head */
  readonly group = new Group();
  /** what hangs on the chest */
  readonly chest = new Group();
  private readonly made = new Map<Extra, Mesh>();

  wear(extras: readonly Extra[]): void {
    for (const name of extras) {
      if (this.made.has(name)) continue;
      if (isNecklace(name)) {
        const necklace = createNecklace(name);
        this.made.set(name, necklace);
        this.chest.add(necklace);
        continue;
      }
      // a newer version of the page may have sold something that this one does not know
      if (!(name in PLACE)) continue;
      const { make, at, turn } = PLACE[name];
      const mesh = new Mesh(make(), toyMaterial());
      mesh.position.set(...at);
      mesh.rotation.set(...turn);
      mesh.frustumCulled = false;
      this.made.set(name, mesh);
      this.group.add(mesh);
    }
    for (const [name, mesh] of this.made) mesh.visible = extras.includes(name);
  }
}
