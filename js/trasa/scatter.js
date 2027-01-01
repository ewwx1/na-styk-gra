// Rozmieszczenie drzew i skał. Czysta logika: te same pozycje widzi grafika i kolizje.
import { rng, vnoise, smooth, hash2 } from '../noise.js';

// typy: 0 sosna, 1 świerk, 2 brzoza, 3 dąb, 4 krzak, 5 głaz
export function scatter(T) {
  const out = [[], [], [], [], [], []], P = {};
  const W = T.winter, seed = T.map.seed;
  const put = (t, x, z, sc, d) => T.yard?.(x, z, t < 4 ? 1.8 : 0) || out[t].push({ t, x, z, y: T.heightAt(x, z), sc, r: hash2(x * 7, z * 7, 3) * 6.283, d, v: hash2(x * 13, z * 11, 9) });
  if (T.desert) return arid(T, out, put);
  const CELL = 4.4;
  for (let gz = T.minZ + 4; gz < T.maxZ - 4; gz += CELL) for (let gx = T.minX + 4; gx < T.maxX - 4; gx += CELL) {
    const rd = T.roughDist(gx, gz);
    if (rd > 1e4) {   // las w tle, poza zasięgiem trasy
      const ix = Math.round(gx / CELL), iz = Math.round(gz / CELL), q = hash2(ix, iz, seed + 2); if (q > (W ? 0.12 : 0.17)) continue;
      const x = gx + (hash2(ix, iz, seed) - 0.5) * 4, z = gz + (hash2(ix, iz, seed + 1) - 0.5) * 4, m = vnoise(x / 60, z / 60, seed + 40), k = hash2(ix, iz, seed + 3);
      if (vnoise(x / 90, z / 90, seed + 21) > 0.42) continue; put(W ? (k < 0.88 ? 1 : 2) : m > 0.1 ? (k < 0.6 ? 0 : 1) : k < 0.35 ? 1 : k < 0.6 ? 0 : k < 0.8 ? 2 : 3, x, z, 0.8 + hash2(ix, iz, 77) * 0.5, 999); continue;
    }
    const ix = Math.round(gx / CELL), iz = Math.round(gz / CELL);
    const r1 = hash2(ix, iz, seed), r2 = hash2(ix, iz, seed + 1), r3 = hash2(ix, iz, seed + 2), r4 = hash2(ix, iz, seed + 3);
    const x = gx + (r1 - 0.5) * CELL * 0.95, z = gz + (r2 - 0.5) * CELL * 0.95;
    const p = T.project(x, z, P);
    if (p.i < 0) continue;
    const e = Math.abs(p.d) - p.w;
    if (p.s < -30 && Math.abs(p.d) < 9) continue;
    if (p.surf === 1 && Math.abs(p.d) < 44 + vnoise(x / 20, z / 20, 4) * 7) continue;
    const clear = vnoise(x / 46, z / 46, seed + 20) * 0.5 + 0.5;               // polany
    const narrow = p.w < 3.3 ? 1 : 0;
    const gap = narrow ? 1.8 : 3.6 + clear * 3.4;
    if (e < gap) continue;
    let dens = (narrow ? 0.62 : 0.17 + 0.42 * smooth(0.32, 0.72, 1 - clear)) * (e < 9 ? 0.6 : 1);
    if (rd > 45) dens = 0.3;
    if (rd > 85) dens = 0.24;
    if (p.s < 60 && e < 14) dens *= 0.3;
    if (p.s > T.finishS - 30 && e < 16) dens *= 0.25;
    if (r3 > dens) {
      if (r3 > 0.965 && e < 60) put(5, x, z, 0.5 + r4 * 1.1, e);
      else if (r3 > 0.86 && e < 42 && !W) put(4, x, z, 0.7 + r4 * 0.7, e);
      continue;
    }
    const mix = vnoise(x / 60, z / 60, seed + 40);
    let t;
    if (W) t = r4 < 0.8 ? 1 : 2;
    else t = mix > 0.2 ? (r4 < 0.62 ? 0 : 1) : mix > -0.25 ? (r4 < 0.42 ? 1 : r4 < 0.72 ? 0 : 3) : r4 < 0.42 ? 2 : r4 < 0.8 ? 3 : 0;
    if (narrow && t === 1 && e < 3.4) t = W ? 2 : 0;                              // rozłożyste świerki odsuń od przecinki
    put(t, x, z, 0.78 + hash2(ix, iz, 77) * 0.55, e);
  }
  return out;
}

