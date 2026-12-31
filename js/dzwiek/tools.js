// Dźwięki warsztatu bez plików audio: opór i puszczenie gwintu, ząbki grzechotki, dociągnięcie, upadek śruby, odkładanie części.
// Ząbki grają co stały kąt obrotu, więc dźwięk idzie za ruchem ręki, a puszczenie przycisku od razu go ucisza.
import { clamp, rng } from '../noise.js';
import { bag, impactShot, pace, vary, whineLoop } from './dsp.js';
import { stateOf } from '../auto/used.js';
import { swap } from './probki.js';

// najpierw opór, potem gwint puszcza i śruba się obraca; przy dokręcaniu obrót zwalnia pod koniec
export const GRIPK = 0.16; export const boltTurn = (t) => (t.off ? clamp((t.k - GRIPK) / (1 - GRIPK), 0, 1) : 1 - (1 - t.k) ** 1.7);

const norm = (d, peak) => { let m = 1e-9; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= peak / m; return d; };
// Uderzenie w metal: gęste mody o nierównych odstępach, każdy podwójny i trochę rozstrojony, wysokie gasną szybciej, a styk to krótki szum.
// Kilka czystych tonów brzmiałoby jak dzwonek. Mod liczy się rekurencją zamiast sinusem, więc bank powstaje szybko.
export function metalHit({ sr, f, tau, hard = 0.5, body = 0, seed = 3, seconds = 0.6 }) {
  const R = rng(seed), N = Math.round(sr * seconds), d = new Float32Array(N), M = [], put = (q, g, u) => { if (q < sr * 0.45) M.push([q, g, u]); };
  [1, 2.76, 5.4, 8.93, 13.34].forEach((r, i) => { const q = f * r * (1 + (R() - 0.5) * 0.05), g = (0.5 + hard * 0.35) ** i * (0.6 + 0.7 * R()), u = tau * 0.8 / (1 + i * 0.9); put(q, g * 0.6, u); put(q * (1.006 + 0.012 * R()), g * 0.45, u * 0.8); });
  for (let i = 0; i < 9; i++) { const r = 1.4 * 9 ** R(); put(f * r, (0.12 + 0.3 * hard) * (0.3 + 0.7 * R()), tau * 0.4 / (1 + r * 0.25)); }
  for (const [q, g, u] of M) { const w = 2 * Math.PI * q / sr, k = Math.exp(-1 / (u * sr)), c = 2 * k * Math.cos(w), e = -k * k, ph = R() * 0.6; let y1 = g * Math.sin(ph - w) / k, y0 = g * Math.sin(ph); const L = Math.min(N, Math.ceil(u * sr * 9)); for (let i = 0; i < L; i++) { d[i] += y0; const y = c * y0 + e * y1; y1 = y0; y0 = y; } }
  let lp = 0; const soft = 0.25 + 0.6 * hard; for (let i = 0; i < N; i++) { const t = i / sr, n = R() * 2 - 1; lp += (n - lp) * soft; d[i] += lp * (1.5 * Math.exp(-t / 0.0022) + 0.28 * Math.exp(-t / Math.max(0.004, tau * 0.35))); if (body) d[i] += body * Math.exp(-t / 0.045) * Math.sin(2 * Math.PI * (112 + 30 * Math.exp(-t / 0.02)) * t); d[i] *= Math.min(1, i / (sr * 0.0004)) * Math.min(1, (N - i) / (sr * 0.02)); }
  return norm(d, 0.8);
}
export function creak({ sr, seed = 5 }) { const R = rng(seed), d = new Float32Array(Math.round(sr * 0.16)); let ph = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; ph += (90 + 260 * t) / sr; d[i] = ((ph % 1) - 0.5) * Math.sin(Math.PI * t) * (0.7 + 0.3 * (R() * 2 - 1)); } return norm(d, 0.5); }
export function drop({ sr, seed = 7 }) { const R = rng(seed), d = new Float32Array(Math.round(sr * 0.9)); let t = 0, v = 0.6, gap = 0.17; for (let b = 0; b < 7; b++) { const h = metalHit({ sr, f: 2900 + 500 * R(), tau: 0.05, hard: 0.8, seed: seed * 40 + b, seconds: 0.25 }), at = Math.round(t * sr); for (let i = 0; i < h.length && at + i < d.length; i++) d[at + i] += h[i] * v; t += gap; gap *= 0.62; v *= 0.6; } return norm(d, 0.7); }

