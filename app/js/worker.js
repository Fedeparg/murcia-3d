// Constructor de geometría en segundo plano: convierte los datos cartográficos de una tesela de 250 m en mallas.
import earcut from '../vendor/earcut.js';
import { loadPack, undelta16 } from './pack.js';
import { Terrain } from './terrain.js'; import { remata } from './lod.js';
import { BMesh, buildBuildings, ramo } from './edificios.js';
import { buildCercas } from './cercas.js';

const X0 = -5000, Y0 = -7500, TS = 250;
let ter = null, OX = 0, OY = 0; // OX,OY: origen local de la malla (evita temblor por precisión)
const regs = new Map(), blks = new Map();
const cached = (m, k, f, max) => { let v = m.get(k); if (!v) { v = f(); m.set(k, v); if (m.size > max) m.delete(m.keys().next().value); } else { m.delete(k); m.set(k, v); } return v; };

// ---------- acumulador de vértices (crece por duplicación)
class Mesh {
  constructor(attrs, cap = 4096) { this.def = attrs; this.n = 0; this.ni = 0; this.cap = cap; this.a = {}; for (const k in attrs) this.a[k] = new attrs[k][0](cap * attrs[k][1]); this.idx = new Uint32Array(cap * 2); }
  need(v, i) {
    if (this.n + v > this.cap) { while (this.n + v > this.cap) this.cap *= 2; for (const k in this.def) { const o = this.a[k], b = new this.def[k][0](this.cap * this.def[k][1]); b.set(o); this.a[k] = b; } }
    if (this.ni + i > this.idx.length) { const b = new Uint32Array(Math.max(this.idx.length * 2, this.ni + i)); b.set(this.idx); this.idx = b; }
  }
  out(tr) { const r = { n: this.n, ni: this.ni }; for (const k in this.def) { r[k] = this.a[k].slice(0, this.n * this.def[k][1]); tr.push(r[k].buffer); } r.idx = this.idx.slice(0, this.ni); tr.push(r.idx.buffer); return r; }
}

