// Dźwięk w całości syntezowany. Szyny: silnik, nawierzchnia, uderzenia, interfejs -> suma -> limiter.
import { clamp } from '../noise.js';
import { bag, impactShot, pace, vary } from './dsp.js';
import { loops, pilotKey, reloop, singles, swap } from './probki.js';
import { CarAudio, SR, buildBank, buildSurfaces, hasBank, bankKey, toBuffer } from './car-audio.js';

const BUS = { eng: 0.5, road: 0.75, hit: 0.62, ui: 0.6 };
// Suwaki gracza, 0-100. `fx` to uderzenia na trasie i warsztat. Ucho słyszy głośność w skali decybeli, więc wzmocnienie to kwadrat suwaka: 50% to -12 dB.
export const VOLUMES = { all: 100, eng: 100, road: 100, fx: 100, ui: 100, pil: 100 };
export const volumes = (o) => Object.fromEntries(Object.entries(VOLUMES).map(([k, v]) => { const n = o?.[k]; return [k, Number.isFinite(n) ? Math.round(clamp(n, 0, 100)) : v]; }));
const AMBIENT = ['forest', 'winter', 'desert', 'city', 'garage'];
const DUCK = 0.53;                                   // -5,5 dB, gdy mówi pilot
const SHOTS = { post: 6, tree: 6, rock: 5, land: 5, pebble: 10, metal: 6, crunch: 5, glass: 4, scrape: 5, bump: 6, clunk: 8, tin: 8, grind: 5 };   // ile wariantów
let shots = null, shotJob = null;
const buildShots = () => (shotJob ||= (async () => { const o = {}, rest = pace(); for (const k in SHOTS) { o[k] = []; for (let i = 0; i < SHOTS[k]; i++) { o[k].push(impactShot({ sr: SR, kind: k, seed: i + 1 })); await rest(); } } return (shots = o); })());

export class Sound {
  constructor() { this.on = true; this.voice = true; this.ok = false; this.quiet = this.hidden = false; this.last = {}; this.pick = bag(); this.vol = volumes(); }

  // Liczy banki silników, nawierzchnie i uderzenia. Wołane podczas ładowania, bez AudioContext.
  async prepare(specs) { await buildSurfaces(); await buildShots(); for (const s of specs) if (s.idle && s.redline) await buildBank(s); this.attach(); }

