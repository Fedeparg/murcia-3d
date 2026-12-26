// Hospital General Universitario Reina Sofía. Planta de la ortofoto; alturas, huecos y materiales tomados de la vista desde la glorieta
// de la avenida Intendente Jorge Palacios: cuerpo alto de panel claro con el frente al río cóncavo y cubierta de vidrio a un agua sobre
// alero volado, pabellones traseros de chapa gris con ventanas en banda y helipuerto en la esquina.
import { planta, desplaza, PI, LISO, HORMIGON, MURO, PV, NEGRO, ALU } from './lm_obra.js';
import { placas, maquinas, zona, pano } from './lm_kit.js';
const { sin, cos, hypot, round, max } = Math;

const Y = 42.6, H = 28, PANEL = '#d9d8cd', JUNTA = '#b3b2a7', GRIS = '#a7adb1', VID = [1.7, 1.75, 1.75], OSC = [.42, .45, .48];
/** borde del alero sur, de poniente a levante; la pared va 1,1 m más adentro */
const ALERO = [[1614.6, -315.2], [1622, -313.2], [1630, -311.2], [1638, -309.2], [1646, -306.9], [1654, -304.3], [1662, -302.1], [1670, -300.4], [1680, -299], [1690, -298.5], [1700, -298.6], [1710, -299.2], [1720.6, -300.2]];
const PARED = ALERO.map(([x, y], i) => [i ? i === ALERO.length - 1 ? 1719.4 : x + .15 : 1615.6, y + 1.15]);
const TRAS = [[1753.6, -212.5], [1739, -207.2], [1716.3, -260.3], [1691, -274.8], [1683, -277.2], [1611.6, -297]];
/** barra de sección cuadrada entre dos puntos */
export function barra(o, a, b, g, seg = 4) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d) || 1, w = d.map(v => v / l), u = Math.abs(w[1]) > .9 ? [1, 0, 0] : [0, 1, 0], c = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], n = v => { const k = hypot(...v); return v.map(t => t / k); }, r = n(c(w, u)), s = c(r, w);
  const A = i => { const t = (i + .5) / seg * 2 * PI, e = g * .707; return [0, 1, 2].map(k => (r[k] * cos(t) + s[k] * sin(t)) * e); }; for (let i = 0; i < seg; i++) { const p = A(i), q = A(i + 1), m = (v, k) => v.map((t, j) => t + k[j]); o.cara([m(a, p), m(b, p), m(b, q), m(a, q)]); }
}
/** ventana enrasada: cerco metálico y vidrio, con la esquina inferior izquierda en (x,y) */
const vent = (o, x, y, w, h, { cel = MURO, tono = VID, hojas = 1, cerco = '#b9bdba', z = .03 } = {}) => { if (o.q) o.con(cerco, LISO, () => pano(o, x - .06, y - .06, x + w + .06, y + h + .06, z)); for (let i = 0; i < hojas; i++) { const a = x + w * i / hojas + (i ? .025 : 0), b = x + w * (i + 1) / hojas - (i < hojas - 1 ? .025 : 0); o.celda([[a, y, z + .015], [b, y, z + .015], [b, y + h, z + .015], [a, y + h, z + .015]], cel === NEGRO ? cel : cel + (o.rnd() < .45 ? 1 : 0), tono); } };
/** banda corrida partida en grupos de hojas */
const banda = (o, x0, x1, y, h, { grupo = 4, ancho = 1.15, hueco = 1.3, tono = VID } = {}) => { const g = grupo * ancho, n = max(1, round((x1 - x0 + hueco) / (g + hueco))), p = (x1 - x0 + hueco) / n; for (let i = 0; i < n; i++) vent(o, x0 + p * i, y, p - hueco, h, { hojas: o.q > 1 ? grupo : 2, tono }); };
const juntas = (o, l, y0, y1, paso, col) => { if (o.q) o.con(col, LISO, () => { for (let y = y0 + paso; y < y1 - .2; y += paso) pano(o, -l / 2, y, l / 2, y + .035, .012); }); };

