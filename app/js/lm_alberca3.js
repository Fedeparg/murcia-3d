// Parque comercial de poniente y equipamientos de La Alberca y Santo Ángel. Plantas del Catastro y de la ortofoto; alzados del parque comercial según
// fotos de calle. Rótulos genéricos. En la junta municipal y el consultorio sólo se añaden rótulo y banderas (sitio exacto en la fachada: supuesto).
import { PI, LISO, CHAPA, ALU, HORMIGON } from './lm_obra.js';
import { cuerpo, maquinas, entrada, zona } from './lm_kit.js';
const { max, min, round } = Math;
const suelo = (o, P, d) => (o.suelo ? min(...P.map(p => o.suelo(p[0], p[1]))) : d);
const cierra = P => P.map((a, i) => [...a, ...P[(i + 1) % P.length]]);
const fino = (q, col, L) => q.con(col, LISO, () => { for (const [x, y, w, h, d = .08] of L) q.caja(x, y, .01, w, h, d, 'k'); });
const vidrio = (q, a, b, y0, y1, paso = 2.2, z = .06, marco = '#2b3033') => { const n = max(1, round((b - a) / paso)); for (let i = 0; i < n; i++) q.vano([[a + (b - a) * i / n, y0], [a + (b - a) * (i + 1) / n, y0], [a + (b - a) * (i + 1) / n, y1], [a + (b - a) * i / n, y1]], z, ALU); q.con(marco, LISO, () => { for (let i = 0; i <= n; i++) q.caja(a + (b - a) * i / n, y0, z, .07, y1 - y0, .1, ''); q.caja((a + b) / 2, y1 - .04, z, b - a, .1, .12, ''); }); };

// ── nave de bricolaje: paneles de hormigón blanco, banda verde de coronación y centro de jardinería ──
const BRI = [[-969.9, -5204.1], [-925.8, -5257.6], [-918.5, -5251.6], [-921.2, -5248.4], [-912.8, -5241.5], [-910.2, -5244.7], [-832.2, -5180.7], [-830.5, -5176.2], [-846.7, -5156.4], [-831, -5143.5], [-831.5, -5135.4], [-833.2, -5135.5], [-862.5, -5137.2], [-876.6, -5120.1], [-899.2, -5138.7], [-903, -5134], [-914.1, -5143.1], [-910.3, -5147.8], [-957.8, -5186.8], [-954.2, -5191.2]];
const VER = '#2f8743', BLA = '#dcdcd6';
const BRICO = [o => { const H = 9.6, z = suelo(o, BRI, 58.5); cuerpo(o, BRI, z, H, { muro: BLA, capa: LISO, ciego: true, hf: 5 }, { peto: .5, cub: '#cfc9bb', pie: 1 }); if (o.lejos) return;
  o.ed(z, () => { const P = o.m(BRI), junta = (q, l) => q.con('#bdbdb6', LISO, () => { for (let x = -l / 2 + 2.4; x < l / 2; x += 2.4) q.caja(x, 0, .01, .05, H + .4, .03, 'bk'); }), banda = (q, l) => { junta(q, l); fino(q, VER, [[0, 7.9, l - .6, 1.25]]); };
    for (const p of [[-888, -5129], [-934, -5167], [-962, -5197], [-948, -5231], [-871, -5213], [-838, -5166], [-847, -5136], [-869, -5128], [-908, -5138]]) o.frente(P, p, banda);
    o.frente(P, [-934, -5167], (q, l) => { q.texto('JARDÍN · DECORACIÓN · BRICOLAJE', -l / 2 + 16, 8.52, .14, .8, { ancho: 26 }); fino(q, VER, [[l / 2 - 11, 4.6, 15, 2.6, .14]]); q.texto('CONSTRUCCIÓN', l / 2 - 11, 5.9, .2, 1.5, { ancho: 13 }); fino(q, '#8f9290', [[l / 2 - 17, 0, 3.4, 3], [l / 2 - 33, 0, 3.4, 3], [6, 0, 3.4, 3]]);
      q.con('#22356b', LISO, () => { for (let i = 0; i < 8; i++) q.caja(-l / 2 + 4 + i * 3, H + .4, -.6, .1, 2.2, .1, ''); }); q.texto('BRICOLAJE', -l / 2 + 14, H + 1.9, .1, 2.4, { ancho: 22, col: '#26355f' }); });
    o.frente(P, [-908.5, -5138.5], (q, l) => { fino(q, '#a8322d', [[0, 0, l - 2, 5.4, .3]]); q.en(0, 0, .25, 0, () => entrada(q, 0, { w: l - 5, h: 3.4, vuelo: 2.2, col: '#a8322d' })); q.texto('ENTRADA', 0, 4.6, .4, .8, { ancho: 6 }); });
    o.frente(P, [-962, -5197], (q, l) => { fino(q, VER, [[0, 4.8, l - 3, 2.4, .14]]); q.texto('CONSTRUCCIÓN', 0, 6, .2, 1.5, { ancho: 12 }); fino(q, '#7f8482', [[3, 0, 5, 3.4]]); });
    o.frente(P, [-948, -5231], (q, l) => { for (let x = -l / 2 + 6; x < l / 2 - 4; x += 9) vidrio(q, x - 3.4, x + 3.4, .4, 4.2, 1.7); q.texto('JARDINERÍA', 0, 8.52, .14, .85, { ancho: 11 }); });
    o.frente(P, [-871, -5213], (q, l) => fino(q, '#8f9290', [[-l / 2 + 14, 0, 4, 4], [-l / 2 + 22, 0, 4, 4], [l / 2 - 20, 0, 3, 2.6]])); });
  maquinas(o, o.m([[-880, -5130], [-950, -5187], [-912, -5236], [-842, -5178]].reverse()), z + H, 9, 4); }];

