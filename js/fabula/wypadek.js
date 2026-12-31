// Wypadek Niebieskiej: sztywna bryła toczy się po prawdziwym terenie i drzewach, blacha gnie się tam, gdzie uderza.
import * as THREE from '../../vendor/three.module.js';

const STEP = 1 / 240, G = 9.81, HALF = [0.93, 0.42, 2.05], COM = 0.44;
// punkty styku względem środka masy: x w bok, y w górę, z do przodu; ostatnie cztery to koła
const PTS = [[0.9, -0.26, 2], [-0.9, -0.26, 2], [0.93, -0.26, -1.9], [-0.93, -0.26, -1.9], [0.74, -0.1, 2.12], [-0.74, -0.1, 2.12], [0.93, 0.42, -2], [-0.93, 0.42, -2], [0.95, 0.3, 1.2], [-0.95, 0.3, 1.2], [0.93, 0.26, 0], [-0.93, 0.26, 0], [0.55, 0.62, 0.2], [-0.55, 0.62, 0.2], [0.52, 0.6, -0.5], [-0.52, 0.6, -0.5], [0.9, 0.62, -1.95], [-0.9, 0.62, -1.95],
  [0.84, -0.44, 1.34], [-0.84, -0.44, 1.34], [0.84, -0.44, -1.18], [-0.84, -0.44, -1.18]].map((a) => new THREE.Vector3(...a));
const INV = new THREE.Vector3(1 / 1.45, 1 / 1.6, 1 / 0.42);
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), n = V(), r = V(), j = V(), t = V(), l = V(), dq = new THREE.Quaternion(), qi = new THREE.Quaternion();

export class Body {
  // height(x, z) i trees [{x, z, r}]; hit(punkt, normalna, siła w m/s, drzewo?)
  constructor(height, trees, hit) { Object.assign(this, { height, trees, hit, p: V(), v: V(), w: V(), q: new THREE.Quaternion(), rest: 0, acc: 0 }); }
  inv(x, out) { return out.copy(x).applyQuaternion(qi).multiply(INV).applyQuaternion(this.q); }
  // zderzenie w punkcie r (od środka masy) z normalną n; zwraca zmianę prędkości
  bounce(r, n, mu, e) {
    a.crossVectors(this.w, r).add(this.v); const vn = a.dot(n); if (vn >= 0) return 0;
    const k = (d) => { this.inv(b.crossVectors(r, d), c); return 1 + c.cross(r).dot(d); }, jn = -(1 + (vn < -1.5 ? e : 0)) * vn / k(n);
    t.copy(a).addScaledVector(n, -vn); const s = t.length(); j.copy(n).multiplyScalar(jn); if (s > 1e-4) { t.divideScalar(s); j.addScaledVector(t, -Math.min(mu * jn, s / k(t))); }
    this.v.add(j); this.w.add(this.inv(b.crossVectors(r, j), c)); return jn;
  }
  step() {
    qi.copy(this.q).invert(); this.v.y -= G * STEP; this.v.multiplyScalar(1 - 0.02 * STEP); let deep = 0; n.set(0, 1, 0);
    for (const o of PTS) {
      r.copy(o).applyQuaternion(this.q); const x = this.p.x + r.x, z = this.p.z + r.z, g = this.height(x, z), pen = g - this.p.y - r.y; if (pen <= 0) continue;
      n.set((g - this.height(x + 0.3, z)) / 0.3, 1, (g - this.height(x, z + 0.3)) / 0.3).normalize(); const f = this.bounce(r, n, 0.55, 0.22); deep = Math.max(deep, pen); if (f > 0.9) this.hit(l.copy(r).add(this.p), n, f, false);
    }
    this.p.y += Math.min(deep, 0.2) * 0.25;
    for (const o of this.trees) for (const h of [0.35, 0.9, 1.5]) {
      l.set(o.x, this.height(o.x, o.z) + h, o.z).sub(this.p); if (l.lengthSq() > 9) continue; l.applyQuaternion(qi); if (Math.abs(l.x) > HALF[0] + o.r || Math.abs(l.y) > HALF[1] + 0.25 || Math.abs(l.z) > HALF[2] + o.r) continue;
      const px = HALF[0] + o.r - Math.abs(l.x), pz = HALF[2] + o.r - Math.abs(l.z); if (px < pz) n.set(-Math.sign(l.x), 0, 0); else n.set(0, 0, -Math.sign(l.z)); n.applyQuaternion(this.q).setY(0).normalize();
      r.set(o.x, this.p.y, o.z).sub(this.p).addScaledVector(n, o.r); r.y = l.y * 0.5; const f = this.bounce(r, n, 0.35, 0.12); this.p.addScaledVector(n, Math.min(px, pz) * 0.15); if (f > 0.9) this.hit(t.copy(r).add(this.p), n, f, true);
    }
    this.p.addScaledVector(this.v, STEP); const w = this.w.length(); if (w > 1e-5) this.q.premultiply(dq.setFromAxisAngle(a.copy(this.w).divideScalar(w), w * STEP)).normalize();
    // miękka ziemia i pogięta blacha pochłaniają resztkę ruchu
    if (deep && this.v.lengthSq() + this.w.lengthSq() < 6) { this.v.multiplyScalar(1 - 3.5 * STEP); this.w.multiplyScalar(1 - 3.5 * STEP); }
    this.rest = this.v.lengthSq() + this.w.lengthSq() < 0.12 ? this.rest + STEP : 0;
  }
  run(dt) { this.acc += dt; while (this.acc >= STEP) { this.acc -= STEP; if (this.rest < 0.6) this.step(); } }
}

