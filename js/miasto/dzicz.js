// Za miastem: zmyślone trasy w czterech rogach mapy, na pasach ziemi na północ i południe od prawdziwej Warszawy. Same dane i kształt wzgórz.
// Współrzędne jak w plan.js: metry na wschód i północ od ronda de Gaulle'a.
import { smooth, vnoise } from '../noise.js';

export const NORTH = 2250, SOUTH = -2150, STRIP = 550;                       // granice prawdziwego miasta i szerokość pasów

// Wzgórza i niecki: wschód, północ, promienie, wysokość
const HILLS = [
  [-1590, 2520, 300, 250, 40],                                               // góra Serpentyny
  [2030, 2570, 620, 420, 17], [2030, 2560, 330, 240, -24], [2420, 2720, 150, 140, 11], [1690, 2490, 120, 140, 8],   // wyrobisko i hałdy Żwirowni
  [1980, -2400, 110, 90, 6], [2300, -2380, 130, 90, 8], [2200, -2620, 120, 90, 7], [2440, -2530, 90, 120, 6], [1880, -2560, 90, 100, 6],   // Wydmy
  [-1900, -2500, 200, 200, 9], [-1500, -2520, 190, 190, 7],                  // Leśna pętla
  [720, 2580, 1000, 420, 9], [600, 2680, 240, 130, 8], [1040, 2660, 220, 150, 10], [1260, 2480, 200, 130, 9], [260, 2620, 150, 130, 7],   // Wąwóz
  [-560, -2480, 240, 150, 9], [120, -2560, 230, 150, 10], [650, -2470, 220, 140, 8], [1230, -2500, 230, 140, 10],   // Stary trakt
];
// Piasek zamiast trawy: środek i promienie; te same liczby czyta shader gruntu
export const SAND = [[2010, 2545, 420, 300], [2180, -2450, 440, 300]];
export const sandy = (e, n) => { let v = 0; for (const [a, b, r, s] of SAND) v = Math.max(v, 1 - smooth(0.62, 1, Math.hypot((e - a) / r, (n - b) / s))); return v; };
export const outside = (n) => n > NORTH || n < SOUTH;
export function wild(e, n) {
  const m = Math.max(n - NORTH, SOUTH - n); if (m <= 0) return 0; const k = smooth(0, 90, m); let y = 2.2 * vnoise(e / 90, n / 90, 17) + 1.1 * vnoise(e / 37, n / 37, 18);
  for (const [a, b, r, s, h] of HILLS) { const d = ((e - a) / r) ** 2 + ((n - b) / s) ** 2; if (d < 1) y += h * (1 - d) ** 2; } return y * k;
}

// gładka krzywa przez punkty (Catmull-Rom)
const curve = (P) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], m = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 6)); for (let j = 0; j < m; j++) { const t = j / m, f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); o.push([f(0), f(1)]); } } o.push(P.at(-1)); return o; };

