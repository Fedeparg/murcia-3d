// Cómo conducen los demás: cambios de carril con intermitente, paradas de autobús, vehículos en doble fila y qué coches se ven según la calle y la hora.
// Lo usa traffic.js, que lleva las colas, los cruces y el seguimiento (IDM).
import { FL } from './graph.js';
import { FLEET } from './vehicles.js';

const { hypot, min, max, abs, floor, random } = Math, cl = (x, a, b) => x < a ? a : x > b ? b : x, A = { x: 0, y: 0, z: 0, dx: 0, dy: 1 }, B = { ...A };
const T_ = Object.fromEntries(FLEET.map((f, i) => [f.id, i])), BUS = T_.autobus;

export class Conducta {
  constructor(T) { this.T = T; this.par = new Map(); this.n = -1; this.x = this.y = 1e9; this.tf = 4; this.ncam = 0; }

  // ---- mezcla de la flota ----
  /** pesos de aparición de cada tipo en una calle de clase c, a la hora h y con u (0,3 afueras … 1,8 centro) */
  mezcla(c, h, u) {
    const lab = h >= 7.5 && h < 19.5, W = FLEET.map(f => f.freq), centro = cl((u - .3) / 1.2, 0, 1), comer = (h > 12.5 && h < 16) || (h > 19.5 && h < 23.7);
    W[T_.taxi] *= .5 + 3 * centro; W[T_.moto] *= c <= 1 ? .35 : .7 + centro; W[T_.reparto] *= c <= 2 ? .1 : (comer ? 2.2 : .5) * (.5 + centro);
    for (const k of ['furgoneta', 'furgoncita']) W[T_[k]] *= lab ? 1.25 : .4; W[T_.camion] *= c <= 1 ? (lab ? 2 : .8) : c <= 3 ? (lab ? .7 : .1) : 0; W[BUS] *= c > 4 || h < 6 || h > 23.3 ? 0 : c <= 1 ? .4 : .9 + 1.3 * centro; return W;
  }

