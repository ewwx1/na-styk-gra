// Majsterkowanie przy całym aucie bez listy kroków: pod maską, pod podwoziem i przy kołach. Każda śruba pokazuje rozmiar klucza, a gracz sam decyduje, co odkręca.
// Dokręcona śruba po przytrzymaniu wychodzi, luźna wchodzi. Część schodzi, gdy puściły wszystkie jej śruby, i trzyma dopiero wtedy, gdy wszystkie siedzą.
import { stateOf } from '../auto/used.js';
import { FREE, ZONES, STAGES, GEARBOXES, has, lacks, capOf, blocked, zoneOf } from '../auto/parts.js';

const $ = (i) => document.getElementById(i), pl = (v, n = 1) => v.toFixed(n).replace('.', ',');
export const SLOT = { engine: 'Silnik', turbo: 'Turbo', sc: 'Kompresor', intake: 'Dolot', ecu: 'Sterownik', gearbox: 'Skrzynia biegów', drive: 'Napęd', exh: 'Wydech', susp: 'Zawieszenie', brk: 'Hamulce', tyre: 'Koła' }, GEN = { engine: 'silnik', turbo: 'turbo', sc: 'kompresor', intake: 'dolot', ecu: 'sterownik', gearbox: 'skrzynię', drive: 'napęd', exh: 'wydech', susp: 'zawieszenie', brk: 'hamulce', tyre: 'koła' };
export const ZONE = { bay: 'Pod maską', under: 'Podwozie', wheels: 'Koła' }, GUN = 2400; // cena klucza udarowego
export const list = (a) => a.join(', ').replace(/, ([^,]*)$/, ' i $1');
export const loose = (p) => list((p.free || []).map((k) => GEN[k])); // pusty napis = wszystko dokręcone
const screws = (n) => `${n} ${n === 1 ? 'śruba' : n % 10 > 1 && n % 10 < 5 && (n < 10 || n > 20) ? 'śruby' : 'śrub'}`;

