// Entorno del Santuario de la Fuensanta: casa de ejercicios de ladrillo y mampuesto y muro de la terraza sobre la carretera. Medido en el Catastro y en fotos de calle.
import { MURO_FUENSANTA } from './lm_pisables.js';
import { planta, desplaza, rectp, Obra, LISO, PIEDRA, LADRILLO, VIDRIADA, VEN, MAD, PUE, NEGRO } from './lm_obra.js';
import { zona, pano } from './lm_kit.js';
const { hypot, max, round, floor, sin, cos, PI } = Math;
const LAD = '#94523f', LADO = '#a4604b', PDA = '#857b70', TEJ = '#8a5a45';
const CASA = [[1915.9, -5248.7], [1930.2, -5232.1], [1954.5, -5253.4], [1940.3, -5269.8]], PAT = [[1928.6, -5250.4], [1935.6, -5242.4], [1943.4, -5249.3], [1936.4, -5257.3]];
const CUERPO = [
  o => o.ed(131.2, () => {
    const H = 14.4, P = planta(o.m(CASA)), pat = o.m(PAT);
    for (let i = 0; i < 4; i++) o.lado(P[i], P[(i + 1) % 4], (_, l) => {
      const n = max(4, round(l / 4.6)), w = (l - 1.2) / n, X = Array.from({ length: n }, (_, k) => -l / 2 + .6 + w * (k + .5));
      if (o.lejos) { o.con(LAD, LISO, () => pano(o, -l / 2, -3, l / 2, H)); o.con('#4a3d36', LISO, () => { for (const y of [4.9, 8.6, 12]) pano(o, -l / 2 + 1.4, y, l / 2 - 1.4, y + 1.1, .12); }); return; }
      const hs = X.flatMap((x, k) => [{ t: 'r', x, y: 1.5, w: 1.3, h: 1.7, reja: 1, tono: [.5, .45, .42] }, { t: 'r', x, y: k % 2 ? 4.9 : 4.6, w: 1.35, h: k % 2 ? 1.9 : 2.4, bal: k % 2 ? 0 : 1 }, { t: 'r', x, y: 8.7, w: 1.35, h: 1.8, bal: k % 3 === 1 ? 1 : 0 }, { t: 'r', x, y: 12.05, w: 1.9, h: 1.05, tono: [.5, .42, .38] }].map(h => ({ cel: VEN, marco: .16, cm: LADO, sal: .07, prof: .32, ...h })));
      o.con(LAD, LADRILLO, () => o.pano([-l / 2, -3, l / 2, H], hs));
      // cajones de mampuesto entre machones y verdugadas de ladrillo
      o.con(PDA, PIEDRA, () => { for (let k = 0; k <= n; k++) { const x = -l / 2 + .6 + w * k, a = k ? x - w / 2 + 1.05 : x + .45, b = k < n ? x + w / 2 - 1.05 : x - .45; if (b - a < .5) continue; for (const [y0, y1] of [[1.7, 3.5], [4.9, 7], [8.5, 10.6], [11.5, 13]]) o.caja((a + b) / 2, y0, .03, b - a, y1 - y0, .06, 'bk'); } });
      o.con('#8d8982', PIEDRA, () => o.caja(0, -3, .08, l + .16, 4.1, .2, 'bk')); o.con(LADO, LISO, () => { for (const y of [4, 7.6, 11]) o.caja(0, y, .06, l, .3, .16, 'bk'); });
    });
    o.con(LADO, LISO, () => o.cornisa(P, H - .5, .5, .4)); o.faldones(P, H, .5, 1.1, { vuelo: .55, col: TEJ, tapa: false });
    // azotea en anillo y claustro con faldón de teja
    const D = desplaza(P, -1), I = planta(desplaza(planta(pat), 2)); o.con('#d8c9ab', LISO, () => o.tapa(D, H + .45, [I.slice().reverse()]));
    const J = planta(pat); o.con(TEJ, LISO, () => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; o.cara([[I[i][0], H + .4, I[i][1]], [J[i][0], H - 1.1, J[i][1]], [J[j][0], H - 1.1, J[j][1]], [I[j][0], H + .4, I[j][1]]].reverse()); } });
    if (o.lejos) return; const R = J.slice().reverse(); for (let i = 0; i < 4; i++) o.lado(R[i], R[(i + 1) % 4], (_, l) => o.con(LAD, LADRILLO, () => o.pano([-l / 2, 0, l / 2, H - 1.1], [.6, 5, 9.2].flatMap((y, f) => [-.33, 0, .33].map(k => ({ t: 'a', x: l * k, y, w: 1.5, h: f ? 2.6 : 3.2, cel: f ? VEN : PUE, marco: .15, cm: LADO, prof: .3 })))))); o.con('#a08e78', LISO, () => o.tapa(J, .1));
  }),
  o => { // ábside y capilla de ladrillo de la cabecera, hacia la carretera
    const P = o.m([[1921.6, -5287.6], [1926, -5282.7], [1929.4, -5283.6], [1931.6, -5280.6], [1930.3, -5277.6], [1934.4, -5273.2], [1929.5, -5268.8], [1916.9, -5283.6]]), H = 9.6;
    o.ed(132.9, () => { const Q = planta(P).map(p => p); o.lados(desplaza(Q, .12), (_, l) => { if (o.lejos) { o.con(LAD, LISO, () => pano(o, -l / 2, -3, l / 2, H)); return; }
      const hs = l > 3 && l < 5.6 ? [{ t: 'o', x: 0, y: 5.9, w: 1.5, h: 2.1, cel: MAD, marco: .28, cm: LADO, sal: .07, prof: .3 }] : l >= 5.6 && l < 12 ? [{ t: 'r', x: 0, y: 5, w: 1.1, h: 2, cel: VEN, marco: .2, cm: LADO, prof: .3 }] : []; o.con(LAD, LADRILLO, () => o.pano([-l / 2, -3, l / 2, H], hs));
      if (l > 3) o.con(PDA, PIEDRA, () => { o.caja(0, 7.75, .03, l - 1.7, .8, .06, 'bk'); for (const s of [-1, 1]) if (l > 4) o.caja(s * (l / 2 - .75), 1.6, .03, .55, 5.4, .06, 'bk'); }); o.con('#8d8982', PIEDRA, () => o.caja(0, -3, .06, l, 3.9, .14, 'bk')); });
      o.con(LADO, LISO, () => o.cornisa(desplaza(Q, .12), H - .5, .5, .4)); o.faldones(desplaza(Q, .12), H, 1, 1.5, { vuelo: .5, col: TEJ }); });
  },
];
// Muro de contención ataludado: [x, y, cota de coronación, cota de la acera]
const ROCALLA = [o => {
  const L = MURO_FUENSANTA.map(([x, y, a, b]) => { const [p] = o.m([[x, y]]); return { p, a, b }; }), n = L.map((q, i) => { const a = L[max(0, i - 1)].p, b = L[Math.min(L.length - 1, i + 1)].p, dx = b[0] - a[0], dz = b[1] - a[1], l = hypot(dx, dz); return [-dz / l, dx / l]; }), pt = (i, d, y) => [L[i].p[0] - n[i][0] * d, y, L[i].p[1] - n[i][1] * d];
  const s = L[0].p[0] - n[0][0] * 5 > L[0].p[0] ? -1 : 1, q = (i, d, y) => pt(i, d * s, y); const quad = (a, b, c, d) => o.cara(s > 0 ? [a, b, c, d] : [a, b, c, d]);
  for (let i = 0; i + 1 < L.length; i++) { const A = L[i], B = L[i + 1], ta = (A.a - A.b) * .28, tb = (B.a - B.b) * .28; o.con('#80543f', PIEDRA, () => quad(q(i + 1, 0, B.b - 1.5), q(i, 0, A.b - 1.5), q(i, ta, A.a), q(i + 1, tb, B.a))); o.con('#b7a588', LISO, () => quad(q(i + 1, tb, B.a), q(i, ta, A.a), q(i, ta + 6, A.a - .1), q(i + 1, tb + 6, B.a - .1)));
    if (o.lejos) continue; o.con('#8f6a54', LISO, () => { const a = q(i, ta + .2, A.a), b = q(i + 1, tb + .2, B.a), l = hypot(b[0] - a[0], b[2] - a[2]), m = floor(l / 1.6); for (let k = 0; k <= m; k++) { const t = k / m; o.con('#3e4a48', LISO, () => o.caja(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - .1, a[2] + (b[2] - a[2]) * t, .05, 1.15, .05, 'b')); } }); }
}];
const op = { foco: '#ffc98a', fuerza: .2 };
// ---- frente del Santuario: dos torres encaladas con chapitel, frontón entre ellas y portada barroca. Medido ajustando la cámara de una foto sobre la planta del Catastro ----
const CAL = '#e7decb', PORT = '#a99b87', TORRE = 7, LT = 6.2, FT = 5.8, HC = 15.3;
const barro = (o, P, a, b) => { let s = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } o.extru(s < 0 ? P.slice().reverse() : P, a, b, { detras: true }); };
const anillo = (o, x, y, z, r, g, col) => o.con(col, LISO, () => o.girado(x, y, z, PI / 2, 0, 0, () => o.torno([[r + g, 0], [r + g, .1], [r + g * .5, .17], [r, .08], [r, 0]], { seg: o.q ? 24 : 12 })));
const esfera = (o, x, y, z, r) => { const D = (R, dz, col) => o.con(col, LISO, () => o.girado(x, y, z + dz, PI / 2, 0, 0, () => o.torno([[R, 0], [0, .005]], { seg: 24, suave: 0 }))); D(r, .04, '#5d7486'); D(r * .7, .07, '#dfe3e2');
  o.con('#20262b', LISO, () => { for (let i = 0; i < 12; i++) { const a = i * PI / 6; o.girado(x + r * .84 * sin(a), y + r * .84 * cos(a), z + .09, 0, 0, -a, () => o.caja(0, -r * .1, 0, r * .07, r * .2, .02, '')); } for (const [a, l] of [[-1.1, .62], [-.35, .42]]) o.girado(x, y, z + .1, 0, 0, -a, () => o.caja(0, 0, 0, r * .07, r * l, .02, '')); }); };
