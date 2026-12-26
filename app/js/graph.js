// Grafo viario: geometría de calles, búsqueda de la vía más cercana y rutas A* para coche, bici y a pie.
import { GIROS, PRIVADO } from './giros.js'; import { explana } from './nivel.js';
export const FL = { ONE: 1, RB: 2, SIGB: 4, SIGA: 8, LINK: 16, URB: 32, GIVE: 64, STOP: 128, UP: 1024, DOWN: 2048 };
export const CLS = { motorway: 0, primary: 1, secondary: 2, tertiary: 3, unclassified: 4, residential: 5, living_street: 6, service: 7, unknown: 8, pedestrian: 9, track: 10, cycleway: 11, footway: 12, path: 13, steps: 14 };

export class Graph {
  constructor(p, ter, pre) {
    Object.assign(this, p); this.ter = ter; const E = this.E = p.n.length, N = this.N = p.nx.length, P = p.dx.length;
    this.start = new Uint32Array(E + 1); for (let i = 0; i < E; i++) this.start[i + 1] = this.start[i] + p.n[i];
    const X = this.X = new Float32Array(P), Y = this.Y = new Float32Array(P), C = this.cum = new Float32Array(P); let x = 0, y = 0; for (let i = 0; i < P; i++) { x += p.dx[i]; y += p.dy[i]; X[i] = x / 50; Y[i] = y / 50; }
    this.len = new Float32Array(E); for (let i = 0; i < E; i++) { let s = 0; const a = this.start[i], b = this.start[i + 1]; for (let k = a + 1; k < b; k++) { s += Math.hypot(X[k] - X[k - 1], Y[k] - Y[k - 1]); C[k] = s; } this.len[i] = Math.max(s, .01); }
    this.NX = Float32Array.from(p.nx, v => v / 50); this.NY = Float32Array.from(p.ny, v => v / 50);
    // adyacencia compacta: 2·arista + sentido (0: a→b, 1: b→a) por nodo de salida
    const d = this.adjS = new Uint32Array(N + 1); for (let i = 0; i < E; i++) { d[p.a[i] + 1]++; d[p.b[i] + 1]++; } for (let i = 0; i < N; i++) d[i + 1] += d[i];
    const f = d.slice(), A = this.adj = new Uint32Array(2 * E); for (let i = 0; i < E; i++) { A[f[p.a[i]]++] = 2 * i; A[f[p.b[i]]++] = 2 * i + 1; }
    this.struct = new Map(); for (let q = 0; q < p.si.length; q++) this.struct.set(p.si[q], q);
    // índice espacial de tramos (celdas de 40 m)
    this.cs = 40; this.gw = 260; this.gh = 390; this.gx0 = -5200; this.gy0 = -7800; const cells = this.cells = new Map();
    for (let i = 0; i < E; i++) for (let k = this.start[i]; k < this.start[i + 1] - 1; k++) { const L = Math.hypot(X[k + 1] - X[k], Y[k + 1] - Y[k]), m = Math.max(1, Math.ceil(L / 20)); let last = -1; for (let q = 0; q <= m; q++) { const t = q / m, c = this.ck(X[k] + (X[k + 1] - X[k]) * t, Y[k] + (Y[k + 1] - Y[k]) * t); if (c !== last) { let l = cells.get(c); if (!l) cells.set(c, l = []); if (l[l.length - 2] !== i || l[l.length - 1] !== k) l.push(i, k); last = c; } } }
    this._p = [0, 0, 0, 0]; this.names = p.meta.names;
    // tableros pegados del mismo puente (calzada y ramal, calzada y carril bici): el estrecho toma la rasante del ancho, sin escalón entre ellos. bl: al lado, no a continuación (un trozo corto quedaba plano y el siguiente a 40 cm)
    { const U = [...this.struct].filter(([e]) => p.fl[e] & 1024 && p.cls[e] !== 14).sort((x, y) => p.w[y[0]] - p.w[x[0]] || x[0] - y[0]), zt = (e, q, t) => (p.sza[q] * (1 - t) + p.szb[q] * t) + p.sh[q] * this.hump(e, t);
      for (let i = 1; i < U.length; i++) for (let j = 0; j < i; j++) { const [e, q] = U[i], [f, r] = U[j]; if (Math.hypot(X[this.start[e]] - X[this.start[f]], Y[this.start[e]] - Y[this.start[f]]) > this.len[e] + this.len[f] + 30) continue; const T = []; let n = 0, m = 0; for (let k = 0; k <= 8; k++) { const [x, y, ux, uy] = this.pointAt(e, this.len[e] * k / 8); let b = 1e9, bt = 0, bc = 0, bl = 0; for (let t = 0; t <= 50; t++) { const o = this.pointAt(f, this.len[f] * t / 50), d = Math.hypot(o[0] - x, o[1] - y); if (d < b) { b = d; bt = t / 50; bc = Math.abs(o[2] * ux + o[3] * uy); bl = Math.abs((x - o[0]) * o[2] + (y - o[1]) * o[3]); } } T.push(bt); if (b < (p.w[e] + p.w[f]) / 20 + 1.2 && bc > .95 && bl < 3) { n++; m = Math.max(m, Math.abs(zt(e, q, k / 8) - zt(f, r, bt))); } }
        if (n < 7 || m > 180) continue; const libre = v => { for (let k = d[v]; k < d[v + 1]; k++) { const g = A[k] >> 1; if (g !== e && g !== f && this.struct.has(g)) return false; } return true; }; const m0 = zt(f, r, T[4]); if (libre(p.a[e])) p.sza[q] = Math.round(zt(f, r, T[0])); if (libre(p.b[e])) p.szb[q] = Math.round(zt(f, r, T[8])); p.sh[q] = Math.round((m0 - (p.sza[q] + p.szb[q]) / 2) / (this.hump(e, .5) || 1)); break; } }
    this.nivel = explana(this, ter, pre);
    // losas de transición: donde el tablero acaba más alto que el relieve de 5 m, la calle de acceso baja en rampa hasta alcanzarlo.
    // Cada tramo guarda {r: sentido, D: largo total, z0: cota del estribo, s0: metros de rampa ya consumidos en tramos anteriores}
    this.ramp = new Map(); for (const [i, q] of this.struct) { if (!(p.fl[i] & 1024)) continue; for (const e of [0, 1]) {
      const z = (e ? p.szb[q] : p.sza[q]) / 100 + .02, ini = e ? p.b[i] : p.a[i], v = new Set([i]), via = p.cls[i] <= 8; const h = (j, r, s) => { const o = this.pointAt(j, r ? this.len[j] - s : s); return ter.at(o[0], o[1]); };
      let g = 0; for (let k = d[ini]; k < d[ini + 1]; k++) { const j = A[k] >> 1; if (!this.struct.has(j) && via === (p.cls[j] <= 8)) for (let s = 0; s <= 8 && s < this.len[j]; s++) g = Math.max(g, z - h(j, A[k] & 1, s)); } if (g < .06) continue; let D = Math.max(8, Math.min(45, 6 + g * 13));
      if (!via) { // la rampa de una pasarela se acaba en el bordillo: si por el camino hay un cruce con una calle, llega ya a ras (en la avenida Primero de Mayo tapaba el carril)
        const w = new Set([i]), calle = n => { for (let k = d[n]; k < d[n + 1]; k++) { const j = A[k] >> 1; if (p.cls[j] <= 8 && !this.struct.has(j)) return true; } return false; };
        for (const st = [[ini, 0]]; st.length;) { const [n, s0] = st.pop(); for (let k = d[n]; k < d[n + 1]; k++) { const j = A[k] >> 1; if (w.has(j) || this.struct.has(j) || p.cls[j] <= 8) continue; w.add(j); const f = A[k] & 1 ? p.a[j] : p.b[j], s = s0 + this.len[j]; if (s < 2 || s > D) continue; if (calle(f)) D = Math.max(3, s - 1); else st.push([f, s]); } } }
      for (const st = [[ini, 0]]; st.length;) { const [n, s0] = st.pop(); for (let k = d[n]; k < d[n + 1]; k++) { const j = A[k] >> 1, r = A[k] & 1; if (v.has(j) || this.struct.has(j) || via !== (p.cls[j] <= 8)) continue; v.add(j); const R = { r, D, z0: z, s0 }, l = this.ramp.get(j); if (l) l.push(R); else this.ramp.set(j, [R]); if (s0 + this.len[j] < D - .5) st.push([r ? p.a[j] : p.b[j], s0 + this.len[j]]); } }
    } }
    // giros prohibidos (clave h0·2E+h1) y calles de acceso privado, casados por posición con los tramos del grafo
    this.noGira = new Set(); this.priv = new Uint8Array(E); const cerca = (x, y, f, R) => { let b = -1, bd = R; const cx = Math.floor((x - this.gx0) / this.cs), cy = Math.floor((y - this.gy0) / this.cs); for (let j = cy - 1; j <= cy + 1; j++) for (let q = cx - 1; q <= cx + 1; q++) { const l = cells.get(j * this.gw + q); if (l) for (let k = 0; k < l.length; k += 2) { const e = l[k]; if (!f(e)) continue; const o = this.dist(e, x, y); if (o < bd) { bd = o; b = e; } } } return b; };
    for (let k = 0; k < GIROS.length; k += 6) { const [px, py, nx, ny, qx, qy] = GIROS.slice(k, k + 6).map(v => v / 10); const e = cerca(nx, ny, i => p.cls[i] <= 8 && Math.min(Math.hypot(this.NX[p.a[i]] - nx, this.NY[p.a[i]] - ny), Math.hypot(this.NX[p.b[i]] - nx, this.NY[p.b[i]] - ny)) < 2.5, 4); if (e < 0) continue; const n = Math.hypot(this.NX[p.a[e]] - nx, this.NY[p.a[e]] - ny) < 2.5 ? p.a[e] : p.b[e], en = i => p.cls[i] <= 8 && (p.a[i] === n || p.b[i] === n), i0 = cerca(px, py, en, 3), i1 = cerca(qx, qy, en, 3); if (i0 >= 0 && i1 >= 0 && i0 !== i1) this.noGira.add((2 * i0 + (p.a[i0] === n ? 1 : 0)) * 2 * E + 2 * i1 + (p.a[i1] === n ? 0 : 1)); }
    for (let k = 0; k < PRIVADO.length; k += 2) { const e = cerca(PRIVADO[k] / 10, PRIVADO[k + 1] / 10, i => p.cls[i] <= 8, 2.4); if (e >= 0) this.priv[e] = 1; }
  }
  /** ¿está prohibido pasar de la arista dirigida h0 a la h1? */
  veda(h0, h1) { return this.noGira.has(h0 * 2 * this.E + h1); }
  ck(x, y) { return Math.floor((y - this.gy0) / this.cs) * this.gw + Math.floor((x - this.gx0) / this.cs); }
  /** punto a distancia d del inicio: [x, y, dirx, diry] (se reutiliza el array) */
  pointAt(i, d, o = this._p) {
    const a = this.start[i], b = this.start[i + 1] - 1, C = this.cum, X = this.X, Y = this.Y; let lo = a, hi = b - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (C[m] <= d) lo = m; else hi = m - 1; }
    const L = C[lo + 1] - C[lo] || 1e-6, t = (d - C[lo]) / L, dx = X[lo + 1] - X[lo], dy = Y[lo + 1] - Y[lo]; o[0] = X[lo] + dx * t; o[1] = Y[lo] + dy * t; o[2] = dx / L; o[3] = dy / L; return o;
  }
  /** cota de la calzada a distancia d */
  zAt(i, d, x, y) { const q = this.struct.get(i); if (q === undefined) { const t = this.ter.at(x, y), R = this.ramp.get(i); return R ? Math.max(t, this.rampZ(R, i, d, t)) : t; } const t = Math.min(1, Math.max(0, d / this.len[i])), a = this.sza[q] / 100, b = this.szb[q] / 100; return a + (b - a) * t + this.sh[q] / 100 * this.hump(i, t) + .02; }
  /** cota de la losa de transición a distancia d del inicio de la arista (o -Infinity) */
  rampZ(R, i, d, t) { let z = -Infinity; for (const o of R) { const u = (o.s0 + (o.r ? this.len[i] - d : d)) / o.D; if (u < 1) z = Math.max(z, o.z0 + (t + .02 - o.z0) * u * u * (3 - 2 * u)); } return z; }
  /** perfil del tablero: arco suave en pasos rodados, meseta con rampas cortas en pasarelas */
  hump(i, t) { if (this.cls[i] <= 8 || !(this.fl[i] & 1024)) return 4 * t * (1 - t); let s = Math.min(t, 1 - t) / .27; s = s < 0 ? 0 : s > 1 ? 1 : s; return s * s * (3 - 2 * s); }
  drivable(i) { return this.cls[i] <= 8 && this.lf[i] + this.lb[i] > 0; }
  /** desfase lateral (izquierda +) del eje de circulación por los aparcamientos de un solo lado */
  parkShift(i) { const k = (this.fl[i] >> 8) & 3; return k === 1 ? 1.05 : k === 2 ? -1.05 : 0; }
  /** centro del carril c (0 = el más a la derecha) en el sentido dir, como desplazamiento a la izquierda de a→b */
  laneOff(i, dir, c) { const lw = this.lw[i] / 20, lf = this.lf[i], lb = this.lb[i], T = (lf + lb) * lw / 2, s = this.parkShift(i); return s + (dir === 0 ? -T + (c + .5) * lw : T - (c + .5) * lw); }
  /** arista más cercana que cumpla el filtro -> {i,d,dist,x,y} */
  nearest(x, y, ok, R = 60) {
    let best = null, bd = R; const r = Math.ceil(R / this.cs), cx = Math.floor((x - this.gx0) / this.cs), cy = Math.floor((y - this.gy0) / this.cs), X = this.X, Y = this.Y;
    for (let j = cy - r; j <= cy + r; j++) for (let i = cx - r; i <= cx + r; i++) { const l = this.cells.get(j * this.gw + i); if (!l) continue; for (let q = 0; q < l.length; q += 2) { const e = l[q], k = l[q + 1], ax = X[k], ay = Y[k], dx = X[k + 1] - ax, dy = Y[k + 1] - ay, L2 = dx * dx + dy * dy || 1e-9; let t = ((x - ax) * dx + (y - ay) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = ax + dx * t, py = ay + dy * t, d = Math.hypot(px - x, py - y); if (d < bd && (!ok || ok(e))) { bd = d; best = best || {}; best.i = e; best.d = this.cum[k] + t * Math.sqrt(L2); best.dist = d; best.x = px; best.y = py; best.dx = dx / Math.sqrt(L2); best.dy = dy / Math.sqrt(L2); } } }
    return best;
  }
  nearRoad(x, y, r, not) { return !!this.nearest(x, y, e => e !== not && this.drivable(e) && !this.struct.has(e) && this.dist(e, x, y) < this.w[e] / 20 + r, 25); }
  dist(i, x, y) { let b = 1e9; for (let k = this.start[i]; k < this.start[i + 1] - 1; k++) { const ax = this.X[k], ay = this.Y[k], dx = this.X[k + 1] - ax, dy = this.Y[k + 1] - ay; let t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t; b = Math.min(b, Math.hypot(ax + dx * t - x, ay + dy * t - y)); } return b; }

  /** coste por metro (s/m) de recorrer la arista 2i+dir en cada modo; Infinity = prohibido */
  cost(h, mode) {
    const i = h >> 1, dir = h & 1, c = this.cls[i], one = this.fl[i] & 1;
    if (mode === 'coche') { if (c > 8 || !(dir ? this.lb[i] : this.lf[i])) return Infinity; const v = Math.max(8, this.sp[i]) / 3.6 * (c <= 1 ? .9 : c <= 3 ? .72 : .6); return (c >= 7 ? 2.2 : 1) * (this.priv[i] ? 6 : 1) / v; }
    if (mode === 'bici') { if (c === 0 || c === 14) return Infinity; const k = [0, 1.7, 1.35, 1.12, 1.05, 1.03, 1.0, 1.25, 1.3, 1.18, 1.35, .82, 1.7, 1.55][c]; if (one && dir && (c < 4 || this.fl[i] & FL.RB)) return Infinity; return k * (one && dir ? 4 : 1) * (this.priv[i] ? 3 : 1) * (this.fl[i] & FL.LINK && c < 3 ? 1.6 : 1) / 5; }
    if (c === 0) return Infinity; return [0, 1.5, 1.35, 1.2, 1.1, 1, .9, 1.05, 1.1, .8, 1.1, 1, .85, 1, 1][c] / 1.4;
  }
  /** A* entre dos posiciones. Devuelve {edges:[2i+dir], pts:[[x,y,d]], len, time} o null. */
  route(ax, ay, bx, by, mode, heading) {
    const ok = i => this.cost(2 * i, mode) < 1e9 || this.cost(2 * i + 1, mode) < 1e9, inBig = i => ok(i) && this.enRed(i, mode); const S = this.nearest(ax, ay, inBig, 400), T = this.nearest(bx, by, inBig, 600); if (!S || !T) return null;
    // la búsqueda va por aristas dirigidas (no por nudos) para poder respetar los giros prohibidos; g[h] = coste al final de h
    const H2 = 2 * this.E, g = new Float32Array(H2).fill(Infinity), from = new Int32Array(H2).fill(-1), heap = [], hs = [], vmax = mode === 'coche' ? 1 / 30 : mode === 'bici' ? .82 / 5 : .8 / 1.4, fin = h => h & 1 ? this.a[h >> 1] : this.b[h >> 1];
    const push = (n, f) => { let i = heap.length; heap.push(n); hs.push(f); while (i) { const p = (i - 1) >> 1; if (hs[p] <= f) break; heap[i] = heap[p]; hs[i] = hs[p]; i = p; } heap[i] = n; hs[i] = f; };
    const pop = () => { const r = heap[0], n = heap.pop(), f = hs.pop(), L = heap.length; if (L) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= L) break; if (c + 1 < L && hs[c + 1] < hs[c]) c++; if (hs[c] >= f) break; heap[i] = heap[c]; hs[i] = hs[c]; i = c; } heap[i] = n; hs[i] = f; } return r; };
    const H = h => { const n = fin(h); return Math.hypot(this.NX[n] - T.x, this.NY[n] - T.y) * vmax; }, cs0 = this.cost(2 * S.i, mode), cs1 = this.cost(2 * S.i + 1, mode), ct0 = this.cost(2 * T.i, mode), ct1 = this.cost(2 * T.i + 1, mode), LS = this.len[S.i], LT = this.len[T.i];
    const back = d => heading === undefined ? 0 : ((d ? -1 : 1) * (S.dx * Math.sin(heading) + S.dy * Math.cos(heading)) < -.2 ? 25 : 0);
    let best = Infinity, bEnd = null; if (S.i === T.i) { if (T.d >= S.d && cs0 < 1e9) { best = (T.d - S.d) * cs0 + back(0); bEnd = ['same', 0]; } else if (T.d < S.d && cs1 < 1e9) { best = (S.d - T.d) * cs1 + back(1); bEnd = ['same', 1]; } }
    const ini = (h, c) => { if (c < 1e9) { g[h] = c; push(h, c + H(h)); } }; ini(2 * S.i, (LS - S.d) * cs0 + back(0)); ini(2 * S.i + 1, S.d * cs1 + back(1));
    const done = new Uint8Array(H2), giro = (h0, h) => mode === 'coche' ? this.turnCost(h0, h) : mode === 'bici' ? .8 : 0;
    while (heap.length) { const f0 = hs[0], h0 = pop(); if (f0 >= best) break; if (done[h0]) continue; done[h0] = 1; const n = fin(h0), sig = mode !== 'pie' && this.isSignal(n) ? 6 : 0;
      for (let k = this.adjS[n]; k < this.adjS[n + 1]; k++) { const h = this.adj[k], c = this.cost(h, mode); if (!(c < 1e9) || (h ^ 1) === h0 || (mode !== 'pie' && this.veda(h0, h))) continue; const b = g[h0] + sig + giro(h0, h); if (h >> 1 === T.i) { const q = b + (h & 1 ? (LT - T.d) * ct1 : T.d * ct0); if (q < best) { best = q; bEnd = [h0, h]; } } if (done[h]) continue; const q = b + this.len[h >> 1] * c; if (q < g[h]) { g[h] = q; from[h] = h0; push(h, q + H(h)); } } }
    if (!bEnd) return null; const E = []; if (bEnd[0] === 'same') E.push(2 * S.i + bEnd[1]); else { E.push(bEnd[1]); for (let h = bEnd[0]; h >= 0; h = from[h]) E.push(h); E.reverse(); }
    const pts = []; let D = 0; const add = (x, y) => { const l = pts.length; if (l) { const d = Math.hypot(x - pts[l - 1][0], y - pts[l - 1][1]); if (d < .05) return; D += d; } pts.push([x, y, D]); }; const edgeAt = [];
    E.forEach((h, q) => { const i = h >> 1, r = h & 1, s = this.start[i], e = this.start[i + 1], d0 = q ? (r ? this.len[i] : 0) : S.d, d1 = q === E.length - 1 ? T.d : r ? 0 : this.len[i]; edgeAt.push(D); const p = this.pointAt(i, d0); add(p[0], p[1]); if (!r) { for (let k = s; k < e; k++) if (this.cum[k] > d0 + .01 && this.cum[k] < d1 - .01) add(this.X[k], this.Y[k]); } else for (let k = e - 1; k >= s; k--) if (this.cum[k] < d0 - .01 && this.cum[k] > d1 + .01) add(this.X[k], this.Y[k]); const z = this.pointAt(i, d1); add(z[0], z[1]); });
    return { edges: E, edgeAt, pts, len: D, time: best, mode, end: [T.x, T.y] };
  }
  turnCost(h0, h1) { const p = this.dirEnd(h0), q = this.dirStart(h1), c = p[0] * q[1] - p[1] * q[0], d = p[0] * q[0] + p[1] * q[1]; return d < -.7 ? 40 : c > .5 ? 5 : c < -.5 ? 2 : 0; }
  dirEnd(h) { const i = h >> 1, p = this.pointAt(i, h & 1 ? Math.min(6, this.len[i] * .5) : Math.max(this.len[i] - 6, this.len[i] * .5)), s = h & 1 ? -1 : 1; return [p[2] * s, p[3] * s]; }
  dirStart(h) { const i = h >> 1, p = this.pointAt(i, h & 1 ? Math.max(this.len[i] - 6, this.len[i] * .5) : Math.min(6, this.len[i] * .5)), s = h & 1 ? -1 : 1; return [p[2] * s, p[3] * s]; }
  isSignal(n) { if (!this._sg) { this._sg = new Uint8Array(this.N); for (let i = 0; i < this.E; i++) { if (this.fl[i] & 4) this._sg[this.b[i]] = 1; if (this.fl[i] & 8) this._sg[this.a[i]] = 1; } } return this._sg[n]; }
  /** componentes conexas por modo: evita rutas a calles aisladas. Para coche usa conectividad fuerte aproximada (alcanzable y con retorno). */
  comp(mode) {
    this._c = this._c || {}; if (this._c[mode]) return this._c[mode]; const N = this.N, C = new Int32Array(N).fill(-1);
    if (mode !== 'coche') { let id = 0, best = 0, bs = 0; const st = []; for (let s = 0; s < N; s++) { if (C[s] >= 0) continue; let sz = 0; st.push(s); C[s] = id; while (st.length) { const n = st.pop(); sz++; for (let k = this.adjS[n]; k < this.adjS[n + 1]; k++) { const h = this.adj[k]; if (!(Math.min(this.cost(h, mode), this.cost(h ^ 1, mode)) < 1e9)) continue; const m = h & 1 ? this.a[h >> 1] : this.b[h >> 1]; if (C[m] < 0) { C[m] = id; st.push(m); } } } if (sz > bs) { bs = sz; best = id; } id++; } this._c[mode + 'M'] = best; return this._c[mode] = C; }
    const p = this.meta.places.catedral, s = this.nearest(this.meta.places.circular[0], this.meta.places.circular[1], i => this.cls[i] <= 3 && this.drivable(i), 300) || this.nearest(p[0], p[1], i => this.drivable(i), 500), root = this.a[s.i];
    const reach = rev => { const v = new Uint8Array(N), st = [root]; v[root] = 1; while (st.length) { const n = st.pop(); for (let k = this.adjS[n]; k < this.adjS[n + 1]; k++) { const h = this.adj[k]; if (!(this.cost(rev ? h ^ 1 : h, mode) < 1e9)) continue; const m = h & 1 ? this.a[h >> 1] : this.b[h >> 1]; if (!v[m]) { v[m] = 1; st.push(m); } } } return v; }, f = reach(false), b = reach(true); for (let i = 0; i < N; i++) C[i] = f[i] && b[i] ? 1 : 0; this._c.cocheM = 1; return this._c[mode] = C;
  }
  /** ¿los dos extremos de la arista están en la red principal? (una de sentido único que muere fuera de ella no lleva a ninguna parte) */
  enRed(i, mode) { const C = this.comp(mode), M = this._c[mode + 'M']; return C[this.a[i]] === M && C[this.b[i]] === M; }
  main(mode) { this.comp(mode); return this._c[mode + 'M']; }
}
