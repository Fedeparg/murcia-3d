// Monteagudo: peñón, castillo de dos recintos, Cristo y cementerio de la ladera. Alturas y anchos medidos en fotos desde dos carreteras y en la ortofoto.
import { C, osc, mez, azar, planta, desplaza, ruido, Obra, PI, TAU, LISO, PIEDRA, ROCA, NEGRO } from './lm_obra.js';
import { zona } from './lm_kit.js';
const { floor, min, max, round, hypot, sin, cos, atan2, abs } = Math;

/** Sagrado Corazón de Jesús: 14 m de alto y 11 m de brazos abiertos. Mira a +z, base en y=0. */
function cristo(o, col = '#e9e6de') {
  o.con(col, LISO, () => {
    const nu = o.q ? 26 : 10, nv = o.q ? 14 : 6; // túnica con pliegues
    const pr = [[0, 1.85, 1.6], [.06, 1.7, 1.5], [.3, 1.42, 1.22], [.52, 1.28, 1.05], [.66, 1.42, 1.02], [.78, 1.62, 1.0], [.86, 1.45, .92], [.93, .85, .7], [1, .46, .46]], H = 11.7;
    const R = v => { for (let k = 0; k + 1 < pr.length; k++) if (v <= pr[k + 1][0]) { const t = (v - pr[k][0]) / (pr[k + 1][0] - pr[k][0]), s = t * t * (3 - 2 * t); return [pr[k][1] + (pr[k + 1][1] - pr[k][1]) * s, pr[k][2] + (pr[k + 1][2] - pr[k][2]) * s]; } return [.46, .46]; };
    o.superficie((u, v) => { const a = u * TAU, [rx, rz] = R(v), pl = 1 + .055 * sin(a * 9 + v * 2) * max(0, 1 - v * 1.15) + .02 * sin(a * 17); return [rx * pl * sin(a), v * H, rz * pl * cos(a)]; }, nu, nv);
    // manto cruzado
    o.superficie((u, v) => { const a = -.9 + u * 1.9, y = 3.2 + v * 6.6, [rx, rz] = R(y / H); const c = .16 * sin(PI * min(1, max(0, u))) + .1; return [(rx + c) * sin(a + (1 - v) * .5), y, (rz + c) * cos(a + (1 - v) * .5)]; }, 8, 6, { col: osc(C(col), .94) });
    // brazos abiertos, ligeramente caídos, con mangas anchas
    for (const s of [-1, 1]) {
      const n = o.q ? 10 : 6, L = 4.75; const eje = t => [s * (1.0 + t * L * .82), 9.35 - t * .35 - t * t * .35, .15 + t * .75];
      o.superficie((u, v) => { const t = v, p = eje(t), a = u * TAU * s, r = .62 - .1 * t, cae = t > .15 ? (1 + .85 * t * (cos(a) < 0 ? 1 : 0)) : 1; return [p[0], p[1] + r * cos(a) * cae, p[2] + r * .8 * sin(a)]; }, n, 6);
      const m = eje(1); o.girado(m[0], m[1], m[2], 0, 0, 0, () => { o.superficie((u, v) => { const a = u * TAU * s, r = .3 * (1 - v * .35); return [s * (v * .95 - .2), r * cos(a) - v * .1, r * .8 * sin(a)]; }, 7, 2); o.girado(s * .95, -.12, .1, 0, s * -.2, s * -.15, () => { o.caja(0, -.28, 0, .7, .5, .2, ''); o.caja(s * .55, -.22, .0, .5, .38, .13, ''); o.caja(s * .1, .16, .08, .16, .34, .14, ''); }); });
    }
    // cabeza, melena y barba
    o.en(0, 11.55, .06, 0, () => { o.torno([[.3, 0], [.4, .35], [.62, .75], [.68, 1.25], [.6, 1.75], [.35, 2.1], [0, 2.22]], { seg: 12, suave: 2, z: -.08 }); o.torno([[0, .1], [.32, .35], [.46, .85], [.48, 1.25], [.36, 1.6], [0, 1.75]], { seg: 10, suave: 2, z: .22, col: osc(C(col), 1.05) }); o.tronco(0, .82, .74, .16, .16, .1, .1, .4); });
    o.con('#c9a24a', LISO, () => o.torno([[0, 8.7], [.3, 9.1], [.26, 9.35], [0, 9.42]], { z: 1.02, seg: 8 }));                 // corazón
  });
}
// Planta respecto al Cristo: [este, norte, cota de coronación, cota del pie]. y=0 es la cota 102,1.
const Z0 = 102.1, CRI = [-22, 10];
const BAJO = [[-24, 30, 122, 104], [-11, 45, 122, 104], [13, 46, 119, 100], [37, 42, 116, 98], [62, 32, 112, 95], [75, 10, 106, 91], [79, -13, 103, 89], [66, -27, 103, 88], [40, -25, 108, 92], [14, -22, 114, 95], [-14, -20, 118, 97], [-31, -3, 121, 101]], MURADO = [1, 2, 3, 4, 5, 6]; // al oeste y al sur el recinto bajo es la propia roca
const ALTO = [[-28, -4, 145, 126], [-27, 13, 147, 129], [-12, 21, 148, 126], [9, 22, 147, 123], [26, 15, 146, 123], [30, -2, 145, 125], [16, -11, 145, 127], [-8, -12, 146, 130]];
/** radio (y cotas) del recinto en la dirección a, medida desde el Cristo */
function rayo(L, a) { const dx = sin(a), dy = cos(a); for (let i = 0; i < L.length; i++) { const p = L[i], q = L[(i + 1) % L.length], ex = q[0] - p[0], ey = q[1] - p[1], D = dx * ey - dy * ex; if (abs(D) < 1e-6) continue; const r = (p[0] * ey - p[1] * ex) / D, t = (p[0] * dy - p[1] * dx) / D; if (r > 0 && t >= 0 && t <= 1) return [r, p[2] + (q[2] - p[2]) * t, p[3] + (q[3] - p[3]) * t, i]; } return [30, 120, 100, 0]; }
function penon(o, nu, nv) {
  const n = ruido(azar(31), 8, 4), P = []; for (let i = 0; i <= nu; i++) { const a = i / nu * TAU; P.push([rayo(BAJO, a), rayo(ALTO, a)]); }
  const f = (u, v) => { const i = min(nu, round(u * nu)), a = i / nu * TAU, [b, c] = P[i], h = n((u * 3 + 1) % 1, (v * 2.5) % 1) - .5, h2 = n((u * 9 + 1) % 1, (v * 7) % 1) - .5;
    const K = !MURADO.includes(b[3]) ? [[b[0] * 1.6 + 10, 66], [b[0] * 1.2 + 6, 92], [b[0] + 2, 103], [b[0] * .75 + c[0] * .3, 111], [c[0] + 5.5, 118], [c[0] + 1.6, c[2]], [c[0] - .6, c[2] + 5], [0, c[2] + 6]] : [[b[0] * 1.5 + 8, 66], [b[0] * 1.22 + 3, b[2] - 11], [b[0] * 1.06 + 1, b[2] - 1], [b[0] - 1.5, b[2] + 4], [b[0] * .35 + c[0] * .72, (b[2] + c[2]) / 2 + 3], [c[0] + 2.4, c[2] - 1], [c[0] - .6, c[2] + 5], [0, c[2] + 6]], t = v * (K.length - 1), k = min(K.length - 2, floor(t)), g = t - k, r = K[k][0] + (K[k + 1][0] - K[k][0]) * g, y = K[k][1] + (K[k + 1][1] - K[k][1]) * g, w = v > .97 ? 0 : (k === 2 && MURADO.includes(b[3])) || k === 5 ? .35 : 1; const R = r + w * (h * 5 + h2 * 3.5);
    return [CRI[0] + sin(a) * R, y - Z0 + w * (h2 * 4 + h * 3), CRI[1] - cos(a) * R]; };
  o.superficie(f, nu, nv, { capa: ROCA, escU: 270, escV: 60, colf: (u, v, p, nn) => { const k = n(u * 5 % 1, v * 4 % 1), b = mez(C('#9a896f'), C('#bcab8e'), k); return nn[1] > .7 ? mez(b, C('#77754c'), .5) : b; } });
}
const T = ['#bda782', '#b09a78', '#c7b38f'];
/** Recinto de tapial: lienzos de coronación desigual y torres rectangulares muy juntas en los quiebros y a lo largo de los lienzos */
function recinto(o, L, paso, tw, td, rnd, simple, cuales) {
  const at = p => [CRI[0] + p[0], CRI[1] - p[1]];
  L.forEach((p, i) => { if (cuales && !cuales.includes(i)) return; const q = L[(i + 1) % L.length], A = at(q), B = at(p); // sentido horario visto desde arriba: fachada hacia fuera
    o.lado(B, A, (_, l) => { const n = max(1, round(l / (simple ? 12 : 3))), nt = max(1, round(l / paso)); const y = (t, k) => p[k] + (q[k] - p[k]) * t - Z0;
      for (let k = 0; k < n; k++) { const t = (k + .5) / n, r = rnd(), a = y(t, 3) - 3, h = y(t, 2) - a - 1.8 - r * 1.3; o.con(T[(i + k) % 3], LISO, () => o.caja(-l / 2 + l * t, a, -.9, l / n, h, 1.8, 'b')); }
      for (let k = 0; k < nt; k++) { const t = k / nt, r = rnd(), w = tw * (.85 + r * .35), a = y(t, 3) - 4, H = y(t, 2) - a - rnd() * 1.1, x = -l / 2 + l * t; o.con(T[(i + k * 2) % 3], LISO, () => { o.tronco(x, a, .5, w * 1.12, td * 1.25, w, td, H); if (simple) return;
        for (const s of [-1, -.33, .33, 1]) if (rnd() > .35) o.caja(x + s * w * .39, a + H, .5 + td * (rnd() > .5 ? .34 : -.34), w * .2, .4 + rnd() * 1.1, td * .3);
        for (let j = 1; j * 1.9 < H - 4; j++) if (rnd() > .4) o.con(osc(o.col, .78), LISO, () => o.caja(x + (rnd() - .5) * w * .25, a + 3 + j * 1.9, .5 + td * .5 * (1.25 - .25 * (j * 1.9 + 3) / H) + .02, w * .6, .1, .06, 'bk'));
        for (let j = 0; j < 3; j++) o.con('#4a3c2c', LISO, () => o.caja(x + (rnd() - .5) * w * .7, a + 6 + rnd() * (H - 8), .5 + td * .56, .28, .32, .4, 'bk')); }); }
    }); });
}
function castillo(o, simple) {
  const rnd = azar(12); recinto(o, BAJO, 13.5, 7, 4.6, rnd, simple, MURADO); recinto(o, ALTO, 10.5, 6.2, 5, rnd, simple);
  o.con('#a58d6a', ROCA, () => { const Q = planta(ALTO.map(p => [CRI[0] + p[0], CRI[1] - p[1]])); o.tapa(desplaza(Q, -.8), 144.6 - Z0); });
  // basamento escalonado del Cristo, del mismo color que la fábrica
  o.en(CRI[0], 145.4 - Z0, CRI[1], -.4, () => { o.con('#b39b78', LISO, () => { o.tronco(0, 0, 0, 11.4, 11.4, 10.6, 10.6, 6.4); o.tronco(0, 6.4, 0, 8.6, 8.6, 8, 8, 1.6); o.tronco(0, 8, 0, 7, 7, 5.8, 5.8, 9.2); if (!simple) for (let i = 0; i < 4; i++) o.en(0, 0, 0, i * PI / 2, () => { for (const s of [-1, 1]) o.tronco(s * 2.6, 6.4, 3, 1.5, 1.7, 1.2, .9, 9.6); o.escudo(0, 11, 3.3, 2.4); }); }); o.con('#cbb893', LISO, () => { o.caja(0, 17.2, 0, 6.6, .7, 6.6, ''); o.caja(0, 17.9, 0, 5, .7, 5); });
    if (simple) o.con('#e9e6de', LISO, () => { o.torno([[1.8, 18.6], [1.35, 22], [1.25, 25], [1.55, 27.8], [.5, 29.9], [.65, 31], [0, 32.4]], { seg: 6 }); for (const s of [-1, 1]) o.girado(s, 27.8, .2, 0, 0, s * -.12, () => o.tronco(s * 2.2, -.7, 0, 4.6, 1, 4.6, 1, 1.3)); }); else o.en(0, 18.6, 0, 0, () => cristo(o), 1.12); });
}
export function buildMonteagudo(q) {
  const o = new Obra(q); o.y0 = -60; penon(o, o.q ? 72 : 36, o.q ? 28 : 14); castillo(o);
  const G = o.grupo('monteagudo', { foco: '#ffd9a0', fuerza: .4 }); G.userData.farMesh = lejosMonteagudo(); const f0 = G.userData.setNight; G.userData.setNight = v => { f0(v); G.userData.farMesh.userData.setNight(v); }; return G;
}
export function lejosMonteagudo() { const o = new Obra(0); o.y0 = -60; penon(o, 24, 14); castillo(o, true); return o.malla('monteagudo'); }

