// Plan miasta: skrócona Warszawa. Współrzędne to metry na wschód i północ od ronda de Gaulle'a, w skali ok. 1:2 względem mapy.
// Trzecia liczba w punkcie to wysokość jezdni; bez niej droga leży na terenie. Szerokości ulic są prawdziwe, bo auto też jest.
export const CITY = {
  id: 'warszawa', name: 'Warszawa', place: 'Miasto i brzeg Wisły', season: 'summer', city: true, seed: 71, width: 12, hills: 14, look: { fogD: 0.0006 },
  grip: { road: 1.66, off: 1.22, asphalt: 1.84, cobble: 1.6 }, seg: [],
  box: [-1400, -1240, 2060, 1310],                       // zachód, południe, wschód, północ
};

export const NODES = {
  palma: [0, 0], dmow: [-358, -100], jana: [-800, -245], platj: [-650, -200], onz: [-808, 78], plats: [-690, 120], marsw: [-467, 200], nowsw: [-136, 278],
  krol: [-542, 389], krolk: [-256, 523], kart: [-205, 430], bank: [-685, 675], wzk: [-290, 812], zamk: [-300, 905], jpsol: [-905, 690], grjp: [-846, 360],
  tk: [37, -189], kosz: [63, -450], rozd: [80, -580], konst: [-211, -523], zbaw: [-150, -667], polit: [-392, -645], unia: [-110, -930], belw: [40, -950],
  nien: [-745, -640], rak: [-700, -960], towj: [-1180, -302], dasz: [-1200, 20], grt: [-1190, 310], town: [-1160, 662],
  m1: [130, 49, 14], m1e: [960, 364, 5.2], wasz: [1023, 389], tam: [90, 395], sww: [262, 470, 4.3], swe: [680, 730, 4.8], ziel: [960, 760], karb: [120, 640],
  wzw: [-165, 868, 9.6], wze: [310, 1110, 4.8], dworz: [880, 900], ludna: [602, 66], ks: [420, 20], lazs: [690, -525, 4.6], laze: [1340, -120, 5.4], wiatr: [1400, -60],
  gar: [1180, 440], lasg: [1510, -30], lasw: [1500, 660], lasm: [1800, 330], krzyz: [1340, 520], waln: [1760, -760], sas: [1060, -20], lach: [470, 850],
};

