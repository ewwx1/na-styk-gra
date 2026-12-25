// Zlecenia klientów: cudze auto na podnośniku, warunek techniczny, jazda próbna, zapłata i reputacja warsztatu. Bez grafiki.
// Warunek powstaje z prawdziwego składu: gra losuje przeróbki, liczy osiągi i lekko je luzuje. Dlatego każde zlecenie da się zrobić, a zapłata zawsze pokrywa części z tego składu.
import { rng } from '../noise.js';
import { BASES, KINDS, newProject, normalize, stats, mounted, partKey, put, settle, known, lacks, boostMax, SCS, TURBOS } from '../auto/parts.js';
import { broken, price } from '../auto/damage.js';
import { REF, pays } from './cup.js';

export const CLIENT = 'klient', isClient = (p) => String(p?.id).startsWith(CLIENT + '-');
// stopnie warsztatu: ile punktów, jaki poziom zleceń i prezent za wejście
export const RANKS = [
  { name: 'Szopa za domem', at: 0, tier: 0 },
  { name: 'Garaż z kanałem', at: 3, tier: 1, gift: 'gun', text: 'klucz udarowy' },
  { name: 'Warsztat z szyldem', at: 9, tier: 2, gift: 'turbo:t2', text: 'średnia turbina' },
  { name: 'Serwis rajdowy', at: 20, tier: 3, gift: 'gearbox:g6', text: 'sekwencyjna skrzynia' },
  { name: 'Stajnia fabryczna', at: 36, tier: 3, gift: 'engine:v12:0', text: 'silnik V12' },
];
export const LABOUR = [2000, 3000, 4600, 7000], EXTRA = 0.35, GUN_CASH = 2400;
// ile czasu wolno jechać względem czasu odniesienia odcinka
export const SLACK = [1.3, 1.2, 1.12, 1.05];
const MAPS = [['bory', 'gran'], ['bory', 'gran', 'bory2'], ['bory', 'gran', 'bory2', 'kamionka', 'wydmy'], ['bory', 'bory2', 'kamionka', 'wydmy', 'przelecz2']];
const WHO = ['Halina z piekarni', 'Marek z tartaku', 'Leśniczy Wrona', 'Doktor Pawlik', 'Sołtys Gaj', 'Zuza z radia', 'Pan Edek', 'Kasia z poczty', 'Ksiądz Bielak', 'Profesor Lis', 'Weterynarz Sroka', 'Bracia Kos'];
const UP = {
  hp: [['stage', 1], ['stage', 2], ['ecu', 'c1'], ['ecu', 'c2'], ['exh', 'e1'], ['exh', 'e2'], ['intake', 'i1'], ['intake', 'i2'], ['sc', 'roots'], ['turbo', 't1'], ['turbo', 't2'], ['engine', 'r6'], ['engine', 'r6m'], ['engine', 'v8']],
  m: [['light', 'l1'], ['light', 'l2'], ['exh', 'e2'], ['exh', 'e3'], ['engine', 'r4m']],
  stop: [['brk', 'b1'], ['brk', 'b2'], ['light', 'l1'], ['brk', 'b3']],
};
const SAY = {
  fix: ['Kuzyn rozebrał i wyjechał za granicę. Części leżą w pudłach.', 'Miało być na weekend. To było w marcu.', 'Poprzedni mechanik oddał mi auto w kawałkach.'],
  hp: ['Na podjeździe wyprzedza mnie autobus.', 'Sąsiad kupił mocniejsze. Tak być nie może.', 'Ma wciskać w fotel, reszta nieważna.'],
  m: ['Czuć w nim każdy kilogram. Coś musi wylecieć.', 'Lekkie auto skręca samo, tak mówił ojciec.', 'Wożę powietrze i wygłuszenie. Po co?'],
  stop: ['Ostatnio zatrzymał mnie dopiero żywopłot.', 'Lubię hamować późno. Auto nie nadąża.', 'Przed moim domem jest nawrót. I staw.'],
  mix: ['Startuję w niedzielę. Ma być mocne i lekkie.', 'Chcę wygrać z Krukiem. Raz wystarczy.', 'Pieniądze są, brakuje sekund.'],
};
const pick = (R, a) => a[Math.min(a.length - 1, Math.floor(R() * a.length))], near = (v, s) => Math.round(v / s) * s;
export const rankOf = (rep) => RANKS.reduce((a, r, i) => (rep >= r.at ? i : a), 0);

