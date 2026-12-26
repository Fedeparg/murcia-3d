// ─────────────────────────────────────────────────────────────────────────────
//  Murcia 3D · personas: ciclista del jugador, personaje a pie y multitudes.
//
//  Todo es procedural. El truco que sostiene el módulo es que los cuerpos, la ropa, el casco o el sillín
//  se describen como CAMPOS DE DISTANCIA (uniones suaves de huesos, músculos y telas), se poligonizan con
//  "surface nets", se simplifican con cuádricas de error y las normales se toman del gradiente del campo.
//  Así salen volúmenes orgánicos y continuos (sin cilindros sueltos) con pocos triángulos.
//
//  Convenio: metros, Y arriba, se mira a -Z, la derecha es +X.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import {Enseres} from './enseres.js';

const {PI, sin, cos, abs, min, max, sqrt, atan2, acos, hypot, floor, exp} = Math;
const TAU = PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ═════════════════════════════ 1 · CAMPOS DE DISTANCIA ═════════════════════════════

/** Ruido de valor 3D suave en [-1,1]. */
function hash3(i, j, k) { let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function noise3(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const a = lerp(lerp(hash3(i, j, k), hash3(i + 1, j, k), u), lerp(hash3(i, j + 1, k), hash3(i + 1, j + 1, k), u), v);
  const b = lerp(lerp(hash3(i, j, k + 1), hash3(i + 1, j, k + 1), u), lerp(hash3(i, j + 1, k + 1), hash3(i + 1, j + 1, k + 1), u), v);
  return lerp(a, b, w) * 2 - 1;
}

const UNI = 0, SUB = 1, INT = 2;                 // operaciones booleanas suaves
const CONE = 0, ELL = 1, BOX = 2, PLANE = 3, MOD = 4;   // primitivas

/** Lista ordenada de primitivas que se combinan con mezcla suave (radio k). */
class Field {
  constructor() { this.ops = []; this.box = new THREE.Box3(); }
  _op(o) {
    const base = {t: 0, op: UNI, k: 0, cx: 0, cy: 0, cz: 0, R: 1e3, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, l2: 1, r1: 0, r2: 0, c0: -1e3, c1: 1e3,
      fx: 0, fy: 0, fz: 0, fs: 1, m: null, hx: 0, hy: 0, hz: 0, fn: null};
    this.ops.push(Object.assign(base, o)); return this;
  }
  _grow(c, R) { this.box.expandByPoint(V(c.x - R, c.y - R, c.z - R)); this.box.expandByPoint(V(c.x + R, c.y + R, c.z + R)); }
  /** Cápsula cónica a→b (radios r1,r2). flat=[eje,factor] la aplasta; caps=[d0,d1] la corta en plano a esas distancias axiales. */
  cone(a, b, r1, r2, k = 0, {op = UNI, flat = null, caps = null} = {}) {
    const l = a.distanceTo(b) || 1e-4, c = a.clone().add(b).multiplyScalar(.5), fs = flat ? flat[1] : 1, R = l / 2 + max(r1, r2) * max(1, fs);
    if (op === UNI) this._grow(c, R);
    return this._op({t: CONE, op, k, cx: c.x, cy: c.y, cz: c.z, R, ax: a.x, ay: a.y, az: a.z, bx: b.x - a.x, by: b.y - a.y, bz: b.z - a.z, l2: l * l, r1, r2,
      fx: flat ? flat[0].x : 0, fy: flat ? flat[0].y : 0, fz: flat ? flat[0].z : 0, fs, c0: caps ? caps[0] : -1e3, c1: caps ? caps[1] : 1e3});
  }
  _rot(q) { const e = new THREE.Matrix4().makeRotationFromQuaternion(q || new THREE.Quaternion()).elements; return new Float64Array([e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]]); }
  ell(c, r, q, k = 0, op = UNI) { const R = max(r.x, r.y, r.z); if (op === UNI) this._grow(c, R); return this._op({t: ELL, op, k, cx: c.x, cy: c.y, cz: c.z, R, m: this._rot(q), hx: r.x, hy: r.y, hz: r.z}); }
  rbox(c, h, r, q, k = 0, op = UNI) { const R = h.length() + r; if (op === UNI) this._grow(c, R); return this._op({t: BOX, op, k, cx: c.x, cy: c.y, cz: c.z, R, m: this._rot(q), hx: h.x, hy: h.y, hz: h.z, r1: r}); }
  /** Conserva el lado hacia el que apunta -n (corta lo que queda por delante de n). */
  cut(p, n, k = 0) { return this._op({t: PLANE, op: INT, k, ax: n.x, ay: n.y, az: n.z, r1: p.dot(n)}); }
  /** Une otro campo entero con mezcla k (cada tubo es un subcampo sin abultamientos internos). */
  join(sub, k) { this.box.union(sub.box); return this.mod((x, y, z, d) => { const e = sub.ev(x, y, z), h = max(k - abs(d - e), 0) / k; return min(d, e) - h * h * k * .25; }); }
  /** Modificador libre d = fn(x,y,z,d): pliegues, relieves… */
  mod(fn) { return this._op({t: MOD, fn}); }
  /** Como mod, pero para relieves finos: no se evalúa al muestrear la rejilla, sólo al proyectar los vértices. */
  relief(fn) { return this._op({t: MOD, fn, r1: 1}); }

  /** Empaqueta las primitivas en un Float64Array (24 números por operación) para evaluar deprisa. */
  _pack() {
    const L = this.ops, A = this.A = new Float64Array(L.length * 24); this.n = L.length; this.f = L.map(o => o.fn);
    L.forEach((o, i) => { i *= 24; A.set([o.t, o.op, o.k, o.cx, o.cy, o.cz, o.R], i);
      if (o.t === CONE) A.set([o.ax, o.ay, o.az, o.bx, o.by, o.bz, o.l2, o.r1, o.r2, o.fx, o.fy, o.fz, o.fs, o.c0, o.c1, sqrt(o.l2)], i + 7);
      else if (o.t === PLANE || o.t === MOD) A.set([o.ax, o.ay, o.az, o.r1], i + 7); else { A.set(o.m, i + 7); A.set([o.hx, o.hy, o.hz, o.r1], i + 16); } });
  }
  ev(x, y, z) {
    if (this.n !== this.ops.length) this._pack(); const A = this.A; let d = 1e2;
    for (let i = 0, end = this.n * 24; i < end; i += 24) {
      const t = A[i]; let e;
      if (t === MOD) { if (A[i + 10] === 0 || !this.coarse) d = this.f[i / 24](x, y, z, d); continue; }
      const op = A[i + 1], k = A[i + 2];
      if (t === PLANE) e = x * A[i + 7] + y * A[i + 8] + z * A[i + 9] - A[i + 10];
      else {
        const dx = x - A[i + 3], dy = y - A[i + 4], dz = z - A[i + 5], lim = (op === UNI ? d : -d) + k + A[i + 6];   // ¿puede influir esta primitiva?
        if (lim <= 0 || dx * dx + dy * dy + dz * dz > lim * lim) continue;
        if (t === CONE) {
          let px = x - A[i + 7], py = y - A[i + 8], pz = z - A[i + 9]; const bx = A[i + 10], by = A[i + 11], bz = A[i + 12], l2 = A[i + 13], r1 = A[i + 14], r2 = A[i + 15], rr = r1 - r2, fs = A[i + 19];
          if (fs !== 1) { const s = (px * A[i + 16] + py * A[i + 17] + pz * A[i + 18]) * (1 / fs - 1); px += A[i + 16] * s; py += A[i + 17] * s; pz += A[i + 18] * s; }
          const yy = px * bx + py * by + pz * bz, zz = yy - l2, x2 = max(0, l2 * (l2 * (px * px + py * py + pz * pz) - yy * yy)), a2 = l2 - rr * rr, y2 = yy * yy * l2, z2 = zz * zz * l2, kk = (rr < 0 ? -1 : 1) * rr * rr * x2;
          if ((zz < 0 ? -1 : 1) * a2 * z2 > kk) e = sqrt(x2 + z2) / l2 - r2;
          else if ((yy < 0 ? -1 : 1) * a2 * y2 < kk) e = sqrt(x2 + y2) / l2 - r1;
          else e = (sqrt(x2 * a2 / l2) + yy * rr) / l2 - r1;
          if (fs < 1) e *= fs;
          const c0 = A[i + 20], c1 = A[i + 21]; if (c1 < 1e3 || c0 > -1e3) { const ax = yy / A[i + 22]; e = max(e, c0 - ax, ax - c1); }
        } else {
          const qx = dx * A[i + 7] + dy * A[i + 8] + dz * A[i + 9], qy = dx * A[i + 10] + dy * A[i + 11] + dz * A[i + 12], qz = dx * A[i + 13] + dy * A[i + 14] + dz * A[i + 15], hx = A[i + 16], hy = A[i + 17], hz = A[i + 18];
          if (t === ELL) {
            const a = qx / hx, b = qy / hy, c = qz / hz, k0 = sqrt(a * a + b * b + c * c), u = a / hx, v = b / hy, w = c / hz, k1 = sqrt(u * u + v * v + w * w);
            e = k1 < 1e-9 ? -min(hx, hy, hz) : k0 * (k0 - 1) / k1;
          } else {
            const a = abs(qx) - hx, b = abs(qy) - hy, c = abs(qz) - hz, u = max(a, 0), v = max(b, 0), w = max(c, 0);
            e = sqrt(u * u + v * v + w * w) + min(max(a, b, c), 0) - A[i + 19];
          }
        }
      }
      if (op === UNI) { const h = k > 0 ? max(k - abs(d - e), 0) / k : 0; d = min(d, e) - h * h * k * .25; }
      else { if (op === SUB) e = -e; const h = k > 0 ? max(k - abs(d - e), 0) / k : 0; d = max(d, e) + h * h * k * .25; }
    }
    return d;
  }
  grad(x, y, z, e, out) {   // diferencias en tetraedro: 4 evaluaciones
    const a = this.ev(x + e, y - e, z - e), b = this.ev(x - e, y - e, z + e), c = this.ev(x - e, y + e, z - e), d = this.ev(x + e, y + e, z + e);
    const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d, l = sqrt(gx * gx + gy * gy + gz * gz) || 1e-9; out[0] = gx / l; out[1] = gy / l; out[2] = gz / l; out[3] = l / (4 * e); return out;
  }
  /** Lleva el punto P[i..i+2] a la superficie d=0 por Newton. */
  project(P, i, e, n = 2, lim = 1) {
    const g = _g; for (let s = 0; s < n; s++) { const d = this.ev(P[i], P[i + 1], P[i + 2]); this.grad(P[i], P[i + 1], P[i + 2], e, g); const m = clamp(d / max(g[3], .3), -lim, lim); P[i] -= g[0] * m; P[i + 1] -= g[1] * m; P[i + 2] -= g[2] * m; }
  }
}
const _g = [0, 0, 0, 0];

/** Surface nets con descarte jerárquico de bloques vacíos. Devuelve {P:[x,y,z…], T:[a,b,c…]}. */
function polygonize(F, h, box = F.box) {
  const x0 = box.min.x - 2 * h, y0 = box.min.y - 2 * h, z0 = box.min.z - 2 * h, B = 4;
  const nx = Math.ceil((box.max.x + 2 * h - x0) / h / B) * B, ny = Math.ceil((box.max.y + 2 * h - y0) / h / B) * B, nz = Math.ceil((box.max.z + 2 * h - z0) / h / B) * B;
  const val = new Float32Array(nx * ny * nz), sy = nx, sz = nx * ny, far = h * 5.2;
  F.coarse = true;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = (B - 1) / 2, v = F.ev(x0 + (i + c) * h, y0 + (j + c) * h, z0 + (k + c) * h);
    if (abs(v) > far) { for (let c = k; c < k + B; c++) for (let b = j; b < j + B; b++) for (let a = i; a < i + B; a++) val[a + b * sy + c * sz] = v; continue; }
    for (let c = k; c < k + B; c += 2) for (let b = j; b < j + B; b += 2) for (let a = i; a < i + B; a += 2) { // segundo nivel: subbloques de 2³
      const w = F.ev(x0 + (a + .5) * h, y0 + (b + .5) * h, z0 + (c + .5) * h), skip = abs(w) > h * 3.1, o = a + b * sy + c * sz;
      for (let e = 0; e < 8; e++) { const p = e & 1, q = (e >> 1) & 1, r = e >> 2; val[o + p + q * sy + r * sz] = skip ? w : F.ev(x0 + (a + p) * h, y0 + (b + q) * h, z0 + (c + r) * h); }
    }
  }
  F.coarse = false; const idx = new Int32Array(nx * ny * nz).fill(-1), P = [], T = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + j * sy + k * sz; let m = 0;
    if (val[o] < 0) m |= 1; if (val[o + 1] < 0) m |= 2; if (val[o + sy] < 0) m |= 4; if (val[o + sy + 1] < 0) m |= 8;
    if (val[o + sz] < 0) m |= 16; if (val[o + sz + 1] < 0) m |= 32; if (val[o + sz + sy] < 0) m |= 64; if (val[o + sz + sy + 1] < 0) m |= 128;
    if (m === 0 || m === 255) continue;
    let px = 0, py = 0, pz = 0, n = 0;
    for (let e = 0; e < 12; e++) {
      const a = EA[e], b = EB[e]; if (((m >> a) & 1) === ((m >> b) & 1)) continue;
      const va = val[o + (a & 1) + ((a >> 1) & 1) * sy + (a >> 2) * sz], vb = val[o + (b & 1) + ((b >> 1) & 1) * sy + (b >> 2) * sz], t = va / (va - vb);
      px += lerp(a & 1, b & 1, t); py += lerp((a >> 1) & 1, (b >> 1) & 1, t); pz += lerp(a >> 2, b >> 2, t); n++;
    }
    idx[o] = P.length / 3; P.push(x0 + (i + px / n) * h, y0 + (j + py / n) * h, z0 + (k + pz / n) * h);
  }
  const quad = (a, b, c, d, f) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) { const t = b; b = d; d = t; }
    const D = (p, q) => (P[3 * p] - P[3 * q]) ** 2 + (P[3 * p + 1] - P[3 * q + 1]) ** 2 + (P[3 * p + 2] - P[3 * q + 2]) ** 2;
    if (D(a, c) < D(b, d)) T.push(a, b, c, a, c, d); else T.push(a, b, d, b, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + j * sy + k * sz, s = val[o] < 0;
    if (s !== val[o + 1] < 0) quad(idx[o - sy - sz], idx[o - sz], idx[o], idx[o - sy], !s);
    if (s !== val[o + sy] < 0) quad(idx[o - 1 - sz], idx[o - 1], idx[o], idx[o - sz], !s);
    if (s !== val[o + sz] < 0) quad(idx[o - 1 - sy], idx[o - sy], idx[o], idx[o - 1], !s);
  }
  for (let i = 0; i < P.length; i += 3) F.project(P, i, h * .3, 1, h * .6);
  return {P, T};
}
const EA = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3], EB = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7];

/** Simplificación por colapso de aristas con cuádricas de error (Garland-Heckbert) y montículo. maxLen evita astillas que doblen mal. */
function decimate({P, T}, target, maxLen = .05) {
  const nv = P.length / 3; let alive = T.length / 3; if (alive <= target) return {P, T};
  const Q = new Float64Array(nv * 10), vt = Array.from({length: nv}, () => []), dead = new Uint8Array(T.length / 3), gone = new Uint8Array(nv), ver = new Int32Array(nv), mark = new Int32Array(nv).fill(-1);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const A = sqrt(nx * nx + ny * ny + nz * nz) || 1e-12; nx /= A; ny /= A; nz /= A;
    const d = -(nx * P[a] + ny * P[a + 1] + nz * P[a + 2]);
    for (let e = 0; e < 3; e++) { const v = T[t + e], q = v * 10; vt[v].push(t / 3); Q[q] += A * nx * nx; Q[q + 1] += A * nx * ny; Q[q + 2] += A * nx * nz; Q[q + 3] += A * nx * d; Q[q + 4] += A * ny * ny; Q[q + 5] += A * ny * nz; Q[q + 6] += A * ny * d; Q[q + 7] += A * nz * nz; Q[q + 8] += A * nz * d; Q[q + 9] += A * d * d; }
  }
  // montículo binario de índices sobre entradas compactas
  let cap = T.length * 2 + 64, eK = new Float64Array(cap), eA = new Int32Array(cap), eB = new Int32Array(cap), eV = new Int32Array(cap), ne = 0, hp = new Int32Array(cap), hn = 0; const free = [];
  const grow = () => { const g = (A, C) => { const n = new C(cap * 2); n.set(A); return n; }; eK = g(eK, Float64Array); eA = g(eA, Int32Array); eB = g(eB, Int32Array); eV = g(eV, Int32Array); hp = g(hp, Int32Array); cap *= 2; };
  const q = new Float64Array(10), best = [0, 0, 0];
  const err = (x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const cost = (a, b) => {
    for (let i = 0; i < 10; i++) q[i] = Q[a * 10 + i] + Q[b * 10 + i];
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], L = (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2;
    let x = (ax + bx) / 2, y = (ay + by) / 2, z = (az + bz) / 2, e = err(x, y, z);
    const c0 = q[4] * q[7] - q[5] * q[5], c1 = q[2] * q[5] - q[1] * q[7], c2 = q[1] * q[5] - q[2] * q[4], det = q[0] * c0 + q[1] * c1 + q[2] * c2;
    if (abs(det) > 1e-14) {
      const ox = -(q[3] * c0 + q[6] * c1 + q[8] * c2) / det, oy = -(q[3] * c1 + q[6] * (q[0] * q[7] - q[2] * q[2]) + q[8] * (q[1] * q[2] - q[0] * q[5])) / det, oz = -(q[3] * c2 + q[6] * (q[1] * q[2] - q[0] * q[5]) + q[8] * (q[0] * q[4] - q[1] * q[1])) / det;
      if ((ox - x) ** 2 + (oy - y) ** 2 + (oz - z) ** 2 < L) { const f = err(ox, oy, oz); if (f < e) { e = f; x = ox; y = oy; z = oz; } }
    }
    best[0] = x; best[1] = y; best[2] = z; return max(e, 0) + L * L * .002 + (L > maxLen * maxLen ? 1 : 0);
  };
  const push = (a, b) => { if (ne >= cap && !free.length) grow(); const id = free.length ? free.pop() : ne++, k = cost(a, b); eK[id] = k; eA[id] = a; eB[id] = b; eV[id] = ver[a] + ver[b]; let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (eK[hp[p]] <= k) break; hp[i] = hp[p]; i = p; } hp[i] = id; };
  const pop = () => { const top = hp[0], id = hp[--hn], k = eK[id]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && eK[hp[c + 1]] < eK[hp[c]]) c++; if (k <= eK[hp[c]]) break; hp[i] = hp[c]; i = c; } hp[i] = id; free.push(top); return top; };
  for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = T[t + e], b = T[t + (e + 1) % 3]; if (a < b) push(a, b); }
  const flips = (v, o, x, y, z) => {
    for (const t of vt[v]) {
      if (dead[t]) continue; let a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a === o || b === o || c === o) continue;
      if (b === v) { const s = a; a = b; b = c; c = s; } else if (c === v) { const s = a; a = c; c = b; b = s; }
      const bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], ex = P[c * 3] - bx, ey = P[c * 3 + 1] - by, ez = P[c * 3 + 2] - bz;
      const px = P[v * 3] - bx, py = P[v * 3 + 1] - by, pz = P[v * 3 + 2] - bz, qx = x - bx, qy = y - by, qz = z - bz;
      const n1 = ey * pz - ez * py, n2 = ez * px - ex * pz, n3 = ex * py - ey * px, m1 = ey * qz - ez * qy, m2 = ez * qx - ex * qz, m3 = ex * qy - ey * qx;
      const mm = m1 * m1 + m2 * m2 + m3 * m3, d = n1 * m1 + n2 * m2 + n3 * m3; if (d <= 0 || d * d < .12 * mm * (n1 * n1 + n2 * n2 + n3 * n3)) return true;
    } return false;
  };
  let stamp = 0;
  while (alive > target && hn) {
    const id = pop(), a = eA[id], b = eB[id], v = eV[id]; if (gone[a] || gone[b] || v !== ver[a] + ver[b]) continue;
    const c = cost(a, b), x = best[0], y = best[1], z = best[2]; if (c >= 1) break;
    // condición de enlace: sólo dos vecinos comunes (evita topologías rotas)
    stamp++; let common = 0; for (const t of vt[a]) if (!dead[t]) for (let e = 0; e < 3; e++) mark[T[t * 3 + e]] = stamp;
    const seen = []; for (const t of vt[b]) if (!dead[t]) for (let e = 0; e < 3; e++) { const w = T[t * 3 + e]; if (w !== a && w !== b && mark[w] === stamp && !seen.includes(w)) { seen.push(w); common++; } }
    if (common !== 2 || flips(a, b, x, y, z) || flips(b, a, x, y, z)) continue;
    P[a * 3] = x; P[a * 3 + 1] = y; P[a * 3 + 2] = z; for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i];
    const keep = []; for (const t of vt[a]) if (!dead[t]) { if (T[t * 3] === b || T[t * 3 + 1] === b || T[t * 3 + 2] === b) { dead[t] = 1; alive--; } else keep.push(t); }
    for (const t of vt[b]) if (!dead[t]) { for (let e = 0; e < 3; e++) if (T[t * 3 + e] === b) T[t * 3 + e] = a; keep.push(t); }
    vt[a] = keep; vt[b] = null; gone[b] = 1; ver[a]++; stamp++;
    for (const t of keep) for (let e = 0; e < 3; e++) { const w = T[t * 3 + e]; if (w !== a && mark[w] !== stamp) { mark[w] = stamp; push(a, w); } }
  }
  const map = new Int32Array(nv).fill(-1), P2 = [], T2 = [];
  for (let t = 0; t < dead.length; t++) if (!dead[t]) for (let e = 0; e < 3; e++) { const v = T[t * 3 + e]; if (map[v] < 0) { map[v] = P2.length / 3; P2.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } T2.push(map[v]); }
  return {P: P2, T: T2};
}

/** Campo → malla lista: poligoniza, simplifica, reproyecta y toma normales del gradiente. */
function meshField(F, h, target, {maxLen = .05, box, ne = .5} = {}) {
  const m = decimate(polygonize(F, h, box), target, maxLen), N = [];
  for (let i = 0; i < m.P.length; i += 3) { F.project(m.P, i, h * .3, 1, h * .5); F.grad(m.P[i], m.P[i + 1], m.P[i + 2], h * ne, _g); N.push(_g[0], _g[1], _g[2]); }
  return {P: m.P, N, T: m.T, U: null};
}

// ═════════════════════════════ 2 · CONSTRUCCIÓN DE MALLAS ═════════════════════════════

const _c = new THREE.Color();
const rgb = hex => { _c.set(hex); return [_c.r, _c.g, _c.b]; };

/** Acumulador de geometría: posición, normal, color×AO, uv de atlas, superficie (rugosidad, metal, barniz) y pesos de hueso. */
class Geo {
  constructor(skinned = false) { this.p = []; this.n = []; this.c = []; this.u = []; this.s = []; this.i = []; this.si = skinned ? [] : null; this.sw = skinned ? [] : null; }
  get tris() { return this.i.length / 3; }
  /** m = {P,N,T,U?}. color: hex o fn(x,y,z,nx,ny,nz)→[r,g,b]; ao: fn(...)→0..1; uv: fn(x,y,z)→[u,v]; weights: fn(x,y,z)→[hueso,peso]×4; mir: refleja en X */
  add(m, {color = 0xffffff, rough = .6, metal = 0, coat = 0, ao = null, uv = null, weights = null, mat = null, mir = false} = {}) {
    const b = this.p.length / 3, fixed = typeof color === 'function' ? null : rgb(color), nm = mat ? new THREE.Matrix3().getNormalMatrix(mat) : null, v = V(), w = V(), sx = mir ? -1 : 1;
    for (let i = 0, k = 0; i < m.P.length; i += 3, k += 2) {
      v.set(m.P[i] * sx, m.P[i + 1], m.P[i + 2]); w.set(m.N[i] * sx, m.N[i + 1], m.N[i + 2]);
      const c = fixed || color(v.x, v.y, v.z, w.x, w.y, w.z), a = ao ? ao(v.x, v.y, v.z, w.x, w.y, w.z) : 1;
      const t = uv ? uv(v.x, v.y, v.z, w.x, w.y, w.z) : m.U && !uv ? [m.U[k], m.U[k + 1]] : WHITE;
      if (weights) { const W = weights(v.x, v.y, v.z); for (let j = 0; j < 8; j += 2) { this.si.push(W[j]); this.sw.push(W[j + 1]); } }
      if (mat) { v.applyMatrix4(mat); w.applyMatrix3(nm).normalize(); }
      this.p.push(v.x, v.y, v.z); this.n.push(w.x, w.y, w.z); this.c.push(c[0] * a, c[1] * a, c[2] * a); this.u.push(t[0], t[1]);
      this.s.push(rough, metal, coat);
    }
    const flip = mir !== (mat ? mat.determinant() < 0 : false);
    for (let i = 0; i < m.T.length; i += 3) flip ? this.i.push(b + m.T[i], b + m.T[i + 2], b + m.T[i + 1]) : this.i.push(b + m.T[i], b + m.T[i + 1], b + m.T[i + 2]);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('surf', f(this.s, 3));
    if (this.si) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.si), 4)); g.setAttribute('skinWeight', f(this.sw, 4)); }
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); return g;
  }
}
const WHITE = [900 / 1024, 1 - 900 / 1024];   // zona blanca del atlas (piezas sin dibujo)

