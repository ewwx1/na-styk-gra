// Wyważenie auta: suwaki, gotowe ustawienia i widok z góry z czterema wagami pod kołami. Liczby biorą się z tej samej fizyki co jazda.
import { buildSpec, corners } from '../auto/parts.js';

export const MASS = ['lz', 'lx', 'ballast'];
// [nazwa, przód/tył w cm, lewo/prawo w cm, obciążniki w kg]
export const BALANCES = [['Fabrycznie', 0, 0, 0], ['Stabilnie', 100, 0, 0], ['Zwinnie', -80, 0, 0], ['Do driftu', -150, 0, 60]];
const same = (p, [, z, x, b]) => p.lz === z && p.lx === x && p.ballast === b;
const cm = (v, minus, plus) => (v ? `${Math.abs(v)}\u00a0cm ${v < 0 ? minus : plus}` : 'fabrycznie');
export const massText = { lz: (p) => cm(p.lz, 'do tyłu', 'do przodu'), lx: (p) => cm(p.lx, 'w lewo', 'w prawo'), ballast: (p) => (p.ballast ? p.ballast + '\u00a0kg' : 'brak') };
export const share = (s) => { const f = Math.round(s.cg * 100); return `${f}\u00a0/\u00a0${100 - f}`; };

// co kierowca poczuje przy tym wyważeniu
export function massNote(p, s = buildSpec(p)) {
  const tail = s.cg0 - s.cg, side = s.cgx / s.tw;
  const a = tail > 0.035 ? 'Ciężki tył mocno zarzuca. Drift zaczyna się łatwo, ale trzeba kontrować.' : tail > 0.008 ? 'Auto chętniej skręca, a tył łatwiej wychodzi w bok.' : tail < -0.035 ? 'Ciężki przód trzyma auto prosto. Trudno je obrócić i trudniej wejść w ciasny zakręt.' : tail < -0.008 ? 'Auto jest spokojniejsze, ale szerzej bierze zakręty.' : 'Rozkład przód/tył jak z fabryki.';
  const b = Math.abs(side) > 0.008 ? ` W ${side > 0 ? 'lewo' : 'prawo'} skręca lepiej, a w ${side > 0 ? 'prawo' : 'lewo'} gorzej.` : '';
  return a + b + (p.ballast ? ' Obciążniki spowalniają rozpęd.' : '');
}

// auto z góry, przód po prawej: obciążenie kół, przekładany ładunek (kwadrat) i środek masy (krzyżyk)
export function scales(p, s = buildSpec(p)) {
  const k = 66, X = (z) => 180 + z * k, Y = (x) => 75 - x * k * 0.9, front = X(s.wb / 2), rear = X(-s.wb / 2), half = s.tw / 2, [fl, fr, rl, rr] = corners(s);
  const wheel = (x, y) => `<rect class="wh" x="${(x - 16).toFixed(1)}" y="${(y - 6).toFixed(1)}" width="32" height="12"/>`, kg = (x, y, v) => `<text x="${x.toFixed(1)}" y="${y}" text-anchor="middle">${v}\u00a0kg</text>`;
  const L = (s.L / 2) * k, top = Y(half), low = Y(-half), cx = X((s.cg - 0.5) * s.wb), cy = Y(s.cgx), r = 7 + p.ballast * 0.05, lx = X((s.cg0 - 0.5) * s.wb + p.lz / 100), ly = Y(-p.lx / 100);
  return `<path class="bd" d="M${180 - L} ${top + 6}H${180 + L - 22}L${180 + L} ${top + 22}V${low - 22}L${180 + L - 22} ${low - 6}H${180 - L}Z"/><path class="gl" d="M${X(0.62)} ${top + 14}L${X(0.25)} ${top + 20}V${low - 20}L${X(0.62)} ${low - 14}Z"/>${wheel(front, top)}${wheel(front, low)}${wheel(rear, top)}${wheel(rear, low)}<rect class="ld" x="${(lx - r).toFixed(1)}" y="${(ly - r).toFixed(1)}" width="${2 * r}" height="${2 * r}"/><path class="cm" d="M${(cx - 11).toFixed(1)} ${cy.toFixed(1)}h22M${cx.toFixed(1)} ${(cy - 11).toFixed(1)}v22"/>${kg(front, 15, fl)}${kg(front, 145, fr)}${kg(rear, 15, rl)}${kg(rear, 145, rr)}`;
}

export function massTune(p, row) {
  const s = buildSpec(p);
  return `<h3>Wyważenie</h3><svg id="scales" viewBox="0 0 360 150" role="img" aria-label="Nacisk każdego koła, auto widziane z góry, przód po prawej">${scales(p, s)}</svg><div class="leg"><span class="a">Ładunek</span><span class="c">Środek masy</span><span class="p">Przód / tył <b id="mshare">${share(s)}</b></span></div>${row('lz', 'Akumulator i narzędzia', '', () => massText.lz(p), 'do tyłu', 'do przodu')}${row('lx', 'Przesunięcie na boki', '', () => massText.lx(p), 'w lewo', 'w prawo')}${row('ballast', 'Obciążniki przy ładunku', '', () => massText.ballast(p), 'lżej', 'mocniejszy skutek')}<div class="seg n2" id="balances">${BALANCES.map((b, i) => `<button data-bal="${i}" aria-pressed="${same(p, b)}">${b[0]}</button>`).join('')}</div><p id="mnote" aria-live="polite">${massNote(p, s)}</p>`;
}
export function massPaint($, p) {
  const s = buildSpec(p); $('scales').innerHTML = scales(p, s); $('mshare').textContent = share(s); $('mnote').textContent = massNote(p, s); for (const b of $('balances').children) b.setAttribute('aria-pressed', String(same(p, BALANCES[b.dataset.bal])));
}
