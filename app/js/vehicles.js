// Vehículos de Murcia 3D: coche del jugador, flota de tráfico instanciada y tranvía.
// Todo es procedural. La idea central: cada carrocería es un campo implícito suave F(x,y,z)=0 (planos y perfiles
// curvos unidos con máximos/mínimos suaves). Los paneles (puertas, capó, lunas, faros...) son polígonos dibujados
// sobre esa superficie y recortados contra una rejilla; las normales salen del gradiente de F, así que los reflejos
// son continuos entre piezas aunque los cortes sean arbitrarios.
// Convenio: metros, Y arriba, adelante = -Z, derecha = +X, origen en el suelo y centrado entre ejes.
import * as THREE from 'three';

// ───────────────────────────── 1. Utilidades numéricas ─────────────────────────────
const { abs, max, min, hypot, sin, cos, tan, atan2, PI, sqrt, exp, floor, ceil, round, sign } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Máximo y mínimo suaves (cúbicos, C2): k = ancho de la zona de fundido en metros.
const smax = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * h * k / 6; };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * h * k / 6; };

// Curva 1D y=f(x) por puntos: PCHIP + suavizado gaussiano (sigma = suav), tabulada para evaluarla muy barato.
function curva(pts, suav = 0.04) {
  if (typeof pts === 'number') return () => pts;
  const n = pts.length;
  if (n === 1) return () => pts[0][1];
  const d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  const bruto = x => {
    if (x <= pts[0][0]) return pts[0][1] + (x - pts[0][0]) * m[0];
    if (x >= pts[n - 1][0]) return pts[n - 1][1] + (x - pts[n - 1][0]) * m[n - 1];
    let i = 0; while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
  const N = 240, x0 = pts[0][0] - 3 * suav - 0.02, x1 = pts[n - 1][0] + 3 * suav + 0.02, h = (x1 - x0) / (N - 1);
  const T = new Float64Array(N), G = [];
  let sg = 0; for (let j = -8; j <= 8; j++) { const w = exp(-j * j / 12); G.push([j / 8 * 2.4 * suav, w]); sg += w; }
  for (let i = 0; i < N; i++) { let s = 0; for (const [o, w] of G) s += w * bruto(x0 + i * h + o); T[i] = s / sg; }
  return x => {
    const t = (x - x0) / h;
    if (t <= 1) return T[1] + (t - 1) * (T[2] - T[1]);
    if (t >= N - 2) return T[N - 2] + (t - N + 2) * (T[N - 2] - T[N - 3]);
    const i = t | 0, f = t - i, a = T[i - 1], b = T[i], c = T[i + 1], e = T[i + 2];
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - e + f * (3 * (b - c) + e - a)));
  };
}

// ───────────────────────────── 2. Acumulador de geometría ─────────────────────────────
// Un Buf acumula triángulos con normal, color y material por vértice. Atributos extra:
//   aMat   = (máscara de pintura, rugosidad, metalicidad, id de luz)
//   aRueda = (cx, cy, cz, tipo) con tipo 0 nada, 1 rueda fija, 2 rueda directriz (sólo flota)
export const LUZ = { NADA: 0, FARO: 1, FRENO: 2, IZQ: 3, DER: 4, ATRAS: 5, FIJA: 6, PILOTO: 7, DIURNA: 8, INTERIOR: 9 };
const _col = new THREE.Color();
class Buf {
  constructor() { this.p = []; this.n = []; this.c = []; this.a = []; this.m = []; this.w = []; this.i = []; this.uv = []; this.mat(0xffffff, 0.5, 0); this.rueda = [0, 0, 0, 0]; }
  get nv() { return this.p.length / 3; }
  get tris() { return this.i.length / 3; }
  // Estado de material actual para los vértices que se añadan después
  mat(hex, rug = 0.5, met = 0, luz = 0, pintura = 0, alfa = 1) { _col.set(hex); this.cr = _col.r; this.cg = _col.g; this.cb = _col.b; this.al = alfa; this.ma = [pintura, rug, met, luz]; return this; }
  v(x, y, z, nx, ny, nz, u = 0, v = 0) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(this.cr, this.cg, this.cb); this.a.push(this.al);
    const m = this.ma, w = this.rueda; this.m.push(m[0], m[1], m[2], m[3]); this.w.push(w[0], w[1], w[2], w[3]); this.uv.push(u, v);
    return this.p.length / 3 - 1;
  }
  t(a, b, c) { this.i.push(a, b, c); }
  // Triángulo orientado según la normal del primer vértice (evita caras del revés pase lo que pase)
  to(a, b, c) {
    const p = this.p, n = this.n, a3 = a * 3, b3 = b * 3, c3 = c * 3;
    const ux = p[b3] - p[a3], uy = p[b3 + 1] - p[a3 + 1], uz = p[b3 + 2] - p[a3 + 2], vx = p[c3] - p[a3], vy = p[c3 + 1] - p[a3 + 1], vz = p[c3 + 2] - p[a3 + 2];
    const s = (uy * vz - uz * vy) * (n[a3] + n[b3] + n[c3]) + (uz * vx - ux * vz) * (n[a3 + 1] + n[b3 + 1] + n[c3 + 1]) + (ux * vy - uy * vx) * (n[a3 + 2] + n[b3 + 2] + n[c3 + 2]);
    if (s >= 0) this.i.push(a, b, c); else this.i.push(a, c, b);
  }
  q(a, b, c, d) { this.to(a, b, c); this.to(a, c, d); }
  marca() { return [this.nv, this.i.length]; }
  // Aplica una matriz a todo lo añadido desde la marca
  transforma(mk, M) {
    const e = M.elements, N = new THREE.Matrix3().getNormalMatrix(M).elements, p = this.p, n = this.n, det = M.determinant();
    for (let k = mk[0] * 3; k < p.length; k += 3) {
      const x = p[k], y = p[k + 1], z = p[k + 2], a = n[k], b = n[k + 1], c = n[k + 2];
      p[k] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const u = N[0] * a + N[3] * b + N[6] * c, v = N[1] * a + N[4] * b + N[7] * c, w = N[2] * a + N[5] * b + N[8] * c, l = hypot(u, v, w) || 1;
      n[k] = u / l; n[k + 1] = v / l; n[k + 2] = w / l;
    }
    if (det < 0) for (let k = mk[1]; k < this.i.length; k += 3) { const t = this.i[k]; this.i[k] = this.i[k + 1]; this.i[k + 1] = t; }
    return this;
  }
  // Duplica en espejo (x → -x) lo añadido desde la marca. cambia: función opcional sobre el id de luz (izq↔der)
  espejo(mk = [0, 0]) {
    const nv = this.nv, ni = this.i.length, d = nv - mk[0];
    for (let k = mk[0]; k < nv; k++) {
      const a = k * 3, b = k * 4;
      this.p.push(-this.p[a], this.p[a + 1], this.p[a + 2]); this.n.push(-this.n[a], this.n[a + 1], this.n[a + 2]); this.c.push(this.c[a], this.c[a + 1], this.c[a + 2]); this.a.push(this.a[k]);
      let l = this.m[b + 3]; if (l === LUZ.IZQ) l = LUZ.DER; else if (l === LUZ.DER) l = LUZ.IZQ;
      this.m.push(this.m[b], this.m[b + 1], this.m[b + 2], l); this.w.push(-this.w[b], this.w[b + 1], this.w[b + 2], this.w[b + 3]);
      this.uv.push(this.uv[k * 2], this.uv[k * 2 + 1]);
    }
    for (let k = mk[1]; k < ni; k += 3) this.i.push(this.i[k] + d, this.i[k + 2] + d, this.i[k + 1] + d);
    return this;
  }
  geometria({ rueda = false, alfa = false, uv = false, ocl = null } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    if (alfa) { const c = []; for (let k = 0; k < this.a.length; k++) c.push(this.c[k * 3], this.c[k * 3 + 1], this.c[k * 3 + 2], this.a[k]); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); }
    else g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.m, 4));
    if (ocl !== null) g.setAttribute('aOcl', new THREE.BufferAttribute(typeof ocl === 'number' ? new Float32Array(this.nv).fill(ocl) : ocl, 1));
    if (rueda) g.setAttribute('aRueda', new THREE.Float32BufferAttribute(this.w, 4));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.nv > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// ───────────────────────────── 3. Forma implícita de una carrocería ─────────────────────────────
class Forma {
  constructor(e) {
    this.e = e;
    this.hood = curva(e.capo, e.sCapo ?? 0.05); this.front = curva(e.morro, e.sMorro ?? 0.03); this.rear = curva(e.zaga, e.sZaga ?? 0.025);
    this.w = curva(e.ancho, 0.12); this.sec = curva(e.sec, e.sSec ?? 0.03); this.kt = curva(e.kHombro, 0.1);
    this.crown = curva(e.coronaCapo, 0.1);
    this.yc = e.nervio ? curva(e.nervio.linea, 0.1) : null;
    this.zw = curva(e.luna.linea, 0.04); this.zb = curva(e.luneta.linea, 0.04);
    const pend = L => (L[L.length - 1][1] - L[0][1]) / (L[L.length - 1][0] - L[0][0]);
    this.nw = 1 / hypot(1, pend(e.luna.linea)); this.nb = 1 / hypot(1, pend(e.luneta.linea));
    this.roof = curva(e.techo, 0.08); this.wg = curva(e.anchoCristal, 0.1);
  }
  f(x, y, z) {
    const e = this.e, ax = abs(x);
    // Cuerpo inferior: costados + frontal + zaga + capó/hombro
    let w = this.w(z) + this.sec(y);
    if (this.yc) { const N = e.nervio, d = (y - this.yc(z)) / N.s; w -= N.a * N.s * (d > 20 ? d : d < -20 ? 0 : Math.log1p(exp(d))) * sstep(N.z0, N.z0 + 0.35, z); }
    if (e.valle) { const V = e.valle, d = (y - V.y - V.p * z) / V.s; w -= V.a * exp(-d * d) * sstep(V.z0, V.z0 + 0.3, z) * sstep(V.z1, V.z1 - 0.3, z); }
    for (let i = 0; i < e.ejes.length; i++) { const r = max(hypot(z - e.ejes[i], y - e.yEje) - e.rArco, 0) / e.sAleta; w += e.aAleta * exp(-r * r); }
    const p = Math.pow(ax / 0.7, 2.4);
    const fs = ax - w, ff = this.front(y) + e.planoF * p - z, fr = z - (this.rear(y) - e.planoR * p);
    let ht = this.hood(z) - this.crown(z) * Math.pow(ax / 0.8, 2.2);
    if (e.domo) { const D = e.domo, xd = lerp(D.x0, D.x1, clamp((z - D.z0) / (D.z1 - D.z0), 0, 1)); ht += D.a * (1 - sstep(xd - D.s, xd + D.s, ax)) * sstep(D.z0 - 0.1, D.z0 + 0.25, z); }
    let lo = smax(smax(fs, ff, e.kF), fr, e.kR);
    lo = smax(lo, (y - ht) * 0.97, this.kt(z));
    if (y < e.yCint - 0.3) return lo;
    // Habitáculo: cristales laterales inclinados + luna + techo + luneta
    const yg = max(y, e.yCint - 0.06), dy = yg - e.yCint, q = ax * ax / 0.36;
    const gs = (ax - (this.wg(z) - e.incl * dy - e.incl2 * dy * abs(dy))) * 0.9;
    const gt = y - this.roof(z) + e.coronaTecho * q;
    const gw = (this.zw(yg) + e.luna.plano * q - z) * this.nw, gb = (z - this.zb(yg) + e.luneta.plano * q) * this.nb;
    let gr = smax(smax(gs, gt, e.kCanto), smax(gw, gb, 0.02), e.kLuna);
    gr = smax(gr, e.yCint - 0.25 - y, 0.05);
    return smin(lo, gr, e.kUnion);
  }
  grad(x, y, z, o) {
    const h = 0.0015, a = this.f(x + h, y, z) - this.f(x - h, y, z), b = this.f(x, y + h, z) - this.f(x, y - h, z), c = this.f(x, y, z + h) - this.f(x, y, z - h), l = hypot(a, b, c) || 1;
    o[0] = a / l; o[1] = b / l; o[2] = c / l; return l / (2 * h);
  }
  // Primer cruce de la superficie desde dentro hacia fuera
  rayo(ox, oy, oz, dx, dy, dz) {
    let a = 0, fa = this.f(ox, oy, oz), b = 0, fb = fa;
    if (fa > 0) return 0;
    for (let k = 0; k < 80; k++) { b = a + clamp(-fa * 0.8, 0.02, 0.5); fb = this.f(ox + dx * b, oy + dy * b, oz + dz * b); if (fb > 0) break; a = b; fa = fb; }
    if (fb <= 0) return b;
    for (let k = 0; k < 24 && b - a > 1e-6; k++) {
      let t = (a * fb - b * fa) / (fb - fa); if (k % 3 === 2) t = (a + b) / 2;
      const f = this.f(ox + dx * t, oy + dy * t, oz + dz * t);
      if (abs(f) < 1e-7) return t;
      if (f > 0) { b = t; fb = f; } else { a = t; fa = f; }
    }
    return (a * fb - b * fa) / (fb - fa);
  }
  // Puntos sobre la superficie dibujados en vista lateral (z,y), frontal (x,y), trasera (x,y) y cenital (x,z)
  S(z, y) { return [this.rayo(0, y, z, 1, 0, 0), y, z]; }
  V(x, y) { const z = this.e.zc || 0; return [x, y, z - this.rayo(x, y, z, 0, 0, -1)]; }
  R(x, y) { const z = this.e.zc || 0; return [x, y, z + this.rayo(x, y, z, 0, 0, 1)]; }
  T(x, z, y0 = 0.6) { return [x, y0 + this.rayo(x, y0, z, 0, 1, 0), z]; }
  // Proyecta un punto cercano sobre la superficie
  proy(P) { const g = _g3; for (let k = 0; k < 5; k++) { const f = this.f(P[0], P[1], P[2]); if (abs(f) < 1e-7) break; const l = this.grad(P[0], P[1], P[2], g); const s = f / l; P[0] -= g[0] * s; P[1] -= g[1] * s; P[2] -= g[2] * s; } return P; }
}
const _g3 = [0, 0, 0];

// Curva 3D suave por puntos de la superficie (Catmull-Rom centrípeta + proyección), simplificada a la tolerancia dada
function trazo(F, pts, tol = 0.0009, n = 14) {
  const out = [], d = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), L = pts.length;
  if (L === 2) { for (let k = 0; k <= n * 2; k++) { const t = k / n / 2; out.push(F.proy([0, 1, 2].map(j => lerp(pts[0][j], pts[1][j], t)))); } }
  else for (let i = 0; i < L - 1; i++) {
    const p1 = pts[i], p2 = pts[i + 1], p0 = pts[i - 1] || p1.map((v, j) => 2 * v - p2[j]), p3 = pts[i + 2] || p2.map((v, j) => 2 * v - p1[j]);
    const t1 = sqrt(d(p0, p1)) || 1e-3, t2 = t1 + (sqrt(d(p1, p2)) || 1e-3), t3 = t2 + (sqrt(d(p2, p3)) || 1e-3);
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = lerp(t1, t2, k / n), P = [0, 0, 0];
      for (let j = 0; j < 3; j++) {
        const a1 = (t1 - t) / t1 * p0[j] + t / t1 * p1[j], a2 = (t2 - t) / (t2 - t1) * p1[j] + (t - t1) / (t2 - t1) * p2[j], a3 = (t3 - t) / (t3 - t2) * p2[j] + (t - t2) / (t3 - t2) * p3[j];
        const b1 = (t2 - t) / t2 * a1 + t / t2 * a2, b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3;
        P[j] = (t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2;
      }
      out.push(F.proy(P));
    }
  }
  if (pts[0][0] === 0) out[0][0] = 0; if (pts[L - 1][0] === 0) out[out.length - 1][0] = 0;
  return simplifica(out, tol);
}
function simplifica(P, tol) { // Douglas-Peucker en 3D
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
  const rec = (a, b) => {
    let m = 0, k = -1; const A = P[a], B = P[b], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], L = ux * ux + uy * uy + uz * uz || 1e-12;
    for (let i = a + 1; i < b; i++) { const x = P[i][0] - A[0], y = P[i][1] - A[1], z = P[i][2] - A[2], t = clamp((x * ux + y * uy + z * uz) / L, 0, 1), e = hypot(x - ux * t, y - uy * t, z - uz * t); if (e > m) { m = e; k = i; } }
    if (m > tol) { keep[k] = 1; rec(a, k); rec(k, b); }
  };
  rec(0, P.length - 1);
  return P.filter((_, i) => keep[i]);
}
// Une trazos en un lazo cerrado, invirtiendo los que haga falta. Los marcados con costura() no llevan canto ni holgura.
const costura = c => { const r = c.slice(); r.cos = true; return r; };
function lazo(...cs) {
  const d = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), pts = [], cos_ = [];
  let first = cs[0]; const s = cs[1];
  if (s) { const e = first[first.length - 1], a = first[0]; if (min(d(a, s[0]), d(a, s[s.length - 1])) < min(d(e, s[0]), d(e, s[s.length - 1]))) { const r = first.slice().reverse(); r.cos = first.cos; first = r; } }
  cs[0] = first;
  for (const c0 of cs) {
    let c = c0; if (pts.length) { const l = pts[pts.length - 1]; if (d(l, c[c.length - 1]) < d(l, c[0])) { c = c.slice().reverse(); c.cos = c0.cos; } }
    c.forEach((p, i) => {
      if (pts.length && d(pts[pts.length - 1], p) < 2e-4) { if (i < c.length - 1) cos_[pts.length - 1] = !!c0.cos; return; }
      pts.push(p); cos_.push(!!c0.cos && i < c.length - 1);
    });
  }
  while (pts.length > 3 && d(pts[0], pts[pts.length - 1]) < 2e-4) { pts.pop(); cos_.pop(); }
  pts.s = cos_; return pts;
}

// ───────────────────────────── 4. Dominios 2D (cartas) sobre la superficie ─────────────────────────────
// W: envolvente horizontal (costados + esquinas + frontal). u ≈ longitud de arco, v = altura - warp(u)
function domW(F, { zF, zR, R = 0.8, warp = () => 0 }) {
  return {
    F, rayo(u, v, o) {
      const y = v + warp(u); o[1] = y; o[4] = 0; o[0] = 0;
      if (u < zF) { const a = (zF - u) / R; o[2] = zF; o[3] = cos(a); o[5] = -sin(a); }
      else if (u > zR) { const a = (u - zR) / R; o[2] = zR; o[3] = cos(a); o[5] = sin(a); }
      else { o[2] = u; o[3] = 1; o[5] = 0; }
    },
    inv(P) { const z = P[2], u = z < zF ? zF - R * atan2(zF - z, max(P[0], 0)) : z > zR ? zR + R * atan2(z - zR, max(P[0], 0)) : z; return [u, P[1] - warp(u)]; }
  };
}
// U: polar por secciones transversales. u = z, v = ángulo (en "metros") - warp(z)
function domU(F, { y0 = 0.55, R = 0.85, warp = () => 0 }) {
  return {
    F, rayo(u, v, o) { const a = (v + warp(u)) / R; o[0] = 0; o[1] = y0; o[2] = u; o[3] = cos(a); o[4] = sin(a); o[5] = 0; if (abs(a - PI / 2) < 1e-7) o[3] = 0; },
    inv(P) { return [P[2], R * atan2(P[1] - y0, abs(P[0]) < 1e-9 ? 0 : P[0]) - warp(P[2])]; }
  };
}

// ───────────────────────────── 5. Mallador de paneles ─────────────────────────────
const _r = [0, 0, 0, 0, 0, 0], _n = [0, 0, 0];
const area2 = P => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return s; };
function recorta(P, eje, lim, signo) { // semiplano signo*(p[eje]-lim) >= 0
  const o = [], n = P.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = P[j], b = P[i], da = signo * (a[eje] - lim), db = signo * (b[eje] - lim);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; q[eje] = lim; o.push(q); }
    if (db >= 0) o.push(b);
  }
  return o;
}
function lineas(a, b, paso) {
  if (Array.isArray(paso)) return [-1e3, ...paso.filter(x => x > a + 1e-4 && x < b - 1e-4), 1e3];
  const o = [-1e3]; for (let k = floor(a / paso) + 1; k * paso < b; k++) if (k * paso > a + paso * 0.1 && k * paso < b - paso * 0.1) o.push(k * paso); o.push(1e3); return o;
}
// Puente entre contorno y hueco para tener un único polígono
function puente(A, H) {
  let bd = 1e9, bi = 0, bj = 0;
  for (let i = 0; i < A.length; i++) for (let j = 0; j < H.length; j++) { const d = (A[i][0] - H[j][0]) ** 2 + (A[i][1] - H[j][1]) ** 2; if (d < bd) { bd = d; bi = i; bj = j; } }
  return [...A.slice(0, bi + 1), ...H.slice(bj), ...H.slice(0, bj + 1), ...A.slice(bi)];
}
/** Malla un panel. contorno: lazo 3D sobre la superficie. Opciones:
 *  hue: lazos interiores (huecos) · cu,cv: paso de rejilla (número o lista) · gap: semi-holgura · rb: radio del canto
 *  prof: profundidad del canto · fondo: Buf para la pestaña negra que tapa la holgura · off: desplazamiento por la normal · inv: cara hacia dentro */
function panel(b, dom, contorno, o = {}) {
  const { hue = [], cu = 0.07, cv = 0.06, gap = 0, rb = 0, prof = 0.012, fondo = null, off = 0, inv = false, offFn = null, tolC = 0.0016 } = o;
  const F = dom.F, g = gap + rb;
  const prep = (L, hueco) => {
    let P = L, S = L.s || L.map(() => false);
    P.forEach((p, i) => { const q = P[(i + 1) % P.length]; if (abs(p[0]) < 1e-5 && abs(q[0]) < 1e-5) S[i] = true; });
    // Una recta 3D no es recta en la carta: se subdivide cada arista hasta que ambas coinciden
    { const Q = [], T = []; const parte = (a, ua, c, uc, s, n) => { const m = F.proy([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]), um = dom.inv(m); if (n && hypot(um[0] - (ua[0] + uc[0]) / 2, um[1] - (ua[1] + uc[1]) / 2) > tolC) { parte(a, ua, m, um, s, n - 1); Q.push(m); T.push(s); parte(m, um, c, uc, s, n - 1); } };
      P.forEach((p, i) => { const c = P[(i + 1) % P.length]; Q.push(p); T.push(S[i]); if (!(abs(p[0]) < 1e-5 && abs(c[0]) < 1e-5)) parte(p, dom.inv(p), c, dom.inv(c), S[i], 5); }); P = Q; S = T; }
    let uv = P.map(p => dom.inv(p));
    if ((area2(uv) > 0) === hueco) { const n = P.length; P = P.slice().reverse(); uv.reverse(); S = P.map((_, i) => S[(2 * n - 2 - i) % n]); }
    if (g > 0) {
      const n = P.length, D = (a, q) => { const x = q[0] - a[0], y = q[1] - a[1], z = q[2] - a[2], l = hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }, X = (t, m) => [t[1] * m[2] - t[2] * m[1], t[2] * m[0] - t[0] * m[2], t[0] * m[1] - t[1] * m[0]];
      const N = [0, 0, 0];
      uv = P.map((p, i) => {
        const a = P[(i + n - 1) % n], c = P[(i + 1) % n], s1 = S[(i + n - 1) % n], s2 = S[i];
        if (s1 && s2) return uv[i];
        F.grad(p[0], p[1], p[2], N); const t1 = D(a, p), t2 = D(p, c), i1 = X(t1, N), i2 = X(t2, N); let d, k;
        if (s1 || s2) { d = s2 ? t2 : t1.map(v => -v); const m = s2 ? i1 : i2; k = g / max(d[0] * m[0] + d[1] * m[1] + d[2] * m[2], 0.3); }
        else { d = [i1[0] + i2[0], i1[1] + i2[1], i1[2] + i2[2]]; k = g / max(1 + i1[0] * i2[0] + i1[1] * i2[1] + i1[2] * i2[2], 0.4); }
        return dom.inv([p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k]);
      });
    }
    return { uv, S };
  };
  const Ls = [prep(contorno, false), ...hue.map(h => prep(h, true))];
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (const [u, v] of Ls[0].uv) { u0 = min(u0, u); u1 = max(u1, u); v0 = min(v0, v); v1 = max(v1, v); }
  const GU = lineas(u0, u1, cu), GV = lineas(v0, v1, cv);
  // Inserta en el contorno los cruces con la rejilla para que cantos y panel compartan vértices
  for (const L of Ls) {
    const uv = [], S = [];
    L.uv.forEach((a, i) => {
      const c = L.uv[(i + 1) % L.uv.length], ts = [];
      for (const x of GU) if ((a[0] - x) * (c[0] - x) < 0) ts.push([(x - a[0]) / (c[0] - a[0]), 0, x]);
      for (const y of GV) if ((a[1] - y) * (c[1] - y) < 0) ts.push([(y - a[1]) / (c[1] - a[1]), 1, y]);
      ts.sort((p, q) => p[0] - q[0]); uv.push(a); S.push(L.S[i]);
      for (const [t, e, x] of ts) { if (t < 1e-4 || t > 1 - 1e-4) continue; const q = [lerp(a[0], c[0], t), lerp(a[1], c[1], t)]; q[e] = x; uv.push(q); S.push(L.S[i]); }
    });
    L.uv = uv; L.S = S;
  }
  const s = inv ? -1 : 1, cache = new Map(), info = [];
  const vert = q => {
    const k = round(q[0] * 1e5) + ',' + round(q[1] * 1e5); let id = cache.get(k); if (id !== undefined) return id;
    dom.rayo(q[0], q[1], _r); const t = F.rayo(_r[0], _r[1], _r[2], _r[3], _r[4], _r[5]), x = _r[0] + _r[3] * t, y = _r[1] + _r[4] * t, z = _r[2] + _r[5] * t; F.grad(x, y, z, _n);
    const of = offFn ? offFn(x, y, z) : off;
    id = b.v(x + _n[0] * of, y + _n[1] * of, z + _n[2] * of, _n[0] * s, _n[1] * s, _n[2] * s, q[0], q[1]);
    info[id] = [x + _n[0] * of, y + _n[1] * of, z + _n[2] * of, _n[0], _n[1], _n[2]]; cache.set(k, id); return id;
  };
  let poly = Ls[0].uv; for (let i = 1; i < Ls.length; i++) poly = puente(poly, Ls[i].uv);
  let global = null; // triangulación completa, sólo si alguna celda falla
  const V2 = p => new THREE.Vector2(p[0], p[1]);
  const emite = C => {
    const A = area2(C); if (abs(A) < 1e-9) return true;
    const id = C.map(vert);
    if (C.length === 3) { b.to(id[0], id[1], id[2]); return true; }
    if (C.length === 4 && convexo(C)) { b.to(id[0], id[1], id[2]); b.to(id[0], id[2], id[3]); return true; }
    const T = THREE.ShapeUtils.triangulateShape(C.map(V2), []); let sum = 0;
    for (const t of T) sum += abs(area2([C[t[0]], C[t[1]], C[t[2]]]));
    if (abs(sum - abs(A)) > 0.02 * abs(A) + 1e-6) return false;
    for (const t of T) if (id[t[0]] !== id[t[1]] && id[t[1]] !== id[t[2]] && id[t[0]] !== id[t[2]]) b.to(id[t[0]], id[t[1]], id[t[2]]);
    return true;
  };
  for (let i = 0; i < GU.length - 1; i++) {
    const tira = recorta(recorta(poly, 0, GU[i], 1), 0, GU[i + 1], -1); if (tira.length < 3) continue;
    for (let j = 0; j < GV.length - 1; j++) {
      const c = recorta(recorta(tira, 1, GV[j], 1), 1, GV[j + 1], -1); if (c.length < 3) continue;
      const lim = c.filter((p, k) => { const q = c[(k + 1) % c.length]; return hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
      if (lim.length < 3 || emite(lim)) continue;
      global ??= THREE.ShapeUtils.triangulateShape(poly.map(V2), []);
      for (const t of global) { let T = [poly[t[0]], poly[t[1]], poly[t[2]]]; T = recorta(recorta(recorta(recorta(T, 0, GU[i], 1), 0, GU[i + 1], -1), 1, GV[j], 1), 1, GV[j + 1], -1); for (let k = 1; k < T.length - 1; k++) { const A = [T[0], T[k], T[k + 1]]; if (abs(area2(A)) > 1e-9) { const d = A.map(vert); b.to(d[0], d[1], d[2]); } } }
    }
  }
  if (rb > 0) for (const L of Ls) canto(b, L.uv.map(q => info[vert(q)]), L.S, rb, prof, fondo);
  return { lazos: Ls.map(L => L.uv.map(q => info[vert(q)])), costuras: Ls.map(L => L.S) };
}
const convexo = C => { for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4], c = C[(i + 2) % 4]; if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) <= 1e-12) return false; } return true; };

// Canto redondeado de un panel hacia dentro + pestaña negra que tapa la holgura
function canto(b, Q, S, r, prof, fondo) {
  const n = Q.length, T = Q.map((p, i) => {
    const a = Q[(i + n - 1) % n], c = Q[(i + 1) % n], N = [p[3], p[4], p[5]];
    const lado = (p1, p2) => { const x = p2[0] - p1[0], y = p2[1] - p1[1], z = p2[2] - p1[2]; const o = [N[1] * z - N[2] * y, N[2] * x - N[0] * z, N[0] * y - N[1] * x], l = hypot(o[0], o[1], o[2]) || 1; return [o[0] / l, o[1] / l, o[2] / l]; };
    const s1 = S[(i + n - 1) % n], s2 = S[i], t1 = lado(a, p), t2 = lado(p, c); if (s1 && s2) return null; if (s1) return t2; if (s2) return t1;
    const k = 1 / max(1 + t1[0] * t2[0] + t1[1] * t2[1] + t1[2] * t2[2], 0.5); return [(t1[0] + t2[0]) * k, (t1[1] + t2[1]) * k, (t1[2] + t2[2]) * k];
  });
  const filas = [[0, 0, 1, 0], [r * 0.75, -r * 0.35, 0.6, 0.8], [r, -prof, 0, 1]];
  const id = Q.map((p, i) => T[i] && filas.map(f => { const t = T[i], l = hypot(t[0], t[1], t[2]); return b.v(p[0] + t[0] * f[0] + p[3] * f[1], p[1] + t[1] * f[0] + p[4] * f[1], p[2] + t[2] * f[0] + p[5] * f[1], p[3] * f[2] + t[0] / l * f[3], p[4] * f[2] + t[1] / l * f[3], p[5] * f[2] + t[2] / l * f[3]); }));
  const fn = fondo && Q.map((p, i) => T[i] && [[r * 0.5, -prof], [r + 0.014, -prof - 0.002]].map(f => { const t = T[i]; return fondo.v(p[0] + t[0] * f[0] + p[3] * f[1], p[1] + t[1] * f[0] + p[4] * f[1], p[2] + t[2] * f[0] + p[5] * f[1], p[3], p[4], p[5]); }));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; if (S[i] || !id[i] || !id[j]) continue;
    for (let k = 0; k < 2; k++) b.q(id[i][k], id[j][k], id[j][k + 1], id[i][k + 1]);
    if (fn) fondo.q(fn[i][0], fn[j][0], fn[j][1], fn[i][1]);
  }
}

// ───────────────────────────── 6. Coche del jugador: carrocería ─────────────────────────────
const JUG = {
  ejes: [-1.275, 1.275], yEje: 0.33, rArco: 0.355, aAleta: 0.02, sAleta: 0.10,
  capo: [[-2.3, 0.6], [-2.1, 0.7], [-2.0, 0.745], [-1.85, 0.795], [-1.6, 0.852], [-1.3, 0.9], [-1.0, 0.932], [-0.7, 0.95], [-0.2, 0.962], [0.5, 0.977], [1.2, 0.995], [1.6, 1.0], [1.95, 1.0]],
  coronaCapo: [[-2, 0.045], [-1, 0.055], [0, 0.06], [2, 0.045]], kHombro: [[-2, 0.16], [-1.2, 0.15], [-0.6, 0.1], [1.3, 0.1], [1.9, 0.14]],
  morro: [[0.1, -1.94], [0.2, -2.03], [0.28, -2.074], [0.4, -2.086], [0.52, -2.088], [0.555, -2.082], [0.595, -2.058], [0.65, -2.052], [0.72, -2.025], [0.8, -1.96], [0.9, -1.85]], sMorro: 0.012, planoF: 0.11, kF: 0.28,
  zaga: [[0.1, 1.86], [0.2, 1.91], [0.3, 1.97], [0.42, 1.992], [0.54, 1.99], [0.62, 1.97], [0.68, 1.935], [0.78, 1.92], [0.9, 1.9], [1.0, 1.865], [1.1, 1.8]], planoR: 0.08, kR: 0.3,
  ancho: [[-2.1, 0.8], [-1.75, 0.845], [-1.275, 0.868], [-0.7, 0.862], [0, 0.864], [0.6, 0.867], [1.275, 0.872], [1.7, 0.855], [2.0, 0.82]],
  sec: [[0.1, -0.1], [0.2, -0.055], [0.3, -0.028], [0.42, -0.01], [0.55, 0], [0.7, 0.002], [0.85, -0.004], [1.0, -0.015]],
  nervio: { linea: [[-1.7, 0.735], [-1.0, 0.77], [0, 0.8], [1, 0.828], [1.8, 0.853]], a: 0.5, s: 0.008, z0: -1.75 },
  valle: { y: 0.4, p: -0.03, s: 0.1, a: 0.022, z0: -0.95, z1: 0.95 },
  domo: { z0: -2.0, z1: -0.95, x0: 0.44, x1: 0.6, s: 0.026, a: 0.012 },
  luna: { linea: [[0.9, -1.05], [1.0, -0.9], [1.2, -0.585], [1.395, -0.25]], plano: 0.12 },
  techo: [[-0.5, 1.375], [-0.25, 1.415], [0, 1.442], [0.3, 1.455], [0.7, 1.448], [1.1, 1.42], [1.5, 1.375], [1.8, 1.33]], coronaTecho: 0.055,
  luneta: { linea: [[0.95, 1.87], [1.1, 1.79], [1.25, 1.69], [1.38, 1.585]], plano: 0.09 },
  anchoCristal: [[-1.1, 0.74], [-0.7, 0.79], [0, 0.812], [0.6, 0.812], [1.2, 0.785], [1.7, 0.72]], yCint: 0.92, incl: 0.36, incl2: 0.32,
  kCanto: 0.17, kLuna: 0.07, kUnion: 0.05,
};
const NEGRO = 0x0b0b0c, PLAST = 0x1a1b1d;

// Arco de rueda en vista lateral, de la parte trasera-baja a la delantera-baja pasando por arriba
function arco(F, zc, yc, r, yb, n = 26, tol = 0.0008) {
  const a0 = -Math.asin(clamp((yc - yb) / r, -1, 1)), o = [];
  for (let k = 0; k <= n; k++) { const a = lerp(a0, PI - a0, k / n); o.push(F.S(zc + r * cos(a), yc + r * sin(a))); }
  return simplifica(o, tol);
}