// ── supermercado del parque: paneles gris claro con losas negras en pie y portada acristalada ──
const SUP = [[-873.6, -5052.3], [-871.4, -5115.8], [-878.5, -5120.9], [-878, -5121.4], [-864.3, -5137], [-833.2, -5135.2], [-836.2, -5050.7]];
const SUPERM = [o => { const H = 6.7, z = suelo(o, SUP, 58.6); cuerpo(o, SUP, z, H, { muro: '#d3d5d3', capa: LISO, ciego: true, hf: 5 }, { peto: .5, cub: '#d6d3c8', pie: 1 }); if (o.lejos) return;
  const juntas = (q, l) => q.con('#b9bcba', LISO, () => { for (let y = 1.6; y < H; y += 1.7) q.caja(0, y, .01, l, .04, .03, 'k'); for (let x = -l / 2 + 6; x < l / 2; x += 6) q.caja(x, 0, .01, .04, H + .4, .03, 'bk'); });
  o.ed(z, () => { const P = o.m(SUP);
    o.frente(P, [-872.5, -5085], (q, l) => { juntas(q, l); q.con('#26282a', LISO, () => { for (const x of [-l / 2 + 20, -l / 2 + 35, -l / 2 + 50, l / 2 - 2]) q.caja(x, 0, .12, 2.7, 7.9, .5, 'b'); }); vidrio(q, -l / 2 + 2, -l / 2 + 16, .1, 3.4); q.con('#dfe1de', LISO, () => q.caja(-l / 2 + 9, 3.5, 1.2, 15, .3, 2.4, '')); q.texto('SUPERMERCADO', -l / 2 + 9, 5.3, .1, 1.2, { ancho: 13, col: '#2c7a47' });
      for (const x of [-l / 2 + 27.5, -l / 2 + 42.5]) vidrio(q, x - 3, x + 3, .1, 3); fino(q, '#3f8f55', [[-l / 2 + 27.5, 3.05, 8, .45, .5], [-l / 2 + 42.5, 3.05, 8, .45, .5]]); });
    o.frente(P, [-855, -5051], (q, l) => { juntas(q, l); vidrio(q, -l / 2 + 2, l / 2 - 1.5, .2, 2.9, 2.4); q.con('#2b3033', LISO, () => q.caja(0, 3, .5, l - 2, .22, 1.2, '')); q.texto('SUPERMERCADO', 5, 4.9, .1, 1.7, { ancho: 19, col: '#2c7a47' }); });
    o.frente(P, [-834.5, -5095], (q, l) => { juntas(q, l); fino(q, '#8a8f8e', [[-20, 0, 4, 4], [-13, 0, 4, 4], [22, 0, 2, 2.4]]); }); });
  // lomos de la cubierta, corridos de norte a sur
  o.con('#c3bfb2', CHAPA, () => { for (const x of [-866, -858.5, -851, -843.5]) { const [c] = o.m([[x, -5084]]); o.en(c[0], z + H, c[1], -.035, () => o.caja(0, 0, 0, .5, .35, 62, 'b')); } }); maquinas(o, o.m([[-866, -5098], [-866, -5130], [-840, -5130], [-840, -5098]]), z + H, 6, 7); }];

