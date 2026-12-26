// Plazas de la Catedral: Museo de la Catedral, mosaico y cruz de la plaza de la Cruz, enlosado oscuro con radios de mármol de Belluga y Apóstoles.
// Museo y mosaico, medidos sobre una panorámica con posición calculada; radios de mármol, sobre la ortofoto.
import { C, planta, PI, LISO, PIEDRA, VEN, NEGRO, CANC, CUR, ESCA } from './lm_obra.js';
import { zona } from './lm_kit.js';
const { floor, max, hypot, cos, sin } = Math;

const ACE = .13;                                                             // resalte de plazas y aceras sobre la cota del terreno (RAISE en world.js)
/** cota más alta en 60 cm a la redonda: el pavimento de debajo se trocea de otra manera y asomaba por las lomas */
const cima = (o, x, y) => max(o.suelo(x, y), o.suelo(x + .6, y), o.suelo(x - .6, y), o.suelo(x, y + .6), o.suelo(x, y - .6));
/** losa pegada al terreno: cuadrilátero de mapa a,b,c,d (antihorario) troceado para seguir el relieve */
export function losa(o, [a, b, c, d], col, capa = LISO, dz = .03, paso = 1.25) {
  const n = max(1, Math.ceil(max(hypot(b[0] - a[0], b[1] - a[1]), hypot(c[0] - d[0], c[1] - d[1])) / paso)), m = max(1, Math.ceil(max(hypot(d[0] - a[0], d[1] - a[1]), hypot(c[0] - b[0], c[1] - b[1])) / paso)), P = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / m, x = (a[0] * (1 - u) + b[0] * u) * (1 - v) + (d[0] * (1 - u) + c[0] * u) * v, y = (a[1] * (1 - u) + b[1] * u) * (1 - v) + (d[1] * (1 - u) + c[1] * u) * v, [p] = o.m([[x, y]]); P.push([p[0], cima(o, x, y) + ACE + dz, p[1]]); }
  o.con(col, capa, () => { for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i, A = P[k], B = P[k + 1], D = P[k + n + 1], E = P[k + n + 2], uv = [A, B, E, D].map(p => [p[0], p[2]]); o.cara([A, B, E, D], uv); } });
}
/** tira de ancho w entre dos puntos de mapa */
const tira = (o, a, b, w, col, dz, capa) => { const l = hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * w / 2, ny = (b[0] - a[0]) / l * w / 2; losa(o, [[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], col, capa, dz); };

// ═════════════ Belluga, Apóstoles y cabecera ═════════════
const NOR = [[886, -107.5], [915, -102], [943.5, -96.6], [951, -97.5], [960, -118], [968, -138], [975, -143], [995, -138], [1003, -129.5], [1030, -123], [1041, -117], [1048, -104]], SUR = [[886, -135], [915, -138], [943.5, -141.9], [951, -146], [960, -151], [968, -154], [975, -157], [998.5, -166], [1001, -152.5], [1030, -136], [1041, -131.5], [1059, -126.5]];
const RAD = [[900.5, -112], [886.5, -128], [919, -138.3], [945, -142], [975, -157], [955.5, -125], [953, -111], [947, -101]], OTR = [[[1003.5, -131], [1002.3, -150]], [[1006.5, -130], [1019, -139]], [[1029.5, -124], [1035, -134]], [[1041, -118], [1044.5, -130]], [[1046, -115], [1059, -122.5]]];
const suelos = o => { if (o.lejos || !o.suelo) return;
  for (let i = 0; i < NOR.length - 1; i++) losa(o, [SUR[i], SUR[i + 1], NOR[i + 1], NOR[i]], i % 2 ? '#74746f' : '#777772', PIEDRA, .05);
  const m = '#bdb4a5'; for (const p of RAD) tira(o, [941, -130], p, .85, m, .1); for (const [a, b] of OTR) tira(o, a, b, .85, m, .1); };

/** velador con cuatro sillas y sombrilla cuadrada de terraza */
const terraza = (o, x, y, g, sombra) => { const [p] = o.m([[x, y]]), z = o.suelo(x, y) + ACE; o.en(p[0], z, p[1], g, () => {
  if (sombra) { o.con('#8f8b84', LISO, () => { o.caja(0, 0, 0, .6, .08, .6); o.torno([[.03, .05], [.03, 2.7]], { seg: 6 }); }); o.con('#dfd8c8', LISO, () => { const r = 1.55; for (let k = 0; k < 4; k++) o.en(0, 0, 0, k * PI / 2, () => { o.cara([[-r, 2.35, r], [r, 2.35, r], [0, 2.95, 0]]); o.cara([[r, 2.35, r], [-r, 2.35, r], [0, 2.93, 0]], null, C('#a8a293')); o.caja(0, 2.17, r, r * 2, .18, .02, ''); }); }); }
  for (const s of sombra ? [-1] : [0]) o.en(s * .1, 0, s * .75, .3, () => { o.con('#5b5e5e', LISO, () => { o.torno([[.22, 0], [.03, .05], [.03, .72]], { seg: 6 }); o.torno([[.36, .72], [.36, .75], [0, .75]], { seg: 10 }); }); for (let k = 0; k < 4; k++) o.en(0, 0, 0, k * PI / 2 + .4, () => o.con(k % 2 ? '#6d5a45' : '#75624c', LISO, () => { o.caja(0, .42, .72, .42, .05, .42, ''); o.caja(0, .47, .92, .42, .42, .04, ''); for (const a of [-.18, .18]) for (const b of [.54, .9]) o.caja(a, 0, b, .035, .42, .035, 'bt'); })); });
}); };
const terrazas = o => { if (o.lejos || !o.suelo) return; for (let i = 0; i < 9; i++) { const x = 907 + i * 3.7, y = -111.5 + (x - 907) * .165; terraza(o, x, y, .17, true); if (o.q) terraza(o, x + 1.2, y - 3.4, .5 + i, false); } for (let i = 0; i < 3; i++) terraza(o, 891.5 + i * 3.7, -115.5 + i * .6, .17, true); };
/** fuente baja de la plaza de los Apóstoles */
const fuente = o => { const [p] = o.m([[989.5, -152.8]]), z = o.suelo ? o.suelo(989.5, -152.8) + ACE : 41.8; o.en(p[0], z, p[1], .2, () => { o.con('#a89c89', LISO, () => { o.torno([[2.9, -.3], [2.9, .12], [2.5, .14], [2.5, .3], [2.35, .5], [2.55, .62], [2.5, .72], [2.15, .72], [2.1, .3]], { seg: 24 }); o.torno([[.7, .2], [.6, .5], [.34, .8], [.3, 1.5], [.45, 1.7], [1.1, 1.95], [1.15, 2.05], [.9, 2.02], [.2, 1.95], [.16, 2.5], [.28, 2.7], [0, 2.9]], { seg: 16 }); }); o.con('#5d7a80', LISO, () => o.torno([[2.12, .5], [0, .5]], { seg: 24 })); }); };

// ═════════════ Plaza de la Cruz ═════════════
// marco del mosaico: u hacia levante (a lo largo del testero) y v hacia la Catedral, desde la esquina noroeste
const MO = [971.6, -51.3], U = [.9345, .356], V = [.356, -.9345], mo = (u, v) => [MO[0] + U[0] * u + V[0] * v, MO[1] + U[1] * u + V[1] * v];
const mosaico = o => { if (o.lejos || !o.suelo) return; const L = 23.5, W = 14.7, q = (u0, v0, u1, v1, col, dz, capa) => losa(o, [mo(u0, v1), mo(u1, v1), mo(u1, v0), mo(u0, v0)], col, capa, dz, 1.6);
  q(0, 0, W, L, '#7c8085', .03, PIEDRA); const R = '#75564c', N = '#3f4347', G = '#8b8f92';
  for (const [a, b, c, d] of [[0, 0, W, .3], [0, 0, .3, L], [W - .3, 0, W, L], [2.4, 2.4, W - 2.4, 2.75], [2.4, 2.4, 2.75, L], [W - 2.75, 2.4, W - 2.4, L]]) q(a, b, c, d, R, .045);
  const n = 4, w = (W - 5.5) / n, m = floor((L - 2.75) / w); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const u = 2.75 + i * w, v = 2.75 + j * w; q(u + .22, v + .22, u + w - .22, v + w - .22, (i + j) % 2 ? G : '#94989a', .045); if (o.q) { q(u - .09, v, u + .09, v + w, R, .05); q(u, v + w - .09, u + w, v + w + .09, R, .05); } }
  // roleos oscuros en la cenefa
  if (!o.q) return; const vol = (u, v, s, g) => { const P = []; for (let k = 0; k <= 14; k++) { const t = k / 14, a = g + s * t * 7.6, r = .98 * (1 - t * .78); P.push([u + r * cos(a), v + r * sin(a), .17 * (1 - t * .45)]); } o.con(N, LISO, () => { for (let k = 0; k < 14; k++) { const A = P[k], B = P[k + 1], l = hypot(B[0] - A[0], B[1] - A[1]), nu = -(B[1] - A[1]) / l, nv = (B[0] - A[0]) / l, f = (p, e) => { const [x, y] = mo(p[0] + nu * p[2] * e, p[1] + nv * p[2] * e), [c] = o.m([[x, y]]); return [c[0], o.suelo(x, y) + ACE + .05, c[1]]; }, Q = [f(A, 1), f(B, 1), f(B, -1), f(A, -1)], ar = (Q[1][0] - Q[0][0]) * (Q[2][2] - Q[0][2]) - (Q[1][2] - Q[0][2]) * (Q[2][0] - Q[0][0]); o.cara(ar < 0 ? Q : Q.reverse()); } }); };
  for (let k = 0; k < 10; k++) for (const u of [1.35, W - 1.35]) vol(u, 1.4 + k * 2.2, k % 2 ? 1 : -1, k % 2 ? 0 : PI); for (let k = 0; k < 5; k++) vol(3.4 + k * 2, 1.35, k % 2 ? 1 : -1, k % 2 ? PI / 2 : -PI / 2); };
