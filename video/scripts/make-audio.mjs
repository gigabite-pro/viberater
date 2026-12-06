// Synthesizes the soundtrack (public/music.wav) and extra UI sound effects (public/sfx/*.wav)
// from scratch: no samples, no downloads. 120 BPM house-pop in C major / A minor.
//   node scripts/make-audio.mjs
// The video timeline lives in src/timeline.ts; the music is offset by MUSIC_OFFSET so every
// scene cut (multiples of 0.5 s) lands on a beat and the first drop hits when scene 1 starts.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SR = 44100;
const BPM = 120;
const BEAT = 60 / BPM; // 0.5 s
const BAR = BEAT * 4; // 2 s
const STEP = BEAT / 4; // 16th
const LENGTH = 151.5; // seconds of music (video is 112.5 s; music starts 0.5 s in)

// ---- sections (in bars) --------------------------------------------------------------
// 0-2 intro (filtered, build) | 2-10 groove | 10+ arp | 26+ lead hook
// BREAK-DROP breakdown (vouch suspense) | DROP-HIT final groove | HIT outro chord + tail
const inRange = (bar, a, b) => bar >= a && bar < b;
// Bar numbers tied to the video (music time = video time + 0.5 s, 1 bar = 2 s):
const BREAK = 50; // vouch scene: drums drop out while Sarah is asked
const DROP = 52; // the unblur ("It's a vibe!") lands on the drop
const HIT = 72; // outro logo pop = final chord hit
const sect = (bar) => ({
  intro: bar < 2,
  drums: inRange(bar, 2, BREAK) || inRange(bar, DROP, HIT),
  bass: inRange(bar, 2, BREAK) || inRange(bar, DROP, HIT),
  arp: inRange(bar, 6, BREAK) || inRange(bar, DROP, HIT),
  lead: inRange(bar, 10, BREAK) || inRange(bar, DROP, HIT),
  breakdown: inRange(bar, BREAK, DROP),
  outro: bar >= HIT,
});

// ---- buffers -------------------------------------------------------------------------
const N = Math.ceil(LENGTH * SR);
const bus = () => ({ L: new Float32Array(N), R: new Float32Array(N) });
const drums = bus();
const music = bus(); // pumped by the sidechain
const leadBus = bus();
const revSend = bus();
const dlySend = bus();

function add(b, t0, mono, gain = 1, pan = 0, send = null, sendGain = 0) {
  const i0 = Math.round(t0 * SR);
  const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  for (let i = 0; i < mono.length; i++) {
    const j = i0 + i;
    if (j < 0 || j >= N) continue;
    b.L[j] += mono[i] * gl;
    b.R[j] += mono[i] * gr;
    if (send) {
      send.L[j] += mono[i] * gl * sendGain;
      send.R[j] += mono[i] * gr * sendGain;
    }
  }
}

// ---- dsp helpers -----------------------------------------------------------------------
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
let seed = 1234567;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;

