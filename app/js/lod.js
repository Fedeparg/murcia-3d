// Preparación de mallas en el hilo auxiliar: separa el detalle menudo (barrotes, alféizares, jambas, cables) para no dibujarlo de lejos y calcula la esfera envolvente.
const MENUDO = new Uint8Array(256); for (const k of [38, 39, 51, 52, 54, 58, 62, 9, 14]) MENUDO[k] = 1; // LISO, MET, REJA, BAR, TOL, AC, PLANTA y vallas antiguas (ver MAT en edificios.js)
/** reordena los triángulos: primero lo que se ve siempre, luego lo menudo. Devuelve cuántos índices son de lo primero */
export function separa(b, tr) {
  if (b.edc) return b.ni; // edificios.js ya entrega sus triángulos por celdas y escalones: ver mallas.js
  const { pos: p, d0: d, idx: I, ni } = b, A = new Uint32Array(ni); let n = 0; if (!d) return ni;
  const T = new Uint32Array(ni); let m = 0;
  for (let i = 0; i < ni; i += 3) {
    let det = 0; const i0 = I[i], i1 = I[i + 1], i2 = I[i + 2]; if (MENUDO[d[4 * i0 + 1]]) {
      const a = 3 * i0, e = 3 * i1, c = 3 * i2, ux = p[e] - p[a], uy = p[e + 1] - p[a + 1], uz = p[e + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      const l = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2); det = (x * x + y * y + z * z) < .0676 * l; // altura del triángulo < 26 cm
    }
    if (det) { T[m++] = i0; T[m++] = i1; T[m++] = i2; } else { A[n++] = i0; A[n++] = i1; A[n++] = i2; }
  }
  A.set(T.subarray(0, m), n); b.idx = A; const k = tr.indexOf(I.buffer); if (k >= 0) tr[k] = A.buffer; else tr.push(A.buffer); return n;
}
/** esfera envolvente [x,y,z,r] a partir de la caja */
export function esfera(p) { let a = 1e9, b = 1e9, c = 1e9, d = -1e9, e = -1e9, f = -1e9; for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; if (z < c) c = z; if (z > f) f = z; } return a > d ? [0, 0, 0, 0] : [(a + d) / 2, (b + e) / 2, (c + f) / 2, Math.hypot(d - a, e - b, f - c) / 2]; }
/** horizonte: ordena los triángulos de una manzana de 2,5 km en tres bloques según el alto del triángulo (> 4,5 m, > 2,5 m y lo menudo: menos de un píxel a 4 y a 2 km), y cada bloque por
    celdas de 500 m (5×5), para dibujar sólo el tramo que entra en cámara. b.cel: [primero y cuántos de cada bloque, esfera] × 25 */
export function trocea(b, tr) {
  const { pos: p, idx: I, ni } = b, C = new Uint8Array(ni / 3), n = new Uint32Array(76), cel = b.cel = new Float32Array(25 * 10), q = v => Math.max(0, Math.min(4, Math.floor(v / 500)));
  for (let t = 0; t < C.length; t++) {
    const a = 3 * I[3 * t], e = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2], ux = p[e] - p[a], uy = p[e + 1] - p[a + 1], uz = p[e + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2); n[(C[t] = q(-p[a + 2]) * 5 + q(p[a]) + 25 * ((x * x + y * y + z * z < 20 * l) + (x * x + y * y + z * z < 6.25 * l))) + 1]++;
  }
  for (let i = 0; i < 75; i++) n[i + 1] += n[i]; const A = new Uint32Array(ni), w = n.slice(), B = Array.from({ length: 25 }, () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
  for (let t = 0; t < C.length; t++) { const c = C[t], o = 3 * w[c]++, L = B[c % 25]; for (let k = 0; k < 3; k++) { const v = A[o + k] = I[3 * t + k]; for (let j = 0; j < 3; j++) { const x = p[3 * v + j]; if (x < L[j]) L[j] = x; if (x > L[j + 3]) L[j + 3] = x; } } }
  for (let c = 0; c < 25; c++) { const L = B[c], d = c + 25, f = c + 50; cel.set([3 * n[c], 3 * (n[c + 1] - n[c]), 3 * n[d], 3 * (n[d + 1] - n[d]), 3 * n[f], 3 * (n[f + 1] - n[f]), (L[0] + L[3]) / 2, (L[1] + L[4]) / 2, (L[2] + L[5]) / 2, Math.hypot(L[3] - L[0], L[4] - L[1], L[5] - L[2]) / 2], c * 10); }
  const k = tr.indexOf(I.buffer); if (k >= 0) tr[k] = A.buffer; else tr.push(A.buffer); b.idx = A; b.n0 = undefined;
}
/** suelo: los cantos de bordillo (cls.y > 0) van al final para no dibujarlos de lejos. Devuelve cuántos índices son de lo demás */
function bordillos(g, tr) {
  const { cls: c, idx: I, ni } = g, w = c.length / g.n, A = new Uint32Array(ni); let n = 0; for (let i = 0; i < ni; i += 3) if (!(c[I[i] * w + 1] > 0)) { A[n++] = I[i]; A[n++] = I[i + 1]; A[n++] = I[i + 2]; }
  const r = n; for (let i = 0; i < ni; i += 3) if (c[I[i] * w + 1] > 0) { A[n++] = I[i]; A[n++] = I[i + 1]; A[n++] = I[i + 2]; } const k = tr.indexOf(I.buffer); if (k >= 0) tr[k] = A.buffer; else tr.push(A.buffer); g.idx = A; return r;
}
/** relieve en rejilla de m×m casillas: donde el terreno es plano (error < e metros) una casilla grande sustituye a 16 o a 4. h(i,j) da la altura; devuelve los índices */
export function rejilla(m, h, e) {
  const id = [], w = m + 1, liso = (i, j, n) => { const a = h(i, j), b = h(i + n, j), c = h(i, j + n), d = h(i + n, j + n); for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) { const u = x / n, v = y / n; if (Math.abs(h(i + x, j + y) - (u >= v ? a + (b - a) * u + (d - b) * v : a + (c - a) * v + (d - c) * u)) > e) return false; } return true; };
  const pon = (i, j, n) => { if (i >= m || j >= m) return; if (n > 1 && (i + n > m || j + n > m || !liso(i, j, n))) { const k = n / 2; pon(i, j, k); pon(i + k, j, k); pon(i, j + k, k); pon(i + k, j + k, k); return; } const o = j * w + i, r = o + n * w; id.push(o, o + n, r + n, o, r + n, r); };
  for (let j = 0; j < m; j += 4) for (let i = 0; i < m; i += 4) pon(i, j, 4); return id;
}
/** remate de una tesela antes de enviarla */
export function remata(out, tr) { if (out.type === 'far') { if (out.bld.ni) trocea(out.bld, tr); return out; } if (out.bld && out.bld.ni) out.bld.nb = separa(out.bld, tr); if (out.ground && out.ground.n) out.ground.nk = bordillos(out.ground, tr); for (const k of ['ground', 'marks', 'bld']) if (out[k] && out[k].n) out[k].sph = esfera(out[k].pos); return out; }
