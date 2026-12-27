// Pomiary na torze testowym: przyspieszenie, hamowanie, prędkość, przeciążenie w zakręcie i okrążenia. Bez grafiki.
// Zapis próby zostaje dla auta, więc po zmianie części widać obok poprzednie liczby.
const V100 = 100 / 3.6, V200 = 200 / 3.6;
// klucz, nazwa, jednostka, miejsca po przecinku, czy mniej znaczy lepiej
export const ROWS = [
  ['z100', '0–100 km/h', 's', 2, true], ['z200', '0–200 km/h', 's', 2, true], ['brk', 'Hamowanie 100–0', 'm', 1, true],
  ['top', 'Prędkość maks.', 'km/h', 0, false], ['lat', 'Przeciążenie w zakręcie', 'g', 2, false], ['lap', 'Najlepsze okrążenie', '', 2, true],
];
export class Lab {
  constructor(key, prev = null) { this.key = key; this.prev = prev || {}; this.now = {}; this.last = null; this.run = null; this.stop = null; this.v = 0; this.a = 0; this.hd = null; }
  put(k, v) { const low = ROWS.find((r) => r[0] === k)[4], old = this.now[k]; if (old === undefined || (low ? v < old : v > old)) this.now[k] = +v.toFixed(3); }
  lap(t, ok) { this.last = t; if (ok) this.put('lap', t); }
  any() { return Object.keys(this.now).length > 0; }
  step(C, inp, dt) {
    const v = Math.hypot(C.v[0], C.v[2]), was = this.v; this.v = v;
    if (v * 3.6 > 5) this.put('top', v * 3.6);
    // rozpędzanie z miejsca; dotknięcie hamulca albo ręcznego kończy próbę
    if (v < 0.5) this.run = { t: 0, got: 0 };
    else if (this.run) {
      this.run.t += dt;
      if (inp.brake > 0.2 || inp.hand || C.hit > 0.05) this.run = null;
      else { if (this.run.got < 1 && v >= V100) { this.run.got = 1; this.put('z100', this.run.t); } if (v >= V200) { this.put('z200', this.run.t); this.run = null; } }
    }
    // droga hamowania od chwili, gdy przy wciśniętym hamulcu prędkość spada przez 100 km/h
    const braking = inp.brake > 0.5 && inp.gas < 0.2;
    if (!braking || C.hit > 0.05) this.stop = null;
    else if (this.stop === null && was >= V100 && v < V100) this.stop = 0;
    if (this.stop !== null) { this.stop += v * dt; if (v < 1) { this.put('brk', this.stop); this.stop = null; } }
    // przeciążenie: jak szybko skręca tor jazdy, wygładzone przez ćwierć sekundy
    const hd = Math.atan2(C.v[0], C.v[2]);
    if (this.hd !== null && v > 8 && !C.air && !(C.hit > 0.05)) { let d = hd - this.hd; d = Math.atan2(Math.sin(d), Math.cos(d)); this.a += ((Math.abs(d) / dt) * v / 9.81 - this.a) * Math.min(1, dt * 4); if (this.a > 0.2 && this.a < 3) this.put('lat', this.a); }
    else this.a = 0;
    this.hd = hd;
  }
  // wiersze tabeli: co pokazać teraz i poprzednio, i czy jest lepiej
  table(fmt) {
    const show = (v, unit, n) => (v === undefined ? '—' : unit ? `${v.toFixed(n).replace('.', ',')}\u00a0${unit}` : fmt(v));
    return ROWS.map(([k, name, unit, n, low]) => { const a = this.now[k], b = this.prev[k], same = a === undefined || b === undefined || show(a, unit, n) === show(b, unit, n); return { k, name, now: show(a, unit, n), prev: show(b, unit, n), cls: same ? '' : (low ? a < b : a > b) ? 'up' : low ? 'down' : '' }; });
  }
}
