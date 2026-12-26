// Por dónde pisa cada peatón: rodea farolas, árboles, mesas y a la demás gente, no pega la cara a la pared, se aparta del jugador y no se mete debajo de un coche en marcha.
import { FLEET } from './vehicles.js';

const { hypot, min, max, abs, sin, cos } = Math, cl = (x, a, b) => x < a ? a : x > b ? b : x, CAND = [0, .35, -.35, .7, -.7, 1.05, -1.05, 1.5, -1.5];

export class Andar {
  constructor(T) { this.T = T; this.obs = { walls: [], posts: [], cars: [] }; this.D = []; this.K = []; }
  /** lo que hay delante del peatón, en círculos y cápsulas: [x0, y0, x1, y1, radio, vx, vy] */
  delante(P, ux, uy) {
    const T = this.T, D = this.D; D.length = 0; const x = P.x + ux * 1.3, y = P.y + uy * 1.3, O = T.W.obstacles(x, y, 2.9, P.z, this.obs); for (const q of O.walls) D.push([q[0], q[1], q[2], q[3], .04, 0, 0]); for (const q of O.posts) D.push([q[0], q[1], q[0], q[1], q[2], 0, 0]);
    for (const q of O.cars) { const f = FLEET[T.ptype(q[3], q[5])], a = sin(q[2]), b = cos(q[2]), l = f.length / 2 - f.width / 2; D.push([q[0] - a * l, q[1] - b * l, q[0] + a * l, q[1] + b * l, f.width / 2 + .05, 0, 0]); }
    for (const Q of T.peds) if (Q !== P && Q.jefe !== P && abs(Q.x - x) < 2.6 && abs(Q.y - y) < 2.6) { if (Q.v > .2 && sin(Q.h) * ux + cos(Q.h) * uy > .6 && Q.v >= P.v - .15) continue; /* va por delante a su paso */ D.push([Q.x, Q.y, Q.x, Q.y, .24, sin(Q.h) * Q.v, cos(Q.h) * Q.v]); }
    for (const q of T.quietos.L) if (q.gesto !== 1 && abs(q.x - x) < 2.6 && abs(q.y - y) < 2.6) D.push([q.x, q.y, q.x, q.y, .26, 0, 0]);
    if (P.road || T.mixta(P)) for (const V of T.near) if (V.v < .6 && !V.dead && abs(V.x - x) < 6 && abs(V.y - y) < 6) { const r = V.w / 2, a = V.f.front - r, b = V.f.rear - r; D.push([V.x + V.fx * a, V.y + V.fy * a, V.x - V.fx * b, V.y - V.fy * b, r + .1, 0, 0]); } // coche parado: se le rodea
    const p = T.pl; if (p && !p.fantasma && abs(p.x - x) < 4.5 && abs(p.y - y) < 4.5) { const l = p.coche ? 1.3 : 0; D.push([p.x - p.fx * l, p.y - p.fy * l, p.x + p.fx * l, p.y + p.fy * l, p.coche ? 1.05 : .3, p.fx * p.v, p.fy * p.v]); } return D;
  }
  libre(x, y, t) { let m = 9; this.tras = false; for (const d of this.D) { const dx = d[2] - d[0], dy = d[3] - d[1], X = x - d[0] - d[5] * t, Y = y - d[1] - d[6] * t, u = dx || dy ? cl((X * dx + Y * dy) / (dx * dx + dy * dy), 0, 1) : 0, e = hypot(X - dx * u, Y - dy * u) - d[4]; if (e < m) { m = e; this.tras = d[7] === 1; } } return m - .25; }
  /** unas tres veces por segundo elige a qué lado apartarse. P.ev: metros a su izquierda respecto a su línea */
  sortea(P, dt) {
    if ((P.te = (P.te ?? Math.random() * .3) - dt) <= 0) {
      P.te = .28 + Math.random() * .1; const W = this.T.W, ux = sin(P.h), uy = cos(P.h), ev = P.ev || 0, D = this.delante(P, ux, uy); P.fr = 0; if (!D.length) P.eg = 0; else {
        let b = 1e9, bm = 0; for (const e of CAND) { let m = 9, c = abs(e) * .5 + abs(e - (P.eg || 0)) * .35; for (const a of [.45, 1, 1.7, 2.5]) { const k = min(1, a / 1.3) * (e - ev), X = P.x + ux * a - uy * k, Y = P.y + uy * a + ux * k, l = this.libre(X, Y, a / max(.6, P.v || 1)); if (l < m) m = l; if (!P.road && a > .9 && a < 2 && W.cls(X, Y) === 0) c += 2.5; } c += m < 0 ? 5 - m * 6 : m < .15 ? (.15 - m) * 5 : 0; if (c < b) { b = c; bm = m; P.eg = e; } } P.fr = bm < -.12 ? 1 : 0; }
    }
    P.ev = (P.ev || 0) + cl((P.eg || 0) - (P.ev || 0), -.95 * dt * max(.25, P.v || 0), .95 * dt * max(.25, P.v || 0)); if (P.fr) P.tf = (P.tf || 0) + dt; else P.tf = max(0, (P.tf || 0) - dt);
    return P.fr && P.tf < 2.5; // cortado del todo: espera un poco y, si no, sigue
  }
  /** el acompañante se pone detrás cuando a su lado no cabe */
  hueco(P, J, dt) { if ((P.te = (P.te ?? Math.random() * .3) - dt) <= 0) { P.te = .3; const x = J.x + cos(J.h) * P.lado + sin(J.h) * .5, y = J.y - sin(J.h) * P.lado + cos(J.h) * .5, O = this.T.W.obstacles(x, y, 1.6, P.z, this.obs); this.D.length = 0; for (const q of O.walls) this.D.push([q[0], q[1], q[2], q[3], 0, 0, 0]); for (const q of O.posts) this.D.push([q[0], q[1], q[0], q[1], q[2], 0, 0]); for (const q of O.cars) this.D.push([q[0] - sin(q[2]) * 1.2, q[1] - cos(q[2]) * 1.2, q[0] + sin(q[2]) * 1.2, q[1] + cos(q[2]) * 1.2, .9, 0, 0]); P.fi = this.libre(x, y, 0) < 0 || (!J.road && this.T.W.cls(x, y) === 0) ? 1 : 0; } P.fs = (P.fs || 0) + cl((P.fi || 0) - (P.fs || 0), -1.2 * dt, 1.8 * dt); return P.fs; }
  /** cruzando: ¿se le echa encima o tiene atravesado un coche? Entonces se para; y si el coche ya está encima, lo empuja fuera de la carrocería */
  coche(P) {
    const ux = sin(P.h), uy = cos(P.h); let para = false; for (const V of P.dp > 48 ? this.T.cars : this.T.near) { if (V.dead || abs(V.x - P.x) > 9 || abs(V.y - P.y) > 9) continue; const o = (V.f.front - V.f.rear) / 2, rx = P.x - V.x - V.fx * o, ry = P.y - V.y - V.fy * o, u = rx * V.fx + ry * V.fy, l = rx * V.fy - ry * V.fx, hy = V.f.length / 2 + .2, hx = V.w / 2 + .22;
      if (abs(u) < hy && abs(l) < hx) { const pu = hy - abs(u); if (V.v < 1.5 && pu < .5) { const e = u > 0 ? min(pu, .12) : -min(pu, .12); P.x += V.fx * e; P.y += V.fy * e; continue; } /* rozando el morro o la zaga: por ahí lo rodea */ const g = l >= 0 ? hx - l : -hx - l; P.x += V.fy * g; P.y -= V.fx * g; if (P.cz && V.v < .5) { const e = u > 0 ? .045 : -.045; P.x += V.fx * e; P.y += V.fy * e; } /* parado encima de la cebra: lo rodea */ continue; } const a = .85, U = u + (ux * V.fx + uy * V.fy) * a, L = l + (ux * V.fy - uy * V.fx) * a; if (V.v > .4 ? U > -hy - .3 && U < hy + V.v * .9 && abs(L) < hx + .25 && abs(l) > hx - .1 && abs(L) < abs(l) : !(P.apura > 0) && (P.tc || 0) < 2 && abs(U) < hy && abs(L) < hx) { para = true; if (V.v <= .4) P.tc = (P.tc || 0) + .034; } } if (!para && P.tc > 0) P.tc = max(0, P.tc - .004); return para;
  }
  /** ciclista: elige por qué lado pasa lo que tiene delante y devuelve la velocidad a la que puede ir */
  bici(P, dt) {
    if ((P.te = (P.te ?? Math.random() * .25) - dt) <= 0) {
      P.te = .2 + Math.random() * .08; const T = this.T, W = T.W, ux = sin(P.h), uy = cos(P.h), ev = P.ev || 0, D = this.D, v = P.v, x = P.x + ux * 4, y = P.y + uy * 4; D.length = 0; const O = W.obstacles(x, y, 6, P.z, this.obs); for (const q of O.walls) D.push([q[0], q[1], q[2], q[3], .05, 0, 0]); for (const q of O.posts) D.push([q[0], q[1], q[0], q[1], q[2], 0, 0]);
      for (const q of O.cars) { const f = FLEET[T.ptype(q[3], q[5])], a = sin(q[2]), b = cos(q[2]), l = f.length / 2 - f.width / 2; D.push([q[0] - a * l, q[1] - b * l, q[0] + a * l, q[1] + b * l, f.width / 2, 0, 0]); }
      for (const V of T.near) if (!V.dead && abs(V.x - x) < 11 && abs(V.y - y) < 11 && abs(V.z - P.z) < 2.5) { const r = V.w / 2, a = V.f.front - r, b = V.f.rear - r; D.push([V.x + V.fx * a, V.y + V.fy * a, V.x - V.fx * b, V.y - V.fy * b, r + .1, V.fx * V.v, V.fy * V.v]); }
      for (const Q of T.peds) if (Q.road && abs(Q.x - x) < 6 && abs(Q.y - y) < 6) D.push([Q.x, Q.y, Q.x, Q.y, .3, sin(Q.h) * Q.v, cos(Q.h) * Q.v]); for (const Q of T.bikes) if (Q !== P && abs(Q.x - x) < 6 && abs(Q.y - y) < 6) D.push([Q.x - sin(Q.h) * .5, Q.y - cos(Q.h) * .5, Q.x + sin(Q.h) * .5, Q.y + cos(Q.h) * .5, .3, sin(Q.h) * Q.v, cos(Q.h) * Q.v]); for (const q of T.loose) D.push([q.x - q.fx, q.y - q.fy, q.x + q.fx, q.y + q.fy, .95, 0, 0]);
      const p = T.pl; if (p && !p.fantasma && abs(p.x - x) < 9 && abs(p.y - y) < 9) { const l = p.coche ? 1.25 : .5; D.push([p.x - p.fx * l, p.y - p.fy * l, p.x + p.fx * l, p.y + p.fy * l, p.coche ? 1.3 : .5, p.fx * p.v, p.fy * p.v]); }
      for (const d of D) d[7] = (d[5] || d[6]) && ((d[0] + d[2]) / 2 - P.x) * ux + ((d[1] + d[3]) / 2 - P.y) * uy < 1 ? 1 : 0; // al que viene por detrás no se le frena: sólo no se le corta el paso
      const R = 2.2 + v * 1.1, al = max(1.6, v * .75), base = min(.02, this.libre(P.x, P.y, 0) - .15); let b = 1e9; P.fr = 99; P.bo = 0; for (const e of [0, .45, .9, 1.4, 2, 2.7, -.45, -.9]) { let fr = 99, m = 9; for (let a = .7; a < R; a += .7) { const k = min(1, a / al) * (e - ev), X = P.x + ux * a - uy * k, Y = P.y + uy * a + ux * k, l = this.libre(X, Y, a / max(1, v)) - .12; if (l < base) { if (this.tras && abs(e - ev) < .3) continue; fr = a; break; } if (l < m) m = l; } const c = abs(e) * .45 + abs(e - (P.eg || 0)) * .3 + (fr < 99 ? 7 - 4 * fr / R : 0) + (m < .35 ? (.35 - m) * 2 : 0); if (c < b) { b = c; P.eg = e; P.fr = fr; } }
    }
    const q = .28 * max(.4, P.v) * dt; P.ev = (P.ev || 0) + cl((P.eg || 0) - (P.ev || 0), -q, q); const J = this.T.pl; if (J && !J.fantasma && abs(J.x - P.x) < 4.5 && abs(J.y - P.y) < 4.5) { const rx = J.x - P.x, ry = J.y - P.y, u = rx * sin(P.h) + ry * cos(P.h), l = abs(rx * cos(P.h) - ry * sin(P.h)); if (u > .3 && u < (J.coche ? 4.4 : 3.4) && l < (J.coche ? 1.5 : .9)) return .5; } if (J && !J.fantasma && P.v > 1 && abs(J.x - P.x) < 9 && abs(J.y - P.y) < 9) { const ux = sin(P.h), uy = cos(P.h), rx = J.x - P.x, ry = J.y - P.y; if (rx * ux + ry * uy > .4) for (let t = .25; t < 1.4; t += .25) if (hypot(rx + (J.fx * J.v - ux * P.v) * t, ry + (J.fy * J.v - uy * P.v) * t) < (J.coche ? 2 : 1.05)) return .3; } /* se va a cruzar con él: frena antes */ /* de frente con el jugador: casi se para */ return P.fr > 90 ? 99 : Math.sqrt(3.2 * max(0, P.fr - 1.5));
  }
  /** nadie atraviesa al jugador: se le saca de su sitio */
  jugador(P) {
    const p = this.T.pl; if (!p || p.fantasma) return; const rx = P.x - p.x, ry = P.y - p.y; if (abs(rx) > 3 || abs(ry) > 3 || abs((p.z ?? P.z) - P.z) > 2) return; if (p.coche) { const u = rx * p.fx + ry * p.fy, l = rx * p.fy - ry * p.fx, hy = P.bike ? 2.9 : 2.4, hx = P.bike ? 1.52 : 1.17; if (abs(u) < hy && abs(l) < hx) { const g = l >= 0 ? hx - l : -hx - l; if (P.bike) P.v = min(P.v, 1); if (hy - abs(u) < abs(g)) { const q = u >= 0 ? hy - u : -hy - u; P.x += p.fx * q; P.y += p.fy * q; } else { P.x += p.fy * g; P.y -= p.fx * g; } } } else { const d = hypot(rx, ry), r = P.bike ? .7 : .52; if (d < r) { const k = d > .02 ? (r - d) / d : 0; P.x += rx * k; P.y += ry * k; P.idle = min(P.idle || 0, 1.5); } }
  }
}
