// Edificios singulares de Murcia, modelados proceduralmente (sin texturas ni ficheros externos).
//
//   LANDMARKS[i] = { key, nombre, id, x, z, cota, radius, build(quality), far() }
//   - x, z: centro de la huella real en el mundo (X este, Z sur).  cota: altura del terreno que se recomienda
//     para y=0 (en los edificios grandes el MDT incluye el propio edificio, así que se toma la del entorno).
//   - build(quality) -> THREE.Group con 1..4 mallas fusionadas. quality: 'baja' | 'media' | 'alta' (o 0..2).
//   - group.userData.farMesh (si existe) versión lejana; far() la construye sin crear el modelo completo.
//   - group.userData.setNight(v) v 0..1: iluminación nocturna (ventanas, focos y rótulos).
//   También se exportan puentes y esculturas sueltas (buildPuenteCalatrava, buildPuenteViejo...).
//
// Todo lo opaco comparte UN material: un MeshStandardMaterial cuya textura es un array de capas (sillería, ladrillo,
// teja, etc.) elegidas por vértice, de modo que cada monumento cuesta una sola draw call de fábrica + vidrio + reja + rótulos.
import { imafronte } from './lm_imafronte.js';
import { torreCatedral, torreLejos, cadenas, cabeceraNorte } from './lm_torre.js';
import { buildMoneo, buildEpiscopal, H_MONEO, H_EPIS } from './lm_belluga.js';
import { buildAlmacenes, HUELLA as H_CI } from './lm_granvia.js';
import * as THREE from 'three';
import { CAMPUS } from './lm_campus.js';
import { CAMPUS2 } from './lm_campus2.js';
import { BARRIOS } from './lm_barrios.js';
import { CONDOMINA, banda } from './lm_condomina.js';
import { FUENSANTA, frenteFuensanta, agujaCupula } from './lm_fuensanta.js';
import { DOMINGO } from './lm_domingo.js';
import { buildDomingo } from './lm_sdomingo.js';
import { CIRCULAR } from './lm_circular.js';
import { MUBA } from './lm_muba.js';
import { PLAZAS } from './lm_plazas.js';
import { PLAZUELAS } from './lm_estatuas.js';
import { SOBRIOS } from './lm_sobrios.js';
import { ESTACION_VIEJA } from './lm_estacion.js';
import { SALZILLO } from './lm_salzillo.js';
import { MONTEAGUDO, buildMonteagudo, lejosMonteagudo } from './lm_monteagudo.js';
import { placas } from './lm_kit.js';
import { CENTRO } from './lm_centro.js';
import { CIUDAD } from './lm_ciudad.js';
import { ALBERCA } from './lm_alberca.js';
import { GASOLINERAS } from './lm_gasolineras.js';
import { PLANTAS } from './lm_plantas.js';
import { C, osc, mez, azar, area2, planta, desplaza, regular, rectp, arcoPts, LISO, PIEDRA, LADRILLO, TEJA, VIDRIADA, HORMIGON, CHAPA, ROCA, BUTACA, CESPED, VEN, MAD, MADL, GOT, GOTL, CUR, PUE, PUEV, CANC, PERS, ESCA, ESCAL, NEGRO, RELOJ, Obra, PI, TAU, lienzo, ruido } from './lm_obra.js';

const { sin, cos, abs, min, max, hypot, floor, round, sqrt } = Math;

// ═════════════════════════════ 1. CATEDRAL ═════════════════════════════
const ORO = '#b3a18a', ORO2 = '#998873', ORO3 = '#bbab93', TEJAR = '#a4745a', AZUL = '#33608f';

/** Imafronte de Jaime Bort. Origen: centro de la fachada a ras de suelo, mirando a +z (Belluga). Ancho ~45 m, remate a ~38 m. */
function buildCatedral(q) {
  const o = new Obra(q);
  o.fino = .6; // sillería menuda
  // marco de la catedral: x hacia la cabecera (E), z hacia Apóstoles (S), girado 20.9º
  o.en(0, 0, 0, .3653, () => {
    // ── anillo de capillas según la huella real, sin la torre ──
    const base = [[-39.6, -23.8], [-6.8, -22.9], [9.9, -22.9], [9.9, -21.2], [24, -21.2], [24, -4], [30, 9.6], [43.3, 9.6], [38, 11], [36.9, 16.4], [2, 16.4], [2, 24.4], [0, 24.4], [-8.3, 24.4], [-8.3, 28.4], [-12.6, 28.4], [-15.5, 31.4], [-19, 32], [-22.4, 31], [-24, 28], [-39.6, 27.2]];
    o.con(ORO2, PIEDRA, () => {
      const P = planta(base), F = [...base.slice(0, 2).reverse(), ...base.slice(7).reverse()]; o.prisma(P, -2, 12.8); o.faja(F, 1.2, .3, .2, false); o.cornisa(F, 11.9, .9, .6, false); o.balaustrada(F, 12.8, { h: 1.0, ped: 5, simple: true, cerrado: false });
      // contrafuertes y ventanas góticas en los lienzos largos libres
      o.lados(P, (k, l, iv) => { const cA = P[iv], cB = P[(iv + 1) % P.length], mx = (cA[0] + cB[0]) / 2, mz = (cA[1] + cB[1]) / 2; if (l < 5.5 || (mx > -6 && mz < 10)) return; const n = max(1, round(l / 6.2)); for (let i = 0; i < n; i++) { const x = -l / 2 + l * (i + .5) / n; o.en(0, 0, .02, 0, () => o.hueco({ t: 'g', x, y: 5, w: 1.5, h: 4.6, cel: GOT, marco: .3, sal: .14, prof: -.03 })); } for (let i = 0; i <= n; i++) { const x = -l / 2 + l * i / n; o.caja(x, -2, .35, 1.1, 11.4, .9, 'bk'); o.tronco(x, 9.4, .35, 1.1, .9, 1.1, .1, 1.2); o.con(ORO3, LISO, () => o.pinaculo(x, 13.8, .1, 3.0, .5)); } });
      // tapia corrida de Apóstoles: lienzo bajo y liso, con alero, ventanucos enrejados y tejadillo contra las naves
      { const T = [[36.9, 16.4], [34.9, 26], [22.7, 27.5], [3.5, 27.6], [2, 26], [2, 16.4]], q = planta(T); o.con('#8b7a61', PIEDRA, () => { o.prisma(q, -2, 6.5, false); o.faja([[36.9, 16.4], [34.9, 26], [22.7, 27.5], [3.5, 27.6]], .9, .3, .14, false); });
        for (let i = 1; i < 4; i++) { const a = T[i - 1 + 1], b = T[i - 1]; o.lado(a, b, (_, l) => { o.con('#7c6b54', LISO, () => o.cornisa([[-l / 2, 0], [l / 2, 0]], 6, .6, .55, false)); const n = max(1, round(l / 6)); for (let k = 0; k < n; k++) { const x = -l / 2 + l * (k + .5) / n, g = k % 2; o.con('#7c6b54', LISO, () => o.hueco({ t: 'r', x, y: g ? 3.7 : 3, w: g ? .7 : 1.15, h: g ? .9 : 1.35, cel: NEGRO, prof: -.02, marco: .14 })); if (!g) o.enrejado(x - .57, 3, x + .57, 4.35, .1); } }); }
        o.con(TEJAR, TEJA, () => { o.cara([[2, 6.5, 27.6], [22.7, 6.5, 27.5], [22.7, 9.4, 16.4], [2, 9.4, 16.4]]); o.cara([[22.7, 6.5, 27.5], [34.9, 6.5, 26], [36.9, 9.4, 16.4], [22.7, 9.4, 16.4]]); }); }
      // naves laterales y girola
      o.prisma(rectp(-37.9, -13.4, 23, 16.4), 12, 17.2); o.cornisa(rectp(-37.9, -13.4, 23, 16.4), 16.6, .7, .5); o.con('#bfa67a', PIEDRA, () => {});
      const gir = [[20, -13.4], ...arcoPts(24, 1.5, 14.9, 14.9, -PI / 2, PI / 2, 7), [20, 16.4]]; o.prisma(gir, 12, 17.2); o.cornisa(gir, 16.6, .7, .5);
      // nave mayor y presbiterio poligonal
      const nav = [[-37.9, -5.2], [22, -5.2], ...arcoPts(24, 1.5, 6.7, 6.7, -PI / 2, PI / 2, 5), [22, 8.2], [-37.9, 8.2]];
      o.prisma(nav, 17, 23.2, true); o.cornisa(nav, 22.6, .8, .5);
      for (const s of [0, 1]) o.lado(s ? [-37.9, 8.2] : [22, -5.2], s ? [22, 8.2] : [-37.9, -5.2], (k, l) => { for (let i = 0; i < 9; i++) { const x = -l / 2 + l * (i + .5) / 9; o.en(0, 0, .03, 0, () => o.hueco({ t: 'g', x, y: 18, w: 1.9, h: 3.8, cel: GOT, marco: .25, prof: -.03 })); } for (let i = 1; i < 9; i++) { const x = -l / 2 + l * i / 9; o.caja(x, 17, .35, .8, 5.4, .7, 'bk'); o.con(ORO3, LISO, () => o.pinaculo(x, 23.9, .1, 2.4, .45)); /* arbotante */ o.en(x, 0, 0, -PI / 2, () => o.extru([[-.1, 20.6], [-8.0, 16.8], [-8.0, 17.7], [-.1, 21.7]].map(p => [-p[0], p[1]]), -.28, .28, { detras: true })); o.caja(x, 12.8, 8.1, .9, 5.4, 1.2, 'b'); o.con(ORO3, LISO, () => o.pinaculo(x, 18.2, 8.1, 2.6, .5)); } });
      // arbotantes de la cabecera
      for (let i = 0; i < 6; i++) { const a = PI / 2 - PI / 2 + (i / 5) * PI; o.en(24, 0, 1.5, a, () => { o.en(0, 0, 0, -PI / 2, () => o.extru([[6.6, 20.6], [14, 16.9], [14, 17.8], [6.6, 21.8]], -.3, .3, { detras: true })); o.caja(0, 12.8, 14.2, .9, 5.6, 1.2); o.con(ORO3, LISO, () => o.pinaculo(0, 18.4, 14.2, 3, .55)); }); }
      // crucero
      o.prisma(rectp(-6.6, -25, 5.4, 23.8), 12, 22.4); o.cornisa(rectp(-6.6, -25, 5.4, 23.8), 21.8, .8, .5);
    });
    // tejados de teja en nave, crucero y cabecera; terrazas de piedra en el resto
    o.dosAguas(-37.6, -5.4, 22.6, 8.4, 23.6, 27, { vuelo: .2, colH: ORO, capaH: PIEDRA, col: TEJAR });
    o.piramide([[22, -5.2], ...arcoPts(24, 1.5, 6.7, 6.7, -PI / 2, PI / 2, 5), [22, 8.2]], 23.6, 3.4, 23, 1.5, { col: TEJAR });
    o.en(-.6, 0, 0, PI / 2, () => o.dosAguas(-23.8, -6, 25, 6, 22.8, 26, { vuelo: .2, colH: ORO, capaH: PIEDRA, col: TEJAR }));
    for (const [z0, z1, s] of [[8.2, 16.4, 1], [-13.4, -5.2, -1]]) o.con(TEJAR, TEJA, () => { const a = s > 0 ? z1 : z0, b = s > 0 ? z0 : z1; for (const [x0, x1] of [[-37.9, -6.6], [5.4, 22]]) { const p = [[x0, 17.5, a], [x1, 17.5, a], [x1, 18.9, b], [x0, 18.9, b]]; o.cara(s > 0 ? p : p.reverse()); } });
    // cúpula de los pies (Bort), con teja vidriada azul y linterna
    o.con(ORO, PIEDRA, () => o.cupula(-32.6, 1.5, 24.2, 6.6, { tambor: 4.2, alto: 5.6, teja: AZUL, nervio: '#eadfc6', linterna: 3.6 }));
    // cimborrio bajo del crucero
    o.con(ORO, PIEDRA, () => { const p = regular(8, 6.2, -.6, 1.5, PI / 8); o.prisma(p, 23, 27.4); o.cornisa(p, 26.9, .6, .45); o.piramide(p, 27.5, 2.6, -.6, 1.5, { col: TEJAR }); });

    // ── Capilla de los Vélez: octógono con crestería, escudos con tenantes y cadena ──
    o.en(36.2, 0, 17.4, 0, () => o.con(ORO, PIEDRA, () => {
      const p = regular(8, 9.0, 0, 0, PI / 8); o.prisma(p, -2, 18.4); o.faja(p, 1.4, .35, .25); o.cornisa(p, 17.4, 1.0, .6); o.piramide(desplaza(p, -.8), 18.4, 3.4, 0, 0, { col: '#c9ad7c', capa: PIEDRA });
      o.lados(p, (k, l, iv) => {
        const cc = p[iv], cd = p[(iv + 1) % 8]; if (cc[0] + cd[0] < -7) return;                    // caras embebidas en la girola
        o.con(ORO3, LISO, () => {
          // arco conopial ciego con tracería
          const e = { t: 'g', x: 0, y: 9.4, w: 4.2, h: 7 }; o.extru(Obra.contorno(e, .35), 0, .3, { agujeros: [Obra.contorno({ ...e, y: 9.402 })] }); o.extru(Obra.contorno({ t: 'g', x: 0, y: 9.6, w: 2.6, h: 5 }, .18), 0, .2, { agujeros: [Obra.contorno({ t: 'g', x: 0, y: 9.602, w: 2.6, h: 5 })] });
          o.pinaculo(0, 16.2, .3, 2.4, .3);
          o.escudo(0, 9.6, .15, 3.0, C('#c8ab78')); o.estatua(-1.65, 9.4, .4, 2.6, .4, { brazo: 1 }); o.estatua(1.65, 9.4, .4, 2.6, -.4, { brazo: 1 });
          // cadena de piedra
          const n = o.q ? 9 : 5; for (let i = 0; i < n; i++) { const x = -l / 2 + l * (i + .5) / n, w = l / n * 1.12; if (i % 2) o.caja(x, 7.42, .3, w, .16, .34, ''); else { o.caja(x, 7.2, .22, w, .14, .16, ''); o.caja(x, 7.66, .22, w, .14, .16, ''); } }
          // crestería calada
          for (let i = 0; i < 6; i++) { const x = -l / 2 + l * (i + .5) / 6; o.extru([[x - .5, 18.4], [x + .5, 18.4], [x + .34, 19.4], [x, 20.3], [x - .34, 19.4]], .2, .42, { detras: true, agujeros: [[[x - .18, 18.8], [x + .18, 18.8], [x + .12, 19.4], [x, 19.7], [x - .12, 19.4]]] }); }
        });
        o.faja([[-l / 2, 0], [l / 2, 0]], 8.5, .35, .3, false);
      });
      p.forEach(v => { const a = Math.atan2(v[0], v[1]); o.en(v[0], 0, v[1], a, () => { o.caja(0, -2, .1, 1.9, 4.2, 1.7); o.tronco(0, 2.2, .1, 1.9, 1.7, 1.2, 1.1, .5); for (const s of [-1, 0, 1]) o.columna(s * .5, 2.6, s ? .55 : .8, 14.4, .2, { seg: 6, cap: 'd' }); o.caja(0, -2, .1, 1.1, 20.4, 1.1); o.con(ORO3, LISO, () => { o.caja(0, 18.4, .1, .95, 1.8, .95); o.pinaculo(0, 20.2, .1, 3.8, .7); }); }); });
    }));

    // ── Puerta de los Apóstoles (S): arquivoltas góticas ──
    o.en(-4.15, 0, 24.45, 0, () => o.con(ORO, PIEDRA, () => {
      o.pano([-4.1, 0, 4.1, 20], [{ t: 'g', x: 0, y: .5, w: 6.2, h: 10.4, cel: -1, prof: .02 }]); o.faja([[-4.1, 0], [4.1, 0]], 12.4, .5, .4, false); o.con(ORO3, LISO, () => { for (let k = 0; k < 4; k++) { const w = 6.2 - k * .75; o.extru(Obra.contorno({ t: 'g', x: 0, y: .5, w, h: 10.4 - k * .75, n: 12 }), .02 - k * .3 - .3, .1 - k * .3 + .1, { agujeros: [Obra.contorno({ t: 'g', x: 0, y: .502, w: w - .5, h: 10.4 - k * .75 - .5, n: 12 })] }); } for (const s of [-1, 1]) for (const d of [0, .55]) o.estatua(s * (2.9 - d), 2.0, .3 - d * .8, 2.3, -s * .3, { brazo: 0 }); o.escudo(0, 13.4, .1, 2.6); });
      o.en(0, 0, -1.0, 0, () => { o.hueco({ t: 'r', x: 0, y: .5, w: 2.9, h: 4.8, cel: PUE, prof: .05, marco: .3 }); o.vano(Obra.contorno({ t: 'o', x: 0, y: 8, w: 2 }), .02, GOT); }); o.caja(0, 0, 1, 8, .3, 3); o.caja(0, .3, .6, 7, .2, 2);
      o.vano(Obra.contorno({ t: 'o', x: 0, y: 17.6, w: 2.8 }), .04, GOTL); o.con(ORO3, LISO, () => o.extru(Obra.contorno({ t: 'o', x: 0, y: 17.6, w: 2.8 }, .4), 0, .3, { agujeros: [Obra.contorno({ t: 'o', x: 0, y: 17.6, w: 2.8 })] }));
    }));
    cadenas(o); cabeceraNorte(o);
    // ── Imafronte y torre ──
    o.en(-42.6, 0, 1.6, -PI / 2, () => imafronte(o));
    o.en(19.2, 0, -30.2, 0, () => torreCatedral(o));
  });
  const G = o.grupo('catedral', { fuerza: .4 }); G.userData.farMesh = lejosCatedral(); const n0 = G.userData.setNight; G.userData.setNight = v => { n0(v); G.userData.farMesh.userData.setNight(v); };
  return G;
}
function lejosCatedral() {
  const o = new Obra(0);
  o.en(0, 0, 0, .3653, () => {
    o.con(ORO2, PIEDRA, () => { o.prisma([[-41.5, -23.8], [9.9, -28], [28.4, -21.2], [43, -4.9], [43.3, 9.4], [34.9, 26], [-41.5, 27.6]], -2, 13); o.prisma(rectp(-39, -13.4, 35, 16.4), 12, 17.4); o.prisma(rectp(-40, -5.2, 30, 8.2), 17, 23.4); o.prisma(rectp(-6.6, -28, 5.4, 24), 12, 22.6); o.prisma(regular(8, 9, 36.2, 17.4, PI / 8), -2, 19.6); });
    o.dosAguas(-39.4, -5.4, 30, 8.4, 23.6, 27, { vuelo: .2, colH: ORO, col: TEJAR }); o.en(-.6, 0, 0, PI / 2, () => o.dosAguas(-23.8, -6, 28.6, 6, 22.8, 26, { vuelo: .2, colH: ORO, col: TEJAR }));
    o.con(AZUL, VIDRIADA, () => o.torno([[6.4, 28.4], [6, 31], [3.6, 33.6], [1, 34.4], [1, 37], [0, 38.5]], { x: -32.6, z: 1.5, seg: 6 })); o.con(ORO, PIEDRA, () => o.prisma(regular(8, 6.6, -32.6, 1.5, PI / 8), 24, 28.4));
    o.en(-42.6, 0, 1.6, -PI / 2, () => o.con(ORO, PIEDRA, () => { o.extru([[-21, -2], [21, -2], [21, 20], [17, 21], [12, 24], [9.6, 29], [9, 32], [5.5, 36], [2, 38.5], [-2, 38.5], [-5.5, 36], [-9, 32], [-9.6, 29], [-12, 24], [-17, 21], [-21, 20]], -2.2, 1, { detras: true }); for (const s of [-1, 1]) { o.torno([[2.3, -2], [2.2, 22], [1.6, 25], [0, 28]], { x: s * 20.6, z: -1.2, seg: 5 }); o.caja(s * 7.6, 0, 1, 4.4, 28, 2.2, 'bk'); } o.con(osc(C(ORO), .5), LISO, () => { o.extru(Obra.contorno({ t: 'a', x: 0, y: 16.2, w: 10, h: 16, n: 6 }), 1, 1.1); o.extru(Obra.contorno({ t: 'a', x: 0, y: 0, w: 4, h: 9, n: 4 }), 1, 1.1); }); }));
    o.en(19.2, 0, -30.2, 0, () => torreLejos(o));
  });
  return o.malla('catedral');
}

