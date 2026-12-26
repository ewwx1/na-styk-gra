// Ustawienia do driftu: suwaki z opisami, gotowe zestawy i próba driftu policzona tą samą fizyką co jazda. Działanie siedzi w auto/physics.js (TUNE.set…).
import { DRIFT0, buildSpec, flat } from '../auto/parts.js';
import { makeCar, placeCar, stepCar, STEP } from '../auto/physics.js';
import { ramp } from '../auto/assist.js';

export const DRIFTS = Object.keys(DRIFT0);
const num = (v, d = 1) => v.toFixed(d).replace('.', ',');
// [pole, nazwa, opis pod suwakiem, lewy koniec, prawy koniec]
export const DRIFT_ROWS = [
  ['da', 'Dodatkowy skręt kół', 'Jak głęboko auto może iść bokiem. Duży kąt wygląda najlepiej, ale zabiera prędkość.', 'płytki bok', 'głęboki bok'],
  ['dh', 'Siła hamulca ręcznego', 'Jak mocno stuknięcie ręcznego rzuca tyłem. Mocny zrywa od razu, a słaby trzeba przytrzymać.', 'łagodnie', 'mocny rzut'],
  ['dp', 'Ciśnienie w tylnych oponach', 'Twarde opony słabiej trzymają: łuk jest szeroki i szybki. Miękkie trzymają mocniej: łuk jest ciasny i wolniejszy.', 'ciasno i wolniej', 'szeroko i szybko'],
  ['dc', 'Wyprzedzenie osi kół', 'Jak szybko auto prostuje się po puszczeniu skrętu. Przy małym jedzie jeszcze chwilę bokiem i łatwiej połączyć zakręty.', 'długo bokiem', 'szybko prosto'],
  ['dd', 'Blokada tylnego dyferencjału', 'Pozwala zacząć drift samym gazem, bez ręcznego. Mocna zrywa tył w każdym zakręcie na pełnym gazie i pełnym skręcie.', 'tylko ręczny', 'sam gaz'],
];
export const DRIFT_SETS = [
  ['Fabrycznie', { ...DRIFT0 }],
  ['Łatwy drift', { da: 8, dh: 120, dp: 2.2, dc: 5, dd: 80 }],
  ['Duży kąt', { da: 20, dh: 140, dp: 2.3, dc: 4.5, dd: 40 }],
  ['Szybki bok', { da: 4, dh: 110, dp: 2.7, dc: 7.5, dd: 40 }],
];
export const driftText = {
  da: (p) => (p.da ? `+${p.da}°` : 'fabryczny'), dh: (p) => `${p.dh}%`, dp: (p) => `${num(p.dp)}\u00a0bar`, dc: (p) => `${num(p.dc)}°`,
  dd: (p) => (p.dd === 0 ? 'otwarty' : p.dd === 100 ? 'spięty' : p.dd + '%'),
};
const same = (p, set) => DRIFTS.every((k) => p[k] === set[k]);

// próba na płaskim, suchym szutrze: 60 km/h, pełny gaz i pełny skręt; hand: stuknięcie ręcznego, off: kiedy gracz puszcza skręt
const DEG = 180 / Math.PI;
function go(spec, sec, hand, off = 1e9) {
  const C = makeCar(spec, flat), r = { top: 0, deg: 0, turn: 0, n: 0, start: null, calm: 0, v: 0 }; let st = 0; placeCar(C, 0, 0, 60 / 3.6); C.gear = 2;
  for (let t = 0; t < sec; t += STEP) {
    st = ramp(st, t < off ? 1 : 0, STEP, C.speed); stepCar(C, { gas: 1, brake: 0, steer: st, key: st, me: 1, hand: hand && t > 0.25 && t < 0.6 ? 1 : 0 }, STEP, null);
    const a = Math.abs(C.beta) * DEG; r.top = Math.max(r.top, a); if (r.start === null && a > 15) r.start = t; if (t > 1.5) { r.deg += a; r.turn += C.speed / Math.max(0.05, Math.abs(C.w[1])); r.n++; } if (t > off && a > 6) r.calm = t - off;
  }
  r.deg /= r.n || 1; r.turn /= r.n || 1; r.v = C.speed * 3.6; return r;
}
export function driftTest(p) {
  const s = buildSpec(p), a = go(s, 3, true), b = go(s, 4, true, 1.6), c = go(s, 2.6, false);
  return { top: a.top, deg: a.deg, turn: a.turn, v: a.v, calm: b.calm, gas: c.start };
}
const SHOW = [['top', 'Rzut tyłu na wejściu', (v) => `${Math.round(v)}°`], ['deg', 'Kąt w drifcie', (v) => `${Math.round(v)}°`], ['turn', 'Promień łuku', (v) => `${Math.round(v)}\u00a0m`], ['v', 'Prędkość po 3 s', (v) => `${Math.round(v)}\u00a0km/h`], ['calm', 'Prostuje się po', (v) => `${num(v)}\u00a0s`], ['gas', 'Zerwanie samym gazem', (v) => (v === null ? 'nie' : `po ${num(v)}\u00a0s`)]];
// wynik auta z ustawieniami fabrycznymi liczy się raz na zestaw części
let stock = { key: '', v: null };
function rows(p) {
  const q = { ...p, ...DRIFT0 }, key = JSON.stringify(q), now = driftTest(p); if (stock.key !== key) stock = { key, v: same(p, DRIFT0) ? now : driftTest(q) };
  return SHOW.map(([k, n, f]) => { const a = f(now[k]), b = f(stock.v[k]); return `<dt>${n}</dt><dd>${a}${a === b ? '' : `<small>fabrycznie ${b}</small>`}</dd>`; }).join('');
}

export function driftTune(p, row) {
  return `<h3 id="dset">Drift</h3><p>W zakręcie trzymaj gaz i skręt, a potem stuknij ręczny (spacja, na padzie A). ${p.drive === 'awd' ? 'Przy napędzie 4x4 możesz go stuknąć także tuż przed skrętem. ' : ''}Puść skręt, żeby wyprostować auto. Regulacja jest darmowa.</p><div class="seg n2" id="drifts">${DRIFT_SETS.map((s, i) => `<button data-drift="${i}" aria-pressed="${same(p, s[1])}">${s[0]}</button>`).join('')}</div>${DRIFT_ROWS.map(([k, n, t, lo, hi]) => `${row(k, n, '', () => driftText[k](p), lo, hi)}<p>${t}</p>`).join('')}<h3>Próba driftu</h3><dl id="dtest">${rows(p)}</dl><p>Policzone tą samą fizyką co jazda: suchy szuter, 60\u00a0km/h na wejściu, pełny gaz.</p>`;
}
export function driftPaint($, p) {
  $('dtest').innerHTML = rows(p); for (const b of $('drifts').children) b.setAttribute('aria-pressed', String(same(p, DRIFT_SETS[b.dataset.drift][1])));
}
