// Precalcula la explanación de calles (app/js/nivel.js) → app/data/nivel.bin. Repetir tras regenerar terrain.bin o graph.bin:  node tools/nivel.mjs
import fs from 'node:fs'; import { gzipSync } from 'node:zlib'; import { fileURLToPath } from 'node:url';
const u = f => new URL('../app/' + f, import.meta.url).href; globalThis.fetch = async x => new Response(fs.readFileSync(fileURLToPath(x)));
const { loadPack } = await import(u('js/pack.js')), { Terrain } = await import(u('js/terrain.js')), { Graph } = await import(u('js/graph.js')), { firma } = await import(u('js/nivel.js'));
const tp = await loadPack(u('data/terrain.bin')), gp = await loadPack(u('data/graph.bin')), t0 = Terrain.decode(tp), t1 = Terrain.decode(tp), G = new Graph(gp, t1), S = [], D = []; let l = 0;
for (let i = 0; i < t0.h.length; i++) { const d = Math.round((t1.h[i] - t0.h[i]) * 100); if (Math.abs(d) < 2 && i - l < 65000) continue; S.push(i - l); D.push(d); l = i; }
const a = Uint16Array.from(S), b = Int16Array.from(D), pad = n => (n + 3) & ~3, hd = Buffer.from(JSON.stringify({ meta: { firma: firma(G, t0) }, a: { salto: ['u16', 0, a.length], dz: ['i16', pad(a.byteLength), b.length] } })), H = Buffer.alloc(pad(hd.length), 32); hd.copy(H);
const out = Buffer.alloc(4 + H.length + pad(a.byteLength) + pad(b.byteLength)); out.writeUInt32LE(H.length); H.copy(out, 4); Buffer.from(a.buffer).copy(out, 4 + H.length); Buffer.from(b.buffer).copy(out, 4 + H.length + pad(a.byteLength));
const z = gzipSync(out, { level: 9 }); fs.writeFileSync(new URL('../app/data/nivel.bin', import.meta.url), z); console.log(G.nivel, 'nudos guardados', a.length, 'KB', z.length >> 10);
