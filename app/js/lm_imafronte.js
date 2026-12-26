// Imafronte de la Catedral de Murcia, medido sobre fotos de calle: calle central cóncava rematada en cascarón, dos cuerpos de columnas
// pareadas a los lados y alas de un solo cuerpo con balaustrada y aletones. Marco: x a la derecha mirando la fachada, z hacia la plaza.
import { Obra, C, osc, arcoPts, regular, PI, LISO, VIDRIADA, PUEV, CANC, NEGRO } from './lm_obra.js';
const { cos, sin, max } = Math;

const PIE = '#ae9d88', CLA = '#cfc3b1', GRI = '#938878', AZU = '#6b7176', AZC = '#8d9294', ROS = '#b59c8b', VERJA = '#25282b';
const Y1 = 14.6, Y2 = 17.4, Y3 = 20.2, Y4 = 29, Y5 = 30.4, AB = 5.7, HON = 3.1;
/** hornacina en sombra */
const nicho = (o, p, z) => o.con('#75695b', LISO, () => o.extru(p, 0, z, { lados: false }));
/** fondo de la calle central: cóncavo entre las columnas */
const fondo = x => -HON * cos(PI / 2 * Math.min(1, Math.abs(x) / AB)) ** .8 - .1;
const elipse = (a, b, n, t0 = 0, t1 = PI) => arcoPts(0, Y5, a, b, t0, t1, n);

