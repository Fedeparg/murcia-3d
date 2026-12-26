// Barrios con poco edificio singular: Espinardo, Churra, El Carmen y Santiago el Mayor.
// Con foto de calle: casa palacio y colegio de la Consolación, colegio público de Espinardo y Hospital Mesa del Castillo. Lo que no tiene foto lleva planta, volumen y cubierta de la ortofoto y del Catastro,
// y una fachada deliberadamente lisa: puerta, nada de portadas ni adornos supuestos.
import { planta, PI, LISO, PIEDRA, LADRILLO, HORMIGON, CHAPA, TEJA, VEN, MAD, PORTON, ALU } from './lm_obra.js';
import { cuerpo, zona, entrada } from './lm_kit.js';
const { sin, cos, max, min, hypot, round } = Math;

const v = (x, y, w, h, x2 = {}) => ({ t: 'r', x, y, w, h, cel: VEN, prof: .28, luz: .25, ...x2 });
/** almohadillado de esquina, alternando dos anchos */
const cadena = (q, x, y0, y1, w, col = '#cfc9bd') => { if (q.lejos) return; q.con(col, PIEDRA, () => { for (let y = y0, k = 0; y < y1 - .1; y += .55, k++) q.caja(x, y, .06, w - (k % 2) * .14, .5, .12, 'k'); }); };
/** ventana con recercado blanco y frontón recto de yeso */
const recerco = (q, x, y, w, h, col, fr) => q.con(col, PIEDRA, () => { for (const s of [-1, 1]) q.caja(x + s * (w / 2 + .13), y, .07, .26, h, .14, 'k'); q.caja(x, y + h, .08, w + .62, .26, .16, 'k'); if (fr) q.fronton(x, y + h + .28, w + .9, .52, .2, 't'); });

