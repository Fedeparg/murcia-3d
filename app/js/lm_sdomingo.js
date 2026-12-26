// Santo Domingo: fachada barroca de piedra a la plaza de Julián Romea, testero de ladrillo pálido con dos torres a la plaza de
// Santo Domingo, casa almagra de la capilla del Rosario y arco. Medidas ajustadas sobre fotos de las dos plazas y la planta del Catastro.
import { Obra, C, osc, planta, regular, PI, LISO, PIEDRA, LADRILLO, TEJA, VIDRIADA, VEN, PUE, ESCA, NEGRO } from './lm_obra.js';
const { sin, cos, min, max } = Math;
const OX = 891.6, OY = 245.5, M = p => p.map(([x, y]) => [x - OX, OY - y]);
const LAD = '#a88e7b', LADS = '#947c6b', SIL = '#987a60', ALTO = '#bb9a70', BAJO = '#9f7d59', CREMA = '#d8b985', ALM = '#6f342d', TEJ = '#a5805f';
const NAVE = M([[862.8, 253.8], [889.2, 261.1], [897.5, 261], [907, 263.3], [911.9, 245.1], [909.9, 244.6], [892.6, 239.3], [867.6, 233.5]]);
const [RA, RB] = M([[861.5, 253.5], [866.3, 233.2]]), [TA, TB] = M([[916.5, 246.3], [911.55, 264.55]]), [LA, LB] = M([[914.3, 225.3], [909.9, 244.6]]);
const CASA = M([[909.9, 244.6], [892.6, 239.3], [896.7, 221.6], [914.3, 225.3]]), BAJA = M([[890.3, 262.7], [907.9, 269.3], [909.6, 269.2], [910.4, 268.6], [911.5, 264.5], [906.6, 263.2], [892, 259.6]]);
const RT = (x0, z0, x1, z1) => [[x0, z0], [x0, z1], [x1, z1], [x1, z0]];
const tramo = (o, x0, x1, y, h, s, z = 0) => o.cornisa([[x0, z], [x1, z]], y, h, s, false);
/** frontoncillo de ladrillo sobre una ventana */
const front = (o, x, y, w, t) => { o.fronton(x, y, w, t === 't' ? .75 : .55, .3, t); for (const s of [-1, 1]) o.caja(x + s * (w / 2 - .25), y - .75, .07, .3, .75, .14, 'bk'); };

