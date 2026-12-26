// Posprocesado en HDR: oclusión ambiental, reflejos en el suelo mojado, resplandor y revelado. Dos pasadas de escena (lejos + cerca) sobre el mismo lienzo.
// Resolución dinámica: la escena se dibuja en una parte (k) del lienzo reservado, así cambiar de resolución no cuesta nada ni da tirones.
import * as THREE from 'three';
import { U } from './materials.js';
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs, u, defs = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, defines: defs, depthTest: false, depthWrite: false, toneMapped: false });
const T = v => ({ value: v }), V2 = () => T(new THREE.Vector2());
const POS = `varying vec2 vUv;uniform highp sampler2D tD;uniform vec2 uR,uS;uniform mat4 uIP;
vec3 vp(vec2 u){float d=texture2D(tD,clamp(u,vec2(.0005),vec2(.9995))*uS).x;vec4 p=uIP*vec4(u*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}
vec3 nor(vec3 P){vec2 e=1./uR;vec3 l=vp(vUv-vec2(e.x,0.)),r=vp(vUv+vec2(e.x,0.)),b=vp(vUv-vec2(0.,e.y)),t=vp(vUv+vec2(0.,e.y));vec3 dx=abs(l.z-P.z)<abs(r.z-P.z)?P-l:r-P,dy=abs(b.z-P.z)<abs(t.z-P.z)?P-b:t-P;return normalize(cross(dx,dy));}
float ign(){return fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));}
`;
const AO = POS + `uniform vec4 uP;uniform float uRad;
void main(){float d0=texture2D(tD,vUv*uS).x;if(d0>=.99999){gl_FragColor=vec4(1.);return;}vec3 P=vp(vUv),N=nor(P);
 float n=ign();float R=uRad*clamp(-P.z*.12,.25,2.6);float px=R*uP.y/max(.3,-P.z)*.5;px=min(px,.16);float o=0.;
 for(int i=0;i<SMP;i++){float f=(float(i)+n)/float(SMP);float a=(f*3.+n)*6.28318;vec2 s=vec2(cos(a)*uR.y/uR.x,sin(a))*px*sqrt(f+.02);vec3 Q=vp(vUv+s)-P;float dd=dot(Q,Q);float k=max(0.,dot(N,Q)/sqrt(dd+1e-4)-.09);o+=k*smoothstep(1.,0.,dd/(R*R));}
 float ao=clamp(1.-o*2.6/float(SMP),0.,1.);gl_FragColor=vec4(mix(ao,1.,smoothstep(90.,260.,-P.z)),-P.z/600.,0.,1.);}`;
// reflejos en pantalla: sólo cuando llueve o el suelo está mojado. El alfa del lienzo trae cuánto espeja el suelo (1 = nada)
const REF = POS + `uniform sampler2D tC,tB,uNoise;uniform mat4 uPr,uCW,uVW;uniform float uTi,uLl;
void main(){gl_FragColor=vec4(0.);float m=1.-texture2D(tC,vUv*uS).a;if(m<.04)return;vec3 P=vp(vUv);if(P.z<-150.)return;vec3 W=(uCW*vec4(P,1.)).xyz;
 vec4 q=texture2D(uNoise,W.xz*.55+vec2(uTi*.05,-uTi*.04)),q2=texture2D(uNoise,W.zx*2.3+uTi*.4);vec3 N=normalize(vec3((q.b-.5)*.03+(q2.a-.5)*(.012+.07*uLl)+(1.-m)*(q2.b-.5)*.10,1.,(q.a-.5)*.03+(q2.g-.5)*(.012+.07*uLl)));N=normalize((uVW*vec4(N,0.)).xyz);
 vec3 V=normalize(P),R=reflect(V,N);float F=.03+.97*pow(1.-max(dot(-V,N),0.),4.);if(R.z>.35)return;float t=.25+ign()*.25,g=1.32;vec3 A=P;float hit=0.;vec2 h=vec2(0.);
 for(int i=0;i<20;i++){vec3 Q=P+R*t;vec4 c=uPr*vec4(Q,1.);vec2 u=c.xy/c.w*.5+.5;if(c.w<.05||u.x<0.||u.x>1.||u.y>1.||u.y<0.)break;float z=vp(u).z;float d=z-Q.z;if(d>.04&&d<.35+t*.30){vec3 a=A,b=Q;for(int k=0;k<4;k++){vec3 M=(a+b)*.5;vec4 e=uPr*vec4(M,1.);u=e.xy/e.w*.5+.5;if(vp(u).z>M.z)b=M;else a=M;}h=u;hit=1.;break;}A=Q;t*=g;}
 if(hit>.5){vec2 e=smoothstep(vec2(0.),vec2(.08,.05),h)*smoothstep(vec2(1.),vec2(.92,.97),h);gl_FragColor=vec4(min(texture2D(tB,h).rgb,vec3(12.)),1.)*F*m*e.x*e.y;}}`;
