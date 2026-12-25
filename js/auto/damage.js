// Uszkodzenia: co się psuje od uderzenia i jak psuje jazdę. Bez grafiki, działa też w Node.
import { clamp, lerp } from '../noise.js';

export const PARTS = {
  rad: { name: 'Chłodnica', min: 9, cost: 600, bad: 'Silnik się grzeje i traci moc' },
  eng: { name: 'Silnik', min: 16, cost: 1600, bad: 'Mniej mocy' },
  gear: { name: 'Skrzynia', min: 12, cost: 1100, bad: 'Wolniejsza zmiana biegów' },
  susp: { name: 'Zawieszenie', min: 12, cost: 900, bad: 'Ściąga na bok i gorzej trzyma' },
  wheel: { name: 'Koło', min: 4, cost: 250, bad: 'Kapeć: opór i brak przyczepności' },
  body: { name: 'Nadwozie', min: 10, cost: 700, bad: 'Większy opór powietrza' },
};
// do tego stanu naprawia darmowa prowizorka
export const PATCH = 0.35;
export const KEYS = Object.keys(PARTS);
export const clean = () => ({ rad: 0, eng: 0, gear: 0, susp: 0, wheel: 0, body: 0, side: 0, at: 0 });
// zapis bywa stary albo zepsuty, a stan z sieci jest cudzy
export function readDamage(o) { const d = clean(); for (const k of KEYS) { const v = Number(o?.[k]); d[k] = Number.isFinite(v) ? clamp(v, 0, 1) : 0; } d.side = Math.sign(Number(o?.side) || 0); d.at = clamp(o?.at | 0, 0, 3); return d; }
export const worst = (d) => KEYS.reduce((a, k) => Math.max(a, d[k]), 0);
export const broken = (d) => KEYS.filter((k) => d[k] >= 0.05);

// mnożniki dla fizyki; liczone tylko wtedy, gdy stan się zmieni
export function effects(d) {
  const w = [1, 1, 1, 1], flat = d.wheel > 0.5; w[d.at] -= d.wheel * (flat ? 0.38 : 0.16);
  const s = d.side > 0 ? 0 : 1; if (d.side) { w[s] -= d.susp * 0.14; w[s + 2] -= d.susp * 0.10; }
  return { pow: 1 - 0.4 * d.eng, shift: 1 + 1.8 * d.gear, cd: 0.28 * d.body, roll: flat ? 0.035 * d.wheel : 0, w, pull: (d.side ? d.side * 0.030 * d.susp : 0) + (flat ? (d.at % 2 ? 1 : -1) * 0.014 : 0), hold: 1 - 0.09 * d.susp - (flat ? 0.12 * d.wheel : 0) };
}
const NONE = effects(clean());
export function setDamage(C, d) { C.dmg = readDamage(d); C.fx = worst(C.dmg) > 0 ? effects(C.dmg) : NONE; C.heat = 0; C.stun = 0; return C; }

// Uderzenie: x, z to miejsce w układzie auta (x w lewo, z w przód), dv to skok prędkości [m/s].
// Poniżej 2 m/s zostają tylko rysy, od ok. 16 m/s część jest do wymiany.
export function hurt(C, x, z, dv) {
  const k = (C.frail ?? 1) * Math.pow(clamp((dv - 2) / 14, 0, 1), 1.25); if (k <= 0) return 0;
  const d = C.dmg, a = clamp(z / (C.spec.L / 2), -1, 1), b = clamp(x / (C.spec.W / 2), -1, 1), front = clamp((a - 0.35) / 0.4, 0, 1), rear = clamp((-a - 0.35) / 0.4, 0, 1), side = Math.abs(b) > 0.55 ? 1 - Math.max(front, rear) * 0.55 : 0, add = (p, v) => { d[p] = Math.min(1, d[p] + v * k); };
  add('body', 0.75); add('rad', front * 1.15); add('eng', front * 0.35); add('gear', rear * 0.9); add('susp', side * 1.0 + 0.2 * front);
  if (side) { d.side = b > 0 ? 1 : -1; if (Math.abs(a) > 0.3) { const at = (a > 0 ? 0 : 2) + (b > 0 ? 0 : 1); if (at === d.at || d.wheel < 0.3) { d.at = at; add('wheel', 1.1); } } }
  C.fx = effects(d); return k;
}
// twarde lądowanie dobija zawieszenie; zwykłe hopy mieszczą się w skoku kół
export function slam(C, v) { const k = (C.frail ?? 1) * clamp((v - 9) / 10, 0, 0.6); if (k > 0) { C.dmg.susp = Math.min(1, C.dmg.susp + k * 0.6); C.dmg.side ||= C.p[0] * 7 % 2 > 1 ? 1 : -1; C.fx = effects(C.dmg); } return k; }
// bez chłodnicy silnik się przegrzewa: najpierw traci moc, potem trwale się zużywa
export function warm(C, gas, dt) {
  const r = C.dmg.rad; C.heat = clamp(C.heat + dt * (r > 0.12 ? r * (0.012 + 0.045 * gas) : 0) - dt * 0.02 * (1 - r), 0, 1.2);
  if (C.heat > 0.95 && (C.frail ?? 1)) { const e = C.dmg.eng; C.dmg.eng = Math.min(1, e + dt * 0.012 * r); if ((e * 50 | 0) !== (C.dmg.eng * 50 | 0)) C.fx = effects(C.dmg); }
  return 1 - 0.38 * clamp((C.heat - 0.55) / 0.45, 0, 1);
}

// ---------- serwis ----------
export const minutes = (d, k) => (d[k] < 0.05 ? 0 : Math.max(1, Math.round(PARTS[k].min * lerp(0.35, 1, d[k]))));
export const price = (d, k) => (d[k] < 0.05 ? 0 : Math.round((PARTS[k].cost * d[k]) / 50) * 50 + 50);
export function fix(d, k, to = 0) { d[k] = Math.min(d[k], to); if (k === 'susp' && !d.susp) d.side = 0; return d; }
