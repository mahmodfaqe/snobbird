import { random } from '../../shared/random.ts';

/**
 * The tree is drawn in the pixels of a 1920 x 1080 frame, y down, with z running
 * towards the viewer. Trunk and limbs follow hand-placed curves; the twigs are
 * grown towards points scattered through the crown until every point is reached.
 */
export interface Node {
  x: number;
  y: number;
  z: number;
  radius: number;
  parent: number;
}

type Point = [number, number, number];

const CROWN: [number, number][] = [
  [168, 716], [196, 640], [226, 566], [236, 486], [262, 420], [330, 372], [404, 356], [470, 304],
  [544, 262], [566, 226], [636, 210], [700, 166], [790, 168], [850, 188], [902, 176], [946, 138],
  [1016, 116], [1090, 138], [1160, 152], [1186, 200], [1262, 206], [1336, 226], [1372, 276],
  [1412, 318], [1440, 384], [1486, 452], [1508, 526], [1536, 606], [1488, 652], [1388, 690],
  [1290, 700], [1200, 668], [1090, 636], [1010, 610], [930, 560], [850, 600], [760, 640], [650, 668],
  [560, 692], [470, 716], [380, 706], [290, 738], [214, 744],
];

const LIMBS: { path: Point[]; from: number; to: number }[] = [
  { path: [[900, 640, 10], [838, 602, 30], [752, 594, 42], [650, 622, 50], [548, 640, 46], [440, 652, 40], [330, 690, 30], [232, 706, 20]], from: 31, to: 3 },
  { path: [[892, 628, 0], [820, 548, 8], [736, 494, 20], [630, 454, 26], [520, 424, 24], [410, 432, 18], [318, 474, 10]], from: 33, to: 3 },
  { path: [[898, 610, -10], [852, 500, -6], [802, 402, 4], [742, 318, 10], [668, 262, 8], [598, 254, 0]], from: 30, to: 3 },
  { path: [[914, 604, 0], [916, 492, 10], [906, 392, 18], [930, 290, 14], [986, 206, 6], [1014, 150, 0]], from: 34, to: 3 },
  { path: [[930, 610, 6], [1002, 512, 16], [1070, 428, 22], [1108, 330, 16], [1150, 244, 6], [1168, 184, 0]], from: 38, to: 4 },
  { path: [[938, 622, 0], [1040, 562, -6], [1150, 520, 0], [1252, 452, 8], [1330, 370, 8], [1372, 312, 0]], from: 38, to: 4 },
  { path: [[948, 644, 12], [1056, 616, 30], [1172, 612, 42], [1290, 624, 44], [1398, 612, 34], [1490, 604, 22]], from: 34, to: 4 },
  { path: [[884, 650, 34], [790, 642, 56], [684, 672, 64], [560, 688, 62], [430, 704, 52], [306, 736, 40], [214, 750, 30]], from: 17, to: 2.4 },
  { path: [[956, 656, 34], [1050, 666, 56], [1150, 690, 64], [1242, 714, 60], [1312, 752, 50], [1350, 780, 40]], from: 15, to: 2.2 },
  { path: [[930, 600, -30], [980, 480, -50], [1010, 380, -60], [1056, 260, -50]], from: 26, to: 4 },
  { path: [[890, 600, -30], [842, 460, -55], [858, 340, -60], [838, 240, -40]], from: 26, to: 4 },
];

const ROOTS: { foot: number; rise: number; limb: number }[] = [
  { foot: 690, rise: 838, limb: 0 }, { foot: 724, rise: 846, limb: 1 }, { foot: 760, rise: 838, limb: 2 },
  { foot: 792, rise: 852, limb: 0 }, { foot: 820, rise: 844, limb: 1 }, { foot: 846, rise: 856, limb: 10 },
  { foot: 868, rise: 848, limb: 3 }, { foot: 892, rise: 860, limb: 2 }, { foot: 914, rise: 852, limb: 3 },
  { foot: 938, rise: 862, limb: 4 }, { foot: 960, rise: 850, limb: 3 }, { foot: 984, rise: 858, limb: 5 },
  { foot: 1008, rise: 846, limb: 4 }, { foot: 1034, rise: 854, limb: 9 }, { foot: 1062, rise: 842, limb: 6 },
  { foot: 1096, rise: 848, limb: 5 }, { foot: 1134, rise: 838, limb: 6 },
];

const STEP = 13;
const REACH = 120;
const KILL = 21;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Point on a Catmull-Rom curve through the given points, t from 0 to 1. */
function along(path: Point[], t: number): Point {
  const f = Math.min(0.99999, Math.max(0, t)) * (path.length - 1);
  const i = Math.floor(f);
  const k = f - i;
  const at = (n: number): Point => path[Math.min(path.length - 1, Math.max(0, n))];
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  return [0, 1, 2].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * k
    + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * k * k
    + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * k * k * k)) as Point;
}

const length = (path: Point[]): number =>
  path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);

