// Obróbka obrazu jak w aparacie: SSAO, poświata, promienie słońca, rozmycie ruchu, krzywa AgX, ziarno.
import * as THREE from '../../vendor/three.module.js';
import { getNoise } from '../trasa/look.js';

const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const sh = (u, f, d = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: VS, fragmentShader: f, defines: d });
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }, FAR = new THREE.Matrix4().makeTranslation(1e6, 1e6, 1e6);
export class Post {
  constructor(renderer, L) {
    this.r = renderer; this.prev = new THREE.Matrix4(); this.first = true; this.blur = 1; this.soft = 1; this.ao = true; this.bloom = true; this.sun = new THREE.Vector3(...L.sun);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const V = (v) => ({ value: v }), M4 = () => V(new THREE.Matrix4());
    this.mAO = sh({ tD: V(null), uP: M4(), uI: M4(), uR: V(new THREE.Vector2()) }, `
      uniform sampler2D tD; uniform mat4 uP,uI; uniform vec2 uR; varying vec2 v; 
      vec3 vp(vec2 q){ float z=texture2D(tD,q).r; vec4 p=uI*vec4(q*2.-1.,z*2.-1.,1.); return p.xyz/p.w; }
      void main(){ float z=texture2D(tD,v).r; if(z>=.99999){ gl_FragColor=vec4(1.,1.,0.,1.); return; } vec3 p=vp(v); vec2 e=1./uR; vec3 a=vp(v+vec2(e.x,0.)),b=vp(v-vec2(e.x,0.)),c=vp(v+vec2(0.,e.y)),d=vp(v-vec2(0.,e.y));
        vec3 dx=abs(a.z-p.z)<abs(b.z-p.z)?a-p:p-b, dy=abs(c.z-p.z)<abs(d.z-p.z)?c-p:p-d; vec3 n=normalize(cross(dx,dy));
        float ph=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853, R=mix(.55,1.6,smoothstep(4.,40.,-p.z)), rs=R*uP[1][1]*.5/max(1.,-p.z), oc=0.;
        for(int i=0;i<10;i++){ float f=(float(i)+.5)/10., t=ph+float(i)*2.399963; vec2 o=vec2(cos(t),sin(t))*sqrt(f)*rs; o.x*=uR.y/uR.x; vec3 q=vp(v+o)-p; float l=dot(q,q); oc+=max(0.,dot(q,n)-.02+p.z*.0012)/(l+.04)*smoothstep(R*R*1.6,0.,l)*sqrt(l+.0001); }
        gl_FragColor=vec4(clamp(1.-oc*.30,0.,1.),-p.z/200.,0.,1.); }`);
    this.mAOb = sh({ t: V(null), e: V(new THREE.Vector2()) }, 'uniform sampler2D t; uniform vec2 e; varying vec2 v; void main(){ vec2 c=texture2D(t,v).rg; float s=c.r,w=1.; for(int i=-3;i<=3;i++){ if(i==0) continue; vec2 q=texture2D(t,v+e*float(i)).rg; float k=max(0.,1.-abs(q.g-c.g)*200./(.25+c.g*8.)); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }');
    this.mDown = sh({ t: V(null), e: V(new THREE.Vector2()), k: V(0) }, 'uniform sampler2D t; uniform vec2 e; uniform float k; varying vec2 v; vec3 s(vec2 o){ return min(texture2D(t,v+o*e).rgb,vec3(60.)); } void main(){ vec3 c=(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.25; if(k>.5){ float l=max(c.r,max(c.g,c.b)); c*=max(0.,l-2.2)/(l+1.5); } gl_FragColor=vec4(c,1.); }');
    this.mUp = sh({ t: V(null), e: V(new THREE.Vector2()) }, 'uniform sampler2D t; uniform vec2 e; varying vec2 v; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) c+=texture2D(t,v+vec2(x,y)*e).rgb*(x==0?2.:1.)*(y==0?2.:1.); gl_FragColor=vec4(c/16.,1.); }'); this.mUp.blending = THREE.AdditiveBlending; this.mUp.transparent = true;
    this.mRay = sh({ tC: V(null), tD: V(null), uS: V(new THREE.Vector2()), uA: V(1) }, 'uniform sampler2D tC,tD; uniform vec2 uS; uniform float uA; varying vec2 v; void main(){ vec2 d=(uS-v)*.055; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 c=vec3(0.); float w=1.; vec2 p=v+d*j; for(int i=0;i<16;i++){ float z=step(.99999,texture2D(tD,p).r); c+=min(texture2D(tC,p).rgb,vec3(5.))*z*w*smoothstep(.75,.0,length((p-uS)*vec2(uA,1.))); w*=.94; p+=d; } gl_FragColor=vec4(c/16.,1.); }');
    // Składanie obrazu z kolejnych klatek (TAAU). Każda klatka jest przesunięta o ułamek piksela, a shader dokłada ją do poprzednich w pełnej
    // rozdzielczości ekranu. Daje gładkie krawędzie i więcej szczegółów niż MSAA, które na zintegrowanej karcie zabierało jedną trzecią klatki.
    this.mTA = sh({ tC: V(null), tD: V(null), tA: V(null), tH: V(null), uR: V(new THREE.Vector2()), uO: V(new THREE.Vector2()), uJ: V(new THREE.Vector2()), uWP: M4(), uCL: M4(), uCP: M4(), uNew: V(1), uAO: V(1) }, `
      precision highp sampler2D; uniform sampler2D tC,tD,tA,tH; uniform vec2 uR,uO,uJ; uniform mat4 uWP,uCL,uCP; uniform float uNew,uAO; varying vec2 v;
      vec3 tm(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 un(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),.004); }
      vec3 yc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); } vec3 rg(vec3 c){ float t=c.x-c.z; return vec3(t+c.y,c.x+c.z,t-c.y); }
      float hA=1.; vec3 hist(vec2 u){ vec2 e=1./uO,p=u*uO,b=floor(p-.5)+.5,f=p-b; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2; vec2 a=(b-1.)*e,m=(b+w2/w)*e,z=(b+2.)*e;
        vec4 qa=texture2D(tH,m); hA=qa.a; vec3 q=qa.rgb,A=texture2D(tH,vec2(m.x,a.y)).rgb,B=texture2D(tH,vec2(a.x,m.y)).rgb,C=texture2D(tH,vec2(z.x,m.y)).rgb,D=texture2D(tH,vec2(m.x,z.y)).rgb,r=q*w.x*w.y+A*w.x*w0.y+B*w0.x*w.y+C*w3.x*w.y+D*w.x*w3.y; return clamp(r/(w.x*w.y+w.x*w0.y+w0.x*w.y+w3.x*w.y+w.x*w3.y),min(q,min(min(A,B),min(C,D))),max(q,max(max(A,B),max(C,D)))); }
      void main(){ vec2 P=v*uR+uJ; ivec2 b=ivec2(floor(P)),M=ivec2(uR)-1; vec2 f=P-vec2(b)-.5; float A=uAO>.5?mix(1.,texture2D(tA,P/uR).r,.85):1.; vec3 acc=vec3(0.),m1=vec3(0.),m2=vec3(0.),lo=vec3(9.),hi=vec3(-9.); float ws=0.,z=1.,al=1.,own=0.;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 q=clamp(b+ivec2(x,y),ivec2(0),M); vec4 s=texelFetch(tC,q,0); vec3 c=yc(tm(min(s.rgb*A,vec3(200.)))); vec2 d=vec2(x,y)-f; float w=exp(-3.2*dot(d,d)); acc+=c*w; ws+=w; own+=s.a*w; m1+=c; m2+=c*c; lo=min(lo,c); hi=max(hi,c);
          if((x+y&1)==0){ float k=texelFetch(tD,q,0).r; if(k<z){ z=k; al=s.a; } } if(x==0&&y==0&&z>=.99999) al=s.a; }
        acc/=ws; own/=ws; m1/=9.; vec3 sd=sqrt(max(m2/9.-m1*m1,vec3(0.)));
        // skąd ten punkt przyszedł: świat według ruchu kamery, a własne auto według swojego
        vec4 C=vec4(v*2.-1.,z*2.-1.,1.),p=uWP*C; float a=.075; if(al<.5){ vec4 l=uCL*C; l/=l.w; if(all(lessThan(abs(l.xyz),vec3(1.35,1.9,3.1)))) p=uCP*l; else a=.3; }
        vec2 u=p.xy/p.w*.5+.5; vec3 o=acc; if(uNew<.5&&p.w>0.&&u==clamp(u,vec2(0.),vec2(1.))){ float mv=length((u-v)*uO); float fa=smoothstep(1.5,12.,mv); vec3 h=yc(hist(u)),e=max(sd*mix(1.35,.7,fa),vec3(.0015)); float lz=al<.5?0.:1.-smoothstep(.3,2.2,mv); // na lakierze odbicia zmieniają się co klatkę, więc historia nie dostaje luzu
          vec3 n0=mix(max(m1-e,lo),min(lo,m1-e),lz),n1=mix(min(m1+e,hi),max(hi,m1+e),lz),mid=.5*(n0+n1),ex=.5*(n1-n0)+1e-5,q=(h-mid)/ex; float k=max(1.,max(abs(q.x),max(abs(q.y),abs(q.z)))); h=mid+(h-mid)/k; float cl=smoothstep(1.,1.8,k)*(1.-smoothstep(.015,.06,sd.x)); h=clamp(h+(acc-m1)*cl,lo,hi); // środek liczony z trzech na trzy próbek skacze co piksel obrazu wewnętrznego i na gładkich polach robił kratkę
          // próbka z tej klatki waży tyle, ile jej blisko do piksela ekranu; gdy historia nie pasuje do kadru, waży równo, bo inaczej zostaje kratka
          a*=mix(.25+1.5*exp(-2.4*dot(f,f)),1.,max(fa,cl)); a=clamp(a+.22*fa+.08*cl,.02,1.); o=mix(h,acc,a); own=mix(hA,own,max(a,.2)); }
        gl_FragColor=vec4(max(rg(o),vec3(0.)),own); }`);
    this.mat = sh({ tC: V(null), tD: V(null), tA: V(null), tB: V(null), tR: V(null), uInv: M4(), uPrev: M4(), uBlur: V(1), toneMappingExposure: V(L.exposure), uSat: V(L.sat), uHit: V(0), uAsp: V(1), uFade: V(0), uTint: V(new THREE.Vector3(...L.tint)), uAO: V(1), uBl: V(1), uRay: V(0), uSunC: V(new THREE.Vector3()), uPx: V(new THREE.Vector2()), uT: V(0), uGlow: V(1), uAA: V(1), uUp: V(0), uTA: V(0), uJ: V(new THREE.Vector2()), uN: V(getNoise()), uMi: V(Array.from({ length: 6 }, () => new THREE.Vector4())), uMn: V(0), uMk: V(0), uMc: V(new THREE.Vector3()), uMs: V(new THREE.Vector3()), uSun: V(new THREE.Vector3()), uEye: V(new THREE.Vector3()), uTime: V(0), uLamp: V(new THREE.Vector4()), uBp: V(new THREE.Vector3()), uBd: V(new THREE.Vector3(0, 0, 1)), uBk: V(0) }, `
      uniform sampler2D tC,tD,tA,tB,tR; uniform mat4 uInv,uPrev; uniform float uBlur,uSat,uHit,uAsp,uFade,uAO,uBl,uRay,uT,uAA; uniform vec3 uTint,uSunC; uniform vec2 uPx; varying vec2 v; uniform float uUp,uTA; uniform vec2 uJ; uniform sampler2D uN; uniform vec4 uMi[6],uLamp; uniform float uMn,uMk,uTime; uniform vec3 uMc,uMs,uSun,uEye,uBp,uBd; uniform float uBk,uGlow;
      ${THREE.ShaderChunk.tonemapping_pars_fragment.replace(/#ifndef saturate[\s\S]*?#endif/, '#define saturate( a ) clamp( a, 0.0, 1.0 )')}
      // miejscowa mgła: spłaszczone kule, całkowane dokładnie wzdłuż promienia, więc nie ma warstw ani ziarna
      vec3 mist(vec3 c,float z){ vec4 q=uInv*vec4(v*2.-1.,z*2.-1.,1.); vec3 P=q.xyz/q.w-uEye; float D=z>=.99999?400.:length(P); vec3 rd=normalize(P); float s=0.;
        for(int i=0;i<6;i++){ if(float(i)>=uMn) break; vec4 m=uMi[i]; vec3 R=vec3(m.w,m.w*.17,m.w); vec3 o=(uEye-m.xyz)/R,d=rd/R; float L=length(d),nd=D*L; d/=L; float b=dot(o,d),k=dot(o,o)-1.,h=b*b-k; if(h<=0.) continue; h=sqrt(h); float t1=-b-h,t2=-b+h; if(t2<0.||t1>nd) continue; t1=max(t1,7.*L); t2=min(t2,nd); if(t2<=t1) continue; // pierwsze 7 m zostaje czyste, żeby auto nie bladło
         
          float i1=-(k*t1+b*t1*t1+t1*t1*t1/3.),i2=-(k*t2+b*t2*t2+t2*t2*t2/3.); vec3 w=uEye+rd*((t1+min(t2,t1+30.*L))*.5/L); float n=textureLod(uN,w.xz*.013+vec2(uTime*.006,w.y*.03),1.).r*.65+textureLod(uN,w.xz*.047-vec2(uTime*.011,0.),1.).g*.35; s+=max(0.,i2-i1)/L*mix(.45,1.3,smoothstep(.25,.75,n)); }
        if(s<=0.) return c; float a=min(.86,1.-exp(-s*uMk)); vec3 f=mix(uMc,uMs,pow(max(0.,dot(rd,uSun)),6.)*.7);
        if(uLamp.w>0.){ vec3 e=uLamp.xyz-uEye; float t=clamp(dot(e,rd),0.,D); e-=rd*t; f+=vec3(1.,.82,.55)*uLamp.w/(1.+dot(e,e)*.05); } return mix(c,f,a); }
      // snop reflektorów w powietrzu: osiem próbek wzdłuż promienia w stożku lampy, przesuniętych szumem, a resztę wygładza składanie klatek
      vec3 beam(vec3 c,float z){ vec4 q=uInv*vec4(v*2.-1.,z*2.-1.,1.); vec3 P=q.xyz/q.w-uEye; float D=length(P); vec3 rd=P/D; float far=min(z>=.99999?48.:D,48.), st=far/8.;
        float t=st*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uTime*7.), s=0.;
        for(int i=0;i<8;i++){ vec3 r=uEye+rd*t-uBp; float l=length(r)+.001, k=smoothstep(.86,.975,dot(r,uBd)/l); s+=k*st/(6.+l*l*.12); t+=st; }
        float n=textureLod(uN,(uEye+rd*min(far,14.)).xz*.09+uTime*.21,1.).r; return c+vec3(1.,.86,.62)*s*uBk*(.6+.8*n); }
      float lm(vec3 c){ return dot(c/(1.+c),vec3(.3,.6,.1)); }
      // Catmull-Rom w pięciu próbkach: obraz z niższej rozdzielczości nie rozlewa się jak przy zwykłym rozciąganiu
      vec3 cub(vec2 u){ vec2 s=1./uPx,p=u*s,b=floor(p-.5)+.5,f=p-b; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2; vec2 a=(b-1.)*uPx,m=(b+w2/w)*uPx,z=(b+2.)*uPx;
        vec3 q=texture2D(tC,m).rgb,lo=min(q,texture2D(tC,b*uPx).rgb),hi=max(q,texture2D(tC,(b+1.)*uPx).rgb); vec3 r=q*w.x*w.y+texture2D(tC,vec2(m.x,a.y)).rgb*w.x*w0.y+texture2D(tC,vec2(a.x,m.y)).rgb*w0.x*w.y+texture2D(tC,vec2(z.x,m.y)).rgb*w3.x*w.y+texture2D(tC,vec2(m.x,z.y)).rgb*w.x*w3.y; float k=w.x*w.y+w.x*w0.y+w0.x*w.y+w3.x*w.y+w.x*w3.y; return clamp(r/k,lo*.8,hi*1.25); }
      vec4 tx(vec2 u){ vec4 c=texture2D(tC,u); if(uTA>.5) c.rgb/=max(1.-max(c.r,max(c.g,c.b)),.004); return c; }
      void main(){ vec4 c0=tx(v); vec3 c=uUp>.5?cub(v):c0.rgb; float z=texture2D(tD,v+uJ).r;
        // bez MSAA krawędzie wygładza rozmycie wzdłuż krawędzi (jak FXAA), liczone w tym samym przebiegu
        if(uAA>.5){ vec2 e=uPx*.75; float m=lm(c),a=lm(texture2D(tC,v+vec2(-e.x,-e.y)).rgb),b=lm(texture2D(tC,v+vec2(e.x,-e.y)).rgb),g=lm(texture2D(tC,v+vec2(-e.x,e.y)).rgb),h=lm(texture2D(tC,v+e).rgb); float lo=min(m,min(min(a,b),min(g,h))),hi=max(m,max(max(a,b),max(g,h)));
          if(hi-lo>max(.025,hi*.11)){ vec2 d=vec2((g+h)-(a+b),(a+g)-(b+h)); d=clamp(d/(min(abs(d.x),abs(d.y))+max((a+b+g+h)*.03,.008)),-6.,6.)*uPx; vec3 p=.5*(texture2D(tC,v-d*.1667).rgb+texture2D(tC,v+d*.1667).rgb),q=p*.5+.25*(texture2D(tC,v-d*.5).rgb+texture2D(tC,v+d*.5).rgb); float l=lm(q); c=l<lo||l>hi?p:q; } }
        // Wyostrzenie zależne od kontrastu: mocne na fakturze, słabe na gotowych krawędziach, więc bez jasnych obwódek. Z odległością gaśnie, jak ostrość w powietrzu.
        float near=1.; { vec4 q=uInv*vec4(v*2.-1.,z*2.-1.,1.); near=1./(1.+length(q.xyz/q.w-uEye)*.012); }
        { vec3 m=c/(1.+c),s=vec3(0.),lo=m,hi=m,t; vec2 e=uPx; t=tx(v+vec2(e.x,0.)).rgb; t/=1.+t; s+=t; lo=min(lo,t); hi=max(hi,t); t=tx(v-vec2(e.x,0.)).rgb; t/=1.+t; s+=t; lo=min(lo,t); hi=max(hi,t); t=tx(v+vec2(0.,e.y)).rgb; t/=1.+t; s+=t; lo=min(lo,t); hi=max(hi,t); t=tx(v-vec2(0.,e.y)).rgb; t/=1.+t; s+=t; lo=min(lo,t); hi=max(hi,t);
          vec3 w=-sqrt(clamp(min(lo,1.-hi)/max(hi,1e-4),0.,1.))*mix(.06,uAA>.5?.12:uTA>.5?.2:.17,near); m=clamp((m+s*w)/(1.+4.*w),0.,.985); c=m/(1.-m); }
        // kontrast lokalny tylko z bliska i delikatnie
        { vec2 e=uPx*5.; float w=lm((tx(v+e*vec2(1.,.4)).rgb+tx(v+e*vec2(-.4,1.)).rgb+tx(v+e*vec2(-1.,-.4)).rgb+tx(v+e*vec2(.4,-1.)).rgb)*.25),m=lm(c); c*=1.+clamp((m-w)*.5,-.06,.06)*near*step(z,.99999); }
        if(uBlur>0. && c0.a>.35){ vec4 w=uInv*vec4(v*2.-1.,z*2.-1.,1.); w/=w.w; vec4 p=uPrev*w; vec2 vel=(v-(p.xy/p.w*.5+.5))*uBlur*smoothstep(.05,.45,length((v-.5)*vec2(min(uAsp,1.8)*.6,1.))); float l=length(vel); vel*=min(1.,.022/max(l,1e-5)); // środek kadru, na który patrzy kierowca, zostaje ostry
          if(l>.0008){ float dz=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; float tw=1.; c=min(c,vec3(12.)); for(int i=1;i<10;i++){ vec2 q=v-vel*((float(i)+dz)/9.-.5); vec4 s=tx(q); float k=step(.35,s.a); c+=min(s.rgb,vec3(12.))*k; tw+=k; } c/=tw; } }
        if(uAO>.5) c*=mix(1.,texture2D(tA,v).r,.85*step(z,.99999));
        if(uMn>.5) c=mist(c,z);
        if(uBk>0.) c=beam(c,z);
        if(uBl>.5) c+=texture2D(tB,v).rgb*.055*uGlow; c+=texture2D(tR,v).rgb*uRay*uSunC;
        c=AgXToneMapping(c*uTint*2.0); 
        c=c*c*(3.-2.*c)*.38+c*.62; float g=dot(c,vec3(.2126,.7152,.0722)); c=max(vec3(0.),mix(vec3(g),c,uSat*1.16)); c=pow(c,vec3(1.05));
        vec2 q=(v-.5)*vec2(min(1.,uAsp),1.); c*=1.-dot(q,q)*.38; c=mix(c,vec3(.55,.05,.03),uHit*smoothstep(.2,.75,length(v-.5))*.5); c*=1.-uFade;
        c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c)); float gr=fract(sin(dot(gl_FragCoord.xy+uT*61.7,vec2(12.9898,78.233)))*43758.5453)-.5; gl_FragColor=vec4(c+gr*.006,1.); }`);
  }
  look(L) { this.sun.set(...L.sun); const u = this.mat.uniforms; u.toneMappingExposure.value = L.exposure; u.uSat.value = L.sat; u.uTint.value.set(...L.tint); u.uSunC.value.set(...L.sunRGB).multiplyScalar(1 / 18); }
  // miasto: pora dnia zmienia się w czasie jazdy
  dawn(L) { this.sun.set(...L.sun); const u = this.mat.uniforms; u.toneMappingExposure.value = L.exposure; u.uTint.value.set(...L.tint); u.uSunC.value.set(...L.sunRGB).multiplyScalar(1 / 18); u.uMc.value.set(...L.fog); u.uMs.value.set(...L.fogSun); u.uSun.value.set(...L.sun); }
  // płaty mgły dla odcinka; w garażu wyłączone
  // shader zna 6 płatów mgły; na długich odcinkach są to te najbliżej auta
  // w mieście płaty dalsze niż 420 m odpadają, więc na ulicach mgła nic nie kosztuje
  nearMist(p) { const T = this.mT; if (!T || (!T.city && T.mist.length <= 6)) return; const at = (this.mP ||= [0, 0]), far = Math.abs(p[0] - at[0]) + Math.abs(p[2] - at[1]) > 60; if ((this.mN = (this.mN | 0) + 1) % 40 && !far) return; at[0] = p[0]; at[1] = p[2]; const d = (m) => (m.x - p[0]) ** 2 + (m.z - p[2]) ** 2; this.putMist([...T.mist].filter((m) => !T.city || d(m) < 176400).sort((a, b) => d(a) - d(b)).slice(0, 6)); }
  putMist(M) { const u = this.mat.uniforms; this.nMist = M.length; M.forEach((m, i) => u.uMi.value[i].set(m.x, m.y + m.r * 0.02, m.z, m.r)); }
  setMist(T, L) { const u = this.mat.uniforms, M = T && !T.city ? T.mist.slice(0, 6) : []; this.mT = T; this.mN = 38; this.putMist(M); if (!T) return; u.uMk.value = L.mist ?? 0.034; const s = L.night ? 2.6 : 1; u.uMc.value.set(...L.fog).multiplyScalar(s); u.uMs.value.set(...L.fogSun).multiplyScalar(s); u.uSun.value.set(...L.sun); }
  // out: rozmiar ekranu w pikselach, w którym składane są klatki; bez niego obraz idzie prosto z klatki
  size(w, h, samples, out = null) {
    const O = out ? [Math.max(8, Math.round(out[0])), Math.max(8, Math.round(out[1]))] : null; if (!O) this.dropHist(); else if (!this.ha || this.ha.width !== O[0] || this.ha.height !== O[1]) { this.dropHist(); const mk = () => new THREE.WebGLRenderTarget(...O, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.ha = mk(); this.hb = mk(); this.first = true; }
    w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h)); if (this.rt && this.rt.width === w && this.rt.height === h && this.rt.samples === samples && !!O === this.taa) return; this.taa = !!O;
    if (this.rt) { this.rt.depthTexture.dispose(); for (const r of [this.rt, this.a1, this.a2, this.ray, ...this.mips]) r.dispose(); }
    const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType), H = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, h2 = [w >> 1, h >> 1];
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthTexture: d, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.a1 = new THREE.WebGLRenderTarget(...h2, H); this.a2 = new THREE.WebGLRenderTarget(...h2, H); this.ray = new THREE.WebGLRenderTarget(w >> 2, h >> 2, H);
    this.mips = []; let a = w >> 1, b = h >> 1; for (let i = 0; i < 6 && a > 8 && b > 8; i++) { this.mips.push(new THREE.WebGLRenderTarget(a, b, H)); a >>= 1; b >>= 1; }
    const u = this.mat.uniforms; u.tC.value = this.rt.texture; u.tD.value = d; u.uAsp.value = w / h; u.uPx.value.set(1 / (O ? O[0] : w), 1 / (O ? O[1] : h)); u.uTA.value = O ? 1 : 0; this.mTA.uniforms.uO.value.set(...(O || [w, h])); this.mTA.uniforms.uR.value.set(w, h); u.uAA.value = O ? 0 : 1; if (!O) this.first = true; // zmiana gęstości nie kasuje złożonego obrazu, bo ten ma rozmiar ekranu
  }
  dropHist() { this.ha?.dispose(); this.hb?.dispose(); this.ha = this.hb = null; }
  pass(m, rt, clear = false) { this.quad.material = m; this.r.setRenderTarget(rt); const a = this.r.autoClear; this.r.autoClear = clear; this.r.render(this.scene, this.cam); this.r.autoClear = a; }
  // przebieg promieni słońca włącza się dopiero, gdy słońce jest w kadrze
  warm() { const y = this.mRay.uniforms; y.tC.value = this.rt.texture; y.tD.value = this.rt.depthTexture; this.pass(this.mRay, this.ray); }
  // root: macierz nadwozia własnego auta, bo jego punkty przesuwają się między klatkami razem z nim
  render(scene, cam, dt, root = null) {
    const r = this.r, u = this.mat.uniforms, vp = (this._m ||= new THREE.Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.uInv.value.copy(vp).invert(); u.uPrev.value.copy(this.first ? vp : this.prev); u.uBlur.value = this.first ? 0 : this.blur * Math.min(0.9, 0.0068 / Math.max(dt, 0.004)); u.uT.value = (u.uT.value + 0.37) % 10;
    u.uEye.value.setFromMatrixPosition(cam.matrixWorld); u.uTime.value += dt; r.setRenderTarget(this.rt); r.clear();
    const w = this.rt.width, h = this.rt.height, pe = cam.projectionMatrix.elements, T = this.taa ? this.mTA.uniforms : null, e8 = pe[8], e9 = pe[9];
    if (T) { const n = this.jn = ((this.jn | 0) % 32) + 1; T.uJ.value.set(halton(n, 2) - 0.5, halton(n, 3) - 0.5); pe[8] -= T.uJ.value.x * 2 / w; pe[9] -= T.uJ.value.y * 2 / h; u.uJ.value.set(T.uJ.value.x / w, T.uJ.value.y / h); } else u.uJ.value.set(0, 0);
    r.render(scene, cam); this.after?.(cam, this.first, T); pe[8] = e8; pe[9] = e9; u.uAO.value = this.ao && !T ? 1 : 0; u.uBl.value = this.bloom ? 1 : 0;
    if (this.ao) { const a = this.mAO.uniforms; a.tD.value = this.rt.depthTexture; a.uP.value.copy(cam.projectionMatrix); a.uI.value.copy(cam.projectionMatrixInverse); a.uR.value.set(w >> 1, h >> 1); this.pass(this.mAO, this.a1); const b = this.mAOb.uniforms; b.t.value = this.a1.texture; b.e.value.set(2 / w, 0); this.pass(this.mAOb, this.a2); b.t.value = this.a2.texture; b.e.value.set(0, 2 / h); this.pass(this.mAOb, this.a1); u.tA.value = this.a1.texture; }
    if (this.bloom) { let src = this.rt; const d = this.mDown.uniforms; this.mips.forEach((m, i) => { d.t.value = src.texture; d.e.value.set(0.5 / src.width, 0.5 / src.height); d.k.value = i ? 0 : 1; this.pass(this.mDown, m); src = m; }); const q = this.mUp.uniforms; for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; q.t.value = m.texture; q.e.value.set(1 / m.width, 1 / m.height); this.pass(this.mUp, this.mips[i - 1]); } u.tB.value = this.mips[0].texture; }
    // promienie, gdy słońce jest przed kamerą
    const s = (this._s ||= new THREE.Vector3()).copy(this.sun).multiplyScalar(500).add(cam.position).project(cam), fr = (this._f ||= new THREE.Vector3()).set(0, 0, -1).transformDirection(cam.matrixWorld).dot(this.sun); const k = fr > 0.2 && this.bloom ? Math.max(0, 1 - Math.max(0, Math.max(Math.abs(s.x), Math.abs(s.y)) - 0.9) * 1.4) : 0; u.uRay.value = k * 0.20 * this.soft; u.uGlow.value = this.soft;
    if (k > 0) { const y = this.mRay.uniforms; y.tC.value = this.rt.texture; y.tD.value = this.rt.depthTexture; y.uS.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5); y.uA.value = w / h; this.pass(this.mRay, this.ray); } u.tR.value = this.ray.texture;
    if (T) {
      T.tC.value = this.rt.texture; T.tD.value = this.rt.depthTexture; T.tA.value = this.a1.texture; T.uAO.value = this.ao ? 1 : 0; T.tH.value = this.ha.texture; T.uNew.value = this.first ? 1 : 0;
      T.uWP.value.multiplyMatrices(this.prev, u.uInv.value); if (root) { const o = (this.oldRoot ||= root.clone()); T.uCL.value.copy(root).invert().multiply(u.uInv.value); T.uCP.value.multiplyMatrices(this.prev, o); o.copy(root); } else { T.uCL.value.copy(FAR); this.oldRoot = null; }
      this.pass(this.mTA, this.hb); [this.ha, this.hb] = [this.hb, this.ha]; u.tC.value = this.ha.texture;
    } else u.tC.value = this.rt.texture;
    this.pass(this.mat, null, true); this.prev.copy(vp); this.first = false;
  }
}