function polyblep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
function sawOsc(freq, len, detuneCents = 0, phase = Math.random()) {
  const out = new Float32Array(len);
  const f = freq * Math.pow(2, detuneCents / 1200);
  const dt = f / SR;
  let p = phase;
  for (let i = 0; i < len; i++) {
    out[i] = 2 * p - 1 - polyblep(p, dt);
    p += dt; if (p >= 1) p -= 1;
  }
  return out;
}
// RBJ lowpass, cutoff may be a function of sample index (updated every 16 samples)
function lowpass(x, cutoff, q = 0.8) {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  for (let i = 0; i < x.length; i++) {
    if (i % 16 === 0) {
      const fc = Math.min(18000, Math.max(30, typeof cutoff === "function" ? cutoff(i) : cutoff));
      const w = (2 * Math.PI * fc) / SR, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
      b0 = (1 - cs) / 2 / a0; b1 = (1 - cs) / a0; b2 = b0; a1 = (-2 * cs) / a0; a2 = (1 - al) / a0;
    }
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
function highpass(x, fc, q = 0.7) {
  const y = new Float32Array(x.length);
  const w = (2 * Math.PI * fc) / SR, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b0 = (1 + cs) / 2 / a0, b1 = -(1 + cs) / a0, b2 = b0, a1 = (-2 * cs) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
function bandpass(x, fc, q = 1) {
  const y = new Float32Array(x.length);
  const w = (2 * Math.PI * fc) / SR, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b0 = al / a0, b2 = -al / a0, a1 = (-2 * cs) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + 0 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
const env = (len, a, d, s, r, holdSec) => {
  // ADSR in seconds; hold = time before release
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    let v;
    if (t < a) v = t / a;
    else if (t < a + d) v = 1 - (1 - s) * ((t - a) / d);
    else if (t < holdSec) v = s;
    else v = s * Math.max(0, 1 - (t - holdSec) / r);
    out[i] = v;
  }
  return out;
};
const mul = (a, b) => { for (let i = 0; i < a.length; i++) a[i] *= b[i]; return a; };
const scale = (a, g) => { for (let i = 0; i < a.length; i++) a[i] *= g; return a; };
const sum = (...xs) => { const o = new Float32Array(xs[0].length); for (const x of xs) for (let i = 0; i < o.length; i++) o[i] += x[i]; return o; };

// ---- instruments -----------------------------------------------------------------------
function kick() {
  const len = Math.round(0.42 * SR), o = new Float32Array(len);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const f = 46 + 120 * Math.exp(-t / 0.035);
    ph += (2 * Math.PI * f) / SR;
    const a = Math.exp(-t / 0.16) * (t < 0.002 ? t / 0.002 : 1);
    o[i] = Math.tanh(1.6 * Math.sin(ph) * a) + (t < 0.004 ? rnd() * 0.25 * (1 - t / 0.004) : 0);
  }
  return o;
}
function clap() {
  const len = Math.round(0.35 * SR), n = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const bursts = [0, 0.011, 0.022].reduce((acc, b) => acc + (t >= b ? Math.exp(-(t - b) / 0.006) : 0), 0);
    n[i] = rnd() * (bursts * 0.5 + Math.exp(-t / 0.09) * 0.7);
  }
  return scale(bandpass(n, 1500, 0.9), 2.2);
}
function hat(open) {
  const len = Math.round((open ? 0.24 : 0.05) * SR), n = new Float32Array(len);
  for (let i = 0; i < len; i++) n[i] = rnd() * Math.exp(-(i / SR) / (open ? 0.07 : 0.014));
  return highpass(highpass(n, 7500), 7500);
}
function snareRollHit() {
  const len = Math.round(0.12 * SR), n = new Float32Array(len);
  for (let i = 0; i < len; i++) n[i] = rnd() * Math.exp(-(i / SR) / 0.04);
  return bandpass(n, 2200, 0.7);
}
function bassNote(midi, dur) {
  const len = Math.round((dur + 0.05) * SR);
  const f = mtof(midi);
  const s = sum(sawOsc(f, len, -6), sawOsc(f, len, 6));
  const sub = new Float32Array(len);
  for (let i = 0; i < len; i++) sub[i] = Math.sin((2 * Math.PI * f * i) / SR);
  const filt = lowpass(s, (i) => 180 + 900 * Math.exp(-(i / SR) / 0.07), 1.1);
  const e = env(len, 0.004, 0.08, 0.75, 0.04, dur);
  const o = sum(scale(filt, 0.55), scale(sub, 0.7));
  return mul(o, e);
}
function stab(midis, dur, bright = 1) {
  const len = Math.round((dur + 0.25) * SR);
  let o = new Float32Array(len);
  for (const m of midis) {
    const f = mtof(m);
    o = sum(o, sawOsc(f, len, -11), sawOsc(f, len, 0), sawOsc(f, len, 12));
  }
  const filt = lowpass(o, (i) => (700 + 3800 * bright * Math.exp(-(i / SR) / 0.09)), 1.2);
  return mul(scale(filt, 0.16), env(len, 0.003, 0.12, 0.45, 0.2, dur));
}
function pad(midis, dur, cutoff) {
  const len = Math.round((dur + 0.6) * SR);
  let o = new Float32Array(len);
  for (const m of midis) {
    const f = mtof(m);
    o = sum(o, sawOsc(f, len, -14), sawOsc(f, len, 14));
  }
  const filt = lowpass(o, cutoff, 0.7);
  return mul(scale(filt, 0.09), env(len, 0.25, 0.3, 0.8, 0.5, dur));
}
function pluck(midi, dur) {
  const len = Math.round((dur + 0.3) * SR);
  const f = mtof(midi);
  const s = sum(sawOsc(f, len, -5), sawOsc(f * 2, len, 4));
  const filt = lowpass(s, (i) => 500 + 5000 * Math.exp(-(i / SR) / 0.05), 1.4);
  return mul(scale(filt, 0.18), env(len, 0.002, 0.18, 0.0, 0.05, dur));
}
function lead(midi, dur) {
  const len = Math.round((dur + 0.2) * SR);
  const f = mtof(midi);
  const o = new Float32Array(len);
  let p1 = Math.random(), p2 = Math.random(), p3 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const vib = 1 + (t > 0.18 ? 0.004 * Math.sin(2 * Math.PI * 5.5 * t) : 0);
    const f1 = f * vib * 1.003, f2 = f * vib * 0.997;
    // square-ish + saw blend
    o[i] = (p1 < 0.5 ? 0.6 : -0.6) + (2 * p2 - 1) * 0.6 + Math.sin(2 * Math.PI * p3) * 0.5;
    p1 = (p1 + f1 / SR) % 1; p2 = (p2 + f2 / SR) % 1; p3 = (p3 + (f / 2) / SR) % 1;
  }
  const filt = lowpass(o, (i) => 1400 + 3200 * Math.exp(-(i / SR) / 0.12), 1.0);
  return mul(scale(filt, 0.16), env(len, 0.006, 0.15, 0.7, 0.12, dur));
}
function noiseRiser(dur, up = true) {
  const len = Math.round(dur * SR), n = new Float32Array(len);
  for (let i = 0; i < len; i++) n[i] = rnd();
  const filt = lowpass(n, (i) => { const x = i / len; return up ? 300 + 9000 * x * x : 9000 * (1 - x) + 200; }, 2);
  for (let i = 0; i < len; i++) { const x = i / len; filt[i] *= (up ? x * x : (1 - x) ** 2) * 0.5; }
  return filt;
}
function impact() {
  const len = Math.round(1.6 * SR), o = new Float32Array(len);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * (38 + 60 * Math.exp(-t / 0.08))) / SR;
    o[i] = Math.sin(ph) * Math.exp(-t / 0.5) * 0.9 + rnd() * Math.exp(-t / 0.05) * 0.2;
  }
  return o;
}

