// Campus de Espinardo, segunda parte: estadio de atletismo, campo de fútbol con su grada, pabellones, marquesinas de los aparcamientos y terraza de colores de Economía.
// Plantas, medidas y colores de cubierta y de suelo, leídos en la ortofoto; alturas del Catastro. Los muros de los pabellones son sobrios porque no hay foto de ellos.
import { planta, PI, LISO, HORMIGON, CHAPA, ALU } from './lm_obra.js';
import { cuerpo, marquesina, entrada, zona } from './lm_kit.js';
const { sin, cos, max, min, hypot, round, abs, atan2 } = Math;

const nave = { muro: '#d6d2c6', capa: HORMIGON, hf: 9, paso: 5.4, p: .7, s: 6, h: 1.3, prof: .2, hoja: 1.8, cel: ALU }, chapa = { ...nave, muro: '#cfd2d0', capa: CHAPA };
/** punto sobre el terreno, en el marco de la zona */
const pie = (o, x, y, mas) => { const [p] = o.m([[x, y]]); return [p[0], o.suelo(x, y) + mas, p[1]]; };
/** cara horizontal que siempre mira arriba */
const arriba = (o, Q) => { const [a, b, , d] = Q, e = Q[2]; const s = (b[0] - a[0]) * (e[2] - a[2]) - (b[2] - a[2]) * (e[0] - a[0]) + (e[0] - a[0]) * (d[2] - a[2]) - (e[2] - a[2]) * (d[0] - a[0]); o.cara(s > 0 ? [Q[3], Q[2], Q[1], Q[0]] : Q); };
/** solado sobre el terreno: cuadrilátero de mapa A B C D partido en nu × nv losas */
const solado = (o, A, B, C, D, nu, nv, col, mas = .1, capa = HORMIGON) => { if (o.lejos || !o.suelo) return; const V = (u, v) => pie(o, (A[0] * (1 - u) + B[0] * u) * (1 - v) + (D[0] * (1 - u) + C[0] * u) * v, (A[1] * (1 - u) + B[1] * u) * (1 - v) + (D[1] * (1 - u) + C[1] * u) * v, mas); o.con(col, capa, () => { for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) arriba(o, [V(i / nu, j / nv), V(i / nu, (j + 1) / nv), V((i + 1) / nu, (j + 1) / nv), V((i + 1) / nu, j / nv)]); }); };
/** nave de cubierta a dos aguas muy tendida: esquinas en orden, cumbrera paralela a P0-P1 */
const pabellon = (o, P, y, h, sube, e, cub, x = {}) => { cuerpo(o, P, y, h, e, { pv: false, pie: 3, cub, capaC: CHAPA, peto: .1, ...x }); const Q = o.m(P), [a, b, , d] = Q, w = hypot(b[0] - a[0], b[1] - a[1]), f = hypot(d[0] - a[0], d[1] - a[1]), c = [(Q[0][0] + Q[2][0]) / 2, (Q[0][1] + Q[2][1]) / 2]; o.en(c[0], y, c[1], atan2(-(b[1] - a[1]), b[0] - a[0]), () => o.dosAguas(-w / 2, -f / 2, w / 2, f / 2, h + .1, h + .1 + sube, { vuelo: .5, col: cub, capa: CHAPA, colH: e.muro, capaH: e.capa })); };

