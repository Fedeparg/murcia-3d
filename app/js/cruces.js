// Peatones de los pasos de cebra con semáforo: grupos que esperan en el bordillo mientras pasan los coches, cruzan cuando se les pone verde y, al llegar
// al otro lado, siguen su camino como un peatón cualquiera. Los pasos vienen en cada tesela (t.paso): x, y, cota, rumbo de la calle y ancho, de 5 en 5.
const { sin, cos, hypot } = Math, azar = (x, y) => { const s = sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };

export class Cruces {
  /** T: tráfico; crea(e) → peatón recién hecho sobre la arista e */
  constructor(T, crea) { this.T = T; this.crea = crea; this.t = 0; this.L = []; this.n = -1; this.x = this.y = 1e9; }
  busca(x, y, R) { // pasos con semáforo a menos de R, sólo cuando ha cambiado algo
    const W = this.T.W; let n = 0; for (const t of W.tiles.values()) if (t.ready) n++; if (n === this.n && hypot(x - this.x, y - this.y) < 25) return; this.n = n; this.x = x; this.y = y; this.L = [];
    for (const t of W.tiles.values()) { const P = t.ready && t.paso; if (!P) continue; for (let i = 0; i < P.length; i += 5) { const X = P[i], Y = P[i + 1]; if (hypot(X - x, Y - y) > R) continue; const a = P[i + 3], w = P[i + 4], ux = -sin(a), uy = cos(a); if (w < 4 || w > 24) continue; const h = (P.luz ||= {})[i] ??= this.luz(t, X, Y, ux, uy, w); if (h >= 0) this.L.push({ X, Y, z: P[i + 2], ux, uy, w, h, k: X * 7 + Y }); } }
  }
  /** el foco de peatones que hay junto al paso ya dice qué semáforo de coches lo regula; si no tiene (no cabía), el de coches más cercano que pasa de través */
  luz(t, x, y, ux, uy, w) { const F = t.sem || []; let b = w / 2 + 4.5, h = -1; for (let i = 0; i < F.length; i += 6) if (F[i + 4] === 2) { const d = hypot(F[i] - x, F[i + 1] - y); if (d < b && this.T.lights.m.has(F[i + 5])) { b = d; h = F[i + 5]; } } return h >= 0 ? h : this.T.lights.cruce(x, y, ux, uy); }
  /** ve(x,y): si se puede aparecer ahí sin que se note; g: gente que hay a esta hora (0..1,5) */
  update(dt, x, y, g, todo, ve) {
    const T = this.T; if (!todo && (this.t -= dt) > 0) return; this.t = .6; this.busca(x, y, 150);
    for (const c of this.L) {
      const quiero = Math.min(5, Math.round((1.2 + azar(c.X, c.Y) * 3.4) * g)), hay = T.peds.reduce((s, P) => s + (P.cz && P.cz.k === c.k ? 1 : 0), 0); if (hay >= quiero || T.lights.state(c.h, T.t) === 0) continue;
      const e = T.G.nearest(c.X, c.Y, i => T.walk(i), 40); if (!e) continue; const s = Math.random() < .5 ? 1 : -1, l = (Math.random() - .5) * 3.2, r = c.w / 2 + .45 + Math.random() * .9, fx = c.uy, fy = -c.ux, px = c.X + c.ux * s * r + fx * l, py = c.Y + c.uy * s * r + fy * l;
      if (T.W.cls(px, py) === 0 || T.peds.some(P => hypot(P.x - px, P.y - py) < .6) || (!todo && !ve(px, py))) continue;
      const P = this.crea(e.i, px, py); P.x = px; P.y = py; P.h = Math.atan2(-c.ux * s, -c.uy * s) + (Math.random() - .5) * .7; P.z = T.W.ground(px, py, c.z + .8).h; P.wait = 1; P.lz = [c.h]; P.cz = { k: c.k, h: c.h, w: c.w, x: c.X - c.ux * s * (c.w / 2 + .9) + fx * l * .9, y: c.Y - c.uy * s * (c.w / 2 + .9) + fy * l * .9, d: .4 + Math.random() * 1.6, va: 0 }; T.peds.push(P);
    }
  }
  /** un paso de simulación de quien espera o cruza; al terminar lo engancha a la calle más cercana */
  paso(P, dt) {
    const T = this.T, c = P.cz, dx = c.x - P.x, dy = c.y - P.y, l = hypot(dx, dy), th = Math.atan2(dx, dy);
    if (!c.va) { P.v = 0; P.wait += dt; P.road = false; if (T.lights.state(c.h, T.t) === 0 && T.lights.state(c.h, T.t + c.w / P.vt + 2) === 0) { c.d -= dt; if (c.d < 0) c.va = 1; } return; }
    P.wait = 0; P.road = T.W.cls(P.x, P.y) === 0; P.v += Math.min(2.5 * dt, P.vt * 1.1 - P.v); const da = Math.atan2(sin(th - P.h), cos(th - P.h)); P.h += da * Math.min(1, dt * 6); P.x += sin(P.h) * P.v * dt; P.y += cos(P.h) * P.v * dt; if (l > .45) return;
    const G = T.G, n = G.nearest(P.x, P.y, i => T.walk(i), 40); P.cz = null; P.lz = 0; P.road = false; if (!n) { P.idle = 60; return; } P.e = n.i; P.d = n.d; P.dir = Math.random() < .5 ? 0 : 1; const q = G.pointAt(n.i, n.d); P.rel = ((P.x - q[0]) * -q[3] + (P.y - q[1]) * q[2] >= 0 ? 1 : -1) * (P.dir ? 1 : -1);
  }
}