  // ---- cambio de carril ----
  /** distancia recorrida en el carril M que queda a la altura de (x, y) */
  proy(M, x, y) { const P = M.P; let b = 1e9, s = 0; for (let i = 0; i < M.n - 1; i++) { const ax = P[3 * i], ay = P[3 * i + 1], dx = P[3 * i + 3] - ax, dy = P[3 * i + 4] - ay, l2 = dx * dx + dy * dy || 1e-9, t = cl(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1), d = hypot(ax + dx * t - x, ay + dy * t - y); if (d < b) { b = d; s = M.C[i] + (M.C[i + 1] - M.C[i]) * t; } } return s; }
  /** aceleración que tendría V detrás de algo que va a v y a g metros */
  idm(V, v0, g, v) { const a = 1.9, q = (1.6 + max(0, V.v * V.T + V.v * (V.v - v) / 4.3)) / max(.3, g); return a * (1 - (V.v / max(1, v0)) ** 4 - q * q); }
  /** ¿qué tal en el carril c?: aceleración que ganaría V, o null si no cabe o molestaría al que viene por detrás */
  prueba(V, c) {
    const T = this.T, L = V.L, M = T.lane(L.h, c), s = V.s * M.len / L.len, f = V.f, v0 = L.lim * V.k; let de = null, tr = null; for (const o of M.occ) { if (o === V) continue; if (o.s >= s) { if (!de) de = o; } else tr = o; }
    if (tr) { const g = s - f.rear - tr.s - tr.f.front; if (g < 2.2 + tr.v * .75 + max(0, tr.v - V.v) * 2.4) return null; } let a = this.idm(V, v0, 200, v0);
    if (de) { const g = de.s - de.f.rear - s - f.front; if (g < 2.5 + V.v * .55 + max(0, V.v - de.v) * 2.2) return null; a = this.idm(V, v0, de.fila ? g - 4 : g, de.v); }
    // bicis, peatones, el jugador… en el hueco al que se quiere ir
    const J = T.pl; for (let d = -f.rear - 2.5; d < f.front + 6 + V.v * .8; d += 2) { if (s + d < 0 || s + d > M.len) continue; M.at(s + d, B); if (T.hits(B.x, B.y, V.w / 2 + .35, q => q.ref !== V && q.kind !== 'espera' && !(q.kind === 'coche' && q.ref.L === L && !q.ref.cam))) return null; }
    if (J && !J.fantasma && J.v > 1.5) { const rx = J.x - V.x, ry = J.y - V.y, u = rx * V.fx + ry * V.fy, l = -rx * V.fy + ry * V.fx, lado = c > L.c ? 1 : -1; if (l * lado > 1 && l * lado < 5.2 && u < 0 && u > -8 - J.v * .8 - max(0, J.v - V.v) * 3 && J.fx * V.fx + J.fy * V.fy > .5) return null; } // el jugador viene por ese lado
    return a;
  }
  /** lo piensa un par de veces por segundo; si compensa, pone el intermitente y, pasado un momento, cambia */
  cambia(V, dt) {
    const T = this.T, L = V.L, G = T.G; if (V.cam) { const K = V.cam; K.t += dt; if (L.h !== K.h || L.c !== K.de || V.ov) { V.cam = null; return; } if (K.t > K.d) { if (L.len - V.s > (V.tg < 9 ? 4 : 9) && !V.res.some(r => r.out === undefined) && this.prueba(V, K.c) !== null) this.pasa(V, K.c); else if (K.t > K.d + 4 || L.len - V.s < (V.tg < 9 ? 4 : 9)) { V.cam = null; V.nc = T.t + 3; } } return; }
    if (T.t < (V.nc || 0)) return; V.nc = T.t + .35 + random() * .4; const fila = V.lo && V.lo.fila && V.lg < 45, jug = V.tg < 40 && V.tg < V.lg, tapa = fila || (jug && V.tv < .4 && V.stuck > 2.5); /* el jugador (u otra cosa parada) corta el carril */ if (L.kind !== 'v' || V.ov || V.fila || (tapa ? V.res.some(r => r.out === undefined) : V.res.length) || abs(V.lat) > .4 || V.s < (tapa ? 3 : 8)) return; const n = T.nLanes(L.h); if (n < 2 || (G.fl[L.h >> 1] & FL.RB && (!tapa || fila))) return;
    const rest = L.len - V.s, parada = V.ty === BUS && L.c > 0 && this.quedaParada(V, 110); if (rest < (tapa && !fila ? 5 : tapa || parada ? 12 : 18 + V.v * 3.2)) return;
    const v0 = L.lim * V.k, ya = jug ? this.idm(V, v0, V.tg, V.tv) : this.idm(V, v0, V.lo ? (V.lo.fila ? V.lg - 4 : V.lg) : 200, V.lo ? V.lo.v : v0), auto = G.cls[L.h >> 1] <= 1; let m = 0, mc = -1;
    for (const c of [L.c + 1, L.c - 1]) { if (c < 0 || c >= n) continue; const dch = c < L.c, a = this.prueba(V, c); if (a === null) continue; let g = a - ya + (dch ? (auto ? .55 : .12) : -.1); if (parada) g += dch ? 3 : -9; if (V.ty === BUS && !dch && !tapa) g -= .8; if (g > (tapa ? .1 : .42) && g > m) { m = g; mc = c; } }
    if (tapa && mc < 0 && V.v < 1 && L.c + 1 < n) { V.pide = T.t; T.lane(L.h, L.c + 1).pide = V; V.giro = 1; V.gt = 1.5; } // con el intermitente puesto, a ver si le dejan salir
    if (mc >= 0) V.cam = { h: L.h, de: L.c, c: mc, t: 0, d: tapa && V.v < 2 ? .7 : 1.1 + random() * .9, dir: mc > L.c ? 1 : -1 };
  }
  pasa(V, c) {
    const T = this.T, L = V.L, M = T.lane(L.h, c); L.at(V.s, A); const s = this.proy(M, A.x, A.y); M.at(s, B); V.lat += -(A.x - B.x) * B.dy + (A.y - B.y) * B.dx; V.giro = V.cam?.dir || 0;
    const O = L.occ, i = O.indexOf(V); if (i >= 0) O.splice(i, 1); const Q = M.occ; let q = 0; while (q < Q.length && Q[q].s < s) q++; Q.splice(q, 0, V); V.L = M; V.s = s; V.path = [M]; V.prev = null; V.end = false; V.cam = null; V.nc = T.t + 5 + random() * 4; T.plan(V); this.ncam++;
  }

