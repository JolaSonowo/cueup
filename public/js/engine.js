/* Audio engine.
   SynthPlayer generates the demo catalogue live with Web Audio, following each mix's genre, BPM and
   tracklist, so the demo needs no audio files. FilePlayer plays uploaded mixes. Same interface for both. */
import { rng, pick } from './shared.js';

let ctx, master, analyser, verb, noiseBuf, mediaEl;
let volume = 0.8;

export function init() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.82;
    master.connect(comp).connect(analyser).connect(ctx.destination);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    verb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const b = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) b[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    verb.buffer = ir;
    const vg = ctx.createGain(); vg.gain.value = 0.45;
    verb.connect(vg).connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export const getAnalyser = () => analyser;
export function setVolume(v) {
  volume = v;
  if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.02);
}

/* ---------- voices ---------- */

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function osc(type, f, t, stop, dest) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.connect(dest);
  o.start(t); o.stop(stop);
  return o;
}
// Percussive envelope: fast attack, exponential decay.
function perc(dest, t, v, attack, dur) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(v, 0.0002), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
  g.connect(dest);
  return g;
}
// Sustained envelope for pads.
function hold(dest, t, v, attack, dur) {
  const g = ctx.createGain();
  const a = Math.min(attack, dur / 3);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  g.gain.setValueAtTime(v, t + Math.max(a, dur - 0.25));
  g.gain.linearRampToValueAtTime(0, t + dur);
  g.connect(dest);
  return g;
}
function filter(type, f, q, dest) {
  const b = ctx.createBiquadFilter();
  b.type = type; b.frequency.value = f; b.Q.value = q;
  b.connect(dest);
  return b;
}
function noise(dest, t, dur, v, type, f, q = 1) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.connect(filter(type, f, q, perc(dest, t, v, 0.001, dur)));
  src.start(t, Math.random() * 0.8);
  src.stop(t + dur + 0.05);
}

const DRUMS = {
  kick(o, t, v) {
    const k = osc('sine', 160, t, t + 0.45, perc(o.dry, t, v * 0.95, 0.002, 0.38));
    k.frequency.exponentialRampToValueAtTime(46, t + 0.11);
  },
  snare(o, t, v) {
    noise(o.dry, t, 0.17, v * 0.4, 'bandpass', 1900, 0.7);
    noise(o.wet, t, 0.17, v * 0.12, 'bandpass', 1900, 0.7);
    osc('triangle', 190, t, t + 0.12, perc(o.dry, t, v * 0.28, 0.001, 0.09));
  },
  clap(o, t, v) {
    for (const d of [0, 0.011, 0.022]) noise(o.dry, t + d, 0.025, v * 0.3, 'bandpass', 1400, 1.4);
    noise(o.dry, t + 0.03, 0.16, v * 0.28, 'bandpass', 1400, 1.2);
    noise(o.wet, t + 0.03, 0.2, v * 0.14, 'bandpass', 1400, 1.2);
  },
  rim(o, t, v) {
    osc('triangle', 1250, t, t + 0.06, perc(o.dry, t, v * 0.22, 0.001, 0.035));
    noise(o.dry, t, 0.02, v * 0.1, 'highpass', 3000);
  },
  hat(o, t, v) { noise(o.dry, t, 0.04, v * 0.14, 'highpass', 8000); },
  ohat(o, t, v) { noise(o.dry, t, 0.2, v * 0.1, 'highpass', 7500); },
  shaker(o, t, v) { noise(o.dry, t, 0.05, v * 0.09, 'bandpass', 6500, 0.9); },
  conga(o, t, v) {
    const f = v > 0.7 ? 330 : 250;
    const c = osc('sine', f, t, t + 0.3, perc(o.dry, t, v * 0.32, 0.002, 0.22));
    c.frequency.exponentialRampToValueAtTime(f * 0.75, t + 0.06);
  },
  crackle(o, t, v) { if (Math.random() < 0.35) noise(o.dry, t + Math.random() * 0.05, 0.006, v * 0.05, 'highpass', 2500); },
};

