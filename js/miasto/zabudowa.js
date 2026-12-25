// Rozmieszczenie miasta: kamienice przy ulicach, wieżowce, drzewa, latarnie, zaparkowane auta i ściany do zderzeń.
// Czysta logika: te same bryły widzi grafika i fizyka.
import { hash2, lerp, smooth, vnoise } from '../noise.js';
import { buildWorld } from '../trasa/scatter.js';
import { NODES } from './plan.js';
import { riverAt, toX, toZ, urban } from './siec.js';

// styl elewacji: 0 kamienica, 1 socrealizm, 2 blok, 3 szkło, 4 pałac, 5 mur bez okien, 6 cegła
const PAL = { 0: ['#d9c7a3', '#c9b08a', '#d8cdb8', '#b9a58c', '#c7b7a2', '#a99a86', '#d2b793', '#bfb3a0'], 1: ['#cfc6b3', '#c4b9a3', '#d6cfbf'], 2: ['#c9c7c0', '#b4b6b5', '#d3cbb8', '#a9b2b8', '#c4b39a'], 3: ['#6f8794', '#5b7280', '#7c8f94', '#4e6470', '#8b979a'], 4: ['#cdbd9c'], 5: ['#9c988f'], 6: ['#9a5b43', '#8a4f3c', '#a5674a', '#7d4a3a'], old: ['#d8a25a', '#c9784f', '#d9c08a', '#b7a06a', '#c78f78', '#9fae8e', '#d6b48f', '#c25f47'] };

const boxAxes = (b) => { const c = Math.cos(b.a), s = Math.sin(b.a); return [[c, -s], [s, c]]; };       // szerokość wzdłuż pierwszej osi, głębokość wzdłuż drugiej
export const corners = (b, m = 0) => { const [u, v] = boxAxes(b), hw = b.w / 2 + m, hd = b.d / 2 + m; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [b.x + u[0] * hw * i + v[0] * hd * j, b.z + u[1] * hw * i + v[1] * hd * j]); };
function clash(a, b, m = -0.35) {
  const A = corners(a, m / 2), B = corners(b, m / 2); for (const [x, z] of [...boxAxes(a), ...boxAxes(b)]) { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of A) { const q = p[0] * x + p[1] * z; a0 = Math.min(a0, q); a1 = Math.max(a1, q); } for (const p of B) { const q = p[0] * x + p[1] * z; b0 = Math.min(b0, q); b1 = Math.max(b1, q); } if (a1 <= b0 || b1 <= a0) return false; } return true;
}

// Budynki, po których poznaje się miasto. Bryły własne, uproszczone. [wschód, północ, szer., gł., wys., styl, kolor, obrót, podstawa]
const TOWERS = [
  [-760, -330, 34, 34, 150, 3, '#6c8490', 0.2, 0, 'iglica'], [-690, 40, 26, 40, 122, 3, '#8fa1a8', 0.1, 0, 'zagiel'], [-880, 190, 36, 30, 118, 3, '#54707c', 0.12], [-905, -40, 32, 32, 104, 3, '#7d8a8d', 0.05], [-745, 190, 30, 30, 96, 3, '#5d7683', 0.2],
  [-1110, 90, 38, 34, 138, 3, '#4d6876', 0.05], [-1290, 110, 34, 34, 126, 3, '#74868c', 0], [-1120, -80, 34, 40, 108, 3, '#879699', 0.06], [-1270, -120, 36, 36, 92, 3, '#5a7482', 0.1], [-600, -330, 30, 30, 98, 3, '#6f7f86', 0.25], [-860, -330, 34, 26, 84, 3, '#8a959a', 0.2], [-300, 130, 26, 26, 66, 3, '#70838a', 0.25], [-1040, 220, 30, 30, 84, 3, '#5f7a84', 0.02],
];

