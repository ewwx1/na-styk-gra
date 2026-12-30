// Tryby gry w menu: na czas, mistrzostwa, ze znajomymi. Do tego serwis, pokój sieciowy i wyniki wyścigu.
import { MAPS } from '../trasa/maps.js';
import { LEVELS } from '../auto/assist.js';
import { BASES, TYRES, newProject, normalize, lacks } from '../auto/parts.js';
import { change, road, kindOf, sets, traits } from '../auto/tyres.js';
import { PARTS, PATCH, broken, fix, minutes, price, readDamage, worst } from '../auto/damage.js';
import { about, CUPS, DRIVERS, GRID, LATE, RIVALS, SERVICE_MIN, SKILL, STOCK, finishStage, left, newCup, over, place, prizeOf, readCup, repair, rivalTime, table } from './cup.js';
import { Net, cleanCode, newCode } from './net.js';
import { TEAM, TeamHost, joinTeam, readLink, teamLink } from './ekipa.js';
import { RANKS, isClient, rankOf } from './jobs.js';
import { MAX, Rivals } from './rivals.js';
import { HURT } from '../dzwiek/tools.js';

const $ = (i) => document.getElementById(i), FRAIL = { easy: 0.6, normal: 1, hard: 1.3 }, BOT = { easy: 0.68, normal: 0.8, hard: 0.95 };
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
// na zwykłej stronie WWW nie ma pokoi Claude, zostaje połączenie bezpośrednie z zaproszeniem w linku
export const INV = '#gra=';
const WEB = () => !LOCAL && !window.claude, bare = (t) => String(t).trim().split(INV).pop();
const plural = (n, a, b, c) => (n === 1 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c);