// ─────────────── testero a la plaza de Santo Domingo ───────────────
const Y = [5.9, 11.15, 16.4, 21.9, 27.3];                                   // zócalo, primer piso, cornisa, dos cuerpos de campanas
/** cuerpos altos de una torre, de planta cuadrada de lado l y con el centro en el origen */
function campanario(o) {
  const l = 4.75, b = l / 2, p = RT(-b, -b, b, b);
  o.con(LAD, LADRILLO, () => {
    o.caras(l, (q, w) => {
      for (const [y0, y1] of [[Y[2], Y[3]], [Y[3], Y[4]]]) {
        o.pano([-w / 2, y0, w / 2, y1], [{ t: 'a', x: 0, y: y0 + 1.35, w: 1.25, h: 2.2, cel: NEGRO, marco: .22, sal: .07, cm: LAD, prof: .5 }]);
        for (const s of [-1, 1]) { o.caja(s * (w / 2 - .32), y0 + 1.15, .08, .64, 3.3, .16, 'bk'); o.caja(s * 1.2, y0 + 1.15, .06, .46, 3.3, .12, 'bk'); o.caja(s * (w / 2 - .7), y0 + .2, .1, 1.3, .95, .2, 'bk'); }
        o.con('#5b5038', LISO, () => { if (q.q) o.torno([[.42, y0 + 1.75], [.32, y0 + 2.2], [.2, y0 + 2.6], [0, y0 + 2.7]], { z: -.35, seg: 7 }); });
      }
    });
    o.faja(p, Y[2] + 1.05, .16, .22); o.faja(p, Y[3] + 1.05, .16, .22);
    o.cornisa(p, Y[3] - .95, .35, .2); o.cornisa(p, Y[3] - .4, .55, .5); o.cornisa(p, Y[4] - 1, .35, .2); o.cornisa(p, Y[4] - .4, .55, .75);
  });
  o.piramide(p, Y[4] + .15, 1.25, 0, 0, { vuelo: .95, col: '#7f8a80', capa: VIDRIADA });
  o.con('#4a4f4c', LISO, () => { o.torno([[.32, Y[4] + 1.15], [.16, Y[4] + 1.6], [.08, Y[4] + 2.7], [.2, Y[4] + 2.85], [.2, Y[4] + 3.05], [0, Y[4] + 3.2]], { seg: 6 }); o.cruz(0, Y[4] + 3.1, 0, 1.1, .05); });
}
/** paños de los dos primeros pisos de una torre (ancho w, centrados) */
function pisosTorre(o, w, frente) {
  const h = frente ? 1 : 0; o.con(SIL, PIEDRA, () => { o.pano([-w / 2, -3, w / 2, Y[0]], frente ? [{ t: 'r', x: -.35, y: 2.9, w: .75, h: 1, cel: NEGRO, prof: .3 }] : []); o.caja(0, -3, .1, w + .1, 4.1, .2, 'bk'); });
  o.con(LAD, LADRILLO, () => {
    o.pano([-w / 2, Y[0], w / 2, Y[1]], h ? [{ t: 'r', x: 0, y: 6.1, w: 1.55, h: 2.4, cel: ESCA, prof: .3, reja: 1, marco: .25, sal: .08, cm: LAD }] : [{ t: 'a', x: 0, y: 6.4, w: .8, h: 1.7, cel: NEGRO, prof: .3 }]);
    o.pano([-w / 2, Y[1], w / 2, Y[2]], [{ t: 'r', x: 0, y: Y[1] + .1, w: 1.6, h: 2.2, cel: NEGRO, prof: .5, marco: .25, sal: .08, cm: LAD }]);
    front(o, 0, 9.5, 2.9, 'c'); front(o, 0, 14.4, 2.9, 'c'); if (h) tramo(o, -1.3, 1.3, 9, .3, .16);
    for (const [y0, y1] of [[Y[0] + .3, 10.3], [Y[1] + .3, 15.2]]) for (const s of [-1, 1]) { o.caja(s * (w / 2 - .4), y0, .09, .8, y1 - y0, .18, 'bk'); o.caja(s * (w / 2 - 1.05), y0, .05, .4, y1 - y0, .1, 'bk'); }
  });
}
function testero(o) {
  o.lado(TA, TB, (_, W) => {
    const l = 5.1, xc = W / 2 - l / 2, ci = W / 2 - l, zc = -.35;                     // eje de la torre, medio ancho del centro
    if (o.lejos) { o.con(LADS, LISO, () => { o.caja(0, -3, -2.6, W, Y[2] + 3, 5.1); for (const s of [-1, 1]) { o.caja(s * xc, Y[2], -l / 2, 4.75, Y[4] - Y[2], 4.75); o.piramide(planta(RT(s * xc - 2.4, -l, s * xc + 2.4, 0)), Y[4], 1.4, s * xc, -l / 2, { vuelo: .9, col: '#7f8a80', capa: LISO }); } o.extru([[-4.2, Y[2]], [4.2, Y[2]], [1.6, 20], [0, 23.2], [-1.6, 20]], -.8, -.2); }); return; }
    for (const s of [-1, 1]) { o.en(s * xc, 0, -l / 2, 0, () => { o.caras(l, (q, w, i) => pisosTorre(o, w, i === 0)); campanario(o); });
      o.con(LADS, LISO, () => o.caja(s * xc, Y[2] - .05, -l / 2, l, .1, l, 'b')); }
    // cuerpo central
    o.en(0, 0, zc, 0, () => {
      const w = 2 * ci; o.con(SIL, PIEDRA, () => { o.pano([-ci, -3, ci, Y[0]], [{ t: 'r', x: 0, y: 2.9, w: .7, h: 1, cel: NEGRO, prof: .3 }]); o.caja(0, -3, .1, w, 4.1, .2, 'k'); });
      o.con('#a7a196', LISO, () => { o.caja(0, 4.35, .06, 1.95, 1.2, .12, 'k'); o.con('#8f8a80', LISO, () => o.caja(0, 4.45, .08, 1.7, 1, .1, 'k')); });
      o.con(LAD, LADRILLO, () => {
        o.pano([-ci, Y[0], ci, Y[1]], [-1, 0, 1].map(k => ({ t: 'r', x: k * 3.05, y: 6.05, w: 1.2, h: 2.4, cel: ESCA, prof: .3, reja: 1, marco: .2, sal: .07, cm: LAD })));
        for (const k of [-1, 0, 1]) front(o, k * 3.05, 9.25, 2.35, k ? 't' : 'c');
        o.pano([-ci, Y[1], ci, Y[2]], [-1, 0, 1].map(k => ({ t: 'a', x: k * 3.05, y: Y[1] + .1, w: 1.65, h: 2.7, cel: ESCA, prof: .7, marco: .3, sal: .07, cm: LAD, luz: 0, tono: [1.7, 1.6, 1.5] })));
        for (const k of [-1.5, 1.5]) for (const [y0, y1] of [[Y[0] + .3, 10.3], [Y[1] + .3, 15.2]]) o.caja(k * 1.02, y0, .08, .75, y1 - y0, .16, 'bk');
        // peineta con volutas, hornacina del santo y remate en segmento
        const c = []; for (let i = 0; i <= 8; i++) { const t = i / 8; c.push([4.25 - 2.6 * t, Y[2] + 1 + .75 * (1 - t) + 3 * t * t]); }
        const f = [[-4.3, Y[2]], [4.3, Y[2]], ...c, [1.65, 21.1], [-1.65, 21.1], ...c.slice().reverse().map(p => [-p[0], p[1]])], k = { t: 'a', x: 0, y: 17.6, w: 1.25, h: 2.5 };
        o.extru(f, -.9, 0, { detras: true, agujeros: [Obra.contorno(k)] }); o.hueco({ ...k, cel: NEGRO, prof: .65, tono: [3, 2.8, 2.5], luz: 0 });
        for (const s of [-1, 1]) { o.caja(s * 1.35, Y[2] + .9, .1, .6, 3.8, .2, 'bk'); for (const [r, t] of [[.62, .16]]) o.extru(regular(10, r, s * 4.05, -(Y[2] + 1.55)).map(p => [p[0], -p[1]]).reverse(), -.95, t, { detras: true }); }
        tramo(o, -1.85, 1.85, 20.75, .6, .45); o.extru([[-1.5, 21.3], [1.5, 21.3], [1.45, 21.9], [.95, 22.5], [.5, 22.75], [.42, 23.2], [-.42, 23.2], [-.5, 22.75], [-.95, 22.5], [-1.45, 21.9]], -.85, .12, { detras: true });
        o.con('#8d7d6c', LISO, () => { o.estatua(0, 17.65, -.15, 1.95); for (const s of [-1, 1]) o.torno([[.2, 18.55], [.14, 18.75], [.33, 19.1], [.22, 19.4], [0, 19.5]], { x: s * 3.3, z: -.45, seg: 7 }); });
      });
    });
    o.con(LAD, LADRILLO, () => o.caja(0, 5, -3.2, 2 * ci, Y[2] - 5, 3.9, 'b'));
    // cornisas corridas con el resalto de las torres
    const F = [[-W / 2, -l], [-W / 2, 0], [-ci, 0], [-ci, zc], [ci, zc], [ci, 0], [W / 2, 0], [W / 2, -l]];
    o.con('#8d7156', LISO, () => o.faja(F, Y[0] - .15, .3, .2, false)); o.con(LADS, LISO, () => { o.cornisa(F, Y[1] - .3, .4, .4, false); o.cornisa(F, Y[2] - .45, .6, .65, false); }); o.con(LAD, LADRILLO, () => { o.faja(F, Y[1] - .75, .2, .12, false); o.faja(F, Y[2] - 1.05, .25, .15, false); });
  });
}

