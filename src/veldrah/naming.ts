import { t } from '../i18n/language.ts';
import { find, wait, verbatim } from '../shared/dom.ts';
import type { Grove } from './scene/Grove.ts';
import { list, names, take } from './names.ts';

/** milliseconds for which the page steps aside while a name burns */
const BURNS = 6400;
const WRITTEN = 1500;

/** The ashes ask for a name, write it in sparks above the water and let it rise into the crown. */
export function setUpNaming(calm: boolean, grove: () => Grove | null, onTaken: () => void): void {
  const stage = find<HTMLElement>('#stage');
  const card = find<HTMLElement>('#ashes');
  const coal = find<HTMLButtonElement>('#coal');
  const form = find<HTMLFormElement>('#naming');
  const input = find<HTMLInputElement>('#given');
  verbatim(input);
  const line = find<HTMLElement>('#kept');
  const written = find<HTMLElement>('#written');
  const says = find<HTMLElement>('#says');

  const retell = (all: string[]): void => {
    if (all.length) line.textContent = t('What the fire leaves is not nothing. Veldrah keeps {names}.', { names: list(all) });
  };
  const ask = (on: boolean): void => {
    card.classList.toggle('is-asked', on);
    form.hidden = !on;
    coal.setAttribute('aria-expanded', String(on));
    if (on) input.focus({ preventScroll: true });
    else input.value = '';
  };

  const burn = async (name: string): Promise<void> => {
    onTaken();
    written.textContent = name;
    stage.classList.add('is-burning');
    says.textContent = t('Veldrah keeps {names}.', { names: name });
    // the page needs a moment to fade, and a phone to put its keyboard away
    await wait(calm ? 60 : 650);
    fit(written);
    const scene = grove();
    if (scene && !calm) scene.burn(sparks(written, scene.fine ? 5200 : 3000));
    else {
      written.classList.add('is-shown');
      await wait(WRITTEN + 900);
      written.classList.remove('is-shown');
    }
    await wait(scene && !calm ? BURNS : 700);
    stage.classList.remove('is-burning');
    written.textContent = '';
    coal.focus({ preventScroll: true });
  };

  coal.addEventListener('click', () => ask(form.hidden !== false));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = input.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      input.focus();
      return;
    }
    input.blur();
    ask(false);
    retell(take(name));
    void burn(name);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    ask(false);
    coal.focus();
  });
  form.addEventListener('focusout', (e) => {
    if (!input.value && !(e.relatedTarget instanceof Node && card.contains(e.relatedTarget))) ask(false);
  });
  retell(names());
}

/** Makes the name as large as the window allows. */
function fit(written: HTMLElement): void {
  written.style.fontSize = '100px';
  const wide = written.getBoundingClientRect().width || 1;
  const size = Math.min((innerWidth * 0.8 * 100) / wide, innerHeight * 0.34, innerWidth * 0.2);
  written.style.fontSize = `${Math.max(34, size).toFixed(1)}px`;
}

/** Points inside the letters, x and y in pixels of the window, at most as many as asked for. */
function sparks(written: HTMLElement, most: number): Float32Array {
  const { left, top, width, height } = written.getBoundingClientRect();
  const { fontFamily, fontSize, direction } = getComputedStyle(written);
  const canvas = document.createElement('canvas');
  const margin = 20;
  canvas.width = Math.ceil(width) + margin * 2;
  canvas.height = Math.ceil(height) + margin * 2;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.font = `400 ${fontSize} ${fontFamily}`;
  c.direction = direction === 'rtl' ? 'rtl' : 'ltr';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(written.textContent, canvas.width / 2, canvas.height / 2);
  const { data } = c.getImageData(0, 0, canvas.width, canvas.height);
  const inside: number[] = [];
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (data[(y * canvas.width + x) * 4 + 3] > 90) inside.push(x + left - margin, y + top - margin);
    }
  }
  const many = inside.length / 2;
  const keep = Math.min(1, most / Math.max(1, many));
  const out: number[] = [];
  for (let i = 0; i < many; i++) {
    if (Math.random() < keep) out.push(inside[i * 2] + Math.random(), inside[i * 2 + 1] + Math.random());
  }
  return new Float32Array(out);
}
