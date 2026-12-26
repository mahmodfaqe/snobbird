import { Mesh, PerspectiveCamera, Scene, WebGLRenderer, type Object3D } from 'three';
import { Bird } from '../src/snobbird/bird/Bird.ts';
import sculpt from '../src/snobbird/bird/bird.bin?url';
import { createDish, SERVED } from '../src/snobbird/bird/food.ts';
import { fetchParts } from '../src/snobbird/bird/parts.ts';
import { restPose } from '../src/snobbird/bird/pose.ts';
import { createToy, STANCE } from '../src/snobbird/bird/toys.ts';
import { createShown } from '../src/snobbird/bird/trinkets.ts';
import { Wardrobe } from '../src/snobbird/bird/wardrobe.ts';
import { EXTRAS, FLOCK, KNITS } from '../src/snobbird/closet.ts';
import { DISHES, TOYS } from '../src/snobbird/game/rules.ts';
import { TRINKETS, type Trinket } from '../src/snobbird/trove.ts';
import { Grove } from '../src/veldrah/scene/Grove.ts';
import { COAL, FIGURE } from './shaders.ts';

/** Paints the still pictures of both pages. Open /studio/ in the dev server and save them. */
function paint(fragment: string, w: number, h: number, shifts: [number, number][]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false })!;
  const make = (type: number, src: string): WebGLShader => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, make(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(program, make(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.uniform2f(gl.getUniformLocation(program, 'uSize'), w, h);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const c = out.getContext('2d')!;
  shifts.forEach(([x, y], i) => {
    gl.uniform2f(gl.getUniformLocation(program, 'uShift'), x, y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    c.globalAlpha = 1 / (i + 1);
    c.drawImage(canvas, 0, 0);
  });
  c.globalAlpha = 1;
  return out;
}

/** Loose hair caught by the wind and the light, then sparks over everything. */
function finish(canvas: HTMLCanvasElement): void {
  const c = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  let s = 9;
  const rand = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  c.lineCap = 'round';
  for (let k = 0; k < 9; k++) {
    const y0 = 0.47 + k * 0.009;
    const x1 = 0.74 + rand() * 0.14;
    const y1 = 0.42 + k * 0.024 + rand() * 0.03;
    const wave = 0.03 + rand() * 0.035;
    for (let i = 0; i < 26; i++) {
      const o = (rand() + rand() - 1) * 0.022;
      const lit = 0.3 + rand() * 0.7;
      const g = c.createLinearGradient(0.585 * w, 0, x1 * w, 0);
      g.addColorStop(0, 'rgba(60, 22, 8, 0)');
      g.addColorStop(0.3, `rgba(${170 * lit + 40}, ${84 * lit + 14}, ${28 * lit + 6}, ${0.5 * lit})`);
      g.addColorStop(1, `rgba(255, ${150 + 50 * lit}, 80, 0)`);
      c.strokeStyle = g;
      c.lineWidth = (0.4 + rand() * 0.9) * (w / 500);
      c.beginPath();
      c.moveTo((0.585 + rand() * 0.02) * w, (y0 + o * 0.4) * h);
      c.bezierCurveTo(
        0.66 * w, (y0 + wave + o) * h,
        (x1 - 0.11) * w, (y1 + wave * 1.4 + o) * h,
        (x1 + o) * w, (y1 - wave + o * 1.8) * h,
      );
      c.stroke();
    }
  }
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 40; i++) {
    const x = rand() * w;
    const y = h * (0.16 + rand() * 0.84);
    const r = (0.8 + rand() * rand() * 4.6) * (w / 500);
    const g = c.createRadialGradient(x, y, 0, x, y, r * 2.6);
    g.addColorStop(0, `rgba(255, ${140 + rand() * 60}, 70, ${0.3 + rand() * 0.6})`);
    g.addColorStop(1, 'rgba(255, 90, 20, 0)');
    c.fillStyle = g;
    c.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
  }
  c.globalCompositeOperation = 'source-over';
}

const grid = (n: number): [number, number][] =>
  Array.from({ length: n * n }, (_, i) => [((i % n) + 0.5) / n - 0.5, (Math.floor(i / n) + 0.5) / n - 0.5]);

function offer(name: string, canvas: HTMLCanvasElement): void {
  const link = document.createElement('a');
  link.download = `${name}.png`;
  link.href = canvas.toDataURL('image/png');
  link.append(canvas);
  document.body.append(link);
}

/** The bird at rest, shown until the 3D one is ready. Same frame as .bird in the page. */
async function birdStill(): Promise<void> {
  const canvas = document.createElement('canvas');
  const bird = new Bird(canvas, await fetchParts(sculpt, 70000));
  bird.layout({ width: 1240, height: 1080, scale: 230, x: 620, y: 372.6 }, 1);
  bird.dress(FLOCK[0], KNITS[0].wool);
  bird.setPose(restPose());
  bird.render();
  offer('bird-still', canvas);
  icon(bird, 'icon-512', 512, 0.36);
  icon(bird, 'icon-full', 512, 0.28);
}

/** The head on gold, for home screens. Android cuts its own shape out of the full one, so there it is smaller. */
function icon(bird: Bird, name: string, size: number, head: number): void {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#c3a55f';
  c.fillRect(0, 0, size, size);
  const glow = c.createRadialGradient(size / 2, size * 0.44, 0, size / 2, size * 0.44, size * 0.68);
  ([[0, '#f7ecab'], [0.45, '#ead791'], [1, '#b8975a']] as const).forEach(([at, colour]) => glow.addColorStop(at, colour));
  c.fillStyle = glow;
  c.fillRect(0, 0, size, size);
  // painted larger and reduced, which keeps the down fine, and longer, so that the shoulders fade out below the edge
  const large = 1100;
  const place = { x: large / 2, y: large * 0.45, scale: large * head };
  const picture = bird.picture(large, large * 1.7, place, { ...restPose(), yaw: 0.16, roll: 0.05, gazeX: -0.2 });
  c.imageSmoothingQuality = 'high';
  c.drawImage(picture, 0, 0, picture.width, picture.width, 0, 0, size, size);
  offer(name, canvas);
}

/** view is the height that is to be seen; up and aside move the thing within it. */
interface Sitter { mesh: Object3D; view: number; up: number; aside?: number }

/** Small pictures on one sheet, so many in a row. */
function sheet(name: string, columns: number, rows: number, sitters: Sitter[]): void {
  const cell = 176;
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(cell, cell, false);
  renderer.setClearColor(0x000000, 0);
  const camera = new PerspectiveCamera(20, 1, 0.5, 20);
  const all = document.createElement('canvas');
  all.width = cell * columns;
  all.height = cell * rows;
  const c = all.getContext('2d')!;
  sitters.forEach(({ mesh, view, up, aside = 0 }, i) => {
    const scene = new Scene();
    scene.add(mesh);
    camera.position.set(-aside, -up, view / 2 / Math.tan((10 * Math.PI) / 180));
    renderer.render(scene, camera);
    c.drawImage(canvas, (i % columns) * cell, Math.floor(i / columns) * cell);
  });
  offer(name, all);
}

/** What comes out of the box, in the order the page expects. */
function trove(): void {
  const places: Partial<Record<Trinket, [number, number, number?]>> = {
    lantern: [1.24, 0.03], hoops: [1.68, 0], button: [1.2, 0], charms: [1.42, 0.09], medallions: [1.36, 0.05], bouquet: [1.24, -0.02],
    wrap: [1.24, 0], love: [1.22, 0], tennis: [1.24, 0], glitter: [1.16, 0.06, 0.17], moonstone: [1.1, 0.01, 0.08], butterfly: [1.4, 0.1], ribbon: [1.34, 0.1],
  };
  sheet('trove', 7, 2, TRINKETS.map((name) => {
    const [view, up, aside] = places[name] ?? [1.15, 0];
    return { mesh: createShown(name), view, up, aside };
  }));
}

/** Obstacles, extras and food, in the order the page expects. */
function thumbs(): void {
  const wide: Record<string, number> = { shades: 2.2, crown: 0.86, bow: 0.76 };
  const lift: Record<string, number> = { crown: -0.04, bow: 0.02, shades: -0.06 };
  /** height of the middle of each necklace */
  const middle: Record<string, number> = { eye: -1.86, pearls: -1.79, coins: -1.79, chain: -1.89, diamond: -1.85 };
  const extras = EXTRAS.map(({ id, neck }) => {
    const wardrobe = new Wardrobe();
    wardrobe.wear([id]);
    if (neck) {
      const mesh = wardrobe.chest.children[0] as Mesh;
      mesh.children[0].visible = false;
      mesh.position.set(0, -middle[id], -0.5);
      return { mesh, view: 0.98, up: 0 };
    }
    // the first two hold earrings
    const mesh = wardrobe.group.children[2] as Mesh;
    mesh.position.set(0, id === 'shades' ? -0.05 : 0, id === 'shades' ? -0.6 : 0);
    mesh.rotation.set(id === 'crown' ? 0.32 : 0.05, id === 'shades' ? 0.38 : 0, 0);
    return { mesh, view: wide[id], up: lift[id] };
  });
  const toys = TOYS.map((kind) => {
    const mesh = createToy(kind);
    mesh.rotation.set(...STANCE[kind]);
    return { mesh, view: 0.76, up: 0 };
  });
  const dishes = DISHES.map((dish) => {
    const mesh = createDish(dish);
    mesh.rotation.set(...SERVED[dish]);
    return { mesh, view: dish === 'gelato' ? 1.56 : 1.06, up: { pasta: 0.02, gelato: -0.18, burger: 0.02 }[dish as string] ?? 0 };
  });
  sheet('thumbs', 4, 6, [...toys, ...extras, ...dishes]);
}

/** The tree at sunset, for browsers that cannot draw it. */
async function groveStill(): Promise<void> {
  const canvas = document.createElement('canvas');
  const grove = new Grove(canvas);
  grove.layout(1600, 900, 1);
  await grove.plant(2220, 190000);
  grove.render(24, 0.016, 1, 1);
  offer('grove-still', canvas);
}

async function watcher(): Promise<void> {
  const width = 600;
  const height = 776;
  const field = document.createElement('canvas');
  const grove = new Grove(field);
  grove.layout(width, height, 1.6);
  await grove.plant(2220, 170000);
  grove.render(31, 0.016, 0.42, 1);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  c.filter = 'blur(2.2px) brightness(0.82)';
  c.drawImage(field, -width * 0.06, -height * 0.1, width * 1.12, height * 1.12);
  c.filter = 'none';
  c.drawImage(paint(FIGURE, width, height, grid(3)), 0, 0);
  finish(canvas);
  offer('watcher', canvas);
}

await birdStill();
thumbs();
trove();
await groveStill();
await watcher();
offer('coal', paint(COAL, 480, 480, grid(3)));
document.title = 'Studio: ready';
