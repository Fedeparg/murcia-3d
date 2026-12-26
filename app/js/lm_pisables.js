// Lo que se pisa y lo que frena en los monumentos, fuera de la malla: escalinata y paseo del Puente de los Peligros y fachada de la Catedral.
// Coordenadas de mapa (x este, y norte) y cotas absolutas. Sin dependencias, para que lo usen el mundo, la física y las pruebas.
const { hypot, cos, sin, floor, min, max } = Math;

/** escalinata: a, pie; b, borde del rellano; subida de z0 a z1 en n peldaños; el rellano sigue `mas` metros hasta la acera del puente */
export const ESCALINATA = { a: [724.2, -275.6], b: [737.6, -273.3], w: 5.2, n: 17, z0: 40.55, z1: 43.42, mas: 2.2 };
/** pretil del paseo, de poniente a levante, y losa a cota G entre él y el terreno */
export const RIBERA = { P: [[676, -285.2], [690, -281.2], [702, -277.9], [713, -275.1], [724.3, -272.9]], G: 40.42, d: 4.2 };
const E = ESCALINATA, L = hypot(E.b[0] - E.a[0], E.b[1] - E.a[1]), U = [(E.b[0] - E.a[0]) / L, (E.b[1] - E.a[1]) / L], pt = (s, t) => [E.a[0] + U[0] * s - U[1] * t, E.a[1] + U[1] * s + U[0] * t]; // t>0, al río

