// Hilo de tools/ruta.mjs: hace de Web Worker para app/js/worker.js
import { parentPort, workerData } from 'node:worker_threads'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url'; import { registerHooks } from 'node:module';
registerHooks({ resolve(s, c, n) { const r = n(s, c); return r.url.includes('/app/') ? { ...r, format: 'module' } : r; } });
globalThis.fetch = async u => new Response(fs.readFileSync(fileURLToPath(new URL(u, workerData.u)))); globalThis.onmessage = null; globalThis.postMessage = (m, t) => parentPort.postMessage(m, t);
const cola = []; parentPort.on('message', d => globalThis.onmessage ? globalThis.onmessage({ data: d }) : cola.push(d)); await import(workerData.u); for (const d of cola) globalThis.onmessage({ data: d });
