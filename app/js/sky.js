// Cielo, sol, luz ambiental, sombras y bruma en función de la hora y el tiempo.
// El color del cielo sale de una atmósfera de dispersión simple (Rayleigh, aerosoles y ozono) más un término isótropo de dispersión múltiple:
// se integra en una tabla pequeña en la GPU cada vez que cambia el sol, y con las mismas fórmulas en JS para el color de la bruma, del sol y la exposición.
import * as THREE from 'three';
import { U } from './materials.js';

const LAT = 37.985 * Math.PI / 180, K = 4.4, KB = [.965, 1, 1.13], KC = KB.map(v => v * K); // K: iluminancia del sol fuera de la atmósfera en unidades del juego; KB: balance de blancos «luz de día»
/** posición solar aproximada: hora local (CET/CEST) y día del año */
export function sunDir(hour, day, out) {
  const dec = -23.44 * Math.PI / 180 * Math.cos(2 * Math.PI * (day + 10) / 365), B = 2 * Math.PI * (day - 81) / 364, eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const dst = day > 87 && day < 300 ? 2 : 1, solar = hour - dst - 1.13 / 15 + eot / 60, H = (solar - 12) * Math.PI / 12;
  const s = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H), alt = Math.asin(s), az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT)); // az desde el sur, oeste +
  return out.set(-Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt)); // X este, Z sur
}

// ---------- atmósfera en JS (unidades: km). Resultado relativo a la iluminancia solar exterior = 1
const RT = 6360, RA = 6440, BR = [5.802e-3, 13.558e-3, 33.1e-3], BO = [.65e-3, 1.881e-3, .085e-3], MS = 3.996e-3, ME = 4.44e-3;
const far = (h, m) => { const r = RT + h, b = r * m, c = r * r - RA * RA; return -b + Math.sqrt(b * b - c); }, hit = (h, m) => { const r = RT + h, b = r * m, d = b * b - (r * r - RT * RT); return m < 0 && d > 0; };
const alt = (h, m, t) => Math.sqrt((RT + h) ** 2 + t * t + 2 * (RT + h) * m * t) - RT, ozo = h => Math.max(0, 1 - Math.abs(h - 25) / 15);
/** transmitancia hacia el sol desde la altura h con seno de elevación m */
function trans(h, m, tb, o) { if (hit(h, m)) return o.fill(0); const L = far(h, m); let r = 0, a = 0, z = 0; const N = 10; for (let i = 0; i < N; i++) { const u = (i + .5) / N, t = L * u * u, dt = L * 2 * u / N, y = alt(h, m, t); r += Math.exp(-y / 8) * dt; a += Math.exp(-y / 1.2) * dt; z += ozo(y) * dt; } for (let k = 0; k < 3; k++) o[k] = Math.exp(-(BR[k] * r + ME * tb * a + BO[k] * z)); return o; }
const T0 = [0, 0, 0], MC = [1, 1.02, 1.10];
function rad(dy, c, sy, tb, o) { // dy: seno de elevación de la mirada, c: coseno con el sol, sy: seno de elevación del sol
  const h = .06, L = Math.min(far(h, dy), 400), N = 24, pr = 3 / (16 * Math.PI) * (1 + c * c), g = .78, pm = 3 / (8 * Math.PI) * ((1 - g * g) * (1 + c * c)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * c, 1.5)); let r = 0, a = 0, z = 0; o.fill(0); const ms = Math.min(1, Math.max(0, sy * 3.2 + .32)) ** 2 * .050;
  for (let i = 0; i < N; i++) { const u = (i + .5) / N, t = L * u * u, dt = L * 2 * u / N, y = alt(h, dy, t), e = Math.exp(-y / 8), q = Math.exp(-y / 1.2) * tb, w = ozo(y); r += e * dt; a += q * dt; z += w * dt; trans(y, sy + (c - dy * sy) * t / RT, tb, T0); for (let k = 0; k < 3; k++) o[k] += Math.exp(-(BR[k] * r + ME * a + BO[k] * z)) * dt * (T0[k] * (BR[k] * e * pr + MS * q * pm) + ms * MC[k] * (BR[k] * e + MS * q)); } return o;
}

