// Vidrios y forja de todos los monumentos a la vista en una sola malla de cada: comparten textura y así cada edificio cuesta una o dos llamadas de dibujo menos.
import * as THREE from 'three';
import { lampifyAll } from './materials.js';
const TIPOS = ['position', 'normal', 'color', 'uv'], ESPERA = 350; // ms entre rehechuras: al llegar a un barrio entran varios seguidos

class Bloque {
  constructor(scene, nombre, sombra) { this.scene = scene; this.nombre = nombre; this.sombra = sombra; this.dentro = new Set(); this.m = null; this.t = 0; this.night = 0; }
  /** L: [malla, origen]. Las que aún no están en el bloque se siguen dibujando sueltas */
  pon(L, night) {
    let cambia = L.length !== this.dentro.size; if (!cambia) for (const [o] of L) if (!this.dentro.has(o)) { cambia = true; break; }
    if (cambia && performance.now() - this.t > ESPERA) this.rehaz(L);
    for (const [o] of L) o.visible = !this.dentro.has(o);
    if (this.m && this.m.material.emissiveMap) this.m.material.emissiveIntensity = 1.25 * night;
  }
  rehaz(L) {
    this.t = performance.now(); this.dentro = new Set(L.map(l => l[0])); const mat = this.m ? this.m.material : L.length ? (this.nombre === 'vidrio' ? L[0][0].material.clone() : L[0][0].material) : null;
    if (this.m) { this.scene.remove(this.m); this.m.geometry.dispose(); this.m = null; } if (!L.length) { this.mat = mat; return; }
    let n = 0, ni = 0; for (const [o] of L) { n += o.geometry.attributes.position.count; ni += o.geometry.index.count; }
    const g = new THREE.BufferGeometry(), g0 = L[0][0].geometry, D = {}; for (const k of TIPOS) { const a = g0.attributes[k]; D[k] = new a.array.constructor(n * a.itemSize); g.setAttribute(k, new THREE.BufferAttribute(D[k], a.itemSize, a.normalized)); }
    const I = new Uint32Array(ni); let b = 0, c = 0;
    for (const [o, p] of L) {
      const A = o.geometry.attributes, m = A.position.count, J = o.geometry.index.array; for (const k of TIPOS) D[k].set(A[k].array, b * A[k].itemSize);
      const P = D.position; for (let i = b * 3; i < (b + m) * 3; i += 3) { P[i] += p.x; P[i + 1] += p.y; P[i + 2] += p.z; }
      for (let i = 0; i < J.length; i++) I[c + i] = J[i] + b; b += m; c += J.length;
    }
    g.setIndex(new THREE.BufferAttribute(I, 1)); this.m = new THREE.Mesh(g, this.mat || mat); this.mat = null; this.m.name = 'monumentos-' + this.nombre; this.m.frustumCulled = false; this.m.castShadow = false; this.m.receiveShadow = true; lampifyAll(this.m); this.scene.add(this.m);
  }
}
export class Juntos {
  constructor(scene) { this.v = new Bloque(scene, 'vidrio'); this.r = new Bloque(scene, 'reja'); }
  /** lista de monumentos con e.g montado y e.d (distancia al borde); la forja a menos de 45 m va suelta porque hace sombra, y de lejos no se ve */
  pon(lista, night) {
    const V = [], R = [];
    for (const e of lista) {
      if (!e.g || !e.g.visible) continue; const p = e.g.position;
      for (const o of e.g.children) { if (!o.isMesh) continue; const n = o.name; if (n.endsWith('-vidrio')) V.push([o, p]); else if (n.endsWith('-reja')) { if (e.d < 45) { o.visible = o.castShadow = true; } else if (e.d < 200) { o.castShadow = false; R.push([o, p]); } else o.visible = false; } else if (n.endsWith('-rotulos')) o.visible = e.d < (e.l && e.l.radius > 45 ? 320 : 130); /* rótulos menudos, sólo de cerca */ }
    }
    this.v.pon(V, night); this.r.pon(R, night);
  }
}
