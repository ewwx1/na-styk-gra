// Zasady swobodnej jazdy: punkty za drift, strefy, odcinki na czas, nazwy ulic i wjazd do garażu. Bez grafiki, więc da się to testować w Node.
import { placeCar } from '../auto/physics.js';
import { trailNotes } from './dzicz.js';
import { RUNS, ZONES } from './plan.js';

export const DRIFT = { angle: 0.2, speed: 6.5, rate: 13, grace: 1.1, grow: 2.2, top: 5, pay: 20, hit: 0.12 };
export const MEDALS = [1.02, 1.16, 1.4], RESET = 3;
export const runMedals = (r) => MEDALS.map((k) => r.T * k);
export const medalOf = (list, v, low) => list.findIndex((m) => (low ? v <= m : v >= m));

export class Roam {
  constructor(T, marks) {
    this.T = T; const node = (at) => { const [e, n] = at; return { x: -e, z: n }; };
    this.zones = ZONES.map((z) => ({ ...z, ...node(z.at), y: 0 })); this.zones.forEach((z) => { z.y = T.groundAt(z.x, z.z); });
    this.runs = RUNS.map((r) => { const path = r.way ? T.way(r.way) : T.route(r.via, r.dirt), a = path[0], p = T.pointAt(a, 0, {}); let len = 0; return { ...r, path, x: p.x, z: p.z, y: p.y, len: path.length + len, gates: gates(T, path), turns: turns(T, path), warn: r.way ? trailNotes(T, path) : [] }; });
    const g = marks.garaz, s = Math.sin(g.h), c = Math.cos(g.h); this.door = { x: g.x + s * (g.d / 2 + 4), z: g.z + c * (g.d / 2 + 4), y: g.y, ix: g.x, iz: g.z }; this.reset();
  }
  reset() { this.pts = 0; this.time = 0; this.idle = 0; this.mult = 1; this.zone = null; this.inZone = 0; this.run = null; this.near = null; this.place = ''; this.cand = ''; this.ct = 0; this.bad = 0; this.out = 0; this.left = false; this.hits = 0; }

  // powrót na najbliższą ulicę, przodem tam, gdzie patrzyło auto; w trakcie odcinka na jego trasę
  home(C) {
    const { T, run } = this; let i = C.idx, back = false; if (run) { i = run.path[run.at]; const j = run.path[Math.min(run.path.length - 1, run.at + 1)]; back = j < i; run.pen += RESET; }
    else { if (!(i >= 0)) { let bd = 1e18; for (let q = 0; q < T.n; q += 4) { const d = (T.x[q] - C.p[0]) ** 2 + (T.z[q] - C.p[2]) ** 2; if (d < bd) { bd = d; i = q; } } } back = C.R[2] * Math.sin(T.h[i]) + C.R[8] * Math.cos(T.h[i]) < 0; }
    T.layer(run ? T.y[i] + 2 : C.p[1] + 3); placeCar(C, i, 0, 0, back); this.pts = this.time = this.bad = this.out = 0; this.mult = 1;
  }
  begin(id, C) { const r = this.runs.find((q) => q.id === id); this.reset(); this.run = { r, path: r.path, at: 3, t: 0, pen: 0, gate: 0, off: 0 }; this.T.layer(this.T.y[r.path[3]] + 2); placeCar(C, r.path[3], 0, 0, r.path[4] < r.path[3]); return r; }
  quit() { this.run = null; }

  step(C, race, dt) {
    const ev = [], { T } = this, [x, y, z] = C.p; race.t += dt; race.top = Math.max(race.top, C.speed);
    this.drift(C, dt, ev);
    // nazwa ulicy albo placu, dopiero po chwili jazdy, żeby skrzyżowania nie migały
    const pz = T.plazas.find((p) => p.n && (x - p.x) ** 2 + (z - p.z) ** 2 < p.r * p.r), name = pz ? pz.n : C.idx >= 0 && Math.abs(C.d) < C.hw + 3 ? T.streetAt(C.idx) : ''; if (name && name !== 'Podjazd') { if (name !== this.cand) { this.cand = name; this.ct = 0; } else if ((this.ct += dt) > 0.7 && name !== this.place) { this.place = name; ev.push({ type: 'place', name }); } }
    if (this.run) this.timed(C, dt, ev); else {
      let near = null; for (const r of this.runs) if ((x - r.x) ** 2 + (z - r.z) ** 2 < 144 && Math.abs(y - r.y) < 4) near = r.id; const d = this.door, dd = Math.hypot(x - d.x, z - d.z); if (dd > 13) this.left = true; else if (this.left && dd < 7) near = 'garage'; if (this.left && Math.hypot(x - d.ix, z - d.iz) < 3.5) ev.push({ type: 'garage' });
      if (near !== this.near) { this.near = near; ev.push({ type: 'spot', id: near }); }
    }
    // woda, dach albo wyjazd poza mapę
    const lost = (y < 0.15 && T.groundAt(x, z) < -0.5 && !T.onDeck(x, z)) || (C.R[4] < 0.3 && C.speed < 3) || x < T.minX + 6 || x > T.maxX - 6 || z < T.minZ + 6 || z > T.maxZ - 6; this.out = lost ? this.out + dt : 0; if (this.out > 1.8) { ev.push({ type: 'reset', auto: true }); this.home(C); }
    return ev;
  }