// ── pista de atletismo ──
const CP = [-2458.6, 3527.8], EA = [.198, .98], EB = [.98, -.198], enP = (a, b) => [CP[0] + EA[0] * a + EB[0] * b, CP[1] + EA[1] * a + EB[1] * b], RECTA = 42.9;
/** contorno de la pista a distancia r de la recta central: ángulo → [a, b] */
const ovalo = (r, n = 22) => { const P = []; for (const s of [1, -1]) for (let i = 0; i <= n; i++) { const t = PI * i / n; P.push([s * (RECTA + r * sin(t)), s * r * cos(t)]); } return P; };
const pista = o => { if (o.lejos || !o.suelo) return; const y = o.suelo(CP[0], CP[1]) + .13, V = (a, b, m = 0) => { const [p] = o.m([enP(a, b)]); return [p[0], y + m, p[1]]; }, rojo = '#93473c';
  const F = ovalo(45.4), g = 1.38, u = [cos(g), sin(g)], c0 = [-2455.7 - CP[0], 3527.5 - CP[1]], H = (dx, dy) => { const X = dx * u[0] + dy * u[1], Y = -dx * u[1] + dy * u[0], k = min(53.6 / max(1e-6, abs(X)), 32.2 / max(1e-6, abs(Y))); return [c0[0] + dx * k, c0[1] + dy * k]; };
  const esq = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => [i * 53.6 * u[0] - j * 32.2 * u[1], i * 53.6 * u[1] + j * 32.2 * u[0]]), rayo = F.map(([a, b]) => { const p = enP(a, b); return atan2(p[1] - CP[1] - c0[1], p[0] - CP[0] - c0[0]); });
  const T = [...rayo, ...esq.map(e => atan2(e[1], e[0]))].sort((a, b) => a - b), fuera = t => { const d = [cos(t), sin(t)]; let k = 60; for (let i = 0; i < F.length; i++) { const A = enP(...F[i]), B = enP(...F[(i + 1) % F.length]), ax = A[0] - CP[0] - c0[0], ay = A[1] - CP[1] - c0[1], ex = B[0] - A[0], ey = B[1] - A[1], D = d[0] * ey - d[1] * ex; if (abs(D) < 1e-9) continue; const s = (ax * ey - ay * ex) / D, v = (ax * d[1] - ay * d[0]) / D; if (s > 0 && v >= -1e-6 && v <= 1 + 1e-6) { k = s; break; } } return [c0[0] + d[0] * k, c0[1] + d[1] * k]; };
  const W = q => { const [p] = o.m([[CP[0] + q[0], CP[1] + q[1]]]); return [p[0], y, p[1]]; };
  o.con(rojo, HORMIGON, () => { for (let i = 0; i < T.length; i++) { const a = T[i], b = T[(i + 1) % T.length]; if (abs(b - a) < 1e-5) continue; arriba(o, [W(H(cos(a), sin(a))), W(fuera(a)), W(fuera(b)), W(H(cos(b), sin(b)))]); } for (const [a, b] of [[-71.7, -RECTA], [RECTA, 70.6]]) arriba(o, [V(a, -45.4, -.005), V(a, -36.2, -.005), V(b, -36.2, -.005), V(b, -45.4, -.005)]); });
  // calles: ocho rayas blancas y la cuerda
  o.con('#d9d6d0', LISO, () => { for (let k = 0; k < 8; k++) { const r = 36.2 + 1.22 * k, A = ovalo(r - .045), B = ovalo(r + .045); for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length; arriba(o, [V(...A[i], .025), V(...A[j], .025), V(...B[j], .025), V(...B[i], .025)]); } } }); };
/** graderío: n filas desde el frente (z0) hacia atrás */
const filas = (q, l, n, z0, y0, fondo, alza, col, asiento) => { for (let i = 0; i < n; i++) { q.con(col, HORMIGON, () => q.caja(0, y0 - 2.4, z0 - fondo * (i + .5), l, 2.4 + alza * i, fondo, 'bk')); if (asiento && !q.lejos) q.con(asiento, LISO, () => q.caja(0, y0 + alza * i, z0 - fondo * (i + .62), l - .4, .1, .36, 'bk')); } };
const tribuna = o => { const y = 90.2, E = [[-2528.8, 3494], [-2526.6, 3522.5], [-2521, 3547], [-2515, 3571]];
  o.ed(y, () => { for (let i = 0; i < 3; i++) o.linea(E[i], E[i + 1], (q, l) => { filas(q, l, 9, 8.4, .9, .95, .42, '#c9c2b2', '#d8d5cc'); q.con('#cfc9bb', HORMIGON, () => { q.caja(0, -2.6, -5.1, l, 9.4, 9, 'b'); });
    const c = [[-l / 2 - .2, 8.6, -10.2], [l / 2 + .2, 8.6, -10.2], [l / 2 + .2, 9.9, 9.6], [-l / 2 - .2, 9.9, 9.6]], b = c.map(p => [p[0], p[1] - .4, p[2]]); q.con('#dfe0dd', CHAPA, () => q.cara([c[3], c[2], c[1], c[0]])); q.con('#c9cbc9', LISO, () => { q.cara(b); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; q.cara([b[j], b[k], c[k], c[j]]); } if (!q.lejos) for (let k = 0, n = round(l / 6); k <= n; k++) q.caja(-l / 2 + .4 + (l - .8) * k / n, 4.6, -.6, .22, 4.5, .3, 'bt'); }); });
    o.linea([-2531.2, 3459.5], [-2528.8, 3493.8], (q, l) => { filas(q, l, 5, 7, .7, 1.6, .42, '#cdc5b4'); }); }); };