function bass(o, type, t, m, dur, v) {
  const f = mtof(m);
  if (type === 'sub') {
    osc('sine', f, t, t + dur + 0.05, perc(o.dry, t, v * 0.55, 0.006, dur));
    osc('triangle', f * 2, t, t + dur + 0.05, perc(o.dry, t, v * 0.05, 0.006, dur));
  } else if (type === 'saw') {
    const lp = filter('lowpass', 1400, 5, perc(o.dry, t, v * 0.26, 0.004, dur));
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + dur);
    osc('sawtooth', f, t, t + dur + 0.05, lp);
    osc('sine', f, t, t + dur + 0.05, perc(o.dry, t, v * 0.3, 0.004, dur));
  } else if (type === 'reese') {
    const lp = filter('lowpass', 520, 2, hold(o.dry, t, v * 0.22, 0.02, dur));
    for (const d of [-14, 14]) osc('sawtooth', f, t, t + dur + 0.05, lp).detune.value = d;
    osc('sine', f, t, t + dur + 0.05, hold(o.dry, t, v * 0.3, 0.02, dur));
  } else if (type === 'log') {
    const s = osc('sine', f * 2.2, t, t + 0.55, perc(o.dry, t, v * 0.6, 0.003, 0.45));
    s.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    const sq = osc('square', f * 2.2, t, t + 0.4, filter('lowpass', 900, 1, perc(o.dry, t, v * 0.08, 0.003, 0.3)));
    sq.frequency.exponentialRampToValueAtTime(f, t + 0.05);
  }
}

function tone(o, timbre, t, notes, dur, v) {
  if (timbre === 'stab') {
    const lp = filter('lowpass', 2200, 1, perc(o.dry, t, v * 0.08, 0.004, 0.2));
    lp.connect(perc(o.wet, t, v * 0.05, 0.004, 0.2));
    notes.forEach(n => osc('sawtooth', mtof(n), t, t + 0.3, lp));
  } else if (timbre === 'pad') {
    const lp = filter('lowpass', 1100, 0.7, hold(o.dry, t, v * 0.03, 0.5, dur));
    lp.connect(hold(o.wet, t, v * 0.03, 0.5, dur));
    notes.forEach(n => { for (const d of [-8, 8]) osc('sawtooth', mtof(n), t, t + dur + 0.05, lp).detune.value = d; });
  } else if (timbre === 'keys') {
    const d = Math.max(dur, 1.2);
    const g = perc(o.dry, t, v * 0.06, 0.008, d);
    g.connect(o.wet);
    notes.forEach(n => {
      osc('sine', mtof(n), t, t + d + 0.1, g);
      osc('sine', mtof(n) * 2, t, t + 0.4, perc(o.dry, t, v * 0.012, 0.004, 0.3));
    });
  } else if (timbre === 'pluck') {
    const lp = filter('lowpass', 2600, 1, perc(o.dry, t, v * 0.08, 0.003, 0.3));
    lp.connect(perc(o.wet, t, v * 0.05, 0.003, 0.3));
    notes.forEach(n => osc('triangle', mtof(n), t, t + 0.4, lp));
  } else if (timbre === 'marimba') {
    notes.forEach(n => {
      const g = perc(o.dry, t, v * 0.12, 0.002, 0.35);
      g.connect(o.wet);
      osc('sine', mtof(n), t, t + 0.45, g);
      osc('sine', mtof(n) * 4, t, t + 0.1, perc(o.dry, t, v * 0.025, 0.001, 0.06));
    });
  } else if (timbre === 'acid') {
    const lp = filter('lowpass', 300, 14, perc(o.dry, t, v * 0.09, 0.003, 0.2));
    lp.frequency.setValueAtTime(300 + Math.random() * 2400, t);
    lp.frequency.exponentialRampToValueAtTime(250, t + 0.18);
    notes.forEach(n => osc('sawtooth', mtof(n), t, t + 0.3, lp));
  }
}