// ═════════════ Casa palacio de Espinardo (ladrillo) y casa amarilla de la torre ═════════════
const Y = 51.45, PIED = '#d9d3c6', LAD = '#b79a72', OCRE = '#dcc08a', ZOC = '#c9c5bb';
const palacio = o => { o.ed(Y, () => {
  // crujía delantera: dos plantas de ladrillo claro, cornisa blanca y antepecho
  const P = planta(o.m([[-964.9, 2489.2], [-973.4, 2513.5], [-984.1, 2509.8], [-975.6, 2485.5]]));
  o.con('#b8a690', LISO, () => o.tapa(P, 8.3)); const A = [-964.9, 2489.2], B = [-973.4, 2513.5], D = [-984.1, 2509.8], E = [-975.6, 2485.5];
  o.linea(A, B, (q, l) => { const x = t => t - l / 2, alto = [10.4, 14.3, 18.1, 22.9]; q.con(LAD, LADRILLO, () => { if (q.lejos) { q.caja(0, -2, -.1, l, 11.2, .2, 'bk'); return; }
      q.pano([-l / 2, -2, l / 2, 9.2], [...alto.map(t => v(x(t), 4.75, 1.15, 2.15, { t: 'r' })), v(x(5.6), .55, 1.3, 2.5), v(x(9.6), .35, 1.4, 2.7), v(x(13.9), 0, 2, 3.05, { cel: MAD, prof: .4 }), v(x(18.6), .55, 1.3, 2.5), v(x(22.9), .55, 1.3, 2.5)]); });
    q.con(PIED, PIEDRA, () => { q.caja(0, 7.55, .16, l + .3, .34, .32, 'k'); q.caja(0, 8.95, .02, l + .1, .25, .3, ''); }); if (q.lejos) return;
    for (const t of alto) recerco(q, x(t), 4.75, 1.15, 2.15, PIED, true); for (const t of [5.6, 18.6, 22.9]) { recerco(q, x(t), .55, 1.3, 2.5, PIED, true); q.enrejado(x(t) - .8, .45, x(t) + .8, 3.15, .24, '#1c1b1a'); } recerco(q, x(9.6), .35, 1.4, 2.7, PIED, true); q.enrejado(x(9.6) - .8, .3, x(9.6) + .8, 3.15, .24, '#1c1b1a');
    q.con(PIED, PIEDRA, () => { for (const s of [-1, 1]) q.caja(x(13.9) + s * 1.32, 0, .12, .62, 3.5, .24, 'k'); q.caja(x(13.9), 3.5, .16, 3.7, .42, .32, 'k'); });
    q.con('#a89a86', PIEDRA, () => { q.balcon(x(14.2), 4.55, 9.2, .8); q.balcon(x(22.9), 4.55, 2.3, .8); }); });
  // testero norte: muro de ladrillo y portada de piedra con frontón mixto y reja
  o.linea(B, D, (q, l) => { q.con(LAD, LADRILLO, () => { if (q.lejos) { q.caja(0, -2, -.1, l, 11.2, .2, 'bk'); return; } q.pano([-l / 2, -2, l / 2, 9.2], [v(-l / 2 + 4.6, .1, 2.1, 3.3, { cel: MAD, prof: .5 }), v(l / 2 - 3.6, 4.75, 1.1, 2), v(-l / 2 + 4.6, 5.2, 1.1, 1.9)]); }); q.con(PIED, PIEDRA, () => { q.caja(0, 7.55, .16, l + .3, .34, .32, 'k'); q.caja(0, 8.95, .02, l + .1, .25, .3, ''); });
    if (q.lejos) return; const x = -l / 2 + 4.6; q.con(PIED, PIEDRA, () => { for (const s of [-1, 1]) q.caja(x + s * 1.3, 0, .12, .5, 3.4, .24, 'k'); q.caja(x, 3.4, .17, 3.3, .34, .34, 'k'); q.fronton(x, 3.76, 2.7, .85, .26, 'c'); }); q.enrejado(x - 1.05, .1, x + 1.05, 3.4, .1, '#4a3d30'); });
  for (const [a, b] of [[D, E], [E, A]]) o.linea(a, b, (q, l) => q.con(LAD, LADRILLO, () => q.caja(0, -2, -.1, l, 11.2, .2, 'bk')));
  // torre mirador de la esquina norte
  o.linea([-970.6, 2505.4], B, (q, l) => { const f = 8.4; q.en(0, 0, -.35, 0, () => { q.con(LAD, LADRILLO, () => q.caja(0, 8.2, -f / 2, l, 5, f, 'b')); q.con(PIED, PIEDRA, () => { q.caja(0, 13.1, -f / 2, l + .9, .4, f + .9, ''); q.caja(0, 9.1, -f / 2, l + .24, .22, f + .24, ''); });
      const R = [[-l / 2, 0], [l / 2, 0], [l / 2, -f], [-l / 2, -f]]; q.piramide(R, 13.5, 1.5, 0, -f / 2, { vuelo: .45, col: '#b98a68' });
      if (!q.lejos) for (const [cx, cz, w, r] of [[0, 0, l, 0], [l / 2, -f / 2, f, PI / 2], [-l / 2, -f / 2, f, -PI / 2]]) q.en(cx, 0, cz, r, () => { for (const s of [-1, 1]) { const x = s * w * .24; q.vano([[x - .5, 10, 0], [x + .5, 10, 0], [x + .5, 11.8, 0], [x - .5, 11.8, 0]].map(p => [p[0], p[1]]), .04, VEN); recerco(q, x, 10, 1, 1.8, PIED, true); } }); }); }); }); };