// ---- hype extras -------------------------------------------------------------------------
function snareClap() {
  const len = Math.round(0.4 * SR), o = new Float32Array(len);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * (190 + 60 * Math.exp(-t / 0.02))) / SR;
    o[i] = Math.sin(ph) * Math.exp(-t / 0.06) * 0.6;
  }
  const c = clap();
  for (let i = 0; i < c.length && i < len; i++) o[i] += c[i] * 0.9;
  const n = new Float32Array(len);
  for (let i = 0; i < len; i++) n[i] = rnd() * Math.exp(-(i / SR) / 0.11) * 0.5;
  const hn = highpass(n, 3000);
  for (let i = 0; i < len; i++) o[i] = Math.tanh((o[i] + hn[i]) * 1.4);
  return o;
}
function crash() {
  const len = Math.round(1.8 * SR), n = new Float32Array(len);
  for (let i = 0; i < len; i++) n[i] = rnd() * Math.exp(-(i / SR) / 0.55);
  return scale(highpass(highpass(n, 5000), 4000), 0.9);
}
function shaker() {
  const len = Math.round(0.06 * SR), n = new Float32Array(len);
  for (let i = 0; i < len; i++) { const t = i / SR; n[i] = rnd() * (t < 0.01 ? t / 0.01 : Math.exp(-(t - 0.01) / 0.02)); }
  return highpass(n, 6000);
}
function sweep(dur) {
  const len = Math.round(dur * SR), o = new Float32Array(len);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const x = i / len;
    ph += (2 * Math.PI * (180 * Math.pow(16, x))) / SR;
    o[i] = (Math.sin(ph) + 0.4 * Math.sin(ph * 2.01)) * x * x * 0.35;
  }
  return o;
}
function growl(midi, dur) {
  const len = Math.round((dur + 0.03) * SR);
  const f = mtof(midi);
  const s = sum(sawOsc(f, len, -9), sawOsc(f, len, 9), sawOsc(f * 0.5, len, 0));
  const filt = lowpass(s, (i) => 220 + 1700 * Math.exp(-(i / SR) / 0.045), 3.0);
  for (let i = 0; i < len; i++) filt[i] = Math.tanh(filt[i] * 1.8);
  return mul(scale(filt, 0.42), env(len, 0.002, 0.05, 0.7, 0.025, dur));
}
function supersaw(midis, dur, bright = 1) {
  const len = Math.round((dur + 0.2) * SR);
  let o = new Float32Array(len);
  for (const m of midis) {
    const f = mtof(m);
    for (const d of [-24, -11, 0, 10, 23]) o = sum(o, sawOsc(f, len, d));
  }
  const filt = lowpass(o, (i) => 1200 + 6500 * bright * Math.exp(-(i / SR) / 0.12), 0.9);
  return mul(scale(filt, 0.075), env(len, 0.003, 0.1, 0.6, 0.15, dur));
}

