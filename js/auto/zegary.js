// Tarcze zegarów rysowane z układu danego auta (auto/wnetrza.js). Wskazówki obrotomierza i prędkościomierza są bryłami w cockpit.js.
export const A0 = 2.25, A1 = -2.25; // kąt wskazówki na zerze i na końcu skali
const FN = '"Saira Extra Condensed","Arial Narrow",sans-serif', PX = 5600; // pikseli na metr tarczy
export const sizeOf = (c) => [Math.round(c.w * PX), Math.round(c.h * PX)];
const SMALL = { temp: ['°C', ['50', '90', '130'], 0.5], fuel: ['PALIWO', ['0', '½', '1'], 0.72], oil: ['OLEJ', ['0', '5', '10'], 0.55], boost: ['BAR', ['0', '1', '2'], 0.2], volt: ['VOLT', ['8', '12', '16'], 0.68] };

export function drawDials(x, c, { red, top, spec }) {
  const [W, H] = sizeOf(c), X = (v) => W / 2 + v * PX, Y = (v) => H / 2 - v * PX, at = (u) => -Math.PI / 2 - (A0 + (A1 - A0) * u);
  x.clearRect(0, 0, W, H);
  // tło tablicy: prostokąt z obłymi rogami albo same okrągłe tarcze w osobnych puszkach
  if (!c.round) { x.fillStyle = '#08090b'; x.beginPath(); x.roundRect(2, 2, W - 4, H - 4, c.square ? 26 : H * 0.34); x.fill(); }
  const face = (d) => {
    const cx = X(d.x), cy = Y(d.y), R = d.r * PX; x.fillStyle = '#0b0c0e'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
    x.lineWidth = R * (c.round ? 0.075 : 0.035); x.strokeStyle = c.round ? '#9ca0a7' : '#3a3e46'; x.beginPath(); x.arc(cx, cy, R * 0.955, 0, 7); x.stroke(); return [cx, cy, R * 0.9];
  };
  const ticks = (cx, cy, R, n, sub, big = 0.20) => { for (let i = 0; i <= n * sub; i++) { const main = i % sub === 0, a = at(i / (n * sub)), r = R * (1 - (main ? big : big * 0.5)); x.strokeStyle = c.tick; x.lineWidth = Math.max(2, R * (main ? 0.035 : 0.018)); x.beginPath(); x.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.stroke(); } };
  const label = (s, px, py, size, col = c.ink, wt = 700) => { x.fillStyle = col; x.font = `${wt} ${size}px ${FN}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, px, py); };
  // duża tarcza z liczbami
  const main = (d, max, step, sub, warn, unit, size) => {
    const [cx, cy, R] = face(d), n = Math.round(max / step);
    if (warn) { x.strokeStyle = '#e8431a'; x.lineWidth = R * 0.09; x.beginPath(); x.arc(cx, cy, R * 0.93, at(warn / max), at(1)); x.stroke(); }
    ticks(cx, cy, R, n, sub, 0.16);
    for (let i = 0; i <= n; i++) { const a = at(i / n); label(String(i * step), cx + Math.cos(a) * R * 0.62, cy + Math.sin(a) * R * 0.62, R * size, c.ink, 800); }
    label(unit, cx, cy - R * 0.22, R * 0.14, '#8f949e', 600);
  };
  const tmax = Math.ceil(red / 1000) + 1; main(c.tach, tmax, 1, 2, red / 1000, 'x1000', 0.34); main(c.speed, top, 40, 4, 0, 'km/h', 0.28);
  // okienko biegu pod osią wskazówki
  { const g = c.info.x, gy = c.info.y; x.fillStyle = '#15171b'; x.beginPath(); x.roundRect(X(g) - 0.013 * PX, Y(gy) - 0.016 * PX, 0.026 * PX, 0.032 * PX, 8); x.fill(); }
  // małe wskaźniki stoją w miejscu
  const needle = (cx, cy, R, u) => { const a = at(u); x.strokeStyle = c.needle; x.lineWidth = Math.max(4, R * 0.09); x.lineCap = 'round'; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82); x.stroke(); x.lineCap = 'butt'; x.fillStyle = '#24262b'; x.beginPath(); x.arc(cx, cy, R * 0.14, 0, 7); x.fill(); };
  for (const d of c.small) {
    const [cx, cy, R] = face(d);
    if (d.kind === 'clock') { for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; x.strokeStyle = c.tick; x.lineWidth = i % 3 ? 3 : 7; x.beginPath(); x.moveTo(cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92); x.lineTo(cx + Math.cos(a) * R * 0.72, cy + Math.sin(a) * R * 0.72); x.stroke(); } const now = new Date(); for (const [u, len] of [[(now.getHours() % 12 + now.getMinutes() / 60) / 12, 0.5], [now.getMinutes() / 60, 0.78]]) { const a = u * Math.PI * 2 - Math.PI / 2; x.strokeStyle = c.needle; x.lineWidth = 7; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * R * len, cy + Math.sin(a) * R * len); x.stroke(); } continue; }
    if (d.kind === 'combo') { // cztery wskazania w jednej tarczy
      for (const [dx, dy, t, u] of [[-0.42, -0.36, '°C', 0.5], [0.42, -0.36, 'PALIWO', 0.75], [-0.42, 0.42, 'OLEJ', 0.55], [0.42, 0.42, 'VOLT', 0.65]]) { const px = cx + dx * R, py = cy + dy * R; for (let i = 0; i <= 4; i++) { const a = -Math.PI * 0.85 + i / 4 * Math.PI * 0.7; x.strokeStyle = c.tick; x.lineWidth = 3; x.beginPath(); x.moveTo(px + Math.cos(a) * R * 0.34, py + Math.sin(a) * R * 0.34); x.lineTo(px + Math.cos(a) * R * 0.25, py + Math.sin(a) * R * 0.25); x.stroke(); } const a = -Math.PI * 0.85 + u * Math.PI * 0.7; x.strokeStyle = c.needle; x.lineWidth = 6; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * R * 0.3, py + Math.sin(a) * R * 0.3); x.stroke(); label(t, px, py + R * 0.13, R * 0.14, '#a7abb5', 600); }
      continue;
    }
    const [name, nums, u] = SMALL[d.kind], v = d.kind === 'boost' && !spec.boost ? 0 : u; ticks(cx, cy, R, 2, 5, 0.24); nums.forEach((s, i) => { const a = at(i / 2); label(s, cx + Math.cos(a) * R * 0.52, cy + Math.sin(a) * R * 0.52, R * 0.28); }); label(name, cx, cy + R * 0.66, R * 0.24, '#a7abb5', 600); needle(cx, cy, R, v);
  }
}