/** casa amarilla de dos plantas con tejado y torre: planta en L, frente a la glorieta y vuelta a la placita */
const casona = o => { o.ed(51.35, () => {
  const S = [-941.8, 2470.4], N = [-951.3, 2487.4], W = [-962.5, 2482], K = [[-960.3, 2477.9], [-958.1, 2479.1], [-952.9, 2470.8], [-955.3, 2469.4], [-952.7, 2465]], H = 8.1;
  const muro = (q, l, hu) => q.con(OCRE, LISO, () => { if (q.lejos) q.caja(0, -2, -.1, l, H + 2, .2, 'bk'); else q.pano([-l / 2, -2, l / 2, H], hu); });
  const zocalo = (q, l, huecos = []) => { if (q.lejos) return; q.con(ZOC, PIEDRA, () => { let a = -l / 2; for (const [x, w] of [...huecos, [l / 2 + .5, 1]]) { const b = x - w / 2; if (b > a) q.caja((a + b) / 2, -2, .04, b - a, 3.25, .08, 'k'); a = x + w / 2; } }); };
  const friso = (q, l) => { if (q.lejos) return; q.con('#d8bb84', LISO, () => { const n = round(l / .62); for (let k = 0; k < n; k++) q.caja(-l / 2 + l * (k + .5) / n, H - .62, .07, .3, .42, .14, 'k'); q.caja(0, H - .22, .1, l, .24, .2, 'k'); }); };
  o.linea(S, N, (q, l) => { const x = t => t - l / 2; muro(q, l, [v(x(3.7), 0, 1.35, 3.1, { cel: MAD, prof: .35 }), v(x(3.7), 4.7, 1.25, 2.4), ...[7.4, 10.9, 14.2].flatMap(t => [v(x(t), 1.55, 1.25, 2.1), v(x(t), 5.05, 1.15, 1.85)]), v(x(17.7), 1.5, 1.05, 2.05), v(x(17.7), 4.7, 1.05, 2.4)]); friso(q, 16); zocalo(q, l, [[x(3.7), 1.35]]); if (q.lejos) return;
    for (const [t, w] of [[.35, .7], [5.9, .75], [16, .62], [19.1, .6]]) cadena(q, x(t), 1.25, t > 15 ? 10.2 : H - .7, w); for (const t of [7.4, 10.9, 14.2]) { q.enrejado(x(t) - .85, 1.35, x(t) + .85, 3.95, .28, '#1b1a19'); q.enrejado(x(t) - .75, 4.95, x(t) + .75, 5.5, .22, '#1b1a19'); } q.enrejado(x(17.7) - .7, 1.35, x(17.7) + .7, 3.85, .26, '#1b1a19'); q.con('#b9b1a2', PIEDRA, () => { q.balcon(x(3.7), 4.65, 2.7, .8); q.balcon(x(17.8), 4.65, 3.5, .8); }); });
  o.linea(N, W, (q, l) => { const x = t => t - l / 2; muro(q, l, [v(x(2), 1.5, 1.05, 2.1), v(x(2), 4.7, 1.05, 2.4), v(x(6.3), 0, 1.35, 2.75, { cel: MAD, prof: .35 }), v(x(6.3), 5.05, 1.15, 1.9), v(x(10), 1.5, 1.05, 2.1), v(x(10), 5.05, 1.15, 1.9)]); zocalo(q, l, [[x(6.3), 2.5]]); q.en(2.2, 0, 0, 0, () => friso(q, l - 4.4)); if (q.lejos) return;
    cadena(q, x(.35), 1.25, 10.2, .7); cadena(q, x(4.25), 1.25, H - .7, .62); q.con('#cfc9bd', PIEDRA, () => { for (const s of [-1, 1]) q.caja(x(6.3) + s * .98, 0, .08, .58, 2.75, .16, 'k'); q.caja(x(6.3), 2.75, .08, 2.54, .6, .16, 'k'); }); q.enrejado(x(10) - .7, 1.35, x(10) + .7, 3.85, .26, '#1b1a19'); q.enrejado(x(2) - .7, 1.35, x(2) + .7, 3.85, .26, '#1b1a19'); q.con('#b9b1a2', PIEDRA, () => q.balcon(x(1.95), 4.65, 3.3, .8)); });
  const Q = [W, ...K, S]; for (let i = 0; i + 1 < Q.length; i++) o.linea(Q[i], Q[i + 1], (q, l) => { const n = l > 5 ? round(l / 4) : 0; muro(q, l, Array.from({ length: n }, (_, k) => [v(-l / 2 + l * (k + .5) / n, 1.5, 1.05, 1.9), v(-l / 2 + l * (k + .5) / n, 5.05, 1.05, 1.8)]).flat()); });
  const P = planta(o.m([S, N, W, ...K])); o.faldones(o.m([S, N, W, [-960.3, 2477.9], [-954.6, 2480.6], [-950.5, 2466.2]]), H, 1.9, 3.3, { vuelo: .75, col: '#a9674a' }); o.con('#8d6a55', LISO, () => o.tapa(P, H - .05));
  // torre: tres huecos en arco, cornisa de arquillos y tejado a cuatro aguas con remate
  o.linea([-949.3, 2483.9], N, (q, l) => { const f = 4.4, h0 = 7.6, h1 = 11; q.con(OCRE, LISO, () => q.caja(0, h0, -f / 2, l, h1 - h0, f, 'b')); const R = [[-l / 2, 0], [l / 2, 0], [l / 2, -f], [-l / 2, -f]]; q.piramide(R, h1 + .05, 1.75, 0, -f / 2, { vuelo: .75, col: '#a9674a' }); q.con('#b9b1a2', PIEDRA, () => q.torno([[.2, h1 + 1.6], [.12, h1 + 1.9], [.2, h1 + 2.2], [.05, h1 + 2.9], [0, h1 + 3]], { z: -f / 2, seg: 6 }));
    if (!q.lejos) for (const [cx, cz, w, r] of [[0, 0, l, 0], [l / 2, -f / 2, f, PI / 2], [0, -f, l, PI], [-l / 2, -f / 2, f, -PI / 2]]) q.en(cx, 0, cz, r, () => { for (const s of [-1, 0, 1]) { const x = s * w * .25; q.vano([[x - .28, 8.75], [x + .28, 8.75], [x + .28, 10], [x + .15, 10.2], [x - .15, 10.2], [x - .28, 10]], .04, VEN); } q.con('#d8bb84', LISO, () => { for (let k = 0; k < 6; k++) q.caja(-w / 2 + w * (k + .5) / 6, h1 - .55, .07, .34, .36, .14, 'k'); q.caja(0, h1 - .2, .1, w + .2, .22, .2, ''); q.caja(0, 8.45, .04, w, .12, .08, 'k'); }); }); }); }); };