/* ---------- genre styles ----------
   Drum patterns: 16 steps, 'x' = hit, 'o' = ghost hit.
   Bass patterns: 'x' = root, 'o' = octave up, '5' = fifth. */

const STYLES = {
  house: {
    swing: 0.04,
    drums: { kick: ['x...x...x...x...'], clap: ['....x.......x...'], ohat: ['..x...x...x...x.'], hat: ['o.o.o.o.o.o.o.o.', 'oooxoooxoooxooox'], shaker: ['.o.o.o.o.o.o.o.o'] },
    bass: { type: 'saw', oct: 12, pats: ['..x...x...x...x.', 'x..o..x...x..o..', '..x..xo...x..x.5'] },
    chords: { timbre: 'stab', pats: ['x.....x...x.....', '..x..x....x..x..', '...x..x....x..x.'] },
  },
  'afro-house': {
    swing: 0.06,
    drums: { kick: ['x...x...x...x...'], rim: ['....x.......x...', '...x..x....x..x.'], conga: ['..x.o..x..x.o..x', 'x..o..x...o.x..o'], shaker: ['xoxoxoxoxoxoxoxo'], ohat: ['..x...x...x...x.'] },
    bass: { type: 'sub', pats: ['x..x..x...x..x..', 'x.....x.x.....5.'] },
    chords: { timbre: 'pad', pats: ['x...............', 'x.......x.......'] },
    lead: { timbre: 'marimba', chance: 0.9, pats: ['..x..x..x..x.x..', 'x..x..x...x..x..', '..x.x...x..x.x..'] },
  },
  amapiano: {
    swing: 0.1,
    drums: { kick: ['x.......x.......', 'x.....x.x.......'], rim: ['....x.......x...'], shaker: ['xoxoxoxoxoxoxoxo', 'xxoxxxoxxxoxxxox'], hat: ['..x...x...x...x.'] },
    bass: { type: 'log', pats: ['...x..x...x.x...', 'x..x..o.......x.', '..x..x.5..x...o.'] },
    chords: { timbre: 'keys', ext: true, pats: ['..x...x..x...x..', 'x.....x.....x...'] },
    lead: { timbre: 'pluck', chance: 0.4, pats: ['x..x...x..x.....'] },
  },
  techno: {
    swing: 0, barsPerChord: 2,
    progs: [[0, 0, 0, 0], [0, 0, 5, 5], [0, 6, 0, 6], [0, 0, 3, 3]],
    drums: { kick: ['x...x...x...x...'], hat: ['oxoxoxoxoxoxoxox', 'xoxxxoxxxoxxxoxx'], ohat: ['..x...x...x...x.'], clap: ['....x.......x...', '................'], rim: ['.......x......x.', '...x.......x....'] },
    bass: { type: 'sub', max: 2, pats: ['.xx..xx..xx..xx.', '..x...x...x...x.'] },
    chords: { timbre: 'stab', pats: ['......x.......x.', '...x..........x.', 'x...............'] },
    lead: { timbre: 'acid', chance: 0.5, pats: ['.x.xx.x..x.xx.x.', 'xx.x.xx.x.xx.x.x'] },
  },
  dnb: {
    swing: 0, barsPerChord: 2,
    drums: { kick: ['x.........x.....', 'x.x.......x.....', 'x.........x..x..'], snare: ['....x.......x...', '....x..o....x...'], hat: ['x.x.x.x.x.x.x.x.', 'x.xox.x.x.xox.xo'], ohat: ['..............x.'], shaker: ['.o.o.o.o.o.o.o.o'] },
    bass: { type: 'reese', max: 8, pats: ['x.......x.......', 'x.........x.....', 'x.....x...x.....'] },
    chords: { timbre: 'pad', pats: ['x...............'] },
    lead: { timbre: 'pluck', chance: 0.5, pats: ['x...x...x...x.x.', '..x...x...x...x.'] },
  },
  afrobeats: {
    swing: 0.12,
    drums: { kick: ['x.....x...x.....', 'x..x....x.x.....', 'x.....x.x...x...'], rim: ['....x..x....x...', '...x..x....x..x.'], shaker: ['x.xxx.xxx.xxx.xx'], conga: ['..x..x.....x..x.', '.....x..x.....x.'], hat: ['..x...x...x...x.'] },
    bass: { type: 'sub', max: 3, pats: ['x..x..x...x.x...', 'x.....x.5...o...'] },
    chords: { timbre: 'keys', pats: ['x.......x.......', 'x..x...x..x.....'] },
    lead: { timbre: 'pluck', chance: 0.8, pats: ['..x.x..x..x.x..x', '.x..x.x..x..x.x.'] },
  },
  hiphop: {
    swing: 0.14,
    drums: { kick: ['x......x..x.....', 'x.....x...xx....', 'x..x......x..x..'], snare: ['....x.......x...'], hat: ['x.x.x.x.x.x.x.x.', 'x.xox.x.x.xox.xo'], ohat: ['..............x.'] },
    bass: { type: 'sub', max: 6, pats: ['x......x..x.....', 'x.....x...x.....'] },
    chords: { timbre: 'keys', ext: true, pats: ['x.......x.......', 'x...............'] },
    lead: { timbre: 'pluck', chance: 0.5, pats: ['...x.......x....'] },
  },
  'tech-house': {
    swing: 0.08, barsPerChord: 2,
    progs: [[0, 0, 0, 0], [0, 0, 5, 5], [0, 0, 3, 3]],
    drums: { kick: ['x...x...x...x...'], clap: ['....x.......x...'], ohat: ['..x...x...x...x.'], shaker: ['oxoxoxoxoxoxoxox'], rim: ['...x..x.......x.', '......x..x......'] },
    bass: { type: 'saw', oct: 12, max: 1, pats: ['.x.x.xx..x.x.xx.', 'x.xx.x.xx.xx.x.x', '..xx..x...xx..x.'] },
    chords: { timbre: 'stab', pats: ['......x.........', '..........x.....'] },
    lead: { timbre: 'acid', chance: 0.35, pats: ['..x...x...x..x..'] },
  },
  'melodic-techno': {
    swing: 0, barsPerChord: 2,
    progs: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 3]],
    drums: { kick: ['x...x...x...x...'], clap: ['....x.......x...'], hat: ['oxoxoxoxoxoxoxox'], ohat: ['..x...x...x...x.'] },
    bass: { type: 'sub', max: 1, pats: ['.xxx.xxx.xxx.xxx', '..xx..xx..xx..xx'] },
    chords: { timbre: 'pad', pats: ['x...............'] },
    lead: { timbre: 'pluck', chance: 0.95, pats: ['x.x.x.x.x.x.x.x.', 'x..x..x.x..x..x.'] },
  },
  'deep-house': {
    swing: 0.06,
    drums: { kick: ['x...x...x...x...'], rim: ['....x.......x...'], hat: ['..x...x...x...x.'], shaker: ['.o.o.o.o.o.o.o.o'] },
    bass: { type: 'sub', max: 3, pats: ['x..x..x...x..x..', 'x.....x...x..x..'] },
    chords: { timbre: 'keys', ext: true, pats: ['..x..x....x..x..', 'x.....x.........'] },
  },
  ukg: {
    swing: 0.22,
    drums: { kick: ['x.........x.....', 'x......x..x.....'], snare: ['....x.......x...'], hat: ['x.xox.xox.xox.xo'], shaker: ['.o.o.o.o.o.o.o.o'], rim: ['......x.......x.'] },
    bass: { type: 'sub', max: 3, pats: ['x..x....x..x..x.', 'x.....x...x.x...'] },
    chords: { timbre: 'stab', ext: true, pats: ['x..x..x.........', '...x.....x..x...'] },
    lead: { timbre: 'pluck', chance: 0.4, pats: ['..x...x.....x...'] },
  },
  disco: {
    swing: 0.05,
    drums: { kick: ['x...x...x...x...'], clap: ['....x.......x...'], ohat: ['..x...x...x...x.'], hat: ['oxoxoxoxoxoxoxox'], conga: ['..x.o...x.x.o...'] },
    bass: { type: 'saw', oct: 12, max: 1, pats: ['xoxoxoxoxoxoxoxo', 'x.o.x.o.x.o.x.o.'] },
    chords: { timbre: 'stab', pats: ['x..x..x...x..x..', '..x...x...x...x.'] },
    lead: { timbre: 'pluck', chance: 0.6, pats: ['x.x...x.x...x...'] },
  },
};
const DEFAULT_PROGS = [[0, 5, 2, 6], [0, 3, 6, 2], [0, 6, 5, 6], [0, 4, 5, 3], [0, 0, 3, 3], [5, 6, 0, 0], [0, 3, 0, 4]];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const BACKBEAT = new Set(['snare', 'clap', 'rim']);
const degreeNote = (root, d) => root + MINOR[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
const chordNotes = (key, d, ext) => [0, 2, 4, 6].concat(ext ? [8] : []).map(i => degreeNote(50 + key, d + i));
const gap = (pat, s) => { for (let i = 1; i < 16; i++) if (pat[(s + i) % 16] !== '.') return i; return 16; };

export class SynthPlayer {
  constructor(mix) {
    init();
    this.mix = mix;
    this.style = STYLES[mix.genre] || STYLES.house;
    this.duration = mix.duration;
    this.stepDur = 60 / mix.bpm / 4;
    this.pos = 0;
    this.playing = false;
    this.segs = new Map();
    this.onended = null;
  }
  get currentTime() {
    if (!this.playing) return this.pos;
    return Math.min(this.duration, Math.max(this.p0, this.p0 + ctx.currentTime - this.t0));
  }
  play() {
    if (this.playing) return Promise.resolve();
    init();
    if (this.pos >= this.duration) this.pos = 0;
    this.out = { dry: ctx.createGain(), wet: ctx.createGain() };
    this.out.dry.connect(master);
    this.out.wet.connect(verb);
    this.t0 = ctx.currentTime + 0.06;
    this.p0 = this.pos;
    this.nextStep = Math.ceil(this.pos / this.stepDur - 1e-6);
    this.playing = true;
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
    return Promise.resolve();
  }
  pause() {
    if (!this.playing) return;
    this.pos = this.currentTime;
    this.playing = false;
    clearInterval(this.timer);
    const t = ctx.currentTime;
    for (const g of [this.out.dry, this.out.wet]) {
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + 0.04);
      setTimeout(() => g.disconnect(), 150);
    }
  }
  seek(s) {
    const was = this.playing;
    if (was) this.pause();
    this.pos = Math.max(0, Math.min(this.duration, s));
    if (was) this.play();
  }
  destroy() { this.pause(); this.onended = null; }

  tick() {
    if (this.currentTime >= this.duration - 0.01) {
      this.pause();
      this.pos = this.duration;
      if (this.onended) this.onended();
      return;
    }
    // Background tabs throttle timers, so schedule further ahead when hidden.
    const horizon = ctx.currentTime + (document.hidden ? 1.5 : 0.15);
    for (;;) {
      const at = this.nextStep * this.stepDur;
      const t = this.t0 + (at - this.p0);
      if (t > horizon || at >= this.duration) break;
      this.step(this.nextStep, t);
      this.nextStep++;
    }
  }

  seg(barIdx) {
    const tracks = this.mix.tracks;
    let i = tracks.length - 1;
    while (i > 0 && tracks[i].startBar > barIdx) i--;
    if (!this.segs.has(i)) {
      const r = rng(this.mix.id + ':seg' + i), st = this.style;
      const pat = {};
      for (const k in st.drums) pat[k] = pick(r, st.drums[k]);
      const bars = tracks[i].bars;
      this.segs.set(i, {
        track: tracks[i], key: Math.floor(r() * 12), prog: pick(r, st.progs || DEFAULT_PROGS), pat,
        bass: pick(r, st.bass.pats), chords: pick(r, st.chords.pats),
        lead: st.lead && r() < st.lead.chance ? pick(r, st.lead.pats) : null,
        leadOff: Math.floor(r() * 4), breakAt: 8 * Math.floor(bars / 16),
      });
    }
    return this.segs.get(i);
  }

  step(n, t) {
    const st = this.style, o = this.out, sd = this.stepDur;
    const barIdx = Math.floor(n / 16), s = n % 16;
    const S = this.seg(barIdx);
    const bar = barIdx - S.track.startBar, L = S.track.bars;
    const intro = bar < 8, outro = bar >= L - 8;
    const brk = bar >= S.breakAt && bar < S.breakAt + 8;
    const full = !intro && !outro && !brk;
    if (s % 2) t += st.swing * sd;
    const hv = () => 0.85 + Math.random() * 0.15;

    for (const k in S.pat) {
      const c = S.pat[k][s];
      if (c === '.') continue;
      if (brk && (k === 'kick' || k === 'hat' || k === 'ohat' || BACKBEAT.has(k))) continue;
      if (BACKBEAT.has(k) && bar < 4) continue;
      if (k === 'ohat' && intro) continue;
      DRUMS[k](o, t, (c === 'x' ? 1 : 0.5) * hv());
    }
    // Snare build into the drop.
    if (bar === S.breakAt + 7 && s % 2 === 0) DRUMS.snare(o, t, 0.15 + 0.6 * (s / 16));

    const bpc = st.barsPerChord || 1;
    const deg = S.prog[Math.floor(bar / bpc) % S.prog.length];
    const notes = chordNotes(S.key, deg, st.chords.ext);

    if (full) {
      const c = S.bass[s];
      if (c !== '.') {
        const root = 28 + (degreeNote(S.key, deg) % 12) + (st.bass.oct || 0);
        const m = root + (c === 'o' ? 12 : c === '5' ? 7 : 0);
        bass(o, st.bass.type, t, m, Math.min(gap(S.bass, s), st.bass.max || 4) * sd * 0.9, hv());
      }
    }
    if (brk) {
      if (s === 0 && bar % bpc === 0) tone(o, 'pad', t, notes, bpc * 16 * sd, 1);
    } else if (!intro && bar < L - 4 && S.chords[s] !== '.') {
      tone(o, st.chords.timbre, t, notes, gap(S.chords, s) * sd, hv());
    }
    if (full && S.lead && bar % 16 >= 8 && S.lead[s] !== '.') {
      const tones = notes.slice(0, 4).map(x => x + 12);
      tone(o, st.lead.timbre, t, [tones[(s + S.leadOff) % tones.length]], sd * 2, hv());
    }
  }
}

export class FilePlayer {
  constructor(url, duration) {
    init();
    if (!mediaEl) {
      mediaEl = new Audio();
      mediaEl.crossOrigin = 'anonymous';
      mediaEl.preload = 'auto';
      ctx.createMediaElementSource(mediaEl).connect(master);
    }
    this.el = mediaEl;
    this.el.src = url;
    this.fallbackDuration = duration || 0;
    this.onended = null;
    this.el.onended = () => this.onended && this.onended();
  }
  get playing() { return !this.el.paused; }
  get currentTime() { return this.el.currentTime; }
  get duration() { return isFinite(this.el.duration) ? this.el.duration : this.fallbackDuration; }
  play() { init(); return this.el.play().catch(() => {}); }
  pause() { this.el.pause(); }
  seek(s) { this.el.currentTime = s; }
  destroy() { this.el.pause(); this.el.onended = null; }
}
