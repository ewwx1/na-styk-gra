// Plan miasta: Warszawa w skali 1:1 od ronda ONZ po Saską Kępę. Ulice, budynki i teren pochodzą z danych mapy (dane.js, robi je tools/warszawa.py).
// Współrzędne to metry na wschód i północ od ronda de Gaulle'a. Tu jest tylko to, co dodaje gra: garaż, strefy driftu i odcinki.
import { BOX, JUNC, NAMES, PLACES, WAYS } from './dane.js';
import { STRIP, trailStreets } from './dzicz.js';

export const CITY = {
  id: 'warszawa', name: 'Warszawa', place: 'Miasto i brzeg Wisły', season: 'summer', city: true, seed: 71, width: 12, hills: 0, look: { fogD: 0.0006, layers: ['gravel', 'grass', 'litter', 'rock', 'm_bruk', 'm_plyty', 'm_asfalt', 'm_tynk', 'm_cegla'] },
  grip: { road: 1.66, off: 1.22, asphalt: 1.84, cobble: 1.6 }, seg: [], box: [BOX[0], BOX[1] - STRIP, BOX[2], BOX[3] + STRIP],   // prawdziwe miasto i pasy ze zmyślonymi trasami (dzicz.js); zachód, południe, wschód, północ
};

// k: a = asfalt, b = bruk, s = szuter; deck: wygląd wiaduktu; one: jezdnia jednokierunkowa; nd: [numer punktu, węzeł]
const DECK = [[/Poniatowskiego|Jerozolimskie/, 'stone'], [/Świętokrzyski/, 'cable'], [/Łazienkowski|Śląsko/, 'steel']], long = (p) => { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return l / 10; };
export const STREETS = WAYS.map(([n, k, w, f, p, nd, pt]) => { const o = { n: NAMES[n], k, w, one: !!(f & 2), p: [], nd, parts: pt }; for (let i = 0; i < p.length; i += 2) o.p.push([p[i] / 10, p[i + 1] / 10]); if (f & 1) { const L = long(p); o.deck = (L > 150 && DECK.find(([r]) => r.test(o.n))?.[1]) || 'flat'; o.w += L > 250 ? 6 : 1.6; } return o; });
STREETS.push({ n: 'Podjazd', k: 'a', w: 8, p: [[1408, 1052], [1380, 1036], [1336, 1011]], nd: [] });
STREETS.push(...trailStreets(STREETS));

// Place: koło asfaltu (r) albo sama nazwa miejsca (ghost)
export const PLAZAS = [...JUNC.map(([e, n, r]) => ({ at: [e, n], r, i: 0 })), { at: [-790, -10], r: 62, i: 0, n: 'Plac Defilad' }, ...PLACES.map(([n, e, m, r]) => ({ at: [e, m], r, i: 0, n: n.replace('Generała Charles\'a ', '').replace('Romana ', '').replace('Jerzego ', ''), ghost: 1 }))];

// Miejsca, w których liczy się wynik
export const ZONES = [
  { id: 'defilad', n: 'Plac Defilad', at: [-790, -10], r: 78, m: [9000, 5000, 2200] },
  { id: 'onz', n: 'Rondo ONZ', at: [-1560, 145], r: 66, m: [7000, 4000, 1800] },
  { id: 'wasz', n: 'Rondo Waszyngtona', at: [2087, 705], r: 66, m: [7000, 4000, 1800] },
  { id: 'dmow', n: 'Rondo Dmowskiego', at: [-642, -219], r: 62, m: [6000, 3400, 1500] },
  { id: 'zbaw', n: 'Plac Zbawiciela', at: [-217, -1331], r: 56, m: [6000, 3400, 1500] },
];
// Odcinki: trasa szuka drogi ulicami przez kolejne punkty; czas odniesienia T to przejazd kierowcy testowego (test/miasto.mjs)
export const RUNS = [
  { id: 'karowa1', n: 'Karowa', note: 'Bruk, Ślimak w dół, Powiśle i Oboźną w górę', via: [[-383, 1116], [-140, 1149], [-104, 1178], [-143, 1185], [-30, 1346], [330, 760], [-190, 560]], T: 134 },
  { id: 'brzeg1', n: 'Prawy brzeg', note: 'Szuter wzdłuż Wisły, pod mostami', via: [[1890, -190], [560, 1720]], dirt: 1, T: 121 },
  { id: 'stare1', n: 'Stare Miasto', note: 'Bruk: Miodowa i Krakowskie Przedmieście', via: [[-1096, 1961], [-560, 1590], [-383, 1124]], T: 39 },
  { id: 'mosty1', n: 'Dwa mosty', note: 'Asfalt: Poniatowski i Świętokrzyski', via: [[2010, 640], [500, 190], [-150, 560], [1500, 700]], T: 171 },
  // za miastem: droga jest zmyślona, więc trasa to po prostu kolejne odcinki tej samej drogi (way). Cyfra w id rośnie, gdy trasa zmienia się tak, że starych czasów nie da się porównać
  { id: 'serp2', n: 'Serpentyna', note: 'Asfalt: pięć nawrotów pod górę, zapory i dwa brody', way: 'serp1', T: 105 },
  { id: 'zwir2', n: 'Żwirownia', note: 'Szuter: hopki i brody wokół wyrobiska, zjazd na dno', way: 'zwir1', T: 96 },
  { id: 'las2', n: 'Leśna pętla', note: 'Szuter: wąsko i kręto we mgle, brody i stosy pni', way: 'las1', T: 107 },
  { id: 'wydmy2', n: 'Wydmy', note: 'Szuter: szybkie łuki na falującej drodze, brody i zapory', way: 'wydmy1', T: 85 },
  { id: 'wawoz2', n: 'Wąwóz', note: 'Szuter, długi: hopki, brody we mgle i zwężenia między głazami', way: 'wawoz1', T: 140 },
  { id: 'trakt2', n: 'Stary trakt', note: 'Bruk, szuter i asfalt, długi: hopki, brody i wąskie bramy', way: 'trakt1', T: 147 },
];
export const SPAWN = { street: 'Podjazd', s: 7 };
