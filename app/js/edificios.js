// Edificios: gramática de fachadas murcianas con huecos, terrazas, porches y cornisas de verdad.
// Trabaja en el hilo auxiliar. Cada pared usa un marco local: s = metros a lo largo, d = metros hacia la calle, z = metros sobre la base.
// Formato de vértice nuevo (material>=32): d0=(r,material,g,b) en sRGB, d1=(semilla, parámetro). Los tipos <32 son los antiguos (vallas).
import earcut from '../vendor/earcut.js';

const hx = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)], sat = (c, k, b = 1) => { const l = c[0] * .3 + c[1] * .55 + c[2] * .15; return c.map(v => Math.max(0, Math.min(255, (l + (v - l) * k) * b)) | 0); }, PAL = (t, k = 1, b = 1) => t.trim().split(/\s+/).map(h => sat(hx(h), k, b));
/** materiales que entiende fachadas.js */
export const MAT = { ENF: 32, LAD: 33, APL: 34, PIE: 35, CHA: 36, BLO: 37, LISO: 38, MET: 39, VEN: 40, BAL: 41, POS: 42, MURO: 43, ESC: 44, PORTAL: 45, PMAD: 46, GAR: 47, PMET: 48, GAL: 49, PAV: 50, REJA: 51, BAR: 52, VID: 53, TOL: 54, AZO: 55, TEJA: 56, CUB: 57, AC: 58, SOL: 59, LEJOS: 60, GRES: 61, PLANTA: 62 };
const { ENF, LAD, APL, PIE, CHA, BLO, LISO, MET, VEN, BAL, POS, MURO, ESC, PORTAL, PMAD, GAR, PMET, GAL, PAV, REJA, BAR, VID, TOL, AZO, TEJA, CUB, AC, SOL, LEJOS, GRES, PLANTA } = MAT;
// ---------- paletas (sRGB) por época
const LADR = [PAL('#a4705a #b08a66 #8c5f4d', .68, 1.0), PAL('#a4705a #b08a66 #8c5f4d #9a6a55', .68, 1.0), PAL('#99675a #a8765a #8a5d4c #b8946c #7f5a4b #bfa27c #a26c55 #94705a', .68, 1.0), PAL('#a0674f #ad7a5c #91604c #bd9570 #9b6853 #c6a884 #86594a', .68, 1.0), PAL('#b78a68 #c39c79 #a67759 #cfb394 #b3805f #9a6a53', .68, 1.0), PAL('#b9a58e #8b6a58 #6f5f56 #cbbba4', .68, 1.0)];
const REVO = [PAL('#e4d3ae #ecdfc6 #d8b88a #e8d9bb #d2a479 #cdbb98', .74, .98), PAL('#e3d6bb #d8c6a0 #d6b48e #cfc6b4 #e8dfcd #cba888 #dccdb0', .74, .98), PAL('#e0d6c0 #d3c6aa #d8ccb6 #cbbfab #e6dcc8 #c8b797 #dac9a7 #cfc8ba', .74, .98), PAL('#e6dcc8 #dac7a3 #d8ba94 #cab89c #ece4d4 #c9a282 #d6d0c2', .74, .98), PAL('#e6cda0 #e3bd94 #d9a07a #eddfc2 #dcb286 #cd8a66 #e9d3a6 #efe5d2 #e0b9a2', .74, .98), PAL('#efeee9 #e3e1da #cfcdc7 #f1efea #b9b6b0 #ece8dd #9c9993 #e6dfd0', .74, .98)];
const CASCO = PAL('#dcbf90 #e8d6b0 #c98f68 #ece2cc #d7a878 #cbb68f #bb7355 #e5cfa6 #d8b3a0 #cfc6a8 #b98d6a #e9dcc0', .74, .98);
const PUEBLO = PAL('#f2ede2 #f4efe6 #ecdcb8 #e6c48c #efe9dc #dcab84 #f3eee4 #e8d6b2 #d3dac8 #cfdbe0 #e9c9b4 #f1ece0', .74, .98);
const PERS = ['#d9d5ca', '#bdbab2', '#cdbe9d', '#7b553b', '#8f8a80', '#4b5f4c', '#e6e3dc', '#5b4030'].map(hx); // lamas de persiana (índice de 3 bits, igual en el sombreador)
const MARCO = PAL('#a8aaaa #4b3b2d #e6e6e2 #6b452b #8d8f90 #3b3d40'), GRANITO = PAL('#8d8780 #a59a8c #6d6965 #b5a893 #7d6358 #c9bfae #5d5a58'), GRESITE = PAL('#7d9691 #93765a #6f8296 #b0aa9c #855f50 #7f9170 #c2b9a5');
const BAJOS = PAL('#3c3d3f #55514e #cbbfa7 #d8cfbd #b9a98c #8a817a #6e5a50 #c4b296 #2f2e2e #a39a8c'), PORTADA = PAL('#26272a #1d1e20 #3a3a3c #2a3230 #4a3f36 #c9c0ae #b7ab98 #8d8780 #dedad0 #5b2f2a #2f4a46 #6b4a30'), TOLDO = PAL('#2c6a4a #2f6f4d #c9682f #d8cbab #2f5d88 #a43c2e #3b7a58 #cf8a42 #e2d9c4 #8a5a3a'), NAVE = PAL('#d9d9d4 #c6cacc #e0dccf #b3bec4 #c9b79c #aeb4b0 #d2cbbd'), BLANCO = [232, 229, 220], CAL = [214, 209, 197], HORM = [176, 171, 160], FORJA = [34, 33, 33];
const mezcla = (a, b, t) => [a[0] + (b[0] - a[0]) * t | 0, a[1] + (b[1] - a[1]) * t | 0, a[2] + (b[2] - a[2]) * t | 0], osc = (a, k) => [Math.min(255, a[0] * k) | 0, Math.min(255, a[1] * k) | 0, Math.min(255, a[2] * k) | 0], c565 = v => [(v >> 11) * 255 / 31 | 0, ((v >> 5) & 63) * 255 / 63 | 0, (v & 31) * 255 / 31 | 0];