const put = (d, h, at, v, sr) => { const a = Math.round(at * sr); for (let i = 0; i < h.length && a + i < d.length; i++) d[a + i] += h[i] * v; };
// szum bez tonu: pasmo od lo do hi Hz, obwiednia env(0-1)
function air(sr, sec, lo, hi, env, seed) { const R = rng(seed), N = Math.round(sr * sec), d = new Float32Array(N), kh = 1 - Math.exp(-6.283 * hi / sr), kl = 1 - Math.exp(-6.283 * lo / sr); let a = 0, b = 0, c = 0; for (let i = 0; i < N; i++) { a += (R() * 2 - 1 - a) * kh; b += (a - b) * kh; c += (b - c) * kl; d[i] = (b - c) * env(i / N); } return norm(d, 0.8); }
// kilka dźwięków w jednym: [dźwięk, kiedy, głośność]
const mix = (sr, sec, peak, L) => { const d = new Float32Array(Math.round(sr * sec)); for (const [h, at, v] of L) put(d, h, at, v, sr); for (let i = 0, n = Math.round(sr * 0.02); i < n; i++) d[d.length - 1 - i] *= i / n; return norm(d, peak); };
const hit = (sr, f, tau, hard, body, seed, seconds = 0.4) => metalHit({ sr, f, tau, hard, body, seed, seconds }), fade = (p) => (t) => Math.min(1, t * 30) * (1 - t) ** p, hump = (t) => Math.sin(Math.PI * t);
const many = (sr, n, sec, seed, one) => { const R = rng(seed); return Array.from({ length: n }, (_, q) => [one(R, q), R() * sec, 0.3 + 0.7 * R()]); };

