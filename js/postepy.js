// Postępy jako tekst: przenoszenie zapisu między stroną w Claude, stroną publiczną i kopią na dysku.
// Zapis z linku albo kodu jest obcy, więc przed użyciem przechodzi przez clean().
export const SITE = 'https://ewwx1.github.io/na-styk-gra/', TAG = '#postep=', LINK_MAX = 30000;
const CODE_MAX = 6e6, TEXT_MAX = 2.4e7, isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export async function pack(db) {
  const b = new Uint8Array(await new Response(new Blob([JSON.stringify(db)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function unpack(code) {
  const t = String(code).replace(/\s/g, '').split(TAG).pop(); if (!t || t.length > CODE_MAX) throw new Error('code');
  const b = Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), r = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), dec = new TextDecoder(); let out = '';
  for (;;) { const { done, value } = await r.read(); if (done) break; out += dec.decode(value, { stream: true }); if (out.length > TEXT_MAX) { r.cancel(); throw new Error('code'); } }
  return clean(JSON.parse(out + dec.decode()));
}
// interfejs składa część napisów z zapisu w HTML, więc znaczniki i cudzysłowy odpadają
const wash = (v, deep = 0) => {
  if (deep > 12) return null; if (typeof v === 'string') return v.replace(/[<>"&]/g, ''); if (Array.isArray(v)) return v.map((x) => wash(x, deep + 1)); if (!isObj(v)) return v;
  return Object.fromEntries(Object.entries(v).filter(([k]) => k !== '__proto__').map(([k, x]) => [wash(k), wash(x, deep + 1)]));
};
export function clean(raw) {
  if (!isObj(raw) || !Array.isArray(raw.projects) || !raw.projects.length || !raw.projects.every((p) => isObj(p) && typeof p.base === 'string')) throw new Error('code');
  const d = wash(raw); d.money = Number.isFinite(d.money) ? Math.max(0, d.money) : 0; for (const k of ['set', 'inv', 'best']) if (!isObj(d[k])) d[k] = {};
  for (const [m, cars] of Object.entries(d.best)) { if (!isObj(cars)) { delete d.best[m]; continue; } for (const [c, b] of Object.entries(cars)) if (!isObj(b) || !Number.isFinite(b.t) || !Array.isArray(b.sp)) delete cars[c]; }
  return d;
}
// duchy przejazdów to prawie cała waga zapisu, czasy zostają
export const light = (db) => ({ ...db, best: Object.fromEntries(Object.entries(db.best || {}).map(([m, cars]) => [m, Object.fromEntries(Object.entries(cars).map(([c, { f, ...b }]) => [c, b]))])) });
export const records = (db) => Object.values(db.best || {}).filter((m) => Object.keys(m || {}).length).length;

export class Progress {
  constructor(o) { Object.assign(this, o); this.spare = this.key + '.kopia'; }
  $(i) { return document.getElementById(i); }
  sum(d) { const n = d.projects.length, r = records(d); return `auta: ${n}, ${this.cash(d.money || 0)}, odcinki z rekordem: ${r}`; }
  get undo() { try { return localStorage.getItem(this.spare); } catch { return null; } }
  async open() {
    const db = this.db, full = await pack(db), small = full.length > LINK_MAX ? await pack(light(db)) : full, here = location.href.startsWith(SITE);
    this.panel(`<h2>Postępy</h2><p>Zapis jest tylko w tej przeglądarce (${this.sum(db)}).</p>${here ? '' : `<a class="b2 wide pub" id="pmove" target="_blank" rel="noopener">Przenieś na stałą stronę</a><p style="margin-top:8px">Otworzy publiczną stronę gry i tam zapyta, czy wczytać.${small === full ? '' : ' Duchy przejazdów przenosi tylko kod.'}</p>`}<p>Kod zawiera cały zapis. Możesz go też zachować na wszelki wypadek.</p><button class="b2 wide" data-p="copy">Kopiuj kod postępów</button><textarea class="ta" id="pmine" readonly aria-label="Kod postępów" style="margin-top:8px;min-height:64px"></textarea><p style="margin-top:20px">Masz kod z innego miejsca? Wklej go tutaj.</p><textarea class="ta" id="pcode" aria-label="Kod do wczytania" placeholder="Kod postępów" style="min-height:64px"></textarea><p id="perr" role="status" style="margin:8px 4px 12px"></p><div class="btns"><button data-p="read">Wczytaj kod</button><button data-a="close">Zamknij</button>${this.undo ? '<button data-p="undo">Cofnij ostatnie wczytanie</button>' : ''}</div>`);
    this.$('pmine').value = full; if (!here) this.$('pmove').href = SITE + TAG + small;
  }
  click(e) { const p = e.target.closest('[data-p]')?.dataset.p; if (p) this[{ copy: 'copy', read: 'read', undo: 'back', yes: 'accept' }[p]](e.target); }
  copy(b) { const t = this.$('pmine'), ok = () => { b.textContent = 'Skopiowane'; }; (navigator.clipboard?.writeText(t.value) || Promise.reject()).then(ok, () => { t.select(); try { if (document.execCommand('copy')) return ok(); } catch {} b.textContent = 'Zaznaczone, wciśnij Ctrl+C'; }); }
  async read() { const v = this.$('pcode').value; try { this.ask(await unpack(v)); } catch { this.$('perr').textContent = 'Ten kod jest niepełny. Skopiuj go jeszcze raz w całości.'; } }
  // wejście z linku
  async arrive() {
    if (!location.hash.startsWith(TAG)) return; const code = location.hash; history.replaceState(null, '', location.pathname + location.search);
    try { this.ask(await unpack(code)); } catch { this.panel('<h2>Nie udało się odczytać postępów</h2><p>Link jest niepełny. W grze, z której przenosisz zapis, wybierz Ustawienia, Postępy i skopiuj kod.</p><div class="btns"><button data-a="close">Zamknij</button></div>'); }
  }
  ask(d) { this.next = d; this.panel(`<h2>Wczytać postępy?</h2><p>Do wczytania: <b>${this.sum(d)}</b>.</p><p>Zastąpią to, co jest tutaj: ${this.sum(this.db)}. Wczytanie da się cofnąć w Ustawieniach, w Postępach.</p><p id="perr" role="status"></p><div class="btns"><button data-p="yes">Wczytaj</button><button data-a="close">Zostaw obecne</button></div>`); }
  // najpierw kopia obecnego zapisu; bez miejsca w przeglądarce nic się nie zmienia
  put(next) {
    const now = localStorage.getItem(this.key), old = this.undo, tries = [[JSON.stringify(next), now ?? JSON.stringify(this.db)], [JSON.stringify(next), JSON.stringify(light(this.db))], [JSON.stringify(light(next)), JSON.stringify(light(this.db))]];
    for (const [a, b] of tries) { try { localStorage.removeItem(this.spare); localStorage.setItem(this.key, a); localStorage.setItem(this.spare, b); return true; } catch { try { localStorage.removeItem(this.spare); if (now === null) localStorage.removeItem(this.key); else localStorage.setItem(this.key, now); if (old) localStorage.setItem(this.spare, old); } catch {} } } return false;
  }
  load(d) { if (!this.put(d)) { this.$('perr').textContent = 'Przeglądarka nie ma miejsca na zapis, więc nic się nie zmieniło.'; return; } this.freeze(); location.reload(); }
  accept() { if (this.next) this.load(this.next); }
  back() { try { this.load(clean(JSON.parse(this.undo))); } catch { this.$('perr').textContent = 'Nie da się odczytać kopii.'; } }
}
