// Jazda Leną: gracz prowadzi Niebieską, a to, czego Marek nie naprawił, z każdym kilometrem mocniej psuje prowadzenie.
import * as THREE from '../../vendor/three.module.js';
import { stepCar, placeCar, STEP } from '../auto/physics.js';
import { clamp } from '../noise.js';
import { makeRace, stepRace } from '../wyscig/race.js';

export const ROAD = { from: 2392, to: 4005, splits: [2880, 3500], pace: 19, limit: 150 };   // pace: tempo, które jeszcze daje prowadzenie [m/s]
export const HINT = { kolo: 'Przednie koło wyje i ściąga. Trzymaj kontrę.', zawieszenie: 'Zawieszenie dobija. Zwalniaj na nierównościach.', skrzynia: 'Trójka wyskakuje. Przez chwilę nie masz napędu.' };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// Sama fizyka usterki, bez grafiki, więc test sprawdza ją w Node. k to stopień zużycia od 0 do 1.
export class Fault {
  constructor(left, side, C) { Object.assign(this, { left, side, C, base: C.fx, damp: C.spec.c, k: 0, t: 0, next: 1.5, hold: 0, hits: 0 }); C.fx = { ...C.fx, w: [...C.fx.w] }; }
  step(k, dt) {
    const C = this.C, f = C.fx, b = this.base, v = clamp(C.speed / 22, 0, 1.3); this.k = k; this.t += dt; let event = null;
    if (this.left === 'kolo') {   // side: +1 koło lewe; łożysko trze, więc ciągnie w swoją stronę i coraz gorzej trzyma w łuku
      f.pull = b.pull - this.side * v * 0.034 * k + Math.sin(this.t * 23) * 0.03 * k * k * v; f.w[this.side > 0 ? 0 : 1] = b.w[this.side > 0 ? 0 : 1] * (1 - 0.45 * k); f.hold = b.hold * (1 - 0.16 * k); f.roll = b.roll + 0.02 * k;
    } else if (this.left === 'zawieszenie') {   // amortyzatory nie tłumią, auto kołysze się i co chwilę dobija do zderzaków
      C.spec.c = this.damp * (1 - 0.8 * k); this.next -= dt * v; this.hold = Math.max(0, this.hold - dt); f.hold = b.hold * (1 - 0.08 * k - (this.hold > 0 ? 0.22 : 0));
      if (this.next <= 0 && C.on > 2 && C.speed > 9) { this.next = 3.2 - 1.8 * k; this.hold = 0.3; const u = 0.5 + 1.1 * k, y = (this.hits % 2 ? 1 : -1) * 0.14 * k; C.v[1] += u; const R = C.R; for (let i = 0; i < 3; i++) C.w[i] += R[i * 3] * -0.35 * k + R[i * 3 + 1] * y; this.hits++; event = 'dobija'; }
    } else {   // trzeci bieg wyskakuje pod gazem: silnik wyje, napędu nie ma
      if (this.out > 0) { this.out -= dt; C.shift = Math.max(C.shift, 0.05); C.rpm += (C.spec.redline * 1.02 - C.rpm) * Math.min(1, dt * 14); if (this.out <= 0) event = 'wchodzi'; }
      else if (C.gear === 3 && C.throttle > 0.4 && (this.next -= dt) <= 0) { this.next = 5 - 3.6 * k; this.out = 0.45 + 0.85 * k; this.hits++; event = 'wyskakuje'; }
    }
    return event;
  }
  end() { this.C.fx = this.base; this.C.spec.c = this.damp; }
}

