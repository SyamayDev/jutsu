/**
 * Every sound is synthesised with the Web Audio API — no audio files.
 * Graph: voices → category bus (loops / sfx / ui) → master → compressor →
 * speakers, plus a MediaStreamDestination tap for video recording.
 */
export type LoopName =
  'rasengan' | 'chidori' | 'eiso' | 'odama' | 'fire' | 'chakra' | 'kamui' | 'amaterasu' | 'susanoo' | 'gates';
export type ShotName =
  | 'poof'
  | 'bigPoof'
  | 'stinger'
  | 'whoosh'
  | 'boom'
  | 'wind'
  | 'zap'
  | 'thud'
  | 'chakraRise'
  | 'success'
  | 'click'
  | 'shutter'
  | 'chime'
  | 'sharingan'
  | 'shinra'
  | 'thunder'
  | 'gates'
  | 'susanoo'
  | 'amaterasu';

type Ctx = AudioContext;

interface Voice {
  out: GainNode;
  sources: AudioScheduledSourceNode[];
  level: number;
  lastActive: number;
}

const LOOP_GAIN: Record<LoopName, number> = {
  rasengan: 0.32,
  chidori: 0.38,
  eiso: 0.3,
  odama: 0.5,
  fire: 0.6,
  chakra: 0.28,
  kamui: 0.42,
  amaterasu: 0.5,
  susanoo: 0.34,
  gates: 0.4,
};

export class AudioEngine {
  private ctx: Ctx | null = null;
  private master!: GainNode;
  private comp!: DynamicsCompressorNode;
  private loopBus!: GainNode;
  private sfxBus!: GainNode;
  private uiBus!: GainNode;
  private rec: MediaStreamAudioDestinationNode | null = null;
  private buf: Record<'white' | 'pink' | 'brown' | 'crackle' | 'chirps' | 'fire', AudioBuffer> | null = null;
  private readonly loops = new Map<LoopName, Voice>();
  private volume = 0.8;
  private muted = false;
  private hidden = false;

  get ready(): boolean {
    return this.ctx !== null;
  }

  /** Must run inside a user gesture (the begin click): creates or resumes the context. */
  unlock(): void {
    try {
      if (!this.ctx) this.build();
      if (this.ctx && this.ctx.state === 'suspended' && !this.hidden)
        void this.ctx.resume().catch(() => undefined);
    } catch {
      // No Web Audio: the app stays silent.
      this.ctx = null;
    }
  }

  private build(): void {
    const AC =
      globalThis.AudioContext ??
      (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.knee.value = 12;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.004;
    this.comp.release.value = 0.2;
    this.loopBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.uiBus = ctx.createGain();
    this.uiBus.gain.value = 0.5;
    this.loopBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.uiBus.connect(this.master);
    this.master.connect(this.comp);
    this.comp.connect(ctx.destination);
    try {
      this.rec = ctx.createMediaStreamDestination();
      this.comp.connect(this.rec);
    } catch {
      this.rec = null;
    }
    this.applyGain();
    this.buf = makeBuffers(ctx);
  }

  /** Audio track for video recordings (null without Web Audio). */
  get recordStream(): MediaStream | null {
    return this.rec?.stream ?? null;
  }

  /** Target master level (0 when muted). */
  get level(): number {
    return this.muted ? 0 : this.volume;
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.applyGain();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.applyGain();
  }

  private applyGain(): void {
    if (!this.ctx) return;
    const g = this.muted ? 0 : this.volume;
    this.master.gain.setTargetAtTime(g, this.ctx.currentTime, 0.03);
  }

  /** Tab hidden / visible. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend().catch(() => undefined);
    else void this.ctx.resume().catch(() => undefined);
  }

  // ───────── loops ─────────

  /** Sets a continuous sound's level (0 = silent). Voices are created lazily and freed after 3 s of silence. */
  loop(name: LoopName, intensity: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.buf) return;
    let v = this.loops.get(name);
    const level = Math.max(0, Math.min(1.5, intensity));
    if (!v) {
      if (level <= 0.001) return;
      v = this.makeLoop(ctx, name);
      this.loops.set(name, v);
    }
    if (level > 0.001) v.lastActive = ctx.currentTime;
    if (Math.abs(level - v.level) > 0.01) {
      v.level = level;
      v.out.gain.setTargetAtTime(level * LOOP_GAIN[name], ctx.currentTime, 0.06);
    }
    if (level <= 0.001 && ctx.currentTime - v.lastActive > 3) {
      this.stopVoice(v);
      this.loops.delete(name);
    }
  }