// alas del colegio tras el palacio: norte de ladrillo pardo con fajas claras (foto de la calle), poniente y gimnasio sobrios, porche con placas y toldo tensado
const pardo = { muro: '#77634d', capa: LADRILLO, peto: '#77634d', capaP: LADRILLO, hf: 3.6, paso: 3, p: .9, s: 1.2, h: 1.1, prof: .2, hoja: 1, cel: ALU, canto: { h: .5, d: .1, col: '#cfc4ad' }, bajo: { peto: '#c9b99b', capaP: HORMIGON, s: 2.2, h: .8 } }, claro = { muro: '#d3c3a2', capa: HORMIGON, hf: 3.4, paso: 3.6, p: 1, s: 1, h: 1.5, prof: .22, hoja: 1.6 };
const alas = o => { const g = '#8f8c84'; cuerpo(o, [[-984.1, 2509.8], [-1025.9, 2496.3], [-1022.8, 2487.8], [-981.2, 2501.5]], Y, 10.8, pardo, { cub: g, peto: .5, pie: 2 }); cuerpo(o, [[-1025.7, 2487], [-1010.4, 2447], [-1000.6, 2451], [-1013.6, 2490.4]], Y, 9.6, claro, { cub: '#a8a296', peto: .5, pie: 2 }); cuerpo(o, [[-977.4, 2490.6], [-998, 2484.4], [-996.6, 2479.9], [-975.6, 2485.6]], Y, 5.4, claro, { cub: '#d6d5cf', peto: .4, pie: 1 });
  cuerpo(o, [[-1010, 2446], [-991.2, 2399.7], [-979.8, 2406], [-988.4, 2433.6], [-997, 2430.6], [-1001, 2447]], Y, 8.4, { ...claro, muro: '#d8cdb3', ciego: true }, { cub: '#dadcdc', peto: .3, pie: 2 });
  o.ed(Y, () => { const P = [[-992.4, 2453.2], [-974, 2461.4], [-958.6, 2427.6], [-978.4, 2418.4]], p = o.m(P); o.con('#dcdedd', CHAPA, () => o.prisma(planta(p), 7.2, 7.7, true)); if (o.lejos) return; o.con('#cfd2d2', LISO, () => o.tapa(planta(p), 7.2, [], true)); o.con('#c4c8c8', LISO, () => { for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const a = p[i], b = p[(i + 1) % 4], t = k / 4; o.caja(a[0] + (b[0] - a[0]) * t, -1, a[1] + (b[1] - a[1]) * t, .3, 8.2, .3, 'bt'); } }); });
  o.ed(Y, () => { const [c] = o.m([[-961.4, 2455.6]]), B = o.m([[-947.9, 2446], [-947.9, 2464.4], [-958.4, 2466.2], [-965.4, 2461.6], [-967.6, 2455], [-965.4, 2449.2], [-960.2, 2445.6]]), n = B.length; o.con('#eceae4', LISO, () => { for (let i = 0; i < n; i++) { const a = B[i], b = B[(i + 1) % n], T = [[a[0], 3.6, a[1]], [b[0], 3.6, b[1]], [c[0], 7.2, c[1]]]; o.cara(T); o.cara([T[2], T[1], T[0]].map(q => [q[0], q[1] - .04, q[2]])); } }); if (!o.lejos) o.con('#b9bdbd', LISO, () => { for (const b of B) o.torno([[.09, -.5], [.07, 3.7]], { x: b[0], z: b[1], seg: 6 }); o.torno([[.12, -.5], [.1, 7.2]], { x: c[0], z: c[1], seg: 6 }); }); }); };