// Wspólna część każdej jazdy w fabule: krok fizyki, licznik, dyktando pilota, pauza i powrót na drogę.
export class Ride {
  constructor(story, io, { from, d = 0, to, speed = 0, gear = 1, d0 = 9 }) {
    Object.assign(this, { story, io, from, to, wide: d0, t: 0, stuck: 0, shaken: 0, paused: false, over: false, p: new THREE.Vector3() }); const g = story.g, C = g.car;
    if (from !== undefined) placeCar(C, from, d, speed); g.save(); story.acc = g.acc = 0; g.camReset = true; g.view = Math.min(io.view?.() ?? 0, this.views - 1); C.hitNew = 0; C.manual = false; C.gear = gear; C.shift = 0; this.from ??= C.s;
    this.notes = g.T.notes.filter((n) => n.s > this.from + 10 && n.s < to).map((n) => ({ ...n, ...io.describe(g.T, n) })); this.at = 0; this.said = -1;
    this.race = Object.assign(makeRace(g.T), { started: true, duel: true }); this.race.gate = Math.max(0, g.T.gates.findIndex((q) => q.s > this.from));   // bez kar, tylko po to, żeby słupki się przewracały, a zjazd w las wracał na drogę
    this.ui(); io.touch?.(true); document.activeElement?.blur?.();
  }
  get views() { return 3; }
  ui() { const r = this.story.root; r.classList.add('jazda'); this.gauge = el('div', 'gauge'); this.speed = el('b'); this.state = el('small'); this.gauge.append(this.speed, this.state); this.pace = el('div', 'pace'); r.append(this.gauge, this.pace); this.pace.id = 'story-notes'; }
  frame(dt) {
    if (this.paused || this.over) return; const st = this.story, g = st.g, C = g.car; this.t += dt; st.acc += dt; let n = 0;
    while (st.acc >= STEP && n++ < 14) {
      st.acc -= STEP; g.save(); const inp = { ...this.io.input(C, STEP), over: 0 }; stepCar(C, inp, STEP, g.world); this.stuck = C.speed < 1.5 && inp.gas > 0.3 ? this.stuck + STEP : 0;
      this.step?.(STEP);
      for (const q of stepRace(this.race, C, STEP)) { if (q.type === 'post' && g.props.posts.length) { g.props.hitPost(q.gate * 2 + q.post, q.v); g.shake = Math.max(g.shake, 0.25); st.snd.impact('post', Math.hypot(...q.v) / 25); } if (q.type === 'reset') { g.camReset = true; g.save(); } }
      if (C.hitNew) { g.shake = Math.max(g.shake, C.hitNew); st.snd.impact(C.hitKind === 'rock' || C.hitKind === 'car' ? C.hitKind : 'tree', C.hitNew, C.dmg); g.burst(C); C.hitNew = 0; }
      if (C.landing > 2.2) { g.shake = Math.max(g.shake, Math.min(0.8, C.landing * 0.09)); st.snd.impact('land', C.landing / 8, C.dmg); g.landFx(C); }
    }
    if (n >= 14) st.acc = 0; g.acc = st.acc;
    if (this.stuck > 2.5 || C.R[4] < 0.2 || Math.abs(C.d) > g.T.w[clamp(Math.round(C.s), 0, g.T.n - 1)] + this.wide) { this.reset(); this.hint('Auto wróciło na drogę.', 2.5); }
    this.after(dt);
  }
  hud(gear) {
    const C = this.story.g.car, kmh = String(Math.round(Math.abs(C.fwd) * 3.6)), low = !!gear; gear ||= C.gear + '. bieg'; if (this.speed.textContent !== kmh) this.speed.textContent = kmh; const t = `km/h, ${gear}`; if (this.state.textContent !== t) this.state.textContent = t; this.gauge.classList.toggle('low', low);
    const N = this.notes; while (this.at < N.length && N[this.at].e < C.s + 2) this.at++; while (this.at > 0 && N[this.at - 1].s > C.s + 30) this.at--;
    const L = N.slice(this.at, this.at + 3).filter((n) => n.s - C.s < 330), key = L.map((n) => n.s).join() + (L[0] ? Math.max(0, Math.round((L[0].s - C.s) / 10)) : '');
    if (key !== this.last) { this.last = key; this.pace.innerHTML = L.map((n, i) => { const d = Math.round((n.s - C.s) / 10) * 10; return `<div class="note${n.hard ? ' hard' : ''}">${n.svg}<b>${n.label}</b>${i ? '' : `<small>${d > 0 ? d + ' m' : n.long ? 'długi' : 'teraz'}</small>`}</div>`; }).join(''); }
    const i = Math.max(this.said + 1, this.at), nx = N[i]; if (nx && nx.s - C.s < 26 + C.speed * 2.5) { this.said = i; if (!this.talk) this.story.snd.say(nx.say); }
  }
  hint(text, sec) { this.story.caption(text); clearTimeout(this.ht); const c = this.hn = (this.hn || 0) + 1; this.story.wait(sec).then(() => { if (c === this.hn) this.story.caption(); }, () => {}); }
  reset() { const g = this.story.g, C = g.car; placeCar(C, clamp(C.s - 4, this.from, this.to), 0, this.t > 1 ? 6 : 0); C.hitNew = 0; g.save(); g.camReset = true; this.stuck = 0; }
  keydown(e) {
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.pause(!this.paused); return; }
    if (this.paused) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
    if (e.repeat) return; if (e.code === 'KeyR') this.reset(); if (e.code === 'KeyT' || e.code === 'KeyK') { const g = this.story.g; g.view = (g.view + 1) % this.views; g.camReset = true; }
  }
  pause(on) {
    const st = this.story, b = st.box; if (on === this.paused || this.over) return; this.paused = on; b.hidden = !on; if (!on) return;
    b.className = 'box ask'; const go = el('button', 'go', 'Jedź dalej'), out = el('button', 'go', this.leave); go.onclick = () => this.pause(false); out.onclick = () => st.close(); b.replaceChildren(el('h2', null, 'Pauza'), go, out); go.focus({ preventScroll: true });
  }
  finish() { if (this.over) return; this.over = true; this.done?.(); }
  close() { const st = this.story, g = st.g; this.over = true; st.root.classList.remove('jazda'); this.gauge.remove(); this.pace.remove(); this.io.touch?.(false); g.shake = 0; g.view = 0; }
}