// ─────────────── fachada de piedra a la plaza de Julián Romea ───────────────
/** marco ondulado de las ventanas altas de los costados */
function ventanaMixta(o, x) {
  o.hueco({ t: 'r', x, y: 7.85, w: 1.2, h: 2.05, cel: VEN, prof: -.04, marco: .16, sal: .1, cm: ALTO });
  for (const s of [-1, 1]) for (let y = 7.9; y < 10.3; y += .3) o.caja(x + s * (.95 + (y > 9.7 ? .12 : 0)), y, .1, .22, .22, .2, 'bk');
  o.extru([[x - 1.5, 10.45], [x - 1.1, 10.4], [x - .6, 10.6], [x, 10.45], [x + .6, 10.6], [x + 1.1, 10.4], [x + 1.5, 10.45], [x + 1.5, 10.7], [x + .85, 10.95], [x + .4, 11.4], [x, 11.55], [x - .4, 11.4], [x - .85, 10.95], [x - 1.5, 10.7]], 0, .34);
}
function romea(o) {
  o.lado(RA, RB, (_, W) => {
    const w = W / 2, c = 6.35, S = [-1, 1], H1 = 7.65, H2 = 16.5, HC = 18.9;
    const vol = []; for (let i = 0; i <= 8; i++) { const t = i / 8; vol.push([9.2 - (9.2 - c) * Math.sqrt(t) * 1, 11.5 + 3.1 * t * t]); }
    if (o.lejos) { o.con(ALTO, LISO, () => { o.caja(0, -3, -.6, W, H1 + 6.3, 1.2); o.extru([[-c, 9], [c, 9], [c, H2], [0, HC], [-c, H2]], -.8, .1, { detras: true }); }); return; }
    // piso bajo
    o.con(BAJO, PIEDRA, () => { for (const s of S) o.caja(s * (w - .3), -3, -.7, .6, H1 + 3, 1.32, 'b'); });
    o.con(BAJO, PIEDRA, () => {
      o.pano([-w, -3, w, H1], [{ t: 'a', x: 0, y: 0, w: 2.7, h: 4.95, cel: PUE, prof: .7 }, ...S.map(s => ({ t: 'a', x: s * 7.45, y: 0, w: 1.85, h: 3.5, cel: PUE, prof: .5 }))]);
      o.con(BAJO, LISO, () => {
        for (const [x, a, r, h] of [[0, 1.35, 2.1, 3.05], [-7.45, .92, 1.6, 2.2], [7.45, .92, 1.6, 2.2]]) { // arquivolta e impostas
          const hh = x ? 3.5 : 4.95; for (const [k0, k1, z] of [[0, .5, .22], [.5, 1, .12]]) { const g0 = (r - a) * k0, g1 = (r - a) * k1, K = (g, d) => Obra.contorno({ t: 'a', x, y: h + d, w: 2 * (a + g), h: hh + g - h - d }); o.extru(K(g1, 0), 0, z, { agujeros: [K(g0, .002)] }); }
          for (const s of S) { o.caja(x + s * (a + (r - a) / 2), 0, .08, r - a, h - .25, .16, 'bk'); o.caja(x + s * (a + (r - a) / 2), h - .28, .16, r - a + .15, .28, .32, 'k'); }
        }
        for (const s of S) { // pilastras: esquina, par del centro
          for (const [x, a, z] of [[w - .6, 1.15, .36], [5.35, 1.1, .4], [2.75, .72, .4]]) { o.caja(s * x, -3, z * .7, a + .35, 4.1, z * 1.4, 'bk'); o.pilastra(s * x, 1, a, 5.15, z, x > w - 1 ? 0 : 1); o.con(osc(C(BAJO), .9), LISO, () => o.caja(s * x, 1.9, z + .03, a * .55, 3.1, .06, 'bk')); o.con(BAJO, PIEDRA, () => o.caja(s * x, 6.1, z / 2 + .05, a + .1, 1.05, z + .1, 'kb')); }
          o.caja(s * 7.45, 4.25, .1, 1.45, 1.75, .2, 'k');                                              // cartela lisa sobre la puerta lateral
          o.hueco({ t: 'a', x: s * 4.05, y: 3.75, w: .95, h: 2.25, cel: NEGRO, prof: -.02, tono: [2.6, 2.2, 1.7], luz: 0, marco: .1, sal: .1, cm: BAJO }); o.con(ALTO, LISO, () => { const f = [[s * 4.05 - .44, 5.5]]; for (let i = 0; i <= 6; i++) f.push([s * 4.05 - .44 * cos(i * PI / 6), 5.5 + .44 * sin(i * PI / 6)]); o.extru(f.slice(1).reverse(), 0, .08); }); o.caja(s * 4.05, 3.4, .2, 1.5, .25, .4, '');
        }
        const P = []; const E = [[-w + .6, 1.15], [-5.35, 1.1], [-2.75, .72], [2.75, .72], [5.35, 1.1], [w - .6, 1.15]]; P.push([-w, 0]); for (const [x, a] of E) { const x0 = max(-w, x - a / 2 - .08), x1 = min(w, x + a / 2 + .08); if (x0 > -w) P.push([x0, .08]); P.push([x0, .5], [x1, .5]); if (x1 < w) P.push([x1, .08]); } P.push([w, 0]);
        o.faja(P, 6.15, .22, .12, false); o.cornisa(P, 7, .65, .55, false);
      });
    });
    // piso alto: costados con volutas, centro con frontón
    o.con(ALTO, PIEDRA, () => {
      for (const s of S) { const f = [[c, H1], [w, H1], [w, 11.5], ...vol]; o.extru(s > 0 ? f : f.map(p => [-p[0], p[1]]).reverse(), -1.1, 0, { detras: true }); }
      const K = [...S.map(s => ({ t: 'r', x: s * 3.95, y: 10.05, w: .95, h: 1.75, cel: VEN, prof: .35, reja: 1, marco: .16, sal: .08, cm: ALTO })), { t: 'a', x: 0, y: 11.4, w: 1.45, h: 2.6, cel: NEGRO, prof: .6, luz: 0, tono: [2.6, 2.3, 1.9], marco: .2, sal: .2, cm: ALTO }];
      o.en(0, 0, .3, 0, () => {
        o.pano([-c, H1, c, H2], K); o.con(ALTO, LISO, () => {
          for (const s of S) { o.caja(s * (c + .001), H1, -.7, .02, H2 - H1, 1.4, 'bt');
            o.caja(s * 5.6, 8.6, .2, 1.35, .9, .4, 'bk'); o.pilastra(s * 5.6, 9.5, 1, 6.1, .3); o.tronco(s * 2.75, 8.7, .3, .5, .3, 1, .6, .95, true); o.pilastra(s * 2.75, 9.6, .72, 6, .3);
            o.escudo(s * 4.15, 8.35, .1, 1.2); }
          // retablo de la hornacina: estípites, cornisa quebrada y frontón curvo partido
          for (const s of S) { o.caja(s * 1.25, 11.2, .22, .42, 2.7, .44, 'bk'); o.caja(s * 1.75, 10.5, .15, .5, 3.6, .3, 'bk'); o.caja(s * 1.35, 10.2, .3, .85, .5, .6, 'k'); o.caja(s * 1.5, 13.9, .3, 1.15, .75, .6, 'k'); for (let y = 10.6; y < 13.6; y += .5) o.torno([[0, 0], [.2, .1], [.2, .26], [0, .36]].map(p => [p[0], p[1] + y]), { x: s * 2.15, z: .12, seg: 5 }); }
          const a = []; for (let i = 0; i <= 8; i++) { const t = -1 + i / 4; a.push([t * 2.2, 14.65 + .95 * (1 - t * t)]); } o.extru([[2.2, 14.35], ...a.slice().reverse(), [-2.2, 14.35], ...a.map(p => [p[0] * .92, p[1] - .38])], 0, .7);
          for (const s of S) o.jarron(s * 1, 15.2, .45, .8); o.caja(0, 11.15, .3, 1.7, .25, .6, ''); o.escudo(0, 8.7, .22, 2.5);
          o.con('#c2a781', LISO, () => { o.estatua(-.2, 11.45, -.15, 1.85); o.estatua(.25, 11.45, -.05, 1.6); });
          o.faja([[-c, 0], [c, 0]], 8.45, .16, .12, false); o.faja([[-c, 0], [c, 0]], 15.6, .2, .14, false); o.cornisa([[-c, -.9], [-c, .28], [c, .28], [c, -.9]], 16, .55, .5, false);
          o.con(ALTO, PIEDRA, () => o.extru([[-c, H2], [c, H2], [0, HC]], -.8, 0, { detras: true })); for (const s of S) { const p = [[s * (c + .75), H2 + .02], [0, HC + .32], [0, HC - .06], [s * (c + .75), H2 - .3]]; o.extru(s > 0 ? p : p.slice().reverse(), -.9, .75, { detras: true }); } o.caja(0, 16.95, .1, 4.6, .16, .2, 'k');
          o.con('#a08c74', LISO, () => o.cruz(0, HC + .2, -.1, 1.9, .2));
        });
      });
      o.con(ALTO, LISO, () => { for (const s of S) { ventanaMixta(o, s * 7.75); o.caja(s * (w - .75), 8, .2, 1.5, .5, .5, ''); o.caja(s * (w - .75), 8.5, .15, 1.25, 3.4, .35, 'k'); for (let i = 0; i < 8; i++) { const [a, b] = [vol[i], vol[i + 1]]; const p = [[s * a[0], a[1] - .1], [s * b[0], b[1] - .1], [s * b[0], b[1] + .2], [s * a[0], a[1] + .2]]; o.extru(s < 0 ? p : p.slice().reverse(), -1.15, .15, { detras: true }); } } });
    });
  });
}

