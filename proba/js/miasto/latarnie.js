// Nocne światła miasta: mapa światła latarni i witryn, poświaty lamp, reflektory ruchu ulicznego i neony na dachach.
import * as THREE from '../../vendor/three.module.js';
import { DAY, dayG, LAMP } from '../trasa/look.js';
import { hash2 } from '../noise.js';

const WARM = [1, 0.56, 0.20], OLD = [1, 0.52, 0.17], WIDE = [1, 0.66, 0.33], SHOP = [1, 0.70, 0.40];
export const headOf = (l) => { if (l.old) return [l.x + Math.sin(l.h) * 1.33, l.y + 5.55, l.z + Math.cos(l.h) * 1.33]; const s = l.tall ? 1.12 : l.park ? 0.52 : 0.82; return [l.x + Math.sin(l.h) * 2.2 * s, l.y + 8.4 * s, l.z + Math.cos(l.h) * 2.2 * s]; };

// Widok z góry na całe miasto: rgb to światło padające na ziemię, a to same środki plam, czyli to, co odbija się w mokrym asfalcie.
// Dzięki temu osiem tysięcy latarni kosztuje kartę tyle, co jeden odczyt tekstury.
export function lampMap(T, city, neons = [], N = 2048) {
  const W = T.maxX - T.minX, H = T.maxZ - T.minZ, sx = N / W, sz = N / H, v = new Uint16Array(N * N * 4);
  const spot = (x, z, R, amp, c, f, core = 0) => { const u = (x - T.minX) * sx - 0.5, w = (z - T.minZ) * sz - 0.5, ru = R * sx, rw = R * sz; for (let j = Math.max(1, Math.ceil(w - rw)); j <= Math.min(N - 2, w + rw); j++) for (let i = Math.max(1, Math.ceil(u - ru)); i <= Math.min(N - 2, u + ru); i++) { const a = (i - u) / sx, b = (j - w) / sz, d2 = a * a + b * b, q = 1 - d2 / (R * R); if (q <= 0) continue; const e = amp * q * q * f(d2) * 8192, o = (j * N + i) * 4; for (let k = 0; k < 3; k++) v[o + k] = Math.min(65535, v[o + k] + e * c[k]); if (core) v[o + 3] = Math.max(v[o + 3], 16384 * core * Math.max(0, 1 - d2 / 22) ** 2); } };
  const drop = (h) => (d2) => (1 + d2 / (h * h)) ** -1.5, lamp = drop(6.8), low = drop(4), flat = () => 1;
  for (const l of city.lamps) { const [x, , z] = headOf(l), p = l.park || l.old; spot(x, z, p ? 17 : l.tall ? 34 : 28, l.old ? 0.95 : p ? 0.62 : l.tall ? 1.15 : 0.95, l.old ? OLD : l.tall ? WIDE : WARM, p ? low : lamp, 1); }
  for (const b of city.shapes) if (b.poly && b.shop) b.poly.forEach((p, i) => { if (!b.shop[i]) return; const q = b.poly[(i + 1) % b.poly.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 3) return; const nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l, n = Math.max(1, Math.round(l / 5)); for (let k = 0; k < n; k++) { const u = (k + 0.5) / n; spot(p[0] + (q[0] - p[0]) * u + nx * 2.2, p[1] + (q[1] - p[1]) * u + nz * 2.2, 8, 0.30, SHOP, flat, 0.35); } });
  for (const s of neons) if (s.h < 26) spot(s.x + s.nx * 7, s.z + s.nz * 7, 20, 0.32, s.rgb, flat, 0.4);
  const d = new Uint8Array(N * N * 4); for (let i = 0; i < d.length; i++) if (v[i]) d[i] = Math.min(255, Math.sqrt(v[i] / 16384) * 255); LAMP.generateMipmaps = true; LAMP.minFilter = THREE.LinearMipmapLinearFilter; LAMP.dispose(); LAMP.image = { data: d, width: N, height: N }; LAMP.needsUpdate = true;
  DAY[40] = T.minX; DAY[41] = T.minZ; DAY[42] = 1 / W; DAY[43] = 1 / H;
}

