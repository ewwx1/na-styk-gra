// Ruch uliczny wokół gracza: auta trzymają swój pas, zwalniają w zakrętach, stają na czerwonym i za poprzednikiem. Bez grafiki, działa też w Node.
import { clamp, lerp } from '../noise.js';

export const RED = 44, HALF = 22;                                          // pełny cykl świateł i przesunięcie drugiej fazy, te same liczby ma shader w znaki.js
const NEAR = 70, FAR = 270, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const stopNow = (t, f) => (t + f * HALF) % RED >= 19;

export const LONG = 3.7;                                                    // o tyle dalej od środka niż w osobowym sięga autobus (rodzaj 3)

export class Traffic {
  // lights: sygnalizatory z polami q (próbka osi), dir (kierunek jazdy) i f (faza)
  constructor(T, lights, count = 26) {
    this.T = T; this.max = count; this.all = []; this.t = 0; this.seed = 7; this.on = true; this.stops = new Map(); for (const l of lights) { const k = T.sid[l.q] * 2 + (l.dir > 0 ? 1 : 0); if (!this.stops.has(k)) this.stops.set(k, []); if (!this.stops.get(k).some((s) => s.q === l.q)) this.stops.get(k).push(l); }
    this.ways = new Set(T.roads.map((r, i) => (r.S.k !== 's' && !r.S.wild && r.n > 50 && r.S.n !== 'Podjazd' ? i : -1))); this.pt = {}; this.obs = [0, 1].map(() => ({}));
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  // odsunięcie od osi dla pasa: prawa strona jezdni, a na jednokierunkowej dowolny pas
  lane(r, dir) { const hw = r.S.w / 2 - (r.S.deck ? (r.n > 250 ? 3 : 0.8) : 0), n = Math.max(1, Math.round((hw * 2 - 0.6) / 3.4)); if (r.S.one) return -hw + 0.3 + ((Math.floor(this.rnd() * n) + 0.5) * (hw * 2 - 0.6)) / n; const m = Math.max(1, Math.floor(n / 2)); return (dir * hw * (Math.floor(this.rnd() * m) + 0.5)) / m; }
  spawn(C) {
    const { T } = this, first = this.t < 2; for (let k = 0; k < 14; k++) {
      const a = this.rnd() * 6.2832, l = (first ? 40 : 130) + this.rnd() * (FAR - 40 - (first ? 40 : 130)), q = T.idxAt(C.p[0] + Math.sin(a) * l, C.p[2] + Math.cos(a) * l); if (q < 0) continue; const i = T.sid[q], r = T.roads[i], s = q; if (!this.ways.has(i) || q < r.a + 14 || q > r.b - 14) continue; const d = Math.hypot(T.x[q] - C.p[0], T.z[q] - C.p[2]); if (d > FAR - 30 || d < (first ? 35 : 120) || T.eo[q] < 6) continue;
      const dir = r.S.one || this.rnd() < 0.5 ? 1 : -1, off = this.lane(r, dir); if (this.all.some((o) => Math.hypot(o.x - T.x[q], o.z - T.z[q]) < 16)) continue;
      const o = { id: ++this.n || (this.n = 1), r: i, s, dir, off, v: 7, want: 11 + this.rnd() * 4.5, k: r.S.w >= 7 && this.rnd() < 0.16 && this.all.filter((e) => e.k === 3).length < 3 ? 3 : Math.floor(this.rnd() * 3), c: this.rnd(), x: 0, y: 0, z: 0, h: 0, p: 0, wait: 0, hx: 0, hz: 0, hw: 0, push: 0, turn: null, node: null, next: null, end: false }; if (o.k === 3) o.want = 9.5; this.place(o); this.all.push(o); return;
    }
  }
  place(o) { const { T, pt } = this; T.pointAt(o.s, o.off, pt); const r = T.roads[o.r], q = clamp(Math.round(o.s), r.a + 2, r.b - 3); o.x = pt.x; o.z = pt.z; o.y = T.hov[q] ? pt.y : T.groundAt(pt.x, pt.z); o.h = pt.h + (o.dir < 0 ? Math.PI : 0); o.p = Math.atan((T.y[q + 2] - T.y[q - 2]) / 4) * o.dir; }
  // wybór dalszej drogi w węźle: częściej prosto, nigdy pod prąd ani w szuter
  choose(o, nd) {
    const { T } = this, r = T.roads[o.r], L = []; for (const u of nd.use) { const R = T.roads[u.st]; if (R.S.k === 's' || R.S.wild || R.S.n === 'Podjazd') continue; for (const dir of R.S.one ? [1] : [1, -1]) { const room = dir > 0 ? R.b - 1 - u.q : u.q - R.a; if (room < 26) continue; const turn = Math.cos(T.h[clamp(u.q + dir * 6, R.a, R.b - 1)] + (dir < 0 ? Math.PI : 0) - o.h); if (turn < -0.45) continue; L.push({ st: u.st, q: u.q, dir, w: turn > 0.8 ? 3 : 1, v: 5 + 5 * Math.max(0, turn), same: u.st === o.r }); } }
    if (o.k === 3) { const W = L.filter((l) => T.roads[l.st].S.w >= 6.8); if (W.length) L.splice(0, 99, ...W); }
    if (!L.length) return null; let s = this.rnd() * L.reduce((a, l) => a + l.w, 0); for (const l of L) if ((s -= l.w) <= 0) return l; return L[0];
  }
  // trams: składy, przed którymi auta też mają się zatrzymać
  step(dt, C, busy, trams = []) {
    const { T } = this; this.t += dt; if (busy || !this.on) { this.all.length = 0; return; }
    if ((this.tick = ((this.tick | 0) + 1) % 8) === 0) { for (let i = this.all.length - 1; i >= 0; i--) { const o = this.all[i]; if (o.gone || Math.hypot(o.x - C.p[0], o.z - C.p[2]) > FAR) this.all.splice(i, 1); } if (this.all.length < this.max) this.spawn(C); }
    for (const o of this.all) {
      if (o.push > 0) { o.push -= dt; o.x += o.hx * dt; o.z += o.hz * dt; o.h += o.hw * dt; const f = Math.exp(-2.2 * dt); o.hx *= f; o.hz *= f; o.hw *= f; o.v = 0; if (T.edgeAt(o.x, o.z) < 6) o.y = lerp(o.y, T.hov[Math.round(o.s)] ? T.y[Math.round(o.s)] : T.groundAt(o.x, o.z), Math.min(1, dt * 8)); if (o.push <= 0 && Math.hypot(o.x - C.p[0], o.z - C.p[2]) > NEAR) o.gone = 1; else if (o.push <= 0) o.push = 1; continue; }
      const fx = Math.sin(o.h), fz = Math.cos(o.h); let gap = 60, vf = 0; const see = (x, z, v, m) => { const dx = x - o.x, dz = z - o.z, al = dx * fx + dz * fz; if (al < 1 || al > 46) return; if (Math.abs(dx * fz - dz * fx) > m) return; if (al < gap) { gap = al; vf = v; } };
      for (const e of this.all) if (e !== o && Math.abs(e.y - o.y) < 3) { const v = Math.cos(e.h - o.h) > 0 ? e.v : 0; see(e.x, e.z, v, 1.5); if (e.k === 3) for (const u of [-LONG, LONG]) see(e.x + Math.sin(e.h) * u, e.z + Math.cos(e.h) * u, v, 1.6); } for (const t of trams) for (const c of t.cars) if (Math.abs(c.y - o.y) < 3 && Math.abs(c.x - o.x) < 50 && Math.abs(c.z - o.z) < 50) for (const e of [-4, 0, 4]) see(c.x + Math.sin(c.h) * e, c.z + Math.cos(c.h) * e, Math.max(0, Math.cos(c.h - o.h)) * t.v, 1.9); if (Math.abs(C.p[1] - o.y) < 3) see(C.p[0], C.p[2], Math.max(0, C.v[0] * fx + C.v[2] * fz), 2.3);
      // na łuku auto gracza nie leży na wprost, więc sprawdza się własny pas, a nie prostą przed maską
      if (!o.turn && Math.abs(C.p[1] - o.y) < 3 && Math.hypot(C.p[0] - o.x, C.p[2] - o.z) < 30) { const r = T.roads[o.r]; for (let d = 3; d < 26 && d < gap; d += 2) { const q = o.s + o.dir * d; if (q < r.a + 1 || q > r.b - 2) break; const p = T.pointAt(q, o.off, this.pt); if (Math.hypot(p.x - C.p[0], p.z - C.p[2]) < 2.3) { gap = d; vf = Math.max(0, C.v[0] * fx + C.v[2] * fz); } } }
      if (o.k === 3 && gap < 60) gap = Math.max(0, gap - LONG); let tv = o.want; if (gap < 60) tv = Math.min(tv, Math.max(0, vf + (gap - 7.5) * 0.7));
      if (o.turn) { const t = o.turn; tv = Math.min(tv, t.v); if (tv < 0.2 && o.v < 0.2) o.wait += dt; else o.wait = 0; if (o.wait > 9 && Math.hypot(o.x - C.p[0], o.z - C.p[2]) > NEAR) o.gone = 1; let stop = 7; for (let i = 1; i < 10; i++) { const w = t.u + (i * 1.9) / t.len, u = Math.min(1, w), a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u, over = (w - u) * t.len, el = Math.hypot(t.x2 - t.x1, t.z2 - t.z1) || 1, x = a * t.x0 + b * t.x1 + c * t.x2 + ((t.x2 - t.x1) / el) * over, z = a * t.z0 + b * t.z1 + c * t.z2 + ((t.z2 - t.z1) / el) * over; if (Math.abs(C.p[1] - o.y) < 3 && Math.abs((x - C.p[0]) * C.R[2] + (z - C.p[2]) * C.R[8]) < (o.k === 3 ? 7.6 : 4.6) && Math.abs((x - C.p[0]) * C.R[8] - (z - C.p[2]) * C.R[2]) < (o.k === 3 ? 6 : 2.6)) { tv = 0; stop = 14; break; } } this.lamps(o, tv, dt); o.v += clamp(tv - o.v, -stop * dt, 2.6 * dt); t.u += (o.v * dt) / t.len; if (t.u >= 1) { o.r = t.to.st; o.dir = t.to.dir; o.s = t.s; o.off = t.off; o.turn = null; o.sig = 0; this.place(o); continue; } const u = t.u, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u, x = a * t.x0 + b * t.x1 + c * t.x2, z = a * t.z0 + b * t.z1 + c * t.z2; if (Math.hypot(x - o.x, z - o.z) > 1e-4) o.h = o.h + wrap(Math.atan2(x - o.x, z - o.z) - o.h) * Math.min(1, dt * 14); o.x = x; o.z = z; o.y = lerp(t.y0, t.y2, u); if (!t.air) o.y = T.groundAt(x, z); o.p *= 0.95; continue; }
      const r = T.roads[o.r], q = clamp(Math.round(o.s), r.a, r.b - 1); let ka = 0; for (const e of [4, 10, 18]) ka = Math.max(ka, Math.abs(T.k[clamp(q + o.dir * e, r.a, r.b - 1)])); tv = Math.min(tv, Math.sqrt(2.6 / Math.max(0.004, ka)));
      for (const l of this.stops.get(o.r * 2 + (o.dir > 0 ? 1 : 0)) || []) { const d = (l.q - o.s) * o.dir - 2.4 - (o.k === 3 ? LONG : 0); if (d > -0.6 && d < 34 && stopNow(this.time ?? this.t, l.f) && (d > (o.v * o.v) / 12 || o.v < 2)) tv = Math.min(tv, Math.max(0, d) * 0.55); }
      // najbliższy węzeł przed autem: skręt zaczyna się 9 m przed nim
      let nx = null, nd = 1e9; for (const [e, m] of r.nd) { const d = (r.a + e - o.s) * o.dir; if (d > 8.5 && d < nd) { nd = d; nx = [r.a + e, m]; } } const flat = nx && !(T.hov[q] && !T.hov[clamp(nx[0], r.a, r.b - 1)]);
      if (nx && nd < 42 && o.node !== nx[1]) { o.node = nx[1]; const end = o.dir > 0 ? r.b - 1 - nx[0] : nx[0] - r.a, to = flat ? this.choose(o, nx[1]) : null; o.next = to && !(to.same && end >= 26) ? to : null; o.end = !o.next && end < 26; o.sig = 0; if (o.next) { const h = T.h[to.q + to.dir * 6] + (to.dir > 0 ? 0 : Math.PI), D = fx * Math.cos(h) - fz * Math.sin(h); o.sig = Math.abs(D) > 0.45 ? Math.sign(D) : 0; } }
      if (nx && o.node === nx[1] && o.end && nd < 12) { o.gone = 1; }
      if (nx && o.node === nx[1] && o.next) { tv = Math.min(tv, Math.sqrt(o.next.v * o.next.v + 5 * Math.max(0, nd - 10))); if (nd < 9.6) { const to = o.next; o.next = null; const off = this.lane(T.roads[to.st], to.dir), s = to.q + to.dir * 10, p = T.pointAt(s, off, {}), hx = Math.sin(p.h) * to.dir, hz = Math.cos(p.h) * to.dir, D = fx * hz - fz * hx; let x1 = (o.x + p.x) / 2, z1 = (o.z + p.z) / 2; if (Math.abs(D) > 0.25) { const u = ((p.x - o.x) * hz - (p.z - o.z) * hx) / D; if (u > 1 && u < 26) { x1 = o.x + fx * u; z1 = o.z + fz * u; } } const len = (Math.hypot(x1 - o.x, z1 - o.z) + Math.hypot(p.x - x1, p.z - z1) + Math.hypot(p.x - o.x, p.z - o.z)) / 2; o.turn = { to, s, off, u: 0, len: Math.max(6, len), v: 5 + 5 * Math.max(0, fx * hx + fz * hz), x0: o.x, z0: o.z, y0: o.y, x1, z1, x2: p.x, z2: p.z, y2: T.hov[Math.round(s)] ? p.y : T.groundAt(p.x, p.z), air: T.hov[Math.round(s)] || T.hov[q] }; continue; } }
      this.lamps(o, tv, dt); o.v = Math.max(0, o.v + clamp(tv - o.v, -7.5 * dt, 2.6 * dt)); o.s += o.dir * o.v * dt; if (o.s < r.a + 2 || o.s > r.b - 3) { o.gone = 1; o.s = clamp(o.s, r.a + 2, r.b - 3); } this.place(o);
    }
  }
  // światła stop trzymają jeszcze chwilę po puszczeniu hamulca; kierunkowskaz (sig: 1 w prawo) gaśnie po skręcie
  lamps(o, tv, dt) { o.stop = tv < o.v - 0.5 || (tv < 0.4 && o.v < 0.4) ? 0.35 : Math.max(0, (o.stop || 0) - dt); }
  // przeszkody dla fizyki gracza: każde auto to trzy koła wzdłuż nadwozia
  near(x, z, fn) {
    for (const o of this.all) { const bus = o.k === 3; if (Math.abs(o.x - x) > (bus ? 9 : 6) || Math.abs(o.z - z) > (bus ? 9 : 6)) continue; const fx = Math.sin(o.h), fz = Math.cos(o.h); for (const e of bus ? [-4.8, -3.2, -1.6, 0, 1.6, 3.2, 4.8] : [-1.35, 0, 1.35]) fn({ x: o.x + fx * e, z: o.z + fz * e, y: o.y - 0.4, h: bus ? 3 : 1.7, r: bus ? 1.2 : 0.88, hard: bus ? 0.9 : 0.55, kind: 'car', vx: o.push > 0 ? o.hx : fx * o.v, vz: o.push > 0 ? o.hz : fz * o.v, hitBy: (j, nx, nz) => { const k = j / (bus ? 9000 : 1250); if (o.push <= 0) { o.hx = fx * o.v; o.hz = fz * o.v; o.hw = 0; } o.hx -= nx * k; o.hz -= nz * k; o.hw += clamp((fx * nz - fz * nx) * e * -k * 0.5, -2.5, 2.5); o.push = 5; } }); }
  }
}
