import {
  BufferGeometry, CapsuleGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, Euler, Float32BufferAttribute,
  LatheGeometry, Matrix4, Mesh, ShaderMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { mix, smoothstep } from './sdf.ts';
import { chest } from './sweater.ts';
import { compose, toyMaterial, type Piece, type Triple } from './toys.ts';

const GOLD = 0xe3a93a;
const SILVER = 0xdfe4ec;

/** The line on which a necklace lies, k from -1 to 1. Its ends disappear under the collar. */
export type Line = (k: number) => Vector3;
/** How far something stands out at a place that a necklace lies on. */
export type Surface = (x: number, y: number) => number;
export const hanging = (deep: number, lift: number): Line => (k) => {
  const a = k * Math.PI * 0.515;
  const x = Math.sin(a) * 0.4 + Math.sin(a * 2) * 0.07;
  const y = -1.5 - Math.cos(a) * deep;
  return new Vector3(x, y, chest(x, y) + lift);
};

export interface Spot { at: Vector3; ahead: Vector3; out: Vector3 }

/** Places at even distances along the line, the first one in the middle. */
export function along(line: Line, gap: number, on: Surface = chest): Spot[] {
  const points = new CatmullRomCurve3(Array.from({ length: 81 }, (_, i) => line(i / 40 - 1)));
  const many = Math.floor(points.getLength() / gap / 2) * 2;
  return Array.from({ length: many + 1 }, (_, i) => {
    const t = 0.5 + ((i - many / 2) * gap) / points.getLength();
    const at = points.getPointAt(t);
    const e = 0.01;
    const out = new Vector3(
      -(on(at.x + e, at.y) - on(at.x - e, at.y)) / (2 * e), -(on(at.x, at.y + e) - on(at.x, at.y - e)) / (2 * e), 1,
    ).normalize();
    return { at, ahead: points.getTangentAt(t), out };
  });
}

const frame = new Matrix4();
const euler = new Euler();

/** Turns a piece so that its x follows the line and its z looks out of the chest, then rolls it around the line. */
export function laid({ ahead, out }: Spot, roll = 0): Triple {
  const y = new Vector3().crossVectors(out, ahead).normalize();
  const z = new Vector3().crossVectors(ahead, y);
  frame.makeBasis(ahead, y, z).multiply(new Matrix4().makeRotationX(roll));
  euler.setFromRotationMatrix(frame, 'YXZ');
  return [euler.x, euler.y, euler.z];
}

export const place = ({ at }: Spot, down = 0, off = 0): Triple => [at.x, at.y - down, at.z + off];

export const thread = (line: Line, thick: number, paint: number): Piece => ({
  shape: new TubeGeometry(new CatmullRomCurve3(Array.from({ length: 41 }, (_, i) => line(i / 20 - 1))), 160, thick, 8), paint, gloss: 1,
});

function pearls(): Piece[] {
  const strand = (deep: number, r: number): Piece[] => along(hanging(deep, r * 0.72), r * 2.02).map((spot, i) => ({
    shape: new SphereGeometry(r * (1 + 0.03 * Math.sin(i * 7)), 22, 16), paint: [0xf6ebe0, 0xf3e3dc, 0xf8f1e6][i % 3], at: place(spot), gloss: 0.86,
  }));
  return [...strand(0.33, 0.04), ...strand(0.54, 0.05)];
}

/** Rings of blue glass, the middle one looking back at whoever looks. */
function evilEye(): Piece[] {
  const line = hanging(0.42, 0.018);
  const blue = 0x1c4fc4;
  const pieces: Piece[] = [thread(line, 0.0085, GOLD)];
  along(line, 0.115).forEach((spot, i, all) => {
    const middle = i === (all.length - 1) / 2;
    if (!middle) pieces.push({ shape: new SphereGeometry(0.03, 18, 14), paint: i % 2 ? blue : 0x7cc4ec, at: place(spot, 0, 0.008), gloss: 0.88 });
  });
  const low = line(0);
  const at: Triple = [0, low.y - 0.17, chest(0, low.y - 0.17) + 0.04];
  const disc = (r: number, thick: number, paint: number, off: number): Piece => ({
    shape: new SphereGeometry(r, 48, 24), paint, at: [at[0], at[1], at[2] + off], size: [1, 1, thick], turn: [-0.1, 0, 0], gloss: 0.88,
  });
  pieces.push(
    { shape: new TorusGeometry(0.028, 0.0085, 10, 28), paint: GOLD, at: [0, low.y - 0.012, low.z + 0.012], gloss: 1 },
    { shape: new TorusGeometry(0.146, 0.012, 14, 64), paint: GOLD, at, turn: [-0.1, 0, 0], gloss: 1 },
    disc(0.143, 0.3, 0x123a9e, 0.0), disc(0.1, 0.34, 0xf7f7f2, 0.017), disc(0.067, 0.4, 0x63bdea, 0.031), disc(0.034, 0.55, 0x0c0d18, 0.044),
  );
  return pieces;
}

/** Gold coins side by side, as grandmothers wear them. */
function coins(): Piece[] {
  const line = hanging(0.36, 0.016);
  const pieces: Piece[] = [thread(line, 0.0095, GOLD)];
  const coin = (spot: Spot, r: number, down: number): void => {
    const y = spot.at.y - down;
    const at: Triple = [spot.at.x * (1 + down * 0.2), y, chest(spot.at.x, y) + 0.03];
    const turn: Triple = [-0.12, Math.atan2(spot.out.x, spot.out.z) * 0.8, -spot.at.x * 0.5];
    pieces.push(
      { shape: new CylinderGeometry(r, r, 0.014, 44).rotateX(Math.PI / 2), paint: GOLD, at, turn, gloss: 0.97 },
      { shape: new TorusGeometry(r * 0.96, r * 0.085, 10, 44), paint: 0xf0bd52, at: [at[0], at[1], at[2] + 0.005], turn, gloss: 1 },
      { shape: new TorusGeometry(r * 0.66, r * 0.035, 8, 40), paint: 0xf0bd52, at: [at[0], at[1], at[2] + 0.008], turn, gloss: 1 },
      { shape: new SphereGeometry(r * 0.32, 20, 14), paint: 0xf0bd52, at: [at[0], at[1], at[2] + 0.006], size: [1, 1, 0.3], gloss: 1 },
      { shape: new TorusGeometry(0.014, 0.0045, 8, 18), paint: GOLD, at: [spot.at.x, spot.at.y - 0.008, spot.at.z + 0.008], gloss: 1 },
    );
  };
  const spots = along(line, 0.129);
  const middle = (spots.length - 1) / 2;
  spots.forEach((spot, i) => {
    if (i === 0 || i === spots.length - 1) return;
    coin(spot, i === middle ? 0.108 : 0.063, i === middle ? 0.125 : 0.078);
  });
  return pieces;
}

/** Links as thick as a finger, with a medal for its own fame. */
function chain(): Piece[] {
  const line = hanging(0.46, 0.03);
  const pieces: Piece[] = along(line, 0.059).map((spot, i) => ({
    shape: new TorusGeometry(0.036, 0.0155, 12, 26), paint: GOLD, at: place(spot), turn: laid(spot, i % 2 ? 0.75 : -0.75), size: [1.32, 1, 1], gloss: 1,
  }));
  const low = line(0);
  const y = low.y - 0.2;
  const z = chest(0, y) + 0.045;
  const medal = new LatheGeometry([[0, 0.012], [0.13, 0.012], [0.138, 0.026], [0.155, 0.028], [0.165, 0.014], [0.165, -0.014], [0, -0.016]]
    .reverse().map(([r, h]) => new Vector2(r, h)), 72).rotateX(Math.PI / 2);
  const letter = new CatmullRomCurve3([[0.052, 0.052], [0.02, 0.079], [-0.03, 0.074], [-0.052, 0.04], [-0.024, 0.008], [0.024, -0.008], [0.052, -0.04], [0.03, -0.074], [-0.02, -0.079], [-0.052, -0.052]]
    .map(([a, b]) => new Vector3(a, b, 0)));
  pieces.push(
    { shape: medal, paint: GOLD, at: [0, y, z], turn: [-0.1, 0, 0], gloss: 0.98 },
    { shape: new TubeGeometry(letter, 70, 0.0165, 12), paint: 0xf6c75c, at: [0, y, z + 0.018], turn: [-0.1, 0, 0], gloss: 1 },
    { shape: new TorusGeometry(0.03, 0.011, 10, 28), paint: GOLD, at: [0, low.y - 0.026, low.z + 0.012], turn: [0, 0.9, 0], gloss: 1 },
  );
  return pieces;
}

/** Flat triangles between two rings of points, every second one left out for a piece in another colour. */
function facets(rings: [number, number, number][], odd: number): BufferGeometry {
  const point = ([r, h, turn]: [number, number, number], i: number): Triple => {
    const a = ((i + turn) / 8) * Math.PI * 2;
    return [Math.sin(a) * r, Math.cos(a) * r, h];
  };
  const position: number[] = [];
  for (let n = 0; n < rings.length - 1; n++) {
    const [inner, outer] = [rings[n], rings[n + 1]];
    const step = Math.round(outer[2] * 2 - inner[2] * 2);
    for (let i = 0; i < 8; i++) {
      const [a, b] = [point(inner, i), point(inner, i + 1)];
      const [c, d] = step > 0 ? [point(outer, i), point(outer, i - 1)] : [point(outer, i + 1), point(outer, i)];
      if (odd === 0) position.push(...a, ...d, ...c);
      else position.push(...(step > 0 ? [...a, ...c, ...b] : [...a, ...c, ...b]));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.computeVertexNormals();
  return g;
}

function diamond(): Piece[] {
  const line = hanging(0.44, 0.014);
  const low = line(0);
  const y = low.y - 0.115;
  const z = chest(0, y) + 0.05;
  const stone = (x: number, h: number, r: number, off: number): Piece[] => [
    ...[0, 1].map((odd) => ({
      shape: facets([[r * 0.46, r * 0.4, 0], [r * 0.74, r * 0.27, 0.5], [r, 0, 0]], odd), paint: odd ? 0x8cc3e6 : 0xf4fbff, at: [x, h, off] as Triple, gloss: 0.95,
    })),
    { shape: new CylinderGeometry(r * 0.462, r * 0.462, 0.004, 8).rotateX(Math.PI / 2), paint: 0xc4e4f7, at: [x, h, off + r * 0.4], gloss: 0.93 },
    { shape: new ConeGeometry(r, r * 0.6, 8).rotateX(-Math.PI / 2), paint: 0x7fb4d6, at: [x, h, off - r * 0.31], gloss: 0.9 },
  ];
  const pieces: Piece[] = [thread(line, 0.007, SILVER), ...stone(0, y, 0.112, z)];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    pieces.push(...stone(Math.sin(a) * 0.138, y + Math.cos(a) * 0.138, 0.024, z - 0.016));
  }
  pieces.push(
    { shape: new TorusGeometry(0.137, 0.011, 10, 60), paint: SILVER, at: [0, y, z - 0.026], gloss: 1 },
    { shape: new CapsuleGeometry(0.01, 0.04, 6, 12), paint: SILVER, at: [0, low.y + 0.01, low.z + 0.01], gloss: 1 },
  );
  along(line, 0.09).forEach((spot) => {
    const { x } = spot.at;
    if (Math.abs(x) > 0.1) pieces.push(...stone(x, spot.at.y, mix(0.026, 0.016, Math.abs(x) / 0.46), spot.at.z + 0.012));
  });
  return pieces;
}

export type Necklace = 'eye' | 'pearls' | 'coins' | 'chain' | 'diamond';

const MADE: Record<Necklace, { make: () => Piece[]; lines: Line[]; pendant?: [number, number] }> = {
  eye: { make: evilEye, lines: [hanging(0.42, 0)], pendant: [-2.09, 0.16] },
  pearls: { make: pearls, lines: [hanging(0.33, 0), hanging(0.54, 0)] },
  coins: { make: coins, lines: [hanging(0.44, 0)], pendant: [-1.99, 0.11] },
  chain: { make: chain, lines: [hanging(0.46, 0)], pendant: [-2.16, 0.17] },
  diamond: { make: diamond, lines: [hanging(0.44, 0)], pendant: [-2.06, 0.15] },
};
export const NECKLACES = Object.keys(MADE) as Necklace[];

/** The shade under a necklace: a soft ribbon along each line and a soft disc under the pendant. */
export function shade(lines: Line[], pendant?: [number, number]): Mesh {
  const position: number[] = [];
  const dark: number[] = [];
  const index: number[] = [];
  const put = (x: number, y: number, k: number): number => {
    position.push(x, y, chest(x, y) + 0.006);
    dark.push(k);
    return dark.length - 1;
  };
  for (const line of lines) {
    const steps = 80;
    for (let i = 0; i <= steps; i++) {
      const k = ((i / steps) * 2 - 1) * 0.82;
      const p = line(k);
      const q = line(k + 0.02);
      const [dx, dy] = [q.x - p.x, q.y - p.y];
      const l = Math.hypot(dx, dy) || 1;
      const row = [-0.095, -0.035, 0.03, 0.085].map((side, j) => put(p.x + 0.018 - (dy / l) * side, p.y - 0.035 + (dx / l) * side, j % 3 ? smoothstep(0.82, 0.6, Math.abs(k)) : 0));
      if (i > 0) row.slice(1).forEach((b, j) => index.push(row[j] - 4, row[j], b - 4, b - 4, row[j], b));
    }
  }
  if (pendant) {
    const [y, r] = pendant;
    const middle = put(0.03, y - 0.05, 1);
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const [near, far] = [0.95, 1.55].map((k, j) => put(0.03 + Math.sin(a) * r * k, y - 0.05 + Math.cos(a) * r * k, 1 - j));
      if (i > 0) index.push(middle, near, near - 2, near - 2, near, far, near - 2, far, far - 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('dark', new Float32BufferAttribute(dark, 1));
  g.setIndex(index);
  const mesh = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'attribute float dark; varying float vDark; void main() { vDark = dark; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vDark; void main() { gl_FragColor = vec4(0.05, 0.01, 0.015, vDark * vDark * (3.0 - 2.0 * vDark) * 0.42); }',
  }));
  mesh.renderOrder = 1;
  return mesh;
}

/** A necklace as it lies on the chest, with its shade as its child. */
export function createNecklace(name: Necklace): Mesh<BufferGeometry, ShaderMaterial> {
  const { make, lines, pendant } = MADE[name];
  const mesh = new Mesh(compose(make()), toyMaterial());
  mesh.add(shade(lines, pendant));
  return mesh;
}