// w: szerokość; wood: gęstość lasu przy trasie; hop: odstęp hopek w metrach i ich wysokość; nar: odstęp zwężeń, szerokość i wygląd bram; wave: fale na drodze; dip: jak głęboko droga wcina się w ziemię
// ford: co ile metrów najwyżej jeden bród; fog: ile płatów mgły poza tymi nad wodą
// parts: [nawierzchnia, numer ostatniego punktu]; link: dojazdy z miasta, [punkt początku, numer punktu trasy], a koniec: [nazwa ulicy, przy którym punkcie]
export const TRAILS = [
  { id: 'serp1', n: 'Serpentyna', w: 7.6, wood: 0.1, nar: [380, 4.8, 'slup'], ford: 1300, fog: 2, parts: [['a', 99]], from: ['Nowiniarska', -1231, 2269], P: [[-1255, 2335], [-1330, 2312], [-1440, 2318], [-1560, 2312], [-1670, 2322], [-1728, 2350], [-1680, 2376], [-1570, 2366], [-1470, 2376], [-1424, 2404], [-1470, 2431], [-1580, 2420], [-1680, 2433], [-1722, 2462], [-1680, 2490], [-1590, 2482], [-1515, 2496], [-1500, 2540], [-1560, 2570], [-1650, 2562], [-1740, 2590], [-1775, 2670], [-1710, 2735], [-1600, 2720], [-1510, 2660], [-1400, 2650], [-1330, 2580], [-1350, 2490], [-1300, 2420], [-1215, 2440], [-1160, 2390]] },
  { id: 'zwir1', n: 'Żwirownia', w: 6.6, wood: 0.02, hop: [165, 1.2], nar: [250, 4.6, 'glaz'], ford: 1000, fog: 2, parts: [['s', 99]], from: ['Markowska', 1677, 2230], P: [[1690, 2300], [1770, 2345], [1880, 2325], [2010, 2345], [2140, 2325], [2270, 2370], [2350, 2470], [2330, 2590], [2250, 2690], [2120, 2745], [1980, 2735], [1860, 2690], [1800, 2590], [1830, 2480], [1930, 2425], [2060, 2435], [2165, 2490], [2190, 2590], [2110, 2650], [2000, 2640], [1925, 2580], [1955, 2515], [2030, 2525]] },
  { id: 'las1', n: 'Leśna pętla', w: 5.8, wood: 0.3, hop: [240, 0.9], nar: [190, 4.3, 'pnie'], ford: 900, fog: 3, parts: [['s', 99]], from: ['Ondraszka', -1683, -2083], P: [[-1690, -2235], [-1750, -2285], [-1840, -2265], [-1925, -2300], [-1965, -2380], [-1920, -2450], [-1830, -2415], [-1760, -2440], [-1765, -2520], [-1850, -2550], [-1935, -2590], [-1900, -2670], [-1790, -2675], [-1700, -2620], [-1660, -2530], [-1690, -2440], [-1660, -2350], [-1580, -2360], [-1555, -2450], [-1595, -2550], [-1545, -2650], [-1440, -2660], [-1385, -2580], [-1430, -2490], [-1420, -2390], [-1470, -2300], [-1560, -2270]] },
  { id: 'wydmy1', n: 'Wydmy', w: 7.4, wood: 0.05, wave: [0.5, 52], hop: [300, 1.1], nar: [280, 4.8, 'slup'], ford: 1200, fog: 2, parts: [['s', 99]], from: ['Pod Kopcem', 2487, -2164], P: [[2470, -2235], [2400, -2300], [2290, -2290], [2180, -2255], [2075, -2300], [2045, -2400], [2120, -2475], [2240, -2455], [2350, -2400], [2455, -2430], [2495, -2530], [2430, -2625], [2310, -2625], [2205, -2560], [2095, -2570], [2005, -2650], [1890, -2640], [1840, -2545], [1900, -2450], [1905, -2350], [1840, -2275]] },
  { id: 'wawoz1', n: 'Wąwóz', w: 6.8, wood: 0.16, hop: [200, 1.3], nar: [150, 4.3, 'glaz'], ford: 1000, fog: 4, dip: 3.2, parts: [['s', 99]], from: ['Wybrzeże Helskie', 80, 2423], P: [[125, 2465], [220, 2510], [350, 2490], [460, 2410], [590, 2370], [730, 2390], [815, 2470], [770, 2560], [650, 2590], [520, 2565], [400, 2595], [330, 2685], [390, 2775], [520, 2790], [680, 2735], [830, 2695], [960, 2735], [1090, 2785], [1220, 2745], [1265, 2650], [1180, 2570], [1060, 2545], [980, 2460], [1020, 2365], [1140, 2335], [1290, 2360], [1390, 2440], [1430, 2560], [1460, 2670], [1560, 2720]], to: ['zwir1', 0] },
  { id: 'trakt1', n: 'Stary trakt', w: 7, wood: 0.14, hop: [210, 1.2], nar: [170, 4.4, 'brama'], ford: 700, fog: 3, parts: [['b', 11], ['s', 21], ['a', 99]], from: ['Stanisława Rychlińskiego', -869, -2091], P: [[-850, -2240], [-760, -2330], [-640, -2380], [-520, -2350], [-400, -2320], [-290, -2380], [-270, -2490], [-350, -2570], [-460, -2595], [-470, -2670], [-370, -2690], [-240, -2655], [-110, -2600], [0, -2520], [60, -2410], [170, -2350], [300, -2380], [380, -2470], [470, -2560], [600, -2590], [730, -2545], [800, -2440], [910, -2380], [1030, -2415], [1090, -2510], [1180, -2600], [1310, -2620], [1430, -2560], [1490, -2450], [1570, -2360], [1680, -2315], [1760, -2280], [1789, -2233]], to: ['Solec', 1789, -2233] },
];

