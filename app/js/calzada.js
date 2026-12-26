// Mapa de calles: textura cenital alrededor del jugador que dice, en cada punto, a qué calle pertenece y dónde cae respecto a su eje. Con eso el suelo
// orienta baldosas, roderas, parches, zanjas y tapas con la calle, y sabe cuánto falta para el bordillo. Se redibuja al avanzar unos metros.
import * as THREE from 'three';
import { U } from './materials.js';
import { loadPack } from './pack.js';

export const N = 384, T = .5, FUERA = 12; // texels, metros por texel y cuánto se extiende más allá del bordillo
const sem = (a, b = 0) => { let h = Math.imul(a + 1, 0x9E3779B1) ^ Math.imul(b + 7, 0x85EBCA6B); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); return (h ^ (h >>> 13)) >>> 0; };
/** todo lo de la calle en un entero de 24 bits: semiancho (5 cm) · carriles · ancho de carril · aparcamiento · autovía · semilla */
export const clave = (w, nl, lw, pk, via, s) => Math.min(255, w) + 256 * (Math.min(7, nl) + 8 * (Math.max(0, Math.min(7, Math.round((lw - 2.4) / .2))) + 8 * (pk + 4 * (via + 2 * (s & 127)))));

export class MapaCalles {
  constructor(r, G) {
    // baldosa, firme y tono de cada arista, medidos en la ortofoto (pipeline/27_firme.py). Si el grafo ha cambiado desde entonces no se usa y el tipo sale por calles
    loadPack(new URL('../data/firme.bin', import.meta.url).href).then(f => { if (f.meta.n === G.cls.length) { this.F = f; this.x = 1e9; } else console.warn('firme.bin no corresponde a graph.bin: relanza 27_firme.py'); }).catch(() => {});
    this.r = r; this.G = G; this.x = this.z = 1e9; this.cap = 3000; this.ok = !!r.extensions.get('EXT_color_buffer_float'); if (!this.ok) return;
    this.rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true }); const S = N * T;
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new Float32Array(this.cap * 4); this.B = new Float32Array(this.cap * 3); g.setAttribute('iA', this.a = new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iB', this.b = new THREE.InstancedBufferAttribute(this.B, 3).setUsage(THREE.DynamicDrawUsage));
    // iA: extremos del tramo respecto al centro · iB: metros desde el inicio de la arista, clave e información medida (va con el ángulo: ángulo + 8·info). Gana la calle cuyo bordillo queda más cerca
    this.m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: {}, vertexShader: `attribute vec4 iA;attribute vec3 iB;varying vec2 q;flat varying vec4 a;flat varying vec3 b;void main(){vec2 d=iA.zw-iA.xy;float L=max(length(d),.01);d/=L;float M=mod(iB.y,256.)*.05+${FUERA}.;q=iA.xy+d*mix(-M,L+M,position.x)+vec2(-d.y,d.x)*position.y*M;a=iA;b=iB;gl_Position=vec4(q*${(2 / S).toFixed(8)},0.,1.);}`,
      fragmentShader: `varying vec2 q;flat varying vec4 a;flat varying vec3 b;void main(){vec2 d=a.zw-a.xy;float L=max(length(d),.01);d/=L;vec2 p=q-a.xy;float s=dot(p,d),k=length(p-d*clamp(s,0.,L))-mod(b.y,256.)*.05;if(k>${FUERA}.)discard;gl_FragDepth=clamp((k+20.)/40.,0.,1.);gl_FragColor=vec4(dot(p,vec2(-d.y,d.x)),b.x+s,atan(d.y,d.x)+3.14159265+8.*b.z,b.y);}` });
    const me = new THREE.Mesh(g, this.m); me.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(me); this.cam = new THREE.Camera(); U.uCalle.value = this.rt.texture;
  }
  update(x, y) {
    if (!this.ok || Math.abs(x - this.x) < 16 && Math.abs(-y - this.z) < 16) return; const cx = this.x = Math.round(x / T) * T, cz = this.z = Math.round(-y / T) * T, G = this.G, R = N * T / 2 + 16, cs = G.cs, v = new Set(), { A, B } = this; let n = 0;
    for (let j = Math.floor((y - R - G.gy0) / cs); j <= Math.floor((y + R - G.gy0) / cs); j++) for (let i = Math.floor((x - R - G.gx0) / cs); i <= Math.floor((x + R - G.gx0) / cs); i++) {
      const l = G.cells.get(j * G.gw + i); if (l) for (let q = 0; q < l.length; q += 2) { const e = l[q], k = l[q + 1]; if (v.has(k) || G.cls[e] > 9 || G.struct.has(e) || n >= this.cap) continue; v.add(k);
        A[4 * n] = G.X[k] - cx; A[4 * n + 1] = -G.Y[k] - cz; A[4 * n + 2] = G.X[k + 1] - cx; A[4 * n + 3] = -G.Y[k + 1] - cz; B[3 * n] = G.cum[k]; B[3 * n + 1] = this.clave(e); B[3 * n + 2] = this.info(e); n++; } }
    this.g.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = true; const r = this.r, c = r.getClearColor(_c), al = r.getClearAlpha(), rt = r.getRenderTarget(), ac = r.autoClear, tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(true, true, false); if (n) r.render(this.sc, this.cam); r.setRenderTarget(rt); r.setClearColor(c, al); r.autoClear = ac; r.toneMapping = tm;
    U.uCalleP.value.set(cx, cz, 1 / T, N);
  }
  /** 8 bits: tipo de acera (3) · firme (2) · tono del asfalto (3) */
  info(e) { const F = this.F; if (!F) return 4 << 5; return (F.a[e] & 31) | Math.min(7, F.t[e] >> 5) << 5; }
  clave(e) { const G = this.G, c = G.cls[e]; return clave(Math.max(8, G.w[e]), c === 9 ? 0 : G.lf[e] + G.lb[e], G.lw[e] / 20, (G.fl[e] >> 8) & 3, c < 1 ? 1 : 0, G.name[e] ? sem(G.name[e]) : sem(c, G.w[e])); }
}
const _c = new THREE.Color();