// ---- song data ---------------------------------------------------------------------------
// | Fmaj7 | Gadd9 | Em7 | Am7 |
const CHORDS = [
  { root: 41, notes: [53, 57, 60, 64] },
  { root: 43, notes: [55, 59, 62, 69] },
  { root: 40, notes: [52, 55, 59, 62] },
  { root: 45, notes: [57, 60, 64, 67] },
];
const LEAD = [
  [0, 3, 76], [3, 3, 72], [6, 2, 74], [8, 4, 76], [12, 4, 79],
  [16, 3, 79], [19, 3, 76], [22, 2, 74], [24, 6, 71], [30, 2, 74],
  [32, 3, 76], [35, 3, 79], [38, 2, 83], [40, 4, 81], [44, 4, 79],
  [48, 6, 76], [54, 2, 74], [56, 8, 72],
];

const K = kick(), SN = snareClap(), HC = hat(false), HO = hat(true), SR_HIT = snareRollHit(), CR = crash(), SH = shaker();
const kickTimes = [];
const totalBars = Math.ceil(LENGTH / BAR);

/** accelerating snare roll over `bars` bars ending at t0 + bars*BAR (8ths → 16ths → 32nds) */
function roll(t0, bars, vol = 0.6) {
  const total = bars * BAR;
  let t = 0;
  while (t < total - 0.01) {
    const x = t / total;
    add(drums, t0 + t, SR_HIT, (0.12 + 0.6 * x * x) * vol, (Math.random() - 0.5) * 0.3);
    t += x < 0.5 ? STEP * 2 : x < 0.8 ? STEP : STEP / 2;
  }
}

