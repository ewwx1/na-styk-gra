// Mapa miasta rysowana raz do obrazka: rzeka, zieleń, ulice, szutry i mosty.
import { RIVER, RIVER_W } from './plan.js';
export function normMap(T, k = 0.5) {
  const W = Math.ceil((T.maxX - T.minX) * k), H = Math.ceil((T.maxZ - T.minZ) * k), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), at = (X, Z) => [(T.maxX - X) * k, (T.maxZ - Z) * k];   // północ u góry, wschód po prawej
  x.fillStyle = '#23272c'; x.fillRect(0, 0, W, H); const D = 8, im = x.getImageData(0, 0, W, H); for (let j = 0; j < H; j += D) for (let i = 0; i < W; i += D) { const u = T.urbanAt(T.maxX - (i + D / 2) / k, T.maxZ - (j + D / 2) / k); if (u > 0.12) continue; for (let b = j; b < Math.min(H, j + D); b++) for (let a = i; a < Math.min(W, i + D); a++) { const o = (b * W + a) * 4; im.data[o] = 30; im.data[o + 1] = 52; im.data[o + 2] = 41; } } x.putImageData(im, 0, 0);
  const line = (P, w, c) => { x.beginPath(); P.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.lineWidth = w; x.strokeStyle = c; x.stroke(); }; x.lineJoin = 'round'; x.lineCap = 'round'; line(RIVER.map(([e, n]) => at(-e, n)), RIVER_W * 2 * k, '#1d4a66');
  const R = [...T.roads].sort((a, b) => (a.S.deck ? 1 : 0) - (b.S.deck ? 1 : 0) || (a.S.k === 's' ? -1 : 0)), P = R.map((r) => { const o = []; for (let q = r.a; q < r.b; q += 5) o.push(at(T.x[q], T.z[q])); o.push(at(T.x[r.b - 1], T.z[r.b - 1])); return o; });
  R.forEach((r, i) => line(P[i], r.S.w * k + 7, '#14161a')); R.forEach((r, i) => line(P[i], Math.max(4, r.S.w * k) + (r.S.k === 's' ? 0 : 1), r.S.k === 's' ? '#c99a5b' : r.S.k === 'b' ? '#a9a39a' : '#d9dbdc')); for (const p of T.plazas) { const [a, b] = at(p.x, p.z); x.beginPath(); x.arc(a, b, p.r * k, 0, 7); x.fillStyle = '#d9dbdc'; x.fill(); if (p.i > 3) { x.beginPath(); x.arc(a, b, p.i * k, 0, 7); x.fillStyle = '#23402f'; x.fill(); } }
  return { cv, k, at };
}
