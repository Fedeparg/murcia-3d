// La Alberca y Santo Ángel: auditorio municipal, cuartel de la Policía Local y pistas de pádel, centro de salud, pista cubierta del colegio San José,
// ermita del Carmen, piscina municipal y mobiliario de las plazas (Iglesia, Casino, La Fuente, los pinos de José Paredes y el Charco).
// Plantas: Catastro, Overture y ortofoto. Alturas y colores de cuartel, verja del parque, piscina y Calle Mayor: fotos de calle de 2019 y 2021.
// De auditorio, centro de salud, ermita y pista cubierta no hay foto de fachada: sólo la planta y la cubierta son reales; el alzado es sobrio y deducido.
import { C, osc, planta, regular, PI, LISO, PIEDRA, HORMIGON, CHAPA, VEN, GOT, PUE, MURO } from './lm_obra.js';
import { cuerpo, volumen, placas, maquinas, marquesina, entrada, zona, pano } from './lm_kit.js';
import { aguas } from './lm_centro.js'; import { ALBERCA2, MUROS2 } from './lm_alberca2.js'; import { ALBERCA3, MUROS3, POSTES3 } from './lm_alberca3.js'; // colegios, instituto, centro deportivo y cementerio
const { sin, cos, max, round } = Math;

/** cota del suelo en un punto de mapa; d, la medida en el relieve, para las siluetas y las cargas sin terreno */
const cs = (o, x, y, d) => (o.suelo ? o.suelo(x, y) : d);
/** marco local en un punto de mapa, con y=0 en el suelo. ry: giro en radianes (0 = x al este, z al sur) */
const en = (o, x, y, d, ry, fn) => { const [p] = o.m([[x, y]]); o.en(p[0], cs(o, x, y, d), p[1], ry, () => fn(o)); };

// ── mobiliario ──
/** banco de listones con pies de fundición; mira a +z */
const banco = o => { o.con('#7a5233', LISO, () => { for (const z of [-.16, .02, .2]) o.caja(0, .42, z, 1.8, .05, .14, ''); for (const y of [.6, .78]) o.caja(0, y, -.3, 1.8, .13, .05, ''); }); o.con('#2b2d2c', LISO, () => { for (const x of [-.75, .75]) { o.caja(x, 0, 0, .07, .42, .5, 'b'); o.caja(x, .42, -.33, .07, .5, .05, 'b'); } }); };
/** velador con cuatro sillas */
const velador = (o, col) => { o.con('#c9ccca', LISO, () => { o.torno([[0, .73], [.4, .73], [.4, .76], [0, .76]], { seg: 10 }); o.torno([[.22, 0], [.04, .05], [.04, .73]], { seg: 6 }); }); o.con(col, LISO, () => { for (let i = 0; i < 4; i++) o.en(0, 0, 0, i * PI / 2 + .3, () => { o.caja(0, .43, .78, .44, .04, .44, ''); o.caja(0, .47, .99, .44, .42, .04, ''); for (const x of [-.19, .19]) { o.caja(x, 0, .6, .03, .43, .03, 'b'); o.caja(x, 0, .97, .03, .43, .03, 'b'); } }); }); };
const jardinera = (o, w, d, h, muro, verde) => { o.con(muro, HORMIGON, () => o.caja(0, -.3, 0, w, h + .3, d, 'b')); o.con(verde, LISO, () => { const n = max(1, round(w / 1.1)), k = max(1, round(d / 1.1)); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const r = o.rnd(); o.tronco(-w / 2 + .15 + (w - .3) * (i + .5) / n, h, -d / 2 + .15 + (d - .3) * (j + .5) / k, (w - .3) / n, (d - .3) / k, (w - .3) / n * .6, (d - .3) / k * .6, .3 + .35 * r); } }); };
const kiosco = (o, w, d, h, col, hueco = 1) => { o.con(col, LISO, () => o.caja(0, 0, 0, w, h, d, 'b')); o.con(osc(C(col), .8), LISO, () => o.caja(0, h, .15, w + .5, .14, d + .9, '')); if (hueco) o.con('#6f7678', CHAPA, () => o.caja(0, .95, d / 2 + .02, w * .8, h - 1.25, .05, 'k')); };

