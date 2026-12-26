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
  { id: 'tarasy', e: -1269, n: -207, st: 3, col: '#a9a08c', tone: [22, '#a39274', '#87938f', '#8d8f8d'] }, // tone: do tej wysokości pierwsza barwa, wyżej druga, potem dach
  { id: 'teatr', e: -732, n: 1307, st: 1, col: '#cdc2aa', tone: [20, '#cdc2aa', '#c6bba4', '#8a9189'] },
  { id: 'partia', e: 80, n: -82, st: 4, col: '#c9bfa9', tone: [99, '#c9bfa9', '#c9bfa9', '#8f8d86'] },
  { id: 'muzeum', e: 231, n: 0, st: 5, col: '#c4b89e', top: '#8b8982', far: true },
  { id: 'rotunda', e: -599, n: -149, st: 3, col: '#5d686b', tone: [99, '#5d686b', '#5d686b', '#b5b6b2'] },
  { id: 'wiezowiec34', e: -597.5, n: 341.5, st: 1, col: '#c3b597', far: true },
  { id: 'domy1', e: -672, n: -20, st: 3, col: '#9aa3a3', tone: [99, '#8f9a9b', '#8f9a9b', '#8d8f8d'] },
  { id: 'dworzec', e: -1225, n: -332, st: 3, col: '#7f8a8e', top: '#8b8f90', eave: 9 },
  { id: 'kantow', e: -389, n: 1029, st: 1, col: '#b9ac94' },
];
export const known = (e, n) => KNOWN.find((k) => Math.abs(k.e - e) < 4 && Math.abs(k.n - n) < 4);
// pomniki i słupy bram: [wschód, północ, promień, wysokość], w nie da się uderzyć
export const SOLID = [[-216.5, 707.5, 2.3, 9], [-352, 1240.5, 2.2, 9], [-274.1, 897.4, 0.95, 7], [-272.2, 893.2, 0.95, 9], [-268.8, 885.6, 0.95, 9], [-266.9, 881.4, 0.95, 7],
  // słupy pod dachem Dworca Centralnego
  [-1177.3, -279.1, 0.55, 12], [-1172.9, -286.8, 0.55, 12], [-1169.4, -295.7, 0.55, 12], [-1166.6, -305.7, 0.55, 12], [-1163.3, -315.5, 0.55, 12], [-1159.3, -325, 0.55, 12], [-1156.6, -334.1, 0.55, 12], [-1155.2, -342.9, 0.55, 12], [-1159.8, -349.1, 0.55, 12], [-1170.5, -352.8, 0.55, 12], [-1181.1, -356.5, 0.55, 12], [-1191.7, -360.2, 0.55, 12], [-1202.4, -363.9, 0.55, 12], [-1213, -367.6, 0.55, 12], [-1223.6, -371.3, 0.55, 12], [-1234.2, -375, 0.55, 12], [-1244.9, -378.7, 0.55, 12], [-1255.5, -382.4, 0.55, 12], [-1266.1, -386.1, 0.55, 12], [-1273.6, -384.1, 0.55, 12], [-1278, -376.3, 0.55, 12], [-1281.5, -367.4, 0.55, 12], [-1284.3, -357.5, 0.55, 12], [-1287.6, -347.7, 0.55, 12], [-1291.7, -338.1, 0.55, 12], [-1294.4, -329, 0.55, 12], [-1295.8, -320.3, 0.55, 12], [-1291.1, -314.1, 0.55, 12], [-1280.5, -310.4, 0.55, 12], [-1269.9, -306.7, 0.55, 12], [-1259.2, -303, 0.55, 12], [-1248.6, -299.3, 0.55, 12], [-1238, -295.6, 0.55, 12], [-1227.3, -291.9, 0.55, 12], [-1216.7, -288.2, 0.55, 12], [-1206.1, -284.5, 0.55, 12], [-1195.4, -280.8, 0.55, 12], [-1184.8, -277.1, 0.55, 12]];
