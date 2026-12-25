// Głos każdej części ze sklepu. Część silnika gra na silniku z garażu: ten sam przebieg obrotów, tylko z nią w środku.
// Reszta ma własne brzmienie liczone z wymiarów: masa, twardość, liczba zębów, mieszanka.
import { clamp } from '../noise.js';
import { KINDS, buildSpec } from '../auto/parts.js';
import { metalHit, creak, drop } from './tools.js';
import { impactShot, surfaceLoop } from './dsp.js';
import { hasBank } from './car-audio.js';

export const DRIVEN = new Set(['engine', 'stage', 'turbo', 'sc', 'intake', 'exh', 'ecu', 'gearbox']);
const mix = (d, h, at, v, sr) => { const a = Math.round(at * sr); for (let i = 0; i < h.length && a + i < d.length; i++) d[a + i] += h[i] * v; };
// szum przepuszczony przez prosty filtr pasmowy, z obwiednią env(t)
function hush(sr, sec, f, q, env, sweep = 1) { const N = Math.round(sr * sec), d = new Float32Array(N); let l = 0, b = 0; for (let i = 0; i < N; i++) { const t = i / N, w = 2 * Math.sin(Math.PI * Math.min(0.2, f * sweep ** t / sr)); l += w * b; const h = Math.random() * 2 - 1 - l - q * b; b += w * h; d[i] = b * env(t); } return d; }
const done = (d) => { let m = 1e-6; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= 0.7 / m; return d; };
const bump = (t) => Math.sin(Math.PI * clamp(t, 0, 1));

// [liczba sekund, przepis]; v to dane części, i jej miejsce w dziale
const MADE = {
  cool(sr, v) { const d = new Float32Array(sr * 1.8), n = 1 + Math.round(v.cap * 6); for (let k = 0; k < n; k++) mix(d, hush(sr, 1.7, 300 + v.cap * 700 + k * 130, 0.5, (t) => bump(t) ** (0.4 + v.cap * 5), 1.7), 0, 0.6, sr); mix(d, metalHit({ sr, f: 900 - v.mass * 18, tau: 0.05, hard: 0.5, seed: 11 }), 0, 0.5, sr); return d; },
  clutch(sr, v) { const d = new Float32Array(sr * 1.3), light = 1 - v.k; mix(d, metalHit({ sr, f: 260 + light * 500, tau: 0.03, hard: 0.3, body: 1.2, seed: 21 }), 0, 1, sr); mix(d, hush(sr, 0.35, 700 + light * 2600, 0.8, (t) => 1 - t), 0.1, 0.35, sr); for (let i = 0; i < light * 60; i++) mix(d, metalHit({ sr, f: 1700 + (i % 3) * 260, tau: 0.008, hard: 0.7, seed: 30 + i % 5, seconds: 0.05 }), 0.45 + i * 0.038, 0.12 + 0.4 * light, sr); mix(d, metalHit({ sr, f: 420, tau: 0.02, hard: 0.3, body: 1, seed: 24 }), 1.1, 0.7, sr); return d; },
  diff(sr, v) { const d = new Float32Array(sr * 1.3), n = Math.round(clamp((v.lim - 0.93) * 150, 1, 13)); for (let i = 0; i < n; i++) mix(d, metalHit({ sr, f: 520 + n * 25, tau: 0.018, hard: 0.6, body: 0.7, seed: 40 + i % 4, seconds: 0.2 }), 0.05 + i * (0.95 / n) * (1 - i * 0.02), 0.7, sr); mix(d, whirr(sr, 1.2, 90 + n * 8, 0.3), 0, 0.5, sr); return d; },
  drive(sr, v) { const d = new Float32Array(sr * 1.5), two = v.mass > 10; mix(d, whirr(sr, 1.4, 150, 1.9), 0, 0.8, sr); if (two) mix(d, whirr(sr, 1.4, 226, 1.9), 0, 0.8, sr); for (let i = 0; i < (two ? 4 : 2); i++) mix(d, metalHit({ sr, f: 330 + i * 60, tau: 0.03, hard: 0.4, body: 1, seed: 50 + i }), i * 0.07, 0.6, sr); return d; },
  susp(sr, v) { const d = new Float32Array(sr * 1.4), s = v.travel; mix(d, metalHit({ sr, f: 210 / v.roll, tau: 0.03, hard: 0.3, body: 1.4, seed: 61 }), 0.02, 1, sr); mix(d, hush(sr, s * 2.6, 900, 0.7, (t) => bump(t) ** 0.7, 0.4), 0.08, 0.4, sr); mix(d, creak({ sr, seed: 9 }), 0.12 + s, 0.25 * v.roll, sr); mix(d, metalHit({ sr, f: 300, tau: 0.02, hard: 0.25, body: 1, seed: 63 }), 0.15 + s * 2.4, 0.5, sr); return d; },
  brk(sr, v) { const d = new Float32Array(sr * 1.4), k = v.size; mix(d, metalHit({ sr, f: 980 / k ** 2, tau: 0.16 / k, hard: 0.6, seed: 71 }), 0, 0.45, sr); mix(d, hush(sr, 1.1 - (k - 1) * 1.6, 1500 + k * 700, 0.35, (t) => (1 - t) ** 0.6 * Math.min(1, t * 12), 0.6), 0.22, 0.8, sr); mix(d, metalHit({ sr, f: 380, tau: 0.02, hard: 0.3, body: 1, seed: 73 }), 1.32 - (k - 1) * 1.6, 0.6, sr); return d; },
  tyre(sr, v) { const soft = v.sum - v.snow, spikes = clamp((v.ice - 1) * 12, 0, 3), d = new Float32Array(surfaceLoop({ sr, seconds: 1.6, grains: Math.max(40, 150 + spikes * 190 + soft * 1600), fLo: Math.max(160, 420 + spikes * 700 - soft * 1700), fHi: Math.max(700, 2300 + spikes * 1300 - soft * 9000), decay: 0.004 + Math.max(0, soft) * 0.05, bed: 0.4 + Math.max(0, soft) * 6, bedHz: 150, seed: 7 })); for (let i = 0; i < d.length; i++) d[i] *= bump(i / d.length) ** 0.6; return d; },
  kit(sr, v) { const d = new Float32Array(sr * 1.6), a = v.aero; mix(d, metalHit({ sr, f: 520 - a * 160, tau: 0.02 + 0.02 * a, hard: 0.1, body: 0.9, seed: 81 }), 0, 0.8, sr); mix(d, hush(sr, 1.5, 260 + a * 220, 0.45, (t) => bump(t) * (0.3 + a), 2.6), 0.08, 0.9, sr); return d; },
  light(sr, v) { const n = Math.round(-v.mass / 40), d = new Float32Array(sr * 1.2); mix(d, impactShot({ sr, kind: 'land', seed: 2 }), 0, n ? 0.4 : 1, sr); for (let i = 0; i < n; i++) { mix(d, metalHit({ sr, f: 640 + i * 320, tau: 0.12, hard: 0.5, seed: 91 + i }), 0.1 + i * 0.16, 0.8, sr); mix(d, drop({ sr, seed: 12 + i }), 0.3 + i * 0.12, 0.35, sr); } return d; },
};
// wycie zębów przyspieszające do połowy
function whirr(sr, sec, f, rise) { const N = Math.round(sr * sec), d = new Float32Array(N); let p = 0; for (let i = 0; i < N; i++) { const t = i / N; p += f * (0.4 + rise * bump(t)) / sr; d[i] = (Math.sin(6.2832 * p) + 0.4 * Math.sin(12.566 * p) + 0.2 * Math.sin(43.98 * p)) * 0.4 * bump(t); } return d; }
export const voiced = (kind) => DRIVEN.has(kind) || Object.hasOwn(MADE, kind);
export const recipe = (sr, kind, id) => done(MADE[kind](sr, KINDS[kind][id]));

