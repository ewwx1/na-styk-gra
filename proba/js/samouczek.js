// Samouczek w trzech częściach: jazda, garaż, miasto. Każdy krok zalicza to, co gracz naprawdę zrobił, a nie samo przeczytanie.
// Sam proponuje się tylko przy pierwszym uruchomieniu (db.tut.todo). Kto ma już zapis gry, włącza go z okna „Sterowanie”.
const $ = (i) => document.getElementById(i);
const PARTS = { drive: ['Jazda', 'Gaz, hamulec, bramki, drift i dopalanie'], garage: ['Garaż', 'Klucze, śruby i sklep z częściami'], city: ['Miasto', 'Mapa, strefy driftu i odcinki'] };
// jak nazywa się sterowanie: klawiatura, ekran dotykowy, pad
const KEYS = { gas: ['W', 'Gaz', 'RT'], brake: ['S', 'Hamulec', 'LT'], hand: ['spacja', 'Ręczny', 'A'], over: ['E', 'Moc', 'B'], reset: ['R', '', 'X'] };
const PATIENCE = 45; // po tylu sekundach jazdy krok sam ustępuje następnemu

const DRIVE = [
  { text: (k) => `Trzymaj ${k('gas')} i rozpędź auto do 40 km/h.`, ok: (q) => q.C.fwd > 11.1 },
  { text: (k, way) => (way === 1 ? 'Skręcaj strzałkami na ekranie, raz w lewo, raz w prawo. Puścisz, a auto samo się wyprostuje.' : way === 2 ? 'Skręcaj lewą gałką, raz w lewo, raz w prawo. Puścisz, a auto samo się wyprostuje.' : 'Skręcaj <kbd>A</kbd> i <kbd>D</kbd>, raz w lewo, raz w prawo. Puścisz klawisz, a auto samo się wyprostuje.'), ok: (q, dt) => { if (q.i.steer < -0.25) q.a += dt; if (q.i.steer > 0.25) q.b += dt; return q.a > 0.2 && q.b > 0.2; } },
  { text: (k) => `Przytrzymaj ${k('brake')} i zwolnij poniżej 30 km/h. Karty u góry zapowiadają zakręty: im mniejsza liczba, tym ciaśniej.`, ok: (q, dt) => { if (q.i.brake > 0.4) q.a += dt; return q.a > 0.4 && q.C.fwd < 8.4; } },
  { text: () => 'Przejedź między słupkami bramki. Im bliżej słupka, tym lepiej: poniżej 65 cm gra odejmuje czas, a dotknięcie dodaje 2 s.', on: 'gate' },
  { text: (k) => `Pasek dopalania jest pełny. Przytrzymaj ${k('over')} na prostej. Ładują go drifty, skoki i przejazdy blisko słupków.`, start: (q) => { q.r.adr = 1; }, ok: (q, dt) => { if (q.r.over) q.a += dt; return q.a > 0.5; } },
  { text: (k) => `Drift: w zakręcie stuknij ${k('hand')}, potem trzymaj gaz i skręt. Tył auta wyjdzie bokiem.`, ok: (q, dt) => { if (Math.abs(q.C.beta) > 0.22 && q.C.speed > 6 && !q.C.air) q.a += dt; return q.a > 0.45; } },
  { text: (k) => `Gdy utkniesz albo wypadniesz, ${k('reset')} stawia auto na drodze. Wciśnij teraz.`, on: 'reset', skip: (way) => way === 1 },
];
const GARAGE = [
  { mark: 'bench', text: () => 'Tu sam rozkręcasz auto. Otwórz <b>Warsztat</b>.', ok: (q) => q.shop.tab === 'bench' },
  { mark: 'bolts', text: () => 'Numer na śrubie to rozmiar klucza. Weź taki klucz z półki i przytrzymaj śrubę, aż wyjdzie.', start: (q) => { q.n = q.loose(); }, ok: (q) => q.loose() > q.n },
  { mark: 'bolts', text: () => 'Tak zdejmiesz każdą część. Teraz przytrzymaj tę samą śrubę jeszcze raz i dokręć: auto z luźną śrubą nie wyjedzie.', start: (q) => { q.n = q.loose(); }, ok: (q) => q.loose() < q.n || !q.loose() },
  { mark: 'shop', text: (k, way, q) => (q.shop.tab === 'home' ? 'Otwórz <b>Sklep z częściami</b>.' : 'Wróć przyciskiem <b>Garaż</b> i otwórz <b>Sklep z częściami</b>.'), ok: (q) => $('garage').classList.contains('shopping') },
];
const CITY = [
  { text: (k, way) => `${way ? 'Dotknij małej mapy w rogu' : '<kbd>M</kbd> otwiera mapę miasta'}. Kliknij na niej strefę driftu, literę <b>D</b>, a auto od razu tam stanie.`, on: 'travel' },
  { text: (k) => `Zrób drift za 150 punktów: rozpędź się, skręć, stuknij ${k('hand')} i trzymaj gaz. Uderzenie kasuje punkty.`, ok: (q) => q.g.roam?.pts > 150 },
  { text: (k, way) => `Żółty słup światła to start odcinka na czas, zielony to garaż. Podjedź i ${way ? 'dotknij napisu na dole' : 'wciśnij <kbd>E</kbd>'}. Na odcinku prowadzi Cię zielona trasa.`, wait: 9 },
];
const STEPS = { drive: DRIVE, garage: GARAGE, city: CITY };

