// Prolog trybu fabularnego „Dwadzieścia minut”: serwis, karta, „Dojedzie?”, odjazd i radio. Rysuje w silniku gry (mode 'fabula').
import * as THREE from '../../vendor/three.module.js';
import { stepCar, placeCar, STEP } from '../auto/physics.js';
import { makeBot } from '../wyscig/bot.js';
import { loadActor } from './postac.js';
import { buildNieb } from './niebieska.js';
import { frame, buildService } from './serwis.js';
import { Voice, mouths } from './dzwiek.js';
import { loadProps } from './rekwizyty.js';

const NOIN = { gas: 0, brake: 0, steer: 0, hand: 1 };
export const JOBS = { kolo: ['Koło przednie', 8], zawieszenie: ['Zawieszenie', 9], skrzynia: ['Skrzynia biegów', 11] };
export const LINES = {
  b1: ['szef', 'Dwadzieścia minut. Ani jednej więcej.'], l1: ['lena', 'Przednie koło wyje w łukach. Na dziurach dobija. I trójka mi wyskakuje.'], b2: ['szef', 'Wszystkiego nie zdążysz. Wybieraj.'],
  l2: ['lena', 'Jestem pierwsza, ale tylko o cztery sekundy. Spóźnimy się z serwisu i po prowadzeniu.'], b3: ['szef', 'Pięć minut! Kończ to, co masz w rękach! Już!'], b4: ['szef', 'Podpisz. Resztę biorę na siebie.'],
  l3: ['lena', 'Dojedzie?'], l4: ['lena', 'To mi wystarczy.'], l5: ['lena', 'Jasne.'], m1: ['marek', 'Dojedzie.'],
  r1: ['spiker', 'Zapora, pierwszy międzyczas. Rudzka, najlepszy czas.'], r2: ['spiker', 'Drugi międzyczas! Rudzka prowadzi o sześć sekund!'], r3: ['spiker', 'Numer siedem, zgłoś się. Numer siedem…'], r4: ['spiker', 'Stop odcinek! Powtarzam, stop odcinek!'], b5: ['szef', 'Daj mi tę kartę.'],
};
const NAMES = { szef: 'Szef', lena: 'Lena', marek: 'Marek', spiker: 'Radio' };
const lerp = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
class Quit extends Error {}

export class Prolog {
  constructor({ g, snd, onExit }) { Object.assign(this, { g, snd, onExit, waits: [], t: 0, actors: {}, driving: false, acc: 0 }); }

  async open(progress = () => {}) {
    const g = this.g, T = g.T; g.story = this; this.ui(); this.voice = new Voice(this.snd);
    // serwis stoi kawałek za startem, z dala od bramy
    g.setCar('delta', 0); g.view = 0; const C = g.car; C.frail = 0; placeCar(C, T.startS + 70, 0); for (let i = 0; i < 90; i++) stepCar(C, NOIN, STEP, null); g.race.started = false; g.save(); g.acc = 0; g.mode = 'fabula'; g.camReset = true; g.offset = null; g.cam.clearViewOffset();
    this.shot = { from: [10, 5, 9], to: [10, 5, 9], look: [0.6, 0.4, 0.6], fov: 44, dur: 1, t: 0 };
    g.visual(0); const root = g.mesh.root; root.updateMatrixWorld(true); this.F = frame(T, root.position, root.quaternion);
    this.car = buildNieb(); this.ground = root.worldToLocal(g.mesh.wheels[0].pivot.getWorldPosition(new THREE.Vector3())).y - C.spec.wheelR; this.car.car.position.set(0, this.ground, -0.08); root.add(this.car.car);
    this.car.M.blue.color.set('#0668bd'); this.car.M.blue.envMapIntensity = 0.65; this.lights(false);
    const props = await loadProps(); if (this.dead) return; this.group = new THREE.Group(); g.scene.add(this.group); this.service = buildService(this.F, props); this.group.add(this.service.group);
    this.beam = g.beam?.intensity; this.fill = g.fill?.intensity; this.headlamps(false); progress(0.3);
    let n = 0; await Promise.all(['szef', 'lena', 'marek'].map(async (who) => { const a = this.actors[who] = await loadActor(who); this.group.add(a.root); a.root.visible = false; progress(0.3 + (++n) * 0.18); }));
    await Promise.all(Object.keys(LINES).map((k) => this.voice.load('fabula/' + k)));
    if (this.dead) return; this.car.wheels.reduce((best, w) => { const p = w.g.getWorldPosition(new THREE.Vector3()).sub(this.F.A), s = p.dot(this.F.rt) + p.dot(this.F.fw) * 0.5; if (!best || s > best[0]) { this.off = w; return [s]; } return best; }, null);
    g.r.compile(g.scene, g.cam); progress(1);
    this.run().catch((e) => { if (!(e instanceof Quit)) { console.error(e); this.close(); } });
  }