function carroceriaJugador(P, N, G) { // P pintura, N negro/molduras, G cristal
  const F = new Forma(JUG), S = (z, y) => F.S(z, y), V = (x, y) => F.V(x, y), R = (x, y) => F.R(x, y), T = (x, z) => F.T(x, z), C = (...p) => trazo(F, p);
  const ycW = u => F.yc(clamp(u, -1.75, 1.7));
  const W = domW(F, { zF: -1.3, zR: 1.3, warp: ycW }), W0 = domW(F, { zF: -1.3, zR: 1.3 });
  // En la carta polar, el nervio lateral queda en v=0 para que la malla lo siga exactamente
  const t = []; for (let k = 0; k <= 40; k++) { const z = -2.0 + k * 0.1, zz = clamp(z, -1.8, 1.8), p = F.S(zz, F.yc(clamp(zz, -1.75, 1.7))); t.push([z, 0.85 * atan2(p[1] - 0.55, p[0])]); }
  const U = domU(F, { warp: curva(t, 0.03) }), U0 = domU(F, {});
  const cvW = [-0.6, -0.52, -0.46, -0.4, -0.34, -0.27, -0.19, -0.1, -0.04, -0.014, -0.004, 0.006, 0.03, 0.055, 0.075, 0.095, 0.115, 0.14, 0.2, 0.3, 0.4, 0.48, 0.54, 0.6];
  const cvU = [-0.5, -0.4, -0.3, -0.2, -0.1, -0.04, -0.014, -0.004, 0.006, 0.025, 0.045, 0.065, 0.085, 0.11, 0.15, 0.21, 0.27, 0.33, 0.38, 0.43, 0.48, 0.54, 0.6, 0.67, 0.75, 0.85, 0.95, 1.05];
  const ho = { gap: 0.0022, rb: 0.0028, fondo: N };

  // ── Puntos y líneas de corte (mitad derecha) ──
  const yB = 0.205, yF = 0.262; // borde inferior y remate de la estribera
  const aF = arco(F, -1.275, 0.33, 0.355, yB), aR = arco(F, 1.275, 0.33, 0.355, yB);
  // Frontal
  const c0 = T(0, -1.99), c1 = T(0.46, -1.945); const capoF = C(c0, T(0.22, -1.982), T(0.38, -1.962), c1);
  const fB = V(0.45, 0.642), fA = c1, fC = V(0.64, 0.622), fD = S(-1.8, 0.65), fE = S(-1.585, 0.768), fE2 = S(-1.645, 0.705);
  const faroInt = C(fA, V(0.452, 0.69), fB), faroInf = C(fB, fC, V(0.73, 0.626), fD, fE2), faroPos = C(fE2, fE);
  const c2 = T(0.755, -1.55); const faroSup = C(fA, T(0.58, -1.9), T(0.68, -1.78), fE);
  const pAl = S(-0.845, 0.898), capoL = C(fE, c2, T(0.775, -1.2), T(0.772, -1.02), pAl);
  const p0 = T(0, -1.035), capoT = C(p0, T(0.3, -1.025), T(0.58, -0.975), pAl);
  const pPF = S(-1.568, 0.53), lineaPF = C(fE2, S(-1.64, 0.6), pPF);
  // Luna y pilar A
  const l0 = [0, 0, 0].map((_, i) => V(0, 0.985)[i]), l1 = V(0.705, 0.972), l2 = V(0.53, 1.352), l3 = V(0, 1.378);
  const lunaB = C(l0, V(0.36, 0.982), l1), lunaL = C(l1, V(0.638, 1.14), l2), lunaT = C(l2, V(0.25, 1.373), l3);
  const l1b = S(-0.82, 0.935); // unión pilar A con aleta
  // Puertas y ventanas (DLO)
  const d0 = S(-0.84, yF), d1 = S(-0.785, 0.895), puertaF = C(d0, S(-0.865, 0.45), S(-0.85, 0.7), d1);
  const b0 = S(0.305, yF), b1 = S(0.295, 0.94), b2 = S(0.255, 1.355), pilarB = C(b0, S(0.31, 0.6), b1), pilarBs = C(b1, S(0.278, 1.15), b2);
  const v0 = S(-0.715, 0.944), v1 = S(0.295, 0.955), v2 = S(0.258, 1.322), v3 = S(-0.225, 1.304);
  const cintF = C(v0, S(-0.2, 0.949), v1), dloTF = C(v2, S(0.03, 1.32), v3), dloA = C(v3, S(-0.395, 1.19), S(-0.58, 1.05), v0);
  const w0 = v1, w1 = S(1.02, 0.978), w2 = S(1.2, 1.075), w3 = S(1.06, 1.232), w4 = S(0.7, 1.30);
  const cintR = C(w0, S(0.7, 0.965), w1), dloR = C(w1, S(1.15, 1.005), w2), dloR2 = C(w2, S(1.17, 1.15), w3), dloTR = C(w3, w4, v2);
  const mP = C(d1, S(-0.76, 0.945), S(-0.62, 1.065), S(-0.42, 1.215), S(-0.225, 1.335), S(0.0, 1.356), b2); // corte puerta delantera (marco)
  const r0 = S(0.835, yF), r1 = S(1.09, 0.8), r2 = S(1.255, 1.08), puertaR = C(r0, S(0.858, 0.35), S(0.905, 0.5), S(0.99, 0.64), S(1.06, 0.73), r1);
  const puertaR2 = C(r1, S(1.15, 0.91), S(1.25, 1.0), r2), mR = C(r2, S(1.21, 1.17), S(1.08, 1.27), S(0.7, 1.335), b2);
  // Techo
  const m1 = T(0.558, -0.1), m2 = T(0.535, 1.47), vierte = C(l2, m1, T(0.578, 0.3), T(0.575, 0.9), m2);
  // Zaga
  const h0 = T(0, 1.565), techoT = C(h0, T(0.3, 1.555), m2);
  const h2 = R(0.665, 1.03), h1b = R(0.6, 1.2), ladoH = C(m2, h1b, h2);
  const pA = R(0.672, 0.895), pB = R(0.668, 0.742), h3 = R(0.6, 0.662), h4 = R(0, 0.655);
  const ladoH2 = C(h2, pA), ladoH3 = C(pB, R(0.65, 0.69), h3), bajoH = C(h3, R(0.3, 0.656), h4), pilH = C(pA, pB);
  const pC = S(1.66, 0.862), pilT = C(pA, S(1.84, 0.895), S(1.74, 0.888), pC), pilB = C(pC, S(1.73, 0.79), S(1.82, 0.752), pB);
  const q0 = S(1.572, 0.525), paraT = C(q0, S(1.64, 0.6), S(1.76, 0.655), R(0.74, 0.665), h3);
  const g0 = R(0, 1.04), g1 = R(0.55, 1.032), g2 = R(0.505, 1.318), g3 = R(0, 1.335);
  const lunB = C(g0, R(0.3, 1.038), g1), lunL = C(g1, R(0.565, 1.1), R(0.53, 1.24), g2), lunT = C(g2, R(0.25, 1.33), g3);
  const cosH = costura(C(g1, h2)), eje = (a, b) => { const r = [a, b]; r.cos = true; return r; };

  // ── Paneles pintados ──
  P.mat(0xffffff, 0.5, 0, 0, 1);
  panel(P, U0, lazo(capoF, faroSup, capoL, capoT, eje(p0, c0)), { ...ho, cu: 0.075, cv: 0.055, prof: 0.02 });
  const placa = [V(0, 0.468), V(0.44, 0.468)];
  const pi0 = V(0, 0.64), pi1 = V(0.45, 0.637), parrSupB = C(pi0, V(0.25, 0.639), pi1);
  const gi0 = V(0, 0.522), gi1 = V(0.5, 0.514), gi2 = V(0.585, 0.43), gi3 = V(0.535, 0.262), gi4 = V(0, 0.255);
  const parrInf = [C(gi0, V(0.25, 0.521), gi1), C(gi1, V(0.555, 0.492), gi2), C(gi2, V(0.588, 0.35), gi3), C(gi3, V(0.25, 0.256), gi4)];
  const e1 = V(0.692, 0.47), e2 = V(0.772, 0.525), e3 = V(0.782, 0.325), e4 = V(0.665, 0.285), toma = [C(e1, e2), C(e2, V(0.785, 0.42), e3), C(e3, e4), C(e4, V(0.688, 0.38), e1)];
  const lb0 = V(0, 0.232), lbF = S(-1.61, 0.245), labioF = C(lb0, V(0.4, 0.232), V(0.72, 0.236), S(-1.78, 0.24), lbF);
  const iF = aF.findIndex(p => p[1] < 0.245 && p[2] < -1.275), iP = aF.findIndex(p => p[1] < 0.53 && p[2] < -1.275);
  const aFa = [pPF, ...aF.slice(iP, iF), lbF], aFb = [...aF.filter(p => p[1] > yF + 0.004 || p[2] < -1.275).slice(0, iP - aF.filter(p => p[1] <= yF + 0.004 && p[2] > -1.275).length), pPF];
  const fB2 = pi1; const union = C(fB, fB2);
  panel(P, W0, lazo(parrSupB, union, faroInf, lineaPF, aFa, labioF, eje(lb0, gi4), parrInf[3], parrInf[2], parrInf[1], parrInf[0], eje(gi0, pi0)), { ...ho, hue: [lazo(...toma)], cu: 0.06, cv: 0.045, prof: 0.02 });
  // Aleta delantera
  const eF = S(-1.275 + sqrt(0.355 ** 2 - (yF - 0.33) ** 2), yF), bajA = C(eF, d0);
  const aFc = [eF, ...aFb]; aFc.cos = false;
  const pilA0 = C(d1, l1b), pilA1 = C(l1b, pAl);
  panel(P, U, lazo(capoL, faroPos, lineaPF, aFc, bajA, puertaF, pilA0, pilA1), { ...ho, cu: 0.075, cv: cvU, prof: 0.02 });
  // Puertas
  panel(P, W, lazo(puertaF, mP, C(b2, v2), dloTF, dloA, cintF, pilarB, C(b0, S(-0.3, yF), d0)), { ...ho, cu: 0.1, cv: cvW, prof: 0.016 });
  panel(P, W, lazo(pilarB, cintR, dloR, dloR2, dloTR, C(v2, b2), mR, puertaR2, puertaR, C(r0, S(0.6, yF), b0)), { ...ho, cu: 0.1, cv: cvW, prof: 0.016 });
  // Costado trasero + montante de techo + pilar A
  const eR = S(1.275 - sqrt(0.355 ** 2 - (yF - 0.33) ** 2), yF), iQ = aR.findIndex(p => p[1] < 0.525 && p[2] > 1.275) < 0 ? 0 : 0;
  const aRt = aR.filter(p => !(p[2] < 1.275 && p[1] < yF + 0.004) && !(p[2] > 1.275 && p[1] < 0.53)).concat([eR]); aRt.unshift(q0);
  panel(P, U, lazo(vierte, ladoH, ladoH2, pilT, pilB, ladoH3, paraT, aRt, C(eR, r0), puertaR, puertaR2, mR, mP, pilA0, C(l1b, l1), lunaL), { ...ho, cu: 0.075, cv: cvU, prof: 0.02 });
  // Techo
  panel(P, U0, lazo(lunaT, vierte, techoT, eje(h0, l3)), { ...ho, cu: 0.08, cv: 0.06, prof: 0.016 });
  // Portón: marco de la luneta (polar) y parte baja (envolvente)
  panel(P, U0, lazo(techoT, ladoH, cosH, lunL, lunT, eje(g3, h0)), { ...ho, cu: 0.03, cv: 0.06, prof: 0.016 });
  panel(P, W0, lazo(lunB, cosH, ladoH2, pilH, ladoH3, bajoH, eje(h4, g0)), { ...ho, cu: 0.05, cv: 0.035, prof: 0.016 });
  // Paragolpes trasero
  const rb0 = R(0, 0.33), rb1 = S(1.62, 0.262), labR = C(rb0, R(0.42, 0.33), R(0.56, 0.3), R(0.7, 0.275), rb1), aRb = [rb1, ...aR.filter(p => p[2] > 1.275 && p[1] > 0.267 && p[1] < 0.52), q0];
  panel(P, W0, lazo(bajoH, paraT, aRb, labR, eje(rb0, h4)), { ...ho, cu: 0.05, cv: 0.04, prof: 0.02 });
  return { F, W, W0, U, U0, cvW, cvU, ho, S, V, R, T, C, eje, L: { capoT, pilA1, pilA0, lunaB, lunaL, lunaT, l0, l1, l1b, l3, p0, cintF, dloTF, dloA, pilarBs, cintR, dloR, dloR2, dloTR, v1, v2, lunB, lunL, lunT, g0, g3, pilT, pilB, pilH, pA, pB, pC, capoF, faroInt, faroInf, faroPos, faroSup, union, parrSupB, c0, pi0, parrInf, gi0, gi4, toma, labioF, lb0, lbF, labR, rb0, rb1, aF, aR, d0, b0, r0, eF, eR, vierte, yF, yB, mP, mR } };
}

// ───────────────────────────── 7. Primitivas de detalle ─────────────────────────────
// Superficie paramétrica fn(u,v)→[x,y,z] con normales numéricas. inv: invierte la cara
function rejilla(b, fn, nu, nv, inv = false, us = null, vs = null) {
  const id = [], h = 1e-3;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = us ? us[i] : i / nu, v = vs ? vs[j] : j / nv, p = fn(u, v), d = fn(u, min(v + h, 1)), e = fn(u, max(v - h, 0));
    let a = fn(min(u + h, 1), v), c = fn(max(u - h, 0), v);
    if (hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) < 1e-6) { const q = v < 0.5 ? v + 0.02 : v - 0.02; a = fn(min(u + h, 1), q); c = fn(max(u - h, 0), q); } // polo: se toma la tangente del anillo vecino
    const ux = a[0] - c[0], uy = a[1] - c[1], uz = a[2] - c[2], vx = d[0] - e[0], vy = d[1] - e[1], vz = d[2] - e[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = (hypot(nx, ny, nz) || 1) * (inv ? -1 : 1);
    id.push(b.v(p[0], p[1], p[2], nx / l, ny / l, nz / l, u, v));
  }
  const w = nv + 1;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * w + j; if (inv) { b.t(id[a], id[a + w + 1], id[a + w]); b.t(id[a], id[a + 1], id[a + w + 1]); } else { b.t(id[a], id[a + w], id[a + w + 1]); b.t(id[a], id[a + w + 1], id[a + 1]); } }
}
// Caja de cantos redondeados, con matriz opcional
function caja(b, x, y, z, w, h, d, r = 0.01, sg = 1, M = null) {
  const mk = b.marca(), H = [w / 2, h / 2, d / 2]; r = min(r, H[0], H[1], H[2]); if (r < 0.0025) r = 0;
  const ln = a => { if (!r) return [-a, a]; const o = []; for (let k = 0; k <= sg; k++) o.push(-a + r * (1 - cos(k / sg * PI / 2)) * 1); for (let k = sg; k >= 0; k--) o.push(a - r * (1 - cos(k / sg * PI / 2)) * 1); return o; };
  for (let e = 0; e < 3; e++) for (const s of [-1, 1]) {
    const e1 = (e + 1) % 3, e2 = (e + 2) % 3, A = ln(H[e1]), B = ln(H[e2]), id = [];
    for (const p of A) for (const q of B) {
      const P = [0, 0, 0]; P[e] = s * H[e]; P[e1] = p; P[e2] = q;
      const c = P.map((v, k) => clamp(v, -(H[k] - r), H[k] - r)); let n = P.map((v, k) => v - c[k]), l = hypot(...n) || 1; if (r < 1e-6) { n = [0, 0, 0]; n[e] = s; l = 1; }
      n = n.map(v => v / l); id.push(b.v(x + c[0] + n[0] * r, y + c[1] + n[1] * r, z + c[2] + n[2] * r, n[0], n[1], n[2]));
    }
    const m = B.length; for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = id[i * m + j], q = id[(i + 1) * m + j], c = id[(i + 1) * m + j + 1], d2 = id[i * m + j + 1]; if (s > 0) { b.t(a, q, c); b.t(a, c, d2); } else { b.t(a, c, q); b.t(a, d2, c); } }
  }
  if (M) b.transforma(mk, M);
}
// Sólido de revolución alrededor de X. perfil: [[x, r]...]; aristas vivas si el ángulo entre tramos supera 40°
function torno(b, perfil, sg = 24, o = {}) {
  const { a0 = 0, a1 = 2 * PI, c = [0, 0, 0], col = null } = o, n = perfil.length, N = [];
  for (let i = 0; i < n - 1; i++) { const dx = perfil[i + 1][0] - perfil[i][0], dr = perfil[i + 1][1] - perfil[i][1], l = hypot(dx, dr) || 1; N.push([-dr / l, dx / l]); }
  for (let i = 0; i < n - 1; i++) {
    const na = i && N[i - 1][0] * N[i][0] + N[i - 1][1] * N[i][1] > 0.77 ? [N[i - 1][0] + N[i][0], N[i - 1][1] + N[i][1]] : N[i], nb = i < n - 2 && N[i + 1][0] * N[i][0] + N[i + 1][1] * N[i][1] > 0.77 ? [N[i + 1][0] + N[i][0], N[i + 1][1] + N[i][1]] : N[i];
    const la = hypot(...na), lb = hypot(...nb), p = perfil[i], q = perfil[i + 1]; if (col) col(i); let ant = null;
    for (let k = 0; k <= sg; k++) {
      const a = lerp(a0, a1, k / sg), C = cos(a), S = sin(a);
      const v = [b.v(c[0] + p[0], c[1] + p[1] * C, c[2] + p[1] * S, na[0] / la, na[1] / la * C, na[1] / la * S), b.v(c[0] + q[0], c[1] + q[1] * C, c[2] + q[1] * S, nb[0] / lb, nb[1] / lb * C, nb[1] / lb * S)];
      if (ant) { if (p[1] > 1e-5) b.t(ant[0], v[0], v[1]); if (q[1] > 1e-5) b.t(ant[0], v[1], ant[1]); } ant = v;
    }
  }
}
// Tubo elíptico a lo largo de una polilínea suave. radio: número o fn(t)→[ra, rb]; arr: vector "arriba" aproximado
function tubo(b, pts, radio, sg = 8, o = {}) {
  const { arr = [0, 1, 0], pasos = 0, tapas = true, cierra = false } = o, cr = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), cierra, 'centripetal'), n = pasos || (pts.length - 1) * 5, R = typeof radio === 'function' ? radio : () => [radio, radio], id = [], up = new THREE.Vector3(...arr), c1 = new THREE.Vector3(), c2 = new THREE.Vector3(), P = new THREE.Vector3(), tg = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const t = i / n; cr.getPoint(t, P); cr.getTangent(t, tg); c1.crossVectors(tg, up).normalize(); c2.crossVectors(c1, tg).normalize(); const [ra, rb] = R(t), f = [];
    for (let k = 0; k <= sg; k++) { const a = k / sg * 2 * PI, C = cos(a), S = sin(a), nx = c1.x * C / ra + c2.x * S / rb, ny = c1.y * C / ra + c2.y * S / rb, nz = c1.z * C / ra + c2.z * S / rb, l = hypot(nx, ny, nz); f.push(b.v(P.x + c1.x * ra * C + c2.x * rb * S, P.y + c1.y * ra * C + c2.y * rb * S, P.z + c1.z * ra * C + c2.z * rb * S, nx / l, ny / l, nz / l)); }
    id.push(f);
    if (i) for (let k = 0; k < sg; k++) b.q(id[i - 1][k], id[i][k], id[i][k + 1], id[i - 1][k + 1]);
    if (tapas && !cierra && (i === 0 || i === n)) { const s = i ? 1 : -1, q = f.map(j => b.v(b.p[j * 3], b.p[j * 3 + 1], b.p[j * 3 + 2], tg.x * s, tg.y * s, tg.z * s)); for (let k = 1; k < sg - 1; k++) b.to(q[0], q[k], q[k + 1]); }
  }
}
// Moldura de sección trapezoidal pegada a la superficie a lo largo de un trazo
function moldura(b, F, L, ancho, alto, off = 0, lado = 0) {
  const N = [0, 0, 0], A = typeof ancho === 'function' ? ancho : () => ancho; let ant = null;
  L.forEach((p, i) => {
    const a = L[max(i - 1, 0)], c = L[min(i + 1, L.length - 1)], t = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = hypot(...t) || 1, w = A(i / (L.length - 1)); F.grad(p[0], p[1], p[2], N);
    const s = [(N[1] * t[2] - N[2] * t[1]) / l, (N[2] * t[0] - N[0] * t[2]) / l, (N[0] * t[1] - N[1] * t[0]) / l], k = min(alto * 0.6, w * 0.3);
    const f = [[-w / 2, 0, -1, 0], [-w / 2, alto - k, -1, 0], [-w / 2, alto - k, -0.6, 0.8], [-w / 2 + k, alto, 0, 1], [w / 2 - k, alto, 0, 1], [w / 2, alto - k, 0.6, 0.8], [w / 2, alto - k, 1, 0], [w / 2, 0, 1, 0]];
    const v = f.map(([x, h, ns, nn]) => { x += lado * w; return b.v(p[0] + s[0] * x + N[0] * (h + off), p[1] + s[1] * x + N[1] * (h + off), p[2] + s[2] * x + N[2] * (h + off), s[0] * ns + N[0] * nn, s[1] * ns + N[1] * nn, s[2] * ns + N[2] * nn); });
    if (ant) for (const k of ancho < 0.0125 ? [0, 3, 6] : [0, 2, 3, 4, 6]) b.q(ant[k], v[k], v[k + 1], ant[k + 1]); ant = v;
  });
}
// Paredes de un hueco: de la superficie (h0) hacia dentro (h1), mirando al interior del hueco. R = resultado de panel() con off
function paredes(b, R, off, h0, h1, sg = 1, iL = 0) { // sg=-1: miran hacia fuera del panel; iL: qué lazo
  const Q = R.lazos[iL], S = R.costuras[iL], n = Q.length;
  const lado = (p, q, N) => { const x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2], o = [N[2] * y - N[1] * z, N[0] * z - N[2] * x, N[1] * x - N[0] * y], l = (hypot(...o) || 1) * sg; return o.map(v => v / l); };
  for (let i = 0; i < n; i++) {
    if (S[i]) continue; const p = Q[i], q = Q[(i + 1) % n], a = Q[(i + n - 1) % n], c = Q[(i + 2) % n]; const m = lado(p, q, [p[3], p[4], p[5]]), ma = lado(a, p, [p[3], p[4], p[5]]), mc = lado(q, c, [q[3], q[4], q[5]]);
    const suave = (x, y) => { const d = x[0] * y[0] + x[1] * y[1] + x[2] * y[2]; if (d < 0.7) return x; const s = [x[0] + y[0], x[1] + y[1], x[2] + y[2]], l = hypot(...s); return s.map(v => v / l); }, n0 = suave(m, ma), n1 = suave(m, mc);
    const V = (P, h, nn) => b.v(P[0] + P[3] * (h - off), P[1] + P[4] * (h - off), P[2] + P[5] * (h - off), nn[0], nn[1], nn[2]);
    b.q(V(p, h0, n0), V(q, h0, n1), V(q, h1, n1), V(p, h1, n0));
  }
}
// Lazo desplazado hacia dentro una distancia g sobre la superficie (para lunas dentro de su marco, etc.)
function encoge(F, L, g) {
  let P = L.slice(); P.s = L.s; const n = P.length, N = [0, 0, 0]; let ax = 0, ay = 0, az = 0; const c = P.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n, a[2] + p[2] / n], [0, 0, 0]);
  P.forEach((p, i) => { const q = P[(i + 1) % n], a = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], b = [q[0] - c[0], q[1] - c[1], q[2] - c[2]]; ax += a[1] * b[2] - a[2] * b[1]; ay += a[2] * b[0] - a[0] * b[2]; az += a[0] * b[1] - a[1] * b[0]; });
  F.grad(...F.proy(c.slice()), N); const sg = ax * N[0] + ay * N[1] + az * N[2] > 0 ? 1 : -1;
  const eje = i => abs(P[i][0]) < 1e-5 && abs(P[(i + 1) % n][0]) < 1e-5, D = (a, q) => { const x = q[0] - a[0], y = q[1] - a[1], z = q[2] - a[2], l = hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  const o = P.map((p, i) => {
    const s1 = eje((i + n - 1) % n), s2 = eje(i); if (s1 && s2) return p; F.grad(p[0], p[1], p[2], N);
    const X = t => [(N[1] * t[2] - N[2] * t[1]) * sg, (N[2] * t[0] - N[0] * t[2]) * sg, (N[0] * t[1] - N[1] * t[0]) * sg], t1 = D(P[(i + n - 1) % n], p), t2 = D(p, P[(i + 1) % n]), i1 = X(t1), i2 = X(t2); let d, k;
    if (s1 || s2) { d = s2 ? t2 : t1.map(v => -v); const m = s2 ? i1 : i2; k = g / max(d[0] * m[0] + d[1] * m[1] + d[2] * m[2], 0.3); } else { d = [i1[0] + i2[0], i1[1] + i2[1], i1[2] + i2[2]]; k = g / max(1 + i1[0] * i2[0] + i1[1] * i2[1] + i1[2] * i2[2], 0.4); }
    const q = F.proy([p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k]); if (s1 || s2) q[0] = 0; return q;
  });
  o.s = P.map(() => false); return o;
}
// Recorta un lazo 3D por un plano coordenado (eje: 0,1,2)
function cortaLazo(L, eje, lim, signo) {
  const o = [], n = L.length; for (let i = 0, j = n - 1; i < n; j = i++) { const a = L[j], b = L[i], da = signo * (a[eje] - lim), db = signo * (b[eje] - lim); if (da * db < 0) { const t = da / (da - db); o.push(a.map((v, k) => lerp(v, b[k], t))); } if (db >= 0) o.push(b); } o.s = o.map(() => false); return o;
}
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// ───────────────────────────── 8. Material con rugosidad/metal/luz por vértice ─────────────────────────────
// Textura de grano (R: piel/plástico, G: tejido) para dar relieve fino al interior por proyección triplanar
let _grano = null;
function texturaGrano() {
  if (_grano) return _grano;
  const n = 256, d = new Uint8Array(n * n * 4), C = 26, P = []; let s = 12345; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < C * C; i++) P.push(r(), r());
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const gx = x / n * C, gy = y / n * C, ix = floor(gx), iy = floor(gy); let a = 9, b = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = (((iy + j + C) % C) * C + (ix + i + C) % C) * 2, q = hypot(ix + i + P[k] - gx, iy + j + P[k + 1] - gy); if (q < a) { b = a; a = q; } else if (q < b) b = q; }
    const u = x / n * 32, v = y / n * 32, tr = (floor(u) + floor(v)) % 2, w = tr ? sin((u % 1) * PI) : sin((v % 1) * PI), o = (y * n + x) * 4;
    d[o] = 255 * clamp((b - a) * 1.6, 0, 1); d[o + 1] = 255 * clamp(0.25 + 0.6 * w + 0.15 * r(), 0, 1); d[o + 3] = 255;
  }
  _grano = new THREE.DataTexture(d, n, n); _grano.wrapS = _grano.wrapT = THREE.RepeatWrapping; _grano.generateMipmaps = true; _grano.minFilter = THREE.LinearMipmapLinearFilter; _grano.magFilter = THREE.LinearFilter; _grano.anisotropy = 4; _grano.needsUpdate = true; return _grano;
}
// aMat.x selecciona el relieve en interiores: 0 liso, 1 plástico/piel, 2 tejido. aOcl = oclusión ambiental horneada.
function materialVertices({ transparente = false, interior = false, luces } = {}) {
  const m = transparente ? new THREE.MeshPhysicalMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.03, metalness: 0, specularIntensity: 1 }) : new THREE.MeshStandardMaterial({ vertexColors: true });
  m.userData.rebote = { value: 0.2 }; // luz rebotada dentro del habitáculo (baja de noche)
  m.onBeforeCompile = sh => {
    sh.uniforms.uLuz = { value: luces };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; varying vec3 vMat; uniform float uLuz[10];' + (interior ? '\nattribute float aOcl; varying vec2 vInt; varying vec3 vPo; varying vec3 vNo;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat=vec3(aMat.y,aMat.z,uLuz[int(aMat.w+.5)]);' + (interior ? 'vInt=vec2(aOcl,aMat.x); vPo=position; vNo=normal;' : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMat;' + (interior ? '\nuniform sampler2D uGrano; uniform float uRebote; varying vec2 vInt; varying vec3 vPo; varying vec3 vNo;' : ''))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vMat.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor.rgb*vMat.z;');
    if (interior) {
      sh.uniforms.uGrano = { value: texturaGrano() }; sh.uniforms.uRebote = m.userData.rebote;
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if(vInt.y>.5){ vec3 an=abs(vNo); an/=an.x+an.y+an.z; vec3 q=vPo*(vInt.y<1.5?11.:13.); vec2 t=texture2D(uGrano,q.zy).rg*an.x+texture2D(uGrano,q.xz).rg*an.y+texture2D(uGrano,q.xy).rg*an.z;
          float h=vInt.y<1.5?t.r:t.g; diffuseColor.rgb*=vInt.y<1.5?.88+.16*h:.7+.42*h;
          vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1); vec2 dh=vec2(dFdx(h),dFdy(h))*(vInt.y<1.5?.00045:.0006);
          vec3 gr=sign(dt)*(dh.x*r1+dh.y*r2); normal=normalize(abs(dt)*normal-gr); }`)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n#if NUM_DIR_LIGHTS>0\n{ float ds=smoothstep(-.01,.09,dot(nonPerturbedNormal,directionalLights[0].direction)); reflectedLight.directDiffuse*=ds; reflectedLight.directSpecular*=ds; }\n#endif\nreflectedLight.indirectDiffuse*=vInt.x; reflectedLight.indirectSpecular*=vInt.x*vInt.x; reflectedLight.indirectDiffuse+=diffuseColor.rgb*vInt.x*uRebote;');
    }
    // Cristal: el brillo especular no debe atenuarse con la opacidad → sube alfa donde hay reflejo
    if (transparente) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'float esp=clamp(max(max(totalSpecular.r,totalSpecular.g),totalSpecular.b)*1.2,0.,1.); float aa=diffuseColor.a+(1.-diffuseColor.a)*esp; outgoingLight=(totalDiffuse*diffuseColor.a+totalSpecular+totalEmissiveRadiance)/max(aa,.02); diffuseColor.a=aa;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'vehVert' + (transparente ? 'T' : interior ? 'I' : 'O');
  return m;
}

// ───────────────────────────── 9. Coche del jugador: detalles ─────────────────────────────
// Rueda derecha centrada en el origen, eje X, cara vista hacia +X. rN = radio del neumático
function ruedaJugador(b, rN) {
  const e = rN / 0.32, seg = 46;
  // Neumático: flanco abombado, hombro y dibujo con cuatro canales
  b.mat(0x0e0e0f, 0.92, 0);
  const P = [[-0.1, 0.232], [-0.106, 0.258], [-0.102, 0.292], [-0.09, 0.311], [-0.05, 0.32], [-0.049, 0.313], [-0.036, 0.313], [-0.035, 0.32], [-0.007, 0.32], [-0.006, 0.313], [0.006, 0.313], [0.007, 0.32], [0.035, 0.32], [0.036, 0.313], [0.049, 0.313], [0.05, 0.32], [0.078, 0.3185], [0.092, 0.31], [0.103, 0.29], [0.106, 0.26], [0.1005, 0.234], [0.088, 0.225]].map(p => [p[0], p[1] * e]);
  const mk = b.marca();
  torno(b, P, seg);
  // Tacos del hombro: mueve en dientes el anillo del hombro para romper la silueta lisa
  for (let k = mk[0]; k < b.nv; k++) { const y = b.p[k * 3 + 1], z = b.p[k * 3 + 2], r = hypot(y, z), x = abs(b.p[k * 3]); if (r > 0.306 * e && r < 0.319 * e && x > 0.07) { const i = round((atan2(z, y) + PI) / (2 * PI) * seg); if (i % 2) { const f = (r - 0.004) / r; b.p[k * 3 + 1] *= f; b.p[k * 3 + 2] *= f; } } }
  // Aro fino en el flanco (reborde de protección)
  b.mat(0x151516, 0.75); torno(b, [[0.1005, 0.2405], [0.1045, 0.2425], [0.1055, 0.2465]].map(p => [p[0] + 0.0015, p[1] * e]), 36);
  // Llanta: labio, barril y cubo
  const PLATA = 0xc9ccd0, GRAF = 0x26282b;
  b.mat(PLATA, 0.24, 0.92); torno(b, [[0.086, 0.2265], [0.0965, 0.2275], [0.097, 0.224], [0.092, 0.218], [0.083, 0.2155]], seg);
  b.mat(GRAF, 0.4, 0.8); torno(b, [[0.083, 0.2155], [0.045, 0.208], [-0.06, 0.2], [-0.1, 0.232]], 32);
  b.mat(0x0a0a0a, 0.9); torno(b, [[-0.03, 0.202], [-0.031, 0.06]], 24); // fondo oscuro tras el disco
  // Disco de freno ventilado
  b.mat(0x8d8f92, 0.35, 0.95); torno(b, [[0.014, 0.15], [0.028, 0.15], [0.0285, 0.078]], 32); b.mat(0x3a3b3d, 0.6, 0.6); torno(b, [[0.0285, 0.078], [0.05, 0.075], [0.052, 0.02]], 20);
  // Radios: cinco parejas en V, cara torneada y laterales grafito
  const radio = (a0, a1, w0, w1) => {
    const T = [0, 0.3, 0.65, 1], sec = T.map(t => {
      const r = lerp(0.036, 0.219, t), a = lerp(a0, a1, Math.pow(t, 0.85)), w = lerp(w0, w1, t), x = 0.074 + 0.014 * sin(t * 2.4) - 0.003 * t, prof = lerp(0.045, 0.03, t);
      const ca = cos(a), sa = sin(a), pt = (s, h) => [x - h, r * ca - s * sa, r * sa + s * ca]; return [pt(-w / 2, prof), pt(-w / 2, 0.006), pt(-w / 2 + 0.004, 0), pt(w / 2 - 0.004, 0), pt(w / 2, 0.006), pt(w / 2, prof), ca, sa];
    });
    for (let k = 0; k < 5; k++) {
      if (k === 2) b.mat(PLATA, 0.2, 0.95); else b.mat(GRAF, 0.35, 0.85);
      const nn = [[0, -1], [0.75, -0.66], [1, 0], [0.75, 0.66], [0, 1]][k]; let ant = null;
      for (const s of sec) { const n = [nn[0], -s[7] * nn[1], s[6] * nn[1]], v = [b.v(...s[k], ...n), b.v(...s[k + 1], ...n)]; if (ant) b.q(ant[0], v[0], v[1], ant[1]); ant = v; }
    }
  };
  for (let k = 0; k < 5; k++) { const a = k / 5 * 2 * PI; radio(a - 0.15, a - 0.25, 0.034, 0.027); radio(a + 0.15, a + 0.25, 0.034, 0.027); }
  b.mat(GRAF, 0.35, 0.8); torno(b, [[0.035, 0.06], [0.068, 0.056], [0.073, 0.046], [0.074, 0.032]], 24); b.mat(PLATA, 0.25, 0.9); torno(b, [[0.074, 0.032], [0.078, 0.029]], 24); b.mat(0x17181a, 0.3, 0.3); torno(b, [[0.078, 0.029], [0.0795, 0.0001]], 20);
  b.mat(0x6a6c70, 0.3, 0.9); for (let k = 0; k < 5; k++) { const a = (k + 0.5) / 5 * 2 * PI; torno(b, [[0.062, 0.0085], [0.071, 0.0075], [0.0715, 0.0001]], 6, { c: [0, 0.047 * cos(a), 0.047 * sin(a)] }); }
}
function pinza(b) { b.mat(0x55585c, 0.5, 0.6); for (const [a, h] of [[0.35, 0.05], [0.0, 0.058], [-0.35, 0.05]]) caja(b, 0, 0, 0, 0.055, h, 0.055, 0.008, 1, M4(0.022, 0.118 * sin(a), 0.118 * cos(a), -a, 0, 0)); }

// Asiento: respaldo con pétalos, banqueta y reposacabezas
function asiento(b, x, z0, tela, lateral, ancho = 0.5) {
  const sp = (c, p) => sign(c) * Math.pow(abs(c), p);
  const pieza = (cen, an, gr, pet) => rejilla(b, (u, v) => { // u: contorno, v: a lo largo
    const a = u * 2 * PI + 0.0001, t = 2 * v - 1, s = Math.pow(max(1 - Math.pow(abs(t), 8), 0), 0.34), [cy, cz, dy, dz] = cen(v), W = an(v) / 2 * (0.86 + 0.14 * s), G = gr(v) / 2 * max(s, 0.001);
    const cx = sp(cos(a), 0.55) * W * (s > 0 ? 1 : 0.9), q = sp(sin(a), 0.7) * G + (sin(a) > 0 ? pet * sstep(0.45, 0.85, abs(cx) / W) * s : 0) - (sin(a) > 0 ? 0.012 * exp(-cx * cx / 0.004) * s : 0);
    return [x + cx, cy + dy * q, cz + dz * q];
  }, 16, 8, false, null, [0, 0.02, 0.08, 0.25, 0.5, 0.75, 0.92, 0.98, 1]);
  b.mat(tela, 0.92);
  pieza(v => [lerp(0.47, 1.0, v), z0 + lerp(0.13, 0.32, v) + 0.03 * sin(v * 3.1), 0.33, -0.94], v => ancho * (1 - 0.16 * v), v => lerp(0.15, 0.09, v), 0.045);
  pieza(v => [0.44 + 0.03 * (1 - v), z0 + lerp(-0.34, 0.17, v), 0.995, 0.08], () => ancho, v => 0.15, 0.03);
  b.mat(lateral, 0.85); rejilla(b, (u, v) => { const a = u * 2 * PI, s = Math.pow(max(1 - Math.pow(abs(2 * v - 1), 4), 0), 0.4); return [x + (v - 0.5) * 0.25, 1.125 + sp(sin(a), 0.7) * 0.07 * s, z0 + 0.36 + sp(cos(a), 0.8) * 0.045 * s]; }, 12, 8, true);
  b.mat(0x9a9ca0, 0.3, 0.9); for (const s of [-1, 1]) tubo(b, [[x + s * 0.06, 0.98, z0 + 0.315], [x + s * 0.06, 1.09, z0 + 0.35]], 0.006, 6, { arr: [0, 0, 1], pasos: 1, tapas: false });
  b.mat(0x141416, 0.8); caja(b, x, 0.33, z0 - 0.08, ancho * 0.8, 0.1, 0.42, 0.02);
}

function lienzo(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); fn(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData = { x, w, h }; return t; }
export function texturaMatricula(txt = '1234 MUR') {
  return lienzo(512, 108, (x, w, h) => {
    x.fillStyle = '#f4f5f3'; x.fillRect(0, 0, w, h); x.strokeStyle = '#111'; x.lineWidth = 4; x.strokeRect(3, 3, w - 6, h - 6); x.fillStyle = '#1440a8'; x.fillRect(5, 5, 46, h - 10);
    x.fillStyle = '#ffd83a'; for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * PI; x.beginPath(); x.arc(28 + 14 * cos(a), 34 + 14 * sin(a), 2.4, 0, 7); x.fill(); }
    x.fillStyle = '#fff'; x.font = 'bold 30px Arial, Helvetica, sans-serif'; x.textAlign = 'center'; x.fillText('E', 28, 92);
    x.fillStyle = '#15161a'; x.font = 'bold 86px "DIN Alternate","Arial Narrow",Arial, Helvetica, sans-serif'; x.textBaseline = 'middle'; x.save(); x.translate(284, 58); x.scale(0.94, 1.02); x.fillText(txt, 0, 0); x.restore();
  });
}
function texturaCuadro() { // cara del cuadro de relojes: rpm a la izquierda, velocidad a la derecha
  return lienzo(1024, 427, (x, w, h) => {
    x.fillStyle = '#050607'; x.fillRect(0, 0, w, h);
    const reloj = (cx, cy, R, n, paso, sub, rojo, uds) => {
      const g = x.createRadialGradient(cx, cy, R * 0.3, cx, cy, R); g.addColorStop(0, '#12171c'); g.addColorStop(0.88, '#0a0d10'); g.addColorStop(1, '#2a3138'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); x.lineWidth = 5; x.strokeStyle = '#78838d'; x.stroke();
      const A = f => (135 + 270 * f) * PI / 180; if (rojo < 1) { x.strokeStyle = '#d92b20'; x.lineWidth = 9; x.beginPath(); x.arc(cx, cy, R * 0.93, A(rojo), A(1)); x.stroke(); }
      const N = n * sub; for (let k = 0; k <= N; k++) { const a = A(k / N), m = k % sub === 0; x.strokeStyle = k / N >= rojo ? '#ff5147' : '#f4f7f9'; x.lineWidth = m ? 8 : 3; x.beginPath(); x.moveTo(cx + cos(a) * R * 0.94, cy + sin(a) * R * 0.94); x.lineTo(cx + cos(a) * R * (m ? 0.8 : 0.87), cy + sin(a) * R * (m ? 0.8 : 0.87)); x.stroke(); if (m) { x.fillStyle = x.strokeStyle; x.font = `bold ${R * (n > 8 ? 0.142 : 0.2)}px Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(k / sub * paso, cx + cos(a) * R * 0.635, cy + sin(a) * R * 0.635); } }
      x.fillStyle = '#9fb0bc'; x.font = `${R * 0.115}px Arial`; x.fillText(uds, cx, cy + R * 0.42);
    };
    reloj(232, 213, 203, 7, 1, 4, 6 / 7, 'x1000/min'); reloj(792, 213, 203, 11, 20, 2, 9, 'km/h');
  });
}
function texturaPantalla() { // imagen inicial de la pantalla central (el juego dibuja encima su GPS)
  return lienzo(512, 320, (x, w, h) => {
    x.fillStyle = '#0f1a24'; x.fillRect(0, 0, w, h); x.lineCap = 'round'; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    x.fillStyle = '#17321f'; x.fillRect(60, 40, 120, 70); x.fillRect(330, 180, 120, 100); x.strokeStyle = '#1c4a6e'; x.lineWidth = 22; x.beginPath(); x.moveTo(-10, 220); x.bezierCurveTo(140, 170, 260, 280, 530, 130); x.stroke();
    x.strokeStyle = '#33424f'; for (let k = 0; k < 26; k++) { x.lineWidth = 2 + r() * 5; x.beginPath(); const v = r() < 0.5, p = r(); x.moveTo(v ? p * w : 0, v ? 0 : p * h); x.lineTo(v ? (p + (r() - 0.5) * 0.4) * w : w, v ? h : (p + (r() - 0.5) * 0.4) * h); x.stroke(); }
    x.strokeStyle = '#2f9bff'; x.lineWidth = 9; x.beginPath(); x.moveTo(250, 320); x.lineTo(252, 210); x.lineTo(330, 130); x.lineTo(350, 30); x.lineTo(420, 0); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(251, 196); x.lineTo(266, 232); x.lineTo(251, 223); x.lineTo(236, 232); x.fill();
    x.fillStyle = 'rgba(6,10,14,.88)'; x.fillRect(0, 0, w, 34); x.fillRect(0, 34, 56, h); x.fillStyle = '#e8eef2'; x.font = '20px Arial'; x.fillText('12:35', 440, 24); x.fillText('Murcia', 70, 24); for (let k = 0; k < 5; k++) { x.fillStyle = ['#3a86ff', '#4caf50', '#ff9f1c', '#9b5de5', '#e5383b'][k]; x.beginPath(); x.roundRect(12, 48 + k * 53, 32, 32, 8); x.fill(); }
  });
}

