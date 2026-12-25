/** long enough for the last notes, in milliseconds */
const QUIET_AFTER = 2500;

/** Small sounds made on the spot. Nothing plays before the visitor starts the game or orders a dish. */
export class Sounds {
  on: boolean;
  private resting = 0;
  private context: AudioContext | null = null;
  private out: GainNode | null = null;

  constructor(on: boolean) {
    this.on = on;
  }

  /** Browsers only allow sound that starts from a click or a tap. */
  wake(): void {
    clearTimeout(this.resting);
    if (!this.on) return;
    if (!this.context) {
      const Context = window.AudioContext;
      if (!Context) return;
      this.context = new Context();
      this.out = this.context.createGain();
      this.out.gain.value = 0.5;
      this.out.connect(this.context.destination);
    }
    void this.context.resume();
  }

  /** Picks up again where a browser has stopped the sound by itself. */
  resume(): void {
    if (this.on && this.context && this.context.state !== 'running') void this.context.resume();
  }

  /** Lets the last notes ring out first. */
  rest(): void {
    clearTimeout(this.resting);
    this.resting = window.setTimeout(() => this.sleep(), QUIET_AFTER);
  }

  sleep(): void {
    void this.context?.suspend();
  }

  /** Something was judged. Higher with every one in a row. */
  pop(row: number): void {
    const base = 330 * 2 ** (Math.min(row, 14) / 12);
    this.tone('triangle', base * 1.5, base * 0.75, 0.16, 0.5);
    this.tone('sine', base * 3, base * 1.5, 0.09, 0.22);
    this.puff(0.09, 1800, 0.25);
  }

  bonk(): void {
    this.tone('sine', 190, 52, 0.28, 0.6);
    // the small speaker of a phone cannot play the low part, so there is a higher one too
    this.tone('triangle', 560, 190, 0.2, 0.42);
    this.puff(0.12, 700, 0.4);
  }

  love(): void {
    this.tone('sine', 660, 660, 0.16, 0.36);
    this.tone('sine', 880, 880, 0.3, 0.36, 0.1);
  }

  crack(): void {
    this.tone('sawtooth', 420, 160, 0.26, 0.2);
    this.tone('triangle', 622, 415, 0.32, 0.3, 0.05);
  }

  /** A dish is put down. */
  plate(): void {
    this.tone('sine', 1760, 1755, 0.5, 0.2);
    this.tone('sine', 2794, 2780, 0.32, 0.12, 0.02);
  }

  crunch(): void {
    [0, 0.07, 0.13, 0.2].forEach((wait, i) => this.puff(0.05, 1500 + i * 420, 0.5 - i * 0.08, wait));
    this.tone('triangle', 240, 130, 0.12, 0.3);
  }

  /** Spaghetti on its way in, rising to the end. */
  slurp(length: number): void {
    this.puff(length, 520, 0.95, 0, 2600);
    this.tone('sine', 1300, 2400, 0.09, 0.14, length - 0.05);
  }

  /** Down the neck, after so many seconds. */
  gulp(wait: number): void {
    this.tone('sine', 360, 110, 0.17, 0.5, wait);
    this.tone('triangle', 540, 210, 0.13, 0.22, wait + 0.03);
  }

  /** The mirror: time slows down. */
  shimmer(): void {
    [1047, 1319, 1568, 2093, 2637].forEach((f, i) => this.tone('sine', f, f * 0.995, 0.75, 0.24, i * 0.085));
    this.tone('triangle', 523, 392, 1.1, 0.2);
  }

  level(): void {
    [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.22, 0.46, i * 0.085));
  }

  over(): void {
    [392, 330, 262, 196].forEach((f, i) => this.tone('triangle', f * 1.5, f * 1.46, 0.34, 0.46, i * 0.17));
  }

  private tone(type: OscillatorType, from: number, to: number, length: number, loud: number, wait = 0): void {
    if (!this.on || !this.context || !this.out) return;
    const at = this.context.currentTime + wait;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(this.out);
    osc.start(at);
    osc.stop(at + length + 0.03);
  }

  /** Breath of noise around a pitch, which can glide to another one. */
  private puff(length: number, pitch: number, loud: number, wait = 0, to = pitch): void {
    if (!this.on || !this.context || !this.out) return;
    const { context } = this;
    const many = Math.ceil(context.sampleRate * length);
    const noise = context.createBuffer(1, many, context.sampleRate);
    const data = noise.getChannelData(0);
    // a long breath bubbles and swells, a short one only fades
    const swell = to !== pitch;
    for (let i = 0; i < many; i++) {
      const t = i / many;
      const shape = swell ? t * (1 - t ** 8) * (0.65 + 0.35 * Math.sin(t * length * 130)) : (1 - t) ** 2;
      data[i] = (Math.random() * 2 - 1) * shape;
    }
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    const at = context.currentTime + wait;
    filter.frequency.setValueAtTime(pitch, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    const gain = context.createGain();
    gain.gain.value = loud;
    source.connect(filter).connect(gain).connect(this.out);
    source.start(at);
  }
}
