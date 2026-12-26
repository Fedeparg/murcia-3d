// Paseo automático: sigue la ruta por su carril, frena en curvas, semáforos y cedas, y esquiva lo que encuentra.
// No depende de la página: también lo usa tools/ruta.mjs para recorrer las rutas enteras sin navegador.
import { FLEET } from './vehicles.js'; import { Acceso, EJE } from './acceso.js';

const cl = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, ang = a => Math.atan2(Math.sin(a), Math.cos(a));
const pA = [0, 0], pB = [0, 0], S_ = { x: 0, y: 0, z: 0, dx: 0, dy: 1 };

/** punto de la trayectoria P a la distancia s */
const pathAt = (P, s, o) => {
  let i = P.i; while (i < P.n - 2 && P.C[i + 1] < s) i++; while (i > 0 && P.C[i] > s) i--;
  const l = P.C[i + 1] - P.C[i] || 1, t = cl((s - P.C[i]) / l, 0, 1); o[0] = P.X[i] + (P.X[i + 1] - P.X[i]) * t; o[1] = P.Y[i] + (P.Y[i + 1] - P.Y[i]) * t; return o;
};

const pC = {};
export class Pilot {
  constructor({ W, G, traffic, nav, car, bike }) {
    Object.assign(this, { W, G, traffic, nav, car, bike }); this.obs = { walls: [], posts: [], cars: [] }; this.sale = new Acceso(W, G, traffic); this.acc = null; this.paseo = false; this.nuevo = false; this.nada = false; this.sinRuta = ''; this.nr = this.np = 0; this.mal = 0; this.reset();
  }
  /** o: desvío lateral actual · goal: el que se busca · free: metros despejados */
  reset() { this.o = this.goal = 0; this.free = 1e9; this.t = 0; this.ramp = 3; this.jam = 0; this.stuck = 0; this.held = 0; this.sal = 0; this.ss = -99; this.why = ''; this.just = 9; this.cur = 0; this.ws = -99; this.wt = 0; this.tr = null; }

