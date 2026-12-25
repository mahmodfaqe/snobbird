/** Colours that change with the bird and with what it wears. */

export interface Coat {
  down: number;
  cool: number;
  jaw: number;
  neck: number;
  bare: number;
  lid: number;
  lidDeep: number;
  horn: number;
  hornEdge: number;
  hornTop: number;
  crease: number;
  iris: number;
  irisLight: number;
  irisDeep: number;
}

export interface Wool {
  lit: number;
  deep: number;
  mist: number;
}

export type Linear = [number, number, number];

export const linear = (hex: number): Linear =>
  [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Linear;

export const PINK: Coat = {
  down: 0xc48d7f, cool: 0xa2747a, jaw: 0x93430f, neck: 0x9a6a58, bare: 0x96655c,
  lid: 0xb08480, lidDeep: 0x84555a,
  horn: 0xdd6b42, hornEdge: 0xc4512c, hornTop: 0xe98458, crease: 0x7c240d,
  iris: 0xd39a63, irisLight: 0xe6ba84, irisDeep: 0x8a5530,
};

export const CHERRY: Wool = { lit: 0x942625, deep: 0x4c1418, mist: 0x6c4150 };