// ---------- recorte de un polígono convexo contra la malla del terreno
const P = Array.from({ length: 8 }, () => new Float64Array(64)); const cnt = new Int32Array(8);
function half(s, d, ax, val, sg) { // conserva sg*(coord-val)>=0 ; ax 0:x 1:y 2:(x-y)
  const S = P[s], D = P[d], n = cnt[s]; let m = 0;
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1, ax_ = S[2 * i], ay = S[2 * i + 1], bx = S[2 * j], by = S[2 * j + 1];
    const a = sg * ((ax === 0 ? ax_ : ax === 1 ? ay : ax_ - ay) - val), b = sg * ((ax === 0 ? bx : ax === 1 ? by : bx - by) - val);
    if (a >= 0) { D[2 * m] = ax_; D[2 * m + 1] = ay; m++; }
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); D[2 * m] = ax === 0 ? val : ax_ + (bx - ax_) * t; D[2 * m + 1] = ax === 1 ? val : ay + (by - ay) * t; if (ax === 2) D[2 * m] = D[2 * m + 1] + val; m++; }
  }
  cnt[d] = m; return m;
}
/** ancho y largo (m) de cada símbolo pintado; el orden es el de la textura uMarc de materials.js */
const SIMB = [[1, 5], [1.4, 5], [1.4, 5], [1.5, 5], [1.5, 5], [1.5, 3.4], [2.1, 1.9], [.95, 1.7], [2.2, 1.7], [2.1, 1.7], [2.2, 1.7], [1.7, 2.9], [1.5, 1.5], [1, 1.7], [.42, .75], [.6, .6]];
/** emite trozos contenidos cada uno en un triángulo del terreno. El polígono de entrada está en P[0]. */
function gridClip(emit, llano = false) {
  const s = 5, S = P[0], n = cnt[0]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < n; i++) { const x = S[2 * i], y = S[2 * i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const j0 = Math.floor((y0 - Y0) / s + 1e-6), j1 = Math.ceil((y1 - Y0) / s - 1e-6);
  for (let j = j0; j < j1; j++) {
    let a = 0; const yl = Y0 + j * s;
    if (y0 < yl - 1e-9) { if (half(a, 1, 1, yl, 1) < 3) continue; a = 1; }
    if (y1 > yl + s + 1e-9) { if (half(a, 2, 1, yl + s, -1) < 3) continue; a = 2; }
    const A = P[a]; let u0 = 1e9, u1 = -1e9; for (let i = 0; i < cnt[a]; i++) { const x = A[2 * i]; if (x < u0) u0 = x; if (x > u1) u1 = x; }
    const i0 = Math.floor((u0 - X0) / s + 1e-6), i1 = Math.ceil((u1 - X0) / s - 1e-6);
    for (let i = i0; i < i1; i++) {
      let b = a; const xl = X0 + i * s;
      if (u0 < xl - 1e-9) { if (half(b, 3, 0, xl, 1) < 3) continue; b = 3; }
      if (u1 > xl + s + 1e-9) { if (half(b, 4, 0, xl + s, -1) < 3) continue; b = 4; }
      const k = j * ter.nx + i, h = ter.h;
      if (i < 0 || j < 0 || i >= ter.nx - 1 || j >= ter.ny - 1) { emit(b); continue; }
      if (!llano && ter.fino(i, j)) { // casilla partida a 2,5 m
        const N = ter.n9, d = Math.abs(N[0] + N[4] - N[1] - N[3]) > .008 | (Math.abs(N[1] + N[5] - N[2] - N[4]) > .008) << 1 | (Math.abs(N[3] + N[7] - N[4] - N[6]) > .008) << 2 | (Math.abs(N[4] + N[8] - N[5] - N[7]) > .008) << 3, m = s / 2;
        for (let p = 0; p < 2; p++) { if (half(b, 5, 0, xl + m, p ? 1 : -1) < 3) continue; for (let q = 0; q < 2; q++) { if (half(5, 6, 1, yl + m, q ? 1 : -1) < 3) continue; if (!(d >> (q * 2 + p) & 1)) { emit(6); continue; } const dv = xl + p * m - yl - q * m; if (half(6, 7, 2, dv, 1) > 2) emit(7); if (half(6, 7, 2, dv, -1) > 2) emit(7); } }
        continue;
      }
      if (Math.abs(h[k] + h[k + ter.nx + 1] - h[k + 1] - h[k + ter.nx]) < .012) { emit(b); continue; }
      const dv = xl - yl; if (half(b, 5, 2, dv, 1) > 2) emit(5); if (half(b, 6, 2, dv, -1) > 2) emit(6);
    }
  }
}
const RAISE = new Float32Array(256); for (const c of [1, 2, 3, 4, 13, 15]) RAISE[c] = .13; RAISE[9] = -.35; RAISE[18] = -.18; RAISE[10] = .02;
const nv = [0, 0, 0];

function region(rx, ry) {
  return cached(regs, rx + '_' + ry, async () => {
    const [g, calle] = await Promise.all([loadPack(`../data/g/${rx}_${ry}.bin`), loadPack(`../data/s/${rx}_${ry}.bin`)]), q = 1 / 64, { ox, oy } = g.meta, abs = (a, o) => { const r = new Float32Array(a.length); for (let i = 0; i < a.length; i++) r[i] = o + a[i] * q; return r; }; { const m = g.meta; Object.assign(g, calle, { meta: m, txt: calle.meta.txt }); } // la capa de calle (24_street.py) manda en marcas, objetos y coches
    g.X = abs(undelta16(g.x), ox); g.Y = abs(undelta16(g.y), oy); g.LX = abs(undelta16(g.lx), ox); g.LY = abs(undelta16(g.ly), oy);
    g.VX = abs(undelta16(g.vx), ox); g.VY = abs(undelta16(g.vy), oy); g.tx = undelta16(g.tx).map(v => v * 16); g.ty = g.ty.map(v => v * 16); // cercas; árboles (vienen a 1/4 m)
    // rangos por tesela
    g.polys = Array.from({ length: 16 }, () => []); for (let i = 0, r = 0, v = 0; i < g.pt.length; i++) { const r0 = r, v0 = v; for (let k = 0; k < g.pn[i]; k++) v += g.rl[r++]; g.polys[g.pt[i]].push([g.pc[i], r0, r, v0]); } if (g.pg?.length) { const s = new Set(g.pg); let i = 0; const n = new Uint32Array(16); for (; i < g.pt.length; i++) { const P = g.polys[g.pt[i]][n[g.pt[i]]++]; if (s.has(i) && P[0] === 3) P[0] = 26; } } // carril bici de asfalto gris
    g.lines = Array.from({ length: 16 }, () => []); for (let i = 0, v = 0; i < g.lt.length; i++) { g.lines[g.lt[i]].push([g.lk[i], v, g.ln[i]]); v += g.ln[i]; }
    return g;
  }, 9);
}
function block(ix, iy) {
  return cached(blks, ix + '_' + iy, async () => {
    const b = await loadPack(`../data/b/${ix}_${iy}.bin`), { ox, oy, n, q } = b.meta, x = undelta16(b.x), y = undelta16(b.y), base = undelta16(b.base);
    b.X = new Float32Array(x.length); b.Y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) { b.X[i] = ox + x[i] / q; b.Y[i] = oy + y[i] / q; }
    const rx = undelta16(b.rx), ry = undelta16(b.ry); b.RX = Float32Array.from(rx, v => ox + v / q); b.RY = Float32Array.from(ry, v => oy + v / q); b.rv = new Uint32Array(n + 1); for (let i = 0; i < n; i++) b.rv[i + 1] = b.rv[i] + b.rn[i]; b.B = new Float32Array(n); b.T = new Float32Array(n); b.v0 = new Uint32Array(n + 1); b.r0 = new Uint32Array(n + 1); b.tiles = new Map();
    // la tesela no puede salirse de este fichero: 20_buildings.py reparte por centroide y aquí se usa la media de los vértices; si no, los de la frontera no los dibujaría nadie
    for (let i = 0, r = 0, v = 0; i < n; i++) {
      b.B[i] = base[i] / 50; b.T[i] = b.B[i] + b.top[i] / 50; b.v0[i] = v; b.r0[i] = r; let cx = 0, cy = 0; const m = b.rl[r]; for (let k = 0; k < m; k++) { cx += b.X[v + k]; cy += b.Y[v + k]; }
      const enB = (v, b0) => Math.max(b0 * 10, Math.min(b0 * 10 + 9, Math.floor(v / TS))), tx = enB(cx / m - X0, ix), ty = enB(cy / m - Y0, iy), key = ty * 40 + tx; let l = b.tiles.get(key); if (!l) b.tiles.set(key, l = []); l.push(i);
      for (let k = 0; k < b.nr[i]; k++) v += b.rl[r++];
      b.v0[i + 1] = v; b.r0[i + 1] = r;
    }
    return b;
  }, 6);
}

