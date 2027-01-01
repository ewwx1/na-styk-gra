// Spina silnik z interfejsem: menu, HUD, wyniki, zapis rekordów.
import { Engine, MAPS, total, makeBot } from './obraz/engine.js';
import { SHAPES as shapes } from './trasa/shapes.js';
import { outline } from './trasa/outline.js';
import { RULES, ADR } from './wyscig/race.js';
import { Input } from './input.js';
import { Sound, volumes } from './dzwiek/audio.js';
import { assistSteer, assistBrake, speedProfile, LEVELS } from './auto/assist.js';
import { BASES, buildSpec } from './auto/parts.js';
import { Walk } from './garaz/walk.js';
import { INV, Modes } from './wyscig/modes.js';
import { TEAM } from './wyscig/ekipa.js';
import { ORDER } from './trasa/maps.js';
import { about, medals, pays, RIVALS, STOCK } from './wyscig/cup.js';
import { ZALECANE } from './wyscig/zalecane.js';
import { broken, worst } from './auto/damage.js';
import { Progress, TAG } from './postepy.js';
import { authors } from './autorzy.js';
import { Shop, SERVICE, openStore, prize, cash } from './garaz/shop.js';
import { readJobs, isClient, carId, drive, wage } from './wyscig/jobs.js';
import { readYard, deliverYard } from './garaz/junk.js';
import { closes, testText } from './garaz/orders.js';
import { City } from './miasto/ekran.js';
import { Guide, topicFor } from './garaz/guide.js';
import { SELL } from './garaz/junk.js';
import { GUN } from './garaz/bench.js';
import { readDamage } from './auto/damage.js';
import { Tutor } from './samouczek.js';
import { fastest, recordsView } from './rekordy.js';
import { Lab } from './wyscig/pomiary.js';
import { SCENES } from './fabula/sceny.js';

const $ = (i) => document.getElementById(i), KEY = 'nastyk.v1', TOUCH = matchMedia('(pointer:coarse)').matches, CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const fresh = (() => { try { return localStorage.getItem(KEY) === null; } catch { return true; } })(); // pierwsze uruchomienie: nie ma jeszcze żadnego zapisu
const db = Object.assign({ best: {}, set: {} }, read()); 
// Duch z ośmiu minut waży ok. 90 kB. Gdy pamięć przeglądarki się skończy, znikają duchy wolniejszych aut, a potem wszystkie; czasy i warsztat zostają.
const store = () => { const put = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch { return false; } }; for (const all of [false, true]) { if (put()) return; for (const m of Object.values(db.best)) { const top = Math.min(...Object.values(m).map((b) => b.t)); for (const b of Object.values(m)) if (all || b.t > top) delete b.f; } } put(); };
// od 1.10 te odcinki mają inny przebieg, więc stare rekordy i duchy do nich nie pasują
if ((db.rev | 0) < 2) { for (const m of ['kamionka', 'bory2', 'przelecz', 'przelecz2']) delete db.best[m]; db.rev = 2; }
const S = Object.assign({ map: 'bory', car: 'w201', free: false, snd: true, pil: true, lvl: 'easy', gfx: 'auto', view: 0, ext: 0, man: false, dmg: true, seen: 0 }, db.set); if (S.ast === false && !db.set.lvl) S.lvl = 'hard'; delete S.ast; if (!LEVELS[S.lvl]) S.lvl = 'easy'; delete S.liv; if (!MAPS[S.map]) S.map = 'bory'; openStore(db, S); readJobs(db); readYard(db); if (!db.projects.some((p) => p.id === S.car)) S.car = db.projects[0].id; const keep = () => { db.set = S; store(); };
const fmt = (t, n = 2) => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + (Math.floor(s * 10 ** n) / 10 ** n).toFixed(n); };
const pl = (v, n = 2) => v.toFixed(n).replace('.', ',');

const snd = new Sound(); snd.on = S.snd; snd.voice = S.pil; snd.setVol(S.vol = volumes(S.vol));
const g = new Engine($('view')); let ui = 'menu', noteI = 0, noteEl = [], said = -1, mapPath, busy = false, loading = null;
window.game = g; const proj = () => db.projects.find((p) => p.id === S.car);

