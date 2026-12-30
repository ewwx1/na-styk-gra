// Do naprawy: uszkodzenia po jeździe, zużyte części i niedokończone roboty w jednym spisie, ze znacznikami na aucie.
import { KINDS, ZONES, has, zoneOf } from '../auto/parts.js';
import { PARTS, PATCH, broken, price, worst } from '../auto/damage.js';
import { WEARS, stateOf } from '../auto/used.js';
import { over } from '../wyscig/cup.js';
import { cash } from './shop.js';
import { SLOT } from './bench.js';
import { plural } from './orders.js';

const $ = (i) => document.getElementById(i), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAME = { ...SLOT, tyre: 'Opony', cool: 'Chłodzenie', clutch: 'Sprzęgło', diff: 'Dyferencjał' }, FINE = 85; // od tego stanu część nie woła o naprawę
// z której strony najlepiej widać usterkę; reszta wynika z położenia
const VIEW = { rad: 'front', cool: 'front', eng: 'bay', gear: 'under', clutch: 'under', diff: 'under' };

export class Faults {
  constructor(shop) { this.s = shop; this.sel = null; }
  // w pucharze liczy się stan z pucharu, a naprawia go tylko serwis między odcinkami
  cup(p) { const C = this.s.db.cup; return this.s.S.mode === 'cup' && C && !C.stock && C.dmg && C.car === p.id && !over(C) ? C : null; }
  dmg(p = this.s.p) { return this.cup(p)?.dmg || this.s.modes().damage(p.id); }
  // najpierw to, co nie pozwala wyjechać, potem uszkodzenia od najgorszych, na końcu zużycie
  list(p = this.s.p) {
    const d = this.dmg(p), todo = [...p.out.map((k) => ({ key: 't:' + k, k, type: 'todo', name: NAME[k], tag: 'brak', text: 'Puste miejsce, auto nie wyjedzie', hard: true })), ...p.free.map((k) => ({ key: 't:' + k, k, type: 'todo', name: NAME[k], tag: 'luźne', text: 'Niedokręcone śruby, auto nie wyjedzie', hard: true }))];
    const hurt = broken(d).sort((a, b) => d[b] - d[a]).map((k) => ({ key: 'd:' + k, k, type: 'dmg', name: PARTS[k].name, tag: `−${Math.round(d[k] * 100)}%`, text: PARTS[k].bad, left: 1 - d[k], hard: d[k] > 0.5, cost: price(d, k) }));
    const old = WEARS.filter((k) => has(p, k) && KINDS[k][p[k]]).map((k) => [k, ...stateOf(String(p[k]))]).filter(([, c]) => c < 100).sort((a, b) => a[1] - b[1]).map(([k, c, b]) => ({ key: 'w:' + k, k, type: 'worn', name: NAME[k], tag: `stan ${c}%`, text: `${KINDS[k][b].name}, zużyte`, left: c / 100, hard: c < 50, fine: c >= FINE }));
    return [...todo, ...hurt, ...old];
  }
  need(p) { return this.list(p).filter((f) => !f.fine); }
  brief(p) { const L = this.need(p), n = L.length; return n ? `${n} ${plural(n, 'rzecz', 'rzeczy', 'rzeczy')}: ${[...new Set(L.map((f) => f.name.toLowerCase()))].slice(0, 3).join(', ')}${n > 3 ? ' i inne' : ''}` : 'Wszystko sprawne'; }

