import { BufferAttribute, BufferGeometry, Group, Mesh, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { random } from '../../shared/random.ts';
import { linear } from './plumes.ts';
import { compose, toyMaterial, type Piece, type Triple } from './toys.ts';

/** How long the lashes are, as a part of those the eye was drawn with. */
export const LASHES = { she: 1.4, he: 0.34 };

type Path = (s: number) => Vector3;

/** Many tapered hairs in one mesh, written straight into its arrays: joined piece by piece they held up the page. */
class Fur {
  private static readonly ROWS = 7;
  /** a hair is square, which nobody can see */
  private static readonly SIDES = 4;
  private readonly position: Float32Array;
  private readonly normal: Float32Array;
  private readonly index: Uint32Array;
  private hairs = 0;

  constructor(most: number) {
    const { ROWS, SIDES } = Fur;
    this.position = new Float32Array(most * ROWS * SIDES * 3);
    this.normal = new Float32Array(this.position.length);
    this.index = new Uint32Array(most * (ROWS - 1) * SIDES * 6);
  }

  /** One hair that follows a path from one part of it to another, up and forward of it at the root. */
  private hair(path: Path, from: number, to: number, up: number, ahead: number, thick: number): void {
    const { ROWS, SIDES } = Fur;
    const { position, normal, index } = this;
    const first = this.hairs * ROWS * SIDES;
    let i = first * 3;
    let k = this.hairs++ * (ROWS - 1) * SIDES * 6;
    // the outside of a triangle depends on the way the hair runs
    const [left, right] = path(1).x < path(0).x ? [1, 0] : [0, 1];
    for (let row = 0; row < ROWS; row++) {
      const s = row / (ROWS - 1);
      const on = path(from + (to - from) * s);
      // they lie loose at the root and come together in the tip
      const loose = 1 - 0.75 * s * s;
      const r = thick * (1 - s) * Math.min(1, 0.2 + s * 5);
      for (let side = 0; side < SIDES; side++) {
        const y = side % 2 ? 0 : 1 - side;
        const z = side % 2 ? 2 - side : 0;
        position[i] = on.x;
        position[i + 1] = on.y + up * loose + y * r;
        position[i + 2] = on.z + ahead * loose + z * r;
        normal[i + 1] = y;
        normal[i + 2] = z;
        i += 3;
        if (row === ROWS - 1) continue;
        const a = first + row * SIDES + ((side + left) % SIDES);
        const b = first + row * SIDES + ((side + right) % SIDES);
        index[k++] = a;
        index[k++] = b;
        index[k++] = a + SIDES;
        index[k++] = a + SIDES;
        index[k++] = b;
        index[k++] = b + SIDES;
      }
    }
  }

  /** A brush of them along a path, thickest where wide says so. */
  brush(path: Path, many: number, length: number, wide: (s: number) => number, thick: number, seed: number): this {
    const rand = random(seed);
    for (let i = 0; i < many; i++) {
      const from = rand() * (1 - length);
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * wide(from);
      this.hair(path, from, from + length * (0.75 + rand() * 0.5), Math.cos(a) * r, Math.sin(a) * r * 0.55, thick * (0.8 + rand() * 0.5));
    }
    return this;
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.position, 3));
    g.setAttribute('normal', new BufferAttribute(this.normal, 3));
    g.setAttribute('gloss', new BufferAttribute(new Float32Array(this.position.length / 3).fill(0.42), 1));
    g.setIndex(new BufferAttribute(this.index, 1));
    return g;
  }
}

/** Along the upper lip and up at the ends, as a gentleman wears it. */
const moustache = (side: number): Path => (s) => {
  const x = -0.02 + 0.6 * s - 0.07 * s ** 4;
  const lip = -0.3 - 0.135 * (Math.abs(x) / 0.7) ** 2.6;
  return new Vector3(x * side, lip - 0.035 * Math.sin(s * Math.PI) + 0.17 * s ** 4, 0.45 + 0.46 * Math.sqrt(1 - (x / 0.76) ** 2));
};

/** Low over the inner corner, which makes the look a stern one. */
const eyebrow = (side: number): Path => (s) =>
  new Vector3((0.2 + 0.56 * s) * side, 0.36 + 0.15 * Math.sin(s * 2.2) - 0.02 * s, 0.75 - 0.03 * s - 0.24 * s * s);

