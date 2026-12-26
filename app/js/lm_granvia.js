// Grandes almacenes de Gran Vía: caja ciega de aplacado claro de unos veintiocho metros, escaparates corridos bajo marquesina metálica y
// chaflán de vidrio oscuro hacia la plaza. Proporciones tomadas de fotos de calle; el rótulo es genérico, sin marca.
import { Obra, planta, desplaza, LISO, HORMIGON, CHAPA, MURO, PAUT } from './lm_obra.js';
import { maquinas, pano } from './lm_kit.js';
import { barra } from './lm_reina.js';
const { round, max } = Math;

const H = 28, PLA = '#cfc8be', MET = '#a9acac', VER = '#2f7a52';
export const HUELLA = [[-12.6, -44.6], [-69.9, -34.1], [-53.9, 53.2], [89.9, 22.6], [86.4, 7.7], [7.3, -58.9], [-4.7, -54.5]]; // Catastro, respecto a (536,9, 496)
export function buildAlmacenes(q) {
  const o = new Obra(q), P = planta(HUELLA), n = P.length;
  o.con(PLA, HORMIGON, () => o.prisma(P, 5.2, H, false)); o.con('#2c2b2a', LISO, () => o.prisma(P, -1.5, 5.2, false)); const T = desplaza(P, -.5); o.con('#a7a59f', LISO, () => o.tapa(T, H - 1.1)); o.con(PLA, LISO, () => { o.prisma(planta(T).slice().reverse(), H - 1.1, H, false); o.tapa(P, H, [T]); });
  const e = [88.1, 15.1];
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; o.lado(a, b, (q, l) => {
    const mx = (a[0] + b[0]) / 2 - e[0], mz = (a[1] + b[1]) / 2 - e[1], chaflan = Math.hypot(mx, mz) < 5; if (l < 3) return;
    o.con(MET, CHAPA, () => { o.caja(0, 4.75, 1.1, l + 1, .75, 2.2, 't'); }); o.con('#d9d9d5', LISO, () => o.cara([[-l / 2, 4.74, 0], [l / 2, 4.74, 0], [l / 2, 4.74, 2.2], [-l / 2, 4.74, 2.2]])); // marquesina
    if (chaflan) { o.con('#1f2224', LISO, () => pano(o, -l * .37, 5.6, l * .37, H - .8, .05)); const m = 7; for (let k = 0; k < m; k++) for (let j = 0; j < 6; j++) { const w = l * .74 / m, x = -l * .37 + w * k, h = 6.6 + j * 3.45; o.celda([[x + .06, h, .08], [x + w - .06, h, .08], [x + w - .06, h + 3.2, .08], [x + .06, h + 3.2, .08]], MURO + (o.rnd() < .15 ? 1 : 0), [.42, .43, .45]); }
      o.con('#141617', LISO, () => { for (let k = 0; k <= m; k++) o.caja(-l * .37 + l * .74 / m * k, 5.6, .16, .12, H - 6.4, .22, ''); for (let j = 0; j < 7; j++) o.caja(0, 6.5 + j * 3.45, .13, l * .74, .12, .14, ''); });
      for (let k = -1; k < 2; k++) o.celda([[k * 2.7 - 1.3, .05, .1], [k * 2.7 + 1.3, .05, .1], [k * 2.7 + 1.3, 3.3, .1], [k * 2.7 - 1.3, 3.3, .1]], PAUT + 1); return; }
    o.con(PLA, CHAPA, () => pano(o, -l / 2, 6, l / 2, 9.2, .07)); o.con('#aba49a', LISO, () => { for (let h = 12.9; h < H - 1; h += 3.75) pano(o, -l / 2, h, l / 2, h + .05, .02); const m = round(l / 5.4); for (let k = 1; k < m; k++) pano(o, -l / 2 + l * k / m - .025, 9.2, -l / 2 + l * k / m + .025, H, .02); }); // acanalado y juntas del aplacado
    const m = max(1, round(l / 4.2)), w = l / m; for (let k = 0; k < m; k++) { const x = -l / 2 + w * k; o.celda([[x + .12, .55, .06], [x + w - .12, .55, .06], [x + w - .12, 4.1, .06], [x + .12, 4.1, .06]], MURO + (o.rnd() < .85 ? 1 : 0), [.62, .6, .56]); }
    if (l > 30) { o.con('#55585a', LISO, () => { for (let x = -l / 2 + 3; x < l / 2; x += 6.2) { o.caja(x, 5.5, 1.7, .55, .3, .3, ''); } }); }
    if (l > 70) o.texto('GRANDES ALMACENES', (mz < 0 ? -1 : 1) * (l / 2 - 17), H - 6, .15, 2.4, { col: VER, ancho: 25 });
  }); }
  if (o.q) maquinas(o, planta([[70, 8], [-40, 40], [-52, -20], [6, -44]]), H - 1.1, 16, 9); o.con('#8f9294', LISO, () => { const a = [63, 9], b = [11, -34]; for (let k = 0; k < 9; k++) { const x = a[0] + (b[0] - a[0]) * k / 9, z = a[1] + (b[1] - a[1]) * k / 9; barra(o, [x, H - 1.1, z], [x, H + 1.4, z], .07); barra(o, [x, H + 1.4, z], [x + (b[0] - a[0]) / 9, H + 1.4, z + (b[1] - a[1]) / 9], .07); } });
  return o.grupo('corte_ingles', { foco: '#fff0dc', fuerza: .14, ventanas: 1.5 });
}