// ── hamburguesería: caja baja de ladrillo pardo con aleros inclinados y terraza cubierta ──
const HAM = [[-868.5, -5018], [-867.8, -5032], [-841.6, -5030.5], [-842.4, -5017.3]];
const HAMB = [o => { const H = 4.7, z = suelo(o, HAM, 58.6); cuerpo(o, HAM, z, H, { muro: '#6a463a', capa: LISO, ciego: true, hf: 5 }, { peto: .7, cub: '#c9bea6', pie: 1, alb: '#3a2b26' }); if (o.lejos) return;
  o.ed(z, () => { const P = o.m(HAM), alero = (q, a, b) => q.con('#4a4543', CHAPA, () => { q.cara([[a, 2.7, 1.7], [b, 2.7, 1.7], [b, 3.5, .05], [a, 3.5, .05]]); q.cara([[b, 2.68, 1.7], [a, 2.68, 1.7], [a, 3.48, .05], [b, 3.48, .05]]); });
    o.frente(P, [-868, -5025], (q, l) => { vidrio(q, -l / 2 + 1, l / 2 - 1, .3, 2.8); alero(q, -l / 2, l / 2); });
    o.frente(P, [-855, -5031.5], (q, l) => { vidrio(q, -l / 2 + 1, 3, .3, 2.8); alero(q, -l / 2, 4); fino(q, '#54372e', [[0, 3.6, l, .3]]); q.texto('HAMBURGUESERÍA', -4, 4.55, .1, .8, { ancho: 9, col: '#f0e6d0' }); });
    o.frente(P, [-855, -5017.6], (q, l) => { vidrio(q, -4, l / 2 - 1.5, .3, 2.8); alero(q, -5, l / 2); fino(q, '#8c8a84', [[-l / 2 + 5, .9, 2.2, 1.3], [-l / 2 + 10, .9, 2.2, 1.3]]); q.texto('HAMBURGUESERÍA', 4, 4.55, .1, .8, { ancho: 9, col: '#f0e6d0' }); }); });
  const T = [[-867.5, -5034.5], [-867.2, -5038.6], [-841.6, -5037.2], [-842, -5033.4]].reverse(); const [a, b, c, d] = o.m(T); o.con('#e4e3dd', LISO, () => { o.cara([[a[0], z + 3, a[1]], [b[0], z + 3, b[1]], [c[0], z + 3, c[1]], [d[0], z + 3, d[1]]]); o.cara([[d[0], z + 2.95, d[1]], [c[0], z + 2.95, c[1]], [b[0], z + 2.95, b[1]], [a[0], z + 2.95, a[1]]]); for (const p of [a, b, c, d]) o.torno([[.07, z], [.07, z + 3]], { x: p[0], z: p[1], seg: 6 }); });
  // poste anunciador con el cubo verde del parque
  const [t] = o.m([[-877.5, -5043]]); o.en(t[0], z, t[1], .6, () => { o.con('#e3e4e0', LISO, () => { o.caja(0, -.5, 0, .9, 13.5, .9, 'b'); o.caja(0, 10.6, 0, 2.6, .5, 2.6, ''); }); o.con(VER, LISO, () => o.caja(0, 13, 0, 3.2, 3.2, 3.2, '')); }); }];