/** Curva suave por los puntos dados, remuestreada a m tramos. */
function curve(pts, m, tension = .5) { return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', tension).getPoints(m); }

/** Tubo barrido por una lista de puntos con sección elíptica variable. rad(t)→r | [ru,rv]; ru va según `up`×tangente (lateral), rv según `up`. */
function sweep(path, rad, n = 12, {up = V(0, 1, 0), cap = true, closed = false, uv = null, pw = 1, frame = null} = {}) {
  const P = [], N = [], T = [], U = [], m = path.length, t = V(), a = V(), b = V(), sides = [], rings = [];
  for (let i = 0; i < m; i++) {
    t.subVectors(path[closed ? (i + 1) % m : min(i + 1, m - 1)], path[closed ? (i + m - 1) % m : max(i - 1, 0)]).normalize();
    a.crossVectors(frame ? frame(i / (m - 1), i) : up, t).normalize(); b.crossVectors(t, a).normalize(); sides.push([a.clone(), b.clone(), t.clone()]);
    let r = typeof rad === 'function' ? rad(i / (m - 1), i) : rad; if (!Array.isArray(r)) r = [r, r]; rings.push(r);
  }
  const L = [0]; for (let i = 1; i < m; i++) L.push(L[i - 1] + path[i].distanceTo(path[i - 1]));
  for (let i = 0; i < m; i++) {
    const [A, B] = sides[i], [ru, rv] = rings[i], i0 = max(i - 1, 0), i1 = min(i + 1, m - 1), slope = ((rings[i1][0] + rings[i1][1]) - (rings[i0][0] + rings[i0][1])) / 2 / (L[i1] - L[i0] || 1);
    for (let j = 0; j <= n; j++) {
      const w = j / n * TAU, c = cos(w), s = sin(w), cu = pw === 1 ? c : Math.sign(c) * abs(c) ** pw, su = pw === 1 ? s : Math.sign(s) * abs(s) ** pw;
      P.push(path[i].x + A.x * ru * cu + B.x * rv * su, path[i].y + A.y * ru * cu + B.y * rv * su, path[i].z + A.z * ru * cu + B.z * rv * su);
      const nu = cu * rv, nv = su * ru, nl = hypot(nu, nv) || 1, t = sides[i][2], q = 1 / sqrt(1 + slope * slope);
      N.push((A.x * nu / nl + B.x * nv / nl - t.x * slope) * q, (A.y * nu / nl + B.y * nv / nl - t.y * slope) * q, (A.z * nu / nl + B.z * nv / nl - t.z * slope) * q);
      const uu = uv ? uv(j / n, L[i], L[m - 1]) : WHITE; U.push(uu[0], uu[1]);
    }
  }
  const S = n + 1; for (let i = 0; i < (closed ? m : m - 1); i++) for (let j = 0; j < n; j++) { const o = i * S + j, p = ((i + 1) % m) * S + j; T.push(o, o + 1, p, o + 1, p + 1, p); }
  if (cap && !closed) for (const e of [0, m - 1]) {
    const c = P.length / 3, t = sides[e][2], s = e ? 1 : -1; P.push(path[e].x, path[e].y, path[e].z); N.push(t.x * s, t.y * s, t.z * s); U.push(WHITE[0], WHITE[1]);
    for (let j = 0; j <= n; j++) { const q = (e * S + j) * 3; P.push(P[q], P[q + 1], P[q + 2]); N.push(t.x * s, t.y * s, t.z * s); U.push(WHITE[0], WHITE[1]); }
    for (let j = 0; j < n; j++) e ? T.push(c, c + 1 + j, c + 2 + j) : T.push(c, c + 2 + j, c + 1 + j);
  }
  return {P, N, T, U};
}

/** Revolución alrededor del eje X. perfil = [[x, r]…]; las aristas de más de `crease` rad quedan vivas. */
function lathe(prof, seg = 24, {crease = .6, closed = false, uvs = false} = {}) {
  const P = [], N = [], T = [], U = [], m = prof.length, ne = closed ? m : m - 1, en = [];
  for (let i = 0; i < ne; i++) { const a = prof[i], b = prof[(i + 1) % m], dx = b[0] - a[0], dr = b[1] - a[1], l = hypot(dx, dr) || 1; en.push([-dr / l, dx / l]); }
  const blend = (i, j) => { if (j < 0 || j >= ne) return en[i]; const a = en[i], b = en[j]; if (a[0] * b[0] + a[1] * b[1] < cos(crease)) return a; const x = a[0] + b[0], y = a[1] + b[1], l = hypot(x, y); return [x / l, y / l]; };
  for (let i = 0; i < ne; i++) {
    const a = prof[i], b = prof[(i + 1) % m], na = blend(i, closed ? (i + ne - 1) % ne : i - 1), nb = blend(i, closed ? (i + 1) % ne : i + 1), o = P.length / 3;
    for (let j = 0; j <= seg; j++) { const w = j / seg * TAU, c = cos(w), s = sin(w); P.push(a[0], a[1] * c, a[1] * s, b[0], b[1] * c, b[1] * s); N.push(na[0], na[1] * c, na[1] * s, nb[0], nb[1] * c, nb[1] * s); U.push(j / seg, i / ne, j / seg, (i + 1) / ne); }
    for (let j = 0; j < seg; j++) { const k = o + j * 2; T.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  // el perfil se da de izquierda (x-) a derecha (x+) por fuera: normal hacia fuera
  return {P, N, T, U: uvs ? U : null};
}

/** Convierte una BufferGeometry de three (cajas, cilindros…) al formato lista. */
function fromBG(g) { const T = g.index ? Array.from(g.index.array) : Array.from({length: g.attributes.position.count}, (_, i) => i); return {P: Array.from(g.attributes.position.array), N: Array.from(g.attributes.normal.array), T, U: null}; }
const xf = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));

// ═════════════════════════════ 3 · ESQUELETO Y ANATOMÍA ═════════════════════════════

/** Huesos. Toda la anatomía se define en REPOSO: de pie, brazos colgando, palmas hacia el muslo, mirando a -Z (adulto de 1,77 m). */
const BN = ['pelvis', 'spine', 'chest', 'neck', 'head', 'clavR', 'armR', 'foreR', 'handR', 'thighR', 'shinR', 'footR', 'toeR', 'clavL', 'armL', 'foreL', 'handL', 'thighL', 'shinL', 'footL', 'toeL'];
const B = Object.fromEntries(BN.map((n, i) => [n, i])), NB = BN.length;
const JOINT = {pelvis: [0, .97, 0], spine: [0, 1.07, .015], chest: [0, 1.23, .02], neck: [0, 1.47, .018], head: [0, 1.565, 0],
  clav: [.03, 1.43, 0], arm: [.182, 1.418, .012], fore: [.188, 1.122, .014], hand: [.188, .862, .002], thigh: [.09, .93, 0], shin: [.09, .5, -.004], foot: [.09, .075, .012], toe: [.092, .03, -.115]};
const PARENT = {spine: 'pelvis', chest: 'spine', neck: 'chest', head: 'neck', clav: 'chest', arm: 'chest', fore: 'arm', hand: 'fore', thigh: 'pelvis', shin: 'thigh', foot: 'shin', toe: 'foot'};
/** Cápsulas (en reposo) que reparten los pesos de piel. */
const CAPS = {pelvis: [[-.05, .95, .01], [.05, .95, .01], .115], spine: [[0, 1.07, .01], [0, 1.17, .01], .13], chest: [[0, 1.26, .01], [0, 1.38, .01], .145], neck: [[0, 1.48, .015], [0, 1.55, 0], .055], head: [[0, 1.62, -.01], [0, 1.72, 0], .085],
  clav: [[.05, 1.42, .02], [.14, 1.42, .015], .062], arm: [[.185, 1.40, .012], [.188, 1.122, .014], .046], fore: [[.188, 1.122, .014], [.188, .862, .002], .035], hand: [[.188, .862, .002], [.18, .72, 0], .03],
  thigh: [[.092, .88, 0], [.09, .5, -.004], .075], shin: [[.09, .5, -.004], [.09, .075, .012], .046], foot: [[.09, .06, .012], [.092, .035, -.115], .036], toe: [[.092, .03, -.115], [.092, .025, -.17], .028]};

const _v1 = V(), _v2 = V(), _q1 = new THREE.Quaternion();

/** Esqueleto con proporciones variables (escala por hueso) y una pose (P,Q globales por hueso). */
class Skel {
  constructor(scale = {}) {
    this.S = []; this.J0 = []; this.J = []; this.P = []; this.Q = []; this.side = [];
    for (const n of BN) {
      const base = n.replace(/[RL]$/, m => n === 'pelvis' ? '' : m), sd = /R$/.test(n) ? 1 : /L$/.test(n) ? -1 : 0, k = sd ? n.slice(0, -1) : n;
      const j = JOINT[k], j0 = V(j[0] * (sd || 1), j[1], j[2]), s = scale[k] || scale.all || [1, 1, 1];
      this.side.push(sd); this.S.push(V(...s)); this.J0.push(j0);
      const pk = PARENT[k]; let J = j0.clone().multiply(V(...s));
      if (pk) { const p = B[pk] ?? B[pk + (sd > 0 ? 'R' : 'L')]; J = j0.clone().sub(this.J0[p]).multiply(this.S[p]).add(this.J[p]); }
      this.J.push(J); this.P.push(V()); this.Q.push(new THREE.Quaternion());
    }
    const dy = this.J[B.footR].y - .075 * this.S[B.footR].y; for (const J of this.J) J.y -= dy;   // apoya los pies en y=0
    this.len = (a, b) => this.J[a].distanceTo(this.J[b]); this.rest();
  }
  rest() { for (let b = 0; b < NB; b++) { this.P[b].copy(this.J[b]); this.Q[b].identity(); } return this; }
  /** Punto de reposo (adulto base) → pose actual, solidario al hueso b. */
  pt(b, x, y, z) { return V(x, y, z).sub(this.J0[b]).multiply(this.S[b]).applyQuaternion(this.Q[b]).add(this.P[b]); }
  dir(b, x, y, z) { return V(x, y, z).applyQuaternion(this.Q[b]); }
  /** Pesos por cercanía a las cápsulas de hueso (en la pose actual = pose de enlace). only: lista de huesos candidatos. */
  weigher(only = null, sigma = .014) {
    const D = [], ids = []; for (let b = 0; b < NB; b++) { if (only && !only.includes(b)) continue; const sd = this.side[b], k = sd ? BN[b].slice(0, -1) : BN[b], [a, c, r] = CAPS[k], s = sd || 1, p = this.pt(b, a[0] * s, a[1], a[2]), q = this.pt(b, c[0] * s, c[1], c[2]).sub(p); ids.push(b); D.push(p.x, p.y, p.z, q.x, q.y, q.z, 1 / max(q.lengthSq(), 1e-9), r * (this.S[b].x + this.S[b].z) / 2); }
    const F = new Float64Array(D), n = ids.length, d = new Float64Array(n), out = [0, 0, 0, 0, 0, 0, 0, 0];
    return (x, y, z) => { // devuelve [hueso, peso, hueso, peso…] (array compartido: usar antes de la siguiente llamada)
      let m = 1e9; for (let i = 0, o = 0; i < n; i++, o += 8) { const px = x - F[o], py = y - F[o + 1], pz = z - F[o + 2], t = clamp((px * F[o + 3] + py * F[o + 4] + pz * F[o + 5]) * F[o + 6]), ax = px - F[o + 3] * t, ay = py - F[o + 4] * t, az = pz - F[o + 5] * t, e = sqrt(ax * ax + ay * ay + az * az) - F[o + 7]; d[i] = e; if (e < m) m = e; }
      let s = 0; for (let j = 0; j < 4; j++) { let k = -1, bst = m + sigma * 3.9; for (let i = 0; i < n; i++) if (d[i] < bst) { bst = d[i]; k = i; } if (k < 0) { out[j * 2] = 0; out[j * 2 + 1] = 0; continue; } const w = exp(-(bst - m) / sigma); d[k] = 1e9; out[j * 2] = ids[k]; out[j * 2 + 1] = w; s += w; }
      for (let j = 1; j < 8; j += 2) out[j] /= s; return out;
    };
  }
  /** Inversa del skinning: posición de enlace → reposo base (coordenadas canónicas para pintar y plegar). */
  toRest(W, x, y, z, out = V()) {
    out.set(0, 0, 0); for (let j = 0; j < 8; j += 2) { const w = W[j + 1]; if (w === 0) continue; const b = W[j]; _v1.set(x, y, z).sub(this.P[b]).applyQuaternion(_q1.copy(this.Q[b]).invert()).divide(this.S[b]).add(this.J0[b]); out.addScaledVector(_v1, w); } return out;
  }
}

/** Escultor: añade primitivas en coordenadas de reposo ligadas a un hueso. s=±1 refleja al lado derecho/izquierdo. */
class Sculpt {
  constructor(sk, F = new Field()) { this.sk = sk; this.F = F; this.s = 1; this.inf = 0; this.q = new THREE.Quaternion(); }
  b(n) { return B[n] ?? B[n + (this.s > 0 ? 'R' : 'L')]; }
  cone(n, a, c, r1, r2, k = .03, {flat = null, caps = null, op = UNI, inf = this.inf} = {}) {
    const b = this.b(n), S = this.sk.S[b], m = (S.x + S.z) / 2, s = this.s, len = S.y;
    this.F.cone(this.sk.pt(b, a[0] * s, a[1], a[2]), this.sk.pt(b, c[0] * s, c[1], c[2]), r1 * m + inf, r2 * m + inf, k, {op, flat: flat && [this.sk.dir(b, flat[0] * s, flat[1], flat[2]).normalize(), flat[3]], caps: caps && [caps[0] * len, caps[1] * len]}); return this;
  }
  ell(n, c, r, k = .03, {rot = null, op = UNI, inf = this.inf} = {}) {
    const b = this.b(n), S = this.sk.S[b], s = this.s, q = this.q.copy(this.sk.Q[b]); if (rot) q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1] * s, rot[2] * s)));
    this.F.ell(this.sk.pt(b, c[0] * s, c[1], c[2]), V(r[0] * S.x + inf, r[1] * S.y + inf, r[2] * S.z + inf), q, k, op); return this;
  }
  box(n, c, h, r, k = .01, {rot = null, op = UNI} = {}) {
    const b = this.b(n), S = this.sk.S[b], s = this.s, q = this.q.copy(this.sk.Q[b]); if (rot) q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1] * s, rot[2] * s)));
    this.F.rbox(this.sk.pt(b, c[0] * s, c[1], c[2]), V(h[0] * S.x, h[1] * S.y, h[2] * S.z), r, q, k, op); return this;
  }
  /** Corta lo que queda hacia n a partir del punto p (reposo, hueso n). */
  cut(n, p, d, k = 0) { const b = this.b(n), s = this.s; this.F.cut(this.sk.pt(b, p[0] * s, p[1], p[2]), this.sk.dir(b, d[0] * s, d[1], d[2]).normalize(), k); return this; }
  both(fn) { this.s = 1; fn(this, 1); this.s = -1; fn(this, -1); this.s = 1; return this; }
}

// — Anatomía. m: corpulencia de miembros; f: feminidad 0..1; g: barriga 0..1 —
function sdLeg(A, m = 1) {
  A.cone('thigh', [.093, .90, .002], [.09, .52, -.004], .083 * m, .053 * m, .03)
    .ell('thigh', [.1, .72, -.028], [.06 * m, .17, .056 * m], .03).ell('thigh', [.088, .74, .032], [.056 * m, .15, .048 * m], .03)
    .ell('thigh', [.075, .56, -.026], [.026, .045, .026], .025).ell('thigh', [.107, .57, -.026], [.024, .05, .024], .025)
    .ell('shin', [.09, .497, -.022], [.04, .046, .036], .03)
    .cone('shin', [.09, .475, .0], [.089, .1, .012], .047 * m, .031, .03)
    .ell('shin', [.078, .365, .034], [.039 * m, .105, .042 * m], .03).ell('shin', [.106, .375, .03], [.034 * m, .1, .036 * m], .03).cone('shin', [.086, .43, -.03], [.088, .16, -.008], .02, .02, .03)
    .ell('foot', [.058, .083, .012], [.012, .015, .014], .02).ell('foot', [.121, .072, .016], [.011, .015, .013], .02);
}
function sdArm(A, m = 1) {
  A.ell('arm', [.193, 1.405, .012], [.055 * m, .078, .058 * m], .03).cone('arm', [.188, 1.38, .012], [.188, 1.135, .015], .046 * m, .036 * m, .03)
    .ell('arm', [.184, 1.262, -.012], [.034 * m, .085, .035 * m], .025).ell('arm', [.194, 1.275, .034], [.034 * m, .1, .034 * m], .025).ell('arm', [.188, 1.13, .03], [.026, .03, .024], .02)
    .cone('fore', [.188, 1.115, .012], [.188, .872, .002], .037 * m, .0255, .025, {flat: [1, 0, 0, .84]})
    .ell('fore', [.197, 1.055, -.008], [.032 * m, .08, .034 * m], .03).ell('fore', [.182, 1.045, .02], [.031 * m, .095, .033 * m], .03);
}
/** Mano (reposo: dedos abajo, palma hacia el cuerpo, pulgar delante). curl: flexión [mcf, ifp, ifd] por dedo (o común);
 *  thumb: puntos del pulgar relativos a la muñeca; mitt: sólo palma y arranque de los dedos (guante corto). Devuelve los puntos de cada dedo. */
const FINGERS = [[-.0285, .093, .043, .026, .021, .0092], [-.0098, .0965, .047, .03, .022, .0095], [.009, .094, .044, .028, .022, .009], [.0265, .087, .034, .021, .019, .0082]];
const GRIP_HOOD = {curl: [[.42, .78, .5], [.62, .86, .5], [.86, .98, .55], [.95, .98, .6]], spread: .03, thumb: [[-.007, -.020, -.017], [-.017, -.050, -.040], [-.040, -.078, -.050], [-.058, -.099, -.043]]};
const GRIP_IDLE = {curl: [[.34, .58, .34], [.42, .66, .38], [.48, .72, .4], [.54, .76, .42]], spread: .012, thumb: [[-.007, -.022, -.018], [-.020, -.055, -.039], [-.032, -.082, -.044], [-.042, -.104, -.040]]};
function sdHand(A, {curl, spread = .03, thumb, inf = 0, mitt = false} = GRIP_IDLE) {
  const W = [.188, .862, .002], tips = [], len = (p, q) => hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); A.inf = inf;
  A.cone('hand', [W[0], W[1] + .03, W[2]], [W[0] - .001, W[1] - .03, W[2]], .0258, .029, .015, {flat: [1, 0, 0, .8]});
  A.box('hand', [W[0] - .001, W[1] - .058, W[2] + .001], [.0035, .03, .0285], .0105 + inf, .02);
  A.ell('hand', [W[0] - .010, W[1] - .042, W[2] - .022], [.013, .028, .016], .015).ell('hand', [W[0] - .008, W[1] - .045, W[2] + .022], [.011, .03, .013], .015);
  FINGERS.forEach(([dz, dy, l1, l2, l3, r], i) => {
    const cu = curl[i], sp = (i - 1.2) * spread; let x = W[0] + .002, y = W[1] - dy, z = W[2] + dz, a = cu[0]; const p = [[x + .001, y + .022, z], [x, y, z]];
    [l1, l2, l3].forEach((l, j) => { x -= sin(a) * l; y -= cos(a) * l * cos(sp); z += sin(sp) * l * cos(a); p.push([x, y, z]); a += cu[j + 1] || 0; });
    A.cone('hand', [x0(p[0][0]), W[1] - .03, W[2] + dz * .5], [p[1][0] + .0035, p[1][1], p[1][2]], .004, .0062, .007).cone('hand', p[0], p[1], r * 1.1, r * 1.08, .008);   // tendón y nudillo
    if (mitt) A.cone('hand', p[1], p[2], r * 1.10, r * 1.04, .004, {caps: [-1, l1 * .56]});
    else A.cone('hand', p[1], p[2], r * 1.06, r * .95, .006).cone('hand', p[2], p[3], r * .97, r * .86, .003).cone('hand', p[3], p[4], r * .87, r * .72, .003).ell('hand', p[2], [r * 1.02, r * 1.02, r * 1.02], .004);
    tips.push(p);
  });
  const q = thumb.map(t => [W[0] + t[0], W[1] + t[1], W[2] + t[2]]);
  A.cone('hand', q[0], q[1], .0155, .0118, .014); if (mitt) A.cone('hand', q[1], q[2], .0118, .0112, .004, {caps: [-1, len(q[1], q[2]) * .5]}); else A.cone('hand', q[1], q[2], .0114, .0102, .004).cone('hand', q[2], q[3], .0104, .0078, .004); tips.push(q);
  A.inf = 0; return tips;
}
const x0 = x => x + .0045;
function sdTorso(A, {m = 1, f = 0, g = 0, bust = f, hip = 1} = {}) {
  A.ell('pelvis', [0, .975, .006], [.158 * hip, .115, .1], .04).ell('spine', [0, 1.1, -.004], [(.138 - .016 * f) * m, .15, .092 * m + .02 * g], .06)
    .ell('chest', [0, 1.285, .012], [(.152 - .012 * f) * m, .2, .108 * m], .06).cone('chest', [-.12, 1.418, .016], [.12, 1.418, .016], .054, .054, .05);
  if (g > 0) A.ell('spine', [0, 1.08, -.05 - .02 * g], [.115 + .02 * g, .13, .07 + .05 * g], .06);
  A.both(A => {
    A.ell('pelvis', [.075 * hip, .915, .06], [.086, .092, .076 + .008 * f], .04)
      .ell('chest', [.112, 1.27, .04], [.055, .14, .058], .05).ell('chest', [.082, 1.37, .072], [.068, .08, .04], .04)
      .cone('chest', [.02, 1.5, .03], [.125, 1.44, .024], .042, .04, .04);
    if (bust > 0) A.ell('chest', [.072, 1.29, -.085], [.056 + .008 * bust, .056 + .008 * bust, .046 + .018 * bust], .035);
    A.ell('chest', [.074, 1.34, -.062], [.082, .062, .044], .04);
  });
}
function sdHead(A, {f = 0} = {}) {
  A.cone('neck', [0, 1.43, .022], [0, 1.57, .004], .06 - .009 * f, .054 - .008 * f, .03);
  A.both(A => A.cone('neck', [.045, 1.56, .02], [.018, 1.45, -.03], .013, .014, .025));   // esternocleidomastoideo
  A.ell('head', [0, 1.694, .012], [.0765, .083, .096], .02).ell('head', [0, 1.648, -.032], [.062, .085, .064], .03).ell('head', [0, 1.715, -.04], [.0625, .05, .052], .03);
  A.both(A => A.cone('head', [.053, 1.625, .008], [.02 + .004 * (1 - f), 1.574, -.066], .02, .018, .03)   // mandíbula
    .ell('head', [.044, 1.645, -.062], [.023, .02, .021], .03));                                            // pómulos
  A.ell('head', [0, 1.572, -.078], [.021, .018, .018], .03);                                              // mentón
  A.ell('head', [0, 1.609, -.079], [.03, .024, .024], .02);                                               // arco dental
  A.both(A => A.ell('head', [.0325, 1.6685, -.109], [.02, .0135, .018], .02, {op: SUB}));               // cuencas
  A.both(A => A.cone('head', [.012, 1.687, -.0945], [.046, 1.6865, -.078], .0085, .0075, .016)          // cejas
    .ell('head', [.0325, 1.6675, -.0825], [.0155, .0128, .0125], .004));                                  // globo y párpados
  A.cone('head', [0, 1.684, -.092], [0, 1.648, -.1135], .007, .0098, .014).both(A => A.ell('head', [.0098, 1.6425, -.1045], [.008, .0072, .0105], .008));
  A.ell('head', [0, 1.6145, -.0985], [.0225, .0058, .0085], .008).ell('head', [0, 1.6045, -.0975], [.0195, .0068, .0088], .008).ell('head', [0, 1.6098, -.1115], [.025, .0012, .0065], .003, {op: SUB});
  A.both(A => A.ell('head', [.0795, 1.655, .012], [.0085, .033, .02], .008, {rot: [.25, .35, .1]}).ell('head', [.0885, 1.657, .008], [.006, .021, .012], .005, {op: SUB, rot: [.25, .35, .1]}).ell('head', [.079, 1.632, .004], [.008, .011, .01], .006));
}
/** Pelo corto con degradado en nuca y patillas. top: volumen extra arriba. */
function sdHairShort(A, top = 0) {
  A.ell('head', [0, 1.698 + top * .3, .014], [.0787, .0865 + top * .7, .0982], .02).ell('head', [0, 1.650, .049], [.0592, .054, .0495], .03).ell('head', [0, 1.738 + top * .5, -.042], [.0585, .036 + top * .5, .046], .03);
  A.cone('head', [-.03, 1.655, -.125], [.03, 1.655, -.125], .056, .056, .02, {op: SUB, inf: 0});   // frente
  A.both(A => A.cone('head', [.07, 1.672, -.095], [.075, 1.63, -.05], .04, .037, .02, {op: SUB, inf: 0}).ell('head', [.092, 1.640, .012], [.030, .040, .030], .02, {op: SUB, inf: 0}));
  A.cut('head', [0, 1.612, .05], [0, -1, -.12], .035);
}
/** Casco de carretera con canales de ventilación. */
const HEL = {c: [0, 1.7135, .008], r: [.0985, .0865, .136]};
function sdHelmet(A) {
  const [cx, cy, cz] = HEL.c, [rx, ry, rz] = HEL.r, top = (x, z, e = 1) => cy + ry * e * sqrt(max(0, 1 - (x / rx / e) ** 2 - ((z - cz) / rz / e) ** 2));
  A.ell('head', HEL.c, HEL.r, 0).ell('head', [0, 1.7, .075], [.08, .066, .078], .03);
  const slot = (x, z0, z1, w, dy = 0) => { const zm = (z0 + z1) / 2, p = z => [x, top(x, z) - .012 + dy, z]; for (const [a, b] of [[z0, zm], [zm, z1]]) A.cone('head', p(a), p(b), .034, .034, .007, {op: SUB, flat: [1, 0, 0, w]}); };
  slot(0, -.078, -.012, .34); slot(0, .032, .07, .28);
  A.both(() => { slot(.0445, -.070, -.012, .30); slot(.0445, .030, .066, .24); });
  A.both(A => A.cone('head', [.086, 1.752, -.052], [.096, 1.748, .012], .013, .011, .007, {op: SUB, flat: [0, 1, 0, .8]}).cone('head', [.096, 1.747, .045], [.084, 1.742, .085], .010, .009, .007, {op: SUB, flat: [0, 1, 0, .8]}));   // laterales
  // salidas traseras (acanaladuras)
  A.cone('head', [0, 1.752, .150], [0, 1.70, .160], .017, .013, .008, {op: SUB, flat: [1, 0, 0, .8]});
  A.both(A => A.cone('head', [.036, 1.752, .140], [.031, 1.698, .148], .017, .013, .008, {op: SUB, flat: [1, 0, 0, .7]}).cone('head', [.068, 1.745, .105], [.060, 1.695, .118], .015, .011, .008, {op: SUB, flat: [1, 0, 0, .7]}));
  A.ell('head', [0, 1.695, .012], [.0835, .091, .105], .004, {op: SUB});
  A.cut('head', [0, 1.709, -.1], [0, -1, -.17], .012);
}

// ═════════════════════════════ 4 · CINEMÁTICA INVERSA ═════════════════════════════

const _n = V(), _p = V(), _u = V(), _l = V(), _hx = V(), _hy = V(), _hz = V(), _m = new THREE.Matrix4();
/** Base cuyo eje -Y apunta a d y cuyo X es la bisagra x. */
function aim(q, d, x) { _hy.copy(d).negate(); _hz.crossVectors(x, _hy).normalize(); _hx.crossVectors(_hy, _hz).normalize(); return q.setFromRotationMatrix(_m.makeBasis(_hx, _hy, _hz)); }
/** IK de dos huesos: A (raíz) → T (objetivo). pole: hacia dónde dobla; back=true para codos. Escribe P/Q de a y b y devuelve el extremo real en end. */
function solve2(sk, a, b, l1, l2, T, pole, back, end) {
  const A = sk.P[a]; _n.subVectors(T, A); const dist = clamp(_n.length(), abs(l1 - l2) + .02, (l1 + l2) * .9985); _n.normalize();
  _p.copy(pole).addScaledVector(_n, -pole.dot(_n)).normalize(); const c = (l1 * l1 + dist * dist - l2 * l2) / (2 * dist), h = sqrt(max(l1 * l1 - c * c, 0));
  _u.copy(_n).multiplyScalar(c).addScaledVector(_p, h); const K = sk.P[b].copy(A).add(_u); end.copy(A).addScaledVector(_n, dist); _l.subVectors(end, K).normalize(); _u.normalize();
  _v2.crossVectors(_n, _p); if (back) _v2.negate(); aim(sk.Q[a], _u, _v2); aim(sk.Q[b], _l, _v2); return end;
}
const _qx = new THREE.Quaternion(), XA = V(1, 0, 0), YA = V(0, 1, 0), ZA = V(0, 0, 1);
/** Orientación global: guiñada (rad, + a la derecha), cabeceo hacia delante y alabeo (+ a la derecha). */
function ypr(q, yaw, pitch, roll) { q.setFromAxisAngle(YA, -yaw).multiply(_qx.setFromAxisAngle(ZA, -roll)); return q.multiply(_qx.setFromAxisAngle(XA, -pitch)); }
/** Coloca b (hijo) según el giro ya fijado de su padre a. */
function hang(sk, a, b) { return sk.P[b].copy(sk.J[b]).sub(sk.J[a]).applyQuaternion(sk.Q[a]).add(sk.P[a]); }
/** Reparte media torsión de la mano por el antebrazo. */
function twistFore(sk, fore, hand, k = .75) { _qx.copy(sk.Q[fore]).invert().multiply(sk.Q[hand]); const w = 2 * atan2(_qx.y, _qx.w), a = w > PI ? w - TAU : w < -PI ? w + TAU : w; sk.Q[fore].multiply(_qx.setFromAxisAngle(YA, a * k)); }

// ═════════════════════════════ 5 · GEOMETRÍA DE LA BICI Y POSE DEL CICLISTA ═════════════════════════════

const DEG = PI / 180;
const BIKE = (() => {
  const r = .345, wb = 1.02, hta = 71.5 * DEG, sta = 73.5 * DEG, off = .045, bb = V(0, .275, 0), rear = V(0, r, wb / 2), front = V(0, r, -wb / 2);
  bb.z = rear.z - sqrt(.43 ** 2 - (r - bb.y) ** 2);
  const su = V(0, sin(hta), cos(hta)), sn = V(0, cos(hta), -sin(hta)), s0 = front.clone().addScaledVector(sn, -off);   // eje de dirección: s0 + t·su
  const st = V(0, sin(sta), cos(sta)), at = t => s0.clone().addScaledVector(su, t), seat = t => bb.clone().addScaledVector(st, t);
  const saddle = seat(.69); saddle.z += .012;
  const stem0 = at(.594), bar = stem0.clone().add(V(0, .0195, -.0885));
  return {r, wb, bb, rear, front, su, sn, s0, st, at, seat, saddle, stem0, bar, crank: .172, q: .118};
})();
/** Punto de contacto de la palma derecha en la maneta y base de la mano (ejes de reposo: X afuera, -Y dedos, -Z pulgar). */
const HOOD = {};
{ const m = V(-.56, -.83, 0).normalize(), yaw = 19 * DEG, a = V(sin(yaw), 0, -cos(yaw)); a.addScaledVector(m, -m.dot(a)).add(V(0, -.05, 0)); a.addScaledVector(m, -m.dot(a)).normalize();
  const x = m.clone().negate(), y = a.clone().negate(), z = V().crossVectors(x, y); HOOD.q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  HOOD.c = V(.2145, BIKE.bar.y - .006, BIKE.bar.z - .082).addScaledVector(x, .0195).addScaledVector(z, .026); }

const REST0 = {steer: 0, crank: 0, standing: 0, brake: 0, tuck: 0, footDown: 0, headYaw: 0, lean: 0, speed: 0};
const _tR = V(), _tL = V(), _qs = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _rk = new THREE.Quaternion(), _e = V(), _pole = V(), _fp = V(), _qf = new THREE.Quaternion(), _hc = V();

