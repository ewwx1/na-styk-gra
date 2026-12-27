// Occlusion culling w mieście: kawałek zabudowy, którego prostopadłościan cały chowa się za tym, co już narysowane, nie jest rysowany.
// O widoczność pyta się kartę graficzną, a odpowiedź przychodzi po klatce albo dwóch, więc chowa dopiero trzecia z rzędu odpowiedź „nie widać”,
// a jedna „widać” od razu przywraca. Cienie liczone są osobno i zostają.
import * as THREE from '../../vendor/three.module.js';

const BIG = 2000, GROW = 3, CLOSE = 30, WAIT = 3;
export class Occlusion {
  constructor(renderer, meshes) {
    const gl = this.gl = renderer.getContext(); this.r = renderer; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.frustum = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.eye = new THREE.Vector3(); this.list = []; this.hidden = 0;
    const geo = this.geo = new THREE.BoxGeometry(1, 1, 1), mat = this.mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    for (const m of meshes) {
      const g = m.geometry; if ((g.index ? g.index.count : g.attributes.position.count) < BIG * 3) continue;
      g.computeBoundingBox(); const box = g.boundingBox.clone().expandByScalar(GROW), e = { m, box, q: null, zeros: 0, off: false, keep: 0 };
      const probe = e.probe = new THREE.Mesh(geo, mat); box.getCenter(probe.position); box.getSize(probe.scale); probe.updateMatrix(); probe.matrixWorld.copy(probe.matrix); probe.matrixAutoUpdate = probe.matrixWorldAutoUpdate = false; probe.frustumCulled = false; this.scene.add(probe);
      probe.onBeforeRender = () => { e.q = gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, e.q); };
      probe.onAfterRender = () => gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
      // tylko przebieg obrazu: mapa cieni woła inne funkcje, więc schowany dom dalej rzuca cień
      m.onBeforeRender = () => { if (e.off) { e.keep = g.drawRange.count; g.drawRange.count = 0; e.cut = true; } };
      m.onAfterRender = () => { if (e.cut) { g.drawRange.count = e.keep; e.cut = false; } };
      this.list.push(e);
    }
  }
  show(e) { e.off = false; e.zeros = 0; }
  reset() { for (const e of this.list) this.show(e); this.hidden = 0; }
  // wołane zaraz po narysowaniu świata, gdy w buforze głębi jest cała klatka
  test(cam) {
    const gl = this.gl; this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.eye.setFromMatrixPosition(cam.matrixWorld);
    let hid = 0, ask = 0;
    for (const e of this.list) {
      if (e.q && gl.getQueryParameter(e.q, gl.QUERY_RESULT_AVAILABLE)) { if (gl.getQueryParameter(e.q, gl.QUERY_RESULT)) this.show(e); else if (++e.zeros >= WAIT) e.off = true; gl.deleteQuery(e.q); e.q = null; }
      // poza kadrem i tuż przy aucie nie ma o co pytać; po powrocie w kadr kawałek jest rysowany od razu
      const out = !e.m.visible || !this.frustum.intersectsBox(e.box) || e.box.distanceToPoint(this.eye) < CLOSE;
      if (out) this.show(e); e.probe.visible = !out && !e.q; if (e.probe.visible) ask++; if (e.off) hid++;
    }
    this.hidden = hid; if (!ask) return;
    const auto = this.r.autoClear; this.r.autoClear = false; this.r.render(this.scene, cam); this.r.autoClear = auto;
  }
  dispose() { for (const e of this.list) { if (e.q) this.gl.deleteQuery(e.q); e.m.onBeforeRender = e.m.onAfterRender = () => {}; } this.geo.dispose(); this.mat.dispose(); this.list = []; }
}