// Exterior: lunas, faros, parrillas, plásticos, retrovisores, limpias...
function exteriorJugador(X, P, N, G, H) {
  const { F, W, W0, U, U0, cvW, S, V, R, T, C, eje, L } = X, a3 = (p, n, k) => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k], nor = p => { const o = [0, 0, 0]; F.grad(p[0], p[1], p[2], o); return o; };
  // ── Lunas ──
  const vid = (al = 0.42) => G.mat(0x0b1311, 0.04, 0, 0, 0, al), brillo = () => N.mat(0x050506, 0.08);
  const parab = lazo(L.lunaB, L.lunaL, L.lunaT, eje(L.l3, L.l0)), parabI = encoge(F, parab, 0.014);
  brillo(); panel(N, U0, anillo(parab, parabI), { cu: 0.09, cv: 0.09, off: -0.003 }); panel(N, U0, anillo(parab, parabI), { cu: 0.2, cv: 0.2, off: -0.004, inv: true });
  vid(0.2); panel(G, U0, parabI, { cu: 0.08, cv: 0.08, off: -0.003 });
  const lunt = lazo(L.lunB, L.lunL, L.lunT, eje(L.g3, L.g0)), luntI = encoge(F, lunt, 0.03);
  brillo(); panel(N, W0, anillo(lunt, luntI), { cu: 0.09, cv: 0.08, off: -0.003 }); panel(N, W0, anillo(lunt, luntI), { cu: 0.3, cv: 0.2, off: -0.004, inv: true }); vid(0.62); panel(G, W0, luntI, { cu: 0.08, cv: 0.07, off: -0.003 });
  N.mat(0x3a1a10, 0.6); // resistencias térmicas de la luneta: casi invisibles, sólo un matiz
  // Ventanillas: marco negro brillante + cristal
  const dF = lazo(L.cintF, L.dloA, L.dloTF, L.pilarBs), dR = lazo(L.pilarBs, L.cintR, L.dloR, L.dloR2, L.dloTR);
  const dFi = cortaLazo(encoge(F, dF, 0.013), 2, 0.232, -1), dRi = encoge(F, dR, 0.013), dRa = cortaLazo(cortaLazo(dRi, 2, 0.335, 1), 2, 0.985, -1), dRb = cortaLazo(dRi, 2, 1.012, 1);
  for (const [M, hs] of [[dF, [dFi]], [dR, [dRa, dRb]]]) { brillo(); panel(N, W, M, { hue: hs, cu: 0.12, cv: 0.09, off: -0.003 }); N.mat(0x101011, 0.6); panel(N, W, M, { hue: hs, cu: 0.3, cv: 0.2, off: -0.006, inv: true }); }
  vid(0.4); panel(G, W, dFi, { cu: 0.1, cv: 0.08, off: -0.005 }); vid(0.62); panel(G, W, dRa, { cu: 0.1, cv: 0.08, off: -0.005 }); panel(G, W, dRb, { cu: 0.1, cv: 0.08, off: -0.005 });
  // Caras interiores del cristal (sólo en cámara interior)
  if (H) { const vi = al => H.mat(0x0c1916, 1, 0, 0, 0, al); vi(0.02); const k = H.nv; panel(H, U0, parabI, { cu: 0.12, cv: 0.02, off: -0.005, inv: true }); for (let i = k; i < H.nv; i++) H.a[i] = 0.02 + 0.34 * sstep(1.31, 1.38, H.p[i * 3 + 1]); vi(0.1); panel(H, W, dFi, { cu: 0.3, cv: 0.2, off: -0.007, inv: true }); vi(0.38); panel(H, W, dRa, { cu: 0.3, cv: 0.2, off: -0.007, inv: true }); panel(H, W, dRb, { cu: 0.3, cv: 0.2, off: -0.007, inv: true }); panel(H, W0, luntI, { cu: 0.3, cv: 0.2, off: -0.005, inv: true }); }
  N.mat(0x0c0c0d, 0.25); moldura(N, F, L.cintF, 0.017, 0.0085, -0.004); moldura(N, F, L.cintR, 0.017, 0.0085, -0.004);
  // Escurridor del techo
  N.mat(0x0b0b0c, 0.5); moldura(N, F, L.vierte, 0.011, 0.003, -0.002);
  // Vierteaguas negro bajo la luna
  N.mat(PLAST, 0.7); panel(N, U0, lazo(L.capoT, L.pilA1, C(L.l1b, L.l1), L.lunaB, eje(L.l0, L.p0)), { cu: 0.08, cv: 0.08, off: -0.008 });

  // ── Faros ──
  const faro = lazo(L.faroSup, L.faroPos, L.faroInf, L.faroInt);
  N.mat(0x08090a, 0.18, 0.3); let q = panel(N, W0, faro, { cu: 0.06, cv: 0.05, off: -0.05 }); N.mat(0x101113, 0.25, 0.4); paredes(N, q, -0.05, -0.002, -0.05);
  G.mat(0xdfe8ee, 0.03, 0, 0, 0, 0.1); panel(G, W0, faro, { cu: 0.05, cv: 0.04, gap: 0.0016, rb: 0.002, prof: 0.006 });
  const mod = (x, y, r, hondo) => { // proyector LED: aro cromado y lente
    const p = V(x, y), M = M4(p[0], p[1], p[2] + hondo, 0, PI / 2 - 0.12, 0); let mk = N.marca();
    N.mat(0x8f959b, 0.15, 0.95); torno(N, [[-0.02, r * 1.02], [0.012, r * 1.22], [0.016, r * 1.2], [0.012, r * 1.02], [-0.01, r]], 20); N.transforma(mk, M);
    mk = N.marca(); N.mat(0xe9f1ff, 0.05, 0.1, LUZ.FARO); torno(N, [0, 1, 2, 3, 4].map(k => [-0.012 + r * 0.55 * sin(k / 4 * PI / 2), r * cos(k / 4 * PI / 2) + 1e-6]), 20); N.transforma(mk, M);
  };
  mod(0.53, 0.676, 0.024, 0.034); mod(0.618, 0.674, 0.024, 0.036);
  // Luz diurna en L siguiendo el borde inferior y el interior; el extremo hace de intermitente
  const infD = C(V(0.468, 0.7), V(0.464, 0.672), V(0.474, 0.654), V(0.56, 0.641), V(0.65, 0.636), S(-1.86, 0.65), S(-1.8, 0.664));
  N.mat(0xf3f8ff, 0.2, 0, LUZ.DIURNA); moldura(N, F, infD, 0.011, 0.012, -0.03);
  const interD = C(S(-1.79, 0.667), S(-1.73, 0.69), S(-1.675, 0.725), S(-1.635, 0.752)); N.mat(0xff8a14, 0.25, 0, LUZ.DER); moldura(N, F, interD, 0.02, 0.014, -0.03);
  N.mat(0xb9bec4, 0.2, 0.9); moldura(N, F, C(V(0.5, 0.703), V(0.62, 0.704), S(-1.86, 0.722), S(-1.72, 0.752)), 0.006, 0.02, -0.045);

  // ── Parrillas ──
  const parrS = lazo(L.capoF, L.faroInt, L.union, L.parrSupB, eje(L.pi0, L.c0));
  N.mat(0x060607, 0.3); q = panel(N, W0, parrS, { cu: 0.08, cv: 0.05, off: -0.03 }); paredes(N, q, -0.03, -0.001, -0.03);
  N.mat(0x0d0d0e, 0.22, 0.2); for (const y of [0.664, 0.684, 0.704]) moldura(N, F, C(V(0, y), V(0.24, y), V(0.445, y)), 0.007, 0.018, -0.028);
  N.mat(0xc8ccd0, 0.14, 0.97); moldura(N, F, C(V(0, 0.6475), V(0.25, 0.647), V(0.446, 0.6465)), 0.008, 0.006, -0.004);
  const parrI = lazo(...L.parrInf, eje(L.gi4, L.gi0));
  N.mat(0x050505, 0.6); q = panel(N, W0, parrI, { cu: 0.1, cv: 0.08, off: -0.06 }); N.mat(0x0a0a0b, 0.45); paredes(N, q, -0.06, -0.004, -0.06);
  N.mat(0x131415, 0.35, 0.2); for (let k = 0; k < 6; k++) { const y = 0.292 + k * 0.038, w = [0.54, 0.558, 0.572, 0.577, 0.567, 0.54][k]; moldura(N, F, C(V(0, y), V(w * 0.5, y), V(w, y)), 0.008, 0.03, -0.05); }
  for (let k = 0; k < 6; k++) { const x = 0.045 + k * 0.09; moldura(N, F, C(V(x, 0.264), V(x, 0.38), V(x, 0.51)), 0.006, 0.02, -0.052); }
  const tom = lazo(...L.toma); N.mat(0x08080a, 0.35); q = panel(N, W0, tom, { cu: 0.1, cv: 0.08, off: -0.035 }); paredes(N, q, -0.035, -0.002, -0.035);
  N.mat(0x17181a, 0.3, 0.3); for (const y of [0.32, 0.35, 0.38]) moldura(N, F, C(V(0.69, y), V(0.73, y + 0.004), V(0.775, y + 0.012)), 0.008, 0.018, -0.03);
  { const p = V(0.738, 0.448), M = M4(p[0] - 0.012, p[1], p[2] + 0.018, 0, PI / 2 - 0.6, 0); let mk = N.marca(); N.mat(0x90959a, 0.2, 0.9); torno(N, [[-0.01, 0.026], [0.012, 0.0285], [0.012, 0.024], [0, 0.022]], 18); N.mat(0xe4edf5, 0.08, 0.2, LUZ.FARO); torno(N, [[0.001, 0.0225], [0.006, 0.013], [0.007, 0.0001]], 18); N.transforma(mk, M); }

  // ── Plásticos inferiores ──
  N.mat(PLAST, 0.62); const b0 = V(0, 0.17), bF = S(-1.625, 0.2);
  panel(N, W0, lazo(L.labioF, C(L.lbF, bF), C(bF, S(-1.78, 0.185), V(0.7, 0.172), V(0.4, 0.17), b0), eje(b0, L.lb0)), { cu: 0.1, cv: 0.03, gap: 0.001, rb: 0.004, prof: 0.03 });
  const z0 = L.eF[2], z1 = L.eR[2], sA = S(z0 - 0.008, 0.19), sB = S(z1 + 0.008, 0.19);
  panel(N, W0, lazo(C(L.eF, L.d0, S(0, L.yF), L.r0, L.eR), C(L.eR, sB), C(sB, S(0, 0.185), sA), C(sA, L.eF)), { cu: 0.15, cv: 0.03, gap: 0.001, rb: 0.004, prof: 0.03 });
  const d0 = R(0, 0.2), dF1 = S(1.632, 0.21); panel(N, W0, lazo(L.labR, C(L.rb1, dF1), C(dF1, S(1.8, 0.2), R(0.6, 0.2), d0), eje(d0, L.rb0)), { cu: 0.1, cv: 0.035, gap: 0.001, rb: 0.004, prof: 0.03 });
  for (const x of [0.12, 0.3]) moldura(N, F, C(R(x, 0.205), R(x, 0.26), R(x * 0.98, 0.318)), 0.008, 0.022, 0);
  // Pasos de rueda y bajos
  N.mat(0x0a0a0b, 0.95);
  for (const zc of F.e.ejes) { const mk = N.marca(); torno(N, [[0.84, 0.368], [0.56, 0.368], [0.555, 0.02]], 22, { a0: -PI * 0.68, a1: PI * 0.68 }); N.transforma(mk, M4(0, 0.33, zc)); }
  const mkB = N.marca(); caja(N, 0.29, 0.225, 0, 0.58, 0.07, 3.72, 0.01); caja(N, 0.7, 0.225, 0, 0.24, 0.07, 1.78, 0.01);
  // Labio del arco: reborde interior de chapa
  P.mat(0xffffff, 0.5, 0, 0, 1);

  // ── Pilotos traseros ──
  const pil = lazo(L.pilT, L.pilB, L.pilH); N.mat(0x1a0506, 0.3); q = panel(N, W0, pil, { cu: 0.08, cv: 0.06, off: -0.035 }); paredes(N, q, -0.035, -0.002, -0.035);
  G.mat(0x7a0508, 0.05, 0, 0, 0, 0.42); panel(G, W0, pil, { cu: 0.05, cv: 0.04, gap: 0.0016, rb: 0.002, prof: 0.005 });
  N.mat(0xd01018, 0.25, 0, LUZ.PILOTO); moldura(N, F, C(R(0.684, 0.868), S(1.845, 0.87), S(1.76, 0.866), S(1.70, 0.86)), 0.016, 0.014, -0.028);
  N.mat(0x8c0a10, 0.3, 0, LUZ.PILOTO); moldura(N, F, C(R(0.69, 0.815), S(1.845, 0.818), S(1.775, 0.82), S(1.72, 0.83)), 0.1, 0.004, -0.036); // fondo rojo del piloto
  N.mat(0xc00c14, 0.25, 0, LUZ.FRENO); moldura(N, F, C(R(0.684, 0.838), S(1.845, 0.84), S(1.77, 0.838)), 0.024, 0.012, -0.03);
  N.mat(0xe87a10, 0.25, 0, LUZ.DER); moldura(N, F, C(R(0.684, 0.803), S(1.845, 0.803), S(1.78, 0.806)), 0.022, 0.012, -0.03);
  N.mat(0xd8dcde, 0.2, 0.1, LUZ.ATRAS); moldura(N, F, C(R(0.684, 0.773), S(1.85, 0.772)), 0.02, 0.012, -0.03);
  // Franja y placa en el portón
  G.mat(0x7a0508, 0.05, 0, 0, 0, 0.5); const fr = lazo(C(R(0, 0.868), R(0.4, 0.868), R(0.655, 0.878)), C(R(0.655, 0.878), R(0.653, 0.842)), C(R(0.653, 0.842), R(0.4, 0.836), R(0, 0.836)), eje(R(0, 0.836), R(0, 0.868)));
  panel(G, W0, fr, { cu: 0.08, cv: 0.05, off: 0.0075, rb: 0.002, prof: 0.009 }); N.mat(0x250608, 0.35); panel(N, W0, fr, { cu: 0.08, cv: 0.05, off: 0.001 });
  N.mat(0xd01018, 0.3, 0, LUZ.PILOTO); moldura(N, F, C(R(0, 0.852), R(0.4, 0.852), R(0.645, 0.86)), 0.007, 0.003, 0.001);
  // Hueco de matrícula en el paragolpes trasero y luces antiniebla/catadióptricos
  N.mat(0xa00c12, 0.2, 0.1, LUZ.PILOTO); moldura(N, F, C(R(0.6, 0.385), R(0.66, 0.388), R(0.72, 0.392)), 0.026, 0.004, 0.001);
  // Tirador del portón y escape
  N.mat(PLAST, 0.5); moldura(N, F, C(R(0, 0.706), R(0.1, 0.706), R(0.19, 0.706)), 0.022, 0.006, 0);

  // ── Tiradores de puerta (en color de carrocería) ──
  for (const [z, y] of [[0.155, 0.852], [0.93, 0.878]]) {
    const pt = (dz, k) => { const p = S(z + dz, y), n = nor(p); return a3(p, n, k); };
    P.mat(0xffffff, 0.5, 0, 0, 1); tubo(P, [pt(-0.1, 0.0), pt(-0.085, 0.022), pt(-0.03, 0.03), pt(0.04, 0.03), pt(0.09, 0.02), pt(0.1, 0.0)], t => [0.0065, 0.0115 * (1 - 0.35 * abs(2 * t - 1) ** 3)], 8, { arr: [0, 1, 0.0], pasos: 14 });
    N.mat(0x0a0a0b, 0.5); const c = []; for (let k = 0; k < 18; k++) { const a = k / 18 * 2 * PI; c.push(S(z - 0.005 + 0.07 * cos(a), y - 0.002 + 0.019 * sin(a))); } c.s = c.map(() => false); panel(N, W0, c, { cu: 0.1, cv: 0.05, off: 0.0012 });
  }
  // ── Retrovisor ──
  { const mk = [P.marca(), N.marca()], sp = (c, p) => sign(c) * Math.pow(abs(c), p), w = 0.108, h = 0.068, d = 0.1;
    const cas = (u, v) => { const a = u * 2 * PI, t = v * PI / 2, r = Math.pow(sin(t), 0.75), x = sp(cos(a), 0.72) * w * r, y = sp(sin(a), 0.72) * h * r * (1 - 0.12 * cos(a)); return [x, y - 0.012 * cos(t), -d * cos(t) + 0.02 * (x / w)]; };
    P.mat(0xffffff, 0.5, 0, 0, 1); rejilla(P, cas, 24, 7);
    N.mat(0x0b0b0c, 0.45); rejilla(N, (u, v) => { const p = cas(u, 1), k = 1 - 0.09 * v; return [p[0] * k, p[1] * k, p[2] + (v < 0.5 ? 0.004 : -0.012 * (v - 0.5) * 2)]; }, 24, 2, false, null, [0, 0.5, 1]);
    N.mat(0x050506, 0.6); rejilla(N, (u, v) => { const p = cas(u, 1), k = 0.915 * v; return [p[0] * k, p[1] * k, p[2] * v - 0.012]; }, 20, 1, false, null, [0.0001, 1]);
    X.contornoEspejo = []; for (let k = 0; k < 28; k++) { const p = cas(k / 28, 1); X.contornoEspejo.push([p[0] * 0.9, p[1] * 0.9]); }
    N.mat(0xff8a14, 0.3, 0, LUZ.DER); tubo(N, [cas(0.99, 0.55), cas(0.0, 0.72), cas(0.01, 0.92)].map(p => [p[0] + 0.002, p[1], p[2]]), 0.0045, 6, { pasos: 4 });
    P.transforma(mk[0], M4(0.945, 0.995, -0.63, 0.02, 0.1, 0)); N.transforma(mk[1], M4(0.945, 0.995, -0.63, 0.02, 0.1, 0));
    N.mat(0x0d0d0e, 0.4); tubo(N, [[0.785, 0.935, -0.66], [0.815, 0.944, -0.66], [0.852, 0.957, -0.655]], t => [lerp(0.04, 0.016, t), lerp(0.02, 0.01, t)], 10, { pasos: 6, tapas: false }); }
  return { finMitad() { // piezas asimétricas, tras hacer el espejo
    const seg = (pts, k, r, o) => tubo(N, pts.map(p => a3(p, nor(p), k)), r, 6, o);
    N.mat(0x0c0c0d, 0.55);
    this.limpias = [[-0.5, 0.56], [0.09, 0.5]].map(([xp, l]) => { // limpiaparabrisas: brazo y escobilla en su propia malla, para que barran (girando sobre la normal del cristal en el eje)
      const B = new Buf(), sg = (pts, k, r, o) => tubo(B, pts.map(p => a3(p, nor(p), k)), r, 6, o), x0 = xp + 0.05, x1 = xp + 0.05 + l, xm = (x0 + x1) / 2, p = V(xp, 0.968); B.mat(0x0c0c0d, 0.55);
      sg([V(xp, 0.972), V(lerp(xp, xm, 0.5), 0.982), V(xm, 0.994)], 0.017, t => [0.009 - 0.003 * t, 0.005], { pasos: 6 }); sg([V(x0, 0.994), V(xm, 0.996), V(x1, 0.993)], 0.008, t => [0.007, 0.007], { pasos: 8 }); const mk = B.marca(); torno(B, [[0, 0.016], [0.018, 0.013], [0.02, 0.0001]], 12); B.transforma(mk, M4(p[0], p[1], p[2], 0, 0, PI / 2 - 0.2)); return { B, p, n: nor(p), r0: 0.05, r1: 0.05 + l }; });
    seg([R(0, 1.05), R(-0.12, 1.058), R(-0.27, 1.062)], 0.014, t => [0.009, 0.007], { pasos: 6 }); { const p = R(0, 1.05), mk = N.marca(); torno(N, [[0, 0.022], [0.022, 0.017], [0.024, 0.0001]], 14); N.transforma(mk, M4(p[0], p[1], p[2], 0, -PI / 2, 0.3)); }
    { const p = T(0, 1.4); N.mat(0x0d0d0e, 0.4); tubo(N, [[0, p[1] - 0.004, 1.42], [0, p[1] + 0.012, 1.4]], t => [0.014 - 0.007 * t, 0.024 - 0.014 * t], 8, { arr: [0, 0, 1], pasos: 2 }); tubo(N, [[0, p[1] + 0.008, 1.402], [0, p[1] + 0.2, 1.52]], t => [0.0028 - 0.001 * t, 0.0028 - 0.001 * t], 5, { arr: [0, 0, 1], pasos: 2 }); }
    // Alerón con tercera luz de freno
    P.mat(0xffffff, 0.5, 0, 0, 1); const al = (u, v) => { const x = lerp(-0.545, 0.545, u), q = abs(x) / 0.545, e = Math.pow(q, 5), yb = 1.383 - 0.05 * (x / 0.6) ** 2, z0 = 1.44, z1 = 1.655 - 0.075 * q * q - 0.05 * e; const t = v * 2; // v: 0 arriba-delante → 1 borde → 2 abajo-delante
      const s = t < 1 ? t : 2 - t, z = lerp(z0, z1, s), ysup = yb + 0.0065 - 0.004 * (1 - s) - 0.012 * s * s - 0.02 * e * s, gr = 0.022 * (1 - 0.6 * e) * (0.4 + 0.6 * s) * (1 - Math.pow(s, 12)) + 0.002; return [x, t < 1 ? ysup : ysup - gr, z]; };
    rejilla(P, al, 26, 14, false, null, [0, 0.12, 0.25, 0.36, 0.44, 0.48, 0.495, 0.505, 0.52, 0.56, 0.64, 0.75, 0.86, 0.95, 1]);
    N.mat(0xb80a10, 0.25, 0.1, LUZ.FRENO); caja(N, 0, 1.3675, 1.646, 0.3, 0.012, 0.012, 0.003);
    // Tapa de combustible (derecha), escape y soporte de matrículas
    N.mat(0x0a0a0b, 0.6); const c = []; for (let k = 0; k <= 28; k++) { const a = k / 28 * 2 * PI, sq = (v, p) => sign(v) * Math.pow(abs(v), p); c.push(S(1.42 + 0.072 * sq(cos(a), 0.6), 0.775 + 0.072 * sq(sin(a), 0.6))); } moldura(N, F, c, 0.004, 0.0012, -0.0004);
    { const mk = N.marca(); N.mat(0x9da1a5, 0.22, 0.95); torno(N, [[-0.12, 0.03], [0.03, 0.03], [0.033, 0.028], [0.03, 0.026], [-0.08, 0.026]], 20); N.mat(0x050505, 0.95); torno(N, [[-0.07, 0.026], [-0.071, 0.0001]], 16); N.transforma(mk, M4(0.44, 0.235, 1.94, 0, -PI / 2, 0, 1, 0.85, 1.35)); }
    N.mat(0x0a0a0b, 0.5); const pf = V(0, 0.47), pr = R(0, 0.5); caja(N, 0, 0.482, pf[2] - 0.004, 0.535, 0.125, 0.018, 0.004); caja(N, 0, 0.505, pr[2] + 0.002, 0.535, 0.125, 0.016, 0.004);
    N.mat(0xe8ecef, 0.3, 0, LUZ.PILOTO);
  }, placas: [[0, 0.482, V(0, 0.47)[2] - 0.0136, PI], [0, 0.505, R(0, 0.5)[2] + 0.0106, 0]] };
}
// Corona entre dos lazos que apoyan ambos en el eje x=0 (parabrisas, luneta): un único contorno en C
function anillo(fuera, dentro) {
  const abre = L => { const n = L.length, i = L.findIndex((p, k) => abs(p[0]) < 1e-5 && abs(L[(k + n - 1) % n][0]) < 1e-5); return [...L.slice(i), ...L.slice(0, i)]; };
  const r = [...abre(fuera), ...abre(dentro).reverse()]; r.s = r.map(() => false); return r;
}

// ───────────────────────────── 10. Habitáculo del coche del jugador (se juega en primera persona) ─────────────────────────────
// Posiciones clave del puesto de conducción (volante a la izquierda)
const PUESTO = { x: -0.36, volante: [0.835, -0.28], incl: -0.436, rAro: 0.183, cuadro: [0.78, -0.632], ojo: [1.2, 0.2], codoI: [-0.67, 0.72, 0.15], codoD: [-0.035, 0.72, 0.15], pantalla: [0.012, 0.937, -0.512] };
const PIEL = 0xc99b7e;
// Oclusión ambiental: fracción de hemisferio que ve calle por las lunas, tapada por salpicadero, asientos y consola.
function horneaOclusion(b) {
  const cu = [ // lunas como cuadriláteros [p, u, v, estrechamiento] con normal hacia fuera
    { o: [-0.66, 0.965, -0.86], u: [1.32, 0, 0], v: [0, 0.4, 0.66], k: 0.14 }, { o: [-0.52, 1.04, 1.8], u: [1.04, 0, 0], v: [0, 0.29, -0.2], k: 0.05 },
    { o: [0.79, 0.95, -0.72], u: [0, 0, 1.85], v: [-0.17, 0.36, 0.0], k: 0.0, a: 0.55 }, { o: [-0.79, 0.95, -0.72], u: [0, 0, 1.85], v: [0.17, 0.36, 0.0], k: 0.0, a: 0.55 }];
  for (const c of cu) { const { u, v } = c; c.n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; c.uu = u[0] ** 2 + u[1] ** 2 + u[2] ** 2; c.vv = v[0] ** 2 + v[1] ** 2 + v[2] ** 2; }
  const x = PUESTO.x, ca = [[-0.7, 0.3, -1.0, 0.7, 0.87, -0.6], [x - 0.17, 0.85, -0.7, x + 0.17, 0.915, -0.56], [-0.09, 0.3, -0.6, 0.09, 0.5, 0.2]];
  for (const xs of [x, -x]) ca.push([xs - 0.22, 0.3, -0.12, xs + 0.22, 0.45, 0.4], [xs - 0.2, 0.45, 0.38, xs + 0.2, 0.98, 0.48], [xs - 0.1, 1.08, 0.5, xs + 0.1, 1.17, 0.57]); ca.push([-0.65, 0.3, 0.75, 0.65, 0.45, 1.3], [-0.65, 0.3, 1.2, 0.65, 0.9, 1.35]);
  const D = [], nD = 56; for (let i = 0; i < nD; i++) { const y = 1 - (i + 0.5) * 2 / nD, r = sqrt(1 - y * y), a = i * 2.39996; D.push([r * cos(a), y, r * sin(a)]); }
  const n = b.nv, o = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const nx = b.n[i * 3], ny = b.n[i * 3 + 1], nz = b.n[i * 3 + 2], px = b.p[i * 3] + nx * 0.025, py = b.p[i * 3 + 1] + ny * 0.025, pz = b.p[i * 3 + 2] + nz * 0.025; let s = 0, w = 0;
    for (const d of D) {
      const c = nx * d[0] + ny * d[1] + nz * d[2]; if (c <= 0.02) continue; w += c; let ve = 0;
      for (const q of cu) { const dn = d[0] * q.n[0] + d[1] * q.n[1] + d[2] * q.n[2]; if (abs(dn) < 1e-6) continue; const ax = q.o[0] - px, ay = q.o[1] - py, az = q.o[2] - pz, t = (ax * q.n[0] + ay * q.n[1] + az * q.n[2]) / dn; if (t < 0) continue; const X = d[0] * t - ax, Y = d[1] * t - ay, Z = d[2] * t - az, u = (X * q.u[0] + Y * q.u[1] + Z * q.u[2]) / q.uu, v = (X * q.v[0] + Y * q.v[1] + Z * q.v[2]) / q.vv; if (v < 0 || v > 1 || u < q.k * v || u > 1 - q.k * v) continue; ve = q.a || 0.9; break; }
      if (!ve) continue;
      for (const k of ca) { let t0 = 0, t1 = 9; for (let e = 0; e < 3; e++) { const pe = e ? e === 1 ? py : pz : px, iv = 1 / (d[e] || 1e-9), a = (k[e] - pe) * iv, c2 = (k[e + 3] - pe) * iv; t0 = max(t0, min(a, c2)); t1 = min(t1, max(a, c2)); } if (t0 < t1 && t0 > 0) { ve = 0; break; } }
      s += c * ve;
    }
    o[i] = 0.22 + 0.78 * Math.pow(w ? s / w : 0, 0.62); // el suelo de 0,22 hace de luz rebotada
  }
  return o;
}