  /** cada décima prueba desvíos laterales sobre la trayectoria y se queda con el más despejado */
  mira(k, v) { return k === 'coche' ? 4.2 + v * .55 : k === 'bici' ? 2.4 + v * .5 : 2; }
  dodge(P, s, v, dt, k, hw, me, rx, ry) {
    const { traffic, W } = this, coche = k === 'coche', ramp = this.ramp = Math.max(coche ? 5 : 2.8, v * (coche ? 1.9 : 1.55)); this.t -= dt;
    if (this.t <= 0) {
      this.t = .1; const cola = k === 'bici' ? this.parados(P, me) : null, R = Math.max(cola && cola.length ? 15 : 0, Math.min(coche ? 42 : 24, 7 + v * (coche ? 2.2 : 1.8))), S = [], D = [], da = R > 26 ? 1.3 : .8;
      for (let a = 0; a <= R; a += da) { pathAt(P, s + a, pA); const x = pA[0], y = pA[1]; pathAt(P, s + a + .5, pA); const dx = pA[0] - x, dy = pA[1] - y, l = Math.hypot(dx, dy) || 1; S.push([a, x, y, -dy / l, dx / l]); }
      // D: [0, segmento] · [1, círculo que se mueve] · [3, rectángulo de coche: con cápsulas las esquinas no contaban]
      const c = S[S.length >> 1], O = W.obstacles(c[1], c[2], R * .5 + 5, me.z ?? me.p.y - .5, this.obs); for (const q of O.walls) D.push([0, q[0], q[1], q[2], q[3]]); for (const q of O.posts) D.push([1, q[0], q[1], q[2], 0, 0]);
      for (const q of O.cars) { const f = FLEET[traffic.ptype(q[3], q[5])], fx = Math.sin(q[2]), fy = Math.cos(q[2]); D.push([3, q[0], q[1], fx, fy, f.length / 2, f.width / 2]); }
      for (const p of traffic.bikes) if (Math.hypot(p.x - me.x, p.y - me.y) < R + 4) D.push([1, p.x, p.y, .42, Math.sin(p.h) * p.v, Math.cos(p.h) * p.v]);
      for (const p of traffic.peds) if ((p.road || k !== 'coche') && Math.hypot(p.x - me.x, p.y - me.y) < R) D.push([1, p.x, p.y, .35, Math.sin(p.h) * p.v, Math.cos(p.h) * p.v]);
      for (const b of traffic.loose) if (Math.hypot(b.x - me.x, b.y - me.y) < R + 4) D.push([3, b.x, b.y, b.fx, b.fy, b.hy, b.hx + .05]);
      // vehículo en doble fila: se rodea por el carril de la izquierda si no viene nadie
      let fila = null; for (const V of traffic.near) if (V.fila && !V.dead && V.dp < R + 9 && (V.x - me.x) * Math.sin(me.heading) + (V.y - me.y) * Math.cos(me.heading) > -4) { const o = (V.f.front - V.f.rear) / 2; D.push([3, V.x + V.fx * o, V.y + V.fy * o, V.fx, V.fy, V.f.length / 2 + .05, V.w / 2 + .15]); fila = V; } this.fila = fila; if (cola) for (const V of cola) { const o = (V.f.front - V.f.rear) / 2; D.push([3, V.x + V.fx * o, V.y + V.fy * o, V.fx, V.fy, V.f.length / 2 + .1, V.w / 2 + .1]); }
      // cada desvío candidato se ensaya entero: el vehículo persigue la trayectoria con su giro real y se mide el hueco de toda la carrocería
      let best = 1e9, just = 9, Q = []; const g0 = this.goal, j0 = this.just, f0 = this.free; const lo = coche ? -.9 : -2.1, hi = cola && cola.length ? (this.o > 1.2 || this.izqB(me, v) ? 3.6 : .6) : fila ? (this.o > 1.4 || !coche || this.izq(P, me, v) ? 4.5 : 1.5) : coche ? 1.5 : 2.4, L = this.mira(k, v), nL = L / da, cx = coche ? Math.min(.24, 11.5 / Math.max(9, v * v) + .02) : k === 'bici' ? Math.min(.42, 5.2 / Math.max(4, v * v)) : 2, rc = coche ? .35 : k === 'bici' ? cl(.75 / Math.max(1, v), .12, .5) : .5, /* la bici tarda en tumbarse */ cir = coche ? [0, 1.35, 2.7] : [.4], ns = S.length;
      const hueco = (x, y, t) => { let m = 9; for (const d of D) { let e; if (d[0] === 1) e = Math.hypot(d[1] + d[4] * t - x, d[2] + d[5] * t - y) - d[3]; else if (d[0] === 3) { const dx = x - d[1], dy = y - d[2], f = Math.abs(dx * d[3] + dy * d[4]) - d[5], l = Math.abs(dx * d[4] - dy * d[3]) - d[6]; e = f > 0 && l > 0 ? Math.hypot(f, l) : Math.max(f, l); } else { const dx = d[3] - d[1], dy = d[4] - d[2], u = cl(((x - d[1]) * dx + (y - d[2]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1); e = Math.hypot(d[1] + dx * u - x, d[2] + dy * u - y) - (d[5] || 0); } if (e < m) m = e; } return m; };
      for (let o = lo; o <= hi + .01; o += .3) {
        let sc = Math.abs(o) * .5 + Math.abs(o - g0) * .25 + (Math.abs(g0) > .5 && o * g0 < -.1 && j0 > .1 && f0 > 1e8 ? .8 : 0) /* elegido un lado, no se anda cambiando */ + (coche && o > .6 ? .5 : 0), fr = 1e9, m0 = 9, mm = 9, x = rx, y = ry, h = me.heading, c = this.cur; const T = [];
        for (let q = 0; q < ns; q++) {
          const a = q * da, t = Math.min(4, a / Math.max(1, v)); let m = 9; const sx = Math.sin(h), sy = Math.cos(h); for (const z of cir) { const e = hueco(x + sx * z, y + sy * z, t); if (e < m) m = e; } if (coche && m < 1.9) for (const l of [-.5, .5]) { const e = hueco(x + sx * 3.05 + sy * l, y + sy * 3.05 - sx * l, t) + .5; if (e < m) m = e; } // las dos esquinas del morro
          if (!q) m0 = m; if (a > .5 && m < mm) mm = m; if (m < Math.min(hw, m0 - .03 + a * .12)) { fr = a; sc += 8 + 10 * (1 - a / R); break; } if (m < hw + .35) sc += (hw + .35 - m) * 1.1;
          const w = Math.min(ns - 1.001, q + nL), i = w | 0, f = w - i, A = S[i], B = S[i + 1], u = Math.min(1, (a + L) / ramp), g = this.o + (o - this.o) * u * u * (3 - 2 * u), tx = A[1] + (B[1] - A[1]) * f + A[3] * g - x, ty = A[2] + (B[2] - A[2]) * f + A[4] * g - y, dd = Math.max(.5, Math.hypot(tx, ty)), cc = cl(2 * Math.sin(ang(Math.atan2(tx, ty) - h)) / dd, -cx, cx); if (q + nL > ns - 1) continue; T.push(x, y, Math.sin(h), Math.cos(h));
          c += cl(cc - c, -rc * da, rc * da); h += c * da; x += Math.sin(h) * da; y += Math.cos(h) * da;
        }
        if (sc < best) { best = sc; this.goal = o; this.free = fr; just = mm - hw; Q = T; }
      }
      this.just = just; this.tr = Q; this.da = da; this.s0 = s;
    }
    this.o += cl(this.goal - this.o, -1, 1) * Math.min(1, dt * Math.max(.8, v) / ramp * 2.4);
  }
  /** en bici: coches parados delante (cola, reparto, alguien que espera) que se pueden adelantar por donde quepa */
  parados(P, me) { const o = []; const hx = Math.sin(me.heading), hy = Math.cos(me.heading); for (const V of this.traffic.near) { if (V.dead || V.fila || V.dp > 24) continue; const u = (V.x - me.x) * hx + (V.y - me.y) * hy, c = V.fx * hx + V.fy * hy; if (V.v > (V.pb ? .9 : .2) || u < -4 || c < .5 || !(V.stuck > 1.2 || V.pb)) { V.pb = 0; continue; } V.pb = 1; o.push(V); } return o; }
  /** ¿puede la bici abrirse a la izquierda? Ni de frente ni por detrás viene nadie */
  izqB(me, v) { const hx = Math.sin(me.heading), hy = Math.cos(me.heading); for (const V of this.traffic.near) { if (V.dead || V.fila || V.v < .5) continue; const dx = V.x - me.x, dy = V.y - me.y, u = dx * hx + dy * hy, l = -dx * hy + dy * hx, c = V.fx * hx + V.fy * hy; if (l < .8 || l > 6) continue; if (c < -.4 ? u > -3 && u < 14 + V.v * 4 : u > -6 - V.v * 2.6 && u < 5) return false; } return true; }
  /** ¿hay carril a la izquierda en mi sentido y está libre? */
  izq(P, me, v) { const { G, traffic: T } = this, h = this.nav.route?.edges[P.Q[P.i]]; if (h === undefined || (h & 1 ? G.lb : G.lf)[h >> 1] < 2 || G.fl[h >> 1] & 2) return false; const hx = Math.sin(me.heading), hy = Math.cos(me.heading); for (const V of T.near) { if (V.dead || V.fila) continue; const dx = V.x - me.x, dy = V.y - me.y, u = dx * hx + dy * hy, l = -dx * hy + dy * hx; if (l > 1.2 && l < 5.4 && u > -8 - Math.max(0, V.v - v) * 3.2 && u < 9) return false; } return true; }
  /** trayectoria con el desvío aplicado, a la distancia a por delante */
  ahead(P, s, a) {
    pathAt(P, s + a, pA); const x = pA[0], y = pA[1]; pathAt(P, s + a + .5, pA); const dx = pA[0] - x, dy = pA[1] - y, l = Math.hypot(dx, dy) || 1, u = Math.min(1, a / this.ramp), q = this.o + (this.goal - this.o) * u;
    pA[0] = x - dy / l * q; pA[1] = y + dx / l * q; pA[2] = dx / l; pA[3] = dy / l; return pA;
  }
  /** por dónde pasará de verdad (según el último ensayo); si no llega, la trayectoria ideal */
  sera(P, s, a) { const T = this.tr, k = Math.round((a + s - this.s0) / this.da) * 4; if (!T || k < 0 || k + 3 >= T.length) return this.ahead(P, s, a); pA[0] = T[k]; pA[1] = T[k + 1]; pA[2] = T[k + 2]; pA[3] = T[k + 3]; return pA; }
  /** hueco libre a la distancia s de la trayectoria: [x, y, rumbo, desvío] o null */
  sitio(P, s, coche, hw, me) {
    pathAt(P, s, pA); const x0 = pA[0], y0 = pA[1]; pathAt(P, s + 1.5, pA); const h = Math.atan2(pA[0] - x0, pA[1] - y0), sx = Math.sin(h), sy = Math.cos(h), T = this.traffic, O = this.W.obstacles(x0, y0, 9, me.z ?? me.p.y - .5, this.obs), cir = coche ? [-1.3, 0, 1.3] : [0];
    for (const o of [0, .4, -.4, .8, -.8, 1.2, 1.6, 2]) {
      const x = x0 - sy * o, y = y0 + sx * o; let ok = true;
      for (const z of cir) { const a = x + sx * z, b = y + sy * z; for (const q of O.walls) { const dx = q[2] - q[0], dy = q[3] - q[1], u = cl(((a - q[0]) * dx + (b - q[1]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1); if (Math.hypot(q[0] + dx * u - a, q[1] + dy * u - b) < hw + .08) ok = false; } for (const q of O.posts) if (Math.hypot(q[0] - a, q[1] - b) < hw + .1 + q[2]) ok = false; if (!ok) break; }
      for (const q of O.cars) if (Math.hypot(q[0] - x, q[1] - y) < (coche ? 2.9 : 2)) ok = false;
      for (const V of T.near) if (!V.dead) { const f = (V.f.front - V.f.rear) / 2, dx = x - V.x - V.fx * f, dy = y - V.y - V.fy * f; if (Math.abs(dx * V.fx + dy * V.fy) < V.f.length / 2 + (coche ? 2.3 : 1.2) && Math.abs(dx * V.fy - dy * V.fx) < V.w / 2 + hw + .2) ok = false; }
      for (const L of [T.bikes, T.peds, T.loose]) for (const p of L) if (Math.hypot(p.x - x, p.y - y) < (coche ? 2.6 : 1.3)) ok = false;
      if (ok) return [x, y, h, o];
    } return null;
  }
  /** coches que van a cruzarse con la trayectoria en los próximos segundos: devuelve la distancia a la que conviene parar */
  yields(P, s, v, hw, fr, me, tm = 3.6) {
    const T = this.traffic, hx = Math.sin(me.heading), hy = Math.cos(me.heading), vv = Math.max(v, 2.5); let hold = 1e9; this.tras = 99;
    for (const V of T.near) {
      if (V.v < .8 || V.dead) continue; const c = V.fx * hx + V.fy * hy, rx = V.x - me.x, ry = V.y - me.y, f = rx * hx + ry * hy; if (f < 1 && c > .7 && f > -50) { /* por detrás y por otro carril, y mi camino se le cruza: se le deja pasar antes de cambiar */ const l = Math.abs(rx * hy - ry * hx); if (l > 1.5 && l < 9) for (let t = .4; t < 3; t += .4) { const q = T.along(V, V.v * t, S_), e = this.sera(P, s, vv * t), dx = e[0] - q.x + q.dy * V.lat, dy = e[1] - q.y - q.dx * V.lat; if (Math.abs(dx * q.dx + dy * q.dy) < 5.5 && Math.abs(dx * q.dy - dy * q.dx) < V.w / 2 + hw + .15) { this.tras = Math.min(this.tras, Math.max(1.2, V.v * .5)); break; } } }
      if (f < -3 && c > .3) continue; /* viene por detrás en mi sentido */
      for (let t = .3; t < tm; t += .3) {
        T.along(V, V.v * t, S_); this.sera(P, s, fr * .5 + vv * t); const d = Math.hypot(S_.x - pA[0], S_.y - pA[1]); if (d > V.w / 2 + hw + 1.6 + V.v * .12) continue;
        const al = S_.dx * pA[2] + S_.dy * pA[3]; if (al > .75 && f > 0) { /* mismo sentido y delante: ya lo trata el seguimiento; si viene de al lado y se junta conmigo, le dejo pasar */ const lx = S_.x - pA[0], ly = S_.y - pA[1]; if (f < 10 + Math.max(0, v - V.v) * 2 && Math.abs(rx * hy - ry * hx) > 1.3 && Math.abs(lx * pA[3] - ly * pA[2]) < V.w / 2 + hw + .1) this.tras = Math.min(this.tras, Math.max(0, V.v - 1.3)); break; }
        if (al < -.8 && Math.abs((S_.x - pA[0]) * pA[3] - (S_.y - pA[1]) * pA[2]) > V.w / 2 + hw + .15) break; /* de frente por su carril */
        const a = vv * t - V.w / 2 - 1.9; hold = Math.min(hold, a); break;
      }
    }
    return hold;
  }
  /** calles estrechas: aparta la trayectoria de las fachadas y tapias (o la centra, si no hay sitio a los dos lados) unos 25–60 m antes de llegar */
  centra(P, k, me) {
    const n = P.n, m = k === 'coche' ? 1.2 : .7; if (!P.ap) { P.ap = new Float32Array(n); P.ox = Float64Array.from(P.X); P.oy = Float64Array.from(P.Y); P.jr = P.jf = Math.max(1, P.i); P.zp = me.z ?? me.p.y - .5; } if (P.jr < P.i) { P.jr = P.jf = P.i + 1; P.zp = me.z ?? me.p.y - .5; }
    for (let q = 0; q < 4 && P.jr < n - 1 && P.C[P.jr] < P.s + 60; q++, P.jr++) {
      const i = P.jr, ex_ = P.ox[i + 1] - P.ox[i - 1], ey_ = P.oy[i + 1] - P.oy[i - 1], l = Math.hypot(ex_, ey_) || 1, ux = ex_ / l, uy = ey_ / l, z = P.zp = this.W.ground(P.ox[i], P.oy[i], P.zp + .5).h, O = this.W.obstacles(P.ox[i], P.oy[i], 5, z, this.obs); let a = 3, b = 3;
      for (const [j, u] of [[i - 1, .5], [i - 1, .75], [i, 0], [i, .25], [i, .5]]) { // los puntos van cada 3 m: también se mira entre medias
        const x = P.ox[j] + (P.ox[j + 1] - P.ox[j]) * u, y = P.oy[j] + (P.oy[j + 1] - P.oy[j]) * u; for (const q of O.posts) { const rx = q[0] - x, ry = q[1] - y, w = ux * ry - uy * rx; if (Math.abs(rx * ux + ry * uy) > .6) continue; const d = Math.max(.1, Math.abs(w) - q[2]); if (w > 0) a = Math.min(a, d); else b = Math.min(b, d); }
        for (const w of O.walls) { const ex = w[2] - w[0], ey = w[3] - w[1], t = cl(((x - w[0]) * ex + (y - w[1]) * ey) / (ex * ex + ey * ey || 1e-9), 0, 1), rx = w[0] + ex * t - x, ry = w[1] + ey * t - y, d = Math.hypot(rx, ry); /* izquierda > 0 */ if (Math.abs(rx * ux + ry * uy) > d * .75 && d > .4) continue; if (ux * ry - uy * rx > 0) a = Math.min(a, d); else b = Math.min(b, d); }
      }
      P.ap[i] = a + b < 2 * m ? (a - b) / 2 : b < m ? m - b : a < m ? a - m : 0;
    }
    for (; P.jf < P.jr && (P.C[P.jf] < P.C[P.jr] - 9 || P.jr >= n - 1); P.jf++) { const i = P.jf; if (P.C[i] < P.s + 3) continue; let mx = 0, mn = 0; for (let j = i; j > 0 && P.C[i] - P.C[j] < 9; j--) { const v = P.ap[j] * (1 - ((P.C[i] - P.C[j]) / 9) ** 2); mx = Math.max(mx, v); mn = Math.min(mn, v); } for (let j = i; j < P.jr && P.C[j] - P.C[i] < 9; j++) { const v = P.ap[j] * (1 - ((P.C[j] - P.C[i]) / 9) ** 2); mx = Math.max(mx, v); mn = Math.min(mn, v); } const v = P.ap[i] ? P.ap[i] : mx + mn; if (!v) continue; const dx = P.ox[i + 1] - P.ox[i - 1], dy = P.oy[i + 1] - P.oy[i - 1], l = Math.hypot(dx, dy) || 1; P.X[i] = P.ox[i] - dy / l * v; P.Y[i] = P.oy[i] + dx / l * v; }
  }
  // ---- arrancar desde cualquier sitio ----
  /** destino al azar para pasear: una calle a 1,5–4 km a la que se pueda llegar */
  azar(me, k) {
    const { G, nav } = this; for (let q = 0; q < 60; q++) { const a = Math.random() * 6.283, d = (k === 'pie' ? 500 : 1500) + Math.random() * (k === 'pie' ? 700 : 2500), n = G.nearest(me.x + Math.sin(a) * d, me.y + Math.cos(a) * d, i => G.cost(2 * i, k) < 1e9 && G.enRed(i, k) && G.cls[i] < 13 && !G.priv[i], 120); if (n && nav.to(me.x, me.y, n.x, n.y, k, me.heading, '')) { this.paseo = true; return true; } } return false;
  }
  /** toma el mando: recalcula desde aquí y, sin destino, sale a pasear. Devuelve false si no hay por dónde */
  arranca(me, k) {
    const { nav } = this; this.acc = this.P = null; this.nada = false; this.sinRuta = ''; this.nuevo = true; this.anc = null; this.nr = this.np = this.mal = this.wt = this.nrs = 0; this.ws = this.ms = -99;
    if (nav.dest && !this.paseo) { const [x, y] = nav.dest; if (nav.to(me.x, me.y, x, y, k, me.heading, nav.name)) return true; } if (this.azar(me, k)) return true; this.sinRuta = 'lejos'; return false;
  }
  /** plan de maniobra hasta la trayectoria (o hasta la calle alcanzable más cercana, rehaciendo la ruta). s: a partir de qué punto */
  planea(me, k, s, sigue) { // sigue: sin cambiar de ruta (rodear lo que corta el paso)
    if (++this.np > 16) return false; // nunca en bucle
    if (Math.abs(me.speed || 0) < .5) { const q = this.sale.suelta(me, k); if (q) me.place(q[0], q[1], me.heading, (me.z ?? me.p.y - .5) + .3); } // enganchado en algo: se le aparta lo justo
    const { nav } = this; let P = nav.pt || (nav.pt = nav.path()); P.E = nav.route.edges; const r = this.sale.plan(me, k, P, s, sigue ? null : (x, y) => { const d = nav.dest; if (!d || !nav.to(x, y, d[0], d[1], k, undefined, nav.name)) return null; P = nav.pt = nav.path(); P.E = nav.route.edges; return P; }); if (!r) return false;
    const A = r.p, C = [0]; for (let i = 1; i < A.length; i++) C.push(C[i - 1] + Math.hypot(A[i][0] - A[i - 1][0], A[i][1] - A[i - 1][1])); this.reset(); this.P = r.P; r.P.i = Math.max(0, r.i - 2); r.P.s = r.P.C[r.P.i]; this.acc = A.length < 3 ? null : { p: A, C, i: 0, n: A.length, fin: r.i, P: r.P, fijos: new Set([...this.traffic.near.filter(q => q.v < .3), ...this.traffic.loose.filter(q => Math.hypot(q.vx || 0, q.vy || 0) < .3)]), pos: new Map(this.traffic.near.filter(q => q.v < .3).map(q => [q, [q.x, q.y]])), ho: k === 'coche' ? A.map(a => Math.min(...[-.35, .6, 1.5, 2.55].map(o => this.sale.hueco(a[0] + Math.sin(a[2]) * o, a[1] + Math.cos(a[2]) * o))) - .98) : k === 'bici' ? A.map(a => Math.min(...[-.3, .4, 1.1].map(o => this.sale.hueco(a[0] + Math.sin(a[2]) * o, a[1] + Math.cos(a[2]) * o))) - .45) : null, blk: 0, par: 0, cede: 0, meta: sigue ? s : 0 }; return true;
  }
  frena(inp, v) { inp.steer = inp.thr = inp.mx = inp.my = inp.rev = 0; inp.hand = inp.sprint = false; inp.brk = v > .3 ? .7 : 0; this.why = 'maniobra'; }
  /** sigue la maniobra, marcha atrás incluida */
  maniobra(dt, me, k, inp) {
    const A = this.acc, p = A.p, { traffic: T, car, bike } = this, coche = k === 'coche', bici = k === 'bici', v = me.speed || 0, b = EJE[k], x = me.x - Math.sin(me.heading) * b, y = me.y - Math.cos(me.heading) * b, tramo = i => { const s = p[Math.min(A.n - 1, i + 1)][3]; let f = Math.min(A.n - 1, i + 1); while (f < A.n - 1 && p[f + 1][3] === s) f++; return f; }; this.why = 'maniobra';
    if (bici && !A.gir) { const e = ang(p[0][2] - me.heading); if (Math.abs(e) > .12) { this.frena(inp, Math.abs(v)); if (Math.abs(v) < .3) { me.h += cl(e, -1.9 * dt, 1.9 * dt); me.x = x + Math.sin(me.h) * b; me.y = y + Math.cos(me.h) * b; } return true; } A.gir = true; } // pie a tierra: gira la bici en el sitio
    let fin = tramo(A.i), bi = A.i, bd = 1e9; for (let i = A.i; i <= Math.min(fin, A.i + 14); i++) { const d = Math.hypot(p[i][0] - x, p[i][1] - y); if (d < bd) { bd = d; bi = i; } } A.i = bi;
    if (A.C[fin] - A.C[A.i] < (fin >= A.n - 1 ? .7 : .3)) { if (fin >= A.n - 1) { A.P.i = A.fin; A.P.s = A.P.C[A.fin]; this.acc = null; this.reset(); this.nav.off = 0; return true; } if (Math.abs(v) < .3) { A.i = fin; fin = tramo(fin); } }
    if (bd > (coche ? 1.6 : 1.3)) return this.otra(me, k, inp, v);
    const sg = p[Math.min(A.n - 1, A.i + 1)][3] || 1, Ld = coche ? 2.3 : bici ? 1.5 : .8; let t = A.i; while (t < fin && A.C[t] - A.C[A.i] < Ld) t++; let tx = p[t][0], ty = p[t][1]; const cor = Ld - (A.C[t] - A.C[A.i]); if (cor > .05) { tx += Math.sin(p[t][2]) * cor * sg; ty += Math.cos(p[t][2]) * cor * sg; }
    const dx = tx - x, dy = ty - y, d = Math.max(.4, Math.hypot(dx, dy)), e = ang(Math.atan2(dx, dy) - me.heading - (sg < 0 ? Math.PI : 0)), cur = 2 * Math.sin(e) / d;
    let vm = sg < 0 ? (coche ? 1.8 : .9) : coche ? 4.6 : bici ? 4 : 1.6; if (fin < A.n - 1) vm = Math.min(vm, Math.sqrt(1.6 * Math.max(0, A.C[fin] - A.C[A.i])) + .3); if (k !== 'pie') for (let i = A.i + 1; i < Math.min(fin, A.i + 24); i++) { const kk = Math.abs(ang(p[i + 1][2] - p[i - 1][2])) / Math.max(.2, A.C[i + 1] - A.C[i - 1]); if (kk > .05) vm = Math.min(vm, Math.sqrt(1.5 / kk + 1.2 * (A.C[i] - A.C[A.i]))); }
    if (A.ho) for (let i = A.i; i < Math.min(fin, A.i + 7); i++) if (A.ho[i] < .3) vm = Math.min(vm, (coche ? 1.1 : .75) + Math.max(0, A.ho[i]) * 4); if (bici && bd > .16) vm = Math.min(vm, .8); // por lo justo, a paso de persona
    // gente y coches en medio: espera; si es para rato, busca otra salida
    const hw = coche ? 1.05 : .5, z = me.z ?? me.p.y - .5, lados = sg > 0 ? (coche ? [1.3, 2.9] : bici ? [.9] : [.4]) : (coche ? [-.7] : [-.2]); let tope = false, cede = false;
    for (let i = A.i; i <= fin && A.C[i] - A.C[A.i] < 1.6 + Math.abs(v) * 1.3 && !tope; i++) for (const o of lados) {
      const a = p[i][0] + Math.sin(p[i][2]) * o, c = p[i][1] + Math.cos(p[i][2]) * o; for (const q of T.near) if (!q.dead && Math.abs(q.z - z) < 2.5 && !(q.v < .3 && A.fijos.has(q) && Math.hypot(q.x - A.pos.get(q)[0], q.y - A.pos.get(q)[1]) < .25) /* con los parados ya contaba el plan, si no se han movido */) { const rx = a - q.x, ry = c - q.y, l = rx * q.fx + ry * q.fy, w = Math.abs(rx * q.fy - ry * q.fx); if (w < q.w / 2 + hw && l < q.f.front + hw && l > -q.f.rear - hw) tope = true; }
      for (const S of [T.peds, T.bikes, T.loose]) for (const q of S) if (Math.abs(q.x - a) < 3 && Math.abs(q.y - c) < 3 && Math.abs((q.z ?? z) - z) < 2.5 && Math.hypot(q.x - a, q.y - c) < hw + (S === T.loose ? 1.2 : .4) && !(S === T.loose && A.fijos.has(q))) tope = true;
    }
    if (!tope && k !== 'pie' && Math.abs(v) > .25 && this.roza(me, coche, v, .85)) tope = true;
    if (A.cede < 7) for (const q of T.near) { if (q.v < 1 || q.dead || Math.abs(q.z - z) > 2.5) continue; for (let s = .5; s < 3; s += .5) { T.along(q, q.v * s, S_); let i = A.i; const L = A.C[A.i] + s * Math.max(1.2, Math.min(vm, 2.5)); while (i < fin && A.C[i] < L) i++; const o = coche && sg > 0 ? 1.3 : 0, a = p[i][0] + Math.sin(p[i][2]) * o, c = p[i][1] + Math.cos(p[i][2]) * o; if (Math.hypot(S_.x - a, S_.y - c) < q.w / 2 + (coche ? 2.6 : 1.5)) { if (Math.hypot(q.x - me.x, q.y - me.y) > 4 && Math.hypot(a - me.x, c - me.y) > .8) cede = true; break; } } if (cede) break; }
    if (cede) A.cede += dt; else if (A.cede >= 7) { A.cede += dt; if (A.cede > 12) A.cede = 0; } this.tq = tope ? 'tope' : cede ? 'cede' : ''; if (tope || cede) vm = 0; A.blk = tope ? A.blk + dt : Math.max(0, A.blk - dt); const real = Math.hypot(me.x - (A.lx ?? me.x), me.y - (A.ly ?? me.y)) / dt; A.lx = me.x; A.ly = me.y; /* a pie, contra un muro la velocidad nominal no baja: se mira lo que avanza de verdad */ A.par = (k === 'pie' ? real < .3 : Math.abs(v) < .12) && vm > .5 ? A.par + dt : 0; if (A.blk > 5 || A.par > 3) return this.otra(me, k, inp, v);
    Object.assign(this, { vm, stop: 1e9, lead: 1e9, bd, free: 1e9 }); inp.hand = inp.sprint = false; inp.rev = inp.thr = inp.brk = 0; const va = Math.abs(v), dv = vm - va, quieto = vm < .1, contra = v * sg < -.25;
    if (coche) {
      inp.steer = cl(Math.atan(cur * sg * car.L) / Math.min(.6, Math.atan(car.L * 11.5 / Math.max(9, v * v)) + .02), -1, 1); inp.analog = true; A.flojo = va < .8 && dv > .8 && !quieto ? Math.min(3, (A.flojo || 0) + dt) : Math.max(0, (A.flojo || 0) - dt); /* cuesta arriba, más gas */ const gas = cl(dv * .45 + .16, 0, .6 + .4 * cl(A.flojo - .4, 0, 1)), fre = va > .7 ? cl(-dv * .4, 0, 1) : 0;
      if (quieto || contra) { if (va > .5) { if (v > 0) inp.brk = .7; else inp.thr = .7; } else if (quieto) inp.hand = true; else if (sg > 0) inp.thr = .3; else inp.brk = .3; } else if (sg > 0) { if (car.gear < 0) inp.thr = .3; else if (dv > 0) inp.thr = gas; else inp.brk = fre; } else if (car.gear > 0) inp.brk = .4; else if (dv > 0) inp.brk = gas; else inp.thr = fre;
    } else if (bici) { const lean = Math.atan(cur * v * v / 9.81), hi = cl((v - 1.8) / 2.2, 0, 1); inp.steer = cl(sg < 0 ? Math.atan(-cur * bike.L) / .72 : lerp(Math.atan(cur * bike.L) / .72, lean / Math.min(.6, .10 + v * .085), hi), -1, 1); if (contra && sg > 0) inp.thr = .5; else if (quieto || contra) inp.brk = .8; else if (sg < 0) inp.rev = 1; else if (dv > 0) inp.thr = cl(dv * .6 + .15, 0, 1); else inp.brk = cl(-dv * .4, 0, 1); }
    else { inp.look = me.heading + e * Math.min(1, dt * 7); inp.mx = 0; inp.my = quieto ? 0 : Math.abs(e) > 1.2 ? .1 : Math.min(1, vm / 1.7); }
    return true;
  }
  /** si sigo con este giro, ¿toco en t segundos algún coche o ciclista que ahora no toco? */
  roza(me, coche, v, t) {
    const cir = coche ? [-1.25, 0, 1.25] : [-.45, .45], r = coche ? 1.05 : .32, h = me.heading, w = this.lh === undefined ? 0 : ang(h - this.lh), h1 = h + cl(w * 15, -.9, .9) * t, d = v * t, z = me.z ?? me.p.y - .5;
    for (const V of this.traffic.near) { if (V.dead || Math.abs(V.x - me.x) > 9 || Math.abs(V.y - me.y) > 9 || Math.abs(V.z - z) > 2.5) continue; const o = (V.f.front - V.f.rear) / 2, D = (x, y) => { const dx = x - V.x - V.fx * o, dy = y - V.y - V.fy * o; return Math.hypot(Math.max(0, Math.abs(dx * V.fx + dy * V.fy) - V.f.length / 2), Math.max(0, Math.abs(dx * V.fy - dy * V.fx) - V.w / 2)); }; for (const c of cir) { const a = D(me.x + Math.sin(h) * c, me.y + Math.cos(h) * c), b = D(me.x + Math.sin(h1) * (c + d) - V.fx * V.v * t, me.y + Math.cos(h1) * (c + d) - V.fy * V.v * t); if (b < r && b < a - .04) return true; }
      if (V.v > .8 && v > 1 && V.path) for (const T of [.4, .8, 1.2, 1.7, 2.2]) { // por su recorrido, ¿se me cruza? Sólo si parándome lo evito
        const q = this.traffic.along(V, V.v * T + o, pC), m = (c, e) => { const dx = me.x + Math.sin(h) * (c + e) - q.x + q.dy * V.lat, dy = me.y + Math.cos(h) * (c + e) - q.y - q.dx * V.lat; return Math.hypot(Math.max(0, Math.abs(dx * q.dx + dy * q.dy) - V.f.length / 2), Math.max(0, Math.abs(dx * q.dy - dy * q.dx) - V.w / 2)); }, pr = Math.min(v * T, v * v / 15 + .3);
        if (Math.abs(Math.sin(h) * q.dy - Math.cos(h) * q.dx) > .35 && cir.some(c => m(c, v * T) < r + .1) && !cir.some(c => m(c, pr) < r)) return true;
      } }
    if (coche) for (const V of this.traffic.loose) { if (Math.abs(V.x - me.x) > 6 || Math.abs(V.y - me.y) > 6 || Math.abs(V.z - z) > 2.5) continue; const D = (x, y) => { const dx = x - V.x, dy = y - V.y; return Math.hypot(Math.max(0, Math.abs(dx * V.fx + dy * V.fy) - V.hy), Math.max(0, Math.abs(dx * V.fy - dy * V.fx) - V.hx)); }; for (const c of cir) { const a = D(me.x + Math.sin(h) * c, me.y + Math.cos(h) * c), b = D(me.x + Math.sin(h1) * (c + d), me.y + Math.cos(h1) * (c + d)); if (b < r && b < a - .04) return true; } }
    for (const p of this.traffic.bikes) if (Math.abs(p.x - me.x) < 8 && Math.abs(p.y - me.y) < 8) for (const c of cir) { const a = Math.hypot(p.x - me.x - Math.sin(h) * c, p.y - me.y - Math.cos(h) * c), b = Math.hypot(p.x - me.x - Math.sin(h1) * (c + d), p.y - me.y - Math.cos(h1) * (c + d)); if (b < r + .45 && b < a - .04) return true; if (p.v > 1.5) for (const T of [.35, .7, 1.1]) { const x = p.x + Math.sin(p.h) * p.v * T - me.x, y = p.y + Math.cos(p.h) * p.v * T - me.y, e = c + Math.max(v, 1) * T; if (x * Math.sin(h) + y * Math.cos(h) > 0 && Math.abs(Math.sin(p.h - h)) > .4 && Math.hypot(x - Math.sin(h) * e, y - Math.cos(h) * e) < r + .5) return true; } /* y el que se me cruza */ } return false;
  }
  /** último recurso: unos metros por delante sobre su trayectoria, nunca encima de nadie ni pegado a un muro; si no hay sitio, a esperar */
  salta(P, s, coche, hw, me) {
    this.o = this.goal = 0; this.sal = s - this.ss < 12 ? this.sal + 4 : 3; this.ss = s; this.stuck = 0;
    let ok = null; for (let i = 0; i < 7 && !(ok = this.sitio(P, s + this.sal, coche, hw, me)); i++) this.sal += 2.5; if (!ok) { this.sal = 3; return; } me.place(ok[0], ok[1], ok[2], (me.z ?? me.p.y - .5) + 1.2); this.o = this.goal = ok[3]; this.t = 0; this.tr = null; this.anc = null; this.saltos = (this.saltos || 0) + 1; this.onJump && this.onJump();
  }
  /** la maniobra se ha torcido: otra desde aquí; a la sexta, se da por imposible */
  otra(me, k, inp, v) { this.sale.evita = this.acc && this.acc.par > 3 ? this.acc.p[Math.min(this.acc.n - 1, this.acc.i + 1)][3] : 0; /* si ha topado, que pruebe primero al revés */ const meta = this.acc?.meta; this.acc = null; this.frena(inp, v); if (meta) { /* rodeando algo: un intento más y, si no, salto */ if (++this.nr < 3 && this.planea(me, k, meta, true)) return true; this.nr = 0; this.qt = 99; return true; } if (++this.nr > 5 || !this.planea(me, k, this.nav.pt?.s || 0)) this.imposible(this.sale.por || 'no cabe'); this.sale.evita = 0; return true; }
  imposible(m) { this.acc = null; this.nada = true; this.sinRuta = m; }
  /** escribe los mandos en inp. Devuelve false si se ha perdido la trayectoria */
  step(dt, me, k, inp) {
    const { G, traffic, nav, car, bike } = this, coche = k === 'coche', bici = k === 'bici', v = Math.max(0, me.speed || 0), P = nav.pt || (nav.pt = nav.path()), hx = Math.sin(me.heading), hy = Math.cos(me.heading), rb = coche ? 1.27 : bici ? .5 : 0, rx = me.x - hx * rb, ry = me.y - hy * rb;
    if (me.fall > 0) { this.frena(inp, 0); inp.thr = 1; return true; } const hAnt = this.lh1; this.lh = hAnt; this.lh1 = me.heading;
    // un minuto peleándose con lo mismo sin alejarse 25 m (algo cruzado en la calzada): se acabaron las maniobras, salta
    if (!this.anc || Math.hypot(me.x - this.anc[0], me.y - this.anc[1]) > 25) { this.anc = [me.x, me.y]; this.qt = 0; } else if (/^(obst|mani)/.test(this.why)) this.qt += dt; const forz = this.qt > 60; if (forz) { this.acc = null; this.mal = 0; this.nuevo = false; this.qt = 45; }
    if (this.acc) { if (this.acc.P === P) return this.maniobra(dt, me, k, inp); this.acc = null; this.nuevo = true; }
    if (P !== this.P) { this.P = P; this.reset(); }
    // al tomar el mando a mitad de viaje, o si se ha perdido el hilo, se busca el sitio en toda la trayectoria (cerca y a la altura del viaje que toca)
    if (Math.hypot(P.X[P.i] - rx, P.Y[P.i] - ry) > 12) { const s0 = nav.s * P.C[P.n - 1] / Math.max(1, nav.route.len); let b = 1e9, m = P.i; for (let i = 0; i < P.n - 1; i++) { const d = Math.hypot(P.X[i] - rx, P.Y[i] - ry) + Math.max(0, Math.abs(P.C[i] - s0) - 40) * .05; if (d < b) { b = d; m = i; } } if (Math.abs(m - P.i) > 5) { P.i = m; P.s = P.C[m]; this.reset(); } }
    let bd = 1e9, bi = P.i, bs = P.s; for (let i = Math.max(0, P.i - 5); i < Math.min(P.n - 1, P.i + 40); i++) { const dx = P.X[i + 1] - P.X[i], dy = P.Y[i + 1] - P.Y[i], L2 = dx * dx + dy * dy, t = cl(((rx - P.X[i]) * dx + (ry - P.Y[i]) * dy) / L2, 0, 1), d = Math.hypot(P.X[i] + dx * t - rx, P.Y[i] + dy * t - ry) + Math.abs(i - P.i) * .03; if (d < bd) { bd = d; bi = i; bs = P.C[i] + t * Math.sqrt(L2); } }
    P.i = bi; P.s = bs; if (k !== 'pie') this.centra(P, k, me);
    if (forz) { this.ss = -99; this.salta(P, bs, coche, coche ? 1.02 : bici ? .5 : .3, me); return true; }
    { // fuera de la trayectoria, o mirando a donde no es: primero, una maniobra para entrar en ella
      let j = bi; while (j < P.n - 2 && P.C[j] < bs + (coche ? 4 : 2)) j++; const a = Math.max(0, j - 1), de = Math.abs(ang(Math.atan2(P.X[j] - P.X[a], P.Y[j] - P.Y[a]) - me.heading)), fuera = bd > (coche ? 2.4 : bici ? 2 : 3), malo = fuera || (k !== 'pie' && de > (coche ? .9 : 1.2)); this.mal = malo ? this.mal + dt : 0;
      if (malo && (this.nuevo || (this.mal > 1.2 && v < 2.5) || bd > 14)) { if (v > 1.5) { this.frena(inp, v); return true; } this.nuevo = false; this.mal = 0; if (this.planea(me, k, bs)) { this.frena(inp, v); return true; } if (bd > 3.5 || de > 1.7) { this.imposible(this.sale.por); return true; } } if (!malo) { this.nuevo = false; if (bs > (this.nrs ?? 0) + 40) { this.nr = this.np = 0; this.nrs = bs; } }
    }
    const hw = coche ? 1.02 : bici ? .5 : .3; this.dodge(P, bs, v, dt, k, hw, me, rx, ry);
    // persecución pura hacia un punto adelantado
    const L = this.mira(k, v); this.ahead(P, bs, L); const dx = pA[0] - rx, dy = pA[1] - ry, d = Math.max(.5, Math.hypot(dx, dy)), e = ang(Math.atan2(dx, dy) - me.heading), cur = this.cur = 2 * Math.sin(e) / d;
    // velocidad: límite, curvas y semáforos
    const E = nav.route.edges, lim = G.sp[E[P.Q[bi]] >> 1]; let vm = coche ? Math.max(20, lim) / 3.6 * .94 : bici ? 7.4 : 1.7, stop = 1e9; const lk = coche ? 12 + v * v / 4.2 : 5 + v * v / 3.4, al = coche ? 2.3 : 2.1; this.why = '';
    for (let i = bi; i < P.n && P.C[i] < bs + lk; i++) {
      const a = Math.max(0, P.C[i] - bs - rb), vc = Math.max(coche ? 3 : 2.4, Math.sqrt(al / Math.max(P.K[i], .002))); vm = Math.min(vm, Math.sqrt(vc * vc + 2 * 1.7 * a));
      if (stop > 1e8 && i > bi && P.Q[i] !== P.Q[i - 1] && !(G.altos && G.altos[E[P.Q[i - 1]]] > 110)) { const h = E[P.Q[i - 1]], st = traffic.lights.state(h, traffic.t), g = h >> 1, tr = (h & 1 ? G.ta[g] : G.tb[g]) / 10, ra = G.altos ? G.altos[h] / 5 : 0, ds = ra ? P.C[i] - ra - .3 - bs - (coche ? 3.4 : 1.4) : P.C[i] - tr * .5 - bs - rb * 2 - (coche ? 2.6 : 1); if ((st === 0 || (st === 1 && ds > v * v / 6)) && ds > -1.5) stop = ds; }
    }
    // semáforos a media manzana: la raya queda lejos del final de la calle, así que se miran aparte
    if (stop > 1e8 && G.altos) for (let i = bi + 1; i < P.n && P.C[i] < bs + lk + 260; i++) if (P.Q[i] !== P.Q[i - 1]) { const h = E[P.Q[i - 1]], a = G.altos[h]; if (a <= 110) continue; const ds = P.C[i] - a / 5 - .3 - bs - (coche ? 3.4 : 1.4), st = traffic.lights.state(h, traffic.t); if (ds < lk && ds > -1.5 && (st === 0 || (st === 1 && ds > v * v / 6))) { stop = ds; break; } }
    // lo que haya delante sobre la trayectoria
    // (se avanza por donde va a pasar y se mide el hueco de toda la carrocería, no sólo del morro: así también cuenta el coche al que se le roza la aleta al salir de un aparcamiento)
    let lead = 1e9, lv = 0; this.lV = null; const fr = coche ? 3.4 : 1.4, cir = coche ? [0, 1.35, 2.42] : bici ? [-.1, .95] : [0], hr = coche ? .98 : hw, paso = this.da || .8, L_ = this.L_ || (this.L_ = []); L_.length = 0; const zz = me.z ?? me.p.y - .5, lim2 = lk + 9;
    for (const V of traffic.cars) if (V.dp < lim2 && Math.abs(V.z - zz) < 3) { const o = (V.f.front - V.f.rear) / 2; L_.push([0, V.x + V.fx * o, V.y + V.fy * o, V.fx, V.fy, V.f.length / 2, V.w / 2, Math.max(0, V.v * (V.fx * hx + V.fy * hy)), 'coche', V, 9]); }
    for (const S of [traffic.peds, traffic.bikes]) for (const p of S) if ((p.road || p.bike) && Math.abs(p.x - me.x) < lim2 && Math.abs(p.y - me.y) < lim2 && Math.abs(p.z - zz) < 3) L_.push([1, p.x, p.y, 0, 0, p.bike ? .55 : .35, 0, Math.max(0, p.v * Math.cos(p.h - me.heading)), p.bike ? 'ciclista' : 'peatón', null, 9]);
    for (const B of traffic.loose) if (Math.hypot(B.vx || 0, B.vy || 0) > .4 && Math.abs(B.x - me.x) < lim2 && Math.abs(B.y - me.y) < lim2) L_.push([0, B.x, B.y, B.fx, B.fy, B.hy, B.hx, Math.max(0, (B.vx || 0) * hx + (B.vy || 0) * hy), 'suelto', null, 9]);
    if (L_.length) for (let a = 0; a < lk + 2 && lead > 1e8; a += paso) { this.sera(P, bs, a); const x = pA[0], y = pA[1], ux = pA[2], uy = pA[3]; for (const q of L_) { if (Math.abs(q[1] - x) > 11 || Math.abs(q[2] - y) > 11) continue; let m = 9; for (const z of cir) { const dx = x + ux * z - q[1], dy = y + uy * z - q[2]; let e; if (q[0]) e = Math.hypot(dx, dy) - q[5]; else { const f = Math.abs(dx * q[3] + dy * q[4]) - q[5], l = Math.abs(dx * q[4] - dy * q[3]) - q[6]; e = f > 0 || l > 0 ? Math.hypot(Math.max(0, f), Math.max(0, l)) : Math.max(f, l); } if (e < m) m = e; } if (a === 0) q[10] = m; const t = Math.min(hr, q[10] - .02); /* lo que ya se está rozando sólo cuenta si se acerca más */ if (m < t) { const d = Math.max(0, a - Math.min(paso, Math.max(0, t - m) + .1)); if (d < lead) { lead = d; lv = q[7]; this.why = q[8]; this.lV = q[9]; } } } }
    for (const T of traffic.trams) for (let a = fr; a < lk + 5; a += 1.3) { if (Math.abs(T.x - me.x) > 90 || Math.abs(T.y - me.y) > 90) break; this.sera(P, bs, a); if (T.ends.some(z => Math.hypot(z[0] - pA[0], z[1] - pA[1]) < 5)) { if (a - fr - 3 < lead) { lead = Math.max(0, a - fr - 3); lv = 0; this.why = 'tranvía'; } break; } }
    if (this.free < 1e8 && this.free - fr < lead) { lead = Math.max(0, this.free - fr); lv = 0; this.why = 'obstáculo'; }
    if (this.just < .3) vm = Math.min(vm, (coche ? 2.2 : 2.4) + Math.max(0, this.just) * (coche ? 13 : 11)); // pasa justo: despacio
    // cruces: cede a quien vaya a pasar antes; tras 8 s esperando se asoma despacio
    const hold = this.yields(P, bs, v, hw, fr, me, this.held < 8 ? 3.6 : 1.8); if (hold > -1 && hold < v * v / 5 + 4) { stop = Math.min(stop, Math.max(0, hold)); this.held += dt; this.why ||= 'ceda'; } else if (this.held >= 8) { this.held += dt; if (this.held > 14) this.held = 0; } else this.held = Math.max(0, this.held - dt * .5);
    vm = Math.min(vm, this.tras);
    const left = P.C[P.n - 1] - bs, hol = bici && this.why === 'coche' && lv < 1 ? 2.1 : bici && this.why === 'ciclista' && lv > .5 ? 1.2 + v * .3 : 1.2, cola = bici && this.why === 'ciclista' && lv > .5; // la bici deja sitio para poder salir por un lado
    vm = Math.min(vm, stop < 1e8 ? Math.sqrt(4 * Math.max(0, stop - .2)) : 99, lead < 1e8 ? Math.sqrt(Math.max(0, lv * lv + 4.4 * Math.max(0, lead - hol))) * (lead < hol ? 0 : 1) + (cola && lead < hol ? lv * cl(lead / hol, 0, 1) : 0) : 99, Math.sqrt(3.2 * Math.max(0, left - 4)) + .7);
    if (Math.hypot(me.x - (this.jx ?? 1e9), me.y - (this.jy ?? 1e9)) > 1) { this.jx = me.x; this.jy = me.y; this.jam = 0; } /* cuenta lo que lleva sin moverse del sitio, aunque se asome un poco */ this.jam = v < .4 ? (lead < 1e8 ? this.jam + dt : Math.max(0, this.jam - dt * .3)) : this.jam; if (this.jam > 45 && lead > .6) vm = Math.max(vm, 2.2); /* él espera a que me quite yo, y yo a que se quite él */ const mutuo = this.jam > (bici ? 4 : 9) && this.why === 'coche' && this.lV && this.lV.v < .2 && (this.lV.tj > traffic.t - .5 || (/^obst/.test(this.lV.why || '') && this.lV.qo?.ref === traffic.pl)); const calma = this.fila && this.jam < 40; /* detrás de una doble fila se espera a que haya hueco */ this.stuck = calma ? 0 : mutuo || (this.jam > (this.lV && !this.lV.dead && this.lV.stuck < 20 && Math.hypot(this.lV.x - me.x, this.lV.y - me.y) < 9 ? 25 : 7) /* si lo que estorba es un coche en cola, ya se moverá */ && this.why === 'obstáculo') ? 9 : v < .3 && vm > 1.5 ? this.stuck + dt : 0; Object.assign(this, { vm, stop, lead, lv, bd });
    // sin avanzar nada en 50 s (y sin semáforo): también se da por atascado
    if (Math.abs(P.s - this.ws) > 4 || (stop < 1e8 && this.wt < 40 && this.why !== 'ceda')) { if (Math.abs(P.s - this.ws) > 4) { this.ws = P.s; this.wt = 0; } } else this.wt += dt; if (this.wt > (this.fila ? 75 : 50)) { this.wt = 0; this.stuck = 9; this.sal = 9; this.ss = P.s; }
    // atascado: primero intenta salir maniobrando; sólo si acaba de probarlo aquí mismo, o no cabe, da el salto
    if (this.stuck > 5 && !(this.mP === P && P.s - this.ms < 12)) { this.ms = P.s; this.mP = P; this.stuck = 0; if (this.planea(me, k, bs + (this.why === 'obstáculo' ? Math.max(3, Math.min(this.free, 20) + 2.5) : 3), true) /* a la trayectoria, pero ya pasado lo que estorba */) { this.onMan && this.onMan(); this.frena(inp, v); return true; } this.stuck = 9; }
    if (this.stuck > 5) { this.salta(P, P.s, coche, hw, me); return true; } // atascado de verdad
    if (coche && v > 1.5 && bd > .22 && this.just < .5 && bd > this.just * .55) vm = this.vm = Math.min(vm, 2.6); // se ha abierto de la línea con poco sitio: despacio hasta volver a ella
    const urg = k !== 'pie' && v > .5 && ((bici && v > 3 && this.just < .1) || Math.min(lead, this.free - fr) < v * .45 || this.roza(me, coche, v, .4)); if (urg) { vm = this.vm = Math.min(vm, lv * .6); this.why ||= 'roce'; } // frenazo: lo tiene ya encima
    const dv = vm - v; inp.hand = false; inp.sprint = false; inp.rev = 0;
    if (coche) { inp.steer = cl(Math.atan(cur * car.L) / Math.min(.6, Math.atan(car.L * 11.5 / Math.max(9, v * v)) + .02), -1, 1); inp.analog = true; inp.thr = dv > 0 ? cl(dv * .4 + .12, 0, .75) : 0; inp.brk = urg && dv < -.15 ? 1 : dv < -.4 ? cl(-dv * .28, 0, 1) : vm < .3 ? .4 : 0; if (car.gear < 0) { inp.brk = 0; inp.thr = Math.max(inp.thr, .2); } if (vm < .3 && Math.abs(v) < .35) { inp.thr = inp.brk = 0; inp.hand = true; } /* parado, quieto: con el pedal del freno acabaría yendo hacia atrás */ }
    else if (bici) { const lean = Math.atan(cur * v * v / 9.81), hi = cl((v - 1.8) / 2.2, 0, 1); inp.steer = cl(lerp(Math.atan(cur * bike.L) / .72, lean / Math.min(.6, .10 + v * .085), hi), -1, 1); inp.thr = dv > 0 ? cl(dv * .6 + .1, 0, 1) : 0; inp.brk = urg && dv < -.15 ? 1 : dv < -.3 ? cl(-dv * .35, 0, 1) : vm < .3 ? .6 : 0; }
    else { inp.look = me.heading + e * Math.min(1, dt * 4); inp.mx = 0; inp.my = Math.min(1, vm / 1.7); }
    return true;
  }
}
