// Kierowca testowy: pogoń za punktem na osi + profil prędkości z krzywizny. Służy testom i przejazdowi pokazowemu.
import { clamp } from '../noise.js';
import { GRIP, HOLD, aeroK, yawLimit } from '../auto/physics.js';

export function makeBot(T, spec, skill = 0.86) {
  const n = T.n, vmax = new Float32Array(n);
  const ak = aeroK(spec), brake = 7 * skill * (T.winter ? 0.84 : 1);
  for (let q = 0; q < n; q++) {
    const mu = GRIP(T, T.surf[q]) * HOLD({ spec, track: T }, T.surf[q], 0) * skill * 0.92 + Math.abs(T.bk[q]) * 0.6;
    vmax[q] = Math.min(56, Math.sqrt((mu * 9.81) / Math.max(1e-4, Math.abs(T.k[q]) * 0.94 - mu * 9.81 * ak)));
    if (T.surf[q] === 2) vmax[q] = Math.min(vmax[q], 30);
    if (T.surf[q] === 1) vmax[q] = Math.min(vmax[q], 31);
    if (T.w[q] < 3.1) vmax[q] = Math.min(vmax[q], 25);
  }
  for (const j of T.jumps) for (let q = Math.max(0, Math.round(j.s) - 12); q < j.s + 4; q++) vmax[q] = Math.min(vmax[q], 29 + skill * 4);
  for (let q = n - 2; q >= 0; q--) {
    const b = T.surf[q] === 1 ? brake * 0.5 : brake;
    vmax[q] = Math.min(vmax[q], Math.sqrt(vmax[q + 1] ** 2 + 2 * b));
  }
  const pt = {}, st = { stuck: 0, back: 0 };
  return (C, dt) => {
    const v = Math.max(0, C.fwd), i = clamp(Math.round(C.s), 0, n - 1);
    const look = 5 + v * 0.42;
    // celuj lekko w stronę wierzchołka
    const kA = T.k[clamp(Math.round(C.s + look), 0, n - 1)];
    const apex = clamp(kA * 40, -0.8, 0.8) * (T.w[i] - 2.2 > 0 ? 1 : 0.2) * 0.9;
    T.pointAt(C.s + look, clamp(apex + (C.lane || 0), -T.w[i] + 1.1, T.w[i] - 1.1), pt);
    const dx = pt.x - C.p[0], dz = pt.z - C.p[2], R = C.R;
    const right = -(dx * R[0] + dz * R[6]), ahead = dx * R[2] + dz * R[8];
    const ang = Math.atan2(right, ahead);
    const wantYaw = (2 * Math.max(4, v) * Math.sin(ang + C.beta * 0.5)) / look;
    const steer = v < 5 ? clamp(ang * 2.4, -1, 1) : clamp(wantYaw / yawLimit(T, C.surf, v, HOLD(C, C.surf, v)), -1, 1);
    const tv = vmax[clamp(i + Math.round(v * 0.12), 0, n - 1)];
    let gas = clamp((tv - v) * 0.5 + 0.25, 0, 1), brake = clamp((v - tv) * 0.42 - 0.1, 0, 1);
    if (Math.abs(C.beta) > 0.35) gas *= 0.45;
    if (C.surf === 1) gas = Math.min(gas, 0.6);
    if (C.speed < 1.5) st.stuck += dt; else st.stuck = Math.max(0, st.stuck - dt * 2);
    if (st.stuck > 1.6) { st.back = 1.3; st.stuck = 0; }
    if (st.back > 0) { st.back -= dt; return { gas: 0, brake: 1, steer: -steer, hand: 0 }; }
    return { gas, brake, steer, hand: 0 };
  };
}