// k: a = asfalt, b = bruk, s = szuter; tram: tory środkiem; deck: most na filarach; j: hopy [położenie 0..1, wysokość]
export const STREETS = [
  { n: 'Aleje Jerozolimskie', k: 'a', w: 22, tram: 1, p: [[-1400, -342], 'towj', 'jana', 'platj', 'dmow', 'palma', 'm1'] },
  { n: 'Most Poniatowskiego', k: 'a', w: 17, tram: 1, deck: 'stone', p: ['m1', [330, 125, 13.2], [560, 212, 12.2], [800, 303, 9.4], 'm1e'] },
  { n: 'Rondo Waszyngtona', k: 'a', w: 17, tram: 1, p: ['m1e', 'wasz'] },
  { n: 'Aleja Waszyngtona', k: 'a', w: 16, tram: 1, p: ['wasz', [1190, 190], 'wiatr', 'lasg'] },
  { n: 'Zieleniecka', k: 'a', w: 16, p: ['wasz', [1040, 560], 'ziel', 'dworz'] },
  { n: 'Grochowska', k: 'a', w: 13, p: ['wasz', 'gar', 'krzyz', 'lasw'] },
  { n: 'Marszałkowska', k: 'a', w: 22, tram: 1, p: [[-770, 1310], [-745, 960], 'bank', 'krol', 'marsw', 'dmow', [-290, -300], 'konst', 'zbaw', 'unia', [-95, -1240]] },
  { n: 'Świętokrzyska', k: 'a', w: 18, p: ['onz', 'plats', 'marsw', 'nowsw'] },
  { n: 'Prosta', k: 'a', w: 18, p: [[-1400, -5], 'dasz', 'onz'] },
  { n: 'Tamka', k: 'a', w: 10.5, p: ['nowsw', [-20, 335], 'tam', 'sww'] },
  { n: 'Most Świętokrzyski', k: 'a', w: 14, deck: 'cable', p: ['sww', [330, 508, 6.9], [430, 568, 9], [560, 660, 7.6], 'swe'] },
  { n: 'Sokola', k: 'a', w: 13, p: ['swe', [820, 775], 'ziel'] },
  { n: 'Emilii Plater', k: 'a', w: 13, p: ['platj', [-672, -40], 'plats', [-705, 240], [-695, 368]] },
  { n: 'Aleja Jana Pawła II', k: 'a', w: 20, tram: 1, p: [[-985, 1310], [-955, 980], 'jpsol', 'grjp', 'onz', 'jana', [-785, -450], 'nien', 'rak', [-690, -1240]] },
  { n: 'Aleja Solidarności', k: 'a', w: 19, tram: 1, p: [[-1400, 640], 'town', 'jpsol', 'bank', [-480, 770], 'wzk', 'wzw'] },
  { n: 'Most Śląsko-Dąbrowski', k: 'a', w: 16, tram: 1, deck: 'steel', p: ['wzw', [-40, 935, 10], [80, 995, 9.6], [200, 1055, 7.6], 'wze'] },
  { n: 'Targowa', k: 'a', w: 15, p: ['wze', [520, 1090], [710, 1010], 'dworz'] },
  { n: 'Krakowskie Przedmieście', k: 'b', w: 12, p: ['nowsw', 'kart', 'krolk', [-285, 690], 'wzk', 'zamk'] },
  { n: 'Nowy Świat', k: 'a', w: 11, p: ['palma', [-66, 140], 'nowsw'] },
  { n: 'Królewska', k: 'a', w: 14, p: [[-1400, 300], 'grt', 'grjp', [-695, 368], 'krol', [-400, 452], 'krolk'] },
  { n: 'Towarowa', k: 'a', w: 18, p: [[-1150, -640], 'towj', 'dasz', 'grt', 'town', [-1130, 1000], [-955, 980]] },
  { n: 'Aleje Ujazdowskie', k: 'a', w: 15, p: ['palma', 'tk', 'kosz', 'rozd', [70, -770], 'belw', [20, -1240]] },
  { n: 'Koszykowa', k: 'a', w: 11, p: [[-590, -590], [-400, -520], 'konst', [-80, -485], 'kosz'] },
  { n: 'Aleja Wyzwolenia', k: 'a', w: 13, p: ['nien', 'polit', 'zbaw', 'rozd'] },
  { n: 'Rakowiecka', k: 'a', w: 13, p: [[-1150, -940], 'rak', [-400, -945], 'unia', 'belw'] },
  { n: 'Karowa', k: 'b', w: 9, p: ['kart', [-125, 452], [-58, 432], [-14, 462], [-34, 512], [-62, 552], [-34, 596], [30, 600], 'karb'] },
  { n: 'Książęca', k: 'a', w: 11, p: ['tk', [165, -172], [300, -85], 'ks', 'ludna'] },
  { n: 'Dobra', k: 'a', w: 10, p: ['tam', [205, 265], [315, 150], 'ks'] },
  { n: 'Wisłostrada', k: 'a', w: 19, p: [[1890, -1240], [1480, -862], [1195, -628], [1060, -520], [922, -392], [735, -110], 'ludna', [512, 175], [385, 325], 'sww', 'karb', [-10, 795], [-100, 905], [-215, 1040], [-400, 1240], [-460, 1310]] },
  { n: 'Trasa Łazienkowska', k: 'a', w: 20, p: ['rozd', [250, -612], [500, -590], 'lazs'] },
  { n: 'Most Łazienkowski', k: 'a', w: 20, deck: 'steel', p: ['lazs', [880, -426, 9.8], [1050, -317, 10.2], [1200, -215, 9], 'laze'] },
  { n: 'Łazienkowska', k: 'a', w: 20, p: ['laze', 'wiatr'] },
  { n: 'Podjazd', k: 'a', w: 8, p: [[1198, 388], 'gar'] },
  // rajdowa strona: prawy brzeg Wisły i las
  { n: 'Prawy brzeg', k: 's', w: 7.4, j: [[0.17, 1.2], [0.52, 1.3], [0.8, 1.1]], p: ['waln', [1650, -640], [1590, -500], [1430, -440], [1330, -330], [1205, -262], [1130, -140], 'sas', [945, 60], [905, 190], [815, 262], [765, 385], [690, 450], [655, 560], [560, 640], [500, 730], 'lach', [355, 890], [270, 1010], [150, 1080], [60, 1200], [-20, 1310]] },
  { n: 'Leśna', k: 's', w: 7, j: [[0.24, 1.3], [0.6, 1.4]], p: ['lasg', [1620, 60], [1735, -25], [1860, 50], [1905, 200], 'lasm', [1865, 480], [1760, 625], [1625, 560], 'lasw', [1565, 810], [1430, 905], [1265, 850], [1150, 985], [1000, 950], 'dworz'] },
  { n: 'Wydmowa', k: 's', w: 6.6, j: [[0.5, 1.2]], p: ['lasg', [1575, -190], [1720, -290], [1660, -450], [1815, -570], 'waln'] },
  { n: 'Przecinka', k: 's', w: 5.8, p: ['lasm', [1660, 285], [1500, 400], 'krzyz'] },
  { n: 'Wał', k: 's', w: 6.6, p: ['swe', [610, 790], 'lach'] },
  { n: 'Saska', k: 's', w: 6.6, p: ['sas', [1170, 20], [1290, 40], 'wiatr'] },
];

