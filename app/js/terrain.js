// Relieve: malla regular de 5 m con las casillas partidas a 2,5 m donde hace falta (calles, taludes, muros, cauces). La altura se evalúa sobre los mismos triángulos que se dibujan.
// Los nudos intermedios van como residuo de 2 cm sobre el punto medio (pipeline/suelo.py): por casilla de 5 m, medio lado x, medio lado y y centro; sólo hay datos de las teselas que tienen alguno.
const TN = 50, TX = 40, TY = 60, T2 = TN * TN;
export class Terrain {
  /** h: nudos de 5 m; si, r: tesela → hueco (−1 = sin detalle) y residuos int8 [hueco][3][50][50] */
  constructor(h, nx, ny, x0, y0, s, si = null, r = null) { this.h = h; this.nx = nx; this.ny = ny; this.x0 = x0; this.y0 = y0; this.s = s; this.si = si; this.r = r; this.n9 = new Float64Array(9); }
  static decode(p) {
    const { nx, ny, x0, y0, s, q } = p.meta, n = nx * ny, h = new Float32Array(n), a = new Int32Array(n), lo = p.lo, hi = p.hi;
    for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) {
      const z = lo[k] | (hi[k] << 8); let v = (z >> 1) ^ -(z & 1);
      if (j && i) v += a[k - nx] + a[k - 1] - a[k - nx - 1]; else if (i) v += a[k - 1]; else if (j) v += a[k - nx];
      a[k] = v; h[k] = v / q;
    }
    let si = null, r = null; if (p.r) { si = new Int16Array(TX * TY).fill(-1); p.t.forEach((t, k) => { si[t] = k; }); r = p.r.slice(); }
    return new Terrain(h, nx, ny, x0, y0, s, si, r);
  }
  /** copia para un hilo auxiliar: [mensaje, transferibles] */
  mensaje() { const h = this.h.slice(), m = { type: 'init', h, nx: this.nx, ny: this.ny, x0: this.x0, y0: this.y0, s: this.s, si: this.si, r: this.r && this.r.slice() }; return [m, m.r ? [h.buffer, m.r.buffer] : [h.buffer]]; }
  static de(m) { return new Terrain(m.h, m.nx, m.ny, m.x0, m.y0, m.s, m.si, m.r); }
  res(p, i, j) { const a = (i / TN) | 0, b = (j / TN) | 0; if (a >= TX || b >= TY) return 0; const k = this.si[b * TX + a]; return k < 0 ? 0 : this.r[(k * 3 + p) * T2 + (j - b * TN) * TN + i - a * TN] / 50; }
  /** ¿va partida a 2,5 m la casilla (i, j)? Si es así deja en n9 sus 3×3 cotas, por filas de sur a norte */
  fino(i, j) {
    if (!this.si) return false; const ti = (i / TN) | 0, tj = (j / TN) | 0, k = this.si[tj * TX + ti], u = i - ti * TN, v = j - tj * TN; let a, b, c, d, e;
    if (k >= 0 && u < TN - 1 && v < TN - 1) { const R = this.r, o = k * 3 * T2 + v * TN + u; a = R[o]; b = R[o + T2]; c = R[o + 2 * T2]; d = R[o + T2 + 1]; e = R[o + TN]; if (!(a | b | c | d | e)) return false; a /= 50; b /= 50; c /= 50; d /= 50; e /= 50; }
    else { a = this.res(0, i, j); b = this.res(1, i, j); c = this.res(2, i, j); d = this.res(1, i + 1, j); e = this.res(0, i, j + 1); if (!a && !b && !c && !d && !e) return false; }
    const H = this.h, q = j * this.nx + i, A = H[q], B = H[q + 1], C = H[q + this.nx + 1], D = H[q + this.nx], N = this.n9;
    N[0] = A; N[1] = (A + B) / 2 + a; N[2] = B; N[3] = (A + D) / 2 + b; N[4] = (A + C) / 2 + c; N[5] = (B + C) / 2 + d; N[6] = D; N[7] = (D + C) / 2 + e; N[8] = C; return true;
  }
  /** altura en coordenadas de mapa (x este, y norte) */
  at(x, y) {
    let fx = (x - this.x0) / this.s, fy = (y - this.y0) / this.s; const nx = this.nx;
    fx = fx < 0 ? 0 : fx > nx - 1.001 ? nx - 1.001 : fx; fy = fy < 0 ? 0 : fy > this.ny - 1.001 ? this.ny - 1.001 : fy;
    const i = fx | 0, j = fy | 0; let u = fx - i, v = fy - j;
    if (this.fino(i, j)) { const N = this.n9; u *= 2; v *= 2; const p = u >= 1 ? 1 : 0, q = v >= 1 ? 1 : 0, k = q * 3 + p; u -= p; v -= q; const a = N[k], c = N[k + 4]; return u >= v ? a + u * (N[k + 1] - a) + v * (c - N[k + 1]) : a + v * (N[k + 3] - a) + u * (c - N[k + 3]); }
    const k = j * nx + i, h = this.h, a = h[k], c = h[k + nx + 1];
    return u >= v ? a + u * (h[k + 1] - a) + v * (c - h[k + 1]) : a + v * (h[k + nx] - a) + u * (c - h[k + nx]);
  }
  /** pendiente suavizada -> normal en ejes de juego (X, Y, Z=-y) */
  normal(x, y, o) {
    const s = this.si ? 2.5 : this.s, dx = (this.at(x + s, y) - this.at(x - s, y)) / (2 * s), dy = (this.at(x, y + s) - this.at(x, y - s)) / (2 * s), l = 1 / Math.hypot(dx, dy, 1);
    o[0] = -dx * l; o[1] = l; o[2] = dy * l; return o;
  }
}