// ═════════════════════════════ IGLESIAS BARROCAS (función paramétrica) ═════════════════════════════
/** Torre campanario cuadrada. remate: 'cupulin' | 'chapitel' | 'plano' | 'agudo'. */
function torreIglesia(o, x, z, l, h, { muro = '#e6cfa6', capa = LISO, trim = ORO3, teja = AZUL, remate = 'cupulin', cuerpos = 2, reloj = false, huecos = 1, ry = 0, yb = -2, capaR = VIDRIADA } = {}) {
  const hF = h * (cuerpos === 1 ? .62 : .56), hC = h * .2, b = l / 2;
  o.en(x, 0, z, ry, () => {
    o.con(muro, capa, () => {
      o.caras(l, (q, w, i) => {
        const hs = []; for (let k = 0; k < cuerpos; k++) hs.push({ t: 'r', x: 0, y: hF * (.28 + .36 * k), w: l * .16, h: l * .3, cel: VEN, marco: .16, cm: trim, prof: -.04 });
        o.pano([-w / 2, yb, w / 2, hF], hs); o.pano([-w / 2, hF, w / 2, hF + hC], huecos === 2 ? [-1, 1].map(s => ({ t: 'a', x: s * l * .2, y: hF + hC * .2, w: l * .24, h: hC * .6, cel: PERS, marco: .13, cm: trim, prof: .4 })) : [{ t: 'a', x: 0, y: hF + hC * .18, w: l * .36, h: hC * .66, cel: PERS, marco: .18, cm: trim, prof: .4, clave: 1 }]);
        if (reloj && i !== 2) { o.vano(Obra.contorno({ t: 'o', x: 0, y: hF * .9, w: l * .3 }), .14, RELOJ); }
      });
      const p = rectp(-b, -b, b, b); o.con(trim, LISO, () => { o.caras(l, (q, w) => { for (const s of [-1, 1]) { o.pilastra(s * (w / 2 - l * .07), 0, l * .13, hF - .4, .12); o.pilastra(s * (w / 2 - l * .07), hF + .2, l * .13, hC - .3, .12); } }); o.faja(p, hF * .5, .25, .16); o.cornisa(p, hF - .5, .6, .45); o.cornisa(p, hF + hC - .4, .75, .55); });
    });
    const y1 = hF + hC + .35, r = h - y1; o.con(trim, LISO, () => { o.tapa(rectp(-b, -b, b, b), y1 - .02); if (remate !== 'plano') for (const a of [-1, 1]) for (const c of [-1, 1]) o.pinaculo(a * b * .86, y1, c * b * .86, r * .34, l * .09); });
    if (remate === 'cupulin') {
      const p = regular(8, b * .8, 0, 0, PI / 8); o.con(muro, capa, () => o.lados(p, (q, w) => o.pano([-w / 2, y1 - .1, w / 2, y1 + r * .38], [{ t: 'a', x: 0, y: y1 + r * .07, w: w * .42, h: r * .24, cel: PERS, marco: .08, cm: trim, prof: .2, n: 4 }]))); o.con(trim, LISO, () => o.cornisa(p, y1 + r * .35, .35, .28));
      o.con(teja, capaR, () => o.torno([[b * .84, y1 + r * .4], [b * .78, y1 + r * .52], [b * .55, y1 + r * .66], [b * .22, y1 + r * .75], [b * .14, y1 + r * .82], [b * .16, y1 + r * .84], [0, y1 + r * .9]], { seg: 8, suave: 0 }));
    } else if (remate === 'chapitel') { o.con(teja, capaR, () => { o.tronco(0, y1, 0, l * .98, l * .98, l * .5, l * .5, r * .3); o.tronco(0, y1 + r * .3, 0, l * .5, l * .5, .05, .05, r * .56); }); }
    else if (remate === 'agudo') o.piramide(rectp(-b, -b, b, b), y1, r * .82, 0, 0, { vuelo: .35, col: teja, capa: capaR });
    else o.con(trim, LISO, () => o.balaustrada(rectp(-b * .96, -b * .96, b * .96, b * .96), y1, { h: .9, ped: l, simple: true, remate: 1 }));
    if (remate !== 'plano') o.con('#2f2a22', LISO, () => { o.torno([[0, h - r * .12], [.17, h - r * .12 + .2], [0, h - r * .12 + .4]], { seg: 6 }); o.cruz(0, h - r * .12 + .35, 0, 1.6, .07); });
  });
}
/** Portada-retablo de piedra sobre el plano z=0: puerta, columnas, entablamento y hornacina. */
function portada(o, x, h, { w = 3, trim = ORO3, doble = true, col = 1, santo = true, z = 0, cel = PUE, rem = 'c' } = {}) {
  o.en(x, 0, z, 0, () => o.con(trim, LISO, () => {
    const hp = h * .4, a = w / 2, e = w * .32, W = a + e * (doble ? 2.6 : 1.5), y1 = h * .56;
    o.extru([[-W, -.5], [W, -.5], [W, y1], [-W, y1]], 0, .18, { agujeros: [Obra.contorno({ t: 'a', x: 0, y: .2, w, h: hp })] }); o.hueco({ t: 'a', x: 0, y: .2, w, h: hp, cel, prof: -.05, marco: .22, sal: .34, clave: 1 });
    for (const s of [-1, 1]) for (let k = 0; k < (doble ? 2 : 1); k++) { const cx = s * (a + e * (.8 + k * 1.15)); o.caja(cx, 0, .45, e * .95, h * .09, .8); if (col) o.columna(cx, h * .09, .48, h * .4, e * .26, { seg: 8 }); else o.pilastra(cx, h * .09, e * .6, h * .4, .3); }
    o.caja(0, h * .49, .35, W * 2, y1 - h * .49, .7, ''); o.cornisa([[-W, .5], [W, .5]], y1, h * .045, .45, false); o.caja(0, 0, .8, W * 2 + 1, .2, 2.0);
    if (santo) { const y2 = h * .61, hn = h * .24, wn = w * .5; o.caja(0, y2, .12, wn * 3.4, hn * 1.12, .24); o.hueco({ t: 'a', x: 0, y: y2 + hn * .12, w: wn, h: hn * .88, cel: NEGRO, prof: -.26, marco: .16, sal: .4 }); o.estatua(0, y2 + hn * .14, .4, hn * .72, 0, { brazo: 1 }); for (const s of [-1, 1]) { o.columna(s * wn * 1.35, y2, .4, hn, wn * .14, { seg: 7 }); o.jarron(s * W * .85, y2, .4, hn * .6); } o.cornisa([[-wn * 1.75, .3], [wn * 1.75, .3]], y2 + hn * 1.02, h * .035, .35, false); o.fronton(0, y2 + hn * 1.02 + h * .04, wn * 3.6, h * .06, .5, rem); }
  }));
}
/** Contorno superior de fachada. tipo: 't' triangular, 'c' curvo, 'm' mixtilíneo, 'r' recto. */
function hastial(w, h, hc, tipo) {
  const a = w / 2; if (tipo === 't') return [[-a, -2], [a, -2], [a, h], [0, hc], [-a, h]]; if (tipo === 'c') return [[-a, -2], [a, -2], [a, h], ...arcoPts(0, h, a * .98, hc - h, 0, PI, 14), [-a, h]];
  if (tipo === 'm') { const d = [[a, h], [a * .86, h], ...arcoPts(a * .86, h + (hc - h) * .62, a * .36, (hc - h) * .56, -PI / 2, -PI, 5), [a * .5, h + (hc - h) * .7]]; return [[-a, -2], [a, -2], ...d, ...arcoPts(0, h + (hc - h) * .7, a * .5, (hc - h) * .3, .15, PI - .15, 8), ...d.slice().reverse().map(p => [-p[0], p[1]])]; }
  return [[-a, -2], [a, -2], [a, h], [-a, h]];
}
/**
 * Iglesia completa. c: { huella, fach:[p0,p1] borde de la fachada (izq->dcha vista desde fuera), fondo, h (naves laterales),
 *  nave:[ancho,alero,cumbrera], cru:{z,l,w}, cup:{z,R,y,...}, torres:[{x,z,l,h,...}], hast:[w,h,hc,tipo], muro, capa, trim, teja, extra(o) }
 */
function iglesia(o, c) {
  const { huella, h, muro = '#e6cfa6', capa = LISO, trim = ORO3, teja = AZUL, tejado = '#b5714a', lat = muro } = c; // lat: color de costados y nave si no es el de la fachada
  const P = planta(huella); o.con(lat, capa, () => {
    o.prisma(P, -3, h, true); o.con(trim, LISO, () => { o.faja(P, -.2, 1.1, .1); o.cornisa(P, h - .45, .55, .45); }); o.faldones(P, h + .1, .9, 1.7, { vuelo: .45, col: tejado });
    // ventanas y contrafuertes en los costados libres
    const [fa, fb] = c.fach, fl = hypot(fb[0] - fa[0], fb[1] - fa[1]), zf = v => (-(fb[1] - fa[1]) * (v[0] - fa[0]) + (fb[0] - fa[0]) * (v[1] - fa[1])) / fl;   // distancia al plano de fachada
    o.lados(P, (q, l, i) => { if (l < 6 || (c.ciegos || []).includes(i) || (c.ciego && c.ciego(P[i], P[(i + 1) % P.length])) || (zf(P[i]) > -4 && zf(P[(i + 1) % P.length]) > -4)) return; const n = max(1, round(l / 6.5)); for (let k = 0; k < n; k++) { const x = -l / 2 + l * (k + .5) / n; o.en(0, 0, .02, 0, () => o.hueco({ t: c.ven || 'a', x, y: h * .5, w: 1.3, h: h * .24, cel: GOT, marco: .2, cm: trim, prof: -.03 })); } if (!c.liso) for (let k = 0; k <= n; k++) { const x = -l / 2 + .5 + (l - 1) * k / n; o.caja(x, -2, .22, .8, h + 1.2, .46, 'bk'); } });
  });
  o.lado(c.fach[0], c.fach[1], (q, W) => {
    const [nw, na, nc] = c.nave, L = c.fondo, zc = c.xn || 0;
    o.con(lat, capa, () => {
      o.en(zc, 0, 0, 0, () => {
        o.prisma(rectp(-nw / 2, -L, nw / 2, -(c.ini || .5)), h - 1, na, false); o.con(trim, LISO, () => { for (const s of [-1, 1]) o.lado(s > 0 ? [nw / 2, -.6] : [-nw / 2, -L], s > 0 ? [nw / 2, -L] : [-nw / 2, -.6], (r, l) => o.cornisa([[-l / 2, 0], [l / 2, 0]], na - .4, .45, .35, false)); });
        for (const s of [-1, 1]) o.lado(s > 0 ? [nw / 2, -1] : [-nw / 2, -L], s > 0 ? [nw / 2, -L] : [-nw / 2, -1], (r, l) => { const n = max(2, round(l / 7)); for (let k = 0; k < n; k++) o.en(0, 0, .02, 0, () => o.hueco({ t: 's', x: -l / 2 + l * (k + .5) / n, y: h + (na - h) * .4, w: 1.4, h: (na - h) * .42, cel: GOT, marco: .15, cm: trim, prof: -.03 })); });
        o.en(0, 0, 0, PI / 2, () => o.dosAguas((c.ini || .5) + .1, -nw / 2, L, nw / 2, na, nc, { vuelo: .4, colH: lat, capaH: capa, col: tejado }));
        if (c.cru) { const k = c.cru; o.prisma(rectp(-k.l / 2, k.z - k.w / 2, k.l / 2, k.z + k.w / 2), h - 1, na + .1, false); o.en(0, 0, k.z, 0, () => o.dosAguas(-k.l / 2, -k.w / 2, k.l / 2, k.w / 2, na + .1, nc, { vuelo: .4, colH: lat, capaH: capa, col: tejado })); for (const s of [-1, 1]) o.en(s * k.l / 2, 0, k.z, s * PI / 2, () => o.en(0, 0, .02, 0, () => o.hueco({ t: 'o', x: 0, y: h + (na - h) * .55, w: 1.7, cel: GOT, marco: .22, cm: trim, prof: -.03 }))); }
        if (c.cup) { const k = c.cup; o.con(k.muro || muro, k.capa ?? capa, () => { const b = k.R * 1.04; o.prisma(rectp(-b, k.z - b, b, k.z + b), na, k.y, true); o.cupula(0, k.z, k.y, k.R, { teja, nervio: k.nervio || trim, ...k }); }); }
      });
      // paño de fachada con remate
      if (c.hast) {
        const [w, hh, hc, tipo] = c.hast, f = hastial(w, hh, hc, tipo), zf = c.zf ?? .58; o.en(zc, 0, zf, 0, () => {
          const hs = c.huecos || []; const K = hs.map(k => Obra.contorno(k)); o.con(muro, capa, () => o.extru(f, -1.1, 0, { agujeros: K, detras: true })); hs.forEach((k, i) => o.hueco({ cm: trim, marco: .25, prof: .5, ...k }, K[i]));
          o.con(trim, LISO, () => { // moldura del remate
            const t = f.slice(2); for (let i = 0; i + 1 < t.length; i++) { const p = t[i], r = t[i + 1], dx = r[0] - p[0], dy = r[1] - p[1], l = hypot(dx, dy); if (l < .05) continue; const ux = -dy / l, uy = dx / l, g = .38; o.extru([[p[0] - ux * .05, p[1] - uy * .05], [r[0] - ux * .05, r[1] - uy * .05], [r[0] - ux * g, r[1] - uy * g], [p[0] - ux * g, p[1] - uy * g]], -1.2, .32, { detras: true }); }
            for (const x of c.pil || []) o.pilastra(x, 0, .75, hh - .3, .24); o.cornisa([[-w / 2, 0], [w / 2, 0]], hh - .5, .55, .5, false); if (c.medio) o.cornisa([[-w / 2, 0], [w / 2, 0]], c.medio, .5, .4, false); o.faja([[-w / 2, 0], [w / 2, 0]], -.3, 1.3, .12, false);
            for (const x of c.rem || []) o.jarron(x, hh + (abs(x) > w * .42 ? 0 : 1), -.4, 1.8);
          });
          if (tipo !== 'r') o.con('#2f2a22', LISO, () => o.cruz(0, hc, -.4, 1.9, .1));
          for (const p of c.port || []) portada(o, p.x || 0, p.h, { trim, ...p });
        });
      }
    });
    for (const t of c.torres || []) torreIglesia(o, t.x, t.z, t.l, t.h, { muro, capa, trim, teja, ...t }); if (c.extra) c.extra(o, W);
  });
}
/** Espadaña: muro calado con campanas. */
function espadana(o, x, y, z, w, h, n, muro, trim, capa = LISO) {
  o.en(x, 0, z, 0, () => { const hs = n === 1 ? [{ t: 'a', x: 0, y: y + h * .15, w: w * .4, h: h * .5 }] : [{ t: 'a', x: -w * .22, y: y + h * .1, w: w * .24, h: h * .34 }, { t: 'a', x: w * .22, y: y + h * .1, w: w * .24, h: h * .34 }, { t: 'a', x: 0, y: y + h * .55, w: w * .2, h: h * .24 }], f = [[-w / 2, y], [w / 2, y], [w / 2, y + h * .5], [w * .28, y + h * .54], [w * .24, y + h * .82], [0, y + h], [-w * .24, y + h * .82], [-w * .28, y + h * .54], [-w / 2, y + h * .5]];
    o.con(muro, capa, () => o.extru(f, -.4, .4, { detras: true, agujeros: hs.map(k => Obra.contorno(k)) })); o.con('#5e5b3c', LISO, () => { for (const k of hs) { const r = k.w * .36, a = k.y + k.h * .28; o.torno([[r, a], [r * .75, a + r * .8], [r * .5, a + r * 1.4], [0, a + r * 1.55]], { x: k.x, seg: 8, suave: 2 }); } });
    o.con(trim, LISO, () => { o.caja(0, y + h * .49, 0, w * 1.08, h * .035, 1.1, ''); o.caja(0, y - .05, 0, w * 1.06, .3, 1.1, ''); o.caja(0, y + h * .81, 0, w * .56, h * .03, 1.05, ''); }); o.con('#2f2a22', LISO, () => o.cruz(0, y + h, 0, h * .18, .08)); });
}

// ═════════════════════════════ 3. SANTUARIO DE LA FUENSANTA ═════════════════════════════
const H_FUEN = [[18.7, 3.2], [-5.3, -18.2], [-18.8, -3.2], [5.2, 18.1]];
function buildFuensanta(q) {
  const o = new Obra(q), muro = '#a8866a', trim = '#d9cdb6';
  iglesia(o, {
    huella: H_FUEN.map((v, i) => { const [a, b] = i === 1 ? [v, H_FUEN[0]] : i === 2 ? [v, H_FUEN[3]] : [v, v], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] + (b[0] - a[0]) / l * 5.4, a[1] + (b[1] - a[1]) / l * 5.4]; }), /* el cuerpo arranca detrás de las torres */ fach: [H_FUEN[1], H_FUEN[2]], fondo: 31.6, h: 9.4, muro, capa: LADRILLO, trim, nave: [9.4, 13, 15.6], cru: { z: -20, l: 19.6, w: 8.6 },
    cup: { z: -20, R: 5.4, y: 14.6, tambor: 1.5, alto: 4.7, linterna: 0, cruz: false, teja: '#565c4c', nervio: '#9c8b5c' }, ciegos: [0], ini: 1,
    extra: () => {
      frenteFuensanta(o); agujaCupula(o, 20.7, -20); o.con('#b3aa9a', PIEDRA, () => { for (let i = 0; i < 6; i++) o.caja(0, -1.8 + i * .3 - .3, 3.6 - i * .42, 20 - i * .6, .3, 7.6 - i * .84); }); // escalinata del atrio
      // camarín de la Virgen, a la cabecera
      o.en(0, 0, -32, 0, () => o.con(muro, LADRILLO, () => { const p = rectp(-4.4, -4.2, 4.4, .4); o.prisma(p, -3, 12.4); o.con(trim, LISO, () => o.cornisa(p, 11.9, .5, .4)); o.piramide(p, 12.5, 2.6, 0, -1.9, { col: '#b5714a' }); }));
    }
  });
  const G = o.grupo('fuensanta', { foco: '#ffc98a', fuerza: .42 }); G.userData.farMesh = lejosFuensanta(); const f0 = G.userData.setNight; G.userData.setNight = v => { f0(v); G.userData.farMesh.userData.setNight(v); }; return G;
}
function lejosFuensanta() {
  const o = new Obra(0), muro = '#a8866a', cal = '#e7decb';
  o.con(muro, LISO, () => o.prisma(H_FUEN, -3, 9.4)); o.lado(H_FUEN[1], H_FUEN[2], () => {
    o.con(muro, LISO, () => { o.prisma(rectp(-4.7, -31, 4.7, -1), 9, 13); o.prisma(rectp(-9.8, -24.3, 9.8, -15.7), 9, 13); o.prisma(regular(8, 5.6, 0, -20, PI / 8), 12, 16); });
    o.con(cal, LISO, () => { o.extru([[-4, -3], [4, -3], [4, 14.2], [0, 16.6], [-4, 14.2]], -1, .05); for (const s of [-1, 1]) { o.caja(s * 7, -3, -2.85, 6.2, 18.5, 5.8); o.caja(s * 7, 15.3, -2.85, 6.9, .5, 6.5, ''); o.caja(s * 7, 15.8, -2.85, 5, 5.9, 5, ''); o.caja(s * 7, 21.5, -2.85, 5.8, .9, 5.8, ''); o.caja(s * 7, 25, -2.85, 1.6, 3.2, 1.6, ''); } });
    for (const s of [-1, 1]) { o.con('#6d6146', LISO, () => o.tronco(s * 7, 22.4, -2.85, 5, 5, 2, 2, 2.7)); o.con('#4b4f55', LISO, () => o.torno([[.7, 28.2], [.3, 31], [.42, 31.7], [0, 32.8]], { x: s * 7, z: -2.85, seg: 6, suave: 0 })); }
    o.con('#a99b87', LISO, () => { o.caja(0, 0, .2, 8, 7, .4); o.caja(0, 7, .2, 2.8, 5.4, .4); }); o.con('#2a2520', LISO, () => { o.caja(0, 0, .3, 2.6, 4.6, .3); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) o.en(s * 7, 0, -2.85, i * PI / 2, () => o.caja(0, 17, 2.42, 1.35, 2.5, .2)); });
    o.con('#5b6656', TEJA, () => o.torno([[5.4, 16], [4.9, 18.2], [3.2, 20], [.7, 20.8], [.2, 23.8], [0, 24.4]], { z: -20, seg: 8, suave: 0 }));
    o.dosAguas(-9.8, -24.3, 9.8, -15.7, 13, 15.6, { col: '#b5714a', colH: muro }); o.en(0, 0, 0, PI / 2, () => o.dosAguas(1.1, -4.7, 31, 4.7, 13, 15.6, { col: '#b5714a', colH: muro })); });
  return o.malla('fuensanta');
}