/** Inclinación del pie (punta abajo +) según el ángulo de la biela. */
const pedalPitch = (c, st) => .22 + .17 * cos(c - 230 * DEG) + (st || 0) * .08;
/** Ángulo del balanceo de la bici bajo el ciclista (pie contra pedal al ir de pie; apoyo al pararse). */
const rockAngle = s => (s.standing || 0) * .11 * sin(s.crank || 0) + (s.footDown || 0) * .07;

function spineFK(sk, ph, hipQ, yaw, roll) {   // columna: reparte la flexión entre pelvis, lumbar y dorsal
  sk.Q[B.pelvis].copy(hipQ); hang(sk, B.pelvis, B.spine); ypr(sk.Q[B.spine], yaw * .5, ph * .92, roll * .5); hang(sk, B.spine, B.chest); ypr(sk.Q[B.chest], yaw, ph * 1.14, roll);
}
/** Pose completa del ciclista a partir del estado de la bici (en el espacio de la bici sin inclinar). */
function poseRide(sk, s, fp = false) {
  const st = s.standing || 0, tk = (s.tuck || 0) * (1 - st), fd = s.footDown || 0, br = s.brake || 0, cr = s.crank || 0, cL = s.crankL ?? cr + PI, cR = s.crankR ?? cr;
  const rock = rockAngle(s); _rk.setFromAxisAngle(ZA, rock);
  const steer = clamp(s.steer || 0, -.9, .9), sr = sin(cr), sway = sin(cr) * (.012 + .035 * st);
  // manos: siguen al manillar (giro sobre el eje de dirección y balanceo)
  _qs.setFromAxisAngle(BIKE.su, -steer);
  const hand = (sd, T, Q) => {
    T.copy(HOOD.c); T.x *= sd; Q.copy(HOOD.q); if (sd < 0) { Q.y *= -1; Q.z *= -1; }   // reflejo en X
    _e.copy(sk.J0[B.handR]).x *= sd; _hc.set(sd * (.188 - .0155), .862 - .058, 0).sub(_e).multiply(sk.S[B.handR]).applyQuaternion(Q);   // palma → muñeca
    T.sub(_hc).sub(BIKE.s0).applyQuaternion(_qs).add(BIKE.s0).applyQuaternion(_rk); Q.premultiply(_qs).premultiply(_rk);
  };
  hand(1, _tR, sk.Q[B.handR]); hand(-1, _tL, sk.Q[B.handL]);
  // pelvis
  const P = sk.P[B.pelvis], seatY = BIKE.saddle.y + .084 + .04, bob = cos(2 * cr);
  P.set(-sway * st + fd * -.035, seatY, BIKE.saddle.z - .022);
  P.y += st * (.075 - .018 * bob) - tk * .004; P.z += st * (-.17 + .012 * bob) - tk * .015 + br * .03 * (1 - fd);
  P.y += (sin(cr * 2) * .0015) * (1 - st);
  P.y = lerp(P.y, .925, fd); P.z = lerp(P.z, BIKE.saddle.z - .24, fd);
  const roll = -sr * (.03 + .05 * st) + fd * -.03, yaw = -sr * (.03 + .03 * st) + steer * .10;
  // inclinación del tronco: la que deja el brazo con la flexión de codo deseada
  const ks = fp ? FP.arm : 1, l1 = sk.len(B.armR, B.foreR), l2 = sk.len(B.foreR, B.handR), reach = (l1 + l2) * (.935 - tk * .19 - st * .035 + br * .02);
  _hc.copy(_tR).add(_tL).multiplyScalar(.5); let lo = -.1, hi = 1.35;
  for (let i = 0; i < 9; i++) {
    const ph = (lo + hi) / 2; ypr(_qh, yaw * -.6, ph * .72, roll); spineFK(sk, ph, _qh, 0, 0);
    _e.copy(sk.J[B.armR]).add(sk.J[B.armL]).multiplyScalar(.5).sub(sk.J[B.chest]); _e.z -= .018; _e.applyQuaternion(sk.Q[B.chest]).add(sk.P[B.chest]);
    const half = hypot(_e.y - _hc.y, _e.z - _hc.z, .035); if (half > reach) lo = ph; else hi = ph;
  }
  const ph = clamp((lo + hi) / 2, .05, 1.3); ypr(_qh, yaw * -.6, ph * .72, roll); spineFK(sk, ph, _qh, yaw * .8, roll * -.35);
  if (fp) sk.P[B.chest].add(FP.shoulder);
  // cabeza: mira al frente compensando el tronco
  const hy = clamp((s.headYaw || 0) + steer * .55, -1.25, 1.25), hp = .10 + tk * .10 - .02 * st, hr = -(s.lean || 0) * .55;
  hang(sk, B.chest, B.neck); ypr(sk.Q[B.neck], hy * .4, lerp(ph * 1.14, hp, .52), hr * .4); hang(sk, B.neck, B.head); ypr(sk.Q[B.head], hy, hp, hr);
  // brazos
  for (const sd of [1, -1]) {
    const R = sd > 0, a = R ? B.armR : B.armL, f = R ? B.foreR : B.foreL, h = R ? B.handR : B.handL, c = R ? B.clavR : B.clavL, T = R ? _tR : _tL;
    hang(sk, B.chest, c); sk.Q[c].copy(sk.Q[B.chest]).multiply(_qx.setFromAxisAngle(YA, sd * .10));   // hombros adelantados
    sk.P[a].copy(sk.J[a]).sub(sk.J[c]).applyQuaternion(sk.Q[c]).add(sk.P[c]);
    _pole.set(sd * (.55 + .35 * tk), -.55 + .15 * tk, .62); solve2(sk, a, f, l1 * ks, l2 * ks, T, _pole, true, sk.P[h]); twistFore(sk, f, h);
  }
  // piernas
  for (const sd of [1, -1]) {
    const R = sd > 0, a = R ? B.thighR : B.thighL, k = R ? B.shinR : B.shinL, f = R ? B.footR : B.footL, t = R ? B.toeR : B.toeL, c = R ? cR : cL;
    hang(sk, B.pelvis, a); const pit = pedalPitch(c, st);
    _fp.set(sd * BIKE.q, BIKE.bb.y + BIKE.crank * cos(c), BIKE.bb.z - BIKE.crank * sin(c)).applyQuaternion(_rk); ypr(_qf, sd * .05, pit, 0); _qf.premultiply(_rk);
    if (!R && fd > 0) { _e.set(-.285, 0, BIKE.saddle.z - .30); _fp.lerp(_e, fd); _fp.y += sin(fd * PI) * .05 - .012 * fd; _qf.slerp(ypr(_qx, -.22, 0, 0), fd); }
    sk.Q[f].copy(_qf); _e.set(sd * .091, -.013, -.105).sub(sk.J[f]).applyQuaternion(_qf); _tR.copy(_fp).sub(_e);
    _pole.set(sd * .12, .25, -1); solve2(sk, a, k, sk.len(a, k), sk.len(k, f), _tR, _pole, false, sk.P[f]); hang(sk, f, t); sk.Q[t].copy(_qf);
  }
}
/** Trucos de primera persona: la cámara retrocede y baja respecto a la cabeza real para que se vean manos y manillar mirando al frente;
 *  los hombros acompañan y los brazos se alargan lo justo para seguir llegando a las manetas. */
const FP = {eye: V(0, 1.40, .19), shoulder: V(0, -.07, .34), arm: 1.47};
/** Posición de los ojos en el espacio de la bici sin inclinar. */
function eyeRide(sk, s, fp, out) {
  const h = B.head; if (!fp) return out.set(0, .103, -.112).applyQuaternion(sk.Q[h]).add(sk.P[h]);
  const st = s.standing, tk = s.tuck * (1 - st), y = s.headYaw; out.copy(FP.eye); out.x += sin(y) * .05 - sin(s.crank) * (.003 + .022 * st); out.z += (1 - cos(y)) * .03 - tk * .06 - st * .10 + s.brake * .02; out.y += -tk * .09 + st * .13 - st * .016 * cos(2 * s.crank) + .0025 * cos(2 * s.crank);
  return out;
}
/** Pose de enlace del ciclista: ambos pies a media pedalada para repartir la deformación. */
const BIND_RIDE = {...REST0, crankR: 1.75, crankL: 1.75};

// ═════════════════════════════ 6 · CUERPO Y ROPA DEL PERSONAJE PRINCIPAL ═════════════════════════════

const SKIN = 0xcf9b7c;
/** Material único: rugosidad, metal y barniz por vértice (atributo `surf`), color × atlas. */
function heroMaterial(extra = {}) {
  const m = new THREE.MeshPhysicalMaterial({vertexColors: true, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: .08, ...extra});
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 surf; varying vec3 vSurf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSurf;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vSurf.x;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vSurf.y;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= vSurf.z;');
  };
  m.customProgramCacheKey = () => 'heroe'; return m;
}

/** Campo de todo el cuerpo → oclusión ambiental aproximada por vértice. */
function aoFrom(fields, strength = 1) {
  const D = [.012, .03, .06, .11];
  return (x, y, z, nx, ny, nz) => { let o = 0, w = 1; for (const h of D) { let d = 1; for (const F of fields) d = min(d, F.ev(x + nx * h, y + ny * h, z + nz * h)); o += w * max(0, h - d) / h; w *= .8; } return clamp(1 - o * .27 * strength, .12, 1); };
}

/** Pliegues de tela en coordenadas canónicas del tronco (x lateral, y altura, z). */
function foldNoise(x, y, z, f = 1) {
  const w = noise3(x * 5, y * 5, z * 5) * 1.3 + noise3(x * 9 + 7, y * 9, z * 9) * .4;
  const a = .5 + .5 * sin((y * 46 + abs(x) * 38 + w * 2.6) * f), b = .5 + .5 * sin((y * 30 - abs(x) * 60 + w * 3 + 2) * f);
  return a * a * a * .8 + b * b * b * .7 - .4;
}

/** Construye el personaje (malla con piel) en la pose de enlace dada. kind: 'ride' | 'walk'. */
function buildHero(kind, {jersey, helmet = kind === 'ride'}) {
  const sk = new Skel(), ride = kind === 'ride';
  if (ride) poseRide(sk, BIND_RIDE); else standBind(sk);
  const G = new Geo(true), H = new Geo(true), T = new Geo(true), stats = {};   // G: extremidades · H: cabeza · T: tronco (se oculta en primera persona)
  const all = [...Array(NB).keys()], side = s => all.filter(b => sk.side[b] !== -s), W = {R: sk.weigher(side(1)), L: sk.weigher(side(-1)), all: sk.weigher()};
  // — campos —
  const t = V(), torsoIn = new Sculpt(sk); sdTorso(torsoIn);
  const shirt = new Sculpt(sk); shirt.inf = .011; sdTorso(shirt); shirt.inf = 0;
  shirt.cone('chest', [0, 1.3, .006], [0, 1.23, .004], .135, .135, .08, {flat: [0, 0, 1, .82]}).cone('spine', [0, 1.2, .0], [0, 1.0, .004], .138, .155, .08, {flat: [0, 0, 1, .78]});
  shirt.ell('pelvis', [0, .965, .012], [.181, .12, .127], .04).both(A => A.ell('pelvis', [.07, .915, .062], [.096, .09, .088], .04));
  shirt.both(A => A.cone('arm', [.186, 1.415, .012], [.195, 1.205, .014], .066, .065, .05, {caps: [-1, .185]}));
  const shirtW = sk.weigher([B.pelvis, B.spine, B.chest, B.clavR, B.clavL, B.armR, B.armL, B.thighR, B.thighL]);
  shirt.F.relief((x, y, z, d) => {
    if (d > .03 || d < -.03) return d; const w = shirtW(x, y, z); sk.toRest(w, x, y, z, t);
    const ax = abs(t.x), arm = smooth(.15, .19, ax), low = smooth(1.22, 1.0, t.y), side = smooth(.05, .14, ax) * smooth(1.42, 1.3, t.y);
    return d - (arm > .5 ? .003 : .001 + .0045 * low + .0035 * side) * foldNoise(t.x, t.y, t.z * .8);
  });
  const torso0 = new Field(); torso0.ops = shirt.F.ops.slice();
  shirt.cone('neck', [0, 1.40, .022], [0, 1.60, .0], .0535, .0535, .003, {op: SUB});
  shirt.cut('pelvis', [0, .905, 0], [0, -1, .0], .006);
  const shorts = new Sculpt(sk); shorts.inf = .007;
  shorts.ell('pelvis', [0, .97, .006], [.158, .115, .1], .04);
  shorts.both(A => { A.ell('pelvis', [.075, .915, .06], [.086, .092, .076], .04).cone('thigh', [.093, .90, .002], [.092, .575, -.002], .089, .076, .035, {caps: [-1, .305]}).ell('thigh', [.09, .76, .03], [.062, .14, .055], .03); });
  const shortsW = sk.weigher([B.pelvis, B.thighR, B.thighL]);
  shorts.F.relief((x, y, z, d) => { if (d > .03 || d < -.03) return d; const w = shortsW(x, y, z); sk.toRest(w, x, y, z, t); return d - (.0015 + .005 * smooth(.72, .9, t.y) * smooth(.1, -.04, t.z) + .003 * smooth(.72, .62, t.y)) * foldNoise(t.x * .8, t.y, t.z, .9); });
  shorts.cut('pelvis', [0, 1.045, 0], [0, 1, 0]);
    const part = (s, fn) => { const A = new Sculpt(sk); A.s = s; fn(A); return A.F; };
  const grip = ride ? GRIP_HOOD : GRIP_IDLE;
  const head = new Sculpt(sk); sdHead(head);
  const lite = new Sculpt(sk); sdTorso(lite); lite.inf = .004; lite.ell('head', [0, 1.68, -.01], [.077, .1, .1], .02);   // cuerpo simplificado para la oclusión
  lite.both(A => { for (const k of ['arm', 'fore', 'thigh', 'shin', 'foot']) { const [a, c, r] = CAPS[k]; A.cone(k, a, c, r * 1.1, r * .9, .03); } });
  const AO = aoFrom([lite.F]);
  const made = {};   // la pose de enlace es simétrica: el lado izquierdo es el reflejo del derecho
  const add = (g, name, F, h, n, opt, mo) => { const twin = /I$/.test(name) && made[name.slice(0, -1) + 'D'], m = twin ? mirror(twin) : meshField(F, h, n, mo); if (opt.under && !twin) cull(m, opt.under); made[name] = m; g.add(m, {ao: AO, ...opt}); stats[name] = m.T.length / 3; return m; };
  /** Oscurece las tapas de las bocas (mangas, perneras) para que parezcan huecas. */
  const mouth = (col, list) => { const base = rgb(col), dk = base.map(c => c * .06), L = list.map(([bn, y]) => ({d: sk.dir(B[bn], 0, -1, 0), p: sk.pt(B[bn], sk.J0[B[bn]].x, y, 0)})); return (x, y, z, nx, ny, nz) => { for (const o of L) if (nx * o.d.x + ny * o.d.y + nz * o.d.z > .72 && abs((x - o.p.x) * o.d.x + (y - o.p.y) * o.d.y + (z - o.p.z) * o.d.z) < .012) return dk; return base; }; };
  const uvBy = (W, fn) => (x, y, z) => fn(sk.toRest(W(x, y, z), x, y, z, t));
  { const m = meshField(shirt.F, .011, 3700, {maxLen: .045}), arm = new Uint8Array(m.P.length / 3), split = [[], []]; stats.camiseta = m.T.length / 3;
    for (let i = 0; i < arm.length; i++) { const p = sk.toRest(shirtW(m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2]), m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2], t); arm[i] = abs(p.x) > .105 && p.y > 1.17 ? 1 : 0; }
    for (let i = 0; i < m.T.length; i += 3) split[arm[m.T[i]] + arm[m.T[i + 1]] + arm[m.T[i + 2]] > 1 ? 1 : 0].push(m.T[i], m.T[i + 1], m.T[i + 2]);
    const opt = {ao: AO, color: mouth(0xffffff, [['armR', 1.2305], ['armL', 1.2305]]), rough: .86, weights: shirtW, uv: uvBy(shirtW, UVJ)};
    split.forEach((L, j) => { const map = new Map(), q = {P: [], N: [], T: []}; for (const v of L) { if (!map.has(v)) { map.set(v, q.P.length / 3); for (let e = 0; e < 3; e++) { q.P.push(m.P[v * 3 + e]); q.N.push(m.N[v * 3 + e]); } } q.T.push(map.get(v)); } (j ? G : T).add(q, opt); }); }
  add(G, 'pantalón', shorts.F, .011, 2200, {color: mouth(0xffffff, [['thighR', .595], ['thighL', .595]]), rough: .9, weights: shortsW, uv: uvBy(shortsW, UVS)}, {maxLen: .05});
  const HEMN = rgb(0x1c2331), HEMJ = rgb(jersey).map(c => c * .8);
  for (const [sl, th] of [['armR', 'thighR'], ['armL', 'thighL']]) { // remates limpios de mangas y perneras
    const a = B[sl], q = B[th], sx = sk.side[a]; G.add(hem(shirt.F, sk.pt(a, sx * .1935, 1.2375, .014), sk.dir(a, 0, 1, 0), .10), {color: 0x1c2331, rough: .86, weights: shirtW, ao: AO});
    G.add(hem(shorts.F, sk.pt(q, sx * .092, .6025, -.002), sk.dir(q, 0, 1, 0), .115, .0018, .009), {color: 0x1b1e25, rough: .9, weights: shortsW, ao: AO}); }
  T.add(hem(shirt.F, sk.pt(B.pelvis, 0, .912, .01), sk.dir(B.pelvis, 0, 1, 0), .23, .0032, .010, 44), {color: (x, y, z) => { sk.toRest(shirtW(x, y, z), x, y, z, t); return abs(t.x) > .125 ? HEMN : HEMJ; }, rough: .86, weights: shirtW, ao: AO});
  const SOCK = 0xe8e8e6, SOLE = 0xf0efeb;
  const glove = s => part(s, A => { sdHand(A, {...grip, inf: .0021, mitt: true}); A.cone('fore', [.188, .915, .002], [.188, .862, .002], .0288, .0305, .016, {flat: [1, 0, 0, .88]}); A.cut('fore', [.188, .898, 0], [0, 1, 0], .003); }), gloves = ride ? [glove(1), glove(-1)] : [null, null];
  for (const s of [1, -1]) {
    const w = s > 0 ? W.R : W.L, n = s > 0 ? 'D' : 'I', cloth = {weights: w, rough: .85};
    add(G, 'pierna' + n, part(s, A => { sdLeg(A); A.cut('thigh', [.09, .63, 0], [0, 1, 0]).cut('shin', [.09, .16, 0], [0, -1, 0]); }), .009, 900, {color: SKIN, rough: .52, weights: w, uv: uvBy(w, UVK)});
    add(G, 'brazo' + n, part(s, A => { sdArm(A); A.cut('arm', [.188, 1.255, 0], [0, 1, 0]).cut('hand', [.188, .85, 0], [0, -1, 0]); }), .0085, 1100, {color: SKIN, rough: .52, weights: w, under: s > 0 ? gloves[0] : gloves[1], uv: uvBy(w, UVK)}, {maxLen: .035});
    let tips; const hb = s > 0 ? B.handR : B.handL, hq = sk.Q[hb].clone().invert(), HF = part(s, A => { tips = sdHand(A, grip); }), GF = s > 0 ? gloves[0] : gloves[1];
    const hr = (x, y, z) => { t.set(x, y, z).sub(sk.P[hb]).applyQuaternion(hq).divide(sk.S[hb]).add(sk.J0[hb]); t.x *= s; return t; };   // mano en reposo (como derecha)
    const nails = tips.map((p, i) => { const a = V(...p[p.length - 2]), c = V(...p[p.length - 1]), d = c.clone().sub(a).normalize(), up = i < 4 ? V(-d.y, d.x, 0).multiplyScalar(d.y < 0 ? 1 : -1) : V(.75, .1, -.35); up.addScaledVector(d, -up.dot(d)).normalize(); return {c: c.addScaledVector(d, -.0005), d, up, w: V().crossVectors(d, up)}; });
    const sk0 = rgb(SKIN), nail = rgb(0xe9c3b2), red = rgb(0xc07a60);
    add(G, 'mano' + n, HF, .0036, ride ? 1900 : 2000, {color: (x, y, z, nx, ny, nz) => {
      const p = hr(x, y, z), nn = _v1.set(nx, ny, nz).applyQuaternion(hq); nn.x *= s;
      for (const o of nails) { _v2.copy(p).sub(o.c); const a = _v2.dot(o.d), b = _v2.dot(o.w), h = _v2.dot(o.up); if (h > .0015 && nn.dot(o.up) > .35 && (a / .0072) ** 2 + (b / .0056) ** 2 < 1) return nail; }
      let k = 0; for (const q of tips) for (let j = 1; j < q.length - 1; j++) k = max(k, 1 - hypot(p.x - q[j][0], p.y - q[j][1], p.z - q[j][2]) / .017); k = clamp(k) * .55; return [lerp(sk0[0], red[0], k), lerp(sk0[1], red[1], k), lerp(sk0[2], red[2], k)];
    }, rough: .5, weights: w, under: GF, uv: (x, y, z) => { const p = hr(x, y, z); return inReg(REG.skin, tri(p.z * 14 + p.x * 9), tri(p.y * 11)); }}, {maxLen: .02});
    if (ride) add(G, 'guante' + n, GF, .0042, 1350, {color: 0xffffff, rough: .82, weights: w, uv: (x, y, z) => UVG(hr(x, y, z))}, {maxLen: .022});
    add(G, 'calcetín' + n, part(s, A => { A.inf = .0028; sdLeg(A); A.inf = 0; A.cone('shin', [.089, .172, .008], [.089, .183, .007], .0405, .041, .006, {caps: [0, .012]}).cut('shin', [.09, .188, 0], [0, 1, 0], .003).cut('foot', [.09, .06, 0], [0, -1, 0]); }), .0085, 260, {color: SOCK, ...cloth});
    add(G, 'zapatilla' + n, part(s, A => {
      A.ell('foot', [.089, .046, .05], [.036, .048, .037], .03).cone('foot', [.089, .062, .015], [.092, .044, -.08], .039, .035, .03).ell('foot', [.094, .035, -.105], [.046, .032, .055], .03).ell('toe', [.092, .03, -.155], [.0405, .027, .045], .03)
        .cone('foot', [.089, .075, .02], [.089, .112, .022], .043, .043, .025, {caps: [0, .034]}).ell('foot', [.089, .112, .03], [.034, .014, .04], .008, {op: SUB}).cone('foot', [.09, .098, -.018], [.092, .066, -.075], .021, .016, .012, {flat: [0, .45, .89, .55]});
      A.cut('foot', [.09, .017, 0], [0, -1, 0]); }), .0075, 720, {color: 0xffffff, rough: .75, weights: w, uv: uvBy(w, UVZ)}, {maxLen: .035});
    add(G, 'suela' + n, part(s, A => {
      A.ell('foot', [.089, .014, .048], [.0405, .045, .043], .03).cone('foot', [.089, .014, .03], [.093, .014, -.09], .039, .044, .03).ell('toe', [.093, .016, -.13], [.0475, .05, .072], .03);
      A.cut('foot', [.09, .026, 0], [0, 1, .03], .004).cut('foot', [.09, 0, 0], [0, -1, 0], .004).cut('toe', [.09, .002, -.15], [0, -1, -.16], .01); }), .0075, 240, {color: SOLE, rough: .7, weights: w}, {maxLen: .045});
    // cordones
    for (let i = 0; i < 5; i++) { const z = -.032 - i * .0125, y = .0985 - i * .0095, c = curve([sk.pt(w === W.R ? B.footR : B.footL, s * (.09 - .02), y - .007, z), sk.pt(s > 0 ? B.footR : B.footL, s * .0905, y + .002, z), sk.pt(s > 0 ? B.footR : B.footL, s * (.091 + .02), y - .007, z)], 5); G.add(sweep(c, .0024, 5), {color: SOLE, rough: .8, weights: w}); }
  }
  { // tirilla: para cada ángulo busca la altura a la que el cuello corta la camiseta
    const ring = [], A = sk.pt(B.neck, 0, 1.40, .022), Z = sk.pt(B.neck, 0, 1.57, .004), d = V().subVectors(Z, A).normalize(), ux = sk.dir(B.neck, 1, 0, 0), uz = V().crossVectors(ux, d);
    for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, p = V().copy(A).addScaledVector(ux, .0635 * cos(a)).addScaledVector(uz, .0635 * sin(a)); let h = .14; for (; h > 0; h -= .002) if (torso0.ev(p.x + d.x * h, p.y + d.y * h, p.z + d.z * h) < 0) break; ring.push(h); }
    const sm = ring.map((_, i) => { let q = 0; for (let j = -3; j <= 3; j++) q += ring[(i + j + 28) % 28]; return q / 7; }), path = sm.map((h, i) => { const a = i / 28 * TAU; return V().copy(A).addScaledVector(ux, .0625 * cos(a)).addScaledVector(uz, .0625 * sin(a)).addScaledVector(d, h + .003); });
    T.add(sweep(path, [.0032, .0088], 8, {closed: true, up: d}), {color: 0x1c2331, rough: .85, weights: sk.weigher([B.chest, B.neck]), ao: AO}); }
  const hw = sk.weigher([B.chest, B.neck, B.head]), HO = [B.head, 1, 0, 0, 0, 0, 0, 0], ho = () => HO; head.cut('neck', [0, 1.44, 0], [0, -1, 0]);
  add(H, 'cabeza', head.F, .006, 1750, {color: SKIN, rough: .5, weights: hw, uv: uvBy(hw, UVH)}, {maxLen: .03});
  const hair = new Sculpt(sk); sdHairShort(hair, helmet ? 0 : .02); hair.F.relief((x, y, z, d) => d > .02 || d < -.02 ? d : d - (helmet ? .001 : .0026) * (noise3(x * 150, y * 45, z * 55) + .6 * noise3(x * 320, y * 80, z * 90)));
  const SKL = rgb(SKIN), HAIR = rgb(0x35241a); add(H, 'pelo', hair.F, .0072, helmet ? 600 : 1800, {color: (x, y, z) => { const k = .8 + .45 * noise3(x * 260, y * 60, z * 50), f = clamp(-head.F.ev(x, y, z) < -.0035 ? 0 : 1 + (-.0005 - head.F.ev(x, y, z)) / .003) * .6; return HAIR.map((c, i) => lerp(c * k, SKL[i] * .55, f)); }, rough: .55, weights: ho}, {maxLen: .03});
  if (helmet) {
    const hel = new Sculpt(sk); sdHelmet(hel); const hao = aoFrom([hel.F, head.F, hair.F], 1.1), iq = sk.Q[B.head].clone().invert();
    const WH = rgb(0xf2f2ef), BK = rgb(0x101114); // casco: carcasa clara, interior (EPS) negro
    add(H, 'casco', hel.F, .0062, 1900, {ao: hao, rough: .32, coat: .8, weights: ho, color: (x, y, z) => { t.set(x, y, z).sub(sk.P[B.head]).applyQuaternion(iq).add(sk.J0[B.head]); const e = hypot((t.x - HEL.c[0]) / HEL.r[0], (t.y - HEL.c[1]) / HEL.r[1], (t.z - HEL.c[2]) / HEL.r[2]); return e < .93 && t.z < .1 ? BK : WH; }}, {maxLen: .03});
    // correas
    for (const s of [1, -1]) for (const pts of [[[.083, 1.70, -.035], [.0795, 1.655, -.022], [.073, 1.612, -.012]], [[.082, 1.69, .06], [.086, 1.65, .038], [.073, 1.612, -.012]], [[.073, 1.612, -.012], [.055, 1.575, -.02], [.028, 1.548, -.036], [0, 1.542, -.042]]])
      H.add(sweep(curve(pts.map(p => sk.pt(B.head, p[0] * s, p[1], p[2])), 7), [.0065, .001], 6, {up: sk.dir(B.head, s, 0, 0)}), {color: 0x17181b, rough: .8, weights: ho});
  }
  addGlasses(H, sk, ho);
  return {sk, G, H, T, stats};
}

/** Gafas deportivas: pantalla curva y patillas. */
function addGlasses(H, sk, weights) {
  const P = [], N = [], T = [], nu = 22, nv = 5, half = a => .0205 * (1 - .32 * abs(a) ** 2.2), pt = (a, k) => { const w = a * 1.18, h = half(a), nose = exp(-((a / .13) ** 2)) * .013; return [.0735 * sin(w) * 1.04, 1.671 + lerp(-h + nose, h * .8, k), -.028 - .092 * cos(w) ** .85 - .003 * sin(k * PI)]; };
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const a = i / nu * 2 - 1, k = j / nv, p = pt(a, k), v = sk.pt(B.head, ...p), n = sk.dir(B.head, sin(a * 1.18) * 1.1, (k - .5) * .25, -cos(a * 1.18)).normalize(); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z);
    if (i < nu && j < nv) { const o = i * (nv + 1) + j; T.push(o, o + 1, o + nv + 1, o + 1, o + nv + 2, o + nv + 1); }
  }
  H.add({P, N, T}, {color: 0x1c2733, rough: .06, metal: .75, coat: 1, weights});
  const back = {P: P.slice(), N: N.map(n => -n), T: []}; for (let i = 0; i < T.length; i += 3) back.T.push(T[i], T[i + 2], T[i + 1]); H.add(back, {color: 0x0a0b0d, rough: .4, weights});
  const rim = (k, r) => sweep(Array.from({length: nu + 1}, (_, i) => sk.pt(B.head, ...pt(i / nu * 2 - 1, k))), r, 6); H.add(rim(1, .0022), {color: 0x0e0f11, rough: .35, weights});
  for (const s of [1, -1]) H.add(sweep(curve([pt(s, .8), [s * .079, 1.6735, -.045], [s * .0835, 1.672, -.01], [s * .085, 1.668, .012], [s * .083, 1.655, .03]].map(p => sk.pt(B.head, ...p)), 8), t => [.0016, .0042 - .0015 * t], 6, {up: sk.dir(B.head, 0, 1, 0)}), {color: 0x0e0f11, rough: .35, weights});
}

