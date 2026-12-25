// Budynki: proste bryły scalone w kafle, a okna, gzymsy, witryny i szkło liczy shader z pozycji na ścianie.
import * as THREE from '../../vendor/three.module.js';
import { hash2 } from '../noise.js';
import { getNoise } from '../trasa/look.js';
import { land, urban } from './siec.js';

const TILE = 400, C = new THREE.Color(), rgb = (h) => { C.set(h); return [C.r, C.g, C.b]; };
class Bag { constructor() { this.p = []; this.n = []; this.u = []; this.s = []; this.c = []; }
  quad(a, b, c, d, n, u0, u1, v0, v1, W, H, st, seed, shop, k) { for (const [p, u, v] of [[a, u0, v0], [b, u1, v0], [c, u1, v1], [a, u0, v0], [c, u1, v1], [d, u0, v1]]) { this.p.push(...p); this.n.push(...n); this.u.push(u, v, W, H); this.s.push(st, seed, shop); this.c.push(...k); } }
  tri(a, b, c, n, st, k) { for (const p of [a, b, c]) { this.p.push(...p); this.n.push(...n); this.u.push(p[0], p[2], 1, 1); this.s.push(st, 0, 0); this.c.push(...k); } }
  build() { const g = new THREE.BufferGeometry(); for (const [k, a, w] of [['position', this.p, 3], ['normal', this.n, 3], ['aU', this.u, 4], ['aS', this.s, 3], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, w)); g.computeBoundingSphere(); return g; } }