// montaż jednej przeróbki; ciśnienie idzie na tyle, ile zniesie silnik
export function fitted(p, [k, id]) {
  const q = { ...p, [k]: id }; if (k === 'engine') q.stage = 0; if (k === 'turbo') q.boost = TURBOS[id].max; if (k === 'sc') q.psc = SCS[id].max; const n = normalize(q); return n.turbo === 'none' ? n : normalize({ ...n, boost: k === 'stage' || k === 'turbo' ? boostMax(n) : n.boost });
}
const costOf = ([k, id]) => KINDS[k][id].cost;
// losuje n różnych działów, które naprawdę poprawiają szukaną wartość i mieszczą się w skrzyni
function upgrade(R, p, by, n, max, busy = []) {
  let q = p, cost = 0; const used = []; for (let tries = 0; used.length < n && tries < 24; tries++) {
    const u = pick(R, UP[by]); if (busy.includes(u[0]) || used.some((v) => v[0] === u[0]) || q[u[0]] === u[1] || cost + costOf(u) > max) continue; const a = stats(q), t = fitted(q, u), b = stats(t); if (b.slip || (by === 'hp' ? b.hp < a.hp + 5 : by === 'm' ? b.m > a.m - 4 : b.stop > a.stop - 0.4)) continue; q = t; cost += costOf(u); used.push(u);
  } return { p: q, cost, used };
}
const FIXES = [['tyre', 'brk'], ['exh'], ['ecu', 'intake'], ['drive', 'gearbox'], ['tyre', 'brk', 'susp'], ['exh', 'drive']];
const TITLE = { fix: 'Auto w kawałkach', hp: 'Więcej mocy', m: 'Mniej kilogramów', stop: 'Krótsze hamowanie', mix: 'Auto na zawody' };
export function makeJob(seed, tier, kind) {
  const R = rng(seed * 7919 + 13); R(); const base = pick(R, Object.keys(BASES)), stock = newProject(base, `${CLIENT}-${seed}`), map = pick(R, MAPS[tier]), j = { id: seed, tier, kind, base, map, who: pick(R, WHO), say: pick(R, SAY[kind]), goal: {}, out: [], liv: Math.floor(R() * 3), rep: tier + 1 }; let cost = 0;
  if (kind === 'fix') j.out = tier === 0 ? pick(R, FIXES.slice(0, 3)) : pick(R, FIXES.slice(3));
  else {
    const max = [3500, 7500, 13000, 24000][tier], n = 1 + Math.floor(R() * (tier + 1)); let q = stock; const busy = []; for (const by of kind === 'mix' ? ['hp', 'm'] : [kind]) { const u = upgrade(R, q, by, kind === 'mix' ? 2 : Math.min(3, n), max / (kind === 'mix' ? 2 : 1), busy); busy.push(...u.used.map((v) => v[0]), 'engine', 'stage'); q = u.p; cost += u.cost; } j.sol = q; const s = stats(q), o = stats(stock);
    if (kind === 'hp' || kind === 'mix') j.goal.hp = Math.max(o.hp + 4, near(o.hp + (s.hp - o.hp) * 0.94, 1)); if (kind === 'm' || kind === 'mix') j.goal.m = s.m + Math.max(1, Math.round(Math.max(0, o.m - s.m) * 0.08)); if (kind === 'stop') j.goal.stop = Math.ceil(s.stop * 10 + 1) / 10;
    if (!cost || !met(j, q, s) || Object.entries(j.goal).every(([k, v]) => (k === 'hp' ? o.hp >= v : o[k] <= v))) return makeJob(seed + 7001, tier, 'fix');
  }
  // jazda próbna: czas albo czysty przejazd, a premia za ryzyko przy słupkach
  j.test = R() < 0.65 || tier > 1 ? { t: Math.round(REF[map] * SLACK[tier]) } : { clean: 2 - tier }; j.extra = [2, 3, 4, 5][tier];
  const work = LABOUR[tier] * pays(map); j.pay = near(cost + work, 100); if (tier && R() < 0.4) { const L = Object.entries(KINDS).filter(([k]) => k !== 'stage').flatMap(([k, K]) => Object.keys(K).filter((id) => K[id].cost > work * 0.45 && K[id].cost < work * 1.2 && id !== stock[k]).map((id) => partKey(k, id))); if (L.length) { j.part = pick(R, L); j.pay = near(cost + work * 0.55, 100); } }
  return j;
}
export const title = (j) => TITLE[j.kind];

