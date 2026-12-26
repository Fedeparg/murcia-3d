// Catedral de Murcia por el norte: torre, portada de las Cadenas y muros de la girola. Alturas y ejes medidos sobre dos panorámicas
// tomadas en la plaza de la Cruz y al pie de la torre (cuerpos de 15 + 15,3 + 14,1 m) y una vista lejana desde el río para el remate.
// Marco de la catedral: x hacia la cabecera, z hacia Apóstoles.
import { C, osc, Obra, planta, desplaza, regular, arcoPts, rectp, PI, LISO, PIEDRA, PERS, NEGRO, RELOJ, PUE, CANC } from './lm_obra.js';
const { sin, cos, abs } = Math;

export const T1 = '#aa9178', T1C = '#ab9881', T2 = '#c2ac90', T2C = '#c9b69c', T3 = '#d0c1a8', T3C = '#d8ccb7', OSC = '#5d5044';
/** medallón redondo sobre el paño */
const medallon = (o, x, y, z, r) => { o.girado(x, y, z, PI / 2, 0, 0, () => o.torno([[r, 0], [r, .16], [r * .8, .2], [r * .72, .08], [r * .5, .08], [r * .3, .24], [0, .28]], { seg: o.q ? 12 : 8 })); };
/** planta de un cuerpo con las esquinas resaltadas: medio lado h, resalto s desde x = a hasta la esquina */
const resalto = (h, s, a) => { const P = []; for (let i = 0; i < 4; i++) { const g = i * PI / 2; for (const [x, z] of [[-h - s, h + s], [-a, h + s], [-a, h], [a, h], [a, h + s]]) P.push([x * cos(g) + z * sin(g), -x * sin(g) + z * cos(g)]); } return planta(P); };
/** relieve de grutescos: rombos y tondos en fila dentro de una pilastra */
const grutesco = (o, x, y0, y1, z, w) => { if (!o.q) return; const n = Math.round((y1 - y0) / 1.05); for (let i = 0; i < n; i++) { const y = y0 + (y1 - y0) * (i + .5) / n, a = w * (i % 2 ? .3 : .42), b = i % 2 ? .3 : .44; o.extru([[x - a, y], [x, y - b], [x + a, y], [x, y + b]], z, z + .07); } };

/** fondo en sombra de las dos hornacinas de cada cara */
const trasera = (o, y0, y1) => o.con('#83705b', LISO, () => { for (const s of [-1, 1]) o.cara([[s * 6.62 - .7, y0, -.44], [s * 6.62 + .7, y0, -.44], [s * 6.62 + .7, y1, -.44], [s * 6.62 - .7, y1, -.44]]); });