const BLUR = `varying vec2 vUv;uniform sampler2D tA;uniform vec2 uE;void main(){vec2 c=texture2D(tA,vUv).xy;float s=c.x*1.5,w=1.5;for(int i=-3;i<=3;i++){if(i==0)continue;vec2 t=texture2D(tA,vUv+uE*float(i)).xy;float k=exp(-abs(t.y-c.y)/(c.y*.04+.0006))*(1.-abs(float(i))*.2);s+=t.x*k;w+=k;}gl_FragColor=vec4(s/w,c.y,0.,1.);}`;
const DOWN = `varying vec2 vUv;uniform sampler2D tA;uniform vec2 uE,uS;void main(){vec3 s=vec3(0.);float w=0.;vec2 m=uS-uE*.5;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 c=texture2D(tA,min(vUv*uS+vec2(float(i),float(j))*uE,m)).rgb;c=min(c,vec3(60.));float l=max(c.r,max(c.g,c.b));float k=1./(1.+l*.25);s+=c*k;w+=k;}gl_FragColor=vec4(s/w,1.);}`;
const UP = `varying vec2 vUv;uniform sampler2D tA,tB;uniform vec2 uE;uniform float uK;void main(){vec3 s=texture2D(tA,vUv).rgb*4.;s+=texture2D(tA,vUv+vec2(uE.x,0.)).rgb*2.+texture2D(tA,vUv-vec2(uE.x,0.)).rgb*2.+texture2D(tA,vUv+vec2(0.,uE.y)).rgb*2.+texture2D(tA,vUv-vec2(0.,uE.y)).rgb*2.;s+=texture2D(tA,vUv+uE).rgb+texture2D(tA,vUv-uE).rgb+texture2D(tA,vUv+vec2(uE.x,-uE.y)).rgb+texture2D(tA,vUv+vec2(-uE.x,uE.y)).rgb;gl_FragColor=vec4(texture2D(tB,vUv).rgb+s/16.*uK,1.);}`;
const FIN = `varying vec2 vUv;uniform sampler2D tC,tA,tB,tW,tG;uniform float uExp,uBloom,uNight,uT,uVig,uMoj,uNit;uniform vec2 uR,uS;uniform vec3 uWB;
vec3 fit(vec3 x){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777);const mat3 B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(B*x,0.,1.);}
vec3 C(vec2 o){return min(texture2D(tC,clamp(vUv*uS+o/uR,.5/uR,uS-.5/uR)).rgb,vec3(80.));}
void main(){vec3 c=C(vec2(0.));
 if(uNit>0.){vec3 a=C(vec2(1.,0.)),b=C(vec2(-1.,0.)),e=C(vec2(0.,1.)),f=C(vec2(0.,-1.));vec3 mn=min(c,min(min(a,b),min(e,f))),mx=max(c,max(max(a,b),max(e,f)));c=clamp(c+(c*4.-a-b-e-f)*uNit*(1.-clamp((mx-mn)/(mx+.02),0.,1.)),mn,mx);} // nitidez que no toca los bordes fuertes
 float ao=texture2D(tA,vUv).x;float lz=dot(c,vec3(.25,.6,.15))*uExp;ao=mix(ao,1.,smoothstep(.12,.9,lz)*.62);c*=pow(vec3(ao),vec3(1.,1.08,1.18)); // al sol la oclusión casi no se nota
 if(uMoj>.02){vec4 w=texture2D(tW,vUv);c=c*(1.-min(w.a,1.))+w.rgb;}
 vec3 bl=texture2D(tB,vUv).rgb/6.;c=mix(c,bl,uBloom);c*=uExp*uWB;
 if(uBloom>0.){float La=dot(texture2D(tG,vUv).rgb,vec3(.25,.6,.15))*uExp;c*=mix(clamp(pow(.30/max(La,.01),.30),.88,1.7),1.,uNight);} // adaptación local: el ojo abre en la calle en sombra y cierra hacia el cielo
 vec3 o=fit(c*1.62);float l=dot(o,vec3(.2126,.7152,.0722));
 o=mix(vec3(l),o,mix(1.07,.96,uNight));
 o*=mix(vec3(1.),mix(vec3(1.02,1.003,.965),vec3(1.),uNight),smoothstep(.3,.95,l));
 vec2 q=vUv-.5;o*=1.-uVig*dot(q,q);
 o=pow(max(o,0.),vec3(1./2.2));{float y=dot(o,vec3(.2126,.7152,.0722));vec4 x=vec4(o,y),u=1.-x;x+=(x*u*(x-.44)*.92+.017*u*u*u)*(1.-uNight);o=mix(x.rgb,o*x.a/max(y,.004),.5);} // contraste de cámara: medio por canal (color) y medio por luz; cotejado con 64 fotos a la misma hora
 float n=fract(sin(dot(gl_FragCoord.xy+uT,vec2(12.9898,78.233)))*43758.5453);o+=(n-.5)/220.;gl_FragColor=vec4(o,1.);}`;

