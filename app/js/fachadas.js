// Material de los edificios: cada cara trae su material (edificios.js MAT) y su color; aquí se le da textura, carpintería, persianas, interiores y suciedad.
import * as THREE from 'three';
import { U, LAMP_P } from './materials.js';
import { LOD_P, uLod } from './mallas.js';

const lin = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
const pal = (name, a) => `vec3 ${name}(int i){${a.map((h, i) => (i < a.length - 1 ? `if(i==${i})return ${lin(h)};` : `return ${lin(h)};`)).join('')}}\n`;
const COMUN = `
float hs(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
float box1(float x,float a,float b,float w){return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}
vec4 bT(float L,vec2 p,out vec2 n){n=texture(uNor,vec3(p,L)).xy*2.-1.;return texture(uAlb,vec3(p,L));}
/* barrotes con cobertura correcta a cualquier distancia: x en metros, paso p, semiancho a */
float barra(float x,float p,float a){float w=max(fwidth(x),1e-5),d=abs(fract(x/p)-.5)*p;return mix(1.-smoothstep(a-w*.5,a+w*.5,d),min(1.,2.*a/p),smoothstep(.22,.55,w/p));}
float linea(float x,float a){float w=max(fwidth(x),1e-5);return clamp((a-abs(x))/w+.5,0.,1.)*min(1.,2.*a/w);}
/* interior fingido: rayo desde el vidrio (p) hacia una sala w*h*f. Devuelve el punto y la cara: 1 techo 2 suelo 3 lateral 4 fondo */
vec4 sala(vec2 p,vec3 d,float w,float h,float f){vec3 iv=1./max(abs(d),vec3(1e-4));vec3 t=vec3((d.x>0.?w-p.x:p.x)*iv.x,(d.y>0.?h-p.y:p.y)*iv.y,f*iv.z);float k=min(t.x,min(t.y,t.z));return vec4(vec3(p,0.)+d*k,k==t.y?(d.y>0.?1.:2.):k==t.x?3.:4.);}
`;
// ---- interiores: vivienda y comercio según el ramo
const SALAS = `
vec3 vivienda(vec2 p,vec3 d,float w,float sd,out float lum){vec4 q=sala(p,d,w,2.6,4.);float r=hs(vec3(sd,3.,7.));vec3 c=mix(vec3(.62,.54,.42),vec3(.68,.67,.63),r);lum=0.;if(q.w<1.5){c=vec3(.7);lum=step(length(vec2(q.x-w*.5,q.z-1.8)),.22);}else if(q.w<2.5)c=mix(vec3(.26,.17,.11),vec3(.38,.35,.31),step(.5,r));else{float a=q.w<3.5?q.z:q.x;float m=step(.5,hs(vec3(floor(a*.9),sd,1.)))*step(q.y,1.9);c=mix(c,c*vec3(.42,.33,.26),m*step(.1,fract(a*.9)));if(q.w>3.5)c=mix(c,vec3(.25,.3,.33)*(.6+r),box1(a,w*.35,w*.62,.02)*box1(q.y,1.2,1.8,.02));}return c*(.3+.7*exp(q.z*-.32));}
vec3 tienda(vec2 p,vec3 d,float w,float sd,int c,out float lum){float dep=c==2?6.:4.5;vec4 q=sala(p,d,w,3.1,dep);float r=hs(vec3(sd,5.,2.)),a=q.w<3.5?q.z:q.x;lum=0.;
 vec3 wl=c==2?mix(vec3(.30,.18,.10),vec3(.55,.42,.27),r):c==5?vec3(.66,.60,.60):c==4?vec3(.6,.62,.58):c==8?vec3(.42,.42,.41):c==6||c==11||c==0?(r<.38?vec3(.60,.58,.54):r<.7?vec3(.15,.15,.16):vec3(.34,.23,.15)):mix(vec3(.66,.64,.60),vec3(.56,.50,.42),r),k=wl;
 if(q.w<1.5){k=c==2?vec3(.22,.18,.15):vec3(.66);vec2 g=fract(vec2(q.x*.55,q.z*.45))-.5;lum=c==2?step(length(g),.10)*2.:step(abs(g.x),.32)*step(abs(g.y),.12)*1.6;}
 else if(q.w<2.5){vec2 g=fract(q.xz*2.);k=mix(vec3(.42,.38,.33),vec3(.24,.19,.15),r)*(.86+.14*step(.04,min(g.x,g.y)));if(c!=2&&c!=7&&q.z>1.6&&q.z<2.5&&abs(q.x-w*.5)<w*.28)k*=.5;}
 else if(c==10){float ba=q.y*2.9,f=floor(ba),l=floor(a*24.+hs(vec3(f,sd,1.))*9.),e=hs(vec3(l,f,sd)),e2=hs(vec3(l,f,sd+5.));vec3 lo=mix(mix(vec3(.62,.58,.48),vec3(.45,.13,.10),step(.4,e)),mix(vec3(.10,.22,.34),vec3(.14,.28,.18),step(.5,e2)),step(.68,e));k=q.y<2.15?mix(vec3(.30,.20,.12),lo,step(.1,fract(ba))*step(fract(ba),.62+.26*e2)*step(.06,fract(a/1.1))):wl;}
 else if(c==1||c==4||c==11||(c==0&&r>.5)){float fy=fract(q.y*2.6),e=hs(vec3(floor(a*7.),floor(q.y*2.6),sd)),e2=hs(vec3(floor(a*2.),floor(q.y*2.6),sd+3.));vec3 pc=mix(vec3(.72,.71,.68),c==1?mix(vec3(.25,.5,.36),vec3(.3,.42,.6),e2):mix(vec3(.62,.24,.14),vec3(.62,.52,.2),e2),step(.45,e)*.75);k=q.y<2.1?mix(vec3(.24,.22,.20)*(fy<.12?2.2:1.),pc*(.55+.6*e),step(.12,fy)*step(fy,.55+.35*e)):wl;}
 else if(c==2){if(q.w>3.5){float fy=fract(q.y*2.4);float e=hs(vec3(floor(a*11.),floor(q.y*2.4),sd));k=q.y>1.25&&q.y<2.4?mix(wl*.5,mix(vec3(.1,.2,.09),vec3(.42,.22,.07),e),step(.15,fract(a*11.))*step(fy,.5+.3*e)):q.y<1.1?vec3(.26,.14,.07):wl;}else k=wl*(q.y<1.1?.55:1.);}
 else if(c==6){float e=hs(vec3(floor(a*14.),sd,4.)),pn=step(.35,fract(a*.45));vec3 t=mix(vec3(.16,.17,.2),mix(vec3(.62,.56,.47),vec3(.45,.2,.2),hs(vec3(floor(a*14.),sd,9.))),e);k=mix(wl,t,pn*box1(q.y,.75+.2*e,1.75,.02));k=mix(k,vec3(.25),pn*box1(q.y,1.75,1.79,.01));}
 else if(c==5){k=mix(wl,vec3(.40,.45,.47),step(.3,fract(a*.55))*box1(q.y,.9,2.1,.01));}
 else if(c==3||c==7||c==12){k=mix(wl,c==3?vec3(.10,.2,.36):vec3(.32,.48,.5),step(3.5,q.w)*box1(a,w*.2,w*.8,.01)*box1(q.y,.0,c==3?2.2:1.05,.01));}
 else if(c==8||c==9){float e=hs(vec3(floor(a*1.3),floor(q.y*1.4),sd));k=mix(wl,mix(vec3(.5,.2,.12),vec3(.16,.3,.45),e),step(.4,e)*box1(fract(a*1.3),.12,.88,.02)*box1(fract(q.y*1.4),.1,.8,.02)*.7);}
 return k*(.35+.65*exp(q.z*-.2));}
`;
const CUERPO = `
{ int id=vD.y,sd=vE.x;float u=vB.x,v=vB.y,S=float(sd),HH=float(vE.y)*.02;vec3 C=pow(vec3(vD.x,vD.z,vD.w)/255.,vec3(2.2));
  LEJOS_CORTA
  vec3 Nw=normalize(vNw),Tw=normalize(vec3(Nw.z,0.,-Nw.x)+vec3(1e-6,0.,0.)),Vw=normalize(cameraPosition-vW);float dist=length(cameraPosition-vW);vec3 A=C;vec2 nm=vec2(0.);
  vec4 n=texture2D(uNoise,vec2(u+vW.x*.02,v)*.11),nb=texture2D(uNoise,vec2(u+vW.x+vW.z,v*.5)*.013);
  if(id==60){                                                                  // ---- fachada lejana: vanos y balcones dibujados
    int st=sd&7,ep=(sd>>3)&7,fl=(sd>>6)&31;bool med=((sd>>11)&1)==1,at=((sd>>12)&1)==1;float gh=st==3||st==5?3.1:st==7?3.7:st==4?3.6:4.,fh=st==3||st==5?3.1:st==7?3.7:st==4?3.6:3.;if(at)v+=gh;
    A=C*(.86+.28*nb.g);if(((sd>>13)&1)==1)A*=.93;float fw=max(fwidth(u),1e-4),fv=max(fwidth(v),1e-4);float f0=(v-gh)/fh;int fi=v<gh?0:1+int(floor(f0));float z=fi==0?v:fract(f0)*fh,f=fract(u);int bi=int(floor(u));float h1=hs(vec3(float(bi)+S*.37,float(fi),S*.013));
    if(!med&&v>-.2){bool bal=(st<=2)&&fi>0&&((bi+int(vW.y*0.)+sd)%2)==0;vec4 R=st==4?vec4(.2,.8,2.6,3.2):st==6?vec4(.03,.97,.3,2.8):fi==0&&st<=2?vec4(.12,.88,.2,2.8):bal?vec4(.2,.8,.05,2.4):vec4(.3,.7,1.,2.25);
      float in_=box1(f,R.x,R.y,fw)*box1(z,R.z,R.w,fv)*step(float(fi),float(fl)-.5);vec3 g=mix(vec3(.05,.055,.06),vec3(.45,.42,.37),step(.45,h1)*(st==6?0.:.75));A=mix(A,g,in_);bR=mix(.9,.35,in_);bE=vec3(1.,.72,.42)*in_*uNight*step(.72,hs(vec3(h1*91.,float(fi),float(bi))))*.8;if(bal)A*=1.-.35*box1(z,-.2,.95,fv)*box1(f,.1,.9,fw);}
    A*=1.-.18*smoothstep(1.5,0.,v);
  }
  else if((id<=37&&id!=13)||id==61){                                                     // ---- paredes
    int zt=id<=33?sd&7:0;
    if(id==33){vec4 a=bT(9.,vec2(u,v*1.04),nm);float l=mix(1.,dot(a.rgb,vec3(.3,.55,.15))/.2276,.42);vec3 rt=a.rgb/vec3(.3956,.1682,.1096);float mo=smoothstep(.42,.72,a.b/max(a.r,.01));A=C*mix(vec3(l),rt,.16);A=mix(A,mix(vec3(.40,.37,.32),C*1.15,.6),mo*.55);bN=nm*.9;
      if((sd&8)!=0&&v>3.9){float w=max(fwidth(v),1e-4),fz=fract((v-3.75)/3.)*3.;float b=box1(fz,.0,.27,w);A=mix(A,vec3(.62,.585,.51)*(.85+.3*n.g),b);bN*=1.-b;}}
    else if(id==32){bool nue=(sd&8)!=0;vec4 a=bT(8.,vec2(u,v)*.36+vec2(vW.x+vW.z,0.)*.013,nm);A=C*mix(vec3(1.),a.rgb/.70,nue?.25:.34);bN=nm*(nue?.3:.45);if((sd&64)!=0&&v>3.9)A*=1.-.22*linea(fract((v-4.)/3.+.5)*3.-1.5,.012);}
    else if(id==34){vec2 t=vE.y==0?vec2(9.,1.25):(sd&1)==0?vec2(.6,.4):vec2(.8,.4),p=vec2(u,v)/t;p.x+=(sd&2)==0?0.:.5*mod(floor(p.y),2.);vec2 c=floor(p),f=(.5-abs(fract(p)-.5))*t,w=max(fwidth(vec2(u,v)),vec2(1e-5));vec4 g=texture2D(uNoise,vec2(u,v)*1.9+c*.37),g2=texture2D(uNoise,vec2(u,v)*.23+c*.61);A=C*(.78+.42*g.a*g.b+.28*g2.r)*(.94+.12*hs(vec3(c,S)));float j=max(linea(f.x,.004),linea(f.y,.004));A*=1.-.5*j;bR=.45;}
    else if(id==35){vec4 a=bT(2.,vec2(u,v)*.8,nm);vec3 g5=a.rgb/.40;A=C*mix(vec3(dot(g5,vec3(.3,.55,.15))),g5,.4);bN=nm;}
    else if(id==36){float w=fwidth(u),r=fract(u/.33),k=1.-smoothstep(.06,.2,w);float s=smoothstep(.08,.25,r)*smoothstep(.92,.75,r);A=C*mix(.94,.80+.22*s,k);bN.x=(r>.08&&r<.25?-.55:r>.75&&r<.92?.55:0.)*k;bR=.5;bM=.15;A*=.84+.3*nb.g;float ch=box1(fract(v/3.2),.0,.012,fwidth(v)/3.2);A*=1.-.25*ch;}
    else if(id==37){vec2 p=vec2(u/.4,v/.2);p.x+=.5*mod(floor(p.y),2.);vec2 f=abs(fract(p)-.5),w=fwidth(p);vec4 a=bT(5.,vec2(u,v)*.5,nm);float j=max(smoothstep(.46-w.x,.485,f.x),smoothstep(.43-w.y,.47,f.y))*(1.-smoothstep(.12,.45,max(w.x,w.y)));A=C*a.rgb/.40*(.93+.14*hs(vec3(floor(p),3.)));A*=1.-.22*j;bN=nm*.5;}
    else{vec2 g=abs(fract(vec2(u,v)*20.)-.5);float d9=max(fwidth(u),fwidth(v))*20.;A=C*mix(1.,.72+.56*hs(vec3(floor(vec2(u,v)*20.),S)),1.-smoothstep(.4,1.2,d9));A*=mix(1.,.62,smoothstep(.40,.47,max(g.x,g.y))*(1.-smoothstep(.2,.7,d9)));bR=.3;}
    A*=id==32&&(sd&8)!=0?.94+.12*nb.g:.89+.22*nb.g;
    if(zt==6){                                                                  // medianera: paño liso, chorretones verticales bajo el remate, desconchón blando y algún remiendo recto
      float al=HH>.5?smoothstep(HH-9.,HH-.2,v):.45,g3=texture2D(uNoise,vec2(u*.42+S*.013,v*.011)).g,g4=texture2D(uNoise,vec2(u*1.7+S*.029,v*.022)).b;
      A=mix(A,A*vec3(.70,.66,.60),.18+.35*smoothstep(.35,.8,n.g*.3+nb.r*.8));A*=1.-(.34*smoothstep(.50,.74,g3)+.22*smoothstep(.52,.72,g4))*(.18+.82*al);
      float p=smoothstep(.50,.72,texture2D(uNoise,vec2(u*.09,v*.02)+S*.007).g*.75+n.b*.25);if(id==32)A=mix(A,vec3(.40,.27,.20)*(.8+.4*n.a),p*.25);
      vec2 q6=vec2(u/7.3,v/5.1),c6=floor(q6),f6=fract(q6);float h6=hs(vec3(c6,S));if(h6<.13){float a6=.1+h6*2.5,b6=a6+.22+h6*2.;A=mix(A,A*(h6<.06?1.16:.84),box1(f6.x,a6,b6,.004)*box1(f6.y,.2,.45+h6*3.,.006)*.8);}}
    else if(id==32&&(sd&8)==0){                                                 // enfoscado con años: desconchones que dejan ver el mortero (los muy viejos) y remiendos de otro tono
      float viej=(sd&128)!=0?1.:0.;vec2 q=vec2(u+S*.0173,v);vec4 g1=texture2D(uNoise,q*.055+.37),g2=texture2D(uNoise,q*.31);float bajo=smoothstep(2.6,0.,v)*.09+smoothstep(HH-1.2,HH+.3,v)*.05*step(.5,HH);
      float d=g1.g*.66+g2.b*.34+bajo*viej,w1=fwidth(d)+.006,k=viej*smoothstep(.70-w1,.70+w1,d),bo=viej*smoothstep(.665,.70,d)*(1.-k);A=mix(A,mix(vec3(.36,.31,.25),C*.8,.35+.3*g2.r)*(.78+.4*n.a),k*.85);A*=1.-.16*bo;
      float re=smoothstep(.66,.675,g1.b*.8+g2.r*.2);A*=1.-.09*re*(.4+.6*viej);A*=1.-.30*viej*smoothstep(.9,-.2,v-g1.r*1.2);}
    if(zt!=6&&zt>0&&v>-1.4){float h=zt==1?.95:zt==2?.8:zt==3?1.05:zt==4?.55:1.1,w=max(fwidth(v),1e-4),k=1.-smoothstep(h-w,h+w,v);vec3 z;
      if(zt==1)z=A*.62;else if(zt==5)z=((sd>>4)&3)==0?vec3(.09,.17,.27):((sd>>4)&3)==1?vec3(.40,.19,.10):((sd>>4)&3)==2?vec3(.30,.30,.29):vec3(.42,.31,.16);
      else if(zt==3){vec2 m2;vec4 a=bT(2.,vec2(u,v)*.85,m2);vec3 g5=a.rgb/.40;z=vec3(.42,.37,.30)*mix(vec3(dot(g5,vec3(.3,.55,.15))),g5,.4);bN=mix(bN,m2,k);}
      else{vec2 p=zt==4?vec2(u/.2,v/.2):vec2(u/.6,v/.4);vec2 f=abs(fract(p)-.5);vec4 g=texture2D(uNoise,vec2(u,v)*1.9);z=(zt==4?mix(vec3(.24,.10,.06),vec3(.33,.2,.12),hs(vec3(floor(p),S))):vec3(.36,.33,.29))*(.75+.6*g.a*g.b+.2);z*=1.-.4*smoothstep(.47,.49,max(f.x,f.y));bR=mix(bR,.45,k);bN*=1.-k;}
      z*=.82+.36*n.g;A=mix(A,z,k);A*=1.-.35*box1(v,h-.03,h+.0,w)*step(zt==1?1.:0.,.5);}
    float sal=texture2D(uNoise,vec2(u*.9+vW.x+vW.z,v*.35)*.21).g;A=mix(A,A*vec3(.60,.55,.49),smoothstep(1.1,-.1,v-sal*.7)*mix(.28,.68,hs(vec3(S*.71,5.,2.)))*step(.01,HH));   // salpicaduras del zócalo
    if(HH>.5){float dr=texture2D(uNoise,vec2((u+vW.x+vW.z)*.31,vW.y*.017)).b;float ho=hs(vec3(S*.71,3.,8.)),an=(id==32&&(sd&8)!=0?.45:1.)*mix(.12,1.35,ho*ho);A*=1.-an*(HH<9.?.19:.27)*smoothstep(.52,.85,dr)*smoothstep(HH-1.6-3.4*fract(ho*7.),HH+.6,v); /* cada edificio, su mugre: unos recién pintados, otros sin tocar en treinta años */
      A*=1.-an*.20*smoothstep(.05,.9,texture2D(uNoise,vec2(u*.9+S*.0173,.3)).g)*smoothstep(HH-.75-.8*dr,HH+.1,v);                                        // humedad bajo la cornisa
      if(HH>6.5&&v>4.2){float fz=fract((v-4.)/3.);A*=1.-an*.11*smoothstep(.5,.8,texture2D(uNoise,vec2(u*.55+S*.0173,floor((v-4.)/3.)*.37)).b)*smoothstep(.55,.97,fz);}}                                    // chorretones
  }
  else if(id==38&&sd==7){/* cañizo: tallos verticales atados */float w=max(fwidth(u),1e-4),k=smoothstep(.022,.006,w),c=floor(u/.016),h=hs(vec3(c,S,2.));A=C*mix(.86,.62+.62*h,k)*(.82+.3*nb.g)*(.9+.2*n.g);A*=1.-.45*k*smoothstep(.30,.5,abs(fract(u/.016)-.5));A*=1.-.35*linea(fract(v/.42+.5)*.42-.21,.007);bA=step(v,1.62+.16*h);bN=vec2((fract(u/.016)-.5)*1.2*k,0.);}
  else if(id==38){vec4 a=bT(8.,vec2(u,v)*.55+vW.xz*.03,nm);A=C*mix(vec3(1.),a.rgb/.70,.28)*(.93+.14*n.g);bN=nm*.25;if(sd==4){vec2 f=abs(fract(vec2(u,v)/.33)-.5);A*=1.-.3*smoothstep(.46,.49,max(f.x,f.y));bR=.6;}if(sd==2&&abs(Nw.y)<.5)A*=1.-.22*smoothstep(.45,.8,texture2D(uNoise,vec2(u*.6+vW.x,v*.1)).b);if(Nw.y<-.5)A*=.86;}
  else if(id==39){A=C*(.9+.2*n.g);bR=.42;bM=.15;}
  else if(id>=40&&id<=50){                                                     // ---- huecos: uv en metros desde la esquina inferior izquierda
    float wm=float(vE.y&255)*.05,hm=float(vE.y>>8)*.05;vec2 g=vec2(u,v),fw=max(fwidth(g),vec2(1e-5));float fm=max(fw.x,fw.y);int det=(sd>>3)&7;float r0=float(sd>>6),h1=hs(vec3(r0,1.,5.)),h2=hs(vec3(r0,7.,2.)),h3=hs(vec3(r0,4.,9.));vec3 per=cPer(sd&7),G=vec3(.02,.025,.03),em=vec3(0.);float gr=.06,gm=0.;vec2 gn=vec2(0.);
    float vn=max(dot(Vw,Nw),.05);vec3 rd=vec3(-dot(Vw,Tw),-Vw.y,vn);float bd=min(min(g.x,wm-g.x),min(g.y,hm-g.y));
    float noc=uNight;float on=step(1.-uLit,h3);vec3 lc=mix(vec3(1.,.68,.38),vec3(.95,.92,.82),step(.75,h2));
    if(id==43){                                                                // muro cortina
      vec2 p=vec2(u/1.5,(v-4.)/3.),c=floor(p),f=fract(p),w=max(fwidth(p),1e-4);float h=hs(vec3(c,S));float fr=max(1.-smoothstep(.02,.02+w.x,min(f.x,1.-f.x)),1.-smoothstep(.012,.012+w.y,min(f.y,1.-f.y)));float ant=1.-smoothstep(.27-w.y,.27+w.y,f.y);float lm;vec3 ro=tienda(vec2(f.x*1.5+3.,f.y*3.),rd,8.,h*40.,12,lm);G=mix(ro*.10+C*.10,C*.35,ant);float bl=step(.55,h)*step(1.-h*.8,f.y);G=mix(G,vec3(.42,.41,.38)*(.8+.2*sin(v*120.)*step(w.y,.01)),bl*(1.-ant)*.7);em=(lm*vec3(1.,.95,.86)+ro*.8)*noc*step(.6,hs(vec3(c.y,S,2.)))*(1.-ant);G=mix(G,vec3(.13,.135,.14),fr);em*=1.-fr;gr=mix(.05,.4,fr);gm=.35*(1.-fr);
    }
    else if(id==44){                                                           // escaparate
      int c=sd&15;float cer=(uNight>.55&&h1<.62&&c!=2)?1.:0.;float nh=max(1.,floor(wm/1.45+.5)),pw=wm/nh;float ix=floor(g.x/pw),lx=g.x-ix*pw;float pu=step(abs(ix-floor(h2*nh)),.1);float mr=min(lx,pw-lx);
      float fr=1.-smoothstep(.035,.035+fm,mr);fr=max(fr,1.-smoothstep(.05,.05+fm,min(g.y,hm-g.y)));fr=max(fr,(1.-pu)*step(.35,h3)*(1.-smoothstep(.32,.32+fm,g.y)));fr=max(fr,box1(g.y,2.12,2.17,fm)*step(2.4,hm));
      float lm;vec3 ro=tienda(vec2(g.x+.4,g.y),rd,wm+.8,r0,c,lm);float dia=c==2?.10:.13;G=ro*.09;em=ro*mix(dia,1.15,noc)*vec3(1.,.93,.82)+lm*vec3(1.,.94,.85)*mix(.42,1.4,noc);
      // género y carteles tras el vidrio (0,35 m)
      vec2 q=g+rd.xy/rd.z*.35;float cx=floor(q.x/pw),qx=q.x-cx*pw;float hc=hs(vec3(cx,r0,3.));
      if(c==6||c==0){vec2 e=vec2((qx-pw*.5)/.23,(q.y-1.2)/.62);float cuer=1.-smoothstep(.92,1.,length(e*vec2(1.+.45*smoothstep(-.3,.2,e.y)*(1.-smoothstep(.2,.8,e.y)),1.)));vec3 ro2=mix(mix(vec3(.55,.5,.44),vec3(.14,.16,.24),step(.5,hc)),vec3(.5,.13,.14),step(.8,hc));if(hc<.75&&pu<.5&&c==6){em=mix(em,ro2*mix(.2,1.,noc)*(.7+.4*e.x),cuer);em=mix(em,vec3(.5,.4,.32)*mix(.3,1.,noc),1.-smoothstep(.10,.11,length(vec2(qx-pw*.5,q.y-1.92))));}}
      if(pu<.5&&h3<.82&&(c==0||c==1||c==4||c==5||c==6||c==7||c==10||c==11)){ // peana con género a medio metro del vidrio, alumbrada desde arriba
        vec2 z=g+rd.xy/rd.z*.55;float an_=c==6?.52:c==10?.24:.36,ci=floor(z.x/an_),e=hs(vec3(ci,r0,11.)),e2=hs(vec3(ci,r0,12.)),e3=hs(vec3(ci,r0,13.)),pz=.28+.22*h1,al=pz+(c==10?.26:c==6?.16:.14+.4*e),hw=an_*(c==10?.36:.18+.22*e2);vec3 pe=mix(vec3(.62,.60,.56),vec3(.30,.20,.13),step(.6,h2))*(z.y>pz-.05?1.15:.8);
        vec3 ge=c==1?mix(vec3(.62,.66,.62),vec3(.20,.46,.32),e3):c==4?mix(vec3(.62,.34,.10),vec3(.34,.44,.14),e3):mix(mix(vec3(.62,.58,.50),vec3(.13,.14,.17),step(.4,e3)),mix(vec3(.45,.14,.11),vec3(.20,.32,.42),step(.86,e3)),step(.72,e3));float ox=abs(fract(z.x/an_)-.5)*an_,de=step(0.,z.x)*step(z.x,wm);float lz=mix(.30,1.15,noc);
        em=mix(em,pe*lz*.75,de*(1.-smoothstep(pz-.004,pz+.004,z.y)));em=mix(em,ge*lz*(.75+.35*smoothstep(hw,-hw,ox)),de*step(.22,e2)*(1.-smoothstep(hw,hw+.008,ox+max(0.,z.y-al+.05)*(e<.5?1.6:.0)))*box1(z.y,pz,al,.004));}
      if((c==4||c==1||c==5||c==9||c==0||c==8||c==2||c==11)&&hc<.62&&pu<.5){float ph=c==2?1.05:.95+hc;vec2 a=vec2(.12,ph),b=vec2(min(pw-.12,.12+.55+hc*.6),ph+.75);float k=box1(qx,a.x,b.x,.005)*box1(q.y,a.y,b.y,.005);vec3 pc=mix(vec3(.72,.70,.65),mix(vec3(.62,.18,.12),mix(vec3(.12,.34,.45),vec3(.65,.5,.12),step(.66,hc*1.6)),step(.33,hc*1.6)),step(.45,fract(q.y*1.4+hc)));pc=mix(pc,pc*.35,step(.55,fract(q.y*9.))*step(.3,hs(vec3(floor(q.x*14.),floor(q.y*9.),r0)))*.6);em=mix(em,pc*mix(.22,.9,noc),k);}
      if((c==3||c==7||c==12)){float k=c==12?box1(g.y,.1,2.1,fm):box1(g.y,.95,1.75,fm);em=mix(em,vec3(.60,.63,.64)*mix(.24,.8,noc),k*.72);if(c==12){float s2=fract(g.y/.05);em=mix(em,vec3(.55,.53,.48)*(.25+.2*s2),.8*(1.-pu));}}
      G=mix(G,C*(.9+.2*n.g),fr);em*=1.-fr;gr=mix(.05,.4,fr);float ti=pu*box1(g.y,.95,1.15,fm)*box1(lx,pw-.17,pw-.12,fm);G=mix(G,vec3(.4),ti);em*=1.-ti;
      if(cer>.5){float sl=fract(g.y/.09);vec3 m=vec3(.36,.36,.35)*(.7+.35*smoothstep(.1,.45,sl)*mix(1.,.6,smoothstep(.02,.09,fw.y)));G=m;em=vec3(0.);gr=.5;gm=.3;}
    }
    else if(id==48){int t=sd&7;                                                // cierres de lamas
      if(t<=2){float sl=fract(g.y/.095),ka=1.-smoothstep(.02,.07,fw.y);G=C*mix(.9,.62+.5*smoothstep(.05,.5,sl)*smoothstep(1.,.85,sl),ka);gn.y=(sl<.5?-.4:.4)*ka;gr=.5;gm=.25;G*=.82+.36*texture2D(uNoise,g*vec2(.4,.08)+r0*.13).g;G=mix(G,G*vec3(.6,.42,.3),smoothstep(.66,.85,texture2D(uNoise,g*.31+r0*.07).b)*smoothstep(1.,.0,g.y)*.6);G=mix(G,C*.7,box1(g.y,-.01,.12,fw.y));
        if(t==2){vec2 q=vec2(g.x*.55+r0,g.y*.6);float w1=texture2D(uNoise,q*.21).r,w2=texture2D(uNoise,q*.33+.4).g;float ln=smoothstep(.035,.012,abs(w1-.5-.12*sin(g.x*3.)))+smoothstep(.03,.01,abs(w2-.48));vec3 gc=.5+.5*cos(6.28*(h2+vec3(0.,.33,.67)));float ar=box1(g.x,wm*.08,wm*.92,.2)*box1(g.y,.35,1.9,.15);G=mix(G,gc*.45,smoothstep(.46,.50,w1)*ar*.8);G=mix(G,vec3(.03),min(1.,ln)*ar*.9);}}
      else{float mc=t==5?1.-smoothstep(.07,.07+fm,bd):0.;float pa=t==5?.055:.04,sl=fract(g.y/pa),ka=1.-smoothstep(pa*.25,pa*.7,fw.y);if(t==5)mc=max(mc,box1(g.y,hm*.48,hm*.53,fm));G=C*mix(mix(.72,.42+.7*smoothstep(0.,.7,sl),ka),1.,mc);if(t==6)G*=.8+.3*hs(vec3(floor(g.y/pa),r0,1.));gn.y=(1.-mc)*-.3*ka;gr=.65;}
    }
    else if(id==45){                                                           // portal
      float nh=wm>2.?3.:wm>1.3?2.:1.,lx=abs(fract(g.x/wm*nh+(nh<2.5?0.:0.))-.5)*wm/nh;float me=wm/nh*.5-lx;float tr=hm-.55;float fr=1.-smoothstep(.055,.055+fm,min(me,min(g.y,hm-g.y)));fr=max(fr,box1(g.y,tr,tr+.09,fm));vec4 q=sala(g+vec2(.6,0.),rd,wm+1.2,2.9,6.);vec3 ro=q.w<1.5?vec3(.6):q.w<2.5?vec3(.34,.29,.24)*(.8+.2*step(.5,fract(floor(q.x*2.5)*.5+floor(q.z*2.5)*.5))):mix(vec3(.50,.42,.32),vec3(.58,.56,.52),h2);if(q.w>3.5)ro=mix(ro,vec3(.25,.17,.1),box1(q.x,wm*.3,wm*.7,.02)*step(q.y,2.1));
      G=ro*.12;em=ro*vec3(1.,.86,.62)*(.10+.75*noc);
      if(det==1){float pa=max(1.-smoothstep(.05,.05+fm,min(me,min(abs(g.y-.95),abs(g.y-1.05)))),step(g.y,tr)*step(1.,1.));vec2 k=vec2(me,g.y);float mo=box1(k.x,.10,.13,fm)*box1(g.y,.18,tr-.12,fm)+box1(g.y,.16,.19,fm)+box1(g.y,1.02,1.05,fm)+box1(g.y,1.18,1.21,fm);vec4 wt=texture2D(uNoise,vec2(g.x*2.,g.y*.22));G=C*(.65+.6*wt.a)*(1.-.45*min(1.,mo));float up=step(tr+.09,g.y);float ba=barra(g.x,.12,.010);vec3 up3=mix(vec3(.03,.035,.04),vec3(.02),ba);G=mix(G,up3,up*(1.-fr));em*=up*(1.-ba);gr=mix(.5,.1,up);fr*=.0;pa*=0.;}
      else{if(det==2){float ba=max(barra(g.x,.13,.010),max(linea(g.y-hm*.33,.012),linea(g.y-hm*.5,.012)));fr=max(fr,ba);}float zo=1.-smoothstep(.28,.28+fm,g.y);fr=max(fr,zo);G=mix(G,C*(.9+.2*n.g),fr);em*=1.-fr;gr=mix(.06,.4,fr);gm=fr*.3;float ti=box1(lx,wm/nh*.5-.16,wm/nh*.5-.125,fm)*box1(g.y,.75,1.5,fm);G=mix(G,vec3(.5),ti);em*=1.-ti;}
    }
    else if(id==46){vec4 wt=texture2D(uNoise,vec2(g.x*2.+r0,g.y*.22));G=C*(.62+.62*wt.a);gr=.5;                     // puerta de casa
      if(det<=1){vec2 q=vec2(abs(g.x/wm-.5)*wm,g.y);float a=box1(q.x,.05,wm*.5-.11,fm);float pn=a*(box1(q.y,.16,.78,fm)+box1(q.y,.92,hm*.62,fm)+box1(q.y,hm*.62+.13,hm-.14,fm));float pi=box1(q.x,.075,wm*.5-.135,fm)*(box1(q.y,.185,.755,fm)+box1(q.y,.945,hm*.62-.025,fm)+box1(q.y,hm*.62+.155,hm-.165,fm));G*=1.-.42*(pn-pi);if(det==1){float gl=box1(q.x,.075,wm*.5-.135,fm)*box1(q.y,hm*.62+.155,hm-.165,fm);G=mix(G,vec3(.05,.055,.05),gl);em=vec3(1.,.75,.45)*gl*noc*.35;gr=mix(gr,.12,gl);}}
      else if(det==3){G*=1.-.35*step(.93,fract(g.y/.28));}else{G=C*(.85+.25*n.g);G*=1.-.3*box1(bd,.05,.07,fm);gm=.2;gr=.45;}
      float po=1.-smoothstep(.028,.034,length(g-vec2(wm-.1,1.02)));G=mix(G,vec3(.45,.36,.18),po);G*=mix(.7,1.,smoothstep(0.,.03,bd));}
    else if(id==47){                                                           // garaje
      if((sd&8)!=0){float a=fract(g.y/.55),ka=1.-smoothstep(.02,.09,fw.y/.55);G=C*(.86+.2*n.g)*(1.-.4*box1(a,.0,.05,fw.y/.55)*ka);float w=box1(floor(g.y/.55),2.5,3.5,.01)*step(3.2,hm)*box1(fract(g.x/.8),.12,.88,fw.x/.8)*box1(a,.2,.8,fw.y/.55);G=mix(G,vec3(.04,.05,.06),w*step(.4,h2));gr=.45;gm=.2;}
      else if(h2<.45){float r=fract(g.x/.16),ka=1.-smoothstep(.03,.1,fw.x);G=C*mix(.9,.66+.4*smoothstep(0.,.14,r),ka)*(.85+.3*n.g);G*=1.-.4*linea(g.x-wm*.5,.01);gr=.45;}
      else{vec2 q=vec2(abs(fract(g.x/wm*4.)-.5)*wm*.25,abs(fract(g.y/hm*4.)-.5)*hm*.25);float a=(1.-smoothstep(wm*.095-fm,wm*.095+fm,q.x))*(1.-smoothstep(hm*.085-fm,hm*.085+fm,q.y)),b=(1.-smoothstep(wm*.083-fm,wm*.083+fm,q.x))*(1.-smoothstep(hm*.072-fm,hm*.072+fm,q.y));G=C*(.85+.3*n.g)*(1.-.3*(a-b));G*=1.-.35*(1.-smoothstep(.006,.006+fw.y,abs(fract(g.y/hm*4.+.5)-.5)*hm*.25));gr=.5;}
      G*=mix(.75,1.,smoothstep(0.,.05,bd));}
    else if(id==49){                                                           // terraza o mirador acristalado
      float nh=max(1.,floor(wm/(det==4?.62:.95)+.5)),px=wm/nh,mx=min(fract(g.x/px),1.-fract(g.x/px))*px,ix=floor(g.x/px);float a=det==4?.032:.026;float fr=1.-smoothstep(a,a+fm,min(mx,min(g.y,hm-g.y)));if(det!=2){float tr=det==4?hm*.72:hm*.32;fr=max(fr,1.-smoothstep(a*.8,a*.8+fm,abs(g.y-tr)));}
      float lm;vec3 ro=vivienda(vec2(g.x+.2,g.y+.9),rd,wm+.4,r0,lm);G=ro*.13;float cu=step(.42,hs(vec3(ix,r0,2.)));float fo=.7+.3*sin(g.x*42.);G=mix(G,vec3(.66,.63,.56)*fo*.55,cu*(det==1?.35:.8));em=lc*on*noc*(ro*1.4+cu*.35*fo);
      if((det&1)==1&&h2>.6){float pp=step(hm*(.3+.6*h1),g.y);G=mix(G,per*(.7+.3*fract(g.y/.05)),pp);em*=1.-pp*.9;gr=mix(gr,.6,pp);}
      G=mix(G,C*(.92+.16*n.g),fr);em*=1.-fr;gr=mix(gr,.42,fr);}
    else if(id==50){vec2 p=g/.19;G=C*(.5+.5*step(.1,min(fract(p.x),fract(p.y))));gr=.15;}
    else{                                                                      // ventana, balconera y hueco de madera
      bool pos=id==42,bal=id==41;float nh=wm<.85?1.:wm>2.35?3.:2.,px=wm/nh,mx=min(fract(g.x/px),1.-fract(g.x/px))*px;float fr=1.-smoothstep(.05,.05+fm,min(min(g.x,wm-g.x),min(g.y,hm-g.y)));fr=max(fr,1.-smoothstep(.035,.035+fm,mx));
      if(pos){fr=max(fr,1.-smoothstep(.014,.014+fm,min(abs(g.y-hm*.38),abs(g.y-hm*.70))));}
      float lm;vec3 ro=vivienda(vec2(g.x+.9,g.y+(bal||hm>1.9?0.:.95)),rd,wm+1.8,r0,lm);G=ro*.10;em=lc*on*noc*(ro*1.5+lm*2.);
      if(det==1){G=vec3(.30,.34,.34)*(.75+.4*n.a);em=lc*on*noc*.6;gr=.25;}
      else{float ab=h2>.72?1.:step(.26+.1*h1,abs(g.x/wm-.5))*step(.28,h2);float fo=.62+.38*sin(g.x*36.+sin(g.y*2.)*1.2);vec3 cc=mix(vec3(.72,.69,.62),vec3(.62,.50,.34),step(.8,h1))*fo;G=mix(G,cc*.40,ab*.85);em=mix(em,lc*on*noc*cc*.8,ab*.8);}
      G=mix(G,C*(.92+.16*n.g),fr);em*=1.-fr;gr=mix(gr,.42,fr);
      if(pos&&h1<.75){float mc=1.-smoothstep(.05,.05+fm,min(min(mx,wm*.5),min(g.y,hm-g.y)));mc=max(mc,1.-smoothstep(.03,.03+fm,abs(g.y-hm*.45)));float sl=fract(g.y/.06),ka=1.-smoothstep(.015,.045,fw.y);vec3 lam=per*mix(mix(.72,.4+.75*smoothstep(0.,.7,sl),ka),1.,mc);float ab=h1<.45?1.:step(.5+.0*h2,h2<.5?g.x/wm:1.-g.x/wm);G=mix(G,lam,ab);em*=1.-ab*.95;gr=mix(gr,.65,ab);}
      else if(!pos){                                                           // persiana enrollable
        float pr=h1<.22?0.:h1>.80?1.:.12+(h1-.22)*1.25;if(uNight>.5)pr=h2>.5?1.:pr;float baj=hm*(1.-pr);float pp=step(.03,pr)*smoothstep(baj-fw.y,baj+fw.y,g.y);float sl=fract(g.y/.05),ka=1.-smoothstep(.012,.04,fw.y);vec3 pl=per*mix(.86,.62+.45*smoothstep(0.,.55,sl),ka)*(.92+.16*n.b);pl=mix(pl,per*.5,box1(g.y,baj,baj+.03,fw.y));float gui=1.-smoothstep(.03,.03+fw.x,min(g.x,wm-g.x));pl=mix(pl,C,gui);G=mix(G,pl,pp);gn.y=pp*(sl<.5?-.25:.1)*ka;gr=mix(gr,.6,pp);em*=1.-pp*.95;
        G*=1.-.45*smoothstep(.12,.0,baj-g.y)*step(g.y,baj)*step(.03,pr);}
    }
    if(dist>80.&&id!=43&&id!=49){float sn=dot(uSunDir,Nw);if(sn>.02){vec2 sh=g+vec2(dot(uSunDir,Tw),uSunDir.y)/sn*.15;G*=mix(1.,mix(.45,1.,step(0.,sh.x)*step(sh.x,wm)*step(sh.y,hm)),smoothstep(80.,110.,dist));}}
    if(id!=43)G*=mix(.62,1.,smoothstep(.0,.14,hm-g.y))*mix(.8,1.,smoothstep(0.,.08,min(g.x,wm-g.x)));
    A=G;bR=gr;bM=gm;bE=em;bN=gn;
  }
  else if(id==51){float wm=float(vE.y&255)*.05,hm=float(vE.y>>8)*.05;int t=sd&3;float b=barra(u-wm*.5,.125,.007);float ho=max(linea(v-.05,.012),max(linea(v-hm+.05,.012),linea(v-hm*.5,.010)));if(t==2){ho=max(ho,linea(v-hm*.78,.009));vec2 q=vec2(abs(fract(u/.25)-.5)*.25,v-hm*.89);b=max(b,linea(length(q)-.05,.007)*step(abs(v-hm*.89),.07));}if(t==1)b=max(b,(1.-smoothstep(.02,.02+fwidth(v),abs(v-hm*.27)))*barra(u-wm*.5,.125,.02));bA=max(b,ho);A=C;bR=.5;bM=.3;if(sd==48059){vec2 q=fract(vec2(u,v)/.25)-.5;float l=length(q),w=fwidth(l);bA=mix(max(smoothstep(.36-w,.36+w,l),1.-smoothstep(.05,.05+w,min(abs(q.x),abs(q.y)))),.62,smoothstep(.25,.7,w));bR=.9;bM=0.;}
    else if(sd==48060){vec2 q=abs(fract(vec2(u*4.2+v*1.7,u*4.2-v*1.7))-.5);float w=fwidth(u*4.2)+fwidth(v*1.7);bA=mix(max(1.-smoothstep(.05,.05+w,min(q.x,q.y)),barra(u,.238,.012)),.3,smoothstep(.3,.8,w));}}
  else if(id==52){float h=float(vE.y)*.02;float t=max(linea(v-h+.02,.022),0.);
    if(sd==2){float p=.2,x=abs(fract(u/p)-.5)*p,y=clamp((v-.1)/(h-.24),0.,1.);float r=.032+.036*exp(-pow((y-.30)*4.4,2.))+.022*exp(-pow((y-.02)*12.,2.))+.02*exp(-pow((y-.98)*12.,2.))+.012*exp(-pow((y-.72)*16.,2.));float w=max(fwidth(u),1e-5);float b=mix(1.-smoothstep(r-w*.5,r+w*.5,x),r*2./p,smoothstep(.05,.12,w));float ta=max(1.-smoothstep(.1,.1+fwidth(v),v),smoothstep(h-.14-fwidth(v),h-.14,v));bA=max(b,ta);A=C*(.92+.16*n.g)*mix(.72+.35*sqrt(max(0.,1.-pow(x/max(r,.01),2.))),1.,ta);bR=.8;}
    else{float b;if(sd==3){b=max(barra(v+.02,.17,.011),barra(u,1.3,.022));}else{b=max(barra(u,.115,.0075)*step(.07,v),linea(v-.09,.012));if(sd==1){vec2 q=vec2((fract(u/.23)-.5)*.23,v-h*.52);b=max(b,linea(length(q)-.075,.007)*step(abs(q.y),.1));b=max(b,linea(v-h+.16,.008));}}bA=max(b,t);A=C;bR=.45;bM=.4;}}
  else if(id==53){float h=float(vE.y)*.02;float m=max(linea(v-h+.02,.025),linea(v-.03,.03));m=max(m,barra(u,1.4,.018));A=mix(vec3(.10,.15,.15),vec3(.45),m);bA=mix(.42,1.,m);bR=mix(.05,.4,m);}
  else if(id==54){vec3 t=C;if((sd&8)!=0){float w=fwidth(u)/.24;t=mix(C,vec3(.76,.73,.66),mix(step(.5,fract(u/.24)),.5,smoothstep(.3,.9,w)));}A=t*(.8+.3*n.g)*(.94+.06*sin(u*9.))*(.9+.2*nb.g);if(dot(Nw,Vw)<0.)A*=.8;bE=vec3(0.);bR=.95;}
  else if(id==55||id==57){float rl=dot(C,vec3(.3,.55,.15));vec3 rc=mix(vec3(rl),C,.92)*1.1;
    if(id==55){bool rj=rc.r>rc.g*1.35;vec4 a=rj?bT(11.,vB*.36,nm):rl>.22?bT(5.,vB*.22,nm):bT(6.,vB*.9,nm);float al=dot(a.rgb,vec3(.33));float qa=clamp(rj?al/.20:rl>.22?al/.42:al/.16,.5,1.6);A=rc*mix(1.,qa,.34);bN=nm*.7;A*=.92+.15*texture2D(uNoise,vB*.05).g;float az=max(fwidth(vB.x),fwidth(vB.y));vec2 pz=rj?vec2(6.,5.):vec2(1.,9.);float jz=max(linea(abs(fract(vB.x/pz.x+S*.013)-.5)*pz.x,.03),linea(abs(fract(vB.y/pz.y+S*.021)-.5)*pz.y,.03))*(1.-smoothstep(.08,.5,az));A=mix(A,A*(rj?.72:1.22),jz*.7);A*=1.-.15*smoothstep(.46,.90,texture2D(uNoise,vB*.017+S*.003).b);bR=.92;}
    else{float r=fract(u/.9);A=rc*(.8+.3*nb.g)*(.88+.12*smoothstep(.0,.10,r));bR=.42;bM=.25;}}
  else if(id==56){                                                              // teja árabe: cobijas y canales curvos, con solape y borde redondeado
    vec4 a=bT(10.,vec2(u*.98,v*.56),nm);float p=u/.235,f=fract(p),c=floor(p),w=max(fwidth(p),fwidth(v)*1.6),k=1.-smoothstep(.28,.75,w),co=1.-smoothstep(.58,.58+min(w,.2),f);
    float x=f<.58?f/.29-1.:(f-.79)/.21,h=sqrt(max(0.,1.-x*x)),q=v/.40+(f<.58?0.:.5)+.12*hs(vec3(c,3.,1.))+(f<.58?-.10:.10)*(1.-h),t=fract(q);
    float tn=.80+.40*hs(vec3(c*2.+step(.58,f),floor(q),7.)),gr=dot(a.rgb,vec3(.3,.55,.15))/.191,li=(f<.58?.90+.22*h:.62-.24*h)*(1.-.42*smoothstep(.86,1.,t));
    A=C*mix(.86,tn*li*1.12,k)*mix(1.,clamp(gr,.6,1.4),.22);A*=.82+.38*texture2D(uNoise,vW.xz*.05).g;A=mix(A,A*vec3(.72,.70,.62),.5*smoothstep(.5,.8,texture2D(uNoise,vW.xz*.11).b));bN=vec2(x*(f<.58?.75:-.6),t<.12?-.25:0.)*k+nm*.12;bR=.88;}
  else if(id==58){vec2 q=vec2(u-.29,v-.28);float r=length(q),w=fwidth(u);float re=mix(step(.5,fract(r/.028)),.5,smoothstep(.006,.02,w));A=C*(.9+.15*n.g);A=mix(A,mix(vec3(.05),C*.75,re*.6),1.-smoothstep(.22,.22+w,r));A=mix(A,C*.55,box1(u,.62,.635,w));bR=.5;}
  else if(id==59){vec2 q=fract(vec2(u/.95,v/.62));A=mix(vec3(.012,.018,.04),vec3(.45),step(.96,max(q.x,q.y)));bR=.12;bM=.3;}
  else if(id==62){vec4 a=bT(12.,sd==7||sd==9?(Nw.y>.6?vW.xz:vec2(dot(vW,vec3(-Nw.z,0.,Nw.x)),vW.y))*.8:vec2(u+vW.x,v+vW.z)*1.1,nm);A=C*mix(vec3(dot(a.rgb,vec3(.3,.59,.11))),a.rgb,.18)/.095;if(sd==9){/* buganvilla: la flor va en nubes grandes y difusas, hoja a hoja, con verde asomando siempre */float f9=.42*texture2D(uNoise,vec2(u*.021+S*.07,vW.y*.05)).g+.2*nb.r+.38*a.a;A=mix(A,mix(vec3(.30,.03,.13),vec3(.42,.09,.24),n.b)*(.55+.9*a.a),smoothstep(.45,.67,f9)*.86);}else if(sd!=7&&sd!=6)A=mix(A,mix(vec3(.55,.05,.12),vec3(.6,.25,.3),n.r),step(.62,a.a)*step(.55,n.b)*.8);bN=nm*1.3;bA=sd==9?smoothstep(0.,.1,texture2D(uNoise,vec2(u*.013+S*.1,vW.y*.02)+vW.xz*.004).r+.35*nb.g-.62-abs(v-float(vE.y)*.02)*.42+(a.a-.5)*.4):smoothstep(.12,.3,a.a+.25*step(v,.12)-(sd==6?.22+v*.5:0.));}
  // ---- tipos antiguos: tapias (7), remates (8), reja de valla (9), seto (13), portón (14)
  else if(id==13){vec2 p=vec2(u+S*.137,v)*1.3;vec4 a=bT(12.,p*.62,nm);vec2 m2,m3;vec4 b=bT(12.,p*.21+.4,m2),e2=bT(12.,mat2(.8,.6,-.6,.8)*p*.83+.27,m3);float me=smoothstep(.38,.62,nb.b*.6+n.r*.4);a=mix(a,e2,me);nm=mix(nm,m3,me);A=mix(a.rgb,b.rgb,.35)*((sd%3)==0?vec3(.95,.95,1.):(sd%3)==1?vec3(1.15,1.,1.):vec3(.75,.85,.9));A=mix(A,vec3(dot(A,vec3(.33)))*vec3(1.,1.14,.62),.82)*.50;A*=.55+.9*nb.g;if((sd%7)==0&&n.a>.68)A=vec3(.50,.03,.20)*(.5+a.a);if(abs(Nw.y)>.5)A*=1.15;bN=nm*.55;bR=1.;}
  else if(id==14){vec3 gc=(sd%5)==0?vec3(.025,.065,.042):(sd%5)==1?vec3(.105,.048,.022):(sd%5)==2?vec3(.45,.45,.43):(sd%5)==3?vec3(.04,.045,.05):vec3(.025,.04,.075);float sl=fract(u/.16);A=gc*(.62+.45*smoothstep(.0,.14,sl))*(.85+.3*n.g);if(v>1.86||v<.12||(abs(v-1.)<.05))A=gc*1.3;A=mix(A,vec3(.15,.07,.03),smoothstep(.72,.86,n.b)*.5);bR=.42;bM=.2;}
  else if(id==9){bA=max(barra(u,.115,.008),max(linea(v-1.03,.02),linea(v-.08,.014)));A=(sd%5)==0?vec3(.5):vec3(.02);bR=.45;bM=.4;}
  else{vec3 W=cPueblo((sd>>4)%8);float mt=dot(vW,vec3(Nw.z,0.,-Nw.x));if(abs(Nw.y)>.5)mt=u;vec4 a=bT(8.,vec2(mt,vW.y)*.36,nm);A=(id==8?mix(W,vec3(.7,.67,.61),.5):W)*mix(vec3(1.),a.rgb/.70,.75)*(.84+.3*nb.g);bN=nm*.6;A=mix(A,A*vec3(.62,.58,.52),smoothstep(1.2,0.,v)*(.25+.75*n.b)*.5);}
  A*=1.-.25*uWet;bR=mix(bR,bR*.6,uWet);bN*=smoothstep(70.,12.,dist);
  RECORTE
  diffuseColor.rgb=A;diffuseColor.a=bA; }`;

