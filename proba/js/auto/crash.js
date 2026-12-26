// Zderzenia aut: dwa prostopadłościany, impuls w punkcie styku, zasada zachowania pędu. Bez grafiki.
// Oba auta dostają ten sam impuls w przeciwnych kierunkach, a punkt poza środkiem masy je obraca, pochyla i przechyla.
import { clamp, lerp, smooth } from '../noise.js';
import { hurt } from './damage.js';

const MU = 0.34, TALL = 1.2;            // tarcie blachy o blachę, wysokość pasa zderzeń [m]
const ax = (C) => { const R = C.R, l = Math.hypot(R[2], R[8]) || 1, fx = R[2] / l, fz = R[8] / l; return [fx, fz, fz, -fx]; };   // przód i lewo w planie
const iinv = (C, x, y, z) => { const R = C.R, I = C.spec.inertia, a = (x * R[0] + y * R[3] + z * R[6]) / I[0], b = (x * R[1] + y * R[4] + z * R[7]) / I[1], c = (x * R[2] + y * R[5] + z * R[8]) / I[2]; return [R[0] * a + R[1] * b + R[2] * c, R[3] * a + R[4] * b + R[5] * c, R[6] * a + R[7] * b + R[8] * c]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const velAt = (C, r) => { const w = cross(C.w, r); return [C.v[0] + w[0], C.v[1] + w[1], C.v[2] + w[2]]; };
const soft = (C, r, n) => 1 / C.spec.m + dot(cross(iinv(C, ...cross(r, n)), r), n);
// przyłóż impuls J [N s] w punkcie r względem środka masy
export function push(C, J, r) { const m = C.spec.m, t = iinv(C, ...cross(r, J)); for (let i = 0; i < 3; i++) { C.v[i] += J[i] / m; C.w[i] = clamp(C.w[i] + t[i], -6, 6); } C.stun = Math.max(C.stun || 0, clamp(Math.hypot(...J) / m / 2.4, 0, 1)); }

const corners = (C, [fx, fz, lx, lz]) => { const a = C.spec.L / 2, b = C.spec.W / 2; return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([s, t]) => [C.p[0] + fx * a * s + lx * b * t, C.p[2] + fz * a * s + lz * b * t]); };
const inside = (C, [fx, fz, lx, lz], [x, z]) => { const dx = x - C.p[0], dz = z - C.p[2]; return Math.abs(dx * fx + dz * fz) <= C.spec.L / 2 + 0.01 && Math.abs(dx * lx + dz * lz) <= C.spec.W / 2 + 0.01; };

// Zwraca { pen, n, at } dla nachodzących na siebie aut, n wskazuje od B do A
export function overlap(A, B) {
  const dx = A.p[0] - B.p[0], dz = A.p[2] - B.p[2], reach = (Math.hypot(A.spec.L, A.spec.W) + Math.hypot(B.spec.L, B.spec.W)) / 2;
  if (dx * dx + dz * dz > reach * reach || Math.abs(A.p[1] - B.p[1]) > TALL) return null;
  const a = ax(A), b = ax(B); let pen = 1e9, nx = 0, nz = 0;
  for (const [x, z] of [[a[0], a[1]], [a[2], a[3]], [b[0], b[1]], [b[2], b[3]]]) {
    const r = (C, c) => (C.spec.L / 2) * Math.abs(c[0] * x + c[1] * z) + (C.spec.W / 2) * Math.abs(c[2] * x + c[3] * z), d = dx * x + dz * z, o = r(A, a) + r(B, b) - Math.abs(d);
    if (o <= 0) return null; if (o < pen) { pen = o; const s = d < 0 ? -1 : 1; nx = x * s; nz = z * s; }
  }
  const pts = [...corners(A, a).filter((q) => inside(B, b, q)), ...corners(B, b).filter((q) => inside(A, a, q))]; let x = 0, z = 0;
  if (pts.length) { for (const q of pts) { x += q[0] / pts.length; z += q[1] / pts.length; } } else { x = (A.p[0] + B.p[0]) / 2; z = (A.p[2] + B.p[2]) / 2; }
  return { pen, n: [nx, 0, nz], at: [x, (A.p[1] + B.p[1]) / 2 - 0.06, z] };
}
const local = (C, at) => { const [fx, fz, lx, lz] = ax(C), dx = at[0] - C.p[0], dz = at[2] - C.p[2]; return [dx * lx + dz * lz, dx * fx + dz * fz]; };

// Rozwiązuje jeden kontakt. free: czy dane auto wolno przesunąć i popchnąć (auto z sieci poprawia jego właściciel).
export function clash(A, B, onHit) {
  const c = overlap(A, B); if (!c) return 0; const { n, at, pen } = c, ma = A.spec.m, mb = B.spec.m;
  const k = Math.min(pen, 0.5) * 0.6, s = mb / (ma + mb); for (const i of [0, 2]) { A.p[i] += n[i] * k * s; B.p[i] -= n[i] * k * (1 - s); }
  const ra = [0, 1, 2].map((i) => at[i] - A.p[i]), rb = [0, 1, 2].map((i) => at[i] - B.p[i]), va = velAt(A, ra), vb = velAt(B, rb), v = [0, 1, 2].map((i) => va[i] - vb[i]), vn = dot(v, n);
  if (vn >= 0) return 0;
  const e = lerp(0.32, 0.08, smooth(1.5, 11, -vn)), j = (-(1 + e) * vn) / (soft(A, ra, n) + soft(B, rb, n));   // im mocniej, tym więcej energii pochłania zgniot
  let t = [0, 1, 2].map((i) => v[i] - vn * n[i]); t[1] *= 0.35; const l = Math.hypot(...t); let jt = 0; if (l > 0.05) { t = t.map((q) => -q / l); jt = Math.min(MU * j, l / (soft(A, ra, t) + soft(B, rb, t))); }
  const J = [0, 1, 2].map((i) => n[i] * j + (l > 0.05 ? t[i] * jt : 0)); push(A, J, ra); push(B, J.map((q) => -q), rb);
  if (onHit) onHit({ A, B, J, at, dv: -vn, jn: j }); return j;
}
// skutek uderzenia dla jednego auta: uszkodzenia i ślad dla dźwięku, kurzu i wgniecenia
export function bump(C, at, J, dirSign = 1) {
  const dv = Math.hypot(J[0], J[2]) / C.spec.m, [x, z] = local(C, at), k = hurt(C, x, z, dv * 1.35), f = Math.min(1, dv / 7);
  if (f > 0.04 && f > C.hit * 0.8) { C.hit = f; C.hitNew = f; C.hitAt = [...at]; C.hitKind = 'car'; }
  (C.dents ||= []).push({ x, z, k: clamp(dv / 11, 0, 1), dir: [J[0] * dirSign, J[2] * dirSign] }); return k;
}
export { local };
