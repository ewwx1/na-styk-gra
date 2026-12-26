// Widowisko na trasie: race dymne i flesze kibiców, stado ptaków, fajerwerki na mecie, płomień z wydechu.
// Wszystko idzie przez wspólny bufor cząstek; osobną siatką są tylko ptaki, i to jedną dla całego stada.
import * as THREE from '../../vendor/three.module.js';
import { clamp } from '../noise.js';

const RED = [0.9, 0.06, 0.03], ORANGE = [1.0, 0.30, 0.03], WHITE = [0.85, 0.85, 0.82], FIRE = [1.0, 0.42, 0.10], BLUE = [0.25, 0.45, 1.0], ROCKETS = [ORANGE, BLUE, WHITE, [0.95, 0.75, 0.15]];
const rnd = Math.random, BIRDS = 16;

export class Show {
  constructor(T, L, people, dust, uniforms) {
    this.T = T; this.L = L; this.dust = dust; this.people = people; this.t = 0; this.rock = null; this.flash = 0; this.fire = 0;
    // race trzyma co trzecia grupa kibiców, zawsze w innym kolorze niż poprzednia
    const G = new Map(); for (const p of people) if (!G.has(p.g)) G.set(p.g, p); this.flares = [...G.values()].filter((p, i) => i % 3 === 0).map((p, i) => ({ p, c: [RED, ORANGE, WHITE][i % 3], e: 0 }));
    // ptaki siedzą w najgłębszych płatach mgły i zrywają się, gdy nadjeżdża auto
    this.spots = L.rain ? [] : T.mist.map((m) => ({ s: m.s, used: false }));
    const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(BIRDS * 4); for (let i = 0; i < BIRDS * 4; i++) a[i] = rnd(); g.instanceCount = BIRDS;
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.2, -0.46, 0, -0.04, 0, 0, -0.16, 0, 0, 0.2, 0, 0, -0.16, 0.46, 0, -0.04, 0, 0, 0.28, 0.05, 0, -0.1, -0.05, 0, -0.1], 3)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4));
    this.birds = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uB: { value: 0 }, uD: { value: new THREE.Vector2(1, 0) } },
      vertexShader: `attribute vec4 aR; uniform float uB; uniform vec2 uD; varying vec3 vFogP; void main(){ float t=max(0.,uB-aR.w*.5), sp=5.+aR.x*4.; vec2 d=normalize(uD+(aR.yz-.5)*1.1); vec3 q=position*(.8+aR.y*.4); float f=sin(t*(17.+aR.z*6.)+aR.x*6.); q.y+=abs(position.x)*f*.95; vec3 w=vec3(q.x*d.y+q.z*d.x,q.y,-q.x*d.x+q.z*d.y); w.xz+=(aR.xz-.5)*9.+d*sp*t; w.y+=.15+t*(2.6+aR.y*1.8)-t*t*.10; vec4 m=modelViewMatrix*vec4(w,1.); vFogP=m.xyz; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `#define USE_FOG\n${THREE.ShaderChunk.fog_pars_fragment}\nvoid main(){ gl_FragColor=vec4(airLight(vec3(${L.night ? '.004,.005,.007' : '.018,.017,.018'}),vFogP),1.); }` }));
    this.birds.frustumCulled = false; this.birds.visible = false; this.birds.name = 'ptaki';
  }
  reset() { for (const s of this.spots) s.used = false; this.birds.visible = false; this.rock = null; }
  finish() { this.rock = { t: 0, n: 0 }; }
  update(dt, C, on, cam) {
    const D = this.dust, L = this.L, T = this.T;
    for (const f of this.flares) {
      const dx = f.p.x - C.p[0], dz = f.p.z - C.p[2]; if (dx * dx + dz * dz > 110 * 110) continue; f.e += dt * 9;
      while (f.e > 1) { f.e -= 1; const y = f.p.y + 2; D.add(f.p.x, y, f.p.z, 0.8 + rnd() * 0.7, 0.9 + rnd() * 0.7, (rnd() - 0.5) * 0.8, 0.22, 1.3, 2.6, 0.5, f.c); D.add(f.p.x + (rnd() - 0.5) * 0.06, y, f.p.z + (rnd() - 0.5) * 0.06, 0, 0.4, 0, 0.17 + rnd() * 0.1, 0, 0.2, 1, f.c, 2); }
    }
    // flesze aparatów, tylko gdy jest dość ciemno, żeby były widoczne
    if (on && (L.night || L.rain || L.sun[1] < 0.35) && (this.flash -= dt) < 0) { this.flash = 0.12 + rnd() * 0.5; for (let i = 0; i < 12; i++) { const p = this.people[Math.floor(rnd() * this.people.length)]; if (p && Math.hypot(p.x - C.p[0], p.z - C.p[2]) < 55) { D.add(p.x, p.y + 1.55, p.z, 0, 0, 0, 0.42, 0, 0.13, 1, WHITE, 2); break; } } }
    if (this.birds.visible) { const u = this.birds.material.uniforms.uB; if ((u.value += dt) > 7) this.birds.visible = false; }
    else if (on) for (const s of this.spots) if (!s.used && s.s - C.s > 12 && s.s - C.s < 14 + C.speed * 1.1) {
      s.used = true; const p = T.pointAt(s.s, 0, {}); this.birds.position.set(p.x, p.y, p.z); const h = p.h + (rnd() < 0.5 ? 0.7 : -0.7); this.birds.material.uniforms.uD.value.set(Math.sin(h), Math.cos(h)); this.birds.material.uniforms.uB.value = 0; this.birds.visible = true; break;
    }
    if (T.desert) this.whirl(dt, C);
    if (this.rock) this.rockets(dt, cam);
  }
  // wir pyłowy: jeden na raz, z boku drogi przed autem, sunie z wiatrem i zostaje w tyle
  whirl(dt, C) {
    let w = this.wh; const T = this.T; if (!w || w.s < C.s - 60) { const s = C.s + 260 + rnd() * 380; if (s > T.finishS) return; const p = T.pointAt(s, (rnd() < 0.5 ? -1 : 1) * (24 + rnd() * 22), {}); w = this.wh = { s, x: p.x, z: p.z, e: 0, a: 0, h: 9 + rnd() * 9 }; }
    if (Math.hypot(w.x - C.p[0], w.z - C.p[2]) > 330) return; w.x += dt * 1.6; w.z += dt * 0.7; w.a += dt * 5; w.e += dt * 34; const y0 = T.heightAt(w.x, w.z), c = (this.sand ||= [0.62, 0.42, 0.24]);
    while (w.e > 1) { w.e -= 1; const t = rnd(), y = t * w.h, r = 0.5 + t * t * 2.6, a = w.a + rnd() * 6.283, v = 5 + t * 4; this.dust.add(w.x + Math.cos(a) * r + Math.sin(w.a * 0.3 + t * 3) * t, y0 + y + 0.1, w.z + Math.sin(a) * r, -Math.sin(a) * v, 2.2, Math.cos(a) * v, 0.7 + t * 0.9, 0.9, 1.5, 0.34, c); }
  }
  // dziewięć wystrzałów przez cztery sekundy, zawsze nad kadrem, bo po mecie kamera krąży wokół auta
  rockets(dt, cam) {
    const R = this.rock; R.t += dt; if (R.n >= 9) { this.rock = null; return; } if (R.t < 0.15 + R.n * 0.45) return;
    const M = cam.matrixWorld.elements, l = Math.hypot(M[8], M[10]) || 1, fx = -M[8] / l, fz = -M[10] / l, far = 34 + rnd() * 10, off = (R.n % 2 ? 1 : -1) * (4 + rnd() * 12), c = ROCKETS[R.n % 4], x = M[12] + fx * far - fz * off, z = M[14] + fz * far + fx * off, y = M[13] + 9 + rnd() * 6; R.n++;
    for (let i = 0; i < 46; i++) { const a = rnd() * 6.283, b = Math.acos(rnd() * 2 - 1), v = 7.5 + rnd() * 1.5; this.dust.add(x, y, z, Math.cos(a) * Math.sin(b) * v, Math.cos(b) * v, Math.sin(a) * Math.sin(b) * v, 0.42, 0, 1.0 + rnd() * 0.7, 1, c, 2, 4.5); }
    return true;
  }
  // płomień z wydechu; power 0..1
  flame(dt, C, power) {
    this.fire += dt * 70 * power; const R = C.R, b = -C.spec.L * 0.5 - 0.06; while (this.fire > 1) { this.fire -= 1; const x = -0.42, y = -0.30, k = rnd(), at = (i) => C.p[i] + R[i * 3] * x + R[i * 3 + 1] * y + R[i * 3 + 2] * (b - k * 0.35);
      this.dust.add(at(0), at(1), at(2), C.v[0] * 0.97 - R[2] * 4, C.v[1] * 0.9 + 0.3, C.v[2] * 0.97 - R[8] * 4, (0.10 + 0.07 * rnd()) * (1.3 - k), 0, 0.07 + rnd() * 0.05, clamp(power, 0.3, 1), k < 0.35 ? BLUE : FIRE, 2); }
  }
}
