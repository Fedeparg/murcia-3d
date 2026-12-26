// La Alberca y Santo Ángel, segunda tanda: IES Alquibla, colegios El Molinico, Virgen de la Fuensanta y Santo Ángel, escuela infantil La Ermita,
// centro deportivo de Verdolay y cementerio. Plantas, cubiertas y sombras (de ahí salen las alturas): ortofoto a 0,2 m. Los alzados no tienen foto: deducidos.
import { C, osc, azar, planta, desplaza, PI, LISO, LADRILLO, PIEDRA, HORMIGON, CHAPA, TEJA, ALU } from './lm_obra.js';
import { cuerpo, placas, maquinas, entrada, zona } from './lm_kit.js';
const { sin, cos, max, min, round, hypot, atan2, floor } = Math;

export const cierra = P => P.map((a, i) => [...a, ...P[(i + 1) % P.length]]);
/** rectángulo de mapa: centro, lados y giro (radianes, antihorario) */
const rec = (x, y, l, w, t = 0) => [[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]].map(([u, v]) => [x + u * cos(t) - v * sin(t), y + u * sin(t) + v * cos(t)]);
const suelo = (o, P, d) => (o.suelo ? max(...P.map(p => o.suelo(p[0], p[1]))) : d);
/** tejado sobre un rectángulo de mapa: hp, cuánto se mete la limatesa en cada punta (0 = hastial, 1 = a cuatro aguas); vuelo, el alero */
function tejado(o, x, y, l, w, t, z, h, { hp = [1, 1], vuelo = .55, col = '#a87862', capa = TEJA, muro } = {}) {
  const [c] = o.m([[x, y]]); o.en(c[0], z, c[1], t, () => {
    const a = l / 2 + vuelo, b = w / 2 + vuelo, k = h / (w / 2), e = -vuelo * k * .5, q0 = -a + b * hp[0], q1 = a - b * hp[1], N = [[-a, e, -b], [a, e, -b], [a, e, b], [-a, e, b]], R0 = [q0, h, 0], R1 = [q1, h, 0];
    o.con(col, capa, () => { o.cara([N[3], N[2], R1, R0]); o.cara([N[1], N[0], R0, R1]); if (hp[1]) o.cara([N[2], N[1], R1]); if (hp[0]) o.cara([N[0], N[3], R0]); if (!o.lejos) o.caja((q0 + q1) / 2, h - .06, 0, q1 - q0, .16, .3); });
    if (!o.lejos) o.con(osc(C(col), .55), LISO, () => o.cara([[-a, e - .1, -b], [a, e - .1, -b], [a, e - .1, b], [-a, e - .1, b]])); o.con('#d8d0c0', LISO, () => { for (const s of [-1, 1]) o.caja(0, e - .14, s * b, 2 * a, .2, .08, ''); });
    if (muro) o.con(muro, LISO, () => { if (!hp[0]) o.cara([[-l / 2, 0, -w / 2], [-l / 2, 0, w / 2], [-l / 2, h, 0]]); if (!hp[1]) o.cara([[l / 2, 0, w / 2], [l / 2, 0, -w / 2], [l / 2, h, 0]]); });
  });
}
const AULA = { capa: LISO, hf: 3.5, paso: 3.4, p: .7, s: 1, h: 1.55, prof: .2, hoja: 1.15, cel: ALU };

