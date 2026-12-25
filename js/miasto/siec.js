// Sieć dróg zamiast jednej trasy: ulice, skrzyżowania, place, mosty nad ulicami i rzeka. Czysta logika, działa też w Node.
// Wynik ma te same funkcje co trasa z track.js (heightAt, project, surfaceAt, pointAt), więc fizyka auta jest wspólna.
import { clamp, fbm, lerp, smooth, vnoise } from '../noise.js';
import { CITY, NODES, PLAZAS, RIVER, RIVER_W, SCARP, SPAWN, STREETS } from './plan.js';

export const CELL = 1.5, SURF = { szuter: 0, woda: 2, trawa: 3, asfalt: 4, bruk: 5 };
const KIND = { a: 4, b: 5, s: 0 }, NEAR = 26, PAD = 60;
// świat gry: x rośnie na zachód, z na północ, więc plan z góry nie jest lustrzany
export const toX = (e) => -e, toZ = (n) => n;

const blur = (src, r, a = 0, b = src.length) => { const o = Float32Array.from(src); let s = 0; for (let i = -r; i <= r; i++) s += src[clamp(a + i, a, b - 1)]; for (let i = a; i < b; i++) { o[i] = s / (2 * r + 1); s += src[clamp(i + r + 1, a, b - 1)] - src[clamp(i - r, a, b - 1)]; } return o; };
// odległość ze znakiem od łamanej: + po prawej stronie kierunku łamanej
function polySide(P, x, y) {
  let bd = 1e18, sg = 1; for (let i = 0; i < P.length - 1; i++) { const ax = P[i][0], ay = P[i][1], dx = P[i + 1][0] - ax, dy = P[i + 1][1] - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1), ex = x - ax - dx * t, ey = y - ay - dy * t, d = ex * ex + ey * ey; if (d < bd) { bd = d; sg = dy * ex - dx * ey > 0 ? 1 : -1; } }
  return Math.sqrt(bd) * sg;
}
// Teren bez dróg: skarpa warszawska na zachodzie, zalewowy prawy brzeg i pagórki w lesie na wschodzie. Działa też poza granicą mapy.
export function land(e, n) {
  const r = polySide(RIVER, e, n), sc = polySide(SCARP, e, n), dr = Math.abs(r);   // r > 0: prawy brzeg
  let y = r < 0 ? lerp(14, 4.2, smooth(-8, 62, sc)) + (sc < -40 ? 0.7 * vnoise(e / 260, n / 260, 5) : 0) : 3.1 + 2 * smooth(150, 260, dr);
  if (r > 0) { const w = smooth(1330, 1560, e); y += w * (6 + CITY.hills * 0.5 * (1 + fbm(e / 210, n / 210, 3, CITY.seed))) + 1.1 * vnoise(e / 48, n / 48, 9) * smooth(120, 150, dr) * (1 - smooth(230, 300, dr)) + 1.5 * w * vnoise(e / 55, n / 55, 3); }
  return lerp(-3.4, y, smooth(RIVER_W - 14, RIVER_W + 24, dr));
}
export const riverAt = (e, n) => polySide(RIVER, e, n);
// miejska posadzka: lewy brzeg poza parkami i kawałek Pragi
export function urban(e, n) {
  const r = polySide(RIVER, e, n); if (Math.abs(r) < RIVER_W + 22) return 0;
  if (r < 0) return e > 120 && n < -640 ? 0 : e > -500 && e < -300 && n > 478 && n < 620 ? 0 : 1;           // Łazienki i Ogród Saski
  return e < 1330 && !(e > 1060 && n > 60 && n < 330) && r > 185 ? 1 : 0;                                            // Park Skaryszewski
}

