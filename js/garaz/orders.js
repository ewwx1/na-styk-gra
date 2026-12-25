// Tablica zleceń w garażu, pasek z warunkami nad panelem, oddanie auta i nagrody za awans warsztatu.
import { BASES, known } from '../auto/parts.js';
import { MAPS } from '../trasa/maps.js';
import { RANKS, rankOf, title, checks, met, accept, swap, deliver, quit, quitCost, wage, carId, EXTRA } from '../wyscig/jobs.js';
import { cash } from './shop.js';

const $ = (i) => document.getElementById(i), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), clock = (t) => `${Math.floor(t / 60)}:${String(Math.round(t) % 60).padStart(2, '0')}`;
export const plural = (n, a, b, c) => (n === 1 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c), closes = (n) => `${n} ${plural(n, 'przejazd', 'przejazdy', 'przejazdów')} na styk`;
export const testText = (j) => (j.test.t ? `${MAPS[j.map].name} do ${clock(j.test.t)}` : `${MAPS[j.map].name}, najwyżej ${j.test.clean} ${plural(j.test.clean, 'błąd', 'błędy', 'błędów')}`);

export class Orders {
  constructor(shop) { this.s = shop; }
  get J() { return this.s.db.jobs; } get j() { return this.J.act; }
  car() { return this.j && this.s.db.projects.find((p) => p.id === carId(this.j)); }
  // czy na podnośniku stoi auto klienta
  get here() { return !!this.j && this.s.S.car === carId(this.j); }
  dmg() { return this.s.modes().damage(carId(this.j)); }
  partName(key) { const [k, id] = key.split(':'); return known(k, id) ? this.s.nm(k, id) : ''; }
  brief() { const j = this.j; return j ? `${j.who}: ${j.ok ? 'gotowe do oddania' : title(j).toLowerCase()}` : `${this.J.list.length} czekają, do wzięcia od razu`; }
  // co jeszcze zostało do zrobienia, jednym zdaniem
  next(p = this.car()) { const j = this.j; return !met(j, p, this.s.stat(p)) ? 'Najpierw spełnij warunki klienta' : j.ok ? '' : 'Warunki spełnione, została jazda próbna'; }
  // warunki widoczne w każdym dziale, także w sklepie, bo tam zapada decyzja o części
  strip(p, s) { const on = this.here; $('gjob').hidden = !on; if (on) $('gjob').innerHTML = this.list(checks(this.j, p, s)); }
  list(L) { return L.map(([t, ok, now]) => `<span class="${ok ? 'ok' : ''}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ok ? 'M2 8.5 6.5 13 14 3.5' : 'M3 8H13'}"/></svg>${t}${now && !ok ? `, jest ${now}` : ''}</span>`).join(''); }
  rank() {
    const J = this.J, r = rankOf(J.rep), a = RANKS[r], b = RANKS[r + 1]; return `<div class="rank"><b>${a.name}</b><small>${J.done ? `${J.done} ${plural(J.done, 'oddane auto', 'oddane auta', 'oddanych aut')}` : 'Pierwsze zlecenie otwiera warsztat'}</small>${b ? `<i style="--v:${Math.round((J.rep - a.at) / (b.at - a.at) * 100)}%"></i><small>Jeszcze ${b.at - J.rep} ${plural(b.at - J.rep, 'punkt', 'punkty', 'punktów')} do stopnia „${b.name}”. Nagroda: ${b.text}</small>` : '<small>Najwyższy stopień</small>'}</div>`;
  }
  pay(j) { return `<dl>${j.part ? `<dt>Dorzuca część</dt><dd>${esc(this.partName(j.part))}</dd>` : ''}<dt>Premia za ${closes(j.extra)}</dt><dd>+${cash(Math.round(j.pay * EXTRA / 100) * 100)}</dd><dt>Reputacja</dt><dd>+${j.rep}</dd></dl>`; }
  tab(p, s) {
    const J = this.J, j = this.j; if (j) {
      const c = this.car(), L = checks(j, c, this.s.stat(c)), ready = L.every((q) => q[1]), w = wage(j, this.dmg()), q = quitCost(J, this.s.db).miss, poor = q > this.s.db.money;
      return this.rank() + `<article class="part job"><div class="jh"><strong>${cash(j.pay)}</strong><b>${title(j)}</b><small>${esc(j.who)}, ${BASES[j.base].name}</small></div><q>${esc(j.say)}</q><div class="chk">${this.list(L)}${this.list([[`Jazda próbna: ${testText(j)}`, j.ok, ''], [`Premia: ${closes(j.extra)} w zaliczonej jeździe`, j.best, '']])}</div>${w.harm ? `<small class="warn">Szkody po jeździe: −${cash(w.harm)} z zapłaty</small>` : ''}${j.ok && ready ? `<button class="main" data-job="give">Oddaj auto, ${cash(w.pay + w.extra - w.harm)}</button>` : ''}${this.here ? `<button${j.ok || !ready ? '' : ' class="main"'} data-job="drive"${ready ? '' : ' disabled'}>${!ready ? 'Jazda próbna po spełnieniu warunków' : j.ok ? 'Jedź jeszcze raz' : 'Jazda próbna'}</button>${ready ? '' : `<button class="main" data-job="work">${j.kind === 'fix' || c.out.length || c.free.length ? 'Do warsztatu' : 'Do sklepu z częściami'}</button>`}` : '<button class="main" data-job="car">Wstaw auto klienta na podnośnik</button>'}<button class="ghost" data-job="quit"${poor ? ' disabled' : ''}>${q ? `Zrezygnuj, zgubione części ${cash(q)}` : 'Zrezygnuj'}</button>${this.pay(j)}</article>`;
    }
    return this.rank() + J.list.map((o) => `<article class="part job"><div class="jh"><strong>${cash(o.pay)}</strong><b>${title(o)}</b><small>${esc(o.who)}, ${BASES[o.base].name}</small></div><q>${esc(o.say)}</q><ul class="want">${(o.kind === 'fix' ? ['Złóż i dokręć auto, części są w pudłach'] : checks(o, { out: [], free: [] }, { hp: 0, m: 1e4, stop: 1e3 }).map((c) => c[0])).map((t) => `<li>${t}</li>`).join('')}<li>Jazda próbna: ${testText(o)}</li></ul>${this.pay(o)}<div class="act2"><button class="main" data-job="take" data-id="${o.id}">Przyjmij auto</button><button class="ghost" data-job="swap" data-id="${o.id}"${J.swap ? '' : ' disabled'}>Inny klient</button></div></article>`).join('') + `<p>${J.swap ? 'Jednego klienta możesz wymienić od razu.' : 'Następna wymiana klienta po dowolnym przejeździe.'} Oferty nie przepadają. Części kupujesz sam, a te zdjęte z auta zostają u ciebie.</p>`;
  }
  show(id) { const s = this.s; s.S.car = id; if (this.here) s.S.mode = 'solo'; s.keep(); s.G.setCar(s.p); s.was = { id, st: s.stat(s.p) }; }
  act(a, id) {
    const s = this.s, J = this.J; if (s.G.job) return;
    if (a === 'swap') { s.tools.play('drawer', 0.5); swap(J, id); s.keep(); return s.draw(); }
    if (a === 'take') { const p = accept(J, s.db, id, s.S.car); if (!p) return; this.show(p.id); s.tools.play('gate', 0.5); s.tools.play('lock', 0.6, 1, 0.9); if (this.j.kind === 'fix') { this.zone(p); s.nav('bench'); s.toast('Części klienta leżą na półce. Włóż je i dokręć', 'good', 3200); } else { s.draw(); $('gbody').scrollTop = 0; } return; }
    if (a === 'car') { this.show(carId(this.j)); return s.draw(); }
    if (a === 'work') { const p = this.car(); if (p.out.length || p.free.length) { this.zone(p); return s.nav('bench'); } return s.nav({ hp: 'ecu', mix: 'ecu', m: 'light', stop: 'brk' }[this.j.kind]); }
    if (a === 'drive') return s.exit(true); if (a === 'give') return this.give();
    if (a === 'quit') s.panel(`<h2>Zrezygnować ze zlecenia?</h2><p>${esc(this.j.who)} zabierze auto. Twoje części wrócą na półkę, a przeróbki wnętrza silnika przepadną. Stracisz punkt reputacji, ale nie stopień warsztatu.</p><div class="btns"><button data-job="gone">Zrezygnuj</button><button data-a="close">Pracuj dalej</button></div>`);
  }
  zone(p) { const k = [...p.out, ...p.free][0]; this.s.G.zone = ['tyre', 'brk', 'susp'].includes(k) ? 'wheels' : ['exh', 'drive', 'gearbox'].includes(k) ? 'under' : 'bay'; }
  // powrót własnego auta na podnośnik
  back(j) { const s = this.s, o = s.own(); s.S.car = o.some((p) => p.id === j.own) ? j.own : o[0].id; s.keep(); }
  gone() { const j = quit(this.J, this.s.db); if (!j) return; const s = this.s, here = s.S.car === carId(j); if (here) this.back(j); s.keep(); if (!$('garage').hidden) { if (here) this.show(s.S.car); s.draw(); } }
  // zapłata i awans; działa z garażu i z wyniku po mecie
  give() {
    const s = this.s, r = this.j && deliver(this.J, s.db, this.dmg()); if (!r) return; const open = !$('garage').hidden; this.back(r.j); if (open) { this.show(s.S.car); s.draw(); } s.snd.unlock(); s.tools.pay(); s.tools.play('gate', 0.4, 0.95, 0.2); [523, 659, 784, ...(r.up ? [1047] : [])].forEach((f, i) => s.snd.tone(f, 0.22, 0.14, 'triangle', undefined, i * 0.09));
    s.panel(`<h2>${r.up ? `Awans: ${r.up.name}` : 'Auto oddane'}</h2><p>${esc(r.j.who)}, ${title(r.j).toLowerCase()}</p><div class="big">+${cash(r.sum)}</div><dl><dt>Zapłata</dt><dd>${cash(r.pay)}</dd>${r.extra ? `<dt>Premia za jazdę na styk</dt><dd>+${cash(r.extra)}</dd>` : ''}${r.harm ? `<dt>Szkody po jeździe</dt><dd>−${cash(r.harm)}</dd>` : ''}${r.j.part ? `<dt>Część od klienta</dt><dd>${esc(this.partName(r.j.part))}</dd>` : ''}${r.gifts.map((g) => `<dt>Nagroda za awans</dt><dd>${g.text}</dd>`).join('')}<dt>Masz teraz</dt><dd>${cash(s.db.money)}</dd></dl>${this.rank()}<div class="btns"><button data-job="more">Następne zlecenie</button><button data-a="close">Zamknij</button></div>`);
  }
}
