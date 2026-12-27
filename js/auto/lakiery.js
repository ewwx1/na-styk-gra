// Lakiery, powłoki i kolory felg to sam wygląd. Warianty nadwozia i lampy zmieniają też jazdę (BODY_FX na dole).

// Powłoka: chropowatość i metaliczność lakieru, siła i gładkość bezbarwnego (coat), ziarno metaliku i kolor przelewu perły.
export const FINISHES = [
  { name: 'Połysk', rough: 0.44, metal: 0, coat: 1, coatRough: 0.045, flake: 0, pearl: 0 },
  { name: 'Metalik', rough: 0.33, metal: 0.49, coat: 1, coatRough: 0.045, flake: 0.45, pearl: 0 },
  { name: 'Perła', rough: 0.30, metal: 0.24, coat: 1, coatRough: 0.03, flake: 0.20, pearl: 0.7 },
  { name: 'Mat', rough: 0.64, metal: 0.14, coat: 0.16, coatRough: 0.55, flake: 0, pearl: 0 },
];

// [nazwa, kolor, powłoka]. Pierwsze dziewięć to próbnik z lat 80., reszta to lakiery współczesne.
export const PAINTS = [
  ['Biel alpejska', '#eef0ed', 0], ['Czerwień rajdowa', '#c4121c', 0], ['Zieleń butelkowa', '#0d3f2c', 0], ['Granat', '#10214a', 0],
  ['Srebro metalik', '#bcc1c7', 1], ['Grafit metalik', '#484c53', 1], ['Miedź', '#a85a2c', 1], ['Żółć sygnałowa', '#f2b705', 0],
  ['Czerń satynowa', '#17181a', 3], ['Szary cementowy', '#7f8489', 0], ['Błękit elektryczny', '#1464c4', 1], ['Turkus perłowy', '#0d9095', 2],
  ['Perłowa biel', '#efebe0', 2], ['Fiolet nocny', '#361a5a', 2], ['Pomarańcz', '#e25a12', 0], ['Zieleń kwasowa', '#79b51a', 0],
];

export const RIM_PAINTS = [['Białe', '#f4f3ee'], ['Złote', '#b08a45'], ['Srebrne', '#c9ccd0'], ['Czarne', '#17181b'], ['Grafitowe', '#4a4d53']];
export const rimMetal = (c) => ({ '#b08a45': 0.55, '#c9ccd0': 0.4, '#4a4d53': 0.55, '#17181b': 0.25 })[c] ?? 0;

// pasy i numer: pierwsza pozycja zostawia to, co ma wybrane malowanie
export const DECALS = ['Z malowania', 'Czyste', 'Pasy', 'Pasy i numer'];

// części nadwozia: pole projektu -> [nagłówek w garażu, nazwy wariantów]
export const BODY = {
  bump: ['Zderzaki', ['Seryjne', 'Sportowe', 'Evo']],
  fend: ['Błotniki', ['Seryjne', 'Poszerzone', 'Evo']],
  lip: ['Dokładka z przodu', ['Brak', 'Czarna', 'W kolorze pasów']],
  hoodv: ['Maska', ['Seryjna', 'Wloty', 'Czerpak', 'Evo']],
  wing: ['Spojler', ['Brak', 'Lotka', 'Skrzydło', 'Evo']],
  mirr: ['Lusterka', ['Seryjne', 'Opływowe', 'Rajdowe']],
};
export const LAMP_SPOTS = ['Na masce', 'Na zderzaku', 'Tu i tu'];
// Kwatro ze zdjęć ma cztery lampy na zderzaku i dwie na masce, reszta wozi je na masce
export const lampSpot = (base) => (base === 'quattro' ? 2 : 0);

// Wpływ na jazdę. a: docisk [N na (m/s)^2], cd: opór, m: masa [kg], tw: rozstaw kół [m], gr: mnożnik przyczepności, tq: mnożnik momentu. Skala jak w KITS w parts.js.
// Liczy się różnica względem auta z fabryki, więc seryjne auto jeździ jak przed zmianą, a zdjęcie fabrycznego spojlera odbiera docisk.
export const BODY_FX = {
  bump: [{}, { a: 0.02, cd: 0.001, m: -5 }, { a: 0.05, cd: 0.004, m: 3 }],
  fend: [{}, { cd: 0.007, m: 6, tw: 0.03, gr: 1.003 }, { cd: 0.012, m: 9, tw: 0.055, gr: 1.005 }],
  lip: [{}, { a: 0.04, cd: 0.002, m: 2 }, { a: 0.04, cd: 0.002, m: 2 }],
  hoodv: [{}, { a: 0.01, cd: 0.002, m: -2 }, { cd: 0.006, m: 2, tq: 1.01 }, { a: 0.02, cd: 0.003, m: -5 }],
  wing: [{}, { a: 0.05, cd: 0.003, m: 3 }, { a: 0.12, cd: 0.009, m: 7 }, { a: 0.18, cd: 0.014, m: 9 }],
  mirr: [{}, { cd: -0.004 }, { cd: 0.002, m: -3 }],
};
// jedna lampa rajdowa: 1,5 kg i opór zależny od miejsca (na masce stoi w strumieniu powietrza)
export const LAMP_FX = { m: 1.5, cd: [0.002, 0.001, 0.0015] };
export const factoryBody = (base) => ({ bump: 0, fend: 0, lip: 0, hoodv: 0, mirr: 0, wing: base.look.wing, pods: base.look.pods, lpos: lampSpot(base.id) });
// suma różnic między częściami projektu a fabrycznymi; keys pozwala policzyć jedną pozycję
export function bodyFx(p, base, keys = [...Object.keys(BODY_FX), 'pods']) {
  const f = factoryBody(base), o = { a: 0, cd: 0, m: 0, tw: 0, gr: 1, tq: 1 };
  for (const k of keys) {
    if (k === 'pods') { o.m += (p.pods - f.pods) * LAMP_FX.m; o.cd += p.pods * LAMP_FX.cd[p.lpos] - f.pods * LAMP_FX.cd[f.lpos]; continue; }
    const a = BODY_FX[k][p[k]], b = BODY_FX[k][f[k]];
    for (const q of ['a', 'cd', 'm', 'tw']) o[q] += (a[q] || 0) - (b[q] || 0);
    for (const q of ['gr', 'tq']) o[q] *= (a[q] || 1) / (b[q] || 1);
  }
  return o;
}