function house(G, b, simple) {
  const c = Math.cos(b.a), s = Math.sin(b.a), P = (u, y, v) => [b.x + c * u + s * v, y, b.z - s * u + c * v], N = (u, v) => [c * u + s * v, 0, -s * u + c * v], k = rgb(b.col), w = b.w / 2, d = b.d / 2, y0 = Math.min(b.y0, b.y) - 3, y1 = b.y + b.h, v0 = y0 - b.y;
  if (b.spike) { for (const [q, r, n] of [[[-w, d], [w, d], [0, 1]], [[w, d], [w, -d], [1, 0]], [[w, -d], [-w, -d], [0, -1]], [[-w, -d], [-w, d], [-1, 0]]]) G.quad(P(q[0], b.y, q[1]), P(r[0], b.y, r[1]), P(r[0] * 0.1, y1, r[1] * 0.1), P(q[0] * 0.1, y1, q[1] * 0.1), N(...n), 0, 1, 0, 1, 1, 1, 5, 0, 0, rgb('#c9c4b4')); return; }
  const wall = (hw, hd, ya, yb, st, shop, kk = k) => { for (const [q, r, n, W] of [[[-hw, hd], [hw, hd], [0, 1], 2 * hw], [[hw, hd], [hw, -hd], [1, 0], 2 * hd], [[hw, -hd], [-hw, -hd], [0, -1], 2 * hw], [[-hw, -hd], [-hw, hd], [-1, 0], 2 * hd]]) G.quad(P(q[0], ya, q[1]), P(r[0], ya, r[1]), P(r[0], yb, r[1]), P(q[0], yb, q[1]), N(...n), 0, W, ya - b.y, yb - b.y, W, b.h, st, b.seed + n[0] * 3 + n[1] * 7, shop, kk); };
  const lid = (hw, hd, y, kk) => G.quad(P(-hw, y, hd), P(hw, y, hd), P(hw, y, -hd), P(-hw, y, -hd), [0, 1, 0], 0, 1, 0, 1, 1, 1, 5, 0, 0, kk), under = (hw, hd, y, kk) => G.quad(P(-hw, y, -hd), P(hw, y, -hd), P(hw, y, hd), P(-hw, y, hd), [0, -1, 0], 0, 1, 0, 1, 1, 1, 5, 0, 0, kk);
  wall(w, d, y0, y1, b.st, b.shop && b.y - b.y0 < 0.9 ? 1 : 0); const roofc = rgb(b.st === 3 ? '#4a4e52' : '#5b5753');
  if (simple) { lid(w, d, y1, roofc); return; }
  if (b.st !== 3) { const o = b.st === 2 ? 0.12 : 0.42, t = b.st === 2 ? 0.35 : 0.6, kk = k.map((v) => Math.min(1, v * 1.08)); wall(w + o, d + o, y1 - t, y1, 5, 0, kk); under(w + o, d + o, y1 - t, k.map((v) => v * 0.6)); if (b.st < 2 || b.st > 4) { const y = b.y + 4.25; wall(w + 0.16, d + 0.16, y - 0.14, y + 0.14, 5, 0, kk); lid(w + 0.16, d + 0.16, y + 0.14, kk); } }
  const o = b.st === 3 ? 0 : b.st === 2 ? 0.12 : 0.42; if (!b.roof) { lid(w + o, d + o, y1, roofc); if (!b.mark) for (let i = 0; i < 3; i++) { const r = hash2(b.i, i, 5); if (r < 0.4) continue; const u = (hash2(b.i, i, 6) - 0.5) * (w * 1.3), v = (hash2(b.i, i, 7) - 0.5) * (d * 1.1), q = 0.8 + r * 1.6, hh = 1 + r * 1.8, kk = rgb(r > 0.7 ? '#8d8f8f' : '#77736c'); for (const [a, e, n] of [[[-q, q], [q, q], [0, 1]], [[q, q], [q, -q], [1, 0]], [[q, -q], [-q, -q], [0, -1]], [[-q, -q], [-q, q], [-1, 0]]]) G.quad(P(u + a[0], y1, v + a[1]), P(u + e[0], y1, v + e[1]), P(u + e[0], y1 + hh, v + e[1]), P(u + a[0], y1 + hh, v + a[1]), N(...n), 0, 1, 0, 1, 1, 1, 5, 0, 0, kk); G.quad(P(u - q, y1 + hh, v + q), P(u + q, y1 + hh, v + q), P(u + q, y1 + hh, v - q), P(u - q, y1 + hh, v - q), [0, 1, 0], 0, 1, 0, 1, 1, 1, 5, 0, 0, kk); } return; }
  // dach dwuspadowy z kominami
  const rh = 2.6 + (b.seed % 5) * 0.4, e = d + o, kk = rgb(['#8c4a33', '#7a4030', '#5d5a58', '#96573b', '#6d6660'][b.seed % 5]), nl = Math.hypot(rh, e); for (const f of [1, -1]) { const n = N(0, f), nn = [n[0] * rh / nl, e / nl, n[2] * rh / nl], A = P(-(w + o * 0.3) * f, y1, e * f), B = P((w + o * 0.3) * f, y1, e * f), D = P((w + o * 0.3) * f, y1 + rh, 0), E = P(-(w + o * 0.3) * f, y1 + rh, 0); G.quad(A, B, D, E, nn, 0, 2 * w, 0, nl, 1, 1, 7, 0, 0, kk); G.tri(P(w * f, y1, d * f), P(w * f, y1, -d * f), P(w * f, y1 + rh, 0), N(f, 0), 5, k); }
  for (const f of [-0.33, 0.3]) { const u = f * b.w, q = 0.45, v = d * 0.35 * Math.sign(f); for (const [a, r, n] of [[[-q, q], [q, q], [0, 1]], [[q, q], [q, -q], [1, 0]], [[q, -q], [-q, -q], [0, -1]], [[-q, -q], [-q, q], [-1, 0]]]) G.quad(P(u + a[0], y1 + 0.6, v + a[1]), P(u + r[0], y1 + 0.6, v + r[1]), P(u + r[0], y1 + rh + 0.9, v + r[1]), P(u + a[0], y1 + rh + 0.9, v + a[1]), N(...n), 0, 1, 0, 1, 1, 1, 5, 0, 0, rgb('#7d5748')); G.quad(P(u - q, y1 + rh + 0.9, v + q), P(u + q, y1 + rh + 0.9, v + q), P(u + q, y1 + rh + 0.9, v - q), P(u - q, y1 + rh + 0.9, v - q), [0, 1, 0], 0, 1, 0, 1, 1, 1, 5, 0, 0, rgb('#2b2624')); }
}

