// Plaza de Santo Domingo: la Casa Cerdá (blanca, con órdenes gigantes, fondos de ladrillo y templete en la esquina) y la casa roja pegada a ella.
// Alturas sacadas de una foto desde la plaza: 6,5 m de basamento, tres plantas hasta 18,5, dos más hasta 27 y cúpula a 41.
import { PERGOLA } from './lm_pisables.js';
import { desplaza, PI, TAU, LISO, PIEDRA, LADRILLO, CHAPA, VEN, PUE, ESCA, NEGRO } from './lm_obra.js';
import { zona, pano } from './lm_kit.js';
import { casa, fila } from './lm_plano.js';
const { cos, sin } = Math;
const BL = '#d6d1c6', LA = '#94503c', CR = '#cdc2a6', HC = 26.2;
const SC = [[947.4, 277.6], [929.5, 277.7], [926.9, 279.6], [922.6, 300.4], [925.5, 302.4], [941.4, 303.1]], SR = [[947.4, 277.6], [955.2, 277.5], [956.5, 278.9], [956.5, 303.7], [941.4, 303.1]];
/** templete de la esquina: tambor, ocho pares de columnas y cúpula de escamas de cinc con linterna */
function templete(o, x, z) {
  o.en(x, HC, z, 0, () => {
    o.con(BL, LISO, () => { o.torno([[3.1, 0], [3.1, 1.9], [2.85, 2], [2.85, 2.7]], { seg: 20 }); o.torno([[0, 2.72], [2.85, 2.7]].reverse(), { seg: 20, suave: 0 });
      if (o.lejos) o.torno([[1.9, 2.6], [1.9, 6.4]], { seg: 8 }); else for (let k = 0; k < 8; k++) for (const s of [-.13, .13]) { const a = k * PI / 4 + s; o.torno([[.3, 2.7], [.2, 3], [.17, 6], [.28, 6.4]], { x: sin(a) * 2.5, z: cos(a) * 2.5, seg: 6 }); }
      o.torno([[2.2, 6.4], [2.85, 6.4], [2.9, 7], [3.35, 7.15], [3.35, 7.5], [2.8, 7.65]], { seg: 20 }); });
    o.con('#bdc0ba', CHAPA, () => { o.torno([[2.75, 7.6], [2.8, 8.6], [2.55, 9.6], [1.95, 10.5], [1.35, 11], [1.25, 12.6], [1.45, 12.7], [1.35, 12.95], [.6, 13.5], [.35, 14], [.45, 14.3], [.12, 14.7], [.05, 16.4]], { seg: 16, suave: 2 });
      if (!o.lejos) for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4; o.en(sin(a) * 2.62, 0, cos(a) * 2.62, a, () => { o.extru([[-.62, 7.6], [.62, 7.6], [.62, 8.5], [.35, 9], [-.35, 9], [-.62, 8.5]], -.5, .28); o.con('#4a3a30', LISO, () => pano(o, -.36, 7.85, .36, 8.55, .3)); }); } });
    o.con('#6d6860', LISO, () => o.torno([[2.3, 6.38], [0, 6.36]], { seg: 12, suave: 0 }));
  });
}
const PASOS = [o => { // Casa Cerdá
  const c = casa(o, 'cerda', HC, BL, LISO, SC, l => {
    const cor = l < 5, n = cor ? 1 : Math.round(l / 3.55), w = l / n, X = i => -l / 2 + w * (i + .5), bl = i => cor || i === 0 || i === n - 1;
    o.con('#8b877c', PIEDRA, () => pano(o, -l / 2, -3, l / 2, 6.1, .1));
    for (let i = 0; i < n; i++) {
      const x = X(i), b = bl(i), W = b ? Math.min(2.3, w - 1) : 1.25;
      const wt = Math.min(2.4, w - .9), pu = i % 4 === 2; o.hueco({ t: 'r', x, y: .1, w: pu ? 1.7 : wt, h: 2.8, cel: pu ? PUE : ESCA, prof: -.13, marco: .1, sal: .04, cm: '#a5a196' }); if (!pu) o.con('#5d2a2c', LISO, () => o.caja(x, 2.75, .2, wt, .45, .2, 'k'));
      o.hueco({ t: 'a', x, y: 3.55, w: wt, h: 2.35, cel: VEN, prof: -.13, marco: .1, sal: .05, cm: '#a5a196', fr: 0 }); o.con('#2f2d2a', LISO, () => { for (const y of [3.75, 4.35]) o.caja(x, y, .24, wt, .05, .05, ''); if (o.q) for (let k = 0; k < 9; k++) o.caja(x - wt / 2 + wt * (k + .5) / 9, 3.8, .24, .03, .55, .03, 'bkt'); });
      if (!b) o.con(LA, LADRILLO, () => { pano(o, x - w / 2 + .4, 7.6, x + w / 2 - .4, 17.6, .05); pano(o, x - w / 2 + .5, 19.2, x + w / 2 - .5, 25.6, .05); });
      for (const [y, h, a, bal] of [[7.5, 2.4], [10.9, 2.7, 1, .5], [14.6, 2.6, 1, .5], [19.3, 2.2], [22.4, 2.7, 1, .5]]) o.hueco({ t: a && !b || y > 14 && y < 15 ? 'a' : 'r', x, y, w: y > 19 ? Math.min(W, 1.6) : W, h, cel: VEN, prof: -.08, marco: b ? .12 : .26, sal: .14, cm: BL, ...(bal && !b || y > 22 ? { bal: .5 } : {}) });
    }
    o.con(BL, LISO, () => {
      for (let i = cor ? 0 : 0; i <= n; i++) { const x = Math.max(-l / 2 + .35, Math.min(l / 2 - .35, -l / 2 + w * i)); o.pilastra(x, 7.4, .62, 10.2, .26); for (const s of i && i < n && (bl(i) || bl(i - 1)) ? [-.36, .36] : [0]) o.columna(x + s, 18.9, .22, 6.7, .24, { seg: 6 }); }
      o.balaustrada([[-l / 2, .55], [l / 2, .55]], 6.7, { h: .95, cerrado: false, paso: .7, ped: w }); o.balaustrada([[-l / 2, .5], [l / 2, .5]], 18.5, { h: .85, cerrado: false, paso: .7, ped: w });
      for (let i = 0; i <= n; i++) { const x = Math.max(-l / 2 + .2, Math.min(l / 2 - .2, -l / 2 + w * i)); o.caja(x, 5.5, .45, .36, .75, .75, 'k'); o.caja(x, 4.9, .25, .3, .62, .35, 'k'); }
    });
  }), P = c.p;
  o.ed(c.z0, () => {
    o.con(BL, LISO, () => { if (!o.lejos) { o.cornisa(P, 6.1, .6, .85); o.cornisa(P, 17.7, .8, .8); } o.cornisa(P, HC - .8, 1.1, .95); o.prisma(P, HC, HC + 1.25, false); o.prisma(desplaza(P, -.35).reverse(), HC, HC + 1.25, false); if (!o.lejos) o.moldura(P, [[0, HC + 1], [.12, HC + 1], [.12, HC + 1.3], [-.45, HC + 1.3], [-.45, HC + 1]]); });
    o.con('#bdb8ac', LISO, () => o.tapa(P, HC + .1));
    // mirador de tres arcos sobre la calle final del frente a la plaza
    const [a, b] = [[929.5, 277.7], [947.4, 277.6]]; o.linea(a, b, (_, l) => { const x = l / 2 - 2.7; o.con(BL, LISO, () => { o.en(x, HC, -2.4, 0, () => { o.caras(5, (q, w) => o.pano([-w / 2, 0, w / 2, 5], [-1.35, 0, 1.35].map(k => ({ t: 'a', x: k, y: 1.7, w: .95, h: 2.5, cel: NEGRO, prof: .3 })))); o.cornisa([[-2.5, 2.5], [2.5, 2.5], [2.5, -2.5], [-2.5, -2.5]], 4.8, .7, .5); o.con('#bdb8ac', LISO, () => o.caja(0, 5.3, 0, 4.8, .2, 4.8, '')); o.fronton(0, 5.5, 3, 1.1, .5, 'c'); }); }); });
    const t = o.m([[929.9, 281]])[0]; templete(o, t[0], t[1] ?? t.y);
  });
}, o => { // la casa roja: bandas de ladrillo, ventanas apaisadas y dos plantas altas en crema
  const c = casa(o, 'cerda_roja', 27, CR, LISO, SR, l => {
    if (l < 5) { for (let f = 0; f < 6; f++) o.hueco({ t: 'r', x: 0, y: 7 + f * 3.3, w: Math.min(1.1, l * .5), h: 1.8, cel: VEN, prof: -.04, marco: .12, cm: CR }); return; }
    o.con(LA, LADRILLO, () => pano(o, -l / 2 + .2, 6.6, l / 2 - .2, 19.4, .05));
    fila(l, 3.8, (x, w, i) => {
      o.hueco({ t: 'a', x, y: .1, w: 2.7, h: 4.9, cel: i % 2 ? PUE : ESCA, prof: -.02, marco: .3, sal: .12, cm: '#b8ae96' });
      o.con(CR, LISO, () => o.caja(x, 6.4, .14, 2.7, 12.9, .3, 'bk')); for (let f = 0; f < 4; f++) o.hueco({ t: 'r', x, y: 6.9 + f * 3.15, w: 2.5, h: 1.75, cel: VEN, prof: -.32, marco: .08, sal: .05, cm: '#5b2f26' });
      o.hueco({ t: 'r', x, y: 19.9, w: 1.4, h: 2.2, cel: VEN, prof: -.03, marco: .24, sal: .1, cm: LA, bal: .6 }); o.hueco({ t: 'a', x, y: 23.3, w: 1.25, h: 2.2, cel: VEN, prof: -.03, marco: .16, sal: .1, cm: '#dcd3bd', bal: .5 });
    });
    o.con(CR, LISO, () => { o.caja(0, 5.9, .3, l, .6, .6, 'k'); o.caja(0, 19.3, .3, l, .35, .6, 'k'); });
  });
  o.ed(c.z0, () => { o.con(CR, LISO, () => { o.cornisa(c.p, 26.2, .7, .6); o.prisma(c.p, 27, 28.1, false); o.prisma(desplaza(c.p, -.3).reverse(), 27, 28.1, false); }); o.con('#a5705a', LISO, () => o.tapa(c.p, 27.1)); });
}, o => { // pérgola de tubo que rodea el ficus de la plaza: horquillas curvas y cables
  if (o.lejos || !o.suelo) return; const [cx, cy] = PERGOLA.c, R = PERGOLA.R, N = PERGOLA.n, z = o.suelo(cx, cy), [c] = o.m([[cx, cy]]);
  o.en(c[0], z, c[1], 0, () => o.con('#85888a', CHAPA, () => { for (let k = 0; k < N; k++) { const a = k * TAU / N, H = 3.7 + .5 * sin(k * 1.7);
    o.en(sin(a) * R, 0, cos(a) * R, a, () => { for (const x of [-.09, .09]) o.caja(x, -.4, 0, .07, H + .4, .09, 'bk'); let p = [0, H]; for (let j = 1; j <= 5; j++) { const t = j / 5, q = [1.9 * t * t + .3 * t, H + 1.1 * sin(t * 2.2)], d = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(...d); o.girado(0, p[1], p[0], -Math.atan2(d[1], d[0]), 0, 0, () => o.caja(0, -.04, L / 2, .08, .08, L, '')); p = q; } });
    const b = a + TAU / N, H2 = 3.7 + .5 * sin(((k + 1) % N) * 1.7); for (const [r, h] of [[R, .05], [R + .8, .7], [R + 1.5, 1.05]]) o.lado([sin(a) * r, cos(a) * r], [sin(b) * r, cos(b) * r], (_, l) => { o.cara([[-l / 2, H + h, 0], [l / 2, H2 + h, 0], [l / 2, H2 + h + .04, 0], [-l / 2, H + h + .04, 0]]); o.cara([[l / 2, H2 + h, 0], [-l / 2, H + h, 0], [-l / 2, H + h + .04, 0], [l / 2, H2 + h + .04, 0]]); }); } }));
}];
export const DOMINGO = [zona('casa_cerda', 'Casa Cerdá', 940, 290, 26, PASOS, { fuerza: .25 })];
