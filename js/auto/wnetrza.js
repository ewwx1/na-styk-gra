// Wnętrza czterech aut jako dane: deska, zegary, konsola, kierownica, fotele i barwy każdego wykończenia.
// Wykończenie z projektu (spec.trim) to 0 tkanina, 1 czarny zamsz, 2 skóra, 3 goła blacha; kierownica (spec.swh) 0 oznacza fabryczną.
// Współrzędne zegarów są w metrach na tarczy: x w prawo, y w górę, przed przeskalowaniem całej puszki.

// parametry materiału każdego wykończenia; rough i env decydują, jak mocno łapie światło
export const FINISH = [
  { name: 'tkanina', bump: 'cloth', rough: 0.95, env: 0.25, depth: 0.8, gloss: 0.6 },
  { name: 'zamsz', bump: 'suede', rough: 0.98, env: 0.18, depth: 1.0, gloss: 0.35 },
  { name: 'skóra', bump: 'grain', rough: 0.40, env: 0.75, depth: 0.7, gloss: 1.0 },
  { name: 'blacha', bump: 'grain', rough: 0.55, env: 0.6, depth: 0.4, gloss: 0.8 },
];
const SUEDE = { dash: '#17181a', card: '#1b1c1f', seat: '#1d1e21', carpet: '#121214' };
const BARE = { dash: '#1b1c1e', card: 'body', seat: '#202226', carpet: '#4a4d52', sew: '#6d7178' };

