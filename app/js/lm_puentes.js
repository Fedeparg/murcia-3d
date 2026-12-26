// Puentes blancos del Segura: arcos del Hospital (con foto), pasarela de Vistabella (planta de la ortofoto y altura por su sombra) y farolas de La Fica.
// Marco de cada pieza: tablero en y=0, a lo largo de Z. El tablero que se pisa y sus barandillas los pone structures.js.
import { Obra, PI, LISO, PIEDRA } from './lm_obra.js';
import { barra } from './lm_estatuas.js';
const { sin, cos, max, min } = Math, BL = '#f1f1ee';

/** Arco del puente del Hospital: tubo blanco volcado hacia fuera (+X) sobre una viga clara, con péndolas cruzadas que salen de dos en dos de cada boquilla. */
export function buildArcoHospital(len = 54, { q = 2 } = {}) {
  const o = new Obra(q); o.y0 = -50; const L = len, x0 = 5.6, h = 12.3, v = 5.8, n = o.q ? 26 : 10, P = t => { const k = 4 * t * (1 - t); return [x0 + v * k, h * k - .1, L / 2 - L * t]; }, nb = o.q ? 27 : 13;
  o.con(BL, LISO, () => {
    for (let i = 0; i < n; i++) barra(o, P(i / n), P((i + 1) / n), .33 + .1 * Math.abs(1 - 2 * i / n), 8, .33 + .1 * Math.abs(1 - 2 * (i + 1) / n));
    // viga de borde: cara inclinada a la calzada, tubo por remate y losa clara con las boquillas
    o.extru([[4.35, -.95], [7.2, -.95], [7.2, .12], [4.95, .12], [4.7, .62], [4.42, .62]], -L / 2, L / 2, { detras: true }); barra(o, [4.56, .68, -L / 2], [4.56, .68, L / 2], .17, 8); for (const s of [-1, 1]) o.caja(5.6, -.3, s * (L / 2 + .7), 2.4, .5, 1.6);
    for (let i = 1; i < nb; i++) { const z = L / 2 - L * i / nb; barra(o, [x0 - .05, .1, z], [x0 + .16, .62, z], .2, 7, .07); }
    if (o.q) for (let i = 0; i < 38; i++) o.caja(7.8, -.42, -L / 2 + L * (i + .5) / 38, 1.4, .3, .32, ''); // costillas del borde de fuera
  });
  o.con('#dde0df', LISO, () => { for (let i = 1; i < nb; i++) { const t = i / nb; for (const s of o.q ? [-1, 1] : [1]) { const p = P(min(.985, max(.015, t + s * .13 * (.35 + 2.6 * t * (1 - t))))); if (p[1] > .9) barra(o, [x0 + .16, .6, L / 2 - L * t], p, .032); } } });
  return o.grupo('arco_hospital', { foco: '#ffffff', fuerza: .16 });
}
/** Paseo central del puente del Hospital: cúpulas de pletina en el eje y bancos de piedra junto a las barandillas. */
export function buildPaseoHospital(len = 44, { q = 2 } = {}) {
  const o = new Obra(q); o.y0 = -50; const n = 8; for (let i = 0; i < n; i++) { const z = -len / 2 + len * (i + .5) / n; o.con('#3c413e', LISO, () => { o.torno([[.52, 0], [.52, .07], [.44, .08]], { z, seg: 16 }); for (let k = 0; k < (o.q ? 9 : 4); k++) { const a = k * PI / 9; for (let j = 0; j < 5; j++) { const f = b => [cos(a) * .46 * cos(b), .06 + .46 * sin(b), z + sin(a) * .46 * cos(b)]; barra(o, f(j * PI / 5), f((j + 1) * PI / 5), .022); } } if (o.q) for (const y of [.2, .34]) o.torno([[.44 - y * .35, y], [.46 - y * .35, y + .03]], { z, seg: 14 }); }); }
  o.con('#cfcabe', PIEDRA, () => { for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const z = -len / 2 + len * (i + .5) / 5; o.caja(s * 3.9, .38, z, .55, .14, 2.2, ''); for (const k of [-.7, .7]) o.caja(s * 3.9, 0, z + k, .34, .38, .3, 'tb'); } });
  return o.grupo('paseo_hospital', { fuerza: 0 });
}
/** Pasarela de Vistabella: arco en el eje, péndolas a los dos bordes y tablero que se ensancha hacia las orillas. */
export function buildPuenteCalatrava(len = 55, { ancho = 6, q = 2 } = {}) {
  const o = new Obra(q); o.y0 = -50; const L = len, h = 12.6, n = o.q ? 28 : 12, a = ancho / 2 + .02, W = t => a + .55 + 2.2 * (2 * t - 1) ** 2, Z = t => -L / 2 + L * t, A = t => [0, h * 4 * t * (1 - t) - .1, Z(t)];
  o.con(BL, LISO, () => {
    for (let i = 0; i < n; i++) barra(o, A(i / n), A((i + 1) / n), .24 + .12 * sin(PI * i / n), 8, .24 + .12 * sin(PI * (i + 1) / n));
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n, x = W(t), y = W(u), z = Z(t), w = Z(u), C = (...p) => o.cara(s > 0 ? p : p.reverse());
      C([s * a, .03, z], [s * a, .03, w], [s * y, .16, w], [s * x, .16, z]); C([s * x, .16, z], [s * y, .16, w], [s * y, -.22, w], [s * x, -.22, z]); C([s * x, -.22, z], [s * y, -.22, w], [0, -1.15, w], [0, -1.15, z]); }
    for (let i = 1; i < n; i++) { const t = i / n, p = A(t); if (p[1] > 4) for (const s of [-1, 1]) barra(o, [s * (a + .12), .1, Z(t)], p, .055, 4, .03); }
  });
  o.con('#fff3d6', LISO, () => { for (const s of [-1, 1]) o.caja(s * (a + .06), .06, 0, .05, .05, L, 'b'); });
  return o.grupo('puente_calatrava', { foco: '#ffffff', fuerza: .22 });
}
/** Farolas blancas de brazo doble, con tirantes y campanas colgadas, a los dos lados del puente de La Fica. */
export function buildFarolasFica(len = 55, { q = 2 } = {}) {
  const o = new Obra(q); o.y0 = -50; const m = 4; for (const s of [-1, 1]) for (let i = 0; i < m; i++) o.en(s * 9.7, .1, -len / 2 + len * (i + .5) / m, 0, () => { o.con('#e4e7e6', LISO, () => { barra(o, [0, 0, 0], [0, 9, 0], .1, 7, .06); barra(o, [-1.9, 7.9, 0], [1.9, 7.9, 0], .045, 5); for (const k of [-1, 1]) { barra(o, [0, 8.9, 0], [k * 1.8, 7.93, 0], .012); o.torno([[.05, 7.85], [.1, 7.7], [.12, 7.55], [.3, 7.35], [.3, 7.3]], { x: k * 1.75, seg: 9 }); } }); o.con('#fff2d4', LISO, () => { for (const k of [-1, 1]) o.torno([[0, 7.05], [.17, 7.15], [.2, 7.3]], { x: k * 1.75, seg: 8 }); }); });
  return o.grupo('farolas_fica', { fuerza: 0 });
}
