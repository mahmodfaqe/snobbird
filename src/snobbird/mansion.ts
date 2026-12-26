import { find } from '../shared/dom.ts';
import type { Character } from './closet.ts';

export interface Piece {
  id: string;
  name: string;
  price: number;
  /** the level from which it is for sale */
  level: number;
  /** Its picture. Colours that are shared inside get names that end in k, so that two copies do not get in each other's way. */
  art(k: string): string;
}

const shade = (id: string, stops: [number, string][], way = 'x2="0" y2="1"'): string =>
  `<linearGradient id="${id}" ${way}>${stops.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join('')}</linearGradient>`;
const GOLD: [number, string][] = [[0, '#f6dc93'], [0.45, '#c8963f'], [0.7, '#e9c36d'], [1, '#8d5f20']];

const leaf = (x: number, y: number, bend: number): string => {
  const mx = 100 + (x - 100) * 0.45;
  const my = y - bend;
  return `<path d="M100 270Q${mx} ${my} ${x} ${y}Q${mx + 14} ${my + 44} 100 270z"/>`;
};

export const HOUSE: Piece[] = [
  {
    id: 'home-plant', name: 'Palm', price: 1000, level: 1,
    art: (k) => `<svg viewBox="0 0 200 400"><defs>${shade(`leaf${k}`, [[0, '#7f9a4c'], [1, '#2f4a26']])}${shade(`pot${k}`, [[0, '#6d1a37'], [0.4, '#8d2b4b'], [1, '#3a0a1b']], 'x2="1" y2="0"')}</defs>`
      + `<g fill="url(#leaf${k})">${leaf(8, 190, 90)}${leaf(192, 176, 96)}${leaf(26, 92, 60)}${leaf(176, 78, 62)}${leaf(70, 22, 20)}${leaf(134, 12, 14)}${leaf(4, 270, 80)}${leaf(196, 262, 84)}</g>`
      + `<path d="M96 262h8l3 50H93z" fill="#5b4422"/><path d="M52 300h96l-13 88q-1 8-9 8H74q-8 0-9-8z" fill="url(#pot${k})"/><rect x="45" y="290" width="110" height="20" rx="8" fill="#8d2b4b"/></svg>`,
  },
  {
    id: 'home-window', name: 'Window', price: 1500, level: 1,
    art: (k) => `<svg viewBox="0 0 300 420"><defs>${shade(`sky${k}`, [[0, '#6f7fa6'], [0.5, '#e8a987'], [1, '#fbe3a4']])}${shade(`cloth${k}`, [[0, '#8f2c48'], [0.5, '#5d1430'], [1, '#7d2240']], 'x2="1" y2="0"')}${shade(`rail${k}`, GOLD)}</defs>`
      + `<path d="M62 392V150a88 88 0 0 1 176 0v242z" fill="#fbf3d9"/><path d="M76 378V152a74 74 0 0 1 148 0v226z" fill="url(#sky${k})"/><circle cx="184" cy="214" r="21" fill="#fff3cf"/>`
      + '<path d="M76 316q36-40 74-12t74-22v96H76z" fill="#8d7f63"/><path d="M76 344q50-26 88-6t60-10v50H76z" fill="#5f6442"/>'
      + `<path d="M150 78v300M76 172h148M76 274h148" stroke="#fbf3d9" stroke-width="8"/><rect x="48" y="386" width="204" height="16" rx="5" fill="#fff9e6"/>`
      + `<path d="M22 46h92q4 130-38 214 0 90-12 146H16q12-180 6-360zM278 46h-92q-4 130 38 214 0 90 12 146h48q-12-180-6-360z" fill="url(#cloth${k})"/>`
      + '<path d="M46 50q4 150-10 350M74 50q0 130-22 200M254 50q-4 150 10 350M226 50q0 130 22 200" fill="none" stroke="#3d0a1e" stroke-opacity=".45" stroke-width="5"/>'
      + `<path d="M40 262h40M220 262h40" stroke="url(#rail${k})" stroke-width="9" stroke-linecap="round"/><rect x="8" y="36" width="284" height="11" rx="5.5" fill="url(#rail${k})"/><circle cx="10" cy="41" r="10" fill="#e9c36d"/><circle cx="290" cy="41" r="10" fill="#e9c36d"/></svg>`,
  },
  {
    id: 'home-lamp', name: 'Lamp', price: 3000, level: 2,
    art: (k) => `<svg viewBox="0 0 160 520"><defs>${shade(`cap${k}`, [[0, '#ffe9ae'], [0.6, '#ffd98a'], [1, '#e59a55']])}${shade(`rod${k}`, GOLD, 'x2="1" y2="0"')}<radialGradient id="glow${k}"><stop stop-color="#fff2bd" stop-opacity=".85"/><stop offset="1" stop-color="#ffe59a" stop-opacity="0"/></radialGradient></defs>`
      + `<ellipse cx="80" cy="100" rx="80" ry="100" fill="url(#glow${k})"/><rect x="75" y="130" width="10" height="366" fill="url(#rod${k})"/><circle cx="80" cy="300" r="11" fill="#d9a951"/><path d="M36 512q0-20 44-20t44 20z" fill="url(#rod${k})"/>`
      + `<path d="M50 36h60l34 104H16z" fill="url(#cap${k})"/><path d="M16 140h128" stroke="#8f2c48" stroke-width="7"/><path d="M50 36h60" stroke="#8f2c48" stroke-width="5"/></svg>`,
  },
  {
    id: 'home-sofa', name: 'Sofa', price: 4000, level: 2,
    art: (k) => `<svg viewBox="0 0 480 270"><defs>${shade(`back${k}`, [[0, '#a03a58'], [0.7, '#6d1a37'], [1, '#4a0f24']])}${shade(`seat${k}`, [[0, '#b04866'], [1, '#5d1430']])}</defs>`
      + `<path d="M66 236l-8 30M414 236l8 30" stroke="#d9a951" stroke-width="13" stroke-linecap="round"/>`
      + `<path d="M52 190V92Q54 40 110 34 178 28 240 10q62 18 130 24 56 6 58 58v98z" fill="url(#back${k})"/>`
      + '<path d="M60 88Q64 50 112 44 180 38 240 20q60 18 128 24 48 6 52 44" fill="none" stroke="#e9c36d" stroke-width="5"/>'
      + `<g fill="#3d0a1e">${[118, 180, 240, 300, 362].map((x) => `<circle cx="${x}" cy="82" r="5"/>`).join('')}${[150, 210, 270, 330].map((x) => `<circle cx="${x}" cy="118" r="5"/>`).join('')}</g>`
      + `<rect x="62" y="146" width="180" height="58" rx="20" fill="url(#seat${k})"/><rect x="238" y="146" width="180" height="58" rx="20" fill="url(#seat${k})"/><rect x="50" y="196" width="380" height="46" rx="12" fill="#5d1430"/>`
      + `<path d="M12 128a36 36 0 0 1 72 0v114H34q-10 0-10-12zM468 128a36 36 0 0 0-72 0v114h50q10 0 10-12z" fill="url(#seat${k})"/><circle cx="48" cy="128" r="17" fill="none" stroke="#e9c36d" stroke-width="4"/><circle cx="432" cy="128" r="17" fill="none" stroke="#e9c36d" stroke-width="4"/></svg>`,
  },
  {
    id: 'home-paper', name: 'Wallpaper', price: 6000, level: 3,
    art: () => '<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#a5525a"/><g fill="#8d3b4c"><path d="M26 8h14v84H26zM60 8h14v84H60z"/></g><g fill="#efcf86"><path d="M50 22q12 13 0 26-12-13 0-26zM50 56q12 13 0 26-12-13 0-26zM16 40q9 10 0 20zM84 40q-9 10 0 20z"/></g></svg>',
  },
  {
    id: 'home-painting', name: 'Portrait', price: 9000, level: 4,
    art: (k) => `<svg viewBox="0 0 220 270"><defs>${shade(`gilt${k}`, GOLD, 'x2="1" y2="1"')}${shade(`oil${k}`, [[0, '#4d5a4a'], [1, '#231c1c']])}</defs>`
      + `<rect width="220" height="270" rx="12" fill="url(#gilt${k})"/><rect x="12" y="12" width="196" height="246" rx="7" fill="none" stroke="#8d5f20" stroke-width="3"/><rect x="26" y="26" width="168" height="218" fill="url(#oil${k})"/>`
      + '<path d="M44 244q4-46 66-50 62 4 66 50z" fill="#8f2c48"/><path d="M88 176h44v26q-22 12-44 0z" fill="#fbf3d9"/><use href="#i-face" x="46" y="58" width="128" height="128"/>'
      + '<g fill="#f6dc93"><circle cx="13" cy="13" r="8"/><circle cx="207" cy="13" r="8"/><circle cx="13" cy="257" r="8"/><circle cx="207" cy="257" r="8"/></g></svg>',
  },
  {
    id: 'home-marble', name: 'Marble', price: 14000, level: 5,
    art: () => '<svg viewBox="0 0 100 100"><path d="M20 22h60l16 60H4z" fill="#f4ead2"/><g fill="#6b3040"><path d="M20 22h20l-3 20H15zM60 22h20l5 20H63zM37 42h26l3 20H34zM10 62h24l-4 20H4zM66 62h24l6 20H70z"/></g></svg>',
  },
  {
    id: 'home-chandelier', name: 'Chandelier', price: 24000, level: 6,
    art: (k) => `<svg viewBox="0 0 320 300"><defs>${shade(`arm${k}`, GOLD)}<radialGradient id="halo${k}"><stop stop-color="#fff2bd" stop-opacity=".8"/><stop offset="1" stop-color="#ffe59a" stop-opacity="0"/></radialGradient></defs>`
      + `<ellipse cx="160" cy="150" rx="160" ry="110" fill="url(#halo${k})"/><path d="M160 0v120" stroke="#c8963f" stroke-width="6" stroke-dasharray="11 5"/>`
      + `<g fill="none" stroke="url(#arm${k})" stroke-width="8" stroke-linecap="round"><path d="M160 210Q60 262 40 168M160 210Q260 262 280 168M160 214Q104 250 100 176M160 214Q216 250 220 176"/></g>`
      + `<path d="M160 104q24 34 9 62 26 26-9 62-35-36-9-62-15-28 9-62z" fill="url(#arm${k})"/>`
      + [40, 100, 160, 220, 280].map((x, i) => {
        const y = [168, 176, 108, 176, 168][i];
        return i === 2 ? '' : `<path d="M${x - 15} ${y}h30l-6 11h-18z" fill="#d9a951"/><rect x="${x - 6}" y="${y - 34}" width="12" height="34" rx="2" fill="#fdf6e0"/><path d="M${x} ${y - 60}q11 14 0 26-11-12 0-26z" fill="#ffc04d"/>`;
      }).join('')
      + `<g fill="#fff" fill-opacity=".8" stroke="#b9a27a" stroke-opacity=".5">${[[62, 226], [100, 236], [132, 240], [160, 252], [188, 240], [220, 236], [258, 226]].map(([x, y]) => `<path d="M${x} ${y}q9 17 0 26-9-9 0-26z"/>`).join('')}</g></svg>`,
  },
];

