// Pozostałe auta na trasie: boty jeżdżą tą samą fizyką co gracz, auta z sieci odtwarza się z ich ostatniego stanu.
import * as THREE from '../../vendor/three.module.js';
import { buildSpec, livery, normalize } from '../auto/parts.js';
import { makeCar, placeCar, stepCar, rot, STEP } from '../auto/physics.js';
import { makeBot } from './bot.js';
import { clash, bump, push, local } from '../auto/crash.js';
import { readDamage, setDamage } from '../auto/damage.js';
import { buildCar } from '../auto/carmesh.js';
import { clamp, lerp } from '../noise.js';

const IDLE = { gas: 0, brake: 0, steer: 0, hand: 1 };
export const MAX = 4;                                   // aut na starcie razem z graczem
export const slot = (T, i) => [T.startS - 8.5 * (i >> 1), i & 1 ? 1.75 : -1.75];

export class Rivals {
  constructor(engine) { this.g = engine; this.all = []; this.out = []; this.seq = 0; this.got = new Map(); this.quiet = new Map(); }
  // spis: [{ id, name, build, bot: poziom | 0, slot, frail }]
  set(list, max = MAX - 1) {
    this.clear(); for (const o of list.slice(0, max)) this.add(o);
    this.out = []; this.got.clear(); this.quiet.clear();
  }
  // w mieście znajomi wjeżdżają i znikają w trakcie jazdy, więc auto można dołożyć w każdej chwili
  add(o) {
    const g = this.g, T = g.T; {
      const p = normalize(o.build), spec = buildSpec({ ...p, name: o.name }), C = makeCar(spec, T), M = buildCar(spec, livery(p), T.winter, p); C.frail = o.frail ?? 1; const [s, d] = T.city ? [T.startS, 0] : slot(T, o.slot); placeCar(C, s, d);
      if (o.bot) for (let i = 0; i < 90; i++) stepCar(C, IDLE, STEP, null);
      g.scene.add(M.root); M.lights?.(g.L.night ? 1 : g.lamps || 0); this.all.push({ ...o, C, M, drive: o.bot ? makeBot(T, spec, o.bot) : null, pp: [...C.p], pq: [...C.q], fin: 0, lane: d, C0: 0, still: 0, seen: -1, kick: [0, 0, 0], st: null, shown: 0 }); C.lane = d;
    }
  }
  clear() { for (const r of this.all) { r.M.root.removeFromParent(); r.M.dispose(); } this.all = []; }
  drop(id) { const i = this.all.findIndex((r) => r.id === id); if (i < 0) return; const [r] = this.all.splice(i, 1); r.M.root.removeFromParent(); r.M.dispose(); }
  find(id) { return this.all.find((r) => r.id === id); }
  // ten, kto liczył boty, wyszedł albo łącze padło: przejmujemy je tam, gdzie je ostatnio widzieliśmy
  adopt(r) { if (r.drive || !r.id.includes('/')) return !!r.drive; r.drive = makeBot(this.g.T, r.C.spec, r.skill || 0.8); r.st = null; r.still = 0; r.C.lane = r.lane = r.C.d || 0; return true; }

