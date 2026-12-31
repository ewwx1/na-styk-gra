// Doładowanie: gwizd turbiny, „psst” i trzepot zaworu, wycie trzech rodzajów kompresora.
// Gwizd i wycie liczą się na żywo z obrotów i ciśnienia. Zawór to pojedyncze dźwięki: próbki „bov” i „flutter”
// z snd/el/, a bez nich (testy, strona publiczna) synteza poniżej.
import { clamp } from '../noise.js';
import { TURBOS, SCS } from '../auto/parts.js';
import { bag, rng, vary, whineLoop } from './dsp.js';
import { swap } from './probki.js';

// Kompresor: ile razy wycie jest szybsze od wału, składowe tonu, głośność, szum powietrza [Hz, siła], pulsowanie łopatek [na obrót, głębokość]
export const COMPRESSORS = {
  roots: { ratio: 6, harm: [1, 0.75, 0.45, 0.25], vol: 0.2, air: [700, 0.5], beat: [1.5, 0.45] },   // niskie, grube, pulsujące
  twin: { ratio: 15, harm: [1, 0.7, 0.55, 0.4, 0.3], vol: 0.17, air: [2600, 0.35], beat: [3, 0.15] },   // ostre, „tnące”
  centri: { ratio: 46, harm: [1, 0.2], vol: 0.2, air: [5200, 0.3], beat: null },   // cienki świst rosnący z obrotami
};
// Turbina z danych auta: `size` 0 (mała, wstaje od razu) .. 1 (wielka), dwie turbiny grają lekko rozstrojone
export const turbine = (spec) => ({ size: clamp(((spec.lag || 0.6) - 0.25) / 0.8, 0, 1), two: !!TURBOS[spec.turbo]?.two });
export const whistleHz = (size, w) => (2600 - 1100 * size) + (4200 - 1700 * size) * w;
// duża turbina i rajdowy komputer z anti-lagiem trzepoczą, mniejsze robią „psst”
export const blowKind = (spec) => (turbine(spec).size > 0.55 || spec.hold > 0 ? 'flutter' : 'bov');

const BOV_SR = 44100;
// „psst”: szum, który opada z wysokiego w niski; trzepot: coraz rzadsze i cichsze uderzenia powietrza „stu-tu-tu”
export function blowShot(kind, seed, sr = BOV_SR) {
  const R = rng(seed * 97 + (kind === 'bov' ? 1 : 2)), flut = kind === 'flutter', N = Math.round(sr * (flut ? 0.7 : 0.45)), d = new Float32Array(N);
  let l = 0, b = 0, next = 0, at = -1, gap = 0.042 + R() * 0.012, amp = 1; const top = flut ? 1900 + R() * 500 : 4800 + R() * 900, end = flut ? 800 : 1100;
  for (let i = 0; i < N; i++) {
    const t = i / sr, f = top * (end / top) ** (i / N), w = 2 * Math.sin(Math.PI * Math.min(0.2, f / sr)), q = flut ? 0.45 : 0.8;
    l += w * b; const h = R() * 2 - 1 - l - q * b; b += w * h;
    let env;
    if (flut) { if (t >= next) { at = t; next = t + gap; gap *= 1.12 + R() * 0.05; amp *= 0.86; } const u = t - at; env = amp * Math.min(1, u / 0.004) * Math.exp(-u / 0.014); }
    else env = Math.min(1, t / 0.008) * Math.exp(-t / 0.13);
    d[i] = b * env * Math.min(1, (N - i) / (sr * 0.03));
  }
  let m = 1e-6; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < N; i++) d[i] *= 0.7 / m; return d;
}