  // ---------- klatka ----------
  frame(dt) {
    this.t += dt; this.shot.t += dt; const g = this.g, C = g.car;
    if (this.driving) {
      this.acc += dt; let k = 0; while (this.acc >= STEP && k++ < 14) { this.acc -= STEP; g.save(); const inp = this.go ? this.bot(C, STEP) : NOIN; stepCar(C, inp, STEP, g.world); } if (k >= 14) this.acc = 0; g.acc = this.acc;
      for (const w of this.car.wheels) w.g.rotation.x += (C.fwd || 0) * dt / w.R;
    } else g.acc = 0;
    for (const a of Object.values(this.actors)) if (a.root.visible) { this.speak(a); a.update(dt); }
    this.pose?.(dt);
    for (const w of this.waits.slice()) { w.t -= dt; if (w.t <= 0) this.done(w); }
    for (const c of g.mesh.root.children) if (c !== this.car.car) c.visible = false;
  }
  // wołane przez silnik zamiast kamery za autem
  camera(c) {
    if (!this.service) return;
    const s = this.shot, F = this.F; let k = Math.min(1, s.t / s.dur); if (!s.linear) k = ease(k);
    const P = (this._p ||= new THREE.Vector3()), L = (this._l ||= new THREE.Vector3()), key = this.service.key; let fov = s.fov, keyI = 0;
    if (s.face) {
      const a = this.actors[s.face], H = a.head(L), ang = a.root.rotation.y, fx = Math.sin(ang), fz = Math.cos(ang), d = lerp(s.dist[0], s.dist[1], k);
      P.set(H.x + fx * d - fz * s.side, H.y + (s.up || 0), H.z + fz * d + fx * s.side); L.x += -fz * (s.pan || 0); L.z += fx * (s.pan || 0); L.y -= 0.07; keyI = 1.1;
      key.position.set(H.x + fx * 0.9 + fz * 0.7, H.y + 0.35, H.z + fz * 0.9 - fx * 0.7);
    } else if (s.car) {
      const root = this.g.mesh.root; root.updateMatrixWorld(true); root.localToWorld(P.set(lerp(s.car[0], s.to[0], k), this.ground + lerp(s.car[1], s.to[1], k), lerp(s.car[2], s.to[2], k))); root.localToWorld(L.set(0, this.ground + 0.6, s.ahead ?? 0.6));
      P.y = Math.max(P.y, this.g.T.heightAt(P.x, P.z) + 0.35);
    } else if (s.eye) { P.copy(s.eye); L.copy(this.g.mesh.root.position); L.y += 0.6; fov = lerp(s.fov, s.fov2 ?? s.fov, k); } else {
      F.at(lerp(s.from[0], s.to[0], k), lerp(s.from[1], s.to[1], k), lerp(s.from[2], s.to[2], k), P); F.at(s.look[0], s.look[1], s.look[2], L);
    }
    key.intensity = keyI;
    if (s.shake) { P.x += (Math.sin(this.t * 13.1) + Math.sin(this.t * 7.3)) * s.shake; P.y += (Math.sin(this.t * 11.7) + Math.sin(this.t * 5.1)) * s.shake; }
    // wąski ekran: szerszy kąt, żeby postać nie wychodziła z kadru
    if (c.aspect < 1.5) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.5 / c.aspect) * 180 / Math.PI;
    c.up.set(0, 1, 0); c.position.copy(P); c.fov = fov; c.lookAt(L); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  cut(shot) { this.shot = { fov: 36, dur: 4, to: shot.from, ...shot, t: 0 }; if (this.g.post) this.g.post.first = true; }
  close_(who, o = {}) { this.cut({ face: who, dist: [1.35, 1.1], side: 0.35, fov: 32, dur: 5, ...o }); }

