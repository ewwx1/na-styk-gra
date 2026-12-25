// Autorzy nagrań i innych składników. Licencje CC BY wymagają autora, źródła, licencji i informacji o zmianach.
// Źródłem pełnych danych jest snd/LICENCJE.md, a zgodność obu list sprawdza test/autorzy.mjs.
const CC = { by3: ['CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/'], by4: ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'], sa4: ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'] };
const WIKI = 'https://commons.wikimedia.org/wiki/File:';
export const SOUNDS = [
  ['R4', 'Rover 216 GSi, 1993', 'Tomlija, Freesound', 'https://freesound.org/people/Tomlija/sounds/106553/', 'by3'],
  ['R5 i V10', 'Volvo 850 T5', 'Jonas Tittmann, Wikimedia Commons', WIKI + '5_cylinder_engine_sound.ogg', 'sa4'],
  ['R6 i V12', 'BMW M3 na lotnisku', 'ikbenraar, Freesound', 'https://freesound.org/people/ikbenraar/sounds/415275/', 'by4'],
  ['V8', 'Lotus V8', 'wikusv, Freesound', 'https://freesound.org/people/wikusv/sounds/232272/', 'by4'],
  ['Delta', 'Lancia Delta Integrale', 'Grzegorz Kalinecki, YouTube; niskie obroty: Tomlija', WIKI + 'Lancia_Delta_Integrale_-_engine_and_exhaust_sound_(YouTube_0qq7MZ00ipI).opus', 'by3'],
  ['Wankel', 'Mazda RX-7, przejazd', 'Taz Ringer, YouTube', WIKI + 'Mazda_RX-7_-_engine_and_exhaust_sound_(YouTube_4z0y1H2REvE).opus', 'by3'],
];
const a = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;
export const authors = () => `<h2>Autorzy</h2><p>Silniki brzmią z nagrań prawdziwych aut. Nagrania zostały pocięte, wyrównane i sklejone w pętle, a V10 i V12 złożone z nagrań R5 i R6.</p><ul class="legs who">${SOUNDS.map(([k, n, w, u, l]) => `<li><span><b>${k}</b><br><small>${a(u, n)}<br>${w}</small></span><span>${a(CC[l][1], CC[l][0])}</span></li>`).join('')}</ul><p>${a('https://threejs.org', 'three.js')} (${a('vendor/three-LICENSE.txt', 'MIT')}), liście i kora z ${a('https://github.com/dgreenheck/ez-tree', 'ez-tree')} (${a('tex/LICENSE-ez-tree.txt', 'MIT')}), kroje ${a('fonts/OFL-Inter.txt', 'Inter')} i ${a('fonts/OFL.txt', 'Saira Extra Condensed')} (OFL 1.1).</p><p>Ulice, budynki, tory i zieleń Warszawy: © współtwórcy ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')}, licencja ${a('https://opendatacommons.org/licenses/odbl/1-0/', 'ODbL 1.0')}, pobrane przez ${a('https://overturemaps.org', 'Overture Maps')} i uproszczone. Rodzaje sklepów i lokali: Overture Places, licencja ${a('https://cdla.dev/permissive-2-0/', 'CDLA Permissive 2.0')}. Rzeźba terenu: ${a('https://registry.opendata.aws/terrain-tiles/', 'Terrain Tiles')}.</p><p>Gra hobbystyczna, bezpłatna. Auta w grze są fikcyjne, wzorowane na rajdówkach z lat 80. Producenci prawdziwych aut i autorzy nagrań nie są związani z grą i jej nie wspierają.</p><div class="btns"><button data-a="close">Zamknij</button></div>`;
