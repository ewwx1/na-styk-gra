// Odbicia w lodzie i w brodach: świat rysowany drugi raz spod tafli, w ćwiartce szerokości i tylko wtedy, gdy woda albo lód są blisko przed autem.
// Do odbicia trafia niebo, las i auta. Grunt, trawa i rekwizyty są pominięte, bo w tafli widać głównie to, co stoi wysoko.
import * as THREE from '../../vendor/three.module.js';

const LAYER = 1, NEAR = 90, BACK = 25;
export class Mirror {
  constructor(uniforms) {
    this.u = uniforms; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(LAYER); this.marked = new WeakSet();
    this.v = new THREE.Vector3(); this.up = new THREE.Vector3(); this.at = new THREE.Vector3(); this.k = 0;
    uniforms.uRefl = { value: this.rt.texture }; uniforms.uReflM = { value: new THREE.Matrix4() }; uniforms.uReflK = { value: 0 };
  }
  // wysokość tafli przed autem albo null
  level(T, s) {
    const q0 = Math.max(0, Math.round(s) - BACK), q1 = Math.min(T.n - 1, Math.round(s) + NEAR);
    for (let q = q0; q <= q1; q++) { if (T.surf[q] === 2) { let e = q; while (e < T.n - 1 && T.surf[e + 1] === 2) e++; return T.y[(q + e) >> 1] + 0.15; } if (T.surf[q] === 1) return T.y[Math.max(q, Math.min(e1(T, q), Math.round(s) + 6))]; }
    return null;
  }
  render(renderer, scene, cam, T, s, objects, w, h) {
    const y = T && this.level(T, s), u = this.u; if (y === null || y === undefined || cam.position.y <= y + 0.1) { u.uReflK.value = 0; this.k = 0; return false; }
    // nowe obiekty (auta rywali, kafle lasu) dostają warstwę przy pierwszym spotkaniu
    for (const root of objects) root?.traverse((o) => { if (!this.marked.has(o)) { o.layers.enable(LAYER); this.marked.add(o); } });
    for (const o of scene.children) if (o.isLight) o.layers.enable(LAYER);
    const W = Math.max(8, Math.round(w / 4)), H = Math.max(8, Math.round(h / 4)); if (this.rt.width !== W || this.rt.height !== H) this.rt.setSize(W, H);
    const c = this.cam, flip = (v) => { v.y = 2 * y - v.y; return v; };
    c.position.setFromMatrixPosition(cam.matrixWorld); this.at.set(0, 0, -1).applyQuaternion(cam.quaternion).add(c.position); this.up.set(0, 1, 0).applyQuaternion(cam.quaternion); this.up.y = -this.up.y;
    flip(c.position); c.up.copy(this.up); c.lookAt(flip(this.at)); c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    // macierz z punktu świata na miejsce w obrazie odbicia
    u.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; u.uReflK.value = 0; renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = auto;
    this.k = Math.min(1, this.k + 0.08); u.uReflK.value = this.k; return true;
  }
  dispose() { this.rt.dispose(); }
}
// koniec odcinka lodu, który zaczyna się w q
const e1 = (T, q) => { while (q < T.n - 1 && T.surf[q + 1] === 1) q++; return q; };