/** lectura en el sombreador. De los cuatro texels vecinos se queda, calculando en el punto exacto, con la calle de bordillo más cercano: la frontera sale recta y limpia */
export const CALLE_P = `uniform highp sampler2D uCalle;uniform vec4 uCalleP;
struct Calle{float la,s,H,nl,lw,ej,via,sd,tono;vec2 ax;bool ok;int ac,fi;}; // ac: tipo de acera, fi: firme (ver 27_firme.py)
float semC(float w){return floor(w/131072.)/127.;}
Calle calle(vec2 p){Calle R;R.ok=false;R.ac=R.fi=0;R.la=99.;R.s=0.;R.H=0.;R.nl=0.;R.lw=3.;R.ej=0.;R.via=0.;R.sd=.5;R.tono=.5;R.ax=vec2(1.,0.);vec2 g=(p-uCalleP.xy)*uCalleP.z+uCalleP.w*.5;if(min(g.x,g.y)<2.||max(g.x,g.y)>uCalleP.w-2.)return R;
 vec2 b=floor(g-.5);float best=1e9,w=0.,W=0.,tt=0.,inf=0.;for(int i=0;i<4;i++){vec2 t=b+vec2(float(i&1),float(i>>1));vec4 v=texelFetch(uCalle,ivec2(t),0);if(v.w<.5)continue;float io=floor(v.z*.125),an=v.z-8.*io-3.14159265;vec2 d=vec2(cos(an),sin(an)),q=p-((t+.5-uCalleP.w*.5)/uCalleP.z+uCalleP.xy);float la=v.x+dot(q,vec2(-d.y,d.x)),H=mod(v.w,256.)*.05,k=abs(la)-H;
  vec2 f=1.-abs(g-.5-t);float pe=max(f.x*f.y,0.)+1e-4;W+=pe;tt+=pe*floor(io/32.)/7.;if(k<best){best=k;R.la=la;R.s=v.y+dot(q,d);R.H=H;R.ax=d;w=v.w;inf=io;R.ok=true;}}
 if(R.ok){R.tono=tt/W;int ii=int(inf+.5);R.ac=ii&7;R.fi=(ii>>3)&3;R.sd=semC(w);float m=floor(w/256.);R.nl=mod(m,8.);m=floor(m/8.);R.lw=2.4+.2*mod(m,8.);m=floor(m/8.);float a=mod(m,4.);R.ej=a==1.?1.05:a==2.?-1.05:0.;R.via=mod(floor(m/4.),2.);}return R;}
`;