// ======================= SUELO =======================
function buildGround(g, t, x0, y0, tr) {
  const M = new Mesh({ pos: [Float32Array, 3], nor: [Int8Array, 4], cls: [Uint8Array, 4] }, 16384), K = new Mesh({ pos: [Float32Array, 3], nor: [Int8Array, 4], uv: [Float32Array, 2] }, 4096);
  const ras = new Uint8Array(500 * 500).fill(5), x1 = x0 + TS, y1 = y0 + TS;
  let cls = 0, lift = 0, tgt = M, kind = 0, ux = 0, uy = 0, vx = 0, vy = 0, sx = 0, sy = 0; // (sx,sy): eje lateral, sólo en símbolos pintados
  const vert = (x, y, h, nx, ny, nz, c, e) => { const n = M.n++; const p = M.a.pos, q = M.a.nor, k = M.a.cls; p[3 * n] = x - OX; p[3 * n + 1] = h; p[3 * n + 2] = OY - y; q[4 * n] = nx * 127; q[4 * n + 1] = ny * 127; q[4 * n + 2] = nz * 127; k[4 * n] = c; k[4 * n + 1] = e; return n; };
  const emit = b => {
    const A = P[b], n = cnt[b]; let ar = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; ar += A[2 * i] * A[2 * j + 1] - A[2 * j] * A[2 * i + 1]; } if (ar < 2e-4) return;
    tgt.need(n, (n - 2) * 3); const s = tgt.n;
    for (let i = 0; i < n; i++) {
      const x = A[2 * i], y = A[2 * i + 1], h = rio ? nivel(x, y) : ter.at(x, y) + lift; if (rio) { nv[0] = nv[2] = 0; nv[1] = 1; } else ter.normal(x, y, nv);
      if (tgt === M) vert(x, y, h, nv[0], nv[1], nv[2], cls, 0);
      else { const k = K.n++, p = K.a.pos, q = K.a.nor, u = K.a.uv; p[3 * k] = x - OX; p[3 * k + 1] = h; p[3 * k + 2] = OY - y; q[4 * k] = nv[0] * 127; q[4 * k + 1] = nv[1] * 127; q[4 * k + 2] = nv[2] * 127; u[2 * k] = kind + (x - ux) * sx + (y - uy) * sy; u[2 * k + 1] = (x - ux) * vx + (y - uy) * vy; }
    }
    for (let i = 2; i < n; i++) { tgt.idx[tgt.ni++] = s; tgt.idx[tgt.ni++] = s + i - 1; tgt.idx[tgt.ni++] = s + i; }
  };
  const fillTri = (ax, ay, bx, by, cx, cy, c) => { // ráster de clases a 0,5 m para la física
    const lo = Math.max(0, Math.ceil((Math.min(ay, by, cy) - y0) * 2 - .5)), hi = Math.min(499, Math.floor((Math.max(ay, by, cy) - y0) * 2 - .5));
    for (let j = lo; j <= hi; j++) {
      const y = y0 + (j + .5) / 2; let u = 1e9, v = -1e9;
      const e = (px, py, qx, qy) => { if ((py <= y && qy > y) || (qy <= y && py > y)) { const x = px + (qx - px) * (y - py) / (qy - py); if (x < u) u = x; if (x > v) v = x; } };
      e(ax, ay, bx, by); e(bx, by, cx, cy); e(cx, cy, ax, ay);
      const a = Math.max(0, Math.ceil((u - x0) * 2 - .5)), b = Math.min(499, Math.floor((v - x0) * 2 - .5)); for (let i = a; i <= b; i++) ras[j * 500 + i] = c;
    }
  };
  const onB = (x, y) => (Math.abs(x - x0) < .02 ? 1 : 0) | (Math.abs(x - x1) < .02 ? 2 : 0) | (Math.abs(y - y0) < .02 ? 4 : 0) | (Math.abs(y - y1) < .02 ? 8 : 0);
  // lámina de los ríos (clase 25 en los datos → 9 aquí): cota propia, plana de orilla a orilla (pipeline/13_cauces.py), en malla de 25 m
  let rio = false; const nivel = (x, y) => {
    const u = Math.min(39.999, Math.max(0, (x - g.meta.ox) / 25)), v = Math.min(39.999, Math.max(0, (y - g.meta.oy) / 25)), i = u | 0, j = v | 0; let s = 0, w = 0;
    for (let k = 0; k < 4; k++) { const z = g.rio[(j + (k >> 1)) * 41 + i + (k & 1)], p = (k & 1 ? u - i : 1 - u + i) * (k >> 1 ? v - j : 1 - v + j) + 1e-6; if (z) { s += z * p; w += p; } } return w ? s / w / 100 : ter.at(x, y);
  };
  /** orilla de río: del agua al terreno, con talud de tierra o muro según lo alto que quede */
  const orilla = (ax, ay, bx, by) => {
    const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / 2.5)); if (L < .03) return; const nx = (by - ay) / L, nz = (bx - ax) / L; M.need(n * 2 + 2, n * 6); let p0 = -1, p1 = -1, alto = 0;
    for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n; alto = Math.max(alto, ter.at(x, y) + .13 - nivel(x, y)); } const muro = alto > .9 ? 2 : 0, cl = muro ? 1 : 5; // muro de encauzamiento o ribazo de tierra
    for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n, a = nivel(x, y), h = Math.max(a + .02, ter.at(x, y) + .13), q0 = vert(x, y, a - .4, nx, .3, nz, cl, muro), q1 = vert(x, y, h, nx, .3, nz, cl, muro); if (i) { M.idx[M.ni++] = p0; M.idx[M.ni++] = q0; M.idx[M.ni++] = q1; M.idx[M.ni++] = p0; M.idx[M.ni++] = q1; M.idx[M.ni++] = p1; } p0 = q0; p1 = q1; }
  };
  // pared vertical (bordillo, orilla o faldón) siguiendo el terreno, de h+a a h+b
  const wall = (ax, ay, bx, by, a, b, c, e) => {
    const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / 2.5)); if (L < .03) return; const nx = (by - ay) / L, nz = (bx - ax) / L; M.need(n * 2 + 2, n * 6); let p0 = -1, p1 = -1;
    for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n, h = ter.at(x, y), q0 = vert(x, y, h + a, nx, 0, nz, c, e), q1 = vert(x, y, h + b, nx, 0, nz, c, e); if (i) { M.idx[M.ni++] = p0; M.idx[M.ni++] = q0; M.idx[M.ni++] = q1; M.idx[M.ni++] = p0; M.idx[M.ni++] = q1; M.idx[M.ni++] = p1; } p0 = q0; p1 = q1; }
  };
  for (const [c_, r0, r1, v0] of g.polys[t]) {
    const c = c_ === 25 ? 9 : c_ === 26 ? 3 : c_; rio = c_ === 25 && !!g.rio;
    const co = [], ho = []; let v = v0; for (let r = r0; r < r1; r++) { if (r > r0) ho.push(co.length / 2); for (let k = 0; k < g.rl[r]; k++, v++) co.push(g.X[v] - x0, g.Y[v] - y0); }
    const T = earcut(co, ho); cls = c_ === 26 ? 26 : c; lift = RAISE[c]; tgt = M;
    for (let i = 0; i < T.length; i += 3) {
      let a = T[i], b = T[i + 1], d = T[i + 2]; const Q = P[0]; let ax = co[2 * a] + x0, ay = co[2 * a + 1] + y0, bx = co[2 * b] + x0, by = co[2 * b + 1] + y0, dx = co[2 * d] + x0, dy = co[2 * d + 1] + y0;
      if ((bx - ax) * (dy - ay) - (by - ay) * (dx - ax) < 0) { [bx, by, dx, dy] = [dx, dy, bx, by]; }
      fillTri(ax, ay, bx, by, dx, dy, c); if (c === 255) continue;
      Q[0] = ax; Q[1] = ay; Q[2] = bx; Q[3] = by; Q[4] = dx; Q[5] = dy; cnt[0] = 3; gridClip(emit, rio);
    }
    const raised = lift > .1, water = c === 9 || c === 18; v = v0;
    for (let r = r0; r < r1; r++) {
      const n = g.rl[r]; let sa = 0; for (let k = 0; k < n; k++) { const i = v + k, j = v + (k + 1) % n; sa += g.X[i] * g.Y[j] - g.X[j] * g.Y[i]; } const fwd = (sa > 0) === (r === r0);
      for (let k = 0; k < n; k++) {
        let i = v + k, j = v + (k + 1) % n; if (!fwd) [i, j] = [j, i]; const ax = g.X[i], ay = g.Y[i], bx = g.X[j], by = g.Y[j];
        if (onB(ax, ay) & onB(bx, by)) { if (c !== 255 && !rio) wall(ax, ay, bx, by, -2.5, lift, c === 0 ? 0 : 5, 0); continue; }
        if (raised) {
          wall(ax, ay, bx, by, -.06, lift, 1, 1);
          if (c === 1) { // piedra de bordillo: banda superior de 16 cm
            const L = Math.hypot(bx - ax, by - ay); if (L > .25) { const nx = -(by - ay) / L * .16, ny = (bx - ax) / L * .16; const Q = P[0]; Q[0] = ax; Q[1] = ay; Q[2] = bx; Q[3] = by; Q[4] = bx + nx; Q[5] = by + ny; Q[6] = ax + nx; Q[7] = ay + ny; cnt[0] = 4; tgt = K; kind = 20; lift = .137; gridClip(emit); tgt = M; lift = RAISE[c]; }
          }
        } else if (rio) orilla(bx, by, ax, ay); else if (water) wall(bx, by, ax, ay, lift - .1, .13, 1, 2);
      }
      v += n;
    }
  }
  rio = false;
  // --- marcas viales: cada tramo como cuadriláteros convexos recortados
  tgt = K; lift = .016;
  const quad = (ax, ay, bx, by, w, k) => { const L = Math.hypot(bx - ax, by - ay); if (L < .02) return; const nx = -(by - ay) / L * w / 2, ny = (bx - ax) / L * w / 2, Q = P[0]; kind = k; ux = ax; uy = ay; vx = (bx - ax) / L; vy = (by - ay) / L; Q[0] = ax - nx; Q[1] = ay - ny; Q[2] = bx - nx; Q[3] = by - ny; Q[4] = bx + nx; Q[5] = by + ny; Q[6] = ax + nx; Q[7] = ay + ny; cnt[0] = 4; gridClip(emit); };
  // [trazo, vano, ancho] según la Norma 8.2-IC; el tipo de línea viene de pipeline/24_street.py
  const DASH = { 17: [1, 1, .3], 2: [2, 5.5, .11], 3: [1, 2, .1], 4: [5, 9, .15] }, SOLID = { 1: .11, 5: .15, 6: .1, 7: .4, 9: .07, 10: .11, 11: .1, 12: .42, 14: .2, 15: .075, 18: 1.05 }, COLOR = { 9: 9, 10: 2, 11: 3, 15: 9, 18: 3.6 };
  /** trocea la polilínea en trazos regulares y llama a f(ax, ay, bx, by) con cada tramo pintado */
  const dash = (v, n, on, off, f) => { let pen = true, rem = on; for (let i = 0; i < n - 1; i++) { let ax = g.LX[v + i], ay = g.LY[v + i]; const bx = g.LX[v + i + 1], by = g.LY[v + i + 1]; let L = Math.hypot(bx - ax, by - ay); if (L < .01) continue; const dx = (bx - ax) / L, dy = (by - ay) / L; while (L > 0) { const s = Math.min(L, rem); if (pen) f(ax, ay, ax + dx * s, ay + dy * s); ax += dx * s; ay += dy * s; L -= s; rem -= s; if (rem <= 1e-6) { pen = !pen; rem = pen ? on : off; } } } };
  for (const [k, v, n] of g.lines[t]) {
    if (DASH[k]) dash(v, n, DASH[k][0], DASH[k][1], (a, b, c, d) => quad(a, b, c, d, DASH[k][2], 1));
    else if (k === 13) dash(v, n, .5, .5, (a, b, c, d) => quad(a, b, c, d, .5, 1)); // paso para ciclistas: cuadrados
    else if (k === 16) { lift = .05; dash(v, n, .26, .36, (a, b, c, d) => quad(a, b, c, d, 2.5, 5)); lift = .016; } // traviesas
    else if (k === 8) dash(v, n, .8, .4, (a, b, c, d) => quad(a, b, c, d, .4, 1)); // línea de ceda
    else { const w = SOLID[k] || .1, c = COLOR[k] || 1; if (c === 9) lift = k === 15 ? .13 : .03; else if (k === 18) lift = .012; for (let i = 0; i < n - 1; i++) quad(g.LX[v + i], g.LY[v + i], g.LX[v + i + 1], g.LY[v + i + 1], w, c); lift = .016; }
  }
  const { ox, oy } = g.meta, aqui = (x, y) => x >= x0 && x < x0 + TS && y >= y0 && y < y0 + TS;
  for (let i = 0; i < g.zx.length; i++) { // pasos de cebra: bandas de 50 cm con 50 cm de hueco
    const x = ox + g.zx[i] / 64, y = oy + g.zy[i] / 64; if (!aqui(x, y)) continue; const a = g.za[i] / 65535 * 6.2831853, w = g.zw[i] / 10, dx = Math.cos(a), dy = Math.sin(a);
    const n = Math.max(2, Math.floor((w - .3) / 1)); for (let k = 0; k < n; k++) { const o = k + .5 - n / 2, cx = x - dy * o, cy = y + dx * o; quad(cx - dx * 2, cy - dy * 2, cx + dx * 2, cy + dy * 2, .5, 1); }
  }
  for (let i = 0; i < g.yt.length; i++) { // símbolos: flechas, letras, bicicletas... rectángulo con textura (uMarc)
    const x = ox + g.yx[i] / 64, y = oy + g.yy[i] / 64; if (!aqui(x, y)) continue; const c = g.yt[i], a = g.ya[i] / 65535 * 6.2831853, dx = Math.cos(a), dy = Math.sin(a), [w, l] = SIMB[c] || [1, 2], Q = P[0], hw = w / 2, hl = l / 2;
    kind = 32 + 2 * c; ux = x - dx * hl - dy * hw; uy = y - dy * hl + dx * hw; vx = dx / l; vy = dy / l; sx = dy / w; sy = -dx / w; let q = 0; for (const [p, r] of [[-1, 1], [-1, -1], [1, -1], [1, 1]]) { Q[q++] = x + dx * p * hl - dy * r * hw; Q[q++] = y + dy * p * hl + dx * r * hw; } cnt[0] = 4; lift = c === 15 ? .137 : .017; gridClip(emit); sx = sy = 0; lift = .016;
  }
  // alcorques: marco de hormigón y tierra al pie de los árboles de acera y plaza (tipo 24 de marksMaterial)
  for (let i = 0; i < g.tx.length; i++) {
    const x = ox + g.tx[i] / 64, y = oy + g.ty[i] / 64; if (!aqui(x, y) || g.ts[i] === 9 || g.ts[i] === 15 || g.ts[i] === 20) continue; const c = ras[((y - y0) * 2 | 0) * 500 + ((x - x0) * 2 | 0)]; if (c !== 1 && c !== 2) continue; const h = Math.min(.75, .42 + g.tr[i] * .006), Q = P[0]; let a = 0, bd = 1e9; // alineado con el bordillo más próximo
    for (const [pc, r0, , v0] of g.polys[t]) { if (pc !== c) continue; const n = g.rl[r0]; for (let k = 0; k < n; k++) { const u = v0 + k, v = v0 + (k + 1) % n, dx = g.X[v] - g.X[u], dy = g.Y[v] - g.Y[u], l = dx * dx + dy * dy; if (l < 4) continue; const s = Math.max(0, Math.min(1, ((x - g.X[u]) * dx + (y - g.Y[u]) * dy) / l)), d = (g.X[u] + dx * s - x) ** 2 + (g.Y[u] + dy * s - y) ** 2; if (d < bd) { bd = d; a = Math.atan2(dy, dx); } } }
    const dx = Math.cos(a), dy = Math.sin(a); kind = 24; ux = x - dx * h + dy * h; uy = y - dy * h - dx * h; vx = -dy / (2 * h); vy = dx / (2 * h); sx = dx / (2 * h); sy = dy / (2 * h); let q = 0; for (const [p, r] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { Q[q++] = x + dx * p * h - dy * r * h; Q[q++] = y + dy * p * h + dx * r * h; } cnt[0] = 4; lift = RAISE[c] + .009; gridClip(emit); sx = sy = 0; lift = .016;
  }
  tr.push(ras.buffer); return { ground: M.out(tr), marks: K.out(tr), ras };
}

