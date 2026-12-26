// Juego de piezas para arquitectura reciente: fachadas moduladas con huecos profundos, cubiertas con placas solares, marquesinas,
// entradas y rótulos. Una Zona agrupa varios edificios en las mismas mallas; se construye a plazos (un edificio por fotograma).
import { C, osc, azar, planta, desplaza, Obra, PI, LISO, HORMIGON, CHAPA, ALU, MURO, PV, PAUT, NEGRO, LAMA } from './lm_obra.js';
import { PLANTAS } from './lm_plantas.js';
const { sin, cos, abs, min, max, hypot, floor, round } = Math;

export class Zona extends Obra {
  /** (x0,y0): origen en coordenadas de mapa. Las alturas son absolutas (cota del terreno incluida). lejos: versión de siluetas. */
  constructor(q, x0, y0, lejos = false) { super(lejos ? 0 : q); this.x0 = x0; this.yy = y0; this.lejos = lejos; }
  /** puntos de mapa [x,y] -> planta local [x,z] */
  m(p) { return p.map(a => [a[0] - this.x0, this.yy - a[1]]); }
  /** planta del Catastro: polígono local, cotas del terreno y altura */
  cat(k) { const P = PLANTAS[k], z = P.p.map(a => a[2]); return { k, p: planta(this.m(P.p)), z0: min(...z), z1: max(...z), alt: P.alt }; }
  /** cota del terreno junto a un punto de mapa, a partir de las cotas del perímetro */
  z(k, x, y) { let s = 0, w = 0; for (const a of PLANTAS[k].p) { const d = 1 / (1 + (a[0] - x) ** 2 + (a[1] - y) ** 2) ** 1.5; s += d * a[2]; w += d; } return s / w; }
  /** trabaja con y=0 en la cota dada (y la suciedad de zócalo, desde ahí) */
  ed(y, fn) { const a = this.y0; this.y0 = y; this.en(0, y, 0, 0, () => fn(this)); this.y0 = a; }
  /** marco de fachada en el lado de P más próximo al punto de mapa pt: fn(o, longitud del lado, desplazamiento del punto) */
  frente(P, pt, fn) {
    P = planta(P); const [q] = this.m([pt]); let b = null, bd = 1e9;
    for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], dx = c[0] - a[0], dz = c[1] - a[1], L = hypot(dx, dz); if (L < 2) continue; const t = max(0, min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / (L * L))), d = hypot(a[0] + dx * t - q[0], a[1] + dz * t - q[1]); if (d < bd) { bd = d; b = [a, c, L, (t - .5) * L]; } }
    this.lado(b[0], b[1], () => fn(this, b[2], b[3]));
  }
  /** segmento libre en coordenadas de mapa; el frente mira a la derecha de a->b vista en planta con el norte arriba */
  linea(a, b, fn) { const [p, q] = this.m([a, b]); this.lado(p, q, fn); }
}

const pano = (o, x0, y0, x1, y1, z = 0) => { if (x1 - x0 > .01 && y1 - y0 > .01) o.cara([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]); };

/**
 * Fachada modulada de largo l entre y=-pie e y=H (marco: x a la derecha, z hacia fuera).
 * e: { muro, capa, peto?, hf altura de planta, paso módulo, p ancho del machón, s antepecho, h alto del hueco, prof, m margen ciego, cel, tono,
 *      canto:{h,d,col} forjado visto, pil:{w,d,col,capa} pilastras, lama:{paso,w,d,col,y0} parasoles verticales, vis:{d,h,col} visera por planta,
 *      per:{p,col} lamas verticales cerradas en parte de los módulos, bajo:{...} sustituye en planta baja, ciego }
 */