export class Modes {
  constructor(o) {
    Object.assign(this, o); const { db, S } = this; if (!['free', 'solo', 'cup', 'net'].includes(S.mode)) S.mode = 'solo'; db.dmg = db.dmg && typeof db.dmg === 'object' ? db.dmg : {}; db.cup = readCup(db.cup); if (db.cup && !db.cup.stock && !db.projects.some((p) => p.id === db.cup.car)) db.cup = null; if (db.cup?.stock && !Object.hasOwn(BASES, db.cup.base)) db.cup = null; if (!(S.diff in SKILL)) delete S.diff; S.bots = Math.min(MAX - 1, Math.max(0, S.bots ?? 2) | 0); S.pick = CUPS[S.pick] ? S.pick : 'las';
    this.net = new Net({ state: (id, d) => this.state(id, d), lobby: () => this.lobby(), left: (id) => this.gone(id), lost: () => this.lost() }); this.net.onJoin = () => { if ($('card').querySelector('#kodja,[data-do=teamstop]')) $('panel').hidden = true; this.menu(); }; this.net.onFail = () => this.toast('Przeglądarki nie znalazły drogi do siebie', 'bad', 3500);
    this.sent = 0; this.seen = {}; this.goN = null; this.sig = {}; addEventListener('pagehide', () => this.net.leave());
    $('modes').onclick = (e) => { const m = e.target.closest('[data-mode]')?.dataset.mode; if (m) { S.mode = m; this.keep(); this.menu(); this.fit(); } };
    $('modes').onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const B = [...$('modes').children], b = B[(B.indexOf(document.activeElement) + d + B.length) % B.length]; b.focus(); b.click(); };
    document.addEventListener('click', (e) => this.click(e)); $('menu').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'jcode') { e.preventDefault(); (WEB() ? this.teamJoin() : this.join()); } });   // bez preventDefault ten sam Enter klika przycisk w nowym oknie $('menu').addEventListener('change', (e) => { if (e.target.id === 'nick') { S.nick = e.target.value.trim().slice(0, 14); this.keep(); this.net.set({ n: this.nick }); } });
  }
  get cup() { return this.db.cup; } get nick() { return this.S.nick || 'Gracz'; }
  frail(l = this.S.lvl) { return this.S.dmg === false ? 0 : FRAIL[l]; }
  // odcinek, który ma być wczytany w tle menu
  want() { const { S } = this; if (S.mode === 'free') return 'warszawa'; if (S.mode === 'cup' && this.cup) return over(this.cup) ? this.g.mapId || S.map : CUPS[this.cup.id].maps[this.cup.i]; if (S.mode === 'net' && this.net.live && !this.net.host) { const m = this.net.boss?.d.m; if (Object.hasOwn(MAPS, m)) return m; } return S.map; }
  fit() { this.load(this.want()); }
  damage(id = this.S.car) { return (this.db.dmg[id] = readDamage(this.db.dmg[id])); }

  // ---------- menu ----------
  draw() {
    const { S, db } = this, m = S.mode, C = this.cup, live = this.net.live, guest = live && !this.net.host; for (const b of $('modes').children) { const on = b.dataset.mode === m; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }
    $('s-map').hidden = m === 'free' || m === 'cup' || (m === 'net' && guest); $('s-car').hidden = $('s-lvl').hidden = m === 'cup' && !!C; const ty = m === 'cup' && (!C || over(C) || C.stock) || (m === 'cup' && !C && STOCK) ? '' : this.tyresHtml(undefined, true); $('tset').innerHTML = ty; $('tset').hidden = !ty; { const on = $('tset').querySelector('[aria-pressed=true]'); if (on) on.parentNode.scrollLeft = on.offsetLeft - on.parentNode.offsetLeft - 48; } $('about').textContent = LEVELS[S.lvl].note; let lead = '', extra = '';
    if (m === 'free') lead = this.freeHtml();
    if (m === 'solo') { const d = this.damage(), w = broken(d); if (w.length) lead = `<div class="lst" style="margin-top:12px"><button class="rowsel" data-do="service"><span><b>Auto jest uszkodzone</b><small>${w.map((k, i) => (i ? PARTS[k].name.toLowerCase() : PARTS[k].name)).join(', ')}</small></span><span>Serwis</span></button></div>`; lead = `<div class="lst" style="margin-top:12px"><button class="rowsel" data-do="jobs"><span><b>Zlecenia klientów</b><small>${this.esc(this.orders().brief())}</small></span><span>${RANKS[rankOf(db.jobs.rep)].name}</span></button><button class="rowsel" data-do="junk"><span><b>Złomowisko</b><small>${this.junk().brief()}</small></span><span>${this.junk().tally()}</span></button></div>` + lead; }
    if (m === 'cup') lead = C ? this.cupHtml(C) : `<h2>Puchar</h2><div class="lst">${Object.values(CUPS).map((c) => `<button class="rowsel" data-cup="${c.id}" aria-pressed="${S.pick === c.id}"><span><b>${c.name}</b><small>${c.note}</small></span><span>${c.maps.length} ${plural(c.maps.length, 'odcinek', 'odcinki', 'odcinków')}<br>ok. ${about(...c.maps)}\u00a0min</span></button>`).join('')}</div><p style="margin-top:12px">Wyścig z ${GRID} rywalami na trasie${STOCK ? `, wszyscy na seryjnych autach: Ty jedziesz seryjnym modelem ${BASES[this.base()].short}` : ''}. Liczy się suma czasów, uszkodzenia zostają, a między odcinkami masz ${SERVICE_MIN} minut serwisu.</p><h2>Rywale</h2><div class="seg" style="grid-template-columns:repeat(3,1fr)">${Object.keys(SKILL).map((k) => `<button data-diff="${k}" aria-pressed="${(S.diff || S.lvl) === k}">${RIVALS[k]}</button>`).join('')}</div>`;
    if (m === 'net') { lead = live ? this.lobbyHtml() : this.doorHtml(); const room = MAX - Math.max(1, live ? this.net.players().length : 1); if (!guest) extra = `<h2>Boty</h2><div class="seg" style="grid-template-columns:repeat(${room + 1},1fr)">${Array.from({ length: room + 1 }, (_, i) => `<button data-bots="${i}" aria-pressed="${Math.min(S.bots, room) === i}">${i || 'Brak'}</button>`).join('')}</div>`; }
    const f = document.activeElement?.id, v = f === 'nick' || f === 'jcode' ? $(f).value : null; $('lead').innerHTML = lead; $('s-extra').innerHTML = extra; if (v !== null && $(f)) { $(f).value = v; $(f).focus(); } this.label();
  }
  // napis na głównym przycisku mówi, co się stanie
  label() {
    if (this.busy()) return; const { S } = this, C = this.cup, b = $('go'); let t = S.mode === 'free' ? 'Wyjedź z garażu' : S.mode === 'solo' && this.test() ? 'Jazda próbna' : 'Jedź', off = false;
    if (S.mode === 'cup') t = !C ? 'Zacznij puchar' : over(C) ? 'Zakończ puchar' : C.open ? 'Serwis' : `Odcinek ${C.i + 1}`; if (S.mode === 'net') { if (this.net.live) { const P = this.net.players(), wait = P.filter((p) => p.d.r !== this.want()).length; if (!this.net.host) { t = 'Czekam na start'; off = true; } else if (wait) { t = `Czekam na ${wait} z ${P.length}`; off = true; } else t = 'Start'; } else if (!S.bots) { t = 'Dodaj boty lub gracza'; off = true; } else t = 'Jedź z botami'; }
    if (b.textContent !== t) b.textContent = t; b.disabled = off;
  }
  go() {
    const { S } = this; if (S.mode === 'solo' || S.mode === 'free') return this.start(); if (S.mode === 'net') return this.launch();
    let C = this.cup; if (!C) { C = this.db.cup = newCup(S.pick, S.car, S.lvl, undefined, { base: this.base(), bots: S.diff || S.lvl }); C.dmg = readDamage(C.stock ? undefined : this.damage()); this.keep(); this.menu(); this.fit(); return; } if (over(C)) return this.closeCup(); if (C.open) return this.service(); this.drive();
  }
  // ---------- puchar na trasie ----------
  base() { return this.db.projects.find((p) => p.id === this.S.car)?.base || 'w201'; }
  drive() { return this.racing() ? this.cupRace() : this.start(); }
  racing() { const C = this.cup; return this.S.mode === 'cup' && C?.race && !over(C) ? C : null; }
  // auto, którym gracz jedzie w pucharze: seryjne nie jest żadnym projektem z garażu, więc ma osobne id
  cupCar(C) { return C.stock ? { ...newProject(C.base), id: 'stock-' + C.base } : this.db.projects.find((p) => p.id === C.car); }
  // Na pierwszym odcinku gracz startuje z końca, potem ustawienie idzie według klasyfikacji.
  cupRace() {
    const C = this.cup, order = C.mine.length ? table(C, '').map((r) => r.k) : [0, 1, 2, 3, -1], list = [];
    order.forEach((k, slot) => { if (k < 0) { this.g.slot = slot; return; } const d = DRIVERS[k], skill = SKILL[C.bots][k]; list.push({ id: `cup/${k}`, name: d.name, build: { ...newProject(d.base), liv: 1 }, bot: skill, skill, slot, frail: 0.6 }); });
    this.g.rivals.me = 'me'; this.start(list);
  }
  cupTimes() { const R = this.g.rivals, t = this.g.race.t; return Array.from({ length: GRID }, (_, k) => { const r = R.find(`cup/${k}`); return r ? R.eta(r, t) : 600; }); }
  tableHtml(C) { const R = table(C, this.name(C)), a = R[0].t; return `<table class="tab">${R.map((r, i) => `<tr${r.me ? ' class="me"' : ''}><td>${i + 1}</td><td>${this.esc(r.name)}${C.race && C.mine.length ? ` <small>odcinek ${this.fmt(r.last, 1)}</small>` : ''}</td><td>${i ? '+' + (r.t - a).toFixed(1).replace('.', ',') + ' s' : this.fmt(r.t, 1)}</td></tr>`).join('')}</table>`; }
  name(C) { return C.stock ? 'Ty' : this.db.projects.find((p) => p.id === C.car)?.name || 'Ty'; }
  cupHtml(C) {
    const Q = CUPS[C.id], n = C.mine.length; return `<h2>${Q.name}</h2>${n ? this.tableHtml(C) : `<p>${C.stock ? `Jedziesz seryjnym modelem ${BASES[C.base].short}` : `Jedziesz autem ${this.esc(this.name(C))}`}, poziom ${LEVELS[C.lvl].name.toLowerCase()}${C.race ? `, rywale: ${RIVALS[C.bots].toLowerCase()}` : ''}. Rywale mają już swoje auta na starcie.</p>`}<h2>Odcinki</h2><ol class="legs">${Q.maps.map((m, i) => `<li${i === C.i ? ' class="now"' : ''}><span>${MAPS[m].name}, ${MAPS[m].place.split(', ').at(-1)}</span><span>${i < n ? this.fmt(C.mine[i]) : ''}</span></li>`).join('')}</ol><button class="lnk" data-do="quitcup">Porzuć puchar</button>`;
  }
  // miasto: bez startu i mety, wjeżdża każdy z pokoju, kiedy chce
  freeHtml() {
    const N = this.net, who = N.live ? N.players().filter((p) => !p.me) : [], list = this.g.city?.list() || ''; return `<p style="margin-top:12px">Wyjeżdżasz z garażu na ulice Warszawy. Kliknij odcinek albo strefę, a zaczniesz właśnie tam. Po tej stronie Wisły centrum do driftu, po drugiej szuter i las.</p><div class="lst"><button class="rowsel" data-do="friends"><span><b>${N.live ? 'Jeździsz ze znajomymi' : 'Zaproś znajomych'}</b><small>${N.live ? (who.length ? who.map((p) => `${this.esc(String(p.d.n || 'Gracz').slice(0, 14))}${p.d.f ? ' jest w mieście' : ''}`).join(', ') : 'Czekasz na pierwszą osobę') : `Do ${MAX} aut na jednej mapie, każdy wjeżdża, kiedy chce`}</small></span><span>${N.live ? N.code || N.link.team?.code || '' : ''}</span></button></div>${list}`;
  }
  codeField(act) { return `<div class="fld"><input id="jcode" maxlength="4" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="Kod z 4 cyfr" aria-label="Kod od znajomego"><button class="b2" data-do="${act}">Dołącz</button></div>`; }
  doorHtml() {
    const esc = this.esc; return `<h2>Twoje imię na liście</h2><div class="fld" style="grid-template-columns:1fr;margin-top:0"><input id="nick" maxlength="14" autocomplete="off" placeholder="Gracz" aria-label="Twoje imię na liście" value="${esc(this.S.nick || '')}"></div>${WEB() ? `<h2>Ekipa</h2><button class="b2 wide" style="margin-top:0" data-do="teamhost">Załóż ekipę</button>${this.codeField('teamjoin')}<p style="margin-top:12px" id="neterr">${this.err || 'Załóż ekipę i wyślij znajomym link albo podaj im 4 cyfry. Wszyscy muszą mieć grę otwartą.'}</p><button class="lnk" data-do="wire">Nie działa? Połącz ręcznie</button>` : `<h2>Pokój</h2><button class="b2 wide" style="margin-top:0" data-do="host">Załóż pokój</button>${this.codeField('join')}<p style="margin-top:12px" id="neterr">${this.err || 'Kod działa, gdy obie osoby otworzą tę samą stronę gry i mają do niej dostęp.'}</p><button class="lnk" data-do="wire">Połącz komputery bezpośrednio</button>`}`;
  }
  lobbyHtml() {
    const N = this.net, P = N.players(), esc = this.esc, wire = N.kind === 'wire', team = N.link?.team, m = this.want(); return `${N.link?.teaming && !team ? '<p role="status">Zakładam ekipę</p>' : ''}${team ? `<div class="code"><b>${team.code}</b><small>Podaj 4 cyfry albo wyślij link. Kto ma link, wchodzi od razu.</small></div><button class="b2 wide" data-do="teamlink">Kopiuj link do ekipy</button>` : ''}${wire ? '' : `<div class="code"><b>${esc(N.code)}</b><small>Podaj ten kod znajomym. Zmieszczą się ${MAX} auta.</small></div>`}<h2>W pokoju</h2><ol class="legs">${P.map((p, i) => `<li class="${p.me ? 'now' : ''}"><span>${esc(String(p.d.n || 'Gracz').slice(0, 14))}${i ? '' : ', prowadzi'}</span><span>${p.d.r === m ? BASES[normalize(p.d.b).base].short : 'wczytuje'}</span></li>`).join('')}</ol>${wire && !N.link.teaming && N.link.host && P.length < MAX ? '<button class="b2 wide" data-do="invite">Zaproś gracza</button>' : ''}${N.host ? '' : `<p style="margin-top:12px">Odcinek: <b>${MAPS[m].name}</b>. Wybiera go prowadzący.</p>`}<button class="b2 wide" data-do="downtown">Jedźcie na miasto</button><button class="lnk" data-do="leave">Wyjdź z pokoju</button>`;
  }
  click(e) {
    const q = (k) => e.target.closest?.(`[data-${k}]`)?.dataset[k], a = q('do'), c = q('cup'), b = q('bots'), df = q('diff'), f = q('fix'), ty = q('tyre'), S = this.S; if (ty) this.tyre(ty, !!e.target.closest('#card')); if (c) { S.pick = c; this.keep(); this.draw(); } if (df) { S.diff = df; this.keep(); this.draw(); } if (b !== undefined && b !== null) { S.bots = +b; this.keep(); this.draw(); } if (f) this.mend(f);
    if (a) ({ friends: () => { S.mode = 'net'; this.keep(); this.menu(); this.fit(); }, downtown: () => { S.mode = 'free'; this.keep(); this.menu(); this.fit(); }, jobs: () => this.garage('jobs'), junk: () => this.garage('junk'), tyres: () => { $('panel').hidden = true; const p = this.racer(); if (p.id !== S.car) { S.car = p.id; this.keep(); } this.garage('tyre'); }, ride: () => { $('panel').hidden = true; this.drive(); }, service: () => { if (this.ui() === 'done') { this.toMenu(); this.fit(); } this.service(); }, quitcup: () => this.panel('<h2>Porzucić puchar?</h2><p>Dotychczasowe czasy przepadną. Uszkodzenia auta zostaną.</p><div class="btns"><button data-do="dropcup">Porzuć</button><button data-a="close">Zostań</button></div>'), dropcup: () => { if (this.cup?.dmg && !this.cup.stock) this.db.dmg[this.cup.car] = this.cup.dmg; this.db.cup = null; $('panel').hidden = true; this.keep(); this.menu(); this.fit(); }, patch: () => { this.heal('patch'); this.service(); }, ready: () => { this.cup.open = false; this.keep(); $('panel').hidden = true; if (this.ui() !== 'menu') this.toMenu(); this.menu(); this.load(this.want()).then(() => this.drive()); }, cupmenu: () => { this.S.mode = 'cup'; this.toMenu(); this.fit(); },
      host: () => this.host(), join: () => this.join(), leave: () => { this.net.leave(); this.err = ''; this.menu(); this.fit(); }, wire: () => this.wireUi(), invite: () => this.invite(), wirehost: () => this.wireHost(), teamhost: () => this.teamHost(), teamjoin: () => this.teamJoin(), teamin: () => { this.takeNick('wnick'); this.teamJoin(this.invitation); }, teamlink: () => this.copyLink(e.target), teamstop: () => { this.net.leave(); $('panel').hidden = true; this.err = ''; this.menu(); this.fit(); }, admit: () => this.answer(true), refuse: () => this.answer(false), wirejoin: () => this.wireJoin(), wireok: () => this.wireOk(), copy: () => { const t = $('kodja'); t.select(); (navigator.clipboard?.writeText(t.value) || Promise.reject()).then(() => { e.target.textContent = 'Skopiowane'; }, () => { try { document.execCommand('copy'); e.target.textContent = 'Skopiowane'; } catch { e.target.textContent = 'Zaznaczone, wciśnij Ctrl+C'; } }); }, again: () => this.launch(), room: () => { this.S.mode = 'net'; this.toMenu(); } })[a]?.();
  }

  // ---------- opony przed startem: gra mówi, jaka jest droga, komplet wybiera gracz ----------
  racer() { const id = this.S.mode === 'cup' && this.cup ? this.cup.car : this.S.car; return this.db.projects.find((p) => p.id === id); }
  tyresHtml(map = this.want(), brief = false) {
    const p = this.racer(); if (!p) return ''; const { esc } = this, L = sets(this.db, p, this.S.free), row = (id) => `<button data-tyre="${id}" title="${traits(TYRES[id])}" aria-pressed="${p.tyre === id}"><b>${esc(this.tyreName(id))}</b><small>${traits(TYRES[id], brief)}</small></button>`;
    return `<div class="tyh"><h2>${MAPS[map].name}: ${road(map)}</h2>${this.S.free ? '' : '<button data-do="tyres">Kup opony</button>'}</div>${p.out.includes('tyre') ? '<p>Koła są zdjęte. Załóż je w warsztacie.</p>' : `<div class="pick tyres">${L.map(row).join('')}</div>`}${isClient(p) && L.length > 1 ? '<p>To auto klienta: założony komplet odjedzie razem z nim.</p>' : ''}`;
  }
  tyreName(id) { return this.db.names['tyre:' + id] || TYRES[id].name; }
  tyre(id, card) {
    const p = this.racer(), q = p && change(this.db, p.id, id, this.S.free); if (q) { this.S.car = q.id; this.keep(); if (!this.g.loading && this.g.car) { this.g.setCar(q); this.g.wear(this.before()); } else this.g.build = q; this.snd.unlock(); const T = this.tools(); T.prepare().then(() => T.crew('tyre', id)); this.menu(); if (card) this.sheet(); }
    (card ? $('card') : $('tset')).querySelector(`[data-tyre="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }
  // „Następny” rusza od razu, więc gdy zmienia się rodzaj drogi, a jest z czego wybierać, gra najpierw pyta o opony
  ask(from, map) {
    const p = this.racer(); if (kindOf(from) === kindOf(map) || !p || p.out.includes('tyre') || sets(this.db, p, this.S.free).length < 2) return false;
    this.sheet = () => { this.panel(`<h2>Inna droga, jakie opony?</h2>${this.tyresHtml(map)}<div class="btns" style="margin-top:16px"><button data-do="ride">Jedź</button><button data-a="close">Menu</button></div>`); $('card').querySelector('[data-do=ride]').focus({ preventScroll: true }); }; this.sheet(); return true;
  }

  // ---------- uszkodzenia i serwis ----------
  service() {
    this.snd.unlock(); this.tools().prepare();
    const C = this.S.mode === 'cup' && this.cup && this.cup.open ? this.cup : null, d = C ? C.dmg : this.damage(), list = broken(d), all = list.reduce((a, k) => a + price(d, k), 0), free = this.S.free, m = C ? left(C) : 0, cash = this.cash;
    const row = (k) => `<div><span><b>${PARTS[k].name}</b><small>${PARTS[k].bad}</small><i style="--v:${Math.round(d[k] * 100)}%;--c:var(--${d[k] > 0.5 ? 'bad' : 'warn'})"></i></span><button class="b2" data-fix="${k}"${!C && !free && price(d, k) > this.db.money ? ' disabled' : ''}>${C ? minutes(d, k) + ' min' : free ? 'Napraw' : cash(price(d, k))}</button></div>`;
    this.panel(`<h2>Serwis</h2>${C ? `<div class="clk${m < 0 ? ' late' : ''}"><b>${m < 0 ? '+' + -m : m} min</b><span>${m < 0 ? `spóźnienia, kara ${C.late} s` : 'zostało do wyjazdu'}</span></div><p>Nie musisz naprawiać wszystkiego. Każda minuta po czasie to ${LATE} s kary.</p>` : `<p>${free ? 'Części są za darmo.' : 'Masz ' + cash(this.db.money) + '.'}</p>`}${list.length ? `<div class="srv">${list.map(row).join('')}</div>` : '<p>Auto jest sprawne.</p>'}${C && !C.stock ? `<div class="tysrv">${this.tyresHtml()}</div>` : ''}<div class="btns main">${C ? `<button data-do="ready">Jedź: ${MAPS[CUPS[C.id].maps[C.i]].name}</button><button data-a="close">Wróć</button>` : `${list.length > 1 && (free || all <= this.db.money) ? `<button data-fix="all">Napraw wszystko${free ? '' : ', ' + cash(all)}</button>` : ''}<button data-a="close">Gotowe</button>${worst(d) > PATCH && !free ? `<button data-do="patch">Prowizorka za darmo</button>` : ''}`}</div>`); this.sheet = () => this.service(); if (C && !list.length) $('card').querySelector('[data-do=ready]').focus({ preventScroll: true });
  }
  mend(k) { const C = this.S.mode === 'cup' && this.cup?.open ? this.cup : null; if (C) { repair(C, k); this.done(k); } else this.heal(k); this.service(); }
  // naprawa poza pucharem: jedna część, wszystko („all”) albo darmowa prowizorka („patch”); woła ją też garaż
  heal(k) {
    const d = this.damage(); if (k === 'patch') { for (const q of broken(d)) fix(d, q, PATCH); } else for (const q of k === 'all' ? broken(d) : [k]) { const c = this.S.free ? 0 : price(d, q); if (c > this.db.money) break; this.db.money -= c; fix(d, q); }
    this.done(k);
  }
  // słychać, co mechanicy robią: prowizorka to klepanie i dokręcanie, naprawa to klucz udarowy i ta część
  done(k) {
    this.snd.unlock(); const T = this.tools(); T.prepare().then(() => { if (k === 'patch') { T.play('scrap', 0.5); T.play('creak', 0.5, 1, 0.3); T.play('seat', 0.6, 1, 0.5); } else T.crew(HURT[k] || 'kit'); }); this.keep(); this.menu();
  }
  // stan auta na starcie i zapis po mecie
  before() { const cup = this.S.mode === 'cup' && this.cup && !over(this.cup) ? this.cup : null; return cup && !cup.stock ? cup.dmg : this.damage(); }
  after(t, field) { const d = this.g.car.dmg, C = this.S.mode === 'cup' && this.cup && !over(this.cup) ? this.cup : null; if (C) { finishStage(C, t, d, field); if (!C.stock) this.db.dmg[C.car] = readDamage(d); } else this.db.dmg[this.S.car] = readDamage(d); this.keep(); return C; }
  cupResult(C) { const p = place(C), n = CUPS[C.id].maps.length; return `<h2 style="margin-top:20px;font-size:20px">${over(C) ? `${CUPS[C.id].name}: ${p}. miejsce` : `Po ${C.i} z ${n} odcinków: ${p}. miejsce`}</h2>${this.tableHtml(C)}<div style="height:16px"></div>`; }
  closeCup() { const C = this.cup, p = place(C), won = prizeOf(C); this.db.money += won; this.db.cups = { ...this.db.cups, [C.id]: Math.min(p, this.db.cups?.[C.id] || 9) }; this.db.cup = null; this.keep(); this.toMenu(); this.fit(); this.panel(`<h2>${CUPS[C.id].name}, ${p}. miejsce</h2>${this.S.free ? '' : `<p class="won">Nagroda ${this.cash(won)}, masz ${this.cash(this.db.money)}</p>`}<div class="btns"><button data-a="close">Zamknij</button></div>`); }

  // ---------- pokój ----------
  hello() { return { n: this.nick, b: this.proj(), m: this.S.map, r: this.g.loading ? '' : this.g.mapId || '', c: null, x: [], t: 0, go: null, f: 0 }; }
  async connect(kind, code) { this.err = 'Łączę'; this.menu(); this.goN = null; this.seen = {}; try { await this.net.open(kind, code, this.hello()); this.err = ''; } catch (e) { this.err = e.message === 'noroom' ? 'Ta strona nie pozwala Ci na pokój z kodem. Połącz komputery bezpośrednio, przycisk jest niżej.' : 'Nie udało się wejść do pokoju. Spróbuj jeszcze raz.'; } this.menu(); this.fit(); }
  takeNick(id = 'nick') { const nick = $(id)?.value.trim(); if (nick) this.S.nick = nick.slice(0, 14); this.keep(); }
  host() { this.takeNick(); return this.connect(LOCAL && !window.claude ? 'tab' : 'room', newCode()); }
  join() { const c = cleanCode($('jcode').value), nick = $('nick').value.trim(); if (nick) this.S.nick = nick.slice(0, 14); this.keep(); if (c.length < 4) { $('neterr').textContent = 'Kod ma 4 znaki.'; return; } return this.connect(LOCAL && !window.claude ? 'tab' : 'room', c); }
  lobby() {
    if (!this.net.live) return; const sig = JSON.stringify(this.net.players().map(({ id, d }) => [id, d.n, d.m, d.r, d.j, d.go?.n, d.b?.base, d.f])); if (sig === this.lsig) return; this.lsig = sig; const B = this.net.boss, go = B?.d.go; this.net.host || this.fit();
    if (go && Number.isFinite(go.n) && go.n !== this.goN) { this.goN = go.n; if (Array.isArray(go.ids) && go.ids.includes(this.net.me) && Object.hasOwn(MAPS, go.map) && this.g.mapId === go.map && !this.g.loading) this.begin(go); } if (this.ui() === 'menu' && (this.S.mode === 'net' || this.S.mode === 'free')) this.draw();
  }
  // gotowość: odcinek wczytany i gracz nie siedzi w garażu
  tick() { if (!this.net.live) return; const f = this.free() ? 1 : 0; if (f !== this.net.mine.f) this.net.set({ f }); if (f) this.meet(); const u = this.ui(), r = !this.g.loading && !this.busy() && (u === 'done' || u === 'menu') && !lacks(this.proj()) ? this.g.mapId : ''; if (r !== this.net.mine.r) this.net.set({ r }); const p = this.proj(), s = JSON.stringify(p); if (s !== this.bsig) { this.bsig = s; this.net.set({ b: p }); } if (this.net.host && this.net.mine.m !== this.S.map) this.net.set({ m: this.S.map }); }
  launch() {
    const N = this.net, S = this.S; if (!N.live) return this.begin({ map: this.want(), ids: ['me'], bots: S.bots, lvl: S.lvl }); if (!N.host) return; const P = N.players(), map = this.want(); if (P.some((p) => p.d.r !== map)) { this.toast('Poczekaj, aż wszyscy wczytają odcinek', 'bad', 2000); return; }
    const go = { n: Date.now(), map, ids: P.map((p) => p.id), bots: Math.min(S.bots, MAX - P.length), lvl: S.lvl }; this.goN = go.n; N.set({ go }); this.begin(go);
  }
  begin(go) {
    const N = this.net, me = N.live ? N.me : 'me', boss = go.ids[0], R = this.g.rivals, list = []; go.ids.slice(0, MAX).forEach((id, i) => { if (id === me) { this.g.slot = i; return; } const d = N.peers.get(id)?.d; if (d) list.push({ id, name: String(d.n || 'Gracz').slice(0, 14), build: d.b, bot: 0, slot: i }); });
    for (let k = 0; k < Math.min(MAX - go.ids.length, go.bots | 0); k++) list.push({ id: `${boss}/${k}`, name: DRIVERS[k].name, build: { ...newProject(DRIVERS[k].base), liv: 1 }, bot: boss === me ? (BOT[go.lvl] || 0.8) + 0.03 - k * 0.03 : 0, skill: (BOT[go.lvl] || 0.8) + 0.03 - k * 0.03, slot: go.ids.length + k, frail: 0.6 });
    R.me = me; this.seen = {}; this.sent = 0; this.start(list); this.live = true;
  }
  gone(id) { for (const r of [...this.g.rivals.all]) { if (r.id !== id && !r.id.startsWith(id + '/')) continue; if (r.id !== id && this.g.duel && this.g.rivals.adopt(r)) continue; this.g.rivals.drop(r.id); if (this.ui() === 'race') this.toast(`${r.name} znika z trasy`, '', 1800); } }
  // łącze padło: ludzie znikają, boty zostają i od teraz liczy je ta przeglądarka
  lost() {
    const race = this.g.duel && this.ui() === 'race', R = this.g.rivals; let bots = 0; for (const r of [...R.all]) if (this.g.duel && R.adopt(r)) bots++; else R.drop(r.id);
    this.net.leave(); this.toast(race ? `Połączenie przerwane, jedziesz dalej ${bots ? 'z botami' : 'sam'}` : 'Połączenie z pokojem przerwane', 'bad', 3000); this.menu();
  }
  // swobodna jazda: auta tych, którzy też są w mieście, pojawiają się i znikają same
  free() { const g = this.g; return !!g.roam && !g.loading && this.ui() === 'race'; }
  meet() {
    const R = this.g.rivals, P = this.net.players().filter((p) => !p.me); R.me = this.net.me; for (const r of [...R.all]) { const p = P.find((q) => q.id === r.id); if (!p || !p.d.f) { R.drop(r.id); this.toast(`${r.name} zjeżdża z miasta`, '', 1600); } }
    for (const p of P) if (p.d.f && p.d.c?.[p.id] && !R.find(p.id)) { const name = String(p.d.n || 'Gracz').slice(0, 14); R.add({ id: p.id, name, build: p.d.b, bot: 0, slot: 0 }); this.toast(`${name} jest w mieście`, '', 2000); }
  }
  state(id, d) {
    if (!this.free() && (!this.g.duel || !this.live)) return; const t = performance.now(), R = this.g.rivals; if (d.c && typeof d.c === 'object' && Number.isFinite(d.t)) for (const [k, a] of Object.entries(d.c).slice(0, MAX)) if (k === id || (k.startsWith(id + '/') && id === this.net.boss?.id)) R.net(k, a, d.t, t);
    if (Array.isArray(d.x)) for (const h of d.x.slice(0, 8)) if (h && h.i > (this.seen[id] || 0)) { this.seen[id] = h.i; if (R.receive(h, this.g.car, t) && h.to === R.me) this.snd.impact('car', 0.5, this.g.car.dmg); }
  }
  // wołane co klatkę: 20 razy na sekundę rozsyła własne auto i boty
  frame(now) {
    const g = this.g; if ((this.beat = (this.beat || 0) + 1) % 20 === 0) { this.tick(); if (this.ui() === 'menu') this.label(); } if (this.free() && this.net.live) { if (now - this.sent > 50) { this.sent = now; this.net.cars({ [this.net.me]: Rivals.pack(g.car, 0) }, g.rivals.out); } g.rivals.out = g.rivals.out.filter((h) => now - h.t < 600); return; } if (!g.duel || !this.live || (this.ui() !== 'race' && this.ui() !== 'done')) return;
    if (this.net.live && now - this.sent > 50) { this.sent = now; const c = { [this.net.me]: Rivals.pack(g.car, this.fin) }; for (const r of g.rivals.all) if (r.drive) c[r.id] = Rivals.pack(r.C, r.fin); this.net.cars(c, g.rivals.out); } g.rivals.out = g.rivals.out.filter((h) => now - h.t < 600); if (this.ui() === 'done' && this.beat % 30 === 0) this.board();
  }
  order() { const g = this.g, all = [{ name: this.net.live ? this.nick : 'Ty', me: true, s: g.car.s, fin: this.fin, v: g.car.speed }, ...g.rivals.all.map((r) => ({ name: r.name, s: r.C.s, fin: r.fin, v: r.C.speed }))]; return all.sort((a, b) => (a.fin || 1e9) - (b.fin || 1e9) || b.s - a.s); }
  board() {
    const O = this.order(), i = O.findIndex((o) => o.me), a = O[0].fin, on = O.some((o) => !o.fin), h = `<h2>${i + 1}. miejsce</h2><p>${MAPS[this.g.mapId].name}${on ? ', część aut jeszcze jedzie' : ''}</p>${this.won && !this.S.free ? `<p class="won">Nagroda ${this.cash(this.won)}, masz ${this.cash(this.db.money)}</p>` : ''}<table class="tab" style="margin-bottom:16px">${O.map((o, k) => `<tr${o.me ? ' class="me"' : ''}><td>${k + 1}</td><td>${this.esc(o.name)}</td><td>${o.fin ? (k ? '+' + (o.fin - a).toFixed(1).replace('.', ',') + ' s' : this.fmt(o.fin, 1)) : 'na trasie'}</td></tr>`).join('')}</table><div class="btns">${!this.net.live || this.net.host ? '<button data-do="again">Rewanż</button>' : ''}<button data-do="room">${this.net.live ? 'Pokój' : 'Menu'}</button></div>`;
    if (h !== this.bh) { this.bh = h; const f = document.activeElement?.dataset?.do; this.panel(h); if (f) $('card').querySelector(`[data-do=${f}]`)?.focus({ preventScroll: true }); }
  }

  // ---------- ekipa na 4 cyfry albo link ----------
  async teamHost() {
    this.takeNick(); await this.connect('wire', ''); const L = this.net.link; if (!L) return; L.teaming = true; L.lead(); this.menu();
    try {
      const T = await TeamHost.open({ link: L, name: () => this.nick, room: (coming) => this.net.players().length + coming < MAX, ask: (n) => this.knock(n) });
      if (this.net.link !== L) return T.close(); L.team = T; this.err = ''; this.menu();
    } catch { if (this.net.link === L) { this.net.leave(); this.err = 'Serwer, który łączy ekipę, nie odpowiada. Spróbuj jeszcze raz albo połącz ręcznie.'; this.menu(); } }
  }
  copyLink(btn) { const T = this.net.link?.team; if (!T) return; const link = teamLink(location.href, T.code, T.secret), ok = () => { btn.textContent = 'Skopiowane'; }; (navigator.clipboard?.writeText(link) || Promise.reject()).then(ok, () => this.panel(`<h2>Link do ekipy</h2><textarea class="ta" id="teamurl" readonly aria-label="Link do ekipy">${this.esc(link)}</textarea><div class="btns"><button data-a="close">Zamknij</button></div>`)); }
  // ktoś wpisał sam kod: pasek na wierzchu, żeby nie przerywać jazdy ani garażu
  knock(name) {
    const next = (this.knocks || Promise.resolve()).then(() => new Promise((done) => {
      const L = this.net.link; if (!L?.team) return done(false); const d = document.createElement('div'); d.id = 'knock'; d.setAttribute('role', 'alertdialog'); d.innerHTML = `<b>${this.esc(name)} chce dołączyć</b><button data-do="admit">Wpuść</button><button data-do="refuse">Nie</button>`; document.body.append(d);
      const gone = setInterval(() => { if (this.net.link !== L) this.answer(false); }, 500); this.answer = (v) => { clearInterval(gone); d.remove(); this.answer = () => {}; done(v); };
    })); this.knocks = next; return next;
  }
  async teamJoin(invite) {
    const code = invite?.code || cleanCode($('jcode').value); this.takeNick(); if (code.length !== 4) { $('neterr').textContent = 'Kod ma 4 cyfry.'; return; }
    this.panel(`<h2>Dołączasz do ekipy</h2><p id="teamstat" role="status">Łączę z ekipą</p><div class="btns"><button data-do="teamstop">Anuluj</button></div>`);
    await this.connect('wire', ''); const L = this.net.link; if (!L) return; const say = (t) => { this.err = t; const e = $('teamstat') || $('neterr'); if (e) e.textContent = t; }; say('Szukam ekipy ' + code);
    try {
      await joinTeam({ link: L, code, secret: invite?.secret, name: this.nick, status: say, connected: () => this.net.peers.size > 0, alive: () => this.net.link === L });
      this.err = ''; if ($('teamstat')) $('panel').hidden = true; this.menu();
    } catch (e) {
      if (this.net.link !== L) return; this.net.leave();
      const why = { nobody: `Nie ma ekipy ${code}. Sprawdź cyfry i czy prowadzący ma grę otwartą.`, full: 'Ekipa jest pełna.', refused: 'Prowadzący nie wpuścił.', silent: 'Prowadzący nie odpowiada.', broker: 'Serwer, który łączy ekipę, nie odpowiada. Spróbuj jeszcze raz albo połącz ręcznie.', route: 'Przeglądarki nie znalazły drogi do siebie. Spróbujcie z innej sieci.' }[e.message] || 'Nie udało się dołączyć. Spróbuj jeszcze raz.';
      say(why); const stop = $('card').querySelector('[data-do=teamstop]'); if (stop) stop.textContent = 'Zamknij'; this.menu();
    }
  }

  // ---------- bezpośrednie połączenie: dwa kody przez komunikator ----------
  wireUi() { const nick = $('nick')?.value.trim(); if (nick) { this.S.nick = nick.slice(0, 14); this.keep(); } this.panel(`<h2>Połącz komputery bezpośrednio</h2><p>Nikt nie potrzebuje konta. Prowadzący wysyła długi kod komunikatorem, znajomy odsyła swój. Druga osoba pozna Twój adres IP, a adres sprawdza publiczny serwer Google. W części sieci takie połączenie się nie uda.</p><div class="btns"><button data-do="wirehost">Zapraszam znajomych</button><button data-do="wirejoin">Mam kod od znajomego</button></div>`); }
  async wireHost() { const nick = $('nick')?.value.trim(); if (nick) { this.S.nick = nick.slice(0, 14); this.keep(); } await this.connect('wire', ''); return this.invite(); }
  async invite() {
    this.panel('<h2>Zaproszenie</h2><p>Przygotowuję kod.</p>'); try { const L = this.net.link; L.host = true; this.menu(); const web = WEB(), code = (web ? location.href.split('#')[0] + INV : '') + await L.invite(); this.step = 'host'; this.panel(`<h2>Zaproszenie</h2><p>1. Wyślij ten ${web ? 'link' : 'kod'} jednej osobie. Nie zamykaj gry, dopóki nie odpowie.</p><textarea class="ta" id="kodja" readonly aria-label="${web ? 'Link z zaproszeniem' : 'Kod zaproszenia'}">${code}</textarea><button class="b2 wide" data-do="copy">Kopiuj ${web ? 'link' : 'kod'}</button><p style="margin-top:20px">2. Wklej kod, który odeśle.</p><textarea class="ta" id="kodty" aria-label="Kod odpowiedzi" placeholder="Kod od znajomego"></textarea><p id="werr" style="margin:8px 4px 12px"></p><div class="btns"><button data-do="wireok">Połącz</button><button data-a="close">Zamknij</button></div>`); } catch { this.panel('<h2>Nie da się połączyć</h2><p>Ta przeglądarka albo strona blokuje bezpośrednie połączenia. Zostaje pokój z kodem.</p><div class="btns"><button data-a="close">Zamknij</button></div>'); this.net.leave(); this.menu(); }
  }
  // wejście z linku: zaproszenie znika z paska adresu, bo działa tylko raz
  invited() {
    if (location.hash.startsWith(TEAM)) return this.invitedTeam();
    if (!location.hash.startsWith(INV)) return; const code = bare(location.hash); history.replaceState(null, '', location.pathname + location.search); this.S.mode = 'net'; this.keep(); this.menu(); this.step = 'join';
    this.panel(`<h2>Znajomy zaprasza do wyścigu</h2><p>Podaj imię, a potem odeślij kod, który się pokaże.</p><div class="fld" style="grid-template-columns:1fr"><input id="wnick" maxlength="14" autocomplete="off" placeholder="Gracz" aria-label="Twoje imię na liście" value="${this.esc(this.S.nick || '')}"></div><textarea id="kodty" hidden></textarea><p id="werr" style="margin:8px 4px 12px"></p><div class="btns"><button data-do="wireok">Dołącz</button><button data-a="close">Nie teraz</button></div>`); $('kodty').value = code; $('wnick').focus();
  }
  // link do ekipy: kto ma już imię, wchodzi bez klikania; nowy podaje je raz
  invitedTeam() {
    const inv = readLink(location.hash); history.replaceState(null, '', location.pathname + location.search); if (!inv) return; this.S.mode = 'net'; this.keep(); this.menu();
    if (this.S.nick) return this.teamJoin(inv); this.invitation = inv;
    this.panel(`<h2>Znajomy zaprasza do ekipy</h2><p>Jak masz na imię?</p><div class="fld" style="grid-template-columns:1fr"><input id="wnick" maxlength="14" autocomplete="off" placeholder="Gracz" aria-label="Twoje imię na liście"></div><div class="btns"><button data-do="teamin">Dołącz</button><button data-a="close">Nie teraz</button></div>`); $('wnick').onkeydown = (e) => { if (e.key !== 'Enter') return; e.preventDefault(); this.click({ target: $('card').querySelector('[data-do=teamin]') }); }; $('wnick').focus();
  }
  wireJoin() { this.step = 'join'; this.panel('<h2>Dołącz do znajomego</h2><p>1. Wklej kod zaproszenia.</p><textarea class="ta" id="kodty" aria-label="Kod zaproszenia" placeholder="Kod od znajomego"></textarea><p id="werr" style="margin:8px 4px 12px"></p><div class="btns"><button data-do="wireok">Dalej</button><button data-a="close">Zamknij</button></div>'); }
  async wireOk() {
    const v = bare($('kodty').value), nick = $('wnick')?.value.trim(); if (nick) { this.S.nick = nick.slice(0, 14); this.keep(); } $('werr').textContent = 'Łączę'; try {
      if (this.step === 'host') { await this.net.link.accept(v); $('werr').textContent = 'Czekam, aż przeglądarki się znajdą'; return; }
      await this.connect('wire', ''); const code = await this.net.link.answer(v); this.panel(`<h2>Odeślij odpowiedź</h2><p>2. Wyślij ten kod z powrotem. Okno zamknie się samo, gdy znajomy go wklei.</p><textarea class="ta" id="kodja" readonly aria-label="Kod odpowiedzi">${code}</textarea><div class="btns" style="margin-top:12px"><button data-do="copy">Kopiuj kod</button><button data-a="close">Zamknij</button></div>`);
    } catch { if (this.step !== 'host') { this.net.leave(); this.wireJoin(); } $('werr').textContent = 'Ten kod jest niepełny albo stary. Skopiuj go jeszcze raz w całości.'; }
  }
}
export { rivalTime };
