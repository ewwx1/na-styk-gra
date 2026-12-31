export const SCENES = [
  { id: 'prologue', name: 'Prolog', note: 'Dwadzieścia minut', map: 'bory2', load: () => import('./prolog.js').then((m) => m.Prolog) },
];
