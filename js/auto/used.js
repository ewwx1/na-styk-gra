// Części ze złomowiska: unikaty, których sklep nie sprzedaje, i zużycie. Bez grafiki.
// Zużyta część ma stan w identyfikatorze, „z_47_b2” to zaciski w stanie 47%. Dzięki temu przechodzi przez zapis, magazyn i sieć jak każda inna.
// as: czyją bryłę i śruby ma część
export const RARE = {
  engine: {
    u_r5s: { as: 'r5v', name: 'R5 2.1 20V z grupy B', cyl: 5, nm: 262, nt: 4900, kw: 172, np: 7400, red: 8400, idle: 1100, mass: 140, cost: 16000, cap: 0.6, snd: 'r5', cov: 'red', note: 'Aluminiowy blok z rajdówki, zniesie o 0,6 bar więcej' },
    u_w3: { as: 'w2', name: 'Wankel 2.0 z wyścigów', cyl: 4, lay: 'w', nm: 300, nt: 6100, kw: 238, np: 8500, red: 9800, idle: 1300, mass: 138, cost: 19000, cap: 0.2, snd: 'w2', cov: 'gold', note: 'Trzeci wirnik, prawie dziesięć tysięcy obrotów' },
    u_v8f: { as: 'v8', name: 'V8 4.0 z płaskim wałem', cyl: 8, lay: 'v', nm: 432, nt: 5700, kw: 305, np: 8000, red: 8900, idle: 1000, mass: 178, cost: 24000, snd: 'v8', cov: 'gold', note: 'Trzydzieści kilo lżejszy od zwykłego V8 i kręci się dużo wyżej' },
  },
  turbo: { u_tb: { as: 't3', name: 'Turbina z grupy B', max: 2.0, spool: 0.44, lag: 0.62, mass: 21, choke: 0, cost: 11500, note: 'Ciśnienie dużej turbiny, wstaje jak średnia' } },
  gearbox: { u_g7: { as: 'g6', name: '7-biegowa z prototypu', r: [0.27, 0.38, 0.49, 0.61, 0.74, 0.87, 1], shift: 0.045, cap: 1300, mass: 41, cost: 15000, note: 'Zmiana 0,045 s i siedem ciasnych przełożeń' } },
  brk: { u_bc: { as: 'b3', name: 'Tarcze karbonowe', lim: 1.06, pen: 0, k: 1.32, mass: 21, size: 1.3, cost: 14000, note: 'Najkrótsza droga hamowania i 13 kg mniej od seryjnych' } },
  susp: { u_sr: { as: 'dw', name: 'Zawieszenie fabrycznej rajdówki', grip: 1.045, rear: 0.99, travel: 0.33, c: 1.22, roll: 0.78, mass: 72, cost: 14500, note: 'Lżejsze od podwójnych wahaczy i trzyma mocniej' } },
  diff: { u_da: { as: 'd2', name: 'Aktywna szpera', lim: 1.05, pen: 0, rear: 0.997, mass: 7, cost: 12000, note: 'Najlepszy ciąg bez nerwowego tyłu' } },
};
// w: ile części brakuje do nowej, od 0 do 1
const n3 = (v) => +v.toFixed(3), WORN = {
  engine: (v, w) => ({ nm: Math.round(v.nm * (1 - 0.24 * w)), kw: Math.round(v.kw * (1 - 0.28 * w)), cap: n3((v.cap || 0) - 0.3 * w) }), turbo: (v, w) => ({ max: n3(v.max * (1 - 0.3 * w)), lag: n3(v.lag * (1 + 0.6 * w)) }), sc: (v, w) => ({ max: n3(v.max * (1 - 0.3 * w)), loss: n3(v.loss * (1 + 0.8 * w)) }),
  gearbox: (v, w) => ({ shift: n3(v.shift * (1 + 1.2 * w)), cap: Math.round(v.cap * (1 - 0.35 * w)) }), exh: (v, w) => ({ k: n3(v.k - 0.06 * w), lag: n3(v.lag + 0.1 * w) }), intake: (v, w) => ({ k: n3(v.k - 0.03 * w), hi: n3(v.hi * (1 - w)) }), ecu: (v, w) => ({ k: n3(v.k - 0.05 * w) }),
  brk: (v, w) => ({ k: n3(v.k * (1 - 0.12 * w)), lim: n3(v.lim - 0.07 * w), pen: n3(v.pen + 0.05 * w) }), susp: (v, w) => ({ grip: n3(v.grip - 0.045 * w), roll: n3(v.roll + 0.12 * w) }), tyre: (v, w) => ({ sum: n3(v.sum - 0.07 * w), mud: n3(v.mud - 0.07 * w), sand: n3(v.sand - 0.07 * w), snow: n3(v.snow - 0.07 * w), ice: n3(v.ice - 0.1 * w) }), cool: (v, w) => ({ cap: n3(v.cap * (1 - w)), k: n3(v.k - 0.02 * w) }), clutch: (v, w) => ({ k: n3(v.k + 0.3 * w) }), diff: (v, w) => ({ lim: n3(v.lim - 0.06 * w), pen: n3(v.pen + 0.04 * w) }),
};
export const WEARS = Object.keys(WORN), usedId = (id, cond) => (cond >= 97 ? id : `z_${Math.max(20, Math.round(cond))}_${id}`);
// [stan w procentach, część w pełni sprawna]
export const stateOf = (id) => { const m = /^z_(\d\d)_(.+)$/.exec(id); return m ? [+m[1], m[2]] : [100, id]; };
export function worn(K, kind, id) {
  const [c, b] = stateOf(id); if (c === 100 || c < 20 || c > 96 || !WORN[kind] || /^[zx]_/.test(b) || !Object.hasOwn(K, b)) return null; const v = K[b]; if (!v.cost) return null; return { ...v, ...WORN[kind](v, 1 - c / 100), as: v.as || b, name: `${v.name}, stan ${c}%`, cost: Math.round(v.cost * c / 100), used: c, found: true };
}
