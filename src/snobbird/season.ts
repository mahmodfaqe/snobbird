import { find } from '../shared/dom.ts';

type Season = 'winter' | 'spring' | 'autumn';

interface Flake {
  x: number;
  y: number;
  size: number;
  speed: number;
  phase: number;
  colour: string;
}

const COLOURS: Record<Season, string[]> = {
  winter: ['#ffffff', '#fdfaf0'],
  spring: ['#f7c4cf', '#fbe1e4', '#ee9fb2'],
  autumn: ['#c9622f', '#d98a35', '#8f3a2a', '#b8802c'],
};
/** pixels of window for one of them, and the most there can be */
const ROOM = 9500;
const MOST = 150;

/** The season north of the equator. Nothing falls in summer. */
function season(month = new Date().getMonth()): Season | null {
  if (month === 11 || month < 2) return 'winter';
  if (month >= 2 && month < 5) return 'spring';
  return month >= 8 ? 'autumn' : null;
}

/** Snow, petals or leaves behind the words of the lobby. */
export class Weather {
  private readonly canvas = find<HTMLCanvasElement>('#weather');
  private readonly pen = this.canvas.getContext('2d');
  private readonly now = season();
  private flakes: Flake[] = [];
  private time = 0;
  /** 0 to 1, so that it begins and ends softly */
  private strength = 0;
  private width = 0;
  private height = 0;

  update(dt: number, on: boolean): void {
    const { pen, now } = this;
    if (!pen || !now || (!on && this.strength === 0)) return;
    this.strength = Math.min(1, Math.max(0, this.strength + (on ? dt : -dt * 2.5)));
    this.fit();
    this.time += dt;
    pen.clearRect(0, 0, this.width, this.height);
    if (this.strength === 0) return;
    const wind = Math.sin(this.time * 0.23) * 14;
    for (const flake of this.flakes) {
      const { size, phase } = flake;
      flake.y += flake.speed * dt;
      flake.x += (wind + Math.cos(this.time * 0.9 + phase) * 16) * dt * (size / 4);
      if (flake.y > this.height + size * 2) {
        flake.y = -size * 2;
        flake.x = Math.random() * this.width;
      }
      if (flake.x < -20) flake.x += this.width + 40;
      else if (flake.x > this.width + 20) flake.x -= this.width + 40;
      pen.globalAlpha = this.strength * Math.min(0.9, 0.35 + size / 12);
      pen.fillStyle = flake.colour;
      pen.beginPath();
      if (now === 'winter') pen.arc(flake.x, flake.y, size / 2, 0, 7);
      else {
        // turns over while it falls, so it is sometimes seen from the side
        const flat = 0.25 + 0.75 * Math.abs(Math.sin(this.time * 1.4 + phase));
        pen.ellipse(flake.x, flake.y, size * 1.25, size * 0.7 * flat, this.time * 0.7 + phase, 0, 7);
      }
      pen.fill();
    }
    pen.globalAlpha = 1;
  }

  private fit(): void {
    const { canvas, now } = this;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    const ratio = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    this.pen?.setTransform(ratio, 0, 0, ratio, 0, 0);
    const many = Math.min(MOST, Math.round((width * height) / ROOM));
    const colours = COLOURS[now ?? 'winter'];
    this.flakes = Array.from({ length: many }, () => {
      const size = 3 + Math.random() ** 2 * 7;
      return {
        x: Math.random() * width, y: Math.random() * height, size, speed: 18 + size * 7,
        phase: Math.random() * 6.3, colour: colours[Math.floor(Math.random() * colours.length)],
      };
    });
  }
}
