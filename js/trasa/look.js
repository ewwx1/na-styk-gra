// Pory roku: światło w jednostkach radiancji, niebo z panoramy, mgła atmosferyczna, wczytywanie tekstur.
import * as THREE from '../../vendor/three.module.js';
import { hash2 } from '../noise.js';

const n3 = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
export const LOOK = {
  summer: {
    sun: n3(-0.62, 0.47, -0.42), sunRGB: [18.3, 16.0, 11.6], ambTop: [0.30, 0.46, 0.72], ambBot: [0.16, 0.17, 0.11],
    fog: [0.46, 0.62, 0.80], fogSun: [1.15, 1.10, 0.95], fogD: 0.00088, exposure: 0.50, sat: 1.04, tint: [1.02, 1.0, 0.965],
    layers: ['gravel', 'grass', 'litter', 'rock'], dust: '#cbb394',
  },
  winter: {
    sun: n3(0.66, 0.205, -0.55), sunRGB: [17.5, 12.6, 7.2], ambTop: [0.32, 0.45, 0.66], ambBot: [0.30, 0.34, 0.42],
    fog: [0.50, 0.62, 0.74], fogSun: [2.1, 1.65, 1.1], fogD: 0.00108, exposure: 0.42, sat: 1.05, tint: [1.02, 1.0, 0.99],
    layers: ['packed', 'snow', 'ice', 'rock'], dust: '#eef3fb',
  },
  desert: {
    sun: n3(-0.70, 0.40, 0.44), sunRGB: [18.6, 15.2, 10.4], ambTop: [0.27, 0.40, 0.60], ambBot: [0.34, 0.24, 0.145],
    fog: [0.66, 0.63, 0.60], fogSun: [1.35, 1.12, 0.84], fogD: 0.00036, exposure: 0.46, sat: 1.05, tint: [1.03, 1.0, 0.95],
    layers: ['gravel', 'sand', 'clay', 'rock'], dust: '#d8b183', mist: 0.024,
  },
};
// pogoda i pora dnia nakładane na porę roku; sky: mnożnik nieba, gray: jak bardzo niebo traci kolor
const COND = {
  rain: { cap: 1.25, sunRGB: [1.5, 1.55, 1.6], ambTop: [0.44, 0.50, 0.57], ambBot: [0.15, 0.16, 0.14], fog: [0.40, 0.45, 0.50], fogSun: [0.50, 0.54, 0.58], fogD: 0.0026, exposure: 0.62, sat: 0.94, tint: [0.985, 1.0, 1.02], sky: [0.42, 0.47, 0.54], gray: 0.88, dust: '#8d867a', rain: true },
  night: { cap: 1.1, sunRGB: [0.40, 0.52, 0.80], ambTop: [0.030, 0.045, 0.085], ambBot: [0.012, 0.016, 0.026], fog: [0.018, 0.028, 0.052], fogSun: [0.06, 0.08, 0.12], fogD: 0.0021, exposure: 0.92, sat: 1.0, tint: [0.98, 1.0, 1.03], sky: [0.028, 0.040, 0.075], gray: 0.55, night: true },
};
export const lookOf = (map) => ({ ...LOOK[map.season], sky: [1, 1, 1], gray: 0, ...(map.cond ? COND[map.cond] : {}), ...(map.look || {}) });
export const v3s = (a) => `vec3(${a.map((v) => v.toFixed(4)).join(',')})`;

