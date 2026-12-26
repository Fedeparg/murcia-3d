// Estación del Carmen, edificio histórico de viajeros: cuerpo central de dos plantas con once huecos, alas de una planta, molduras crema y remate con reloj.
// Proporciones medidas en una foto frontal (cuerpo de 32,3 m entre esquinas) y en la ortofoto; la nave nueva está en lm_centro.js.
import { PI, LISO, PIEDRA, VEN, MAD, PUE, RELOJ } from './lm_obra.js';
import { zona, pano } from './lm_kit.js';
const { cos, sin } = Math;
const MU = '#b7957b', MO = '#e2d8bf', ZO = '#918c82', A = [700.9, -1122.1], B = [790.4, -1133.6], L = 90.2, F = 10.8;
const EJES = [-14.5, -11.9, -9.28, -6.6, -2.93, 0, 2.93, 6.6, 9.28, 11.9, 14.5];
/** hueco con recercado moldurado, arco rebajado y clave */
const vano = (o, x, y, w, h, cel) => { o.hueco({ t: 'r', x, y, w, h: h - .18, cel, prof: -.03, marco: .27, sal: .13, cm: MO, luz: .5 }); o.con(MO, LISO, () => { o.extru([[x - w / 2 - .3, y + h - .1], [x + w / 2 + .3, y + h - .1], [x + w / 2 + .3, y + h + .1], [x + w * .2, y + h + .32], [x - w * .2, y + h + .32], [x - w / 2 - .3, y + h + .1]], 0, .15); o.caja(x, y + h - .12, .13, .26, .5, .26, 'k'); }); };
/** antepecho corrido con paños rehundidos entre machones */
const peto = (o, x0, x1, y, h, n) => { const w = (x1 - x0) / n; o.con(MO, LISO, () => { o.caja((x0 + x1) / 2, y, -.12, x1 - x0, h, .34, 'b'); o.caja((x0 + x1) / 2, y + h, -.1, x1 - x0, .14, .5, ''); for (let i = 0; i <= n; i++) o.caja(x0 + w * i, y, -.08, .55, h + .26, .5, 'b'); }); o.con(MU, LISO, () => { for (let i = 0; i < n; i++) pano(o, x0 + w * i + .5, y + .22, x0 + w * (i + 1) - .5, y + h - .15, .07); }); };
const dentado = (o, x0, x1, y) => { if (o.q) for (let x = x0 + .2; x < x1; x += .42) o.caja(x, y, .2, .2, .22, .34, 'k'); };
function frente(o, detras) {
  const c = -.4, X = 16.15, H1 = 4.75, H2 = 9.4;
  o.con(MU, LISO, () => { pano(o, -L / 2, -2, L / 2, 5); pano(o, c - X, 5, c + X, H2); });
  o.con(ZO, PIEDRA, () => o.caja(0, -2, .05, L, 2.95, .1, 'bk'));
  if (o.lejos) { o.con('#4a3a34', LISO, () => { for (const e of EJES) for (const y of [.2, 5.1]) pano(o, c + e - .5, y, c + e + .5, y + 2.6, .11); }); o.con(MO, LISO, () => { o.caja(c, H2 - .7, .2, 2 * X, .7, .5, ''); o.caja(0, 4.4, .15, L, .5, .4, ''); }); return; }
  o.con(MO, LISO, () => {
    o.caja(c, H1 - .1, .12, 2 * X, .32, .26, 'k'); for (const s of [-1, 1]) for (const [p, w] of [[4.75, .55], [X - .3, .6]]) o.pilastra(c + s * p, .95, w, H2 - 2, .17, 0);
    o.caja(c, H2 - 1.35, .1, 2 * X, .5, .2, 'k'); dentado(o, c - X, c + X, H2 - .8); o.cornisa([[c - X - .1, 0], [c + X + .1, 0]], H2 - .6, .62, .75, false);
    for (const [a, b] of [[-L / 2, c - X], [c + X, L / 2]]) { o.caja((a + b) / 2, 4.05, .08, b - a, .28, .16, 'k'); dentado(o, a, b, 4.35); o.cornisa([[a, 0], [b, 0]], 4.5, .5, .55, false); }
  });
  for (const e of EJES) {
    const x = c + e; vano(o, x, detras ? .95 : .06, 1.18, detras ? 2.6 : 3.45, detras ? MAD : Math.abs(e) > 14 || Math.abs(e) === 6.6 ? PUE : VEN); vano(o, x, 5.05, 1, 2.45, MAD);
    if (!detras) { o.con(MO, LISO, () => { o.caja(x, H1 + .05, .55, 1.95, .2, 1.1, ''); for (const s of [-.62, .62]) o.caja(x + s, 4.2, .3, .26, .6, .6, 'k'); }); o.con(MO, LISO, () => o.balaustrada([[x - .9, .08], [x - .9, 1], [x + .9, 1], [x + .9, .08]], H1 + .25, { h: .95, cerrado: false, paso: .24, ped: 3 })); }
    else o.enrejado(x - .5, 5.05, x + .5, 5.95, .12, '#2b2523');
  }
  for (const [a, b] of [[-L / 2, c - X], [c + X, L / 2]]) { const n = Math.round((b - a) / 2.95), w = (b - a) / n; for (let i = 0; i < n; i++) vano(o, a + w * (i + .5), detras ? .95 : .06, 1.5, detras ? 2.5 : 3.35, detras ? MAD : i % 3 === 1 ? PUE : VEN); peto(o, a + .3, b - .3, 5, .85, n >> 1); }
  peto(o, c - X + .3, c - 4.7, H2 + .05, .95, 4); peto(o, c + 4.7, c + X - .3, H2 + .05, .95, 4); peto(o, c - 4.7, c + 4.7, H2 + .05, 1.05, 3);
  o.con(MO, LISO, () => { for (const s of [-1, 1]) o.jarron(c + s * (X - .3), H2 + 1.25, -.1, 1); });
  o.texto(detras ? 'MURCIA' : 'MZA', c, H2 + .28, .12, .55, { font: '700 100px Georgia, serif', col: '#7c4c39', luz: .2, ancho: detras ? 2.6 : 1.5 });
  // remate: pantalla con reloj (o escudo, a las vías) entre volutas
  o.con(MO, LISO, () => {
    const y = H2 + 1.2, arco = []; for (let i = 0; i <= 10; i++) { const a = PI * i / 10; arco.push([c + 1.55 * cos(a), y + 2.35 + .95 * sin(a)]); }
    o.extru([[c - 1.55, y], [c + 1.55, y], ...arco], -.45, .2, { detras: true });
    for (const s of [-1, 1]) { o.extru((s > 0 ? [[1.55, 0], [3.05, 0], [3.1, .45], [2.7, .75], [2.35, .6], [2.2, 1.1], [2.35, 1.75], [2, 2.05], [1.55, 1.9]] : [[-1.55, 1.9], [-2, 2.05], [-2.35, 1.75], [-2.2, 1.1], [-2.35, .6], [-2.7, .75], [-3.1, .45], [-3.05, 0], [-1.55, 0]]).map(p => [c + p[0], y + p[1]]), -.35, .1, { detras: true }); o.caja(c + s * 1.25, y, .3, .4, 2.3, .22, 'b'); o.caja(c + s * 1.35, y + 2.3, .2, .95, .2, .6, ''); }
    for (let i = 0; i < 10; i++) { const a = PI * (i + .5) / 10; o.girado(c + 1.5 * cos(a), y + 2.35 + .95 * sin(a), .1, 0, 0, a - PI / 2, () => o.caja(0, -.12, 0, .52, .24, .75, '')); }
    o.pinaculo(c, y + 3.3, 0, .55, .4);
    if (detras) o.escudo(c, y + .5, .25, 2); else { o.girado(c, y + 1.95, .2, PI / 2, 0, 0, () => o.torno([[.95, 0], [.95, .16], [.72, .2], [.68, .06]], { seg: 20, suave: 1 })); const K = Array.from({ length: 20 }, (_, i) => [c + .7 * sin(-i * PI / 10), y + 1.95 + .7 * cos(-i * PI / 10)]); o.vano(K, .3, RELOJ); o.caja(c, y + .45, .3, 1.5, .3, .2, 'k'); }
  });
}
/** pasarela verde de celosía sobre las vías, con torre de ascensores en cada andén */
const PASARELA = [o => {
  const V = '#2f6b4f', y = 43, z0 = 6.6, h = 3.1; o.linea([819, -1130], [810, -1201], (_, l) => o.ed(y, () => {
    o.con('#c9ccc8', LISO, () => { o.caja(0, z0, -2.3, l, .3, 4.4, ''); for (const z of [-.25, -4.35]) o.caja(0, z0 + .3, z, l, h - .3, .06, ''); }); o.con('#e4e5e2', LISO, () => o.caja(0, z0 + h, -2.3, l + 1, .25, 5.6, ''));
    o.con(V, LISO, () => {
      for (const z of [0, -4.6]) { o.caja(0, z0 - .1, z, l, .4, .3, ''); o.caja(0, z0 + h - .3, z, l, .35, .3, ''); if (o.lejos) continue; const n = 20, w = l / n; for (let i = 0; i <= n; i++) { const x = -l / 2 + w * i; o.caja(x, z0, z, .2, h, .2, 'bkt'); if (i < n) { const s = i < n / 2 ? 1 : -1; o.girado(x + w / 2, z0 + h / 2, z, 0, 0, s * Math.atan2(h - .4, w), () => o.caja(0, -.08, 0, Math.hypot(w, h - .4), .16, .16, '')); } } }
      for (const x of [-l / 2 + 1.5, l * .18, l / 2 - 1.5]) for (const z of [-.4, -4.2]) { o.caja(x, -1, z, .4, z0 + 1, .4, 'b'); if (!o.lejos && z < -1) for (const s of [-1, 1]) o.girado(x, z0 / 2, -2.3, s * 1.02, 0, 0, () => o.caja(0, 0, -.07, .12, .001, .14, '')); }
    });
    for (const x of [-l / 2 + 3, l * .22]) { o.con(V, LISO, () => { for (const a of [-1.9, 1.9]) for (const b of [-6.9, -10.4]) o.caja(x + a, -1, b, .28, 12.6, .28, 'b'); for (const q of [3.2, 6.4, 9.6, 11.5]) o.caja(x, q, -8.65, 4.1, .3, 3.8, ''); }); o.en(x, 0, -8.65, 0, () => o.caras(3.7, (q, w) => o.cortina(-w / 2, .1, w / 2, 11.4, 0, 2, 4, VEN, .2), 3.4)); o.con('#c9ccc8', LISO, () => o.caja(x, z0, -5.7, 2.6, 2.9, 2.6, 'b')); }
  }));
}];
const PASOS = [o => {
  const z = 43.05; o.linea(B, A, () => o.ed(z, () => {
    frente(o, 0); o.en(0, 0, -F, PI, () => frente(o, 1)); const c = -.4, X = 16.15;
    for (const [x, s] of [[-L / 2, -1], [L / 2, 1]]) o.en(x, 0, -F / 2, s * PI / 2, () => { o.con(MU, LISO, () => pano(o, -F / 2, -2, F / 2, 5)); o.con(MO, LISO, () => { o.caja(0, 4.35, .2, F, .6, .4, 'k'); }); if (!o.lejos) { peto(o, -F / 2 + .3, F / 2 - .3, 5, .85, 3); for (const e of [-3, 0, 3]) vano(o, e, .95, 1.4, 2.5, MAD); } });
    for (const s of [-1, 1]) o.en((s > 0 ? c + X : c - X), 0, -F / 2, s * PI / 2, () => { o.con(MU, LISO, () => pano(o, -F / 2, 4.9, F / 2, 9.4)); o.con(MO, LISO, () => o.cornisa([[-F / 2, 0], [F / 2, 0]], 8.8, .62, .75, false)); if (!o.lejos) { peto(o, -F / 2 + .3, F / 2 - .3, 9.45, .95, 3); for (const e of [-3, 0, 3]) vano(o, e, 5.9, 1, 1.9, MAD); } });
    o.con('#cfcac0', LISO, () => { const t = (x0, x1, y) => o.cara([[x0, y, 0], [x1, y, 0], [x1, y, -F], [x0, y, -F]]); t(-L / 2, c - X, 5.05); t(c + X, L / 2, 5.05); t(c - X, c + X, 9.45); });
  }));
}];
export const ESTACION_VIEJA = [zona('estacion_vieja', 'Estación del Carmen (edificio histórico)', 745, -1133, 48, PASOS, { foco: '#ffd9a0', fuerza: .32 }), zona('estacion_pasarela', 'Pasarela de la estación del Carmen', 812, -1165, 40, PASARELA, { foco: '#e8f0ff', fuerza: .1 })];
