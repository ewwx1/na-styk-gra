// Przechodnie na chodnikach: idą wzdłuż ulicy, zawracają przed jezdnią i murem, a przed autem zawsze uskakują. Bez grafiki, działa też w Node.
import { clamp } from '../noise.js';

const FAR = 125, SAFE = 2.6;
export class Walkers {
  // walls(x, z, fn) podaje mury w pobliżu; ludzie trzymają od nich 0,6 m
  constructor(T, walls, stops = [], count = 46) {
    this.stops = stops;
    this.T = T; this.walls = walls; this.max = count; this.all = []; this.seed = 23; this.t = 0; this.p = {};
    this.runs = T.roads.map((r, i) => i).filter((i) => { const S = T.roads[i].S; return S.k === 'a' && !S.wild && !S.deck && T.roads[i].b - T.roads[i].a > 40; }); this.grid = new Map(); for (const i of this.runs) { const r = T.roads[i]; for (let q = r.a + 6; q < r.b - 6; q += 12) { const k = Math.floor(T.x[q] / 60) + ',' + Math.floor(T.z[q] / 60); (this.grid.get(k) || this.grid.set(k, []).get(k)).push([i, q]); } }
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  free(x, z) { const { T } = this, e = T.edgeAt(x, z); if (e < 0.9 || e > 9 || T.urbanAt(x, z) < 0.55 || T.rail(x, z)) return false; let ok = true; this.walls(x, z, (w) => { if (!ok) return; const a = clamp((x - w.ax) * w.tx + (z - w.az) * w.tz, 0, w.len); if (Math.hypot(x - w.ax - w.tx * a, z - w.az - w.tz * a) < 0.6) ok = false; }); return ok; }
  spot(o, s) { if (o.fix) return o.fix; const { T } = this, r = T.roads[o.r], q = clamp(Math.round(s), r.a, r.b - 1); return T.pointAt(clamp(s, r.a, r.b - 1), o.side * (T.w[q] + o.off), this.p); }
  spawn(C) {
    // co trzecia osoba czeka na przystanku, jeśli jakiś jest w pobliżu
    if (this.rnd() < 0.35) { const l = this.stops.filter((q) => { const d = Math.hypot(q.x - C.p[0], q.z - C.p[2]); return d < FAR - 12 && d > (this.t < 1.5 ? 4 : 50); }), q = l[Math.floor(this.rnd() * l.length)]; if (q && this.all.filter((o) => o.q === q).length < 5) { const a = this.rnd() * 5 - 2.5, b = this.rnd() * 1.1 - 0.2, c = Math.cos(q.h), n = Math.sin(q.h), x = q.x + c * a + n * b, z = q.z - n * a + c * b; if (this.T.edgeAt(x, z) > 0.7 && !this.T.rail(x, z) && !this.all.some((o) => Math.hypot(o.x - x, o.z - z) < 0.7)) { this.all.push({ q, fix: { x, z, h: q.h }, r: 0, s: 0, side: 1, off: 0, dir: 1, want: 0, v: 0, h: q.h + this.rnd() * 1.6 - 0.8, ph: this.rnd() * 6, c: this.rnd(), ox: 0, oz: 0, run: 0, turn: 0, x, z, y: this.T.groundAt(x, z) }); return; } } }
    const cx = Math.floor(C.p[0] / 60), cz = Math.floor(C.p[2] / 60); for (let n = 0; n < 6; n++) { const l = this.grid.get(cx + Math.floor(this.rnd() * 5) - 2 + ',' + (cz + Math.floor(this.rnd() * 5) - 2)); if (!l) continue; const [r, q] = l[Math.floor(this.rnd() * l.length)], o = { r, s: q + this.rnd() * 8, side: this.rnd() < 0.5 ? 1 : -1, off: 2.4 + this.rnd() * 1.5, dir: this.rnd() < 0.5 ? 1 : -1, want: this.rnd() < 0.14 ? 0 : 1.05 + this.rnd() * 0.6, v: 0, h: 0, ph: this.rnd() * 6, c: this.rnd(), ox: 0, oz: 0, run: 0, turn: 0 };
      if (this.T.hov[q]) continue; const p = this.spot(o, o.s), d = Math.hypot(p.x - C.p[0], p.z - C.p[2]); if (d > FAR - 10 || d < (this.t < 1.5 ? 9 : 55) || !this.free(p.x, p.z)) continue; o.x = p.x; o.z = p.z; o.y = this.T.groundAt(p.x, p.z); o.h = p.h + (o.dir > 0 ? 0 : Math.PI) + (o.want ? 0 : this.rnd() * 6); this.all.push(o); return; }
  }
  step(dt, C, busy) {
    this.t += dt; if (busy) { this.all.length = 0; return; } const { T } = this;
    if ((this.tick = ((this.tick | 0) + 1) % 6) === 0) { for (let i = this.all.length - 1; i >= 0; i--) { const o = this.all[i]; if (Math.hypot(o.x - C.p[0], o.z - C.p[2]) > FAR) this.all.splice(i, 1); } for (let i = 0; i < 2 && this.all.length < this.max; i++) this.spawn(C); }
    const vx = C.v[0], vz = C.v[2], v = Math.hypot(vx, vz);
    for (const o of this.all) {
      const px = o.x, pz = o.z, r = T.roads[o.r]; o.v += clamp((o.turn > 0 || o.run > 0 ? 0 : o.want) - o.v, -4 * dt, 2 * dt); if (o.turn > 0) o.turn -= dt;
      if (o.v > 0) { const n = o.s + o.dir * o.v * dt, p = this.spot(o, n + o.dir * 0.8), x = p.x, z = p.z; if (n < r.a + 3 || n > r.b - 4 || !this.free(x, z)) { o.dir *= -1; o.v = 0; o.turn = 0.8; } else o.s = n; }
      const p = this.spot(o, o.s), bx = p.x, bz = p.z, bh = p.h + (o.dir > 0 ? 0 : Math.PI);
      // auto jedzie na człowieka: ucieczka w bok od toru jazdy, a przy samym aucie odskok bez opóźnienia
      let dx = bx + o.ox - C.p[0], dz = bz + o.oz - C.p[2], d = Math.hypot(dx, dz) || 0.01, al = v > 0.8 ? (dx * vx + dz * vz) / v : 0, la = v > 0.8 ? (dx * vz - dz * vx) / v : 0; if (Math.abs(C.p[1] - T.groundAt(bx, bz)) < 4) { if (v > 1.5 && al > 0 && al < 5 + v * 1.1 && Math.abs(la) < 2.4) { const s = la >= 0 ? 1 : -1; o.ox += ((s * vz) / v) * 5.5 * dt; o.oz -= ((s * vx) / v) * 5.5 * dt; o.run = 0.8; dx = bx + o.ox - C.p[0]; dz = bz + o.oz - C.p[2]; d = Math.hypot(dx, dz) || 0.01; } if (d < SAFE) { o.ox += (dx / d) * (SAFE - d); o.oz += (dz / d) * (SAFE - d); o.run = 0.8; } }
      if (o.run > 0) o.run -= dt; else { const l = Math.hypot(o.ox, o.oz), k = l > 0 ? Math.max(0, l - 1.2 * dt) / l : 0; o.ox *= k; o.oz *= k; }
      o.x = bx + o.ox; o.z = bz + o.oz; o.y = T.groundAt(o.x, o.z); const mx = o.x - px, mz = o.z - pz, m = Math.hypot(mx, mz) / dt; o.m = Math.min(6, m); o.ph += Math.min(6, m) * dt * 4.2; const hw = m > 0.25 ? Math.atan2(mx, mz) : o.want ? bh : o.h; o.h += Math.atan2(Math.sin(hw - o.h), Math.cos(hw - o.h)) * Math.min(1, dt * 8);
    }
  }
}