const LEN = 4.2;
export class Audition {
  constructor(snd) { this.s = snd; this.key = null; this.t = 0; this.done = null; this.bank = new Map(); }
  play(kind, id, p) {
    this.stop(); const S = this.s; if (!S.ok) return; this.key = kind + id;
    if (!DRIVEN.has(kind)) { let b = this.bank.get(this.key); if (!b) { const c = S.c, d = recipe(c.sampleRate, kind, id); b = c.createBuffer(1, d.length, c.sampleRate); b.copyToChannel(d, 0); this.bank.set(this.key, b); if (this.bank.size > 60) this.bank.delete(this.bank.keys().next().value); } const s = this.src = S.c.createBufferSource(), g = this.g = S.c.createGain(); s.buffer = b; g.gain.value = 0.8; s.connect(g).connect(S.ui); s.onended = () => { if (this.src === s) this.stop(); g.disconnect(); }; s.start(); return; }
    this.kind = kind; this.spec = buildSpec({ ...p, out: [], free: [] }); this.t = 0; S.engine(this.spec); this.C = { spec: this.spec, rpm: this.spec.idle, throttle: 0, boost: 0, shift: 0, speed: 0, gear: 1, slip: 0, on: 0, wheels: [], track: { winter: false } };
  }
  stop() { if (!this.key) return; this.key = null; if (this.src) { const g = this.g, s = this.src; this.src = null; g.gain.setTargetAtTime(0, this.s.c.currentTime, 0.02); try { s.stop(this.s.c.currentTime + 0.1); } catch {} } this.C = null; const f = this.done; this.done = null; f?.(); this.over?.(); }
  // Przebieg: postój, dwa dodania gazu do odcięcia, odpuszczenie. Skrzynia dostaje przejazd przez biegi. Zwraca true, gdy dźwięk auta należy do odsłuchu.
  frame(dt) {
    const C = this.C; if (!C) return false; if (!hasBank(this.spec)) return true; const t = this.t += dt, s = this.spec, top = s.redline; if (t > LEN) { this.stop(); return false; }
    if (this.kind === 'gearbox') { const n = s.vg.length, k = Math.min(n - 1, Math.floor(t / LEN * n)), u = t / LEN * n - k, sh = u < s.shiftT * n / LEN && k > 0; if (k + 1 !== C.gear) C.shift = 1; C.gear = k + 1; C.shift = sh ? 1 : 0; const v0 = k ? s.vg[k - 1] : 0; C.speed = v0 + (s.vg[k] - v0) * u; C.rpm = Math.max(s.idle, top * 0.97 * C.speed / s.vg[k]); C.throttle = sh ? 0 : 1; }
    else { const blip = t > 0.5 && t < 0.95, pull = t > 1.35 && t < 3.0; C.throttle = blip || pull ? 1 : 0; const goal = C.throttle ? top * (blip ? 0.75 : 1) : s.idle, r = C.throttle ? (blip ? 5 : 1.9) : 2.6; C.rpm += (goal - C.rpm) * (1 - Math.exp(-dt * r)); }
    const want = C.throttle ? s.boost * s.spool(C.rpm / top) : 0; C.boost += (want - C.boost) * (1 - Math.exp(-dt / Math.max(0.05, want > C.boost ? s.lag * 0.7 : 0.08))); this.s.update(C, 'race', false); return true;
  }
}