// ── grada del campo de fútbol: ocho filas en la ladera, peldaños rojos y tres paños de asientos blancos ──
const gradaFutbol = o => { o.ed(85.2, () => o.linea([-2558, 3164], [-2537.5, 3281], (q, l) => { filas(q, l, 8, -4.2, 0, .98, .48, '#c9b8a4', '#ad7466'); q.con('#c2b7a4', HORMIGON, () => { q.caja(0, -2.4, -2.1, l, 2.4, 4.2, 'bk'); q.caja(0, -2, -12.2, l, 6.4, .25, 'b'); }); if (q.lejos) return;
    const X = y => (y - 3164) / 117 * l - l / 2; for (const y of [3165, 3190, 3209.5, 3229.5, 3249, 3269.5]) for (let i = 0; i < 8; i++) q.con('#a5402f', LISO, () => q.caja(X(y), .48 * i, -4.2 - .98 * (i + .5), 1.5, .13, .99, 'bk'));
    q.con('#e6e4de', LISO, () => { for (const [a, b] of [[3193, 3207], [3212, 3227], [3232, 3247]]) for (let i = 1; i < 7; i++) q.caja((X(a) + X(b)) / 2, .48 * i + .02, -4.2 - .98 * (i + .62), X(b) - X(a), .13, .5, 'bk'); });
    q.con('#8b8f90', LISO, () => { for (const h of [.55, 1.05]) q.caja(0, h, -.1, l, .05, .05, ''); for (let k = 0, n = round(l / 2.4); k <= n; k++) q.caja(-l / 2 + l * k / n, 0, -.1, .05, 1.05, .05, 'bt'); }); }));
  solado(o, [-2557.6, 3164], [-2537.1, 3281], [-2529.7, 3280], [-2550.4, 3163], 24, 2, '#bdb3a2'); };
// ── pabellones ──
const pabellones = o => {
  pabellon(o, [[-2690, 3213.5], [-2679.4, 3190], [-2664.4, 3196], [-2674, 3220]], 90.4, 9.6, .7, nave, '#e2e3e0'); cuerpo(o, [[-2676.8, 3187], [-2668.4, 3172.2], [-2656.6, 3177], [-2664, 3191.6]], 89.4, 6, { ...nave, hf: 6, s: 3, paso: 4 }, { cub: '#dcdcd8', peto: .4 });
  pabellon(o, [[-2682.5, 3146], [-2665, 3104.2], [-2632.6, 3118], [-2650.2, 3159.4]], 88.4, 8.6, 1.5, { ...nave, muro: '#cbbf9f' }, '#b4b697'); cuerpo(o, [[-2685.6, 3146], [-2682.4, 3146.6], [-2670, 3117], [-2673, 3115.6]], 88.4, 3.4, { ...nave, hf: 3.4, s: 1, h: 1.6 }, { cub: '#b0806c', peto: 1 });
  pabellon(o, [[-2713, 3138.4], [-2704, 3113.2], [-2689.4, 3118.2], [-2698.6, 3144]], 89.4, 6.4, .6, chapa, '#e6e5df');
  pabellon(o, [[-2622, 3121], [-2583, 3094], [-2570.6, 3117.6], [-2609, 3141]], 86.6, 7, 1, chapa, '#d3d8d8'); cuerpo(o, [[-2580.5, 3098.8], [-2570.5, 3097.6], [-2562, 3112], [-2571.2, 3117.2]], 86, 3.8, { ...nave, hf: 3.8, s: 1, h: 1.6 }, { cub: '#6fa6bd', peto: .3 });
  if (o.lejos) return; for (const [P, y, pt] of [[[[-2682.5, 3146], [-2665, 3104.2], [-2632.6, 3118], [-2650.2, 3159.4]], 88.4, [-2648, 3111.6]], [[[-2690, 3213.5], [-2679.4, 3190], [-2664.4, 3196], [-2674, 3220]], 90.4, [-2682, 3216.8]]]) o.ed(y, () => o.frente(planta(o.m(P)), pt, (q, L, dx) => entrada(q, dx, { w: 5, vuelo: 2.4 }))); };