// mgła zależna od kierunku słońca; stałe wpisane w shader przy ładowaniu mapy
export function installFog(L) {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogP;\n#endif'; C.fog_vertex = '#ifdef USE_FOG\n vFogP=mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vFogP;\n vec3 airLight(vec3 c,vec3 p){ float d=length(p); vec3 w=(vec4(p,0.)*viewMatrix).xyz/d; float f=1.-exp(-d*${L.fogD.toFixed(6)}-pow(d*${(L.fogD * 1.15).toFixed(6)},2.)); float s=pow(max(0.,dot(w,${v3s(L.sun)})),7.); return mix(c,mix(${v3s(L.fog)},${v3s(L.fogSun)},s*.75),f); }\n#endif`;
  C.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb=airLight(gl_FragColor.rgb,vFogP);\n#endif';
  // gładki filtr cienia (siatka 3x3 z filtrowaniem sprzętowym) zamiast ziarna
  if (!C._smp) C._smp = C.shadowmap_pars_fragment;
  C.shadowmap_pars_fragment = C._smp.replace(/float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;\s*shadow = \([\s\S]*?\) \* 0\.2;/, `shadow = 0.; for ( int sy = -1; sy <= 1; sy ++ ) for ( int sx = -1; sx <= 1; sx ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vec2( float( sx ), float( sy ) ) * radius * .62, shadowCoord.z ) ) * ( sx == 0 ? 2. : 1. ) * ( sy == 0 ? 2. : 1. ); shadow /= 16.;`);
  // wypieczony cień lasu poza zasięgiem dynamicznej mapy cieni
  if (!C._lfb) C._lfb = C.lights_fragment_begin;
  C.lights_fragment_begin = C._lfb.replace(/(directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[\s\S]*?: 1\.0;\s*#endif)/, `$1
		#ifdef FARSH
		{ float wf=1.;
		#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
		vec2 qs=abs(vDirectionalShadowCoord[0].xy-.5)*2.; wf=smoothstep(.80,.97,max(qs.x,qs.y));
		#endif
		wf=max(wf,smoothstep(uShN*.62,uShN*.95,length(vViewPosition))); directLight.color*=mix(1.,farSh,wf); }
		#endif`);
}

let noiseTex;
export function getNoise() {
  if (noiseTex) return noiseTex;
  const N = 256, d = new Uint8Array(N * N * 4);
  const vn = (x, y, per, s) => { const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const m = (v) => ((v % per) + per) % per, a = hash2(m(xi), m(yi), s), b = hash2(m(xi + 1), m(yi), s), c = hash2(m(xi), m(yi + 1), s), e = hash2(m(xi + 1), m(yi + 1), s); return a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy; };
  const f = (x, y, base, oct, s) => { let v = 0, a = 0.5, n = 0, p = base; for (let o = 0; o < oct; o++) { v += a * vn((x / N) * p, (y / N) * p, p, s + o); n += a; a *= 0.55; p *= 2; } return v / n; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4, st = (v) => Math.max(0, Math.min(255, ((v - 0.5) * 1.7 + 0.5) * 255)); d[o] = st(f(x, y, 4, 5, 1)); d[o + 1] = st(f(x, y, 9, 4, 20)); d[o + 2] = st(f(x, y, 32, 3, 40)); d[o + 3] = hash2(x, y, 60) * 255; }
  noiseTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true;
  return noiseTex;
}

// ---------- tekstury ----------
const BASE = new URL('../../tex/', import.meta.url);
const bitmaps = new Map();
async function bitmap(name, onBytes) {
  if (!bitmaps.has(name)) bitmaps.set(name, (async () => { const r = await fetch(new URL(name + '.webp', BASE)); if (!r.ok) throw new Error('brak pliku ' + name); return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); })().catch((e) => { bitmaps.delete(name); throw e; }));
  const b = await bitmaps.get(name); onBytes?.(); return b;
}
function tex(b, srgb, rep = true, aniso = 8) { const t = new THREE.Texture(b); t.flipY = false; t.premultiplyAlpha = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; }
function array(list, srgb) {
  const N = 1024, d = new Uint8Array(N * N * 4 * list.length), c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true });
  list.forEach((b, i) => { x.drawImage(b, 0, 0, N, N); d.set(x.getImageData(0, 0, N, N).data, i * N * N * 4); });
  const t = new THREE.DataArrayTexture(d, N, N, list.length); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 16; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
