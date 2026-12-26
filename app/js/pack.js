// Lector del contenedor binario generado por pipeline/pack.py
const T = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array, i32: Int32Array, f32: Float32Array };

export async function gunzip(buf) {
  const b = new Uint8Array(buf);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf; // el servidor ya lo ha descomprimido
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export function unpack(buf) {
  const n = new DataView(buf).getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const out = { meta: h.meta };
  for (const k in h.a) { const [t, o, c] = h.a[k]; out[k] = new T[t](buf, 4 + n + o, c); }
  return out;
}
export async function loadPack(url, onBytes) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
      if (!onBytes || !r.body) return unpack(await gunzip(await r.arrayBuffer()));
      const rd = r.body.getReader(), parts = []; let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); }
      const a = new Uint8Array(n); let o = 0; for (const p of parts) { a.set(p, o); o += p.length; }
      return unpack(await gunzip(a.buffer));
    } catch (e) { if (i > 2) throw e; await new Promise(r => setTimeout(r, 400 * (i + 1))); }
  }
}
/** Deshace la codificación diferencial (aritmética módulo 2^16). */
export function undelta16(a) { const o = new Uint16Array(a.length); let s = 0; for (let i = 0; i < a.length; i++) { s = (s + a[i]) & 65535; o[i] = s; } return o; }
