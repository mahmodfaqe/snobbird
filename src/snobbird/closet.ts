import { figures, t } from '../i18n/language.ts';
import { CHERRY, PINK, type Coat, type Wool } from './bird/plumes.ts';
import type { Extra } from './bird/wardrobe.ts';
import { isTrinket, TROVE } from './trove.ts';

export interface Character {
  id: string;
  name: string;
  neck: string;
  ego: string;
  /** the level from which it joins the visitor */
  level?: number;
  lady: boolean;
  /** colour of moustache and brows, for a gentleman */
  hair: number;
  coat: Coat;
}

export const FLOCK: Character[] = [
  { id: 'snobsworth', name: 'Sir Snobsworth', neck: '2.4m', ego: 'MAX', lady: false, hair: 0x4a2317, coat: PINK },
  {
    id: 'disdain', name: 'Lady Disdain', neck: '2.7m', ego: 'MAX', lady: true, hair: 0, coat: {
      down: 0xb8b2ad, cool: 0x9897a3, jaw: 0x6b534c, neck: 0x8e8986, bare: 0x8b8381,
      lid: 0xa287b8, lidDeep: 0x644a7c,
      horn: 0xc56675, hornEdge: 0xa14a5c, hornTop: 0xda8d95, crease: 0x551a29,
      iris: 0x83aec8, irisLight: 0xbfdbe9, irisDeep: 0x3d627e,
    },
  },
  {
    id: 'meh', name: 'Baron von Meh', neck: '2.1m', ego: 'MAX', lady: false, hair: 0x33190f, coat: {
      down: 0x80563f, cool: 0x5f4543, jaw: 0x5e2c10, neck: 0x614132, bare: 0x5e4035,
      lid: 0x8a625a, lidDeep: 0x563834,
      horn: 0xdf9f34, hornEdge: 0xbb7a1d, hornTop: 0xf0bf60, crease: 0x673808,
      iris: 0x93ab4c, irisLight: 0xc9d684, irisDeep: 0x4a5e21,
    },
  },
  {
    id: 'pfft', name: 'Duchess Pfft', neck: '2.9m', ego: 'MAX', lady: true, hair: 0, coat: {
      down: 0xe8d6b9, cool: 0xcab6a2, jaw: 0xb57e49, neck: 0xc4aa8d, bare: 0xbda28a,
      lid: 0xdf93a0, lidDeep: 0xa8596c,
      horn: 0xd6473a, hornEdge: 0xae3129, hornTop: 0xe87563, crease: 0x59110f,
      iris: 0xb56a30, irisLight: 0xdb9f5d, irisDeep: 0x693613,
    },
  },
  {
    id: 'nope', name: 'Count Nope', neck: '3.1m', ego: 'MAX', lady: false, hair: 0xb9adb8, level: 5, coat: {
      down: 0x4a4550, cool: 0x37384a, jaw: 0x2a2028, neck: 0x3a353f, bare: 0x4b434d,
      lid: 0x6d5f78, lidDeep: 0x3b3145,
      horn: 0xd9b24a, hornEdge: 0xa97f24, hornTop: 0xf0d27c, crease: 0x4f3508,
      iris: 0xc8433c, irisLight: 0xf08a6c, irisDeep: 0x661418,
    },
  },
  {
    id: 'ugh', name: 'Madame Ugh', neck: '3.4m', ego: 'MAX', lady: true, hair: 0, level: 10, coat: {
      down: 0x9db9c4, cool: 0x7f97b4, jaw: 0x5a6b86, neck: 0x7f9aa8, bare: 0x86969f,
      lid: 0xb39cc0, lidDeep: 0x6f5a86,
      horn: 0xe58f9e, hornEdge: 0xbf6478, hornTop: 0xf5bcc3, crease: 0x62202f,
      iris: 0x8d6bc0, irisLight: 0xc4abe6, irisDeep: 0x452a72,
    },
  },
];

export interface Knit {
  id: string;
  name: string;
  price: number;
  wool: Wool;
}

export const KNITS: Knit[] = [
  { id: 'cherry', name: 'Cherry', price: 0, wool: CHERRY },
  { id: 'mustard', name: 'Mustard', price: 3000, wool: { lit: 0xbd8720, deep: 0x66400f, mist: 0x7d6440 } },
  { id: 'bottle', name: 'Bottle green', price: 3000, wool: { lit: 0x2f6b4d, deep: 0x11311f, mist: 0x44604f } },
  { id: 'ink', name: 'Ink', price: 4000, wool: { lit: 0x36435f, deep: 0x141a2b, mist: 0x4a4f66 } },
  { id: 'cream', name: 'Cream', price: 4000, wool: { lit: 0xd8c6a1, deep: 0x89734f, mist: 0x9b8a78 } },
  { id: 'rose', name: 'Rose', price: 5000, wool: { lit: 0xc77387, deep: 0x6d2c40, mist: 0x916a70 } },
  { id: 'sky', name: 'Sky', price: 7000, wool: { lit: 0x6f9db8, deep: 0x2b4a63, mist: 0x6f8590 } },
];

/** The first three go on the head. Of the necklaces only one is worn at a time. */
export const EXTRAS: { id: Extra; name: string; price: number; neck?: true }[] = [
  { id: 'bow', name: 'Bow', price: 6000 },
  { id: 'shades', name: 'Shades', price: 9000 },
  { id: 'crown', name: 'Crown', price: 30000 },
  { id: 'eye', name: 'Evil eye', price: 5000, neck: true },
  { id: 'pearls', name: 'Pearls', price: 8000, neck: true },
  { id: 'coins', name: 'Coins', price: 12000, neck: true },
  { id: 'chain', name: 'Chain', price: 18000, neck: true },
  { id: 'diamond', name: 'Diamond', price: 25000, neck: true },
];

/** The length of a neck, as in 2.4m. */
export const metres = (neck: string): string => t('{n}m#metres', { n: figures(neck.slice(0, -1)) });

const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

/** Gives a small drawn face the colours of a bird. */
export function tint(face: ElementCSSInlineStyle, { coat, hair }: Character): void {
  for (const part of ['down', 'lid', 'horn', 'iris'] as const) face.style.setProperty(`--${part}`, css(coat[part]));
  face.style.setProperty('--hair', css(hair));
}

/** The small face of a bird, with a moustache or a flower. */
export const face = ({ lady }: Character): string =>
  `<svg aria-hidden="true"><use href="#i-face"/><use href="#${lady ? 'i-she' : 'i-he'}"/></svg>`;

/** Boy or girl. */
export const kind = ({ lady }: Character): string => t(lady ? 'Girl' : 'Boy');

export const isNecklace = (id: string): boolean => EXTRAS.some((x) => x.id === id && x.neck);

/** The place where an extra is worn. */
const spot = (id: string): string => {
  if (isTrinket(id)) return TROVE[id].slot;
  return isNecklace(id) ? 'neck' : id === 'bow' ? 'hair' : id;
};
export const isOnNeck = (id: string): boolean => spot(id) === 'neck';

/** Puts an extra on, instead of whatever had its place, or takes it off again. */
export const change = (worn: Extra[], id: Extra): Extra[] =>
  (worn.includes(id) ? worn.filter((x) => x !== id) : [...worn.filter((x) => spot(x) !== spot(id)), id]);

/** What an extra is called, in English. */
export const called = (id: Extra): string => (isTrinket(id) ? TROVE[id].name : EXTRAS.find((x) => x.id === id)?.name ?? '');