  // ---------- aktorzy ----------
  place(who, x, z, face, move, speed = 1) { const a = this.actors[who]; this.F.at(x, 0, z, a.root.position); a.root.rotation.y = this.F.yaw + face; a.root.visible = true; a.was = a.move = null; a.play(move, Math.random() * 2, speed); a.update(0.001); a.ground(); a.mood = {}; return a; }
  hide() { for (const a of Object.values(this.actors)) a.root.visible = false; this.pose = null; }
  speak(a) { const s = a.speech; if (!s) return; const i = Math.floor((this.t - s.at) * 30), m = s.m[i]; a.mouth = m?.[0] || null; a.open = m?.[1] || 0; if (i >= s.m.length) a.speech = null; }
  trio() { this.hide(); this.place('szef', 2.45, 2.3, 2.85, 'stoi'); this.place('lena', 2.15, -0.55, -0.1, 'stoi'); this.place('marek', 1.4, 1.25, Math.PI / 2, 'kuca'); }

  // ---------- scenariusz ----------
  // nieczekane przejścia (fade) też są odrzucane przy wyjściu: pusty catch, żeby nie leciały do konsoli
  wait(sec) { const p = this.dead ? Promise.reject(new Quit()) : new Promise((ok, no) => this.waits.push({ t: sec, ok, no })); p.catch(() => {}); return p; }
  done(w) { const i = this.waits.indexOf(w); if (i < 0) return; this.waits.splice(i, 1); w.ok(); }
  async say(key, { sub = true } = {}) {
    const [who, text] = LINES[key], radio = who === 'spiker', h = await this.voice.play('fabula/' + key, { radio, gain: radio ? 1.3 : key === 'b3' ? 1.15 : 1 });
    const len = h?.length ?? Math.max(1.4, text.length * 0.07), a = this.actors[who];
    if (a && h) a.speech = { at: this.t, m: mouths(text, h.buffer.getChannelData(0), h.buffer.sampleRate) };
    if (sub) this.sub(NAMES[who], who, text);
    await this.wait(len + 0.3); if (h) { try { h.src.stop(); } catch {} } if (a) { a.speech = null; a.mouth = null; a.open = 0; } this.sub();
  }
  async run() {
    const F = this.F, v = this.voice, W = this.off; this.amb = await v.play('loop-amb-forest-1', { loop: true, gain: 0.35 });
    // serwis
    this.trio(); W.g.visible = false; this.cut({ from: [9.5, 4.6, 8.8], to: [5.0, 1.9, 4.8], look: [0.6, 0.5, 0.6], fov: 42, dur: 7 }); this.fade(false, 1.4); this.title('NA STYK', 'Prolog: dwadzieścia minut');
    await this.wait(4.2); this.title(); this.caption('Jesień 1988. Serwis przed ostatnim odcinkiem.'); await this.wait(2.6); this.caption();
    const lena = this.actors.lena, szef = this.actors.szef;
    this.close_('szef', { pan: -0.1 }); szef.play('gada'); szef.mood = { frown: 0.35 }; await this.say('b1');
    this.close_('lena', { side: -0.35, pan: 0.1 }); lena.play('gada'); lena.mood = { frown: 0.15, worry: 0.4 }; szef.play('stoi'); await this.say('l1');
    this.close_('szef', { side: -0.3, dist: [1.05, 0.95], pan: 0.08 }); lena.play('stoi'); szef.play('nerwy'); await this.say('b2'); szef.play('stoi');
    // karta: dwie z trzech napraw
    this.trio(); this.cut({ from: [3.6, 1.8, -2.3], to: [3.1, 1.6, -1.8], look: [0.8, 0.8, 1.2], fov: 36, dur: 20 });
    const done = await this.card(); this.left = Object.keys(JOBS).find((k) => !done.includes(k));
    // praca
    const marek = this.actors.marek; let min = 20;
    const work = async (job, shot, moves, line, extra) => {
      marek.play(moves, 0, 1.25); this.cut(shot); const sfx = this.workSfx(job), from = min, to = min - JOBS[job][1]; min = to; this.clock(from, to, 7, JOBS[job][0]);
      await this.wait(2.2); if (line) await line(); else await this.wait(3); extra?.(); await this.wait(0.8); sfx(); };
    this.trio(); this.place('lena', 2.3, -0.9, 0.2, 'stoi'); this.place('szef', 2.9, 3.2, 3.4, 'stoi');
    await work(done[0], { from: [3.0, 1.2, 2.9], to: [2.6, 1.0, 2.5], look: [1.0, 0.55, 1.25], fov: 40, dur: 7 }, 'robi', async () => { this.actors.lena.play('smutna'); await this.say('l2'); });
    await work(done[1], { from: [1.65, 0.95, 0.0], to: [1.6, 0.8, 0.35], look: [0.85, 0.4, 1.4], fov: 40, dur: 8 }, 'robi', async () => { this.close_('szef', { dist: [1.2, 0.85], side: 0.15, up: -0.12, shake: 0.006, fov: 34, dur: 3 }); this.actors.szef.play('zly'); this.actors.szef.mood = { frown: 1 }; await this.say('b3'); });
    this.clock();
    // podpis
    this.trio(); this.place('marek', 1.9, 1.0, 0.5, 'pisze'); this.place('szef', 2.5, 2.5, 3.6, 'stoi');
    this.cut({ from: [3.4, 1.7, -1.6], to: [3.0, 1.55, -1.2], look: [1.2, 0.9, 1.4], fov: 36, dur: 12 }); await this.sign(done);
    // „Dojedzie?”
    this.hide(); this.place('lena', 2.15, -0.55, -0.1, 'stoi').mood = { worry: 0.7 }; this.close_('lena', { dist: [1.2, 0.75], side: 0.12, fov: 30, dur: 6 }); await this.wait(2.4); await this.say('l3');
    this.hide(); this.place('marek', 2.0, 0.9, 0.55, 'smutny').mood = { worry: 0.5 }; this.close_('marek', { side: -0.28, pan: 0.08 });
    this.answer = await this.choose('Co odpowiadasz?', [['yes', '„Dojedzie.”'], ['silent', 'Milczysz']]);
    if (this.answer === 'yes') { await this.say('m1'); } else await this.wait(2.6);
    this.hide(); const l = this.place('lena', 2.15, -0.55, -0.1, 'stoi'); this.close_('lena', { dist: [1.0, 0.95], side: -0.2, fov: 30 }); await this.wait(0.7); if (this.answer === 'yes') l.mood = { smile: 0.3 }; else l.mood = { frown: 0.2 }; await this.say(this.answer === 'yes' ? 'l4' : 'l5'); await this.wait(0.4);
    // dwa stuknięcia w dach
    await this.fade(true, 0.35); this.hide(); W.g.visible = true; this.service.props.visible = false;
    const k = this.place('lena', -1.08, -0.12, -Math.PI / 2, 'puka');
    const roof = new THREE.Vector3(), pole = F.rt.clone().multiplyScalar(-1).add(new THREE.Vector3(0, -0.4, 0)).addScaledVector(F.fw, -0.4), t0 = this.t;
    let hits = 0; this.pose = () => { const t = this.t - t0, beats = [1.3, 1.85]; const up = t < 0.5 ? 0.2 : Math.min(0.14, ...beats.map((b) => Math.abs(t - b) * 0.55)); const root = this.g.mesh.root; root.updateMatrixWorld(true); root.localToWorld(roof.set(0.46, this.ground + 1.1 + up, -0.3)); k.reach(roof, pole, ease(Math.min(1, t / 0.7)) * (t > 2.5 ? Math.max(0, 1 - (t - 2.5) * 2) : 1)); if (hits < 2 && t >= beats[hits]) { hits++; v.knock(); } };
    this.cut({ from: [1.15, 1.85, 1.1], to: [0.9, 1.75, 0.75], look: [-0.75, 1.15, -0.2], fov: 40, dur: 3.2 }); this.fade(false, 0.4); await this.wait(3.1);
    // rozruch i odjazd
    await this.fade(true, 0.4); this.hide(); v.noise(0.1, { lo: 60, hi: 900, gain: 0.5, decay: 0.03 });
    this.cut({ car: [-2.0, 0.45, 4.6], to: [-1.5, 0.55, 3.7], fov: 34, dur: 4.5 }); this.fade(false, 0.5); await this.wait(0.5); await v.play('fabula/v6-rozruch', { gain: 0.9 }); await this.wait(1.1); this.lights('lamps'); await this.wait(0.4); this.headlamps(true); this.lights(true); await this.wait(2.2);
    this.driving = true; this.go = false; this.bot = makeBot(this.g.T, this.g.car.spec, 0.82); this.acc = 0;
    const eye = F.at(2.8, 1.1, -7); this.cut({ eye, fov: 38, fov2: 27, dur: 5 }); await this.wait(0.4); this.go = true; await v.play('fabula/v6-rusza', { gain: 0.9 }); await this.wait(4.4);
    // radio nad odcinkiem
    this.service.group.visible = false; const eng = await v.play('fabula/v6-jazda', { gain: 0.6, loop: true });
    this.cut({ car: [2.3, 1.1, -5.6], to: [-1.9, 0.8, -4.3], ahead: 2, fov: 46, dur: 6 }); await this.wait(0.6); await this.say('r1'); await this.wait(0.6);
    this.cut({ car: [-4.4, 0.7, 4.4], to: [-3.8, 1.0, 2.0], ahead: 0.3, fov: 40, dur: 5 }); await this.say('r2'); await this.wait(1.2);
    // cisza
    v.fade(eng, 0, 2.2); v.fade(this.amb, 0.1, 2); const g = this.g, C = g.car, T = g.T, s = Math.round(C.s) + 60, q = T.pointAt(s, -(T.w[Math.min(T.n - 1, s)] / 2) * 0.8, {});
    this.cut({ eye: new THREE.Vector3(q.x, T.heightAt(q.x, q.z) + 0.8, q.z), fov: 30, fov2: 40, dur: 6 }); v.noise(3.6, { lo: 700, hi: 5200, gain: 0.07 }); await this.wait(2.2); this.driving = false; await this.wait(0.8);
    await this.fade(true, 1.2); await this.say('r3'); await this.wait(0.8); v.noise(0.12, { lo: 500, hi: 6000, gain: 0.2 }); await this.say('r4');
    // z powrotem w serwisie
    this.service.group.visible = true; this.service.props.visible = true; g.mesh.root.visible = false; this.headlamps(false);
    this.place('szef', 1.55, 1.9, 2.7, 'stoi').mood = { frown: 0.6, worry: 0.6 }; this.place('marek', 1.0, 0.7, 0.45, 'stoi').mood = { worry: 1 };
    this.close_('marek', { side: -0.3, dist: [1.4, 1.1], dur: 4 }); this.fade(false, 1.2); await this.wait(2.4); this.close_('szef', { side: 0.45, dist: [1.15, 0.95], pan: -0.1 }); await this.say('b5'); await this.wait(1.0);
    await this.fade(true, 1); v.fade(this.amb, 0, 1.5);
    this.onDone?.({ left: this.left, answer: this.answer }); await this.end(); this.close();
  }

