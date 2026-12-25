// Silnik i nawierzchnia z zapętlonych próbek. Silniki to nagrania prawdziwych aut (web/snd, tools/silniki), nawierzchnie są liczone.
// Bank wczytuje się raz dla danego nagrania i zostaje w pamięci.
import { engineLoop, rpmPoints, surfaceLoop, whineLoop } from './dsp.js';
import { clamp } from '../noise.js';

// Stała częstotliwość banku: liczy się podczas ładowania, zanim przeglądarka pozwoli utworzyć AudioContext
export const SR = 44100;
// nagranie wskazuje silnik (`snd`), a gdy go nie poda, liczba cylindrów
const REC = new Set(['r4', 'delta', 'w2', 'r5', 'r6', 'v8', 'v10', 'v12']), BY = { 4: 'r4', 5: 'r5', 6: 'r6', 8: 'v8', 10: 'v10', 12: 'v12' };
// synteza zapasowa, gdy nagrania nie da się pobrać: rezonanse wydechu [Hz, dobroć, siła]; `rough` to nierówność cylindrów
const VOICE = {
  4: { rough: 0.5, modes: [[92, 3, 0.7], [215, 4, 0.9], [460, 5, 1.4], [980, 5, 1.8], [2150, 4, 1.7], [3900, 3, 1.0]] },
  5: { rough: 0.38, modes: [[84, 3, 0.8], [190, 4, 1.0], [405, 5, 1.5], [870, 5, 1.8], [1900, 4, 1.6], [3500, 3, 0.9]] },
  6: { rough: 0.18, modes: [[74, 3, 0.8], [168, 4, 1.0], [350, 5, 1.4], [760, 5, 1.7], [1650, 4, 1.5], [3100, 3, 0.8]] },
  8: { rough: 0.42, modes: [[62, 3, 1.0], [140, 4, 1.2], [300, 5, 1.5], [640, 5, 1.6], [1400, 4, 1.3], [2700, 3, 0.7]] },
  10: { rough: 0.3, modes: [[58, 3, 1.0], [150, 4, 1.2], [330, 5, 1.5], [720, 5, 1.6], [1500, 4, 1.4], [2900, 3, 0.8]] },
  12: { rough: 0.12, modes: [[70, 3, 0.7], [180, 4, 1.0], [420, 5, 1.4], [950, 5, 1.8], [2100, 4, 1.7], [3900, 3, 1.0]] },
};
const SURF = {
  gravel: { grains: 240, fLo: 450, fHi: 2600, decay: 0.005, bed: 0.8, bedHz: 170, vol: 1 },
  snow: { grains: 130, fLo: 260, fHi: 1000, decay: 0.009, bed: 0.9, bedHz: 130, vol: 0.75 },
  sand: { grains: 70, fLo: 700, fHi: 3400, decay: 0.012, bed: 0.55, bedHz: 420, vol: 0.8 },
  ice: { grains: 40, fLo: 900, fHi: 2800, decay: 0.004, bed: 0.6, bedHz: 260, vol: 0.35 },
  grass: { grains: 90, fLo: 220, fHi: 1100, decay: 0.008, bed: 0.9, bedHz: 120, vol: 0.9 },
};
// wydech: seryjny, sportowy, rajdowy, przelot, boczny -> [góra pasma w dB, głośność, środek w dB, dławienie góry w Hz]
const EXH = [[-3, 0.86, 0, 3200], [1, 1, 2, 7000], [3, 1.14, 3.5, 14000], [6, 1.24, 1, 20000], [4, 1.3, 6, 20000]];
// kompresor: ile razy wycie jest szybsze od wału, głośność
const SC = { roots: [8, 0.16], twin: [11, 0.12], centri: [32, 0.07] };

const banks = new Map(), pending = new Map(); let surfs = null, surfJob = null;
export const stats = { built: 0, synth: 0 };   // ile banków wczytano i ile zastąpiła synteza, do testów
export const bankKey = (s) => (REC.has(s.snd) ? s.snd : BY[s.cyl] || 'r4');
export const hasBank = (s) => banks.has(bankKey(s));
const tick = () => new Promise((f) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); f(); }; c.port2.postMessage(0); });

