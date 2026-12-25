// Złomowisko: wraki do przeszukania, targ o część, naprawa z kluczem dynamometrycznym i sprzedaż z magazynu.
import { KINDS, known, partKey, put, mounted, newProject } from '../auto/parts.js';
import { RARE, WEARS, usedId, stateOf } from '../auto/used.js';
import { RANKS, rankOf } from '../wyscig/jobs.js';
import { rng, clamp } from '../noise.js';
import { cash } from './shop.js';
import { plural } from './orders.js';

const $ = (i) => document.getElementById(i), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const HEAPS = [['Wrak z całym przodem', 'Silnik, doładowanie, zapłon', ['engine', 'engine', 'turbo', 'sc', 'intake', 'ecu', 'cool']], ['Wrak na boku', 'Skrzynia, sprzęgło, wydech', ['gearbox', 'gearbox', 'clutch', 'diff', 'exh']], ['Wrak na kołach', 'Zawieszenie, hamulce, opony', ['susp', 'brk', 'brk', 'tyre']]];
const TARP = ['Rajdówka pod plandeką', 'Tu trafiają się unikaty'], TOP = [6000, 9500, 14000, 27000], DIGS = [3, 3, 4, 5], ODDS = [0, 0.45, 0.55, 0.7];
export const SELL = 0.25, HOLD = 0.75, BOLTS = 4, TURN = 1.25;
export const UNIQUE = Object.entries(RARE).flatMap(([k, L]) => Object.keys(L).map((id) => [k, id]));
export const worth = (k, id) => Math.round(KINDS[k][id].cost * SELL / 50) * 50;
export const mendCost = (k, id) => { const [c, b] = stateOf(id); return Math.max(100, Math.round(KINDS[k][b].cost * 0.1 * (1 - c / 100) / 50) * 50); };

// ---------- plac ----------
export function makeHeap(seed, tier) {
  const R = rng(seed * 6151 + 7); R(); const pick = (a) => a[Math.min(a.length - 1, Math.floor(R() * a.length))], tarp = tier > 0 && R() < 0.16, t = tarp ? pick([0, 1, 2]) : seed % 3; let k, b; if (tarp && R() < ODDS[tier]) [k, b] = pick(UNIQUE);
  else { do k = pick(HEAPS[t][2]); while (!WEARS.includes(k)); const L = Object.entries(KINDS[k]).filter(([, v]) => v.cost >= 1300 && v.cost <= TOP[tier]).sort((x, y) => x[1].cost - y[1].cost).map((q) => q[0]); b = tarp ? L.at(-1) : pick(L); }
  const c = Math.round(clamp(28 + R() * 50 + tier * 4, 25, 92)), id = usedId(b, c); known(k, id); return { id: seed, t: tarp ? 3 : t, k, part: id, price: Math.max(100, Math.round(KINDS[k][b].cost * (0.08 + 0.16 * c / 100) / 50) * 50), open: false };
}
export function readYard(db) {
  const o = db.yard && typeof db.yard === 'object' ? db.yard : {}, tier = RANKS[rankOf(db.jobs.rep)].tier, good = (h) => h && Number.isFinite(h.id) && known(h.k, h.part) && Number.isFinite(h.price) && h.price >= 0 && h.t >= 0 && h.t < 4;
  const Y = (db.yard = { n: Number.isFinite(o.n) ? Math.max(1, o.n | 0) : (Date.now() % 80000) + 1, left: Number.isFinite(o.left) ? clamp(o.left | 0, 0, 5) : DIGS[tier], heaps: Array.isArray(o.heaps) ? o.heaps.filter(good).slice(0, 6) : [], seen: Array.isArray(o.seen) ? UNIQUE.map((u) => u[1]).filter((id) => o.seen.includes(id)) : [] }); if (!Array.isArray(o.heaps)) refill(Y, tier); return Y;
}
export function refill(Y, tier) { while (Y.heaps.length < 6) Y.heaps.push(makeHeap(Y.n++, tier)); }
// po przejeździe przyjeżdżają nowe wraki; trzy ostatnio odkryte części czekają dalej
export function deliverYard(db) { const Y = db.yard, tier = RANKS[rankOf(db.jobs.rep)].tier; Y.heaps = Y.heaps.filter((h) => h.open).slice(-3); Y.left = DIGS[tier]; refill(Y, tier); }

