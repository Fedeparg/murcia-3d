// Taller común de los edificios singulares: utilidades, texturas procedurales y la clase Obra (constructor de geometría).
//
//   LANDMARKS[i] = { key, nombre, id, x, z, cota, radius, build(quality), far() }
//   - x, z: centro de la huella real en el mundo (X este, Z sur).  cota: altura del terreno que se recomienda
//     para y=0 (en los edificios grandes el MDT incluye el propio edificio, así que se toma la del entorno).
//   - build(quality) -> THREE.Group con 1..4 mallas fusionadas. quality: 'baja' | 'media' | 'alta' (o 0..2).
//   - group.userData.farMesh (si existe) versión lejana; far() la construye sin crear el modelo completo.
//   - group.userData.setNight(v) v 0..1: iluminación nocturna (ventanas, focos y rótulos).
//   También se exportan puentes y esculturas sueltas (buildPuenteCalatrava, buildPuenteViejo...).
//
// Todo lo opaco comparte UN material: un MeshStandardMaterial cuya textura es un array de capas (sillería, ladrillo,
// teja, etc.) elegidas por vértice, de modo que cada monumento cuesta una sola draw call de fábrica + vidrio + reja + rótulos.
import * as THREE from 'three';

const PI = Math.PI, TAU = PI * 2;
const { sin, cos, abs, min, max, hypot, floor, round, sqrt } = Math;