// Dodawanie światła bez ruszania alfy: alfa obrazu jest maską własnego auta
const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const quad = (N, dyn) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const k of ['aP', 'aC']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); if (dyn) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0; return g; };
// poświata: jasny środek i miękka otoczka, zawsze przodem do kamery i nigdy mniejsza niż piksel. aC.w: chwila, w której lampa zapala się o zmierzchu
const haloMat = (uH) => new THREE.ShaderMaterial({ ...ADD, uniforms: { uDay: { value: DAY }, uH }, vertexShader: `${dayG} uniform float uH; attribute vec4 aP,aC; varying vec2 v; varying vec3 c; void main(){ vec4 p=viewMatrix*vec4(aP.xyz,1.); float d=max(.1,-p.z),on=smoothstep(aC.w,aC.w+.12,uDay[0].w)*smoothstep(1700.,900.,d),px=d/(uH*projectionMatrix[1][1]*.5),s=max(aP.w,px*2.2); v=position.xy; c=aC.rgb*on*(aP.w*aP.w)/(s*s)*exp(-d*.0009); p.xyz*=1.-min(.5,.6/d); p.xy+=position.xy*s*step(.003,on); gl_Position=projectionMatrix*p; }`,
  fragmentShader: 'varying vec2 v; varying vec3 c; void main(){ float r=length(v); if(r>1.) discard; float h=1.-r; gl_FragColor=vec4(c*(h*h*h*.55+smoothstep(.17,.05,r)*9.),1.); }' });
const beamMat = () => new THREE.ShaderMaterial({ ...ADD, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16, uniforms: { uDay: { value: DAY } }, vertexShader: 'attribute vec4 aP,aC; varying vec2 v; void main(){ v=vec2(position.x,position.y*.5+.5); float w=mix(.9,3.4,v.y),l=v.y*17.; vec3 p=aP.xyz+vec3(aC.y,0.,-aC.x)*position.x*w+vec3(aC.x*l,aC.z*l,aC.y*l); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
  fragmentShader: `${dayG} varying vec2 v; void main(){ float x=abs(v.x); gl_FragColor=vec4(vec3(1.,.88,.66)*uDay[7].w*.16*(1.-smoothstep(.35,1.,x))*smoothstep(0.,.12,v.y)*pow(1.-v.y,1.6),1.); }` });
const stay = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; o.userData.fleet = 1; return o; };

export class NightLights {
  constructor(city, uH, max) {
    const L = city.lamps, g = quad(L.length), P = g.attributes.aP, C = g.attributes.aC; L.forEach((l, i) => { const c = l.old ? OLD : l.tall ? WIDE : WARM; P.setXYZW(i, ...headOf(l), l.park ? 0.8 : l.old ? 0.75 : 1.25); C.setXYZW(i, ...c, 0.05 + 0.8 * hash2(Math.round(l.x), Math.round(l.z), 5)); }); g.instanceCount = L.length;
    this.halo = stay(g, haloMat(uH), 6); this.max = max; this.dyn = stay(quad(max, true), this.halo.material, 6); this.beams = stay(quad(max >> 2, true), beamMat(), 3); this.all = [this.halo, this.dyn, this.beams]; this.begin();
  }
  begin() { this.n = this.b = 0; }
  add(x, y, z, s, r, g, b) { if (this.n >= this.max) return; const G = this.dyn.geometry.attributes, i = this.n++; G.aP.setXYZW(i, x, y, z, s); G.aC.setXYZW(i, r, g, b, 0.02); }
  beam(x, y, z, h, up) { if (this.b >= this.max >> 2) return; const G = this.beams.geometry.attributes, i = this.b++; G.aP.setXYZW(i, x, y + 0.05, z, 0); G.aC.setXYZW(i, Math.sin(h), Math.cos(h), up, 0); }
  end() { const on = DAY[3] > 0.02; this.halo.visible = on; for (const [m, n] of [[this.dyn, this.n], [this.beams, this.b]]) { m.visible = on && n > 0; m.geometry.instanceCount = n; for (const k of ['aP', 'aC']) { const a = m.geometry.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = n > 0; } } }
}

