// Co słychać w uszkodzonym aucie: przerywający i stukający silnik, para z chłodnicy, zgrzyt skrzyni, luzy zawieszenia, kapeć, luźna blacha, szorowanie dachem.
// Warstwy powstają przy pierwszym uszkodzeniu i zostają, więc sprawne auto nic nie kosztuje, a restart niczego nie dokłada.
import { clamp } from '../noise.js';
import { gateLoop, vary, whineLoop } from './dsp.js';

const SR = 44100, up = (v, from = 0.05) => clamp((v - from) / (1 - from), 0, 1);
// Stan auta w liczbach 0-1: uszkodzenia z jazdy i zużycie części ze złomowiska (spec.worn)
export function ailments(C) {
  const d = C.dmg || {}, w = C.spec?.worn || {}, n = (k) => d[k] || 0, m = (a, b) => Math.max(up(a), (b || 0) * 0.55), heat = C.heat || 0;
  return { miss: clamp(m(n('eng'), w.engine) + 0.6 * clamp((heat - 0.6) / 0.4, 0, 1), 0, 1), knock: m(n('eng'), w.engine), steam: Math.max(clamp((heat - 0.35) / 0.55, 0, 1), n('rad') > 0.5 ? 0.25 : 0), gear: m(n('gear'), w.gearbox), susp: m(n('susp'), w.susp), flat: n('wheel') > 0.5 ? n('wheel') : 0, wheel: n('wheel') > 0.5 ? 0 : up(n('wheel')), body: up(n('body')) };
}

export class Wear {
  // miss: AudioParam głośności silnika, który dziurawi wypadanie zapłonów; shot(rodzaj, głośność, szyna, jasność) gra pojedyncze dźwięki
  constructor(ctx, noise, miss, eng, road, shot) { Object.assign(this, { c: ctx, nb: noise, miss, eng, road, shot }); this.L = null; this.comp = [0, 0, 0, 0]; this.t = 0; }
  make() {
    if (this.L) return this.L; const c = this.c, G = (to, v = 0) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const loop = (data) => { const s = c.createBufferSource(), b = c.createBuffer(1, data.length, SR); b.copyToChannel(data, 0); s.buffer = b; s.loop = true; s.start(); return s; };
    const hush = (type, f, q, to) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = G(to); s.buffer = this.nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(g); s.start(0, Math.random() * 1.5); return { b, g }; };
    const gate = (kind, to) => { const l = gateLoop({ sr: SR, kind }), s = loop(l.data), g = G(to); s.connect(g); return { s, g, base: l.base }; };
    const kb = G(this.eng, 1), knock = hush('bandpass', 2350, 4, kb), fb = G(this.road, 1), flat = hush('lowpass', 210, 1.2, fb), rim = hush('bandpass', 1450, 1.4, fb), w = whineLoop({ sr: SR, harm: [1, 0.7, 0.5, 0.45] }), cog = { s: loop(w.data), g: G(this.eng), base: w.base }; cog.s.connect(cog.g);
    return (this.L = { miss: gate('miss', this.miss), knock: gate('knock', knock.g.gain), flat: gate('flap', flat.g.gain), rim: gate('flap', rim.g.gain), steam: hush('bandpass', 5200, 0.5, this.eng), scrape: hush('bandpass', 1300, 0.7, this.road), cog });
  }
  update(C, gas, live) {
    const now = this.c.currentTime, dt = clamp(now - this.t, 0, 0.1), A = ailments(C), S = (p, v, k = 0.04) => p.setTargetAtTime(v, now, k), v = C.speed || 0; this.t = now;
    const onRoof = live && !(C.on > 0) && C.R && C.R[4] < 0.45 && (C.airTime || 0) < 0.6 ? clamp(v / 14, 0, 1) : 0, sick = live && Object.values(A).some((q) => q > 0);
    if (!this.L && !sick && !onRoof) return this.bumps(C, A, v, live, dt); const L = this.make(), on = live ? 1 : 0, cyc = Math.max(1, C.rpm / 120), low = 1 - 0.55 * clamp(C.rpm / (C.spec.redline || 7000), 0, 1);
    for (const q of [L.miss, L.knock]) S(q.s.playbackRate, cyc / q.base, 0.03);
    S(L.miss.g.gain, on * Math.min(1, A.miss * (0.6 + 0.8 * gas) * low)); S(L.knock.g.gain, on * A.knock ** 1.2 * (0.5 + 0.5 * gas) * 2.4);
    S(L.steam.g.gain, on * A.steam * (0.10 + 0.04 * Math.sin(now * 2.3) * Math.sin(now * 0.7)), 0.15);
    const turn = Math.max(0.2, v / (6.283 * (C.spec.wheelR || 0.31))), roll = on * (C.on > 0 ? 1 : 0) * clamp(v / 9, 0, 1); for (const q of [L.flat, L.rim]) S(q.s.playbackRate, turn / q.base, 0.05);
    S(L.flat.g.gain, roll * (A.flat * 2.2 + A.wheel * 2)); S(L.rim.g.gain, roll * A.flat ** 2 * 0.5);
    S(L.cog.s.playbackRate, Math.max(0.05, v * 19 / L.cog.base), 0.03); S(L.cog.g.gain, on * A.gear * (C.gear > 0 ? 0.085 : 0) * clamp(v / 12, 0, 1) * (0.55 + 0.45 * gas), 0.05);
    S(L.scrape.g.gain, onRoof * (0.28 + 0.16 * Math.random()), 0.03); S(L.scrape.b.frequency, 700 + v * 45 + 500 * Math.random(), 0.05);
    if (live) {
      const s = C.shift > 0; if (s && !this.sh && A.gear > 0.08) this.shot('grind', 0.12 + 0.5 * A.gear * vary(0.3), this.eng, 0.45); this.sh = s;
      if (gas > 0.5 && Math.random() < dt * A.miss * 2.2) this.shot('pop', 0.18 + 0.45 * A.miss * Math.random(), this.eng, 0.2);
    }
    this.bumps(C, A, v, live, dt);
  }
  // nierówności: szybki ruch koła względem auta; w zdrowym aucie ciche dudnięcie, przy luzach stuk metalu, przy pogiętym nadwoziu brzęk blachy
  bumps(C, A, v, live, dt) {
    let hit = 0; (C.wheels || []).forEach((w, i) => { const q = w.comp; if (q === undefined) return; if (dt > 0) hit = Math.max(hit, Math.abs(q - this.comp[i]) / dt); this.comp[i] = q; }); if (!live || v < 2) return;
    const k = clamp((hit - 0.85) / 1.2, 0, 1), now = this.c.currentTime; if (k > 0 && now > (this.next || 0)) { this.next = now + 0.09 + Math.random() * 0.12; this.shot('bump', 0.07 + 0.25 * k, this.road, 0.05); if (A.susp > 0 && Math.random() < 0.4 + A.susp) this.shot('clunk', (0.14 + 0.5 * A.susp) * (0.4 + 0.6 * k), this.road, 0.25 + 0.3 * k); }
    if (A.susp > 0 && Math.random() < dt * A.susp * clamp(v / 12, 0, 1.6) * 2.4) this.shot('clunk', (0.10 + 0.24 * A.susp) * Math.random(), this.road, 0.3);
    if (A.body > 0.15 && Math.random() < dt * A.body * clamp(v / 9, 0, 2) * (3 + 9 * k)) this.shot('tin', (0.05 + 0.2 * A.body) * (0.3 + 0.7 * Math.random()), this.road, 0.35);
  }
}
