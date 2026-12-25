// Czysta synteza próbek: bez Web Audio i DOM, więc działa też w teście Node.
export const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rms = (d, want, cap = 0.95) => { let e = 0, m = 1e-9; for (const v of d) { e += v * v; m = Math.max(m, Math.abs(v)); } const k = Math.min(want / Math.sqrt(e / d.length + 1e-12), cap / m); for (let i = 0; i < d.length; i++) d[i] *= k; return d; };
// Rezonator dwubiegunowy na pętli: f w Hz jest stałe, niezależne od obrotów. Dwa przebiegi domykają pętlę bez trzasku.
const addReso = (out, x, f, q, gain, sr) => { const w = 2 * Math.PI * f / sr, r = Math.exp(-w / (2 * q)), a = 2 * r * Math.cos(w), b = -r * r, g = (1 - r * r) * Math.sin(w), N = x.length; let y1 = 0, y2 = 0; for (let p = 0; p < 2; p++) for (let i = 0; i < N; i++) { const y = g * x[i] + a * y1 + b * y2; y2 = y1; y1 = y; if (p) out[i] += gain * y; } };

// Pętla silnika dla jednego punktu obrotów. Zwraca też dokładne obroty bazowe po zaokrągleniu długości.
export function engineLoop({ sr, rpm, cyl, load, modes, rough, seed = 1, seconds = 1.2 }) {
  const cycles = Math.max(4, Math.round(seconds * rpm / 120)), N = Math.round(cycles * 120 / rpm * sr), base = cycles * 120 * sr / N, R = rng(seed);
  const fire = cycles * cyl, step = N / fire, x = new Float32Array(N), deg = N / (cycles * 720);
  const bias = Array.from({ length: cyl }, () => 1 + (R() - 0.5) * rough);                    // stały charakter cylindra
  for (let k = 0; k < fire; k++) {
    const amp = bias[k % cyl] * (1 + (R() - 0.5) * (load ? 0.12 : 0.35)), t0 = Math.round(k * step + (R() - 0.5) * 3 * deg);
    const rise = 6 * deg, fall = (load ? 22 : 45) * deg, len = Math.min(N, Math.round(rise + fall * 5));
    for (let i = 0; i < len; i++) { const e = i < rise ? i / rise : Math.exp(-(i - rise) / fall); let p = t0 + i; if (p < 0) p += N; else if (p >= N) p -= N; x[p] += amp * e * (1 + (R() * 2 - 1) * (load ? 0.45 : 0.25)); }
  }
  let dc = 0; for (const v of x) dc += v / N;
  const out = new Float32Array(N), drive = load ? 1.7 : 0.8; let hp = 0;
  for (let i = 0; i < N; i++) { x[i] = Math.tanh((x[i] - dc) * drive); out[i] = 0.22 * x[i]; }
  for (const [f, q, g] of modes) addReso(out, x, f, q, g, sr);
  for (let p = 0; p < 2; p++) for (let i = 0; i < N; i++) { hp += (out[i] - hp) * 0.004; if (p) x[i] = out[i] - hp; }
  return { data: rms(x, load ? 0.2 : 0.14), base };
}
export const rpmPoints = (idle, red) => { const n = Math.ceil(Math.log(red * 1.03 / idle) / Math.log(1.32)) + 1; return Array.from({ length: n }, (_, i) => idle * Math.pow(red * 1.03 / idle, i / (n - 1))); };

// Nawierzchnia: toczenie (ciągły szum) plus ziarna (kamyki, skrzypienie śniegu). Ziarno to krótki szum bez tonu: ton, który wybrzmiewa kilka ms, słychać jak kroplę wody. Pętla domknięta przenikaniem.
export function surfaceLoop({ sr, seconds = 3, grains, fLo, fHi, decay, bed, bedHz, seed = 7 }) {
  const N = Math.round(sr * seconds), F = Math.round(sr * 0.25), d = new Float32Array(N + F), R = rng(seed); let a = 0, b = 0; const k = 1 - Math.exp(-2 * Math.PI * bedHz / sr);
  for (let i = 0; i < d.length; i++) { a += (R() * 2 - 1 - a) * k; b += (a - b) * k; d[i] = b * bed / Math.sqrt(k); }
  for (let g = 0; g < grains * (seconds + 0.25); g++) { const p = Math.floor(R() * d.length), f = fLo * Math.pow(fHi / fLo, R()), v = Math.pow(R(), 3) * 0.9, tau = decay * (0.5 + R()), L = Math.min(d.length - p, Math.round(sr * tau * 6)); const w = 2 * Math.PI * f / sr, q = Math.exp(-w / 1.6), c1 = 2 * q * Math.cos(w), c2 = -q * q; let y1 = 0, y2 = 0; for (let i = 0; i < L; i++) { const y = (1 - q) * 1.6 * Math.exp(-i / sr / tau) * (R() * 2 - 1) + c1 * y1 + c2 * y2; y2 = y1; y1 = y; d[p + i] += v * y; } }
  const o = new Float32Array(N); for (let i = 0; i < N; i++) { const w = i < F ? i / F : 1; o[i] = i < F ? d[i] * Math.sqrt(w) + d[N + i] * Math.sqrt(1 - w) : d[i]; }
  return rms(o, 0.16);
}