  // jeden krok fizyki; t: czas wyścigu, race: czy wolno jechać
  step(race, t, me, now) {
    const { T, world } = this.g; const cars = [{ id: this.me || 'me', C: me, mine: true }];
    for (const r of this.all) {
      const C = r.C; r.pp = [...C.p]; r.pq = [...C.q];
      if (r.drive) {
        let inp = IDLE; if (race && !r.fin) { this.avoid(r, me); inp = r.drive(C, STEP); if (r.slow > 0) { inp.gas = Math.min(inp.gas, 0.2); inp.brake = Math.max(inp.brake, r.slow); } } else if (r.fin) inp = { gas: 0, brake: 0.6, steer: clamp(-C.d * 0.1, -0.4, 0.4), hand: C.speed < 2 ? 1 : 0 };
        stepCar(C, inp, STEP, world); r.inp = inp; if (!race) { C.v[0] *= 0.9; C.v[2] *= 0.9; }
        if (race && !r.fin) { r.still = C.speed < 2 || Math.abs(C.d) > C.hw + 12 || C.R[4] < 0.3 ? r.still + STEP : 0; if (r.still > 5) { r.still = 0; placeCar(C, Math.max(T.startS, C.s), 0); } if (C.s > T.finishS) r.fin = t; }
        cars.push({ id: r.id, C, mine: true, r });
      } else if (r.st) { this.follow(r, now); if (now - r.at < 1200) cars.push({ id: r.id, C, mine: false, r }); }
    }
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) { const a = cars[i], b = cars[j]; if (a.mine || b.mine) this.meet(a, b, now); }
  }
  // bot omija wolniejsze auto przed sobą i nie wpada w to, które jedzie obok
  avoid(r, me) {
    const C = r.C; let want = Math.sign(r.lane) * 0.3; r.slow = 0; for (const o of [me, ...this.all.map((q) => q.C)]) { if (o === C) continue; const gap = o.s - C.s, side = C.d - o.d; if (gap > -3 && gap < 4 + Math.max(4, (C.speed - o.speed) * 2.2) && Math.abs(side) < 2.4) { want = o.d + (side >= 0 ? 2.5 : -2.5); const free = gap - 5.2, dv = C.speed - o.speed; if (gap > 0 && Math.abs(side) < 1.85 && free < Math.max(0.8, dv * dv / 9)) r.slow = clamp(0.25 + dv * 0.12, 0, 0.9); } }
    C.lane += clamp(want - C.lane, -2.4 * STEP, 2.4 * STEP);
  }
  meet(a, b, now) {
    const key = a.id + '>' + b.id, far = !a.mine || !b.mine; if (far && now - (this.quiet.get(key) || -1e9) < 90) return;
    clash(a.C, b.C, ({ J, at, dv }) => {
      if (dv < 0.25) return; const n = J.map((v) => -v); if (a.mine) bump(a.C, at, J); if (b.mine) bump(b.C, at, n);
      if (!far) return; const mine = a.mine ? a : b, o = a.mine ? b : a, Jo = a.mine ? n : J; this.got.set(o.id, now);
      // lokalna kopia auta z sieci odskakuje od razu, a jej właściciel dostaje ten sam impuls
      if (o.r) for (let i = 0; i < 3; i++) o.r.kick[i] += Jo[i] / o.C.spec.m;
      const size = Math.hypot(...J) / o.C.spec.m; if (size > 0.35) { this.out.push({ i: ++this.seq, to: o.id, by: mine.id, J: Jo.map((v) => Math.round(v)), l: local(o.C, at).map((v) => +v.toFixed(2)), t: now }); }
    });
  }
  // Uderzenie zgłoszone przez drugiego gracza. Jeśli ta sama stłuczka policzyła się już tutaj, nic nie dokładamy.
  receive(h, me, now) {
    const C = h.to === this.me ? me : this.find(h.to)?.drive ? this.find(h.to).C : null; if (!C || !Array.isArray(h.J) || !Array.isArray(h.l)) return false;
    if (now - (this.got.get(h.by) ?? -1e9) < 260) return false; const J = [0, 1, 2].map((i) => clamp(+h.J[i] || 0, -40000, 40000)), [x, z] = [clamp(+h.l[0] || 0, -1.2, 1.2), clamp(+h.l[1] || 0, -2.6, 2.6)], R = C.R, r = [R[0] * x + R[2] * z, -0.06, R[6] * x + R[8] * z];
    push(C, J, r); bump(C, C.p.map((v, i) => v + r[i]), J); this.got.set(h.by, now); return true;
  }
  // Gracz jest na mecie, a bot jeszcze nie: jego czas liczy się od razu, przejazdem kopii auta do końca (bez zderzeń).
  eta(r, t) {
    if (r.fin) return r.fin; const { T, world } = this.g, C = structuredClone({ ...r.C, track: null, spec: null }); C.track = T; C.spec = r.C.spec; C.lane = 0; const drive = makeBot(T, C.spec, r.skill);
    let n = 0, still = 0; for (; C.s <= T.finishS && n < 900 / STEP; n++) { stepCar(C, drive(C, STEP), STEP, world); still = C.speed < 2 || Math.abs(C.d) > C.hw + 12 || C.R[4] < 0.3 ? still + STEP : 0; if (still > 5) { still = 0; placeCar(C, Math.max(T.startS, C.s), 0); } }
    return t + n * STEP;
  }
  // ---------- stan z sieci ----------
  static pack(C, fin) { const f = (v, n) => +v.toFixed(n); return [...C.p.map((v) => f(v, 2)), ...C.q.map((v) => f(v, 4)), ...C.v.map((v) => f(v, 2)), ...C.w.map((v) => f(v, 2)), f(C.steer, 2), Math.round(C.rpm), (C.brakeIn > 0.1 ? 1 : 0), f(C.s, 0), fin ? f(fin, 2) : 0]; }
  net(id, a, sent, now) {
    const r = this.find(id); if (!r || r.drive || !Array.isArray(a) || a.length < 18 || !a.every(Number.isFinite)) return; const off = now - sent; r.off = r.off === undefined ? off : Math.min(r.off + 0.02, off);   // najmniejsze opóźnienie wyznacza wspólny zegar
    if (sent <= r.seen) return; const T = this.g.T; if (a[0] < T.minX || a[0] > T.maxX || a[2] < T.minZ || a[2] > T.maxZ) return; r.seen = sent; if (!r.st) { r.C.p = a.slice(0, 3); r.C.q = a.slice(3, 7); r.pp = [...r.C.p]; r.pq = [...r.C.q]; } r.st = a; r.at = now; if (a[17] > 0 && !r.fin) r.fin = a[17];
  }
  follow(r, now) {
    const C = r.C, a = r.st, age = clamp((now - r.seen - r.off) / 1000, 0, 0.28), k = 1 - Math.exp(-STEP * 11); const dt = STEP; let far = 0;
    for (let i = 0; i < 3; i++) { r.kick[i] *= Math.exp(-dt * 4.5); const v = a[7 + i], want = a[i] + v * age; C.v[i] = v + r.kick[i]; C.p[i] += C.v[i] * dt; const e = want - C.p[i]; far += e * e; C.p[i] += e * k * (Math.abs(r.kick[0]) + Math.abs(r.kick[2]) > 0.8 ? 0.35 : 1); C.w[i] = a[10 + i]; }
    if (far > 100) C.p = a.slice(0, 3); const w = C.w, q = a.slice(3, 7), h = age / 2, [x, y, z, u] = q; let t = [x + h * (w[0] * u + w[1] * z - w[2] * y), y + h * (w[1] * u + w[2] * x - w[0] * z), z + h * (w[2] * u + w[0] * y - w[1] * x), u - h * (w[0] * x + w[1] * y + w[2] * z)];
    const s = C.q[0] * t[0] + C.q[1] * t[1] + C.q[2] * t[2] + C.q[3] * t[3] < 0 ? -1 : 1, m = 1 - Math.exp(-dt * 16); t = C.q.map((v, i) => lerp(v, t[i] * s, m)); const l = Math.hypot(...t) || 1; C.q = t.map((v) => v / l); rot(C);
    C.steer = a[13]; C.rpm = a[14]; C.brakeIn = a[15]; C.speed = Math.hypot(...C.v); C.fwd = C.v[0] * C.R[2] + C.v[1] * C.R[5] + C.v[2] * C.R[8]; const P = (this.P ||= {}); this.g.T.layer?.(C.p[1]); this.g.T.project(C.p[0], C.p[2], P); if (P.i >= 0) { C.s = P.s; C.d = P.d; } for (const o of C.wheels) { o.rot += (C.fwd / C.spec.wheelR) * dt; o.comp = 0.02; }
  }
  // ---------- obraz ----------
  draw(a, dt, now) {
    const q2 = (this._q ||= new THREE.Quaternion());
    for (const r of this.all) {
      const { C, M } = r, R = M.root; R.visible = !!(r.drive || (r.st && now - r.at < 4000)); if (!R.visible) continue;
      R.position.set(lerp(r.pp[0], C.p[0], a), lerp(r.pp[1], C.p[1], a), lerp(r.pp[2], C.p[2], a)); R.quaternion.set(...r.pq).slerp(q2.set(...C.q), a); pose(M, C); M.detail(R.position.distanceTo(this.g.cam.position)); r.br = lerp(r.br || 0, (r.inp ? r.inp.brake > 0.1 : C.brakeIn > 0) ? 1 : 0, Math.min(1, dt * 20)); M.brake(r.br); dents(C, M); if (dt > 0) this.g.emit(C, dt, r);
    }
  }
}
export function pose(M, C) { const sp = C.spec; C.wheels.forEach((w, i) => { const v = M.wheels[i]; v.pivot.position.set(w.x, -sp.h + sp.wheelR + clamp(w.comp, -0.12, 0.13), w.z * ((sp.vwb ?? sp.wb) / sp.wb)); v.pivot.rotation.y = w.front ? -C.steer : 0; v.pivot.rotation.z = C.dmg.wheel > 0.5 && C.dmg.at === i ? (w.x > 0 ? -0.09 : 0.09) : 0; v.spin.rotation.x = w.rot; }); }
export function dents(C, M) { if (!C.dents?.length) return; for (const d of C.dents.splice(0, 3)) M.dent(d); }
// uszkodzenia wczytane z zapisu: wgniecenia wracają tam, gdzie wskazuje zepsuta część
export function scars(C, d) { setDamage(C, readDamage(d)); const s = C.spec, D = C.dmg, L = s.L / 2, W = s.W / 2, sd = D.side || 1; C.dents = [[D.rad, 0.2, L], [D.gear, -0.2, -L], [D.susp, sd * W, 0.3], [D.wheel, (D.at % 2 ? -1 : 1) * W, (D.at < 2 ? 1 : -1) * L * 0.6]].filter(([k]) => k > 0.1).map(([k, x, z]) => ({ x, z, k: k * 0.8 })); }