// ── plazas del casco ──
/** Cables que cruzan La Gloria de fachada a fachada: [x, y, cota, x, y, cota] de cada anclaje, medidos sobre las plantas y alturas del juego */
const CABLES = [[-36.1, -4806.2, 61.7, -38.3, -4798.8, 59.0], [-127.6, -4800.5, 60.4, -132.8, -4790.8, 60.4], [-268.0, -4763.8, 64.4, -264.8, -4755.8, 61.7], [-298.2, -4742.8, 62.2, -293.9, -4732.9, 61.4], [-315.1, -4738.0, 64.0, -312.4, -4723.9, 61.3], [-376.6, -4738.2, 63.7, -377.8, -4726.3, 63.7], [-397.8, -4742.9, 60.9, -400.9, -4729.1, 63.6]];
const cable = (o, a, b, flecha) => { const n = 7, p = i => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - flecha * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; }, e = .018; o.con('#1d1d1c', LISO, () => { for (let i = 0; i < n; i++) { const u = p(i), v = p(i + 1); for (const [y0, y1, x0, x1] of [[-e, e, 0, 0], [0, 0, -e, e]]) { const q = [[u[0] + x0, u[1] + y0, u[2]], [v[0] + x0, v[1] + y0, v[2]], [v[0] + x1, v[1] + y1, v[2]], [u[0] + x1, u[1] + y1, u[2]]]; o.cara(q); o.cara(q.slice().reverse()); } } }); };
/** verja de chapa perforada del Parque de las Tres Fuentes, sobre un pretil pegado a la calzada */
const VERJA = [[281, -4798.7], [262, -4799.2], [243, -4799.5], [241.4, -4801.4], [217.5, -4801.5], [193.5, -4801.6], [169.4, -4801.8]];
const TOLDO = [-9.5, -4885.6]; // centro del toldo a cuatro aguas corridas de la plaza del Casino
const CENTRO = [
  o => { if (o.lejos) return; // plaza de la Iglesia: quiosco y bancos
    en(o, 91.2, -4816.2, 51.9, .24, q => kiosco(q, 3.8, 1.7, 2.7, '#e3e1da')); for (const [x, y, r] of [[86.5, -4822, PI / 2 + .24], [88, -4828, PI / 2 + .24], [89.6, -4834, PI / 2 + .24]]) en(o, x, y, 52, r, banco); },
  o => { // plaza del Casino: cuatro paños de toldo blanco sobre pies derechos, con sus veladores y un seto bajo al sur
    const L = 15.6, D = 7; en(o, ...TOLDO, 55.46, .34, q => {
      const n = 4, w = L / n; q.con('#ecebe5', LISO, () => { for (let i = 0; i < n; i++) { const a = -L / 2 + i * w, m = a + w / 2, b = a + w, y0 = 2.75, y1 = 3.5; for (const [u, v, h, k] of [[a, m, y0, y1], [m, b, y1, y0]]) { const c = [[u, h, D / 2], [v, k, D / 2], [v, k, -D / 2], [u, h, -D / 2]]; q.cara(c); q.cara(c.slice().reverse()); } for (const z of [D / 2, -D / 2]) { const t = [[a, y0, z], [b, y0, z], [m, y1, z]]; q.cara(t); q.cara(t.slice().reverse()); } } });
      if (q.lejos) return; q.con('#8d9294', LISO, () => { for (let i = 0; i <= n; i++) for (const s of [-1, 1]) q.caja(-L / 2 + i * w, 0, s * (D / 2 - .1), .08, 2.78, .08, 'b'); }); for (let i = 0; i < n; i++) for (const z of [-1.7, 1.7]) q.en(-L / 2 + (i + .5) * w, 0, z, i * .7, () => velador(q, i & 1 ? '#7b3b2e' : '#c8c4b8'));
      q.en(0, 0, D / 2 + .7, 0, () => jardinera(q, L, .6, .45, '#b9b2a3', '#41582f')); }); if (!o.lejos) for (const [x, y] of [[8, -4889.8], [16, -4887.6], [24, -4885.4]]) en(o, x, y, 55.6, .28, banco); },
  o => { if (o.lejos) return; // plaza de los pinos, junto a José Paredes: marquesina blanca, y bancos
    en(o, -425, -4919, 58.3, .2, q => { q.con('#e9e8e3', LISO, () => q.caja(0, 2.6, 0, 6.6, .16, 3, '')); q.con('#7c8183', LISO, () => { for (const x of [-2.9, 2.9]) for (const z of [-1.2, 1.2]) q.caja(x, 0, z, .1, 2.6, .1, 'b'); }); banco(q); }); for (const [x, y, r] of [[-421, -4892, .22], [-419, -4900, -1.35], [-430, -4914, .22 + PI]]) en(o, x, y, 58, r, banco); },
  o => { if (o.lejos) return; // Parque de la Fuente: parterres altos de obra y bancos
    for (const [x, y, w] of [[85.8, -4985.8, 5], [98.2, -4980.4, 5], [95, -4997.3, 5.4]]) en(o, x, y, 57, .25, q => jardinera(q, w, w, .5, '#cdbfa4', '#4a5f34')); for (const [x, y, r] of [[92, -4983, PI / 2 + .25], [90.5, -4991, .25], [101, -4999, -PI / 2 + .25], [84, -4974, .25]]) en(o, x, y, 57, r, banco); },
  o => { if (o.lejos) return; for (const c of CABLES) { const [a, b] = o.m([[c[0], c[1]], [c[3], c[4]]]); cable(o, [a[0], c[2], a[1]], [b[0], c[5], b[1]], .35); } },
  o => { for (let i = 0; i + 1 < VERJA.length; i++) { const a = VERJA[i], b = VERJA[i + 1], z = (cs(o, ...a, 51.5) + cs(o, ...b, 51.5)) / 2; o.linea(b, a, (q, l) => { q.con('#b7b1a5', HORMIGON, () => q.caja(0, z - .5, 0, l, .82, .28, 'b')); if (q.lejos) { q.con('#54585a', LISO, () => q.caja(0, z + .32, 0, l, 1.05, .04, 'b')); return; } const n = round(l / 2.4); for (let k = 0; k < n; k++) q.enrejado(-l / 2 + l * k / n, z + .4, -l / 2 + l * (k + 1) / n, z + 1.38, 0, '#3b3f42', .3); q.con('#3b3f42', LISO, () => { q.caja(0, z + .34, 0, l, .06, .05, ''); q.caja(0, z + 1.36, 0, l, .06, .06, ''); for (let k = 0; k <= n; k++) q.caja(-l / 2 + l * k / n, z + .3, 0, .07, 1.1, .07, 'b'); }); }); } },
];