/** cruz de piedra sobre pedestal, a poniente de la calle Cánovas */
const cruz = o => { const x = 1004.5, y = -50.8, z = o.suelo ? o.suelo(x, y) + ACE : 41.5, [p] = o.m([[x, y]]); o.en(p[0], z, p[1], .3653, () => o.con('#a39682', LISO, () => { o.caja(0, -.3, 0, 4.2, .5, 4.2, ''); o.caja(0, .2, 0, 3.3, .3, 3.3, ''); o.caja(0, .5, 0, 2, .45, 2, ''); o.caja(0, .95, 0, 1.6, 2.6, 1.6, ''); o.cornisa([[-.8, .8], [.8, .8], [.8, -.8], [-.8, -.8]], 3.4, .5, .28); o.tapa([[-.8, .8], [.8, .8], [.8, -.8], [-.8, -.8]], 3.9); o.tronco(0, 3.9, 0, 1, 1, .5, .5, .4); o.torno([[.2, 4.2], [.26, 4.4], [.17, 4.55], [.14, 6.9], [.24, 7], [.18, 7.2]], { seg: 10 }); o.cruz(0, 7.1, 0, 1.6, .16); })); };

// ═════════════ Museo de la Catedral (antiguo claustro) ═════════════
const MUS = [[971.5, -51.3], [981.9, -80.9], [983.7, -86.7], [952.5, -97.5], [945.3, -61.5], [946, -60]], PI2 = '#9b917f', REV = '#cbb5a4', MOL = '#a99d89';
const museo = o => { const Y = 41.35, P = planta(o.m(MUS)); o.ed(Y, () => {
  if (o.lejos) { o.con(PI2, PIEDRA, () => o.prisma(P, -1, 8.6, false)); o.con(REV, LISO, () => o.prisma(P, 8.6, 16, true)); o.faldones(P, 16, 1.6, 5, { vuelo: .7, col: '#a4745a' }); return; }
  const cara = (a, b, ejes, portal) => o.linea(a, b, (_, l) => { const B = [], A = [];
    ejes.forEach((s, i) => { const x = l / 2 - s, g = i % 2 === 0; // los ejes se cuentan desde la esquina de la plaza, a la derecha del frente
      if (g) { if (i === 0 && portal) B.push({ t: 'a', x, y: 0, w: 2.1, h: 3.9, cel: NEGRO, prof: .8, marco: .42, sal: .12, cm: MOL }); else B.push({ t: 'r', x, y: 2.2, w: 1.3, h: 1.3, cel: CANC, prof: .35, tono: [.6, .6, .6] }); B.push({ t: 'r', x, y: 4.95, w: 1.5, h: 2.4, cel: VEN, prof: .3 }); A.push({ t: 'r', x, y: 9.15, w: 1.9, h: 2.3, cel: CUR, prof: .2, marco: .25, sal: .08, cm: MOL }); }
      else { B.push({ t: 'r', x, y: 4.95, w: 1.35, h: 2, cel: ESCA, prof: .35 }); A.push({ t: 'r', x, y: 9.7, w: 1.3, h: 1.5, cel: CUR, prof: .25 }); }
      A.push({ t: 'r', x, y: 13.05, w: 1.5, h: 1.15, cel: ESCA, prof: .25 }); });
    o.con(PI2, PIEDRA, () => o.pano([-l / 2, -1, l / 2, 8.6], B)); o.con(REV, LISO, () => o.pano([-l / 2, 8.6, l / 2, 16], A));
    o.con(MOL, LISO, () => { o.cornisa([[-l / 2, 0], [l / 2, 0]], 8.2, .8, .38, false); o.faja([[-l / 2, 0], [l / 2, 0]], 4.65, .2, .1, false); o.faja([[-l / 2, 0], [l / 2, 0]], 12.6, .14, .08, false); o.cornisa([[-l / 2, 0], [l / 2, 0]], 15.2, .9, .55, false); });
    ejes.forEach((s, i) => { const x = l / 2 - s; if (i % 2) { o.con(MOL, LISO, () => o.caja(x, 9.5, .1, 1.7, .16, .2, '')); return; } o.enrejado(x - .85, 4.8, x + .85, 7.5, .16); o.con(MOL, LISO, () => { o.fronton(x, 12, 3, .65, .3, 't'); for (const k of [-1, 1]) o.caja(x + k * 1.25, 9.1, .06, .2, 2.9, .12, 'k'); }); o.balcon(x, 9.05, 2.6, .45); }); });
  const AX = [3.2, 6.7, 10.2, 13.9, 17.5, 21.1, 24.7, 28.3]; cara(MUS[1], MUS[0], AX, true); cara(MUS[0], MUS[5], [3, 6.6, 10.2, 13.8, 17.4, 21, 24.2], false); cara(MUS[4], MUS[3], [3, 6.8, 10.6, 14.4, 18.2, 22, 25.8, 29.6, 33.4], false);
  o.con('#8d8372', LISO, () => o.tapa(P, 16)); o.faldones(P, 16.05, 1.6, 5, { vuelo: .75, col: '#a4745a' });
  // farol de brazo de la fachada a la plaza
  o.linea(MUS[1], MUS[0], (_, l) => o.con('#24221f', LISO, () => { const x = l / 2 - 8.8; o.caja(x, 5.4, .5, .05, .06, 1, ''); o.caja(x, 5.1, .1, .06, .6, .06, ''); o.tronco(x, 5.5, .95, .22, .22, .42, .42, .6); o.tronco(x, 6.1, .95, .5, .5, .06, .06, .3); }));
}); };

const op = { foco: '#ffd9a8', fuerza: .2 };
export const PLAZAS = [zona('belluga_suelo', 'Plaza del Cardenal Belluga', 965, -130, 80, [suelos, terrazas, fuente], { ...op, fuerza: .04 }), zona('plaza_cruz', 'Plaza de la Cruz', 985, -58, 34, [mosaico, cruz], { ...op, fuerza: .04 }), zona('museo_catedral', 'Museo de la Catedral', 964, -74, 32, [museo], op)];
