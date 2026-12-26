// Światło policzone z góry (tools/swiatlo): ile nieba widać z danego miejsca i ile barwnego światła oddają ściany oraz jezdnia.
// Karta czyta gotowy wynik z dwóch małych tekstur 3D, więc kosztuje to tyle co dwie zwykłe tekstury. Słońce i jego cienie liczą się jak dotąd.
import { dayG } from '../trasa/look.js';
import * as THREE from '../../vendor/three.module.js';
import { VOL } from './swiatlo-opis.js';

const U = { uLvA: { value: null }, uLvB: { value: null }, uLvO: { value: new THREE.Vector3(VOL.x, VOL.y, VOL.z) }, uLvN: { value: new THREE.Vector3(VOL.nx, VOL.ny, VOL.nz) } };
export async function loadLight() {
  const r = await fetch(new URL('../../tex/swiatlo_krakowskie.webp', import.meta.url)); if (!r.ok) throw new Error('brak pliku światła');
  const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), { nx, ny, nz, cols } = VOL, c = document.createElement('canvas'); c.width = b.width; c.height = b.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); b.close(); const D = x.getImageData(0, 0, c.width, c.height).data, half = Math.ceil(ny / cols) * nz;
  const tex = (top) => { const d = new Uint8Array(nx * ny * nz * 4); for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { const o = ((top + Math.floor(j / cols) * nz + k) * c.width + (j % cols) * nx) * 4; d.set(D.subarray(o, o + nx * 4), (k * ny + j) * nx * 4); } const t = new THREE.Data3DTexture(d, nx, ny, nz); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.needsUpdate = true; return t; };
  U.uLvA.value = tex(0); U.uLvB.value = tex(half);
}
export function dropLight() { U.uLvA.value?.dispose(); U.uLvB.value?.dispose(); U.uLvA.value = U.uLvB.value = null; }

export const lightU = (s) => Object.assign(s.uniforms, U);
// lvE: światło padające na powierzchnię zwróconą w stronę n, podzielone przez pi; k gaśnie do zera na granicy policzonego obszaru
export const lightPars = `
  precision highp sampler3D; uniform sampler3D uLvA,uLvB; uniform vec3 uLvO,uLvN; ${dayG}
  vec3 lvE(vec3 p,vec3 n,out float k){ vec3 g=(p-uLvO)/vec3(${VOL.ch.toFixed(1)},${VOL.cv.toFixed(1)},${VOL.ch.toFixed(1)}); vec2 e=min(g.xz,uLvN.xz-1.-g.xz); k=clamp(min(e.x,e.y)/6.,0.,1.); if(k<=0.) return vec3(0.); vec3 q=(g+.5)/uLvN,c=texture(uLvA,q).rgb,d=texture(uLvB,q).rgb*4.-2.; c*=c*${VOL.max.toFixed(1)}; return c*max(.1,1.+dot(d,n))*uDay[7].rgb; }`;
// odbicie otoczenia czytane tylko tam, gdzie je widać: matowy mur bierze średnią barwę nieba, a rozproszone światło otoczenia jest zbędne wewnątrz policzonego obszaru
export const lightEnv = (p) => `{ vec3 lg=(${p}-uLvO)/vec3(${VOL.ch.toFixed(1)},${VOL.cv.toFixed(1)},${VOL.ch.toFixed(1)}); vec2 le=min(lg.xz,uLvN.xz-1.-lg.xz); bool far0=min(le.x,le.y)<6.; if(far0) iblIrradiance+=getIBLIrradiance(geometryNormal); if(material.roughness<.6) radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness); else radiance+=far0?iblIrradiance*RECIPROCAL_PI:vec3(.50,.56,.64)*uDay[7].rgb; }`;
// wstawiane za obliczeniem światła rozproszonego; p: punkt odsunięty od powierzchni, ao: drobne zacienienie liczone przez sam materiał
export const lightApply = (p, ao = '1.') => `{ float lk; vec3 wn=inverseTransformDirection(normal,viewMatrix),lE=lvE(${p},wn,lk); reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,lE*diffuseColor.rgb*(1.-metalnessFactor)*(${ao}),lk); reflectedLight.indirectSpecular*=mix(1.,clamp(dot(lE,vec3(.4,.8,.15)),.12,1.),lk); }`;

// dokłada policzone światło do zwykłego materiału: latarnie, auta, znaki, ławki
export function lit(m, lift = 0.6) {
  if (m.userData.lv) return m; m.userData.lv = 1; const was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); lightU(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLvP;').replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 lp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n lp=instanceMatrix*lp;\n#endif\n vLvP=(modelMatrix*lp).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLvP;${lightPars}`).replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${lightApply(`vLvP+wn*${lift.toFixed(2)}`)}`); };
  m.customProgramCacheKey = () => key + '|lv' + lift; return m;
}
