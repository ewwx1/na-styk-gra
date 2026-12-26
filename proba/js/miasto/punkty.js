// Prawdziwe punkty z mapy: drzewa, latarnie, ławki, przejścia, sygnalizatory i przystanki przypięte do ulic gry. Bez grafiki, działa też w Node.
import { BENCHES, BOX, CROSSINGS, LAMPS, SIGNALS, STOPS, TREES } from './dane.js';

// komórki 64 m wierszami: liczba punktów, potem pary bajtów co 0,25 m; zwraca x, z świata gry
export function unpack(s) {
  const B = typeof Buffer === 'undefined' ? Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) : Buffer.from(s, 'base64'), nx = Math.ceil((BOX[2] - BOX[0]) / 64), out = []; let i = 0;
  for (let c = 0; i < B.length; c++) { const n = B[i] | (B[i + 1] << 8); i += 2; for (let k = 0; k < n; k++, i += 2) out.push([-(BOX[0] + (c % nx) * 64 + B[i] / 4), BOX[1] + Math.floor(c / nx) * 64 + B[i + 1] / 4]); } return out;
}
// siatka zajętych miejsc, żeby nic nie stało na sobie
export class Taken {
  constructor(s = 8) { this.s = s; this.m = new Map(); }
  add(x, z, r = 0) { const k = Math.floor(x / this.s) + ',' + Math.floor(z / this.s), l = this.m.get(k); l ? l.push([x, z, r]) : this.m.set(k, [[x, z, r]]); }
  hit(x, z, d) { const n = Math.ceil((d + 6) / this.s), a = Math.floor(x / this.s), b = Math.floor(z / this.s); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const p of this.m.get(a + i + ',' + (b + j)) || []) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < (d + p[2]) ** 2) return true; return false; }
}
// gra ma ulice o stałej szerokości, więc punkt, który wypadł na jezdni, przesuwa się na jej skraj
export function curb(T, x, z, e0) {
  let e = T.edgeAt(x, z); if (e < -2.5) return null; for (let i = 0; i < 4 && e < e0; i++) { const gx = T.edgeAt(x + 1, z) - T.edgeAt(x - 1, z), gz = T.edgeAt(x, z + 1) - T.edgeAt(x, z - 1), l = Math.hypot(gx, gz); if (l < 0.3) return null; x += (gx / l) * (e0 - e + 0.05); z += (gz / l) * (e0 - e + 0.05); e = T.edgeAt(x, z); } return e >= e0 - 0.2 ? [x, z] : null;
}
export function points(T) {
  const W = (L) => L.map((p) => [-p[0] / 10, p[1] / 10, ...p.slice(2)]), G = new Map(); for (const r of T.roads) if (!r.S.deck && r.S.k !== 's' && r.S.n !== 'Podjazd') for (let q = r.a + 3; q < r.b - 3; q++) { const k = Math.floor(T.x[q] / 12) + ',' + Math.floor(T.z[q] / 12); (G.get(k) || G.set(k, []).get(k)).push(q); }
  const snap = (x, z) => { let bd = 1e9, b = -1; const a = Math.floor(x / 12), c = Math.floor(z / 12); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of G.get(a + i + ',' + (c + j)) || []) { const d = (T.x[q] - x) ** 2 + (T.z[q] - z) ** 2; if (d < bd) { bd = d; b = q; } } return b >= 0 && Math.sqrt(bd) < T.w[b] + 1 && !T.hov[b] ? b : -1; };
  // przejście, które przez uproszczone rogi wypada w samym skrzyżowaniu, cofa się do 9 m w głąb ulicy
  const back = (q) => { const r = T.roads[T.sid[q]]; if (T.eo[q] >= 3) return q; for (let d = 1; d < 10; d++) for (const s of [1, -1]) { const o = q + s * d; if (o > r.a + 3 && o < r.b - 4 && T.eo[o] >= 3) return o; } return -1; };
  const cross = [], lit = [], put = (L, q, m) => { if (L.some((o) => T.sid[o] === T.sid[q] && Math.abs(o - q) < m)) return; L.push(q); };
  const C = W(CROSSINGS).map(([x, z, f]) => { const q = snap(x, z); return q < 0 ? null : [back(q), f]; }).filter((c) => c && c[0] >= 0); for (const [q, f] of C) if (f & 2) { put(lit, q, 8); put(cross, q, 8); } for (const [q, f] of C) if (f === 1) put(cross, q, 8);
  for (const [x, z] of W(SIGNALS)) { const q = snap(x, z), o = q < 0 ? -1 : back(q); if (o >= 0) put(lit, o, 25); }
  return { cross, lit, trees: unpack(TREES), lamps: unpack(LAMPS), benches: unpack(BENCHES), stops: W(STOPS) };
}
