// Segunda tanda por la ciudad: torres de Juan Carlos I y Atalayas, hospitales, cuartel de Artillería, barrio de San Andrés,
// Verónicas y su mercado, y los puentes del Segura con la planta de la ortofoto.
// Donde no consta cómo es la fachada se deja sobria a propósito: huecos regulares, un material y ningún adorno.
import { planta, PI, LISO, PIEDRA, LADRILLO, HORMIGON, CHAPA, VEN, GOT, PUE, MURO, CUR } from './lm_obra.js';
import { volumen, cuerpo, placas, maquinas, entrada, zona, pano } from './lm_kit.js';
import { cilindro } from './lm_campus.js';
import { historico, aguas } from './lm_centro.js';
import { REINA } from './lm_reina.js';
import { ZIGZAG } from './lm_zigzag.js';
import { BIBLIOTECA } from './lm_biblioteca.js';
import { FLOMESTA } from './lm_belluga.js';
import { PLANO_SF, RONDA, PABELLON } from './lm_plano.js';
const { sin, cos, max, hypot, round } = Math;

const anillo = (x, y, r, n = 20) => Array.from({ length: n }, (_, i) => [x + r * cos(i / n * 2 * PI), y + r * sin(i / n * 2 * PI)]);
const canto = (col, d = .12, h = .4) => ({ h, d, col });
const R = {
  oficinas: { muro: '#c9cbc8', capa: LISO, hf: 3.45, paso: 2.8, p: .3, m: .3, s: .75, h: 2.35, prof: .25, hoja: 1.4, cel: MURO, tono: [.85, .98, 1.08], canto: canto('#d6d7d3') },
  redonda: { muro: '#cfc9bd', capa: HORMIGON, hf: 3.2, paso: 2.8, p: .5, m: .15, s: 1, h: 1.7, min: 1.4, prof: .3, hoja: 1.5, cel: MURO, canto: canto('#dad5ca', .15, .35) },
  mixto: { muro: '#d8d2c6', capa: LISO, hf: 3, paso: 3.2, p: .7, s: .95, h: 1.55, prof: .3, hoja: 1.3, canto: canto('#e2ddd2', .1, .25) },
  vidriado: { muro: '#33414e', capa: LISO, hf: 3.1, paso: 1.5, p: .05, m: .05, s: .04, h: 3, prof: .03, hoja: 1.5, cel: MURO, tono: [.8, 1.05, 1.55], luz: .3 }, // espejo azul en cuadrícula
  hotel: { muro: '#d5d1c5', capa: LISO, hf: 3.1, paso: 3.4, p: .3, s: 1.35, h: 1.15, prof: .3, hoja: 1.6, tono: [.6, .64, .7] },
  hospital: { muro: '#dedad0', capa: LISO, hf: 3.8, paso: 5.4, p: .35, s: 1, h: 1.6, prof: .3, hoja: 1.35, cel: MURO, canto: canto('#e7e4dc', .1, .3) },
  hospital2: { muro: '#d9cdb8', capa: LISO, hf: 3.5, paso: 3.3, p: 1.1, s: 1, h: 1.6, prof: .28, hoja: 1.1, canto: canto('#e3dac8', .08, .25) },
  zocalo: { muro: '#bcb7ac', capa: HORMIGON, hf: 4.5, paso: 5, p: .3, s: .3, h: 3.4, prof: .35, hoja: 1.7, cel: MURO },
  panel: { muro: '#dcdcd6', capa: CHAPA, hf: 5.4, paso: 5, p: 2.4, s: 1.4, h: 1.5, prof: .18, hoja: 1.3 },
};
const cuad = (o, pts, y, H, e, op) => cuerpo(o, pts, y, H, e, { pie: 2.5, ...op });

