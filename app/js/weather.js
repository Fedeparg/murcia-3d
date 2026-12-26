// Tiempo real de Murcia. Fuente principal: Open-Meteo (pública, gratuita y sin clave). Se consulta la ciudad, nunca la posición de nadie.
// Si la página no puede salir a internet se prueban los puentes que ofrezca el anfitrión y, si no, queda el tiempo manual, siempre rotulado como tal.
const API = 'https://api.open-meteo.com/v1/forecast?latitude=37.98&longitude=-1.13&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=visibility&forecast_hours=1&timezone=Europe%2FMadrid';
export const MANUAL = {
  despejado: { name: 'Despejado', cloud: .08, rain: 0, wind: 7, dir: 120, gust: 14, temp: 24, hum: 45, vis: 40000 },
  nubes: { name: 'Nubes y claros', cloud: .5, rain: 0, wind: 14, dir: 90, gust: 26, temp: 20, hum: 58, vis: 30000 },
  cubierto: { name: 'Cubierto', cloud: .95, rain: 0, wind: 12, dir: 60, gust: 24, temp: 16, hum: 72, vis: 16000 },
  lluvia: { name: 'Lluvia', cloud: 1, rain: 3, wind: 20, dir: 70, gust: 38, temp: 13, hum: 92, vis: 7000 },
  tormenta: { name: 'Gota fría', cloud: 1, rain: 14, wind: 34, dir: 80, gust: 62, temp: 15, hum: 97, vis: 2600 },
  niebla: { name: 'Niebla', cloud: .85, rain: 0, wind: 2, dir: 0, gust: 5, temp: 7, hum: 99, vis: 220 },
  viento: { name: 'Lebeche fuerte', cloud: .2, rain: 0, wind: 42, dir: 220, gust: 70, temp: 27, hum: 24, vis: 25000 },
  calima: { name: 'Calima', cloud: .3, rain: 0, wind: 16, dir: 170, gust: 28, temp: 33, hum: 18, vis: 1900, dust: 1 },
};
const TXT = [[0, 'Despejado'], [1, 'Casi despejado'], [2, 'Nubes y claros'], [3, 'Cubierto'], [45, 'Niebla'], [48, 'Niebla'], [51, 'Llovizna'], [57, 'Llovizna'], [61, 'Lluvia débil'], [63, 'Lluvia'], [67, 'Lluvia fuerte'], [71, 'Nieve'], [77, 'Nieve'], [80, 'Chubascos'], [82, 'Chubascos fuertes'], [95, 'Tormenta'], [99, 'Tormenta']];
export const codeText = c => { let r = 'Despejado'; for (const [k, t] of TXT) if (c >= k) r = t; return r; };
const num = (v, a, b, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
/** valida y normaliza cualquier lectura externa antes de usarla */
export function normal(o, src) {
  if (!o || typeof o !== 'object') return null; const temp = num(o.temp, -15, 50, NaN); if (!Number.isFinite(temp)) return null; const code = num(o.code, 0, 99, 0), rain = num(o.rain, 0, 80, 0);
  return { name: codeText(code), code, temp, hum: num(o.hum, 0, 100, 60), cloud: num(o.cloud, 0, 100, 20) / 100, rain: rain || (code >= 80 ? 2 : code >= 61 && code < 70 ? 1 : code >= 51 && code < 60 ? .3 : 0), wind: num(o.wind, 0, 160, 5), dir: num(o.dir, 0, 360, 90), gust: num(o.gust, 0, 200, 10), vis: num(o.vis, 50, 60000, code === 45 || code === 48 ? 400 : 25000), dust: num(o.dust, 0, 1, 0), time: typeof o.time === 'string' ? o.time.slice(0, 40) : '', source: src, real: true };
}
export class Weather {
  constructor() { this.now = { ...MANUAL.despejado, source: 'manual' }; this.c = { cloud: .08, rain: 0, wx: 0, wz: 0, vis: 40000, wet: 0, gust: 0, calima: 0, rayo: 0 }; this.t = 0; this.tr = 3; this.rl = []; this.real = null; }
  /** intenta Open-Meteo directamente; devuelve la lectura o null */
  async direct() { const c = new AbortController(), k = setTimeout(() => c.abort(), 9000); try { const r = await fetch(API, { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) return null; const j = await r.json(), u = j.current || {}; return normal({ temp: u.temperature_2m, hum: u.relative_humidity_2m, rain: u.precipitation * 4, code: u.weather_code, cloud: u.cloud_cover, wind: u.wind_speed_10m, dir: u.wind_direction_10m, gust: u.wind_gusts_10m, vis: j.hourly && j.hourly.visibility && j.hourly.visibility[0], time: u.time }, 'Open-Meteo'); } catch { return null; } finally { clearTimeout(k); } }
  set(o) { this.now = o; }
  manual(k) { this.now = { ...MANUAL[k], source: 'manual', key: k }; }
  /** transición suave y rachas; deja el resultado en this.c */
  update(dt, snap) {
    this.t += dt; const n = this.now, c = this.c, k = snap ? 1 : 1 - Math.exp(-dt / 6), t = this.t; c.cloud += (n.cloud - c.cloud) * k; c.rain += (Math.min(1, Math.pow(n.rain / 10, .55)) * (n.rain > 0 ? 1 : 0) - c.rain) * k; c.vis += (n.vis - c.vis) * k; c.calima += ((n.dust ?? 0) - c.calima) * k; const wt = n.rain > .1 ? Math.min(1, .55 + n.rain * .12) : n.hum > 96 ? .15 : 0; c.wet += (wt - c.wet) * (snap ? 1 : 1 - Math.exp(-dt / (wt > c.wet ? 14 : 90)));
    const r = Math.sin(t * .31) * .5 + Math.sin(t * .83 + 1.7) * .3 + Math.sin(t * 2.1 + .4) * .2, g = Math.max(0, r) * Math.max(0, n.gust - n.wind) * .8, v = (n.wind * (.85 + .15 * r) + g) / 3.6 * .55, a = (n.dir + 180) * Math.PI / 180; /* a 1–2 m de altura el viento es bastante menor que a 10 m */ c.wx = Math.sin(a) * v; c.wz = -Math.cos(a) * v; c.v = v;
    // relámpagos: ráfagas de 2 a 4 destellos cada 6–20 s mientras dure la tormenta. c.trueno avisa (una vez) con la distancia en km
    c.trueno = 0; if (n.rain >= 8 || n.code >= 95) { this.tr -= dt; if (this.tr <= 0) { this.tr = 6 + Math.random() * 14; const f = .35 + Math.random() * .65; let q = 0; this.rl = Array.from({ length: 2 + Math.random() * 3 | 0 }, () => [q += .04 + Math.random() * .14, f * (.5 + Math.random() * .5)]); this.r0 = t; c.trueno = .6 + (1 - f) * 7; } } else this.rl.length = 0;
    let z = 0; for (const [q, f] of this.rl) { const a = t - this.r0 - q; if (a >= 0) z += f * Math.exp(-a * 16); } c.rayo = Math.min(1, z); return c;
  }
}
