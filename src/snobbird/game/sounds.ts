import { BASS, CHORDS, DAHOL, HALPARKE, PACE, TEMPO, TUNE, WALK } from '../dance.ts';
import { GASP, HAS } from '../laugh.ts';

/** long enough for the last notes, in milliseconds */
const QUIET_AFTER = 2500;

/** Small sounds made on the spot. Nothing plays before the visitor starts the game, orders a dish or asks for a laugh, a sneeze or a dance. */
export class Sounds {
  on: boolean;
  /** a gentleman laughs and sneezes in a lower voice */
  deep = false;
  private resting = 0;
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  /** the laugh or the music that is running, which can be cut short */
  private voice: GainNode | null = null;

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

  /** A golden one. */
  jackpot(): void {
    [1319, 1661, 1976, 2637].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.3, i * 0.055));
  }

  /** Something very big is on its way. */
  giant(): void {
    [196, 185, 147].forEach((f, i) => {
      this.tone('sawtooth', f, f * 0.98, 0.34, 0.2, i * 0.24);
      this.tone('triangle', f * 2, f * 1.96, 0.34, 0.34, i * 0.24);
    });
  }

  /** The sign with this number, each a step higher on a scale of five notes. */
  key(n: number): void {
    const pitch = 262 * 2 ** ([0, 2, 4, 7, 9][n % 5] / 12 + Math.floor(n / 5));
    this.tone('triangle', pitch, pitch, 0.34, 0.46);
    this.tone('sine', pitch * 2, pitch * 2, 0.2, 0.14);
  }

  /** One of the last seconds. */
  tick(): void {
    this.tone('triangle', 1480, 1100, 0.07, 0.34);
  }

  /** A rocket goes off, far away. */
  boom(): void {
    this.tone('sine', 120, 45, 0.5, 0.3);
    this.puff(0.5, 420, 0.5);
    this.puff(0.7, 5200, 0.12, 0.12);
  }

  /** The glare is ready. */
  charged(): void {
    this.tone('triangle', 440, 880, 0.24, 0.4);
    this.tone('triangle', 1109, 1109, 0.26, 0.3, 0.2);
  }

  /** The glare itself. */
  glare(): void {
    this.tone('sawtooth', 1200, 130, 0.5, 0.22);
    this.puff(0.55, 3400, 0.9, 0, 500);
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

  /** Paper that gives way, and a ribbon that slips off. */
  unwrap(): void {
    [0, 0.13, 0.2, 0.36, 0.5].forEach((wait, i) => this.puff(0.1 + (i % 2) * 0.06, 2600 + i * 420, 0.42, wait));
    this.puff(0.4, 1500, 0.4, 0.3, 4200);
  }

  /** Feathers among pearls, chains and glass. */
  rummage(): void {
    for (let i = 0; i < 17; i++) {
      const wait = i * 0.05 + Math.random() * 0.04;
      const pitch = 1900 + Math.random() * 3600;
      this.tone('sine', pitch, pitch * 0.985, 0.05 + Math.random() * 0.09, 0.05 + Math.random() * 0.09, wait);
      if (i % 3 === 0) this.puff(0.05, 4200 + Math.random() * 2400, 0.2, wait);
    }
    // the glass itself
    this.tone('triangle', 2480, 2470, 0.4, 0.08, 0.3);
  }

  /** Something comes to light. The rarer, the more notes. */
  reveal(rank: number): void {
    const notes = [[784, 988], [784, 988, 1175, 1568], [659, 831, 988, 1319, 1661, 1976]][rank] ?? [];
    notes.forEach((f, i) => {
      this.tone('triangle', f, f, 0.34 + i * 0.05, 0.36, i * 0.085);
      this.tone('sine', f * 2, f * 2, 0.24, 0.1, i * 0.085 + 0.02);
    });
  }

  /** The clasp shuts. */
  worn(): void {
    this.tone('triangle', 1320, 1980, 0.09, 0.22);
    this.tone('sine', 3136, 3130, 0.34, 0.12, 0.06);
  }

  /** The mirror: time slows down. */
  shimmer(): void {
    [1047, 1319, 1568, 2093, 2637].forEach((f, i) => this.tone('sine', f, f * 0.995, 0.75, 0.24, i * 0.085));
    this.tone('triangle', 523, 392, 1.1, 0.2);
  }

  /** The whole laugh at once, in time with the bill. */
  laugh(): void {
    const voice = this.solo(1.8);
    if (!voice) return;
    // what escapes while it still holds it in
    this.puff(0.1, 900, 0.5, 0.2, 900, voice);
    this.puff(0.14, 1100, 0.7, 0.42, 1100, voice);
    for (const { at, length, pitch, loud } of HAS) {
      this.puff(0.07, 1500, loud * 0.45, at - 0.03, 1500, voice);
      this.call(pitch, length, loud, at, voice);
    }
    this.puff(0.2, 900, 0.55, GASP, 2400, voice);
  }

  /** Air goes in twice and comes out once, after so many seconds. */
  sneeze(out: number): void {
    const voice = this.solo(0.75);
    if (!voice) return;
    this.puff(0.3, 700, 0.6, 0.2, 1500, voice);
    this.puff(0.55, 700, 0.9, 0.85, 2300, voice);
    this.call(560, 0.12, 0.5, 1.2, voice);
    this.puff(0.32, 3200, 1.6, out - 0.04, 3200, voice);
    this.call(430, 0.3, 1, out, voice);
  }

  /** The whole tune at once, for the gramophone. */
  tune(): void {
    const voice = this.solo(0.75);
    if (!voice) return;
    const pitch = (tone: number): number => 220 * 2 ** (tone / 12);
    // every second half beat comes a little late, which makes it swing
    const when = (at: number): number => (at + (at % 1 ? 0.12 : 0)) / TEMPO;
    for (const { at, length, tone } of TUNE) {
      this.tone('triangle', pitch(tone), pitch(tone) * 0.997, (length / TEMPO) * 1.5, 0.42, when(at), voice);
      this.tone('sine', pitch(tone + 12), pitch(tone + 12), length / TEMPO, 0.12, when(at), voice);
    }
    for (const { at, length, tone } of BASS) this.tone('triangle', pitch(tone), pitch(tone), length / TEMPO, 0.6, when(at), voice);
    for (const [at, tones] of CHORDS) {
      for (const tone of tones) this.tone('triangle', pitch(tone), pitch(tone), 0.16, 0.22, when(at), voice);
      this.puff(0.05, 5200, 0.3, when(at), 5200, voice);
    }
  }

  /** Shawm and drum for the halparke. */
  halparke(): void {
    const voice = this.solo(0.8);
    if (!voice) return;
    for (const { at, length, tone } of HALPARKE) {
      const pitch = 220 * 2 ** (tone / 12);
      const wait = at / TEMPO;
      // a short slide from below, as the lips do it
      this.tone('sawtooth', pitch * 0.94, pitch, 0.05, 0.12, wait, voice);
      this.tone('sawtooth', pitch, pitch, (length / TEMPO) * 1.25, 0.2, wait + 0.03, voice);
      this.tone('square', pitch * 2, pitch * 2, (length / TEMPO) * 1.1, 0.06, wait + 0.03, voice);
    }
    const last = HALPARKE[HALPARKE.length - 1].at;
    for (let bar = 0; bar <= last; bar += 2) {
      for (const [beat, hit] of DAHOL) {
        const wait = (bar + beat) / TEMPO;
        if (hit === 'dry') this.puff(0.05, 2600, 0.6, wait, 2600, voice);
        else {
          this.tone('sine', 165, 62, 0.24, 0.8, wait, voice);
          this.tone('triangle', 330, 150, 0.12, 0.35, wait, voice);
        }
      }
    }
  }

  /** Drums, a bass and a clap for the runway, in step with the feet. */
  strut(length: number): void {
    const voice = this.solo(0.8);
    if (!voice) return;
    const steps = Math.floor((length - 0.8) * PACE);
    for (let i = 0; i < steps; i++) {
      const at = i / PACE;
      const pitch = 110 * 2 ** (WALK[i % WALK.length] / 12);
      this.tone('sine', 150, 48, 0.2, 0.7, at, voice);
      this.tone('sawtooth', pitch, pitch, 0.24, 0.2, at, voice);
      this.tone('triangle', pitch * 2, pitch * 2, 0.24, 0.4, at, voice);
      this.tone('triangle', pitch * 2, pitch * 2, 0.12, 0.26, at + 0.75 / PACE, voice);
      if (i % 2) this.puff(0.13, 1900, 0.8, at, 1900, voice);
      this.puff(0.04, 7000, 0.35, at + 0.5 / PACE, 7000, voice);
    }
  }

  /** The hall claps. */
  applause(length: number): void {
    const voice = this.solo(1.5);
    if (!voice) return;
    for (let at = 0; at < length; at += 0.03 + Math.random() * 0.03) {
      const pitch = 900 + Math.random() * 1500;
      this.puff(0.05, pitch, 0.8 * (1 - at / length), at, pitch, voice);
    }
  }

  /** A line of its own for something long, in place of the last one. */
  private solo(loud: number): GainNode | null {
    this.hush();
    if (!this.on || !this.context || !this.out) return null;
    const voice = this.voice = this.context.createGain();
    voice.gain.value = loud;
    voice.connect(this.out);
    return voice;
  }

  /** Cuts it short. */
  hush(): void {
    if (this.voice && this.context) this.voice.gain.setTargetAtTime(0, this.context.currentTime, 0.02);
    this.voice = null;
  }

  /** One "ha": a buzzing voice through the three resonances of an open throat. */
  private call(pitch: number, length: number, loud: number, wait: number, to: AudioNode): void {
    const { context } = this;
    if (!context) return;
    const at = context.currentTime + wait;
    if (this.deep) pitch *= 0.62;
    const osc = context.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(pitch * 0.92, at);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.08, at + 0.04);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.76, at + length);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    for (const [frequency, q, share] of [[880, 4, 1], [1350, 6, 0.7], [2900, 8, 0.3]]) {
      const throat = context.createBiquadFilter();
      throat.type = 'bandpass';
      throat.frequency.value = frequency;
      throat.Q.value = q;
      const part = context.createGain();
      part.gain.value = share;
      osc.connect(throat).connect(part).connect(gain);
    }
    gain.connect(to);
    osc.start(at);
    osc.stop(at + length + 0.03);
  }

  level(): void {
    [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.22, 0.46, i * 0.085));
  }

  over(): void {
    [392, 330, 262, 196].forEach((f, i) => this.tone('triangle', f * 1.5, f * 1.46, 0.34, 0.46, i * 0.17));
  }

  private tone(type: OscillatorType, from: number, to: number, length: number, loud: number, wait = 0, into: AudioNode | null = this.out): void {
    if (!this.on || !this.context || !into) return;
    const at = this.context.currentTime + wait;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(into);
    osc.start(at);
    osc.stop(at + length + 0.03);
  }

  /** Breath of noise around a pitch, which can glide to another one. */
  private puff(length: number, pitch: number, loud: number, wait = 0, to = pitch, into: AudioNode | null = this.out): void {
    if (!this.on || !this.context || !into) return;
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
    source.connect(filter).connect(gain).connect(into);
    source.start(at);
  }
}
