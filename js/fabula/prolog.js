// Prolog trybu fabularnego „Dwadzieścia minut”: serwis, karta, „Dojedzie?”, odjazd i radio. Rysuje w silniku gry (mode 'fabula').
import * as THREE from '../../vendor/three.module.js';
import { stepCar, placeCar, STEP } from '../auto/physics.js';
import { makeBot } from '../wyscig/bot.js';
import { loadActor } from './postac.js';
import { buildNieb } from './niebieska.js';
import { frame, buildService } from './serwis.js';
import { Voice, mouths } from './dzwiek.js';
import { loadProps } from './rekwizyty.js';
import { Repair } from './naprawa.js';
import { Crash } from './wypadek.js';
import { Drive } from './jazda.js';

const NOIN = { gas: 0, brake: 0, steer: 0, hand: 1 };
export const JOBS = { kolo: ['Koło przednie', 8], zawieszenie: ['Zawieszenie', 9], skrzynia: ['Skrzynia biegów', 11] };
export const LINES = {
  b1: ['szef', 'Dwadzieścia minut. Ani jednej więcej.'], l1: ['lena', 'Przednie koło wyje w łukach. Na dziurach dobija. I trójka mi wyskakuje.'], b2: ['szef', 'Wszystkiego nie zdążysz. Wybieraj.'],
  l2: ['lena', 'Jestem pierwsza, ale tylko o cztery sekundy. Spóźnimy się z serwisu i po prowadzeniu.'], b3: ['szef', 'Pięć minut! Kończ to, co masz w rękach! Już!'], b4: ['szef', 'Podpisz. Resztę biorę na siebie.'],
  l3: ['lena', 'Dojedzie?'], l4: ['lena', 'To mi wystarczy.'], l5: ['lena', 'Jasne.'], m1: ['marek', 'Dojedzie.'],
  r1: ['spiker', 'Zapora, pierwszy międzyczas. Rudzka, najlepszy czas.'], r2: ['spiker', 'Drugi międzyczas! Rudzka prowadzi o sześć sekund!'], r3: ['spiker', 'Numer siedem, zgłoś się. Numer siedem…'], r4: ['spiker', 'Stop odcinek! Powtarzam, stop odcinek!'], b5: ['szef', 'Daj mi tę kartę.'],
};
const lerp = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k);
export const NAMES = { szef: 'Szef', lena: 'Lena', marek: 'Marek', spiker: 'Radio' };
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export class Quit extends Error {}

export class Prolog {
  constructor({ g, snd, onExit, io }) { Object.assign(this, { g, snd, onExit, io, waits: [], t: 0, actors: {}, driving: false, acc: 0 }); }

  get lines() { return LINES; }
  get names() { return NAMES; }

  async open(progress = () => {}) {
    const g = this.g, T = g.T; g.story = this; this.ui(); this.voice = new Voice(this.snd); this.flares = g.show.flares; g.show.flares = []; g.props.crowd(false);
    // serwis stoi kawałek za startem, z dala od bramy
    g.setCar('delta', 0); g.view = 0; const C = g.car; C.frail = 0; placeCar(C, T.startS + 70, 0); for (let i = 0; i < 90; i++) stepCar(C, NOIN, STEP, null); g.race.started = false; g.save(); g.acc = 0; g.mode = 'fabula'; g.camReset = true; g.offset = null; g.cam.clearViewOffset();
    this.shot = { from: [10, 5, 9], to: [10, 5, 9], look: [0.6, 0.4, 0.6], fov: 44, dur: 1, t: 0 };
    g.visual(0); const root = g.mesh.root; root.updateMatrixWorld(true); this.F = frame(T, root.position, root.quaternion);
    this.car = buildNieb(); this.ground = root.worldToLocal(g.mesh.wheels[0].pivot.getWorldPosition(new THREE.Vector3())).y - C.spec.wheelR; this.car.car.position.set(0, this.ground, -0.08); root.add(this.car.car);
    this.car.M.blue.color.set('#0668bd'); this.car.M.blue.envMapIntensity = 0.65; this.lights(false);
    const props = await loadProps(); if (this.dead) return; this.group = new THREE.Group(); g.scene.add(this.group); this.service = buildService(this.F, props); this.group.add(this.service.group, this.service.rig);
    this.beam = g.beam?.intensity; this.fill = g.fill?.intensity; this.headlamps(false); progress(0.3);
    let n = 0; await Promise.all(['szef', 'lena', 'marek'].map(async (who) => { const a = this.actors[who] = await loadActor(who); this.group.add(a.root); a.root.visible = false; progress(0.3 + (++n) * 0.18); }));
    await Promise.all(Object.keys(LINES).map((k) => this.voice.load('fabula/' + k)));
    if (this.dead) return; this.snd.engine({ ...g.car.spec, snd: 'r6', cyl: 6 }); this.car.wheels.reduce((best, w) => { const p = w.g.getWorldPosition(new THREE.Vector3()).sub(this.F.A), s = p.dot(this.F.rt) + p.dot(this.F.fw) * 0.5; if (!best || s > best[0]) { this.off = w; return [s]; } return best; }, null);
    g.r.compile(g.scene, g.cam); progress(1);
    this.run().catch((e) => { if (!(e instanceof Quit)) { console.error(e); this.close(); } });
  }

