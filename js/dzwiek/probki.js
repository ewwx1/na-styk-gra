// Nagrane lub wygenerowane próbki (snd/el/, patrz tools/elevenlabs.mjs) w miejsce syntezy.
// Czego nie ma na liście albo nie da się wczytać, to gra dalej z syntezy.
const at = (f) => new URL(`../../snd/el/${f}`, import.meta.url);
let files = null;
const load = () => (files ||= fetch(at('lista.json')).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

// Próbka dostaje energię i długość syntezy, którą zastępuje, więc miks i zgranie z ruchem zostają, a odmiany są równo głośne.
// Cisza z początku odpada. Nagranie ma ostrzejsze szczyty niż synteza, więc przy tej samej energii mogą wyjść do PEAK razy wyżej:
// bufor jest zmiennoprzecinkowy, szyny ściszają go poniżej jedynki, a na końcu stoi limiter.
const PEAK = 2.5;
const energy = (d, n = d.length) => { let e = 0; for (let i = 0; i < n; i++) e += d[i] * d[i]; return e; };
export function fit(c, buf, peak, power, seconds) {
  const d = buf.getChannelData(0); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); if (m < 1e-4) return null;
  let a = 0; while (Math.abs(d[a]) < m * 0.05) a++; a = Math.max(0, a - Math.round(buf.sampleRate * 0.002));
  const n = Math.min(d.length - a, Math.round(buf.sampleRate * seconds)), out = c.createBuffer(1, n, buf.sampleRate), o = out.getChannelData(0), tail = Math.min(n, Math.round(buf.sampleRate * 0.03));
  for (let i = 0; i < n; i++) o[i] = d[a + i] * Math.min(1, (n - i) / tail);
  let top = 0; for (const v of o) top = Math.max(top, Math.abs(v)); const g = Math.min(Math.sqrt(power / (energy(o) || 1)), (peak * PEAK) / (top || 1)); for (let i = 0; i < n; i++) o[i] *= g;
  return out;
}
export const pilotKey = (t) => 'pilot-' + t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
// pojedyncze nagrania o nazwie zaczynającej się od `prefix` (pilot, meta, kibice): { klucz: AudioBuffer }
export async function singles(c, prefix) {
  const list = await load(), out = {};
  await Promise.all(Object.keys(list).filter((k) => k.startsWith(prefix)).map(async (k) => {
    try { const r = await fetch(at(list[k][0])); if (!r.ok) throw new Error(list[k][0]); out[k] = await c.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('próbka', k, e.message); }
  }));
  return out;
}
// Pętla: brzegi (cisza dołożona przez MP3) odpadają, koniec przenika w początek, a głośność równa się do zadanej (RMS).
export function seamless(c, buf, level) {
  const sr = buf.sampleRate, edge = Math.round(sr * 0.06), F = Math.round(sr * 0.25), d = buf.getChannelData(0).subarray(edge, buf.length - edge), n = d.length - F; if (n < F) return null;
  const out = c.createBuffer(1, n, sr), o = out.getChannelData(0); for (let i = 0; i < n; i++) o[i] = i < F ? d[i] * Math.sqrt(i / F) + d[n + i] * Math.sqrt(1 - i / F) : d[i];
  const e = energy(o); if (e < 1e-6) return null; const g = level / Math.sqrt(e / n); for (let i = 0; i < n; i++) o[i] *= g;
  return out;
}
// pętle z listy („loop-…”) w zadanych głośnościach: { nazwa bez „loop-”: [AudioBuffer] }
export async function loops(c, names, level) {
  const list = await load(), out = {};
  await Promise.all(names.filter((k) => list['loop-' + k]?.length).map(async (k) => {
    try { const got = await Promise.all(list['loop-' + k].map(async (f) => { const r = await fetch(at(f)); if (!r.ok) throw new Error(f); return seamless(c, await c.decodeAudioData(await r.arrayBuffer()), typeof level === 'function' ? level(k) : level); })); if (got.every(Boolean)) out[k] = got; }
    catch (e) { console.warn('pętla', k, e.message); }
  }));
  return out;
}
// podmienia źródło grającej pętli { s, g, f }; nagranie ma już swoją barwę, więc z `open` filtr przestaje ją zmieniać
export function reloop(c, v, buf, open) {
  const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = v.s.playbackRate.value; s.connect(v.f || v.g); if (open && v.f) v.f.type = 'allpass'; s.start(0, Math.random() * buf.duration); v.s.stop(); v.s.disconnect(); v.s = s;
}
// bank: { nazwa: [AudioBuffer] }; podmienia te nazwy, dla których wszystko się wczytało
export async function swap(c, bank) {
  const list = await load();
  await Promise.all(Object.keys(bank).filter((k) => list[k]?.length).map(async (k) => {
    try {
      const old = bank[k]; let peak = 0, sec = 0, power = 0; for (const b of old) { power += energy(b.getChannelData(0)) / old.length; sec = Math.max(sec, b.duration); for (const v of b.getChannelData(0)) peak = Math.max(peak, Math.abs(v)); }
      const got = await Promise.all(list[k].map(async (f) => { const r = await fetch(at(f)); if (!r.ok) throw new Error(f); return fit(c, await c.decodeAudioData(await r.arrayBuffer()), peak, power, sec); }));
      if (got.every(Boolean)) bank[k] = got;
    } catch (e) { console.warn('próbka', k, e.message); }
  }));
}