// ── IES Alquibla (1992): tres plantas de ladrillo con teja, biblioteca y salón de actos, y pabellón de chapa blanca ──
const IES = { norte: rec(-190.5, -4437, 15, 39), sur: rec(-187.5, -4473, 53, 18.4, -.02), cruz: rec(-188.2, -4483, 7, 11), ne: rec(-174.8, -4421.5, 17, 16.5), un: rec(-161.8, -4424, 7.6, 15), salon: [[-157.8, -4433], [-157.8, -4412.8], [-151, -4412.6], [-146.8, -4415.4], [-144.2, -4419.6], [-143.8, -4432.4]], anejo: rec(-220.4, -4466.6, 7.6, 26.6, 0), pab: rec(-231.2, -4402.6, 26, 54, .005) };
const IESM = '#b98258';
const ALQUIBLA = [
  o => { const z = suelo(o, IES.norte, 49), e = { ...AULA, muro: IESM, capa: LADRILLO, canto: { h: .28, d: .05, col: '#d8d0c0' } }; cuerpo(o, IES.norte, z, 10.5, e, { peto: .02 }); tejado(o, -190.5, -4437, 39, 15, PI / 2, z + 10.5, 2.9);
    cuerpo(o, IES.sur, z, 10.5, e, { peto: .02 }); tejado(o, -187.5, -4473, 53, 18.4, -.02, z + 10.5, 3.3); cuerpo(o, IES.cruz, z, 10.5, e, { peto: .02 }); tejado(o, -188.2, -4472, 32, 7, PI / 2, z + 10.7, 3.1, { hp: [0, 1], muro: IESM });
    placas(o, planta(o.m([[-206, -4471], [-195.5, -4471], [-195.5, -4478], [-206, -4478]])), z + 12.1, { ang: .02, paso: 1.8, y0: .1 }); },
  o => { const z = suelo(o, IES.ne, 49), e = { ...AULA, muro: IESM, capa: LADRILLO }; cuerpo(o, IES.ne, z, 7.2, e, { cub: '#a87862', peto: .5 }); cuerpo(o, IES.un, z, 3.8, e, { cub: '#a9705a', peto: .4 }); cuerpo(o, IES.salon, z, 6.4, { ...e, paso: 5, p: 2.6, hf: 6.4, s: 2.4, h: 2.2 }, { peto: .02, cub: '#a5674a' }); tejado(o, -151, -4423, 20, 13.4, PI / 2, z + 6.4, 1.9, { muro: IESM, vuelo: .3 });
    if (!o.lejos) { for (const [x, y] of [[-181, -4422], [-176.6, -4422]]) { const [p] = o.m([[x, y]]); o.con('#eceae2', LISO, () => o.caja(p[0], z + 7.2, p[1], 2.4, .7, 2.6)); } o.ed(z, () => o.frente(o.m(IES.sur), [-188, -4482.2], q => entrada(q, 0, { w: 5, h: 3, vuelo: 3.2 }))); o.ed(z, () => o.frente(o.m(IES.ne), [-166.4, -4421], q => entrada(q, 0, { w: 5, h: 2.9, vuelo: 2.4, rot: 'IES ALQUIBLA', hl: .5 }))); }
    cuerpo(o, IES.anejo, z, 10.2, { ...e, muro: '#b9b2a2', capa: HORMIGON, paso: 4.4, p: 2.4 }, { cub: '#aaa294', peto: .5 }); },
  o => { const z = suelo(o, IES.pab, 48.8), e = { muro: '#d9d8d0', capa: CHAPA, hf: 7, paso: 5.4, p: 1.4, s: 4.7, h: 1.5, prof: .12, hoja: 2 }; cuerpo(o, IES.pab, z, 7, e, { peto: .05, cub: '#e8e9e6' }); // dientes de la cubierta: siete lucernarios de lado a lado
    const [c] = o.m([[-231.2, -4402.6]]); o.en(c[0], z + 7, c[1], .005, () => { o.con('#e8e9e6', CHAPA, () => { for (let i = 0; i < 9; i++) { const a = -27 + i * 6, b = a + 5.6; for (const s of [-1, 1]) o.cara(s > 0 ? [[0, 1.1, b], [13, .1, b], [13, .1, a], [0, 1.1, a]] : [[-13, .1, b], [0, 1.1, b], [0, 1.1, a], [-13, .1, a]]); } }); o.con('#8d9296', LISO, () => { for (const s of [-1, 1]) for (const q of [0, 1]) o.cara([[-13, 0, s * 27 - s * .01 * q], [13, 0, s * 27], [0, 1.1, s * 27]]); }); });
    if (!o.lejos) o.con('#7f2f2a', LISO, () => { for (const [a, b] of [[IES.pab[1], IES.pab[2]], [IES.pab[3], IES.pab[0]]]) o.ed(z, () => o.linea(a, b, (q, l) => q.caja(0, 0, .03, l, 1.1, .06, 'bk'))); }); },
];

