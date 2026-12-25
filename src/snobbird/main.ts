import { Cursor } from '../shared/cursor.ts';
import { all, find } from '../shared/dom.ts';
import type { Bird } from './bird/Bird.ts';
import { setUpNav } from './nav.ts';
import { Performer, type Mood } from './performer.ts';
import { Temper } from './temper.ts';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const compact = matchMedia('(max-width: 899px), (max-height: 519px)');

const MOST_PIXELS = 6e6;

const stage = find<HTMLElement>('#stage');
const box = find<HTMLElement>('#bird');
const canvas = find<HTMLCanvasElement>('#canvas');
const arrow = find<SVGElement>('#arrow');
const sideEye = find<HTMLElement>('#side-eye');

for (const line of all<HTMLElement>('[data-letters]')) {
  const offset = line.classList.contains('line-b') ? 5 : 0;
  line.replaceChildren(...[...line.textContent].map((letter, i) => {
    const span = document.createElement('span');
    span.textContent = letter;
    span.style.setProperty('--i', String(i + offset));
    return span;
  }));
}

const performer = new Performer(calm);
const temper = new Temper();
const cursor = new Cursor(find('#cursor'), 'a, button, input');
let bird: Bird | null = null;

/** Eyes of the bird and the size of its head, in page pixels. */
const head = { x: 0, y: 0, unit: 1 };
let pointer: { x: number; y: number } | null = null;
let lastPoke = -Infinity;
let inside: 'face' | 'wool' | null = null;
let script: number[] = [];

function measure(): void {
  const area = box.getBoundingClientRect();
  const { width, height } = area;
  let unit: number;
  let y: number;
  if (compact.matches) {
    unit = Math.min(height * 0.27, width * 0.31);
    y = unit * 1.36;
  } else {
    unit = 267 * Math.min(innerWidth / 1920, innerHeight / 1080);
    y = Math.min(height * 0.361, unit * 1.75);
  }
  const x = width / 2;
  head.x = area.left + x;
  head.y = area.top + y;
  head.unit = unit;
  const top = stage.getBoundingClientRect().top;
  stage.style.setProperty('--bird-head', `${Math.round(area.top - top)}px`);
  stage.style.setProperty('--bird-foot', `${Math.round(area.bottom - top)}px`);
  box.style.setProperty('--bird-unit', `${unit.toFixed(2)}px`);
  box.style.setProperty('--bird-eye', `${y.toFixed(1)}px`);
  bird?.layout({ width, height, scale: unit, x, y }, Math.min(quality.ratio, Math.sqrt(MOST_PIXELS / (width * height))));
}

/** Pixel ratio that is lowered when frames take too long. */
const quality = {
  ratio: Math.min(2, Math.max(devicePixelRatio, 1.25)),
  slow: 0,
  watch(ms: number): void {
    if (document.hidden || ms > 200) return;
    this.slow = this.slow * 0.96 + (ms > 24 ? 0.04 : 0);
    if (this.slow < 0.55 || this.ratio <= 1) return;
    this.ratio = Math.max(1, this.ratio * 0.82);
    this.slow = 0;
    measure();
  },
};

function react(mood: Mood, cost: number, side = 1): void {
  performer.react(mood, side);
  temper.say(mood);
  temper.spend(cost);
}

function look(x: number, y: number): void {
  performer.watch((x - head.x) / head.unit, (head.y - y) / head.unit);
}

const stopScript = (): void => {
  script.forEach((id) => clearTimeout(id));
  script = [];
};

/** Which part of the bird a point is on. */
function part(x: number, y: number): 'face' | 'wool' | null {
  const dx = (x - head.x) / head.unit;
  const dy = (y - head.y) / head.unit;
  if (dx * dx / 0.86 + (dy + 0.02) ** 2 / 0.5 < 1) return 'face';
  if (dy > 1.36 && Math.abs(dx) < 0.42 + (dy - 1.36) * 0.62) return 'wool';
  return null;
}

function touchBird(x: number, y: number, pressed: boolean): void {
  const now = performance.now();
  const at = part(x, y);
  const entered = at !== inside;
  inside = at;
  if (!at || (!entered && !pressed)) return;
  if (now - lastPoke < (pressed ? 350 : 1500)) return;
  lastPoke = now;
  if (at === 'face') react('hmph', 28, x < head.x ? -1 : 1);
  else react('ugh', 28);
}

addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  stopScript();
  const over = e.target instanceof Element ? e.target.closest('a, button, input, .card') : null;
  pointer = { x: e.clientX, y: e.clientY };
  look(e.clientX, e.clientY);
  if (over) inside = null;
  else touchBird(e.clientX, e.clientY, false);
}, { passive: true });

addEventListener('pointerdown', (e) => {
  stopScript();
  pointer = { x: e.clientX, y: e.clientY };
  look(e.clientX, e.clientY);
  if (e.target instanceof Element && !e.target.closest('a, button, input, .card')) {
    inside = null;
    touchBird(e.clientX, e.clientY, true);
  }
}, { passive: true });

if (touch) {
  addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    pointer = { x: t.clientX, y: t.clientY };
    look(t.clientX, t.clientY);
  }, { passive: true });
  addEventListener('touchend', () => {
    window.setTimeout(() => {
      pointer = null;
      performer.release();
    }, 1600);
  }, { passive: true });
}
document.addEventListener('focusin', (e) => {
  if (!(e.target instanceof HTMLElement) || !e.target.matches(':focus-visible')) return;
  const r = e.target.getBoundingClientRect();
  stopScript();
  look(r.left + r.width / 2, r.top + r.height / 2);
});
document.documentElement.addEventListener('pointerleave', () => {
  pointer = null;
  inside = null;
  performer.release();
});

const nav = setUpNav((button) => {
  const mood = button.dataset.mood as Mood;
  react(mood, 9, button.offsetLeft < 200 ? -1 : 1);
});

/** Opening sequence. Until the visitor moves, the bird eyes each part as it arrives. */
function play(): void {
  stopScript();
  temper.hush();
  temper.reset();
  stage.classList.remove('play');
  void stage.offsetWidth;
  stage.classList.add('play');
  nav.replay();
  if (pointer && !touch) return;
  const glance = (ms: number, x: number, y: number): void => {
    script.push(window.setTimeout(() => performer.watch(x, y), ms));
  };
  glance(0, 0, 0);
  if (compact.matches) {
    glance(550, 0.6, -2.2);
    glance(1500, -1.2, -2.6);
  } else {
    glance(420, 2, 0.3);
    glance(1250, 2.6, -1.5);
    glance(1750, -2.8, 0.2);
    glance(2500, -2.6, -1.9);
  }
  script.push(window.setTimeout(() => performer.release(), 3500));
}

find('#start').addEventListener('click', () => react('nope', 28));
find('#watch').addEventListener('click', () => {
  pointer = null;
  play();
});

let aim = -40;
function pointArrow(dt: number): void {
  const r = sideEye.getBoundingClientRect();
  const x = pointer?.x ?? head.x;
  const y = pointer?.y ?? head.y;
  const to = (Math.atan2(y - r.top - r.height / 2, x - r.left - r.width / 2) * 180) / Math.PI;
  const turn = ((to - aim + 540) % 360) - 180;
  aim += turn * (1 - Math.exp(-dt * 9));
  arrow.style.setProperty('--aim', `${aim.toFixed(1)}deg`);
}

let last = performance.now();
let visible = true;
function frame(now: number): void {
  const ms = now - last;
  last = now;
  const dt = Math.min(ms / 1000, 0.1);
  cursor.update(dt);
  pointArrow(dt);
  if (bird && visible) {
    bird.setPose(performer.update(dt));
    bird.render();
    quality.watch(ms);
  }
  requestAnimationFrame(frame);
}

async function wake(): Promise<void> {
  const [{ Bird: Model }, sculpt] = await Promise.all([
    import('./bird/Bird.ts'),
    fetch(`${import.meta.env.BASE_URL}bird.bin`).then((r) => {
      if (!r.ok) throw new Error(`bird.bin: ${r.status}`);
      return r.arrayBuffer();
    }),
  ]);
  const light = touch || (navigator.hardwareConcurrency ?? 8) <= 4;
  bird = new Model(canvas, sculpt, light ? 34000 : 70000);
  measure();
  bird.setPose(performer.pose);
  bird.render();
  box.classList.add('is-live');
}

new ResizeObserver(measure).observe(box);
addEventListener('resize', measure);
addEventListener('scroll', measure, { passive: true });
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(box);
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  box.classList.remove('is-live');
});
canvas.addEventListener('webglcontextrestored', () => box.classList.add('is-live'));

measure();
requestAnimationFrame(frame);
void Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]).then(play);
wake().catch((error: unknown) => {
  // the still picture stays in place where WebGL is missing
  console.warn('3D bird unavailable', error);
});
