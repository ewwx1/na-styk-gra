// Siatka terenu w kawałkach + malowanie drogi w shaderze z pola odległości od osi.
import * as THREE from '../../vendor/three.module.js';
import { clamp, smooth } from '../noise.js';
import { getNoise } from './look.js';

export function roadField(T) {
  const px = Math.min(1.0, 2600 / Math.max(T.maxX - T.minX, T.maxZ - T.minZ)), W = Math.ceil((T.maxX - T.minX) * px), H = Math.ceil((T.maxZ - T.minZ) * px), R = 30;
  const hf = THREE.DataUtils.toHalfFloat, f = new Uint16Array(W * H * 4), best = new Float32Array(W * H).fill(R), h0 = [hf(R), hf(4), hf(1), 0];   // od razu połówki, bo na długich odcinkach pole ma kilka milionów punktów
  for (let i = 0; i < f.length; i += 4) { f[i] = h0[0]; f[i + 1] = h0[1]; f[i + 2] = h0[2]; }
  const rr = Math.ceil(R * px);
  for (let q = 0; q < T.n; q++) {
    const cx = Math.round((T.x[q] - T.minX) * px - 0.5), cz = Math.round((T.z[q] - T.minZ) * px - 0.5), tx = Math.sin(T.h[q]), tz = Math.cos(T.h[q]);
    const a = (q / 96) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a), hw = hf(T.w[q]), hc = hf(cs), hs = hf(sn), ex = q === 0 || q === T.n - 1;
    for (let b = -rr; b <= rr; b++) for (let c = -rr; c <= rr; c++) {
      const X = cx + c, Z = cz + b; if (X < 0 || Z < 0 || X >= W || Z >= H) continue;
      const dx = T.minX + (X + 0.5) / px - T.x[q], dz = T.minZ + (Z + 0.5) / px - T.z[q], al = dx * tx + dz * tz;
      if (Math.abs(al) > 1.1 && !(ex && Math.abs(al) < R)) continue;
      const d = dx * T.nx[q] + dz * T.nz[q], ad = Math.max(Math.abs(d), Math.abs(al) > 1.1 ? Math.abs(al) + 2 : 0), o = Z * W + X;
      if (ad < best[o]) { best[o] = ad; f[o * 4] = hf(Math.abs(al) > 1.1 ? ad : d); f[o * 4 + 1] = hw; f[o * 4 + 2] = hc; f[o * 4 + 3] = hs; }
    }
  }
  const t = new THREE.DataTexture(f, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  t.userData = { min: new THREE.Vector2(T.minX, T.minZ), size: new THREE.Vector2(W / px, H / px) };
  return t;
}