// ═════════════════════════════ 8. IGLESIAS Y CONVENTOS ═════════════════════════════
const H_IG = {
  alberca: [[-9.7, -14.9], [-7.5, -5.5], [-10.2, -.1], [-9, .8], [-8.3, 2.3], [-9.4, 3.1], [-8.5, 6.1], [-10.2, 6.7], [-7.5, 16.9], [2.6, 14.1], [5, 14.7], [6.6, 14.4], [7.3, 12.8], [12.4, 11.5], [4.8, -18.4]],
  carmen: [[-16.3, -25.8], [-11, 28.6], [16, 25.3], [11.7, -27.2], [3.1, -26.3]],
  bartolome: [[1.1, -12.3], [-26.8, -6], [-21.4, 15.9], [-.2, 9.5], [3.3, 16], [7.8, 14.8], [8.8, 13.2], [15.4, 13.5], [19.2, 11.9], [18.2, .4], [23.4, -1.4], [27.4, -4.8], [25.3, -11], [21.4, -12.3], [15.4, -11.2], [9.5, -18.4], [2.2, -14.9]],
  juan: [[.8, -16.7], [-32.4, 5.3], [-28.8, 10.8], [-26.2, 8.9], [-20.4, 17.1], [-23.4, 19.4], [-19.8, 24.7], [-14.4, 20.9], [10.2, 5.3], [15.9, 13.6], [29.9, 3.9], [21.7, -8.6], [17.4, -17.8], [11.7, -26], [2.6, -20.2]],
  nicolas: [[19.3, -.3], [15.3, -18.4], [11.1, -18], [-15.8, -1.1], [-18.7, -5.6], [-22.4, -2.8], [-19.8, 1.1], [-10.4, 19.9]],
  lorenzo: [[-23.6, -4.6], [-19.1, 13.8], [.9, 13.8], [22.7, 9], [20.2, -8.8], [15.4, -10.7], [7.5, -11.4], [6.2, -12], [4.6, -18.8], [1.7, -19.4], [-3.2, -19], [-6.8, -16.5], [-5.9, -10.8]],
  palmar: [[15.1, 13.3], [18.2, -11.9], [-16.3, -13.4], [-16.8, 12.7]],
  merced: [[3.8, -13.7], [-32.9, -2.6], [-30.4, 18.1], [-11.4, 10.5], [-10.4, 14.6], [3.5, 9.5], [4.3, 11.9], [32.8, 4.8], [27.1, -15.7], [18.5, -16]],
  luz: [[2.1, -13.1], [-16.2, 5.5], [-13.7, 9.6], [-9.2, 13.5], [-6.8, 11.8], [-4.1, 14.3], [2.9, 5.9], [8.2, 2], [11.1, 4.5], [14.8, 0], [12.1, -2.5], [14.6, -6], [12.5, -9.4], [8.2, -12.3], [5.8, -14.3]],
  catalina: [[-7.5, 7.2], [-7.5, 13], [12.7, 12.7], [12.9, 6.2], [17.4, 5.9], [17.4, -3], [10.6, -2.8], [10.4, 0], [4, 0], [3.5, -3.9], [8.3, -3.9], [8.2, -13.7], [-8.9, -13.2], [-8.9, -10.8], [-15.3, -10.9], [-15.3, 1.5], [-12.4, 1.5], [-12.3, 7.4]],
};
const LAD = '#b8694a', ALMAGRA = '#b4604a', CREMA = '#ecdcb8', OCRE = '#dcb474';
const deIglesia = (nombre, cfg, op) => { const f = q => { const o = new Obra(q); const c = cfg(o); iglesia(o, c); return o.grupo(nombre, op); }; f.far = () => lejosIglesia(nombre, cfg); return f; };
/** Silueta de una iglesia para la pasada lejana: huella, nave, crucero, cúpula y torres (unos cien triángulos). */
function lejosIglesia(nombre, cfg) {
  const o = new Obra(0), c = cfg(o), P = planta(c.huella), muro = c.muro || '#e6cfa6', tej = c.tejado || '#b5714a', teja = c.teja || AZUL, [nw, na, nc] = c.nave;
  o.con(muro, LISO, () => o.prisma(P, -3, c.h, false)); o.con(tej, LISO, () => o.tapa(P, c.h));
  o.lado(c.fach[0], c.fach[1], () => {
    o.en(c.xn || 0, 0, 0, 0, () => { o.con(muro, LISO, () => o.prisma(rectp(-nw / 2, -c.fondo, nw / 2, 0), c.h - 1, na, false)); o.en(0, 0, 0, PI / 2, () => o.dosAguas(0, -nw / 2, c.fondo, nw / 2, na, nc, { col: tej, colH: muro }));
      if (c.cru) { const k = c.cru; o.con(muro, LISO, () => o.prisma(rectp(-k.l / 2, k.z - k.w / 2, k.l / 2, k.z + k.w / 2), c.h - 1, na, false)); o.en(0, 0, k.z, 0, () => o.dosAguas(-k.l / 2, -k.w / 2, k.l / 2, k.w / 2, na, nc, { col: tej, colH: muro })); }
      if (c.cup) { const k = c.cup, y = k.y + (k.tambor || 0), a = k.alto || k.R; o.con(muro, LISO, () => o.prisma(regular(8, k.R, 0, k.z), na, y, false)); o.con(teja, VIDRIADA, () => o.torno([[k.R, y], [k.R * .86, y + a * .5], [k.R * .45, y + a * .88], [0, y + a]], { z: k.z, seg: 8, suave: 0 })); } });
    for (const t of (c.torres || c.lej) || []) { const r = t.l / 2; o.con(muro, LISO, () => o.prisma(rectp(t.x - r, t.z - r, t.x + r, t.z + r), 0, t.h, true)); if (t.remate !== 'plano') o.con(teja, VIDRIADA, () => o.torno([[r * .8, t.h], [r * .6, t.h + r], [0, t.h + r * 1.9]], { x: t.x, z: t.z, seg: 6, suave: 0 })); }
  });
  return o.malla(nombre);
}
/** Bulto lejano de un edificio sin silueta propia: muros con una franja de sombra por planta y cubierta. */
const lejosBulto = (nombre, H, h, muro, tej, pl = 3, agua = 0) => () => { const o = new Obra(0), P = planta(H); o.con(muro, LISO, () => o.prisma(P, -3, h, false)); o.con('#4c4740', LISO, () => o.lados(P, (_, l) => { if (l > 9) for (let k = 0; k < pl; k++) { const y = h * (k + .4) / pl, d = h / pl * .28; o.cara([[-l / 2 + 2, y, .08], [l / 2 - 2, y, .08], [l / 2 - 2, y + d, .08], [-l / 2 + 2, y + d, .08]]); } })); if (agua) o.faldones(P, h, agua, 5, { vuelo: .5, col: tej }); else o.con(tej, LISO, () => o.tapa(P, h)); return o.malla(nombre); };
const IGLESIAS = {
  // La Alberca: parroquia del Rosario. Fachada a la plaza de la Iglesia, con una torre lateral
  ig_alberca: deIglesia('ig_alberca', () => ({
    huella: H_IG.alberca, fach: [H_IG.alberca[14], H_IG.alberca[0]], fondo: 30, h: 6.4, muro: '#e6d5b2', trim: '#efe6d2', teja: '#b9a583', tejado: '#a08a6c', nave: [8.6, 10, 12.8], xn: .3, cru: { z: -21, l: 15, w: 7 },
    torres: [{ x: 5.4, z: -2.1, l: 4.7, h: 24, cuerpos: 2, reloj: true, remate: 'cupulin' }], hast: [10.2, 10.4, 13.8, 't'], xf: 0, pil: [-4.6, 4.6], medio: 7.2,
    huecos: [{ t: 'a', x: 0, y: .1, w: 2.4, h: 4.6, cel: PUE, marco: .35, sal: .3, clave: 1 }, { t: 'o', x: 0, y: 9.2, w: 1.9, cel: GOT, marco: .3 }, { t: 'a', x: -3, y: 2.4, w: .9, h: 2.4, cel: GOT }, { t: 'a', x: 3, y: 2.4, w: .9, h: 2.4, cel: GOT }],
    extra: o => { o.con('#efe6d2', LISO, () => { o.fronton(.3, 5.4, 4, .9, .6, 't'); o.caja(.3, -.3, 1, 7, .3, 2.4); }); o.texto('PARROQUIA NTRA. SRA. DEL ROSARIO', .3, 7.75, .22, .34, { col: '#5a4630', font: '600 90px Georgia, serif', luz: 0 }); } })),
  // El Carmen: fachada almagra entre dos torres, cúpula azul, frente al jardín de Floridablanca
  ig_carmen: deIglesia('ig_carmen', () => ({
    huella: H_IG.carmen, fach: [H_IG.carmen[3], H_IG.carmen[0]], fondo: 52, h: 9.6, muro: '#c9775a', lat: '#ddcfb2', trim: '#ecdfc4', teja: '#33608f', nave: [12, 15.6, 18.8], cru: { z: -38, l: 26, w: 11 }, cup: { z: -38, R: 6, y: 18, tambor: 4, alto: 5.8, linterna: 3.6 },
    torres: [-1, 1].map(s => ({ x: s * 11.3, z: -2.4, l: 6, h: 31, cuerpos: 2, remate: 'cupulin' })), hast: [16.6, 15.6, 21, 'm'], pil: [-7.8, -4.4, 4.4, 7.8], medio: 10, port: [{ h: 12.4, w: 3 }], rem: [-7.4, 7.4],
    huecos: [{ t: 'm', x: 0, y: 12.4, w: 2.2, h: 2.6, cel: GOT }, { t: 'r', x: -6, y: 11.2, w: 1.3, h: 2.2 }, { t: 'r', x: 6, y: 11.2, w: 1.3, h: 2.2 }, { t: 'a', x: -6.1, y: .1, w: 1.7, h: 3.6, cel: PUE }, { t: 'a', x: 6.1, y: .1, w: 1.7, h: 3.6, cel: PUE }], extra: o => o.con('#ecdfc4', LISO, () => o.escudo(0, 16.4, .2, 2.4)) })),
  // San Bartolomé - Santa María: fachada decimonónica de piedra, cúpula sobre el crucero
  ig_bartolome: deIglesia('ig_bartolome', () => ({
    huella: H_IG.bartolome, fach: [H_IG.bartolome[1], H_IG.bartolome[2]], fondo: 47, h: 10, muro: '#dcc6a0', trim: '#e6d9bd', teja: '#35639a', nave: [11.4, 15.2, 18.2], cru: { z: -33, l: 25, w: 11 }, cup: { z: -33, R: 5.8, y: 17.4, tambor: 3.6, alto: 5.4, linterna: 3.2 },
    hast: [22.4, 13.6, 17.8, 'r'], capa: LISO, pil: [-10.6, -6.4, -3.6, 3.6, 6.4, 10.6], medio: 8.2, torres: [{ x: -8.7, z: -2.6, l: 5, h: 21, cuerpos: 1, remate: 'plano' }],
    huecos: [{ t: 'a', x: 0, y: .1, w: 3.2, h: 6.2, cel: PUE, marco: .45, sal: .35, clave: 1 }, { t: 'a', x: -8.5, y: .1, w: 1.8, h: 4, cel: PUE, fr: 't' }, { t: 'a', x: 8.5, y: .1, w: 1.8, h: 4, cel: PUE, fr: 't' }, { t: 'a', x: 0, y: 9.4, w: 2.4, h: 3.4, cel: GOT }, { t: 'r', x: -8.5, y: 9.6, w: 1.5, h: 2.6, cel: GOT }, { t: 'r', x: 8.5, y: 9.6, w: 1.5, h: 2.6, cel: GOT }],
    extra: o => o.con('#e6d9bd', LISO, () => { o.fronton(0, 14, 13, 3, .6, 't'); o.estatua(0, 17, .1, 2.2); for (const s of [-1, 1]) o.jarron(s * 9.8, 13.7, 0, 2); }) })),
  // San Juan Bautista: neoclásica, dos torres salientes y gran cúpula
  ig_juan: deIglesia('ig_juan', () => ({
    huella: H_IG.juan, fach: [H_IG.juan[1], H_IG.juan[6]], fondo: 52, h: 9.8, muro: '#e4c493', trim: '#eadfc8', teja: '#33608f', nave: [11, 15, 18], cru: { z: -36, l: 24, w: 11 }, cup: { z: -36, R: 5.8, y: 17.4, tambor: 3.8, alto: 5.6, linterna: 3.4 },
    torres: [-1, 1].map(s => ({ x: s * 8.45, z: -3.2, l: 6.6, h: 28, cuerpos: 2, remate: 'chapitel', teja: '#3b6796' })), hast: [10.4, 14.4, 18.2, 't'], zf: -2.6, ini: 3.4, pil: [-4.7, -2.5, 2.5, 4.7], medio: 9,
    huecos: [{ t: 'a', x: 0, y: .1, w: 2.8, h: 5.4, cel: PUE, marco: .4, sal: .3, fr: 't' }, { t: 'a', x: 0, y: 9.9, w: 2, h: 3.4, cel: GOT }], extra: o => o.con('#eadfc8', LISO, () => { o.escudo(0, 15, -2.6, 1.9); }) })),
  // San Nicolás de Bari: fachada barroca ocre con portada de mármol y torre a un lado
  ig_nicolas: deIglesia('ig_nicolas', () => ({
    huella: H_IG.nicolas, fach: [H_IG.nicolas[6], H_IG.nicolas[7]], fondo: 38, h: 9.4, muro: '#dfae6c', trim: '#e9dcc0', teja: '#33608f', nave: [10, 14.4, 17.2], cru: { z: -25, l: 20, w: 9 }, cup: { z: -25, R: 5.2, y: 16.4, tambor: 3.4, alto: 5, linterna: 3.2 },
    torres: [{ x: -12.8, z: -2.6, l: 5, h: 25, cuerpos: 2, remate: 'cupulin' }], hast: [20.2, 13.2, 18.4, 'm'], pil: [-9.6, -5.2, 5.2, 9.6], medio: 8.8, rem: [-9.4, 9.4], port: [{ h: 12.4, w: 2.8 }], huecos: [{ t: 'o', x: 0, y: 14.4, w: 2, cel: GOT }, { t: 'r', x: -7.4, y: 3.2, w: 1.3, h: 2.4, cel: MAD }, { t: 'r', x: 7.4, y: 3.2, w: 1.3, h: 2.4, cel: MAD }] })),
  // San Lorenzo: neoclásica de Ventura Rodríguez, torres cortas de ladrillo y cúpula central
  ig_lorenzo: deIglesia('ig_lorenzo', () => ({
    huella: H_IG.lorenzo, fach: [H_IG.lorenzo[0], H_IG.lorenzo[1]], fondo: 45, h: 10, muro: '#c78e68', capa: LADRILLO, trim: '#e2d2ae', teja: '#3b6796', nave: [11, 15, 17.8], cru: { z: -25, l: 21, w: 12 }, cup: { z: -25, R: 6.2, y: 17.2, tambor: 4, alto: 5.8, linterna: 3.6 },
    torres: [-1, 1].map(s => ({ x: s * 7.6, z: -2.2, l: 5, h: 21, cuerpos: 1, remate: 'plano' })), hast: [10.4, 13.6, 17.2, 't'], pil: [-4.7, -2.7, 2.7, 4.7], medio: 8.6, huecos: [{ t: 'a', x: 0, y: .1, w: 2.8, h: 5.6, cel: PUE, marco: .4, sal: .3, fr: 't' }, { t: 'a', x: 0, y: 9.4, w: 2, h: 3, cel: GOT }] })),
  // La Merced: barroca, portada con columnas salomónicas, junto a la Universidad
  ig_merced: deIglesia('ig_merced', () => ({
    huella: H_IG.merced, fach: [H_IG.merced[1], H_IG.merced[2]], fondo: 58, h: 9.6, muro: '#dfc292', trim: '#e9dcc0', teja: '#33608f', nave: [10.6, 14.8, 17.6], xn: -.6, cru: { z: -40, l: 19, w: 10 }, cup: { z: -40, R: 5.4, y: 16.8, tambor: 3.2, alto: 5, linterna: 3 },
    hast: [19.6, 13.4, 18.8, 'm'], pil: [-9.2, -4.9, 4.9, 9.2], medio: 9.2, rem: [-8.8, 8.8], port: [{ h: 13, w: 2.9 }], huecos: [{ t: 'o', x: 0, y: 14.8, w: 2.1, cel: GOT }, { t: 'r', x: -7, y: 4, w: 1.2, h: 2.4 }, { t: 'r', x: 7, y: 4, w: 1.2, h: 2.4 }] })),
  // El Palmar: La Purísima
  ig_palmar: deIglesia('ig_palmar', () => ({
    huella: H_IG.palmar, fach: [H_IG.palmar[0], H_IG.palmar[1]], fondo: 33, h: 8, muro: '#e9cd97', trim: '#f0e6d0', teja: '#2f6aa8', nave: [10, 12.6, 15.4], cru: { z: -22, l: 24, w: 9 }, cup: { z: -22, R: 4.8, y: 14.6, tambor: 2.8, alto: 4.4, linterna: 2.6 },
    torres: [{ x: 9.8, z: -2.6, l: 5.6, h: 29, cuerpos: 2, reloj: true, remate: 'cupulin' }, { x: -9.8, z: -2.6, l: 5.6, h: 17, cuerpos: 1, remate: 'plano' }], hast: [14, 11.8, 16, 'c'], pil: [-6.6, -3.2, 3.2, 6.6], medio: 7.6,
    huecos: [{ t: 'a', x: 0, y: .1, w: 2.8, h: 5, cel: PUE, marco: .4, sal: .3, fr: 'c' }, { t: 'o', x: 0, y: 11.6, w: 2.1, cel: GOT }] })),
  // Eremitorio de la Luz: encalado, sencillo, con espadaña
  convento_luz: deIglesia('convento_luz', () => ({
    huella: H_IG.luz, fach: [H_IG.luz[1], H_IG.luz[4]], fondo: 25, h: 5.2, muro: '#f1ebdc', trim: '#dcb27c', teja: '#8a5a3e', nave: [7, 7.8, 10], ven: 'r', liso: true, hast: [8.4, 7.8, 10.8, 't'], zf: 3.35, cup: { z: -19, R: 2.7, y: 9.4, tambor: 1.2, alto: 2.4, linterna: 0, capaT: TEJA },
    huecos: [{ t: 'a', x: 0, y: .1, w: 2, h: 3.4, cel: PUE, marco: .25 }, { t: 'o', x: 0, y: 6.4, w: 1.1, cel: GOT }], extra: o => { espadana(o, 0, 10, 2.8, 3.4, 4.2, 1, '#f1ebdc', '#dcb27c'); } })),
  // Santa Catalina del Monte: convento franciscano, ocre y ladrillo, espadaña doble
  convento_catalina: deIglesia('convento_catalina', () => ({
    huella: H_IG.catalina, fach: [H_IG.catalina[11], H_IG.catalina[12]], fondo: 26, h: 7, muro: '#e6c08a', trim: '#f0e4c8', teja: '#b5714a', nave: [8.4, 10.4, 13], xn: 0, ven: 'r', liso: true, hast: [9, 10.4, 13.8, 't'], pil: [-4, 4], medio: 6.6,
    huecos: [{ t: 'a', x: 0, y: .1, w: 2.4, h: 4.2, cel: PUE, marco: .35, sal: .25, fr: 'c' }, { t: 'r', x: 0, y: 7.4, w: 1.3, h: 2, cel: GOT }], extra: o => { espadana(o, 0, 13.2, -.4, 4.6, 5.6, 2, '#e6c08a', '#f0e4c8'); } })),
};
const t0 = '#e3d0a8';

