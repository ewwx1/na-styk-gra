// Lakiery, powłoki, kolory felg i ozdobne warianty nadwozia. Wszystko tutaj to wygląd: nie zmienia masy ani jazdy.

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

// ozdoby nadwozia: pole projektu -> [nagłówek w garażu, nazwy wariantów]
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