// ═════════════ Iglesias sin foto: nave a dos aguas y puerta ═════════════
/** a→b: pie de la fachada (el frente queda a la derecha del sentido); f: fondo; k: subida de la cumbrera; r: posición de la cumbrera (.5 = centro) */
const nave = (o, a, b, f, y, H, k, { muro = '#ddd1bb', col = '#b9805f', puerta = 2.2, r = .5, cruz = true, bandas = 0, lisa = false } = {}) => o.ed(y, () => o.linea(a, b, (q, l) => { const c = -l / 2 + l * r, T = [-l / 2, l / 2];
  q.con(muro, LISO, () => { const F = [[T[0], -2], [T[1], -2], [T[1], H], [c, H + k], [T[0], H]]; q.pano(F, q.lejos || lisa ? [] : [v(0, 0, puerta, puerta * 1.45, { cel: MAD, prof: .4 })]); q.en(0, 0, -f, PI, () => q.pano([[T[0], -2], [T[1], -2], [T[1], H], [-c, H + k], [T[0], H]], [])); for (const s of [-1, 1]) q.en(s * l / 2, 0, -f / 2, s * PI / 2, () => { q.caja(0, -2, -.1, f, H + 2, .2, 'bk'); if (!q.lejos && bandas) for (let i = 0; i < bandas; i++) q.vano([[-f / 2 + f * (i + .5) / bandas - .45, H - 2.4], [-f / 2 + f * (i + .5) / bandas + .45, H - 2.4], [-f / 2 + f * (i + .5) / bandas + .45, H - .9], [-f / 2 + f * (i + .5) / bandas - .45, H - .9]], .11, VEN); }); });
  const w = .45, e = (x0, y0, x1, y1) => { const n = q.lejos ? 1 : 1; void n; const P = [[x0, y0, w], [x1, y1, w], [x1, y1, -f - w], [x0, y0, -f - w]]; q.con(col, TEJA, () => q.cara(x0 < x1 ? P : P)); q.con('#7d5a48', LISO, () => q.cara(P.map(p => [p[0], p[1] - .16, p[2]]).reverse())); };
  const sl = k / (c - T[0]), sr = k / (T[1] - c); e(T[0] - w, H - w * sl + .16, c, H + k + .16); e(c, H + k + .16, T[1] + w, H - w * sr + .16);
  if (cruz && !q.lejos) q.con('#3b3a38', LISO, () => q.cruz(c, H + k + .1, -.2, 1.5, .09)); }));