  tab(p) {
    const s = this.s, L = this.list(p), H = L.filter((f) => f.type === 'dmg'), C = this.cup(p), free = s.S.free, all = H.reduce((a, f) => a + f.cost, 0), on = s.S.marks !== false, shelf = Object.keys(s.db.inv).filter((q) => s.db.inv[q] > 0 && stateOf(q.split(':')[1])[0] < 100).length;
    const act = (f) => {
      if (f.type === 'todo') return `<button data-fz="${f.k}">Dokończ w warsztacie</button>`;
      if (f.type === 'worn') return zoneOf(f.k) ? `<button data-fz="${f.k}">Wyjmij w warsztacie</button>` : `<button data-fw="${f.k}">Napraw w aucie</button>`;
      if (C) return ''; const no = !free && f.cost > s.db.money; return `<button data-fd="${f.k}"${no ? ' disabled' : ''}>${no ? 'Brakuje ' + cash(f.cost - s.db.money) : free ? 'Napraw' : 'Napraw, ' + cash(f.cost)}</button>`;
    };
    const card = (f) => `<article class="part flw${f.hard ? ' hard' : ''}${this.sel === f.key ? ' on' : ''}" id="f-${f.key.replace(':', '-')}"><button class="see" data-flaw="${f.key}" aria-pressed="${this.sel === f.key}" aria-label="Pokaż na aucie: ${f.name}"><span><b>${f.name}</b><small>${esc(f.text)}</small></span><em>${f.tag}</em></button>${f.left === undefined ? '' : `<div class="cond"><i style="width:${Math.round(f.left * 100)}%"></i></div>`}${act(f)}</article>`;
    return `<div class="set"><button data-n="marks" aria-pressed="${on}"><span><b>Znaczniki na aucie</b><small>Widać je tu i na ekranie głównym garażu</small></span><i class="tgl"></i></button></div>${C ? `<p>Trwa puchar, więc uszkodzenia naprawia serwis między odcinkami.</p>` : ''}${L.length ? '' : '<p>Auto jest sprawne. Uszkodzenia po jeździe i zużyte części pojawią się tutaj.</p>'}${L.map(card).join('')}${H.length && !C ? `<div class="btns main">${H.length > 1 ? `<button data-fd="all"${!free && all > s.db.money ? ' disabled' : ''}>${!free && all > s.db.money ? 'Na całość brakuje ' + cash(all - s.db.money) : `Napraw uszkodzenia${free ? '' : ', ' + cash(all)}`}</button>` : ''}${worst(this.dmg(p)) > PATCH && !free ? '<button data-fd="patch">Prowizorka za darmo</button>' : ''}</div>` : ''}${shelf ? `<div class="set"><button data-g="store"><span><b>Zużyte części w magazynie</b><small>Do naprawy albo na sprzedaż: ${shelf}</small></span></button></div>` : ''}`;
  }
  click(q) {
    const s = this.s, G = s.G, fz = q('fz'), fw = q('fw'), fd = q('fd'), fl = q('flaw'); if (G.job) return true;
    if (fl) { s.tools.play('knob', 0.4); this.show(this.sel === fl ? null : fl); return true; }
    if (fz) { const z = zoneOf(fz); G.zone = z; s.nav('bench'); s.pick(fz); return true; }
    if (fw) { s.junk.open(`${fw}:${s.p[fw]}`, s.p.id); return true; }
    if (fd) { s.modes().heal(fd); this.sel = null; G.setCar(s.p); G.rest(); s.draw(); s.toast(fd === 'patch' ? 'Prowizorka trzyma, reszta czeka na serwis' : this.need().length ? 'Naprawione' : 'Auto jest sprawne', 'good', 1800); return true; }
    return false;
  }
  // kamera podchodzi do usterki, a drugi raz wraca do całego auta
  show(key) {
    const s = this.s, G = s.G; if (s.tab !== 'fix') s.nav('fix'); const f = this.list().find((q) => q.key === key); this.sel = f ? key : null; G.rest();
    if (f) { const v = this.view(f); G.peek(v, f.k !== 'body'); } s.draw(); if (f) { const e = $('f-' + key.replace(':', '-')); e?.scrollIntoView({ block: 'nearest' }); e?.querySelector('button')?.focus({ preventScroll: true }); }
  }
  view(f) { const k = f.k; if (VIEW[k]) return VIEW[k]; const z = zoneOf(k); return z && z !== 'wheels' ? z : this.side(f) < 0 ? 'right' : 'left'; }
  side(f) { const d = this.dmg(); return f.type !== 'dmg' ? 1 : f.k === 'wheel' ? (d.at % 2 ? -1 : 1) : d.side || 1; }
  // miejsce usterki: [punkt, czy w układzie auta zamiast nadwozia]
  at(f) {
    const G = this.s.G, C = G.car, S = C.S, dy = C.dy, k = f.k, n = this.side(f);
    if (k === 'rad' || k === 'cool') return [[k === 'cool' ? -0.3 : 0, 0.55 + dy, S.nose]]; if (k === 'eng') return [G.slot('engine')]; if (k === 'gear') return [G.slot('gearbox')]; if (k === 'clutch') { const p = G.slot('gearbox'); return [[p[0], p[1], p[2] + 0.12]]; }
    if (k === 'diff') return [[0, G.spec.wheelR - G.spec.h, C.zr]]; if (k === 'body') return [[n * G.spec.bodyW / 2, 0.72 + dy, -0.2]];
    if (k === 'wheel') return [C.wheels[this.dmg().at].home, true]; if (f.type === 'dmg') { const h = C.wheels[n < 0 ? 1 : 0].home; return [[h[0], h[1] + 0.36, h[2]], true]; }
    if (ZONES.wheels.includes(k)) { const h = C.wheels[0].home; return [[h[0], h[1] + { tyre: -0.2, brk: 0.1, susp: 0.4 }[k], h[2]], true]; } return [G.slot(k)];
  }