// ── galería de bares: planta baja acristalada con imposta negra, cinta de piedra arenisca y azotea con antepecho de vidrio ──
const GAL = [[-852.5, -4917.5], [-874.3, -4955], [-865, -4958.8], [-849, -4963], [-842.3, -4961], [-842.3, -4921.5]], GA2 = [[-850.2, -4964], [-850.2, -5008], [-842.3, -5008], [-842.3, -4964]];
const GALERIA = [o => { const z = suelo(o, GAL, 58.6), H = 5.1; cuerpo(o, GAL, z, H, { muro: '#cdb99c', capa: LISO, ciego: true, hf: 5.2 }, { peto: .35, cub: '#c9c0ae', pie: 1 }); if (o.lejos) return;
  o.ed(z, () => { const P = o.m(GAL), D = [[-854.5, -4923], [-871.5, -4953.5], [-864.5, -4956.8], [-849.5, -4960.5], [-844, -4958.5], [-844, -4924]];
    const bajo = (q, l, r) => { fino(q, '#1f2123', [[0, 3, l, .85, .12]]); vidrio(q, -l / 2 + .4, l / 2 - .4, .15, 3, 2.6); if (r) q.texto(r, l * .1, 3.43, .1, .42, { col: '#e9e6dd' }); };
    o.frente(P, [-863, -4936], (q, l) => { bajo(q, l); q.texto('CAFÉ BAR', -l * .2, 3.43, .1, .42, { col: '#e9e6dd' }); q.texto('TAPERÍA', l * .22, 3.43, .1, .42, { col: '#e9e6dd' }); }); o.frente(P, [-869.6, -4957], (q, l) => bajo(q, l)); o.frente(P, [-857, -4961], (q, l) => bajo(q, l, 'RESTAURANTE')); o.frente(P, [-847, -4919.5], (q, l) => bajo(q, l));
    o.frente(P, [-842.3, -4941], (q, l) => fino(q, '#8d8f8c', [[-10, 0, 2, 2.3], [-2, 0, 2, 2.3], [8, 0, 2, 2.3], [14, 1.2, 1.6, 1]]));
    o.en(0, H + .35, 0, 0, () => o.lados(o.m(D), (q, l) => { vidrio(q, -l / 2, l / 2, 0, 1.75, 2.4, 0, '#6d7274'); q.en(0, 0, -.1, PI, () => { for (let i = 0, n = max(1, round(l / 2.4)); i < n; i++) q.vano([[-l / 2 + l * i / n, 0], [-l / 2 + l * (i + 1) / n, 0], [-l / 2 + l * (i + 1) / n, 1.75], [-l / 2 + l * i / n, 1.75]], 0, ALU); }); })); });
}, o => { const z = suelo(o, GA2, 58.6); cuerpo(o, GA2, z, 4, { muro: '#cfc4ae', capa: LISO, ciego: true, hf: 4 }, { peto: .5, cub: '#c9c0ae', pie: 1 }); if (o.lejos) return;
  o.ed(z, () => { const P = o.m(GA2); o.frente(P, [-850.2, -4986], (q, l) => { fino(q, '#1f2123', [[0, 2.9, l, .7, .12]]); for (let i = 0; i < 5; i++) { const x = -l / 2 + (i + .5) * l / 5; vidrio(q, x - 3.6, x + 3.6, .1, 2.85, 1.8); q.texto(['HELADERÍA', 'PIZZERÍA', 'CERVECERÍA', 'ASADOR', 'BAR'][i], x, 3.25, .1, .4, { col: '#e9e6dd' }); } }); });
}, o => { if (o.lejos) return; // velas blancas y veladores
  const alt = (x, y) => (o.suelo ? o.suelo(x, y) : 58.6), V = [[[-884, -4972], [-868, -4974], [-863, -4960], [-876, -4961]], [[-868, -4974], [-853, -4972], [-852.5, -4964], [-863, -4960]], [[-880, -4983], [-866, -4988], [-868, -4974], [-884, -4972]], [[-866, -4988], [-853, -4986], [-853, -4972], [-868, -4974]], [[-864, -5007], [-853, -5006], [-853, -4990], [-866, -4988]]];
  for (const [k, Q] of V.entries()) { const L = o.m(Q).reverse(), h = Q.map((p, i) => alt(...p) + ((i + k) % 2 ? 5.4 : 3.6)).reverse(), c = [L.reduce((s, p) => s + p[0], 0) / 4, h.reduce((s, v) => s + v, 0) / 4 - .5, L.reduce((s, p) => s + p[1], 0) / 4], E = L.map((p, i) => [p[0], h[i], p[1]]);
    o.con('#f1efe8', LISO, () => { for (let i = 0; i < 4; i++) { const a = E[i], b = E[(i + 1) % 4], m = [(a[0] + b[0]) / 2 * .84 + c[0] * .16, (a[1] + b[1]) / 2 * .84 + c[1] * .16, (a[2] + b[2]) / 2 * .84 + c[2] * .16]; for (const T of [[a, m, c], [m, b, c]]) { o.cara(T); o.cara([...T].reverse().map(p => [p[0], p[1] - .02, p[2]])); } } }); o.con('#5b6064', LISO, () => { for (let i = 0; i < 4; i++) o.torno([[.08, h[i] - 7], [.08, h[i] + .1]], { x: L[i][0], z: L[i][1], seg: 6 }); }); }
  for (const [x, y] of [[-877, -4968], [-872, -4970], [-866, -4967], [-859, -4968], [-874, -4979], [-868, -4981], [-860, -4980], [-859, -4995], [-860, -5001]]) { const [p] = o.m([[x, y]]), z = alt(x, y); o.en(p[0], z, p[1], x, () => { o.con('#8a8d8e', LISO, () => { o.torno([[.05, 0], [.05, .72]], { seg: 5 }); o.caja(0, .72, 0, .8, .04, .8, ''); }); o.con('#b9bcbc', LISO, () => { for (const s of [-1, 1]) { o.caja(s * .8, .44, 0, .42, .05, .42, ''); o.caja(s * 1, .44, 0, .04, .42, .42, ''); for (const t of [-1, 1]) o.caja(s * .8, 0, t * .18, .36, .44, .03, ''); } }); }); } }];

