// Doba w mieście trwa sześć minut. Słońce wędruje po niebie, zmierzcha, zapalają się latarnie i okna, świta. Liczby trafiają do wspólnej
// tablicy DAY (look.js), którą czytają wszystkie shadery miasta, więc zmiana pory nie wymaga ich przebudowy. Bez grafiki, działa też w Node.
import { DAY } from '../trasa/look.js';
import { clamp, lerp } from '../noise.js';

export const LONG = 360, SUN = 222;                       // cała doba i ta jej część, w której słońce jest nad horyzontem lub tuż pod nim, w sekundach
export const NOONISH = 0.30;                              // pora, w której wczytuje się mapa: otoczenie do odbić powstaje raz, w dziennym świetle
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), R = Math.PI / 180;
// zegar komputera, a nie czas gry: w pokoju każdy widzi tę samą porę bez wysyłania czegokolwiek
export const now = (ms = Date.now()) => ((ms / 1000) % LONG) / LONG;

const NOON = { sun: [18.3, 16.0, 11.6], top: [0.30, 0.46, 0.72], bot: [0.16, 0.17, 0.11], fog: [0.46, 0.62, 0.80], fs: [1.15, 1.10, 0.95], sky: [1, 1, 1], tint: [1, 1, 1], tn: [1.02, 1.0, 0.965], ex: 0.50 };
const GOLD = { sun: [17.0, 8.6, 2.9], top: [0.27, 0.32, 0.48], bot: [0.15, 0.12, 0.08], fog: [0.50, 0.44, 0.46], fs: [2.3, 1.15, 0.42], sky: [0.92, 0.70, 0.62], tint: [0.84, 0.68, 0.62], tn: [1.04, 1.0, 0.95], ex: 0.54 };
const DUSK = { sun: [2.6, 0.9, 0.3], top: [0.085, 0.10, 0.19], bot: [0.045, 0.040, 0.050], fog: [0.135, 0.125, 0.19], fs: [0.90, 0.33, 0.13], sky: [0.20, 0.17, 0.25], tint: [0.22, 0.20, 0.30], tn: [1.0, 0.99, 1.02], ex: 0.80 };
const DARK = { sun: [0.17, 0.24, 0.42], top: [0.021, 0.029, 0.056], bot: [0.017, 0.016, 0.020], fog: [0.017, 0.020, 0.036], fs: [0.024, 0.028, 0.046], sky: [0.0085, 0.012, 0.026], tint: [0.034, 0.041, 0.070], tn: [1.0, 1.0, 1.01], ex: 0.98 };
export const MOON = [-0.44, 0.70, 0.56];

// stan nieba dla pory t (0..1, zero to świt): wszystko, co zmienia się w ciągu doby
export function skyAt(t) {
  const u = (t * LONG) / SUN, el = u <= 1 ? -7 + 53 * Math.sin(Math.PI * u) ** 1.5 : -7 - 20 * Math.sin((Math.PI * (t * LONG - SUN)) / (LONG - SUN)), az = Math.PI * clamp(u, 0, 1);
  const A = el > 14 ? [GOLD, NOON, ss(14, 34, el)] : el > 3 ? [GOLD, GOLD, 0] : el > -3 ? [DUSK, GOLD, ss(-3, 3, el)] : [DARK, DUSK, ss(-9, -3, el)], [a, b, k] = A, o = {}; for (const q of ['top', 'bot', 'fog', 'fs', 'sky', 'tint', 'tn']) o[q] = mix(a[q], b[q], k);
  const day = el > -2.2, low = Math.max(el, 4.5) * R, c = Math.cos(low); o.el = el; o.day = day; o.ex = Math.exp(lerp(Math.log(a.ex), Math.log(b.ex), k));
  // kierunek światła przeskakuje ze słońca na księżyc wtedy, gdy oba są zgaszone; cienie nie wydłużają się w nieskończoność
  o.dir = day ? [-Math.cos(az) * c, Math.sin(low), -Math.sin(az) * c] : MOON; { const l = Math.hypot(...o.dir); o.dir = o.dir.map((v) => v / l); }
  o.sun = day ? mix(GOLD.sun, NOON.sun, ss(8, 34, el)).map((v) => v * ss(-1.6, 7, el)) : DARK.sun.map((v) => v * ss(-2.8, -5.5, el));
  o.disc = day ? [-Math.cos(az) * Math.cos(el * R), Math.sin(el * R), -Math.sin(az) * Math.cos(el * R)] : o.dir;
  // panorama nieba obraca się za słońcem, a nocą dokręca resztę obrotu, więc chmury nigdy nie przeskakują
  o.turn = (Math.atan2(-0.62, -0.42) + Math.PI / 2 + (u <= 1 ? Math.PI * u : Math.PI + (Math.PI * (t * LONG - SUN)) / (LONG - SUN))) / (2 * Math.PI);
  o.lamp = ss(3.5, -1.5, el); o.win = ss(6, -5, el); o.star = ss(-4, -7, el); o.head = ss(5, 1, el); o.late = u > 1 ? ss(0.25, 0.7, (t * LONG - SUN) / (LONG - SUN)) : 0; return o;
}

export class Doba {
  constructor(L) { this.L = L; this.t = 0; this.set(NOONISH); }
  set(t) {
    const o = (this.o = skyAt(t)), L = this.L, put = (i, v, w) => { DAY[i * 4] = v[0]; DAY[i * 4 + 1] = v[1]; DAY[i * 4 + 2] = v[2]; if (w !== undefined) DAY[i * 4 + 3] = w; }; this.t = t;
    for (const [k, v] of [['sun', o.dir], ['sunRGB', o.sun], ['ambTop', o.top], ['ambBot', o.bot], ['fog', o.fog], ['fogSun', o.fs], ['tint', o.tn]]) for (let i = 0; i < 3; i++) L[k][i] = v[i]; L.exposure = o.ex;
    put(0, o.dir, o.lamp); put(1, o.sun, o.win * (1 - 0.45 * o.late)); put(2, o.top, o.star); put(3, o.bot, o.win); put(4, o.fog); put(5, o.fs); put(6, o.sky, ss(2, -6, o.el) * 0.6); put(7, o.tint, o.head); put(11, o.disc, o.day ? 1 : 0); DAY[35] = o.turn; return o;
  }
  // pozycja auta i kierunek jego świateł, wejście z silnika
  car(p, f) { DAY[32] = p.x + f.x * 1.9; DAY[33] = p.y + 0.35; DAY[34] = p.z + f.z * 1.9; DAY[36] = f.x; DAY[37] = f.y - 0.035; DAY[38] = f.z; }
}
