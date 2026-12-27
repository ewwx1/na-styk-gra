// Zalecane części: co dołożyć do tego konkretnego auta, żeby pasowało do celu (odcinek, szuter, miasto, drift).
// Gra tylko doradza, kupuje i montuje gracz. Bez grafiki, działa też w Node.
import { BASES, ENGINES, KINDS, STAGES, TURBOS, GEARBOXES, buildSpec, dyno, normalize, partKey, has, boostMax } from './parts.js';
import { kindOf } from './tyres.js';

// opona na rodzaj drogi; na asfalcie każda wyspecjalizowana trzyma gorzej niż uniwersalna
const TYRE_FOR = { sum: 't3', mud: 't4', sand: 't5', snow: 't2', city: 't0' };
const TYRE_WHY = { sum: 'Najwięcej przyczepności na suchym szutrze.', mud: 'Wysokie klocki wyrzucają błoto.', sand: 'Nie zapadają się w piasku.', snow: 'Kolce trzymają na śniegu i lodzie.', city: 'Na asfalcie opony szutrowe i zimowe trzymają gorzej.' };
// podwozie: od ilu KM/t celu część zaczyna mieć sens
const CHASSIS = [
  ['susp', 'dw', 150, 'Najdłuższy skok i najwięcej przyczepności.'],
  ['brk', 'b2', 150, 'Hamujesz później i krócej.'],
  ['kit', 'k2', 160, 'Docisk trzyma auto w szybkich łukach.'],
  ['diff', 'd2', 200, 'Moc nie ucieka kołem, które się ślizga.'],
  ['drive', 'awd', 220, 'Cztery koła ciągną od startu i na wyjściach.'],
];
// gotowe cele poza wybranym odcinkiem: [KM/t, opona]
export const GOALS = { szuter: { name: 'Szuter', kmt: 210, road: 'sum' }, miasto: { name: 'Miasto', kmt: 180, road: 'city' }, drift: { name: 'Drift', kmt: 190, road: 'city' } };
export const stageGoal = (map, kmt, name) => ({ name, kmt, road: kindOf(map), map });

// dodatki do silnika kupowane w komplecie: poziom 0 to to, co jest w aucie
const EXTRAS = [{}, { ecu: 'c1', exh: 'e1', intake: 'i1' }, { ecu: 'c2', exh: 'e2', intake: 'i2', cool: 'q1' }, { ecu: 'c2', exh: 'e3', intake: 'i3', cool: 'q2' }];
// zapas ponad liczbę z menu: tamtą zmierzono autem z napędem 4x4, a porada ma starczyć także słabiej wyposażonym
export const MARGIN = 10;
const cost = (k, id) => KINDS[k][id]?.cost ?? 0;
const ptw = (p) => (Math.max(...dyno(p, 200).map((q) => q.hp)) / buildSpec(p).m) * 1000;
// co trzeba kupić, żeby z auta p zrobić q; część z półki jest za darmo
function price(p, q, inv) {
  let sum = 0;
  for (const k of Object.keys(KINDS)) {
    if (k === 'stage' || q[k] === 'none' || (q[k] === p[k] && has(p, k))) continue;
    if (!(inv[partKey(k, q[k], q.stage)] > 0)) sum += cost(k, q[k]) + (k === 'engine' ? STAGES[q.stage].cost : 0);
  }
  if (q.engine === p.engine && q.stage > p.stage) sum += STAGES[q.stage].cost;
  return sum;
}
const fill = (q) => normalize({ ...q, boost: q.turbo === 'none' ? 0 : boostMax(q), lim: 0 });

// najtańsza droga do mocy celu z danym silnikiem
function withEngine(base, engine, goal, inv) {
  let best = null, most = null;
  const swap = engine !== base.engine;
  for (let stage = swap ? 0 : base.stage; stage < STAGES.length; stage++) for (const turbo of Object.keys(TURBOS).filter((t) => t === base.turbo || cost('turbo', t) > 0)) for (const E of EXTRAS) {
    const add = {}; for (const [k, id] of Object.entries(E)) if (cost(k, id) > cost(k, base[k]) || !has(base, k)) add[k] = id;
    let q = fill({ ...base, ...add, engine, stage, turbo, out: base.out.filter((k) => k !== 'engine' && !add[k]) });
    // skrzynia: seryjna wystarcza, dopóki wytrzyma moment
    const top = Math.max(...dyno(q, 200).map((d) => d.raw));
    if (top > GEARBOXES[q.gearbox].cap || !has(base, 'gearbox')) { const g = Object.entries(GEARBOXES).filter(([, v]) => v.cap >= top).sort((a, b) => a[1].cost - b[1].cost)[0]; if (g) q = fill({ ...q, gearbox: g[0], out: q.out.filter((k) => k !== 'gearbox') }); }
    const v = ptw(q), c = price(base, q, inv), r = { q, v, c };
    if (v >= goal && (!best || c < best.c || (c === best.c && v > best.v))) best = r;
    if (!most || v > most.v) most = r;
  }
  return { best, most };
}
// silnik zostaje; inny tylko wtedy, gdy obecnym nie da się dojść do celu albo go brakuje
function power(base, goal, inv) {
  if (has(base, 'engine') && ptw(base) >= goal) return base;
  const own = has(base, 'engine') ? withEngine(base, base.engine, goal, inv) : null;
  if (own?.best) return own.best.q;
  const rest = Object.keys(ENGINES).map((e) => withEngine(base, e, goal, inv)), ok = rest.map((r) => r.best).filter(Boolean).sort((a, b) => a.c - b.c)[0];
  return ok ? ok.q : rest.map((r) => r.most).sort((a, b) => b.v - a.v)[0].q;
}

