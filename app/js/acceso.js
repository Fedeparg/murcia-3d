// Salir de donde sea hasta la calle: maniobras con marcha adelante y atrás, sin atravesar nada (parques, aceras, aparcamientos, solares, en contra dirección…).
// 1) se inunda el terreno desde el vehículo para saber qué calles son de verdad alcanzables; 2) búsqueda A* con posición y rumbo sobre los giros que el vehículo puede hacer.
import { FLEET } from './vehicles.js';
const ang = a => Math.atan2(Math.sin(a), Math.cos(a)), cl = (x, a, b) => x < a ? a : x > b ? b : x;
export const EJE = { coche: 1.27, bici: .5, pie: 0 }; // del centro al eje trasero, que es el que traza
const V = { coche: { hw: .98, cir: [-.35, .6, 1.5, 2.55], esq: [[3.03, .5], [3.03, -.5], [-.48, .5], [-.48, -.5]] /* esquinas del parachoques, r .45 */, R: 4.7, paso: 1.4, res: 1, nh: 32, atras: 1.6, tope: 90000 }, bici: { hw: .4, cir: [0, .5, .95], R: 1.9, paso: .8, res: .5, nh: 24, atras: 2.5, tope: 60000 }, pie: { hw: .36, cir: [0], R: .5, paso: .6, res: .5, nh: 8, atras: 0, tope: 60000 } };
const SUELO = new Float32Array(256); SUELO[1] = SUELO[2] = .15; SUELO[4] = SUELO[5] = SUELO[12] = SUELO[14] = SUELO[15] = .35; SUELO[13] = .2; SUELO[17] = .5;

class Monton { // montículo binario de pares (prioridad, dato)
  constructor() { this.f = []; this.d = []; } get n() { return this.f.length; }
  mete(f, d) { const F = this.f, D = this.d; let i = F.length; F.push(f); D.push(d); while (i) { const p = (i - 1) >> 1; if (F[p] <= f) break; F[i] = F[p]; D[i] = D[p]; i = p; } F[i] = f; D[i] = d; }
  saca() { const F = this.f, D = this.d, r = D[0]; this.p = F[0]; const f = F.pop(), d = D.pop(), n = F.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && F[c + 1] < F[c]) c++; if (F[c] >= f) break; F[i] = F[c]; D[i] = D[c]; i = c; } F[i] = f; D[i] = d; } return r; }
}

