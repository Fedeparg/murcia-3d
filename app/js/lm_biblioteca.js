// Biblioteca Regional de Murcia: tres plantas de marcos profundos verdes y rojos, alternados como un tablero, entre bandas blancas;
// la última, retranqueada tras una terraza. Delante, la escultura de acero en forma de B.
import { planta, desplaza, LISO, HORMIGON, PIEDRA, ALU } from './lm_obra.js';
import { maquinas, zona, pano } from './lm_kit.js';
const { round, max, PI, sin, cos } = Math;

const Y = 39.4, ROJO = '#93323f', VERDE = '#33453a', BLA = '#f1f0ea', CREMA = '#e2dac6', FONDO = 2, A = [228.5, 1522.9], B = [252, 1492], C = [188.3, 1441.3], D = [164.5, 1471];
const U = [(A[0] - B[0]) / 38.82, (A[1] - B[1]) / 38.82], W = [U[1], -U[0]], gira = (p, s, h, r) => [p[0] + (U[0] * s - W[0] * h) * r, p[1] + (U[1] * s - W[1] * h) * r];
/** niveles: [suelo, techo, retranqueo de la planta] */
const NIV = [[0, 6.1, 0], [6.6, 11.9, 0], [12.4, 18.2, 3.4]];
/** marco abocinado con su muro cortina al fondo; el dintel interior lleva el color contrario */
function marco(o, x0, x1, y0, y1, verde, planta) {
  const c = verde ? VERDE : ROJO, k = verde ? ROJO : VERDE, a = x0 + 2.3, b = x1 - 1.9, t = y1 - 1.25; if (o.lejos) { o.con(c, LISO, () => pano(o, x0, y0, x1, y1, 0)); o.con('#2b3644', LISO, () => pano(o, a, y0 + (planta ? .3 : 0), b, t, .1)); return; }
  o.con(c, LISO, () => o.extru([[x0, y0], [a, y0], [a, t], [b, t], [b, y0], [x1, y0], [x1, y1], [x0, y1]], -FONDO, 0)); o.con(k, LISO, () => o.caja((a + b) / 2, t - .75, -FONDO + .18, b - a, .75, .36, 'b')); o.con('#9a978c', LISO, () => o.caja((a + b) / 2, y0 - .02, -FONDO / 2, b - a, .08, FONDO, ''));
  const luz = o.rnd() < .5; for (let i = 0; i < 5; i++) { const p = a + (b - a) * i / 5, q = a + (b - a) * (i + 1) / 5, z = -FONDO + .05; o.celda([[p, y0 + .06, z], [q, y0 + .06, z], [q, t - .7, z], [p, t - .7, z]], ALU + (luz ? 1 : 0), planta > 1 ? [.5, .62, .95] : [.72, .78, .74]); }; o.con('#1d2022', LISO, () => { for (let i = 1; i < 5; i++) o.caja(a + (b - a) * i / 5, y0, -FONDO + .1, .09, t - y0 - .7, .1, ''); for (const f of planta > 1 ? [.2, .4, .6, .8] : [.3, .62]) o.caja((a + b) / 2, y0 + (t - y0) * f, -FONDO + .1, b - a, .08, .1, ''); });
  if (!planta) o.con('#d9cdb4', PIEDRA, () => { for (const [p, q] of [[x0, a], [b, x1]]) { pano(o, p, y0, q, 2.2, .03); } });
}
const cuerpo = o => o.ed(Y, () => {
  const P = planta(o.m([A, B, C, D])); NIV.forEach(([y0, y1, r], n) => {
    const Q = r ? planta(o.m([[B, .15, 1], [A, -.15, 1], [D, -.15, 0], [C, .15, 0]].map(([p, s, h]) => gira(p, s, h, r)))) : P, I = desplaza(Q, -FONDO); o.con(CREMA, HORMIGON, () => o.prisma(I, y0 - (n ? .5 : 1.5), y1, false)); o.con(BLA, LISO, () => { const T = desplaza(Q, .12); o.prisma(T, y1, y1 + .5, false); o.tapa(T, y1 + .5); o.con('#c9bda6', LISO, () => o.tapa(desplaza(Q, -.6), y1 + .53)); o.tapa(T, y1, [], true); });
    const V = [[B, .15, 1], [A, -.15, 1], [D, -.15, 0], [C, .15, 0]].map(([p, s, h]) => o.m([gira(p, s, h, r)])[0]); // esquinas de la planta, con la última retirada de la avenida
    for (let i = 0; i < 4; i++) o.lado(V[i], V[(i + 1) % 4], (q, l) => { const m = max(1, round(l / 13)), p = l / m;
      for (let j = 0; j < m; j++) { const x0 = -l / 2 + p * j, x1 = x0 + p, tablero = i === 0 || i === 3 || (i === 1 && j < 2); if (tablero) marco(o, x0 + .16, x1 - .16, y0, y1, (j + n + (i === 1 ? 1 : 0)) % 2 === 0, n); else { o.con(CREMA, HORMIGON, () => o.caja((x0 + x1) / 2, y0, -FONDO / 2, p, y1 - y0, FONDO, 'b')); if (!o.lejos) for (const f of [-.25, .25]) o.celda([[(x0 + x1) / 2 + p * f - 1.6, y0 + 1.2, .03], [(x0 + x1) / 2 + p * f + 1.6, y0 + 1.2, .03], [(x0 + x1) / 2 + p * f + 1.6, y0 + 3, .03], [(x0 + x1) / 2 + p * f - 1.6, y0 + 3, .03]], ALU, [.8, .85, .9]); } }
      if (i !== 2) o.con(BLA, LISO, () => { for (let j = 0; j <= m; j++) { const x = Math.min(l / 2 - .2, max(-l / 2 + .2, -l / 2 + p * j)); o.caja(x, y0 - .1, -FONDO / 2, .42, y1 - y0 + .1, FONDO + .1, ''); } });
    });
    if (n === 1 && !o.lejos) o.con('#b9a673', LISO, () => { for (const [a, b] of [[B, A], [C, B]]) o.linea(a, b, (q, l) => { for (const y of [12.75, 13.1, 13.45]) o.caja(0, y, -.35, l - 1, .05, .05, ''); for (let x = -l / 2 + .6; x < l / 2; x += 2.6) o.caja(x, 12.4, -.35, .06, 1.1, .06, ''); }); });
  });
  if (o.lejos) return; maquinas(o, planta(o.m([[205, 1500], [226, 1483], [205, 1466], [186, 1476]])), 18.7, 10, 3); const [k] = o.m([[214, 1486]]); o.en(k[0], 18.7, k[1], .9, () => o.con(CREMA, HORMIGON, () => o.caja(0, 0, 0, 9, 2.6, 5, 'b')));
  // B de acero
  const [e] = o.m([[230.6, 1529]]); o.en(e[0], 0, e[1], .9, () => o.con('#6e3a28', LISO, () => { const S = [[-.9, 0]]; for (let i = 0; i <= 8; i++) { const a = -PI / 2 + PI * i / 8; S.push([.35 + .85 * cos(a), .87 + .87 * sin(a)]); } for (let i = 1; i <= 8; i++) { const a = -PI / 2 + PI * i / 8; S.push([.25 + .72 * cos(a), 2.48 + .74 * sin(a)]); } S.push([-.9, 3.22], [-.9, 2.7], [-.45, 2.48], [-.9, 2.2], [-.9, 1.3], [-.45, .87], [-.9, .55]); o.extru(S, -.35, .35, { detras: true }); }));
});
export const BIBLIOTECA = zona('biblioteca', 'Biblioteca Regional de Murcia', 208, 1482, 60, [cuerpo], { foco: '#fff4e2', fuerza: .16, ventanas: 1.4 });