// Place: koło asfaltu o promieniu r z wyspą o promieniu i
export const PLAZAS = [
  { at: 'palma', r: 27, i: 6.5, n: 'Rondo de Gaulle\'a' }, { at: 'dmow', r: 33, i: 0, n: 'Rondo Dmowskiego' }, { at: 'onz', r: 34, i: 15, n: 'Rondo ONZ' }, { at: 'dasz', r: 33, i: 14, n: 'Rondo Daszyńskiego' },
  { at: 'bank', r: 34, i: 0, n: 'Plac Bankowy' }, { at: 'zbaw', r: 26, i: 12, n: 'Plac Zbawiciela' }, { at: 'konst', r: 32, i: 0, n: 'Plac Konstytucji' }, { at: 'wasz', r: 38, i: 16, n: 'Rondo Waszyngtona' },
  { at: 'tk', r: 24, i: 0, n: 'Plac Trzech Krzyży' }, { at: 'rozd', r: 30, i: 12, n: 'Plac na Rozdrożu' }, { at: 'wiatr', r: 32, i: 13, n: 'Rondo Wiatraczna' }, { at: 'zamk', r: 27, i: 3, k: 'b', n: 'Plac Zamkowy' },
  { at: [-470, 40], r: 47, i: 0, n: 'Plac Defilad' }, { at: 'dworz', r: 27, i: 0, n: 'Dworzec Wschodni' }, { at: 'polit', r: 25, i: 10, n: 'Plac Politechniki' },
];

// Wisła i skarpa: łamane z północy na południe i z południa na północ
export const RIVER = [[2700, -1660], [2141, -1207], [1595, -762], [1050, -317], [641, 250], [402, 584], [10, 1001], [-552, 1630], [-1000, 2300]], RIVER_W = 104;
export const SCARP = [[700, -2200], [430, -1250], [330, -760], [250, -520], [170, -250], [110, 0], [30, 240], [-60, 470], [-130, 700], [-215, 960], [-420, 1400], [-900, 2300]];

// Miejsca, w których liczy się wynik
export const ZONES = [
  { id: 'defilad', n: 'Plac Defilad', at: [-455, 45], r: 78, m: [9000, 5000, 2200] },
  { id: 'onz', n: 'Rondo ONZ', at: 'onz', r: 62, m: [7000, 4000, 1800] },
  { id: 'wasz', n: 'Rondo Waszyngtona', at: 'wasz', r: 62, m: [7000, 4000, 1800] },
  { id: 'dmow', n: 'Rondo Dmowskiego', at: 'dmow', r: 60, m: [6000, 3400, 1500] },
];
// Odcinki w mieście i za Wisłą: kolejne węzły; czas odniesienia T to przejazd kierowcy testowego (test/miasto.mjs)
export const RUNS = [
  { id: 'karowa', n: 'Karowa', note: 'Bruk, serpentyna w dół i Tamką z powrotem', via: ['kart', 'karb', 'sww', 'tam', 'nowsw', 'kart'], T: 61 },
  { id: 'brzeg', n: 'Prawy brzeg', note: 'Szuter wzdłuż Wisły, pod czterema mostami', via: ['waln', '@Prawy brzeg'], T: 88 },
  { id: 'las', n: 'Las za Pragą', note: 'Szuter i dwie hopy między sosnami', via: ['lasg', 'lasm', 'lasw', 'dworz'], T: 90 },
  { id: 'mosty', n: 'Dwa mosty', note: 'Asfalt: Poniatowski, Wisłostrada i Świętokrzyski', via: ['wasz', 'm1e', 'm1', 'palma', 'nowsw', 'tam', 'sww', 'swe', 'ziel', 'wasz'], T: 93 },
];
export const SPAWN = { street: 'Podjazd', s: 7 };
