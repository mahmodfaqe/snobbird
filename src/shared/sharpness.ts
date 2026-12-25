const SAMPLE = 41;
const SMOOTH = 22;
const STEP = 0.8;
const TRIES = 2;

/**
 * Finds the sharpest picture a device can keep up with. Where fewer pixels do not make it any
 * faster, something else sets the pace (a battery saver, for one), and the picture stays sharp.
 */
export class Sharpness {
  ratio: number;
  private readonly least: number;
  private times: number[] = [];
  /** the sharpest ratio that was worth it, and the time a frame took with it */
  private best: number;
  private bestTime = Infinity;
  private tries = 0;
  private settled = false;

  constructor(ratio: number, least: number) {
    this.ratio = this.best = ratio;
    this.least = Math.min(least, ratio);
  }

  /** Takes the length of a frame in milliseconds. Returns true when the ratio has changed. */
  feed(ms: number): boolean {
    if (this.settled || ms > 250) return false;
    this.times.push(ms);
    if (this.times.length < SAMPLE) return false;
    const time = this.times.sort((a, b) => a - b)[SAMPLE >> 1];
    this.times = [];
    if (time < this.bestTime * 0.88) {
      this.best = this.ratio;
      this.bestTime = time;
      this.tries = 0;
    } else if (this.ratio < this.best) this.tries++;
    if (time < SMOOTH) return false;
    if (this.tries >= TRIES || this.ratio <= this.least) {
      this.settled = true;
      const changed = this.ratio !== this.best;
      this.ratio = this.best;
      return changed;
    }
    this.ratio = Math.max(this.least, this.ratio * STEP);
    return true;
  }
}