// ───────────────────────────── utilidades ─────────────────────────────
const _cache = new Map();
/** Color sRGB '#rrggbb' -> [r,g,b] lineal (con caché). */
function C(hex) {
  let c = _cache.get(hex);
  if (!c) { const k = new THREE.Color(hex); c = [k.r, k.g, k.b]; _cache.set(hex, c); }
  return c;
}
const osc = (c, f) => [c[0] * f, c[1] * f, c[2] * f];               // oscurecer / aclarar
const mez = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Generador pseudoaleatorio determinista. */
function azar(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const area2 = p => { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const q = p[(i + 1) % n]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
/** Polígono en planta [x,z] orientado para que el exterior quede en (-dz,dx) de cada lado (visto desde fuera, izquierda -> derecha). */
const planta = p => (area2(p) > 0 ? p.slice().reverse() : p.slice());
/** Desplaza un polígono de planta hacia fuera (d>0) o dentro (d<0) con ingletes. */
function desplaza(p, d, cerrado = true) {
  const n = p.length, r = [];
  for (let i = 0; i < n; i++) {
    const a = p[cerrado ? (i + n - 1) % n : max(0, i - 1)], b = p[i], c = p[cerrado ? (i + 1) % n : min(n - 1, i + 1)];
    let x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = c[0] - b[0], y2 = c[1] - b[1];
    let l1 = hypot(x1, y1), l2 = hypot(x2, y2);
    if (l1 < 1e-6) { x1 = x2; y1 = y2; l1 = l2; } if (l2 < 1e-6) { x2 = x1; y2 = y1; l2 = l1; }
    x1 /= l1; y1 /= l1; x2 /= l2; y2 /= l2;
    let mx = -(y1 + y2), my = x1 + x2; const l = hypot(mx, my) || 1; mx /= l; my /= l;
    const k = d / max(0.35, mx * -y1 + my * x1);
    r.push([b[0] + mx * k, b[1] + my * k]);
  }
  return r;
}
const regular = (n, R, cx = 0, cz = 0, a0 = 0) => planta(Array.from({ length: n }, (_, i) => [cx + R * sin(a0 + i * TAU / n), cz + R * cos(a0 + i * TAU / n)]));
const rectp = (x0, z0, x1, z1) => planta([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
/** Arco de puntos en el plano XY. */
function arcoPts(cx, cy, rx, ry, a0, a1, n) { const r = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; r.push([cx + rx * cos(a), cy + ry * sin(a)]); } return r; }

// ───────────────────────────── texturas procedurales ─────────────────────────────
// Capas del array. RGB = factor de albedo (128 = neutro), A = altura para el relieve.
const LISO = 0, PIEDRA = 1, LADRILLO = 2, TEJA = 3, VIDRIADA = 4, HORMIGON = 5, CHAPA = 6, ROCA = 7, BUTACA = 8, CESPED = 9;
const ESC = [5, 4.8, 1.6, 1.6, 1.6, 6, 2, 9, 2, 4];                             // metros por baldosa
const RUG = [.92, .86, .9, .82, .22, .88, .38, .97, .5, 1];
const MET = [0, 0, 0, 0, .05, 0, .55, 0, 0, 0];
const REL = [.012, .03, .018, .08, .03, .015, .03, .2, .0, .018];                // profundidad del relieve en metros
const TT = 512;

function lienzo(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }
/** Ruido de valor periódico, varias octavas, 0..1 */
function ruido(rnd, n0, oct) {
  const capas = []; for (let o = 0; o < oct; o++) { const n = n0 << o; capas.push([n, Float32Array.from({ length: n * n }, rnd)]); }
  return (u, v) => { let s = 0, a = .5, t = 0; for (const [n, g] of capas) { const x = u * n, y = v * n, i = floor(x), j = floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), I = ((i % n) + n) % n, J = ((j % n) + n) % n, I1 = (I + 1) % n, J1 = (J + 1) % n; s += a * ((g[J * n + I] * (1 - sx) + g[J * n + I1] * sx) * (1 - sy) + (g[J1 * n + I] * (1 - sx) + g[J1 * n + I1] * sx) * sy); t += a; a *= .55; } return s / t; };
}
let _array = null;
function texturaCapas() {
  if (_array) return _array;
  const N = ESC.length, data = new Uint8Array(TT * TT * 4 * N), rnd = azar(7);
  const n1 = ruido(rnd, 4, 6), n2 = ruido(rnd, 16, 4), n3 = ruido(rnd, 64, 2);
  const pinta = (capa, f) => { let k = capa * TT * TT * 4; for (let j = 0; j < TT; j++) for (let i = 0; i < TT; i++) { const r = f(i / TT, j / TT, i, j); data[k++] = max(0, min(255, r[0] * 127.5)); data[k++] = max(0, min(255, r[1] * 127.5)); data[k++] = max(0, min(255, r[2] * 127.5)); data[k++] = max(0, min(255, r[3] * 255)); } };
  const g = (v, h) => [v, v, v, h];
  // 0 enlucido: manchas suaves y chorretones verticales
  pinta(LISO, (u, v) => g(.86 + .2 * n1(u, v) + .06 * n2(u * 1, v * .25) + .04 * (n3(u, v) - .5), n2(u, v) * .6 + n3(u, v) * .4));
  // 1 sillería: 12 hiladas de 40 cm con llagas y sillares de tono distinto
  const hil = Array.from({ length: 12 }, () => { const a = []; let x = 0; while (x < .86) { a.push(x); x += .11 + rnd() * .1; } return { d: rnd(), a, t: a.map(() => .9 + rnd() * .2), c: a.map(() => rnd()) }; });
  pinta(PIEDRA, (u, v) => {
    const f = v * 12, h = hil[floor(f) % 12], fy = f - floor(f); let x = (u + h.d) % 1, k = h.a.length - 1; while (k > 0 && h.a[k] > x) k--;
    const x0 = h.a[k], x1 = k + 1 < h.a.length ? h.a[k + 1] : 1, dx = min(x - x0, x1 - x) * 4.8, dy = min(fy, 1 - fy) * .4, d = min(dx, dy), j = d < .011 ? 0 : min(1, (d - .011) / .02);
    const t = h.t[k] * (.84 + .24 * n1(u, v) + .1 * (n3(u, v) - .5)) * (.72 + .28 * j), w = h.c[k] * .06;
    return [t * (1 + w * .4), t, t * (1 - w), j * .75 + n2(u, v) * .25];
  });
  // 2 ladrillo visto, 24 hiladas en 1.6 m
  const lad = Float32Array.from({ length: 24 * 13 }, rnd);
  pinta(LADRILLO, (u, v) => {
    const f = v * 24, r = floor(f) % 24, fy = f - floor(f), sg = (r & 1) ? .5 : 0, xx = (u * 6 + sg) % 6, c = floor(xx), fx = xx - c, dx = min(fx, 1 - fx) * .267, dy = min(fy, 1 - fy) * .0667, m = min(dx, dy) < .006;
    if (m) { const t = 1.12 + .2 * n2(u, v); return [t, t * 1.18, t * 1.28, 0]; }
    const t = (.78 + .34 * lad[r * 13 + c]) * (.88 + .24 * n1(u, v)); return [t * 1.02, t, t * .97, .8 + .2 * n3(u, v)];
  });
  // 3 teja árabe: canales verticales (v sube por el faldón), 8 por 1.6 m y solapes cada 40 cm
  const tj = Float32Array.from({ length: 8 * 4 }, rnd);
  pinta(TEJA, (u, v) => {
    const x = u * 8, c = floor(x) % 8, fx = x - floor(x), y = v * 4 + (c & 1) * .13, r = floor(y) % 4, fy = y - floor(y), co = abs(fx - .5) * 2, al = co < .72 ? sqrt(1 - (co / .72) ** 2 * .9) : .12 * (co - .72);
    const t = (co < .72 ? .82 + .4 * tj[c * 4 + r] : .42) * (.82 + .34 * n1(u, v)) * (fy > .93 ? .6 : 1), w = tj[(c * 7 + r * 3) % 32];
    return [t * (1 + .06 * w), t * (1 - .05 * w), t * (1 - .12 * w), al * (.75 + .25 * (1 - fy))];
  });
  // 4 teja vidriada en escama
  const es = Float32Array.from({ length: 256 }, rnd);
  pinta(VIDRIADA, (u, v) => {
    const y = v * 12, r = floor(y), fy = y - r, x = u * 10 + (r & 1) * .5, c = floor(x), fx = x - c - .5, d = hypot(fx * 1.05, fy > .5 ? 0 : (.5 - fy) * .9), b = d < .47 ? 1 : 0;
    const t = (.72 + .55 * es[((c + 10) % 10) * 12 % 256 + r % 12]) * (b ? 1 : .55) * (.9 + .2 * n1(u, v)); return [t * .98, t, t * 1.02, b ? .6 + .4 * fy : 0];
  });
  // 5 hormigón / panel prefabricado: paneles de 3x1.5 m
  pinta(HORMIGON, (u, v) => { const x = (u * 2) % 1, y = (v * 4) % 1, d = min(min(x, 1 - x) * 3, min(y, 1 - y) * 1.5), j = d < .018 ? .55 : 1; return g(j * (.86 + .2 * n1(u, v) + .1 * n2(u, v * .2)), d < .018 ? 0 : .8 + .2 * n3(u, v)); });
  // 6 chapa grecada vertical, cresta cada 25 cm
  pinta(CHAPA, (u, v) => { const x = (u * 8) % 1, a = x < .45 ? 1 : x < .55 ? 1 - (x - .45) * 10 : x < .9 ? 0 : (x - .9) * 10; return g(.88 + .16 * a + .06 * n1(u, v * .3), a); });
  // 7 roca caliza: estratos y grietas
  pinta(ROCA, (u, v) => { const a = n1(u, v), b = n2(u, v), e = abs(n1((u + .3) % 1, (v + b * .04) % 1) - .5) * 2, t = .5 + .75 * a + .4 * (b - .5) - .16 * max(0, 1 - e / .1); return [t, t * .99, t * .96, a * .55 + b * .45 - .12 * max(0, 1 - e / .12)]; });
  // 8 filas de butacas: 4 asientos en 2 m, v 0..1 = una fila
  pinta(BUTACA, (u, v) => { const x = (u * 4) % 1, d = min(x, 1 - x), s = d > .06 && v > .12 && v < .94; return g(s ? .9 + .35 * v + .1 * (n2(u, v) - .5) : .3, s ? 1 : 0); });
  // 9 césped
  pinta(CESPED, (u, v) => { const t = .8 + .25 * n2(u, v) + .3 * (n3(u, v) - .5); return [t, t, t * .9, n3(u, v)]; });
  const t = new THREE.DataArrayTexture(data, TT, TT, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return (_array = t);
}

/** Material de fábrica (uno por monumento para poder iluminarlo de noche por separado; el programa se comparte). */
function matFabrica() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0 });
  const foco = { value: new THREE.Color(0, 0, 0) }; m.userData.foco = foco;
  m.onBeforeCompile = s => {
    s.uniforms.uCapas = { value: texturaCapas() }; s.uniforms.uFoco = foco;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 tuv; varying vec3 vTuv; varying float vNy;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vTuv = tuv; vNy = normal.y;`);
    const lista = a => a.map(v => v.toFixed(4)).join(',');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uCapas; uniform vec3 uFoco; varying vec3 vTuv; varying float vNy;
      const float kRug[${N_CAPAS}] = float[${N_CAPAS}](${lista(RUG)});
      const float kMet[${N_CAPAS}] = float[${N_CAPAS}](${lista(MET)});
      const float kRel[${N_CAPAS}] = float[${N_CAPAS}](${lista(REL)});`)
      .replace('#include <map_fragment>', `
      int capa = int(vTuv.z + .5); vec4 texCapa = texture(uCapas, vec3(vTuv.xy, float(capa)));
      diffuseColor.rgb *= texCapa.rgb * 2.0;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kRug[capa];')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kMet[capa];')
      .replace('#include <normal_fragment_maps>', `{
        vec2 dS = dFdx(vTuv.xy), dT = dFdy(vTuv.xy);
        vec2 dH = vec2(texture(uCapas, vec3(vTuv.xy + dS, float(capa))).a, texture(uCapas, vec3(vTuv.xy + dT, float(capa))).a) - texCapa.a;
        dH *= kRel[capa];
        vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), R1 = cross(sY, normal), R2 = cross(normal, sX);
        float fDet = dot(sX, R1) * faceDirection; vec3 gr = sign(fDet) * (dH.x * R1 + dH.y * R2);
        normal = normalize(abs(fDet) * normal - gr + normal * 1e-12);
      }`)
      .replace('#include <emissivemap_fragment>', `
      totalEmissiveRadiance += vColor * texCapa.rgb * 2.0 * uFoco * (1.0 - .62 * clamp(vNy + .15, 0.0, 1.0));`);
  };
  m.customProgramCacheKey = () => 'lm-fabrica';
  return m;
}
const N_CAPAS = ESC.length;

// Atlas 4x4 de huecos: ventanas (apagada / encendida), puertas, vidrieras, muro cortina, reloj.
const VEN = 0, VENL = 1, MAD = 2, MADL = 3, GOT = 4, GOTL = 5, CUR = 6, CURL = 7, PUE = 8, PUEV = 9, CANC = 10, PERS = 11, ESCA = 12, ESCAL = 13, NEGRO = 14, RELOJ = 15;
// Segunda mitad: carpintería actual. ALU corredera de aluminio, ALUP con estor, MURO vidrio tintado, PV panel solar, LAMA celosía, PAUT puerta automática, PERF chapa perforada, PORTON, CARTEL (se tiñe).
const ALU = 16, ALUL = 17, ALUP = 18, ALUPL = 19, MURO = 20, MUROL = 21, PV = 22, LAMA = 23, PAUT = 24, PAUTL = 25, PERF = 26, PORTON = 27, CARTEL = 28, FILAS = 8;
let _vidrio = null;
function matVidrio() {
  if (!_vidrio) {
    const T = 1024, S = T / 4, TH = S * FILAS, [c, x] = lienzo(T, TH), [e, y] = lienzo(T, TH), [r, w] = lienzo(T, TH);
    y.fillStyle = '#000'; y.fillRect(0, 0, T, TH); w.fillStyle = 'rgb(0,30,0)'; w.fillRect(0, 0, T, TH);      // G = rugosidad
    const cel = (i, f) => { const ox = (i % 4) * S, oy = floor(i / 4) * S; for (const k of [x, y, w]) { k.save(); k.beginPath(); k.rect(ox, oy, S, S); k.clip(); k.translate(ox, oy); } f(); for (const k of [x, y, w]) k.restore(); };
    const cristal = (a, b, cw, ch, luz) => {
      const gr = x.createLinearGradient(a, b, a + cw * .4, b + ch); gr.addColorStop(0, luz ? '#4a4436' : '#5d7182'); gr.addColorStop(.5, luz ? '#39362f' : '#2f3c47'); gr.addColorStop(1, luz ? '#25252a' : '#161d24'); x.fillStyle = gr; x.fillRect(a, b, cw, ch);
      if (luz) { const l = y.createLinearGradient(0, b, 0, b + ch); l.addColorStop(0, '#ffd08a'); l.addColorStop(1, '#c98a45'); y.fillStyle = l; y.fillRect(a, b, cw, ch); }
    };
    const barras = (col, xs, ys, g) => { x.fillStyle = col; y.fillStyle = '#000'; w.fillStyle = 'rgb(0,190,0)'; for (const k of [x, y, w]) { for (const v of xs) k.fillRect(v * S - g / 2, 0, g, S); for (const v of ys) k.fillRect(0, v * S - g / 2, S, g); } };
    for (const [i, luz, col] of [[VEN, 0, '#e9e4d6'], [VENL, 1, '#e9e4d6'], [MAD, 0, '#4a3322'], [MADL, 1, '#4a3322']]) cel(i, () => { cristal(0, 0, S, S, luz); barras(col, [0, .5, 1], [0, 1], 22); barras(col, [.25, .75], [.3, .55, .78], 7); });
    for (const [i, luz] of [[GOT, 0], [GOTL, 1]]) cel(i, () => { cristal(0, 0, S, S, luz); const pal = ['#7a2f2a', '#2c4f7c', '#8d7a38', '#3c6b4b', '#5a4a72']; x.globalAlpha = .45; for (let a = 0; a < 12; a++) for (let b = 0; b < 16; b++) { x.fillStyle = pal[(a * 7 + b * 3 + a * b) % 5]; x.fillRect(a * S / 12, b * S / 16, S / 12, S / 16); } x.globalAlpha = 1; barras('#b8a27c', [0, .333, .667, 1], [], 16); barras('#8d7b5c', [], [.25, .5, .75], 5); });
    for (const [i, luz] of [[CUR, 0], [CURL, 1]]) cel(i, () => { cristal(0, 0, S, S, 0); if (luz) for (const q of [[0, 1], [1, 1], [3, 1], [2, 2], [0, 3], [1, 2], [3, 3], [2, 0]]) { y.fillStyle = '#e8c48a'; y.fillRect(q[0] * S / 4, q[1] * S / 4, S / 4, S / 4); } barras('#9aa3a8', [0, .25, .5, .75, 1], [0, .25, .5, .75, 1], 6); });
    for (const [i, a, b] of [[PUE, '#4b2f1c', '#6a4529'], [PUEV, '#26382c', '#3a5240']]) cel(i, () => { x.fillStyle = a; x.fillRect(0, 0, S, S); w.fillStyle = 'rgb(0,170,0)'; w.fillRect(0, 0, S, S); x.fillStyle = b; for (let p = 0; p < 4; p++) for (let q = 0; q < 6; q++) x.fillRect(p * S / 4 + 8, q * S / 6 + 7, S / 4 - 16, S / 6 - 14); x.fillStyle = 'rgba(0,0,0,.35)'; for (let p = 0; p < 4; p++) for (let q = 0; q < 6; q++) x.fillRect(p * S / 4 + 8, (q + 1) * S / 6 - 12, S / 4 - 16, 5); x.fillStyle = '#120b06'; x.fillRect(S / 2 - 3, 0, 6, S); x.fillStyle = '#b79a55'; for (let p = 0; p < 8; p++) for (let q = 0; q < 7; q++) { x.beginPath(); x.arc((p + .5) * S / 8, q * S / 6, 3, 0, 7); x.fill(); } });
    cel(CANC, () => { cristal(0, 0, S, S, 1); x.fillStyle = 'rgba(10,10,10,.55)'; x.fillRect(0, 0, S, S); y.fillStyle = 'rgba(0,0,0,.35)'; y.fillRect(0, 0, S, S); barras('#1a1a1a', Array.from({ length: 17 }, (_, k) => k / 16), [0, .06, .45, .5, .94, 1], 6); });
    cel(PERS, () => { x.fillStyle = '#17130f'; x.fillRect(0, 0, S, S); w.fillStyle = 'rgb(0,230,0)'; w.fillRect(0, 0, S, S); x.fillStyle = '#5b4a39'; for (let q = 0; q < 14; q++) x.fillRect(0, q * S / 14, S, S / 30); });
    for (const [i, luz] of [[ESCA, 0], [ESCAL, 1]]) cel(i, () => { cristal(0, 0, S, S, luz); barras('#2b2e31', [0, .333, .667, 1], [0, .22, 1], 9); });
    cel(NEGRO, () => { x.fillStyle = '#0d0b0a'; x.fillRect(0, 0, S, S); w.fillStyle = 'rgb(0,240,0)'; w.fillRect(0, 0, S, S); });
    cel(RELOJ, () => { for (const k of [x, y]) { k.fillStyle = k === x ? '#efe9d6' : '#c9b88a'; k.fillRect(0, 0, S, S); k.strokeStyle = '#1b1815'; k.lineCap = 'butt'; for (let h = 0; h < 12; h++) { const a = h * TAU / 12; k.lineWidth = h % 3 ? 7 : 12; k.beginPath(); k.moveTo(S / 2 + sin(a) * S * .34, S / 2 - cos(a) * S * .34); k.lineTo(S / 2 + sin(a) * S * .43, S / 2 - cos(a) * S * .43); k.stroke(); } k.lineWidth = 5; k.beginPath(); k.arc(S / 2, S / 2, S * .46, 0, 7); k.stroke(); k.lineWidth = 11; k.beginPath(); k.moveTo(S / 2, S / 2); k.lineTo(S * .5 - S * .2, S * .5 - S * .12); k.stroke(); k.lineWidth = 7; k.beginPath(); k.moveTo(S / 2, S / 2); k.lineTo(S * .5 + S * .17, S * .5 - S * .32); k.stroke(); } w.fillStyle = 'rgb(0,120,0)'; w.fillRect(0, 0, S, S); });
    // ── carpintería actual ──
    const tinte = (a, b, cw, ch, c0, c1, c2) => { const g = x.createLinearGradient(a, b, a + cw * .55, b + ch); g.addColorStop(0, c0); g.addColorStop(.55, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fillRect(a, b, cw, ch); };
    const luzI = (a, b, cw, ch) => { const l = y.createLinearGradient(0, b, 0, b + ch); l.addColorStop(0, '#fff2d4'); l.addColorStop(.5, '#cdb58d'); l.addColorStop(1, '#8d7a5e'); y.fillStyle = l; y.fillRect(a, b, cw, ch); };
    for (const [i, luz, estor] of [[ALU, 0, 0], [ALUL, 1, 0], [ALUP, 0, 1], [ALUPL, 1, 1]]) cel(i, () => { tinte(0, 0, S, S, '#77868f', '#3c4a54', '#1d262d'); if (luz) luzI(0, 0, S, S); x.fillStyle = 'rgba(200,215,222,.10)'; x.beginPath(); x.moveTo(20, S); x.lineTo(110, 0); x.lineTo(150, 0); x.lineTo(60, S); x.fill(); const h = estor ? S * .62 : S * .16; x.fillStyle = '#b9b2a2'; x.fillRect(0, 0, S, h); w.fillStyle = 'rgb(0,200,0)'; w.fillRect(0, 0, S, h); if (luz) { y.fillStyle = '#5a4c36'; y.fillRect(0, 0, S, h); } x.fillStyle = 'rgba(70,62,50,.35)'; for (let k = 0; k < h; k += 11) x.fillRect(0, k, S, 2); barras('#d3d5d2', [0, .5, 1], [0, 1], 15); });
    for (const [i, luz] of [[MURO, 0], [MUROL, 1]]) cel(i, () => { tinte(0, 0, S, S, '#6f8895', '#35505f', '#182a34'); if (luz) luzI(0, S * .12, S, S * .88); x.fillStyle = 'rgba(214,230,238,.09)'; x.beginPath(); x.moveTo(0, S * .8); x.lineTo(S * .7, 0); x.lineTo(S, 0); x.lineTo(S * .1, S); x.lineTo(0, S); x.fill(); barras('#59636a', [0, 1], [0, 1], 9); barras('#59636a', [], [.22], 5); });
    cel(PV, () => { x.fillStyle = '#9aa3aa'; x.fillRect(0, 0, S, S); for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) { const X = a * S / 4 + 3, Y = b * S / 2 + 3, W = S / 4 - 6, H = S / 2 - 6; tinte(X, Y, W, H, '#22355c', '#16233f', '#101a30'); x.fillStyle = 'rgba(150,170,200,.22)'; for (let k = 1; k < 6; k++) x.fillRect(X + W * k / 6, Y, 1, H); for (let k = 1; k < 10; k++) x.fillRect(X, Y + H * k / 10, W, 1); } w.fillStyle = 'rgb(0,60,0)'; w.fillRect(0, 0, S, S); });
    cel(LAMA, () => { x.fillStyle = '#4b4b4b'; x.fillRect(0, 0, S, S); w.fillStyle = 'rgb(0,130,0)'; w.fillRect(0, 0, S, S); for (let k = 0; k < 12; k++) { const g = x.createLinearGradient(0, k * S / 12, 0, (k + .7) * S / 12); g.addColorStop(0, '#f4f4f4'); g.addColorStop(1, '#a8a8a8'); x.fillStyle = g; x.fillRect(0, k * S / 12, S, S / 12 * .7); } });
    for (const [i, luz] of [[PAUT, 0], [PAUTL, 1]]) cel(i, () => { tinte(0, 0, S, S, '#5f7683', '#2b3d48', '#141f27'); if (luz) luzI(0, 0, S, S); barras('#33393d', [0, .25, .5, .75, 1], [0, .2, 1], 8); x.fillStyle = 'rgba(235,240,242,.55)'; x.fillRect(0, S * .58, S, 5); });
    cel(PERF, () => { x.fillStyle = '#e8e8e8'; x.fillRect(0, 0, S, S); w.fillStyle = 'rgb(0,110,0)'; w.fillRect(0, 0, S, S); x.fillStyle = '#6e7072'; for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) { x.beginPath(); x.arc((a + .5 + (b & 1) * .5) * S / 16, (b + .5) * S / 16, 4.4, 0, 7); x.fill(); } });
    cel(PORTON, () => { x.fillStyle = '#d6d8d8'; x.fillRect(0, 0, S, S); w.fillStyle = 'rgb(0,140,0)'; w.fillRect(0, 0, S, S); x.fillStyle = '#8f9496'; for (let k = 0; k < 7; k++) x.fillRect(0, k * S / 7, S, 4); x.fillStyle = '#2c3a44'; for (let k = 0; k < 4; k++) x.fillRect(k * S / 4 + 14, S * 3 / 7 + 9, S / 4 - 28, S / 7 - 18); });
    cel(CARTEL, () => { const g = x.createLinearGradient(0, 0, S, S); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#9a9a9a'); x.fillStyle = g; x.fillRect(0, 0, S, S); x.fillStyle = 'rgba(255,255,255,.8)'; x.beginPath(); x.arc(S * .66, S * .4, S * .24, 0, 7); x.fill(); x.fillStyle = 'rgba(20,20,20,.75)'; x.fillRect(S * .1, S * .72, S * .55, 16); x.fillRect(S * .1, S * .82, S * .36, 10); y.drawImage(c, 0, floor(CARTEL / 4) * S, S, S, 0, 0, S, S); });
    const tx = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; };
    _vidrio = { map: tx(c, 1), emissiveMap: tx(e, 1), roughnessMap: tx(r, 0) };
  }
  return new THREE.MeshStandardMaterial({ ..._vidrio, roughness: 1, metalness: 0, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0, envMapIntensity: 1.25 });
}
// Rejería de forja / mallas: textura con transparencia por umbral. Banda superior = balcón, inferior = malla de celosía.
let _reja = null;
function matReja() {
  if (_reja) return _reja;
  const [c, x] = lienzo(256, 256); x.strokeStyle = '#fff'; x.fillStyle = '#fff';
  for (let i = 0; i < 8; i++) { const a = i * 32 + 16; x.fillRect(a - 4, 0, 8, 256); x.lineWidth = 6; x.beginPath(); x.arc(a + 16, 70, 10, 0, 7); x.stroke(); x.beginPath(); x.arc(a + 16, 190, 10, 0, 7); x.stroke(); }
  x.fillRect(0, 0, 256, 12); x.fillRect(0, 244, 256, 12); x.fillRect(0, 100, 256, 8); x.fillRect(0, 152, 256, 8);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return (_reja = new THREE.MeshStandardMaterial({ map: t, alphaTest: .32, vertexColors: true, side: THREE.DoubleSide, roughness: .55, metalness: .5 }));
}

// ───────────────────────────── constructor de geometría ─────────────────────────────
const nuevoBuf = () => ({ p: [], n: [], c: [], t: [], i: [] });
const Q = q => (typeof q === 'number' ? max(0, min(2, q)) : q === 'baja' || q === 'low' ? 0 : q === 'media' || q === 'medium' ? 1 : 2);

/** Acumulador de geometría. El plano de fachada local es: x a la derecha (vista desde fuera), y arriba, z hacia el espectador. */
class Obra {
  constructor(quality) { this.fino = 1; this.q = Obra.fino = Q(quality ?? 2); this.f = nuevoBuf(); this.v = nuevoBuf(); this.r = nuevoBuf(); this.tx = nuevoBuf(); this.M = new THREE.Matrix4(); this.col = C('#d9c39a'); this.capa = LISO; this.textos = []; this.rnd = azar(99); this.y0 = 0; }
  /** Ejecuta fn con un sistema de coordenadas trasladado y girado (ry radianes). */
  en(x, y, z, ry, fn, esc = 1) { const m = this.M.clone(); this.M.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); if (esc !== 1) this.M.scale(new THREE.Vector3(esc, esc, esc)); fn(this); this.M = m; return this; }
  /** Giro general (Euler XYZ) para piezas inclinadas. */
  girado(x, y, z, rx, ry, rz, fn) { const m = this.M.clone(); this.M.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z)); fn(this); this.M = m; return this; }
  con(col, capa, fn) { const a = this.col, b = this.capa; this.col = typeof col === 'string' ? C(col) : col || a; this.capa = capa ?? b; if (!fn) return this; fn(this); this.col = a; this.capa = b; return this; }
  _v(b, p, n, u, v, col, capa) {
    const e = this.M.elements, x = p[0], y = p[1], z = p[2], Y = e[1] * x + e[5] * y + e[9] * z + e[13];
    b.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], Y, e[2] * x + e[6] * y + e[10] * z + e[14]);
    const nx = e[0] * n[0] + e[4] * n[1] + e[8] * n[2], ny = e[1] * n[0] + e[5] * n[1] + e[9] * n[2], nz = e[2] * n[0] + e[6] * n[1] + e[10] * n[2], l = hypot(nx, ny, nz) || 1;
    b.n.push(nx / l, ny / l, nz / l);
    // suciedad / oclusión junto al suelo
    const h = Y - this.y0, k = b === this.f ? (h < 3 ? .74 + .26 * sqrt(max(0, h) / 3) : 1) : 1;
    b.c.push(col[0] * k, col[1] * k, col[2] * k); b.t.push(u, v, capa);
    return b.p.length / 3 - 1;
  }
  /** Polígono plano convexo (3 ó 4 vértices, antihorario visto desde fuera). */
  cara(pts, uv, col = this.col, capa = this.capa) {
    const a = pts[0], b = pts[1], c = pts[2], d = pts[3];
    let ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], bx = c[0] - a[0], by = c[1] - a[1], bz = c[2] - a[2];
    if (hypot(ax, ay, az) < 1e-5 && d) { ax = c[0] - b[0]; ay = c[1] - b[1]; az = c[2] - b[2]; bx = d[0] - b[0]; by = d[1] - b[1]; bz = d[2] - b[2]; }
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; let l = hypot(nx, ny, nz);
    if (l < 1e-9) { if (!d) return; const cx = d[0] - a[0], cy = d[1] - a[1], cz = d[2] - a[2]; nx = by * cz - bz * cy; ny = bz * cx - bx * cz; nz = bx * cy - by * cx; l = hypot(nx, ny, nz); if (l < 1e-9) return; }
    nx /= l; ny /= l; nz /= l; const n = [nx, ny, nz], f = this.f, s = ESC[capa] * this.fino; let I;
    if (uv) I = pts.map((p, i) => this._v(f, p, n, uv[i][0] / s, uv[i][1] / s, col, capa));
    else {
      let tx = nz, tz = -nx, tl = hypot(tx, tz), vx, vy, vz;
      if (tl < .02) { tx = 1; tz = 0; vx = 0; vy = 0; vz = -1; } else { tx /= tl; tz /= tl; vx = ny * tz; vy = nz * tx - nx * tz; vz = -ny * tx; }
      I = pts.map(p => this._v(f, p, n, (p[0] * tx + p[2] * tz) / s, (p[0] * vx + p[1] * vy + p[2] * vz) / s, col, capa));
    }
    f.i.push(I[0], I[1], I[2]); if (d) f.i.push(I[0], I[2], I[3]);
  }
  /** Caja con base en y, centrada en x,z. sin: caras omitidas ('b' base, 't' techo, 'k' trasera). */
  caja(x, y, z, w, h, d, sin = 'b') {
    const a = x - w / 2, b = x + w / 2, e = z - d / 2, f = z + d / 2, g = y + h, c = (p) => this.cara(p);
    if (!sin.includes('f')) c([[a, y, f], [b, y, f], [b, g, f], [a, g, f]]);
    if (!sin.includes('r')) c([[b, y, f], [b, y, e], [b, g, e], [b, g, f]]);
    if (!sin.includes('l')) c([[a, y, e], [a, y, f], [a, g, f], [a, g, e]]);
    if (!sin.includes('k')) c([[b, y, e], [a, y, e], [a, g, e], [b, g, e]]);
    if (!sin.includes('t')) c([[a, g, f], [b, g, f], [b, g, e], [a, g, e]]);
    if (!sin.includes('b')) c([[a, y, e], [b, y, e], [b, y, f], [a, y, f]]);
  }
  /** Tronco de pirámide rectangular. */
  tronco(x, y, z, w0, d0, w1, d1, h, base = false) {
    const A = [[-w0 / 2, d0 / 2], [w0 / 2, d0 / 2], [w0 / 2, -d0 / 2], [-w0 / 2, -d0 / 2]], B = [[-w1 / 2, d1 / 2], [w1 / 2, d1 / 2], [w1 / 2, -d1 / 2], [-w1 / 2, -d1 / 2]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.cara([[x + A[i][0], y, z + A[i][1]], [x + A[j][0], y, z + A[j][1]], [x + B[j][0], y + h, z + B[j][1]], [x + B[i][0], y + h, z + B[i][1]]]); }
    if (w1 > .02) this.cara(B.map(p => [x + p[0], y + h, z + p[1]])); if (base) this.cara(A.slice().reverse().map(p => [x + p[0], y, z + p[1]]));
  }
  /** Tapa horizontal de un polígono de planta con agujeros. */
  tapa(poly, y, agujeros = [], abajo = false, uv) {
    const V = p => p.map(q => new THREE.Vector2(q[0], q[1])), P = [poly, ...agujeros].flat(), T = THREE.ShapeUtils.triangulateShape(V(poly), agujeros.map(V));
    for (const t of T) { let [a, b, c] = t.map(i => P[i]); const s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if ((s > 0) !== abajo) [b, c] = [c, b]; this.cara([[a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]]]); }
  }
  /** Muros verticales de una planta entre dos alturas, con tapa opcional. */
  prisma(poly, y0, y1, tapa = true, agujeros = []) {
    poly = planta(poly); const lados = (p) => { for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; this.cara([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]]); } };
    lados(poly); for (const h of agujeros) lados(planta(h).reverse()); if (tapa) this.tapa(poly, y1, agujeros);
  }
  /** Recorre los lados de una planta: fn(o, longitud, i) con marco de fachada (origen en el centro del lado). */
  lados(poly, fn, cuales) {
    poly = planta(poly); for (let i = 0; i < poly.length; i++) { if (cuales && !cuales.includes(i)) continue; const a = poly[i], b = poly[(i + 1) % poly.length]; this.lado(a, b, fn, i); }
  }
  lado(a, b, fn, i = 0) { const dx = b[0] - a[0], dz = b[1] - a[1], l = hypot(dx, dz); this.en((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, Math.atan2(-dz, dx), () => fn(this, l, i)); }
  /** Moldura: perfil [[saliente, y]...] de abajo arriba barrido por un recorrido de planta. */
  moldura(path, perfil, cerrado = true) {
    const R = perfil.map(q => desplaza(path, q[0], cerrado)), n = path.length, m = cerrado ? n : n - 1;
    for (let i = 0; i < m; i++) { const j = (i + 1) % n; for (let k = 0; k + 1 < perfil.length; k++) { const y = perfil[k][1], z = perfil[k + 1][1], a = R[k][i], b = R[k][j], c = R[k + 1][j], d = R[k + 1][i]; this.cara([[a[0], y, a[1]], [b[0], y, b[1]], [c[0], z, c[1]], [d[0], z, d[1]]]); } }
    if (!cerrado) for (const [i, s] of [[0, 1], [n - 1, -1]]) { const pts = perfil.map((q, k) => [R[k][i][0], q[1], R[k][i][1]]), o0 = [path[i][0], perfil[0][1], path[i][1]]; for (let k = 0; k + 1 < pts.length; k++) this.cara(s > 0 ? [o0, pts[k], pts[k + 1]] : [o0, pts[k + 1], pts[k]]); const u = [path[i][0], perfil.at(-1)[1], path[i][1]]; this.cara(s > 0 ? [o0, pts.at(-1), u] : [o0, u, pts.at(-1)]); }
  }
  /** Cornisa clásica de altura h y vuelo s con base en y. */
  cornisa(path, y, h = .9, s = .7, cerrado = true) { this.moldura(path, [[0, y], [s * .18, y + h * .12], [s * .22, y + h * .3], [s * .55, y + h * .5], [s * .9, y + h * .58], [s, y + h * .62], [s, y + h * .86], [s * 1.06, y + h], [0, y + h * 1.04]], cerrado); }
  /** Imposta / faja sencilla. */
  faja(path, y, h = .35, s = .15, cerrado = true) { this.moldura(path, [[0, y], [s, y + .02], [s, y + h], [0, y + h + .03]], cerrado); }
  /** Superficie de revolución: perfil [[r,y]...]. suave: 0 facetada, 1 suave alrededor, 2 suave en ambos sentidos. */
  torno(perfil, { seg = 12, x = 0, z = 0, a0 = 0, a1 = TAU, suave = 1, col = this.col, capa = this.capa, colFn } = {}) {
    if (this.q < 2 && suave && seg < 40) seg = max(4, round(seg * (this.q ? .72 : .55)));
    const n = perfil.length, f = this.f, s = ESC[capa] * this.fino, N = []; let L = 0; const V = [0];
    for (let k = 1; k < n; k++) { L += hypot(perfil[k][0] - perfil[k - 1][0], perfil[k][1] - perfil[k - 1][1]); V.push(L); }
    const nor = (k) => { const a = perfil[k], b = perfil[k + 1], l = hypot(b[1] - a[1], b[0] - a[0]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
    for (let k = 0; k + 1 < n; k++) N.push(nor(k));
    const nv = k => { const a = N[max(0, k - 1)], b = N[min(n - 2, k)], x = a[0] + b[0], y = a[1] + b[1], l = hypot(x, y) || 1; return [x / l, y / l]; };
    const rm = max(...perfil.map(p => p[0]));
    for (let k = 0; k + 1 < n; k++) {
      const [r0, y0] = perfil[k], [r1, y1] = perfil[k + 1]; if (r0 < 1e-4 && r1 < 1e-4) continue;
      const n0 = suave === 2 ? nv(k) : N[k], n1 = suave === 2 ? nv(k + 1) : N[k], c = colFn ? colFn(k) : col;
      if (suave) {
        let ant = null;
        for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg, S = sin(a), K = cos(a), u = a * rm / s; const q = [this._v(f, [x + r0 * S, y0, z + r0 * K], [n0[0] * S, n0[1], n0[0] * K], u, V[k] / s, c, capa), this._v(f, [x + r1 * S, y1, z + r1 * K], [n1[0] * S, n1[1], n1[0] * K], u, V[k + 1] / s, c, capa)]; if (ant) { if (r0 > 1e-4) f.i.push(ant[0], q[0], q[1]); if (r1 > 1e-4) f.i.push(ant[0], q[1], ant[1]); } ant = q; }
      } else for (let i = 0; i < seg; i++) { const a = a0 + (a1 - a0) * i / seg, b = a0 + (a1 - a0) * (i + 1) / seg, P = (r, y, t) => [x + r * sin(t), y, z + r * cos(t)], w0 = r0 * sin((b - a) / 2), w1 = r1 * sin((b - a) / 2); const pts = [P(r0, y0, a), P(r0, y0, b), P(r1, y1, b), P(r1, y1, a)], uv = [[-w0, V[k]], [w0, V[k]], [w1, V[k + 1]], [-w1, V[k + 1]]]; if (r1 < 1e-4) { pts.pop(); uv.pop(); } else if (r0 < 1e-4) { pts.shift(); uv.shift(); } this.cara(pts, uv, c, capa); }
    }
  }
  /** Superficie paramétrica f(u,v)->[x,y,z], u 0..1 hacia la derecha y v 0..1 hacia arriba (vista desde fuera), con normales suaves. */
  superficie(f, nu, nv, { col = this.col, capa = this.capa, escU = 1, escV = 1, colf } = {}) {
    const e = 1e-3, s = ESC[capa] * this.fino, G = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v), a = f(u + e, v), b = f(u - e, v), c = f(u, min(1, v + e)), d = f(u, max(0, v - e));
      const A = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], B = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; let n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]]; const l = hypot(...n); n = l > 1e-12 ? n.map(q => q / l) : [0, 1, 0];
      G.push(this._v(this.f, p, n, u * escU / s, v * escV / s, colf ? colf(u, v, p, n) : col, capa));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = G[j * (nu + 1) + i], b = a + 1, d = a + nu + 1, c = d + 1; this.f.i.push(a, b, c, a, c, d); }
  }
  /** Extrusión de un contorno del plano XY (antihorario) entre z0 y z1, con agujeros. */
  extru(pts, z0, z1, { agujeros = [], frente = true, detras = false, lados = true, colLado } = {}) {
    if (area2(pts) < 0) pts = pts.slice().reverse(); agujeros = agujeros.map(h => area2(h) > 0 ? h.slice().reverse() : h);
    if (frente || detras) {
      const V = p => p.map(q => new THREE.Vector2(q[0], q[1])), P = [pts, ...agujeros].flat();
      for (const t of THREE.ShapeUtils.triangulateShape(V(pts), agujeros.map(V))) { let [a, b, c] = t.map(i => P[i]); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) [b, c] = [c, b]; if (frente) this.cara([[a[0], a[1], z1], [b[0], b[1], z1], [c[0], c[1], z1]]); if (detras) this.cara([[c[0], c[1], z0], [b[0], b[1], z0], [a[0], a[1], z0]]); }
    }
    if (lados) for (const L of [pts, ...agujeros]) for (let i = 0; i < L.length; i++) { const p = L[i], q = L[(i + 1) % L.length]; this.cara([[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]], null, typeof colLado === 'string' ? C(colLado) : colLado || this.col); }
  }
  /** Contorno (antihorario) de un hueco: t = r rectangular, a medio punto, g ojival, s rebajado, o óculo, m mixtilíneo, h herradura. */
  static contorno(h, m = 0, abajo = 0) {
    const { t = 'r', x = 0, y, w } = h, H = h.h, a = w / 2 + m, y0 = y - abajo, n = Obra.fino > 1 ? h.n || (w < 2 ? 6 : 8) : Obra.fino ? min(h.n || 9, w < 2 ? 4 : 6) : 4; // menos tramos de arco en calidades bajas
    if (t === 'o') return arcoPts(x, y, w / 2 + m, (H || w) / 2 + m, 0, TAU * (1 - 1 / (n * 2)), n * 2 - 1);
    if (t === 'r') return [[x - a, y0], [x + a, y0], [x + a, y + H + m], [x - a, y + H + m]];
    if (t === 'a') { const c = y + H - w / 2; return [[x - a, y0], [x + a, y0], ...arcoPts(x, c, a, w / 2 + m, 0, PI, n)]; }
    if (t === 's') { const f = h.f || w * .2, c = y + H - f; return [[x - a, y0], [x + a, y0], ...arcoPts(x, c, a, f + m, 0, PI, n)]; }
    if (t === 'g') { const c = y + H - w * .87, R = w + m, al = Math.acos((w / 2) / R); return [[x - a, y0], [x + a, y0], ...arcoPts(x - w / 2, c, R, R, 0, al, n / 2), ...arcoPts(x + w / 2, c, R, R, PI - al, PI, n / 2).slice(1)]; }
    if (t === 'h') { const r = w * .56 + m, c = y + H - w * .56, k = Math.asin(min(.95, (w * .22) / r)); return [[x - w / 2 * .92 - m, y0], [x + w / 2 * .92 + m, y0], ...arcoPts(x, c, r, r, -k, PI + k, n + 2)]; }
    return [[x - a, y0], [x + a, y0], [x + a, y + H * .9], [x + a * .55, y + H * .92], [x + a * .4, y + H + m], [x - a * .4, y + H + m], [x - a * .55, y + H * .92], [x - a, y + H * .9]];
  }
  /** Relleno de un hueco con una celda del atlas de vidrio. */
  vano(pts, z, cel, tono = [1, 1, 1], rep) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of pts) { x0 = min(x0, p[0]); x1 = max(x1, p[0]); y0 = min(y0, p[1]); y1 = max(y1, p[1]); }
    const e = .004, u0 = (cel % 4) / 4 + e, ev = .002, v1 = 1 - floor(cel / 4) / FILAS - ev, k = .25 - 2 * e, kv = 1 / FILAS - 2 * ev, I = pts.map(p => this._v(this.v, [p[0], p[1], z], [0, 0, 1], u0 + k * (p[0] - x0) / (x1 - x0), v1 - kv + kv * (p[1] - y0) / (y1 - y0), tono, 0));
    for (const t of THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), [])) this.v.i.push(I[t[0]], I[t[1]], I[t[2]]);
  }
  /** Celda del atlas sobre un cuadrilátero cualquiera del espacio (antihorario visto desde fuera). */
  celda(P, cel, tono = [1, 1, 1], s0 = 0, s1 = 1) {
    const a = P[0], b = P[1], d = P[3], n = [(b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])], u = (cel % 4) / 4 + .004, v = 1 - floor(cel / 4) / FILAS - .002, k = .242, kv = 1 / FILAS - .004;
    const I = P.map((p, i) => this._v(this.v, p, n, u + k * (i === 1 || i === 2 ? s1 : s0), v - (i < 2 ? kv : 0), tono, 0)); this.v.i.push(I[0], I[1], I[2], I[0], I[2], I[3]);
  }
  /** Rejilla de cristal: rectángulo troceado en nx x ny celdas del atlas (muro cortina). */
  cortina(x0, y0, x1, y1, z, nx, ny, cel = CUR, prob = .35) { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = x0 + (x1 - x0) * i / nx, b = x0 + (x1 - x0) * (i + 1) / nx, c = y0 + (y1 - y0) * j / ny, d = y0 + (y1 - y0) * (j + 1) / ny; this.vano([[a, c], [b, c], [b, d], [a, d]], z, cel + (this.rnd() < prob ? 1 : 0)); } }
  /**
   * Paño de fachada con huecos en el plano z=0. forma: contorno o [x0,y0,x1,y1].
   * hueco: {t,x,y,w,h, cel, prof, marco, cm, sal, fr:'t'|'c'|'r', alf, bal, clave, reja}
   */
  pano(forma, huecos = [], { prof = .45, marco = 0, cm = null, frente = true } = {}) {
    if (typeof forma[0] === 'number') { const [a, b, c, d] = forma; forma = [[a, b], [c, b], [c, d], [a, d]]; }
    const K = huecos.map(h => Obra.contorno(h)); if (frente) this.extru(forma, 0, 0, { agujeros: K, lados: false });
    huecos.forEach((h, i) => this.hueco(h, K[i], prof, marco, cm));
  }
  hueco(h, K = Obra.contorno(h), prof = .45, marco = 0, cm = null) {
    const p = h.prof ?? prof, col = this.col, m = h.marco ?? marco, ccm = h.cm ?? cm;
    // jambas
    const R = area2(K) > 0 ? K.slice().reverse() : K; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; this.cara([[a[0], a[1], -p], [b[0], b[1], -p], [b[0], b[1], 0], [a[0], a[1], 0]], null, h.cj || osc(ccm ? C(ccm) : col, .9)); }
    let cel = h.cel ?? VEN; if ([VEN, MAD, GOT, CUR, ESCA].includes(cel) && this.rnd() < (h.luz ?? .4)) cel++;
    if (cel >= 0) this.vano(K, -p, cel, h.tono);
    const w = h.w, H = h.h || w, x = h.x || 0;
    if (m) this.con(ccm || col, h.capm ?? LISO, () => {
      const s = h.sal ?? .12, cerr = h.y > .4 && !h.bal, fuera = Obra.contorno(h, m, cerr && h.t !== 'o' ? m * .8 : 0);
      this.extru(fuera, 0, s, { agujeros: [cerr || h.t === 'o' ? K : Obra.contorno(h, 0, 0).map((q, i) => i < 2 ? [q[0], q[1] + .002] : q)] });
      const yt = h.y + H + m;
      if (h.clave) this.extru([[x - m * .5, yt - m * 1.3], [x + m * .5, yt - m * 1.3], [x + m * .75, yt + m * .5], [x - m * .75, yt + m * .5]], 0, s + .12);
      if (h.alf) this.caja(x, h.y - m * .8 - .16, s, w + 2 * m + .4, .2, .5);
      if (h.fr === 'r') this.cornisa([[x - w / 2 - m, 0], [x + w / 2 + m, 0]], yt, .32, .38, false);
      if (h.fr === 't' || h.fr === 'c') this.fronton(x, yt + .05, w + 2 * m + .5, (w + 2 * m) * .24, s + .25, h.fr);
    });
    if (h.bal) this.balcon(x, h.y, w + 2 * m + .7, h.vb ?? .75, h.cb);
    if (h.reja) this.enrejado(x - w / 2, h.y, x + w / 2, h.y + H, .06, '#15130f');
  }
  /** Frontón triangular ('t') o curvo ('c') macizo con cornisa. */
  fronton(x, y, w, h, s = .4, tipo = 't', timpano) {
    const a = w / 2, f = tipo === 't' ? [[x - a, y], [x + a, y], [x, y + h]] : [[x - a, y], ...arcoPts(x, y + h - (a * a + h * h) / (2 * h), (a * a + h * h) / (2 * h), (a * a + h * h) / (2 * h), Math.asin(max(-1, min(1, ((a * a + h * h) / (2 * h) - h) / ((a * a + h * h) / (2 * h))))), PI - Math.asin(max(-1, min(1, ((a * a + h * h) / (2 * h) - h) / ((a * a + h * h) / (2 * h))))), 10)];
    if (tipo !== 't') f.splice(1, 1);
    const g = max(.12, h * .16); this.extru(f, 0, s * .45); const n = f.length;
    // cornisa inclinada siguiendo el contorno
    this.caja(x, y - g * .3, s / 2, w + .1, g, s, '');
    for (let i = tipo === 't' ? 1 : 1; i < n; i++) { const p = f[i], q = f[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = hypot(dx, dy) || 1, ux = -dy / l * -g, uy = dx / l * -g; const o = [[p[0], p[1]], [q[0], q[1]], [q[0] + ux, q[1] + uy], [p[0] + ux, p[1] + uy]]; this.extru(o, 0, s); }
  }
  /** Balcón: losa, ménsulas y barandilla de forja. */
  balcon(x, y, w, v = .75, col = '#17140f') {
    this.caja(x, y - .22, v / 2, w, .2, v, ''); for (const s of [-1, 1]) this.caja(x + s * w * .36, y - .55, v * .3, .18, .34, v * .6, 't');
    this.enrejado(x - w / 2, y, x + w / 2, y + 1, v - .05, col); this.enrejadoLat(x - w / 2, y, 0, v - .05, 1, col); this.enrejadoLat(x + w / 2, y, 0, v - .05, 1, col);
    this.con(col, LISO, () => this.caja(x, y + .98, v - .05, w, .05, .06, ''));
  }
  _qr(P, uv, col) { const c = C(col), a = P[0], b = P[1], d = P[3], n = [(b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])], I = P.map((p, i) => this._v(this.r, p, n, uv[i][0], uv[i][1], c, 0)); this.r.i.push(I[0], I[1], I[2], I[0], I[2], I[3]); }
  enrejado(x0, y0, x1, y1, z, col = '#17140f', esc = 1) { const w = (x1 - x0) / esc, h = max(1, round((y1 - y0) / esc)); this._qr([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [[0, 0], [w, 0], [w, h], [0, h]], col); }
  enrejadoLat(x, y, z0, z1, h, col) { this._qr([[x, y, z0], [x, y, z1], [x, y + h, z1], [x, y + h, z0]], [[0, 0], [z1 - z0, 0], [z1 - z0, 1], [0, 1]], col); }
  /** Barandilla de forja siguiendo un recorrido de planta. */
  verja(path, y, h, cerrado, col = '#17140f') { const n = path.length; for (let i = 0; i < (cerrado ? n : n - 1); i++) this.lado(path[i], path[(i + 1) % n], (o, l) => { o.enrejado(-l / 2, y, l / 2, y + h, 0, col); o.con(col, LISO, () => o.caja(0, y + h - .03, 0, l, .05, .06, '')); }); }
  /** Columna con basa, fuste con éntasis y capitel. */
  columna(x, y, z, h, r, { cap = 'c', seg = this.q ? 12 : 8, basa = true, colF, a0 = 0, a1 = TAU } = {}) {
    const c0 = this.col, hb = basa ? r * 1.1 : 0, hc = cap === 'c' ? r * 2.3 : r * .9, y1 = y + h;
    if (basa) { this.caja(x, y, z, r * 2.9, r * .45, r * 2.9); this.torno([[r * 1.4, y + r * .45], [r * 1.42, y + r * .62], [r * 1.12, y + r * .78], [r * 1.26, y + r * .95], [r * 1.02, y + hb]], { x, z, seg, suave: 1, a0, a1 }); }
    this.torno([[r, y + hb], [r * 1.0, y + hb + (h - hb - hc) * .35], [r * .86, y1 - hc]], { x, z, seg, suave: 1, a0, a1, col: colF || c0 });
    if (cap === 'c') { // corintio simplificado: campana con dos coronas de hojas y volutas
      this.torno([[r * .98, y1 - hc], [r * .9, y1 - hc + r * .15], [r * 1.18, y1 - hc + r * .75], [r * .95, y1 - hc + r * .85], [r * 1.38, y1 - hc + r * 1.5], [r * 1.05, y1 - hc + r * 1.6], [r * 1.3, y1 - r * .4]], { x, z, seg: max(8, seg), suave: 0, a0, a1 });
      if (this.q && a1 - a0 > 6) for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; this.caja(x + sin(a) * r * 1.45, y1 - r * .85, z + cos(a) * r * 1.45, r * .5, r * .5, r * .5, ''); }
      this.caja(x, y1 - r * .4, z, r * 2.9, r * .4, r * 2.9, '');
    } else { this.torno([[r * .86, y1 - hc], [r * 1.0, y1 - hc + r * .1], [r * .9, y1 - hc + r * .25], [r * 1.25, y1 - r * .42]], { x, z, seg, suave: 1, a0, a1 }); this.caja(x, y1 - r * .42, z, r * 2.6, r * .42, r * 2.6, ''); }
  }
  /** Pilastra adosada al plano z=0. */
  pilastra(x, y, w, h, s = .22, cap = 1) { this.caja(x, y, s * .65, w * 1.25, w * .55, s * 1.3, 'bk'); this.caja(x, y + w * .55, s / 2, w, h - w * (.55 + (cap ? .9 : .3)), s, 'btk'); if (cap) { this.tronco(x, y + h - w * .9, s * .6, w * 1.0, s * 1.2, w * 1.35, s * 1.9, w * .6); this.caja(x, y + h - w * .3, s * .9, w * 1.5, w * .3, s * 2, 'k'); } else this.caja(x, y + h - w * .3, s * .65, w * 1.3, w * .3, s * 1.4, 'k'); }
  /** Balaustrada pétrea por un recorrido, con pedestales. */
  balaustrada(path, y, { h = 1.1, cerrado = true, paso = .42, ped = 3, remate = 0, simple = this.q === 0 } = {}) {
    const n = path.length;
    for (let i = 0; i < (cerrado ? n : n - 1); i++) this.lado(path[i], path[(i + 1) % n], (o, l) => {
      o.caja(0, y, 0, l, h * .16, .34, 'b'); o.caja(0, y + h * .84, 0, l, h * .16, .36, '');
      const np = max(1, round(l / ped)); for (let k = 0; k <= np; k++) { if (cerrado && k === np) continue; const x = -l / 2 + l * k / np; o.caja(x, y, 0, .44, h * 1.02, .44); if (remate) o.jarron(x, y + h * 1.02, 0, remate); }
      if (simple) { o.caja(0, y + h * .16, 0, l, h * .68, .12, 'bt'); return; }
      for (let k = 0; k < np; k++) { const a = -l / 2 + l * k / np + .22, b = -l / 2 + l * (k + 1) / np - .22, m = max(1, floor((b - a) / paso)); for (let j = 0; j < m; j++) { const x = a + (b - a) * (j + .5) / m; o.torno([[.05, y + h * .16], [.115, y + h * .38], [.045, y + h * .66], [.09, y + h * .84]], { x, seg: 4, suave: 1 }); } }
    });
  }
  jarron(x, y, z, h) { const r = h * .22; this.torno([[r * .8, y], [r * .3, y + h * .16], [r * 1.1, y + h * .5], [r * .75, y + h * .68], [r * .35, y + h * .85], [0, y + h]], { x, z, seg: this.q ? 6 : 4 }); }
  pinaculo(x, y, z, h, w) {
    if (this.q < 2) { this.caja(x, y, z, w, h * .34, w, 'bt'); this.tronco(x, y + h * .34, z, w * 1.2, w * 1.2, .03, .03, h * .66); return; }
    this.caja(x, y, z, w, h * .3, w); this.tronco(x, y + h * .3, z, w * 1.3, w * 1.3, w * 1.1, w * 1.1, h * .06, true); this.tronco(x, y + h * .36, z, w * .8, w * .8, .03, .03, h * .54); this.torno([[0, y + h * .88], [w * .24, y + h * .93], [0, y + h]], { x, z, seg: 4 }); }
  /** Escultura humana estilizada (santos, alegorías). */
  estatua(x, y, z, h, ry = 0, { brazo = 1, col } = {}) {
    const c = this.col; if (col) this.col = C(col);
    this.en(x, y, z, ry, () => {
      const s = this.q > 1 ? 7 : 5;
      this.en(0, 0, 0, 0, () => { this.torno([[h * .15, 0], [h * .105, h * .42], [h * .135, h * .7], [h * .115, h * .8], [h * .042, h * .85]], { seg: s, suave: 2 }); });
      this.torno([[h * .02, h * .84], [h * .066, h * .91], [h * .05, h * .97], [0, h]], { seg: s, suave: 2, z: h * .015 });
      if (brazo) for (const k of [-1, 1]) { this.girado(k * h * .125, h * .755, 0, .12, 0, k * .16, () => this.caja(0, -h * .19, 0, h * .062, h * .2, h * .07, 'bt')); this.girado(k * h * .15, h * .585, h * .01, -1.9 - (k > 0 ? .35 : 0), 0, k * -.55, () => this.caja(0, -h * .17, 0, h * .055, h * .17, h * .06, 't')); }
    }); this.col = c;
  }
  cruz(x, y, z, h, g = h * .07, ry = 0) { this.en(x, y, z, ry, () => { this.caja(0, 0, 0, g, h, g); this.caja(0, h * .6, 0, h * .56, g, g, ''); }); }
  /** Escudo heráldico con corona y cartela. */
  escudo(x, y, z, h, col) { const w = h * .72, f = [[x, y], [x + w * .32, y + h * .1], [x + w / 2, y + h * .32], [x + w / 2, y + h * .72], [x - w / 2, y + h * .72], [x - w / 2, y + h * .32], [x - w * .32, y + h * .1]]; this.en(0, 0, z, 0, () => { this.extru(f, 0, h * .1); if (!this.q) { this.caja(x, y + h * .76, h * .08, w * .7, h * .2, h * .12, 'bk'); return; } const g = f.map(p => [x + (p[0] - x) * .74, y + h * .1 + (p[1] - y - h * .02) * .78]); this.con(col || osc(this.col, .85), LISO, () => this.extru(g, h * .1, h * .14)); this.caja(x, y + h * .76, h * .08, w * .7, h * .09, h * .16, ''); for (let i = -2; i <= 2; i++) this.caja(x + i * w * .15, y + h * .85, h * .08, w * .08, h * (.15 - abs(i) * .025), h * .1, ''); if (this.q > 1) for (const s of [-1, 1]) this.torno([[h * .02, y + h * .16], [h * .1, y + h * .3], [h * .06, y + h * .5], [h * .1, y + h * .66], [0, y + h * .74]], { x: x + s * w * .62, seg: 4, z: h * .03 }); }); }
  /** Tejado a dos aguas (cumbrera según x) sobre el rectángulo dado. */
  dosAguas(x0, z0, x1, z1, y, yc, { vuelo = .5, hastial = true, colH, capaH, col = '#b5714a', capa = TEJA } = {}) {
    const m = (z0 + z1) / 2, k = (yc - y) / ((z1 - z0) / 2), a = x0 - vuelo * (hastial === 'plano' ? 0 : .6), b = x1 + vuelo * (hastial === 'plano' ? 0 : .6), ye = y - vuelo * k + .12, yk = yc + .12;
    this.con(col, capa, () => { this.cara([[a, ye, z1 + vuelo], [b, ye, z1 + vuelo], [b, yk, m], [a, yk, m]]); this.cara([[b, ye, z0 - vuelo], [a, ye, z0 - vuelo], [a, yk, m], [b, yk, m]]); this.caja((a + b) / 2, yk - .1, m, b - a, .22, .35); });
    this.con(osc(C(col), .6), LISO, () => { this.cara([[b, ye - .06, z1 + vuelo], [a, ye - .06, z1 + vuelo], [a, yk - .06, m], [b, yk - .06, m]]); this.cara([[a, ye - .06, z0 - vuelo], [b, ye - .06, z0 - vuelo], [b, yk - .06, m], [a, yk - .06, m]]); this.caja((a + b) / 2, ye - .1, z1 + vuelo, b - a, .14, .06, ''); this.caja((a + b) / 2, ye - .1, z0 - vuelo, b - a, .14, .06, ''); });
    if (hastial) this.con(colH, capaH, () => { this.cara([[x1, y, z1], [x1, y, z0], [x1, yc, m]]); this.cara([[x0, y, z0], [x0, y, z1], [x0, yc, m]]); });
  }
  /** Cubierta de faldones sobre planta cualquiera: sube desde el alero hasta un retranqueo d (coronado por azotea). */
  faldones(poly, y, h, d, { vuelo = .5, col = '#b5714a', capa = TEJA, tapa = true, colT, capaT } = {}) {
    poly = planta(poly); const A = desplaza(poly, vuelo), B = desplaza(poly, -d), n = poly.length, ya = y - vuelo * h / d;
    this.con(col, capa, () => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.cara([[A[i][0], ya, A[i][1]], [A[j][0], ya, A[j][1]], [B[j][0], y + h, B[j][1]], [B[i][0], y + h, B[i][1]]]); } });
    this.con(osc(C(col), .55), LISO, () => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.cara([[A[j][0], ya - .05, A[j][1]], [A[i][0], ya - .05, A[i][1]], [poly[i][0], y - .02, poly[i][1]], [poly[j][0], y - .02, poly[j][1]]]); this.cara([[A[i][0], ya - .05, A[i][1]], [A[j][0], ya - .05, A[j][1]], [A[j][0], ya + .02, A[j][1]], [A[i][0], ya + .02, A[i][1]]]); } });
    if (tapa) this.con(colT || col, capaT ?? capa, () => this.tapa(B, y + h));
  }
  /** Cubierta piramidal de n lados con vértice en (cx,cz). */
  piramide(poly, y, h, cx, cz, { vuelo = .3, col = '#b5714a', capa = TEJA } = {}) { poly = desplaza(planta(poly), vuelo); this.con(col, capa, () => { for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; this.cara([[a[0], y, a[1]], [b[0], y, b[1]], [cx, y + h, cz]]); } }); this.con(osc(C(col), .5), LISO, () => this.tapa(poly, y - .02, [], true)); }
  /** Cúpula con tambor, teja vidriada, nervios y linterna. */
  cupula(x, z, y, R, { n = 8, tambor = 3, alto = R * .95, teja = '#2f5f9e', nervio = '#e9e2cf', muro, capaM, linterna = R * .55, ven = 'a', capaT = VIDRIADA, cruz = true, a0 = PI / 8, seg } = {}) {
    const S = seg || (this.q ? 24 : 16), cm = muro || this.col, cp = capaM ?? this.capa;
    this.con(cm, cp, () => {
      if (tambor > 0) {
        const p = regular(n, R, x, z, a0); this.lados(p, (o, l) => { const h = tambor; o.pano([-l / 2, y, l / 2, y + h], ven && h > 1.5 ? [{ t: ven, x: 0, y: y + h * .22, w: min(l * .34, h * .42), h: h * .58, cel: GOT, marco: .16, cm: nervio, prof: .35 }] : []); });
        this.con(nervio, LISO, () => { p.forEach((q, i) => { const a = Math.atan2(q[0] - x, q[1] - z); this.en(q[0], 0, q[1], a, () => this.caja(0, y, -.1, .5, tambor, .5)); }); this.cornisa(p, y + tambor - .1, .5, .42); });
      }
      const yb = y + tambor + (tambor > 0 ? .4 : 0), rb = R * (tambor > 0 ? cos(PI / n) * 1.0 : 1), prof = [], m = this.q ? 8 : 5; for (let i = 0; i <= m; i++) { const a = i / m * PI / 2 * .94; prof.push([rb * cos(a), yb + alto * sin(a)]); }
      this.con(teja, capaT, () => this.torno(prof, { x, z, seg: n > 8 ? S : S, suave: 2 }));
      // nervios
      this.con(nervio, LISO, () => { for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n + (n === 8 ? 0 : 0); for (let k = 0; k < m; k++) { const [r0, h0] = prof[k], [r1, h1] = prof[k + 1], g = .16, t = .13, S1 = sin(a), K1 = cos(a), P = (r, h, s) => [x + (r + t) * S1 + s * g * K1, h + t * .5, z + (r + t) * K1 - s * g * S1], P0 = (r, h, s) => [x + r * S1 + s * g * K1, h, z + r * K1 - s * g * S1]; this.cara([P(r0, h0, -1), P(r0, h0, 1), P(r1, h1, 1), P(r1, h1, -1)]); this.cara([P(r0, h0, 1), P0(r0, h0, 1), P0(r1, h1, 1), P(r1, h1, 1)]); this.cara([P0(r0, h0, -1), P(r0, h0, -1), P(r1, h1, -1), P0(r1, h1, -1)]); } } });
      const yt = prof.at(-1)[1], rl = max(.35, R * .17);
      if (linterna > 0) {
        this.con(cm, LISO, () => { this.torno([[rl * 1.5, yt - .25], [rl * 1.5, yt + .1], [rl * 1.1, yt + .2]], { x, z, seg: 8, suave: 0 }); const p = regular(8, rl, x, z, PI / 8); const hl = linterna * .62; this.lados(p, (o, l) => o.pano([-l / 2, yt + .1, l / 2, yt + .1 + hl], [{ t: 'a', x: 0, y: yt + .1 + hl * .15, w: l * .55, h: hl * .7, cel: NEGRO, prof: .12, n: 4 }])); this.con(nervio, LISO, () => this.cornisa(p, yt + hl, .25, .2)); });
        this.con(teja, capaT, () => this.torno([[rl * 1.12, yt + linterna * .7], [rl * .95, yt + linterna * .85], [rl * .5, yt + linterna * .98], [0, yt + linterna * 1.04]], { x, z, seg: 8, suave: 0 }));
      }
      const yy = yt + linterna * (linterna > 0 ? 1.0 : 0); this.con('#3a342b', LISO, () => { this.torno([[0, yy], [.16, yy + .18], [0, yy + .36]], { x, z, seg: 6 }); if (cruz) this.cruz(x, yy + .3, z, max(.9, R * .22), .07); });
    });
  }
  /** Rótulo de texto: se acumula y se resuelve en un único atlas de lienzo. */
  texto(txt, x, y, z, h, { font = '700 100px Arial, Helvetica, sans-serif', col = '#ffffff', ancho, esp = 0, luz = 1 } = {}) { const k = this.textos.length; this.textos.push({ txt, font, col, esp, x, y, z, h, ancho, luz, M: this.M.clone() }); return k; }

  _geo(b) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Int16BufferAttribute(Int16Array.from(b.n, v => v * 32767), 3, true)); g.setAttribute('color', new THREE.Uint16BufferAttribute(Uint16Array.from(b.c, v => max(0, min(1, v)) * 65535), 3, true)); g.setIndex(b.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(b.i, 1) : new THREE.Uint16BufferAttribute(b.i, 1)); return g; }
  _uv2(g, b) { const u = new Float32Array(b.t.length / 3 * 2); for (let i = 0, j = 0; i < b.t.length; i += 3) { u[j++] = b.t[i]; u[j++] = b.t[i + 1]; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; }
  /** Convierte lo acumulado en un grupo de mallas fusionadas. foco: color de la iluminación monumental nocturna. */
  grupo(nombre, { foco = '#ffd6a8', fuerza = .36, ventanas = 1.1 } = {}) {
    const G = new THREE.Group(); G.name = nombre; const nocturno = [];
    const add = (g, m, n) => { const o = new THREE.Mesh(g, m); o.name = nombre + '-' + n; o.castShadow = o.receiveShadow = true; g.computeBoundingSphere(); G.add(o); return o; };
    if (this.f.i.length) { const g = this._geo(this.f); g.setAttribute('tuv', new THREE.Float32BufferAttribute(this.f.t, 3)); const m = matFabrica(), k = new THREE.Color(foco); add(g, m, 'fabrica'); nocturno.push(v => m.userData.foco.value.copy(k).multiplyScalar(v * fuerza)); }
    if (this.v.i.length) { const m = matVidrio(); const o = add(this._uv2(this._geo(this.v), this.v), m, 'vidrio'); o.castShadow = false; o.userData.sinSombra = true; nocturno.push(v => { m.emissiveIntensity = v * ventanas; }); }
    if (this.r.i.length) add(this._uv2(this._geo(this.r), this.r), matReja(), 'reja');
    if (this.textos.length) { const [g, m] = this._rotulos(); const o = add(g, m, 'rotulos'); o.castShadow = false; o.userData.sinSombra = true; nocturno.push(v => { m.emissiveIntensity = .12 + v * 1.5; }); }
    G.userData.setNight = v => { for (const f of nocturno) f(v); };
    G.userData.triangulos = G.children.reduce((s, o) => s + o.geometry.index.count / 3, 0);
    return G;
  }
  _rotulos() {
    const H = 128, [c0, x0] = lienzo(8, 8); void c0; let fila = 0, px = 0; const W = 1024, sit = [];
    for (const t of this.textos) { x0.font = t.font; if ('letterSpacing' in x0) x0.letterSpacing = t.esp + 'px'; t.tr = x0.measureText(t.txt).width + 16; t.tw = min(W - 8, t.tr); if (px + t.tw > W) { fila++; px = 0; } sit.push([px, fila]); px += t.tw + 6; }
    const alto = THREE.MathUtils.ceilPowerOfTwo((fila + 1) * H), [c, x] = lienzo(W, alto), b = nuevoBuf(); x.textBaseline = 'middle';
    this.textos.forEach((t, i) => {
      const [a, f] = sit[i]; x.save(); x.beginPath(); x.rect(a, f * H, t.tw, H); x.clip(); x.fillStyle = t.col; x.globalAlpha = .004; x.fillRect(a, f * H, t.tw, H); x.globalAlpha = 1; x.font = t.font; if ('letterSpacing' in x) x.letterSpacing = t.esp + 'px'; x.translate(a, 0); x.scale(t.tw / t.tr, 1); x.fillText(t.txt, 8, f * H + H * .54); x.restore();
      const h = t.h / .72, w = t.ancho || h * t.tr / H, M = this.M; this.M = t.M; const P = [[t.x - w / 2, t.y - h * .14, t.z], [t.x + w / 2, t.y - h * .14, t.z], [t.x + w / 2, t.y + h * .86, t.z], [t.x - w / 2, t.y + h * .86, t.z]], U = [[a / W, 1 - (f + 1) * H / alto], [(a + t.tw) / W, 1 - (f + 1) * H / alto], [(a + t.tw) / W, 1 - f * H / alto], [a / W, 1 - f * H / alto]], I = P.map((p, k) => this._v(b, p, [0, 0, 1], U[k][0], U[k][1], [1, 1, 1], 0)); b.i.push(I[0], I[1], I[2], I[0], I[2], I[3]); this.M = M;
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return [this._uv2(this._geo(b), b), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .12, alphaTest: .4, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })];
  }
  /** Una sola malla (para versiones lejanas). */
  malla(nombre) { const g = this._geo(this.f); g.setAttribute('tuv', new THREE.Float32BufferAttribute(this.f.t, 3)); const m = matFabrica(), o = new THREE.Mesh(g, m), k = new THREE.Color('#ffd6a8'); o.name = nombre + '-lejos'; o.castShadow = o.receiveShadow = true; o.userData.setNight = v => m.userData.foco.value.copy(k).multiplyScalar(v * .38); return o; }
  /** Repite fn en las cuatro caras de un cuerpo cuadrado de lado (w,d). */
  caras(w, fn, d = w, cuales = [0, 1, 2, 3]) { for (const i of cuales) this.en(0, 0, 0, i * PI / 2, () => this.en(0, 0, (i & 1 ? w : d) / 2, 0, () => fn(this, i & 1 ? d : w, i))); }
}

export { C, osc, mez, azar, area2, planta, desplaza, regular, rectp, arcoPts, LISO, PIEDRA, LADRILLO, TEJA, VIDRIADA, HORMIGON, CHAPA, ROCA, BUTACA, CESPED, ESC, VEN, VENL, MAD, MADL, GOT, GOTL, CUR, CURL, PUE, PUEV, CANC, PERS, ESCA, ESCAL, NEGRO, RELOJ, ALU, ALUL, ALUP, ALUPL, MURO, MUROL, PV, LAMA, PAUT, PAUTL, PERF, PORTON, CARTEL, FILAS, nuevoBuf, Q, Obra, PI, TAU, lienzo, ruido, matFabrica, matVidrio, matReja, N_CAPAS };
