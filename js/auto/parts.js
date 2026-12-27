// Katalog części i składanie auta: projekt (co jest zamontowane) -> dane fizyki. Bez grafiki, działa też w Node.
// Moce i momenty silników odpowiadają seryjnym jednostkom z epoki. Masy, turbiny i koszty są przybliżone i dobrane pod grę.
import { clamp } from '../noise.js';
import { RARE, stateOf, worn } from './used.js';
import { BODY, DECALS, FINISHES, lampSpot, bodyFx } from './lakiery.js';
import { makeCar, placeCar, stepCar, STEP } from './physics.js';

const G = 9.81, RPM = Math.PI / 30;

export const BASES = {
  w201: { id: 'w201', name: 'Merceda W201', short: 'W201', note: 'Zwarty sedan z lat 80., napęd na tył', body: 958, wb: 2.665, cg: 0.5, tw: 1.47, L: 4.43, W: 1.706, H: 1.361, wheelR: 0.315, steer: 0.62, brake: 1, grip: 1, cost: 4000,
    stock: { engine: 'r4', stage: 0, turbo: 'none', boost: 0, gearbox: 'g5', top: 205, susp: 'multi', ride: 0, stiff: 100, drive: 'rwd', split: 50 }, look: { wing: 0, pods: 0 },
    liveries: [
      { name: 'Seryjny grafit', body: '#4b5668', roof: '#4b5668', acc: '#e8412f', low: '#24272c', num: '8', rim: '#c9ccd0', stock: true, metal: true },
      { name: 'Grafit', body: '#3a4046', roof: '#3a4046', acc: '#e8412f', low: '#23272b', num: '8', rim: '#c9ccd0' },
      { name: 'Kość', body: '#ece6d8', roof: '#ece6d8', acc: '#1f5fbf', low: '#d8402f', num: '21', rim: '#b08a45' },
      { name: 'Turkus', body: '#0f9aa0', roof: '#f3efe4', acc: '#ff6b2c', low: '#12343b', num: '15', rim: '#e9e7df' },
    ] },
  delta: { id: 'delta', name: 'Lanzia Delta Integral', short: 'Delta', note: 'Legenda rajdów z 1987 roku: krótki hatchback z turbo i napędem 4x4', body: 891, wb: 2.48, cg: 0.52, tw: 1.44, L: 3.90, W: 1.70, H: 1.38, wheelR: 0.308, steer: 0.63, brake: 1, grip: 1, cost: 7000,
    stock: { engine: 'r4t', stage: 0, turbo: 't1', boost: 0.7, gearbox: 'g5', top: 215, susp: 'mac', ride: 0, stiff: 105, drive: 'awd', split: 50 }, look: { wing: 1, pods: 0 },
    liveries: [
      { name: 'Seryjna czerwień', body: '#c4121c', roof: '#c4121c', acc: '#f2ede0', low: '#c4121c', num: '1', rim: '#dfe1e3', stock: true },
      { name: 'Czerwień', body: '#a5141b', roof: '#a5141b', acc: '#f2ede0', low: '#1a1b1f', num: '1', rim: '#e9e7df' },
      { name: 'Granat', body: '#1b2947', roof: '#1b2947', acc: '#f2b632', low: '#10131f', num: '12', rim: '#c9ccd0' },
      { name: 'Biel', body: '#f1efe9', roof: '#f1efe9', acc: '#c8201f', low: '#1d2f63', num: '4', rim: '#f0eee6' },
    ] },
  // rear: silnik za tylną osią, więc nadwozie, komora, napęd i środek masy są ułożone odwrotnie
  p911: { id: 'p911', name: 'Porsza 911', short: '911', note: 'Rajdówka z lat 80.: bokser chłodzony powietrzem z tyłu, napęd na tył', body: 880, wb: 2.272, cg: 0.43, tw: 1.45, L: 4.235, W: 1.65, H: 1.32, wheelR: 0.31, steer: 0.6, brake: 1.03, grip: 1, cost: 8000, rear: true,
    stock: { engine: 'b6', stage: 0, turbo: 'none', boost: 0, gearbox: 'g5', top: 215, susp: 'semi', ride: 0, stiff: 105, drive: 'rwd', split: 40 }, look: { wing: 1, pods: 0 },
    liveries: [
      { name: 'Seryjna biel', body: '#f4f3ef', roof: '#f4f3ef', acc: '#17181b', low: '#f4f3ef', num: '9', rim: '#1b1c1f', stock: true },
      { name: 'Zieleń', body: '#1e5a46', roof: '#1e5a46', acc: '#f1d24a', low: '#10261f', num: '3', rim: '#c9ccd0' },
      { name: 'Smoła', body: '#15161a', roof: '#15161a', acc: '#e0a526', low: '#15161a', num: '11', rim: '#b08a45' },
      { name: 'Biel z pasami', body: '#f2f0ea', roof: '#f2f0ea', acc: '#d3231f', low: '#1c2c63', num: '9', rim: '#e9e7df' },
    ] },
  quattro: { id: 'quattro', name: 'Auda Kwatro', short: 'Kwatro', note: 'Coupé z turbo i napędem 4x4', body: 938, wb: 2.524, cg: 0.52, vwb: 2.3, tw: 1.47, L: 4.404, W: 1.723, H: 1.344, wheelR: 0.315, steer: 0.6, brake: 1, grip: 0.99, cost: 6000,
    stock: { engine: 'r5', stage: 0, turbo: 't1', boost: 0.65, gearbox: 'g5', top: 210, susp: 'mac', ride: 0, stiff: 100, drive: 'awd', split: 50 }, look: { wing: 2, pods: 4 },
    liveries: [
      { name: 'Biel rajdowa', body: '#f2f1ec', roof: '#f2f1ec', acc: '#d0202a', low: '#f2f1ec', s2: '#f4c20d', num: '1', rim: '#f4f3ee' },
      { name: 'Mars', body: '#a81e1c', roof: '#a81e1c', acc: '#f2efe6', low: '#a81e1c', num: '2', rim: '#c9ccd0' },
      { name: 'Miód', body: '#f0a818', roof: '#23262e', acc: '#ffffff', low: '#23262e', num: '7', rim: '#e9e7df' },
    ] },
};
// snd: nagranie silnika (web/snd), lay: układ cylindrów r rzędowy, v widlasty, w Wankel; cap: o ile wyższe ciśnienie znosi blok
export const ENGINES = {
  r4m: { name: 'R4 1.3 z motocykla', cyl: 4, nm: 138, nt: 7000, kw: 127, np: 9500, red: 10800, idle: 1200, mass: 84, cost: 5200, snd: 'r4', cov: 'alu', note: 'Waży jak pasażer, kręci się prawie do 11 tysięcy' },
  r4t: { name: 'R4 2.0 8V', cyl: 4, nm: 202, nt: 3500, kw: 95, np: 5400, red: 6500, idle: 900, mass: 152, cost: 4200, snd: 'delta', cov: 'red', note: 'Blok legendy rajdów, z turbo ciągnie od dołu' },
  r4: { name: 'R4 2.3 16V', cyl: 4, nm: 235, nt: 4500, kw: 136, np: 6200, red: 7200, idle: 950, mass: 150, cost: 4500, snd: 'r4', cov: 'dark', note: 'Lekki, lubi wysokie obroty' },
  w2: { name: 'Wankel 1.3 13B, dwa wirniki', cyl: 4, lay: 'w', nm: 205, nt: 5600, kw: 162, np: 8100, red: 9000, idle: 1000, mass: 118, cost: 7400, snd: 'w2', cov: 'alu', note: 'Rotary bez tłoków, mały i lekki, moc dopiero na górze' },
  r5: { name: 'R5 2.1 10V', cyl: 5, nm: 185, nt: 4200, kw: 100, np: 5700, red: 6800, idle: 900, mass: 155, cost: 3800, snd: 'r5', cov: 'alu', note: 'Słaby bez turbo, z turbo ciągnie od dołu' },
  r5v: { name: 'R5 2.2 20V', cyl: 5, nm: 225, nt: 4600, kw: 132, np: 6500, red: 7600, idle: 950, mass: 158, cost: 6800, cap: 0.2, snd: 'r5', cov: 'red', note: 'Dwadzieścia zaworów, blok zniesie o 0,2 bar więcej' },
  r6: { name: 'R6 2.5 24V', cyl: 6, nm: 245, nt: 4700, kw: 141, np: 5900, red: 6800, idle: 800, mass: 168, cost: 5000, snd: 'r6', cov: 'dark', note: 'Równy ciąg, dobra baza pod turbo' },
  r6i: { name: 'R6 3.0 żeliwny', cyl: 6, nm: 285, nt: 4400, kw: 162, np: 6000, red: 7000, idle: 800, mass: 225, cost: 8800, cap: 0.5, snd: 'r6', cov: 'dark', note: 'Ciężki blok, zniesie o 0,5 bar więcej niż inne' },
  b6: { name: 'B6 3.0 chłodzony powietrzem', cyl: 6, lay: 'b', nm: 267, nt: 4300, kw: 150, np: 5900, red: 6800, idle: 900, mass: 182, cost: 6200, snd: 'r6', cov: 'alu', note: 'Płaska szóstka z wielkim wentylatorem, ciągnie od dołu' },
  b6r: { name: 'B6 3.0 rajdowy', cyl: 6, lay: 'b', nm: 265, nt: 6000, kw: 188, np: 7000, red: 7800, idle: 1100, mass: 170, cost: 11500, snd: 'r6', cov: 'gold', note: 'Wersja na odcinki: 255 KM bez turbo, lubi obroty' },
  r6m: { name: 'R6 3.5 24V', cyl: 6, nm: 360, nt: 4750, kw: 232, np: 6900, red: 7400, idle: 950, mass: 200, cost: 9500, snd: 'r6', cov: 'alu', note: 'Najmocniejsza rzędówka bez turbo' },
  v8: { name: 'V8 4.0 32V', cyl: 8, nm: 400, nt: 4500, kw: 210, np: 5800, red: 6600, idle: 750, mass: 208, cost: 8500, lay: 'v', snd: 'v8', cov: 'dark', note: 'Gładki moment w całym zakresie' },
  v8b: { name: 'V8 7.0 big block', cyl: 8, lay: 'v', nm: 640, nt: 3600, kw: 290, np: 5000, red: 5800, idle: 700, mass: 300, cost: 13500, snd: 'v8', cov: 'red', note: 'Moment jak w ciężarówce, przód cięższy o pół dorosłego' },
  v10: { name: 'V10 8.0', cyl: 10, lay: 'v', nm: 660, nt: 3700, kw: 330, np: 5300, red: 6200, idle: 750, mass: 310, cost: 21000, snd: 'v10', cov: 'red', note: 'Osiem litrów i dziesięć cylindrów, ledwo mieści się pod maską' },
  v12: { name: 'V12 5.2 48V', cyl: 12, lay: 'v', nm: 500, nt: 5200, kw: 335, np: 7000, red: 8000, idle: 900, mass: 272, cost: 26000, snd: 'v12', cov: 'gold', note: 'Supersamochód w rajdówce: 455 KM bez turbo' },
};
export const STAGES = [
  { name: 'Seria', k: 1, red: 0, cap: 0.7, cost: 0, note: 'Wytrzyma do 0,7 bar' },
  { name: 'Wałki i dolot', k: 1.08, red: 300, cap: 0.8, cost: 2200, note: '+8% momentu, +300 obr./min' },
  { name: 'Kute tłoki i korby', k: 1.12, red: 500, cap: 1.3, cost: 4200, note: 'Wytrzyma do 1,3 bar' },
  { name: 'Silnik rajdowy', k: 1.2, red: 800, cap: 1.8, cost: 7000, note: '+20% momentu, do 1,8 bar' },
];
export const TURBOS = {
  none: { name: 'Bez turbo', max: 0, spool: 0, lag: 0.1, mass: 0, cost: 0, note: 'Natychmiastowa reakcja na gaz' },
  t1: { name: 'Mała turbina', max: 0.8, spool: 0.30, lag: 0.3, mass: 14, choke: 0.1, cost: 2600, note: 'Wstaje nisko, dusi się na górze' },
  t2: { name: 'Średnia turbina', max: 1.3, spool: 0.44, lag: 0.6, mass: 18, choke: 0.03, cost: 4400, note: 'Kompromis na każdą trasę' },
  t3: { name: 'Duża turbina', max: 1.8, spool: 0.58, lag: 1.05, mass: 24, choke: 0, cost: 6800, note: 'Długo nic, potem wszystko naraz' },
  tt: { name: 'Dwie turbiny', max: 1.6, spool: 0.38, lag: 0.5, mass: 36, choke: 0.02, cost: 9800, two: true, note: 'Wstaje jak mała, dmucha jak duża, waży podwójnie' },
};
export const GEARBOXES = {
  g5: { name: '5-biegowa seryjna', r: [0.27, 0.43, 0.61, 0.80, 1], shift: 0.28, cap: 420, mass: 38, cost: 1800, note: 'Zmiana 0,28 s' },
  g4: { name: '4-biegowa wzmocniona', r: [0.32, 0.52, 0.75, 1], shift: 0.24, cap: 900, mass: 46, cost: 3000, note: 'Mało zmian, dziury w obrotach' },
  g5d: { name: '5-biegowa kłowa', r: [0.31, 0.47, 0.64, 0.82, 1], shift: 0.13, cap: 680, mass: 40, cost: 4600, note: 'Zmiana 0,13 s, ciasne przełożenia' },
  g6: { name: '6-biegowa sekwencyjna', r: [0.28, 0.41, 0.55, 0.70, 0.85, 1], shift: 0.06, cap: 1000, mass: 44, cost: 8200, note: 'Zmiana 0,06 s' },
  g6h: { name: '6-biegowa do wielkich silników', r: [0.25, 0.38, 0.52, 0.67, 0.83, 1], shift: 0.2, cap: 1500, mass: 66, cost: 9800, note: 'Zmiana 0,20 s, zniesie każdy swap' },
};
export const SUSPS = {
  mac: { name: 'Kolumny MacPhersona', grip: 0.985, rear: 0.985, travel: 0.235, c: 1, roll: 1.05, mass: 58, cost: 1900, note: 'Najlżejsze i proste' },
  semi: { name: 'Wahacze skośne', grip: 0.975, rear: 0.955, travel: 0.225, c: 1, roll: 1.1, mass: 66, cost: 1700, note: 'Tył chętnie wychodzi w poślizg' },
  multi: { name: 'Wielowahacz', grip: 1.0, rear: 0.995, travel: 0.25, c: 1.05, roll: 0.95, mass: 74, cost: 4200, note: 'Stabilny tył, pewny w zakręcie' },
  dw: { name: 'Podwójne wahacze', grip: 1.025, rear: 0.985, travel: 0.31, c: 1.18, roll: 0.82, mass: 86, cost: 7200, note: 'Najdłuższy skok i przyczepność' },
};
export const DRIVES = { rwd: { name: 'Napęd na tył', mass: 0, cost: 1500, note: 'Lżejszy, sterujesz gazem' }, awd: { name: 'Napęd 4x4', mass: 62, cost: 6500, note: 'Lepszy start i wyjścia z zakrętów' } };
// kompresor napędzany paskiem: ciśnienie od razu, bez turbodziury, ale zabiera część mocy. shape: 0 = stałe, 1 = rośnie z obrotami
export const SCS = {
  none: { name: 'Bez kompresora', max: 0, loss: 0, mass: 0, cost: 0, note: 'Pasek nie zabiera mocy' },
  roots: { name: 'Kompresor Roots', type: 'roots', max: 0.6, loss: 0.10, shape: 0, mass: 30, cost: 3400, note: 'Pełne ciśnienie od dołu, wystaje z maski' },
  twin: { name: 'Kompresor śrubowy', type: 'twin', max: 0.9, loss: 0.07, shape: 0.15, mass: 25, cost: 5600, note: 'Mocny w całym zakresie obrotów' },
  centri: { name: 'Kompresor odśrodkowy', type: 'centri', max: 1.1, loss: 0.05, shape: 1, mass: 16, cost: 4600, note: 'Ciśnienie rośnie z obrotami' },
};
export const EXHS = {
  e0: { name: 'Wydech seryjny', lvl: 0, k: 1, lag: 1, mass: 24, cost: 700, note: 'Cichy i dławi silnik' },
  e1: { name: 'Wydech sportowy', lvl: 1, k: 1.03, lag: 0.92, mass: 18, cost: 1400, note: '+3% momentu, turbo wstaje szybciej' },
  e2: { name: 'Wydech rajdowy', lvl: 2, k: 1.055, lag: 0.84, mass: 13, cost: 2900, note: '+5,5% momentu, głośny' },
  e3: { name: 'Przelot z tytanu', lvl: 3, k: 1.075, lag: 0.76, mass: 7, cost: 5200, note: '+7,5% momentu, najlżejszy' },
  e4: { name: 'Boczny wydech', lvl: 4, k: 1.08, lag: 0.8, mass: 9, cost: 4400, note: '+8% momentu, wychodzi tuż przed tylnym kołem i strzela' },
};
export const INTAKES = {
  i0: { name: 'Dolot seryjny', k: 1, hi: 0, mass: 5, cost: 300, note: 'Skrzynka z papierowym filtrem' },
  i1: { name: 'Stożek i zimny dolot', k: 1.01, hi: 0.025, mass: 3, cost: 900, note: 'Zyskuje na wysokich obrotach' },
  i2: { name: 'Karbonowy airbox', k: 1.02, hi: 0.045, mass: 3, cost: 2600, note: 'Dużo powietrza na górze' },
  i3: { name: 'Osobne przepustnice', k: 1.03, hi: 0.06, mass: 7, cost: 4900, note: 'Każdy cylinder oddycha sam, ryczy przy pełnym gazie' },
};
export const ECUS = {
  c0: { name: 'Sterownik seryjny', k: 1, red: 0, cost: 300, note: 'Mapa fabryczna' },
  c1: { name: 'Nowa mapa', k: 1.03, red: 150, cost: 1500, note: '+3% momentu, +150 obr./min' },
  c2: { name: 'Komputer rajdowy', k: 1.06, red: 300, lag: 0.7, cost: 4300, note: '+6% momentu, podtrzymuje turbo po odpuszczeniu gazu' },
  c3: { name: 'Komputer z antylagiem', k: 1.05, red: 300, lag: 1.6, cost: 6900, pops: true, note: '+5% momentu, turbo prawie nie opada, strzela z wydechu' },
};
// lim: ile przyczepności wykorzysta hamowanie, zanim koła zaczną się ślizgać
export const BRAKES = {
  b0: { name: 'Hamulce seryjne', lim: 0.94, pen: 0.1, k: 1, mass: 34, size: 1, cost: 800, note: 'Tarcze pełne, jeden tłoczek' },
  b1: { name: 'Tarcze wentylowane', lim: 0.97, pen: 0.05, k: 1.08, mass: 36, size: 1.1, cost: 2100, note: 'Krótsza droga hamowania' },
  b2: { name: 'Zaciski 4-tłoczkowe', lim: 1, pen: 0.01, k: 1.16, mass: 32, size: 1.2, cost: 4800, note: 'Bardzo krótka droga hamowania' },
  b3: { name: 'Zaciski 6-tłoczkowe', lim: 1.03, pen: 0, k: 1.24, mass: 35, size: 1.3, cost: 8600, note: 'Najkrótsza droga hamowania' },
};
// sum: suchy szuter, mud: szuter po deszczu, sand: pustynia, snow i ice: zima. Uniwersalne mają wszędzie 1, bo od nich liczą się czasy odniesienia.
export const TYRES = {
  t0: { name: 'Uniwersalne', sum: 1, mud: 1, sand: 1, snow: 1, ice: 1, mass: 36, cost: 600, note: 'Równe na każdej drodze' },
  t1: { name: 'Szutrowe', sum: 1.045, mud: 0.985, sand: 0.985, snow: 0.96, ice: 0.94, mass: 38, cost: 1600, note: 'Suchy szuter +4,5%, w błocie i piasku trochę słabsze' },
  t2: { name: 'Zimowe z kolcami', sum: 0.94, mud: 0.97, sand: 0.93, snow: 1.055, ice: 1.22, mass: 39, cost: 1900, note: 'Śnieg +5,5%, lód +22%, suchy szuter −6%' },
  t3: { name: 'Szutrowe miękkie', sum: 1.075, mud: 0.95, sand: 0.96, snow: 0.93, ice: 0.9, mass: 40, cost: 3600, note: 'Suchy szuter +7,5%, błoto −5%, śnieg −7%' },
  t4: { name: 'Błotne', sum: 0.96, mud: 1.065, sand: 0.95, snow: 0.985, ice: 0.93, mass: 41, cost: 2600, note: 'Wysokie klocki wyrzucają błoto: +6,5%, suchy szuter −4%' },
  t5: { name: 'Pustynne', sum: 0.965, mud: 0.94, sand: 1.065, snow: 0.96, ice: 0.92, mass: 42, cost: 2600, note: 'Szerokie, nie zapadają się w piasku: +6,5%, błoto −6%' },
};
export const LIGHTS = {
  l0: { name: 'Pełne wnętrze', mass: 0, cost: 500, note: 'Fotele, wygłuszenie i tapicerka' },
  l1: { name: 'Puste wnętrze', mass: -55, cost: 1300, note: 'Zostają kubły i klatka' },
  l2: { name: 'Karbon i poliwęglan', mass: -115, cost: 6900, note: 'Lekka maska, klapa i szyby' },
};
// aero: docisk [N na (m/s)^2], cd: opór, tw: poszerzenie rozstawu kół [m]
export const KITS = {
  k0: { name: 'Seryjne nadwozie', aero: 0, cd: 0, tw: 0, mass: 0, cost: 900, note: 'Linia z fabryki' },
  k1: { name: 'Pakiet drogowy', aero: 0.25, cd: 0.01, tw: 0.01, mass: 9, cost: 2200, note: 'Dokładka zderzaka, progi i dyfuzor' },
  k2: { name: 'Grupa A', aero: 0.55, cd: 0.03, tw: 0.04, mass: 14, cost: 4600, note: 'Nakładki na błotniki, lotki i osłona silnika' },
  k3: { name: 'Grupa B', aero: 1.1, cd: 0.08, tw: 0.08, mass: 20, cost: 8400, note: 'Szerokie nadkola, wloty i największy docisk' },
};
// chłodzenie: ile ciśnienia więcej zniesie silnik; sprzęgło: krótsza przerwa przy zmianie biegu; szpera: ile mocy koła przeniosą, zanim zaczną mielić
export const COOLS = {
  q0: { name: 'Chłodnica seryjna', cap: 0, k: 1, mass: 12, cost: 500, note: 'Wystarcza seryjnemu silnikowi' },
  q1: { name: 'Duży intercooler', cap: 0.15, k: 1.01, mass: 18, cost: 2300, note: 'Silnik zniesie o 0,15 bar więcej' },
  q2: { name: 'Chłodzenie rajdowe', cap: 0.35, k: 1.02, mass: 21, cost: 5400, note: 'Silnik zniesie o 0,35 bar więcej, dwa wentylatory' },
};
export const CLUTCHES = {
  s0: { name: 'Sprzęgło seryjne', k: 1, mass: 14, cost: 500, note: 'Miękkie i trwałe' },
  s1: { name: 'Sprzęgło wzmocnione', k: 0.85, mass: 11, cost: 1700, note: 'Przerwa przy zmianie biegu krótsza o 15%' },
  s2: { name: 'Dwutarczowe z lekkim kołem', k: 0.68, mass: 7, cost: 4300, note: 'Przerwa krótsza o 32%, grzechocze na luzie' },
};
export const DIFFS = {
  d0: { name: 'Otwarty dyferencjał', lim: 0.94, pen: 0.1, rear: 1, mass: 0, cost: 500, note: 'Moc ucieka kołem, które się ślizga' },
  d1: { name: 'Szpera płytkowa', lim: 0.98, pen: 0.05, rear: 0.997, mass: 4, cost: 2600, note: 'Równiejszy start i wyjście z zakrętu' },
  d2: { name: 'Szpera rajdowa', lim: 1.02, pen: 0.01, rear: 0.99, mass: 6, cost: 5800, note: 'Najlepszy ciąg, tył chętniej się wysuwa' },
};
export const KINDS = { engine: ENGINES, stage: STAGES, turbo: TURBOS, sc: SCS, exh: EXHS, intake: INTAKES, ecu: ECUS, cool: COOLS, gearbox: GEARBOXES, clutch: CLUTCHES, drive: DRIVES, diff: DIFFS, susp: SUSPS, brk: BRAKES, tyre: TYRES, light: LIGHTS, kit: KITS };
// unikaty ze złomowiska są w katalogu po cichu: reszta gry je zna, sklep ich nie wystawia
for (const [k, L] of Object.entries(RARE)) for (const [id, v] of Object.entries(L)) Object.defineProperty(KINDS[k], id, { value: { ...v, found: true }, enumerable: false });
// czyją bryłę i śruby ma część: zużyta i unikat wyglądają jak ich pierwowzór
export const looks = (kind, id) => KINDS[kind]?.[id]?.as || id;