// ── CEIP El Molinico (1968) y escuela infantil La Ermita ──
const MOL = [[-127, -4600.4], [-127, -4584], [-121.4, -4584], [-121.4, -4578.4], [-115.6, -4575.4], [-99.4, -4575.4], [-97.4, -4580], [-94.6, -4584.6], [-94.2, -4597.4], [-98.4, -4602.4], [-100.2, -4606.2], [-117.4, -4606.2], [-120.6, -4602.4], [-120.6, -4600.4]].reverse(), MOLP = [[-112.4, -4587], [-104.4, -4587], [-104.4, -4596.8], [-112.4, -4596.8]];
const ERM = [[-114.8, -4642.6], [-72, -4638.6], [-61.6, -4638.8], [-61.6, -4652.8], [-66, -4659.8], [-91.2, -4660], [-92, -4655.2], [-99, -4654.8], [-99.4, -4650.2], [-110.8, -4653]].reverse();
const MOLINICO = [
  o => { const z = suelo(o, MOL, 50.2); cuerpo(o, MOL, z, 7, { ...AULA, muro: '#e3d5b8', paso: 3, bajo: { muro: '#d9c7a2' }, canto: { h: .3, d: .12, col: '#a65a3a', f0: 1 } }, { cub: '#c4b9a6', peto: .7, patios: [MOLP] }); maquinas(o, o.m(MOL), z + 7, 3, 4);
    if (!o.lejos) o.ed(z, () => o.frente(o.m(MOL), [-127, -4592], q => entrada(q, 0, { w: 4.4, h: 2.8, vuelo: 2, rot: 'CEIP EL MOLINICO', hl: .42 }))); },
  o => { const z = suelo(o, ERM, 50.8); cuerpo(o, ERM, z, 3.5, { ...AULA, muro: '#e8d9b8', paso: 3.8, p: 1.2, s: .8, h: 1.7 }, { cub: '#c9bea9', peto: .45 }); tejado(o, -75.5, -4652.6, 26, 3.4, .1, z + 3.9, .8, { hp: [0, 0], col: '#7d4a40', vuelo: .25, muro: '#e8d9b8' }); const [t] = o.m([[-76.4, -4642.4]]); o.con('#b4452f', LISO, () => o.caja(t[0], z + 3.5, t[1], 4, 1.9, 4.6)); // cuerpo rojo que asoma sobre la entrada
    if (!o.lejos) o.ed(z, () => o.frente(o.m(ERM), [-112.5, -4648], q => entrada(q, 0, { w: 3.4, h: 2.6, vuelo: 1.6, rot: 'ESCUELA INFANTIL', hl: .34 }))); },
];

// ── CP Virgen de la Fuensanta (1969): una planta en H con cubierta parda de poca pendiente ──
const FT = .155, FUE = { n: rec(-592.6, -5377.6, 37, 10.6, FT), e: rec(-600.6, -5392.6, 7.4, 22, FT), s: rec(-605.6, -5408.8, 55, 12, FT) };
const FUENSANTA = [o => { const e = { ...AULA, muro: '#e6dcc6', hf: 3.7, s: .95, h: 1.6, bajo: { peto: '#b98a5e' } }; for (const [k, x, y, l, w, t] of [['n', -592.6, -5377.6, 37, 10.6, FT], ['s', -605.6, -5408.8, 55, 12, FT], ['e', -600.6, -5392.6, 24, 7.4, FT + PI / 2]]) { const z = suelo(o, FUE[k], 69.6); cuerpo(o, FUE[k], z, 3.7, e, { peto: .02 }); tejado(o, x, y, l, w, t, z + 3.7, k === 'e' ? 1 : 1.35, { hp: k === 'e' ? [0, 0] : [.6, .6], col: '#a5866a' }); }
  if (!o.lejos) { const z = suelo(o, FUE.e, 69.6); o.ed(z, () => o.frente(o.m(FUE.e), [-604.4, -5393], q => entrada(q, 0, { w: 4, h: 2.7, vuelo: 2, rot: 'COLEGIO PÚBLICO', hl: .36 }))); } }];