export class Junk {
  constructor(shop) { this.s = shop; this.h = null; this.fix = null; const B = $('gbody'); B.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-hold]'); if (b && !b.disabled) { e.preventDefault(); b.focus({ preventScroll: true }); this.grab(b); } }); B.addEventListener('keydown', (e) => { const b = e.target.closest?.('[data-hold]'); if (b && !b.disabled && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); if (!e.repeat) this.grab(b); } }); B.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-hold]')) e.preventDefault(); }); for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => this.letgo()); addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'Enter') this.letgo(); }); }
  get Y() { return this.s.db.yard; }
  brief() { const n = this.Y.left; return n ? `Możesz przeszukać jeszcze ${n} ${plural(n, 'wrak', 'wraki', 'wraków')}` : 'Nowe wraki po następnym przejeździe'; }
  tally() { const n = this.Y.seen.length; return n ? `${n} ${plural(n, 'unikat', 'unikaty', 'unikatów')} z ${UNIQUE.length}` : ''; }
  tab(p) {
    const s = this.s, Y = this.Y, free = s.S.free, got = Y.seen.length, card = (h) => {
      const [t, d] = h.t === 3 ? TARP : HEAPS[h.t]; if (!h.open) return `<article class="part heap${h.t === 3 ? ' tarp' : ''}"><div><b>${t}</b><small>${d}</small></div><button data-hold="${h.id}"${Y.left ? '' : ' disabled'}><i></i><span>${Y.left ? 'Przytrzymaj, żeby przeszukać' : 'Nie masz już czasu'}</span></button></article>`;
      known(h.k, h.part); const v = KINDS[h.k][h.part], c = free ? 0 : h.price, no = c > s.db.money, no2 = (h.k === 'turbo' || h.k === 'sc' || h.k === 'intake') && p.out.includes('engine'); return `<article class="part heap open"><div class="pic"><img alt="" data-pic="${h.k}:${h.part}"${s.pics.has(h.k + ':' + h.part) ? ` src="${s.pics.get(h.k + ':' + h.part)}"` : ''}></div><div><b>${esc(v.name)}</b><small>${v.as && RARE[h.k]?.[stateOf(h.part)[1]] ? '<b class="uni">Unikat, nie ma go w sklepie</b>' : `Nowa kosztuje ${cash(KINDS[h.k][stateOf(h.part)[1]].cost)}`}</small><small>${v.note}</small></div>${no2 ? '' : `<div class="vs">W twoim aucie, w tym stanie: ${s.bench.vs(p, h.k, partKey(h.k, h.part)).replace(/<\/?small>/g, '') || 'bez zmian'}</div>`}<div class="act2"><button class="main" data-junk="buy" data-id="${h.id}"${no ? ' disabled' : ''}>${no ? 'Brakuje ' + cash(c - s.db.money) : c ? 'Kup, ' + cash(c) : 'Zabierz'}</button><button class="ghost" data-junk="leave" data-id="${h.id}">Zostaw</button></div></article>`;
    };
    return `<p>${this.brief()}. Odkryte części czekają na ciebie, resztę placu wymienia każdy ukończony przejazd.</p><div class="heaps">${Y.heaps.map(card).join('')}</div><h3>Odnalezione unikaty: ${got} z ${UNIQUE.length}</h3><ul class="inv">${UNIQUE.map(([k, id]) => `<li><span>${Y.seen.includes(id) ? KINDS[k][id].name : 'Jeszcze nieznany'}<small>${{ engine: 'Silnik', turbo: 'Turbo', gearbox: 'Skrzynia', brk: 'Hamulce', susp: 'Zawieszenie', diff: 'Dyferencjał' }[k]}</small></span></li>`).join('')}</ul>${rankOf(this.s.db.jobs.rep) ? '' : '<p>Unikaty trafiają na plac, gdy warsztat ma wyższy stopień. Punkty dają zlecenia klientów.</p>'}`;
  }
  // wiersz w magazynie: stan, naprawa, sprzedaż; części klienta nie da się sprzedać
  row(key) {
    const s = this.s, [k, id, st] = key.split(':'), n = s.db.inv[key] || 0; if (!n) return ''; known(k, id); const j = s.db.jobs.act, held = j && mounted(newProject(j.base)).includes(key) && !mounted(s.orders.car()).includes(key), v = worth(k, id), used = stateOf(id)[0] < 100;
    return `${used ? `<button data-junk="mend" data-key="${key}">Napraw</button>` : ''}${held && n < 2 ? '<small>Część klienta</small>' : v && !s.S.free ? `<button data-junk="sell" data-key="${key}" aria-label="Sprzedaj: ${s.label(key)}, ${cash(v)}">Sprzedaj, ${cash(v)}</button>` : ''}`;
  }
  act(a, id, key) {
    const s = this.s, Y = this.Y, h = Y.heaps.find((q) => q.id === id), say = () => { s.keep(); s.draw(); };
    if (a === 'buy' && h?.open) { const c = s.S.free ? 0 : h.price; if (c > s.db.money) return; s.db.money -= c; const q = partKey(h.k, h.part); put(s.db.inv, q, 1); Y.heaps = Y.heaps.filter((o) => o !== h); if (c) s.tools.pay(); s.tools.part(h.k, 'off', h.part); say(); return this.open(q); }
    if (a === 'leave' && h) { Y.heaps = Y.heaps.filter((o) => o !== h); s.tools.play('scrap', 0.4, 0.8); return say(); }
    if (a === 'sell' && s.db.inv[key] > 0) { const [k, b] = key.split(':'); if (!this.row(key).includes('data-junk="sell"')) return; put(s.db.inv, key, -1); s.db.money += worth(k, b); s.tools.part(k, 'grab', b); s.tools.pay(); say(); return s.toast(`Sprzedane za ${cash(worth(k, b))}`, 'good', 1600); }
    if (a === 'mend') return this.open(key); if (a === 'pay') { const F = this.fix, c = s.S.free || !F ? 0 : mendCost(F.k, F.id); if (!this.there || F.n >= 0 || c > s.db.money) return; s.db.money -= c; if (c) s.tools.pay(); s.tools.part(F.k, 'off', F.id); s.keep(); F.n = 0; F.q = []; this.zone(); s.draw(); $('gbody').scrollTop = 0; return; }
    if (a === 'again') { this.fix.n = -1; return s.draw(); } if (a === 'fit') { const [k] = this.fix.key.split(':'); s.kind = k; s.G.bench = false; return s.buy(this.fix.id, false); }
  }
  // car: część siedzi w tym aucie i zostaje w nim na czas naprawy
  open(key, car = null) { const [k, id] = key.split(':'); this.fix = { key, k, id, n: -1, q: [], back: ['store', 'bench', 'fix'].includes(this.s.tab) ? this.s.tab : 'junk', car }; this.s.nav('mend'); this.s.back = this.fix.back; this.s.draw(); }

  // ---------- naprawa: cztery śruby, każdą puszczasz w zielonym polu ----------
  zone() { const F = this.fix; F.at = 0.5 + Math.random() * 0.34; F.w = 0.075; F.a = 0; }
  get there() { const F = this.fix, s = this.s; return !!F && (F.car ? s.p.id === F.car && s.p[F.k] === F.id : s.db.inv[F.key] > 0); }
  score(a) { const F = this.fix, d = Math.abs(a - F.at); return a >= 1 ? 0.1 : d < F.w * 0.4 ? 1 : d < F.w ? 0.9 : d < F.w * 2.2 ? 0.55 : 0.2; }
  mendTab(p) {
    const s = this.s, F = this.fix; if (!this.there) return '<p>Ta część już stąd zniknęła.</p>'; known(F.k, F.id); const [c, b] = stateOf(F.id), v = KINDS[F.k][F.id], cost = s.S.free ? 0 : mendCost(F.k, F.id), poor = cost > s.db.money;
    const pt = (a, r) => { const t = Math.PI * (1.15 - 1.3 * a); return `${(100 + Math.cos(t) * r).toFixed(1)} ${(100 - Math.sin(t) * r).toFixed(1)}`; }, arc = (x, y, cl) => `<path class="${cl}" d="M${pt(x, 80)}A80 80 0 ${(y - x) * 1.3 > 1 ? 1 : 0} 1 ${pt(y, 80)}"/>`;
    const pic = `<div class="pic"><img alt="" data-pic="${F.k}:${F.id}"${s.pics.has(F.k + ':' + F.id) ? ` src="${s.pics.get(F.k + ':' + F.id)}"` : ''}></div>`, head = `<div><b>${esc(KINDS[F.k][b].name)}</b><small>${c < 100 ? `Stan ${c}%` : 'Jak nowa'}</small><div class="cond"><i style="width:${c}%"></i></div>${F.n >= 0 ? '' : `<small>${v.note}</small>`}</div>`;
    if (F.n >= 0) return `<article class="part mend">${head}<svg id="dial" viewBox="8 12 184 134" role="img" aria-label="Klucz dynamometryczny">${arc(0, 1, 'bg')}${arc(F.at - F.w, F.at + F.w, 'ok')}<path id="ndl" d="M100 100L100 34" transform="rotate(-117 100 100)"/><circle cx="100" cy="100" r="7"/></svg><p class="say" role="status">${F.say || 'Trzymaj i puść w zielonym polu'}</p><div class="dots">${Array.from({ length: BOLTS }, (_, i) => `<i class="${F.q[i] === undefined ? '' : F.q[i] >= 0.9 ? 'g' : F.q[i] > 0.5 ? 'm' : 'b'}"></i>`).join('')}</div><button class="main" data-hold="turn">Dokręcaj śrubę ${F.n + 1} z ${BOLTS}</button></article>`;
    const vs = s.bench.vs(p, F.k, F.key), blockedFit = ['turbo', 'sc', 'intake'].includes(F.k) && p.out.includes('engine'); const fix = `${c < 100 ? `<p>Rozbierzesz ją, wymienisz zużyte elementy i skręcisz z powrotem. Im celniej dokręcisz cztery śruby, tym bliżej będzie nowej.</p><button class="main" data-junk="pay"${poor ? ' disabled' : ''}>${poor ? 'Brakuje ' + cash(cost - s.db.money) : cost ? 'Napraw, części za ' + cash(cost) : 'Napraw'}</button>` : ''}`, fit = F.car ? (F.got ? `<button class="main" data-g="${F.back}">Gotowe</button>` : '') : `<button${F.got ? ' class="main"' : ''} data-junk="fit"${blockedFit ? ' disabled' : ''}>${blockedFit ? 'Najpierw załóż silnik' : 'Montuj w aucie'}${vs || ''}</button>`; return `<article class="part mend">${pic}${head}${F.got ? `<p class="gain">Stan ${F.got[0]}% → ${F.got[1]}%</p>` : ''}${F.got ? fit + fix.replace(' class="main"', '') : fix + fit}</article>`;
  }
  grab(b) { const k = b.dataset.hold; this.h = { k, b, t: 0 }; this.s.snd.unlock(); if (k === 'turn') { this.fix.a = 0; this.s.tools.play('creak', 0.5); } else this.s.tools.play('scrap', 0.5); }
  letgo() { const h = this.h; this.h = null; if (!h) return; if (h.k === 'turn') { if (this.fix.a > 0.08) this.tight(this.fix.a); else this.needle(0); } else if (h.b.isConnected) h.b.firstElementChild.style.width = 0; }
  needle(a) { $('ndl')?.setAttribute('transform', `rotate(${(-117 + 234 * a).toFixed(1)} 100 100)`); }
  tight(a) {
    const F = this.fix, s = this.s, q = this.score(a); this.h = null; F.q.push(q); F.n++; F.say = a >= 1 ? 'Przekręcona, gwint ucierpiał' : q === 1 ? 'Idealnie' : q >= 0.9 ? 'Dobrze siedzi' : a < F.at ? 'Za lekko' : 'Za mocno'; s.tools.play(q >= 0.9 ? 'seat' : 'crack', 0.8); if (q === 1) s.snd.tone(880, 0.16, 0.12, 'triangle');
    if (F.n < BOLTS) this.zone(); else { s.tools.part(F.k, 'on', F.id); const [c, b] = stateOf(F.id), m = F.q.reduce((x, y) => x + y, 0) / BOLTS, c1 = Math.min(100, Math.round(c + (100 - c) * m)), id = usedId(b, c1), [k, , st] = F.key.split(':'), key = partKey(k, id, st || 0); known(k, id); if (F.car) s.p = { ...s.p, [k]: id }; else { put(s.db.inv, F.key, -1); put(s.db.inv, key, 1); } s.keep(); this.fix = { ...F, key, id, n: -1, q: [], say: '', got: [c, stateOf(id)[0]] }; s.snd.tone(660, 0.12, 0.14, 'triangle'); s.snd.tone(990, 0.3, 0.14, 'triangle', undefined, 0.1); }
    s.draw(); $('gbody').querySelector('[data-hold=turn],[data-junk]')?.focus({ preventScroll: true });
  }
  frame(dt) {
    const h = this.h, s = this.s; if (!h) return; if (!h.b.isConnected) { this.h = null; return; } h.t += dt; if (h.k === 'turn') { const F = this.fix, n = Math.floor(F.a * 16); F.a = Math.min(1, (h.t / TURN) ** 1.25); if (Math.floor(F.a * 16) !== n) s.tools.play('tick', 0.2 + F.a * 0.3, 0.9 + F.a * 0.3); this.needle(F.a); if (F.a >= 1) this.tight(1); return; }
    if (Math.floor(h.t * 5) !== Math.floor((h.t - dt) * 5)) s.tools.play('scrap', 0.3 + 0.2 * h.t / HOLD, 0.9); h.b.firstElementChild.style.width = `${Math.min(100, h.t / HOLD * 100)}%`; if (h.t < HOLD) return; this.h = null; this.dig(+h.k);
  }
  dig(id) {
    const s = this.s, Y = this.Y, i = Y.heaps.findIndex((q) => q.id === id), h = Y.heaps[i]; if (!h || h.open || !Y.left) return; Y.left--; h.open = true; const b = stateOf(h.part)[1], uni = !!RARE[h.k]?.[b]; if (uni && !Y.seen.includes(b)) Y.seen.push(b); s.keep(); s.tools.part(h.k, 'off', h.part); if (uni) [659, 880, 1175].forEach((f, n) => s.snd.tone(f, 0.25, 0.14, 'triangle', undefined, n * 0.1)); s.draw(); if (uni) s.toast(`Unikat: ${KINDS[h.k][b].name}`, 'good', 3000); $('gbody').querySelector(`[data-junk=buy][data-id="${id}"]`)?.focus({ preventScroll: true });
  }
}