// ---------- menu ----------
const bestOf = (m, c) => db.best[m]?.[c], bestAny = (m) => fastest(db, m)?.[1];
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// zlecenie, którego auto jest wybrane; auto klienta jeździ tylko w trybie na czas
const order = () => (db.jobs.act && S.car === carId(db.jobs.act) ? db.jobs.act : null), onTest = (m = g.mapId) => (order()?.map === m ? order() : null);
function menu() {
  if (S.mode === 'net' && MAPS[S.map].loop) { S.map = 'bory'; keep(); }
  if (S.mode !== 'solo' && order()) { const o = db.jobs.act.own; S.car = db.projects.some((p) => p.id === o && !isClient(p)) ? o : db.projects.find((p) => !isClient(p)).id; keep(); if (ui === 'menu' && !g.loading && g.car) { g.setCar(proj()); g.wear(modes.before()); } }
  const tor = MAPS[S.map].loop, tid = tor ? S.map : S.surf === 'torsz' ? 'torsz' : 'tor'; $('surf').hidden = !tor; for (const b of $('surf').children) b.setAttribute('aria-pressed', b.dataset.s === S.map);
  const test = S.mode === 'net' ? '' : `<button data-m="${tid}" aria-pressed="${tor}"><svg viewBox="0 0 200 90" aria-hidden="true"><path d="${shapes.tor.d}"/></svg><span><b>Tor testowy</b><small>${MAPS[tid].place}</small><small>Pomiary auta, bez nagród i uszkodzeń</small></span><em><b>${db.test?.[S.car + ':' + tid]?.lap ? 'Okrążenie ' + fmt(db.test[S.car + ':' + tid].lap) : 'do prób'}</b>${pl(shapes.tor.len / 1000, 1)}\u00a0km</em></button>`;
  $('maps').innerHTML = test + ORDER.map((id) => { const m = MAPS[id], b = bestOf(id, S.car), top = bestAny(id), ahead = top && (!b || top.t < b.t); return `<button data-m="${id}" aria-pressed="${S.map === id}"><svg viewBox="0 0 200 90" aria-hidden="true"><path d="${shapes[id].d}"/></svg><span><b>${m.name}</b><small>${m.place}</small><small>Zalecane ${ZALECANE[id]}\u00a0KM/t</small></span><em><b>${b ? 'Rekord ' + fmt(b.t) : `ok. ${about(id)}\u00a0min`}</b>${pl(shapes[id].len / 1000, 1)}\u00a0km${ahead ? `, top ${fmt(top.t, 1)}` : ''}</em></button>`; }).join('');
  $('cars').innerHTML = db.projects.filter((c) => S.mode === 'solo' || !isClient(c)).map((c) => { return `<button data-c="${c.id}" aria-pressed="${S.car === c.id}"><b>${esc(c.name)}</b><small>${S.mode === 'cup' && STOCK ? `seryjne ${BASES[c.base].short}` : shop.brief(c)}</small></button>`; }).join(''); $('cars').scrollLeft = $('cars').querySelector('[aria-pressed=true]')?.offsetLeft || 0; $('cash').textContent = S.free ? '' : cash(db.money);
  $('lvl').innerHTML = Object.entries(LEVELS).map(([k, l]) => `<button data-v="${k}" aria-pressed="${S.lvl === k}">${l.name}</button>`).join(''); modes.draw();
}
async function load(id) {
  if (busy) return loading; if (id === g.mapId && g.scene) { modes.label(); return; } busy = true; $('go').disabled = true;
  return (loading = (async () => {
    try { g.build = proj(); const bank = snd.prepare(db.projects.map(buildSpec)); await g.load(id, (p) => { $('go').textContent = (MAPS[id].city ? 'Buduję miasto ' : 'Buduję odcinek ') + Math.round(p * 100) + '%'; $('ride').firstElementChild.style.width = p * 320 + 'px'; }); await bank; hudFor(); }
    catch (e) { console.error(e); $('fail').hidden = false; $('fail').textContent = 'Nie udało się uruchomić grafiki 3D (' + e.message + '). Sprawdź, czy przeglądarka ma włączone WebGL 2.'; busy = false; return; }
    busy = false; if (ui !== 'story' && id !== modes.want()) return load(modes.want()); if (g.roam && ui === 'menu') menu(); else modes.label();
  })());
}
$('surf').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b || b.dataset.s === S.map) return; S.map = S.surf = b.dataset.s; keep(); menu(); load(S.map); };
$('maps').onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b || b.dataset.m === S.map) return; S.map = b.dataset.m; keep(); menu(); $('maps').querySelector(`[data-m=${S.map}]`).focus({ preventScroll: true }); load(S.map); };
$('cars').onclick = (e) => { const b = e.target.closest('[data-c]'); if (!b) return; S.car = b.dataset.c; keep(); menu(); $('cars').querySelector(`[data-c="${CSS.escape(S.car)}"]`)?.focus({ preventScroll: true }); if (!g.loading) { g.setCar(proj()); g.wear(modes.before()); } else g.build = proj(); };
// tryb fabularny ma własny ekran; moduł i postacie wczytują się dopiero na żądanie
$('fabula').onclick = () => (SCENES.length > 1 ? scenes() : tale(SCENES[0]));
function scenes() { panel(`<h2>Fabuła</h2><div class="rows">${SCENES.map((q, i) => `<button data-scene="${q.id}"><span>${i + 1}. ${q.name}<small>${q.note}${db.story?.[q.id] ? ', ukończone' : ''}</small></span><svg class="chev" viewBox="0 0 12 20" aria-hidden="true"><path d="M2 2l8 8-8 8"/></svg></button>`).join('')}</div><div class="btns"><button data-a="close">Zamknij</button></div>`); }
$('card').addEventListener('click', (e) => { const id = e.target.closest('[data-scene]')?.dataset.scene, q = SCENES.find((x) => x.id === id); if (q) { $('panel').hidden = true; tale(q); } });
async function tale(scene) {
  if (ui !== 'menu') return; snd.unlock(); if (busy) await loading; if (g.loading || ui !== 'menu') return; ui = 'story'; $('menu').hidden = $('panel').hidden = true; g.setGhost(null); g.rivals.clear(); const wait = $('ride'), name = scene.name; wait.hidden = false; wait.lastElementChild.textContent = name;
  const back = () => { wait.hidden = true; if (ui !== 'story') return; if (!g.loading) g.setCar(proj()); snd.setVol(S.vol); toMenu(); load(modes.want()); };
  try {
    const Story = await scene.load(); await load(scene.map); const story = new Story({ g, snd, onExit: back, was: db.story, io: { pad: TOUCH, view: () => S.view, input: (C, dt) => g.input(C, dt), describe, touch: (on) => { inp.st = 0; $('touch').hidden = !(on && TOUCH); $('to').hidden = on; document.body.classList.toggle('touch', on && TOUCH); } } }); story.onDone = (r) => { db.story = { ...db.story, [scene.id]: r }; keep(); };
    await story.open((p) => { wait.lastElementChild.textContent = `${name} ${Math.round(p * 100)}%`; }); wait.hidden = true;
  } catch (e) { console.error(e); g.story?.close(); back(); note('Nie udało się wczytać sceny', '', 3000); }
}
$('togarage').onclick = () => garage(); function garage(tab) { if (g.loading || busy) return; snd.unlock(); ui = 'garage'; $('menu').hidden = $('panel').hidden = true; g.setGhost(null); place(); shop.open(); if (tab) shop.nav(tab); }
$('lvl').onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; S.lvl = b.dataset.v; keep(); menu(); };
function options() { panel(`<h2>Ustawienia</h2><div class="rows"><button data-a="guide"><span>Poradnik mechanika<small>Części, usterki i regulacja: szukasz po nazwie albo objawie</small></span><svg class="chev" viewBox="0 0 12 20" aria-hidden="true"><path d="M2 2l8 8-8 8"/></svg></button><button data-t="snd" aria-pressed="${S.snd}"><span>Dźwięk</span><i class="tgl"></i></button><button data-a="volume"${S.snd ? '' : ' disabled'}><span>Głośność<small>${S.snd ? 'Osobno silnik, droga, uderzenia, sygnały i pilot' : 'Najpierw włącz dźwięk'}</small></span><svg class="chev" viewBox="0 0 12 20" aria-hidden="true"><path d="M2 2l8 8-8 8"/></svg></button><button data-t="pil" aria-pressed="${S.pil}"><span>Głos pilota<small>Czyta opis trasy, jeśli system ma polski głos</small></span><i class="tgl"></i></button><button data-t="free" aria-pressed="${S.free}"><span>Części za darmo<small>Budujesz bez zarabiania na trasie</small></span><i class="tgl"></i></button><button data-t="dmg" aria-pressed="${S.dmg}"><span>Uszkodzenia<small>Uderzenia psują części, a naprawia je serwis</small></span><i class="tgl"></i></button><button data-t="man" aria-pressed="${S.man}"><span>Ręczna skrzynia<small>C bieg niżej, V bieg wyżej, G przełącza w trakcie jazdy</small></span><i class="tgl"></i></button><label for="lvl2"><span>Poziom<small id="lvln">${LEVELS[S.lvl].note}</small></span><select id="lvl2">${Object.entries(LEVELS).map(([k, l]) => `<option value="${k}">${l.name}</option>`).join('')}</select></label><label for="gfx"><span>Grafika</span><select id="gfx">${[['auto', 'Automatyczna'], ['ultra', 'Ultra'], ['hi', 'Wysoka'], ['mid', 'Średnia'], ['lo', 'Niska']].map(([k, n]) => `<option value="${k}"${S.gfx === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div><div class="btns"><button data-a="close">Gotowe</button><button data-a="progress">Postępy</button></div>`); $('gfx').value = S.gfx; $('lvl2').value = S.lvl; }
const MIX = [['all', 'Całość'], ['eng', 'Silnik', 'Także turbina, wydech i skrzynia'], ['road', 'Droga i otoczenie', 'Nawierzchnia, wiatr, deszcz'], ['fx', 'Uderzenia i warsztat', 'Kolizje, lądowania, narzędzia w garażu'], ['ui', 'Sygnały gry', 'Odliczanie, bramki, premie'], ['pil', 'Głos pilota']];
function volume() { snd.unlock(); panel(`<h2>Głośność</h2>${MIX.map(([k, n, d]) => `<label class="sl"><span><span>${n}${d ? `<small>${d}</small>` : ''}</span><b id="v-${k}">${S.vol[k]}%</b></span><input type="range" data-vol="${k}" min="0" max="100" step="5" value="${S.vol[k]}" aria-valuetext="${S.vol[k]}%"></label>`).join('')}<div class="btns"><button data-a="options">Wróć</button><button data-a="loud">Wszystko na 100%</button></div>`); $('card').querySelector('input').focus({ preventScroll: true }); }
$('card').addEventListener('input', (e) => { const k = e.target.dataset.vol; if (!k) return; const v = S.vol[k] = +e.target.value; $('v-' + k).textContent = v + '%'; e.target.setAttribute('aria-valuetext', v + '%'); snd.setVol(S.vol); });
$('card').addEventListener('change', (e) => { const k = e.target.dataset.vol; if (k) { keep(); snd.sample(k, g.car?.spec); } if (e.target.id === 'lvl2') { S.lvl = e.target.value; $('lvln').textContent = LEVELS[S.lvl].note; keep(); menu(); helper(); } if (e.target.id === 'gfx') { S.gfx = e.target.value; keep(); quality(); } });
$('card').addEventListener('click', (e) => { const t = e.target.closest('[data-t]')?.dataset.t; if (!t) return; S[t] = !S[t]; if (t === 'snd') { snd.unlock(); snd.setOn(S.snd); } if (t === 'pil') snd.voice = S.pil; if (t === 'man') gearbox(S.man); if (t === 'dmg') g.frail = modes.frail(); keep(); menu(); options(); $('card').querySelector(`[data-t=${t}]`).focus(); });
// rekordy wybranego auta, z przełącznikiem na pozostałe
function records(car = S.car) { const cars = db.projects.filter((p) => !isClient(p)); panel(recordsView(db, cars, cars.some((p) => p.id === car) ? car : cars[0].id, fmt, esc)); }
$('card').addEventListener('change', (e) => { if (e.target.id === 'reccar') { records(e.target.value); $('reccar').focus(); } });
$('rec').onclick = () => records(); $('help').onclick = help; $('opt').onclick = options; $('who').onclick = () => panel(authors()); $('full').onclick = () => { const d = document; try { (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen())?.catch?.(() => { $('full').hidden = true; }); } catch { $('full').hidden = true; } }; $('full').hidden = !document.fullscreenEnabled; $('go').onclick = () => modes.go();
// poziom startowy w trybie automatycznym: telefony i zintegrowane karty zaczynają lżej, potem decyduje pomiar
const guess = () => { let n = ''; try { const c = g.r.getContext(), e = c.getExtension('WEBGL_debug_renderer_info'); n = String(c.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : c.RENDERER)); } catch {} return TOUCH || /Mali|Adreno|PowerVR|SwiftShader|llvmpipe|Basic Render/i.test(n) ? 3 : /Intel(?!.*Arc)|Radeon\(TM\) (Vega|Graphics)|Radeon Graphics/i.test(n) ? 2 : 0; };
const GFX = { auto: null, ultra: 0, hi: 1, mid: 3, lo: 6 }; function quality() { if (!(S.gfx in GFX)) S.gfx = 'auto'; g.q.auto = S.gfx === 'auto'; g.q.blur = CALM ? 0 : 1; const l = g.q.auto ? S.q8 === undefined ? guess() : Math.max(0, S.q8 - 1) : GFX[S.gfx]; g.quality(l, S.dy?.level === l ? S.dy.dyn : 1); }

// obracanie auta w menu
let drag = null; $('view').addEventListener('pointerdown', (e) => { if (ui === 'menu' || (ui === 'garage' && !g.garage.job)) { drag = e.clientX; g.hold = g.garage.hold = true; } }); addEventListener('pointermove', (e) => { if (drag !== null) { { const d = (e.clientX - drag) * 0.008; g.orbit -= d; g.garage.orbit -= d; } drag = e.clientX; } }); addEventListener('pointerup', () => { drag = null; g.hold = g.garage.hold = false; });

// ---------- przejazd ----------
function hudFor() {
  city.built(); if (g.roam) { noteEl = []; return; }
  $('notes').innerHTML = '';
  const T = g.T, o = outline(T, 112, 150, 8); mapPath = o.f; $('map').setAttribute('viewBox', '0 0 112 150'); $('map').innerHTML = `<path d="${o.d}"/><path d="${o.d}"/><circle class="g" r="4" hidden/>${'<circle class="v" r="4.5" hidden/>'.repeat(4)}<circle r="5.5"/>`;
  noteEl = T.loop ? [] : T.notes.map((n) => ({ ...n, ...describe(T, n) }));
}
const SEV = ['Nawrót', '1', '2', '3', '4', '5', '6'], WORD = ['nawrót', 'jeden', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć'];
function describe(T, n) {
  const ic = (d) => `<svg viewBox="0 0 100 70" aria-hidden="true"><path d="${d}"/></svg>`;
  if (n.type === 'turn') {
    const a = Math.max(0, Math.round(n.s) - 22), b = Math.min(T.n - 1, Math.round(n.e) + 16), h = T.h[a], c = Math.cos(h), s = Math.sin(h), P = []; for (let q = a; q <= b; q += 3) { const x = T.x[q] - T.x[a], z = T.z[q] - T.z[a]; P.push([-(x * c - z * s), -(x * s + z * c)]); }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const k = Math.min(82 / Math.max(20, x1 - x0), 56 / Math.max(20, y1 - y0)); const M = P.map(([x, y]) => [50 + (x - (x0 + x1) / 2) * k, 35 + (y - (y0 + y1) / 2) * k]), L = M.length - 1, u = Math.atan2(M[L][1] - M[L - 2][1], M[L][0] - M[L - 2][0]), hd = (t) => [M[L][0] - Math.cos(u + t) * 13, M[L][1] - Math.sin(u + t) * 13].map((v) => v.toFixed(1)).join(' ');
    const side = n.dir > 0 ? 'Prawy' : 'Lewy'; return { svg: ic('M' + M.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L') + `M${hd(0.6)}L${M[L].map((v) => v.toFixed(1)).join(' ')}L${hd(-0.6)}`), label: n.sev ? `${side} ${SEV[n.sev]}` : `Nawrót`, hard: n.sev <= 2, say: n.sev ? `${side.toLowerCase()} ${WORD[n.sev]}${n.long ? ' długi' : ''}` : `nawrót w ${n.dir > 0 ? 'prawo' : 'lewo'}` };
  }
  return { jump: { svg: ic('M6 56H30Q44 56 52 22Q58 56 72 56H94M44 12 60 6M58 14 64 5 54 3'), label: n.big ? 'Duża hopa' : 'Hopa', say: n.big ? 'duża hopa' : 'hopa' }, narrow: { svg: ic('M22 64V44L42 26V6M78 64V44L58 26V6'), label: 'Zwęża', say: 'zwęża' }, mist: { svg: ic('M10 22H70M26 37H92M8 52H62'), label: T.desert ? 'Pył' : 'Mgła', say: T.desert ? 'pył' : 'mgła' }, water: { svg: ic('M8 26q10-12 21 0t21 0 21 0 21 0M8 48q10-12 21 0t21 0 21 0 21 0'), label: 'Bród', say: 'bród' }, ice: { svg: ic('M50 6V64M25 20 75 50M75 20 25 50M42 12 50 19 58 12M42 58 50 51 58 58'), label: 'Lód', hard: true, say: 'uwaga, lód' } }[n.type];
}
// rivals: lista aut do wyścigu; bez niej jedziesz sam na czas
function start(rivals) {
  if (g.loading || busy || !g.car) return; const duel = Array.isArray(rivals), cup = duel ? modes.racing() : null, M = g.mapId; snd.unlock(); if (S.mode === 'cup' && modes.cup && modes.cup.car !== S.car) { S.car = modes.cup.car; keep(); } const own = cup ? modes.cupCar(cup) : proj(); if (!cup?.stock && !shop.ready()) return; if (g.build.id !== own.id) g.setCar(own); g.cupRun = !!cup; const lvl = (cup || !duel) && S.mode === 'cup' && modes.cup ? (S.lvl = modes.cup.lvl) : S.lvl; g.duel = duel; if (!duel) g.rivals.clear(); g.frail = modes.frail(lvl); g.wear(cup ? cup.dmg : duel ? null : modes.before()); modes.fin = 0; near = null; modes.bh = ''; modes.live = duel && !cup;
  record(); const loop = !!g.T.loop; g.lab = loop ? new Lab(S.car + ':' + M, db.test?.[S.car + ':' + M]) : null; if (loop) { g.frail = 0; g.wear(null); } $('lab').hidden = !loop; document.body.classList.toggle('tor', loop); labAt = 0;
  snd.engine(g.car.spec); $('bst').hidden = !g.car.spec.press; document.activeElement?.blur(); $('menu').hidden = true; $('panel').hidden = true; $('hud').hidden = false; $('touch').hidden = !TOUCH; document.body.classList.toggle('touch', TOUCH); $('field').hidden = !duel; ui = 'race'; $('toast').innerHTML = ''; $('delta').className = ''; noteI = 0; said = -1; lastN = ''; hot = false; hurtS = '';
  const free = !!g.roam, b = duel || free || loop ? null : bestOf(M, S.car) || bestAny(M); let gh = null; if (b?.f) { try { gh = { car: { rys: { base: 'w201' }, tur: { base: 'delta' } }[b.car] || b.car, f: unpack(b.f), hz: b.hz || 20 }; } catch {} } g.setGhost(gh); g.cmp = b?.sp || null; $('map').querySelector('.g')?.toggleAttribute('hidden', !gh); g.view = S.view; gearbox(S.man); g.offset = null; if (duel) g.rivals.set(rivals, cup ? rivals.length : undefined); if (free) { g.frail *= 0.6; g.berth = modes.net.live ? Math.max(0, modes.net.players().findIndex((p) => p.me)) : 0; } g.start(); helper(); hint(); inp.st = 0; aim = duel || free || loop ? null : target(); if (free) city.enter();
}
let hot = false, hurtS = '', near = null;
// liczby z toru testowego zostają przy aucie i nawierzchni, żeby po zmianie części było z czym porównać
function record() { const l = g.lab; if (l?.any()) { (db.test ||= {})[l.key] = l.now; keep(); } }
let labAt = 0;
const labRows = () => g.lab.table(fmt).map((r) => `<tr><th>${r.name}</th><td class="${r.cls}">${r.now}</td><td>${r.prev}</td></tr>`).join('');
const labTable = () => `<table class="pom"><thead><tr><th></th><td>Teraz</td><td>Poprzednio</td></tr></thead><tbody>${labRows()}</tbody></table>`;
// podczas jazdy nieruchomy kursor znika z ekranu, a ruch myszy go przywraca
let mouse = 0; addEventListener('pointermove', () => { document.body.classList.remove('still'); clearTimeout(mouse); mouse = setTimeout(() => document.body.classList.toggle('still', ui === 'race' && g.mode !== 'pause'), 1500); });
// w sieci nie ma zatrzymania ani restartu, bo inni jadą dalej
const online = () => g.duel && modes.live && modes.net.live, again = () => { if (g.roam) city.again(); else if (g.cupRun) { if (g.mode !== 'finish') modes.cupRace(); } else if (g.duel) { if (!online()) modes.launch(); } else if (S.mode !== 'cup' || g.mode !== 'finish') start(); };   // w pucharze meta liczy się od razu
const hint = () => { $('hint').hidden = (S.seen > 2 && !g.T.loop) || TOUCH || !!tutor.part; $('hint').textContent = g.T.loop ? 'Stań i ruszaj, żeby zmierzyć 0–100. Powyżej 100 km/h hamuj do zera. R: powrót na tor, Backspace: nowa próba, P: wyniki i garaż' : g.roam ? 'Strzałki lub WSAD, spacja: ręczny, M: mapa miasta, R: powrót na ulicę, E: start odcinka i wjazd do garażu' : 'Strzałki lub WSAD, spacja: ręczny, E: dopalanie, R: powrót na drogę, T: kabina' + (S.man ? ', C i V: biegi' : ', V: ręczna skrzynia') + (S.lvl === 'easy' ? '. Auto samo zwalnia przed zakrętem' : ''); };
function toMenu() { tutor.stop(); record(); g.lab = null; $('lab').hidden = true; document.body.classList.remove('tor'); if (g.roam && ui === 'race' && g.car) { db.dmg[S.car] = readDamage(g.car.dmg); city.save(); keep(); } ui = 'menu'; g.mode = 'menu'; g.duel = false; g.cupRun = false; modes.live = false; g.rivals.clear(); g.setGhost(null); if (!g.loading && g.car && g.build.id !== proj().id) g.setCar(proj()); g.wear(modes.before()); g.toStart(); $('menu').hidden = false; $('hud').hidden = $('touch').hidden = $('panel').hidden = true; menu(); place(); }
function pause(on) { if (on && g.mode !== 'race' && g.mode !== 'count') return; if (on && online()) { panel('<h2>Wyścig trwa</h2><p>Inni jadą dalej, więc nie da się go zatrzymać.</p><div class="btns"><button data-a="close">Wróć na trasę</button><button data-a="options">Ustawienia</button><button data-a="menu">Wycofaj się</button></div>'); return; } if (on) { g.was = g.mode; g.mode = 'pause'; if (g.roam) { panel(`<h2>Pauza</h2><p>Warszawa, ${esc(proj().name)}.</p><div class="btns"><button data-a="resume">Wróć do jazdy</button><button data-city="map">Mapa miasta</button>${g.roam.run ? '<button data-city="drop">Przerwij odcinek</button>' : ''}<button data-city="garage">Garaż</button><button data-a="options">Ustawienia</button><button data-a="menu">Menu</button></div>`); return; } if (g.T.loop) { record(); panel(`<h2>Tor testowy</h2><p>${esc(proj().name)}, ${MAPS[g.mapId].asphalt ? 'asfalt' : 'szuter'}.</p>${labTable()}<div class="btns"><button data-a="resume">Jedź dalej</button><button data-a="garage">Garaż</button><button data-a="again">Od początku</button><button data-a="options">Ustawienia</button><button data-a="menu">Menu</button></div>`); return; } panel(`<h2>Pauza</h2><p>${MAPS[g.mapId].name}, ${esc(proj().name)}. Bramka ${g.race.gate} z ${g.T.gates.length}.</p><div class="btns"><button data-a="resume">Wróć na trasę</button><button data-a="again">Od początku</button><button data-a="options">Ustawienia</button><button data-a="menu">Menu</button></div>`); } else if (g.mode === 'pause') { g.mode = g.was; $('panel').hidden = true; g.acc = 0; } }
// Wynik sam oddaje ekran menu po 10 s. W pokoju ze znajomymi nie odlicza, a dotknięcie wyniku, przewinięcie lub Tab zaczyna liczenie od nowa.
const LEAVE = 10; let leaveAt = 0, leaveT;
function leave() {
  clearInterval(leaveT); leaveAt = performance.now() + LEAVE * 1000; const tick = () => {
    const b = ui === 'done' && !$('panel').hidden && !modes.net.live && $('card').querySelector('[data-do=cupmenu],[data-do=room],[data-a=menu]'); if (!b) return clearInterval(leaveT);
    const n = Math.ceil((leaveAt - performance.now()) / 1000); if (n <= 0) { clearInterval(leaveT); b.click(); return; }
    let i = b.querySelector('i'); if (!i) { i = document.createElement('i'); i.setAttribute('aria-hidden', 'true'); b.append(i); } if (i.textContent !== `${n} s`) i.textContent = `${n} s`;
  }; tick(); leaveT = setInterval(tick, 200);
}
for (const t of ['pointerdown', 'wheel', 'touchmove']) $('panel').addEventListener(t, () => { leaveAt = performance.now() + LEAVE * 1000; }, { passive: true });
$('panel').addEventListener('keydown', (e) => { if (e.key === 'Tab') leaveAt = performance.now() + LEAVE * 1000; });
function panel(h) { $('card').classList.remove('wide', 'board', 'guide'); $('card').innerHTML = h; $('panel').hidden = false; $('card').querySelector('button')?.focus({ preventScroll: true }); }
function help() { panel(`<h2>Sterowanie</h2><dl><dt>Gaz, hamulec, skręt</dt><dd><kbd>W</kbd> <kbd>S</kbd> <kbd>A</kbd> <kbd>D</kbd> albo strzałki</dd><dt>Hamulec ręczny</dt><dd><kbd>spacja</kbd></dd><dt>Dopalanie, gdy masz adrenalinę</dt><dd><kbd>E</kbd> albo <kbd>Enter</kbd></dd><dt>Powrót na drogę (+${RULES.reset} s)</dt><dd><kbd>R</kbd></dd><dt>Biegi: niżej, wyżej, automat</dt><dd><kbd>C</kbd> <kbd>V</kbd> <kbd>G</kbd></dd><dt>Widok z kabiny</dt><dd><kbd>T</kbd></dd><dt>Kamera zewnętrzna</dt><dd><kbd>K</kbd></dd><dt>Pauza</dt><dd><kbd>P</kbd> albo <kbd>Esc</kbd></dd><dt>Od początku</dt><dd><kbd>Backspace</kbd></dd><dt>Mapa miasta</dt><dd><kbd>M</kbd></dd><dt>Dźwięk, licznik klatek</dt><dd><kbd>N</kbd> <kbd>F</kbd></dd></dl><p>Pad: RT gaz, LT hamulec, gałka skręt, A ręczny, B dopalanie, X powrót, Y widok, LB i RB biegi.</p><p>Puszczasz klawisz skrętu, a auto samo się prostuje. Gaz w zakręcie lekko wysuwa tył, ręczny zacieśnia nawrót. Drift: w zakręcie stuknij ręczny, trzymaj gaz i klawisz skrętu, a auto utrzyma bok. Kończy go puszczenie klawisza albo kontra. Seria przejazdów na styk podnosi premię do 2 s. Przejazdy na styk, poślizgi, skoki i wyprzedzanie ładują adrenalinę, a dopalanie zamienia ją na moc. Uderzenia psują chłodnicę, skrzynię, zawieszenie, koła i nadwozie, a naprawia je serwis.</p><div class="btns"><button data-a="close">Zamknij</button><button data-tu="list">Samouczek</button></div>`); }
$('panel').onclick = (e) => { const nb = e.target.closest('[data-base]'); if (nb) { $('panel').hidden = true; shop.create(nb.dataset.base); return; } const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; ({ resume: () => pause(false), again, menu: toMenu, next: async () => { const from = g.mapId; S.map = ORDER[(ORDER.indexOf(g.mapId) + 1) % ORDER.length]; S.mode = 'solo'; keep(); toMenu(); await load(S.map); if (!modes.ask(from, S.map)) start(); }, help, options, volume, loud: () => { snd.setVol(S.vol = volumes()); keep(); volume(); snd.sample('all', g.car?.spec); }, guide: () => guide.open(null, options), progress: () => progress.open(), delproject: () => { $('panel').hidden = true; shop.remove(); }, close: () => { $('panel').hidden = true; if (g.mode === 'pause') { g.mode = g.was; pause(true); } }, garage: () => { toMenu(); garage(); } })[a]?.(); };
$('panel').addEventListener('click', (e) => { const a = e.target.closest('[data-job]')?.dataset.job; if (!a) return; if (ui === 'done') { toMenu(); g.setCar(proj()); } $('panel').hidden = true; if (a === 'give') { shop.orders.give(); if (ui === 'menu') { menu(); g.setCar(proj()); g.wear(modes.before()); } } if (a === 'gone') shop.orders.gone(); if (a === 'more') { if (ui === 'garage') shop.nav('jobs'); else garage('jobs'); } });
document.addEventListener('click', (e) => city.click(e));
$('pausebtn').onclick = () => pause(true); $('viewbtn').onclick = () => view((g.view + 1) % 4);

const toast = (t, k = '', ms = 1500) => { const d = document.createElement('div'); d.className = 't ' + k; d.textContent = t; $('toast').prepend(d); while ($('toast').children.length > 3) $('toast').lastChild.remove(); setTimeout(() => d.classList.add('out'), ms); setTimeout(() => d.remove(), ms + 320); };
let dt0, cnt; g.on = (type, e) => { if (type === 'quality') { S.q8 = e; keep(); return; } if (type === 'density') { S.dy = e; keep(); return; }
  if (g.roam) city.event(type, e); tutor.event(type, e);
  if (type === 'count') { const c = $('count'); c.hidden = false; c.textContent = e.n || 'Start!'; c.className = e.n ? '' : 'go'; snd.tone(e.n ? 440 : 880, e.n ? 0.16 : 0.5, 0.16); snd.announce(['start', 'jeden', 'dwa', 'trzy'][e.n] || ''); if (!e.n) snd.fire('cheer', 0.35); clearTimeout(cnt); if (!e.n) cnt = setTimeout(() => { c.hidden = true; }, 700); }
  if (type === 'gate' && !g.duel) {
    if (e.close && (!near || e.dist < near.d)) near = { d: e.dist, side: e.side, half: g.T.gates[e.gate]?.half || 2 };
    if (!e.ok) { toast(`Ominięta bramka +${RULES.miss} s`, 'bad'); snd.tone(180, 0.35, 0.22, 'sawtooth', 120); }
    else if (e.close) { toast(`Na styk! ${Math.max(1, Math.round(e.dist * 100))} cm, −${pl(e.gain)} s`, 'good', 1700); snd.tone(e.close > 1 ? 988 : 784, 0.14, 0.16, 'triangle'); snd.tone(e.close > 1 ? 1480 : 1175, 0.34, 0.16, 'triangle', undefined, 0.09); if (e.streak > 2) toast(`Seria ${e.streak}`); }
    else snd.tone(620, 0.09, 0.1, 'triangle');
    if (g.cmp && g.cmp[e.gate] !== undefined) { const d = e.total - g.cmp[e.gate], x = $('delta'); x.textContent = (d <= 0 ? '−' : '+') + pl(Math.abs(d)); x.className = 'on' + (d > 0 ? ' bad' : ''); clearTimeout(dt0); dt0 = setTimeout(() => { x.classList.remove('on'); }, 2600); }
  }
  if (type === 'lap') { g.lab?.lap(e.t, e.ok); record(); toast(e.ok ? `Okrążenie ${fmt(e.t)}` : `Okrążenie ${fmt(e.t)}, poza torem, nie liczy się`, e.ok ? 'good' : 'bad', 2600); snd.tone(e.ok ? 988 : 220, 0.2, 0.16, 'triangle'); labAt = 0; }
  if (type === 'post') { if (!g.duel) toast(`Słupek +${RULES.post} s`, 'bad'); snd.impact('post', Math.hypot(...e.v) / 25); }
  if (type === 'hit') { snd.impact(e.kind === 'rock' || e.kind === 'car' ? e.kind : 'tree', e.f, g.car.dmg); if (e.f > 0.5) navigator.vibrate?.(60); }
  if (type === 'land') { snd.impact('land', e.v / 8, g.car.dmg); }
  if (type === 'jump') toast(`Skok ${pl(e.m, 1)} m`, 'good', 1700);
  if (type === 'pass') toast('Wyprzedzenie', 'good', 1100);
  if (type === 'boost') snd.tone(130, 0.5, 0.2, 'sawtooth', 420);
  if (type === 'refuse') { toast('Za szybko na niższy bieg', 'bad', 900); snd.tone(150, 0.1, 0.16, 'square', 110); }
  if (type === 'reset') { toast(g.duel || g.T.loop || (g.roam && !g.roam.run) ? 'Powrót na drogę' : `Powrót na drogę +${RULES.reset} s`, 'bad'); }
  if (type === 'wrong') toast('Jedziesz pod prąd, zawróć', 'bad', 1900);
  if (type === 'finish') { snd.horn(); snd.announce('meta'); snd.fire('cheer', 0.7); if (tutor.owns(g.race)) { tutor.driven(); return; } S.seen++; if (g.cupRun) { modes.fin = g.race.t; cupDone(e.total); } else if (g.duel) { modes.fin = g.race.t; const run = g.race; modes.won = g.demo ? 0 : pay(g.mapId, e.total, run.closes); db.money += modes.won; keep(); setTimeout(() => { if (ui !== 'race' || g.race !== run) return; ui = 'done'; $('hud').hidden = $('touch').hidden = true; modes.board(); leave(); }, 2200); } else done(e.total); }
};
// 10 próbek na sekundę wystarcza, bo duch i tak jest wygładzany między nimi
const thin = (a) => { const o = []; for (let i = 0; i + 6 < a.length; i += 14) for (let k = 0; k < 7; k++) o.push(a[i + k]); return o; };
const pack = (a) => { const q = new Int16Array(a.length); for (let i = 0; i < a.length; i++) { const k = i % 7; q[i] = k === 0 || k === 2 ? Math.round((a[i] - (k ? g.T.z[0] : g.T.x[0])) * 12) : k === 1 ? Math.round(a[i] * 200) : Math.round(a[i] * 30000); } let s = ''; const b = new Uint8Array(q.buffer); for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const unpack = (s) => { const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), q = new Int16Array(b.buffer), o = new Float32Array(q.length); for (let i = 0; i < q.length; i++) { const k = i % 7; o[i] = k === 0 || k === 2 ? q[i] / 12 + (k ? g.T.z[0] : g.T.x[0]) : k === 1 ? q[i] / 200 : q[i] / 30000; } return o; };
// najciaśniejszy przejazd narysowany w skali: słupki, przód auta z góry i prześwit w centymetrach
function gap(n) {
  if (!n) return ''; const k = 90, r = 8, w = 1.7 * k, d = Math.max(2, n.d * k), left = n.side < 0, g = left ? 152 : 288, x = left ? g + d / 2 : g - d / 2 - w, post = left ? g - d / 2 - r : g + d / 2 + r, far = left ? post + n.half * 2 * k : post - n.half * 2 * k, tx = left ? post - 24 : post + 24, end = left ? ' text-anchor="end"' : '';
  return `<svg class="gap" viewBox="0 0 440 96" role="img" aria-label="Najbliżej słupka: ${Math.max(1, Math.round(n.d * 100))} cm"><path class="c" d="M${x} 96V44Q${x} 18 ${x + 20} 13Q${x + w / 2} 4 ${x + w - 20} 13Q${x + w} 18 ${x + w} 44V96Z"/><path class="g" d="M${x + 14} 74Q${x + w / 2} 54 ${x + w - 14} 74L${x + w - 22} 96H${x + 22}Z"/><circle class="${left ? 'po' : 'pb'}" cx="${post}" cy="56" r="${r}"/><circle class="${left ? 'pb' : 'po'}" cx="${far}" cy="56" r="${r}"/><path class="m" d="M${g - d / 2} 28V84M${g + d / 2} 28V84"/><text class="n" x="${tx}" y="56"${end}>${Math.max(1, Math.round(n.d * 100))} cm</text><text x="${tx}" y="76"${end}>od słupka</text></svg>`;
}
// cel przejazdu: warunek klienta albo najbliższy medal, którego to auto jeszcze tu nie ma
const MEDAL = ['złoto', 'srebro', 'brąz']; let aim = null;
function target() { const M = g.mapId, j = onTest(); if (j) return { j }; const b = bestOf(M, S.car)?.t ?? 1e9, L = medals(M), k = L.findLastIndex((m) => b > m); return k < 0 ? { t: `rekord ${fmt(b, 1)}` } : { t: `${MEDAL[k]} ${fmt(L[k], 0)}` }; }
const aimText = (r) => (!aim ? '' : aim.j ? `, ${aim.j.test.t ? 'cel ' + fmt(aim.j.test.t, 0) : `błędy ${r.hits + r.misses + r.resets} z ${aim.j.test.clean}`}, na styk ${r.closes} z ${aim.j.extra}` : `, ${aim.t}`);
// nagroda za odcinek: ta sama w pojedynkę i w wyścigu ze znajomymi albo botami
const pay = (map, t, closes) => prize(medals(map).findIndex((m) => t <= m), closes, pays(map));
function done(t) {
  const M0 = g.mapId, r = g.race, old = bestOf(M0, S.car), j = onTest(M0), mine = !isClient(proj()), rec = mine && (!old || t < old.t), res = j && !g.demo ? drive(j, proj(), M0, r, t) : null; if (!g.demo) { db.jobs.swap = 1; deliverYard(db); } if (rec && !g.demo) { (db.best[M0] ||= {})[S.car] = { t: +t.toFixed(3), sp: r.splits.map((v) => +v.toFixed(3)), car: proj(), hz: 10, f: pack(thin(g.rec)) }; }
  const M = medals(M0), k = M.findIndex((m) => t <= m), run = g.race, won = g.demo ? 0 : pay(M0, t, r.closes); db.money += won; const cup = modes.after(t), bad = broken(g.car.dmg).length; keep();
  setTimeout(() => { if (ui !== 'race' || g.race !== run) return; ui = 'done'; $('hud').hidden = $('touch').hidden = true;
    const w = j && wage(j, modes.damage()), dt = !mine || !k ? 0 : t - M[k < 0 ? 2 : k - 1], row = (a) => shop.orders.list(a);
    const jobs = res ? `<div class="chk">${row([['Warunki techniczne', res.tech, ''], [`Jazda próbna: ${testText(j)}`, res.run, j.test.t ? '' : `${r.hits + r.misses + r.resets}`], [`Premia: ${closes(j.extra)}`, res.extra, String(r.closes)]])}</div>` : '';
    const btn = !mine ? `${j?.ok ? `<button data-job="give">Oddaj auto, ${cash(w.pay + w.extra - w.harm)}</button>` : ''}<button data-a="again">Jeszcze raz${j?.ok && !j.best ? ' po premię' : ''}</button>${bad ? '<button data-do="service">Serwis</button>' : ''}<button data-a="garage">Garaż</button><button data-a="menu">Menu</button>` : cup ? `<button data-do="cupmenu">Dalej</button>${bad && cup.open ? '<button data-do="service">Serwis</button>' : ''}` : `<button data-a="again">Jeszcze raz</button><button data-a="next">Następny</button>${bad ? '<button data-do="service">Serwis</button>' : '<button data-a="garage">Garaż</button>'}<button data-a="menu">Menu</button>`;
    panel(`<h2>${res ? (res.tech && res.run ? 'Klient zadowolony' : 'Klient kręci głową') : rec && old ? 'Nowy rekord' : rec ? 'Odcinek zaliczony' : 'Meta'}</h2><p>${MAPS[M0].name}, ${esc(proj().name)}, poziom ${LEVELS[S.lvl].name.toLowerCase()}${old ? `, poprzedni rekord ${fmt(old.t)}` : ''}</p><div class="big">${fmt(t)}</div>${won && !S.free ? `<p class="won">Nagroda ${cash(won)}, masz ${cash(db.money)}</p>` : ''}${jobs}${dt > 0 ? `<p class="won">Do ${['złota', 'srebra', 'brązu'][k < 0 ? 2 : k - 1]} zabrakło ${pl(dt)} s</p>` : ''}${jobs ? '' : gap(near)}<div class="med"${jobs ? ' hidden' : ''}>${['Złoto', 'Srebro', 'Brąz'].map((n, i) => `<span class="${k === i ? 'on' : ''}">${n}<b>${fmt(M[i], 0)}</b></span>`).join('')}</div>${cup ? modes.cupResult(cup) : ''}<dl><dt>Czas jazdy</dt><dd>${fmt(r.t)}</dd><dt>Na styk ${r.closes}, najdłuższa seria ${r.best}</dt><dd>${r.bonus ? '−' + pl(r.bonus) : 0} s</dd><dt>Słupki ${r.hits}, ominięte bramki ${r.misses}, powroty ${r.resets}</dt><dd>${r.pen ? '+' + pl(r.pen, 0) : 0} s</dd><dt>Najwyższa prędkość</dt><dd>${Math.round(r.top * 3.6)} km/h</dd>${g.leap ? `<dt>Najdłuższy skok</dt><dd>${pl(g.leap, 1)} m</dd>` : ''}</dl><div class="btns">${btn}</div>`); leave(); }, 2400);
}

// Meta w pucharze: czasy botów liczą się od razu, rekordów i medali nie ma, bo to wyścig seryjnych aut.
function cupDone(t) {
  const M0 = g.mapId, run = g.race, field = modes.cupTimes(), won = g.demo ? 0 : pay(M0, t, run.closes); db.money += won; if (!g.demo) { db.jobs.swap = 1; deliverYard(db); } const cup = modes.after(t, field), bad = broken(g.car.dmg).length, at = 1 + field.filter((v) => v < t).length; keep();
  setTimeout(() => { if (ui !== 'race' || g.race !== run) return; ui = 'done'; $('hud').hidden = $('touch').hidden = true;
    panel(`<h2>Meta: ${at}. na odcinku</h2><p>${MAPS[M0].name}, poziom ${LEVELS[S.lvl].name.toLowerCase()}, rywale: ${RIVALS[cup.bots].toLowerCase()}</p><div class="big">${fmt(t)}</div>${won && !S.free ? `<p class="won">Nagroda ${cash(won)}, masz ${cash(db.money)}</p>` : ''}${modes.cupResult(cup)}<div class="btns"><button data-do="cupmenu">Dalej</button>${bad && cup.open ? '<button data-do="service">Serwis</button>' : ''}</div>`); leave(); }, 2200);
}

// ---------- HUD na klatkę ----------
const LEN = 2 * Math.PI * 66 * (298 / 360); let lastN = ''; $('rev').style.strokeDasharray = $('red').style.strokeDasharray = `0 999`;
const arc = $('rev').getTotalLength(); $('red').style.strokeDasharray = `0 ${arc * 0.86} ${arc * 0.14} 999`;
const put = (el, v) => { if (el.textContent !== v) el.textContent = v; };
function hud() {
  const C = g.car, r = g.race, T = g.T; if (!C) return; if (g.roam) city.hud(1 / 60); $('adr').firstElementChild.style.transform = `scaleX(${r.adr.toFixed(3)})`; $('adr').className = r.over ? 'on' : r.adr >= ADR.min ? 'ok' : ''; if (C.spec.press) { $('bst').firstElementChild.style.width = `${Math.min(100, C.press / C.spec.press * 100).toFixed(0)}%`; put($('bst').lastElementChild, pl(C.press, 1) + ' bar'); } if (!g.roam) put($('time'), fmt(T.loop ? r.t - r.lapFrom : modes.fin || total(r))); if (g.lab && performance.now() - labAt > 200) { labAt = performance.now(); $('labt').innerHTML = labRows(); } if (g.roam); else if (T.loop) put($('gate'), `Okrążenie ${r.lapN + 1}${r.dirty ? ', nie liczy się' : g.lab?.last ? ', ostatnie ' + fmt(g.lab.last) : ''}`); else if (g.duel) field(T); else put($('gate'), r.gate < T.gates.length ? `Bramka ${r.gate} z ${T.gates.length}${aimText(r)}` : 'Meta'); hurtUi(C); put($('kmh'), String(Math.round(Math.abs(C.fwd) * 3.6))); put($('gear'), C.fwd < -0.6 ? 'R' : String(C.gear)); $('gear').classList.toggle('up', S.man && C.gear < C.spec.vg.length && C.rpm > C.spec.redline * 0.93); $('rev').style.strokeDasharray = `${(arc * Math.min(1, C.rpm / C.spec.redline)).toFixed(1)} 999`;
  const at = g.roam ? g.roam.run?.at ?? -1e3 : C.s; if (!g.roam) { const cs = [$('map').querySelector('.g'), $('map').lastElementChild], p = mapPath(C.p[0], C.p[2]); cs[1].setAttribute('cx', p[0].toFixed(1)); cs[1].setAttribute('cy', p[1].toFixed(1)); if (g.ghostMesh) { const q = mapPath(g.ghostMesh.root.position.x, g.ghostMesh.root.position.z); cs[0].setAttribute('cx', q[0].toFixed(1)); cs[0].setAttribute('cy', q[1].toFixed(1)); } }
  while (noteI < noteEl.length && noteEl[noteI].e < at + 2) noteI++; while (noteI > 0 && noteEl[noteI - 1].s > at + 30) noteI--;
  const L = noteEl.slice(noteI, noteI + 3).filter((n) => n.s - at < 330), key = L.map((n) => n.s).join() + (L[0] ? Math.max(0, Math.round((L[0].s - at) / 10)) : '');
  if (key !== lastN) { lastN = key; $('notes').innerHTML = L.map((n, i) => { const d = Math.round((n.s - at) / 10) * 10; return `<div class="note${n.hard ? ' hard' : ''}">${n.svg}<b>${n.label}</b>${i ? '' : `<small>${d > 0 ? d + ' m' : n.long ? 'długi' : 'teraz'}</small>`}</div>`; }).join(''); }
  const nx = noteEl[Math.max(said + 1, noteI)], ix = Math.max(said + 1, noteI); if (nx && g.mode === 'race' && nx.s - at < 26 + C.speed * 2.5) { said = ix; snd.say(nx.say); } if (said > noteI + 3) said = noteI;
}
// miejsce i odstępy; odległość zamieniona na sekundy według prędkości auta z tyłu
let fieldT = 0; function field(T) {
  const V = $('map').querySelectorAll('.v'); g.rivals.all.forEach((q, i) => { const p = mapPath(q.C.p[0], q.C.p[2]); V[i].removeAttribute('hidden'); V[i].setAttribute('cx', p[0].toFixed(1)); V[i].setAttribute('cy', p[1].toFixed(1)); }); for (let i = g.rivals.all.length; i < V.length; i++) V[i].setAttribute('hidden', '');
  const n = performance.now(); if (n - fieldT < 250) return; fieldT = n; const O = modes.order(), me = O.findIndex((o) => o.me), m = O[me]; put($('gate'), `Miejsce ${me + 1} z ${O.length}`);
  $('field').replaceChildren(...O.map((o, i) => { const li = document.createElement('li'), a = document.createElement('b'), b = document.createElement('b'), c = document.createElement('span'); a.textContent = i + 1; b.textContent = o.name; if (o.fin) c.textContent = 'meta'; else if (!o.me) { const d = o.s - m.s, t = Math.abs(d) / Math.max(12, d > 0 ? m.v : o.v); c.textContent = (d > 0 ? '−' : '+') + pl(Math.min(99, t), 1); } if (o.me) li.className = 'me'; li.append(a, b, c); return li; }));
}
// sylwetka auta z góry: żółte części działają gorzej, czerwone są do wymiany
function hurtUi(C) {
  const d = C.dmg, heat = C.heat > 0.55, q = (v) => (v > 0.5 ? 2 : v > 0.08 ? 1 : 0), Z = { front: Math.max(d.rad, d.eng), rear: d.gear, body: Math.max(d.susp, d.body * 0.6), ['w' + d.at]: d.wheel }, key = Object.entries(Z).map(([k, v]) => k + q(v)).join() + heat; if (key === hurtS) return; hurtS = key; const on = worst(d) > 0.08; $('hurt').hidden = !on; if (!on) return;
  for (const e of $('hurt').querySelectorAll('path')) e.setAttribute('class', ['', 'm', 'h'][q(Z[e.dataset.p] || 0)]); $('hurtt').textContent = [heat && 'Silnik się grzeje', d.wheel > 0.5 && 'Kapeć', d.gear > 0.5 && 'Skrzynia', d.susp > 0.5 && 'Zawieszenie'].filter(Boolean).slice(0, 2).join('\n'); if (heat && !hot) { hot = true; toast('Chłodnica cieknie, silnik się grzeje', 'bad', 2400); }
}
const inp = new Input((a) => {
  if (a === 'driving') return (ui === 'race' && $('panel').hidden) || ui === 'walk'; if (ui === 'walk' && (a === 'use' || a === 'hood')) walk.act(a); if (ui === 'race' && g.roam) { if (a === 'use') city.act(); if (a === 'map') { if (g.mode === 'pause') pause(false); else city.map(); } } if (a === 'fps') { g.fps = !g.fps; $('fps').hidden = !g.fps; fpsT = 1; } if (a === 'mute') { S.snd = !S.snd; snd.setOn(S.snd); keep(); menu(); }
  if (a === 'ok') { if (ui === 'walk') walk.act('use'); else if (ui === 'menu' && $('panel').hidden) { if (!$('go').disabled) modes.go(); } else if (!$('panel').hidden) { const c = $('card'), f = document.activeElement; (c.contains(f) && f.tagName === 'BUTTON' ? f : c.querySelector('button'))?.click(); } }
  if (a === 'pause') { if (ui === 'walk') stroll(false); else if (ui === 'garage' && $('panel').hidden) { if (g.garage.job) $('jstop').click(); else shop.exit(false); } else if (!$('panel').hidden && g.mode !== 'pause' && ui !== 'done') { tutor.closed(); $('panel').hidden = true; } else if (g.mode === 'pause') pause(false); else pause(true); }
  if (ui !== 'race') return; if (a === 'reset') g.reset(); if (a === 'cam') view(g.view === 3 ? S.ext : (g.view + 1) % 3); if (a === 'views') view((g.view + 1) % 4); if (a === 'cockpit') view(g.view === 3 ? S.ext : 3);
  if (a === 'auto') { gearbox(!S.man); toast(S.man ? 'Skrzynia ręczna: C w dół, V w górę' : 'Skrzynia automatyczna'); } if (a === 'up' || a === 'down') shift(a === 'up' ? 1 : -1); if (a === 'restart') again();
});
g.input = (C, dt) => { const i = inp.read(C, dt); i.me = 1; C.revs = i.gas; tutor.see(i); const l = LEVELS[g.mode === 'fabula' ? 'hard' : S.lvl]; if (l.follow)   /* fabuła zawsze bez pomocy, niezależnie od menu */
   i.key = i.steer; i.steer = assistSteer(C, i.steer, l); return g.mode === 'race' && prof ? assistBrake(C, i, prof, l.brake) : i; };
let prof = null; function helper() { prof = LEVELS[S.lvl].brake && g.T && !g.roam && !g.T.loop ? speedProfile(g.T, g.car.spec) : null; }
const view = (v) => { g.view = S.view = v; if (v < 3) S.ext = v; keep(); };
const gearbox = (on) => { S.man = g.stick = on; $('tu').hidden = $('td').hidden = !on; keep(); };
// pierwsze wciśnięcie C albo V samo włącza ręczną skrzynię
function shift(d) { if (!S.man) { gearbox(true); toast('Skrzynia ręczna: C w dół, V w górę, G: automat', '', 2600); } if (g.mode === 'race') g.car.want = d; }
for (const [id, d] of [['tu', 1], ['td', -1]]) $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); shift(d); });
const place = (job = false) => { const w = innerWidth, h = innerHeight; g.offset = job ? [0, 0] : w <= 760 || w / h < 1 ? [0, 0.3] : [-(h <= 560 ? 0.26 : 208 / w), 0]; };
addEventListener('resize', () => { g.resize(); place(!!g.garage.job); }); document.addEventListener('visibilitychange', () => { snd.hide(document.hidden); if (document.hidden) pause(true); });
// pokaz: jazda botem, przydatna do testów (game.auto())
g.modes = null; g.auto = (sk = 0.86) => { const b = makeBot(g.T, g.car.spec, sk); g.demo = true; g.input = (C, dt) => b(C, dt); }; g.go = start;

const modes = g.modes = new Modes({ orders: () => shop.orders, junk: () => shop.junk, test: () => !!onTest(S.map), garage, g, db, S, snd, keep, panel, menu, proj, fmt, cash, esc, toMenu, start, load, tools: () => shop.tools, busy: () => busy, ui: () => ui, toast: (t, k, ms) => (ui === 'race' ? toast(t, k, ms) : note(t, k, ms)) });
const city = g.city = new City({ g, db, S, snd, keep, panel, toast, fmt, cash, garage, toMenu, describe, ride: () => modes.go(), ui: () => ui, notes: (l) => { noteEl = l; noteI = 0; said = -1; lastN = ''; $('notes').innerHTML = ''; } });
const note = (t, k, ms) => { const d = document.createElement('div'); d.className = 't ' + k; d.textContent = t; $('gtoast').replaceChildren(d); setTimeout(() => d.remove(), ms); };
const shop = new Shop({ guide: (tab) => guide.open(topicFor(tab)), modes: () => modes, g, snd, db, S, keep, panel, place, toast: note, onExit: (go) => { ui = 'menu'; g.setCar(proj()); toMenu(); if (go === 'tor') { S.mode = 'solo'; S.map = S.surf === 'torsz' ? 'torsz' : 'tor'; keep(); menu(); ride(S.map).then(() => modes.go()); return; } if (go && go !== 'city' && MAPS[S.map].loop) { S.map = 'bory'; keep(); menu(); } if (go === 'city') { S.mode = 'free'; keep(); menu(); } else if (go && S.mode === 'free') { S.mode = 'solo'; keep(); menu(); } if (go && go !== 'city' && order()) { S.mode = 'solo'; S.map = order().map; keep(); menu(); } if (go) { if (S.mode === 'cup' && !modes.cup) { S.mode = 'solo'; keep(); menu(); } ride(modes.want()).then(() => modes.go()); } } });
// wyjazd z garażu: brama zasłania ekran, dopóki droga się nie wczyta
async function ride(id) { const w = $('ride'); if (id !== g.mapId || busy) { w.hidden = false; w.lastElementChild.textContent = MAPS[id].city ? 'Wyjazd na miasto' : MAPS[id].name; } try { await load(id); } finally { w.hidden = true; } }
const walk = new Walk({ G: g.garage, canvas: $('view'), inp, tools: shop.tools, projects: () => [...db.projects].sort((a, b) => isClient(b) - isClient(a)), current: proj, about: (p) => { const n = shop.faults.need(p).length; return shop.brief(p) + (n ? `, do naprawy: ${n}` : ''); }, choose: (id) => { S.car = id; keep(); g.garage.setCar(proj()); }, inv: () => db.inv, grab: (w) => shop.wrench(w), tune: (k, zone, side) => { stroll(false); if (zone) g.garage.at(zone, side); if (k) shop.nav(k); }, drive: () => { if (shop.ready()) { stroll(false); shop.exit('city'); } }, leave: () => stroll(false) });
function stroll(on) { ui = on ? 'walk' : 'garage'; if (on) { shop.stroll(true); walk.open(); } else { walk.close(); shop.stroll(false); } }
// poradnik: w trakcie jazdy tylko czyta się go, a z menu i garażu prowadzi prosto do działu
const guide = new Guide({ panel, card: $('card'), touch: TOUCH, car: proj, facts: { fee: SERVICE, sell: SELL, gun: GUN }, can: () => (ui === 'menu' && !g.loading && !busy) || ui === 'garage', shut: () => { $('panel').hidden = true; if (ui === 'garage') ($('gtabs').hidden ? $('gguide') : $('gtabs').querySelector('.ask'))?.focus({ preventScroll: true }); }, go: (tab) => { if (ui === 'garage') { $('panel').hidden = true; shop.nav(tab); } else garage(tab); } });
$('gguide').onclick = () => guide.open();
$('gwalk').onclick = () => { if (!g.garage.job) stroll(true); };
g.shop = shop; g.walk = walk; menu(); place(); quality(); const linked = location.hash.length > 1, progress = new Progress({ db, key: KEY, panel, cash, freeze: () => { g.manual = true; } }); $('card').addEventListener('click', (e) => progress.click(e)); modes.invited(); progress.arrive();
// link z zaproszeniem albo z zapisem wklejony w otwartej już grze: przeglądarka sama nie przeładuje strony
addEventListener('hashchange', () => { if (location.hash.startsWith(INV) || location.hash.startsWith(TEAM) || location.hash.startsWith(TAG)) { keep(); location.reload(); } });
// samouczek; zaproszenie do pokoju i wczytywanie postępów mają pierwszeństwo, wtedy powitanie czeka do następnego razu
const tutor = g.tutor = new Tutor({ g, db, S, inp, snd, fresh, touch: TOUCH, ui: () => ui, shop, keep, panel, menu, toMenu, garage, toast, frail: () => modes.frail(), ride: () => fonts.then(() => ride(modes.want())), start: () => modes.go() }); if ($('panel').hidden && !linked) tutor.welcome();
// napisy na autach i banerach rysuje canvas, więc krój musi być gotowy wcześniej
const fonts = Promise.race([Promise.all(['700', '800'].map((w) => document.fonts.load(`${w} 40px "Saira Extra Condensed"`, 'ŁOŚ 15'))).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]); fonts.then(() => load(modes.want()));
let last = performance.now(); function loop(now) { requestAnimationFrame(loop); if (g.manual) return; const dt = (now - last) / 1000; last = now; step(dt); }
let fpsT = 0, engSpec = null; function step(dt) { if (g.fps && (fpsT += dt) > 0.5) { fpsT = 0; const i = g.r.info.render; $('fps').textContent = `${Math.round(1000 / g.frames.ms)} kl./s, poziom ${g.step0}, gęstość ${Math.round(g.dyn * g.q.scale * 100)}%, ${g.gpu?.ms ? `karta ${pl(g.gpu.ms, 1)} ms, ` : ''}${i.calls} wywołań, ${Math.round(i.triangles / 1000)} tys. trójkątów`; } inp.poll(); g.frame(dt); modes.frame(performance.now()); tutor.frame(dt); if (g.car && !g.loading) { if (ui === 'race' && g.mode !== 'pause') hud(); if (ui === 'garage' || ui === 'walk') { shop.frame(dt); if (shop.ear.frame(dt)) engSpec = null; else if (g.garage.spec !== engSpec) snd.engine(engSpec = g.garage.spec); } if (!shop.ear.C) snd.update(g.car, g.mode === 'garage' && g.garage.rev > 0 && g.garage.rev < 2.6 ? 'count' : g.story?.drive && !g.story.drive.over ? 'race' : g.story?.running ? 'count' : g.mode, g.mode === 'pause' || !!g.story?.drive?.paused); } } g.step = step; requestAnimationFrame(loop);
