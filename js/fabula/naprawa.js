// Naprawa oczami Marka: gracz trzyma klucz na śrubie i puszcza w zielonym polu. Sceny: koło, kolumna zawieszenia, skrzynia.
import * as THREE from '../../vendor/three.module.js';

const FILL = 0.95, LO = 0.68, HI = 0.94, C2 = 2 * Math.PI * 25;
const NS = 'http://www.w3.org/2000/svg', svg = (tag, o) => { const e = document.createElementNS(NS, tag); for (const k in o) e.setAttribute(k, o[k]); return e; };

function build(job, F, W) {
  const group = new THREE.Group(), std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.42, metalness: 0.75, ...o }), steel = std('#8d9299'), dark = std('#23252a', { roughness: 0.6 }), yellow = std('#d9a21a', { metalness: 0.3 }), alu = std('#a5a29a', { roughness: 0.55, metalness: 0.5 }), bolts = [];
  // układ grupy: x w prawo auta, y nad ziemią, z do przodu
  F.at(0, 0, 0, group.position); group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(F.rt.clone().negate(), new THREE.Vector3(0, 1, 0), F.fw));
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(-x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; group.add(o); return o; };
  // śruba: łeb sześciokątny, który wkręca się wzdłuż osi `n`
  const bolt = (x, y, z, n, r = 0.014) => { const g = new THREE.Group(), dir = new THREE.Vector3(-n[0], n[1], n[2]).normalize(); g.position.set(-x, y, z); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); const head = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 1.1, 6), steel), rod = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.05, 10), steel); rod.position.y = -0.025; head.castShadow = true; g.add(head, rod); group.add(g); bolts.push({ g, home: g.position.clone(), dir }); };
  let shot;
  if (job === 'kolo') {
    const p = W.g.getWorldPosition(new THREE.Vector3()).sub(F.A), x = p.dot(F.rt), z = p.dot(F.fw), y = p.y + F.A.y - F.at(x, 0, z).y;
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; bolt(x + 0.135, y + Math.cos(a) * 0.062, z + Math.sin(a) * 0.062, [1, 0, 0], 0.0135); }
    shot = { from: [x + 1.35, y + 0.5, z + 0.5], to: [x + 0.86, y + 0.2, z + 0.24], look: [x, y, z], fov: 36, dur: 1.6 };
  } else if (job === 'zawieszenie') {
    const x = 0.72, z = 1.34;   // odkręcone koło odsłania kolumnę
    add(new THREE.CylinderGeometry(0.115, 0.115, 0.022, 40), steel, x + 0.06, 0.34, z, 0, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.055, 0.06, 0.09, 20), dark, x + 0.08, 0.34, z, 0, 0, Math.PI / 2);
    add(new THREE.BoxGeometry(0.09, 0.075, 0.05), std('#8e1f16', { metalness: 0.3 }), x + 0.06, 0.40, z - 0.085); add(new THREE.CylinderGeometry(0.024, 0.024, 0.34, 16), steel, x - 0.03, 0.52, z); add(new THREE.CylinderGeometry(0.036, 0.036, 0.17, 18), dark, x - 0.03, 0.42, z);
    const pts = []; for (let i = 0; i <= 150; i++) { const a = i / 150 * Math.PI * 2 * 5.5; pts.push(new THREE.Vector3(Math.cos(a) * 0.062, i / 150 * 0.2, Math.sin(a) * 0.062)); } add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 260, 0.0085, 8), yellow, x - 0.03, 0.44, z); add(new THREE.CylinderGeometry(0.075, 0.075, 0.014, 24), dark, x - 0.03, 0.435, z); add(new THREE.CylinderGeometry(0.075, 0.075, 0.014, 24), dark, x - 0.03, 0.648, z);
    add(new THREE.BoxGeometry(0.4, 0.03, 0.05), dark, x - 0.12, 0.25, z + 0.1, 0, 0.35); add(new THREE.BoxGeometry(0.4, 0.03, 0.05), dark, x - 0.12, 0.25, z - 0.1, 0, -0.35); add(new THREE.BoxGeometry(0.05, 0.12, 0.1), dark, x + 0.015, 0.31, z);
    bolt(x + 0.045, 0.355, z + 0.042, [1, 0, 0]); bolt(x + 0.045, 0.268, z - 0.03, [1, 0, 0]); bolt(x + 0.11, 0.425, z - 0.105, [1, 0, 0]); bolt(x + 0.012, 0.62, z + 0.045, [1, 0, 0.4]);
    shot = { from: [x + 1.35, 0.95, z + 0.55], to: [x + 0.92, 0.62, z + 0.3], look: [x, 0.43, z], fov: 38, dur: 1.6 };
  } else {
    const x = 2.0, z = 0.85, y = 0.44;   // skrzynia leży na stole z kobyłek obok auta
    add(new THREE.BoxGeometry(0.5, 0.04, 0.95), std('#6a4a2c', { metalness: 0, roughness: 0.9 }), x, 0.27, z); for (const dz of [-0.36, 0.36]) add(new THREE.BoxGeometry(0.42, 0.25, 0.05), std('#4c3520', { metalness: 0, roughness: 0.9 }), x, 0.125, z + dz);
    const H = add(new THREE.CylinderGeometry(0.17, 0.115, 0.5, 28), alu, x, y, z, Math.PI / 2); H.scale.set(1, 1, 0.86); add(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 32), alu, x, y, z + 0.26, Math.PI / 2); add(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 16), steel, x, y, z + 0.33, Math.PI / 2); add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 20), steel, x, y, z - 0.3, Math.PI / 2);
    for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.3 - i * 0.017, 0.012, 0.014), alu, x, y + 0.115 - i * 0.004, z + 0.19 - i * 0.075); add(new THREE.BoxGeometry(0.17, 0.05, 0.24), alu, x, y + 0.14, z - 0.02); add(new THREE.BoxGeometry(0.155, 0.012, 0.225), dark, x, y + 0.171, z - 0.02); add(new THREE.CylinderGeometry(0.012, 0.014, 0.16, 12), steel, x, y + 0.24, z - 0.02, 0.25); add(new THREE.SphereGeometry(0.024, 16, 12), dark, x, y + 0.325, z + 0.002);
    for (const dx of [-0.062, 0.062]) for (const dz of [-0.115, 0.075]) bolt(x + dx, y + 0.187, z + dz, [0, 1, 0], 0.0125);
    shot = { from: [x + 0.95, 1.35, z - 0.75], to: [x + 0.5, 1.02, z - 0.42], look: [x, y + 0.12, z], fov: 38, dur: 1.6 };
  }
  return { group, bolts, shot };
}

