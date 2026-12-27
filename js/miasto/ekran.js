// Interfejs swobodnej jazdy: minimapa, licznik driftu, zaproszenie na odcinek, mapa miasta i zapis wyników w tym samym zapisie gry.
import { ZALECANE } from '../wyscig/zalecane.js';
import { DRIFT, MEDALS, medalOf, runMedals } from './jazda.js';
import { normMap } from './mapa.js';
import { Board } from './plansza.js';
import { GREEN, Trail } from './slad.js';
import { prize } from '../garaz/shop.js';
import { carCity } from '../rekordy.js';
import { isClient } from '../wyscig/jobs.js';

const $ = (i) => document.getElementById(i), NAME = ['złoto', 'srebro', 'brąz'], ZONE_PAY = [4000, 2200, 1000], nb = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
export const readCity = (c) => { const o = c && typeof c === 'object' ? c : {}, nums = (q) => Object.fromEntries(Object.entries(q && typeof q === 'object' ? q : {}).filter(([, v]) => Number.isFinite(v) && v > 0)); const cars = Object.fromEntries(Object.entries(o.cars && typeof o.cars === 'object' ? o.cars : {}).map(([id, q]) => [id, { zones: nums(q?.zones), runs: nums(q?.runs) }])); return { cars, zones: nums(o.zones), runs: nums(o.runs), drift: Number.isFinite(o.drift) ? o.drift : 0, calm: !!o.calm }; };

export class City {
  // o: { g, db, S, snd, keep, panel, toast, fmt, cash, garage, toMenu, pause, describe, ui, notes(list) }
  constructor(o) { Object.assign(this, o); this.db.city = readCity(this.db.city); this.dirty = 0; this.t = 0; $('spot').onclick = () => this.act(); $('cmap').onclick = () => this.map(); addEventListener('pagehide', () => this.save()); }
  get on() { return !!this.g.roam; } get R() { return this.g.roam; }
  built() { document.body.classList.toggle('city', this.on); if (!this.on) return; this.img = normMap(this.g.T); this.show(null); this.drawn = ''; this.traffic(); }
  enter() { $('drift').hidden = true; $('spot').hidden = true; this.notes([]); this.beams(); $('time').textContent = 'Garaż'; $('gate').textContent = 'Warszawa'; this.R.place = ''; const id = this.next; this.next = null; if (id) this.travel(id); }
  // świecące miejsca: starty odcinków, strefy driftu i garaż; w trakcie odcinka tylko następny punkt
  beams() {
    this.trace();
    const P = this.g.props, R = this.R; for (const b of P.beams.values()) b.visible = false; if (R.run) return this.aim();
    for (const r of R.runs) P.beam(r.id, r.x, r.y, r.z, 6, 42, '#ffb400'); for (const z of R.zones) P.ring(z.id, z.x, z.z, z.r, '#ff6a1f'); const d = R.door; P.beam('garage', d.x, d.y, d.z, 3.4, 26, '#39d98a').visible = this.gate = R.left;
  }
  // zielony ślad żyje tak długo jak odcinek
  trace() { const run = this.R.run; if (this.trail && this.trail.run === run) return; this.trail?.dispose(); this.trail = null; if (!run) return; this.trail = new Trail(this.g.T, run.path); this.trail.run = run; this.g.props.group.add(this.trail.mesh); this.trail.update(run.at, 0); }
  aim() { const t = this.R.target(); if (t) this.g.props.beam('next', t.x, t.y, t.z, t.w * 0.9, 34, t.end ? '#39d98a' : '#ffb400'); }
  traffic() { this.g.props.traffic.on = !this.db.city.calm; }
  // rekordy auta, którym właśnie jedziesz; obok zostaje rekord całego garażu
  own() { return carCity(this.db, this.S.car); }
  garageNote(kind, id, show) { const v = this.own()[kind][id], a = this.db.city[kind][id]; return a && a !== v && (!v || (kind === 'runs' ? a < v : a > v)) ? `, garaż ${show(a)}` : ''; }
  // auto klienta nie ma własnych rekordów
  keepOwn(kind, id, v) { if (this.g.demo || isClient({ id: this.S.car })) return; (this.db.city.cars[this.S.car] ||= { zones: {}, runs: {} })[kind][id] = v; this.dirty = 1; }
  pay(v) { if (this.S.free || this.g.demo || v <= 0) return 0; this.db.money += v; return v; }
  save() { if (!this.dirty) return; this.dirty = 0; this.keep(); }