// ═════════════════════════════ 5. COMERCIO ═════════════════════════════
const LETRA = { // letras macizas del rótulo de IKEA (alto 1)
  I: [.42, [[.06, 0], [.36, 0], [.36, 1], [.06, 1]]], K: [.98, [[.06, 0], [.36, 0], [.36, .36], [.62, 0], [.98, 0], [.62, .52], [.94, 1], [.6, 1], [.36, .66], [.36, 1], [.06, 1]]],
  E: [.8, [[.06, 0], [.76, 0], [.76, .24], [.36, .24], [.36, .39], [.7, .39], [.7, .61], [.36, .61], [.36, .76], [.76, .76], [.76, 1], [.06, 1]]], A: [1.0, [[0, 0], [.31, 0], [.37, .18], [.65, .18], [.71, 0], [1.02, 0], [.67, 1], [.35, 1]], [[.44, .4], [.58, .4], [.51, .66]]],
};
function letrasIkea(o, x, y, z, h, col = '#efc21a') { let w = 0; const T = [...'IKEA']; for (const t of T) w += LETRA[t][0] + .06; let cx = x - w * h / 2; o.con(col, LISO, () => { for (const t of T) { const [a, p, k] = LETRA[t], m = q => q.map(v => [cx + v[0] * h, y + v[1] * h]); o.extru(m(p), z, z + .45, { agujeros: k ? [m(k)] : [] }); cx += (a + .06) * h; } }); }
const H_IKEA = [[-95.5, 28.2], [-97.8, 31.7], [-15.3, 97.2], [5.8, 71.3], [15.5, 79.8], [69.7, 11.5], [59.6, 3.4], [94.3, -41.9], [26.5, -95.7], [7.2, -71.5], [-9, -84.2]];
/** Equipos de clima, claraboyas y conductos en una cubierta plana. */
function azotea(o, poly, y, n, semilla = 5) {
  const r = azar(semilla), xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), a = min(...xs), b = max(...xs), c = min(...zs), d = max(...zs), P = desplaza(planta(poly), -7);
  const dentro = (x, z) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; };
  let t = 0; while (n > 0 && t++ < 600) { const x = a + r() * (b - a), z = c + r() * (d - c); if (!dentro(x, z)) continue; n--; const g = r(); if (g < .55) o.con('#c9ccca', CHAPA, () => { o.caja(x, y, z, 5 + r() * 4, 1.8 + r(), 2.6 + r() * 2); o.con('#6d7274', LISO, () => o.caja(x, y + 2.9, z, 1.6, .3, 1.6)); }); else if (g < .8) o.con('#dfe9ee', LISO, () => o.tronco(x, y, z, 6, 6, 4.6, 4.6, 1)); else o.con('#b7bbba', LISO, () => o.caja(x, y + .3, z, 12 + r() * 10, .8, .9)); }
}
function buildIkea(q) {
  const o = new Obra(q), P = planta(H_IKEA), az = '#1a4180', am = '#efc21a', H = 15;
  o.con('#8f9294', HORMIGON, () => o.prisma(P, -7, .4, false)); o.con(az, CHAPA, () => { o.prisma(P, .4, H, false); o.prisma(planta(desplaza(P, -.5)).reverse(), H - 1.4, H, false); }); o.con('#83878a', LISO, () => o.tapa(desplaza(P, -.5), H - .9)); o.con('#0a4a92', LISO, () => o.moldura(P, [[0, H - .35], [.12, H - .35], [.12, H], [-.5, H]]));
  azotea(o, H_IKEA, H - .9, 26, 3);
  // cubierta fotovoltaica, por bloques según la ortofoto
  for (const B of [[[-466, 4781], [-406, 4735], [-417, 4721], [-479, 4767]], [[-482, 4751], [-434, 4712], [-448, 4695], [-494, 4734]], [[-508, 4704], [-463, 4668], [-476, 4650], [-522, 4687]], [[-525, 4684], [-479, 4647], [-498, 4617], [-548, 4652]], [[-545, 4704], [-530, 4691], [-556, 4657], [-574, 4668]]]) placas(o, planta(B.map(([x, y]) => [x + 491, 4693.7 - y])), H - .85, { ang: .93, paso: 2.6, margen: .8 });
  o.lados(P, (_, l) => { if (l > 60) { letrasIkea(o, l > 120 ? -l * .24 : 0, 4.6, .05, 7.6); } else if (l > 25) { o.con('#083f7e', LISO, () => { for (let i = 0; i < 3; i++) o.caja(-l / 2 + l * (i + .5) / 3, .4, .05, 5, 4.4, .12); }); } });
  // frente al aparcamiento (NO): soportal del parking, cubo de entrada amarillo y banderas
  o.lado([-9, -84.2], [-95.5, 28.2], (_, l) => {
    const n = 14; for (let i = 0; i < n; i++) { const x = -l / 2 + l * (i + .5) / n; if (x > 6 && x < 46) continue; o.vano([[x - 4.2, .4], [x + 4.2, .4], [x + 4.2, 3.6], [x - 4.2, 3.6]], .04, NEGRO); o.con('#e6e8e8', LISO, () => o.caja(x - 5.07, 0, .2, .7, 3.8, .5)); }
    o.en(26, 0, 0, 0, () => {
      o.con(am, CHAPA, () => { o.caja(0, -2, 3, 34, 19, 9); }); o.cortina(-13.5, .3, 13.5, 9.6, 7.56, 9, 3, CUR, 1); o.con('#f4f5f4', LISO, () => { o.caja(0, 4.3, 10.4, 30, .4, 6.4, ''); for (const x of [-13.5, -4.5, 4.5, 13.5]) o.torno([[.16, -2], [.16, 4.3]], { x, z: 13, seg: 8 }); });
      letrasIkea(o, 0, 11, 7.5, 4.4, az); o.texto('ENTRADA', -8, 4.75, 13.65, .9, { col: '#0a55a6' }); o.texto('SALIDA', 8, 4.75, 13.65, .9, { col: '#0a55a6' });
      for (let i = 0; i < 6; i++) { const x = -40 + i * 3.4; o.con('#d8dcde', LISO, () => o.torno([[.09, -3], [.06, 11]], { x, z: 11, seg: 6 })); o.con(i % 2 ? am : az, LISO, () => { o.caja(x + .95, 7.4, 11, 1.7, 3.3, .04, ''); }); }
    });
  });
  // muelles de carga (SE)
  o.lado([69.7, 11.5], [59.6, 3.4], () => {}); o.lado([94.3, -41.9], [26.5, -95.7], (_, l) => { for (let i = 0; i < 9; i++) { const x = -l / 2 + 8 + i * 6; o.con('#d9dcdc', CHAPA, () => o.caja(x, -3.6, .1, 3.8, 4.2, .3)); o.con('#1a1a1a', LISO, () => o.caja(x, .6, .5, 4.6, .4, 1, '')); } });
  return o.grupo('ikea', { foco: '#ffffff', fuerza: .22, ventanas: 1.3 });
}
// ═════════════════════════════ 6. PLAZA DE TOROS ═════════════════════════════
function buildToros(q) {
  const o = new Obra(q), N = o.q ? 72 : 36, R = 51.1, mu = '#e2cfac', tr = '#cdb27a', ba = '#d0b28c', gr = '#86473f', la = '#a0705a', H = 14.6, ext = regular(N, R);
  // un módulo de fachada: puerta apuntada o tronera, óculo de ladrillo, tres ventanas enrejadas y tres huecos altos entre machones de ladrillo
  const alto = (x, n, p = .3) => { for (let k = 0; k < n; k++) { const u = x + (k - (n - 1) / 2) * .98; o.hueco({ t: 'r', x: u, y: 8.6, w: .72, h: 1.9, cel: CANC, prof: -.02, marco: 0 }); o.hueco({ t: n === 3 && k !== 1 ? 'r' : 'a', x: u, y: 11.9, w: .72, h: n === 3 && k !== 1 ? 1.45 : 1.65, cel: NEGRO, prof: -.02, marco: 0 }); }
    o.con(la, LADRILLO, () => { for (let k = 1; k < n; k++) for (const [y, h] of [[8.6, 1.9], [11.9, 1.45]]) o.caja(x + (k - n / 2) * .98, y, .05, .24, h, .1, 'bk'); }); o.con(tr, LISO, () => { for (const y of [8.42, 11.72]) o.caja(x, y, .08, n + .1, .16, .16, 'k'); o.caja(x, 13.5, .05, n * .5, .16, .1, 'k'); }); };
  const oculo = x => { o.hueco({ t: 'o', x, y: 5.75, w: 1, h: 1, cel: NEGRO, prof: -.03, marco: .3, sal: .08, cm: la, n: 16 }); };
  const puerta = (x, w, h) => { o.con(gr, LISO, () => o.extru([[x - w / 2, 0], [x + w / 2, 0], [x + w / 2, h - .35], [x, h], [x - w / 2, h - .35]], 0, .05)); o.con(osc(C(gr), .72), LISO, () => { o.caja(x, .1, .06, .07, h - .5, .05, 'bk'); o.caja(x, h * .62, .06, w, .1, .05, 'k'); }); o.con('#3a2622', LISO, () => { for (const k of [-1, 1]) o.caja(x + k * w * .24, h * .67, .045, w * .36, h * .2, .03, 'bk'); }); };
  const lien = (l, h) => { o.con(mu, LISO, () => o.pano([-l / 2, 4.6, l / 2, h])); o.con(ba, LISO, () => o.pano([-l / 2, -2, l / 2, 4.6])); };
  const bandas = (l, h) => o.con(tr, LISO, () => { for (const [y, g, z] of [[-.4, 1, .14], [4.45, .22, .3], [4.75, .2, .2], [7.35, .3, .26], [11.05, .16, .14]]) o.caja(0, y, z / 2, l, g, z, 'k'); o.caja(0, h - .55, .2, l, .55, .4, 'k'); });
  const dent = (l, y) => o.con(la, LADRILLO, () => { const n = round(l / .62); for (let k = 0; k < n; k++) o.caja(-l / 2 + l * (k + .5) / n, y, .1, .3, .32, .2, 'bk'); });
  o.en(1.5, 0, -1.6, 0, () => {
    o.lados(ext, (_, l, i) => {
      const m = o.q ? 1 : 2;
      lien(l, H); for (let k = 0; k < m; k++) { const x = (k + .5 - m / 2) * l / m; alto(x, 3); oculo(x); if ((i * m + k) % 2) puerta(x, 2.3, 3.7); else o.hueco({ t: 's', f: .28, x, y: 2.9, w: 2.2, h: .85, cel: CANC, prof: -.03, marco: .1, cm: tr, sal: .05 }); }
      bandas(l, H); if (o.q) dent(l, H - .95);
      o.con(tr, LISO, () => { o.caja(-l / 2, 4.6, .16, .62, H - 4.6, .34, 'bk'); o.con(ba, LISO, () => o.caja(-l / 2, -2, .2, .78, 6.5, .44, 'bk')); });
    });
    o.con('#8f8270', LISO, () => { const A = regular(44, 42), B = regular(44, 51.9), D = regular(44, 51.9); for (let i = 0; i < 44; i++) { const j = (i + 1) % 44; o.cara([[A[j][0], 15.7, A[j][1]], [A[i][0], 15.7, A[i][1]], [B[i][0], 14.95, B[i][1]], [B[j][0], 14.95, B[j][1]]]); o.cara([[A[i][0], 15.55, A[i][1]], [A[j][0], 15.55, A[j][1]], [D[j][0], 14.7, D[j][1]], [D[i][0], 14.7, D[i][1]]], null, C('#4a3f36'), LISO); } });
    o.con('#4a3f36', LISO, () => o.torno([[51.95, 14.68], [51.95, 14.98]], { seg: 44, suave: 0 })); o.con('#5c6b48', LISO, () => o.torno([[41.95, 15.75], [41.95, 14.7]], { seg: 44, suave: 0 }));
    o.en(0, 0, 0, 0, () => {
  // ruedo (césped en las fotos y en la ortofoto), barrera y callejón
  o.con('#5a6f45', CESPED, () => o.tapa(regular(48, 28.4), .1)); o.con('#f4f1ea', LISO, () => { for (const r of [17, 21]) for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, b = (i + 1) / 48 * TAU, P = (k, t) => [k * sin(t), .13, k * cos(t)]; o.cara([P(r, a), P(r + .16, a), P(r + .16, b), P(r, b)]); } });
  const cil = (r, y0, y1, col, dentro) => o.con(col, LISO, () => o.torno(dentro ? [[r, y1], [r, y0]] : [[r, y0], [r, y1]], { seg: 48 })); cil(26, .1, 1.45, '#a3231d', true); cil(26.14, .1, 1.45, '#a3231d', false); o.con('#f4f1ea', LISO, () => o.torno([[26.16, 1.45], [25.98, 1.45]], { seg: 48 })); cil(28.4, 0, 2.1, '#c7b48e', true);
  // tendidos de piedra
  const F1 = o.q ? 13 : 7, pr = []; for (let i = 0; i < F1; i++) { const r = 28.4 + i * 14 / F1, y = 2.1 + i * 7.4 / F1; pr.push([r, y], [r + 14 / F1, y]); if (i < F1 - 1) pr.push([r + 14 / F1, y + 7.4 / F1]); } for (const [a0, A, B] of [[-.75 * PI, '#8f4a42', '#b8655c'], [.25 * PI, '#a99c80', '#d2c6aa']]) o.con(B, LISO, () => o.torno(pr.slice().reverse(), { seg: 24, a0, a1: a0 + PI, colFn: k => C(k % 2 ? A : B) })); // sombra: asientos rojos; sol: piedra
  o.con('#a3231d', LISO, () => { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .1; o.en(0, 0, 0, a, () => { o.con('#a89a7c', LISO, () => o.girado(0, 6.0, 35.4, -Math.atan2(7.4, 14), 0, 0, () => o.caja(0, 0, 0, 1.3, .3, 15.6, 'b'))); for (const x of [-.7, .7]) o.girado(x, 6.2, 35.4, -Math.atan2(7.4, 14), 0, 0, () => { o.caja(0, .8, 0, .06, .06, 15, ''); for (let k = -3; k <= 3; k++) o.caja(0, 0, k * 2.4, .05, .85, .05, 'bt'); }); }); } });
  // gradas cubiertas: dos pisos de columnas doradas de fundición con antepecho
  cil(42.4, 9.0, 10.4, '#c9b48c', true); o.con('#b9ab90', LISO, () => o.torno([[52.4, 13.4], [50.4, 13.4], [50.4, 12.6], [48, 12.6], [48, 11.6], [45.4, 11.6], [45.4, 10.4], [42.4, 10.4]], { seg: 44 })); cil(52.4, 10, 15.4, '#cdb48a', true);
  o.con('#b08a45', LISO, () => { for (let i = 0; i < 44; i++) o.en(0, 0, 0, i / 44 * TAU, () => { o.torno([[.1, 10.4], [.08, 15], [.2, 15.4]], { z: 42.7, seg: 6 }); o.caja(0, 15.2, 42.7, 6.1, .3, .2, ''); }); });
  o.con('#6d4a30', LISO, () => { for (let i = 0; i < 44; i++) o.en(0, 0, 0, (i + .5) / 44 * TAU, () => o.enrejado(-3.05, 10.4, 3.05, 11.3, 42.65, '#6d4a30')); });
    }, .957);
  });
  // cuerpo de la puerta grande, según la planta del Catastro: 13 m de frente, tres calles, almenillas y rótulo en frontón
  const T = [[-31.5, 42.1], [-20.3, 48.6]], t = 15.9, fr = (l, cal) => { lien(l, t); bandas(l, t); dent(l, t - .95); const w = l / cal.length; cal.forEach((n, i) => { const x = -l / 2 + w * (i + .5); alto(x, n); if (n === 3 && cal.length > 1) { puerta(x, 3.1, 4.3); o.con('#cf9b78', LISO, () => o.extru([[x - 1.95, 4.2], [x - 1.55, 4.2], [x, 5], [x + 1.55, 4.2], [x + 1.95, 4.2], [x + 1.95, 6.3], [x, 7.2], [x - 1.95, 6.3]], 0, .32)); o.texto('PLAZA DE TOROS', x, 5.75, .34, .5, { col: '#6e2f28', font: '700 90px Georgia, serif', ancho: 3.4, luz: .2 }); o.texto('1887 · 1987', x, 5.25, .34, .32, { col: '#6e2f28', font: '700 90px Georgia, serif', luz: .2 }); } else { oculo(x); puerta(x, 1.35, 3.6); } });
    o.con(tr, LISO, () => { for (let i = 0; i <= cal.length; i++) { const x = -l / 2 + w * i; o.caja(x, 4.6, .18, .8, t - 4, .4, 'bk'); o.con(ba, LISO, () => o.caja(x, -2, .24, .95, 6.5, .52, 'bk')); o.caja(x, t, -.1, .9, .5, .9, 'b'); o.tronco(x, t + .5, -.1, .9, .9, .1, .1, .7); } }); o.con(mu, LISO, () => { const n = round(l / .95); for (let k = 0; k < n; k++) o.caja(-l / 2 + l * (k + .5) / n, t, -.2, .5, .42, .3, 'b'); }); };
  o.lado(T[0], T[1], (_, l) => { fr(l, [2, 3, 2]); for (const s of [-1, 1]) o.en(s * l / 2, 0, -3.4, s * PI / 2, () => fr(6.8, [3])); o.con('#a59a86', LISO, () => o.caja(0, t - .4, -5, l, .3, 10, '')); o.en(0, 0, -10, PI, () => o.con(mu, LISO, () => o.pano([-l / 2, 10, l / 2, t + .3])));
    if (o.q) for (const x of [-l / 6, l / 6]) { o.con('#22201d', LISO, () => { o.caja(x, 4.1, .6, .05, .05, 1.1, ''); o.tronco(x, 3.3, 1.05, .2, .2, .34, .34, .6); }); o.con('#fff0c8', LISO, () => o.tronco(x, 3.34, 1.05, .16, .16, .28, .28, .5)); } });
  return o.grupo('toros', { foco: '#ffcf98', fuerza: .3 });
}

// ═════════════════════════════ 6b. PALACIOS Y EDIFICIOS CIVILES ═════════════════════════════
/**
 * Cuerpo de palacio sobre una planta. c.plantas: [{ y, w, h, t, cel, marco, sal, fr, bal, reja, alf, clave }]; c.lados(i,l) -> false (medianera) | objeto que sustituye valores.
 */