export async function loadTextures(L, season, prog) {
  const s = season === 'winter' ? 'winter' : 'summer', barks = { winter: ['spruce', 'birch'], desert: ['oak'] }[season] || ['pine', 'spruce', 'birch', 'oak'];
  const names = [...L.layers.flatMap((k) => [k + '_c', k + '_n']), 'sky_' + season, 'leaf_' + s, ...barks.flatMap((k) => [`bark_${k}_c`, `bark_${k}_n`])]; let n = 0;
  const b = await Promise.all(names.map((k) => bitmap(k, () => prog(++n / names.length)))), B = Object.fromEntries(names.map((k, i) => [k, b[i]]));
  const sky = tex(B['sky_' + season], false, true, 1); sky.generateMipmaps = false; sky.minFilter = THREE.LinearFilter; sky.wrapT = THREE.ClampToEdgeWrapping;
  return { albedo: array(L.layers.map((k) => B[k + '_c']), true), normal: array(L.layers.map((k) => B[k + '_n']), false), sky, leaf: tex(B['leaf_' + s], true, false, 8), bark: Object.fromEntries(barks.map((k) => [k, { c: tex(B[`bark_${k}_c`], true), n: tex(B[`bark_${k}_n`], false) }])) };
}

export const skyFn = (L) => `uniform sampler2D uSky; vec3 skyRad(vec3 d){ float e=degrees(asin(clamp(d.y,-1.,1.))); float v=pow(clamp((e+4.)/94.,0.,1.),1./1.7); vec3 q=textureLod(uSky,vec2(atan(d.x,d.z)/6.2831853+.5,v),0.).rgb; q*=q; q=2.*q/(1.-min(q,vec3(.985))); return mix(q,vec3(dot(min(q,vec3(${(L.cap || 4).toFixed(2)})),vec3(.3,.6,.1))),${(L.gray || 0).toFixed(3)})*${v3s(L.sky || [1, 1, 1])}; }`;
export function makeSky(L, T, disc = true) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { uSky: { value: T.sky } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `${skyFn(L)} varying vec3 vD; void main(){ vec3 d=normalize(vD), S=${v3s(L.sun)}; vec3 c=skyRad(d);
      ${disc ? `float m=dot(d,S); c+=${v3s(L.sunRGB)}*(smoothstep(.99988,.99994,m)*60.+pow(max(0.,m),900.)*1.1+pow(max(0.,m),90.)*.10);
      float h=smoothstep(.02,-.015,d.y); c=mix(c,mix(${v3s(L.fog)},${v3s(L.fogSun)},pow(max(0.,m),7.)*.75),h);` : ''}
      gl_FragColor=vec4(c,1.); }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); o.frustumCulled = false; o.renderOrder = -10; return o;
}
// otoczenie do odbić: niebo + pas lasu przy horyzoncie + grunt
export function makeEnvScene(L, T, season) {
  const winter = season === 'winter', desert = season === 'desert';
  const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uSky: { value: T.sky }, uN: { value: getNoise() } }, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `${skyFn(L)} uniform sampler2D uN; varying vec3 vD; void main(){ vec3 d=normalize(vD); float a=atan(d.x,d.z)/6.2831853; vec3 c=skyRad(vec3(d.x,max(d.y,.01),d.z)); float t=${desert ? '-.06' : '.13'}+.13*textureLod(uN,vec2(a*5.,.3),0.).r+.05*textureLod(uN,vec2(a*31.,.7),0.).g; float lit=max(0.,-dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(${L.sun[0]},0.,${L.sun[2]}))))*.5+.12;
      vec3 tr=${winter ? 'vec3(.20,.24,.28)' : desert ? 'vec3(.40,.25,.15)' : 'vec3(.050,.068,.026)'}*(${v3s(L.ambTop)}+${v3s(L.sunRGB)}*.10*lit)*(.6+.8*textureLod(uN,vec2(a*40.,d.y*9.),0.).g); c=mix(c,tr,smoothstep(t+.02,t-.02,d.y));
      vec3 g=${winter ? 'vec3(.62,.66,.72)' : desert ? 'vec3(.46,.33,.20)' : 'vec3(.20,.17,.11)'}*(${v3s(L.ambTop)}*.8+${v3s(L.sunRGB)}*${(0.318 * L.sun[1] * 0.62).toFixed(4)}); c=mix(c,g,smoothstep(.0,-.05,d.y)); gl_FragColor=vec4(min(c,vec3(30.)),1.); }` });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m)); return s;
}