/** torre de 6,2 m: cuerpo liso, campanario con antepecho, frontoncillos curvos, tejado vidriado, pedestal blanco y aguja de pizarra */
function torreFuensanta(o, s) {
  o.en(s * TORRE, 0, -FT / 2 + .06, 0, () => {
    const w1 = 5, y1 = HC + .55;
    o.con(CAL, LISO, () => o.caras(LT, (_, w, i) => {
      const V = i === 0 ? [[0, 6.6, 1, 1.9], [0, 3, 1, 1.9]] : (i === 3 && s < 0) || (i === 1 && s > 0) ? [[0, 9.5, 1.05, 2], [0, 6.4, 1.05, 2]] : [], H = V.map(([x, y, w, h]) => ({ t: 'r', x, y, w, h, cel: MAD, prof: .3, marco: .06, cm: '#5b4a3c', reja: 1 }));
      o.pano([-w / 2, -3, w / 2, HC], H);
      if (i === 0 || H.length) { anillo(o, 0, 13.1, 0, .82, .3, CAL); if (s < 0) esfera(o, 0, 13.1, .02, .82); }
    }, FT));
    o.con('#a59c8c', PIEDRA, () => o.caras(LT + .12, (_, w) => o.caja(0, -3, -.06, w, 4.9, .14, 'bk'), FT + .12));
    o.con(CAL, LISO, () => {
      o.cornisa(rectp(-LT / 2, -FT / 2, LT / 2, FT / 2), HC, .55, .42); o.tapa(rectp(-LT / 2, -FT / 2, LT / 2, FT / 2), y1);
      o.caras(w1, (_, w) => {
        const a = { t: 'a', x: 0, y: y1 + 1.15, w: 1.35, h: 2.55, cel: NEGRO, prof: .7, marco: .2, sal: .1, cm: CAL }; o.pano([-w / 2, y1, w / 2, 21.6], [a]);
        o.caja(0, y1, .1, w, .22, .3, 'b'); if (!o.lejos) o.balaustrada([[-1.35, .2], [1.35, .2]], y1 + .1, { h: 1.05, cerrado: false, ped: 2.7 });
        for (const e of [-1, 1]) { o.caja(e * (w / 2 - .5), y1, .14, 1.15, 1.15, .3, 'bk'); o.pilastra(e * (w / 2 - .42), y1 + 1.15, .72, 3.9, .18); o.pilastra(e * 1.05, y1 + 1.15, .4, 2, .12, 0); }
        o.caja(0, 21, .1, w, .3, .2, 'k'); o.caja(0, 20.1, .1, .5, .9, .22, 'k'); // clave
        const G = []; for (let k = 0; k <= 10; k++) { const t = -1 + k / 5; G.push([t * (w / 2 + .15), 22.05 + 1.25 * Math.pow(cos(t * PI / 2), .8)]); } // frontoncillo curvo
        barro(o, [[-w / 2 - .15, 21.9], [w / 2 + .15, 21.9], ...G.slice().reverse()], -.5, .1); for (let k = 0; k < 10; k++) { const p = G[k], q = G[k + 1]; barro(o, [p, q, [q[0], q[1] + .26], [p[0], p[1] + .26]], -.5, .36); } anillo(o, 0, 22.45, .1, .26, .13, CAL);
      });
      o.cornisa(rectp(-w1 / 2, -w1 / 2, w1 / 2, w1 / 2), 21.5, .5, .5);
      if (!o.lejos) for (const a of [-1, 1]) for (const b of [-1, 1]) o.jarron(a * 2.6, 22, b * 2.6, 1.5);
    });
    if (!o.lejos) o.con('#4a3a2c', LISO, () => { for (let i = 0; i < 4; i++) o.en(0, 0, 0, i * PI / 2, () => { o.torno([[.5, 17.55], [.42, 17.9], [.3, 18.35], [.12, 18.55], [0, 18.6]], { z: 2.05, seg: 9 }); o.caja(0, 18.55, 2.05, 1.05, .5, .22, ''); }); });
    o.con('#6d6146', VIDRIADA, () => { o.tronco(0, 22, 0, 5.1, 5.1, 3.4, 3.4, 1.5); o.tronco(0, 23.5, 0, 3.4, 3.4, 2, 2, 1.9); });
    o.con(CAL, LISO, () => { o.caja(0, 25.2, 0, 2.1, .4, 2.1, ''); o.caja(0, 25.6, 0, 1.45, 1.9, 1.45, ''); o.caja(0, 27.3, 0, 1.75, .3, 1.75, ''); o.tronco(0, 27.6, 0, 1.45, 1.45, .95, .95, .7); });
    o.con('#4b4f55', VIDRIADA, () => o.torno([[.72, 28.2], [.62, 28.5], [.28, 31.1], [.2, 31.3], [.42, 31.6], [.42, 31.85], [.2, 32.2], [0, 32.8]], { seg: 8, suave: 0 }));
    o.con('#2b2b2b', LISO, () => { if (s < 0) o.caja(-.95, 26, .6, .07, 9.4, .07, ''); else { o.caja(-.95, 26, .6, .07, 8.6, .07, ''); o.cruz(0, 32.7, 0, 1.3, .06); } });
  });
}
/** portada de piedra: pilastras cajeadas, arco, escudo entre ángeles, ático con hornacina, volutas e imágenes, y frontón partido */
function portadaFuensanta(o) {
  o.con(PORT, PIEDRA, () => { for (const s of [-1, 1]) { o.caja(s * 3.05, -.3, .3, 2.15, 1.4, .7, 'bk'); o.caja(s * 3.05, 1.1, .2, 1.9, 4.6, .4, 'bk'); o.caja(s * 3.05, 5.7, .25, 2.1, 1.1, .5, 'k'); } });
  o.con(PORT, LISO, () => {
    for (const s of [-1, 1]) {
      for (const [x, w, z] of [[2.45, .62, .42], [3.4, .78, .5], [3.95, .3, .3]]) { o.en(0, 0, z - .15, 0, () => o.pilastra(s * x, .95, w, 4.75, .22)); }
      o.cornisa([[s * 3.05 - 1.1, .5], [s * 3.05 + 1.1, .5]], 6.55, .5, .42, false); o.caja(s * 3.05, 6.75, .3, 2.7, .3, .9, '');
      o.caja(s * 3.05, 7.05, .3, 1.5, .95, .7, 'b'); o.estatua(s * 2.95, 8, .35, 2.35); o.caja(s * 3.95, 7.05, .25, .55, .7, .5, 'b'); o.pinaculo(s * 3.95, 7.7, .25, .4, 1);
      const V = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * PI / 2; V.push([s * (1.15 + 1.15 * (1 - sin(a))), 8.25 + 2.4 * (1 - cos(a))]); } barro(o, [[s * 1.1, 8], ...V, [s * 1.1, 10.7]], 0, .3); // aletón
      o.girado(s * 1.95, 8.55, .3, PI / 2, 0, 0, () => o.torno([[.5, 0], [.5, .12], [.36, .12], [.34, .02], [.2, .02], [.18, .16], [0, .2]], { seg: 14 })); // voluta
      o.pilastra(s * 1.05, 8, .42, 3.2, .34); o.caja(s * 1.05, 11.2, .25, .62, .4, .6, 'k');
      barro(o, [[s * 1.55, 11.65], [s * .3, 12.55], [s * .3, 12.25], [s * .5, 11.65]], 0, .55); barro(o, [[s * 1.62, 11.6], [s * .3, 12.5], [s * .3, 12.72], [s * 1.62, 11.82]], 0, .7); o.torno([[0, 12.05], [.2, 12.15], [.22, 12.35], [0, 12.55]], { x: s * 1.05, z: .3, seg: 8 });
      o.en(0, 0, 0, 0, () => o.girado(s * 1.45, 5.15, .38, 0, 0, s * .5, () => o.estatua(0, -.6, 0, 1.45))); // ángeles
    }
    o.caja(0, 6.35, .22, 4.1, .5, .44, 'k'); o.caja(0, 6.85, .3, 4.2, .2, .62, ''); o.caja(0, 7.05, .16, 3.4, .95, .32, 'k'); o.escudo(0, 4.95, .32, 1.7);
    o.caja(0, 11.2, .16, 2.4, .45, .36, 'k'); o.hueco({ t: 'a', x: 0, y: 8.45, w: 1.2, h: 2.4, cel: -1, prof: 0, marco: .16, sal: .22, cm: PORT }); o.estatua(0, 8.6, .18, 1.75); o.caja(0, 8.1, .3, 1.5, .35, .5, '');
    o.caja(0, 12.35, .3, .5, .5, .4, ''); o.cruz(0, 12.8, .3, 1, .13);
  });
  o.con('#a39581', LISO, () => { const D = { t: 'a', x: 0, y: .02, w: 2.6, h: 4.75 }; o.extru([[-3, -.3], [3, -.3], [3, 7], [-3, 7]], 0, .08, { agujeros: [Obra.contorno(D)] }); });
  o.hueco({ t: 'a', x: 0, y: .02, w: 2.6, h: 4.75, cel: -1, prof: 0, marco: .42, sal: .34, cm: PORT }); o.con('#2f4a48', LISO, () => { pano(o, -1.3, .02, 1.3, 3.5, .03); }); o.hueco({ t: 'a', x: 0, y: .02, w: 2.6, h: 4.75, cel: PUE, prof: -.04, marco: 0, tono: [.42, .78, .82] });
}
export function frenteFuensanta(o) {
  for (const s of [-1, 1]) torreFuensanta(o, s);
  const w = TORRE - LT / 2, ojos = [-1, 1].map(s => ({ t: 'o', x: s * 2.57, y: 11.05, w: .9, h: .9, cel: NEGRO, prof: .3, marco: .1, sal: .04, cm: PORT }));
  o.en(0, 0, .06, 0, () => {
    o.con(CAL, LISO, () => { o.extru([[-w, -3], [w, -3], [w, 14.4], [0, 16.4], [-w, 14.4]], -1, 0, { detras: true, agujeros: ojos.map(h => Obra.contorno(h)) }); for (const h of ojos) o.hueco(h); });
    o.con('#8d7f6a', LISO, () => { o.caja(0, 13.6, .16, 11.6, .34, .4, 'k'); for (const s of [-1, 1]) barro(o, [[s * 5.95, 13.9], [0, 16.35], [0, 16.8], [s * 5.95, 14.3]], -.4, .42); }); anillo(o, 0, 14.95, .02, .5, .2, CAL);
    o.con(CAL, LISO, () => barro(o, [[-5.6, 13.9], [5.6, 13.9], [0, 16.4]], -.3, .03));
    if (o.lejos) { o.con(PORT, LISO, () => { o.caja(0, 0, .25, 8, 7, .5, 'bk'); o.caja(0, 7, .2, 2.8, 5.4, .4, 'bk'); }); o.con('#2f4a48', LISO, () => pano(o, -1.3, 0, 1.3, 4.5, .55)); } else portadaFuensanta(o);
    o.con('#2b2b2b', LISO, () => o.cruz(0, 16.7, -.2, 2.3, .1));
  });
}
/** chapitel de la media naranja: sin linterna, sólo una aguja */
export const agujaCupula = (o, y, z) => o.con('#4b4f55', LISO, () => { o.torno([[.7, y - .15], [.4, y + .3], [.28, y + 1], [.16, y + 3], [.3, y + 3.3], [0, y + 3.7]], { z, seg: 8 }); o.cruz(0, y + 3.6, z, 1.5, .07); });
export const FUENSANTA = [zona('casa_fuensanta', 'Casa de ejercicios de la Fuensanta', 1935, -5251, 26, CUERPO, op), zona('muro_fuensanta', 'Muro de la terraza de la Fuensanta', 1962, -5205, 30, ROCALLA, op)];