// ── plaza del Charco, en Santo Ángel ──
const FUENTE = [710.6, -4740.8];
const CHARCO = [o => en(o, ...FUENTE, 50.96, 0, q => { // vaso redondo, surtidor y dos arcos de banco corrido
  const s = q.lejos ? 10 : 28; q.con('#cfc8b8', PIEDRA, () => q.torno([[4.6, -.3], [4.6, .5], [4.75, .55], [4.75, .66], [4.1, .66], [4.1, .2]], { seg: s })); q.con('#7ea79b', LISO, () => q.tapa(regular(s, 4.12), .44)); q.con('#bdb5a4', PIEDRA, () => q.torno([[.9, .2], [.55, .9], [.5, 1.3], [1.5, 1.6], [1.6, 1.72], [.3, 1.62], [.22, 2.2], [0, 2.3]], { seg: q.lejos ? 6 : 14 })); if (q.lejos) return;
  const arco = (a0, a1, r) => q.con('#e2ddd0', LISO, () => q.torno([[r - .5, -.2], [r - .5, .45], [r, .45], [r, -.2]], { seg: 16, a0, a1, suave: 0 })); arco(-1.25, .85, 10.4); arco(2.95, 4.35, 10.2); for (const a of [1.5, 2.3, 4.7]) q.en(9.6 * cos(a), 0, 9.6 * sin(a), -a - PI / 2, () => banco(q)); })];