// Plik ma wszystkie pętle jedna za drugą; json podaje ich początek, długość, obroty i czy to jazda pod gazem.
async function recorded(name) {
  const at = (f) => new URL(`../../snd/${name}.${f}`, import.meta.url), get = async (f) => { const r = await fetch(at(f)); if (!r.ok) throw new Error(`${f} ${r.status}`); return r; };
  const [m, raw] = await Promise.all([get('json').then((r) => r.json()), get('wav').then((r) => r.arrayBuffer())]), q = new Int16Array(raw, 44);   // WAV 16 bit mono, nagłówek ma 44 bajty
  return m.loops.map(([a, n, base, load]) => { const data = new Float32Array(n); for (let i = 0; i < n; i++) data[i] = q[a + i] / 32768; return { load, base, sr: m.sr, data }; });
}
// po jednej pętli na raz, żeby ładowanie i grafika nie stawały
async function synth(spec) {
  const V = VOICE[spec.cyl] || VOICE[4], out = [], P = rpmPoints(spec.idle, spec.redline); stats.synth++;
  for (let i = 0; i < P.length; i++) for (const load of [0, 1]) { await tick(); out.push({ load, sr: SR, ...engineLoop({ sr: SR, rpm: P[i], cyl: spec.cyl, load, ...V, seed: 40 + i }) }); } return out;
}
export function buildBank(spec) {
  const key = bankKey(spec); if (banks.has(key)) return Promise.resolve(banks.get(key)); if (pending.has(key)) return pending.get(key);
  const job = (async () => {
    stats.built++; let out; try { out = await recorded(key); } catch (e) { console.warn('Nagranie silnika niedostępne, gra synteza:', e.message); out = await synth(spec); }
    banks.set(key, out); pending.delete(key); return out;
  })(); pending.set(key, job); return job;
}
export function buildSurfaces() {
  return (surfJob ||= (async () => { const o = {}; for (const k in SURF) { await tick(); o[k] = surfaceLoop({ sr: SR, ...SURF[k] }); } return (surfs = o); })());
}

export const toBuffer = (c, data, sr = SR) => { const b = c.createBuffer(1, data.length, sr); b.copyToChannel(data, 0); return b; };

