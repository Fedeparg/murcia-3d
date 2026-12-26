// Gente quieta en el mobiliario de street.js: bancos (2), marquesinas (5), mesas de terraza (21 y 22) y andenes del tranvía (rótulos de tipo 9). Se decide por la posición (siempre la misma gente en el mismo sitio)
// y se recalcula sólo cuando el jugador se ha movido o han cambiado las teselas.
import { GESTO } from './people.js';

const { PI, sin, cos, hypot, abs } = Math, azar = (x, y, k) => { const s = sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const ADULTOS = [0, 1, 2, 3, 4, 5, 6, 7, 11, 14, 10, 6];

export class Quietos {
  constructor(W) { this.W = W; this.x = this.y = 1e9; this.n = -1; this.L = []; }
  /** p: probabilidad de ocupación (hora, lluvia y opción de tráfico) */
  update(x, y, R = 120) {
    let n = 0; for (const t of this.W.tiles.values()) if (t.ready) n++; if (n === this.n && hypot(x - this.x, y - this.y) < 14) return;
    this.n = n; this.x = x; this.y = y; const L = this.L = [], M = [];
    for (const t of this.W.tiles.values()) { if (!t.ready) continue; const x0 = -5000 + t.tx * 250, y0 = -7500 + t.ty * 250; if (hypot(Math.max(x0 - x, 0, x - x0 - 250), Math.max(y0 - y, 0, y - y0 - 250)) > R) continue;
      const O = t.objs || []; for (let i = 0; i < O.length; i += 6) { const ty = O[i + 4]; if ((ty !== 2 && ty !== 5 && ty !== 21 && ty !== 22) || hypot(O[i] - x, O[i + 1] - y) > R) continue; ty === 2 ? this.banco(O, i, L) : ty === 5 ? this.parada(O, i, L) : (this.mesa(O, i, L), M.push([O[i], O[i + 1], O[i + 2]])); }
      const N = t.pan || []; for (let i = 0; i < N.length; i += 6) if (N[i + 4] === 9 && hypot(N[i] - x, N[i + 1] - y) < R) this.anden(N, i, L);
    }
    this.camareros(M, L);
  }
  /** algunos veladores tienen a alguien sirviendo, que va y viene a otro cercano sin pisar los demás */
  camareros(M, L) {
    for (const m of M) { const r = azar(m[0], m[1], 8); if (r > .3) continue; let v = null, b = 1e9; for (const o of M) { const dx = o[0] - m[0], dy = o[1] - m[1], d = hypot(dx, dy); if (d < 4 || d > 15 || abs(o[2] - m[2]) > .3 || d > b) continue; const ux = dx / d, uy = dy / d, A = [m[0] - uy * 1.35, m[1] + ux * 1.35], W = this.W.obstacles(m[0] + dx / 2, m[1] + dy / 2, d / 2 + 2, m[2], { walls: [], posts: [], cars: [] }); /* camina a 1,35 m de la línea de mesas */
        const lejos = (x, y, q) => { const t = Math.max(0, Math.min(d, (x - A[0]) * ux + (y - A[1]) * uy)); return hypot(A[0] + ux * t - x, A[1] + uy * t - y) > q; }; if (M.every(q => lejos(q[0], q[1], 1.2)) && W.posts.every(q => lejos(q[0], q[1], q[2] + .35)) && W.walls.every(q => lejos(q[0], q[1], .5) && lejos(q[2], q[3], .5) && lejos((q[0] + q[2]) / 2, (q[1] + q[3]) / 2, .5))) { b = d; v = [A[0], A[1], ux, uy, d]; } }
      if (v) L.push({ x: v[0], y: v[1], z: m[2], h: 0, gesto: GESTO.andar, seed: (r * 1e6) | 0, va: [0, 11, 14, 5][(r * 13) | 0] || 0, p: r * 1.6, via: v, mesa: 1, fase: r * 900 }); }
  }
  /** cuánta gente hay sentada en las terrazas según la hora */
  terraza(h) { return h < 7 ? (h < 1.5 ? .4 : 0) : h < 9.5 ? .4 : h < 12.5 ? .65 : h < 16 ? 1.15 : h < 19.5 ? .65 : 1.15; }
  /** pone a alguien en coordenadas del objeto: u a lo largo, d hacia delante; mira hacia +d girado g */
  pon(L, x, y, h, a, u, d, g, gesto, k, p) { const X = x + cos(a) * d - sin(a) * u, Y = y + sin(a) * d + cos(a) * u, s = (azar(X, Y, 3) * 1e6) | 0; L.push({ x: X, y: Y, z: h, h: PI / 2 - a + g, gesto, seed: s, va: ADULTOS[(azar(X, Y, 5) * ADULTOS.length) | 0], p }); }
  banco(O, i, L) { const x = O[i], y = O[i + 1], h = O[i + 2], a = O[i + 3], r = azar(x, y, 1); if (r > .5) return; this.pon(L, x, y, h, a, r < .3 ? .42 : -.35, .0, 0, GESTO.sentado, 0, r * 2); if (r < .22) this.pon(L, x, y, h, a, -.30, .0, .12, GESTO.sentado, 1, r * 2); }
  parada(O, i, L) { const x = O[i], y = O[i + 1], h = O[i + 2], a = O[i + 3], c = a, f = (u, d, g, ge, k, q) => { if (azar(x, y, k) < q) this.pon(L, x, y, h, c, u, d, g, ge, k, azar(x, y, k + 20)); }; f(.7, -.2, 0, GESTO.sentado, 1, .6); f(-.1, -.2, 0, GESTO.sentado, 2, .45); f(1.45, .45, -.5, GESTO.movil, 3, .5); f(-1.5, .7, .4, GESTO.andar, 4, .55); f(-2.7, .3, .9, GESTO.bolsa, 5, .4); }
  /** andén de 34 m: dos marquesinas con banco doble en l = ±7 y gente de pie repartida, siempre mirando a su vía */
  anden(N, i, L) {
    const x = N[i], y = N[i + 1], h = N[i + 2] + .3, a = N[i + 3], w = N[i + 5] / 40, en = (l, e, d, g, ge, k, p) => { const u = -e * l; this.pon(L, x, y, h, a + e * PI / 2, u, d, g, ge, k, p); };
    let k = 0; for (const l of [-7, 7]) for (const e of [-1, 1]) for (const m of [-.75, 0, .75]) { k++; const r = azar(x + k, y, 31); if (r < .42) en(l + m, e, .3, 0, GESTO.sentado, k, r * 2.2); }
    for (let j = 0; j < 10; j++) { const r = azar(x + j, y, 41); if (r > .62) continue; const l = -14.5 + j * 3.1 + 1.2 * azar(x, y + j, 42), e = azar(x + j, y, 43) < .5 ? -1 : 1, m = azar(x, y + j, 44); en(l, e, Math.max(.45, w - .75) - .3 * m, (m - .5) * 1.4, m < .3 ? GESTO.movil : m < .42 ? GESTO.bolsa : GESTO.andar, j, r * 1.5); }
  }
  mesa(O, i, L) { // cuatro sillas a 68 cm del centro, encaradas a la mesa
    const x = O[i], y = O[i + 1], h = O[i + 2], a = O[i + 3], r = azar(x, y, 1), n = r < .28 ? 0 : r < .62 ? 2 : r < .84 ? 3 : 4, i0 = (azar(x, y, 4) * 4) | 0;
    for (let s = 0; s < n; s++) { const k = ((n === 2 ? s * (azar(x, y, 6) < .5 ? 1 : 2) : s) + i0) % 4, b = a - (k * PI / 2 + .12 * (k % 2)) + PI; this.pon(L, x, y, h, b, 0, -.67, 0, GESTO.sentado, s, azar(x, y, 11)); L[L.length - 1].mesa = 1; }
  }
  /** vis(x,y,m) → distancia o -1; p: ocupación 0..1; lluvia 0..1 */
  draw(K, vis, p, lluvia, hora = 13, T = 0) {
    const ter = p * this.terraza(hora);
    for (const q of this.L) { if (q.p > (q.mesa ? ter : p) || (lluvia > .15 && q.gesto === GESTO.sentado && q.p > .25 * p)) continue; const d = vis(q.x, q.y, 4); if (d >= 0 && q.via) { /* ida, un rato en la mesa y vuelta */ const [ax, ay, ux, uy, D] = q.via, a = D / 1.15, c = 2 * a + 14, t = (T + q.fase) % c, v = t < a || (t > a + 7 && t < 2 * a + 7) ? 1.15 : 0, s = t < a ? t * 1.15 : t < a + 7 ? D : t < 2 * a + 7 ? D - (t - a - 7) * 1.15 : 0, H = Math.atan2(ux, uy), e = t < a ? 0 : t < a + 7 ? PI / 2 : t < 2 * a + 7 ? PI : PI / 2; q.x = ax + ux * s; q.y = ay + uy * s; q.h = H + e; K.add(q.va, q.seed, q.x, q.z, -q.y, q.h, v ? s * 4.3 : 0, v, d > 26, 0); } else if (d >= 0) K.add(q.va, q.seed, q.x, q.z, -q.y, q.h, 0, 0, d > 26, q.gesto); }
  }
}
