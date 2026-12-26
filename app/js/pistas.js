// Pistas deportivas de toda la ciudad (pipeline/32_pistas.py → data/pistas.json): suelo con su color real y sus rayas, porterías, canastas, redes y jaulas.
// Una malla por manzana de 250 m con todo dentro: las rayas van en el atlas (así no parpadean de lejos) y el color del suelo en los vértices.
import * as THREE from 'three';
import { lampify } from './materials.js';

const { PI, sin, cos, hypot, max, min, ceil, round, floor } = Math, B = 250, R1 = 520, T = 2048;
// casillas del atlas [x, y, ancho, alto], por deporte: fútbol 11, fútbol 7, sala, baloncesto, tenis, pádel, sala y baloncesto, sólo suelo
const CAS = [[0, 0, 1024, 704], [1024, 0, 1024, 704], [0, 704, 1024, 512], [1024, 1216, 1024, 512], [0, 1216, 1024, 512], [0, 1728, 640, 320], [1024, 704, 1024, 512], [640, 1728, 320, 320]];
const MED = [[107, 70], [65, 44], [42, 22], [28.6, 15.8], [35, 17], [20, 10], [42, 22]]; // metros que abarca cada casilla
const MALLA = [1024, 1728, 512, 256], LISO = [1700, 1800, 40, 40];

