// Postać trybu fabularnego z plików tools/postacie.mjs: siatka ze szkieletem, ruchy z przenikaniem, mimika i usta.
import * as THREE from '../../vendor/three.module.js';
const BASE = new URL('../../fabula/', import.meta.url);
const get = async (name, how) => { const r = await fetch(new URL(name, BASE)); if (!r.ok) throw new Error(`Brak pliku ${name}`); return r[how](); };
const VIS = ['00_Sil', '01_PP', '02_FF', '03_TH', '04_DD', '05_KK', '06_CH', '07_SS', '08_nn', '09_RR', '10_aa', '11_E', '12_I', '13_O', '14_U'];
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3();

// wagi są zapisane w bajtach; suma musi dać dokładnie 1, bo ułamek procenta przesuwa wierzchołek twarzy o centymetr
const weights = (b) => { const w = new Float32Array(b.length); for (let i = 0; i < b.length; i += 4) { const s = b[i] + b[i + 1] + b[i + 2] + b[i + 3] || 1; for (let c = 0; c < 4; c++) w[i + c] = b[i + c] / s; } return w; };

export async function loadActor(who) {
  const meta = await get(who + '.json', 'json'), bin = await get(who + '.bin', 'arrayBuffer'), TL = new THREE.TextureLoader();
  const view = (T, [at, len]) => new T(bin, at, len);
  const load = async (n, srgb) => { const t = await TL.loadAsync(new URL(n, BASE).href); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const mats = {};
  for (const [name, t] of Object.entries(meta.tex)) {
    const hair = /opacity/.test(name), m = new THREE.MeshStandardMaterial({ map: t.color ? await load(t.color, true) : null, normalMap: t.normal ? await load(t.normal) : null, roughness: /head/.test(name) ? 0.7 : 0.86, metalness: 0, envMapIntensity: 0.7 });
    if (hair) { m.transparent = true; m.alphaTest = 0.08; m.side = THREE.DoubleSide; } m.name = name; mats[name] = m;
  }
  const bones = meta.bones.map((b) => { const o = new THREE.Bone(); o.name = b.n; o.position.fromArray(b.t); o.quaternion.fromArray(b.q); o.scale.fromArray(b.s); return o; });
  const rig = new THREE.Group(); rig.position.fromArray(meta.root.t); rig.quaternion.fromArray(meta.root.q); rig.scale.fromArray(meta.root.s);
  meta.bones.forEach((b, i) => (b.p < 0 ? rig : bones[b.p]).add(bones[i]));
  const model = new THREE.Group(); model.scale.setScalar(0.01); model.add(rig); const root = new THREE.Group(); root.add(model); root.updateMatrixWorld(true);
  const meshes = [];
  for (const p of meta.parts) {
    const g = new THREE.BufferGeometry(), sw = view(Uint8Array, p.sw), nor = view(Int8Array, p.nor);
    g.setAttribute('position', new THREE.BufferAttribute(view(Float32Array, p.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: nor.length / 4 * 3 }, (_, i) => nor[(i / 3 | 0) * 4 + i % 3] / 127), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(view(Float32Array, p.uv), 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(view(Uint8Array, p.si)), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weights(sw), 4));
    g.setIndex(new THREE.BufferAttribute(view(Uint16Array, p.index), 1));
    const dict = {};
    if (p.morphs.length) {
      g.morphTargetsRelative = true;
      g.morphAttributes.position = p.morphs.map((m, k) => { const out = new Float32Array(g.attributes.position.count * 3), idx = view(Uint16Array, m.i), d = view(Int16Array, m.d); idx.forEach((v, i) => { for (let c = 0; c < 3; c++) out[v * 3 + c] = d[i * 3 + c] * m.k; }); dict[m.n] = k; const a = new THREE.BufferAttribute(out, 3); a.name = m.n; return a; });
    }
    const mesh = new THREE.SkinnedMesh(g, mats[p.mat]); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    const inv = bones.map(() => new THREE.Matrix4()); for (const [i, m] of p.inv) inv[i].fromArray(m);
    model.add(mesh); mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4().fromArray(p.bind));
    mesh.dict = dict; meshes.push(mesh);
  }
  // ruchy nagrano na innej twarzy: jej kości (powieki, usta, policzki, oczy) zostają w spoczynku tej postaci, mimikę robią morfy
  const face = new Set(); bones.find((b) => /Head$/.test(b.name)).traverse((b) => face.add(b)); face.delete(bones.find((b) => /Head$/.test(b.name)));
  const own = (n) => { const b = bones.find((b) => b.name === n); return face.has(b) ? null : b; };
  const moves = {};
  for (const [id, m] of Object.entries(meta.moves)) moves[id] = { fps: m.fps, n: m.frames, rot: m.rot.map(own), mv: m.mv.map((n) => bones.find((b) => b.name === n)), q: view(Int16Array, m.q), p: view(Float32Array, m.p) };
  return new Actor(root, model, bones, meshes, moves);
}

