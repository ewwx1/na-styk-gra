// Gdzie stoją sygnalizatory: na przejściach i skrzyżowaniach, które mają je na mapie. Bez grafiki, działa też w Node.
export function signals(T, lit) {
  const L = [], p = {}; for (const q of lit) { const r = T.roads[T.sid[q]], near = T.eo[q] < 25 || T.jn[q] < 40, up = Math.abs(T.eo[Math.min(r.b - 1, q + 4)] - T.eo[Math.max(r.a, q - 4)]) > 0.5 ? T.eo[Math.min(r.b - 1, q + 4)] > T.eo[Math.max(r.a, q - 4)] : q - r.a < r.b - q;
    // out: od skrzyżowania w głąb ulicy; auto jedzie przeciwnie, a słup stoi po jego prawej. Przejście między skrzyżowaniami ma światła z obu stron
    for (const out of near && !r.S.one ? [up ? 1 : -1] : r.S.one ? [-1] : [1, -1]) { const s = q + out * 3.4; if (s < r.a + 1 || s > r.b - 2) continue; for (const side of [1, -1]) { T.pointAt(s, side * (T.w[q] + 1.1), p); const e = T.edgeAt(p.x, p.z); if (e < 0.5 || e > 2.2 || T.rail(p.x, p.z)) continue; if (L.some((l) => (l.x - p.x) ** 2 + (l.z - p.z) ** 2 < 25)) continue; const h = T.h[q] + (out > 0 ? 0 : Math.PI); L.push({ q, dir: -out, x: p.x, z: p.z, y: T.groundAt(p.x, p.z), h, f: Math.abs(Math.sin(T.h[q])) > 0.7 ? 1 : 0 }); } } }
  return L;
}
