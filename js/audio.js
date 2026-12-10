// Synthesised sound. No audio files: every theme has a voice built from
// oscillators and filtered noise, so a slide in Paper sounds like wood and
// in Arcade like a chip blip.

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.voice = 'glass';
    this.noiseBuffer = null;
  }

  // Must be called from a user gesture the first time (autoplay rules).
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch {
      return;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp);
    comp.connect(this.ctx.destination);
    const len = Math.floor(this.ctx.sampleRate * 0.25);
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  setEnabled(on) {
    this.enabled = on;
  }

  setVoice(voice) {
    this.voice = voice;
  }

  get ready() {
    return this.enabled && this.ctx && this.ctx.state === 'running';
  }

  // ---- building blocks ----

  tone(t, { type = 'sine', freq, to, attack = 0.004, decay = 0.12, gain = 0.2, filter }) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + decay * 0.8);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    let node = osc;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filter;
      osc.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + attack + decay + 0.05);
  }

  noise(t, { freq = 1800, q = 4, decay = 0.05, gain = 0.4, type = 'bandpass' }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + decay + 0.02);
  }

  // A pitched note in the current voice.
  note(t, freq, len = 0.18, level = 1) {
    switch (this.voice) {
      case 'wood':
        this.tone(t, { type: 'triangle', freq, decay: len * 0.7, gain: 0.22 * level });
        this.noise(t, { freq: freq * 3, q: 8, decay: 0.03, gain: 0.18 * level });
        break;
      case 'chip':
        this.tone(t, { type: 'square', freq, decay: len * 0.8, gain: 0.07 * level, attack: 0.002 });
        break;
      case 'boop':
        this.tone(t, { type: 'sine', freq: freq * 1.25, to: freq, decay: len, gain: 0.24 * level });
        break;
      case 'marimba':
        this.tone(t, { type: 'sine', freq, decay: len * 1.1, gain: 0.24 * level });
        this.tone(t, { type: 'sine', freq: freq * 4, decay: 0.035, gain: 0.05 * level });
        break;
      default:
        // glass
        this.tone(t, { type: 'sine', freq, decay: len * 1.3, gain: 0.16 * level });
        this.tone(t, { type: 'sine', freq: freq * 2.76, decay: len * 0.5, gain: 0.04 * level });
    }
  }

  // ---- game sounds ----

  play(name, opt = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.005;
    const fn = this[`sfx_${name}`];
    if (fn) fn.call(this, t, opt);
  }

  sfx_move(t, { count = 1 } = {}) {
    const n = Math.min(count, 4);
    for (let i = 0; i < n; i++) {
      const at = t + i * 0.028;
      const wobble = 1 + (Math.random() - 0.5) * 0.06;
      switch (this.voice) {
        case 'wood':
          this.noise(at, { freq: 1500 * wobble, q: 5, decay: 0.045, gain: 0.5 });
          this.tone(at, { type: 'triangle', freq: 300 * wobble, to: 220, decay: 0.05, gain: 0.16 });
          break;
        case 'chip':
          this.tone(at, { type: 'square', freq: 440 * wobble, to: 700, decay: 0.045, gain: 0.05, attack: 0.002 });
          break;
        case 'boop':
          this.tone(at, { type: 'sine', freq: 620 * wobble, to: 330, decay: 0.08, gain: 0.2 });
          break;
        case 'marimba':
          this.tone(at, { type: 'sine', freq: 520 * wobble, decay: 0.1, gain: 0.17 });
          this.tone(at, { type: 'sine', freq: 2080 * wobble, decay: 0.02, gain: 0.04 });
          break;
        default:
          this.tone(at, { type: 'sine', freq: 1180 * wobble, decay: 0.07, gain: 0.09 });
          this.noise(at, { freq: 5200, q: 2, decay: 0.02, gain: 0.06 });
      }
    }
  }

  sfx_block(t) {
    if (this.voice === 'chip') {
      this.tone(t, { type: 'square', freq: 120, to: 80, decay: 0.09, gain: 0.06 });
      return;
    }
    this.tone(t, { type: 'sine', freq: 150, to: 90, decay: 0.12, gain: 0.26 });
    this.noise(t, { freq: 400, q: 1, decay: 0.05, gain: 0.12, type: 'lowpass' });
  }

  // A tile reached its home. Pitch climbs as the picture comes together.
  sfx_home(t, { progress = 0 } = {}) {
    const step = SCALE[Math.min(SCALE.length - 1, Math.floor(progress * (SCALE.length - 1)))];
    this.note(t, 523.25 * 2 ** (step / 12), 0.2, 0.8);
  }

  sfx_hint(t) {
    this.note(t, 880, 0.14, 0.8);
    this.note(t + 0.09, 1318.5, 0.2, 0.8);
  }

  sfx_tap(t) {
    if (this.voice === 'chip') this.tone(t, { type: 'square', freq: 900, decay: 0.02, gain: 0.025 });
    else this.noise(t, { freq: 3200, q: 3, decay: 0.018, gain: 0.12 });
  }

  sfx_shuffle(t) {
    for (let i = 0; i < 9; i++) {
      const at = t + i * 0.034 + Math.random() * 0.01;
      if (this.voice === 'chip') this.tone(at, { type: 'square', freq: 300 + Math.random() * 500, decay: 0.03, gain: 0.035 });
      else this.noise(at, { freq: 1200 + Math.random() * 1800, q: 5, decay: 0.035, gain: 0.25 });
    }
  }

  sfx_win(t) {
    const base = 523.25;
    [0, 4, 7, 12, 16].forEach((st, i) => this.note(t + i * 0.085, base * 2 ** (st / 12), 0.3, 0.9));
    const end = t + 5 * 0.085 + 0.05;
    [0, 7, 12, 19].forEach((st) => this.note(end, base * 2 ** (st / 12), 0.9, 0.5));
  }
}
