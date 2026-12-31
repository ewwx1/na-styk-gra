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

export class Voice {
  constructor(snd) {
    this.snd = snd; snd.unlock(); this.ctx = snd.c; this.buf = new Map(); this.live = new Set();
    if (this.ctx) { this.master = this.ctx.createGain(); this.master.gain.value = snd.on ? snd.vol?.all ?? 1 : 0; this.master.connect(this.ctx.destination); this.ctx.resume?.(); }
  }
  async load(name) {
    if (!this.ctx) return null; if (!this.buf.has(name)) this.buf.set(name, fetch(new URL(name + '.mp3', BASE)).then((r) => (r.ok ? r.arrayBuffer() : null)).then((a) => a && this.ctx.decodeAudioData(a)).catch(() => null));
    return this.buf.get(name);
  }
  // radio: pasmo telefonu i lekkie przesterowanie
  chain({ radio, gain = 1, loop = false, rate = 1 } = {}, buffer) {
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(); src.buffer = buffer; src.loop = loop; src.playbackRate.value = rate; g.gain.value = gain; let n = src;
    if (radio) { const hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), sh = c.createWaveShaper(); hp.type = 'highpass'; hp.frequency.value = 420; lp.type = 'lowpass'; lp.frequency.value = 2900; sh.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6) * 0.8); n.connect(hp); hp.connect(lp); lp.connect(sh); n = sh; }
    n.connect(g); g.connect(this.master); this.live.add(src); src.onended = () => this.live.delete(src); return { src, g };
  }
  async play(name, o = {}) { const b = await this.load(name); if (!b || this.dead) return null; const h = this.chain(o, b); h.src.start(); h.buffer = b; h.length = b.duration / (o.rate || 1); return h; }
  fade(h, to, sec) { if (!h) return; const g = h.g.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + sec); if (!to) h.src.stop(t + sec + 0.05); }
  // krótkie dźwięki z szumu i tonu: stuknięcie w dach, ołówek, szum radia
  noise(sec, { lo = 100, hi = 5000, gain = 0.2, decay = 0, at = 0 } = {}) {
    const c = this.ctx; if (!c) return; const n = Math.ceil(sec * c.sampleRate), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (decay ? Math.exp(-i / c.sampleRate / decay) : Math.min(1, i / 500, (n - i) / 500));
    const hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain(), s = c.createBufferSource(); hp.type = 'highpass'; hp.frequency.value = lo; lp.type = 'lowpass'; lp.frequency.value = hi; g.gain.value = gain; s.buffer = b; s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.master); this.live.add(s); s.onended = () => this.live.delete(s); s.start(c.currentTime + at);
  }
  knock() { const c = this.ctx; if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(95, t + 0.1); g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.25); this.noise(0.08, { lo: 300, hi: 2600, gain: 0.35, decay: 0.015 }); }
  stop() { this.dead = true; for (const s of this.live) { try { s.stop(); } catch {} } this.live.clear(); this.master?.disconnect(); }
}