/** The same shape for all of them; only the colour differs. */
let moustaches: BufferGeometry | null = null;

function he(colour: number): Mesh {
  if (!moustaches) {
    const fur = new Fur(620);
    for (const side of [-1, 1]) {
      fur.brush(moustache(side), 190, 0.46, (s) => 0.072 * Math.sin(Math.min(1, s * 1.5 + 0.35) * Math.PI * 0.62), 0.0115, 5 + side)
        .brush(eyebrow(side), 120, 0.3, (s) => 0.056 * (1 - s * 0.55), 0.0095, 9 + side);
    }
    moustaches = fur.geometry();
  }
  const g = new BufferGeometry();
  for (const name of ['position', 'normal', 'gloss']) g.setAttribute(name, moustaches.getAttribute(name));
  g.setIndex(moustaches.getIndex());
  const paint = linear(colour);
  g.setAttribute('tint', new BufferAttribute(new Float32Array(moustaches.getAttribute('position').count * 3).map((_, i) => paint[i % 3]), 3));
  return new Mesh(g, toyMaterial());
}

/** Where a bird would have ears, seen from the middle of its head. */
export const EAR: Triple = [0.965, -0.25, 0.262];

/** Her own earrings, as long as she wears no others. */
function pearls(): Mesh {
  const [x, y, z] = EAR;
  return new Mesh(compose([-1, 1].flatMap((side): Piece[] => [
    { shape: new TorusGeometry(0.036, 0.0095, 10, 28), paint: 0xe3a93a, at: [x * side, y - 0.02, z - 0.002], turn: [0, 0.5 * side, 0], gloss: 1 },
    { shape: new SphereGeometry(0.066, 28, 20), paint: 0xf8f1e6, at: [(x + 0.005) * side, y - 0.12, z + 0.003], gloss: 0.88 },
  ])), toyMaterial());
}

/** A flower behind the eye. */
function she(): Mesh {
  const pieces: Piece[] = [];
  const [x, y, z] = [-0.56, 0.6, 0.3];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    pieces.push({
      shape: new SphereGeometry(0.1, 24, 16), paint: (_x, up) => (up < -0.03 ? 0xc22a56 : 0xf0607f),
      at: [x + Math.sin(a) * 0.115, y + Math.cos(a) * 0.115, z], turn: [-0.25, -0.35, -a], size: [0.72, 1, 0.3], gloss: 0.45,
    });
  }
  pieces.push({ shape: new SphereGeometry(0.058, 20, 16), paint: 0xf6c64a, at: [x - 0.01, y, z + 0.035], size: [1, 1, 0.7], gloss: 0.4 });
  const mesh = new Mesh(compose(pieces), toyMaterial());
  const own = pearls();
  own.frustumCulled = false;
  mesh.add(own);
  return mesh;
}

/** What tells a lady from a gentleman at first sight. Each is built when it is needed. */
export class Traits {
  readonly group = new Group();
  private lady: Mesh | null = null;
  /** by the colour of the hair */
  private readonly gentlemen = new Map<number, Mesh>();

  /** Something to compile the shader for; nobody sees it before the bird is dressed. */
  prepare(): void {
    this.show(true, 0);
    this.group.visible = false;
  }

  show(lady: boolean, hair: number): void {
    this.group.visible = true;
    for (const mesh of this.group.children) mesh.visible = false;
    let mesh = lady ? this.lady : this.gentlemen.get(hair) ?? null;
    if (!mesh) {
      mesh = lady ? she() : he(hair);
      mesh.frustumCulled = false;
      if (lady) this.lady = mesh;
      else this.gentlemen.set(hair, mesh);
      this.group.add(mesh);
    }
    mesh.visible = true;
  }

  /** Makes room for other earrings, or puts her own ones back. */
  bare(on: boolean): void {
    if (this.lady) this.lady.children[0].visible = !on;
  }

  /** The moustache goes along when the bill smiles or opens. */
  follow(open: number, smile: number): void {
    for (const mesh of this.gentlemen.values()) mesh.position.y = open * 0.02 + smile * 0.05;
  }
}
