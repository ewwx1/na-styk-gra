// Tramwaje na prawdziwych torach z mapy: trzy człony idą po śladzie pierwszego, a skład staje przed autem. Bez grafiki, działa też w Node.
import { clamp, lerp } from '../noise.js';
import { TRAM } from './dane.js';

const STEPM = 3, LEN = 9.6, FAR = 420, V = 11;
export class Trams {
  constructor(T, count = 5) {
    this.T = T; this.max = count; this.all = []; this.seed = 11; this.t = 0; T.layer(1e9);
    this.tracks = TRAM.map((L) => { const X = [], P = []; for (let i = 0; i < L.length; i += 2) P.push([-L[i] / 10, L[i + 1] / 10]); let over = 0; for (let i = 0; i < P.length - 1; i++) { const [a, b] = P[i], [c, d] = P[i + 1], l = Math.hypot(c - a, d - b); for (let s = over; s < l; s += STEPM) X.push([a + ((c - a) * s) / l, b + ((d - b) * s) / l, 0]); over = (over - l) % STEPM; if (over < 0) over += STEPM; } X.push([...P.at(-1), 0]); return X; });
    // wysokość toru: na moście jezdnia mostu, pod wiaduktem grunt; decyduje ciągłość
    for (const X of this.tracks) { let p = null; for (const q of X) { const g = T.groundAt(q[0], q[1]), h = T.heightAt(q[0], q[1]); q[2] = Math.abs(h - g) < 0.4 ? h : p === null ? h : Math.abs(h - p) < 0.9 ? h : g; p = q[2]; } }
    this.next = this.tracks.map((X, i) => { const e = X.at(-1), out = []; this.tracks.forEach((Y, j) => { if (j === i) return; let bd = 2.2, b = -1; for (let q = 0; q < Y.length - 4; q++) { const d = Math.hypot(Y[q][0] - e[0], Y[q][1] - e[1]); if (d < bd) { bd = d; b = q; } } if (b >= 0) out.push([j, b]); }); return out; });
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  at(k, s, o) { const X = this.tracks[k], f = clamp(s / STEPM, 0, X.length - 1.001), i = f | 0, t = f - i, a = X[i], b = X[i + 1]; o[0] = lerp(a[0], b[0], t); o[1] = lerp(a[1], b[1], t); o[2] = lerp(a[2], b[2], t); return o; }
  spawn(C) {
    for (let n = 0; n < 40; n++) { const k = Math.floor(this.rnd() * this.tracks.length), X = this.tracks[k]; if (X.length < 40) continue; const i = 14 + Math.floor(this.rnd() * (X.length - 20)), d = Math.hypot(X[i][0] - C.p[0], X[i][1] - C.p[2]); if (d > FAR - 40 || d < (this.t < 2 ? 60 : 200) || this.all.some((t) => Math.hypot(t.cars[0].x - X[i][0], t.cars[0].z - X[i][1]) < 90)) continue;
      const t = { k, s: i * STEPM, v: V, trail: [], cars: [0, 1, 2].map(() => ({ x: 0, y: 0, z: 0, h: 0, p: 0 })) }; for (let q = 0; q <= 66; q++) t.trail.push(this.at(k, t.s - q * 0.5, [0, 0, 0])); this.pose(t); this.all.push(t); return; }
  }
  // człon stoi na dwóch punktach śladu, więc łamie się w łuku jak prawdziwy przegubowiec
  pose(t) { for (let i = 0; i < 3; i++) { const a = t.trail[Math.round((i * LEN + 1.2) * 2)], b = t.trail[Math.round((i * LEN + LEN - 1.2) * 2)], c = t.cars[i], l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; c.x = (a[0] + b[0]) / 2; c.z = (a[1] + b[1]) / 2; c.y = (a[2] + b[2]) / 2; c.h = Math.atan2(a[0] - b[0], a[1] - b[1]); c.p = Math.atan((a[2] - b[2]) / l); } }
  step(dt, C, cars, busy) {
    this.t += dt; if (busy) { this.all.length = 0; return; }
    if ((this.tick = ((this.tick | 0) + 1) % 20) === 0) { for (let i = this.all.length - 1; i >= 0; i--) { const t = this.all[i]; if (t.gone || Math.hypot(t.cars[1].x - C.p[0], t.cars[1].z - C.p[2]) > FAR) this.all.splice(i, 1); } if (this.all.length < this.max) this.spawn(C); }
    const p = (this.pt ||= [0, 0, 0]); for (const t of this.all) {
      const X = this.tracks[t.k], i = Math.floor(t.s / STEPM); let ka = 0; for (const e of [2, 5]) { const a = X[Math.min(X.length - 1, i + e - 2)], b = X[Math.min(X.length - 1, i + e)], c = X[Math.min(X.length - 1, i + e + 2)], u = Math.atan2(b[0] - a[0], b[1] - a[1]), w = Math.atan2(c[0] - b[0], c[1] - b[1]); if (c !== b) ka = Math.max(ka, Math.abs(Math.atan2(Math.sin(w - u), Math.cos(w - u))) / 6); } let tv = Math.min(V, Math.sqrt(0.9 / Math.max(0.0075, ka)));
      // droga hamowania: auto na torze albo drugi skład
      for (let e = 1; e < 14; e++) { this.at(t.k, t.s + e * 2.2, p); const hit = (x, z, y, r) => (x - p[0]) ** 2 + (z - p[1]) ** 2 < r * r && Math.abs(y - p[2]) < 3; if (hit(C.p[0], C.p[2], C.p[1], 2.6) || cars.some((c) => hit(c.x, c.z, c.y, 2.3) || (c.k === 3 && [-4, 4].some((u) => hit(c.x + Math.sin(c.h) * u, c.z + Math.cos(c.h) * u, c.y, 2.3)))) || this.all.some((o) => o !== t && o.cars.some((c) => hit(c.x, c.z, c.y, 3)))) { tv = Math.min(tv, Math.max(0, (e - 2) * 0.75)); break; } }
      t.v = Math.max(0, t.v + clamp(tv - t.v, -5 * dt, 1.1 * dt)); t.s += t.v * dt; if (t.v < 0.05 && !t.last) continue; if (t.s >= (X.length - 1) * STEPM) { const n = this.next[t.k]; if (!n.length) { t.gone = 1; t.s = (X.length - 1) * STEPM; continue; } const [k, q] = n[Math.floor(this.rnd() * n.length)]; t.k = k; t.s = q * STEPM; }
      const q = this.at(t.k, t.s, [0, 0, 0]), h = t.trail[0], g = Math.hypot(q[0] - h[0], q[1] - h[1]); t.over = g; while (t.over >= 0.5) { const o = t.trail[0], l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, u = Math.min(1, 0.5 / l); t.trail.unshift([lerp(o[0], q[0], u), lerp(o[1], q[1], u), lerp(o[2], q[2], u)]); t.trail.pop(); t.over -= 0.5; }
      this.pose(t); const f = t.over || 0; for (const c of t.cars) { c.x += Math.sin(c.h) * f; c.z += Math.cos(c.h) * f; }
    }
  }
  // człony jako przeszkody: dla fizyki gracza i dla kierowców w ruchu
  near(x, z, fn) { for (const t of this.all) for (const c of t.cars) { if (Math.abs(c.x - x) > 9 || Math.abs(c.z - z) > 9) continue; const a = Math.sin(c.h), b = Math.cos(c.h); for (let e = -4; e <= 4; e += 1.6) fn({ x: c.x + a * e, z: c.z + b * e, y: c.y - 0.4, h: 3.4, r: 1.25, hard: 1, kind: 'car', vx: a * t.v, vz: b * t.v }); } }
}