// ═════════════ CEMENTERIO ═════════════
// bancales de nichos ladera arriba a los dos lados de la calle central
const O = [3538, 4031.5], U = [.701, -.713], V = [.713, .701];
// cota del terreno cada 10,8 m de calle: [borde izquierdo (v=-27), eje, borde derecho (v=27)]
const COTA = [[42.8, 43.6, 44.4], [43.5, 44.5, 46.9], [45.1, 47, 49.9], [46.5, 49.7, 51.5], [47.9, 52.5, 53.2], [50.3, 55.1, 55.4], [53.7, 57.8, 58.7], [56.8, 60.1, 62], [58.6, 63.2, 66]];
const cota = (s, x) => { const v = -x; const t = max(0, min(7.999, s / 10.8)), i = floor(t), f = t - i, w = max(-1, min(1, v / 27)), g = r => (w < 0 ? r[1] + (r[0] - r[1]) * -w : r[1] + (r[2] - r[1]) * w); return g(COTA[i]) * (1 - f) + g(COTA[i + 1]) * f; };
// [s, izquierda exterior, izquierda interior, derecha interior, derecha exterior]
const FILAS = [[7.6, -35, -1.7, 1.5, 36.7], [13.2, -35.4, -1.8, 1.4, 37.7], [18.8, -35.7, -1.8, 1.3, 28], [24.4, -36, -1.9, 1.2, 27.7], [30, -27.3, -2, 1.1, 27.4], [35.6, -27, -2.1, 1, 27], [41.2, -26.6, -2.2, .9, 26.8], [46.8, -26.2, -2.3, .8, 26.7], [52.4, -25.8, -2.3, .8, 26.6], [58, -25.4, -2.4, .9, 26.5], [63.6, -25, -2.5, 1.2, 26.5], [69.2, -24.7, -2.1, 1.5, 26.4], [74.8, -24.3, -1.8, 1.8, 26.3], [80.4, -23.9, -1.5, 2.1, 26.2]];
const CEM = [o => {
  const C1 = ['#cfb9a0', '#d8c8b2', '#c4a88f', '#ddd2c2'], T1 = ['#a4806a', '#b08b72', '#96705c', '#b9a48e'];
  // marco: x hacia el suroeste (-v) y -z cuesta arriba, así que las fachadas miran a la carretera
  const [p] = o.m([O]); o.en(p[0], 0, p[1], Math.atan2(-V[1], -V[0]), () => {
    const bloque = (a, b, s, h, d, c, t) => { const g = min(cota(s, a), cota(s, b)), y = max(cota(s, (a + b) / 2), g) - .1; o.con(c, LISO, () => o.caja((a + b) / 2, g - 1.4, -s - d / 2, b - a, y + h - g + 1.4, d, 'tb')); o.con(t, LISO, () => o.caja((a + b) / 2, y + h, -s - d / 2 - .05, b - a + .1, .16, d + .3, '')); return y; };
    for (const [s, a, b, c, d] of FILAS) for (const [i, j] of [[1.6 - d, -c], [-b, -a - 1.6]]) {
      const tramo = o.lejos ? j - i : s < 27 ? 3.1 : 6.4, n = max(1, round((j - i) / tramo)), w = (j - i) / n; for (let k = 0; k < n; k++) {
        const x0 = i + w * k, x1 = x0 + w, r = o.rnd(), h = s < 27 ? 2.9 + r * 1.1 : 2.7 + r * .35, y = bloque(x0 + .03, x1 - .03, s, h, s < 27 ? 3.2 : 2.3, C1[floor(r * 4)], T1[floor(o.rnd() * 4)]); if (o.lejos) continue;
        if (s < 27) { const x = (x0 + x1) / 2; o.celda([[x - .55, y, -s + .03], [x + .55, y, -s + .03], [x + .55, y + 2, -s + .03], [x - .55, y + 2, -s + .03]], NEGRO); if (r > .4) o.en(0, 0, -s - .4, 0, () => o.con(C1[floor(r * 4)], LISO, () => o.fronton(x, y + h + .1, w - .2, .75, .4, 't'))); }
        else { const m = floor(w / .85); for (let q = 0; q < m; q++) for (let f = 0; f < 3; f++) if (o.rnd() < .82) { const x = x0 + w * (q + .5) / m; o.con(o.rnd() < .3 ? '#55504c' : '#efece4', LISO, () => o.caja(x, y + .2 + f * .82, -s + .01, .66, .62, .04, 'bk')); } }
      }
    }
    // tapia encalada de la entrada, a tramos escalonados y con remates triangulares, y panteones de los costados
    const muro = '#e4ddd0'; for (const [i, j] of [[-28, -1.6], [1.6, 34.6]]) { const n = 6, w = (j - i) / n; for (let k = 0; k < n; k++) { const x = i + w * (k + .5), y = cota(1, x); o.con(muro, LISO, () => { o.caja(x, y - 1.8, -1.6, w, 4.9, 1.6, 'b'); if (!o.lejos && k % 2) o.en(0, 0, -1.2, 0, () => o.fronton(x, y + 3.1, w * .8, .8, .5, 't')); }); if (!o.lejos) o.celda([[x - .5, y + 1.3, -.78], [x + .5, y + 1.3, -.78], [x + .5, y + 2.2, -.78], [x - .5, y + 2.2, -.78]], NEGRO); } }
    for (const [v0, s0, s1] of [[36.4, 6, 24], [27, 30, 80], [-27.4, 22, 80]]) { const n = round((s1 - s0) / 6); for (let k = 0; k < n; k++) { const s = s0 + (s1 - s0) * (k + .5) / n; bloque(v0 - 1, v0 + 1, s - 3, 2.9, 6, C1[k % 4], T1[k % 3]); } }
    if (!o.lejos) o.con('#b9ab98', LISO, () => { for (let k = 0; k < 20; k++) { const s = 2 + k * 4.2, y = cota(s, 0); o.caja(-.2, y - .7, -s - 2.1, 2.2, .85, 4.2, 'b'); } });
  });
}];
export const MONTEAGUDO = [zona('cementerio_monteagudo', 'Cementerio de Monteagudo', O[0] + U[0] * 42, O[1] + U[1] * 42, 48, CEM, { foco: '#ffd9a0', fuerza: .06 })];
