// Estaciones de servicio de toda la ciudad: marquesina sobre pilares, isletas con surtidores, tienda y poste de precios. Sitio, medida y giro de cada
// marquesina: ortofoto a 0,47 m. Colores inventados y sin marcas. Las isletas dejan libres los carriles del callejero que pasan por debajo.
import { PI, LISO, CHAPA, HORMIGON } from './lm_obra.js';
import { entrada, zona } from './lm_kit.js';
const { sin, cos, max, min } = Math, RAD = PI / 180;
/** [estación, x, y, largo, ancho, giro en grados, isletas [u, v], poste de precios [x, y, rumbo de la calle] ] */
const EST = [
  [0,4673,6904,9,5.5,75,[],[4663.5,6894.5,162]],
  [1,-508,5071,26,9,29,[[5.8,0.0]],[-492.4,5055.4,28]],
  [2,-498,5032,26,5.5,-60,[[-5.8,0.0],[5.8,0.0]],[-487.0,5012.9,-149]],
  [2,-486,5042,17,6.5,-60,[[0.0,0.0]],null],
  [3,-2940,4948,22,18,-38,[[-4.8,-7.5],[4.8,-7.5],[-4.8,4.5],[4.8,4.5]],[-2940.0,4932.0,145]],
  [4,-2727,4730,14,7,72,[[0.0,0.0]],[-2719.0,4743.9,-24]],
  [5,1074,4583,22,19,-45,[[-4.8,-6.3],[4.8,-6.3],[-4.8,0.0],[4.8,0.0],[-4.8,6.3],[4.8,6.3]],[1058.0,4583.0,41]],
  [6,-1814,3926,26,20,-42,[[-5.8,-6.7],[5.8,-6.7],[-5.8,0.0],[5.8,0.0],[-5.8,6.7],[5.8,6.7]],[-1833.1,3915.0,-54]],
  [7,3617,3515,19,13,-40,[[-4.0,-3.2],[-4.0,3.2]],[3613.2,3501.0,-122]],
  [8,3664,3510,24,18,62,[[-5.2,-4.5],[5.2,-4.5],[-5.2,4.5],[5.2,4.5]],[3658.6,3530.3,-122]],
  [9,4045,3275,20,18,26,[[-4.2,-4.5],[4.2,-4.5],[-4.2,1.5],[4.2,3.0]],[4026.6,3279.9,31]],
  [10,-304,2312,23,14,-47,[[-5.0,-3.5],[5.0,-3.5],[-5.0,3.5],[5.0,3.5]],[-286.2,2301.8,-141]],
  [11,-480,2241,18,12,-20,[[0.0,-3.0],[0.0,3.0]],[-464.4,2232.0,-116]],
  [12,-446,2208,25,11,66,[[5.5,3.0]],[-425.2,2213.6,50]],
  [13,1792,642,19,6,-5,[[-4.0,0.0],[4.0,0.0]],[1805.1,655.1,-18]],
  [13,1794,631,22,6.5,-5,[[-4.8,0.0],[4.8,0.0]],null],
  [14,571,-932,27,15,-62,[[-8.0,-3.8],[0.0,-3.8],[8.0,-3.8],[-8.0,3.8],[0.0,3.8],[8.0,3.8]],[576.8,-953.7,28]],
  [15,2400,-940,30,14,20,[[-9.0,-3.5],[0.0,-3.5],[9.0,-3.5],[-9.0,3.5],[0.0,3.5],[9.0,3.5]],[2383.0,-957.0,-69]],
  [16,-772,-1550,25,18,30,[[-5.5,-4.5],[5.5,-4.5],[-5.5,4.5],[5.5,4.5]],[-782.8,-1531.4,34]],
  [17,-2622,-2498,6,5,20,[[0.0,0.0]],[-2633.6,-2494.9,-65]],
  [17,-2618.5,-2506.5,6,5,20,[[0.0,0.0]],null],
  [17,-2614.5,-2516,6,5,20,[],null],
  [18,3932,-3343,19,14,60,[[-4.0,-0.5],[4.0,-0.5]],[3949.9,-3338.2,-172]],
  [19,402,-3527,21,14,8,[[-4.5,-3.5],[4.5,-3.5],[-4.5,3.5],[4.5,3.5]],[383.2,-3532.0,-79]],
  [20,1863,-4604,21,20,12,[[-4.5,-6.7],[4.5,-6.7],[-4.5,0.0],[4.5,0.0],[-4.5,6.7],[4.5,6.7]],[1853.2,-4620.9,-34]],
  [21,-992.5,-4631,22,15,87,[[-4.8,-3.8],[4.8,-3.8],[-4.8,3.8],[4.8,3.8]],[-973.2,-4636.2,-120]],
  [22,-3433,-5105,22,19,20,[[-4.8,-6.3],[4.8,-6.3],[-4.8,0.0],[4.8,0.0],[-4.8,6.3],[4.8,6.3]],[-3427.8,-5124.3,109]],
  [23,-964,-5257,17,15,40,[[0.0,-3.8],[0.0,3.8]],[-964.0,-5274.5,157]],
  [24,-3890,-5367,21,18,20,[[-4.5,-4.5],[4.5,-4.5],[-4.5,4.5],[4.5,4.5]],[-3885.0,-5348.2,22]],
  [25,-1565,-5370,21,16,38,[[-4.5,-4.0],[4.5,-4.0],[-4.5,4.0],[4.5,4.0]],[-1580.0,-5366.0,39]],
  [26,-2129,-5737,18,16,80,[[0.0,-4.0],[0.0,4.0]],[-2138.0,-5752.6,-13]],
];
/** tiendas que el Catastro da en la misma mancha que la marquesina: [estación, x, y, largo, ancho, giro] */
const TIENDAS = [[10, -289.6, 2319.6, 10.4, 7.4, -47], [22, -3417, -5098, 8, 17, 20], [24, -3877, -5376, 12, 7, 20], [16, -765, -1558, 15, 5, 30]];
const PAL = ['#b8332b', '#1f5f9e', '#2f7d4a', '#d77a26', '#3a3f45', '#c9a227', '#2a8a8f'], tono = i => PAL[(i * 5 + 3) % 7];
const enM = (o, x, y, g, fn, d = 50) => { const [p] = o.m([[x, y]]); o.en(p[0], o.suelo ? o.suelo(x, y) : d, p[1], g * RAD, () => fn(o)); };