/** Torre-campanario (origen en el centro de la base): 18 m de lado, terraza a 44,4 m y veleta a 98. */
export function torreCatedral(o) {
  const h1 = 9, h2 = 8.8, h3 = 8.6, XP = [5.2, 8.1];
  // ── primer cuerpo: pilastras de grutescos, hornacinas entre ellas y ventana gemela sobre ménsulas ──
  const Z1 = resalto(h1, .5, 4.4);
  o.con(T1, PIEDRA, () => { o.prisma(Z1, -2, 1.2, false); o.moldura(Z1, [[0, 1.05], [.1, 1.15], [.1, 1.35], [0, 1.55], [-.1, 1.7]]); o.tapa(Z1, 1.62);
    o.caras(h1 * 2, (_, w) => {
      const K = [-1, 1].map(s => ({ t: 'a', x: s * .44, y: 5.8, w: .72, h: 3.1, cel: CANC, prof: .6, tono: [.5, .5, .5] })), N = [-1, 1].flatMap(s => [{ t: 'a', x: s * 6.62, y: 5.8, w: 1.15, h: 2.9, cel: -1, prof: .45 }, { t: 'r', x: s * 6.62, y: 9.5, w: 1.15, h: 1.05, cel: CANC, prof: .35, tono: [.5, .5, .5] }]);
      o.pano([-w / 2, 1.6, w / 2, 15], [...K, ...N]); trasera(o, 5.6, 9);
      o.con(T1C, LISO, () => {
        for (const s of [-1, 1]) for (const x of XP) { const p = x > 7 ? 1.5 : 1.1; o.pilastra(s * x, 1.6, p, 10.2, .42); grutesco(o, s * x, 4, 10.4, .42, p); medallon(o, s * x, 3.2, .4, .36); }
        for (const s of [-1, 1]) { // hornacina: columnillas, repisa con medallón, ventanuco y cornisillas
          const x = s * 6.62; for (const d of [-.62, .62]) o.columna(x + d, 5.8, .22, 2.7, .11, { seg: 6 }); o.caja(x, 5.45, .25, 1.7, .32, .5, ''); o.caja(x, 9, .2, 1.6, .28, .42, ''); o.caja(x, 10.6, .14, 1.6, .2, .3, ''); medallon(o, x, 4.9, .04, .42); for (const d of [-.55, .55]) o.caja(x + d, 4.5, .12, .2, .95, .24, 'k'); o.caja(x, 4.3, .1, 1.5, .18, .2, ''); }
        // ventana: columnas sobre balcón de ménsulas, entablamento y medallón colgado
        for (const s of [-1, 1]) { o.columna(s * 1.42, 5.8, .34, 3.7, .2, { seg: 8 }); o.pilastra(s * 1.42, 5.8, .5, 3.7, .12); o.torno([[.34, 5.45], [.3, 5.1], [.16, 4.75], [0, 4.6]], { x: s * 1.42, z: .3, seg: 7 }); }
        o.caja(0, 5.45, .32, 4.1, .35, .66, ''); o.caja(0, 9.5, .3, 3.7, .5, .6, ''); o.cornisa([[-1.85, .05], [-1.85, .55], [1.85, .55], [1.85, .05]], 9.95, .5, .35, false); medallon(o, 0, 4.85, .04, .62); o.columna(0, 5.8, -.12, 2.3, .07, { seg: 6 }); o.extru([...arcoPts(0, 8.6, 1.02, .75, 0, PI, 10), ...arcoPts(0, 8.6, .82, .58, PI, 0, 10)], 0, .2);
        o.caja(0, 4.05, .06, 8.2, .16, .14, 'k');
        // friso de roleos entre arquitrabe y cornisa
        o.caja(0, 11.75, .1, 8.8, .3, .2, 'k'); if (o.q) for (let i = 0; i < 15; i++) { const x = -4 + i * .572; medallon(o, x, 12.62, 0, .26); }
        for (const s of [-1, 1]) for (const x of XP) { o.caja(s * x, 11.8, .22, x > 7 ? 1.75 : 1.3, 1.5, .5, 'k'); medallon(o, s * x, 12.6, .46, .36); }
      });
    });
    const c1 = resalto(h1, .5, 4.35); o.con(T1C, LISO, () => o.cornisa(c1, 13.2, 1.75, .95)); o.tapa(c1, 14.95);
    // chorreras oscuras bajo la cornisa: la piedra está ennegrecida ahí
    o.con(OSC, LISO, () => o.caras(h1 * 2, () => { for (const s of [-1, 1]) o.caja(s * 5.92, 1.6, .02, .3, 11.6, .06, 'k'); }));
  });
  // ── segundo cuerpo: pilastras lisas sobre pedestales de volutas, ventana con frontón y figuras ──
  o.con(T2, PIEDRA, () => {
    o.caras(h2 * 2, (_, w) => {
      const K = [-1, 1].map(s => ({ t: 'a', x: s * .5, y: 15.3, w: .8, h: 2.75, cel: NEGRO, prof: .6 })), N = [-1, 1].flatMap(s => [{ t: 'a', x: s * 6.62, y: 20, w: 1.15, h: 2.9, cel: -1, prof: .4 }, { t: 'r', x: s * 6.62, y: 24.3, w: .8, h: .9, cel: NEGRO, prof: .3 }]);
      o.pano([-w / 2, 14.9, w / 2, 30], [...K, ...N]); trasera(o, 19.8, 23.2);
      o.con(T2C, LISO, () => {
        for (const s of [-1, 1]) for (const x of XP) { const p = x > 7 ? 1.4 : 1.15; o.pilastra(s * x, 17.3, p, 9.1, .36); o.caja(s * x, 14.9, .3, p + .35, 2, .62, 'k'); o.caja(s * x, 16.8, .34, p + .6, .3, .74, ''); medallon(o, s * x, 15.9, .6, .5); }
        for (const s of [-1, 1]) { const x = s * 6.62; for (const d of [-.62, .62]) o.columna(x + d, 20, .2, 2.7, .1, { seg: 6 }); o.caja(x, 19.6, .24, 1.75, .36, .5, ''); o.torno([[.5, 19.6], [.38, 19.2], [.14, 18.8], [0, 18.6]], { x, z: .16, seg: 8 }); o.caja(x, 23.2, .18, 1.75, .3, .4, ''); o.extru(Obra.contorno({ t: 'r', x, y: 24.3, w: .8, h: .9 }, .25), 0, .2, { agujeros: [Obra.contorno({ t: 'r', x, y: 24.3, w: .8, h: .9 })] }); o.estatua(x, 20.1, -.05, 2.1, 0, { brazo: 0 }); }
        for (const s of [-1, 1]) { o.columna(s * 1.45, 15.3, .34, 3.5, .22, { seg: 8 }); o.pilastra(s * 1.45, 15.3, .55, 3.5, .12); o.caja(s * 1.45, 14.9, .34, .75, .45, .7, 'k'); o.estatua(s * 2.35, 17.7, .2, 1.5, s * .4); o.estatua(s * 2.1, 19.5, .3, 1.5, s * .5); o.torno([[.42, 17.7], [.3, 17.3], [0, 17]], { x: s * 2.35, z: .16, seg: 6 }); }
        o.columna(0, 15.3, -.1, 2.1, .09, { seg: 6 }); o.caja(0, 18.75, .3, 3.9, .55, .62, ''); o.fronton(0, 19.35, 3.9, 1, .5, 't'); o.estatua(0, 20.4, .25, 1.4);
        o.caja(0, 26.7, .08, 8.8, .25, .16, 'k'); for (const s of [-1, 1]) for (const x of XP) o.caja(s * x, 26.4, .2, x > 7 ? 1.7 : 1.35, 1.9, .44, 'k');
      });
    });
    const c2 = resalto(h2, .44, 4.4); o.con(T2C, LISO, () => o.cornisa(c2, 28.2, 1.95, 1.05)); o.tapa(c2, 30.15);
  });
  // ── tercer cuerpo: más claro, recuadros entre pilastras, ventana con remate partido y relojes ──
  o.con(T3, PIEDRA, () => {
    o.caras(h3 * 2, (_, w, i) => {
      o.pano([-w / 2, 30, w / 2, 44.4], [-1, 1].map(s => ({ t: 'a', x: s * .58, y: 31.6, w: .92, h: 3.2, cel: NEGRO, prof: .6 })));
      o.con(T3C, LISO, () => {
        for (const s of [-1, 1]) for (const x of XP) { const p = x > 7 ? 1 : 1.2; o.pilastra(s * x, 31.4, p, 10, .32); o.caja(s * x, 30.1, .26, p + .3, 1.4, .54, 'k'); if (o.q) for (const d of [-.3, .3]) o.caja(s * x + d, 32.6, .36, .14, 7.6, .1, 'k'); }
        for (const s of [-1, 1]) for (const [y, h] of [[32.2, 1.5], [35, 2.6], [38.8, 1.5]]) { const x = s * 6.65, k = { t: 'r', x, y, w: 1, h }; o.extru(Obra.contorno(k, .2), 0, .14, { agujeros: [Obra.contorno(k)] }); }
        for (const s of [-1, 1]) { o.columna(s * 1.6, 31.6, .34, 3.7, .2, { seg: 8 }); o.pilastra(s * 1.6, 31.6, .5, 3.7, .12); o.extru([[s * .7, 36], [s * 2.5, 36], [s * 2.5, 36.35], [s * 1.6, 36.9], [s * .9, 37.6], [s * .7, 37.2]], 0, .5); o.estatua(s * 2.3, 36.3, .3, 1.6, s * .5); o.jarron(s * 1.1, 37.4, .3, 1.1); }
        o.caja(0, 35.4, .3, 4.4, .6, .64, ''); o.columna(0, 31.6, -.1, 2.7, .1, { seg: 6 });
        for (const s of [-1, 1]) for (const x of XP) o.caja(s * x, 41.3, .18, x > 7 ? 1.3 : 1.45, 1.4, .4, 'k');
        if (i !== 1) { const k = { t: 'o', x: 0, y: 39.9, w: 2 }; o.extru(Obra.contorno(k, .3), 0, .34, { agujeros: [Obra.contorno(k)] }); o.escudo(0, 37, .1, 1.5); }
      });
      if (i !== 1) o.vano(Obra.contorno({ t: 'o', x: 0, y: 39.9, w: 2 }), .2, RELOJ);
    });
    const c3 = resalto(h3, .4, 4.4); o.con(T3C, LISO, () => o.cornisa(c3, 42.6, 1.8, 1.05)); o.tapa(c3, 44.4);
    o.con(T3C, LISO, () => { for (let i = 0; i < 4; i++) o.en(0, 0, 0, i * PI / 2, () => o.balaustrada([[-4.6, 8.7], [4.6, 8.7]], 44.4, { h: 1.25, cerrado: false, paso: .55, ped: 3 })); });
    // conjuratorios de las esquinas, abiertos por los cuatro lados, con tejado cóncavo y bola
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) o.en(sx * 6.7, 0, sz * 6.7, 0, () => {
      o.caras(4.3, (_, w) => { o.pano([-w / 2, 44.4, w / 2, 51.8], [{ t: 'a', x: 0, y: 44.9, w: 2, h: 4, cel: NEGRO, prof: .55, marco: .2, sal: .14, cm: T3C, clave: 1 }]); o.con(T3C, LISO, () => { for (const s of [-1, 1]) o.pilastra(s * 1.72, 44.4, .5, 7, .18); }); });
      const p = rectp(-2.15, -2.15, 2.15, 2.15); o.con(T3C, LISO, () => { o.cornisa(p, 51.4, 1.4, .7); const R = [[2.45, 52.8], [1.75, 54], [1.15, 55.6], [.8, 57.4], [.55, 59.4], [.7, 59.7], [.3, 60]]; for (let k = 0; k < 4; k++) o.tronco(0, R[k][1], 0, R[k][0] * 2, R[k][0] * 2, R[k + 1][0] * 2, R[k + 1][0] * 2, R[k + 1][1] - R[k][1]); o.torno([[.55, 59.4], [.35, 59.9], [.62, 60.6], [.35, 61.3], [.08, 61.8], [0, 62.8]], { seg: 8 }); for (const a of [-1, 1]) for (const b of [-1, 1]) o.jarron(a * 2, 52.8, b * 2, 1.5); });
    });
    // ── cuerpo bajo de la terraza: gran arco y ventanucos ──
    o.caras(11, (_, w) => { o.pano([-w / 2, 44.4, w / 2, 57], [{ t: 'a', x: 0, y: 45, w: 3, h: 8.4, cel: NEGRO, prof: 1, marco: .35, sal: .25, cm: T3C, clave: 1 }, ...[-3.4, 3.4].map(x => ({ t: 'r', x, y: 50.8, w: 1.1, h: 1.2, cel: NEGRO, prof: .4, marco: .2, sal: .14, cm: T3C }))]); o.con(T3C, LISO, () => { for (const x of [-4.9, -2.25, 2.25, 4.9]) o.pilastra(x, 44.4, .7, 11, .25); }); });
    const q0 = rectp(-5.5, -5.5, 5.5, 5.5); o.con(T3C, LISO, () => o.cornisa(q0, 55.4, 1.6, .9)); o.tapa(q0, 57); o.balaustrada(rectp(-5.9, -5.9, 5.9, 5.9), 57, { h: 1, ped: 4, simple: true });
    // ── cuerpo de campanas ──
    const L = 5.7, ch = 1.8, P = planta([[-L + ch, -L], [L - ch, -L], [L, -L + ch], [L, L - ch], [L - ch, L], [-L + ch, L], [-L, L - ch], [-L, -L + ch]]); o.prisma(P, 56.5, 58.2, false);
    o.lados(P, (_, w) => {
      if (w > 4) {
        o.pano([-w / 2, 58.2, w / 2, 71], [{ t: 'a', x: 0, y: 59.6, w: 2.5, h: 9, cel: PERS, marco: .32, sal: .25, prof: .8, cm: T3C, clave: 1 }, ...[-2.7, 2.7].map(x => ({ t: 'a', x, y: 60, w: 1.1, h: 5.4, cel: PERS, marco: .2, sal: .16, prof: .6, cm: T3C }))]);
        o.con(T3C, LISO, () => { for (const x of [-3.6, -1.75, 1.75, 3.6]) o.pilastra(x, 58.2, .5, 11.4, .3); for (const s of [-1, 1]) o.extru(Obra.contorno({ t: 'o', x: s * 2.7, y: 67.4, w: 1 }, .2), 0, .2); });
        o.con('#6b6a4a', LISO, () => o.torno([[.85, 61.6], [.8, 61.8], [.55, 62.6], [.45, 63.4], [.2, 63.7], [0, 63.75]], { seg: 10, z: -.1, suave: 2 })); o.con('#4a3322', LISO, () => o.caja(0, 63.7, -.1, 1.9, .7, .35, ''));
      } else { o.pano([-w / 2, 58.2, w / 2, 71], []); o.con(T3C, LISO, () => { for (const s of [-1, 1]) o.columna(s * .6, 58.2, .3, 12, .4, { seg: 8 }); }); }
    });
    for (let i = 0; i < 4; i++) o.en(0, 0, 0, PI / 4 + i * PI / 2, () => o.en(0, 0, 6.7, -PI / 2, () => o.con(T3C, LISO, () => o.extru([[-.2, 57], [2.2, 57], [2.2, 58.2], [1.5, 59.2], [.8, 61.2], [.45, 65], [-.2, 65.8]], -.4, .4, { detras: true }))));
    o.con(T3C, LISO, () => { o.cornisa(P, 70.6, 1.9, 1.05); o.lados(P, (_, w) => { if (w > 4) o.fronton(0, 72.4, 5, 1.5, .5, 'c'); }); }); o.tapa(P, 72.5); o.balaustrada(desplaza(P, .4), 72.5, { h: 1.1, ped: 4, remate: 1.5, simple: true });
    // ── octógono ──
    const O = regular(8, 4.9, 0, 0, PI / 8); o.prisma(desplaza(O, .3), 72.5, 75, true);
    o.lados(O, (_, w) => { o.pano([-w / 2, 75, w / 2, 83], [{ t: 'a', x: 0, y: 76, w: 1.5, h: 5.2, cel: PERS, marco: .24, sal: .16, prof: .6, cm: T3C, clave: 1 }]); o.con(T3C, LISO, () => { for (const s of [-1, 1]) o.pilastra(s * (w / 2 - .32), 75, .46, 7.2, .22); }); });
    o.con(T3C, LISO, () => { o.cornisa(O, 82.6, 1.5, .85); for (const p of O) o.jarron(p[0], 84.1, p[1], 1.6); }); o.tapa(O, 84.1);
  });
  // ── cúpula de piedra con óculos, nervios y linterna ──
  const cu = (t, e = 0) => [4.4 * cos(t) + e, 85.4 + 6 * sin(t) + e * .6], tm = PI / 2 * .88;
  o.con(T3, PIEDRA, () => { o.torno([[4.5, 84], [4.5, 85.4]], { seg: 24 }); o.torno(Array.from({ length: 11 }, (_, i) => cu(i / 10 * tm)), { seg: 28, suave: 2 }); });
  o.con(T3C, LISO, () => {
    for (let i = 0; i < 8; i++) { const a = PI / 8 + i * PI / 4; for (let k = 0; k < 8; k++) { const Q = (t, s, e) => { const [r, y] = cu(t, e), g = .22; return [r * sin(a) + s * g * cos(a), y, r * cos(a) - s * g * sin(a)]; }, t0 = k / 8 * tm, t1 = (k + 1) / 8 * tm; o.cara([Q(t0, -1, .2), Q(t0, 1, .2), Q(t1, 1, .2), Q(t1, -1, .2)]); o.cara([Q(t0, 1, .2), Q(t0, 1, 0), Q(t1, 1, 0), Q(t1, 1, .2)]); o.cara([Q(t0, -1, 0), Q(t0, -1, .2), Q(t1, -1, .2), Q(t1, -1, 0)]); } }
    for (let i = 0; i < 4; i++) o.en(0, 0, 0, i * PI / 2, () => o.en(0, 0, 4.2, 0, () => { const k = { t: 'a', x: 0, y: 85.5, w: 1.6, h: 2.5 }; o.pano(Obra.contorno(k), [{ t: 'o', x: 0, y: 86.8, w: .9, cel: NEGRO, prof: .3 }]); o.extru(Obra.contorno(k), -2, 0, { frente: false }); o.fronton(0, 87.9, 2, .7, .25, 'c'); }));
    const l = regular(8, 1.25, 0, 0, PI / 8); o.torno([[1.8, 90.7], [1.8, 91.2], [1.35, 91.4]], { seg: 8, suave: 0 }); o.lados(l, (_, w) => o.pano([-w / 2, 91.2, w / 2, 94], [{ t: 'a', x: 0, y: 91.6, w: .55, h: 1.9, cel: NEGRO, prof: .2, n: 4 }])); o.cornisa(l, 93.7, .45, .35); o.torno([[1.3, 94.1], [1.1, 94.7], [.55, 95.2], [.22, 95.5]], { seg: 12, suave: 2 });
  });
  o.con('#2f2a22', LISO, () => { o.torno([[0, 95.4], [.35, 95.75], [0, 96.1]], { seg: 8 }); o.cruz(0, 96, 0, 2.3, .1, .5); o.caja(.5, 96.5, 0, 1, .28, .05, ''); });
}
/** Silueta lejana de la torre, con los mismos cuerpos. */
export function torreLejos(o) {
  const p = (l, a, b, c) => o.con(c, PIEDRA, () => o.caja(0, a, 0, l, b - a, l)), hu = (l, y, w, h, c) => o.con(osc(C(c), .4), LISO, () => o.caras(l, () => o.extru(Obra.contorno({ t: 'a', x: 0, y, w, h, n: 3 }), 0, .1, { lados: false })));
  p(18.6, -2, 13.6, T1); p(20.4, 13.6, 15, T1C); hu(18.6, 5.8, 2, 3.4, T1); p(17.8, 15, 28.6, T2); p(19.8, 28.6, 30.2, T2C); hu(17.8, 15.3, 2, 2.8, T2); p(17.4, 30.2, 43, T3); p(19.2, 43, 45.4, T3C); hu(17.4, 31.6, 2.4, 3.2, T3);
  for (const a of [-1, 1]) for (const b of [-1, 1]) o.con(T3, PIEDRA, () => { o.caja(a * 6.7, 45.4, b * 6.7, 4.3, 6.4, 4.3); o.caja(a * 6.7, 51.8, b * 6.7, 5.4, 1, 5.4); o.tronco(a * 6.7, 52.8, b * 6.7, 4.6, 4.6, 1.6, 1.6, 4.4); o.tronco(a * 6.7, 57.2, b * 6.7, 1.6, 1.6, .3, .3, 5); });
  p(11, 44, 55.6, T3); p(12.8, 55.6, 57, T3C); hu(11, 45, 3, 8.4, T3); o.con(T3, PIEDRA, () => { o.prisma(regular(8, 6.1, 0, 0, PI / 8), 57, 70.8); o.prisma(regular(8, 7.1, 0, 0, PI / 8), 70.8, 73.4); o.prisma(regular(8, 4.9, 0, 0, PI / 8), 73, 82.8); o.prisma(regular(8, 5.7, 0, 0, PI / 8), 82.8, 84.2); o.torno([[4.5, 84.2], [4.3, 87], [2.8, 90], [1.4, 91.2], [1.4, 94], [.6, 95.2], [.1, 95.6], [.1, 98]], { seg: 8 }); });
  o.con(osc(C(T3), .35), LISO, () => { for (let i = 0; i < 4; i++) o.en(0, 0, 0, i * PI / 2, () => { o.en(0, 0, 5.66, 0, () => o.extru(Obra.contorno({ t: 'a', x: 0, y: 59.6, w: 2.5, h: 9, n: 2 }), 0, .1, { lados: false })); o.en(0, 0, 4.55, 0, () => o.extru(Obra.contorno({ t: 'a', x: 0, y: 76, w: 1.5, h: 5.2, n: 2 }), 0, .1, { lados: false })); }); });
}

