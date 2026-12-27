// Sieć dróg zamiast jednej trasy: ulice, skrzyżowania, place, mosty nad ulicami i rzeka. Czysta logika, działa też w Node.
// Wynik ma te same funkcje co trasa z track.js (heightAt, project, surfaceAt, pointAt), więc fizyka auta jest wspólna.
import { clamp, hash2, lerp, smooth, vnoise } from '../noise.js';
import { CUTS, GREEN, HOUSES, LAND, NAMES, PLACES, RIVER, TRAM } from './dane.js';
import { features, outside, sandy, trailMist, wild } from './dzicz.js';
import { CITY, PLAZAS, SPAWN, STREETS } from './plan.js';

export const CELL = 2, SURF = { szuter: 0, woda: 2, trawa: 3, asfalt: 4, bruk: 5 };
const KIND = { a: 4, b: 5, s: 0 }, NEAR = 24, PAD = 60;
// świat gry: x rośnie na zachód, z na północ, więc plan z góry nie jest lustrzany
export const toX = (e) => -e, toZ = (n) => n;

const blur = (src, r, a = 0, b = src.length) => { const o = Float32Array.from(src); let s = 0; for (let i = -r; i <= r; i++) s += src[clamp(a + i, a, b - 1)]; for (let i = a; i < b; i++) { o[i] = s / (2 * r + 1); s += src[clamp(i + r + 1, a, b - 1)] - src[clamp(i - r, a, b - 1)]; } return o; };
// Wisła: odległość od linii wody (ujemna w wodzie) ze znakiem brzegu w B.s: 1 to prawy
const B = { d: 0, s: 1 };
export function bank(x, y) {
  let bd = 1e18, sg = 1, w = 100; for (let i = 0; i < RIVER.length - 1; i++) { const a = RIVER[i], b = RIVER[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1), ex = x - a[0] - dx * t, ey = y - a[1] - dy * t, d = ex * ex + ey * ey; if (d < bd) { bd = d; sg = dy * ex - dx * ey > 0 ? 1 : -1; w = a[2] + (b[2] - a[2]) * t; } }
  B.d = Math.sqrt(bd) - w; B.s = sg; return B;
}
// na prawo od Wisły liczba dodatnia, na lewo ujemna, w wodzie zero
export const riverAt = (e, n) => { bank(e, n); return Math.max(0, B.d) * B.s; };
// rzeźba terenu z modelu wysokości co 75 m, wygładzona funkcją B-spline
const dem = (e, n) => { const fx = clamp((e - LAND.x) / LAND.s, 1, LAND.w - 2), fy = clamp((n - LAND.y) / LAND.s, 1, LAND.h - 2), a = clamp(Math.round(fx), 1, LAND.w - 2), b = clamp(Math.round(fy), 1, LAND.h - 2), u = fx - a, v = fy - b, k = (t) => [0.5 * (0.5 - t) ** 2, 0.75 - t * t, 0.5 * (0.5 + t) ** 2], U = k(u), V = k(v); let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += LAND.v[(b + j) * LAND.w + a + i] * U[i + 1] * V[j + 1]; return s / 10; };
// Teren bez dróg: skarpa, taras zalewowy i koryto rzeki. Działa też poza granicą mapy.
export function land(e, n) {
  const { d, s } = bank(e, n); let y = Math.max(4.4, dem(e, n)); y = Math.max(3.6, y + wild(e, n)); if (s > 0) y = lerp(2.7, y, smooth(6, 90, d)) + 0.9 * vnoise(e / 48, n / 48, 9) * smooth(14, 40, d) * (1 - smooth(120, 190, d)); else y = lerp(3.4, y, smooth(0, 45, d));
  return lerp(-3.4, y, smooth(-12, 14, d));
}
// miejska posadzka albo zieleń: parki i skwery z mapy, łęg na prawym brzegu
const GC = 2, GX = CITY.box[0] - 60, GY = CITY.box[1] - 60, GW = Math.ceil((CITY.box[2] - CITY.box[0] + 120) / GC), GH = Math.ceil((CITY.box[3] - CITY.box[1] + 120) / GC); let green = null;
// wypełnia wielokąt (pary współrzędnych) w siatce o oczku c
export function fill(P, x0, y0, c, w, h, put) { const n = P.length / 2; let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { lo = Math.min(lo, P[i * 2 + 1]); hi = Math.max(hi, P[i * 2 + 1]); } for (let j = Math.max(0, Math.ceil((lo - y0) / c)); j < h && y0 + j * c <= hi; j++) { const y = y0 + j * c, X = []; for (let i = 0, k = n - 1; i < n; k = i++) { const ya = P[i * 2 + 1], yb = P[k * 2 + 1]; if (ya > y !== yb > y) X.push(P[i * 2] + ((y - ya) / (yb - ya)) * (P[k * 2] - P[i * 2])); } X.sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i += 2) for (let a = Math.max(0, Math.ceil((X[i] - x0) / c)); a < w && x0 + a * c <= X[i + 1]; a++) put(j * w + a); } }
// 0: trawnik na niczyim, 1: zieleń z mapy, 2: posadzka przy budynkach i na placach
function ground() {
  green = new Uint8Array(GW * GH); const disc = (e, n, r, v) => { const R = Math.ceil(r / GC), a = Math.round((e - GX) / GC), b = Math.round((n - GY) / GC); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R && a + i >= 0 && a + i < GW && b + j >= 0 && b + j < GH) green[(b + j) * GW + a + i] = v; };
  for (const [, e, n, r] of PLACES) disc(e, n, r + 6, 2); for (const [e, n, r] of [[-790, -10, 95], [-505, 1700, 62], [-638, 1035, 78], [-610, 2000, 42], [-712, 1313, 60]]) disc(e, n, r, 2);
  for (const h of HOUSES) { let x = h[2] / 10, y = h[3] / 10; const P = [x, y]; for (let i = 4; i < h.length; i += 2) { x += h[i] / 10; y += h[i + 1] / 10; P.push(x, y); } fill(P, GX, GY, GC, GW, GH, (q) => { green[q] = 2; }); const w = h[0] > 120 ? 7 : 3; for (let i = 0, n = P.length; i < n; i += 2) { const a = P[(i + 2) % n] - P[i], b = P[(i + 3) % n] - P[i + 1], m = Math.max(1, Math.round(Math.hypot(a, b) / 5)); for (let t = 0; t < m; t++) disc(P[i] + (a * t) / m, P[i + 1] + (b * t) / m, w, 2); } }
  for (const p of GREEN) fill(p, GX, GY, GC, GW, GH, (q) => { green[q] = 1; }); return green;
}
const cover = (e, n) => { green ||= ground(); const a = Math.round((e - GX) / GC), b = Math.round((n - GY) / GC); return a < 0 || b < 0 || a >= GW || b >= GH ? 2 : green[b * GW + a]; };
export function urban(e, n) {
  const { d, s } = bank(e, n); return d < (s > 0 ? 160 : 3) ? 0 : cover(e, n) === 2 ? 1 : 0;
}

