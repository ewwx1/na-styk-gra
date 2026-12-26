// Bryła sztywna 6DOF + 4 koła na promieniach. Oś lokalna: x = lewo, y = góra, z = przód.
import { clamp, lerp, smooth } from '../noise.js';
import { hurt, setDamage, slam, warm } from './damage.js';

const G = 9.81, PUSH = 0.97; // PUSH: jaka część mocy dociera do kół
export const STEP = 1 / 120;

// Prowadzenie w jednym miejscu: tu stroi się „skrętność” i stabilność.
export const TUNE = {
  peak: 0.135, peakIce: 0.12,    // kąt poślizgu dający najwięcej przyczepności [rad]; mniejszy = szybsza reakcja
  minR: 6.0,                     // najciaśniejszy skręt przy małej prędkości [m]
  yawK: 8.4, yawMaxAcc: 12.5,     // jak mocno auto dąży do zadanego obrotu [1/s], [rad/s^2]
  align: 3.4,                    // jak szybko dziób wraca do kierunku jazdy po puszczeniu kierownicy
  // drift: stuknięcie ręcznego w skręcie włącza trzymanie kąta boku; skręt go powiększa, kontra i puszczenie kierownicy kończą
  drift: 0.27, driftSteer: 0.27, driftK: 5.2, driftTurn: 0.86, driftPush: 0.1,
  // rozdział napędu: ile z różnicy obciążenia osi napędem trafia do obrotu auta i jak mocno spięte osie opierają się w ciasnym skręcie
  driveOver: 1.1, driveUnder: 0.75, driveSlide: 0.4, bind: 0.12,
  // wyważenie: jak przesunięcie masy względem fabryki zmienia obrót auta, dozwolony kąt boku i różnicę między skrętem w lewo i w prawo
  massTurn: 1.8, massSlide: 1.4, massSide: 1.6,
  // drift 4x4 po ręcznym: gra pamięta stuknięcie przez tyle sekund, a w drifcie przednia oś oddaje taką część ciągu, żeby nie wyciągała auta z łuku
  yank: 0.7, yankFree: 0.8,
  // ustawienia do driftu (garaz/drift.js): każde liczy się od wartości fabrycznej, więc przy zerze nic nie zmienia
  setAngle: 0.7,                   // ile kąta boku daje radian dodatkowego skrętu kół
  setHand: 0.42,                   // o ile głębiej (albo płycej) ręczny rzuca tyłem na wejściu [rad]; po sekundzie zostaje kąt z kierownicy
  setAir: 0.1, setWide: 0.34, setAirPush: 0.09, setAirSlide: 0.14, // twardsze tylne opony (+1 = najwyższe ciśnienie): mniej trzymania, szerszy łuk, mniejsza strata prędkości, większy bok pod gazem
  setCaster: 2.4,                  // wyprzedzenie osi: przy największym auto prostuje się tyle razy szybciej, przy najmniejszym tyle razy wolniej
  setHang: 0.95,                   // przy najmniejszym wyprzedzeniu auto jedzie bokiem jeszcze tyle sekund po puszczeniu skrętu, jeśli gracz trzyma gaz
  setGas: 1.8,                     // blokada tylnego dyferencjału: czas do zerwania tyłu samym gazem [s]
  slide: 0.1, slideGas: 0.24, slideHand: 0.42,   // dozwolony kąt boku: bazowy, pod gazem, na ręcznym [rad]
};
export const surfPeak = (T, surf) => (surf === 1 ? TUNE.peakIce : TUNE.peak);
// największa prędkość kątowa, jaką opony utrzymają przy danej prędkości [rad/s]
export function yawLimit(T, surf, v, grip = 1) { const a = GRIP(T, surf) * grip * G * 0.94; return Math.min(Math.max(v, 0.5) / TUNE.minR, a / Math.max(v, 3)); }

export function makeCar(spec, track) {
  const a = spec.wb * (1 - spec.cg), b = spec.wb * spec.cg, L = spec.tw / 2 - spec.cgx, R = -spec.tw / 2 - spec.cgx;   // odległość osi i kół od środka masy
  const C = {
    spec, track,
    p: [0, 0, 0], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0],
    steer: 0, gear: 1, want: 0, manual: false, rpm: spec.idle, shift: 0, boost: 0, nm: 0, throttle: 0, brakeIn: 0, hand: 0, over: 0, drift: 0, driftDir: 0, yank: 0, lean: 0, kick: 0, bite: 0,
    speed: 0, fwd: 0, slip: 0, spin: 0, air: 0, airTime: 0, landing: 0, hit: 0, hitX: 0, wet: 0, bal: 0,
    s: 0, d: 0, hint: -1, surf: 0,
    wheels: [
      { x: L, z: a, front: true }, { x: R, z: a, front: true },
      { x: L, z: -b, front: false }, { x: R, z: -b, front: false },
    ].map((o) => ({ ...o, comp: 0, prev: 0, on: false, rot: 0, omega: 0, slip: 0, surf: 0, gx: 0, gy: 0, gz: 0, load: 0, lat: 0, cap: spec.m * G / 4, use: 0 })),
    R: new Float64Array(9),
  };
  setDamage(C); rot(C);
  return C;
}