// ── CEIP Santo Ángel: pista cubierta de chapa blanca y porche de teja ──
const SAP = [[706.4, -4892.4], [752.2, -4880.2], [760.2, -4911], [713.2, -4922.2]].reverse(), SAJ = [[724.6, -4915.4], [768, -4906], [770.4, -4914], [727.4, -4925]];
const SANGEL = [o => { const z = suelo(o, SAP, 54.6), L = 47.6, W = 31, t = .255, [c] = o.m([[733, -4901.4]]); o.en(c[0], z, c[1], t, () => { // pórticos vistos, cerrada a media altura
  o.con('#ebece8', CHAPA, () => { o.cara([[-L / 2, 8, W / 2], [L / 2, 8, W / 2], [L / 2 - 9, 10.6, 0], [-L / 2 + 9, 10.6, 0]]); o.cara([[L / 2, 8, -W / 2], [-L / 2, 8, -W / 2], [-L / 2 + 9, 10.6, 0], [L / 2 - 9, 10.6, 0]]); for (const s of [-1, 1]) o.cara(s > 0 ? [[L / 2, 8, W / 2], [L / 2, 8, -W / 2], [L / 2 - 9, 10.6, 0]] : [[-L / 2, 8, -W / 2], [-L / 2, 8, W / 2], [-L / 2 + 9, 10.6, 0]]); for (const [a, b, l] of [[0, W / 2, L], [PI, W / 2, L], [PI / 2, L / 2, W], [-PI / 2, L / 2, W]]) o.en(0, 0, 0, a, () => { o.cara([[-l / 2, 5.2, b], [l / 2, 5.2, b], [l / 2, 8, b], [-l / 2, 8, b]]); o.cara([[l / 2, 5.2, b - .06], [-l / 2, 5.2, b - .06], [-l / 2, 8, b - .06], [l / 2, 8, b - .06]]); }); o.caja(0, 10.5, 0, 24, .5, 1.6, ''); });
  o.con('#c9ccca', LISO, () => { o.cara([[L / 2, 7.9, W / 2], [-L / 2, 7.9, W / 2], [-L / 2, 7.9, -W / 2], [L / 2, 7.9, -W / 2]].reverse()); }); if (o.lejos) return;
  o.con('#8f979b', LISO, () => { for (const s of [-1, 1]) { for (let i = 0; i <= 8; i++) o.caja(-L / 2 + .2 + (L - .4) * i / 8, -1, s * (W / 2 - .2), .34, 9, .34, 'b'); for (let i = 1; i < 5; i++) o.caja(s * (L / 2 - .2), -1, -W / 2 + W * i / 5, .34, 9, .34, 'b'); } }); o.con('#c98f66', LADRILLO, () => { for (const s of [-1, 1]) o.caja(0, -1, s * (W / 2 - .2), L, 2.2, .2, 'b'); o.caja(-L / 2 + .2, -1, 0, .2, 2.2, W, 'b'); }); });
  const y = suelo(o, SAJ, 55.4); cuerpo(o, SAJ, y, 3.2, { ...AULA, muro: '#c98f66', capa: LADRILLO, paso: 4 }, { peto: .02 }); tejado(o, 747.6, -4915.2, 44.6, 8.4, .235, y + 3.2, 1.5, { hp: [0, 0], col: '#a8805f', muro: '#c98f66' }); }];