  unlock() {
    if (this.ok) { this.c.resume?.(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try { this.c = new A(); } catch { return; } const c = this.c, G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    // limiter to bezpiecznik; za nim miękkie obcięcie, bo krótki trzask wyprzedza jego atak
    const lim = this.lim = c.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 3; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.12;
    const clip = this.out = c.createWaveShaper(), half = c.createGain(), N = 4097, cv = new Float32Array(N); for (let i = 0; i < N; i++) { const x = (i / (N - 1) * 2 - 1) * 2, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18)); } clip.curve = cv; half.gain.value = 0.5;
    this.m = G(this.level(), lim); lim.connect(half).connect(clip).connect(c.destination);
    this.duckG = G(1, this.m); this.eng = G(this.bus('eng'), this.duckG); this.road = G(this.bus('road'), this.duckG); this.hit = G(this.bus('hit'), this.m); this.ui = G(this.bus('ui'), this.m); this.fx = G(this.bus('fx'), this.m); this.shop = G(1, this.fx); const idle = c.createConstantSource(); idle.offset.value = 0; for (const b of [this.eng, this.road, this.hit, this.ui, this.shop]) idle.connect(b); idle.start();   // Chrome nie przesuwa suwaka na szynie, na której nic nie gra, więc następny dźwięk leciałby po staremu
    // fx: warsztat bez pogłosu, shop: z pogłosem
    const n = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.6 + w * 0.4; d[i] = b * 1.4; }
    this.pil = G(this.gain('pil'), this.m); this.calls = {}; this.spoken = []; singles(c, 'pilot-').then((o) => { this.calls = o; }); this.fxs = {}; singles(c, 'fx-').then((o) => { this.fxs = o; });
    this.wind = this.noise('bandpass', 380, 0.5, this.road); this.wet = this.noise('lowpass', 900, 0.3, this.road); this.ok = true;
    // nagrane wiatr i bród w miejsce szumu; tło miejsca gra cicho pod spodem (poza garażem z suwakiem drogi, w garażu z warsztatem)
    loops(c, ['wind'], 0.04).then((o) => { if (o.wind) reloop(c, this.wind, o.wind[0], true); }); loops(c, ['ford'], 0.17).then((o) => { if (o.ford) reloop(c, this.wet, o.ford[0], true); });
    this.amb = {}; loops(c, AMBIENT.map((k) => 'amb-' + k), 0.1).then((o) => { for (const k of AMBIENT) if (o['amb-' + k]) { const v = this.amb[k] = this.noise('allpass', 1000, 0.5, k === 'garage' ? this.fx : this.road); reloop(c, v, o['amb-' + k][0]); } }); this.attach();
  }
  // Hala: krótki pogłos betonowych ścian na narzędziach i silniku, tylko w garażu. Odpowiedź to gasnący szum z kilkoma pierwszymi odbiciami.
  hall(on) {
    if (!this.ok || !on === !this.inHall) return; const c = this.c, t = c.currentTime; this.inHall = on;
    if (!this.verb) {
      const sr = c.sampleRate, N = Math.round(sr * 0.85), b = c.createBuffer(2, N, sr), v = this.verb = c.createConvolver(), g = this.wetG = c.createGain(); for (let h = 0; h < 2; h++) { const d = b.getChannelData(h); let lp = 0; for (let i = 0; i < N; i++) { const s = i / sr; lp += (Math.random() * 2 - 1 - lp) * (0.12 + 0.5 * Math.exp(-s / 0.09)); d[i] = s < 0.012 ? 0 : lp * Math.exp(-s / 0.17); } for (const [s, a] of [[0.013, 0.8], [0.021, 0.6], [0.034, 0.5], [0.047, 0.35]]) d[Math.round((s + h * 0.0017) * sr)] += a; }
      v.buffer = b; g.gain.value = 0; v.connect(g).connect(this.m); this.send = c.createGain(); this.send.gain.value = this.gain('fx'); this.shop.connect(this.send).connect(v);
    }
    if (on) this.eng.connect(this.verb); else this.eng.disconnect(this.verb);   // na trasie pogłos nic nie liczy
    this.wetG.gain.setTargetAtTime(on ? 0.3 : 0, t, 0.05);
  }
  noise(type, f, q, out) { const c = this.c, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(out); s.start(0, Math.random() * 1.5); return { s, fl, g }; }

  // łączy to, co już policzone, z grafem; można wołać wielokrotnie
  attach() {
    if (!this.ok || !shots) return; const c = this.c; this.car ||= new CarAudio(c, this.eng, this.road, (k, v, out, b) => this.shot(k, v, out, b));
    if (!this.sb) { this.sb = {}; for (const k in shots) this.sb[k] = shots[k].map((d) => toBuffer(c, d)); swap(c, this.sb); } if (this.spec && hasBank(this.spec)) this.car.engine(this.spec);
  }
  // Nigdy nie liczy banku w miejscu: brakujący powstaje w porcjach, a do tego czasu gra poprzedni silnik.
  engine(spec) { if (!spec?.idle || !spec.redline) return; this.spec = spec; if (hasBank(spec)) this.attach(); else buildBank(spec).then(() => { if (this.spec && bankKey(this.spec) === bankKey(spec)) this.attach(); }); }

  update(C, mode, mute) {
    if (!this.ok) return; const c = this.c, t = c.currentTime, S = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k), live = !mute && (mode === 'race' || mode === 'count' || mode === 'finish'), v = C.speed;
    if (mute !== this.quiet) { this.quiet = mute; if (mute) this.hush(); this.gate(); }
    const th = mode === 'race' ? C.throttle : mode === 'count' ? C.revs || 0 : 0.1; this.car?.update(C, th, live);
    const place = !live ? null : C.track.city ? 'city' : C.track.winter ? 'winter' : C.track.desert ? 'desert' : 'forest'; for (const k in this.amb) S(this.amb[k].g.gain, k === 'garage' ? (mode === 'garage' && this.inHall && !mute ? 0.35 : 0) : k === place ? 0.2 : 0, 0.5);
    S(this.wind.g.gain, live ? (clamp((v - 14) / 60, 0, 1) * (0.12 + 0.07 * (C.dmg?.body || 0)) + (C.air ? 0.05 : 0)) * (C.track.desert ? 1.5 : 1) * (0.85 + 0.3 * Math.sin(t * 0.8 + 2 * Math.sin(t * 0.31))) : 0); S(this.wet.g.gain, live && C.wet ? clamp(v / 20, 0, 1) * 0.9 : 0, 0.03);
    // kamyki o podwozie: tylko szuter, od 12 m/s, średnio najwyżej 2-3 na sekundę
    const dt = clamp(t - (this.t0 ?? t), 0, 0.1), part = (this.car?.part.gravel || 0) + (this.car?.part.wet || 0) * 0.4 + (this.car?.part.sand || 0) * 0.3; this.t0 = t; if (live && mode === 'race' && part && v > 12 && Math.random() < dt * part * Math.min(2.6, 0.5 + (v - 12) * 0.08 + C.slip)) this.shot('pebble', 0.1 + 0.3 * Math.random() ** 2, this.hit, 0.3);
  }

  // Siła 0-1 pochodzi z fizyki. Lądowanie zgłasza się osobno dla każdego koła, więc bliskie powtórki łączą się w jedno.
  // Mocne uderzenie składa się z kilku dźwięków: trafienie, zgniatana blacha, szkło i części, które spadają chwilę później. dmg: uszkodzenia auta, im bardziej pogięte, tym więcej brzęku.
  impact(kind, f, dmg) {
    if (!this.ok || !this.sb) return; const t = this.c.currentTime, L = this.last[kind]; f = clamp(f, 0, 1); if (L && t - L.t < 0.15 && f < L.f * 1.3) return; this.last[kind] = { t, f };
    const hard = kind === 'car' || kind === 'tree' || kind === 'rock', H = this.hit, B = dmg?.body || 0, base = kind === 'car' ? 'metal' : kind;
    if (hard && f < 0.14) return this.shot('scrape', 0.18 + 1.6 * f, H, 0.2);   // otarcie
    this.shot(base, { post: 0.45, tree: 1, rock: 0.95, land: 0.85, metal: 0.9 }[base] * (0.25 + 0.75 * f), H, f);
    const later = () => 0.12 + Math.random() * 0.55, loose = (n, v) => { for (let i = 0; i < n; i++) this.shot('tin', v * (0.3 + 0.7 * Math.random()), H, 0.4, later()); };
    if (hard) { if (f > 0.28) this.shot('crunch', 0.95 * (f - 0.2), H, 0.25 + 0.5 * f, 0.008 + Math.random() * 0.03); if (f > 0.55 && Math.random() < 0.35 + f * 0.6) this.shot('glass', 0.18 + 0.34 * (f - 0.5), H, 0.9, 0.03 + Math.random() * 0.07); loose(Math.round(Math.max(0, f - 0.3) * 6 + B * 3 * f), 0.12 + 0.22 * f); }
    if (kind === 'land') { if (f > 0.55 || (dmg?.susp || 0) > 0.2) this.shot('clunk', 0.25 * f + 0.45 * (dmg?.susp || 0) * f, H, 0.3, 0.02); loose(Math.round(B * 4 * f), 0.14); }
    if (kind === 'post' && f > 0.4) this.shot('scrape', 0.25 * f, H, 0.3, 0.03);
  }
  // jeden dźwięk: odmiana bez powtórki, inna wysokość i głośność za każdym razem
  shot(kind, vol, out, bright, wait = 0) {
    if (!this.sb) return; const c = this.c, B = this.sb[kind], s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain();
    s.buffer = B[this.pick(kind, B.length)]; s.playbackRate.value = vary(0.08); l.type = 'lowpass'; l.frequency.value = (2500 + bright * 9000) * vary(0.15); g.gain.value = vol * vary(0.15); s.connect(l).connect(g).connect(out); s.onended = () => g.disconnect(); s.start(wait ? c.currentTime + wait : 0);
  }
  tone(f, d, vol = 0.2, type = 'square', f2 = f, at = 0) { if (!this.ok || !this.on) return; const c = this.c, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g).connect(this.ui); o.start(t); o.stop(t + d + 0.02); }
  // stuknięcie w garażu
  thump(f) { if (!this.ok) return; this.tone(110, 0.22, 0.6 * f, 'sine', 38); const c = this.c, s = c.createBufferSource(), g = c.createGain(), l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 600 + f * 2600; s.buffer = this.nb; g.gain.setValueAtTime(0.75 * f, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.26); s.connect(l).connect(g).connect(this.ui); s.start(0, Math.random(), 0.3); }
  // nagranie jednorazowe (meta, kibice); bez pliku zwraca false
  fire(k, vol) { const b = this.fxs?.['fx-' + k]; if (!b || !this.ok || !this.on) return false; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g).connect(this.ui); s.onended = () => g.disconnect(); s.start(); return true; }
  // komunikat tylko z nagrania (odliczanie, meta): bez pliku pilot milczy, bo sygnały i tak grają
  announce(t) { const b = this.calls?.[pilotKey(t)]; if (b && this.voice && this.on && !this.quiet) this.call(b); }
  horn() { if (this.fire('horn', 0.6)) return; for (const [f, d] of [[392, 0], [494, 0.01], [587, 0.02]]) this.tone(f, 0.7, 0.1, 'sawtooth', f * 0.99, d); }

  // wyciszenie, pauza i ukryta karta gaszą sumę, więc żadna warstwa nie zostaje
  level() { return this.on && (!this.quiet || this.trial) && !this.hidden ? 0.8 * this.gain('all') : 0; }
  gain(k) { return (this.vol[k] / 100) ** 2; }
  bus(k) { return { ...BUS, fx: BUS.ui }[k] * this.gain(k === 'hit' ? 'fx' : k); }
  setVol(v) {
    this.vol = volumes(v); if (!this.ok) return; const t = this.c.currentTime; for (const k of ['eng', 'road', 'hit', 'ui', 'fx']) this[k].gain.setTargetAtTime(this.bus(k), t, 0.03); this.pil.gain.setTargetAtTime(this.gain('pil'), t, 0.03); this.send?.gain.setTargetAtTime(this.gain('fx'), t, 0.03); this.gate();
  }
  // Próbka po puszczeniu suwaka. W pauzie suma jest zamknięta, więc otwiera się tylko na czas próbki; pętle auta mają wtedy zero.
  sample(k, spec) {
    if (!this.ok || !this.on) return; if (!this.spec) this.engine(spec); if (k === 'pil') return this.say('Lewy trzy');
    this.trial = true; this.gate(); clearTimeout(this.tr); this.tr = setTimeout(() => { this.trial = false; this.gate(); }, 1100);
    const c = this.c, t = c.currentTime + 0.03, play = (b, out, v) => { if (!b) return; this.sam?.stop(t); const s = this.sam = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.06); g.gain.setValueAtTime(v, t + 0.6); g.gain.linearRampToValueAtTime(0, t + 0.85); s.connect(g).connect(out); s.start(t); s.stop(t + 0.9); s.onended = () => g.disconnect(); };
    if (k === 'eng' || k === 'all') { const L = (this.car?.eng || []).filter((v) => v.load); play(L[L.length >> 1]?.s.buffer, this.eng, 0.8); } if (k === 'road') play(this.car?.sf.gravel?.[0].s.buffer, this.road, 0.6);
    if (k === 'fx') this.impact('car', 0.6); if (k === 'ui' || k === 'all') this.tone(620, 0.16, 0.12, 'triangle', undefined, 0.05);
  }
  gate() { if (this.ok) this.m.gain.setTargetAtTime(this.level(), this.c.currentTime, 0.02); }
  hush() { this.talk = null; this.quietCalls(); this.duck(false); try { speechSynthesis.cancel(); } catch {} }
  setOn(v) { this.on = v; if (!v) this.hush(); this.gate(); }
  hide(v) { this.hidden = v; if (v) this.hush(); this.gate(); }
  duck(v) { if (!this.ok) return; clearTimeout(this.dk); this.duckG.gain.setTargetAtTime(v ? DUCK : 1, this.c.currentTime, v ? 0.027 : 0.1); if (v) this.dk = setTimeout(() => this.duck(false), 4000); }   // zegar na wypadek zgubionego onend
  quietCalls() { for (const s of this.spoken || []) { s.onended = null; try { s.stop(); } catch {} } this.spoken = []; this.until = 0; }
  // Komunikat z nagrania: kolejne czekają na swoją kolej, a zaległość dłuższa niż sekunda jest porzucana na rzecz nowego.
  call(b) {
    const c = this.c; if (this.until - c.currentTime > 1) this.quietCalls(); const s = c.createBufferSource(), at = Math.max(c.currentTime, this.until || 0); s.buffer = b; s.connect(this.pil); this.until = at + b.duration; this.spoken.push(s);
    this.duck(true); s.onended = () => { s.disconnect(); this.spoken = this.spoken.filter((q) => q !== s); if (!this.spoken.length) this.duck(false); }; s.start(at);
  }
  say(t) {
    if (!this.voice || !this.on) return; const b = this.calls?.[pilotKey(t)]; if (b) { if (!this.quiet) this.call(b); return; }
    try {
      const S = speechSynthesis; this.pl ||= S.getVoices().find((v) => /^pl/i.test(v.lang)); if (!this.pl) return; if (S.speaking && S.pending) S.cancel(); const u = new SpeechSynthesisUtterance(t); u.voice = this.pl; u.lang = 'pl-PL'; u.rate = 1.35; u.volume = this.gain('all') * this.gain('pil'); if (!u.volume) return;
      this.talk = u; u.onstart = () => { if (this.on && !this.quiet) this.duck(true); }; u.onend = u.onerror = () => { if (this.talk === u) { this.talk = null; this.duck(false); } }; S.speak(u);
    } catch {}
  }
}
