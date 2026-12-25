// Dźwięki warsztatu bez plików audio: opór i puszczenie gwintu, ząbki grzechotki, dociągnięcie, upadek śruby, odkładanie części.
// Ząbki grają co stały kąt obrotu, więc dźwięk idzie za ruchem ręki, a puszczenie przycisku od razu go ucisza.
import { clamp, rng } from '../noise.js';

// najpierw opór, potem gwint puszcza i śruba się obraca; przy dokręcaniu obrót zwalnia pod koniec
export const GRIPK = 0.16; export const boltTurn = (t) => (t.off ? clamp((t.k - GRIPK) / (1 - GRIPK), 0, 1) : 1 - (1 - t.k) ** 1.7);

const norm = (d, peak) => { let m = 1e-9; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= peak / m; return d; };
// uderzenie w metal: tłumione mody o nierównych odstępach i krótki trzask styku
export function metalHit({ sr, f, tau, hard = 0.5, body = 0, seed = 3, seconds = 0.6 }) {
  const R = rng(seed), N = Math.round(sr * seconds), d = new Float32Array(N), M = [1, 2.76, 5.4, 8.93, 13.34].map((r, i) => [f * r * (1 + (R() - 0.5) * 0.04), (0.5 + hard * 0.35) ** i, tau / (1 + i * 0.9)]).filter(([q]) => q < sr * 0.45);
  for (let i = 0; i < N; i++) { const t = i / sr; let y = (R() * 2 - 1) * 0.8 * Math.exp(-t / 0.0018); for (const [q, g, u] of M) y += g * Math.exp(-t / u) * Math.sin(2 * Math.PI * q * t); if (body) y += body * Math.exp(-t / 0.05) * Math.sin(2 * Math.PI * 130 * t); d[i] = y * Math.min(1, i / (sr * 0.0004)) * Math.min(1, (N - i) / (sr * 0.02)); }
  return norm(d, 0.8);
}
export function creak({ sr, seed = 5 }) { const R = rng(seed), d = new Float32Array(Math.round(sr * 0.16)); let ph = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; ph += (90 + 260 * t) / sr; d[i] = ((ph % 1) - 0.5) * Math.sin(Math.PI * t) * (0.7 + 0.3 * (R() * 2 - 1)); } return norm(d, 0.5); }
export function drop({ sr, seed = 7 }) { const R = rng(seed), d = new Float32Array(Math.round(sr * 0.9)); let t = 0, v = 0.6, gap = 0.17; for (let b = 0; b < 7; b++) { const h = metalHit({ sr, f: 2900 + 500 * R(), tau: 0.05, hard: 0.8, seed: seed * 40 + b, seconds: 0.25 }), at = Math.round(t * sr); for (let i = 0; i < h.length && at + i < d.length; i++) d[at + i] += h[i] * v; t += gap; gap *= 0.62; v *= 0.6; } return norm(d, 0.7); }
export const RECIPE = { // odmiany, żeby żaden dźwięk nie powtórzył się dwa razy z rzędu
  creak: (sr, i) => creak({ sr, seed: 5 + i }), crack: (sr, i) => metalHit({ sr, f: 620 + i * 40, tau: 0.03, hard: 0.7, body: 0.9, seed: 20 + i, seconds: 0.2 }), tick: (sr, i) => metalHit({ sr, f: 2300 + i * 45, tau: 0.006, hard: 0.6, seed: 40 + i, seconds: 0.06 }),
  wheel: (sr, i) => metalHit({ sr, f: 1050 + i * 30, tau: 0.012, hard: 0.8, body: 0.4, seed: 60 + i, seconds: 0.12 }), seat: (sr, i) => metalHit({ sr, f: 420 + i * 30, tau: 0.014, hard: 0.3, body: 1.1, seed: 80 + i, seconds: 0.2 }), drop: (sr, i) => drop({ sr, seed: 7 + i }), part: (sr, i) => metalHit({ sr, f: 240 + i * 70, tau: 0.09, hard: 0.5, body: 1, seed: 100 + i, seconds: 0.5 }),
};

export class Tools {
  constructor(snd) { this.s = snd; this.bank = null; this.last = {}; this.made = 0; }
  // bank liczy się po kawałku przy wejściu do garażu
  async prepare() { if (this.bank || !this.s.ok) return; const c = this.s.c, B = this.bank = {}; for (const k in RECIPE) { const l = []; for (let i = 0; i < 5; i++) { const d = RECIPE[k](c.sampleRate, i), b = c.createBuffer(1, d.length, c.sampleRate); b.copyToChannel(d, 0); l.push(b); } B[k] = l; this.made++; await new Promise((f) => setTimeout(f, 0)); } }
  play(k, vol, rate = 1) {
    const S = this.s, l = this.bank?.[k]; if (!l || !S.ok || !S.on) return null; const c = S.c, s = c.createBufferSource(), g = c.createGain(); let i; do i = Math.floor(Math.random() * l.length); while (i === this.last[k]); this.last[k] = i; s.buffer = l[i]; s.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = vol; s.connect(g).connect(S.ui); s.onended = () => g.disconnect(); s.start(); return { s, g };
  }
  // wołane co klatkę dla trzymanej śruby
  turn(t) {
    if (!t.size) return; if (t !== this.t) { this.t = t; this.n = Math.floor(boltTurn(t) * 14 / 0.75); this.free = t.k > GRIPK || !t.off; if (!this.free) this.c = this.play('creak', 0.5, 20 / (t.size + 6)); }
    if (!this.free && t.k > GRIPK) { this.free = true; this.play('crack', 0.8, 17 / t.size); } const n = Math.floor(boltTurn(t) * 14 / 0.75); if (n !== this.n) { this.n = n; this.play(t.size > 17 ? 'wheel' : 'tick', t.off ? 0.34 : 0.26 + t.k * 0.16, t.off ? 1 : 0.94 + t.k * 0.12); }
  }
  end(t, start) { this.t = this.c = null; if (start) return; if (!t.size) this.play('part', 0.6); else if (t.off) this.play('drop', 0.34, 13 / t.size); else this.play('seat', 0.85, 17 / t.size); }
  stop() { this.t = null; if (!this.c) return; const { g } = this.c, now = this.s.c.currentTime; g.gain.setTargetAtTime(0, now, 0.012); this.c = null; }
}