function interiorJugador(X, N) { // todo en un Buf con material por vértice; el primer campo del material elige el relieve (1 plástico/piel, 2 tejido)
  const { F, U0, S, C, eje, L } = X, dx = PUESTO.x;
  const NEG = 0x292a2d, GRIS = 0x3c3e43, TELA = 0x5b5f67, CLARO = 0xbcbab4, SAT = 0x8d9299, m = (h, r, me = 0, l = 0, g = 1) => N.mat(h, r, me, l, g), liso = (h, r, me = 0, l = 0) => N.mat(h, r, me, l, 0);
  // ── Mitad derecha (se refleja): techo, pilares y puertas ──
  let mk = N.marca();
  m(CLARO, 0.95, 0, 0, 2);
  const lb = L.lunB[L.lunB.length - 1][0] > 0.3 ? L.lunB[L.lunB.length - 1] : L.lunB[0], cinA = C(L.l1, L.l1b, S(-0.7, 0.925), S(0, 0.93), S(1.1, 0.955), S(1.45, 0.99), lb);
  const dlo = lazo(L.cintF, L.cintR, L.dloR, L.dloR2, L.dloTR, L.dloTF, L.dloA);
  { const q = panel(N, U0, lazo(L.lunaT, L.lunaL, cinA, L.lunL, L.lunT, eje(L.g3, L.l3)), { hue: [dlo], cu: 0.13, cv: 0.075, off: -0.022, inv: true }); m(0x3a3a39, 0.9); paredes(N, q, -0.022, -0.001, -0.022, -1, 0); paredes(N, q, -0.022, -0.001, -0.022, -1, 1); }
  m(CLARO, 0.85); panel(N, U0, lazo(C(S(0.225, 0.93), S(0.21, 1.15), S(0.19, 1.345)), C(S(0.19, 1.345), S(0.33, 1.345)), C(S(0.33, 1.345), S(0.345, 1.15), S(0.36, 0.93)), C(S(0.36, 0.93), S(0.225, 0.93))), { cu: 0.06, cv: 0.08, off: -0.026, inv: true });
  // Cinturón: anclaje, cinta y hebilla
  liso(0x15161a, 0.8); { const p = S(0.27, 1.27); caja(N, p[0] - 0.04, 1.25, 0.27, 0.03, 0.07, 0.035, 0.01); tubo(N, [[p[0] - 0.05, 1.24, 0.275], [0.68, 1.0, 0.31], [0.685, 0.6, 0.34], [0.68, 0.36, 0.36]], () => [0.023, 0.0012], 6, { arr: [-1, 0, 0], pasos: 8, tapas: false }); }
  // Puertas: perfil vertical (altura, retranqueo respecto a la chapa) por bandas de material; el apoyabrazos sale hacia dentro
  const cacheX = new Map(), fx = (z, y) => { const k = round(z * 1e4) * 1e5 + round(y * 1e4); let v = cacheX.get(k); if (v === undefined) cacheX.set(k, v = F.S(z, y)[0]); return v; };
  const puerta = (z0, z1, ap0, ap1) => {
    const A = z => sstep(ap0 - 0.05, ap0 + 0.03, z) * (1 - sstep(ap1 - 0.03, ap1 + 0.05, z)), bols = z => sstep(z0 + 0.08, z0 + 0.14, z) * (1 - sstep(z1 - 0.14, z1 - 0.08, z));
    const banda = (P, nz, mat) => { mat(); const nv = P.length - 1; rejilla(N, (u, v) => { const z = lerp(z0, z1, u), t = v * nv, i = min(floor(t), nv - 1), f = t - i, p = P[i], q = P[i + 1], y = lerp(p[0], q[0], f), a = A(z), b = bols(z), of = (p, a) => p[1] + (p[2] || 0) * a + (p[3] || 0) * b; return [fx(z, y) - lerp(of(p, a), of(q, a), f), y, z]; }, nz, nv); };
    banda([[0.29, 0.07], [0.33, 0.07, 0, 0.035], [0.4, 0.07, 0, 0.045], [0.45, 0.07, 0, 0.045], [0.458, 0.07, 0, 0.038], [0.46, 0.07, 0, 0.005], [0.52, 0.074], [0.6, 0.076]], 16, () => m(0x2e2f33, 0.8));
    banda([[0.6, 0.076], [0.65, 0.078, 0.01], [0.668, 0.08, 0.05], [0.68, 0.08, 0.062], [0.7, 0.08, 0.066], [0.716, 0.08, 0.06], [0.722, 0.08, 0.045], [0.725, 0.079, 0.0]], 18, () => m(NEG, 0.72));
    banda([[0.725, 0.079], [0.745, 0.072], [0.785, 0.068], [0.825, 0.07], [0.848, 0.076]], 14, () => m(TELA, 0.95, 0, 0, 2));
    banda([[0.848, 0.076], [0.852, 0.081], [0.858, 0.082], [0.862, 0.077]], 14, () => liso(SAT, 0.3, 0.85));
    banda([[0.862, 0.077], [0.885, 0.083], [0.91, 0.082], [0.928, 0.074], [0.938, 0.058], [0.944, 0.035], [0.945, 0.004]], 16, () => m(NEG, 0.78));
  };
  puerta(-0.93, 0.33, -0.36, 0.2); puerta(0.35, 1.28, 0.55, 0.9);
  // Tirador, mandos de elevalunas, altavoz
  for (const z of [-0.5, 0.5]) { const X0 = fx(z, 0.8) - 0.07; liso(0x0a0a0b, 0.5); caja(N, X0 + 0.004, 0.796, z, 0.016, 0.044, 0.125, 0.007, 2); liso(0xc3c7cb, 0.22, 0.95); caja(N, X0 - 0.008, 0.798, z + 0.008, 0.01, 0.022, 0.095, 0.004, 2); }
  { const X1 = fx(-0.22, 0.72) - 0.135; liso(0x0b0b0d, 0.25); caja(N, X1 + 0.03, 0.7185, -0.24, 0.055, 0.008, 0.17, 0.003); liso(0x2a2b2f, 0.4); for (const [a, z] of [[0.018, -0.29], [0.042, -0.29], [0.018, -0.245], [0.042, -0.245]]) caja(N, X1 + a, 0.725, z, 0.019, 0.009, 0.032, 0.003); const X2 = fx(-0.62, 0.42) - 0.118; let k = N.marca(); liso(0x55585d, 0.35, 0.8); torno(N, [[0, 0.088], [0.008, 0.087], [0.01, 0.082]], 28); m(0x0d0e10, 0.7, 0, 0, 2); torno(N, [[0.009, 0.082], [0.002, 0.04], [0.003, 0.0001]], 24); N.transforma(k, M4(X2, 0.425, -0.62, 0, PI, 0)); }
  // Parasol, asidero, vent lateral
  m(0xb3aea3, 0.9, 0, 0, 2); caja(N, 0, 0, 0, 0.36, 0.018, 0.16, 0.009, 2, M4(0.3, 1.334, -0.105, 0.2, 0, 0)); liso(0x9b968c, 0.6); tubo(N, [[0.115, 1.355, -0.165], [0.145, 1.345, -0.17], [0.445, 1.328, -0.167]], 0.0045, 6, { pasos: 3 }); tubo(N, [[0.58, 1.318, 0.08], [0.558, 1.288, 0.11], [0.552, 1.28, 0.18], [0.558, 1.288, 0.25], [0.58, 1.318, 0.28]], () => [0.006, 0.0095], 8, { arr: [1, 0, 0], pasos: 12 });
  const aire = (x, y, z, w, h, ry = 0) => { // aireador rectangular con marco satinado, lamas y mando
    const k = N.marca(), q = 0.007; liso(SAT, 0.28, 0.9); for (const s of [-1, 1]) { caja(N, 0, s * (h / 2 + q / 2), 0, w + 2 * q, q, 0.018, 0.003); caja(N, s * (w / 2 + q / 2), 0, 0, q, h, 0.018, 0.003); }
    liso(0x030304, 0.9); caja(N, 0, 0, -0.022, w, h, 0.004, 0); liso(0x1b1c1f, 0.45); const nl = max(3, round(h / 0.0125)); for (let i = 0; i < nl; i++) caja(N, 0, 0, 0, w, 0.0024, 0.017, 0, 1, M4(0, ((i + 0.5) / nl - 0.5) * h, -0.004, 0.28, 0, 0)); for (const s of [-0.25, 0.25]) caja(N, s * w, 0, -0.014, 0.002, h, 0.012, 0);
    liso(0x26282c, 0.4); caja(N, 0, 0, 0.006, 0.016, 0.016, 0.012, 0.003); liso(0xb9bdc2, 0.3, 0.9); caja(N, 0, 0, 0.0125, 0.012, 0.003, 0.002, 0); N.transforma(k, M4(x, y, z, -0.06, ry, 0));
  };
  aire(0.665, 0.826, -0.522, 0.105, 0.062, -0.18);
  // Cierre entre salpicadero y base de la luna
  { const q = lazo(L.capoT, L.pilA1, C(L.l1b, L.l1)), o = q[0][0] === 0 ? q : q.slice().reverse(), i0 = o.findIndex(p => p[0] === 0), c = [...o.slice(i0), ...o.slice(0, i0)]; m(0x101113, 0.9); rejilla(N, (u, v) => { const t = u * (c.length - 1), i = min(floor(t), c.length - 2), f = t - i, a = c[i], d = c[i + 1]; return [lerp(a[0], d[0], f), lerp(a[1], d[1], f) - 0.006 - v * 0.4, lerp(a[2], d[2], f) + 0.004]; }, (c.length - 1) * 2, 1, true); }
  N.espejo(mk);

  // ── Salpicadero: superficie única con acolchado superior, retranqueo y visera sobre el cuadro ──
  const nr = [[-1.0, 0.892], [-0.82, 0.905], [-0.68, 0.905], [-0.585, 0.898], [-0.538, 0.884], [-0.522, 0.864], [-0.53, 0.848], [-0.55, 0.838], [-0.545, 0.8], [-0.54, 0.765], [-0.543, 0.735], [-0.56, 0.705], [-0.61, 0.62], [-0.74, 0.48]];
  const vs = [[-1.0, 0.892], [-0.82, 0.914], [-0.68, 0.934], [-0.575, 0.937], [-0.532, 0.926], [-0.52, 0.914], [-0.534, 0.904], [-0.6, 0.887], [-0.655, 0.866], [-0.667, 0.842], [-0.606, 0.7], [-0.578, 0.682], [-0.61, 0.62], [-0.74, 0.48]];
  const cr = P => { const c = new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(0, p[1], p[0])), false, 'centripetal'), v = new THREE.Vector3(); return t => { c.getPoint(clamp(t, 0, 1), v); return [v.z, v.y]; }; }, cN = cr(nr), cV = cr(vs), KV = nr.length - 1;
  const dash = (x, v, ext = 0) => { const k = 1 - sstep(0.178, 0.212, abs(x - dx)), a = cN(v), b = cV(v), z = lerp(a[0], b[0], k), y = lerp(a[1], b[1], k), fr = sstep(-0.62, -0.95, z); return [x * (1 - 0.17 * fr), y - 0.012 * (x / 0.76) ** 2 + 0.006 * exp(-x * x / 0.03) * sstep(-0.56, -0.7, z), z + 0.03 * (x / 0.76) ** 4 + 0.17 * (x / 0.72) ** 2 * fr + ext]; };
  const xs = [-0.77, -0.7, -0.62, -0.585, -0.572, -0.562, -0.552, -0.54, -0.5, -0.43, -0.36, -0.29, -0.22, -0.18, -0.168, -0.158, -0.148, -0.135, -0.1, -0.03, 0.05, 0.15, 0.28, 0.42, 0.56, 0.68, 0.77], us = xs.map(x => (x + 0.77) / 1.54);
  const tramo = (v0, v1, n, xa = -0.77, xb = 0.77, ext = 0, U = us) => rejilla(N, (u, v) => dash(lerp(xa, xb, u), lerp(v0, v1, v), ext), U.length - 1, n, true, U);
  m(0x2b2c30, 0.82); tramo(0, 5.4 / KV, 20); m(0x36383d, 0.8); tramo(5.4 / KV, 10 / KV, 16); m(NEG, 0.85); tramo(10 / KV, 1, 8);
  // Inserto decorativo y perfil satinado en el lado del acompañante, costura del acolchado
  const U8 = [0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1]; m(0x7d8289, 0.5, 0.35, 0, 2); tramo(7.35 / KV, 8.55 / KV, 4, 0.17, 0.585, 0.006, U8); liso(0xb4b9be, 0.22, 0.95); { const p = [], q = []; for (let i = 0; i <= 8; i++) { const x = lerp(0.165, 0.59, i / 8); p.push(dash(x, 8.62 / KV, 0.006)); q.push(dash(x, 7.3 / KV, 0.006)); } tubo(N, p, 0.0024, 6, { pasos: 10 }); }
  { const p = []; for (let i = 0; i <= 14; i++) p.push(dash(lerp(-0.13, 0.75, i / 14), 4.1 / KV)); liso(0x9a3a35, 0.8); tubo(N, p, 0.0011, 4, { pasos: 24, tapas: false }); }
  // Desempañador, altavoces de agudos
  liso(0x060607, 0.8); for (const [a, b] of [[-0.5, -0.08], [0.08, 0.5]]) { const p = []; for (let i = 0; i <= 6; i++) { const q = dash(lerp(a, b, i / 6), 1.05 / KV); p.push([q[0], q[1] + 0.001, q[2]]); } tubo(N, p, () => [0.011, 0.002], 6, { arr: [0, 1, 0], pasos: 6 }); }
  // Tableta central (la imagen va en una malla aparte) y su peana
  const pt = PUESTO.pantalla; liso(0x08090a, 0.18); caja(N, 0, 0, 0, 0.262, 0.178, 0.013, 0.006, 2, M4(pt[0], pt[1], pt[2], -0.14, -0.14, 0)); liso(0x8e9399, 0.3, 0.9); caja(N, 0, 0, -0.0015, 0.265, 0.181, 0.008, 0.004, 2, M4(pt[0], pt[1], pt[2], -0.14, -0.14, 0)); m(NEG, 0.7); caja(N, 0.005, 0.88, -0.56, 0.12, 0.07, 0.09, 0.015, 2);
  // Centro: aireadores, tecla de emergencia, climatizador
  aire(-0.072, 0.797, -0.528, 0.105, 0.036); aire(0.078, 0.797, -0.528, 0.105, 0.036);
  liso(0x101113, 0.22); caja(N, 0.003, 0.73, -0.543, 0.285, 0.076, 0.034, 0.01, 2); liso(0x8e9399, 0.3, 0.9); caja(N, 0.003, 0.73, -0.545, 0.289, 0.08, 0.026, 0.01, 2);
  for (const x of [-0.098, 0.104]) { const M = M4(x, 0.73, -0.526, 0, -PI / 2, 0); let k = N.marca(); liso(0x2b2d31, 0.5); torno(N, [[0, 0.0255], [0.019, 0.0235], [0.0215, 0.021], [0.0216, 0.0001]], 24); N.transforma(k, M); k = N.marca(); liso(0xbfc3c8, 0.2, 0.95); torno(N, [[0, 0.0275], [0.005, 0.0272], [0.0055, 0.025]], 24); N.transforma(k, M); liso(0xffffff, 0.4, 0, LUZ.INTERIOR); caja(N, x, 0.7455, -0.504, 0.0022, 0.01, 0.0012, 0); }
  liso(0x9fd8ff, 0.4, 0, LUZ.INTERIOR); for (let i = 0; i < 3; i++) caja(N, -0.03 + i * 0.033, 0.7485, -0.5255, 0.016, 0.0022, 0.001, 0); liso(0x232529, 0.35); for (let i = 0; i < 4; i++) caja(N, -0.047 + i * 0.0335, 0.7165, -0.5265, 0.029, 0.021, 0.006, 0.003); liso(0xe8ecef, 0.5, 0, LUZ.INTERIOR); for (let i = 0; i < 4; i++) { caja(N, -0.047 + i * 0.0335, 0.718, -0.5231, 0.009, 0.0016, 0.0006, 0); caja(N, -0.047 + i * 0.0335, 0.7135, -0.5231, 0.005, 0.0016, 0.0006, 0); }
  liso(0xc01a14, 0.4, 0, LUZ.INTERIOR); { const M = M4(0.003, 0.797, -0.519, 0, 0, 0); for (const a of [0, 1, 2]) { const k = N.marca(); caja(N, 0, -0.0045, 0, 0.0155, 0.0019, 0.001, 0); N.transforma(k, M.clone().multiply(M4(0, 0, 0, 0, 0, a * 2 * PI / 3))); } liso(0x1a1b1e, 0.5); caja(N, 0.003, 0.797, -0.5235, 0.022, 0.034, 0.006, 0.003); }
  // ── Consola: túnel, tapa brillante, palanca de cambios, freno de mano, posavasos, apoyabrazos ──
  m(0x323438, 0.8); rejilla(N, (u, v) => { const z = lerp(-0.62, 0.42, v), h = lerp(0.64, 0.5, sstep(-0.58, -0.34, z)) - 0.02 * sstep(0.1, 0.4, z), w = 0.105 + 0.03 * sstep(-0.4, -0.6, z), t = (u - 0.5) * 2, a = abs(t); return [sign(t) * w * (a < 0.6 ? a / 0.6 * 0.94 : lerp(0.94, 1, (a - 0.6) / 0.4)), a < 0.6 ? h - 0.012 * Math.pow(a / 0.6, 6) : lerp(h - 0.012, 0.28, (a - 0.6) / 0.4), z]; }, 14, 14, true, [0, 0.1, 0.19, 0.2, 0.21, 0.24, 0.35, 0.65, 0.76, 0.79, 0.8, 0.81, 0.86, 0.93, 1]);
  liso(0x0c0d0f, 0.2); caja(N, 0, 0.503, -0.165, 0.145, 0.012, 0.29, 0.006, 2); liso(0xb4b9be, 0.25, 0.95); for (const s of [-1, 1]) caja(N, s * 0.0745, 0.505, -0.165, 0.0035, 0.012, 0.29, 0.0015);
  m(0x17181a, 0.75); tubo(N, [[0, 0.505, -0.232], [0, 0.535, -0.23], [0, 0.562, -0.227], [0, 0.588, -0.224]], t => [lerp(0.052, 0.013, t ** 0.6) + 0.003 * sin(t * 19), lerp(0.058, 0.013, t ** 0.6) + 0.003 * sin(t * 19)], 14, { arr: [0, 0, 1], pasos: 14 });
  liso(0xc3c7cb, 0.2, 0.95); tubo(N, [[0, 0.58, -0.2245], [0, 0.625, -0.221]], 0.0085, 12, { arr: [0, 0, 1], pasos: 1 }); m(0x1a1b1d, 0.55); rejilla(N, (u, v) => { const a = u * 2 * PI, t = v * PI, r = sin(t); return [0.0235 * r * cos(a) * (1 + 0.1 * cos(t)), 0.652 + 0.034 * cos(t), -0.219 + 0.0265 * r * sin(a)]; }, 18, 12); liso(0x3a3d42, 0.3, 0.7); { const k = N.marca(); torno(N, [[0, 0.0125], [0.0015, 0.012], [0.0016, 0.0001]], 18); N.transforma(k, M4(0, 0.6853, -0.219, 0, 0, PI / 2)); }
  for (const z of [-0.075, 0.012]) { let k = N.marca(); liso(0x050506, 0.8); torno(N, [[-0.05, 0.0001], [-0.049, 0.031], [0.004, 0.0355]].reverse(), 20); N.transforma(k, M4(-0.032, 0.5045, z, 0, 0, PI / 2)); k = N.marca(); liso(0xb4b9be, 0.25, 0.95); torno(N, [[0.003, 0.0385], [0.0055, 0.0375], [0.005, 0.0355]], 22); N.transforma(k, M4(-0.032, 0.5045, z, 0, 0, PI / 2)); }
  m(0x1b1c1f, 0.6); tubo(N, [[0.05, 0.515, 0.13], [0.05, 0.532, 0.08], [0.05, 0.552, 0.0], [0.05, 0.567, -0.06]], t => [0.0115 + 0.004 * sstep(0.4, 0.6, t), 0.012 + 0.005 * sstep(0.4, 0.6, t)], 10, { pasos: 10 }); liso(0xc3c7cb, 0.2, 0.95); tubo(N, [[0.05, 0.566, -0.057], [0.05, 0.5695, -0.071]], 0.0065, 10, { pasos: 1 });
  m(0x383a3f, 0.7); caja(N, 0, 0.56, 0.255, 0.15, 0.055, 0.3, 0.022, 3); m(NEG, 0.8); caja(N, 0, 0.51, 0.27, 0.13, 0.07, 0.25, 0.01);
  // ── Bajos, guantera, pedales, alfombrillas ──
  m(0x26282b, 0.8); caja(N, 0, 0, 0, 0.4, 0.135, 0.05, 0.018, 2, M4(0.385, 0.655, -0.592, 0.32, 0, 0)); liso(0x0a0a0b, 0.4); caja(N, 0, 0, 0, 0.09, 0.014, 0.008, 0.003, 1, M4(0.385, 0.697, -0.556, 0.32, 0, 0));
  m(0x141517, 0.95); caja(N, 0, 0.54, -0.93, 1.5, 0.6, 0.04, 0); caja(N, 0, 0.268, 0.2, 1.6, 0.03, 2.3, 0); caja(N, 0, 0.62, 1.42, 1.3, 0.62, 0.05, 0);
  m(0x1c1d20, 0.95, 0, 0, 2); caja(N, 0, 0, 0, 0.46, 0.016, 0.62, 0.007, 1, M4(dx, 0.292, -0.42)); caja(N, 0, 0, 0, 0.46, 0.016, 0.62, 0.007, 1, M4(-dx, 0.292, -0.42)); caja(N, 0, 0, 0, 0.46, 0.016, 0.35, 0.007, 1, M4(dx, 0.35, -0.8, -0.7, 0, 0)); m(0x2a2b2e, 0.95, 0, 0, 2); rejilla(N, (u, v) => { const z = lerp(1.22, 1.875, v), q = max(fx(min(z, 1.85), 0.94) - 0.012, 0.3); return [lerp(-q, q, u), 0.945 + 0.02 * v, z]; }, 8, 8, true);
  for (const [x, w] of [[dx + 0.13, 0.05], [dx, 0.08], [dx - 0.12, 0.07]]) { liso(0xa7abb0, 0.3, 0.9); caja(N, 0, 0, 0, w, 0.09, 0.012, 0.004, 1, M4(x, 0.41, -0.735, -0.5, 0, 0)); liso(0x101112, 0.7); for (const k of [-1, 0, 1]) caja(N, 0, 0, 0, w * 0.75, 0.01, 0.004, 0, 1, M4(x, 0.41, -0.735, -0.5, 0, 0).multiply(M4(0, k * 0.024, 0.0075))); tubo(N, [[x, 0.44, -0.75], [x, 0.56, -0.79]], 0.007, 6, { arr: [0, 0, 1], pasos: 1 }); }
  // ── Columna, mandos y mazo ──
  m(0x1a1b1e, 0.65); caja(N, 0, 0, 0, 0.115, 0.095, 0.22, 0.03, 3, M4(dx, 0.785, -0.405, -0.436, 0, 0));
  for (const s of [-1, 1]) { const y = 0.806, z = -0.356; liso(0x141517, 0.5); tubo(N, [[dx + s * 0.045, y - 0.008, z - 0.005], [dx + s * 0.09, y + 0.002, z], [dx + s * 0.13, y + 0.006, z + 0.004], [dx + s * 0.172, y + 0.009, z + 0.008]], t => [0.0055 + 0.0055 * sstep(0.35, 0.6, t), 0.0055 + 0.003 * sstep(0.35, 0.6, t)], 10, { arr: [0, 0, 1], pasos: 10 }); liso(0xdfe3e6, 0.5); caja(N, dx + s * 0.15, y + 0.008, z + 0.0148, 0.012, 0.0018, 0.001, 0); }
  // ── Asientos: piel en laterales y tejido en el centro ──
  const sillas = [[dx, 0.2, 0.5], [-dx, 0.2, 0.5], [-0.42, 0.98, 0.52], [0.42, 0.98, 0.52]];
  for (const [x, z, w] of sillas) { const k = N.nv; asiento(N, x, z, 0x35373c, 0x35373c, w); for (let i = k; i < N.nv; i++) { if (N.m[i * 4 + 2] > 0.5) continue; const q = abs(N.p[i * 3] - x) < 0.155 && N.p[i * 3 + 1] < 1.0 && (N.n[i * 3 + 2] < -0.3 || N.n[i * 3 + 1] > 0.5); N.m[i * 4] = q ? 2 : 1; if (q) { _col.set(TELA); N.c[i * 3] = _col.r; N.c[i * 3 + 1] = _col.g; N.c[i * 3 + 2] = _col.b; } else N.m[i * 4 + 1] = 0.6; } }
  m(TELA, 0.92, 0, 0, 2); caja(N, 0, 0.45, 0.98, 0.4, 0.13, 0.46, 0.05, 2); caja(N, 0, 0.7, 1.24, 0.4, 0.5, 0.1, 0.04, 2);
  // ── Retrovisor interior (el espejo va en malla aparte), consola de techo ──
  liso(0x131416, 0.35); tubo(N, [[0, 1.362, -0.345], [0, 1.345, -0.33], [0, 1.322, -0.322]], () => [0.016, 0.008], 10, { arr: [0, 0, 1], pasos: 6 }); caja(N, 0, 0, 0, 0.252, 0.07, 0.03, 0.0148, 3, M4(0, 1.305, -0.308, 0.07, -0.26, 0)); m(0x9f9a90, 0.8); caja(N, 0, 1.374, -0.17, 0.15, 0.03, 0.17, 0.012, 2); liso(0xf3efe2, 0.3, 0, 0); for (const s of [-1, 1]) caja(N, s * 0.036, 1.3575, -0.17, 0.05, 0.004, 0.035, 0); liso(0x2a2b2e, 0.5); caja(N, 0, 1.3575, -0.115, 0.09, 0.005, 0.018, 0);
}

// Volante en el plano XY local, cara hacia +Z: aro grueso con apoyos de pulgar, tres radios, mandos y airbag
function volante(b) {
  const R0 = PUESTO.rAro, p = []; for (let k = 0; k < 24; k++) { const a = k / 24 * 2 * PI, r = R0 * (1 - 0.055 * sstep(-0.86, -0.97, sin(a))); p.push([r * cos(a), r * sin(a), 0]); }
  const mk = b.marca(); b.mat(0x1c1d1f, 0.58, 0, 0, 1);
  tubo(b, p, t => { const a = t * 2 * PI, g = 0.0022 * (exp(-(((a - 0.62) / 0.16) ** 2)) + exp(-(((PI - a - 0.62) / 0.16) ** 2))); return [0.0162 + g, 0.0175 + g]; }, 14, { arr: [0, 0, 1], pasos: 72, cierra: true });
  // Costura interior y tapa del airbag
  b.mat(0xa03c36, 0.8); const q = p.map(v => [v[0] * (1 - 0.0165 / R0), v[1] * (1 - 0.0165 / R0), 0.0035]); tubo(b, q, 0.0011, 4, { arr: [0, 0, 1], pasos: 48, cierra: true, tapas: false });
  const sp = (c, e) => sign(c) * Math.pow(abs(c), e);
  b.mat(0x212225, 0.62, 0, 0, 1); rejilla(b, (u, v) => { const a = u * 2 * PI, r = v; return [sp(cos(a), 0.7) * r * 0.078, sp(sin(a), 0.72) * r * (sin(a) < 0 ? 0.066 : 0.056), 0.024 - 0.012 * r * r - 0.02 * Math.pow(r, 10)]; }, 32, 8, false, null, [0.0001, 0.25, 0.5, 0.7, 0.82, 0.9, 0.95, 0.985, 1]);
  b.mat(0xc6cace, 0.18, 0.95); let m = b.marca(); torno(b, [[0, 0.0195], [0.0022, 0.019], [0.0025, 0.0165], [0, 0.016]], 28); b.transforma(m, M4(0, 0.004, 0.0235, 0, -PI / 2, 0)); b.mat(0x2c3036, 0.25, 0.4); m = b.marca(); torno(b, [[0.0004, 0.0164], [0.0014, 0.0001]], 28); b.transforma(m, M4(0, 0.004, 0.0235, 0, -PI / 2, 0));
  for (const s of [-1, 1]) {
    // Radio lateral: superficie ahusada desde el buje al aro
    b.mat(0x212225, 0.6, 0, 0, 1); tubo(b, [[s * 0.06, 0.0, 0.0], [s * 0.11, 0.004, -0.001], [s * 0.145, 0.009, -0.002], [s * 0.176, 0.014, -0.002]], t => [lerp(0.034, 0.024, sstep(0, 0.6, t)) + 0.008 * sstep(0.75, 1, t), 0.0095], 12, { arr: [0, 0, 1], pasos: 10, tapas: false });
    b.mat(0xb4b9be, 0.25, 0.95); tubo(b, [[s * 0.073, -0.028, 0.0075], [s * 0.11, -0.0245, 0.0068], [s * 0.15, -0.016, 0.004], [s * 0.169, -0.012, 0.0]], () => [0.0035, 0.0025], 6, { arr: [0, 0, 1], pasos: 8 });
    b.mat(0x0b0c0d, 0.22); caja(b, s * 0.108, 0.006, 0.0085, 0.05, 0.037, 0.006, 0.003, 1); b.mat(0x25272a, 0.4); for (const [x, y, w, h] of [[-0.012, 0.0, 0.017, 0.03], [0.0115, 0.0085, 0.02, 0.0135], [0.0115, -0.0085, 0.02, 0.0135]]) caja(b, s * (0.108 + x), 0.006 + y, 0.012, w, h, 0.003, 0);
    b.mat(0xe6eaed, 0.5, 0, LUZ.INTERIOR); caja(b, s * 0.096, 0.015, 0.0138, 0.006, 0.0014, 0.0005, 0); caja(b, s * 0.096, 0.015, 0.0138, 0.0014, 0.006, 0.0005, 0); caja(b, s * 0.096, -0.003, 0.0138, 0.006, 0.0014, 0.0005, 0); caja(b, s * 0.1195, 0.0145, 0.0138, 0.008, 0.0014, 0.0005, 0); caja(b, s * 0.1195, -0.0025, 0.0138, 0.004, 0.004, 0.0005, 0);
  }
  b.mat(0x9da2a8, 0.28, 0.95); tubo(b, [[0, -0.055, 0.004], [0, -0.1, 0.002], [0, -0.14, -0.002], [0, -0.172, -0.004]], t => [0.026 - 0.006 * sin(t * PI), 0.007], 10, { arr: [0, 0, 1], pasos: 8, tapas: false }); b.mat(0x212225, 0.6, 0, 0, 1); tubo(b, [[0, -0.062, 0.0085], [0, -0.11, 0.0075], [0, -0.165, 0.002]], t => [0.0125, 0.006], 8, { arr: [0, 0, 1], pasos: 6 });
}
// Mano derecha agarrando el aro a las tres (la izquierda es su espejo). Coordenadas: r radial, t tangente (arriba), z hacia el conductor
const MUNECA = [PUESTO.rAro + 0.072, -0.036, 0.074];
function mano(b) {
  const R0 = PUESTO.rAro, P = (r, t, z) => [R0 + r, t, z], bola = s => 1 - 0.12 * s; b.mat(PIEL, 0.55, 0, 0, 0);
  const punta = (r0, r1) => t => { const r = lerp(r0, r1, t) * (t > 0.88 ? sqrt(max(1 - ((t - 0.88) / 0.125) ** 2, 0.02)) : 1) * (1 + 0.07 * exp(-(((t - 0.3) / 0.06) ** 2)) + 0.05 * exp(-(((t - 0.62) / 0.05) ** 2))); return [r, r]; };
  for (let i = 0; i < 4; i++) { const t = 0.0295 - i * 0.0192, l = [0.96, 1.03, 1, 0.9][i], g = [0.0092, 0.0096, 0.0092, 0.0082][i], y = 0.004 * (i - 1.5); tubo(b, [P(0.041, t - 0.002 + y * 0.3, 0.02), P(0.0385 * l, t, -0.004), P(0.026, t + 0.001, -0.0265), P(0.002, t + 0.001, -0.0325 * l), P(-0.0215, t, -0.0225), P(-0.0285, t - 0.001, -0.002), P(-0.022, t - 0.002, 0.0125)], punta(g, g * 0.84), 9, { arr: [0, 1, 0], pasos: 20 }); }
  // Dorso y palma
  tubo(b, [[MUNECA[0] + 0.004, MUNECA[1] - 0.008, MUNECA[2] + 0.02], MUNECA, P(0.0585, -0.012, 0.046), P(0.0455, 0.0, 0.021), P(0.0365, 0.001, 0.0)], t => { const e = t > 0.93 ? sqrt(max(1 - ((t - 0.93) / 0.075) ** 2, 0.05)) : 1; return [lerp(0.027, 0.0405, sstep(0.1, 0.65, t)) * e, lerp(0.0205, 0.0135, sstep(0.2, 0.9, t)) * e]; }, 16, { arr: [0.6, 0, 1], pasos: 14 });
  // Pulgar sobre la cara del aro
  tubo(b, [P(0.056, -0.008, 0.05), P(0.036, 0.013, 0.036), P(0.013, 0.034, 0.0265), P(-0.003, 0.054, 0.022), P(-0.009, 0.0735, 0.0195)], t => { const r = lerp(0.0165, 0.0095, sstep(0, 0.6, t)) * (t > 0.9 ? sqrt(max(1 - ((t - 0.9) / 0.105) ** 2, 0.03)) : 1); return [r * 1.08, r * 0.92]; }, 10, { arr: [0, 0, 1], pasos: 18 });
  // Articulación de la muñeca
  rejilla(b, (u, v) => { const a = u * 2 * PI, t = v * PI; return [MUNECA[0] + 0.001 + 0.0262 * sin(t) * cos(a), MUNECA[1] - 0.002 + 0.0262 * cos(t), MUNECA[2] + 0.002 + 0.0245 * sin(t) * sin(a)]; }, 14, 10, true);
  // Uñas
  b.mat(0xd8a68c, 0.3); { const k = b.marca(); rejilla(b, (u, v) => { const a = u * 2 * PI; return [0.0062 * v * cos(a), 0.0078 * v * sin(a), 0.0016 * (1 - v * v)]; }, 10, 2, false, null, [0.001, 0.6, 1]); b.transforma(k, M4(R0 - 0.0075, 0.0685, 0.0282, 0.12, -0.05, 0.12)); }
}
// Antebrazo unitario: z=0 muñeca → z=1 codo (se orienta y estira por código)
const MANGA = 0x34506e;
function antebrazo(b, reloj) {
  b.mat(PIEL, 0.6); tubo(b, [[0, 0, -0.012], [0, 0, 0.02], [0, 0.002, 0.25], [0, 0.0, 0.6], [0, -0.004, 1.04]], t => [lerp(0.0245, 0.045, sstep(0.08, 0.75, t)), lerp(0.0215, 0.043, sstep(0.08, 0.75, t))], 16, { arr: [0, 1, 0], pasos: 16, tapas: false });
  b.mat(MANGA, 0.92, 0, 0, 2); tubo(b, [[0, 0, reloj ? 0.17 : 0.1], [0, 0, reloj ? 0.176 : 0.106], [0, 0.002, 0.3], [0, 0, 0.65], [0, -0.004, 1.05]], t => [lerp(0.0345, 0.055, sstep(0.04, 0.7, t)) + 0.0014 * sin(t * 46) * sstep(0.25, 0.8, t), lerp(0.031, 0.053, sstep(0.04, 0.7, t)) + 0.0014 * sin(t * 46 + 1) * sstep(0.25, 0.8, t)], 16, { arr: [0, 1, 0], pasos: 40, tapas: false }); // jersey remangado hasta la muñeca
  if (reloj) { b.mat(0x15161a, 0.7); tubo(b, [[0, 0, 0.075], [0, 0, 0.145]], () => [0.0312, 0.0262], 18, { arr: [0, 1, 0], pasos: 2, tapas: false }); b.mat(0xb9bec4, 0.2, 0.95); let k = b.marca(); torno(b, [[0, 0.0205], [0.007, 0.02], [0.009, 0.0175]], 24); b.transforma(k, M4(0, 0.0245, 0.11, 0, 0, PI / 2, 1, 1, 2.7)); b.mat(0x0a0d12, 0.08); k = b.marca(); torno(b, [[0.0085, 0.0178], [0.0088, 0.0001]], 20); b.transforma(k, M4(0, 0.0245, 0.11, 0, 0, PI / 2, 1, 1, 2.7)); }
}
// Conductor: parte sólo visible desde fuera (torso, cabeza, brazos) y piernas, siempre visibles
const CAMISA = 0x2f5d86, VAQUERO = 0x27303f;
function torsoConductor(b) {
  const x = PUESTO.x, ov = (cx, cy, cz, a, h, c, n = 12, m = 8) => rejilla(b, (u, v) => { const p = u * 2 * PI, t = v * PI; return [cx + a * sin(t) * cos(p), cy + h * cos(t), cz + c * sin(t) * sin(p)]; }, n, m);
  b.mat(CAMISA, 0.9); rejilla(b, (u, v) => { const a = u * 2 * PI, s = Math.pow(1 - Math.pow(abs(2 * v - 1), 5), 0.4), w = lerp(0.17, 0.215, sstep(0, 0.8, v)) * s, d = lerp(0.12, 0.105, v) * s; return [x + w * cos(a), lerp(0.5, 1.04, v), lerp(0.2, 0.32, v) + d * sin(a)]; }, 16, 12, true);
  for (const [s, c] of [[-1, PUESTO.codoI], [1, PUESTO.codoD]]) tubo(b, [[x + s * 0.2, 0.98, 0.29], [lerp(x + s * 0.24, c[0], 0.5), 0.88, 0.24], c], t => [0.056 - 0.01 * t, 0.056 - 0.01 * t], 8, { pasos: 8 });
  b.mat(PIEL, 0.65); tubo(b, [[x, 1.02, 0.32], [x, 1.12, 0.305]], 0.052, 10, { arr: [0, 0, 1], pasos: 2 }); ov(x, 1.2, 0.285, 0.073, 0.115, 0.092, 16, 12); ov(x, 1.19, 0.192, 0.012, 0.022, 0.018, 8, 6);
  b.mat(0x1c1410, 0.85); rejilla(b, (u, v) => { const p = u * 2 * PI, t = v * PI * 0.56, tt = t * lerp(1, sin(p) < 0 ? 0.72 : 1.15, abs(sin(p))); return [x + 0.081 * sin(tt) * cos(p), 1.215 + 0.113 * cos(tt), 0.298 + 0.098 * sin(tt) * sin(p)]; }, 18, 8);
}
function piernasConductor(b) {
  const x = PUESTO.x; b.mat(VAQUERO, 0.95, 0, 0, 2);
  for (const s of [-1, 1]) { tubo(b, [[x + s * 0.085, 0.555, 0.26], [x + s * 0.11, 0.6, 0.0], [x + s * 0.13, 0.628, -0.2], [x + s * 0.13, 0.56, -0.34], [x + s * 0.125, 0.4, -0.56], [x + s * 0.12, 0.35, -0.64]], t => [lerp(0.09, 0.05, t), lerp(0.082, 0.05, t)], 14, { pasos: 18 }); }
  rejilla(b, (u, v) => { const a = u * 2 * PI, t = v * PI; return [x + 0.17 * sin(t) * cos(a), 0.58 + 0.1 * cos(t), 0.27 + 0.13 * sin(t) * sin(a)]; }, 14, 8);
  b.mat(0xe6e4de, 0.7); for (const s of [-1, 1]) tubo(b, [[x + s * 0.12, 0.335, -0.6], [x + s * 0.12, 0.35, -0.7], [x + s * 0.12, 0.4, -0.78]], t => [0.043 - 0.006 * t, 0.034 - 0.008 * t], 10, { pasos: 6 });
}

/** Coche del jugador. Devuelve el grupo y sus controles:
 *  update({steer,spin[4],susp[4],speed,rpm,gear}) · setLights({head,brake,reverse,left,right,night}) · setInteriorView(bool) · setColor(hex)
 *  screen={canvas,texture} pantalla central 512x320 (dibuja y pon texture.needsUpdate=true)
 *  mirrors=[izq,interior,dcho] mallas planas con UV 0..1 (u hacia la derecha vista por el conductor, v hacia arriba) */