function sampleStreet(S) {
  const pts = S.p.map((p) => (typeof p === 'string' ? [...NODES[p]] : p)), P = [[2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]], ...pts, [2 * pts.at(-1)[0] - pts.at(-2)[0], 2 * pts.at(-1)[1] - pts.at(-2)[1]]], fine = [], keys = [];
  for (let i = 1; i < P.length - 2; i++) {
    const [a, b, c, d] = [P[i - 1], P[i], P[i + 1], P[i + 2]], g = (p, q) => Math.max(1e-3, Math.pow(Math.hypot(q[0] - p[0], q[1] - p[1]), 0.5)), t1 = g(a, b), t2 = t1 + g(b, c), t3 = t2 + g(c, d), N = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 2);
    keys.push(fine.length);
    for (let j = 0; j < N; j++) { const t = lerp(t1, t2, j / N), m = (u, v, x, y) => [0, 1].map((k) => (x[k] * (v - t) + y[k] * (t - u)) / (v - u)), A1 = m(0, t1, a, b), A2 = m(t1, t2, b, c), A3 = m(t2, t3, c, d), B1 = m(0, t2, A1, A2), B2 = m(t1, t3, A2, A3); fine.push(m(t1, t2, B1, B2)); }
  }
  keys.push(fine.length); fine.push(pts.at(-1).slice(0, 2));
  const acc = [0]; for (let i = 1; i < fine.length; i++) acc.push(acc[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const L = acc.at(-1), n = Math.round(L) + 1, E = [], N = []; let j = 0; for (let q = 0; q < n; q++) { const s = (q / (n - 1)) * L; while (j < acc.length - 2 && acc[j + 1] < s) j++; const t = (s - acc[j]) / Math.max(1e-6, acc[j + 1] - acc[j]); E.push(lerp(fine[j][0], fine[j + 1][0], t)); N.push(lerp(fine[j][1], fine[j + 1][1], t)); }
  return { E, N, n, at: keys.map((k) => Math.round((acc[k] / L) * (n - 1))), ys: pts.map((p) => p[2]) };
}

export function* buildCity() {
  const map = CITY, box = map.box, minX = toX(box[2]) - PAD, maxX = toX(box[0]) + PAD, minZ = box[1] - PAD, maxZ = box[3] + PAD, W = Math.ceil((maxX - minX) / CELL) + 1, H = Math.ceil((maxZ - minZ) / CELL) + 1;
  const roads = STREETS.map((S) => ({ S, ...sampleStreet(S) })); let n = 0; for (const r of roads) { r.a = n; n += r.n; r.b = n; }
  const F = () => new Float32Array(n), x = F(), y = F(), z = F(), h = F(), k = F(), w = F(), bk = F(), surf = F(), sid = new Uint8Array(n), nx = F(), nz = F(), jn = F().fill(999), eo = F().fill(99);
  // --- przebieg i szerokość ---
  roads.forEach((r, i) => { for (let q = 0; q < r.n; q++) { const o = r.a + q; x[o] = toX(r.E[q]); z[o] = toZ(r.N[q]); w[o] = r.S.w / 2; surf[o] = KIND[r.S.k]; sid[o] = i; }
    for (let o = r.a; o < r.b; o++) { const p = Math.max(r.a, o - 1), c = Math.min(r.b - 1, o + 1); h[o] = Math.atan2(x[c] - x[p], z[c] - z[p]); nx[o] = -Math.cos(h[o]); nz[o] = Math.sin(h[o]); }
    for (let o = r.a; o < r.b - 1; o++) { const d = h[o + 1] - h[o]; k[o] = -Math.atan2(Math.sin(d), Math.cos(d)); } k.set(blur(blur(k, 5, r.a, r.b), 4, r.a, r.b).subarray(r.a, r.b), r.a); });
  // --- węzły: wspólna wysokość dla wszystkich ulic ---
  const nodes = {}; for (const [id, p] of Object.entries(NODES)) { let s = 0, c = 0; for (let a = -24; a <= 24; a += 12) for (let b = -24; b <= 24; b += 12) { s += land(p[0] + a, p[1] + b); c++; } nodes[id] = { id, x: toX(p[0]), z: toZ(p[1]), y: p[2] ?? s / c, use: [] }; }
  roads.forEach((r, i) => r.S.p.forEach((p, j) => { if (typeof p === 'string') nodes[p].use.push({ st: i, q: r.a + r.at[j] }); }));
  for (const r of roads) {
    const { S, a, b } = r; let v = new Float32Array(r.n); if (!S.deck) { for (let q = 0; q < r.n; q++) v[q] = land(r.E[q], r.N[q]); const R = Math.min(26, r.n >> 2); v = blur(blur(v, R), R >> 1); }
    const key = []; S.p.forEach((p, j) => { const t = typeof p === 'string' ? nodes[p].y : p[2]; if (t !== undefined) key.push([r.at[j], t - (S.deck ? 0 : v[r.at[j]])]); }); if (!key.length || key[0][0] > 0) key.unshift([0, key.length ? 0 : 0]); if (key.at(-1)[0] < r.n - 1) key.push([r.n - 1, 0]);
    const add = new Float32Array(r.n); for (let j = 0; j < key.length - 1; j++) for (let q = key[j][0]; q <= key[j + 1][0]; q++) add[q] = lerp(key[j][1], key[j + 1][1], (q - key[j][0]) / Math.max(1, key[j + 1][0] - key[j][0])); const sm = S.deck ? blur(blur(add, 14), 9) : blur(add, 8);
    for (let q = 0; q < r.n; q++) { const end = Math.min(1, Math.min(q, r.n - 1 - q) / 12); v[q] += lerp(add[q], sm[q], end); if (S.k === 's') v[q] += 0.14 * vnoise(q / 31, 3.3, r.a) * end + 0.05 * vnoise(q / 11, 9.1, r.a) * end; }
    r.jumps = []; for (const [f, hh] of S.j || []) { const c = Math.round(f * r.n); r.jumps.push({ s: a + c, h: hh }); for (let q = Math.max(0, c - 24); q < Math.min(r.n, c + 17); q++) { const t = q - c; if (t <= 0) { const u = (t + 24) / 24; v[q] += hh * u * u * (1.45 - 0.45 * u); } else v[q] += hh * (1 - smooth(0, 17, t)); } }
    y.set(v, a); if (S.k === 's') for (let o = a; o < b; o++) bk[o] = clamp(k[o] * 2.2, -0.09, 0.09);
  }
  yield 0.1;
  // --- siatki: teren bazowy, odległość od krawędzi jezdni, wysokość ---
  const N = W * H, Y = new Float32Array(N), Ed = new Float32Array(N).fill(60), HW = new Float32Array(N).fill(4), IDX = new Int32Array(N).fill(-1), URB = new Uint8Array(N), KND = new Int8Array(N), raw = new Float32Array(N).fill(99), SY = new Float32Array(N), SW = new Float32Array(N), tmpD = new Float32Array(N).fill(1e9), tmpQ = new Int32Array(N);
  const G = 6, gw = Math.ceil(W / G) + 2, gh = Math.ceil(H / G) + 2, gy = new Float32Array(gw * gh), gu = new Float32Array(gw * gh);
  for (let b = 0; b < gh; b++) for (let a = 0; a < gw; a++) { const e = -(minX + a * G * CELL), m = minZ + b * G * CELL; gy[b * gw + a] = land(e, m); gu[b * gw + a] = urban(e, m); }
  for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) { const u = a / G, v = b / G, i = u | 0, j = v | 0, s = u - i, t = v - j, o = j * gw + i, f = (g) => (g[o] * (1 - s) + g[o + 1] * s) * (1 - t) + (g[o + gw] * (1 - s) + g[o + gw + 1] * s) * t; Y[b * W + a] = f(gy); URB[b * W + a] = f(gu) * 255; }
  yield 0.25;
  const smin = (a, b, q) => { const d = Math.max(q - Math.abs(a - b), 0) / q; return Math.min(a, b) - d * d * q * 0.25; }, R0 = Math.ceil((NEAR + 11) / CELL);
  const decks = [], deckAt = new Map(); let done = 0;
  for (const r of roads) {
    const touch = []; for (let o = r.a; o < r.b; o++) {
      if (r.S.deck && o - r.a > 9 && r.b - o > 9) { const c = Math.ceil((w[o] + 1) / CELL), cx = Math.round((x[o] - minX) / CELL), cz = Math.round((z[o] - minZ) / CELL); for (let b = -c; b <= c; b++) for (let a = -c; a <= c; a++) { const q = (cz + b) * W + cx + a, d = Math.hypot(minX + (cx + a) * CELL - x[o], minZ + (cz + b) * CELL - z[o]); if (d < w[o] + 1.2) { const was = deckAt.get(q); if (was === undefined || d < Math.hypot(minX + (cx + a) * CELL - x[was], minZ + (cz + b) * CELL - z[was])) deckAt.set(q, o); } } continue; }
      const cx = Math.round((x[o] - minX) / CELL), cz = Math.round((z[o] - minZ) / CELL), lim = (w[o] + NEAR) ** 2;
      for (let b = Math.max(0, cz - R0); b <= Math.min(H - 1, cz + R0); b++) { const dz = minZ + b * CELL - z[o], row = b * W; for (let a = Math.max(0, cx - R0); a <= Math.min(W - 1, cx + R0); a++) { const dx = minX + a * CELL - x[o], d = dx * dx + dz * dz; if (d > lim) continue; const q = row + a; if (d < tmpD[q]) { if (tmpD[q] > 1e8) touch.push(q); tmpD[q] = d; tmpQ[q] = o; } } }
    }
    for (const q of touch) { const o = tmpQ[q], X = minX + (q % W) * CELL, Z = minZ + ((q / W) | 0) * CELL, d = Math.sqrt(tmpD[q]), e = d - w[o], sd = (X - x[o]) * nx[o] + (Z - z[o]) * nz[o], c = clamp(sd, -w[o] - 1.2, w[o] + 1.2), wt = 1 / (0.6 + Math.max(0, e + 1.5)) ** 3; tmpD[q] = 1e9;
      SY[q] += (y[o] - c * bk[o]) * wt; SW[q] += wt; Ed[q] = Ed[q] > 50 ? e : smin(Ed[q], e, r.S.k === 's' ? 5 : 9); if (e < raw[q]) { raw[q] = e; IDX[q] = o; HW[q] = w[o]; KND[q] = r.S.k === 's' ? 1 : r.S.k === 'b' ? -1 : 0; } }
    if (r.S.deck) decks.push(r); if (++done % 6 === 0) yield 0.25 + 0.5 * done / roads.length;
  }
  // --- place i wyspy ---
  const plazas = PLAZAS.map((p) => { const [e, m] = typeof p.at === 'string' ? NODES[p.at] : p.at; return { ...p, x: toX(e), z: toZ(m) }; });
  for (const p of plazas) { const c = Math.ceil((p.r + NEAR) / CELL), cx = Math.round((p.x - minX) / CELL), cz = Math.round((p.z - minZ) / CELL); let near = IDX[cz * W + cx]; p.y = near >= 0 ? y[near] : land(-p.x, p.z);
    for (let b = -c; b <= c; b++) for (let a = -c; a <= c; a++) { const X = cx + a, Z = cz + b; if (X < 0 || Z < 0 || X >= W || Z >= H) continue; const q = Z * W + X, d = Math.hypot(minX + X * CELL - p.x, minZ + Z * CELL - p.z), e = d - p.r; if (e > NEAR) continue; const wt = 1 / (0.6 + Math.max(0, e + 1.5)) ** 3; if (IDX[q] < 0) { SY[q] += p.y * wt; SW[q] += wt; KND[q] = p.k === 'b' ? -1 : 0; HW[q] = 12; } else if (p.k === 'b' && e < 0) KND[q] = -1; else if (e < 0 && raw[q] > 0) KND[q] = 0; Ed[q] = Ed[q] > 50 ? e : smin(Ed[q], e, 9); if (p.i) Ed[q] = Math.max(Ed[q], p.i - d); URB[q] = Math.max(URB[q], 255 * (1 - smooth(6, 12, e))); }
  }
  for (let q = 0; q < N; q++) { if (SW[q]) { const e = Ed[q], s = KND[q] === 1 ? 1 : 0; Y[q] = lerp(SY[q] / SW[q], Y[q], smooth(1.2, s ? 17 : 24, e)) - s * 0.2 * smooth(0.2, 1.2, e) * (1 - smooth(1.6, 3.6, e)); } if (Ed[q] > 19 && URB[q] && vnoise((minX + (q % W) * CELL) / 23, (minZ + ((q / W) | 0) * CELL) / 23, 61) > -0.25) URB[q] = 0; }   // podwórka: trawniki między posadzką
  yield 0.8;

  const T = { map, city: true, n, length: n - 1, roads, nodes, plazas, decks, x, y, z, h, k, w, bk, surf, sid, nx, nz, jn, eo, jumps: roads.flatMap((r) => r.jumps), gates: [], notes: [], mist: [], minX, maxX, minZ, maxZ, winter: false, desert: false, wet: false, grid: { W, H, Ed, HW, KND, URB, Y }, startS: 0, finishS: n };
  // --- odczyt siatek ---
  const at2 = (A, X, Z) => { const fx = clamp((X - minX) / CELL, 0, W - 1.01), fz = clamp((Z - minZ) / CELL, 0, H - 1.01), a = fx | 0, b = fz | 0, s = fx - a, t = fz - b, o = b * W + a; return (A[o] * (1 - s) + A[o + 1] * s) * (1 - t) + (A[o + W] * (1 - s) + A[o + W + 1] * s) * t; };
  const cell = (X, Z) => clamp(Math.round((Z - minZ) / CELL), 0, H - 1) * W + clamp(Math.round((X - minX) / CELL), 0, W - 1);
  T.edgeAt = (X, Z) => at2(Ed, X, Z); T.urbanAt = (X, Z) => at2(URB, X, Z) / 255; T.idxAt = (X, Z) => IDX[cell(X, Z)]; T.roughDist = (X, Z) => { const e = at2(Ed, X, Z); return e > 50 ? 999 : Math.max(0, e); };
  T.baseAt = (X, Z) => land(-X, Z); T.lawn = (X, Z) => T.edgeAt(X, Z) > 0.4 && T.urbanAt(X, Z) < 0.35 && T.groundAt(X, Z) > 0.25;
  // wysokość gruntu: gładka powierzchnia B-spline z siatki 1,5 m
  T.groundAt = (px, pz) => {
    const fx = (px - minX) / CELL, fz = (pz - minZ) / CELL, xi = clamp(Math.round(fx), 1, W - 2), zi = clamp(Math.round(fz), 1, H - 2), tx = clamp(fx - xi, -0.5, 0.5), tz = clamp(fz - zi, -0.5, 0.5), o = zi * W + xi;
    if (Math.abs(fx - xi) > 0.6 || Math.abs(fz - zi) > 0.6) return land(-px, pz);
    const a = 0.5 * (0.5 - tx) * (0.5 - tx), b = 0.75 - tx * tx, c = 0.5 * (0.5 + tx) * (0.5 + tx), r = (q) => Y[q - 1] * a + Y[q] * b + Y[q + 1] * c;
    const g = r(o - W) * 0.5 * (0.5 - tz) * (0.5 - tz) + r(o) * (0.75 - tz * tz) + r(o + W) * 0.5 * (0.5 + tz) * (0.5 + tz), e = Ed[o], s = KND[o], m = e < 0.5 ? (s === 1 ? 0.018 : s === -1 ? 0.007 : 0) : URB[o] > 128 ? 0 : 0.045;
    return m ? g + m * (vnoise(px * 0.62, pz * 0.62, 5) + 0.5 * vnoise(px * 1.7, pz * 1.7, 8)) : g;
  };
  // Poziom: na mostach są dwie jezdnie jedna nad drugą. Fizyka podaje wysokość auta, a pytania dotyczą jezdni pod nim.
  let level = 1e9; T.layer = (v) => { level = v; };
  const D = {}, deckHit = (px, pz) => { let o = deckAt.get(cell(px, pz)); if (o === undefined) return -1; const r = roads[sid[o]]; let bd = 1e9; for (let q = Math.max(r.a, o - 3); q <= Math.min(r.b - 1, o + 3); q++) { const d = (px - x[q]) ** 2 + (pz - z[q]) ** 2; if (d < bd) { bd = d; o = q; } } const al = (px - x[o]) * Math.sin(h[o]) + (pz - z[o]) * Math.cos(h[o]), q = clamp(o + Math.sign(al), r.a, r.b - 1); D.y = lerp(y[o], y[q], Math.min(1, Math.abs(al))); D.d = (px - x[o]) * nx[o] + (pz - z[o]) * nz[o]; return Math.abs(D.d) > w[o] + 0.7 || level < D.y - 1.9 ? -1 : o; };
  T.onDeck = (px, pz) => deckHit(px, pz) >= 0;
  T.heightAt = (px, pz) => (deckHit(px, pz) >= 0 ? D.y : T.groundAt(px, pz));
  T.normalAt = (px, pz, out) => { const e = 0.35, a = T.heightAt(px - e, pz), b = T.heightAt(px + e, pz), c = T.heightAt(px, pz - e), d = T.heightAt(px, pz + e), X = Math.abs(a - b) > 1.2 ? 0 : a - b, Z = Math.abs(c - d) > 1.2 ? 0 : c - d, Y2 = 2 * e, l = Math.hypot(X, Y2, Z); out.x = X / l; out.y = Y2 / l; out.z = Z / l; return out; };
  T.surfaceAt = (px, pz) => { const o = deckHit(px, pz); if (o >= 0) return 4; const c = cell(px, pz); if (T.edgeAt(px, pz) < 0.35) return KND[c] === 1 ? 0 : KND[c] === -1 ? 5 : 4; if (URB[c] > 128) return 4; return Y[c] < -0.12 ? 2 : 3; };
  T.project = (px, pz, out) => {
    let o = deckHit(px, pz); if (o < 0) o = IDX[cell(px, pz)]; if (o < 0) { out.i = -1; out.d = 999; out.s = 0; out.w = 4; out.surf = 3; return out; }
    const r = roads[sid[o]]; let c = o, bd = 1e18; for (let q = Math.max(r.a, o - 4); q <= Math.min(r.b - 1, o + 4); q++) { const d = (px - x[q]) ** 2 + (pz - z[q]) ** 2; if (d < bd) { bd = d; c = q; } }
    const al = clamp((px - x[c]) * Math.sin(h[c]) + (pz - z[c]) * Math.cos(h[c]), c === r.a ? 0 : -0.5, c === r.b - 1 ? 0 : 0.5); out.i = c; out.f = 0; out.s = c + al; out.d = (px - x[c]) * nx[c] + (pz - z[c]) * nz[c]; out.over = 0; out.w = w[c]; out.y = y[c]; out.bk = bk[c]; out.surf = T.surfaceAt(px, pz); return out;
  };
  T.pointAt = (s, d, out) => { const r = roads[sid[clamp(Math.round(s), 0, n - 1)]], f = clamp(s, r.a, r.b - 1.001), a = f | 0, t = f - a, dh = h[a + 1] - h[a]; out.x = lerp(x[a], x[a + 1], t) + lerp(nx[a], nx[a + 1], t) * d; out.z = lerp(z[a], z[a + 1], t) + lerp(nz[a], nz[a + 1], t) * d; out.h = h[a] + Math.atan2(Math.sin(dh), Math.cos(dh)) * t; out.w = w[a]; out.k = k[a]; out.y = y[a]; return out; };
  // Punkt na tej samej ulicy przed autem, w kierunku jazdy. Fałsz na skrzyżowaniach, placach i na końcu ulicy: tam o torze decyduje tylko gracz.
  T.ahead = (C, look, lane, out) => { const i = C.idx; if (!(i >= 0) || Math.abs(C.d) > w[i] + 4) return false; const r = roads[sid[i]], dir = C.v[0] * Math.sin(h[i]) + C.v[2] * Math.cos(h[i]) < 0 ? -1 : 1, s = i + dir * look; if (s < r.a || s > r.b - 2 || jn[i] < w[i] + 5 || plazas.some((p) => (C.p[0] - p.x) ** 2 + (C.p[2] - p.z) ** 2 < p.r * p.r)) return false; T.pointAt(s, clamp(C.d, -lane * w[i], lane * w[i]), out); return true; };
  T.streetAt = (i) => (i >= 0 ? roads[sid[i]].S.n : '');

  // --- skrzyżowania: jak daleko od węzła i od krawędzi innej ulicy leży próbka osi ---
  for (const nd of Object.values(nodes)) { const pl = plazas.find((p) => p.at === nd.id); if (nd.use.length < 2 && !pl) continue; for (const u of nd.use) { const r = roads[u.st]; for (let q = Math.max(r.a, u.q - 90); q < Math.min(r.b, u.q + 90); q++) jn[q] = Math.min(jn[q], Math.abs(q - u.q)); } }
  { const C2 = 24, cells = new Map(), key = (a, b) => a * 4096 + b; for (let o = 0; o < n; o += 2) { const q = key(Math.floor((x[o] - minX) / C2), Math.floor((z[o] - minZ) / C2)); let l = cells.get(q); if (!l) cells.set(q, (l = [])); l.push(o); }
    for (let o = 0; o < n; o++) { const a = Math.floor((x[o] - minX) / C2), b = Math.floor((z[o] - minZ) / C2); let m = 99; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of cells.get(key(a + i, b + j)) || []) if (sid[q] !== sid[o] && Math.abs(y[q] - y[o]) < 2.5) m = Math.min(m, Math.hypot(x[q] - x[o], z[q] - z[o]) - w[q]); for (const p of plazas) m = Math.min(m, Math.hypot(x[o] - p.x, z[o] - p.z) - p.r); eo[o] = m; } }
  // trasa przez węzły: ciąg próbek [indeks], w kolejności jazdy; „@Nazwa” to cała ulica
  T.route = (via) => { const out = []; for (let i = 0; i < via.length - 1; i++) { if (via[i + 1][0] === '@') { const r = roads.find((q) => q.S.n === via[i + 1].slice(1)); for (let q = r.a; q < r.b - 14; q++) out.push(q); continue; } const [A, B] = [nodes[via[i]], nodes[via[i + 1]]]; let best = null; for (const a of A.use) for (const b of B.use) if (a.st === b.st && (!best || Math.abs(a.q - b.q) < Math.abs(best[0] - best[1]))) best = [a.q, b.q]; if (!best) throw new Error(`Brak ulicy ${via[i]} - ${via[i + 1]}`); const d = Math.sign(best[1] - best[0]); for (let q = best[0]; q !== best[1]; q += d) out.push(q); } return out; };
  T.finishS = n; T.startS = roads.find((r) => r.S.n === SPAWN.street).a + SPAWN.s;
  return T;
}
export const cityNow = () => { const it = buildCity(); let r; while (!(r = it.next()).done); return r.value; };
