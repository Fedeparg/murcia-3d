// Plano de San Francisco, Martínez Tornel y la cabeza sur del Puente Viejo: antiguo Hotel Victoria, las casas con mansarda del Plano, la del
// mirador, la torre de terrazas, la casa rosa del paseo y la escalinata. Huecos, colores y alturas leídos en fotos de calle.
import { planta, desplaza, osc, C, arcoPts, PI, LISO, PIEDRA, LADRILLO, VEN, PUE, PUEV, NEGRO, CUR, ALU } from './lm_obra.js';
import { volumen, zona, pano, maquinas } from './lm_kit.js';
import { ESCALINATA, RIBERA } from './lm_pisables.js';
const { max, min, round, hypot, cos, sin } = Math;

const lejosDe = (V, x, y) => { let d = 1e9; for (let i = 0; i + 1 < V.length; i++) { const [a, b] = [V[i], V[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], t = max(0, min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); d = min(d, hypot(a[0] + dx * t - x, a[1] + dy * t - y)); } return d; };
/** recorre las fachadas a la calle de un edificio del Catastro; las medianeras quedan lisas. calle: polilínea de mapa que siguen las fachadas */
export function casa(o, k, H, muro, capa, calle, fn) {
  const c = o.cat(k), P = c.p; o.ed(c.z0, () => { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ok = !calle || lejosDe(calle, (a[0] + b[0]) / 2 + o.x0, o.yy - (a[1] + b[1]) / 2) < 2.6; o.lado(a, b, (_, l) => {
    o.con(ok ? muro : osc(C(muro), .9), capa, () => pano(o, -l / 2, -3, l / 2, H)); if (!ok || l < 3) return;
    if (o.lejos) { o.con('#3f3a36', LISO, () => { for (let y = 1; y < H - 2; y += 3.4) pano(o, -l / 2 + 1.2, y, l / 2 - 1.2, y + 1.5, .2); }); return; } fn(l, i); }); } }); return c;
}
export const fila = (l, paso, fn) => { const n = max(1, round((l - 1) / paso)), w = (l - 1) / n; for (let i = 0; i < n; i++) fn(-l / 2 + .5 + w * (i + .5), w, i, n); };
/** tejado de mansarda con buhardillas */
function mansarda(o, c, H, h, { col = '#8d4c3a', d = 3.4, calle, paso = 4 } = {}) {
  const P = c.p; o.ed(c.z0, () => { o.faldones(P, H + .02, h, d, { vuelo: .5, col, tapa: false }); o.con('#a99f90', LISO, () => o.tapa(desplaza(P, -d), H + h)); if (o.lejos) return;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (calle && lejosDe(calle, (a[0] + b[0]) / 2 + o.x0, o.yy - (a[1] + b[1]) / 2) > 2.6) continue; o.lado(a, b, (_, l) => { if (l < 9) return; fila(l - 3, paso, x => { o.con('#c9bba4', LISO, () => { o.caja(x, H + .1, -1.7, 1.5, 1.9, 2, 't'); o.fronton(x, H + 2, 1.9, .55, .3, 't'); }); o.con(col, LISO, () => o.caja(x, H + 2, -1.8, 1.7, .12, 2.2, 'b')); o.celda([[x - .45, H + .45, -.68], [x + .45, H + .45, -.68], [x + .45, H + 1.75, -.68], [x - .45, H + 1.75, -.68]], VEN); }); }); } });
}
const V = [[685.2, -199.2], [708.4, -203.7], [713.2, -163.8], [693.3, -159.8], [685.2, -199.2]], SF = [[632.6, -185.4], [646.5, -192.3], [680.6, -198.8], [688.9, -158.4], [676.2, -155.1]], MI = [[628.2, -170.4], [622.9, -181], [632.6, -185.4]];
const PLANO = [
  o => { // antiguo Hotel Victoria: ladrillo ocre, planta baja clara y cuerpos de esquina con torreoncillo
    const H = 20.4, trim = '#d5c3a2', c = casa(o, 'victoria', H, '#9d6d52', LADRILLO, V, l => {
      o.con(trim, PIEDRA, () => pano(o, -l / 2, -3, l / 2, 4.6, .12)); const e = l > 30 ? 5.4 : 0;
      fila(l, 3.5, (x, w, i, n) => { const m = l > 30 && (i < 2 || i >= n - 2); o.hueco({ t: 'a', x, y: .1, w: 2.1, h: 3.9, cel: i === n >> 1 ? PUE : CUR, prof: -.16, marco: .16, sal: .06, cm: '#c2ac88' });
        for (let f = 0; f < 4; f++) { const y = 5.4 + f * 3.75; o.hueco({ t: f === 3 ? 'a' : 'r', x, y, w: 1.2, h: 2.5, cel: VEN, prof: -.05, marco: m ? .34 : .2, sal: .14, cm: trim, ...(f < 3 ? { bal: f === 0 || m ? .7 : .35 } : {}) }); } });
      o.con(trim, LISO, () => { for (const y of [4.6, 8.7, 16.2]) o.caja(0, y, .12, l, .32, .26, 'k'); o.cornisa([[-l / 2, 0], [l / 2, 0]], H - 1, 1, .8, false); for (const s of [-1, 1]) { o.caja(s * (l / 2 - .5), 4.6, .1, 1, H - 5.2, .24, 'bk'); if (e) o.caja(s * (l / 2 - 2 * 3.5 - .3), 4.6, .1, .7, H - 5.2, .2, 'bk'); } });
    }); mansarda(o, c, H, 2.6, { calle: V, paso: 3.8 });
    if (!o.lejos) o.ed(c.z0, () => { for (const [a, b] of [[V[0], V[1]], [V[1], V[2]]]) o.linea(a, b, (q, l) => { o.con(trim, LISO, () => { o.caja(0, H, -.5, 6.4, 1.5, .9, ''); o.fronton(0, H + 1.5, 6.8, 1.4, .9, 'c'); for (const s of l > 30 ? [-1, 1] : []) { o.caja(s * (l / 2 - 3.4), H, -.6, 6.2, 1.1, 1, ''); for (const k of [-2.7, 2.7]) o.jarron(s * (l / 2 - 3.4) + k, H + 1.1, -.5, 1.5); } }); }); });
  },
  o => { // casas del Plano: machones crema, calles de ladrillo rojo y mansarda con buhardillas
    const H = 18.6, cr = '#bfb29d', c = casa(o, 'plano_sf', H, cr, LISO, SF, l => {
      fila(l, 3.1, (x, w, i) => { o.hueco({ t: 'r', x, y: .05, w: w - .95, h: 3.1, cel: i % 3 ? CUR : NEGRO, prof: -.02, marco: 0 }); o.hueco({ t: 'r', x, y: 3.7, w: w - .95, h: 1.9, cel: VEN, prof: -.02, marco: 0 });
        o.con('#87493b', LADRILLO, () => pano(o, x - w / 2 + .42, 6.4, x + w / 2 - .42, H - .8, .06)); for (let f = 0; f < 4; f++) { const y = 6.75 + f * 2.95; o.hueco({ t: 'r', x, y, w: 1.05, h: 2.15, cel: VEN, prof: -.09, marco: .13, sal: .12, cm: '#d9cfbb', ...((i + f) % 2 ? { bal: .5 } : {}) }); } });
      o.con(cr, LISO, () => { o.caja(0, 5.95, .16, l, .4, .34, 'k'); for (let f = 1; f < 4; f++) o.caja(0, 6.4 + f * 2.95 - .1, .05, l, .16, .14, 'k'); o.cornisa([[-l / 2, 0], [l / 2, 0]], H - .8, .8, .75, false); });
    }); mansarda(o, c, H, 2.5, { calle: SF, paso: 3.2, col: '#94503c' });
  },
  o => { // casa del mirador: ladrillo pardo con dos cuerpos acristalados en vuelo y ático retranqueado
    const H = 18.4, p = '#7b5648', t = '#a8968a', c = casa(o, 'plano_mir', H, p, LADRILLO, MI, l => {
      const n = l > 11 ? 2 : 1; fila(l, 3.4, (x, w) => o.hueco({ t: 'r', x, y: .1, w: w - .7, h: 3.5, cel: CUR, prof: -.02, marco: .1, cm: t })); o.con(t, LISO, () => { o.caja(0, 4, .3, l, .35, .6, ''); o.cornisa([[-l / 2, 0], [l / 2, 0]], H - .7, .7, .6, false); });
      for (let i = 0; i < n; i++) { const x = n > 1 ? (i ? 1 : -1) * l / 4 : 0, w = min(4.2, l / n - 1.6); for (let f = 0; f < 4; f++) { const y = 4.5 + f * 3.35; o.con(p, LADRILLO, () => o.caja(x, y, .55, w, 1, 1.1, '')); o.con(t, LISO, () => { o.caja(x, y + .95, .6, w + .16, .14, 1.26, ''); for (const k of [-1, -.33, .33, 1]) o.caja(x + k * (w / 2 - .1), y + 1.05, 1, .2, 2.05, .16, 'bt'); o.caja(x, y + 3.05, .55, w + .1, .3, 1.16, ''); }); const g = (a, b) => o.celda([[a[0], y + 1.05, a[1]], [b[0], y + 1.05, b[1]], [b[0], y + 3.08, b[1]], [a[0], y + 3.08, a[1]]], ALU + (o.rnd() < .4 ? 1 : 0), [.75, .7, .68]); g([x - w / 2, 1], [x + w / 2, 1]); g([x + w / 2, 1], [x + w / 2, 0]); g([x - w / 2, 0], [x - w / 2, 1]); }
        for (const s of [-1, 1]) for (let f = 0; f < 4; f++) { const X = x + s * (w / 2 + (l / n - w) / 4 + .1); o.hueco({ t: 'r', x: X, y: 5 + f * 3.35, w: .9, h: 2, cel: VEN, prof: -.03, marco: .1, cm: t }); } }
    }); volumen(o, desplaza(c.p, -2.4), c.z0 + H, 3, { muro: '#8d6b5c', capa: LADRILLO, hf: 3, paso: 2.4, p: .5, s: .4, h: 2 }, { pie: 0, peto: .4 }); o.ed(c.z0, () => { o.con('#9c9184', LISO, () => o.tapa(c.p, H)); if (!o.lejos) o.verja(desplaza(c.p, -.2), H, 1, true, '#3a3633'); });
  },
  o => { // torre de terrazas: ladrillo anaranjado con losas en vuelo y coronación escalonada
    const c = o.cat('terrazas'), e = { muro: '#a06a4d', capa: LADRILLO, hf: 3.05, paso: 3.3, p: 1, s: .15, h: 2.25, prof: .7, hoja: 1.2, luz: .3, canto: { h: .3, d: .95, col: '#cfbfa2', vu: 1 }, bajo: { p: .5, s: .3, h: 2.6, cel: CUR } }, sub = (r, y, h, op = {}) => volumen(o, desplaza(c.p, -r), c.z0 + y, h, { ...e, bajo: null, ...op }, { pie: 0, peto: .9, cub: '#a9836a' });
    volumen(o, c.p, c.z0, 27.5, e, { cub: '#a9836a', peto: .95 }); sub(1.3, 27.5, 6.1); sub(3, 33.6, 3, { canto: { h: .3, d: 1.4, col: '#cfbfa2', vu: 1 } }); if (!o.lejos) o.ed(c.z0, () => { const [q] = o.m([[712, -138]]); o.en(q[0], 0, q[1], 0, () => { o.con('#ab6b48', LADRILLO, () => o.caja(0, 36.6, 0, 3.4, 2, 3, 'b')); o.con('#8b9092', LISO, () => o.caja(1.2, 38.6, 0, .08, 5, .08, 'b')); }); });
  },
  o => { // casa rosa del paseo: planta baja con arcos de rejería azul, a la cota del río; encima, balcones de hierro
    const N = [[716, -282.1], [741.8, -277.3]], W = [[716.3, -287.5], [716, -282.1]], E = [[743.7, -286.8], [741.8, -277.3]], H = 15.6, c = casa(o, 'casa_rosa', H, '#c3bab0', LISO, [W[0], N[0], N[1], E[0]], l => {
      const norte = l > 20, tr = '#d8cec2'; o.con('#c4a3a9', LISO, () => pano(o, -l / 2, -3, l / 2, 4.1, .06)); if (l < 5) return;
      fila(l, 3.7, (x, w, i) => { if (norte) { const p = i % 3 === 2; o.hueco({ t: 'a', x, y: p ? .05 : 1.1, w: p ? 1.25 : 1.45, h: p ? 3 : 1.75, cel: p ? PUEV : NEGRO, tono: p ? [.5, .72, 1.1] : [1, 1, 1], prof: -.08, marco: .1, sal: .05, cm: '#b7969c' }); if (!p) o.enrejado(x - .72, 1.1, x + .72, 2.7, .16, '#2d4560'); }
        for (let f = 0; f < 3; f++) { const y = 4.75 + f * 3.5; o.hueco({ t: 'r', x, y, w: 1.15, h: 2.45, cel: VEN, prof: -.03, marco: .2, sal: .1, cm: tr }); } }); if (!norte) return;
      for (let f = 0; f < 3; f++) { const y = 4.62 + f * 3.5, w = l - (f ? 9 : 5); o.con('#c9a9ac', LISO, () => o.caja(0, y - .3, .45, w, .28, .95, '')); o.enrejado(-w / 2, y, w / 2, y + 1, .88, '#25282b'); if (!f) o.con('#5d7a3c', LISO, () => { for (let x = -w / 2 + 1; x < w / 2; x += 1.9) o.torno([[.05, y + .7], [.24, y + .85], [.2, y + 1.1], [.04, y + 1.2]], { x, z: .92, seg: 5 }); }); }
      o.con(tr, LISO, () => o.cornisa([[-l / 2, 0], [l / 2, 0]], H - .8, .8, .7, false));
    }); o.ed(c.z0, () => { o.con('#b3a894', LISO, () => o.tapa(c.p, H)); if (!o.lejos) o.balaustrada(desplaza(c.p, -.2), H, { h: 1, simple: true }); });
  },
  o => { // escalinata al puente, muro de ribera con reja y paseo de baldosa azulada
    if (o.lejos) return; const { n, z0, z1, w, mas } = ESCALINATA, [a, b] = o.m([ESCALINATA.a, ESCALINATA.b]), L = hypot(b[0] - a[0], b[1] - a[1]), F = L + mas, pie = '#c0a071';
    o.en(a[0], 0, a[1], Math.atan2(-(b[1] - a[1]), b[0] - a[0]), () => {
      for (let i = 0; i < n; i++) { const z = z0 + (z1 - z0) * (i + 1) / n, x = (L - 1.6) * i / n; o.con(i % 2 ? pie : '#b99968', LISO, () => o.caja((x + F) / 2, z - (z1 - z0) / n, 0, F - x, (z1 - z0) / n, w, 'b')); }
      o.con('#b59a72', PIEDRA, () => { for (const s of [-1, 1]) o.extru([[0, 36.5], [F, 36.5], [F, z1 - .05], [L, z1 - .05], [0, z0]], s * w / 2 - .14, s * w / 2 + .14, { detras: true }); });
      o.con('#aeb4b8', LISO, () => { for (const s of [-1, -.02, 1]) { if (s === -.02) continue; for (const h of [.55, .95]) o.extru([[0, z0 + h], [L - 1.2, z1 + h], [L, z1 + h], [L, z1 + h + .06], [L - 1.2, z1 + h + .06], [0, z0 + h + .06]], s * (w / 2 - .25) - .03, s * (w / 2 - .25) + .03, { detras: true }); for (let i = 0; i <= 5; i++) o.caja((L - 1.2) * i / 5, z0 + (z1 - z0) * i / 5 - .1, s * (w / 2 - .25), .06, 1.1, .06, 'bt'); } });
    });
    const R = o.m(RIBERA.P), G = RIBERA.G; o.con('#b89d74', PIEDRA, () => { for (let i = 0; i + 1 < R.length; i++) o.lado(R[i], R[i + 1], (_, l) => { o.caja(0, 35.5, 0, l + .1, G + .55 - 35.5, .45, 'b'); }); });
    for (let i = 0; i + 1 < R.length; i++) o.lado(R[i], R[i + 1], (_, l) => { o.con('#cbb48d', LISO, () => { o.caja(0, G + .5, 0, l + .1, .12, .56, ''); for (const x of [-l / 2, 0]) { o.caja(x, G + .6, 0, .42, 1.05, .42, 'b'); o.caja(x, G + 1.6, 0, .54, .12, .54, ''); } }); o.enrejado(-l / 2, G + .6, l / 2, G + 1.5, 0, '#1f2428'); });
    o.con('#7f879b', LISO, () => { for (let i = 0; i + 1 < R.length; i++) { const p = R[i], q = R[i + 1], d = RIBERA.d; o.cara([[p[0], G, p[1] + d], [q[0], G, q[1] + d], [q[0], G, q[1]], [p[0], G, p[1]]]); } });
  }];