class Actor {
  constructor(root, model, bones, meshes, moves) {
    Object.assign(this, { root, model, bones, meshes, moves, move: null, was: null, fade: 1, t: 0, wt: 0, seed: Math.random() * 9, mood: {}, mouth: null, open: 0 });
    this.rest = bones.map((b) => b.quaternion.clone()); this.restP = bones.map((b) => b.position.clone());
    this.bone = (re) => bones.find((b) => re.test(b.name));
    // osie głowy i prawej dłoni w spoczynku, żeby ustawiać je względem świata, a nie osi kości
    const at = (n) => this.bone(n).getWorldPosition(new THREE.Vector3()), H = this.bone(/Head$/), h = this.bone(/R.?Hand$/); root.updateMatrixWorld(true); this.headQ = H.getWorldQuaternion(new THREE.Quaternion()).invert();
    const F = at(/R_Finger2$/).sub(at(/R.?Hand$/)).normalize(), P = at(/R_Finger4$/).sub(at(/R_Finger1$/)); P.addScaledVector(F, -P.dot(F)).normalize(); this.handQ = h.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(frame(F, P));
  }
  // nowy ruch przenika z poprzednim przez 0,45 s
  play(id, at = 0, speed = 1) { if (this.move?.id === id) { this.speed = speed; return; } this.was = this.move; this.wt = this.t; this.wspeed = this.speed; this.move = { ...this.moves[id], id }; this.t = at; this.speed = speed; this.fade = this.was ? 0 : 1; }
  sample(m, t, w) {
    const len = m.n - 1, f = ((t * m.fps) % len + len) % len, i = f | 0, k = f - i;
    m.rot.forEach((b, j) => { if (!b) return; const o = (j * m.n + i) * 4; qa.fromArray([m.q[o], m.q[o + 1], m.q[o + 2], m.q[o + 3]]).normalize(); qb.fromArray([m.q[o + 4], m.q[o + 5], m.q[o + 6], m.q[o + 7]]).normalize(); qa.slerp(qb, k); if (w >= 1) b.quaternion.copy(qa); else b.quaternion.slerp(qa, w); });
    m.mv.forEach((b, j) => { if (!b) return; const o = (j * m.n + i) * 3; va.set(m.p[o], m.p[o + 1], m.p[o + 2]); vb.set(m.p[o + 3], m.p[o + 4], m.p[o + 5]); va.lerp(vb, k); if (w >= 1) b.position.copy(va); else b.position.lerp(va, w); });
  }
  update(dt) {
    if (!this.move) return; this.t += dt * this.speed; if (this.was) this.wt += dt * this.wspeed;
    this.fade = Math.min(1, this.fade + dt / 0.45);
    if (this.fade < 1 && this.was) { this.sample(this.was, this.wt, 1); const x = this.fade; this.sample(this.move, this.t, x * x * (3 - 2 * x)); } else { this.was = null; this.sample(this.move, this.t, 1); }
    this.face(dt);
  }
  face(dt) {
    this.clock = (this.clock || this.seed) + dt; const blink = this.clock % 3.4 < 0.12 ? 1 : 0, k = Math.min(1, dt * 22), v = this.mouth, w = this.open;
    for (const o of this.meshes) {
      const d = o.dict, I = o.morphTargetInfluences; if (!I) continue;
      const set = (n, x) => { const i = d[n]; if (i !== undefined) I[i] += (x - I[i]) * k; };
      for (const s of VIS) set('AA_VI_' + s, v && s.endsWith('_' + v) ? w : 0);
      set('AK_25_JawOpen', v && /aa|E|O/.test(v) ? w * 0.22 : 0);
      for (const [n, x] of [['AK_09_EyeBlinkLeft', blink], ['AK_10_EyeBlinkRight', blink]]) { const i = d[n]; if (i !== undefined) I[i] = x; }
      const M = this.mood; set('AK_01_BrowDownLeft', M.frown || 0); set('AK_02_BrowDownRight', M.frown || 0); set('AK_03_BrowInnerUp', M.worry || 0); set('AK_44_MouthSmileLeft', M.smile || 0); set('AK_45_MouthSmileRight', M.smile || 0);
    }
  }
  // stoi stopami na ziemi i biodrami w miejscu, w którym go postawiono
  ground() {
    this.model.position.set(0, 0, 0); this.root.updateMatrixWorld(true); let lo = 1e9; const hip = new THREE.Vector3(), p = new THREE.Vector3();
    for (const b of this.bones) { b.getWorldPosition(p); if (/Toe0$|Foot$/.test(b.name)) lo = Math.min(lo, p.y - (/Toe0$/.test(b.name) ? 0.02 : 0.09)); if (/Pelvis$/.test(b.name)) hip.copy(p); }
    this.root.worldToLocal(hip); this.model.position.set(-hip.x, this.root.position.y - lo, -hip.z);
  }
  head(out = new THREE.Vector3()) { this.root.updateMatrixWorld(true); return this.bone(/Head$/).getWorldPosition(out).add(va.set(0, 0.07, 0)); }
  // osie głowy: prawo, góra, przód (razem z ruchem szyi)
  headAxes() { this.root.updateMatrixWorld(true); const b = this.bone(/Head$/), q = b.getWorldQuaternion(new THREE.Quaternion()).multiply(this.headQ), d = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(q); return { at: b.getWorldPosition(new THREE.Vector3()), r: d(-1, 0, 0), u: d(0, 1, 0), f: d(0, 0, 1) }; }
  // prawa dłoń: palce w stronę F, od palca wskazującego do małego w stronę P, potem zgięcie stawów [nasada, środek, koniec] w radianach
  palm(F, P, curl, thumb = 0, w = 1) {
    const h = this.bone(/R.?Hand$/), set = (b, wq, k) => { const pq = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); b.quaternion.slerp(pq.multiply(wq), k); b.updateWorldMatrix(false, true); };
    F = F.clone().normalize(); P = P.clone().addScaledVector(F, -P.dot(F)).normalize(); h.updateWorldMatrix(true, true); set(h, frame(F, P).multiply(this.handQ.clone().invert()), w); const ax = P.clone().negate(), turn = new THREE.Quaternion();
    for (const n of [1, 2, 3, 4]) ['', 1, 2].forEach((j, i) => { const b = this.bone(new RegExp(`R_Finger${n}${j}$`)); b.quaternion.copy(this.rest[this.bones.indexOf(b)]); b.updateWorldMatrix(true, true); set(b, b.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn.setFromAxisAngle(ax, curl[i])), w); });
    for (const j of ['', 1, 2]) { const b = this.bone(new RegExp(`R_Finger0${j}$`)); b.quaternion.copy(this.rest[this.bones.indexOf(b)]); b.updateWorldMatrix(true, true); set(b, b.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn.setFromAxisAngle(F, j ? thumb * 0.6 : thumb)), w); }
  }
  // najniższy punkt skóry prawej dłoni w świecie; liczony z siatki, bo staw leży centymetr pod skórą
  handLow(out = new THREE.Vector3()) {
    this.skin ||= this.meshes.flatMap((m) => { const ids = new Set(m.skeleton.bones.flatMap((b, i) => (/R_(Finger|Hand)/.test(b.name) ? [i] : []))), I = m.geometry.attributes.skinIndex, W = m.geometry.attributes.skinWeight, L = []; for (let i = 0; i < I.count; i++) { let w = 0; for (let c = 0; c < 4; c++) if (ids.has(I.getComponent(i, c))) w += W.getComponent(i, c); if (w > 0.6) L.push(i); } return L.length ? [[m, L]] : []; });
    this.root.updateMatrixWorld(true); out.y = 1e9; for (const [m, L] of this.skin) { m.skeleton.update(); for (const i of L) { m.applyBoneTransform(i, va.fromBufferAttribute(m.geometry.attributes.position, i)); m.localToWorld(va); if (va.y < out.y) out.copy(va); } } return out;
  }
  // pochylenie tułowia o kąt wokół osi świata
  lean(axis, angle) { const b = this.bone(/Spine1?$/); b.updateWorldMatrix(true, false); const pq = b.parent.getWorldQuaternion(new THREE.Quaternion()), wq = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(qa.setFromAxisAngle(axis, angle)); b.quaternion.copy(pq.invert().multiply(wq)); b.updateWorldMatrix(false, true); }
  // prawa ręka sięga do punktu (np. dachu), łokieć w stronę `pole`; `w` to siła
  reach(target, pole, w = 1, arm = 'R') {
    const part = (n) => this.bone(new RegExp(`${arm}.?${n}$`)), u = part('UpperArm'), f = part('Forearm'), h = part('Hand'); if (!u || !f || !h || w <= 0) return;
    this.root.updateMatrixWorld(true); const s = u.getWorldPosition(new THREE.Vector3()), l1 = f.getWorldPosition(new THREE.Vector3()).distanceTo(s), l2 = h.getWorldPosition(new THREE.Vector3()).distanceTo(f.getWorldPosition(new THREE.Vector3()));
    const to = target.clone().sub(s), d = Math.min(to.length(), (l1 + l2) * 0.995); to.normalize();
    const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))), side = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
    const elbow = s.clone().addScaledVector(to, Math.cos(a) * l1).addScaledVector(side, Math.sin(a) * l1);
    aim(u, f, elbow, w); aim(f, h, s.clone().addScaledVector(to, d), w);
  }
}
function frame(F, P) { return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, P, new THREE.Vector3().crossVectors(F, P))); }
export function aim(b, child, target, w) {
  b.updateWorldMatrix(true, true); const o = b.getWorldPosition(new THREE.Vector3()), c = child.getWorldPosition(new THREE.Vector3());
  const q = new THREE.Quaternion().setFromUnitVectors(c.sub(o).normalize(), target.clone().sub(o).normalize()), wq = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(q), pq = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  b.quaternion.slerp(pq.multiply(wq), w); b.updateWorldMatrix(false, true);
}
