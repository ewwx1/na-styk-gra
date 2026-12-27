// Kurz, śnieg, kamyki, krople, ślady opon, padający śnieg / pyłki.
import * as THREE from '../../vendor/three.module.js';
import { getNoise } from '../trasa/look.js';

export class Dust {
  constructor(L, max = 900) {
    this.max = max; this.n = 0; this.i = 0; this.d = [];
    for (let i = 0; i < max; i++) this.d.push({ t: 1, l: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, s: 0, g: 0, r: 0, a: 0, k: 0, c: [1, 1, 1], gr: 0 });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.e = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    for (const [k, v] of [['aP', this.a], ['aQ', this.b], ['aC', this.c], ['aG', this.e]]) { v.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, v); }
    const sun = new THREE.Vector3(...L.sun), F = THREE.ShaderChunk.fog_pars_fragment;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uN: { value: getNoise() }, uSun: { value: sun }, uSC: { value: new THREE.Vector3(...L.sunRGB).multiplyScalar(0.2) }, uAm: { value: new THREE.Vector3(...L.ambTop).multiplyScalar(1.25) } },
      vertexShader: `attribute vec4 aP,aQ; attribute vec3 aC; attribute float aG; varying float hg; varying vec2 v; varying vec4 q; varying vec3 c; varying float dz; varying vec3 sv; varying vec3 vFogP; uniform vec3 uSun;
        void main(){ v=position.xy; q=aQ; c=aC; float s=sin(aQ.y),k=cos(aQ.y); vec2 r=vec2(v.x*k-v.y*s,v.x*s+v.y*k); vec4 p=viewMatrix*vec4(aP.xyz,1.); p.xy+=r*aP.w; hg=(aP.y+dot(vec3(viewMatrix[1][0],viewMatrix[1][1],0.),vec3(r*aP.w,0.))-aG)/(aP.w*.75+.05); dz=-p.z; vFogP=p.xyz; v=r; sv=(viewMatrix*vec4(uSun,0.)).xyz; gl_Position=projectionMatrix*p; }`,
      fragmentShader: `#define USE_FOG
        uniform sampler2D uN; uniform vec3 uSC,uAm,uSun; varying vec2 v; varying vec4 q; varying vec3 c; varying float dz; varying float hg; varying vec3 sv;
${F}

        void main(){ float r=length(v); float a; vec3 col; if(q.z>1.5){ a=smoothstep(1.,.0,r)*q.x; a*=a; col=c*6.; } else if(q.z>.5){ float an=atan(v.y,v.x); a=step(r,.62+.16*sin(an*3.+q.w*9.)+.10*sin(an*5.+q.w*23.))*min(1.,q.x*2.); col=c*.55*(uSC*(.35+.65*smoothstep(-.5,.6,v.y))+uAm); }
          else { float n=texture2D(uN,v*.16+q.w).r*.6+texture2D(uN,v*.42+q.w*1.7).g*.4; a=smoothstep(1.,.05,r+(n-.5)*1.1); a*=a*q.x; vec3 nn=vec3(v+(n-.5)*.8,sqrt(max(0.,1.-min(1.,r*r)))); float l=dot(normalize(nn),normalize(sv))*.5+.5; vec3 w=normalize((vec4(vFogP,0.)*viewMatrix).xyz); float fs=pow(max(0.,dot(w,uSun)),6.)*1.6; col=c*(uAm+uSC*(l*.8+.15+fs)*(.75+.5*n)); }
          if(q.z<.5) a*=smoothstep(0.,1.,hg); a*=smoothstep(1.4,6.2,dz); col=airLight(col,vFogP); if(a<.004) discard; gl_FragColor=vec4(col,a); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.g = g;
  }
  add(x, y, z, vx, vy, vz, size, grow, life, alpha, c, kind = 0, grav = 0) {
    const p = this.d[this.i]; this.i = (this.i + 1) % this.max; p.t = 0; p.l = life; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.s = size; p.g = grow; p.a = alpha; p.c = c; p.k = kind; p.gr = grav; p.r = Math.random() * 6.28; p.w = (Math.random() - 0.5) * 1.2; p.o = Math.random(); p.e = y - 0.1;
  }
  update(dt) {
    let n = 0; const A = this.a.array, B = this.b.array, C = this.c.array;
    for (let j = 0; j < this.max; j++) {
      const p = this.d[(this.i + j) % this.max]; if (p.t >= p.l) continue; p.t += dt; const u = p.t / p.l; if (u >= 1) continue;
      const k = Math.exp(-dt * (p.k ? 0.2 : 1.9)); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.gr * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.w * dt; p.s += p.g * dt * (1 - u * 0.6);
      A[n * 4] = p.x; A[n * 4 + 1] = p.y; A[n * 4 + 2] = p.z; A[n * 4 + 3] = p.s; B[n * 4] = p.a * Math.min(1, u * 9) * (1 - u) * (1 - u * 0.3); B[n * 4 + 1] = p.r; B[n * 4 + 2] = p.k; B[n * 4 + 3] = p.o; C[n * 3] = p.c[0]; C[n * 3 + 1] = p.c[1]; C[n * 3 + 2] = p.c[2]; this.e.array[n] = p.e; n++;
    }
    this.g.instanceCount = n; this.n = n; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = this.e.needsUpdate = true; this.mesh.visible = n > 0;
  }
  clear() { for (const p of this.d) p.t = p.l; }
}

// ślady: pierścieniowy bufor czworokątów
export class Tracks {
  constructor(T, L, max = 2400) {
    this.T = T; this.max = max; this.i = 0; this.last = [null, null, null, null]; const g = new THREE.BufferGeometry();
    this.p = new THREE.BufferAttribute(new Float32Array(max * 12), 3); this.al = new THREE.BufferAttribute(new Float32Array(max * 16), 4); const idx = new Uint32Array(max * 6); for (let i = 0; i < max; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    g.setAttribute('position', this.p); g.setAttribute('aA', this.al);
    // głębokość koleiny: w śniegu i piasku wyraźna, na szutrze ledwie zaznaczona
    const soft = T.winter ? 1 : T.desert ? 0.8 : 0.4, sl = Math.hypot(L.sun[0], L.sun[2]) || 1; this.sx = L.sun[0] / sl; this.sz = L.sun[2] / sl; g.setIndex(new THREE.BufferAttribute(idx, 1)); this.g = g;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { uC: { value: new THREE.Vector3(...(T.winter ? [0.62, 0.64, 0.70] : [0.52, 0.48, 0.44])) }, uC2: { value: new THREE.Vector3(1.25, 1.2, 1.15) }, uDeep: { value: soft } },
      vertexShader: 'attribute vec4 aA; varying vec4 a; varying float x; varying float d; void main(){ a=aA; int k=gl_VertexID%4; x=(k==0||k==3)?-1.:1.; vec4 p=modelViewMatrix*vec4(position,1.); d=-p.z; gl_Position=projectionMatrix*p; }',
      // Koleina udaje wgłębienie samym kolorem: ściana od strony słońca leży w cieniu, przeciwna łapie światło, po bokach wypchnięty brzeg,
      // a na dnie odcisk bieżnika w jodełkę. Na lodzie (a.y) zostaje sama rysa.
      fragmentShader: 'uniform vec3 uC,uC2; uniform float uDeep; varying vec4 a; varying float x; varying float d; void main(){ float ax=abs(x), e=smoothstep(.86,.58,ax), deep=uDeep*(1.-a.y), near=smoothstep(45.,15.,d); float t=.70+.30*smoothstep(-.3,.3,sin(x*11.)); float tread=smoothstep(-.25,.25,sin(a.z*48.+ax*5.)); t=mix(t,.62+.38*tread,deep*near*smoothstep(.62,.45,ax)); vec3 k=mix(vec3(1.),mix(uC,uC2,a.y),e*t); float wall=smoothstep(.34,.6,ax)*e; k*=1.-deep*wall*x*a.w*.75; float lip=smoothstep(.66,.8,ax)*smoothstep(1.,.86,ax); k*=1.+deep*lip*(.17-x*a.w*.12); gl_FragColor=vec4(mix(vec3(1.),k,a.x*smoothstep(120.,60.,d)),1.); }' });
    this.m = new THREE.Mesh(g, this.mat); this.m.frustumCulled = false; this.m.renderOrder = 2;
  }
  put(w, x, z, rx, rz, a, ice, hw = 0.15) {
    const l = this.last[w], y = this.T.heightAt(x, z) + 0.028, q = { x, y, z, rx, rz, a, u: 0 };
    if (!l) { this.last[w] = q; return; }
    const d = Math.hypot(x - l.x, z - l.z); if (d < 0.38) return; if (d > 3) { this.last[w] = q; return; }
    const u1 = l.u + d, sd = rx * this.sx + rz * this.sz; q.u = u1 % 100;
    const i = this.i, P = this.p.array, A = this.al.array, h = hw; this.i = (i + 1) % this.max;
    P.set([l.x - l.rx * h, l.y, l.z - l.rz * h, l.x + l.rx * h, l.y, l.z + l.rz * h, x + rx * h, y, z + rz * h, x - rx * h, y, z - rz * h], i * 12); A.set([l.a, ice, l.u, sd, l.a, ice, l.u, sd, a, ice, u1, sd, a, ice, u1, sd], i * 16);
    this.p.addUpdateRange(i * 12, 12); this.al.addUpdateRange(i * 16, 16); this.p.needsUpdate = this.al.needsUpdate = true; this.last[w] = q;
  }
  lift(w) { this.last[w] = null; }
  flush() { this.p.clearUpdateRanges(); this.al.clearUpdateRanges(); }
  clear() { this.p.array.fill(0); this.al.array.fill(0); this.p.clearUpdateRanges(); this.al.clearUpdateRanges(); this.p.needsUpdate = this.al.needsUpdate = true; this.last = [null, null, null, null]; }
}

// płatki śniegu albo pyłki w słońcu, zawijane wokół kamery
export function makeAir(winter, uniforms) {
  const n = winter ? 1500 : 260, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: uniforms.uT, uC: { value: new THREE.Vector3() }, uH: uniforms.uH, uK: { value: new THREE.Color(winter ? '#ffffff' : '#fff0c0') } },
    vertexShader: `uniform float uT,uH; uniform vec3 uC; varying float a; void main(){ vec3 B=vec3(${winter ? '46.,20.,46.' : '34.,12.,34.'}); vec3 q=position*B+vec3(sin(uT*.6+position.y*20.)*1.2,-uT*${winter ? '(1.6+position.x*1.3)' : '.12'},cos(uT*.5+position.x*20.)); q=mod(q-uC,B)-B*.5; vec4 p=viewMatrix*vec4(q+uC,1.); a=smoothstep(.8,3.,-p.z)*smoothstep(23.,10.,-p.z)*${winter ? '.85' : '.5'}; gl_Position=projectionMatrix*p; gl_PointSize=clamp(uH*${winter ? '.045' : '.022'}/-p.z,1.,uH*.012); }`,
    fragmentShader: 'uniform vec3 uK; varying float a; void main(){ float r=length(gl_PointCoord-.5); if(r>.5) discard; gl_FragColor=vec4(uK*2.2,a*smoothstep(.5,.2,r)); }' }));
  m.frustumCulled = false; m.renderOrder = 6; return m;
}
// deszcz: krótkie kreski zawijane wokół kamery, jeden obiekt i jedno wywołanie
export function makeRain(uniforms, n = 1400) {
  const p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) p[i * 6 + k] = p[i * 6 + 3 + k] = Math.random(); e[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aE', new THREE.BufferAttribute(e, 1));
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: uniforms.uT, uC: { value: new THREE.Vector3() } },
    vertexShader: 'attribute float aE; uniform float uT; uniform vec3 uC; varying float a; void main(){ vec3 B=vec3(30.,15.,30.); vec3 q=position*B+vec3(uT*1.4,-uT*(13.+position.x*4.),0.); q=mod(q-uC,B)-B*.5; q+=aE*vec3(-.05,.55,0.); vec4 p=viewMatrix*vec4(q+uC,1.); a=smoothstep(1.,3.,-p.z)*smoothstep(15.,6.,-p.z)*(1.-aE*.7); gl_Position=projectionMatrix*p; }',
    fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(vec3(.85,.92,1.),a*.34); }' }));
  m.frustumCulled = false; m.renderOrder = 6; return m;
}