export class Boost {
  constructor(ctx, out, noise) {
    this.c = ctx; this.out = out; this.nb = noise; this.T = null; this.K = null; this.kind = null; this.w = 0; this.peak = 0; this.gas = 0; this.gear = 0; this.next = 0; this.t = 0; this.blown = { bov: 0, flutter: 0 }; this.pick = bag();
    this.shots = null;
  }
  // bufory zaworu powstają przy pierwszym aucie z doładowaniem, próbki podmieniają syntezę, gdy się wczytają
  load() {
    if (this.shots) return; const c = this.c; this.shots = {};
    for (const k of ['bov', 'flutter']) this.shots[k] = [1, 2, 3, 4].map((s) => { const d = blowShot(k, s), b = c.createBuffer(1, d.length, BOV_SR); b.copyToChannel(d, 0); return b; });
    swap(c, this.shots);
  }
  noise(type, f, q, to) { const c = this.c, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(to); s.start(0, Math.random() * 1.5); return { s, fl, g }; }
  // gwizd: dwa tony (podstawowy i cichy wyższy), wąski szum wokół nich i szerokie „ssanie”
  makeTurbo() {
    const c = this.c, g = c.createGain(); g.gain.value = 0; g.connect(this.out);
    const osc = (v) => { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = 3000; a.gain.value = v; o.connect(a).connect(g); o.start(); return { o, a }; };
    return (this.T = { g, tone: osc(1), second: osc(0.18), twin: osc(0), hiss: this.noise('bandpass', 4000, 9, this.out), suck: this.noise('bandpass', 900, 0.8, this.out) });
  }
  compressor(sc) {
    if (this.K) { const K = this.K, t = this.c.currentTime; for (const g of [K.tone, K.air.g]) g.gain.setTargetAtTime(0, t, 0.015); K.src.stop(t + 0.12); K.air.s.stop(t + 0.12); K.lfo?.stop(t + 0.12); K.src.onended = () => { K.tone.disconnect(); K.out.disconnect(); }; this.K = null; }
    this.kind = sc; if (!sc) return; const c = this.c, P = COMPRESSORS[sc], L = whineLoop({ sr: BOV_SR, harm: P.harm }), buf = c.createBuffer(1, L.data.length, BOV_SR); buf.copyToChannel(L.data, 0);
    const out = c.createGain(); out.connect(this.out); const src = c.createBufferSource(), tone = c.createGain(); src.buffer = buf; src.loop = true; tone.gain.value = 0; src.connect(tone).connect(out); src.start();
    const air = this.noise('bandpass', P.air[0], 1.4, out); let lfo = null;
    if (P.beat) { lfo = c.createOscillator(); const depth = c.createGain(); depth.gain.value = P.beat[1]; lfo.connect(depth).connect(out.gain); lfo.start(); out.gain.value = 1 - P.beat[1] / 2; }
    this.K = { src, base: L.base, tone, air, lfo, out };
  }
  engine(spec) {
    this.spec = spec; const sc = Object.hasOwn(COMPRESSORS, spec.sc ?? '') ? spec.sc : null; if (sc !== this.kind) this.compressor(sc);
    if (spec.boost || sc) this.load();
  }
  // zawór: inny wariant za każdym razem; `rate` podnosi go dla krótkiego ćwierknięcia kompresora odśrodkowego
  blow(kind, vol, rate = 1) {
    const c = this.c, B = this.shots?.[kind]; if (!B) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = B[this.pick(kind, B.length)]; s.playbackRate.value = rate * vary(0.07); g.gain.value = vol * vary(0.12); s.connect(g).connect(this.out); s.onended = () => g.disconnect(); s.start(); this.blown[kind]++;
  }
  // C: stan z physics.js, rpm: obroty w dźwięku, gas 0-1, live: czy auto ma być słychać
  update(C, rpm, gas, live) {
    const spec = this.spec; if (!spec) return; const t = this.c.currentTime, dt = clamp(t - this.t, 0, 0.1), S = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k); this.t = t;
    const bo = live && spec.boost ? C.boost || 0 : 0, up = C.gear > this.gear && this.gear > 0;
    if (spec.boost || this.T) {
      const T = this.T || (bo > 0.02 ? this.makeTurbo() : null), { size, two } = turbine(spec);
      // wirnik ma bezwładność: rozpędza się szybko, po puszczeniu gazu długo gwiżdże w dół
      const goal = clamp(bo / 1.5, 0, 1) ** 0.7; this.w += (goal - this.w) * (1 - Math.exp(-dt / (goal > this.w ? 0.05 + 0.18 * size : 0.25 + 0.45 * size))); if (!live) this.w = 0;
      if (T) {
        const w = this.w, hz = whistleHz(size, w) * (1 + 0.004 * Math.sin(t * 31) + 0.003 * Math.sin(t * 47)), loud = live ? w ** 1.3 * (0.75 + 0.5 * size) : 0;
        S(T.tone.o.frequency, hz); S(T.second.o.frequency, hz * 2.01); S(T.twin.o.frequency, hz * 1.022); S(T.twin.a.gain, two ? 0.8 : 0);
        S(T.g.gain, 0.085 * loud, 0.05); S(T.hiss.fl.frequency, hz); S(T.hiss.g.gain, 0.55 * loud, 0.05); S(T.suck.fl.frequency, 600 + 1100 * w - 250 * size); S(T.suck.g.gain, live ? 0.16 * size * w * gas : 0, 0.08);
      }
    } else this.w = 0;
    // zawór: po odpuszczeniu gazu i przy zmianie biegu w górę z wciśniętym gazem
    this.peak = Math.max(bo, this.peak * Math.exp(-dt / 0.25));
    const lift = this.gas > 0.6 && gas < 0.3, change = up && gas > 0.5;
    if (live && (lift || change) && this.peak > 0.2 && t >= this.next) { this.blow(blowKind(spec), 0.2 + 0.28 * clamp(this.peak / 1.5, 0, 1)); this.next = t + 0.3; this.peak = 0; if (lift) this.w *= 0.75; }
    else if (live && lift && this.kind === 'centri' && rpm > (spec.redline || 7000) * 0.5 && t >= this.next) { this.blow('bov', 0.12, 1.7); this.next = t + 0.3; }
    this.gas = gas > 0.6 ? gas : gas < 0.3 ? 0 : this.gas; this.gear = C.gear;
    const K = this.K; if (!K) return; const P = COMPRESSORS[this.kind], rev = clamp(rpm / (spec.redline || 7000), 0, 1.2);
    // ustawione ciśnienie słychać: 0,5 bara to wyraźnie ciszej niż pełne
    const set = 0.55 + 0.45 * clamp((spec.psc || 0) / (SCS[this.kind].max || 1), 0, 1), shape = this.kind === 'centri' ? rev ** 2 : 0.35 + 0.65 * rev, on = live ? set * shape * (0.3 + 0.7 * gas) : 0;
    S(K.src.playbackRate, Math.max(0.05, rpm / 60 * P.ratio / K.base), 0.025); S(K.tone.gain, P.vol * on); S(K.air.g.gain, P.air[1] * P.vol * on); S(K.air.fl.frequency, P.air[0] * (0.6 + 0.6 * rev)); if (K.lfo) S(K.lfo.frequency, rpm / 60 * P.beat[0], 0.03);
  }
}
