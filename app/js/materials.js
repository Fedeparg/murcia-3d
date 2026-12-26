// Materiales del mundo. Las texturas (data/t) se cargan en una matriz de capas: color+altura y normales.
import * as THREE from 'three';
import { capas } from './capas.js';
import { CALLE_P } from './calzada.js';

export const U = { // uniformes compartidos por todos los materiales
  uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uLit: { value: 0 }, uWind: { value: 1 },
  uBase: { value: null }, uFino: { value: null }, uAlb: { value: null }, uNor: { value: null }, uNoise: { value: null }, uNear: { value: null }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uLamp: { value: null }, uLampP: { value: new THREE.Vector4(0, 0, 1, 0) }, // luz artificial: textura cenital alrededor del jugador
  uSomN: { value: null }, uSomF: { value: null }, uSom2: { value: new THREE.Vector4(0, 0, 0, .2) }, uSomP: { value: new THREE.Vector4(2048, 2048, .0002, .0012) }, uSomA: { value: 0 }, uWB: { value: new THREE.Vector3(1, 1, 1) }, // sombras: cerca y lejos (sky.js)
  uCalle: { value: null }, uCalleP: { value: new THREE.Vector4(1e9, 1e9, 1, 0) }, // mapa de calles (calzada.js)
  uBruS: { value: new THREE.Color(0, 0, 0) }, // resplandor del sol en la bruma
};
export const CAPAS = ['asfalto', 'corteza', 'piedra', 'cesped', 'tierra', 'hormigon', 'balasto', 'arena', 'enfoscado', 'ladrillo', 'teja', 'baldosin', 'seto']; // las aceras y losas se dibujan en el sombreador
const lin = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
const pal = (name, a) => `vec3 ${name}(int i){${a.map((h, i) => (i < a.length - 1 ? `if(i==${i})return ${lin(h)};` : `return ${lin(h)};`)).join('')}}\n`;

// Bruma y sombras comunes a todos los materiales. Con SOM2 (lo pone `comun`) hay dos mapas de sombra (cerca nítido, lejos amplio) con
// comparación por hardware y filtro de tienda 5×5, y la bruma se tiñe de sol al mirarlo. El azul se extingue antes que el rojo: sierra azulada.
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{vec3 fT=exp(-pow(vec3(fogDensity*vFogDepth),vec3(1.12))*vec3(.80,1.,1.28));vec3 fC=fogColor;
#ifdef SOM2
vec3 fV=normalize(-vViewPosition*mat3(viewMatrix));fC+=uBruS*pow(max(dot(fV,uSunDir),0.),7.);
#endif
gl_FragColor.rgb=gl_FragColor.rgb*fT+fC*(1.-fT);}
#endif`;
const SOM_P = `#ifdef SOM2
#ifdef USE_SHADOWMAP
uniform highp sampler2DShadow uSomN,uSomF;uniform vec4 uSom2,uSomP;uniform float uSomA;float gSom=1.;
float som5(highp sampler2DShadow t,vec3 c,float N){vec2 uv=c.xy*N,b=floor(uv+.5),f=uv+.5-b;b=(b-.5)/N;vec2 w0=4.-3.*f,w2=1.+3.*f,o0=((3.-2.*f)/w0-2.)/N,o1=((3.+f)/7.)/N,o2=(f/w2+2.)/N;
return(w0.x*w0.y*texture(t,vec3(b+o0,c.z))+7.*w0.y*texture(t,vec3(b+vec2(o1.x,o0.y),c.z))+w2.x*w0.y*texture(t,vec3(b+vec2(o2.x,o0.y),c.z))+w0.x*7.*texture(t,vec3(b+vec2(o0.x,o1.y),c.z))+49.*texture(t,vec3(b+o1,c.z))+w2.x*7.*texture(t,vec3(b+vec2(o2.x,o1.y),c.z))+w0.x*w2.y*texture(t,vec3(b+vec2(o0.x,o2.y),c.z))+7.*w2.y*texture(t,vec3(b+vec2(o1.x,o2.y),c.z))+w2.x*w2.y*texture(t,vec3(b+o2,c.z)))/144.;}
float som3(highp sampler2DShadow t,vec3 c,float N){vec2 uv=c.xy*N,b=floor(uv+.5),f=uv+.5-b;b=(b-.5)/N;vec2 w0=3.-2.*f,w1=1.+2.*f,o0=((2.-f)/w0-1.)/N,o1=(f/w1+1.)/N;return(w0.x*w0.y*texture(t,vec3(b+o0,c.z))+w1.x*w0.y*texture(t,vec3(b+vec2(o1.x,o0.y),c.z))+w0.x*w1.y*texture(t,vec3(b+vec2(o0.x,o1.y),c.z))+w1.x*w1.y*texture(t,vec3(b+o1,c.z)))/16.;}
float som2(vec3 c){vec2 q=abs(c.xy-.5);float k=1.-smoothstep(.45,.49,max(q.x,q.y)),s=1.,l=1.;if(c.z>=1.)return 1.;if(k>0.)s=som5(uSomN,vec3(c.xy,c.z-uSomP.z),uSomP.x);
if(k<1.){vec2 f=(c.xy-.5)*uSom2.w+uSom2.xy;q=abs(f);float e=1.-smoothstep(.40,.49,max(q.x,q.y));if(e>0.)l=mix(1.,som3(uSomF,vec3(f+.5,c.z+uSom2.z-uSomP.w),uSomP.y),e);}return mix(l,s,k);}
#endif
#ifndef SOMSOL
uniform vec3 uSunDir;
#endif
uniform vec3 uBruS;
#endif
`;
THREE.ShaderChunk.shadowmap_pars_fragment = SOM_P + THREE.ShaderChunk.shadowmap_pars_fragment.replace('shadowCoord.z += shadowBias;', 'shadowCoord.z += shadowBias;\n#ifdef SOM2\nreturn gSom=som2(shadowCoord.xyz);\n#endif\n');
// lo que da sombra tapa además parte del cielo: la luz ambiente baja un poco dentro de la sombra (uSomA; cero con cielo cubierto y de noche)
THREE.ShaderChunk.lights_fragment_end = `#if defined(SOM2) && defined(USE_SHADOWMAP) && defined(RE_IndirectDiffuse)
{float sA=1.-uSomA*(1.-gSom);irradiance*=sA;iblIrradiance*=sA;}
#endif
` + THREE.ShaderChunk.lights_fragment_end;
/** añade a un material estándar las sombras de dos alcances y la bruma con sol */
export function comun(m) {
  if (!m || m.userData.comun || !m.isMeshStandardMaterial) return m; m.userData.comun = true; const old = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => { if (old) old.call(m, s, r); for (const k of ['uSomN', 'uSomF', 'uSom2', 'uSomP', 'uSomA', 'uBruS', 'uSunDir']) s.uniforms[k] = U[k]; s.fragmentShader = '#define SOM2\n' + (/uniform[^;]*uSunDir/.test(s.fragmentShader) ? '#define SOMSOL\n' : '') + s.fragmentShader; };
  const k0 = key(); m.customProgramCacheKey = () => 'C' + k0; return m;
}