// ---------- zapis ----------
export function readJobs(db) {
  const o = db.jobs && typeof db.jobs === 'object' ? db.jobs : {}, num = (v) => (Number.isFinite(+v) ? Math.max(0, +v | 0) : 0), good = (j) => j && Object.hasOwn(BASES, j.base) && Object.hasOwn(REF, j.map) && SAY[j.kind] && j.goal && j.test && Number.isFinite(j.pay) && Array.isArray(j.out);
  const J = (db.jobs = { rep: num(o.rep), done: num(o.done), n: num(o.n) || (Date.now() % 90000) + 1, swap: o.swap === 0 ? 0 : 1, list: Array.isArray(o.list) ? o.list.filter(good).slice(0, 3) : [], act: good(o.act) ? o.act : null });
  if (J.act && !db.projects.some((p) => p.id === carId(J.act))) J.act = null; db.projects = db.projects.filter((p) => !isClient(p) || (J.act && p.id === carId(J.act))); fill(J); return J;
}
export const carId = (j) => `${CLIENT}-${j.id}`;
// zawsze trzy oferty: najwyższy dostępny poziom, jedna łatwiejsza i jedna do samego skręcania
export function fill(J) {
  const top = RANKS[rankOf(J.rep)].tier; while (J.list.length < 3) {
    const seed = J.n++, has = J.list.map((j) => j.kind); let kind = !has.includes('fix') ? 'fix' : pick(rng(seed), ['hp', 'm', 'stop', ...(top > 1 ? ['mix', 'mix'] : ['hp'])].filter((k) => !has.includes(k))); const tier = kind === 'fix' ? Math.min(1, top) : kind === 'mix' ? top : J.list.some((j) => j.kind !== 'fix' && j.tier === top) ? Math.max(0, top - 1) : top; J.list.push(makeJob(seed, tier, kind));
  } return J;
}
// raz na przejazd można podziękować jednemu klientowi
export function swap(J, id) { const i = J.list.findIndex((j) => j.id === id); if (i < 0 || !J.swap) return false; J.swap = 0; J.list.splice(i, 1); fill(J); return true; }
// przyjęcie: auto klienta dołącza do projektów, a wyjęte części leżą na półce
export function accept(J, db, id, own) {
  const j = J.list.find((q) => q.id === id); if (!j || J.act) return null; J.list = J.list.filter((q) => q !== j); delete j.sol; J.act = { ...j, own, ok: false, best: false, tries: 0 };
  const p = normalize({ ...newProject(j.base, carId(j), BASES[j.base].short + ' klienta'), liv: j.liv, out: j.out }); const full = mounted({ ...p, out: [] }); for (const k of full) if (!mounted(p).includes(k)) put(db.inv, k, 1); db.projects.push(p); fill(J); return p;
}
// warunki techniczne: lista [opis, spełnione, teraz]
export function checks(j, p, s = stats(p)) {
  const L = [], pl = (v) => v.toFixed(1).replace('.', ','), ready = !lacks(p) && !p.free.length; if (j.kind === 'fix') L.push(['Auto złożone i dokręcone', ready, '']); if (j.goal.hp) L.push([`Co najmniej ${j.goal.hp} KM`, s.hp >= j.goal.hp, `${s.hp} KM`]); if (j.goal.m) L.push([`Najwyżej ${j.goal.m} kg`, s.m <= j.goal.m, `${s.m} kg`]); if (j.goal.stop) L.push([`Hamowanie do ${pl(j.goal.stop)} m`, s.stop <= j.goal.stop + 1e-6, `${pl(s.stop)} m`]); if (j.kind !== 'fix' && !ready) L.push(['Auto złożone i dokręcone', false, '']); return L;
}
export const met = (j, p, s) => checks(j, p, s).every((c) => c[1]);
// jazda próbna: zalicza się tylko na wskazanym odcinku i w aucie, które spełnia warunki
export function drive(j, p, map, r, t) {
  if (map !== j.map) return null; const tech = met(j, p), run = j.test.t ? t <= j.test.t : r.hits + r.misses + r.resets <= j.test.clean, extra = r.closes >= j.extra; j.tries++; if (tech && run) { j.ok = true; if (extra) j.best = true; } return { tech, run, extra };
}
export const bill = (d) => broken(d).reduce((a, k) => a + price(d, k), 0);
export const wage = (j, d) => ({ pay: j.pay, extra: j.best ? near(j.pay * EXTRA, 100) : 0, harm: Math.min(j.pay, bill(d)) });
const drop = (J, db) => { const j = J.act; db.projects = db.projects.filter((p) => p.id !== carId(j)); if (db.dmg) delete db.dmg[carId(j)]; J.act = null; return j; };
export function deliver(J, db, d) {
  const j = J.act, p = j && db.projects.find((q) => q.id === carId(j)); if (!p || !j.ok || !met(j, p)) return null; const w = wage(j, d), sum = w.pay + w.extra - w.harm, r0 = rankOf(J.rep); drop(J, db); db.money += sum; if (j.part && known(...j.part.split(':'))) put(db.inv, j.part, 1);
  J.rep += j.rep + (j.best ? 1 : 0); J.done++; J.swap = 1; const r1 = rankOf(J.rep), gifts = RANKS.slice(r0 + 1, r1 + 1); for (const g of gifts) if (g.gift === 'gun') { if (db.gun) db.money += GUN_CASH; db.gun = 1; } else put(db.inv, g.gift, 1);
  if (r1 > r0) J.list = J.list.filter((q) => q.tier >= RANKS[r1].tier - 1); fill(J); return { j, ...w, sum, rep: j.rep + (j.best ? 1 : 0), up: r1 > r0 ? RANKS[r1] : null, gifts };
}
// Rezygnacja: klient zabiera auto w stanie, w jakim przyjechało. Części gracza wracają na półkę, reputacja spada o punkt (nie niżej niż próg stopnia), a za zgubione części klienta trzeba zapłacić.
export function quitCost(J, db) {
  const j = J.act, p = db.projects.find((q) => q.id === carId(j)), was = newProject(j.base, p.id), cur = { ...p, stage: p.engine === was.engine ? was.stage : p.stage }, inv = { ...db.inv }; settle(inv, cur, was); const have = { ...db.inv }; for (const k of mounted(cur)) put(have, k, 1); let miss = 0; for (const k of mounted(was)) { if (!have[k]) { const [a, b] = k.split(':'); miss += KINDS[a][b].cost; } else put(have, k, -1); } return { miss, inv };
}
export function quit(J, db) { if (!J.act) return false; const { miss, inv } = quitCost(J, db); if (miss > db.money) return false; db.money -= miss; for (const k of Object.keys(db.inv)) delete db.inv[k]; Object.assign(db.inv, inv); J.rep = Math.max(RANKS[rankOf(J.rep)].at, J.rep - 1); return drop(J, db); }
