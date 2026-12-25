// Gdzie stoją sygnalizatory: przy wlotach szerokich ulic na skrzyżowania. Bez grafiki, działa też w Node.
export function signals(T, cross) {
  const L = [], p = {}; for (const q of cross) { const r = T.roads[T.sid[q]]; if (r.S.w < 9 || r.S.k !== 'a') continue; const out = T.eo[Math.min(r.b - 1, q + 2)] > T.eo[Math.max(r.a, q - 2)] ? 1 : -1; if (r.S.one && out > 0) continue; const s = q + out * 3.4; if (s < r.a + 1 || s > r.b - 2) continue;
    // auto jedzie w stronę skrzyżowania, czyli przeciwnie do „out”; słup stoi po jego prawej
    for (const side of [1, -1]) { T.pointAt(s, side * (T.w[q] + 1.1), p); const e = T.edgeAt(p.x, p.z); if (e < 0.5 || e > 2.2 || T.rail(p.x, p.z)) continue; if (L.some((l) => (l.x - p.x) ** 2 + (l.z - p.z) ** 2 < 25)) continue; const h = T.h[q] + (out > 0 ? 0 : Math.PI); L.push({ q, dir: -out, x: p.x, z: p.z, y: T.groundAt(p.x, p.z), h, f: Math.abs(Math.sin(T.h[q])) > 0.7 ? 1 : 0 }); } }
  return L;
}
