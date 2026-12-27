// Zakładka „Lakier, felgi i kabina”: część o lakierze i część o nadwoziu. Kabina i kierowca zostają w shop.js.
import { BASES, RIMS } from '../auto/parts.js';
import { BODY, DECALS, FINISHES, LAMP_SPOTS, PAINTS, RIM_PAINTS, bodyFx } from '../auto/lakiery.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');
const seg = (key, names, at, cls = '') => `<div class="seg${cls}">${names.map((n, i) => `<button data-x="${key}" data-v="${i}" aria-pressed="${at === i}">${n}</button>`).join('')}</div>`;
// próbka pokazuje powłokę: połysk ma ostry błysk, metalik i perła szeroki, mat żadnego
const chip = (color, fin) => ['linear-gradient(150deg,#fff9 0 18%,#fff0 42%),' + color, `linear-gradient(150deg,#fffc 0,#fff2 38%,#0005),${color}`, `linear-gradient(150deg,#fffc 0,#9fd8 30%,#f9c6 55%,#0004),${color}`, color][fin];

export function paintHtml(p, l) {
  const b = BASES[p.base];
  return `<h3>Malowanie</h3><div class="sw">${b.liveries.map((q, i) => `<button data-l="${i}" aria-label="${q.name}" title="${q.name}" aria-pressed="${!p.paint && !p.acc && p.fin === null && p.liv === i}"><i style="background:linear-gradient(135deg,${q.body} 50%,${q.acc} 50%)"></i></button>`).join('')}</div>
    <h3>Próbnik lakierów</h3><div class="sw pal">${PAINTS.map(([n, c, f], i) => `<button data-pal="${i}" aria-label="${n}" title="${n}" aria-pressed="${p.paint === c && l.fin === f}"><i style="background:${chip(c, f)}"></i></button>`).join('')}</div>
    <h3>Powłoka</h3>${seg('fin', FINISHES.map((f) => f.name), l.fin, ' four')}
    <h3>Pasy i numer</h3>${seg('dec', DECALS, p.dec, ' n2')}<div class="col"><label>Lakier<input type="color" data-c="paint" value="${l.body}"></label><label>Pasy<input type="color" data-c="acc" value="${l.acc}"></label><label>Numer<input type="text" inputmode="numeric" maxlength="3" data-c="num" value="${esc(l.num)}"></label></div><div class="col one"><label>Tło numeru<input type="color" data-c="numc" value="${l.numc}"></label></div>
    <h3>Felgi</h3>${seg('rim', RIMS, p.rim)}<div class="sw rims">${RIM_PAINTS.map(([n, c]) => `<button data-rc="${c}" aria-label="${n}" title="${n}" aria-pressed="${l.rim === c}"><i style="background:${c}"></i></button>`).join('')}</div><div class="col one"><label>Własny kolor felg<input type="color" data-c="rimc" value="${l.rim}"></label></div>`;
}
// różnica względem fabryki słowami; docisk w kg przy 144 km/h (40 m/s), tak jak w body kicie
export function fxText(f) {
  const n = (v, unit, d = 0) => (Math.abs(v) < 0.5 / 10 ** d ? '' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(d).replace('.', ',')}\u00a0${unit}`);
  const kg = n(f.a * 1600 / 9.81, 'kg'), drag = n(f.cd / 0.5 * 100, '% oporu', 1), mass = n(f.m, 'kg masy'), wide = n(f.tw * 100, 'cm rozstawu'), tq = n((f.tq - 1) * 100, '% momentu'), grip = n((f.gr - 1) * 100, '% przyczepności', 1);
  return [kg && `docisk ${kg}`, grip, mass, drag, wide, tq].filter(Boolean).join(', ') || 'jak z fabryki';
}
const fx = (p, k) => `<p class="fx">${fxText(bodyFx(p, BASES[p.base], [k]))}</p>`;
export const totalHtml = (p) => `<p class="fx">Nadwozie razem, względem fabryki: <b>${fxText(bodyFx(p, BASES[p.base]))}</b>. Docisk w kg przy 144 km/h.</p>`;
export const bodyHtml = (p) => Object.entries(BODY).map(([k, [title, names]]) => `<h3>${title}</h3>${seg(k, names, p[k], names.length === 4 ? ' four' : '')}${fx(p, k)}`).join('');
export const lampHtml = (p) => `<h3>Lampy rajdowe</h3><div class="seg">${[0, 2, 4].map((n) => `<button data-x="pods" data-v="${n}" aria-pressed="${p.pods === n}">${n || 'Brak'}</button>`).join('')}</div>${p.pods ? seg('lpos', LAMP_SPOTS, p.lpos) : ''}${fx(p, 'pods')}`;