/** rótulo sobre una fachada que ya dibuja el generador: tablero apoyado en la pared, entre los dos puntos dados, y banderas */
const letrero = (a, b, txt, { col = '#f1efe9', tin = '#2f3437', y = 3.1, w = 5, cruz, band } = {}) => o => { if (o.lejos) return; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], z = o.suelo ? o.suelo(...m) : 52; o.linea(a, b, q => q.en(0, z, 0, 0, () => {
  fino(q, col, [[0, y, w, .7, .16]]); q.texto(txt, 0, y + .35, .13, .36, { ancho: w - .5, col: tin }); if (cruz) q.con('#2c8a4f', LISO, () => { q.caja(w / 2 + .7, y - .1, .1, .3, .9, .14, ''); q.caja(w / 2 + .7, y + .2, .1, .9, .3, .14, ''); });
  if (band) ['#b3262b', '#a51c30', '#2b4a9b'].forEach((c, i) => q.en((i - 1) * 1.1, 4.4, 0, 0, () => { q.con('#d9d9d4', LISO, () => q.extru([[-.02, 0], [.02, 0], [.02, 2.1], [-.02, 2.1]], .5, .54, { detras: true })); q.con(c, LISO, () => { q.cara([[0, .9, .55], [.75, .7, .75], [.75, 1.75, .75], [0, 2, .55]]); q.cara([[.75, .7, .74], [0, .9, .54], [0, 2, .54], [.75, 1.75, .74]]); if (!i) { q.con('#e0b13a', LISO, () => q.cara([[0, 1.2, .56], [.76, 1, .76], [.76, 1.45, .76], [0, 1.72, .56]])); } }); }));
})); };
/** verja baja del parque de Carlos Valcárcel, al filo de la acera, y tapia sur de la avenida de Santo Ángel (fotos de 2019 y 2021); se abren en pasos y entradas */
const BAJA = [[[-665, -4777.3], [-680, -4778.5], [-697, -4779.9]], [[-707, -4781.2], [-711.5, -4781.8]], [[-720, -4783.2], [-737, -4784.7]], [[-743, -4785.4], [-765, -4786.6]]], TAPIA = [[[1331, -4497.9], [1325, -4498.3], [1310, -4499.9], [1290, -4502.1], [1275, -4503.6]]];
const tramos = L => L.flatMap(P => P.slice(1).map((b, i) => [P[i], b])), pie = (o, a, b, d) => (o.suelo ? (o.suelo(...a) + o.suelo(...b)) / 2 : d);
const verjaBaja = o => { for (const [a, b] of tramos(BAJA)) { const z = pie(o, a, b, 55); o.linea(a, b, (q, l) => { if (q.lejos) return; const n = max(1, round(l / 2.2)); for (let k = 0; k < n; k++) q.enrejado(-l / 2 + l * k / n, z + .12, -l / 2 + l * (k + 1) / n, z + .98, 0, '#2a2d2e', .14); q.con('#2a2d2e', LISO, () => { q.caja(0, z + .1, 0, l, .05, .05, ''); q.caja(0, z + .98, 0, l, .06, .06, ''); for (let k = 0; k <= n; k++) q.caja(-l / 2 + l * k / n, z - .1, 0, .07, 1.16, .07, 'b'); }); }); } };
const tapia = o => tramos(TAPIA).forEach(([a, b]) => { const z = pie(o, a, b, 50); o.linea(a, b, (q, l) => { q.con('#a39c8f', HORMIGON, () => q.caja(0, z - .5, 0, l + .1, 2.1, .24, 'b')); if (q.lejos) return; const n = max(1, round(l / 3)); q.con('#777b7b', LISO, () => { for (let k = 0; k <= n; k++) q.caja(-l / 2 + l * k / n, z + 1.6, 0, .06, 1.4, .06, 'b'); for (const y of [2.1, 2.55, 2.95]) q.caja(0, z + y, 0, l, .025, .025, ''); }); }); });
const op = { foco: '#fff0d2', fuerza: .5, ventanas: 1.3 };
export const ALBERCA3 = [
  zona('alb_brico', 'Centro comercial de poniente', -900, -5185, 75, BRICO, op), zona('alb_superm', 'Supermercado del parque comercial', -855, -5092, 48, SUPERM, op), zona('alb_hamb', 'Hamburguesería', -855, -5025, 20, HAMB, op), zona('alb_galeria', 'Galería de bares', -858, -4962, 48, GALERIA, op),
  zona('alb_junta', 'Junta municipal de La Alberca', -93, -4921, 8, [letrero([-86, -4920], [-100.9, -4923.3], 'JUNTA MUNICIPAL', { band: true })], op),
  zona('alb_consul', 'Consultorio de Santo Ángel', 889, -4588, 8, [letrero([892.3, -4578], [896.8, -4591.6], 'CENTRO DE SALUD', { cruz: true, y: 3.05 })], op),
  zona('alb_baja', 'Parque de Carlos Valcárcel', -715, -4782, 55, [verjaBaja], op), zona('alb_tapia', 'Avenida Juan Carlos I de Santo Ángel', 1326, -4500, 56, [tapia], op),
];
const poste = V => V.map(([x, y]) => [x, y, .25]);
export const MUROS3 = [...[BRI, SUP, HAM, GAL, GA2].flatMap(cierra), ...[...tramos(BAJA), ...tramos(TAPIA)].map(([a, b]) => [...a, ...b])], POSTES3 = [...poste([[-877.5, -5043]]).map(p => [p[0], p[1], .7]), ...poste([[-884, -4972], [-868, -4974], [-863, -4960], [-876, -4961], [-880, -4983], [-866, -4988], [-864, -5007]])];