export function placeCar(C, s, d = 0, speed = 0, back = false) {
  const T = C.track, pt = T.pointAt(s, d, {}), sp = C.spec;
  const y = T.heightAt(pt.x, pt.z);
  C.p = [pt.x, y + sp.h + 0.05, pt.z];
  const nrm = T.normalAt(pt.x, pt.z, {});
  // orientacja: yaw + nachylenie terenu
  const e = back ? -1 : 1, f = [Math.sin(pt.h) * e, 0, Math.cos(pt.h) * e], u = [nrm.x, nrm.y, nrm.z];
  const df = f[0] * u[0] + f[1] * u[1] + f[2] * u[2];
  for (let i = 0; i < 3; i++) f[i] -= df * u[i];
  const fl = Math.hypot(...f); f[0] /= fl; f[1] /= fl; f[2] /= fl;
  const l = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]];
  C.q = mat2q(l, u, f);
  C.v = [f[0] * speed, f[1] * speed, f[2] * speed]; C.w = [0, 0, 0];
  C.steer = 0; C.gear = 1; C.want = 0; C.rpm = sp.idle; C.shift = 0; C.boost = 0; C.press = 0; C.air = 0; C.airTime = 0; C.hint = -1; C.throttle = 0; C.stun = 0; C.drift = 0; C.yank = C.kick = C.bite = C.lean = 0; C.bal = 0;
  for (const w of C.wheels) { w.cap = sp.m * G / 4; w.use = 0; w.comp = w.prev = 0.1; w.omega = speed / sp.wheelR; w.slip = 0; }
  rot(C);
}

function mat2q(l, u, f) {
  const m00 = l[0], m10 = l[1], m20 = l[2], m01 = u[0], m11 = u[1], m21 = u[2], m02 = f[0], m12 = f[1], m22 = f[2];
  const t = m00 + m11 + m22; let x, y, z, w, s;
  if (t > 0) { s = 0.5 / Math.sqrt(t + 1); w = 0.25 / s; x = (m21 - m12) * s; y = (m02 - m20) * s; z = (m10 - m01) * s; }
  else if (m00 > m11 && m00 > m22) { s = 2 * Math.sqrt(1 + m00 - m11 - m22); w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s; }
  else if (m11 > m22) { s = 2 * Math.sqrt(1 + m11 - m00 - m22); w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s; }
  else { s = 2 * Math.sqrt(1 + m22 - m00 - m11); w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s; }
  return [x, y, z, w];
}
export function rot(C) {
  const [x, y, z, w] = C.q, R = C.R;
  R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w);
  R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w);
  R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y);
}
const nrm = { x: 0, y: 1, z: 0 }, PR = {};

// Centralny dyferencjał: dzieli siłę napędową w stałym stosunku (front), a sprzęgło o sile lock (0..1) oddaje nadmiar osi, która trzyma.
// Bez sprzęgła mieląca oś zabiera napęd także drugiej, jak w zwykłej przekładni planetarnej. capF, capR: ile siły osie teraz przeniosą.
export function splitDrive(Fe, front, lock, capF, capR, out) {
  let f = Fe * front, r = Fe - f;
  if (Fe > 0 && front > 0 && front < 1) {
    if (r > capR && f < capF) { const open = Math.min(f, (capR * front) / (1 - front)), move = Math.min(r - capR, capF - f); f = open + (f + move - open) * lock; r -= move * lock; }
    else if (f > capF && r < capR) { const open = Math.min(r, (capF * (1 - front)) / front), move = Math.min(f - capF, capR - r); r = open + (r + move - open) * lock; f -= move * lock; }
  }
  out.f = f; out.r = r; return out;
}
const DS = { f: 0, r: 0 }, NODRIFT = { angle: 0, hand: 1, air: 0, caster: 0, diff: 0 };

// charakterystyka opony na luźnej nawierzchni: szczyt przy ok. 11 stopniach, łagodny spadek
function tyre(alpha, peak) {
  const x = Math.abs(alpha) / peak;
  const f = x < 1 ? Math.sin(x * Math.PI / 2) : Math.max(0.78, 1 - 0.11 * (x - 1));
  return alpha < 0 ? -f : f;
}
// opony: osobny mnożnik na suchy szuter, błoto po deszczu, piasek, śnieg i lód
// w mieście liczy się asfalt: terenowy klocek bieżnika trochę na nim pływa
export const TYRE = (C, surf) => { const s = C.spec; if (surf >= 4) return 1 - 0.6 * Math.abs((s.sum ?? 1) - 1); const T = C.track; return (T.winter ? (surf === 1 ? s.ice : s.snow) : T.wet ? s.mud : T.desert ? s.sand : s.sum) ?? 1; };
// przyczepność w zakręcie z dociskiem nadwozia przy danej prędkości
export const HOLD = (C, surf, v) => TYRE(C, surf) * C.spec.grip * (1 + aeroK(C.spec) * v * v);
export const aeroK = (s) => 0.8 * (s.aero || 0) / (s.m * G);
export const GRIP = (T, surf) => (surf === 1 ? 0.8 : surf === 2 ? 1.05 : surf === 3 ? T.map.grip.off : surf === 4 ? T.map.grip.asphalt : surf === 5 ? T.map.grip.cobble : T.map.grip.road);