/** cota pisable en (x,y) por encima del terreno, o null */
export function pisable(x, y) {
  if (x < 674 || x > 742 || y < -292 || y > -268) return null; const dx = x - E.a[0], dy = y - E.a[1], s = dx * U[0] + dy * U[1], t = dy * U[0] - dx * U[1];
  if (s >= 0 && s <= L + E.mas && Math.abs(t) <= E.w / 2) return E.z0 + (E.z1 - E.z0) * min(E.n, floor(s / ((L - 1.6) / E.n)) + 1) / E.n;
  const R = RIBERA.P; for (let i = 0; i + 1 < R.length; i++) { const a = R[i], b = R[i + 1]; if (x < a[0] || x > b[0]) continue; const v = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); if (y <= v && y >= v - RIBERA.d) return RIBERA.G; } return null;
}
const seg = (a, b, h0, h1) => [a[0], a[1], b[0], b[1], h0, h1], cadena = (P, h0, h1) => P.slice(1).map((b, i) => seg(P[i], b, h0, h1));
// fachada de la Catedral, en el marco del imafronte (x a la derecha, z a la plaza)
const c = cos(.3653), s = sin(.3653), cat = ([x, z]) => { const X = -42.6 - z, Z = 1.6 + x; return [998.4 + X * c + Z * s, -(105.8 - X * s + Z * c)]; };
const MEDIA = [[0, -.4], [5.5, -.4], [5.5, 2.1], [10.8, 2.1], [12.3, 1], [19.7, 1], [19.7, -.6], [26.2, -.6], [26.2, -7]];
const TODOS = [...cadena([...MEDIA.map(([x, z]) => [-x, z]).reverse(), ...MEDIA.slice(1)].map(cat), 38, 60), ...cadena(RIBERA.P, 36, 42), ...[-1, 1].map(k => seg(pt(0, k * E.w / 2), pt(L, k * E.w / 2), 36, 44.4))];
/** barreras sólo para ruedas: pie de la escalinata y borde del rellano */
const RUEDAS = [seg(pt(-.1, -E.w / 2), pt(-.1, E.w / 2), 36, 42.2), seg(pt(L + E.mas, -E.w / 2), pt(L + E.mas, E.w / 2), 41.5, 45)];
/** muro ataludado de la terraza de la Fuensanta: [x, y, coronación, acera] */
export const MURO_FUENSANTA = [[1961.5, -5178, 136.4, 129.2], [1963.6, -5188, 137.8, 130], [1965.4, -5199, 137.6, 129.6], [1965.6, -5209, 137, 129.6], [1963.6, -5219, 135.6, 129.6], [1959.6, -5227.5, 133.6, 130.2], [1956.4, -5232, 131.9, 131]];
/** Plaza Circular: extremos del murete de las letras y cicas [x, y, giro] */
export const LETRERO = [[856.3, 793], [848.9, 785.6]];
export const CICAS = [[832.5, 825.3, 0], [816.3, 819.1, .4], [812.6, 802.6, .2], [827, 790.7, -.3], [842.5, 795.2, -.2], [846.8, 813.9, .8]];
/** pérgola del ficus de Santo Domingo: n horquillas en un círculo */
export const PERGOLA = { c: [933.5, 255], R: 7.6, n: 14 };
/** fuentes con dibujo propio en lm_estatuas.js: [clave, x, y, radio]; las genéricas de OSM que caen aquí se quitan */
export const FUENTES = [['postes', 2869.7, 693, 9.4], ['glorieta', 854.2, -199.4, 2.8], ['malecon', 475.5, -229.6, 3.3], ['floridablanca', 911.3, -566.5, 5.45], ['ribera1', 1550.4, -466.5, 3], ['ribera2', 1413, -493.8, 3.2], ['blanca', 443.3, 139.6, 3.9], ['chica1', 445.2, 70.2, 1.5], ['chica2', 457.2, 77.4, 1.5], ['domingo', 990.6, 369.8, 1.25]];
/** estanques: rectángulos o polígonos que frenan, y centro de la genérica que sustituyen */
const ESTANQUES = [[[868.2, -199.9], [868, -202.2], [887.4, -204.5], [887.7, -202.2]], [[840.5, -196.6], [819.7, -194.1], [819.5, -196.4], [840.2, -198.9]], [[796.6, -190.3], [796, -194.5], [798.6, -194.9], [799.2, -190.6]], [[386.9, 1319.2], [385, 1304.3], [399.5, 1302.4], [401.4, 1317.3]], [[362.4, 422.6], [364.8, 422.6], [364.2, 432], [362.1, 432]], [[362.1, 442], [364.4, 442], [364.2, 451.6], [361.9, 451.6]], [[503.2, -654.8], [515.1, -668.1], [517.3, -666.1], [505.4, -652.9]], [[526.2, -676.3], [524.1, -678.1], [535.9, -691.1], [537.9, -689.3]], [[370, -1271.2], [372.9, -1273.3], [378.7, -1265.3], [375.7, -1263.2]], [[395.7, -171.9], [395.8, -173], [409.9, -171.9], [414.1, -172.7], [422.7, -170.3], [422.5, -169], [413.8, -168.6], [409.6, -169.2]], [[564.9, -266.5], [568.1, -265.3], [569.9, -262.4], [569.6, -259], [567.2, -256.4], [563.6, -255.8], [560.5, -257.7], [559.2, -261.1], [560.4, -264.5]], [[327.4, 444], [331.4, 444], [334.4, 441.3], [337.3, 434.5], [334, 427.2], [331.4, 426.1], [328.5, 429.5], [331, 432.9], [331, 436.4]]];
const PROPIAS = [...FUENTES.map(f => [f[1], f[2]]), [363.3, 437.1], [333.5, 435.3], [989, -152.9], ...ESTANQUES.map(P => [P.reduce((a, p) => a + p[0], 0) / P.length, P.reduce((a, p) => a + p[1], 0) / P.length])];
/** ¿la fuente genérica en (x,y) ya tiene dibujo propio? */
export const fuentePropia = (x, y) => PROPIAS.some(p => hypot(p[0] - x, p[1] - y) < 6);
/** ¿cae dentro de un vaso, de un estanque o del rodal de los cactus? Para no plantar árboles ahí */
export const enFuente = (x, y) => FUENTES.some(f => hypot(f[1] - x, f[2] - y) < f[3] + .3) || hypot(x + 124.6, y - 888.6) < 14.6 || ESTANQUES.some(P => { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) d = !d; return d; });
/** estatuas: [clave, x, y, rumbo al que mira, tipo, alto del pedestal, alto de la figura, color] */
export const ESTATUAS = [['muela', 165, -2090, 330], ['poetas', 2354, 1518, 40], ['ciclista', 605.5, -170.2, 180], ['caballos', 194.4, 1767, 45], ['belluga', 908.6, -206.8, 270, 'pie', 2.6, 2.3], ['francisco', 621.8, -209.3, 180, 'pie', 1.5, 1.9], ['catalina', 634.6, 2.2, 180, 'alto', 5.4, 2.2], ['codorniu', 960.6, 256.6, 250, 'busto', 1.9, .9], ['echegaray', 847.9, 286.9, 180, 'busto', 2.1, .9], ['mercurio', 794.4, 24.4, 200, 'pie', 1.1, 1.8], ['alfonso', 844.9, 714.3, 180, 'pie', 2.4, 2.3], ['mujer', 631.6, 488.7, 160, 'suelo', .35, 1.8], ['dama', 683.9, 469.4, 180, 'pie', 1.2, 1.7], ['frutos', 1447.5, 84.8, 270, 'busto', 1.8, .9], ['sardinero', 800.4, -369.3, 0, 'suelo', .4, 1.9]];
// zonas sueltas: [x0, y0, x1, y1, paredes, postes [x, y, r], cota mínima de quien pasa]
const caja = (P, m) => [min(...P.map(p => p[0])) - m, min(...P.map(p => p[1])) - m, max(...P.map(p => p[0])) + m, max(...P.map(p => p[1])) + m];
const pie = Array.from({ length: PERGOLA.n }, (_, k) => { const a = k * 2 * Math.PI / PERGOLA.n; return [PERGOLA.c[0] + sin(a) * PERGOLA.R, PERGOLA.c[1] - cos(a) * PERGOLA.R, .16]; });
const [LA, LB] = LETRERO, un = [.707 * .36, -.707 * .36], ds = (p, k) => [p[0] - un[0] * k, p[1] - un[1] * k], dl = [.57, .57]; // murete: 0,72 m de grueso y 0,8 m más a cada lado
const Q = [ds([LA[0] + dl[0], LA[1] + dl[1]], 1), ds([LB[0] - dl[0], LB[1] - dl[1]], 1), ds([LB[0] - dl[0], LB[1] - dl[1]], -1), ds([LA[0] + dl[0], LA[1] + dl[1]], -1)];
const ZONAS = [[...caja(MURO_FUENSANTA, 4), MURO_FUENSANTA.slice(1).map((b, i) => { const a = MURO_FUENSANTA[i]; return seg(a, b, min(a[3], b[3]) - 3, max(a[2], b[2]) + 1.1); }), []],
  [...caja([...CICAS, ...LETRERO], 4), cadena([...Q, Q[0]], 36, 46), CICAS.map(([x, y]) => [x, y, 1.15])], [...caja(pie, 1), [], pie],
  [1432, 203, 1446, 212, [seg([1443.7, 209.6], [1440.3, 208.3], 36, 52), seg([1437, 207.1], [1433.6, 205.9], 36, 52)], []], // arco del Museo de Bellas Artes
  [986, -156, 1008, -48, [], [[1004.5, -50.8, 2.3], [989.5, -152.8, 2.95]]], // cruz y fuente junto a la Catedral
  ...ESTANQUES.map(P => [...caja(P, 1), cadena([...P, P[0]], 30, 46), []]), ...[...FUENTES.map(f => f.slice(1)), ...ESTATUAS.map(e => [e[1], e[2], { muela: 1.1, poetas: 1.9, caballos: 2.6, catalina: 1.7, ciclista: .7 }[e[0]] || .7])].map(([x, y, r]) => [x - r, y - r, x + r, y + r, [], [[x, y, r]]]),
  [-141, 873, -108, 904, [], [[-115.8, 896.3, .4], [-123.2, 893, .4], [-120.3, 880.9, .4], [-127.6, 882.2, .4], [-133.8, 881.9, .4], [-133.7, 893.7, .4], ...Array.from({ length: 30 }, (_, k) => { const a = (145 + k * 7.1) * Math.PI / 180; return [-124.6 + 12.6 * cos(a), 888.6 + 12.6 * sin(a), .5]; })], 38.5]]; // plaza a 41,3; el túnel de la ronda pasa debajo, a 35
