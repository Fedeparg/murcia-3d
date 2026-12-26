// Enseres de la gente: paraguas, carritos de bebé, perros con correa y bolsas de la compra.
// Una malla instanciada por tipo. Ejes de cada pieza: los de la persona que la lleva (pies en el origen, mira a -Z, derecha +X).
import * as THREE from 'three';
import { lampify } from './materials.js';

const { PI, sin, cos } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z), YA = V(0, 1, 0);
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
/** Acumulador de piezas: posición, normal, color, tinte (1 = toma el color de la instancia) y movimiento (tipo, eje y, eje z) */
class Pieza {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.mov = [0, 0, 0]; }
  mete(g, M, col, tinte = 0) { const a = g.attributes.position, b = g.attributes.normal, o = this.p.length / 3, N = new THREE.Matrix3().getNormalMatrix(M), v = V(), c = lin(col); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(M); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(b, i).applyMatrix3(N).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(...c, tinte); this.m.push(...this.mov); } for (let i = 0; i < g.index.count; i++) this.i.push(o + g.index.getX(i)); return this; }
  caja(x, y, z, w, h, d, col, t, rx = 0, ry = 0) { return this.mete(new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), V(1, 1, 1)), col, t); }
  barra(a, b, r, col, t, r2 = r, n = 5) { const d = V(...b).sub(V(...a)), l = d.length(); return this.mete(new THREE.CylinderGeometry(r2, r, l, n, 1), new THREE.Matrix4().compose(V(...a).addScaledVector(d, .5), new THREE.Quaternion().setFromUnitVectors(YA, d.normalize()), V(1, 1, 1)), col, t); }
  bola(x, y, z, rx, ry, rz, col, t, inc = 0, a = 8, b = 6) { return this.mete(new THREE.SphereGeometry(1, a, b), new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), inc), V(rx, ry, rz)), col, t); }
  geo(max) { const g = new THREE.InstancedBufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('aCol', f(this.c, 4)); g.setAttribute('aMov', f(this.m, 3)); g.setIndex(this.i); g.setAttribute('iTono', this.tono = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4)); return g; }
}
const NEGRO = 0x15161a, ACERO = 0x9da1a5;
const TIPOS = {
  paraguas(k) { // el mango cae en la mano derecha (codo doblado)
    const c = [.12, 2.02, -.2], R = .54; k.barra([.2, 1.16, -.4], [c[0], c[1], c[2]], .007, 0x2a2b2e, 0); k.barra([.203, 1.14, -.405], [.2, 1.26, -.385], .014, NEGRO, 0);
    const g = new THREE.SphereGeometry(1, 8, 4, 0, 2 * PI, 0, 1.12); { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x / .9 * R, (y - 1) * .4, z / .9 * R); } g.computeVertexNormals(); }
    k.mete(g, new THREE.Matrix4().makeRotationX(.08).setPosition(...c), 0xffffff, 1); k.barra([c[0], c[1] - .01, c[2]], [c[0], c[1] + .06, c[2]], .008, ACERO, 0);
  },
  carrito(k) {
    const z = -.98; for (const s of [-1, 1]) { k.barra([s * .2, 1.0, -.45], [s * .24, .34, z - .22], .011, ACERO, 0); k.barra([s * .2, .72, -.62], [s * .24, .16, -.72], .011, ACERO, 0); k.barra([s * .24, .34, z - .22], [s * .24, .14, z - .3], .011, ACERO, 0); k.barra([s * .24, .3, -.72], [s * .24, .2, z - .3], .009, ACERO, 0);
      for (const [zz, r] of [[-.72, .14], [z - .3, .1]]) { k.mov = [3, r, zz]; k.mete(new THREE.CylinderGeometry(r, r, .035, 14), new THREE.Matrix4().makeRotationZ(PI / 2).setPosition(s * .26, r, zz), 0x1b1b1d, 0); k.mete(new THREE.CylinderGeometry(r * .62, r * .62, .04, 5), new THREE.Matrix4().makeRotationZ(PI / 2).setPosition(s * .26, r, zz), ACERO, 0); k.mov = [0, 0, 0]; } }
    k.barra([-.2, 1.0, -.45], [.2, 1.0, -.45], .016, NEGRO, 0); k.caja(0, .3, -.86, .4, .1, .4, 0x2a2b2e, 0); // manillar y cesta
    k.bola(0, .56, z, .2, .13, .36, 0xffffff, 1, .12, 10, 6); k.bola(0, .7, z - .04, .16, .07, .27, 0xd9d2c4, 0, .2); k.bola(0, .8, z + .13, .065, .07, .07, 0xdcab88, 0); // hamaca, manta y criatura
    k.mete(new THREE.SphereGeometry(1, 10, 5, 0, PI, 0, PI * .55), new THREE.Matrix4().compose(V(0, .7, z + .12), new THREE.Quaternion().setFromEuler(new THREE.Euler(-.35, 0, 0)), V(.21, .33, .27)), 0xffffff, 1);
  },
  perro(k) {
    const x = .36, z = -.95, P = 0xffffff; k.bola(x, .40, z, .085, .10, .22, P, 1, 0, 9, 7); k.bola(x, .41, z - .15, .092, .12, .12, P, 1); k.bola(x, .40, z + .17, .08, .095, .10, P, 1);
    k.barra([x, .43, z - .2], [x, .575, z - .3], .065, P, 1, .05, 7); k.bola(x, .60, z - .33, .058, .056, .07, P, 1); k.barra([x, .59, z - .37], [x, .572, z - .47], .034, P, 1, .024, 6); k.bola(x, .582, z - .472, .013, .012, .012, 0x0b0b0b, 0, 0, 6, 4);
    for (const s of [-1, 1]) { k.caja(x + s * .052, .615, z - .295, .016, .07, .045, 0x6a5038, 1, .25); k.bola(x + s * .035, .618, z - .385, .009, .009, .008, 0x050505, 0, 0, 5, 4); }
    [[-1, -.16, 1], [1, -.16, 2], [-1, .18, 2], [1, .18, 1]].forEach(([s, dz, m]) => { k.mov = [m, .36, z + dz]; k.barra([x + s * .05, .37, z + dz], [x + s * .05, .17, z + dz + (dz > 0 ? .03 : 0)], .034, P, 1, .02); k.barra([x + s * .05, .18, z + dz + (dz > 0 ? .03 : 0)], [x + s * .05, .03, z + dz], .018, P, 1, .016); k.bola(x + s * .05, .02, z + dz - .015, .022, .02, .034, P, 1, 0, 6, 4); });
    k.mov = [4, .44, z + .24]; k.barra([x, .43, z + .24], [x, .60, z + .36], .02, P, 1, .009); k.mov = [0, 0, 0];
    k.barra([x, .47, z - .25], [x, .50, z - .27], .068, 0xa3182c, 0, .064, 8); k.barra([.205, .92, -.24], [x, .5, z - .2], .006, 0xa3182c, 0, .006, 4); // collar y correa
  },
  bolsa(k) { const x = .275, y = .5, z = -.05; k.mete(new THREE.CylinderGeometry(.19, .165, .34, 4, 1), new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(YA, PI / 4), V(1, 1, 1)).multiply(new THREE.Matrix4()).premultiply(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeScale(.45, 1, 1.05)).multiply(new THREE.Matrix4().makeTranslation(-x, 0, -z))), 0xffffff, 1); for (const s of [-1, 1]) { k.barra([x + s * .04, y + .16, z - .07], [x - .01, .79, z - .015], .005, 0x2b2620, 0, .005, 4); k.barra([x + s * .04, y + .16, z + .07], [x - .01, .79, z + .015], .005, 0x2b2620, 0, .005, 4); } },
};
const TONOS = { paraguas: [0x14161b, 0x14161b, 0x1b2436, 0x1b2436, 0x7a1420, 0x2f4a3b, 0x6b6f75, 0xb98f2a, 0x4b2b52], carrito: [0x23262b, 0x2c3a52, 0x6b7075, 0x5c2430, 0x8a7d68], perro: [0xc49a63, 0x3a2a1e, 0xe9e2d2, 0x1a1614, 0x8c5a30, 0x9b9184], bolsa: [0xf0eee8, 0xc9a26b, 0xc9a26b, 0x1a1b1e, 0xa3182c, 0x2f6b46, 0xe2e4e6] };