export const CABINS = {
  w201: {
    finish: [
      { dash: '#2b221d', card: '#4a3628', seat: 'cloth', carpet: '#2a1d15', sew: '#8a7a6a' },
      { ...SUEDE, sew: '#8b8f96' },
      { dash: '#2e211a', card: '#8a4d27', seat: '#9a5a2e', carpet: '#3a2316', sew: '#c98d5c' },
      BARE,
    ],
    wood: 'zebrano', seats: 'flutes', wheel: 'w201', knob: 'leather', stack: 'klima', tunnel: 'wood',
    // przekrój deski: [wysokość względem podszybia, cofnięcie od szyby]
    dash: [[0.004, 0.02], [0.022, 0.10], [0.030, 0.22], [0.028, 0.355], [0.018, 0.388], [-0.004, 0.402], [-0.050, 0.400], [-0.058, 0.394], [-0.092, 0.394], [-0.100, 0.402], [-0.165, 0.404], [-0.190, 0.392], [-0.235, 0.340], [-0.300, 0.290]], strip: [7, 9],
    cluster: {
      w: 0.30, h: 0.128, needle: '#ff8a1e', ink: '#f3efe4', tick: '#f3efe4',
      tach: { x: 0.098, y: -0.004, r: 0.046 }, speed: { x: 0, y: -0.001, r: 0.058 }, info: { x: 0, y: -0.030, on: 'speed' },
      small: [{ x: -0.098, y: -0.004, r: 0.046, kind: 'combo' }],
    },
  },
  delta: {
    finish: [
      { dash: '#1b1c20', card: '#24262c', seat: 'cloth', carpet: '#141416', sew: '#b23a30' },
      { dash: '#18191c', card: '#1d1e23', seat: '#222329', carpet: '#121214', sew: '#d8281e' },
      { dash: '#1d1b1d', card: '#232125', seat: '#242226', carpet: '#151315', sew: '#d8281e' },
      BARE,
    ],
    wood: null, seats: 'bucket', wheel: 'rally', knob: 'rally', stack: 'rally', tunnel: 'metal', rally: true,
    dash: [[0.004, 0.02], [0.026, 0.09], [0.034, 0.20], [0.032, 0.310], [0.020, 0.338], [-0.010, 0.344], [-0.040, 0.340], [-0.050, 0.350], [-0.056, 0.392], [-0.072, 0.404], [-0.150, 0.402], [-0.176, 0.388], [-0.225, 0.330], [-0.300, 0.285]], strip: [4, 7],
    cluster: {
      w: 0.31, h: 0.126, needle: '#ffd21e', ink: '#ffb347', tick: '#ff9a2e',
      tach: { x: 0.062, y: -0.004, r: 0.052 }, speed: { x: -0.060, y: -0.004, r: 0.052 }, info: { x: -0.060, y: -0.030, on: 'speed' },
      small: [{ x: -0.134, y: 0.030, r: 0.022, kind: 'temp' }, { x: -0.134, y: -0.028, r: 0.022, kind: 'oil' }, { x: 0.001, y: 0.034, r: 0.021, kind: 'boost' }, { x: 0.134, y: 0.030, r: 0.022, kind: 'fuel' }, { x: 0.134, y: -0.028, r: 0.022, kind: 'volt' }],
    },
  },
  quattro: {
    finish: [
      { dash: '#232427', card: '#3a312b', seat: 'cloth', carpet: '#171514', sew: '#8a7a62' },
      { ...SUEDE, sew: '#8a6a4a' },
      { dash: '#232427', card: '#43332c', seat: '#4e3b33', carpet: '#191514', sew: '#8d7263' },
      BARE,
    ],
    wood: 'burl', seats: 'wide', wheel: 'quattro', knob: 'leather', stack: 'diff', tunnel: 'wood',
    dash: [[0.004, 0.02], [0.018, 0.10], [0.026, 0.24], [0.024, 0.375], [0.004, 0.408], [-0.030, 0.408], [-0.040, 0.372], [-0.085, 0.366], [-0.098, 0.404], [-0.160, 0.408], [-0.185, 0.396], [-0.230, 0.330], [-0.300, 0.290]], strip: [6, 8],
    cluster: {
      w: 0.31, h: 0.122, needle: '#ff3b22', ink: '#eef2ee', tick: '#dfe8df', square: true,
      tach: { x: 0.076, y: -0.002, r: 0.053 }, speed: { x: -0.056, y: -0.002, r: 0.053 }, info: { x: -0.056, y: -0.029, on: 'speed' },
      small: [{ x: -0.132, y: 0.028, r: 0.022, kind: 'temp' }, { x: -0.132, y: -0.028, r: 0.022, kind: 'fuel' }, { x: 0.010, y: 0.028, r: 0.021, kind: 'oil' }, { x: 0.010, y: -0.026, r: 0.021, kind: 'boost' }],
    },
  },
  p911: {
    finish: [
      { dash: '#141517', card: '#1a1b1e', seat: 'cloth', carpet: '#101012', sew: '#7a7d84' },
      { ...SUEDE, sew: '#d8481f' },
      { dash: '#141517', card: '#17181b', seat: '#1a1b1f', carpet: '#101012', sew: '#55585f' },
      BARE,
    ],
    wood: null, seats: 'sport', wheel: 'p911', knob: 'leather', stack: 'radio', tunnel: 'knobs',
    // niska, płaska deska z zaokrągloną krawędzią
    dash: [[0.004, 0.02], [0.012, 0.11], [0.016, 0.24], [0.012, 0.340], [0.000, 0.372], [-0.018, 0.386], [-0.040, 0.388], [-0.062, 0.380], [-0.078, 0.372], [-0.098, 0.372], [-0.150, 0.376], [-0.172, 0.368], [-0.215, 0.330], [-0.290, 0.290]], strip: [7, 9],
    cluster: {
      w: 0.40, h: 0.112, needle: '#ff5a1a', ink: '#f3efe4', tick: '#e8e4da', round: true,
      tach: { x: 0, y: 0, r: 0.054 }, speed: { x: 0.098, y: -0.003, r: 0.043 }, info: { x: 0, y: -0.029, on: 'tach' },
      small: [{ x: -0.098, y: -0.003, r: 0.043, kind: 'oil' }, { x: -0.171, y: -0.012, r: 0.029, kind: 'fuel' }, { x: 0.171, y: -0.012, r: 0.029, kind: 'clock' }],
    },
  },
};

export const cabinOf = (spec) => CABINS[spec.base] || CABINS.w201;
export const trimOf = (spec) => { const t = spec.trim | 0, c = cabinOf(spec), i = c.finish[t] ? t : 0; return { ...FINISH[i], ...c.finish[i], index: i }; };
// sportowe wyposażenie (klatka, pasy, przyciski, licznik pilota): zawsze w Delcie i w gołej blasze, poza tym w autach z rajdowym malowaniem
export const rallied = (spec, liv) => !!cabinOf(spec).rally || (spec.trim | 0) === 3 || !liv?.stock;