/** añade a out.walls las paredes cercanas; out.pie: quien pregunta va andando; g: cota del terreno en (x,y). Lo de la calle no estorba a quien va por un túnel debajo ni por un tablero encima */
export function muros(x, y, R, z, out, g = z) {
  if (z > g - 2.8 && z < g + 4.5) for (const [x0, y0, x1, y1, W, P, z0 = -1e9] of ZONAS) if (z > z0 && x > x0 - R && x < x1 + R && y > y0 - R && y < y1 + R) { for (const w of W) if (w[4] < z + 1 && w[5] > z + .2 && min(w[0], w[2]) < x + R && max(w[0], w[2]) > x - R && min(w[1], w[3]) < y + R && max(w[1], w[3]) > y - R) out.walls.push(w); for (const p of P) if (hypot(p[0] - x, p[1] - y) < R + p[2]) out.posts.push(p); }
  if (x < 670 || x > 1010 || y < -300 || y > -60) return; const f = w => { if (w[4] < z + 1 && w[5] > z + .2 && min(w[0], w[2]) < x + R && max(w[0], w[2]) > x - R && min(w[1], w[3]) < y + R && max(w[1], w[3]) > y - R) out.walls.push(w); }; TODOS.forEach(f); if (!out.pie) RUEDAS.forEach(f);
}