  drift(C, dt, ev) {
    const a = Math.abs(C.beta), on = !C.air && C.fwd > 2 && C.speed > DRIFT.speed && a > DRIFT.angle, z = this.zones.find((q) => (C.p[0] - q.x) ** 2 + (C.p[2] - q.z) ** 2 < q.r * q.r) || null; if (z !== this.zone) { this.zone = z; if (z) ev.push({ type: 'zone', id: z.id }); }
    if (C.hit > DRIFT.hit && this.pts > 0) { if (this.pts > 150) ev.push({ type: 'spoil', pts: Math.round(this.pts) }); this.clear(); return; }
    if (on) { this.idle = 0; this.time += dt; this.mult = Math.min(DRIFT.top, 1 + this.time / DRIFT.grow); const add = C.speed * Math.min(1, a) * DRIFT.rate * this.mult * dt; this.pts += add; if (z) { this.zp = this.zp?.id === z.id ? this.zp : { id: z.id, v: 0 }; this.zp.v += add; } }
    else if (this.pts > 0 && (this.idle += dt) > DRIFT.grace) { const p = Math.round(this.pts); if (p >= 150) ev.push({ type: 'drift', pts: p, zone: this.zp ? { id: this.zp.id, v: Math.round(this.zp.v) } : null }); this.clear(); }
  }
  clear() { this.pts = this.time = this.idle = 0; this.mult = 1; this.zp = null; }

  timed(C, dt, ev) {
    const R = this.run, { T } = this, P = R.path; R.t += dt; let bd = 1e9, b = R.at; for (let i = R.at; i < Math.min(P.length, R.at + 60); i++) { const d = (T.x[P[i]] - C.p[0]) ** 2 + (T.z[P[i]] - C.p[2]) ** 2; if (d < bd) { bd = d; b = i; } } bd = Math.sqrt(bd);
    if (bd < 24) R.at = b; R.off = bd > 45 ? R.off + dt : 0; if (R.off > 0.1 && !R.warn) { R.warn = true; ev.push({ type: 'offrun' }); } if (R.off === 0) R.warn = false;
    if (R.off > 9) { ev.push({ type: 'quitrun', id: R.r.id }); this.run = null; return; }
    while (R.gate < R.r.gates.length && R.at >= R.r.gates[R.gate]) { R.gate++; ev.push({ type: 'cp', n: R.gate, of: R.r.gates.length + 1, t: R.t + R.pen }); }
    if (R.at >= P.length - 5) { ev.push({ type: 'runend', id: R.r.id, t: R.t + R.pen, pen: R.pen }); this.run = null; }
  }
  // punkt, do którego prowadzi słup światła
  target() { const R = this.run; if (!R) return null; const i = R.path[R.gate < R.r.gates.length ? R.r.gates[R.gate] : R.path.length - 5]; return { x: this.T.x[i], y: this.T.y[i], z: this.T.z[i], w: this.T.w[i], end: R.gate >= R.r.gates.length }; }
}
// punkty kontrolne co ok. 350 m
function gates(T, path) { const k = Math.max(2, Math.round(path.length / 350)); return Array.from({ length: k - 1 }, (_, i) => Math.round(((i + 1) * path.length) / k)); }
// zakręty na trasie odcinka: zmiana kursu na odcinku 30 m, scalona w jedną podpowiedź
function turns(T, path) {
  const n = path.length, H = path.map((q, i) => { const a = path[Math.max(0, i - 8)], b = path[Math.min(n - 1, i + 8)]; return Math.atan2(T.x[b] - T.x[a], T.z[b] - T.z[a]); }), out = []; let i = 10;
  const df = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)); while (i < n - 10) { const k = df(H[i - 5], H[i + 5]) / 10; if (Math.abs(k) < 0.011) { i++; continue; } const s = i, sg = Math.sign(k); while (i < n - 10 && df(H[i - 5], H[i + 5]) / 10 * sg > 0.006) i++; const ang = Math.abs(df(H[Math.max(0, s - 6)], H[Math.min(n - 1, i + 6)])) * 57.3; if (ang > 24) out.push({ s, e: i, right: sg < 0, ang: Math.round(ang) }); i++; } return out;
}