const LUT = `varying vec2 vUv;uniform vec3 uS;uniform float uTb;
const vec3 BR=vec3(5.802e-3,13.558e-3,33.1e-3),BO=vec3(.65e-3,1.881e-3,.085e-3);const float RT=6360.,RA=6440.;
float fa(float h,float m){float r=RT+h,b=r*m;return -b+sqrt(b*b-(r-RA)*(r+RA));}float al(float h,float m,float t){return sqrt((RT+h)*(RT+h)+t*t+2.*(RT+h)*m*t)-RT;}float oz(float h){return max(0.,1.-abs(h-25.)/15.);}
vec3 tr(float h,float m){float r=RT+h,b=r*m;if(m<0.&&b*b-(r-RT)*(r+RT)>0.)return vec3(0.);float L=fa(h,m);vec3 a=vec3(0.);for(int i=0;i<10;i++){float u=(float(i)+.5)/10.,t=L*u*u,d=L*2.*u/10.,y=al(h,m,t);a+=vec3(exp(-y/8.),exp(-y/1.2),oz(y))*d;}return exp(-(BR*a.x+4.44e-3*uTb*a.y+BO*a.z));}
void main(){float dy=max(vUv.y*vUv.y,.0005),A=vUv.x*3.14159265;float ch=sqrt(1.-dy*dy),sh=sqrt(max(0.,1.-uS.y*uS.y));float c=ch*sh*cos(A)+dy*uS.y;float h=.06,L=min(fa(h,dy),400.);const float g=.78;
float pr=.0596831*(1.+c*c),pm=.1193662*((1.-g*g)*(1.+c*c))/((2.+g*g)*pow(1.+g*g-2.*g*c,1.5));vec3 a=vec3(0.),o=vec3(0.);float ms=clamp(uS.y*3.2+.32,0.,1.);ms=ms*ms*.050;
for(int i=0;i<28;i++){float u=(float(i)+.5)/28.,t=L*u*u,d=L*2.*u/28.,y=al(h,dy,t);vec3 e=vec3(exp(-y/8.),exp(-y/1.2)*uTb,oz(y));a+=e*d;/* el sol visto desde el punto, con la curvatura de la Tierra */float sy=uS.y+(ch*sh*cos(A))*t/RT;o+=exp(-(BR*a.x+4.44e-3*a.y+BO*a.z))*d*(tr(y,sy)*(BR*e.x*pr+3.996e-3*e.y*pm)+ms*vec3(1.,1.02,1.10)*(BR*e.x+3.996e-3*e.y));}
gl_FragColor=vec4(o,1.);}`;

