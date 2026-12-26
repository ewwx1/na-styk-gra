// Duża mapa miasta pod klawiszem M: rysowana z danych, więc ostra w każdym przybliżeniu. Ulice z nazwami, ważne miejsca, odcinki, strefy driftu, znajomi i gracz.
import { HOUSES, RIVER } from './dane.js';
import { GREEN } from './slad.js';

// budynki i miejsca, których położenie pochodzi z danych mapy: nazwa, wschód, północ
export const SIGHTS = [['Pałac Kultury i Nauki', -1021, -4], ['Dworzec Centralny', -1225, -332], ['Stadion Narodowy', 1690, 852], ['Zamek Królewski', -434, 1790], ['Kolumna Zygmunta', -522, 1716], ['Barbakan', -748, 2090], ['Teatr Wielki', -725, 1295], ['Pałac Prezydencki', -354, 1249], ['Grób Nieznanego Żołnierza', -672, 1019], ['Zachęta', -660, 833], ['Filharmonia', -675, 291], ['Hala Mirowska', -1621, 782], ['Centrum Nauki Kopernik', 511, 1118], ['Biblioteka Uniwersytecka', 268, 1208], ['Palma', -25, 1], ['Sejm', 495, -705], ['Politechnika', -758, -1230], ['Zamek Ujazdowski', 653, -1367], ['Pałac na Wyspie', 999, -1862], ['Torwar', 1438, -1042], ['Dworzec Wschodni', 2085, 2265]];
const FONT = 'Inter,system-ui,sans-serif', INK = '#14130f', short = (n) => n.replace(/^Aleja /, 'Al. ').replace(/^Aleje /, 'Al. ').replace(/^Plac /, 'Pl. ').replace('Generała ', 'Gen. ').replace('Księcia Józefa ', '').replace('Księdza Ignacego ', '');