/** Pose de enlace de pie: brazos algo separados. */
function standBind(sk) {
  sk.rest(); for (const [s, a, f, h] of [[1, B.armR, B.foreR, B.handR], [-1, B.armL, B.foreL, B.handL]]) { for (const b of [a, f, h]) sk.Q[b].setFromAxisAngle(ZA, s * .2); hang(sk, a, f); hang(sk, f, h); }
}

/** Malla con piel sobre huesos planos (cada hueso recibe su transformación global). */
class Rig {
  constructor(sk, mat) { this.sk = sk; this.root = new THREE.Group(); this.bones = []; const inv = []; for (let b = 0; b < NB; b++) { const o = new THREE.Bone(); o.name = BN[b]; this.root.add(o); this.bones.push(o); inv.push(new THREE.Matrix4().compose(sk.P[b], sk.Q[b], V(1, 1, 1)).invert()); } this.skel = new THREE.Skeleton(this.bones, inv); this.mat = mat; }
  mesh(geo, mat = this.mat) { const m = new THREE.SkinnedMesh(geo.build ? geo.build() : geo, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.root.add(m); m.bind(this.skel, new THREE.Matrix4()); return m; }
  sync() { for (let b = 0; b < NB; b++) { this.bones[b].position.copy(this.sk.P[b]); this.bones[b].quaternion.copy(this.sk.Q[b]); } }
}

// ═════════════════════════════ 7 · BICICLETA ═════════════════════════════

/** Atlas compartido (color + relieve). Regiones en píxeles de 1024: [x, y, ancho, alto] con y hacia abajo. */
const REG = {jersey: [8, 8, 500, 500], shorts: [520, 8, 496, 250], head: [520, 268, 496, 496], disc: [136, 520, 176, 176], decal: [8, 708, 500, 72], tape: [320, 520, 188, 176], skin: [8, 790, 226, 226], glove: [244, 790, 226, 226], shoe: [480, 790, 226, 226]};
const inReg = (r, u, v) => [(r[0] + 1 + clamp(u) * (r[2] - 2)) / 1024, 1 - (r[1] + 1 + clamp(1 - v) * (r[3] - 2)) / 1024];

/** Rueda dentada fina (plato, coronas) en el plano YZ, centrada en x. */
function toothed(x, rIn, rOut, teeth, depth, th) {
  const P = [], N = [], T = [], n = teeth * 4, R = j => rOut - (j % 4 < 2 ? 0 : depth);
  for (const s of [1, -1]) { const o = P.length / 3; for (let j = 0; j <= n; j++) { const a = j / n * TAU, c = cos(a), d = sin(a), r = R(j % n); P.push(x + s * th, rIn * c, rIn * d, x + s * th * .6, r * c, r * d); N.push(s, 0, 0, s, 0, 0); if (j < n) { const k = o + j * 2; s > 0 ? T.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) : T.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } }
  const o = P.length / 3; for (let j = 0; j <= n; j++) { const a = j / n * TAU, c = cos(a), d = sin(a), r = R(j % n); P.push(x - th * .6, r * c, r * d, x + th * .6, r * c, r * d); N.push(0, c, d, 0, c, d); if (j < n) { const k = o + j * 2; T.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  return {P, N, T, U: null};
}
const rboxG = (w, h, d, r) => { const F = new Field(); F.rbox(V(), V(w / 2 - r, h / 2 - r, d / 2 - r), r); return F; };
/** Caja con bordes biselados y normales suaves (ligera). */
function bevelBox(w, h, d, b) {
  const P = [], N = [], T = []; const H = [w / 2, h / 2, d / 2];
  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) { const u = (ax + 1) % 3, v = (ax + 2) % 3, o = P.length / 3; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = s * H[ax]; p[u] = a * (H[u] - b); p[v] = c * (H[v] - b); n[ax] = s; n[u] = a * .25; n[v] = c * .25; const l = hypot(...n); P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); } s > 0 ? T.push(o, o + 1, o + 2, o, o + 2, o + 3) : T.push(o, o + 2, o + 1, o, o + 3, o + 2); }
  const idx = (ax, s, a, c) => (ax * 2 + (s > 0 ? 0 : 1)) * 4 + [[-1, -1], [1, -1], [1, 1], [-1, 1]].findIndex(e => e[0] === a && e[1] === c);
  const tri = (a, b, c) => { const g = i => V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), A = g(a), n = V().crossVectors(g(b).sub(A), g(c).sub(A)); n.dot(A.add(g(b))) > 0 ? T.push(a, b, c) : T.push(a, c, b); };
  for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3; for (const s of [1, -1]) for (const a of [1, -1]) { const A = idx(ax, s, a, -1), Bq = idx(ax, s, a, 1), C = idx(u, a, -1, s), D = idx(u, a, 1, s); tri(A, Bq, C); tri(Bq, D, C); } }
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) tri(idx(0, x, y, z), idx(1, y, z, x), idx(2, z, x, y));
  return {P, N, T, U: null};
}
const cylX = (x0, x1, r, seg = 16, bev = .0015) => lathe([[x0, 0], [x0, r - bev], [x0 + bev, r], [x1 - bev, r], [x1, r - bev], [x1, 0]], seg, {crease: .5});
/** Cilindro entre dos puntos cualesquiera. */
function rod(a, b, r0, r1 = r0, n = 8, cap = true) { const d = V().subVectors(b, a); return sweep([a, b], (t, i) => i ? r1 : r0, n, {up: abs(d.y) > abs(d.z) ? V(0, 0, 1) : V(0, 1, 0), cap}); }

const COL = {black: 0x121316, dark: 0x1d1f23, rubber: 0x18181a, steel: 0xb9bcc2, alu: 0x9a9da3, tan: 0xa77b4d, tape: 0x1a1b1e};

function buildFrame(G, frameCol) {
  const K = BIKE, F = new Field(), X = V(1, 0, 0), at = K.at, seat = K.seat, tubes = [];
  // tubo: puntos, radios [lateral, vertical] en cada punto; entra en el campo (para fundir las uniones) y se barre con densidad adaptada
  const tube = (pts, rr, m, n = 14, k = .02, up = V(0, 1, 0)) => {
    const n0 = pts.length - 1, sub = new Field(), path = n0 === 1 ? Array.from({length: m + 1}, (_, i) => { const u = i / m, e = u < .5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u); return pts[0].clone().lerp(pts[1], lerp(u, e, .75)); }) : curve(pts, m);
    const cum = [0]; for (let i = 1; i <= m; i++) cum.push(cum[i - 1] + path[i].distanceTo(path[i - 1]));
    const rad = i => { const f = (n0 === 1 ? cum[i] / cum[m] : i / m) * n0, j = min(floor(f), n0 - 1), w = smooth(0, 1, f - j) * .5 + (f - j) * .5; return [lerp(rr[j][0], rr[j + 1][0], w), lerp(rr[j][1], rr[j + 1][1], w)]; };
    const st = n0 === 1 ? m : 2; for (let i = 0; i < m; i += st) { const e = min(i + st, m), r0 = rad(i), r1 = rad(e), f = (r0[0] / r0[1] + r1[0] / r1[1]) / 2; sub.cone(path[i], path[e], r0[1], r1[1], .001, {flat: abs(f - 1) > .02 ? [X, f] : null}); }
    F.join(sub, k); tubes.push({pts, path, rad, n, up});
  };
  tube([at(.402), at(.557)], [[.0265, .0265], [.0215, .0215]], 8, 16, .001, V(0, 0, 1));
  tube([at(.44), K.bb.clone().add(V(0, .012, -.012))], [[.0215, .026], [.027, .026]], 12, 12);
  tube([at(.527), seat(.492)], [[.0185, .0155], [.0125, .0118]], 11, 11, .024);
  tube([K.bb.clone(), seat(.548)], [[.0215, .0185], [.0162, .0162]], 12, 12, .02, V(0, 0, 1));
  tube([K.bb.clone().add(V(-.041, 0, 0)), K.bb.clone().add(V(.041, 0, 0))], [[.0235, .0235], [.0235, .0235]], 6, 14, .014, V(0, 1, 0));
  for (const s of [1, -1]) {
    tube([seat(.452).add(V(s * .009, 0, .008)), V(s * .030, .605, .372), V(s * .044, .50, .437), V(s * .063, .372, .507)], [[.0085, .0095], [.0075, .0085], [.0068, .008], [.0065, .008]], 10, 8, .012, V(0, 0, 1));
    tube([K.bb.clone().add(V(s * .026, -.002, .012)), V(s * .036, .287, .19), V(s * .052, .312, .33), V(s * .064, .34, .492)], [[.0085, .016], [.0085, .0145], [.0082, .0115], [.0075, .0105]], 10, 8, .014);
    F.ell(V(s * .064, .347, .507), V(.0055, .022, .02), null, .012);
  }
  for (const t of tubes) {   // cada vértice se reproyecta sobre la unión suave: soldaduras continuas
    const m = sweep(t.path, (u, i) => t.rad(i), t.n, {up: t.up, cap: false});
    for (let i = 0; i < m.P.length; i += 3) { F.project(m.P, i, .002, 3, .012); F.grad(m.P[i], m.P[i + 1], m.P[i + 2], .003, _g); m.N[i] = _g[0]; m.N[i + 1] = _g[1]; m.N[i + 2] = _g[2]; }
    if (t === tubes[1]) { // rotulación en el tubo diagonal
      const a = t.pts[0], d = V().subVectors(t.pts[1], a), l2 = d.lengthSq(), l = sqrt(l2), q = V(); G.add(m, {color: frameCol, rough: .35, metal: .15, coat: 1, uv: (x, y, z, nx) => { const u = q.set(x, y, z).sub(a).dot(d) / l2, h = (q.y * d.z - q.z * d.y) / l; return inReg(REG.decal, (x > 0 ? 1 - u : u), .5 + h * 24 * (x > 0 ? -1 : 1) * -1); }});
    } else G.add(m, {color: frameCol, rough: .35, metal: .15, coat: 1});
  }
  // tapas del tubo de dirección, cazoletas de pedalier y abrazadera de tija
  G.add(rod(at(.398), at(.404), .0268, .0268, 18), {color: COL.black, rough: .4}).add(rod(at(.554), at(.561), .0218, .0205, 18), {color: COL.black, rough: .4});
  G.add(cylX(-.0445, -.041, .0215, 18), {color: COL.black, mat: xf(0, K.bb.y, K.bb.z), rough: .4}).add(cylX(.041, .0445, .0215, 18), {color: COL.black, mat: xf(0, K.bb.y, K.bb.z), rough: .4});
  G.add(rod(seat(.536), seat(.552), .0188, .0188, 16), {color: COL.black, rough: .35, metal: .5});
  // tija y sillín
  G.add(rod(seat(.54), seat(.655), .0137, .0137, 14), {color: COL.black, rough: .35, coat: .3});
  const sd = K.saddle, S = new Field(), sy = sd.y, sz = sd.z;
  S.cone(V(0, sy - .014, sz - .150), V(0, sy - .014, sz + .0), .0205, .036, 0, {flat: [V(0, 1, 0), .62]}).ell(V(0, sy - .012, sz + .062), V(.066, .023, .058), null, .05).ell(V(.04, sy - .010, sz + .072), V(.036, .02, .043), null, .03).ell(V(-.04, sy - .010, sz + .072), V(.036, .02, .043), null, .03);
  S.cone(V(0, sy + .012, sz - .075), V(0, sy + .013, sz + .085), .0105, .013, .012, {op: SUB}); S.ell(V(0, sy - .05, sz - .0), V(.048, .028, .15), null, .012, SUB);
  G.add(meshField(S, .0062, 540, {maxLen: .06}), {color: 0x17181b, rough: .58, ao: aoFrom([S], .8)});
  for (const s of [1, -1]) G.add(sweep(curve([V(s * .012, sy - .026, sz - .135), V(s * .020, sy - .044, sz - .075), V(s * .022, sy - .047, sz + .0), V(s * .022, sy - .044, sz + .045), V(s * .033, sy - .024, sz + .09)], 12), .0034, 6), {color: COL.steel, metal: 1, rough: .3});
  G.add(bevelBox(.052, .018, .034, .004), {color: COL.black, rough: .4, metal: .4, mat: xf(0, sy - .047, sz - .018)});
  // luz trasera (cuerpo)
  const rl = seat(.603); G.add(bevelBox(.026, .046, .018, .004), {color: COL.black, rough: .5, mat: xf(0, rl.y, rl.z + .024, -.28)}).add(bevelBox(.02, .012, .02, .002), {color: COL.black, rough: .6, mat: xf(0, rl.y, rl.z + .010, -.28)});
  // bidón y portabidón sobre el tubo diagonal
  const d0 = at(.44), d1 = K.bb.clone().add(V(0, .012, -.012)), dd = V().subVectors(d0, d1).normalize(), up = V(0, -dd.z, dd.y).multiplyScalar(dd.z < 0 ? 1 : -1); if (up.y < 0) up.negate();
  const c0 = d1.clone().addScaledVector(dd, .165).addScaledVector(up, .064), bq = new THREE.Quaternion().setFromUnitVectors(XA, dd), bm = new THREE.Matrix4().compose(c0, bq, V(1, 1, 1));
  G.add(lathe([[0, 0], [0, .032], [.004, .0355], [.06, .0362], [.066, .0335], [.082, .0335], [.088, .0362], [.13, .0362], [.144, .030]], 20, {crease: .45}), {color: 0xdfe4e6, rough: .4, mat: bm});
  G.add(lathe([[.143, .0305], [.146, .0325], [.160, .0322], [.166, .024], [.169, .012], [.186, .011], [.188, .0], [.1885, .0]], 18, {crease: .5}), {color: frameCol, rough: .45, mat: bm});
  const cm = new THREE.Matrix4().compose(c0, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(dd, up, V().crossVectors(dd, up))), V(1, 1, 1));   // eje del bidón, arriba, lateral
  for (const s of [1, -1]) G.add(sweep(curve([[.018, 178], [.03, 150], [.062, 95], [.098, 42], [.116, 55], [.122, 105], [.118, 150], [.112, 178]].map(([a, d]) => V(a, .0392 * cos(d * DEG), .0392 * s * sin(d * DEG)).applyMatrix4(cm)), 18), .0025, 5), {color: COL.black, rough: .4, metal: .3});
  G.add(bevelBox(.12, .006, .022, .002), {color: COL.black, rough: .4, metal: .3, mat: cm.clone().multiply(xf(.07, -.0405, 0))});
  // desviador trasero, patilla y pinza de freno
  const j1 = V(.047, .272, .522), j2 = V(.045, .196, .487);
  const D = new Field(); D.cone(V(.066, .338, .512), V(.072, .315, .528), .008, .010, 0).cone(V(.072, .315, .528), V(.066, .288, .528), .0105, .0105, .008).cone(V(.066, .288, .528), V(.052, .272, .524), .010, .008, .008).cone(V(.074, .318, .53), V(.07, .322, .545), .006, .004, .006);
  G.add(meshField(D, .0055, 320), {color: COL.dark, rough: .35, metal: .5, ao: aoFrom([D])});
  for (const x of [-.0055, .0055]) G.add(sweep([j1.clone().add(V(x, .012, .003)), j1.clone().lerp(j2, .5).add(V(x, 0, .004)), j2.clone().add(V(x, -.012, -.003))], [.0011, .0125], 6, {up: V(0, 0, 1)}), {color: COL.dark, rough: .35, metal: .6});
  for (const j of [j1, j2]) G.add(toothed(j.x, .004, .0225, 11, .004, .0016), {color: COL.black, rough: .5, mat: xf(0, j.y, j.z).multiply(xf(0, 0, 0))});
  G.add(sweep(curve([V(.071, .322, .542), V(.074, .31, .575), V(.073, .335, .585), V(.069, .352, .555), V(.064, .346, .50)], 12), .0023, 5), {color: COL.black, rough: .6});
  G.add(bevelBox(.026, .052, .034, .006), {color: COL.dark, rough: .4, metal: .3, mat: xf(-.050, .382, .455, .75)});
  G.add(rod(V(-.074, K.r, K.rear.z), V(-.064, K.r, K.rear.z), .008, .0095, 10), {color: COL.black, rough: .4, metal: .5}).add(rod(V(.074, K.r, K.rear.z), V(.064, K.r, K.rear.z), .008, .0095, 10), {color: COL.black, rough: .4, metal: .5});
  return {j1, j2};
}

/** Conjunto de dirección: horquilla, potencia, manillar encintado, manetas, GPS y luz. Coordenadas de la bici. */
const GPSX = -.049;   // el GPS va a la izquierda de la potencia para que se vea girar la rueda
function buildSteer(G, frameCol, accent, tape3) {
  const K = BIKE, at = K.at, F = new Field(), X = V(1, 0, 0), by = K.bar.y, bz = K.bar.z, ax = K.front;
  // horquilla
  const legs = [], leg = s => [at(.388).add(V(s * .010, 0, 0)), at(.352).add(V(s * .039, 0, -.004)), at(.26).add(V(s * .0485, 0, -.007)), at(.11).add(V(s * .053, 0, -.020)), ax.clone().add(V(s * .055, .004, .004))];
  const rr = [[.015, .021], [.0095, .0215], [.0085, .0185], [.0075, .0135], [.0068, .0105]];
  const lrad = t => { const f = t * 4, i = min(floor(f), 3), w = f - i; return [lerp(rr[i][0], rr[i + 1][0], w), lerp(rr[i][1], rr[i + 1][1], w)]; };
  F.cone(at(.376), at(.4), .024, .0265, 0);
  for (const s of [1, -1]) { const p = leg(s); const c = curve(p, 16), sub = new Field(); for (let i = 0; i < 16; i += 2) { const a = lrad(i / 16), b = lrad((i + 2) / 16); sub.cone(c[i], c[i + 2], a[1], b[1], .001, {flat: [X, (a[0] / a[1] + b[0] / b[1]) / 2]}); } F.join(sub, .018); legs.push(c); F.ell(ax.clone().add(V(s * .055, 0, 0)), V(.006, .016, .014), null, .01); }
  const fix = m => { for (let i = 0; i < m.P.length; i += 3) { F.project(m.P, i, .002, 3, .012); F.grad(m.P[i], m.P[i + 1], m.P[i + 2], .003, _g); m.N[i] = _g[0]; m.N[i + 1] = _g[1]; m.N[i + 2] = _g[2]; } return m; };
  const paint = {color: frameCol, rough: .35, metal: .15, coat: 1};
  for (const c of legs) G.add(fix(sweep(c, lrad, 12, {up: V(0, 0, 1), cap: false})), paint);
  G.add(fix(sweep([at(.372), at(.38), at(.39), at(.4)], .0262, 18, {up: V(0, 0, 1), cap: false})), paint);
  G.add(rod(V(-.0675, ax.y, ax.z), V(-.056, ax.y, ax.z), .007, .009, 10), {color: COL.black, metal: .5, rough: .4}).add(rod(V(.0675, ax.y, ax.z), V(.056, ax.y, ax.z), .007, .009, 10), {color: COL.black, metal: .5, rough: .4});
  G.add(bevelBox(.026, .05, .034, .006), {color: COL.dark, rough: .4, metal: .3, mat: xf(-.047, .405, -.455, -.1)});
  G.add(sweep(curve([V(-.05, .43, -.452), V(-.058, .48, -.425), V(-.0585, .58, -.385), V(-.046, .68, -.35), V(-.02, .715, -.325)], 14), .0024, 5), {color: COL.black, rough: .6});
  // espaciadores, potencia y tapa
  const blk = {color: COL.black, rough: .36, metal: .35};
  G.add(rod(at(.561), at(.5665), .0185, .0185, 16), blk).add(rod(at(.5672), at(.5727), .0185, .0185, 16), blk);
  const P = new Field(); P.cone(at(.5745), at(.6135), .0185, .0185, 0, {caps: [0, .039]}).cone(K.stem0, K.bar, .0165, .0155, .014).cone(K.bar.clone().add(V(-.0205, 0, 0)), K.bar.clone().add(V(.0205, 0, 0)), .0212, .0212, .01, {caps: [0, .041]});
  G.add(meshField(P, .0055, 560, {maxLen: .04}), {...blk, ao: aoFrom([P])}); G.add(rod(at(.6135), at(.6165), .0170, .0155, 18), blk).add(rod(at(.6165), at(.6172), .0046, .0040, 10), {color: COL.steel, metal: 1, rough: .35}).add(rod(at(.61715), at(.6173), .0022, .0022, 6), {color: 0x050505, rough: .9});
  for (const [x, y] of [[.013, .013], [-.013, .013], [.013, -.013], [-.013, -.013]]) G.add(rod(K.bar.clone().add(V(x, y, -.0145)), K.bar.clone().add(V(x, y * 1.05, -.0225)), .0032, .0032, 6), {color: COL.steel, metal: 1, rough: .35});
  // manillar: medio arco reflejado
  const half = s => [[0, 0, 0], [.03, 0, 0], [.07, .001, 0], [.12, .003, .001], [.17, .003, -.002], [.199, .001, -.016], [.2115, -.003, -.045], [.2145, -.012, -.078], [.2175, -.036, -.099], [.2205, -.068, -.098], [.2235, -.098, -.074], [.226, -.117, -.035], [.228, -.123, .008], [.230, -.125, .042]].map(p => V(s * p[0], by + p[1], bz + p[2]));
  for (const s of [1, -1]) {
    const pts = curve(half(s), 42), L0 = .075; let L = 0; const D = pts.map((p, i) => i ? L += p.distanceTo(pts[i - 1]) : 0), bare = pts.filter((p, i) => D[i] < L0 + .01), tape = pts.filter((p, i) => D[i] >= L0);
    G.add(sweep(bare, t => .0158 - .0028 * smooth(.35, .8, t), 12, {cap: false}), blk);
    tape3.add(sweep(tape, (t, i) => .0161 - (i === 0 ? .0014 : 0), 12, {uv: (j, l) => [l / .026 + j * s, j]}));
    G.add(rod(pts[42], pts[42].clone().add(V(0, -.0005, .006)), .0135, .012, 12), {color: accent, rough: .4, metal: .4});
    // maneta: cuerpo con goma y palanca
    const H = new Field(), hx = s * .2145; H.cone(V(hx, by - .012, bz - .062), V(hx, by - .004, bz - .125), .0195, .0178, 0, {flat: [X, .86]}).cone(V(hx, by - .004, bz - .125), V(hx - s * .002, by + .030, bz - .147), .0178, .0118, .022, {flat: [X, .9]}).cone(V(hx, by - .014, bz - .13), V(hx, by - .024, bz - .146), .0135, .009, .012, {flat: [X, .85]});
    G.add(meshField(H, .0048, 720, {maxLen: .03}), {color: 0x202226, rough: .8, ao: aoFrom([H])});
    G.add(sweep(curve([V(hx, by - .006, bz - .148), V(hx + s * .001, by - .034, bz - .163), V(hx + s * .004, by - .066, bz - .163), V(hx + s * .008, by - .098, bz - .149), V(hx + s * .011, by - .114, bz - .136)], 10), t => [.0088 - .003 * abs(t - .4), .0036], 8, {up: V(0, .4, -1)}), {color: 0x2a2c31, rough: .3, metal: .55});
  }
  // GPS con soporte, luz delantera (cuerpo) y timbre
  G.add(sweep([V(GPSX + .008, by + .012, bz + .004), V(GPSX, by + .017, bz - .05)], [.011, .004], 8, {up: V(0, 1, 0)}), {color: COL.black, rough: .5}).add(cylX(GPSX, GPSX + .014, .0178, 16), {color: COL.black, rough: .45, mat: xf(0, by, bz)});
  const gm = xf(0, by + .046, bz - .058, .5); G.add(bevelBox(.2, .015, .106, .005), {color: 0x17191d, rough: .42, mat: gm});
  // latiguillos de freno y cambio que asoman bajo la cinta y entran en la dirección
  for (const [s, o] of [[1, 0], [-1, 0], [1, .010]]) G.add(sweep(curve([V(s * (.082 + o), by - .013, bz + .001), V(s * (.066 + o), by - .024, bz - .022 - o), V(s * (.050 + o * .5), by - .055, bz - .034 - o), V(s * .034, by - .098, bz + .012), V(s * (.0195 - o * .3), by - .128 - o, bz + .062)], 16), .0026, 6), {color: o ? 0x2b2d31 : 0x101113, rough: .5});
  G.add(lathe([[0, 0], [0, .0135], [.003, .0155], [.05, .0165], [.06, .0185], [.066, .0185], [.066, .0160], [.0635, .0155]], 18, {crease: .5}), {color: COL.dark, rough: .4, metal: .4, mat: xf(GPSX, by - .012, bz - .022, 0, PI / 2, 0)});
  G.add(lathe([[0, .0001], [.0001, .0115], [.006, .0115], [.012, .0085], [.0145, .003], [.0148, 0]], 14, {crease: 1}), {color: 0xb58a3c, rough: .22, metal: 1, mat: xf(.054, by + .0145, bz, 0, 0, PI / 2)}).add(cylX(.048, .060, .0165, 14), {color: COL.black, mat: xf(0, by, bz), rough: .5});
}

/** Rueda centrada en el origen, eje X. rear: casete y buje ancho. Devuelve geometría general y neumático aparte. */
function buildWheel(G, rear) {
  const seg = 48, prof = [[.0128, .3175], [.0143, .3110], [.0130, .295], [.0070, .2845], [0, .282], [-.0070, .2845], [-.0130, .295], [-.0143, .3110], [-.0128, .3175]];
  G.add(lathe(prof, seg, {crease: .7}), {color: 0x16171a, rough: .38, coat: .5});
  const fl = rear ? [.026, -.034] : [.034, -.030], hr = .0215, n = 24;
  G.add(lathe([[-.052, 0], [-.052, .0085], [-.0365, .0095], [fl[1] - .0025, hr * .9], [fl[1] - .0012, hr + .003], [fl[1] + .0012, hr + .003], [fl[1] + .005, .0145], [0, .012], [fl[0] - .005, .0145], [fl[0] - .0012, hr + .003], [fl[0] + .0012, hr + .003], [fl[0] + .0025, hr * .8], [.052, .0085], [.052, 0]], 12, {crease: .5}), {color: COL.dark, rough: .35, metal: .6});
  for (let i = 0; i < n; i++) { const s = i % 2, a = (i + .5) / n * TAU, h = a + (i % 4 < 2 ? 1 : -1) * 1.12, x = fl[s], p = V(x + (s ? -.001 : .001), (hr) * cos(h), (hr) * sin(h)), q = V((s ? -1 : 1) * .002, .2835 * cos(a), .2835 * sin(a)); G.add(sweep([p, q], .00115, 3, {up: V(1, 0, 0), cap: false}), {color: 0x2c2e33, rough: .3, metal: .7}); G.add(sweep([q.clone().lerp(p, .045), q], .0021, 4, {up: V(1, 0, 0), cap: false}), {color: COL.steel, rough: .35, metal: 1}); }
  // disco de freno ondulado con brazos
  { const P = [], N = [], T = [], U = [], m = 48; for (const s of [1, -1]) { const o = P.length / 3; for (let j = 0; j <= m; j++) { const a = j / m * TAU, w = cos(a * 12) * .0012; for (const r of [.0655 + w, .080 + w]) { P.push(-.0455 + s * .0009, r * cos(a), r * sin(a)); N.push(s, 0, 0); U.push(...inReg(REG.disc, .5 + r * cos(a) / .164, .5 + r * sin(a) / .164)); } if (j < m) { const k = o + j * 2; s > 0 ? T.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) : T.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } } G.add({P, N, T, U}, {color: 0xc6c8cc, rough: .28, metal: 1}); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, b = a + .42; G.add(sweep([V(-.0455, .0665 * cos(b), .0665 * sin(b)), V(-.0455, .042 * cos(a + .12), .042 * sin(a + .12)), V(-.0455, .017 * cos(a), .017 * sin(a))], [.0011, .0042], 4, {up: V(0, -sin(a), cos(a)), cap: false}), {color: 0x24262a, rough: .4, metal: .7}); }
  G.add(cylX(-.0475, -.0435, .0205, 14), {color: 0x24262a, rough: .4, metal: .7}); G.add(rod(V(0, .283, .004), V(0, .255, .004), .0028, .0024, 6), {color: 0x24262a, rough: .4});
  if (rear) { // casete escalonado
    const cogs = [.0205, .0228, .0252, .028, .031, .0348, .0395], x1 = .0605, dx = .0037, p = [[x1 + .002, 0], [x1 + .002, .0155]], out = [];
    cogs.forEach((r, i) => { const x = x1 - i * dx; p.push([x, .0155 + max(0, r - .0245)], [x, r], [x - .0016, r], [x - .0016, max(.0155, r - .007)]); out.push(r); }); p.reverse();
    G.add(lathe(p, 16, {crease: .3}), {color: (x, y, z) => { const r = hypot(y, z), k = out.some(o => abs(o - r) < .0004) ? 1 : .22; return [.6 * k, .61 * k, .63 * k]; }, rough: .3, metal: 1});
    G.add(toothed(.0342, .030, .0455, 24, .0035, .0008), {color: 0xa7a9ad, rough: .32, metal: 1}).add(toothed(.0305, .034, .0535, 28, .0035, .0008), {color: 0xa7a9ad, rough: .32, metal: 1});
  }
  // neumático: banda de rodadura negra y flanco claro (textura propia con repetición)
  const tyre = [], R = .326, r = .0195; for (let i = 0; i <= 10; i++) { const a = lerp(-2.15, 2.15, i / 10); tyre.push([r * sin(a), R + r * cos(a)]); } return lathe(tyre, seg, {crease: 2, uvs: true});
}