export class Enseres {
  constructor(scene, { max = 60 } = {}) {
    this.lotes = {}; for (const t in TIPOS) { const k = new Pieza(); TIPOS[t](k); const g = k.geo(max), mat = this.material(t); const m = new THREE.InstancedMesh(g, mat, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); k.tono.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; scene.add(m); this.lotes[t] = { m, tono: k.tono, max, cols: TONOS[t].map(lin) }; }
  }
  material(t) {
    const m = new THREE.MeshStandardMaterial({ roughness: t === 'paraguas' ? .45 : .7, metalness: .05, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      s.vertexShader = 'attribute vec4 aCol,iTono;attribute vec3 aMov;varying vec3 vCo;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position;vCo=mix(aCol.rgb,aCol.rgb*iTono.rgb,aCol.a);
        if(aMov.x>.5){float f=iTono.w,a=aMov.x<1.5?sin(f)*.5:aMov.x<2.5?-sin(f)*.5:aMov.x<3.5?-f*1.6:0.;vec2 q=transformed.yz-aMov.yz;if(aMov.x>3.5)transformed.x+=sin(f*2.)*.35*max(0.,q.x);else{float c=cos(a),n=sin(a);transformed.yz=vec2(q.x*c-q.y*n,q.x*n+q.y*c)+aMov.yz;}}`);
      s.fragmentShader = 'varying vec3 vCo;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb=vCo;');
    };
    m.customProgramCacheKey = () => 'enseres'; return lampify(m);
  }
  begin() { for (const t in this.lotes) this.lotes[t].m.count = 0; }
  /** azar 0..1 elige el color; fase anima patas y ruedas */
  add(t, x, y, z, rumbo, escala, azar, fase = 0) { const L = this.lotes[t], n = L.m.count; if (n >= L.max) return; L.m.count = n + 1; const e = L.m.instanceMatrix.array, o = n * 16, c = cos(rumbo) * escala, s = sin(rumbo) * escala; e[o] = c; e[o + 1] = 0; e[o + 2] = s; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = escala; e[o + 6] = 0; e[o + 7] = 0; e[o + 8] = -s; e[o + 9] = 0; e[o + 10] = c; e[o + 11] = 0; e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1; const q = L.cols[(azar * L.cols.length) | 0], a = L.tono.array; a[n * 4] = q[0]; a[n * 4 + 1] = q[1]; a[n * 4 + 2] = q[2]; a[n * 4 + 3] = fase; }
  end() { for (const t in this.lotes) { const { m, tono } = this.lotes[t]; m.visible = m.count > 0; if (!m.count) continue; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; tono.clearUpdateRanges(); tono.addUpdateRange(0, m.count * 4); tono.needsUpdate = true; } }
}