function atlas(px) {
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'); let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; g.scale(px / T, px / T);
  const tono = (v, a = 1) => `rgba(${v},${v},0,${a})`, raya = '#c0c0ff'; // el suelo va en rojo y verde (tono) y la raya en azul: los separa el sombreador
  CAS.forEach(([x, y, w, h], k) => {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = tono(200); g.fillRect(x, y, w, h);
    if (k < 2) for (let i = 1; i < 12; i += 2) { g.fillStyle = tono(182); g.fillRect(x + i * w / 12, y, w / 12, h); }
    for (let i = 0; i < 260; i++) { const a = x + rnd() * w, b = y + rnd() * h, r = 14 + rnd() * 70, q = g.createRadialGradient(a, b, 0, a, b, r), v = rnd() < .5 ? 150 : 240; q.addColorStop(0, tono(v, .16)); q.addColorStop(1, tono(v, 0)); g.fillStyle = q; g.fillRect(a - r, b - r, 2 * r, 2 * r); }
    for (let i = 0; i < 5000; i++) { g.fillStyle = tono(rnd() < .5 ? 160 : 235, .3); g.fillRect(x + rnd() * w, y + rnd() * h, 1.6, 1.6); }
    if (k === 7) { g.restore(); return; }
    const [L, W] = MED[k]; g.translate(x + w / 2, y + h / 2); g.scale(w / L, h / W); g.strokeStyle = g.fillStyle = raya; g.lineWidth = k < 2 ? .16 : .09;
    const rect = (a, b, u, v) => g.strokeRect(a, b, u - a, v - b), lin = (a, b, u, v) => { g.beginPath(); g.moveTo(a, b); g.lineTo(u, v); g.stroke(); }, arc = (a, b, r, p, q) => { g.beginPath(); g.arc(a, b, r, p, q); g.stroke(); }, dos = fn => { for (const m of [1, -1]) { g.save(); g.scale(m, 1); fn(); g.restore(); } };
    /** l, a: medio largo y medio ancho; ar, aa: área; pe: punto de penalti; r: círculo central */
    const fut = (l, a, ar, aa, pe, r) => { rect(-l, -a, l, a); lin(0, -a, 0, a); arc(0, 0, r, 0, 2 * PI); dos(() => {
      if (ar) { rect(-l, -aa, -l + ar, aa); if (k === 0) { rect(-l, -9.16, -l + 5.5, 9.16); arc(-l + pe, 0, 9.15, -.93, .93); } } else { g.beginPath(); g.moveTo(-l, -7.5); g.arc(-l, -1.5, 6, -PI / 2, 0); g.lineTo(-l + 6, 1.5); g.arc(-l, 1.5, 6, 0, PI / 2); g.stroke(); }
      g.beginPath(); g.arc(-l + pe, 0, .13, 0, 7); g.fill(); }); };
    const bal = (l, a) => { rect(-l, -a, l, a); lin(0, -a, 0, a); arc(0, 0, 1.8, 0, 2 * PI); dos(() => { rect(-l, -2.45, -l + 5.8, 2.45); arc(-l + 5.8, 0, 1.8, -PI / 2, PI / 2); g.beginPath(); g.moveTo(-l, -6.6); g.lineTo(-l + 3, -6.6); g.arc(-l + 1.6, 0, 6.75, -1.36, 1.36); g.lineTo(-l, 6.6); g.stroke(); }); };
    if (k === 0) fut(52.3, 33.8, 16.5, 20.16, 11, 9.15); else if (k === 1) fut(31.3, 21, 12, 13, 9, 6); else if (k === 2) fut(20, 10, 0, 0, 6, 3); else if (k === 3) bal(14, 7.5); else if (k === 6) { fut(20, 10, 0, 0, 6, 3); bal(14, 7.5); }
    else if (k === 4) { g.fillStyle = tono(228); g.fillRect(-11.9, -5.5, 23.8, 11); g.strokeStyle = raya; rect(-11.885, -5.485, 11.885, 5.485); rect(-11.885, -4.115, 11.885, 4.115); lin(-6.4, -4.115, -6.4, 4.115); lin(6.4, -4.115, 6.4, 4.115); lin(-6.4, 0, 6.4, 0); }
    else { lin(-6.95, -5, -6.95, 5); lin(6.95, -5, 6.95, 5); lin(-6.95, 0, 6.95, 0); }
    g.restore();
  });
  const [x, y, w, h] = MALLA; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.strokeStyle = tono(200); g.lineWidth = 1.7; g.beginPath(); for (let i = -h; i < w + h; i += 12.8) { g.moveTo(x + i, y); g.lineTo(x + i + h, y + h); g.moveTo(x + i + h, y); g.lineTo(x + i, y + h); } g.stroke(); g.restore(); // simple torsión: 4 m a lo largo, 2 de alto
  g.fillStyle = tono(200); g.fillRect(LISO[0] - 60, LISO[1] - 60, 160, 160); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t;
}
let MAT = null;
const material = (px, fina) => { if (MAT) return MAT; // color de vértice por el tono del atlas; la raya, blanca
  const m = new THREE.MeshStandardMaterial({ map: atlas(px), vertexColors: true, roughness: .9, side: THREE.DoubleSide, alphaTest: fina ? .06 : .24, alphaToCoverage: fina, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 pT=texture2D(map,vMapUv);diffuseColor.a*=pT.a;').replace('#include <color_fragment>', 'diffuseColor.rgb*=vColor*pT.r*1.28;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.62,.59),clamp((pT.b-.15)*1.4,0.,.92));'); };
  m.customProgramCacheKey = () => 'pistas'; return MAT = lampify(m); };

const lineal = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
/** color de la foto → albedo: la ortofoto sale lavada; se le devuelve algo de saturación y se baja a la claridad de un firme */
export function albedo(hex) { const n = parseInt(hex, 16), c = [n >> 16, n >> 8 & 255, n & 255].map(lineal), l = c[0] * .3 + c[1] * .59 + c[2] * .11; return c.map(v => max(.015, min(.55, (l + (v - l) * 1.45) * .8))); }
const VERDE = [.022, .058, .043], NEGRO = [.02, .023, .026], BLANCO = [.62, .62, .6], ROJO = [.42, .035, .03], GRIS = [.3, .31, .31];

/** jaula de cada pista en su marco (u a lo largo, v a lo ancho): paños de malla [u0, v0, u1, v1, z0, z1]. En el pádel, los fondos bajo 3 m son de vidrio y no se dibujan */
function cierres(d, l, w) {
  if (d === 4) { const a = l / 2 + .1, b = w / 2 + .1; return [[-a, -b, a, -b, 0, 3], [a, -b, a, b, 0, 3], [a, b, -a, b, 0, 3], [-a, b, -a, -b + 1.3, 0, 3]]; }
  if (d === 5) { const a = l / 2, b = w / 2, k = a * .6, p = 1.1; return [[-a, -b, -a, b, 3, 4], [a, -b, a, b, 3, 4], ...[-1, 1].flatMap(s => [[-a, s * b, -k, s * b, 3, 4], [k, s * b, a, s * b, 3, 4], [-k, s * b, -p, s * b, 0, 3], [p, s * b, k, s * b, 0, 3]])]; }
  return [];
}
const PORT = [[7.32, 2.44, 2, 52.3 / 53.5], [6, 2.1, 1.6, 31.3 / 32.5], [3, 2, 1, 20 / 21], 0, 0, 0, [3, 2, 1, 20 / 21]]; // portería: ancho, alto, fondo y raya de meta en fracción del medio largo
const FONDO = { 3: [14 / 14.3, 1], 6: [14 / 21, 1.6] }; // canasta: raya de fondo y retranqueo del poste

export class Pistas {
  constructor(L, ter, q = {}) { this.ter = ter; this.fina = q.msaa > 0; this.px = q.radius < 260 ? 1024 : 2048; this.cel = new Map(); for (const [x, y, t, l, w, d, c] of L) { const i = floor(x / B), j = floor(y / B), k = i + '_' + j; if (!this.cel.has(k)) this.cel.set(k, { x: i * B, y: j * B, L: [], G: null }); this.cel.get(k).L.push({ x, y, t: t / 100, l: l / 10, w: w / 10, d, c }); } }
  /** monta lo cercano, como mucho una manzana por llamada; dice si ha cambiado algo */
  update(x, y, scene) {
    let hecho = false; for (const c of this.cel.values()) { const r = hypot(max(c.x - x, 0, x - c.x - B), max(c.y - y, 0, y - c.y - B)); if (r < R1 && !c.G && !hecho) { scene.add(c.G = this.monta(c)); hecho = true; } else if (r > R1 + 200 && c.G) { scene.remove(c.G); c.G.geometry.dispose(); c.G = null; hecho = true; } } return hecho;
  }
  monta(c) {
    const P = [], N = [], U = [], K = [], I = [], { ter } = this; let o, co, si; const M = (u, v) => [o.x + u * co - v * si, o.y + u * si + v * co], Z = (u, v) => { const [a, b] = M(u, v); return ter.at(a, b); }, V = (u, v, z) => { const [a, b] = M(u, v); return [a - c.x, z, c.y - b]; };
    const uv = ([x, y, w, h], a, b) => [(x + a * w) / T, 1 - (y + b * h) / T], F0 = uv(LISO, .5, .5), add = (p, n, u, col) => { P.push(...p); N.push(...n); U.push(...u); K.push(...col); return P.length / 3 - 1; };
    const cara = (a, b, d, e, col, u4) => { const p = b.map((v, i) => v - a[i]), q = e.map((v, i) => v - a[i]), n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = hypot(...n) || 1, m = n.map(v => v / l), s = [a, b, d, e].map((r, i) => add(r, m, u4 ? u4[i] : F0, col)); I.push(s[0], s[1], s[2], s[0], s[2], s[3]); };
    const barra = (a, b, r, col) => { // prisma cuadrado entre dos puntos [u, v, z]
      const d = b.map((v, i) => v - a[i]), l = hypot(...d) || 1, e = d.map(v => v / l), h = hypot(e[0], e[1]), p = h < .3 ? [1, 0, 0] : [-e[1] / h, e[0] / h, 0], q = [e[1] * p[2] - e[2] * p[1], e[2] * p[0] - e[0] * p[2], e[0] * p[1] - e[1] * p[0]], X = (s, i, j) => V(...s.map((v, k) => v + (p[k] * i + q[k] * j) * r));
      for (const [i, j, m, n] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) cara(X(a, i, j), X(a, m, n), X(b, m, n), X(b, i, j), col);
    };
    const malla = (a, b, z0, z1, col, esc = 1) => { const l = hypot(b[0] - a[0], b[1] - a[1]), n = max(1, ceil(l / 4 / esc)), m = max(1, ceil((z1 - z0) / 2 / esc)), t = min(1, l / n / 4 / esc), h = min(1, (z1 - z0) / m / 2 / esc), en = f => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], W = MALLA; for (let i = 0; i < n; i++) { const p = en(i / n), q = en((i + 1) / n), za = Z(...p), zb = Z(...q); for (let k = 0; k < m; k++) { const s = z0 + (z1 - z0) * k / m, r = z0 + (z1 - z0) * (k + 1) / m; cara(V(...p, za + s), V(...q, zb + s), V(...q, zb + r), V(...p, za + r), col, [uv(W, 0, h), uv(W, t, h), uv(W, t, 0), uv(W, 0, 0)]); } } };
    for (o of c.L) {
      co = cos(o.t); si = sin(o.t); const { l, w, d } = o, col = albedo(o.c), nu = ceil(l / 2.5), nv = ceil(w / 2.5), s0 = P.length / 3, n = [0, 0, 0], C = CAS[d], e = .004;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [a, b] = M((i / nu - .5) * l, (j / nv - .5) * w); ter.normal(a, b, n); add([a - c.x, ter.at(a, b) + .05, c.y - b], n, uv(C, e + i / nu * (1 - 2 * e), e + j / nv * (1 - 2 * e)), col); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = s0 + j * (nu + 1) + i, b = a + nu + 1; I.push(a, a + 1, b + 1, a, b + 1, b); }
      if (PORT[d]) { const [g, h, m, k] = PORT[d], u = l / 2 * k, r = .05, f = [[0, 1], [min(1, g / 5), 1], [min(1, g / 5), 0], [0, 0]].map(q => uv(MALLA, ...q)), rj = d > 1 && (o.x * 7 | 0) % 3; // porterías: marco (en las de sala, a franjas rojas), codos y red
        for (const s of [-1, 1]) { const z = Z(s * u, 0), t = s * (u + m), q = s * (u + m / 2); for (const v of [-g / 2, g / 2]) { barra([s * u, v, z - .1], [s * u, v, z + h], r, BLANCO); if (rj) for (const y of [.2, .9, 1.6]) barra([s * u, v, z + y], [s * u, v, z + y + .35], r * 1.08, ROJO); barra([s * u, v, z + h], [q, v, z + h], r * .6, GRIS); barra([q, v, z + h], [t, v, z], r * .6, GRIS); cara(V(s * u, v, z), V(t, v, z), V(q, v, z + h), V(s * u, v, z + h), BLANCO, f); }
          barra([s * u, -g / 2, z + h], [s * u, g / 2, z + h], r, BLANCO); cara(V(t, -g / 2, z), V(t, g / 2, z), V(q, g / 2, z + h), V(q, -g / 2, z + h), BLANCO, f); } }
      if (FONDO[d]) { const [k, f] = FONDO[d], u = l / 2 * k; for (const s of [-1, 1]) { const z = Z(s * (u + f), 0), q = u - 1.2, y = q - .38; barra([s * (u + f), 0, z - .1], [s * (u + f), 0, z + 2.9], .09, d === 6 ? GRIS : VERDE); barra([s * (u + f), 0, z + 2.85], [s * (u - 1.15), 0, z + 3.25], .06, GRIS); // canastas
        for (const t of [0, .04]) cara(V(s * (q + t), -.9, z + 2.9), V(s * (q + t), .9, z + 2.9), V(s * (q + t), .9, z + 3.95), V(s * (q + t), -.9, z + 3.95), t ? GRIS : BLANCO); for (let i = 0; i < 8; i++) { const a = i * PI / 4, b = a + PI / 4; barra([s * (y + .23 * cos(a)), .23 * sin(a), z + 3.05], [s * (y + .23 * cos(b)), .23 * sin(b), z + 3.05], .012, ROJO); } } }
      if (d === 4 || d === 5) { const b = d === 4 ? 6.4 : w / 2, z = Z(0, 0), h = .92, J = d === 4 ? VERDE : NEGRO; malla([0, -b], [0, b], .05, h, NEGRO, .5); barra([0, -b, z + h], [0, b, z + h], .035, BLANCO); for (const v of [-b, b]) barra([0, v, z - .1], [0, v, z + 1.05], .045, NEGRO); // red con cinta blanca, y jaula
        for (const [a, p, q, r, z0, z1] of cierres(d, l, w)) { malla([a, p], [q, r], z0, z1, J); const k = max(1, round(hypot(q - a, r - p) / 3)); for (let i = 0; i <= k; i++) { const u = a + (q - a) * i / k, v = p + (r - p) * i / k, y = Z(u, v); barra([u, v, y - .1], [u, v, y + z1], .035, J); } for (const t of z0 > 2 ? [z0, z1] : [z1]) barra([a, p, Z(a, p) + t], [q, r, Z(q, r) + t], .028, J); } }
    }
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', K, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(I); g.computeBoundingSphere(); const m = new THREE.Mesh(g, material(this.px, this.fina)); m.position.set(c.x, 0, -c.y); m.receiveShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; return m;
  }
  /** choques: jaulas de tenis y pádel como paredes; porterías y canastas como postes */
  muros(x, y, R, out) {
    const i0 = floor((x - R - 60) / B), i1 = floor((x + R + 60) / B), j0 = floor((y - R - 60) / B), j1 = floor((y + R + 60) / B);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = this.cel.get(i + '_' + j); if (c) for (const o of c.L) { if (hypot(o.x - x, o.y - y) > R + o.l) continue; if (!o.W) this.cerca(o);
      for (const s of o.W) if (min(s[0], s[2]) < x + R && max(s[0], s[2]) > x - R && min(s[1], s[3]) < y + R && max(s[1], s[3]) > y - R) out.walls.push(s); for (const p of o.Q) if (Math.abs(p[0] - x) < R && Math.abs(p[1] - y) < R) out.posts.push(p); } }
  }
  cerca(o) {
    const a = cos(o.t), b = sin(o.t), m = (u, v) => [o.x + u * a - v * b, o.y + u * b + v * a], { d, l, w } = o; o.W = []; o.Q = [];
    if (d === 4) for (const s of cierres(d, l, w)) o.W.push([...m(s[0], s[1]), ...m(s[2], s[3])]); if (d === 5) for (const s of [-1, 1]) { o.W.push([...m(s * l / 2, -w / 2), ...m(s * l / 2, w / 2)]); for (const t of [-1, 1]) o.W.push([...m(t * 1.1, s * w / 2), ...m(t * l / 2, s * w / 2)]); }
    if (d === 4 || d === 5) { const h = d === 4 ? 6.4 : w / 2; o.W.push([...m(0, -h), ...m(0, h)]); }
    if (PORT[d]) for (const s of [-1, 1]) for (const v of [-.5, .5]) o.Q.push([...m(s * l / 2 * PORT[d][3], v * PORT[d][0]), .1]); if (FONDO[d]) for (const s of [-1, 1]) o.Q.push([...m(s * (l / 2 * FONDO[d][0] + FONDO[d][1]), 0), .14]);
  }
}