  // ---- paradas de autobús: donde hay marquesina ----
  busca(x, y) {
    const T = this.T, G = T.G; let n = 0; for (const t of T.W.tiles.values()) if (t.ready) n++; if (n === this.n && hypot(x - this.x, y - this.y) < 60) return; this.n = n; this.x = x; this.y = y; this.par.clear();
    for (const t of T.W.tiles.values()) { const O = t.ready && t.objs; if (!O) continue; for (let i = 0; i < O.length; i += 6) { if (O[i + 4] !== 5 && O[i + 4] !== 27) continue; /* marquesina o poste con bandera */ const X = O[i], Y = O[i + 1], vale = m => k => G.drivable(k) && G.cls[k] <= m && !(G.fl[k] & FL.RB) && G.len[k] > 24, e = G.nearest(X, Y, vale(4), 21) || G.nearest(X, Y, vale(5), 14); if (!e) continue; /* mejor la avenida que la vía de servicio */ const p = G.pointAt(e.i, e.d), iz = -p[3] * (X - p[0]) + p[2] * (Y - p[1]), h = 2 * e.i + (iz < 0 ? 0 : 1); if (!T.nLanes(h)) continue;
      const L = T.lane(h, 0), s = cl(this.proy(L, X, Y) + 4.5, 14, L.len - Math.max(1.5, L.alto + 1.5)); if (s < 13) continue; const l = this.par.get(h) || []; if (l.some(q => abs(q.s - s) < 25)) continue; l.push({ s, id: Math.round(X * 7 + Y * 131) }); l.sort((a, b) => a.s - b.s); this.par.set(h, l); } }
  }
  quedaParada(V, D) { const l = this.par.get(V.L.h); if (l) for (const q of l) if (q.id !== V.hecha && q.s > V.s + V.f.front - 1 && q.s - V.s < D) return q; return null; }
  /** autobús: metros que faltan hasta su próxima parada (1e9 si no hay) y cuenta del tiempo con las puertas abiertas */
  parada(V, dt) {
    if (V.L.kind !== 'v' || V.L.c) return 1e9; const q = this.quedaParada(V, 90); if (!q) { V.pt = 0; return 1e9; } const g = q.s - V.s - V.f.front; if (V.v < .12 && g < 3) { V.pt = (V.pt || 0) + dt; V.pd ||= 8 + random() * 9; if (V.pt > V.pd) { V.hecha = q.id; V.pt = V.pd = 0; V.giro = 1; V.gt = 2.2; } } return max(.02, g + 1);
  }

  // ---- doble fila: una furgoneta o un coche con los cuatro intermitentes en una calle de varios carriles ----
  update(dt, px, py, ve) {
    this.busca(px, py); if ((this.tf -= dt) > 0) return; this.tf = 5 + random() * 6; const T = this.T, G = T.G, h = T.hour ?? 11, D = min(1.2, T.density); if (h < 8 || h > 20.7 || T.urb < .55) return; const hay = T.cars.reduce((s, V) => s + (V.fila ? 1 : 0), 0); if (hay >= (D > .7 && T.urb > 1 ? 3 : 2)) return;
    for (let k = 0; k < 12; k++) { const c = T.cand[T.pickC(random())]; if (!c) return; const h = c[0], i = h >> 1, L = T.lane(h, 0); if (T.nLanes(h) < 2 || G.cls[i] < 1 || G.cls[i] > 6 || G.sp[i] > 50 || !(G.fl[i] & FL.URB) || G.fl[i] & (FL.RB | FL.UP) || G.struct.has(i) || L.len < 62 || this.par.has(h)) continue;
      const s = 38 + random() * (L.len - 38 - 40 - (L.alto || 0)); if (s > L.len - 38) continue; L.at(s, A); const d = hypot(A.x - px, A.y - py); if (d > T.R - 40 || d < 40 || (ve && !ve(A.x, A.y)) || L.occ.some(o => abs(o.s - s) < 16) || T.cars.some(V => V.fila && hypot(V.x - A.x, V.y - A.y) < 120) || this.cebra(A.x, A.y)) continue; const t = T.W.tileAt(A.x, A.y); if (!t || !t.ready) continue;
      const ty = [T_.furgoneta, T_.furgoneta, T_.furgoncita, T_.furgoncita, T_.compacto, T_.taxi][floor(random() * 6)], V = T.nuevo(ty, L, s); V.v = 0; V.fila = 45 + random() * 150; V.lat = -(G.lw[i] / 20 - V.w / 2 + .12); T.pose(V, 0); return; }
  }
  cebra(x, y) { const t = this.T.W.tileAt(x, y), P = t && t.paso; if (P) for (let i = 0; i < P.length; i += 5) if (hypot(P[i] - x, P[i + 1] - y) < 12) return true; return false; }
  /** ya está cargado: sale cuando no viene nadie */
  sale(V, dt) { const J = this.T.pl; V.fila -= dt; if (J && !J.fantasma && J.v < 1 && V.dp < 14 && (V.x - J.x) * J.fx + (V.y - J.y) * J.fy > 1) { V.pita = (V.pita || 0) + dt; if (V.pita > 7) V.fila = min(V.fila, 3); /* ve que estorba y se va */ } V.v = V.a = 0; V.stuck = 0; V.why = 'fila'; { const O = V.L.occ, o = O[O.indexOf(V) - 1]; if (o && o.stuck > 22 && V.s - o.s < 24 && V.fila > 3) V.fila = 3; } /* tiene cola detrás */ if (V.fila < 2.5) { V.giro = 1; V.gt = .5; } if (V.fila > 0) return true; const O = V.L.occ, o = O[O.indexOf(V) - 1]; if (o && V.s - o.s < 8 + o.v * 3 && o.v > .3) { V.fila = .6; return true; } V.fila = 0; return false; }
}