/** Bielas y plato; giran con `crank` (0 = biela derecha arriba). */
function buildCrank(G) {
  const L = BIKE.crank;
  G.add(toothed(.0455, .0705, .0862, 42, .0052, .0013), {color: 0x6d7076, rough: .3, metal: .9});
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .72; G.add(sweep([V(.0495, .012 * cos(a), .012 * sin(a)), V(.049, .045 * cos(a), .045 * sin(a)), V(.047, .074 * cos(a + .05), .074 * sin(a + .05))], t => [.0035, .0125 - .005 * t], 6, {up: V(0, -sin(a), cos(a))}), {color: COL.black, rough: .3, metal: .5, coat: .5}); }
  G.add(rod(V(-.052, 0, 0), V(.056, 0, 0), .012, .012, 14), {color: COL.steel, rough: .35, metal: 1});
  for (const s of [1, -1]) { const F = new Field(); F.cone(V(s * .0565, 0, 0), V(s * .0665, s * L, 0), .0168, .0125, 0, {flat: [V(1, 0, 0), .48]}).cone(V(s * .048, 0, 0), V(s * .061, 0, 0), .0165, .0165, .01).cone(V(s * .061, s * L, 0), V(s * .0725, s * L, 0), .0125, .0115, .008); G.add(meshField(F, .0055, 420, {maxLen: .08}), {color: 0x1a1b1f, rough: .28, metal: .45, coat: .6, ao: aoFrom([F], .8)}); G.add(rod(V(s * .061, 0, 0), V(s * .0655, 0, 0), .009, .008, 10), {color: COL.steel, metal: 1, rough: .35}); }
}
/** Pedal de plataforma centrado en su eje (lado derecho; se refleja). */
function buildPedal(G, s) {
  const bl = {color: 0x202226, rough: .5, metal: .4, mir: s < 0};
  G.add(rod(V(-.046, 0, 0), V(.043, 0, 0), .0085, .0065, 10), {...bl, color: COL.alu, metal: 1, rough: .35});
  for (const z of [-.0445, .0445]) G.add(bevelBox(.088, .016, .0085, .003), {...bl, mat: xf(.0 * s, 0, z)});
  for (const x of [-.039, -.004, .040]) G.add(bevelBox(.009, .0145, .088, .003), {...bl, mat: xf(x * s, 0, 0)});
  for (const x of [-.036, -.014, .014, .036]) for (const z of [-.0445, .0445]) G.add(rod(V(x, -.0105, z), V(x, .0105, z), .0014, .0014, 4), {...bl, color: COL.steel, metal: 1});
  G.add(bevelBox(.022, .008, .002, .0006), {color: 0xd8791c, rough: .25, mir: s < 0, mat: xf(-.02 * s, 0, .0495)}).add(bevelBox(.022, .008, .002, .0006), {color: 0xd8791c, rough: .25, mir: s < 0, mat: xf(.02 * s, 0, .0495)});
}
/** Recorrido de la cadena (lado derecho). */
function chainPath(j1, j2) {
  const b = BIKE.bb, w = BIKE.rear, R = .0845, r = .0345, q = .0195, pts = [], x0 = .0455, x1 = .0465, arc = (c, rad, a0, a1, n, x) => { for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); pts.push(V(x, c.y + rad * sin(a), c.z - rad * cos(a))); } };   // ángulo: 0 = delante, 90° = arriba
  const line = (n) => { const a = pts[pts.length - 1].clone(); return p => { const last = pts.length; for (let i = 1; i < n; i++) pts.splice(last + i - 1, 0, a.clone().lerp(p, i / n)); }; };
  arc(b, R, -92 * DEG, 84 * DEG, 26, x0);               // plato, de abajo a arriba por delante
  let f = line(10); let k = pts.length; const top = V(x1, w.y + r * sin(84 * DEG), w.z - r * cos(84 * DEG)); f(top);
  arc(w, r, 84 * DEG, 325 * DEG, 14, x1);               // corona por detrás
  arc(j1, q, 20 * DEG, -75 * DEG, 6, j1.x);             // polea superior por delante
  arc(j2, q, 120 * DEG, 268 * DEG, 8, j2.x);            // polea inferior por detrás
  f = line(12); f(V(x0, b.y + R * sin(-92 * DEG), b.z - R * cos(-92 * DEG))); return pts;
}

/** Texturas lienzo del protagonista: atlas de color/relieve, cubierta y cadena. */
function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; }
function tex(c, srgb = true, rep = false) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

const bufOf = m => new Geo().add(m).build();
/** Contenido inicial del ciclocomputador (el juego lo redibuja en screen.canvas y marca texture.needsUpdate). */
function drawScreen(g, w, h) {
  g.fillStyle = '#b3beac'; g.fillRect(0, 0, w, h);
}
/** Bicicleta completa en nodos animables. */
function buildBike(mat, {frame, accent}) {
  const K = BIKE, root = new THREE.Group(), out = {root, tris: {}}, mesh = (G, parent, name, m = mat) => { const o = new THREE.Mesh(G.build ? G.build() : G, m); o.castShadow = o.receiveShadow = true; o.name = name; parent.add(o); out.tris[name] = (G.i ? G.i.length : o.geometry.index.count) / 3; return o; };
  let G = new Geo(); const {j1, j2} = buildFrame(G, frame); mesh(G, root, 'cuadro');
  const st = out.steer = new THREE.Group(); st.position.copy(K.s0); root.add(st); const inner = new THREE.Group(); inner.position.copy(K.s0).negate(); st.add(inner);
  G = new Geo(); const tg = new Geo(); buildSteer(G, frame, accent, tg); mesh(G, inner, 'direccion'); const [tm, tb] = tapeTex(); mesh(tg, inner, 'cinta', new THREE.MeshStandardMaterial({map: tm, bumpMap: tb, bumpScale: 2.5, roughness: .78}));
  const by = K.bar.y, bz = K.bar.z, sc = canvas(512, 256, drawScreen), stx = tex(sc); out.screen = {canvas: sc, texture: stx};
  out.screenMat = new THREE.MeshStandardMaterial({color: 0x0a0a0a, roughness: .22, emissive: 0xffffff, emissiveMap: stx, emissiveIntensity: .85});
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(.19, .095), out.screenMat); pl.matrixAutoUpdate = false; pl.matrix.copy(xf(0, by + .046, bz - .058, .5).multiply(xf(0, .0079, 0, -PI / 2))); pl.receiveShadow = true; inner.add(pl);
  // ópticas: foco delantero y piloto trasero
  out.front = new THREE.MeshStandardMaterial({color: 0xdfe6ea, roughness: .15, emissive: 0xfff2dc, emissiveIntensity: .25}); out.rearL = new THREE.MeshStandardMaterial({color: 0x9a0f12, roughness: .2, emissive: 0xff1a12, emissiveIntensity: .5});
  const fl = new THREE.Mesh(new THREE.CircleGeometry(.0158, 20), out.front); fl.position.set(GPSX, by - .012, bz - .0865); fl.rotation.y = PI; inner.add(fl);
  const rs = K.seat(.603), rl = new THREE.Mesh(bufOf(bevelBox(.021, .039, .006, .0025)), out.rearL); rl.matrixAutoUpdate = false; rl.matrix.copy(xf(0, rs.y, rs.z + .024, -.28).multiply(xf(0, 0, .009))); root.add(rl);
  out.lamp = new THREE.Object3D(); out.lamp.position.set(GPSX, by - .012, bz - .09); inner.add(out.lamp);
  const tyreMat = new THREE.MeshStandardMaterial({color: 0xffffff, roughness: .88, map: tyreTex()}); out.wheels = [];
  for (const rear of [false, true]) { const w = new THREE.Group(); w.position.copy(rear ? K.rear : K.front); (rear ? root : inner).add(w); G = new Geo(); const ty = buildWheel(G, rear); mesh(G, w, rear ? 'ruedaT' : 'ruedaD'); const T = new Geo(); T.add(ty); mesh(T, w, rear ? 'cubiertaT' : 'cubiertaD', tyreMat); out.wheels.push(w); }
  const c = out.crank = new THREE.Group(); c.position.copy(K.bb); root.add(c); G = new Geo(); buildCrank(G); mesh(G, c, 'bielas'); out.pedals = [];
  for (const s of [1, -1]) { const p = new THREE.Group(); p.position.set(s * K.q, s * K.crank, 0); c.add(p); G = new Geo(); buildPedal(G, s); mesh(G, p, 'pedal' + s); out.pedals.push(p); }
  // cadena: cinta con textura de eslabones que corre con el pedaleo
  const cp = chainPath(j1, j2); let len = 0; for (let i = 0; i < cp.length; i++) len += cp[i].distanceTo(cp[(i + 1) % cp.length]); const links = Math.round(len / .0254);
  cp.push(cp[0].clone()); const ch = sweep(cp, [.0031, .0044], 4, {frame: () => V(1, 0, 0), cap: false, uv: (j, l, L) => [l / L * links, j]}); // up = X
  out.chainTex = chainTex(); const T = new Geo(); T.add(ch); mesh(T, root, 'cadena', new THREE.MeshStandardMaterial({map: out.chainTex, metalness: .85, roughness: .38})); out.chainPerRad = .0862 / .0254;
  return out;
}
/** Dibuja el atlas del protagonista: maillot, pantalón, cara, pantalla GPS, disco, rótulo y cinta. Devuelve {map, bump}. */
function heroAtlas(jersey, frame) {
  const css = (hex, k = 1) => { const c = new THREE.Color(hex); return `rgb(${[c.r, c.g, c.b].map(v => Math.round(clamp((v * k) ** (1 / 2.2)) * 255)).join()})`; };
  const S = 1024, clip = (g, r, fn) => { g.save(); g.beginPath(); g.rect(...r); g.clip(); g.translate(r[0], r[1]); fn(r[2], r[3]); g.restore(); };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const line = (g, w, col, pts) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); };
  // maillot: u = |x| / 0,30 m, v = (y − 0,88) / 0,62 m
  const jx = x => x / .30 * 500, jy = y => (1 - (y - .88) / .62) * 500, NAVY = '#1c2331', OFF = '#eceae3';
  const seams = [[[jx(.03), jy(1.47)], [jx(.10), jy(1.40)], [jx(.122), jy(1.30)]], [[0, jy(1.045)], [jx(.128), jy(1.055)]], [[jx(.045), jy(1.05)], [jx(.043), jy(.925)]], [[0, jy(.928)], [jx(.2), jy(.928)]]];
  // pantalón: u = |x| / 0,22, v = (y − 0,55) / 0,5
  const sx = x => x / .22 * 496, sy = y => (1 - (y - .55) / .5) * 250;
  // cabeza: u = |θ| / π (0 = frente), v = (y − 1,42) / 0,36
  const hx = d => d / 180 * 496, hy = y => (1 - (y - 1.42) / .36) * 496;
  const map = canvas(S, S, g => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
    clip(g, REG.jersey, (w, h) => {
      g.fillStyle = css(jersey); g.fillRect(0, 0, w, h);
      g.fillStyle = css(jersey, .62); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, jy(1.385)); g.lineTo(jx(.10), jy(1.375)); g.lineTo(0, jy(1.33)); g.fill();        // canesú
      g.fillStyle = OFF; g.beginPath(); g.moveTo(0, jy(1.33)); g.lineTo(jx(.10), jy(1.375)); g.lineTo(w, jy(1.385)); g.lineTo(w, jy(1.367)); g.lineTo(jx(.10), jy(1.355)); g.lineTo(0, jy(1.308)); g.fill();
      g.fillStyle = NAVY; g.beginPath(); g.moveTo(0, jy(1.300)); g.lineTo(jx(.10), jy(1.347)); g.lineTo(w, jy(1.359)); g.lineTo(w, jy(1.352)); g.lineTo(jx(.10), jy(1.339)); g.lineTo(0, jy(1.291)); g.fill();
      g.fillStyle = NAVY; g.beginPath(); g.moveTo(w, jy(1.185)); g.lineTo(jx(.15), jy(1.185)); g.quadraticCurveTo(jx(.126), jy(1.17), jx(.123), jy(1.05)); g.lineTo(jx(.118), h); g.lineTo(w, h); g.fill();                  // costado
      g.fillStyle = css(jersey, .8); g.fillRect(0, jy(.93), jx(.12), 60);
      g.fillStyle = '#d9dcdf'; g.fillRect(jx(.050), jy(1.0), 5, 34);                                                                                                                      // reflectante
      for (const s of seams) line(g, 2, 'rgba(0,0,0,.28)', s);
      for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() < .5 ? 'rgba(0,0,0,.035)' : 'rgba(255,255,255,.035)'; g.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 16, 2 + rnd() * 5); }
    });
    clip(g, REG.shorts, (w, h) => {
      g.fillStyle = '#23272f'; g.fillRect(0, 0, w, h); g.fillStyle = '#2f353f'; g.fillRect(sx(.158), 0, sx(.02), h); g.fillStyle = css(jersey, .9); g.fillRect(sx(.150), sy(.66), 5, sy(.6) - sy(.66));
      for (const p of [[[1, 0], [1, h]], [[sx(.155), 0], [sx(.155), h]], [[0, sy(.612)], [w, sy(.612)]], [[sx(.03), sy(.955)], [sx(.12), sy(.94)]]]) line(g, 2, 'rgba(0,0,0,.4)', p);
      for (let i = 0; i < 1500; i++) { g.fillStyle = rnd() < .5 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.03)'; g.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 12, 2 + rnd() * 4); }
    });
    clip(g, REG.head, (w, h) => { // multiplicador sobre el tono de piel
      const blob = (x, y, rx, ry, col) => { g.save(); g.translate(x, y); g.scale(rx, ry); const G = g.createRadialGradient(0, 0, 0, 0, 0, 1); G.addColorStop(0, col); G.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = G; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); };
      for (let i = 0; i < 900; i++) blob(rnd() * w, rnd() * h, 6 + rnd() * 18, 5 + rnd() * 14, rnd() < .5 ? 'rgba(170,90,70,.05)' : 'rgba(255,250,235,.06)');
      blob(hx(36), hy(1.638), 60, 38, 'rgba(225,95,75,.26)'); blob(hx(0), hy(1.648), 30, 26, 'rgba(225,95,75,.22)'); blob(hx(92), hy(1.655), 40, 50, 'rgba(225,95,75,.28)');
      for (let i = 0; i < 5200; i++) { const d = rnd() * 78, y = lerp(1.545, 1.632 + d * .0002, rnd()), k = smooth(80, 45, d) * (abs(y - 1.609) < .008 && d < 17 ? 0 : 1); g.fillStyle = `rgba(45,32,28,${.17 * k})`; g.fillRect(hx(d), hy(y), 1.6, 2.4); }      // barba de un día
      blob(0, hy(1.6145), hx(15), 6, 'rgba(160,48,44,.62)'); blob(0, hy(1.6035), hx(13), 8, 'rgba(175,56,50,.62)'); line(g, 2.4, 'rgba(70,20,18,.75)', [[0, hy(1.6095)], [hx(13), hy(1.6092)]]);
      g.fillStyle = 'rgba(38,25,18,.86)'; g.beginPath(); g.moveTo(hx(7), hy(1.684)); g.quadraticCurveTo(hx(18), hy(1.692), hx(31), hy(1.684)); g.quadraticCurveTo(hx(18), hy(1.6865), hx(7), hy(1.6795)); g.fill();                  // ceja
      const ex = hx(19.4), ey = hy(1.6675); blob(ex, ey, 24, 14, 'rgba(120,60,50,.35)'); g.fillStyle = '#fffdf8'; g.beginPath(); g.ellipse(ex, ey, 16, 6.6, 0, 0, TAU); g.fill(); g.fillStyle = '#4a2c18'; g.beginPath(); g.arc(ex, ey - .5, 6.2, 0, TAU); g.fill(); g.fillStyle = '#080606'; g.beginPath(); g.arc(ex, ey - .5, 3, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(25,14,10,.9)'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(ex, ey + .6, 17, 7.6, 0, PI, TAU); g.stroke(); blob(hx(5.5), hy(1.6385), 7, 4, 'rgba(50,18,14,.7)');
    });
    clip(g, REG.skin, (w, h) => { // piel de brazos y piernas: moteado, venas tenues y vello
      for (let i = 0; i < 700; i++) { g.fillStyle = rnd() < .55 ? 'rgba(185,100,80,.028)' : 'rgba(255,248,235,.05)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 3 + rnd() * 12, 3 + rnd() * 8, 0, 0, TAU); g.fill(); }
      for (let i = 0; i < 420; i++) { const x = rnd() * w, y = rnd() * h; line(g, .7, `rgba(80,52,38,${.05 + rnd() * .10})`, [[x, y], [x + rnd() * 3 - 1.5, y + 4 + rnd() * 5]]); }
      for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(110,60,40,.22)'; g.beginPath(); g.arc(rnd() * w, rnd() * h, .8 + rnd() * .8, 0, TAU); g.fill(); } });
    clip(g, REG.glove, (w, h) => { // guante: u a lo ancho (pulgar a la izquierda), v de dedos (abajo) a muñeca (arriba)
      g.fillStyle = '#1b1d22'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 3) for (let x = (y / 3) % 2 * 1.5; x < w; x += 3) { g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x, y, 1.4, 1.4); }
      g.fillStyle = css(jersey, .95); g.beginPath(); g.moveTo(w * .22, h * .42); g.lineTo(w * .82, h * .36); g.lineTo(w * .82, h * .41); g.lineTo(w * .22, h * .48); g.fill(); g.fillStyle = '#cfd3d6'; g.fillRect(w * .22, h * .50, w * .6, 2.5);
      g.fillStyle = '#0e0f12'; g.fillRect(0, 0, w, h * .22); g.fillStyle = '#2b2e35'; g.fillRect(w * .3, h * .05, w * .36, h * .13); g.fillStyle = '#0c0d0f'; g.fillRect(0, h * .955, w, 20);
      for (const x of [.33, .52, .71]) line(g, 1.5, 'rgba(0,0,0,.7)', [[w * x, h * .66], [w * x, h]]); });
    clip(g, REG.shoe, (w, h) => { // zapatilla de lado: u de puntera a talón, v altura
      g.fillStyle = '#d6d9dd'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 3) for (let x = (y / 3) % 2 * 2; x < w; x += 4) { g.fillStyle = 'rgba(40,50,70,.12)'; g.fillRect(x, y, 1.6, 1.6); }
      g.fillStyle = '#aeb4bd'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * .55); g.quadraticCurveTo(w * .16, h * .62, w * .2, h); g.fill(); g.fillStyle = NAVY; g.beginPath(); g.moveTo(w, h * .2); g.lineTo(w * .86, h * .25); g.quadraticCurveTo(w * .78, h * .6, w * .84, h); g.lineTo(w, h); g.fill();
      g.fillStyle = css(jersey); g.beginPath(); g.moveTo(w * .40, h * .52); g.lineTo(w * .47, h * .48); g.lineTo(w * .74, h * .93); g.lineTo(w * .62, h * .93); g.fill(); g.fillRect(w * .9, h * .16, w * .1, h * .2); });
    clip(g, REG.disc, (w, h) => { g.fillStyle = '#d5d7da'; g.fillRect(0, 0, w, h); g.fillStyle = '#26272a'; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, r = (.0695 + (i % 3) * .0033) / .164 * w; g.beginPath(); g.arc(w / 2 + r * cos(a), h / 2 + r * sin(a), 1.7, 0, TAU); g.fill(); } });
    clip(g, REG.decal, (w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); });
    clip(g, REG.tape, (w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = -1; i < 3; i++) line(g, 7, 'rgba(0,0,0,.55)', [[i * w * .9, 0], [(i + 1) * w * .9, h]]); });
  });
  const bump = canvas(S, S, g => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); const stitch = (col, w, p) => { line(g, w, col, p); };
    clip(g, REG.jersey, (w, h) => { for (const s of seams) { stitch('#a8a8a8', 7, s); stitch('#4a4a4a', 2, s); } g.fillStyle = 'rgba(190,190,190,.35)'; g.fillRect(0, jy(1.05), jx(.128), jy(.925) - jy(1.05)); });
    clip(g, REG.shorts, (w, h) => { for (const p of [[[sx(.155), 0], [sx(.155), h]], [[0, sy(.612)], [w, sy(.612)]], [[sx(.03), sy(.955)], [sx(.12), sy(.94)]]]) { stitch('#a0a0a0', 7, p); stitch('#505050', 2, p); } });
    clip(g, REG.tape, (w, h) => { for (let i = -1; i < 3; i++) line(g, 16, '#303030', [[i * w * .9, 0], [(i + 1) * w * .9, h]]); });
    clip(g, REG.glove, (w, h) => { for (let y = 0; y < h; y += 3) for (let x = (y / 3) % 2 * 1.5; x < w; x += 3) { g.fillStyle = '#9a9a9a'; g.fillRect(x, y, 1.6, 1.6); } for (const x of [.33, .52, .71]) line(g, 4, '#404040', [[w * x, h * .66], [w * x, h]]); g.fillStyle = '#c0c0c0'; g.fillRect(w * .3, h * .05, w * .36, h * .13); });
    clip(g, REG.skin, (w, h) => { for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() < .5 ? 'rgba(100,100,100,.35)' : 'rgba(155,155,155,.35)'; g.fillRect(rnd() * w, rnd() * h, 1.5, 3); } });
    clip(g, REG.shoe, (w, h) => { for (let y = 0; y < h; y += 3) for (let x = (y / 3) % 2 * 2; x < w; x += 4) { g.fillStyle = '#5c5c5c'; g.fillRect(x, y, 1.6, 1.6); } });
    clip(g, REG.head, (w, h) => { for (let i = 0; i < 3000; i++) { g.fillStyle = rnd() < .5 ? 'rgba(110,110,110,.3)' : 'rgba(145,145,145,.3)'; g.fillRect(rnd() * w, rnd() * h, 2, 2); } });
  });
  return {map: tex(map), bump: tex(bump, false)};
}
const mirror = m => { const f = a => a.map((v, i) => i % 3 ? v : -v), T = []; for (let i = 0; i < m.T.length; i += 3) T.push(m.T[i], m.T[i + 2], m.T[i + 1]); return {P: f(m.P), N: f(m.N), T, U: null}; };
/** Elimina los triángulos que quedan por completo bajo otra pieza (campo F). */
function cull(m, F, d = -.0012) { const inn = []; for (let i = 0; i < m.P.length; i += 3) inn.push(F.ev(m.P[i], m.P[i + 1], m.P[i + 2]) < d); const T = []; for (let i = 0; i < m.T.length; i += 3) if (!(inn[m.T[i]] && inn[m.T[i + 1]] && inn[m.T[i + 2]])) T.push(m.T[i], m.T[i + 1], m.T[i + 2]); m.T = T; }
/** Dobladillo: anillo que sigue el contorno del campo F en el plano (c, eje d). Lanza rayos desde el centro hasta salir de la tela. */
function hem(F, c, d, rMax, ru = .0017, rv = .0085, n = 26) {
  const ux = V().crossVectors(abs(d.z) < .8 ? ZA : XA, d).normalize(), uz = V().crossVectors(ux, d), rr = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU, x = ux.x * cos(a) + uz.x * sin(a), y = ux.y * cos(a) + uz.y * sin(a), z = ux.z * cos(a) + uz.z * sin(a); let r = .03; while (r < rMax && F.ev(c.x + x * r, c.y + y * r, c.z + z * r) < 0) r += .0015; rr.push(r); }
  const path = rr.map((_, i) => { const r = (rr[i] * 2 + rr[(i + 1) % n] + rr[(i + n - 1) % n]) / 4 - .0004, a = i / n * TAU; return V().copy(c).addScaledVector(ux, r * cos(a)).addScaledVector(uz, r * sin(a)); });
  return sweep(path, [ru, rv], 6, {closed: true, up: d});
}
/** Funciones uv del atlas a partir de la posición canónica de reposo. */
const UVJ = p => inReg(REG.jersey, abs(p.x) / .30, (p.y - .88) / .62), UVS = p => inReg(REG.shorts, abs(p.x) / .22, (p.y - .55) / .5), UVH = p => inReg(REG.head, abs(atan2(p.x, -p.z + .0)) / PI, (p.y - 1.42) / .36);
const tri = x => abs(((x % 2) + 2) % 2 - 1);   // onda triangular: repite sin saltos
const UVK = p => inReg(REG.skin, tri((abs(p.x) - .18) * 9 + p.z * 11), tri(p.y * 7)), UVG = p => inReg(REG.glove, (p.z + .052) / .1, (p.y - .738) / .165), UVZ = p => inReg(REG.shoe, (p.z + .20) / .29, p.y / .115);

function tyreTex() {
  const c = canvas(64, 256, (g, w, h) => { // v: a lo ancho, u: a lo largo (se repite)
    g.fillStyle = '#1b1b1c'; g.fillRect(0, 0, w, h); g.fillStyle = '#9c7245'; g.fillRect(0, 0, w, 62); g.fillRect(0, h - 62, w, 62);
    for (let y = 0; y < 62; y += 3) { g.fillStyle = `rgba(60,38,20,${.10 + .12 * (y % 2)})`; g.fillRect(0, y, w, 1); g.fillRect(0, h - y, w, 1); }
    g.fillStyle = '#0d0d0e'; for (const y of [66, 78, h - 74, h - 86]) for (let x = 0; x < w; x += 16) g.fillRect(x + (y % 12 ? 0 : 8), y, 5, 8);
    for (let y = 96; y < h - 96; y += 8) for (let x = 0; x < w; x += 8) g.fillRect(x + ((y >> 3) & 1) * 4, y, 2, 5);
  }); const t = tex(c, true, true); t.repeat.set(70, 1); return t;
}
function tapeTex() { // un paso de la espiral: solape con sombra, perforado y grano
  const dots = (g, w, h, c) => { g.fillStyle = c; for (let y = 6; y < h; y += 12) for (let x = 30; x < w - 8; x += 12) { g.beginPath(); g.arc(x + (y % 24 > 10 ? 6 : 0), y, 1.7, 0, TAU); g.fill(); } };
  const m = canvas(128, 256, (g, w, h) => { g.fillStyle = '#26282c'; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, 0, 26, 0); q.addColorStop(0, '#050506'); q.addColorStop(.35, '#141518'); q.addColorStop(1, '#26282c'); g.fillStyle = q; g.fillRect(0, 0, 26, h); g.fillStyle = '#34373c'; g.fillRect(w - 5, 0, 5, h); for (let i = 0; i < 900; i++) { g.fillStyle = i & 1 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.05)'; g.fillRect((i * 37) % w, (i * 91) % h, 3, 1); } dots(g, w, h, '#0b0c0e'); });
  const b = canvas(128, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, '#303030'); q.addColorStop(.12, '#6a6a6a'); q.addColorStop(.8, '#9a9a9a'); q.addColorStop(1, '#a8a8a8'); g.fillStyle = q; g.fillRect(0, 0, w, h); dots(g, w, h, '#606060'); });
  return [tex(m, true, true), tex(b, false, true)];
}
function chainTex() {
  const c = canvas(64, 32, (g, w, h) => { g.fillStyle = '#26272a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c3c5c9'; g.beginPath(); g.ellipse(16, 16, 13, 14, 0, 0, TAU); g.ellipse(48, 16, 13, 14, 0, 0, TAU); g.fill(); g.fillRect(14, 8, 36, 16); g.fillStyle = '#7d8086'; g.beginPath(); g.arc(16, 16, 5, 0, TAU); g.arc(48, 16, 5, 0, TAU); g.fill(); });
  return tex(c, true, true);
}

// ═════════════════════════════ 8 · API DEL PROTAGONISTA ═════════════════════════════