export function terrainMaterial(T, L, field, uniforms, tex) {
  const W = T.winter, m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0 });
  m.defines = { ...m.defines, FARSH: 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { uField: { value: field }, uMin: { value: field.userData.min }, uSize: { value: field.userData.size }, uN: { value: getNoise() }, uAlb: { value: tex.albedo }, uNrm: { value: tex.normal } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aInfo; varying vec3 vW; varying vec2 vInfo; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=(modelMatrix*vec4(position,1.)).xyz; vInfo=aInfo; vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2D uField,uN,uFarSh; uniform vec3 uCarP; uniform vec2 uCarD; uniform sampler2DArray uAlb,uNrm; uniform vec2 uMin,uSize; varying vec3 vW; varying vec2 vInfo; varying vec3 vWN;
      uniform float uShN; float farSh=1.; float gRough=.95; vec3 gN; float gAO=1.; float gIce=0.; uniform sampler2D uRefl; uniform mat4 uReflM; uniform float uReflK;
      // warstwa materiału: dwie skale i obrót łamią powtarzalność kafla
      void lay(float i,vec2 P,float tile,vec2 dx,vec2 dy,float br,out vec3 c,out vec3 n){
        vec2 u=P/tile; vec3 a=vec3(u,i); vec2 du=dx/tile,dv=dy/tile; c=textureGrad(uAlb,a,du,dv).rgb; n=textureGrad(uNrm,a,du,dv).rgb;
        mat2 R=mat2(.766,.643,-.643,.766); vec2 u2=R*P/(tile*2.63)+.37; vec2 d2=R*du/2.63,e2=R*dv/2.63; vec3 c2=textureGrad(uAlb,vec3(u2,i),d2,e2).rgb,n2=textureGrad(uNrm,vec3(u2,i),d2,e2).rgb;
        c=mix(c,c2,br); n.xy=n.xy*2.-1.; vec2 q=n2.xy*2.-1.; q=vec2(q.x*.766+q.y*.643,-q.x*.643+q.y*.766); n.xy=mix(n.xy,q,br); n.z=mix(n.z,n2.z,br); }`)
      .replace('#include <color_fragment>', `
      { vec2 P=vW.xz, dx=dFdx(P)*.5, dy=dFdy(P)*.5; vec2 fu=(P-uMin)/uSize; vec4 f=texture2D(uField,fu); float d=f.r, hw=f.g, ad=abs(d); farSh=texture2D(uFarSh,fu).r;
        vec4 n1=texture2D(uN,P/83.), n2=texture2D(uN,P/17.), n3=texture2D(uN,P/4.3); float dist=length(vW-cameraPosition);
        float a=atan(f.a,f.b)/6.28318, lod=clamp(log2(dist*.055),0.,6.); float st=textureLod(uN,vec2(d*.19+.3,a*4.),lod).r, st2=textureLod(uN,vec2(d*.47+.1,a*7.),lod).g;
        float br=clamp(.32+(n2.g-.5)*1.3,.0,1.), steep=1.-normalize(vWN).y, wob=(n1.r-.5)*1.1;
        // koleiny: dwie główne i jedna „z przejazdu”
        float x1=ad-.84+wob*.2, rut=exp(-x1*x1*16.)*(.55+.6*st); float x2=d-1.6*sin(a*12.5663+n1.g*3.)+wob; rut=max(rut,exp(-x2*x2*20.)*.45*st2);
        float pud=0.; float berm=exp(-pow(ad-hw*.80+(n3.r-.5)*.5,2.)*5.)*.8+exp(-pow(ad-.05,2.)*9.)*.35;
        vec3 cr,nr,c,n; float e=ad-hw+(n2.g-.5)*1.3+(n3.r-.5)*.8; float road;
        ${W ? `
        // warstwa, której i tak nie widać spod drugiej, nie jest próbkowana
        cr=vec3(0.); nr=vec3(0.,0.,1.); c=vec3(0.); n=nr; if(e<.72) lay(0.,P,3.1,dx,dy,br,cr,nr); road=1.-smoothstep(-.35,.45,e+(nr.z-.5)*.5);
        if(road<1.) lay(1.,P,3.4,dx,dy,br,c,n); c*=mix(.93,1.03,n1.g); n.xy*=1.15; gRough=.88;
        cr=mix(cr,cr*mix(vec3(.52,.51,.51),vec3(.40,.35,.30),smoothstep(.45,.75,n2.g)),rut*.9); cr=mix(cr,vec3(.74,.78,.84),berm*.55); cr*=mix(.88,1.08,st);
        if(steep>.24&&road<1.){ vec3 ck,nk; lay(3.,vec2(P.x+P.y*.4,vW.y*1.6+P.y*.3),4.,dx,dy,.3,ck,nk); float k=smoothstep(.36,.52,steep+(n2.r-.5)*.24); c=mix(c,ck*.8,k); n=mix(n,nk,k); }
        c=mix(c,cr,road); n=mix(n,nr,road); gRough=mix(gRough,mix(.80,.34,rut*.75),road);
        float ice=smoothstep(.25,.75,vInfo.y);
        if(ice>0.){ vec3 ci,ni; vec3 c2i,n2i; lay(2.,P,9.,dx,dy,.0,ci,ni); lay(2.,P.yx+7.,27.,dx,dy,.0,c2i,n2i); ci=mix(vec3(.105,.20,.235),mix(ci,c2i,.55),.62)*mix(.75,1.2,n2.r*.5+n1.g*.5); ni=mix(ni,n2i,.5); float sn=smoothstep(.55,.70,n1.g+(n2.r-.5)*.5+smoothstep(5.,10.,ad-hw)*.35); ci=mix(ci,vec3(.55,.66,.73),rut*road*.30); float w=ice*(1.-sn); c=mix(c,ci,w); gIce=w; n.xy=mix(n.xy,ni.xy*.35,w); gRough=mix(gRough,.10+.25*rut*road+.12*n3.g,w); }
        ` : T.desert ? desertGround(T.map.land === 'kanion') : `
        float mid=(1.-smoothstep(.15,.6,ad+(n3.r-.5)*.6))*(1.-smoothstep(2.95,3.45,hw)); cr=vec3(0.); nr=vec3(0.,0.,1.); if(e<3.95) lay(0.,P,2.3,dx,dy,br,cr,nr); road=1.-smoothstep(-.25,.30,e+(nr.z-.5)*.7); float gnd=1.-road*(1.-mid*.8); // warstwa zakryta w całości nie jest próbkowana
        float moss=smoothstep(.36,.66,vInfo.x*.9+(n2.r-.5)*.7+(n1.g-.5)*.4); vec3 cl,nl,cg,ng; c=vec3(0.); n=vec3(0.);
        if(gnd>0.&&moss<.99){ lay(1.,P,2.1,dx,dy,br,cg,ng); cg*=mix(vec3(.82,.92,.78),vec3(1.32,1.16,.86),n1.r*.7+n2.g*.35); c+=cg*(1.-moss); n+=ng*(1.-moss); } if(gnd>0.&&moss>.01){ lay(2.,P,2.6,dx,dy,br,cl,nl); c+=cl*1.15*moss; n+=nl*moss; }
        // piaszczyste pobocze przechodzące w trawę
        float sand=(1.-smoothstep(.0,2.1,e+(n2.r-.5)*2.2+(n.z-.5)*1.4)); c=mix(c,cr*vec3(1.10,1.06,.98),sand*.9); n=mix(n,nr,sand*.9);
        if(steep>.10&&gnd>0.&&ad-hw<16.){ vec3 ck,nk; lay(0.,vec2(P.x+P.y*.5,vW.y*1.7+P.y*.2),2.8,dx,dy,.5,ck,nk); float k=smoothstep(.17,.32,steep+(n2.r-.5)*.14)*(1.-smoothstep(9.,16.,ad-hw)); c=mix(c,ck*vec3(.86,.68,.50),k); n=mix(n,nk,k); }
        float damp=0.; cr*=mix(vec3(.72,.69,.655),vec3(1.30,1.235,1.12),clamp(n1.g*.55+st*.35+n2.r*.35-.12,0.,1.)); { damp=smoothstep(.46,.70,n1.b*.6+n2.g*.5+(n3.r-.5)*.3)*(.35+.65*clamp(rut*1.4,0.,1.))*.8; cr*=1.-damp*vec3(.30,.32,.35); } cr=mix(cr,cr*vec3(.55,.50,.455),clamp(rut*1.15,0.,1.)); cr=mix(cr,cr*1.22,clamp(berm,0.,1.));
        { float pt=smoothstep(.60,.86,n3.g*.62+n2.b*.5)*(1.-smoothstep(hw*.4,hw*.85,ad)); cr*=1.-pt*.13; } nr.xy*=1.-rut*.55; nr.xy*=1.+berm*.4;
        c=mix(c,cr,road*(1.-mid*.8)); n=mix(n,nr,road*(1.-mid*.8)); gRough=mix(.93,mix(.90,.40,damp*damp),road);
        // kałuże w koleinach: gładka tafla odbija niebo
        { float w0=n2.r*.72+n1.g*.28+(exp(-x1*x1*7.)-1.)*.42+(n3.g-.5)*.07, pu=smoothstep(.605,.675,w0)*road; c*=1.-.42*smoothstep(.50,.63,w0)*road; c=mix(c,c*vec3(.50,.50,.52),pu); n=mix(n,vec3(0.,0.,1.),pu*.96); gRough=mix(gRough,.05,pu); pud=pu; }
        float wa=smoothstep(.2,.8,vInfo.y); c*=1.-.55*wa; gRough=mix(gRough,.42,wa*.8);
        `}
        ${T.asphalt ? `
        // tor testowy: asfalt z białymi liniami przy krawędziach, koleiny i kałuże znikają pod nim
        { float on=1.-smoothstep(hw+.05,hw+.2,ad); vec3 as=vec3(.060,.062,.066)*mix(.82,1.18,n3.r)*mix(.9,1.1,n1.g); as*=1.-.28*exp(-pow(ad-1.1+(n1.r-.5),2.)*2.)*st; float ln=smoothstep(hw-.42,hw-.36,ad)*(1.-smoothstep(hw-.18,hw-.12,ad)); as=mix(as,vec3(.62),ln);
          c=mix(c,as,on); n=mix(n,vec3((n3.g-.5)*.08,(n3.b-.5)*.08,1.),on); gRough=mix(gRough,.78,on); road*=1.-on; pud*=1.-on; }
        ` : ''}
        // relief kolein w normalnej: kierunek w poprzek drogi z pochodnej pola
        vec2 lat=vec2(0.); float dr=0.; if(road>.02&&dist<90.){ vec2 px=vec2(.9,0.)/uSize; lat=vec2(texture2D(uField,fu+px).r-d,texture2D(uField,fu+px.yx*uSize.x/uSize.y).r-d); lat/=max(length(lat),1e-3); float s1=sign(d); dr=(x1*32.*exp(-x1*x1*16.)*(.55+.6*st)*s1+x2*40.*exp(-x2*x2*20.)*.45*st2)*-.075; dr*=road*(1.-pud); }
        float far=1.-smoothstep(25.,140.,dist)*.6; gN=normalize(vWN+vec3(n.x*far*1.05-lat.x*dr,0.,n.y*far*1.05-lat.y*dr));
        gAO=1.-vInfo.x*(1.-road*.7)*${W ? '.30' : T.desert ? '.35' : '.50'}; diffuseColor.rgb*=c*mix(1.,gAO,.35);
        // przyciemnienie pod podwoziem
        { vec2 q=vW.xz-uCarP.xy, k=vec2(abs(dot(q,uCarD.yx*vec2(1.,-1.))),abs(dot(q,uCarD))); if(k.x<3.&&k.y<4.){ vec2 b=k-vec2(.62,1.75); float o=length(max(b,0.))+min(max(b.x,b.y),0.); float w=(1.-smoothstep(-.35,.62,o))*uCarP.z; gAO*=1.-.88*w; diffuseColor.rgb*=1.-.35*w; } } }
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=gAO*.8;')
      // tafla lodu odbija las, niebo i auto; im płaściej się patrzy, tym mocniej
      .replace('#include <fog_fragment>', `#include <fog_fragment>
      if(gIce>0.&&uReflK>0.){ vec4 q=uReflM*vec4(vW,1.); float F=.04+.96*pow(1.-max(0.,dot(gN,normalize(cameraPosition-vW))),5.); gl_FragColor.rgb=mix(gl_FragColor.rgb,texture2D(uRefl,q.xy/q.w+gN.xz*.025).rgb,gIce*uReflK*clamp(F*2.+.08,0.,.62)); }`);
    // śnieg nie jest ścianą: światło wchodzi w niego i wychodzi obok, więc cień na zaspie jest błękitny, a pod słońce brzeg świeci
    if (W) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 sv=normalize((viewMatrix*vec4(${L.sun.map((v) => v.toFixed(3))},0.)).xyz); float nl=dot(normal,sv), wrap=max(0.,(nl+.7)/1.7)-max(0.,nl), back=pow(max(0.,dot(-normalize(vViewPosition),sv)),6.);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.42,.66,1.0)*vec3(${L.sunRGB.map((v) => v.toFixed(3))})*(wrap*.16+back*.07)*farSh*gAO*(1.-gIce); }`);
  };
  return m;
}

// Pustynia: szutrowa droga nawiana piaskiem, wydmy albo spękana glina, a na stromiznach warstwowy piaskowiec
const desertGround = (red) => `
        cr=vec3(0.); nr=vec3(0.,0.,1.); c=vec3(0.); n=nr; if(e<1.2) lay(0.,P,2.3,dx,dy,br,cr,nr); road=1.-smoothstep(-.45,.75,e+(nr.z-.5)*.7);
        cr*=${red ? 'vec3(1.62,1.10,.80)' : 'vec3(1.66,1.34,1.04)'}*mix(.86,1.14,clamp(n1.g*.55+st*.35+n2.r*.35-.12,0.,1.));
        if(road<1.){ float hard=${red ? 'smoothstep(.40,.60,n1.r*.6+n2.g*.4)' : 'smoothstep(.70,.84,n1.g*.7+n2.r*.3)*.7'}; vec3 cs,ns; if(hard<.99){ lay(1.,P,3.6,dx,dy,br*.35,cs,ns); c+=cs*(1.-hard); n=mix(n,ns,1.-hard); } if(hard>.01){ lay(2.,P,3.0,dx,dy,br,cs,ns); c+=cs*hard; n=mix(n,ns,hard); }
          c*=${red ? 'vec3(1.04,.84,.68)' : 'vec3(1.0)'}*mix(.88,1.10,n1.g);
          // suche krzewy, których z tej odległości nie warto rysować osobno
          float bs=smoothstep(.76,.86,n3.g*.7+n2.b*.42)*smoothstep(50.,110.,dist)*(1.-smoothstep(.10,.2,steep))*smoothstep(2.,8.,e); c=mix(c,vec3(.17,.135,.065),bs*.55);
          float k=smoothstep(${red ? '.13,.24' : '.24,.36'},steep+(n2.r-.5)*.12); if(k>0.){ vec3 ck,nk; vec2 wall=vec2(abs(vWN.x)>abs(vWN.z)?P.y:P.x,vW.y*1.25); lay(3.,wall,5.5,dx,dy,.35,ck,nk); float y=vW.y+(n1.r-.5)*5.+(n2.g-.5)*1.2; float bd=.5+.5*sin(y*1.35+sin(y*.43)*2.2); vec3 sc=mix(vec3(.47,.185,.085),vec3(.66,.375,.215),bd); sc=mix(sc,vec3(.74,.55,.38),smoothstep(.93,1.,sin(y*.62+1.3))*.7); float l=dot(ck,vec3(.33)); ck=sc*clamp(l*5.2,.42,1.5); ck*=mix(.72,1.,smoothstep(.12,.4,abs(fract(y*.42)-.5)*2.)); c=mix(c,ck,k); n=mix(n,nk,k); } }
        cr=mix(cr,cr*vec3(.80,.74,.68),clamp(rut*.9,0.,1.)); cr=mix(cr,c*1.02,clamp(berm*.55+smoothstep(.58,.76,n2.r*.6+n1.r*.4)*.5,0.,.8)); nr.xy*=1.-rut*.5;
        c=mix(c,cr,road); n=mix(n,nr,road); gRough=.94;
        `;

export function* buildTerrain(T, L, lists, field, uniforms, tex) {
  // mapa gęstości koron -> cień ściółki
  const DC = 4, dw = Math.ceil((T.maxX - T.minX) / DC), dh = Math.ceil((T.maxZ - T.minZ) / DC), dens = new Float32Array(dw * dh);
  lists.forEach((l, t) => { if (t > 3) return; for (const o of l) { const cx = (o.x - T.minX) / DC, cz = (o.z - T.minZ) / DC; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const X = Math.round(cx) + a, Z = Math.round(cz) + b; if (X < 0 || Z < 0 || X >= dw || Z >= dh) continue; const dd = (X - cx) ** 2 + (Z - cz) ** 2; dens[Z * dw + X] += 0.55 * o.sc * Math.exp(-dd / 1.3); } } });
  const aoAt = (x, z) => { const fx = clamp((x - T.minX) / DC, 0, dw - 1.01), fz = clamp((z - T.minZ) / DC, 0, dh - 1.01), a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, o = b * dw + a; return clamp((dens[o] * (1 - u) + dens[o + 1] * u) * (1 - v) + (dens[o + dw] * (1 - u) + dens[o + dw + 1] * u) * v, 0, 1); };
  const group = new THREE.Group(), mat = terrainMaterial(T, L, field, uniforms, tex), S = 64, P = {};
  const nx = Math.ceil((T.maxX - T.minX) / S), nz = Math.ceil((T.maxZ - T.minZ) / S);
  let cnt = 0, tris = 0; const far = new Map(), fine = [];
  for (let cz = 0; cz < nz; cz++) for (let cx = 0; cx < nx; cx++) {
    const x0 = T.minX + cx * S, z0 = T.minZ + cz * S; let md = 1e9;
    for (let b = 0; b <= 8; b++) for (let a = 0; a <= 8; a++) md = Math.min(md, T.roughDist(x0 + a * 8, z0 + b * 8));
    const N = md < 16 ? 40 : md < 62 ? 16 : T.desert ? 8 : md < 1e4 ? 6 : 3, st = S / N, M = N + 3;
    const h = new Float32Array(M * M); for (let b = 0; b < M; b++) for (let a = 0; a < M; a++) h[b * M + a] = T.heightAt(x0 + (a - 1) * st, z0 + (b - 1) * st);
    const V = (N + 1) * (N + 1), pos = [], nor = [], inf = [], idx = [];
    for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) {
      const o = (b + 1) * M + a + 1, x = x0 + a * st, z = z0 + b * st; pos.push(x, h[o], z);
      const X = h[o - 1] - h[o + 1], Z = h[o - M] - h[o + M], Y = 2 * st, l = Math.hypot(X, Y, Z); nor.push(X / l, Y / l, Z / l);
      let sf = 0; if (md < 62) { const p = T.project(x, z, P); if (p.i >= 0) { if (p.surf === 1) sf = 1 - smooth(27, 40, Math.abs(p.d)); else if (p.surf === 2) sf = 1 - smooth(5, 9, Math.abs(p.d)); } }
      inf.push(aoAt(x, z), sf);
    }
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { const o = b * (N + 1) + a; if ((a + b) & 1) idx.push(o, o + N + 1, o + 1, o + 1, o + N + 1, o + N + 2); else idx.push(o, o + N + 1, o + N + 2, o, o + N + 2, o + 1); }
    // fartuch zasłaniający szczeliny między poziomami szczegółów
    const edge = []; for (let a = 0; a <= N; a++) edge.push(a); for (let b = 1; b <= N; b++) edge.push(b * (N + 1) + N); for (let a = N - 1; a >= 0; a--) edge.push(N * (N + 1) + a); for (let b = N - 1; b >= 0; b--) edge.push(b * (N + 1));
    // rzadsza wersja kawałka przy drodze: te same wierzchołki, co czwarty; używana z daleka
    let low = null; if (N === 40) { low = []; const q = 4; for (let b = 0; b < N; b += q) for (let a = 0; a < N; a += q) { const o = b * (N + 1) + a, d = q * (N + 1); low.push(o, o + d, o + d + q, o, o + d + q, o + q); } for (let i = q; i < edge.length; i += q) low.push(edge[i - q], edge[i], V + i, edge[i - q], V + i, V + i - q); }
    const base = V; edge.forEach((e, i) => { pos.push(pos[e * 3], pos[e * 3 + 1] - 2.5, pos[e * 3 + 2]); nor.push(nor[e * 3], nor[e * 3 + 1], nor[e * 3 + 2]); inf.push(inf[e * 2], inf[e * 2 + 1]); if (i) idx.push(edge[i - 1], edge[i], base + i, edge[i - 1], base + i, base + i - 1); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(inf, 2)); g.setIndex(idx); g.computeBoundingSphere();
    if (low) fine.push({ g, hi: g.index, lo: new THREE.BufferAttribute(new Uint16Array(low), 1), x: x0 + S / 2, z: z0 + S / 2, far: false });
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.renderOrder = 1; if (N < 40) { const k = (cx >> 2) + ',' + (cz >> 2); if (!far.has(k)) far.set(k, []); far.get(k).push(g); } else group.add(m); tris += idx.length / 3;
    if (++cnt % 12 === 0) yield cnt / (nx * nz);
  }
  // rzadkie kawałki z dala od drogi łączą się po 16, żeby nie mnożyć wywołań rysowania; grunt rysuje się po autach i drzewach (renderOrder)
  for (const l of far.values()) { const g = merge(l), m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 1; group.add(m); }
  group.userData.lod = (p) => { for (const f of fine) { const d = Math.hypot(f.x - p.x, f.z - p.z), w = f.far ? d > 250 : d > 280; if (w !== f.far) { f.far = w; f.g.setIndex(w ? f.lo : f.hi); } } }; group.userData.tris = tris; group.userData.mat = mat; return group;
}

// Dalekie wydmy i płaskowyże poza światem gry. W lesie krawędź zasłaniają drzewa, na pustyni nic, więc grunt musi iść aż po mgłę.
export function horizon(T, mat) {
  const D = [0, 14, 30, 52, 80, 115, 155, 200, 250, 305, 365, 430, 500, 580, 670, 770, 880, 1000, 1140, 1300, 1500, 1750, 2100, 2600], g = new THREE.Group(), W = T.maxX - T.minX, H = T.maxZ - T.minZ, edge = [], step = 26, I = 3;
  // obrys: cztery boki cofnięte o parę metrów do środka i cztery wachlarze w narożnikach
  const side = (x0, z0, x1, z1, nx, nz) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / step); for (let i = 0; i <= n; i++) edge.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, nx, nz]); };
  const fan = (x, z, a) => { for (let i = 1; i < 9; i++) { const q = a + (i / 9) * Math.PI / 2; edge.push([x, z, Math.sin(q), -Math.cos(q)]); } }, a = T.minX + I, b = T.maxX - I, c = T.minZ + I, d = T.maxZ - I;
  side(a, c, b, c, 0, -1); fan(b, c, 0); side(b, c, b, d, 1, 0); fan(b, d, Math.PI / 2); side(b, d, a, d, 0, 1); fan(a, d, Math.PI); side(a, d, a, c, -1, 0); fan(a, c, Math.PI * 1.5); edge.push(edge[0]);
  let avg = 0; for (let q = 0; q < T.n; q += 50) avg += T.y[q]; avg /= Math.ceil(T.n / 50);
  const at = (e, r) => { const x = e[0] + e[2] * r, z = e[1] + e[3] * r, t = smooth(0, 700, r); return [x, (T.baseAt(e[0], e[1]) - T.wild(e[0], e[1], 150)) * (1 - t) + avg * t + T.wild(x, z, 150 + r) * (1 + smooth(300, 1600, r) * 0.7), z]; };
  const K = 60, v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  for (let s = 0; s < edge.length - 1; s += K) {
    const m = Math.min(K, edge.length - 1 - s), p = [], nor = [], idx = [], w = D.length;
    for (let i = 0; i <= m; i++) for (let j = 0; j < w; j++) { const e = edge[s + i], q = at(e, D[j]); p.push(...q); const ex = 6, hx = T.wild(q[0] + ex, q[2], 150 + D[j]) - T.wild(q[0] - ex, q[2], 150 + D[j]), hz = T.wild(q[0], q[2] + ex, 150 + D[j]) - T.wild(q[0], q[2] - ex, 150 + D[j]); v1.set(-hx, 2 * ex, -hz).normalize(); nor.push(v1.x, v1.y, v1.z); }
    for (let i = 0; i < m; i++) for (let j = 0; j < w - 1; j++) { const o = i * w + j; idx.push(o, o + 1, o + w, o + w, o + 1, o + w + 1); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setAttribute('aInfo', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2)); G.setIndex(idx); G.computeBoundingSphere();
    // kolejność trójkątów zależy od kierunku obrysu; grunt ma patrzeć w górę
    v1.set(p[3] - p[0], p[4] - p[1], p[5] - p[2]); v2.set(p[w * 3] - p[0], p[w * 3 + 1] - p[1], p[w * 3 + 2] - p[2]); if (v1.cross(v2).y < 0) for (let i = 0; i < idx.length; i += 3) { const k = G.index.array; [k[i], k[i + 1]] = [k[i + 1], k[i]]; }
    const M = new THREE.Mesh(G, mat); M.receiveShadow = false; M.matrixAutoUpdate = false; M.renderOrder = 1; g.add(M);
  }
  return g;
}

function merge(list) {
  if (list.length === 1) return list[0]; const o = new THREE.BufferGeometry(), idx = []; let b = 0;
  for (const g of list) { for (const i of g.index.array) idx.push(b + i); b += g.attributes.position.count; }
  for (const k of ['position', 'normal', 'aInfo']) { const w = list[0].attributes[k].itemSize, a = new Float32Array(b * w); let n = 0; for (const g of list) { a.set(g.attributes[k].array, n); n += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(a, w)); }
  o.setIndex(idx); o.computeBoundingSphere(); for (const g of list) g.dispose(); return o;
}