// ── poniente: auditorio, cuartel, centro de salud y colegio San José ──
const AUD = [[-523.1, -4641.5], [-565.7, -4684.3], [-561.2, -4689.2], [-556, -4683.4], [-550, -4688.4], [-552.5, -4691.2], [-543.3, -4699.4], [-530.2, -4684.6], [-532.7, -4682.4], [-508.7, -4655.4]];
const CAJA = [[-551, -4671], [-524.5, -4645.5], [-513, -4655.5], [-536, -4681]], CUA = [[-829.7, -4758.5], [-804.8, -4767], [-814.6, -4786.6], [-835.8, -4778]];
const PADEL = [[-795.3, -4713, 1], [-783.7, -4713.6, 1], [-772, -4714.5, 1], [-760.8, -4715.6, 1], [-794, -4730.5, 0], [-799, -4747, 1], [-784, -4748, 1]];
const COL = [-609.6, -4946.4];
const PONIENTE = [
  o => { // auditorio: cuerpo bajo de hormigón claro y caja escénica
    const y = 53.9, h = { muro: '#c3beb1', capa: HORMIGON, hf: 5.4, paso: 6, p: 3.4, s: 1.2, h: 2.4, prof: .3, hoja: 1.3, cel: MURO }; cuerpo(o, AUD, y, 5.4, h, { cub: '#b3ab9b', peto: .7 }); cuerpo(o, CAJA, y + 5.4, 4.2, { ...h, ciego: 1 }, { cub: '#aba392', peto: .6, pie: 0 }); maquinas(o, o.m(CAJA), y + 9.6, 3, 6);
    if (!o.lejos) o.ed(y, () => o.frente(o.m(AUD), [-549, -4695.6], q => entrada(q, 0, { w: 9, h: 3.2, vuelo: 3, rot: 'AUDITORIO MUNICIPAL', hl: .55 }))); },
  o => { // cuartel: cubo beige casi ciego, con una caja de ventana saliente hacia la autovía y marquesina blanca de coches
    const y = 54.6, e = { muro: '#d6c5a5', capa: LISO, hf: 4.4, paso: 6.5, p: 4.6, s: 1.2, h: 1.3, prof: .2, hoja: 1, tono: [.6, .64, .68] }; cuerpo(o, CUA, y, 8.8, e, { cub: '#c9b99b', peto: .8 }); placas(o, planta(o.m([[-831, -4767], [-815, -4772], [-817, -4777], [-833, -4771]])), y + 8.8, { ang: -.33, margen: .4 }); if (o.lejos) return;
    o.ed(y, () => { o.frente(o.m(CUA), [-833, -4768], q => { q.con('#eceae4', LISO, () => q.caja(0, 4.7, .35, 6.4, 3, .9, 'k')); q.vano([[-2.9, 5], [2.9, 5], [2.9, 7.4], [-2.9, 7.4]], .82, MURO); }); o.frente(o.m(CUA), [-809.5, -4777], q => entrada(q, 0, { w: 4.5, h: 2.8, vuelo: 1.8, rot: 'POLICÍA LOCAL', hl: .55, colR: '#1f3f78' })); });
    marquesina(o, [-805.5, -4769], [-793.5, -4774], 6.4, y, { alto: 2.8, solar: false, caida: .2, col: '#e8e7e2' }); },
  o => { // pádel: suelo azul y jaula; el vidrio de los fondos no se dibuja, sólo su bastidor y la malla de arriba
    for (const [x, y, v] of PADEL) en(o, x, y, 53.8, (v ? PI / 2 : 0) - .08, q => {
      q.con('#2f58a6', LISO, () => q.caja(0, -.4, 0, 20, .55, 10, 'b')); if (q.lejos) return; q.con('#e6e8e8', LISO, () => { for (const a of [-6.95, 6.95]) q.caja(a, .15, 0, .05, .012, 10, 'b'); q.caja(0, .15, 0, 13.9, .012, .05, 'b'); });
      q.con('#24292d', LISO, () => { for (const s of [-1, 1]) { for (let k = -2; k <= 2; k++) q.caja(s * 10, 0, k * 2.5, .08, 4, .08, 'b'); for (let k = -5; k <= 5; k++) if (k) q.caja(k * 2, 0, s * 5, .08, Math.abs(k) > 3 ? 4 : 3, .08, 'b'); q.caja(s * 10, 3.96, 0, .06, .06, 10, ''); q.caja(0, 2.96, s * 5, 20, .05, .05, ''); } q.caja(0, .1, 0, .05, .82, 10, 'b'); });
      for (const s of [0, PI]) q.en(0, 0, 0, s, () => { q.enrejado(-6, 0, 6, 3, 5, '#4a5257', .25); q.en(10, 0, 0, PI / 2, () => q.enrejado(-5, 3, 5, 4, 0, '#4a5257', .25)); }); }); },
  o => { // centro de salud: una planta en U alrededor de una rotonda acristalada; placas en el ala de poniente
    const c = o.cat('alb_salud'), y = max(c.z0, 56.6); volumen(o, c.p, y, 4.1, { muro: '#ddd2ba', capa: LISO, hf: 4.1, paso: 3.4, p: 1.5, s: 1, h: 1.5, prof: .22, hoja: .9, tono: [.75, .78, .8] }, { cub: '#cfc4ad', peto: .8 }); const [r] = o.m([[-481.7, -4880.7]]);
    o.con('#d3c6ac', LISO, () => o.torno([[4.9, y - 1], [4.9, y + 5.1], [4.4, y + 5.1], [4.4, y + 4.7], [0, y + 4.8]], { x: r[0], z: r[1], seg: o.lejos ? 10 : 24 })); placas(o, planta(o.m([[-494, -4876], [-487, -4875], [-481.5, -4902], [-489.5, -4903.5]])), y + 4.1, { ang: -.16, margen: .7 }); if (o.lejos) return;
    for (let i = 0; i < 9; i++) { const a = -PI + PI * (i + .5) / 9; o.en(r[0] + 4.92 * cos(a), y, r[1] + 4.92 * sin(a), PI / 2 - a, () => o.vano([[-.72, .1], [.72, .1], [.72, 3.4], [-.72, 3.4]], .03, MURO)); } o.ed(y, () => o.frente(c.p, [-490, -4873], q => q.texto('CENTRO DE SALUD', 0, 3.35, .1, .5, { col: '#2f5d86' }))); },
  o => { // pista cubierta del colegio San José: bóveda rebajada de chapa blanca sobre pilares
    en(o, ...COL, 56.54, .143, q => { const L = 31, D = 15.6, n = q.lejos ? 4 : 8, f = t => [D / 2 * (1 - 2 * t), 5.6 + 2 * sin(PI * t)]; q.con('#e9eae7', CHAPA, () => { for (let i = 0; i < n; i++) { const [a, b] = f(i / n), [c, d] = f((i + 1) / n), k = [[-L / 2, b, a], [L / 2, b, a], [L / 2, d, c], [-L / 2, d, c]]; q.cara(k); if (!q.lejos) q.cara(k.map(p => [p[0], p[1] - .12, p[2]]).reverse()); } });
      if (q.lejos) return; q.con('#8f979b', LISO, () => { for (let i = 0; i <= 5; i++) for (const s of [-1, 1]) q.caja(-L / 2 + .3 + (L - .6) * i / 5, 0, s * (D / 2 - .3), .28, 5.6, .28, 'b'); for (const s of [-1, 1]) q.caja(0, 5.4, s * (D / 2 - .3), L, .3, .2, ''); }); }); },
];