export class Drive extends Ride {
  constructor(story, io) {
    // odcinek w środku lasu; serwis i miejsce wypadku są gdzie indziej, więc przejścia zakrywa cięcie
    super(story, io, { from: ROAD.from, to: ROAD.to, speed: 17, gear: 3 }); const C = story.g.car, W = story.off; this.split = 0;
    this.W = W; this.wx = W.g.position.x; this.body = story.car.car.position.y; this.fault = new Fault(story.left, Math.sign(this.wx), C); this.spark = story.g.lin('#ffb45a');
    // silnik z nagranej sześciocylindrówki: obroty idą za gazem gracza, więc jedna pętla nie wystarczy
    this.spec = { ...C.spec, snd: 'r6', cyl: 6, redline: C.spec.redline }; story.snd.engine(this.spec);
  }
  get leave() { return 'Wyjdź z prologu'; }
  get wear() { const s = clamp((this.story.g.car.s - ROAD.from) / (ROAD.to - ROAD.from), 0, 1), t = clamp(this.t / ROAD.limit, 0, 1); return Math.max(s, t); }

  step(dt) { const k = this.wear ** 0.8, e = this.fault.step(k, dt); if (e) this.event(e, k); }
  after(dt) {
    const C = this.story.g.car; this.look(dt, this.wear ** 0.8); this.hud(this.fault.out > 0 ? 'luz!' : '');
    const S = ROAD.splits[this.split]; if (S && C.s > S) this.radio(this.split++, S);
    if (C.s > ROAD.to || this.t > ROAD.limit) this.finish();
  }
  event(e, k) {
    const st = this.story, v = st.voice, g = st.g; if (!this.told) { this.told = true; this.hint(HINT[st.left], 4.5); }
    if (e === 'dobija') { this.bump = 1; g.shake = Math.max(g.shake, 0.25 + 0.45 * k); st.snd.impact('land', 0.3 + 0.5 * k, { body: 0.5, susp: 0.8 }); if (k > 0.35) this.sparks((Math.random() - 0.5) * 0.9, 0.1, 1.2, 8 + 14 * k); }
    if (e === 'wyskakuje') { v.play('grind-' + (1 + this.fault.hits % 2), { gain: 0.35 + 0.35 * k }); v.play('clunk-1', { gain: 0.5 }); g.shake = Math.max(g.shake, 0.15 + 0.2 * k); }
    if (e === 'wchodzi') v.play('clunk-2', { gain: 0.55 });
  }
  sparks(x, y, z, n) { const st = this.story, g = st.g, C = g.car, q = Math.random, p = g.mesh.root.localToWorld(this.p.set(x, st.ground + y, z)); for (let i = 0; i < n; i++) g.dust.add(p.x, p.y, p.z, C.v[0] * 0.55 + q() * 4 - 2, q() * 3, C.v[2] * 0.55 + q() * 4 - 2, 0.012 + q() * 0.012, 0, 0.5 + q() * 0.4, 1, this.spark, 2, 9.8); }
  // to, co czuć na kierownicy, widać też na aucie
  look(dt, k) {
    const st = this.story, g = st.g, C = g.car, car = st.car.car, left = st.left, W = this.W.g, v = st.voice;
    for (const w of st.car.wheels) w.g.rotation.x += (C.fwd || 0) * dt / w.R;
    for (const w of st.car.wheels) if (w.g.position.z > 0) w.g.rotation.y = -C.steer;
    if (left === 'kolo') {
      const load = clamp(Math.abs(C.steer) * 5 + Math.abs(C.beta) * 2, 0, 1) * clamp(C.speed / 15, 0, 1); W.rotation.z = Math.sin(st.t * 19) * 0.07 * k * k + 0.05 * k * k;
      this.howl ||= v.play('loop-squeal-1', { gain: 0.0001, loop: true, rate: 0.62 }).then((h) => (this.sq = h)); if (this.sq) { this.sq.g.gain.setTargetAtTime((0.03 + 0.22 * load) * k, v.ctx.currentTime, 0.12); this.sq.src.playbackRate.setTargetAtTime(0.5 + C.speed / 60, v.ctx.currentTime, 0.1); }
      if (!this.told && this.t > 6 && k > 0.1) this.event('wyje', k);   // najpierw słowa, potem wyraźne ściąganie, żeby nie wyglądało to na błąd sterowania
      if (k > 0.55 && load > 0.35 && Math.random() < dt * 14 * k) this.sparks(this.wx, 0.12, 1.34, 3); g.shake = Math.max(g.shake, 0.1 * k * k * load);
    } else if (left === 'zawieszenie') { this.bump = Math.max(0, (this.bump || 0) - dt * 3.2); car.position.y = this.body - Math.sin(Math.min(1, this.bump) * Math.PI) * 0.06 * (0.4 + k); car.rotation.x = Math.sin(st.t * 9) * 0.012 * k * clamp(C.speed / 15, 0, 1); }
    // ruszający obraz lamp przy uderzeniach
    if (g.beam) g.beam.intensity = st.beam * (1 - 0.35 * clamp(g.shake, 0, 1) * Math.random());
  }
  // radio chwali tylko wtedy, gdy jest za co; przy wolnej jeździe zostaje szum i strata na ekranie
  radio(i, S) {
    const st = this.story, loss = this.t - (S - ROAD.from) / ROAD.pace; st.voice.noise(0.12, { lo: 500, hi: 6000, gain: 0.15 });
    if (loss <= 0) { this.talk = true; const q = st.say(i ? 'r2' : 'r1'); q.catch(() => {}).finally(() => { this.talk = false; }); this.calls = (this.calls || Promise.resolve()).then(() => q); this.calls.catch(() => {}); } else this.hint(`Międzyczas: strata ${loss.toFixed(1).replace('.', ',')} s`, 3.5);
  }
  close() { super.close(); const st = this.story; this.fault.end(); if (this.sq) st.voice.fade(this.sq, 0, 0.2); st.car.car.position.y = this.body; st.car.car.rotation.set(0, 0, 0); this.W.g.rotation.z = 0; for (const w of st.car.wheels) w.g.rotation.y = 0; }
}
