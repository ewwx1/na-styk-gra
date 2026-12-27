// Kwantyzacja siatek świata: normalna to sam kierunek, więc zamiast 12 bajtów na wierzchołek wystarczą 4. Cieniowanie różni się o ułamek stopnia.
// Czwarty bajt tylko wyrównuje dane, bo karty graficzne nie lubią trzech. Położenia zostają dokładne.
import * as THREE from '../../vendor/three.module.js';

export function packNormals(roots) {
  const done = new Set(); let saved = 0;
  for (const root of roots) root?.traverse((o) => {
    const g = o.geometry, a = g?.attributes.normal; if (!a || done.has(g)) return; done.add(g);
    if (!(a.array instanceof Float32Array) || a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.itemSize !== 3 || a.usage !== THREE.StaticDrawUsage) return;
    const s = a.array, d = new Int8Array(a.count * 4);
    for (let i = 0; i < a.count; i++) { const x = s[i * 3], y = s[i * 3 + 1], z = s[i * 3 + 2], k = 127 / (Math.hypot(x, y, z) || 1); d[i * 4] = Math.round(x * k); d[i * 4 + 1] = Math.round(y * k); d[i * 4 + 2] = Math.round(z * k); }
    const b = new THREE.InterleavedBuffer(d, 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(b, 3, 0, true)); saved += s.byteLength - d.byteLength;
  });
  return saved;
}