  // ---------- znaczniki na obrazie ----------
  get on() { const s = this.s; return (s.tab === 'home' || s.tab === 'fix') && s.S.marks !== false && !s.G.sit; }
  tags() {
    const L = (this.pins = this.need()); const r = $('garage').getBoundingClientRect(), tall = r.width > innerWidth * 0.9; this.box = tall ? [8, 8, innerWidth - 8, r.top - 8] : [r.right + 8, 8, innerWidth - 8, innerHeight - 8];
    return L.map((f) => `<button class="flaw${f.hard ? ' hard' : ''}" data-flaw="${f.key}" aria-pressed="${this.sel === f.key}">${f.name}<span>${f.tag}</span></button>`).join('') + L.map((f) => `<i class="pin${f.hard ? ' hard' : ''}${this.sel === f.key ? ' on' : ''}"></i>`).join('');
  }
  frame() {
    const G = this.s.G, L = this.pins, B = $('tags').children; if (!L || !G.car || B.length !== L.length * 2) return; const [x0, y0, x1, y1] = this.box, c = G.cam.position, mid = Math.hypot(c.x, c.z);
    const Q = L.map((f, i) => { const [p, raw] = this.at(f), [x, y, ok] = G.screen({ p, raw }), far = G.v.set(...p) && (raw ? G.car.root : G.car.chassis).localToWorld(G.v) && Math.hypot(G.v.x - c.x, G.v.z - c.z) > mid + 0.35, b = B[i]; const w = (b._w ||= b.offsetWidth) / 2; return { i, x, y, far, w, on: ok && x > x0 && x < x1 && y > y0 && y < y1, lx: Math.min(x1 - w, Math.max(x0 + w, x)), ly: Math.max(y0 + 18, y - 44) }; });
    // podpisy stają jeden nad drugim, gdy zachodzą na siebie
    const done = []; for (const q of [...Q].sort((a, b) => b.ly - a.ly)) { if (!q.on) continue; for (let n = 0; n < 12; n++) { const h = done.find((o) => Math.abs(o.lx - q.lx) < o.w + q.w + 6 && Math.abs(o.ly - q.ly) < 40); if (!h) break; q.ly = h.ly - 40; } done.push(q); }
    for (const q of Q) { const b = B[q.i], i = B[q.i + L.length], vis = q.on && q.ly > y0 ? '' : 'hidden'; b.style.transform = `translate(${q.lx.toFixed(1)}px,${q.ly.toFixed(1)}px) translate(-50%,-50%)`; i.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; i.style.setProperty('--stem', `${Math.max(0, q.y - q.ly - 18).toFixed(0)}px`); b.style.visibility = i.style.visibility = vis; b.classList.toggle('far', q.far); i.classList.toggle('far', q.far); }
  }
}