const sanPedro = o => { nave(o, [-960.4, 2563.4], [-951, 2550.2], 34, 51.6, 9.6, 2.6, { col: '#c2a27c', bandas: 5 }); nave(o, [-962.9, 2570.6], [-960.2, 2563.8], 18, 51.6, 6.2, 1.2, { col: '#a58d78', cruz: false, lisa: true, r: .98 }); };
const sanPio = o => { cuerpo(o, [[380, -1416.3], [417.4, -1411], [415.5, -1389.8], [377, -1394.6]], 43, 5.6, { muro: '#cdb9a0', capa: HORMIGON, hf: 5.6, paso: 5, p: 2.6, s: 2.8, h: 1.4, prof: .25 }, { cub: '#9e4f45', peto: .3, pie: 1 });
  nave(o, [377.4, -1397.2], [379.4, -1412.3], 27, 43, 8, 2.4, { col: '#c08a68', muro: '#d8c7ac' }); };
const espirituSanto = o => { nave(o, [-1617.4, 2788.6], [-1610.4, 2775.4], 32.5, 60.9, 8.2, 2.2, { col: '#bb8565', r: .24, bandas: 4 }); };
const santiago = o => { nave(o, [1530.6, -1380.4], [1535.6, -1393], 30, 41.3, 8.4, 2.6, { col: '#b57a59', bandas: 5 }); };

// ═════════════ Colegio público de Espinardo: ladrillo blanco, zócalo y persianas granates (foto de la esquina norte) ═════════════
const GRA = '#7c2f33', ceip = o => { const y0 = 46.9, H = 5.9, B = { muro: '#ddd5c4', capa: LADRILLO, hf: 5.9, paso: 3.4, p: .9, s: 1.7, h: 2.5, hoja: 1.6, prof: .22, tono: [.75, .3, .32] }, r = { cub: '#9c4c47', peto: .45, pie: 1.6 };
  // alturas por la sombra de la ortofoto: ala de poniente de tres plantas, sur de dos
  const F3 = { ...B, hf: 3.45, h: 1.7, s: 1.1 }, W = [[-819, 2222], [-803, 2228.4], [-797.6, 2225.4], [-805.6, 2218.6], [-793.4, 2191], [-801.5, 2187], [-814, 2214.5]]; cuerpo(o, W, y0, 10.4, F3, r); cuerpo(o, [[-845, 2210.6], [-824, 2219.8], [-820.6, 2212.8], [-842, 2203.4]], y0 + .3, 3.8, { ...B, hf: 3.8, h: 1.5, s: 1.2 }, { cub: '#c59a78', peto: .15, pie: 1.6 });
  for (const P of [[[-774, 2251.3], [-770, 2245.4], [-797.6, 2225.4], [-803, 2228.4]], [[-767, 2240], [-760.4, 2234.6], [-778, 2222], [-782.6, 2226.6]]]) cuerpo(o, P, y0, H - .5, B, r);
  cuerpo(o, [[-796, 2197.4], [-767.6, 2215.4], [-765.5, 2210], [-793.4, 2191]], y0, 7, F3, r);
  const F = [[-752.5, 2240.5], [-766, 2257.5], [-774.4, 2251.6], [-767, 2240], [-760.4, 2234.6]]; cuerpo(o, F, y0, H, { ...B, ciego: 1 }, r);
  o.ed(y0, () => { const zocalo = (q, l) => q.con(GRA, LISO, () => q.caja(0, -1.4, .02, l, 2.5, .08, 'k'));
    o.linea(F[0], F[1], (q, l) => { zocalo(q, l); if (q.lejos) return; const n = 7, w = (l - 1.6) / n; for (let i = 0; i < n; i++) { const x = l / 2 - .8 - w * (i + .5); if (i === 3) { q.con('#cfccc4', LISO, () => q.caja(x, 0, .08, 1.7, 3.6, .16, 'k')); q.con('#8d9290', LISO, () => q.caja(x, .05, .12, 1.25, 2.4, .12, 'k')); q.celda([[x - .6, 2.5, .19], [x + .6, 2.5, .19], [x + .6, 3.4, .19], [x - .6, 3.4, .19]], VEN); continue; }
        q.con('#cfccc4', LISO, () => q.caja(x, 1.45, .07, 1.95, 2.65, .14, 'k')); q.con(GRA, LISO, () => { q.caja(x, 1.6, .1, 1.65, 2.4, .14, 'k'); }); q.con('#5f2226', LISO, () => { for (let k = 0; k < 6; k++) q.caja(x - .7 + k * .28, 1.6, .18, .05, 2.4, .04, 'k'); }); if (i < 2) q.con('#8c8274', LISO, () => { for (let a = 0; a < 5; a++) for (let b = 0; b < 2; b++) q.caja(x - .5 + a * .25, .1 + b * .35 + 1.05 - .05, .03, .16, .24, .05, 'k'); }); } });
    for (const [a, b] of [[F[1], F[2]], [F[4], F[0]]]) o.linea(a, b, zocalo); }); };