export class Board {
  // city: ekran miasta; canvas: płótno w panelu; pick(m): kliknięte miejsce, over(m): wskazane kursorem
  constructor(city, canvas, pick, over) {
    this.city = city; this.cv = canvas; this.pick = pick; this.x = canvas.getContext('2d'); const T = (this.T = city.g.T); this.W = T.maxX - T.minX; this.H = T.maxZ - T.minZ; this.paths(); this.size(); const v = city.seen; if (v) { this.z = v.z; } else this.z = Math.max(this.min, 0.42); this.focus();
    this.hold = new Map(); let moved = 0; const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); this.hold.set(e.pointerId, at(e)); moved = 0; };
    canvas.onpointermove = (e) => { const a = this.hold.get(e.pointerId), b = at(e); if (!a) { const m = this.hit(...b), id = m?.id || null; canvas.style.cursor = m ? 'pointer' : 'grab'; if (id !== this.sel) { this.sel = id; over(m); this.want(); } return; } const o = [...this.hold.entries()].find(([k]) => k !== e.pointerId)?.[1]; if (o) { const d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(b[0] - o[0], b[1] - o[1]); if (d0 > 8) this.zoom(d1 / d0, ...o); } else { this.u -= (b[0] - a[0]) / this.z; this.v -= (b[1] - a[1]) / this.z; } moved += Math.hypot(b[0] - a[0], b[1] - a[1]); this.hold.set(e.pointerId, b); this.want(); };
    canvas.onpointerup = (e) => { this.hold.delete(e.pointerId); if (moved < 6) { const h = this.hit(...at(e)); if (h) this.pick(h); } }; canvas.onpointercancel = (e) => this.hold.delete(e.pointerId);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0022), ...at(e)); }, { passive: false });
    // znajomi jadą dalej, gdy mapa jest otwarta
    const tick = () => { if (!canvas.isConnected || !canvas.offsetParent) return clearInterval(this.timer); if (canvas.clientWidth !== this.w || city.g.rivals.all.length) { if (canvas.clientWidth !== this.w) this.size(); this.want(); } }; this.timer = setInterval(tick, 500); this.draw();
  }
  px(X, Z) { return [this.T.maxX - X, this.T.maxZ - Z]; }
  size() { const c = this.cv; this.w = c.clientWidth || 700; this.h = c.clientHeight || 460; this.dpr = Math.min(2, window.devicePixelRatio || 1); c.width = Math.round(this.w * this.dpr); c.height = Math.round(this.h * this.dpr); this.min = Math.min(this.w / this.W, this.h / this.H); this.z = Math.max(this.min, this.z || 0); }
  focus() { const C = this.city.g.car; [this.u, this.v] = this.px(C.p[0], C.p[2]); this.want(); }
  whole() { this.z = this.min; this.u = this.W / 2; this.v = this.H / 2; this.want(); }
  zoom(f, sx = this.w / 2, sy = this.h / 2) { const z = Math.min(3.2, Math.max(this.min, this.z * f)), k = 1 / this.z - 1 / z; this.u += (sx - this.w / 2) * k; this.v += (sy - this.h / 2) * k; this.z = z; this.want(); }
  want() { if (!this.due) this.due = requestAnimationFrame(() => { this.due = 0; if (this.cv.isConnected) this.draw(); }); }
  to(X, Z) { const [a, b] = this.px(X, Z); return [(a - this.u) * this.z + this.w / 2, (b - this.v) * this.z + this.h / 2]; }

  // kształty w metrach mapy, liczone raz na wczytane miasto
  paths() {
    const T = this.T; if (T.board) { Object.assign(this, T.board); return; } const houses = new Path2D(); for (const h of HOUSES) { let e = h[2], n = h[3]; houses.moveTo(...this.px(-e / 10, n / 10)); for (let q = 4; q < h.length; q += 2) { e += h[q]; n += h[q + 1]; houses.lineTo(...this.px(-e / 10, n / 10)); } houses.closePath(); }
    const lines = new Map(), names = new Map(); for (const r of T.roads) { const w = Math.round(r.S.w), k = r.S.k + w + (r.S.deck ? 'd' : ''); let l = lines.get(k); if (!l) lines.set(k, (l = { p: new Path2D(), w, k: r.S.k, d: r.S.deck ? 1 : 0 })); const P = []; for (let q = r.a; q < r.b; q += 4) P.push(this.px(T.x[q], T.z[q])); P.push(this.px(T.x[r.b - 1], T.z[r.b - 1])); P.forEach(([a, b], i) => (i ? l.p.lineTo(a, b) : l.p.moveTo(a, b))); // jedna nitka drogi bywa kilkoma ulicami po kolei
      let seg = null, was = ''; P.forEach((p, i) => { const q = Math.min(r.a + i * 4, r.b - 1), nm = T.streetAt(q) || ''; if (nm !== was) { if (seg) seg.push(p); seg = null; was = nm; if (nm && nm !== 'Podjazd') { const n = names.get(nm) || names.set(nm, { n: short(nm), L: [], len: 0, w: 0 }).get(nm); seg = []; n.L.push(seg); n.w = Math.max(n.w, w); } } if (seg) { seg.push(p); names.get(nm).len += 4; } }); }
    T.board = { houses, lines: [...lines.values()].sort((a, b) => a.d - b.d || (a.k === 's' ? -1 : b.k === 's' ? 1 : a.w - b.w)), names: [...names.values()].sort((a, b) => b.w * 60 + b.len - a.w * 60 - a.len) }; Object.assign(this, T.board);
  }
  marks() {
    const R = this.city.R, l = [...R.runs.map((r, i) => ({ id: r.id, x: r.x, z: r.z, c: '#ffd21a', t: String(i + 1), n: r.n })), ...R.zones.map((z) => ({ id: z.id, x: z.x, z: z.z, c: '#ff6a3c', t: 'D', n: z.n })), { id: 'garage', x: R.door.x, z: R.door.z, c: '#39d98a', t: 'G', n: 'Garaż' }]; return l;
  }
  hit(sx, sy) { let best = null, bd = 18; for (const m of this.marks()) { const [a, b] = this.to(m.x, m.z), d = Math.hypot(a - sx, b - sy); if (d < bd) { bd = d; best = m; } } return best; }

  draw() {
    const { x, z, w, h, T, city } = this, img = city.img, R = city.R, run = R.run; this.u = Math.min(this.W, Math.max(0, this.u)); this.v = Math.min(this.H, Math.max(0, this.v)); city.seen = { z };
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); x.fillStyle = '#1b1e22'; x.fillRect(0, 0, w, h); x.save(); x.translate(w / 2, h / 2); x.scale(z, z); x.translate(-this.u, -this.v); x.imageSmoothingEnabled = true; x.drawImage(img.cv, 0, 0, img.cv.width / img.k, img.cv.height / img.k); x.lineJoin = x.lineCap = 'round';
    x.beginPath(); x.rect(0, 0, this.W, this.H); x.clip(); x.strokeStyle = '#1d4a66'; for (let i = 0; i < RIVER.length - 1; i++) { const a = RIVER[i], b = RIVER[i + 1]; x.lineWidth = a[2] + b[2]; x.beginPath(); x.moveTo(...this.px(-a[0], a[1])); x.lineTo(...this.px(-b[0], b[1])); x.stroke(); }
    if (z > 0.3) { x.fillStyle = '#434a52'; x.fill(this.houses); } for (const d of [0, 1]) { for (const l of this.lines) if (l.d === d) { x.lineWidth = Math.max(l.w, 2.2 / z) + 2.4 / z; x.strokeStyle = '#14161a'; x.stroke(l.p); } for (const l of this.lines) if (l.d === d) { x.lineWidth = Math.max(l.w, 2.2 / z); x.strokeStyle = l.k === 's' ? '#c99a5b' : l.k === 'b' ? '#b5aea3' : l.w > 11 ? '#f0e6c8' : '#d9dbdc'; x.stroke(l.p); } }
    if (run) { x.beginPath(); for (let i = run.at; i < run.path.length; i += 4) { const [a, b] = this.px(T.x[run.path[i]], T.z[run.path[i]]); i === run.at ? x.moveTo(a, b) : x.lineTo(a, b); } x.lineWidth = 7 / z; x.strokeStyle = GREEN; x.stroke(); }
    for (const q of R.zones) { x.beginPath(); x.arc(...this.px(q.x, q.z), q.r, 0, 7); x.fillStyle = 'rgb(255 90 30/.4)'; x.fill(); } x.restore();
    // napisy: najpierw miejsca do jazdy, potem ważne budynki, na końcu ulice; każdy tylko tam, gdzie nic nie zasłania
    const used = (this.used = []), free = (a, b, r, t) => !this.clash(a, b, r, t) && used.push([a, b, r, t]) > 0, inside = (a, b, m = 40) => a > -m && b > -m && a < w + m && b < h + m, text = (s, a, b, c, halo) => { x.lineWidth = 3.5; x.strokeStyle = halo; x.strokeText(s, a, b); x.fillStyle = c; x.fillText(s, a, b); }; x.lineJoin = 'round'; x.textBaseline = 'middle';
    const M = this.marks(), me = city.g.car; for (const m of M) { const [a, b] = this.to(m.x, m.z); if (inside(a, b)) used.push([a, b, 13, 13]); } { const [a, b] = this.to(me.p[0], me.p[2]); used.push([a, b, 14, 14]); } x.textAlign = 'left'; const tags = []; x.font = `700 14px ${FONT}`; for (const m of M) { const [a, b] = this.to(m.x, m.z); if (!inside(a, b)) continue; const l = x.measureText(m.n).width; if (free(a + 18 + l / 2, b, l / 2 + 3, 9)) tags.push([m.n, a + 17, b, m.c]); }
    const sights = []; if (z > 0.16) { x.font = `600 13px ${FONT}`; for (const [n, e, q] of SIGHTS) { const [a, b] = this.to(-e, q); if (!inside(a, b)) continue; const l = x.measureText(n).width; if (free(a, b + 6, l / 2 + 4, 15)) sights.push([n, a, b]); } }
    x.textAlign = 'center'; for (const s of this.names) this.street(s, text); x.textAlign = 'center'; x.font = `600 13px ${FONT}`; for (const [n, a, b] of sights) { x.save(); x.translate(a, b - 2); x.rotate(Math.PI / 4); x.fillStyle = INK; x.fillRect(-6, -6, 12, 12); x.fillStyle = '#7fd0ff'; x.fillRect(-4, -4, 8, 8); x.restore(); text(n, a, b + 14, '#c9ecff', '#14161a'); }
    for (const m of M) { const [a, b] = this.to(m.x, m.z), r = m.id === this.sel ? 14 : 11; if (!inside(a, b)) continue; x.fillStyle = INK; x.fillRect(a - r - 2, b - r - 2, r * 2 + 4, r * 2 + 4); x.fillStyle = m.c; x.fillRect(a - r, b - r, r * 2, r * 2); x.fillStyle = INK; x.font = `700 15px ${FONT}`; x.fillText(m.t, a, b + 1); } x.textAlign = 'left'; x.font = `700 14px ${FONT}`; for (const [n, a, b, c] of tags) text(n, a, b, c, INK);
    x.textAlign = 'center'; for (const r of city.g.rivals.all) if (r.st) { const [a, b] = this.to(r.C.p[0], r.C.p[2]); city.arrow(x, a, b, Math.atan2(r.C.R[2], r.C.R[8]), 1.2, '#4aa8f0'); text(r.name || 'Znajomy', a, b - 21, '#bfe0ff', INK); } const [a, b] = this.to(me.p[0], me.p[2]); city.arrow(x, a, b, Math.atan2(me.R[2], me.R[8]), 1.5, '#fff'); x.font = `700 13px ${FONT}`; text('Ty', a, b - 25, '#fff', INK);
  }
  clash(a, b, r, t) { return this.used.some((q) => Math.abs(q[0] - a) < q[2] + r && Math.abs(q[1] - b) < q[3] + t); }
  // nazwa wzdłuż ulicy: na dość prostym kawałku, powtarzana co kilkaset pikseli
  street(s, text) {
    const { x, z, w, h } = this, size = Math.max(11, Math.min(15, s.w * z * 0.95)), show = s.w > 11 ? 0.14 : s.len > 700 ? 0.3 : 0.5; if (z < show) return; x.font = `600 ${size}px ${FONT}`; const l = x.measureText(s.n).width + 10, need = l / z; let last = null;
    for (const P of s.L) { let from = 0; for (let i = 1; i < P.length; i++) { const A = P[from], B = P[i], d = Math.hypot(B[0] - A[0], B[1] - A[1]); if (d < need) continue; const m = P[(from + i) >> 1], mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, a = (mx - this.u) * z + w / 2, b = (my - this.v) * z + h / 2; if (a > 10 && b > 10 && a < w - 10 && b < h - 10 && Math.hypot(m[0] - mx, m[1] - my) * z < 7 && (!last || Math.hypot(a - last[0], b - last[1]) > 420)) {
      let g = Math.atan2(B[1] - A[1], B[0] - A[0]); if (g > Math.PI / 2) g -= Math.PI; if (g < -Math.PI / 2) g += Math.PI; const n = Math.max(2, Math.ceil(l / 22)), c = Math.cos(g), q = Math.sin(g), dots = Array.from({ length: n }, (_, j) => ((j + 0.5) / n - 0.5) * l); if (dots.every((t) => !this.clash(a + c * t, b + q * t, 9, 8))) { for (const t of dots) this.used.push([a + c * t, b + q * t, 9, 8]); x.save(); x.translate(a, b); x.rotate(g); text(s.n, 0, 0.5, '#fff', '#22262b'); x.restore(); last = [a, b]; } } from = i; } }
  }
}