const JUANCARLOS = [
  o => { // Torre Godoy: prisma de unas veinte plantas y cuerpo bajo en cadena hacia el suroeste
    const y = 49.1; cuad(o, [[-715.5, 2363], [-733.5, 2378], [-747.5, 2361], [-729.5, 2346]], y, 66, { ...R.oficinas, muro: '#c2b498', tono: [.75, .74, .7], canto: canto('#cbbd9f', .5, 1.15) }, { peto: 2.2, cub: '#a59f93' }); o.con('#b9b9b4', LISO, () => { const [p] = o.m([[-731.5, 2362]]); o.en(p[0], y + 66, p[1], .7, () => { o.caja(0, 0, 0, 11, 4, 9, 'b'); o.con('#a4413a', LISO, () => o.caja(0, 4, 0, 7, 4.2, 6, 'b')); if (!o.lejos) { o.con('#c9bc9f', LISO, () => { for (const z of [-9.5, 9.5]) o.caja(0, 4.4, z, 21, .7, .6, ''); for (let k = -5; k <= 5; k++) o.caja(k * 2, 4.4, 0, .4, .6, 19.6, ''); for (const x of [-10, 10]) for (const z of [-9.3, 9.3]) o.caja(x, 0, z, .6, 4.6, .6, ''); }); for (const a of [0, PI / 2, PI, -PI / 2]) o.en(0, 0, 0, a, () => o.texto('TORRE GODOY', 0, 5.4, a % PI ? 3.55 : 3.05, 1.3, { col: '#f3e9dc', ancho: a % PI ? 5.4 : 6.4 })); } }); });
    cuad(o, [[-740.5, 2369.5], [-752, 2378.5], [-765, 2363], [-760.5, 2359.5], [-770.5, 2348], [-763, 2341.5], [-769.5, 2334], [-758, 2324.5], [-745, 2340], [-756.5, 2349.5], [-747.5, 2361]], y, 8.8, R.zocalo, { cub: '#a8a196' });
    if (!o.lejos) o.ed(y, () => { const T = o.m([[-715.5, 2363], [-733.5, 2378], [-747.5, 2361], [-729.5, 2346]]); o.frente(T, [-722, 2354], q => entrada(q, 0, { w: 9, h: 3, vuelo: 3 })); }); },
  o => { // oficinas rojas junto a Torre Godoy
    const c = o.cat('oficinas_rojas'), e = { muro: '#8c4f41', capa: LISO, hf: 3.4, paso: 2.9, p: .45, s: 1, h: 1.75, prof: .22, hoja: 1, tono: [.95, .88, .78] }, op = { pie: 3, peto: 1.6, cub: '#a59f93' };
    volumen(o, o.m([[-724, 2314], [-720, 2309], [-744, 2279], [-730, 2260], [-727, 2264], [-723, 2259], [-720, 2264], [-716, 2260], [-705, 2273.5], [-716, 2321]]), c.z0, 27.5, e, op); volumen(o, o.m([[-699, 2272], [-685, 2290], [-682, 2285], [-678, 2290], [-703, 2323], [-706, 2318], [-709.5, 2323.5], [-700.5, 2277]]), c.z0, 23.8, { ...e, muro: '#87493d' }, op); volumen(o, o.m([[-706, 2278], [-700.8, 2278], [-708.6, 2318], [-715, 2316.5]]), c.z0, 10.2, { ...e, muro: '#6d6a66', p: .15, s: .4, h: 2.5 }, { ...op, peto: .5 });
  },
  o => { // Torre Zambudio: cilindro de dieciocho plantas
    const y = 49.1; volumen(o, planta(o.m(anillo(-732.2, 2444.2, 8.5, 20))), y, 54, R.redonda, { pie: 2, peto: 1.6, cub: '#9d978b' }); cilindro(o, -732.2, 2444.2, 4.6, y + 54, 3.4, '#bdb8ae'); if (!o.lejos) o.ed(y, () => { const [p] = o.m([[-724.6, 2440]]); o.en(p[0], 0, p[1], .5, () => entrada(o, 0, { w: 4.4, h: 3.4, vuelo: 1.6, rot: 'TORRE ZAMBUDIO', hl: .5 })); }); },
  o => { // basamento común, de unos trece metros
    const y = 49, P = [[-745, 2420], [-722, 2433], [-693, 2414], [-727, 2377], [-758, 2407]]; cuad(o, P, y, 12.6, { ...R.zocalo, hf: 4.2 }, { cub: '#c0b299' }); },
  o => { // edificio JC1: hoja alta al noreste y manzana baja alrededor
    const y = 53, A = [[-761.5, 2764], [-750.5, 2773], [-723.5, 2742], [-716, 2734], [-735, 2708.5], [-745, 2717.5], [-736, 2730], [-760, 2760]], B = [[-802, 2718.5], [-763.5, 2666.5], [-735, 2708.5], [-745, 2717.5], [-751, 2703], [-769.5, 2727.5], [-755, 2738], [-768, 2759], [-793.5, 2727]];
    // hotel: testero ciego de hormigón a hiladas, costado blanco de huecos sueltos con las dos últimas plantas de vidrio y, detrás, pastilla de pizarra más alta
    const T = [[-761.5, 2764], [-750.5, 2773]], D = [[-728, 2747.5], [-716, 2734], [-735, 2708.5], [-745, 2717.5], [-736, 2730], [-741, 2736.5]], bl = { muro: '#c9cbc9', capa: LISO, hf: 3.1, paso: 2.5, p: 1.35, s: 1.05, h: 1.1, prof: .2, hoja: 1, tono: [.55, .6, .66] }, ciego = (l, i, a, b) => { const [p, q] = o.m(T); return hypot((a[0] + b[0] - p[0] - q[0]) / 2, (a[1] + b[1] - p[1] - q[1]) / 2) < 1.5 ? { ...bl, muro: '#9d9e99', capa: HORMIGON, ciego: 1 } : null; };
    cuad(o, A, y, 35, bl, { cub: '#aaa294', pie: 3, lado: ciego }); cuad(o, A, y + 35, 7.4, { ...R.vidriado, hf: 3.7 }, { cub: '#aaa294', peto: 1.2, pie: 0, lado: ciego }); cuad(o, D, y, 63, { muro: '#343b42', capa: LISO, hf: 3.1, paso: 1.6, p: .2, s: .5, h: 2.2, prof: .08, hoja: 1.2, cel: MURO, tono: [.3, .33, .38], luz: .12 }, { cub: '#5c5f60', peto: 1.4, pie: 2 }); maquinas(o, o.m(A), y + 42.4, 9, 8);
    if (!o.lejos) o.ed(y, () => { o.linea(T[1], T[0], (q, l) => { q.con('#7f807b', LISO, () => { for (let h = 3.8; h < 42; h += 3.8) pano(q, -l / 2, h, l / 2, h + .1, .04); }); q.texto('HOTEL', 0, 34.5, .1, 3, { col: '#35566b', ancho: 9 }); }); }); cuad(o, B, y, 14.4, { ...R.mixto, hf: 3.6 }, { cub: '#a9a295', pie: 3 }); placas(o, planta(o.m([[-794, 2718], [-764, 2677], [-748, 2693], [-776, 2735]])), y + 14.4, { ang: .95 });
    if (!o.lejos) o.ed(y, () => o.frente(o.m(A), [-726, 2720], q => entrada(q, 0, { w: 8, h: 3, vuelo: 3 }))); },
];
const ATALAYAS = [
  o => { // plataforma con la lucerna redonda de la plaza
    const c = o.cat('atalayas'); volumen(o, c.p, 41.6, 5.2, R.zocalo, { pie: 2.5, cub: '#a99a88', peto: 1 }); const [p] = o.m([[1932, 750]]); if (!o.lejos) o.con('#9fb9c6', LISO, () => o.torno([[7.2, 46.8], [7.2, 47.5], [6.7, 47.6], [0, 48.3]], { x: p[0], z: p[1], seg: 24 }));
    const N = [[1907, 744], [1914, 756], [1923.5, 770.5], [1929, 767], [1920, 750]]; cuad(o, N, 46.8, 5.4, R.vidriado, { pie: 0 }); },
  o => { // torre en esquina curva
    const y = 46.8, T = [[1907, 742], [1911.3, 717], [1915.5, 693], [1917, 689.5], [1919.5, 686], [1923, 684], [1925.5, 683], [1930.5, 682], [1945, 685.4], [1943, 700], [1931, 701], [1925, 708], [1920, 735], [1918.5, 744]]; cuad(o, T, y, 55, { ...R.vidriado, min: 1.6 }, { pie: 0, peto: 2, cub: '#8f9494' }); cuad(o, [[1945, 685.4], [1966, 690.3], [1964, 703], [1943, 700]], y, 15.5, R.vidriado, { pie: 0, cub: '#b5a88e' });
    o.con('#9aa2a5', LISO, () => { const [p] = o.m([[1925, 695]]); o.torno([[6, y + 55], [6, y + 59], [0, y + 59]], { x: p[0], z: p[1], seg: o.lejos ? 8 : 18 }); }); if (!o.lejos) o.ed(41.6, () => o.linea([1908, 737], [1914.6, 698], q => entrada(q, 0, { w: 12, h: 4, vuelo: 3 }))); },
  o => { // hotel, en el costado de levante
    const H = [[1958, 744], [1972, 747], [1978, 716], [1964, 713]]; cuad(o, H, 46.8, 29, R.hotel, { pie: 0, cub: '#a8a49a' }); maquinas(o, o.m(H), 75.8, 5, 3); if (!o.lejos) o.ed(41.6, () => o.linea([1980, 717], [1974.4, 749], q => { entrada(q, 0, { w: 9, h: 3.8, vuelo: 3.4, rot: 'HOTEL AGALIA', hl: .9 }); })); },
];
const MORALES = [
  o => { const y = 39.6, e = R.hospital2; cuad(o, [[883.5, 1070], [958, 1090], [959, 1081], [885, 1062]], y, 21.5, e, { cub: '#c2b9a6' }); cuad(o, [[886, 1052], [890, 1037.5], [964.5, 1057.5], [960, 1071]], y, 21.5, e, { cub: '#a9593f' }); cuad(o, [[917, 1070.5], [928.5, 1073.5], [932.5, 1062], [920.5, 1059.5]], y, 23.6, e, { cub: '#a9593f', pie: 1 }); placas(o, planta(o.m([[893, 1050], [896, 1042], [915, 1047], [912, 1055]])), y + 21.5, { ang: .26 }); placas(o, planta(o.m([[933, 1063], [936, 1053], [958, 1059], [955, 1068]])), y + 21.5, { ang: .26 });
    cuad(o, [[884.5, 1062.2], [889, 1063.2], [892, 1053.4], [886.6, 1052]], y, 18, e, { cub: '#a9593f', pie: 1 }); cuad(o, [[950, 1079], [957.5, 1081], [959.8, 1070.8], [952.5, 1069]], y, 18, e, { cub: '#a9593f', pie: 1 }); if (!o.lejos) o.ed(y, () => o.linea([890, 1037.5], [964.5, 1057.5], q => { q.texto('HOSPITAL MORALES MESEGUER', 0, 20.85, .2, 1.15, { col: '#33586b' }); })); },
  o => { const y = 39.6, e = R.hospital2; cuad(o, [[875.8, 1099.5], [894, 1104.5], [898.5, 1066], [884.6, 1062.8]], y, 11, e, { cub: '#7d4a3e' }); cuad(o, [[932, 1115], [946.5, 1118.8], [953.5, 1089], [937.5, 1085]], y, 14.6, e, { cub: '#a9593f' }); cuad(o, [[906.5, 1108], [918, 1111], [922.5, 1080.6], [911, 1077.5]], y, 8, e, { cub: '#8d8f8e' }); },
  o => { const y = 39.6, e = { ...R.hospital2, hf: 3.8 }; cuad(o, [[894.8, 1028.4], [900.5, 1013], [970, 1030], [967.5, 1045.8]], y, 11.4, e, { cub: '#bdb5a6' }); maquinas(o, o.m([[894.8, 1028.4], [900.5, 1013], [970, 1030], [967.5, 1045.8]]), y + 11.4, 7, 4); const S = [[905, 1005.5], [956, 1018.6], [961.8, 993], [916, 981.5]]; cuad(o, S, y, 11.4, e, { cub: '#bdb5a6' }); maquinas(o, o.m(S), y + 11.4, 10, 9); },
];
/** Pabellón de cuartel: dos alturas de huecos regulares y cubierta a dos aguas. P: rectángulo del Catastro */
function pabellon(o, k, z, h, hc, muro, capa, tej, { trim = '#dccfb4', plana = 0 } = {}) {
  const P = o.cat(k).p; let b = 0; const L = P.map((p, i) => hypot(P[(i + 1) % 4][0] - p[0], P[(i + 1) % 4][1] - p[1])); b = L[0] > L[1] ? 0 : 1; const a = P[b], c = P[(b + 1) % 4], w = L[b], d = L[(b + 1) % 4], cx = (P[0][0] + P[2][0]) / 2, cz = (P[0][1] + P[2][1]) / 2;
  o.en(cx, z, cz, Math.atan2(-(c[1] - a[1]), c[0] - a[0]), () => {
    o.con(muro, capa, () => { o.caja(0, -1.5, 0, w, h + 1.5, d, 'bt'); if (!plana) o.dosAguas(-w / 2, -d / 2, w / 2, d / 2, h, hc, { vuelo: .45, col: tej, colH: muro, capaH: capa }); }); if (plana) o.con(tej, CHAPA, () => { const n = 8, f = t => [-(d / 2 + .3) * cos(PI * t), h + (hc - h) * sin(PI * t)]; for (let i = 0; i < n; i++) { const p = f(i / n), q = f((i + 1) / n); o.cara([[w / 2, q[1], q[0]], [w / 2, p[1], p[0]], [-w / 2, p[1], p[0]], [-w / 2, q[1], q[0]]]); } for (const s of [0, PI]) o.en(0, 0, 0, s, () => { for (let i = 0; i < n; i++) { const p = f(i / n), q = f((i + 1) / n); o.cara([[w / 2, h, -p[0]], [w / 2, h, -q[0]], [w / 2, q[1], -q[0]], [w / 2, p[1], -p[0]]]); } }); });
    if (o.lejos) return; for (const s of [0, PI]) o.en(0, 0, 0, s, () => { o.en(0, 0, d / 2 + .02, 0, () => { const n = round(w / 4.2); for (let i = 0; i < n; i++) { const x = -w / 2 + w * (i + .5) / n; for (const y of [1, 4.6]) if (y + 1.9 < h) o.hueco({ t: y < 2 && i === (n >> 1) ? 'r' : 's', x, y: y < 2 && i === (n >> 1) ? .05 : y, w: y < 2 && i === (n >> 1) ? 2 : 1.2, h: y < 2 && i === (n >> 1) ? 2.8 : 1.8, cel: y < 2 && i === (n >> 1) ? PUE : VEN, marco: .16, prof: -.03, cm: trim }); } o.con(trim, LISO, () => { o.caja(0, h - .35, .1, w, .35, .24, 'k'); o.caja(0, 3.7, .04, w, .22, .1, 'k'); }); }); o.en(w / 2 + .02, 0, 0, PI / 2, () => { for (const x of [-d / 4, d / 4]) for (const y of [1, 4.6]) if (y + 1.9 < h) o.hueco({ t: 's', x, y, w: 1.2, h: 1.8, cel: VEN, marco: .16, prof: -.03, cm: trim }); }); });
  });
}
const ARTILLERIA = [o => { const m = '#d9b48a', L = '#b8714f'; pabellon(o, 'art_a', 43.4, 7.4, 10.6, m, LISO, '#b9bcb8', { plana: 1 }); pabellon(o, 'art_b', 43.3, 7.6, 10.4, L, LADRILLO, '#b0623f'); pabellon(o, 'art_c', 43.3, 7.6, 10, L, LADRILLO, '#77706a'); pabellon(o, 'art_d', 43.3, 7.6, 10.2, L, LADRILLO, '#ad8a63'); pabellon(o, 'art_e', 43.6, 7.6, 10.2, L, LADRILLO, '#ad8a63'); }];
const SANANDRES = [
  o => { // convento de Agustinas: tapia y alas encaladas alrededor de los patios, con la iglesia y su media naranja al norte
    const y = 43, P = o.cat('agustinas').p.map(p => [p[0] + o.x0, o.yy - p[1]]); historico(o, P, y, 10.2, { muro: '#b9935a', trim: '#8f6f55', zoc: '#7f6d5b', tej: '#9a7a5e', plantas: 3, paso: 5, d: 4, sub: 1.3, patios: [[[163, 341], [174, 342.5], [175.5, 326], [165, 324.5]]] }); aguas(o, 150.5, 330, 40, 11, PI / 2 - .14, y, 11.6, 14, '#d8b78c', LISO, '#a9795a'); const [c] = o.m([[149.5, 349]]);
    o.en(c[0], y, c[1], 0, () => { o.con('#d8b78c', LISO, () => o.caja(0, 9, 0, 9.4, 4.8, 9.4, 'b')); if (o.lejos) o.con('#8f8d88', LISO, () => o.torno([[4.4, 13.8], [3, 17], [0, 18.4]], { seg: 8 })); else o.cupula(0, 0, 13.8, 4.2, { tambor: 1.2, alto: 3.4, linterna: 1.6, teja: '#8f8d88', nervio: '#e9dcc0', cruz: true }); }); },
];
const VERONICAS = [
  o => { // iglesia de Verónicas, hoy sala de exposiciones
    const y = 41.9, P = [[500.5, -99.5], [494.5, -112], [526, -127], [533, -114], [525, -109.5], [505.5, -98.5]]; historico(o, P, y, 8.6, { muro: '#d6b083', trim: '#e6d8bb', tej: '#a88664', plantas: 2, paso: 6, d: 3, sub: 1 }); aguas(o, 516, -114.4, 32, 9, -.45, y, 12.4, 15, '#d6b083', LISO, '#a88664'); const [c] = o.m([[506, -109]]);
    o.en(c[0], y, c[1], .45, () => { o.con('#d6b083', LISO, () => o.caja(0, 9, 0, 9.6, 5.6, 9.6, 'b')); if (o.lejos) o.con('#8a8f92', LISO, () => o.torno([[4.4, 14.6], [3, 18], [0, 19.6]], { seg: 8 })); else o.cupula(0, 0, 14.6, 4.3, { tambor: 1.6, alto: 3.8, linterna: 2, teja: '#8a8f92', nervio: '#e6d8bb', cruz: true }); });
    if (!o.lejos) o.ed(y, () => o.linea([494.5, -112], [526, -127], q => { q.con('#e6d8bb', PIEDRA, () => { q.pilastra(4 - 1.8, 0, .55, 5.4, .3); q.pilastra(4 + 1.8, 0, .55, 5.4, .3); q.fronton(4, 5.4, 5, 1.1, .5, 't'); }); q.vano([[3, 0], [5, 0], [5, 3.9], [3, 3.9]], .34, PUE); q.texto('SALA VERÓNICAS', 4, 4.35, .34, .42, { col: '#5a4630' }); })); },
  o => { // mercado de Verónicas (1916): nave larga de ladrillo y revoco con arcos y piñones en las cabeceras
    const y = 42, H = 9.2, P = o.cat('mercado_ver').p, lad = '#ab9279', cre = '#cabca4'; o.ed(y, () => {
      o.lados(P, (q, l) => {
        if (o.lejos) { o.con(cre, LISO, () => pano(o, -l / 2, -2.5, l / 2, H)); o.con('#5b5046', LISO, () => pano(o, -l / 2 + 1, 1, l / 2 - 1, 4.6, .3)); return; }
        const n = max(1, round(l / 6)), larga = l > 24, V = []; for (let i = 0; i < n; i++) { const x = -l / 2 + l * (i + .5) / n; if (!larga && i === (n >> 1)) V.push({ t: 'a', x, y: .05, w: 3.2, h: 5.6, cel: CUR, marco: .3, prof: .35 }); else V.push({ t: 'a', x, y: 3.1, w: l / n * .68, h: l / n * .34 + .7, cel: CUR, tono: [.8, .84, .86], marco: .3, prof: .35 }); }
        o.con(cre, LISO, () => o.pano([-l / 2, -2.5, l / 2, H], V, { prof: .35, cm: '#e0d6c4' })); o.con('#e6e0d2', LISO, () => { for (const v of V) if (v.y > 3) { const r = v.w / 2, y0 = v.y + v.h - r; for (const k of [1, 2, 3, 4, 5]) { const a = PI * k / 6; o.extru([[v.x + .3 * cos(a) - .05 * sin(a), y0 + .3 * sin(a) + .05 * cos(a)], [v.x + .3 * cos(a) + .05 * sin(a), y0 + .3 * sin(a) - .05 * cos(a)], [v.x + r * cos(a) + .05 * sin(a), y0 + r * sin(a) - .05 * cos(a)], [v.x + r * cos(a) - .05 * sin(a), y0 + r * sin(a) + .05 * cos(a)]], -.3, -.22); } o.caja(v.x, y0 - .06, -.26, v.w, .12, .1, ''); } }); o.con('#4a3b34', LISO, () => { for (const v of V) if (v.y > 3) pano(o, v.x - v.w / 2 + .1, .3, v.x + v.w / 2 - .1, 2.3, .14); }); o.con(lad, LISO, () => { o.caja(0, -2.5, .05, l, 3.4, .12, 'bk'); for (let i = 0; i <= n; i++) o.caja(-l / 2 + .3 + (l - .6) * i / n, -2, .1, .7, H + 2, .24, 'bk'); o.caja(0, H - .7, .12, l, .7, .3, 'k'); });
        if (!larga) { o.con(cre, LISO, () => o.extru([[-6, H], [6, H], [4.6, H + 1.6], [2.2, H + 3], [-2.2, H + 3], [-4.6, H + 1.6]], -.5, .05, { detras: true })); o.texto('MERCADO DE VERÓNICAS', 0, H + .6, .1, .75, { col: '#6b5a48', ancho: 9 }); }
      }); o.con('#b7b0a2', LISO, () => o.tapa(P, H)); const [a, b] = o.m([[463, -112], [549, -153.5]]); o.lado(a, b, (_, l) => { o.con(cre, LISO, () => { o.caja(0, H, 0, l - 1, 2.7, 11, 'bt'); o.dosAguas(-l / 2 + .5, -5.5, l / 2 - .5, 5.5, H + 2.7, H + 5, { vuelo: .4, col: '#a5988a', colH: cre, capaH: LISO }); }); if (o.lejos) return;
        for (const g of [0, PI]) o.en(0, 0, 0, g, () => { o.con('#8b8a84', LISO, () => pano(o, -l / 2 + 2, H + .7, l / 2 - 2, H + 2, 5.54)); o.con('#e0d6c4', LISO, () => { for (let x = -l / 2 + 2; x < l / 2 - 1.5; x += 3) o.caja(x, H + .5, 5.55, .4, 1.8, .12, ''); }); }); o.con('#e0d6c4', LISO, () => { for (const x of [-l / 2 + .6, l / 2 - .6]) for (const z of [-5.2, 5.2]) o.pinaculo(x, H + 2.7, z, 3, .7); for (const x of [-l / 2 + .6, l / 2 - .6]) o.jarron(x, H + 4.8, 0, 1.6); }); });
    }); },
];
const ANEXO = [o => { // pabellón al final de la calle de servicio del campus: nave baja de panel claro, cubierta blanca a dos niveles
  const y = 107.3, P = [[-2696, 3650.5], [-2716, 3658], [-2727, 3630], [-2707, 3622.5]]; cuad(o, P, y, 5.2, R.panel, { cub: '#e3e4e0', capaC: CHAPA, peto: .5 }); cuad(o, [[-2715, 3650], [-2718.5, 3648.5], [-2726, 3630.5], [-2713.5, 3625.8], [-2706.8, 3644.5]], y + 5.2, 1.5, { ...R.panel, ciego: 1 }, { pie: 0, cub: '#dfe0dc', capaC: CHAPA, peto: .3 });
  if (!o.lejos) o.ed(y, () => { const Q = o.m(P); o.frente(Q, [-2701.5, 3636], q => { q.en(0, .5, 0, 0, () => entrada(q, 5, { w: 4, h: 2.5, vuelo: .3 })); }); o.frente(Q, [-2706, 3654], q => { q.con('#8d9396', CHAPA, () => q.caja(-4, 0, .06, 4, 3.8, .12, 'bk')); }); }); }];

const op = { foco: '#ffe2b8', fuerza: .22, ventanas: 1.2 };
export const CIUDAD = [
  zona('juancarlos', 'Torre Godoy, Torre Zambudio y JC1', -745, 2540, 240, JUANCARLOS, op), zona('atalayas', 'Torre y hotel de Atalayas', 1944, 725, 55, ATALAYAS, op), REINA, ZIGZAG, BIBLIOTECA, FLOMESTA, PLANO_SF, zona('ronda_norte', 'Torre de Ronda Norte', 483, 671, 50, RONDA, op), zona('pab_toros', 'Pabellón junto a la plaza de toros', 1514, 97, 32, PABELLON, op), zona('morales', 'Hospital Morales Meseguer', 922, 1050, 80, MORALES, op),
  zona('artilleria', 'Cuartel de Artillería', 460, -725, 90, ARTILLERIA, op), zona('san_andres_barrio', 'Convento de Agustinas', 155, 330, 60, SANANDRES, op), zona('veronicas', 'Verónicas y su mercado', 508, -130, 62, VERONICAS, op), zona('umu_anexo', 'Pabellón de servicio del campus', -2712, 3640, 22, ANEXO, op),
];
