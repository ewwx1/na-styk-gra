// Garaż: hala, podnośnik, kamera i roboty mechanika. Każda robota to kroki, a każdy krok to śruby i czynności do wykonania ręką.
import * as THREE from '../../vendor/three.module.js';
import { clamp, lerp, rng } from '../noise.js';
import { rbox, M4, buildCar } from '../auto/carmesh.js';
import { partMats, exhaustMesh, engineMesh, gearboxMesh, driveMesh, suspMesh, ecuMesh, shelfMesh, wrenchMesh, dispose } from '../auto/partmesh.js';
import { buildCockpit, EYE } from '../auto/cockpit.js';
import { boltTurn } from '../dzwiek/tools.js';
import { scars } from '../wyscig/rivals.js';
import { normalize, buildSpec, livery, TURBOS, GEARBOXES, SUSPS, ENGINES, STAGES, KINDS, SCS, KITS, has, blocked, looks } from '../auto/parts.js';
// W garażu nadwozie stoi zawsze w tym samym miejscu podnośnika, bez względu na wyważenie
const standing = (p) => { const s = buildSpec(p); return { ...s, cg: s.cg0, cgx: 0 }; };

export const WRENCHES = [8, 10, 13, 17, 19, 22];
// tablica z kluczami na ścianie nad stołem: środek, odstęp i wysokość rzędu
export const RACK = { x: 5.43, y: 1.72, z: -2.4, at: (i) => [-1.05 + i * 0.42, 0] };
const LOOKG = { sun: [0, -1, 0], sunRGB: [0, 0, 0], exposure: 0.46, sat: 1.02, tint: [1.0, 1.0, 1.0] };
const ease = (t) => t * t * (3 - 2 * t);
const VIEWS = { // cel i położenie kamery względem auta stojącego na ziemi; y celu podąża za podnośnikiem
  all: { t: [0, 0.62, 0], orbit: 5.6, y: 1.75, fov: 42 },
  bay: { t: [0, 0.70, 1.28], c: [0.95, 2.05, 3.05], fov: 40 },
  under: { t: [0, 0.38, -0.10], c: [1.10, -0.85, 1.05], fov: 62 },
  front: { t: [0, 0.45, 1.5], c: [1.7, 1.15, 4.5], fov: 44 },
  rear: { t: [0, 0.5, -1.5], c: [1.8, 1.25, -4.7], fov: 44 },
  left: { t: [0.55, 0.48, 0.05], c: [3.5, 0.55, 0.9], fov: 50 },
  right: { t: [-0.55, 0.48, 0.05], c: [-3.5, 0.55, 0.9], fov: 50 },
};

