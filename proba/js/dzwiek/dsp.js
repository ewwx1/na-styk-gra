// Czysta synteza próbek: bez Web Audio i DOM, więc działa też w teście Node.
export const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// Losowanie bez powtórek: każda odmiana gra raz, zanim wróci którakolwiek, a na styku dwóch kolejek też nie ma tej samej pod rząd.
export function bag(rand = Math.random) {
  const q = {}, last = {};
  return (k, n) => { let l = q[k]; if (!l?.length) { l = q[k] = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } if (n > 1 && l[n - 1] === last[k]) [l[0], l[n - 1]] = [l[n - 1], l[0]]; } return (last[k] = l.pop()); };
}
// Oddanie sterowania stronie. pace() robi to dopiero po kilkunastu ms pracy: przy wolnej grafice każda przerwa czeka na klatkę, więc setki przerw to minuty ładowania.
export const tick = () => new Promise((f) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); f(); }; c.port2.postMessage(0); });
export function pace(ms = 14) { let t = performance.now(); return async () => { if (performance.now() - t < ms) return; await tick(); t = performance.now(); }; }
// rozrzut wokół 1: vary(0.05) to od 0,95 do 1,05
export const vary = (w) => 1 + (Math.random() * 2 - 1) * w;
const rms = (d, want, cap = 0.95) => { let e = 0, m = 1e-9; for (const v of d) { e += v * v; m = Math.max(m, Math.abs(v)); } const k = Math.min(want / Math.sqrt(e / d.length + 1e-12), cap / m); for (let i = 0; i < d.length; i++) d[i] *= k; return d; };
// Rezonator dwubiegunowy na pętli: f w Hz jest stałe, niezależne od obrotów. Dwa przebiegi domykają pętlę bez trzasku.
const addReso = (out, x, f, q, gain, sr) => { const w = 2 * Math.PI * f / sr, r = Math.exp(-w / (2 * q)), a = 2 * r * Math.cos(w), b = -r * r, g = (1 - r * r) * Math.sin(w), N = x.length; let y1 = 0, y2 = 0; for (let p = 0; p < 2; p++) for (let i = 0; i < N; i++) { const y = g * x[i] + a * y1 + b * y2; y2 = y1; y1 = y; if (p) out[i] += gain * y; } };