const principal = o => o.ed(Y, () => {
  const P = planta(o.m([...PARED, ...TRAS])), n = PARED.length, W = o.m(PARED);
  // basa de dos alturas, adelantada, y planta intermedia retranqueada bajo el vuelo
  const B = planta(o.m([[1614.4, -317.2], [1622, -315.6], [1630, -313.6], [1638, -311.6], [1647, -309], [1650, -300], [1640, -296], [1611.4, -297]])); o.con(PANEL, HORMIGON, () => o.prisma(B, -1.5, 4.7, false)); o.con('#a59f92', LISO, () => o.tapa(B, 4.7));
  o.con('#c9c7bc', LISO, () => o.prisma(desplaza(P, -1.3), -1.5, 6.3, false)); o.con('#8e8b84', LISO, () => o.tapa(P, 6.3, [], true));
  // cuerpo alto
  o.con(PANEL, HORMIGON, () => o.prisma(P, 6.3, H, false)); o.con('#8d8a83', LISO, () => o.tapa(P, H));
  if (o.lejos) o.con('#66757e', LISO, () => { for (let i = 0; i + 1 < n; i++) o.linea(PARED[i], PARED[i + 1], (q, l) => { for (let k = 0; k < 6; k++) pano(o, -l / 2 + 1.2, 7.8 + 3.3 * k, l / 2 - 1.2, 8.8 + 3.3 * k, .3); }); });
  else {
    const en = (x, fn) => { for (let i = 0; i + 1 < n; i++) if (x >= PARED[i][0] && x < PARED[i + 1][0]) o.linea(PARED[i], PARED[i + 1], (q, l) => fn((((x - PARED[i][0]) / (PARED[i + 1][0] - PARED[i][0])) - .5) * l, l)); };
    for (let k = 0; k < 6; k++) { const y = H - 3.75 - 3.3 * k; // frente al río: bandas junto a la esquina y, después, parejas de ventanas en espejo
      for (const [a, b] of [[1617, 1621.4], [1622.2, 1629.4]]) en(a, x => vent(o, x, y + .25, b - a, .88, { hojas: round((b - a) / 1.1) }));
      for (let j = -9; j < 3; j++) { en(1700 + 7.2 * j, x => { vent(o, x - .43, y, .86, 1.78); vent(o, x + .62, y + .22, .72, .72, { cel: NEGRO, tono: OSC, cerco: '#c4c3b9' }); }); en(1704.8 + 7.2 * j, x => { vent(o, x - .43, y, .86, 1.78); vent(o, x - 1.34, y + .22, .72, .72, { cel: NEGRO, tono: OSC, cerco: '#c4c3b9' }); }); }
    }
    // testero de poniente: una columna de ventanas estrechas
    o.linea([1611.6, -297], PARED[0], (q, l) => { for (let k = 0; k < 6; k++) vent(o, l * .12, H - 3.2 - 3.3 * k, .95, 1.8); banda(o, -l / 2 + 1, l / 2 - 1.6, 4.9, 1.2, { hueco: 1.8, tono: OSC }); });
    // ala de levante, hacia la calle, y caras al patio
    o.linea(PARED[n - 1], TRAS[0], (q, l) => { for (let k = 0; k < 6; k++) for (let x = -l / 2 + 4; x < l / 2 - 3; x += 7.2) { const y = H - 3.75 - 3.3 * k; vent(o, x, y, .86, 1.78); vent(o, x + 1.05, y + .22, .72, .72, { cel: NEGRO, tono: OSC, cerco: '#c4c3b9' }); vent(o, x + 4.4, y, .86, 1.78); } });
    for (const [a, b] of [[TRAS[1], TRAS[2]], [TRAS[4], TRAS[5]]]) o.linea(a, b, (q, l) => { for (let k = 0; k < 6; k++) banda(o, -l / 2 + 2, l / 2 - 2, H - 3.5 - 3.3 * k, 1.1, { hueco: 2.4 }); });
    // letras verdes entre las dos bandas altas
    o.linea(PARED[0], PARED[2], (q, l) => { const z = .55; o.texto('HOSPITAL REINA SOFÍA', .9, H - 5.25, z, .98, { col: '#1f7443', ancho: l - 1.2 }); });
    // basa: bandas de ventanas; a levante del vuelo, soportales con el vestíbulo acristalado
    o.linea([1611.4, -297], [1614.4, -317.2], (q, l) => banda(o, -l / 2 + 1.4, l / 2 - 1.6, 1.85, .85, { grupo: 3 })); for (let i = 0; i < 4; i++) o.linea([[1614.4, -317.2], [1622, -315.6], [1630, -313.6], [1638, -311.6]][i], [[1622, -315.6], [1630, -313.6], [1638, -311.6], [1647, -309]][i], (q, l) => banda(o, -l / 2 + .7, l / 2 - .7, 1.85, .85, { grupo: 3 }));
    const V = desplaza(P, -1.27), F = V.filter((p, i) => 1); o.lados(F, (q, l) => { if (l < 3) return; const m = max(1, round(l / 2.4)); for (let i = 0; i < m; i++) { const a = -l / 2 + l * i / m + .12, b = -l / 2 + l * (i + 1) / m - .12; o.celda([[a, .3, .02], [b, .3, .02], [b, 5.4, .02], [a, 5.4, .02]], ALU + (o.rnd() < .6 ? 1 : 0), [.6, .66, .7]); } });
    o.con('#cfcdc2', HORMIGON, () => { for (let i = 4; i < n; i++) o.caja(W[i][0], -1, W[i][1] - .6, .7, 7.3, .7, ''); });
    o.linea([1676, -299.4], [1694, -298.4], (q, l) => { o.con('#b9bab4', LISO, () => { o.caja(0, 4.4, 2.6, l, .35, 6.4, ''); for (const x of [-l / 2 + .6, 0, l / 2 - .6]) o.caja(x, -1, 5.3, .22, 5.4, .22, ''); }); });
  }
  // cubierta de vidrio a un agua: del alero (28 m) sube hacia el norte; bajo ella queda a la vista el tímpano oscuro
  const E = o.m(ALERO), T = ALERO.map(([x, y]) => { const t = (x - 1614.6) / (1684 - 1614.6); return x <= 1684 ? [1610.8 + (1683 - 1610.8) * t, -296.4 + (-276.8 + 296.4) * t, H + 2.7] : [x, y + 9.5, H + 1.5]; }), N = T.map(p => [...o.m([p])[0], p[2]]);
  for (let i = 0; i + 1 < n; i++) {
    const a = E[i], b = E[i + 1], c = N[i + 1], d = N[i], y0 = H + .12, nu = o.lejos ? 1 : 2, nv = o.lejos ? 1 : 5, S = (u, v) => { const x0 = a[0] + (b[0] - a[0]) * u, z0 = a[1] + (b[1] - a[1]) * u, x1 = d[0] + (c[0] - d[0]) * u, z1 = d[1] + (c[1] - d[1]) * u, h = d[2] + (c[2] - d[2]) * u; return [x0 + (x1 - x0) * v, y0 + .42 + (h - y0) * v, z0 + (z1 - z0) * v]; };
    if (o.lejos) o.con('#4c5c69', LISO, () => o.cara([S(0, 0), S(1, 0), S(1, 1), S(0, 1)])); else for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) o.celda([S(u / nu, v / nv), S((u + 1) / nu, v / nv), S((u + 1) / nu, (v + 1) / nv), S(u / nu, (v + 1) / nv)], PV, [.95, 1.1, 1.2]);
    o.con('#85827f', LISO, () => { o.cara([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y0 + .42, b[1]], [a[0], y0 + .42, a[1]]]); }); // canto del alero
    o.con('#6f6c69', LISO, () => { const s = p => { const q = S(p[0], p[1]); q[1] -= .42; return q; }; o.cara([s([0, 1]), s([1, 1]), s([1, 0]), s([0, 0])]); });
    o.con('#c9c7bc', LISO, () => { const h0 = H - .1; o.cara([[c[0], h0, c[1]], [d[0], h0, d[1]], [d[0], d[2] + .42, d[1]], [c[0], c[2] + .42, c[1]]]); });
  }
  o.con('#4b4744', LISO, () => { for (const [i, r] of [[0, 0], [n - 1, 1]]) { const a = E[i], d = N[i], k = [[d[0], H, d[1]], [a[0], H, a[1]], [a[0], H + .54, a[1]], [d[0], d[2] + .42, d[1]]]; o.cara(r ? k.reverse() : k); } });
  placas(o, planta(o.m([[1724, -291], [1721.5, -262], [1739.5, -209.5], [1751, -213.5]])), H, { ang: 1.19, margen: 1 });
});
const helipuerto = o => o.ed(Y, () => {
  const [c] = o.m([[1708.4, -282]]), R = 14.7, G = o.lejos ? 14 : 36, D = planta(o.m([[1690.6, -275.2], [1716.6, -263.8], [1722.6, -276.5], ...Array.from({ length: 19 }, (_, i) => { const a = .35 - i / 18 * 3.35; return [1708.4 + R * cos(a), -282 + R * sin(a)]; })]));
  o.con('#d3cdbd', LISO, () => { o.prisma(D, H + 2.9, H + 3.5, false); o.tapa(D, H + 3.5); }); o.con('#5b534c', LISO, () => { o.tapa(D, H + 2.9, [], true); o.torno([[8.5, H], [9.5, H + 1], [R - .1, H + 2.95]], { x: c[0], z: c[1], seg: G }); }); o.con('#c3bcab', LISO, () => o.prisma(planta(o.m([[1692, -276], [1716, -265.5], [1721, -276], [1714, -290], [1700, -290]])), H, H + 2.9, false)); if (o.lejos) return;
  o.con('#f3f2ec', LISO, () => { for (const [w, d] of [[2.4, 7], [7, 2.4]]) o.cara([[c[0] - w / 2, H + 3.53, c[1] + d / 2], [c[0] + w / 2, H + 3.53, c[1] + d / 2], [c[0] + w / 2, H + 3.53, c[1] - d / 2], [c[0] - w / 2, H + 3.53, c[1] - d / 2]]); });
  o.con('#8d8b88', LISO, () => { const p = (i, r, y) => { const a = i / 34 * 2 * PI; return [c[0] + r * cos(a), y, c[1] + r * sin(a)]; }; for (let i = 0; i < 34; i++) { barra(o, p(i, R, H + 3.4), p(i, R + 2.7, H + 5.6), .1); for (const [r, y, g] of [[R + .9, H + 4.1, .05], [R + 1.8, H + 4.85, .05], [R + 2.7, H + 5.6, .11]]) barra(o, p(i, r, y), p(i + 1, r, y), g); } });
});
/** pabellón gris de chapa en hiladas horizontales, ventanas en banda por planta; libre: lados sobre pilares */
function gris(o, pts, h, patios, libre = [], bajo = null, pies = []) { o.ed(Y, () => {
  const P = planta(o.m(pts)), y0 = 4.6, K = patios.map(p => o.m(p)); o.con(GRIS, LISO, () => o.prisma(P, y0, h, false)); o.con('#c9c1b0', LISO, () => o.tapa(P, h - .6, K)); o.con('#77736c', LISO, () => o.tapa(P, y0, [], true)); const Q = desplaza(P, -.35); o.con('#d3d2cb', LISO, () => { for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; o.cara([[P[i][0], h, P[i][1]], [P[j][0], h, P[j][1]], [Q[j][0], h, Q[j][1]], [Q[i][0], h, Q[i][1]]]); o.cara([[Q[j][0], h - .6, Q[j][1]], [Q[i][0], h - .6, Q[i][1]], [Q[i][0], h, Q[i][1]], [Q[j][0], h, Q[j][1]]]); } });
  o.con('#cfcabb', HORMIGON, () => { o.prisma(bajo ? planta(o.m(bajo)) : desplaza(P, libre.length ? -4.5 : -.4), -1.5, y0, false); for (const [x, z] of o.m(pies)) o.caja(x, -1.2, z, .65, y0 + 1.2, .65, ''); });
  for (const p of K) { const R = planta(p).reverse(); o.con('#8d9396', LISO, () => { for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; o.cara([[a[0], 5, a[1]], [b[0], 5, b[1]], [b[0], h - .6, b[1]], [a[0], h - .6, a[1]]]); } }); o.con('#6f6a60', LISO, () => o.tapa(planta(p), 5.05)); }
  o.lados(P, (q, l, i) => { if (o.lejos) { o.con('#55606a', LISO, () => { for (let k = 0; k < 3; k++) pano(o, -l / 2 + 2, h - 3.05 - 3.4 * k, l / 2 - 2, h - 2 - 3.4 * k, .3); }); return; }
    juntas(o, l, y0, h, 1.02, '#878d91'); for (let k = 0; k < 3; k++) banda(o, -l / 2 + (l > 40 ? 7 : 1.2), l / 2 - 1.2, h - 3.05 - 3.4 * k, 1.05, { grupo: 3, ancho: 1.25, hueco: 1.1, tono: [.7, .8, .86] });
    if (libre.length) { o.con('#d6d1c2', HORMIGON, () => { const n = round(l / 5); for (let j = 0; j <= n; j++) o.caja(-l / 2 + .7 + (l - 1.4) * j / n, -1.2, -.6, .65, y0 + 1.2, .65, ''); }); } });
  }); }