export class CarAudio {
  // wymaga gotowych nawierzchni (buildSurfaces)
  constructor(ctx, engineOut, surfaceOut) {
    this.c = ctx; this.key = ''; this.eng = null; this.whine = null;
    this.shelf = ctx.createBiquadFilter(); this.shelf.type = 'highshelf'; this.shelf.frequency.value = 1100; this.vol = ctx.createGain(); this.mid = ctx.createBiquadFilter(); this.mid.type = 'peaking'; this.mid.frequency.value = 420; this.mid.Q.value = 0.8; this.muf = ctx.createBiquadFilter(); this.muf.type = 'lowpass'; this.muf.Q.value = 0.4; this.shelf.connect(this.mid).connect(this.muf).connect(this.vol).connect(engineOut);
    const n = this.nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.engineOut = engineOut; this.sf = {}; for (const k in surfs) { const v = this.sf[k] = this.loop(surfs[k], surfaceOut, true); v.s.start(); }
  }
  loop(data, out, filt, sr = SR) {
    const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = toBuffer(c, data, sr); s.loop = true; g.gain.value = 0; let f = null;
    if (filt) { f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2000; s.connect(f).connect(g); } else s.connect(g);
    g.connect(out); return { s, g, f };
  }
  // strzały w wydechu po odpuszczeniu gazu
  pop(vol, at = 0) { const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; f.type = 'lowpass'; f.frequency.value = 500 + Math.random() * 900; f.Q.value = 2.5; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05 + Math.random() * 0.05); s.connect(f).connect(g).connect(this.engineOut); s.onended = () => g.disconnect(); s.start(t, Math.random() * 1.8, 0.12); }
  burst(n, vol) { let at = 0.05; for (let i = 0; i < n; i++) { this.pop(vol * (0.5 + 0.7 * Math.random()), at); at += 0.04 + Math.random() * 0.13; } }
  // uderzenie kłów przy zmianie biegu
  knock(vol) { const c = this.c, t = c.currentTime; for (const [f, d, v] of [[310, 0.05, 1], [860, 0.03, 0.5], [2150, 0.018, 0.35]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.8, t + d); g.gain.setValueAtTime(vol * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(this.engineOut); o.onended = () => g.disconnect(); o.start(t); o.stop(t + d + 0.01); } }
  drop(v) { const t = this.c.currentTime; v.g.gain.setTargetAtTime(0, t, 0.015); v.s.onended = () => v.g.disconnect(); v.s.stop(t + 0.12); }
  // Ten sam silnik gra dalej bez przerwy, więc restart niczego nie tworzy
  engine(spec) {
    const [db, vol, mid, cut] = EXH[spec.exh | 0] || EXH[0], t = this.c.currentTime; this.spec = spec; this.mid.gain.setTargetAtTime(mid, t, 0.02); this.muf.frequency.setTargetAtTime(cut, t, 0.02);
    if (!spec.intake !== !this.air) { if (this.air) this.drop(this.air); this.air = null; if (spec.intake) { this.air = this.loop(this.nb.getChannelData(0), this.engineOut, true, this.c.sampleRate); this.air.f.type = 'bandpass'; this.air.f.Q.value = 1.6; this.air.s.start(); } }
    if (!spec.gbx !== !this.cog) { if (this.cog) this.drop(this.cog); this.cog = null; if (spec.gbx) { const L = whineLoop({ sr: SR, harm: [1, 0.35, 0.1] }); this.cog = this.loop(L.data, this.engineOut); this.cog.base = L.base; this.cog.s.start(); } } this.shelf.gain.setTargetAtTime(db, t, 0.02); this.vol.gain.setTargetAtTime(vol, t, 0.02);
    const sc = Object.hasOwn(SC, spec.sc ?? '') ? spec.sc : null; if (sc !== (this.sc ?? null)) { if (this.whine) this.drop(this.whine); this.whine = null; this.sc = sc; if (sc) { const L = whineLoop({ sr: SR }); this.whine = this.loop(L.data, this.engineOut); this.whine.base = L.base; this.whine.s.start(); } }
    const key = bankKey(spec), bank = banks.get(key); if (key === this.key || !bank) return; this.key = key;
    if (this.eng) this.eng.forEach((v) => this.drop(v));
    const t0 = t + 0.02;   // wspólny start: fazy pętli zostają zgodne, więc przenikanie jest liniowe
    this.eng = bank.map((L) => { const v = this.loop(L.data, this.shelf, false, L.sr); v.base = L.base; v.load = L.load; v.s.playbackRate.value = spec.idle / L.base; v.s.start(t0); return v; });
    this.pts = this.eng.filter((v) => !v.load).map((v) => v.base);
  }
  // C: stan z physics.js, th: gaz 0-1 w dźwięku, live: czy auto ma być słychać
  update(C, th, live) {
    const t = this.c.currentTime, S = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k), E = this.eng;
    if (E) {
      const P = this.pts, n = P.length, top = P[n - 1], r = clamp(C.rpm * (1 + (C.spin || 0) * 0.05), P[0] * 0.7, top * 1.25), gas = C.shift > 0 ? 0 : clamp(th, 0, 1);
      let j = 0; while (j < n - 2 && r > P[j + 1]) j++;
      const w = clamp(Math.log(r / P[j]) / Math.log(P[j + 1] / P[j]), 0, 1), level = live ? 0.7 + 0.7 * Math.pow(r / top, 0.7) : 0;
      E.forEach((v, i) => { const a = i >> 1, rp = a === j ? 1 - w : a === j + 1 ? w : 0; S(v.s.playbackRate, r / v.base, 0.025); S(v.g.gain, rp * (v.load ? gas : 1 - gas) * level, 0.03); });
      const x = clamp(r / top, 0, 1), fire = r / 120 * (this.spec.cyl || 4);
      if (this.air) { S(this.air.f.frequency, clamp(fire * 1.9, 120, 2600), 0.03); S(this.air.g.gain, live ? this.spec.intake * 9 * gas * gas * x : 0, 0.04); } // ryk powietrza wciąganego przez dolot
      if (this.cog) { S(this.cog.s.playbackRate, Math.max(0.05, C.speed * 26 / this.cog.base), 0.03); S(this.cog.g.gain, live && C.gear > 0 ? 0.1 * clamp(C.speed / 14, 0, 1) * (0.5 + 0.5 * gas) : 0, 0.05); } // proste zęby skrzyni wyją z prędkością auta
      if (live) { const s = C.shift > 0; if (s && !this.sh && this.spec.gbx) this.knock(0.5); this.sh = s; const g = clamp(th, 0, 1); if (this.gas > 0.7 && g < 0.25 && r > top * 0.55 && (this.spec.pops || this.spec.exh > 2)) this.burst(this.spec.pops ? 7 : 3, this.spec.pops ? 0.7 : 0.4); this.gas = g < 0.25 ? 0 : Math.max(this.gas || 0, g); }
      if (this.whine) { const [ratio, vol] = SC[this.sc]; S(this.whine.s.playbackRate, r / 60 * ratio / this.whine.base, 0.025); S(this.whine.g.gain, live ? vol * x * (0.25 + 0.75 * gas) : 0, 0.04); }
    }
    // udział każdej nawierzchni to ułamek kół, które na niej stoją; koło w powietrzu i w wodzie nie toczy
    const W = C.track.winter, A = C.track.desert, part = { gravel: 0, snow: 0, sand: 0, ice: 0, grass: 0 }; if (live && C.on > 0) for (const q of C.wheels) if (q.on && q.surf !== 2) part[q.surf === 1 ? 'ice' : W ? 'snow' : q.surf === 3 ? (A ? 'sand' : 'grass') : 'gravel'] += q.surf === 3 && W ? 0.32 : 0.25;
    const v = C.speed, roll = Math.pow(clamp(v / 38, 0, 1), 0.8), sl = clamp((C.slip - 0.2) * 1.25, 0, 1) * clamp(v / 6, 0, 1);
    for (const k in this.sf) { const q = this.sf[k]; S(q.g.gain, part[k] * SURF[k].vol * (0.45 * roll + 0.55 * sl), 0.06); S(q.f.frequency, 500 + v * 45 + sl * 2200, 0.06); S(q.s.playbackRate, 0.85 + v / 150 + sl * 0.12, 0.08); }
    this.part = part;
  }
}