// Los SpotLight del juego son faros de cruce: haz con corte horizontal un poco por encima del eje, para que no alumbren las copas de los árboles
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace('light.color = spotLight.color * spotAttenuation;', 'vec3 arr = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; light.color = spotLight.color * spotAttenuation * mix(.03, 1., smoothstep(.075, .035, dot(arr, spotLight.direction - light.direction)));');

function rnd(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function noise(N, cells, seed) { const r = rnd(seed), g = new Float32Array(cells * cells).map(() => r()), o = new Float32Array(N * N), s = cells / N; for (let y = 0; y < N; y++) { const fy = y * s, j = fy | 0, v = fy - j, vv = v * v * (3 - 2 * v), j1 = (j + 1) % cells; for (let x = 0; x < N; x++) { const fx = x * s, i = fx | 0, u = fx - i, uu = u * u * (3 - 2 * u), i1 = (i + 1) % cells, a = g[j * cells + i], b = g[j * cells + i1], c = g[j1 * cells + i], d = g[j1 * cells + i1]; o[y * N + x] = (a + (b - a) * uu) * (1 - vv) + (c + (d - c) * uu) * vv; } } return o; }

async function pixels(url, S, onBytes) { const r = await fetch(url); if (!r.ok) throw new Error(url); const b = await r.blob(); if (onBytes) onBytes(b.size); const im = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = document.createElement('canvas'); c.width = S || im.width; c.height = S || im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height); }
export async function loadTextures(base, S = 1024, aniso = 8, onBytes) {
  const n = CAPAS.length, A = new Uint8Array(S * S * 4 * n), B = new Uint8Array(S * S * 2 * n), rel = [3, 12, 16, 9, 10, 4, 14, 6, 4, 8, 30, 4, 14];
  await capas(CAPAS.map((k, l) => ({ url: new URL(base + k, location.href).href, rel: rel[l] })), S, onBytes, (l, a, b) => { A.set(a, l * S * S * 4); B.set(b, l * S * S * 2); });
  const mk = (d, f, cs) => { const t = new THREE.DataArrayTexture(d, S, S, n); t.format = f; t.colorSpace = cs; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; return t; };
  U.uAlb.value = mk(A, THREE.RGBAFormat, THREE.SRGBColorSpace); U.uNor.value = mk(B, THREE.RGFormat, THREE.NoColorSpace);
  const M = 256, d2 = new Uint8Array(M * M * 4), a = noise(M, 8, 11), b = noise(M, 32, 12), c = noise(M, 64, 13), d = noise(M, 128, 14); for (let i = 0; i < M * M; i++) { d2[4 * i] = a[i] * 255; d2[4 * i + 1] = b[i] * 255; d2[4 * i + 2] = c[i] * 255; d2[4 * i + 3] = d[i] * 255; }
  const nz = new THREE.DataTexture(d2, M, M); nz.wrapS = nz.wrapT = THREE.RepeatWrapping; nz.minFilter = THREE.LinearMipmapLinearFilter; nz.magFilter = THREE.LinearFilter; nz.generateMipmaps = true; nz.needsUpdate = true; U.uNoise.value = nz;
  U.uLamp.value = new THREE.DataTexture(new Uint8Array(4), 1, 1); U.uLamp.value.needsUpdate = true;
}

function patch(m, key, fn) { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); fn(s); }; m.customProgramCacheKey = () => key; return m; }
const VW = 'varying vec3 vW;\n', VWS = 'vW=(modelMatrix*vec4(transformed,1.)).xyz;\n', TX = 'precision highp sampler2DArray;uniform sampler2DArray uAlb,uNor;uniform sampler2D uNoise;\n';
const RC = "#include <roughnessmap_fragment>", MC = '#include <metalnessmap_fragment>', NC = '#include <normal_fragment_maps>', EC = '#include <emissivemap_fragment>';
/** farolas y faros: iluminan cualquier material estándar a partir de la textura cenital */
export const LAMP_P = `uniform sampler2D uLamp;uniform vec4 uLampP;uniform float uNight;vec3 lampAt(vec3 w,vec3 n){if(uNight<.02)return vec3(0.);vec2 q=(w.xz-uLampP.xy)*uLampP.z+.5;vec2 b=smoothstep(.5,.44,abs(q-.5));float k=b.x*b.y;if(k<=0.)return vec3(0.);vec4 L=texture2D(uLamp,q);float h=w.y-uLampP.w-L.a/max(1e-4,dot(L.rgb,vec3(.33)));return L.rgb*uNight*k*mix(.46,1.,max(n.y,0.))*exp(-max(0.,h-5.)*.20-max(0.,h-9.5)*.75+min(0.,h+1.5)*.6);}\n`;

