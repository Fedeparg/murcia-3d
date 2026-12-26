// Plaza Circular: letras corpóreas rojas «Murcia» sobre el murete de piedra, mirando a la fuente (sitio según la ortofoto, medidas de una foto)
import { LETRERO, CICAS } from './lm_pisables.js';
import { arcoPts, PI, LISO, CHAPA, PIEDRA, CESPED, ROCA } from './lm_obra.js';
import { zona } from './lm_kit.js';
const r = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
const anillo = (x, y, R, d, a, b, n = 12, k = 1) => [...arcoPts(x, y, R, R * k, a, b, n), ...arcoPts(x, y, R - d, R * k - d, b, a, n)];
// cada letra: [avance, piezas]; altura de la mayúscula = 1
const LETRAS = [
  [1.1, [r(.08, 0, .33, 1), r(.73, 0, .98, 1), [[.1, 1], [.45, .22], [.61, .22], [.96, 1], [.71, 1], [.53, .6], [.35, 1]], r(0, 0, .41, .15), r(.65, 0, 1.06, .15), r(0, .86, .3, 1), r(.76, .86, 1.06, 1)]],
  [.88, [r(.08, .3, .32, .74), r(.5, 0, .74, .74), anillo(.41, .33, .33, .23, PI, 2 * PI), r(0, .61, .32, .74), r(.42, .61, .74, .74), r(.5, 0, .84, .14)]],
  [.7, [r(.1, 0, .34, .74), r(0, 0, .46, .14), r(0, .61, .34, .74), [[.34, .4], [.46, .5], [.64, .46], [.66, .75], [.5, .75], [.34, .62]]]],
  [.76, [anillo(.38, .37, .38, .22, PI * .22, PI * 1.78, 18)]],
  [.48, [r(.1, 0, .34, .74), r(0, 0, .44, .14), r(0, .61, .34, .74), r(.08, .84, .36, 1.1)]],
  [.86, [anillo(.32, .24, .25, .16, 0, 2 * PI, 18), r(.48, 0, .72, .46), anillo(.38, .42, .34, .2, 0, PI * .86, 10, .96), r(.48, 0, .84, .14)]],
];
const [A, B] = LETRERO, cota = o => (o.suelo ? Math.min(o.suelo(...A), o.suelo(...B)) : 42);
const PASOS = [o => {
  const H = 2.05; o.ed(cota(o), () => o.linea(A, B, () => {
    let x = -LETRAS.reduce((s, a) => s + a[0], 0) * H / 2 + .03; for (const [w, P] of LETRAS) { o.con('#c21f27', CHAPA, () => { P.forEach((p, k) => o.extru(p.map(q => [x + q[0] * H, .78 + q[1] * H]), -.24 - k * .002, .24 + k * .002, { detras: true })); }); x += w * H; }
  }));
}];
// cicas de dos pies en sus alcorques floridos, alrededor de la fuente
const { sin, cos } = Math;
const cicas = [o => { for (const [x, y, g] of CICAS) { const [c] = o.m([[x, y]]), z = o.suelo ? o.suelo(x, y) : 42; o.en(c[0], z, c[1], g, () => {
  o.con('#4c5a34', CESPED, () => o.torno([[1.75, -.2], [1.7, .16], [0, .3]], { seg: 14 })); if (!o.lejos) o.con('#a5505a', LISO, () => { for (let k = 0; k < 40; k++) { const a = k * 2.4, d = .4 + 1.1 * ((k * .7549) % 1); o.caja(sin(a) * d, .3 - .08 * d, cos(a) * d, .08, .1, .08, 'b'); } });
  for (const [s, h] of [[-1, 1.9], [1, 1.6]]) { const tx = s * .85; o.girado(s * .18, 0, 0, 0, 0, -s * .38, () => o.con('#5d4c3b', ROCA, () => o.torno([[.27, 0], [.22, h * .5], [.25, h]], { seg: 7 })));
    o.en(tx, h * .93, 0, 0, () => { const n = o.lejos ? 8 : 46; for (let k = 0; k < n; k++) { const a = k * 2.399, e = .1 + 1.15 * (k / n), L = 1.35; o.con(k % 3 ? '#35502c' : '#466437', LISO, () => o.en(0, 0, 0, a, () => { let p = [0, 0]; for (let j = 1; j <= 3; j++) { const t = j / 3, q = [L * t * cos(e * .6), L * (t * sin(e) * 1.1 - .75 * t * t * (1.1 - e * .5))], w = j < 3 ? .115 : .03, v = j === 1 ? .05 : .115; for (const d of [0, 1]) { const Q = [[-v, p[1], p[0]], [v, p[1], p[0]], [w, q[1], q[0]], [-w, q[1], q[0]]]; o.cara(d ? Q.reverse() : Q); } p = q; } })); } }); }
}); } }, o => o.ed(cota(o), () => o.linea(A, B, (_, l) => { // murete de las letras
  o.con('#8d8674', PIEDRA, () => o.caja(0, -.6, 0, l + 1.6, 1.3, .7)); o.con('#a8a294', LISO, () => o.caja(0, .7, 0, l + 1.7, .08, .8, ''));
}))];
export const CIRCULAR = [zona('cicas_circular', 'Cicas de la Plaza Circular', 831, 808, 20, cicas, { fuerza: .06 }), zona('letras_murcia', 'Letras de la Plaza Circular', 852.6, 789.3, 7, PASOS, { foco: '#ff6a5c', fuerza: .75 })];
