// Cerramientos de parcela: tapias, muretes con reja o seto, malla, portones y cancelas. Hilo auxiliar.
// Las líneas vienen de pipeline/21_ground.py y cercados.py: tipo 0 = frente a la calle, 1 = linde entre jardines, 2 = seto de mediana; encima (>>3), el estilo visto en la foto:
// 0 obra · 1 malla simple · 2 seto recortado · 3 adelfa · 4 obra con planta que asoma · 5 ciprés alto · 6 cañizo o rafia. Las plantas de 3, 4 y 5 van con los árboles.
// La semilla es la de la casa dueña,
// así todo el frente de una finca lleva el mismo cerramiento.
import { BMesh, MAT } from './edificios.js';
const { ENF, PIE, BLO, PMAD, GAR, PMET, REJA, TEJA, PLANTA, LISO } = MAT, SETO = 13;
const hx = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)], L = t => t.split(' ').map(hx);
const CAL = L('#e9e3d4 #efe9dc #e2d2b0 #d9bd92 #ece4d2 #cfc4ad #e6d8bd #d3a77e #dedacf'), CAP = L('#b98a66 #cfc7b6 #a6684a #d8d0bf #9c948a'), HIE = L('#1f2423 #243c30 #4a2f22 #2a2c30 #7d8486 #e2e0d8'), PIEDRA = L('#b9a27e #a8957a #c4b08c #9b8d78'), BLOQ = L('#a9a69d #b7b2a6 #9d9a93'), PORT = L('#33443a #4b3020 #6a4a30 #2c2f33 #8b9092 #d9d5ca #3d4f63'), HOJA = L('#38452a #424c2c #333f2a #4a4f30'), VERDE = [42, 74, 52];
const rnd = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** seto recortado: cuerpo de hoja con la cara ondulada, la cresta desigual, algún calvero y brotes que se escapan */
function seto(M, s0, s1, d0, d1, z0, z1, sd, R) {
  const n = Math.max(1, Math.round((s1 - s0) / .7)), H = z1 - z0, P = [[1, 0], [1, .42], [1, .86], [.62, 1], [.2, .98], [0, .8], [0, 0]], N = [[1, 0], [1, .05], [.8, .6], [.1, 1], [-.3, 1], [-1, .3], [-1, 0]], c = HOJA[sd & 3], a = []; M.set(0, SETO, 1, 0, (sd & 0x3fff) % 7 ? sd & 0x3fff : (sd & 0x3fff) + 1, 0); M.need((n + 1) * 7 + 14, n * 36 + 30);
  const on = (k, f) => .5 + .5 * Math.sin(k * 1.7 * f + sd) * Math.sin(k * .61 * f + sd * .37);
  for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, orilla = i === 0 || i === n, h = z0 + H * (.90 + .16 * on(i, 1.3)) - (on(i, .9) > .93 ? .28 * H : 0), g = (R() - .5) * .10, f = [];
    for (let k = 0; k < 7; k++) { const [u, v] = P[k], e = k === 0 || k === 6 ? 0 : (on(i * 1.9 + k * 2.3, 1.1) - .5) * .17 * (u > .5 ? 1 : -1) + g * .4, d = d0 + (d1 - d0) * u + e; f.push(M.p(s + (orilla ? 0 : (R() - .5) * .16), d, z0 + (h - z0) * v, 0, N[k][0] * .92, N[k][1] * .92, s, k < 3 ? H * v : H * .86 + (1 - u) * (d1 - d0) + (k > 4 ? H * (.98 - v) : 0))); } a.push(f); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) M.q(a[i][k], a[i + 1][k], a[i + 1][k + 1], a[i][k + 1]);
  for (const [i, g] of [[0, -1], [n, 1]]) { const s = i ? s1 : s0, v = P.map(([u, w]) => M.p(s, d0 + (d1 - d0) * u, z0 + H * .94 * w, g, 0, 0, u, w)); for (let k = 1; k < 6; k++) if (g > 0) M.tri(v[0], v[k + 1], v[k]); else M.tri(v[0], v[k], v[k + 1]); }
  M.m(PLANTA, c, 6, 0); const m = Math.max(1, Math.round((s1 - s0) / .8)); // brotes sueltos: hojas caladas en rombo que rompen el perfil, cada una a su aire
  for (let i = 0; i < m; i++) { const l = .35 + R() * .5, a = s0 + (s1 - s0 - l) * (i + R()) / m, b = a + l, t = z0 + H * (.88 + .07 * R()), f = d0 + (d1 - d0) * (.25 + R() * .6), g = (R() - .5) * .22; if (a < s0 || l > s1 - s0) continue; M.need(8, 12);
    for (const n of [1, -1]) M.q(M.p(n > 0 ? a : b, f, t - .16, 0, n * .5, .8, n > 0 ? 0 : l, 0), M.p(n > 0 ? b : a, f, t - .16, 0, n * .5, .8, n > 0 ? l : 0, 0), M.p((n > 0 ? b : a) - n * l * .25, f + g, t + .09, 0, n * .5, .8, (n > 0 ? .75 : .25) * l, .3), M.p((n > 0 ? a : b) + n * l * .25, f + g, t + .05, 0, n * .5, .8, (n > 0 ? .25 : .75) * l, .3)); }
}
/** malla de simple torsión: postes galvanizados de tubo, cada uno con su inclinación, y tela floja entre ellos; a trozos, vencida */
function malla(M, e, s0, s1, R) {
  const L = s1 - s0, n = Math.max(1, Math.round(L / 2.8)), h = e.h1 - .15, C = [138, 142, 140], x = M.x, y = M.y, B = M.B, tx = M.tx, ty = M.ty, nx = M.nx, ny = M.ny; let o0 = 0;
  for (let i = 0; i <= n; i++) { const s = s0 + L * i / n, o1 = i === n ? 0 : (R() - .5) * .16, hp = h + .06 + R() * .07; M.m(LISO, e.oxi ? [120, 92, 74] : [150, 153, 150], 0, 0); { const g = .024, le = (R() - .5) * .10; M.need(16, 24); for (const [a, b, u, v] of [[-g, g, 0, 1], [g, -g, 0, -1]]) M.q(M.p(s + a, u * g + v * g + o1, -.6, 0, v, 0, 0, 0), M.p(s + b, u * g + v * g + o1, -.6, 0, v, 0, 1, 0), M.p(s + b + le, v * g + o1 + le * .6, hp, 0, v, 0, 1, 1), M.p(s + a + le, v * g + o1 + le * .6, hp, 0, v, 0, 0, 1)); for (const v of [-1, 1]) M.q(M.p(s + v * g, -v * g + o1, -.6, v, 0, 0, 0, 0), M.p(s + v * g, v * g + o1, -.6, v, 0, 0, 1, 0), M.p(s + v * g + le, v * g + o1 + le * .6, hp, v, 0, 0, 1, 1), M.p(s + v * g + le, -v * g + o1 + le * .6, hp, v, 0, 0, 0, 1)); }
    if (i) { const a = s - L / n, k = R(), z1 = k < .06 ? h * .55 : h - R() * .10, ax = x + tx * a + nx * o0, ay = y + ty * a + ny * o0, bx = x + tx * s + nx * o1, by = y + ty * s + ny * o1; if (k > .03) { const l = M.marco(ax, ay, bx, by, B - R() * .05); M.m(REJA, C, 1); M.panel(0, l, 0, .02, z1); const q = M.marco(bx, by, ax, ay, B); M.m(REJA, C, 1); M.panel(0, q, 0, .02, z1); } M.x = x; M.y = y; M.tx = tx; M.ty = ty; M.nx = nx; M.ny = ny; M.B = B; } o0 = o1; }
}
/** cañizo, brezo o rafia verde atados a la malla: paños desiguales, con el borde de arriba deshilachado */
function canizo(M, e, s0, s1, R) {
  malla(M, e, s0, s1, R); const K = [[178, 158, 112], [112, 86, 62], [52, 92, 66]][e.sd % 3], raf = e.sd % 3 === 2; let s = s0; while (s < s1 - .05) { const f = Math.min(s1, s + 1.6 + R() * 1.4), h = e.h1 - .1 + (R() - .5) * .22, z = .03 + R() * .08; if (R() > .05) { M.m(LISO, K, raf ? 2 : 7, 0); M.cara(s, f, .045 + R() * .03, z, h); M.dorso(s, f, -.05, z, h); } s = f; }
}
/** paño de cerramiento de s0 a s1 (metros sobre el tramo); z sobre la base del tramo */
function pano(M, e, s0, s1, R) {
  if (s1 - s0 < .05) return; const lo = -1.1, sd = e.sd;
  const muro = (h, mat, col, g = .16) => { M.m(mat, col, h > 1.4 ? e.ws : e.ws & ~7, 220); M.caja(s0, s1, -g, 0, lo, h, 47); if (e.rem === 1 && h > 1.6) { M.m(TEJA, [168, 104, 74], sd, 0); M.rampa(s0, s1, -g - .1, h, -g / 2, h + .11, 1); M.rampa(s0, s1, -g / 2, h + .11, .1, h, 1); } else { M.m(LISO, e.cap, 0, 0); M.caja(s0, s1, -g - .03, .03, h, h + .06, 63); } };
  const reja = (z0, z1, t = 0, c = e.hie) => { const n = Math.max(1, Math.ceil((s1 - s0) / 12)); for (let i = 0; i < n; i++) { const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n; M.m(REJA, c, t); M.panel(a, b, -.08, z0, z1); M.m(REJA, c, t); M.tx = -M.tx; M.ty = -M.ty; M.nx = -M.nx; M.ny = -M.ny; const x = M.x, y = M.y; M.panel(-b, -a, .09, z0, z1); M.tx = -M.tx; M.ty = -M.ty; M.nx = -M.nx; M.ny = -M.ny; M.x = x; M.y = y; } };
  switch (e.t) {
    case 0: muro(e.h0, e.mat, e.col); reja(e.h0 + .06, e.h1, e.rt); break; // murete y reja
    case 1: muro(e.h1, e.mat, e.col, .2); if (e.buga) { M.m(PLANTA, HOJA[1], 9, Math.round(e.h1 * 50)); M.cara(s0, s1, .09, e.h1 - 1.3, e.h1 + .55); M.cara(s0, s1, .2, e.h1 - 1, e.h1 + .6); M.dorso(s0, s1, -.3, e.h1 - .8, e.h1 + .6); } break; // tapia, a veces con buganvilla
    case 2: muro(e.h0, e.mat, e.col); seto(M, s0, s1, -.85, -.18, e.h0 - .25, e.h1 + .1, sd, R); break; // murete y seto
    case 3: if (e.pie) muro(.35, BLO, BLOQ[sd % 3]); reja(e.pie ? .4 : .02, 1.75, 1, VERDE); break; // valla metálica verde
    case 4: seto(M, s0, s1, -.8, 0, -.2, e.h1 + .1, sd, R); break; // seto recortado, sin obra
    case 5: malla(M, e, s0, s1, R); break;
    case 6: break; // sólo las plantas
    case 7: canizo(M, e, s0, s1, R); break;
  }
}
export function buildCercas(g, t, x0, y0, M, seg, suelo) {
  const T = 250;
  for (let i = 0, v = 0; i < g.vk.length; v += g.vn[i++]) {
    const n = g.vn[i]; let mx = 0, my = 0; for (let k = 0; k < n; k++) { mx += g.VX[v + k]; my += g.VY[v + k]; } mx /= n; my /= n; if (mx < x0 || my < y0 || mx >= x0 + T || my >= y0 + T) continue;
    if (g.vk[i] === 2) { // seto de mediana medido en la foto: la semilla trae ancho y alto en decímetros
      const w = (g.vs[i] & 255) / 20, h = (g.vs[i] >> 8) / 10, R2 = rnd(i * 977 + (mx | 0));
      for (let k = 0; k < n - 1; k++) { const ax = g.VX[v + k + 1], ay = g.VY[v + k + 1], bx = g.VX[v + k], by = g.VY[v + k], l = Math.hypot(bx - ax, by - ay); if (l < .3) continue; const z = suelo((ax + bx) / 2, (ay + by) / 2); M.marco(ax, ay, bx, by, z); seto(M, 0, l, -w, w, -.15, h, (i * 31 + k) * 5 + 1, R2); seg.push(ax, ay, bx, by, z - 1, z + h); }
      continue;
    }
    const frente = (g.vk[i] & 7) === 0, est = g.vk[i] >> 3, sd = g.vs[i] * 31 + (frente ? 0 : 7), R = rnd(sd), q = R(), pick = a => a[R() * a.length | 0]; // estilo de la finca
    const e = { sd, t: est === 1 ? 5 : est === 2 ? (q < (frente ? .6 : .3) ? 2 : 4) : est === 3 ? (q < .55 ? 5 : 6) : est === 5 ? (q < .4 ? 3 : 6) : est === 6 ? 7 : frente ? (q < .46 ? 0 : q < .80 ? 1 : 3) : (q < .62 ? 1 : 3), oxi: R() < .3, mat: R() < .72 ? ENF : R() < .5 ? PIE : BLO, col: pick(CAL), cap: pick(CAP), hie: pick(HIE), rem: R() < .3 ? 1 : 0, rt: R() * 3 | 0, h0: .6 + R() * .5, h1: 1.75 + R() * .4, ws: (sd * 16 & 0xfff0) | 8 | [0, 0, 0, 0, 1, 3, 0, 0, 0, 0, 0, 0, 1, 0, 3, 0, 0, 0, 0, 6][R() * 20 | 0], pie: R() < .6, buga: est === 4 && R() < .4 };
    if (e.mat === PIE) e.col = pick(PIEDRA); if (e.mat === BLO) e.col = pick(BLOQ); if (!frente) { e.h1 = 1.6 + R() * .4; e.buga = false; if (e.t === 1 && R() < .55) { e.mat = BLO; e.col = pick(BLOQ); } }
    // longitudes y portones: uno de coche y una cancela por frente suficientemente largo
    const len = []; let tot = 0, big = 0; for (let k = 0; k < n - 1; k++) { const l = Math.hypot(g.VX[v + k + 1] - g.VX[v + k], g.VY[v + k + 1] - g.VY[v + k]); len.push(l); tot += l; if (l > len[big]) big = k; }
    const hueco = [], fina = e.t > 4; if (frente && len[big] > 4.2 && e.t !== 6 && (!fina || R() < .4)) { const l = len[big], w = 2.9 + (R() * 4 | 0) * .3; if (l > w + 1.2 && tot > 9) { const a = .5 + R() * (l - w - 1); hueco.push([a, a + w, 1]); if (l > w + 4) { const d = a > l - a - w ? a - 1.9 : a + w + .9; if (d > .4 && d + 1 < l - .4) hueco.push([d, d + .95, 0]); } } else { const a = .4 + R() * (l - 1.8); hueco.push([a, a + .95, 0]); } }
    const hz = R() * 65536 | 0, pc = pick(PORT), tejadillo = R() < .35, hp = fina ? 1.75 : e.t === 1 || e.t === 4 ? 2.05 : 1.95, pilar = fina ? [LISO, [128, 132, 130]] : e.t === 3 || e.t === 4 ? [ENF, CAL[sd % 9]] : [e.mat, e.col];
    for (let k = 0; k < n - 1; k++) { const l = len[k]; if (l < .12) continue; // el lado de la calle queda a la izquierda del trazo: se recorre al revés
      const ax = g.VX[v + k + 1], ay = g.VY[v + k + 1], bx = g.VX[v + k], by = g.VY[v + k], tx = (bx - ax) / l, ty = (by - ay) / l, z = s => suelo(ax + tx * s, ay + ty * s); let P = [0, l]; if (k === big) for (const [a, b] of hueco) P.push(a, b); const h = k === big ? hueco : [];
      // en cuesta, la tapia se escalona
      let s = 0; const paso = 6; while ((s += paso) < l - 1.5) if (Math.abs(z(s) - z(Math.max(0, s - paso))) > .22 && !h.some(([a, b]) => s > a - .8 && s < b + .8)) P.push(s); P = [...new Set(P)].sort((a, b) => a - b);
      for (let j = 0; j < P.length - 1; j++) { const s0 = P[j], s1 = P[j + 1]; if (s1 - s0 < .02) continue; const B = Math.max(z(s0), z(s1), z((s0 + s1) / 2)); M.marco(ax, ay, bx, by, B); const pu = h.find(([a]) => a === s0);
        if (!pu) { pano(M, e, s0, s1, R); continue; }
        const w = fina ? .09 : pu[2] ? .34 : .26, ho = pu[2] ? hp : 2.05; for (const c of [s0 - w / 2, s1 + w / 2]) { M.m(pilar[0], pilar[1], e.ws & ~7, 220); M.caja(c - w / 2, c + w / 2, fina ? -.06 : -.28, .05, -1, ho + .18, 47); if (fina) continue; M.m(LISO, e.cap, 0, 0); M.caja(c - w / 2 - .04, c + w / 2 + .04, -.32, .09, ho + .18, ho + .25, 63); }
        if (pu[2]) { if (fina) { M.m(REJA, [128, 132, 130], 1); M.panel(s0, s1, -.02, .06, ho); continue; } if ((hz & 3) === 0) { M.m(REJA, e.hie, 2); M.panel(s0, s1, -.1, .05, ho); } else { M.m((hz & 3) === 1 ? GAR : PMET, pc, hz & 0xffc7 | ((hz & 3) === 1 ? 0 : 0), 0); M.panel(s0, s1, -.1, .05, ho); } M.m(LISO, pc, 0, 0); M.dorso(s0, s1, -.12, .05, ho); }
        else { M.m(hz & 4 ? PMAD : PMET, pc, hz & 0xffc0, 0); M.panel(s0, s1, -.1, .02, ho); M.m(LISO, pc, 0, 0); M.dorso(s0, s1, -.12, .02, ho); if (tejadillo) { M.m(TEJA, [172, 108, 78], sd, 0); M.rampa(s0 - .35, s1 + .35, -.55, ho + .25, -.1, ho + .5, 1); M.rampa(s0 - .35, s1 + .35, -.1, ho + .5, .4, ho + .22, 1); M.m(LISO, [120, 82, 54], 0, 0); M.tapa(s0 - .35, s1 + .35, -.55, .4, ho + .2, -1); } }
      }
      const zz = Math.max(z(0), z(l)); seg.push(ax, ay, bx, by, zz - 1, zz + 1.7); }
  }
}