export function layout(T) {
  const B = [], hash = new Map(), G = 40, hk = (a, b) => a * 4096 + b, near = (b, f) => { const cx = Math.floor((b.x - T.minX) / G), cz = Math.floor((b.z - T.minZ) / G), R = 2; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (const q of hash.get(hk(cx + i, cz + j)) || []) if (f(q)) return true; return false; };
  const decks = []; for (const r of T.decks) for (let q = r.a; q < r.b; q += 5) decks.push([T.x[q], T.z[q], T.w[q]]);
  const put = (b, mar = 4.3, force) => {
    if (!force) {
      const n1 = Math.max(2, Math.ceil(b.w / 6)), n2 = Math.max(2, Math.ceil(b.d / 6)), [u, v] = boxAxes(b); let lo = 1e9, hi = -1e9;
      for (let i = 0; i <= n1; i++) for (let j = 0; j <= n2; j++) { const p = (i / n1 - 0.5) * b.w, q = (j / n2 - 0.5) * b.d, X = b.x + u[0] * p + v[0] * q, Z = b.z + u[1] * p + v[1] * q; if (T.edgeAt(X, Z) < mar || X < T.minX + 30 || X > T.maxX - 30 || Z < T.minZ + 30 || Z > T.maxZ - 30) return null; const y = T.groundAt(X, Z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      if (lo < 2.4 || hi - lo > 7) return null; const R = Math.hypot(b.w, b.d) / 2; if (decks.some(([x, z, w]) => Math.hypot(x - b.x, z - b.z) < w + R + 2)) return null; if (near(b, (q) => clash(b, q))) return null; b.y = b.y ?? hi; b.y0 = lo;
    } else { b.y = b.y ?? T.groundAt(b.x, b.z); b.y0 = b.y; }
    b.i = B.length; B.push(b); const k = hk(Math.floor((b.x - T.minX) / G), Math.floor((b.z - T.minZ) / G)); if (!hash.has(k)) hash.set(k, []); hash.get(k).push(b); return b;
  };
  const pick = (L, r) => L[Math.floor(r * 0.9999 * L.length)];

  // --- punkty orientacyjne ---
  const at = (e, n, w, d, h, st, col, a = 0, y0 = 0, x = {}) => { const X = toX(e), Z = toZ(n), g = T.groundAt(X, Z); return put({ x: X, z: Z, w, d, h, st, col, a, y: g + y0, seed: Math.abs(e * 7 + n * 3) % 97, mark: 1, ...x }, 0, true); };
  { const e = -590, n = 28, a = 0.24, c = Math.cos(a), s = Math.sin(a), P = (u, v, w, d, h, y0, x) => at(e + u * c - v * s, n + u * s + v * c, w, d, h, 4, '#cdbd9c', a, y0, x);       // pałac: schodkowa wieża z iglicą i czterema skrzydłami
    P(0, 0, 44, 40, 34, 0); P(0, 0, 27, 27, 72, 34); P(0, 0, 19, 19, 22, 106); P(0, 0, 11, 11, 13, 128); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P(u * 24, v * 22, 15, 15, 40, 0); P(u * 11.5, v * 11.5, 5, 5, 9, 106); } P(35, 0, 26, 24, 18, 0); P(-35, 0, 26, 24, 18, 0); P(0, 0, 2.2, 2.2, 34, 141, { spike: 1 }); }
  for (const [e, n, w, d, h, st, col, a, y0 = 0, kind] of TOWERS) { const X = toX(e), Z = toZ(n); let ok = null; for (let t = 0; t < 26 && !ok; t++) { const q = t * 2.4, R = t * 4.2; ok = put({ x: X + Math.cos(q) * R, z: Z + Math.sin(q) * R, w, d, h, st, col, a, seed: (h * 13) % 97, mark: 1, kind }, 7); } if (ok) { const o = ok; if (kind === 'iglica') { put({ x: o.x, z: o.z, w: w * 0.66, d: d * 0.66, h: 40, st, col, a, y: o.y + h, seed: 4, mark: 1 }, 0, true); put({ x: o.x, z: o.z, w: 1.8, d: 1.8, h: 62, st: 5, col: '#c9ccd0', a, y: o.y + h + 40, spike: 1, mark: 1 }, 0, true); } else put({ x: o.x, z: o.z, w: w * 0.62, d: d * 0.62, h: 7, st: 5, col: '#6a6f73', a, y: o.y + h, mark: 1 }, 0, true); o.d0 = 1; } }

  // --- pierzeje: domy ustawione jeden przy drugim wzdłuż ulic ---
  T.roads.forEach((r, ri) => {
    if (r.S.deck || r.S.k === 's' || r.S.n === 'Podjazd') return; for (const side of [-1, 1]) {
      let s = r.a + 4, k = 0; while (s < r.b - 6) {
        k++; const h1 = hash2(k, ri * 2 + (side > 0 ? 1 : 0), 7), h2 = hash2(k, ri, 8 + side), h3 = hash2(k, ri, 31 + side), e = -T.x[Math.round(s)], n = T.z[Math.round(s)], zone = zoneOf(e, n), Z = ZONE[zone]; if (!Z) { s += 8; continue; }
        const w = lerp(...Z.w, h1), d = lerp(...Z.d, h2), q = T.pointAt(Math.min(r.b - 2, s + w / 2), side * (r.S.w / 2 + 5.2 + d / 2), {});
        const st = pick(Z.st, h3), H = lerp(...(st === 3 ? [30, 62] : Z.h), hash2(k, ri, 55 + side)), floors = Math.round(H / 3.4); const b = put({ x: q.x, z: q.z, w: w + 0.3, d, h: floors * 3.4 + 1.4, st, col: pick(zone === 'stare' ? PAL.old : PAL[st], hash2(k, ri, 77 + side)), a: side > 0 ? q.h - Math.PI / 2 : q.h + Math.PI / 2, seed: Math.floor(h1 * 97), roof: Z.roof && st !== 3 ? 1 : 0, shop: st < 2 && h2 > 0.25 ? 1 : 0 });
        s += b ? w : 3.5;
      } } });
  // --- wnętrza kwartałów: dalszy plan, żeby za pierzeją nie było pustki ---
  for (let z = T.minZ + 50; z < T.maxZ - 50; z += 31) for (let x = T.minX + 50; x < T.maxX - 50; x += 31) {
    const i = Math.round(x / 31), j = Math.round(z / 31), r = hash2(i, j, 91); if (r > 0.62 || !urban(-x, z)) continue; const X = x + (hash2(i, j, 92) - 0.5) * 14, Q = z + (hash2(i, j, 93) - 0.5) * 14, e = -X, zone = zoneOf(e, Q); if (!ZONE[zone] || zone === 'stare') continue; const tall = zone === 'centrum' || zone === 'wola'; const st = r < 0.1 && tall ? 3 : r < 0.45 ? 2 : 1, b = { x: X, z: Q, w: lerp(16, 34, hash2(i, j, 94)), d: 13 + 6 * hash2(i, j, 95), h: Math.round(lerp(...(st === 3 ? [38, 78] : tall ? [24, 48] : [14, 30]), hash2(i, j, 96)) / 3.4) * 3.4 + 1.4, st, col: pick(PAL[st], hash2(i, j, 97)), a: 0.28 + (r < 0.3 ? Math.PI / 2 : 0), seed: Math.floor(r * 157) }; put(b, 19);
  }

  // --- stadion, garaż, kolumna, palma i pylony rysuje widok; tu są tylko ich obrysy ---
  const spot = (e, n) => { const x = toX(e), z = toZ(n); return { x, z, y: T.groundAt(x, z) }; };
  const marks = { stadion: { ...spot(860, 545), r: 74 }, palma: spot(...NODES.palma), kolumna: spot(...NODES.zamk) }, pd = T.pointAt(T.startS, 0, {}), gx = pd.x - Math.sin(pd.h) * 15.5, gz = pd.z - Math.cos(pd.h) * 15.5; marks.garaz = { x: gx, z: gz, h: pd.h, y: T.groundAt(pd.x, pd.z), w: 17, d: 12 };

  // --- drzewa ---
  const lists = [[], [], [], [], [], []], add = (t, x, z, sc, d) => lists[t].push({ t, x, z, y: T.groundAt(x, z), sc, r: hash2(x * 7, z * 7, 3) * 6.283, d, v: hash2(x * 13, z * 11, 9) }), inB = (x, z, m) => near({ x, z }, (b) => { const dx = x - b.x, dz = z - b.z, [u, v] = boxAxes(b); return Math.abs(dx * u[0] + dz * u[1]) < b.w / 2 + m && Math.abs(dx * v[0] + dz * v[1]) < b.d / 2 + m; }), S = marks.stadion, clearOf = (x, z, m) => Math.hypot(x - S.x, z - S.z) > S.r + m && Math.hypot(x - gx, z - gz) > 17 && !decks.some(([a, b, w]) => Math.abs(a - x) < w + m && Math.abs(b - z) < w + m);
  const C = 5.4; for (let z = T.minZ + 5; z < T.maxZ - 5; z += C) for (let x = T.minX + 5; x < T.maxX - 5; x += C) {
    const i = Math.round(x / C), j = Math.round(z / C), r = hash2(i, j, 21); if (r > 0.42) continue; const X = x + (hash2(i, j, 22) - 0.5) * 4.6, Z = z + (hash2(i, j, 23) - 0.5) * 4.6; if (T.urbanAt(X, Z) > 0.35) continue; const e = T.edgeAt(X, Z), o = T.idxAt(X, Z), dirt = o >= 0 && T.surf[o] === 0, gap = dirt ? 2.4 + 2.4 * (vnoise(X / 40, Z / 40, 5) * 0.5 + 0.5) : 5; if (e < gap) continue; const E = -X, y = T.groundAt(X, Z); if (y < 0.9) continue;
    const wood = smooth(1310, 1420, E) * (riverAt(E, Z) > 0 ? 1 : 0), park = wood < 0.5 && !(riverAt(E, Z) > 0 && riverAt(E, Z) < 300), glade = vnoise(X / 55, Z / 55, 40), r2 = hash2(i, j, 24); let dens = wood > 0.5 ? (e < 9 ? 0.2 : e < 50 ? 0.3 : 0.21) * (glade > 0.45 ? 0.15 : 1) : park ? (glade > 0.1 ? 0.03 : 0.1) : 0.15 * (glade > 0.15 ? 0.2 : 1); if (y < 2.2) dens *= 0.4;
    if (r > dens) { if (r < dens + 0.05 && e < 60) add(4, X, Z, 0.7 + r2 * 0.7, e); else if (r > 0.413 && e < 40) add(5, X, Z, 0.4 + r2 * 0.7, e); continue; } if (!clearOf(X, Z, 4) || (park && inB(X, Z, 2.2))) continue;
    const m = vnoise(X / 60, Z / 60, 40); add(wood > 0.5 ? (m > 0 ? (r2 < 0.7 ? 0 : 1) : r2 < 0.45 ? 0 : r2 < 0.75 ? 1 : 2) : r2 < 0.45 ? 2 : 3, X, Z, 0.8 + hash2(i, j, 77) * 0.5, e);
  }
  // --- przy jezdni: szpalery, latarnie, zaparkowane auta, zebry ---
  const lamps = [], cars = [], cross = []; T.roads.forEach((r, ri) => {
    if (r.S.k === 's' || r.S.n === 'Podjazd') return; const hw = r.S.w / 2, free = (q, m) => T.eo[q] > m && T.jn[q] > hw + m;
    for (let q = r.a + 9, i = 0; q < r.b - 4; q += 17, i++) { const lamp = r.S.deck ? i % 2 === 0 : true; for (const side of [-1, 1]) { const p = T.pointAt(q, side * (hw + (r.S.deck ? 0.35 : 1.1)), {}), e = T.edgeAt(p.x, p.z); if (lamp && (i + (side > 0 ? 1 : 0)) % 2 === 0 && (r.S.deck || (e > 0.8 && e < 1.7)) && clearOf(p.x, p.z, r.S.deck ? -99 : 0)) lamps.push({ x: p.x, z: p.z, y: r.S.deck ? p.y : T.groundAt(p.x, p.z), h: p.h + (side > 0 ? -Math.PI / 2 : Math.PI / 2), deck: !!r.S.deck, tall: r.S.w > 15 ? 1 : 0 });
      if (!r.S.deck && r.S.w >= 13 && free(q, 9)) { const t = T.pointAt(q + 8, side * (hw + 2.5), {}), e2 = T.edgeAt(t.x, t.z); if (e2 > 2.1 && e2 < 3.2 && hash2(q, side + 3, 6) < 0.72 && !inB(t.x, t.z, 1.4) && clearOf(t.x, t.z, 4) && T.urbanAt(t.x, t.z) > 0.6) add(hash2(q, side, 7) < 0.3 ? 2 : 3, t.x, t.z, 0.46 + 0.16 * hash2(q, side + 9, 8), e2); } } }
    if (r.S.w <= 14 && !r.S.deck && r.S.n !== 'Karowa') for (const side of [-1, 1]) for (let q = r.a + 14; q < r.b - 12; q += 6.1) { const o = Math.round(q), u = hash2(o, side + 2, 12); if (u > 0.4 * (vnoise(q / 60, side, 6) + 1) || !free(o, 11)) continue; const p = T.pointAt(q, side * (hw + 1.05), {}); if (T.edgeAt(p.x, p.z) < 0.75 || T.urbanAt(p.x, p.z) < 0.6 || inB(p.x, p.z, 1.3) || lamps.some((l) => Math.abs(l.x - p.x) + Math.abs(l.z - p.z) < 4)) continue; cars.push({ x: p.x, z: p.z, y: T.groundAt(p.x, p.z), h: p.h + (side > 0 ? 0 : Math.PI) + (hash2(o, 3, side + 3) - 0.5) * 0.05, k: Math.floor(u * 1000) % 3, c: hash2(o, side + 5, 4) }); }
    if (!r.S.deck) for (let q = r.a + 6, last = -99; q < r.b - 6; q++) if (T.eo[q] >= 3 && T.eo[q] < 5 && q - last > 14 && T.jn[q] < 60 && T.jn[q] > hw) { last = q; cross.push(q); }
  });

  // --- świat zderzeń ---
  const W = buildWorld(T, lists), walls = new Map(), WC = 12, wall = (ax, az, bx, bz, y0, y1, kind = 'rock', n) => { const len = Math.hypot(bx - ax, bz - az), o = { ax, az, tx: (bx - ax) / len, tz: (bz - az) / len, len, y0, y1, kind }; o.nx = n ? n[0] : o.tz; o.nz = n ? n[1] : -o.tx; const st = Math.ceil(len / 5), seen = new Set(); for (let i = 0; i <= st; i++) { const k = hk(Math.floor((ax + (bx - ax) * i / st - T.minX) / WC), Math.floor((az + (bz - az) * i / st - T.minZ) / WC)); if (seen.has(k)) continue; seen.add(k); if (!walls.has(k)) walls.set(k, []); walls.get(k).push(o); } };
  const solid = (b) => { const c = corners(b); for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4], mx = (p[0] + q[0]) / 2 - b.x, mz = (p[1] + q[1]) / 2 - b.z, l = Math.hypot(mx, mz); wall(p[0], p[1], q[0], q[1], b.y0 - 3, b.y + b.h, 'rock', [mx / l, mz / l]); } for (const [x, z] of corners(b, -0.2)) W.add({ x, z, y: b.y0 - 3, r: 0.2, h: b.h + 6, hard: 1, kind: 'rock' }); };
  for (const b of B) if (!b.mark || b.y - T.groundAt(b.x, b.z) < 2) solid(b);
  for (const l of lamps) if (!l.deck) W.add({ x: l.x, z: l.z, y: l.y, r: 0.12, h: 7, hard: 0.7, kind: 'post' }); for (const c of cars) for (const f of [-1.15, 0, 1.15]) W.add({ x: c.x + Math.sin(c.h) * f, z: c.z + Math.cos(c.h) * f, y: c.y, r: 0.88, h: 1.3, hard: 0.75, kind: 'car' });
  for (const [m, r, h] of [[marks.palma, 0.5, 12], [marks.kolumna, 1.7, 20]]) W.add({ x: m.x, z: m.z, y: m.y, r, h, hard: 1, kind: 'rock' });
  for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.2832, b = ((i + 1) / 40) * 6.2832, m = (a + b) / 2; wall(S.x + Math.cos(a) * S.r, S.z + Math.sin(a) * S.r, S.x + Math.cos(b) * S.r, S.z + Math.sin(b) * S.r, S.y - 3, S.y + 40, 'rock', [Math.cos(m), Math.sin(m)]); }
  { const g = marks.garaz, s = Math.sin(g.h), c = Math.cos(g.h), V = (u, v) => [g.x + c * u + s * v, g.z - s * u + c * v], hw = g.w / 2, hd = g.d / 2; for (const [p, q, n] of [[[-hw, -hd], [hw, -hd], [0, -1]], [[-hw, -hd], [-hw, hd], [-1, 0]], [[hw, -hd], [hw, hd], [1, 0]], [[-hw, hd], [-2.6, hd], [0, 1]], [[2.6, hd], [hw, hd], [0, 1]], [[-2.6, hd], [-2.6, -hd], [1, 0]], [[2.6, hd], [2.6, -hd], [-1, 0]], [[-2.6, -hd + 1], [2.6, -hd + 1], [0, 1]]]) wall(...V(...p), ...V(...q), g.y - 2, g.y + 6, 'rock', [c * n[0] + s * n[1], -s * n[0] + c * n[1]]); }
  // poręcze mostów, filary i zapory na końcach ulic przy granicy mapy
  const piers = []; for (const r of T.decks) { for (const side of [-1, 1]) for (let q = r.a + 9; q < r.b - 9; q += 8) { const e = Math.min(r.b - 9, q + 8), p = T.pointAt(q, side * (T.w[q] + 0.1), {}), v = T.pointAt(e, side * (T.w[q] + 0.1), {}); wall(p.x, p.z, v.x, v.z, p.y - 0.8, p.y + 2.2, 'rail', [-side * T.nx[q], -side * T.nz[q]]); } const gapP = r.S.deck === 'stone' ? 46 : 58; for (let q = r.a + 40; q < r.b - 30; q += gapP) for (const side of [-0.62, 0.62]) { const p = T.pointAt(q, side * T.w[q], {}), g = T.groundAt(p.x, p.z); if (p.y - g < 2.6 || T.edgeAt(p.x, p.z) < 1.6) continue; piers.push({ x: p.x, z: p.z, y0: g - 2, y1: p.y - 0.9, h: p.h, k: r.S.deck }); W.add({ x: p.x, z: p.z, y: g, r: 1.1, h: p.y - g - 1.4, hard: 1, kind: 'rock' }); } }
  const ends = []; for (const r of T.roads) for (const [q, d] of [[r.a, -1], [r.b - 1, 1]]) { if (T.jn[q] < 60) continue; const p = T.pointAt(q - d * 3, 0, {}), hw = T.w[q] + 3; ends.push({ x: p.x, z: p.z, y: T.groundAt(p.x, p.z), h: p.h, w: hw * 2 }); wall(p.x - Math.cos(p.h) * hw, p.z + Math.sin(p.h) * hw, p.x + Math.cos(p.h) * hw, p.z - Math.sin(p.h) * hw, p.y - 3, p.y + 6, 'soft', [-d * Math.sin(p.h), -d * Math.cos(p.h)]); }
  W.walls = (x, z, fn) => { const a = Math.floor((x - T.minX) / WC), b = Math.floor((z - T.minZ) / WC); let seen = null; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = walls.get(hk(a + i, b + j)); if (l) for (const w of l) { if (seen?.has(w)) continue; (seen ||= new Set()).add(w); fn(w); } } };
  return { B, lists, lamps, cars, cross, marks, piers, ends, world: W };
}

const ZONE = {
  stare: { w: [8, 12], d: [10, 12], h: [10, 15], st: [0], roof: 1 },
  centrum: { w: [18, 32], d: [13, 17], h: [20, 34], st: [1, 1, 2, 0, 3] },
  wola: { w: [20, 38], d: [13, 18], h: [17, 38], st: [2, 2, 3, 1] },
  srod: { w: [14, 24], d: [12, 14], h: [16, 23], st: [0, 0, 0, 1], roof: 1 },
  powisle: { w: [14, 24], d: [11, 13], h: [13, 20], st: [0, 0, 6, 2], roof: 1 },
  praga: { w: [13, 22], d: [11, 13], h: [10, 17], st: [0, 6, 6, 2], roof: 1 },
};
export function zoneOf(e, n) {
  const r = riverAt(e, n); if (r > 0) return e < 1330 ? 'praga' : ''; if (e > 60) return n > -640 ? 'powisle' : ''; if (e > -430 && n > 760) return 'stare'; if (e < -930) return 'wola'; if (e < -270 && n > -300 && n < 260) return 'centrum'; return 'srod';
}