function palacio(o, poly, c) {
  const P = planta(poly), H = c.h, trim = c.trim || '#efe6d2';
  o.con(c.muro, c.capa ?? LISO, () => o.lados(P, (_, l, i) => {
    const e = c.lados ? c.lados(i, l, P) : {}; const L = e === false ? null : { ...c, ...e }; if (!L || l < 4) { o.pano([-l / 2, -3, l / 2, H]); return; }
    const mg = L.margen ?? 1.6, n = max(1, round((l - 2 * mg) / L.paso)), w = (l - 2 * mg) / n, hs = [];
    for (let k = 0; k < n; k++) { const x = -l / 2 + mg + w * (k + .5); if (L.hueco && abs(x - (L.hx || 0)) < L.hueco / 2) continue; for (const q of L.plantas) hs.push({ cm: trim, prof: .32, ...q, x }); }
    o.pano([-l / 2, -3, l / 2, H], hs);
    if (L.fn) L.fn(o, l, n, w);
    if (c.cadenas) o.con(trim, c.capaCad ?? LISO, () => { for (const s of [-1, 1]) for (let y = 0; y < H - 1; y += .9) o.caja(s * (l / 2 - (round(y / .9) % 2 ? .35 : .5)), y, .05, round(y / .9) % 2 ? .7 : 1, .82, .12, 'bk'); });
  }));
  o.con(trim, LISO, () => { if (c.zocalo !== 0) o.faja(P, -.6, (c.zocalo || 1) + .6, .12); for (const y of c.impostas || []) o.faja(P, y, .3, .18); o.cornisa(P, H - .5, c.hc || .7, c.vc || .65); });
  if (c.patio) { const Q0 = planta(c.patio).reverse(); void Q0; }
}
const H_AYTO = [[-25.4, 8.7], [-27.8, 16.1], [18.8, 20.8], [24, -19.8], [23.6, -21.5], [22.1, -23], [20.1, -23.6], [-24.2, -11.5]];
function buildAyuntamiento(q) {
  const o = new Obra(q), muro = '#ecd9a9', trim = '#f1eadb', H = 15.4;
  palacio(o, H_AYTO, { h: H, muro, trim, paso: 3.9, impostas: [5.4], vc: .9, hc: 1,
    plantas: [{ y: .9, w: 1.5, h: 3.2, t: 'a', marco: .22, reja: 1 }, { y: 6.2, w: 1.35, h: 3.1, marco: .25, sal: .16, fr: 't', bal: 1 }, { y: 11.6, w: 1.2, h: 1.7, marco: .2, alf: 1 }],
    lados: (i, l, P) => { const a = P[i], b = P[(i + 1) % P.length]; if (a[0] < -24 && b[0] < -24) return false; return l > 46 ? { hueco: 15.4 } : {}; } });
  o.con('#b5714a', TEJA, () => {}); o.faldones(H_AYTO, H + .55, 1.6, 5, { vuelo: .2 });
  // cuerpo central: planta baja almohadillada con tres arcos, orden corintio y frontón con el reloj
  o.lado(H_AYTO[1], H_AYTO[2], () => {
    const w = 15.6; o.con('#e9dfc8', PIEDRA, () => { const hs = [-4.4, 0, 4.4].map(x => ({ t: 'a', x, y: .1, w: 2.4, h: 4.4, cel: x ? CANC : PUE, prof: .9, marco: .3, cm: trim, clave: 1 })); o.en(0, 0, 1.5, 0, () => o.pano([-w / 2, -3, w / 2, 5.6], hs)); for (const s of [-1, 1]) o.caja(s * (w / 2 - .4), -3, .75, .8, 8.6, 1.5, 'bk'); o.caja(0, 5.35, .75, w, .3, 1.5, 'k'); });
    o.con(muro, LISO, () => o.en(0, 0, .4, 0, () => o.pano([-w / 2, 5.6, w / 2, H], [-4.4, 0, 4.4].flatMap(x => [{ t: 'a', x, y: 6, w: 1.8, h: 3.9, marco: .28, cm: trim, prof: .3, fr: 't' }, { t: 'r', x, y: 11.8, w: 1.4, h: 1.7, marco: .2, cm: trim, prof: .3 }]))));
    o.con(trim, LISO, () => {
      o.cornisa([[-w / 2, 1.5], [w / 2, 1.5]], 5.4, .55, .5, false); o.caja(0, 5.9, 1, w + .8, .12, 2.6, ''); for (const x of [-6.6, -2.2, 2.2, 6.6]) o.columna(x, 6, 1.45, 8.2, .5); for (const x of [-6.6, 6.6]) o.pilastra(x, 6, .9, 8.2, .3);
      o.caja(0, 14.2, 1, w - .6, 1.2, 1.95, ''); o.cornisa([[-w / 2 + .1, 1.95], [w / 2 - .1, 1.95]], 15.3, .75, .7, false); o.fronton(0, 16, w + .6, 3.7, 2.4, 't');
      // reloj en el tímpano, alegorías femeninas y remate
      o.extru(Obra.contorno({ t: 'o', x: 0, y: 17.6, w: 2 }, .25), 1, 1.35, { agujeros: [Obra.contorno({ t: 'o', x: 0, y: 17.6, w: 2 })] }); o.estatua(-3.1, 16.2, 1.6, 2.1, .3); o.estatua(3.1, 16.2, 1.6, 2.1, -.3); for (const x of [-7, 7]) o.jarron(x, 16.1, 1.2, 1.4); o.caja(0, 19.5, 1.2, 1.2, .7, 1.2); o.escudo(0, 20.1, 1.1, 1.9);
      // campanas del carillón
      for (const s of [-.7, .7]) o.caja(s, 22, .6, .12, 1.6, .12); o.caja(0, 23.5, .6, 1.7, .14, .3, '');
    });
    o.con('#7a6a34', LISO, () => o.torno([[.45, 22.4], [.36, 22.6], [.26, 23.1], [0, 23.4]], { z: .6, seg: 8 })); o.vano(Obra.contorno({ t: 'o', x: 0, y: 17.6, w: 2 }), 1.2, RELOJ);
    o.verja([[-w / 2 + .1, 1.6], [-w / 2 + .1, 2.25], [w / 2 - .1, 2.25], [w / 2 - .1, 1.6]], 6, 1.05, false);
    // banderas del balcón
    for (const [x, c1, c2] of [[-1.4, '#b01c24', '#eac23a'], [0, '#8c1f3a', '#8c1f3a'], [1.4, '#1f3f9a', '#1f3f9a']]) { o.girado(x, 6.9, 2.2, .8, 0, 0, () => { o.con('#d9d5c8', LISO, () => o.caja(0, 0, 0, .06, 3.4, .06, '')); o.con(c1, LISO, () => o.caja(.02, 1.5, -.35, .05, 1.8, .6, '')); o.con(c2, LISO, () => o.caja(.02, 1.95, -.35, .07, .9, .62, '')); }); }
    o.texto('AYUNTAMIENTO DE MURCIA', 0, 14.55, 2.0, .62, { col: '#4a3c28', font: '700 90px Georgia, serif', luz: 0 });
  });
  return o.grupo('ayuntamiento', { fuerza: .34 });
}
// Edificio Moneo (anexo del Ayuntamiento): el "retablo" de pilares irregulares frente a la Catedral
function buildRomea(q) {
  const o = new Obra(q), muro = '#b27a5b', trim = '#e2d6c0', P = [[19.8, -31.1], [-17.2, -32.7], [-19.7, 31], [17.2, 32.8]], H = 13.4;
  palacio(o, P, { h: H, muro, trim, paso: 3.9, impostas: [7.6], zocalo: 1.9, plantas: [{ y: 2.25, w: 1.9, h: 4.6, t: 'a', marco: .12, sal: .05, cm: '#a46c50', prof: .4 }, { y: 8.7, w: 1.35, h: 2.9, t: 'a', marco: .14, sal: .06 }], lados: (i, l, p) => (p[i][1] > 30 && p[(i + 1) % 4][1] > 30 ? { hueco: 20 } : {}) });
  o.faldones(P, H + .4, 1.4, 5, { vuelo: .5 });
  o.lado(P[2], P[3], (_, l) => {
    const w = 20; o.en(0, 0, 1.1, 0, () => {
      o.con(muro, LISO, () => { o.pano([-w / 2, -2, w / 2, 14.6], [...[-4.6, 0, 4.6].map(x => ({ t: 'a', x, y: .1, w: 2.7, h: 4.6, cel: PUEV, marco: .32, cm: trim, sal: .2, clave: 1, prof: .5 })), ...[-4.6, 0, 4.6].map(x => ({ t: 'a', x, y: 6.3, w: 2.3, h: 4.2, cel: VEN, marco: .3, cm: trim, sal: .22, clave: 1, prof: .45 })), ...[-8.4, 8.4].flatMap(x => [{ t: 'r', x, y: 1, w: 1.4, h: 3, cel: VEN, marco: .22, cm: trim }, { t: 'r', x, y: 6.4, w: 1.4, h: 3.2, cel: VEN, marco: .24, cm: trim, fr: 't', bal: 1 }])]); for (const s of [-1, 1]) o.caja(s * (w / 2 - .3), -2, -.9, .6, 16.6, 1.8, 'bk'); o.caja(0, 14.3, -1.2, w, .3, 2.4, 'k'); });
      o.con(trim, LISO, () => {
        for (const x of [-6.9, -2.3, 2.3, 6.9]) { o.pilastra(x, 0, .8, 5.2, .22, 0); o.columna(x, 6, .4, 6.2, .36, { seg: 10 }); } o.cornisa([[-w / 2, 0], [w / 2, 0]], 5.2, .6, .5, false); o.caja(0, 12.2, .35, w - 4.6, .9, .8, 'k'); o.cornisa([[-w / 2, 0], [w / 2, 0]], 12.9, .7, .8, false);
        // bustos de músicos en medallones sobre los balcones
        for (const x of [-4.6, 0, 4.6]) { o.extru(Obra.contorno({ t: 'o', x, y: 11.6, w: 1.1 }, .18), 0, .22, { agujeros: [Obra.contorno({ t: 'o', x, y: 11.6, w: 1.1 })] }); o.en(x, 11.15, .12, 0, () => { o.torno([[.32, 0], [.28, .2], [.09, .34], [.09, .42], [.2, .56], [.2, .74], [0, .9]], { seg: 7 }); }); }
        // ático con el nombre y remate escultórico
        o.caja(0, 14.4, -.4, 11, 2.0, .9); o.cornisa([[-5.5, .05], [5.5, .05]], 16.2, .5, .45, false); o.fronton(0, 16.6, 5, 1.3, .5, 'c'); o.escudo(0, 17.2, .3, 2.0); o.estatua(-2, 16.7, 0, 2, .3); o.estatua(2, 16.7, 0, 2, -.3); for (const x of [-9.6, -6.6, 6.6, 9.6]) o.jarron(x, 14.5, -.4, 1.6);
        o.balaustrada([[-9.9, -.3], [-5.6, -.3]], 14.5, { h: .9, cerrado: false, ped: 5, simple: true }); o.balaustrada([[5.6, -.3], [9.9, -.3]], 14.5, { h: .9, cerrado: false, ped: 5, simple: true }); for (let i = 0; i < 3; i++) o.caja(0, -.3 + i * .15 - .15, 1.6 - i * .35, 17 - i * .5, .16, 3.2 - i * .7);
      });
      // marquesina modernista de hierro y vidrio
      o.con('#2a3a33', LISO, () => { o.caja(0, 5.02, 1.35, 13.6, .1, 2.6, ''); o.caja(0, 4.8, 2.65, 13.8, .42, .06, ''); for (const x of [-6.6, -2.3, 2.3, 6.6]) o.girado(x, 6.6, .3, 1.05, 0, 0, () => o.caja(0, 0, 0, .05, 2.6, .05, '')); }); for (const x of [-4.6, 0, 4.6]) o.verja([[x - 1.6, .1], [x - 1.6, .9], [x + 1.6, .9], [x + 1.6, .1]], 6.05, 1.05, false);
      o.texto('TEATRO ROMEA', 0, 15.0, .08, .95, { col: '#7a4a2a', font: '700 100px Georgia, serif', luz: .4 });
    }); void l;
  });
  // cubierta de la sala y caja escénica
  o.en(.1, 0, 0, .04, () => { o.con('#dcb48f', LISO, () => { o.prisma(rectp(-14, -27, 14, -9), H, 24, true); o.con(trim, LISO, () => o.cornisa(rectp(-14, -27, 14, -9), 23.5, .6, .45)); }); o.piramide(rectp(-14, -27, 14, -9), 24.1, 3, 0, -18); o.en(0, 0, 0, PI / 2, () => o.dosAguas(-22, -12, 9, 12, 15.6, 19, { colH: muro })); o.con(muro, LISO, () => o.prisma(rectp(-12, -9, 12, 22), H, 15.7, false)); });
  return o.grupo('romea', { fuerza: .34 });
}
const H_CASINO = [[-19.9, -3.9], [-37.4, .3], [-33.1, 18.2], [-24.5, 14.6], [-15.7, 12.9], [-14, 11.1], [-10.1, 28.8], [13.5, 21], [14.5, 20], [12.8, 13.5], [32.1, 7.2], [30.4, .1], [14.8, 4.4], [11.7, -6.9], [27.3, -10.9], [29.8, -1.2], [34, -2.4], [30, -11.7], [25.5, -28.5], [-14.6, -17.9], [-11.8, -9], [-20.4, -6.1]];
function buildCasino(q) {
  const o = new Obra(q), pie = '#cdbfa6', trim = '#ddd1ba', H = 12.6, V = [{ y: 1.2, w: 1.3, h: 2.6, marco: .2, reja: 1 }, { y: 6.6, w: 1.3, h: 2.8, marco: .2, bal: 1 }];
  palacio(o, H_CASINO.map(p => p[0] < -32 ? [p[0] + 1, p[1] - .24] : p), { h: H, muro: '#dcb98c', trim, paso: 4.4, impostas: [5.4], plantas: V, lados: (i, l, P) => (P[i][0] < -32 && P[(i + 1) % P.length][0] < -32 ? false : {}) }); o.con('#b9a68c', LISO, () => o.tapa(planta(H_CASINO), H + .1));
  // fachada de Trapería (Pedro Cerdán), leída en foto: zócalo de mármol rojo, dos escaparates de madera con columna de hierro, portada almohadillada con óculo bajo balcón volado, y cinco arcos altos con cariátides
  o.lado([-37.4, .3], [-33.1, 18.2], (_, l) => o.en(0, 0, .1, 0, () => {
    const h2 = 13.4, rojo = '#7a4a42', ma = '#5b3a29', st = '#c4baa6', xs = [-6.35, -3.35, 3.35, 6.35], esc = [-1, 1].map(k => ({ t: 'r', x: k * 4.85, y: 1.55, w: 4.5, h: 4.75 })), arc = xs.map(x => ({ t: 'a', x, y: 8.3, w: 1.55, h: 3.3 })), cen = { t: 'a', x: 0, y: 8.3, w: 2.1, h: 3.2 }, pta = { t: 'r', x: 0, y: .05, w: 2.6, h: 3.2 };
    o.con(st, LISO, () => o.extru([[-l / 2, -2], [l / 2, -2], [l / 2, h2], [-l / 2, h2]], -1, 0, { agujeros: [...esc, ...arc, cen, pta].map(h => Obra.contorno(h)) }));
    o.hueco({ ...pta, cel: CANC, prof: .8, marco: 0 }); for (const h of arc) o.hueco({ ...h, cel: MAD, prof: .35, marco: .24, sal: .16, cm: trim }); o.hueco({ ...cen, cel: MADL, prof: .35, marco: .26, sal: .18, cm: trim });
    o.con(rojo, LISO, () => { for (const k of [-1, 1]) { o.caja(k * 5.75, -2, .1, l - 11.5, 3.4, .36, 'bk'); o.caja(k * 5.75, 1.3, .16, l - 11.4, .2, .5, 'k'); o.caja(k * (l / 2 - 1.05), 1.4, .1, 2.1, .95, .4, 'k'); } });
    for (const h of esc) { // escaparate: carpintería, friso tallado, travesaño y columna central de fundición
      o.hueco({ ...h, cel: NEGRO, prof: .4, marco: .06, sal: .02, cm: ma }); o.con(ma, LISO, () => { const x = h.x; o.caja(x, 5.35, -.12, 4.5, .95, .3, 'k'); o.caja(x, 3.95, -.14, 4.5, .2, .22, 'k'); for (const d of [-2.15, -1.05, 1.05, 2.15]) o.caja(x + d, 1.55, -.14, .16, 3.9, .2, 'bk'); o.caja(x, 1.55, -.14, 4.5, .35, .24, 'k'); o.con('#74503a', LISO, () => { if (o.q) for (let k = 0; k < 9; k++) o.caja(x - 2 + k * .5, 5.55, .04, .3, .5, .07, 'bk'); }); });
      o.con('#2b2f33', LISO, () => o.torno([[.2, 1.5], [.2, 1.8], [.13, 2], [.13, 2.6], [.17, 2.7], [.12, 2.8], [.11, 5.1], [.2, 5.35], [.22, 5.5]], { x: h.x, z: .02, seg: 8 })); }
    o.con(trim, LISO, () => {
      // portada
      for (const k of [-1, 1]) { for (let y = 0; y < 4.3; y += .72) o.caja(k * 2, y, .3, 1.15, .64, .62, 'k'); o.caja(k * 2, 4.32, .34, 1.35, .3, .74, ''); o.caja(k * 1.9, 4.6, .16, 1.1, 1.3, .34, 'bk'); o.tronco(k * 2.05, 5.7, .42, .55, .5, .95, .95, 1.2); o.torno([[0, 5.75], [.3, 5.9], [.36, 6.25], [.2, 6.6], [0, 6.7]], { x: k * 2.05, z: .72, seg: 7 }); o.escudo(k * (l / 2 - 1.05), 4.4, .06, 1.1); }
      o.extru([...arcoPts(0, 4.55, 1.95, 1.95, 0, PI, 18), ...arcoPts(0, 4.55, 1.55, 1.55, PI, 0, 18)], 0, .5); o.vano(Obra.contorno({ t: 'o', x: 0, y: 3.75, w: 1.5, h: 1.5 }), .06, MADL); o.extru(arcoPts(0, 4.5, 1.1, 1.1, 0, TAU, 20).slice(0, 20), 0, .3, { agujeros: [arcoPts(0, 4.5, .74, .74, 0, TAU, 20).slice(0, 20).reverse()] });
      o.estatua(0, 3.5, .36, 1.25); o.escudo(0, 6.45, .5, 1.1); o.caja(0, 3.25, .2, 2.7, .28, .5, '');
      // balcón volado, piso noble y cornisa con frontón curvo
      o.cornisa([[-l / 2, 0], [l / 2, 0]], 6.75, .6, .55, false); o.caja(0, 7.05, .7, 5.4, .45, 1.4, ''); o.caja(0, 6.85, .55, 4.8, .2, 1.1, 'b'); o.balaustrada([[-2.6, 1.25], [2.6, 1.25]], 7.5, { h: .85, cerrado: false, ped: 2.6 }); for (const k of [-1, 1]) { o.balaustrada([[k * 2.6, k > 0 ? 1.25 : .1], [k * 2.6, k > 0 ? .1 : 1.25]], 7.5, { h: .85, cerrado: false, ped: 2 }); o.balaustrada([[k > 0 ? 2.7 : -7.4, .16], [k > 0 ? 7.4 : -2.7, .16]], 7.4, { h: .8, cerrado: false, paso: .5, ped: 3 }); }
      for (const x of [-7.35, -4.85, -1.85, 1.85, 4.85, 7.35]) { o.pilastra(x, 8.2, .5, 2.15, .24); o.caja(x, 10.35, .12, .62, 1.9, .24, 'bk'); } for (const x of [-1.85, 1.85]) { o.caja(x, 7.5, .42, .75, 1.7, .6, 'b'); o.estatua(x, 9.2, .42, 2.3); } for (const x of [-6.35, -3.35, 3.35, 6.35]) { o.escudo(x, 11.75, .12, .7); }
      for (const k of [-1, 1]) { o.caja(k * (l / 2 - .95), 7.4, .1, 1.9, 5.2, .22, 'bk'); o.caja(k * (l / 2 - .95), 12.3, .16, 2.1, .3, .4, ''); }
      const c0 = [[-l / 2, 0], [l / 2, 0]]; o.faja(c0, 12.35, .22, .16, false); if (o.q) for (let k = 0; k < 44; k++) o.caja(-l / 2 + l * (k + .5) / 44, 12.72, .16, .2, .24, .32, 'k'); o.cornisa(c0, 12.75, .85, .8, false); o.caja(0, h2, -.45, l, .7, .7, 'b'); o.caja(0, 13.55, .1, 5.8, .3, 1.5, ''); o.fronton(0, 13.8, 5.9, 1.25, .85, 'c'); o.jarron(0, 15, .2, 1.1);
    }); o.texto('CASINO', 0, 6.35, 1.08, .24, { col: '#5a4a34', font: '700 90px Georgia, serif', luz: .2 });
  }));
  // galería acristalada, cúpula del patio árabe y mansarda del salón de baile
  const vid = (x0, x1, z, r) => { for (let k = 0; k < 6; k++) { const a = PI - PI * k / 6, b = PI - PI * (k + 1) / 6, A = [z - r * cos(a), H + .8 + r * .55 * sin(a)], B = [z - r * cos(b), H + .8 + r * .55 * sin(b)]; const n = [0, sin((a + b) / 2), -cos((a + b) / 2)], m = round((x1 - x0) / 4); for (let i = 0; i < m; i++) { const p = x0 + (x1 - x0) * i / m, s = x0 + (x1 - x0) * (i + 1) / m, I = [[p, A], [s, A], [s, B], [p, B]].map((e, j) => o._v(o.v, [e[0], e[1][1], e[1][0]], n, .504 + (j === 1 || j === 2 ? .242 : 0), .504 + (j > 1 ? .242 : 0), [1.7, 1.8, 1.8], 0)); o.v.i.push(I[0], I[1], I[2], I[0], I[2], I[3]); } } };
  o.en(-2, 0, 1.5, .235, () => { vid(-28, 14, 0, 2.6); o.con('#e9e4d8', LISO, () => { for (const s of [-1, 1]) o.caja(-7, H, s * 2.65, 42, .9, .25); }); });
  o.con('#e6cfa2', LISO, () => o.cupula(-22, 5.4, H, 4, { tambor: 2, alto: 2.6, teja: '#7fa0b0', nervio: '#d9b56a', linterna: 0, cruz: false })); o.faldones([[-13, -16.8], [24, -26.8], [27, -14], [-9.5, -5]], H, 3.4, 3.2, { col: '#5d666c', capa: VIDRIADA, vuelo: .2 });
  return o.grupo('casino', { fuerza: .36 });
}
const H_ALMUDI = [[23.6, 8], [29.1, -2.8], [5.2, -15], [-1.7, -4], [-25, -14.3], [-31.1, -2], [10, 18.1], [16.7, 4.9]];
/** Almudí: cantería parda sin enlucir; piso noble con frontones y antepechos de balaustres, y gran portal de medio punto bajo las armas */
/** Palacio Almudí: frente de ocho calles con la puerta en la séptima; ejes, dobles impostas y alturas medidos en una foto de calle. */
function buildAlmudi(q) {
  const o = new Obra(q), muro = '#b9a588', trim = '#c8b697', osc1 = '#a8957a', H = 14.2, P = planta(H_ALMUDI), PU = 14.4, EJ = [-20.3, -15.1, -9.2, -3.6, 1.8, 8, 19.1];
  o.lados(P, (_, l) => {
    const fr = l > 40, V = []; if (fr) for (const x of EJ) { V.push({ t: 'r', x, y: 7.5, w: 1.85, h: 3.3, cel: ESCA, tono: [.5, .5, .52], marco: .24, sal: .14, cm: trim, prof: .35, alto: 1 }); if (x !== -9.2) V.push({ t: 'r', x, y: 1.7, w: 1.8, h: 2.6, cel: ESCA, tono: [.5, .5, .52], marco: .2, sal: .1, cm: trim, prof: .35, reja: 1 }); }
    else { const n = max(0, floor((l - 2) / 5.2)); for (let k = 0; k < n; k++) for (const [y, h] of [[2, 2], [7.8, 2.7]]) V.push({ t: 'r', x: -l / 2 + l * (k + .5) / n, y, w: 1.4, h, cel: VEN, marco: .2, cm: trim, prof: .3 }); }
    o.con(muro, LISO, () => o.pano([-l / 2, -3, l / 2, H], fr ? [...V, { t: 'a', x: PU, y: .05, w: 3, h: 4.8, cel: PUE, prof: .9, tono: [.4, .38, .36] }] : V));
    o.con(trim, LISO, () => {
      o.caja(0, 5.15, .1, l, .35, .22, 'k'); o.caja(0, 6.55, .16, l, .4, .34, 'k'); o.caja(0, 5.5, .04, l, 1.05, .08, 'k'); if (!fr) return;
      EJ.forEach((x, i) => { o.caja(x, 11.05, .2, 2.6, .24, .44, ''); o.fronton(x, 11.3, 2.9, .95, .5, i % 2 ? 'c' : 't'); for (const s of [-1, 1]) { o.pilastra(x + s * 1.35, 7, .36, 4.1, .2); o.pilastra(x + s * 1.45, 0, .36, 5.1, .14); } o.balaustrada([[x - .78, .12], [x + .78, .12]], 7.05, { h: .8, cerrado: false, paso: .3, ped: 9 }); });
      // portada: arco almohadillado entre pilastras, escudo grande con frontón y dos menores
      for (let k = 0; k < 15; k++) { const a = PI * (k + .04) / 15, b = PI * (k + .96) / 15, r = 1.5, R = k % 2 ? 2.35 : 2.15, y = 3.35; o.con(k % 2 ? trim : osc1, LISO, () => o.extru([[PU + r * cos(a), y + r * sin(a)], [PU + R * cos(a), y + R * sin(a)], [PU + R * cos(b), y + R * sin(b)], [PU + r * cos(b), y + r * sin(b)]], 0, .14)); }
      for (const s of [-1, 1]) { for (let y = 0; y < 3.2; y += .56) o.caja(PU + s * 1.9, y, .07, y % 1.12 < .5 ? .8 : 1.05, .5, .14, 'bk'); o.pilastra(PU + s * 2.95, 0, .55, 5.1, .24); o.caja(PU + s * 2.95, 7.9, .1, 1.1, 2, .2, 'k'); o.escudo(PU + s * 2.95, 8.1, .2, 1.5); }
      o.caja(PU, 7.3, .1, 3.2, 3.6, .2, 'k'); o.escudo(PU, 7.6, .2, 2.9); o.caja(PU, 11.1, .2, 3.6, .24, .44, ''); o.fronton(PU, 11.3, 3.9, 1.3, .5, 'c');
      o.con('#a5906f', PIEDRA, () => o.caja(-9.2, 1.7, .06, 2.4, 2.9, .12, 'k')); o.con(osc1, LISO, () => { o.estatua(-9.2, 1.9, .12, 2.3); for (const s of [-1, 1]) o.estatua(-9.2 + s * .75, 1.9, .1, 1.2); });
    });
  });
  o.con(trim, LISO, () => { o.faja(P, -.6, 1.2, .14); o.cornisa(P, H - .9, .9, .75); if (o.q) o.lados(P, (_, l) => { if (l < 12) return; for (let x = -l / 2 + .5; x < l / 2; x += .85) o.caja(x, H - .7, .22, .3, .3, .45, 'k'); }); }); o.faldones(H_ALMUDI, H + .02, 1.2, 4, { vuelo: .4, col: '#a8674a' });
  return o.grupo('almudi', { fuerza: .3 });
}
const H_MERCED = [[26.3, 18.3], [30.4, 18.2], [24.8, -25.3], [-31.5, -18.2], [-25.1, 31.7], [11.7, 20.5]], PATIO_M = [[7.5, 15.9], [-15.5, 18.9], [-18.7, -4.7], [4.4, -7.7]];
function buildMerced(q) {
  const o = new Obra(q), muro = '#c98661', trim = '#ecdcb9', H = 13.6, pl = [{ y: 1, w: 1.5, h: 2.8, marco: .24, reja: 1, t: 's', clave: 1 }, { y: 5.8, w: 1.5, h: 3, marco: .26, sal: .16, fr: 'c' }, { y: 10.4, w: 1.4, h: 1.9, marco: .2, t: 'a' }];
  palacio(o, H_MERCED, { h: H, muro, capa: LADRILLO, trim, paso: 4, impostas: [4.7, 9.7], cadenas: 1, plantas: pl, lados: (i, l, P) => (P[i][1] > 20 && P[(i + 1) % P.length][1] > 15 ? false : l > 45 && l < 52 ? { hueco: 8 } : {}) });
  // crujías con el patio del claustro abierto
  { const P = planta(H_MERCED), I = planta(PATIO_M), Im = desplaza(I, 3.6); const Q1 = desplaza(P, .5), M = desplaza(P, -5.5); void M;
    o.con('#b5714a', TEJA, () => { o.tapa(Q1, H + .35, [Im.slice().reverse()]); }); o.con('#b5714a', TEJA, () => banda(o, Im, H + .3, I, H - 1.2)); o.faldones(P, H + .4, 1.3, 3.4, { vuelo: .55, tapa: false });
    // claustro: dos pisos de arquerías sobre columnas de mármol
    o.con('#d9cbb0', LISO, () => o.tapa(desplaza(I, 3.8), .05)); o.con('#5f7d3a', CESPED, () => o.tapa(desplaza(I, -2), .12));
    o.con('#efe3c8', LISO, () => { const J = I.slice().reverse(); for (let i = 0; i < 4; i++) o.lado(J[i], J[(i + 1) % 4], (_, l) => { const n = 7, w = l / n; for (const [y0, y1, h] of [[0, 6, 4.6], [6, 12.4, 4.4]]) { o.extru([[-l / 2, y0], [l / 2, y0], [l / 2, y1], [-l / 2, y1]], -.25, .25, { detras: true, agujeros: Array.from({ length: n }, (_, k) => Obra.contorno({ t: 'a', x: -l / 2 + w * (k + .5), y: y0 + .02, w: w - .55, h: h + .3, n: 6 })) }); for (let k = 0; k <= n; k++) o.columna(-l / 2 + w * k, y0, .1, h - w / 2 + .5, .2, { cap: 'd', seg: 7 }); } o.cornisa([[-l / 2, .25], [l / 2, .25]], 5.7, .5, .35, false); }); });
    o.con(muro, LISO, () => { const K = desplaza(I, 3.7); for (let i = 0; i < 4; i++) o.lado(K[(i + 1) % 4], K[i], (_, l) => o.pano([-l / 2, 0, l / 2, H], [-6, -2, 2, 6].map(x => ({ t: 'a', x, y: .1, w: 1.5, h: 3.2, cel: PUE, prof: .2, marco: .2, cm: trim })))); }); o.con('#cfc2a6', LISO, () => { o.torno([[1.6, 0], [1.6, .8], [1.3, .8], [1.3, .5], [0, .5]], { x: -5.6, z: 5.6, seg: 8, suave: 0 }); o.torno([[.2, .5], [.15, 1.6], [.8, 1.9], [.75, 2], [0, 1.9]], { x: -5.6, z: 5.6, seg: 8 }); }); }
  // torreones de esquina y portada a la calle Santo Cristo
  for (const [x, z, r] of [[-28.2, -15.2, -.13], [-22.8, 27.4, -.13]]) o.en(x, 0, z, r, () => { const b = 3.5, p = rectp(-b, -b, b, b); o.con(muro, LADRILLO, () => o.caras(7, (_, w) => o.pano([-w / 2, H - 1, w / 2, 19], [-1.7, 0, 1.7].map(k => ({ t: 'a', x: k, y: 14.9, w: 1.1, h: 2.5, cel: MAD, marco: .18, cm: trim }))))); o.con(trim, LISO, () => { o.faja(p, 14.1, .3, .2); o.cornisa(p, 18.5, .8, .7); }); o.piramide(p, 19.3, 2.6, 0, 0, { vuelo: .6 }); });
  o.lado([-31.5, -18.2], [-25.1, 31.7], () => { portada(o, 0, 15.4, { w: 3.2, trim: '#e8d8b4', z: .1, santo: false }); o.en(0, 0, .3, 0, () => o.con('#e8d8b4', LISO, () => { o.hueco({ t: 'a', x: 0, y: 9.6, w: 1.8, h: 2.8, cel: VEN, prof: -.02, marco: .3, bal: 1 }); o.escudo(-2.9, 9.7, 0, 2.2); o.escudo(2.9, 9.7, 0, 2.2); o.fronton(0, 13.8, 8, 2, .7, 't'); })); o.texto('UNIVERSIDAD DE MURCIA', 0, 8.98, .92, .5, { col: '#5a3320', font: '700 90px Georgia, serif', luz: .3 }); });
  return o.grupo('merced', { fuerza: .28 });
}