// ---------- acumulador de vértices
// ramo que enseña el escaparate: el nombre del rótulo manda sobre la categoría del mapa, que mete en un mismo saco ropa, libros y ferreterías
// 1 farmacia · 2 bar · 3 banco · 4 alimentación · 5 peluquería · 6 ropa · 7 clínica y óptica · 8 taller · 9 academia · 10 libros · 11 género en baldas · 12 oficina
const RAMO = [[/farmacia/, 1], [/librer|libro|papeler|c[oó]mic|copister/, 10], [/[oó]ptic|optica|audi(ci|ti|o)|gafas|dental|cl[ií]nic|ortoped|podo|fisio|psicol|veterin/, 7], [/confiter|pasteler|panader|cafeter|helader|cervecer|tapas|restaurante|taberna|\bbar\b|mes[oó]n/, 2], [/hotel|hostel|tours|viajes|asesor|abogad|inmobil|seguros/, 12], [/peluquer|est[eé]tica|barber|perfum/, 5], [/neum[aá]tic|taller(?!.*(joy|zapat|dent))|motor|ciclos|\bbike|biciclet/, 8], [/moda|ropa|boutique|zapat|calzad|shoes|novias|corseter|intim|fashion|atelier|infantil|lencer|sastrer|deport|bolsos|sombrer|complementos|mercer|vintage/, 6], [/supermerc|fruter|carnicer|gourmet|bodega|vinos|salazon|jamon|queser|herbol|aliment|ultramar/, 4]];
export const ramo = (n, c) => { n = (n || '').toLowerCase(); for (const [r, v] of RAMO) if (r.test(n)) return v; return c === 6 ? 11 : c; };
const TRAMO = [128, 64, 192, 64, 0, 0, 0, 128], ORDEN = [2, 0, 7, 1, 3, 4, 5, 6]; // orden de los grupos dentro de cada celda
export class BMesh {
  constructor(cap, OX, OY) { this.OX = OX; this.OY = OY; this.def = { pos: [Float32Array, 3], nor: [Int8Array, 4], uv: [Float32Array, 2], d0: [Uint8Array, 4], d1: [Uint16Array, 2] }; this.n = 0; this.cap = cap; this.a = {}; for (const k in this.def) this.a[k] = new this.def[k][0](cap * this.def[k][1]); this.I = Array.from({ length: 8 }, (_, k) => new Uint32Array(k < 2 ? cap * 2 : cap >> 1)); this.N = [0, 0, 0, 0, 0, 0, 0, 0]; this.g_ = 1; this.t_ = 64; this.plano = false; this.set(0, 0, 0, 0, 0, 0); }
  /** grupo de triángulos según el escalón en que se ven (A cerca, B media distancia, C lejos) y si dan sombra (n mapa cercano, l lejano):
      0 A · 1 A+B · 2 B · 3 A+B+n · 4 A+B+C+n+l · 5 sólo sombra n+l · 6 C · 7 A+n. El escalón viaja en los dos bits altos del material (ver mallas.js) */
  grupo(k) { this.g_ = k; this.t_ = TRAMO[k]; }
  get ni() { let n = 0; for (const v of this.N) n += v; return n; }
  need(v, i) {
    if (this.n + v > this.cap) { while (this.n + v > this.cap) this.cap *= 2; for (const k in this.def) { const o = this.a[k], b = new this.def[k][0](this.cap * this.def[k][1]); b.set(o); this.a[k] = b; } }
    const g = this.g_, a = this.I[g]; if (this.N[g] + i > a.length) { const b = new Uint32Array(Math.max(a.length * 2, this.N[g] + i)); b.set(a); this.I[g] = b; }
  }
  /** celdas: true reparte los triángulos en 8×8 celdas de 31 m y dentro de cada una por grupo. r.edc: 64 × [9 comienzos, caja x0 y0 z0 x1 y1 z1, 0] */
  out(tr, celdas) {
    const r = { n: this.n, ni: this.ni }; for (const k in this.def) { r[k] = this.a[k].slice(0, this.n * this.def[k][1]); tr.push(r[k].buffer); } const x = r.idx = new Uint32Array(r.ni), P = r.pos; tr.push(x.buffer);
    if (!celdas) { let o = 0; for (let g = 0; g < 8; g++) { x.set(this.I[g].subarray(0, this.N[g]), o); o += this.N[g]; } return r; }
    const c = v => v < 0 ? 0 : v > 249.9 ? 7 : v / 31.25 | 0, cu = new Uint32Array(513), E = r.edc = new Float32Array(1024), cel = []; for (let e = 0; e < 64; e++) E.set([1e9, 1e9, 1e9, -1e9, -1e9, -1e9], e * 16 + 9);
    ORDEN.forEach((g, o) => { const I = this.I[g], n = this.N[g], C = new Uint16Array(n / 3); cel.push(C); for (let t = 0; t < n; t += 3) { const a = 3 * I[t], b = 3 * I[t + 1], d = 3 * I[t + 2], q = c((P[a] + P[b] + P[d]) / 3) + 8 * c(-(P[a + 2] + P[b + 2] + P[d + 2]) / 3); C[t / 3] = q; cu[q * 8 + o + 1] += 3; for (const v of [a, b, d]) for (let k = 0; k < 3; k++) { const w = P[v + k], z = q * 16 + 9 + k; if (w < E[z]) E[z] = w; if (w > E[z + 3]) E[z + 3] = w; } } });
    for (let k = 0; k < 512; k++) cu[k + 1] += cu[k]; for (let e = 0; e < 64; e++) for (let o = 0; o < 9; o++) E[e * 16 + o] = cu[e * 8 + o];
    ORDEN.forEach((g, o) => { const I = this.I[g], C = cel[o]; for (let t = 0; t < C.length; t++) { const w = cu[C[t] * 8 + o]; x[w] = I[3 * t]; x[w + 1] = I[3 * t + 1]; x[w + 2] = I[3 * t + 2]; cu[C[t] * 8 + o] += 3; } }); return r;
  }
  set(st, kind, fl, fg, seed, hh) { this.st = st; this.k = kind; this.f = fl; this.g = fg; this.s = seed; this.hh = hh; }
  /** material nuevo: identificador, color sRGB, semilla y parámetro */
  m(id, c, seed = 0, prm = 0) { this.st = c[0]; this.k = id; this.f = c[1]; this.g = c[2]; this.s = seed; this.hh = prm; }
  v(x, h, y, nx, ny, nz, u, w) { const n = this.n++, a = this.a, p = a.pos, q = a.nor, e = a.d0; p[3 * n] = x - this.OX; p[3 * n + 1] = h; p[3 * n + 2] = this.OY - y; q[4 * n] = nx * 127; q[4 * n + 1] = ny * 127; q[4 * n + 2] = -nz * 127; a.uv[2 * n] = u; a.uv[2 * n + 1] = w; e[4 * n] = this.st; e[4 * n + 1] = this.k | this.t_; e[4 * n + 2] = this.f; e[4 * n + 3] = this.g; a.d1[2 * n] = this.s; a.d1[2 * n + 1] = this.hh; return n; }
  tri(a, b, c) { const g = this.g_, i = this.I[g]; let n = this.N[g]; i[n++] = a; i[n++] = b; i[n++] = c; this.N[g] = n; }
  /** pared a->b (polígono antihorario), normal hacia fuera */
  wall(ax, ay, bx, by, h0, h1, u0, u1, v0, v1) { this.need(4, 6); const L = Math.hypot(bx - ax, by - ay) || 1, nx = (by - ay) / L, ny = -(bx - ax) / L, a = this.v(ax, h0, ay, nx, 0, ny, u0, v0), b = this.v(bx, h0, by, nx, 0, ny, u1, v0), c = this.v(bx, h1, by, nx, 0, ny, u1, v1), d = this.v(ax, h1, ay, nx, 0, ny, u0, v1); this.tri(a, b, c); this.tri(a, c, d); }
  /** prisma orientado: centro, semiejes sobre t y n */
  box(cx, cy, tx, ty, a, b, h0, h1, bottom) {
    const nx = ty, ny = -tx, p = [[cx - tx * a + nx * b, cy - ty * a + ny * b], [cx + tx * a + nx * b, cy + ty * a + ny * b], [cx + tx * a - nx * b, cy + ty * a - ny * b], [cx - tx * a - nx * b, cy - ty * a - ny * b]];
    for (let i = 0; i < 4; i++) { const q = p[i], r = p[(i + 1) % 4]; this.wall(q[0], q[1], r[0], r[1], h0, h1, 0, i & 1 ? 2 * b : 2 * a, 0, h1 - h0); }
    this.need(8, 12); let v = p.map((q, i) => this.v(q[0], h1, q[1], 0, 1, 0, q[0], q[1])); this.tri(v[0], v[1], v[2]); this.tri(v[0], v[2], v[3]);
    if (bottom) { v = p.map(q => this.v(q[0], h0, q[1], 0, -1, 0, q[0], q[1])); this.tri(v[0], v[2], v[1]); this.tri(v[0], v[3], v[2]); }
  }
  // ----- marco local de fachada
  marco(ax, ay, bx, by, B) { const L = Math.hypot(bx - ax, by - ay) || 1; this.x = ax; this.y = ay; this.tx = (bx - ax) / L; this.ty = (by - ay) / L; this.nx = this.ty; this.ny = -this.tx; this.B = B; return L; }
  p(s, d, z, ns, nd, nz, u, w) { return this.v(this.x + this.tx * s + this.nx * d, this.B + z, this.y + this.ty * s + this.ny * d, ns * this.tx + nd * this.nx, nz, ns * this.ty + nd * this.ny, u, w); }
  q(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  cara(s0, s1, d, z0, z1) { this.need(4, 6); this.q(this.p(s0, d, z0, 0, 1, 0, s0, z0), this.p(s1, d, z0, 0, 1, 0, s1, z0), this.p(s1, d, z1, 0, 1, 0, s1, z1), this.p(s0, d, z1, 0, 1, 0, s0, z1)); }
  dorso(s0, s1, d, z0, z1) { this.need(4, 6); this.q(this.p(s1, d, z0, 0, -1, 0, s1, z0), this.p(s0, d, z0, 0, -1, 0, s0, z0), this.p(s0, d, z1, 0, -1, 0, s0, z1), this.p(s1, d, z1, 0, -1, 0, s1, z1)); }
  /** hueco: uv de 0 al ancho y al alto, que viajan en el parámetro (múltiplos de 5 cm) */
  panel(s0, s1, d, z0, z1) { const w = Math.max(1, Math.min(255, Math.round((s1 - s0) * 20))), h = Math.max(1, Math.min(255, Math.round((z1 - z0) * 20))); this.hh = w | h << 8; this.need(4, 6); const W = w / 20, H = h / 20; this.q(this.p(s0, d, z0, 0, 1, 0, 0, 0), this.p(s1, d, z0, 0, 1, 0, W, 0), this.p(s1, d, z1, 0, 1, 0, W, H), this.p(s0, d, z1, 0, 1, 0, 0, H)); }
  /** panel lateral (misma idea) mirando a ±t */
  panelL(s, d0, d1, z0, z1, g) { const w = Math.max(1, Math.min(255, Math.round((d1 - d0) * 20))), h = Math.max(1, Math.min(255, Math.round((z1 - z0) * 20))); this.hh = w | h << 8; if (g > 0) [d0, d1] = [d1, d0]; this.need(4, 6); const W = w / 20, H = h / 20; this.q(this.p(s, d0, z0, g, 0, 0, 0, 0), this.p(s, d1, z0, g, 0, 0, W, 0), this.p(s, d1, z1, g, 0, 0, W, H), this.p(s, d0, z1, g, 0, 0, 0, H)); }
  lado(s, d0, d1, z0, z1, g) { if (g > 0) [d0, d1] = [d1, d0]; this.need(4, 6); this.q(this.p(s, d0, z0, g, 0, 0, d0, z0), this.p(s, d1, z0, g, 0, 0, d1, z0), this.p(s, d1, z1, g, 0, 0, d1, z1), this.p(s, d0, z1, g, 0, 0, d0, z1)); }
  tapa(s0, s1, d0, d1, z, g) { this.need(4, 6); if (g < 0) [d0, d1] = [d1, d0]; this.q(this.p(s0, d1, z, 0, 0, g, s0, d1), this.p(s1, d1, z, 0, 0, g, s1, d1), this.p(s1, d0, z, 0, 0, g, s1, d0), this.p(s0, d0, z, 0, 0, g, s0, d0)); }
  /** caja: 1 frente 2 dorso 4 izquierda 8 derecha 16 arriba 32 abajo */
  caja(s0, s1, d0, d1, z0, z1, k = 61) { if (k & 1) this.cara(s0, s1, d1, z0, z1); if (k & 2) this.dorso(s0, s1, d0, z0, z1); if (k & 4) this.lado(s0, d0, d1, z0, z1, -1); if (k & 8) this.lado(s1, d0, d1, z0, z1, 1); if (k & 16) this.tapa(s0, s1, d0, d1, z1, 1); if (k & 32) this.tapa(s0, s1, d0, d1, z0, -1); }
  /** plano inclinado entre (d0,z0) y (d1,z1), d1>d0, visible por arriba (g=1) o por abajo */
  rampa(s0, s1, d0, z0, d1, z1, g) { const l = Math.hypot(d1 - d0, z1 - z0) || 1, nd = (z0 - z1) / l * g, nz = (d1 - d0) / l * g; this.need(4, 6); const a = this.p(s0, d1, z1, 0, nd, nz, s0, l), b = this.p(s1, d1, z1, 0, nd, nz, s1, l), c = this.p(s1, d0, z0, 0, nd, nz, s1, 0), e = this.p(s0, d0, z0, 0, nd, nz, s0, 0); if (g > 0) this.q(a, b, c, e); else this.q(e, c, b, a); }
}

// ---------- azar repetible por edificio
let rs = 1; const R = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, U = (a, b) => a + (b - a) * R(), de = a => a[Math.min(a.length - 1, R() * a.length | 0)], S16 = () => R() * 65536 | 0;
/** semilla de carpintería: azar (10 bits) | detalle (3) | color de persiana (3) */
const sven = (P, det = 0) => (R() * 1024 | 0) << 6 | det << 3 | P.per;

// ---------- piezas
/** pared con columnas de huecos: segs=[{s0,s1,m:[id,color,semilla,param],h:[[z0,z1]...]}] cubren todo el largo */
function muro(M, segs, z0, z1, d = 0) {
  if (M.plano || segs.some(c => c.h && !c.t)) { // de lejos: paños enteros con las hojas por delante (ver hoja); sólo se recortan las terrazas metidas (t)
    M.grupo(M.plano ? 1 : 2); for (let i = 0; i < segs.length; i++) { const c = segs[i]; let e = c.s1; if (!c.t) while (i + 1 < segs.length && !segs[i + 1].t && segs[i + 1].m === c.m) e = segs[++i].s1; if (e - c.s0 < .004) continue; M.m(...c.m); let z = z0; if (c.t) for (const h of c.h) { if (h[0] > z + .004) M.cara(c.s0, e, d, z, h[0]); z = Math.max(z, h[1]); } if (z1 > z + .004) M.cara(c.s0, e, d, z, z1); }
    if (M.plano) return; M.grupo(0);
  }
  for (let i = 0; i < segs.length; i++) {
    const c = segs[i]; let e = c.s1; if (!c.h) while (i + 1 < segs.length && !segs[i + 1].h && segs[i + 1].m === c.m) e = segs[++i].s1;
    if (e - c.s0 < .004) continue; M.m(...c.m); let z = z0; const g = c.h ? 0 : .006;
    if (c.h) for (const h of c.h) { if (h[0] > z + .004) M.cara(c.s0, e, d, z, h[0]); z = Math.max(z, h[1]); }
    if (z1 > z + .004) M.cara(c.s0 - g, e + g, d, z, z1);
  }
  M.grupo(1);
}
/** derrame del hueco: jambas, dintel y vierteaguas a la profundidad D */
function derrame(M, c, s0, s1, z0, z1, d, D, suelo = true) { if (M.plano) return; M.grupo(0); M.m(LISO, c, 1); M.lado(s0, d - D, d, z0, z1, 1); M.lado(s1, d - D, d, z0, z1, -1); M.tapa(s0, s1, d - D, d, z1, -1); if (suelo) M.tapa(s0, s1, d - D, d, z0, 1); M.grupo(1); }
/** hoja del hueco: hundida D de cerca; a haces, y sin derrame, de lejos */
function hoja(M, id, c, sd, s0, s1, D, z0, z1, d = 0) { M.m(id, c, sd); if (M.plano) { M.panel(s0, s1, d + .04, z0, z1); return; } M.grupo(0); M.panel(s0, s1, d - D, z0, z1); M.grupo(2); M.panel(s0, s1, d + .12, z0, z1); M.grupo(1); }
function ventana(M, P, s0, s1, z0, z1, d, id = VEN, o = {}) {
  const D = o.D || P.D; derrame(M, P.jam, s0, s1, z0, z1, d, D); hoja(M, id, o.c || P.marco, o.sd ?? sven(P, o.det || 0), s0, s1, D, z0, z1, d); if (M.plano) return; M.grupo(0);
  if (o.alf) { M.m(LISO, P.alf, 2); M.cara(s0 - .06, s1 + .06, d + .045, z0 - .07, z0); M.tapa(s0 - .06, s1 + .06, d, d + .045, z0, 1); }
  if (o.rec) { const r = o.rec, w = P.rw || .14; M.m(LISO, r, 3); const e = d + .035; M.grupo(1); M.cara(s0 - w, s0, e, z0, z1 + w); M.cara(s1, s1 + w, e, z0, z1 + w); M.cara(s0, s1, e, z1, z1 + w); M.grupo(0); M.lado(s0 - w, d, e, z0, z1 + w, -1); M.lado(s1 + w, d, e, z0, z1 + w, 1); M.tapa(s0 - w, s1 + w, d, e, z1 + w, 1); }
  if (o.reja) reja(M, P, s0 - .02, s1 + .02, z0 + .02, z1 - .02, d); M.grupo(1);
}
function reja(M, P, s0, s1, z0, z1, d) { const v = P.reja & 3; M.m(REJA, P.crej, P.reja); if (v === 3) { M.panel(s0 - .06, s1 + .06, d + .2, z0 - .06, z1 + .05); M.panelL(s0 - .06, d, d + .2, z0 - .06, z1 + .05, -1); M.panelL(s1 + .06, d, d + .2, z0 - .06, z1 + .05, 1); } else M.panel(s0, s1, d + .02, z0, z1); }
/** barandilla de balcón o terraza entre s0 y s1, vuela de d0 a d1; lat: con laterales */
function baranda(M, P, s0, s1, d0, d1, z, tipo, lat = true, h = 1) {
  if (tipo === 1 || tipo === 2) { const a = tipo === 1 ? h : .5; M.m(...P.peto); M.cara(s0, s1, d1, z, z + a); if (lat) { M.lado(s0, d0, d1, z, z + a, -1); M.lado(s1, d0, d1, z, z + a, 1); } M.grupo(7); M.dorso(s0, s1, d1 - .11, z, z + a); M.grupo(0); if (lat) { M.lado(s0 + .11, d0, d1 - .11, z, z + a, 1); M.lado(s1 - .11, d0, d1 - .11, z, z + a, -1); } M.m(LISO, P.alf, 2); M.tapa(s0, s1, d1 - .11, d1, z + a, 1); if (lat) { M.tapa(s0, s0 + .11, d0, d1 - .11, z + a, 1); M.tapa(s1 - .11, s1, d0, d1 - .11, z + a, 1); } M.grupo(1); if (tipo === 1) return; z += .5; h -= .5; }
  const id = tipo === 3 ? VID : BAR, sd = tipo === 2 ? 3 : P.bar, e = .05; M.m(id, P.cbar, sd, h * 50); M.cara(s0, s1, d1 - e, z, z + h); fijaV(M, z); M.grupo(0); M.dorso(s0, s1, d1 - e, z, z + h); fijaV(M, z);
  if (lat) for (const [s, g] of [[s0 + .02, -1], [s1 - .02, 1]]) { M.lado(s, d0, d1 - e, z, z + h, g); fijaV(M, z); M.lado(s, d0, d1 - e, z, z + h, -g); fijaV(M, z); }
  M.grupo(1);
}
const fijaV = (M, z) => { const u = M.a.uv, n = M.n; for (let k = 1; k < 5; k++) u[2 * (n - k) + 1] -= z; }; // la altura de los barrotes se mide desde su pie
function toldo(M, s0, s1, d, z, dp, dz, c, sd) { // lona inclinada con faldón
  c = mezcla(c, [128, 120, 108], .28).map(x => x * .86 | 0); M.m(TOL, c, sd); M.rampa(s0, s1, d, z, d + dp, z - dz, 1); M.cara(s0, s1, d + dp, z - dz - .22, z - dz); M.grupo(7); M.rampa(s0, s1, d, z, d + dp, z - dz, -1); M.grupo(0); M.dorso(s0, s1, d + dp, z - dz - .22, z - dz); M.grupo(1);
}
/** toldo de terraza: recogido en su cajón, a medio bajar o echado por delante de la baranda. d = canto del que cuelga, z = su cota, h = altura de la terraza */
function lona(M, P, s0, s1, d, z, h) {
  const v = R(), c = R() < .85 ? P.tol : de(TOLDO), sd = P.ray ? 8 : 0; if (v < .38) { const q = mezcla(c, [128, 120, 108], .2).map(x => x * .9 | 0); M.m(TOL, q, sd); M.cara(s0, s1, d + .17, z - .2, z); M.rampa(s0, s1, d, z + .02, d + .17, z, 1); M.grupo(0); M.lado(s0, d, d + .17, z - .2, z, -1); M.lado(s1, d, d + .17, z - .2, z, 1); M.tapa(s0, s1, d, d + .17, z - .2, -1); M.grupo(1); }
  else if (v < .74) toldo(M, s0, s1, d, z, .5 + R() * .45, h * (.22 + R() * .16), c, sd); else toldo(M, s0, s1, d, z, .28, h - .75 - R() * .5, c, sd);
}
/** cerramiento de aluminio en el borde de un balcón o terraza que sobresale: antepecho hp y cristalera hasta el techo */
function cierro(M, P, s0, s1, d, z, z1, hp) {
  const c = R() < .6 ? MARCO[0] : de(MARCO); if (hp > 0) { M.m(...P.peto); M.cara(s0, s1, d, z, z + hp); M.lado(s0, 0, d, z, z + hp, -1); M.lado(s1, 0, d, z, z + hp, 1); M.m(LISO, P.alf, 2); M.tapa(s0, s1, d - .06, d, z + hp, 1); }
  M.m(GAL, c, sven(P, R() * 4 | 0)); M.panel(s0, s1, d - .05, z + hp, z1); M.panelL(s0 + .04, 0, d - .05, z + hp, z1, -1); M.panelL(s1 - .04, 0, d - .05, z + hp, z1, 1);
}
/** antena de televisión: mástil y una o dos parrillas giradas hacia el repetidor */
function antena(M, x, y, z, h, a) { const c = Math.cos(a), s = Math.sin(a); M.m(MET, [132, 134, 134]); M.box(x, y, 1, 0, .022, .022, z, z + h); for (const [q, l] of [[h - .12, 1.1], [h - .75, .8]]) { const X = x + c * l * .2, Y = y + s * l * .2; M.box(X, Y, c, s, l * .5, .012, z + q, z + q + .024); for (let k = 0; k < 5; k++) { const u = (k / 4 - .5) * l * .96; M.box(X + c * u, Y + s * u, s, -c, .28 - k * .035, .008, z + q + .02, z + q + .036); } } }
function aire(M, s, d, z) { M.m(AC, [222, 221, 214], S16()); M.panel(s - .4, s + .4, d + .32, z, z + .56); M.m(MET, [214, 213, 206]); M.grupo(0); M.caja(s - .4, s + .4, d + .02, d + .32, z, z + .56, 60); M.grupo(1); }
const losa = (M, P, s0, s1, d1, z, g = .2, d0 = 0) => { M.m(LISO, P.canto, 2); M.grupo(3); M.caja(s0, s1, d0, d1, z - g, z, 45); M.grupo(0); M.tapa(s0, s1, d0, d1, z, 1); M.grupo(1); };

/** porche: pilares o arcos y cubierta de teja o terraza. Devuelve la cota de la terraza */
function porche(M, P, s0, s1, D, z0, zt, o) { M.grupo(3); const z = porche_(M, P, s0, s1, D, z0, zt, o); M.grupo(1); return z; }
function porche_(M, P, s0, s1, D, z0, zt, o) {
  const n = Math.max(1, Math.round((s1 - s0) / (o.arco ? 2.5 : 3.2))), w = o.arco ? .36 : o.fino ? .12 : .3, g = o.arco ? .3 : w, mur = o.fino ? [LISO, P.marco, 2] : P.pw || P.muro; const pas = (s1 - s0 - w) / n;
  M.m(LISO, P.suelo || [186, 150, 120], 4); M.caja(s0 - .15, s1 + .15, 0, D + .25, z0 - 1.2, z0 + .02, 29);
  const zv = o.arco ? zt - .25 : zt - .3; M.m(...mur);
  for (let k = 0; k <= n; k++) { const s = s0 + k * pas; M.caja(s, s + w, D - g, D, z0, o.arco ? zv : zv, 15); if (o.arco) { M.m(LISO, P.alf, 2); M.caja(s - .04, s + w + .04, D - g - .04, D + .04, z0 + 1.62, z0 + 1.72, 63); M.m(...mur); } }
  if (o.arco) for (let k = 0; k < n; k++) { // arcos de medio punto rebajados
    const a = s0 + k * pas + w, b = s0 + (k + 1) * pas, r = (b - a) / 2, zc = z0 + 1.72, hh = Math.min(r, zv - zc - .12), N = 8; let ps = a, pz = zc;
    for (let i = 1; i <= N; i++) { const t = Math.PI * (1 - i / N), s = (a + b) / 2 + Math.cos(t) * r, z = zc + Math.sin(t) * hh; M.need(12, 18); const f = (s, d, z, nd) => M.p(s, d, z, 0, nd, 0, s, z); M.q(f(ps, D, pz, 1), f(s, D, z, 1), f(s, D, zv, 1), f(ps, D, zv, 1)); const e = D - g; M.q(f(s, e, z, -1), f(ps, e, pz, -1), f(ps, e, zv, -1), f(s, e, zv, -1)); const l = Math.hypot(s - ps, z - pz), ns = (z - pz) / l, nz = -(s - ps) / l; M.q(M.p(ps, e, pz, ns, 0, nz, 0, 0), M.p(s, e, z, ns, 0, nz, l, 0), M.p(s, D, z, ns, 0, nz, l, g), M.p(ps, D, pz, ns, 0, nz, 0, g)); ps = s; pz = z; }
  }
  M.caja(s0, s1, D - g, D, zv, zt, 47); M.caja(s0, s0 + g, 0, D - g, zv, zt, 44); M.caja(s1 - g, s1, 0, D - g, zv, zt, 44);
  M.m(LISO, BLANCO, 1); M.tapa(s0, s1, 0, D, zt - .02, -1);
  if (o.teja) { const z1 = zt + (D + .35) * .3; M.m(TEJA, P.teja, 0); M.rampa(s0 - .25, s1 + .25, 0, z1, D + .35, zt + .03, 1); M.m(LISO, BLANCO, 1); M.cara(s0 - .25, s1 + .25, D + .35, zt - .07, zt + .03); M.tapa(s0 - .25, s1 + .25, D, D + .35, zt - .07, -1); M.m(...mur); for (const [s, g2] of [[s0, -1], [s1, 1]]) { M.need(3, 3); const a = M.p(s, 0, zt, g2, 0, 0, 0, zt), b = M.p(s, D, zt, g2, 0, 0, D, zt), c = M.p(s, 0, z1, g2, 0, 0, 0, z1); if (g2 < 0) M.tri(a, b, c); else M.tri(b, a, c); } return 0; }
  M.m(LISO, P.canto, 2); M.caja(s0 - .12, s1 + .12, 0, D + .12, zt, zt + .16, 61); if (o.terraza) baranda(M, P, s0 - .06, s1 + .06, 0, D + .08, zt + .16, P.baran, true, .95); return zt + .16;
}

// ---------- programa de cada edificio: materiales y costumbres de su tipo y época
function programa(st, ep, fl, seed, H) {
  rs = seed * 7919 + st * 131 + ep * 17; for (let k = 0; k < 3; k++) R();
  const hp = Math.min(65535, H * 50 | 0), P = { st, ep, fl, seed, hp, D: .16, D2: .1, sill: 1, wh: 1.25, ww: 1.4, pas: 3.4, reja: S16(), rw: .14, bar: 0, baran: 0, alf: [205, 200, 188], canto: BLANCO };
  const lad = st === 1 || (st === 7 && seed % 2), W = P.W = st === 0 ? de(CASCO) : lad ? de(LADR[ep]) : st === 4 ? de(NAVE) : (st === 3 || st === 5) && ep < 4 && R() < .5 ? de(PUEBLO) : st === 6 ? de(REVO[5]) : de(REVO[ep]);
  P.per = st === 0 ? de([3, 5, 7]) : ep <= 1 ? de([3, 5, 0, 2]) : ep === 2 ? de([0, 0, 2, 3, 1, 5]) : ep === 5 ? de([1, 4, 6]) : de([0, 1, 2, 3, 6, 0]); P.marco = st === 0 || ep === 0 ? de([MARCO[3], MARCO[3], MARCO[2], [52, 70, 56]]) : ep <= 2 ? de([MARCO[0], MARCO[0], MARCO[2], MARCO[3]]) : ep === 3 ? de([MARCO[1], MARCO[0], MARCO[1], MARCO[2]]) : ep === 4 ? de([MARCO[2], MARCO[0], MARCO[1], MARCO[3], MARCO[2]]) : de([MARCO[5], MARCO[5], MARCO[2]]);
  const ban = lad && (ep === 2 ? R() < .55 : ep === 3 ? R() < .4 : R() < .3) ? 8 : 0; // canto de forjado visto
  const nue = !lad && ep >= 4 ? 8 | ((st === 1 || st === 2) && R() < .6 ? 64 : 0) : 0; P.muro = [lad ? LAD : ENF, W, (S16() & ~79) | ban | nue, hp]; P.claro = lad ? de(REVO[Math.max(1, ep)]) : mezcla(W, [255, 252, 244], .45); P.jam = lad ? osc(W, .95) : mezcla(W, [255, 252, 244], .25); P.canto = lad ? de([BLANCO, CAL, P.claro]) : mezcla(W, BLANCO, .55);
  P.alt = lad ? [ENF, P.claro, S16() & ~79 | (ep >= 4 ? 8 : 0), hp] : [ENF, mezcla(W, de([[255, 255, 250], [150, 105, 80], [120, 110, 98]]), .4), S16() & ~79 | nue, hp]; P.peto = P.muro; P.cbar = de([FORJA, FORJA, [92, 92, 90], [70, 52, 40], [214, 212, 205]]); P.crej = de([FORJA, FORJA, [200, 198, 190], [60, 44, 34]]);
  P.zoc = [APL, de(GRANITO), S16(), hp]; P.tol = de(TOLDO); P.ray = R() < .4; P.teja = [178, 112, 82]; P.pw = P.muro;
  if (st === 1 || st === 2) {
    P.sim = R() < .8; P.pat = de(ep <= 1 ? ['WBW', 'BWB', 'WWB', 'W'] : ep === 2 ? ['BWWB', 'TWWT', 'BwB', 'BBW', 'WBW', 'TWT', 'WTW', 'BB', 'WWB', 'TwT'] : ep === 3 ? ['TWWT', 'TwWT', 'WTW', 'BWwB', 'TTW', 'WTWW', 'BWT'] : ep === 4 ? ['BWWB', 'TWWT', 'WBBW', 'WTTW', 'BwwB', 'WBW', 'TWB'] : ['BBB', 'TWT', 'BWB', 'TTW']);
    P.pas = ep <= 1 ? 2.9 : ep === 5 ? 3.6 : U(2.9, 3.4); P.ww = ep <= 1 ? 1.05 : ep === 2 ? de([1.4, 1.6, 1.8, 2]) : ep === 5 ? 1.9 : de([1.4, 1.6, 1.8]); P.wh = ep <= 1 ? 1.5 : ep === 5 ? 1.5 : de([1.3, 1.4, 1.45]); /* medido sobre las fotos: huecos algo mayores de lo que parecía */ P.sill = ep <= 1 ? .85 : ep === 5 ? .8 : 1; P.bw = ep <= 1 ? 1.15 : ep === 5 ? 2.6 : de([1.7, 2, 2.3]);
    P.vol = ep <= 1 ? .55 : ep === 5 ? 1.4 : U(.95, 1.2); P.baran = ep <= 1 ? 0 : ep === 2 ? de([0, 0, 1, 2, 2]) : ep === 3 ? de([1, 1, 2, 0]) : ep === 4 ? de([1, 2, 0, 3]) : de([3, 3, 0]); P.bar = ep <= 1 ? 1 : ep >= 4 ? de([0, 3]) : 0; if (ep === 5) P.cbar = [70, 72, 74];
    if (R() < (lad ? .6 : .35)) P.peto = lad ? P.alt : [ENF, mezcla(W, BLANCO, .5), S16() & ~15, hp]; else if (!lad && ep >= 2 && ep <= 4 && R() < .4) P.peto = [LAD, de(LADR[ep]), S16() & ~15, hp];
    P.pt = ep <= 1 ? .06 : ep === 2 ? .42 : ep === 3 ? .34 : ep === 4 ? .2 : .06; P.pac = ep <= 3 ? .16 : .05; P.cie = ep === 2 ? .3 : ep === 3 ? .3 : ep === 4 ? .08 : 0; // toldos, aire, cerramientos
    { const u = (seed * 37 >>> 3) % 100 / 100; P.tv = u < (ep === 2 ? .62 : ep === 3 ? .45 : ep === 4 ? .4 : ep === 5 ? .5 : 0) ? ep === 2 ? .55 + u * .6 : .5 + u * .9 : 0; }
    P.corr = ep >= 2 && seed % 5 < 2; P.antep = ep === 2 && R() < .5 ? (R() < .5 ? [GRES, de(GRESITE), S16(), hp] : P.alt) : ep === 4 && R() < .35 ? P.alt : null; P.pano = ep === 4 && R() < .5 || ep === 5 && R() < .7 ? (ep === 5 ? [de([ENF, GRES, APL]), de(PAL('#6b665f #4a4a4a #8a6a4c #b8b2a6')), S16() & ~15, hp] : lad ? P.alt : [LAD, de(LADR[4]), S16() & ~15, hp]) : null;
    P.baja = ep <= 1 ? [ENF, osc(W, .9), S16() & ~15 | 1, hp] : R() < (ep === 4 ? .75 : .6) ? P.zoc : ep === 3 && lad ? P.muro : [ENF, mezcla(W, [140, 130, 120], .25), S16() & ~15 | 2, hp];
  } else if (st === 0) { P.sim = true; P.pat = de(['B', 'BMB', 'WBW', 'B', 'BM', 'BBM']); P.pas = U(2.5, 3); P.ww = 1; P.wh = 1.7; P.sill = .75; P.bw = 1.1; P.vol = .5; P.bar = 1; P.D = .2; P.cbar = FORJA; P.crej = FORJA; P.pt = .02; P.pac = .03; P.cie = 0; P.rec = de([mezcla(W, [255, 250, 238], .6), BLANCO, [178, 160, 134], osc(W, .82)]); P.canto = P.rec; P.baja = R() < .5 ? [APL, de(PAL('#b9ab94 #a89a86 #c9bda6')), S16(), hp] : [ENF, osc(W, .88), S16() & ~15 | 1, hp]; P.alf = P.rec; }
  else if (st === 6) { P.pas = 1.5; }
  else if (st === 7) { P.pas = 3.6; P.ww = 2.7; P.wh = 1.6; P.sill = 1; P.pat = 'W'; P.sim = false; P.bw = 1.6; P.vol = 1; P.pt = 0; P.pac = .1; P.cie = 0; P.baja = P.muro; P.per = de([0, 4, 6]); }
  else if (st === 3 || st === 5) {
    P.muro[2] = (P.muro[2] & ~7) | (ep >= 5 ? 0 : de(st === 3 ? [0, 3, 3, 4, 1] : [0, 1, 1, 2, 5, 5, 3])); P.pas = U(2.9, 3.7); P.ww = ep <= 1 ? 1 : ep === 5 ? 2.1 : de([1.4, 1.6, 1.8]); P.wh = ep <= 1 ? 1.4 : ep === 5 ? 1.6 : 1.2; P.sill = ep <= 1 ? .85 : ep === 5 ? .55 : .95; P.bw = ep <= 1 ? 1.05 : ep === 5 ? 2.8 : 1.6; P.vol = ep <= 1 ? .5 : .9;
    P.baran = ep <= 1 ? 0 : ep === 5 ? 3 : de([0, 0, 1, 0]); P.bar = ep <= 1 ? 1 : ep === 5 ? 3 : de(st === 3 ? [2, 2, 1, 0] : [1, 0, 2, 1]); if (P.bar === 2) P.cbar = [236, 232, 222]; P.pt = ep === 2 ? .12 : .08; P.pac = .1; P.cie = 0; P.rec = ep <= 1 && R() < .5 ? de([BLANCO, osc(W, .75), [120, 140, 150], [150, 96, 70]]) : null; P.rw = .12;
    P.esc = (st === 3 ? R() < .55 : R() < .35) && ep >= 2 && ep <= 4 ? 1 : 0; // contraventanas mallorquinas
    if (st === 3 && ep >= 2 && ep <= 4 && R() < .3) P.panel = [PIE, de(PAL('#b7a588 #a8977c #c3b59b')), S16() & ~15, hp]; if (st === 5 && ep >= 3 && R() < .5) P.panel = [LAD, de(LADR[ep]), S16() & ~15, hp]; if (ep === 5 && R() < .6) P.panel = [de([APL, ENF]), de(PAL('#5c5a57 #8d7a64 #b0a694')), S16() & ~15, hp];
    P.arco = ep <= 4 && R() < .5; P.pat = 'WBW'; P.sim = true; P.baja = [P.muro[0], P.W, P.muro[2] | 1, hp]; P.suelo = de(PAL('#b98d72 #a97a62 #c4b39a #b5a68e'));
  }
  return P;
}
/** ficha de fachada: rasgos vistos en fotos de calle o del Catastro (propios, o prestados por un vecino parecido). 0 = no se sabe: manda el programa.
    Bytes: 0 color rgb · 3 material · 4 segundo color · 7 su material · 8 dónde va (1 petos, 2 cantos de forjado, 4 antepechos, 8 paños) · 9 ritmo de vanos (5 letras) · 14 simétrico/no · 15 baranda · 16 barrote · 17 su color
    18 persiana · 19 marco · 20 toldo · 21 cuántos · 22 aires · 23 color del bajo · 26 su material · 27 locales · 28 terrazas cerradas · 29 ancho, 30 alto de ventana y 31 vano (dm) · 32 recercado · 33 cuerpo volado · 34 contraventanas · 35 cornisa · 36 entresuelo de oficinas · 37 zócalo de casa · 38 soportal · 39 vuelo de las terrazas (1 a ras, 2 asoman, 3 voladas) */
const FMAT = [0, LAD, ENF, GRES, APL, ENF, MURO, CHA, PIE], FBAR = [0, FORJA, [92, 92, 90], [170, 170, 166], [226, 224, 216], [74, 52, 38], [50, 74, 58]], FMAR = [0, MARCO[0], MARCO[1], MARCO[2], MARCO[3], MARCO[5]], FTOL = [0, hx('#2f6f4d'), hx('#c9682f'), hx('#2f5d88'), hx('#a43c2e'), hx('#dccfae'), hx('#7a5238'), hx('#c9a23c')];
function ficha(P, t, o, prest) {
  const { hp, st, ep, seed } = P, h = k => ((Math.imul(seed + 77 * k, 40503) >>> 4) & 255) / 255 - .5, q = prest ? 1 + h(1) * .13 : 1, c3 = (k, g = 1) => [0, 1, 2].map(j => Math.max(12, Math.min(250, t[o + k + j] * q * g * (prest ? 1 + h(3 + j) * .035 : 1))) | 0), v = k => t[o + k], sd = f => (seed * 31 & 0xff00 & ~79) | f;
  const mat = (m, c, ban) => [FMAT[m], c, m === 1 ? sd(ban ? 8 : 0) : m === 5 ? sd(72) : m === 2 ? sd(ep >= 4 ? 8 : 0) : sd(0), hp], zo = P.muro[2] & 7, casa = st === 3 || st === 5, d = v(8); P.fic = prest ? 1 : 2;
  if (v(3)) { P.W = c3(0); P.muro = mat(v(3), P.W, d & 2); if (casa) P.muro[2] |= zo; const lad = v(3) === 1; P.claro = lad ? [226, 218, 200] : mezcla(P.W, [255, 252, 244], .45); P.jam = lad ? osc(P.W, .95) : mezcla(P.W, [255, 252, 244], .25); P.canto = lad ? CAL : mezcla(P.W, BLANCO, .55); P.pw = P.peto = P.muro; P.alt = [ENF, P.claro, sd(0), hp]; P.antep = P.pano = null; if (!casa && st !== 0 && !P.baja) P.baja = P.muro; if (casa) P.baja = [P.muro[0], P.W, P.muro[2] | 1, hp]; }
  if (v(7)) { const m2 = mat(v(7), c3(4), 0); P.alt = m2; P.claro = m2[1]; if (d & 1) P.peto = m2; if (d & 2) P.canto = m2[1]; if (d & 4) P.antep = m2; if (d & 8) P.pano = m2; P.panel = casa && !(d & 15) ? m2 : null; } else if (v(3) && casa) P.panel = null;
  if (v(9)) { P.pat = ''; for (let k = 9; k < 14 && v(k); k++) P.pat += String.fromCharCode(v(k)); P.sim = v(14) !== 2; }
  if (v(15)) P.baran = v(15) - 1; if (v(16)) P.bar = v(16) - 1; if (v(17)) P.cbar = FBAR[v(17)]; if (v(18)) P.per = v(18) - 1; if (v(19)) P.marco = FMAR[v(19)];
  if (v(20)) P.tol = FTOL[v(20)]; if (v(21)) { P.pt = [0, .08, .25, .55][v(21) - 1]; P.tolf = 1; } if (v(22)) P.pac = [0, .08, .2, .4][v(22) - 1];
  if (v(26)) { P.bfi = true; P.baja = mat(v(26), c3(23), 0); if (v(26) === 2) P.baja[2] |= 1; P.zoc = P.baja; if (casa) { P.mb = P.baja; P.mb[2] = (P.mb[2] & ~7) | zo; } } if (v(27)) P.com = [P.fic === 2 ? 0 : .05, .35, .7, .95][v(27) - 1]; if (v(28)) P.cie = [0, .15, .45, .8][v(28) - 1];
  if (v(29)) P.ww = v(29) / 10; if (v(30)) { P.wh = v(30) / 10; P.sill = P.wh > 1.6 ? .55 : Math.min(1, 2.3 - P.wh); } if (v(31)) { P.pas = v(31) / 10; P.paso = 1; }
  if (v(32)) { P.rec = v(32) === 2 ? (v(7) && !(d & 15) ? c3(4) : P.rec || mezcla(P.W, [255, 250, 238], .6)) : null; if (P.rec) P.rw = P.rw || .12; } if (v(33)) P.vu = v(33) - 1; if (v(34)) P.esc = v(34) - 1; P.sop = v(38) === 2; if (v(35)) P.corn = v(35) - 1; P.entre = v(36) === 2; if (v(39)) { P.tv = [0, .6, 1][v(39) - 1]; if (v(39) > 1 && !v(33)) P.vu = 0; P.corr = v(39) === 3; if (P.corr) P.vol = Math.max(P.vol, 1.2); else if (!casa && /^B$|BB/.test(P.pat)) P.bw = Math.min(P.bw, 1.2); /* sueltos y en fila: uno por hueco, sin tocarse */ } if (v(37) && casa) { P.muro[2] = (P.muro[2] & ~7) | v(37) - 1; P.baja = [P.muro[0], P.muro[1], P.muro[2], hp]; if (P.mb) P.mb[2] = (P.mb[2] & ~7) | v(37) - 1; }
}
const letra = (P, q, n) => { const t = P.pat, k = P.sim ? Math.min(q, n - 1 - q) : q; return t[k % t.length]; };

/** plantas altas: cuadrícula de vanos. z0 = suelo de la primera, nf plantas de alto fh, hasta HT */
function altas(M, P, L, kd, z0, nf, fh, HT, ax, o = {}) {
  const calle = kd === 1 || kd === 4, { ep, st } = P, vT = calle && !o.sinVuelo && !o.patio ? Math.min(P.tv || 0, o.vmaxT ?? 9) : 0; if (L < 1.7) { M.m(...P.muro); M.cara(0, L, 0, z0, HT); return; }
  const m = Math.min(.45, L * .08), kf = P.fic === 2 && calle && !P.paso && (st === 3 || st === 5) && P.pat.length > 1 ? (L - 2 * m) / P.pat.length : 0, /* casa con ficha propia: tantos huecos como se contaron en la foto */ n = kf > 2.1 && kf < 5.6 ? P.pat.length : Math.max(1, Math.round((L - 2 * m) / P.pas)), cw = (L - 2 * m) / n, segs = [], T = []; let s = 0; const pMuro = P.muro;
  for (let q = 0; q < n; q++) {
    let t = calle || o.noble ? letra(P, q, n) : (q + P.seed) % 3 === 1 && cw > 2.2 ? (ep >= 2 && ep <= 4 && L > 7 && !o.patio ? 'T' : 'w') : 'W'; if (cw < 2.3 && (t === 'T' || t === 'W')) t = cw < 1.7 ? 'w' : t === 'T' ? 'B' : 'W'; if (o.sinVuelo && (t === 'B' || t === 'M')) t = 'W'; if (cw < 1.9 && t === 'J') t = 'w'; if (o.patio && t === 'T') t = 'w';
    const a = m + q * cw, b = a + cw, c = (a + b) / 2, w = t === 'T' ? cw - .44 : t === 'N' ? .62 : t === 'J' ? Math.min(1.7, cw - .3) : t === 'w' ? .7 : t === 'C' ? cw - .01 : t === 'B' || t === 'F' || t === 'M' ? Math.min(P.bw, cw - .5) : Math.min(P.ww, cw - .45), x0 = c - w / 2, x1 = c + w / 2, h = [];
    for (let f = 0; f < nf; f++) { const z = z0 + f * fh; h.push(t === 'T' ? [z, z + fh - .42] : t === 'w' ? [z + 1.25, z + 2.2] : t === 'J' ? [z + .001, z + fh - .001] : t === 'N' ? [z + .3, z + 2.25] : t === 'B' || t === 'F' || t === 'M' ? [z + .02, z + Math.min(2.3, fh - .5) + (st === 0 && f === 0 ? .15 : 0)] : [z + P.sill, z + P.sill + P.wh]); }
    const mc = P.pano && calle && (t === 'B' || t === 'T') ? P.pano : pMuro; segs.push({ s0: s, s1: a, m: pMuro }, { s0: a, s1: x0, m: mc }, { s0: x0, s1: x1, m: P.antep && calle && t === 'W' ? P.antep : mc, h, t: t === 'T' }, { s0: x1, s1: b, m: mc }); s = b; T.push({ t, a, b, x0, x1, h });
  }
  segs.push({ s0: s, s1: L, m: pMuro }); muro(M, segs, z0, HT);
  const rico = calle || o.noble;
  for (const c of T) for (let f = 0; f < nf; f++) {
    const [h0, h1] = c.h[f], z = z0 + f * fh, { t, x0, x1 } = c;
    if (t === 'T') { if (f === 0) c.v = vT > .25 && o.env.sitio(M, x0 - .1, x1 + .1, vT + .9) ? vT : 0; terraza(M, P, x0, x1, z, h1, rico, f, c.v, f === nf - 1, z + fh); continue; }
    if (t === 'M' && (P.st === 0 || P.fic) && rico && o.env.sitio(M, c.a + .2, c.b - .2, 1.2)) { if (f === 0) mirador(M, P, c.a + .2, c.b - .2, z0, nf, fh); continue; }
    if (t === 'J') { if (f === 0) celosia(M, P, x0, x1, z0, z0 + nf * fh); continue; }
    const id = st === 0 || (ep <= 1 && P.seed % 3) ? POS : t === 'B' || t === 'F' || t === 'M' ? BAL : VEN; if (t === 'F' && rico) baranda(M, P, x0 - .05, x1 + .05, 0, .09, h0, 0, false, 1); ventana(M, P, x0, x1, h0, h1, 0, id, { alf: t === 'W' && rico, rec: rico && P.rec, det: t === 'w' ? 1 : 0 }); if (t === 'N' && rico) baranda(M, P, x0 - .05, x1 + .05, 0, .07, h0 - .05, 0, false, .85);
    if (rico && t === 'W' && P.pt > .1 && R() < P.pt * .35) toldo(M, x0 - .12, x1 + .12, 0, h1 + .12, .55, .8, R() < .8 ? P.tol : de(TOLDO), P.ray ? 8 : 0);
    if (t === 'W' && R() < P.pac) aire(M, x0 + .4 + R() * Math.max(0, x1 - x0 - .8), 0, h0 - .72); if (P.esc && t === 'W') contra(M, P, x0, x1, h0, h1);
  }
  // balcones volados, corridos cuando hay varios seguidos
  if (rico) for (let q = 0; q < n; q++) { if (T[q].t !== 'B') continue; let e = q; while (e + 1 < n && T[e + 1].t === 'B' && P.corr) e++; const un = e === q, s0 = un ? T[q].x0 - (st === 0 || ep <= 1 ? .22 : .35) : T[q].a + .15, s1 = un ? T[q].x1 + (st === 0 || ep <= 1 ? .22 : .35) : T[e].b - .15, d = Math.min(P.vol, o.vmax ?? 9); if (d < .3 || !o.env.sitio(M, s0, s1, d + .5)) { for (let k = q; k <= e; k++) for (let f = 0; f < nf; f++) baranda(M, P, T[k].x0 - .06, T[k].x1 + .06, 0, .1, z0 + f * fh + .02, 0, false, 1); q = e; continue; }
    for (let f = 0; f < nf; f++) { const z = z0 + f * fh; losa(M, P, s0, s1, d, z + .02, st === 0 || ep <= 1 ? .12 : .22); if (st !== 0 && ep > 1 && R() < P.cie * .8) { cierro(M, P, s0, s1, d, z + .02, f === nf - 1 ? z + 2.55 : z + fh - .2, P.baran === 1 ? 1 : P.baran === 2 ? .5 : .95); if (f === nf - 1) losa(M, P, s0, s1, d + .05, z + 2.65, .1); continue; } baranda(M, P, s0, s1, 0, d, z + .02, P.baran, true, 1); if (st === 0 || ep <= 1) continue;
      for (let k = q; k <= e; k++) { const c = T[k], r = R(); if (r < P.pt) { const a = Math.max(s0, c.x0 - .3) + .04, b = Math.min(s1, c.x1 + .3) - .04; if (f < nf - 1 && R() < .7) lona(M, P, a, b, d - .02, z + fh - .2, fh); else toldo(M, a, b, .02, z + 2.62, R() < .5 ? d + .15 : .55, .6 + R() * .7, R() < .85 ? P.tol : de(TOLDO), P.ray ? 8 : 0); } else if (r > 1 - P.pac * 1.4) aire(M, c.b - .75 > c.x1 + .3 ? Math.min(c.b, s1) - .5 : c.x0 + .3, .05, z + .05); else if (R() < .1) plantas(M, s0 + .2, Math.min(s1, s0 + 1.6), d - .13, z + (P.baran === 1 ? 1.02 : .9)); } }
    q = e; }
}
/** celosía de escalera: paño de piezas caladas de hormigón, de arriba abajo */
function celosia(M, P, s0, s1, z0, z1) { M.m(LISO, [58, 55, 50], 1); M.cara(s0, s1, -.22, z0, z1); derrame(M, HORM, s0, s1, z0, z1, 0, .22, false); M.m(REJA, [206, 199, 184], 48059); M.grupo(1); for (let z = z0; z < z1 - .05; z += 3) M.panel(s0, s1, -.03, z, Math.min(z1, z + 3)); }
function plantas(M, s0, s1, d, z) { M.grupo(0); M.m(MET, [150, 84, 58]); M.caja(s0, s1, d - .1, d + .1, z - .16, z, 63); M.m(PLANTA, de(PAL('#5c7a3a #6d8a45 #4d6b38 #7c8a4a')), S16()); M.caja(s0 - .03, s1 + .03, d - .14, d + .16, z, z + .22 + R() * .2, 31); M.grupo(1); }
function contra(M, P, x0, x1, h0, h1) { const w = (x1 - x0) / 2; M.m(PMET, P.cesc || (P.cesc = de([hx('#5a3a28'), hx('#3f5e48'), hx('#e9e5da'), hx('#4a6b80'), hx('#7a4f34')])), 5); for (const [a, b] of [[x0 - w - .02, x0 - .02], [x1 + .02, x1 + w + .02]]) { M.panel(a, b, .05, h0, h1); M.grupo(0); M.lado(a, 0, .05, h0, h1, -1); M.lado(b, 0, .05, h0, h1, 1); M.grupo(1); } }
/** terraza metida en el volumen: fondo con cristalera, techo, suelo y antepecho */
function terraza(M, P, s0, s1, z, z1, rico, f, v = 0, ult = false, zt = z1) {
  const D = v ? .85 : P.ep === 5 ? 1.7 : 1.25, w = s1 - s0, pw = Math.min(P.bw || 1.8, w - .4), dr = (P.seed >> 4) & 1, a = dr ? s1 - .2 - pw : s0 + .2, b = a + pw, zp = z + 2.2, F = rico && P.muro[0] === LAD && P.seed & 32 ? [ENF, P.claro, 0, 0] : P.muro;
  M.m(...F); M.lado(s0, -D, 0, z, z1, 1); M.lado(s1, -D, 0, z, z1, -1); muro(M, [{ s0, s1: a, m: F }, { s0: a, s1: b, m: F, h: [[z, zp]], t: 1 }, { s0: b, s1, m: F }], z, z1, -D); M.m(BAL, P.marco, sven(P)); M.panel(a, b, -D - .02, z, zp); M.m(LISO, BLANCO, 1); M.tapa(s0, s1, -D, 0, z1, -1); M.m(LISO, P.suelo || [170, 140, 118], 4); M.tapa(s0, s1, -D, 0, z, 1);
  const cie = R() < P.cie, tb = P.baran === 3 && cie ? 2 : P.baran, hp = tb === 1 ? 1 : tb === 2 ? .5 : 0;
  if (v) { // semisaliente: la losa asoma por delante de la fachada con su canto, y la baranda da la vuelta
    const e0 = s0 - .1, e1 = s1 + .1; losa(M, P, e0, e1, v, z + .02, .24); if (ult) losa(M, P, e0, e1, v, zt, .2);
    if (cie) cierro(M, P, e0, e1, v, z + .02, zt - .2, hp || .95); else baranda(M, P, e0, e1, 0, v, z + .02, tb, true, 1);
    const r = R(); if (!cie && r < P.pt * 1.15) lona(M, P, e0 + .03, e1 - .03, v - .02, zt - .22, zt - z); else if (r > 1 - P.pac * 1.3) { if (cie) aire(M, dr ? s0 + .7 : s1 - .7, v, z + .22); else aire(M, dr ? s0 + .6 : s1 - .6, -D, z + .1); } else if (!cie && R() < .12) plantas(M, s0 + .2, s0 + 1.4, v - .06, z + (tb === 1 ? 1.03 : .92)); return; }
  if (cie) { const k = hp || .95; M.m(...P.peto); M.caja(s0, s1, -.1, 0, z, z + k, 19); M.m(GAL, R() < .6 ? MARCO[0] : de(MARCO), sven(P, R() * 4 | 0)); M.panel(s0, s1, -.05, z + k, z1); return; }
  baranda(M, P, s0, s1, -.3, 0, z, tb, false, 1); if (!rico) { if (R() < P.pac * 1.5) aire(M, s0 + .6, -D, z + .1); return; }
  const r = R(); if (r < P.pt * 1.1) lona(M, P, s0 + .03, s1 - .03, -.02, z1 - .02, z1 - z); else if (r > 1 - P.pac) aire(M, dr ? s0 + .6 : s1 - .6, -D, z + .1); else if (R() < .12) plantas(M, s0 + .2, s0 + 1.4, -.05, z + (tb === 1 ? 1.02 : .9));
}
/** mirador de madera del casco: caja acristalada continua entre plantas */
function mirador(M, P, s0, s1, z0, nf, fh) {
  const d = .62, c = P.cmir || (P.cmir = de([[238, 234, 224], [238, 234, 224], [110, 74, 48], [66, 88, 70], [150, 142, 128]])), n = nf > 2 ? nf - (P.seed & 1) : nf, N = Math.max(1, n); M.m(LISO, P.rec || BLANCO, 2); M.grupo(3); M.caja(s0 - .08, s1 + .08, 0, d + .08, z0 - .16, z0 + .02, 61);
  for (let f = 0; f < N; f++) { M.grupo(3); const z = z0 + f * fh + .02, e = z0 + (f + 1) * fh; M.m(LISO, c, 2); M.caja(s0, s1, 0, d, z, z + .72, 13); M.caja(s0, s1, 0, d, e - .42, e + .02, 13); M.grupo(1); M.m(GAL, c, sven(P, 4)); M.panel(s0, s1, d - .02, z + .72, e - .42); M.panelL(s0 + .02, 0, d, z + .72, e - .42, -1); M.panelL(s1 - .02, 0, d, z + .72, e - .42, 1); M.grupo(0); M.m(LISO, c, 2); M.caja(s0 - .04, s1 + .04, 0, d + .04, e - .1, e + .02, 61); }
  M.grupo(1); const zt = z0 + N * fh; M.m(LISO, P.rec || BLANCO, 2); M.caja(s0 - .12, s1 + .12, 0, d + .12, zt + .02, zt + .14, 61); if (N < nf) baranda(M, { ...P, bar: 1 }, s0, s1, 0, d + .05, zt + .14, 0, true, .9);
}

/** planta baja de bloque: portal, locales, garajes. rot = rótulos reales de esta pared [{s,w,c,i}]; suelo(s,d) = rasante sobre la base */
function baja(M, P, L, kd, gh, rot, suelo, pr, env) {
  const base = P.baja || P.muro, calle = kd === 1 || kd === 4; if (L < 1.6) { M.m(...base); M.cara(0, L, 0, -1.3, gh); return; }
  const its = [], libre = (a, b) => a >= .3 && b <= L - .3 && its.every(i => b + .3 <= i.a || a - .3 >= i.b); // huecos ya reservados
  if (calle) {
    for (const r of rot) { const w = Math.max(2.4, Math.min(5.4, r.w + .3 + R() * .8)); let a = Math.max(.3, Math.min(L - .3 - w, r.s - w / 2)), b = Math.min(L - .3, a + w); for (const i of its) if (b + .3 > i.a && a - .3 < i.b) { if (r.s < (i.a + i.b) / 2) b = i.a - .3; else a = i.b + .3; } if (b - a > 1.5) its.push({ a, b, t: 'L', c: r.c, r }); }
    if (pr || L > 24) { const w = P.ep <= 1 ? 1.5 : de([1.7, 2.1, 2.5]); for (const k of [.5, .3, .7, .15, .85, .4, .6, .05, .95, .22, .78]) { const a = Math.max(.6, Math.min(L - w - .6, L * k - w / 2)); if (libre(a - .4, a + w + .4)) { its.push({ a, b: a + w, t: 'P' }); break; } } }
    if (P.ep >= 2 && P.fl > 3 && L > 11 && R() < .55) { const a = R() < .5 ? .6 : L - 3.8; if (libre(a, a + 3.1)) its.push({ a, b: a + 3.1, t: 'G' }); }
    its.sort((p, q) => p.a - q.a); let s = .3; const nue = []; const com = P.com ?? (P.ep >= 2 && P.fl >= 4 ? [.4, .68, .88, .97] : [.08, .25, .5, .8])[P.vc], cer = [.74, .55, .33, .13][P.vc], /* locales echados: pocos donde hay vida, casi todos en calle muerta */ rell = (a, b) => { const l = b - a; if (l < 1.5) return; const n = Math.max(1, Math.round(l / de([3.4, 4.2, 5]))), w = l / n; for (let k = 0; k < n; k++) { const x = a + k * w + .25, y = a + (k + 1) * w - .25; if (y - x < 1.1) continue; if (R() < com && y - x > 2) { const r = R(); nue.push({ a: x, b: y, t: r < cer ? 'X' : r < cer + .06 && y - x < 3.8 ? 'Z' : r < cer + (1 - cer) * .75 ? 'L' : 'O', c: 0 }); } else { const c = (x + y) / 2, v = Math.min(1.3, y - x); nue.push({ a: c - v / 2, b: c + v / 2, t: 'W' }); } } };
    for (const i of its) { rell(s, i.a - .1); s = i.b + .1; } rell(s, L - .3); its.push(...nue); its.sort((p, q) => p.a - q.a);
  } else { const n = Math.max(1, Math.round(L / 4)); for (let k = 0; k < n; k++) { const c = (k + .5) * L / n, r = R(); if (r < .55) its.push({ a: c - .5, b: c + .5, t: 'w' }); else if (r < .7 && L > 3) its.push({ a: c - .45, b: c + .45, t: 'D' }); } }
  if (calle && P.vc > 1) { // calle de tiendas: los escaparates se tocan casi unos con otros, sólo queda el machón
    for (let k = 0; k < its.length; k++) { const i = its[k]; if (!'LXO'.includes(i.t)) continue; const p = its[k - 1], q = its[k + 1], a = p ? p.b + ('LXO'.includes(p.t) ? .34 : .5) : .34, b = q ? 'LXO'.includes(q.t) ? (q.a + i.b) / 2 - .17 : q.a - .5 : L - .34, m = P.vc > 2 ? 1.7 : .8; if (a < i.a) i.a = Math.max(a, i.a - m); if (b > i.b) i.b = Math.min(b, i.b + m); } }
  const segs = []; let s = 0, zR = gh - .95;
  for (const i of its) { const g = Math.max(-.6, suelo((i.a + i.b) / 2, .5)); i.g = g; const hd = gh - .3; let z0 = g + .02, z1 = i.t === 'P' ? g + (P.ep <= 1 ? 2.9 : 2.7) : i.t === 'G' ? g + 2.6 : i.t === 'W' ? g + 2.45 : i.t === 'w' ? g + 2.5 : i.t === 'D' ? g + 2.15 : Math.max(g + 2.5, zR); z1 = Math.min(z1, hd); if (i.t === 'W') z0 = g + 1.15; if (i.t === 'w') z0 = g + 1.7; if (i.t === 'O') z0 = g + .5; if (z1 - z0 < .6) { i.x = 1; continue; } i.z0 = z0; i.z1 = z1; segs.push({ s0: s, s1: i.a, m: base }, { s0: i.a, s1: i.b, m: base, h: [[z0, z1]] }); s = i.b; }
  segs.push({ s0: s, s1: L, m: base }); muro(M, segs, -1.3, gh);
  for (const i of its) if (!i.x) { const { a, b, z0, z1, g } = i, w = b - a;
    if (i.t === 'P') { const c = P.cpor || (P.cpor = de(PAL('#d6cfc2 #7a5a4c #8c8880 #5c5a58 #cdbfa6 #a98d78'))), D = P.ep <= 1 ? .3 : .55, k = .28; derrame(M, c, a, b, z0 - .2, z1, 0, D); hoja(M, PORTAL, P.st === 0 || P.ep <= 1 ? MARCO[3] : de([MARCO[0], MARCO[1], MARCO[5], MARCO[1]]), sven(P, P.ep <= 1 ? 1 : R() * 3 | 0), a, b, D, z0 + .1, z1); M.m(APL, c, S16(), 0); M.cara(a - k, a, .03, z0 - .5, z1 + k); M.cara(b, b + k, .03, z0 - .5, z1 + k); M.cara(a, b, .03, z1, z1 + k); M.lado(a - k, 0, .03, z0 - .5, z1 + k, -1); M.lado(b + k, 0, .03, z0 - .5, z1 + k, 1); M.tapa(a - k, b + k, 0, .03, z1 + k, 1); M.m(LISO, c, 4); M.caja(a, b, -D, .05, z0 - .5, z0 + .1, 29); if (P.ep >= 2 && P.fl > 3 && P.seed % 3 === 0) { M.m(LISO, P.canto, 2); M.caja(a - .4, b + .4, 0, .8, z1 + .3, z1 + .45, 61); } }
    else if (i.t === 'L' || i.t === 'X' || i.t === 'O') { const D = .14, cer = i.t === 'X'; derrame(M, osc(base[1], .92), a, b, z0, z1, 0, D); if (cer && P.ep <= 3 && R() < .16) { hoja(M, ESC, MARCO[0], (R() * 1024 | 0) << 6 | i.c, a, b, D + .1, z0, z1); M.m(REJA, de(PAL('#7d7f80 #5f4a3a #9a9a96 #4c5a50')), 48060); M.panel(a, b, -.05, z0, z1); } /* reja de tijera corrida */ else if (cer) { hoja(M, PMET, de(PAL('#a9a9a4 #8d9294 #b7b2a6 #6f7c84 #c5c0b2 #7b6a58')), (S16() & ~7) | (R() < .4 ? 2 : 1), a, b, D, z0, z1); } else { hoja(M, ESC, de(P.vc > 1 ? [MARCO[5], MARCO[1], [38, 38, 38], [30, 30, 31], MARCO[0], [58, 50, 44]] : [MARCO[0], MARCO[1], MARCO[5], MARCO[2], [38, 38, 38]]), (R() * 1024 | 0) << 6 | (i.t === 'O' ? 12 : i.c), a, b, D, z0, z1); }
      // portada: recercado de chapa, mármol o madera que abraza el hueco y sube hasta el forjado; en calle de tiendas la llevan casi todos
      const zd = gh - .22, por = zd - z1 > .35 && R() < [.12, .25, .55, .8][P.vc], cp = por && de(P.vc > 1 ? PORTADA : PORTADA.slice(4)), ma = por && cp[0] + cp[1] + cp[2] > 330 && R() < .6, ka = Math.min(.3, a - .02), kb = Math.min(.3, L - b - .02);
      if (por) { if (ma) M.m(APL, cp, S16(), 0); else M.m(MET, cp); const u = Math.max(.1, Math.min(ka, .17)), v = Math.max(.1, Math.min(kb, .17)); M.caja(a - u, a, 0, .07, z0 - .3, zd, 31); M.caja(b, b + v, 0, .07, z0 - .3, zd, 31); M.caja(a, b, 0, .09, z1, zd, 63); }
      const tl = r => { const vi = P.vc > 1, dp = i.c === 2 ? vi ? 1.7 : 1.15 : .95; toldo(M, a - .05, b + .05, .11, i.r ? i.r.z - M.B - .32 : z1 + .1, dp, i.c === 2 ? .5 : .4, de(TOLDO), r < .4 ? 8 : 0); };
      if (i.r) { const cr = por && !ma ? R() < .6 ? cp : osc(cp, .7) : de(PAL('#2b2b2b #e6e2d8 #5b2a2a #24445e #6b6258 #3d5a45')), z = por ? Math.min((z1 + zd) / 2 + .02, zd - .32) : Math.min(z1 + .42, gh - .3), d = por ? .1 : 0; M.m(MET, cr); const wr = Math.min(5.2, Math.max(1.4, i.r.w * .92)) / 2 + .1, c = Math.max(wr + .02, Math.min(L - wr - .02, i.r.s)); M.caja(c - wr, c + wr, 0, .11, z - .33, z + .33, 61); void d; i.r.z = M.B + z; if (!cer && R() < (i.c === 2 ? [.45, .45, .55, .6] : [.14, .14, .2, .22])[P.vc]) tl(R()); }
      else if (!por && !cer && R() < .6) { M.m(MET, de(PAL('#c9c4b8 #54504a #e4e0d6 #7d766a'))); M.caja(a, b, 0, .06, z1 + .08, Math.min(gh - .2, z1 + .7), 61); } if (!i.r && !por && R() < .2) aire(M, b - .5, .02, Math.min(gh - .75, z1 + .12)); }
    else if (i.t === 'Z') { P.seed & 1 ? M.m(LAD, [168, 128, 100], S16() & ~15, 0) : M.m(ENF, [172, 162, 148], S16() & ~15, 0); M.grupo(0); M.cara(a, b, -.06, z0 - .3, z1); M.grupo(2); M.cara(a, b, .12, z0, z1); M.grupo(1); derrame(M, osc(base[1], .8), a, b, z0, z1, 0, .06, false); } // local tapiado, a la espera de inquilino
    else if (i.t === 'G') { derrame(M, osc(base[1], .92), a, b, z0, z1, 0, .2); hoja(M, GAR, de(PAL('#8f938f #6f5a48 #b9b6ab #5e6c62 #7c8184')), sven(P), a, b, .2, z0, z1); }
    else if (i.t === 'D') { derrame(M, osc(base[1], .92), a, b, z0, z1, 0, .12); hoja(M, PMAD, de(PAL('#8b8d8c #6a4a34 #5f6d62')), sven(P, 2), a, b, .12, z0, z1); }
    else ventana(M, P, a, b, z0, z1, 0, P.st === 0 ? POS : VEN, { reja: i.t === 'W', alf: i.t === 'W', det: i.t === 'w' ? 1 : 0, rec: P.rec }); void w; void g;
  }
}

/** bajo con soportal: los locales, tres metros adentro; delante, pilares, viga y techo */
function soportal(M, P, L, kd, gh, rot, suelo, pr, env) {
  const D = 2.9, { x, y } = M, base = P.baja || P.muro, gs = s => Math.max(-.6, suelo(s, .5)), n = Math.max(1, Math.round((L - .6) / 4.8)), zv = gh - .55; M.x -= M.nx * D; M.y -= M.ny * D; baja(M, P, L, kd, gh, [], s => suelo(s, .5), pr, env); M.x = x; M.y = y; M.grupo(1);
  M.m(...P.muro); M.cara(0, L, 0, zv, gh); M.m(LISO, BLANCO, 1); M.tapa(0, L, -D, 0, gh - .03, -1); M.dorso(0, L, -.3, zv, gh); M.tapa(0, L, -.3, 0, zv, -1); M.m(...base); M.lado(0, -D, 0, -1.3, gh, 1); M.lado(L, -D, 0, -1.3, gh, -1);
  M.m(LISO, [112, 102, 94], 4); for (let k = 0; k < n; k++) M.tapa(L * k / n, L * (k + 1) / n, -D, 0, gs(L * (k + .5) / n) + .03, 1);
  M.m(LISO, mezcla(P.W, [128, 120, 112], .45), 2); for (let k = 0; k <= n; k++) { const c = .28 + (L - .56) * k / n; M.caja(c - .28, c + .28, -.52, 0, -1.3, zv, 15); }
  for (const r of rot) { M.m(MET, de(PAL('#2b2b2b #e6e2d8 #24445e #6b6258'))); const w = Math.min(5.2, Math.max(1.4, r.w * .92)) / 2 + .1; M.caja(Math.max(.02, r.s - w), Math.min(L - .02, r.s + w), 0, .11, zv - .12, zv + .5, 61); r.z = M.B + zv + .19; }
}

/** casa: chalé (st 3), casa de pueblo o adosado (st 5). pr = fachada principal */
function casa(M, P, L, kd, gh, fh, HT, pr, rot, suelo, env, ultima) {
  const { ep, st, fl } = P, calle = kd === 1 || kd === 4; if (rot.length && st === 5 && L < 26) { baja(M, P, L, kd, gh - .1, rot, suelo, pr, env); if (fl > 1) altas(M, P, L, kd, gh - .1, fl - 1, fh, HT, 0, { vmax: 1, env }); else { M.m(...P.muro); M.cara(0, L, 0, gh - .1, HT); } return; }
  if (L < 1.5) { M.m(...P.muro); M.cara(0, L, 0, -1.3, HT); return; }
  const noble = pr || (st === 3 && L > 6) || (st === 5 && calle), m = Math.min(.5, L * .1), kv = P.fic === 2 && noble && !P.paso && P.pat ? P.pat.length + (fl === 1 && pr ? 1 : 0) : 0, kc = kv > 1 && (L - 2 * m) / kv > 2 && (L - 2 * m) / kv < 5.6 ? kv : 0, /* con ficha propia, tantos huecos como se contaron en la foto (en las de una planta, más la puerta) */ hil = !kc && st === 5 && calle && L > 13 ? Math.round(L / (ep >= 3 ? 6.6 : 7.6)) : 0, n = kc || (hil ? hil * 2 : Math.max(1, Math.round((L - 2 * m) / P.pas))), cw = (L - 2 * m) / n, cols = []; // hil: hilera de dúplex, una puerta y un garaje por casa
  const pd = pr ? n > 2 ? 1 + (P.seed % (n - 2)) : P.seed % n : -1, garL = pr && ep >= 2 && calle && n > 1 && (st === 5 ? L > 6 && (P.seed >> 3) % 5 < (ep >= 3 ? 4 : 2) : L > 9 && (P.seed >> 3) % 3 === 0) ? (pd > n / 2 ? 0 : n - 1) : -1;
  const esP = q => hil ? ((q >> 1) & 1 ? (q & 1) === 0 : (q & 1) === 1) : q === pd, esG = q => hil ? !esP(q) && ep >= 2 && ((P.seed >> 3) + (q >> 1)) % 4 > 0 : q === garL;
  // porche: sólo si cabe delante sin pisar calle
  let por = null; if (st === 3 && ep >= 1 && noble && L > 4.6 && (pr || (P.seed + (L * 7 | 0)) % 3 === 0)) { const D = U(2.2, 3), a = pr ? Math.max(.25, m + Math.max(0, pd - 1) * cw) : .4, b = Math.min(L - .25, a + Math.min(L - .5, Math.max(cw * 2, U(4, 7.5)))); if (env.cabe(M, a, b, D + .5) && env.sitio(M, a - .2, b + .2, D + .5)) por = { a, b, D }; }
  for (let q = 0; q < n; q++) { const a = m + q * cw, b = a + cw, c = (a + b) / 2, h = []; let W = Math.min(P.ww, cw - .5); const gs = Math.max(-.4, suelo(c, .6)), g0 = Math.max(gs, P.dz - .3), cs = { a, b, h, k: [] };
    for (let f = 0; f < fl; f++) { let z = f === 0 ? g0 : gh + (f - 1) * fh; let k = 'W'; const r = R();
      if (f === 0) { if (esP(q)) { k = 'P'; z = Math.max(gs, P.dz - .5); } else if (esG(q)) { k = 'G'; z = gs; } else if (por && c > por.a && c < por.b) k = r < .7 ? 'B' : 'W'; else if (!noble) k = r < .12 ? '-' : r < .4 ? 'w' : 'W'; else if (st === 3 && r < .12) k = 'w'; }
      else if (por && !P.pteja && c > por.a && c < por.b) k = 'B'; else if (hil) k = esP(q) === (ep !== 3) ? 'V' : 'W'; else if (noble && P.fic) { const l = letra(P, q, n); k = l === 'T' && cw > 2.3 && fh > 2.4 ? 'T' : l === 'B' || l === 'T' || l === 'M' || l === 'F' ? 'V' : l === 'w' || l === 'N' ? 'w' : 'W'; } else if (noble && (st === 5 || pr)) k = r < (ep <= 1 ? .7 : .4) ? 'V' : 'W'; else if (!noble) k = r < .12 ? '-' : r < .4 ? 'w' : 'W'; else k = r < .15 ? 'w' : 'W';
      const w = k === 'T' ? cw - .3 : k === 'P' ? Math.min(cw - .4, ep >= 3 ? 1.1 : 1) : k === 'G' ? Math.min(cw - .3, 2.8) : k === 'w' ? .7 : k === 'B' || k === 'V' ? Math.min(P.bw, cw - .5) : W; if (k !== '-') cs.k.push({ k, f, a: c - w / 2, b: c + w / 2, z0: k === 'T' ? z + .02 : k === 'P' || k === 'G' ? z + .06 : k === 'B' || k === 'V' ? z + .06 : k === 'w' ? z + 1.35 : z + P.sill + (f === 0 && ep <= 1 && st === 5 ? .1 : 0), z1: 0 }); const e = cs.k[cs.k.length - 1]; if (e && e.f === f) e.z1 = Math.min(f === 0 ? gh - .25 : HT - .3, k === 'T' ? z + fh - .42 : k === 'P' ? z + 2.25 : k === 'G' ? z + 2.4 : k === 'B' || k === 'V' ? z + 2.25 : k === 'w' ? z + 2.15 : e.z0 + P.wh); }
    cols.push(cs); }
  // cada planta puede tener anchos distintos: se resuelve por franjas horizontales
  const cor = [-1.3]; for (let f = 1; f < fl; f++) cor.push(gh + (f - 1) * fh - .05); cor.push(HT);
  for (let f = 0; f < fl; f++) { const sg = []; let s = 0; for (const c of cols) { const pm = P.panel && ((hil ? esP(cols.indexOf(c)) : c === cols[pd]) || (!hil && pd < 0 && c === cols[0] && noble)) ? P.panel : f === 0 && P.mb || P.muro, m0 = f === 0 && P.mb || P.muro, e = c.k.find(k => k.f === f && k.z1 - k.z0 > .5); sg.push({ s0: s, s1: c.a, m: m0 }); if (e) sg.push({ s0: c.a, s1: e.a, m: pm }, { s0: e.a, s1: e.b, m: pm, h: [[e.z0, e.z1]], t: e.k === 'T' }, { s0: e.b, s1: c.b, m: pm }); else sg.push({ s0: c.a, s1: c.b, m: pm }); s = c.b; } sg.push({ s0: s, s1: L, m: f === 0 && P.mb || P.muro }); muro(M, sg, cor[f], cor[f + 1]); }
  // balcón corrido de casa: los de la misma planta, seguidos, comparten losa y baranda; si es toda la fachada, de punta a punta
  if (P.corr && noble) for (let f = 1; f < fl; f++) for (let q = 0; q < n; q++) { const V = c => cols[c] && cols[c].k.find(k => k.f === f && k.k === 'V' && k.z1 - k.z0 > .5); if (!V(q)) continue; let r = q; while (V(r + 1)) r++; if (r === q) continue; const d = P.vol, s0 = q ? V(q).a - .35 : .06, s1 = r < n - 1 ? V(r).b + .35 : L - .06, z = V(q).z0 - .02; if (env.sitio(M, s0 + .3, s1 - .3, d + .5)) { losa(M, P, s0, s1, d, z, .2); baranda(M, P, s0, s1, 0, d, z, P.baran, true, .98); for (let c = q; c <= r; c++) { const e = V(c); e.cor = 1; if (R() < P.pt) toldo(M, e.a - .2, e.b + .2, 0, e.z1 + .25, 1, .8, P.tol, P.ray ? 8 : 0); } } q = r; }
  for (const c of cols) for (const e of c.k) { if (e.z1 - e.z0 <= .5) continue; const { k, f, a, b, z0, z1 } = e;
    if (k === 'T') { const v = P.tv && env.sitio(M, a - .1, b + .1, P.tv + .9) ? P.tv : 0; terraza(M, P, a, b, z0, z1, true, f, v, f === fl - 1, z1 + .4); continue; } // terraza metida en la fachada: también en casas
    if (k === 'P') { const D = .22; derrame(M, P.jam, a, b, z0, z1, 0, D); hoja(M, PMAD, de(PAL('#6a4028 #57331f #7d5133 #3f4a40 #8a5c3a')), sven(P, ep === 5 ? 3 : R() * 2 | 0), a, b, D, z0, z1); M.m(LISO, P.suelo, 4); if (!por) M.caja(a - .2, b + .2, 0, .32, z0 - .6, z0 - .02, 29); if (P.rec) { M.m(LISO, P.rec, 3); for (const [x, y] of [[a - .14, a], [b, b + .14]]) M.cara(x, y, .03, z0 - .06, z1 + .14); M.cara(a, b, .03, z1, z1 + .14); } if (!por && st === 3) { M.m(TEJA, P.teja, 0); M.rampa(a - .6, b + .6, 0, z1 + .75, .9, z1 + .4, 1); M.m(LISO, P.canto, 1); M.rampa(a - .6, b + .6, 0, z1 + .7, .9, z1 + .35, -1); } }
    else if (k === 'G') { derrame(M, P.jam, a, b, z0 - .3, z1, 0, .2); hoja(M, GAR, de(PAL('#6a4830 #dcd8cc #8d8f8c #7d5638 #55606a')), sven(P), a, b, .2, z0 - .04, z1); }
    else { const id = ep <= 1 && P.seed & 1 ? POS : k === 'B' || k === 'V' ? BAL : VEN; ventana(M, P, a, b, z0, z1, 0, id, { alf: k === 'W', rec: noble && P.rec, reja: f === 0 && !(por && a > por.a && b < por.b && k === 'B') && ep < 5, det: k === 'w' ? 1 : 0 }); if (P.esc && k === 'W' && cw > P.ww * 2 + .3) contra(M, P, a, b, z0, z1); if (k === 'V' && noble && !e.cor && env.sitio(M, a - .3, b + .3, P.vol + .7)) { const d = P.vol, s0 = a - .3, s1 = b + .3; losa(M, P, s0, s1, d, z0 - .02, .14); baranda(M, P, s0, s1, 0, d, z0 - .02, P.baran, true, .98); if (R() < P.pt) toldo(M, a - .2, b + .2, 0, z1 + .25, 1, .8, P.tol, P.ray ? 8 : 0); }
      else if (k === 'V') baranda(M, P, a - .06, b + .06, 0, .1, z0, 0, false, .98); if (k !== 'V' && k !== 'B' && R() < P.pac) aire(M, (a + b) / 2, 0, f ? z0 - .7 : z1 + .1); if (f === 0 && k === 'B' && ep <= 2 && st === 5 && R() < .35) { M.m(PMET, [70, 104, 72], 6); M.panel(a - .05, b + .05, .09, z0 + .9, z1 + .1); } }
  }
  if (hil) { M.m(MET, [186, 184, 176]); for (let q = 1; q < hil; q++) { const x = m + q * 2 * cw; M.caja(x - .05, x + .05, 0, .1, -.3, HT - .2, 3); } } // bajantes entre casas
  if (por) { const g0 = Math.max(-.4, P.dz - .3, suelo((por.a + por.b) / 2, .6)), zt = gh - .22, zc = porche(M, P, por.a, por.b, por.D, g0, zt, { arco: P.arco, teja: P.pteja, terraza: fl > 1, fino: ep === 5 }); void zc; }
  if (st === 5 && ep <= 1 && calle && !ultima) { M.m(LISO, P.canto, 2); M.caja(0, L, 0, .16, HT - .18, HT, 61); M.caja(0, L, 0, .08, HT - .3, HT - .18, 13); }
}

/** nave: chapa o bloque, portones, ventanas corridas altas y franja de color */
function nave(M, P, L, kd, H, HT, pr, rot, suelo, env) {
  const s0 = P.seed, calle = kd === 1 || kd === 4, hz = s0 % 3 ? 1.1 : 2.6, sup = s0 % 4 === 0 ? [BLO, [190, 184, 172], S16(), P.hp] : [CHA, P.W, s0 & 7, P.hp], inf = s0 % 3 ? [BLO, [178, 173, 163], S16(), P.hp] : [BLO, [196, 190, 178], S16(), P.hp];
  if (L < 3) { M.m(...sup); M.cara(0, L, 0, -1.3, HT); return; } const n = Math.max(1, Math.round(L / 6)), cw = L / n, seg = [], hue = []; let s = 0; const zp = Math.min(4.4, H - 1), fr = calle && s0 % 3 === 1 ? de(PAL('#2f5d88 #a43c2e #2c6a4a #d08a36 #4d5358')) : null;
  for (let q = 0; q < n; q++) { const c = (q + .5) * cw, g = Math.max(-.6, suelo(c, .6)), rt = rot.find(r => Math.abs(r.s - c) < cw / 2); let t = calle ? rt ? 'L' : (q + s0) % 3 === 0 || (pr && q === n >> 1) ? 'G' : (q + s0) % 3 === 1 ? 'D' : '-' : (q + s0) % 5 === 0 ? 'G' : '-'; const w = t === 'G' ? Math.min(4.4, cw - .8) : t === 'L' ? Math.min(5, cw - .5) : 1; if (t === '-' || cw < 2.6) continue; const a = c - w / 2, b = c + w / 2, z0 = g + .02, z1 = t === 'G' ? Math.max(g + 2.8, zp) : t === 'L' ? g + 2.8 : g + 2.1; hue.push({ t, a, b, z0, z1, rt }); seg.push({ s0: s, s1: a, h: null }, { s0: a, s1: b, h: [[z0, z1]] }); s = b; }
  seg.push({ s0: s, s1: L }); const tr = (z0, z1, m) => { M.m(...m); for (const e of seg) { if (e.s1 - e.s0 < .01) continue; if (!e.h) { M.cara(e.s0 - .006, e.s1 + .006, 0, z0, z1); continue; } const [a, b] = e.h[0]; if (a > z0) M.cara(e.s0, e.s1, 0, z0, Math.min(z1, a)); if (b < z1) M.cara(e.s0, e.s1, 0, Math.max(z0, b), z1); } };
  tr(-1.3, hz, inf); if (HT > hz) tr(hz, HT, sup); if (fr) { M.m(MET, fr); M.caja(0, L, 0, .06, HT - .75, HT - .05, 61); }
  for (const h of hue) { derrame(M, HORM, h.a, h.b, h.z0, h.z1, 0, .16); if (h.t === 'G') { hoja(M, GAR, de(PAL('#8d989e #3f5f7c #a9aaa4 #9c4a38 #5a6b5e')), (S16() & ~63) | 8, h.a, h.b, .16, h.z0, h.z1); if (!calle || s0 % 5 === 0) { M.m(MET, [120, 124, 126]); M.caja(h.a - .5, h.b + .5, 0, 1.3, h.z1 + .25, h.z1 + .4, 61); } } else if (h.t === 'L') { hoja(M, ESC, MARCO[0], (R() * 1024 | 0) << 6 | h.rt.c, h.a, h.b, .16, h.z0, h.z1); const z = h.z1 + .5; h.rt.z = M.B + z; M.m(MET, [225, 224, 218]); M.caja(h.a, h.b, 0, .11, z - .38, z + .38, 61); } else { hoja(M, PMAD, [120, 126, 128], sven(P, 2), h.a, h.b, .16, h.z0, h.z1); } }
  if (H > 5.5) { M.m(GAL, MARCO[0], sven(P, 1)); for (let q = 0; q < n; q++) if ((q + s0) % 2) M.panel((q + .5) * cw - cw * .36, (q + .5) * cw + cw * .36, .03, H - 1.75, H - .95); }
}
/** oficinas: muro cortina con forjados marcados sobre bajo de piedra */
function oficina(M, P, L, kd, gh, fh, HT, rot, suelo, pr, env) {
  P.baja = P.zoc; baja(M, P, L, kd, gh, rot, suelo, pr, env); if (L < 2 || kd === 2 && P.seed & 1) { M.m(...P.muro); M.cara(0, L, 0, gh, HT); return; } const c = de([[70, 92, 104], [60, 78, 74], [88, 96, 100]]); M.m(MURO, c, P.seed & 0xffff, P.hp); M.cara(0, L, 0, gh, P.H - .1); M.m(LISO, P.canto, 2); M.caja(0, L, 0, .08, P.H - .1, HT, 61); M.caja(0, L, 0, .12, gh - .2, gh + .06, 61);
}

/** lo que el uso va dejando en la fachada: bajante en la linde, mazos de cable grapados bajo el forjado, cajas de acometida y contadores. Sólo de cerca */
const PVC = PAL('#b9b8b2 #d8d6cf #8b6a52 #9c9a93 #c9bda6 #7d5a48'), CABLE = PAL('#2b2b2b #3a3835 #4a4843 #8f8b82');
function vida(M, P, L, kd, H, gh, suelo, so, vu) {
  const calle = kd === 1 || kd === 4, h = k => ((Math.imul(P.seed * 31 + 101 * k + (L * 10 | 0), 40503) >>> 5) & 1023) / 1024, { ep, st } = P, lado = h(0) < .5; if (L < 2.2) return; M.grupo(0);
  const viejo = ep <= 1 ? 1 : ep === 2 ? .85 : ep === 3 ? .6 : ep === 4 ? .22 : .03;
  if (!vu && h(1) < (calle ? .2 + .45 * viejo : .75)) { // de zinc o cobre en lo antiguo, de plástico en lo demás; a veces la última parte, de fundición
    const c = de(PVC), w = .055, a = lado ? .13 : L - .13, z0 = Math.max(-.3, suelo(a, .3)), z1 = H - .25; M.m(MET, c); if (z1 - z0 > 2) { M.caja(a - w, a + w, 0, .11, z0 + (calle && h(2) < .5 ? 2.1 : .05), z1, 13); if (calle && h(2) < .5) { M.m(MET, [66, 62, 58]); M.caja(a - w - .015, a + w + .015, 0, .13, z0, z0 + 2.1, 29); } M.m(MET, c); for (let z = z0 + 2.6; z < z1 - .5; z += 3) M.caja(a - w - .02, a + w + .02, 0, .125, z, z + .05, 1); }
  }
  if (!calle || so) { M.grupo(1); return; }
  if (h(3) < viejo) { // mazo de cables a la altura del forjado, con sus bajadas
    const c = de(CABLE), z = Math.min(H - .35, gh - (st === 3 || st === 5 ? .33 : .42)) - h(4) * .12, n = h(5) < .45 ? 2 : 1; M.m(MET, c); for (let k = 0; k < n; k++) M.caja(0, L, .005, .04 - k * .012, z - k * .085, z + .045 - k * .095, k ? 1 : 33);
    if (H > gh + 2 && h(6) < .5) { const a = lado ? L - .16 : .16; M.caja(a - .014, a + .014, .005, .035, z, Math.min(H - .3, z + 3 + (h(7) * (H - gh) | 0)), 13); }
    if (h(8) < .5) { const a = .5 + h(9) * (L - 1), g = de([[196, 194, 186], [150, 150, 146], [222, 219, 210]]); M.m(MET, g); M.caja(a - .13, a + .13, 0, .11, z - .14, z + .2, 61); }
  }
  if (L > 3 && h(10) < .3 + .4 * viejo) { const a = lado ? L - .27 : .27, g = suelo(a, .4), casa = st === 3 || st === 5, w = casa ? .15 : .2, z = g + (casa ? 1.05 : .45), t = casa ? .42 : .8; M.m(PMET, h(11) < .5 ? mezcla(P.W, [205, 202, 194], .75) : de([[176, 178, 174], [214, 210, 200], [120, 124, 122]]), 2); if (z > -.6) { M.panel(a - w, a + w, .045, z, z + t); M.m(MET, [150, 148, 142]); M.caja(a - w, a + w, 0, .045, z, z + t, 28); } }
  M.grupo(1);
}

// ---------- mapa de alturas de cubierta
export function buildBuildings(b, list, near, lod, env) {
  const M = new BMesh(near ? 32768 : 65536, env.OX, env.OY), seg = [];
  // rótulos comerciales: a qué pared pertenecen (rejilla de 20 m)
  const rej = new Map(); if (near && env.signs) for (const r of env.signs) { const k = Math.floor(r.x / 20) + '_' + Math.floor(r.y / 20); let l = rej.get(k); if (!l) rej.set(k, l = []); l.push(r); }
  const rotulos = (ax, ay, L, tx, ty) => { const o = [], n = Math.ceil(L / 10), vis = new Set(); for (let i = 0; i <= n; i++) { const X = Math.floor((ax + tx * L * i / n) / 20), Y = Math.floor((ay + ty * L * i / n) / 20); for (let u = -1; u <= 1; u++) for (let w = -1; w <= 1; w++) { const l = rej.get((X + u) + '_' + (Y + w)); if (l && !vis.has(l)) { vis.add(l); for (const r of l) { const dx = r.x - ax, dy = r.y - ay, s = dx * tx + dy * ty, e = dx * ty - dy * tx; if (Math.abs(e) < .25 && s > 0 && s < L && Math.cos(r.a) * ty - Math.sin(r.a) * tx > .9) o.push({ s, w: r.w, c: r.c, get z() { return r.z; }, set z(v) { r.z = v; } }); } } } } return o.sort((p, q) => p.s - q.s); };
  // ocupación a 1 m de los edificios de alrededor: porches y balcones no atraviesan al vecino
  if (near) { const N = 330, gx = env.OX - 40, gy = env.OY - 40, occ = new Uint8Array(N * N), tk = Math.round((env.OY + 7500) / 250) * 40 + Math.round((env.OX + 5000) / 250); for (const dk of [0, 1, -1, 40, -40, 41, 39, -39, -41]) for (const i of (dk ? b.tiles.get(tk + dk) || [] : list)) { const v = b.v0[i], m = b.rl[b.r0[i]]; let y0 = 1e9, y1 = -1e9; for (let k = 0; k < m; k++) { y0 = Math.min(y0, b.Y[v + k]); y1 = Math.max(y1, b.Y[v + k]); } for (let j = Math.max(0, Math.floor(y0 - gy)); j <= Math.min(N - 1, y1 - gy); j++) { const y = gy + j + .5, xs = []; for (let k = 0; k < m; k++) { const q = (k + 1) % m, a = b.Y[v + k], c = b.Y[v + q]; if ((a > y) !== (c > y)) xs.push(b.X[v + k] + (b.X[v + q] - b.X[v + k]) * (y - a) / (c - a)); } xs.sort((p, q) => p - q); for (let q = 0; q + 1 < xs.length; q += 2) for (let x = Math.max(0, Math.ceil(xs[q] - gx - .5)); x <= Math.min(N - 1, xs[q + 1] - gx - .5); x++) occ[j * N + x] = 1; } }
    env.lleno = (x, y) => { const i = Math.floor(x - gx), j = Math.floor(y - gy); return i >= 0 && j >= 0 && i < N && j < N && occ[j * N + i] > 0; }; env.sitio = (M, a, b_, D) => { for (let s = a; s <= b_ + .01; s += Math.max(.5, (b_ - a) / Math.ceil(b_ - a))) for (const d of D > 1.6 ? [D, D * .6, 1] : [D]) if (env.lleno(M.x + M.tx * s + M.nx * d, M.y + M.ty * s + M.ny * d)) return false; return true; }; }
  for (const i of list) {
    const sv = b.st[i], st = sv & 7, ep = Math.min(5, sv >> 3), cR = c565(b.col[i]), lR = cR[0] * .3 + cR[1] * .55 + cR[2] * .15, /* la sombra de la ortofoto no es el color de la azotea */ col = b.roof[i] === 0 && lR < 120 ? mezcla(cR, b.seed[i] % 3 ? [160, 106, 84] : [172, 162, 148], Math.min(.75, (120 - lR) / 60)) : cR, fl = b.fl[i], fg = b.flag[i], seed = b.seed[i], B = b.B[i], T = b.T[i], H = T - B, lm = fg & 1, roof = b.roof[i], v0 = b.v0[i], r0 = b.r0[i], m = b.rl[r0], hp = Math.min(65535, H * 50 | 0);
    if (near) for (let r = r0, v = v0; r < b.r0[i + 1]; v += b.rl[r++]) for (let k = 0; k < b.rl[r]; k++) { const j = (k + 1) % b.rl[r]; if (b.kind[v + k] !== 3) seg.push(b.X[v + k], b.Y[v + k], b.X[v + j], b.Y[v + j], B - 1, T); }
    if (lm) continue; // edificio singular: lo dibuja landmarks.js
    const urbB = st === 0 || st === 1 || st === 2 || st === 6, gh0 = urbB ? 4 : st === 4 ? 3.6 : st === 7 ? 3.7 : 3.1, fh = st === 4 ? 3.6 : st === 7 ? 3.7 : urbB ? 3 : 3.1, at_ = fg & 8, cob = fg & 2;
    const P = programa(st, ep, fl, seed, H), fi = b.fi ? b.fi[i] : 0; if (fi) ficha(P, b.fr, ((fi & 32767) - 1) * 40, fi >> 15); { const e = P.fic === 2 ? false : ep <= 1 ? (seed % 7) / 7 < .5 : ep === 2 && (st === 3 || st === 5) ? seed % 6 === 0 : false; for (const m of [P.muro, P.baja]) if (m && m[0] === ENF) m[2] = m[2] & ~128 | (e ? 128 : 0); } P.H = H; P.vc = b.vc ? b.vc[i] : 1; if (P.vc > 1 && st <= 2 && !(P.fic === 2 && P.bfi) && (seed >> 7) % 16 < (P.vc > 2 ? 10 : 5)) { P.baja = [APL, BAJOS[(seed >> 11) % BAJOS.length], seed >> 3 & 0xffff, P.hp]; P.zoc = P.baja; } /* en calle de tiendas el bajo se rehízo casi siempre en piedra o granito */ P.pteja = roof === 1 || (seed >> 5) % 3 === 0; if (roof === 1) P.teja = mezcla([176, 108, 80], col, .55);
    const balus = near && roof === 0 && (st === 3 || st === 5) && ep >= 1 && ep <= 3 && !cob && ((seed >> 7) % 4 === 0 || (fg & 16 && (seed >> 7) % 4 < 3)), par = near && roof === 0 && H > 3 && !cob ? (at_ ? .35 : urbB ? 1.05 : balus ? .18 : ep === 5 ? .5 : st === 7 ? .6 : .8) : 0, nR = near ? b.r0[i + 1] : r0 + 1;
    if (near && par && !balus && urbB && !at_ && (seed >> 6) % 3 === 0) P.pret = .45;
    // en calle estrecha no se vuela el cuerpo entero
    const estr = near && (() => { for (let k = 0; k < m; k++) { const kd = b.kind[v0 + k], j = (k + 1) % m; if (kd !== 1 && kd !== 4) continue; const L = M.marco(b.X[v0 + k], b.Y[v0 + k], b.X[v0 + j], b.Y[v0 + j], 0); if (L > 3 && !env.sitio(M, L * .3, L * .7, 7.5)) return true; } return false; })();
    const vuelo = near && !estr && !at_ && (st === 1 || st === 2) && ep >= 2 && fl >= 3 && (P.vu ?? ((seed % 10) < (ep === 2 ? 6 : ep === 5 ? 3 : 7))) ? (ep === 2 ? .7 : .9) : 0;
    let pri = -1, pL = 0; for (let k = 0; k < m; k++) { const j = (k + 1) % m, kd = b.kind[v0 + k]; if (kd === 3) continue; const l = Math.hypot(b.X[v0 + j] - b.X[v0 + k], b.Y[v0 + j] - b.Y[v0 + k]) * (kd === 1 || kd === 4 ? 4 : 1); if (l > pL) { pL = l; pri = k; } }
    // en ladera la planta baja se apoya en la rasante de la fachada principal, no en el punto más bajo de la parcela
    let gh = gh0; P.dz = 0; if (near && pri >= 0 && !cob && !at_ && st !== 4) { const j = (pri + 1) % m, L = M.marco(b.X[v0 + pri], b.Y[v0 + pri], b.X[v0 + j], b.Y[v0 + j], B); P.dz = Math.max(0, Math.min(3, H - (fl > 1 ? fl * 2.6 : 2.5), env.suelo(M.x + M.tx * L / 2 + M.nx * .6, M.y + M.ty * L / 2 + M.ny * .6) - B - .15)); gh = gh0 + P.dz; }
    for (let r = r0, v = v0; r < nR; v += b.rl[r++]) {
      const n = b.rl[r]; let VU = null, off = null;
      if (vuelo && r === r0) { // vértices del cuerpo volado, a inglete donde coinciden dos fachadas a la calle
        VU = new Uint8Array(n); const nn = []; for (let k = 0; k < n; k++) { const j = (k + 1) % n, dx = b.X[v + j] - b.X[v + k], dy = b.Y[v + j] - b.Y[v + k], L = Math.hypot(dx, dy) || 1, kd = b.kind[v + k]; nn.push([dy / L, -dx / L]); VU[k] = (kd === 1 || kd === 4) && L > 3.2 ? 1 : 0; }
        off = k => { const p = (k + n - 1) % n, a = VU[p] ? nn[p] : null, c = VU[k] ? nn[k] : null, X = b.X[v + k], Y = b.Y[v + k]; if (a && c) { const d = 1 + a[0] * c[0] + a[1] * c[1], q = vuelo / Math.max(.6, d); return [X + (a[0] + c[0]) * q, Y + (a[1] + c[1]) * q]; } const m = c || a || [0, 0]; return [X + m[0] * vuelo, Y + m[1] * vuelo]; };
      }
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n; let ax = b.X[v + k], ay = b.Y[v + k], bx = b.X[v + j], by = b.Y[v + j], L = Math.hypot(bx - ax, by - ay); const kd = b.kind[v + k]; if (L < .05) continue; const calle = kd === 1 || kd === 4, patio = r > r0;
        if (!near) { M.m(LEJOS, P.W, st | ep << 3 | Math.min(31, fl) << 6 | (kd === 3 ? 1 : 0) << 11 | (at_ ? 1 : 0) << 12 | (P.muro[0] === LAD ? 1 : 0) << 13, hp); if (kd === 3 && b.nt[v + k] / 4 > H - .3) continue; M.wall(ax, ay, bx, by, at_ ? B - .05 : B - 1.2, T, 0, Math.max(1, Math.round(L / (st === 4 ? 6 : 3.3))), at_ ? 0 : -1.2, H); continue; }
        const nt = b.nt[v + k] / 4, ax0 = ax, ay0 = ay, bx0 = bx, by0 = by; M.plano = patio;
        if (kd === 3) { if (nt > H + par - .3) continue; const h0 = Math.max(-.6, nt - .4), mq = (seed >> 4) % 12, /* medianera: cemento sucio, rasilla, almagra impermeable, crema, chapa o la pintura de la fachada */ me = st === 4 ? P.muro : mq < 4 ? [ENF, mezcla(P.W, [150, 138, 122], .55), 6 | (seed & 0xfff0), P.hp] : mq < 7 ? [LAD, de(PAL('#9e6852 #b07a5c #a5725a')), 6 | (seed & 0xfff0), P.hp] : mq < 9 ? [ENF, de(PAL('#a8654a #b0765a #9c5f48')), seed & 0xfff0, P.hp] : mq < 10 ? [ENF, de(PAL('#cfc3a8 #d6cdb8 #bfb39c')), 6 | (seed & 0xfff0), P.hp] : mq < 11 && H > 9 ? [CHA, de(PAL('#b9b4a6 #a9aeb0 #c6b99e')), seed & 0xfff0, P.hp] : [P.muro[0], mezcla(P.W, [170, 160, 146], .2), seed & 0xfff0, P.hp]; M.m(...me); M.grupo(4); M.wall(ax, ay, bx, by, B + h0, T + par, 0, L, h0, H + par); M.grupo(1); }
        else {
          M.marco(ax, ay, bx, by, B); const pr = r === r0 && k === pri, suelo = (s, d) => env.suelo(M.x + M.tx * s + M.nx * d, M.y + M.ty * s + M.ny * d) - B, rot = calle ? rotulos(ax, ay, L, M.tx, M.ty) : [], HT = H + par;
          if (cob) { M.m(...(seed & 1 ? P.muro : [BLO, [184, 177, 164], seed & 0xfff0, hp])); M.cara(0, L, 0, -1.2, H); if (pr && L > 1.4) { M.m(PMET, [122, 118, 108], 1); M.panel(L / 2 - .5, L / 2 + .5, .02, Math.max(-.4, suelo(L / 2, .4)), 2); } }
          else if (at_) { if (L < 1.5) { M.m(...P.muro); M.cara(0, L, 0, -.05, HT); } else { const nb = Math.max(1, Math.round(L / 3.6)), cw = L / nb, sg = [], hh = []; let s = 0; for (let q = 0; q < nb; q++) { const c = (q + .5) * cw, w = Math.min(cw - .5, (q + seed) % 3 ? 1.8 : 1.1), bal = (q + seed) % 3 > 0; sg.push({ s0: s, s1: c - w / 2, m: P.muro }, { s0: c - w / 2, s1: c + w / 2, m: P.muro, h: [[bal ? .05 : 1, 2.2]] }); hh.push([c - w / 2, c + w / 2, bal]); s = c + w / 2; } sg.push({ s0: s, s1: L, m: P.muro }); muro(M, sg, -.05, HT); for (const [a, c, bal] of hh) { ventana(M, P, a, c, bal ? .05 : 1, 2.2, 0, bal ? BAL : VEN, { alf: !bal }); if (P.esc && !bal) contra(M, P, a, c, 1, 2.2); if (bal && R() < P.pt * 1.3) toldo(M, a - .3, c + .3, 0, 2.55, 1.6, .5, P.tol, P.ray ? 8 : 0); } } }
          else if (st === 4) nave(M, P, L, kd, H, HT, pr, rot, suelo, env);
          else if (st === 3 || st === 5) casa(M, P, L, kd, gh, fh, HT, pr, rot, suelo, env, balus);
          else if (st === 6) oficina(M, P, L, kd, gh, fh, HT, rot, suelo, pr, env);
          else if (st === 7) { baja7(M, P, L, kd, gh, pr, rot, suelo, env, fl); if (fl > 1) altas(M, P, L, kd, gh, fl - 1, fh, HT, 0, { noble: true, env }); else { M.m(...P.muro); M.cara(0, L, 0, gh, HT); } }
          else {
            if (fl <= 1) baja(M, P, L, kd, HT, rot, suelo, pr, env); else {
              const sop = P.sop && calle && !patio && L > 6; (sop ? soportal : baja)(M, P, L, kd, gh, rot, suelo, pr, env);
              if (VU && VU[k]) { const p = off(k), q = off(j), pv = VU[(k + n - 1) % n], nx_ = VU[j]; M.m(LISO, BLANCO, 1); M.grupo(3); M.need(4, 6); { const z = B + gh, A = M.v(ax, z, ay, 0, -1, 0, ax, ay), C = M.v(bx, z, by, 0, -1, 0, bx, by), D = M.v(q[0], z, q[1], 0, -1, 0, q[0], q[1]), E = M.v(p[0], z, p[1], 0, -1, 0, p[0], p[1]); M.tri(A, C, D); M.tri(A, D, E); } M.m(...P.muro); if (!pv) M.wall(ax, ay, p[0], p[1], B + gh, T + par, 0, vuelo, gh, H + par); if (!nx_) M.wall(q[0], q[1], bx, by, B + gh, T + par, 0, vuelo, gh, H + par);
                M.m(AZO, col, 0); M.grupo(4); M.need(4, 6); { const A = M.v(ax, T, ay, 0, 1, 0, ax, ay), C = M.v(bx, T, by, 0, 1, 0, bx, by), D = M.v(q[0], T, q[1], 0, 1, 0, q[0], q[1]), E = M.v(p[0], T, p[1], 0, 1, 0, p[0], p[1]); M.tri(A, D, C); M.tri(A, E, D); } M.grupo(1); ax = p[0]; ay = p[1]; bx = q[0]; by = q[1]; L = M.marco(ax, ay, bx, by, B); }
              const en = P.entre && calle && fl > 3 ? 1 : 0; if (en) altas(M, { ...P, muro: P.baja, pat: 'W', ww: Math.max(1.7, P.ww), wh: 1.5, sill: .9, antep: null, pano: null, pt: 0, rec: null }, L, kd, gh, 1, fh, gh + fh, 0, { env, sinVuelo: true });
              altas(M, P, L, kd, gh + en * fh, fl - 1 - en, fh, HT, 0, { patio, env, vmax: vuelo ? .8 : 9, vmaxT: vuelo ? .35 : estr ? .55 : 9 });
            }
            if (calle && L > 2.2 && (P.corn ?? (ep <= 1 || st === 0))) { const w = st === 0 ? .36 : .24; M.m(LISO, P.canto, 2); M.caja(0, L, 0, w, H - .18, H, 61); M.caja(0, L, 0, w * .55, H - .36, H - .18, 45); if (fl > 1) M.caja(0, L, 0, .1, gh - .16, gh + .02, 61); }
          }
          if (!cob && !at_ && !patio && st !== 4 && st !== 6) { const vv = VU && VU[k]; if (vv) M.marco(ax0, ay0, bx0, by0, B); vida(M, P, vv ? Math.hypot(bx0 - ax0, by0 - ay0) : L, kd, H, gh, suelo, P.sop, vv); if (vv) M.marco(ax, ay, bx, by, B); }
        }
        if (kd !== 3) { // de lejos, la fachada dibujada del horizonte; en las sombras, el paño liso
          const v0_ = at_ ? -.05 : -1.2; M.grupo(6); M.m(LEJOS, P.W, st | ep << 3 | Math.min(31, fl) << 6 | (at_ ? 1 : 0) << 12 | (P.muro[0] === LAD ? 1 : 0) << 13, hp); M.wall(ax, ay, bx, by, B + v0_, T + par, 0, Math.max(1, Math.round(L / (st === 4 ? 6 : 3.3))), v0_, H + par);
          M.grupo(5); if (VU && VU[k]) { M.wall(ax0, ay0, bx0, by0, B - 1.2, B + gh, 0, 1, 0, 1); M.wall(ax, ay, bx, by, B + gh, T + par, 0, 1, 0, 1); } else M.wall(ax, ay, bx, by, B + v0_, T + par, 0, 1, 0, 1); M.grupo(1);
        }
        M.plano = false;
        // pretil: cara interior y albardilla (o balaustrada en casas)
        if (par && r === r0) { M.marco(ax, ay, bx, by, B); M.m(ENF, P.st === 1 ? P.claro : P.W, 0, 0); M.dorso(0, L, -.2, H, H + par); M.m(LISO, P.canto, 2); M.tapa(0, L, -.2, .03, H + par, 1); M.cara(0, L, .03, H + par - .07, H + par); if (balus && kd !== 3) { M.m(BAR, [238, 234, 224], 2, 40); M.cara(0, L, -.05, H + par, H + par + .8); fijaV(M, H + par); M.dorso(0, L, -.06, H + par, H + par + .8); fijaV(M, H + par); } }
      }
    }
    M.grupo(near ? 4 : 1); cubierta(M, b, i, near, lod, { st, ep, fl, fg, seed, B, T, H, roof, v0, r0, m, nR, col, P, at_, cob }); M.grupo(1);
  }
  M.grupo(3); // lo que venga después (tapias y vallas) se ve hasta media distancia y da sombra
  return { M, seg };
}
/** planta baja de edificio público: acceso amplio y ventanas corridas con reja */
function baja7(M, P, L, kd, gh, pr, rot, suelo, env, fl) {
  if (L < 2) { M.m(...P.muro); M.cara(0, L, 0, -1.3, gh); return; } const n = Math.max(1, Math.round(L / P.pas)), cw = L / n, sg = [], hh = []; let s = 0; for (let q = 0; q < n; q++) { const c = (q + .5) * cw, g = Math.max(-.6, suelo(c, .6)), door = pr && q === n >> 1, w = Math.min(cw - .5, door ? 2.6 : 2.6), z0 = g + (door ? .04 : 1.05), z1 = Math.min(gh - .4, g + 2.75); if (z1 - z0 < .6) continue; sg.push({ s0: s, s1: c - w / 2, m: P.muro }, { s0: c - w / 2, s1: c + w / 2, m: P.muro, h: [[z0, z1]] }); hh.push([c - w / 2, c + w / 2, z0, z1, door]); s = c + w / 2; }
  sg.push({ s0: s, s1: L, m: P.muro }); muro(M, sg, -1.3, gh); for (const [a, b, z0, z1, door] of hh) if (door) { derrame(M, P.jam, a, b, z0, z1, 0, .3); hoja(M, PORTAL, MARCO[0], sven(P, 0), a, b, .3, z0, z1); M.m(LISO, P.canto, 2); M.caja(a - 1, b + 1, 0, 1.8, z1 + .15, z1 + .4, 61); } else ventana(M, P, a, b, z0, z1, 0, VEN, { reja: P.seed & 2, alf: true });
}

