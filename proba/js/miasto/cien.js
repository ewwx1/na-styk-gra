// Daleki cień miasta idzie za słońcem. Tekstura cieni ma 4096 na 4096 punktów, więc nie powstaje naraz: co klatkę dorysowuje się mały kawałek
// do drugiej, niewidocznej kopii, a gdy ta jest gotowa, obie zamieniają się miejscami.
import * as THREE from '../../vendor/three.module.js';
import { sunRay } from '../trasa/forest.js';

const TREES = 24, HOUSES = 40, WAIT = 0.012; // na ile kawałków dzielą się drzewa i budynki; o ile musi przesunąć się słońce, żeby zacząć od nowa
export class Shade {
  constructor(r, forest, city, uniforms, L) {
    this.r = r; this.u = uniforms.uFarSh; this.L = L; this.front = forest.rtS; this.rt = forest.rtS.clone(); this.at = [...L.sun]; this.i = -1; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new THREE.Scene();
    const F = forest.shade, k = Math.ceil(F.n / TREES), part = (a, w, i) => new THREE.InstancedBufferAttribute(a.subarray(i * k * w, Math.min(F.n, (i + 1) * k) * w), w); this.mats = [F.m, city.m]; this.geo = [];
    const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; this.sc.add(o); this.geo.push(g); return o; };
    this.trees = []; for (let i = 0; i * k < F.n; i++) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', F.g.attributes.position); g.setIndex(F.g.index); g.setAttribute('aP', part(F.a, 4, i)); g.setAttribute('aQ', part(F.b, 2, i)); g.instanceCount = Math.min(k, F.n - i * k); this.trees.push(mesh(g, F.m)); }
    this.city = mesh(city.g, city.m); this.n = city.n; this.k = Math.ceil(city.n / 3 / HOUSES) * 3; F.g.dispose(); this.paint(true, null); // pierwsze użycie zakłada teksturę razem z miejscem na pomniejszone kopie
  }
  paint(clear, o) {
    const r = this.r, c = r.getClearColor(this.c0 ||= new THREE.Color()), a = r.getClearAlpha(), ac = r.autoClear, sh = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt);
    if (clear) { r.setClearColor(0xffffff, 1); r.clear(); r.setClearColor(c, a); } if (o) { o.visible = true; r.render(this.sc, this.cam); o.visible = false; } r.setRenderTarget(null); r.autoClear = ac; r.shadowMap.autoUpdate = sh;
  }
  step() {
    const S = this.L.sun, end = this.trees.length + HOUSES;
    if (this.i < 0) { if (Math.hypot(S[0] - this.at[0], S[1] - this.at[1], S[2] - this.at[2]) < WAIT) return; this.at = [...S]; for (const m of this.mats) sunRay(S, m.uniforms.uS.value); this.i = 0; }
    const i = this.i++, j = i - this.trees.length, last = this.i === end; this.rt.texture.generateMipmaps = last; if (j >= 0) this.city.geometry.setDrawRange(j * this.k, Math.max(0, Math.min(this.k, this.n - j * this.k)));
    this.paint(i === 0, j < 0 ? this.trees[i] : this.city); if (!last) return; [this.front, this.rt] = [this.rt, this.front]; this.u.value = this.front.texture; this.i = -1;
  }
  dispose() { this.front.dispose(); this.rt.dispose(); for (const g of this.geo) g.dispose(); for (const m of this.mats) m.dispose(); }
}