const surtidor = (o, col) => { o.con('#dcdeda', LISO, () => { o.caja(0, .18, 0, .95, 1.75, .55, 'b'); }); o.con(col, LISO, () => o.caja(0, 1.93, 0, 1.05, .42, .62, 'b')); if (!o.q) return;
  o.con('#1c2226', LISO, () => { for (const s of [-1, 1]) { o.caja(0, 1.25, s * .285, .7, .42, .02, ''); for (const x of [-.36, -.12, .12, .36]) o.caja(x, .62, s * .3, .09, .34, .07, ''); } }); };
const isleta = (o, col) => { o.con('#c3beb2', HORMIGON, () => o.caja(0, -.3, 0, 5.2, .47, 1.25, 'b')); o.en(0, 0, 0, 0, () => surtidor(o, col)); if (o.lejos) return; o.con('#d8c33a', LISO, () => { for (const s of [-1, 1]) o.torno([[.07, 0], [.07, .95], [0, .97]], { x: s * 2.35, z: 0, seg: 6 }); }); o.con('#39434a', LISO, () => o.caja(1.45, .17, 0, .45, .85, .45, 'b')); };
/** altura del borde inferior de la marquesina; con el suelo en cuesta manda el punto más alto */
const techo = (o, m) => { const [, x, y, l, w, g] = m, c = cos(g * RAD), s = sin(g * RAD); let z = -1e9; for (const u of [-.5, 0, .5]) for (const v of [-.5, .5]) z = max(z, o.suelo ? o.suelo(x + u * l * c - v * w * s, y + u * l * s + v * w * c) : 50); return z + (w < 6 ? 4.4 : 5); };
const marq = m => o => {
  const [i, x, y, l, w, g, I, P] = m, col = tono(i), z = techo(o, m), [c] = o.m([[x, y]]);
  o.en(c[0], z, c[1], g * RAD, () => {
    const h = w < 6 ? .55 : .95; o.con('#ece9e2', LISO, () => o.caja(0, 0, 0, l, h, w, 't')); o.con('#aeb1af', CHAPA, () => o.cara([[-l / 2, h - .12, w / 2], [l / 2, h - .12, w / 2], [l / 2, h - .12, -w / 2], [-l / 2, h - .12, -w / 2]]));
    o.con(col, LISO, () => { for (const [a, d, L] of [[0, w / 2, l], [PI, w / 2, l], [PI / 2, l / 2, w], [-PI / 2, l / 2, w]]) o.en(0, 0, 0, a, () => o.caja(0, h * .32, d + .03, L + .1, h * .46, .07, 'k')); });
    if (!o.lejos) o.con('#fbf8ee', LISO, () => { const n = max(2, l / 5 | 0), k = max(1, w / 5 | 0); for (let a = 0; a < n; a++) for (let b = 0; b < k; b++) o.caja(((a + .5) / n - .5) * l, -.05, ((b + .5) / k - .5) * w, 1.1, .05, .5, ''); }); // focos del techo
  });
  const cg = cos(g * RAD), sg = sin(g * RAD), at = ([u, v]) => [x + u * cg - v * sg, y + u * sg + v * cg];
  for (const q of I) { const [a, b] = at(q); enM(o, a, b, g, r => isleta(r, col)); for (const s of w < 6 ? [0] : [-1.75]) { const [e, f] = at([q[0] + s, q[1]]), [p] = o.m([[e, f]]), y0 = o.suelo ? o.suelo(e, f) : z - 5; o.en(p[0], 0, p[1], g * RAD, () => o.con('#e3e1da', LISO, () => o.caja(0, y0 - .5, 0, .42, z - y0 + .6, .42, 'bt'))); } }
  if (P) enM(o, P[0], P[1], P[2] + 90, r => { r.con('#e3e1da', LISO, () => r.caja(0, -.5, 0, 1.7, 6.6, .32, 'b')); r.con(col, LISO, () => { r.caja(0, 6.1, 0, 1.9, 1.3, .42, 'b'); }); if (r.lejos) return; r.con('#15191c', LISO, () => { for (const s of [-1, 1]) for (let k = 0; k < 4; k++) r.caja(0, 2.3 + k * .85, s * .165, 1.4, .62, .03, ''); }); for (const a of [0, PI]) r.en(0, 0, 0, a, () => { ['GASÓLEO A', 'SIN PLOMO 95', 'SIN PLOMO 98', 'GLP'].forEach((t, k) => r.texto(t, 0, 5.02 - k * .85, .19, .17, { ancho: 1.25, col: '#f3efe0' })); r.texto('GASOLINERA', 0, 6.75, .23, .28, { ancho: 1.7 }); }); });
};
const tienda = t => o => { const [i, x, y, l, w, g] = t; enM(o, x, y, g, r => { r.con('#e6e2d8', LISO, () => { r.caja(0, -1, 0, l, 4.6, w, 'b'); }); r.con(tono(i), LISO, () => r.caja(0, 2.95, 0, l + .1, .55, w + .1, '')); if (!r.lejos) for (const [a, d, L] of [[0, w / 2, l], [PI, w / 2, l]]) r.en(0, 0, 0, a, () => r.en(0, 0, d, 0, () => entrada(r, 0, { w: L * .7, h: 2.6, vuelo: 0 }))); }); };
const N = [...new Set(EST.map(e => e[0]))];
export const GASOLINERAS = N.map(i => { const E = EST.filter(e => e[0] === i), T = TIENDAS.filter(t => t[0] === i); return zona('gas' + i, 'Estación de servicio', E[0][1], E[0][2], 24, [...E.map(marq), ...T.map(tienda)], { foco: '#fff2d6', fuerza: .55, ventanas: 1.2 }); });
const QUIETOS = EST.flatMap(([, x, y, , , g, I, P]) => { const c = cos(g * RAD), s = sin(g * RAD); return [...I.flatMap(([u, v]) => [-1.9, -.6, .6, 1.9].map(d => [x + (u + d) * c - v * s, y + (u + d) * s + v * c, .62])), ...(P ? [[P[0], P[1], .8]] : [])]; });
const CERCA = TIENDAS.flatMap(([, x, y, l, w, g]) => { const c = cos(g * RAD), s = sin(g * RAD), Q = [[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]); return Q.map((a, i) => [...a, ...Q[(i + 1) % 4]]); });
/** choques: isletas, postes y tiendas */
export function estorbos(x, y, R, out) { for (const p of QUIETOS) if (Math.abs(p[0] - x) < R && Math.abs(p[1] - y) < R) out.posts.push(p); for (const s of CERCA) if (min(s[0], s[2]) < x + R && max(s[0], s[2]) > x - R && min(s[1], s[3]) < y + R && max(s[1], s[3]) > y - R) out.walls.push(s); }
