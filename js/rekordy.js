// Rekordy osobno dla każdego auta z garażu. Czasy odcinków są w db.best[mapa][auto], wyniki z miasta w db.city.cars[auto].
// db.city.runs i db.city.zones to rekordy całego garażu: od nich zależą nagrody i są w nich wyniki sprzed podziału na auta.
import { MAPS, ORDER } from './trasa/maps.js';
import { medals } from './wyscig/cup.js';
import { medalOf, runMedals } from './miasto/jazda.js';
import { RUNS, ZONES } from './miasto/plan.js';

// najlepszy czas na odcinku w całym garażu: [id auta, rekord]
export const fastest = (db, map) => Object.entries(db.best[map] || {}).sort((a, b) => a[1].t - b[1].t)[0];
export const carCity = (db, car) => db.city?.cars?.[car] || { runs: {}, zones: {} };

const NAME = ['złoto', 'srebro', 'brąz'], nb = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
const medal = (k) => (k >= 0 ? `<em class="md m${k}">${NAME[k]}</em>` : '');

// Zawartość okna „Rekordy”. cars: auta gracza, car: pokazywane, fmt i esc z interfejsu.
export function recordsView(db, cars, car, fmt, esc) {
  const own = carCity(db, car), nameOf = (id) => esc(cars.find((p) => p.id === id)?.name || 'usunięte auto');
  const row = (n, sub, v, k) => `<div><span><b>${n}</b><small>${sub}</small></span><span>${v}${medal(k)}</span></div>`;
  const stages = ORDER.map((m) => { const mine = db.best[m]?.[car], top = fastest(db, m); return row(MAPS[m].name, top && top[0] !== car && (!mine || top[1].t < mine.t) ? `Najszybciej: ${fmt(top[1].t)}, ${nameOf(top[0])}` : '', mine ? fmt(mine.t) : 'brak', mine ? medalOf(medals(m), mine.t, true) : -1); });
  const city = (list, mine, all, show, m, low) => list.map((r) => { const v = mine[r.id], a = all?.[r.id]; return row(r.n, a && a !== v && (!v || (low ? a < v : a > v)) ? `Rekord garażu: ${show(a)}` : '', v ? show(v) : 'brak', v ? medalOf(m(r), v, low) : -1); }).join('');
  return `<h2>Rekordy</h2><div class="fld" style="grid-template-columns:1fr;margin-top:0"><select id="reccar" aria-label="Auto">${cars.map((p) => `<option value="${esc(p.id)}"${p.id === car ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
    <h2>Odcinki</h2><div class="srv">${stages.join('')}</div><h2>Miasto</h2><div class="srv">${city(RUNS, own.runs, db.city?.runs, fmt, runMedals, true)}</div><h2>Strefy driftu</h2><div class="srv">${city(ZONES, own.zones, db.city?.zones, (v) => nb(v) + ' pkt', (z) => z.m, false)}</div>
    <div class="btns"><button data-a="close">Zamknij</button></div>`;
}