const HIDDEN = new THREE.MeshBasicMaterial({colorWrite: false, depthWrite: false});   // invisible, pero sigue dando sombra
const SIDES = [1, -1];

/** Ciclista completo del jugador. Ver docs: group en el suelo entre ejes, mira a -Z. */
export function createCyclist({frame = 0x1b4d8f, jersey = 0xd8432e} = {}) {
  const at = heroAtlas(jersey, frame), mat = heroMaterial({map: at.map, bumpMap: at.bump, bumpScale: 2.2});
  const H = buildHero('ride', {jersey}), rig = new Rig(H.sk, mat), limbs = rig.mesh(H.G), torso = rig.mesh(H.T), head = rig.mesh(H.H), bike = buildBike(mat, {frame, accent: jersey});
  const group = new THREE.Group(), tilt = new THREE.Group(); group.name = 'ciclista'; group.add(tilt); tilt.add(bike.root, rig.root);
  const eye = V(), S = {...REST0}; let fp = false;
  const api = {
    group, eye, screen: bike.screen, lamp: bike.lamp,
    /** Cabeceo recomendado de la cámara en primera persona (rad, negativo = hacia abajo). */
    eyePitch: -.265,
    dims: {wheelbase: BIKE.wb, wheelRadius: BIKE.r, frontAxleZ: -BIKE.wb / 2, rearAxleZ: BIKE.wb / 2},
    update(s, dt = 0) {
      for (const k in REST0) S[k] = s[k] ?? 0;
      tilt.rotation.z = -S.lean; bike.root.rotation.z = rockAngle(S);
      bike.steer.quaternion.setFromAxisAngle(BIKE.su, -S.steer);
      const w = s.wheel ?? 0; bike.wheels[0].rotation.x = -w; bike.wheels[1].rotation.x = -(s.wheelR ?? w);
      bike.crank.rotation.x = -S.crank; bike.chainTex.offset.x = -(S.crank * bike.chainPerRad) % 1;
      poseRide(H.sk, S, fp);
      for (let i = 0; i < 2; i++) bike.pedals[i].rotation.x = S.crank - pedalPitch(S.crank + i * PI, S.standing);
      rig.sync(); eyeRide(H.sk, S, fp, eye).applyAxisAngle(ZA, -S.lean);
    },
    setFirstPerson(on) { fp = !!on; head.material = torso.material = fp ? HIDDEN : mat; },
    setLights(n) { bike.front.emissiveIntensity = lerp(.25, 7, n); bike.rearL.emissiveIntensity = lerp(.5, 5, n); bike.screenMat.emissiveIntensity = lerp(.85, .55, n); },
    dispose() { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); mat.dispose(); at.map.dispose(); at.bump.dispose(); bike.screen.texture.dispose(); }
  };
  api.update({}, 0); return api;
}

/** Longitud de zancada completa (dos pasos) en metros según la velocidad. Para que nadie patine: fase += v / strideLength(v, talla) · 2π · dt. */
export function strideLength(v, scale = 1) { v = max(v, 0) / sqrt(scale); return scale * (v < 2 ? .56 + .66 * v : 1.88 + .52 * (v - 2)); }

const _ft = V(), _fq = new THREE.Quaternion(), _an = V();
/** Trayectoria de un pie: p en [0,1) desde el contacto de talón. Devuelve avance z (adelante +), altura y cabeceo (punta abajo +). */
const FT = {f: 0, y: 0, pit: 0, load: 0};
function footPath(p, L, run, d) {
  const o = FT, A = L * d / 2;
  if (p < d) { const u = p / d; o.f = A - L * p; o.y = 0; o.pit = lerp(-.32, -.04, run) * (1 - smooth(0, .16, u)) + lerp(.85, .75, run) * smooth(.58, 1, u) ** 1.5; o.load = 1; }
  else { const t = (p - d) / (1 - d), m = -L * (1 - d), t2 = t * t, t3 = t2 * t; o.f = (2 * t3 - 3 * t2 + 1) * -A + (t3 - 2 * t2 + t) * m + (-2 * t3 + 3 * t2) * A + (t3 - t2) * m; o.y = sin(PI * t ** .8) * lerp(.045, .13, run) + (1 - t) ** 2 * t * lerp(.12, .9, run); o.pit = lerp(lerp(.85, .75, run), lerp(-.32, -.04, run), smooth(0, .85, t)); o.load = 0; }
  return o;
}
/** Pose a pie: reposo, andar y correr. t: tiempo (respiración). */
function poseWalk(sk, v, phase, headYaw, t, lookPitch = 0) {
  const idle = 1 - smooth(.02, .45, v), go = 1 - idle, run = smooth(1.9, 2.8, v), L = strideLength(v) * go, d = lerp(.62, .36, run), ph = phase / TAU, amp = go * min(1, .55 + v * .3), c = cos(phase), s2 = sin(phase);
  // pelvis: más baja en doble apoyo (andar) o a media zancada (correr)
  const P = sk.P[B.pelvis], bob = cos(2 * phase - lerp(.35, 1.1, run)), H = sk.J[B.pelvis].y;
  P.set(sin(phase) * .022 * go * (1 - run * .5) + sin(t * .5) * .012 * idle, H - lerp(.012, .028 + .008 * v, go) - run * .012 - bob * lerp(.016, -.030, run) * go + sin(t * 1.5) * .0015, 0);
  const pyaw = -c * .11 * amp, roll = -s2 * .045 * go + sin(t * .5) * .02 * idle, lean = .02 + go * .03 + run * .12;
  ypr(_qh, -pyaw, lean * .4, roll); spineFK(sk, 0, _qh, 0, 0); ypr(sk.Q[B.spine], pyaw * .2, lean * .8, -roll * .2); hang(sk, B.spine, B.chest); ypr(sk.Q[B.chest], pyaw * 1.1, lean + sin(t * 1.5) * .006, -roll * .5);
  hang(sk, B.chest, B.neck); ypr(sk.Q[B.neck], headYaw * .4, .04 - lookPitch * .4, 0); hang(sk, B.neck, B.head); ypr(sk.Q[B.head], headYaw, -lookPitch * .8, 0);
  // brazos: contrabalanceo; el codo se cierra al correr
  for (const sd of SIDES) {
    const R = sd > 0, a = R ? B.armR : B.armL, f = R ? B.foreR : B.foreL, h = R ? B.handR : B.handL, k = R ? B.clavR : B.clavL, sw = -c * sd * amp * lerp(.36, .62, run), el = lerp(.16, .22, go) + max(0, sw) * .55 + run * 1.35;
    hang(sk, B.chest, k); ypr(sk.Q[k], pyaw * 1.1 + sd * sw * .08, lean, 0); sk.P[a].copy(sk.J[a]).sub(sk.J[k]).applyQuaternion(sk.Q[k]).add(sk.P[k]);
    const out = sd * lerp(.13, .16, run); ypr(sk.Q[a], 0, -(sw + run * -.12) + lean, -out); hang(sk, a, f); ypr(_fq, sd * -.12, 0, 0); sk.Q[f].copy(sk.Q[a]).multiply(_qx.setFromAxisAngle(XA, el)).multiply(_fq.setFromAxisAngle(ZA, -sd * lerp(.06, .22, run))); hang(sk, f, h); sk.Q[h].copy(sk.Q[f]);
  }
  // piernas: pies plantados que retroceden exactamente a la velocidad de avance
  for (const sd of SIDES) {
    const R = sd > 0, a = R ? B.thighR : B.thighL, k = R ? B.shinR : B.shinL, f = R ? B.footR : B.footL, e = R ? B.toeR : B.toeL; let p = ph + (R ? 0 : .5); p -= floor(p); footPath(p, L, run, d); const o = FT, pit = o.pit * go;
    hang(sk, B.pelvis, a); const x = sd * lerp(lerp(.105, .07, go), .035, run), J = sk.J[f], toe = sk.J[e];
    // el pie gira sobre la puntera (punta abajo) o el talón (punta arriba)
    ypr(_fq, sd * lerp(.16, .07, go), pit, 0); _ft.set(x, o.y * go, -o.f + (idle * sd * .02)); const pz = pit > 0 ? toe.z + .01 : J.z + .05;
    _an.set(0, J.y, J.z - pz).applyQuaternion(_fq); _an.y += _ft.y; _an.x += _ft.x; _an.z += _ft.z + pz - .02;
    sk.Q[f].copy(_fq); _pole.set(sd * .12, 0, -1); solve2(sk, a, k, sk.len(a, k), sk.len(k, f), _an, _pole, false, sk.P[f]); hang(sk, f, e);
    sk.Q[e].copy(_fq); if (o.load && pit > 0) sk.Q[e].multiply(_qx.setFromAxisAngle(XA, pit * .85));
  }
}

/** El mismo personaje a pie (sin casco). update({speed, phase?, headYaw?, lookPitch?}, dt): si no se da phase se integra sola. */
export function createWalker({frame = 0x1b4d8f, jersey = 0xd8432e} = {}) {
  const at = heroAtlas(jersey, frame), mat = heroMaterial({map: at.map, bumpMap: at.bump, bumpScale: 2.2}), H = buildHero('walk', {jersey}), rig = new Rig(H.sk, mat); rig.mesh(H.G); const torso = rig.mesh(H.T), head = rig.mesh(H.H);
  const group = new THREE.Group(), eye = V(); group.name = 'caminante'; group.add(rig.root); let ph = 0, t = 0, fp = false;
  const api = {
    group, eye, eyePitch: -.08, dims: {height: 1.77, radius: .28},
    update({speed = 0, phase, headYaw = 0, lookPitch = 0} = {}, dt = 0) {
      t += dt; if (phase === undefined) { ph = (ph + speed / strideLength(speed) * TAU * dt) % TAU; phase = ph; } else ph = phase;
      poseWalk(H.sk, speed, phase, headYaw, t, fp ? 0 : lookPitch); rig.sync(); eye.set(0, .103, fp ? -.135 : -.112).applyQuaternion(H.sk.Q[B.head]).add(H.sk.P[B.head]);
    },
    get phase() { return ph; },
    setFirstPerson(on) { fp = !!on; head.material = fp ? HIDDEN : mat; },
    dispose() { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); mat.dispose(); at.map.dispose(); at.bump.dispose(); }
  };
  api.update({}, 0); return api;
}

// ═════════════════════════════ 9 · MULTITUD ═════════════════════════════
//
// Cada variante es una malla (cerca ~1300 triángulos, lejos ~130) hecha con los mismos campos que el protagonista.
// La animación (andar, correr, quieto) se resuelve en el vertex shader: cada vértice sabe a qué miembro pertenece y con qué
// peso le afectan cadera/rodilla/tobillo u hombro/codo; las piernas usan cinemática inversa, así que los pies no patinan.

/** Zonas de color por vértice. */
const SL = {skin: 0, top: 1, bottom: 2, hair: 3, shoe: 4, acc: 5, sole: 6, face: 7, leather: 8, frame: 9, dark: 10, metal: 11, cube: 12, scarf: 13};

/** Proporciones: escalas por hueso a partir de una talla u. */
function bodyScale(u, {leg = u, torso = u, arm = u, head = u, wide = u, hipw = u, limb = u, deep = u} = {}) {
  return {pelvis: [hipw, torso, deep], spine: [wide, torso, deep], chest: [wide, torso, deep], neck: [limb, torso, limb], head: [head, head, head], clav: [wide, torso, deep], arm: [limb, arm, limb], fore: [limb, arm, limb], hand: [limb, arm, limb], thigh: [limb, leg, limb], shin: [limb, leg, limb], foot: [limb, limb, limb], toe: [limb, limb, limb]};
}
const MAN = bodyScale(1, {wide: .94, limb: .95, head: 1.02}), TALL = bodyScale(1.03, {limb: .95, wide: .95, hipw: 1}), WOMAN = bodyScale(.935, {leg: .945, wide: .85, hipw: .95, limb: .83, head: .955, deep: .87, torso: .92, arm: .91}), OLDM = bodyScale(.95, {limb: .92, wide: .91, torso: .93, leg: .93}), OLDW = bodyScale(.88, {leg: .86, wide: .88, hipw: .98, limb: .85, head: .94, deep: .95, torso: .88, arm: .86}),
  KID = bodyScale(.72, {leg: .70, head: .90, wide: .66, hipw: .68, limb: .62, deep: .72, torso: .74, arm: .70}), TEEN = bodyScale(.95, {limb: .86, wide: .89, head: .96, deep: .84});
/** Catálogo (ropa de invierno templado). top: tee|long|knit|sleeveless|jacket|puffer|coat|dress · bottom: jeans|chino|shorts|skirt|leggings · hair: short|long|pony|bob|bun|old
 *  acc/acc2: backpack|bag|cap|boina|gorro|scarf|hood · tights: medias tupidas · run: sale a correr */
const VARIANTS = [
  {sc: MAN, top: 'jacket', bottom: 'jeans', hair: 'short'},
  {sc: TALL, top: 'puffer', bottom: 'chino', hair: 'short', acc: 'backpack', acc2: 'hood'},
  {sc: MAN, top: 'coat', bottom: 'chino', hair: 'short', acc2: 'scarf', g: .3},
  {sc: WOMAN, f: 1, top: 'coat', bottom: 'leggings', hair: 'long', acc: 'bag'},
  {sc: WOMAN, f: 1, top: 'puffer', bottom: 'jeans', hair: 'pony', acc: 'bag'},
  {sc: WOMAN, f: 1, top: 'dress', warm: 1, bottom: 'skirt', tights: 1, hair: 'long', acc2: 'scarf'},
  {sc: OLDM, top: 'jacket', bottom: 'chino', hair: 'old', old: 1, g: 1, acc2: 'boina'},
  {sc: OLDW, f: 1, top: 'coat', bottom: 'leggings', hair: 'bob', old: 1, g: .7, acc: 'bag'},
  {sc: KID, top: 'puffer', bottom: 'jeans', hair: 'short', acc: 'backpack', kid: 1},
  {sc: KID, f: .3, bust: 0, top: 'coat', bottom: 'leggings', hair: 'pony', kid: 1, acc2: 'gorro'},
  {sc: TEEN, top: 'knit', bottom: 'jeans', hair: 'short', acc: 'backpack', acc2: 'hood'},
  {sc: WOMAN, f: 1, top: 'jacket', bottom: 'jeans', hair: 'bun', acc2: 'scarf'},
  {sc: MAN, top: 'tee', bottom: 'shorts', hair: 'short', acc: 'cap', run: 1},
  {sc: WOMAN, f: 1, top: 'long', bottom: 'leggings', hair: 'pony', run: 1},
  {sc: MAN, top: 'knit', bottom: 'jeans', hair: 'short', g: .4},
];

/** Pieza rígida reutilizable (cabeza, pelo, mano, zapato) modelada una vez en el adulto base y recolocada en cada esqueleto. */
const _rigid = new Map(), BASE = {sk: null};
function rigid(key, build, h, n, mo) { if (!_rigid.has(key)) { BASE.sk = BASE.sk || new Skel(); const A = new Sculpt(BASE.sk); build(A); const m = meshField(A.F, h, n, mo); if (mo.hem) snap(m, V(...mo.hem), YA, .011, .06); _rigid.set(key, m); } return _rigid.get(key); }
function place(m, sk, bone, sx = 1, cuello = false) { // de reposo base al hueso del esqueleto sk; cuello: la parte baja sigue al pecho
  const P = [], N = [], v = V(), S = sk.S[bone]; for (let i = 0; i < m.P.length; i += 3) { v.copy(sk.pt(bone, m.P[i] * sx, m.P[i + 1], m.P[i + 2])); if (cuello && m.P[i + 1] < 1.60) v.lerp(sk.pt(B.chest, m.P[i], m.P[i + 1], m.P[i + 2]), smooth(1.60, 1.47, m.P[i + 1])); P.push(v.x, v.y, v.z); v.set(m.N[i] * sx / S.x, m.N[i + 1] / S.y, m.N[i + 2] / S.z).normalize().applyQuaternion(sk.Q[bone]); N.push(v.x, v.y, v.z); }
  const T = m.T.slice(); if (sx < 0) for (let i = 0; i < T.length; i += 3) { const t = T[i + 1]; T[i + 1] = T[i + 2]; T[i + 2] = t; } return {P, N, T, U: null};
}
const HAIRS = {
  short: A => { sdHairShort(A, .016); },
  old: A => { sdHairShort(A, .003); A.cone('head', [0, 1.79, -.09], [0, 1.80, -.01], .045, .05, .02, {op: SUB, inf: 0}); },
  bob: A => { A.ell('head', [0, 1.705, .018], [.092, .094, .108], .02).both(A => A.ell('head', [.062, 1.635, .03], [.034, .062, .055], .04)).ell('head', [0, 1.64, .062], [.07, .066, .05], .03); hairFace(A); },
  long: A => { A.ell('head', [0, 1.702, .016], [.0885, .092, .106], .02).both(A => A.cone('head', [.066, 1.68, .02], [.07, 1.50, .045], .032, .024, .04)).cone('head', [0, 1.66, .066], [0, 1.44, .10], .058, .034, .04, {flat: [1, 0, 0, 1.45]}); hairFace(A); },
  pony: A => { A.ell('head', [0, 1.70, .011], [.0862, .0925, .1045], .02).ell('head', [0, 1.65, .05], [.06, .055, .05], .03).cone('head', [0, 1.735, .108], [0, 1.70, .135], .024, .026, .015).cone('head', [0, 1.70, .138], [0, 1.52, .125], .028, .012, .02); hairFace(A); },
  bun: A => { A.ell('head', [0, 1.70, .011], [.0862, .0925, .1045], .02).ell('head', [0, 1.65, .05], [.06, .055, .05], .03).ell('head', [0, 1.765, .085], [.042, .038, .04], .012); hairFace(A); },
};
function hairFace(A) { A.cone('head', [-.026, 1.648, -.13], [.026, 1.645, -.13], .056, .056, .018, {op: SUB, inf: 0}); A.cone('head', [0, 1.60, -.10], [0, 1.50, -.10], .07, .09, .02, {op: SUB, inf: 0}); A.both(A => A.ell('head', [.060, 1.655, -.070], [.030, .045, .035], .02, {op: SUB, inf: 0})); }

