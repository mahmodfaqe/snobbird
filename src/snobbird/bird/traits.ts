import { ConeGeometry, Group, Mesh, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { random } from '../../shared/random.ts';
import { compose, toyMaterial, type Piece } from './toys.ts';

/** How long the lashes are, as a part of those the eye was drawn with. */
export const LASHES = { she: 1.4, he: 0.34 };

type Path = (s: number) => Vector3;

/** One tapered hair that follows a path from one part of it to another, a little beside it. */
function hair(path: Path, from: number, to: number, beside: Vector3, thick: number): BufferGeometry {
  const shape = new ConeGeometry(thick, 1, 5, 7, true).translate(0, 0.5, 0);
  const place = shape.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < place.count; i++) {
    v.fromBufferAttribute(place, i);
    const s = v.y;
    // the hairs lie loose at the root and come together in the tip
    const on = path(from + (to - from) * s).addScaledVector(beside, 1 - 0.75 * s * s);
    const root = Math.min(1, 0.2 + s * 5);
    place.setXYZ(i, on.x, on.y + v.x * root, on.z + v.z * root);
  }
  shape.computeVertexNormals();
  return shape;
}

/** A brush of hairs along a path, thickest where wide says so. */
function brush(path: Path, many: number, length: number, wide: (s: number) => number, thick: number, colour: number, seed: number): Piece[] {
  const rand = random(seed);
  return Array.from({ length: many }, () => {
    const from = rand() * (1 - length);
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * wide(from);
    const beside = new Vector3(0, Math.cos(a) * r, Math.sin(a) * r * 0.55);
    return { shape: hair(path, from, from + length * (0.75 + rand() * 0.5), beside, thick * (0.8 + rand() * 0.5)), paint: colour, gloss: 0.42 };
  });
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

function he(colour: number): Mesh {
  const pieces = [-1, 1].flatMap((side) => [
    ...brush(moustache(side), 190, 0.46, (s) => 0.072 * Math.sin(Math.min(1, s * 1.5 + 0.35) * Math.PI * 0.62), 0.0115, colour, 5 + side),
    ...brush(eyebrow(side), 120, 0.3, (s) => 0.056 * (1 - s * 0.55), 0.0095, colour, 9 + side),
  ]);
  return new Mesh(compose(pieces), toyMaterial());
}

/** A flower behind the eye and pearls where ears would be. */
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
  for (const side of [-1, 1]) {
    pieces.push(
      { shape: new TorusGeometry(0.036, 0.0095, 10, 28), paint: 0xe3a93a, at: [0.965 * side, -0.27, 0.26], turn: [0, 0.5 * side, 0], gloss: 1 },
      { shape: new SphereGeometry(0.066, 28, 20), paint: 0xf8f1e6, at: [0.97 * side, -0.37, 0.265], gloss: 0.88 },
    );
  }
  return new Mesh(compose(pieces), toyMaterial());
}

/** What tells a lady from a gentleman at first sight. Each is built when it is needed. */
export class Traits {
  readonly group = new Group();
  private lady: Mesh | null = null;
  /** by the colour of the hair */
  private readonly gentlemen = new Map<number, Mesh>();

  show(lady: boolean, hair: number): void {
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

  /** The moustache goes along when the bill smiles or opens. */
  follow(open: number, smile: number): void {
    for (const mesh of this.gentlemen.values()) mesh.position.y = open * 0.02 + smile * 0.05;
  }
}