/** The room behind the bird. Only what has been bought is there. */
export class Mansion {
  private readonly stage = find<HTMLElement>('#stage');
  private readonly room = find<HTMLElement>('#home');
  private shown = '';

  enter(on: boolean): void {
    this.stage.classList.toggle('is-home', on);
  }

  /** The painting shows whoever lives here. */
  furnish(owned: string[], { coat }: Character): void {
    for (const [name, colour] of [['--down', coat.down], ['--lid', coat.lid], ['--horn', coat.horn], ['--iris', coat.iris]] as const) {
      this.stage.style.setProperty(name, `#${colour.toString(16).padStart(6, '0')}`);
    }
    const here = HOUSE.filter(({ id }) => owned.includes(id));
    const key = here.map(({ id }) => id).join();
    if (key === this.shown) return;
    this.shown = key;
    this.room.classList.toggle('has-paper', owned.includes('home-paper'));
    this.room.classList.toggle('has-marble', owned.includes('home-marble'));
    for (const { id, art } of here) {
      if (id === 'home-paper' || id === 'home-marble' || this.room.querySelector(`.${id}`)) continue;
      const piece = document.createElement('div');
      piece.className = `piece ${id}`;
      piece.innerHTML = art('-room');
      this.room.append(piece);
    }
    // an account may have taken the place of this device's own things
    this.room.querySelectorAll<HTMLElement>('.piece').forEach((piece) => {
      if (!here.some(({ id }) => piece.classList.contains(id))) piece.remove();
    });
  }
}
