// Plaza de San Agustín: iglesia de San Andrés (fachada de sillería con espadaña y campanario metálico) y Museo Salzillo
// (casa blanca con dos portadas, rotonda de la iglesia de Jesús y fachada rescatada del palacio Riquelme). Medidas tomadas de fotos de calle y ortofoto.
import { C, desplaza, planta, PI, TAU, LISO, PIEDRA, LADRILLO, TEJA, CHAPA, VIDRIADA, VEN, GOT, MAD, PUE, PUEV, ESCA, NEGRO } from './lm_obra.js';
import { zona, pano } from './lm_kit.js';
const { cos, sin } = Math;
const PI_ = '#c8a680', PC = '#cdb08a', MARMOL = '#8f4f40', BLA = '#dfe0dc', ZOC = '#c4b698', TJ = '#94826b', HIE = '#23262a', LADC = '#a77f66';
/** frontón curvo partido o triangular sobre dos ménsulas */
const front = (o, x, y, w, t, col = PC) => o.con(col, LISO, () => { o.caja(x, y, .22, w, .22, .44, ''); o.fronton(x, y + .22, w, w * .3, .42, t); });
const reja = (o, x, y, w, h) => { o.hueco({ t: 'r', x, y, w, h, cel: VEN, prof: -.03, marco: 0 }); if (o.q) o.con(HIE, LISO, () => { for (let k = 0; k <= 6; k++) o.caja(x - w / 2 - .08 + (w + .16) * k / 6, y - .12, .26, .035, h + .24, .035, 'bt'); for (const q of [.12, .5, .88]) o.caja(x, y + h * q, .26, w + .2, .05, .04, ''); }); };
const colPar = (o, x, y, h, r, col, sep = .75, z = .55) => { for (const s of [-1, 1]) o.columna(x + s * sep / 2, y, z, h, r, { seg: 8, colF: C(col) }); };
const SA = [o => { // San Andrés
  const z = 42.7, W = 26.5, H = 16; o.linea([168.9, 147], [162.7, 172.8], () => o.ed(z, () => {
    o.con(PI_, PIEDRA, () => { pano(o, -W / 2, -3, W / 2, H); o.caja(0, -3, -.1, 11.4, H + 3, .9, 'b'); o.caja(0, H - .2, -1, W, 1.3, 2, 'b'); });
    o.con(LADC, LADRILLO, () => { for (const s of [-1, 1]) o.caja(s * (W / 2 - 3), -3, -4.05, 6, H + 2.4, 8, 'bk'); o.caja(-.6, 0, -24, 13.4, 14.2, 47, 'bt'); });
    o.en(-.6, 0, 0, PI / 2, () => o.dosAguas(.6, -6.7, 48, 6.7, 14.2, 17.4, { vuelo: .5, col: TJ, colH: LADC, capaH: LADRILLO }));
    o.con(TJ, TEJA, () => { for (const s of [-1, 1]) o.cara([[s * W / 2 - (s > 0 ? 6 : 0), H - .6, -.4], [s * W / 2 + (s > 0 ? 0 : 6), H - .6, -.4], [s * W / 2 + (s > 0 ? 0 : 6), H - 1.6, -8], [s * W / 2 - (s > 0 ? 6 : 0), H - 1.6, -8]]); });
    // media naranja de teja sobre tambor, a los pies del todo
    o.en(-1, 0, -46, 0, () => { o.con(LADC, LADRILLO, () => o.caja(0, 0, 0, 17, 14.6, 17, 'b')); o.con('#b59c70', TEJA, () => o.torno([[8.1, 14.5], [8.1, 15.4], [7.4, 17.6], [5.4, 19.8], [2.6, 21.2], [.9, 21.5]], { seg: o.lejos ? 10 : 20 })); o.con(PC, LISO, () => o.torno([[.9, 21.3], [.9, 23], [0, 24]], { seg: 8 })); });
    // espadaña con hornacina, volutas y pináculos
    o.con(PI_, PIEDRA, () => { o.extru([[-6.4, H + 1], [6.4, H + 1], [4.4, H + 1.5], [3, H + 2.8], [2.4, H + 4.2], [2.4, H + 6.2], [-2.4, H + 6.2], [-2.4, H + 4.2], [-3, H + 2.8], [-4.4, H + 1.5]], -1, .3, { detras: true, agujeros: [] }); });
    front(o, 0, H + 6, 5.6, 't'); o.con('#2f2a22', LISO, () => o.cruz(0, H + 7.8, 0, 1.9, .1));
    if (o.lejos) { o.con('#4a3a30', LISO, () => { for (const x of [-9, -3.7, 3.7, 9]) pano(o, x - .7, 7.2, x + .7, 10.4, .46); pano(o, -1.3, 0, 1.3, 5, .46); }); return; }
    o.con(PC, LISO, () => {
      for (const s of [-1, 1]) { o.cornisa(s > 0 ? [[5.8, 0], [W / 2, 0]] : [[-W / 2, 0], [-5.8, 0]], H - 1.3, 1.2, .8, false); o.pinaculo(s * 5.2, H + 1.1, -.3, 2, .8); o.caja(s * (W / 2 + 5.7) / 2, 6.5, .06, W / 2 - 5.7, .3, .14, 'k'); }
      o.cornisa([[-5.8, .35], [5.8, .35]], H - 1.3, 1.2, .8, false); o.caja(0, -1, .1, W, 2.1, .16, 'bk'); o.caja(0, -1, .42, 11.4, 2.1, .16, 'bk');
      for (const s of [-1, 1]) o.pilastra(s * 1.95, H + 2, .4, 4, .5, 0); o.escudo(0, H + 3, .3, 2.2);
      o.girado(0, 13, .37, PI / 2, 0, 0, () => o.torno([[1.35, 0], [1.35, .25], [1.02, .3], [.95, .02]], { seg: 18, suave: 1 }));
    });
    o.en(0, 0, .36, 0, () => {
      o.hueco({ t: 'o', x: 0, y: 12.1, w: 1.8, cel: GOT, prof: -.02 }); o.hueco({ t: 'r', x: 0, y: .1, w: 2.5, h: 4.9, cel: MAD, prof: -.09, marco: .35, sal: .3, cm: PC });
      for (const s of [-1, 1]) { o.con(PC, LISO, () => { o.caja(s * 2.45, 0, .55, 1.7, 1.1, 1.1, 'b'); o.caja(s * 2.45, 5.9, .55, 1.8, .9, 1.15, ''); o.caja(s * 2.45, 6.75, .6, 2.1, .25, 1.35, ''); }); colPar(o, s * 2.45, 1.1, 4.8, .2, MARMOL); }
      o.con(PC, LISO, () => { o.caja(0, 5.9, .3, 3.4, .8, .6, ''); o.escudo(0, 6.3, .5, 1.5); });
      // hornacina
      o.hueco({ t: 'a', x: 0, y: 7.9, w: 1.3, h: 2.5, cel: NEGRO, prof: -.05, marco: .25, sal: .2, cm: PC }); o.con('#d8c8aa', LISO, () => o.estatua(0, 7.95, .35, 1.8)); for (const s of [-1, 1]) o.columna(s * 1.25, 7.5, .3, 3, .16, { seg: 8, colF: C(MARMOL) }); front(o, 0, 10.6, 3.4, 'c');
      for (const s of [-1, 1]) { o.hueco({ t: 'r', x: s * 3.9, y: 7.1, w: 1.35, h: 2.9, cel: MAD, prof: -.05, marco: .28, sal: .18, cm: PC, bal: .8 }); front(o, s * 3.9, 10.35, 2.4, 't'); }
    });
    for (const s of [-1, 1]) { o.hueco({ t: 'a', x: s * 9.2, y: 7.1, w: 1.35, h: 3.3, cel: MAD, prof: -.05, marco: .24, sal: .16, cm: PC, bal: .8 }); front(o, s * 9.2, 10.75, 2.2, 'c'); o.hueco({ t: 'r', x: s * 8.2, y: .1, w: 1.1, h: 2.5, cel: PUE, prof: -.17, marco: .14, sal: .2, cm: PC }); o.hueco({ t: 'r', x: s * 8.2, y: 3.4, w: .8, h: 1.1, cel: NEGRO, prof: -.03, marco: .12, cm: PC }); }
    // campanario de tubo negro sobre la cubierta
    o.en(5, H - 1, -11, 0, () => { o.con(HIE, LISO, () => { for (const a of [-1.8, 1.8]) for (const b of [-1.8, 1.8]) o.caja(a, 0, b, .2, 5.4, .2, 'b'); for (const y of [2.4, 5.3]) for (const s of [-1.8, 1.8]) { o.caja(0, y, s, 3.8, .2, .2, ''); o.caja(s, y, 0, .2, .2, 3.8, ''); } for (const a of [-1, 1]) for (const b of [-1, 1]) o.girado(a * .9, 7.4, b * .9, -b * .41, 0, a * .41, () => o.caja(0, -2.2, 0, .18, 4.4, .18, 'bt')); }); o.con('#6d6a4c', LISO, () => { for (const s of [-1, 1]) o.torno([[.55, 3], [.4, 3.5], [.28, 4], [0, 4.1]], { x: s * .8, seg: 8, suave: 2 }); }); });
  }));
}];
const MU = [o => { // casa blanca del museo e iglesia de Jesús
  const z = 42.7, H = 8.2, P = planta(o.m([[126.8, 202.4], [155.9, 209.4], [162.7, 172.8], [153.7, 170.8], [137.2, 167.8], [135.5, 183.7], [128.6, 188.7]])), alero = (x, y, h) => o.con(HIE, LISO, () => { o.girado(x, y - .4, .55, .72, 0, 0, () => o.caja(0, -1.1, 0, .05, 1.1, .05, '')); });
  o.ed(z, () => {
    o.con(BLA, LISO, () => o.prisma(P, -3, H, false)); o.con(ZOC, PIEDRA, () => { o.prisma(desplaza(P, .08), -3, 1.55, false); }); o.con(ZOC, LISO, () => o.faja(P, 1.5, .16, .16)); o.faldones(P, H, 1.3, 5, { vuelo: .75, col: TJ, tapa: false }); o.con(TJ, TEJA, () => o.tapa(desplaza(P, -5), H + 1.3));
  });
  // costado a la plaza
  o.linea([162.7, 172.8], [155.9, 209.4], (_, L) => o.ed(z, () => {
    const E = L / 2; if (o.lejos) { o.con('#b39a72', LISO, () => { pano(o, E - 12.4, 0, E - 7, 6.6, .3); pano(o, E - 28.6, 0, E - 22.6, 7.5, .3); }); return; }
    for (let x = -E + 1.2; x < E; x += 1.9) alero(x, H);
    for (const x of [35.2, 17.4, 14.6, 6.4]) if (x !== 14.6) reja(o, E - x, 1.75, 1.35, 3); for (const x of [35.2, 17.4, 14.8, 6.4]) reja(o, E - x, 5.9, 1.15, 1.6); o.con(PC, LISO, () => { for (const x of [33.4, 19.4, 15.6]) o.caja(E - x, 4, .04, .9, 1, .08, 'k'); });
    for (const [x, c] of [[1.9, '#5a4038'], [4.1, '#2b2a33']]) { o.con(c, LISO, () => o.caja(E - x, 2.6, .25, 1.85, 5, .05, '')); o.con('#b98a3e', LISO, () => o.caja(E - x, 2.6, .29, 1.85, .55, .03, 'k')); }
    // portada del museo, con balcón
    o.en(E - 9.7, 0, .05, 0, () => {
      o.con(PI_, PIEDRA, () => { o.caja(0, 0, .2, 5.4, 5.3, .4, 'bk'); }); o.con(PC, LISO, () => { for (const s of [-1, 1]) { o.caja(s * 2.05, 0, .65, 1.35, 1.2, 1.3, 'b'); o.caja(s * 2.05, 4.75, .7, 1.5, .8, 1.35, ''); } o.caja(0, 4.75, .35, 5.4, .8, .7, ''); o.caja(0, 5.5, .75, 5.9, .3, 1.6, ''); });
      for (const s of [-1, 1]) colPar(o, s * 2.05, 1.2, 3.55, .19, PI_, .62, .75); o.hueco({ t: 'r', x: 0, y: .1, w: 2, h: 3.9, cel: PUEV, prof: -.42, marco: .25, sal: .5, cm: PC }); o.texto('MUSEO SALZILLO', 0, 5, .72, .34, { font: '600 100px Georgia, serif', col: '#6b5538', luz: .2, ancho: 2.6 });
      o.hueco({ t: 'r', x: 0, y: 5.85, w: 1.3, h: 2, cel: PUEV, prof: -.05, marco: .1, cm: PC }); for (const [a, b] of [[[-2.85, .1], [-2.85, 1.45]], [[-2.85, 1.45], [2.85, 1.45]], [[2.85, 1.45], [2.85, .1]]]) o.lado(a, b, (_, l) => o.enrejado(-l / 2, 5.8, l / 2, 6.85, 0, '#23262a'));
    });
    // portada de la iglesia de Jesús, con ático y frontón curvo
    o.en(E - 25.6, 0, .05, 0, () => {
      o.con(PI_, PIEDRA, () => { o.caja(0, 0, .25, 6, 5.6, .5, 'bk'); o.caja(0, 6.3, .2, 2.9, 3.7, .6, 'b'); }); o.hueco({ t: 'a', x: 0, y: .1, w: 2.3, h: 4.6, cel: MAD, prof: -.52, marco: .3, sal: .6, cm: PC, clave: 1 });
      for (const s of [-1, 1]) { o.con(PC, LISO, () => { o.caja(s * 2.25, 0, .75, 1.6, 1.2, 1.5, 'b'); o.caja(s * 2.25, 5.3, .8, 1.75, .85, 1.5, ''); o.extru((s > 0 ? [[1.35, 6.2], [3.2, 6.2], [2.9, 6.95], [2.2, 7.45], [1.35, 7.6]] : [[-3.2, 6.2], [-1.35, 6.2], [-1.35, 7.6], [-2.2, 7.45], [-2.9, 6.95]]), .1, 1.3, { detras: true }); o.pilastra(s * 1.15, 6.5, .35, 3, .75); }); colPar(o, s * 2.25, 1.2, 4.1, .21, PI_, .72, .85); }
      o.con(PC, LISO, () => { o.caja(0, 5.3, .45, 6, .85, .9, ''); o.pinaculo(-1.6, 7.4, .5, 1.5, .4); o.pinaculo(1.6, 7.4, .5, 1.5, .4); }); o.hueco({ t: 'a', x: 0, y: 7, w: 1.1, h: 2, cel: NEGRO, prof: -.52, marco: .18, sal: .6, cm: PC }); o.con('#d8c8aa', LISO, () => o.estatua(0, 7.05, .72, 1.5)); front(o, 0, 9.7, 3.3, 'c'); o.con(HIE, LISO, () => o.cruz(0, 10.9, .3, 1, .07));
    });
  }));
  // rotonda: tambor blanco, cubierta cónica de teja vidriada y linterna
  const [c] = o.m([[148.5, 179.4]]), g = o.lejos ? 10 : 28; o.con(BLA, LISO, () => o.torno([[7.7, z + 7], [7.7, z + 13], [8, z + 13.1], [8, z + 13.4]], { x: c[0], z: c[1], seg: g }));
  o.con('#8d959b', VIDRIADA, () => o.torno([[8.1, z + 13.35], [5.6, z + 15.4], [3, z + 17], [1, z + 17.9]], { x: c[0], z: c[1], seg: g })); o.con('#7b8085', LISO, () => o.torno([[1, z + 17.7], [1, z + 19.4], [.4, z + 20.2], [0, z + 20.5]], { x: c[0], z: c[1], seg: 10 }));
  if (!o.lejos) o.con('#c9ccca', LISO, () => { for (let k = 0; k < 14; k++) { const a = k * TAU / 14; o.en(c[0], z, c[1], a, () => o.girado(0, 15.7, 4.55, .565, 0, 0, () => o.caja(0, 0, 0, .3, .1, 8.4, ''))); } });
  // cuerpo moderno de lucernarios
  const Q = planta(o.m([[139.5, 189.5], [153.4, 192.6], [150.6, 205.5], [137.2, 202.6]])); o.con('#d3d1cc', LISO, () => { o.prisma(Q, z + 7, z + 12.6, false); }); o.con('#bdbcb8', LISO, () => o.tapa(Q, z + 12.6));
  if (!o.lejos) o.ed(z, () => o.lados(Q, (q, l) => { const n = Math.round(l / 1.15); o.con('#6f7577', LISO, () => pano(o, -l / 2 + .8, 9.6, l / 2 - .8, 11.8, .02)); o.con('#c9c8c4', LISO, () => { for (let k = 0; k <= n; k++) o.caja(-l / 2 + .8 + (l - 1.6) * k / n, 9.6, .12, .16, 2.2, .3, 'bt'); }); }));
}, o => { // frente norte: fachada del palacio Riquelme entre la casa blanca y el cuerpo aplacado
  const z = 42.7, B = 13.2, R = planta(o.m([[146.2, 207.05], [127.2, 202.5], [128.9, 195.5], [147.9, 200]]));
  o.ed(z, () => { o.con(BLA, LISO, () => o.prisma(R, -3, B, false)); o.faldones(R, B, .9, 3, { vuelo: .6, col: TJ }); });
  o.linea([146.2, 207.05], [127.2, 202.5], (_, L) => o.ed(z, () => {
    const c = -.6; o.con(PI_, PIEDRA, () => pano(o, -L / 2 + 2.2, -3, L / 2, B - .1, .12)); o.con('#1f1d20', LISO, () => o.caja(-L / 2 + 1, 2.6, .2, 1.3, 8.2, .06, '')); if (o.lejos) return;
    o.con(PC, LISO, () => o.cornisa([[-L / 2, 0], [L / 2, 0]], B - .6, .5, .5, false));
    o.hueco({ t: 'r', x: c, y: .1, w: 2.4, h: 4.2, cel: MAD, prof: -.16, marco: .4, sal: .3, cm: PC });
    for (const s of [-1, 1]) { o.con(PC, LISO, () => { o.caja(c + s * 2.4, 0, .5, 1, 1, .9, 'b'); o.caja(c + s * 2.4, 4.9, .55, 1.2, .8, 1, ''); o.en(c + s * 2.4, 0, .6, 0, () => { for (let k = 0; k < 13; k++) o.en(0, 1 + k * .3, 0, k * .42, () => o.tronco(.07, 0, 0, .5, .42, .5, .42, .32)); }); o.estatua(c + s * 2.4, 5.7, .55, 2.9); }); o.hueco({ t: 'r', x: c + s * 6.4, y: 2.4, w: 1.3, h: 2.6, cel: VEN, prof: -.16, marco: .3, sal: .28, cm: PC, reja: 1 }); front(o, c + s * 6.4, 5.4, 2.4, 't'); for (const k of [-.45, .45]) o.hueco({ t: 'a', x: c + s * 6.4 + k, y: 7.6, w: .62, h: 2.7, cel: VEN, prof: -.14, marco: .14, sal: .24, cm: PC }); front(o, c + s * 6.4, 10.8, 2.3, 't'); o.con(PC, LISO, () => o.caja(c + s * 6.4, 7.2, .3, 2.2, .3, .5, '')); }
    o.con(PC, LISO, () => { o.caja(c, 4.9, .4, 6, .8, .75, ''); o.escudo(c, 5.6, .35, 1.7); o.caja(c, 7.3, .5, 3.4, .3, .9, ''); for (const s of [-1, 1]) o.pilastra(c + s * 1.5, 7.5, .35, 3.6, .4); o.caja(c, 11.1, .4, 3.8, .4, .7, ''); o.escudo(c, 11.3, .3, 1.3); o.escudo(L / 2 - .9, 8, .15, 2.1); }); for (const k of [-.55, .55]) o.hueco({ t: 'a', x: c + k, y: 7.6, w: .8, h: 3.2, cel: VEN, prof: -.14, marco: .14, sal: .26, cm: PC });
  }));
  o.linea([155.9, 209.4], [146.2, 207.05], (_, L) => { if (!o.lejos) o.ed(z, () => { reja(o, -L / 2 + 5, 1.75, 1.6, 2.9); reja(o, -L / 2 + 4.4, 5.8, 1.5, 1.5); reja(o, -L / 2 + 8.2, 5.8, 1.2, 1.5); o.con('#7c6238', LISO, () => 0); o.texto('MUSEO SALZILLO', .4, 4.1, .1, .5, { font: '600 100px Georgia, serif', col: '#7c6238', luz: .3, ancho: 4.6 }); for (let x = -L / 2 + 1; x < L / 2; x += 1.9) o.con(HIE, LISO, () => o.girado(x, 7.8, .55, .72, 0, 0, () => o.caja(0, -1.1, 0, .05, 1.1, .05, ''))); }); });
  // cuerpo aplacado en piedra, con ventana corrida bajo el alero
  const T = planta(o.m([[127.2, 202.5], [113.2, 199.2], [115.4, 189.6], [129.4, 193]])); o.ed(z, () => { o.con('#c9b591', PIEDRA, () => o.prisma(T, -3, 6.2, false)); o.con('#6c6257', LISO, () => o.tapa(T, 6.2)); o.lados(T, (q, l) => { if (!o.lejos) o.cortina(-l / 2 + .3, 6.2, l / 2 - .3, 7.7, -.25, Math.max(2, Math.round(l / 2.4)), 1, ESCA, .15); else o.con('#6f665c', LISO, () => pano(o, -l / 2, 6.2, l / 2, 7.7, -.25)); }); o.con('#5e564d', LISO, () => { const A = desplaza(T, .8); o.prisma(A, 7.7, 8.05, true); o.tapa(A, 7.7, [], true); }); });
  if (!o.lejos) o.linea([127.2, 202.5], [113.2, 199.2], (_, L) => o.ed(z, () => { o.con('#5b4632', LISO, () => o.en(1.6, 4.6, .05, 0, () => { for (let k = 0; k < 16; k++) { const a = k * TAU / 16; o.girado(sin(a) * .62, cos(a) * .62, 0, 0, 0, -a, () => o.caja(0, -.12, 0, .1, .3, .08, 'k')); } o.girado(0, 0, 0, PI / 2, 0, 0, () => o.torno([[.5, 0], [.5, .08], [0, .09]], { seg: 14 })); })); o.texto('MUSEO SALZILLO', 1.6, 3, .08, .5, { font: '600 100px Georgia, serif', col: '#5b4632', luz: .3, ancho: 4.6 }); }));
}];
export const SALZILLO = [zona('san_andres', 'Iglesia de San Andrés', 146, 157, 34, SA, { foco: '#ffd2a0', fuerza: .3 }), zona('museo_salzillo', 'Museo Salzillo', 142, 189, 36, MU, { foco: '#ffe2bd', fuerza: .2 })];