export function fachada(o, l, H, e, pie = 3) {
  const hf = e.hf || 3.6, nf = max(1, round(H / hf)), h1 = H / nf, m = min(e.m ?? .6, l * .2), c = C(e.muro), cj = osc(c, .78);
  o.con(c, e.capa ?? HORMIGON, () => {
    if (e.ciego || l < (e.min ?? 2.6)) { pano(o, -l / 2, -pie, l / 2, H); return; }
    if (o.lejos) { pano(o, -l / 2, -pie, l / 2, H); o.con('#3d474e', LISO, () => { for (let f = 0; f < nf; f++) pano(o, -l / 2 + m, f * h1 + (e.s ?? 1), l / 2 - m, f * h1 + min(h1 - .3, (e.s ?? 1) + (e.h ?? 1.7)), .3); }); return; }
    pano(o, -l / 2, -pie, l / 2, 0);
    for (let f = 0; f < nf; f++) {
      const g = f === 0 && e.bajo ? { ...e, ...e.bajo } : f === nf - 1 && e.alto ? { ...e, ...e.alto } : e, y = f * h1, s = g.s ?? 1, h = min(g.h ?? 1.7, h1 - s - .12), pr = g.prof ?? .28, L = l - 2 * m, n = max(1, round(L / (g.paso || 3.2))), w = L / n, p = min(g.p ?? .5, w * .8), cel = g.cel ?? ALU;
      if (g.ciego) { pano(o, -l / 2, y, l / 2, y + h1); continue; }
      const y0 = y + s, y1 = y0 + h, X = i => -L / 2 + w * i;
      o.con(g.peto || null, g.capaP, () => pano(o, -l / 2, y, l / 2, y0)); pano(o, -l / 2, y1, l / 2, y + h1); pano(o, -l / 2, y0, -L / 2 + p / 2, y1); pano(o, L / 2 - p / 2, y0, l / 2, y1);
      for (let i = 1; i < n; i++) if (p > .02) pano(o, X(i) - p / 2, y0, X(i) + p / 2, y1);
      const jamba = (a, b) => { o.cara([[a, y0, 0], [b, y0, 0], [b, y0, -pr], [a, y0, -pr]], null, cj); o.cara([[a, y1, -pr], [b, y1, -pr], [b, y1, 0], [a, y1, 0]], null, osc(c, .55)); if (p > .02 && o.q) { o.cara([[a, y0, 0], [a, y0, -pr], [a, y1, -pr], [a, y1, 0]], null, cj); o.cara([[b, y0, -pr], [b, y0, 0], [b, y1, 0], [b, y1, -pr]], null, cj); } };
      if (p <= .02) jamba(-L / 2, L / 2);
      for (let i = 0; i < n; i++) {
        const a = X(i) + p / 2, b = X(i + 1) - p / 2, k = max(1, round((b - a) / (g.hoja || 2.1))); if (p > .02) jamba(a, b);
        for (let j = 0; j < k; j++) { const r = o.rnd(), c0 = cel === ALU ? (r < .42 ? ALU + 2 : ALU) : cel; o.celda([[a + (b - a) * j / k, y0, -pr], [a + (b - a) * (j + 1) / k, y0, -pr], [a + (b - a) * (j + 1) / k, y1, -pr], [a + (b - a) * j / k, y1, -pr]], c0 + ([ALU, ALU + 2, MURO, PAUT].includes(c0) && o.rnd() < (g.luz ?? .4) ? 1 : 0), g.tono); }
        if (g.per && o.rnd() < g.per.p) o.con(g.per.col, CHAPA, () => pano(o, a, y0, b, y1, -.07));
        if (g.vis && f >= (g.vis.f0 || 0)) o.con(g.vis.col || g.muro, LISO, () => o.caja((a + b) / 2, y1 + .04, g.vis.d / 2, b - a + .3, g.vis.h || .12, g.vis.d, 'k'));
      }
    }
    if (e.canto) o.con(e.canto.col, e.canto.capa ?? LISO, () => { for (let f = e.canto.f0 ?? 1; f <= nf; f++) o.caja(0, f * h1 - e.canto.h, e.canto.d / 2, l + (e.canto.vu ? 2 * e.canto.d : 0), e.canto.h, e.canto.d, 'k'); });
    const L = l - 2 * m;
    if (e.pil) o.con(e.pil.col || e.muro, e.pil.capa ?? e.capa, () => { const n = max(1, round(L / (e.pil.paso || e.paso || 3.2))); for (let i = 0; i <= n; i++) o.caja(-L / 2 + L * i / n, -pie, e.pil.d / 2, e.pil.w, H + pie - (e.pil.baja || 0), e.pil.d, 'bk'); });
    if (e.lama && o.q) o.con(e.lama.col, LISO, () => { const n = max(2, round(L / e.lama.paso)); for (let i = 0; i <= n; i++) o.caja(-L / 2 + L * i / n, e.lama.y0 ?? h1, e.lama.d / 2 + .08, e.lama.w || .12, H - (e.lama.y0 ?? h1) - (e.lama.baja || .5), e.lama.d, 'bk'); });
  });
}

