// Decodifica una capa de textura (color + altura) y calcula sus normales. Corre en un hilo auxiliar para no congelar la carga; si el navegador no puede, en el principal.
const lienzo = (w, h) => { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
async function pixels(url, S, peso) { const r = await fetch(url); if (!r.ok) throw new Error(url); const b = await r.blob(); peso(b.size); const im = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = lienzo(S, S), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, S, S); im.close(); return g.getImageData(0, 0, S, S).data; }
/** devuelve {A: RGBA (color + altura), B: RG (normal)} de S×S */
export async function capa(url, S, rel, peso = () => {}) {
  const [C, H] = await Promise.all([pixels(url + '.webp', S, peso), pixels(url + '_h.jpg', S, peso)]), n = S * S, A = new Uint8Array(n * 4), B = new Uint8Array(n * 2), K = rel * S / 1024 / 255, h = new Uint8Array(n), m = S - 1; for (let i = 0; i < n; i++) h[i] = H[4 * i];
  for (let y = 0; y < S; y++) { const y0 = ((y + m) % S) * S, y1 = ((y + 1) % S) * S, yy = y * S; for (let x = 0; x < S; x++) { const i = yy + x, dx = (h[yy + (x + m) % S] - h[yy + (x + 1) % S]) * K, dy = (h[y0 + x] - h[y1 + x]) * K, s = 127.5 / Math.sqrt(dx * dx + dy * dy + 1), a = 4 * i; A[a] = C[a]; A[a + 1] = C[a + 1]; A[a + 2] = C[a + 2]; A[a + 3] = h[i]; B[2 * i] = dx * s + 127.5; B[2 * i + 1] = dy * s + 127.5; } }
  return { A, B };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) onmessage = async e => { const { l, url, S, rel } = e.data; try { let p = 0; const { A, B } = await capa(url, S, rel, n => { p += n; }); postMessage({ l, A, B, p }, [A.buffer, B.buffer]); } catch (err) { postMessage({ l, err: err.message }); } };
/** decodifica todas las capas repartidas en `hilos` hilos; f(l, A, B) recibe cada una según termina */
export async function capas(L, S, onBytes, f, hilos = 3) {
  let W = []; try { if (typeof OffscreenCanvas !== 'undefined') W = Array.from({ length: hilos }, () => new Worker(new URL('./capas.js', import.meta.url), { type: 'module' })); } catch { W = []; }
  const aqui = async (q, l) => { const r = await capa(q.url, S, q.rel, onBytes); f(l, r.A, r.B); }; if (!W.length) { await Promise.all(L.map(aqui)); return; }
  await Promise.all(L.map((q, l) => new Promise((ok, mal) => { const w = W[l % hilos], h = e => { if (e.data.l !== l) return; w.removeEventListener('message', h); w.removeEventListener('error', x); if (e.data.err) aqui(q, l).then(ok, mal); else { if (onBytes) onBytes(e.data.p); f(l, e.data.A, e.data.B); ok(); } }, x = () => { w.removeEventListener('message', h); w.removeEventListener('error', x); aqui(q, l).then(ok, mal); }; w.addEventListener('message', h); w.addEventListener('error', x); w.postMessage({ l, url: q.url, S, rel: q.rel }); }))); for (const w of W) w.terminate();
}