export class Acceso {
  constructor(W, G, traffic) { Object.assign(this, { W, G, T: traffic }); this.obs = { walls: [], posts: [], cars: [] }; }
  /** prepara una rejilla vacía centrada en (x, y); los obstáculos se apuntan por bloques de 8 m, según se llega a ellos y a su altura */
  abre(x, y, R, cs) { const n = this.n = Math.ceil(2 * R / cs); this.cs = cs; this.x0 = x - R; this.y0 = y - R; this.lib = new Float32Array(n * n).fill(1.7); this.zc = new Float32Array(n * n); this.g = new Float64Array(n * n).fill(Infinity); this.nb = Math.ceil(n * cs / 8); this.blo = new Uint8Array(this.nb * this.nb); }
  bloque(bi, bj, z) {
    this.blo[bj * this.nb + bi] = 1; const { cs, n, T } = this, a = this.x0 + bi * 8, b = this.y0 + bj * 8, O = this.W.obstacles(a + 4, b + 4, 7.6, z, this.obs), i0 = Math.ceil((a - this.x0) / cs - .5), i1 = Math.min(n, Math.ceil((a + 8 - this.x0) / cs - .5)), j0 = Math.ceil((b - this.y0) / cs - .5), j1 = Math.min(n, Math.ceil((b + 8 - this.y0) / cs - .5));
    const sella = (ax, ay, bx, by, r) => { const m = 1.7 + r, dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9; for (let j = Math.max(j0, Math.floor((Math.min(ay, by) - m - this.y0) / cs)); j < Math.min(j1, (Math.max(ay, by) + m - this.y0) / cs); j++) for (let i = Math.max(i0, Math.floor((Math.min(ax, bx) - m - this.x0) / cs)); i < Math.min(i1, (Math.max(ax, bx) + m - this.x0) / cs); i++) { const x = this.x0 + (i + .5) * cs, y = this.y0 + (j + .5) * cs, u = cl(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1), d = Math.hypot(ax + dx * u - x, ay + dy * u - y) - r; if (d < this.lib[j * n + i]) this.lib[j * n + i] = d; } };
    for (let y = b - 1.5; y < b + 9.5; y += .6) for (let x = a - 1.5; x < a + 9.5; x += .6) { const c = this.W.cls(x, y); if ((c === 9 || c === 18) && !this.W.ground(x, y, z).deck) sella(x, y, x, y, .3); } // acequias y balsas: ni una rueda dentro
    for (const s of O.walls) sella(s[0], s[1], s[2], s[3], 0); for (const p of O.posts) sella(p[0], p[1], p[0], p[1], p[2]); const caja = (x, y, h, l, w) => { /* rectángulo de verdad: con una cápsula las esquinas del coche no contaban */ const fx = Math.sin(h), fy = Math.cos(h), hy = l / 2, hx = w / 2, m = 1.7 + hy; for (let j = Math.max(j0, Math.floor((y - m - this.y0) / cs)); j < Math.min(j1, (y + m - this.y0) / cs); j++) for (let i = Math.max(i0, Math.floor((x - m - this.x0) / cs)); i < Math.min(i1, (x + m - this.x0) / cs); i++) { const dx = this.x0 + (i + .5) * cs - x, dy = this.y0 + (j + .5) * cs - y, a = Math.abs(dx * fx + dy * fy) - hy, b = Math.abs(dx * fy - dy * fx) - hx, d = a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); if (d < this.lib[j * n + i]) this.lib[j * n + i] = d; } };
    for (const c of O.cars) { const f = FLEET[T.ptype(c[3], c[5])]; caja(c[0], c[1], c[2], f.length, f.width); } for (const v of T.near) if (v.v < .3 && !v.dead && Math.abs(v.x - a - 4) < 9 && Math.abs(v.y - b - 4) < 9 && Math.abs(v.z - z) < 2.5) { const o = (v.f.front - v.f.rear) / 2; caja(v.x + v.fx * o, v.y + v.fy * o, v.h, v.f.length, v.w); }
    for (const p of T.loose) if (Math.abs(p.x - a - 4) < 9 && Math.abs(p.y - b - 4) < 9) caja(p.x, p.y, Math.atan2(p.fx || 0, p.fy || 1), 2 * (p.hy || 2.1), 2 * (p.hx || .9));
  }
  /** ¿el paso de a hasta b atraviesa un muro de los de al lado de la salida? (arrancando pegado a él, la holgura sola no lo distingue) */
  cruza(ax, ay, bx, by) { for (const w of this.junto) { const rx = bx - ax, ry = by - ay, sx = w[2] - w[0], sy = w[3] - w[1], d = rx * sy - ry * sx; if (Math.abs(d) < 1e-9) continue; const t = ((w[0] - ax) * sy - (w[1] - ay) * sx) / d, u = ((w[0] - ax) * ry - (w[1] - ay) * rx) / d; if (t >= 0 && t <= 1 && u >= -.02 && u <= 1.02) return true; } return false; }
  celda(x, y) { const i = Math.floor((x - this.x0) / this.cs), j = Math.floor((y - this.y0) / this.cs); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i; }
  asegura(c, z) { const i = c % this.n, j = (c / this.n) | 0, bi = Math.min(this.nb - 1, ((i + .5) * this.cs / 8) | 0), bj = Math.min(this.nb - 1, ((j + .5) * this.cs / 8) | 0); if (!this.blo[bj * this.nb + bi]) this.bloque(bi, bj, z); }
  /** holgura en un punto (interpolada) */
  hueco(x, y) { const u = (x - this.x0) / this.cs - .5, v = (y - this.y0) / this.cs - .5, i = Math.floor(u), j = Math.floor(v), n = this.n; if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return -1; const a = u - i, b = v - j, k = j * n + i, L = this.lib; return (L[k] * (1 - a) + L[k + 1] * a) * (1 - b) + (L[k + n] * (1 - a) + L[k + n + 1] * a) * b; }
  /** altura de una arista bajo (x, y) */
  alto(i, x, y) { const G = this.G; let b = 1e9, bd = 0; for (let k = G.start[i]; k < G.start[i + 1] - 1; k++) { const ax = G.X[k], ay = G.Y[k], dx = G.X[k + 1] - ax, dy = G.Y[k + 1] - ay, t = cl(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1e-9), 0, 1), d = Math.hypot(ax + dx * t - x, ay + dy * t - y); if (d < b) { b = d; bd = G.cum[k] + t * Math.hypot(dx, dy); } } return G.zAt(i, bd, x, y); }
  /** extiende el terreno pisable desde (x, y, z); para poco después de haber dado con la trayectoria */
  inunda(x, y, z, K, P, s0, calles, c0) {
    const { n, cs, g, zc, W } = this, q = new Monton(), hecho = this.hecho = new Uint8Array(n * n), M = new Map(), c = this.celda(x, y); this.asegura(c, z); g[c] = 0; zc[c] = W.ground(x, y, z).h; q.mete(0, c); const metas = new Map(); this.mejorP = this.mejorC = Infinity; let fin = Infinity; this.calle = null; this.alcP = [];
    if (P) for (let i = 0; i < P.n - 1 && P.C[i] < s0 + 130; i++) { if (P.C[i] < s0 + 1.5 && i < P.n - 3) continue; const k = this.celda(P.X[i], P.Y[i]); if (k >= 0 && !metas.has(k)) metas.set(k, i); }
    if (calles) for (const s of calles) { const k = this.celda(s[0], s[1]); if (k >= 0 && !M.has(k)) M.set(k, s); }
    const vec = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (q.n) {
      const k = q.saca(), G0 = q.p; if (hecho[k]) continue; if (G0 > fin) break; hecho[k] = 1; const i = k % n, j = (k / n) | 0, X = this.x0 + (i + .5) * cs, Y = this.y0 + (j + .5) * cs, zz = zc[k];
      const mp = metas.get(k); if (mp !== undefined && Math.abs(this.alto(P.E[P.Q[mp]] >> 1, X, Y) - zz) < 1.3) { this.alcP.push(mp); if (G0 < this.mejorP) this.mejorP = G0; fin = Math.min(fin, G0 + 26); }
      const s = M.get(k); if (s && G0 < this.mejorC && Math.abs(this.alto(s[2], X, Y) - zz) < 1.3) { this.mejorC = G0; this.calle = s; fin = Math.min(fin, G0 + 60); }
      for (const [a, b, d] of vec) {
        const ii = i + a, jj = j + b; if (ii < 1 || jj < 1 || ii >= n - 1 || jj >= n - 1) continue; const k2 = jj * n + ii; if (hecho[k2]) continue; this.asegura(k2, zz); const l = this.lib[k2]; if (l < Math.min(K.hw, c0 - .15 + G0 * .25)) continue; if (l < K.hw && this.cruza(k === c ? x : X, k === c ? y : Y, X + a * cs, Y + b * cs)) continue;
        let u, zu = zz, mal = false; for (let e = 1, m = Math.ceil(d * cs / .75); e <= m; e++) { u = W.ground(X + a * cs * e / m, Y + b * cs * e / m, zu); if (u.c === 9 || u.c === 18 || u.c === 255 || Math.abs(u.h - zu) > .2 + .38 * d * cs / m) { mal = true; break; } zu = u.h; } if (mal) continue; const pe = SUELO[u.c] > .3 && K.R > 3 ? Math.max(0, Math.hypot(W.ter.at(X + 1, Y) - W.ter.at(X - 1, Y), W.ter.at(X, Y + 1) - W.ter.at(X, Y - 1)) / 2 - .1) : 0; if ((pe > .16 && (pe > .4 || zu > zz - .1 * d * cs)) || (SUELO[u.c] > .3 && K.R > 3 && zu - zz > .2 * d * cs + .04)) continue; /* en tierra, el coche no se mete en laderas de más del 25 % (salvo para bajar) ni sube más del 20 % */ const v = G0 + d * cs * (1 + SUELO[u.c] + pe * 14 + (l < K.hw + .35 ? .5 : 0)); if (v < g[k2]) { g[k2] = v; zc[k2] = u.h; q.mete(v, k2); }
      }
    }
  }
  /** distancia (por terreno pisable) de cada celda a la trayectoria */
  atras(P, K) {
    const { n, cs, hecho } = this, h = this.h = new Float64Array(n * n).fill(Infinity), q = new Monton(); this.meta = new Map(); const s0 = Math.min(...this.alcP.map(i => P.C[i]));
    for (const i of this.alcP) { const c = this.celda(P.X[i], P.Y[i]), e = (P.C[i] - s0) * .02; if (e < h[c]) { h[c] = e; q.mete(e, c); } const r = Math.ceil(.55 / cs); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const k = c + b * n + a, m = this.meta.get(k); if (m === undefined || Math.hypot(a, b) < m[1]) this.meta.set(k, [i, Math.hypot(a, b)]); } }
    const vec = [[1, 1], [-1, 1], [n, 1], [-n, 1], [n + 1, 1.414], [n - 1, 1.414], [1 - n, 1.414], [-1 - n, 1.414]]; while (q.n) { const k = q.saca(), v = q.p; if (v > h[k]) continue; for (const [a, d] of vec) { const k2 = k + a; if (!hecho[k2]) continue; const w = v + d * cs * (this.lib[k2] < K.hw + .35 ? 1.4 : 1); if (w < h[k2]) { h[k2] = w; q.mete(w, k2); } } }
  }
  /** A* con rumbo: {p: [[x, y, rumbo, sentido], …] del eje trasero, i: punto de la trayectoria al que llega} o null */
  busca(x, y, h, K, P, c0, z0) {
    let mh = 9; const { cs, n, hecho } = this, HW = K.hw, nr = Math.ceil(n * cs / K.res), ce = new Uint8Array(nr * nr * K.nh), D = [], q = new Monton(), mov = []; for (const s of K.atras ? [1, -1] : [1]) for (const c of K.nh === 8 ? [-2, -1, 0, 1, 2] : [-1, -.45, 0, .45, 1]) mov.push([s, c]);
    const cabe = (x, y, h, r) => { const sx = Math.sin(h), sy = Math.cos(h); for (const o of K.cir) { const a = x + sx * o, b = y + sy * o, H = this.hueco(a, b); if (H < Math.min(HW, r)) return false; if (H < mh) mh = H; const k = this.celda(a, b); if (k < 0) return false; if (!hecho[k]) { /* no se ha pisado: vale si el suelo está casi a la misma altura */ const e = this.celda(x, y), z = hecho[e] ? this.zc[e] : z0, u = this.W.ground(a, b, z); if (u.c === 9 || u.c === 18 || u.c === 255 || Math.abs(u.h - z) > .3 + Math.abs(o) * .25) return false; } } if (K.esq) for (const [o, l] of K.esq) { const H = this.hueco(x + sx * o + sy * l, y + sy * o - sx * l); if (H < Math.min(.45, r - HW + .5)) return false; if (H + HW - .45 < mh) mh = H + HW - .45; } return true; }, Hc = (x, y) => { const k = this.celda(x, y); return k < 0 ? Infinity : this.h[k]; };
    let h0 = Hc(x, y); if (!(h0 < 1e9)) h0 = 60; for (let a = 0; a < (K.nh === 8 ? 8 : 1); a++) { D.push([x, y, h + a * .7854, 0, 0, -1, 0]); q.mete(h0 + Math.min(a, 8 - a) * .1, a); } /* a pie se gira en el sitio: sale en cualquier dirección */ if (K.nh === 24) for (const g of [1, -1]) for (let a = 1; a <= 6 && cabe(x, y, h + g * a * .5236, Math.max(c0 - .03, 0)); a++) { D.push([x, y, h + g * a * .5236, 0, 1.5 + a * .9, -1, 0]); q.mete(h0 + 1.5 + a * .9, D.length - 1); } /* en bici se echa pie a tierra y se gira en el sitio */ let it = 0;
    while (q.n && it++ < K.tope) {
      const id = q.saca(), o = D[id], ix = Math.floor((o[0] - this.x0) / K.res), iy = Math.floor((o[1] - this.y0) / K.res), ih = ((Math.round(o[2] / 6.28318 * K.nh) % K.nh) + K.nh) % K.nh, key = (iy * nr + ix) * K.nh + ih; if (ce[key]) continue; ce[key] = 1;
      const m = this.meta.get(this.celda(o[0], o[1])); if (m && o[3] >= 0) {
        const i = Math.min(P.n - 2, m[0]), hp = Math.atan2(P.X[i + 1] - P.X[i], P.Y[i + 1] - P.Y[i]); if (K.nh === 8 || Math.abs(ang(hp - o[2])) < .36) { const L = []; for (let a = id; a >= 0; a = D[a][5]) L.push(a); L.reverse(); const out = [[x, y, D[L[0]][2], 0]]; for (const a of L.slice(1)) { const e = D[a], p = D[e[5]]; for (let u = 1; u <= 3; u++) { const t = mueve(p[0], p[1], p[2], e[3], e[6], K.paso * u / 3, K.R); out.push([t[0], t[1], t[2], e[3]]); } } if (out.length > 1) out[0][3] = out[1][3]; this.it = it; return { p: out, i }; }
      }
      for (const [s, c] of mov) {
        const t = mueve(o[0], o[1], o[2], s, c, K.paso, K.R), r = Math.max(c0 - .03, 0) + (o[4] + K.paso) * (K.esq ? .16 : .35); mh = 9; if (!cabe(t[0], t[1], t[2], r)) continue; if (r < K.hw) { let c = false; for (const u of [K.cir[0], K.cir[K.cir.length - 1]]) if (this.cruza(o[0] + Math.sin(o[2]) * u, o[1] + Math.cos(o[2]) * u, t[0] + Math.sin(t[2]) * u, t[1] + Math.cos(t[2]) * u)) c = true; if (c) continue; } let no = false; for (const u of K.esq ? [.5] : [.25, .5, .75]) { const e = mueve(o[0], o[1], o[2], s, c, K.paso * u, K.R); if (!cabe(e[0], e[1], e[2], K.esq ? r : r - K.paso * (1 - u) * .35)) { no = true; break; } } if (no) continue; /* bici y a pie, más fino: entre dos muestras cabría un seto */ const hh = Hc(t[0], t[1]); if (!(hh < 1e9)) continue;
        const g = o[4] + K.paso * (s > 0 ? 1 : K.atras) + (o[3] ? (s !== o[3] ? 4 : 0) : s === this.evita ? 9 : 0) + Math.abs(c) * .12 + (K.esq && mh < HW + .4 ? (HW + .4 - mh) * 9 : 0) /* mejor por donde sobra sitio */ + (o[3] ? Math.abs(c - o[6]) * .1 : 0); D.push([t[0], t[1], t[2], s, g, id, c]); q.mete(g + hh * 1.25, D.length - 1);
      }
    } this.it = it; return null;
  }
  /** puntos de las calles del entorno por las que puede ir este vehículo */
  calles(x, y, R, modo) {
    const G = this.G, o = [], vis = new Set(), a = Math.ceil(R / G.cs), cx = Math.floor((x - G.gx0) / G.cs), cy = Math.floor((y - G.gy0) / G.cs);
    for (let j = cy - a; j <= cy + a; j++) for (let i = cx - a; i <= cx + a; i++) { const l = G.cells.get(j * G.gw + i); if (l) for (let q = 0; q < l.length; q += 2) { const e = l[q]; if (vis.has(e)) continue; vis.add(e); if (!(G.cost(2 * e, modo) < 1e9 || G.cost(2 * e + 1, modo) < 1e9) || !G.enRed(e, modo) || G.cls[e] === 14) continue; for (let d = .5; d < G.len[e]; d += this.cs * .9) { const p = G.pointAt(e, d); if (Math.abs(p[0] - x) < R && Math.abs(p[1] - y) < R) o.push([p[0], p[1], e]); } } } return o;
  }
  /** si está metido en un obstáculo (un seto, un bolardo, otro coche), el hueco libre más próximo, a menos de 4 m: [x, y] del centro o null */
  suelta(me, k) {
    const K = V[k], b = EJE[k], h = me.heading, sx = Math.sin(h), sy = Math.cos(h), z = me.z ?? me.p.y - .5; this.abre(me.x, me.y, 12, .4); for (let i = 0; i < this.n * this.n; i += 7) this.asegura(i, z);
    const l = (x, y) => { let m = 9; for (const o of K.cir) m = Math.min(m, this.hueco(x + sx * (o - b), y + sy * (o - b))); return m; }; if (l(me.x, me.y) > K.hw - .12) return null;
    for (let r = .3; r < 4; r += .3) for (let a = 0; a < 16; a++) { const x = me.x + Math.sin(h + a * .3927) * r, y = me.y + Math.cos(h + a * .3927) * r, u = this.W.ground(x, y, z); if (l(x, y) >= K.hw && Math.abs(u.h - z) < .6 && u.c !== 9 && u.c !== 18) return [x, y]; } return null;
  }
  /** plan completo. rehace(x, y) recalcula la ruta desde un punto de calle y devuelve la nueva trayectoria. → {p, i, P} | null (y el motivo en this.por) */
  plan(me, k, P, s0, rehace) {
    let K = V[k]; const b = EJE[k], h = me.heading, sx = Math.sin(h), sy = Math.cos(h), x = me.x - sx * b, y = me.y - sy * b, z = me.z ?? me.p.y - .5; this.por = ''; this.junto = this.W.obstacles(x, y, 9, z, this.obs).walls.map(w => w.slice(0, 4));
    const prep = (R, cs) => { this.abre(x, y, R, cs); let c0 = 9; for (const o of K.cir) for (const e of [-1, 1]) this.asegura(this.celda(x + sx * o + e, y + sy * o + e), z); for (const o of K.cir) c0 = Math.min(c0, this.hueco(x + sx * o, y + sy * o)); return c0; };
    let lejos = 1e9; if (P) for (let i = 0; i < P.n && P.C[i] < s0 + 130; i++) lejos = Math.min(lejos, Math.max(Math.abs(P.X[i] - x), Math.abs(P.Y[i] - y))); if (rehace) { const q = this.G.nearest(x, y, i => this.G.cost(2 * i, k) < 1e9 && this.G.enRed(i, k), 60); if (q) lejos = Math.min(lejos, q.dist); }
    for (const [R, cs, j] of V[k].esq ? [[46, .5, 1], [120, .75, .95], [290, 1.3, 1]] : [[46, .5, 1], [120, .5, 1], [200, .5, 1]]) { // cada vez más lejos
      if (R < 199 && lejos > R - 3) continue;
      K = { ...V[k], hw: V[k].hw * j };
      let c0 = prep(R, cs), T = P; this.inunda(x, y, z, K, P, s0, rehace ? this.calles(x, y, R, k) : null, c0 + .1);
      if (rehace && this.calle && this.mejorC + 30 < this.mejorP) { const [cx, cy] = this.calle; T = rehace(cx, cy); if (!T) { this.por = 'sin ruta'; continue; } P = T; s0 = cerca(T, cx, cy); /* la trayectoria nueva arranca en el extremo de la calle, que puede quedar a cientos de metros */ c0 = prep(R, cs); this.inunda(x, y, z, K, T, Math.max(0, s0 - 2), null, c0 + .1); }
      if (!this.alcP.length) { this.por = 'sin salida'; continue; } this.atras(T, K); const r = this.busca(x, y, h, K, T, c0, z); if (r) { r.P = T; return r; } this.por = 'no cabe';
    } return null;
  }
}
/** distancia recorrida del punto de P más cercano a (x, y) */
function cerca(P, x, y) { let b = 1e9, s = 0; for (let i = 0; i < P.n && P.C[i] < 3000; i++) { const d = Math.hypot(P.X[i] - x, P.Y[i] - y) + P.C[i] * 1e-4; if (d < b) { b = d; s = P.C[i]; } } return s; }
/** avanza por un arco: c = giro (−1…1) sobre el radio mínimo, s = sentido */
function mueve(x, y, h, s, c, d, R) { if (Math.abs(c) < .01) return [x + Math.sin(h) * d * s, y + Math.cos(h) * d * s, h]; const w = c * d * s / R, m = h + w / 2, l = 2 * Math.sin(w / 2) * R / c; return [x + Math.sin(m) * l, y + Math.cos(m) * l, h + w]; }