// in: { gas 0..1, brake 0..1, steer -1..1 (+ prawo), hand 0/1 }
export function stepCar(C, inp, dt, world) {
  C.track.layer?.(C.p[1]);   // na mapie miasta: most czy ulica pod nim
  const sp = C.spec, ds = sp.drift || NODRIFT, T = C.track, R = C.R, p = C.p, v = C.v, w = C.w, m = sp.m, fx0 = C.fx;
  const lx = R[0], ly = R[3], lz = R[6], ux = R[1], uy = R[4], uz = R[7], fx = R[2], fy = R[5], fz = R[8];
  const vF = v[0] * fx + v[1] * fy + v[2] * fz, vL = v[0] * lx + v[1] * ly + v[2] * lz;
  const sv = Math.hypot(v[0], v[1], v[2]);
  C.fwd = vF; C.speed = sv;
  C.beta = Math.abs(vF) > 2 || sv > 2 ? Math.atan2(-vL, Math.abs(vF)) : 0;    // + = auto ślizga się w prawo względem osi

  // --- skręt: limit maleje z prędkością, kontra pomaga łapać poślizg ---
  const wy0 = w[0] * ux + w[1] * uy + w[2] * uz, za = C.wheels[0].z;
  const lim = sp.steer / (1 + Math.max(0, vF) * 0.043) + 0.045;
  // przednie koła celują w kąt najwyższej przyczepności względem kierunku ruchu przedniej osi
  const dirF = Math.atan2(-(vL + wy0 * za), Math.max(2, vF));
  const pk = surfPeak(T, C.surf) * 1.12;
  const fast = smooth(4.5, 10, vF);
  const want = clamp(lerp(inp.steer * lim, dirF * Math.max(Math.abs(inp.steer), lerp(0.3, 0.92, smooth(0.1, 0.34, Math.abs(C.beta)))) + inp.steer * pk, fast * (1 - 0.85 * C.stun)), -0.68 - ds.angle, 0.68 + ds.angle);
  const rate = 7.5 * dt;
  C.steer += clamp(want + fx0.pull - C.steer, -rate, rate); C.stun = Math.max(0, C.stun - dt * 1.1);

  C.throttle += clamp(inp.gas - C.throttle, -9 * dt, 6 * dt);
  let gas = C.throttle, brake = inp.brake, reverse = false;
  if (brake > 0.1 && vF < 1.2 && gas < 0.1) { reverse = true; }
  C.brakeIn = reverse ? 0 : brake; C.hand = inp.hand;

  // --- drift ---
  const key = inp.key ?? inp.steer; // sam klawisz gracza, bez poprawki ułatwień
  // spięty tylny most zrywa oba koła naraz, więc pełny gaz i pełny skręt wystarczą zamiast ręcznego; tylko dla klawisza gracza, boty jadą swoim torem
  C.kick = ds.diff > 0 && inp.me && Math.abs(key) > 0.8 && gas > 0.6 && brake < 0.1 && vF > 7 && vF < 34 && C.on > 2 && C.drift < 0.3 ? C.kick + dt : 0;
  const kick = C.kick > TUNE.setGas * (1.2 - ds.diff);
  // 4x4: ręczny chwilę przed skrętem też zaczyna drift, a odpuszczony na moment gaz go nie kończy
  C.yank = inp.hand && sp.front > 0 && vF > 7 ? TUNE.yank : Math.max(0, C.yank - dt); const fresh = C.yank > 0;
  const enter = (inp.hand || kick || (fresh && key * (C.drift < 0.3 ? Math.sign(key) : C.driftDir) > 0.4 && C.drift < 1 && brake < 0.5)) && Math.abs(key) > 0.2 && vF > 7 && C.on > 2;
  if (enter) { if (C.drift < 0.3) C.driftDir = Math.sign(key); C.drift = Math.min(1, kick ? Math.max(C.drift, 0.3) : C.drift + dt * 6 * ds.hand * ds.hand); }
  // lean: skręt w stronę driftu; przy małym wyprzedzeniu koła nie wracają same, więc opada z opóźnieniem, a kontra kończy go od razu
  const push = key * C.driftDir; C.lean = ds.caster < 0 && C.drift > 0 && push > -0.3 && gas > 0.15 && brake < 0.5 ? Math.max(push, Math.min(1, C.lean) - dt / (-TUNE.setHang * ds.caster)) : push;
  if (C.drift > 0 && !enter) { const into = C.lean, keep = into > 0.15 && (gas > 0.15 || fresh) && brake < 0.5 && vF > 5 && C.stun < 0.2; C.drift = keep ? Math.min(1, C.drift + dt * 3) : Math.max(0, C.drift - dt * (into < -0.3 || brake > 0.5 ? 4 : 2.4 * TUNE.setCaster ** ds.caster)); }
  C.bite = inp.hand && C.drift > 0 ? ds.hand - 1 : Math.abs(C.bite) < 0.01 ? 0 : C.bite * (1 - 1.8 * dt);
  const dr = C.drift;

  // --- skrzynia ---
  const g = sp.vg[C.gear - 1];
  const wheelV = Math.max(0, C.spin * 7 + Math.abs(vF));
  const target = clamp((wheelV / g) * sp.redline, sp.idle + gas * 1700 * (Math.abs(vF) < 4 ? 1 : 0), sp.redline * 1.03);
  C.rpm += (target - C.rpm) * Math.min(1, dt * 16);
  if (C.shift > 0) C.shift -= dt;
  else if (C.manual) { // ręczna: kierowca wybiera bieg, a skrzynia odmawia tylko redukcji, która przekręciłaby silnik
    if (C.want) { const k = clamp(C.gear + Math.sign(C.want), 1, sp.vg.length), ok = k > C.gear || (k < C.gear && Math.abs(vF) < sp.vg[k - 1] * 1.04); if (ok) { C.gear = k; C.shift = sp.shiftT * fx0.shift * (C.want > 0 ? 1 : 0.5); } else if (k !== C.gear) C.refuse = 1; C.want = 0; }
    else if (C.gear > 1 && Math.abs(vF) < 1) C.gear = 1; // po zatrzymaniu wraca jedynka, żeby auto dało się ruszyć
  }
  else if (!C.lock) {
    const rr = (Math.abs(vF) / g) * sp.redline;
    if (C.gear < sp.vg.length && rr > sp.redline * 0.955) { C.gear++; C.shift = sp.shiftT * fx0.shift; }
    else if (C.gear > 1 && rr < sp.redline * (0.955 * (sp.vg[C.gear - 2] / g) - 0.13)) { C.gear--; C.shift = sp.shiftT * fx0.shift * 0.5; }
  }
  // moment silnika przez przełożenie; na starcie sprzęgło trzyma obroty, turbina goni zadane ciśnienie
  const rn = Math.abs(vF) / g, n = clamp(rn, C.gear === 1 ? 0.42 * gas : 0.12, 1.03), want3 = sp.boost ? sp.boost * sp.spool(n) * gas : 0;
  C.boost += (want3 - C.boost) * Math.min(1, dt / (want3 > C.boost ? sp.lag * 0.45 : 0.09 + (sp.hold || 0)));
  C.press = C.boost + (sp.psc ? sp.scp(n) * Math.min(1, gas * 1.4) : 0);
  C.over += ((inp.over ? 1 : 0) - C.over) * Math.min(1, dt * (inp.over ? 7 : 10));
  C.nm = rn > 1.02 ? 0 : Math.min(sp.cap, sp.torque(n * sp.redline) * (1 + 0.68 * C.press)) * (1 + 0.8 * C.over) * fx0.pow * (C.dmg.rad > 0 || C.heat > 0 ? warm(C, gas, dt) : 1);
  const drive = C.shift > 0 ? 0.1 : 1;
  let Fe = gas * drive * C.nm * PUSH * (sp.redline * Math.PI / 30) / g;
  if (reverse) Fe = vF > -10 ? -brake * m * 7 : 0;
  else if (gas < 0.05 && Math.abs(vF) > 1) Fe = -Math.sign(vF) * m * (C.manual ? 0.4 + 1.5 * Math.min(1.1, rn) ** 2 : 0.55); // na ręcznej silnik hamuje tym mocniej, im niższy bieg

  // ręczny rozpina centralne sprzęgło, żeby blokował tylko tył
  const lock = inp.hand ? 0 : sp.lock ?? 0, Wh = C.wheels; splitDrive(Fe, sp.front, lock, Wh[0].cap + Wh[1].cap, Wh[2].cap + Wh[3].cap, DS); if (dr > 0 && Fe > 0) DS.f *= 1 - TUNE.yankFree * dr * smooth(9, 24, sv);

  // --- siły ---
  let Fx = 0, Fy = -m * G, Fz = 0, tx = 0, ty = 0, tz = 0;
  const add = (X, Y, Z, rx, ry, rz) => { Fx += X; Fy += Y; Fz += Z; tx += ry * Z - rz * Y; ty += rz * X - rx * Z; tz += rx * Y - ry * X; };
  let on = 0, slipSum = 0, spinSum = 0, wet = 0;
  const restY = -sp.h + sp.wheelR;      // położenie osi koła w spoczynku względem środka masy
  const grounded = uy > 0.25;
  C.landing = 0;
  for (const W of C.wheels) {
    // mocowanie
    const ax = W.x * lx + restY * ux + W.z * fx, ay = W.x * ly + restY * uy + W.z * fy, az = W.x * lz + restY * uz + W.z * fz;
    const wx = p[0] + ax, wy = p[1] + ay, wz = p[2] + az;
    const gy = T.heightAt(wx, wz);
    // comp: ugięcie; koło w pełni wysunięte 0.14 m pod położeniem spoczynkowym
    const comp = (gy - (wy - sp.wheelR)) / Math.max(0.4, uy) + 0.0;
    W.gx = wx; W.gy = gy; W.gz = wz;
    const drop = -0.12;
    if (!grounded || comp < drop) {
      W.on = false; W.prev = drop; W.comp = lerp(W.comp, drop, Math.min(1, dt * 14)); W.load = 0; W.lat = 0; W.cap = W.use = 0;
      if (!W.front) W.omega += clamp((gas * 90 + 0) - W.omega, -40 * dt, 60 * dt); 
      W.slip *= 0.9; W.rot += W.omega * dt; continue;
    }
    T.normalAt(wx, wz, nrm);
    const rx = ax - ux * (sp.wheelR + Math.min(0, comp)), ry = ay - uy * (sp.wheelR + Math.min(0, comp)), rz = az - uz * (sp.wheelR + Math.min(0, comp));
    const cvx = v[0] + w[1] * rz - w[2] * ry, cvy = v[1] + w[2] * rx - w[0] * rz, cvz = v[2] + w[0] * ry - w[1] * rx;
    const vn = cvx * nrm.x + cvy * nrm.y + cvz * nrm.z;
    // sprężyna: statyczne ugięcie ~0.1 m liczone od pełnego wysunięcia
    const c2 = comp - drop;
    let N = sp.k * c2 * 0.86 + sp.pre - sp.c * vn * (vn > 0 ? 1.15 : 0.85);
    if (c2 > sp.travel) N += (c2 - sp.travel) * sp.k * 7 - vn * sp.c * 1.6;
    N = clamp(N, 0, m * 38);
    if (!W.on && vn < -1.6) C.landing = Math.max(C.landing, -vn);
    W.on = true; on++; W.comp = clamp(comp, drop, 0.17); W.load = N;
    W.surf = T.surfaceAt(wx, wz);
    if (W.surf === 2) wet++;

    // kierunki na płaszczyźnie podłoża
    const st = W.front ? C.steer : 0, cs = Math.cos(st), sn = Math.sin(st);
    let dx = fx * cs - lx * sn, dy = fy * cs - ly * sn, dz = fz * cs - lz * sn;
    const dn = dx * nrm.x + dy * nrm.y + dz * nrm.z; dx -= dn * nrm.x; dy -= dn * nrm.y; dz -= dn * nrm.z;
    const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
    // prawo = przód × góra
    const ex = dy * nrm.z - dz * nrm.y, ey = dz * nrm.x - dx * nrm.z, ez = dx * nrm.y - dy * nrm.x;
    const vlon = cvx * dx + cvy * dy + cvz * dz, vlat = cvx * ex + cvy * ey + cvz * ez;

    let mu = GRIP(T, W.surf) * TYRE(C, W.surf) * sp.grip * (W.front ? 1.02 : sp.rearBias * (1 - TUNE.setAir * ds.air) * (1 - 0.3 * C.stun)) * fx0.w[(W.front ? 0 : 2) + (W.x > 0 ? 0 : 1)];
    mu *= 1 - 0.09 * clamp(N / (m * G * 0.25) - 1, 0, 1.6);      // wrażliwość na obciążenie
    const Fm = mu * N;
    // wzdłuż
    let Fl = 0;
    const share = W.front ? sp.front : 1 - sp.front; Fl += (W.front ? DS.f : DS.r) * 0.5; W.cap = Fm * (sp.drvLim ?? 0.94);
    const bk = brake * !reverse * m * G * 1.2 * sp.brake * (W.front ? 0.31 : 0.19);
    const hb = inp.hand && !W.front ? m * G * 0.2 * ds.hand : 0;
    const stop = Math.min(bk + hb, (Math.abs(vlon) * m * 0.25) / dt * 0.6);
    Fl -= Math.sign(vlon) * stop;
    let sat = 0;
    const lm = stop > 0 ? sp.brakeLim ?? 0.94 : sp.drvLim ?? 0.94, pn = stop > 0 ? sp.brakePen ?? 0.1 : sp.drvPen ?? 0.1; if (Math.abs(Fl) > Fm * lm) { sat = Math.abs(Fl) / (Fm * lm + 1) - 1; Fl = Math.sign(Fl) * Fm * lm * (1 - pn * clamp(sat, 0, 1)); }
    W.use = stop > 0 ? 0 : Math.abs(Fl) / (Fm + 1);
    // w poprzek
    const alpha = Math.atan2(vlat, Math.max(Math.abs(vlon), 2.6));
    const peak = surfPeak(T, W.surf);
    let latCap = Math.sqrt(1 - (Fl / (Fm + 1)) ** 2 * (Fl > 0 ? 0.6 : 0.6));
    if (inp.hand && !W.front) latCap *= 0.46 ** ds.hand;
    let Fs = -tyre(alpha, peak) * Fm * latCap;
    const cap = (Math.abs(vlat) * m * 0.25) / dt * 0.5;            // nie odwracaj znaku poślizgu w jednym kroku
    Fs = clamp(Fs, -cap, cap);
    W.lat = Fs / (Fm + 1);
    add(nrm.x * N + dx * Fl + ex * Fs, nrm.y * N + dy * Fl + ey * Fs, nrm.z * N + dz * Fl + ez * Fs, rx, ry * sp.rollArm, rz);

    // widoczne koło i poślizg
    const spinning = share && Fe > 0 ? clamp(sat, 0, 1.4) : 0;
    const locked = (brake > 0.6 && !reverse && bk > Fm) || (inp.hand && !W.front) ? 1 : 0;
    const om = locked ? vlon * 0.15 : vlon + spinning * 9;
    W.omega += (om / sp.wheelR - W.omega) * Math.min(1, dt * 20); W.rot += W.omega * dt;
    const sl = Math.abs(vlat) * 0.16 + spinning * 0.7 + (locked ? Math.min(1, Math.abs(vlon) * 0.12) : 0);
    W.slip += (Math.min(1.6, sl) - W.slip) * Math.min(1, dt * 14);
    slipSum += W.slip; if (share) spinSum += spinning * (sp.front ? 0.25 : 0.5);
  }
  C.on = on; C.wet = wet;
  // która oś zużywa więcej przyczepności na napęd: + tył (auto dokręca), − przód (auto wyjeżdża z łuku); napęd na jedną oś ma to już w strojeniu
  C.bal += ((sp.front ? clamp((Wh[2].use + Wh[3].use - Wh[0].use - Wh[1].use) / 2, -0.35, 0.3) : 0) - C.bal) * Math.min(1, dt * 9);
  C.slip += (slipSum / 4 - C.slip) * Math.min(1, dt * 10); C.spin += (spinSum - C.spin) * Math.min(1, dt * 9);

  if (C.landing > 9) slam(C, C.landing);

  // --- opory ---
  const off = C.wheels.reduce((n, W) => n + (W.on && W.surf === 3 ? 1 : 0), 0);
  C.offroad = off;
  const cd = (sp.cd ?? 0.5) + fx0.cd, rr = on ? m * G * (0.014 + fx0.roll + off * 0.017 * sp.clear + wet * 0.055 * sp.clear) : 0;
  if (sv > 0.05) {
    const k = (cd * sv * sv + Math.min(rr, sv * m * 4)) / sv;
    Fx -= v[0] * k; Fy -= v[1] * k * 0.3; Fz -= v[2] * k;
  }
  // docisk nadwozia
  if (on && sp.aero) { const k = sp.aero * vF * vF; Fx -= ux * k; Fy -= uy * k; Fz -= uz * k; }
  // --- pomoc arcade: tłumienie obrotu i ratunek przy dużym kącie poślizgu ---
  const wyaw = w[0] * ux + w[1] * uy + w[2] * uz;
  if (on >= 2) {
    // regulator obrotu: kierownica zadaje prędkość kątową, a nie tylko kąt kół
    const I = sp.inertia[1], yawR = -wyaw, dir = vF < -0.5 ? -1 : 1, tail = sp.cg0 - sp.cg;   // tail: o ile więcej masy niż fabrycznie wisi na tylnej osi
    const allow = TUNE.slide + TUNE.slideGas * gas * (1 - brake) * Math.abs(inp.steer) + TUNE.slideHand * inp.hand * ds.hand + TUNE.setAirSlide * ds.air * gas * Math.abs(inp.steer) + TUNE.driveSlide * Math.max(0, C.bal) * Math.abs(inp.steer) + TUNE.massSlide * Math.max(-0.03, tail) * Math.abs(inp.steer);
    const over = Math.sign(C.beta) * Math.max(0, Math.abs(C.beta) - allow), settle = C.beta * (1 - Math.min(1, Math.abs(inp.steer) * 1.6)) * smooth(3, 9, sv);
    let want2 = inp.steer * dir * yawLimit(T, C.surf, sv, HOLD(C, C.surf, sv) * fx0.hold) * (inp.hand ? 1 + 0.45 * ds.hand : 1 + 0.12 * gas);
    if (dir > 0) want2 *= 1 + (C.bal > 0 ? TUNE.driveOver : TUNE.driveUnder) * C.bal * (1 - dr) - TUNE.bind * clamp((lock - 0.4) / 0.6, 0, 1) * smooth(18, 7, sv);
    if (dir > 0) want2 *= 1 + TUNE.massTurn * tail - TUNE.massSide * (sp.cgx / sp.tw) * inp.steer; // cięższa strona po wewnętrznej łuku pomaga skręcić
    if (dir > 0) want2 += (over * 5.5 + settle * TUNE.align * TUNE.setCaster ** ds.caster) * (1 - dr);
    if (dr > 0 && dir > 0) { // auto samo trzyma kąt boku, a kierownica tylko go zmienia
      const ln = C.lean, late = ln - key * C.driftDir, at = -C.driftDir * (TUNE.drift * (1 - 0.8 * Math.max(0, ds.caster) * clamp(1 - 3 * ln, 0, 1)) + (TUNE.driftSteer + TUNE.setAngle * ds.angle) * clamp(ln, -0.6, 1) + TUNE.setHand * C.bite), turn = C.driftDir * yawLimit(T, C.surf, sv, HOLD(C, C.surf, sv) * fx0.hold) * TUNE.driftTurn * (1 - TUNE.setWide * ds.air) * clamp(inp.key === undefined ? 0.35 + 0.65 * inp.steer * C.driftDir : inp.steer * C.driftDir + late, -0.4, 1);
      want2 = lerp(want2, turn + (C.beta - at) * TUNE.driftK, dr);
      const k = m * G * (TUNE.driftPush + TUNE.setAirPush * ds.air) * dr * gas * smooth(0.12, 0.3, Math.abs(C.beta)) * smooth(34, 16, sv) * GRIP(T, C.surf) / Math.max(sv, 5); Fx += v[0] * k; Fz += v[2] * k; // koła mielą dalej w kierunku jazdy, więc bok nie zatrzymuje auta
    }
    const acc = clamp((want2 - yawR) * TUNE.yawK, -TUNE.yawMaxAcc, TUNE.yawMaxAcc) * smooth(0.6, 5, sv) * (on / 4) * (1 - 0.92 * C.stun); // po zderzeniu auto przez chwilę obraca się samo
    tx -= ux * acc * I; ty -= uy * acc * I; tz -= uz * acc * I;
    C.airTime = 0; C.air = 0;
  } else if (on === 0) {
    C.airTime += dt; C.air = C.airTime > 0.1 ? 1 : 0;
    // w locie auto szuka toru lotu i nie koziołkuje
    const I = sp.inertia[0];
    const tgt = clamp(v[1] / Math.max(8, sv), -0.35, 0.3), pitch = fy;
    const wp = w[0] * lx + w[1] * ly + w[2] * lz, wr = w[0] * fx + w[1] * fy + w[2] * fz;
    const tp = -(tgt - pitch) * I * 9 - wp * I * 3.2, tr = -(ly) * -sp.inertia[2] * -14 - wr * sp.inertia[2] * 4;
    tx += lx * tp + fx * tr; ty += ly * tp + fy * tr; tz += lz * tp + fz * tr;
  }
  // --- karoseria o ziemię (dach, rogi) ---
  if (uy < 0.75 || C.landing > 5) {
    for (const [bx, by, bz] of [[0.75, 0.75, 0.9], [-0.75, 0.75, 0.9], [0.75, 0.75, -1.2], [-0.75, 0.75, -1.2], [0.85, -0.1, 2], [-0.85, -0.1, 2], [0.85, -0.1, -2], [-0.85, -0.1, -2]]) {
      const rx = bx * lx + by * ux + bz * fx, ry = bx * ly + by * uy + bz * fy, rz = bx * lz + by * uz + bz * fz;
      const pen = T.heightAt(p[0] + rx, p[2] + rz) - (p[1] + ry);
      if (pen > 0) {
        const cvx = v[0] + w[1] * rz - w[2] * ry, cvy = v[1] + w[2] * rx - w[0] * rz, cvz = v[2] + w[0] * ry - w[1] * rx;
        const N = clamp(pen * m * 130 - cvy * m * 7, 0, m * 60);
        add(-clamp(cvx * m * 2, -N * 0.5, N * 0.5), N, -clamp(cvz * m * 2, -N * 0.5, N * 0.5), rx, ry, rz);
      }
    }
  }

  // --- całkowanie ---
  v[0] += (Fx / m) * dt; v[1] += (Fy / m) * dt; v[2] += (Fz / m) * dt;
  const tl = tx * lx + ty * ly + tz * lz, tu = tx * ux + ty * uy + tz * uz, tf = tx * fx + ty * fy + tz * fz;
  let wl = w[0] * lx + w[1] * ly + w[2] * lz + (tl / sp.inertia[0]) * dt;
  let wu = wyaw + (tu / sp.inertia[1]) * dt;
  let wf = w[0] * fx + w[1] * fy + w[2] * fz + (tf / sp.inertia[2]) * dt;
  wl *= 1 - 0.9 * dt; wf *= 1 - 1.4 * dt; wu = clamp(wu, -3.6 - 2.4 * C.stun, 3.6 + 2.4 * C.stun);
  wl = clamp(wl, -5, 5); wf = clamp(wf, -5, 5);
  w[0] = wl * lx + wu * ux + wf * fx; w[1] = wl * ly + wu * uy + wf * fy; w[2] = wl * lz + wu * uz + wf * fz;
  p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
  const [qx, qy, qz, qw] = C.q, h = dt * 0.5;
  let nx = qx + h * (w[0] * qw + w[1] * qz - w[2] * qy), ny = qy + h * (w[1] * qw + w[2] * qx - w[0] * qz);
  let nz = qz + h * (w[2] * qw + w[0] * qy - w[1] * qx), nw = qw - h * (w[0] * qx + w[1] * qy + w[2] * qz);
  const nl = 1 / Math.hypot(nx, ny, nz, nw); C.q = [nx * nl, ny * nl, nz * nl, nw * nl];
  rot(C);

  C.hit *= Math.exp(-dt * 5);
  if (world) { collide(C, world); if (world.walls) hitWalls(C, world); }
  T.project(p[0], p[2], PR);
  C.s = PR.i < 0 ? C.s : PR.s; C.d = PR.i < 0 ? 999 : PR.d; C.hw = PR.w; C.surf = PR.surf; C.idx = PR.i;
  const gh = T.heightAt(p[0], p[2]);
  if (p[1] < gh - 1.5) { p[1] = gh + sp.h; v[1] = Math.max(0, v[1]); }
}

