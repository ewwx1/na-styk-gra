// Mistrzostwa: kolejność odcinków, czasy rywali, klasyfikacja i serwis z limitem czasu. Bez grafiki.
import { clamp, hash2 } from '../noise.js';
import { KEYS, fix, minutes, readDamage } from '../auto/damage.js';

export const CUPS = {
  las: { id: 'las', name: 'Puchar Lasu', note: 'Szuter w dzień, w deszczu i w nocy', maps: ['bory', 'kamionka', 'bory2'], money: [9000, 6000, 3800] },
  zima: { id: 'zima', name: 'Puchar Zimy', note: 'Śnieg, lód i nocna Grań', maps: ['przelecz2', 'gran', 'przelecz'], money: [14000, 9300, 5800] },
  pustynia: { id: 'pustynia', name: 'Puchar Pustyni', note: 'Szybkie wydmy i najdłuższy odcinek w grze', maps: ['wydmy', 'kanion'], money: [14000, 9300, 5800] },
  rajd: { id: 'rajd', name: 'Rajd Na styk', note: 'Las, śnieg i pustynia jednym autem', maps: ['gran', 'bory', 'kamionka', 'wydmy', 'bory2', 'przelecz'], money: [25000, 16500, 10500] },
};
// czas seryjnego W201 prowadzonego przez kierowcę testowego [s]; od niego liczą się czasy rywali
export const REF = { bory: 93.4, przelecz: 339.7, kamionka: 178.4, gran: 72.9, bory2: 143.5, przelecz2: 269.2, wydmy: 208.3, kanion: 466.8 };
// progi medali [s] i liczba minut pokazywana w menu wynikają z czasu odniesienia, żeby każdy odcinek był równie trudny
export const medals = (m) => [0.915, 1.02, 1.2].map((k) => Math.round(REF[m] * k));
export const about = (...maps) => Math.max(1, Math.round(maps.reduce((a, m) => a + REF[m] * 1.02, 0) / 60));
// nagroda rośnie z długością: półtorej minuty to stawka podstawowa, krótszy odcinek nie płaci mniej
export const pays = (m) => Math.max(1, REF[m] / 93);
const REV = 2;   // zmiana odcinków unieważnia puchar zaczęty na starym układzie
export const DRIVERS = [{ name: 'Kruk', base: 'quattro', k: 0.97 }, { name: 'Sowa', base: 'delta', k: 1.0 }, { name: 'Bielik', base: 'w201', k: 1.03 }, { name: 'Czapla', base: 'p911', k: 1.07 }, { name: 'Dudek', base: 'w201', k: 1.12 }];
const FIELD = { easy: 1.10, normal: 1.03, hard: 0.96 };
// Puchar od 1.52 to wyścig na trasie: czterech botów z tą samą fizyką co w wyścigu ze znajomymi. STOCK: wszyscy, gracz też, jadą seryjnymi autami;
// po zmianie na false nowy puchar gracz jedzie swoim autem z garażu. Puchar zapisany bez `race` kończy się po staremu, na czas.
export const STOCK = true, GRID = 4;
// umiejętność botów (Kruk, Sowa, Bielik, Czapla) na poziomie rywali; przy 0.86 kierowca testowy robi czas odniesienia
export const RIVALS = { easy: 'Łatwi', normal: 'Średni', hard: 'Trudni' };
export const SKILL = { easy: [0.6, 0.55, 0.5, 0.45], normal: [0.86, 0.78, 0.72, 0.66], hard: [1.08, 1.02, 0.96, 0.9] };
export const SERVICE_MIN = 45, LATE = 10;               // minuty serwisu i kara za każdą dodatkową [s]

export const newCup = (id, car, lvl, seed = Date.now() % 100000, race = null) => ({ id, v: REV, car, lvl, seed, i: 0, mine: [], late: 0, used: 0, dmg: null, open: false, ...(race && { race: true, stock: STOCK, base: race.base, bots: race.bots, field: [] }) });
export function readCup(c) { if (!c || c.v !== REV || !CUPS[c.id] || !Array.isArray(c.mine) || !(c.lvl in FIELD)) return null; const i = clamp(c.i | 0, 0, CUPS[c.id].maps.length); return { ...c, i, mine: c.mine.slice(0, i).map((v) => (Number.isFinite(+v) ? +v : 600)), late: Math.max(0, +c.late || 0), used: Math.max(0, +c.used || 0), dmg: c.dmg ? readDamage(c.dmg) : null, open: !!c.open, ...(c.race && { race: true, stock: !!c.stock, bots: c.bots in SKILL ? c.bots : c.lvl, field: Array.from({ length: i }, (_, s) => Array.from({ length: GRID }, (_, k) => (Number.isFinite(+c.field?.[s]?.[k]) ? +c.field[s][k] : 600))) }) }; }
// Czas rywala: poziom kierowcy, forma dnia i rzadki pech. Zależy tylko od ziarna, więc odświeżenie strony go nie zmienia.
export function rivalTime(cup, d, i) { const m = CUPS[cup.id].maps[i], h = hash2(cup.seed + d * 31, i * 17 + 3, 5), bad = hash2(cup.seed + d * 7, i * 13 + 1, 9); return REF[m] * DRIVERS[d].k * FIELD[cup.lvl] * (0.982 + 0.036 * h) + (bad < 0.07 ? 14 + bad * 300 : 0); }
export function table(cup, name) {
  const n = cup.mine.length, sum = (f) => { let t = 0; for (let i = 0; i < n; i++) t += f(i); return t; };
  const at = cup.race ? (k, i) => cup.field[i][k] : (k, i) => rivalTime(cup, k, i);
  const rows = [{ name, me: true, k: -1, t: sum((i) => cup.mine[i]) + cup.late, last: cup.mine[n - 1] }, ...DRIVERS.slice(0, cup.race ? GRID : DRIVERS.length).map((d, k) => ({ name: d.name, base: d.base, k, t: sum((i) => at(k, i)), last: n ? at(k, n - 1) : 0 }))];
  return rows.sort((a, b) => a.t - b.t);
}
export const place = (cup) => table(cup, '').findIndex((r) => r.me) + 1;
export const over = (cup) => cup.i >= CUPS[cup.id].maps.length;
export function finishStage(cup, t, dmg, field) { cup.mine.push(+t.toFixed(3)); if (cup.race) cup.field.push(field.map((v) => +v.toFixed(3))); cup.i++; cup.dmg = readDamage(dmg); cup.used = 0; cup.open = !over(cup); return cup; }
// Naprawa zużywa minuty. Po przekroczeniu limitu każda minuta kosztuje sekundy w klasyfikacji.
export function repair(cup, k) { const m = minutes(cup.dmg, k); if (!m || !cup.open) return 0; const before = Math.max(0, cup.used - SERVICE_MIN); cup.used += m; cup.late += (Math.max(0, cup.used - SERVICE_MIN) - before) * LATE; fix(cup.dmg, k); return m; }
export const left = (cup) => SERVICE_MIN - cup.used;
export const prizeOf = (cup) => CUPS[cup.id].money[place(cup) - 1] || 1000;
export const todo = (d) => KEYS.filter((k) => minutes(d, k) > 0);
