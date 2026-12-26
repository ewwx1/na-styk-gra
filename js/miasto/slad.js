// Zielony ślad na jezdni od auta do mety odcinka: jedna wstęga ze strzałkami, rysowana na drodze, także na mostach i pod nimi.
import * as THREE from '../../vendor/three.module.js';
import { DAY, dayG } from '../trasa/look.js';

export const GREEN = '#2fe07a';
const SOFT = 5, COLS = [-1, -0.5, 0, 0.5, 1];

export class Trail {
  constructor(T, path) {
    const n = path.length, at = (i) => path[Math.max(0, Math.min(n - 1, i))], mid = (A, i) => { let s = 0; for (let k = -SOFT; k <= SOFT; k++) s += A[at(i + k)]; return s / (2 * SOFT + 1); }, p = [], u = [], idx = []; this.S = new Float32Array(n);
    for (let i = 1; i < n; i++) this.S[i] = this.S[i - 1] + Math.hypot(T.x[path[i]] - T.x[path[i - 1]], T.z[path[i]] - T.z[path[i - 1]]);
    // ta sama nawierzchnia, po której jedzie auto; próg tuż nad jezdnią odcina pomosty nad głową
    const high = (i, x, z) => { T.layer(T.y[path[i]] + 1.5); return T.heightAt(x, z); };
    for (let i = 0; i < n; i++) { const x = mid(T.x, i), z = mid(T.z, i), dx = mid(T.x, i + 3) - mid(T.x, i - 3), dz = mid(T.z, i + 3) - mid(T.z, i - 3), l = Math.hypot(dx, dz) || 1, half = Math.max(1.5, Math.min(3.3, mid(T.w, i) * 0.8)), b = p.length / 3; for (const s of COLS) { const X = x + (dz / l) * half * s, Z = z - (dx / l) * half * s; p.push(X, high(i, X, Z) + 0.07, Z); u.push(s * half, this.S[i], half); } if (b) for (let k = 0; k < COLS.length - 1; k++) { const a = b - COLS.length + k; idx.push(a, b + k, a + 1, a + 1, b + k, b + k + 1); } }
    T.layer(1e9); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(u, 3)); g.setIndex(idx); this.u = { uC: { value: new THREE.Color(GREEN) }, uS: { value: 0 }, uT: { value: 0 }, uDay: { value: DAY } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, uniforms: this.u, vertexShader: 'attribute vec3 aS; varying vec3 v; void main(){ v=aS; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `${dayG} uniform vec3 uC; uniform float uS,uT; varying vec3 v; void main(){
      float d=v.y-uS; if(d<-7.||d>230.) discard; float a=abs(v.x),e=v.z-a,w=fwidth(v.x)*1.2; // e: metry od brzegu wstęgi
      float q=fract((v.y+a*.9)/9.-uT*.8),ch=smoothstep(0.,.03,q)*(1.-smoothstep(.17,.20,q))*smoothstep(.42,.5,e); ch=mix(ch,.16,smoothstep(50.,120.,d));
      float side=smoothstep(0.,.02+w,e)*(1.-smoothstep(.20,.24+w,e)),k=max(max(ch*.72,side*.92),.12); gl_FragColor=vec4(uC*mix(.8,1.3,max(ch,side))*mix(1.,.26,uDay[0].w),k*smoothstep(-7.,-2.,d)*(1.-smoothstep(150.,230.,d))); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.renderOrder = 5; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.userData.fleet = 1; this.s = null;
  }
  // at: numer punktu trasy przy aucie
  update(at, dt) { const per = (COLS.length - 1) * 6, from = Math.max(0, at - 24); this.mesh.geometry.setDrawRange(from * per, 290 * per); // rysuje się tylko widoczny kawałek
    const s = this.S[Math.min(at, this.S.length - 1)]; this.s = this.s === null || Math.abs(s - this.s) > 12 ? s : this.s + (s - this.s) * Math.min(1, dt * 8); this.u.uS.value = this.s; this.u.uT.value = (this.u.uT.value + dt) % 1000; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