// ======================= SUELO =======================
export function groundMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0 });
  return patch(m, 'suelo', s => {
    s.vertexShader = 'attribute vec4 cls;flat varying vec2 vC;' + VW + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=cls.xy;' + VWS);
    s.fragmentShader = TX + `uniform sampler2D uBase,uFino;uniform float uWet,uTime;flat varying vec2 vC;` + VW + LAMP_P + CALLE_P + `uniform vec3 uSunCol;float gB=.045,gR=.95,gM=0.,gMj=0.;vec2 gN=vec2(0.);vec3 gE=vec3(0.);
float h21(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
vec3 orto(vec3 b){float l=dot(b,vec3(.3,.55,.15));return pow(b/max(l,.02),vec3(1.4))*vec3(1.05,1.,1.13)*pow(l,1.12)*.80;} // la ortofoto está más clara y lavada que el suelo visto de pie (cotejado con 750 panorámicas)
const vec4 PZ[2]=vec4[2](vec4(822.,-212.,33.,2.),vec4(573.,-550.,46.,2.)); // Romea y Libertad (losas naturales con cintas crema)
vec4 S(float L,vec2 p,out vec2 n){n=texture(uNor,vec3(p,L)).xy*2.-1.;return texture(uAlb,vec3(p,L));}\n` + s.fragmentShader
      .replace('#include <map_fragment>', `
{ int c=int(vC.x+.5);bool kerb=vC.y>.5;vec2 p=vW.xz;vec2 n;float r=.9,k=1.;vec3 A;float H;float d=length(vW-cameraPosition);
  vec4 n1=texture2D(uNoise,p*.0137),n2=texture2D(uNoise,p*.0031+.37),n3=texture2D(uNoise,p*.11);
  vec2 dx=dFdx(p),dy=dFdy(p);float fw=max(length(dx),length(dy)),cer=smoothstep(34.,9.,d),am=.35;             // cer: detalle fino, sólo de cerca · am: hondura del relieve en el color
  Calle C;if(!kerb&&(c<=3||c==11||c==12||c==13)&&d<100.)C=calle(p);else{C.ok=false;C.ac=C.fi=0;C.sd=C.tono=.5;C.ax=vec2(1.,0.);C.la=9.;C.s=0.;C.H=0.;C.nl=0.;C.via=0.;C.lw=3.;C.ej=0.;}
  if(c==13){if(C.ok&&C.ac==7&&abs(C.la)-C.H<9.)c=2;else C.ok=false;}                                            // el paseo del río llega hasta las fachadas
  if(c==0&&C.ok&&C.fi>0&&C.fi<3)c=C.fi==1?20:12;                                                              // caminos de hormigón y de tierra
  float u=abs(C.la)-C.H;vec2 q0=C.ok?vec2(C.s,C.la):p;                                                         // u: metros al bordillo (negativo en la calzada)
  if(kerb){vec2 q=vec2(vW.x+vW.z,vW.y*1.3);vec4 a=S(5.,q*.55,n);A=mix(vec3(.40,.375,.33),a.rgb,.5)*vec3(.78,.76,.72)*(.86+.28*n3.g);H=a.a;float j=abs(fract(q.x)-.5);A*=mix(.62,1.,smoothstep(.0,.012+fw,.5-j));if(vC.y>1.5)A*=.55;r=.85;k=.6;}
  else if(c==0||c==11){vec2 m2;vec4 a=S(0.,p*.42,n),b=S(0.,p.yx*.293+.3,m2);float gr=mix(dot(a.rgb,vec3(.33))/.1036,dot(b.rgb,vec3(.33))/.1036,.45);H=.8;am=0.;n=(n+m2)*.5;
    vec4 v=C.ok&&c==0?texture2D(uNoise,vec2(C.s*.0045,C.la*.065)+C.sd*3.):n3;float viejo=smoothstep(.35,.75,C.tono),tn=c==11?.108:C.via>.5?mix(.066,.094,C.tono):mix(.077,.142,C.tono);if(c==0)tn=mix(.098,tn,C.ok?smoothstep(11.,7.,u):0.);A=tn*mix(vec3(1.,1.,.93),vec3(1.),C.via)*max(mix(1.,gr,1.05+.40*cer),.25)*(.90+.12*n1.g+.08*n2.g);     // gris neutro; cada calle, el tono de la ortofoto
    if(C.fi==3){float t=.25+.5*smoothstep(.3,.7,n3.g*.5+n1.r*.5);A=mix(A,vec3(.205,.186,.155),t*(.45+.55*smoothstep(1.4,.1,-u)));} // asfalto viejo de huerta, comido de tierra
    if(C.ok&&c==0){float fl=C.nl>0.?(C.la+C.ej)/C.lw+C.nl*.5:0.;                                                // carril (fraccionario)
      if(C.nl>0.&&fl>0.&&fl<C.nl){float e=(fract(fl)-.5)*C.lw;float tr=exp(-pow((abs(e)-.80)/.30,2.)),go=exp(-pow(e/.40,2.));float m=.35+1.3*v.r;A*=1.+(.085*tr*(.4+viejo)-.17*go*(C.lw>2.4?1.:.4))*m;                                // roderas pulidas y goteo de aceite
        float jl=abs(abs(fract(fl+.5)-.5)*C.lw-.17+.02*(n3.r-.5));if(C.nl>1.)A*=1.-.30*viejo*clamp((.011-jl)/fw+.5,0.,1.)*min(1.,.022/fw);}                  // junta de extendido
      vec2 ce=vec2(floor(C.s/8.5),floor(fl+20.));float h=h21(ce+floor(C.sd*127.)*3.7);if(h<.05+.16*viejo){vec2 o=vec2(h21(ce+1.3),h21(ce+7.1)),L=vec2(mix(.5,3.4,o.x*o.x),mix(.35,1.25,o.y)),e=abs(vec2(C.s-(ce.x+.5)*8.5-(o.y-.5)*1.4,(fract(fl)-.5)*max(C.lw,2.4)-(o.x-.5)*.6))-L;
        float sd=max(e.x,e.y),in_=clamp(.5-sd/fw,0.,1.);A*=mix(1.,o.x>.6?1.13:.80,in_);A*=1.-.34*clamp((.014-abs(sd+.4*(n3.b-.5)*.06))/fw+.5,0.,1.)*min(1.,.028/fw);}               // parches rectos, a escuadra con la calle
      float z=floor(C.s/41.),hz=h21(vec2(z,floor(C.sd*127.)+5.));if(hz<.34&&C.via<.5){float e=abs(C.s-(z+.25+hz)*41.-C.la*(hz-.17)*.5)-.24;A*=mix(1.,.84,clamp(.5-e/fw,0.,1.));A*=1.-.30*clamp((.012-abs(e))/fw+.5,0.,1.)*min(1.,.024/fw);}  // zanjas
      float po=smoothstep(.60,.05,-u+.45*(n3.g-.5));A=mix(A,vec3(.140,.128,.108),po*.38*(1.-C.via));                                                          // polvo en la cuneta
      float tz=floor(C.s/27.),ht=h21(vec2(tz,floor(C.sd*127.)+9.));if(ht>.38&&C.via<.5&&C.H>2.3){vec2 mf=vec2(C.s-(tz+.5)*27.-(ht-.6)*14.,C.la-(fract(ht*9.7)-.5)*(C.H-1.)*1.3);float md=length(mf);if(md<.44){float rg=clamp((md-.325)/fw+.5,0.,1.);vec2 g=abs(fract(mf*11.)-.5);float pt=mix(.55,step(.28,max(g.x,g.y)),cer);
        vec3 ti=mix(mix(vec3(.050,.047,.044),vec3(.105,.10,.094),pt),vec3(.115,.108,.098),rg);float bo=clamp((.43-md)/fw+.5,0.,1.);A=mix(A,ti,bo);A*=1.-.6*clamp((.012-abs(md-.33))/fw+.5,0.,1.);r=mix(r,.6,bo*(1.-rg));gM=.35*(1.-rg);k=.3;}}}
    if(C.ok&&c==0&&C.fi==0&&C.via<.5&&C.H>2.2){float sz=floor(C.s/29.),sh=h21(vec2(sz,floor(C.sd*127.)+3.+step(0.,C.la)*11.));if(sh<.8){vec2 e=vec2(C.s-(sz+.2+sh*.7)*29.,u+.21),q=abs(e)-vec2(.36,.15);float sd=max(q.x,q.y),i_=clamp(.5-sd/fw,0.,1.);            // sumideros: rejilla de fundición contra el bordillo, y el cerco sucio
      float ba=mix(.45,step(.42,fract(e.x*13.)),cer);A*=1.-.22*smoothstep(.9,.1,length(e*vec2(.8,1.6)));A=mix(A,mix(vec3(.012),vec3(.088,.082,.074),ba),i_);A*=1.-.4*clamp((.014-abs(sd))/fw+.5,0.,1.)*min(1.,.028/fw);r=mix(r,.65,i_);}}
    float cr=abs(n1.b*.55+n3.r*.30+n3.b*.15-.5);A*=1.-.30*clamp((.0045-cr)/max(fwidth(cr),1e-4)+.5,0.,1.)*smoothstep(.55,.70,n2.b)*(c==11?.5:viejo)*smoothstep(60.,20.,d);                      // grietas
    if(C.ok&&c==0){A*=.94+.12*v.g;A*=1.-.10*smoothstep(.52,.84,v.b*.5+n1.g*.5);}else A*=1.-.18*smoothstep(.60,.80,n3.g*.5+n1.r*.5);
    if(cer>.05){vec2 z=p*4.6,ce=floor(z);float h=h21(ce+3.3),ra=.035+.065*fract(h*71.);if(C.via<.5&&h<.05+.30*viejo){vec2 o=(vec2(fract(h*37.),fract(h*113.))-.5)*.7;float e=length((fract(z)-.5-o)*vec2(1.,.8+.5*fract(h*53.)));A*=1.-.45*clamp((ra-e)/max(fw*4.6,.02)+.3,0.,1.)*cer;}} // chinas perdidas
    k*=.75;r=max(r,.55);}
  else if(c==1||c==2){ // aceras: piezas a escuadra con la calle; el tipo cambia por calles
    vec2 m2;vec4 a=S(5.,q0*.50,n);float g=dot(a.rgb,vec3(.33))/.373;H=.8;am=0.;float ti=fract(C.sd*7.31+h21(floor((p+n2.rg*20.)/900.))*.0),v=max(u,0.);vec3 cr=vec3(.395,.350,.285),rj=vec3(.275,.130,.100);int ac=C.ac>0?C.ac:ti<.42?1:ti<.60?2:ti<.82?3:4;vec2 t=vec2(.60,.40);vec3 K=cr;float ju=.0035,des=0.,var_=.10;k=.35;float pz=0.;if(c==2)for(int i=0;i<2;i++){vec2 e=p-PZ[i].xy;if(dot(e,e)<PZ[i].z*PZ[i].z){pz=PZ[i].w;float a=i==0?-.12:.62;q0=vec2(e.x*cos(a)+e.y*sin(a),-e.x*sin(a)+e.y*cos(a));C.ok=true;v=0.;ac=-1;}}  // plazas con pavimento propio, visto en foto
    if(!C.ok){t=vec2(.40);K=vec3(.27,.25,.22);}
    else if(ac==7){t=vec2(.20,.10);des=.5;ju=.004;var_=.16;K=mix(vec3(.285,.272,.285),vec3(.205,.236,.290),smoothstep(.05,-.05,abs(C.la-1.4-1.3*sin(C.s*.11))-.55));} // adoquín gris azulado con franjas azules (paseo del río)
    else if(pz>.5){des=.5;var_=.16;if(pz<1.5){t=vec2(.30,.15);K=vec3(.072,.078,.088);r=.55;}else{t=vec2(.75,.25);K=vec3(.262,.238,.205);r=.6;}k=.25;float l_=pz<1.5?6.4:8.2;vec2 b_=abs(fract(q0/l_)-.5)*l_;if(min(b_.x,pz<1.5?b_.y:9.)<.17){K=vec3(.40,.365,.30);des=0.;pz=0.;t=vec2(.34,.60);}}
    else if(c==2){t=vec2(.80,.40);des=.5;K=ac==2?vec3(.320,.250,.212):ac==1||ac==5?vec3(.350,.312,.262):vec3(.345,.328,.300);var_=.14;r=.7;k=.2;}
    else if(ac==1){float f=mod(C.s,4.8);if(v<.40||f<.60)K=rj;}                                                // crema con cenefa y bandas rojas
    else if(ac==2){if(fract(ti*5.)<.5){t=vec2(.20,.10);des=.5;ju=.0035;var_=.16;}else t=vec2(.40);K=v<.40?vec3(.300,.285,.260):vec3(.345,.200,.150);} // rojiza, de adoquín o de baldosa, con encintado gris
    else if(ac==5){t=vec2(.40);}                                                                                 // crema lisa
    else if(ac==6){t=vec2(3.,12.);K=vec3(.330,.312,.280);ju=.005;var_=.08;}                                       // solera de hormigón
    else if(ac==3){t=vec2(.20);K=vec3(.315,.300,.272);ju=.003;var_=.06;if(v<.40)K*=.86;}                        // gris de pastilla
    else{t=vec2(.20,.10);des=.5;K=vec3(.270,.257,.240);ju=.0045;var_=.20;if(v<.20)K=rj;}                         // adoquín
    vec2 z=vec2(q0.x,v>0.&&C.ok?v:q0.y)/t;z.x+=des*mod(floor(z.y),2.);vec2 ce=floor(z),f=(.5-abs(fract(z)-.5))*t;float h=h21(ce+floor(C.sd*127.)*1.7);
    float jc=max(clamp((ju-f.x)/fw+.5,0.,1.)*min(1.,2.*ju/fw),clamp((ju-f.y)/fw+.5,0.,1.)*min(1.,2.*ju/fw)),lej=smoothstep(min(t.y,.6)*1.2,min(t.y,.6)*.3,fw);
    A=K*mix(1.,g,.55)*(1.+(h-.5)*var_*lej);if(c==1&&h>.975)A*=1.22;if(pz>1.5)A*=mix(mix(vec3(.66,.69,.73),vec3(1.),step(.28,h)),vec3(1.12,1.01,.87),step(.78,h));                                             // alguna pieza repuesta, más clara
    if(c==1&&ac==3&&C.ok){vec2 e=abs(fract(z*2.)-.5)*.1;A*=1.-.16*clamp((.0045-(.05-max(e.x,e.y)))/fw+.5,0.,1.)*min(1.,.009/fw);}
    A*=1.-.42*jc;A*=(c==1?1.15:1.)*(.88+.24*n2.g);A*=1.-.17*smoothstep(.52,.80,n3.g*.45+n1.g*.55);                              // junta, tono y mugre
    if(c==1&&C.ok&&C.H>1.6){float sz=floor(C.s/9.),sh=h21(vec2(sz,floor(C.sd*127.)+21.+step(0.,C.la)*13.));if(sh>.42){float l_=sh>.86?.36:sh>.62?.27:.18;vec2 e=vec2(C.s-(sz+.2+fract(sh*17.)*.6)*9.,v-(.62+fract(sh*41.)*.9)),q=abs(e)-vec2(l_*(sh>.86?1.5:1.),l_);float sd=max(q.x,q.y),i_=clamp(.5-sd/fw,0.,1.);     // arquetas de luz, agua y telefonía: tapa de fundición o de hormigón con su cerco
      vec2 g_=abs(fract(e*14.)-.5);float hi=step(.35,fract(sh*23.));vec3 ta=hi>.5?mix(vec3(.10,.094,.086),vec3(.066,.061,.055),mix(.5,step(.3,max(g_.x,g_.y)),cer)):K*.80;A=mix(A,ta,i_);A*=1.-.45*clamp((.011-abs(sd))/fw+.5,0.,1.)*min(1.,.022/fw);r=mix(r,.62,i_*hi);}}
    vec2 cc=floor(p*2.6),cf=fract(p*2.6)-.5-(vec2(h21(cc),h21(cc+5.))-.5)*.8;if(h21(cc+9.)>.80)A*=1.-.30*clamp((.032-length(cf))/(fw*2.6)+.5,0.,1.)*cer;}   // chicles
  else if(c==3||c==26){vec4 a=S(0.,p*.42,n);A=mix(1.,dot(a.rgb,vec3(.33))/.1036,.6)*(c==26?vec3(.092,.091,.088):vec3(.205,.080,.058));H=.8;am=0.;A*=.84+.3*n1.g;k=.4;r=.88;}
  else if(c==4){vec4 a=S(3.,p*.42,n);vec2 m2;vec4 b=S(3.,p.yx*.121+.5,m2);A=mix(a.rgb,b.rgb,.4)*vec3(1.35,1.18,1.5);H=a.a;A=mix(A,vec3(dot(A,vec3(.33)))*vec3(1.5,1.3,.72),smoothstep(.45,.75,n1.r*.5+n2.g*.5)*.55);A*=.8+.4*n2.r;r=.95;}
  else if(c==10){vec4 a=S(3.,p*.8,n);A=vec3(.028,.115,.045)*(.8+1.2*a.g);H=a.a;k=.4;}
  else if(c==5||c==4||c==13){ // suelo sin edificar: la clase fina (1 m) y el tono salen de la ortofoto
    vec2 jt=(vec2(n3.g+n1.b,n3.r+n1.a)-1.)*2.6+(n3.ba-.5)*1.5;if(c==13){vec2 cl=(floor(q0/4.8)+.5)*4.8-q0;jt=vec2(cl.x,-cl.y);} /* pavimento: se decide por paños de 4,8 m, a escuadra */ int f=int(texture2D(uFino,(vec2(p.x+5000.,7500.-p.y)+jt)/2000.).r*255.+.5);vec3 bs=orto(pow(texture2D(uBase,vec2((vW.x+5000.)/10000.,(7500.-vW.z)/15000.)).rgb,vec3(2.2)));float bl=dot(bs,vec3(.3,.55,.15));
    if(c==4&&(f==0||f==2||f==5||f==7||f==9||f>10))f=f==5||f==0||f==11||f==12?10:1;if(c==13){vec3 ng=cross(dFdx(vW),dFdy(vW));if(f!=1&&f!=4||ng.y<.35*length(ng))f=3;} /* pilas, cantos y vientres de puente: siempre hormigón, aunque debajo haya hierba */if(c==5&&f==3&&n2.a>.72)f=9;
    vec3 K,T;float mz=.55;vec2 m2;vec4 a;r=.95;
    if(d>170.){T=vec3(1.);K=bs;n=vec2(0.);H=.5;} // de lejos manda la ortofoto: sin leer texturas de detalle
    else if(f==3||f==4){a=S(5.,q0*.5,n);T=vec3(mix(1.,dot(a.rgb,vec3(.33))/.373,.5));K=f==4?vec3(.265,.150,.108):vec3(.275,.252,.215);H=.8;am=0.;r=.86;k=.35;mz=f==4?.25:.45;vec2 z=q0/(f==4?vec2(.30):vec2(.60,.40)),e=(.5-abs(fract(z)-.5))*(f==4?vec2(.30):vec2(.60,.40));T*=1.+(h21(floor(z))-.5)*.10*smoothstep(.3,.08,fw);T*=1.-.36*max(clamp((.0035-e.x)/fw+.5,0.,1.),clamp((.0035-e.y)/fw+.5,0.,1.))*min(1.,.007/fw);}
    else if(f==14){a=S(0.,p*.42,n);vec4 b=S(0.,p.yx*.293+.3,m2);n=(n+m2)*.5;T=vec3(mix(dot(a.rgb,vec3(.33)),dot(b.rgb,vec3(.33)),.45)/.1036);K=mix(vec3(.128,.126,.116)*(.80+.24*n1.g+.16*n2.g),vec3(.200,.172,.132),smoothstep(.44,.72,n3.g*.5+n1.r*.5)*.6);H=.8;am=0.;mz=.25;k=.5;} // asfalto o solera gris fuera de la calzada, con tierra encima
    else if(f==1||f==6||f==10||f==13){a=S(3.,p*.42,n);vec4 b=S(3.,p.yx*.121+.5,m2);T=mix(a.rgb,b.rgb,.4)/vec3(.054,.077,.015);K=f==1?vec3(.075,.112,.030):f==6?vec3(.088,.108,.036):f==13?vec3(.070,.104,.030):vec3(.118,.116,.050);H=a.a;float sc=smoothstep(.42,.72,n1.r*.5+n3.g*.3+n2.g*.2);T=mix(T,vec3(dot(T,vec3(.33)))*vec3(1.75,1.35,1.5),sc*(f==1?.45:f==13?.25:.8));mz=f==1?.35:.5;
      if(f!=1){vec2 gn;vec4 g=S(4.,p*.5,gn);float cl=smoothstep(.55,.72,n3.r*.5+n1.g*.5)*(f==13?.35:1.);T=mix(T,g.rgb/vec3(.317,.217,.115)*vec3(1.9,1.35,1.9),cl*.75);n=mix(n,gn,cl);}}
    else if(f==2){a=S(4.,p*.5,n);T=a.rgb/vec3(.317,.217,.115);K=vec3(.170,.128,.084);H=a.a;float an=floor(h21(floor(p/420.))*6.)*.5236;vec2 dr=vec2(cos(an),sin(an));float s=dot(p,dr)*7.0+n1.g*.8;T*=.80+.28*sin(s);n+=dr*cos(s)*.55*smoothstep(70.,20.,d);k=1.2;mz=.6;}
    else if(f==9){a=S(7.,p*.45,n);vec4 b=S(6.,p*.9,m2);T=mix(a.rgb/vec3(.487,.362,.205),b.rgb/vec3(.163,.136,.110),.45);K=vec3(.250,.215,.168);H=a.a;n=mix(n,m2,.5);mz=.55;}
    else{ // tierra, pasto seco, matorral, bajo frutales, pinocha
      a=S(4.,p*.36,n);vec4 b=S(4.,p.yx*.083+.4,m2);T=mix(a.rgb,b.rgb,.45)/vec3(.317,.217,.115);H=a.a;K=f==5?vec3(.172,.123,.090):f==7?vec3(.128,.100,.062):f==8?vec3(.125,.088,.055):f==11?vec3(.135,.103,.068):f==12?vec3(.262,.217,.168):vec3(.176,.136,.100);k=1.25;
      vec2 gn;vec4 g=S(3.,p*.55,gn);float ve=f==5?.62:f==7?.50:f==8?.30:f==11?.80:f==12?.16:.46;float gm=smoothstep(1.-ve-.12,1.-ve+.16,n1.g*.45+n3.g*.35+n2.r*.2+(g.a-a.a)*.35);vec3 gt=g.rgb/vec3(.054,.077,.015);vec3 gk=f==7?vec3(.75,1.,.62):f==5?vec3(.66,.72,.54):f==11?vec3(1.20,1.07,.80):vec3(1.06,1.,.76);T=mix(T,mix(gt,vec3(dot(gt,vec3(.33))),.5)*gk,gm*.85);n=mix(n,gn,gm*.8);
      vec4 n5=cer>.02?texture2D(uNoise,p*.52):vec4(.5);T*=mix(1.,.62+.76*(n1.b*.6+n3.g*.4),.8);if(f!=8)T*=mix(vec3(1.),f==5||f==11?vec3(.42,.46,.40):vec3(.58,.57,.54),smoothstep(.60,.76,n3.b*.45+n5.g*.30+n1.a*.25)*(f==12?.35:.8)); // corros, hojarasca y matojo muerto
      if(f!=11){float pi=smoothstep(.74,.86,n5.a*.6+n5.b*.4)*cer;T=mix(T,vec3(1.75,1.72,1.7)*(f==12?.9:1.),pi*.7);} // cantos
      if(f==8){vec2 q=p*3.1;float ag=texture2D(uNoise,p*.9).a*.5+texture2D(uNoise,p.yx*1.7).b*.5;T*=mix(vec3(.72,.70,.68),vec3(1.55,1.18,.85),smoothstep(.38,.62,ag));}}
    float kl=dot(K,vec3(.3,.55,.15));vec3 tn=bs*mix(1.,kl/max(bl,.02),.35);A=min(T,vec3(3.2))*mix(K,tn,mz)*(.80+.40*n2.g);
    float lj=smoothstep(45.,170.,d);A=mix(A,bs*(.76+.42*n1.g)*mix(1.,dot(T,vec3(.33)),.5*(1.-lj)),lj);
    // desmontes del norte (A-7, A-30, Churra, La Alcayna): arcilla roja en capas, con el matorral agarrado en los rellanos. La ortofoto, desde arriba, apenas los ve
    float ny=inverseTransformDirection(normalize(vNormal),viewMatrix).y,rj=smoothstep(.93,.85,ny)*smoothstep(1500.,2600.,-vW.z)*(f==3||f==4?0.:1.);
    if(rj>.01){float yy=vW.y+n1.g*.7+n3.b*.3;vec2 sv=vec2(dot(p,vec2(.7,.7))*.012,yy*.16);float es=texture2D(uNoise,sv).g*.6+texture2D(uNoise,sv*vec2(3.,3.7)+.3).r*.4;vec3 ro=mix(vec3(.190,.104,.062),vec3(.365,.238,.150),smoothstep(.30,.72,es))*(.80+.40*texture2D(uNoise,vec2(sv.x*9.,yy*.9)).a);
      ro*=1.-.55*smoothstep(.055,.0,abs(es-.47)); // la sombra bajo cada estrato duro
      float mt=smoothstep(.54,.66,texture2D(uNoise,vec2(sv.x*5.,yy*.11)).b*.45+n3.r*.25+n1.a*.30+(ny-.80)*.5);ro=mix(ro,vec3(.125,.112,.058)*(.7+.6*n3.g),mt*.85);A=mix(A,ro,rj*.9);H=.8;}}
  else if(c==12){vec4 a=S(7.,p*.4,n);vec2 m2;vec4 b=S(7.,p.yx*.293,m2);A=mix(a.rgb,b.rgb,.4)/vec3(.4885,.3601,.2056)*vec3(.290,.245,.188);k=.6;am=.2;H=a.a;A*=.8+.4*n1.g;if(C.ok&&C.H>.9&&C.H<2.6){float e=(abs(C.la)-.78)/.30;A*=1.+.14*exp(-e*e)*(.5+n1.a);A=mix(A,vec3(.115,.118,.058)*(.7+.6*n3.r),smoothstep(.50,.72,n3.g*.6+n1.a*.4)*smoothstep(.40,.12,abs(C.la))*.75);}} // rodadas y lomo con hierba
  else if(c==20){vec4 a=S(5.,q0*.35,n);vec2 m2;vec4 b=S(5.,q0.yx*.113,m2);A=vec3(.262,.246,.216)*mix(1.,dot(a.rgb+b.rgb,vec3(.33))/.746,.6)*(.84+.32*n1.g);H=.8;am=0.;k=.5;r=.92; // losa de hormigón: juntas cada 5 m, rodadas y polvo
    float j=.5*5.-abs(fract(C.s/5.)-.5)*5.;A*=1.-.45*clamp((.010-j)/fw+.5,0.,1.)*min(1.,.02/fw);float cr=abs(n1.b*.55+n3.r*.30+texture2D(uNoise,p*.37).g*.15-.5);A*=1.-.4*clamp((.006-cr)/max(fwidth(cr),1e-4)+.5,0.,1.)*smoothstep(.45,.6,n2.b)*smoothstep(60.,20.,d);A=mix(A,vec3(.215,.180,.135),smoothstep(.9,.0,-u+.6*(n3.g-.5))*.6);A*=1.-.10*exp(-pow((abs(C.la)-.8)/.3,2.));}
  else if(c==15){vec4 a=S(7.,p*.5,n);A=a.rgb;H=a.a;}
  else if(c==14){vec4 a=S(6.,p*.8,n);A=a.rgb*1.15;H=a.a;k=1.3;}
  else if(c==17){vec4 a=S(5.,p*.4,n);A=a.rgb*vec3(.66,.64,.60);H=a.a;A*=.85+.3*n1.g;}
  else{A=c==18?vec3(.09,.40,.50):vec3(.070,.082,.045);H=.5;r=c==9?.16:.05;float t=uTime*.03;vec2 q=p*.09;vec4 w1=texture2D(uNoise,q+vec2(t,t*.6)),w2=texture2D(uNoise,q*2.7-vec2(t*1.6,t));n=(vec2(w1.b-w1.g,w2.a-w2.b))*(c==9?.085:.22);k=1.;if(c==9)A*=.85+.3*w1.r;if(c==18){float g=max(step(.96,fract(p.x*3.)),step(.96,fract(p.y*3.)));A*=1.-.25*g;}}
  if(inverseTransformDirection(normalize(vNormal),viewMatrix).y<-.3)A*=.42; // la panza de los puentes
  A*=1.-am*(1.-smoothstep(.0,.55,H))*smoothstep(60.,30.,d)*(c==9||c==18?0.:1.);
  float hard=(c==0||c==1||c==2||c==3||c==11||c==13||c==17||c==20)?1.:0.;float wet=uWet*(hard>.5?1.:.5);float pud=wet*hard*smoothstep(.50,.62,n2.g*.55+n1.r*.45+(.5-H)*.12);
  A*=1.-.48*wet;r=mix(r,.38,wet*.85);r=mix(r,.03,pud);n*=1.-pud;gMj=hard*max(pud,uWet*.42)*smoothstep(150.,90.,d); /* cuánto espeja: lo lee post.js en el alfa */
  gB=hard>.5?.13:.05;gR=r;gN=n*k*smoothstep(90.,14.,d);diffuseColor.rgb=A; }`)
      .replace(RC, 'float roughnessFactor=gR;').replace(MC, 'float metalnessFactor=gM;')
      .replace(NC, `{vec3 wn=inverseTransformDirection(normal,viewMatrix);if(vC.y>.5&&vC.y<1.5){vec3 t=normalize(vec3(-wn.z,0.,wn.x)+1e-5);wn+=t*gN.x+vec3(0.,-gN.y,0.);}else wn+=vec3(gN.x,0.,gN.y);normal=normalize((viewMatrix*vec4(normalize(wn),0.)).xyz);}`)
      .replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a=1.-gMj;').replace(EC, 'totalEmissiveRadiance+=diffuseColor.rgb*(lampAt(vW,vec3(0.,1.,0.))*1.4+uSunCol*gB);'); // gB: luz que rebotan las fachadas al sol; sin ella la calle en sombra de invierno sale negra. // el firme, visto al sesgo, devuelve más que una pared
  });
}
/** símbolos pintados en la calzada: 8×4 celdas de 128×256 (el sentido de la marcha es hacia arriba) */
function marksAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), W = 128, H = 256; let n = 0; const cell = f => { g.save(); g.translate((n % 8) * W, ((n / 8) | 0) * H); g.beginPath(); g.rect(1, 1, W - 2, H - 2); g.clip(); g.fillStyle = g.strokeStyle = '#fff'; f(); g.restore(); n++; };
  const P = (...a) => { g.beginPath(); for (let i = 0; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.closePath(); g.fill(); }, txt = (t, h = 236) => { g.font = '700 200px "Arial Narrow",Arial,sans-serif'; g.textBaseline = 'alphabetic'; const w = g.measureText(t).width; g.save(); g.translate(8, 128 + h / 2); g.scale(112 / w, h / 146); g.fillText(t, 0, 0); g.restore(); };
  const recta = x => { P(x - 9, 250, x + 9, 250, x + 9, 100, x - 9, 100); P(x - 34, 104, x + 34, 104, x, 6); }, giro = (x, s, y = 120) => { g.lineWidth = 17; g.beginPath(); g.moveTo(x, 250); g.lineTo(x, y + 40); g.quadraticCurveTo(x, y, x + s * 26, y - 14); g.stroke(); P(x + s * 14, y - 58, x + s * 22, y + 34, x + s * 82, y - 40); };
  cell(() => recta(64)); cell(() => giro(38, 1)); cell(() => giro(90, -1)); cell(() => { recta(42); giro(42, 1, 178); }); cell(() => { recta(86); giro(86, -1, 178); });
  cell(() => { P(4, 6, 124, 6, 64, 250); g.globalCompositeOperation = 'destination-out'; P(27, 26, 101, 26, 64, 178); }); cell(() => txt('STOP'));
  cell(() => { g.lineWidth = 9; for (const x of [27, 101]) { g.beginPath(); g.ellipse(x, 176, 21, 46, 0, 0, 7); g.stroke(); } g.lineWidth = 9; g.beginPath(); g.moveTo(27, 176); g.lineTo(46, 92); g.lineTo(88, 92); g.lineTo(62, 176); g.lineTo(27, 176); g.moveTo(62, 176); g.lineTo(42, 76); g.moveTo(34, 74); g.lineTo(52, 74); g.moveTo(101, 176); g.lineTo(84, 60); g.lineTo(98, 52); g.stroke(); });
  cell(() => txt('SOLO')); cell(() => txt('BUS')); cell(() => txt('TAXI'));
  cell(() => { g.fillStyle = '#c4322c'; g.beginPath(); g.ellipse(64, 128, 62, 126, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(64, 128, 48, 100, 0, 0, 7); g.fill(); g.fillStyle = '#26282a'; g.save(); g.translate(26, 176); g.scale(76 / 112, 1); g.font = '700 132px Arial,sans-serif'; const w = g.measureText('30').width; g.scale(112 / w, 1); g.fillText('30', 0, 0); g.restore(); });
  cell(() => { g.fillStyle = '#1c5fae'; g.fillRect(2, 2, 124, 252); g.lineWidth = 9; g.beginPath(); g.arc(60, 160, 30, .2, 4.4); g.stroke(); g.beginPath(); g.arc(56, 60, 10, 0, 7); g.fill(); g.beginPath(); g.moveTo(56, 74); g.lineTo(60, 146); g.lineTo(90, 146); g.lineTo(100, 200); g.stroke(); });
  cell(() => { g.beginPath(); g.arc(64, 36, 16, 0, 7); g.fill(); g.lineWidth = 16; g.beginPath(); g.moveTo(64, 60); g.lineTo(62, 140); g.lineTo(34, 236); g.moveTo(62, 140); g.lineTo(94, 236); g.moveTo(62, 74); g.lineTo(26, 130); g.moveTo(62, 74); g.lineTo(100, 120); g.stroke(); });
  cell(() => { g.fillStyle = '#4c4f50'; g.fillRect(2, 2, 124, 252); g.fillStyle = '#08090a'; for (let y = 14; y < 240; y += 26) for (const x of [14, 70]) g.fillRect(x, y, 44, 13); }); // imbornal
  cell(() => { g.fillStyle = '#5a5c5c'; g.fillRect(2, 2, 124, 252); g.fillStyle = '#3c3e3e'; for (let y = 16; y < 240; y += 30) for (let x = 12; x < 116; x += 15) if (((x + y) / 15 | 0) % 2) g.fillRect(x, y, 9, 18); g.strokeStyle = '#1d1e1e'; g.lineWidth = 5; g.strokeRect(5, 8, 118, 240); }); // registro
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = false; return t;
}
/** marcas viales, bordillos y carriles. uv.x: 1 blanco, 2 azul (ORA), 3 amarillo, 5 traviesa, 9 carril, 20 bordillo, 32+2·celda+u símbolo */
export function marksMaterial() {
  if (!U.uMarc) U.uMarc = { value: marksAtlas() }; const m = new THREE.MeshStandardMaterial({ roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  return patch(m, 'marcas', s => {
    s.vertexShader = 'varying vec2 vM;' + VW + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=uv;' + VWS);
    s.fragmentShader = TX + 'uniform sampler2D uMarc;uniform float uWet;varying vec2 vM;' + VW + LAMP_P + 'float mR=.7,mM=0.;vec2 mN=vec2(0.);\n' + s.fragmentShader
      .replace('#include <map_fragment>', `{vec4 n3=texture2D(uNoise,vW.xz*.021),n=texture2D(uNoise,vW.xz*.45);float d=length(vW-cameraPosition);if(vM.x>23.5&&vM.x<25.5){vec2 q=vec2(vM.x-24.,vM.y);float b=min(min(q.x,1.-q.x),min(q.y,1.-q.y));vec4 a=texture(uAlb,vec3(vW.xz*.7,b<.085?5.:4.));mN=(texture(uNor,vec3(vW.xz*.7,b<.085?5.:4.)).xy*2.-1.);diffuseColor.rgb=b<.085?a.rgb*vec3(.95,.92,.88)*mix(.6,1.,smoothstep(.0,.02,min(b,.085-b))):a.rgb*vec3(.50,.56,.62)*mix(.45,1.,smoothstep(.085,.2,b))*(.7+.5*n.g);mR=.93;}
      else if(vM.x>15.&&vM.x<31.){float w=max(fwidth(vM.y),.002);float j=smoothstep(.006+w,.0,.5-abs(fract(vM.y)-.5));vec4 a=texture(uAlb,vec3(vW.xz*.7,5.));mN=(texture(uNor,vec3(vW.xz*.7,5.)).xy*2.-1.);diffuseColor.rgb=a.rgb*vec3(1.02,.99,.94)*(.8+.3*n3.g)*mix(1.,.42,j);mR=.82;}
      else if(vM.x>7.&&vM.x<15.){diffuseColor.rgb=vec3(.42,.4,.38);mR=.32;mM=.9;}
      else if(vM.x>4.&&vM.x<7.){vec4 a=texture(uAlb,vec3(vW.xz*.7,5.));diffuseColor.rgb=a.rgb*(.75+.4*n.g);mR=.9;}
      else{vec4 a=texture(uAlb,vec3(vW.xz*.42,0.));mN=(texture(uNor,vec3(vW.xz*.42,0.)).xy*2.-1.)*.7;vec3 pt=vM.x<1.5?vec3(.66,.65,.615):vM.x<2.5?vec3(.05,.17,.48):vM.x<3.3?vec3(.74,.45,.06):vec3(.20,.40,.27);float al=1.,metal=0.;
        if(vM.x>31.){float q=vM.x-32.,cl=floor(q*.5+.001);vec2 f=clamp(vec2(q-2.*cl,vM.y),.004,.996);vec2 cc=vec2(mod(cl,8.),floor(cl/8.));vec2 u=vec2((cc.x+f.x)/8.,1.-(cc.y+1.-f.y)/4.);vec4 t=textureGrad(uMarc,u,dFdx(vec2(q/8.,vM.y/4.)),dFdy(vec2(q/8.,vM.y/4.)));al=t.a;if(al<.02)discard;pt=min(t.rgb/max(al,.05),vec3(1.));metal=step(13.5,cl);pt=mix(pt*vec3(.66,.65,.615),pt*.8,metal);}
        float w=smoothstep(.12,.5,a.a*.25+n.b*.35+.40-.38*n3.g)*al;if(metal>.5){diffuseColor.rgb=pt*(.7+.5*n.g);mR=.55;mM=.5;mN*=.2;}else{if(w<.35&&d<45.||al<.5)discard;diffuseColor.rgb=mix(a.rgb*1.4,pt*(.86+.2*n.a),mix(1.,w,.9)*.96);}}
      diffuseColor.rgb*=1.-.35*uWet;mR=mix(mR,.3,uWet*.7);mN*=smoothstep(60.,10.,d);}`)
      .replace(RC, 'float roughnessFactor=mR;').replace(MC, 'float metalnessFactor=mM;').replace(NC, 'normal=normalize(normal+(viewMatrix*vec4(mN.x,0.,mN.y,0.)).xyz);').replace(EC, 'totalEmissiveRadiance+=diffuseColor.rgb*lampAt(vW,vec3(0.,1.,0.));');
  });
}

// ======================= EDIFICIOS: ver fachadas.js
export { buildingMaterial } from './fachadas.js';
/** terreno lejano con ortofoto; se recorta donde ya hay tesela detallada */
export function farMaterial(tex, clip) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
  return comun(patch(m, 'lejos' + clip, s => {
    s.vertexShader = VW + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VWS);
    s.fragmentShader = 'uniform sampler2D uNear,uNoise;' + VW + '\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
{vec2 q=vec2((vW.x+5000.)/10000.,(-vW.z+7500.)/15000.);${clip === 1 ? 'if(texture2D(uNear,q).r>.5)discard;' : clip === 2 ? 'if(q.x>.002&&q.x<.998&&q.y>.002&&q.y<.998)discard;' : ''}
vec4 n=texture2D(uNoise,vW.xz*.011),n2=texture2D(uNoise,vW.xz*.05);diffuseColor.rgb*=(.8+.4*n.g)*(.86+.28*n2.g);float pin=smoothstep(.12,.03,diffuseColor.r)*step(diffuseColor.b,diffuseColor.g);diffuseColor.rgb*=mix(vec3(1.),vec3(.8,1.06,.86),pin);}`).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor*=.2;material.specularF90=.08;');
  }));
}
/** añade la luz de farolas y faros a un material estándar cualquiera (coches, personas, mobiliario, árboles) */
export function lampify(m) {
  if (!m || m.userData.lamp || !(m.isMeshStandardMaterial)) return m; m.userData.lamp = true; const old = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  const dentro = m.userData.rebote ? '*.24' : ''; // el habitáculo del coche: por las ventanillas sólo entra una pizca de la farola
  m.onBeforeCompile = (s, r) => { if (old) old.call(m, s, r); for (const k of ['uLamp', 'uLampP', 'uNight']) s.uniforms[k] = U[k]; s.fragmentShader = LAMP_P + s.fragmentShader.replace(/totalEmissiveRadiance\s*\+=|#include <lights_physical_fragment>/, x => `{vec3 lw=cameraPosition-transpose(mat3(viewMatrix))*vViewPosition;totalEmissiveRadiance+=diffuseColor.rgb*lampAt(lw,vec3(0.,.6,0.))${dentro};}\n` + x); };
  const k0 = key(); m.customProgramCacheKey = () => (dentro ? 'LD' : 'L') + k0; return comun(m);
}
export function lampifyAll(o) { o.traverse(c => { if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach(lampify); }); return o; }