export const RECIPE = { // odmiany, żeby żaden dźwięk nie powtórzył się dwa razy z rzędu
  // śruby
  creak: (sr, i) => creak({ sr, seed: 5 + i }), crack: (sr, i) => metalHit({ sr, f: 620 + i * 40, tau: 0.03, hard: 0.7, body: 0.9, seed: 20 + i, seconds: 0.2 }), tick: (sr, i) => metalHit({ sr, f: 2300 + i * 45, tau: 0.006, hard: 0.6, seed: 40 + i, seconds: 0.06 }),
  wheel: (sr, i) => metalHit({ sr, f: 1050 + i * 30, tau: 0.012, hard: 0.8, body: 0.4, seed: 60 + i, seconds: 0.12 }), seat: (sr, i) => metalHit({ sr, f: 420 + i * 30, tau: 0.014, hard: 0.3, body: 1.1, seed: 80 + i, seconds: 0.2 }), drop: (sr, i) => drop({ sr, seed: 7 + i }),
  gun: (sr, i) => mix(sr, 0.09, 0.8, [[hit(sr, 1380 + i * 55, 0.009, 0.8, 0.5, 120 + i, 0.08), 0, 1], [air(sr, 0.08, 500, 5200, fade(2), 130 + i), 0, 0.35]]), puff: (sr, i) => air(sr, 0.3 + i * 0.02, 900, 6500, fade(3), 140 + i),
  slip: (sr, i) => mix(sr, 0.3, 0.7, [[hit(sr, 1700 + i * 90, 0.012, 0.7, 0.3, 150 + i, 0.1), 0, 0.6], [impactShot({ sr, kind: 'grind', seed: 20 + i }), 0.03, 0.4], [hit(sr, 900 + i * 60, 0.02, 0.5, 0.7, 160 + i, 0.15), 0.12, 1]]),
  pick: (sr, i) => mix(sr, 0.35, 0.6, [[hit(sr, 1950 + i * 80, 0.06, 0.5, 0, 170 + i, 0.3), 0, 1], [hit(sr, 2600 + i * 70, 0.03, 0.5, 0, 180 + i, 0.2), 0.05 + i * 0.008, 0.5]]),
  // części: każda odzywa się tym, z czego jest zrobiona
  heavy: (sr, i) => mix(sr, 0.7, 0.8, [[hit(sr, 112 + i * 7, 0.1, 0.3, 1.6, 200 + i, 0.6), 0, 1], [hit(sr, 520 + i * 40, 0.05, 0.5, 0, 210 + i), 0.02, 0.4], [hit(sr, 190 + i * 12, 0.05, 0.4, 0.9, 220 + i), 0.09 + i * 0.012, 0.5]]),
  cast: (sr, i) => hit(sr, 240 + i * 34, 0.075, 0.45, 1, 230 + i, 0.5), small: (sr, i) => hit(sr, 860 + i * 60, 0.045, 0.5, 0.5, 240 + i, 0.3),
  pipe: (sr, i) => mix(sr, 0.9, 0.75, [[hit(sr, 305 + i * 16, 0.24, 0.35, 0.5, 250 + i, 0.9), 0, 1], [hit(sr, 330 + i * 15, 0.12, 0.4, 0, 260 + i, 0.5), 0.11 + i * 0.01, 0.4]]),
  disc: (sr, i) => hit(sr, 940 + i * 42, 0.2, 0.55, 0.2, 270 + i, 0.8), shaft: (sr, i) => mix(sr, 0.7, 0.75, [[hit(sr, 410 + i * 22, 0.13, 0.5, 0.7, 280 + i, 0.6), 0, 1], [hit(sr, 700 + i * 30, 0.04, 0.5, 0, 290 + i, 0.3), 0.07, 0.4]]),
  spring: (sr, i) => mix(sr, 0.8, 0.75, [[hit(sr, 205 + i * 14, 0.12, 0.5, 0.9, 300 + i, 0.7), 0, 1], [creak({ sr, seed: 60 + i }), 0.05, 0.3], [hit(sr, 540 + i * 30, 0.09, 0.5, 0, 310 + i, 0.5), 0.13, 0.45]]),
  rubber: (sr, i) => mix(sr, 0.55, 0.8, [[impactShot({ sr, kind: 'bump', seed: 30 + i }), 0, 1], [impactShot({ sr, kind: 'bump', seed: 40 + i }), 0.17 + i * 0.012, 0.4], [hit(sr, 760 + i * 40, 0.03, 0.3, 0, 320 + i, 0.2), 0.01, 0.16]]),
  plast: (sr, i) => mix(sr, 0.25, 0.65, [[hit(sr, 690 + i * 60, 0.006, 0.15, 0.5, 330 + i, 0.15), 0, 1], [air(sr, 0.12, 300, 2600, fade(2), 340 + i), 0, 0.35], [hit(sr, 1250 + i * 80, 0.004, 0.2, 0.1, 350 + i, 0.08), 0.07 + i * 0.006, 0.6]]),
  cloth: (sr, i) => air(sr, 0.42 + i * 0.03, 150, 1700 + i * 120, (t) => hump(t) * (0.6 + 0.4 * Math.sin(t * (17 + i * 3)) ** 2), 360 + i),
  // urządzenia i reszta warsztatu
  latch: (sr, i) => mix(sr, 0.4, 0.75, [[hit(sr, 1150 + i * 60, 0.01, 0.6, 0.3, 370 + i, 0.1), 0, 0.6], [creak({ sr, seed: 70 + i }), 0.05, 0.35], [hit(sr, 640 + i * 30, 0.02, 0.4, 0.4, 380 + i, 0.15), 0.2, 0.4]]),
  slam: (sr, i) => mix(sr, 0.55, 0.8, [[hit(sr, 165 + i * 10, 0.05, 0.3, 1.5, 390 + i, 0.4), 0, 1], [impactShot({ sr, kind: 'tin', seed: 20 + i }), 0.015, 0.4], [hit(sr, 1050 + i * 50, 0.012, 0.6, 0.2, 400 + i, 0.1), 0.05, 0.4]]),
  lock: (sr, i) => mix(sr, 0.4, 0.75, [[hit(sr, 230 + i * 15, 0.03, 0.4, 1.3, 410 + i, 0.3), 0, 1], [air(sr, 0.3, 400, 3200, fade(3), 420 + i), 0.03, 0.25]]),
  chain: (sr, i) => mix(sr, 0.3, 0.55, many(sr, 4, 0.18, 430 + i, (R, q) => hit(sr, 1900 + 1500 * R(), 0.014, 0.6, 0.1, 440 + i * 9 + q, 0.1))),
  crank: (sr, i) => { const N = Math.round(sr * (0.62 + i * 0.05)), d = new Float32Array(N), R = rng(450 + i); let p = 0, q = 0; for (let k = 0; k < N; k++) { const t = k / N, f = 7.5 + 2 * t + i * 0.2; p += f / sr; const load = 0.5 + 0.5 * Math.cos(6.283 * p); q += (330 - 70 * load) / sr; d[k] = (0.35 * Math.sin(6.283 * q) + 0.2 * Math.sin(12.566 * q) + 0.3 * (R() * 2 - 1)) * (0.45 + 0.55 * load) * Math.min(1, t * 25) * Math.min(1, (1 - t) * 14); } return norm(d, 0.7); },
  oil: (sr, i) => air(sr, 0.7 + i * 0.03, 200, 1100, (t) => hump(t) ** 0.5 * (0.7 + 0.3 * Math.sin(t * (40 + i * 5))), 460 + i), spray: (sr, i) => mix(sr, 0.75, 0.6, [[hit(sr, 2300 + i * 90, 0.01, 0.5, 0.1, 470 + i, 0.06), 0, 0.35], [hit(sr, 2500 + i * 90, 0.01, 0.5, 0.1, 480 + i, 0.06), 0.09, 0.3], [air(sr, 0.52, 2200, 9000, (t) => Math.min(1, t * 14) * Math.min(1, (1 - t) * 8), 490 + i), 0.2, 1]]),
  scrap: (sr, i) => mix(sr, 0.55, 0.75, [...many(sr, 6, 0.3, 500 + i, (R, q) => hit(sr, 210 + 1500 * R() ** 2, 0.02 + 0.05 * R(), 0.5, 0.5, 510 + i * 11 + q, 0.25)), [impactShot({ sr, kind: 'scrape', seed: 20 + i }), 0, 0.5]]),
  coin: (sr, i) => mix(sr, 0.35, 0.5, many(sr, 3 + (i % 3), 0.14, 520 + i, (R, q) => hit(sr, 3600 + 1900 * R(), 0.04, 0.4, 0, 530 + i * 7 + q, 0.2))), knob: (sr, i) => hit(sr, 1450 + i * 70, 0.004, 0.3, 0.2, 540 + i, 0.05),
  drawer: (sr, i) => mix(sr, 0.22, 0.5, [[air(sr, 0.14, 250, 2200, hump, 550 + i), 0, 0.7], [hit(sr, 380 + i * 30, 0.01, 0.3, 0.6, 560 + i, 0.1), 0.11, 0.8]]),
  step: (sr, i) => mix(sr, 0.24, 0.7, [[impactShot({ sr, kind: 'bump', seed: 50 + i }), 0, 0.8], [air(sr, 0.07, 500, 3600, fade(2), 570 + i), 0, 0.55], [air(sr, 0.09, 400, 2800, hump, 580 + i), 0.07 + (i % 4) * 0.008, 0.3]]),
  gate: (sr, i) => mix(sr, 1.1, 0.7, [[air(sr, 1.0, 60, 420, (t) => hump(t) ** 0.4, 590 + i), 0, 1], ...many(sr, 12, 0.85, 600 + i, (R, q) => hit(sr, 420 + 700 * R(), 0.018, 0.5, 0.6, 610 + i * 13 + q, 0.15))]),
};
const TAKES = { tick: 8, wheel: 8, gun: 10, step: 10, knob: 6, chain: 7, crank: 4, gate: 3, spray: 4, oil: 3 };   // ile odmian; reszta ma 5
// z czego jest część: [dźwięk, głośność, wysokość]
export const STUFF = { engine: ['heavy', 1, 1], stage: ['small', 0.8, 0.85], cool: ['disc', 0.55, 0.7], turbo: ['small', 0.8, 1], sc: ['cast', 0.85, 1.05], intake: ['plast', 0.8, 1], exh: ['pipe', 0.8, 1], ecu: ['plast', 0.6, 1.3], gearbox: ['heavy', 0.85, 1.25], clutch: ['disc', 0.6, 0.62], diff: ['cast', 0.9, 0.9], drive: ['shaft', 0.8, 1], susp: ['spring', 0.8, 1], brk: ['disc', 0.6, 1], tyre: ['rubber', 1, 1], kit: ['plast', 0.9, 0.62], light: ['cloth', 0.8, 1] };
export const HURT = { rad: 'cool', eng: 'engine', gear: 'gearbox', susp: 'susp', wheel: 'tyre', body: 'kit' };   // uszkodzenie -> część