// ── marquesinas de chapa beis de los aparcamientos: [a, b, ancho] ──
const BEIS = '#cdb98f', CLARA = '#cfcabb';
const toldos = (L, col, x = {}) => o => { for (const [a, b, w] of L) marquesina(o, a, b, w, o.suelo ? 0 : x.z, { solar: false, col, alto: 2.8, caida: .1, ...x }); };
const deportes = [gradaFutbol, pabellones, toldos([[[-2847.5, 3147], [-2830.6, 3115.2], 8], [[-2833.2, 3150], [-2809.4, 3105], 8.4], [[-2859.6, 3127], [-2853.4, 3134], 6]], BEIS, { z: 95.4 }), toldos([[[-2545.4, 3323.4], [-2460, 3305.8], 4.4], [[-2454, 3318.6], [-2449.6, 3352.6], 4.2]], CLARA, { z: 86.4 }), toldos([[[-2561.4, 3359.4], [-2519.6, 3382.6], 4.4], [[-2518, 3384], [-2510.6, 3416.6], 4.2]], CLARA, { z: 88.6 })];
// ── terraza de colores al pie de Economía ──
const terraza = o => { if (o.lejos || !o.suelo) return; const N = '#7f9a8c', R = '#a0604f', G = '#8d8478', V = '#8b9a78', A = '#c0a468'; solado(o, [-2630, 3557.4], [-2628, 3562.8], [-2594.6, 3549.2], [-2604, 3547], 2, 8, N); solado(o, [-2604, 3547], [-2594.6, 3549.2], [-2598.6, 3537], [-2608.2, 3536.8], 3, 3, N);
  const a = [-2609.2, 3536.6], b = [-2637, 3466.2], c = [-2600, 3533.4], d = [-2627.6, 3462.4], m = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; let t = 0; for (const [q, col] of [[.09, R], [.17, G], [.27, V], [.35, A], [.44, R], [.48, G], [.59, A], [.68, V], [.74, R], [.8, G], [.95, V], [1, G]]) { solado(o, m(a, b, t), m(c, d, t), m(c, d, q), m(a, b, q), 3, 2, col); t = q; } };
const op = { foco: '#fff2dc', fuerza: .1, ventanas: 1 };
export const CAMPUS2 = [
  zona('umu_deportes', 'Universidad de Murcia: campos de deporte', -2630, 3200, 150, deportes, op),
  zona('umu_atletismo', 'Universidad de Murcia: pista de atletismo', -2480, 3527, 90, [pista, tribuna, terraza], op),
  zona('umu_marquesinas', 'Universidad de Murcia: aparcamientos del este', -2505, 4060, 200, [toldos([[[-2519, 4300.4], [-2487, 4223.6], 8.6], [[-2546, 4192.4], [-2533.4, 4164.8], 8.6], [[-2530.2, 4196.6], [-2519, 4171.6], 8.8]], BEIS, { z: 103.2 }), toldos([[[-2549, 3830], [-2549.4, 3795.4], 9]], BEIS, { z: 93.4 }), toldos([[[-2510.4, 3884], [-2461.4, 3917], 5], [[-2463.6, 3945], [-2453.4, 3927], 8]], CLARA, { z: 91 })], op),
];
