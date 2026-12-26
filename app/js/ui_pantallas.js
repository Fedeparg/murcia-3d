// Pantallas que van dentro del mundo: cuentakilómetros del manillar, navegador del coche y cuadro de instrumentos.
const F = 'Signika, sans-serif', nf = (v, d = 0) => v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
export const DIA = { fondo: '#dfe5e0', agua: '#5d9bad', via: ['#7f8b85', '#7f8b85', '#8a9690', '#98a39d', '#a7b1ab', '#a7b1ab', '#a7b1ab', '#c0c9c3', '#c0c9c3', '#b9c3bc', '#cbd3cd', '#3f8a72', '#cbd3cd', '#cbd3cd', '#cbd3cd'], an: [6, 6, 5.5, 5, 4, 3.4, 3.2, 1.6, 1.6, 2.4, 1.2, 1.7, .8, .8, .8], ruta: '#13181a', yo: '#1f5f4b', filo: '#dfe5e0', txt: '#13181a', txt2: '#3d4744' };
export const NOCHE = { ...DIA, fondo: '#98a19d', agua: '#3f7385', via: ['#4f5a56', '#4f5a56', '#58635f', '#626d69', '#6c7773', '#6c7773', '#6c7773', '#818b87', '#818b87', '#7a8481', '#8a9490', '#1f5c49', '#8a9490', '#8a9490', '#8a9490'], ruta: '#0b0e0f', yo: '#0f4234', filo: '#98a19d', txt: '#0b0e0f', txt2: '#1a201f' };
/** navegador del coche de noche: fondo oscuro para no deslumbrar */
export const NAVN = { ...DIA, fondo: '#12181a', agua: '#234a58', via: ['#66736e', '#66736e', '#5f6b67', '#56625e', '#4a5551', '#4a5551', '#4a5551', '#333d3a', '#333d3a', '#3b4542', '#2b3432', '#27614f', '#2b3432', '#2b3432', '#2b3432'], ruta: '#dfe5e0', yo: '#6fc2a4', filo: '#12181a', txt: '#dfe5e0', txt2: '#aab5af' };
const T = (g, t, x, y, px, peso = 600, al = 'left') => { g.font = `${peso} ${px}px ${F}`; g.textAlign = al; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); return g.measureText(t).width; };

/** manillar, 512×256: velocidad, reserva para esprintar, potencia, marcha y pendiente; a la derecha, hora y lo que queda. Si los datos ya salen en un recuadro (o.fuera), sólo el plano */
export function manillar(c, o, plano) {
  const g = c.getContext('2d'), w = c.width, h = c.height; g.setTransform(1, 0, 0, 1, 0, 0); if (o.fuera) { plano(g, w, h, o.noche ? NAVN : DIA); return; } g.fillStyle = o.noche ? '#8b9880' : '#b3beac'; g.fillRect(0, 0, w, h); g.fillStyle = '#12160f';
  const v = T(g, String(Math.round(o.v)), 16, 150, 178); T(g, 'km/h', 16 + v + 10, 150, 38, 400); T(g, o.hora, w - 18, 62, 58, 600, 'right'); if (o.queda) T(g, o.queda, w - 18, 124, 58, 600, 'right');
  g.fillRect(16, 172, (w - 32) * Math.max(0, Math.min(1, o.res)), 11); g.globalAlpha = .28; g.fillRect(16, 172, w - 32, 11); g.globalAlpha = 1; T(g, o.d1, 16, 240, 54); T(g, o.d2, w * .56, 240, 54, 600, 'center'); T(g, o.d3, w - 18, 240, 54, 600, 'right');
}
/** navegador, 512×320: plano con la ruta y una franja con lo que falta, la hora y la temperatura */
export function navegador(c, o, plano) {
  const g = c.getContext('2d'), w = c.width, h = c.height, C = o.noche ? NAVN : DIA, b = 78; g.setTransform(1, 0, 0, 1, 0, 0); plano(g, w, h - b, C); g.fillStyle = o.noche ? '#2b3633' : '#13181a'; g.fillRect(0, h - b, w, b); g.fillStyle = o.noche ? '#dfe5e0' : '#eef2ee';
  T(g, o.queda || 'Sin destino', 20, h - 23, 46); T(g, `${o.hora}   ${o.temp}°`, w - 20, h - 24, 40, 400, 'right');
}
const senal = (g, x, y, r, n, noche) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#b8121e'; g.fill(); g.beginPath(); g.arc(x, y, r * .76, 0, 7); g.fillStyle = noche ? '#c4cac5' : '#f3f3ef'; g.fill(); g.fillStyle = '#111'; T(g, String(n), x, y + r * .33, r * (n > 99 ? .74 : .94), 600, 'center'); };
/** cuadro, 768×320, detrás del volante: vueltas y marcha */
export function cuadro(c, o) {
  const g = c.getContext('2d'), w = c.width, h = c.height; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0c1011'; g.fillRect(0, 0, w, h); const a = o.noche ? '#aeb8b2' : '#e6ece7';
  const x0 = 96, L = w - 192, f = Math.max(0, Math.min(1, o.rpm / 7000)); g.fillStyle = '#343d3a'; g.fillRect(x0, 34, L * 6 / 7, 20); g.fillStyle = '#8c2c0c'; g.fillRect(x0 + L * 6 / 7 + 4, 34, L / 7 - 4, 20); g.fillStyle = f > 6 / 7 ? '#ff6a3a' : a; g.fillRect(x0, 34, L * f, 20);
  g.fillStyle = a; T(g, o.marcha, w / 2, 190, 120, 600, 'center'); if (o.mano) T(g, 'Freno de mano', w / 2, 244, 36, 400, 'center');
}
/** marcador, 512×160, encima del salpicadero y por encima del volante: velocidad y límite */
export function marcador(c, o) {
  const g = c.getContext('2d'), w = c.width, h = c.height, a = o.noche ? '#aeb8b2' : '#e6ece7'; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0c1011'; g.fillRect(0, 0, w, h); g.fillStyle = o.lim && o.v > o.lim + 4 ? '#ff7a45' : a;
  T(g, String(Math.round(o.v)), 236, 134, 158, 600, 'right'); T(g, 'km/h', 252, 134, 44, 400); if (o.lim) senal(g, w - 82, h / 2, 62, o.lim, o.noche);
}
export const falta = m => m >= 950 ? nf(m / 1000, 1) + ' km' : nf(Math.round(m / 10) * 10) + ' m';