for (let bar = 0; bar < totalBars; bar++) {
  const s = sect(bar);
  const t0 = bar * BAR;
  const chord = CHORDS[bar % 4];
  const final = bar >= DROP;

  if (s.outro) {
    if (bar === HIT) {
      // final hit: big chord + kick + crash + impact, then ring out
      add(drums, t0, K, 1);
      add(drums, t0, CR, 0.5, 0.2);
      add(drums, t0, impact(), 0.6);
      add(music, t0, supersaw([...CHORDS[0].notes, 72, 76], 2.6, 1.2), 1.1, 0, revSend, 0.5);
      add(music, t0, pad(CHORDS[0].notes.map((n) => n + 12), 4.5, 2600), 0.9, 0, revSend, 0.6);
      add(music, t0, growl(29, 1.4), 0.9);
      kickTimes.push(t0);
    }
    continue;
  }

  const padCut = s.intro ? (i) => 400 + 2200 * ((t0 + i / SR) / (2 * BAR)) : s.breakdown ? (i) => 500 + 3500 * (((t0 - BREAK * BAR) + i / SR) / (2 * BAR)) ** 2 : 2200;
  add(music, t0, pad(chord.notes, BAR - 0.05, padCut), s.intro || s.breakdown ? 1.5 : 0.6, 0, revSend, 0.5);

  if (s.intro || s.breakdown) {
    // filtered supersaw stabs that open up, building snare roll + risers into the drop
    const open = s.intro ? bar / 2 : (bar - BREAK) / 2;
    for (const st of [0, 3, 6, 10, 12]) add(music, t0 + st * STEP, supersaw(chord.notes, STEP * 1.4, 0.15 + 0.5 * open), 0.8, 0, revSend, 0.4);
    if (bar === (s.intro ? 0 : BREAK)) {
      roll(t0, 2, s.intro ? 0.8 : 1);
      add(music, t0, noiseRiser(2 * BAR, true), 0.9, 0);
      add(music, t0, sweep(2 * BAR - BEAT), 0.8, 0);
      if (s.breakdown) add(music, t0, noiseRiser(BAR * 0.6, false), 0.35, 0);
    }
    // quarter-note kicks on the last bar of the build (filtered energy)
    if (bar === (s.intro ? 1 : DROP - 1)) for (let b = 0; b < 3; b++) add(drums, t0 + b * BEAT, K, 0.35 + 0.15 * b);
    continue;
  }

  // ---- drums
  for (let b = 0; b < 4; b++) {
    const tb = t0 + b * BEAT;
    add(drums, tb, K, 1.0);
    kickTimes.push(tb);
    if (b === 1 || b === 3) add(drums, tb, SN, 0.55, 0, revSend, 0.22);
    add(drums, tb + BEAT / 2, HO, 0.26, 0.15);
    for (let k = 0; k < 4; k++) add(drums, tb + k * STEP, HC, k === 2 ? 0 : k % 2 ? 0.13 : 0.07, -0.35);
    if (final || bar >= 26) for (let k = 0; k < 4; k++) add(drums, tb + k * STEP, SH, k % 2 ? 0.16 : 0.09, 0.4);
  }
  // phrase markers: crash on the downbeat of every 8-bar phrase, roll + riser into the next
  if ((bar - 2) % 8 === 0 || bar === DROP) add(drums, t0, CR, 0.42, 0.25);
  if ((bar - 2) % 8 === 7) {
    for (let k = 8; k < 16; k++) add(drums, t0 + k * STEP, SR_HIT, 0.2 + (k - 8) * 0.06, (k % 2 ? 0.2 : -0.2));
    add(music, t0 + BAR / 2, noiseRiser(BAR / 2, true), 0.55, 0);
  }
  if (bar === 2 || bar === DROP) { add(drums, t0, impact(), 0.65); add(music, t0, noiseRiser(1.4, false), 0.3); }

  // ---- rolling growl bass (16ths between the kicks), octave hops
  for (let st = 0; st < 16; st++) {
    if (st % 4 === 0) continue;
    const note = chord.root + (st % 4 === 2 ? 12 : 0) + (st === 15 ? 12 : 0);
    add(music, t0 + st * STEP, growl(note, STEP * 0.85), st % 4 === 2 ? 0.8 : 0.62);
  }

  // ---- supersaw chord stabs: syncopated hype pattern
  for (const st of [0, 3, 6, 8, 11, 14]) add(music, t0 + st * STEP, supersaw(chord.notes.map((n) => n + 12), STEP * 1.5, 1), 0.75, 0, revSend, 0.28);

  // ---- arp
  if (s.arp) {
    const tones = [...chord.notes.map((n) => n + 12), chord.notes[1] + 24];
    const order = [0, 2, 1, 3, 4, 3, 2, 1];
    for (let st = 0; st < 16; st++) {
      const m = tones[order[st % order.length]];
      add(leadBus, t0 + st * STEP, pluck(m, STEP * 0.9), 0.4, st % 2 ? 0.4 : -0.4, dlySend, 0.35);
    }
  }

  // ---- lead hook (4-bar phrase), doubled an octave up once the song is going
  if (s.lead) {
    const phraseBar = bar % 4;
    for (const [st, len, m] of LEAD) {
      if (Math.floor(st / 16) !== phraseBar) continue;
      add(leadBus, t0 + (st % 16) * STEP, lead(m, len * STEP * 0.95), 0.8, 0, revSend, 0.35);
      if (bar >= 26 || final) add(leadBus, t0 + (st % 16) * STEP, lead(m + 12, len * STEP * 0.95), 0.32, 0.25, revSend, 0.35);
    }
  }
}