// pustynia: kaktusy, akacje w dolinach, suche krzaki i głazy; poza zasięgiem drogi zostają tylko pojedyncze sylwetki
function arid(T, out, put) {
  const P = {}, C = 7.5, seed = T.map.seed, rocky = T.map.land === 'kanion';
  for (let gz = T.minZ + 4; gz < T.maxZ - 4; gz += C) for (let gx = T.minX + 4; gx < T.maxX - 4; gx += C) {
    const ix = Math.round(gx / C), iz = Math.round(gz / C), r3 = hash2(ix, iz, seed + 2); if (r3 > 0.36) continue;
    const x = gx + (hash2(ix, iz, seed) - 0.5) * C, z = gz + (hash2(ix, iz, seed + 1) - 0.5) * C, rd = T.roughDist(x, z), r4 = hash2(ix, iz, seed + 3); if (rd > 90) { if (r3 < 0.013) { const t = vnoise(x / 70, z / 70, seed + 40) > 0.3 ? 3 : 0; put(t, x, z, 0.75 + r4 * 0.45, 999); } continue; }
    const p = T.project(x, z, P); if (p.i < 0) continue;
    const e = Math.abs(p.d) - p.w, green = vnoise(x / 70, z / 70, seed + 40), slope = Math.hypot(T.heightAt(x + 2, z) - T.heightAt(x - 2, z), T.heightAt(x, z + 2) - T.heightAt(x, z - 2)) / 4;
    if (e < 4 || (p.s < 60 && e < 14) || (p.s > T.finishS - 30 && e < 16)) continue;
    if (slope > 0.55) continue;
    if (r3 < (rocky ? 0.035 : 0.012)) put(5, x, z, 0.6 + r4 * r4 * (rocky ? 2.6 : 1.6), e);
    else if (r3 < (rocky ? 0.085 : 0.03) && e > 5.5) put(0, x, z, 0.62 + r4 * 0.55, e);
    else if (green > 0.25 && r3 < 0.13 && e > 8) put(3, x, z, 0.72 + r4 * 0.4, e);
    else if (green > (rocky ? -0.35 : -0.05) && r3 < 0.32) put(4, x, z, 0.55 + r4 * 0.75, e);
  }
  return out;
}

const HARD = [[0.24, 9], [0.26, 9], [0.16, 9], [0.36, 9], null, [0.75, 0.9]];
export function buildWorld(T, lists) {
  const C = 8, map = new Map(), all = [];
  const key = (a, b) => a * 73856093 ^ b * 19349663;
  const add = (o) => { const k = key(Math.floor(o.x / C), Math.floor(o.z / C)); let l = map.get(k); if (!l) map.set(k, (l = [])); l.push(o); all.push(o); };
  lists.forEach((l, t) => { const h = HARD[t]; if (h) for (const o of l) if (o.d < 40) add({ x: o.x, z: o.z, y: o.y, r: h[0] * o.sc, h: t === 5 ? h[1] * o.sc : h[1], hard: t === 2 ? 0.8 : 1, kind: t === 5 ? 'rock' : 'tree' }); });
  return {
    all, add,
    near(x, z, fn) {
      const cx = Math.floor(x / C), cz = Math.floor(z / C);
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const l = map.get(key(cx + a, cz + b)); if (l) for (const o of l) { const dx = o.x - x, dz = o.z - z; if (dx * dx + dz * dz < 25) fn(o); } }
    },
  };
}