  event(type, e) {
    const D = this.db.city, R = this.R, { toast, snd } = this;
    if (type === 'place') toast(e.name, 'street', 1700);
    if (type === 'zone') { const z = R.zones.find((q) => q.id === e.id), b = this.own().zones[z.id], k = b ? medalOf(z.m, b) : -1, next = k === 0 ? null : z.m[k < 0 ? 2 : k - 1]; toast(`Strefa driftu${b ? `, rekord ${nb(b)}` : ''}${this.garageNote('zones', z.id, nb)}${next ? `, ${NAME[k < 0 ? 2 : k - 1]} od ${nb(next)}` : ''}`, '', 2200); }
    if (type === 'drift') {
      let won = Math.round(e.pts / DRIFT.pay), txt = `Drift ${nb(e.pts)} pkt`; if (e.pts > D.drift && !this.g.demo) { if (D.drift) txt = `Najdłuższy drift: ${nb(e.pts)} pkt`; D.drift = e.pts; }
      if (e.zone && !this.g.demo) { const z = R.zones.find((q) => q.id === e.zone.id), old = D.zones[z.id] || 0; if (e.zone.v > (this.own().zones[z.id] || 0)) this.keepOwn('zones', z.id, e.zone.v); if (e.zone.v > old) { const a = medalOf(z.m, old), b = medalOf(z.m, e.zone.v); D.zones[z.id] = e.zone.v; if (b >= 0 && (a < 0 || b < a)) { won += ZONE_PAY[b]; toast(`${z.n}: ${NAME[b]}`, 'good', 2600); snd.tone(880, 0.5, 0.14, 'triangle', 1320); } } }
      won = this.pay(won); toast(won ? `${txt}, +${this.cash(won)}` : txt, 'good', 1600); snd.tone(740, 0.16, 0.1, 'triangle'); this.dirty = 1;
    }
    if (type === 'spoil') toast(`Uderzenie, ${nb(e.pts)} pkt przepada`, 'bad', 1400);
    if (type === 'spot') this.show(e.id);
    if (type === 'cp') { toast(`Punkt ${e.n} z ${e.of}`, '', 900); snd.tone(620, 0.12, 0.12, 'triangle'); this.aim(); }
    if (type === 'offrun') toast('Wróć na trasę odcinka, R cofa', 'bad', 2400);
    if (type === 'quitrun') { toast('Odcinek przerwany', 'bad'); this.end(); }
    if (type === 'runend') this.finish(e);
    if (type === 'garage') this.home();
  }
  end() { this.notes([]); this.beams(); }
  finish(e) {
    const r = this.R.runs.find((q) => q.id === e.id), D = this.db.city, old = this.own().runs[r.id], M = runMedals(r), k = medalOf(M, e.t, true), rec = !old || e.t < old, t = +e.t.toFixed(3); if (rec) this.keepOwn('runs', r.id, t); if (!this.g.demo && !(D.runs[r.id] <= t)) D.runs[r.id] = t; const won = this.pay(Math.round(prize(k, 0, (r.T / 93) * 0.7) / 100) * 100); this.save(); this.keep(); this.snd.horn?.(); this.end(); this.last = r.id;
    this.toast(`${r.n} ${this.fmt(e.t)}${k >= 0 ? ', ' + NAME[k] : ''}${won ? `, +${this.cash(won)}` : ''}`, 'good', 4200); if (rec && old) this.toast(`Nowy rekord, było ${this.fmt(old)}`, 'good', 4200); else if (k !== 0) this.toast(`Do ${['złota', 'srebra', 'brązu'][k < 0 ? 2 : k - 1]} zabrakło ${(e.t - M[k < 0 ? 2 : k - 1]).toFixed(2).replace('.', ',')} s`, '', 4200);
  }
  home() { this.save(); this.toMenu(); this.garage(); }
  // co można zrobić w miejscu, w którym stoi auto
  show(id) {
    this.spot = id; const b = $('spot'); b.hidden = !id; if (!id) return; const r = this.R.runs.find((q) => q.id === id), t = document.createElement('b'), s = document.createElement('small'), k = document.createElement('kbd'); k.textContent = 'E';
    if (r) { const best = this.own().runs[id]; t.textContent = `${r.n}: start`; s.textContent = `${r.note}. ${(r.len / 1000).toFixed(1).replace('.', ',')} km, ${best ? 'rekord ' + this.fmt(best) : 'złoto ' + this.fmt(runMedals(r)[0], 0)}${this.garageNote('runs', id, (v) => this.fmt(v))}`; } else { t.textContent = 'Wjedź do garażu'; s.textContent = 'Naprawy, części i zmiana auta'; } b.replaceChildren(k, t, s);
  }
  act() { if (!this.spot || this.ui() !== 'race' || this.g.mode !== 'race') return; if (this.spot === 'garage') this.home(); else this.begin(this.spot); }
  begin(id) {
    const g = this.g, r = this.R.begin(id, g.car); this.show(null); g.save(); g.camReset = true; g.shake = 0; this.beams(); this.last = id;
    // te same podpowiedzi co na odcinkach, tylko liczone z trasy przez skrzyżowania
    const T = g.T, P = r.path, n = P.length, X = P.map((q) => T.x[q]), Z = P.map((q) => T.z[q]), H = P.map((q, i) => { const a = P[Math.max(0, i - 2)], b = P[Math.min(n - 1, i + 2)]; return Math.atan2(T.x[b] - T.x[a], T.z[b] - T.z[a]); }), way = { n, x: X, z: Z, h: H };
    this.notes([...r.turns.map((t) => { const R0 = (t.e - t.s) / (t.ang / 57.3), note = { type: 'turn', dir: t.right ? 1 : -1, sev: R0 < 13 ? 1 : R0 < 22 ? 2 : R0 < 38 ? 3 : R0 < 62 ? 4 : R0 < 100 ? 5 : 6, s: t.s, e: t.e, long: t.e - t.s > 85 }; return { ...note, ...this.describe(way, note) }; }), ...r.warn.map((n) => ({ ...n, ...this.describe(way, n) }))].sort((a, b) => a.s - b.s)); g.countdown();
  }
  again() { const id = this.R.run?.r.id; if (id && this.g.mode === 'race') this.begin(id); }
  drop() { this.R.quit(); this.end(); this.toast('Odcinek przerwany'); }
  // kliknięte miejsce: z menu gra najpierw rusza, a z mapy przenosi od razu; trwający odcinek się przerywa
  jump(id) { if (this.ui() === 'race') return this.travel(id); if (this.ui() !== 'menu' || !this.on || this.g.loading) return; this.next = id; this.ride(); this.next = null; }
  // przeniesienie auta w miejsce z mapy: od razu na start odcinka albo na skraj strefy
  travel(id) {
    const g = this.g, R = this.R, T = g.T; $('panel').hidden = true; g.mode = 'race'; g.acc = 0; g.tutor.event('travel'); if (R.runs.some((r) => r.id === id)) return this.begin(id); const z = R.zones.find((q) => q.id === id); if (!z) return; R.quit(); let bi = 0, bd = 1e9; for (let i = 0; i < T.n; i += 3) { const d = Math.abs(Math.hypot(T.x[i] - z.x, T.z[i] - z.z) - z.r - 14); if (d < bd && T.w[i] > 3.6 && !T.hov[i] && T.surf[i] !== 0) { bd = d; bi = i; } }
    R.reset(); this.show(null); const C = g.car, inn = (z.x - T.x[bi]) * Math.sin(T.h[bi]) + (z.z - T.z[bi]) * Math.cos(T.h[bi]) < 0; C.idx = bi; C.p = [T.x[bi], T.y[bi] + 1, T.z[bi]]; C.R[2] = Math.sin(T.h[bi]) * (inn ? -1 : 1); C.R[8] = Math.cos(T.h[bi]) * (inn ? -1 : 1); R.home(C); g.save(); g.camReset = true; this.end();
  }