export class Tutor {
  // o: { g, db, S, inp, snd, touch, ui, shop, keep, panel, menu, toMenu, garage, ride, start }
  constructor(o) {
    Object.assign(this, o); const t = this.db.tut; this.db.tut = { done: Array.isArray(t?.done) ? t.done.filter((k) => Object.hasOwn(PARTS, k)) : [], ...(t?.todo || o.fresh ? { todo: 1 } : {}) }; this.part = null; this.race = null; this.i = { steer: 0, brake: 0 };
    document.addEventListener('click', (e) => { const a = e.target.closest?.('[data-tu]')?.dataset.tu; if (a) this.pick(a); });
  }
  get way() { return this.touch ? 1 : this.inp.gp ? 2 : 0; }
  key = (k) => { const w = this.way, n = KEYS[k][w]; return w === 1 ? `<b>${n}</b>` : `<kbd>${n}</kbd>`; };

  // ---------- okna ----------
  welcome() { if (!this.db.tut.todo) return; this.panel('<h2>Pierwszy raz w grze?</h2><p>Samouczek uczy przez jazdę, a potem pokazuje garaż i miasto. Każda z trzech części trwa około minuty i każdą możesz przerwać.</p><p>Wrócisz do niego przyciskiem „Sterowanie” w menu.</p><div class="btns"><button data-tu="drive">Zacznij</button><button data-tu="skip">Pomiń</button></div>'); }
  list() { this.panel(`<h2>Samouczek</h2><div class="lst" style="margin:16px 0">${Object.entries(PARTS).map(([k, [n, t]]) => `<button class="rowsel" data-tu="${k}"><span><b>${n}</b><small>${t}</small></span><span>${this.db.tut.done.includes(k) ? 'Ukończone' : ''}</span></button>`).join('')}</div><div class="btns"><button data-a="close">Zamknij</button></div>`); }
  // Esc na powitaniu znaczy to samo co „Pomiń”, a na oknie za metą próbnego przejazdu wraca do menu
  closed() { if (this.owns(this.g.race) && this.g.mode === 'finish') return this.toMenu(); if (this.db.tut.todo && $('card').querySelector('[data-tu=skip]')) this.seen(); }
  seen() { if (!this.db.tut.todo) return; delete this.db.tut.todo; this.keep(); }
  pick(a) {
    if (a === 'list') return this.list(); if (a === 'next') return this.next(); if (a === 'quit') return this.quit();
    $('panel').hidden = true; this.seen(); if (a !== 'skip') this.begin(a);
  }

