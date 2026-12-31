// Rekwizyty serwisu z plików tools/rekwizyty.mjs. Wymiary w metrach jak w oryginale, podstawa modelu w y = 0 (opona i oliwiarka: środek).
import * as THREE from '../../vendor/three.module.js';
const BASE = new URL('../../fabula/', import.meta.url);
const get = async (name, how) => { const r = await fetch(new URL(name, BASE)); if (!r.ok) throw new Error(`Brak pliku ${name}`); return r[how](); };

export async function loadProps(set = 'rekwizyty') {
  const meta = await get(set + '.json', 'json'), bin = await get(set + '.bin', 'arrayBuffer'), TL = new THREE.TextureLoader(), view = (T, [at, len]) => new T(bin, at, len / T.BYTES_PER_ELEMENT), out = {};
  const load = async (n, srgb) => { if (!n) return null; const t = await TL.loadAsync(new URL(n, BASE).href); t.flipY = false; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  await Promise.all(Object.entries(meta).map(async ([id, m]) => {
    const mats = {};
    for (const [name, t] of Object.entries(m.mats)) { const orm = await load(t.orm); mats[name] = new THREE.MeshStandardMaterial({ map: await load(t.color, true), normalMap: await load(t.normal), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: orm ? 1 : 0, envMapIntensity: 0.8 }); }
    const parts = m.parts.map((p) => {
      const g = new THREE.BufferGeometry(), nor = view(Int8Array, p.nor);
      g.setAttribute('position', new THREE.BufferAttribute(view(Float32Array, p.pos), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: nor.length / 4 * 3 }, (_, i) => nor[(i / 3 | 0) * 4 + i % 3] / 127), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(view(Float32Array, p.uv), 2)); g.setIndex(new THREE.BufferAttribute(view(Uint32Array, p.index), 1));
      return [g, mats[p.mat]];
    });
    // kopia modelu; geometria i materiały są wspólne
    out[id] = () => { const o = new THREE.Group(); for (const [g, mat] of parts) { const s = new THREE.Mesh(g, mat); s.castShadow = s.receiveShadow = true; o.add(s); } return o; };
  }));
  return out;
}