/** Portada de las Cadenas y brazo norte del crucero. Eje en x = -2,1; el muro bajo va de la torre al museo. */
export function cadenas(o) {
  const M = '#94806a', L = '#a8937a', CR = '#b5a084';
  o.con(M, PIEDRA, () => {
    o.en(1, 0, -29.1, PI, () => { // marco: x hacia poniente
      const E = 3.1, W = 9.2; o.pano([-W, -2, W, 12.2], [{ t: 'a', x: E, y: .1, w: 7.4, h: 9.5, cel: -1, prof: .02 }]);
      // arquivoltas en derrame con estrías alternas y puerta al fondo
      o.con(L, LISO, () => { for (let k = 0; k < 5; k++) { const r = 3.75 - k * .42, z = .16 - k * .34, y = 5.85; o.extru([...arcoPts(E, y, r, r, 0, PI, 16), ...arcoPts(E, y, r - .44, r - .44, PI, 0, 16)], z - .4, z); for (const s of [-1, 1]) o.caja(E + s * (r - .22), 0, z - .2, .44, y, .4, 'bk'); } o.caja(E, 5.6, .1, 8.2, .3, .3, 'k'); });
      o.con('#7c6b58', LISO, () => o.extru([...arcoPts(E, 5.85, 1.75, 1.75, 0, PI, 14)], -1.85, -1.5)); o.con(CR, LISO, () => { o.escudo(E, 6.5, -1.5, .95); for (const s of [-1, 1]) o.estatua(E + s * .95, 6.1, -1.45, .8, 0, { brazo: 0 }); });
      o.con('#8a7762', LISO, () => o.caja(E, 5.5, -1.7, 3.6, .5, .5, '')); o.vano(Obra.contorno({ t: 's', x: E, y: .1, w: 3, h: 5.6 }), -1.75, PUE, [.42, .4, .4]);
      o.con(CR, LISO, () => { for (const s of [-1, 1]) { const x = E + s * 3.75; medallon(o, x, 9.3, .02, .55); o.pilastra(E + s * 4.55, 0, .7, 10.4, .3); } o.faja([[-W, 0], [W, 0]], 5.7, .3, .1, false); o.faja([[-W, 0], [W, 0]], 10.5, .35, .2, false); o.cornisa([[-W, 0], [W, 0]], 11.7, .7, .7, false); o.balaustrada([[-W, .35], [W, .35]], 12.35, { h: .95, cerrado: false, paso: .5, ped: 4 }); o.caja(E, 0, .6, 6, .12, 1.6, 'k'); });
    });
    // cuerpo alto: seis pilastras, tres cuadros en relieve, frontón de curvas con el escudo y cruz
    o.prisma(rectp(-9.2, -29.1, 9.2, -24), 12.2, 12.5);
    o.en(-2.1, 0, -27.1, PI, () => {
      const W = 7; o.pano([-W, 12.2, W, 21.4]); for (const s of [-1, 1]) o.en(s * W, 0, 0, s * PI / 2, () => o.pano(s > 0 ? [0, 12.2, 9, 21.4] : [-9, 12.2, 0, 21.4]));
      o.con(CR, LISO, () => {
        for (const x of [-6.4, -4.9, -2.05, 2.05, 4.9, 6.4]) o.pilastra(x, 13.4, abs(x) > 6 ? 1 : .55, 6.2, abs(x) > 6 ? .5 : .28); for (const x of [-3.5, 0, 3.5]) { const k = { t: 'r', x, y: 14.7, w: 1.5, h: 2.9 }; o.extru(Obra.contorno(k, .22), 0, .16, { agujeros: [Obra.contorno(k)] }); o.estatua(x, 15, .05, 1.7, 0, { brazo: 1 }); o.extru(arcoPts(x, 17.9, .8, .35, 0, PI, 6), 0, .14); }
        o.caja(0, 13, .2, 14.4, .35, .4, 'k'); o.caja(0, 19.6, .16, 14, .3, .3, 'k'); if (o.q) for (let i = 0; i < 20; i++) o.caja(-6.2 + i * .652, 19.95, .12, .3, .45, .22, 'k'); o.cornisa([[-W, -2], [-W, .3], [W, .3], [W, -2]], 20.5, .9, .75, false);
        const a = Array.from({ length: 9 }, (_, i) => { const t = i / 8 * PI / 2; return [2 + 3.6 * (1 - sin(t)), 21.4 + 3.2 * (1 - cos(t)) ** 1]; }), F = [[-5.6, 21.4], [5.6, 21.4], ...a.slice(1), [2, 25.3], [-2, 25.3], ...a.slice(1).reverse().map(p => [-p[0], p[1]])]; o.con(L, LISO, () => o.extru(F, -.9, .1, { detras: true }));
        const k = { t: 'r', x: 0, y: 22.6, w: 2, h: 2.1 }; o.extru(Obra.contorno(k, .2), .1, .24, { agujeros: [Obra.contorno(k)] }); medallon(o, 0, 23.65, .1, .75); o.cornisa([[-2.2, -.9], [-2.2, .15], [2.2, .15], [2.2, -.9]], 25.2, .6, .55, false);
        for (const s of [-1, 1]) { o.extru([[s * .7, 25.8], [s * 2.5, 25.8], [s * 2.6, 26.1], [s * 1.8, 26.5], [s * 1, 26.6], [s * .7, 26.3]], -.5, .3, { detras: true }); o.caja(s * 6.4, 21.4, 0, 1, .8, 1); o.jarron(s * 6.4, 22.2, 0, 2); o.pinaculo(s * 4.9, 21.5, 0, 1.5, .3); }
        o.jarron(0, 25.8, 0, 1.2); o.cruz(0, 27, 0, 2.6, .16);
      });
    });
  });
}

