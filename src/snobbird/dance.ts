/** Beats in a second, and what the band plays. The steps and the sound both go by these. */
export const TEMPO = 2.1;
const BARS = 4;
/** seconds the dance takes */
export const DANCE = (BARS * 4) / TEMPO;

export interface Note {
  /** in beats from the start */
  at: number;
  length: number;
  /** half tones above the A of 220 hertz */
  tone: number;
}

const line = (step: number, length: number, tones: (number | null)[]): Note[] =>
  tones.flatMap((tone, i) => (tone === null ? [] : [{ at: i * step, length, tone }]));

/** Steps in a second on the runway, and the bass that walks along, one tone to a step. */
export const PACE = 1.65;
export const WALK = [0, 0, 3, 5, 0, 0, 7, 5, 0, 0, 3, 5, 10, 7, 5, 3];

/** A small swinging tune in A minor, half a beat to a sign. */
export const TUNE = line(0.5, 0.42, [
  12, null, 15, 12, 19, null, 15, null, 17, null, 20, 17, 24, null, null, 20,
  19, null, 16, 19, 23, null, 19, null, 24, 23, 20, 19, 12, null, 12, null,
]);
/** Bass on the first and third beat of a bar. */
export const BASS = line(2, 0.8, [-12, -5, -7, 0, -5, -1, -12, -12]);
/** Chords on the beats between. */
export const CHORDS: [number, number[]][] = [
  [1, [3, 7]], [3, [3, 7]], [5, [5, 8]], [7, [5, 8]], [9, [4, 7]], [11, [4, 7]], [13, [3, 7]],
];

/** A tune for the halparke, the Kurdish round dance: a shawm that turns around a few tones. */
export const HALPARKE = line(0.5, 0.46, [
  12, 13, 16, 13, 12, 12, 10, 12, 13, 16, 17, 16, 13, 13, 12, null,
  19, 19, 17, 16, 17, 16, 13, 12, 16, 13, 12, 10, 12, null, 12, null,
]);
/** The big drum in one bar of two beats: deep on the skin, or dry on the rim. */
export const DAHOL: [number, 'deep' | 'dry'][] = [[0, 'deep'], [0.5, 'dry'], [0.75, 'dry'], [1, 'deep'], [1.5, 'dry']];
