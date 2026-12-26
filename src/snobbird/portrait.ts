import { dismiss, present } from '../shared/dialog.ts';
import { joined, lang, num, t } from '../i18n/language.ts';
import { find } from '../shared/dom.ts';
import type { Bird } from './bird/Bird.ts';
import { restPose, type Pose } from './bird/pose.ts';
import { metres, type Character } from './closet.ts';
import type { Tally } from './game/rules.ts';
import { GESTURES } from './gestures.ts';
import { short } from './save.ts';

const WIDTH = 1080;
const HEIGHT = 1350;
const CREAM = '#fbf9ef';
const WINE = '#4a0f24';
const CORAL = '#f4845a';
const DISPLAY = '"Titan One", "Dotted I", "Estedad Black"';
const TEXT = '"Nunito", "Estedad"';
/** The side on which the lines begin, and a place so far from it. */
const START = joined ? 'right' : 'left';
const from = (x: number): number => (joined ? WIDTH - x : x);
/** Letters with dots above or below them need more air between the two lines of a name. */
const AIR = joined || lang === 'tr' ? 16 : 0;
const ADDRESS = 'mahmodfaqe.github.io/snobbird';
const capitals = (words: string): string => words.toLocaleUpperCase(lang === 'tr' ? 'tr' : 'en');

/** Ways to look down on whoever holds the camera. */
const POSES: Partial<Pose>[] = [
  { yaw: -0.34, roll: 0.05, gazeX: 0.36, leftLid: 0.58, rightLid: 0.5, squint: 0.5 },
  { yaw: -0.24, pitch: 0.04, roll: -0.06, gazeX: 0.3, leftLid: 0.5, rightLid: 0.6, squint: 0.5, ...GESTURES.judge(0, 1) },
  { yaw: 0.12, pitch: 0.17, roll: 0.1, bow: -0.05, gazeX: -0.1, gazeY: -0.14, leftLid: 0.47, rightLid: 0.47, squint: 0.55, ...GESTURES.hips(0) },
  { yaw: 0.4, pitch: 0.14, roll: 0.05, gazeX: 0.2, leftLid: 0, rightLid: 0, squint: 0.5, ...GESTURES.stop(1, 0, 1) },
];
let turn = 0;

export interface Sitter {
  bird: Bird;
  character: Character;
  fans: number;
  /** the game that has just ended, if there was one */
  tally: Tally | null;
}

/** Paints a poster of the bird as it is dressed now. */
async function paint({ bird, character, fans, tally }: Sitter): Promise<HTMLCanvasElement> {
  const name = capitals(t(character.name));
  const title = capitals(t('A snobbird game'));
  const facts: [string, string][] = tally
    ? [['JUDGED', num(tally.judged)], ['NEW FANS', `+${num(tally.score)}`], ['EGO', t(character.ego)]]
    : [['NECK', metres(character.neck)], ['FANS', short(fans)], ['EGO', t(character.ego)]];
  // the fonts come in parts, one for each group of letters, so they have to see every word there will be
  const written = [name, title, ...facts.flatMap(([label, value]) => [t(label), value]), ADDRESS].join(' ');
  await Promise.all([`400 100px ${DISPLAY}`, ...[700, 800, 900].map((weight) => `${weight} 30px ${TEXT}`)].map((font) => document.fonts.load(font, written)));
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const c = canvas.getContext('2d')!;
  backdrop(c);
  const pose = { ...restPose(), ...POSES[turn++ % POSES.length] };
  c.drawImage(bird.picture(WIDTH, 1060, { x: 540, y: 386, scale: 218 }, pose, [0.84, 0.95]), 0, 0, WIDTH, 1060);

  c.direction = joined ? 'rtl' : 'ltr';
  c.textBaseline = 'alphabetic';
  spaced(c, title, 108, 92, 27, 2.4, CREAM);
  seal(c, from(72), 82, 21);

  const words = name.split(' ');
  const last = words.pop()!;
  c.textAlign = START;
  c.fillStyle = CREAM;
  c.font = `400 92px ${DISPLAY}`;
  c.fillText(words.join(' '), from(66), 1012 - AIR);
  c.fillStyle = WINE;
  let size = 176;
  do c.font = `400 ${size -= 4}px ${DISPLAY}`; while (c.measureText(last).width > WIDTH - 126);
  c.fillText(last, from(60), 1022 + size * 0.76);

  facts.forEach(([label, value], i) => {
    const x = 68 + i * 262;
    spaced(c, t(label), x, 1228, 23, 3.2, 'rgb(255 248 224 / 0.8)');
    c.fillStyle = label === 'EGO' ? CORAL : CREAM;
    c.font = `900 46px ${TEXT}`;
    c.fillText(value, from(x), 1280);
  });
  c.textAlign = joined ? 'left' : 'right';
  c.direction = 'ltr';
  c.fillStyle = 'rgb(255 248 224 / 0.8)';
  c.font = `700 25px ${TEXT}`;
  c.fillText(ADDRESS, from(WIDTH - 62), 91);
  return canvas;
}