export class Bench {
  constructor(shop) { this.s = shop; this.G = shop.G; this.t = null; this.on = false; this.tip = ''; this.over = -1; this.drag = null; addEventListener('pointermove', (e) => { if (!this.drag) return; const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('#bolts [data-i]'); this.over = b ? +b.dataset.i : -1; }); }
  of(k) { return (this.G.fr || []).filter((t) => t.kind === k); }
  // wywoływane po każdym przerysowaniu panelu: warstwa ze śrubami jest widoczna tylko pod maską i bez trwającej roboty
  show(on) {
    const G = this.G; if (on && G.job) on = false; if (this.on && !on) { this.drop(); G.grip(null); if (!G.job) { G.wipe(); $('bolts').innerHTML = ''; } } this.on = on; $('job').classList.toggle('free', on); $('garage').classList.toggle('bench', on); if (!on) { if (!G.job) $('job').hidden = true; return; }
    $('job').hidden = false; for (const b of $('wr').children) b.setAttribute('aria-pressed', String(+b.dataset.w === this.s.wr)); if (!G.fr) { G.tinker(ZONES[G.zone]); this.buttons(); } this.paint(); this.hint();
  }
  buttons() { $('bolts').innerHTML = this.G.fr.map((t, i) => `<button data-i="${i}" class="bolt" data-k="${t.kind}"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19"/><circle class="pr" cx="22" cy="22" r="19" pathLength="100"/></svg><span>${t.size}</span></button>`).join(''); }
  paint() { const w = this.s.wr, sel = this.s.sel; [...$('bolts').children].forEach((b, i) => { const t = this.G.fr[i]; if (!t) return; b.classList.toggle('out', !!t.u); b.classList.toggle('fit', t.size === w); b.classList.toggle('dim', !!sel && sel !== t.kind); b.setAttribute('aria-label', `${t.label}, klucz ${t.size}, ${t.u ? 'luźna' : 'dokręcona'}`); }); }
  hint(t) {
    const w = (this.G.fr || []).filter((q) => q.size === this.s.wr).length, s = t ? `${t.label}: klucz ${t.size}${t.size === this.s.wr ? (t.u ? ', przytrzymaj, żeby dokręcić' : ', przytrzymaj, żeby odkręcić') : ''}` : this.tip || (w ? `Klucz ${this.s.wr} pasuje do ${w} ${w === 1 ? 'śruby' : 'śrub'}. Przytrzymaj i przeciągnij po kolejnych` : 'Weź klucz i przytrzymaj śrubę z tym samym numerem'); if ($('bhint').textContent !== s) $('bhint').textContent = s;
  }
  // chwyt śruby kluczem, który gracz ma w ręce
  grab(i) {
    const t = this.G.fr?.[i]; if (!t || this.G.mv) return; this.s.sel = t.kind; if (t.size !== this.s.wr) { const b = $('bolts').children[i]; b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); this.tip = `Klucz ${this.s.wr} nie pasuje, tu wchodzi ${t.size}`; this.hint(); this.s.tools.play('slip', 0.6); this.paint(); return; }
    this.t = t; this.drag ||= { u: !!t.u }; this.over = i; this.paint();
  }
  drop() { this.drag = null; this.over = -1; if (this.t) { this.G.letgo(this.t); this.t = null; this.s.tools.stop(); } }
  // po każdej śrubie zapis: część bez choćby jednej śruby nie pozwala wyjechać
  turned(t) {
    const p = this.s.p, L = this.of(t.kind), n = L.filter((q) => q.u).length, was = p.free.includes(t.kind), f = p.free.filter((k) => k !== t.kind); if (n) f.push(t.kind); this.tip = ''; this.s.p = { ...p, free: f }; this.G.p.free = [...this.s.p.free];
    if (n === L.length) this.tip = `${SLOT[t.kind]}: wszystkie śruby wyjęte, można wyjmować`; if (!n && was) { this.s.db.done.bench = 1; this.s.db.done[t.kind] = 1; this.s.keep(); const l = lacks(this.s.p), u = loose(this.s.p), st = this.s.stat(this.s.p); this.s.toast(l ? `Siedzi. Brakuje jeszcze: ${l}` : u ? `Siedzi. Dokręć jeszcze: ${u}` : `Wszystko siedzi: ${st.hp} KM, ${st.nm} Nm`, 'good', 2200); }
    this.s.draw();
  }
  take(k) { const s = this.s, L = this.of(k); if (this.G.mv || !L.length || L.some((t) => !t.u) || blocked(s.p, k)) return; s.tools.part(k, 'off', s.p[k]); this.G.move(k, 1, () => this.swap(k, s.without(s.p, k), `${SLOT[k]}: na półce w magazynie`)); }
  put(key) {
    const s = this.s, [k, id, st] = key.split(':'); if (this.G.mv || !(s.db.inv[key] > 0)) return; const no = blocked({ ...s.p, out: [...s.p.out, k] }, k); if (no) { this.tip = no; return this.hint(); } const q = s.with(s.p, k, id, k === 'engine' ? +st : undefined); this.swap(k, { ...q, free: [...q.free.filter((v) => v !== k), k] }, ''); this.tip = `${SLOT[k]} na miejscu, wkręć: ${screws(this.of(k).length)}`; this.hint(); s.tools.part(k, 'grab', id); this.G.move(k, -1, () => s.tools.part(k, 'on', id));
  }
  swap(k, next, msg) { const s = this.s, old = s.p; s.settle(old, next); s.p = next; s.sel = msg ? null : k; s.keep(); this.G.setCar(s.p); this.G.fr = null; if (msg) { this.tip = msg; s.tools.play('drawer', 0.5); } s.draw(); }
  // skok do stanowiska, na którym siedzi dana część
  go(zone, side) { this.drop(); this.tip = ''; this.G.fr = null; this.s.sel = null; this.G.at(zone, side); this.s.draw(); }
  gun() { const s = this.s, c = s.S.free ? 0 : GUN; if (s.db.gun || c > s.db.money) return; s.db.money -= c; s.db.gun = 1; s.keep(); s.tools.pay(); for (let i = 0; i < 6; i++) s.tools.play('gun', 0.35, 1, 0.2 + i * 0.05); s.draw(); s.toast('Klucz udarowy w ręce: śruby idą trzy razy szybciej', 'good', 2200); }
  start() { if (lacks(this.s.p) || this.s.p.free.length) return; this.s.fire(); }

  tab(p) {
    const s = this.s, zone = this.G.zone, cap = capOf(p), sum = p.boost + p.psc, why = lacks(p), u = loose(p), lead = why ? `Brakuje: ${why}.` : u ? `Do dokręcenia: ${u}.` : zone === 'bay' && p.turbo !== 'none' && p.sc !== 'none' ? `Turbo ${pl(p.boost, 2)} bar i kompresor ${pl(p.psc, 2)} bar pracują razem.` : 'Wszystko siedzi.', mech = !!s.db.done.bench, fr = this.G.fr || ZONES[zone].flatMap((k) => (blocked(p, k) ? [] : this.G.rig(k).map((t) => ({ ...t, u: p.free.includes(k) ? 1 : 0 }))));
    return `<div class="seg n3" role="group" aria-label="Stanowisko">${Object.keys(ZONES).map((z) => { const n = ZONES[z].filter((k) => p.out.includes(k) || p.free.includes(k)).length; return `<button data-z="${z}" aria-pressed="${z === zone}">${z === 'bay' && this.s.G.rear ? 'Przy silniku' : ZONE[z]}${n ? `<i aria-label="do zrobienia: ${n}">${n}</i>` : ''}</button>`; }).join('')}</div>${zone === 'wheels' ? `<div class="seg n2" role="group" aria-label="Strona auta">${[[1, 'Lewa strona'], [-1, 'Prawa strona']].map(([v, t]) => { const n = fr.filter((q) => q.side === v && q.u).length; return `<button data-side="${v}" aria-pressed="${this.G.side === v}">${t}${n ? `, luźne ${n}` : ''}</button>`; }).join('')}</div>` : ''}<p>${lead}${zone === 'bay' ? ` Silnik wytrzyma ${pl(cap, 2)} bar${sum ? `, dostaje ${pl(sum, 2)}` : ''}.` : ''}</p>` + (zone !== 'wheels' && !why && s.stat(p).slip ? `<p class="warn">Silnik ma więcej momentu, niż przenosi skrzynia (${GEARBOXES[p.gearbox].cap} Nm). Nadmiar przepada, dopóki nie wstawisz mocniejszej.</p>` : '') + (!why && !u ? this.gain(p) : '') + ZONES[zone].map((k) => {
      const on = has(p, k), no = (k === 'turbo' || k === 'sc' || k === 'intake') && !has(p, 'engine'), L = fr.filter((t) => t.kind === k), n = L.filter((t) => t.u).length, sizes = [...new Set(L.map((t) => t.size))].sort((a, b) => a - b), own = no || on ? [] : s.shelf(k), bar = blocked(p, k), name = on ? s.nm(k, p[k]) + (k === 'engine' && p.stage ? ', ' + STAGES[p.stage].name.toLowerCase() : k === 'turbo' ? `, ${pl(p.boost, 2)} bar` : k === 'sc' ? `, ${pl(p.psc, 2)} bar` : '') : no ? 'Najpierw załóż silnik' : bar ? 'Puste miejsce' : own.length ? 'Puste miejsce, na półce czeka:' : 'Puste miejsce, nic nie leży na półce';
      const state = bar ? `<small class="st">${bar}</small>` : !on ? '' : `<small class="st${n ? ' warn' : ''}">${n === L.length ? 'Wszystkie śruby wyjęte' : n ? `Odkręcone ${n} z ${L.length}` : `Dokręcone, ${screws(L.length)}`}, ${sizes.length > 1 ? 'klucze' : 'klucz'} ${list(sizes)}</small>`;
      const quick = (attr) => (mech ? `<button class="ghost" ${attr} data-quick="1"${!s.S.free && s.fee > s.db.money ? ' disabled' : ''}>Zleć${/take/.test(attr) ? ' wyjęcie' : ''}${s.S.free ? '' : ', ' + s.fee + '\u00a0zł'}</button>` : '');
      return `<article class="part slot${s.sel === k ? ' on' : ''}" id="s-${k}"><div><b>${SLOT[k]}</b><small>${name}</small>${state}</div>${bar ? '' : on && n === L.length ? `<button data-take="${k}">Wyjmij${k === 'engine' ? ' z osprzętem' : ''}</button>` : on ? quick(`data-take="${k}"`) : ''}${bar ? '' : own.map((q) => `<div class="act2"><button data-put="${q}">${k === 'tyre' ? 'Załóż koła:' : 'Włóż:'} ${s.label(q)}${this.vs(p, k, q)}</button>${quick(`data-put="${q}"`)}</div>${stateOf(q.split(':')[1])[0] < 100 ? `<button class="ghost" data-junk="mend" data-key="${q}">Napraw przed montażem</button>` : ''}`).join('')}${no ? '' : `<button class="ghost" data-g="${k}">${on ? 'Inne w sklepie' : 'Poszukaj w sklepie'}</button>`}</article>`;
    }).join('') + `<div class="btns"><button data-n="start"${why || u ? ' disabled' : ''}>Odpal silnik</button>${s.db.gun ? '' : `<button data-n="gun"${!s.S.free && GUN > s.db.money ? ' disabled' : ''}>Klucz udarowy, trzy razy szybciej${s.S.free ? '' : ', ' + GUN.toLocaleString('pl-PL').replace(/\s/g, '\u00a0') + '\u00a0zł'}</button>`}</div>`;
  }
  // co zmienia część z półki względem tego, co było w tym miejscu ostatnio
  vs(p, k, key) { const [, id, st] = key.split(':'); return this.diff(this.s.stat(p), this.s.stat(this.s.with(p, k, id, k === 'engine' ? +st : undefined))); }
  diff(a, b) { const L = [[b.hp - a.hp, 'KM', 0], [b.m - a.m, 'kg', 0], [b.t100 - a.t100, 's do 100', 1], [b.stop - a.stop, 'm hamowania', 1]].filter(([v, , n]) => Math.abs(v) >= (n ? 0.05 : 1)).map(([v, t, n]) => `${v > 0 ? '+' : '−'}${pl(Math.abs(v), n)}\u00a0${t}`); return L.length ? `<small>${L.join(', ')}</small>` : ''; }
  // efekt całej wizyty w garażu
  gain(p) { const w = this.s.was; if (!w || w.id !== p.id) return ''; const d = this.diff(w.st, this.s.stat(p)); return d ? `<p class="gain">Od wejścia do garażu: ${d}</p>` : ''; }
  // podpisy nad pustymi miejscami i nad częściami, które można już wyjąć
  tags(p) { return ZONES[this.G.zone].filter((k) => !blocked(p, k) && (has(p, k) ? this.of(k).length && this.of(k).every((t) => t.u) : k !== 'turbo' && k !== 'sc' && k !== 'intake' ? true : has(p, 'engine'))).map((k) => (has(p, k) ? `<button data-out="${k}" data-slot="${k}" class="rdy">${k === 'tyre' ? 'Zdejmij' : 'Wyjmij'} ${GEN[k]}</button>` : `<button data-slot="${k}" class="off" aria-pressed="${this.s.sel === k}">${SLOT[k]}: pusto</button>`)).join(''); }

  frame(dt) {
    const G = this.G, F = G.fr; if (!this.on || !F) return; const vis = G.ready;
    if (!this.t && this.drag && this.over >= 0) { const t = F[this.over]; if (t && t.size === this.s.wr && !!t.u === this.drag.u && vis) this.grab(this.over); } // klucz przeciągnięty na następną śrubę
    if (this.t) { const t = this.t; const id = this.s.p[t.kind], gun = !!this.s.db.gun; this.s.tools.turn(t, gun, t.kind, id); if (G.spin(t, dt, gun ? 3 : 1)) { this.t = null; this.s.tools.end({ ...t, off: !!t.u }, false, t.kind, id, gun); this.turned(t); if (!G.fr) return; } }
    const Q = F.map((t) => { const [x, y, ok] = G.screen(t); return { x, y, on: ok && vis && (!t.side || t.side === G.side) }; }), D = 38; for (let n = 0; n < 6; n++) for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) { const a = Q[i], b = Q[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d >= D) continue; if (d < 1) { dx = 1; dy = 0; d = 1; } const m = (D - d) / 2 / d; a.x -= dx * m; a.y -= dy * m; b.x += dx * m; b.y += dy * m; }
    const B = $('bolts').children; Q.forEach((q, i) => { const b = B[i]; if (!b) return; b.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-50%)`; b.style.visibility = q.on ? '' : 'hidden'; b.querySelector('.pr').style.strokeDashoffset = 100 - F[i].k * 100; });
  }
}
// rysunek klucza na półkę: im większy rozmiar, tym dłuższy
export const wrenchSvg = (w) => { const h = 26 + w * 1.05, r = 4 + w * 0.16; return `<svg viewBox="0 0 24 52" aria-hidden="true"><path d="M${12 - r * 0.42} ${50 - h + r * 1.7}V${50 - r}A${r * 0.9} ${r * 0.9} 0 1 0 ${12 + r * 0.42} ${50 - r}V${50 - h + r * 1.7}A${r} ${r} 0 0 0 ${12 + r * 0.75} ${50 - h}V${50 - h + r * 0.95}H${12 - r * 0.75}V${50 - h}A${r} ${r} 0 0 0 ${12 - r * 0.42} ${50 - h + r * 1.7}Z"/></svg>`; };