const TRASERO = [
  o => gris(o, [[1594.8, -258], [1706.5, -228.8], [1698.5, -262], [1603, -289.2]], 15.9, [[[1617.5, -260], [1623.5, -258.5], [1627, -273.5], [1620.8, -275.5]], [[1645.3, -252.5], [1651, -251.5], [1654.8, -266.5], [1649, -268]], [[1680, -243], [1685.5, -241.5], [1689.5, -257], [1683.5, -259]]], [1]),
  o => { const y = Y + 15.3; placas(o, planta(o.m([[1626, -258], [1643, -254], [1646.5, -266], [1629, -270.5]])), y, { ang: .255 }); placas(o, planta(o.m([[1654, -250], [1678, -244], [1681, -254], [1657, -260]])), y, { ang: .255 }); placas(o, planta(o.m([[1599.5, -270], [1615, -266], [1617, -277], [1602.5, -281]])), y, { ang: .255 }); if (!o.lejos) o.ed(Y, () => { const [p] = o.m([[1607, -262.5]]); o.en(p[0], 15.2, p[1], .25, () => o.con('#ecebe5', LISO, () => o.caja(0, 0, 0, 11, 3, 9, 'b'))); });
    o.ed(Y, () => { const L = planta(o.m([[1609.6, -291], [1611.5, -296.9], [1683, -277.1], [1681.5, -271.8]])); o.con(PANEL, HORMIGON, () => o.prisma(L, -1.5, 9, false)); o.con('#46555f', LISO, () => o.tapa(L, 9)); for (const [a, b] of [[1637, 1643.5], [1654, 1658]]) { const f = x => -289.8 + (x - 1603) * .2874, C = planta(o.m([[a, f(a) + 1], [b, f(b) + 1], [b + 1.8, f(b) - 6.5], [a + 1.8, f(a) - 6.5]])); o.con('#cfcdc2', LISO, () => o.prisma(C, 5.4, 9.2)); } if (!o.lejos) o.linea([1609.6, -291], [1611.5, -296.9], (q, l) => vent(o, -1, 5.2, 2, 2.2, { hojas: 2 })); }); },
  o => gris(o, [[1660, -194.8], [1744.6, -171.8], [1753.5, -201.5], [1669.5, -226]], 16.6, [[[1684.8, -204.5], [1688.5, -203.5], [1691, -212.5], [1687, -213.7]], [[1701, -199.8], [1705, -198.8], [1708, -207.5], [1703.5, -208.7]], [[1735, -185.5], [1737.8, -184.7], [1741.5, -200], [1738.3, -200.8]]], [], [[1660.4, -195], [1736.6, -174.4], [1745.2, -203.6], [1669.8, -225.6]], [[1744, -172.8], [1748.2, -186.3], [1752.6, -200.9]]), // el extremo de levante vuela sobre el paso de ambulancias
  o => { const y = Y + 16; placas(o, planta(o.m([[1663.5, -197], [1671, -195], [1677, -217], [1670.5, -219]])), y, { ang: .27 }); maquinas(o, planta(o.m([[1690, -200], [1700, -197], [1704, -212], [1694, -214]])), y, 3, 8); },
];
/** tres mástiles blancos y arriate de la glorieta */
const GLORIETA = o => { if (o.lejos) return; o.con('#eeeeea', LISO, () => { for (const [x, y] of [[1600.2, -336.1], [1602, -335.6], [1604.1, -335.4]]) { const [p] = o.m([[x, y]]); o.torno([[.09, Y - .3], [.045, Y + 8]], { x: p[0], z: p[1], seg: 6 }); } }); };
const pasos = [principal, helipuerto, ...TRASERO, GLORIETA];
export const REINA = zona('reina_sofia', 'Hospital Reina Sofía', 1675, -245, 95, pasos, { foco: '#fff1d8', fuerza: .14, ventanas: 1.2 });
