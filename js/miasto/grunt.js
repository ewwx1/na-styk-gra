// Grunt miasta: jedna siatka i jeden materiał na asfalt, bruk, chodnik, szuter, trawę i plażę. Krawędzie wynikają z pola odległości, więc są ostre z bliska.
import * as THREE from '../../vendor/three.module.js';
import { DAY, getNoise, lv, skyFn } from '../trasa/look.js';
import { CELL, land } from './siec.js';
import { SAND } from './dzicz.js';
import { lightApply, lightEnv, lightPars, lightU } from './swiatlo.js';

export function cityField(T) {
  const { W, H, Ed, HW, KND, URB } = T.grid, hf = THREE.DataUtils.toHalfFloat, f = new Uint16Array(W * H * 4), tb = Array.from({ length: 256 }, (_, i) => hf(i / 255)), kd = [hf(-1), 0, hf(1)];
  for (let q = 0, o = 0; q < W * H; q++, o += 4) { f[o] = hf(Math.min(30, Ed[q])); f[o + 1] = hf(HW[q]); f[o + 2] = tb[URB[q]]; f[o + 3] = kd[KND[q] + 1]; }
  const t = new THREE.DataTexture(f, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  t.userData = { min: new THREE.Vector2(T.minX - CELL / 2, T.minZ - CELL / 2), size: new THREE.Vector2(W * CELL, H * CELL) }; return t;
}

export function groundMaterial(L, field, uniforms, tex) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0 }); m.defines = { ...m.defines, FARSH: 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { uField: { value: field }, uN: { value: getNoise() }, uAlb: { value: tex.albedo }, uNrm: { value: tex.normal } }); lightU(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aInfo; varying vec3 vW; varying vec2 vInfo; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=(modelMatrix*vec4(position,1.)).xyz; vInfo=aInfo; vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2D uField,uN,uFarSh; uniform vec3 uCarP; uniform vec2 uCarD; uniform sampler2DArray uAlb,uNrm; uniform vec2 uMin,uSize; varying vec3 vW; varying vec2 vInfo; varying vec3 vWN; uniform float uShN; float farSh=1.; float gRough=.95; float gWet=0.;\n#define WETROAD gWet\n vec3 gN; float gAO=1.;
      float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      void lay(float i,vec2 P,float tile,vec2 dx,vec2 dy,float br,out vec3 c,out vec3 n){ vec2 u=P/tile; vec3 a=vec3(u,i); vec2 du=dx/tile,dv=dy/tile; c=textureGrad(uAlb,a,du,dv).rgb; n=textureGrad(uNrm,a,du,dv).rgb; mat2 R=mat2(.766,.643,-.643,.766); vec2 u2=R*P/(tile*2.63)+.37; vec2 d2=R*du/2.63,e2=R*dv/2.63; vec3 c2=textureGrad(uAlb,vec3(u2,i),d2,e2).rgb,n2=textureGrad(uNrm,vec3(u2,i),d2,e2).rgb; c=mix(c,c2,br); n.xy=n.xy*2.-1.; vec2 q=n2.xy*2.-1.; q=vec2(q.x*.766+q.y*.643,-q.x*.643+q.y*.766); n.xy=mix(n.xy,q,br); n.z=mix(n.z,n2.z,br); }
      // jedno zdjęcie powierzchni ułożone wzdłuż ulicy: c barwa, n nachylenie i szorstkość
      const mat2 KR=mat2(.94,.34,-.34,.94); void one(float i,vec2 P,float tile,vec2 dx,vec2 dy,out vec3 c,out vec3 n){ vec3 a=vec3(P*KR/tile,i); vec2 du=dx*KR/tile,dv=dy*KR/tile; c=textureGrad(uAlb,a,du,dv).rgb; if(max(dot(du,du),dot(dv,dv))<1.4e-4){ n=textureGrad(uNrm,a,du,dv).rgb; n.xy=KR*(n.xy*2.-1.); } else n=vec3(0.,0.,.86); }
      ${lightPars}`)
      .replace('#include <color_fragment>', `
      { vec2 P=vW.xz,dx=dFdx(P)*.5,dy=dFdy(P)*.5; float fw=max(length(dx),length(dy))*1.3; vec2 fu=(P-uMin)/uSize; vec4 f=texture2D(uField,fu); farSh=texture2D(uFarSh,fu).r; float deck=step(.5,vInfo.y); f=mix(f,vec4(-5.,6.,1.,0.),deck); farSh=max(farSh,deck);
        float e=f.r,hw=f.g,ad=max(0.,e+hw); vec4 n1=texture2D(uN,P/83.),n2=texture2D(uN,P/17.),n3=texture2D(uN,P/4.3); float dist=length(vW-cameraPosition),steep=1.-normalize(vWN).y,br=clamp(.32+(n2.g-.5)*1.3,0.,1.);
        float grav=smoothstep(.35,.65,f.a),cob=smoothstep(.35,.65,-f.a),city=smoothstep(.42,.58,f.b),AA=max(.03,fw); vec3 c=vec3(0.),n=vec3(0.,0.,1.),q1,q2;
        float ed=mix(e,e+(n2.g-.5)*1.3+(n3.r-.5)*.8,max(grav,(1.-city)*.55)); float road=1.-smoothstep(-AA,AA+grav*.45,ed),pave=(1.-road)*city;
        // --- zieleń, piasek przy wodzie, leśne pobocze ---
        if(road+pave<.995){ vec3 cg,ng; lay(1.,P,2.1,dx,dy,br,cg,ng); cg*=mix(vec3(.80,.92,.76),vec3(1.28,1.15,.86),n1.r*.7+n2.g*.35); float moss=smoothstep(.36,.66,vInfo.x*.9+(n2.r-.5)*.7+(n1.g-.5)*.4); if(moss>.01){ lay(2.,P,2.6,dx,dy,br,q1,q2); cg=mix(cg,q1*1.15,moss); ng=mix(ng,q2,moss); }
          float beach=1.-smoothstep(1.5,2.9,vW.y+(n2.r-.5)*1.6+(n1.g-.5)*1.4); float dune=0.; ${SAND.map(([e, n, a, b]) => `dune=max(dune,1.-smoothstep(.62,1.,length((P-vec2(${(-e).toFixed(1)},${n.toFixed(1)}))/vec2(${a.toFixed(1)},${b.toFixed(1)}))+(n1.g-.5)*.5+(n2.r-.5)*.3));`).join(' ')} beach=max(beach,dune); float sand=max(beach,grav*(1.-smoothstep(0.,2.1,ed+(n2.r-.5)*2.2))*.9); if(sand>.01){ lay(0.,P,2.7,dx,dy,br,q1,q2); q1=mix(q1*vec3(1.10,1.06,.98),vec3(dot(q1,vec3(.33)))*.45+vec3(.34,.29,.20),beach*.8); q1*=mix(1.,.5,1.-smoothstep(.05,.45,vW.y)); q1*=1.-dune*(.42-.22*n2.g); cg=mix(cg,q1,sand); ng=mix(ng,q2*vec3(1.-beach*.5,1.-beach*.5,1.),sand); }
          if(steep>.12){ lay(0.,vec2(P.x+P.y*.5,vW.y*1.7+P.y*.2),2.8,dx,dy,.5,q1,q2); float k=smoothstep(.2,.36,steep+(n2.r-.5)*.14)*.7; cg=mix(cg,q1*vec3(.86,.68,.50),k); } float w=1.-road-pave; c+=cg*w; n+=ng*w; gRough=.94; }
        // --- chodnik: płyty 50 cm, granitowy krawężnik i ciemny ściek ---
        if(pave>.005){ vec3 cp,np; one(5.,P,3.,dx,dy,cp,np); cp*=mix(vec3(.46,.455,.44),vec3(.70,.675,.64),n2.r*.6+n1.g*.4); float strip=smoothstep(2.0-AA,2.0+AA,ed)*(1.-smoothstep(2.5-AA,2.5+AA,ed)),kb=1.-smoothstep(.26-AA,.26+AA,ed); if(strip>.01){ one(4.,P,2.4,dx,dy,q1,q2); cp=mix(cp,q1*.72,strip); np=mix(np,q2,strip); }
          float joint=smoothstep(.02,.0,abs(fract(dot(P*KR,vec2(0.,1.)))-.5)-fw*.3)*smoothstep(.12,.03,fw); cp=mix(cp,vec3(.30,.29,.28)*(.72+.5*n3.r)*(1.-.5*joint),kb); np=mix(np,vec3((n3.rg-.5)*.2,.62),kb);
          // zużycie: ciemny brud przy krawężniku i murach, plamy po gumie i wilgoci, wydeptany środek jest jaśniejszy
          float soil=smoothstep(.50,.78,n1.b*.35+n2.g*.4+n3.r*.3),edge=smoothstep(.9,.26,ed)*(1.-kb); cp*=1.-.34*soil-.30*edge*(.5+n3.g); vec2 gc=floor(P/.62),gf=fract(P/.62)-.5; float gh=h21(gc); cp*=1.-.45*step(.93,gh)*smoothstep(.045+.03*fract(gh*57.),.02,length(gf-(vec2(fract(gh*31.),fract(gh*17.))-.5)*.7))*smoothstep(.1,.02,fw);
          c+=cp*pave; n.xy+=np.xy*pave; gRough=mix(gRough,clamp(np.z+.12*soil,.3,1.),pave); }
        // --- jezdnia ---
        if(road>.005){ vec3 cr=vec3(.1),nr=vec3(0.,0.,1.); float rr=.86;
          if(grav+cob<1.98&&cob<.99&&grav<.99){ one(6.,P,2.5,dx,dy,q1,q2); vec3 as=q1*vec3(.275,.275,.285)*(.74+.52*n1.g)*(.88+.24*n3.b);
            // łaty w innym odcieniu z zalaną krawędzią, spękania zalane smołą i plamy oleju
            vec2 pq=P*KR/vec2(5.3,8.7)+n1.rg*.02,pc=floor(pq),pf=abs(fract(pq)-.5)*vec2(5.3,8.7),ps=vec2(1.1+1.3*h21(pc+3.),1.4+2.6*h21(pc+7.)); float pt=step(.68,h21(pc)),pd=max(pf.x-ps.x,pf.y-ps.y)+(n3.r-.5)*.05; as*=mix(1.,mix(.72,1.22,h21(pc+11.)),pt*smoothstep(AA,-AA,pd)); as*=1.-.5*pt*smoothstep(.05+AA,.02,abs(pd))*smoothstep(.3,.06,fw);
            float cr1=abs(n2.b-.5+(n3.g-.5)*.25); as*=1.-.55*(1.-smoothstep(.003,.014+fw*.12,cr1))*smoothstep(.52,.68,n1.r)*smoothstep(.3,.06,fw); as*=1.-.30*smoothstep(.62,.8,n2.g*.7+n3.r*.3); float lane=exp(-pow(abs(ad-hw*.5)-.78,2.)*5.); as*=1.+.13*lane; as*=mix(.66,1.,min(1.,smoothstep(-.05,-.8,ed)+deck));
            nr=vec3(q2.xy*.8,1.); rr=q2.z-.10*lane; cr=as; }
          if(cob>.01){ one(4.,P,2.4,dx,dy,q1,q2); vec3 cc=q1*mix(vec3(.60,.59,.58),vec3(1.0,.965,.90),n2.r*.5+n1.g*.5); float lane=exp(-pow(abs(ad-hw*.5)-.78,2.)*4.); cc*=1.-.22*lane*(.5+n3.r); cc*=1.-.40*smoothstep(.58,.80,n2.g*.7+n3.r*.3); cc*=mix(.60,1.,smoothstep(-.05,-.9,ed+(n3.r-.5)*.4)); cr=mix(cr,cc,cob); nr=mix(nr,vec3(q2.xy,1.),cob); rr=mix(rr,q2.z-.14*lane,cob); }
          // kałuże przy krawężniku i we wgłębieniach: woda wyrównuje fugi, więc odbija niebo
          float wet=n1.r*.55+n2.g*.30+n3.r*.15+.16*smoothstep(-1.5,-.15,ed)-.25*deck,pu0=smoothstep(.70,.72,wet)*(1.-grav); cr*=1.-.38*smoothstep(.64,.71,wet)*(1.-grav); cr=mix(cr,cr*.55,pu0); nr.xy*=1.-.97*pu0; rr=mix(rr,.045,pu0);
          // włazy żeliwne
          { vec2 mg=P*KR/vec2(9.,27.),mc=floor(mg),mp=(fract(mg)-.5)*vec2(9.,27.)-(vec2(h21(mc),h21(mc+5.))-.5)*vec2(4.,14.); float md=length(mp); if(md<.40&&ed<-.7&&grav<.5&&fw<.12){ float rg=smoothstep(.40,.385,md),pat=smoothstep(.35,.65,fract(mp.x*14.)*step(.5,fract(mp.y*7.))+fract(mp.y*14.)*step(fract(mp.y*7.),.5)); vec3 ir=vec3(.085,.078,.070)*(.6+.7*pat*smoothstep(.06,.02,fw))*(.8+.5*n3.r); ir=mix(ir,vec3(.02),smoothstep(.02,.008,abs(md-.33))); cr=mix(cr,ir,rg); nr.xy*=1.-rg; rr=mix(rr,.42,rg); } }
          if(grav>.01){ lay(0.,P,2.3,dx,dy,br,q1,q2); float x1=ad-.84+(n1.r-.5)*.3,rut=exp(-x1*x1*16.)*(.55+.6*n2.b),berm=exp(-pow(ad-hw*.80+(n3.r-.5)*.5,2.)*5.)*.8+exp(-ad*ad*9.)*.35; q1*=mix(vec3(.72,.69,.655),vec3(1.30,1.235,1.12),clamp(n1.g*.55+n2.b*.35+n2.r*.35-.12,0.,1.)); q1=mix(q1,q1*vec3(.55,.50,.455),clamp(rut*1.15,0.,1.)); q1=mix(q1,q1*1.22,clamp(berm,0.,1.)); float w0=n2.r*.72+n1.g*.28+(exp(-x1*x1*7.)-1.)*.42,pu=smoothstep(.62,.69,w0); q1*=1.-.4*smoothstep(.52,.64,w0); q1=mix(q1,q1*.5,pu); q2=mix(q2,vec3(0.,0.,1.),max(pu*.96,rut*.4)); cr=mix(cr,q1,grav); nr=mix(nr,q2,grav); rr=mix(rr,mix(.92,.06,pu),grav); }
          c+=cr*road; gWet=road*(1.-grav)*.42; n.xy=n.xy*(1.-road)+nr.xy*road; gRough=mix(gRough,rr,road); }
        float far=1.-smoothstep(25.,140.,dist)*.6; gN=normalize(vWN+vec3(n.x*far,0.,n.y*far)); gAO=1.-vInfo.x*(1.-road*.7)*.45; diffuseColor.rgb*=c*mix(1.,gAO,.35);
        { vec2 q=vW.xz-uCarP.xy,k=vec2(abs(dot(q,uCarD.yx*vec2(1.,-1.))),abs(dot(q,uCarD))); if(k.x<3.&&k.y<4.){ vec2 b=k-vec2(.62,1.75); float o=length(max(b,0.))+min(max(b.x,b.y),0.),w=(1.-smoothstep(-.35,.62,o))*uCarP.z; gAO*=1.-.88*w; diffuseColor.rgb*=1.-.35*w; } } }`)
      .replace('#include <lights_fragment_maps>', lightEnv('vW+vec3(0.,1.,0.)')).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=gAO*.7; ' + lightApply('vW+vec3(0.,1.,0.)', 'gAO'));
  };
  return m;
}

export function* buildGround(T, mat, lists) {
  const S = 256, group = new THREE.Group(), fine = [], far = new Map(), nx = Math.ceil((T.maxX - T.minX) / S), nz = Math.ceil((T.maxZ - T.minZ) / S); let cnt = 0;
  const DC = 5, dw = Math.ceil((T.maxX - T.minX) / DC) + 2, dh = Math.ceil((T.maxZ - T.minZ) / DC) + 2, dens = new Float32Array(dw * dh); lists.forEach((l, t) => { if (t > 3) return; for (const o of l) { const cx = (o.x - T.minX) / DC, cz = (o.z - T.minZ) / DC; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = Math.round(cx) + a, Z = Math.round(cz) + b; if (X < 0 || Z < 0 || X >= dw || Z >= dh) continue; dens[Z * dw + X] += 0.6 * o.sc * Math.exp(-((X - cx) ** 2 + (Z - cz) ** 2)); } } });
  const ao = (x, z) => Math.min(1, dens[Math.min(dh - 1, Math.max(0, Math.round((z - T.minZ) / DC))) * dw + Math.min(dw - 1, Math.max(0, Math.round((x - T.minX) / DC)))]);
  for (let cz = 0; cz < nz; cz++) for (let cx = 0; cx < nx; cx++) {
    const x0 = T.minX + cx * S, z0 = T.minZ + cz * S; let md = 99, dirt = false, lo = 1e9, hi = -1e9; for (let b = 0; b <= 32; b++) for (let a = 0; a <= 32; a++) { const x = x0 + a * 8, z = z0 + b * 8, e = T.edgeAt(x, z), y = T.groundAt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); if (e < md) md = e; if (e < 12) { const o = T.idxAt(x, z); if (o >= 0 && T.surf[o] === 0) dirt = true; } }
    const N = hi < -1 ? 8 : dirt || (md < 24 && hi - lo > 14) ? 128 : md < 24 || hi - lo > 5 ? 64 : 32, st = S / N, M = N + 3, h = new Float32Array(M * M); for (let b = 0; b < M; b++) for (let a = 0; a < M; a++) h[b * M + a] = T.groundAt(x0 + (a - 1) * st, z0 + (b - 1) * st);
    const pos = [], nor = [], inf = [], idx = [], V = (N + 1) * (N + 1); for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) { const o = (b + 1) * M + a + 1, x = x0 + a * st, z = z0 + b * st, X = h[o - 1] - h[o + 1], Z = h[o - M] - h[o + M], Y = 2 * st, l = Math.hypot(X, Y, Z); pos.push(x, h[o], z); nor.push(X / l, Y / l, Z / l); inf.push(ao(x, z), 0); }
    const tri = (q, out) => { for (let b = 0; b < N; b += q) for (let a = 0; a < N; a += q) { const o = b * (N + 1) + a, d = q * (N + 1); out.push(o, o + d, o + d + q, o, o + d + q, o + q); } }, edge = []; for (let a = 0; a <= N; a++) edge.push(a); for (let b = 1; b <= N; b++) edge.push(b * (N + 1) + N); for (let a = N - 1; a >= 0; a--) edge.push(N * (N + 1) + a); for (let b = N - 1; b >= 0; b--) edge.push(b * (N + 1));
    const skirt = (q, out) => { for (let i = q; i < edge.length; i += q) out.push(edge[i - q], edge[i], V + i, edge[i - q], V + i, V + i - q); }; tri(1, idx); skirt(1, idx); let low = null; if (N >= 64) { low = []; tri(4, low); skirt(4, low); } let mid = null; if (N === 128) { mid = []; tri(2, mid); skirt(2, mid); }
    edge.forEach((e) => { pos.push(pos[e * 3], pos[e * 3 + 1] - 2.5, pos[e * 3 + 2]); nor.push(nor[e * 3], nor[e * 3 + 1], nor[e * 3 + 2]); inf.push(inf[e * 2], 0); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(inf, 2)); g.setIndex(idx); g.computeBoundingSphere();
    if (low) { fine.push({ g, lo: new THREE.BufferAttribute(new Uint16Array(low), 1), hi: g.index, mid: mid && new THREE.BufferAttribute(new Uint16Array(mid), 1), x: x0 + S / 2, z: z0 + S / 2, m: add(g), k: (cx >> 1) + ',' + (cz >> 1) }); } else { const k = (cx >> 1) + ',' + (cz >> 1); if (!far.has(k)) far.set(k, []); far.get(k).push(g); }
    if (++cnt % 4 === 0) yield cnt / (nx * nz);
  }
  function add(g) { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 1; group.add(m); return m; }
  for (const l of far.values()) add(join(l, { position: 3, normal: 3, aInfo: 2 }));
  // za granicą mapy grunt idzie dalej rzadką siatką aż po mgłę
  { const Q = 60, R = 2400, pos = [], nor = [], inf = [], idx = [], a = Math.ceil(R / Q), w = Math.ceil((T.maxX - T.minX + 2 * R) / Q), d = Math.ceil((T.maxZ - T.minZ + 2 * R) / Q), X0 = T.minX - a * Q, Z0 = T.minZ - a * Q; for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) { const x = X0 + i * Q, z = Z0 + j * Q; pos.push(x, land(-x, z) - 0.4, z); nor.push(0, 1, 0); inf.push(0, 0); } for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const x = X0 + i * Q, z = Z0 + j * Q; if (x >= T.minX && x + Q <= T.maxX && z >= T.minZ && z + Q <= T.maxZ) continue; const o = j * (w + 1) + i, e = o + w + 1; idx.push(o, e, e + 1, o, e + 1, o + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(inf, 2)); g.setIndex(idx); g.computeVertexNormals(); add(g); }
  // z daleka cztery kafle rysują się jako jedna rzadka siatka
  const blocks = new Map(); for (const f of fine) { if (!blocks.has(f.k)) blocks.set(f.k, { l: [], far: null }); blocks.get(f.k).l.push(f); }
  for (const b of blocks.values()) { b.x = b.l.reduce((a, f) => a + f.x, 0) / b.l.length; b.z = b.l.reduce((a, f) => a + f.z, 0) / b.l.length; b.r = Math.max(...b.l.map((f) => Math.max(Math.abs(f.x - b.x), Math.abs(f.z - b.z)))) + S / 2; b.m = add(join(b.l.map((f) => sparse(f.g, f.lo.array)), { position: 3, normal: 3, aInfo: 2 })); b.m.visible = false; }
  group.userData.lod = (p) => { for (const b of blocks.values()) { const d = Math.hypot(Math.max(0, Math.abs(p.x - b.x) - b.r), Math.max(0, Math.abs(p.z - b.z) - b.r)), w = d > (b.far ? 200 : 240); if (w !== b.far) { b.far = w; b.m.visible = w; for (const f of b.l) f.m.visible = !w; } if (!w) for (const f of b.l) if (f.mid) { const e = Math.hypot(Math.max(0, Math.abs(p.x - f.x) - S / 2), Math.max(0, Math.abs(p.z - f.z) - S / 2)) > (f.half ? 90 : 110); if (e !== !!f.half) { f.half = e; f.g.setIndex(e ? f.mid : f.hi); } } } }; group.userData.mat = mat; return group;
}

// zostawia tylko wierzchołki, których używa podany indeks
function sparse(g, ix) { const map = new Map(), o = new THREE.BufferGeometry(), I = Array.from(ix, (i) => { let n = map.get(i); if (n === undefined) map.set(i, (n = map.size)); return n; }); for (const k of ['position', 'normal', 'aInfo']) { const a = g.attributes[k], w = a.itemSize, v = new Float32Array(map.size * w); for (const [i, n] of map) for (let c = 0; c < w; c++) v[n * w + c] = a.array[i * w + c]; o.setAttribute(k, new THREE.BufferAttribute(v, w)); } o.setIndex(I); o.computeBoundingSphere(); return o; }
// łączy siatki o tych samych atrybutach w jedną
export function join(list, attrs) {
  if (list.length === 1) return list[0]; const o = new THREE.BufferGeometry(), idx = []; let b = 0; for (const g of list) { for (const i of g.index.array) idx.push(b + i); b += g.attributes.position.count; }
  for (const [k, w] of Object.entries(attrs)) { const a = new Float32Array(b * w); let n = 0; for (const g of list) { a.set(g.attributes[k].array, n); n += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(a, w)); } o.setIndex(idx); o.computeBoundingSphere(); for (const g of list) g.dispose(); return o;
}

// Wisła: jedna tafla na wysokości zero; dno rzeki leży niżej, więc brzeg wycina teren
export function river(L, uniforms, tex) {
  const g = new THREE.PlaneGeometry(9000, 9000); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ uniforms: { uDay: { value: DAY }, uT: uniforms.uT, uSky: { value: tex.sky }, uN: { value: getNoise() }, uFarSh: uniforms.uFarSh, uMin: uniforms.uMin, uSize: uniforms.uSize },
    vertexShader: 'varying vec3 w; varying vec3 vFogP; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; vec4 m=viewMatrix*p; vFogP=m.xyz; gl_Position=projectionMatrix*m; }',
    fragmentShader: `#define USE_FOG
      uniform float uT; uniform sampler2D uN,uFarSh; uniform vec2 uMin,uSize; varying vec3 w; ${skyFn(L)}
${THREE.ShaderChunk.fog_pars_fragment}
      void main(){ vec2 p=w.xz; float d=length(vFogP); vec2 fl=vec2(.62,.78)*uT; vec3 a=texture2D(uN,p/61.+fl*.012).rgb,b=texture2D(uN,p.yx/19.-fl*.021).rgb,c=texture2D(uN,p/5.3+fl*.06).rgb; float k=smoothstep(900.,60.,d); vec2 g=((a.rg-.5)*.5+(b.rg-.5)*.55+(c.rg-.5)*.6*smoothstep(160.,20.,d))*mix(.25,1.,k); vec3 n=normalize(vec3(g.x*.34,1.,g.y*.34)),v=normalize(cameraPosition-w); float F=.02+.98*pow(1.-max(0.,dot(n,v)),5.); vec3 r=reflect(-v,n); r.y=abs(r.y)+.01; vec3 S=${lv(L, 'sun')},sk=skyRad(normalize(r)); sk/=1.+dot(sk,vec3(.333))*.35;
        float az=atan(r.x,r.z),sky=.05+.07*textureLod(uN,vec2(az*2.1,.3),0.).r+.05*step(.55,textureLod(uN,vec2(az*9.,.7),0.).g); vec3 bank=vec3(.085,.10,.075)*uDay[7].rgb; vec3 rf=mix(bank,sk,smoothstep(sky-.03,sky+.03,r.y)); float sh=mix(.35,1.,texture2D(uFarSh,(p-uMin)/uSize).r); rf+=${lv(L, 'sunRGB')}*(pow(max(0.,dot(r,S)),700.)*9.+pow(max(0.,dot(r,S)),60.)*.12)*sh; vec3 deep=vec3(.040,.058,.046)*(${lv(L, 'ambTop')}+${lv(L, 'sunRGB')}*.12*sh)*(.8+.5*a.b); gl_FragColor=vec4(airLight(mix(deep,rf,F),vFogP),1.); }` });
  const o = new THREE.Mesh(g, m); o.position.y = 0; o.renderOrder = 1; o.name = 'wisla'; return o;
}