// ---------- własne konstrukcje ----------
// Identyfikator własnej części sam zawiera jej wymiary, na przykład „x_12_52_80_2”. Dzięki temu część przechodzi przez zapis, magazyn i sieć bez dodatkowych danych,
// a każdy komputer liczy z niej te same osiągi. Zakresy pilnuje `own`, więc zmyślony identyfikator nie da części spoza reguł.
const T3 = (v) => String(v).replace('.', ','), r5 = (v, s = 5) => Math.round(v / s) * s, price = (v) => Math.round(v / 100) * 100;
export const OWN = {
  engine: { name: 'Silnik', f: [['Cylindry', [4, 5, 6, 8, 10, 12]], ['Pojemność', [10, 80, 1], (v) => T3((v / 10).toFixed(1)) + ' l'], ['Ogranicznik', [55, 110, 1], (v) => v * 100 + ' obr./min'], ['Wysilenie', [0, 3, 1], (v) => ['spokojny', 'żwawy', 'ostry', 'wyścigowy'][v]]],
    make([cyl, cc, rr, t]) {
      const l = cc / 10, one = l / cyl, lim = clamp(Math.round(128 - one * 78), 35, 110), red = Math.min(rr, lim) * 100, hot = (red / 1000 - 5.5) / 5.5, per = 88 + t * 9 - hot * 12, nm = r5(l * per), np = r5(red * (0.86 + t * 0.012), 50), nt = r5(np * (0.6 + t * 0.045), 50), v = cyl >= 8;
      return { name: `${v ? 'V' : 'R'}${cyl} ${l.toFixed(1)} własny`, cyl, lay: v ? 'v' : 'r', nm, nt, kw: Math.round(nm * (0.86 + t * 0.02) * np * RPM / 1000), np, red, idle: 700 + t * 110, mass: Math.round(52 + cyl * 7 + l * 21), cost: price(1500 + l * 1500 + cyl * 420 + t * (1200 + l * 500) + hot * hot * 9000), snd: { 4: 'r4', 5: 'r5', 6: 'r6', 8: 'v8', 10: 'v10', 12: 'v12' }[cyl], cov: ['dark', 'alu', 'red', 'gold'][t], note: `${per.toFixed(0)} Nm z litra${rr > lim ? `, tak duże cylindry kręcą się najwyżej do ${lim * 100}` : ''}` };
    } },
  turbo: { name: 'Turbina', f: [['Sztuk', [1, 2]], ['Średnica koła', [40, 100, 2], (v) => v + ' mm'], ['Łożyska', [0, 1], (v) => ['ślizgowe', 'kulkowe'][v]]],
    make([n, d, b]) { const e = (d - 40) / 60, k = n === 2 ? 0.72 : 1; return { name: `${n === 2 ? '2 × ' : 'Turbina '}${d} mm własna`, max: +(0.6 + e * 1.4 + (n - 1) * 0.15).toFixed(2), spool: +(0.24 + e * 0.42 * k).toFixed(3), lag: +((0.22 + e * 1.05) * k * (b ? 0.75 : 1)).toFixed(2), choke: +(0.12 * (1 - e) ** 2).toFixed(3), mass: Math.round((10 + e * 18) * (n === 2 ? 1.8 : 1)), cost: price((1900 + e * 6200) * (n === 2 ? 1.8 : 1) + b * 1900), two: n === 2, note: `Do ${T3((0.6 + e * 1.4 + (n - 1) * 0.15).toFixed(2))} bar, ${e < 0.3 ? 'wstaje nisko' : e < 0.7 ? 'wstaje w połowie skali' : 'budzi się późno'}` }; } },
  gearbox: { name: 'Skrzynia', f: [['Biegi', [4, 5, 6, 7]], ['Pierwszy bieg', [22, 38, 1], (v) => v + '% prędkości'], ['Wytrzymałość', [3, 16, 1], (v) => v * 100 + ' Nm'], ['Zmiana biegu', [0, 2, 1], (v) => ['synchronizatory', 'kły', 'sekwencja'][v]]],
    make([n, a, c, s]) { const r = Array.from({ length: n }, (_, i) => +((a / 100) ** (1 - i / (n - 1) * (1 + 0.12 * (1 - i / (n - 1))))).toFixed(3)); r[n - 1] = 1; return { name: `${n}-biegowa własna`, r, shift: [0.27, 0.13, 0.06][s], cap: c * 100, mass: Math.round(26 + n * 2 + c * 2.2), cost: price(700 + n * 250 + c * 260 + s * 2300), note: `Zmiana ${T3([0.27, 0.13, 0.06][s])} s` }; } },
  exh: { name: 'Wydech', f: [['Średnica rury', [45, 90, 1], (v) => v + ' mm'], ['Tłumiki', [0, 2, 1]], ['Materiał', [0, 2, 1], (v) => ['stal', 'stal nierdzewna', 'tytan'][v]]],
    make([d, m, t]) { const e = (d - 45) / 45, k = 1 + 0.095 * Math.min(1, e * 1.35) - Math.max(0, e - 0.75) * 0.08 - m * 0.012; return { name: `Wydech ${d} mm własny`, lvl: Math.max(0, Math.min(4, Math.round(1.2 + e * 2.4 - m * 1.2))), k: +k.toFixed(3), lag: +(1 - e * 0.28).toFixed(2), mass: Math.round((9 + e * 8 + m * 5) * [1.1, 0.9, 0.55][t]), cost: price(500 + e * 1200 + m * 250 + [0, 900, 3400][t]), note: `${k >= 1 ? '+' : '−'}${T3((Math.abs(k - 1) * 100).toFixed(1))}% momentu${e > 0.75 ? ', tak gruba rura gubi dół' : ''}` }; } },
  tyre: { name: 'Opony', f: [['Mieszanka', [-5, 5, 1], (v) => (v < 0 ? `śnieg ${-v}` : v > 0 ? `szuter ${v}` : 'równa')], ['Kolce', [0, 3, 1], (v) => ['brak', 'krótkie', 'średnie', 'długie'][v]], ['Bieżnik', [-3, 3, 1], (v) => (v < 0 ? `na piasek ${-v}` : v > 0 ? `na błoto ${v}` : 'zwykły')]], pad: 2,
    make([b, k, r = 0]) { const e = b / 5, z = Math.abs(r) / 3, w = Math.abs(e), sum = 1 + e * 0.07 - k * 0.022 - z * 0.03, snow = 1 - e * 0.06 + k * 0.008 - z * 0.025, ice = 1 - e * 0.05 + k * 0.08 - z * 0.04, mud = 1 + r / 3 * 0.07 - w * 0.045 - k * 0.008, sand = 1 - r / 3 * 0.07 - w * 0.04 - k * 0.02, p = (v) => (v >= 1 ? '+' : '−') + Math.abs((v - 1) * 100).toFixed(0) + '%'; return { name: 'Opony własne', sum: +sum.toFixed(3), mud: +mud.toFixed(3), sand: +sand.toFixed(3), snow: +snow.toFixed(3), ice: +ice.toFixed(3), mass: 37 + k + Math.round(z * 3), cost: price(900 + Math.abs(b) * 450 + k * 500 + Math.abs(r) * 600), note: `Szuter ${p(sum)}, błoto ${p(mud)}, piasek ${p(sand)}, śnieg ${p(snow)}, lód ${p(ice)}` }; } },
  kit: { name: 'Pakiet nadwozia', f: [['Docisk', [0, 16, 1], (v) => Math.round(v * 100 * 1.6 / 9.81) + ' kg przy 144 km/h'], ['Poszerzenie', [0, 10, 1], (v) => v + ' cm']],
    make([a, w]) { const n = Math.max(1, Math.min(3, Math.round(a / 5 + w / 8))); return { name: 'Pakiet własny', aero: a / 10, cd: +(0.004 + a / 10 * 0.062 + w * 0.0022).toFixed(3), tw: w / 100, mass: Math.round(5 + a * 0.8 + w * 0.9), cost: price(900 + a * 480 + w * 260), tier: n, note: `Docisk ${Math.round(a * 16)} N/(10 m/s)², szerszy o ${w} cm` }; } },
};
const made = new Map();
// opis własnej części z identyfikatora albo null
export function own(kind, id) {
  const O = OWN[kind]; if (!O || typeof id !== 'string' || id.length > 40 || !/^x(_-?\d{1,3})+$/.test(id)) return null; const v = id.slice(2).split('_').map(Number); if (v.length === O.pad) v.push(0); if (v.length !== O.f.length) return null; // opony sprzed 1.20 nie mają bieżnika w identyfikatorze
  for (let i = 0; i < v.length; i++) { const R = O.f[i][1]; if (range(O.f[i]) ? v[i] < R[0] || v[i] > R[1] || (v[i] - R[0]) % R[2] : !R.includes(v[i])) return null; } return { ...O.make(v), own: v };
}
// pole ciągłe [od, do, krok] ma funkcję opisu albo krok 1; lista wyboru to dowolne inne tablice
export const range = (f) => f[1].length === 3 && f[1][1] > f[1][0] && (f[1][1] - f[1][0]) / f[1][2] >= 2 && f[1][2] <= 5 && f[1][2] < f[1][1];
export const ownId = (v) => 'x_' + v.join('_');
// czy część istnieje; własna dopisuje się do katalogu po cichu, więc listy sklepu jej nie pokazują, a reszta gry widzi ją jak każdą inną
export function known(kind, id) {
  const K = KINDS[kind]; if (!K) return false; if (Object.hasOwn(K, id)) return true; const d = own(kind, id) || (typeof id === 'string' ? worn(K, kind, id) : null); if (!d) return false;
  Object.defineProperty(K, id, { value: d, enumerable: false, configurable: true }); made.set(kind + id, [K, id]); if (made.size > 400) { const [k, [Q, q]] = made.entries().next().value; made.delete(k); delete Q[q]; } return true;
}
const EXTRA = { sc: 'none', exh: 'e0', intake: 'i0', ecu: 'c0', brk: 'b0', tyre: 't0', light: 'l0', kit: 'k0', cool: 'q0', clutch: 's0', diff: 'd0' }; // części, których nie miały starsze zapisy
export const RIMS = ['Seryjne', 'Pięć ramion', 'Szprychowe', 'Rajdowe', 'Turbinowe'], WHEELS = ['Seryjna', 'Zamsz, trzy ramiona', 'Płaska rajdowa'], TRIMS = ['Tkanina', 'Czarny zamsz', 'Skóra', 'Goła blacha'], HANDS = ['Gołe dłonie', 'Czarna skóra', 'Brązowa skóra', 'Rajdowe zamsz'];
const HAND0 = { p911: 1, delta: 3 }; // rękawiczki, z którymi auto zaczyna
// masa części seryjnych jest już w masie nadwozia, więc liczy się tylko różnica
const EXTRA_MASS = EXHS.e0.mass + INTAKES.i0.mass + BRAKES.b0.mass + TYRES.t0.mass + COOLS.q0.mass + CLUTCHES.s0.mass;
export const LIMITS = { lim: [50, 2500, 5], boost: [0.1, 1.8, 0.05], psc: [0.2, 1.1, 0.05], top: [150, 260, 5], ride: [-30, 40, 5], stiff: [70, 140, 5], split: [25, 65, 5], lock: [0, 100, 10], ballast: [0, 100, 10], lz: [-150, 150, 10], lx: [-50, 50, 5], da: [0, 24, 2], dh: [50, 150, 10], dp: [1.4, 2.8, 0.1], dc: [3, 9, 0.5], dd: [0, 100, 10] };
// Ustawienia do driftu w wersji fabrycznej: dodatkowy skręt kół [°], siła ręcznego [%], ciśnienie w tylnych oponach [bar], wyprzedzenie osi kół [°], blokada tylnego dyferencjału [%]. Starsze zapisy ich nie mają.
export const DRIFT0 = { da: 0, dh: 100, dp: 2.1, dc: 6, dd: 0 };
// Wyważenie: akumulator, koło zapasowe i narzędzia (GEAR kg, są już w masie auta) da się przełożyć razem z obciążnikami. lz: cm do przodu, lx: cm w prawo od miejsca fabrycznego.
export const GEAR = 60;