  /** Silences every loop immediately (e.g. on destroy). */
  stopAll(): void {
    for (const v of this.loops.values()) this.stopVoice(v);
    this.loops.clear();
  }

  private stopVoice(v: Voice): void {
    for (const s of v.sources) {
      try {
        s.stop();
      } catch {
        // already stopped
      }
      s.disconnect();
    }
    v.out.disconnect();
  }

  private noise(ctx: Ctx, buffer: AudioBuffer, rate = 1): AudioBufferSourceNode {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.playbackRate.value = rate;
    s.start(ctx.currentTime, Math.random() * buffer.duration);
    return s;
  }

  private makeLoop(ctx: Ctx, name: LoopName): Voice {
    const b = this.buf!;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.loopBus);
    const sources: AudioScheduledSourceNode[] = [];
    const filter = (type: BiquadFilterType, f: number, q = 1) => {
      const n = ctx.createBiquadFilter();
      n.type = type;
      n.frequency.value = f;
      n.Q.value = q;
      return n;
    };
    const gain = (v: number) => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    };
    const osc = (type: OscillatorType, f: number) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.start();
      sources.push(o);
      return o;
    };
    const lfo = (f: number, depth: number, target: AudioParam) => {
      const o = osc('sine', f);
      const g = gain(depth);
      o.connect(g).connect(target);
    };
    switch (name) {
      case 'rasengan': {
        // High whirring: bandpassed noise swept by an LFO + a thin whine.
        const n = this.noise(ctx, b.white);
        sources.push(n);
        const bp = filter('bandpass', 2400, 3.5);
        lfo(7, 900, bp.frequency);
        n.connect(bp).connect(gain(1.2)).connect(out);
        const w = osc('sine', 880);
        lfo(5.5, 18, w.frequency);
        w.connect(gain(0.12)).connect(out);
        osc('triangle', 1760).connect(gain(0.04)).connect(out);
        break;
      }
      case 'chidori': {
        // Crackle bursts 2–6 kHz + fast FM chirps 2–4 kHz: "a thousand birds".
        const c = this.noise(ctx, b.crackle);
        sources.push(c);
        c.connect(filter('bandpass', 3600, 0.6))
          .connect(gain(1.6))
          .connect(out);
        const ch = this.noise(ctx, b.chirps);
        sources.push(ch);
        ch.connect(filter('highpass', 1800, 0.7))
          .connect(gain(0.7))
          .connect(out);
        break;
      }
      case 'eiso': {
        const hum = osc('sawtooth', 110);
        lfo(9, 6, hum.frequency);
        hum
          .connect(filter('lowpass', 900, 1))
          .connect(gain(0.35))
          .connect(out);
        const c = this.noise(ctx, b.crackle, 1.3);
        sources.push(c);
        c.connect(filter('bandpass', 2600, 0.8))
          .connect(gain(0.9))
          .connect(out);
        break;
      }
      case 'odama': {
        const n = this.noise(ctx, b.brown);
        sources.push(n);
        n.connect(filter('lowpass', 520, 0.8))
          .connect(gain(1.4))
          .connect(out);
        osc('sine', 70).connect(gain(0.35)).connect(out);
        const w = this.noise(ctx, b.white);
        sources.push(w);
        const bp = filter('bandpass', 900, 2.5);
        lfo(4, 380, bp.frequency);
        w.connect(bp).connect(gain(0.6)).connect(out);
        break;
      }
      case 'fire': {
        // Roar: brown noise through a 400 Hz lowpass + crackle.
        const n = this.noise(ctx, b.brown);
        sources.push(n);
        n.connect(filter('lowpass', 400, 0.7))
          .connect(gain(1.8))
          .connect(out);
        const c = this.noise(ctx, b.fire);
        sources.push(c);
        c.connect(filter('bandpass', 1500, 0.7))
          .connect(gain(0.8))
          .connect(out);
        break;
      }
      case 'kamui': {
        // A low, wobbling suction: brown noise through a swept bandpass + a slow detuned hum.
        const n = this.noise(ctx, b.brown);
        sources.push(n);
        const bp = filter('bandpass', 420, 2.2);
        lfo(1.6, 220, bp.frequency);
        n.connect(bp).connect(gain(1.6)).connect(out);
        const hum = osc('sine', 62);
        lfo(0.7, 9, hum.frequency);
        hum.connect(gain(0.35)).connect(out);
        const w = this.noise(ctx, b.white);
        sources.push(w);
        const hp = filter('bandpass', 2600, 4);
        lfo(3.2, 1400, hp.frequency);
        w.connect(hp).connect(gain(0.18)).connect(out);
        break;
      }
      case 'amaterasu': {
        // Black fire: a low, smothered roar, sparse crackle and an ominous beating hum.
        const n = this.noise(ctx, b.brown);
        sources.push(n);
        n.connect(filter('lowpass', 260, 0.7))
          .connect(gain(1.6))
          .connect(out);
        const c = this.noise(ctx, b.fire, 0.8);
        sources.push(c);
        c.connect(filter('bandpass', 700, 0.8))
          .connect(gain(0.6))
          .connect(out);
        osc('sine', 46).connect(gain(0.22)).connect(out);
        osc('sine', 49).connect(gain(0.22)).connect(out);
        break;
      }
      case 'susanoo': {
        // A deep drone with a faint choir-like chord swelling on top.
        const lp = filter('lowpass', 260, 1);
        osc('sawtooth', 41.2).connect(lp);
        osc('sawtooth', 61.7).connect(lp);
        lp.connect(gain(0.3)).connect(out);
        const pad = gain(0.05);
        for (const f of [330, 392, 494]) osc('sine', f).connect(pad);
        lfo(0.25, 0.04, pad.gain);
        pad.connect(out);
        const p = this.noise(ctx, b.pink);
        sources.push(p);
        const bp = filter('bandpass', 500, 1.2);
        lfo(0.3, 180, bp.frequency);
        p.connect(bp).connect(gain(0.4)).connect(out);
        break;
      }
      case 'gates': {
        // Roaring steam: swept pink noise, a low rumble and a growl.
        const p = this.noise(ctx, b.pink);
        sources.push(p);
        const bp = filter('bandpass', 1100, 1.2);
        lfo(0.5, 400, bp.frequency);
        p.connect(bp).connect(gain(1.0)).connect(out);
        const n = this.noise(ctx, b.brown);
        sources.push(n);
        n.connect(filter('lowpass', 300, 0.8))
          .connect(gain(1.0))
          .connect(out);
        osc('sawtooth', 55)
          .connect(filter('lowpass', 200, 1))
          .connect(gain(0.15))
          .connect(out);
        break;
      }
      case 'chakra': {
        const a = osc('sawtooth', 55);
        const c = osc('sawtooth', 82.5);
        const lp = filter('lowpass', 320, 1.2);
        a.connect(lp);
        c.connect(lp);
        lp.connect(gain(0.3)).connect(out);
        const p = this.noise(ctx, b.pink);
        sources.push(p);
        const bp = filter('bandpass', 700, 1.4);
        lfo(0.8, 260, bp.frequency);
        p.connect(bp).connect(gain(0.9)).connect(out);
        break;
      }
    }
    return { out, sources, level: 0, lastActive: ctx.currentTime };
  }

  // ───────── one-shots ─────────

  play(name: ShotName, gainMul = 1): void {
    const ctx = this.ctx;
    const b = this.buf;
    if (!ctx || !b || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const bus = name === 'click' || name === 'shutter' || name === 'success' ? this.uiBus : this.sfxBus;
    const env = (peak: number, attack: number, decay: number) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * gainMul), t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
      g.connect(bus);
      return g;
    };
    const src = (buffer: AudioBuffer, dur: number, rate = 1) => {
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.playbackRate.value = rate;
      s.start(t, Math.random() * Math.max(0, buffer.duration - dur - 0.05), dur + 0.05);
      s.onended = () => s.disconnect();
      return s;
    };
    const osc = (type: OscillatorType, f0: number, f1: number, dur: number) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      o.start(t);
      o.stop(t + dur + 0.05);
      o.onended = () => o.disconnect();
      return o;
    };
    const filter = (type: BiquadFilterType, f0: number, f1: number, dur: number, q = 1) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(f0, t);
      f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      return f;
    };
    switch (name) {
      case 'poof': {
        src(b.white, 0.6)
          .connect(filter('lowpass', 2600, 320, 0.45, 0.8))
          .connect(env(0.6, 0.01, 0.5));
        break;
      }
      case 'bigPoof': {
        src(b.brown, 1.1)
          .connect(filter('lowpass', 1600, 180, 0.9, 0.7))
          .connect(env(1.0, 0.02, 0.95));
        src(b.white, 0.6)
          .connect(filter('lowpass', 3000, 400, 0.5, 0.7))
          .connect(env(0.45, 0.01, 0.5));
        break;
      }
      case 'stinger': {
        // Synthetic taiko: sine with a falling pitch + a stick click.
        osc('sine', 185, 52, 0.28).connect(env(0.95, 0.005, 0.65));
        src(b.white, 0.05)
          .connect(filter('bandpass', 1300, 900, 0.05, 1.5))
          .connect(env(0.35, 0.002, 0.05));
        break;
      }
      case 'whoosh': {
        src(b.white, 0.75)
          .connect(filter('bandpass', 380, 3800, 0.6, 2.2))
          .connect(env(0.8, 0.45, 0.25));
        break;
      }
      case 'boom': {
        osc('sine', 95, 28, 1.3).connect(env(1.0, 0.01, 1.4));
        src(b.brown, 1.6)
          .connect(filter('lowpass', 900, 120, 1.4, 0.7))
          .connect(env(1.0, 0.01, 1.5));
        break;
      }
      case 'wind': {
        const f = filter('bandpass', 380, 900, 1.8, 3);
        src(b.pink, 2.1)
          .connect(f)
          .connect(env(0.7, 0.25, 1.7));
        break;
      }
      case 'zap': {
        osc('sawtooth', 2200, 180, 0.16)
          .connect(filter('lowpass', 6000, 800, 0.16))
          .connect(env(0.45, 0.003, 0.18));
        src(b.white, 0.1)
          .connect(filter('highpass', 3000, 6000, 0.1))
          .connect(env(0.3, 0.002, 0.08));
        break;
      }
      case 'thud': {
        osc('sine', 110, 45, 0.22).connect(env(0.9, 0.004, 0.35));
        src(b.white, 0.06)
          .connect(filter('bandpass', 750, 600, 0.05, 2))
          .connect(env(0.5, 0.002, 0.06));
        break;
      }
      case 'chakraRise': {
        const lp = filter('lowpass', 280, 2600, 0.9, 1.6);
        osc('sawtooth', 58, 230, 0.9).connect(lp);
        osc('square', 87, 345, 0.9).connect(lp);
        lp.connect(env(0.5, 0.85, 0.15));
        // Impact at the end.
        const late = ctx.createGain();
        late.gain.setValueAtTime(0.0001, t);
        late.gain.setValueAtTime(0.0001, t + 0.88);
        late.gain.exponentialRampToValueAtTime(0.9 * gainMul, t + 0.9);
        late.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
        late.connect(bus);
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(90, t + 0.88);
        o.frequency.exponentialRampToValueAtTime(30, t + 1.8);
        o.start(t + 0.88);
        o.stop(t + 2);
        o.onended = () => o.disconnect();
        o.connect(late);
        break;
      }
      case 'success': {
        const g1 = env(0.5, 0.01, 0.35);
        osc('sine', 880, 880, 0.3).connect(g1);
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.0001, t + 0.1);
        g2.gain.exponentialRampToValueAtTime(0.5 * gainMul, t + 0.11);
        g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        g2.connect(bus);
        const o = ctx.createOscillator();
        o.frequency.value = 1320;
        o.start(t + 0.1);
        o.stop(t + 0.65);
        o.onended = () => o.disconnect();
        o.connect(g2);
        break;
      }
      case 'click': {
        osc('sine', 1300, 900, 0.04).connect(env(0.25, 0.002, 0.04));
        break;
      }
      case 'shutter': {
        src(b.white, 0.05)
          .connect(filter('highpass', 3500, 5000, 0.05))
          .connect(env(0.5, 0.002, 0.04));
        break;
      }
      case 'sharingan': {
        // A metallic "shing" (two detuned partials) over a low pulse.
        osc('sine', 2400, 1900, 0.9).connect(env(0.22, 0.004, 0.9));
        osc('triangle', 3410, 2900, 0.7).connect(env(0.12, 0.004, 0.7));
        osc('sine', 120, 60, 0.4).connect(env(0.6, 0.01, 0.45));
        break;
      }
      case 'shinra': {
        // A deep pressure wave: sub sweep, long low rumble and a whoosh on top.
        osc('sine', 70, 24, 1.6).connect(env(1.0, 0.02, 1.7));
        src(b.brown, 2.0)
          .connect(filter('lowpass', 700, 90, 1.8, 0.7))
          .connect(env(1.0, 0.03, 1.9));
        src(b.white, 0.9)
          .connect(filter('bandpass', 2400, 300, 0.8, 1.6))
          .connect(env(0.5, 0.02, 0.8));
        break;
      }
      case 'thunder': {
        // Kirin: a sharp crack, then a long rolling rumble.
        src(b.white, 0.35)
          .connect(filter('highpass', 1500, 400, 0.25, 0.8))
          .connect(env(1.0, 0.002, 0.3));
        src(b.brown, 2.6)
          .connect(filter('lowpass', 500, 80, 2.4, 0.7))
          .connect(env(1.0, 0.05, 2.6));
        osc('sine', 60, 28, 1.8).connect(env(0.8, 0.01, 1.9));
        break;
      }
      case 'gates': {
        // A gate bursting open: a deep boom and a rising rush of air.
        osc('sine', 80, 30, 1.2).connect(env(1.0, 0.01, 1.3));
        src(b.pink, 0.9)
          .connect(filter('bandpass', 300, 2500, 0.8, 1.4))
          .connect(env(0.6, 0.6, 0.3));
        break;
      }
      case 'susanoo': {
        // A colossus taking shape: a sub boom, a metallic resonance and a whoosh.
        osc('sine', 55, 25, 1.6).connect(env(1.0, 0.02, 1.7));
        osc('triangle', 220, 208, 1.4).connect(env(0.15, 0.05, 1.4));
        src(b.white, 0.8)
          .connect(filter('bandpass', 600, 2400, 0.7, 1.8))
          .connect(env(0.45, 0.3, 0.45));
        break;
      }
      case 'amaterasu': {
        // Ignition: a smothered whump.
        src(b.brown, 0.8)
          .connect(filter('lowpass', 800, 150, 0.7, 0.8))
          .connect(env(0.9, 0.02, 0.8));
        osc('sine', 90, 40, 0.5).connect(env(0.6, 0.01, 0.55));
        break;
      }
      case 'chime': {
        osc('triangle', 1320, 1320, 0.5).connect(env(0.22, 0.01, 0.5));
        osc('sine', 1980, 1980, 0.6).connect(env(0.14, 0.02, 0.6));
        break;
      }
    }
  }

  /** Haptic feedback on big moments (if supported). */
  vibrate(pattern: number | number[]): void {
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // unsupported
    }
  }

  destroy(): void {
    this.stopAll();
    if (this.ctx) void this.ctx.close().catch(() => undefined);
    this.ctx = null;
    this.buf = null;
  }
}

