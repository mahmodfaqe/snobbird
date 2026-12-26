import { keepOffline } from '../app/install.ts';
import { figures, lower, t, translate, setUpLanguages } from '../i18n/language.ts';
import { all, find, wait } from '../shared/dom.ts';
import { Sharpness } from '../shared/sharpness.ts';
import { Ambience } from './ambience.ts';
import { setUpNaming } from './naming.ts';
import { Grove } from './scene/Grove.ts';
import { setUpStory } from './story.ts';

document.documentElement.classList.add('is-awake');

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const light = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4;

const MOST_PIXELS = 6e6;
/** The words do not wait longer than this for the scene, in milliseconds. */
const PATIENCE = 4600;

translate(document.body);
setUpLanguages(find('#language'), find('#languages'));
document.title = `${t('Veldrah')}: ${find('#chapter').textContent}`;
for (const count of all('.count b, .count span')) count.textContent = figures(count.textContent);

const stage = find<HTMLElement>('#stage');
const loader = find<HTMLElement>('#loader');
const canvas = find<HTMLCanvasElement>('#scene');
const hours = all<HTMLButtonElement>('#hours button');

all<SVGPathElement>('.title path').forEach((path, i) => path.style.setProperty('--i', String(i)));

/** Hour of the sky: 0 night, 1 sunset, 2 day. */
const sky = {
  hour: 0,
  from: 0,
  to: 0,
  start: 0,
  length: 1,
  /** The sky drifts by itself until somebody picks an hour. */
  adrift: true,
  go(to: number, seconds: number): void {
    this.from = this.hour;
    this.to = to;
    this.start = performance.now();
    this.length = seconds * 1000;
  },
  update(now: number): void {
    const t = Math.min(1, (now - this.start) / this.length);
    const eased = t * t * (3 - 2 * t);
    this.hour = this.from + (this.to - this.from) * eased;
    if (t === 1 && this.adrift && !calm) this.go(this.to > 1 ? 0.35 : 2, 28);
  },
};

const sharp = new Sharpness(Math.min(light ? 1.5 : 2, devicePixelRatio), 0.75);
let grown = 0;
let film = 0;
let grove: Grove | null = null;
const ambience = new Ambience();
/** Draws one frame where nothing moves by itself. */
let redraw = (): void => {};

async function open(): Promise<void> {
  const scene = new Grove(canvas);
  const fit = (): void => {
    const { clientWidth: w, clientHeight: h } = canvas;
    scene.layout(w, h, Math.min(sharp.ratio, Math.sqrt(MOST_PIXELS / Math.max(1, w * h))));
  };
  fit();
  addEventListener('resize', fit);
  loader.style.setProperty('--done', '0.35');
  const detail = Math.min(2, Math.max(1.25, devicePixelRatio)) * Math.max(0.75, Math.min(1.3, innerWidth / 1920));
  const plant = (): Promise<void> =>
    scene.plant(Math.round(1480 * (light ? 1.15 : detail)), light ? 110000 : 190000);
  await plant();
  loader.style.setProperty('--done', '1');

  addEventListener('pointermove', (e) => scene.lean((e.clientX / innerWidth) * 2 - 1), { passive: true });
  document.documentElement.addEventListener('pointerleave', () => scene.lean(0));

  let last = performance.now();
  const born = last;
  let shown = true;
  let whole = true;
  new IntersectionObserver((entries) => { shown = entries[entries.length - 1].isIntersecting; }).observe(canvas);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    whole = false;
    stage.classList.remove('is-lit');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    void plant().then(() => {
      whole = true;
      stage.classList.add('is-lit');
      requestAnimationFrame(still);
    });
  });
  const frame = (now: number): void => {
    const ms = now - last;
    last = now;
    const dt = Math.min(0.1, ms / 1000);
    sky.update(now);
    ambience.tune(sky.hour);
    grown = calm ? 1 : Math.min(1, grown + dt / 3.4);
    if (shown && whole) scene.render(calm ? 20 : 20 + (now - born) / 1000, dt, sky.hour, grown);
    if (!document.hidden && sharp.feed(ms)) fit();
    if (!calm || now - born < 400) requestAnimationFrame(frame);
  };
  const still = (now: number): void => { if (calm) frame(now); };
  if (calm) {
    sky.hour = sky.from = sky.to = 1;
    addEventListener('resize', () => requestAnimationFrame(frame));
  } else sky.go(1, 5.2);
  requestAnimationFrame(frame);
  stage.classList.add('is-lit');
  if (calm) redraw = () => requestAnimationFrame(frame);
  grove = scene;
}