// ── centro deportivo de Verdolay: dos naves blancas pegadas y un pabellón redondo entre jardines ──
const VT = .322, VER = { n: rec(580.2, -4788.6, 53.4, 19.6, VT), s: rec(588.4, -4804.4, 53.4, 14, VT) }, VR = [627, -4781.4];
// alzado del pabellón y del local redondo: fotos de calle desde el cruce del nordeste
const VPER = [[-9.8, -1], [9.8, -1], [9.8, 6.1], [-5.6, 9.5], [-7.4, 9.5], [-8.6, 9.1], [-9.2, 8.2]], VDEN = [[-8.9, 0], [9.2, 0], [9.2, 5.7], [-5.8, 9], [-7.2, 9], [-8.1, 8.7], [-8.6, 8]];
const VERDOLAY = [o => { const z = suelo(o, VER.n, 51), [c] = o.m([[580.2, -4788.6]]);
  o.en(c[0], z, c[1], VT + PI / 2, () => { // x al norte, z hacia el frente acristalado
    o.con('#eceeea', LISO, () => { o.extru(VPER, -26.7, 25.6, { frente: false, detras: true }); if (o.lejos) o.extru(VPER, 25.6, 26.7, {}); else o.extru(VPER, 25.6, 26.8, { agujeros: [VDEN] }); }); if (o.lejos) return;
    const alto = x => (x < -5.8 ? 9 - max(0, -7.2 - x) * .55 : 9 - (x + 5.8) * .22); o.con('#7d868a', LISO, () => { for (let k = 0; k < 10; k++) { const a = -8.7 + k * 1.79, b = a + 1.79, ya = alto(a), yb = alto(b); for (let y = 0; y < 8.6; y += 2.9) { const y1 = min(y + 2.9, 9), t = [[a, y], [b, y], [b, min(y1, yb)], [a, min(y1, ya)]]; if (t[2][1] > y + .2 && t[3][1] > y + .2) o.vano(t, 25.75, ALU); } o.caja(a, 0, 25.85, .09, ya, .16, 'b'); } for (const y of [2.9, 5.8]) o.caja(.2, y, 25.85, 17.8, .1, .16, ''); });
    for (const s of [-1]) o.en(9.8, 0, 0, PI / 2, () => { for (let k = 0; k < 9; k++) o.vano([[-24 + k * 5.4, 3.9], [-20.2 + k * 5.4, 3.9], [-20.2 + k * 5.4, 5], [-24 + k * 5.4, 5]], .04, ALU); }); });
  const zs = suelo(o, VER.s, 51), e = { muro: '#dfe1dc', capa: CHAPA, hf: 5.6, paso: 5.3, p: 2.6, s: 3.4, h: 1.3, prof: .12, hoja: 1.3, bajo: 0 }; cuerpo(o, VER.s, zs, 5.6, e, { peto: .02, cub: '#e4e5e1' }); tejado(o, 588.4, -4804.4, 53.4, 14, VT, zs + 5.6, .9, { hp: [0, 0], col: '#e6e7e4', capa: CHAPA, vuelo: .2, muro: '#dfe1dc' });
  if (!o.lejos) o.ed(zs, () => o.frente(o.m(VER.s), [614, -4796], q => entrada(q, 0, { w: 6, h: 3, vuelo: 1.6, rot: 'PISTAS', hl: .4, yr: 3.5 })));
  const [r] = o.m([VR]), y = o.suelo ? o.suelo(...VR) : 51, s = o.lejos ? 10 : 28; o.con('#20272a', LISO, () => o.torno([[6.3, y - 1], [6.3, y + 3]], { x: r[0], z: r[1], seg: s })); o.con('#4f8a45', LISO, () => o.torno([[7.6, y + 2.9], [7.7, y + 3], [7.7, y + 3.9], [7.4, y + 3.95]], { x: r[0], z: r[1], seg: s })); o.con('#a79f90', HORMIGON, () => o.torno([[6.3, y + 2.9], [7.6, y + 2.9]].reverse(), { x: r[0], z: r[1], seg: s })); o.con('#aaa598', HORMIGON, () => o.torno([[7.4, y + 3.95], [7.2, y + 3.7], [0, y + 3.8]], { x: r[0], z: r[1], seg: s })); if (o.lejos) return;
  for (let k = 0; k < 20; k++) { const a = k / 20 * 2 * PI; o.en(r[0] + 6.32 * sin(a), y, r[1] + 6.32 * cos(a), a, () => { o.vano([[-.92, .1], [.92, .1], [.92, 2.85], [-.92, 2.85]], .02, ALU); o.con('#e5e7e3', LISO, () => o.caja(.98, 0, .05, .08, 2.95, .1, 'b')); }); }
  o.en(r[0], y, r[1], 1.05, () => { o.con('#23282a', LISO, () => o.caja(0, 3.1, 7.72, 5, 1, .16, '')); o.texto('CAFETERÍA', 0, 3.6, 7.82, .5, { ancho: 4.4, col: '#e3c33a' }); });
  for (const [a, b] of [[613.5, -4771.5], [619.5, -4768.5], [609, -4777]]) { const [t] = o.m([[a, b]]), h = o.suelo ? o.suelo(a, b) : 51; o.con('#eeece4', LISO, () => { o.torno([[2.1, h + 2.35], [0, h + 3.05]], { x: t[0], z: t[1], seg: 8 }); }); o.con('#5c4a36', LISO, () => { o.torno([[.05, h], [.05, h + 2.9]], { x: t[0], z: t[1], seg: 5 }); o.caja(t[0], h + .7, t[1], 1.1, .05, 1.1, ''); }); } }];