// Miejsce BMW E34 zajęła Delta. Zapisane E34 zmienia nadwozie, a części, nazwa i wygląd idą za nim; nietknięte seryjne E34 staje się seryjną Deltą.
const OLD = { engine: 'r6', turbo: 'none', gearbox: 'g5', susp: 'semi', drive: 'rwd' };
// Od 1.16 auta mają własne nazwy. Zapisany projekt zmienia tylko nazwę fabryczną, nadana przez gracza zostaje; id aut są w zapisach, więc się nie zmieniają.
const RENAMED = { 'Mercedes W201': 'w201', 'Lancia Delta Integrale': 'delta', 'Audi Quattro': 'quattro' };
const fresh = (n) => (Object.hasOwn(RENAMED, n) ? BASES[RENAMED[n]].name : /^Quattro( \d+| klienta)?$/.test(n) ? n.replace('Quattro', BASES.quattro.short) : n);
function legend(p) { if (p?.base !== 'e34') return p; const name = !p.name || p.name === 'BMW E34' ? BASES.delta.name : p.name, plain = Object.entries(OLD).every(([k, v]) => p[k] === undefined || p[k] === v) && !(p.stage > 0) && (p.sc ?? 'none') === 'none' && !p.out?.length; return plain ? { ...BASES.delta.stock, ...Object.fromEntries(Object.entries(p).filter(([k]) => !(k in OLD) && !['boost', 'top', 'stiff', 'split', 'stage'].includes(k))), base: 'delta', name } : { ...OLD, ...p, base: 'delta', name }; }
// Projekt z zapisu może być stary albo uszkodzony: każde pole wraca do dozwolonego zakresu
export function normalize(p) {
  p = legend(p); const b = BASES[p?.base] || BASES.w201, s = b.stock, o = { id: String(p?.id || b.id), name: fresh(String(p?.name || b.name)).slice(0, 24), base: b.id, liv: clamp(p?.liv | 0, 0, b.liveries.length - 1) }, num = (k, d) => { const [a, z, st] = LIMITS[k], v = Number(p?.[k]); return Number.isFinite(v) ? +(Math.round(clamp(v, a, z) / st) * st).toFixed(2) : d; };
  for (const k of Object.keys(KINDS)) if (k !== 'stage') o[k] = known(k, p?.[k]) ? p[k] : s[k] ?? EXTRA[k];
  o.out = OUTS.filter((k) => Array.isArray(p?.out) && p.out.includes(k)); if (o.out.includes('engine')) { o.turbo = o.sc = 'none'; if (!o.out.includes('intake')) o.out.push('intake'); } // osprzęt schodzi razem z silnikiem
  o.free = FREE.filter((k) => Array.isArray(p?.free) && p.free.includes(k) && has(o, k)); // niedokręcone
  o.stage = clamp(p?.stage | 0, 0, STAGES.length - 1); for (const k of ['top', 'ride', 'stiff', 'split']) o[k] = num(k, s[k]); o.lock = num('lock', 40); for (const k of ['ballast', 'lz', 'lx']) o[k] = num(k, 0); for (const k in DRIFT0) o[k] = num(k, DRIFT0[k]); // starsze zapisy nie mają blokady centralnej ani wyważenia
  o.lim = Number(p?.lim) > 0 ? num('lim', 0) : 0; // limit mocy [KM], 0 = bez limitu, tak jak w starszych zapisach
  o.psc = o.sc === 'none' ? 0 : Math.min(num('psc', SCS[o.sc].max), pressMax(o));
  o.boost = o.turbo === 'none' ? 0 : Math.min(num('boost', s.boost || 0.5), boostMax(o)); const hex = (v) => (/^#[0-9a-f]{6}$/i.test(v) ? v : null);
  o.paint = hex(p?.paint); o.acc = hex(p?.acc); o.wing = clamp(p?.wing ?? b.look.wing, 0, 3) | 0; for (const k of ['bump', 'fend', 'lip', 'mirr']) o[k] = clamp(p?.[k] | 0, 0, BODY[k][1].length - 1); o.lpos = clamp(p?.lpos ?? lampSpot(b.id), 0, 2) | 0; o.fin = Number.isInteger(p?.fin) && FINISHES[p.fin] ? p.fin : null; o.dec = clamp(p?.dec | 0, 0, DECALS.length - 1); o.numc = hex(p?.numc); o.pods = [0, 2, 4].includes(p?.pods) ? p.pods : b.look.pods; o.rim = clamp(p?.rim | 0, 0, RIMS.length - 1); o.hoodv = clamp(p?.hoodv | 0, 0, BODY.hoodv[1].length - 1); o.rimc = hex(p?.rimc); o.swh = clamp(p?.swh | 0, 0, WHEELS.length - 1); o.trim = clamp(p?.trim | 0, 0, TRIMS.length - 1); o.gloves = clamp(p?.gloves ?? HAND0[b.id] ?? 0, 0, HANDS.length - 1) | 0; o.num = /^\d{1,3}$/.test(p?.num) ? p.num : null; return o;
}
// Wyjęte części. Turbo i kompresor mają własne 'none'; tu są te, bez których auto nie pojedzie. Pole z nazwą części pamięta ostatnią, więc fizyka i masa zawsze mają z czego liczyć.
export const OUTS = ['engine', 'intake', 'ecu', 'gearbox', 'drive', 'exh', 'susp', 'brk', 'tyre'], has = (p, k) => p[k] !== 'none' && !p.out?.includes(k);
// stanowiska warsztatu: co da się przykręcać samemu i gdzie
export const ZONES = { bay: ['engine', 'turbo', 'sc', 'intake', 'ecu'], under: ['exh', 'drive', 'gearbox'], wheels: ['tyre', 'brk', 'susp'] }, FREE = Object.values(ZONES).flat(), zoneOf = (k) => Object.keys(ZONES).find((z) => ZONES[z].includes(k));
// Kolejność jak w prawdziwym aucie: do hamulców i zawieszenia wchodzi się po zdjęciu kół, do skrzyni po wyjęciu napędu. Pusty napis = droga wolna.
const off = (p, k) => p.out.includes(k), idle = (p, k) => off(p, k) || p.free.includes(k);
export function blocked(p, k) {
  if ((k === 'brk' || k === 'susp') && !off(p, 'tyre')) return 'Najpierw zdejmij koła'; if (k === 'gearbox' && !off(p, 'drive')) return 'Najpierw wyjmij napęd';
  if (k === 'tyre' && off(p, k)) return idle(p, 'susp') ? 'Najpierw skręć zawieszenie' : idle(p, 'brk') ? 'Najpierw skręć hamulce' : ''; if (k === 'drive' && off(p, k) && idle(p, 'gearbox')) return 'Najpierw skręć skrzynię'; return '';
}
const LACK = { engine: 'silnika', intake: 'dolotu', ecu: 'sterownika', gearbox: 'skrzyni', drive: 'napędu', exh: 'wydechu', susp: 'zawieszenia', brk: 'hamulców', tyre: 'kół' };
export const lacks = (p) => (p.out || []).map((k) => LACK[k]).join(', ').replace(/, ([^,]*)$/, ' i $1'); // pusty napis = auto kompletne
// magazyn: silnik leży na półce razem ze swoim tuningiem
export const partKey = (kind, id, stage = 0) => `${kind}:${id}` + (kind === 'engine' ? ':' + stage : '');
export const mounted = (p) => Object.keys(KINDS).filter((k) => k !== 'stage' && has(p, k)).map((k) => partKey(k, p[k], p.stage));
export function put(inv, key, n) { inv[key] = Math.max(0, (inv[key] || 0) + n); if (!inv[key]) delete inv[key]; }
// to, co zniknęło z auta, wraca na półkę, a to, co przybyło, z niej schodzi
export function settle(inv, old, next) { const a = mounted(old), b = mounted(next); for (const k of a) if (!b.includes(k)) put(inv, k, 1); for (const k of b) if (!a.includes(k)) put(inv, k, -1); }
export const capOf = (p) => +(STAGES[p.stage].cap + (ENGINES[p.engine].cap || 0) + (COOLS[p.cool]?.cap || 0)).toFixed(2);
// silnik znosi sumę ciśnień: kompresor ma pierwszeństwo, turbo dostaje resztę
export const pressMax = (p) => +Math.min(SCS[p.sc].max, capOf(p) - (p.turbo === 'none' ? 0 : 0.3)).toFixed(2);
export const boostMax = (p) => +Math.min(TURBOS[p.turbo].max, capOf(p) - (p.psc || 0)).toFixed(2);
export const newProject = (base, id = base, name) => normalize({ ...BASES[base].stock, id, base, name });
export const livery = (p) => {
  const l = BASES[p.base].liveries[p.liv], body = p.paint || l.body;
  // pakiet Evo maluje dół W201 w kolorze nadwozia zamiast szarych osłon
  const low = (p.paint && l.low === l.body) || (p.bump === 2 && l.stock && p.base === 'w201') ? body : l.low;
  return { ...l, body, roof: p.paint && l.roof === l.body ? p.paint : l.roof, low, acc: p.acc || l.acc, rim: p.rimc || l.rim, num: p.num || l.num, numc: p.numc || '#f7f4ec', fin: p.fin ?? (l.metal ? 1 : 0), dec: p.dec | 0 };
};

// moment wolnossącego silnika [Nm]: przechodzi przez szczyt momentu i punkt mocy maksymalnej
export function naTorque(e, stage, rpm) {
  const E = ENGINES[e], S = STAGES[stage], up = 1 + S.red / E.red * 0.8, nt = E.nt * up, np = E.np * up, tp = E.kw * 1000 / (E.np * RPM), n = Math.max(0, rpm);
  return S.k * (n < nt ? E.nm * (1 - 0.42 * ((nt - n) / nt) ** 2) : Math.max(0, E.nm - (E.nm - tp) * ((n - nt) / (np - nt)) ** 2));
}
export const spoolAt = (t, rn) => { const T = TURBOS[t], x = clamp((rn - T.spool * 0.55) / (T.spool * 0.45), 0, 1); return T.max ? x * x * (3 - 2 * x) * (1 - T.choke * clamp((rn - 0.7) / 0.3, 0, 1)) : 0; };
export const BOOST_GAIN = 0.68;
// ciśnienie kompresora jako część maksimum przy obrotach rn (0..1)
export const scAt = (k, rn) => { const S = SCS[k]; return S.max ? 1 - S.shape + S.shape * clamp(rn, 0, 1) ** 1.8 : 0; };

export function buildSpec(p) {
  p = normalize(p); const b = BASES[p.base], E = ENGINES[p.engine], T = TURBOS[p.turbo], X = GEARBOXES[p.gearbox], U = SUSPS[p.susp], D = DRIVES[p.drive], Q = SCS[p.sc], Eh = EXHS[p.exh], In = INTAKES[p.intake], Cu = ECUS[p.ecu], Br = BRAKES[p.brk], Ty = TYRES[p.tyre], Kt = KITS[p.kit], Co = COOLS[p.cool], Cl = CLUTCHES[p.clutch], Df = DIFFS[p.diff];
  const Bf = bodyFx(p, b), tw = Math.max(Kt.tw, Bf.tw);   // błotniki i body kit nie sumują szerokości, liczy się szersze
  const m = Math.round(b.body + E.mass + T.mass + X.mass + U.mass + D.mass + Q.mass + Eh.mass + In.mass + Br.mass + Ty.mass + Co.mass + Cl.mass + Df.mass - EXTRA_MASS + LIGHTS[p.light].mass + Kt.mass + Bf.m) + p.ballast, load = GEAR + p.ballast, red = E.red + STAGES[p.stage].red + Cu.red, s = p.stiff / 100, ride = p.ride / 1000, top = p.top / 3.6;
  // cięższy silnik przesuwa środek masy do przodu
  const cg0 = clamp(b.cg + (b.rear ? -1 : 1) * (E.mass + Q.mass - ENGINES[b.stock.engine].mass) / (m - p.ballast) * 0.45, Math.min(0.46, b.cg - 0.03), 0.56), cg = cg0 + load * p.lz / 100 / m / b.wb;
  const spec = { id: b.id, base: b.id, rear: !!b.rear, swh: p.swh, trim: p.trim, gloves: p.gloves, name: p.name, m, wb: b.wb, vwb: b.vwb ?? b.wb, cg, cg0, cgx: -load * p.lx / 100 / m, bodyCg: b.cg, tw: b.tw + tw, h: 0.5 + ride, ride, L: b.L, bodyW: b.W, kitW: Kt.tw / 2, fendW: (tw - Kt.tw) / 2, W: b.W + tw, H: b.H, wheelR: b.wheelR, steer: b.steer, brake: b.brake * Br.k, brakeLim: Br.lim, brakePen: Br.pen, sum: Ty.sum, mud: Ty.mud, sand: Ty.sand, snow: Ty.snow, ice: Ty.ice, aero: Kt.aero + Bf.a, cd: 0.5 + Kt.cd + Bf.cd, grip: b.grip * U.grip * (1 - ride * 0.5) * Bf.gr, drvLim: Df.lim, drvPen: Df.pen, rearBias: U.rear * Df.rear * (p.drive === 'awd' ? 1.005 : 0.99),
    idle: E.idle, redline: red, cyl: E.cyl, snd: E.snd, vg: X.r.map((r) => r * top), shiftT: X.shift * Cl.k, cap: X.cap, boost: p.boost, turbo: p.turbo, lag: T.lag * Eh.lag, hold: Cu.lag || 0, pops: !!Cu.pops, intake: In.hi, gbx: X.shift < 0.2 ? 1 : 0, psc: p.psc, sc: Q.type || null, exh: Eh.lvl, press: +(p.boost + p.psc).toFixed(2), front: p.drive === 'awd' ? p.split / 100 : 0, lock: p.drive === 'awd' ? p.lock / 100 : 0,
    torque: (rpm) => naTorque(p.engine, p.stage, rpm) * Bf.tq * Eh.k * Cu.k * Co.k * (In.k + In.hi * clamp(rpm / red, 0, 1) ** 2) * (1 - Q.loss * clamp(rpm / red, 0, 1)), scp: (rn) => p.psc * scAt(p.sc, rn), spool: (rn) => spoolAt(p.turbo, rn),
    drift: { angle: p.da * Math.PI / 180, hand: p.dh / 100, air: +((p.dp - DRIFT0.dp) / 0.7).toFixed(3), caster: (p.dc - DRIFT0.dc) / 3, diff: p.dd / 100 },
    worn: Object.fromEntries(['engine', 'gearbox', 'susp'].map((k) => [k, 1 - stateOf(p[k])[0] / 100])),   // zużycie części ze złomowiska, tylko dla dźwięku
    inertia: [m * 1.59, m * 1.70, m * 0.5], k: m * 26 * s, pre: m * G / 4 * (1 - s), c: m * 2.72 * U.c * Math.sqrt(s), travel: U.travel + ride * 0.8, rollArm: 0.42 * U.roll * (1 + ride * 3), clear: clamp(1 - ride * 9, 0.6, 1.35), liveries: b.liveries };
  if (p.lim) { const k = limitK(spec, p.lim), full = spec.torque; if (k < 1) spec.torque = (rpm) => full(rpm) * k; }
  return spec;
}
// Moment przy pełnym gazie i pełnym doładowaniu, zanim obetnie go skrzynia
const rawAt = (s, n) => s.torque(n) * (1 + BOOST_GAIN * (s.boost * s.spool(n / s.redline) + s.scp(n / s.redline)));
// Limit mocy: jaką część momentu zostawić na każdych obrotach, żeby szczyt mocy wypadł dokładnie na limicie.
// Obcięcie samego szczytu zostawiłoby na dole moment mocnego silnika, więc auto dalej ruszałoby jak bez limitu. Skrzynia obcina dopiero to, co przejdzie przez limit.
function limitK(s, lim) {
  const L = []; for (let n = 1000; n <= s.redline; n += 50) L.push([rawAt(s, n), n * RPM / 735.5]);
  const top = (k) => Math.max(...L.map(([raw, w]) => Math.min(raw * k, s.cap) * w)); if (top(1) <= lim) return 1;
  let a = 0, b = 1; for (let i = 0; i < 30; i++) { const k = (a + b) / 2; if (top(k) > lim) b = k; else a = k; } return b;
}
// krzywa z hamowni przy ustalonym doładowaniu
export function dyno(p, step = 100) {
  const s = buildSpec(p), out = []; for (let n = 1000; n <= s.redline; n += step) { const raw = rawAt(s, n), nm = Math.min(raw, s.cap); out.push({ n, nm, raw, hp: nm * n * RPM / 735.5 }); } return out;
}
export const flat = { map: { grip: { road: 1.62, off: 1.25 } }, n: 9e9, winter: false, heightAt: () => 0, normalAt: (x, z, o) => { o.x = 0; o.y = 1; o.z = 0; return o; }, surfaceAt: () => 0, project: (x, z, o) => { o.i = 0; o.s = z; o.d = 0; o.w = 4; o.surf = 0; return o; }, pointAt: (s, d, o) => { o.x = -d; o.z = s; o.h = 0; return o; } };
// liczby do garażu: szczyty z hamowni i start 0-100 policzony tą samą fizyką, która działa na trasie
export function stats(p) {
  const s = buildSpec(p), d = dyno(p, 50), hp = d.reduce((a, b) => (b.hp > a.hp ? b : a)), nm = d.reduce((a, b) => (b.nm > a.nm ? b : a)), C = makeCar(s, flat); placeCar(C, 0); let t = 0; const g = { gas: 1, brake: 0, steer: 0, hand: 0 };
  while (C.speed < 27.78 && t < 25) { stepCar(C, g, STEP, null); t += STEP; }
  let b0 = 0; { const B = makeCar(s, flat); placeCar(B, 0, 0, 27.78); const z = B.p[2]; let q = 0; do { stepCar(B, { gas: 0, brake: 1, steer: 0, hand: 0 }, STEP, null); q += STEP; } while (B.fwd > 0.6 && q < 12); b0 = B.p[2] - z; }
  return { stop: b0, hp: Math.round(hp.hp), hpAt: hp.n, nm: Math.round(nm.nm), nmAt: nm.n, m: s.m, t100: t < 25 ? t : null, top: Math.round(s.vg.at(-1) * 3.6), slip: d.some((q) => q.raw > s.cap + 1), front: Math.round((1 - 0) * s.cg * 100) };
}
// cztery wagi pod kołami [kg]: lewy przód, prawy przód, lewy tył, prawy tył
export function corners(s) { const l = 0.5 + s.cgx / s.tw; return [s.cg * l, s.cg * (1 - l), (1 - s.cg) * l, (1 - s.cg) * (1 - l)].map((k) => Math.round(s.m * k)); }