export function createPlayerCar({ color = 0xb3202a, matricula = '1234 MUR' } = {}) {
  const P = new Buf(), N = new Buf(), G = new Buf(), I = new Buf(), H = new Buf(), luces = new Float32Array(10), group = new THREE.Group(); group.name = 'cocheJugador';
  N.mat(NEGRO, 0.9); const X = carroceriaJugador(P, N, G), ex = exteriorJugador(X, P, N, G, H);
  P.espejo(); N.espejo(); G.espejo(); H.espejo(); ex.finMitad(); interiorJugador(X, I);
  const mP = new THREE.MeshPhysicalMaterial({ color, metalness: 0.2, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.025 }), mN = materialVertices({ luces }), mI = materialVertices({ interior: true, luces }), mG = materialVertices({ transparente: true, luces });
  mP.shadowSide = THREE.DoubleSide;
  const malla = (geo, mat, padre = group, sombra = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = sombra; m.receiveShadow = true; padre.add(m); return m; };
  const gP = P.geometria(); gP.deleteAttribute('color'); gP.deleteAttribute('aMat');
  malla(gP, mP); malla(N.geometria(), mN); malla(I.geometria({ ocl: horneaOclusion(I) }), mI); const cris = malla(G.geometria({ alfa: true }), mG, group, false); cris.renderOrder = 5;
  // Limpiaparabrisas y agua en los cristales
  const limpias = ex.limpias.map(L => { const n = new THREE.Group(), g = L.B.geometria(); g.translate(-L.p[0], -L.p[1], -L.p[2]); n.position.set(...L.p); malla(g, mN, n); group.add(n); return { n, eje: new THREE.Vector3(...L.n).normalize() }; });
  const agua = { uAgua: { value: 0 }, uReloj: { value: 0 }, uPausa: { value: 0 }, uCieloA: { value: 0.6 }, uEje: { value: ex.limpias.map(L => new THREE.Vector3(...L.p)) }, uRad: { value: ex.limpias.map(L => new THREE.Vector2(L.r0, L.r1)) } };
  // Lunas vistas desde dentro: tinte muy leve (parabrisas casi transparente con banda superior)
  const crisI = malla(H.geometria({ alfa: true }), mojado(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), agua), group, false); crisI.renderOrder = 6; crisI.visible = false;
  // Matrículas
  const mM = new THREE.MeshStandardMaterial({ map: texturaMatricula(matricula), roughness: 0.4 }); for (const [x, y, z, ry] of ex.placas) { const m = malla(new THREE.PlaneGeometry(0.52, 0.11), mM, group, false); m.position.set(x, y, z); m.rotation.y = ry; }
  // Ruedas: nodo de suspensión/dirección → nodo de rodadura
  const e = JUG, rN = 0.32, via = 1.54, BD = new Buf(), BI = new Buf(); ruedaJugador(BD, rN); ruedaJugador(BI, rN); BI.transforma([0, 0], M4(0, 0, 0, 0, 0, 0, -1, 1, 1));
  const gD = BD.geometria(), gI = BI.geometria(), BP = new Buf(); pinza(BP); const gPz = BP.geometria(), ruedas = [];
  for (let i = 0; i < 4; i++) { const n = new THREE.Group(), s = i % 2 ? 1 : -1; n.position.set(s * via / 2, rN, e.ejes[i >> 1]); const r = malla(s > 0 ? gD : gI, mN, n); const p = malla(gPz, mN, n, false); if (s < 0) p.scale.x = -1; if (i > 1) p.rotation.x = PI; group.add(n); ruedas.push({ n, r }); }
  // Volante y manos (las manos acompañan al aro y resbalan suavemente a partir de unos 60°)
  const nV = new THREE.Group(), gV = new THREE.Group(), gM = new THREE.Group(), BV = new Buf(); volante(BV); nV.position.set(PUESTO.x, ...PUESTO.volante); nV.rotation.x = PUESTO.incl; malla(BV.geometria({ ocl: 0.55 }), mI, gV); nV.add(gV, gM); group.add(nV);
  const BM = new Buf(); mano(BM); const gMano = BM.geometria({ ocl: 0.55 }), manoD = malla(gMano, mI, gM), manoI = malla(gMano, mI, gM); manoD.rotation.z = 0.12; manoI.scale.x = -1; manoI.rotation.z = -0.12;
  const brazos = [-1, 1].map(s => { const b = new Buf(); antebrazo(b, s < 0); return malla(b.geometria({ ocl: 0.5 }), mI); });
  const BT = new Buf(), BL = new Buf(); torsoConductor(BT); piernasConductor(BL); const cond = malla(BT.geometria(), mN); malla(BL.geometria({ ocl: horneaOclusion(BL) }), mI);
  // Cuadro de instrumentos: esfera impresa retroiluminada, dos agujas y pantallita digital
  const nC = new THREE.Group(); nC.position.set(PUESTO.x, ...PUESTO.cuadro); nC.rotation.x = PUESTO.incl; group.add(nC);
  const tC = lienzo(768, 320, (x, w, h) => { x.fillStyle = '#0c1011'; x.fillRect(0, 0, w, h); }), mC = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, map: tC, emissive: 0xffffff, emissiveMap: tC, emissiveIntensity: 0.85, roughness: 0.4 }); malla(new THREE.PlaneGeometry(0.36, 0.15), mC, nC, false);
  const mA = new THREE.MeshStandardMaterial({ color: 0xff3a1e, emissive: 0xff2a10, emissiveIntensity: 1.4, roughness: 0.5 }), gA = new THREE.BufferGeometry(); gA.setAttribute('position', new THREE.Float32BufferAttribute([-0.014, -0.0021, 0, 0.06, -0.0007, 0, 0.06, 0.0007, 0, -0.014, 0.0021, 0], 3)); gA.setIndex([0, 1, 2, 0, 2, 3]); gA.computeVertexNormals();
  const mT = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.4 }), gT = new THREE.CircleGeometry(0.0105, 20), agujas = [-0.0984, 0.0984].map(x => { const m = malla(gA, mA, nC, false); m.position.set(x, 0, 0.003); const t = malla(gT, mT, nC, false); t.position.set(x, 0, 0.0045); return m; });
  const tD = lienzo(160, 384, () => { }), dig = malla(new THREE.PlaneGeometry(0.0445, 0.1068), new THREE.MeshBasicMaterial({ map: tD, color: 0xd8d8d8 }), nC, false); dig.position.set(0, 0.004, 0.0015); for (const o of nC.children.slice(1)) o.visible = false; // las cifras las dibuja el juego en la propia cara (cuadro)
  // Marcador de velocidad sobre el salpicadero: queda por encima del aro y de las manos aunque se gire el volante
  const nR = new THREE.Group(), tR = lienzo(512, 160, (x, w, h) => { x.fillStyle = '#0c1011'; x.fillRect(0, 0, w, h); }); nR.position.set(PUESTO.x, 0.988, -0.66); nR.rotation.x = -0.25; group.add(nR); nR.visible = false;
  malla(new THREE.BoxGeometry(0.204, 0.068, 0.008), mT, nR, false).position.z = -0.0046; malla(new THREE.BoxGeometry(0.05, 0.07, 0.006), mT, nR, false).position.set(0, -0.06, -0.006); malla(new THREE.PlaneGeometry(0.196, 0.06125), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, map: tR, emissive: 0xffffff, emissiveMap: tR, emissiveIntensity: 0.85, roughness: 0.5 }), nR, false);
  let vAnt = -1, gAnt = '', tAnt = -1e9, tempExt = null, teAnt = null;
  const pintaDig = (v, g) => { if (!dig.visible) return; // como mucho 10 veces por segundo y sólo si cambia algo
    const t = performance.now(); if ((v === vAnt && g === gAnt && tempExt === teAnt) || t - tAnt < 100) return; teAnt = tempExt; vAnt = v; gAnt = g; tAnt = t; const { x, w, h } = tD.userData;
    x.fillStyle = '#080b0f'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.fillStyle = '#8fa0ad'; x.font = '22px Arial'; x.fillText((tempExt ?? 18) + ' °C', 80, 40); x.fillStyle = '#fff'; x.font = 'bold 84px Arial'; x.fillText(v, 80, 138); x.fillStyle = '#8fa0ad'; x.font = '24px Arial'; x.fillText('km/h', 80, 170);
    x.strokeStyle = '#2b3640'; x.lineWidth = 2; x.beginPath(); x.moveTo(24, 192); x.lineTo(136, 192); x.stroke(); x.fillStyle = '#7fd0ff'; x.font = 'bold 92px Arial'; x.fillText(g, 80, 284); x.fillStyle = '#5cc46a'; x.fillRect(28, 330, 104, 9); x.fillStyle = '#26323b'; x.fillRect(106, 330, 26, 9); x.fillStyle = '#8fa0ad'; x.font = '17px Arial'; x.fillText('46 l  ·  612 km', 80, 366); tD.needsUpdate = true;
  };
  // Pantalla central
  const tN = texturaPantalla(), mS = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, map: tN, emissive: 0xffffff, emissiveMap: tN, emissiveIntensity: 0.85, roughness: 0.18 }), pan = malla(new THREE.PlaneGeometry(0.244, 0.1525), mS, group, false); pan.applyMatrix4(M4(...PUESTO.pantalla, -0.14, -0.14, 0).multiply(M4(0, 0, 0.0072)));
  // Espejos: contorno propio, UV 0..1
  const mE = new THREE.MeshStandardMaterial({ color: 0xdde4e8, metalness: 1, roughness: 0.03 }), espejo = (cont, nombre) => {
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, y] of cont) { a = min(a, x); b = max(b, x); c = min(c, y); d = max(d, y); } const p = [(a + b) / 2, (c + d) / 2, 0], u = [0.5, 0.5], ix = [], n = cont.length;
    cont.forEach(([x, y], i) => { p.push(x, y, 0); u.push((x - a) / (b - a), (y - c) / (d - c)); ix.push(0, i + 1, (i + 1) % n + 1); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
    const m = malla(g, mE, group, false); m.receiveShadow = false; m.name = nombre; return m;
  };
  const cE = X.contornoEspejo, eD = espejo(cE, 'espejoDcho'), eI = espejo(cE.map(p => [-p[0], p[1]]).reverse(), 'espejoIzq'); eD.position.set(0.945, 0.995, -0.636); eD.rotation.set(-0.05, -0.12, 0, 'YXZ'); eI.position.set(-0.945, 0.995, -0.636); eI.rotation.set(-0.05, 0.1, 0, 'YXZ');
  const cR = []; { const w = 0.1165, h = 0.0275, r = 0.02; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, PI / 2], [-1, -1, PI], [1, -1, 1.5 * PI]]) for (let k = 0; k <= 5; k++) { const a = a0 + k / 5 * PI / 2; cR.push([sx * (w - r) + r * cos(a), sy * (h - r) + r * sin(a)]); } }
  const eC = espejo(cR, 'espejoInterior'); eC.applyMatrix4(M4(0, 1.305, -0.308, 0.07, -0.26, 0).multiply(M4(0, 0, 0.0156)));
  // Faros (SpotLight sin sombra, sólo de noche)
  const focos = [-0.58, 0.58].map(x => { const l = new THREE.SpotLight(0xfff1da, 0, 70, 0.52, 0.65, 1.7); l.position.set(x, 0.66, -2.02); l.target.position.set(x * 1.6, -0.35, -22); l.visible = false; group.add(l, l.target); return l; });

  const Zv = new THREE.Vector3(0, 0, 1), D = new THREE.Vector3(), ci = cos(PUESTO.incl), si = sin(PUESTO.incl), codos = [PUESTO.codoI, PUESTO.codoD];
  const colocaBrazos = h => {
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, a = h + s * 0.12, c = cos(a), n = sin(a), mx = s * MUNECA[0], X0 = mx * c - MUNECA[1] * n, Y0 = mx * n + MUNECA[1] * c, Z0 = MUNECA[2], b = brazos[k], E = codos[k];
      const wx = nV.position.x + X0, wy = nV.position.y + Y0 * ci - Z0 * si, wz = nV.position.z + Y0 * si + Z0 * ci; b.position.set(wx, wy, wz);
      D.set(E[0] + 0.25 * (wx - (PUESTO.x + mx)) - wx, E[1] + 0.2 * (wy - nV.position.y) - wy, E[2] - wz); const l = D.length(); b.quaternion.setFromUnitVectors(Zv, D.multiplyScalar(1 / l)); b.scale.z = l;
    }
  };
  let aRpm = 0, aVel = 0; const grados = f => -(135 + 270 * clamp(f, 0, 1.02)) * PI / 180;
  const api = {
    group, dims: { length: 4.08, width: 1.78, height: 1.46, wheelbase: 2.55, track: via, wheelRadius: rN, frontAxleZ: e.ejes[0], rearAxleZ: e.ejes[1] }, driverEye: new THREE.Vector3(PUESTO.x, ...PUESTO.ojo),
    screen: { canvas: tN.image, texture: tN }, cuadro: { canvas: tC.image, texture: tC }, marcador: { canvas: tR.image, texture: tR, grupo: nR }, mirrors: [eI, eC, eD],
    update(s) {
      for (let i = 0; i < 4; i++) { const r = ruedas[i]; r.n.position.y = rN + (s.susp ? s.susp[i] : 0); if (i < 2) r.n.rotation.y = -s.steer; r.r.rotation.x = -(s.spin ? s.spin[i] : 0); }
      const gv = -s.steer * 13, h = 1.05 * Math.tanh(gv / 1.05); gV.rotation.z = gv; gM.rotation.z = h; colocaBrazos(h);
      const v = abs(s.speed || 0) * 3.6, g = s.gear === -1 || s.gear === 'R' ? 'R' : !s.gear || s.gear === 'N' ? 'N' : String(s.gear);
      aRpm += ((s.rpm || 0) - aRpm) * 0.35; aVel += (v - aVel) * 0.35; agujas[0].rotation.z = grados(aRpm / 7000); agujas[1].rotation.z = grados(aVel / 220); pintaDig(round(v), g);
    },
    setLights({ head = 0, brake = 0, reverse = 0, left = 0, right = 0, night = 0 } = {}) {
      luces[LUZ.FARO] = head * 9; luces[LUZ.DIURNA] = 1.6 + head * 2.5; luces[LUZ.FRENO] = brake * 4; luces[LUZ.PILOTO] = max(head, night) * 1.6 + brake * 0.8; luces[LUZ.IZQ] = left * 2.6; luces[LUZ.DER] = right * 2.6; luces[LUZ.ATRAS] = reverse * 4; luces[LUZ.INTERIOR] = 0.35 + night * 0.7;
      mI.userData.rebote.value = lerp(0.2, 0.11, min(night * 1.2, 1)); mC.emissiveIntensity = 0.85; mS.emissiveIntensity = lerp(0.85, 0.5, night); const on = head > 0.01 && night > 0.05; for (const f of focos) { f.visible = on; f.intensity = on ? 95 * head * min(night * 1.5, 1) : 0; }
    },
    eyePitch: -0.1, // cabeceo natural de la mirada: que se vean el volante y el cuadro sin perder la calle
    /** lluvia 0..1: gotas en los cristales y limpiaparabrisas (a intervalos si llueve poco) */
    moja(ll, dt, noche = 0, temp = null) {
      if (temp !== null) tempExt = Math.round(temp); agua.uCieloA.value = lerp(0.55, 0.03, min(noche * 1.2, 1)); agua.uAgua.value += (ll - agua.uAgua.value) * min(1, dt * 0.6); const U = agua, on = ll > 0.04; U.uPausa.value = on ? lerp(3.2, 0, min(ll * 2.4, 1)) : U.uPausa.value; let t = U.uReloj.value; if (on || (t > 0 && t < CICLO)) { t += dt; if (t > CICLO + U.uPausa.value) t = on ? 0 : CICLO; } U.uReloj.value = t; const a = t < CICLO ? BARRE * (0.5 - 0.5 * cos(t / CICLO * 2 * PI)) : 0; for (const L of limpias) L.n.quaternion.setFromAxisAngle(L.eje, a);
    },
    setInteriorView(v) { cond.visible = !v; cris.visible = !v; crisI.visible = !!v; }, setColor(h) { mP.color.set(h); },
  };
  api.update({ steer: 0, speed: 0, rpm: 0, gear: 0 }); api.setLights({}); return api;
}