// ═════════════════════════════ 7. EDIFICIOS MODERNOS: CORTE INGLÉS, AUDITORIO, CAMPUS ═════════════════════════════
/** Volumen moderno: forjados y ventanas corridas con lamas. c: { h, muro, capa, bandas:[[y,h]], lama, paso, prob, salta(l,i) } */
function moderno(o, poly, c) {
  const P = planta(poly), H = c.h, y0 = c.y0 ?? -5; o.con(c.muro, c.capa ?? HORMIGON, () => { o.prisma(P, y0, H, false); });
  o.con(c.cub || '#b7b5ae', LISO, () => { o.tapa(desplaza(P, -.3), H - .7); o.prisma(planta(desplaza(P, -.3)).reverse(), H - .7, H, false); }); o.con(c.canto || osc(C(c.muro), 1.08), LISO, () => o.moldura(P, [[0, H - .35], [.14, H - .35], [.14, H + .05], [-.32, H + .05]]));
  o.lados(P, (_, l, i) => {
    if (l < 7 || (c.salta && c.salta(l, i, P))) return; const m = c.margen ?? 1.2;
    for (const [y, h] of c.bandas) {
      o.cortina(-l / 2 + m, y, l / 2 - m, y + h, .05, max(1, round((l - 2 * m) / 1.9)), 1, CUR, c.prob ?? .45);
      o.con(c.canto || c.muro, LISO, () => { o.caja(0, y - .22, .35, l - 2 * m + .5, .22, .7, 'k'); o.caja(0, y + h, .35, l - 2 * m + .5, .22, .7, 'k'); });
      if (c.lama && o.q) o.con(c.lama, LISO, () => { const n = max(2, round((l - 2 * m) / (c.paso || 1.9))); for (let k = 0; k <= n; k++) o.caja(-l / 2 + m + (l - 2 * m) * k / n, y, .32, .1, h, .55, 'bkt'); });
    }
  });
}
const H_AUDI = [[-1.6, -27.7], [-44.1, -54], [-28.6, 20.9], [-21.5, 24.1], [-20.2, 31.2], [-13.2, 29.8], [-7.4, 34.9], [67.5, 19.2], [25.6, -8.4], [18.1, -12], [4.8, -20.5]];
function buildAuditorio(q) {
  const o = new Obra(q), pie = '#d0bfa4', H = 10.5;
  moderno(o, H_AUDI, { h: H, muro: pie, capa: PIEDRA, canto: '#ece4d2', bandas: [[5.6, 1.5]], margen: 3, salta: (l, i, P) => { const a = P[i], b = P[(i + 1) % P.length]; return (b[0] > 60 && a[0] < 0) || (l > 60 && a[0] < 0 && b[0] < 0); } });
  // ala de poniente, sala principal en cuarto de tambor blanco y caja escénica de piedra tostada en estrella (ortofoto y foto desde la avenida)
  const m = L => planta(L.map(([x, y]) => [x - 2308.6, -174.2 - y])), vol = (p, y0, y1, col = pie, cap = PIEDRA) => { o.con(col, cap, () => o.prisma(p, y0, y1, false)); o.con('#c9c2b2', LISO, () => o.tapa(desplaza(p, -.4), y1 - .6)); o.con(osc(C(col), 1.05), LISO, () => o.moldura(p, [[0, y1 - .5], [.1, y1 - .5], [.1, y1 + .05], [-.42, y1 + .05], [-.42, y1 - .6]])); };
  const ala = m([[2266.5, -121.5], [2274, -128], [2279.5, -151], [2285, -166], [2288, -181], [2281, -193]]); vol(ala, H - 1, 17.6); vol(m([[2293, -146.5], [2307, -146.5], [2321, -154], [2334, -166.5], [2341, -182], [2343.5, -200], [2312, -203], [2286, -180], [2283, -153]]), H - 1, 13);
  const sala = m([[2285, -156], [2294, -151.5], [2304, -152.3], [2313, -155.8], [2322, -162], [2330, -171], [2335, -180], [2337.6, -190], [2311, -195], [2291, -183]]); vol(sala, 12, 27, '#e9e6e0', LISO);
  vol(m([[2283, -179.5], [2285.6, -187], [2281, -193], [2287.6, -197.4], [2289.6, -204.6], [2296.6, -203.4], [2303.6, -208.2], [2315, -199], [2291, -183]]), H - 1, 30.2, '#cdb798'); o.con('#e9e6e0', LISO, () => o.lado(...m([[2292, -186], [2303, -194], [2303, -193.9]]).slice(0, 2), (_, l) => o.extru([[-l / 2, 29.6], [l / 2, 29.6], [l / 2, 34]], -.2, .2, { detras: true })));
  // costado a la avenida: zócalo rojizo, puertas y ventanitas cuadradas; paño alto de vidrio en el ala
  o.lado([-44.1, -54], [-28.6, 20.9], (_, l) => {
    for (let k = 0; k < 9; k++) { const x = -l / 2 + 5 + k * (l - 32) / 8, p = k % 3 === 0; o.hueco({ t: 'r', x, y: p ? .1 : 3.2, w: 1.7, h: p ? 2.7 : 1.3, cel: p ? PUE : VEN, prof: -.02, marco: .1, cm: '#a8977c', sal: .06 }); }
    o.con('#a4705c', LISO, () => o.caja(-10, -2, .03, l - 22, 2.8, .1, 'bk'));
    o.en(0, 0, -1.4, 0, () => o.cortina(3, 11, 7, 16.8, .1, 2, 4, CUR, .5));
  });
  // fachada al río: pórtico de pilares con muro cortina y gran cartel
  o.lado([-7.4, 34.9], [67.5, 19.2], (_, l) => {
    o.cortina(-l / 2 + 3, .2, l / 2 - 14, 8, .06, 30, 3, CUR, .75); o.con('#ece4d2', LISO, () => { o.caja(-5.5, 8.4, 2.6, l - 13, 1.3, 5.6, ''); for (let i = 0; i <= 9; i++) o.torno([[.36, -4], [.36, 8.4]], { x: -l / 2 + 3 + (l - 18) * i / 9, z: 4.8, seg: 12 }); for (let i = 0; i < 4; i++) o.caja(-5.5, -.75 + i * .16, 4.6 - i * .4, l - 11 - i * .8, .17, 9 - i * .8); });
    o.texto('AUDITORIO VÍCTOR VILLEGAS', -5.5, 8.65, 5.46, .85, { col: '#4d4636' }); for (const [x, c] of [[l / 2 - 10.5, '#8c1f2c'], [l / 2 - 6.6, '#24507a']]) o.con(c, LISO, () => o.caja(x, 1.8, .12, 3, 7, .16, 'k'));
  });
  o.lado([-44.1, -54], [-28.6, 20.9], (_, l) => { o.cortina(l / 2 - 20, .2, l / 2 - 4, 4.6, .06, 8, 2, CUR, .7); o.con('#ece4d2', LISO, () => o.caja(l / 2 - 12, 4.8, 1.6, 19, .5, 3.4, '')); o.texto('CENTRO DE CONGRESOS', -8, 8.2, .1, 1.2, { col: '#6b6250' }); });
  return o.grupo('auditorio', { fuerza: .22, foco: '#ffe2b8', ventanas: 1.3 });
}
// de lejos: zócalo, ala, sala blanca y caja escénica
buildAuditorio.far = () => {
  const o = new Obra(0), m = L => planta(L.map(([x, y]) => [x - 2308.6, -174.2 - y])), v = (p, y0, y1, c) => { o.con(c, LISO, () => o.prisma(p, y0, y1, false)); o.con('#c9c2b2', LISO, () => o.tapa(p, y1)); };
  v(planta(H_AUDI), -3, 10.5, '#d0bfa4'); v(m([[2266.5, -121.5], [2279.5, -151], [2288, -181], [2281, -193]]), 10, 17.6, '#d0bfa4');
  v(m([[2285, -156], [2294, -151.5], [2313, -155.8], [2330, -171], [2337.6, -190], [2311, -195], [2291, -183]]), 10, 27, '#e9e6e0'); v(m([[2283, -179.5], [2281, -193], [2289.6, -204.6], [2303.6, -208.2], [2315, -199], [2291, -183]]), 10, 30.2, '#cdb798');
  return o.malla('auditorio');
};
// ═════════════════════════════ 9. PUENTES, FUENTE Y ESCULTURAS (sin huella; las coloca el motor) ═════════════════════════════
/** Tubo entre dos puntos cualesquiera (cables, péndolas, barandillas). */
function tubo(o, a, b, r0, r1 = r0, seg = 5) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d) || 1, w = d.map(v => v / l), t = abs(w[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let u = [t[1] * w[2] - t[2] * w[1], t[2] * w[0] - t[0] * w[2], t[0] * w[1] - t[1] * w[0]]; const lu = hypot(...u); u = u.map(v => v / lu); const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
  o.superficie((s, k) => { const c = cos(s * TAU), e = sin(s * TAU), r = r0 + (r1 - r0) * k; return [a[0] + d[0] * k + (u[0] * c + v[0] * e) * r, a[1] + d[1] * k + (u[1] * c + v[1] * e) * r, a[2] + d[2] * k + (u[2] * c + v[2] * e) * r]; }, seg, 1);
}
/** Barandilla ligera a lo largo de Z en x. */
function baranda(o, x, L, col, h = 1.05, paso = 2.5) { o.con(col, LISO, () => { o.caja(x, h - .05, 0, .08, .07, L, ''); for (const y of [.3, .55, .8]) o.caja(x, y, 0, .025, .025, L, 'fk'); const n = round(L / paso); for (let i = 0; i <= n; i++) o.caja(x, 0, -L / 2 + L * i / n, .06, h, .06, 'bt'); }); }
export { buildArcoHospital, buildPaseoHospital, buildPuenteCalatrava, buildFarolasFica } from './lm_puentes.js';
/** Pasarela del Malecón: imposta blanca y cajón metálico curvos bajo el tablero, que con sus barandillas ya pone structures.js. Origen en (cx,cy) del mapa, norte = -Z. */
export function buildPasarelaMalecon(cx, cy, { q = 2 } = {}) {
  const o = new Obra(q); o.y0 = -50; const E = [[601.5, -308.3], [602.6, -303.1], [603, -298.8], [602.9, -294.4], [602.5, -290], [601.6, -285.7], [600.3, -281.5], [598.6, -277.5], [596.5, -273.6], [594.1, -270], [591.3, -266.6], [588.2, -263.5], [584.9, -260.8]].reverse().map(p => [p[0] - cx, cy - p[1]]), A = 2.62;
  const N = E.map((p, i) => { const a = E[max(0, i - 1)], b = E[min(E.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), B = s => E.map((p, i) => [p[0] + N[i][0] * s, p[1] + N[i][1] * s]), D = B(-A), I = B(A), D1 = B(-A * .45), I1 = B(A * .45);
  for (let i = 0; i + 1 < E.length; i++) { const k = i + 1, T = (P, Q, y0, y1, r) => { const c = [[P[i][0], y0, P[i][1]], [P[k][0], y0, P[k][1]], [Q[k][0], y1, Q[k][1]], [Q[i][0], y1, Q[i][1]]]; o.cara(r ? c.reverse() : c); };
    o.con('#c9ced0', LISO, () => { T(D, D, -.85, .1, true); T(I, I, -.85, .1); T(D1, D, -1.6, -.85, true); T(I1, I, -1.6, -.85); T(I1, D1, -1.6, -1.6, true); }); }
  return o.grupo('pasarela_malecon', { foco: '#ffffff', fuerza: .25 });
}
/** Puente Nuevo, de hierro: dos arcos con montantes a los lados; el tablero lo pone structures.js. */
export function buildPuenteNuevo(len = 54, { ancho = 9.7, q = 2 } = {}) {
  const o = new Obra(q); o.y0 = -50; const L = len, n = 14, H = t => .5 + 5.6 * 4 * t * (1 - t), hi = '#76827f';
  if (o.q) o.con('#a39d92', HORMIGON, () => { for (const e of [-1, 1]) o.caja(0, -4, e * (L / 2 + 1.2), ancho + .3, 3.46, 2.8, ''); }); // estribos, a ras de la acera
  o.con(hi, LISO, () => { for (const s of [-1, 1]) { const x = s * ancho / 2; o.caja(x, -.9, 0, .4, 1, L, ''); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, za = L / 2 - L * a, zb = L / 2 - L * b; tubo(o, [x, H(a), za], [x, H(b), zb], .17, .17, 4); tubo(o, [x, .1, za], [x, H(a), za], .09, .09, 4); } tubo(o, [x, .1, -L / 2], [x, H(1), -L / 2], .09, .09, 4); } });
  return o.grupo('puente_nuevo', { foco: '#ffe9c8', fuerza: .3 });
}
/** Puente Viejo o de los Peligros (1742): dos ojos de piedra, tajamares y la hornacina de la Virgen en el extremo +Z. */
export function buildPuenteViejo(len = 45, { ancho = 12, q = 2, fondo = -9 } = {}) {
  const o = new Obra(q); o.y0 = -9; const L = len, w = min(18, (L - 5.5) / 2 - 1), xo = w / 2 + 2.2, pie = '#cdb68c', pc = '#dccaa4', ojo = [-1, 1].map(s => [...arcoPts(s * xo, -7.4, w / 2, 6.0, 0, PI, o.q ? 18 : 10), [s * xo - w / 2, fondo], [s * xo + w / 2, fondo]]).map(p => [p[p.length - 1], ...p.slice(0, -1)]);
  // cuerpo macizo atravesado por los dos ojos (se extruye a lo ancho)
  const sil = [[-L / 2, fondo - .01], [L / 2, fondo - .01], [L / 2, -.4], [-L / 2, -.4]];
  o.en(ancho / 2, 0, 0, PI / 2, () => {
    o.con(pie, PIEDRA, () => o.extru(sil, -ancho, 0, { agujeros: ojo, detras: true }));
    for (const g of [0, 1]) o.en(0, 0, g ? -ancho : 0, g * PI, () => {
      o.con(pc, LISO, () => { for (const s of [-1, 1]) { const n = o.q ? 21 : 9; for (let k = 0; k < n; k++) { const a = PI * k / n + .006, b = PI * (k + 1) / n - .006, P = (t, d) => [s * xo + (w / 2 + d) * cos(t), -7.4 + (6 + d) * sin(t)]; o.con(k % 2 ? pc : '#c7b083', LISO, () => o.extru([P(a, 0), P(a, .85), P(b, .85), P(b, 0)], 0, .14, { lados: o.q > 1 })); } } o.cornisa([[-L / 2, 0], [L / 2, 0]], -.45, .5, .4, false); });
      // tajamar triangular con sombrerete y pilastra
      o.con(pie, PIEDRA, () => { const T = [[-2.1, 0], [0, 3.6], [2.1, 0]]; for (const [a, b] of [[T[0], T[1]], [T[1], T[2]]]) o.lado(a, b, (_, l) => o.cara([[-l / 2, fondo, 0], [l / 2, fondo, 0], [l / 2, -3.2, 0], [-l / 2, -3.2, 0]])); o.cara([[-2.1, -3.2, 0], [0, -3.2, 3.6], [0, -1.2, 0]]); o.cara([[0, -3.2, 3.6], [2.1, -3.2, 0], [0, -1.2, 0]]); });
      o.con(pc, LISO, () => { o.faja([[-2.1, 0], [0, 3.6], [2.1, 0]], -3.5, .35, .15, false); });
      // pretil: pilares de piedra, verja y farolas
      o.con(pc, LISO, () => { const n = 2; for (let i = 0; i <= n; i++) { const x = -L / 2 + .5 + (L - 1) * i / n; o.tronco(x, 1.4, -.3, 1.1, 1.1, .42, .42, 1.5); o.caja(x, 0, -.3, 1.2, 1.25, 1.2); o.caja(x, 1.25, -.3, 1.4, .16, 1.4, ''); if (1) { o.con('#1d2420', LISO, () => { o.torno([[.2, 2.9], [.09, 3.3], [.07, 6.2], [.12, 6.3]], { x, z: -.3, seg: 7 }); o.caja(x, 5.3, -.3, 1.7, .07, .07, ''); o.caja(x, 5.3, -.3, .07, .07, 1.7, ''); }); o.con('#fff0c8', LISO, () => { for (const [a, b, h] of [[0, 0, 6.3], [.82, 0, 5.4], [-.82, 0, 5.4], [0, .82, 5.4], [0, -.82, 5.4]]) o.tronco(x + a, h, -.3 + b, .2, .2, .34, .34, .46); }); } } o.caja(0, 0, -.3, L, .3, .5); }); o.con('#3b2b2a', LISO, () => { o.caja(0, 1.16, -.3, L, .12, .16, ''); o.caja(0, .34, -.3, L, .08, .12, ''); const m = o.q ? 30 : 14, w = (L - 2) / m; for (let i = 0; i < m; i++) { const x = -L / 2 + 1 + w * i; o.extru([[x, .42], [x + .1, .42], [x + w, 1.16], [x + w - .1, 1.16]], -.34, -.26, { detras: true }); o.extru([[x + w - .1, .42], [x + w, .42], [x + .1, 1.16], [x, 1.16]], -.34, -.26, { detras: true }); o.caja(x, .34, -.3, .07, .85, .1, 'bt'); } });
    });
  });
  // templete-hornacina de la Virgen de los Peligros, mirando al tablero
  o.en(ancho / 2 + 1.6, 0, L / 2 - 3.6, -PI / 2, () => {
    o.con(pie, PIEDRA, () => { o.caja(0, fondo, -.2, 4.2, -fondo + 1.7, 2.8); }); o.con(pc, LISO, () => {
      o.cornisa(rectp(-2.1, -1.6, 2.1, 1.2), 1.5, .35, .25); o.extru([[-1.8, 1.8], [1.8, 1.8], [1.8, 6.6], [-1.8, 6.6]], -1.3, .7, { detras: true, agujeros: [Obra.contorno({ t: 'a', x: 0, y: 2.3, w: 1.9, h: 3.6 })] }); o.con('#5b7fa3', LISO, () => o.caja(0, 1.9, -1.1, 3, 4.4, .2)); o.caja(0, 1.8, -1.36, 3.6, 4.8, .14); o.vano(Obra.contorno({ t: 'a', x: 0, y: 2.3, w: 1.9, h: 3.6 }), -.9, GOTL);
      for (const s of [-1, 1]) o.columna(s * 1.4, 1.85, .95, 4.6, .19, { seg: 9 }); o.cornisa(rectp(-1.95, -1.45, 1.95, 1.15), 6.4, .5, .4); o.fronton(0, 6.95, 4.2, 1.2, 1.1, 't'); o.con('#33608f', VIDRIADA, () => o.torno([[1.7, 6.9], [1.55, 7.7], [1.1, 8.5], [.4, 9], [0, 9.1]], { z: -.4, seg: 8 })); o.cruz(0, 9, -.4, 1.2, .08); o.con('#e8c86a', LISO, () => { o.torno([[.62, 2.3], [.5, 3], [.3, 3.9], [.2, 4.2]], { seg: 8, z: -.3 }); o.con('#f1e0cc', LISO, () => o.torno([[.12, 4.2], [.2, 4.4], [.17, 4.6], [0, 4.72]], { seg: 7, z: -.3 })); o.torno([[.2, 4.62], [.3, 4.95], [0, 5]], { seg: 7, z: -.3 }); });
    }); o.verja([[-1, .75], [1, .75]], 2.3, .8, false);
  });
  return o.grupo('puente_viejo', { fuerza: .36 });
}
/** Material translúcido para agua en surtidores; lo comparten todas las fuentes. */
let matChorro = null;
function chorroMat() {
  if (matChorro) return matChorro; const [cv, g] = lienzo(64, 256), r = azar(77), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,.15)'); gr.addColorStop(.2, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,.55)'); g.fillStyle = gr; g.fillRect(8, 0, 48, 256); for (let i = 0; i < 420; i++) { const x = r() * 64, d = 1 - abs(x - 32) / 32; g.fillStyle = `rgba(255,255,255,${.7 * d})`; g.fillRect(x, r() * 256, 1 + r() * 2, 4 + r() * 22); } g.globalCompositeOperation = 'destination-out'; for (const s of [0, 1]) { const m = g.createLinearGradient(s ? 64 : 0, 0, 32, 0); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = m; g.fillRect(s * 32, 0, 32, 256); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; matChorro = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: .3, color: '#f4faff', emissive: '#bfe4ff', emissiveIntensity: .12, opacity: .85 }); return matChorro;
}
/** Fuente de la Plaza Circular: un solo vaso de piedra tostada (12 m de radio), corona de chorros en arco hacia dentro, espumas y borbotón central. userData.anima(t) desplaza el agua. */
export function buildFuentePlazaCircular({ R = 18, q = 2 } = {}) {
  const o = new Obra(q); o.y0 = 0; const seg = o.q ? 64 : 32;
  o.con('#cfc5b0', LISO, () => o.torno([[R + .45, -.5], [R + .45, .16], [R + .1, .2]], { seg })); o.con('#9d826a', LISO, () => o.torno([[R + .02, .15], [R - .06, .5], [R + .06, .82]], { seg })); o.con('#c2a888', LISO, () => o.torno([[R + .06, .82], [R + .16, .86], [R + .16, 1.02], [R + .08, 1.06], [R - .75, 1.06], [R - .82, 1], [R - .82, .1]], { seg }));
  o.con('#6f7258', LISO, () => o.tapa(regular(seg, R - .8), .14)); o.con('#8f8a7c', LISO, () => { const n = o.q ? 28 : 14; for (let i = 0; i < n; i++) o.en(0, 0, 0, i / n * TAU, () => o.torno([[.07, .1], [.05, .95]], { z: R - 1.5, seg: 5 })); });
  const G = o.grupo('fuente_circular', { foco: '#bfe0ff', fuerza: .4 });
  // láminas de agua a tres alturas
  const agua = new THREE.MeshStandardMaterial({ color: '#6c8a80', roughness: .06, metalness: .1, transparent: true, opacity: .82, emissive: '#2a8fb5', emissiveIntensity: 0 }), pos = [], nor = [], idx = [], disco = (r, y, r0 = 0) => { const b = pos.length / 3; for (let i = 0; i <= seg; i++) { const a = i / seg * TAU; pos.push(r0 * sin(a), y, r0 * cos(a), r * sin(a), y, r * cos(a)); nor.push(0, 1, 0, 0, 1, 0); if (i < seg) idx.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2, b + i * 2 + 3, b + i * 2 + 2); } }; disco(R - .8, .8);
  const ga = new THREE.BufferGeometry(); ga.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ga.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); ga.setIndex(idx); const ma = new THREE.Mesh(ga, agua); ma.name = 'agua'; ma.receiveShadow = true; G.add(ma);
  // surtidores: cintas parabólicas cruzadas
  const p2 = [], u2 = [], n2 = [], i2 = [], cinta = (f, w, wx, wz, n = 8) => { const b = p2.length / 3; for (let k = 0; k <= n; k++) { const t = k / n, c = f(t), a = w * (.35 + t * .9); p2.push(c[0] - wx * a, c[1], c[2] - wz * a, c[0] + wx * a, c[1], c[2] + wz * a); n2.push(0, 1, 0, 0, 1, 0); u2.push(0, t * .5 + .5, 1, t * .5 + .5); if (k < n) i2.push(b + k * 2, b + k * 2 + 1, b + k * 2 + 3, b + k * 2, b + k * 2 + 3, b + k * 2 + 2); } };
  const chorro = (a, r, y, vx, h, w) => { const dx = sin(a), dz = cos(a), f = t => [dx * (r - vx * t), y + 4 * h * t * (1 - t), dz * (r - vx * t)]; cinta(f, w, dz, -dx); cinta(t => { const c = f(t); return c; }, w * .8, dx, dz); }; const nA = o.q ? 28 : 14, nB = o.q ? 14 : 8;
  for (let i = 0; i < nA; i++) chorro(i / nA * TAU, R - 1.5, .95, 6.4, 4.1, .11); for (let i = 0; i < nB; i++) { const a = (i + .5) / nB * TAU, x = 5.6 * sin(a), z = 5.6 * cos(a); for (let k = 0; k < 4; k++) { const e = a + k * PI / 2 + .4; cinta(t => [x + .5 * t * sin(e), .8 + (1.35 + .3 * sin(i * 2.1 + k)) * 4 * t * (1 - t) * .9, z + .5 * t * cos(e)], .13, cos(e), -sin(e), 4); } } for (let i = 0; i < 8; i++) chorro(i / 8 * TAU, .3, .8, -2.2, 2.6, .16); for (const a of [0, PI / 3, 2 * PI / 3]) cinta(t => [0, .8 + 4.6 * (1 - t), 0], .22, sin(a), cos(a), 5);
  const gb = new THREE.BufferGeometry(); gb.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); gb.setAttribute('normal', new THREE.Float32BufferAttribute(n2, 3)); gb.setAttribute('uv', new THREE.Float32BufferAttribute(u2, 2)); gb.setIndex(i2); const mch = chorroMat(), mb = new THREE.Mesh(gb, mch); mb.name = 'surtidores'; mb.userData.sinSombra = true; mb.renderOrder = 2; G.add(mb);
  const f0 = G.userData.setNight; G.userData.setNight = v => { f0(v); agua.emissiveIntensity = .5 * v; mch.emissiveIntensity = .12 + .5 * v; }; G.userData.anima = t => { mch.map.offset.y = -(t * 1.4) % 1; }; G.userData.triangulos += (idx.length + i2.length) / 3; return G;
}
/** La Sardina del Segura: pez de chapa de ~25 m que asoma del río. Cabeza hacia -Z, nivel del agua en y=0. */
export function buildSardina({ largo = 25, q = 2 } = {}) {
  const o = new Obra(q); o.y0 = -50; const L = largo, H = L * .11, W = L * .062, per = v => { const a = min(1, v / .32), b = v > .32 ? 1 - (v - .32) / .68 : 1; return max(.02, Math.pow(sin(a * PI / 2), .62) * (.16 + .84 * Math.pow(b, .85)) * (v > .97 ? .9 : 1)); };
  const esp = v => [0, 1.5 + 1.1 * sin(v * PI * 1.05) + 1.6 * Math.pow(max(0, v - .62) / .38, 1.6), -L * .46 + L * .86 * v];
  const lomo = C('#3f6d86'), plata = C('#cfd8dc'), vien = C('#eef2f2');
  o.superficie((u, v) => { const a = u * TAU, c = esp(v), r = per(v); return [W * r * sin(a), c[1] - H * r * cos(a) * (cos(a) > 0 ? 1.08 : .92), c[2]]; }, o.q ? 28 : 12, o.q ? 44 : 16, { capa: CHAPA, escU: 9, escV: 25, colf: (u, v, p, n) => { const e = -cos(u * TAU), fr = (floor(v * 44) + floor(u * 28)) % 2 ? .93 : 1.04; return osc(e > .45 ? lomo : e > .1 ? mez(plata, lomo, (e - .1) / .35) : e < -.6 ? vien : plata, v < .22 ? 1 : fr); } });
  // escamas metálicas en relieve por los costados
  if (o.q) for (const s of [-1, 1]) for (let i = 0; i < 15; i++) for (let j = 0; j < 5; j++) { const v = .25 + i * .045 + (j % 2) * .0225, a = (.5 + (j - 2) * .115) * PI, r = per(v), c = esp(v), x = s * W * r * sin(a) * 1.02, y = c[1] - H * r * cos(a); o.en(x, y, c[2], s * PI / 2, () => o.con(j > 2 ? '#7f9fae' : '#dfe6e8', CHAPA, () => o.extru(arcoPts(0, 0, H * .17 * (.35 + .65 * r), H * .19 * (.35 + .65 * r), 0, TAU, 8).slice(0, 8), -.05, .07))); }
  o.con('#8fa3ab', CHAPA, () => {
    const c = esp(1), al = (pts, x = 0, g = .09) => o.en(x, 0, 0, PI / 2, () => o.extru(area2(pts) < 0 ? pts.slice().reverse() : pts, -g, g, { detras: true })); // aletas en el plano y-z (x local = -z)
    al([[-c[2] + .8, c[1] - .25], [-c[2] + .8, c[1] + .25], [-c[2] - L * .13, c[1] + H * 1.25], [-c[2] - L * .075, c[1] + .1], [-c[2] - L * .12, c[1] - H * .85]]); const m = esp(.46); al([[-m[2] + L * .07, m[1] + H * .8], [-m[2] + L * .035, m[1] + H * 1.5], [-m[2] - L * .06, m[1] + H * .95], [-m[2] - L * .07, m[1] + H * .7]]);
    for (const s of [-1, 1]) { const e = esp(.075); o.en(s * W * .66, e[1] + H * .14, e[2], s * PI / 2, () => { o.con('#f4f6f4', LISO, () => o.extru(arcoPts(0, 0, H * .17, H * .17, 0, TAU, 14).slice(0, 14), -.2, .1)); o.con('#101417', LISO, () => o.extru(arcoPts(0, 0, H * .09, H * .09, 0, TAU, 12).slice(0, 12), 0, .16)); }); const g = esp(.2); o.en(s * W * .96, g[1], g[2], s * PI / 2, () => o.con('#6f858f', CHAPA, () => { const n = 8, A = arcoPts(-s * H * -.3, 0, H * .34, H * .72, s > 0 ? -1.2 : PI - 1.2, s > 0 ? 1.2 : PI + 1.2, n), B = arcoPts(-s * H * -.3, 0, H * .26, H * .64, s > 0 ? -1.2 : PI - 1.2, s > 0 ? 1.2 : PI + 1.2, n); o.extru([...A, ...B.reverse()], -.12, .1); })); }
    for (const v of [.3, .68]) { const p = esp(v); o.con('#6c7478', LISO, () => o.torno([[.32, -5], [.26, p[1]]], { x: 0, z: p[2], seg: 8 })); }
  });
  return o.grupo('sardina', { foco: '#dcefff', fuerza: .45 });
}
/** Rueda de La Ñora: noria de hierro de ~8,2 m entre dos muros. userData.rueda gira sobre el eje X local. */
export function buildNoria({ D = 8.2, q = 2 } = {}) {
  const o = new Obra(q), R = D / 2, yc = R - .5; o.con('#bfa67c', PIEDRA, () => { for (const s of [-1, 1]) { o.caja(s * 1.7, -3, 0, .9, yc + 2.4, D + 3); o.caja(s * 1.7, yc - .6, 0, 1.1, 1.0, 2.4); } o.caja(-6.4, -3, 0, 8.4, yc + R + 1.7, 1.5); }); o.con('#8a5a3c', LADRILLO, () => o.caja(-6.4, yc + R - 1.3, 0, 8.6, .5, 1.9));
  const r = new Obra(q); r.y0 = -50; const h = '#5a4a3e', n = 24; r.con(h, LISO, () => { r.en(0, 0, 0, PI / 2, () => { for (const z of [-.75, .75]) for (const [a, b] of [[R, R - .16], [R * .66, R * .66 - .1]]) for (let i = 0; i < n; i++) { const t = i / n * TAU, u = (i + 1) / n * TAU; r.extru([[a * cos(t), a * sin(t)], [a * cos(u), a * sin(u)], [b * cos(u), b * sin(u)], [b * cos(t), b * sin(t)]], z - .04, z + .04, { detras: true }); } for (let i = 0; i < n; i++) r.girado(0, 0, 0, 0, 0, i / n * TAU, () => { for (const z of [-.75, .75]) r.caja(R / 2, -.04, z, R - .3, .08, .07, 'rl'); r.caja(R - .2, -.03, 0, .75, .06, 1.5, ''); r.con('#7a5236', LISO, () => r.caja(R - .1, .1, .98, .42, .34, .34, '')); }); r.torno([[.0, 0]], {}); }); r.caja(0, -.16, 0, 3.8, .32, .32, ''); });
  const G = o.grupo('noria', { fuerza: .3 }), Gr = r.grupo('noria_rueda', { fuerza: .3 }); Gr.position.y = yc; G.add(Gr); G.userData.rueda = Gr; const f0 = G.userData.setNight; G.userData.setNight = v => { f0(v); Gr.userData.setNight(v); }; G.userData.triangulos += Gr.userData.triangulos; return G;
}

