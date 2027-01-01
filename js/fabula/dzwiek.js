// Dźwięk trybu fabularnego: kwestie, silnik Niebieskiej, warsztat i tło. Kształt ust liczy się z nagrania i tekstu.
const BASE = new URL('../../snd/el/', import.meta.url);
const VIS = [['sz', 'CH'], ['cz', 'CH'], ['rz', 'CH'], ['dz', 'SS'], ['ch', 'KK']], ONE = {};
for (const [s, v] of [['aą', 'aa'], ['eę', 'E'], ['iyj', 'I'], ['o', 'O'], ['uół', 'U'], ['pbm', 'PP'], ['fw', 'FF'], ['szcśźć', 'SS'], ['ż', 'CH'], ['td', 'DD'], ['kgh', 'KK'], ['nlń', 'nn'], ['r', 'RR']]) for (const c of s) ONE[c] ||= v;
ONE.s = ONE.z = ONE.c = 'SS';
export function mouths(text, data, rate, fps = 30) {
  const hop = Math.max(1, Math.round(rate / fps)), env = []; for (let i = 0; i < data.length; i += hop) { let s = 0; const n = Math.min(hop, data.length - i); for (let k = 0; k < n; k++) s += data[i + k] ** 2; env.push(Math.sqrt(s / n)); }
  const loud = [...env].sort((a, b) => a - b)[Math.floor(env.length * 0.92)] || 1, ph = [], t = text.toLowerCase();
  for (let i = 0; i < t.length;) { const d = VIS.find(([s]) => t.startsWith(s, i)); if (d) { ph.push(d[1]); i += 2; } else { if (ONE[t[i]]) ph.push(ONE[t[i]]); i++; } }
  const voiced = env.reduce((a, e, i) => (e > loud * 0.12 ? (a.push(i), a) : a), []), out = env.map(() => [null, 0]);
  voiced.forEach((f, j) => { out[f] = [ph[Math.min(ph.length - 1, Math.floor((j / voiced.length) * ph.length))], Math.min(1, env[f] / loud) ** 0.7]; });
  return out;
}

// Zmierzona głośność nagrań (LUFS). Kwestie wyrównujemy do jednego poziomu, z niewielkim zapasem na krzyk i szept.
export const LUFS = { b1: -16.2, b2: -16.5, b3: -14.2, b4: -18, b5: -22.8, l1: -13, l2: -12.6, l3: -15.2, l4: -12.7, l5: -15.9, m1: -20.8, r1: -19.1, r2: -17.1, r3: -18.7, r4: -16.7, 'v6-jazda': -15.5, 'v6-rozruch': -16.6, 'v6-rusza': -15.9 };
export const SHIFT = { b3: 3.5, r2: 1.5, r4: 1, b5: -2.5, l3: -2, m1: -2, b4: -1 }, SPEECH = -27, ENGINE = -29;
// barwa: głosy bez dudnienia, z odrobiną wyrazistości, której brakuje w nagraniach Leny
const TONE = { l: [110, 5], b: [80, 2], m: [130, 4] };
const db = (x) => 10 ** (x / 20);

