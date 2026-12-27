// Kierowca testowy w sieci ulic: jedzie po ciągu próbek z T.route. Służy testom, czasom odniesienia i pokazowi.
import { clamp } from '../noise.js';
import { GRIP, HOLD, yawLimit } from '../auto/physics.js';

export function makePilot(T, spec, path, skill = 0.8) {
  const n = path.length, X = new Float32Array(n), Z = new Float32Array(n), v = new Float32Array(n), K = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0, b = 0, c = 0; for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j++) { a += T.x[path[j]]; b += T.z[path[j]]; c++; } X[i] = a / c; Z[i] = b / c; }
  for (let i = 5; i < n - 5; i++) { const a = Math.atan2(X[i] - X[i - 5], Z[i] - Z[i - 5]), b = Math.atan2(X[i + 5] - X[i], Z[i + 5] - Z[i]), d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); K[i] = Math.abs(d) / 5; }
  for (let i = 0; i < n; i++) { const s = T.ponds?.some((p) => Math.abs(p.q - path[i]) < 14) ? 2 : T.surf[path[i]], mu = GRIP(T, s) * HOLD({ spec, track: T }, s, 0) * skill * 0.8; v[i] = Math.min(s === 2 ? 20 : T.w[path[i]] < 3.2 ? 24 : 46, Math.sqrt((mu * 9.81) / Math.max(1e-3, K[i]))); }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 11 * skill)); let at = 0, stuck = 0, back = 0;
  const go = (C, dt) => {
    let bd = 1e9, b = at; for (let i = Math.max(0, at - 8); i < Math.min(n, at + 40); i++) { const d = (C.p[0] - X[i]) ** 2 + (C.p[2] - Z[i]) ** 2; if (d < bd) { bd = d; b = i; } } at = b; go.at = at; go.off = Math.sqrt(bd); go.done = at >= n - 6;
    const sp = Math.max(0, C.fwd), look = 5 + sp * 0.4, i = Math.min(n - 1, Math.round(at + look)), dx = X[i] - C.p[0], dz = Z[i] - C.p[2], R = C.R, ang = Math.atan2(-(dx * R[0] + dz * R[6]), dx * R[2] + dz * R[8]), want = (2 * Math.max(4, sp) * Math.sin(ang + C.beta * 0.5)) / look, steer = sp < 5 ? clamp(ang * 2.4, -1, 1) : clamp(want / yawLimit(T, C.surf, sp, HOLD(C, C.surf, sp)), -1, 1), tv = v[Math.min(n - 1, at + Math.round(sp * 0.15))];
    stuck = C.speed < 1.5 ? stuck + dt : 0; if (stuck > 1.6) { back = 1.2; stuck = 0; } if (back > 0) { back -= dt; return { gas: 0, brake: 1, steer: -steer, hand: 0 }; }
    return { gas: clamp((tv - sp) * 0.5 + 0.25, 0, 1) * (Math.abs(C.beta) > 0.35 ? 0.45 : 1), brake: clamp((sp - tv) * 0.42 - 0.1, 0, 1), steer, hand: 0 };
  };
  return go;
}