/** Parroquias con la planta del Catastro. A-B: extremos de la fachada en el mapa, de izquierda a derecha según se mira. */
const parroquia = (key, nombre, A, B, cfg) => {
  const P = PLANTAS[key].p, xs = P.map(p => p[0]), ys = P.map(p => p[1]), x = (min(...xs) + max(...xs)) / 2, y = (min(...ys) + max(...ys)) / 2, L = a => [a[0] - x, y - a[1]], cota = P.map(p => p[2]).sort((a, b) => a - b)[P.length >> 1];
  return { key, nombre, id: null, x, z: -y, cota, radius: hypot(max(...xs) - x, max(...ys) - y), build: deIglesia(key, () => ({ huella: P.map(L), fach: [L(A), L(B)], ...cfg })) };
};
/** Santa Eulalia, fachada a la plaza: calle central de sillería entre cadenas, alas de ladrillo con remate cóncavo y portada de columnas pareadas con el frontón partido. Medida en una foto frontal. */
function frenteEulalia(o, W) {
  const lad = '#b08a74', pie = '#cdb79c', sil = '#c8ae93', w = 5.4, X = W / 2, H1 = 15.6, H2 = 18.8, curva = (x0, y0, x1, y1, n = 7) => Array.from({ length: n + 1 }, (_, k) => { const a = k / n * PI / 2; return [x0 + (x1 - x0) * (1 - cos(a)), y0 + (y1 - y0) * sin(a)]; });
  const borde = (P, g, z0, z1) => { for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], l = hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) continue; const ux = (b[1] - a[1]) / l * g, uy = -(b[0] - a[0]) / l * g; const Q = [a, b, [b[0] - ux, b[1] - uy], [a[0] - ux, a[1] - uy]]; o.extru(area2(Q) < 0 ? Q.reverse() : Q, z0, z1, { detras: true }); } };
  o.en(0, 0, .55, 0, () => {
    for (const s of [-1, 1]) { // alas
      const C = curva(w, 13.2, X, 11, 7).map(([x, y]) => [s * x, y]), P = [[s * X, -2], ...C.slice().reverse(), [s * w, -2]], V = [{ t: 'r', x: s * 7.55, y: 6.8, w: 1.1, h: 1.9, cel: MAD, marco: .18, prof: .3, cm: pie, reja: 1 }, { t: 'o', x: s * 7.4, y: 2.2, w: 1, h: 1.9, cel: NEGRO, marco: .24, prof: .35, cm: pie }];
      o.con(lad, LADRILLO, () => o.extru(area2(P) < 0 ? P.slice().reverse() : P, -.9, 0, { detras: true, agujeros: V.map(h => Obra.contorno(h)) })); for (const h of V) o.hueco(h);
      o.con(pie, LISO, () => borde(C, .3, -1, .16)); o.con('#b9a68e', PIEDRA, () => o.caja(s * (w + X) / 2, -2, .06, X - w, 3.7, .12, 'bk'));
    }
    // calle central
    const T = [[w, H1], [w - .7, H1], ...curva(w - .9, H1 + .1, 2.7, 17.3, 5), ...Array.from({ length: 9 }, (_, k) => [2.35 * cos(PI * k / 8), 17.3 + (H2 - 17.3) * sin(PI * k / 8)]), ...curva(-(w - .9), H1 + .1, -2.7, 17.3, 5).reverse(), [-(w - .7), H1], [-w, H1]];
    const pta = { t: 'a', x: 0, y: .05, w: 3, h: 6.4, cel: PUE, prof: .9, marco: .55, sal: .2, cm: pie }, ven = { t: 'r', x: 0, y: 12.4, w: 1.5, h: 2.2, cel: VEN, prof: .4, marco: .22, sal: .1, cm: pie };
    o.con(sil, PIEDRA, () => o.extru([[-w, -2], [w, -2], ...T], -1.1, .3, { detras: true, agujeros: [pta, ven].map(h => Obra.contorno(h)) })); o.en(0, 0, .3, 0, () => { o.hueco(pta); o.hueco(ven); });
    o.con(pie, LISO, () => {
      borde(T, .34, -1.2, .55); for (const s of [-1, 1]) for (let y = 1.8, k = 0; y < H1 - .8; y += .62, k++) o.caja(s * (w - (k % 2 ? .5 : .36)), y, .34, k % 2 ? 1 : .72, .56, .14, 'k');
      for (const [x, y] of [[w - .35, H1], [2.75, 17.3]]) for (const s of [-1, 1]) o.jarron(s * x, y + .1, -.3, 1.1); o.jarron(0, H2, -.3, 1.3);
      o.escudo(0, 16.1, .45, 1.6); o.cornisa([[-1.05, .3], [1.05, .3]], 14.9, .35, .35, false);
    });
    // portada
    o.con(pie, PIEDRA, () => { for (const s of [-1, 1]) { o.caja(s * 2.95, -2, .75, 2.1, 3.9, .95, 'bk'); o.caja(s * 2.95, 1.9, .55, 1.9, 6.4, .5, 'bk'); o.caja(s * 2.95, 8.3, .8, 2.2, 1.3, 1, 'k'); } });
    o.con(pie, LISO, () => {
      for (const s of [-1, 1]) {
        for (const x of [2.45, 3.45]) { o.torno([[.44, 1.9], [.44, 2.1], [.36, 2.25], [.36, 2.4], [.34, 7.2], [.4, 7.3], [.36, 7.4], [.52, 8.15], [.52, 8.3]], { x: s * x, z: 1.08, seg: o.q ? 12 : 8 }); }
        o.cornisa([[s * 2.95 - 1.15, 1.2], [s * 2.95 + 1.15, 1.2]], 9.4, .5, .4, false); o.caja(s * 2.95, 9.4, .7, 2.5, .5, 1.1, '');
        const A = curva(4.15, 9.9, 1.55, 11.7, 6).map(([x, y], k, L) => [x, L[0][1] + (L[L.length - 1][1] - L[0][1]) * (k / 6) ** 1.25]), B = A.map(([x, y]) => [x, y - .48]).reverse(), Q = [...A, ...B].map(([x, y]) => [s * x, y]); o.extru(area2(Q) < 0 ? Q.reverse() : Q, .3, 1.35); // medio frontón
        const R = [[4, 9.8], ...A.slice(1).map(([x, y]) => [x, y - .4]), [1.6, 9.8]].map(([x, y]) => [s * x, y]); o.extru(area2(R) < 0 ? R.reverse() : R, .3, .8); o.jarron(s * 2.95, 11.2, .7, 1.1);
      }
      o.caja(0, 7.1, .42, 3.6, .3, .24, 'k'); o.estatua(0, 8.1, .62, 3.4); for (const [x, y, r] of [[-.8, 8.1, .42], [.8, 8.1, .42], [-.95, 9, .34], [.95, 9.2, .34], [-.7, 10.6, .3], [.7, 10.8, .3]]) o.torno([[r, 0], [r * .8, .3], [0, .42]].map(([a, b]) => [a, y + b]), { x, z: .45, seg: 7, suave: 1 });
      o.caja(0, -.1, 1.2, 8.2, .22, 1.6, 'b');
    });
  });
}
/** Santa Eulalia: torre de ladrillo con pilastras de esquina y portada lateral de frontón curvo con las aspas, medidas sobre una foto desde la calle de enfrente */
function eulalia(o, W) {
  frenteEulalia(o, W);
  const lad = '#b08a74', pie = '#cbb59c', l = 5.2, F = ([x, y]) => { const u = x - 1326.65, v = y - 17.75; return [u * .553 - v * .833, -u * .833 - v * .553]; }, [tx, tz] = F([1322.6, 28.75]), p = rectp(-l / 2, -l / 2, l / 2, l / 2), Y = [7.9, 15.3, 22.6];
  o.en(tx, 0, tz, 0, () => {
    o.con(lad, LADRILLO, () => o.caras(l, (q, w, i) => {
      o.pano([-w / 2, -2, w / 2, Y[0]], [{ t: 'o', x: 0, y: 3.7, w: .75, cel: NEGRO, prof: .3, marco: .22, sal: .06, cm: pie }]);
      o.pano([-w / 2, Y[0], w / 2, Y[1]], [{ t: 'r', x: 0, y: 10.1, w: 1.05, h: 2.2, cel: VEN, prof: .3, marco: .12, sal: .06, cm: pie, bal: .35 }]);
      o.pano([-w / 2, Y[1], w / 2, Y[2]], [{ t: 'a', x: 0, y: 16.6, w: 1.3, h: 3.6, cel: NEGRO, prof: .55, marco: .16, sal: .06, cm: pie, bal: .35 }]);
      o.con(pie, LISO, () => {
        o.extru([[-.6, 12.4], [.6, 12.4], [.95, 13.2], [.2, 13.15], [.2, 13.4], [-.2, 13.4], [-.2, 13.15], [-.95, 13.2]], 0, .1); o.caja(0, Y[0], .08, w, 1.15, .16, 'k'); o.caja(0, Y[1] + .3, .08, w, .8, .16, 'k'); o.caja(0, -2, .1, w + .1, 2.9, .2, 'bk');
        for (const s of [-1, 1]) { const x = s * (w / 2 - .56); o.pilastra(x, .9, 1.1, 5.9, .14); o.pilastra(x, Y[0] + 1.1, 1.05, 5, .14); o.pilastra(x, Y[1] + 1.1, .95, 5, .14); }
        for (const y of [Y[0] - 1.1, Y[1] - 1.05, Y[2] - 1]) o.caja(0, y, .06, w, .75, .12, 'k');
      });
    }));
    o.con(pie, LISO, () => { o.cornisa(p, Y[0] - .4, .5, .5); o.cornisa(p, Y[1] - .5, .6, .6); o.cornisa(p, Y[2] - .5, .65, .65); });
    o.piramide(p, Y[2] + .15, 3.2, 0, 0, { vuelo: .5, col: '#7c8f94', capa: VIDRIADA }); o.con('#2f2a22', LISO, () => { o.torno([[.2, Y[2] + 3.1], [.28, Y[2] + 3.5], [0, Y[2] + 3.8]], { seg: 6 }); o.cruz(0, Y[2] + 3.7, 0, 1.3, .07); });
  });
  o.lado(F([1337, 39.2]), F([1324.6, 30.8]), (q, W) => o.en(W / 2 - 2.6, 0, .05, 0, () => o.con(pie, LISO, () => { // portada lateral
    o.hueco({ t: 'a', x: 0, y: .05, w: 2.05, h: 4.1, cel: PUE, prof: -.03, marco: .3, sal: .16, cm: pie }); for (const s of [-1, 1]) for (const [x, w] of [[1.55, .5], [2.05, .42]]) o.pilastra(s * x, 0, w, 4.7, .2);
    o.caja(0, 4.7, .14, 4.5, .55, .28, 'k'); o.cornisa([[-2.3, .1], [2.3, .1]], 5.2, .35, .3, false); o.fronton(0, 5.5, 4.8, 1.15, .45, 'c'); for (const g of [-.75, .75]) o.girado(0, 4.72, .3, 0, 0, g, () => o.caja(0, -.55, 0, .13, 1.1, .1, 'k'));
  })));
}
const PARROQUIAS = [
  // Santa Catalina: junto a Gran Vía, con la vieja torre del concejo
  parroquia('sta_catalina', 'Iglesia de Santa Catalina', [655.4, 19.3], [659.3, 2.8], { fondo: 32, h: 8.6, muro: '#dcbc8c', trim: '#ebdfc4', teja: '#33608f', nave: [9.6, 12.4, 15], torres: [{ x: -5.2, z: -3, l: 5.6, h: 24, cuerpos: 2, remate: 'plano' }], hast: [9.4, 12.4, 15.6, 't'], xf: 2, medio: 7.6, pil: [-4.2, 4.2],
    huecos: [{ t: 'a', x: 0, y: .1, w: 2.4, h: 4.8, cel: PUE, marco: .4, sal: .3, fr: 't' }, { t: 'o', x: 0, y: 10.6, w: 1.8, cel: GOT }] }),
  // San Pedro: ladrillo y piedra, cúpula radial sobre el presbiterio
  parroquia('san_pedro', 'Iglesia de San Pedro', [588.5, -66], [594.5, -81], { fondo: 30, h: 8.4, muro: '#cf9a72', capa: LADRILLO, trim: '#e6d7b6', teja: '#35639a', nave: [9.4, 12.6, 15.2], cup: { z: -22, R: 4.8, y: 14, tambor: 2.6, alto: 4.4, linterna: 2.4 }, torres: [{ x: 5.2, z: -2.6, l: 4.8, h: 22, cuerpos: 2, remate: 'cupulin' }], hast: [9.6, 12.2, 15.8, 'm'], pil: [-4.2, 4.2], medio: 7.4, port: [{ h: 7, w: 2.3 }], huecos: [{ t: 'o', x: 0, y: 10.4, w: 1.8, cel: GOT }] }),
  // San Miguel: barroca, con el camarín y la media naranja a poniente
  parroquia('san_miguel', 'Iglesia de San Miguel', [534, 281.6], [532.4, 299.6], { fondo: 28, h: 8.8, muro: '#d8ab7a', trim: '#ebdcbc', teja: '#33608f', nave: [10, 13, 15.8], cru: { z: -20, l: 18, w: 9 }, cup: { z: -20, R: 4.6, y: 14.6, tambor: 2.8, alto: 4.4, linterna: 2.6 }, torres: [{ x: -6.4, z: -2.6, l: 4.8, h: 23, cuerpos: 2, remate: 'cupulin' }], hast: [11, 12.6, 16.6, 'm'], pil: [-4.8, 4.8], medio: 8, port: [{ h: 8, w: 2.4 }], huecos: [{ t: 'o', x: 0, y: 10.8, w: 1.8, cel: GOT }] }),
  // Santa Eulalia: frente a la plaza y la muralla
  parroquia('sta_eulalia', 'Iglesia de Santa Eulalia', [1321.5, 25.5], [1331.8, 10], { fondo: 38, h: 7.9, muro: '#b5917b', capa: LADRILLO, trim: '#cbb59c', teja: '#6d8a9c', nave: [10.4, 11.2, 14.6], cru: { z: -26, l: 22, w: 10 }, cup: { z: -26, R: 5.4, y: 14.2, tambor: 3, alto: 5, linterna: 2.8 }, extra: eulalia, lej: [{ x: -11.4, z: -2.7, l: 5.2, h: 26 }], ciego: (a, b) => abs(hypot(a[0] - b[0], a[1] - b[1]) - 15) < .8 }),
  // San Andrés, antigua iglesia de los agustinos: ladrillo, nave larga y cúpula de teja sobre el crucero, a poniente
  // San Antolín, rehecha en el XX: fachada a la plaza, a levante
  parroquia('san_antolin', 'Iglesia de San Antolín', [286.8, -37.5], [284.7, -24], { fondo: 40, h: 8.6, muro: '#c98a66', capa: LADRILLO, trim: '#e3d3b0', teja: '#8a8f92', nave: [11, 13.6, 16.4], ini: 9, hast: [12.6, 13.4, 17, 't'], pil: [-5.6, 5.6], medio: 8.6, port: [{ h: 8, w: 2.6 }], huecos: [{ t: 'o', x: 0, y: 11, w: 2, cel: GOT }] }),
];
export const LANDMARKS = [
  { key: 'catedral', nombre: 'Catedral de Murcia', id: 'eca28756-1801-421f-84b0-647f9e865f5f', x: 998.4, z: 105.8, cota: 41.3, radius: 70, build: buildCatedral, far: lejosCatedral },
  { key: 'fuensanta', nombre: 'Santuario de la Fuensanta', id: 'ff2475f7-48ba-4ddc-9d4f-c654e577414a', x: 1914.2, z: 5269.5, cota: 133, radius: 28, build: buildFuensanta, far: lejosFuensanta },
  { key: 'ig_alberca', nombre: 'Iglesia del Rosario (La Alberca)', id: 'c4ff154d-f3eb-413b-a966-3b63a3b6e277', x: 95.4, z: 4854.8, cota: 52.4, radius: 23, build: IGLESIAS.ig_alberca },
  { key: 'ig_carmen', nombre: 'Iglesia del Carmen', id: '1443e0bb-e291-4f08-88cb-3ed37983a85c', x: 879.0, z: 637.3, cota: 43.6, radius: 35, build: IGLESIAS.ig_carmen },
  { key: 'ig_bartolome', nombre: 'Iglesia de San Bartolomé', id: '09eb6592-036a-4bef-8ea2-152f86c216f0', x: 822.8, z: -41.8, cota: 41.8, radius: 32, build: IGLESIAS.ig_bartolome },
  { key: 'ig_domingo', nombre: 'Iglesia Conventual de Santo Domingo', id: 'e6373bfe-44fc-406d-98bc-1bec4b959382', x: 891.6, z: -245.5, cota: 41.7, radius: 36, build: buildDomingo },
  { key: 'ig_juan', nombre: 'Iglesia de San Juan Bautista', id: 'd67adbb6-e55e-48b1-817b-5b688a290146', x: 1259.4, z: 201.3, cota: 42.2, radius: 37, build: IGLESIAS.ig_juan },
  { key: 'ig_nicolas', nombre: 'Iglesia de San Nicolás de Bari', id: 'd607cc21-b091-4b34-a035-a1953cd8fc2f', x: 443.2, z: -92.5, cota: 42.9, radius: 28, build: IGLESIAS.ig_nicolas },
  { key: 'ig_lorenzo', nombre: 'Iglesia de San Lorenzo', id: '9b1a8050-c4da-4054-9520-8aacc9cc7b46', x: 1092.8, z: -150.8, cota: 40.6, radius: 28, build: IGLESIAS.ig_lorenzo },
  { key: 'ig_palmar', nombre: 'Iglesia de La Purísima (El Palmar)', id: 'b5ac12be-e0f4-491c-a8b8-c7e822ec2905', x: -1910.2, z: 4741.3, cota: 56.4, radius: 26, build: IGLESIAS.ig_palmar },
  { key: 'convento_catalina', nombre: 'Santa Catalina del Monte', id: 'a97649d7-1ce8-4162-9b3d-cfd16d624429', x: 352.0, z: 5606.4, cota: 108.6, radius: 23, build: IGLESIAS.convento_catalina },
  { key: 'convento_luz', nombre: 'Eremitorio de la Luz', id: 'c5176c5d-9343-4c6a-94ae-78d160d42853', x: 1368.6, z: 5753.8, cota: 161.2, radius: 21, build: IGLESIAS.convento_luz },
  { key: 'monteagudo', nombre: 'Castillo y Cristo de Monteagudo', id: null, x: 3734, z: -3932, cota: 102.1, radius: 70, build: buildMonteagudo, far: lejosMonteagudo },
  { key: 'ikea', nombre: 'IKEA', id: 'f9c9c2f7-756f-4207-b261-2e0f1b4d7f9a', x: -491.0, z: -4693.7, cota: 80, radius: 120, build: buildIkea },
  { key: 'toros', nombre: 'Plaza de Toros de Murcia', id: '21db93a8-0186-455c-be0d-ec4e90fc7154', x: 1535.0, z: -24.9, cota: 42.2, radius: 60, build: buildToros },
  { key: 'ayuntamiento', nombre: 'Ayuntamiento de Murcia', id: 'cb5cc1dc-fb3b-4a72-9062-8f5f62fdcbf8', x: 861.9, z: 163.5, cota: 42.6, radius: 38, build: buildAyuntamiento },
  { key: 'moneo', nombre: 'Ayuntamiento de Murcia, edificio Moneo', id: '0ba41772-617e-4353-bb9a-b98d75c7b2a5', x: 860.0, z: 130.5, cota: 42.0, radius: 24, build: buildMoneo },
  { key: 'episcopal', nombre: 'Palacio Episcopal de Murcia', id: '7532e9b6-0bd4-4e07-ac6f-d9f8ebded306', x: 920.8, z: 171.8, cota: 42.4, radius: 64, build: buildEpiscopal },
  { key: 'romea', nombre: 'Teatro Romea', id: 'a373a1da-650a-410f-bc61-7354bc2130d4', x: 821.8, z: -259.7, cota: 42.0, radius: 42, build: buildRomea },
  { key: 'casino', nombre: 'Real Casino de Murcia', id: '72742e07-547b-44f6-a92d-584c78a1defa', x: 993.6, z: -56.1, cota: 41.7, radius: 42, build: buildCasino },
  { key: 'almudi', nombre: 'Centro de Arte Palacio Almudí', id: '09d65cb3-84b6-4c50-b2a1-3dd11f1fa885', x: 614.9, z: 158.3, cota: 42.4, radius: 36, build: buildAlmudi },
  { key: 'merced', nombre: 'Facultad de Derecho', id: '25752a53-aeed-4bc2-bc31-d8bc2ffe8c77', x: 1155.7, z: -312.5, cota: 41.9, radius: 44, build: buildMerced },
  { key: 'ig_merced', nombre: 'Iglesia de la Merced', id: '8473eac6-e66c-4a61-96bf-1881749f4ae8', x: 1163.6, z: -278.2, cota: 41.7, radius: 38, build: IGLESIAS.ig_merced },
  { key: 'corte_ingles', nombre: 'El Corte Inglés', id: '205ed291-3728-4e83-8aa0-0147cc2d7e07', x: 536.9, z: -496.0, cota: 41.6, radius: 95, build: buildAlmacenes },
  { key: 'auditorio', nombre: 'Auditorio y Centro de Congresos Víctor Villegas', id: 'db983df5-c9a6-4093-8fd1-fe76c91271ff', x: 2308.6, z: 174.2, cota: 42.4, radius: 74, build: buildAuditorio },
  ...PARROQUIAS, ...CENTRO, ...CIUDAD, ...GASOLINERAS, ...ALBERCA, ...CAMPUS, ...CAMPUS2, ...BARRIOS, ...CONDOMINA, ...FUENSANTA, ...MONTEAGUDO, ...DOMINGO, ...CIRCULAR, ...MUBA, ...ESTACION_VIEJA, ...SALZILLO, ...PLAZAS, ...PLAZUELAS, ...SOBRIOS,
];