function cubierta(M, b, i, near, lod, { st, ep, fl, fg, seed, B, T, H, roof, v0, r0, m, nR, col, P, at_, cob }) {
  const co = [], ho = []; for (let r = r0, v = v0; r < nR; v += b.rl[r++]) { if (r > r0) ho.push(co.length / 2); for (let k = 0; k < b.rl[r]; k++) co.push(b.X[v + k] - b.X[v0], b.Y[v + k] - b.Y[v0]); }
  const ox = b.X[v0], oy = b.Y[v0], conv = nR === r0 + 1 && m <= 10 && m >= 4, hp = 0;
  if (roof === 2) { // nave: dos aguas sobre el rectángulo de área mínima
    let best = null, conc = 0; for (let k = 0; k < m; k++) { const j = (k + 1) % m, l = (k + 2) % m, x1 = co[2 * j] - co[2 * k], y1 = co[2 * j + 1] - co[2 * k + 1], x2 = co[2 * l] - co[2 * j], y2 = co[2 * l + 1] - co[2 * j + 1], c = x1 * y2 - y1 * x2; if (c < -.35 * Math.hypot(x1, y1) * Math.hypot(x2, y2) * .5) conc++; const L = Math.hypot(x1, y1); if (L < 1) continue; const tx = x1 / L, ty = y1 / L; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let q = 0; q < m; q++) { const u = co[2 * q] * tx + co[2 * q + 1] * ty, w = -co[2 * q] * ty + co[2 * q + 1] * tx; a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, w); b1 = Math.max(b1, w); } const A = (a1 - a0) * (b1 - b0); if (!best || A < best[0]) best = [A, tx, ty, a0, a1, b0, b1]; }
    if (best && conc < 1 && conv) {
      let [, tx, ty, a0, a1, b0, b1] = best, wa = a1 - a0, wb = b1 - b0; if (wb > wa) { [tx, ty, a0, a1, b0, b1] = [-ty, tx, b0, b1, -a1, -a0]; [wa, wb] = [wb, wa]; }
      const cu = (a0 + a1) / 2, cw = (b0 + b1) / 2, rl = wa / 2, rh = wb / 2 * .16;
      const at = q => { const x = co[2 * q], y = co[2 * q + 1], u = x * tx + y * ty - cu, uu = Math.max(-rl, Math.min(rl, u)); return [ox + x, oy + y, ox + (uu + cu) * tx - cw * ty, oy + (uu + cu) * ty + cw * tx]; };
      for (let k = 0; k < m; k++) { const p = at(k), q = at((k + 1) % m), rT = T + rh, vx = q[0] - p[0], vy = q[1] - p[1], L = Math.hypot(vx, vy); if (L < .05) continue; const nx = vy / L, ny = -vx / L, run = Math.max(.01, Math.abs((p[2] + q[2]) / 2 - (p[0] + q[0]) / 2) * Math.abs(nx) + Math.abs((p[3] + q[3]) / 2 - (p[1] + q[1]) / 2) * Math.abs(ny)), ln = Math.hypot(run, rh), N = [nx * rh / ln, run / ln, ny * rh / ln], isG = run < .3; if (isG) M.m(CHA, P.W, seed & 7, 0); else M.m(CUB, col, seed & 0xfff0); M.need(4, 6); const h = H, a = M.v(p[0], T, p[1], ...N, 0, isG ? h : 0), c = M.v(q[0], T, q[1], ...N, L, isG ? h : 0), d = M.v(q[2], rT, q[3], ...N, isG ? L * .5 : L, isG ? h + ln : ln), e = M.v(p[2], rT, p[3], ...N, isG ? L * .5 : 0, isG ? h + ln : ln); M.tri(a, c, d); if (Math.hypot(p[2] - q[2], p[3] - q[3]) > .05) M.tri(a, d, e); }
      return;
    }
  }
  if (roof === 1 && b.rn[i]) { // varias aguas: entre el alero y el anillo interior
    const s0 = b.rv[i], rn = b.rn[i], hR = b.rh[i] / 50, pts = [], hh_ = [], ov = near ? (st === 3 ? .45 : .3) : 0, eh = T - ov * .4; for (let k = 0; k < m; k++) { const p = (k + m - 1) % m, j = (k + 1) % m, X = co[2 * k], Y = co[2 * k + 1]; let ux = X - co[2 * p], uy = Y - co[2 * p + 1], wx = co[2 * j] - X, wy = co[2 * j + 1] - Y; const l1 = Math.hypot(ux, uy) || 1, l2 = Math.hypot(wx, wy) || 1; ux /= l1; uy /= l1; wx /= l2; wy /= l2; const d = Math.max(.6, 1 + ux * wx + uy * wy), o1 = b.kind[v0 + p] === 3 ? .02 : ov, o2 = b.kind[v0 + k] === 3 ? .02 : ov; if (Math.abs(o1 - o2) < .01) { const q = o1 / d; pts.push(X + (uy + wy) * q, Y - (ux + wx) * q); } else { const s = ux * wy - uy * wx; if (Math.abs(s) > .3) pts.push(X + (uy * 0) + (wx * o1 - ux * o2) / s, Y + (wy * o1 - uy * o2) / s); else { const o = Math.min(o1, o2) / d; pts.push(X + (uy + wy) * o, Y - (ux + wx) * o); } } hh_.push(eh); }
    for (let k = 0; k < rn; k++) { pts.push(b.RX[s0 + k] - ox, b.RY[s0 + k] - oy); hh_.push(T + hR); }
    const face = t => { M.need(t.length, t.length); for (let k = 0; k < t.length; k += 3) { let [p, q, r] = [t[k], t[k + 1], t[k + 2]]; const P_ = z => [pts[2 * z], pts[2 * z + 1], hh_[z]]; let A = P_(p), C = P_(q), D = P_(r), ex = C[0] - A[0], ey = C[1] - A[1], ez = C[2] - A[2], fx = D[0] - A[0], fy = D[1] - A[1], fz = D[2] - A[2], nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; if (nz < 0) { [C, D] = [D, C]; nx = -nx; ny = -ny; nz = -nz; } const l = Math.hypot(nx, ny, nz); if (l < 1e-5) continue; nx /= l; ny /= l; nz /= l; const g = Math.hypot(nx, ny), gx = g > .02 ? nx / g : 0, gy = g > .02 ? ny / g : 1, V = z => M.v(ox + z[0], z[2], oy + z[1], nx, nz, ny, -z[0] * gy + z[1] * gx, (z[0] * gx + z[1] * gy) / Math.max(.3, nz)); M.tri(V(A), V(C), V(D)); } };
    M.m(TEJA, P.teja, 0, hp); face(earcut(pts, [m])); face(earcut(pts.slice(2 * m)).map(z => z + m));
    if (near) { M.grupo(3); M.m(LISO, P.canto, 1); for (let k = 0; k < m; k++) { const j = (k + 1) % m, ax = ox + pts[2 * k], ay = oy + pts[2 * k + 1], bx = ox + pts[2 * j], by = oy + pts[2 * j + 1], X = ox + co[2 * k], Y = oy + co[2 * k + 1], X2 = ox + co[2 * j], Y2 = oy + co[2 * j + 1]; if (Math.hypot(ax - X, ay - Y) + Math.hypot(bx - X2, by - Y2) < .1) continue; M.wall(ax, ay, bx, by, eh - .12, eh + .01, 0, Math.hypot(bx - ax, by - ay), 0, .13); M.need(4, 6); const A = M.v(X, eh - .12, Y, 0, -1, 0, X, Y), C = M.v(X2, eh - .12, Y2, 0, -1, 0, X2, Y2), D = M.v(bx, eh - .12, by, 0, -1, 0, bx, by), E = M.v(ax, eh - .12, ay, 0, -1, 0, ax, ay); M.tri(A, C, D); M.tri(A, D, E); }
      if (seed % 3 === 0 && st === 3 || seed % 5 === 0) { const cx = (pts[0] + b.RX[s0] - ox) / 2 + ox, cy = (pts[1] + b.RY[s0] - oy) / 2 + oy, z = T + hR; M.m(ENF, mezcla(P.W, BLANCO, .4), 0, 0); M.box(cx, cy, 1, 0, .34, .26, T, z + .75); M.m(LISO, CAL, 2); M.box(cx, cy, 1, 0, .42, .34, z + .75, z + .83, true); M.m(LISO, [70, 60, 54], 2); M.box(cx, cy, 1, 0, .24, .18, z + .83, z + 1); M.m(LISO, CAL, 2); M.box(cx, cy, 1, 0, .4, .32, z + 1, z + 1.06, true); } }
    return;
  }
  const tri = earcut(co, ho); if (!tri.length) return; M.need(co.length / 2, tri.length); const s = M.n; M.m(roof === 1 ? TEJA : st === 4 ? CUB : AZO, roof === 1 ? P.teja : col, seed & 0xfff0);
  for (let k = 0; k < co.length; k += 2) M.v(ox + co[k], T, oy + co[k + 1], 0, 1, 0, co[k] + ox, co[k + 1] + oy);
  for (let k = 0; k < tri.length; k += 3) { const a = tri[k], c = tri[k + 1], d = tri[k + 2]; if ((co[2 * c] - co[2 * a]) * (co[2 * d + 1] - co[2 * a + 1]) - (co[2 * c + 1] - co[2 * a + 1]) * (co[2 * d] - co[2 * a]) > 0) M.tri(s + a, s + c, s + d); else M.tri(s + a, s + d, s + c); }
  if (!near || roof !== 0 || st === 4 || cob) return; const lleva = fg & 16; // con otro cuerpo encima también hay enseres: lo que caiga debajo queda tapado
  // enseres de azotea: casetón, antenas, depósitos, placas, máquinas
  let k = 0, e = 0; for (let q = 0; q < m; q++) { const j = (q + 1) % m, l = Math.hypot(co[2 * j] - co[2 * q], co[2 * j + 1] - co[2 * q + 1]); if (l > e) { e = l; k = q; } } const j = (k + 1) % m, tx = (co[2 * j] - co[2 * k]) / e, ty = (co[2 * j + 1] - co[2 * k + 1]) / e;
  const borde = (x, y) => { let ins = false, d = 1e9; for (let r = 0, a = 0; r <= ho.length; r++) { const z = r < ho.length ? ho[r] : co.length / 2; for (let q = a; q < z; q++) { const p = q + 1 < z ? q + 1 : a, x0 = co[2 * q], y0 = co[2 * q + 1], x1 = co[2 * p], y1 = co[2 * p + 1]; if ((y0 > y) !== (y1 > y) && x < (x1 - x0) * (y - y0) / (y1 - y0) + x0) ins = !ins; const u = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2 || 1))); d = Math.min(d, Math.hypot(x0 + (x1 - x0) * u - x, y0 + (y1 - y0) * u - y)); } a = z; } return ins ? d : -d; };
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let q = 0; q < co.length; q += 2) { x0 = Math.min(x0, co[q]); x1 = Math.max(x1, co[q]); y0 = Math.min(y0, co[q + 1]); y1 = Math.max(y1, co[q + 1]); }
  const pues = [], sitio = r => { for (let t = 0; t < 7; t++) { const x = U(x0, x1), y = U(y0, y1); if (borde(x, y) > r && pues.every(p => Math.hypot(p[0] - x, p[1] - y) > p[2] + r)) { pues.push([x, y, r]); return [x + ox, y + oy]; } } return null; }; const ar = (x1 - x0) * (y1 - y0);
  if (fg & 32) for (let q = 1 + (seed & 1); q--;) { const p = sitio(.4); if (p) antena(M, p[0], p[1], T, U(2.2, 4), R() * 6.3); } // las antenas, sobre el casetón
  if (fl >= 3 && !at_ && !lleva && !(fg & 32) && ar > 70) { const p = sitio(2.6); if (p) { if (P.muro[0] === LAD && seed % 3) M.m(LAD, P.W, seed & 0xfff0, 0); else M.m(ENF, mezcla(P.W, CAL, .4), 0, 0); M.box(p[0], p[1], tx, ty, 2, 1.5, T, T + 2.6); M.grupo(1); M.m(LISO, CAL, 2); M.box(p[0], p[1], tx, ty, 2.15, 1.65, T + 2.6, T + 2.75, true); M.marco(p[0] - tx * 2 + ty * 1.5, p[1] - ty * 2 - tx * 1.5, p[0] + tx * 2 + ty * 1.5, p[1] + ty * 2 - tx * 1.5, T); M.m(PMAD, [140, 142, 138], 64 | 16); M.panel(.5, 1.35, .02, .02, 2.05); for (let w = 0, n = 1 + (fl > 4) + (seed & 1); w < n; w++) antena(M, p[0] + tx * (1.3 - w * 1.1) + ty * (.9 - w * .7), p[1] + ty * (1.3 - w * 1.1) - tx * (.9 - w * .7), T + 2.7, U(2.4, 4.2), R() * 6.3); } }
  M.grupo(1); const nM = fg & 32 ? 0 : Math.min(at_ ? 2 : 8, (ar / (fl >= 3 ? 55 : 80)) | 0); for (let q = 0; q < nM; q++) { const t = R(), p = sitio(t > .8 ? 1.9 : 1.1); if (!p) continue;
    if (t < .2) { M.m(MET, de([[226, 226, 220], [70, 110, 150], [150, 148, 140]])); M.box(p[0], p[1], tx, ty, .5, .5, T + .1, T + 1.15); }
    else if (t < .55) { M.m(MET, [205, 204, 198]); for (let k = 0, n = 1 + (R() * 3 | 0); k < n; k++) M.box(p[0] + ty * k * .62, p[1] - tx * k * .62, tx, ty, .48, .18, T + .15, T + .95); } // máquinas de aire en fila
    else if (t < .7 && ep >= 2) { const z = T + .15; M.m(SOL, [30, 38, 58], 0); M.marco(p[0] - .95, p[1], p[0] + .95, p[1], z); M.rampa(0, 1.9, -.9, 1, .3, 0, 1); M.m(MET, [190, 190, 186]); M.rampa(0, 1.9, -.9, .97, .3, -.03, -1); M.caja(.1, 1.8, -1.15, -.75, .95, 1.35, 63); }
    else if (t < .8 || fl > 8) antena(M, p[0], p[1], T, U(2.8, 4.4), R() * 6.3);
    else { // tendedero: dos postes, cuerdas y ropa
      M.m(MET, [168, 166, 160]); for (const e of [-1.6, 1.6]) { M.box(p[0] + tx * e, p[1] + ty * e, tx, ty, .025, .025, T, T + 1.95); M.box(p[0] + tx * e, p[1] + ty * e, ty, -tx, .55, .02, T + 1.88, T + 1.92); }
      M.marco(p[0] - tx * 1.6, p[1] - ty * 1.6, p[0] + tx * 1.6, p[1] + ty * 1.6, T); for (const d of [-.4, 0, .4]) { M.m(MET, [150, 150, 146]); M.cara(0, 3.2, d, 1.895, 1.905); if (R() < .3) continue; for (let u = .15 + R() * .5; u < 2.6;) { const w = de([.35, .5, .9, 1.3]), h = w > .8 ? U(.7, 1.1) : U(.45, .75); if (u + w > 3.1) break; M.m(TOL, de(PAL('#d9d6cc #8fa6bd #b5545a #e3ded2 #46566e #c9b27a #7d8f76 #d8c0c0')), 0); M.cara(u, u + w, d, 1.9 - h, 1.9); M.dorso(u, u + w, d, 1.9 - h, 1.9); u += w + .12 + R() * .5; } } } }
}