// szum z położenia: wierzchołki leżące w jednym miejscu przesuwają się razem, więc blacha nie pęka na szwach
const noise = (x, y, z) => { const s = Math.sin(x * 41.3 + y * 73.7 + z * 57.1) * 43758.5; return s - Math.floor(s); };

export class Crash {
  // f to metry na wprost od wejścia w zakręt, d w bok (w lewo od kierunku jazdy)
  static S = 320;
  constructor(story) {
    const g = story.g, T = g.T, P = T.pointAt(Crash.S, 0, {}), h = T.h[Crash.S], fw = new THREE.Vector3(Math.sin(h), 0, Math.cos(h)), lt = new THREE.Vector3(fw.z, 0, -fw.x);
    Object.assign(this, { story, g, T, h, fw, lt, slow: 1, bits: [], t: 0, shake: 0, hits: [], phase: 'idle', trees: [] });
    this.at = (f, d, y = 0, out = new THREE.Vector3()) => { out.set(P.x, 0, P.z).addScaledVector(fw, f).addScaledVector(lt, d); out.y = T.heightAt(out.x, out.z) + y; return out; };
    const m = this.at(30, 0), seen = new Set(); for (let x = -36; x <= 36; x += 6) for (let z = -36; z <= 36; z += 6) g.world.near(m.x + x, m.z + z, (o) => { if (o.hard && !seen.has(o)) { seen.add(o); this.trees.push({ x: o.x, z: o.z, r: o.r }); } });
    this.body = new Body((x, z) => T.heightAt(x, z), this.trees, (p, n, f, tree) => this.hit(p, n, f, tree));
  }
  // rozpędzone auto traci drogę: przez `lead` sekund ślizga się coraz bardziej bokiem, a na poboczu łapie rów i leci
  start(lead, o = {}) { this.o = { f: 15, d: -2.2, v: 25, yaw: 1.25, side: -1.2, up: 4.4, roll: 6.4, pitch: 0.5, spin: 0.7, ...o }; this.lead = lead; this.t = -lead; this.phase = 'slide'; this.place(0); }
  slide() {
    const o = this.o, B = this.body, k = Math.max(0, 1 + this.t / 1.1), y = o.yaw * k * k * (3 - 2 * k), f = o.f + o.v * this.t * (1 - 0.06 * this.t), d = o.d * (k * k);
    const p = this.at(f, d), up = new THREE.Vector3((this.T.heightAt(p.x - 0.6, p.z) - this.T.heightAt(p.x + 0.6, p.z)) / 1.2, 1, (this.T.heightAt(p.x, p.z - 0.6) - this.T.heightAt(p.x, p.z + 0.6)) / 1.2).normalize();
    B.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.h + y)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.09 * k * Math.sin(this.t * 23) * (this.t > -0.5 ? 1 : 0.3)));
    B.p.copy(p).addScaledVector(up, COM);
  }
  launch() {
    const o = this.o, B = this.body, ax = new THREE.Vector3(0, 0, 1).applyQuaternion(B.q); this.phase = 'roll';
    B.v.copy(this.fw).multiplyScalar(o.v).addScaledVector(this.lt, o.side); B.v.y = o.up; const dir = Math.sign(ax.dot(this.lt)) || 1; B.w.copy(ax).multiplyScalar(-o.roll * dir); B.w.y += o.spin; B.w.addScaledVector(this.lt, o.pitch); this.onLaunch?.();
  }
  place(dt) {
    if (this.phase === 'slide') { this.t += dt; if (this.t >= 0) { this.t = 0; this.slide(); this.launch(); } else this.slide(); } else if (this.phase === 'roll') { this.t += dt; this.body.run(dt); }
    const B = this.body, C = this.g.car, s = this.story, o = new THREE.Vector3(0, s.ground + COM, -0.08).applyQuaternion(B.q);
    C.p[0] = B.p.x - o.x; C.p[1] = B.p.y - o.y; C.p[2] = B.p.z - o.z; C.q[0] = B.q.x; C.q[1] = B.q.y; C.q[2] = B.q.z; C.q[3] = B.q.w; for (const w of C.wheels) w.on = false; for (let i = 0; i < 3; i++) C.v[i] = 0; this.g.save(); this.g.acc = 0;
  }
  frame(real) {
    const dt = real * this.slow, g = this.g, D = g.dust; if (this.phase === 'idle') return; this.place(dt); this.shake *= Math.exp(-real * 5);
    const B = this.body;
    if (this.phase === 'slide') { this.puff = (this.puff || 0) + dt * 90; while (this.puff > 1) { this.puff--; const q = Math.random; a.set((q() - 0.5) * 1.7, -0.4, q() < 0.5 ? 1.3 : -1.2).applyQuaternion(B.q).add(B.p); const k = Math.max(0.15, 1 + this.t); D.add(a.x, a.y, a.z, this.fw.x * 8 * k + q() * 2 - 1, 0.8 + q() * 1.6, this.fw.z * 8 * k + q() * 2 - 1, 0.35, 2.6, 1.3 + q(), 0.35 * k + 0.12, g.dcol.dust); if (q() < k * 0.5) D.add(a.x, a.y, a.z, this.fw.x * 10 + q() * 6 - 3, 2 + q() * 4, this.fw.z * 10 + q() * 6 - 3, 0.03 + q() * 0.05, 0, 0.9, 1, g.dcol.clod, 1, 9.8); } }
    for (const o of this.bits) {
      if (o.still) continue; o.v.y -= G * dt; o.m.position.addScaledVector(o.v, dt); const w = o.w.length(); if (w > 0.01) o.m.quaternion.premultiply(dq.setFromAxisAngle(a.copy(o.w).divideScalar(w), w * dt));
      const y = this.T.heightAt(o.m.position.x, o.m.position.z) + o.r; if (o.m.position.y < y) { o.m.position.y = y; if (o.v.y < -1) { if (o.big && o.v.y < -2) this.story.voice.play('wheel-' + (1 + (Math.random() * 3 | 0)), { gain: 0.7 }); o.v.y *= -0.38; } else o.v.y = 0; const k = Math.exp(-dt * (o.big ? 0.55 : 3)); o.v.x *= k; o.v.z *= k; o.w.multiplyScalar(o.big ? k : Math.exp(-dt * 4)); if (o.v.lengthSq() < 0.05) o.still = true; }
    }
    if (this.steam) { this.st = (this.st || 0) + real * 16; while (this.st > 1) { this.st--; a.set(Math.random() - 0.5, 0.1, 1.7).applyQuaternion(B.q).add(B.p); D.add(a.x, a.y, a.z, Math.random() * 0.5 - 0.1, 0.9 + Math.random() * 0.6, Math.random() * 0.4 - 0.2, 0.18, 0.9, 2.6, 0.2, g.dcol.smoke); } }
  }
  bit(mesh, v, w, radius, big) { this.g.scene.add(mesh); this.bits.push({ m: mesh, v, w, r: radius, big }); return mesh; }
  // część odrywa się od auta i leci własnym torem
  tear(o, k = 1, radius = 0.3, big = false) {
    if (!o || o.torn) return; o.torn = true; o.updateWorldMatrix(true, false); const B = this.body, p = o.getWorldPosition(new THREE.Vector3()), v = p.clone().sub(B.p); this.g.scene.attach(o);
    const rel = v.clone().normalize(), vel = V().crossVectors(B.w, v).add(B.v).multiplyScalar(0.8).addScaledVector(rel, 2.5 * k); vel.y += 2.2 * k; this.bit(o, vel, B.w.clone().multiplyScalar(1.3), radius, big);
  }
  hit(p, nrm, f, tree) {
    const last = this.hits.at(-1), T = this.t; if (last && T - last.t < 0.07 && f < last.f * 1.4) return; const k = Math.min(1, f / 9); this.hits.push({ t: T, f, tree, p: p.clone() }); if (this.dry) return;
    const g = this.g, D = g.dust, q = Math.random, N = Math.round(6 + 26 * k), S = this.story; this.shake = Math.max(this.shake, 0.25 + k);
    if (k > 0.16) S.voice.crash(tree ? 'tree' : this.hits.length % 2 ? 'metal' : 'land', Math.min(1, 0.35 + k));
    for (let i = 0; i < N; i++) { D.add(p.x + q() - 0.5, p.y + 0.1, p.z + q() - 0.5, q() * 5 - 2.5 + this.body.v.x * 0.25, 0.8 + q() * 2.6, q() * 5 - 2.5 + this.body.v.z * 0.25, 0.4, 2.8, 1.2 + q() * 1.4, 0.3 + 0.3 * k, g.dcol.dust); D.add(p.x, p.y + 0.1, p.z, q() * 9 - 4.5 + this.body.v.x * 0.4, 2 + q() * 6 * (0.5 + k), q() * 9 - 4.5 + this.body.v.z * 0.4, 0.03 + q() * 0.08, 0, 1.1, 1, g.dcol.clod, 1, 9.8); }
    if (k > 0.2) for (let i = 0; i < 40 * k; i++) D.add(p.x, p.y + 0.1, p.z, q() * 10 - 5 + this.body.v.x * 0.5, 1 + q() * 5, q() * 10 - 5 + this.body.v.z * 0.5, 0.012 + q() * 0.014, 0, 0.5 + q() * 0.5, 1, (this.spark ||= g.lin('#ffb45a')), 2, 9.8);
    if (k > 0.22) { this.shards(p, Math.round(4 + 8 * k)); this.dent(p, nrm, k); }
    this.onHit?.(k, tree, this.hits.length);
  }
  shards(p, count) {
    const M = this.story.car.M, q = Math.random; for (let i = 0; i < count && this.bits.length < 70; i++) { const s = 0.05 + q() * 0.16, m = new THREE.Mesh(this.chip ||= new THREE.BoxGeometry(1, 0.12, 0.7), [M.blue, M.black, M.blue, M.cream][i % 4]); m.scale.setScalar(s); m.position.copy(p).add(a.set(q() - 0.5, 0.2, q() - 0.5)); this.bit(m, new THREE.Vector3(q() * 8 - 4, 2 + q() * 5, q() * 8 - 4).addScaledVector(this.body.v, 0.55), new THREE.Vector3(q() * 30 - 15, q() * 30 - 15, q() * 30 - 15), s * 0.3); }
  }
  // wgniecenie w układzie auta: im bliżej uderzenia, tym głębiej, z załamaniami blachy
  dent(p, nrm, k) {
    const car = this.story.car.car; car.updateMatrixWorld(true); const inv = car.matrixWorld.clone().invert(), at = p.clone().applyMatrix4(inv), dir = nrm.clone().transformDirection(inv), R = 0.75 + 0.55 * k, H = 0.1 + 0.3 * k, m = new THREE.Matrix4(), x = V(), skip = new Set(this.story.car.wheels.map((w) => w.g));
    const walk = (o) => {
      if (skip.has(o) || !o.visible) return; for (const ch of o.children) walk(ch); if (!o.isMesh || !o.geometry.attributes.position) return;
      m.multiplyMatrices(inv, o.matrixWorld); const pos = o.geometry.attributes.position, back = m.clone().invert(); if (!pos.old) pos.old = pos.array.slice(); let hit = false;
      for (let i = 0; i < pos.count; i++) { x.fromBufferAttribute(pos, i).applyMatrix4(m); const d = x.distanceTo(at); if (d > R) continue; const e = 1 - (d / R) ** 2, u = H * e * e * (0.55 + 0.9 * noise(Math.round(x.x * 14), Math.round(x.y * 14), Math.round(x.z * 9))); x.addScaledVector(dir, u); x.y -= u * 0.12; x.applyMatrix4(back); if (Math.hypot(x.x - pos.old[i * 3], x.y - pos.old[i * 3 + 1], x.z - pos.old[i * 3 + 2]) > 0.5) continue; pos.setXYZ(i, x.x, x.y, x.z); hit = true; }
      if (hit) { pos.needsUpdate = true; o.geometry.computeVertexNormals(); o.geometry.boundingSphere = null; }
    };
    walk(car);
  }
  dispose() { for (const o of this.bits) { o.m.removeFromParent(); o.m.traverse((x) => x.geometry?.dispose()); } this.bits = []; this.chip?.dispose(); }
}
