// Spacer po garażu oczami mechanika: chodzenie, kolizje, wybór auta. Na podnośniku stoi wybrany projekt, z tyłu hali dwa kolejne.
import { clamp, lerp } from '../noise.js';

const EYE = 1.66, RAD = 0.27, REACH = 1.5, SLOTS = [[2.55, -8.7, 0.42], [-2.55, -8.7, -0.42]]; // x, z, obrót aut z tyłu hali
export const HALL = { x: 5.5, z0: -12.5, z1: 6.5 };
// meble: środek, połowy wymiarów
const SOLID = [[1.62, -0.1, 0.25, 0.3], [-1.62, -0.1, 0.25, 0.3], [-5.08, -2.2, 0.42, 2.25], [5.0, -2.4, 0.42, 1.65, 'rack'], [5.05, 1.1, 0.36, 0.95], [-4.6, 2.2, 0.28, 0.28], [-4.3, 2.9, 0.28, 0.28], [5.1, 4.2, 0.36, 1.36, 'store']].map(([x, z, hx, hz, store]) => ({ x, z, hx, hz, a: 0, store }));
const $ = (i) => document.getElementById(i);

export class Walk {
  // o: { G garaż, projects(), current(), choose(id), tune(), drive(), leave(), tools, inp, about(p), canvas }
  constructor(o) {
    Object.assign(this, o); this.on = false; this.t = null; this.fade = 0; const C = this.canvas;
    addEventListener('mousemove', (e) => { if (this.on && document.pointerLockElement === C && e.timeStamp - this.at > 120 && Math.hypot(e.movementX, e.movementY) < 400) this.turn(e.movementX, e.movementY, 0.0021); }); // zaraz po przejęciu kursora przeglądarka zgłasza skok, który szarpał głową
    document.addEventListener('pointerlockchange', (e) => { this.at = e.timeStamp; if (this.on) this.hint(); });
    C.addEventListener('pointerdown', (e) => {
      if (!this.on) return; if (e.pointerType === 'mouse') { if (document.pointerLockElement !== C) { this.lock(); this.look = { id: e.pointerId, x: e.clientX, y: e.clientY }; } return; }
      const q = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; if (e.clientX < innerWidth * 0.45 && !this.move) this.move = q; else this.look = q;
    });
    addEventListener('pointermove', (e) => { if (!this.on) return; if (this.look?.id === e.pointerId && (e.pointerType !== 'mouse' || document.pointerLockElement !== C)) { this.turn(e.clientX - this.look.x, e.clientY - this.look.y, 0.005); this.look.x = e.clientX; this.look.y = e.clientY; } if (this.move?.id === e.pointerId) { this.move.x = e.clientX; this.move.y = e.clientY; } });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (this.look?.id === e.pointerId) this.look = null; if (this.move?.id === e.pointerId) this.move = null; });
    addEventListener('keydown', (e) => { if (e.key === 'Shift') this.run = true; }); addEventListener('keyup', (e) => { if (e.key === 'Shift') this.run = false; }); addEventListener('blur', () => { this.run = false; this.move = this.look = null; });
    $('wuse').onclick = () => this.act('use'); $('whood').onclick = () => this.act('hood'); $('wout').onclick = () => this.leave();
  }
  lock() { if (matchMedia('(pointer:coarse)').matches) return; try { const r = this.canvas.requestPointerLock?.(); r?.catch?.(() => {}); } catch {} } // gdy ramka strony na to nie pozwala, zostaje przeciąganie
  open() {
    this.on = true; this.x = 3.1; this.z = 4.6; this.yaw = -2.5; this.pitch = -0.10; this.vx = this.vz = 0; this.bob = 0; this.step = 0; this.fade = 1; this.next = null; this.t = null; this.shown = '';
    this.G.walk = this; this.G.hoodT = 0; this.park(); $('walk').hidden = false; $('wuse').hidden = $('whood').hidden = true; document.activeElement?.blur(); this.lock(); this.hint();
  }
  close() { this.on = false; this.move = this.look = this.t = null; this.G.walk = null; this.G.snap = true; this.G.shade(false); this.G.e.post.mat.uniforms.uFade.value = 0; $('walk').hidden = true; if (document.pointerLockElement) document.exitPointerLock(); }
  // na tył hali trafiają dwa kolejne projekty, które nie stoją na podnośniku
  park() { const cur = this.current().id, l = this.projects().filter((p) => p.id !== cur), k = this.parked || []; const keep = k.filter((id) => l.some((p) => p.id === id)); for (const p of l) if (keep.length < SLOTS.length && !keep.includes(p.id)) keep.push(p.id); this.parked = keep; this.G.park(keep.map((id, i) => ({ p: l.find((q) => q.id === id), at: SLOTS[i] }))); this.G.shade(true); this.G.shelf(this.inv()); }
  hint() { const m = matchMedia('(pointer:coarse)').matches; $('whint').textContent = m ? 'Lewa strona ekranu: chodzenie, prawa: rozglądanie' : document.pointerLockElement === this.canvas ? 'WSAD: chodzenie, Shift: szybciej, Esc: uwolnij kursor' : 'WSAD: chodzenie, przeciągnij myszą, żeby się rozejrzeć, Esc: wyjście'; }
  turn(dx, dy, k) { this.yaw -= clamp(dx, -200, 200) * k; this.pitch = clamp(this.pitch - clamp(dy, -200, 200) * k, -1.25, 1.1); }

  boxes() { const s = this.G.spec, B = [...SOLID, { x: 0, z: (this.G.car.S.nose + this.G.car.S.tail) / 2, hx: s.bodyW / 2 + 0.03, hz: (this.G.car.S.nose - this.G.car.S.tail) / 2 + 0.12, a: 0, car: this.current(), lift: true, rear: s.rear }]; for (const q of this.G.others) if (q.car) B.push({ x: q.at[0], z: q.at[1], hx: q.car.spec.bodyW / 2 + 0.03, hz: (q.car.S.nose - q.car.S.tail) / 2 + 0.12, a: q.at[2], car: q.p }); return B; }
  // odległość od obrysu w układzie bryły; ujemna oznacza środek
  gap(b, x, z) { const c = Math.cos(b.a), s = Math.sin(b.a), dx = x - b.x, dz = z - b.z, u = dx * c - dz * s, v = dx * s + dz * c, ox = Math.abs(u) - b.hx, oz = Math.abs(v) - b.hz; return { u, v, ox, oz, c, s, d: ox > 0 || oz > 0 ? Math.hypot(Math.max(ox, 0), Math.max(oz, 0)) : Math.max(ox, oz) }; }
  collide() {
    for (let n = 0; n < 2; n++) for (const b of this.B) { const g = this.gap(b, this.x, this.z); if (g.d >= RAD) continue; let nu, nv; if (g.ox > 0 && g.oz > 0) { const l = Math.hypot(g.ox, g.oz); nu = Math.sign(g.u) * g.ox / l; nv = Math.sign(g.v) * g.oz / l; } else if (g.ox > g.oz) { nu = Math.sign(g.u) || 1; nv = 0; } else { nu = 0; nv = Math.sign(g.v) || 1; } const m = RAD - g.d; this.x += (nu * g.c + nv * g.s) * m; this.z += (-nu * g.s + nv * g.c) * m; }
    this.x = clamp(this.x, -HALL.x + RAD, HALL.x - RAD); this.z = clamp(this.z, HALL.z0 + RAD + 0.1, HALL.z1 - RAD);
  }
  // cel: najbliższe auto albo brama, na które patrzy gracz
  aim() {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); let best = null, bd = REACH; for (const b of this.B) { if (!b.car && !b.store) continue; if (b.store === 'rack') { const g = this.gap(b, this.x, this.z), hit = g.d < 1.7 && fx > 0.45 ? this.G.wrenchAt(this.x, EYE, this.z, fx * Math.cos(this.pitch), Math.sin(this.pitch), fz * Math.cos(this.pitch)) : 0; if (hit) return { wrench: hit }; continue; } const g = this.gap(b, this.x, this.z), l = Math.hypot(b.x - this.x, b.z - this.z) || 1, dot = ((b.x - this.x) * fx + (b.z - this.z) * fz) / l; if (g.d < bd && (dot > 0.35 || this.gap(b, this.x + fx * 1.1, this.z + fz * 1.1).d < 0.1)) { bd = g.d; best = b.store ? { store: true } : { car: b.car, lift: b.lift, front: b.lift && (b.rear ? g.v < -0.7 : g.v > 0.7), rear: b.rear, side: b.lift && g.ox > g.oz ? (g.u > 0 ? 1 : -1) : 0 }; } }
    if (!best && this.z < HALL.z0 + 1.9 && Math.abs(this.x) < 2.1 && fz < -0.4) best = { gate: true }; return best;
  }
  act(a) {
    const t = this.t; if (!t || this.next) return; if (a === 'hood' && t.lift) { this.G.hoodT = this.G.hoodT ? 0 : 1; this.label(); } if (a !== 'use') return;
    if (t.wrench) { this.grab(t.wrench); this.shown = ''; return this.label(); }
    if (t.gate) { this.tools.play('gate', 0.6); return this.go(() => this.drive()); } if (t.store) return this.tune('store'); if (t.lift) { const at = this.place(t); return this.tune(at ? 'bench' : undefined, at, t.side || 1); } const p = t.car; this.go(() => { this.parked = this.parked.map((id) => (id === p.id ? this.current().id : id)); this.choose(p.id); this.park(); this.x = 2.6; this.z = 3.2; this.yaw = -2.45; this.pitch = -0.1; this.tools.play('rubber', 0.6); this.tools.play('lock', 0.5, 1, 0.2); });
  }
  // stanowisko, przy którym stoi gracz
  place(t) { return t.front && this.G.hoodT ? 'bay' : t.side ? 'wheels' : t.front ? '' : 'under'; }
  go(f) { this.next = f; } // ściemnienie, zmiana, rozjaśnienie
  label() {
    const t = this.t, k = t ? (t.gate ? 'gate' : t.wrench ? 'w' + t.wrench + this.G.held : t.store ? 'store' : t.car.id + this.place(t) + !!this.G.hoodT) : ''; if (k === this.shown) return; this.shown = k; $('wuse').hidden = !t; $('whood').hidden = !t?.lift; $('wname').hidden = !t?.car; if (!t) return;
    const btn = (id, key, s) => { $(id).innerHTML = `<kbd>${key}</kbd>${s}`; }; btn('wuse', 'E', t.gate ? 'Wyjedź na miasto' : t.wrench ? (t.wrench === this.G.held ? `Klucz ${t.wrench} masz w ręce` : `Weź klucz ${t.wrench}`) : t.store ? 'Magazyn części' : t.lift ? ({ bay: t.rear ? 'Majsterkuj przy silniku' : 'Majsterkuj pod maską', wheels: 'Majsterkuj przy kołach', under: 'Zajrzyj pod podwozie' }[this.place(t)] || 'Części i tuning') : 'Wstaw na podnośnik'); if (t.lift) btn('whood', 'H', `${this.G.hoodT ? 'Zamknij' : 'Otwórz'} ${t.rear ? 'klapę silnika' : 'maskę'}`); if (t.car) { $('wname').textContent = t.car.name; const i = document.createElement('small'); i.textContent = this.about(t.car); $('wname').append(i); }
  }
  frame(dt, cam, snap) {
    this.B = this.boxes(); const u = this.G.e.post.mat.uniforms.uFade; if (this.next) { this.fade = Math.min(1, this.fade + dt * 5); if (this.fade >= 1) { const f = this.next; this.next = null; f(); if (!this.on) return; this.B = this.boxes(); } } else if (this.G.others.every((o) => o.car)) this.fade = Math.max(0, this.fade - dt * 3); // ciemno, dopóki auta z tyłu się malują
    u.value = this.fade;
    let [mx, mz, lx, ly] = this.inp.walk(); if (this.move) { mx = clamp((this.move.x - this.move.x0) / 55, -1, 1); mz = clamp((this.move.y0 - this.move.y) / 55, -1, 1); } if (lx || ly) this.turn(lx * dt * 900, ly * dt * 700, 0.003);
    const l = Math.max(1, Math.hypot(mx, mz)), v = (this.run ? 3.7 : 2.1) / l, s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = 1 - Math.exp(-dt * 11); this.vx += ((s * mz - c * mx) * v - this.vx) * k; this.vz += ((c * mz + s * mx) * v - this.vz) * k; // prawa strona to -x, gdy patrzymy w +z
    const x0 = this.x, z0 = this.z; for (let t = dt; t > 1e-6; t -= 0.03) { const h = Math.min(t, 0.03); this.x += this.vx * h; this.z += this.vz * h; this.collide(); } const w = Math.hypot(this.x - x0, this.z - z0); this.bob += w; const amp = clamp(Math.hypot(this.vx, this.vz) / 2.1, 0, 1.2);
    if (this.bob - this.step > 0.74) { this.step = this.bob; this.tools.play('step', 0.16 + 0.16 * amp ** 2); }
    this.t = this.aim(); this.label(); const y = EYE + Math.sin(this.bob * Math.PI / 0.37) * 0.013 * amp, cp = Math.cos(this.pitch); cam.position.set(this.x, y, this.z); cam.lookAt(this.x + s * cp, y + Math.sin(this.pitch), this.z + c * cp); cam.fov = lerp(cam.fov, 62 + clamp(1.25 - cam.aspect, 0, 0.8) * 18, snap ? 1 : 1);
  }
}