/** Moves the sky to an hour and leaves it there. */
function toHour(hour: number, button?: HTMLButtonElement): void {
  hours.forEach((b) => b.removeAttribute('aria-current'));
  button?.setAttribute('aria-current', 'true');
  sky.adrift = false;
  sky.go(hour, 3.4);
  if (calm) sky.hour = sky.from = sky.to;
  redraw();
}

function setUpHours(): void {
  hours.forEach((button) => button.addEventListener('click', () => toHour(Number(button.dataset.hour), button)));
}

/** Wind in the crown, to be seen and heard. */
function blow(): void {
  grove?.blow();
  ambience.gust();
}

function setUpSound(): void {
  const hear = find<HTMLButtonElement>('#hear');
  hear.addEventListener('click', () => {
    hear.setAttribute('aria-pressed', String(ambience.toggle()));
    ambience.tune(sky.hour);
  });
  document.addEventListener('visibilitychange', () => ambience.rest(document.hidden));
}

function endFilm(): void {
  if (!stage.classList.contains('is-film')) return;
  clearTimeout(film);
  stage.classList.remove('is-film');
  sky.go(1.25, 3);
  find<HTMLButtonElement>('#film').focus({ preventScroll: true });
}

function setUpFilm(): void {
  find('#film').addEventListener('click', (e) => {
    e.stopPropagation();
    hours.forEach((b) => b.removeAttribute('aria-current'));
    sky.adrift = true;
    stage.classList.add('is-film');
    sky.go(0, 1.4);
    film = window.setTimeout(() => {
      sky.go(2, 15);
      film = window.setTimeout(endFilm, 16000);
    }, 1700);
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') endFilm();
  });
  stage.addEventListener('click', endFilm);
}

function setUpSearch(): void {
  const form = find<HTMLFormElement>('#search');
  const input = find<HTMLInputElement>('#query');
  const toggle = find<HTMLButtonElement>('#find');
  const match = (): HTMLButtonElement | undefined => {
    const wanted = lower(input.value.trim());
    return wanted ? hours.find((b) => lower(b.textContent).includes(wanted)) : undefined;
  };
  const show = (found?: HTMLButtonElement): void =>
    hours.forEach((b) => b.classList.toggle('is-match', b === found));
  const setOpen = (on: boolean): void => {
    form.classList.toggle('is-open', on);
    toggle.setAttribute('aria-expanded', String(on));
    input.tabIndex = on ? 0 : -1;
    show();
    if (on) input.focus();
    else input.value = '';
  };
  input.addEventListener('input', () => show(match()));
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    setOpen(false);
    toggle.focus();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.classList.contains('is-open')) {
      setOpen(true);
      return;
    }
    match()?.click();
    setOpen(false);
  });
  form.addEventListener('focusout', (e) => {
    if (e.relatedTarget instanceof Node && form.contains(e.relatedTarget)) return;
    if (!input.value) setOpen(false);
  });
}

async function tell(): Promise<void> {
  const beat = calm ? 0 : 1;
  await wait(2300 * beat);
  stage.classList.add('is-open');
  await wait(1000 * beat);
  stage.classList.add('is-named');
  await wait(1500 * beat);
  stage.classList.add('is-told');
}

setUpHours();
setUpFilm();
setUpSearch();
setUpSound();
setUpNaming(calm, () => grove, blow);
setUpStory(calm, (chapter, index) => {
  toHour(chapter.hour);
  if (index === 3) blow();
});
const scene = open().catch((error: unknown) => {
  // without WebGL a still picture stands in, and the story can still be read
  console.warn('Scene unavailable', error);
  stage.classList.add('is-plain');
  for (const button of hours) button.disabled = true;
});
void Promise.race([scene, wait(PATIENCE)]).then(tell);
keepOffline('../');