// Gotas en los cristales vistos desde dentro. En el parabrisas, cada escobilla borra lo que barre y las gotas vuelven a caer poco a poco;
// en las ventanillas resbalan. La gota hace de lente: el cielo abajo y el suelo, oscuro, arriba.
const BARRE = 1.72, CICLO = 1.5; // recorrido (rad) y duración (s) de una pasada de ida y vuelta
function mojado(m, U) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U); sh.vertexShader = 'varying vec3 vPg;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPg=position;');
    sh.fragmentShader = `varying vec3 vPg; uniform float uAgua, uReloj, uPausa, uCieloA; uniform vec3 uEje[2]; uniform vec2 uRad[2];
      vec3 az3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
      float seco(vec3 p) { // segundos desde que pasó la última escobilla por este punto
        float e = 1e3; for (int i = 0; i < 2; i++) { vec3 d = p - uEje[i]; float v = length(d.yz) * sign(d.y + .004), r = length(vec2(d.x, v)), a = atan(v, d.x); if (r < uRad[i].x || r > uRad[i].y || a < -.02 || a > ${BARRE.toFixed(2)}) continue;
          float t1 = ${(CICLO / 2 / PI).toFixed(4)} * acos(clamp(1. - 2. * a / ${BARRE.toFixed(2)}, -1., 1.)), t2 = ${CICLO.toFixed(2)} - t1, t = uReloj; e = min(e, t > t2 ? t - t2 : t > t1 ? t - t1 : t + ${CICLO.toFixed(2)} + uPausa - t2); } return e; }
      vec4 gotas(vec2 q, float c, float edad, float caida) { vec4 o = vec4(0.); float pix = length(fwidth(q)) * .7; vec2 g = q / c, i = floor(g); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 k = i + vec2(x, y); vec3 h = az3(k + c * 900.); if (h.z * 3.2 / max(uAgua, .05) > edad || az3(k.yx + c * 500.).x > .16 + .30 * uAgua) continue; float R = c * (.13 + .27 * h.x * h.y); vec2 d = q - (k + .2 + .6 * h.xy) * c; d.x += .12 * R * sin(d.y / R * 2. + h.x * 6.); d.y *= mix(.86, .6, caida); float l = length(d) / R, w = clamp(pix / R, .02, .8); if (l > 1. + w) continue; float a = 1. - smoothstep(1. - w, 1. + w, l); vec2 n = d / R; float lz = smoothstep(.55, -.75, n.y + .25 * n.x), br = smoothstep(.34, .0, length(n - vec2(-.3, .42))); vec3 col = uCieloA * (mix(vec3(.10, .11, .12), vec3(.95, 1., 1.06), lz * lz) + br * .8); float al = a * min(1., .25 / w + .3) * (.16 + .46 * smoothstep(.3, 1., l) * (1. - .45 * lz) + br * .4); o = mix(o, vec4(col, al), step(o.a, al)); } return o; }\n` + sh.fragmentShader.replace('#include <opaque_fragment>', `if (uAgua > .02) { vec3 no = normalize(cross(dFdx(vPg), dFdy(vPg))); vec4 G; if (abs(no.x) < .6) { float e = vPg.z < 0. ? seco(vPg) : 1e3; vec2 q = vec2(vPg.x, vPg.y * 1.9); G = gotas(q, .017, e, 0.); vec4 H = gotas(q + 3.7, .0075, e * 1.6, 0.); H.a *= .7; G = mix(H, G, step(H.a, G.a)); }
          else { vec2 q = vec2(vPg.z, vPg.y); G = gotas(q, .015, 1e3, .4); vec4 H = gotas(q + 1.3, .007, 1e3, 0.); H.a *= .6; G = mix(H, G, step(H.a, G.a)); }
          float A = diffuseColor.a + G.a * (1. - diffuseColor.a); outgoingLight = (outgoingLight * diffuseColor.a * (1. - G.a) + G.rgb * G.a) / max(A, .001); diffuseColor.a = A; }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'vehAgua'; return m;
}

// ───────────────────────────── 11. Flota: definición de formas ─────────────────────────────
const des = (P, d, k = 1) => P.map(([a, b]) => [a, b * k + d]); // desplaza los valores de una curva
const FORMAS = {
  utilitario: { ...JUG, ejes: [-1.21, 1.21], capo: [[-2.1, 0.64], [-1.92, 0.745], [-1.8, 0.8], [-1.6, 0.86], [-1.3, 0.92], [-1.0, 0.955], [-0.6, 0.97], [0.5, 0.99], [1.2, 1.01], [1.9, 1.015]], morro: des(JUG.morro, 0.16), zaga: des(JUG.zaga, -0.17), ancho: [[-1.95, 0.76], [-1.6, 0.81], [-1.21, 0.838], [-0.7, 0.832], [0.6, 0.835], [1.21, 0.842], [1.6, 0.82], [1.85, 0.78]],
    nervio: { linea: [[-1.6, 0.77], [-1.0, 0.8], [0, 0.82], [1, 0.85], [1.7, 0.875]], a: 0.35, s: 0.012, z0: -1.65 }, domo: null, luna: { linea: [[0.92, -1.1], [1.02, -0.94], [1.22, -0.6], [1.43, -0.22]], plano: 0.12 }, techo: [[-0.45, 1.41], [-0.2, 1.455], [0.1, 1.485], [0.5, 1.495], [0.9, 1.48], [1.3, 1.44], [1.65, 1.39]], luneta: { linea: [[0.96, 1.71], [1.1, 1.66], [1.25, 1.59], [1.42, 1.49]], plano: 0.08 },
    anchoCristal: [[-1.1, 0.72], [-0.7, 0.765], [0, 0.785], [0.6, 0.785], [1.2, 0.76], [1.6, 0.7]], yCint: 0.94, incl: 0.32, incl2: 0.3 },
  berlina: { ...JUG, ejes: [-1.35, 1.35], capo: [[-2.42, 0.58], [-2.2, 0.7], [-2.1, 0.75], [-1.9, 0.805], [-1.6, 0.86], [-1.2, 0.91], [-0.9, 0.935], [-0.5, 0.95], [0.5, 0.97], [1.3, 1.0], [1.7, 1.03], [2.1, 1.04], [2.36, 1.03], [2.5, 1.0]], coronaCapo: [[-2.1, 0.045], [-1, 0.055], [0, 0.06], [1.5, 0.05], [2.4, 0.035]], kHombro: [[-2.1, 0.16], [-1.2, 0.15], [-0.6, 0.1], [1.3, 0.1], [2.3, 0.08]],
    morro: des(JUG.morro, -0.135), zaga: [[0.1, 2.28], [0.2, 2.34], [0.3, 2.395], [0.42, 2.42], [0.54, 2.42], [0.65, 2.395], [0.8, 2.385], [0.95, 2.37], [1.02, 2.35], [1.1, 2.3]], ancho: [[-2.24, 0.82], [-1.85, 0.865], [-1.35, 0.888], [-0.7, 0.88], [0, 0.882], [0.6, 0.885], [1.35, 0.892], [1.9, 0.875], [2.4, 0.83]],
    nervio: { linea: [[-1.8, 0.745], [-1.0, 0.78], [0, 0.805], [1, 0.825], [2.2, 0.855]], a: 0.42, s: 0.01, z0: -1.9 }, luna: { linea: [[0.9, -1.02], [1.0, -0.85], [1.2, -0.52], [1.385, -0.16]], plano: 0.12 }, techo: [[-0.3, 1.38], [-0.1, 1.41], [0.2, 1.435], [0.6, 1.44], [1.0, 1.42], [1.35, 1.375], [1.6, 1.33]], luneta: { linea: [[1.0, 1.95], [1.1, 1.79], [1.25, 1.55], [1.36, 1.35]], plano: 0.1 },
    anchoCristal: [[-1.1, 0.755], [-0.7, 0.805], [0, 0.83], [0.6, 0.83], [1.2, 0.805], [1.9, 0.72]], yCint: 0.94, incl: 0.4, incl2: 0.3 },
  suv: { ...JUG, ejes: [-1.33, 1.33], yEje: 0.355, rArco: 0.4, aAleta: 0.024, capo: [[-2.4, 0.78], [-2.2, 0.9], [-2.1, 0.95], [-1.9, 1.0], [-1.6, 1.04], [-1.2, 1.075], [-0.9, 1.09], [0, 1.1], [1.2, 1.12], [2.1, 1.14]], morro: [[0.15, -2.04], [0.3, -2.14], [0.42, -2.19], [0.6, -2.215], [0.76, -2.215], [0.84, -2.195], [0.92, -2.15], [1.0, -2.07]], sMorro: 0.02, zaga: [[0.2, 2.02], [0.35, 2.1], [0.5, 2.16], [0.66, 2.17], [0.78, 2.145], [0.86, 2.11], [1.0, 2.095], [1.12, 2.07], [1.22, 2.02]],
    ancho: [[-2.24, 0.83], [-1.85, 0.875], [-1.33, 0.895], [-0.7, 0.888], [0.6, 0.892], [1.33, 0.9], [1.8, 0.88], [2.18, 0.84]], sec: [[0.15, -0.1], [0.27, -0.05], [0.4, -0.02], [0.6, 0], [0.85, 0.002], [1.0, -0.004], [1.15, -0.015]], nervio: { linea: [[-1.8, 0.9], [-1.0, 0.93], [0, 0.945], [1, 0.965], [2.0, 0.985]], a: 0.42, s: 0.012, z0: -1.9 }, valle: { y: 0.52, p: -0.02, s: 0.12, a: 0.024, z0: -0.98, z1: 0.98 },
    luna: { linea: [[1.05, -1.12], [1.15, -0.95], [1.38, -0.56], [1.57, -0.2]], plano: 0.12 }, techo: [[-0.4, 1.54], [-0.1, 1.6], [0.3, 1.63], [0.8, 1.632], [1.4, 1.6], [1.9, 1.54]], luneta: { linea: [[1.1, 2.04], [1.3, 1.94], [1.45, 1.84], [1.56, 1.75]], plano: 0.09 }, anchoCristal: [[-1.1, 0.775], [-0.7, 0.825], [0, 0.845], [0.8, 0.845], [1.5, 0.815], [2, 0.75]], yCint: 1.06, incl: 0.3, incl2: 0.32 },
  mono: { ...JUG, ejes: [-1.36, 1.36], capo: [[-2.35, 0.66], [-2.12, 0.79], [-2.0, 0.85], [-1.8, 0.915], [-1.5, 0.98], [-1.2, 1.02], [-1.0, 1.035], [0, 1.05], [1.2, 1.065], [2.1, 1.07]], morro: [[0.1, -2.0], [0.2, -2.08], [0.3, -2.125], [0.45, -2.145], [0.6, -2.14], [0.72, -2.11], [0.82, -2.05], [0.92, -1.95]], sMorro: 0.02, zaga: [[0.1, 2.06], [0.25, 2.14], [0.42, 2.19], [0.56, 2.19], [0.68, 2.15], [0.8, 2.13], [1.0, 2.1], [1.1, 2.07], [1.2, 2.02]],
    ancho: [[-2.16, 0.81], [-1.8, 0.86], [-1.36, 0.885], [-0.7, 0.88], [0.6, 0.884], [1.36, 0.89], [1.8, 0.87], [2.18, 0.83]], sec: [[0.1, -0.1], [0.22, -0.05], [0.35, -0.02], [0.55, 0], [0.75, 0.002], [0.95, -0.004], [1.1, -0.015]], nervio: { linea: [[-1.8, 0.82], [-1.0, 0.855], [0, 0.875], [1, 0.895], [2.0, 0.92]], a: 0.36, s: 0.012, z0: -1.85 }, domo: null, valle: { y: 0.47, p: -0.02, s: 0.12, a: 0.02, z0: -1.0, z1: 1.0 },
    luna: { linea: [[0.98, -1.36], [1.1, -1.12], [1.3, -0.73], [1.52, -0.25]], plano: 0.13 }, techo: [[-0.5, 1.48], [-0.1, 1.565], [0.3, 1.605], [0.8, 1.612], [1.4, 1.575], [1.95, 1.51]], luneta: { linea: [[1.05, 2.07], [1.25, 1.98], [1.45, 1.87], [1.53, 1.81]], plano: 0.09 }, anchoCristal: [[-1.3, 0.74], [-0.8, 0.81], [0, 0.84], [0.8, 0.84], [1.5, 0.81], [2, 0.75]], yCint: 1.0, incl: 0.3, incl2: 0.3 },
  compacto: { ...JUG, kCanto: 0.15 },
  furgoncita: { ...JUG, ejes: [-1.39, 1.39], yEje: 0.32, rArco: 0.365, aAleta: 0.018, capo: [[-2.35, 0.76], [-2.14, 0.89], [-2.02, 0.95], [-1.85, 1.01], [-1.6, 1.06], [-1.4, 1.085], [-1.1, 1.1], [0, 1.11], [2.1, 1.12]], coronaCapo: 0.05, kHombro: [[-2.2, 0.17], [-1.4, 0.13], [0, 0.08], [2.1, 0.08]], morro: [[0.1, -2.06], [0.2, -2.14], [0.3, -2.185], [0.45, -2.2], [0.62, -2.2], [0.76, -2.18], [0.86, -2.13], [0.96, -2.03]], sMorro: 0.02, planoF: 0.1, kF: 0.26, zaga: [[0.1, 2.02], [0.25, 2.11], [0.42, 2.16], [0.56, 2.155], [0.66, 2.12], [0.8, 2.11], [1.0, 2.105], [1.2, 2.095]], planoR: 0.03, kR: 0.17,
    ancho: [[-2.2, 0.83], [-1.8, 0.885], [-1.39, 0.908], [-0.7, 0.906], [0.6, 0.908], [1.39, 0.912], [1.8, 0.905], [2.15, 0.885]], sec: [[0.1, -0.09], [0.22, -0.045], [0.35, -0.015], [0.55, 0], [0.8, 0.002], [1.0, -0.002], [1.15, -0.01]], nervio: { linea: [[-1.8, 0.9], [-1.0, 0.925], [0, 0.94], [1, 0.945], [2.0, 0.95]], a: 0.22, s: 0.012, z0: -1.85 }, domo: null, valle: { y: 0.52, p: 0, s: 0.12, a: 0.018, z0: -1.0, z1: 1.0 },
    luna: { linea: [[1.05, -1.42], [1.15, -1.26], [1.4, -0.92], [1.68, -0.55]], plano: 0.12 }, techo: [[-0.8, 1.61], [-0.4, 1.75], [0, 1.81], [0.6, 1.83], [1.4, 1.83], [2.05, 1.805]], coronaTecho: 0.03, luneta: { linea: [[1.05, 2.095], [1.4, 2.06], [1.72, 2.0]], plano: 0.03 }, anchoCristal: [[-1.35, 0.77], [-0.8, 0.85], [0, 0.88], [1.5, 0.88], [2, 0.865]], yCint: 1.08, incl: 0.1, incl2: 0.1, kCanto: 0.13, kLuna: 0.08, kUnion: 0.05 },
  furgoneta: { ...JUG, ejes: [-1.65, 1.65], yEje: 0.35, rArco: 0.4, aAleta: 0.022, capo: [[-2.8, 0.78], [-2.62, 0.92], [-2.5, 0.99], [-2.3, 1.06], [-2.0, 1.12], [-1.7, 1.15], [0, 1.16], [2.7, 1.16]], coronaCapo: 0.05, kHombro: [[-2.6, 0.18], [-1.6, 0.14], [0, 0.08], [2.7, 0.08]], morro: [[0.15, -2.5], [0.28, -2.62], [0.42, -2.68], [0.6, -2.7], [0.75, -2.69], [0.85, -2.66], [0.95, -2.59], [1.05, -2.48]], sMorro: 0.02, planoF: 0.09, kF: 0.3, zaga: [[0.2, 2.62], [0.3, 2.7], [0.45, 2.72], [0.55, 2.71], [0.62, 2.67], [0.8, 2.66], [1.2, 2.65]], planoR: 0.015, kR: 0.14,
    ancho: [[-2.75, 0.92], [-2.2, 0.96], [-1.65, 0.985], [0, 0.985], [1.65, 0.985], [2.7, 0.975]], sec: [[0.15, -0.07], [0.3, -0.025], [0.5, 0], [0.9, 0.002], [1.2, -0.004]], nervio: { linea: [[-2.4, 0.97], [2.7, 0.97]], a: 0.12, s: 0.012, z0: -2.4 }, valle: { y: 0.62, p: 0, s: 0.12, a: 0.016, z0: -1.2, z1: 1.2 }, domo: null,
    luna: { linea: [[1.12, -2.16], [1.25, -2.0], [1.7, -1.52], [2.1, -1.12]], plano: 0.1 }, techo: [[-1.4, 2.18], [-1.0, 2.34], [-0.5, 2.42], [0.5, 2.44], [2, 2.44], [2.8, 2.42]], coronaTecho: 0.02, luneta: { linea: [[1.1, 2.655], [1.8, 2.64], [2.3, 2.61]], plano: 0.008 }, anchoCristal: [[-2.2, 0.87], [-1.7, 0.94], [-1.0, 0.968], [2, 0.968], [2.7, 0.955]], yCint: 1.18, incl: 0.06, incl2: 0.035, kCanto: 0.2, kLuna: 0.16, kUnion: 0.05 },
};
// Trazados sobre cada forma. Puntos: ['S',z,y] lateral, ['V',x,y] frontal, ['R',x,y] trasera, ['T',x,z] cenital
const TRAZOS = {
  utilitario: { rN: 0.29, an: 0.09, via: 1.46, yb: 0.2, yn: 0.285, hombro: [['T', 0, -1.835], ['T', 0.4, -1.8], ['T', 0.62, -1.66], ['S', -1.42, 0.8], ['S', -0.9, 0.87], ['S', 0, 0.9], ['S', 1.0, 0.925], ['R', 0.62, 0.985]], luna: [['T', 0, -1.03], ['T', 0.4, -1.0], ['V', 0.67, 1.0], ['V', 0.61, 1.17], ['V', 0.515, 1.38], ['V', 0, 1.41]], luneta: [['R', 0, 1.02], ['R', 0.54, 1.015], ['R', 0.53, 1.2], ['R', 0.47, 1.36], ['R', 0, 1.38]],
    dlo: [['S', -0.69, 0.965], ['S', 0.3, 0.975], ['S', 1.05, 0.995], ['S', 1.2, 1.1], ['S', 1.1, 1.27], ['S', 0.6, 1.355], ['S', 0.0, 1.365], ['S', -0.2, 1.345], ['S', -0.38, 1.21], ['S', -0.57, 1.06]], pilares: [0.27], puertas: [[-0.77, 0.9], [0.27, 0.96], [0.98, 0.97]], faro: [0.42, 0.655, 0.735, 0.62, -1.72, -1.42, 0.79], parr: [[0.665, 0.705, 0.42], [0.3, 0.45, 0.46]], pil: [0.6, 0.72, 0.97, 1.6, 1.52], matD: 0.5, matT: 0.5, tir: 0.865, retro: [-0.62, 0.985] },
  berlina: { rN: 0.325, an: 0.105, via: 1.56, yb: 0.2, yn: 0.27, hombro: [['T', 0, -2.125], ['T', 0.45, -2.08], ['T', 0.7, -1.88], ['S', -1.7, 0.78], ['S', -0.95, 0.86], ['S', 0, 0.885], ['S', 1.35, 0.915], ['S', 1.95, 0.93], ['T', 0.74, 2.22], ['T', 0.5, 2.33], ['T', 0, 2.35]], luna: [['T', 0, -1.0], ['T', 0.45, -0.97], ['V', 0.7, 0.972], ['V', 0.64, 1.13], ['V', 0.535, 1.335], ['V', 0, 1.365]], luneta: [['T', 0, 1.9], ['T', 0.45, 1.87], ['T', 0.6, 1.8], ['T', 0.555, 1.6], ['T', 0.5, 1.42], ['T', 0, 1.37]],
    dlo: [['S', -0.68, 0.95], ['S', 0.35, 0.96], ['S', 1.2, 0.98], ['S', 1.47, 1.02], ['S', 1.32, 1.15], ['S', 1.05, 1.265], ['S', 0.6, 1.315], ['S', 0.1, 1.318], ['S', -0.13, 1.295], ['S', -0.33, 1.165], ['S', -0.53, 1.045]], pilares: [0.36], puertas: [[-0.82, 0.88], [0.36, 0.945], [1.1, 0.965]], faro: [0.48, 0.635, 0.715, 0.7, -1.95, -1.68, 0.765], parr: [[0.62, 0.71, 0.45], [0.285, 0.46, 0.56]], pil: [0.42, 0.78, 0.92, 2.2, 2.05], matD: 0.5, matT: 0.72, tir: 0.85, retro: [-0.62, 0.985] },
  suv: { rN: 0.35, an: 0.112, via: 1.58, yb: 0.24, yn: 0.4, hombro: [['T', 0, -2.09], ['T', 0.45, -2.055], ['T', 0.7, -1.88], ['S', -1.65, 0.94], ['S', -0.95, 1.01], ['S', 0, 1.03], ['S', 1.3, 1.055], ['R', 0.68, 1.12]], luna: [['T', 0, -1.09], ['T', 0.45, -1.05], ['V', 0.72, 1.12], ['V', 0.66, 1.29], ['V', 0.56, 1.515], ['V', 0, 1.55]], luneta: [['R', 0, 1.15], ['R', 0.6, 1.145], ['R', 0.6, 1.33], ['R', 0.53, 1.49], ['R', 0, 1.515]],
    dlo: [['S', -0.72, 1.08], ['S', 0.32, 1.09], ['S', 1.2, 1.105], ['S', 1.68, 1.15], ['S', 1.6, 1.33], ['S', 1.35, 1.465], ['S', 0.6, 1.505], ['S', 0.05, 1.508], ['S', -0.17, 1.485], ['S', -0.36, 1.35], ['S', -0.57, 1.19]], pilares: [0.33, 1.14], puertas: [[-0.82, 0.99], [0.33, 1.07], [1.06, 1.08]], faro: [0.48, 0.77, 0.86, 0.7, -1.95, -1.68, 0.92], parr: [[0.62, 0.87, 0.44], [0.415, 0.57, 0.6]], pil: [0.55, 0.86, 1.04, 1.93, 1.72], matD: 0.56, matT: 0.62, tir: 0.985, retro: [-0.63, 1.12], barras: true, plasArco: true },
  mono: { rN: 0.315, an: 0.1, via: 1.55, yb: 0.2, yn: 0.27, hombro: [['T', 0, -2.02], ['T', 0.45, -1.98], ['T', 0.68, -1.82], ['S', -1.62, 0.86], ['S', -1.05, 0.935], ['S', 0, 0.96], ['S', 1.3, 0.985], ['R', 0.68, 1.06]], luna: [['T', 0, -1.27], ['T', 0.45, -1.22], ['V', 0.72, 1.06], ['V', 0.66, 1.24], ['V', 0.56, 1.475], ['V', 0, 1.51]], luneta: [['R', 0, 1.09], ['R', 0.6, 1.085], ['R', 0.6, 1.28], ['R', 0.53, 1.46], ['R', 0, 1.485]],
    dlo: [['S', -0.88, 1.02], ['S', 0.32, 1.03], ['S', 1.2, 1.045], ['S', 1.72, 1.09], ['S', 1.66, 1.28], ['S', 1.42, 1.425], ['S', 0.6, 1.485], ['S', 0.0, 1.475], ['S', -0.24, 1.43], ['S', -0.45, 1.29], ['S', -0.69, 1.14]], pilares: [0.33, 1.16], puertas: [[-0.84, 0.93], [0.33, 1.015], [1.08, 1.03]], faro: [0.47, 0.67, 0.775, 0.68, -1.85, -1.55, 0.86], parr: [[0.64, 0.73, 0.42], [0.285, 0.5, 0.52]], pil: [0.58, 0.72, 1.02, 1.98, 1.86], matD: 0.52, matT: 0.62, tir: 0.93, retro: [-0.72, 1.06] },
  compacto: { rN: 0.318, an: 0.105, via: 1.52, yb: 0.2, yn: 0.27, cab: [1.225, 0.16], llanta: 0, hombro: [['T', 0, -1.93], ['T', 0.42, -1.89], ['T', 0.66, -1.72], ['S', -1.5, 0.79], ['S', -0.9, 0.87], ['S', 0, 0.905], ['S', 1.0, 0.925], ['R', 0.63, 0.985]], luna: [['T', 0, -1.0], ['T', 0.4, -0.97], ['V', 0.695, 0.978], ['V', 0.63, 1.15], ['V', 0.53, 1.35], ['V', 0, 1.378]], luneta: [['R', 0, 1.04], ['R', 0.55, 1.032], ['R', 0.545, 1.18], ['R', 0.5, 1.318], ['R', 0, 1.335]],
    dlo: [['S', -0.7, 0.948], ['S', 0.295, 0.958], ['S', 1.03, 0.98], ['S', 1.2, 1.075], ['S', 1.07, 1.232], ['S', 0.7, 1.305], ['S', 0.2, 1.325], ['S', -0.21, 1.305], ['S', -0.39, 1.19], ['S', -0.575, 1.055]], pilares: [0.29], puertas: [[-0.84, 0.89], [0.3, 0.945], [1.04, 0.95]], faro: [0.45, 0.645, 0.71, 0.66, -1.83, -1.57, 0.768], parr: [[0.575, 0.7, 0.4], [0.3, 0.45, 0.5]], pil: [0.5, 0.765, 0.89, 1.72, 1.7], matD: 0.5, matT: 0.5, tir: 0.86, retro: [-0.62, 0.985] },
  furgoncita: { rN: 0.318, an: 0.1, via: 1.58, yb: 0.2, yn: 0.38, cab: [1.4, -0.12], llanta: 1, furgon: true, hombro: [['T', 0, -2.06], ['T', 0.45, -2.02], ['T', 0.7, -1.86], ['S', -1.68, 0.94], ['S', -1.1, 1.01], ['S', 0, 1.035], ['S', 1.3, 1.045], ['R', 0.72, 1.1]], luna: [['T', 0, -1.34], ['T', 0.45, -1.3], ['V', 0.76, 1.12], ['V', 0.72, 1.36], ['V', 0.64, 1.65], ['V', 0, 1.69]], luneta: [['R', 0, 1.17], ['R', 0.62, 1.165], ['R', 0.625, 1.42], ['R', 0.58, 1.65], ['R', 0, 1.67]],
    dlo: [['S', -0.95, 1.1], ['S', 0.26, 1.12], ['S', 0.26, 1.4], ['S', 0.23, 1.64], ['S', -0.12, 1.635], ['S', -0.42, 1.44], ['S', -0.72, 1.24]], esq: [0, 1, 3], pilares: [], puertas: [[-0.98, 1.0], [0.34, 1.7], [1.3, 1.7]], faro: [0.5, 0.74, 0.86, 0.72, -1.96, -1.66, 0.945], parr: [[0.72, 0.85, 0.46], [0.41, 0.56, 0.58]], pil: [0.73, 0.78, 1.34, 2.03, 1.98], matD: 0.55, matT: 0.66, tir: 0.97, retro: [-0.82, 1.15] },
  furgoneta: { rN: 0.35, an: 0.11, via: 1.74, yb: 0.24, yn: 0.42, hombro: [['T', 0, -2.55], ['T', 0.5, -2.5], ['T', 0.78, -2.35], ['S', -2.1, 1.02], ['S', -1.4, 1.09], ['S', 0, 1.1], ['S', 2.4, 1.1]], hombro2: [['S', 2.4, 1.1], ['R', 0.86, 1.1], ['R', 0, 1.1]], esq: [0, 1, 3], luna: [['T', 0, -2.12], ['T', 0.5, -2.08], ['V', 0.84, 1.22], ['V', 0.82, 1.6], ['V', 0.76, 2.03], ['V', 0, 2.09]], luneta: null,
    dlo: [['S', -1.68, 1.2], ['S', -0.72, 1.23], ['S', -0.72, 1.6], ['S', -0.74, 1.86], ['S', -1.0, 1.885], ['S', -1.3, 1.62], ['S', -1.52, 1.4]], pilares: [], puertas: [[-1.22, 1.1], [-0.62, 2.1], [0.62, 2.2]], faro: [0.5, 0.78, 0.93, 0.74, -2.4, -2.05, 0.985], parr: [[0.72, 0.9, 0.46], [0.435, 0.62, 0.66]], pil: [0.86, 0.68, 1.28, 2.62, 2.6], matD: 0.5, matT: 0.68, tir: 1.0, retro: [-1.5, 1.35, 1.7], ventT: true },
};
FORMAS.crossover = FORMAS.suv; // todocamino pequeño: el mismo volumen a escala 0,935 con otra cara, techo negro y llanta de turbina
TRAZOS.crossover = { ...TRAZOS.suv, llanta: 2, techoN: true, barras: false, faro: [0.5, 0.86, 0.915, 0.72, -1.93, -1.6, 0.965], parr: [[0.66, 0.9, 0.46], [0.41, 0.53, 0.62]], pil: [0.42, 0.9, 1.02, 1.93, 1.66], matD: 0.58 };
Object.assign(TRAZOS.utilitario, { cab: [1.24, 0.1], llanta: 1 }); Object.assign(TRAZOS.berlina, { cab: [1.2, 0.12], llanta: 2 }); Object.assign(TRAZOS.suv, { cab: [1.38, 0.1], llanta: 0 }); Object.assign(TRAZOS.mono, { cab: [1.33, 0.02], llanta: 0 }); Object.assign(TRAZOS.furgoneta, { cab: [1.66, -0.86], llanta: 1, furgon: true });
TRAZOS.crossover.cab = [1.38, 0.1];
const LEJOS = { // estaciones z y alturas para el LOD lejano: [z base luna, z alto luna, z alto luneta, z base luneta, y cintura, y alto ventana]
  compacto: [-0.96, -0.2, 1.5, 1.82, 0.95, 1.3], crossover: [-1.07, -0.22, 1.72, 2.04, 1.09, 1.49], furgoncita: [-1.33, -0.52, 1.96, 2.04, 1.1, 1.64], utilitario: [-1.0, -0.24, 1.42, 1.7, 0.97, 1.34], berlina: [-0.98, -0.18, 1.32, 1.9, 0.955, 1.3], suv: [-1.07, -0.22, 1.72, 2.04, 1.09, 1.49], mono: [-1.25, -0.28, 1.78, 2.06, 1.03, 1.46], furgoneta: [-2.1, -1.16, 2.45, 2.62, 1.2, 1.88],
};

// ───────────────────────────── 12. Flota: constructor de turismos y furgoneta ─────────────────────────────
const VIDRIO = 0x0b0f13, CROMO = 0xc2c7cc, ROJO = 0x740a0f, AMBAR = 0x7c3706; // ópticas apagadas oscuras: la luz la pone la emisión
// Cinta plana pegada a la superficie (juntas de puerta, molduras finas): 2 triángulos por tramo
function cinta(b, F, L, w, off = 0.0025) {
  const N = [0, 0, 0]; let ant = null; L.forEach((p, i) => { const a = L[max(i - 1, 0)], c = L[min(i + 1, L.length - 1)], t = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = hypot(...t) || 1; F.grad(p[0], p[1], p[2], N); const s = [(N[1] * t[2] - N[2] * t[1]) / l * w / 2, (N[2] * t[0] - N[0] * t[2]) / l * w / 2, (N[0] * t[1] - N[1] * t[0]) / l * w / 2]; const v = [-1, 1].map(k => b.v(p[0] + s[0] * k + N[0] * off, p[1] + s[1] * k + N[1] * off, p[2] + s[2] * k + N[2] * off, N[0], N[1], N[2])); if (ant) b.q(ant[0], v[0], v[1], ant[1]); ant = v; });
}
// Cara de la matrícula (la dibuja el sombreador). f = -1 delante, 1 detrás
function placa(b, y, z, f) { b.rueda = [f, y, 0, 5]; b.q(...[[-0.255, -0.052], [0.255, -0.052], [0.255, 0.052], [-0.255, 0.052]].map(p => b.v(p[0], y + p[1], z + f * 0.0075, 0, 0, f))); b.rueda = [0, 0, 0, 0]; }
// Rueda de tráfico (derecha, eje X). seg = segmentos; gira en el vertex shader gracias a aRueda
function ruedaTrafico(b, x, y, z, R, an, dir, seg = 16, simple = false, pesado = false, llanta = 0) {
  b.rueda = [x, y, z, dir ? 2 : 1]; const c = [x, y, z], w = an, rl = R * 0.66;
  b.mat(0x0f0f10, 0.9); torno(b, simple ? [[-w, R], [w, R], [w, rl]] : [[-w, R * 0.8], [-w * 0.85, R * 0.985], [w * 0.7, R], [w, R * 0.94], [w * 0.98, rl * 1.02], [w * 0.82, rl]], seg, { c });
  if (simple) { b.mat(0x7e8286, 0.4, 0.7); torno(b, [[w * 0.9, rl], [w * 0.8, 0.0001]], seg, { c }); }
  else if (pesado) {
    b.mat(0xb4b7ba, 0.45, 0.5); torno(b, [[w * 0.84, rl], [w * 0.8, rl * 0.92], [w * 0.2, rl * 0.84], [w * 0.15, rl * 0.52], [w * 0.7, rl * 0.46], [w * 0.8, rl * 0.36], [w * 0.8, 0.0001]], seg, { c });
    b.mat(0x3a3c3e, 0.5, 0.6); for (let k = 0; k < 8; k++) { const a = k / 8 * 2 * PI; caja(b, x + w * 0.2, y + cos(a) * rl * 0.68, z + sin(a) * rl * 0.68, 0.03, 0.03, 0.03, 0); }
  } else {
    // Llanta: 0 cinco radios dobles · 1 tapacubos de acero · 2 turbina diamantada
    const cara = llanta === 2 ? 0xb4b8bd : llanta ? 0x9a9da0 : 0xa4a8ad, P = (r, q, h, a) => [x + w * h, y + r * cos(a) - q * sin(a), z + r * sin(a) + q * cos(a)];
    b.mat(cara, 0.3, 0.8); torno(b, [[w * 0.86, rl], [w * 0.8, rl * 0.9]], seg, { c }); b.mat(0x0a0a0b, 0.85); torno(b, [[w * 0.5, rl * 0.92], [w * 0.4, rl * 0.6]], 12, { c }); b.mat(0x4a4d50, 0.45, 0.8); torno(b, [[w * 0.45, rl * 0.6], [w * 0.45, 0.0001]], 12, { c });
    if (llanta === 1) { b.mat(cara, 0.45, 0.35); torno(b, [[w * 0.8, rl * 0.93], [w * 0.86, rl * 0.78]], seg, { c }); torno(b, [[w * 0.92, rl * 0.52], [w * 0.98, rl * 0.2], [w * 0.98, 0.0001]], 12, { c }); for (let k = 0; k < 9; k++) { const a = k / 9 * 2 * PI, q = rl * 0.1, V = [P(rl * 0.5, -q, 0.92, a), P(rl * 0.5, q, 0.92, a), P(rl * 0.8, -q * 1.5, 0.86, a), P(rl * 0.8, q * 1.5, 0.86, a)].map(p => b.v(...p, 1, 0, 0)); b.q(V[0], V[1], V[3], V[2]); } }
    else { const n = llanta ? 9 : 5; b.mat(cara, 0.28, 0.85); torno(b, [[w * 0.62, rl * 0.24], [w * 0.8, rl * 0.18], [w * 0.8, 0.0001]], 10, { c });
      for (let k = 0; k < n; k++) for (const d of llanta ? [0] : [-1, 1]) { const a = k / n * 2 * PI, i0 = llanta ? -rl * 0.03 : d * rl * 0.085, o0 = llanta ? rl * 0.16 : d * rl * 0.23, h0 = rl * (llanta ? 0.075 : 0.05), h1 = rl * (llanta ? 0.09 : 0.055), r0 = rl * 0.16, r1 = rl * 0.94; b.ma[1] = 0.28; const V = [P(r0, i0 - h0, 0.78, a), P(r0, i0 + h0, 0.78, a), P(r1, o0 - h1, 0.84, a), P(r1, o0 + h1, 0.84, a)].map(p => b.v(...p, 1, 0, 0)); b.q(V[0], V[1], V[3], V[2]);
        b.mat(llanta ? 0x1b1c1e : cara, 0.5, 0.6); for (const sg of [-1, 1]) { const nn = [0, -sg * sin(a), sg * cos(a)], U = [P(r0, i0 + sg * h0, 0.78, a), P(r1, o0 + sg * h1, 0.84, a), P(r1, o0 + sg * h1, 0.5, a), P(r0, i0 + sg * h0, 0.5, a)].map(p => b.v(...p, ...nn)); b.q(...U); } b.mat(cara, 0.28, 0.85); } }
  }
  b.rueda = [0, 0, 0, 0];
}
// Lunas, faros y demás se recortan en la chapa como huecos y se rellenan con su material
function turismo(tipo, extra, k = 1) {
  const F = new Forma(FORMAS[tipo]), t = TRAZOS[tipo], e = F.e, b = new Buf(), pt = p => F[p[0]](p[1], p[2]), C = (...p) => trazo(F, p, 0.0035, 8), c = L => C(...L.map(pt)), eje = (a, q) => { const r = [a, q]; r.cos = true; return r; };
  const zF = e.ejes[0], zR = e.ejes[1], W = domW(F, { zF, zR, R: 0.85, warp: u => F.yc(clamp(u, e.nervio.linea[0][0], e.nervio.linea[e.nervio.linea.length - 1][0])) }), y0 = e.yCint - 0.38, U = domU(F, { y0 });
  const PINT = () => b.mat(0xffffff, 0.3, 0.12, 0, 1), vid = () => b.mat(VIDRIO, 0.05, 0), S = (z, y) => F.S(z, y), V = (x, y) => F.V(x, y), R = (x, y) => F.R(x, y);
  const oW = { cu: 0.24, cv: [-0.5, -0.3, -0.12, -0.03, 0, 0.03, 0.1], tolC: 0.007 }, oU = { cu: 0.2, cv: 0.15, tolC: 0.007 };
  // Contornos
  const hom = c(t.hombro), h0 = hom[0], h1 = hom[hom.length - 1], lun = c(t.luna), l0 = lun[0], l1 = lun[lun.length - 1];
  const rec = (yb) => { const aF = arco(F, zF, e.yEje - 0.005, e.rArco, yb, 14, 0.004), aR = arco(F, zR, e.yEje - 0.005, e.rArco, yb, 14, 0.004); return { aF, aR }; };
  const n = rec(t.yn), g = rec(t.yb), yn = t.yn, zfi = p => p[p.length - 1], fr0 = V(0, yn), tr0 = R(0, yn);
  // Parrillas (tocan el eje): muescas en el contorno
  const par = t.parr.map(([a, q, w]) => { const A = V(0, q), B = V(w * 0.96, q - 0.004), D = V(w, a + 0.01), E = V(0, a); return { A, E, L: [C(A, B), C(B, D), C(D, E)] }; });
  const bajoF = C(zfi(n.aF), S(zfi(n.aF)[2] - 0.12, yn), V(0.6, yn), V(0.3, yn), fr0), bajoR = C(n.aR[0], S(n.aR[0][2] + 0.12, yn), R(0.6, yn), tr0), umb = C(n.aF[0], S(0, yn), zfi(n.aR));
  const fa = t.faro, fp = [V(fa[0], fa[2]), V(fa[0] + 0.015, fa[1]), V(fa[3], fa[1] - 0.008), S(fa[4], fa[1] + 0.025), S(fa[5], fa[6])], faro = lazo(C(fp[0], fp[1]), C(fp[1], fp[2], fp[3]), C(fp[3], fp[4]), C(fp[4], V(fa[3], (fa[2] + fa[6]) / 2), fp[0]));
  const pi = t.pil, vert = pi[2] - pi[1] > 0.2, pp = [R(pi[0], pi[2]), R(pi[0] + (vert ? 0.01 : 0.02), pi[1]), S(pi[4], pi[1] + (vert ? 0.05 : 0.035)), S(pi[3] - (vert ? 0.02 : 0.1), pi[2] - 0.015)];
  const pil = lazo(C(pp[0], pp[1]), C(pp[1], pp[2]), C(pp[2], pp[3]), C(pp[3], pp[0]));
  // Costado, frontal y zaga de una pieza
  const zf = zfi, cerca = (L, p) => { let m = 0, d = 1e9; L.forEach((q, i) => { const e2 = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (e2 < d) { d = e2; m = i; } }); return m; };
  const lt = t.luneta && c(t.luneta), hom2 = t.hombro2 && c(t.hombro2), esq = t.esq || [0, 3, 6], dl = esq.map((k, i) => c(i < 2 ? t.dlo.slice(k, esq[i + 1] + 1) : [...t.dlo.slice(k), t.dlo[0]])), dlo = lazo(...dl);
  const h1r = abs(h1[0]) < 1e-6; // ¿el hombro llega al eje por detrás? (berlina)
  let zagaW, zagaU; // cierre trasero del costado y de la parte alta
  if (hom2) zagaW = [eje(tr0, zf(hom2)), hom2]; else if (h1r) { zagaW = [eje(tr0, h1)]; zagaU = [eje(h1, lt[0]), lt]; } else { const k = cerca(lt, h1), un = C(h1, lt[k]); zagaW = [eje(tr0, lt[0]), lt.slice(0, k + 1), un]; zagaU = [un, lt.slice(k)]; }
  PINT(); panel(b, W, lazo(eje(h0, par[0].A), ...par[0].L, eje(par[0].E, par[1].A), ...par[1].L, eje(par[1].E, fr0), bajoF, n.aF, umb, n.aR, bajoR, ...zagaW, hom), { ...oW, hue: [faro, pil] });
  if (hom2) { // furgoneta: la zaga alta va con la carta envolvente
    const tz = R(0, 2.345), sup = C(tz, R(0.6, 2.335), R(0.8, 2.27)), ver = C(R(0.8, 2.27), S(2.5, 2.05), S(2.42, 1.7), h1);
    panel(b, U, lazo(hom, ver, sup, eje(tz, l1), lun, eje(l0, h0)), { ...oU, hue: [dlo] }); panel(b, domW(F, { zF, zR: 1.9, R: 0.85 }), lazo(ver, sup, eje(tz, zf(hom2)), hom2), { cu: 0.2, cv: 0.3, tolC: 0.006 });
  } else { const nv0 = b.nv; panel(b, U, lazo(hom, ...zagaU, eje(zf(lt), l1), lun, eje(l0, h0)), t.techoN ? { ...oU, cv: 0.075, hue: [dlo] } : { ...oU, hue: [dlo] }); if (t.techoN) for (let k = nv0; k < b.nv; k++) if (b.p[k * 3 + 1] > e.yCint + 0.17) { b.m[k * 4] = 0; b.c[k * 3] = b.c[k * 3 + 1] = b.c[k * 3 + 2] = 0.012; } }
  cinta(b, F, hom, 0.03, -0.004); // tapa bajo la unión de las dos cartas
  // Lunas opacas oscuras
  vid(); b.rueda = [e.yCint, t.cab[0], t.cab[1], 3]; panel(b, U, lazo(lun, eje(l1, l0)), { cu: 0.2, cv: 0.16, off: -0.004, tolC: 0.006 }); panel(b, W, dlo, { cu: 0.3, cv: 0.16, off: -0.004, tolC: 0.006 }); if (lt) panel(b, h1r ? U : W, lazo(lt, eje(zfi(lt), lt[0])), { cu: 0.2, cv: 0.16, off: -0.004, tolC: 0.006 }); b.rueda = [0, 0, 0, 0];
  b.mat(0x0c0c0d, 0.5); for (const z of t.pilares) { const ys = L => L.map(p => p[1]); const L = C(S(z, min(...ys(dlo)) + 0.012), S(z - 0.02, 1.2 * 0.5 + 0.5 * max(...ys(dlo))), S(z - 0.05, max(...ys(dlo.filter(p => abs(p[2] - z) < 0.6))) - 0.012)); cinta(b, F, L, z === t.pilares[0] ? 0.075 : 0.05, 0.001); }
  b.mat(0x101011, 0.4); cinta(b, F, dl[0], 0.018, 0.003);
  // Juntas de puertas y tiradores
  b.mat(0x070707, 0.9); t.puertas.forEach(([z, y], i) => { const a = i === 2 && e.rArco && !t.furgon ? [S(z - 0.17, yn), S(z - 0.13, yn + 0.2), S(z - 0.02, y - 0.2), S(z + 0.04, y)] : [S(z, yn), S(z - 0.015, (yn + y) / 2), S(z, y)]; cinta(b, F, C(...a), 0.0085, 0.006); });
  { const x = pi[0] - 0.015, ya = max(pi[1] - 0.07, yn + 0.18); if (tipo !== 'furgoneta') { cinta(b, F, C(R(0, ya), R(x * 0.7, ya), R(x - 0.03, ya + 0.02)), 0.0085, 0.005); cinta(b, F, C(R(x - 0.03, ya + 0.02), R(x, pi[1])), 0.0085, 0.005); cinta(b, F, C(R(x, pi[2]), R(x, pi[2] + 0.06)), 0.0085, 0.005); b.mat(0x141517, 0.6); cinta(b, F, C(R(0, yn + 0.045), R(0.45, yn + 0.045), R(0.62, yn + 0.02)), 0.09, 0.004); { const y = 0.5 * (yn + t.faro[1]); b.mat(0x08080a, 0.5); cinta(b, F, C(V(0.7, y - 0.075), V(0.735, y), V(0.755, y + 0.075)), 0.085, 0.004); } b.mat(ROJO, 0.3, 0, LUZ.PILOTO); cinta(b, F, C(R(0.6, yn + 0.1), R(0.74, yn + 0.1)), 0.03, 0.004); } }
  if (tipo === 'furgoneta') { cinta(b, F, C(S(-0.62, 1.32), S(1.8, 1.32)), 0.02); cinta(b, F, C(R(0, 0.7), R(0, 1.4), R(0, 2.25)), 0.008); }
  PINT(); for (const z of tipo === 'furgoneta' ? [-0.78, -0.45] : t.furgon ? [0.2, 0.5] : [t.pilares[0] - 0.13, t.puertas[2][0] - 0.09]) { const p = S(z, t.tir); caja(b, p[0] + 0.012, p[1], z, 0.022, 0.022, 0.17, 0, 1); }
  // Parrillas, faros, pilotos
  par.forEach((p, i) => { b.mat(0x08080a, 0.45, 0.1); panel(b, W, lazo(...p.L, eje(p.E, p.A)), { cu: 0.3, cv: 0.2, off: -0.012, tolC: 0.01 }); const [ya, yb2, w] = t.parr[i]; b.mat(i ? 0x1a1b1d : CROMO, i ? 0.5 : 0.2, i ? 0 : 0.9); const nn = i ? 3 : 1; for (let k = 1; k <= nn; k++) { const y = lerp(ya, yb2, k / (nn + 1)); cinta(b, F, C(V(0, y), V(w / 2, y), V(w * 0.95, y)), i ? 0.022 : 0.014, 0.001); } });
  // Faro: carcasa negra tras el cristal, dos proyectores, luz diurna de led por el borde de arriba e intermitente fino por el de abajo
  b.mat(0x0a0c0f, 0.05, 0); panel(b, W, faro, { cu: 0.3, cv: 0.2, off: -0.003, tolC: 0.008 }); const lz = (a, k) => V(lerp(fa[0], fa[3], a), lerp(fa[1], fa[2], k)), cuad = p => { const id = p.map(q => { const N = [0, 0, 0]; F.grad(q[0], q[1], q[2], N); return b.v(q[0] + N[0] * 0.004, q[1] + N[1] * 0.004, q[2] + N[2] * 0.004, ...N); }); b.q(...id); };
  for (const [a0, a1] of [[0.16, 0.46], [0.56, 0.88]]) { b.mat(0x3a4047, 0.2, 0.7); cuad([lz(a0 - 0.05, 0.12), lz(a1 + 0.05, 0.12), lz(a1 + 0.05, 0.74), lz(a0 - 0.05, 0.74)]); b.mat(0xdfe6ee, 0.08, 0.1, LUZ.FARO); cinta(b, F, C(lz(a0, 0.43), lz(a1, 0.43)), (fa[2] - fa[1]) * 0.42, 0.0055); }
  b.mat(0xf4f8ff, 0.2, 0, LUZ.DIURNA); cinta(b, F, C(V(fa[0] + 0.012, fa[2] - 0.012), V(fa[3], (fa[2] + fa[6]) / 2 - 0.013), S(fa[5] - 0.05, fa[6] - 0.016)), 0.013, 0.003); b.mat(AMBAR, 0.25, 0, LUZ.DER); cinta(b, F, C(V(fa[3] - 0.02, fa[1] + 0.006), S(fa[4], fa[1] + 0.04)), 0.014, 0.002);
  // Piloto: cristal rojo oscuro, firma de led, freno, intermitente y marcha atrás
  b.mat(0x4c060b, 0.08, 0, LUZ.NADA); panel(b, W, pil, { cu: 0.3, cv: 0.2, off: -0.002, tolC: 0.008 });
  { const X = a => lerp(pi[0], 0.95 * abs(pp[2][0]), a), Y = k => lerp(pi[1], pi[2], k), cj = (a0, a1, k0, k1) => cuad([R(X(a0), Y(k0)), R(X(a1), Y(k0)), R(X(a1), Y(k1)), R(X(a0), Y(k1))]);
    b.mat(0x8a0b11, 0.2, 0, LUZ.PILOTO); if (vert) { cinta(b, F, C(R(X(0.14), Y(0.12)), R(X(0.14), Y(0.9)), R(X(0.7), Y(0.93))), 0.016, 0.005); b.mat(0x8a0b11, 0.2, 0, LUZ.FRENO); cj(0.32, 0.72, 0.55, 0.84); b.mat(AMBAR, 0.25, 0, LUZ.DER); cj(0.32, 0.72, 0.34, 0.5); b.mat(0xb8bcc0, 0.15, 0.2, LUZ.ATRAS); cj(0.32, 0.72, 0.16, 0.3); }
    else { cinta(b, F, C(R(X(0.06), Y(0.84)), R(X(0.7), Y(0.84)), S(pi[3] - 0.13, Y(0.8))), 0.016, 0.005); b.mat(0x8a0b11, 0.2, 0, LUZ.FRENO); cj(0.08, 0.6, 0.4, 0.7); b.mat(AMBAR, 0.25, 0, LUZ.DER); cj(0.32, 0.62, 0.1, 0.32); b.mat(0xb8bcc0, 0.15, 0.2, LUZ.ATRAS); cj(0.08, 0.28, 0.1, 0.32); } }
  // Bajos negros: paragolpes, estribera, pasos de rueda y suelo
  b.mat(PLAST, 0.75); const yb = t.yb, bF0 = V(0, yb), bR0 = R(0, yb), z1 = zfi(g.aF)[2], z2 = g.aR[0][2];
  panel(b, W, lazo(bajoF, C(zfi(n.aF), zfi(g.aF)), C(zfi(g.aF), S(z1 - 0.12, yb), V(0.6, yb), bF0), eje(bF0, fr0)), { cu: 0.3, cv: 0.3, tolC: 0.01 });
  panel(b, W, lazo(umb, C(zfi(n.aR), zfi(g.aR)), C(zfi(g.aR), S(0, yb), g.aF[0]), C(g.aF[0], n.aF[0])), { cu: 0.6, cv: 0.3, tolC: 0.01 });
  panel(b, W, lazo(bajoR, C(n.aR[0], g.aR[0]), C(g.aR[0], S(z2 + 0.12, yb), R(0.6, yb), bR0), eje(bR0, tr0)), { cu: 0.3, cv: 0.3, tolC: 0.01 });
  if (t.plasArco) for (const z of e.ejes) cinta(b, F, arco(F, z, e.yEje - 0.005, e.rArco + 0.02, yn, 12, 0.004), 0.05, 0.003);
  b.mat(0x070708, 0.95); const xW = t.via / 2 + t.an; for (const z of e.ejes) { const mk = b.marca(); torno(b, [[xW - 0.02, e.rArco + 0.012], [xW - 0.32, e.rArco + 0.012], [xW - 0.32, 0.05]], 10, { a0: -PI * 0.7, a1: PI * 0.7 }); b.transforma(mk, M4(0, e.yEje, z)); }
  { const a = [[0, yb + 0.03, bF0[2] + 0.1], [0.62, yb + 0.03, bF0[2] + 0.16], [0.62, yb + 0.03, bR0[2] - 0.12], [0, yb + 0.03, bR0[2] - 0.08]].map(p => b.v(...p, 0, -1, 0)); b.q(...a); }
  // Retrovisor
  { const [z, y, al] = t.retro, x = S(z, y)[0]; PINT(); const h = al ? 0.13 : 0.062; rejilla(b, (u, v) => { const a = u * 2 * PI, q = v * PI / 2, r = Math.pow(sin(q), 0.75), sp = (s, p) => sign(s) * Math.pow(abs(s), p); return [x + 0.125 + sp(cos(a), 0.75) * 0.09 * r, y + 0.03 + sp(sin(a), 0.75) * h * r, z - 0.085 * cos(q)]; }, 10, 3); b.mat(0x6d7880, 0.05, 0.9); const id = []; for (let k = 0; k < 10; k++) { const a = k / 10 * 2 * PI, sp = (s, p) => sign(s) * Math.pow(abs(s), p); id.push(b.v(x + 0.125 + sp(cos(a), 0.75) * 0.09, y + 0.03 + sp(sin(a), 0.75) * h, z, 0, 0, 1)); } for (let k = 1; k < 9; k++) b.to(id[0], id[k], id[k + 1]); b.mat(PLAST, 0.6); caja(b, x + 0.02, y - 0.01, z - 0.03, 0.12, 0.03, 0.05, 0); }
  if (t.barras) { b.mat(0x8e9398, 0.3, 0.8); tubo(b, [F.T(0.6, 0.0), F.T(0.6, 0.12), F.T(0.6, 1.3), F.T(0.59, 1.45)].map((p, i) => [p[0], p[1] + (i % 3 ? 0.045 : 0), p[2]]), 0.014, 5, { pasos: 6 }); }
  ruedaTrafico(b, t.via / 2, t.rN, zF, t.rN, t.an, true, 20, false, false, t.llanta); ruedaTrafico(b, t.via / 2, t.rN, zR, t.rN, t.an, false, 20, false, false, t.llanta);
  b.espejo();
  // Matrículas y piezas centrales
  for (const [y, f] of [[t.matD, -1], [t.matT, 1]]) { const z = (f < 0 ? V(0, y) : R(0, y))[2] + f * 0.014; b.mat(0xf0f1ee, 0.5); caja(b, 0, y, z, 0.52, 0.11, 0.012, 0); placa(b, y, z, f); }
  { const ins = (y, f) => { const p = f < 0 ? V(0, y) : R(0, y), m = b.marca(); b.mat(0xcfd3d7, 0.15, 0.9); torno(b, [[-0.01, 0.052], [0.012, 0.048], [0.008, 0.03], [0.008, 0.0001]], 14); b.transforma(m, M4(0, y, p[2] + f * 0.006, 0, f < 0 ? PI / 2 : -PI / 2, 0, 1, 1, 1.25)); }; ins((t.parr[0][0] + t.parr[0][1]) / 2 + 0.01, -1); ins(t.furgon ? 1.06 : (pi[1] + pi[2]) / 2 + (vert ? 0.02 : 0.03), 1);
    if (!t.furgon) { const a = F.T(0, zf(lt)[2] - (h1r ? 0.12 : 0.22)); b.mat(t.techoN ? 0x0c0c0d : 0xffffff, 0.3, 0.1, 0, t.techoN ? 0 : 1); tubo(b, [[0, a[1] - 0.01, a[2] - 0.06], [0, a[1] + 0.022, a[2]], [0, a[1] + 0.05, a[2] + 0.055]], u => [0.022 * (1.05 - u), 0.05 * (1.1 - u)], 6, { pasos: 3 }); }
    if (lt && !h1r) { const y0 = lt[0][1] + 0.025; b.mat(0x0a0a0b, 0.6); cinta(b, F, C(R(0.02, y0), R(-0.2, y0 + 0.03), R(-0.42, y0 + 0.035)), 0.018, 0.012); } }
  b.mat(0xd0121a, 0.25, 0, LUZ.FRENO); if (lt && !h1r) { const p = R(0, max(...lt.map(q => q[1])) + 0.018); caja(b, 0, p[1], p[2] + 0.008, 0.3, 0.014, 0.02, 0); }
  extra?.(b, F, t); return escala(b, k);
}
// Escala uniforme de todo lo construido (ruedas y datos de cabina incluidos)
function escala(b, k) { if (k === 1) return b; for (let i = 0; i < b.p.length; i++) b.p[i] *= k; for (let i = 0; i < b.w.length; i += 4) if (b.w[i + 3] === 5) b.w[i + 1] *= k; else for (let j = 0; j < 3; j++) b.w[i + j] *= k; return b; }
// LOD lejano (~200-280 triángulos): estaciones transversales con color por cara
function turismoLejos(tipo, extra, k = 1) {
  const F = new Forma(FORMAS[tipo]), t = TRAZOS[tipo], e = F.e, [zl0, zl1, zt1, zt0, yc, yv] = LEJOS[tipo], b = new Buf(), zN = F.V(0, 0.5)[2], zT = F.R(0, 0.5)[2], fur = !!t.furgon, ber = tipo === 'berlina', yb = t.yn - 0.03, yH = yc - 0.13;
  const Z = [zN + 0.17, lerp(zN + 0.17, zl0, 0.45), zl0, zl1, t.pilares[0] ?? -0.7, zt1, zt0, ...(ber ? [zT - 0.16] : [])], N = [0, 0, 0], cab = z => z > zl0 + 0.01 && z < zt0 - 0.01, S = F.S.bind(F), yh = z => (cab(z) ? yH : min(yH, F.T(0.55, z)[1] - 0.03));
  const col = z => [S(z, yb), S(z, yh(z)), cab(z) ? S(z, yc) : F.T(0.8 * S(z, yh(z))[0], z), cab(z) ? S(z, yv) : F.T(0.4, z), F.T(0, z)];
  const v = p => { F.grad(p[0], p[1], p[2], N); return b.v(p[0], p[1], p[2], N[0], N[1], N[2]); }, q = (A, B, C, D) => b.q(v(A), v(B), v(C), v(D)), nada = [0, 0, 0, 0], luna = [e.yCint, t.cab[0], t.cab[1], 3], pint = () => { b.rueda = nada; b.mat(0xffffff, 0.32, 0.12, 0, 1); }, vid = () => { b.rueda = luna; b.mat(VIDRIO, 0.06); }, /* lunas con el mismo interior trazado que de cerca: sin salto al cambiar de detalle */ K = Z.map(col);
  for (let i = 0; i < Z.length - 1; i++) for (let j = 0; j < 4; j++) { const neg = t.techoN && j === 3 && i >= 3; const lu = i === 2, lt = !fur && Z[i] === zt1 && j > 1, ven = j === 2 && i >= 3 && Z[i + 1] <= zt1 + 0.01 && !(fur && i > 3); if ((lu && j > 1) || lt || ven) vid(); else if (neg) { b.rueda = nada; b.mat(0x0c0c0d, 0.35); } else pint(); q(K[i][j], K[i + 1][j], K[i + 1][j + 1], K[i][j + 1]); }
  b.rueda = nada;
  // Tapas delantera y trasera con luces
  for (const f of [-1, 1]) {
    const E = f < 0 ? K[0] : K[K.length - 1], X = (x, y) => (f < 0 ? F.V(x, y) : F.R(x, y)), y1 = f < 0 ? t.faro[1] : t.pil[1], z = E[1][2], y2 = min(f < 0 ? t.faro[2] + 0.02 : t.pil[2], E[1][1] - 0.01), ym = f < 0 ? min(yb + 0.19, y1 - 0.08) : yb + 0.1, xl = f < 0 ? 0.5 : max(0.55, min(t.pil[0], 0.74));
    const P = [yb, ym, y1, y2].map((y, k) => [X(0, y), X(xl, y), S(z, y)]), fila = (k, m0, m1) => { m0(); q(P[k][0], P[k][1], P[k + 1][1], P[k + 1][0]); m1(); q(P[k][1], P[k][2], P[k + 1][2], P[k + 1][1]); }, neg = () => b.mat(f < 0 ? 0x101113 : PLAST, 0.6);
    fila(0, neg, f < 0 ? pint : neg); fila(1, pint, pint); fila(2, f < 0 ? neg : pint, () => b.mat(f < 0 ? 0xdfe6ee : ROJO, 0.2, 0, f < 0 ? LUZ.FARO : LUZ.FRENO));
    pint(); q(P[3][0], P[3][1], E[3], E[4]); q(P[3][1], P[3][2], E[2], E[3]);
    b.mat(0xe9eae7, 0.5); const ym2 = f < 0 ? t.matD : t.matT, zm = X(0, ym2)[2] + f * 0.03; b.q(...[[0, -0.055], [0.26, -0.055], [0.26, 0.055], [0, 0.055]].map(p => b.v(p[0], ym2 + p[1], zm, 0, 0, f))); }
  b.mat(0x050506, 0.95); { const a = [[0, yb, zN + 0.25], [0.8 * K[2][0][0], yb, zN + 0.25], [0.8 * K[2][0][0], yb, zT - 0.25], [0, yb, zT - 0.25]].map(p => b.v(...p, 0, -1, 0)); b.q(...a); }
  const x = S(0, yH)[0] + 0.012 - t.an * 0.5; for (const z of e.ejes) ruedaTrafico(b, x, t.rN, z, t.rN * 1.03, t.an * 0.5, z < 0, 7, true);
  b.espejo(); extra?.(b, F, t); return escala(b, k);
}

// ───────────────────────────── 13. Vehículos de caja: autobús, camión, tranvía ─────────────────────────────
// Misma interfaz que Forma, pero con costados casi verticales, techo por perfil y frontales inclinables
class FormaCaja extends Forma {
  constructor(e) { super({ ...JUG, ...e, capo: 0, ancho: 0, morro: e.del, zaga: e.tras, sMorro: e.sDel ?? 0.05, sZaga: e.sDel ?? 0.05, nervio: null, valle: null, domo: null }); this.top = curva(e.alto, 0.05); }
  f(x, y, z) {
    const e = this.e, ax = abs(x), p = Math.pow(ax / e.medio, 2.4); if (!this.top) return 1;
    let lo = smax(smax(ax - e.medio - this.sec(y), (this.front(y) + e.planoF * p - z) * 0.95, e.kF), (z - this.rear(y) + e.planoR * p) * 0.95, e.kR);
    return smax(lo, y - this.top(z) + e.corona * p, e.kT);
  }
}
// Texto de puntos LED (fuente 5x7) sobre un plano; u,v = ejes del plano. Dos triángulos por tramo horizontal encendido
const F57 = { '0': 'e9999e', '1': '26222f', '2': 'e1168f', '3': 'e1611e', '4': '99f111', '5': 'f8e11e', '6': '68e996', '7': 'f12444', '8': '696996', '9': '699716', A: '699f99', B: 'e9e99e', C: '788887', D: 'e9999e', E: 'f8e88f', I: '722227', K: '9acca9', L: '88888f', M: '9ff999', N: '9ddbb9', F: 'f8e888', G: '788b97', H: '99f999', J: '111196', P: 'e99e88', W: '999ff9', Y: '99711e', Z: 'f1248f', O: '699996', R: 'e99ea9', S: '78611e', T: '722222', U: '999996', V: '999966', X: '996699', '-': '00f000', ' ': '000000' };
function textoLED(b, txt, x, y, z, alto, dirX, nz) {
  const px = alto / 6, w = txt.length * 5 * px; let cx = -w / 2;
  for (const ch of txt) { const g = F57[ch] || F57[' ']; for (let r = 0; r < 6; r++) { const n = parseInt(g[r], 16); for (let k = 0; k < 4; k++) if (n & (8 >> k)) { let k2 = k; while (k2 < 3 && n & (8 >> (k2 + 1))) k2++; const X0 = cx + k * px, X1 = cx + (k2 + 0.82) * px, Y1 = y + alto / 2 - r * px, Y0 = Y1 - px * 0.82; b.q(...[[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]].map(p => b.v(x + p[0] * dirX, p[1], z, 0, 0, nz))); k = k2; } } cx += 5 * px; }
}
const lazoR = (F, pts, r) => { // polígono de esquinas redondeadas en vista lateral [z,y]
  const o = [], n = pts.length; pts.forEach((p, i) => { const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], u = [a[0] - p[0], a[1] - p[1]], v = [c[0] - p[0], c[1] - p[1]], lu = hypot(...u), lv = hypot(...v), q = min(r, lu / 2, lv / 2); for (let k = 0; k <= 2; k++) { const t = k / 2, A = [p[0] + u[0] / lu * q * (1 - t) ** 2 + v[0] / lv * q * t * t, p[1] + u[1] / lu * q * (1 - t) ** 2 + v[1] / lv * q * t * t]; o.push(F.S(A[0], A[1])); } }); o.s = o.map(() => false); return o;
};
const rectR = (F, z0, z1, y0, y1, r = 0.06) => lazoR(F, [[z0, y0], [z1, y0], [z1, y1], [z0, y1]], r);

const BUS = { ejes: [-2.95, 2.95], medio: 1.275, sec: [[0.2, -0.05], [0.5, -0.008], [0.9, 0], [1.6, 0], [2.6, -0.045], [3.2, -0.085]], del: [[0.2, -5.6], [0.45, -5.7], [0.9, -5.72], [1.3, -5.71], [2.2, -5.62], [2.9, -5.5], [3.2, -5.4]], tras: [[0.2, 6.18], [0.6, 6.26], [1.6, 6.27], [2.6, 6.22], [3.2, 6.12]], alto: [[-5.8, 3.05], [-5, 3.08], [6.3, 3.08]], planoF: 0.2, planoR: 0.06, kF: 0.4, kR: 0.28, kT: 0.28, corona: 0.03, yEje: 0.48, rArco: 0.54 };
function autobus() {
  const F = new FormaCaja(BUS), b = new Buf(), S = (z, y) => F.S(z, y), V = (x, y) => F.V(x, y), R = (x, y) => F.R(x, y), T = (x, z) => F.T(x, z, 1.5), C = (...p) => trazo(F, p, 0.004, 8), eje = (a, q) => { const r = [a, q]; r.cos = true; return r; }, W = domW(F, { zF: -4.7, zR: 5.2, R: 1.15 }), U = domU(F, { y0: 1.9, R: 1.2 });
  const yb = 0.36, yr = 1.02, yt = 2.86, BL = 0xf2f2ef, tc = { tolC: 0.012 }, zf = p => p[p.length - 1];
  const lado = der => { // der: lado derecho, con puertas
    const mk = b.marca(), aF = arco(F, -2.95, 0.48, 0.54, yb, 12, 0.006), aR = arco(F, 2.95, 0.48, 0.54, yb, 12, 0.006), f0 = V(0, yb), r0 = R(0, yb), f1 = V(0, yr), r1 = R(0, yr), f2 = V(0, yt), r2 = R(0, yt);
    const bF = C(zf(aF), S(-4.4, yb), V(0.7, yb), f0), bM = C(aF[0], S(0, yb), zf(aR)), bR = C(aR[0], S(5, yb), R(0.7, yb), r0), med = C(f1, V(0.7, yr), S(-4.6, yr), S(0, yr), S(5, yr), R(0.7, yr), r1), sup = C(f2, V(0.7, yt), S(-4.6, yt), S(0, yt), S(5, yt), R(0.7, yt), r2);
    const puertas = der ? [[-4.98, -3.78], [-0.6, 0.62]] : [], hp = puertas.map(([a, c]) => rectR(F, a, c, 0.42, 2.58, 0.05)), hpB = puertas.map(([a, c]) => rectR(F, a, c, 0.42, yr, 0.001));
    // Franja inferior con la librea (color por instancia) y superior blanca, ventanas corridas
    b.mat(0xffffff, 0.35, 0.05, 0, 1); const luzF = lazo(C(V(0.62, 0.6), V(0.98, 0.62)), C(V(0.98, 0.62), S(-5.2, 0.7), S(-5.16, 0.86)), C(S(-5.16, 0.86), V(1.0, 0.82), V(0.66, 0.78)), C(V(0.66, 0.78), V(0.62, 0.6))), luzR = lazo(C(R(0.98, 0.55), R(1.12, 0.55)), C(R(1.12, 0.55), R(1.12, 0.98)), C(R(1.12, 0.98), R(0.98, 0.98)), C(R(0.98, 0.98), R(0.98, 0.55)));
    let inf = lazo(eje(f1, f0), bF, aF, bM, aR, bR, eje(r0, r1), med); panel(b, W, inf, { cu: 0.5, cv: 0.35, ...tc, hue: [luzF, luzR, ...puertas.map(([a, c]) => rectR(F, a, c, 0.42, yr - 0.004, 0.001))] });
    const vF = lazo(C(V(0, 1.1), V(0.7, 1.1), V(1.06, 1.12)), C(V(1.06, 1.12), S(-5.12, 1.2)), C(S(-5.12, 1.2), S(-5.02, 2.4), S(-5.05, 2.78)), C(S(-5.05, 2.78), V(0.7, 2.8), V(0, 2.8)), eje(V(0, 2.8), V(0, 1.1)));
    const vT = lazo(C(R(0, 1.75), R(0.95, 1.75)), C(R(0.95, 1.75), R(0.92, 2.5)), C(R(0.92, 2.5), R(0, 2.5)), eje(R(0, 2.5), R(0, 1.75)));
    const vs = der ? [[-3.68, -0.7], [0.72, 5.55]] : [[-4.9, 5.55]], hv = vs.map(([a, c]) => rectR(F, a, c, 1.14, 2.5, 0.09)), hp2 = puertas.map(([a, c]) => rectR(F, a, c, yr + 0.004, 2.58, 0.001));
    b.mat(0xffffff, 0.35, 0.05, 0, 1);
    panel(b, W, lazo(med, eje(r1, R(0, 1.75)), C(R(0, 1.75), R(0.95, 1.75)), C(R(0.95, 1.75), R(0.92, 2.5)), C(R(0.92, 2.5), R(0, 2.5)), eje(R(0, 2.5), r2), sup, eje(f2, V(0, 2.8)), C(V(0, 2.8), V(0.7, 2.8), S(-5.05, 2.78)), C(S(-5.05, 2.78), S(-5.02, 2.4), S(-5.12, 1.2)), C(S(-5.12, 1.2), V(1.06, 1.12)), C(V(1.06, 1.12), V(0.7, 1.1), V(0, 1.1)), eje(V(0, 1.1), f1)), { cu: 0.5, cv: 0.4, ...tc, hue: [...hv, ...hp2] });
    b.mat(VIDRIO, 0.06); for (const h of [vF, vT]) { b.rueda = h === vF ? [1.12, 1.92, -4.5, 3] : [0, 0, 0, 0]; panel(b, W, h, { cu: 0.35, cv: 0.4, off: -0.006, ...tc }); }
    b.rueda = [0, 0, 0, 4]; b.mat(0x1c1a16, 0.06, 0, LUZ.INTERIOR); for (const h of hv) panel(b, W, h, { cu: 0.6, cv: 0.5, off: -0.006, ...tc }); b.rueda = [0, 0, 0, 0];
    b.mat(0x090a0b, 0.4); for (const [a, c] of vs) { const n = round((c - a) / 1.45); for (let k = 1; k < n; k++) { const z = lerp(a, c, k / n); cinta(b, F, C(S(z, 1.15), S(z, 2.49)), 0.06, 0.002); } cinta(b, F, C(S(a + 0.05, 2.22), S(c - 0.05, 2.22)), 0.03, 0.001); }
    hp.forEach((h, i) => { const [a, c] = puertas[i], m = (a + c) / 2; b.rueda = [0, 0, 0, 4]; b.mat(0x1c1a16, 0.06, 0, LUZ.INTERIOR); panel(b, W, h, { cu: 0.4, cv: 0.6, off: -0.035, ...tc }); b.rueda = [0, 0, 0, 0]; b.mat(0x0c0d0e, 0.5); cinta(b, F, C(S(a, yr), S(c, yr)), 0.04, 0.003); for (const z of [a + 0.03, m, c - 0.03]) cinta(b, F, C(S(z, 0.44), S(z, 2.56)), 0.07, -0.03); for (const y of [0.47, 2.54]) cinta(b, F, C(S(a + 0.03, y), S(c - 0.03, y)), 0.07, -0.03); b.mat(0xd8b021, 0.5); for (const s of [-0.12, 0.12]) cinta(b, F, C(S(m + s, 0.95), S(m + s, 1.55)), 0.025, -0.01); });
    b.mat(0x9fa8ae, 0.12, 0.5); panel(b, W, luzF, { cu: 0.4, cv: 0.3, off: -0.004, ...tc }); b.mat(0xf4f8ff, 0.15, 0, LUZ.FARO); cinta(b, F, C(V(0.7, 0.7), V(0.9, 0.71)), 0.1, 0.002); b.mat(AMBAR, 0.3, 0, LUZ.DER); cinta(b, F, C(V(1.0, 0.73), S(-5.22, 0.78)), 0.09, 0.002);
    b.mat(0x7d0a10, 0.2, 0, LUZ.PILOTO); panel(b, W, luzR, { cu: 0.4, cv: 0.3, off: -0.004, ...tc }); b.mat(0xe0141c, 0.25, 0, LUZ.FRENO); cinta(b, F, C(R(1.0, 0.88), R(1.1, 0.88)), 0.13, 0.004); b.mat(AMBAR, 0.3, 0, LUZ.DER); cinta(b, F, C(R(1.0, 0.72), R(1.1, 0.72)), 0.1, 0.004);
    b.mat(0x2a2b2d, 0.5); cinta(b, F, med, 0.022, 0.007); b.mat(0xf2f2ef, 0.4); cinta(b, F, C(S(-4.95, 1.055), S(0, 1.055), S(5.6, 1.055)), 0.045, 0.004); b.mat(0xffffff, 0.4, 0, 0, 1); cinta(b, F, sup, 0.05, -0.006);
    // Techo, bajos, pasos de rueda, ruedas
    b.mat(BL, 0.4); panel(b, U, lazo(sup, eje(r2, T(0, 5.9)), eje(T(0, 5.9), T(0, -5.2)), eje(T(0, -5.2), f2)), { cu: [-5.45, -5.3, -5.1, -4.8, -4.2, -2, 1, 4, 5.3, 5.6, 5.8, 6, 6.1], cv: 0.17, ...tc });
    b.mat(0x0b0b0c, 0.9); const p1 = [[0, yb + 0.02, -5.55], [1.1, yb + 0.02, -5.3], [1.1, yb + 0.02, 5.9], [0, yb + 0.02, 6.2]].map(p => b.v(...p, 0, -1, 0)); b.q(...p1); for (const z of BUS.ejes) { const m = b.marca(); torno(b, [[1.27, 0.55], [0.85, 0.55], [0.85, 0.05]], 10, { a0: -PI * 0.7, a1: PI * 0.7 }); b.transforma(m, M4(0, 0.48, z)); }
    ruedaTrafico(b, 1.1, 0.48, -2.95, 0.48, 0.14, true, 16, false, true); ruedaTrafico(b, 1.1, 0.48, 2.95, 0.48, 0.14, false, 16, false, true);
    b.mat(0x141517, 0.5); caja(b, 1.42, 2.25, -5.62, 0.16, 0.42, 0.14, 0.03); tubo(b, [[1.0, 2.75, -5.4], [1.3, 2.72, -5.62], [1.42, 2.5, -5.64]], 0.02, 5, { pasos: 4 });
    // Carenado de climatización
    if (!der) return b.transforma(mk, M4(0, 0, 0, 0, 0, 0, -1, 1, 1)); 
  };
  lado(true); { const mk = b.marca(); lado(false); for (let k = mk[0]; k < b.nv; k++) { if (b.m[k * 4 + 3] === LUZ.DER) b.m[k * 4 + 3] = LUZ.IZQ; if (b.w[k * 4 + 3]) b.w[k * 4] *= -1; } }
  b.mat(0xe4e4e1, 0.5); caja(b, 0, 3.13, 1.4, 1.7, 0.2, 2.6, 0.08); caja(b, 0, 3.11, -2.4, 1.5, 0.14, 1.5, 0.06);
  const zl = V(0, 2.62)[2] - 0.004; b.mat(0xffa51e, 0.4, 0, LUZ.FIJA); { const m = b.marca(); textoLED(b, '28 MURCIA', 0, 0, 0, 0.2, -1, -1); b.transforma(m, M4(0, 2.62, zl - 0.012, -0.165, 0, 0)); } const zr = R(0, 2.3)[2] + 0.004; textoLED(b, '28', 0, 2.33, zr, 0.2, 1, 1);
  for (const [z, f] of [[V(0, 0.5)[2] - 0.01, -1], [R(0, 0.75)[2] + 0.01, 1]]) { b.mat(0xf0f1ee, 0.5); caja(b, 0, f < 0 ? 0.5 : 0.75, z, 0.52, 0.11, 0.012, 0); placa(b, f < 0 ? 0.5 : 0.75, z, f); }
  b.mat(0x101113, 0.6); caja(b, 0, 1.2, R(0, 1.2)[2] + 0.004, 1.5, 0.5, 0.02, 0.005); return b;
}
function autobusLejos() {
  const F = new FormaCaja(BUS), b = new Buf(), N = [0, 0, 0], v = p => { F.grad(p[0], p[1], p[2], N); return b.v(p[0], p[1], p[2], ...N); }, q = (...p) => b.q(...p.map(v)), Y = [0.36, 1.05, 1.15, 2.5, 2.85], Z = [-5.2, -4.8, 5.4, 5.75], P = () => { b.rueda = [0, 0, 0, 0]; b.mat(0xffffff, 0.35, 0.05, 0, 1); }, B = P, G = () => { b.mat(0x1c1a16, 0.06, 0, LUZ.INTERIOR); b.rueda = [0, 0, 0, 4]; };
  for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { [P, B, i === 1 ? G : B, B][j](); q(F.S(Z[i], Y[j]), F.S(Z[i + 1], Y[j]), F.S(Z[i + 1], Y[j + 1]), F.S(Z[i], Y[j + 1])); }
  for (const f of [0, 1]) { const X = (x, y) => (f ? F.R(x, y) : F.V(x, y)), z = f ? Z[3] : Z[0]; for (let j = 0; j < 4; j++) { [P, B, G, f ? B : G][j](); q(X(0, Y[j]), X(0.8, Y[j]), X(0.8, Y[j + 1]), X(0, Y[j + 1])); if (f && j === 2) B(); q(X(0.8, Y[j]), F.S(z, Y[j]), F.S(z, Y[j + 1]), X(0.8, Y[j + 1])); } P(); b.mat(f ? ROJO : 0xf4f8ff, 0.2, 0, f ? LUZ.FRENO : LUZ.FARO); const a = [[0.75, 0.62], [1.02, 0.62], [1.02, 0.84], [0.75, 0.84]].map(p => { const w = X(p[0], p[1]); w[2] += f ? 0.02 : -0.02; return w; }); q(...a); B(); q(X(0, 2.85), X(0.8, 2.85), F.T(0.8, z, 1.5), F.T(0, z, 1.5)); q(X(0.8, 2.85), F.S(z, 2.85), F.T(0.8, z, 1.5), F.T(0.8, z, 1.5)); }
  B(); q(F.S(Z[0], 2.85), F.S(Z[3], 2.85), F.T(0.8, Z[3], 1.5), F.T(0.8, Z[0], 1.5)); q(F.T(0.8, Z[0], 1.5), F.T(0.8, Z[3], 1.5), F.T(0, Z[3], 1.5), F.T(0, Z[0], 1.5)); for (const z of BUS.ejes) ruedaTrafico(b, 1.22, 0.48, z, 0.5, 0.07, z < 0, 8, true); b.espejo(); b.mat(0xe4e4e1, 0.5); caja(b, 0, 3.13, 1.4, 1.7, 0.2, 2.6, 0); return b;
}

// Camión rígido: cabina avanzada + caja cerrada + chasis
const CAB = { zc: -2.5, ejes: [-2.35, 2.35], medio: 1.19, sec: [[0.4, -0.04], [0.8, 0], [1.5, 0], [2.6, -0.09]], del: [[0.4, -3.62], [0.7, -3.7], [1.2, -3.71], [1.6, -3.66], [2.4, -3.36], [2.8, -3.2]], tras: [[0.4, -1.72], [2.8, -1.76]], alto: [[-3.7, 2.55], [-3, 2.66], [-1.7, 2.7]], planoF: 0.16, planoR: 0.0, kF: 0.34, kR: 0.12, kT: 0.24, corona: 0.03 };
function camion(lejos) {
  const F = new FormaCaja(CAB), b = new Buf(), S = (z, y) => F.S(z, y), V = (x, y) => F.V(x, y), C = (...p) => trazo(F, p, lejos ? 0.03 : 0.004, 6), eje = (a, q) => { const r = [a, q]; r.cos = true; return r; }, W = domW(F, { zF: -2.8, zR: -1.9, R: 1.05 }), U = domU(F, { y0: 1.7, R: 1.1 }), o = lejos ? { cu: [-3.45, -3.1, -2.6], cv: 0.5, tolC: 0.05 } : { cu: 0.3, cv: 0.3, tolC: 0.012 }, zt = -1.8, aF = arco(F, -2.35, 0.47, 0.54, 0.62, lejos ? 3 : 12, 0.006), zf = p => p[p.length - 1];
  const f0 = V(0, 0.62), t0 = V(0, 2.44), s1 = S(zt, 2.44), s0 = S(zt, 0.62), sup = C(t0, V(0.75, 2.44), S(-2.95, 2.44), s1), lunaP = lazo(C(V(0, 1.42), V(0.7, 1.42), V(1.0, 1.44)), C(V(1.0, 1.44), V(0.96, 2.3)), C(V(0.96, 2.3), V(0.6, 2.32), V(0, 2.32)), eje(V(0, 2.32), V(0, 1.42))), ven = lazoR(F, [[-2.98, 1.5], [-2.02, 1.45], [-2.02, 2.28], [-2.78, 2.28]], lejos ? 0.001 : 0.07);
  b.mat(0xffffff, 0.35, 0.05, 0, 1); panel(b, W, lazo(C(f0, V(0.7, 0.62), S(-3.0, 0.62), zf(aF)), aF, C(aF[0], s0), C(s0, S(zt, 1.5), s1), sup, eje(t0, V(0, 2.32)), C(V(0, 2.32), V(0.6, 2.32), V(0.96, 2.3)), C(V(0.96, 2.3), V(1.0, 1.44)), C(V(1.0, 1.44), V(0.7, 1.42), V(0, 1.42)), eje(V(0, 1.42), f0)), { ...o, hue: [ven] }); panel(b, U, lazo(sup, C(s1, F.T(0.7, zt, 1.5), F.T(0, zt, 1.5)), eje(F.T(0, zt, 1.5), t0)), o);
  b.mat(VIDRIO, 0.06); b.rueda = [1.42, 1.98, -2.35, 3]; panel(b, W, lunaP, { ...o, off: -0.006 }); panel(b, W, ven, { ...o, off: -0.006 }); b.rueda = [0, 0, 0, 0];
  b.mat(0x0d0e10, 0.5); if (!lejos) { for (const y of [0.98, 1.08, 1.18]) cinta(b, F, C(V(0, y), V(0.8, y)), 0.06, 0.004); cinta(b, F, C(S(-2.98, 0.7), S(-3.0, 1.5)), 0.01); cinta(b, F, C(S(-1.98, 0.7), S(-1.98, 2.3)), 0.01); caja(b, 1.36, 1.95, -3.25, 0.2, 0.42, 0.1, 0.02); caja(b, 1.36, 1.6, -3.25, 0.2, 0.2, 0.1, 0.02); tubo(b, [[1.05, 2.25, -3.1], [1.3, 2.2, -3.25]], 0.015, 4, { pasos: 1 }); }
  caja(b, 0.55, 0.5, -3.55, 1.12, 0.26, 0.16, lejos ? 0 : 0.03); b.mat(0xf4f8ff, 0.15, 0, LUZ.FARO); { const p = V(0.9, 0.78); caja(b, 0.86, 0.78, p[2] + 0.02, 0.3, 0.15, 0.06, 0); } b.mat(AMBAR, 0.3, 0, LUZ.DER); { const p = V(1.08, 0.78); caja(b, 1.09, 0.78, p[2] + 0.02, 0.1, 0.15, 0.06, 0); }
  // Caja de carga con perfiles, chasis, luces traseras
  b.mat(0xe9e9e6, 0.55); caja(b, 0.61, 2.05, 1.25, 1.22, 2.35, 5.7, 0); b.mat(0xb9bcc0, 0.35, 0.8); if (!lejos) { for (const y of [0.89, 3.21]) caja(b, 1.215, y, 1.25, 0.03, 0.07, 5.72, 0); for (const z of [-1.59, 4.09]) caja(b, 1.215, 2.05, z, 0.035, 2.35, 0.06, 0); caja(b, 0.3, 2.05, 4.11, 0.03, 2.2, 0.03, 0); caja(b, 0.75, 1.6, 4.11, 0.6, 0.03, 0.03, 0); b.mat(0x35383c, 0.7); caja(b, 1.12, 0.62, 0.35, 0.05, 0.42, 1.9, 0); }
  b.mat(0xffffff, 0.5, 0, 0, 1); b.q(b.v(1.222, 1.25, -1.5, 1, 0, 0), b.v(1.222, 1.25, 4.0, 1, 0, 0), b.v(1.222, 1.72, 4.0, 1, 0, 0), b.v(1.222, 2.5, -1.5, 1, 0, 0));
  b.mat(0x141517, 0.85); caja(b, 0.28, 0.72, 1.0, 0.56, 0.22, 6.1, 0); caja(b, 0.55, 0.52, 4.02, 1.1, 0.12, 0.1, 0); b.mat(ROJO, 0.25, 0, LUZ.FRENO); caja(b, 0.98, 0.7, 4.06, 0.3, 0.14, 0.06, 0); b.mat(AMBAR, 0.3, 0, LUZ.DER); caja(b, 1.17, 0.7, 4.06, 0.09, 0.14, 0.06, 0);
  if (!lejos) { b.mat(0x0b0b0c, 0.9); const m = b.marca(); torno(b, [[1.14, 0.55], [0.8, 0.55], [0.8, 0.05]], 8, { a0: -PI * 0.55, a1: PI * 0.55 }); b.transforma(m, M4(0, 0.47, -2.35)); }
  for (const z of [-2.35, 2.35]) ruedaTrafico(b, lejos ? 1.08 : 1.0, 0.47, z, 0.47, lejos ? 0.08 : 0.14, z < 0, lejos ? 7 : 16, lejos, true); b.espejo(); if (!lejos) { b.mat(0xf0f1ee, 0.5); const zp = V(0, 0.62)[2] - 0.07; caja(b, 0, 0.62, zp, 0.52, 0.11, 0.012, 0); placa(b, 0.62, zp, -1); caja(b, 0, 0.66, 4.08, 0.52, 0.11, 0.012, 0); placa(b, 0.66, 4.08, 1); } return b;
}

// Escúter con motorista
function moto(lejos, reparto) {
  const b = new Buf(), sg = lejos ? 4 : 10, Rr = 0.24, zF = -0.66, zR = 0.62, ps = n => (lejos ? 2 : n), elip = (x, y, z, a, h, c, n = 12, m = 8) => { n = lejos ? 5 : n; m = lejos ? 3 : m; rejilla(b, (u, v) => { const p = u * 2 * PI, t = v * PI; return [x + a * sin(t) * cos(p), y + h * cos(t), z + c * sin(t) * sin(p)]; }, n, m); };
  const rueda = (z, dir) => { b.rueda = [0, Rr, z, dir ? 2 : 1]; const c = [0, Rr, z]; b.mat(0x0f0f10, 0.9); torno(b, lejos ? [[-0.05, Rr * 0.7], [0, Rr], [0.05, Rr * 0.7]] : [[-0.055, Rr * 0.68], [-0.06, Rr * 0.88], [-0.03, Rr], [0.03, Rr], [0.06, Rr * 0.88], [0.055, Rr * 0.68]], lejos ? 8 : 18, { c }); b.mat(0x1a1b1d, 0.6, 0.3); if (!lejos) for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const a0 = k / 5 * 2 * PI, P = (r, q) => [s * 0.047, Rr + r * cos(a0) - q * sin(a0), z + r * sin(a0) + q * cos(a0)], w = b.marca()[0]; b.mat(0xa4a8ad, 0.35, 0.8); b.q(...[P(0.02, -0.02), P(0.02, 0.02), P(Rr * 0.7, 0.014), P(Rr * 0.7, -0.014)].map(p => b.v(...p, s, 0, 0))); void w; } b.mat(lejos ? 0x8b8f94 : 0x17181a, 0.5, 0.4); for (const s of [-1, 1]) { const m = b.marca(); torno(b, [[lejos ? 0.05 : 0.03, Rr * 0.7], [0.03, 0.0001]], lejos ? 8 : 14, { c: [0, 0, 0] }); b.transforma(m, M4(0, Rr, z, 0, 0, 0, s, 1, 1)); if (s < 0) for (let k = m[0]; k < b.nv; k++) b.w[k * 4] = 0; } b.rueda = [0, 0, 0, 0]; };
  rueda(zF, true); rueda(zR, false); const PT = () => b.mat(0xffffff, 0.28, 0.1, 0, 1);
  // Carenado: escudo frontal, plataforma, cola
  const pun = (t, a, c) => sqrt(max(1 - (t < a ? (1 - t / a) ** 2 : t > 1 - c ? ((t - 1 + c) / c) ** 2 : 0), 0.004)); /* remata en redondo los extremos de un tubo */ PT(); tubo(b, [[0, 0.33, -0.5], [0, 0.45, -0.535], [0, 0.65, -0.55], [0, 0.86, -0.485], [0, 1.03, -0.41]], t => [(lejos ? 1 : pun(t, 0.16, 0.12)) * lerp(0.155, 0.205, sin(t * PI)), (lejos ? 1 : pun(t, 0.16, 0.12)) * lerp(0.05, 0.082, t)], sg + (lejos ? 0 : 2), { arr: [0, 0, 1], pasos: ps(11) }); tubo(b, [-0.35, 0.05, 0.45, 0.85].map(q => [0, Rr + 0.285 * cos((q - 0.35) * 1.75), zF + 0.285 * sin((q - 0.35) * 1.75)]), t => [0.07 - 0.02 * (2 * t - 1) ** 2, 0.016], sg, { pasos: ps(10) });
  tubo(b, [[0, 0.4, 0.085], [0, 0.53, 0.14], [0, 0.63, 0.29], [0, 0.69, 0.52], [0, 0.73, 0.78], [0, 0.75, 0.95]], t => { const k = lejos ? 1 : pun(t, 0.13, 0.08); return [k * lerp(0.168, 0.08, t * t), k * lerp(0.135, 0.05, t)]; }, sg + (lejos ? 0 : 2), { pasos: ps(12) }); if (!lejos) { b.mat(0x0c0c0d, 0.6); for (const s of [-1, 1]) tubo(b, [[s * 0.155, 0.6, 0.3], [s * 0.147, 0.645, 0.52], [s * 0.115, 0.685, 0.8]], 0.007, 4, { pasos: 5, tapas: false }); }
  b.mat(0x141517, 0.7); tubo(b, [[0, 0.32, -0.5], [0, 0.29, -0.2], [0, 0.3, 0.15], [0, 0.36, 0.5]], t => [0.16, 0.06], sg, { pasos: ps(6) }); tubo(b, [[0, 0.76, 0.08], [0, 0.8, 0.3], [0, 0.82, 0.55], [0, 0.85, 0.82]], t => [0.145 - 0.05 * t, 0.05], sg, { pasos: ps(8) }); b.mat(0x55585c, 0.4, 0.7); if (!lejos) tubo(b, [[0.13, 0.27, 0.2], [0.14, 0.3, 0.5], [0.15, 0.36, 0.86]], 0.05, sg, { pasos: ps(4) });
  b.mat(0x17181a, 0.5); for (const s of [-1, 1]) { if (!lejos) { tubo(b, [[s * 0.07, 0.24, zF], [s * 0.07, 0.6, zF + 0.1]], 0.018, 6, { pasos: 1 }); tubo(b, [[s * 0.2, 1.02, -0.4], [s * 0.27, 1.16, -0.4], [s * 0.3, 1.22, -0.41]], 0.007, 4, { pasos: 2 }); caja(b, s * 0.32, 1.27, -0.42, 0.13, 0.08, 0.03, 0.015); } } tubo(b, [[-0.34, 1.02, -0.3], [-0.16, 1.04, -0.4], [0.16, 1.04, -0.4], [0.34, 1.02, -0.3]], 0.016, lejos ? 4 : 6, { pasos: ps(8) });
  b.mat(0xf4f8ff, 0.12, 0.1, LUZ.FARO); elip(0, 0.93, -0.5, 0.1, 0.06, 0.045); b.mat(ROJO, 0.25, 0, LUZ.FRENO); elip(0, 0.76, 0.93, 0.07, 0.035, 0.03); for (const s of [-1, 1]) { b.mat(AMBAR, 0.3, 0, s > 0 ? LUZ.DER : LUZ.IZQ); if (lejos) continue; elip(s * 0.15, 0.88, -0.48, 0.045, 0.022, 0.03, 8, 5); elip(s * 0.12, 0.72, 0.9, 0.035, 0.02, 0.025, 8, 5); }
  if (!lejos) { b.mat(0x4a565e, 0.06, 0.3); rejilla(b, (u, v) => [lerp(-0.16, 0.16, u) * (1 - 0.25 * v), 1.0 + 0.26 * v, -0.47 + 0.13 * v + 0.35 * (u - 0.5) ** 2], 6, 3); rejilla(b, (u, v) => [lerp(-0.16, 0.16, u) * (1 - 0.25 * v), 1.0 + 0.26 * v, -0.469 + 0.13 * v + 0.35 * (u - 0.5) ** 2], 6, 3, true); b.mat(0xf0f1ee, 0.5); caja(b, 0, 0.55, 0.955, 0.2, 0.15, 0.01, 0); b.mat(0x141517, 0.7); tubo(b, [[0, 0.72, 0.84], [0, 0.62, 0.925], [0, 0.48, 0.932]], () => [0.05, 0.012], 6, { pasos: 4 }); }
  if (reparto) { b.mat(0x141517, 0.7); caja(b, 0, 0.88, 0.8, 0.3, 0.03, 0.4, 0); b.mat(0xffffff, 0.45, 0, 0, 1); caja(b, 0, 1.12, 0.82, 0.44, 0.44, 0.42, 0.02); b.mat(0xf0f0ec, 0.5); for (const q of [-1, 1]) caja(b, q * 0.222, 1.14, 0.82, 0.004, 0.16, 0.26, 0); caja(b, 0, 1.14, 1.032, 0.28, 0.14, 0.004, 0); }
  // Motorista
  const perna = curva([[0, 0.092], [0.28, 0.08], [0.47, 0.066], [0.6, 0.059], [0.75, 0.062], [0.92, 0.05], [1, 0.054]], 0.05); // muslo, rodilla, gemelo y bajo del vaquero
  b.mat(0x2c3240, 0.9); for (const s of [-1, 1]) tubo(b, [[s * 0.075, 0.915, 0.33], [s * 0.13, 0.905, 0.12], [s * 0.165, 0.895, -0.05], [s * 0.175, 0.862, -0.13], [s * 0.176, 0.79, -0.168], [s * 0.172, 0.7, -0.17], [s * 0.16, 0.56, -0.165], [s * 0.145, 0.41, -0.165]], t => lejos ? [0.085 - 0.035 * t, 0.085 - 0.035 * t] : [perna(t) + 0.0022 * sin(t * 60), perna(t) * 1.04 + 0.0022 * sin(t * 47 + s)], lejos ? 5 : 9, { pasos: ps(15) });
  if (!lejos) for (const s of [-1, 1]) { b.mat(0x111214, 0.6); elip(s * 0.143, 0.392, -0.235, 0.046, 0.045, 0.125, 9, 6); b.mat(0xd8d8d2, 0.8); caja(b, s * 0.143, 0.361, -0.235, 0.084, 0.02, 0.232, 0.008); }
  b.mat(0x3b4a44, 0.85); rejilla(b, (u, v) => { const a = u * 2 * PI, h = clamp((v - 0.72) / 0.28, 0, 1), s = 0.27 + 0.73 * Math.sqrt(1 - h * h * 0.999), w = lerp(0.155, 0.21, sstep(0, 0.75, v)) * s, d = lerp(0.135, 0.125, v) * lerp(1, s, 0.75); return [w * cos(a), lerp(0.84, 1.5, v), lerp(0.36, 0.15, v) + d * sin(a)]; }, lejos ? 7 : 14, lejos ? 4 : 10, true);
  if (!lejos) { b.mat(0x23262a, 0.9); tubo(b, [[0, 1.46, 0.16], [0, 1.58, 0.12]], 0.062, 9, { pasos: 1 }); }
  for (const s of [-1, 1]) { b.mat(0x3b4a44, 0.85); tubo(b, [[s * 0.13, 1.42, 0.18], [s * 0.235, 1.35, 0.13], [s * 0.29, 1.18, 0.02], [s * 0.3, 1.06, -0.26]], t => { const q = 0.066 - 0.024 * t + (lejos ? 0 : 0.0025 * sin(t * 40)); return [q, q]; }, lejos ? 4 : 8, { pasos: ps(10) }); if (lejos) continue; b.mat(0x141414, 0.7); elip(s * 0.3, 1.04, -0.31, 0.04, 0.04, 0.055, 7, 5); }
  b.mat(0xe8e8e4, 0.18, 0.05); elip(0, 1.63, 0.1, 0.125, 0.145, 0.15, 14, 10); b.mat(0x0a0c0e, 0.06, 0.2); rejilla(b, (u, v) => { const a = lerp(-0.42, 0.42, u) * PI, t = lerp(0.4, 0.62, v) * PI; return [0.129 * sin(t) * sin(a), 1.63 + 0.149 * cos(t), 0.1 - 0.154 * sin(t) * cos(a)]; }, lejos ? 3 : 8, lejos ? 1 : 3);
  return b;
}

// ───────────────────────────── 14. Flota instanciada ─────────────────────────────
const cajaTaxi = lejos => (b, F) => { { const m = b.marca(); b.mat(0x9c1230, 0.35, 0.05); const T = (z, d) => trazo(F, [F.S(z, 0.42), F.S(z + d * 0.5, 0.62), F.S(z + d, 0.85)], 0.004, 8); cinta(b, F, T(-0.62, 0.42), 0.17, 0.004); if (!lejos) cinta(b, F, T(-0.36, 0.42), 0.035, 0.004); b.espejo(m); } const p = F.T(0, 0.0); b.mat(0xf4f4f0, 0.4); caja(b, 0, p[1] + 0.03, 0.0, 0.5, 0.06, 0.16, 0); b.mat(0x3fe06a, 0.3, 0, LUZ.FIJA); caja(b, 0.2, p[1] + 0.085, 0, 0.09, 0.06, 0.12, 0); b.mat(0xfff4d8, 0.3, 0, LUZ.FIJA); caja(b, -0.05, p[1] + 0.09, 0, 0.38, 0.075, 0.13, 0); if (!lejos) { b.mat(0x15161a, 0.5); textoLED(b, 'TAXI', -0.05, p[1] + 0.09, -0.0665, 0.05, -1, -1); } };
const B = 0xeceeee, GP = 0xa9adb1, GO = 0x55595e, NG = 0x101113, AZ = 0x1d3f7a, RJ = 0x9c1420; // colores habituales del parque español
/** Tipos de vehículo de tráfico. front/rear = distancia del origen (centro entre ejes) a cada paragolpes. freq = probabilidad relativa; colors está repetido según frecuencia real. */
export const FLEET = [
  { id: 'utilitario', length: 3.79, width: 1.72, height: 1.5, wheelbase: 2.42, front: 1.95, rear: 1.84, wheelRadius: 0.29, mass: 1050, freq: 12, colors: [B, B, B, GP, GP, GO, NG, RJ, RJ, AZ, 0x3b7fb5, 0xd98a1f, 0x7d8f3a] },
  { id: 'berlina', length: 4.66, width: 1.83, height: 1.44, wheelbase: 2.7, front: 2.24, rear: 2.42, wheelRadius: 0.325, mass: 1450, freq: 12, colors: [B, B, GP, GP, GO, GO, NG, NG, AZ, RJ, 0x6b5f52] },
  { id: 'suv', length: 4.42, width: 1.86, height: 1.64, wheelbase: 2.66, front: 2.23, rear: 2.19, wheelRadius: 0.35, mass: 1550, freq: 19, colors: [B, B, B, GP, GO, GO, NG, NG, AZ, RJ, 0x4a5a48, 0xb5552a] },
  { id: 'monovolumen', length: 4.36, width: 1.83, height: 1.61, wheelbase: 2.72, front: 2.17, rear: 2.19, wheelRadius: 0.315, mass: 1450, freq: 5, colors: [GP, GP, B, GO, AZ, NG, RJ, 0x8a9aa5] },
  { id: 'furgoneta', length: 5.43, width: 2.0, height: 2.44, wheelbase: 3.3, front: 2.71, rear: 2.72, wheelRadius: 0.35, mass: 2300, freq: 9, colors: [B, B, B, B, B, GP, AZ, 0xd9b21c, RJ] },
  { id: 'taxi', length: 4.66, width: 1.83, height: 1.58, wheelbase: 2.7, front: 2.24, rear: 2.42, wheelRadius: 0.325, mass: 1500, freq: 3, colors: [0xf3f3f0] },
  { id: 'camion', length: 7.89, width: 2.44, height: 3.23, wheelbase: 4.7, front: 3.76, rear: 4.13, wheelRadius: 0.47, mass: 9000, freq: 3, colors: [B, B, RJ, AZ, 0x2f6b3f, 0xd9a01c] },
  { id: 'autobus', length: 12.01, width: 2.55, height: 3.23, wheelbase: 5.9, front: 5.73, rear: 6.28, wheelRadius: 0.48, mass: 13000, freq: 3, colors: [0xc0111f, 0xc0111f, 0xe0a80c] },
  { id: 'moto', length: 1.90, width: 0.75, height: 1.78, wheelbase: 1.28, front: 0.94, rear: 0.96, wheelRadius: 0.24, mass: 190, freq: 9, colors: [NG, NG, B, GP, RJ, AZ, 0x2f7f6b] },
  { id: 'compacto', length: 4.08, width: 1.74, height: 1.46, wheelbase: 2.55, front: 2.09, rear: 1.99, wheelRadius: 0.318, mass: 1200, freq: 30, colors: [B, B, B, GP, GP, GO, GO, NG, NG, RJ, RJ, AZ, AZ, 0x7d1a22, 0x6f7f8c] },
  { id: 'crossover', length: 4.13, width: 1.74, height: 1.53, wheelbase: 2.49, front: 2.09, rear: 2.05, wheelRadius: 0.327, mass: 1300, freq: 22, colors: [B, B, GP, GO, 0xc2571e, RJ, AZ, 0x5f7480, 0x8a8f7a, NG] },
  { id: 'furgoncita', length: 4.36, width: 1.83, height: 1.83, wheelbase: 2.78, front: 2.2, rear: 2.16, wheelRadius: 0.318, mass: 1500, freq: 9, colors: [B, B, B, B, B, GP, GO, AZ] },
  { id: 'reparto', length: 1.96, width: 0.75, height: 1.78, wheelbase: 1.28, front: 0.94, rear: 1.02, wheelRadius: 0.24, mass: 200, freq: 4, colors: [0xe8b410, 0x18a58c, 0xd8431e, RJ] },
];
const CONSTRUYE = {
  utilitario: [() => turismo('utilitario'), () => turismoLejos('utilitario')], berlina: [() => turismo('berlina'), () => turismoLejos('berlina')], suv: [() => turismo('suv'), () => turismoLejos('suv')], monovolumen: [() => turismo('mono'), () => turismoLejos('mono')], furgoneta: [() => turismo('furgoneta'), () => turismoLejos('furgoneta')],
  taxi: [() => turismo('berlina', cajaTaxi(false)), () => turismoLejos('berlina', cajaTaxi(true))], camion: [() => camion(false), () => camion(true)], autobus: [autobus, autobusLejos], moto: [() => moto(false), () => moto(true)], compacto: [() => turismo('compacto'), () => turismoLejos('compacto')], crossover: [() => turismo('crossover', null, 0.935), () => turismoLejos('crossover', null, 0.935)], furgoncita: [() => turismo('furgoncita'), () => turismoLejos('furgoncita')], reparto: [() => moto(false, true), () => moto(true, true)],
};
const _geos = new Map();
export function fleetGeometry(id, lejos = false) { const k = id + (lejos ? 'L' : 'C'); if (!_geos.has(k)) _geos.set(k, CONSTRUYE[id][lejos ? 1 : 0]().geometria({ rueda: true })); return _geos.get(k); }

// Interior de los vehículos trazado en el propio cristal (sin geometría ni pasadas extra): en cada píxel de luna se lanza el rayo
// de la cámara y se corta con unos cuantos elipsoides (conductor, pasajeros, asientos); si sale por la ventana de enfrente se ve claro.
// vCab = (cintura, alto de la cabeza, z de la cabeza, 3 turismo | 4 autobús) · vCon = (hay conductor, semilla)
const CABINA = /* glsl */`
  float corta(vec3 o, vec3 d, vec3 c, vec3 r) { o = (o - c) / r; d /= r; float A = dot(d, d), B = dot(o, d), h = B * B - A * (dot(o, o) - 1.); if (h < 0.) return 1e3; float t = (-B - sqrt(h)) / A; return t > 0. ? t : 1e3; }
  void pieza(vec3 o, vec3 d, vec3 c, vec3 r, vec3 col, inout float t, inout vec3 q) { float x = corta(o, d, c, r); if (x < t) { t = x; vec3 n = normalize((o + d * x - c) / (r * r)); q = col * (.42 + .4 * max(n.y, 0.) + .3 * max(-dot(n, d), 0.)); } }
  void cabeza(vec3 o, vec3 d, vec3 c, float s, inout float t, inout vec3 q) { vec3 r = vec3(.078, .118, .096); float x = corta(o, d, c, r); if (x < t) { t = x; vec3 p = (o + d * x - c) / r, piel = mix(vec3(.52, .32, .22), vec3(.30, .16, .10), step(.82, fract(s * 7.)));
      vec3 pelo = mix(vec3(.02, .014, .01), vec3(.12, .07, .035), step(.6, fract(s * 13.))); pelo = mix(pelo, vec3(.35), step(.86, fract(s * 23.))); q = (p.y > .52 - p.z * .9 ? pelo : piel) * (.5 + .4 * max(p.y, 0.) + .2 * abs(p.x)); if (p.z < -.55 && abs(p.y - .12) < .10 && fract(s * 31.) > .55) q = vec3(.01); } }
  vec3 ropa(float s) { s = fract(s * 5.3); return s < .3 ? vec3(.03, .035, .05) : s < .5 ? vec3(.10, .14, .24) : s < .65 ? vec3(.32, .30, .27) : s < .8 ? vec3(.24, .04, .04) : vec3(.09, .12, .08); }
  vec3 cabina(vec3 o, vec3 d, vec3 g, vec2 k) {
    float yc = abs(g.x), yh = g.y, zh = g.z, t = 1e3; vec3 q = vec3(0.), tap = mix(vec3(.028), vec3(.10, .09, .08), step(.72, fract(k.y * 3.)));
    vec3 L = vec3(mix(vec3(-.68, yc - .55, zh - 1.0), vec3(.68, yh + .16, zh + 1.45), step(0., d)) - o) / (d + 1e-5 * step(abs(d), vec3(1e-5))); float te = min(L.x, min(L.y, L.z)); vec3 e = o + d * te;
    bool lado = L.x <= te + 1e-4, fin = L.z <= te + 1e-4; float cl = (lado || fin) ? smoothstep(yc - .02, yc + .03, e.y) * (1. - smoothstep(yh + .06, yh + .12, e.y)) : 0.;
    if (lado) cl *= smoothstep(.03, .06, abs(e.z - zh - .16)); q = mix(tap * (L.y <= te + 1e-4 && d.y > 0. ? 2.6 : .7), vec3(.17, .19, .21), cl * .8);
    if (d.y < 0.) { float ts = (yc - .03 - o.y) / d.y; vec3 w = o + d * ts; if (ts > 0. && ts < te && w.z < zh - .42) { t = ts; q = vec3(.022); } } t = min(t, te);
    for (float s = -1.; s < 2.; s += 2.) { pieza(o, d, vec3(s * .37, yh - .02, zh + .20), vec3(.125, .10, .055), tap, t, q); pieza(o, d, vec3(s * .37, yh - .42, zh + .25), vec3(.23, .34, .08), tap, t, q); pieza(o, d, vec3(s * .36, yh - .04, zh + 1.08), vec3(.12, .08, .05), tap, t, q); }
    pieza(o, d, vec3(0., yh - .42, zh + 1.1), vec3(.62, .32, .1), tap, t, q);
    if (k.x > .5) { vec3 c = vec3(-.37, yh, zh); cabeza(o, d, c, k.y, t, q); vec3 rp = ropa(k.y); pieza(o, d, c + vec3(0., -.40, .06), vec3(.215, .285, .13), rp, t, q); pieza(o, d, c + vec3(-.12, -.40, -.26), vec3(.055, .07, .22), rp, t, q); pieza(o, d, c + vec3(.12, -.40, -.26), vec3(.055, .07, .22), rp, t, q); pieza(o, d, c + vec3(0., -.36, -.46), vec3(.19, .15, .025), vec3(.015), t, q);
      if (fract(k.y * 17.) > .62) { float s = fract(k.y * 41.); c.x = .37; c.y -= .04 * s; cabeza(o, d, c, s, t, q); pieza(o, d, c + vec3(0., -.40, .06), vec3(.20, .285, .13), ropa(s), t, q); }
      if (fract(k.y * 29.) > .80) { float s = fract(k.y * 53.); c = vec3(.34, yh - .12, zh + .92); cabeza(o, d, c, s, t, q); pieza(o, d, c + vec3(0., -.36, .06), vec3(.18, .25, .12), ropa(s), t, q); } }
    return q * (o.z > zh + .45 ? .38 : .72);
  }
  vec3 pasaje(vec3 o, vec3 d, vec2 k) { // autobús: dos hileras de asientos con gente al azar
    float t = 1e3; vec3 q, L = (mix(vec3(-1.2, .9, -5.6), vec3(1.2, 2.75, 6.1), step(0., d)) - o) / (d + 1e-5 * step(abs(d), vec3(1e-5))); float te = min(L.x, min(L.y, L.z)); vec3 e = o + d * te; q = L.x <= te + 1e-4 && e.y > 1.18 && e.y < 2.45 ? vec3(.26, .29, .32) * smoothstep(.03, .07, abs(fract(e.z / 1.45) - .5)) + .02 : L.y <= te + 1e-4 ? (d.y > 0. ? vec3(.34) : vec3(.05)) : vec3(.10); t = te;
    for (float s = -1.; s < 2.; s += 2.) { float tx = clamp((s * .75 - o.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), 0., te), z0 = floor((o.z + d.z * tx) / .8 + .5); for (float j = -1.; j < 1.; j++) { float cz = (z0 + j + .5) * .8, h = fract(sin(cz * 12.9 + s * 7.7 + k.y * 91.) * 4375.5); pieza(o, d, vec3(s * .78, 1.32, cz + .18), vec3(.40, .42, .06), vec3(.16, .03, .04), t, q); pieza(o, d, vec3(s * .56, 1.32, cz + .18), vec3(.2, .42, .06), vec3(.16, .03, .04), t, q);
        if (h > .52) { vec3 c = vec3(s * (.62 + .32 * step(.76, h)), 1.70 + .06 * fract(h * 9.), cz + .02); cabeza(o, d, c, h, t, q); pieza(o, d, c + vec3(0., -.38, .04), vec3(.20, .27, .13), ropa(h * 3.), t, q); } } }
    return q * .8;
  }`;
// Matrícula española (4 cifras + 3 consonantes, banda azul de la UE) dibujada en el sombreador: cada coche lleva la suya
const GLIFOS = [...'0123456789BCDFGHJKLMNPRSTVWXYZ'].map(c => '0x' + F57[c]).join(','), PLACA = /* glsl */`
  const int GLIFO[30] = int[30](${GLIFOS});
  float azar(float a, float b) { return fract(sin(a * 127.1 + b * 311.7) * 43758.5453); }
  vec3 matricula(vec2 p, float s) { // p en metros, x hacia la derecha de quien mira
    vec3 c = vec3(.78, .78, .75); if (p.x < -.214) return length((p - vec2(-.235, .018)) * vec2(1., 1.)) < .014 && length(p - vec2(-.235, .018)) > .009 ? vec3(.7, .55, .03) : abs(p.x + .235) < .007 && abs(p.y + .024) < .011 ? vec3(.7) : vec3(.012, .06, .36);
    if (abs(p.y) > .0485 || p.x > .251) return vec3(.03); float u = (p.x + .2) / .0555, i = floor(u); if (i < 0. || i > 7. || i == 4.) return c;
    float h = azar(s * 91. + 3., i); int k = i < 4. ? int(h * 10.) : 10 + int(h * (i < 5.5 ? 11. : 20.)); vec2 g = vec2((u - i) * 4.9 - .45, (.034 - p.y) / .068 * 6.); if (g.x < 0. || g.x >= 4. || g.y < 0. || g.y >= 6.) return c;
    float fila = floor(g.y), w = fwidth(p.x) / .0111, n = 0., m = float((GLIFO[k] >> (4 * int(5. - fila))) & 15); vec2 f = fract(g); n = float((int(m) >> (3 - int(g.x))) & 1); return mix(c, vec3(.025), mix(n, .42, clamp(w * 1.1 - .5, 0., 1.)));
  }`;
// Material común de la flota: pintura, rugosidad, metal y luces por vértice; estado (giro, luces, conductor) por instancia
function materialFlota() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    const vary = 'varying vec3 vMat, vPint, vObj, vOjo; varying float vMas; flat varying vec4 vCab; flat varying vec2 vCon;';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aMat; attribute vec4 aRueda; attribute vec3 iColor; attribute vec4 iEst; attribute vec4 iInt; ${vary}
      #define RUEDA (aRueda.w>.5&&aRueda.w<2.5)
      vec3 giraRueda(vec3 p){ float c=cos(iEst.y), s=-sin(iEst.y); p.yz=vec2(c*p.y-s*p.z, s*p.y+c*p.z); if(aRueda.w>1.5){ c=cos(iEst.x); s=sin(iEst.x); p.xz=vec2(c*p.x-s*p.z, s*p.x+c*p.z); } return p; }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif(RUEDA) objectNormal=giraRueda(objectNormal);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vObj=position; vCab=aRueda.w>2.5?aRueda:vec4(0.); vCon=iInt.zw; vOjo=vec3(0.);
      #ifdef USE_INSTANCING
        if(aRueda.w>2.5) vOjo=transpose(mat3(instanceMatrix))*(cameraPosition-instanceMatrix[3].xyz);
      #endif
      if(RUEDA) transformed=giraRueda(transformed-aRueda.xyz)+aRueda.xyz;
      vMas=aMat.x; vPint=mix(vec3(1.),iColor,aMat.x); int l=int(aMat.w+.5); float e=0.;
      if(l==1) e=iEst.w*26.; else if(l==2) e=iEst.z*9.+iEst.w*1.2; else if(l==3) e=iInt.x*11.; else if(l==4) e=iInt.y*11.; else if(l==6) e=.9+iEst.w*2.; else if(l==7) e=iEst.w*5.5+iEst.z*3.; else if(l==8) e=iInt.z*2.2+iEst.w*3.; else if(l==9) e=iEst.w*14.;
      vMat=vec3(aMat.y,aMat.z,e);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + vary + CABINA + PLACA).replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb*=vPint; if(vMas>.5){ float b=smoothstep(.62,.18,vObj.y); diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.35*b),vec3(.30,.25,.19),b*.22*(.4+.6*fract(vCon.y*37.))); }
      if(vCab.w>2.5){ vec3 rd=normalize(vObj-vOjo); diffuseColor.rgb=vCab.w<3.5?cabina(vObj,rd,vCab.xyz,vCon):vCab.w<4.5?pasaje(vObj,rd,vCon):matricula(vec2(vObj.x*vCab.x,vObj.y-vCab.y),vCon.y); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vMat.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.y;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vCab.w>4.5?vec3(0.):vCab.w>2.5?diffuseColor.rgb*vMat.z*.10:vColor.rgb*vMat.z;');
  };
  m.shadowSide = THREE.DoubleSide; m.customProgramCacheKey = () => 'vehFlota2'; return m;
}
const _paleta = new Map(); // hex → [r,g,b] lineal, para no convertir en cada add()
const lineal = h => { let c = _paleta.get(h); if (!c) { _col.set(h); _paleta.set(h, c = [_col.r, _col.g, _col.b]); } return c; };
const SIN = Object.freeze({});
/** Dibuja toda la flota con una llamada por tipo y LOD (más la de sombra). begin() → add()… → end() en cada fotograma. */
export class FleetRenderer {
  constructor(scene, { maxPerType = 80, castShadowFar = true } = {}) {
    this.scene = scene; this.material = materialFlota(); this.group = new THREE.Group(); this.group.name = 'flota'; scene.add(this.group); this.lotes = [];
    FLEET.forEach((t, i) => { for (const l of [0, 1]) this.lotes[i * 2 + l] = this._crea(t.id, l, l ? maxPerType * 2 : maxPerType, l ? castShadowFar : true); });
  }
  _crea(id, l, cap, sombra) {
    const base = fleetGeometry(id, !!l), g = new THREE.BufferGeometry(); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); g.setIndex(base.index); g.boundingSphere = base.boundingSphere;
    const mesh = new THREE.InstancedMesh(g, this.material, cap); mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = sombra; mesh.receiveShadow = true; mesh.name = id + (l ? '_lejos' : ''); this.group.add(mesh);
    const lote = { mesh, g, cap, n: 0, M: null, C: null, E: null, I: null }; this._buffers(lote, cap); return lote;
  }
  _buffers(o, cap) { // (re)crea los búferes por instancia conservando lo ya escrito
    const viejo = { M: o.M, C: o.C, E: o.E, I: o.I }, at = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); a.setUsage(THREE.DynamicDrawUsage); return a; };
    o.aM = at(cap, 16); o.aC = at(cap, 3); o.aE = at(cap, 4); o.aI = at(cap, 4); o.M = o.aM.array; o.C = o.aC.array; o.E = o.aE.array; o.I = o.aI.array; o.cap = cap;
    if (viejo.M) { o.M.set(viejo.M); o.C.set(viejo.C); o.E.set(viejo.E); o.I.set(viejo.I); o.mesh.dispose(); o.g.dispose(); }
    o.mesh.instanceMatrix = o.aM; o.g.setAttribute('iColor', o.aC); o.g.setAttribute('iEst', o.aE); o.g.setAttribute('iInt', o.aI);
  }
  begin() { const L = this.lotes; for (let i = 0; i < L.length; i++) L[i].n = 0; }
  add(tipo, m4, hex, est = SIN, lejos = false) {
    const o = this.lotes[tipo * 2 + (lejos ? 1 : 0)]; if (o.n >= o.cap) this._buffers(o, o.cap * 2);
    const n = o.n++, e = m4.elements, M = o.M, c = lineal(hex), E = o.E, q = n * 4; let k = n * 16;
    M[k++] = e[0]; M[k++] = e[1]; M[k++] = e[2]; M[k++] = e[3]; M[k++] = e[4]; M[k++] = e[5]; M[k++] = e[6]; M[k++] = e[7]; M[k++] = e[8]; M[k++] = e[9]; M[k++] = e[10]; M[k++] = e[11]; M[k++] = e[12]; M[k++] = e[13]; M[k++] = e[14]; M[k] = e[15];
    o.C[n * 3] = c[0]; o.C[n * 3 + 1] = c[1]; o.C[n * 3 + 2] = c[2]; E[q] = est.steer || 0; E[q + 1] = est.spin || 0; E[q + 2] = est.brake || 0; E[q + 3] = est.head || 0; o.I[q] = est.left || 0; o.I[q + 1] = est.right || 0; o.I[q + 2] = est.driver || 0; o.I[q + 3] = est.seed || 0;
  }
  end() {
    for (let i = 0; i < this.lotes.length; i++) {
      const o = this.lotes[i], n = o.n; o.mesh.count = n; o.mesh.visible = n > 0; if (!n) continue;
      sube(o.aM, n * 16); sube(o.aC, n * 3); sube(o.aE, n * 4); sube(o.aI, n * 4);
    }
  }
  dispose() { for (const o of this.lotes) { o.mesh.dispose(); o.g.dispose(); } this.material.dispose(); this.scene.remove(this.group); }
}
const sube = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };

// ───────────────────────────── 15. Tranvía articulado de cinco módulos ─────────────────────────────
// Módulos 0 y 4 = cabinas (la 4 va girada), 1 y 3 = suspendidos con puertas dobles, 2 = central con bogie y pantógrafo.
const VAGON = /* glsl */`
  // Interior del tranvía: g = (semilla, principio y fin del salón, 3 cabina | 4 salón); la semilla va delante porque espejo() cambia el signo de x
  vec3 vagon(vec3 o, vec3 d, vec4 g) {
    bool cab = g.w < 3.5; float t, te; vec3 q, a = vec3(-1.13, .36, g.y), b = vec3(1.13, 2.62, g.z), L = (mix(a, b, step(0., d)) - o) / (d + 1e-5 * step(abs(d), vec3(1e-5))); te = min(L.x, min(L.y, L.z)); vec3 e = o + d * te;
    if (L.x <= te + 1e-4) q = vec3(.30, .33, .36) * smoothstep(1.02, 1.08, e.y) * (1. - smoothstep(2.38, 2.44, e.y)) * smoothstep(.03, .07, abs(fract(e.z / 1.5) - .5)) + vec3(.055, .053, .05); else if (L.y <= te + 1e-4) q = d.y > 0. ? vec3(.22) + vec3(.75, .72, .64) * (1. - smoothstep(.05, .09, abs(abs(e.x) - .52))) : vec3(.05, .052, .056); else q = cab ? vec3(.05) : vec3(.13, .13, .125); t = te;
    if (cab) { pieza(o, d, vec3(0., .98, g.y + .55), vec3(1.0, .24, .34), vec3(.03), t, q); vec3 c = vec3(0., 1.72, g.z - .62); cabeza(o, d, c, abs(g.x), t, q); pieza(o, d, c + vec3(0., -.42, .04), vec3(.22, .29, .14), vec3(.045, .06, .12), t, q); for (float s = -1.; s < 2.; s += 2.) pieza(o, d, c + vec3(s * .23, -.46, -.26), vec3(.055, .07, .26), vec3(.045, .06, .12), t, q); pieza(o, d, c + vec3(0., -.38, .24), vec3(.27, .46, .07), vec3(.12, .02, .03), t, q); return q * .7; }
    for (float s = -1.; s < 2.; s += 2.) { float tx = clamp((s * .72 - o.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), 0., te), z0 = floor((o.z + d.z * tx) / .82 + .5); for (float j = -1.; j < 1.; j++) { float cz = (z0 + j + .5) * .82, h = fract(sin(cz * 12.9 + s * 7.7 + abs(g.x) * 91.) * 4375.5); if (cz - .3 < g.y || cz + .4 > g.z) continue; pieza(o, d, vec3(s * .74, 1.12, cz + .2), vec3(.42, .46, .055), vec3(.20, .025, .045), t, q);
        if (h > .42) { vec3 c = vec3(s * (.54 + .38 * step(.7, h)), 1.56 + .07 * fract(h * 9.), cz + .02); cabeza(o, d, c, h, t, q); pieza(o, d, c + vec3(0., -.38, .04), vec3(.20, .27, .13), ropa(h * 3.), t, q); } } }
    { float tx = clamp(-o.x / (abs(d.x) < 1e-4 ? 1e-4 : d.x), 0., te), z0 = floor((o.z + d.z * tx) / 1.1 + .5); float cz = z0 * 1.1, h = fract(sin(cz * 5.13 + abs(g.x) * 57.) * 9341.7); if (cz - .3 > g.y && cz + .3 < g.z) { pieza(o, d, vec3(.30 * sign(h - .5), 1.5, cz + .4), vec3(.02, 1.6, .02), vec3(.62, .48, .06), t, q); if (h > .38) { vec3 c = vec3((h - .69) * .9, 1.98 + .14 * fract(h * 7.), cz); cabeza(o, d, c, h, t, q); vec3 rp = ropa(h * 5.); pieza(o, d, c + vec3(0., -.43, .0), vec3(.23, .33, .14), rp, t, q); pieza(o, d, c + vec3(0., -1.1, .0), vec3(.16, .55, .12), vec3(.03, .035, .05), t, q); } } }
    return q * .85;
  }`;
function materialTranvia(luces) {
  const m = materialVertices({ luces }), base = m.onBeforeCompile; m.onBeforeCompile = sh => {
    base(sh); const v = 'varying vec3 vObj, vOjo; flat varying vec4 vCab;'; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRueda; ' + v).replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj=position; vCab=aRueda; vOjo=transpose(mat3(modelMatrix))*(cameraPosition-modelMatrix[3].xyz);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + v + CABINA + VAGON).replace('#include <color_fragment>', '#include <color_fragment>\nif(vCab.w>2.5) diffuseColor.rgb=vagon(vObj,normalize(vObj-vOjo),vCab);').replace('totalEmissiveRadiance+=vColor.rgb*vMat.z;', 'totalEmissiveRadiance+=vCab.w>2.5?diffuseColor.rgb*vMat.z*.10:vColor.rgb*vMat.z;');
  }; m.customProgramCacheKey = () => 'vehTranvia'; return m;
}
const TRAM_M = [{ length: 7.7 }, { length: 6.4 }, { length: 3.8 }, { length: 6.4 }, { length: 7.7 }], ANCHO_T = 1.2, GR = 0x9ea3a8, GRANATE = 0x7a1022, BLT = 0xf0f1f0;
let _geoTram = null;
function geosTranvia() {
  if (_geoTram) return _geoTram;
  const lat = [[0.2, -0.06], [0.6, -0.005], [1.0, 0], [1.9, 0], [2.7, -0.05], [3.3, -0.1]], base = { ejes: [0, 0], medio: ANCHO_T, sec: lat, kT: 0.3, corona: 0.03, planoR: 0, kR: 0.03 };
  const modulo = (L, cab) => {
    const h = L / 2, zR = h - 0.16, zA = cab ? -h : -h + 0.16, F = new FormaCaja({ ...base, del: cab ? [[0.2, -h + 0.32], [0.5, -h + 0.06], [0.85, -h], [1.15, -h + 0.05], [1.6, -h + 0.3], [2.3, -h + 0.78], [2.9, -h + 1.35], [3.3, -h + 1.9]] : [[0.2, zA], [3.3, zA]], sDel: cab ? 0.08 : 0.02, tras: [[0.2, zR], [3.3, zR]], alto: cab ? [[-h, 3.0], [-h + 1.6, 3.14], [-h + 2.6, 3.22], [h, 3.22]] : [[-h, 3.22], [h, 3.22]], planoF: cab ? 0.75 : 0, kF: cab ? 0.45 : 0.03 });
    const b = new Buf(), S = (z, y) => F.S(z, y), V = (x, y) => F.V(x, y), T = (x, z) => F.T(x, z, 1.5), C = (...p) => trazo(F, p, 0.004, 10), eje = (a, q) => { const r = [a, q]; r.cos = true; return r; }, W = domW(F, { zF: cab ? -h + 1.9 : -99, zR: 99, R: 1.2 }), U = domU(F, { y0: 1.9, R: 1.15 }), tc = { cu: 0.5, cv: 0.4, tolC: 0.012 }, zr = zR - 0.012, yb = 0.28, yf = 0.98, yt = 2.86, z0 = zA + 0.012;
    // Franjas horizontales: faldón gris, costado blanco con línea granate, banda acristalada, cornisa
    const linea = y => (cab ? C(V(0, y), V(0.6, y), S(-h + 1.9, y), S(0, y), S(zr, y)) : C(S(z0, y), S(zr, y))), ej = (y1, y2) => (cab ? eje(V(0, y1), V(0, y2)) : C(S(z0, y1), S(z0, y2))), fin = (y1, y2) => C(S(zr, y1), S(zr, y2)), franja = (y1, y2, o = {}) => panel(b, W, lazo(linea(y1), fin(y1, y2), linea(y2), ej(y2, y1)), { ...tc, ...o });
    const pts = cab ? [[h - 2.9, h - 1.55]] : L > 5 ? [[-0.68, 0.68]] : [], hp = (a, c) => pts.map(([p, q]) => rectR(F, p, q, a, c, 0.001)), zv0 = cab ? -h + 2.35 : z0 + 0.12;
    b.mat(GR, 0.4, 0.3); franja(yb, 0.62, { hue: hp(0.34, 0.616) }); b.mat(GRANATE, 0.35, 0.1); franja(0.62, 0.72, { hue: hp(0.624, 0.716) }); b.mat(BLT, 0.35, 0.05); const lF = cab && lazo(C(V(0.55, 0.8), V(0.95, 0.82)), C(V(0.95, 0.82), S(-h + 1.05, 0.9), S(-h + 1.0, 0.95)), C(S(-h + 1.0, 0.95), V(0.9, 0.93), V(0.55, 0.9)), C(V(0.55, 0.9), V(0.55, 0.8))); franja(0.72, yf, { hue: [...hp(0.724, yf - 0.004), ...(cab ? [lF] : [])] });
    const cierra = zr - 0.12, tramos = pts.length ? [[zv0, pts[0][0] - 0.1], [pts[0][1] + 0.1, cierra]] : [[zv0, cierra]], hv = tramos.filter(t => t[1] - t[0] > 0.3).map(([a, c]) => rectR(F, a, c, 1.06, 2.42, 0.08));
    const frontal = cab && lazo(C(V(0, 1.08), V(0.6, 1.08), S(-h + 1.45, 1.14)), C(S(-h + 1.45, 1.14), S(-h + 2.0, 1.12)), C(S(-h + 2.0, 1.12), S(-h + 2.05, 1.8), S(-h + 2.2, 2.44)), C(S(-h + 2.2, 2.44), V(0.7, 2.72), V(0, 2.74)), eje(V(0, 2.74), V(0, 1.08)));
    b.mat(BLT, 0.35, 0.05); if (cab) panel(b, W, lazo(linea(yf), fin(yf, yt), linea(yt), eje(V(0, yt), V(0, 2.74)), C(V(0, 2.74), V(0.7, 2.72), S(-h + 2.2, 2.44)), C(S(-h + 2.2, 2.44), S(-h + 2.05, 1.8), S(-h + 2.0, 1.12)), C(S(-h + 2.0, 1.12), S(-h + 1.45, 1.14)), C(S(-h + 1.45, 1.14), V(0.6, 1.08), V(0, 1.08)), eje(V(0, 1.08), V(0, yf))), { ...tc, hue: [...hv, ...hp(yf + 0.004, 2.5)] }); else franja(yf, yt, { hue: [...hv, ...hp(yf + 0.004, 2.5)] });
    const SALON = [0.31, cab ? -h + 2.2 : -h + 0.1, h - 0.1, 4], NO = [0, 0, 0, 0]; b.mat(0x1c1a16, 0.05, 0, LUZ.INTERIOR); b.rueda = SALON; for (const q of hv) panel(b, W, q, { ...tc, off: -0.006 }); b.rueda = NO; if (cab) { b.mat(0x0a0e12, 0.04, 0, LUZ.INTERIOR); b.rueda = [0.31, -h + 0.1, -h + 2.15, 3]; panel(b, W, frontal, { cu: 0.3, cv: 0.3, tolC: 0.012, off: -0.006 }); b.rueda = NO; b.mat(0xdfe6ea, 0.12, 0.4, LUZ.FARO); panel(b, W, lF, { ...tc, off: 0 }); b.mat(ROJO, 0.25, 0, LUZ.PILOTO); cinta(b, F, C(V(0.55, 0.77), V(0.85, 0.78)), 0.035, 0.003); }
    b.mat(0x0a0b0c, 0.4); for (const [a, c] of tramos) { const n = max(1, round((c - a) / 1.5)); for (let k = 1; k < n; k++) cinta(b, F, C(S(lerp(a, c, k / n), 1.07), S(lerp(a, c, k / n), 2.41)), 0.06, 0.002); }
    pts.forEach(([p, q]) => { const m = (p + q) / 2; b.mat(0x1c1a16, 0.05, 0, LUZ.INTERIOR); b.rueda = SALON; panel(b, W, rectR(F, p, q, 0.34, 2.5, 0.001), { cu: 0.7, cv: 0.8, tolC: 0.02, off: -0.03 }); b.rueda = NO; b.mat(GRANATE, 0.35, 0.1); for (const [y, w] of [[0.6, 0.5], [2.44, 0.1]]) cinta(b, F, C(S(p, y), S(q, y)), w, -0.026); for (const y of [0.62, 0.72]) cinta(b, F, C(S(p, y), S(q, y)), 0.014, 0.002); b.mat(0x0a0b0c, 0.5); cinta(b, F, C(S(p, yf), S(q, yf)), 0.03, 0.002); for (const z of [p + 0.03, m, q - 0.03]) cinta(b, F, C(S(z, 0.36), S(z, 2.48)), 0.06, -0.022); });
    // Techo con equipos, testeros, fuelles, bajos y bogies
    b.mat(0xd3d6d8, 0.5, 0.1); panel(b, U, lazo(linea(yt), C(S(zr, yt), T(0.7, zr), T(0, zr)), eje(T(0, zr), cab ? V(0, yt) : T(0, z0)), ...(cab ? [] : [C(T(0, z0), T(0.7, z0), S(z0, yt))])), { cu: 0.8, cv: 0.25, tolC: 0.012 });
    b.mat(0xb4b8bc, 0.6, 0.2); const l = L - (cab ? 3.4 : 1.2), zc = cab ? 0.9 : 0; caja(b, 0.42, 3.32, zc, 0.84, 0.26, l, 0.05); b.mat(0x0d0d0e, 0.9); { const q = [[0, yb + 0.02, cab ? -h + 0.6 : z0], [1.05, yb + 0.02, cab ? -h + 1.3 : z0], [1.05, yb + 0.02, zr], [0, yb + 0.02, zr]].map(p => b.v(...p, 0, -1, 0)); b.q(...q); }
    b.mat(0x2a2c2f, 0.85); for (const s of cab ? [1] : [-1, 1]) { const n = 5; for (let k = 0; k < n; k++) { const z = s * (h - 0.17 + k * 0.045), r = k % 2 ? 0.03 : 0.0; const P0 = [[1.1 - r, 0.4], [1.12 - r, 2.7], [0.9 - r, 3.02 - r], [0, 3.06 - r]], z2 = z + s * 0.045, r2 = (k + 1) % 2 ? 0.03 : 0, P1 = [[1.1 - r2, 0.4], [1.12 - r2, 2.7], [0.9 - r2, 3.02 - r2], [0, 3.06 - r2]]; for (let j = 0; j < 3; j++) { const nx = [1, 0.75, 0.05][j], ny = [0, 0.66, 1][j], a = [P0[j], P0[j + 1]], c = [P1[j], P1[j + 1]]; b.q(b.v(a[0][0], a[0][1], z, nx, ny, 0), b.v(a[1][0], a[1][1], z, nx, ny, 0), b.v(c[1][0], c[1][1], z2, nx, ny, 0), b.v(c[0][0], c[0][1], z2, nx, ny, 0)); } } b.q(...[[0, 0.4], [1.1, 0.4], [1.12, 2.7], [0.9, 3.02]].map(p => b.v(p[0], p[1], s * (h + 0.05), 0, 0, s))); b.t; }
    if (cab || L < 5) { const zb = cab ? 0.2 : 0; for (const z of [zb - 0.9, zb + 0.9]) { const m = b.marca(); b.mat(0x3a3c3f, 0.5, 0.7); torno(b, [[-0.06, 0.3], [0.06, 0.3], [0.06, 0.05]], 16); b.transforma(m, M4(0.72, 0.3, z)); } b.mat(0x1c1d1f, 0.8); caja(b, 0.82, 0.3, zb, 0.1, 0.22, 2.3, 0.02); }
    if (cab) { b.mat(0x141517, 0.5); caja(b, 1.33, 2.1, -h + 1.75, 0.1, 0.36, 0.12, 0.02); caja(b, 1.24, 2.25, -h + 1.8, 0.2, 0.03, 0.04, 0); }
    b.espejo(); if (cab) { b.mat(0xffa51e, 0.4, 0, LUZ.FIJA); const y = 2.6, p = V(0, y), n = [0, 0, 0]; F.grad(...p, n); const m = b.marca(); textoLED(b, 'L1 UMU', 0, 0, 0, 0.16, -1, -1); b.transforma(m, M4(0, y + 0.012, p[2] - 0.03, atan2(n[1], -n[2]), 0, 0)); }
    if (!cab && L < 5) { // pantógrafo de medio brazo sobre el módulo central
      b.mat(0x6d7175, 0.4, 0.8); caja(b, 0, 3.52, 0, 1.0, 0.08, 1.3, 0.01); tubo(b, [[0, 3.55, 0.55], [0, 4.25, -0.55]], 0.03, 6, { pasos: 1 }); for (const s of [-1, 1]) tubo(b, [[s * 0.06, 4.25, -0.55], [s * 0.38, 5.05, 0.45]], 0.018, 5, { pasos: 1 }); b.mat(0x2b2c2e, 0.5, 0.4); for (const z of [0.36, 0.56]) tubo(b, [[-0.86, 4.95, z], [-0.62, 5.09, z], [0.62, 5.09, z], [0.86, 4.95, z]], 0.018, 5, { pasos: 9 }); }
    return b.geometria({ rueda: true });
  };
  const G = [modulo(7.7, true), modulo(6.4, false), modulo(3.8, false)], otro = g => { // mismos vértices con otra semilla: en cada módulo viaja gente distinta
    const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); o.boundingSphere = g.boundingSphere; const a = g.attributes.aRueda.clone(); for (let i = 0; i < a.count; i++) if (a.getW(i) > 2.5) a.setX(i, 0.77); o.setAttribute('aRueda', a); return o; };
  return (_geoTram = [G[0], G[1], G[2], otro(G[1]), otro(G[0])]);
}
/** Tranvía: coloca cada módulo con setModule(i, matriz); origen del módulo en el suelo y en su centro, mira a -Z (módulo 0 en cabeza). */
export class TramModel {
  static MODULES = TRAM_M;
  static LENGTH = 32;
  static WIDTH = 2.4;
  constructor(scene) {
    const g = geosTranvia(); this.luces = new Float32Array(10); this.material = materialTranvia(this.luces); this.group = new THREE.Group(); this.group.name = 'tranvia'; scene.add(this.group);
    this.modulos = g.map(k => { const m = new THREE.Mesh(k, this.material); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); return m; });
    let z = -16; TRAM_M.forEach((m, i) => { this.setModule(i, _mT.makeTranslation(0, 0, z + m.length / 2)); z += m.length; }); this.setLights(0);
  }
  setModule(i, m4) { const m = this.modulos[i]; m.matrix.copy(m4); if (i === 4) m.matrix.multiply(_giro); m.matrixWorldNeedsUpdate = true; }
  setLights(night) { const l = this.luces; l[LUZ.FARO] = 1.2 + night * 7; l[LUZ.PILOTO] = 0.5 + night * 1.5; l[LUZ.FIJA] = 1.2 + night; l[LUZ.INTERIOR] = night * 14; }
  set visible(v) { this.group.visible = v; }
  dispose() { this.material.dispose(); this.group.parent?.remove(this.group); }
}
const _mT = new THREE.Matrix4(), _giro = new THREE.Matrix4().makeRotationY(PI);