// ── supermercado de la avenida: tres plantas blancas con banda gris, ventanas corridas y aparcamiento arriba (fotos de calle) ──
const SUP = [[-700, -4803], [-694, -4840], [-652, -4834], [-658, -4796]];
const SUPER = [o => { const H = 10.6, z = suelo(o, SUP, 57); cuerpo(o, SUP, z, H, { muro: '#e4e3dd', capa: LISO, ciego: true, hf: 3.5 }, { peto: 1, cub: '#a87064' }); if (o.lejos) return;
  const banda = (q, l) => { q.con('#565b60', LISO, () => q.caja(0, 3.3, .02, l + .06, 1.35, .08, 'k')); }, tira = (q, a, b, y0, y1) => { const n = max(1, round((b - a) / 1.6)); for (let i = 0; i < n; i++) q.vano([[a + (b - a) * i / n, y0], [a + (b - a) * (i + 1) / n, y0], [a + (b - a) * (i + 1) / n, y1], [a + (b - a) * i / n, y1]], .05, ALU); q.con('#4a4f54', LISO, () => { for (const y of [y0 - .06, y1]) q.caja((a + b) / 2, y, .05, b - a + .12, .07, .12, 'k'); }); };
  o.ed(z, () => { const P = o.m(SUP);
    o.frente(P, [-679, -4799.5], (q, l) => { banda(q, l); tira(q, l / 2 - 9, l / 2 - 1.6, 7.6, 8.5); tira(q, l / 2 - 16, l / 2 - 11, 7.6, 8.5); tira(q, l / 2 - 25, l / 2 - 18, 7.6, 8.5); tira(q, l / 2 - 10, l / 2 - 8.9, 5.1, 6); tira(q, -l / 2 + 3, l / 2 - 16, .5, 2.7); q.en(l / 2 - 5.6, 0, 0, 0, () => entrada(q, 0, { w: 7.4, h: 3.1, vuelo: 0 })); q.con('#a5322e', LISO, () => q.caja(l / 2 - 8, H + .55, -.05, 15, .35, .3, '')); q.con('#6d7276', LISO, () => { for (let i = 0; i < 5; i++) q.caja(l / 2 - 14 + i * 3, H + .5, -.5, .08, 2.1, .08, ''); }); q.texto('SUPERMERCADO', l / 2 - 8, H + 1.75, .1, 1.5, { ancho: 14.5, col: '#26355f' }); });
    o.frente(P, [-697, -4821], (q, l) => { banda(q, l); tira(q, -l / 2 + 1.6, -l / 2 + 8, 7.6, 8.5); tira(q, -2, 6, 7.6, 8.5); q.con('#3d4348', LISO, () => { q.caja(l / 2 - 8, 0, .03, 6, 3.1, .08, 'bk'); q.caja(0, 0, .03, 3, 2.6, .08, 'bk'); }); });
    o.frente(P, [-655, -4815], (q, l) => { banda(q, l); tira(q, -8, 2, 7.6, 8.5); }); o.frente(P, [-673, -4837], (q, l) => { banda(q, l); q.con('#3d4348', LISO, () => { for (const x of [-12, -4, 6]) q.caja(x, 0, .03, 3.4, 3, .08, 'bk'); }); }); });
  for (const [x, y, l, w] of [[-684, -4818.5, 10.5, 14], [-669.5, -4816.5, 10, 14.5], [-660, -4803, 8, 5]]) { const [c] = o.m([[x, y]]); o.en(c[0], z + H - .3, c[1], .16, () => o.con('#dcdfdd', CHAPA, () => o.caja(0, 0, 0, l, 1.9, w, 'b'))); } }];

// ── cementerio: tumbas en hileras al noroeste, calles de panteones, nichos al sur y tapia blanca con cipreses ──
const CT = .178, CO = [-512.4, -5645.6], CU = 172.3, CV = 113, cem = (u, v) => [CO[0] + u * cos(CT) + v * sin(CT) * .84, CO[1] + u * sin(CT) - v * cos(CT)];
const TEJ = ['#b8764f', '#a8654a', '#c08a62', '#9a9488', '#8f7b69', '#b06f55'], PAR = ['#d8cbb4', '#c9b79a', '#b9b3a8', '#e2dccf', '#a7a49c', '#b98f73'], MAR = ['#c9c9c6', '#8e9296', '#5a5e63', '#e2e1dc', '#a9a39a', '#70757b'];
/** parcelas [tipo, u, v, giro]: t tumba, p panteón. Siempre las mismas: con su propia semilla */
const PARC = (() => { const r = azar(31), L = [], fila = (u0, u1, v, paso, f) => { for (let u = u0; u < u1; u += paso) if (r() > .07) f(u + paso / 2, v); };
  for (let v = 7; v < 36; v += 4.5) fila(3, 86, v, 1.45, (u, w) => L.push(['t', u, w, 0])); for (const v of [41.5, 52]) fila(4, 92, v, 4.6, (u, w) => L.push([r() < .8 ? 'p' : 't', u, w, v > 45 ? 0 : PI]));
  for (let v = 9; v < 54; v += 5.2) L.push(['p', 90.5, v, -PI / 2]); for (let b = 0; b < 4; b++) { const u = 98 + b * 18; for (let v = 12; v < 54; v += 4.5) (v / 4.5 | 0) % 4 === 3 ? fila(u, u + 14, v, 4.7, (a, w) => L.push(['p', a, w, 0])) : fila(u, u + 14, v, 1.5, (a, w) => L.push(['t', a, w, 0])); }
  fila(90, 168, 4.6, 5, (u, w) => L.push(['p', u, w, 0])); // hilera de la tapia norte
  for (let k = 0; k < 13; k++) { const u = 8 + k * 12.9; for (let v = 62; v < 104; v += 4.7) L.push([k % 3 === 1 ? 't' : 'p', u, v, PI / 2]); for (let v = 60.5; v < 105; v += 1.55) if (r() > .08) L.push(['t', u + 5.2, v, PI / 2]); }
  return L.map(([t, u, v, g]) => [t, ...cem(u, v), g, r(), r(), r()]); })();