/** Muros de la girola a levante de la torre: lienzo bajo liso con una ojiva y cuerpo alto retranqueado con ojivas pequeñas. */
export function cabeceraNorte(o) {
  const M = '#a08a70', A = '#b39c7e', Q = [[26.4, -17], [31.7, -15.4], [36, -10], [38.8, -11.7], [44, -4.8], [44.3, 9.6]], q = [...Q, [30, 9.6], [24, -4], [24, -17]];
  o.con(M, PIEDRA, () => {
    o.prisma(planta(q), -2, 8.7, false); const r = [[25.5, -16.3], [31.2, -14.6], [35.4, -9.4], [38.6, -10.2], [42.6, -4.4], [42.8, 9.6], [30, 9.6], [24, -4], [24, -16.3]];
    o.con(A, PIEDRA, () => { o.prisma(planta(r), 8.4, 13, true); }); o.con('#c0aa8c', LISO, () => { o.moldura([...Q].reverse(), [[0, 8.4], [.22, 8.5], [.22, 8.75], [-.9, 9.1]], false); o.moldura(r.slice(0, 6).reverse(), [[0, 12.7], [.16, 12.75], [.16, 13], [0, 13.05]], false); o.faja([...Q].reverse(), 4.05, .16, .07, false); });
    for (let i = 0; i < 5; i++) o.lado(Q[i + 1], Q[i], (_, l) => { if (i === 1 || i === 4) o.hueco({ t: 'g', x: i === 1 ? -.9 : 0, y: 4.9, w: 1.25, h: 3, cel: NEGRO, prof: -.03, marco: .16, sal: .06 }); if (i === 3) o.hueco({ t: 'r', x: l / 2 - 1.2, y: 6.2, w: .6, h: 1.3, cel: NEGRO, prof: -.03 }); if (i === 0) { o.hueco({ t: 'r', x: 1.6, y: 3.2, w: .9, h: .8, cel: NEGRO, prof: -.03 }); o.hueco({ t: 'a', x: -.6, y: 0, w: 1.7, h: 2.9, cel: PUE, prof: -.03, marco: .2 }); } });
    for (let i = 0; i < 5; i++) o.lado(r[i + 1], r[i], (_, l) => { for (const x of l > 5 ? [-l / 4, l / 4] : [0]) if (i !== 2) o.hueco({ t: 'g', x, y: 9.4, w: 1.1, h: 1.9, cel: NEGRO, prof: -.03, marco: .14, sal: .05 }); });
    o.con('#cbb799', LISO, () => { for (const [x, z] of [[31.4, -14.9], [43.6, -4.8]]) { o.caja(x, 8.4, z, .75, 5.4, .75); o.cornisa(rectp(x - .38, z - .38, x + .38, z + .38), 13.6, .35, .2); o.torno([[.2, 13.9], [.32, 14.3], [0, 14.7]], { x, z, seg: 8 }); } });
  });
}