const ABD = .5;   // apertura de brazos al modelar (evita que mangas y tronco se peguen)
/** Alisa un dobladillo: lleva al plano (p, d) los vértices que quedan a menos de tol (y a menos de R de p). */
function snap(m, p, d, tol, R = 9) { for (let i = 0; i < m.P.length; i += 3) { const x = m.P[i] - p.x, y = m.P[i + 1] - p.y, z = m.P[i + 2] - p.z, t = x * d.x + y * d.y + z * d.z; if (abs(t) < tol && x * x + y * y + z * z < R * R) { m.P[i] -= d.x * t; m.P[i + 1] -= d.y * t; m.P[i + 2] -= d.z * t; } } }
/** Construye {near, far} de una variante. */
function buildPerson(v) {
  const sk = new Skel(v.sc), u = sk.S[B.pelvis].y, f = v.f || 0, lim = sk.S[B.armR].x;
  // pose de enlace: brazos algo abiertos; las personas mayores, encorvadas
  if (v.pose) v.pose(sk); else {
  if (v.old) { for (const [b, a] of [[B.spine, .05], [B.chest, .20], [B.neck, .24], [B.head, .04]]) sk.Q[b].setFromAxisAngle(XA, -a); hang(sk, B.spine, B.chest); hang(sk, B.chest, B.neck); hang(sk, B.neck, B.head); }
  for (const [s, c, a, e, h] of [[1, B.clavR, B.armR, B.foreR, B.handR], [-1, B.clavL, B.armL, B.foreL, B.handL]]) { sk.Q[c].copy(sk.Q[B.chest]); hang(sk, B.chest, c); hang(sk, B.chest, a); sk.Q[a].setFromAxisAngle(ZA, s * ABD); hang(sk, a, e); sk.Q[e].setFromAxisAngle(ZA, s * (ABD - .07)); hang(sk, e, h); sk.Q[h].copy(sk.Q[e]); }
  }
  const W = sk.weigher(null, .02), opt = {f, g: v.g || 0, bust: v.bust ?? f, hip: 1 + .06 * f};
  const limb = (x, y, z, slot) => { // → [miembro, w1, w2, w3]
    if (v.fixed) return [0, 0, 0, 0];
    if (slot === SL.hair || slot === SL.face) return [0, 1, 1, 0];
    const w = W(x, y, z), at = {}; for (let j = 0; j < 8; j += 2) at[w[j]] = (at[w[j]] || 0) + w[j + 1]; const g = n => at[n] || 0;
    const L = [[g(B.thighR), g(B.shinR), g(B.footR) + g(B.toeR)], [g(B.thighL), g(B.shinL), g(B.footL) + g(B.toeL)], [g(B.armR), g(B.foreR), g(B.handR)], [g(B.armL), g(B.foreL), g(B.handL)]];
    let k = 0, best = -1; L.forEach((l, i) => { const s = l[0] + l[1] + l[2]; if (s > best) { best = s; k = i; } }); const [a, b, c] = L[k];
    if (best < .04) return [0, clamp(g(B.chest) + g(B.neck) + g(B.head) + g(B.clavR) + g(B.clavL) + g(B.spine) * .5), g(B.neck) * .5 + g(B.head), 0];
    if (v.pose && k > 1) return [0, 0, 0, 0];
    return [k + 1, a + b + c, b + c, c];
  };
  const parts = [], put = (m, slot, o = {}) => parts.push({m, slot, ...o}), sc = fn => { const A = new Sculpt(sk); fn(A); return A; };
  // — cabeza y pelo —
  const hk = v.hair, fem = f > .5 ? 1 : 0;
  put(place(rigid('cabeza' + fem, A => { sdHead(A, {f: fem}); A.cut('neck', [0, 1.44, 0], [0, -1, 0]); }, .0125, 290, {maxLen: .06}), sk, B.head, 1, true), SL.face);
  put(place(rigid('pelo' + hk, A => HAIRS[hk](A), .013, hk === 'long' ? 190 : 140, {maxLen: .08}), sk, B.head), SL.hair);
  if (v.acc === 'cap') put(place(rigid('gorra', A => { A.ell('head', [0, 1.712, .008], [.097, .104, .118], 0).cut('head', [0, 1.706, 0], [0, -1, -.05], .008).ell('head', [0, 1.712, -.118], [.076, .013, .078], .008); }, .012, 150, {maxLen: .08}), sk, B.head), SL.acc);
  if (v.acc2 === 'boina') put(place(rigid('boina', A => { A.ell('head', [0, 1.752, -.004], [.112, .044, .128], .02, {rot: [.10, 0, 0]}).ell('head', [0, 1.735, -.098], [.062, .012, .05], .02).cut('head', [0, 1.722, 0], [0, -1, -.12], .006); }, .012, 130, {maxLen: .08}), sk, B.head), SL.dark);
  if (v.acc2 === 'gorro') put(place(rigid('gorro', A => { A.ell('head', [0, 1.715, .008], [.099, .108, .118], 0).ell('head', [0, 1.835, .02], [.032, .032, .032], .01).cut('head', [0, 1.70, 0], [0, -1, .12], .006); }, .012, 150, {maxLen: .08}), sk, B.head), SL.scarf);
  if (v.acc === 'helmet') put(place(rigid('casco', sdHelmet, .0125, 260, {maxLen: .09}), sk, B.head), SL.acc);
  // — calzado y manos —
  const shoe = rigid('zapato', A => { A.ell('foot', [.089, .046, .05], [.037, .05, .038], .03).cone('foot', [.089, .062, .015], [.092, .042, -.09], .040, .035, .03).ell('toe', [.092, .032, -.14], [.043, .03, .058], .03).cone('foot', [.089, .06, .02], [.089, .105, .022], .042, .040, .02, {caps: [0, .045]}); A.cut('foot', [.09, .004, 0], [0, -1, 0], .004); }, .0135, 84, {maxLen: .09, hem: [.089, .105, .022]});
  const hand = rigid(v.pose ? 'puño' : 'mano', A => { sdHand(A, v.pose ? GRIP_HOOD : GRIP_IDLE); A.cone('hand', [.188, .90, .002], [.188, .85, .002], .0265, .027, .01); }, .0095, 104, {maxLen: .05});
  for (const s of SIDES) { put(place(shoe, sk, s > 0 ? B.footR : B.footL, s), SL.shoe, {sole: 1}); put(place(hand, sk, s > 0 ? B.handR : B.handL, s), SL.skin); }
  // — tronco —
  const puf = v.top === 'puffer', coat = v.top === 'coat', jac = v.top === 'jacket' || puf || coat, knit = v.top === 'knit', dress = v.top === 'dress', falda = dress || coat, slv = v.top === 'sleeveless' || (dress && !v.kid && !v.warm), long = v.top === 'long' || knit || jac || (dress && !!v.warm), gr = puf ? .012 : coat ? .005 : 0, inf = (puf ? .032 : coat ? .025 : jac ? .022 : knit ? .017 : long ? .013 : slv ? .010 : .012) * u;
  const bt = v.bottom, r0 = {jeans: .087, chino: .092, leggings: .084, shorts: .092, skirt: .09}[bt];
  const top = sc(A => {
    A.inf = inf; sdTorso(A, opt); A.inf = 0;
    if (!fem) A.cone('chest', [0, 1.3, .006], [0, 1.23, .004], .135, .137, .06, {flat: [0, 0, 1, .82]}).cone('spine', [0, 1.2, 0], [0, 1.0, .004], .140, .155, .06, {flat: [0, 0, 1, .80]});
    if (!dress) { A.inf = .017 * u; A.ell('pelvis', [0, .96, .008], [.158 * opt.hip, .13, .108], .05).both(A => A.ell('pelvis', [.075, .915, .056], [.088, .092, .075], .04).cone('pelvis', [.093, 1.0, .002], [.093, .84, .002], r0 - .004, r0 + .003, .05)); A.inf = 0; }
    if (jac) A.cone('neck', [0, 1.43, .02], [0, 1.50, .012], .078 + gr * .5, .072 + gr * .5, .02, {caps: [0, puf ? .085 : .07]}); if (v.acc2 === 'hood') A.ell('chest', [0, 1.475, .088], [.095, .06, .055], .03).both(A => A.cone('chest', [.075, 1.485, .05], [.05, 1.44, -.06], .028, .018, .025));
    if (!slv) A.both(A => { A.cone('arm', [.186, 1.41, .012], [.193, long ? 1.13 : 1.205, .014], long ? .062 + gr : .066, long ? .050 + gr : .066, .035, {caps: long ? null : [-1, .185]}); if (long) A.cone('fore', [.188, 1.125, .014], [.188, .87, .002], .050 + gr, .040 + gr * .7, .02, {caps: [-1, .245]}); });
    if (dress) A.both(A => A.ell('pelvis', [.07, .92, .03], [.115, .12, .11], .05)).cone('pelvis', [0, .96, .012], [0, .60, .012], .155, .225, .05, {flat: [0, 0, 1, .82], caps: [-1, .37]});
    if (coat) A.cone('pelvis', [0, .98, .012], [0, .56, .012], .168, .205, .05, {flat: [0, 0, 1, .80], caps: [-1, .40]});
    if (slv) { A.cone('neck', [0, 1.43, -.02], [0, 1.62, -.03], .085, .11, .015, {op: SUB}); A.both(A => A.cone('arm', [.215, 1.44, .012], [.225, 1.30, .012], .062, .05, .012, {op: SUB})); }
    if (!falda) A.cut('pelvis', [0, jac ? .87 : .895, 0], [0, -1, 0], .006);
    const k = sk.J[B.chest].x, q = V(); A.F.relief((x, y, z, d) => d - .006 * u * smooth(1.35, 1.0, y / u) * foldNoise(x / u, y / u, z / u * .7, .8));
  });
  put(meshField(top.F, .021 * lerp(1, u, .7), falda ? 400 : long ? 380 : 310, {maxLen: .13 * u}), SL.top, {skirt: falda ? 1 : 0}); const hm = parts.at(-1).m;
  snap(hm, sk.pt(B.pelvis, 0, dress ? .59 : coat ? .58 : jac ? .87 : .895, 0), sk.dir(B.pelvis, 0, 1, 0), .017); if (!slv && !long) for (const [b, q] of [[B.armR, 1], [B.armL, -1]]) snap(hm, sk.pt(b, .192 * q, 1.225, .014), sk.dir(b, 0, 1, 0), .013, .10);
  if (slv) put(meshField(sc(A => { A.inf = .001; sdTorso(A, opt); A.inf = 0; A.cut('pelvis', [0, 1.02, 0], [0, -1, 0]).both(A => sdArm(A, 1 - .1 * f)); }).F, .0175 * u, 380, {maxLen: .13 * u}), SL.skin, {under: top.F});
  // — brazos y piernas de piel —
  if (!long && !slv) { const a = meshField(sc(A => { sdArm(A, 1 - .1 * f); A.cut('hand', [.188, .855, 0], [0, -1, 0]); A.cut('arm', [.188, 1.27, 0], [0, 1, 0]); }).F, .0135, 64, {maxLen: .12 * u}); put(a, SL.skin); put(mirror(a), SL.skin); }
  const bare = bt === 'shorts' || bt === 'skirt' || dress, piel = v.tights ? SL.bottom : SL.skin;
  if (bare) { const l = meshField(sc(A => { sdLeg(A, 1 - .04 * f); A.cut('thigh', [.09, bt === 'shorts' ? .62 : .66, 0], [0, 1, 0]).cut('shin', [.09, .072, 0], [0, -1, 0]); }).F, .0145, 88, {maxLen: .12 * u}); put(l, piel); if (v.pose) put(meshField(sc(A => { A.s = -1; sdLeg(A); A.cut('thigh', [.09, .62, 0], [0, 1, 0]).cut('shin', [.09, .072, 0], [0, -1, 0]); }).F, .0145, 88, {maxLen: .12 * u}), SL.skin); else put(mirror(l), piel); }
  // — pantalón o falda —
  if (!dress) {
    const F = sc(A => {
      A.inf = .006 * u; A.ell('pelvis', [0, .97, .006], [.158 * opt.hip, .115, .1], .04); if (v.g) A.ell('pelvis', [0, 1.0, -.04], [.125, .09, .08], .04);
      if (bt === 'skirt') A.cone('pelvis', [0, .98, .008], [0, .50, .012], .150, .215, .04, {flat: [0, 0, 1, .80], caps: [-1, .44]}).both(A => A.ell('pelvis', [.075, .915, .055], [.09, .092, .078], .05));
      else A.both(A => {
        const [r1, r2, r3] = {jeans: [.061, .058, .047], chino: [.070, .068, .058], leggings: [.054, .050, .034], shorts: [.080]}[bt];
        A.ell('pelvis', [.075, .915, .056], [.087, .092, .074], .04).cone('thigh', [.093, .90, .002], [.092, bt === 'shorts' ? .60 : .50, -.004], r0, r1, .03, {caps: bt === 'shorts' ? [-1, .29] : null});
        if (r2) { A.cone('shin', [.09, .50, -.004], [.0895, .10, .012], r2, r3, .02, {caps: [-1, bt === 'leggings' ? .405 : .415]}); if (bt !== 'chino') A.ell('shin', [.09, .37, .03], [.045, .1, .042], .03); }
      });
      A.cut('pelvis', [0, 1.05, 0], [0, 1, 0]);
    }).F;
    put(meshField(F, .0205 * lerp(1, u, .7), bt === 'shorts' || bt === 'skirt' ? 210 : 290, {maxLen: .11 * u}), SL.bottom, {under: top.F, skirt: bt === 'skirt' ? 1 : 0}); const pm = parts.at(-1).m;
    if (bt === 'skirt') snap(pm, sk.pt(B.pelvis, 0, .54, 0), YA, .017); else if (bt === 'shorts') for (const [b, q] of [[B.thighR, 1], [B.thighL, -1]]) snap(pm, sk.pt(b, .092 * q, .61, 0), sk.dir(b, 0, 1, 0), .016, .12);
  }
  // — complementos —
  const cuerpo = sc(A => sdTorso(A, opt)).F, on = (x, y, z, dx, dy, dz) => { // lanza un rayo hacia el cuerpo y se queda en la superficie de la ropa
    const p = sk.pt(B.chest, x, y, z), d = sk.dir(B.chest, dx, dy, dz); for (let i = 0; i < 60 && min(top.F.ev(p.x, p.y, p.z), cuerpo.ev(p.x, p.y, p.z)) > .004 * u; i++) p.addScaledVector(d, .006); return p; };
  const correa = (P, m, r, closed, o) => { // cinta que pasa por P sin hundirse en la ropa
    const L = curve(closed ? [...P, P[0]] : P, m); if (closed) L.pop(); const O = L.map(p => { const c = sk.pt(B.chest, 0, 1.38, .012), d = p.clone().sub(c); if (d.y < 0) d.y = 0; return d.normalize(); });
    L.forEach((p, i) => { for (let j = 0; j < 30 && min(top.F.ev(p.x, p.y, p.z), cuerpo.ev(p.x, p.y, p.z)) < .0045; j++) p.addScaledVector(O[i], .002); }); put(sweep(L, r, 4, {closed, cap: !closed, frame: (t, i) => O[i]}), o.slot, o); };
  if (v.acc2 === 'scarf') put(meshField(sc(A => { A.ell('neck', [0, 1.478, .004], [.094, .036, .090], 0).ell('neck', [0, 1.452, -.03], [.092, .032, .082], .02, {rot: [-.25, 0, 0]}).cone('chest', [.035, 1.45, -.125], [.045, 1.20, -.152 - .03 * (opt.bust || 0)], .034, .036, .02, {flat: [0, 0, 1, .45], caps: [-.02, .25]}); }).F, .0165, 170, {maxLen: .12}), SL.scarf);
  if (v.acc === 'backpack') { const m = sc(A => { A.box('chest', [0, 1.235, .165], [.10, .145, .035], .035, 0).box('chest', [0, 1.17, .215], [.075, .07, .012], .025, .02); }); put(meshField(m.F, .016, 120, {maxLen: .2}), SL.acc);
    for (const q of SIDES) { const P = [on(.082 * q, 1.30, .3, 0, 0, -1), on(.084 * q, 1.40, .3, 0, 0, -1), on(.088 * q, 1.62, .062, 0, -1, 0), on(.090 * q, 1.62, .0, 0, -1, 0), on(.093 * q, 1.62, -.045, 0, -1, 0), on(.096 * q, 1.38, -.3, 0, 0, 1), on(.102 * q, 1.30, -.3, 0, 0, 1), on(.118 * q, 1.21, -.3, 0, 0, 1), on(.40 * q, 1.17, -.015, -q, 0, 0)].slice(0, 8); correa(P, 13, [.019 * u, .0055], false, {slot: SL.acc}); } }
  if (v.acc === 'bag') { // bandolera cruzada
    const P = [on(-.088, 1.62, -.02, 0, -1, 0), on(-.05, 1.38, -.3, 0, 0, 1), on(.03, 1.25, -.3, 0, 0, 1), on(.10, 1.11, -.3, 0, 0, 1), on(.25, 1.02, -.045, -1, 0, 0), on(.25, 1.01, .055, -1, 0, 0), on(.10, 1.11, .3, 0, 0, -1), on(.03, 1.25, .3, 0, 0, -1), on(-.05, 1.38, .3, 0, 0, -1), on(-.088, 1.62, .045, 0, -1, 0)];
    correa(P, 22, [.011, .004], true, {slot: SL.leather, bag: 1});
    put(meshField(sc(A => { A.box('pelvis', [.222, .925, .01], [.024, .085, .115], .018, 0).box('pelvis', [.243, .955, .01], [.006, .058, .118], .008, .004); }).F, .013, 90, {maxLen: .25}), SL.leather, {bag: 1}); }
  // — ensamblado —
  const lite = new Sculpt(sk); sdTorso(lite, opt); lite.ell('head', [0, 1.68, -.01], [.077, .1, .1], .02).both(A => { for (const k of ['arm', 'fore', 'thigh', 'shin', 'foot']) { const [a, c, r] = CAPS[k]; A.cone(k, a, c, r * 1.1, r * .9, .03); } });
  const AO = aoFrom([lite.F], .9), near = {p: [], n: [], sk: [], m: [], i: []}, far = {p: [], n: [], sk: [], m: [], i: []}, hs = sk.S[B.head], hj = sk.J0[B.head];
  const emit = (G, m, slotOf, o) => { const b0 = G.p.length / 3; for (let i = 0; i < m.P.length; i += 3) { const x = m.P[i], y = m.P[i + 1], z = m.P[i + 2], slot = slotOf(x, y, z); G.p.push(x, y, z); G.n.push(m.N[i], m.N[i + 1], m.N[i + 2]); let L = o.bag ? [0, smooth(.98, 1.32, y / u), 0, 0] : limb(x, y, z, slot);
      if (o.skirt && y < sk.P[B.pelvis].y + .03 * u && (L[0] < 3)) L = [5, smooth(sk.P[B.pelvis].y + .02, .62 * sk.P[B.pelvis].y, y), 0, 0];
      G.sk.push(...L); G.m.push(slot, AO(x, y, z, m.N[i], m.N[i + 1], m.N[i + 2])); } for (const t of m.T) G.i.push(b0 + t); };
  for (const q of parts) { if (q.under) cull(q.m, q.under, -.003); const yS = .022 * lim; emit(near, q.m, q.sole ? (x, y) => y < yS ? SL.sole : q.slot : () => q.slot, q); }
  // — nivel lejano: el cuerpo entero como un solo campo; el color, por la pieza más próxima —
  const slots = [], all = new Sculpt(sk), sub = (slot, fn, cutF) => { const A = new Sculpt(sk); fn(A); if (cutF) cutF(A); fn(all); slots.push([slot, A.F]); };
  sub(SL.skin, A => A.ell('head', [0, 1.655, -.02], [.068, .095, .085], .02).cone('neck', [0, 1.44, .02], [0, 1.57, 0], .058, .055, .02).both(A => { A.cone('arm', [.186, 1.40, .012], [.188, 1.13, .014], .05, .042, .02).cone('fore', [.188, 1.12, .014], [.188, .87, .002], .042, .03, .02).cone('hand', [.188, .84, 0], [.18, .74, -.005], .036, .028, .02).cone('thigh', [.093, .9, 0], [.09, .52, 0], .08, .054, .03).cone('shin', [.09, .48, 0], [.09, .1, .012], .055, .036, .03); }));
  sub(SL.hair, A => { A.ell('head', [0, 1.71, .015], [.09, .09, .108], .02); if (hk === 'long' || hk === 'bob') A.cone('head', [0, 1.66, .06], [0, hk === 'long' ? 1.48 : 1.60, .08], .06, .05, .03); }, hairFace);
  sub(SL.top, A => { A.inf = inf; sdTorso(A, opt); A.inf = 0; if (!falda) A.ell('pelvis', [0, .925, .014], [fem ? .168 : .176, .13, .122], .05); else A.cone('pelvis', [0, .96, .012], [0, .60, .012], .155, coat ? .20 : .225, .05, {flat: [0, 0, 1, .82], caps: [-1, .37]}); if (!slv) A.both(A => { A.cone('arm', [.186, 1.41, .012], [.193, long ? 1.13 : 1.225, .014], .066 + gr, long ? .052 + gr : .062, .03); if (long) A.cone('fore', [.188, 1.125, .014], [.188, .89, .002], .052, .042, .02); }); });
  sub(SL.shoe, A => A.both(A => A.ell('foot', [.09, .04, -.04], [.048, .045, .14], 0)));
  if (!dress) sub(SL.bottom, A => { A.ell('pelvis', [0, .97, .006], [.158, .11, .10], .04); if (bt === 'skirt') A.cone('pelvis', [0, .98, .008], [0, .50, .012], .150, .215, .04, {flat: [0, 0, 1, .80], caps: [-1, .46]}); else A.both(A => { A.cone('thigh', [.093, .9, 0], [.092, bt === 'shorts' ? .64 : .5, 0], .092, .07, .03); if (bt !== 'shorts') A.cone('shin', [.09, .5, 0], [.09, .1, .012], .062, .05, .02); }); });
  if (v.acc === 'backpack') sub(SL.acc, A => A.box('chest', [0, 1.235, .165], [.10, .145, .04], .04, 0));
  if (v.acc === 'cap') sub(SL.acc, A => A.ell('head', [0, 1.725, -.01], [.094, .09, .125], .02));
  if (!v.pose) { const fm = meshField(all.F, .036 * lerp(1, u, .6), 140, {maxLen: .6}); emit(far, fm, (x, y, z) => { let b = 1e9, r = 0; for (const [s, F] of slots) { const d = F.ev(x, y, z); if (d < b) { b = d; r = s; } } return r; }, {skirt: bt === 'skirt' || falda ? 1 : 0}); }
  const rig = {hip: V(sk.P[B.thighR].y, sk.P[B.thighR].z, sk.P[B.thighR].x), knee: V(sk.P[B.shinR].y, sk.P[B.shinR].z, 0), ank: V(sk.P[B.footR].y, sk.P[B.footR].z, 0), sho: V(sk.P[B.armR].y, sk.P[B.armR].z, 0), elb: V(sk.P[B.foreR].y, sk.P[B.foreR].z, 0), head: V(sk.P[B.head].x, sk.P[B.head].y, sk.P[B.head].z), hs: hs.x, sx: sk.P[B.armR].x, old: v.old || 0, prenda: puf ? 5 : coat ? 6 : knit ? 7 : jac ? 2 : v.top === 'long' ? 1 : dress ? 3 : slv ? 4 : 0, melena: hk === 'long' || hk === 'bob' ? 2.2 : .8,
    cut: [sk.pt(B.pelvis, 0, dress ? .575 : coat ? .565 : .895, 0).y, dress ? (v.tights ? -1 : 9) : v.tights ? -1 : bt === 'skirt' ? sk.pt(B.pelvis, 0, .495, 0).y : bt === 'shorts' ? sk.pt(B.thighR, 0, .61, 0).y : -1, slv ? .02 : (long ? .52 : .19) * sk.S[B.armR].y, sk.pt(B.neck, 0, 1.485, 0).y]};

  return {near, far, rig, sk, talla: sk.J[B.thighR].y / .93};
}

/** GLSL común: marcha con IK en el plano sagital. */
const GAIT = `#define ABDV ${ABD.toFixed(3)}
` + /* glsl */`
  attribute vec4 aSk; attribute vec2 aMat; attribute vec4 iPos, iAnim, iCol;
  uniform vec4 uHip, uArm, uMisc, uHead; uniform vec4 uAbd, uCut; // uHip: y,z cadera · y,z rodilla | uArm: y,z hombro · y,z codo | uMisc: y,z tobillo · talla · mayor | uHead: cabeza xyz, escala
  float gGes; // gesto: 0 andar · 1 sentado · 2 móvil · 3 paraguas · 4 carrito · 5 correa · 6 bolsa · 7 conversar (viaja en la fase, de 8 en 8)
  mat2 giro(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }        // (y,z) alrededor de X
  void gira(inout vec3 p, inout vec3 n, vec2 piv, float a) { mat2 m = giro(a); p.yz = m * (p.yz - piv) + piv; n.yz = m * n.yz; }
  float zancada(float v, float t) { v = v / sqrt(t); return t * (v < 2. ? .56 + .66 * v : 1.88 + .52 * (v - 2.)); }
  vec4 pierna(float ph, float v, float L, float run, float go, float bob) { // → ángulos muslo, rodilla, pie
    float d = mix(.62, .36, run), p = fract(ph), A = L * d * .5, t = uMisc.z, f, y, pit;
    if (p < d) { float u = p / d; f = A - L * p; y = 0.; pit = mix(-.32, -.04, run) * (1. - smoothstep(0., .16, u)) + mix(.85, .75, run) * pow(smoothstep(.58, 1., u), 1.5); }
    else { float q = (p - d) / (1. - d), m = -L * (1. - d), q2 = q * q, q3 = q2 * q; f = -(2. * q3 - 3. * q2 + 1.) * A + (q3 - 2. * q2 + q) * m + (3. * q2 - 2. * q3) * A + (q3 - q2) * m; y = sin(PI * pow(q, .8)) * mix(.045, .13, run) + (1. - q) * (1. - q) * q * mix(.12, .9, run); pit = mix(mix(.85, .75, run), mix(-.32, -.04, run), smoothstep(0., .85, q)); }
    f *= go; y *= go * t; pit *= go;
    vec2 ank = vec2(uMisc.x, uMisc.y), piv = vec2(0., pit > 0. ? -.105 * t : .06 * t), r = ank - piv; float c = cos(-pit), s = sin(-pit); // el pie pivota en puntera o talón
    vec2 T = piv + vec2(r.x * c - r.y * s, r.x * s + r.y * c) + vec2(y, -f), H = vec2(uHip.x + bob, uHip.y), D = T - H;
    float l1 = distance(uHip.xy, uHip.zw), l2 = distance(uHip.zw, ank), l = clamp(length(D), .3 * l1, (l1 + l2) * .9985);
    float a0 = atan(-D.y, -D.x), a1 = acos(clamp((l1 * l1 + l * l - l2 * l2) / (2. * l1 * l), -1., 1.)), k = acos(clamp((l1 * l1 + l2 * l2 - l * l) / (2. * l1 * l2), -1., 1.));
    float b1 = atan(-(uHip.w - uHip.y), -(uHip.z - uHip.x)), b2 = atan(-(ank.y - uHip.w), -(ank.x - uHip.z)); // ángulos de la pose de enlace
    float th = a0 + a1, sh = th - (PI - k); return vec4(th - b1, (sh - b2) - (th - b1), -pit - (sh - b2), 0.);
  }
  // pierna doblada para sentarse en un asiento a 45 cm
  vec4 sentada(float esc, float az) { float l1 = distance(uHip.xy, uHip.zw), a = acos(clamp((.535 / esc - uHip.z) / l1, -.2, .9)); return vec4(a, -a + (az - .4) * .35, -(az - .4) * .35, 0.); }
  void anima(inout vec3 p, inout vec3 n) {
    gGes = floor(iAnim.x / 8.); bool sen = gGes > .5 && gGes < 1.5;
    float v = iAnim.y, fase = iAnim.x - gGes * 8., esc = iAnim.z, azar = iAnim.w, go = smoothstep(.02, .45, v), run = smoothstep(1.9, 2.8, v), idle = 1. - go, t = uMisc.z;
    float L = zancada(v, t) / esc, amp = go * min(1., .55 + v * .3), c = cos(fase), ph = fase / 6.2831853;
    float bob = (-mix(.008, .028 + .008 * v, go) - run * .012 - cos(2. * fase - mix(.35, 1.1, run)) * mix(.016, -.030, run) * go) * t;
    if (sen) bob = .535 / esc - uHip.x;
    float mb = aSk.x, w1 = aSk.y, w2 = aSk.z, w3 = aSk.w, lean = (sen ? -.05 : 0.) + go * .03 + run * .12 + (azar - .5) * .03;
    if (mb > .5 && mb < 2.5) { float s = mb < 1.5 ? 0. : .5; vec4 a = sen ? sentada(esc, fract(azar * 9. + s)) : pierna(ph + s, v, L, run, go, bob); gira(p, n, uMisc.xy, a.z * w3); gira(p, n, uHip.zw, a.y * w2); gira(p, n, uHip.xy, a.x * w1); p.x += (mb < 1.5 ? -1. : 1.) * .03 * go * t * w2; }
    else if (mb > 4.5) { vec4 a = pierna(ph, v, L, run, go, bob), b = pierna(ph + .5, v, L, run, go, bob); if (sen) a = b = sentada(esc, .4) * 1.15; float k = smoothstep(-.12 * t, .12 * t, p.x), hi = max(a.x, b.x), lo = min(a.x, b.x), z = smoothstep(.10 * t, -.10 * t, p.z), g = mix(mix(lo, mix(b.x, a.x, k), .7), mix(hi, mix(b.x, a.x, k), .6), z); gira(p, n, uHip.xy, g * w1 * .82); }
    else {
      if (mb > 2.5) { float s = mb < 3.5 ? 1. : -1., sw = -c * s * amp * mix(.30, .60, run) * (1. - .35 * uMisc.w), el = mix(.14 + azar * .1, .24, go) + max(0., sw) * .45 + run * 1.35 + uMisc.w * .2; bool dch = mb < 3.5; float fijo = 0.;
        if (sen) { sw = .42; el = .85; fijo = 1.; } if (gGes > 6.5) { sw = .12 + .10 * sin(fase * 1.7 + s); el = 1.0 + .45 * sin(fase * 2.3 + s * 1.3) * step(.35, fract(azar * 5. + s * .3)); fijo = 1.; }
        else if (gGes > 5.5) { if (dch) sw *= .3; } else if (gGes > 4.5) { if (dch) { sw = .12 + sw * .2; el = .5; } } else if (gGes > 3.5) { sw = .42; el = .75; fijo = 1.; } else if (gGes > 2.5) { if (dch) { sw = .35; el = 1.7; fijo = 1.; } } else if (gGes > 1.5) { if (dch) { sw = .5; el = 1.65; fijo = 1.; } } float ab = -s * uAbd.y, x0 = s * uAbd.x; vec2 eb = uArm.zw; { float c1 = cos(ab * w1), s1 = sin(ab * w1); mat2 k = mat2(c1, s1, -s1, c1); vec2 o = vec2(x0, uArm.x); p.xy = k * (p.xy - o) + o; n.xy = k * n.xy; float le = (uArm.x - uArm.z) / cos(ABDV); eb.x = uArm.x - le * cos(ABDV - uAbd.y); } gira(p, n, eb, el * w2); gira(p, n, uArm.xy, (sw - run * .12 + idle * (1. - fijo) * (fract(azar * 7.) - .5) * .12) * w1); w1 = 1.; }
      float yaw = c * .13 * amp * w1; mat2 m = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)); p.xz = m * p.xz; n.xz = m * n.xz; gira(p, n, uHip.xy, -lean * w1);
      if (mb < .5 && w2 > .5) { float hy = idle * sin(azar * 40.) * .5; mat2 h = mat2(cos(hy), sin(hy), -sin(hy), cos(hy)); p.xz = h * (p.xz - uHead.xz) + uHead.xz; n.xz = h * n.xz; }
    }
    p.y += bob; p.x += sin(fase) * .02 * go * t * (mb > .5 && mb < 2.5 ? 1. - w2 : 1.);
    p *= esc; float h = iPos.w, ch = cos(h), sh = sin(h); p = vec3(p.x * ch - p.z * sh, p.y, p.x * sh + p.z * ch) + iPos.xyz; n = vec3(n.x * ch - n.z * sh, n.y, n.x * sh + n.z * ch);
  }
  vec3 color24(float f) { vec3 c = floor(vec3(f / 65536., mod(f, 65536.) / 256., mod(f, 256.))) / 255.; return c * (c * (c * .305306011 + .682171111) + .012522878); }
`;
const _uni = r => ({uHip: {value: new THREE.Vector4(r.hip.x, r.hip.y, r.knee.x, r.knee.y)}, uArm: {value: new THREE.Vector4(r.sho.x, r.sho.y, r.elb.x, r.elb.y)}, uMisc: {value: new THREE.Vector4(r.ank.x, r.ank.y, r.hip.x / .93, r.old)}, uHead: {value: new THREE.Vector4(r.head.x, r.head.y, r.head.z, r.hs)}, uAbd: {value: new THREE.Vector4(r.sx, ABD - .13, r.prenda, r.melena)}, uCut: {value: new THREE.Vector4(...r.cut)}});

/** Material estándar con animación, color por zonas y detalle pintado (cara, cinturón, rayas, botones). modo: cerca | lejos | bici */
function crowdMaterial(uni, modo) {
  const m = new THREE.MeshStandardMaterial({roughness: .82, metalness: 0}), far = modo === 'lejos';
  const vary = `${far ? `uniform vec4 uArm;\n#define BRAZO_N vec2(${cos(ABD).toFixed(4)}, ${sin(ABD).toFixed(4)})\n#define BRAZO_T vec2(${sin(ABD).toFixed(4)}, ${(-cos(ABD)).toFixed(4)})\n` : ''}varying vec3 vCol, vBnd; varying float vAo; flat varying float vRnd, vSlot, vMb; uniform vec4 uHead, uAbd, uCut;${far ? ' flat varying vec3 vPiel, vTop, vBot, vPelo, vZap;' : ''}\n`;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (modo === 'bici' ? RIDE : GAIT) + vary.replace(/uniform[^;]*;/g, ''))
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal, pPos = position; anima(pPos, objectNormal);
        float s = aMat.x, rz = iAnim.w; vSlot = s; vAo = aMat.y; vBnd = position; vRnd = rz; vMb = aSk.x;
        vec3 cz = mix(vec3(.75), fract(rz * 13.) < .5 ? vec3(.02) : vec3(.16, .08, .04), step(.45, fract(rz * 5.)));
        ${far ? 'vPiel = color24(iCol.x); vTop = color24(iCol.y); vBot = color24(iCol.z); vPelo = color24(iCol.w); vZap = cz;' : ''}
        vCol = s < .5 || s > 6.5 && s < 7.5 ? color24(iCol.x) : s < 1.5 ? color24(iCol.y) : s < 2.5 ? color24(iCol.z) : s < 3.5 ? color24(iCol.w) : s < 4.5 ? cz : s < 5.5 ? .15 * vec3(fract(rz * 17.), fract(rz * 11.), fract(rz * 29.)) + color24(iCol.y) * .15
          : s < 6.5 ? vec3(.62) : s < 8.5 ? mix(vec3(.18, .07, .03), vec3(.03), step(.5, fract(rz * 19.))) : s < 9.5 ? mix(vec3(.55), .5 + .5 * cos(6.2832 * (fract(rz * 23.) + vec3(0., .33, .67))), .3 + .6 * fract(rz * 47.)) * (.03 + .42 * fract(rz * 31.)) : s < 10.5 ? vec3(.018) : s < 11.5 ? vec3(.42) : s > 12.5 ? mix(vec3(.16, .15, .14), pow(.5 + .5 * cos(6.2832 * (fract(rz * 37.) + vec3(0., .12, .25))), vec3(1.6)) * .42 + .02, step(.35, fract(rz * 61.))) : fract(rz * 43.) < .5 ? vec3(.02, .16, .12) : vec3(.62, .30, .02);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = pPos;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + vary + `float elip(vec2 p, vec2 r) { float d = length(p / r) - 1., w = fwidth(d) + .02; return 1. - smoothstep(-w, w, d); }
        float banda(float x, float a, float b) { float w = fwidth(x) + 1e-4; return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }
        // dibujo de la prenda superior: lisa, rayas marineras, franja, camisa abotonada, chaqueta abierta o estampado menudo
        vec3 prenda(vec3 c, vec3 b, float mb) {
          float y = b.y / (uHead.y / 1.565), k = fract(vRnd * 7.31), t = uAbd.z, ax = abs(b.x); bool brazo = mb > 2.5 && mb < 4.5;
          if (t > 6.5) { c *= .90 + .10 * smoothstep(.2, .5, abs(fract(y * 95.) - .5) * 2.); if (k > .75 && !brazo) c = mix(c, vec3(.55, .52, .46), banda(y, 1.22, 1.31)); }
          else if (t > 5.5) { if (!brazo && b.z < .02) { float w = .003 + .05 * smoothstep(1.20, 1.47, y); c = mix(c, k > .5 ? vec3(.62, .60, .56) : vec3(.04, .045, .06), 1. - smoothstep(w, w + .004, ax)); c = mix(c, c * .5, banda(ax, w, w + .005)); c = mix(c, c * .3 + .02, elip(vec2(b.x - .045, fract(y * 7.) / 7. - .07), vec2(.010)) * step(y, 1.22) * step(.85, y)); } }
          else if (t > 4.5) { float f = .5 + .5 * cos(y * 66.); c *= mix(.62, 1.06, pow(f, .45)); if (!brazo && b.z < 0.) c = mix(c, c * .35, banda(ax, -1., .006)); }
          else if (t < .5 || t > 3.5) { if (k > .86) { float f = fract(y * 19.), w = fwidth(y * 19.) + .02; c = mix(c, vec3(.72), smoothstep(.5 - w, .5 + w, f) * (1. - smoothstep(1. - w, 1., f))); } else if (k > .78 && !brazo) c = mix(c, vec3(.75), banda(y, 1.24, 1.29)); else if (k > .70 && !brazo && b.z < 0.) c = mix(c, c * .3 + .25, .8 * elip(vec2(b.x, y - 1.27), vec2(.055, .035))); }
          else if (t < 1.5) { if (k > .45 && !brazo && b.z < 0.) { c = mix(c, c * .62, banda(ax, .0125, .0145)); c = mix(c, c * .4 + .3, elip(vec2(b.x, fract(y * 11.) / 11. - .045), vec2(.0045))); } else if (k < .12) c = mix(c, c * .45, .5 * step(.5, fract(b.x * 16.)) + .5 * step(.5, fract(y * 16.))); }
          else if (t < 2.5) { if (!brazo && b.z < .02) { float w = .006 + .055 * smoothstep(1.02, 1.46, y); if (k > .3) c = mix(c, mix(vec3(.72), vec3(.05, .06, .08), step(.7, k)), 1. - smoothstep(w, w + .004, ax)); c = mix(c, c * .45, banda(ax, w, w + .006)); } }
          else if (k > .5) { vec2 g = vec2(b.x + b.z * .6, y) * 26., i = floor(g), r = fract(sin(vec2(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)))) * 43758.5) * .5 + .25; c = mix(c, vec3(.78, .74, .66), .85 * elip(fract(g) - r, vec2(.2))); }
          return c;
        }\n`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 pc = vCol; float ta = uHead.y / 1.565, y = vBnd.y / ta; vec3 q = (vBnd - uHead.xyz) / uHead.w;
        ${far ? `if (vSlot > 4.5 && vSlot < 5.5) pc = vCol;
        else if (dot(vec2(abs(vBnd.x) - uAbd.x, vBnd.y - uArm.x), BRAZO_N) > -.066 && dot(vec2(abs(vBnd.x) - uAbd.x, vBnd.y - uArm.x), BRAZO_T) > uCut.z) pc = vPiel; // antebrazo o brazo sin manga
        else if (vBnd.y > uCut.w && abs(vBnd.x) < .085) pc = q.y > .155 - (q.z + .09) * .5 - max(0., q.z) * uAbd.w ? vPelo : vPiel;
        else if (y < .078) pc = vZap; else if (vBnd.y > uCut.x) pc = prenda(vTop, vBnd, vMb); else if (vBnd.y > uCut.y) pc = vBot; else pc = vPiel;` : `
        if (vSlot > 6.5 && vSlot < 7.5) { // cara
          vec2 e = vec2(abs(q.x), q.y);
          if (q.z < -.045) {
            pc = mix(pc, pc * vec3(1.12, .72, .68), .35 * exp(-dot((e - vec2(.045, .072)) / vec2(.02, .018), (e - vec2(.045, .072)) / vec2(.02, .018))));
            pc = mix(pc, pc * vec3(.78, .40, .38), .8 * elip(q.xy - vec2(0., .0455), vec2(.0235, .0085))); pc = mix(pc, pc * .25, elip(q.xy - vec2(0., .0458 + abs(q.x) * .06), vec2(.021, .0012)));
            pc = mix(pc, vec3(.62, .60, .57), elip(e - vec2(.0325, .1025), vec2(.0125, .0062))); pc = mix(pc, vec3(.035, .02, .012), elip(e - vec2(.0325, .1025), vec2(.0056, .0060)));
            pc = mix(pc, vCol * .16, .9 * elip(e - vec2(.0325, .1088), vec2(.0148, .0018))); pc = mix(pc, vCol * .2, .75 * elip(e - vec2(.0325 , .1225 - abs(e.x - .03) * .16), vec2(.0165, .0028))); pc = mix(pc, pc * .35, elip(e - vec2(.0065, .0755), vec2(.0035, .0022)));
          }
        } else if (vSlot > .5 && vSlot < 1.5) pc = prenda(pc, vBnd, vMb);
        else if (vSlot > 1.5 && vSlot < 2.5) { pc *= .92 + .16 * fract(sin(dot(floor(vBnd * 170.), vec3(12.9898, 78.233, 37.719))) * 43758.5); if (vMb < 5. && ${modo === 'bici' ? 'false' : 'true'}) pc = mix(pc, vec3(.03, .02, .015), step(.985, y) * step(y, 1.012) * step(.4, fract(vRnd * 3.7))); }`}
        diffuseColor.rgb = pc * vAo;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vSlot < .5 || vSlot > 6.5 && vSlot < 7.5 ? .55 : vSlot > 2.5 && vSlot < 3.5 ? .5 : vSlot > 10.5 && vSlot < 11.5 ? .3 : vSlot > 7.5 && vSlot < 9.5 ? .38 : roughnessFactor;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (vSlot > 10.5 && vSlot < 11.5) metalnessFactor = .85;');
  };
  m.customProgramCacheKey = () => 'multitud-' + modo; return m;
}
function crowdDepth(uni, modo) {
  const m = new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking});
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, uni); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (modo === 'bici' ? RIDE : GAIT)).replace('#include <begin_vertex>', 'vec3 transformed = position, nn = normal; anima(transformed, nn);'); };
  m.customProgramCacheKey = () => 'multitud-sombra-' + (modo === 'bici' ? 'bici' : 'pie'); return m;
}