// ---- sidechain pump on the music bus -----------------------------------------------------
kickTimes.sort((a, b) => a - b);
{
  let k = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    while (k + 1 < kickTimes.length && kickTimes[k + 1] <= t) k++;
    const dt = kickTimes.length && t >= kickTimes[k] ? t - kickTimes[k] : 9;
    const g = dt < 0.28 ? 0.18 + 0.82 * Math.min(1, (dt / 0.2) ** 1.4) : 1;
    music.L[i] *= g; music.R[i] *= g;
    leadBus.L[i] *= 0.6 + 0.4 * g; leadBus.R[i] *= 0.6 + 0.4 * g;
  }
}

// ---- effects -----------------------------------------------------------------------------
function pingPong(send, time, fb) {
  const d = Math.round(time * SR);
  const oL = new Float32Array(N), oR = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let g = 1;
    for (let tap = 1; tap <= 5; tap++) {
      g *= fb;
      const j = i - tap * d;
      if (j < 0) break;
      const v = (send.L[j] + send.R[j]) * 0.5 * g;
      if (tap % 2) oL[i] += v; else oR[i] += v;
    }
  }
  return { L: lowpassArr(oL, 5000), R: lowpassArr(oR, 5000) };
}
const lowpassArr = (x, fc) => lowpass(x, fc, 0.7);

function reverb(send) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const aps = [556, 441, 341, 225];
  const proc = (x, spread) => {
    const out = new Float32Array(N);
    for (const c of combs) {
      const len = c + spread, buf = new Float32Array(len);
      let idx = 0, store = 0;
      for (let i = 0; i < N; i++) {
        const y = buf[idx];
        store = y * 0.7 + store * 0.3; // damping
        buf[idx] = x[i] + store * 0.83;
        out[i] += y;
        idx = (idx + 1) % len;
      }
    }
    let y = out;
    for (const a of aps) {
      const len = a + spread, buf = new Float32Array(len), o = new Float32Array(N);
      let idx = 0;
      for (let i = 0; i < N; i++) {
        const bo = buf[idx];
        o[i] = -y[i] + bo;
        buf[idx] = y[i] + bo * 0.5;
        idx = (idx + 1) % len;
      }
      y = o;
    }
    return scale(highpass(y, 250), 0.035);
  };
  return { L: proc(send.L, 0), R: proc(send.R, 23) };
}

const dly = pingPong(dlySend, BEAT * 0.75, 0.42);
const rev = reverb(revSend);

// ---- master --------------------------------------------------------------------------------
const outL = new Float32Array(N), outR = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const t = i / SR;
  // gentle fade out at the very end
  const fade = t > LENGTH - 4 ? Math.max(0, (LENGTH - t) / 4) : 1;
  const fadeIn = Math.min(1, t / 0.4);
  let l = drums.L[i] * 0.9 + music.L[i] + leadBus.L[i] + dly.L[i] * 0.5 + rev.L[i];
  let r = drums.R[i] * 0.9 + music.R[i] + leadBus.R[i] + dly.R[i] * 0.5 + rev.R[i];
  outL[i] = Math.tanh(l * 1.45) * fade * fadeIn;
  outR[i] = Math.tanh(r * 1.45) * fade * fadeIn;
}

function writeWav(path, L, R) {
  let peak = 0;
  for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R ? R[i] : 0));
  const g = peak > 0 ? 0.89 / peak : 1;
  const ch = R ? 2 : 1;
  const data = Buffer.alloc(L.length * 2 * ch);
  for (let i = 0; i < L.length; i++) {
    data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * g * 32767))), i * 2 * ch);
    if (R) data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * g * 32767))), i * 4 + 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(ch, 22); h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 2 * ch, 28); h.writeUInt16LE(2 * ch, 32); h.writeUInt16LE(16, 34); h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.concat([h, data]));
}
writeWav(join(ROOT, "public/music.wav"), outL, outR);