// auto z silnikiem z tyłu: te same ujęcia, tylko od ogona
const REARV = { bay: { t: [0, 0.70, -1.62], c: [-0.95, 2.05, -3.45], fov: 40 }, under: { t: [0, 0.38, -0.95], c: [1.10, -0.85, 0.20], fov: 62 } };
const UP = new THREE.Vector3(0, 1, 0), STILL = { steer: 0, rpm: 0, speed: 0, fwd: 0, gear: 1 };
export class Garage {
  constructor(engine) { this.e = engine; this.cam = new THREE.PerspectiveCamera(42, 1, 0.08, 60); this.pos = new THREE.Vector3(4, 2, 4); this.tgt = new THREE.Vector3(); this.orbit = 0.75; this.view = 'all'; this.lift = this.liftT = 0; this.hoodA = this.hoodT = 0; this.on = () => {}; this.job = null; this.rev = 0; this.walk = null; this.bench = false; this.zone = 'bay'; this.side = 1; this.q1 = new THREE.Quaternion(); this.others = []; this.v = new THREE.Vector3(); }
  build() {
    if (this.scene) return; const S = this.scene = new THREE.Scene(), R = rng(5); S.background = new THREE.Color(0x05060a);
    const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
    const floor = cv(1024, 1024, (x) => { x.fillStyle = '#5d5f63'; x.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 5200; i++) { const a = R() * 0.09; x.fillStyle = R() < 0.5 ? `rgba(30,30,34,${a})` : `rgba(225,225,220,${a})`; const r = 1 + R() * 14; x.beginPath(); x.arc(R() * 1024, R() * 1024, r, 0, 7); x.fill(); } x.strokeStyle = 'rgba(25,26,30,.55)'; x.lineWidth = 3; for (const k of [0, 512]) { x.strokeRect(k, -5, 512, 1034); x.strokeRect(-5, k, 1034, 512); } for (let i = 0; i < 9; i++) { const X = R() * 1024, Y = R() * 1024, r = 18 + R() * 50, g = x.createRadialGradient(X, Y, 2, X, Y, r); g.addColorStop(0, 'rgba(16,15,14,.42)'); g.addColorStop(1, 'rgba(16,15,14,0)'); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); } });
    floor.repeat.set(3, 4.38); const wall = cv(256, 512, (x) => { x.fillStyle = '#cfcabb'; x.fillRect(0, 0, 256, 512); for (let i = 0; i < 16; i++) { const g = x.createLinearGradient(i * 16, 0, i * 16 + 16, 0); g.addColorStop(0, 'rgba(0,0,0,.16)'); g.addColorStop(0.35, 'rgba(255,255,255,.18)'); g.addColorStop(0.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.2)'); x.fillStyle = g; x.fillRect(i * 16, 0, 16, 512); } x.fillStyle = '#1d4a3c'; x.fillRect(0, 348, 256, 164); x.fillStyle = '#e0ae1c'; x.fillRect(0, 340, 256, 8); }); wall.repeat.set(5, 1);
    const std = (o) => new THREE.MeshStandardMaterial(o), add = (g, m, mt, sh = true) => { const o = new THREE.Mesh(g, m); if (mt) o.applyMatrix4(mt); o.receiveShadow = true; o.castShadow = sh; S.add(o); return o; };
    const mF = std({ map: floor, roughness: 0.42, metalness: 0 }), mW = std({ map: wall, roughness: 0.75 }), mD = std({ color: '#1c1e22', roughness: 0.6 }), mR = std({ color: '#2c6a56', roughness: 0.4 }), mS = std({ color: '#8b8f94', roughness: 0.4, metalness: 0.8 }), mY = std({ color: '#d6a11f', roughness: 0.45 }), mT = std({ color: '#121316', roughness: 0.9 }), mWood = std({ color: '#8a6a44', roughness: 0.7 }), mL = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 9.4, 10) }), mC = std({ color: '#a4a7ab', roughness: 0.85 });
    const A = 11, B = 19, H = 4.4, Z = -3, F = Z - B / 2; // hala ciągnie się do tyłu, gdzie stoją pozostałe auta
    add(new THREE.PlaneGeometry(A, B), mF, M4(0, 0, Z, -Math.PI / 2), false); add(new THREE.PlaneGeometry(A, B), mC, M4(0, H, Z, Math.PI / 2), false); for (const [w, x, z, r] of [[A, 0, F, 0], [A, 0, Z + B / 2, Math.PI], [B, -A / 2, Z, Math.PI / 2], [B, A / 2, Z, -Math.PI / 2]]) add(new THREE.PlaneGeometry(w, H), mW, M4(x, H / 2, z, 0, r), false);
    // brama, regały z oponami, stół, szafka, świetlówki
    for (let i = 0; i < 9; i++) add(rbox(3.6, 0.34, 0.06, 0.015), mS, M4(0, 0.18 + i * 0.35, F + 0.05)); for (const s of [1, -1]) add(rbox(0.14, 3.3, 0.12, 0.02), mD, M4(s * 1.9, 1.65, F + 0.06)); this.bays(mY, mS, mD, add);
    const mE = std({ color: '#1c3a30', roughness: 0.55 }); add(new THREE.PlaneGeometry(4.3, 5.9), mY, M4(0, 0.003, 0, -Math.PI / 2), false); add(new THREE.PlaneGeometry(4.14, 5.74), mE, M4(0, 0.005, 0, -Math.PI / 2), false);
    for (const z of [-3.4, -1.0]) { for (const y of [0.45, 1.25, 2.05]) { add(rbox(0.7, 0.04, 2.0, 0.01), mS, M4(-A / 2 + 0.42, y, z)); for (let i = 0; i < 6; i++) add(new THREE.TorusGeometry(0.225, 0.092, 12, 28), mT, M4(-A / 2 + 0.42, y + 0.34, z - 0.80 + i * 0.32 * 1.0, 0, 0, 0, [1, 1, 1.05])); } for (const s of [1, -1]) for (const q of [0.1, 0.74]) add(rbox(0.05, 2.5, 0.05, 0.01), mR, M4(-A / 2 + q, 1.25, z + s * 1.0)); }
    add(rbox(0.8, 0.07, 3.2, 0.015), mWood, M4(A / 2 - 0.5, 0.95, -2.4)); for (const z of [-3.8, -1.0]) add(rbox(0.7, 0.92, 0.1, 0.01), mD, M4(A / 2 - 0.5, 0.46, z)); add(rbox(0.05, 1.1, 3.0, 0.01), mD, M4(A / 2 - 0.05, 1.75, -2.4)); this.rack(add, cv, mS); add(rbox(0.22, 0.22, 0.34, 0.03), mR, M4(A / 2 - 0.45, 1.1, -1.5)); 
    for (let i = 0; i < 2; i++) { const z = 0.6 + i * 1.0; add(rbox(0.62, 1.05, 0.85, 0.03), mR, M4(A / 2 - 0.45, 0.58, z)); for (let j = 0; j < 5; j++) add(rbox(0.02, 0.022, 0.6, 0.006), mS, M4(A / 2 - 0.78, 0.24 + j * 0.19, z)); } for (const [x, z] of [[-4.6, 2.2], [-4.3, 2.9]]) { add(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 28), x < -4.5 ? mY : mR, M4(x, 0.44, z)); }
    this.tubes = []; for (const x of [-2.4, 2.4]) for (const z of [-10.8, -7.2, -3.6, 0, 3.6]) { add(rbox(0.22, 0.06, 2.3, 0.02), mD, M4(x, 3.62, z), false); add(new THREE.BoxGeometry(0.12, 0.03, 2.2), mL, M4(x, 3.585, z), false); }
    // podnośnik dwukolumnowy: ramiona jadą z autem
    this.posts = [1, -1].map((s) => { add(rbox(0.5, 0.04, 0.6, 0.01), mY, M4(s * 1.62, 0.02, -0.1)); return add(rbox(0.26, 3.3, 0.22, 0.02), mY, M4(s * 1.62, 1.65, -0.1)); }); this.arms = new THREE.Group(); S.add(this.arms); for (const s of [1, -1]) for (const q of [1, -1]) { const o = new THREE.Mesh(rbox(0.09, 0.07, 1.0, 0.015), mD); o.position.set(s * 1.10, 0.08, -0.1 + q * 0.38); o.rotation.y = s * q * -0.95; o.castShadow = true; this.arms.add(o); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.07, 18), mT); p.position.set(s * 0.68, 0.13, -0.1 + q * 0.66); this.arms.add(p); }
    this.chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 8), mS); this.chain.visible = false; S.add(this.chain); this.hook = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 8, 20, 4.6), mY); this.hook.visible = false; S.add(this.hook);
    // światło: jedna lampa z cieniem, wypełnienie i odbicia z panelu świetlówek
    const key = new THREE.DirectionalLight(0xfff4e2, 7.5); key.position.set(2.4, 6, 3.2); key.castShadow = true; this.key = key; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 14 }); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02; key.shadow.radius = 3; S.add(key, key.target); S.add(new THREE.HemisphereLight(0xdfe8f2, 0x4a4844, 0.45)); this.bay = new THREE.PointLight(0xffffff, 0, 4, 1.6); S.add(this.bay);
    const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.BoxGeometry(11, 4.4, 13), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.24, 0.25, 0.27), side: THREE.BackSide }))); for (const x of [-2.4, 0, 2.4]) for (const z of [-3.6, 0, 3.6]) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 2.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(11, 11, 11) })); o.position.set(x, 1.9, z); es.add(o); } const fl = new THREE.Mesh(new THREE.PlaneGeometry(11, 13), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 0.16, 0.17) })); fl.rotation.x = -Math.PI / 2; fl.position.y = -1.2; es.add(fl);
    const pm = new THREE.PMREMGenerator(this.e.r); this.env = pm.fromScene(es, 0.02); S.environment = this.env.texture; S.environmentIntensity = 0.72; pm.dispose(); es.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  // pas postojowy z tyłu hali: linie na posadzce, odboje, tablica z narzędziami
  bays(mY, mS, mD, add) {
    for (const s of [1, -1]) for (const o of [-1.25, 1.25]) { const a = s * 0.42, x = s * 2.55, z = -8.7, c = Math.cos(a), n = Math.sin(a); add(new THREE.PlaneGeometry(0.09, 4.8), mY, M4(x + o * c, 0.006, z - o * n, 0, a, 0).multiply(M4(0, 0, 0, -Math.PI / 2)), false); }
    for (const s of [1, -1]) { add(rbox(0.16, 0.9, 0.16, 0.02), mY, M4(s * 2.2, 0.45, -12.2)); add(rbox(0.5, 2.0, 1.1, 0.02), mD, M4(s * 5.2, 1.0, -5.4)); for (let i = 0; i < 4; i++) add(rbox(0.02, 0.02, 0.9, 0.006), mS, M4(s * 4.94, 0.4 + i * 0.45, -5.4)); }
  }
  // pozostałe auta: jedno na klatkę, bo malowanie nadwozia trwa; niezmienione zostają w pamięci
  park(list) { const old = this.others; this.others = list.map((q) => { const k = JSON.stringify(q.p), i = old.findIndex((o) => o.k === k && o.car); return i >= 0 ? { ...q, k, car: old.splice(i, 1)[0].car } : { ...q, k, car: null }; }); for (const o of old) this.unpark(o); for (const o of this.others) if (o.car) this.stand(o); }
  // regał z magazynem przy wejściu: stoi na nim to, co naprawdę leży na półce
  shelf(inv) {
    const key = JSON.stringify(inv); if (this.shK === key) return; this.shK = key; dispose(this.sh); const M = this.shM ||= partMats('#ff5a1f'), g = this.sh = new THREE.Group(), row = { engine: 0, gearbox: 1, sc: 1, turbo: 2, intake: 2, ecu: 2 }, at = [-1.2, -1.2, -1.2]; g.position.set(5.1, 0, 4.2); this.scene.add(g);
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, M[m]); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); }; for (const y of [0.22, 1.0, 1.62]) add(rbox(0.66, 0.04, 2.6, 0.01), 'steel', 0, y, 0); for (const s of [1, -1]) for (const x of [0.31, -0.31]) add(rbox(0.05, 2.2, 0.05, 0.01), 'acc', x, 1.1, s * 1.3);
    let boxes = 0; for (const [k, n] of Object.entries(inv)) for (let i = 0; i < n; i++) { const [a, b, st] = k.split(':'), r = row[a], o = r === undefined || !KINDS[a]?.[b] ? null : shelfMesh(a, b, +st || 0, M); if (!o) { boxes++; continue; } const w = o.size.z; if (at[r] + w > 1.25) { dispose(o); boxes++; continue; } o.position.set(0, [0.24, 1.02, 1.64][r], at[r] + w / 2); at[r] += w + 0.10; g.add(o); }
    for (let i = 0; i < Math.min(boxes, 4); i++) add(rbox(0.5, 0.34, 0.42, 0.012), 'oil', 0, [0.24, 1.02, 1.64][2 - (i % 3)] + 0.17, 1.02 - Math.floor(i / 3) * 0.5); // reszta w pudłach
  }
  // tablica: każdy klucz wisi na swoim miejscu pod numerem; wzięty zostawia puste miejsce z obrysem
  rack(add, cv) {
    const M = this.rkM = partMats('#ff5a1f'), g = this.rk = new THREE.Group(), n = WRENCHES.length, t = cv(1536, 512, (x) => { x.fillStyle = '#1f2125'; x.fillRect(0, 0, 1536, 512); x.fillStyle = '#121316'; for (let i = 0; i < 48; i++) for (let j = 0; j < 16; j++) { x.beginPath(); x.arc(16 + i * 32, 16 + j * 32, 4, 0, 7); x.fill(); } x.textAlign = 'center'; x.textBaseline = 'middle'; WRENCHES.forEach((w, i) => { const X = 768 - RACK.at(i)[0] / 2.7 * 1536; x.fillStyle = '#efe9de'; x.beginPath(); x.roundRect(X - 46, 30, 92, 74, 8); x.fill(); x.fillStyle = '#161513'; x.font = '700 64px Inter, sans-serif'; x.fillText(String(w), X, 70); const h = (0.10 + w * 0.0072) / 0.9 * 512 + 70, q = w * 1.5 + 8; x.strokeStyle = 'rgba(239,233,222,.35)'; x.lineWidth = 3; x.setLineDash([9, 7]); x.beginPath(); x.roundRect(X - q, 300 - h / 2, q * 2, h, q); x.stroke(); x.setLineDash([]); }); });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; g.position.set(RACK.x, RACK.y, RACK.z); g.rotation.y = -Math.PI / 2; this.scene.add(g); const b = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.9), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 })); b.receiveShadow = true; g.add(b); this.keys = WRENCHES.map((w, i) => { const o = wrenchMesh(w, M); o.position.set(-RACK.at(i)[0], -0.075, 0.022); o.rotation.z = Math.PI / 2; g.add(o); return o; });
  }
  // klucz w ręce znika z tablicy
  take(w) { this.held = w; this.keys?.forEach((o, i) => { o.visible = WRENCHES[i] !== w; }); }
  // klucz na śrubie, którą gracz obraca; t = null chowa go
  grip(t, q = 0) {
    if (!t?.m) { if (this.wk) this.wk.visible = false; return; } if (this.wk?.w !== t.size) { dispose(this.wk); this.wk = wrenchMesh(t.size, this.rkM); this.wk.w = t.size; this.wkP = new THREE.Group(); this.wk.position.set(-this.wk.len / 2 - t.size * 0.0007, 0, 0); this.wk.rotation.x = Math.PI / 2; this.wkP.add(this.wk); }
    t.m.parent.add(this.wkP); this.wk.visible = true; const n = t.n || [0, 1, 0]; this.wkP.position.copy(t.m.position); this.wkP.position.x += n[0] * 0.012; this.wkP.position.y += n[1] * 0.012; this.wkP.position.z += n[2] * 0.012; const a = q * 14, w = t.p[0] * 2 - 0.6 - (((a % 1.0) + 1) % 1.0 - 0.5) * 1.1; this.wkP.quaternion.setFromAxisAngle(UP, w); if (t.q0) this.wkP.quaternion.premultiply(t.q0); // grzechot: ruch tam i z powrotem w ograniczonym łuku
  }
  // miękki cień kontaktowy pod autem
  blob() { if (!this.mB) { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 16; i++) { x.beginPath(); x.roundRect(2 + i, 3 + i, 60 - 2 * i, 122 - 2 * i, 18); x.fill(); } this.mB = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.8, depthWrite: false }); } const o = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.9), this.mB); o.renderOrder = 1; o.matrixAutoUpdate = false; this.scene.add(o); return o; }
  unpark(o) { if (!o.car) return; o.car.root.removeFromParent(); o.car.dispose(); o.blob.removeFromParent(); o.blob.geometry.dispose(); o.car = null; }
  stand(o) { o.car.root.position.set(o.at[0], o.car.spec.h, o.at[1]); o.car.root.rotation.y = o.at[2]; o.blob = o.car.blob ||= this.blob(); o.blob.matrixAutoUpdate = false; o.blob.matrixWorldNeedsUpdate = true; o.blob.matrix.multiplyMatrices(M4(o.at[0], 0.008, o.at[1], 0, o.at[2]), M4(0, 0, 0, -Math.PI / 2)); }
  build1() { const o = this.others.find((q) => !q.car); if (!o) return; const p = normalize(o.p), sp = standing(p), C = o.car = buildCar(sp, livery(p), 'clean', p); C.root.traverse((q) => { if (q.isMesh && (q.material === C.mats.suit || q.material === C.mats.helmet)) q.visible = false; }); C.crew[2].visible = false; C.brake(0); C.wheels.forEach((w, i) => w.pivot.position.set((i % 2 ? -1 : 1) * sp.tw / 2, -sp.h + sp.wheelR, (i < 2 ? 1 - sp.cg : -sp.cg) * (sp.vwb ?? sp.wb))); this.scene.add(C.root); this.stand(o); }
  // na spacerze cień lampy obejmuje całą halę, przy podnośniku tylko auto, za to dokładniej
  shade(all) { const c = this.key.shadow.camera; Object.assign(c, all ? { left: -9, right: 9, top: 11, bottom: -6, near: -6, far: 22 } : { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 14 }); c.updateProjectionMatrix(); }
  open(p) { this.build(); this.bench = false; this.e.mode = 'garage'; this.view = 'all'; this.liftT = this.hoodT = 0; this.mem = {}; this.e.post.look(LOOKG); this.e.post.first = true; this.setCar(p); this.rest(); this.snap = true; }
  close() { this.cancel(); const e = this.e; this.clear(); this.park([]); e.post.look(e.L); e.post.first = true; e.mode = 'menu'; }
  clear() { this.mv = this.fr = null; if (this.wkP) this.wkP.removeFromParent(); this.car?.dispose(); this.car?.root.removeFromParent(); this.car = null; for (const k of ['eng', 'gbx', 'drv', 'kit', 'exh', 'ecu']) { dispose(this[k]); this[k] = null; } for (const s of this.sus || []) dispose(s); this.sus = []; if (this.M) for (const m of Object.values(this.M)) m.dispose(); this.M = null; this.bolts = []; }
  setCar(p) {
    this.clear(); p = this.p = normalize(p); const sp = this.spec = standing(p), liv = livery(p), M = this.M = partMats(liv.acc), C = this.car = buildCar(sp, liv, 'clean', p); this.scene.add(C.root); C.root.traverse((o) => { if (o.isMesh && (o.material === C.mats.suit || o.material === C.mats.helmet)) o.visible = false; }); C.crew[2].visible = false; const D = this.hurt?.(p), X = { spec: sp }; if (D) { scars(X, D); for (const d of X.dents) C.dent(d); } this.arms.updateMatrix(); this.under ||= this.blob(); this.under.matrix.copy(M4(0, 0.007, (C.S.nose + C.S.tail) / 2, -Math.PI / 2)); this.under.matrixWorldNeedsUpdate = true;
    C.wheels.forEach((w, i) => { const f = i < 2, s = i % 2 ? -1 : 1; w.home = [s * sp.tw / 2, -sp.h + sp.wheelR, (f ? 1 - sp.cg : -sp.cg) * (sp.vwb ?? sp.wb)]; w.pivot.position.set(...w.home); w.pivot.rotation.z = D?.wheel > 0.5 && D.at === i ? -s * 0.09 : 0; });
    this.zE = (C.S.cowlZ + C.S.nose) / 2 - 0.13; this.yE = 0.47 + C.dy;
    // Komora silnika jest opisana w układzie „silnik z przodu”. W 911 cała jest obrócona o pół obrotu i przeniesiona za tylną oś.
    this.rear = !!sp.rear; this.zb = this.rear ? this.zE + 0.14 : C.S.cowlZ; this.bayG = C.chassis; if (this.rear) { const g = this.bayG = new THREE.Group(); g.rotation.y = Math.PI; g.position.z = this.bz = C.zr - 0.55 + this.zE; C.chassis.add(g); } this.bayKit(); this.mount('ecu'); this.mount('engine'); this.mount('gearbox'); this.mount('drive'); this.mount('susp'); this.mount('exh'); this.corners();
  }
  // koła, hamulce i zawieszenie widać tylko wtedy, gdy są w aucie; bez zawieszenia nie ma na czym trzymać hamulców
  corners() { const p = this.p, on = has(p, 'susp'); for (const s of this.sus) s.visible = on; for (const w of this.car.wheels) { const [t, r, d] = w.spin.children, f = w.pivot.children[1]; t.visible = r.visible = has(p, 'tyre'); d.visible = f.visible = on && has(p, 'brk'); t.position.x = r.position.x = d.position.x = f.position.x = 0; } }
  // stałe wyposażenie komory: chłodnica, akumulator, zbiorniki, kielichy
  bayKit() {
    const C = this.car, S = C.S, M = this.M, k = this.kit = new THREE.Group(), add = (g, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(g, M[m]); o.position.set(x, y + C.dy, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; k.add(o); }; this.bayG.add(k); const zb = this.zb;
    if (!this.rear) add(rbox(0.74, 0.34, 0.045, 0.01), 'dark', 0, 0.56, S.nose - 0.11); if (!this.rear) add(rbox(0.76, 0.035, 0.06, 0.01), 'alu', 0, 0.745, S.nose - 0.11); for (const s of this.rear ? [] : [1, -1]) { add(new THREE.CylinderGeometry(0.095, 0.12, 0.10, 28), 'iron', s * 0.56, 0.80, C.zf); add(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 20), 'steel', s * 0.56, 0.86, C.zf); add(rbox(0.05, 0.05, S.nose - S.cowlZ - 0.1, 0.01), 'dark', s * 0.46, 0.42, (S.nose + S.cowlZ) / 2); }
    add(rbox(0.19, 0.19, 0.27, 0.015), 'dark', 0.53, 0.72, zb + 0.14); for (const z of [0.05, 0.22]) add(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 12), 'steel', 0.55, 0.825, zb + z); add(rbox(0.16, 0.17, 0.20, 0.03), 'oil', -0.54, 0.73, zb + 0.14); add(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 16), 'dark', -0.54, 0.83, zb + 0.14); if (!this.rear) add(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 28), 'dark', 0.30, 0.80, zb - 0.02, Math.PI / 2);
  }
  // położenie spoczynkowe między robotami: przy majsterkowaniu kamera zostaje nad otwartą komorą
  // ---------- swobodne majsterkowanie: śruby wszystkich części w komorze naraz ----------
  rig(kind) {
    const ye = this.yE, ze = this.zE, L = this.eng.L, p = this.p, v = ENGINES[p.engine].lay === 'v', b = (ps, size, label) => ps.map((q) => ({ kind, p: q, size, label })), mx = v ? 0.29 : 0.24;
    if (!has(p, kind)) return []; if (kind === 'engine') return [...b([[mx, ye - 0.03, ze + 0.14], [-mx, ye - 0.03, ze + 0.14], [mx, ye - 0.03, ze - 0.16], [-mx, ye - 0.03, ze - 0.16]], 19, 'Łapa silnika'), ...b([[0.15, ye + 0.10, ze - L / 2], [-0.15, ye + 0.10, ze - L / 2]], 17, 'Kołnierz skrzyni'), ...b([[-0.18, ye + 0.02, ze + L * 0.46]], 22, 'Przewód oleju')];
    if (kind === 'turbo') { const tz = ze + L * 0.2; return [...b([[-0.30, ye + 0.20, tz - 0.08], [-0.25, ye + 0.05, tz]], 17, 'Śruba turbiny'), ...b([[-0.33, ye + 0.06, ze + L / 2 + 0.22], [0.33, ye + 0.06, ze + L / 2 + 0.22]], 10, 'Opaska intercoolera')]; }
    if (kind === 'sc') { const [x, y, z] = { roots: [0, ye + 0.42, ze], twin: [0.24, ye + 0.36, ze], centri: [0.25, ye + 0.12, ze + L / 2] }[looks('sc', p.sc)], f = looks('sc', p.sc) === 'centri'; return [...b(f ? [[x + 0.07, y + 0.07, z], [x - 0.08, y + 0.04, z], [x, y - 0.10, z]] : [[x + 0.09, y - 0.04, z + 0.15], [x - 0.09, y - 0.04, z + 0.15], [x + 0.09, y - 0.04, z - 0.15], [x - 0.09, y - 0.04, z - 0.15]], 13, 'Śruba kompresora'), ...b([[-0.10, ye + 0.12, ze + L / 2 + 0.06]], 17, 'Napinacz paska')]; }
    if (kind === 'intake') return b([[0.33, ye + 0.29, ze + L * 0.46 + 0.02], [0.44, ye + 0.36, ze + L / 2 - 0.02]], 10, 'Opaska dolotu'); if (kind !== 'ecu') return this.rigLow(kind, b); const d = this.car.dy, z = this.zb + 0.07; return b([[-0.37, 0.835 + d, z], [-0.23, 0.835 + d, z]], 8, 'Śruba sterownika');
  }
  // śruby pod autem i przy kołach; n to kierunek, w którym śruba wychodzi, raw oznacza układ auta zamiast nadwozia
  rigLow(kind, b) {
    const c = this.car, ye = this.yE, back = this.zE - this.eng.L / 2, W = c.wheels, down = (L, n = [0, -1, 0]) => L.map((t) => ({ ...t, n })), each = (f, size, label) => W.flatMap((w, i) => { const s = i % 2 ? -1 : 1, h = w.home; return f(h, s).map((p) => ({ kind, p, size, label, raw: 1, side: s, n: [s, 0, 0] })); });
    if (this.rear && kind === 'exh') { const y = 0.25 + c.dy, z = c.zr - 0.62, zm = c.S.tail + 0.22; return down(b([[0.27, y - 0.02, z], [-0.27, y - 0.02, z], [0, y - 0.05, zm]], 13, 'Obejma wydechu')).map((t) => ({ ...t, ch: 1 })); }
    if (this.rear && kind === 'drive') { const y = this.spec.wheelR - this.spec.h, z = c.zr; return down([...b([[0.23, y + 0.03, z], [-0.23, y + 0.03, z], [0.23, y - 0.05, z], [-0.23, y - 0.05, z]], 13, 'Śruba półosi'), ...b([[0.10, y - 0.11, z + 0.08], [-0.10, y - 0.11, z + 0.08]], 19, 'Śruba dyferencjału')]).map((t) => ({ ...t, ch: 1 })); }
    if (kind === 'exh') { const y = 0.25 + c.dy, z0 = back - 0.22, zt = c.S.tail + 0.10; return down(b([[-0.15, y - 0.03, z0], [-0.17, y - 0.03, (z0 + zt) / 2 - 0.15], [-0.17, y - 0.02, zt + 0.95]], 13, 'Obejma wydechu')); }
    if (kind === 'drive') { const y = this.spec.wheelR - this.spec.h, zs = this.gbx.position.z - this.gbx.len - 0.10; return down([...b([[0.05, y + 0.03, zs], [-0.05, y + 0.03, zs], [0.05, y - 0.04, zs], [-0.05, y - 0.04, zs]], 13, 'Śruba wału'), ...b([[0.13, y - 0.07, c.zr + 0.1], [-0.13, y - 0.07, c.zr + 0.1]], 19, 'Śruba dyferencjału')]); }
    if (kind === 'gearbox') return down(b([[0.15, ye + 0.08, back], [-0.15, ye + 0.08, back], [0.13, ye - 0.10, back], [-0.13, ye - 0.10, back]], 17, 'Śruba skrzyni'), [0, 0, -1]);
    if (kind === 'tyre') return each((h, s) => [[h[0] + s * (0.085 + c.off), h[1], h[2]]], 19, 'Nakrętki koła').map((t) => ({ ...t, ring: 5 }));
    if (kind === 'brk') return each((h, s) => [[h[0] + s * (0.03 + c.off), h[1] + 0.12, h[2] - s * 0.11]], 17, 'Śruba zacisku');
    return each((h, s) => [[h[0] - s * 0.16, h[1] + 0.30, h[2]], [h[0] - s * 0.07, h[1] - 0.06, h[2] + 0.02]], 13, 'Śruba zawieszenia').map((t, i) => (i % 2 ? { ...t, size: 17, label: 'Sworzeń zwrotnicy' } : t));
  }
  // k: 0 dokręcona, 1 wykręcona; niedokręcone części z zapisu mają luźne śruby
  // Części, do których nie ma jeszcze dojścia, śrub nie pokazują. Stan pojedynczych śrub przetrwa przejście na inne stanowisko.
  tinker(kinds) {
    this.wipe(); const mem = (this.mem ||= {}); this.fr = kinds.filter((k) => !blocked(this.p, k)).flatMap((k) => { const L = this.rig(k), M = mem[k]?.length === L.length && this.p.free.includes(k) ? mem[k] : null; return L.map((t, i) => {
      const u = this.p.free.includes(k) ? M?.[i] ?? 1 : 0, g = (this.bg ||= new THREE.CylinderGeometry(0.011, 0.011, 0.012, 6)), m = t.ring ? new THREE.Group() : new THREE.Mesh(g, this.M.gold); if (t.ring) for (let j = 0; j < t.ring; j++) { const q = new THREE.Mesh(g, this.M.gold), a = j / t.ring * 6.283; q.position.set(Math.cos(a) * 0.056, 0, Math.sin(a) * 0.056); q.scale.setScalar(1.25); m.add(q); } else m.scale.setScalar(t.size / 11);
      this.parentOf(t).add(m); this.bolts.push(m); const o = { ...t, m, u, off: !u, k: 0, q0: new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...(t.n || [0, 1, 0]))) }; if (t.ring) m.quaternion.copy(o.q0); this.seat(o); return o; }); }); return this.fr;
  }
  // układ, w którym zapisany jest cel: całe auto, nadwozie albo komora silnika
  parentOf(t, s) { return t.raw || s?.raw ? this.car.root : t.ch || s?.ch ? this.car.chassis : this.bayG; }
  // wysunięcie śruby wzdłuż jej osi i obrót o kąt a
  pose(t, up, a = 0) { const n = t.n || [0, 1, 0]; t.m.position.set(t.p[0] + n[0] * up, t.p[1] + n[1] * up, t.p[2] + n[2] * up); if (t.ring) for (const q of t.m.children) q.rotation.y = a; else t.m.quaternion.copy(t.q0).multiply(this.q1.setFromAxisAngle(UP, a)); }
  seat(t) { this.pose(t, t.u ? 0.045 : 0); t.m.visible = !t.u; }
  // jeden chwyt: dokręconą śrubę wykręca, luźną wkręca; true, gdy skończona
  spin(t, dt, fast = 1) { if (t.k >= 1) return false; t.k = Math.min(1, t.k + dt * fast / 0.55); const q = boltTurn(t); t.m.visible = true; this.pose(t, (t.off ? q : 1 - q) * 0.045, (t.off ? 1 : -1) * q * 14); this.grip(t, q); if (t.k < 1) return false; t.u = t.off ? 1 : 0; t.off = !t.u; t.k = 0; this.seat(t); this.grip(null); this.mem[t.kind] = this.fr.filter((o) => o.kind === t.kind).map((o) => o.u); return true; }
  letgo(t) { if (t && t.k > 0) { t.k = 0; this.seat(t); } this.grip(null); }
  // bryła części, do unoszenia i opuszczania
  body(kind) { return { engine: this.eng, turbo: this.eng.turbo, sc: this.eng.sc, intake: this.eng.intake, ecu: this.ecu, exh: this.exh, drive: this.drv, gearbox: this.gbx }[kind]; }
  // ruch części: dir 1 wyjmuje, -1 wkłada; potem done()
  move(kind, dir, done) { const o = this.body(kind); this.mv = { o, y: o?.position.y, x: o?.position.x, t: 0, dir, done, kind }; if (dir < 0) this.lifted(o, 1, kind); }
  lifted(o, k, kind) {
    const W = this.car.wheels; if (kind === 'tyre') { W.forEach((w, i) => { for (const q of [0, 1]) { const m = w.spin.children[q]; m.position.x = (i % 2 ? -1 : 1) * k * 0.9; m.visible = k < 0.98; } }); return; }
    if (kind === 'brk') { W.forEach((w, i) => { for (const m of [w.spin.children[2], w.pivot.children[1]]) { m.position.x = (i % 2 ? -1 : 1) * k * 0.6; m.visible = k < 0.98; } }); return; }
    if (kind === 'susp') { this.sus.forEach((g, i) => { const s = i % 2 ? -1 : 1; g.position.x = W[i].home[0] + s * (k * 0.9 - 0.03); g.visible = k < 0.98; }); return; }
    const s = { engine: [0, 1.5], turbo: [-0.5, 0.6], sc: [0.4, 0.7], intake: [0.45, 0.5], ecu: [0, 0.55] }[kind] || [0, -0.75]; o.position.x = this.mv.x + s[0] * k; o.position.y = this.mv.y + s[1] * k;
  }
  // stanowisko: pod maską, pod autem na podnośniku albo przy kołach z wybranej strony
  rest() { const z = this.bench ? this.zone : ''; this.sit = false; this.crane = 0; this.view = !z ? 'all' : z === 'wheels' ? (this.side < 0 ? 'right' : 'left') : z; this.liftT = z === 'under' ? 1.45 : z === 'wheels' || !has(this.p, 'tyre') ? 0.85 : 0; this.hoodT = z === 'bay' ? 1 : 0; }
  // podejście kamery do usterki; podnośnik jedzie tylko wtedy, gdy trzeba zajrzeć niżej
  peek(view, up = true) { this.view = view; this.hoodT = view === 'bay' ? 1 : 0; this.liftT = view === 'under' ? 1.45 : up && (view === 'left' || view === 'right') ? 0.85 : has(this.p, 'tyre') ? 0 : 0.85; }
  at(zone, side = this.side) { this.zone = zone; this.side = side; this.rest(); }
  // czy kamera i podnośnik doszły na miejsce, żeby pokazać śruby
  get ready() { return !this.mv && Math.abs(this.lift - this.liftT) < 0.05 && (this.hoodT < 1 || this.hoodA > 0.7); }
  // miejsca części w komorze, w układzie nadwozia
  slot(k) { const p = this.slotBay(k); if (!this.rear || !p) return p || this.corner(k); if (k === 'exh') return [-0.3, 0.22 + this.car.dy, this.car.S.tail + 0.22]; if (k === 'drive') return [0, this.spec.wheelR - this.spec.h, this.car.zr]; return [-p[0], p[1], this.bz - p[2]]; }
  slotBay(k) { const y = this.yE, z = this.zE, L = this.eng.L, S = this.car.S; return { engine: [0, y + 0.10, z - 0.04], turbo: [-0.30, y + 0.12, z + L * 0.22], sc: [0.14, y + 0.40, z - 0.12], intake: [0.44, y + 0.28, z + L / 2], ecu: [-0.30, 0.84 + this.car.dy, this.zb + 0.07], exh: [-0.17, 0.22 + this.car.dy, -0.3], drive: [0, this.spec.wheelR - this.spec.h, this.car.zr + 0.45], gearbox: [0, y - 0.1, z - L / 2 - 0.2] }[k]; }
  corner(k) { const s = this.side, W = this.car.wheels, [x, y, z] = W[s < 0 ? 1 : 0].home; return [x, y + { tyre: -0.42, brk: 0.16, susp: 0.40 }[k], z]; }
  // zdjęcia części do sklepu: jedna na klatkę, na własnej scenie ze światłem studyjnym
  thumb(kind, id, stage, w = 528, h = 352) {
    const T = (this.th ||= (() => { const s = new THREE.Scene(), k = new THREE.DirectionalLight(0xfff0dc, 3.6), f = new THREE.DirectionalLight(0xbfd6ff, 1.5); k.position.set(2, 3, 2.5); f.position.set(-3, 1, -1); s.add(k, f, new THREE.HemisphereLight(0xffffff, 0x55504a, 0.9)); s.environment = this.env.texture; s.environmentIntensity = 0.9; const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace; return { s, rt, c: new THREE.PerspectiveCamera(24, w / h, 0.05, 30), M: partMats('#ff5a1f'), cv: Object.assign(document.createElement('canvas'), { width: w, height: h }) }; })());
    const o = shelfMesh(kind, id, stage, T.M); if (!o) return ''; T.s.add(o); o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), R = b.getSize(new THREE.Vector3()).length() / 2, a = { susp: 2.2, exh: 1.9, light: 0.55, kit: 0.6 }[kind] ?? 0.72, d = R / Math.sin(0.2) * 0.86, el = kind === 'kit' ? 0.28 : 0.42; T.c.position.set(c.x + Math.sin(a) * Math.cos(el) * d, c.y + Math.sin(el) * d, c.z + Math.cos(a) * Math.cos(el) * d); T.c.lookAt(c);
    const r = this.e.r, old = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(); r.setRenderTarget(T.rt); r.setClearColor(0, 0); r.clear(); r.render(T.s, T.c); const px = new Uint8Array(w * h * 4); r.readRenderTargetPixels(T.rt, 0, 0, w, h, px); r.setRenderTarget(old); r.setClearColor(col, al); dispose(o);
    const x = T.cv.getContext('2d'), im = x.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); x.putImageData(im, 0, 0); return T.cv.toDataURL('image/webp', 0.92);
  }
  // (prze)buduje bryłę zamontowanej części
  mount(kind) {
    const p = this.p, M = this.M, ch = this.car.chassis;
    if (kind === 'engine') { dispose(this.eng); const g = this.eng = engineMesh(p.engine, p.stage, p.turbo, M, p.sc, p.intake); g.position.set(0, this.yE, this.zE); this.bayG.add(g); g.visible = has(p, 'engine'); g.intake.visible = has(p, 'intake'); this.mount('gearbox'); }
    if (kind === 'ecu') { dispose(this.ecu); const g = this.ecu = ecuMesh(p.ecu, M); g.position.set(-0.30, 0.80 + this.car.dy, this.zb + 0.07); g.visible = has(p, 'ecu'); this.bayG.add(g); }
    if (kind === 'gearbox' && this.eng) { dispose(this.gbx); const g = this.gbx = gearboxMesh(p.gearbox, M); g.position.set(0, this.yE, this.zE - this.eng.L / 2); g.visible = has(p, 'gearbox'); this.bayG.add(g); this.mount('drive'); }
    if (kind === 'drive' && this.gbx) { dispose(this.drv); const c = this.car, g = this.drv = driveMesh(p.drive, M, c.zf, c.zr, this.gbx.position.z - this.gbx.len - 0.05, this.rear); g.position.set(0, this.spec.wheelR - this.spec.h, 0); g.visible = has(p, 'drive'); ch.add(g); }
    if (kind === 'exh') { dispose(this.exh); const c = this.car, g = this.exh = exhaustMesh(p.exh, M, this.rear ? c.zr - 0.55 : this.zE - this.eng.L / 2 - 0.22, c.S.tail, this.rear); g.position.set(0, 0.25 + c.dy, 0); g.visible = has(p, 'exh'); ch.add(g); }
    if (kind === 'susp') { for (const s of this.sus) dispose(s); this.sus = this.car.wheels.map((w, i) => { const g = suspMesh(p.susp, M, i < 2, this.spec.ride), s = i % 2 ? -1 : 1; g.position.set(w.home[0] - s * 0.03, w.home[1], w.home[2]); g.scale.x = s; this.car.root.add(g); return g; }); for (const m of [M.acc, M.alu, M.iron, M.gold, M.steel, M.dark]) m.side = THREE.DoubleSide; }
  }

  // ---------- roboty ----------
  // cel: { p: [x, y, z] w układzie nadwozia, size: klucz albo 0 = ręka, label, anim(t) }
  start(kind, next) {
    this.cancel(); const old = this.p, p = normalize(next), S = this.steps(kind, old, p); this.job = { kind, next: p, S, i: -1, left: [] }; this.step(); return this.job;
  }
  steps(kind, old, p) {
    const c = this.car, E = this.eng, ze = this.zE, ye = this.yE, L = E.L, bolts = (ps, size, label) => ps.map((q) => ({ p: q, size, label })), hand = (q, label, anim) => [{ p: q, size: 0, label, anim }], back = ze - L / 2, set = (q, v) => () => { Object.assign(this.p, v); this.mount(q); };
    const bell = [[0.15, ye + 0.08, back], [-0.15, ye + 0.08, back], [0.13, ye - 0.10, back], [-0.13, ye - 0.10, back]], mounts = [[0.24, ye - 0.03, ze + 0.14], [-0.24, ye - 0.03, ze + 0.14], [0.24, ye - 0.03, ze - 0.16], [-0.24, ye - 0.03, ze - 0.16]], bay = { view: 'bay', hood: 1, lift: 0 }, und = { view: 'under', hood: 0, lift: 1.45 }, S = [], go = (o, text, t, done) => S.push({ ...o, text, t, done }), off = has(old, kind), on = has(p, kind); // off: jest co wyjąć, on: jest co włożyć
    const take = () => { Object.assign(this.p, p); this.mount('engine'); };
    if (kind === 'engine') {
      const hoses = [[0.31, ye + 0.24, ze + L * 0.42], [-0.18, ye + 0.02, ze + L * 0.46], [-0.24, ye + 0.02, ze - 0.04]], up = 1.55, hang = () => { take(); this.eng.position.y = ye + up; }; if (!off) hang(); else { go(und, 'Spuść olej: odkręć korek miski', bolts([[0, ye - 0.17, ze - 0.05]], 17, 'Korek oleju')); go(und, 'Odkręć skrzynię od silnika', bolts(bell, 17, 'Śruba kołnierza')); go(bay, 'Odłącz dolot, chłodnicę i wydech', bolts(hoses, 10, 'Opaska')); go(bay, 'Odkręć łapy silnika', bolts(mounts, 19, 'Łapa silnika'));
      go({ ...bay, view: 'all', crane: 1 }, 'Wyciągnij silnik wciągarką', hand([0, ye + 0.30, ze], 'Wciągaj', (t) => { this.eng.position.y = ye + ease(t) * up; }), hang); }
      if (on) { go({ ...bay, view: 'all', crane: 1 }, `Opuść ${ENGINES[p.engine].name} do komory`, hand([0, ye + 0.30, ze], 'Opuszczaj', (t) => { this.eng.position.y = ye + (1 - ease(t)) * up; })); go(bay, 'Przykręć łapy silnika', bolts(mounts, 19, 'Łapa silnika')); go(bay, 'Podłącz dolot, chłodnicę i wydech', bolts(hoses, 10, 'Opaska')); go(und, 'Skręć skrzynię z silnikiem', bolts(bell, 17, 'Śruba kołnierza')); go(bay, 'Zalej olej', hand([0.03, ye + 0.36, ze + L * 0.35], 'Lej olej')); go({ ...bay, start: 1 }, 'Odpal silnik', hand([0, ye + 0.30, ze], 'Zapłon')); }
    }
    if (kind === 'stage') {
      const cov = [[0.07, ye + 0.32, ze + L * 0.4], [-0.09, ye + 0.32, ze + L * 0.4], [0.07, ye + 0.32, ze - L * 0.4], [-0.09, ye + 0.32, ze - L * 0.4]], head = [0.3, 0.1, -0.1, -0.3].map((k) => [k > 0 ? 0.05 : -0.05, ye + 0.26, ze + L * k]), up = (d) => (t) => { const k = d ? 1 - ease(t) : ease(t); this.eng.top.position.set(k * 0.5, k * 0.35, 0); };
      go(bay, 'Odkręć pokrywę zaworów', bolts(cov, 10, 'Śruba pokrywy')); go(bay, 'Zdejmij pokrywę', hand([0, ye + 0.32, ze], 'Podnieś pokrywę', up(0))); if (p.stage === 1) go(bay, 'Wyjmij stare wałki i włóż ostre', hand([0, ye + 0.26, ze], 'Wymień wałki')); else { go(bay, 'Odkręć głowicę', bolts(head, 13, 'Śruba głowicy')); go(bay, p.stage === 2 ? 'Włóż kute tłoki i korby' : 'Włóż rajdowy zestaw tłoków, korb i wałków', hand([0, ye + 0.22, ze], 'Wymień wnętrze')); }
      go(bay, p.stage === 1 ? 'Dokręć mostki wałków' : 'Dokręć głowicę', bolts(head, 13, 'Śruba głowicy')); go(bay, 'Załóż pokrywę', hand([0.1, ye + 0.32, ze], 'Załóż pokrywę', (t) => { if (this.p.stage !== p.stage) { this.p.stage = p.stage; this.mount('engine'); } up(1)(t); })); go(bay, 'Przykręć pokrywę zaworów', bolts(cov, 10, 'Śruba pokrywy')); go({ ...bay, start: 1 }, 'Odpal silnik', hand([0, ye + 0.30, ze], 'Zapłon'));
    }
    if (kind === 'turbo') {
      const n = 4, man = Array.from({ length: n }, (_, i) => [-0.13, ye + 0.20, ze + (i - 1.5) * L * 0.23]), tz = ze + L * 0.2, out = (o, d) => (t) => { const k = d ? 1 - ease(t) : ease(t); if (o()) o().position.set(-k * 0.55, k * 0.55, 0); }, both = (d) => (t) => { out(() => this.eng.man, d)(t); };
      if (old.turbo !== 'none') { go(bay, 'Poluzuj opaski intercoolera', bolts([[-0.33, ye + 0.06, ze + L / 2 + 0.22], [0.33, ye + 0.06, ze + L / 2 + 0.22]], 10, 'Opaska')); go(bay, 'Odkręć i zdejmij starą turbinę', [...bolts([[-0.30, ye + 0.16, tz - 0.08], [-0.25, ye + 0.05, tz]], 17, 'Śruba turbiny'), ...hand([-0.30, ye + 0.12, tz + 0.12], 'Zdejmij turbinę', out(() => this.eng.turbo, 0))]); }
      go(bay, 'Odkręć kolektor wydechowy', bolts(man, 13, 'Nakrętka kolektora')); go(bay, 'Zdejmij kolektor', hand([-0.24, ye + 0.12, ze], 'Zdejmij', both(0)), () => { Object.assign(this.p, { turbo: p.turbo, boost: p.boost }); this.mount('engine'); this.eng.turbo.visible = false; this.eng.man.position.set(-0.55, 0.55, 0); }); go(bay, p.turbo === 'none' ? 'Załóż kolektor wolnossący' : 'Załóż kolektor pod turbo', hand([-0.24, ye + 0.12, ze], 'Załóż', both(1))); go(bay, 'Przykręć kolektor', bolts(man, 13, 'Nakrętka kolektora'));
      if (p.turbo !== 'none') { go(bay, `Załóż: ${TURBOS[p.turbo].name.toLowerCase()} i intercooler`, hand([-0.30, ye + 0.12, tz], 'Załóż turbinę', (t) => { this.eng.turbo.visible = true; out(() => this.eng.turbo, 1)(t); })); go(bay, 'Przykręć turbinę', bolts([[-0.30, ye + 0.17, tz - 0.08], [-0.25, ye + 0.04, tz], [-0.33, ye + 0.05, tz + 0.02]], 17, 'Śruba turbiny')); go(bay, 'Podłącz olej i opaski intercoolera', bolts([[-0.27, ye + 0.20, tz + 0.01], [-0.33, ye + 0.06, ze + L / 2 + 0.22], [0.33, ye + 0.06, ze + L / 2 + 0.22]], 10, 'Opaska')); } go({ ...bay, start: 1 }, 'Odpal silnik', hand([0, ye + 0.30, ze], 'Zapłon'));
    }
    if (kind === 'gearbox' || kind === 'drive') {
      const y = this.gbx.position.y, z0 = this.gbx.position.z, dy = this.spec.wheelR - this.spec.h, zr = c.zr, zs = this.rear ? zr : z0 - this.gbx.len - 0.10, sx = this.rear ? 0.23 : 0.05, ch = this.rear ? 1 : 0, shaft = [[sx, dy + 0.03, zs], [-sx, dy + 0.03, zs], [sx, dy - 0.04, zs], [-sx, dy - 0.04, zs]], sh = { ...und, ch }, low = (o, d) => (t) => { const k = d ? 1 - ease(t) : ease(t); o().position.y = (o() === this.drv ? dy : y) - k * 0.75; };
      go(sh, this.rear ? 'Odkręć półosie' : 'Odkręć wał napędowy', bolts(shaft, 13, this.rear ? 'Śruba półosi' : 'Śruba wału'));
      if (kind === 'gearbox') { go(und, 'Odkręć skrzynię od silnika', bolts(bell, 17, 'Śruba kołnierza')); go(und, 'Opuść skrzynię na podnośniku', hand([0, y - 0.12, z0 - 0.25], 'Opuść', low(() => this.gbx, 0)), () => { this.p.gearbox = p.gearbox; this.mount('gearbox'); this.gbx.position.y = y - 0.75; }); go(und, `Podnieś: ${GEARBOXES[p.gearbox].name}`, hand([0, y - 0.12, z0 - 0.25], 'Podnieś', low(() => this.gbx, 1))); go(und, 'Skręć skrzynię z silnikiem', bolts(bell, 17, 'Śruba kołnierza')); }
      else { const df = [[0.13, dy + 0.06, zr + 0.1], [-0.13, dy + 0.06, zr + 0.1], [0.13, dy - 0.07, zr + 0.1], [-0.13, dy - 0.07, zr + 0.1]]; go(sh, 'Odkręć dyferencjał', bolts(df, 19, 'Śruba dyferencjału')); go(sh, 'Wyjmij stary układ napędowy', hand([0, dy - 0.05, this.rear ? zr : 0], 'Opuść', low(() => this.drv, 0)), () => { this.p.drive = p.drive; this.mount('drive'); this.drv.position.y = dy - 0.75; }); go(sh, p.drive === 'awd' ? 'Włóż wał, skrzynkę rozdzielczą i przedni dyferencjał' : 'Włóż wał i tylny dyferencjał', hand([0, dy - 0.05, this.rear ? zr : 0], 'Podnieś', low(() => this.drv, 1))); go(sh, 'Przykręć dyferencjał', bolts(df, 19, 'Śruba dyferencjału')); }
      go(sh, this.rear ? 'Przykręć półosie' : 'Przykręć wał napędowy', bolts(shaft, 13, this.rear ? 'Śruba półosi' : 'Śruba wału'));
    }
    if (kind === 'susp') {
      const W = c.wheels, side = (s) => ({ view: s ? 'right' : 'left', hood: 0, lift: 0.85, raw: 1 }), idx = (s) => (s ? [1, 3] : [0, 2]), whl = (s, d) => idx(s).map((i) => ({ p: [W[i].home[0] * 1.14, W[i].home[1], W[i].home[2]], size: 19, label: 'Koło', anim: (t) => { const k = d ? 1 - ease(t) : ease(t); W[i].pivot.position.x = W[i].home[0] * (1 + k * 1.0); W[i].pivot.position.y = W[i].home[1] - k * 0.1; W[i].pivot.visible = k < 0.98; } })), nuts = (s) => idx(s).flatMap((i) => { const h = W[i].home, q = s ? -1 : 1; return [{ p: [h[0] - q * 0.22, h[1] + 0.32, h[2]], size: 13, label: 'Górne mocowanie' }, { p: [h[0] - q * 0.13, h[1] - 0.06, h[2]], size: 17, label: 'Sworzeń zwrotnicy' }]; });
      for (const s of [0, 1]) { go(side(s), s ? 'Zdejmij koła z prawej strony' : 'Zdejmij koła z lewej strony', whl(s, 0)); go(side(s), 'Odkręć stare zawieszenie', nuts(s)); }
      go(side(1), `Włóż: ${SUSPS[p.susp].name.toLowerCase()}`, [{ p: [-c.root.children.length * 0 - 0.75, W[0].home[1] + 0.1, 0], size: 0, label: 'Wymień komplet', anim: (t) => { const k = t < 0.5 ? t * 2 : 2 - t * 2; if (t >= 0.5 && this.p.susp !== p.susp) { this.p.susp = p.susp; this.mount('susp'); } this.sus.forEach((g, i) => { g.position.x = (W[i].home[0] - (i % 2 ? -1 : 1) * 0.03) * (1 + ease(k) * 0.9); }); } }]);
      for (const s of [1, 0]) { go(side(s), 'Przykręć nowe zawieszenie', nuts(s)); go(side(s), s ? 'Załóż koła z prawej strony' : 'Załóż koła z lewej strony', whl(s, 1)); }
    }
    const move = (o, x, y, d) => (t) => { const k = d ? 1 - ease(t) : ease(t); o().position.x = x * k; o().position.y = y * k; };
    if (kind === 'sc') {
      const spot = (id) => ({ roots: [0, ye + 0.42, ze], twin: [0.24, ye + 0.36, ze], centri: [0.25, ye + 0.12, ze + L / 2] }[looks('sc', id)]), hold = (id) => { const [x, y, z] = spot(id), f = looks('sc', id) === 'centri'; return bolts(f ? [[x + 0.07, y + 0.07, z], [x - 0.08, y + 0.04, z], [x, y - 0.10, z]] : [[x + 0.09, y - 0.04, z + 0.15], [x - 0.09, y - 0.04, z + 0.15], [x + 0.09, y - 0.04, z - 0.15], [x - 0.09, y - 0.04, z - 0.15]], 13, 'Śruba kompresora'); }, belt = [[-0.10, ye + 0.12, ze + L / 2 + 0.06]];
      go(bay, 'Poluzuj napinacz i zdejmij pasek', bolts(belt, 17, 'Napinacz paska'), p.sc !== 'none' && old.sc === 'none' ? () => { Object.assign(this.p, { sc: p.sc, psc: p.psc, boost: p.boost }); this.mount('engine'); this.eng.sc.visible = false; } : null);
      if (old.sc !== 'none') { go(bay, 'Odkręć stary kompresor', hold(old.sc)); go(bay, 'Wyjmij stary kompresor', hand(spot(old.sc), 'Wyjmij', move(() => this.eng.sc, 0.5, 0.6, 0)), () => { Object.assign(this.p, { sc: p.sc, psc: p.psc, boost: p.boost }); this.mount('engine'); this.eng.sc.visible = false; }); }
      if (p.sc !== 'none') { go(bay, `Załóż: ${SCS[p.sc].name.toLowerCase()}`, hand(spot(p.sc), 'Załóż', (t) => { this.eng.sc.visible = true; move(() => this.eng.sc, 0.5, 0.6, 1)(t); })); go(bay, 'Przykręć kompresor', hold(p.sc)); go(bay, 'Podłącz przewody ciśnienia', bolts([[0.31, ye + 0.27, ze - L * 0.30], [0.31, ye + 0.27, ze + L * 0.40]], 10, 'Opaska')); }
      go(bay, 'Załóż i napnij pasek', bolts(belt, 17, 'Napinacz paska')); go({ ...bay, start: 1 }, 'Odpal silnik', hand([0, ye + 0.30, ze], 'Zapłon'));
    }
    if (kind === 'exh') {
      const y = 0.25 + c.dy, z0 = ze - L / 2 - 0.22, zt = c.S.tail + 0.10, hz = this.rear ? zt + 0.2 : 0.05, cl = this.rear ? [[0.27, y - 0.02, c.zr - 0.62], [-0.27, y - 0.02, c.zr - 0.62], [0, y - 0.05, c.S.tail + 0.22]] : [[-0.15, y - 0.03, z0], [-0.17, y - 0.03, (z0 + zt) / 2 - 0.15], [-0.17, y - 0.02, zt + 0.95]], drop = (d) => (t) => { this.exh.position.y = y - (d ? 1 - ease(t) : ease(t)) * 0.8; };
      go(und, 'Odkręć obejmy wydechu', bolts(cl, 13, 'Obejma')); go(und, 'Zdejmij stary wydech', hand([-0.17, y - 0.06, hz], 'Opuść', drop(0)), () => { this.p.exh = p.exh; this.mount('exh'); this.exh.position.y = y - 0.8; }); go(und, `Podnieś: ${KINDS.exh[p.exh].name.toLowerCase()}`, hand([-0.17, y - 0.06, hz], 'Podnieś', drop(1))); go(und, 'Dokręć obejmy wydechu', bolts(cl, 13, 'Obejma')); go({ view: 'rear', hood: 0, lift: 0, start: 1 }, 'Odpal silnik i posłuchaj', hand([-0.44, 0.42 + c.dy, c.S.tail - 0.1], 'Zapłon'));
    }
    if (kind === 'intake') {
      const cl = [[0.33, ye + 0.29, ze + L * 0.46 + 0.02], [0.44, ye + 0.36, ze + L / 2 - 0.02]], at = [0.44, ye + 0.30, ze + L / 2], lay = () => { take(); this.eng.intake.position.set(0.4, 0.5, 0); }; if (!off) lay(); else { go(bay, 'Poluzuj opaski dolotu', bolts(cl, 10, 'Opaska')); go(bay, 'Wyjmij dolot', hand(at, 'Wyjmij', move(() => this.eng.intake, 0.4, 0.5, 0)), lay); }
      if (on) { go(bay, `Włóż: ${KINDS.intake[p.intake].name.toLowerCase()}`, hand(at, 'Włóż', move(() => this.eng.intake, 0.4, 0.5, 1))); go(bay, 'Dokręć opaski dolotu', bolts(cl, 10, 'Opaska')); go({ ...bay, start: 1 }, 'Odpal silnik', hand([0, ye + 0.30, ze], 'Zapłon')); }
    }
    if (kind === 'ecu') { const zb = this.zb, d = c.dy, k = [[0.55, 0.85 + d, zb + 0.05]], e = [-0.30, 0.82 + d, zb + 0.06]; go(bay, 'Odłącz masę akumulatora', bolts(k, 10, 'Klema')); const ey = 0.80 + d, box = (q) => (t) => { this.ecu.position.y = ey + (q ? 1 - ease(t) : ease(t)) * 0.6; }, swap = () => { Object.assign(this.p, p); this.mount('ecu'); this.ecu.position.y = ey + 0.6; }; if (off) go(bay, 'Wyjmij sterownik', hand(e, 'Wypnij wtyczkę', box(0)), swap); else swap(); if (on) go(bay, `Włóż: ${KINDS.ecu[p.ecu].name.toLowerCase()}`, hand(e, 'Wepnij wtyczkę', box(1))); go(bay, 'Podłącz masę akumulatora', bolts(k, 10, 'Klema')); go({ ...bay, start: 1 }, 'Odpal silnik i zgraj mapę', hand([0, ye + 0.30, ze], 'Zapłon')); }
    if (kind === 'brk' || kind === 'tyre') {
      const W = c.wheels, side = (s) => ({ view: s ? 'right' : 'left', hood: 0, lift: 0.85, raw: 1 }), idx = (s) => (s ? [1, 3] : [0, 2]), whl = (s, d) => idx(s).map((i) => ({ p: [W[i].home[0] * 1.14, W[i].home[1], W[i].home[2]], size: 19, label: 'Koło', anim: (t) => { const k = d ? 1 - ease(t) : ease(t); W[i].pivot.position.x = W[i].home[0] * (1 + k); W[i].pivot.position.y = W[i].home[1] - k * 0.1; W[i].pivot.visible = k < 0.98; } })), cal = (s) => idx(s).flatMap((i) => { const h = W[i].home, q = s ? -1 : 1; return [[h[0] - q * 0.02, h[1] + 0.13, h[2] - 0.10], [h[0] - q * 0.02, h[1] + 0.02, h[2] - 0.15]].map((v) => ({ p: v, size: 17, label: 'Śruba zacisku' })); }), mid = (s) => [(s ? -1 : 1) * 0.75, W[0].home[1] + 0.05, 0];
      for (const s of [0, 1]) { const n = s ? 'z prawej strony' : 'z lewej strony'; go(side(s), `Zdejmij koła ${n}`, whl(s, 0)); if (kind === 'brk') { go(side(s), 'Odkręć stare zaciski', cal(s)); go(side(s), `Załóż: ${KINDS.brk[p.brk].name.toLowerCase()}`, [{ p: mid(s), size: 0, label: 'Wymień tarcze i zaciski' }]); go(side(s), 'Przykręć nowe zaciski', cal(s)); } else go(side(s), `Załóż na felgi: opony ${KINDS.tyre[p.tyre].name.toLowerCase()}`, [{ p: mid(s), size: 0, label: 'Przełóż opony' }]); go(side(s), `Załóż koła ${n}`, whl(s, 1)); }
    }
    if (kind === 'light') {
      const cab = { view: 'left', hood: 0, lift: 0 }, d = c.dy, seat = [[0.45, 0.62 + d, 0.05], [0.45, 0.62 + d, -0.30], [0.45, 0.62 + d, -0.85]]; go(cab, 'Odkręć fotele i kanapę', bolts(seat, 13, 'Szyna fotela')); go(cab, p.light === 'l0' ? 'Włóż pełne wnętrze' : 'Wynieś wygłuszenie i tapicerkę', hand([0.5, 0.85 + d, -0.25], p.light === 'l0' ? 'Włóż' : 'Wynieś')); go(cab, 'Przykręć fotele', bolts(seat, 13, 'Szyna fotela'));
      if (p.light === 'l2' || old.light === 'l2') { const hz = [[0.52, 0.99 + d, c.S.cowlZ + 0.07], [-0.52, 0.99 + d, c.S.cowlZ + 0.07]]; go({ ...bay, hood: 0 }, 'Odkręć zawiasy maski', bolts(hz, 10, 'Zawias maski')); go({ ...bay, hood: 0 }, p.light === 'l2' ? 'Załóż karbonową maskę i szyby z poliwęglanu' : 'Załóż stalową maskę i szklane szyby', hand([0, 0.95 + d, (c.S.nose + c.S.cowlZ) / 2], 'Załóż'), () => this.redo({ light: p.light })); go({ ...bay, hood: 0 }, 'Przykręć zawiasy maski', bolts(hz, 10, 'Zawias maski')); }
    }
    if (kind === 'kit') {
      const d = c.dy, w = this.spec.bodyW / 2, F = { view: 'front', hood: 0, lift: 0.35 }, B = { view: 'rear', hood: 0, lift: 0.35 }, D = { view: 'left', hood: 0, lift: 0.35 }, f = [[0.55, 0.30, 0.02], [-0.55, 0.30, 0.02], [0.2, 0.28, 0.08], [-0.2, 0.28, 0.08]].map(([x, y, z]) => [x, y + d, c.S.nose + z]), r = [[0.45, 0.32], [0, 0.32], [-0.45, 0.32]].map(([x, y]) => [x, y + d, c.S.tail - 0.10]), s = [c.zf, c.zr].flatMap((z) => [-0.8, 0, 0.8].map((a) => [w + 0.03, c.S.low + 0.06 + d + Math.cos(a) * 0.42, z + Math.sin(a) * 0.42]));
      go(F, 'Odkręć przedni zderzak', bolts(f, 13, 'Śruba zderzaka')); go(B, 'Odkręć tylny zderzak', bolts(r, 13, 'Śruba zderzaka')); go(D, 'Odkręć nadkola', bolts(s, 10, 'Śruba nadkola')); go(D, `Załóż: ${KITS[p.kit].name.toLowerCase()}`, hand([w, 0.62 + d, -0.1], 'Załóż elementy'), () => this.redo({ kit: p.kit })); go(D, 'Przykręć nadkola i progi', bolts(s, 10, 'Śruba nadkola')); go(B, 'Przykręć tylny zderzak', bolts(r, 13, 'Śruba zderzaka')); go(F, 'Przykręć przedni zderzak', bolts(f, 13, 'Śruba zderzaka'));
    }
    // wydech, pakiet i wnętrze mają cele w układzie nadwozia; w 911 zawiasy przedniej pokrywy ogląda się od przodu, nie od klapy silnika
    if (['exh', 'kit', 'light'].includes(kind)) for (const s of S) if (!s.raw) { s.ch = 1; if (this.rear && s.view === 'bay') s.view = 'front'; }
    return p.out.length ? S.filter((s) => !s.start) : S; // niekompletnego auta nie da się odpalić
  }
  // nowe nadwozie w trakcie roboty: kamera i podnośnik zostają tam, gdzie były
  redo(o) { this.setCar({ ...this.p, ...o }); }
  step() {
    const J = this.job; this.wipe(); J.i++; const s = J.S[J.i]; if (!s) { const k = J.kind, n = J.next; this.job = null; this.spec = standing(n); this.rest(); this.on('done', k, n); return; }
    this.grip(null); this.view = s.view; this.liftT = s.lift; this.hoodT = s.hood; this.crane = s.crane || 0; J.left = s.t.map((t, i) => ({ ...t, i, k: 0, off: /^(Odkręć|Spuść|Odłącz|Poluzuj|Zdejmij)/.test(s.text) })); const g = (this.bg ||= new THREE.CylinderGeometry(0.011, 0.011, 0.012, 6)); for (const t of J.left) if (t.size) { const m = new THREE.Mesh(g, this.M.gold); m.scale.setScalar(t.size / 12); this.parentOf(t, s).add(m); m.position.set(...t.p); t.m = m; this.bolts.push(m); if (!t.off) m.position.y += 0.05; } this.on('step', J.i, s);
  }
  // trzymanie przycisku: obraca śrubę albo wykonuje czynność; zwraca true, gdy cel gotowy
  turn(i, dt) {
    const J = this.job, t = J?.left[i]; if (!t || t.k >= 1) return false; t.k = Math.min(1, t.k + dt / (t.size ? 0.62 : 1.1)); if (t.m) { const q = boltTurn(t); t.m.rotation.y = (t.off ? 1 : -1) * q * 14; t.m.position.y = t.p[1] + (t.off ? q : 1 - q) * 0.05; this.grip(t.k < 1 ? t : null, q); if (t.k >= 1 && t.off) t.m.visible = false; } t.anim?.(t.k); if (t.k < 1) return false;
    if (J.left.every((q) => q.k >= 1)) { const s = J.S[J.i]; s.done?.(); if (s.start) this.on('fire'); this.step(); } return true;
  }
  wipe() { this.fr = null; this.grip(null); for (const b of this.bolts || []) b.removeFromParent(); this.bolts = []; }
  cancel() { if (!this.job) return; this.job = null; this.crane = 0; this.wipe(); }
  finish() { const J = this.job; if (!J) return; this.wipe(); this.job = null; this.rest(); this.on('done', J.kind, J.next); }
  // położenie celu na ekranie w pikselach
  screen(t) { const s = this.job?.S[this.job.i], v = this.v.set(...t.p); this.parentOf(t, s).localToWorld(v).project(this.cam); return [(v.x * 0.5 + 0.5) * this.e.W, (0.5 - v.y * 0.5) * this.e.H, v.z < 1]; }

  // numer klucza z tablicy, na który pada spojrzenie; 0 = żaden
  wrenchAt(x, y, z, dx, dy, dz) { if (dx < 0.2) return 0; const t = (RACK.x - x) / dx, py = y + dy * t, pz = z + dz * t; if (Math.abs(py - RACK.y) > 0.6) return 0; let b = 0, bd = 0.3; this.keys?.forEach((o, i) => { o.getWorldPosition(this.v); const d = Math.abs(this.v.z - pz); if (d < bd) { bd = d; b = WRENCHES[i]; } }); return b; }
  // przymiarka kabiny: siedzenie za kierownicą na postoju
  seatCam() {
    const C = this.car, c = this.cam, e = this.e; if (this.pitFor !== C) { this.pit?.dispose(); this.pit = buildCockpit(C, [0.5, 0.5, 0.5], '', e.L.exposure); this.pitFor = C; } if (!this.pit.group.visible) { this.pit.show(true); C.hood.updateMatrix(); }
    const t = performance.now() / 1000, yaw = Math.sin(t * 0.35) * 0.55 - 0.1; c.aspect = e.W / e.H; const o = e.offset; if (o) c.setViewOffset(e.W, e.H, o[0] * e.W, o[1] * e.H, e.W, e.H); else c.clearViewOffset(); c.fov = 62; c.near = 0.03;
    this.v.set(EYE[0], EYE[1] + C.dy, EYE[2] - 0.12); C.chassis.localToWorld(this.v); c.position.copy(this.v); c.lookAt(this.v.x + Math.sin(yaw), this.v.y - 0.34, this.v.z + Math.cos(yaw)); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.pos.copy(c.position); this.pit.update(STILL, 0.016, false); this.pit.hands.shade.cast(this.e.r); this.bay.intensity = 0; this.chain.visible = this.hook.visible = false; this.wasIn = true;
  }
  unseat() { if (!this.wasIn) return; this.wasIn = false; this.cam.near = 0.08; if (this.pitFor === this.car) this.pit.show(false); this.snap = true; }
  frame(dt) {
    if (this.wasIn && !this.sit) this.unseat(); const C = this.car; if (!C) return; const k = (r) => (this.snap ? 1 : 1 - Math.exp(-dt * r)); this.lift += (this.liftT - this.lift) * k(3.2); this.hoodA += (this.hoodT - this.hoodA) * k(4); C.root.position.set(0, this.spec.h + this.lift, 0); this.arms.position.y = this.lift + 0.04; this.under.visible = this.lift < 0.5; C.hood.rotation.x = this.hoodA * C.hoodOpen; if (this.mv) { const m = this.mv; m.t = Math.min(1, m.t + dt / (m.kind === 'engine' ? 1.5 : ['gearbox', 'drive', 'exh'].includes(m.kind) ? 1 : 0.7)); this.lifted(m.o, m.dir > 0 ? ease(m.t) : 1 - ease(m.t), m.kind); if (m.t >= 1) { this.mv = null; m.done(); } } if (this.rev > 0) { this.rev -= dt; C.chassis.rotation.z = Math.sin(this.rev * 60) * 0.0016; } else C.chassis.rotation.z = 0; C.brake(0);
    if (this.walk) { const c = this.cam, e = this.e; this.build1(); c.clearViewOffset(); c.aspect = e.W / e.H; this.walk.frame(dt, c, this.snap); if (!this.walk) return; this.snap = false; this.pos.copy(c.position); c.updateProjectionMatrix(); c.updateMatrixWorld(); for (const o of this.posts) o.visible = true; this.bay.intensity = 0; this.chain.visible = this.hook.visible = false; return; }
    if (this.sit) { this.seatCam(); return; }
    const V = (this.rear && REARV[this.view]) || VIEWS[this.view], port = clamp(1.25 - this.cam.aspect, 0, 0.9), T = this.v.set(...V.t); T.y += this.lift; if (this.view === 'all' && !this.job && !this.hold) this.orbit += dt * 0.1; const P = (this._p ||= new THREE.Vector3()); if (V.orbit) { const R = V.orbit + port * 4 + (this.crane ? 1.4 : 0), a = this.crane ? 0.65 : this.orbit; P.set(Math.sin(a) * Math.min(R, 5), V.y + (this.crane ? 0.7 : 0), Math.cos(a) * Math.min(R, 6)); if (this.crane) T.y += 0.35; } else { P.set(...V.c); P.y += this.lift; P.sub(T).multiplyScalar(1 + port * 0.8).add(T); P.y = Math.max(0.25, P.y); }
    P.x = clamp(P.x, -5.2, 5.2); this.pos.lerp(P, k(3.4)); this.tgt.lerp(T, k(4)); this.snap = false; const c = this.cam, e = this.e; c.aspect = e.W / e.H; c.fov = V.fov + port * (V.orbit ? 32 : V.t[2] < 0.1 && V.t[1] === 0.48 ? 24 : 10) + (V.orbit && c.aspect > 1.2 ? 6 : 0); const o = e.offset; if (o) c.setViewOffset(e.W, e.H, o[0] * e.W, o[1] * e.H, e.W, e.H); else c.clearViewOffset(); c.position.copy(this.pos); c.lookAt(this.tgt); c.updateProjectionMatrix(); c.updateMatrixWorld();
    // słup podnośnika znika, gdy zasłania auto
    const cl = Math.hypot(this.pos.x, this.pos.z) || 1; this.posts.forEach((o, i) => { o.visible = (i ? -1 : 1) * this.pos.x / cl < 0.3; });
    this.bay.position.set(0.5, this.spec.h + this.lift + (this.view === 'under' ? -0.75 : 1.0), this.view === 'under' ? (this.rear ? -0.6 : 0.4) : this.rear ? -1.7 : 1.6); this.bay.intensity = this.view === 'all' ? 0 : 7; this.chain.visible = this.hook.visible = !!this.crane; if (this.crane) { this.eng.getWorldPosition(this.v); const y = this.v.y + 0.38; this.hook.position.set(this.v.x, y, this.v.z); this.chain.position.set(this.v.x, (y + 4.3) / 2, this.v.z); this.chain.scale.y = 4.3 - y; }
  }
}