export class Voice {
  constructor(snd) {
    this.snd = snd; snd.unlock(); this.ctx = snd.c; this.buf = new Map(); this.live = new Set();
    // wszystko idzie przez sumę gry: suwak głośności, limiter i wyciszenie ukrytej karty działają tak samo jak w jeździe
    if (this.ctx) { this.master = this.ctx.createGain(); this.master.connect(snd.m); this.fx = this.ctx.createGain(); this.fx.connect(snd.fx); this.ctx.resume?.(); }
  }
  async load(name) {
    if (!this.ctx) return null; if (!this.buf.has(name)) this.buf.set(name, fetch(new URL(name + '.mp3', BASE)).then((r) => (r.ok ? r.arrayBuffer() : null)).then((a) => a && this.ctx.decodeAudioData(a)).catch(() => null));
    return this.buf.get(name);
  }
  chain({ radio, gain = 1, loop = false, rate = 1, id = '' } = {}, buffer) {
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), engine = id.startsWith('v6'), I = LUFS[id]; src.buffer = buffer; src.loop = loop; src.playbackRate.value = rate; let n = src;
    const lv = this.snd.gain(engine ? 'eng' : I ? 'pil' : 'all') || 0, base = I === undefined ? 1 : db((engine ? ENGINE : SPEECH + (SHIFT[id] || 0)) - I) * lv; g.gain.value = gain * base;
    const eq = (type, f, q, dB = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = dB; n.connect(b); n = b; };
    if (radio) { eq('highpass', 330, 0.7); eq('lowpass', 3300, 0.7); eq('peaking', 1700, 0.9, 4); const sh = c.createWaveShaper(); sh.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i / 256 - 1) * 1.5) / 1.5); sh.oversample = '2x'; n.connect(sh); n = sh; }
    else if (I !== undefined && !engine) { const [hp, up] = TONE[id.replace('pw-', '')[0]] || TONE.b; eq('highpass', hp, 0.7); eq('highshelf', 2600, 0.7, up); }
    n.connect(g); g.connect(I === undefined ? this.fx : this.master); this.live.add(src); src.onended = () => { this.live.delete(src); g.disconnect(); }; return { src, g, base };
  }
  async play(name, o = {}) { const b = await this.load(name); if (!b || this.dead) return null; const h = this.chain({ ...o, id: name.startsWith('fabula/') ? name.slice(7) : '' }, b); h.src.start(); h.buffer = b; h.length = b.duration / (o.rate || 1); return h; }
  // `to` jest względem poziomu, z jakim dźwięk ruszył (gain = 1)
  fade(h, to, sec) { if (!h) return; const g = h.g.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to * h.base, t + sec); if (!to) h.src.stop(t + sec + 0.05); }
  rate(h, to, sec) { if (!h) return; const r = h.src.playbackRate, t = this.ctx.currentTime; r.cancelScheduledValues(t); r.setValueAtTime(r.value, t); r.linearRampToValueAtTime(to, t + sec); }
  // krótkie dźwięki z szumu i tonu: stuknięcie w dach, ołówek, szum radia
  noise(sec, { lo = 100, hi = 5000, gain = 0.2, decay = 0, at = 0 } = {}) {
    const c = this.ctx; if (!c) return; const n = Math.ceil(sec * c.sampleRate), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (decay ? Math.exp(-i / c.sampleRate / decay) : Math.min(1, i / 500, (n - i) / 500));
    const hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain(), s = c.createBufferSource(); hp.type = 'highpass'; hp.frequency.value = lo; lp.type = 'lowpass'; lp.frequency.value = hi; g.gain.value = gain; s.buffer = b; s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.fx); this.live.add(s); s.onended = () => { this.live.delete(s); g.disconnect(); }; s.start(c.currentTime + at);
  }
  tone(f, f2, sec, gain) { const c = this.ctx; if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + sec * 0.5); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + sec); o.connect(g); g.connect(this.fx); o.start(t); o.stop(t + sec + 0.03); }
  knock() { this.tone(190, 95, 0.22, 0.6); this.noise(0.08, { lo: 300, hi: 2600, gain: 0.3, decay: 0.015 }); }
  // uderzenie nadwozia: składanka z gry (blacha, szkło, luźne części) i głuche uderzenie pod spodem; k od 0 do 1
  crash(kind, k) { this.snd.impact?.(kind === 'metal' ? 'car' : kind, k, { body: 0.9, susp: 0.8 }); this.n = (this.n || 0) + 1; this.play('heavy-' + (1 + this.n % 2), { gain: 0.7 * k }); if (k > 0.5) this.play('crunch-' + (1 + this.n % 3), { gain: 0.6 * k }); this.tone(85, 32, 0.5, 1.0 * k); this.noise(0.3, { lo: 40, hi: 900, gain: 0.8 * k, decay: 0.07 }); }
  stop() { this.dead = true; for (const s of this.live) { try { s.stop(); } catch {} } this.live.clear(); this.master?.disconnect(); this.fx?.disconnect(); }
}
