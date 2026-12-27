// Szybka zmiana opon przed startem: warunki na odcinku i komplety, które gracz ma. Bez grafiki.
import { MAPS } from '../trasa/maps.js';
import { TYRES, known, normalize, partKey, settle } from './parts.js';

const pl = (v) => String(v).replace('.', ',');
// Rodzaj drogi to pole opony, które liczy się na odcinku, tak samo jak w `TYRE` w fizyce; zimą dochodzi lód
export const kindOf = (m) => { const M = MAPS[m]; return M.season === 'winter' ? 'snow' : M.cond === 'rain' ? 'mud' : M.season === 'desert' ? 'sand' : 'sum'; };
const NAMES = [['szuter', 'sum'], ['błoto', 'mud'], ['piasek', 'sand'], ['śnieg', 'snow'], ['lód', 'ice']];
// Opis drogi bierze się z przebiegu odcinka, więc po zmianie trasy sam się zgadza
export function road(m) {
  if (MAPS[m].city) return 'asfalt, bruk i szuter'; if (MAPS[m].asphalt) return 'suchy asfalt'; const k = kindOf(m), ice = MAPS[m].seg.reduce((a, [l, , , q]) => a + (q?.s === 'ice' ? l : 0), 0);
  if (k === 'snow') return `ubity śnieg${ice ? `, lód przez ${ice < 1000 ? Math.round(ice / 10) * 10 + '\u00a0m' : pl((ice / 1000).toFixed(1)) + '\u00a0km'}` : ''}`;
  return { mud: 'deszcz, błoto na szutrze', sand: 'luźny piasek', sum: 'suchy szuter' }[k];
}
// Przyczepność względem opon uniwersalnych. Krótki opis mówi tylko, do czego opona jest, żeby sześć kompletów zmieściło się obok siebie.
export function traits(v, brief) {
  const all = NAMES.map(([n, k]) => [n, Math.round((v[k] - 1) * 1000) / 10]).filter(([, d]) => d), L = brief ? all.filter(([, d]) => d > 0) : all; if (all.length && !L.length) return 'Słabsze na każdej drodze';
  if (brief && !L.length) return 'Wszędzie równe';
  const t = L.map(([n, d]) => `${n}\u00a0${d > 0 ? '+' : '−'}${pl(Math.abs(d))}%`).join(', '); return t ? t[0].toUpperCase() + t.slice(1) : 'Równe na każdej drodze';
}
// Komplety do wyboru: założony i te z półki, a przy darmowych częściach cały katalog. Kolejność nie zależy od tego, co jest założone.
export function sets(db, p, free) {
  const own = Object.keys(db.inv).filter((k) => k.startsWith('tyre:') && db.inv[k] > 0).map((k) => k.slice(5)), all = new Set([p.tyre, ...own, ...(free ? Object.keys(TYRES) : [])].filter((id) => known('tyre', id))), cat = Object.keys(TYRES), at = (id) => (cat.includes(id) ? cat.indexOf(id) : cat.length);
  return [...all].sort((a, b) => at(a) - at(b) || (a < b ? -1 : 1));
}
// zakłada komplet: stary idzie na półkę, nowy z niej schodzi; null = nie da się
export function change(db, carId, id, free) {
  const i = db.projects.findIndex((p) => p.id === carId), p = db.projects[i]; if (!p || p.out.includes('tyre') || p.tyre === id || !known('tyre', id) || !(free || db.inv[partKey('tyre', id)] > 0)) return null;
  const next = normalize({ ...p, tyre: id }); settle(db.inv, p, next); return (db.projects[i] = next);
}