export function facade(L) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), night = L.night ? 1 : 0;
  m.onBeforeCompile = (s) => { s.uniforms.uN = { value: getNoise() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aU; attribute vec3 aS; varying vec4 vU; varying vec3 vS; varying vec3 vFW; varying vec3 vFN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vU=aU; vS=aS; vFW=position; vFN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uN; varying vec4 vU; varying vec3 vS; varying vec3 vFW; varying vec3 vFN; float fR=.9,fAO=1.; vec3 fE=vec3(0.),fT=vec3(0.);
      float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float box(vec2 p,vec2 b){ vec2 q=abs(p)-b; return max(q.x,q.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float st=floor(vS.x+.5),seed=floor(vS.y+.5); vec2 uv=vU.xy; vec4 nn=texture2D(uN,vec2(vFW.x+vFW.z,vFW.y*.7)*.043+seed*.13),nf=texture2D(uN,vec2(vFW.x-vFW.z,vFW.y)*.31); vec3 wall=diffuseColor.rgb*(.80+.26*nn.r+.16*nf.b);
        if(st>4.5&&st<5.5){ diffuseColor.rgb=wall; fR=.93; }
        else if(st>6.5){ vec2 t=uv/vec2(.24,.34); t.x+=.5*mod(floor(t.y),2.); float fw=fwidth(t.y),k=smoothstep(.9,.25,fw); float r=.5+.5*cos((fract(t.x)-.5)*6.283),e=smoothstep(0.,.25,fract(t.y)); diffuseColor.rgb=wall*mix(.8,(.55+.45*r)*(.65+.35*e)*(.8+.4*hh(floor(t))),k); fR=.85; }
        else { float fl=3.4,bay=2.7,sill=.9; vec2 wn=vec2(1.15,1.95); if(st>.5) { bay=3.2; wn=vec2(1.45,1.9); } if(st>1.5) { bay=3.5; wn=vec2(2.5,1.45); sill=.98; } if(st>2.5) { bay=1.55; wn=vec2(1.45,2.72); sill=.62; } if(st>3.5) { bay=2.5; wn=vec2(1.15,2.55); sill=.5; } if(st>5.5) { bay=2.9; wn=vec2(1.15,1.75); sill=.95; }
          float nb=max(1.,floor(vU.z/bay+.25)); bay=vU.z/nb; wn.x=min(wn.x,bay-.12); float v=uv.y-.62,fi=floor(v/fl),nfl=floor((vU.w-1.3)/fl+.5),shop=step(.5,vS.z)*step(-.01,v)*(1.-step(1.,fi)); vec2 id=vec2(floor(uv.x/bay),fi); float ok=step(0.,v)*step(fi+.5,nfl); if(shop>.5){ wn=vec2(bay-.5,2.35); sill=.12; }
          vec2 f=vec2((fract(uv.x/bay)-.5)*bay,v-fi*fl-sill-wn.y*.5); float px=max(fwidth(uv.x),fwidth(uv.y)),aa=max(.012,px*.8),lod=smoothstep(.22,.85,px/min(bay,fl)*2.2);
          vec3 V=normalize(cameraPosition-vFW),T=normalize(vec3(vFN.z,0.,-vFN.x)); float vn=max(.12,dot(V,vFN)); vec2 vt=vec2(dot(V,T),V.y)/vn; float dep=st>2.5&&st<3.5?.05:st>3.5&&st<4.5?.34:.17; vec2 g=f-vt*dep; float win=(1.-smoothstep(-aa,aa,box(f,wn*.5)))*ok,gl=(1.-smoothstep(-aa,aa,box(g,wn*.5)))*win;
          // mur: boniowany parter, pasy międzypiętrowe, obramienia okien, fugi płyt, cegła
          if(st<1.5||st>5.5){ float r=shop<.5&&fi<.5?smoothstep(.06,.02,abs(fract(uv.y/.55)-.5)*.55)*.0+1.-.28*(1.-smoothstep(.02,.02+px,abs(fract(uv.y/.55+.5)-.5)*.55)):1.; wall*=mix(1.,r,1.-lod); float ring=1.-smoothstep(.15,.15+aa,box(f,wn*.5)); wall=mix(wall,wall*1.16+.02,ring*(1.-win)*step(st,1.5)*ok); float cap=(1.-smoothstep(0.,aa,box(f-vec2(0.,wn.y*.5+.24),vec2(wn.x*.5+.22,.07))))*ok; wall=mix(wall,wall*1.25,cap*step(st,.5)); wall*=1.-.4*(1.-smoothstep(0.,aa+.05,box(f-vec2(0.,wn.y*.5+.12),vec2(wn.x*.5+.22,.05))))*ok*step(st,.5); }
          if(st>5.5){ vec2 b=uv/vec2(.27,.08); b.x+=.5*mod(floor(b.y),2.); float k=smoothstep(.9,.3,fwidth(b.y)); vec2 q=abs(fract(b)-.5); wall*=mix(1.,(.80+.4*hh(floor(b)))*(1.-.3*step(.42,q.y)),k); }
          if(st>1.5&&st<2.5){ vec2 j=vec2(abs(fract(uv.x/bay)-.0)*bay,abs(v-fi*fl)); j.x=min(j.x,bay-j.x); wall*=1.-.35*(1.-smoothstep(.02,.02+px,min(j.x,j.y)))*(1.-lod); float bal=step(.62,hh(vec2(id.x,seed)))*ok*step(.5,fi); float rail=(1.-smoothstep(0.,aa,box(f-vec2(0.,-wn.y*.5+.05),vec2(bay*.46,.5)))); vec3 bc=mix(vec3(.62,.36,.20),vec3(.28,.42,.50),step(.5,hh(vec2(seed,4.)))); wall=mix(wall,bc*(.8+.3*nf.g),rail*bal); win*=1.-rail*bal; gl*=1.-rail*bal; }
          if(st>3.5&&st<4.5){ float rib=smoothstep(.30,.38,abs(f.x)/bay); wall*=mix(.72,1.06,rib)*(1.-.12*step(.5,fract(uv.y/6.8))); }
          wall*=mix(.58,1.,smoothstep(-.4,2.2,uv.y))*mix(.86,1.,smoothstep(.2,.7,nn.g)); fAO=mix(.45,1.,smoothstep(-.2,5.,uv.y));
          // okno: rama, szyba z zasłoną w głębi, w nocy światło
          float h=hh(id+seed*1.7),h2=hh(id*1.3+seed+7.); vec2 a=abs(g); float fr=max(smoothstep(wn.x*.5-.09-aa,wn.x*.5-.09,a.x),smoothstep(wn.y*.5-.09-aa,wn.y*.5-.09,a.y)); if(st<2.5||st>5.5) fr=max(fr,1.-smoothstep(.028,.028+aa,a.x)); if(st<1.5||st>5.5) fr=max(fr,1.-smoothstep(.028,.028+aa,abs(g.y-wn.y*.22))); if(shop>.5) fr=max(smoothstep(wn.x*.5-.07-aa,wn.x*.5-.07,a.x),1.-smoothstep(.03,.03+aa,abs(fract(g.x/1.5+.5)-.5)*1.5));
          vec3 glass=mix(vec3(.020,.026,.032),vec3(.11,.10,.085),step(.55,h)*smoothstep(-.1,.1,abs(g.x)-wn.x*(.12+.25*h2))*.9); glass=mix(glass,vec3(.16,.14,.11),step(.8,h2)*step(g.y,wn.y*(h-.5))); if(st>2.5&&st<3.5) glass=diffuseColor.rgb*.16*(.8+.5*h); if(shop>.5) glass=mix(vec3(.05,.045,.04),vec3(.34,.26,.17)*(.4+.9*hh(vec2(floor(g.x/.5),floor(g.y/.6))+id.x)),smoothstep(.35,-.9,g.y)*.7);
          vec3 frame=st<.5?(hh(vec2(seed,2.))>.5?vec3(.62,.60,.56):vec3(.20,.12,.07)):st>2.5&&st<3.5?vec3(.13,.14,.15):vec3(.66,.66,.64); vec3 pane=mix(glass,frame,fr*(1.-lod)); vec3 col=mix(wall,wall*.42,win*(1.-gl)); col=mix(col,pane,gl);
          float cover=wn.x*wn.y/(bay*fl)*ok; vec3 av=mix(wall,st>2.5&&st<3.5?diffuseColor.rgb*.2:vec3(.055,.058,.06),cover); col=mix(col,av,lod);
          float gg=mix(gl*(1.-fr),cover,lod); fR=mix(.92,st>2.5&&st<3.5?.07:.10,gg*mix(1.,st>2.5&&st<3.5?.95:.55,lod)); if(gl>.5&&lod<.5) fT=T*(h-.5)*.035+vec3(0.,(h2-.5)*.03,0.);
          // szyld nad witryną
          if(shop>.5){ float sg=1.-smoothstep(0.,aa,box(f-vec2(0.,wn.y*.5+.42),vec2(bay*.5,.30))); float hs=hh(vec2(floor(id.x/2.),seed)); vec3 sc=hs<.2?vec3(.42,.05,.04):hs<.4?vec3(.04,.12,.22):hs<.6?vec3(.05,.17,.10):hs<.8?vec3(.62,.42,.05):vec3(.10,.10,.11); vec2 lt=vec2(uv.x*4.6,(f.y-wn.y*.5-.42)/.26+.5),lf=vec2(fract(lt.x),lt.y); float lh=hh(vec2(floor(lt.x),floor(hs*91.))); float tx=step(.12,lh)*max(step(abs(lf.x-.24),.09),max(step(abs(lf.x-.62),.09)*step(lh,.7),step(abs(lf.y-(lh<.4?.92:lh<.75?.5:.08)),.09)*step(.15,lf.x)*step(lf.x,.71)))*step(abs(lf.y-.5),.5)*step(.2,hh(vec2(floor(id.x/2.),3.)))*step(abs(fract(id.x*.5+uv.x/bay*.0)-.0),.6); col=mix(col,mix(sc,vec3(.8,.78,.7),tx*(1.-lod)),sg*step(.25,hh(vec2(seed,floor(id.x/2.)+9.)))); }
          ${night ? 'float on=step(.62,h2)*gl*(1.-fr)*(1.-lod)+cover*lod*.35; fE=mix(vec3(1.,.62,.28),vec3(.75,.85,1.),step(.8,h))*on*(st>2.5&&st<3.5?.35:.7)+shop*gl*vec3(1.,.8,.5)*.8;' : ''}
          diffuseColor.rgb=col; } }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=fR;').replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(fT,0.)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=fE;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=fAO; reflectedLight.indirectSpecular*=mix(.35,1.,fAO);');
  };
  return m;
}