  workSfx(job) {
    const v = this.voice, seq = { kolo: ['gun-1', 'gun-2', 'tick-1', 'drop-1'], zawieszenie: ['spring-1', 'tick-2', 'spring-2', 'gun-3'], skrzynia: ['shaft-1', 'tick-3', 'pick-1', 'shaft-2'] }[job]; let i = 0, on = true;
    const next = () => { if (!on || this.dead) return; v.play(seq[i++ % seq.length], { gain: 0.5 }); this.wait(0.9 + (i % 3) * 0.35).then(next, () => {}); }; next(); return () => { on = false; };
  }
  lights(on) { const M = this.car.M, full = on === true; this.car.pop.visible = this.car.rally.visible = !!on; M.lamp.emissive.set(on ? '#fff1cc' : '#000000'); M.lamp.emissiveIntensity = full ? 3.5 : on ? 1.4 : 0; M.amber.emissiveIntensity = on ? 6 : 0.2; M.red.emissive.set('#ff1508'); M.red.emissiveIntensity = on ? 2.5 : 0.15; }
  headlamps(on) { const g = this.g; if (g.beam) { g.beam.intensity = on ? this.beam : 0; g.fill.intensity = on ? this.fill : 0; } }

  // ---------- ekran ----------
  ui() {
    const r = this.root = el('div'); r.id = 'story';
    this.veil = el('div', 'veil on'); this.titleEl = el('div', 'ttl'); this.capEl = el('div', 'cap'); this.subEl = el('div', 'sub'); this.clockEl = el('div', 'timer'); this.box = el('div', 'box');
    const bar = el('div', 'bar'), skip = el('button', null, 'Dalej'), out = el('button', null, 'Menu'); skip.onclick = () => this.skip(); out.onclick = () => this.close(); bar.append(skip, out);
    for (const e of [this.titleEl, this.capEl, this.subEl, this.clockEl, this.box]) e.hidden = true;
    r.append(this.veil, this.titleEl, this.capEl, this.subEl, this.clockEl, this.box, bar); document.body.append(r);
    this.key = (e) => { if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); } else if ((e.code === 'Space' || e.code === 'Enter') && !this.box.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.skip(); } };
    addEventListener('keydown', this.key, true);
  }
  skip() { const w = this.waits.slice().sort((a, b) => a.t - b.t).pop(); if (w) this.done(w); }
  fade(on, sec) { this.veil.style.transitionDuration = sec + 's'; this.veil.classList.toggle('on', on); return this.wait(sec); }
  title(a, b) { this.titleEl.hidden = !a; if (a) this.titleEl.replaceChildren(el('b', null, a), el('span', null, b)); }
  caption(t) { this.capEl.hidden = !t; this.capEl.textContent = t || ''; }
  sub(name, who, text) { this.subEl.hidden = !name; if (!name) return; this.subEl.className = 'sub ' + who; this.subEl.replaceChildren(el('b', null, name), el('p', null, text)); }
  clock(from, to, sec, job) {
    clearInterval(this.tick); this.clockEl.hidden = from === undefined; if (from === undefined) return; const t0 = this.t;
    const draw = () => { const m = lerp(from, to, Math.min(1, (this.t - t0) / sec)), mm = Math.floor(m); this.clockEl.replaceChildren(el('small', null, job), el('b', null, `${String(mm).padStart(2, '0')}:${String(Math.floor((m - mm) * 60)).padStart(2, '0')}`)); this.clockEl.classList.toggle('low', m <= 5); }; draw(); this.tick = setInterval(draw, 100);
  }
  sheet(done, onPick) {
    const list = el('div', 'jobs');
    for (const [id, [name, min]] of Object.entries(JOBS)) { const b = el('button', done.includes(id) ? 'ok' : null); b.dataset.job = id; b.append(el('i'), el('span', null, name), el('em', null, min + ' min')); if (onPick) b.onclick = () => onPick(id); else b.disabled = true; list.append(b); }
    return list;
  }
  card() {
    return new Promise((ok, no) => {
      const done = []; this.cancel = () => no(new Quit());
      const draw = () => { this.box.hidden = false; this.box.className = 'box card'; this.box.replaceChildren(el('h2', null, 'Karta serwisowa'), el('p', null, `Załoga nr 7, Rudzka. Zostało ${20 - done.reduce((a, k) => a + JOBS[k][1], 0)} z 20 minut.`), this.sheet(done, (id) => { if (done.includes(id)) done.splice(done.indexOf(id), 1); else if (done.length < 2) done.push(id); draw(); }));
        const go = el('button', 'go', done.length < 2 ? 'Wybierz dwie naprawy' : 'Do roboty'); go.disabled = done.length < 2; go.onclick = () => { this.box.hidden = true; ok(done); }; this.box.append(go); };
      draw();
    });
  }
  async sign(done) {
    let signed = false; this.box.hidden = false; this.box.className = 'box card';
    const line = el('div', 'podpis'), name = el('b', null, 'M. Zawada'); line.append(el('span', null, 'Podpis mechanika'), name);
    this.box.replaceChildren(el('h2', null, 'Karta serwisowa'), this.sheet(done), line); const said = this.say('b4');
    const go = el('button', 'go', 'Podpisz'); this.box.append(go); await new Promise((ok, no) => { this.cancel = () => no(new Quit()); go.onclick = () => { if (signed) return; signed = true; line.classList.add('on'); this.voice.noise(0.7, { lo: 1500, hi: 7000, gain: 0.08 }); go.disabled = true; ok(); }; });
    await said.catch(() => {}); await this.wait(1.2); this.box.hidden = true;
  }
  choose(title, options) {
    return new Promise((ok, no) => { this.cancel = () => no(new Quit()); this.box.hidden = false; this.box.className = 'box ask'; this.box.replaceChildren(el('h2', null, title)); for (const [id, text] of options) { const b = el('button', 'go', text); b.dataset.answer = id; b.onclick = () => { this.box.hidden = true; ok(id); }; this.box.append(b); } });
  }
  // autorzy tylko tych nagrań, które naprawdę są w tej wersji (publiczna nie ma plików z snd/el)
  async end() {
    const [voices, gtv, rozruch] = await Promise.all(['b1', 'v6-jazda', 'v6-rozruch'].map((n) => this.voice.load('fabula/' + n)));
    const credits = [voices ? 'Głosy wygenerowane w elevenlabs.io.' : '', 'Postacie: Microsoft Rocketbox (MIT).', gtv && rozruch ? 'Silnik: nagrania z freesound.org, Igipi (Sampling+ 1.0) i klankbeeld (CC BY 4.0).' : ''].filter(Boolean).join(' ');
    if (this.dead) throw new Quit();
    return new Promise((ok, no) => { this.cancel = () => no(new Quit()); this.box.hidden = false; this.box.className = 'box end'; const b = el('button', 'go', 'Do menu'); b.onclick = () => ok(); this.box.replaceChildren(el('h2', null, 'Ciąg dalszy nastąpi'), el('p', null, credits), b); });
  }

  close() {
    if (this.dead) return; this.dead = true; const g = this.g; removeEventListener('keydown', this.key, true); clearInterval(this.tick);
    for (const w of this.waits.splice(0)) w.no(new Quit()); this.cancel?.(); this.voice?.stop(); this.root.remove();
    this.headlamps(true); if (this.group) { this.group.removeFromParent(); this.group.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); } o.shadow?.map?.dispose(); o.skeleton?.dispose(); }); }
    this.car?.car.removeFromParent(); this.car?.car.traverse((o) => { o.geometry?.dispose(); }); if (g.mesh) g.mesh.root.visible = true; g.story = null; g.mode = 'menu'; this.onExit?.();
  }
}
