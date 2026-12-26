// Pomoc kierowcy: poziomy trudności, podążanie za drogą, dohamowanie przed zakrętem, narastanie klawisza.
import { clamp } from '../noise.js';
import { GRIP, HOLD, aeroK, yawLimit } from './physics.js';

export const LEVELS = {
  easy: { name: 'Łatwy', follow: 0.65, reach: 0.5, lane: 0.55, brake: 1.0, note: 'Auto samo zwalnia przed zakrętem i pomaga go wziąć' },
  normal: { name: 'Normalny', follow: 0.55, reach: 0.65, lane: 0.65, brake: 0, note: 'Hamujesz sam, auto pomaga wziąć zakręt' },
  hard: { name: 'Trudny', follow: 0, reach: 1, lane: 1, brake: 0, note: 'Bez żadnej pomocy' },
};

// najwyższa bezpieczna prędkość w każdym metrze trasy, z drogą hamowania
export function speedProfile(T, spec, k = 1) {
  const ak = aeroK(spec), n = T.n, v = new Float32Array(n);
  for (let q = 0; q < n; q++) { const a = (GRIP(T, T.surf[q]) * HOLD({ spec, track: T }, T.surf[q], 0) * k * 0.9 + Math.abs(T.bk[q]) * 0.6) * 9.81; v[q] = Math.min(60, Math.sqrt(a / Math.max(1e-4, Math.abs(T.k[q]) - a * ak))); }
  for (let q = n - 2; q >= 0; q--) { const b = GRIP(T, T.surf[q]) * 5.6 * k; v[q] = Math.min(v[q], Math.sqrt(v[q + 1] ** 2 + 2 * b)); }
  return v;
}

const pt = {};
// Klawisz prosi o tor ciaśniejszy albo szerszy od łuku drogi, zamiast o pełny skręt: auto samo układa się w zakręt (follow),
// a gracz przesuwa je w poprzek drogi (reach). Przy małej prędkości i poza drogą gracz ma pełny skręt.
export function assistSteer(C, player, l) {
  const v = C.fwd, T = C.track; if (!l?.follow || v < 5 || C.d === undefined || Math.abs(C.d) > C.hw + 6 || C.air || C.stun > 0.3) return player;
  const out = clamp((Math.abs(C.d) - C.hw) / 3, 0, 1), look = 6 + v * 0.45, edge = clamp(C.d, -l.lane * C.hw, l.lane * C.hw); if (T.ahead) { if (C.drift > 0.05 || !T.ahead(C, look, l.lane, pt)) return player; } else T.pointAt(C.s + look, edge, pt);
  const dx = pt.x - C.p[0], dz = pt.z - C.p[2], R = C.R, ang = Math.atan2(-(dx * R[0] + dz * R[6]), dx * R[2] + dz * R[8]);
  if (Math.abs(ang) > 1.1 + 0.4 * C.drift) return player;
  const need = (2 * v * Math.sin(ang + C.beta * (0.5 - 1.5 * C.drift))) / look, a = clamp(need / yawLimit(T, C.surf, v, HOLD(C, C.surf, v)), -1, 1);
  if (C.drift > 0.3) return clamp(a * 1.05 + player * 0.12, -1, 1); // w drifcie kąt daje klawisz, a tor pilnuje droga
  const fast = clamp((v - 9) / 9, 0, 1) * (1 - out * 0.6), reach = 1 + (l.reach - 1) * fast;
  const s = clamp(a * l.follow * (1 - 0.35 * Math.abs(player) * (a * player < 0 ? 1 : 0)) + player * reach, -1, 1);
  return T.ahead ? s + (player - s) * clamp((Math.abs(player) - 0.2) * 2, 0, 1) : s; // w mieście ulica tylko prostuje auto, a wciśnięty klawisz zawsze skręca do końca
}
// Zwraca { gas, brake } po korekcie; nie dodaje gazu, tylko odpuszcza i hamuje, gdy zakręt jest za szybki.
export function assistBrake(C, i, prof, k = 1) {
  if (!k || !prof || C.air || C.fwd < 8 || Math.abs(C.d) > C.hw + 3) return i;
  const lim = prof[clamp(Math.round(C.s + C.fwd * 0.1), 0, prof.length - 1)], x = C.fwd / lim / (1 + 0 * C.drift), low = 0.15 * C.drift; // bokiem auto i tak wytraca prędkość, więc gaz nie znika do zera
  if (x > 1.0) { i.gas *= clamp(1 - (x - 1.0) * 9, low, 1); i.brake = Math.max(i.brake, clamp((x - 1.05) * 6, 0, 0.9 - 0.45 * C.drift) * k); }
  return i;
}
// Klawisz zero-jedynkowy -> płynny skręt; przy dużej prędkości narasta wolniej.
export const RAMP = { lo: 7.6, hi: 4.9, back: 10, flip: 15 };
export function ramp(st, want, dt, v) {
  const up = RAMP.lo + (RAMP.hi - RAMP.lo) * clamp((v - 14) / 18, 0, 1), r = want === 0 ? RAMP.back : st && Math.sign(want) !== Math.sign(st) ? RAMP.flip : up;
  return st + clamp(want - st, -r * dt, r * dt);
}