export function buildHouses(T, B, L) {
  const cells = new Map(), grp = new THREE.Group(), mat = facade(L), at = (x, z) => { const k = Math.floor(x / TILE) + ',' + Math.floor(z / TILE); let g = cells.get(k); if (!g) cells.set(k, (g = new Bag())); return g; };
  for (const b of B) house(at(b.x, b.z), b);
  // za granicą mapy stoją same bryły, żeby miasto nie kończyło się urwiskiem
  const R = 620, st = ['#c9c7c0', '#b4b6b5', '#d3cbb8', '#c4b9a3', '#6f8794']; for (let z = T.minZ - R; z < T.maxZ + R; z += 46) for (let x = T.minX - R; x < T.maxX + R; x += 46) { if (x > T.minX - 12 && x < T.maxX + 12 && z > T.minZ - 12 && z < T.maxZ + 12) continue; const i = Math.round(x / 46), j = Math.round(z / 46), r = hash2(i, j, 71); if (r > 0.6 || !urban(-x, z) || land(-x, z) < 3) continue; const y = land(-x, z), q = Math.floor(r * 8); house(at(x, z), { i, x: x + r * 14, z: z + hash2(i, j, 72) * 14, y, y0: y, w: 18 + 20 * hash2(i, j, 73), d: 14, h: Math.round((14 + 34 * hash2(i, j, 74) ** 2) / 3.4) * 3.4 + 1.4, a: 0.28 + (i & 1) * 1.57, st: q % 5 === 4 ? 3 : 1 + (q & 1), col: st[q % 5], seed: q }, true); }
  for (const g of cells.values()) { const m = new THREE.Mesh(g.build(), mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; grp.add(m); } return grp;
}
// cień budynków i mostów na gruncie, dopisany do tekstury cienia lasu
export function bakeCity(r, rt, T, B, field, L) {
  const p = [], S = L.sun, h = -1 / S[1], F = field.userData, C2 = Math.cos, S2 = Math.sin; const poly = (q) => { for (let i = 1; i < q.length - 1; i++) p.push(q[0][0], 0, q[0][1], q[i][0], 0, q[i][1], q[i + 1][0], 0, q[i + 1][1]); };
  const sweep = (c, H) => { const o = [S[0] * h * H, S[2] * h * H], e = c.map(([x, z]) => [x + o[0], z + o[1]]); poly(e); for (let i = 0; i < c.length; i++) { const j = (i + 1) % c.length; poly([c[i], c[j], e[j], e[i]]); } };
  for (const b of B) { const g = T.groundAt(b.x, b.z), H = b.y + b.h - g, c = C2(b.a), s = S2(b.a), w = b.spike ? 0.5 : b.w / 2, d = b.spike ? 0.5 : b.d / 2; sweep([[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [b.x + c * u + s * v, b.z - s * u + c * v]), Math.max(0, H)); }
  for (const d of T.decks) for (let q = d.a + 9; q < d.b - 9; q += 4) { const e = Math.min(d.b - 9, q + 4), f = (i, sd) => { const g = Math.max(0, T.groundAt(T.x[i], T.z[i])), H = T.y[i] - g; return [T.x[i] + T.nx[i] * sd * T.w[i] + S[0] * h * H, T.z[i] + T.nz[i] * sd * T.w[i] + S[2] * h * H]; }; poly([f(q, -1), f(q, 1), f(e, 1), f(e, -1)]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uM: { value: F.min }, uZ: { value: F.size } }, vertexShader: 'uniform vec2 uM,uZ; void main(){ gl_Position=vec4((position.xz-uM)/uZ*2.-1.,0.,1.); }', fragmentShader: 'void main(){ gl_FragColor=vec4(.06,.06,.06,1.); }' });
  const sc = new THREE.Scene(), o = new THREE.Mesh(g, m), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), ac = r.autoClear; o.frustumCulled = false; sc.add(o); r.autoClear = false; r.setRenderTarget(rt); r.render(sc, cam); r.setRenderTarget(null); r.autoClear = ac; g.dispose(); m.dispose();
}