// Los edificios viven en edificios.js y las tapias y vallas en cercas.js; los dos usan BMesh.
/** afina la especie: la ortofoto sólo distingue «copa oscura», «palmera»… Los códigos >= 11 que ya vengan en los datos (avenidas) se respetan. c = clase de suelo.
 *  Lo que manda en cada acera se vio en fotos: morera de fuste corto en las calles, tipuana y jacaranda en avenidas anchas (la melia, 16, sólo si viene en los datos), naranjo en alcorque estrecho; una misma manzana comparte especie */
function especie(g, i, x, y, c) {
  const e = g.ts[i], H = g.th[i] / 8, r = g.tr[i] / 20, hs = (a, b) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) >>> 7 & 255, h = hs(x * 4 | 0, y * 4 | 0), b = hs(x + 9000 >> 7, y + 9000 >> 7), calle = c === 1 || c === 2 || c === 0 || c === 11 || c === 3 || c === 13;
  if (e > 31) return e & 31; // especie fijada a mano (avenidas): código + 32
  if (e === 1) return H > 10.5 && h < 150 ? 11 : calle && b < 90 ? 18 : 1;
  if (e === 0) return H > 9.5 && r > 3 ? 0 : 13;
  if (e === 6) return r > 5.6 && H > 8.5 ? 6 : calle ? (H < 4.6 && r < 2.4 ? 2 : H < 6.5 ? 13 : b < 170 ? 14 : 8) : H < 5.6 ? 3 : 13;
  if (e === 8) return calle && b < 120 ? 14 : 8;
  if (e !== 9) return e;
  const f = g.fino[(y - g.meta.oy >> 1) * 500 + (x - g.meta.ox >> 1)]; return (f === 1 || f === 3 || f === 4) && h < 120 ? 9 : 12;
}
/** ningún arbusto bajo ni caña se echa encima del asfalto: se estrecha o se quita. Las cañas vienen en los datos (arbolado.py), sólo en acequias y ramblas reales */
function ribazos(T, x0, y0, ras) {
  const o = [], C = (x, y) => { const i = (x - x0) * 2 | 0, j = (y - y0) * 2 | 0; return i < 0 || j < 0 || i > 499 || j > 499 ? -1 : ras[j * 500 + i]; }, via = c => c === 0 || c === 1 || c === 3 || c === 11 || c === 12, D8 = [0, 1, 2, 3, 4, 5, 6, 7].map(k => [Math.cos(k * .7854), Math.sin(k * .7854)]);
  for (let i = 0; i < T.length; i += 5) { const e = T[i + 4] & 31; let r = (T[i + 4] >> 5) / 20; if (e === 9 || e === 12 || e === 15) { const x = T[i], y = T[i + 1]; if (via(C(x, y))) continue; for (let k = 0; k < 3 && r > .3 && D8.some(([a, b]) => via(C(x + a * r * .85, y + b * r * .85))); k++) r *= .72; if (r < .35) continue; o.push(x, y, T[i + 2], T[i + 3] * Math.min(1, .5 + r * .5), e + 32 * Math.round(r * 20)); } else for (let q = 0; q < 5; q++) o.push(T[i + q]); }
  return new Float32Array(o);
}
/** poda: ninguna copa se mete en la visual entre quien circula y una señal, un semáforo o un panel. Si basta con recortar la copa (hasta un 40 %) se recorta; si no, el árbol sobra */
const COPA0 = [.29, .82, .31, .14, .34, .03, .22, .28, .34, .02, .27, .87, .02, .31, .33, 0, .35, .74, .82, .8, 0, .03]; // altura a la que empieza la copa, por especie
function visuales(g) {
  const V = [], { ox, oy } = g.meta, A = 6.2831853 / 65535, pon = (X, Y, a, L, lat, lo, hi) => { const x = ox + X / 64, y = oy + Y / 64, c = Math.cos(a * A), s = Math.sin(a * A); V.push([x, y, c * L + s * lat, s * L - c * lat, lo, hi]); };
  for (let i = 0; i < g.ot.length; i++) if (g.ot[i] === 10) pon(g.ox[i], g.oy[i], g.oa[i], 24, 2.6, 2.2, 2.95);
  for (let i = 0; i < g.p_pt.length; i++) if (g.p_pt[i] === 2) pon(g.p_px[i], g.p_py[i], g.p_pa[i], 42, 3.4, 2.2, 3.7); else if (g.p_pt[i] === 4) pon(g.p_px[i], g.p_py[i], g.p_pa[i], 60, 0, 5.7, 7.8);
  for (let i = 0; i < g.fk.length; i++) if (g.fk[i] < 2) pon(g.fx[i], g.fy[i], g.fa[i], 30, g.fk[i] ? 0 : 2.6, g.fk[i] ? 5 : 2.1, g.fk[i] ? 6.4 : 3.3);
  return V;
}
function poda(g, T, x0, y0) {
  const V = (g.vis = g.vis || visuales(g)).filter(v => v[0] > x0 - 60 && v[0] < x0 + TS + 60 && v[1] > y0 - 60 && v[1] < y0 + TS + 60); if (!V.length) return T; let w = 0;
  for (let i = 0; i < T.length; i += 5) {
    const k = T[i + 4], e = k & 31, f0 = COPA0[e] ?? .3, r0 = (k >> 5) / 20; let H = T[i + 3], b = H * f0; if (e === 20) { if (w < i) for (let q = 0; q < 5; q++) T[w + q] = T[i + q]; w += 5; continue; } let r = r0;
    // el árbol de acera se poda alto, como los de verdad: si la copa tapa la señal sube hasta un 45 % antes de recortarse
    if (H > 5 && f0 > .2) { let sube = 0; for (const [x, y, ux, uy, lo, hi] of V) { const dx = T[i] - x, dy = T[i + 1] - y; if (dx * dx + dy * dy > 5000) continue; const L2 = ux * ux + uy * uy, u = Math.max(0, Math.min(1, (dx * ux + dy * uy) / L2)), d = Math.hypot(dx - ux * u, dy - uy * u), z = hi * (1 - u) + 1.4 * u + .2; if (d <= r0 + .3 && d > .3 && b <= z) sube = Math.max(sube, z / f0 + .05); } if (sube > H && sube < H * 1.45) { H = T[i + 3] = sube; b = H * f0; } }
    for (const [x, y, ux, uy, lo, hi] of V) { const dx = T[i] - x, dy = T[i + 1] - y; if (dx * dx + dy * dy > 5000) continue; const L2 = ux * ux + uy * uy, u = Math.max(0, Math.min(1, (dx * ux + dy * uy) / L2)), d = Math.hypot(dx - ux * u, dy - uy * u); if (d > r0 + .3) continue; if (b > hi * (1 - u) + 1.4 * u + .15 || H < lo * (1 - u) + 1.1 * u - .1) { if (d < .3 && u < .2) r = 0; continue; } r = Math.min(r, (d - .25) / .85); }
    if (r < r0 * .6) continue; for (let q = 0; q < 4; q++) T[w + q] = T[i + q]; T[w + 4] = r < r0 ? e + 32 * Math.max(1, Math.round(r * 20)) : k; w += 5;
  }
  return w < T.length ? T.slice(0, w) : T;
}
async function tile(m) {
  const { tx, ty, lod } = m, x0 = X0 + tx * TS, y0 = Y0 + ty * TS, rx = tx >> 2, ry = ty >> 2, tr = [];
  const [g, b] = await Promise.all([region(rx, ry), block(Math.floor(tx / 10), Math.floor(ty / 10))]);
  OX = x0; OY = y0;
  const G = buildGround(g, (ty & 3) * 4 + (tx & 3), x0, y0, tr), out = { type: 'tile', id: m.id, tx, ty, ...G };
  const cla = (x, y) => { const i = Math.floor((x - x0) * 2), j = Math.floor((y - y0) * 2); return i < 0 || j < 0 || i > 499 || j > 499 ? -1 : G.ras[j * 500 + i]; }, sgn = []; if (!g.SZ) g.SZ = new Float32Array(g.sx.length); // cota del rótulo, la fija el escaparate
  for (let i = 0; i < g.sx.length; i++) { const x = g.meta.ox + g.sx[i] / 64, y = g.meta.oy + g.sy[i] / 64; if (x > x0 - 60 && x < x0 + TS + 60 && y > y0 - 60 && y < y0 + TS + 60) sgn.push({ x, y, a: g.sa[i] * 6.2831853 / 65535, w: g.sw[i] / 20, c: ramo(g.meta.names[i], g.sc[i]), i, z: 0 }); }
  const env = { OX, OY, signs: sgn, suelo: (x, y) => { const c = cla(x, y); return ter.at(x, y) + (c < 0 ? .13 : Math.max(0, RAISE[c])); }, cabe: (M, a, b_, D) => { for (let s = 0; s <= 4; s++) for (const d of [D, D * .5]) { const u = a + (b_ - a) * s / 4, c = cla(M.x + M.tx * u + M.nx * d, M.y + M.ty * u + M.ny * d); if (c === 0 || c === 1 || c === 3 || c === 9 || c === 11 || c === 17 || c === 18) return false; } return true; } }, t0 = performance.now();
  const { M, seg } = buildBuildings(b, b.tiles.get(ty * 40 + tx) || [], true, lod, env); out.msE = performance.now() - t0; for (const q of sgn) if (q.z) g.SZ[q.i] = q.z; buildCercas(g, 0, x0, y0, M, seg, env.suelo); out.bld = M.out(tr, true);
  // índice espacial de paredes para colisiones (celdas de 25 m)
  const S = new Float32Array(seg), nS = S.length / 6, cells = Array.from({ length: 144 }, () => []); for (let i = 0; i < nS; i++) { const q = v => Math.max(0, Math.min(11, Math.floor(v / 25) + 1)), a = q(Math.min(S[6 * i], S[6 * i + 2]) - x0 - 1), c = q(Math.max(S[6 * i], S[6 * i + 2]) - x0 + 1), d = q(Math.min(S[6 * i + 1], S[6 * i + 3]) - y0 - 1), e = q(Math.max(S[6 * i + 1], S[6 * i + 3]) - y0 + 1); for (let y = d; y <= e; y++) for (let x = a; x <= c; x++) cells[y * 12 + x].push(i); }
  const cs = new Uint32Array(145), ci = []; cells.forEach((c, i) => { cs[i] = ci.length; ci.push(...c); }); cs[144] = ci.length; out.seg = S; out.cs = cs; out.ci = new Uint32Array(ci); tr.push(S.buffer, cs.buffer, out.ci.buffer);
  // puntos: objetos, coches aparcados, árboles, rótulos -> [x,y,h,ang,tipo,var]
  const { ox, oy } = g.meta, A = 6.2831853 / 65535, sel = (X, Y, f) => { const r = []; for (let i = 0; i < X.length; i++) { const x = ox + X[i] / 64, y = oy + Y[i] / 64; if (x >= x0 && x < x0 + TS && y >= y0 && y < y0 + TS) f(r, i, x, y, ter.at(x, y)); } const o = new Float32Array(r); tr.push(o.buffer); return o; };
  const rs = (x, y) => RAISE[G.ras[Math.min(499, Math.max(0, ((y - y0) * 2) | 0)) * 500 + Math.min(499, Math.max(0, ((x - x0) * 2) | 0))]];
  out.objs = sel(g.ox, g.oy, (r, i, x, y, h) => r.push(x, y, h + Math.max(0, rs(x, y)), g.oa[i] * A, g.ot[i], g.ov[i])); out.cars = sel(g.cx, g.cy, (r, i, x, y, h) => r.push(x, y, h, g.ca[i] * A, g.cv[i])); out.trees = sel(g.tx, g.ty, (r, i, x, y, h) => r.push(x, y, h + Math.max(0, rs(x, y)) - .05, g.th[i] / 8, especie(g, i, x, y, cla(x, y)) + 32 * g.tr[i])); /* especie + 32·(radio·20) */ { const T = poda(g, ribazos(out.trees, x0, y0, G.ras), x0, y0); if (T !== out.trees) { tr.splice(tr.indexOf(out.trees.buffer), 1, T.buffer); out.trees = T; } }
  { const f = out.fin = new Uint8Array(62500), u = (tx & 3) * 250, w = (ty & 3) * 250; for (let j = 0; j < 250; j++) for (let i = 0; i < 250; i++) f[j * 250 + i] = g.fino[(w + j >> 1) * 500 + (u + i >> 1)]; tr.push(f.buffer); } // clase fina del suelo, 1 m
  // placas y paneles [x,y,h,ang,tipo,var], barreras y cables (polilíneas) y semáforos [x,y,h,ang,clase,arista dirigida]
  out.txt = []; out.pan = sel(g.p_px, g.p_py, (r, i, x, y, h) => { r.push(x, y, h + Math.max(0, rs(x, y)), g.p_pa[i] * A, g.p_pt[i], g.p_pv[i]); out.txt.push(g.txt[g.p_pn[i]]); });
  out.sem = sel(g.fx, g.fy, (r, i, x, y, h) => r.push(x, y, h + Math.max(0, rs(x, y)), g.fa[i] * A, g.fk[i], 2 * g.fe[i] + g.fd[i])); out.bar = []; { const T = (ty & 3) * 4 + (tx & 3); for (let i = 0, v = 0; i < g.bt.length; v += g.bn[i++]) if (g.bt[i] === T) { const c = []; for (let k = 0; k < g.bn[i]; k++) { const x = g.bx[v + k] / 50, y = g.by[v + k] / 50; c.push(x, y, ter.at(x, y)); } out.bar.push([g.bk[i], g.bh[i] / 10, c]); } }
  out.paso = sel(g.zx, g.zy, (r, i, x, y, h) => r.push(x, y, h, g.za[i] * A, g.zw[i] / 10)); // pasos de cebra, para los peatones que esperan (cruces.js)
  out.names = []; out.signs = sel(g.sx, g.sy, (r, i, x, y) => { r.push(x, y, g.SZ[i] || g.sz[i] / 50 + 3.25, g.sa[i] * A, g.sw[i] / 20, g.sc[i]); out.names.push(g.meta.names[i]); });
  postMessage(remata(out, tr), tr);
}
async function far(m) { const b = await block(m.ix, m.iy), tr = [], all = []; OX = X0 + m.ix * 2500; OY = Y0 + m.iy * 2500; for (let i = 0; i < b.meta.n; i++) all.push(i); const { M } = buildBuildings(b, all, false, 0, { OX, OY }); postMessage(remata({ type: 'far', id: m.id, ix: m.ix, iy: m.iy, bld: M.out(tr) }, tr), tr); }

onmessage = async e => {
  const m = e.data;
  if (m.type === 'init') { ter = Terrain.de(m); return; }
  try { await (m.type === 'tile' ? tile(m) : far(m)); } catch (err) { postMessage({ type: 'error', id: m.id, msg: err.message + ' ' + (err.stack || '').slice(0, 300) }); }
};
