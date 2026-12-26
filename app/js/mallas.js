// Malla de los edificios de una tesela: una sola llamada de dibujo (multi-draw) que elige, celda a celda (8×8 de 31 m), qué grupos de triángulos salen.
// Tres escalones: A con todo el detalle, B con paños enteros y hojas a haces, C con la fachada dibujada del horizonte. El paso de uno a otro es un tramado
// complementario según la distancia de cada fragmento al jugador: ningún punto se queda sin pintar ni se pinta dos veces. Los grupos los decide edificios.js.
import * as THREE from 'three';

export const uLod = { value: new THREE.Vector4(0, 0, 65, 200) };
const L = uLod.value; let F = 9; // jugador (x,z), distancias A→B y B→C; F = semiancho del fundido
export const LOD_P = () => `{float d5=distance(vW.xz,uLod.xy),t5=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy)+.5,vec2(.06711056,.00583715))));int e5=t5>smoothstep(uLod.z-${F}.,uLod.z+${F}.,d5)?0:t5<smoothstep(uLod.w-${2 * F}.,uLod.w+${2 * F}.,d5)?2:1;
  if(vD.y==60?e5!=2:vT==1?e5==2:vT==2?e5!=0:vT==3?e5!=1:false)discard;}
`;
/** calidad: hasta dónde llega cada escalón; se llama al crear el mundo */
export const alcances = q => { F = q.msaa ? 9 : 4; L.set(0, 0, q.radius * .24, q.corte * .95); }; // sin suavizado el tramado se ve más: banda estrecha. Va antes de crear el material, que lleva F escrita
export const jugador = (x, y) => { L.x = x; L.y = -y; };

const _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _e = new THREE.Sphere(), mira = cam => { _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); };
/** orden de los grupos en la celda: 0 B · 1 A · 2 A+sombra · 3 A+B · 4 A+B+sombra · 5 todos · 6 sólo sombra · 7 C */
class Edificios extends THREE.Mesh {
  constructor(geo, mat, bld) {
    super(geo, mat); this.edc = bld.edc; this.bpe = bld.n < 65536 ? 2 : 4; this.isBatchedMesh = true; // three sólo mira estos campos para dibujar con multi-draw; la matriz por lote se anula en el sombreador
    this._matricesTexture = this._indirectTexture = this._colorsTexture = this.colorTexture = this._multiDrawInstances = null; this._multiDrawStarts = new Int32Array(192); this._multiDrawCounts = new Int32Array(192); this._multiDrawCount = 0;
    this.castShadow = this.receiveShadow = true; this.customDepthMaterial = mat.userData.depth;
  }
  tramo(o, a, b) { const s = this.edc[o + a], n = this.edc[o + b] - s; if (n <= 0) return; const k = this._multiDrawCount; if (k && this._multiDrawStarts[k - 1] / this.bpe + this._multiDrawCounts[k - 1] === s) { this._multiDrawCounts[k - 1] += n; return; } this._multiDrawStarts[k] = s * this.bpe; this._multiDrawCounts[k] = n; this._multiDrawCount++; }
  /** ¿la celda entra en el volumen de la cámara? */
  entra(o) { const E = this.edc, M = this.matrixWorld.elements; if (E[o + 9] > E[o + 12]) return false; _e.center.set((E[o + 9] + E[o + 12]) / 2 + M[12], (E[o + 10] + E[o + 13]) / 2 + M[13], (E[o + 11] + E[o + 14]) / 2 + M[14]); _e.radius = Math.hypot(E[o + 12] - E[o + 9], E[o + 13] - E[o + 10], E[o + 14] - E[o + 11]) / 2; return _f.intersectsSphere(_e); }
  onBeforeRender(r, sc, cam) {
    mira(cam); const E = this.edc, M = this.matrixWorld.elements, x = L.x - M[12], z = L.y - M[14], A = L.z, B = L.w; this._multiDrawCount = 0;
    for (let o = 0; o < 1024; o += 16) {
      if (!this.entra(o)) continue; const x0 = E[o + 9], z0 = E[o + 11], x1 = E[o + 12], z1 = E[o + 14], d0 = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)), d1 = Math.hypot(Math.max(x - x0, x1 - x), Math.max(z - z0, z1 - z)), a = d0 < A + F, b = d0 < B + 2 * F && d1 > A - F, c = d1 > B - 2 * F;
      if (b) this.tramo(o, 0, 1); if (a) this.tramo(o, 1, 6); else if (b) this.tramo(o, 3, 6); else this.tramo(o, 5, 6); if (c) this.tramo(o, 7, 8);
    }
  }
  onBeforeShadow(r, ob, cam, luz) { // sólo depende del volumen de la luz: los mapas fijos se guardan entre fotogramas
    mira(luz); const cerca = luz.right < 200; this._multiDrawCount = 0; for (let o = 0; o < 1024; o += 16) { if (!this.entra(o)) continue; if (cerca) { this.tramo(o, 2, 3); this.tramo(o, 4, 7); } else this.tramo(o, 5, 7); }
  }
}
export const mallaEdificios = (geo, mat, bld) => new Edificios(geo, mat, bld);