export function imafronte(o) {
  const n = o.q ? 14 : 8, X = Array.from({ length: n + 1 }, (_, i) => -AB + 2 * AB * i / n), curva = X.map(x => [x, fondo(x)]);
  const caja = (x, y, z, w, h, d, s) => o.caja(x, y, z, w, h, d, s), en = (z, fn) => o.en(0, 0, z, 0, fn);
  // ── calle central: muro cóncavo y cascarón ──
  const muro = (y0, y1) => { for (let i = 0; i < n; i++) o.cara([[X[i], y0, fondo(X[i])], [X[i + 1], y0, fondo(X[i + 1])], [X[i + 1], y1, fondo(X[i + 1])], [X[i], y1, fondo(X[i])]]); };
  o.con(GRI, LISO, () => muro(-1, 5)); o.con(PIE, LISO, () => { muro(5, 28.8); const m = o.q ? 7 : 4, R = 7.1, g = (i, k) => { const t = k / m * PI / 2; return [X[i] * cos(t), 28.8 + R * sin(t), fondo(X[i]) * cos(t) + .2 * sin(t)]; }; for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) o.cara([g(i, k), g(i + 1, k), g(i + 1, k + 1), g(i, k + 1)], null, osc(C(CLA), i % 2 ? 1 : .94)); });
  o.con(CLA, LISO, () => { o.cornisa(curva, 27.9, 1.1, .7, false); o.cornisa(curva, Y1 + 1.5, 1.3, .9, false); });
  // relieve de la Asunción en el cascarón, con rayos
  o.con(CLA, LISO, () => en(-1.5, () => { for (let i = 0; i < 9; i++) { const a = PI * (.05 + i / 9); o.extru([[.5 * cos(a + .1), 32 + .5 * sin(a + .1)], [2.6 * cos(a), 32 + 2.8 * sin(a)], [.5 * cos(a - .1), 32 + .5 * sin(a - .1)]], 0, .3); } o.torno([[0, 29.6], [.9, 30.2], [1.25, 31], [.9, 32], [.4, 32.6], [0, 32.7]], { seg: 8, z: .5 }); o.estatua(0, 31, 1.1, 3); for (const s of [-1, 1]) o.estatua(s * 1.2, 29.9, .8, 1.8, s * .5); }));
  // gran ventana con reja, columnillas y ático
  en(-2.75, () => { o.con(CLA, LISO, () => { o.hueco({ t: 'm', x: 0, y: 18.3, w: 3.1, h: 5.6, cel: NEGRO, prof: -.04, marco: .4, sal: .4 }); for (const s of [-1, 1]) for (const d of [2.25, 2.85]) o.columna(s * d, 18.4, .5, 5.4, .19, { seg: 7 }); o.caja(0, 24, .4, 6.6, .5, .9, ''); for (const s of [-1, 1]) { o.extru(arcoPts(s * 2.4, 24.4, .95, .95, 0, PI, 7), 0, .8); o.estatua(s * 2.3, 25.1, .7, 2, s * .6); } o.escudo(0, 24.5, .5, 3.3); }); if (o.q) o.enrejado(-1.5, 18.4, 1.5, 23.7, .12, VERJA); });
  for (const s of [-1, 1]) o.en(s * 4.3, 0, fondo(4.3) + .25, -s * .55, () => o.con(CLA, LISO, () => { o.hueco({ t: 'a', x: 0, y: 18.3, w: 1.6, h: 4, cel: NEGRO, prof: .02, marco: .3, sal: .2 }); o.estatua(0, 18.5, .35, 3.4); o.fronton(0, 22.9, 2.4, .6, .4, 'c'); o.extru(Obra.contorno({ t: 'o', x: 0, y: 25.8, w: 1.3, h: 2.2 }), 0, .3); }));
  // portada de mármoles: paño azulado con la Virgen, puerta de casetones y dos columnas rosas
  en(-1.5, () => {
    const puerta = Obra.contorno({ t: 'r', x: 0, y: .3, w: 3.9, h: 7.6 }), mar = [[-4.1, -1], [4.1, -1], [4.1, 10.4], [3.1, 11.2], [2.9, 14.4], [1.9, 15.3], [1.5, 16.6], [0, 17.5], [-1.5, 16.6], [-1.9, 15.3], [-2.9, 14.4], [-3.1, 11.2], [-4.1, 10.4]];
    o.con(AZU, LISO, () => o.extru(mar, -1.4, 0, { agujeros: [puerta] })); o.vano(puerta, -.55, PUEV, [.62, .66, .62]); o.con(AZC, LISO, () => { const f = [[-2.5, .3], [-1.95, .3], [-1.95, 7.9], [1.95, 7.9], [1.95, .3], [2.5, .3], [2.5, 6.4], [2.9, 6.4], [2.9, 8.2], [1.7, 8.2], [1.4, 9.8], ...arcoPts(0, 9.8, 1.4, 1.2, 0, PI, 8), [-1.7, 8.2], [-2.9, 8.2], [-2.9, 6.4], [-2.5, 6.4]]; o.extru(f, 0, .3); o.extru([...arcoPts(0, 14.6, 2.1, 2, .1, PI - .1, 10), ...arcoPts(0, 14.6, 1.6, 1.5, PI - .1, .1, 10)], 0, .55); o.caja(0, 11, .5, 5.6, .5, 1, ''); });
    nicho(o, Obra.contorno({ t: 'a', x: 0, y: 8.3, w: 1.6, h: 2.2 }), .32); o.con(CLA, LISO, () => { o.estatua(0, 11.6, .7, 3.6); for (const s of [-1, 1]) o.estatua(s * 1.35, 11.5, .7, 1.7, s * .4); });
    for (const s of [-1, 1]) { o.con(GRI, LISO, () => { caja(s * 4.4, -1, .9, 1.3, 3.8, 1.3); caja(s * 4.4, 9.9, .8, 1.5, 1.3, 1.6, ''); }); o.con(ROS, LISO, () => o.columna(s * 4.4, 2.8, .9, 7.1, .36, { seg: 10 })); o.con(CLA, LISO, () => { o.estatua(s * 4.4, 11.2, .9, 3, -s * .3); o.estatua(s * 3.2, 5, .15, 1.6); }); }
  });
  for (let k = 0; k < 3; k++) o.con(GRI, LISO, () => caja(0, k * .1, .9 - k * .35, 11 - k, .1, 5.4 - k * .7));
  for (const s of [-1, 1]) {
    // ── machón de columnas pareadas en dos cuerpos ──
    o.con(PIE, LISO, () => { caja(s * 9.05, -2, -1.9, 6.7, Y5 + 2, 3.8, 't'); }); const X0 = s * 8.1;
    const pedestal = (y, h, w, d, z, c, rel) => { o.con(c, LISO, () => { caja(X0, y, z, w, h, d); caja(X0, y, z, w + .4, .5, d + .4, ''); caja(X0, y + h - .4, z, w + .4, .4, d + .4, ''); }); if (rel) o.con(osc(C(c), rel), LISO, () => { for (const k of [-1.45, 1.45]) { o.extru([[X0 + k - .75, y + .9], [X0 + k + .75, y + .9], [X0 + k + .75, y + h - .8], [X0 + k - .75, y + h - .8]], z, z + d / 2 + .06); } }); };
    pedestal(-1, 5.7, 5, 2.4, .9, GRI, .72); o.con(CLA, LISO, () => { for (const d of [6.65, 9.55]) { o.columna(s * d, 4.7, 1.15, Y1 - 4.7, .66, { seg: 14 }); o.columna(s * (d + .1), Y3, .9, Y4 - Y3, .52, { seg: 12 }); } o.columna(s * 11.6, 4.7, .35, Y1 - 4.7, .55); o.columna(s * 11.5, Y3, .2, Y4 - Y3, .42);
      for (const [y, h] of [[6.2, 3.2], [10.3, 3]]) { o.en(X0, 0, .02, 0, () => nicho(o, Obra.contorno({ t: 'a', x: 0, y, w: 1.6, h: h + .5 }), .02)); o.torno([[.2, y - .8], [.55, y - .2], [.6, y]], { x: X0, z: .5, seg: 8 }); o.estatua(X0, y, .5, h, 0); } o.en(X0, 0, .02, 0, () => nicho(o, Obra.contorno({ t: 'a', x: 0, y: 21.2, w: 1.8, h: 5.8 }), .02)); caja(X0, Y3, .7, 1.3, 1.6, 1.2); o.estatua(X0, 21.8, .8, 4.4, 0);
      // entablamentos en resalto
      caja(X0, Y1, .8, 4.9, 1.7, 2.3, ''); o.cornisa([[s * 8.1 - 2.6, -.2], [s * 8.1 - 2.6, 2], [s * 8.1 + 2.6, 2], [s * 8.1 + 2.6, -.2]], Y1 + 1.5, 1.3, .8, false); caja(X0, Y4, .7, 4.6, .8, 2, ''); o.cornisa([[s * 8.1 - 2.45, -.2], [s * 8.1 - 2.45, 1.75], [s * 8.1 + 2.45, 1.75], [s * 8.1 + 2.45, -.2]], Y4 + .7, 1, .75, false); caja(s * 11.8, Y1, .4, 1.4, 2.5, 1.4, ''); caja(s * 11.6, Y4, .2, 1.2, 1.2, 1.2, ''); });
    pedestal(Y2, 2.8, 4.7, 2.1, .85, CLA); o.con(CLA, LISO, () => { o.extru(arcoPts(X0, 19.5, 1.3, .75, PI, 2 * PI, 8), 1.8, 2); });
    // ── ala: puerta, hornacina, ventana, balaustrada y aletón con medallón ──
    const hp = { t: 'r', x: s * 15, y: .3, w: 2.9, h: 5.6, cel: PUEV, marco: .5, sal: .35, prof: .9, cm: AZC, tono: [.5, .52, .5] }, hv = { t: 's', x: s * 15, y: 11.8, w: 1.8, h: 2.6, cel: CANC, marco: .4, sal: .25, prof: .5, cm: CLA }, K = [hp, hv].map(h => Obra.contorno(h)), a = s > 0 ? 12.3 : -19.5, b = a + 7.2;
    o.con(PIE, LISO, () => { o.extru([[a, -2], [b, -2], [b, Y2], [a, Y2]], -2, 0, { agujeros: K, detras: true }); [hp, hv].forEach((h, i) => o.hueco(h, K[i])); }); o.con(GRI, LISO, () => { for (const x of [12.7, 17.4]) caja(s * x, -2, .25, 1.4, 6.7, .8); caja(s * 15, 0, .8, 4.4, .3, 2.2); });
    o.con(CLA, LISO, () => { o.pilastra(s * 18.6, 4.7, 1.3, Y1 - 4.7, .35); o.pilastra(s * 16.9, 4.7, .9, Y1 - 4.7, .25); o.pilastra(s * 13, 4.7, .8, Y1 - 4.7, .25); o.cornisa([[a, 0], [b, 0]], Y1, 2.7, .9, false); o.cornisa([[s * 15 - 2.2, .1], [s * 15 + 2.2, .1]], 6.4, .7, .6, false); o.fronton(s * 15, 14.7, 3, .8, .5, 'c');
      caja(s * 15, 7.2, .3, 2.6, 4.2, .5, ''); for (const k of [-1, 1]) o.estatua(s * 15 + k * 2, 7.2, .5, 1.9, k * .4); o.balaustrada([[a + .3, .35], [b - .3, .35]], Y2, { h: 1.9, cerrado: false, paso: .75, ped: 5 }); caja(s * 18.3, Y2, -.2, 2.8, 2.4, 2.2); for (const k of [-.7, .7]) o.estatua(s * 18.3 + k, Y2 + 2.4, k * .4, 4.4, k * .4); });
    o.en(s * 15, 0, .57, 0, () => { nicho(o, Obra.contorno({ t: 'a', x: 0, y: 7.5, w: 1.4, h: 3.4 }), 0); o.con(CLA, LISO, () => o.estatua(0, 7.7, .15, 2.7)); });
    const al = [[s * 12.2, Y2], [s * 17.2, Y2], [s * 17.2, 20.2], ...Array.from({ length: 8 }, (_, i) => { const t = i / 7 * PI / 2; return [s * (17 - 4.6 * sin(t)), 26.8 - 6.2 * cos(t)]; }), [s * 12.2, 27.6]]; o.con(PIE, LISO, () => o.extru(al, -1.9, -.7, { detras: true })); o.con(CLA, LISO, () => { o.extru(arcoPts(s * 14.2, 21.4, 1.35, 1.35, 0, 2 * PI * .95, 14), -.7, -.45, { agujeros: [arcoPts(s * 14.2, 21.4, .95, .95, 0, 2 * PI * .95, 14)] }); o.extru(regular(8, .5, s * 14.2, 21.4), -.7, -.35); o.escudo(s * 14.3, 23.6, -1, 2.8); });
  }
  // ── coronación: gran arco sobre las columnas, remates y cruz ──
  o.con(PIE, LISO, () => { const a = elipse(11.9, 7.4, 22), boca = Array.from({ length: 15 }, (_, i) => { const t = PI * i / 14; return [AB * cos(t), 28.8 + 7.1 * sin(t) * .985]; }); o.extru([[11.9, Y5 - .1], ...a, [-11.9, Y5 - .1], [-AB, Y5 - .1], ...boca.filter(p => p[1] > Y5).reverse(), [AB, Y5 - .1]], -1.6, .1, { detras: true }); });
  o.con(CLA, LISO, () => { const e = elipse(12.6, 8.3, 24), i = elipse(11.6, 7.3, 24); o.extru([...e, ...i.slice().reverse()], -1.8, 1.7, { detras: true }); o.extru([...elipse(12.9, 8.6, 24), ...e.slice().reverse()], -1.8, 2, { detras: true });
    for (const s of [-1, 1]) { o.jarron(s * 11.4, 32.6, .2, 3); o.estatua(s * 8.4, 36, .3, 2.6, s * .4); o.estatua(s * 2.1, 38.6, .3, 2.6, s * .3); o.estatua(s * 5.4, 37.6, .3, 2.4, s * .4); } o.extru([[-1.7, 38.2], [1.7, 38.2], [1.1, 40.6], [-1.1, 40.6]], -1, 1, { detras: true }); o.cruz(0, 40.6, 0, 3, .22); });
  o.con(PIE, LISO, () => o.extru([[-12.3, 20], [12.3, 20], ...elipse(12.3, 7.6, 14)], -4.2, -3.5, { detras: true, frente: false })); // trasdós
  // capillas de los extremos: cuerpo bajo con hornacina y balaustrada, pedestal curvo con santo en la esquina y tambor ochavado con cupulín azul
  for (const s of [-1, 1]) {
    const W = s < 0 ? 6.6 : 5.9, x0 = s * 19.4, xm = x0 + s * W / 2, xe = x0 + s * (W - .9), D = [x0 + s * (s < 0 ? 2.9 : 1.6), s < 0 ? -5 : -5.4], r = s < 0 ? 3.75 : 3.2, Y = 10;
    o.con(PIE, LISO, () => { o.caja(xm, -2, -4.2, W, Y + 2, 6.6, ''); o.torno([[1.15, -1], [1.15, .9], [1, 1], [1, Y - .9], [1.2, Y - .7], [1.2, Y]], { x: xe, z: -.9, seg: 16 }); o.con(GRI, LISO, () => caja(xm, -1, -.82, W - .1, 2.2, .3, 'k')); });
    o.en(xe, 0, .06, 0, () => { nicho(o, Obra.contorno({ t: 'a', x: 0, y: 4.2, w: 1.1, h: 3.2 }), .06); o.con(CLA, LISO, () => { o.torno([[0, 3.1], [.35, 3.4], [.6, 4], [.62, 4.2]], { z: .1, seg: 8 }); o.estatua(0, 4.2, .25, 2.5); o.caja(0, 7.6, .05, 1.7, .25, .4, ''); }); });
    o.en(x0 + s * (W - 3.4), 0, -.88, 0, () => o.con(CLA, LISO, () => o.hueco({ t: 's', x: 0, y: 4.2, w: .95, h: 1.7, cel: CANC, prof: -.03, marco: .22, sal: .12, tono: [.5, .5, .5] })));
    o.con(CLA, LISO, () => { const p = [[x0, -.9], [x0 + s * W, -.9], [x0 + s * W, -7]], q = s > 0 ? p : p.slice().reverse(); o.cornisa(q, Y - .8, .9, .55, false); o.balaustrada(q.map(([a, b]) => [a, b - .15]), Y, { h: 1.6, cerrado: false, paso: .6, ped: 4 }); o.torno([[1.15, Y], [1.05, Y + .3], [.85, Y + .6], [.85, Y + 2.4], [1.05, Y + 2.6], [.9, Y + 2.9], [.5, Y + 3.1]], { x: xe, z: -.9, seg: 12 }); o.estatua(xe, Y + 3, -.9, 3.1, -s * .3); });
    const p = regular(8, r, D[0], D[1], PI / 8), y = s < 0 ? 18 : 17.4; o.con(PIE, LISO, () => o.prisma(p, Y - 1, y)); o.con(CLA, LISO, () => { o.cornisa(p, y - 1, 1.1, .6); o.faja(p, Y + 1.9, .35, .14); });
    const ap = r * cos(PI / 8); for (let i = 0; i < 8; i++) { const a = i * PI / 4; o.en(D[0] + ap * sin(a), 0, D[1] + ap * cos(a), a, () => o.con(CLA, LISO, () => { o.hueco({ t: 'r', x: 0, y: Y + 2.9, w: 1, h: 1.7, cel: CANC, prof: -.03, marco: .22, sal: .12, tono: [.5, .5, .5] }); for (const k of [-1, 1]) o.pilastra(k * ap * .36, Y + 2.3, .34, y - Y - 3.3, .12); })); }
    o.con('#40567a', VIDRIADA, () => o.torno(Array.from({ length: 8 }, (_, i) => { const t = i / 7 * PI / 2; return [max(.02, r * 1.02 * cos(t)), y + r * .86 * sin(t)]; }), { x: D[0], z: D[1], seg: 20 })); o.con(CLA, LISO, () => o.jarron(D[0], y + r * .84, D[1], 1.7));
  }
}