// ─────────────── naves, cúpula, casa almagra, cuerpo bajo y arco ───────────────
function cuerpo(o) {
  o.con(LAD, o.lejos ? LISO : LADRILLO, () => o.prisma(NAVE, -3, 8.4, false)); o.faldones(NAVE, 8.4, 1.1, 3, { vuelo: .3, col: TEJ, capa: o.lejos ? LISO : TEJA });
  o.lado(RA, RB, () => {
    const q = o.lejos ? LISO : TEJA; o.con(LAD, o.lejos ? LISO : LADRILLO, () => o.prisma(RT(-6.2, -29, 6.2, -.9), 8, 12.8, false)); o.en(0, 0, 0, PI / 2, () => o.dosAguas(.9, -6.2, 29, 6.2, 12.8, 16, { vuelo: .4, col: TEJ, capa: q, colH: LAD, capaH: LISO }));
    if (!o.lejos) { o.con(LAD, LADRILLO, () => { for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { const z = -3.4 - k * 4.6; o.en(s * 6.2, 0, z, s * PI / 2, () => o.en(0, 0, 0, -PI / 2, () => o.extru([[0, 8], [3.6, 8], [3.6, 10], [0, 12.6]], -.45, .45, { detras: true }))); } });
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) o.en(s * 6.2, 0, -5.7 - k * 4.6, s * PI / 2, () => o.hueco({ t: 'r', x: 0, y: 10.2, w: 1.3, h: 1.6, cel: VEN, prof: -.02, marco: .12, cm: LAD })); }
    // crucero y presbiterio, de color crema
    o.con(CREMA, LISO, () => { o.prisma(RT(-9.6, -40, 9.6, -27.4), 8, 13.6, false); o.prisma(RT(-6, -48, 6, -39.8), 8, 13.8, false); });
    o.en(0, 0, -33.7, 0, () => o.dosAguas(-9.6, -6.3, 9.6, 6.3, 13.6, 16.8, { vuelo: .45, col: TEJ, capa: q, colH: CREMA, capaH: LISO })); o.en(0, 0, 0, PI / 2, () => o.dosAguas(39, -6, 48, 6, 13.8, 16.2, { vuelo: .3, col: TEJ, capa: q, colH: CREMA, capaH: LISO }));
    if (!o.lejos) for (const s of [-1, 1]) o.en(s * 9.6, 0, -33.7, s * PI / 2, () => { o.con('#b57b45', LISO, () => o.caja(0, 8, .02, 12, 1.6, .04, 'k')); o.hueco({ t: 'a', x: 0, y: 11.6, w: 4.6, h: 2.5, cel: VEN, prof: -.02, marco: .3, sal: .1, cm: CREMA }); });
    // tambor ochavado, media naranja baja de teja vidriada y linterna con chapitel
    const p = regular(8, 6.4, -.5, -33.7, PI / 8), y0 = 14, y1 = 22.6; o.con(CREMA, LISO, () => {
      o.prisma(p, y0, y1, false); if (o.lejos) return; o.lados(p, (_, l, i) => { if (i % 2 === 0) o.hueco({ t: 'r', x: 0, y: 19, w: 1.35, h: 2, cel: VEN, prof: -.03, marco: .22, sal: .12, cm: '#ddc79c' }); for (const s of [-1, 1]) o.caja(s * (l / 2 - .5), 17.6, .08, .5, 4.5, .16, 'bk'); });
      o.faja(p, 17.4, .25, .15); o.cornisa(p, y1 - .55, .6, .6); });
    o.con('#66706c', o.lejos ? LISO : VIDRIADA, () => o.torno([[6.75, y1 + .02], [5.6, 24.1], [4, 25.5], [2.5, 26.4], [2.2, 26.5]], { x: -.5, z: -33.7, seg: o.lejos ? 8 : 16, suave: 1 }));
    const g = regular(8, 2.05, -.5, -33.7, PI / 8); o.con('#d8b473', LISO, () => { o.torno([[2.5, 26.2], [2.5, 26.8], [2.1, 26.9]], { x: -.5, z: -33.7, seg: 8, suave: 0 }); o.prisma(g, 26.6, 29.8, false); if (!o.lejos) { o.lados(g, (_, l) => { o.hueco({ t: 'r', x: 0, y: 27.4, w: .6, h: 1.45, cel: NEGRO, prof: -.03, marco: .1, sal: .06, cm: '#e2c890' }); o.caja(-l / 2, 26.9, 0, .3, 2.7, .3, 'b'); }); o.cornisa(g, 29.5, .4, .45); } });
    o.con('#7c7f78', o.lejos ? LISO : VIDRIADA, () => o.torno([[2.65, 29.85], [1.5, 30.7], [.6, 31.3], [.35, 31.6]], { x: -.5, z: -33.7, seg: 8, suave: 0 })); o.con('#4a4f4c', LISO, () => { o.torno([[.35, 31.5], [.16, 32.2], [.1, 33.2], [.3, 33.45], [.3, 33.75], [0, 34]], { x: -.5, z: -33.7, seg: 6 }); if (!o.lejos) o.cruz(-.5, 34, -33.7, 1.4, .06); });
  });
  // cuerpo bajo amarillo, a la izquierda de la verja
  o.con('#cdb07c', LISO, () => { o.prisma(BAJA, -3, 4.3, false); if (!o.lejos) o.lados(BAJA, (_, l) => { o.con('#8d7a62', PIEDRA, () => o.caja(0, -3, .03, l, 3.7, .06, 'bk')); if (l > 5 && l < 7) return; if (l > 4) { const n = l > 10 ? 2 : 1; for (let k = 0; k < n; k++) o.hueco({ t: 'r', x: n > 1 ? l / 2 - 3.2 - k * 3.6 : 0, y: 1.5, w: .85, h: 1.45, cel: VEN, prof: -.03, marco: .18, sal: .04, cm: '#e6e0d2', reja: 1 }); } }); }); o.faldones(BAJA, 4.3, 1.3, 2.2, { vuelo: .4, col: '#94765a', capa: o.lejos ? LISO : TEJA });
}
function casaRoja(o) {
  const H = 12.3; o.con(ALM, LISO, () => o.prisma(CASA, -3, H, false)); const q = o.lejos ? LISO : TEJA;
  if (!o.lejos) o.lado(CASA[2], CASA[3], (_, L) => { o.con(SIL, PIEDRA, () => o.caja(0, -3, .05, L, 8.6, .1, 'bk')); o.con(BAJO, LISO, () => o.cornisa([[-L / 2, .1], [L / 2, .1]], 5.5, .35, .25, false)); });
  o.lado(LA, LB, (_, L) => {
    o.en(0, 0, -8.9, 0, () => o.dosAguas(-L / 2, -8.9, L / 2, 8.9, H, H + 2.7, { vuelo: .7, col: '#b8946a', capa: q, colH: ALM, capaH: LISO })); if (o.lejos) return;
    const U = u => -L / 2 + (1.4 + u) * L / 7.6;
    o.con(SIL, PIEDRA, () => o.caja(0, -3, .05, L, 8.6, .1, 'bk')); o.con(BAJO, LISO, () => { o.cornisa([[-L / 2, .1], [L / 2, .1]], 5.5, .35, .25, false); o.caja(-L / 2 + .3, -1, .12, .6, 6.5, .16, 'bk'); });
    o.en(0, 0, .1, 0, () => {
      o.hueco({ t: 'a', x: U(-.15), y: 0, w: 1.15, h: 2.7, cel: PUE, prof: -.03, marco: .22, sal: .08, cm: SIL });
      o.hueco({ t: 'o', x: U(1.35), y: 3.4, w: .85, cel: NEGRO, prof: -.03, marco: .42, sal: .1, cm: BAJO });
      // portada de la capilla
      const x = U(5); o.con(ALTO, LISO, () => { o.hueco({ t: 'a', x, y: 0, w: 1.6, h: 3.3, cel: PUE, prof: -.05, marco: .22, sal: .14, cm: ALTO }); for (const s of [-1, 1]) { o.caja(x + s * 1.4, -1, .25, .7, 1.8, .5, 'b'); o.columna(x + s * 1.4, .8, .28, 3, .2, { seg: 8 }); o.pinaculo(x + s * 1.45, 5.2, .3, 1.2, .35); } o.caja(x, 3.8, .28, 3.7, .6, .56, 'k'); o.cornisa([[x - 1.9, .5], [x + 1.9, .5]], 4.35, .3, .25, false); o.fronton(x, 4.65, 3.9, .75, .55, 't'); o.caja(x, 5.2, .2, 1.15, 1.9, .4, 'k'); o.fronton(x, 7.1, 1.4, .4, .45, 'c'); });
      o.con('#5c4a38', LISO, () => o.caja(x, 5.35, .42, .7, 1.5, .04, 'k')); o.con('#c8b598', LISO, () => o.estatua(x, 5.35, .5, 1.35));
    });
    for (const u of [0, 2, 4]) o.hueco({ t: 'r', x: U(u), y: 6.4, w: 1.1, h: 2.3, cel: PUE, prof: -.03, marco: .15, sal: .06, cm: '#d9cdb4', bal: .5 }); for (let u = 0; u < 5; u++) o.hueco({ t: 'a', x: U(u), y: 9.7, w: .95, h: 1.7, cel: VEN, prof: -.03, marco: .14, sal: .05, cm: '#d9cdb4' }); for (const y of [7.1, 9.8]) o.hueco({ t: 'r', x: U(5), y, w: .85, h: 1.1, cel: VEN, prof: -.03, marco: .12, sal: .05, cm: '#d9cdb4' });
    o.con('#b09a78', LISO, () => o.cornisa([[-L / 2, 0], [L / 2, 0]], H - .5, .5, .5, false));
  });
}
/** casa de ladrillo pegada a la fachada de Romea: bajos de piedra, balcones con guardapolvo y ventanas apaisadas bajo el alero */
const CASB = M([[866.3, 233.2], [869.4, 220], [896.7, 221.6], [892.6, 239.3]]);
function casaRomea(o) {
  const H = 13.6, L_ = '#a37d6b', T = '#bd9d70'; o.con(L_, o.lejos ? LISO : LADRILLO, () => o.prisma(CASB, -3, H, false)); o.faldones(CASB, H + .3, 1.5, 4, { vuelo: .9, col: '#a0705a', capa: o.lejos ? LISO : TEJA }); if (o.lejos) return;
  for (const [i, x0, d] of [[0, 3.35, 2.36], [1, 2.6, 3.15]]) o.lado(CASB[i], CASB[i + 1], (_, l) => {
    o.con(T, LISO, () => { o.caja(0, -3, .06, l, 9.1, .12, 'bk'); o.cornisa([[-l / 2, .12], [l / 2, .12]], 5.75, .45, .3, false); o.caja(-l / 2 + .25, 6.1, .05, .5, H - 6.4, .1, 'bk'); o.caja(l / 2 - .25, 6.1, .05, .5, H - 6.4, .1, 'bk'); o.cornisa([[-l / 2, 0], [l / 2, 0]], H - .6, .8, .7, false); for (let y = .5; y < 5.6; y += .62) o.con('#8d744f', LISO, () => o.caja(0, y, .125, l, .05, .02, 'k')); for (let x = -l / 2 + .5; x < l / 2; x += .62) o.caja(x, H - .75, .35, .2, .3, .6, 'k'); });
    for (let x = -l / 2 + x0, k = 0; x < l / 2 - 1; x += d, k++) {
      o.hueco({ t: 'r', x, y: k % 2 ? 1 : .05, w: 1.35, h: k % 2 ? 3.3 : 4.2, cel: k % 2 ? VEN : PUE, prof: -.14, marco: .2, sal: .2, cm: T, ...(k % 2 ? { reja: 1 } : {}) });
      o.hueco({ t: 'r', x, y: 6.65, w: 1.1, h: 2.95, cel: PUE, prof: -.03, marco: .24, sal: .1, cm: T, bal: .55 }); o.con(T, LISO, () => { o.caja(x, 10.05, .2, 2.1, .3, .45, 'k'); o.caja(x, 6.35, .3, 2, .25, .7, 'k'); });
      o.hueco({ t: 'r', x, y: 11.35, w: 1.15, h: 1.1, cel: VEN, prof: -.03, marco: .24, sal: .1, cm: T });
    }
  });
}
function arco(o) {
  if (o.lejos) return; o.lado([4.5, 25.2], [22.1, 21.4], () => o.en(0, 0, 3.9, PI / 2, () => {      // la calle pasa por debajo, de este a oeste
    const m = '#c9a27a', a = { t: 's', x: 0, y: -.5, w: 5.8, h: 6.4, f: 1.9 }, t0 = '#e3d0a8'; o.con(m, LISO, () => o.extru([[-4.1, -2], [4.1, -2], [4.1, 11.4], [-4.1, 11.4]], -3.4, 3.4, { detras: true, agujeros: [Obra.contorno(a)] }));
    for (const r of [0, PI]) o.en(0, 0, 0, r, () => o.en(0, 0, 3.4, 0, () => o.con(t0, LISO, () => { o.extru(Obra.contorno({ ...a, y: 3.2, h: 2.7 }, .4), 0, .16, { agujeros: [Obra.contorno({ ...a, y: 3.202, h: 2.7 })] }); o.hueco({ t: 'r', x: 0, y: 7.3, w: 1.5, h: 2.7, cel: VEN, marco: .2, prof: -.02, bal: 1 }); o.cornisa([[-4.1, 0], [4.1, 0]], 11, .6, .5, false); })));
    o.en(0, 0, 0, PI / 2, () => o.dosAguas(-3.4, -4.1, 3.4, 4.1, 11.5, 13.3, { col: '#b5714a', colH: m, capaH: LISO }));
  }));
}
const todo = o => { cuerpo(o); testero(o); romea(o); casaRoja(o); casaRomea(o); arco(o); };
export function buildDomingo(q) { const o = new Obra(q); todo(o); return o.grupo('ig_domingo', { fuerza: .3 }); }
buildDomingo.far = () => { const o = new Obra(0); o.lejos = true; todo(o); return o.malla('ig_domingo'); };