export const PLANO_SF = zona('plano_sf', 'Plano de San Francisco y Martínez Tornel', 690, -215, 95, PLANO, { fuerza: .2 });

// ── Torre de Ronda Norte: ladrillo pardo y antepechos crema corridos, con chaflanes en vuelo ──
export const RONDA = [o => {
  const c = o.cat('ronda_norte'), cr = '#cbc1ac', e = { muro: '#8f5a44', capa: LADRILLO, hf: 3.15, paso: 3, p: 1.15, s: .95, h: 1.4, prof: .14, hoja: 1, luz: .35, canto: { h: .62, d: .28, col: cr, vu: 1 } }, ch = { ...e, muro: cr, capa: LISO, p: .2, m: .2, hoja: 1.1, canto: { h: 1.15, d: 1, col: cr, vu: 1 } };
  volumen(o, c.p, c.z0, 6.6, { muro: '#83786a', capa: LISO, hf: 3.3, paso: 2.7, p: .5, s: .9, h: 1.7, prof: .12, hoja: 1, bajo: { cel: CUR, s: .3, h: 2.6, p: .35 }, canto: { h: .75, d: .22, col: cr, vu: 1 } }, { peto: 0 }); volumen(o, c.p, c.z0 + 6.6, 40.9, e, { pie: 0, peto: 1.1, cub: '#a08d7c', lado: l => (l < 7 ? ch : null) }); maquinas(o, c.p, c.z0 + 47.5, 12, 7);
  if (!o.lejos) { const [q] = o.m([[486, 676]]); o.en(q[0], c.z0 + 47.5, q[1], .4, () => o.con('#8f5a44', LADRILLO, () => { o.caja(-14, 0, 0, 7, 3.6, 6, 'b'); o.caja(12, 0, 0, 7, 3.6, 6, 'b'); })); }
  if (!o.lejos) o.ed(c.z0, () => o.lados(c.p, (_, l) => { if (l > 20) o.con('#d9d3c4', LISO, () => fila(l - 4, 3.4, x => o.girado(x, 3.1, .5, .5, 0, 0, () => o.caja(0, 0, 0, 2.5, .06, 1.1, '')))); }));
}];
// ── Pabellón docente junto a la plaza de toros: caja blanca con franja azul y ventanas en tiras ──
export const PABELLON = [o => {
  const c = o.cat('pab_toros'), H = 8.3; casa(o, 'pab_toros', H, '#e4e4df', LISO, null, l => { const n = max(1, round(l / 11)), w = l / n;
    for (let i = 0; i < n; i++) { const x = -l / 2 + w * (i + .5); for (const [y, h] of [[1.2, 1.4], [4.5, 1.5]]) for (const s of [-1, 1]) o.hueco({ t: 'r', x: x + s * w * .29, y, w: w * .3, h, cel: ALU, prof: -.03, marco: .08, cm: '#c4c6c4' }); for (const k of [-.45, .45]) { o.con('#22303f', LISO, () => pano(o, x + k - .22, 1.2, x + k + .22, 6.2, .05)); } }
    o.con('#2b4163', LISO, () => o.caja(0, H - 1.7, .2, l + .4, 1.9, .5, '')); if (l > 12) o.texto('INSTITUTO DE FP', 0, H - 1.25, .47, .8, { col: '#e9edf2' }); });
  o.ed(c.z0, () => { o.con('#d8d8d2', LISO, () => o.tapa(c.p, H + .1)); }); maquinas(o, c.p, c.z0 + H, 6, 4);
}];