// dopisek do materiału, który nie gubi wcześniejszych zmian ani nie myli się w pamięci programów karty
export function also(m, name, fn) { const was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m); m.onBeforeCompile = (s, r) => { was.call(m, s, r); fn(s); }; m.customProgramCacheKey = () => key + '|' + name; return m; }
// własne światło materiału gaśnie na dzień
export const nightOnly = (m, k) => also(m, 'noc' + k, (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance*=uDay[0].w*${k.toFixed(2)};`); });
// powierzchnie, które nocą świecą barwą wierzchołków: pas stadionu, pylon mostu
export const nightPaint = (m, k) => also(m, 'barwa' + k, (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance+=vColor.rgb*uDay[0].w*${k.toFixed(2)};`); });
// ciemne szyby autobusu i tramwaju: nocą widać oświetlone wnętrze
export const saloon = (m) => also(m, 'salon', (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vSal;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vSal=vec4(position,max(color.r,max(color.g,color.b)));'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSal;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.,.80,.52)*uDay[0].w*step(vSal.w,.012)*step(1.1,vSal.y)*step(vSal.y,2.46)*mix(.10,.42,smoothstep(1.62,1.72,vSal.y+.12*step(.55,fract(vSal.z*1.15))))*(.6+.9*smoothstep(1.7,2.45,vSal.y))*(.7+.3*step(.06,abs(fract(vSal.z*.36)-.5)));'); });

// --- neony na dachach: same słowa pospolite, żadnych nazw firm ---
const TEXT = [['HOTEL', '#ff1408'], ['KINO', '#0a5cff'], ['KLUB', '#8a10ff'], ['KAWIARNIA', '#ff7a00'], ['TEATR', '#ff0a5c'], ['JAZZ', '#1430ff'], ['DELIKATESY', '#00d850'], ['WARSZAWA', '#ff1408'], ['KSIĘGARNIA', '#00a0ff'], ['TANIEC', '#c800ff'], ['BAR MLECZNY', '#20ff40'], ['FOTO', '#ffa800'], ['MUZYKA', '#ff3000'], ['DOBRANOC', '#4040ff']], ROW = 72;
export function neonSpots(T, city) {
  const out = []; for (const b of [...city.B].sort((a, b) => hash2(a.i, 7, 91) - hash2(b.i, 7, 91))) {
    if (!b.poly || b.hid || b.id || b.royal || b.roof || b.flood || b.h < 13 || b.h > 62 || b.area < 260 || out.length >= 64) continue; let best = null; b.poly.forEach((p, i) => { const q = b.poly[(i + 1) % b.poly.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 13) return; const nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l, x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, e = T.edgeAt(x + nx * 4, z + nz * 4), o = T.idxAt(x + nx * 9, z + nz * 9); if (e > 11 || o < 0 || T.w[o] < 4) return; const s = T.w[o] * 2 - e + Math.min(20, l) * 0.2; if (!best || s > best.s) best = { s, x, z, nx, nz, l }; });
    if (!best || out.some((o) => Math.hypot(o.x - best.x, o.z - best.z) < 150)) continue; const k = out.length % TEXT.length, c = new THREE.Color(TEXT[k][1]); out.push({ ...best, k, y: b.y + b.h, h: b.h, rgb: [c.r, c.g, c.b] }); } return out;
}
export function neonSigns(spots) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const c = cv.getContext('2d'); c.textBaseline = 'middle'; c.lineJoin = c.lineCap = 'round'; const wide = TEXT.map(([w, k], i) => { const y = i * ROW; c.font = `800 ${ROW * 0.74}px "Arial Narrow",Arial,sans-serif`; const l = Math.min(1000, c.measureText(w).width + 16); c.fillStyle = '#2b2d30'; for (const f of [0.3, 0.72]) c.fillRect(2, y + ROW * f, l - 4, 3); c.fillStyle = k; c.fillText(w, 8, y + ROW * 0.53, l - 16); return l; });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const p = [], n = [], u = []; for (const s of spots) { const H = Math.min(5, Math.max(2.8, s.h * 0.13), (s.l * 0.9 * ROW) / wide[s.k]), w = (wide[s.k] / ROW) * H * 0.5, x = s.x - s.nx * 0.5, z = s.z - s.nz * 0.5, v1 = 1 - (s.k * ROW + 1) / 1024, v0 = v1 - (ROW - 2) / 1024; for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { p.push(x + s.nz * a * w, s.y + 0.5 + b * H, z - s.nx * a * w); n.push(s.nx, 0, s.nz); u.push(a < 0 ? 0.001 : wide[s.k] / 1024, b ? v1 : v0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.computeBoundingSphere();
  const o = new THREE.Mesh(g, nightOnly(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', alphaTest: 0.4, roughness: 0.6, side: THREE.DoubleSide }), 2.2)); o.matrixAutoUpdate = false; o.userData.fleet = 1; return o;
}