// ── ermita del Carmen y piscina municipal ──
const ERMITA = [o => { const y = 77, m = '#e9dfc9'; cuerpo(o, [[176.3, -5376.3], [176.6, -5389.1], [192.1, -5386.7], [191.3, -5375.9]], y, 3.3, { muro: m, capa: LISO, hf: 3.3, paso: 4, p: 2.8, s: 1.3, h: 1.1, prof: .25 }, { cub: '#a8785a', peto: .2 }); aguas(o, 184, -5379.6, 15.4, 9, PI / 2 - .06, y, 5.6, 7.6, m, LISO, '#a9775a'); const [a] = o.m([[184.3, -5387.2]]); o.con(m, LISO, () => o.torno([[3.1, y - 1], [3.1, y + 4.6]], { x: a[0], z: a[1], seg: o.lejos ? 8 : 16 })); o.con('#a9775a', LISO, () => o.torno([[3.4, y + 4.5], [0, y + 6]], { x: a[0], z: a[1], seg: o.lejos ? 8 : 16 }));
  if (!o.lejos) o.ed(y, () => o.linea([188.5, -5371.8], [179.4, -5372.1], q => { q.con(m, LISO, () => { q.extru([[-4.5, 5], [4.5, 5], [0, 7.6]], -.3, .06); q.caja(0, 7.2, -.1, 2.4, 2.4, .5, 'b'); q.tronco(0, 9.6, -.1, 2.4, .5, .3, .3, .7); }); q.hueco({ t: 'a', x: 0, y: 7.7, w: .9, h: 1.5, cel: VEN, marco: .1, prof: -.18 }); q.hueco({ t: 'a', x: 0, y: .05, w: 1.9, h: 3.1, cel: PUE, marco: .22, prof: -.08, cm: '#cdb891' }); q.hueco({ t: 'o', x: 0, y: 4.9, w: 1.1, cel: GOT, marco: .16, prof: -.08, cm: '#cdb891' }); q.cruz(0, 10.2, -.1, 1); })); }];