// Najbliższy punkt obrysu auta (prostokąt w planie) do punktu; zwraca odległość (ujemna = w środku)
export function rectDist(C, px, pz, out) {
  const R = C.R, sp = C.spec;
  const fl = Math.hypot(R[2], R[8]) || 1, fx = R[2] / fl, fz = R[8] / fl, lx = fz, lz = -fx;
  const dx = px - C.p[0], dz = pz - C.p[2];
  const a = dx * lx + dz * lz, b = dx * fx + dz * fz, hw = sp.W / 2, hl = sp.L / 2;
  const ca = clamp(a, -hw, hw), cb = clamp(b, -hl, hl);
  let ex = a - ca, ez = b - cb, d = Math.hypot(ex, ez);
  if (d < 1e-6) {
    const ox = hw - Math.abs(a), oz = hl - Math.abs(b);
    if (ox < oz) { ex = Math.sign(a) || 1; ez = 0; d = -ox; } else { ex = 0; ez = Math.sign(b) || 1; d = -oz; }
  } else { ex /= d; ez /= d; }
  out.nx = ex * lx + ez * fx; out.nz = ex * lz + ez * fz;           // od auta do punktu
  out.rx = ca * lx + cb * fx; out.rz = ca * lz + cb * fz; out.local = ca; out.along = cb;
  return d;
}
const RD = {};
function collide(C, world) {
  const v = C.v, w = C.w, m = C.spec.m, Iy = C.spec.inertia[1];
  world.near(C.p[0], C.p[2], (o) => {
    if (C.p[1] > o.y + o.h) return;
    const d = rectDist(C, o.x, o.z, RD) - o.r;
    if (d >= 0) return;
    let nx = -RD.nx, nz = -RD.nz;                        // wypychanie auta
    // trafienie bokiem maski ześlizguje auto po przeszkodzie, zamiast zatrzymywać je w miejscu
    const sh = smooth(0.22, 0.7, Math.abs(RD.local) / (C.spec.W / 2)) * 0.82;
    if (sh > 0 && C.fwd > 3) { const sg = -Math.sign(RD.local), ll = Math.hypot(C.R[0], C.R[6]) || 1; nx = lerp(nx, (C.R[0] / ll) * sg, sh); nz = lerp(nz, (C.R[6] / ll) * sg, sh); const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl; }
    C.p[0] += nx * -d; C.p[2] += nz * -d;
    const cvx = v[0] + w[1] * RD.rz - (o.vx || 0), cvz = v[2] - w[1] * RD.rx - (o.vz || 0);
    const vn = cvx * nx + cvz * nz;
    if (vn >= 0) return;
    const rn = RD.rz * nx - RD.rx * nz;
    const j = (-(1 + 0.12) * vn) / (1 / m + (rn * rn) / Iy) * o.hard;
    v[0] += (j * nx) / m; v[2] += (j * nz) / m; w[1] += (rn * j * 0.55) / Iy; o.hitBy?.(j, nx, nz);
    // tarcie wzdłuż przeszkody
    const txx = -nz, tzz = nx, vt = cvx * txx + cvz * tzz, rt = RD.rz * txx - RD.rx * tzz;
    const jt = clamp(-vt / (1 / m + (rt * rt) / Iy), -0.1 * j, 0.1 * j);
    v[0] += (jt * txx) / m; v[2] += (jt * tzz) / m; w[1] += (rt * jt * 0.5) / Iy;
    if (sh > 0 && C.hit < 0.05) { const lose = 1 - 0.2 * sh; v[0] *= lose; v[2] *= lose; }   // otarcie kosztuje prędkość, ale nie przejazd
    const f = Math.min(1, -vn / 12);
    const dv = j / m; if (dv > 2) { hurt(C, RD.local, RD.along, dv); (C.dents ||= []).push({ x: RD.local, z: RD.along, k: clamp(dv / 12, 0, 1), dir: [nx, nz] }); }
    if (f > 0.03 && f > C.hit * 0.8) { C.hit = f; C.hitX = -Math.sign(RD.local) * Math.sign(1); C.hitAt = [C.p[0] + RD.rx, C.p[1], C.p[2] + RD.rz]; C.hitNew = f; C.hitKind = o.kind; }
  });
}