export class Tools {
  constructor(snd) { this.s = snd; this.bank = null; this.pick = bag(); this.made = 0; this.was = {}; this.ready = null; }
  // bank liczy się po kawałku przy wejściu do garażu
  prepare() {
    if (!this.s.ok) return Promise.resolve(); return (this.ready ||= (async () => {
      const c = this.s.c, B = this.bank = {}, rest = pace(); for (const k in RECIPE) { const l = []; for (let i = 0; i < (TAKES[k] || 5); i++) { const d = RECIPE[k](c.sampleRate, i), b = c.createBuffer(1, d.length, c.sampleRate); b.copyToChannel(d, 0); l.push(b); await rest(); } B[k] = l; this.made++; }
      await swap(c, B);
    })());
  }
  play(k, vol, rate = 1, wait = 0) {
    const S = this.s, l = this.bank?.[k]; if (!l || !S.ok || !S.on) return null; const c = S.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = l[this.pick(k, l.length)]; s.playbackRate.value = rate * vary(0.06); g.gain.value = vol * vary(0.14); s.connect(g).connect(S.shop); s.onended = () => g.disconnect(); s.start(wait ? c.currentTime + wait : 0); return { s, g };
  }
  // część w ręku: 'grab' chwyt, 'off' zdjęta, 'on' osadzona. Zużyta (ze złomowiska) brzmi niżej, zgrzyta i gubi rdzę.
  part(kind, how = 'on', id) {
    const [k, v, r] = STUFF[kind] || STUFF.diff, w = 1 - stateOf(String(id ?? ''))[0] / 100, amp = { grab: 0.3, off: 0.75, on: 0.95 }[how];
    this.play(k, amp * v, r * (how === 'off' ? 1.05 : 1) * (1 - 0.14 * w)); if (how === 'on') this.play('seat', 0.45, 0.8, 0.05); if (w > 0.1 && how !== 'grab') { this.play('creak', 0.2 + 0.4 * w, 0.8); this.play('scrap', 0.35 * w, 1.2, 0.06); }
  }
  pay() { this.play('coin', 0.45); }
  // mechanicy zrobili to za gracza: chwila klucza udarowego i część na miejscu
  crew(kind, id) { for (let i = 0; i < 9; i++) this.play('gun', 0.34, 1, i * 0.05 + (i > 4 ? 0.12 : 0)); this.play('puff', 0.2, 1, 0.6); setTimeout(() => this.part(kind, 'on', id), 620); }
  // wołane co klatkę dla trzymanej śruby; gun: klucz udarowy, worn: jak bardzo zużyta jest część
  turn(t, gun, kind, id) {
    if (t !== this.t) { this.t = t; if (!t.size) { this.free = true; this.hand(t, kind, id); return; } this.n = Math.floor(boltTurn(t) * 14 / 0.75); this.gt = 0; const w = 1 - stateOf(String(id ?? ''))[0] / 100; this.free = t.k > GRIPK || !t.off; if (!this.free) this.c = this.play('creak', 0.4 + 0.5 * w, 20 / (t.size + 6) * (1 - 0.2 * w)); }
    if (!t.size) return; if (!this.free && t.k > GRIPK) { this.free = true; this.play('crack', 0.8, 17 / t.size); }
    if (gun) { const now = this.s.ok ? this.s.c.currentTime : 0; if (now - this.gt > 0.048) { this.gt = now; this.play('gun', this.free ? 0.42 : 0.6, (this.free ? 1.06 : 0.92) * (19 / (t.size + 5)) ** 0.4); } return; }
    const n = Math.floor(boltTurn(t) * 14 / 0.75); if (n !== this.n) { this.n = n; this.play(t.size > 17 ? 'wheel' : 'tick', t.off ? 0.34 : 0.26 + t.k * 0.16, t.off ? 1 : 0.94 + t.k * 0.12); }
  }
  // czynność bez klucza: przytrzymanie części
  hand(t, kind, id) { this.c = /olej/i.test(t.label) ? this.play('oil', 0.5) : /^(Podnieś|Wciągaj|Opu)/.test(t.label) && kind === 'engine' ? this.play('chain', 0.4) : (this.part(kind, 'grab', id), null); }
  end(t, start, kind, id, gun) {
    this.t = this.c = null; if (start) return; if (!t.size) { if (!/olej/i.test(t.label)) this.part(kind, /^(Zdejmij|Opuść|Wynieś)/.test(t.label) ? 'off' : 'on', id); return; }
    if (gun) this.play('puff', 0.16); if (t.off) this.play('drop', 0.34, 13 / t.size); else this.play('seat', 0.85, 17 / t.size);
  }
  stop() { this.t = null; if (!this.c) return; const { g } = this.c, now = this.s.c.currentTime; g.gain.setTargetAtTime(0, now, 0.012); this.c = null; }
  // wycie silnika podnośnika
  motor(v) {
    const S = this.s; if (!S.ok || (!v && !this.hum)) return; const c = S.c, now = c.currentTime; if (!this.hum) { const L = whineLoop({ sr: 44100, harm: [1, 0.6, 0.45, 0.3, 0.2] }), b = c.createBuffer(1, L.data.length, 44100), s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); b.copyToChannel(L.data, 0); s.buffer = b; s.loop = true; l.type = 'lowpass'; l.frequency.value = 900; g.gain.value = 0; s.connect(l).connect(g).connect(S.fx); s.start(); this.hum = { s, g, base: L.base }; }
    this.hum.s.playbackRate.setTargetAtTime((96 + 22 * v) / this.hum.base, now, 0.08); this.hum.g.gain.setTargetAtTime(v ? 0.16 : 0, now, v ? 0.05 : 0.04);
  }
  // ruch w hali: podnośnik, maska, wciągarka. Wołane co klatkę z garażu.
  watch(G) {
    const W = this.was, d = G.liftT - G.lift, go = !G.snap && Math.abs(d) > 0.03 ? 1 : 0; this.motor(go ? Math.sign(d) : 0); if (W.go && !go) this.play('lock', 0.6); W.go = go;
    const up = G.hoodT > 0.5; if (W.up !== undefined && up !== W.up) { if (up) this.play('latch', 0.6); else W.shut = true; } W.up = up; if (W.shut && G.hoodA < 0.12) { W.shut = false; this.play('slam', 0.6); }
    const y = G.crane && G.eng ? G.eng.position.y : null; if (y !== null && W.y !== undefined && W.y !== null) { W.run = (W.run || 0) + Math.abs(y - W.y); if (W.run > 0.045) { W.run = 0; this.play('chain', 0.3); } } W.y = y;
  }
  still() { this.s.hall(false); this.motor(0); this.was = {}; }
}