const PISCINA = [o => { const [b] = o.m([[-413.2, -4319.5]]), y = 50.9; o.con('#5d564e', CHAPA, () => o.torno([[9.4, y + 3.1], [9.4, y + 3.3], [4.5, y + 4.7], [0, y + 5.9]], { x: b[0], z: b[1], seg: o.lejos ? 10 : 24 })); if (o.lejos) return; for (const [p, q] of [[[-488, -4309.5], [-483, -4304]], [[-439, -4307], [-431, -4312.5]]]) marquesina(o, p, q, 4.6, 50.8, { alto: 2.5, solar: false, caida: .25, col: '#70879b' });
  for (const [x, yy] of [[-489, -4327], [-487, -4336], [-452, -4305], [-453, -4333], [-428, -4316], [-427, -4324], [-428, -4332], [-478, -4304]]) en(o, x, yy, 50.8, 0, q => { q.con('#d9d4c4', LISO, () => q.torno([[.04, 0], [.04, 2.2]], { seg: 6 })); q.con('#c9a56a', LISO, () => { q.torno([[1.5, 2.1], [0, 2.75]], { seg: 10, suave: 0 }); q.torno([[0, 2.65], [1.5, 2.08]], { seg: 10, suave: 0 }); }); }); }];

const op = { foco: '#ffe2b8', fuerza: .2, ventanas: 1.1 };
export const ALBERCA = [
  zona('alb_centro', 'Plazas de La Alberca', -40, -4860, 60, CENTRO, op), zona('alb_charco', 'Plaza del Charco', ...FUENTE, 14, CHARCO, op), zona('alb_poniente', 'Auditorio, cuartel y centro de salud de La Alberca', -640, -4800, 200, PONIENTE, op),
  zona('alb_ermita', 'Ermita del Carmen', 184, -5381, 14, ERMITA, op), zona('alb_piscina', 'Piscina municipal de La Alberca', -447, -4328, 50, PISCINA, op),
  ...ALBERCA2, ...ALBERCA3,
];

// ── choques: paredes [ax, ay, bx, by] y postes [x, y, radio] en coordenadas de mapa ──
const giro = (c, r, p) => p.map(([u, v]) => [c[0] + u * cos(r) + v * sin(r), c[1] + u * sin(r) - v * cos(r)]); // (x local, z local) -> mapa
const cierra = P => P.map((a, i) => [...a, ...P[(i + 1) % P.length]]);
const redondo = (c, r, n) => cierra(Array.from({ length: n }, (_, i) => [c[0] + r * cos(i / n * 2 * PI), c[1] + r * sin(i / n * 2 * PI)]));
export const MUROS = [
  ...VERJA.slice(1).map((b, i) => [...VERJA[i], ...b]), ...redondo(FUENTE, 4.7, 12), ...cierra(giro([91.2, -4816.2], .24, [[-1.9, -.85], [1.9, -.85], [1.9, .85], [-1.9, .85]])), [...giro(TOLDO, .34, [[-7.8, 4.2]])[0], ...giro(TOLDO, .34, [[7.8, 4.2]])[0]],
  ...[[85.8, -4985.8, 5], [98.2, -4980.4, 5], [95, -4997.3, 5.4]].flatMap(([x, y, w]) => cierra(giro([x, y], .25, [[-w / 2, -w / 2], [w / 2, -w / 2], [w / 2, w / 2], [-w / 2, w / 2]]))), ...PADEL.flatMap(([x, y, v]) => cierra(giro([x, y], (v ? PI / 2 : 0) - .08, [[-10, -5], [10, -5], [10, 5], [-10, 5]]))),
  ...MUROS2, ...MUROS3,
];
export const POSTES = [
  ...POSTES3,
  ...[-7.8, -3.9, 0, 3.9, 7.8].flatMap(u => giro(TOLDO, .34, [[u, 3.4], [u, -3.4]])), ...[-5.85, -1.95, 1.95, 5.85].flatMap(u => giro(TOLDO, .34, [[u, 1.7], [u, -1.7]]).map(p => [...p, .6])), ...giro([-425, -4919], .2, [[-2.9, -1.2], [2.9, -1.2], [2.9, 1.2], [-2.9, 1.2]]), ...[0, 1, 2, 3, 4, 5].flatMap(i => giro(COL, .143, [[-15.2 + 30.4 * i / 5, 7.5], [-15.2 + 30.4 * i / 5, -7.5]]).map(p => [...p, .2])),
].map(p => [p[0], p[1], p[2] || .08]);