export class Repair {
  constructor(story, job) {
    const s = story, W = s.off; Object.assign(this, { story, job, cur: null, now: 0, held: false }); this.seen = job === 'kolo' || W.g.visible; W.g.visible = job !== 'zawieszenie' && this.seen; if (job === 'kolo') { W.g.rotation.set(0, 0, 0); s.g.mesh.root.updateMatrixWorld(true); }
    const b = typeof job === 'object' ? job : build(job, s.F, W); this.group = b.group; this.shot = b.shot; s.group.add(b.group); b.group.updateMatrixWorld(true); this.wheel = job === 'kolo' ? { g: W.g, x: W.g.position.x, s: W.s } : null;
    this.root = document.createElement('div'); this.root.className = 'bolts'; s.root.insertBefore(this.root, s.root.firstChild.nextSibling);
    this.bolts = b.bolts.map((o, i) => {
      const e = document.createElement('button'), v = svg('svg', { viewBox: '0 0 64 64' }), ring = (cls, from, len) => svg('circle', { cx: 32, cy: 32, r: 25, class: cls, 'stroke-dasharray': `${len * C2} ${C2}`, transform: `rotate(${from * 360 - 90} 32 32)` }), run = ring('run', 0, 0); v.append(ring('bg', 0, 1), ring('ok', LO, HI - LO), run); e.append(v); e.setAttribute('aria-label', 'Śruba ' + (i + 1)); this.root.append(e);
      const B = { ...o, e, run, k: 0, done: false, turn: 0 }; e.onpointerdown = (ev) => { ev.preventDefault(); this.press(B); }; return B;
    });
    this.up = () => this.release(); addEventListener('pointerup', this.up); addEventListener('blur', this.up); this.slide = 0;
  }
  get left() { return this.bolts.filter((b) => !b.done).length; }
  get part() { return this.bolts.reduce((a, b) => a + (b.done ? 1 : b.k * 0.8), 0) / this.bolts.length; }
  press(b = this.bolts.find((x) => !x.done)) { if (!b || b.done || this.cur) return; if (this.slide < 1) { this.want = b; return; } this.cur = b; b.k = 0; b.e.classList.remove('bad'); }
  release() { this.want = null; const b = this.cur; if (!b) return; this.cur = null; if (b.k >= LO && b.k <= HI) this.tight(b); else if (b.k > 0) { b.k = 0; b.e.classList.add('bad'); } }
  tight(b) { const v = this.story.voice; b.done = true; b.k = 1; b.e.classList.add('done'); v.noise(0.06, { lo: 900, hi: 6500, gain: 0.35, decay: 0.012 }); v.tone(420, 260, 0.12, 0.12); v.play(['gun-1', 'tick-1', 'gun-2', 'tick-3'][this.bolts.indexOf(b)] || 'tick-1', { gain: 0.35 }); if (!this.left) this.ok?.(); }
  all() { this.cur = this.want = null; for (const b of this.bolts) if (!b.done) { b.done = true; b.k = 1; b.e.classList.add('done'); } this.ok?.(); }
  frame(dt) {
    this.slide = Math.min(1, this.slide + dt / 1.1); const e = 1 - (1 - this.slide) ** 3; if (this.wheel) this.wheel.g.position.x = this.wheel.x + this.wheel.s * 0.3 * (1 - e);
    if (this.want && this.slide >= 1) { const w = this.want; this.want = null; this.press(w); } const b = this.cur, v = this.story.voice; if (b) { b.k += dt / FILL; this.now += dt; if (this.now > 0.075) { this.now = 0; v.noise(0.03, { lo: 1500, hi: 7500, gain: 0.1 + 0.16 * b.k, decay: 0.006 }); } if (b.k > 1) { this.cur = null; b.k = 0; b.e.classList.add('bad'); v.noise(0.2, { lo: 400, hi: 3500, gain: 0.3, decay: 0.04 }); this.story.caption('Przekręcona. Puść wcześniej, w zielonym polu.'); } }
    for (const o of this.bolts) { const out = (1 - (o.done ? 1 : o.k * 0.85)) * 0.022 + (this.wheel ? 0.09 * (1 - e) : 0); o.g.position.copy(o.home).addScaledVector(o.dir, out); if (o === b) o.g.rotateY(-dt * 9); }
  }
  // pierścienie idą za śrubami na ekranie
  draw(cam) {
    const w = innerWidth, h = innerHeight, p = (this._p ||= new THREE.Vector3()), on = this.slide >= 1; this.root.classList.toggle('on', on);
    for (const b of this.bolts) { b.g.getWorldPosition(p).project(cam); b.e.style.transform = `translate(${(p.x + 1) / 2 * w}px,${(1 - p.y) / 2 * h}px) translate(-50%,-50%)`; b.run.setAttribute('stroke-dasharray', `${b.k * C2} ${C2}`); }
  }
  close() { removeEventListener('pointerup', this.up); removeEventListener('blur', this.up); this.root.remove(); this.story.off.g.visible = this.seen; if (this.wheel) this.wheel.g.position.x = this.wheel.x; this.group.removeFromParent(); this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