function backdrop(c: CanvasRenderingContext2D): void {
  const across = c.createLinearGradient(0, 0, WIDTH, 0);
  ([[0, '#a3854a'], [0.18, '#b99e5e'], [0.5, '#c8b26c'], [0.82, '#b99d60'], [1, '#a28449']] as const)
    .forEach(([at, colour]) => across.addColorStop(at, colour));
  c.fillStyle = across;
  c.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = c.createRadialGradient(540, 540, 0, 540, 540, 640);
  ([[0, '#f5eaa6'], [0.34, '#eddc97'], [0.62, 'rgb(219 196 124 / 0.72)'], [1, 'rgb(200 178 108 / 0)']] as const)
    .forEach(([at, colour]) => glow.addColorStop(at, colour));
  c.fillStyle = glow;
  c.fillRect(0, 0, WIDTH, HEIGHT);
  const shade = c.createLinearGradient(0, 0, 0, HEIGHT);
  shade.addColorStop(0, 'rgb(122 94 44 / 0.28)');
  shade.addColorStop(0.3, 'rgb(122 94 44 / 0)');
  shade.addColorStop(0.72, 'rgb(122 94 44 / 0)');
  shade.addColorStop(1, 'rgb(104 76 32 / 0.5)');
  c.fillStyle = shade;
  c.fillRect(0, 0, WIDTH, HEIGHT);
}

/** Small capitals with air between them; not every browser can space text on a canvas. Joined letters get none. */
function spaced(c: CanvasRenderingContext2D, words: string, x: number, y: number, size: number, gap: number, colour: string): void {
  c.font = `800 ${size}px ${TEXT}`;
  c.fillStyle = colour;
  c.textAlign = START;
  if (joined) {
    c.fillText(words, from(x), y);
    return;
  }
  let at = x;
  for (const letter of words) {
    c.fillText(letter, at, y);
    at += c.measureText(letter).width + gap;
  }
}

function seal(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.fillStyle = CORAL;
  c.beginPath();
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const k = r * (1 + 0.07 * Math.cos(a * 8));
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.fill();
  c.strokeStyle = '#3b0c1c';
  c.lineWidth = 4;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(x - 8, y + 1);
  c.lineTo(x - 2, y + 7);
  c.lineTo(x + 9, y - 6);
  c.stroke();
}

/** The frame the poster is shown in, with ways to keep it or to send it. */
export class Portrait {
  private readonly frame = find<HTMLDialogElement>('#frame');
  private readonly picture = find<HTMLImageElement>('#picture');
  private readonly keep = find<HTMLAnchorElement>('#keep');
  private readonly send = find<HTMLButtonElement>('#send');
  private file: File | null = null;
  private busy = false;

  constructor() {
    find('#shut').addEventListener('click', () => this.close());
    // a click beside the picture lands on the dialog itself
    this.frame.addEventListener('click', (e) => {
      if (e.target === this.frame) this.close();
    });
    this.send.addEventListener('click', () => {
      if (!this.file) return;
      // the visitor may change their mind in the system's sheet, which counts as an error there
      navigator.share({ files: [this.file], text: `https://${ADDRESS}/` }).catch(() => undefined);
    });
  }

  async take(sitter: Sitter): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const canvas = await paint(sitter);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
      if (!blob) return;
      const name = `${sitter.character.name.toLowerCase().replaceAll(' ', '-')}.jpg`;
      this.file = new File([blob], name, { type: blob.type });
      URL.revokeObjectURL(this.picture.src);
      this.picture.src = this.keep.href = URL.createObjectURL(blob);
      this.picture.alt = t('Portrait of {name}', { name: t(sitter.character.name) });
      this.keep.download = name;
      this.send.hidden = !navigator.canShare?.({ files: [this.file] });
      await this.picture.decode();
      if (!this.frame.hasAttribute('open')) present(this.frame);
    } finally {
      this.busy = false;
    }
  }

  close(): void {
    if (this.frame.hasAttribute('open')) dismiss(this.frame);
  }
}