// Ściany domów i poręcze mostów: odcinek z normalną na zewnątrz. Liczy się róg auta, który wszedł najgłębiej.
// Ściana sięga 3 m w głąb, więc róg, który minął jej koniec, bywa od razu głęboko: wtedy auto wychodzi stopniowo, a nie jednym skokiem w bok.
const DEEP = 0.7, EASE = 0.05;
function hitWalls(C, world) {
  const { p, v, w, R } = C, m = C.spec.m, Iy = C.spec.inertia[1], fl = Math.hypot(R[2], R[8]) || 1, fx = R[2] / fl, fz = R[8] / fl, hw = C.spec.W / 2, hl = C.spec.L / 2;
  let shallow = false; const hit = (o, late) => {
    if (p[1] < o.y0 || p[1] > o.y1 || (p[0] - o.ax) * o.nx + (p[2] - o.az) * o.nz < -1) return; let pen = 0, lx = 0, lz = 0;
    for (const [a, b] of CORNER) { const rx = fz * a * hw + fx * b * hl, rz = -fx * a * hw + fz * b * hl, dx = p[0] + rx - o.ax, dz = p[2] + rz - o.az, d = dx * o.nx + dz * o.nz, t = dx * o.tx + dz * o.tz; if (d < pen && d > -3 && t >= 0 && t <= o.len) { pen = d; lx = a * hw; lz = b * hl; } }
    if (!pen) return; if (pen < -DEEP) { if (!late) { (deep ||= []).push(o); return; } if (shallow) return; pen = -EASE; } else shallow = true;
    const rx = fz * lx + fx * lz, rz = -fx * lx + fz * lz, { nx, nz } = o; p[0] -= nx * pen; p[2] -= nz * pen;
    const cx = v[0] + w[1] * rz, cz = v[2] - w[1] * rx, vn = cx * nx + cz * nz; if (vn >= 0) return;
    const rn = rz * nx - rx * nz, soft = o.kind === 'rail' || o.kind === 'soft', j = (-(1 + (soft ? 0.25 : 0.14)) * vn) / (1 / m + (rn * rn) / Iy);
    v[0] += (j * nx) / m; v[2] += (j * nz) / m; w[1] += (rn * j * 0.6) / Iy;
    const vt = cx * o.tx + cz * o.tz, jt = clamp(-vt * m * 0.4, -0.14 * j, 0.14 * j); v[0] += (jt * o.tx) / m; v[2] += (jt * o.tz) / m;
    const f = Math.min(1, -vn / 12), dv = j / m; if (dv > 2.4) { hurt(C, lx, lz, dv * (soft ? 0.6 : 0.85)); (C.dents ||= []).push({ x: lx, z: lz, k: clamp(dv / 13, 0, 1), dir: [nx, nz] }); }
    if (f > 0.03 && f > C.hit * 0.8) { C.hit = f; C.hitX = -Math.sign(lx); C.hitAt = [p[0] + rx, p[1], p[2] + rz]; C.hitNew = f; C.hitKind = o.kind === 'rock' ? 'rock' : 'car'; }
  };
  let deep = null; world.walls(p[0], p[2], hit); if (deep) for (const o of deep) hit(o, true);
}
const CORNER = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