const VS = `varying vec3 vD;void main(){vD=normalize(position);vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`;
const FS = `varying vec3 vD;uniform vec3 uSun,uSunC,uGnd,uAmb,uUrb,uLuna,uFog;uniform vec3 uK,uAzul;uniform float uCal,uNieb,uCloud,uT,uNight,uDisc,uGris,uRayo,uVelo;uniform sampler2D uNoise,uLut;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float fb(vec2 p){vec4 a=texture2D(uNoise,p),b=texture2D(uNoise,p*3.13+.31);return a.r*.44+a.g*.26+b.g*.15+b.b*.09+b.a*.06;}
float hg(float c,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
void main(){vec3 d=normalize(vD);float y=max(d.y,.0),c=dot(d,uSun);
 float sh=length(uSun.xz),ch=length(d.xz);float ca=clamp(dot(d.xz,uSun.xz)/max(1e-4,sh*ch),-1.,1.);
 vec3 lim=texture2D(uLut,vec2(acos(ca)/3.14159265,sqrt(y)*.984+.008)).rgb*uK;                    // cielo limpio
 if(uDisc>-.5)lim*=mix(vec3(1.78,2.05,2.12),vec3(1.),uNight); // medido en fotos: el azul real es más claro y menos violeta
 lim+=uUrb*(exp(-y*6.5)*.93+.07)+uAzul*(.55+.45*y);                                                                 // resplandor de la ciudad
 float hz=exp(-y*6.);vec3 gris=uAmb*(.72+.5*y+.25*hz)*(1.+.5*pow(max(c,0.),6.)*(1.-uCloud));vec3 col=mix(lim,gris,uGris);
 if(uNight>.02){vec3 q=d*330.,g=floor(q);float s=h3(g);if(s>.9983){float r=length(fract(q)-.5);col+=mix(vec3(.75,.85,1.),vec3(1.,.86,.7),h3(g+7.))*smoothstep(.42,.0,r)*uNight*uNight*(.04+.55*pow(h3(g+3.),6.))*smoothstep(.05,.4,d.y)*(1.-uCloud);}
  float m=dot(d,uLuna);vec2 mq=vec2(dot(d,normalize(vec3(uLuna.z,0.,-uLuna.x))),d.y-uLuna.y);float md=smoothstep(.99994,.99996,m);col+=uNight*(1.-uGris)*(vec3(1.,.95,.86)*(md*(1.25-.6*texture2D(uNoise,mq*9.+.2).g)+pow(max(m,0.),900.)*.05+pow(max(m,0.),60.)*.012));}
 if(d.y>.004){ // nubes: cúmulos bajos y velo alto, en un plano curvado
  vec2 p=d.xz/(d.y+.10);float n=0.,a=0.;
  vec2 q=p*.034+vec2(uT*.00022,uT*.00009);vec2 w=(texture2D(uNoise,q*.7).rg-.5)*.055;n=fb(q+w);
  float cv=mix(.655,.33,pow(uCloud,.75));a=smoothstep(cv,cv+mix(.13,.22,uCloud),n);float fh=smoothstep(.004,.10,d.y);
  float n2=fb(q+w+normalize(uSun.xz+1e-4)*.0075);float gr=clamp((n-cv)*3.6,0.,1.),lz=clamp((n-n2)*7.+.62,0.,1.);
  float ph=hg(c,.72)*.55+.10;vec3 sol=uSunC*(ph*mix(.95,.18,gr*.85)*lz+.05*lz);vec3 amb=mix(uAmb*1.25,uAmb*.62,gr);
  vec3 cc=(sol*(1.-.93*uCloud*uCloud)+amb)+uUrb*2.6;cc=mix(cc,gris*mix(1.18,.66,smoothstep(cv,cv+.33,n)),uGris*.9);
  float ci=texture2D(uNoise,p*vec2(.011,.030)+uT*.00006).g*.6+texture2D(uNoise,p*vec2(.05,.12)+.4).b*.4;ci=smoothstep(.5,.95,ci)*uVelo*(1.-uGris);
  col=mix(col,uSunC*(.10+hg(c,.6)*.5)+uAmb*.9+uUrb,ci*fh*.5);
  col=mix(col,mix(cc,lim,exp(-d.y*16.)*.55),a*fh*.96);col+=uRayo*vec3(.75,.82,1.)*(.35+1.6*n*n);
  col+=uSunC*max(uDisc,0.)*(1.-a)*(smoothstep(.999955,.99998,c)*55.+pow(max(c,0.),2600.)*2.2)*(1.-uGris);}
 col=mix(col,uFog,exp(-max(d.y,0.)*mix(26.,9.,uGris))*mix(.45,.92,uGris));col=mix(col,uFog*(1.+.25*max(d.y,0.)),uNieb*mix(.97,.72,smoothstep(.1,.9,d.y)));col=mix(col,uFog*(1.+.2*max(d.y,0.)+.5*pow(max(c,0.),12.)),uCal*mix(.95,.60,smoothstep(0.,.8,d.y)));
 if(d.y<0.)col=mix(mix(col,uFog,.6),uGnd,smoothstep(0.,-.10,d.y));
 if(uDisc<0.){float l=dot(col,vec3(.2126,.7152,.0722));col=mix(l*vec3(1.03,1.,.955),col,mix(.34,.62,uNight));} // luz ambiente: el ojo se adapta y no ve las sombras tan azules
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
const st = THREE.MathUtils.smoothstep, L = (a, b, t) => a + (b - a) * t, lum = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;

export class Sky {
  constructor(renderer, scene, shadowSize = 4096) {
    this.r = renderer; this.scene = scene; this.day = 128; this.hour = 10.5; this.cloud = .18; this.sun = new THREE.Vector3(0, 1, 0); this.luna = new THREE.Vector3(.52, .62, .42).normalize(); this.calima = 0; this.vis = 4e4;
    const v = x => ({ value: x }), C = () => v(new THREE.Color()); this.lut = new THREE.WebGLRenderTarget(128, 72, { type: THREE.HalfFloatType, depthBuffer: false }); this.lut.texture.wrapS = this.lut.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.mL = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: LUT, uniforms: { uS: v(this.sun), uTb: v(1.6) }, depthTest: false, depthWrite: false }); this.qs = new THREE.Scene(); const qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mL); qm.frustumCulled = false; this.qs.add(qm); this.qc = new THREE.Camera();
    const u = this.u = { uSun: v(this.sun), uLuna: v(this.luna), uSunC: C(), uGnd: C(), uAmb: C(), uUrb: C(), uFog: C(), uCloud: v(.2), uT: v(0), uNight: v(0), uDisc: v(1), uK: v(new THREE.Vector3(...KC)), uAzul: C(), uGris: v(0), uNieb: v(0), uCal: v(0), uRayo: v(0), uVelo: v(.6), uNoise: U.uNoise, uLut: v(this.lut.texture) };
    const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: true });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; this.mesh.layers.set(1); scene.add(this.mesh);
    this.envScene = new THREE.Scene(); this.envMesh = new THREE.Mesh(this.mesh.geometry, mat); this.envMesh.frustumCulled = false; this.envScene.add(this.envMesh); this.pm = new THREE.PMREMGenerator(renderer);
    const l = this.light = new THREE.DirectionalLight(0xffffff, 3); l.castShadow = true; l.shadow.mapSize.set(shadowSize, shadowSize); l.shadow.bias = 0; l.shadow.normalBias = .05; this.ext = 130; l.layers.enableAll(); scene.add(l, l.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x554433, 0); this.hemi.layers.enableAll(); scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xffffff, .00011); this.fogMul = 1; this.som = new Sombras(this, renderer, scene, shadowSize); this.envK = '';
  }
  /** hora (de tarde) en que el sol queda a `g` grados sobre el horizonte ese día */
  sunsetAt(g) { const v = new THREE.Vector3(); for (let h = 22; h > 13; h -= .05) { sunDir(h, this.day, v); if (v.y > Math.sin(g * Math.PI / 180)) return h; } return 18; }
  set(hour, cloud, rain) {
    this.hour = hour; if (cloud !== undefined) this.cloud = cloud; this.rain = rain || 0; sunDir(hour, this.day, this.sun);
    const s = this.sun, e = Math.asin(s.y) * 180 / Math.PI, k = this.cloud, u = this.u, cal = u.uCal.value = this.calima, tb = 1.5 + 5 * cal, T = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0], z = [0, 0, 0], ch = Math.hypot(s.x, s.z); this.mL.uniforms.uTb.value = tb; this.e = e;
    const nieb = u.uNieb.value = 1 - st(this.vis, 350, 2600), gris = u.uGris.value = Math.max(st(k, .68, .97), nieb), dia = st(e, -7, 4); trans(.06, Math.max(s.y, -.012), tb, T); const up = st(e, -1.1, .6); // el disco se hunde en el horizonte
    rad(.03, s.y * .03, s.y, tb, a); rad(.03, ch * .94, s.y, tb, b); rad(.75, s.y * .75 + ch * .3, s.y, tb, z); // horizonte de lado, horizonte cerca del sol, alto
    const Esun = K * lum(T) * Math.max(0, s.y) * up, Ecl = Math.PI * K * (lum(z) * .75 + lum(a) * .25), Egr = Esun * .30 + Ecl * .75, urb = 1 - st(e, -6, 1); // iluminancia bajo nubes ≈ 30 %
    const amb = L(Ecl, Egr, gris) / Math.PI; // luminancia media del cielo
    this.night = 1 - st(e, -6, -.4); const n = this.night, crep = st(e, -10, -1.5) * (1 - st(e, 0, 7)), Z = u.uAzul.value.setRGB(.0045, .0075, .0150).multiplyScalar(1 - st(e, -9, -3)).add(_g.setRGB(.010, .027, .051).multiplyScalar(crep)), // hora azul: el ozono tiñe el crepúsculo
      U1 = u.uUrb.value.setRGB(.044, .029, .020).multiplyScalar(n * (1 + .55 * k)); u.uNight.value = 1 - st(e, -9, -3); u.uDisc.value = e > -1 ? 1 : 0;
    T.forEach((v, i) => { T[i] = v * KB[i]; a[i] *= KB[i]; b[i] *= KB[i]; z[i] *= KB[i]; }); u.uSunC.value.setRGB(...T).multiplyScalar(K * up); const cz = [.93, .98, 1.08], m = lum(z) || 1; u.uAmb.value.setRGB(...z.map((q, i) => L(q / m, cz[i], .35 + .65 * gris))).multiplyScalar(amb * (1 - .45 * Math.min(1, this.rain * 1.3) * gris)).add(_g.copy(U1).multiplyScalar(gris * .6)).add(_g.copy(Z).multiplyScalar(crep * .8)).add(_g.setRGB(.004, .006, .011).multiplyScalar(n)); if (cal) u.uAmb.value.lerp(_g.setRGB(1.25, .98, .66).multiplyScalar(amb), cal * .8);
    u.uCloud.value = k; u.uVelo.value = .35 + .65 * st(k, 0, .4); const F = u.uFog.value.setRGB(...a).multiplyScalar(K).lerp(_g.setRGB(.96, .99, 1.05).multiplyScalar(amb * .92), gris * .95); F.add(_g.copy(U1).multiplyScalar(.75)).add(_g.copy(Z).multiplyScalar(crep * .5)).add(_g.setRGB(.003, .005, .010).multiplyScalar(n)); if (cal) F.lerp(_g.setRGB(1.2, .93, .62).multiplyScalar(amb * 1.5), cal * .75);
    U.uBruS.value.setRGB(...b).multiplyScalar(K).sub(_g.setRGB(...a).multiplyScalar(K)).multiplyScalar(.8 * (1 - gris)); for (const c of ['r', 'g', 'b']) U.uBruS.value[c] = Math.max(0, U.uBruS.value[c]);
    // luz directa: el sol, atenuado por nubes; de noche, la luna
    const l = this.light, nub = (1 - gris) * (1 - .22 * k); this.moon = up < .02; const mx = Math.max(T[0], T[1], T[2], 1e-4); if (this.moon) { l.color.setRGB(.62, .74, 1); l.intensity = .13 * (1 - gris * .85) * n; } else { l.color.setRGB(T[0] / mx, T[1] / mx, T[2] / mx); l.intensity = K * mx * up * nub; }
    const Eh = Esun * nub + amb * Math.PI + crep * .06; u.uGnd.value.setRGB(.215, .19, .155).multiplyScalar(Eh / Math.PI).add(_g.copy(U1).multiplyScalar(.9)); // suelo medio iluminado
    U.uNight.value = n; U.uSomA.value = .20 * (1 - gris) * up; const hh = hour; U.uLit.value = n > .05 ? (hh > 17 ? L(.50, .13, Math.max(0, (hh - 22.5) / 1.5)) : hh < 6 ? .05 : .22) : 0; U.uSunDir.value.copy(this.moon ? this.luna : s); U.uSunCol.value.copy(l.color).multiplyScalar(this.moon ? .03 : l.intensity / 4.2);
    this.scene.fog.color.copy(F); this.scene.fog.density = (.000060 + .00007 * k + this.rain * .0005 + cal * .0007) * this.fogMul; if (this.vis < 24000) this.scene.fog.density = Math.max(this.scene.fog.density, 2.4 / Math.max(this.vis, 60) * (this.vis < 1500 ? .75 : .5));
    // exposición: el ojo compensa casi toda la diferencia de luz, pero un día cubierto sigue viéndose más apagado y la noche, noche
    const Em = (.45 * K * lum(T) * up * nub * (.3 + .7 * Math.max(0, s.y)) + amb * Math.PI) + crep * .06; this.exposure = L(Math.min(4.8, 1.72 / Math.pow(Math.max(Em, .02), .78)), 1.35, n) * (1 - .24 * this.rain * gris); this.Em = Em;
    // balance de blancos: la vista (y la cámara) se acomoda a medias a la luz naranja del sol bajo; por eso en las fotos la sombra de la tarde sale azulada
    const wb = (1 - st(e, 7, 30)) * up * (1 - gris) * .6, A = u.uAmb.value, qs = .45 * K * up * nub * (.3 + .7 * Math.max(0, s.y)), t0 = [T[0] * qs + A.r * Math.PI, T[1] * qs + A.g * Math.PI, T[2] * qs + A.b * Math.PI], tl = lum(t0) || 1; const wr = Math.max(.80, Math.min(1, Math.pow(tl / Math.max(t0[0], 1e-4), wb))); U.uWB.value.set(wr, 1.01, 1 / wr); // sólo de naranja a azul, sin virar a verde
    this.dirty = true;
  }
  /** luz ambiente (PMREM) a partir del propio cielo; sólo si ha cambiado de verdad, porque cuesta unos milisegundos */
  updateEnv() {
    if (!this.dirty) return; this.dirty = false; const u = this.u, k = `${(this.e * (Math.abs(this.e) < 8 ? 4 : 1.5)).toFixed(0)},${(this.cloud * 25).toFixed(0)},${(this.rain * 8).toFixed(0)},${(this.calima * 10).toFixed(0)},${(u.uNieb.value * 8).toFixed(0)}`; if (k === this.envK) return; this.envK = k;
    const r = this.r, tm = r.toneMapping, d = u.uDisc.value, rt = r.getRenderTarget(); r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(this.lut); r.render(this.qs, this.qc); r.setRenderTarget(rt); u.uDisc.value = -1; const t = this.pm.fromScene(this.envScene, 0, .1, 200); u.uDisc.value = d; r.toneMapping = tm; if (this.env) this.env.dispose(); this.env = t; this.scene.environment = t.texture; this.scene.environmentIntensity = 1.75 * (1 - .05 * st(this.e, 12, 35) * (1 - u.uGris.value)); // al sol fuerte la sombra es más honda (en las fotos, unas 8 veces menos luz que al lado)
  }
  /** relámpago: k 0..1 */
  rayo(k) { this.u.uRayo.value = k * .5; this.hemi.intensity = k * 1.1; this.hemi.color.setRGB(.75, .84, 1); this.hemi.groundColor.setRGB(.3, .33, .4); }
  follow(cam, dir, t) { this.u.uT.value = t; this.mesh.position.copy(cam); this.som.sigue(cam, dir); }
}

/** Sombras en caché. Lo quieto (edificios, árboles, mobiliario) se dibuja en un mapa propio sólo cuando el jugador avanza unos metros, llega una tesela o se
    mueve el sol; en cada fotograma se copia ese mapa y se le añaden encima coches, gente y el jugador. Un segundo mapa amplio, también en caché, da sombra a lo lejano. */
class Sombras {
  constructor(sky, r, scene, N) {
    this.sky = sky; this.r = r; this.scene = scene; this.N = N; this.NF = Math.min(2048, N); this.fijas = 0; this.c = new THREE.Vector3(1e9, 0, 0); this.s = new THREE.Vector3(); this.t = 0; this.firma = ''; this.sucia = true; this.moviles = new Set(); this.root = { visible: true, layers: { test: () => false }, children: [] };
    const mk = n => { const d = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return new THREE.WebGLRenderTarget(n, n, { depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); };
    this.A = mk(N); this.B = mk(N); this.F = mk(this.NF); this.A.depthTexture.compareFunction = null; for (const t of [this.A, this.B, this.F]) r.initRenderTarget(t); U.uSomN.value = this.B.depthTexture; U.uSomF.value = this.F.depthTexture; const sm = r.shadowMap, base = sm.render; sm.render = (l, sc, cam) => { if (sc !== scene || !sm.needsUpdate || !l.length) return; this.dibuja(l, cam, (a, root) => { sm.needsUpdate = true; base.call(sm, a, root, cam); }); sm.needsUpdate = false; };
  }
  /** centra el mapa delante de la cámara; el centro sólo salta cuando se aleja, ajustado a texel para que no tiemble */
  sigue(cam, dir) {
    const k = this.sky, e = k.ext, s = k.moon ? k.luna : k.sun, x = cam.x + dir.x * e * .6, z = cam.z + dir.z * e * .6; this.t++; const f = this.scene.children.length + ',' + (this.ver ? this.ver() : 0); if (f !== this.firma) { this.firma = f; this.pend = true; }
    const d = Math.hypot(x - this.c.x, z - this.c.z); if (d > e * .11 || Math.abs(cam.y - this.c.y) > 6 || this.s.dot(s) < .9999985 || (this.pend && this.t > 24)) { this.sucia = true; this.pend = false; this.t = 0; this.c.set(x, cam.y, z); this.s.copy(s); this.coloca(); }
  }
  coloca() {
    const k = this.sky, l = k.light, e = k.ext, eF = this.eF = e * 4.2, s = this.s, v = _v.set(s.x, Math.max(.07, s.y), s.z).normalize(); _m.lookAt(v, _0, _up); _q.setFromRotationMatrix(_m); const tx = 2 * eF / this.NF; // el paso del mapa lejano es múltiplo del cercano
    _c.set(this.c.x, this.c.y - 2, this.c.z).applyQuaternion(_qi.copy(_q).invert()); _c.x = Math.round(_c.x / tx) * tx; _c.y = Math.round(_c.y / tx) * tx; _c.applyQuaternion(_q); l.target.position.copy(_c); l.position.copy(_c).addScaledVector(v, 700); l.updateMatrixWorld(); l.target.updateMatrixWorld();
    U.uSom2.value.set(0, 0, 0, e / eF); U.uSomP.value.set(this.N, this.NF, .10 / 1400, (.35 + 1.1 * eF / this.NF * 2) / 1400);
  }
  orto(e) { const c = this.sky.light.shadow.camera; c.left = c.bottom = -e; c.right = c.top = e; c.near = 1; c.far = 1401; c.updateProjectionMatrix(); }
  dibuja(luces, cam, base) {
    const sh = this.sky.light.shadow, r = this.r, gl = r.getContext(), mov = this.moviles; if (this.sucia) {
      this.sucia = false; this.fijas++; this.root.children = this.scene.children.filter(o => !mov.has(o)); sh.map = this.F; this.orto(this.eF); base(luces, this.root); this.orto(this.sky.ext); sh.map = this.A; base(luces, this.root);
    }
    const st = r.state, fa = r.properties.get(this.A).__webglFramebuffer; r.initRenderTarget(this.B); st.setScissorTest(false); st.bindFramebuffer(gl.READ_FRAMEBUFFER, fa); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, r.properties.get(this.B).__webglFramebuffer); st.buffers.depth.setMask(true); st.buffers.color.setMask(true); const N = this.N; gl.blitFramebuffer(0, 0, N, N, 0, 0, N, N, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    this.root.children = [...mov]; sh.map = this.B; const cl = r.clear; r.clear = () => {}; base(luces, this.root); r.clear = cl; st.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
}
const _g = new THREE.Color(), _v = new THREE.Vector3(), _0 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _c = new THREE.Vector3();