// Ulice dla siatki dróg. Węzły dostają numery od 9000, żeby nie zderzyć się z danymi mapy.
export function trailStreets(streets) {
  const out = [], tie = ([n, e, m], id) => { let best = null, bd = 9; for (const s of streets) if (s.n === n) for (const i of [0, s.p.length - 1]) { const d = Math.hypot(s.p[i][0] - e, s.p[i][1] - m); if (d < bd) { bd = d; best = [s, i]; } } const [s, i] = best; for (let j = 0; j < s.nd.length; j += 2) if (s.nd[j] === i) return [s.p[i], s.nd[j + 1]]; s.nd.push(i, id); return [s.p[i], id]; };
  TRAILS.forEach((t, k) => {
    const id = 9000 + k * 10, [a, na] = tie(t.from, id), P = t.P.map((p) => [...p]), last = P.length - 1; let end = null; if (t.to?.length > 2) { end = tie(t.to, id + 1); P[last] = [...end[0]]; }
    const C = curve(P), at = (i) => { let b = 0, bd = 1e9; C.forEach((c, q) => { const d = Math.hypot(c[0] - P[i][0], c[1] - P[i][1]); if (d < bd) { bd = d; b = q; } }); return b; };
    out.push({ n: 'Dojazd: ' + t.n, k: t.parts[0][0] === 'a' ? 'a' : 's', w: 6, one: false, wild: t, link: 1, p: curve([a, [(a[0] + P[0][0]) / 2, (a[1] + P[0][1]) / 2], P[0]]), nd: [0, na, -1, id + 2] });
    let from = 0; t.parts.forEach(([kind, to], j) => { const e = Math.min(to, last), q0 = at(from), q1 = at(e), fin = e === last; out.push({ n: t.n, k: kind, w: t.w, one: false, wild: t, way: t.id, p: C.slice(q0, q1 + 1), nd: [0, id + 2 + j, -1, fin && end ? end[1] : id + 3 + j] }); from = e; });
    if (t.to?.length === 2) { const o = TRAILS.findIndex((q) => q.id === t.to[0]); out.push({ n: 'Dojazd: ' + t.n, k: 's', w: 6, one: false, wild: t, link: 1, p: curve([P[last], [(P[last][0] + TRAILS[o].P[0][0]) / 2 - 20, (P[last][1] + TRAILS[o].P[0][1]) / 2], TRAILS[o].P[0]]), nd: [0, id + 2 + t.parts.length, -1, 9000 + o * 10 + 2] }); }
  });
  for (const s of out) for (let j = 0; j < s.nd.length; j += 2) if (s.nd[j] < 0) s.nd[j] = s.p.length - 1; return out;
}

// Brody, hopki i zwężenia: miejsca wynikają z krzywizny i z terenu, żeby nic nie stało w zakręcie, a woda leżała w dołku, nie na zboczu.
// K: krzywizna próbek, n: ich liczba, H: wysokość drogi, low: najniższy grunt obok drogi
export function features(t, K, n, H, low) {
  const flat = (a, b, m) => { for (let q = Math.max(0, a); q < Math.min(n, b); q++) if (Math.abs(K(q)) > m) return false; return true; }, hops = [], nars = [], fords = [];
  if (t.ford) {
    const all = []; for (let c = 110; c < n - 110; c += 3) { if (!flat(c - 26, c + 26, 0.016)) continue; let y = 1e9, top = -1e9, up = 0; for (let q = c - 26; q <= c + 26; q++) y = Math.min(y, H[q], low[q]); for (let q = c - 44; q <= c + 44; q++) top = Math.max(top, H[q]); if (top - y > 2.1) continue; const cut = H[c] - y; if (cut > 1.2) continue; for (const d of [-90, -60, -30, 30, 60, 90]) up += H[Math.max(0, Math.min(n - 1, c + d))] - H[c]; all.push({ c, y: y - 0.3, v: up / 6 - cut }); }
    all.sort((a, b) => b.v - a.v); const most = Math.max(1, Math.round(n / t.ford)); for (const f of all) if (fords.length < most && fords.every((q) => Math.abs(q.c - f.c) > t.ford * 0.45)) fords.push(f); fords.sort((a, b) => a.c - b.c);
  }
  if (t.hop) for (let c = 60; c < n - 90; c++) if (flat(c - 22, c + 34, 0.013) && fords.every((f) => c < f.c - 72 || c > f.c + 58)) { hops.push({ c, h: t.hop[1] * (0.85 + 0.3 * ((c * 7) % 10) / 10) }); c += t.hop[0]; }
  if (t.nar) for (let c = 90; c < n - 60; c++) if (flat(c - 14, c + 14, 0.02) && hops.every((h) => c < h.c - 46 || c > h.c + 86) && fords.every((f) => Math.abs(c - f.c) > 48)) { nars.push({ c, w: t.nar[1] / 2, look: t.nar[2] }); c += t.nar[0]; } return { hops, nars, fords };
}

// Mgła na trasach: nad każdym brodem i w najniższych miejscach drogi, co najmniej 240 m od siebie
export function trailMist(T) {
  const out = []; for (const t of TRAILS) {
    const P = T.way(t.id), own = [], put = (i, r) => { if (own.every((m) => Math.abs(m.i - i) > 240)) own.push({ i, s: P[i], x: T.x[P[i]], y: T.y[P[i]], z: T.z[P[i]], r, id: t.id }); };
    for (const p of T.ponds) if (p.id === t.id) put(P.indexOf(p.q), 44); const most = own.length + t.fog, low = []; for (let i = 170; i < P.length - 130; i += 5) { let up = 0; for (const d of [-90, -60, -30, 30, 60, 90]) up += T.y[P[i + d]] - T.y[P[i]]; low.push([up, i]); } low.sort((a, b) => b[0] - a[0]); for (const [, i] of low) if (own.length < most) put(i, 38); out.push(...own);
  } return out;
}