const tumba = (o, a, b, c) => { const m = MAR[a * 6 | 0], h = .32 + b * .5; o.con(m, LISO, () => { o.caja(0, -.3, 0, 1.02, h + .3, 2.1, 'b'); o.caja(0, h, -.92, .94, .42 + c * .5, .16, 'b'); if (c > .45) { o.caja(0, h + .4, -.92, .09, .75, .09, 'b'); o.caja(0, h + .82, -.92, .42, .09, .08, 'b'); } }); if (b > .55) o.con(['#b23b3b', '#e0d6d0', '#d9a441', '#a85a8c'][c * 4 | 0], LISO, () => o.caja(0, h, -.55, .4, .3, .25, 'b')); };
const panteon = (o, a, b, c) => { const w = 3.5 + a * .7, h = 2.7 + b * .9; o.con(PAR[c * 6 | 0], b > .6 ? PIEDRA : LISO, () => o.caja(0, -.5, 0, w, h + .5, 3.7, 'bt')); if (a > .3) o.dosAguasZ(w, h, .5 + b * .5, TEJ[(a * 97 | 0) % 6], PAR[c * 6 | 0]); else o.con('#bdb6a8', LISO, () => o.caja(0, h, 0, w + .3, .22, 4)); if (o.lejos) return;
  o.con('#2b2a28', LISO, () => o.cara([[-.5, 0, 1.87], [.5, 0, 1.87], [.5, 2.05, 1.87], [-.5, 2.05, 1.87]])); o.con('#d9d5ca', LISO, () => { for (const s of [-1, 1]) o.caja(s * .62, 0, 1.88, .2, 2.2, .1, 'bk'); o.caja(0, 2.05, 1.88, 1.5, .2, .14, 'k'); }); o.cruz(0, h + (a > .3 ? .5 + b * .5 : .2), 1.6, .7, .08); };
const reparte = k => o => { if (o.lejos && k) return; const n = 5; o.dosAguasZ ??= function (w, h, f, col, muro) { const a = w / 2 + .15; this.con(col, TEJA, () => { this.cara([[a, h, 2], [a, h, -2], [0, h + f, -2], [0, h + f, 2]]); this.cara([[-a, h, -2], [-a, h, 2], [0, h + f, 2], [0, h + f, -2]]); }); this.con(muro, LISO, () => { this.cara([[-w / 2, h, 1.85], [w / 2, h, 1.85], [0, h + f, 1.85]]); this.cara([[w / 2, h, -1.85], [-w / 2, h, -1.85], [0, h + f, -1.85]]); }); };
  PARC.forEach(([t, x, y, g, a, b, c], i) => { if (!o.lejos && i % n !== k || o.lejos && t === 't') return; const [p] = o.m([[x, y]]); o.en(p[0], o.suelo ? o.suelo(x, y) : 87, p[1], CT + g, () => (t === 't' ? tumba : panteon)(o, a, b, c)); }); };
