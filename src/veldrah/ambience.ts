const LOUD = 0.8;

/** Wind, water, embers and crickets, made on the spot. Silent until somebody asks for it. */
export class Ambience {
  on = false;
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  private crickets: GainNode | null = null;
  private storm: GainNode | null = null;
  private night = 0;

  /** Must be called from a click or a tap, browsers allow no other start. */
  toggle(): boolean {
    this.on = !this.on;
    if (this.on && !this.context) this.build();
    const { context, out } = this;
    if (!context || !out) {
      this.on = false;
      return false;
    }
    const now = context.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setTargetAtTime(this.on ? LOUD : 0, now, this.on ? 0.7 : 0.25);
    if (this.on) void context.resume();
    else setTimeout(() => { if (!this.on) void context.suspend(); }, 1600);
    return this.on;
  }

  /** While nobody is looking there is nothing to hear. */
  rest(away: boolean): void {
    if (!this.on || !this.context) return;
    if (away) void this.context.suspend();
    else void this.context.resume();
  }

  /** hour as in the sky: 0 night, 1 sunset, 2 day. */
  tune(hour: number): void {
    const night = Math.max(0, 1 - hour * 0.8);
    if (!this.context || Math.abs(night - this.night) < 0.02) return;
    this.night = night;
    this.crickets?.gain.setTargetAtTime(night * 0.05, this.context.currentTime, 0.5);
  }

  gust(): void {
    if (!this.context || !this.storm) return;
    const now = this.context.currentTime;
    this.storm.gain.cancelScheduledValues(now);
    this.storm.gain.setTargetAtTime(0.75, now, 0.35);
    this.storm.gain.setTargetAtTime(0, now + 1.3, 1.1);
  }

  private build(): void {
    const Context = window.AudioContext;
    if (!Context) return;
    const context = new Context();
    this.context = context;
    this.out = this.connect(0, context.destination);
    this.crickets = this.connect(0, this.out);
    this.storm = this.connect(0, this.out);
    const { out, crickets, storm } = this;

    const air = noise(context, 5);
    // without the deepest part, which only makes the small speaker of a phone rattle
    this.play(air, [this.filter('highpass', 170, 0.4), this.filter('lowpass', 860, 0.5, 0.071, 340), this.breathing(0.52, 0.093, 0.2)], out);
    this.play(air, [this.filter('bandpass', 520, 0.9, 0.31, 180)], storm, 1.31);
    this.play(air, [this.filter('bandpass', 1500, 0.7, 0.19, 380), this.breathing(0.05, 0.23, 0.03)], out, 0.83);
    this.play(embers(context, 9), [this.filter('highpass', 1100, 0.4)], this.connect(0.5, out));
    this.play(chirps(context, 7), [], crickets);
    for (const [pitch, loud, slow] of [[110, 0.05, 0.05], [164.8, 0.034, 0.037], [220.6, 0.018, 0.061]]) {
      const tone = context.createOscillator();
      tone.frequency.value = pitch;
      tone.connect(this.breathing(loud, slow, loud * 0.6)).connect(out);
      tone.start();
    }
    this.night = -1;
  }

  private connect(gain: number, to: AudioNode): GainNode {
    const node = this.context!.createGain();
    node.gain.value = gain;
    node.connect(to);
    return node;
  }

  private filter(type: BiquadFilterType, pitch: number, sharp: number, slow = 0, wide = 0): BiquadFilterNode {
    const node = this.context!.createBiquadFilter();
    node.type = type;
    node.frequency.value = pitch;
    node.Q.value = sharp;
    if (slow) this.swing(node.frequency, slow, wide);
    return node;
  }

  /** A gain that comes and goes. */
  private breathing(gain: number, slow: number, wide: number): GainNode {
    const node = this.context!.createGain();
    node.gain.value = gain;
    this.swing(node.gain, slow, wide);
    return node;
  }

  private swing(what: AudioParam, slow: number, wide: number): void {
    const context = this.context!;
    const wave = context.createOscillator();
    const depth = context.createGain();
    wave.frequency.value = slow;
    depth.gain.value = wide;
    wave.connect(depth).connect(what);
    wave.start();
  }

  private play(buffer: AudioBuffer, through: AudioNode[], to: AudioNode, rate = 1): void {
    const source = this.context!.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    let end: AudioNode = source;
    for (const node of through) end = end.connect(node);
    end.connect(to);
    source.start();
  }
}

/** Soft noise in two channels, its end faded into its beginning so that the loop has no seam. */
function noise(context: AudioContext, seconds: number): AudioBuffer {
  const { sampleRate } = context;
  const many = Math.floor(sampleRate * seconds);
  const seam = Math.floor(sampleRate * 0.5);
  const buffer = context.createBuffer(2, many, sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const long = new Float32Array(many + seam);
    let low = 0;
    let mid = 0;
    for (let i = 0; i < long.length; i++) {
      const white = Math.random() * 2 - 1;
      low += (white - low) * 0.02;
      mid += (white - mid) * 0.16;
      long[i] = low * 2.6 + mid * 0.7 + white * 0.08;
    }
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < many; i++) {
      const k = Math.min(1, i / seam);
      data[i] = long[i] * Math.sqrt(k) + (i < seam ? long[many + i] * Math.sqrt(1 - k) : 0);
    }
  }
  return buffer;
}

/** Wood that cracks now and then. */
function embers(context: AudioContext, seconds: number): AudioBuffer {
  const { sampleRate } = context;
  const buffer = context.createBuffer(2, sampleRate * seconds, sampleRate);
  for (let n = 0; n < seconds * 6; n++) {
    const long = Math.floor(sampleRate * (0.002 + Math.random() * 0.007));
    const at = Math.floor(Math.random() * (buffer.length - long));
    const loud = Math.random() ** 3 * 0.8 + 0.05;
    const side = Math.random();
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      const share = loud * (channel ? side : 1 - side);
      for (let i = 0; i < long; i++) data[at + i] += (Math.random() * 2 - 1) * share * (1 - i / long) ** 2;
    }
  }
  return buffer;
}

/** Two crickets, one on each side, that do not keep time with each other. */
function chirps(context: AudioContext, seconds: number): AudioBuffer {
  const { sampleRate } = context;
  const buffer = context.createBuffer(2, sampleRate * seconds, sampleRate);
  [[4150, 0.7, 0], [4620, 0.875, 0.31]].forEach(([pitch, every, first], channel) => {
    const data = buffer.getChannelData(channel);
    for (let from = first; from < seconds - 0.2; from += every) {
      for (let pulse = 0; pulse < 3; pulse++) {
        const at = Math.floor((from + pulse * 0.042) * sampleRate);
        const long = Math.floor(sampleRate * 0.026);
        for (let i = 0; i < long; i++) data[at + i] += Math.sin((i / sampleRate) * pitch * Math.PI * 2) * Math.sin((i / long) * Math.PI) ** 2;
      }
    }
  });
  return buffer;
}