// Krótka pętla silnika powtarza się co sekundę i ucho to łapie. Tu te same cykle pracy grają w losowej kolejności, z przenikaniem przez pół cyklu.
// Szwy leżą zawsze w tym samym miejscu cyklu, więc faza i `base` zostają bez zmian.
export function reshuffle({ data, base, sr }, times = 3, seed = 1) {
  const n = Math.max(1, Math.round(data.length / sr * base / 120)), C = data.length / n; if (n < 8) return data;
  const total = n * times, N = Math.round(total * C), X = Math.floor(C / 2), o = new Float32Array(N), R = rng(seed), L = data.length; let c = 0, src = 0;
  while (c < total) {
    const left = total - c; let run = 3 + Math.floor(R() * 5); if (left - run < 3) run = left; let a; do a = Math.floor(R() * n); while (a === src || a === (src + 1) % n); src = (a + run) % n;
    const p0 = Math.round(c * C), p1 = Math.round((c + run) * C), q0 = Math.round(a * C);   // fragment i jego pół cyklu wejścia, dokładane do końcówki poprzedniego
    for (let i = p0 - X; i < p1; i++) { const w = i < p0 ? (i - p0 + X) / X : i >= p1 - X ? (p1 - i) / X : 1; o[(i + N) % N] += w * data[(((q0 + i - p0) % L) + L) % L]; } c += run;
  }
  return o;
}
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
  // blacha o blachę, zgniatanie, szkło, luźne elementy i zgrzyt skrzyni
  metal: { len: 0.55, low: [120, 62, 0.06, 0.7], modes: [[287, 0.07, 0.5], [643, 0.055, 0.45], [1130, 0.04, 0.4], [1890, 0.026, 0.28]], burst: { n: 6, span: 0.07, tau: 0.006, v: 0.8, soft: 0.45 }, thud: [1100, 0.05, 0.4], spread: 0.35 },
  crunch: { len: 0.75, low: [95, 48, 0.07, 0.5], modes: [[412, 0.05, 0.25], [731, 0.04, 0.22], [1270, 0.03, 0.16]], burst: { n: 22, span: 0.34, tau: 0.011, v: 0.85, soft: 0.32 }, thud: [800, 0.1, 0.55], spread: 0.6 },
  glass: { len: 0.7, modes: [[3100, 0.012, 0.25]], grains: { n: 34, span: 0.42, f: [2600, 8200], tau: 0.012, v: 0.5 }, burst: { n: 3, span: 0.02, tau: 0.004, v: 0.8, soft: 0.8 } },
  bump: { len: 0.22, low: [96, 58, 0.03, 1], modes: [[240, 0.015, 0.2]], thud: [300, 0.03, 0.7], spread: 0.3 },
  clunk: { len: 0.24, low: [170, 92, 0.022, 0.6], modes: [[372, 0.022, 0.7], [884, 0.014, 0.5], [1720, 0.007, 0.3]], burst: { n: 2, span: 0.025, tau: 0.003, v: 0.7 }, spread: 0.4 },
  tin: { len: 0.2, modes: [[1180, 0.02, 0.4], [2570, 0.013, 0.4], [4050, 0.007, 0.25]], burst: { n: 3, span: 0.06, tau: 0.003, v: 0.6, soft: 0.6 }, spread: 0.8 },
  grind: { len: 0.34, modes: [[980, 0.01, 0.2]], burst: { n: 26, span: 0.22, tau: 0.0035, v: 0.8, soft: 0.5 }, grains: { n: 22, span: 0.22, f: [1300, 2700], tau: 0.006, v: 0.4 }, spread: 0.3 },
  scrape: { len: 0.6, modes: [[760, 0.03, 0.12]], burst: { n: 46, span: 0.4, tau: 0.009, v: 0.6, soft: 0.38 }, grains: { n: 18, span: 0.4, f: [900, 2600], tau: 0.01, v: 0.22 }, spread: 0.5 },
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
    if (S.grains) for (let q = 0, { n: m, span, f: [lo, hi], tau, v } = S.grains; q < m; q++) { const j = i0 + Math.round(R() ** 1.6 * span * sr), w = W * lo * (hi / lo) ** R() / sr, u = tau * (0.5 + R()), a = amp * v * (0.2 + 0.8 * R()) * (1 - 0.6 * q / m), L = Math.min(N - j, u * sr * 7); for (let i = 0; i < L; i++) d[j + i] += a * Math.min(1, i * at) * Math.exp(-i / sr / u) * Math.sin(w * i); }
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

// Pętle sterujące: nie słychać ich wprost, tylko otwierają i zamykają inny dźwięk raz na cykl silnika albo obrót koła. `base` to cykle na sekundę.
const PER = 256;
export function gateLoop({ sr, kind, cycles = 24, seed = 5 }) {
  const N = PER * cycles, d = new Float32Array(N), R = rng(seed);
  for (let c = 0; c < cycles; c++) {
    if (kind === 'miss') { if (R() < 0.62) { const v = -(0.55 + 0.45 * R()); for (let i = 0; i < 74; i++) d[c * PER + i] = v * Math.sin(Math.PI * i / 74) ** 0.6; } }         // cylinder nie zapalił: krótka dziura w tym samym miejscu cyklu
    else for (const at of kind === 'knock' ? [0, 0.47] : [0]) { const v = 0.35 + 0.65 * R(), a = Math.round((at + 0.03 * R()) * PER), k = kind === 'knock' ? 11 : 34; for (let i = 0; i < k * 5; i++) d[(c * PER + a + i) % N] += v * Math.min(1, i / 4) * Math.exp(-i / k); }
  }
  return { data: d, base: sr / PER };
}
