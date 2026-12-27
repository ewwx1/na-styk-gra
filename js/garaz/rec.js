// Zalecane części: zestaw dla wybranego auta pod odcinek, szuter, miasto albo drift. Wiersz otwiera część w sklepie, resztę robi gracz.
import { KINDS, STAGES } from '../auto/parts.js';
import { GOALS, advise, stageGoal } from '../auto/zestawy.js';
import { MAPS } from '../trasa/maps.js';
import { ZALECANE } from '../wyscig/zalecane.js';
import { DRIFT_SETS, DRIFTS } from './drift.js';
import { cash } from './shop.js';

const num = (v) => String(v).replace('.', ',');
const CHEV = '<svg viewBox="0 0 12 20" aria-hidden="true"><path d="M2 2l8 8-8 8"/></svg>';

export function recTab(shop, p) {
  const map = shop.S.map, g = shop.goal || 'stage', goal = GOALS[g] || stageGoal(map, ZALECANE[map], MAPS[map].name), a = advise(p, goal, shop.db.inv), free = shop.S.free;
  const seg = [['stage', 'Odcinek'], ...Object.entries(GOALS).map(([k, v]) => [k, v.name])].map(([k, n]) => `<button data-goal="${k}" aria-pressed="${g === k}">${n}</button>`).join('');
  const lead = g === 'stage' ? `${goal.name}: menu zaleca ${goal.kmt}\u00a0KM/t.` : { szuter: 'Szybka jazda po suchym szutrze.', miasto: 'Szybka jazda po asfalcie Warszawy. Na medale w mieście wystarczy seryjne auto.', drift: 'Łatwe zrywanie tyłu i długi bok.' }[g];
  const row = (attr, name, why, side) => `<button ${attr}><span><b>${name}</b><small>${why}</small></span>${side ? `<em>${side}</em>` : ''}${CHEV}</button>`;
  const rows = a.items.map((i) => row(`data-rec="${i.kind}:${i.id}"`, i.kind === 'stage' ? STAGES[i.id].name : shop.nm(i.kind, i.id), i.why, free ? '' : i.cost ? cash(i.cost) : 'masz'));
  for (const t of a.tips) rows.push(row('data-g="tune"', `Doładowanie ${num(t.boost)}\u00a0bar`, 'Ustaw w regulacji po montażu.'));
  if (g === 'drift' && !DRIFTS.every((k) => p[k] === DRIFT_SETS[1][1][k])) rows.push(row('data-g="tune"', `Zestaw „${DRIFT_SETS[1][0]}”`, 'Darmowe ustawienia w regulacji.'));
  const gain = a.after > a.before ? `${a.before} → <b>${a.after}\u00a0KM/t</b>` : `<b>${a.before}\u00a0KM/t</b>`;
  return `<div class="seg n4" role="group" aria-label="Pod co dobrać części">${seg}</div><p>${lead}</p><p class="recsum">${gain}${a.items.length && !free ? ` · razem <b>${cash(a.total)}</b>` : ''}</p>${p.lim ? `<p class="warn">Masz limit mocy ${p.lim}\u00a0KM, liczby są bez niego.</p>` : ''}${rows.length ? `<div class="set rec">${rows.join('')}</div>` : '<p class="gain">Auto ma już wszystko z tego zestawu.</p>'}<p>Kupujesz i montujesz sam. Stuknij część, a otworzy się w sklepie.</p>`;
}