/** Noise and texture buffers generated once at start (a few ms). */
function makeBuffers(
  ctx: Ctx,
): Record<'white' | 'pink' | 'brown' | 'crackle' | 'chirps' | 'fire', AudioBuffer> {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 2);
  const mk = (fill: (d: Float32Array) => void) => {
    const b = ctx.createBuffer(1, len, sr);
    fill(b.getChannelData(0));
    return b;
  };
  const white = mk((d) => {
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  });
  const pink = mk((d) => {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
  });
  const brown = mk((d) => {
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
  });
  // 30–60 short noise bursts per second.
  const crackle = mk((d) => {
    let i = 0;
    while (i < d.length) {
      i += Math.floor(sr / (30 + Math.random() * 30));
      const n = Math.floor(sr * (0.002 + Math.random() * 0.005));
      const amp = 0.4 + Math.random() * 0.6;
      for (let k = 0; k < n && i + k < d.length; k++)
        d[i + k] += (Math.random() * 2 - 1) * amp * Math.exp(-k / (n * 0.3));
    }
  });
  // Many short FM chirps between 2 and 4 kHz.
  const chirps = mk((d) => {
    const count = 120;
    for (let c = 0; c < count; c++) {
      const start = Math.floor(Math.random() * (d.length - sr * 0.08));
      const dur = Math.floor(sr * (0.02 + Math.random() * 0.045));
      const f0 = 2000 + Math.random() * 2000;
      const f1 = 2000 + Math.random() * 2000;
      const fm = 40 + Math.random() * 80;
      let ph = 0;
      for (let k = 0; k < dur; k++) {
        const u = k / dur;
        const f = f0 + (f1 - f0) * u + Math.sin((k / sr) * fm * Math.PI * 2) * 250;
        ph += (f / sr) * Math.PI * 2;
        d[start + k] += Math.sin(ph) * Math.sin(u * Math.PI) * 0.35;
      }
    }
  });
  const fire = mk((d) => {
    let i = 0;
    while (i < d.length) {
      i += Math.floor(sr / (8 + Math.random() * 20));
      const n = Math.floor(sr * (0.003 + Math.random() * 0.012));
      const amp = 0.3 + Math.random() * 0.7;
      for (let k = 0; k < n && i + k < d.length; k++)
        d[i + k] += (Math.random() * 2 - 1) * amp * Math.exp(-k / (n * 0.25));
    }
  });
  return { white, pink, brown, crackle, chirps, fire };
}