  hud(dt) {
    const g = this.g, R = this.R, C = g.car; this.t += dt; if (this.trail) R.run ? this.trail.update(R.run.at, dt) : this.trace(); const put = (el, v) => { if (el.textContent !== v) el.textContent = v; };
    if (R.run) { const M = runMedals(R.run.r), t = R.run.t + R.run.pen, k = M.findIndex((m) => t <= m); put($('time'), this.fmt(t)); put($('gate'), `${R.run.r.n}, punkt ${R.run.gate + 1} z ${R.run.r.gates.length + 1}${k >= 0 ? `, ${NAME[k]} ${this.fmt(M[k], 0)}` : ''}`); } else { put($('time'), R.place || 'Garaż'); put($('gate'), this.S.free ? 'Warszawa' : `Warszawa, ${this.cash(this.db.money)}`); }
    if (!R.run && R.left !== this.gate) this.beams(); $('clock').classList.toggle('pl', !R.run); const d = $('drift'), on = R.pts > 40; if (d.hidden === on) d.hidden = !on; if (on) { put(d.children[0], nb(R.pts)); put(d.children[1], `×${R.mult.toFixed(1).replace('.', ',')}`); d.children[2].style.transform = `scaleX(${(1 - R.idle / DRIFT.grace).toFixed(2)})`; }
    if (this.dirty && this.t > 12) { this.t = 0; this.save(); } this.mini(C);
  }
  // okrągły wycinek gotowego obrazka miasta, obrócony tak, że przód auta jest u góry
  mini(C) {
    const cv = $('cmap'), x = this.ctx ||= cv.getContext('2d'), S = cv.width, m = this.img, h = Math.atan2(C.R[2], C.R[8]), k = (C.speed > 22 ? 0.42 : 0.56), z = this.zoom = this.zoom ? this.zoom + (k - this.zoom) * 0.03 : k, [px, py] = m.at(C.p[0], C.p[2]);
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#1b1e22'; x.fillRect(0, 0, S, S); x.translate(S / 2, S * 0.62); x.rotate(h); x.scale(z / m.k, z / m.k); x.translate(-px, -py); x.drawImage(m.cv, 0, 0); this.pins(x, m.k / z, h); this.arrow(x, px, py, h, m.k / z, '#ffd21a'); for (const r of this.g.rivals.all) if (r.st) { const [a, b] = m.at(r.C.p[0], r.C.p[2]); this.arrow(x, a, b, Math.atan2(r.C.R[2], r.C.R[8]), m.k / z, '#4aa8f0'); }
  }
  arrow(x, a, b, h, s, c) { x.save(); x.translate(a, b); x.rotate(-h); x.scale(s, s); x.beginPath(); x.moveTo(0, -11); x.lineTo(8, 9); x.lineTo(0, 4); x.lineTo(-8, 9); x.closePath(); x.lineWidth = 3; x.strokeStyle = '#14130f'; x.stroke(); x.fillStyle = c; x.fill(); x.restore(); }
  pins(x, s, h) {
    const m = this.img, R = this.R, T = this.g.T, run = R.run; if (run) { x.beginPath(); for (let i = run.at; i < run.path.length; i += 6) { const [a, b] = m.at(T.x[run.path[i]], T.z[run.path[i]]); i === run.at ? x.moveTo(a, b) : x.lineTo(a, b); } x.lineWidth = 6 * s; x.strokeStyle = GREEN; x.lineJoin = 'bevel'; x.stroke(); const t = R.target(), [a, b] = m.at(t.x, t.z); this.dot(x, a, b, s, h, t.end ? '#39d98a' : '#ffd21a', ''); return; }
    for (const z of R.zones) { const [a, b] = m.at(z.x, z.z); x.beginPath(); x.arc(a, b, z.r * m.k, 0, 7); x.fillStyle = 'rgb(255 90 30/.35)'; x.fill(); this.dot(x, a, b, s, h, '#ff6a3c', 'D'); } for (const r of R.runs) { const [a, b] = m.at(r.x, r.z); this.dot(x, a, b, s, h, '#ffd21a', String(R.runs.indexOf(r) + 1)); } const [a, b] = m.at(R.door.x, R.door.z); this.dot(x, a, b, s, h, '#39d98a', 'G');
  }
  dot(x, a, b, s, h, c, t) { x.save(); x.translate(a, b); x.rotate(-h); x.scale(s, s); x.fillStyle = '#14130f'; x.fillRect(-10, -10, 20, 20); x.fillStyle = c; x.fillRect(-8, -8, 16, 16); if (t) { x.fillStyle = '#14130f'; x.font = '700 13px Inter,system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 1); } x.restore(); }

  medal(k) { return `<em class="md m${k}">${NAME[k] || ''}</em>`; }
  // lista miejsc z wynikami, wspólna dla menu i mapy; kliknięcie wiersza przenosi auto
  list() {
    const D = this.own(), RZ = this.R; if (!RZ) return ''; const row = (id, key, n, s, v, k) => `<button class="rowsel" data-city="${id}"><i class="cpin ${key === 'D' ? 'z' : ''}">${key}</i><span><b>${n}</b><small>${s}</small></span><span>${v}${this.medal(k)}</span></button>`;
    const part = (far) => RZ.runs.map((r, i) => (!!r.way !== far ? '' : row(r.id, i + 1, r.n, `${r.note}, ${(r.len / 1000).toFixed(1).replace('.', ',')}\u00a0km, zalecane ${ZALECANE[r.id]}\u00a0KM/t${this.garageNote('runs', r.id, (v) => this.fmt(v))}`, D.runs[r.id] ? this.fmt(D.runs[r.id]) : '', D.runs[r.id] ? medalOf(runMedals(r), D.runs[r.id], true) : -1))).join(''); return `<h2>Odcinki w mieście</h2><div class="lst">${part(false)}</div><h2>Trasy za miastem</h2><div class="lst">${part(true)}</div><h2>Strefy driftu</h2><div class="lst">${RZ.zones.map((z) => row(z.id, 'D', z.n, `Złoto od ${nb(z.m[0])} pkt w jednym drifcie${this.garageNote('zones', z.id, nb)}`, D.zones[z.id] ? nb(D.zones[z.id]) + ' pkt' : '', D.zones[z.id] ? medalOf(z.m, D.zones[z.id]) : -1)).join('')}</div>`;
  }
  map() {
    if (this.ui() !== 'race' || !this.on) return; const g = this.g; if (g.mode === 'race' || g.mode === 'count') { g.was = g.mode; g.mode = 'pause'; } if (g.mode !== 'pause') return;
    this.panel(`<h2>Warszawa</h2><div id="cbox"><canvas id="cbig" tabindex="0" aria-label="Mapa miasta z nazwami ulic"></canvas><div id="czoom"><button data-city="zin" aria-label="Przybliż">+</button><button data-city="zout" aria-label="Oddal">−</button><button data-city="zme">Ja</button><button data-city="zall">Całe miasto</button></div></div><p id="cnote" role="status"></p>
      <ul id="ckey"><li><i class="cpin">1</i>Odcinek na czas</li><li><i class="cpin z">D</i>Strefa driftu</li><li><i class="cpin g">G</i>Garaż</li><li><i class="cs"></i>Ważne miejsce</li><li><i class="cd"></i>Szuter</li></ul>
      <div class="btns"><button data-a="resume">Wróć do jazdy</button><button data-city="traffic">Ruch uliczny: ${this.db.city.calm ? 'wyłączony' : 'włączony'}</button><button data-city="garage">Garaż</button></div>${this.list()}<p><small>Mapa: © współtwórcy OpenStreetMap, ODbL.</small></p>`); $('card').classList.add('wide', 'board'); this.board = new Board(this, $('cbig'), (m) => m && this.pick(m.id), (m) => this.note(m)); if (this.g.tutor.part) this.board.whole(); this.note(null); $('card').querySelector('[data-a=resume]').focus({ preventScroll: true });
  }
  // wskazane miejsce: opis i wynik
  note(m) {
    const el = $('cnote'); if (!m) { el.textContent = 'Przeciągnij mapę, kółkiem przybliżaj. Kliknij oznaczone miejsce, a auto od razu tam stanie.'; return; } const D = this.own(), r = this.R.runs.find((q) => q.id === m.id), z = this.R.zones.find((q) => q.id === m.id); el.textContent = r ? `${r.n}. ${r.note}. ${D.runs[r.id] ? 'Rekord ' + this.fmt(D.runs[r.id]) : 'Złoto ' + this.fmt(runMedals(r)[0], 0)}` : z ? `${z.n}, strefa driftu. ${D.zones[z.id] ? 'Rekord ' + nb(D.zones[z.id]) : 'Złoto od ' + nb(z.m[0])} pkt` : 'Garaż: naprawy, części i zmiana auta';
  }
  click(e) { const id = e.target.closest?.('[data-city]')?.dataset.city; if (id) this.pick(id); }
  pick(id) {
    if (id === 'garage') { $('panel').hidden = true; this.home(); } else if (id === 'map') this.map(); else if (id === 'zin') this.board.zoom(1.5); else if (id === 'zout') this.board.zoom(1 / 1.5); else if (id === 'zme') { this.board.z = Math.max(this.board.z, 0.9); this.board.focus(); } else if (id === 'zall') this.board.whole(); else if (id === 'traffic') { this.db.city.calm = !this.db.city.calm; this.traffic(); this.keep(); this.map(); } else if (id === 'drop') { $('panel').hidden = true; this.g.mode = 'race'; this.drop(); } else this.jump(id); }
}
export { MEDALS };