  // ---------- klatka ----------
  frame(dt) {
    const g = this.g, C = g.car; if (this.drive?.paused) return; this.t += dt; this.shot.t += dt;
    this.fix?.frame(dt);
    if (this.crash) this.crash.frame(dt);
    else if (this.drive) this.drive.frame(dt);
    else if (this.driving) {
      this.acc += dt; let k = 0; while (this.acc >= STEP && k++ < 14) { this.acc -= STEP; g.save(); let inp = this.go ? this.bot(C, STEP) : NOIN; if (this.flat) inp = { ...inp, gas: 1, brake: 0, hand: 0 }; stepCar(C, inp, STEP, g.world); } if (k >= 14) this.acc = 0; g.acc = this.acc;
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
      const root = this.g.mesh.root; root.updateMatrixWorld(true); root.localToWorld(P.set(lerp(s.car[0], s.to[0], k), this.ground + lerp(s.car[1], s.to[1], k), lerp(s.car[2], s.to[2], k))); const A = s.aim || [0, 0.6, s.ahead ?? 0.6]; root.localToWorld(L.set(A[0], this.ground + A[1], A[2])); if (s.lit) { root.localToWorld(key.position.set(s.lit[0], this.ground + s.lit[1], s.lit[2])); keyI = s.lit[3]; }
      P.y = Math.max(P.y, this.g.T.heightAt(P.x, P.z) + 0.35);
    } else if (s.eye) { P.copy(s.eye); if (s.eye2) P.lerp(s.eye2, k); if (this.crash) { L.copy(this.crash.body.p); if (s.off) L.add(s.off); } else { L.copy(this.g.mesh.root.position); L.y += 0.6; } fov = lerp(s.fov, s.fov2 ?? s.fov, k); } else {
      F.at(lerp(s.from[0], s.to[0], k), lerp(s.from[1], s.to[1], k), lerp(s.from[2], s.to[2], k), P); F.at(s.look[0], s.look[1], s.look[2], L);
    }
    key.intensity = keyI;
    if (s.shake) { P.x += (Math.sin(this.t * 13.1) + Math.sin(this.t * 7.3)) * s.shake; P.y += (Math.sin(this.t * 11.7) + Math.sin(this.t * 5.1)) * s.shake; }
    if (this.crash?.shake > 0.01) { const k = this.crash.shake * 0.09; P.x += Math.sin(this.t * 61) * k; P.y += Math.sin(this.t * 73) * k; L.y += Math.sin(this.t * 57) * k; }
    // wąski ekran: szerszy kąt, żeby postać nie wychodziła z kadru
    if (c.aspect < 1.5) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.5 / c.aspect) * 180 / Math.PI;
    c.up.set(0, 1, 0); c.position.copy(P); c.fov = fov; c.lookAt(L); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.fix?.draw(c);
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
    const [who, text, tel] = this.lines[key], radio = !!tel || who === 'spiker', h = await this.voice.play('fabula/' + key, { radio, gain: 1 });
    if (this.dead) throw new Quit(); const len = h?.length ?? Math.max(1.4, text.length * 0.07), a = this.actors[who];
    if (a && h) a.speech = { at: this.t, m: mouths(text, h.buffer.getChannelData(0), h.buffer.sampleRate) };
    if (sub) this.sub(this.names[who], who, text);
    await this.wait(len + 0.3); if (h) { try { h.src.stop(); } catch {} } if (a) { a.speech = null; a.mouth = null; a.open = 0; } this.sub();
  }
  async run() {
    const F = this.F, v = this.voice, W = this.off; this.amb = await v.play('loop-amb-forest-1', { loop: true, gain: 4 });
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
    let min = 20;
    const work = async (job) => {
      const from = min, to = min - JOBS[job][1]; min = to; this.hide(); await this.repair(job, from, to, done[0] === job);
    };
    await work(done[0]); this.trio(); this.place('lena', 2.3, -0.9, 0.2, 'stoi'); this.place('szef', 2.9, 3.2, 3.4, 'stoi'); this.actors.marek.play('robi', 0, 1.25);
    this.cut({ from: [3.4, 1.35, 1.9], to: [3.1, 1.25, 1.4], look: [1.6, 0.95, 0.2], fov: 40, dur: 7 }); this.actors.lena.play('smutna'); await this.wait(0.5); await this.say('l2');
    // szef krzyczy przez ramię, kiedy zegar naprawdę schodzi do pięciu minut, a gracz jeszcze kręci
    await work(done[1]); await (this.five ||= this.say('b3'));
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
    const k = this.place('lena', -0.98, -0.12, -Math.PI / 2, 'puka');
    this.knocks(k); this.cut({ from: [0.6, 1.6, 1.1], to: [0.35, 1.42, 0.8], look: [-0.45, 1.22, -0.16], fov: 34, dur: 3.2 }); this.fade(false, 0.4); await this.wait(3.1);
    // rozruch i odjazd
    await this.fade(true, 0.4); this.hide(); v.noise(0.1, { lo: 60, hi: 900, gain: 0.5, decay: 0.03 });
    this.cut({ car: [-2.0, 0.45, 4.6], to: [-1.5, 0.55, 3.7], fov: 34, dur: 4.5 }); this.fade(false, 0.5); await this.wait(0.5); await v.play('fabula/v6-rozruch', { gain: 0.9 }); await this.wait(1.1); this.lights('lamps'); await this.wait(0.4); this.headlamps(true); this.lights(true); await this.wait(2.2);
    this.driving = true; this.go = false; this.bot = makeBot(this.g.T, this.g.car.spec, 0.82); this.acc = 0;
    const eye = F.at(2.8, 1.1, -7); this.cut({ eye, fov: 38, fov2: 27, dur: 5 }); await this.wait(0.4); this.go = true; await v.play('fabula/v6-rusza', { gain: 0.9 }); await this.wait(4.4);
    // gracz prowadzi jako Lena; radio odzywa się na międzyczasach
    await this.fade(true, 0.35); this.service.group.visible = false; this.flood(null); await this.ride(); const g = this.g, eng = await v.play('fabula/v6-jazda', { gain: 0.9, loop: true }), road = await v.play('loop-gravel-1', { gain: 0.35, loop: true });
    await this.accident(eng, road); await this.wait(0.5); v.noise(0.12, { lo: 500, hi: 6000, gain: 0.2 }); await this.say('r4');
    // z powrotem w serwisie
    this.service.group.visible = true; this.service.props.visible = true; this.flood('serwis'); this.crash.phase = 'idle'; this.crash.steam = false; this.crash.shake = 0; g.mesh.root.visible = false; this.headlamps(false);
    this.place('szef', 1.55, 1.9, 2.7, 'stoi').mood = { frown: 0.6, worry: 0.6 }; this.place('marek', 1.0, 0.7, 0.45, 'stoi').mood = { worry: 1 };
    this.close_('marek', { side: -0.3, dist: [1.4, 1.1], dur: 4 }); this.fade(false, 1.2); await this.wait(2.4); this.close_('szef', { side: 0.45, dist: [1.15, 0.95], pan: -0.1 }); await this.say('b5'); await this.wait(1.0);
    await this.fade(true, 1); v.fade(this.amb, 0, 1.5);
    this.onDone?.({ left: this.left, answer: this.answer }); await this.end(); this.close();
  }

  async ride() {
    const d = this.drive = new Drive(this, this.io); this.fade(false, 0.5); this.title('LENA', 'Ostatni odcinek. Teraz Ty prowadzisz'); this.wait(2.6).then(() => { this.title(); if (this.drive === d) d.hint(help, 5); }, () => {});
    const help = this.io.pad ? 'Gaz i skręt pod kciukami. Prowadzenie wisi na czterech sekundach.' : 'Strzałki lub WSAD, spacja: ręczny, R: powrót na drogę, T: kamera, Esc: pauza';
    try { await new Promise((ok, no) => { this.cancel = () => no(new Quit()); d.done = ok; }); if (d.calls) await d.calls; } finally { this.caption(); this.title(); d.close(); this.drive = null; }
  }
  // gracz sam dokręca śruby; zegar serwisu idzie za robotą, nie za czasem na ścianie
  async repair(job, from, to, first) {
    const f = this.fix = new Repair(this, job); this.cut(f.shot); this.clock(() => { const m = lerp(from, to, f.part); if (m <= 5 && !first && !this.five) { this.five = this.say('b3'); this.five.catch(() => {}); } return m; }, null, 0, JOBS[job][0]); if (first) this.caption('Przytrzymaj na śrubie i puść w zielonym polu. Klawiatura: spacja.');
    try { await new Promise((ok, no) => { this.cancel = () => no(new Quit()); f.ok = ok; }); this.caption(); await this.wait(0.7); } finally { f.close(); this.fix = null; }
  }
  // pięść puka kłykciami w prawdziwą blachę: wysokość dachu z promienia, dłoń poprawiana o najniższy punkt skóry
  knocks(k) {
    const v = this.voice, F = this.F, root = this.g.mesh.root, t0 = this.t, beats = [1.3, 1.8], V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), pole = F.rt.clone().multiplyScalar(-1).add(V3(0, -0.4, 0)).addScaledVector(F.fw, -0.4), want = V3(), low = V3(), ray = new THREE.Raycaster();
    root.updateMatrixWorld(true); const base = root.localToWorld(V3(0.3, this.ground + 1.12, -0.14)), y = k.root.rotation.y, ahead = V3(Math.sin(y), 0, Math.cos(y)), right = V3(-ahead.z, 0, ahead.x);
    const fist = (up, w) => { const a = 0.5 - Math.min(1, up / 0.09) * 0.45; k.reach(want, pole, w); k.palm(ahead.clone().multiplyScalar(Math.cos(a)).add(V3(0, -Math.sin(a), 0)), right, [1.15, 1.75, 1.0], -0.6, w); };
    const sheet = () => (ray.set(V3(low.x, base.y + 1, low.z), V3(0, -1, 0)), ray.intersectObject(this.car.car, true)[0]?.point.y) ?? base.y;
    // próba na sucho: jak wysoko nad blachą ma być nadgarstek, kiedy skóra jej dotyka
    const keep = k.bones.map((b) => b.quaternion.clone()); k.lean(F.fw, 0.3); let hits = 0, lift = 0.1, roof = base.y; for (let i = 0; i < 6; i++) { want.copy(base).y = roof + lift; fist(0, 1); k.handLow(low); roof = sheet(); lift += roof + 0.001 - low.y; } k.bones.forEach((b, i) => b.quaternion.copy(keep[i]));
    // cień styku: bez niego pięść na lakierze wygląda, jakby wisiała; rośnie i ciemnieje, gdy dłoń schodzi do blachy
    const c = document.createElement('canvas'); c.width = c.height = 64; { const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.95)'); q.addColorStop(0.45, 'rgba(0,0,0,.6)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); }
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.17), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: '#000', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })); dark.rotation.set(-Math.PI / 2, 0, y, 'YXZ'); this.service.group.add(dark); this.dark = dark;
    this.pose = () => {
      const t = this.t - t0, up = Math.min(0.09, ...beats.map((b) => Math.max(0, Math.abs(t - b) - 0.035) * 0.8)), w = ease(Math.min(1, t / 0.7)) * (t > 2.5 ? Math.max(0, 1 - (t - 2.5) * 2) : 1); k.lean(F.fw, 0.3 * w); want.copy(base).y = roof + lift + up;
      fist(up, w); if (w > 0.98) for (let i = 0; i < 2; i++) { k.handLow(low); roof = sheet(); want.y += roof + 0.001 + up - low.y; fist(up, 1); }
      this.gap = w > 0.98 ? k.handLow(low).y - roof : null; this.at = root.worldToLocal(low.clone()).toArray().map((n) => +n.toFixed(2)).join(); dark.visible = w > 0.5; if (dark.visible) { const m = k.bone(/R_Finger21$/).getWorldPosition(V3()), n = k.bone(/R_Finger3$/).getWorldPosition(V3()); dark.position.set((m.x + n.x) / 2, 0, (m.z + n.z) / 2); dark.parent.worldToLocal(dark.position.setY(roof + 0.003)); dark.scale.setScalar(1 + up * 7); dark.material.opacity = 0.85 * (1 - up / 0.13) * w; }
      if (hits < 2 && t >= beats[hits]) { hits++; v.knock(); }
    };
  }
  // auto na innym kawałku odcinka, już rozpędzone
  jump(s, speed) { const g = this.g, C = g.car; placeCar(C, s, 0, speed); g.save(); this.acc = g.acc = 0; this.bot = makeBot(g.T, C.spec, 0.82); this.driving = this.go = true; }
  // te same trzy halogeny w serwisie i przy zakręcie: liczba świateł stoi, więc cieniowanie nie buduje się w trakcie sceny
  flood(where) { this.service.lamps.forEach((l, i) => { const h = l.home ||= { p: l.position.clone(), t: l.target.position.clone(), i: l.intensity, d: l.distance }; if (where === 'serwis') { l.position.copy(h.p); l.target.position.copy(h.t); l.intensity = h.i; l.distance = h.d; } else if (where) { const [f, d, y, tf, td, k] = where[i]; this.crash.at(f, d, y, l.position); this.crash.at(tf, td, 0.6, l.target.position); l.intensity = k; l.distance = 60; } else l.intensity = 0; l.target.updateMatrixWorld(); }); }

  // To, czego Marek nie naprawił, puszcza na prostej przed zakrętem: koło, zawieszenie albo trzeci bieg.
  async accident(eng, road) {
    const v = this.voice, g = this.g, C = g.car, car = this.car, W = this.off, M = car.M, D = g.dust, q = Math.random, wp = new THREE.Vector3(), spark = g.lin('#ffb45a'), t0 = this.t; const x = W.g.position.x;
    this.jump(196, 31); this.flat = true;
    const sparks = (lx, ly, lz, n) => { g.mesh.root.localToWorld(wp.set(lx, this.ground + ly, lz)); for (let i = 0; i < n; i++) D.add(wp.x, wp.y, wp.z, C.v[0] * 0.55 + q() * 4 - 2, q() * 3.2, C.v[2] * 0.55 + q() * 4 - 2, 0.012 + q() * 0.012, 0, 0.5 + q() * 0.4, 1, spark, 2, 9.8); };
    if (this.left === 'kolo') {
      this.cut({ car: [x * 2.5, 0.55, 3.5], to: [x * 2.1, 0.42, 2.6], aim: [x * 0.8, 0.4, 1.0], lit: [x * 2.4, 0.9, 2.6, 5], fov: 36, dur: 2.8 }); let gone = false;
      this.pose = () => { const t = this.t - t0; if (gone) { car.car.rotation.x = 0.035; car.car.rotation.z = Math.sign(x) * -0.03; sparks(x, 0.06, 1.34, 5); return; } W.g.rotation.z = 0.16 * Math.min(1, t / 1.8) ** 2; W.g.position.x = x * (1 + 0.05 * Math.min(1, t / 1.8)); if (t > 1 && q() < 0.3) sparks(x, 0.2, 1.34, 2); };
      v.play('loop-squeal-1', { gain: 0.18 }); for (let i = 0; i < 5; i++) { await this.wait(0.34); v.play('clunk-1', { gain: 0.3 + i * 0.1 }); v.noise(0.05, { lo: 200, hi: 2500, gain: 0.15 + i * 0.05, decay: 0.012 }); }
      gone = true; W.g.torn = true; W.g.updateWorldMatrix(true, false); g.scene.attach(W.g); this.loose = { g: W.g, v: new THREE.Vector3(C.v[0] * 0.92, 2.2, C.v[2] * 0.92).addScaledVector(new THREE.Vector3(-Math.cos(g.T.h[260]), 0, Math.sin(g.T.h[260])), -Math.sign(x) * 1.8) }; v.crash('car', 0.6);
      const fly = this.pose; this.pose = (dt) => { fly(); const o = this.loose, r = W.R; o.v.y -= 9.8 * dt; o.g.position.addScaledVector(o.v, dt); o.g.rotateX(26 * dt); const y = g.T.heightAt(o.g.position.x, o.g.position.z) + r; if (o.g.position.y < y) { o.g.position.y = y; o.v.y = Math.abs(o.v.y) * 0.5; } }; await this.wait(0.75);
    } else if (this.left === 'zawieszenie') {
      this.cut({ car: [-1.9, 0.5, 4.4], to: [-1.5, 0.34, 3.5], aim: [0, 0.35, 0.6], lit: [-1.4, 0.8, 3.4, 5], fov: 38, dur: 2.8 }); const y = car.car.position.y; let was = 0;
      this.pose = () => { const t = this.t - t0, A = 0.05 + 0.075 * Math.min(1, t / 2), b = Math.sin(t * 13.5) * A; car.car.position.y = y + Math.max(-0.11, b); car.car.rotation.x = Math.sin(t * 13.5 + 1.1) * A * 0.35; for (const w of car.wheels) w.g.position.y = w.R - Math.max(-0.11, b); if (b < -0.08) { sparks(q() - 0.5, 0.12, 1.4 - q() * 2, 6); if (was >= -0.08) v.crash('land', 0.35 + 0.15 * t); } was = b; }; await this.wait(2.5);
    } else {
      this.cut({ car: [1.5, 0.75, -4.6], to: [1.1, 0.6, -3.7], aim: [0, 0.5, 0], lit: [1.2, 1.1, -3.4, 4], fov: 40, dur: 2.8 }); await this.wait(0.9); v.play('grind-1', { gain: 0.8 }); v.noise(0.25, { lo: 300, hi: 4000, gain: 0.4, decay: 0.08 }); v.rate(eng, 1.65, 0.35);
      this.pose = () => { if (q() < 0.35) sparks(q() < 0.5 ? 0.35 : -0.35, 0.28, -2.15, 5); }; await this.wait(1.7);
    }
    // zakręt: auto jedzie prosto
    this.pose = null; car.car.rotation.set(0, 0, 0); this.driving = this.flat = false; const K = this.crash = new Crash(this); const E = (f, d, y) => K.at(f, d, y);
    this.flood([[20, 9, 3.6, 24, -3, 620], [47, -8, 3.2, 34, -3, 300], [47, 11, 3.4, 41, 5, 480]]);
    v.rate(eng, this.left === 'skrzynia' ? 1.9 : 0.8, 1); v.play('loop-gravel-2', { gain: 0.8 }).then((h) => v.fade(h, 0, 1.6));
    const loose = car.wheels.filter((w) => !w.g.torn), out = [() => K.tear(car.doors[x > 0 ? 1 : 0], 1, 0.15), () => K.tear(loose.pop()?.g, 1.4, 0.34, true), () => { M.glass.color.set('#93a5ad'); M.glass.roughness = 0.55; M.glass.metalness = 0.2; }, () => K.tear(loose.shift()?.g, 1.2, 0.3, true)];
    K.onLaunch = () => { K.slow = 0.32; v.fade(road, 0, 0.3); v.rate(eng, 2, 0.4); v.fade(eng, 0.35, 0.5); };
    let big = false; K.onHit = (k, tree) => { if (tree || k > 0.5) out.shift()?.(); if (tree && !big) { big = true; v.play('tree-1', { gain: 1 }); v.play('glass-1', { gain: 0.8 }); v.fade(eng, 0, 0.25); car.pop.visible = false; } if (k > 0.3 && g.beam) g.beam.intensity = this.beam * (0.15 + q() * 0.6); };
    K.start(1.25, { v: 21, side: -3, roll: 7, up: 3.4, yaw: 1.35 });
    this.cut({ eye: E(30, 1.8, 1.7), eye2: E(29.4, 2.2, 1.9), fov: 30, fov2: 50, dur: 3, off: new THREE.Vector3(0, 0.2, 0) }); await this.wait(1.25); await this.wait(0.95 / 0.32 - 0.35);
    K.slow = 0.55; this.cut({ eye: E(46, -1, 1.6), eye2: E(47.5, -2, 1.5), fov: 44, fov2: 40, dur: 4 }); await this.wait(1.6); K.slow = 1; await this.wait(2.0);
    // po wszystkim: gaśnie lampa, syczy chłodnica, radio pyta w ciemność
    K.steam = true; const e = K.body.p.clone(), side = K.fw.clone().multiplyScalar(-4.6).addScaledVector(K.lt, 2.4), a = e.clone().add(side), b2 = e.clone().addScaledVector(side, 0.72); a.y = g.T.heightAt(a.x, a.z) + 1.5; b2.y = g.T.heightAt(b2.x, b2.z) + 1.25;
    this.cut({ eye: a, eye2: b2, fov: 40, fov2: 36, dur: 12 }); v.noise(7.5, { lo: 1800, hi: 7000, gain: 0.05 }); let lamp = 1; this.pose = () => { const t = this.t - t1; lamp = t > 4.2 ? 0 : Math.sin(t * 31) * Math.sin(t * 7.3) > 0.1 ? 0.9 : 0.12; M.lamp.emissiveIntensity = 3.2 * lamp; if (g.beam) { g.beam.intensity = this.beam * 0.4 * lamp; g.fill.intensity = this.fill * lamp; } this.service.lamps.forEach((l, i) => { l.intensity = [160, 160, 420][i] * (t > 6 ? Math.max(0.25, 1 - (t - 6) / 3) : 1); }); }; const t1 = this.t;
    await this.wait(1.6); v.play('tin-1', { gain: 0.35 }); await this.wait(1.2); await this.say('r3'); await this.wait(1.2); await this.fade(true, 1.4); this.pose = null; v.fade(this.amb, 1.5, 1);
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
    this.key = (e) => { if (this.drive) this.drive.keydown(e); else if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); } else if (this.fix && e.code === 'Space') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.fix.press(); } else if ((e.code === 'Space' || e.code === 'Enter') && !this.box.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.skip(); } };
    this.keyUp = (e) => { if (e.code === 'Space' && this.fix) { e.preventDefault(); this.fix.release(); } }; addEventListener('keydown', this.key, true); addEventListener('keyup', this.keyUp, true);
  }
  skip() { if (this.fix) return this.fix.all(); if (this.drive) { this.drive.pause(false); return this.drive.finish(); } const w = this.waits.slice().sort((a, b) => a.t - b.t).pop(); if (w) this.done(w); }
  fade(on, sec) { this.veil.style.transitionDuration = sec + 's'; this.veil.classList.toggle('on', on); return this.wait(sec); }
  title(a, b) { this.titleEl.hidden = !a; if (a) this.titleEl.replaceChildren(el('b', null, a), el('span', null, b)); }
  caption(t) { this.capEl.hidden = !t; this.capEl.textContent = t || ''; }
  sub(name, who, text) { this.subEl.hidden = !name; if (!name) return; this.subEl.className = 'sub ' + who; this.subEl.replaceChildren(el('b', null, name), el('p', null, text)); }
  clock(from, to, sec, job) {
    clearInterval(this.tick); this.clockEl.hidden = from === undefined; if (from === undefined) return; const t0 = this.t;
    const draw = () => { const m = typeof from === 'function' ? from() : lerp(from, to, Math.min(1, (this.t - t0) / sec)), mm = Math.floor(m); this.clockEl.replaceChildren(el('small', null, job), el('b', null, `${String(mm).padStart(2, '0')}:${String(Math.floor((m - mm) * 60)).padStart(2, '0')}`)); this.clockEl.classList.toggle('low', m <= 5); }; draw(); this.tick = setInterval(draw, 100);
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
    if (this.dead) return; this.dead = true; const g = this.g; removeEventListener('keydown', this.key, true); removeEventListener('keyup', this.keyUp, true); this.fix?.close(); this.crash?.dispose(); this.loose?.g.removeFromParent(); clearInterval(this.tick);
    for (const w of this.waits.splice(0)) w.no(new Quit()); this.cancel?.(); this.voice?.stop(); this.root.remove();
    this.headlamps(true); if (this.group) { this.group.removeFromParent(); this.group.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); } o.shadow?.map?.dispose(); o.skeleton?.dispose(); }); }
    this.car?.car.removeFromParent(); this.car?.car.traverse((o) => { o.geometry?.dispose(); }); g.show.flares = this.flares; g.props.crowd(true); if (g.mesh) g.mesh.root.visible = true; g.story = null; g.mode = 'menu'; this.onExit?.();
  }
}