// Paletas (sRGB empaquetado en 24 bits: cabe exacto en un float)
const PAL = {
  skin: [0xe8bd9d, 0xdcab88, 0xcf9a74, 0xc48b64, 0xe6b793, 0xb67a54, 0x8a5a3c, 0x5d3a26],
  top: [0x17191e, 0x1d2430, 0x23262b, 0x14181d, 0x2a3a55, 0x1f2f4d, 0x3b4048, 0x5a5f66, 0x8c8f92, 0x6e5a42, 0x8f7350, 0xb99a72, 0xd8ccb4, 0x3b4a36, 0x55603f, 0x2f4d3f, 0x6b1f2a, 0x8e2f2c, 0xb8862f, 0x3a6f7a, 0x6d8fb8, 0x7d5a6b, 0xe9e4d8, 0x23262b],
  sport: [0xd8e02a, 0xe8541e, 0x1c1e22, 0x2f7fd0, 0xe23a6a, 0xf0f0ee, 0x27303c, 0x22b0a0],
  bottom: [0x26364d, 0x2c3e57, 0x3d5675, 0x5b7896, 0x1c2330, 0x17181b, 0x17181b, 0x23262b, 0x7a6a50, 0xa39272, 0x4a4a40, 0x565a60, 0x3a3f33],
  hair: [0x17110d, 0x241812, 0x35231a, 0x4b3222, 0x6b4a2f, 0x8f6b43, 0xb89562, 0x4a241a], gray: [0xb9b6b0, 0xd8d5cf, 0x8d8a85, 0xe8e6e1],
};
const h1 = (s, k) => { let h = Math.imul((s | 0) ^ Math.imul(k, 0x9E3779B1), 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const pick = (a, r) => a[(r * a.length) | 0];

/** Lote instanciado: geometría + búfer entrelazado de 12 floats por instancia. */
class Lot {
  constructor(scene, g, uni, max, modo) {
    const G = this.geo = new THREE.InstancedBufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    G.setAttribute('position', f(g.p, 3)); G.setAttribute('normal', f(g.n, 3)); G.setAttribute('aSk', f(g.sk, 4)); G.setAttribute('aMat', f(g.m, 2)); G.setIndex(g.i);
    this.data = new Float32Array(max * 12); this.buf = new THREE.InstancedInterleavedBuffer(this.data, 12); this.buf.setUsage(THREE.DynamicDrawUsage);
    G.setAttribute('iPos', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); G.setAttribute('iAnim', new THREE.InterleavedBufferAttribute(this.buf, 4, 4)); G.setAttribute('iCol', new THREE.InterleavedBufferAttribute(this.buf, 4, 8));
    this.max = max; this.n = 0; this.range = {start: 0, count: 0}; G.instanceCount = 0; const m = this.mesh = new THREE.Mesh(G, crowdMaterial(uni, modo)); m.customDepthMaterial = crowdDepth(uni, modo); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.visible = false; scene.add(m);
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mesh.material.dispose(); this.mesh.customDepthMaterial.dispose(); }
  flush() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { const r = this.range; r.start = 0; r.count = this.n * 12; this.buf.updateRanges.length = 0; this.buf.updateRanges.push(r); this.buf.needsUpdate = true; } }
}
/** Escribe una instancia: posición y rumbo, tres parámetros de animación, azar y cuatro colores salidos de la semilla. */
function paint(d, o, seed, x, y, z, h, a, b, c, old, run) {
  d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = h; d[o + 4] = a; d[o + 5] = b; d[o + 6] = c; d[o + 7] = h1(seed, 1);
  const s = h1(seed, 3) ** 2.5, q = h1(seed, 6) * (s > .6 && !old ? .5 : 1); 
  // (a piel oscura, pelo oscuro)
  d[o + 8] = pick(PAL.skin, s); d[o + 9] = pick(run ? PAL.sport : PAL.top, h1(seed, 4)); d[o + 10] = run ? 0x17181b : pick(PAL.bottom, h1(seed, 5)); d[o + 11] = old ? pick(PAL.gray, q) : pick(PAL.hair, q * sqrt(q));
}
let _people = null;
const people = () => _people || (_people = VARIANTS.map(buildPerson));

/** Gestos (van en la fase de 8 en 8) y el enser que acompaña a cada uno. */
export const GESTO = {andar: 0, sentado: 1, movil: 2, paraguas: 3, carrito: 4, perro: 5, bolsa: 6, charla: 7};
const ENSER = [null, null, null, 'paraguas', 'carrito', 'perro', 'bolsa', null];
/** Multitud de peatones. begin(); add(...)×N; end(). lluvia (0..1): abre los paraguas. */
export class CrowdRenderer {
  /** Nº de variantes (0-5, 11 y 14 adultos, 6-7 mayores, 8-9 niños, 10 joven, 12-13 corriendo). */
  static get variants() { return VARIANTS.length; }
  /** Zancada (m) de la variante a esa velocidad: fase += v / CrowdRenderer.stride(variant, v) · 2π · dt */
  static stride(variant, speed) { return strideLength(speed, people()[variant % VARIANTS.length].talla); }
  constructor(scene, {max = 260} = {}) {
    this.lots = people().map(p => { const u = _uni(p.rig); return [new Lot(scene, p.near, u, max, 'cerca'), new Lot(scene, p.far, u, max, 'lejos')]; }); this.enseres = new Enseres(scene); this.lluvia = 0; this.t = 0;
  }
  begin() { this.t = performance.now() / 1000; this.enseres.begin(); for (const l of this.lots) l[0].n = l[1].n = 0; }
  add(variant, seed, x, y, z, heading, phase, speed, far = false, gesto = -1) {
    const v = variant % VARIANTS.length, L = this.lots[v][far ? 1 : 0]; if (L.n >= L.max) return;
    const K = VARIANTS[v], esc = .955 + .09 * h1(seed, 2), g = gesto < 0 || (gesto > 1 && this.lluvia > .12) ? this.gesto(K, seed, speed) : gesto; if (g === 7) phase = this.t + seed % 97;
    paint(L.data, L.n++ * 12, seed, x, y, z, heading, phase % TAU + 8 * g, speed, esc, K.old, K.run); if (ENSER[g]) this.enseres.add(ENSER[g], x, y, z, heading, esc * people()[v].talla, h1(seed, 15), phase);
  }
  /** Qué hace cada cual por la calle, siempre lo mismo para la misma semilla. */
  gesto(K, seed, v) { if (K.run || v > 1.95) return 0; if (this.lluvia > .12 && h1(seed, 14) < (K.kid ? .3 : .85)) return 3; if (K.kid) return 0; const r = h1(seed, 12); return r < .09 ? (K.old ? 0 : 2) : r < .15 ? 5 : r < .185 && K.acc !== 'backpack' ? (K.old ? 6 : 4) : r < .34 && K.acc !== 'backpack' ? 6 : 0; }
  end() { for (const l of this.lots) { l[0].flush(); l[1].flush(); } this.enseres.end(); }
  dispose() { for (const l of this.lots) for (const q of l) q.dispose(); }
}

// — Otros ciclistas y patinetes: conductor + máquina en una sola malla; ruedas, bielas, pedales y piernas se mueven en el shader —
/** Sienta (o pone de pie) un esqueleto: p = {pelvis [y,z], ph inclinación del tronco | null = la que pidan los brazos, grip [x,y,z], feet [[x,y,z,cabeceo,guiñada] D, I]} */
function poseRider(sk, p) {
  const mano = (s, Q) => { const c = cos(p.wrist || .5), n = sin(p.wrist || .5); return Q.setFromRotationMatrix(_m.makeBasis(V(0, s * c, -s * n), V(0, n, c), V(1, 0, 0).multiplyScalar(1))); };
  const TR = V(...p.grip), Q = sk.Q[B.handR]; mano(1, Q); sk.Q[B.handL].copy(Q); sk.Q[B.handL].y *= -1; sk.Q[B.handL].z *= -1;
  TR.sub(V(.188 - .0155, .862 - .058, 0).sub(sk.J0[B.handR]).multiply(sk.S[B.handR]).applyQuaternion(Q)); const TL = V(-TR.x, TR.y, TR.z);
  sk.P[B.pelvis].set(0, ...p.pelvis); const l1 = sk.len(B.armR, B.foreR), l2 = sk.len(B.foreR, B.handR);
  let lo = -.05, hi = 1.2, ph = p.ph; const sh = V();
  if (ph == null) for (let i = 0; i < 12; i++) { ph = (lo + hi) / 2; ypr(_qh, 0, ph * .72, 0); spineFK(sk, ph, _qh, 0, 0); hang(sk, B.chest, B.armR); sh.copy(sk.P[B.armR]); if (sh.distanceTo(TR) > (l1 + l2) * .94) lo = ph; else hi = ph; }
  ypr(_qh, 0, ph * .72, 0); spineFK(sk, ph, _qh, 0, 0);
  hang(sk, B.chest, B.neck); ypr(sk.Q[B.neck], 0, ph * .55, 0); hang(sk, B.neck, B.head); ypr(sk.Q[B.head], 0, .04, 0);
  for (const s of SIDES) {
    const [c, a, f, h] = s > 0 ? [B.clavR, B.armR, B.foreR, B.handR] : [B.clavL, B.armL, B.foreL, B.handL]; hang(sk, B.chest, c); sk.Q[c].copy(sk.Q[B.chest]); hang(sk, B.chest, a);
    solve2(sk, a, f, l1, l2, s > 0 ? TR : TL, V(s * .5, -.6, .5), true, sk.P[h]); twistFore(sk, f, h, .5);
    const [t, k, ft, to] = s > 0 ? [B.thighR, B.shinR, B.footR, B.toeR] : [B.thighL, B.shinL, B.footL, B.toeL], q = p.feet[s > 0 ? 0 : 1]; hang(sk, B.pelvis, t);
    ypr(sk.Q[ft], q[4] || 0, q[3], 0); const e = V(s * .091, -.013, -.105).sub(sk.J0[ft]).multiply(sk.S[ft]).applyQuaternion(sk.Q[ft]);
    solve2(sk, t, k, sk.len(t, k), sk.len(k, ft), V(q[0], q[1], q[2]).sub(e), V(s * .1, .25, -1), false, sk.P[ft]); hang(sk, ft, to); sk.Q[to].copy(sk.Q[ft]);
  }
}
/** Bicis sencillas (~900 triángulos). tipo: 'mtb' | 'paseo' */
const RIDES = (() => {
  const {rear, front, bb, at, seat, su} = BIKE, R = .345, C0 = 1.75, PIT = pedalPitch(C0, 0), Q = .112;
  const pedal = c => [bb.y + .172 * cos(c), bb.z - .172 * sin(c)], [py, pz] = pedal(C0), pie = [[Q, py, pz, PIT], [-Q, py, pz, PIT]];
  const wheel = (put, c, part, r = R, w = .021, sp = 9) => { const T = xf(0, c.y, c.z), pr = [[w * .55, r - w * 1.9], [w, r - w], [w * .55, r - w * .12], [0, r], [-w * .55, r - w * .12], [-w, r - w], [-w * .55, r - w * 1.9]];
    put(lathe(pr.slice().reverse(), 22), SL.dark, part, T); put(lathe([[-.010, r - w * 1.5], [-.010, r - w * 1.5 - .02], [.010, r - w * 1.5 - .02], [.010, r - w * 1.5]].map(([x, y]) => [x, y]).reverse(), 22), SL.metal, part, T); put(cylX(-.035, .035, .022, 7), SL.metal, part, T);
    for (let i = 0; i < sp; i++) { const a = i / sp * TAU, s = i % 2 ? .025 : -.025; put(rod(V(s, .018 * cos(a), .018 * sin(a)), V(0, (r - w * 2) * cos(a + .2), (r - w * 2) * sin(a + .2)), .0016, .0016, 3, false), SL.metal, part, T); } };
  const comun = (put, st, low) => {
    wheel(put, front, 3); wheel(put, rear, 4);
    const top = at(.50), ds = at(.38), tt = low ? seat(.27) : seat(.50), j1 = seat(st - .05), tub = (a, b, r, r2) => put(rod(a, b, r, r2, 7, false), SL.frame);
    tub(bb, ds, .021, .021); tub(tt, low ? at(.42) : top.clone().addScaledVector(su, -.02), low ? .019 : .017); tub(bb, seat(low ? .50 : .56), .0165); tub(at(.345), at(.53), .0215, .0215); put(rod(seat(.45), j1, .0135, .0135, 6), SL.metal);
    for (const s of SIDES) { const hub = rear.clone().setX(s * .06); tub(V(s * .02, bb.y, bb.z + .03), hub, .010); tub(seat(low ? .46 : .52).setX(s * .015), hub, .0085); put(sweep([V(s * .04, at(.36).y, at(.36).z), at(.27).setX(s * .055), front.clone().setX(s * .055)], .0125, 6), SL.frame); }
    put(rod(at(.33).setX(-.05), at(.33).setX(.05), .014, .014, 6), SL.frame);
    const F = new Field(); F.ell(seat(st).add(V(0, .01, .05)), V(low ? .10 : .075, .035, .10), new THREE.Quaternion(), .03); F.ell(seat(st).add(V(0, .008, -.06)), V(.028, .022, .12), new THREE.Quaternion(), .05); put(meshField(F, .018, 110, {maxLen: .1}), SL.dark);
    // bielas, plato y pedales (centrados en el eje: el shader los gira)
    const T = xf(0, bb.y, bb.z); put(lathe([[.046, 0], [.046, .088], [.052, .088], [.052, 0]], 18), SL.dark, 5, T); put(rod(V(.075, 0, 0), V(.085, .172, 0), .013, .010, 5), SL.metal, 5, T); put(rod(V(-.075, 0, 0), V(-.085, -.172, 0), .013, .010, 5), SL.metal, 5, T);
    for (const s of SIDES) put(bevelBox(.085, .02, .075, .004), SL.dark, s > 0 ? 6 : 7, xf(s * .125, bb.y, bb.z));
    put(sweep([V(.049, bb.y + .088, bb.z), V(.049, rear.y + .035, rear.z)], [.003, .005], 4, {cap: false}), SL.dark); put(sweep([V(.049, bb.y - .088, bb.z), V(.049, rear.y - .035, rear.z)], [.003, .005], 4, {cap: false}), SL.dark); put(cylX(.044, .054, .036, 9), SL.metal, 4, xf(0, rear.y, rear.z));
  };
  const barra = (put, y0, G, sweepZ) => { const h = at(y0); put(rod(at(.52), h, .0145, .0145, 6), SL.dark); put(sweep(curve([V(-G.x, G.y, G.z), V(-G.x * .45, G.y - .005, G.z - sweepZ), V(0, h.y, h.z - .03), V(G.x * .45, G.y - .005, G.z - sweepZ), V(G.x, G.y, G.z)], 10), .0115, 6), SL.metal);
    for (const s of SIDES) { put(rod(V(s * (G.x - .06), G.y, G.z), V(s * (G.x + .06), G.y, G.z), .0165, .0165, 7), SL.dark); put(rod(V(s * (G.x - .09), G.y - .01, G.z - .02), V(s * (G.x + .02), G.y - .025, G.z - .055), .006, .005, 4), SL.dark); } };
  return [
    {peso: .45, uni: [bb.y, bb.z, .172, PIT], sc: MAN, top: 'long', bottom: 'leggings', hair: 'short', acc: 'helmet', cube: 1, pose: sk => poseRider(sk, {pelvis: [seat(.70).y + .115, seat(.70).z - .02], grip: [.27, at(.655).y + .02, at(.655).z - .075], wrist: .75, feet: pie}),
      extra: put => { comun(put, .70, false); barra(put, .64, V(.27, at(.655).y + .005, at(.655).z - .075), .03); }},
    {peso: .75, uni: [bb.y, bb.z, .172, PIT], sc: WOMAN, f: 1, top: 'jacket', bottom: 'jeans', hair: 'long', pose: sk => poseRider(sk, {pelvis: [seat(.62).y + .112, seat(.62).z - .015], grip: [.25, at(.80).y, at(.80).z + .10], wrist: .6, feet: pie}),
      extra: put => { comun(put, .62, true); barra(put, .76, V(.25, at(.80).y - .012, at(.80).z + .10), .10);
        const z = -.485, y = .815; for (const [w, h, d, x, yy, zz] of [[.34, .19, .01, 0, 0, -.12], [.34, .19, .01, 0, 0, .12], [.01, .19, .24, .165, 0, 0], [.01, .19, .24, -.165, 0, 0], [.33, .01, .24, 0, -.09, 0]]) put(bevelBox(w, h, d, .002), SL.leather, 0, xf(x, y + yy, z + zz)); for (const q of SIDES) put(rod(V(q * .09, y - .09, z - .03), front.clone().setX(q * .062), .005, .005, 4), SL.metal);
        const g = (c, a0, a1) => { const P = []; for (let i = 0; i <= 9; i++) { const a = lerp(a0, a1, i / 9); P.push(V(0, c.y + .368 * sin(a), c.z + .368 * cos(a))); } put(sweep(P, [.027, .004], 5, {frame: (t, i) => P[i].clone().sub(c)}), SL.frame); }; g(rear, -.25, 2.5); g(front, .1, 2.2); put(bevelBox(.13, .015, .34, .005), SL.dark, 0, xf(0, rear.y + .395, rear.z + .02)); }},
    {peso: 1, uni: [0, 0, 0, 0], fixed: 1, sc: TEEN, top: 'jacket', bottom: 'jeans', hair: 'short', acc: 'backpack', pose: sk => poseRider(sk, {pelvis: [1.075, .03], ph: .06, grip: [.20, 1.085, -.245], wrist: .3, feet: [[.055, .205, .06, .0, .35], [-.045, .205, -.22, 0, -.12]]}),
      extra: put => { const f = V(0, .125, -.46), r = V(0, .125, .42); wheel(put, f, 3, .125, .026, 5); wheel(put, r, 4, .125, .026, 5);
        put(bevelBox(.155, .055, .60, .012), SL.dark, 0, xf(0, .162, .06)); put(bevelBox(.14, .004, .54, .001), SL.dark, 0, xf(0, .1905, .05)); put(sweep([V(0, .175, -.22), V(0, .19, -.30), V(0, .27, -.40)], [.045, .028], 6), SL.dark); put(rod(V(0, .24, -.425), V(0, 1.05, -.262), .023, .019, 8), SL.dark); put(rod(V(0, .24, -.425), V(0, .33, -.407), .029, .029, 8), SL.frame);
        put(rod(V(-.24, 1.07, -.25), V(.24, 1.07, -.25), .0125, .0125, 7), SL.dark); for (const s of SIDES) { put(rod(V(s * .15, 1.07, -.25), V(s * .245, 1.07, -.25), .0165, .0165, 7), SL.dark); put(rod(V(s * .045, .27, -.42), V(s * .045, .125, -.46), .011, .011, 5), SL.dark); put(rod(V(s * .045, .17, .33), V(s * .045, .125, .42), .012, .012, 5), SL.dark); }
        for (const [c, a, b] of [[r, .1, 1.9], [f, 1.0, 2.5]]) { const P = []; for (let i = 0; i <= 6; i++) { const t = lerp(a, b, i / 6); P.push(V(0, c.y + .143 * sin(t), c.z + .143 * cos(t))); } put(sweep(P, [.032, .003], 5, {frame: (t, i) => P[i].clone().sub(c)}), SL.dark); } }},
  ];
})();
const RIDE = /* glsl */`
  attribute vec4 aSk; attribute vec2 aMat; attribute vec4 iPos, iAnim, iCol; // iAnim: biela, inclinación, rueda, azar
  uniform vec4 uHip, uMisc, uBici, uEjes; // uBici: y,z del pedalier · biela · cabeceo del pie en la pose de enlace | uEjes: y,z rueda delantera · y,z trasera
  void gira(inout vec3 p, inout vec3 n, vec2 piv, float a) { float c = cos(a), s = sin(a); mat2 m = mat2(c, s, -s, c); p.yz = m * (p.yz - piv) + piv; n.yz = m * n.yz; }
  float cabeceo(float c) { return .22 + .17 * cos(c - 4.0143); }
  void anima(inout vec3 p, inout vec3 n) {
    float mb = aSk.x, cr = iAnim.x;
    if (mb > .5 && mb < 2.5) { // piernas: el pie sigue al pedal
      float c0 = 1.75, c = mb < 1.5 ? cr : cr + PI, dp = cabeceo(c) - uBici.w; vec2 ank = uMisc.xy, ped0 = uBici.xy + uBici.z * vec2(cos(c0), -sin(c0)), ped = uBici.xy + uBici.z * vec2(cos(c), -sin(c)), r = ank - ped0;
      float a = -dp, l1 = distance(uHip.xy, uHip.zw), l2 = distance(uHip.zw, ank); vec2 D = ped + vec2(r.x * cos(a) - r.y * sin(a), r.x * sin(a) + r.y * cos(a)) - uHip.xy; float l = min(length(D), (l1 + l2) * .9985);
      float a0 = atan(-D.y, -D.x), a1 = acos(clamp((l1 * l1 + l * l - l2 * l2) / (2. * l1 * l), -1., 1.)), k = acos(clamp((l1 * l1 + l2 * l2 - l * l) / (2. * l1 * l2), -1., 1.));
      float b1 = atan(-(uHip.w - uHip.y), -(uHip.z - uHip.x)), b2 = atan(-(ank.y - uHip.w), -(ank.x - uHip.z)), th = a0 + a1 - b1, sh = a0 + a1 - (PI - k) - b2;
      gira(p, n, uMisc.xy, (a - sh) * aSk.w); gira(p, n, uHip.zw, (sh - th) * aSk.z); gira(p, n, uHip.xy, th * aSk.y);
    } else if (mb > 2.5 && mb < 3.5) gira(p, n, uEjes.xy, -iAnim.z); else if (mb > 3.5 && mb < 4.5) gira(p, n, uEjes.zw, -iAnim.z);
    else if (mb > 4.5 && mb < 5.5) gira(p, n, uBici.xy, -cr); else if (mb > 5.5) { float c = mb < 6.5 ? cr : cr + PI, y = cabeceo(c); gira(p, n, uBici.xy, -y); p.yz += uBici.z * vec2(cos(c), -sin(c)); }
    if (aMat.x > 11.5 && fract(iAnim.w * 57.) > .3) p = vec3(0., .9, .1); // solo algunos llevan cajón de reparto
    float cl = cos(-iAnim.y), sl = sin(-iAnim.y); mat2 g = mat2(cl, sl, -sl, cl); p.xy = g * p.xy; n.xy = g * n.xy;
    float ch = cos(iPos.w), h = sin(iPos.w); p = vec3(p.x * ch - p.z * h, p.y, p.x * h + p.z * ch) + iPos.xyz; n = vec3(n.x * ch - n.z * h, n.y, n.x * h + n.z * ch);
  }
  vec3 color24(float f) { vec3 c = floor(vec3(f / 65536., mod(f, 65536.) / 256., mod(f, 256.))) / 255.; return c * (c * (c * .305306011 + .682171111) + .012522878); }
`;
let _riders = null;
const riders = () => _riders || (_riders = RIDES.map(r => {
  const v = {...r, extra: null}, p = buildPerson(v), G = p.near;
  const put = (m, slot, part = 0, M = null) => { const b0 = G.p.length / 3, a = V(), n = new THREE.Matrix3(); if (M) n.getNormalMatrix(M); for (let i = 0; i < m.P.length; i += 3) { a.set(m.P[i], m.P[i + 1], m.P[i + 2]); if (M) a.applyMatrix4(M); G.p.push(a.x, a.y, a.z); a.set(m.N[i], m.N[i + 1], m.N[i + 2]); if (M) a.applyMatrix3(n).normalize(); G.n.push(a.x, a.y, a.z); G.sk.push(part, 0, 0, 0); G.m.push(slot, 1); } for (const t of m.T) G.i.push(b0 + t); };
  if (r.cube) put(bevelBox(.36, .36, .33, .018), SL.cube, 0, new THREE.Matrix4().compose(p.sk.pt(B.chest, 0, 1.20, .312), p.sk.Q[B.chest], V(1, 1, 1)));
  r.extra(put); const e = r.fixed ? [.125, -.46, .125, .42] : [BIKE.front.y, BIKE.front.z, BIKE.rear.y, BIKE.rear.z];
  return {...p, peso: r.peso, uni: {..._uni(p.rig), uBici: {value: new THREE.Vector4(...r.uni)}, uEjes: {value: new THREE.Vector4(...e)}}, k: r.fixed ? .345 / .125 : 1};
}));

/** Otros ciclistas y patinetes (3 tipos según la semilla: híbrida con casco —a veces reparto—, bici de paseo, patinete). begin(); add(...)×N; end(). */
export class CyclistCrowd {
  constructor(scene, {max = 24} = {}) { this.types = riders(); this.lots = this.types.map(t => new Lot(scene, t.near, t.uni, max, 'bici')); }
  begin() { for (const l of this.lots) l.n = 0; }
  /** lean (rad, + derecha), crank y wheel en rad (rueda de .345 m; el patinete lo convierte solo). */
  add(seed, x, y, z, heading, lean, crank, wheel) {
    const r = h1(seed, 9), t = r < this.types[0].peso ? 0 : r < this.types[1].peso ? 1 : 2, L = this.lots[t]; if (L.n >= L.max) return;
    paint(L.data, L.n++ * 12, seed, x, y, z, heading, crank % TAU, lean, (wheel * this.types[t].k) % TAU, false);
  }
  end() { for (const l of this.lots) l.flush(); }
  dispose() { for (const l of this.lots) l.dispose(); }
}

export const _dev = {FP, HOOD, Skel, Sculpt, Field, Geo, Rig, meshField, polygonize, decimate, buildHero, poseRide, heroMaterial, BIKE, B, BIND_RIDE, sweep, lathe, buildBike, rockAngle, heroAtlas, poseWalk, people};