// Siluetas lejanas de los que no traen la suya: sin ellas quedaría el hueco de la planta al alejarse.
const BULTOS = { ikea: [H_IKEA, 15, '#1a4180', '#6f757a', 0], toros: [regular(24, 51), 14.8, '#d2bb92', '#8f8270', 3], ayuntamiento: [H_AYTO, 15.4, '#ecd9a9', '#b5714a', 3, 2], moneo: [H_MONEO, 19, '#cdb394', '#b9ad98', 4], episcopal: [H_EPIS, 19, '#a5645a', '#a98667', 3, 1.8], romea: [[[19.8, -31.1], [-17.2, -32.7], [-19.7, 31], [17.2, 32.8]], 16, '#d9977a', '#b5714a', 3, 3], casino: [H_CASINO, 12.6, '#dcb98c', '#b9a68c', 2], almudi: [H_ALMUDI, 13.2, '#d8a873', '#b5714a', 3, 1.8], merced: [H_MERCED, 13.6, '#c98661', '#b5714a', 3, 1.6], corte_ingles: [H_CI, 28, '#cfc8be', '#aaa69c', 0] };
for (const l of LANDMARKS) if (!l.far) l.far = l.build.far || (BULTOS[l.key] && lejosBulto(l.key, ...BULTOS[l.key]));

// Radio del modelo completo: más allá se ve la silueta (si no se indica, el del nivel de calidad).
const CERCA = { ikea: 600, toros: 500, corte_ingles: 500, auditorio: 500, estadio: 900, cc_condomina: 700, monteagudo: 900, catedral: 900, fuensanta: 900 };
for (const l of LANDMARKS) l.cerca = CERCA[l.key] || (l.plazos ? 450 : 320);
/** Funde todas las siluetas en una sola malla (una orden de dibujo): ver(i, sí) elige cuáles se dibujan rehaciendo el índice. */
export function unirLejos(lista) {
  const K = {}, G = lista.map(e => e.far && e.far.geometry), n = G.reduce((a, g) => a + (g ? g.attributes.position.count : 0), 0), ix = G.map(() => null); let base = 0, mat = null;
  const g0 = G.find(g => g); for (const k in g0.attributes) K[k] = new Float32Array(n * g0.attributes[k].itemSize);
  lista.forEach((e, i) => { const g = G[i]; if (!g) return; mat = mat || e.far.material; const c = g.attributes.position.count; for (const k in K) { const a = g.attributes[k], s = a.itemSize, D = K[k]; for (let j = 0; j < c; j++) for (let q = 0; q < s; q++) D[(base + j) * s + q] = a.array[j * s + q] * (a.normalized ? 1 / (a.array instanceof Uint8Array ? 255 : a.array instanceof Int8Array ? 127 : a.array instanceof Int16Array ? 32767 : 65535) : 1) + (k === 'position' ? [e.l.x, e.l.cota, e.l.z][q] : 0); }
    ix[i] = Uint32Array.from(g.index ? g.index.array : { length: c }, (v, j) => (g.index ? v : j) + base); base += c; g.dispose(); });
  const g = new THREE.BufferGeometry(), M = new THREE.Mesh(g, mat), si = ix.map(v => !!v), idx = new THREE.BufferAttribute(new Uint32Array(ix.reduce((a, v) => a + (v ? v.length : 0), 0)), 1); let sucio = true;
  for (const k in K) g.setAttribute(k, new THREE.BufferAttribute(K[k], g0.attributes[k].itemSize)); g.setIndex(idx); M.frustumCulled = false; M.name = 'siluetas'; M.layers.set(1); M.userData.setNight = lista.find(e => e.far).far.userData.setNight;
  M.userData.ver = (i, v) => { if (ix[i] && si[i] !== v) { si[i] = v; sucio = true; } };
  M.userData.rehaz = () => { if (!sucio) return; sucio = false; let c = 0; ix.forEach((v, i) => { if (v && si[i]) { idx.array.set(v, c); c += v.length; } }); g.setDrawRange(0, c); idx.needsUpdate = true; }; M.userData.rehaz(); return M;
}

export { Obra as _Obra };