function inside(x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = CROWN.length - 1; i < CROWN.length; j = i++) {
    const [ax, ay] = CROWN[i];
    const [bx, by] = CROWN[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

export function growTree(): Node[] {
  const rand = random(11);
  const nodes: Node[] = [];
  const add = (x: number, y: number, z: number, radius: number, parent: number): number => {
    nodes.push({ x, y, z, radius, parent });
    return nodes.length - 1;
  };

  const forks: number[] = [];
  LIMBS.forEach(({ path, from, to }, l) => {
    const steps = Math.round(length(path) / STEP);
    let last = -1;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const [x, y, z] = along(path, t);
      const bend = Math.sin(t * 17 + l * 2.1) * 7 + Math.sin(t * 37 + l) * 3;
      last = add(x + bend * 0.5, y + bend * Math.min(1, t * 4), z, lerp(from, to, Math.pow(t, 0.62)), last);
      if (s === 0) forks.push(last);
    }
  });

  const trunkFrom = nodes.length;

  // strands that rise from the roots, twist round the trunk and run into a limb
  ROOTS.forEach(({ foot, rise, limb }, r) => {
    const spread = (foot - 912) / 222;
    const twist = Math.sin(r * 2.4) * 26;
    const front = 40 * Math.sqrt(Math.max(0, 1 - spread * spread * 0.9)) + (r % 3) * 9;
    const fork = nodes[forks[limb]];
    const path: Point[] = [
      [foot + spread * 90, rise + 8, front * 0.5],
      [foot + spread * 18, rise - 4, front * 0.8],
      [912 + spread * 150, 800, front],
      [912 + spread * 104 + twist * 0.5, 740, front + 6],
      [912 + spread * 84 + twist, 680, front],
      [lerp(912 + spread * 74, fork.x, 0.6), 640, lerp(front, fork.z + 14, 0.6)],
      [fork.x, fork.y, fork.z + 12],
      [nodes[forks[limb] + 5].x, nodes[forks[limb] + 5].y, nodes[forks[limb] + 5].z + 8],
      [nodes[forks[limb] + 12].x, nodes[forks[limb] + 12].y, nodes[forks[limb] + 12].z],
    ];
    const steps = Math.round(length(path) / 9);
    let last = -1;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const [x, y, z] = along(path, t);
      const swell = 1 + 0.16 * Math.sin(t * 23 + r * 1.9);
      const body = t < 0.16 ? lerp(3, 17, t / 0.16) : lerp(25, 11, (t - 0.16) / 0.84);
      last = add(x + Math.sin(t * 19 + r) * 3, y, z, body * swell, last);
    }
  });

  const targets: { p: Point; done: boolean }[] = [];
  while (targets.length < 5200) {
    const x = lerp(160, 1540, rand());
    const y = lerp(110, 750, rand());
    if (!inside(x, y)) continue;
    const depth = 150 * Math.sqrt(Math.max(0.05, 1 - ((x - 880) / 760) ** 2));
    targets.push({ p: [x, y, (rand() * 2 - 1) * depth], done: false });
  }
  // thin sprays that hang below the crown
  for (let i = 0; i < 420; i++) {
    const left = i % 5 < 3;
    const t = rand();
    const x = left ? lerp(180, 720, t) : lerp(1060, 1372, t);
    const y = left ? lerp(752, 690, t) : lerp(690, 782, t);
    targets.push({ p: [x, y + (rand() - 0.42) * 58, 30 + rand() * 50], done: false });
  }

  const cell = REACH;
  const grid = new Map<string, number[]>();
  const slot = (x: number, y: number): string => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  const enlist = (i: number): void => {
    const k = slot(nodes[i].x, nodes[i].y);
    const list = grid.get(k);
    if (list) list.push(i);
    else grid.set(k, [i]);
  };
  for (let i = 0; i < nodes.length; i++) if (nodes[i].y < 790 && (i < trunkFrom || nodes[i].y < 660)) enlist(i);

  for (let round = 0; round < 90; round++) {
    const pull = new Map<number, [number, number, number, number]>();
    let open = 0;
    for (const t of targets) {
      if (t.done) continue;
      open++;
      const cx = Math.floor(t.p[0] / cell);
      const cy = Math.floor(t.p[1] / cell);
      let best = -1;
      let near = REACH * REACH;
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          for (const i of grid.get(`${gx},${gy}`) ?? []) {
            const n = nodes[i];
            const d = (n.x - t.p[0]) ** 2 + (n.y - t.p[1]) ** 2 + ((n.z - t.p[2]) * 0.6) ** 2;
            if (d < near) {
              near = d;
              best = i;
            }
          }
        }
      }
      if (best < 0) continue;
      if (near < KILL * KILL) {
        t.done = true;
        continue;
      }
      const n = nodes[best];
      const l = Math.sqrt(near) || 1;
      const p = pull.get(best) ?? [0, 0, 0, 0];
      p[0] += (t.p[0] - n.x) / l;
      p[1] += (t.p[1] - n.y) / l;
      p[2] += (t.p[2] - n.z) / l;
      p[3]++;
      pull.set(best, p);
    }
    if (open === 0 || pull.size === 0) break;
    for (const [i, [px, py, pz]] of pull) {
      const n = nodes[i];
      const l = Math.hypot(px, py, pz) || 1;
      const wild = 0.42;
      const dx = px / l + (rand() - 0.5) * wild;
      const dy = py / l + (rand() - 0.5) * wild - 0.05;
      const dz = pz / l + (rand() - 0.5) * wild;
      enlist(add(n.x + dx * STEP, n.y + dy * STEP, n.z + dz * STEP, 0, i));
    }
  }

  // twigs thicken towards the limb they came from
  const load = new Float64Array(nodes.length);
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (n.radius > 0) continue;
    if (load[i] === 0) load[i] = Math.pow(1.15, 2.3);
    n.radius = Math.pow(load[i], 1 / 2.3);
    if (n.parent >= 0) load[n.parent] += Math.pow(n.radius, 2.3) * 0.94;
  }
  return nodes;
}