// ---- UI sound effects ----------------------------------------------------------------------
const sec = (s) => Math.round(s * SR);
function fx(name, len, fn, gain = 0.8) {
  const o = new Float32Array(sec(len));
  for (let i = 0; i < o.length; i++) o[i] = fn(i / SR, i);
  writeWav(join(ROOT, "public/sfx", name + ".wav"), scale(o, gain), null);
}
// whoosh: band-passed noise sweeping up then down
{
  const len = sec(0.45), n = new Float32Array(len);
  for (let i = 0; i < len; i++) n[i] = rnd();
  const swept = lowpass(n, (i) => 400 + 5000 * Math.sin(Math.PI * (i / len)), 1.5);
  for (let i = 0; i < len; i++) swept[i] *= Math.sin(Math.PI * (i / len)) ** 2;
  writeWav(join(ROOT, "public/sfx/whoosh.wav"), swept, null);
}
// pop: quick pitch-drop blip
fx("pop", 0.12, (t) => Math.sin(2 * Math.PI * (900 * t - 2500 * t * t)) * Math.exp(-t / 0.03));
// ding: incoming message, two bright bell tones
fx("ding", 0.9, (t) => {
  const b = (f, t0) => (t >= t0 ? (Math.sin(2 * Math.PI * f * (t - t0)) + 0.3 * Math.sin(2 * Math.PI * f * 2.76 * (t - t0))) * Math.exp(-(t - t0) / 0.22) : 0);
  return 0.45 * (b(1568, 0) + b(2093, 0.11));
});
// send: short upward swoosh
{
  const len = sec(0.22), n = new Float32Array(len);
  for (let i = 0; i < len; i++) n[i] = rnd() * 0.5 + Math.sin(2 * Math.PI * (600 + 2200 * (i / len)) * (i / SR)) * 0.4;
  const f = lowpass(n, (i) => 1500 + 6000 * (i / len), 1);
  for (let i = 0; i < len; i++) f[i] *= Math.sin(Math.PI * (i / len));
  writeWav(join(ROOT, "public/sfx/send.wav"), f, null);
}
// clink: two phones touching (glassy inharmonic partials + click)
fx("clink", 1.1, (t) => {
  const parts = [[2350, 0.5, 0.35], [3710, 0.35, 0.25], [5230, 0.25, 0.14], [1480, 0.3, 0.5]];
  let v = 0;
  for (const [f, a, d] of parts) v += a * Math.sin(2 * Math.PI * f * t) * Math.exp(-t / d);
  return v * 0.6 + (t < 0.003 ? rnd() * 0.8 : 0);
});
// buzz: phone vibration
fx("buzz", 0.5, (t) => {
  const on = (t < 0.18 || (t > 0.26 && t < 0.44)) ? 1 : 0;
  return on * Math.tanh(3 * Math.sin(2 * Math.PI * 160 * t)) * 0.35 * (0.8 + 0.2 * Math.sin(2 * Math.PI * 30 * t));
});
// sparkle: rising bell arpeggio for celebrations
fx("sparkle", 1.4, (t) => {
  const notes = [76, 79, 84, 88, 91];
  let v = 0;
  notes.forEach((m, k) => {
    const t0 = k * 0.07;
    if (t >= t0) v += Math.sin(2 * Math.PI * mtof(m) * (t - t0)) * Math.exp(-(t - t0) / 0.35) * 0.3;
  });
  return v;
});
// thud: low impact for the bump
fx("thud", 0.6, (t) => Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-t / 0.04)) * t) * Math.exp(-t / 0.15) + (t < 0.01 ? rnd() * 0.3 : 0));
// tap: soft UI tap (snappier than tick)
fx("tap", 0.06, (t) => (Math.sin(2 * Math.PI * 1800 * t) * 0.5 + rnd() * 0.3) * Math.exp(-t / 0.008));
// type: keyboard click
fx("type", 0.04, (t) => rnd() * Math.exp(-t / 0.004) * 0.6 + Math.sin(2 * Math.PI * 3200 * t) * Math.exp(-t / 0.005) * 0.2, 0.6);

console.log("wrote public/music.wav and public/sfx/*.wav");