const WHY = {
  engine: 'Obecnym silnikiem nie da się dojść do potrzebnej mocy.', stage: 'Więcej momentu i wyższe ciśnienie.', turbo: 'Najtańszy duży skok mocy.', gearbox: 'Obecna skrzynia nie wytrzyma nowego momentu.',
  ecu: 'Więcej momentu i obrotów.', exh: 'Więcej momentu i mniej kilogramów.', intake: 'Więcej mocy na wysokich obrotach.', cool: 'Pozwala na wyższe ciśnienie.',
};
const cache = new Map();
// { p: auto po zmianach, items: [{kind, id, cost, why}], tips, before, after, total }; inv: magazyn
export function advise(car, goal, inv = {}) {
  const p = normalize({ ...car, lim: 0 }), key = JSON.stringify([p, goal.kmt, goal.road, goal.name === 'Drift', inv]);
  if (cache.has(key)) return cache.get(key);
  const drift = goal.name === 'Drift';
  let base = { ...p };
  const why = { tyre: TYRE_WHY[goal.road] }, want = [['tyre', drift ? 't0' : TYRE_FOR[goal.road]]];
  if (drift) {
    want.push(['diff', 'd2'], ['brk', 'b1']);
    Object.assign(why, { tyre: 'Równe opony: tył zrywa się przewidywalnie.', diff: 'Tył wysuwa się chętnie i trzyma kąt.', brk: 'Pewniejsze dohamowanie przed wejściem.' });
    if (p.drive !== 'awd') { want.push(['susp', 'semi']); why.susp = 'Tył chętnie wychodzi w poślizg.'; }
  } else for (const [k, id, from, text] of CHASSIS) if (goal.kmt >= from) { want.push([k, id]); why[k] = text; }
  // nie cofa auta: droższa część tego samego rodzaju zostaje (opony i drift dobiera się do celu, nie do ceny)
  for (const [k, id] of want) if (!has(base, k) || (base[k] !== id && (k === 'tyre' || (drift && k === 'susp') || cost(k, id) > cost(k, base[k])))) base = { ...base, [k]: id, out: base.out.filter((x) => x !== k) };
  base = normalize(base);
  const q = power(base, goal.kmt + MARGIN, inv);
  const items = [];
  for (const k of Object.keys(KINDS)) {
    if (k === 'stage') { if (q.stage > (q.engine === p.engine ? p.stage : 0)) items.push({ kind: k, id: q.stage, cost: STAGES[q.stage].cost, why: WHY.stage }); continue; }
    if (q[k] === 'none' || (q[k] === p[k] && has(p, k))) continue;
    items.push({ kind: k, id: q[k], cost: inv[partKey(k, q[k], q.stage)] > 0 ? 0 : cost(k, q[k]), why: why[k] || WHY[k] || '' });
  }
  // kolejność zakupów: najpierw to, co w przejazdach testowych daje najwięcej czasu za złotówkę (opony i moc), na końcu to, co daje najmniej
  // pierwsza turbina działa już na seryjnym wnętrzu; większa potrzebuje najpierw mocniejszego wnętrza
  const order = ['tyre', 'engine', ...(p.turbo === 'none' ? ['turbo', 'stage'] : ['stage', 'turbo']), 'gearbox', 'cool', 'ecu', 'exh', 'intake', 'kit', 'susp', 'drive', 'diff', 'brk'], at = (i) => (order.indexOf(i.kind) + 1 || order.length + 1);
  items.sort((a, b) => at(a) - at(b));
  const tips = [];
  if (q.turbo !== 'none' && q.boost > (p.turbo === q.turbo ? p.boost : TURBOS[q.turbo].max ? Math.min(0.7, TURBOS[q.turbo].max) : 0) + 0.001) tips.push({ boost: q.boost });
  const out = { p: q, items, tips, total: items.reduce((a, i) => a + i.cost, 0), before: has(p, 'engine') ? Math.round(ptw(p)) : 0, after: Math.round(ptw(q)), stock: BASES[p.base].name };
  if (cache.size > 40) cache.clear(); cache.set(key, out);
  return out;
}
