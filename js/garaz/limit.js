// Limit mocy: gracz ustawia, ile koni ma auto, a części zostają na miejscu. Działanie siedzi w buildSpec (auto/parts.js), który ścisza całą krzywą silnika.
import { LIMITS } from '../auto/parts.js';

const KM = (v) => `${v}\u00a0KM`, step = LIMITS.lim[2];
// ten sam projekt bez limitu; porównania części w sklepie liczą się na nim, bo pod limitem każda dawałaby zero koni
export const free = (p) => (p.lim ? { ...p, lim: 0 } : p);
// prawy koniec suwaka: pełna moc auta z tymi częściami, czyli brak limitu
export const limTop = (full) => Math.max(LIMITS.lim[0] + step, Math.ceil(full / step) * step);
// ustawienie z suwaka; na prawym końcu limit znika
export const limPick = (v, full) => (v >= limTop(full) ? 0 : v);
export const held = (p, full) => p.lim > 0 && p.lim < full;
export const limText = (p, full) => (held(p, full) ? `${KM(p.lim)} z\u00a0${full}` : `bez limitu, ${KM(full)}`);
export function limNote(p, full) {
  if (held(p, full)) return `Sterownik przycina moc i moment do ${Math.round((p.lim / full) * 100)}% na każdych obrotach. Części zostają w aucie, a pełna moc wraca po przesunięciu suwaka do końca w prawo.`;
  return p.lim ? `Limit ${KM(p.lim)} teraz nic nie zmienia, bo auto z tymi częściami ma ${KM(full)}. Zadziała, gdy będzie mocniejsze.` : 'Przesuń w lewo, żeby osłabić auto bez wyjmowania turbo, kompresora i innych części.';
}
export function limTune(p, full) {
  return `<label class="sl"><span>Limit mocy<b id="v-lim">${limText(p, full)}</b></span><input type="range" data-k="lim" min="${LIMITS.lim[0]}" max="${limTop(full)}" step="${step}" value="${p.lim || limTop(full)}"><small><span>słabiej</span><span>bez limitu</span></small></label><p id="lnote" aria-live="polite">${limNote(p, full)}</p>`;
}
// po ruchu suwaka ciśnienia zmienia się pełna moc, a z nią zakres limitu
export function limPaint($, p, full) {
  const i = $('gbody').querySelector('[data-k=lim]'), max = limTop(full), v = p.lim || max; if (+i.max !== max) i.max = max; if (+i.value !== Math.min(v, max)) i.value = v;
  $('v-lim').textContent = limText(p, full); $('lnote').textContent = limNote(p, full); $('lfree').hidden = !held(p, full);
}