// Ciasne zakręty drogi: [początek, koniec, strona]; to przed nimi stoją znaki
const bends = (T, r) => { const o = []; for (let q = r.a + 3; q < r.b - 3; q++) { if (Math.abs(T.k[q]) < 0.021) continue; const s = Math.sign(T.k[q]), a = q; let sum = 0; while (q < r.b - 3 && T.k[q] * s > 0.012) sum += Math.abs(T.k[q++]); if (sum > 0.75) o.push([a, q, s]); } return o; };
// Wszystko, przed czym trasa ostrzega. s, e: próbki drogi; w przejeździe te same miejsca trafiają do podpowiedzi na ekranie i do głosu
export function dangers(T, r) {
  const f = r.ft, o = []; if (!f) return o; for (const h of f.hops) o.push({ type: 'jump', s: r.a + h.c - 6, e: r.a + h.c + 20, big: h.h > 1.3 }); for (const g of f.nars) o.push({ type: 'narrow', s: r.a + g.c - 12, e: r.a + g.c + 12 }); for (const g of f.fords) o.push({ type: 'water', s: r.a + g.c - 12, e: r.a + g.c + 14 });
  for (const m of T.mist) if (m.id === r.S.way && m.s >= r.a && m.s < r.b) o.push({ type: 'mist', s: Math.max(r.a, Math.round(m.s - m.r * 0.85)), e: Math.round(m.s + m.r * 0.6) }); return o.sort((a, b) => a.s - b.s);
}
// te same miejsca jako numery punktów przejazdu
export const trailNotes = (T, path) => { const at = new Map(path.map((q, i) => [q, i])); return T.roads.flatMap((r) => dangers(T, r)).filter((d) => at.has(d.s)).map((d) => ({ ...d, s: at.get(d.s), e: at.get(d.s) + d.e - d.s })); };

// Rzeczy przy trasach: głazy, bramy, zapory i stosy pni na zwężeniach, znaki ostrzegawcze, tablice w ciasnych zakrętach, bramki startu i mety
export function trailThings(T) {
  const rocks = [], gates = [], sides = [], boards = [], arches = [], signs = [], on = (q, d) => { const p = T.pointAt(q, d, {}); return { x: p.x, z: p.z, h: p.h, y: T.groundAt(p.x, p.z) }; }, clear = (p, m) => T.edgeAt(p.x, p.z) > m;
  for (const r of T.roads) if (r.S.way) {
    for (const g of r.ft.nars) { const q = r.a + g.c; if (g.look === 'brama') gates.push({ ...on(q, 0), w: T.w[q], q }); else if (g.look !== 'glaz') { for (const s of [-1, 1]) sides.push({ ...on(q, s * (T.w[q] + 0.8)), s, look: g.look, q }); } else for (const s of [-1, 1]) for (let j = -2; j <= 2; j++) { const e = q + j * 3, R = 0.75 + 0.35 * (((e * 13 + s * 5) % 7) / 7), p = on(e, s * (T.w[e] + R + 0.15)); if (clear(p, R * 0.8)) rocks.push({ ...p, r: R, seed: e * 2 + s }); } }
    const bend = bends(T, r); for (const [a, b, s] of bend) for (let q = a; q < b; q += 7) { const p = on(q, -s * (T.w[q] + 1.7)); if (clear(p, 1.1)) boards.push({ ...p, s }); }
    // znak stoi po prawej, 55 m przed miejscem; gdy dwa wypadają obok siebie, wiszą na jednym słupku
    const list = [...dangers(T, r), ...bend.map(([a, , s]) => ({ type: s > 0 ? 'right' : 'left', s: a }))].sort((a, b) => a.s - b.s); let last = null; for (const d of list) { const q = Math.max(r.a + 4, d.s - 55); if (last && q - last.q < 16 && last.t.length < 2) { last.t.push(d.type); continue; } for (const u of [0, 5, -5, 10]) { const e = Math.max(r.a + 2, q + u), p = on(e, T.w[e] + 1.5); if (!clear(p, 0.9) || rocks.some((o) => (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < (o.r + 0.4) ** 2)) continue; signs.push((last = { ...p, q: e, t: [d.type], id: r.S.way })); break; } }
  }
  for (const t of TRAILS) { const P = T.way(t.id); for (const [q, n] of [[P[16], t.n.toUpperCase()], [P[P.length - 5], 'META']]) arches.push({ ...on(q, 0), w: T.w[q] + 0.9, t: n, road: T.y[q] }); } return { rocks, gates, sides, boards, arches, signs };
}