/** far: sólo fachadas lejanas; msaa: hay multimuestreo y las rejas pueden usar cobertura por alfa */
export function buildingMaterial(far, msaa = true) {
  const m = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0 }); if (msaa && !far) m.alphaToCoverage = true;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.uniforms.uLod = uLod; const VA = '#undef USE_BATCHING\nflat varying int vT;attribute vec4 d0;attribute vec2 d1;varying vec2 vB;flat varying ivec4 vD;flat varying ivec2 vE;varying vec3 vNw;varying vec3 vW;\n';
    s.vertexShader = VA + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=uv;vD=ivec4(d0+.5);vT=vD.y>>6;vD.y&=63;vE=ivec2(d1+.5);vNw=normal;vW=(modelMatrix*vec4(transformed,1.)).xyz;\n');
    s.fragmentShader = 'flat varying int vT;uniform vec4 uLod;precision highp sampler2DArray;uniform sampler2DArray uAlb,uNor;uniform sampler2D uNoise,uNear;uniform float uLit,uWet;uniform vec3 uSunDir;varying vec2 vB;flat varying ivec4 vD;flat varying ivec2 vE;varying vec3 vNw;varying vec3 vW;\n' + LAMP_P + pal('cPueblo', ['#f6f1e6', '#efdcb6', '#e9c281', '#e2e4de', '#dfa67c', '#f7f2ea', '#ecd6ae', '#d6dcc6']) + pal('cPer', ['#d9d5ca', '#bdbab2', '#cdbe9d', '#7b553b', '#8f8a80', '#4b5f4c', '#e6e3dc', '#5b4030']) + COMUN + SALAS + 'float bR=.9,bM=0.,bA=1.;vec2 bN=vec2(0.);vec3 bE=vec3(0.);\n' + s.fragmentShader
      .replace('#include <map_fragment>', (far ? '' : LOD_P()) + CUERPO.replace('LEJOS_CORTA', far ? 'if(texture2D(uNear,vec2((vW.x+5000.)/10000.,(-vW.z+7500.)/15000.)).r>.5)discard;' : '')
        .replace('RECORTE', msaa ? 'if(bA<.04)discard;' : 'if(bA<.98&&bA<fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))))discard;bA=1.;'))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=bR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=bM;')
      .replace('#include <normal_fragment_maps>', `{vec3 N=normalize(vNw);bool ho=abs(N.y)>.93,te=vD.y==56;vec3 t=ho?vec3(1.,0.,0.):normalize(vec3(N.z,0.,-N.x)),b=ho?vec3(0.,0.,-1.):normalize(cross(N,t));if(!ho&&b.y<0.)b=-b;vec3 wn=normalize(N+(te?-t:t)*bN.x+(te?-b:b)*bN.y);normal=normalize((viewMatrix*vec4(wn,0.)).xyz);}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=bE+diffuseColor.rgb*lampAt(vW,vNw);');
  };
  m.customProgramCacheKey = () => (far ? 'edif-lejos' : 'edif') + (msaa ? '' : 'd');
  // sombras: rejas, barandillas y vidrios dejan pasar la luz (tramado)
  if (!far) { const d = m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.onBeforeCompile = s => { s.vertexShader = '#undef USE_BATCHING\nattribute vec4 d0;flat varying float vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=mod(d0.y,64.);'); s.fragmentShader = 'flat varying float vK;\n' + s.fragmentShader.replace('#include <map_fragment>', 'if((vK>50.5&&vK<53.5)||(vK>8.5&&vK<9.5)){if(fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>.3)discard;}'); }; d.customProgramCacheKey = () => 'edif-sombra'; }
  return m;
}
