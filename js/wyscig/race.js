// Zasady przejazdu: czas, bramki, „na styk”, kary, reset na drogę. Bez grafiki.
import { rectDist, placeCar } from '../auto/physics.js';

export const RULES = {
  closeA: 0.28, closeB: 0.65,          // odległość boku auta od słupka [m]
  bonusA: 1.0, bonusB: 0.5,            // odjęte sekundy
  streakStep: 0.25, streakMax: 1.0,    // premia za serię
  post: 2, miss: 5, reset: 3,          // kary [s]
  offLimit: 30, offTime: 2.5,
};
const RD = {};

// adrenalina: rośnie od ryzyka, zużywa ją dopalanie (pełny pasek starcza na ADR.last sekund)
export const ADR = { start: 0.3, close: 0.22, tight: 0.36, slide: 0.13, air: 0.4, pass: 0.25, draft: 0.09, post: -0.15, hit: -0.3, last: 3.4, min: 0.12 };
export const thrill = (r, v) => { r.adr = Math.max(0, Math.min(1, r.adr + v)); };
// zwraca, czy silnik ma teraz dopalać; raz puszczony przycisk wymaga ponownego minimum
export function overboost(r, C, key, dt) {
  if (!r.started || r.done) return (r.over = false);
  if (C.air) thrill(r, ADR.air * dt); else if (C.speed > 13 && Math.abs(C.beta) > 0.17 && Math.abs(C.d) < C.hw + 1) thrill(r, ADR.slide * dt);
  r.over = !!key && C.fwd > 1 && (r.over ? r.adr > 0 : r.adr >= ADR.min); if (r.over) thrill(r, -dt / ADR.last); return r.over;
}

export function makeRace(T) {
  return { T, adr: ADR.start, over: false, t: 0, pen: 0, bonus: 0, gate: 0, streak: 0, best: 0, splits: [], done: false, started: false, off: 0, stuck: 0,
    dist: 0, lapN: 0, lapFrom: 0, dirty: false, down: new Set(), min: 9, side: 0, hits: 0, misses: 0, resets: 0, closes: 0, lastS: T.startS, top: 0 };
}
export const total = (r) => Math.max(0, r.t + r.pen - r.bonus);

// zwraca listę zdarzeń z tego kroku
export function stepRace(r, C, dt) {
  const ev = [], T = r.T;
  if (r.done || !r.started) return ev;
  r.t += dt; r.top = Math.max(r.top, C.speed);
  if (T.loop) lap(r, C, ev);
  const g = T.gates[r.gate];
  if (g) {
    const near = C.s - g.s;
    if (Math.abs(near) < 9) {
      g.posts.forEach((p, i) => {
        const id = r.gate * 2 + i;
        if (r.down.has(id)) return;
        const d = rectDist(C, p.x, p.z, RD) - 0.09;
        if (d <= 0 && C.p[1] < p.y + 2) {
          r.down.add(id); r.pen += r.duel ? 0 : RULES.post; r.hits++; r.hitGate = true; r.streak = 0; thrill(r, ADR.post);
          ev.push({ type: 'post', gate: r.gate, post: i, v: [C.v[0], C.v[1], C.v[2]] });
        } else if (d < r.min) { r.min = d; r.side = p.side; }
      });
    }
    if (near > C.spec.L * 0.5 + 0.2) {
      const through = Math.abs(C.d) < g.half + (g.finish ? 4 : r.duel ? 9 : 0.4) && near < 14;
      const e = { type: 'gate', gate: r.gate, finish: g.finish, ok: through, close: 0, gain: 0 };
      if (r.duel) r.streak = 0; else if (!through && !g.finish) { r.pen += RULES.miss; r.misses++; r.streak = 0; }
      else if (!r.hitGate && r.min < RULES.closeB) {
        const base = r.min < RULES.closeA ? RULES.bonusA : RULES.bonusB;
        e.close = r.min < RULES.closeA ? 2 : 1;
        e.gain = base + Math.min(RULES.streakMax, r.streak * RULES.streakStep);
        r.streak++; r.closes++; r.best = Math.max(r.best, r.streak); r.bonus += e.gain; e.dist = r.min;
      } else r.streak = 0;
      if (through && !r.hitGate && !g.finish && r.min < RULES.closeB) thrill(r, r.min < RULES.closeA ? ADR.tight : ADR.close);
      e.streak = r.streak; e.side = r.side; r.splits.push(total(r)); e.total = total(r);
      r.gate++; r.min = 9; r.hitGate = false;
      ev.push(e);
      if (g.finish) { r.done = true; ev.push({ type: 'finish', total: total(r) }); }
    }
  }
  // poza trasą albo na dachu
  const lost = Math.abs(C.d) > C.hw + RULES.offLimit || (C.R[4] < 0.3 && C.speed < 3);
  r.off = lost ? r.off + dt : 0;
  if (r.off > RULES.offTime && !r.done) { ev.push({ type: 'reset', auto: true }); resetCar(r, C); }
  return ev;
}
// Tor testowy: bez bramek i kar. Okrążenie liczy się, gdy auto przejechało całą pętlę i minęło łuk (9 m za startem);
// wyjazd poza drogę albo powrót klawiszem psuje tylko to jedno okrążenie. Dopalania nie ma, żeby pomiary dotyczyły samego auta.
function lap(r, C, ev) {
  const L = r.T.length; let d = C.s - r.lastS; if (d > L / 2) d -= L; else if (d < -L / 2) d += L;
  r.lastS = C.s; r.dist += d; r.adr = 0;
  if (Math.abs(d) > 30 || Math.abs(C.d) > C.hw + 2.5) r.dirty = true;
  if (r.dist < (r.lapN + 1) * L + 9) return;
  ev.push({ type: 'lap', n: ++r.lapN, t: r.t - r.lapFrom, ok: !r.dirty }); r.lapFrom = r.t; r.dirty = false;
}
export function resetCar(r, C) {
  if (r.T.loop) { placeCar(C, C.s, 0, 0); r.dirty = true; r.resets++; r.off = 0; return; }
  const g = r.T.gates[r.gate], prev = r.gate ? r.T.gates[r.gate - 1].s : r.T.startS;
  let s = Math.max(prev + 1, Math.min(C.s, g ? g.s - 14 : r.T.length - 5));
  if (r.T.surf[Math.round(s)] === 2) s -= 34;
  placeCar(C, Math.max(r.T.startS, s), 0, 0);
  r.pen += r.duel ? 0 : RULES.reset; r.resets++; r.off = 0; r.streak = 0;
}