export class Post {
  constructor(r, q) {
    this.r = r; this.q = q; this.k = 1; this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad); this.cam = new THREE.Camera(); this.exposure = 1; this.night = 0; this.lluvia = 0; const px = v => { const t = new THREE.DataTexture(new Uint8Array(v), 1, 1); t.needsUpdate = true; return t; }; this.white = px([255, 255, 255, 255]); this.nada = px([0, 0, 0, 0]);
    const S = this.S = V2(), M = () => T(new THREE.Matrix4()); this.mAO = pass(AO, { tD: T(null), uR: V2(), uS: S, uP: T(new THREE.Vector4()), uIP: M(), uRad: T(1.15) }, { SMP: q.ao ? 14 : 8 }); this.mW = pass(REF, { tD: T(null), tC: T(null), tB: T(null), uNoise: U.uNoise, uR: V2(), uS: S, uIP: M(), uPr: M(), uCW: M(), uVW: M(), uTi: T(0), uLl: T(0) }); this.mBl = pass(BLUR, { tA: T(null), uE: V2() }); this.mD = pass(DOWN, { tA: T(null), uE: V2(), uS: V2() }); this.mU = pass(UP, { tA: T(null), tB: T(null), uE: V2(), uK: T(1) });
    this.mF = pass(FIN, { tC: T(null), tA: T(null), tB: T(null), tW: T(null), tG: T(null), uWB: U.uWB, uExp: T(1), uBloom: T(.05), uNight: T(0), uT: T(0), uVig: T(.38), uMoj: T(0), uNit: T(0), uR: V2(), uS: S }); this.g = { t: 0, n: 0, ok: 0, esp: 4, best: 1e9, ult: 0, malo: 0 };
  }
  size(w, h) {
    if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); this.ao1.dispose(); this.ao2.dispose(); this.rw.dispose(); this.rg.dispose(); this.mips.forEach(m => { m[0].dispose(); m[1].dispose(); }); } this.w = w; this.h = h; const H = THREE.HalfFloatType;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: H, samples: this.q.msaa, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); this.rt.texture.generateMipmaps = false; const o = { depthBuffer: false, type: H }, a = this.q.ao ? 1.5 : 2; this.aw = Math.ceil(w / a); this.ah = Math.ceil(h / a); this.ao1 = new THREE.WebGLRenderTarget(this.aw, this.ah, o); this.ao2 = new THREE.WebGLRenderTarget(this.aw, this.ah, o); this.rw = new THREE.WebGLRenderTarget(this.aw, this.ah, o); this.rg = new THREE.WebGLRenderTarget(8, 5, o); this.mips = []; let x = w, y = h; for (let i = 0; i < 6; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); this.mips.push([new THREE.WebGLRenderTarget(x, y, o), new THREE.WebGLRenderTarget(x, y, o)]); }
  }
  /** resolución dinámica. ms: lo que ha tardado el último fotograma en pantalla. Baja deprisa si no llega a ~50 fps; sube con cautela y, si al subir vuelve a ir mal, espera el doble la próxima vez */
  regula(ms) {
    const g = this.g; if (ms > 250) return; g.t += ms; g.n++; g.best = Math.min(g.best, ms); if (g.t < 900) return; const m = g.t / g.n; g.t = g.n = 0;
    if (m > 20.5) { g.ok = 0; if (g.subio) { g.esp = Math.min(120, g.esp * 2); g.subio = false; } if (g.malo < 0) { g.malo++; return; } if (!g.ult) { g.ult = 1; g.k0 = this.k; g.m0 = m; }
      if (this.k > .551) this.k = Math.max(.55, this.k - Math.min(.15, .05 + (m - 20) * .006)); else if (g.k0 > .9 && m > g.m0 * .9) { this.k = g.k0; g.malo = -130; g.ult = 0; } } /* ni al mínimo mejora: el freno es el procesador y perder nitidez no ayuda; no reintenta en un par de minutos */
    else { g.ult = 0; g.malo = Math.max(0, g.malo); if (m < 17.6 && this.k < 1 && ++g.ok >= g.esp) { g.ok = 0; g.subio = true; this.k = Math.min(1, this.k + .06); } else if (g.ok >= 2) g.subio = false; }
  }
  blit(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam); }
  render(scene, far, near, t) {
    const r = this.r, q = this.q, sm = r.shadowMap, rt = this.rt, sw = Math.max(2, Math.round(this.w * this.k)), sh = Math.max(2, Math.round(this.h * this.k)); this.S.value.set(sw / this.w, sh / this.h); rt.viewport.set(0, 0, sw, sh); rt.scissor.set(0, 0, sw, sh); rt.scissorTest = this.k < 1;
    this.antes?.(far); r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(rt); r.clear(); const au = sm.autoUpdate; sm.autoUpdate = false; sm.needsUpdate = false; r.render(scene, far); r.clearDepth(); sm.needsUpdate = true; r.render(scene, near); sm.autoUpdate = au;
    const aoOn = q.ao || q.bloom, wet = U.uWet.value > .1 && q.bloom; if (aoOn) { const u = this.mAO.uniforms; u.tD.value = rt.depthTexture; u.uR.value.set(this.aw, this.ah); u.uP.value.set(near.projectionMatrix.elements[0], near.projectionMatrix.elements[5], 0, 0); u.uIP.value.copy(near.projectionMatrixInverse); this.blit(this.mAO, this.ao1); const b = this.mBl.uniforms; b.tA.value = this.ao1.texture; b.uE.value.set(1 / this.aw, 0); this.blit(this.mBl, this.ao2); b.tA.value = this.ao2.texture; b.uE.value.set(0, 1 / this.ah); this.blit(this.mBl, this.ao1); }
    if (q.bloom) {
      const d = this.mD.uniforms, M = this.mips; let src = rt.texture, w = this.w, h = this.h; d.uS.value.copy(this.S.value); for (let i = 0; i < M.length; i++) { d.tA.value = src; d.uE.value.set(1 / w, 1 / h); this.blit(this.mD, M[i][0]); d.uS.value.set(1, 1); src = M[i][0].texture; w = M[i][0].width; h = M[i][0].height; }
      if (wet) { const u = this.mW.uniforms; u.tD.value = rt.depthTexture; u.tC.value = rt.texture; u.tB.value = M[0][0].texture; u.uR.value.set(this.aw, this.ah); u.uIP.value.copy(near.projectionMatrixInverse); u.uPr.value.copy(near.projectionMatrix); u.uCW.value.copy(near.matrixWorld); u.uVW.value.copy(near.matrixWorldInverse); u.uTi.value = t % 100; u.uLl.value = this.lluvia; this.blit(this.mW, this.rw); }
      d.tA.value = src; d.uE.value.set(.1, .14); this.blit(this.mD, this.rg); // luz media de cada parte del encuadre, para la adaptación
      const u = this.mU.uniforms; let a = M[M.length - 1][0].texture; for (let i = M.length - 2; i >= 0; i--) { u.tA.value = a; u.tB.value = M[i][0].texture; u.uE.value.set(1 / M[i + 1][0].width, 1 / M[i + 1][0].height); u.uK.value = 1; this.blit(this.mU, M[i][1]); a = M[i][1].texture; }
    }
    const f = this.mF.uniforms; f.tC.value = rt.texture; f.tA.value = aoOn ? this.ao1.texture : this.white; f.tB.value = q.bloom ? this.mips[0][1].texture : this.nada; f.tG.value = q.bloom ? this.rg.texture : this.nada; f.tW.value = wet ? this.rw.texture : this.nada; f.uMoj.value = wet ? 1 : 0; f.uExp.value = this.exposure; f.uNight.value = this.night; f.uBloom.value = q.bloom ? .035 + .06 * this.night : 0; f.uNit.value = this.k < .98 ? .16 : q.msaa ? .07 : 0; f.uR.value.set(this.w, this.h); f.uT.value = t % 10; this.blit(this.mF, null); r.setRenderTarget(null);
  }
}