function sampleStreet(S) {
  const P = S.p, acc = [0]; for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = acc.at(-1), n = Math.max(3, Math.round(L) + 1); let E = new Float32Array(n), N = new Float32Array(n), j = 0; for (let q = 0; q < n; q++) { const s = (q / (n - 1)) * L; while (j < acc.length - 2 && acc[j + 1] < s) j++; const t = (s - acc[j]) / Math.max(1e-6, acc[j + 1] - acc[j]); E[q] = lerp(P[j][0], P[j + 1][0], t); N[q] = lerp(P[j][1], P[j + 1][1], t); }
  // łamana z mapy zaokrąglona na łukach; końce zostają w węzłach
  const R = Math.min(S.k === 's' ? 8 : 5, n >> 2), soft = (v) => { const b = blur(blur(v, R), Math.max(1, R >> 1)); for (let q = 0; q < n; q++) b[q] = lerp(v[q], b[q], Math.min(1, Math.min(q, n - 1 - q) / (R * 2))); return b; }; if (R > 0) { E = soft(E); N = soft(N); }
  return { E, N, n, at: acc.map((v) => Math.round((v / L) * (n - 1))) };
}

export function* buildCity() {
  const map = CITY, box = map.box, minX = toX(box[2]) - PAD, maxX = toX(box[0]) + PAD, minZ = box[1] - PAD, maxZ = box[3] + PAD, W = Math.ceil((maxX - minX) / CELL) + 1, H = Math.ceil((maxZ - minZ) / CELL) + 1;
  const roads = STREETS.map((S) => ({ S, ...sampleStreet(S) })); let n = 0; for (const r of roads) { r.a = n; n += r.n; r.b = n; }
  const F = () => new Float32Array(n), x = F(), y = F(), z = F(), h = F(), k = F(), w = F(), bk = F(), surf = F(), sid = new Uint16Array(n), nx = F(), nz = F(), jn = F().fill(999), eo = F().fill(99);
  // --- przebieg i szerokość ---
  roads.forEach((r, i) => { for (let q = 0; q < r.n; q++) { const o = r.a + q; x[o] = toX(r.E[q]); z[o] = toZ(r.N[q]); w[o] = r.S.w / 2; surf[o] = KIND[r.S.k]; sid[o] = i; }
    for (let o = r.a; o < r.b; o++) { const p = Math.max(r.a, o - 1), c = Math.min(r.b - 1, o + 1); h[o] = Math.atan2(x[c] - x[p], z[c] - z[p]); nx[o] = -Math.cos(h[o]); nz[o] = Math.sin(h[o]); }
    for (let o = r.a; o < r.b - 1; o++) { const d = h[o + 1] - h[o]; k[o] = -Math.atan2(Math.sin(d), Math.cos(d)); } k.set(blur(blur(k, 5, r.a, r.b), 4, r.a, r.b).subarray(r.a, r.b), r.a); });
  const calm = (v, g) => { for (let q = 1; q < v.length; q++) v[q] = clamp(v[q], v[q - 1] - g, v[q - 1] + g); for (let q = v.length - 2; q >= 0; q--) v[q] = clamp(v[q], v[q + 1] - g, v[q + 1] + g); };
  // --- za miastem: miejsca hopek, zwężeń i brodów, droga zwęża się łagodnie przed bramą ---
  for (const r of roads) if (r.S.way) { const R = Math.min(26, r.n >> 2), road = Float32Array.from({ length: r.n }, (_, q) => land(r.E[q], r.N[q])), low = road.map((v, q) => Math.min(...[-17, -9, 9, 17].map((d) => land(-(x[r.a + q] + nx[r.a + q] * d), z[r.a + q] + nz[r.a + q] * d)))), H = blur(blur(road, R), R >> 1); calm(H, r.S.k === 's' ? 0.15 : 0.11); r.ft = features(r.S.wild, (q) => k[r.a + q], r.n, H, low); for (const g of r.ft.nars) for (let q = Math.max(0, g.c - 26); q < Math.min(r.n, g.c + 27); q++) w[r.a + q] = Math.min(w[r.a + q], lerp(g.w, r.S.w / 2, smooth(6, 26, Math.abs(q - g.c)))); }
  // --- węzły: wspólna wysokość dla wszystkich ulic ---
  const nodes = {}; roads.forEach((r, i) => { for (let j = 0; j < r.S.nd.length; j += 2) { const id = r.S.nd[j + 1], p = r.S.p[r.S.nd[j]], nd = (nodes[id] ||= { id, x: toX(p[0]), z: toZ(p[1]), y: 0, use: [] }); nd.use.push({ st: i, q: r.a + r.at[r.S.nd[j]] }); } });
  for (const nd of Object.values(nodes)) { let s = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) s += land(-nd.x + a * 16, nd.z + b * 16); nd.y = s / 9; }
  for (const r of roads) r.nd = []; for (const nd of Object.values(nodes)) for (const u of nd.use) roads[u.st].nd.push([u.q - roads[u.st].a, nd]); for (const r of roads) r.nd.sort((a, b) => a[0] - b[0]);
  // przejazdy na dwóch poziomach: które próbki ulic leżą w miejscu przecięcia
  const over = CUTS.map(([e, m]) => { const X = toX(e), Z = toZ(m), up = [], dn = []; for (const r of roads) { let bd = 9, bq = -1; for (let q = 0; q < r.n; q++) { const d = (x[r.a + q] - X) ** 2 + (z[r.a + q] - Z) ** 2; if (d < bd) { bd = d; bq = q; } } if (bq >= 0) (r.S.deck ? up : dn).push([r, bq]); } return { up, dn, y: land(e, m) }; });
  // węzły, w których łączą się same wiadukty, wiszą w powietrzu: wysokość wynika z sąsiadów
  const air = Object.values(nodes).filter((nd) => nd.use.length > 1 && (nd.use.every((u) => roads[u.st].S.deck) || nd.use.filter((u) => roads[u.st].S.deck === 'stone').length > 1)), next = (nd) => nd.use.flatMap((u) => { const R = roads[u.st], j = R.nd.findIndex(([q, m]) => m === nd && R.a + q === u.q); return [R.nd[j - 1], R.nd[j + 1]].filter(Boolean).map(([q, m]) => [Math.max(1, Math.abs(R.a + q - u.q)), m]); });
  { const N2 = air.map(next), lo = air.map((nd) => nd.y + 5.6); air.forEach((nd, i) => (nd.y = lo[i])); for (let it = 0; it < 300; it++) air.forEach((nd, i) => { let a = 0, b = 0; for (const [d, m] of N2[i]) { a += m.y / d; b += 1 / d; } if (b) nd.y = Math.max(lo[i], a / b); }); }
  // czy koniec wiaduktu wisi (łączy się z następnym), czy opiera się o grunt
  { const A = new Set(air); for (const r of roads) if (r.S.deck) { const f = r.nd[0], l = r.nd.at(-1); r.air0 = !!f && f[0] === 0 && A.has(f[1]); r.air1 = !!l && l[0] === r.n - 1 && A.has(l[1]); } }
  // wiadukty: prosta między końcami, uniesiona nad rzeką i nad ulicami pod spodem
  const yd = new Map(); for (const r of roads.filter((q) => q.S.deck).sort((a, b) => b.n - a.n)) {
    const first = r.nd[0], last = r.nd.at(-1), ya = first?.[0] === 0 ? first[1].y : land(r.E[0], r.N[0]), yb = last && last[0] === r.n - 1 ? last[1].y : land(r.E[r.n - 1], r.N[r.n - 1]); let v = new Float32Array(r.n); const up = r.n > 250 ? 4 : 0, L = new Float32Array(r.n); for (let q = 0; q < r.n; q++) { const t = q / (r.n - 1); v[q] = lerp(ya, yb, t) + up * 4 * t * (1 - t); }
    for (const c of over) for (const [u, qc] of c.up) if (u === r && c.dn.length) { const lift = c.y + 6 - v[qc]; if (lift > 0) for (let q = 0; q < r.n; q++) L[q] = Math.max(L[q], Math.min(lift, lift - 0.035 * (Math.abs(q - qc) - 12), 0.055 * Math.min(q, r.n - 1 - q))); } for (let q = 0; q < r.n; q++) v[q] += L[q];
    const sm = blur(blur(v, Math.min(14, r.n >> 3)), Math.min(9, r.n >> 3)); for (let q = 0; q < r.n; q++) v[q] = lerp(v[q], sm[q], Math.min(1, Math.min(q, r.n - 1 - q) / 12)); calm(v, 0.09); yd.set(r, v); for (const [q, nd] of r.nd) if (q > 0 && q < r.n - 1) nd.y = v[q];
  }
  // wykopy pod wiaduktami: dolna ulica schodzi tak, żeby auto miało 5 m prześwitu
  for (const c of over) { let top = 1e9; for (const [u, q] of c.up) top = Math.min(top, yd.get(u)[q]); c.low = top - 5.4; for (const [r, qc] of c.dn) { (r.cut ||= []).push([qc, c.low]); for (const [q, nd] of r.nd) if (!nd.use.some((u) => roads[u.st].S.deck)) nd.y = Math.min(nd.y, c.low + 0.075 * Math.max(0, Math.abs(q - qc) - 10)); } }
  const ponds = []; for (const r of roads) {
    const { S, a, b } = r; let v = yd.get(r); if (!v) {
      v = new Float32Array(r.n); for (let q = 0; q < r.n; q++) v[q] = land(r.E[q], r.N[q]); const R = Math.min(26, r.n >> 2); v = blur(blur(v, R), R >> 1);
      const key = r.nd.map(([q, nd]) => [q, nd.y - v[q]]); if (!key.length || key[0][0] > 0) key.unshift([0, 0]); if (key.at(-1)[0] < r.n - 1) key.push([r.n - 1, 0]);
      const add = new Float32Array(r.n); for (let j = 0; j < key.length - 1; j++) for (let q = key[j][0]; q <= key[j + 1][0]; q++) add[q] = lerp(key[j][1], key[j + 1][1], (q - key[j][0]) / Math.max(1, key[j + 1][0] - key[j][0])); for (let q = 0; q < r.n; q++) v[q] += add[q];
      for (const [qc, low] of r.cut || []) for (let q = 0; q < r.n; q++) v[q] = Math.min(v[q], low + 0.075 * Math.max(0, Math.abs(q - qc) - 10)); const sm = blur(v, Math.min(8, r.n >> 2));
      for (let q = 0; q < r.n; q++) { const end = Math.min(1, Math.min(q, r.n - 1 - q) / 12); v[q] = lerp(v[q], sm[q], end); if (S.k === 's') v[q] += 0.14 * vnoise(q / 31, 3.3, r.a) * end + 0.05 * vnoise(q / 11, 9.1, r.a) * end; } calm(v, S.k === 's' ? 0.15 : 0.11);
      const t = S.way && S.wild, ease = (q) => smooth(0, 60, Math.min(q, r.n - 1 - q)); if (t?.wave) for (let q = 0; q < r.n; q++) v[q] += t.wave[0] * Math.sin((q / t.wave[1]) * 6.2832) * ease(q);
      if (t?.dip) for (let q = 0; q < r.n; q++) v[q] -= t.dip * ease(q) * (0.55 + 0.45 * Math.sin(q / 90));
    }
    // hopy na długich prostych szutrach
    const hop = (c, hh) => { r.jumps.push({ s: a + c, h: hh }); for (let q = Math.max(0, c - 24); q < Math.min(r.n, c + 17); q++) { const t = q - c; if (t <= 0) { const u = (t + 24) / 24; v[q] += hh * u * u * (1.45 - 0.45 * u); } else v[q] += hh * (1 - smooth(0, 17, t)); } };
    r.jumps = []; for (const j of r.ft?.hops || []) hop(j.c, j.h); if (S.k === 's' && !S.wild && r.n > 170) for (let c = 80; c < r.n - 60; c += 190) { if (r.nd.some(([q]) => Math.abs(q - c) < 34) || Math.abs(k[a + c]) > 0.012) continue; const hh = 0.9 + 0.4 * hash2(c, a, 5); hop(c, hh); }
    // bród: płaskie dno, łagodne zjazdy; tafla leży ćwierć metra nad dnem
    for (const f of r.ft?.fords || []) { let lo = f.y; for (let q = f.c - 26; q <= f.c + 26; q++) lo = Math.min(lo, v[q] - 0.3); for (let q = Math.max(0, f.c - 38); q < Math.min(r.n, f.c + 39); q++) v[q] = lerp(lo, v[q], smooth(8, 38, Math.abs(q - f.c))); f.y = lo; ponds.push({ q: a + f.c, x: x[a + f.c], z: z[a + f.c], h: h[a + f.c], y: lo + 0.25, id: S.way }); }
    for (let q = 0; q < r.n; q++) v[q] = Math.max(1.1, v[q]);
    y.set(v, a); if (S.k === 's') for (let o = a; o < b; o++) bk[o] = clamp(k[o] * 2.2, -0.09, 0.09); for (const f of r.ft?.fords || []) for (let q = -30; q <= 30; q++) bk[a + f.c + q] *= smooth(12, 30, Math.abs(q));
  }
  // --- co wisi: wiadukty oraz każda ulica nad wykopem, inaczej jej nasyp zasypałby dolną jezdnię ---
  const hov = new Uint8Array(n), decks = []; for (const r of roads) if (r.S.deck) for (let o = r.a; o < r.b; o++) if ((r.air0 || o - r.a > 9) && (r.air1 || r.b - o > 9)) hov[o] = 1;
  { const C3 = 32, low = new Map(), key = (a, b) => a * 4096 + b, at = (X, Z) => [Math.floor((X - minX) / C3), Math.floor((Z - minZ) / C3)];
    for (const r of roads) if (r.cut) for (let o = r.a; o < r.b; o += 2) if (r.cut.some(([q]) => Math.abs(r.a + q - o) < 60)) { const q = key(...at(x[o], z[o])); if (!low.has(q)) low.set(q, []); low.get(q).push(o); }
    for (let o = 0; o < n; o++) { if (hov[o] || surf[o] === 0) continue; const [a, b] = at(x[o], z[o]); for (let i = -1; i <= 1 && !hov[o]; i++) for (let j = -1; j <= 1 && !hov[o]; j++) for (const q of low.get(key(a + i, b + j)) || []) if (sid[q] !== sid[o] && y[o] - y[q] > 3 && (x[q] - x[o]) ** 2 + (z[q] - z[o]) ** 2 < (w[q] + w[o] + 3) ** 2) { hov[o] = 1; break; } } }
  for (const r of roads) { let g = 99; for (let o = r.a; o < r.b; o++) { if (hov[o]) { if (g && g < 14 && o - g > r.a) for (let q = o - g; q < o; q++) hov[q] = 1; g = 0; } else g++; }
    for (let o = r.a; o < r.b; o++) if (hov[o] && (o === r.a || !hov[o - 1])) { let e = o; while (e < r.b && hov[e]) e++; decks.push({ a: o, b: e, n: r.n, road: r, S: { n: r.S.n, deck: r.S.deck || 'flat' } }); o = e; } }
  yield 0.1;
  // --- siatki: teren bazowy, odległość od krawędzi jezdni, wysokość ---
  const N = W * H, Y = new Float32Array(N), Ed = new Float32Array(N).fill(60), HW = new Float32Array(N).fill(4), IDX = new Int32Array(N).fill(-1), URB = new Uint8Array(N), KND = new Int8Array(N), raw = new Float32Array(N).fill(99), SY = new Float32Array(N), SW = new Float32Array(N), tmpD = new Float32Array(N).fill(1e9), tmpQ = new Int32Array(N);
  const G = 6, gw = Math.ceil(W / G) + 2, gh = Math.ceil(H / G) + 2, gy = new Float32Array(gw * gh), gu = new Float32Array(gw * gh);
  for (let b = 0; b < gh; b++) for (let a = 0; a < gw; a++) { const e = -(minX + a * G * CELL), m = minZ + b * G * CELL; gy[b * gw + a] = land(e, m); const k = bank(e, m); gu[b * gw + a] = k.d * k.s; }
  for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) { const u = a / G, v = b / G, i = u | 0, j = v | 0, s = u - i, t = v - j, o = j * gw + i, f = (g) => (g[o] * (1 - s) + g[o + 1] * s) * (1 - t) + (g[o + gw] * (1 - s) + g[o + gw + 1] * s) * t; Y[b * W + a] = f(gy); const rv = f(gu); URB[b * W + a] = rv > -3 && rv < 70 ? 0 : 64 * cover(-(minX + a * CELL), minZ + b * CELL) + 1; }
  yield 0.25;
  const smin = (a, b, q) => { const d = Math.max(q - Math.abs(a - b), 0) / q; return Math.min(a, b) - d * d * q * 0.25; }, R0 = Math.ceil((NEAR + 11) / CELL);
  const deckAt = new Map(); let done = 0;
  for (const r of roads) {
    const touch = []; for (let o = r.a; o < r.b; o++) {
      if (hov[o]) { const c = Math.ceil((w[o] + 1) / CELL), cx = Math.round((x[o] - minX) / CELL), cz = Math.round((z[o] - minZ) / CELL); for (let b = -c; b <= c; b++) for (let a = -c; a <= c; a++) { const q = (cz + b) * W + cx + a, d = Math.hypot(minX + (cx + a) * CELL - x[o], minZ + (cz + b) * CELL - z[o]); if (d < w[o] + 1.2) { const was = deckAt.get(q); if (was === undefined || d < Math.hypot(minX + (cx + a) * CELL - x[was], minZ + (cz + b) * CELL - z[was])) deckAt.set(q, o); } } continue; }
      const cx = Math.round((x[o] - minX) / CELL), cz = Math.round((z[o] - minZ) / CELL), lim = (w[o] + NEAR) ** 2;
      for (let b = Math.max(0, cz - R0); b <= Math.min(H - 1, cz + R0); b++) { const dz = minZ + b * CELL - z[o], row = b * W; for (let a = Math.max(0, cx - R0); a <= Math.min(W - 1, cx + R0); a++) { const dx = minX + a * CELL - x[o], d = dx * dx + dz * dz; if (d > lim) continue; const q = row + a; if (d < tmpD[q]) { if (tmpD[q] > 1e8) touch.push(q); tmpD[q] = d; tmpQ[q] = o; } } }
    }
    for (const q of touch) { const o = tmpQ[q], X = minX + (q % W) * CELL, Z = minZ + ((q / W) | 0) * CELL, d = Math.sqrt(tmpD[q]), e = d - w[o], sd = (X - x[o]) * nx[o] + (Z - z[o]) * nz[o], c = clamp(sd, -w[o] - 1.2, w[o] + 1.2), wt = 1 / (0.6 + Math.max(0, e + 1.5)) ** 3; tmpD[q] = 1e9;
      SY[q] += (y[o] - c * bk[o]) * wt; SW[q] += wt; Ed[q] = Ed[q] > 50 ? e : smin(Ed[q], e, r.S.k === 's' ? 5 : 9); if (e < raw[q]) { raw[q] = e; IDX[q] = o; HW[q] = w[o]; KND[q] = r.S.k === 's' ? 1 : r.S.k === 'b' ? -1 : 0; } }
    if (++done % 6 === 0) yield 0.25 + 0.5 * done / roads.length;
  }
  // --- place i wyspy ---
  const plazas = PLAZAS.map((p) => { const [e, m] = p.at; return { ...p, x: toX(e), z: toZ(m) }; });
  for (const p of plazas) { p.y = 0; if (p.ghost) continue; const c = Math.ceil((p.r + NEAR) / CELL), cx = Math.round((p.x - minX) / CELL), cz = Math.round((p.z - minZ) / CELL); let near = IDX[cz * W + cx]; p.y = near >= 0 ? y[near] : land(-p.x, p.z);
    for (let b = -c; b <= c; b++) for (let a = -c; a <= c; a++) { const X = cx + a, Z = cz + b; if (X < 0 || Z < 0 || X >= W || Z >= H) continue; const q = Z * W + X, d = Math.hypot(minX + X * CELL - p.x, minZ + Z * CELL - p.z), e = d - p.r; if (e > NEAR) continue; const wt = 1 / (0.6 + Math.max(0, e + 1.5)) ** 3; if (IDX[q] < 0) { SY[q] += p.y * wt; SW[q] += wt; KND[q] = p.k === 'b' ? -1 : 0; HW[q] = 12; } else if (p.k === 'b' && e < 0) KND[q] = -1; else if (e < 0 && raw[q] > 0) KND[q] = 0; Ed[q] = Ed[q] > 50 ? e : smin(Ed[q], e, 9); if (p.i) Ed[q] = Math.max(Ed[q], p.i - d); if (e < 9) URB[q] = 129; }
  }
  for (let q = 0; q < N; q++) { if (SW[q]) { const e = Ed[q], s = KND[q] === 1 ? 1 : 0; Y[q] = lerp(SY[q] / SW[q], Y[q], smooth(1.2, s ? 17 : 24, e)) - s * 0.2 * smooth(0.2, 1.2, e) * (1 - smooth(1.6, 3.6, e)); } const c = URB[q]; const far = outside(minZ + ((q / W) | 0) * CELL); URB[q] = c > 128 || (!far && ((c && KND[q] !== 1 && Ed[q] < (c > 64 ? 3.2 : 5)) || (!c && KND[q] !== 1 && Ed[q] < 2.6))) ? 255 : 0; }
  // grunt pod płytą wiaduktu nigdy nie sięga jezdni
  for (const [q, o] of deckAt) { let e = 0; while (e < 6 && hov[o - e - 1] && hov[o + e + 1]) e++; Y[q] = Math.min(Y[q], y[o] - 0.12 - Math.min(1.5, e * 0.25)); }
  { const o = Uint8Array.from(URB); for (let q = W + 1; q < N - W - 1; q++) URB[q] = (o[q - W - 1] + o[q - W] + o[q - W + 1] + o[q - 1] + o[q] + o[q + 1] + o[q + W - 1] + o[q + W] + o[q + W + 1]) / 9; }
  yield 0.8;

  const T = { map, city: true, n, length: n - 1, roads, nodes, plazas, decks, x, y, z, h, k, w, bk, surf, sid, hov, nx, nz, jn, eo, jumps: roads.flatMap((r) => r.jumps), ponds, gates: [], notes: [], mist: [], minX, maxX, minZ, maxZ, winter: false, desert: false, wet: false, grid: { W, H, Ed, HW, KND, URB, Y }, startS: 0, finishS: n };
  // --- odczyt siatek ---
  const at2 = (A, X, Z) => { const fx = clamp((X - minX) / CELL, 0, W - 1.01), fz = clamp((Z - minZ) / CELL, 0, H - 1.01), a = fx | 0, b = fz | 0, s = fx - a, t = fz - b, o = b * W + a; return (A[o] * (1 - s) + A[o + 1] * s) * (1 - t) + (A[o + W] * (1 - s) + A[o + W + 1] * s) * t; };
  const cell = (X, Z) => clamp(Math.round((Z - minZ) / CELL), 0, H - 1) * W + clamp(Math.round((X - minX) / CELL), 0, W - 1);
  T.edgeAt = (X, Z) => at2(Ed, X, Z); T.urbanAt = (X, Z) => at2(URB, X, Z) / 255; T.idxAt = (X, Z) => IDX[cell(X, Z)]; T.roughDist = (X, Z) => { const e = at2(Ed, X, Z); return e > 50 ? 999 : Math.max(0, e); };
  // woda na trasach za miastem: tafla brodu, nad gruntem niższym od niej
  T.pondAt = (X, Z) => { if (!outside(Z)) return null; for (const p of ponds) if ((X - p.x) ** 2 + (Z - p.z) ** 2 < 361) return T.groundAt(X, Z) < p.y - 0.04 ? p : null; return null; };
  T.baseAt = (X, Z) => land(-X, Z); 
  // pas toru tramwajowego (około 2 m od osi): nic tam nie rośnie i nie stoi
  { const S = new Set(), W = 8192; for (const L of TRAM) for (let i = 0; i < L.length - 2; i += 2) { const a = -L[i] / 10, b = L[i + 1] / 10, c = -L[i + 2] / 10 - a, d = L[i + 3] / 10 - b, n = Math.ceil(Math.hypot(c, d) / 1.2) || 1; for (let k = 0; k <= n; k++) { const x = Math.round(a + (c * k) / n), z = Math.round(b + (d * k) / n); for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) if (u * u + v * v < 6) S.add((x + u + 4096) * W + z + v + 4096); } } T.rail = (X, Z) => S.has((Math.round(X) + 4096) * W + Math.round(Z) + 4096); }
  T.mow = (X, Z) => { if (outside(Z)) return 0.8; const r = riverAt(-X, Z); return 0.24 + 0.76 * smooth(-12, 0, r) * (1 - smooth(230, 290, r)); };      // w mieście trawa przycięta, na prawym brzegu dzika
  T.lawn = (X, Z) => T.edgeAt(X, Z) > 0.4 && !T.pondAt(X, Z) && !(outside(Z) && sandy(-X, Z) > 0.25 + 0.5 * vnoise(X / 23, Z / 23, 6)) && !T.rail(X, Z) && T.urbanAt(X, Z) < 0.35 && T.groundAt(X, Z) > 0.25;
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
  const D = {}, deckHit = (px, pz) => { let o = deckAt.get(cell(px, pz)); if (o === undefined) return -1; let r = roads[sid[o]], bd = 1e9; const near = () => { bd = 1e9; for (let q = Math.max(r.a, o - 3), e = Math.min(r.b - 1, o + 3); q <= e; q++) { const d = (px - x[q]) ** 2 + (pz - z[q]) ** 2; if (d < bd) { bd = d; o = q; } } }; near(); if (T.mate) { const d = (px - x[o]) * nx[o] + (pz - z[o]) * nz[o], s = d > 0 ? 1 : -1; if (T.twin(o, s) && Math.abs(d) > T.twin(o, s)) { o = T.mate(o, s); r = roads[sid[o]]; near(); } } const al = (px - x[o]) * Math.sin(h[o]) + (pz - z[o]) * Math.cos(h[o]), q = clamp(o + Math.sign(al), r.a, r.b - 1); D.y = lerp(y[o], y[q], Math.min(1, Math.abs(al))); D.d = (px - x[o]) * nx[o] + (pz - z[o]) * nz[o]; if (Math.abs(D.d) > Math.max(w[o] + 0.7, T.twin(o, D.d > 0 ? 1 : -1) + 0.3) || level < D.y - 0.35) return -1; if (level > 1e8) return o;
    // jezdnie obok siebie na różnej wysokości zachodzą na siebie brzegami: liczy się ta, której oś jest bliżej, inaczej auto wskakuje na sąsiednią
    const g = IDX[cell(px, pz)]; return g >= 0 && sid[g] !== sid[o] && D.y - y[g] > 0.6 && D.y - y[g] < 3.5 && level < D.y + 0.2 && Math.abs((px - x[g]) * nx[g] + (pz - z[g]) * nz[g]) / w[g] < Math.abs(D.d) / w[o] ? -1 : o; };
  T.onDeck = (px, pz) => deckHit(px, pz) >= 0;
  T.heightAt = (px, pz) => (deckHit(px, pz) >= 0 ? D.y : T.groundAt(px, pz));
  T.normalAt = (px, pz, out) => { const e = 0.35, a = T.heightAt(px - e, pz), b = T.heightAt(px + e, pz), c = T.heightAt(px, pz - e), d = T.heightAt(px, pz + e), X = Math.abs(a - b) > 1.2 ? 0 : a - b, Z = Math.abs(c - d) > 1.2 ? 0 : c - d, Y2 = 2 * e, l = Math.hypot(X, Y2, Z); out.x = X / l; out.y = Y2 / l; out.z = Z / l; return out; };
  T.surfaceAt = (px, pz) => { const o = deckHit(px, pz); if (o >= 0) return 4; if (T.pondAt(px, pz)) return 2; const c = cell(px, pz); if (T.edgeAt(px, pz) < 0.35) return KND[c] === 1 ? 0 : KND[c] === -1 ? 5 : 4; if (URB[c] > 128) return 4; return Y[c] < -0.12 ? 2 : 3; };
  T.project = (px, pz, out) => {
    let o = deckHit(px, pz); if (o < 0) o = IDX[cell(px, pz)]; if (o < 0) { out.i = -1; out.d = 999; out.s = 0; out.w = 4; out.surf = 3; return out; }
    const r = roads[sid[o]]; let c = o, bd = 1e18; for (let q = Math.max(r.a, o - 4); q <= Math.min(r.b - 1, o + 4); q++) { const d = (px - x[q]) ** 2 + (pz - z[q]) ** 2; if (d < bd) { bd = d; c = q; } }
    const al = clamp((px - x[c]) * Math.sin(h[c]) + (pz - z[c]) * Math.cos(h[c]), c === r.a ? 0 : -0.5, c === r.b - 1 ? 0 : 0.5); out.i = c; out.f = 0; out.s = c + al; out.d = (px - x[c]) * nx[c] + (pz - z[c]) * nz[c]; out.over = 0; out.w = w[c]; out.y = y[c]; out.bk = bk[c]; out.surf = T.surfaceAt(px, pz); return out;
  };
  T.pointAt = (s, d, out) => { const r = roads[sid[clamp(Math.round(s), 0, n - 1)]], f = clamp(s, r.a, r.b - 1.001), a = f | 0, t = f - a, dh = h[a + 1] - h[a]; out.x = lerp(x[a], x[a + 1], t) + lerp(nx[a], nx[a + 1], t) * d; out.z = lerp(z[a], z[a + 1], t) + lerp(nz[a], nz[a + 1], t) * d; out.h = h[a] + Math.atan2(Math.sin(dh), Math.cos(dh)) * t; out.w = w[a]; out.k = k[a]; out.y = y[a]; return out; };
  // Punkt na tej samej ulicy przed autem, w kierunku jazdy. Fałsz na skrzyżowaniach, placach i na końcu ulicy: tam o torze decyduje tylko gracz.
  T.ahead = (C, look, lane, out) => { const i = C.idx; if (!(i >= 0) || Math.abs(C.d) > w[i] + 4) return false; const r = roads[sid[i]], dir = C.v[0] * Math.sin(h[i]) + C.v[2] * Math.cos(h[i]) < 0 ? -1 : 1, s = i + dir * look; if (s < r.a || s > r.b - 2 || jn[i] < w[i] + 5 || plazas.some((p) => (C.p[0] - p.x) ** 2 + (C.p[2] - p.z) ** 2 < p.r * p.r)) return false; T.pointAt(s, clamp(C.d, -lane * w[i], lane * w[i]), out); return true; };
  T.streetAt = (i) => { if (!(i >= 0)) return ''; const r = roads[sid[i]], P = r.S.parts; let v = r.S.n; if (P) for (let j = 0; j < P.length && P[j] <= (i - r.a) / r.n; j += 2) v = NAMES[P[j + 1]]; return v || ''; };

  // --- skrzyżowania: jak daleko od węzła i od krawędzi innej ulicy leży próbka osi ---
  for (const nd of Object.values(nodes)) { if (nd.use.length < 2) continue; for (const u of nd.use) { const r = roads[u.st]; for (let q = Math.max(r.a, u.q - 90); q < Math.min(r.b, u.q + 90); q++) jn[q] = Math.min(jn[q], Math.abs(q - u.q)); } }
  { const C2 = 24, cells = new Map(), key = (a, b) => a * 4096 + b; for (let o = 0; o < n; o += 2) { const q = key(Math.floor((x[o] - minX) / C2), Math.floor((z[o] - minZ) / C2)); let l = cells.get(q); if (!l) cells.set(q, (l = [])); l.push(o); }
    for (let o = 0; o < n; o++) { const a = Math.floor((x[o] - minX) / C2), b = Math.floor((z[o] - minZ) / C2); let m = 99; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of cells.get(key(a + i, b + j)) || []) if (sid[q] !== sid[o] && Math.abs(y[q] - y[o]) < 2.5 && !(roads[sid[q]].S.deck && roads[sid[o]].S.deck && Math.abs(Math.cos(h[q] - h[o])) > 0.97)) m = Math.min(m, Math.hypot(x[q] - x[o], z[q] - z[o]) - w[q]); for (const p of plazas) if (!p.ghost) m = Math.min(m, Math.hypot(x[o] - p.x, z[o] - p.z) - p.r); eo[o] = m; } }
  // czy krawędź jezdni w tym miejscu styka się z inną jezdnią na tej samej wysokości
  { const cells = new Map(), C4 = 16, key = (a, b) => a * 8192 + b, f = (X, Z) => [Math.floor((X - minX) / C4), Math.floor((Z - minZ) / C4)]; for (let o = 0; o < n; o += 2) { const q = key(...f(x[o], z[o])); if (!cells.has(q)) cells.set(q, []); cells.get(q).push(o); }
    T.beside = (q, side) => { const X = x[q] + nx[q] * side * (w[q] + 0.4), Z = z[q] + nz[q] * side * (w[q] + 0.4), [a, b] = f(X, Z); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of cells.get(key(a + i, b + j)) || []) if (sid[o] !== sid[q] && Math.abs(y[o] - y[q]) < 2 && (x[o] - X) ** 2 + (z[o] - Z) ** 2 < (w[o] + 1) ** 2) return true; return false; }; }
  // bliźniacze wiadukty (dwie jezdnie tej samej ulicy obok siebie, równo): jedna szeroka jezdnia bez barierek i dziury pośrodku. tw = połowa odstępu osi po danej stronie
  { const tw = [new Float32Array(n), new Float32Array(n)], mt = [new Int32Array(n), new Int32Array(n)], cells = new Map(), C8 = 24, key = (a, b) => a * 8192 + b, at = (o) => [Math.floor((x[o] - minX) / C8), Math.floor((z[o] - minZ) / C8)];
    for (let o = 0; o < n; o++) if (hov[o]) { const q = key(...at(o)); if (!cells.has(q)) cells.set(q, []); cells.get(q).push(o); }
    for (let o = 0; o < n; o++) if (hov[o]) { const [a, b] = at(o); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of cells.get(key(a + i, b + j)) || []) { if (sid[q] === sid[o] || roads[sid[o]].S.deck === 'cable' || Math.abs(y[q] - y[o]) > 0.6 || Math.abs(Math.cos(h[q] - h[o])) < 0.97) continue; const dx = x[q] - x[o], dz = z[q] - z[o], lat = dx * nx[o] + dz * nz[o], d = Math.abs(lat); if (Math.abs(dx * Math.sin(h[o]) + dz * Math.cos(h[o])) > 1.2 || d < Math.max(w[o], w[q]) || d > w[o] + w[q] + 3.5) continue; const k = lat > 0 ? 1 : 0; if (!tw[k][o] || d / 2 < tw[k][o]) { tw[k][o] = d / 2; mt[k][o] = q; } } }
    T.twin = (q, side) => tw[side > 0 ? 1 : 0][q]; T.mate = (q, side) => mt[side > 0 ? 1 : 0][q];
    for (let o = 0; o < n; o++) for (const s of [-1, 1]) { const half = T.twin(o, s); for (let d = w[o]; half && d <= half + 0.8; d += 0.5) for (const f of [-0.5, 0.5]) { const q = cell(x[o] + nx[o] * s * d + Math.sin(h[o]) * f, z[o] + nz[o] * s * d + Math.cos(h[o]) * f), was = deckAt.get(q), far = (k) => Math.hypot(minX + (q % W) * CELL - x[k], minZ + Math.floor(q / W) * CELL - z[k]); if (was === undefined || far(o) < far(was)) deckAt.set(q, o); } } }
  // zmyślona trasa za miastem: jej kawałki po kolei, bez rozbiegu przed startem i z wybiegiem za metą
  T.way = (id) => { const o = []; for (const r of roads) if (r.S.way === id) for (let q = r.a + (o.length ? 1 : 0); q < r.b; q++) o.push(q); return o.slice(8, -40); };
  T.mist = trailMist(T);
  // trasa ulicami przez kolejne punkty planu: najkrótsza droga po węzłach, wynik to ciąg próbek w kolejności jazdy
  T.route = (via, dirt) => {
    const near = ([e, m]) => { let bd = 1e18, b = null; for (const nd of Object.values(nodes)) { if (dirt && !nd.use.some((u) => roads[u.st].S.k === 's')) continue; const d = (nd.x + e) ** 2 + (nd.z - m) ** 2; if (d < bd) { bd = d; b = nd; } } return b; }, stops = via.map(near), out = [];
    // stan to węzeł i kierunek wjazdu, żeby trasa nie zawracała w miejscu ani nie jechała pod prąd
    let dir = null; for (let i = 0; i < stops.length - 1; i++) {
      const end = stops[i + 1], S0 = { c: stops[i], d: 0, h: dir, from: null }, best = new Map(), open = new Set([S0]); let fin = null; while (open.size) { let c = null; for (const q of open) if (!c || q.d < c.d) c = q; open.delete(c); if (c.done) continue; c.done = true; if (c.c === end && c.from) { fin = c; break; }
        for (const u of c.c.use) { const r = roads[u.st], j = r.nd.findIndex(([q, nd]) => nd === c.c && r.a + q === u.q); for (const s of [-1, 1]) { const t = r.nd[j + s]; if (!t) continue; const a = r.a + r.nd[j][0], b = r.a + t[0], len = Math.abs(b - a), hs = (q) => h[clamp(q, r.a, r.b - 1)] + (s < 0 ? Math.PI : 0), k = c.h === null ? 1 : Math.cos(hs(a + s * Math.min(6, len >> 1)) - c.h);
          const d = c.d + len * (dirt ? (r.S.k === 's' ? 1 : 6) : r.S.k === 's' ? 5 : r.S.w < 7 ? 1.25 : 1) * (r.S.one && s < 0 ? 4 : 1) + (k < -0.5 ? 600 : k < 0.3 ? 25 : 0), key = b, old = best.get(key + s * 0.25); if (old && old.d <= d) continue; if (old) open.delete(old); const n = { c: t[1], d, h: hs(b - s * Math.min(6, len >> 1)), from: c, a, b }; best.set(key + s * 0.25, n); open.add(n); } } }
      if (!fin) throw new Error('Brak drogi ' + via[i] + ' - ' + via[i + 1]); dir = fin.h; const legs = []; for (let c = fin; c.from; c = c.from) legs.unshift(c); for (const { a, b } of legs) { const d = Math.sign(b - a); for (let q = a; q !== b; q += d) out.push(q); }
    } return out; };
  T.finishS = n; T.startS = roads.find((r) => r.S.n === SPAWN.street).a + SPAWN.s;
  return T;
}
export const cityNow = () => { const it = buildCity(); let r; while (!(r = it.next()).done); return r.value; };