/** Volumen completo: fachadas por lado, antepecho y cubierta. op.lado(l,i,a,b,ang) devuelve otra receta para ese lado (o false: nada). */
export function volumen(o, P, y0, H, e, op = {}) {
  P = planta(P); const n = P.length, pie = op.pie ?? 3, peto = op.peto ?? .9, pat = (op.patios || []).map(p => o.m(p));
  o.ed(y0, () => {
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], l = hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); let E = e; if (op.lado) { const r = op.lado(l, i, a, b, ang); if (r === false) continue; if (r) E = r; }
      const hf = H / max(1, round(H / (E.hf || 3.6))), bajo = o.suelo && !E.ciego && l > 5 ? max(0, floor((y0 - o.suelo((a[0] + b[0]) / 2 + o.x0, o.yy - (a[1] + b[1]) / 2)) / hf + .1)) : 0; // en ladera asoman plantas por debajo
      o.lado(a, b, () => bajo ? o.en(0, -bajo * hf, 0, 0, () => fachada(o, l, H + bajo * hf, E, pie)) : fachada(o, l, H, E, pie));
    }
    for (const h of pat) { const R = planta(h).reverse(); for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; o.lado(a, b, () => fachada(o, hypot(b[0] - a[0], b[1] - a[1]), H, { ...(op.ePatio || e), canto: null, pil: null, lama: null }, 0)); } o.con('#8b8474', LISO, () => o.tapa(planta(h), .05)); }
    const alb = op.alb || osc(C(e.muro), 1.06), D = desplaza(P, -.3);
    o.con(e.muro, e.capa ?? HORMIGON, () => { for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; o.cara([[a[0], H, a[1]], [b[0], H, b[1]], [b[0], H + peto, b[1]], [a[0], H + peto, a[1]]]); } });
    if (!o.lejos) o.con(alb, LISO, () => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; o.cara([[P[i][0], H + peto, P[i][1]], [P[j][0], H + peto, P[j][1]], [D[j][0], H + peto, D[j][1]], [D[i][0], H + peto, D[i][1]]]); o.cara([[D[j][0], H, D[j][1]], [D[i][0], H, D[i][1]], [D[i][0], H + peto, D[i][1]], [D[j][0], H + peto, D[j][1]]]); } });
    o.con(op.cub || '#a89f90', op.capaC ?? LISO, () => o.tapa(o.lejos ? P : D, H + (o.lejos ? peto * .5 : 0), pat));
  });
}
const interior = (P, x, z) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; };
/** Filas de placas solares inclinadas al sur dentro de un polígono local. ang: giro de las filas (radianes). */
export function placas(o, P, y, { ang = 0, paso = 3.1, d = 1.75, alza = .62, margen = 1.6, y0 = .25, prob = 1 } = {}) {
  if (o.lejos || !o.q) return; const c = cos(ang), s = sin(ang), R = P.map(p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c]), zs = R.map(p => p[1]); const z0 = min(...zs), z1 = max(...zs);
  const corte = z => { const X = []; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; if ((a[1] > z) !== (b[1] > z)) X.push(a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1])); } return X.sort((a, b) => a - b); };
  o.en(0, y, 0, ang, () => { for (let z = z0 + margen + d; z < z1 - margen; z += paso) { const A = corte(z), B = corte(z - d); if (A.length < 2 || A.length !== B.length) continue; for (let i = 0; i + 1 < A.length; i += 2) { const a = max(A[i], B[i]) + margen, b = min(A[i + 1], B[i + 1]) - margen; if (b - a < 3 || o.rnd() > prob) continue; const n = max(1, round((b - a) / 4.4)); for (let k = 0; k < n; k++) { const u = a + (b - a) * k / n, v = a + (b - a) * (k + 1) / n; o.celda([[u, y0, z], [v, y0, z], [v, y0 + alza, z - d], [u, y0 + alza, z - d]], PV); } o.con('#8d9194', LISO, () => o.cara([[b, y0 - .2, z - d], [a, y0 - .2, z - d], [a, y0 + alza, z - d - .02], [b, y0 + alza, z - d - .02]])); } } });
}
/** Aparatos de clima repartidos por una cubierta. */
export function maquinas(o, P, y, n, sem = 5, col = '#cfd2d0') {
  if (o.lejos) return; const r = azar(sem), D = desplaza(planta(P), -3), xs = D.map(p => p[0]), zs = D.map(p => p[1]), a = min(...xs), b = max(...xs), c = min(...zs), d = max(...zs); let t = 0;
  while (n > 0 && t++ < 300) { const x = a + r() * (b - a), z = c + r() * (d - c); if (!interior(D, x, z)) continue; n--; const g = r(), w = 2 + r() * 2.5; o.con(col, CHAPA, () => o.caja(x, y, z, w, 1.3 + r(), 1.6 + r())); if (g > .6) o.con('#5d6264', LISO, () => o.torno([[.5, y + 2.4], [.5, y + 2.75], [0, y + 2.75]], { x, z, seg: 8 })); }
}
/** Caja en planta a partir de un polígono de mapa. */
export function cuerpo(o, pts, y0, H, e, op) { volumen(o, o.m(pts), y0, H, e, op); }
/** Marquesina de aparcamiento: a y b, extremos del eje en el mapa. solar: placas; si no, chapa. */
export function marquesina(o, a, b, ancho, zt, { alto = 3.1, solar = true, caida = .75, col = '#cbbfa6' } = {}) {
  if (o.suelo) zt = max(o.suelo(a[0], a[1]), o.suelo(b[0], b[1]), o.suelo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) - .1;
  const [p, q] = o.m([a, b]), dx = q[0] - p[0], dz = q[1] - p[1], L = hypot(dx, dz), A = ancho / 2;
  o.en((p[0] + q[0]) / 2, zt, (p[1] + q[1]) / 2, Math.atan2(-dz, dx), () => {
    const y0 = alto, y1 = alto + caida, e = .12, s = [[-L / 2, y0, A], [L / 2, y0, A], [L / 2, y1, -A], [-L / 2, y1, -A]];
    if (o.lejos) { o.con(solar ? '#24334f' : col, LISO, () => o.cara(s)); return; }
    if (solar) { const n = max(1, round(L / 4.4)), m = max(1, round(ancho / 3.6)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u = -L / 2 + L * i / n, v = -L / 2 + L * (i + 1) / n, z0 = A - ancho * j / m, z1 = A - ancho * (j + 1) / m, h0 = y0 + caida * j / m, h1 = y0 + caida * (j + 1) / m; o.celda([[u, h0, z0], [v, h0, z0], [v, h1, z1], [u, h1, z1]], PV); } } else o.con(col, CHAPA, () => o.cara(s));
    o.con('#8f9496', LISO, () => { o.cara([[L / 2, y0 - e, A], [-L / 2, y0 - e, A], [-L / 2, y1 - e, -A], [L / 2, y1 - e, -A]]); o.cara([[-L / 2, y0 - e, A], [L / 2, y0 - e, A], s[1], s[0]]); o.cara([[L / 2, y1 - e, -A], [-L / 2, y1 - e, -A], s[3], s[2]]); const n = max(1, round(L / 7.5)); for (let i = 0; i <= n; i++) { const x = -L / 2 + .4 + (L - .8) * i / n, zp = -A * .1; o.caja(x, -1.5, zp, .2, 1.5 + (y0 + y1) / 2 - .2, .26, 'bt'); o.cara([[x, y0 - .4, A * .92], [x, (y0 + y1) / 2 - .75, zp], [x, (y0 + y1) / 2 - .12, zp], [x, y0 - .12, A * .92]]); o.cara([[x, (y0 + y1) / 2 - .75, zp], [x, y1 - .45, -A * .92], [x, y1 - .12, -A * .92], [x, (y0 + y1) / 2 - .12, zp]]); o.cara([[x, y0 - .12, A * .92], [x, (y0 + y1) / 2 - .12, zp], [x, (y0 + y1) / 2 - .75, zp], [x, y0 - .4, A * .92]]); o.cara([[x, (y0 + y1) / 2 - .12, zp], [x, y1 - .12, -A * .92], [x, y1 - .45, -A * .92], [x, (y0 + y1) / 2 - .75, zp]]); } });
  });
}
/** Entrada acristalada con marquesina y rótulo (en marco de fachada, y=0 en el suelo). */
export function entrada(o, x, { w = 8, h = 3.4, vuelo = 2.6, col = '#d9d7cf', rot, sub, hl = .7, colR = '#33373a', yr, pilares = false, ancho, fondo } = {}) {
  o.en(x, 0, 0, 0, () => {
    if (o.lejos) return; const n = max(2, round(w / 2.2)); o.con('#2f3538', LISO, () => { o.caja(0, 0, .06, w + .3, h + .15, .12, 'bk'); }); for (let i = 0; i < n; i++) o.celda([[-w / 2 + w * i / n, .02, .14], [-w / 2 + w * (i + 1) / n, .02, .14], [-w / 2 + w * (i + 1) / n, h, .14], [-w / 2 + w * i / n, h, .14]], PAUT + (o.rnd() < .75 ? 1 : 0));
    if (vuelo) o.con(col, LISO, () => { o.caja(0, h + .1, vuelo / 2, w + 1.4, .32, vuelo, ''); if (pilares) for (const s of [-1, 1]) o.torno([[.13, -1], [.13, h + .1]], { x: s * (w / 2 + .3), z: vuelo - .3, seg: 8 }); });
    o.con('#b8b2a6', LISO, () => o.caja(0, -.6, (vuelo || 1.5) / 2 + .3, w + 1.6, .66, (vuelo || 1.5) + .6));
    if (rot) { const y = yr ?? h + .75; if (fondo) o.con(fondo, LISO, () => o.caja(0, y - .45, .1, ancho ? ancho + 1 : w + 1, hl * (sub ? 2.6 : 1.7) + .5, .2, 'k')); o.texto(rot, 0, y + (sub ? hl * 1.25 : 0), .24, hl, { col: colR, ancho }); if (sub) o.texto(sub, 0, y, .24, hl * .62, { col: colR }); }
  });
}
/** Poste de parada de autobús / tranvía, monolitos y señales */
export function monolito(o, a, zt, ry, { w = 1.6, h = 2.6, col = '#8c1f2c', t1 = '', t2 = '', colT = '#ffffff', hl = .22 } = {}) { const [p] = o.m([a]); if (o.suelo) zt = o.suelo(a[0], a[1]); o.en(p[0], zt, p[1], ry, () => { o.con(col, LISO, () => o.caja(0, -.6, 0, w, h + .6, .28)); if (!o.lejos) for (const r of [0, PI]) o.en(0, 0, 0, r, () => { o.texto(t1, 0, h - .75, .15, hl, { col: colT, ancho: t1 ? min(w - .2, t1.length * hl * .62) : 0 }); if (t2) o.texto(t2, 0, h - 1.25, .15, hl * .7, { col: colT, ancho: min(w - .2, t2.length * hl * .45) }); }); }); }

/** Registro de una zona que se construye a plazos. pasos: [fn(o), ...]; cada llamada de fx.js ejecuta uno. */
export function zona(key, nombre, x, y, radius, pasos, op = {}) {
  const alza = q => new Zona(q, x, y), todo = o => { for (const p of pasos) p(o); };
  return { key, nombre, id: null, x, z: -y, cota: 0, radius,
    build(q) { const o = alza(q); todo(o); return o.grupo(key, op); },
    /** suelo(x, y): cota real del terreno, para apoyar marquesinas y sacar plantas bajas en ladera */
    *plazos(q, suelo) { const o = alza(q); o.suelo = suelo; for (const p of pasos) { p(o); yield null; } yield o.grupo(key, op); },
    far() { const o = new Zona(0, x, y, true); todo(o); return o.malla(key); } };
}
export { pano, NEGRO, LAMA };