// Pojedyncze uderzenia. Mody (f, tau, siła) wybrzmiewają, `low` to opadający dół, `burst` to trzaski rozrzucone w czasie, `thud` to stłumiony szum.
const SHOTS = {
  post: { len: 0.26, modes: [[430, 0.03, 0.7], [1140, 0.02, 0.8], [2310, 0.012, 0.6], [3900, 0.007, 0.4]], burst: { n: 1, span: 0, tau: 0.0025, v: 0.9 }, echo: [0.075, 0.3] },
  tree: { len: 0.6, low: [105, 44, 0.11, 1], modes: [[210, 0.05, 0.35]], burst: { n: 9, span: 0.13, tau: 0.009, v: 0.75, soft: 0.16 }, thud: [900, 0.07, 0.5] },
  rock: { len: 0.45, low: [135, 60, 0.07, 0.9], modes: [[340, 0.06, 0.4], [938, 0.04, 0.35], [1836, 0.025, 0.25]], burst: { n: 4, span: 0.05, tau: 0.004, v: 0.7, soft: 0.3 }, thud: [1500, 0.04, 0.4] },
  land: { len: 0.5, low: [78, 40, 0.09, 1], modes: [[265, 0.035, 0.3]], thud: [420, 0.06, 0.9], echo: [0.14, 0.4] },
  pebble: { len: 0.06, modes: [[620, 0.0028, 0.5], [1710, 0.0016, 0.4]], burst: { n: 1, span: 0, tau: 0.002, v: 0.9 }, spread: 0.9 },
};
export function impactShot({ sr, kind, seed = 1 }) {
  const S = SHOTS[kind], N = Math.round(sr * S.len), d = new Float32Array(N), R = rng(seed * 101 + kind.length), W = 2 * Math.PI, at = Math.min(1, 1 / (0.0008 * sr));
  const put = (t0, amp) => {
    const i0 = Math.round(t0 * sr), n = N - i0, sp = Math.pow(2, (R() - 0.5) * (S.spread || 0.12));
    if (S.low) { const [f0, f1, tau, v] = S.low; let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += W * (f1 + (f0 - f1) * Math.exp(-t / 0.035)) / sr; d[i0 + i] += amp * v * Math.exp(-t / tau) * Math.sin(ph); } }
    for (const [f, tau, v] of S.modes) { const w = W * f * sp * (1 + (R() - 0.5) * 0.06) / sr; for (let i = 0; i < n; i++) d[i0 + i] += amp * v * Math.exp(-i / sr / tau) * Math.sin(w * i); }
    if (S.thud) { const [fc, tau, v] = S.thud, k = 1 - Math.exp(-W * fc / sr); let a = 0, b = 0; for (let i = 0; i < n; i++) { a += (R() * 2 - 1 - a) * k; b += (a - b) * k; d[i0 + i] += amp * v / Math.sqrt(k) * 0.8 * Math.exp(-i / sr / tau) * b; } }
    const k = S.burst?.soft || 0.55; if (S.burst) for (let q = 0; q < S.burst.n; q++) { const j = i0 + Math.round(q ? R() * S.burst.span * sr : 0), v = amp * S.burst.v * (q ? 0.3 + 0.7 * R() : 1), tau = S.burst.tau * (0.6 + 0.8 * R()); let lp = 0; for (let i = 0; j + i < N && i < tau * sr * 7; i++) { lp += (R() * 2 - 1 - lp) * k; d[j + i] += v * Math.exp(-i / sr / tau) * lp * 0.6 / Math.sqrt(k); } }
  };
  put(0, 1); if (S.echo) put(...S.echo);
  let m = 1e-9; for (let i = 0; i < N; i++) { d[i] *= Math.min(1, i * at) * Math.min(1, (N - i) / (0.02 * sr)); m = Math.max(m, Math.abs(d[i])); } for (let i = 0; i < N; i++) d[i] *= 0.9 / m;
  return d;
}

// Wycie kompresora: pełne okresy kilku harmonicznych. `base` to częstotliwość podstawowa w Hz.
export function whineLoop({ sr, harm = [1, 0.5, 0.3, 0.12] }) {
  const per = 64, N = per * 256, d = new Float32Array(N), R = rng(3), am = Array.from({ length: 8 }, () => R() * 6.283);
  for (let i = 0; i < N; i++) { const p = 2 * Math.PI * i / per; let v = 0; harm.forEach((a, h) => { v += a * Math.sin(p * (h + 1)); }); let m = 1; am.forEach((ph, k) => { m += 0.04 * Math.sin(2 * Math.PI * i * (k + 1) / N + ph); }); d[i] = v * m; }
  return { data: rms(d, 0.2), base: sr / per };
}
