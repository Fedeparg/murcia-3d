// Subida de mallas a la GPU por trozos: una tesela pesa varios megas y subirla de golpe se nota como un tirón. Aquí se reparte entre fotogramas y, una vez
// arriba, la copia en memoria se suelta (la física usa sus propios datos).
import * as THREE from 'three';
const TIPO = { Float32Array: [5126, 4], Int8Array: [5120, 1], Uint8Array: [5121, 1], Int16Array: [5122, 2], Uint16Array: [5123, 2], Uint32Array: [5125, 4] };
export class Subida {
  constructor(renderer) { this.gl = renderer.getContext(); this.q = []; this.bytes = 0; this.vao = this.gl.createVertexArray(); }
  /** los índices sólo admiten el destino ELEMENT_ARRAY_BUFFER, que pertenece al VAO activo: se usa uno propio y se repone el de three */
  con(f) { const gl = this.gl, v = gl.getParameter(gl.VERTEX_ARRAY_BINDING); gl.bindVertexArray(this.vao); f(gl); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); gl.bindBuffer(gl.COPY_WRITE_BUFFER, null); gl.bindVertexArray(v); }
  /** m: datos del hilo auxiliar; defs: [clave, atributo, componentes, normalizado]. Devuelve la geometría; no hay que dibujarla hasta que `lista` */
  geo(m, defs) {
    const g = new THREE.BufferGeometry(), gl = this.gl, mk = (arr, n, norm, T = gl.COPY_WRITE_BUFFER) => { const [t, b] = TIPO[arr.constructor.name], buf = gl.createBuffer(); this.con(() => { gl.bindBuffer(T, buf); gl.bufferData(T, arr.byteLength, gl.STATIC_DRAW); }); this.q.push({ g, buf, T, a: new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), o: 0 }); g.userData.falta++; g.userData.bufs.push(buf); this.bytes += arr.byteLength; g.userData.peso += arr.byteLength; return new THREE.GLBufferAttribute(buf, t, n, b, arr.length / n, !!norm); };
    g.userData = { falta: 0, bufs: [], peso: 0 }; for (const [k, name, n, norm] of defs) g.setAttribute(name, mk(m[k], n, norm)); g.setIndex(mk(m.n < 65536 ? new Uint16Array(m.idx) : m.idx, 1, false, gl.ELEMENT_ARRAY_BUFFER));
    const s = m.sph || [125, 0, -125, 1e4]; /* sin datos en memoria three no puede calcularla: si no viene, una que no recorta nunca */ g.boundingSphere = new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3] + .5); g.addEventListener('dispose', () => { this.bytes -= g.userData.peso; g.userData.muerta = true; for (const b of g.userData.bufs) gl.deleteBuffer(b); }); return g;
  }
  get pendiente() { return this.q.length; }
  /** sube como mucho `max` bytes */
  paso(max) {
    if (this.q.length) this.con(gl => { while (max > 0 && this.q.length) { const j = this.q[0]; if (j.g.userData.muerta) { this.q.shift(); continue; } const n = Math.min(j.a.length - j.o, Math.max(65536, max)); gl.bindBuffer(j.T, j.buf); gl.bufferSubData(j.T, j.o, j.a, j.o, n); j.o += n; max -= n; if (j.o >= j.a.length) { j.a = null; j.g.userData.falta--; this.q.shift(); } } });
  }
}
export const lista = g => !g.userData.falta;
