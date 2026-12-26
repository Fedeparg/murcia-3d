// Museo de Bellas Artes: edificio de 1910 (ladrillo pajizo, cadenas de piedra, galería de columnas al callejón), ala baja, pabellones, arco y portada rescatados.
// Medidas sacadas de una vista esférica desde el patio y de otra desde la calle; plantas del Catastro.
import { desplaza, PI, LISO, PIEDRA, LADRILLO, CHAPA, TEJA, VEN, PUE, ESCA } from './lm_obra.js';
import { zona, pano } from './lm_kit.js';
import { casa, fila } from './lm_plano.js';
const { round } = Math;
const LAD = '#a08262', PDR = '#ab875d', GRIS = '#9a8c78', REV = '#c3ae90', H = 12.6, HB = 6.2;
/** cadena de sillares almohadillados en una esquina, alternando largo y corto */
const cadena = (o, x, y0, y1, s = 1) => { const n = round((y1 - y0) / .62), h = (y1 - y0) / n; for (let i = 0; i < n; i++) o.caja(x + s * (i & 1 ? .35 : .5), y0 + h * i + .03, .07, i & 1 ? .7 : 1, h - .06, .16, 'k'); };
/** portada con columnas pareadas, frontón partido y escudo; hw: medio hueco, hh: alto del hueco */
function portada(o, x, hw, hh, arco) {
  const y1 = hh + .5, y2 = y1 + 1.4; o.con(GRIS, PIEDRA, () => {
    for (const s of [-1, 1]) { o.caja(x + s * (hw + .95), 0, .3, 1.9, .7, .6, 'b'); for (const k of [.55, 1.35]) o.columna(x + s * (hw + k), .7, .42, y1 - .7, .24, { seg: 8 }); o.caja(x + s * (hw + .18), 0, .1, .36, hh, .2, 'b'); }
    o.caja(x, y1, .32, 2 * hw + 3.9, .9, .66, 'k'); o.con(GRIS, LISO, () => { o.caja(x, y2 - .5, .42, 2 * hw + 4.4, .28, .9, ''); for (const s of [-1, 1]) { o.extru(s > 0 ? [[x + .9, y2 + 1.25], [x + hw + 2.2, y2 - .22], [x + hw + 2.2, y2 + .12], [x + .9, y2 + 1.6]] : [[x - .9, y2 + 1.6], [x - hw - 2.2, y2 + .12], [x - hw - 2.2, y2 - .22], [x - .9, y2 + 1.25]], 0, .75); o.pinaculo(x + s * (hw + 1), y2 + .9, .4, 1.5, .4); } });
    o.caja(x, y2 - .2, .12, 1.7, 1.2, .24, 'k'); o.escudo(x, y2 + 1.15, .2, 2.9); if (arco) for (const s of [-1, 1]) o.caja(x + s * hw, hh - 1.5, .2, .5, .25, .4, '');
  });
}
const PASOS = [o => { // edificio principal
  const c = casa(o, 'muba', H, LAD, LADRILLO, null, (l, i) => {
    const cerca = l > 12 && l < 14 ? 'oeste' : l > 30 ? 'sur' : l > 18 ? 'norte' : 'lado';
    o.con(PDR, PIEDRA, () => { pano(o, -l / 2, -3, l / 2, 1.7, .12); if (cerca !== 'sur') pano(o, -l / 2, 1.7, l / 2, HB, .06); });
    o.con(PDR, LISO, () => { if (l > 3.5) for (const s of [-1, 1]) cadena(o, s * l / 2, 1.8, H - 1.2, -s); if (cerca !== 'sur' && o.q) for (let y = 2.4; y < HB - .3; y += .62) o.con('#7d5f3d', LISO, () => o.caja(0, y, .06, l - 1.8, .035, .03, 'k')); });
    if (cerca === 'sur') { fila(l - 3, 4.6, x => { for (const [y, h] of [[2.7, 2.6], [7.4, 2.6]]) { o.con('#c39a78', LISO, () => pano(o, x - 1, y, x + 1, y + h, .04)); o.con(PDR, LISO, () => o.caja(x, y - .18, .1, 2.3, .18, .2, 'k')); } }); return; }
    if (cerca === 'oeste') {
      o.hueco({ t: 'r', x: 0, y: .15, w: 2.2, h: 4.3, cel: PUE, prof: -.16, marco: .35, sal: .16, cm: PDR }); o.con(PDR, LISO, () => o.fronton(0, 5, 3.4, .8, .4, 't'));
      for (const s of [-1, 1]) { o.hueco({ t: 'r', x: s * 3.4, y: 2.1, w: 1.3, h: 2.7, cel: VEN, prof: -.09, marco: .22, sal: .14, cm: PDR, reja: 1 }); o.hueco({ t: 'r', x: s * 3.7, y: 6.8, w: 1.4, h: 2.7, cel: VEN, prof: -.02, marco: .22, sal: .14, cm: PDR }); }
      o.hueco({ t: 'r', x: 0, y: 6.6, w: 2.4, h: 2.6, cel: ESCA, prof: -.02, marco: .3, sal: .2, cm: PDR }); o.con(PDR, LISO, () => o.fronton(0, 9.35, 4, .9, .55, 't')); for (const s of [-1, 1]) o.con(PDR, LISO, () => o.pilastra(s * 1.65, 6.5, .4, 2.8, .3));
      o.con(PDR, LISO, () => { for (let k = -4; k <= 4; k++) if (Math.abs(k) > 1) o.caja(k * 1.2, 10.3, .1, .75, .75, .2, 'k'); });
      o.con('#6f6d6d', LISO, () => o.caja(l / 2 - 1.7, 4.6, .5, 1.4, 6.8, .06, '')); o.girado(l / 2 - 1.7, 7.9, .56, 0, 0, PI / 2, () => { o.texto('MUSEO DE BELLAS ARTES', 0, .16, 0, .42, { font: '400 100px Georgia, serif', col: '#e8e4dc', luz: .3, ancho: 4.6 }); o.texto('DE MURCIA', -1.1, -.42, 0, .42, { font: '400 100px Georgia, serif', col: '#e8e4dc', luz: .3, ancho: 2.2 }); });
      return;
    }
    if (cerca === 'norte') {
      const n = 7, L = l - 5.2, w = L / n, x0 = -L / 2 + 2; o.hueco({ t: 'r', x: -l / 2 + 2, y: 7, w: 1.5, h: 2.9, cel: VEN, prof: -.02, marco: .28, sal: .16, cm: PDR });
      o.hueco({ t: 'r', x: -l / 2 + 2, y: 2.5, w: 1.5, h: 2.7, cel: VEN, prof: -.09, marco: .28, sal: .18, cm: PDR, reja: 1 }); o.con(PDR, LISO, () => o.caja(-l / 2 + 2, 5.5, .22, 2.4, .25, .44, ''));
      for (let k = 0; k < n; k++) { const x = x0 + w * (k + .5); o.hueco(k === 3 ? { t: 'a', x, y: .15, w: 1.7, h: 4, cel: PUE, prof: -.09, marco: .3, sal: .18, cm: PDR } : { t: 'r', x, y: 2.6, w: 1.15, h: 2.4, cel: VEN, prof: -.09, marco: .2, sal: .15, cm: PDR, reja: 1 }); o.hueco({ t: 'r', x, y: 7.1, w: w - .75, h: 3.3, cel: ESCA, prof: -.03, marco: .05, cm: PDR }); }
      o.con('#bca27a', LISO, () => { for (let k = 0; k <= n; k++) o.columna(x0 + w * k, 7, .24, 3.5, .23, { seg: 8 }); o.caja(x0 + L / 2, 6.35, .25, L + .6, .65, .5, 'k'); });
      for (let k = 0; k < 5; k++) o.con('#2a2622', LISO, () => pano(o, -l / 2 + 2 + k * 4.3, .45, -l / 2 + 2.8 + k * 4.3, 1.15, .13)); return;
    }
    if (l > 8) for (const s of [-1, 1]) for (const [y, h] of [[2.5, 2.7], [7, 2.8]]) o.hueco({ t: 'r', x: s * l * .23, y, w: 1.4, h, cel: VEN, prof: -.09, marco: .25, sal: .16, cm: PDR });
  }), P = c.p;
  o.ed(c.z0, () => { o.con(PDR, LISO, () => { o.faja(P, HB, .4, .22); o.cornisa(P, H - 1.1, 1.1, .8); if (!o.lejos && o.q) for (let i = 0; i < P.length; i++) o.lado(P[i], P[(i + 1) % P.length], (_, l) => { for (let x = -l / 2 + .35; x < l / 2 - .2; x += .62) o.caja(x, H - .75, .3, .24, .26, .5, 'bk'); }); o.prisma(P, H, H + .55, false); });
    o.con('#8f8675', LISO, () => o.tapa(P, H + .1)); o.faldones(o.m([[1399.2, 199.8], [1401.6, 193.6], [1431.6, 206.1], [1428.6, 212.4]]), H + .1, 2.5, 3, { vuelo: .1, col: '#6d7a74', capa: CHAPA }); });
  // esculturas de yeso en el retranqueo del patio
  if (!o.lejos) for (const [x, y, h] of [[1427.6, 215.4, 2.1], [1425.6, 215.4, 2.4]]) { const [p] = o.m([[x, y]]); o.ed(c.z0, () => { o.con('#2b211c', LISO, () => o.caja(p[0], 0, p[1], 1.1, 1.8, 1.1)); o.con('#d5d2ca', LISO, () => o.estatua(p[0], 1.8, p[1], h, .4)); }); }
  // ala baja de recepción, revocada y lisa, hacia la calle
  const B = o.m([[1404.2, 189.6], [1408.3, 181], [1429.3, 190.3], [1426.4, 199.2]]).reverse(); o.ed(c.z0, () => { o.con('#b8a78d', LISO, () => { o.prisma(B, -3, 3.7, false); }); o.con('#cbbfa8', LISO, () => o.tapa(B, 3.55)); });
  o.linea([1404.2, 189.6], [1408.3, 181], (_, l) => o.ed(c.z0, () => { o.con('#3b3029', LISO, () => pano(o, -l / 2 + 1.2, 0, -l / 2 + 3.1, 2.5, .03)); }));
}, o => { // pabellón de ladrillo rojizo al otro lado del callejón
  const c = casa(o, 'muba_b', 7.4, '#8a5847', LADRILLO, null, l => {
    o.con('#8d7a66', PIEDRA, () => pano(o, -l / 2, -3, l / 2, 1.3, .1)); if (l < 6) return;
    fila(l, 3.6, x => { o.hueco({ t: 'r', x, y: 2, w: 1.6, h: 3, cel: VEN, prof: -.04, marco: .22, sal: .08, cm: '#7a4a3c' }); o.con('#8fa0ab', LISO, () => pano(o, x - .72, 2.9, x + .72, 4.95, .06)); });
    o.con('#7a4a3c', LISO, () => { for (let x = -l / 2 + .2; x < l / 2; x += .5) o.caja(x, 6.7, .1, .25, .3, .2, 'k'); });
  }); o.ed(c.z0, () => { o.con('#94614d', LISO, () => { o.cornisa(c.p, 6.95, .5, .35); }); o.con('#a0674f', TEJA, () => o.tapa(c.p, 7.42)); o.faldones(o.m([[1389.9, 222.4], [1393.7, 212.3], [1425.8, 225.4], [1421.2, 235.3]]), 7.45, 2.6, 4.4, { vuelo: .3, col: '#a0674f' }); });
}, o => { // pabellón nuevo con portada barroca y cubierta curva de cobre; arco de paso a la calle
  const z = o.cat('muba_c').z0, W = o.m([[1434.9, 230.7], [1443.7, 209.6], [1452.2, 213.1], [1453.6, 226.2], [1448.9, 237]]);
  o.ed(z, () => { o.con(REV, LISO, () => { for (let i = 1; i < W.length; i++) o.lado(W[i], W[(i + 1) % W.length], (_, l) => pano(o, -l / 2, -3, l / 2, 9.4)); }); o.con('#a79a86', LISO, () => o.tapa(W, 9.35)); });
  o.linea([1434.9, 230.7], [1443.7, 209.6], (_, l) => o.ed(z, () => {
    const p = -4.6; o.con(REV, LISO, () => { o.pano([-l / 2, -3, l / 2, 9.4], [{ t: 'r', x: p, y: 0, w: 2.8, h: 4.6, cel: ESCA, prof: .8 }]); o.caja((-l / 2 + 1.6) / 2, 9.4, -2.6, l / 2 + 1.6, 3.2, 5.2, 'b'); });
    // casquete de cobre de sección curva, con dos lucernas
    o.con('#9a5139', CHAPA, () => { const N = o.lejos ? 3 : 8, a = 1.6, b = l / 2; for (let i = 0; i < N; i++) { const f = t => 9.4 + 3.3 * Math.cos(t * PI / 2 * .8) - .9, x0 = a + (b - a) * i / N, x1 = a + (b - a) * (i + 1) / N, y0 = f(i / N), y1 = f((i + 1) / N); o.cara([[x0, 9.3, .03], [x1, 9.3, .03], [x1, y1, .03], [x0, y0, .03]]); o.cara([[x0, y0, .03], [x1, y1, .03], [x1, y1, -8], [x0, y0, -8]]); } });
    if (o.lejos) return; for (const x of [4.2, 8.2]) o.con('#c9c5bd', LISO, () => o.caja(x, 9.5, .3, 1.5, 1.3, .6, ''));
    portada(o, p, 1.4, 4.6); for (const s of [-1, 1]) { o.con('#6f6253', LISO, () => { o.girado(p + s * 4.4, 6.9, 0, PI / 2, 0, 0, () => o.torno([[.95, 0], [.95, .16], [.72, .2], [.68, .08], [0, .1]], { seg: 14, suave: 1 })); }); o.con('#7d6e5c', PIEDRA, () => { o.caja(p + s * 4.4, 3.6, .08, 2.2, 1.3, .16, 'k'); }); o.con('#cfc3ac', LISO, () => pano(o, p + s * 4.4 - .9, 3.8, p + s * 4.4 + .9, 4.7, .18)); }
  }));
  o.linea([1443.7, 209.6], [1433.6, 205.9], (_, l) => o.ed(z, () => {
    const cara_ = r => o.en(0, 0, r ? -1.1 : 0, r ? PI : 0, () => { o.con(REV, LISO, () => { o.pano([-l / 2, -3, l / 2, 9.8], [{ t: 'a', x: 0, y: -3, w: 2.9, h: 8.6, cel: -1, prof: .55 }]); pano(o, -2, 9.8, 2, 12.4); }); if (!o.lejos) portada(o, 0, 1.45, 5.6, 1); });
    cara_(0); cara_(1); o.con(REV, LISO, () => { for (const s of [-1, 1]) { o.cara(s > 0 ? [[2, 9.8, 0], [2, 9.8, -1.1], [2, 12.4, -1.1], [2, 12.4, 0]] : [[-2, 9.8, -1.1], [-2, 9.8, 0], [-2, 12.4, 0], [-2, 12.4, -1.1]]); } });
    o.con('#7b5a45', TEJA, () => { o.caja(0, 12.4, -.55, 4.9, .28, 2.2, ''); for (const s of [-1, 1]) o.caja(s * (l / 4 + 1.1), 9.8, -.55, l / 2 - 2.1, .28, 2.2, ''); }); o.con('#3d2f26', LISO, () => { if (!o.lejos) for (let x = -l / 2 + .4; x < l / 2; x += .8) { const y = Math.abs(x) < 2.3 ? 12.2 : 9.6; o.caja(x, y, -.55, .16, .2, 2.1, ''); } });
  }));
}];
export const MUBA = [zona('muba', 'Museo de Bellas Artes', 1418, 208, 42, PASOS, { foco: '#ffd2a0', fuerza: .18 })];