  // ---------- przebieg ----------
  async begin(part) {
    const { S } = this; this.snd.unlock(); if (this.ui() === 'garage') this.shop.exit(false); else if (this.ui() !== 'menu') this.toMenu();
    if (part !== 'garage') { S.mode = part === 'city' ? 'free' : 'solo'; if (part === 'drive') S.map = 'bory'; this.keep(); this.menu(); }
    await this.ride(); if (this.ui() !== 'menu') return;
    if (part === 'garage') this.garage(); else this.start(); if (this.ui() !== (part === 'garage' ? 'garage' : 'race')) return; // auto rozebrane albo wczytywanie się nie udało
    this.part = part; this.race = part === 'drive' ? this.g.race : null; this.at = -1; this.good = 0; $('hint').hidden = true; this.next();
  }
  // przejazd z samouczka ma darmowe dopalanie i auto bez uszkodzeń, więc nie liczy się do rekordów ani nagród
  owns(race) { return !!race && race === this.race; }
  next() {
    if (!this.part) return; const L = STEPS[this.part]; this.good = 0; do this.at++; while (L[this.at]?.skip?.(this.way)); if (this.at >= L.length) return this.finish();
    const g = this.g, shop = this.shop; this.st = { g, shop, C: g.car, r: g.race, i: this.i, a: 0, b: 0, t: 0, loose: () => (g.garage.fr || []).filter((t) => t.u).length }; L[this.at].start?.(this.st); this.shown = ''; this.draw();
  }
  draw() {
    const L = STEPS[this.part], s = L[this.at], el = $('coach'), n = L.filter((q) => !q.skip?.(this.way)), html = `<small>${PARTS[this.part][0]}, krok ${n.indexOf(s) + 1} z ${n.length}</small><p>${this.good ? 'Dobrze!' : s.text(this.key, this.way, this.st)}</p>`;
    if (html !== this.shown) { this.shown = html; el.firstElementChild.innerHTML = html; } el.hidden = false; el.classList.toggle('ok', !!this.good); document.body.dataset.mark = this.good ? '' : s.mark || ''; document.body.classList.toggle('tut', true);
  }
  pass() { if (this.good) return; this.good = 0.9; this.snd.tone(784, 0.12, 0.12, 'triangle'); this.snd.tone(1175, 0.26, 0.12, 'triangle', undefined, 0.09); this.draw(); }
  event(type, e) { const s = this.part && STEPS[this.part][this.at]; if (s && s.on === type && (type !== 'gate' || e.ok)) this.pass(); }
  see(i) { this.i.steer = i.steer; this.i.brake = i.brake; }
  frame(dt) {
    if (!this.part) return; const s = STEPS[this.part][this.at], q = this.st, ui = this.ui(), g = this.g; if (this.part === 'garage' ? ui !== 'garage' : ui !== 'race') { $('coach').hidden = true; return; }
    $('coach').hidden = this.part !== 'garage' && g.mode === 'pause'; if (this.part !== 'garage' && g.mode !== 'race') return;
    if (this.good) { if ((this.good -= dt) <= 0) this.next(); return; }
    q.C = g.car; q.r = g.race; if (this.part === 'drive') { this.race = g.race; g.frail = 0; } q.t += dt; this.draw(); if (s.ok?.(q, dt)) this.pass(); else if (q.t > (s.wait || (this.part === 'drive' ? PATIENCE : Infinity))) this.next();
  }
  stop() { if (!this.part) return; this.part = null; $('coach').hidden = true; delete document.body.dataset.mark; document.body.classList.remove('tut'); }
  // kto przerwie jazdę przed darmowym dopalaniem, jedzie dalej już zwyczajnie
  quit() { if (this.part === 'drive' && this.at < DRIVE.findIndex((s) => s.start)) { this.race = null; this.g.frail = this.frail(); } this.stop(); document.activeElement?.blur(); }
  finish() {
    const p = this.part; this.stop(); if (!this.db.tut.done.includes(p)) this.db.tut.done.push(p); this.keep();
    if (p === 'drive') return this.driven();
    if (p === 'garage') return this.panel('<h2>Garaż masz opanowany</h2><p>Karta części pokazuje, co zmieni w Twoim aucie, jeszcze przed zakupem. Pieniądze zarabiasz na odcinkach, za drift i na zleceniach klientów.</p><div class="btns"><button data-tu="city">Dalej: miasto</button><button data-a="close">Zostań w garażu</button></div>');
    this.toast('Samouczek ukończony', 'good', 2600);
  }
  // koniec części z jazdą; pokazuje się też wtedy, gdy ktoś dojedzie do mety w trakcie albo po samouczku
  driven() { this.stop(); const g = this.g; if (g.mode === 'race') { g.was = g.mode; g.mode = 'pause'; } this.panel('<h2>Umiesz już jeździć</h2><p>Ten przejazd był na próbę, bez uszkodzeń i nagrody. Teraz garaż: tam zmieniasz części, które czuć w jeździe.</p><div class="btns"><button data-tu="garage">Dalej: garaż</button><button data-a="again">Jedź na czas</button><button data-a="menu">Menu</button></div>'); }
}