const PUERTA = [[164.2, 0], [170.2, 0]], TAPIA = [[170.2, 0], [CU, 0], [CU, CV], [0, CV], [0, 0], [164.2, 0]].map(([u, v]) => cem(u, v));
const CEMENTERIO = [0, 1, 2, 3, 4].map(reparte).concat([o => {
  const tramo = (a, b, h, d, col) => { const l = hypot(b[0] - a[0], b[1] - a[1]), n = max(1, round(l / 8)); for (let i = 0; i < n; i++) { const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n], q = [a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n], z = o.suelo ? (o.suelo(...p) + o.suelo(...q)) / 2 : 87; o.linea(p, q, (r, m) => { r.con(col, LISO, () => r.caja(0, z - 1.2, 0, m + .02, h + 1.2, d, 'b')); if (!o.lejos) r.con('#b9714d', TEJA, () => r.caja(0, z + h, 0, m + .02, .12, d + .16, '')); }); } };
  for (let i = 0; i + 1 < TAPIA.length; i++) tramo(TAPIA[i], TAPIA[i + 1], 2.4, .3, '#e9e4d8');
  // nichos: bloque corrido de cuatro alturas pegado a la tapia sur, con sus lápidas
  for (let u = 40; u < 168; u += 16) { const a = cem(u + 15.6, CV - 1.6), b = cem(u, CV - 1.6), z = o.suelo ? min(o.suelo(...a), o.suelo(...b)) : 92; o.linea(a, b, (q, l) => { q.en(0, z, 0, 0, () => { q.con('#dcd6c8', LISO, () => { q.caja(0, -1, 0, l, 4.6, 2.6, 'b'); q.caja(0, 3.6, .2, l + .3, .18, 3.2, ''); }); if (q.lejos) return; const r = azar(u | 0); for (let i = 0; i < l / .92 - 1; i++) for (let j = 0; j < 4; j++) q.con(MAR[r() * 6 | 0], LISO, () => q.cara([[-l / 2 + .1 + i * .92, .3 + j * .82, 1.32], [-l / 2 + .92 + i * .92, .3 + j * .82, 1.32], [-l / 2 + .92 + i * .92, 1.02 + j * .82, 1.32], [-l / 2 + .1 + i * .92, 1.02 + j * .82, 1.32]])); }); }); }
  if (o.lejos) return; // portada: dos machones, dintel y verja abierta
  const [a, b] = PUERTA.map(p => cem(...p)), z = o.suelo ? max(o.suelo(...a), o.suelo(...b)) : 89; o.linea(b, a, (q, l) => { q.con('#e9e4d8', LISO, () => { for (const s of [-1, 1]) q.caja(s * (l / 2 + .3), z - 1, 0, .9, 5, .9, 'b'); q.extru([[-l / 2 - .7, z + 4], [l / 2 + .7, z + 4], [l / 2 + .7, z + 4.5], [0, z + 5.6], [-l / 2 - .7, z + 4.5]], -.35, .35, { detras: true }); }); q.cruz(0, z + 5.5, 0, 1.2, .12); for (const s of [-1, 1]) q.en(s * (l / 2 - .1), z, -.4, s * 1.35, () => q.enrejado(s > 0 ? -2.7 : 0, .1, s > 0 ? 0 : 2.7, 2.9, 0)); }); }]);

const op = { foco: '#ffe2b8', fuerza: .2, ventanas: 1 };
export const ALBERCA2 = [
  zona('alb_ies', 'IES Alquibla', -195, -4432, 65, ALQUIBLA, op), zona('alb_molinico', 'Colegio El Molinico y escuela infantil', -95, -4617, 50, MOLINICO, op), zona('alb_fuensanta', 'Colegio Virgen de la Fuensanta', -602, -5393, 38, FUENSANTA, op),
  zona('alb_sangel', 'Colegio Santo Ángel', 738, -4903, 38, SANGEL, op), zona('alb_verdolay', 'Centro deportivo de Verdolay', 592, -4794, 45, VERDOLAY, op), zona('alb_super', 'Supermercado de La Alberca', -676, -4818, 32, SUPER, op), zona('alb_cementerio', 'Cementerio de La Alberca', -415, -5685, 105, CEMENTERIO, op),
];
// choques: contornos de los edificios, tapia y, en las calles del cementerio, cada panteón
const caja = ([t, x, y, g]) => cierra(rec(x, y, 3.8, 3.7, CT + g));
export const MUROS2 = [...Object.values(IES), MOL, ERM, ...Object.values(FUE), SAP, SAJ, ...Object.values(VER), SUP].flatMap(cierra).concat(Array.from({ length: 10 }, (_, i) => i / 10 * 2 * PI).map((a, i, L) => { const b = L[(i + 1) % 10]; return [VR[0] + 6.6 * cos(a), VR[1] + 6.6 * sin(a), VR[0] + 6.6 * cos(b), VR[1] + 6.6 * sin(b)]; }), TAPIA.slice(1).map((b, i) => [...TAPIA[i], ...b]), PARC.filter(p => p[0] === 'p').flatMap(caja), [[...cem(40, CV - 3), ...cem(168, CV - 3)]]);
