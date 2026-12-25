// Budynki Traktu Królewskiego, po których poznaje się miejsce: gdzie stoją, jaki mają mur i co przed nimi stoi. Bez grafiki, działa też w Node.
// Współrzędne w metrach na wschód i północ, jak w dane.js. Obrysy pochodzą z mapy, a barwy i podziały elewacji z opisu budowli.
export const KNOWN = [
  { id: 'krzyz', e: -293, n: 770, st: 5, col: '#cfc6b2', top: '#6f4a3c', roof: true },
  { id: 'staszic', e: -193, n: 647, st: 0, col: '#cdc8ba', top: '#6b7a72' },
  { id: 'wizytki', e: -268, n: 1038, st: 5, col: '#d9cdb0', top: '#7a4e3e', roof: true },
  { id: 'prezydent', e: -343, n: 1256, st: 0, col: '#dedad0', top: '#66716b' },
  { id: 'karmelici', e: -389, n: 1362, st: 5, col: '#cdbf9f', top: '#7a4e3e', roof: true },
  { id: 'anna', e: -459, n: 1602, st: 5, col: '#ddcfae', top: '#7a4e3e', roof: true },
  { id: 'hotel1', e: -328, n: 1185, st: 0, col: '#d6cbb2' },
  { id: 'hotel2', e: -436, n: 1127, st: 0, col: '#d8c9a6' },
  { id: 'potocki', e: -482, n: 1196, st: 0, col: '#ddd2b8' },
  { id: 'kantow', e: -389, n: 1029, st: 1, col: '#b9ac94' },
];
export const known = (e, n) => KNOWN.find((k) => Math.abs(k.e - e) < 4 && Math.abs(k.n - n) < 4);
// pomniki i słupy bram: [wschód, północ, promień, wysokość], w nie da się uderzyć
export const SOLID = [[-216.5, 707.5, 2.3, 9], [-352, 1240.5, 2.2, 9], [-274.1, 897.4, 0.95, 7], [-272.2, 893.2, 0.95, 9], [-268.8, 885.6, 0.95, 9], [-266.9, 881.4, 0.95, 7]];