// ═════════════ Hospital Mesa del Castillo (El Carmen): cuadro de tres plantas con patio, piedra clara y huecos verticales de dos alturas ═════════════
const mesa = o => { const y0 = 42.1, H = 11.6, C0 = '#ddd6c6', P = [[1039, -1745.4], [1071.4, -1737], [1063.4, -1704.2], [1031, -1712.6]];
  cuerpo(o, P, y0, H, { muro: C0, capa: HORMIGON, ciego: 1 }, { cub: '#a9a59b', peto: .7, pie: 1.5, maq: 5, patios: [[[1045.6, -1721.4], [1056.6, -1718.6], [1059.4, -1729.6], [1048.2, -1732.6]]] });
  o.ed(y0, () => o.lados(planta(o.m(P)), (q, l, i) => { const n = 6, w = l / n; for (let k = 0; k < n; k++) { const x = -l / 2 + w * (k + .5), an = (k + i) % 3 === 0 ? 1.5 : 2.3, y1 = k % 2 ? 4.5 : 3.9, y2 = k % 2 ? 10.2 : 10.9;
      if (q.lejos) { q.con('#4a545a', LISO, () => q.caja(x, y1, 0, an, y2 - y1, .06, 'k')); continue; }
      q.con('#6d4a38', CHAPA, () => { q.caja(x, y1 - .1, .02, an + .2, y2 - y1 + .2, .1, 'k'); }); const m = (y1 + y2) / 2; for (const [a, b] of [[y1 + .1, m - .5], [m + .5, y2 - .1]]) q.celda([[x - an / 2 + .08, a, .09], [x + an / 2 - .08, a, .09], [x + an / 2 - .08, b, .09], [x - an / 2 + .08, b, .09]], ALU + (o.rnd() < .5 ? 1 : 0), [.7, .85, .9]);
      if (k % 2) q.celda([[x - .65, 1.1, .05], [x + .65, 1.1, .05], [x + .65, 2.6, .05], [x - .65, 2.6, .05]], VEN); }
    if (!q.lejos) q.con('#bdb5a4', LISO, () => q.caja(0, 3.45, .02, l, .08, .06, 'k')); }));
  if (o.lejos) return; o.ed(y0, () => o.linea(P[0], P[1], (q, l) => entrada(q, l / 2 - 8, { w: 7, h: 3, vuelo: 5, pilares: true, col: '#e6e4de', rot: 'HOSPITAL', hl: .6, yr: 3.55 }))); };

const op = { foco: '#ffe0b4', fuerza: .12, ventanas: .9 }, igl = { foco: '#ffe0b4', fuerza: .1, ventanas: .8 };
export const BARRIOS = [
  zona('esp_consolacion', 'Colegio de la Consolación y su casa palacio (Espinardo)', -985, 2460, 62, [palacio, casona, alas], op),
  zona('esp_ceip', 'Colegio público de Espinardo', -785, 2222, 48, [ceip], op),
  zona('car_mesa', 'Hospital Mesa del Castillo (El Carmen)', 1051, -1725, 30, [mesa], op),
  zona('esp_sanpedro', 'Iglesia de San Pedro (Espinardo)', -945, 2566, 24, [sanPedro], igl),
  zona('esp_espiritu', 'Iglesia del Espíritu Santo (Espinardo)', -1599, 2790, 24, [espirituSanto], igl),
  zona('car_sanpio', 'Iglesia de San Pío X', 397, -1403, 26, [sanPio], igl),
  zona('car_santiago', 'Iglesia de Santiago el Mayor', 1547, -1382, 22, [santiago], igl),
];
