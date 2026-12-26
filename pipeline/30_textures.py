"""Biblioteca de materiales: cada capa se simula como relieve + color (sin imágenes externas) y se guarda como color .webp y altura .jpg."""
import numpy as np, sys, os, json
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw
from concurrent.futures import ProcessPoolExecutor
N=1024; OUT='app/data/t/'; os.makedirs(OUT,exist_ok=True)
def rng(s): return np.random.default_rng(s)
def norm(a): a=a-a.min(); return a/a.max()
def fbm(seed,beta=2.,lo=1,hi=None,ax=1.,ay=1.):
    """ruido espectral periódico; beta alto = más suave; ax, ay estiran"""
    f=np.fft.fftfreq(N)*N; fx,fy=np.meshgrid(f*ax,f*ay); r=np.hypot(fx,fy); r[0,0]=1e9; A=r**(-beta/2); A[r<lo]=0
    if hi: A*=np.exp(-(r/hi)**2)
    x=np.fft.ifft2(np.fft.fft2(rng(seed).standard_normal((N,N)))*A).real; x=(x-x.mean())/x.std(); return np.clip(x*.2+.5,0,1)
def blur(a,s): return ndi.gaussian_filter(a,s,mode='wrap')
YX=np.stack(np.meshgrid(np.arange(N),np.arange(N),indexing='xy'),-1).reshape(-1,2)+.5
def worley(seed,n,ax=1.,ay=1.,k=2,pts=None):
    p=rng(seed).random((n,2))*N if pts is None else pts; S=np.array([ax,ay]); T=cKDTree((p*S)%(N*S),boxsize=N*S); d,i=T.query(YX*S,k=k,workers=1); return d.reshape(N,N,k),i.reshape(N,N,k)
def L(v): return np.asarray(v,float)/255
def mix(a,b,t): t=np.asarray(t)[...,None] if np.ndim(t)==2 else t; return a*(1-t)+b*t
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def ao(h,s=6,k=1.2): return np.clip(1-k*np.clip(blur(h,s)-h,0,1),.35,1)
def cracks(seed,n,w=1.2,warp=26):
    """red de grietas: bordes de Voronoi deformados"""
    wx=(fbm(seed+1,2.4)-.5)*warp*4; wy=(fbm(seed+2,2.4)-.5)*warp*4; p=rng(seed).random((n,2))*N; T=cKDTree(p,boxsize=N); q=(YX+np.stack([wx.ravel(),wy.ravel()],-1))%N; d,_=T.query(q,k=2); e=(d[:,1]-d[:,0]).reshape(N,N); return 1-ss(0,w*2,e)
def save(name,c,h,q=86):
    c=np.clip(c,0,1); h=np.clip(norm(h),0,1); Image.fromarray((c*255+.5).astype(np.uint8)).save(OUT+name+'.webp',quality=q,method=5); Image.fromarray((h*255+.5).astype(np.uint8),'L').save(OUT+name+'_h.jpg',quality=88)
    return name,[round(float(x),4) for x in ((c**2.2).mean((0,1)))]

def asfalto():
    """aglomerado gastado: árido de ~9 mm (4 px) apenas más claro que el betún. A dos metros debe leerse gris liso; las roderas, parches y juntas las pone el sombreador"""
    n=62000; d,i=worley(1,n); r=rng(2); stone=ss(.3,1.6,d[...,1]-d[...,0]); id_=i[...,0]; v=r.random(n)[id_]; cara=(r.random(n)[id_]>.45)*stone; tint=np.stack([.97+.06*r.random(n),.98+.03*r.random(n),.96+.07*r.random(n)],-1)[id_]
    c=L([92,89,84])[None,None]*(.95+.10*fbm(3,1.2))[...,None]; c=mix(c,L([112,109,103])*(.88+.24*v)[...,None]*tint,cara*.8); c*=(.95+.10*fbm(4,1.0))[...,None]; hueco=ss(.62,.8,fbm(7,.5,lo=60))*(1-cara); c*=(1-.22*hueco)[...,None]
    l=np.clip(c,0,1)**2.2; c=(l*(.1036/l[...,1].mean()))**(1/2.2); return save('asfalto',c,blur(cara*(.6+.4*v)-hueco*.4,.7),82)
def cesped():
    r=rng(31); im=Image.new('RGB',(N,N),(58,58,30)); hm=Image.new('L',(N,N),30); d=ImageDraw.Draw(im); dh=ImageDraw.Draw(hm); patch=fbm(32,2.4); dry=fbm(33,2.0); K=52000
    for k in range(K):
        x,y=r.random(2)*N; f=k/K; p=patch[int(y),int(x)]; q=dry[int(y),int(x)]; l=r.uniform(9,24); a=r.random()*6.283; b=.40+.62*f+(p-.5)*.7; D=np.clip((q-.55)*3.2+r.normal(0,.22),0,1); g=np.array([74,104,34])*(1-D)+np.array([158,142,82])*D; g=g*b*r.uniform(.8,1.2); col=tuple(int(np.clip(t,0,255)) for t in g); x2,y2=x+np.cos(a)*l,y+np.sin(a)*l; mx,my=(x+x2)/2+r.normal(0,2),(y+y2)/2+r.normal(0,2); w=1 if r.random()<.45 else 2
        for ox in ([0] if 26<x<N-26 else [0,N,-N]):
            for oy in ([0] if 26<y<N-26 else [0,N,-N]): d.line([(x+ox,y+oy),(mx+ox,my+oy),(x2+ox,y2+oy)],fill=col,width=w); dh.line([(x+ox,y+oy),(mx+ox,my+oy),(x2+ox,y2+oy)],fill=int(40+200*f+r.uniform(-15,15)),width=w)
    c=np.asarray(im)/255.; h=np.asarray(hm)/255.; c=c*(.62+.38*ao(blur(h,.7),5,2.))[...,None]; return save('cesped',c,blur(h,.8),80)
def tierra():
    n=5200; d,i=worley(41,n); r=rng(42); rad=r.gamma(1.6,2.1,n)[i[...,0]]; rad=np.where(r.random(n)[i[...,0]]<.62,rad,0); wob=1+(fbm(43,1.2)-.5)*.9; st=1-ss(rad*.8,rad+1.2,d[...,0]*wob); dome=np.sqrt(np.clip(1-(d[...,0]*wob/np.maximum(rad,1))**2,0,1))*np.minimum(rad/9,1)*st
    f=fbm(44,1.7); c=mix(np.ones((N,N,1))*L([172,144,108]),L([140,112,80]),ss(.3,.7,f)); c*=(.8+.4*fbm(45,.6))[...,None]; tone=r.random((n,1))[i[...,0]]; sc=mix(np.ones((N,N,1))*L([188,174,152]),L([128,114,98]),tone[...,0]); c=mix(c,sc*(.85+.3*fbm(46,.8))[...,None],st)
    im=Image.fromarray((np.clip(c,0,1)*255).astype(np.uint8)); dr=ImageDraw.Draw(im); g2=fbm(47,2.2); 
    for k in range(15000):
        x,y=r.random(2)*N
        if g2[int(y),int(x)]<.5+r.random()*.16: continue
        a=r.random()*6.283; l=r.uniform(8,30); b=r.uniform(.6,1.15); G=r.random()<.28; col=tuple(int(t*b) for t in ((112,112,58) if G else (188,164,104)))
        for ox in (0,N,-N):
            for oy in (0,N,-N):
                if -40<x+ox<N+40 and -40<y+oy<N+40: dr.line([(x+ox,y+oy),(x+ox+np.cos(a)*l,y+oy+np.sin(a)*l)],fill=col,width=1)
    c=np.asarray(im)/255.; cr=cracks(48,120,1.4,14)*ss(.52,.66,fbm(49,2.2))*(1-st); c*=(1-.4*cr)[...,None]; h=dome*.9+f*.7+fbm(50,1.1)*.22-cr*.25; c*=(.5+.5*ao(norm(h),4,1.8))[...,None]; return save('tierra',c,h,82)
def hormigon():
    c=np.ones((N,N,1))*L([176,171,161]); a=fbm(51,2.4); c*=(.82+.34*a)[...,None]; c*=(.93+.14*fbm(52,.5))[...,None]; p,_=worley(53,2600); rp=rng(54).gamma(1.3,1.0,2600)[_[...,0]]; pore=1-ss(rp*.6,rp+.9,p[...,0]); c*=(1-.42*pore)[...,None]; s=ss(.55,.85,fbm(55,2.6,ay=.6)); c=mix(c,L([120,110,98]),s*.4); cr=cracks(56,5,1.,40); c*=(1-.5*cr)[...,None]; tr=fbm(57,1.4,ax=.25); c*=(.95+.1*tr)[...,None]; return save('hormigon',c,a*.35+tr*.25-pore*.6-cr*.6+fbm(58,.9)*.12)
def balasto():
    n=2300; d,i=worley(61,n); r=rng(62); g=d[...,1]-d[...,0]; id_=i[...,0]; nx=r.normal(0,.5,(n,2)); p=None; X,Y=np.meshgrid(np.arange(N),np.arange(N)); f=ss(0,5,g); h=f*(.55+.45*r.random(n)[id_])+fbm(63,1.)*.12; fac=r.random(n)[id_]; c=mix(np.ones((N,N,1))*L([158,148,136]),L([112,98,86]),fac); c*=(.75+.5*fbm(64,.9))[...,None]; c*=(.22+.78*f)[...,None]; d2,i2=worley(65,9000); c*=(.85+.3*r.random(9000)[i2[...,0]])[...,None]; return save('balasto',c,h)
def arena():
    f=fbm(71,2.0); c=mix(np.ones((N,N,1))*L([200,176,138]),L([176,150,112]),ss(.3,.7,f)); c*=(.86+.28*fbm(72,.25))[...,None]; n=7000; d,i=worley(73,n); r=rng(74); rad=r.gamma(1.4,1.0,n)[i[...,0]]; s=1-ss(rad*.7,rad+1.,d[...,0]); t=r.random(n)[i[...,0]]; c=mix(c,mix(np.ones((N,N,1))*L([214,200,178]),L([134,118,98]),t),s*.9); h=f*.6+s*.5+fbm(75,.8)*.2; c*=(.6+.4*ao(norm(h),3,1.5))[...,None]; return save('arena',c,h)
def enfoscado():
    a=fbm(81,2.3); b=fbm(82,1.3,ax=.7); c=np.ones((N,N,1))*L([226,224,219]); c*=(.88+.22*a)[...,None]; c*=(.95+.1*fbm(83,.4))[...,None]; sw=fbm(84,1.8,ax=.35,ay=1.2); c*=(.94+.12*sw)[...,None]; cr=cracks(85,7,.8,46)*ss(.45,.6,fbm(86,2.4)); c*=(1-.4*cr)[...,None]; g,_=worley(87,60000); gr=np.clip(1-g[...,0]/2.6,0,1); de=ss(.70,.74,fbm(88,2.2)); c=mix(c,L([176,160,140]),de*.55); return save('enfoscado',c,b*.35+sw*.3+gr*.30-cr*.5-de*.25+fbm(89,.9)*.2)
def ladrillo():
    R,C=16,4; H=N/R; W=N/C; X,Y=np.meshgrid(np.arange(N)+.5,np.arange(N)+.5); wx=(fbm(91,1.8)-.5)*5; wy=(fbm(92,1.8)-.5)*4; Xw=(X+wx)%N; Yw=(Y+wy)%N; row=(Yw//H).astype(int); X2=(Xw+(row%2)*W/2)%N; col=(X2//W).astype(int); id_=row*C+col; u=X2%W; v=Yw%H; e=np.minimum(np.minimum(u,W-u),np.minimum(v,H-v)); m=5.2; joint=1-ss(m-1.6,m+1.6,e+(fbm(93,.9)-.5)*3); r=rng(94); n=R*C
    cols=L([[168,92,66],[156,82,58],[178,104,76],[142,74,56],[186,118,88],[160,94,74]]); cols=cols.mean(0)+(cols-cols.mean(0))*.45; bc=cols[r.integers(0,6,n)][id_]*r.normal(1,.04,(n,1))[id_]; c=bc*(.82+.36*fbm(95,1.1))[...,None]; g,_=worley(96,24000); sp=1-ss(.6,1.7,g[...,0]); c=mix(c,L([92,50,40]),sp*.35); eff=ss(.62,.85,fbm(97,2.2)); c=mix(c,L([206,186,168]),eff*.10); mort=L([186,178,164])*(.82+.3*fbm(98,.8))[...,None]; c=mix(c,mort,joint); h=(1-joint)*(.62+.1*r.normal(0,1,n)[id_])+fbm(99,1.)*.18-sp*.12; c*=(.62+.38*ao(norm(h),4,1.5))[...,None]; l=np.clip(c,0,1)**2.2; c=(l*(np.array([.3956,.1682,.1096])/l.mean((0,1))))**(1/2.2); return save('ladrillo',c,h) # en las fotos los paños se leen casi lisos; la media no cambia (fachadas.js cuenta con ella)
def teja():
    C,R=5,5; W=N/C; H=N/R; X,Y=np.meshgrid(np.arange(N)+.5,np.arange(N)+.5); r=rng(101); ro=r.normal(0,5,(R,C*2)); col=(X//W).astype(int); s=(X%W)/W; cover=np.abs(s-.5)<.31; k2=col*2+cover; row0=(Y//H).astype(int); Ys=(Y+ro[row0,k2]+cover*H*.5)%N; row=(Ys//H).astype(int); t=(Ys%H)/H; xx=(s-.5)/.31; hc=np.sqrt(np.clip(1-xx**2,0,1)); s2=np.where(s<.5,s,s-1)/.24; hb=.30*np.clip(s2**2,0,1); h=np.where(cover,.42+.55*hc*(.92+.08*t),hb)+t*.16; id_=row*10+k2; b=r.normal(1,.12,R*10+20)[id_]; cols=L([[190,120,82],[176,100,66],[202,142,100],[160,90,64],[186,130,96],[150,96,74]]); c=cols[r.integers(0,6,R*10+20)[id_]]*b[...,None]; c*=(.78+.42*fbm(102,1.3))[...,None]
    li=ss(.56,.74,fbm(103,1.7)); c=mix(c,L([120,112,88]),li*.45); bl=ss(.6,.8,fbm(104,2.)); c=mix(c,L([70,60,50]),bl*.35); edge=ss(.93,1.,t); c*=(1-.55*(1-ss(0,.09,t)))[...,None]; h=h+fbm(105,1.)*.03; A=np.clip(1-1.9*np.clip(blur(h,16)-h,0,1),.18,1); c*=A[...,None]; return save('teja',c,h)
def baldosin():
    R,C=14,7; H=N/R; W=N/C; X,Y=np.meshgrid(np.arange(N)+.5,np.arange(N)+.5); row=(Y//H).astype(int); X2=(X+(row%2)*W/2)%N; col=(X2//W).astype(int); id_=row*C+col; u,v=X2%W,Y%H; e=np.minimum(np.minimum(u,W-u),np.minimum(v,H-v)); j=1-ss(1.6,3.6,e); r=rng(111); b=r.normal(1,.09,R*C)[id_]; c=np.ones((N,N,1))*L([178,110,82])*b[...,None]; c*=(.8+.38*fbm(112,1.5))[...,None]; s=ss(.5,.8,fbm(113,2.5)); c=mix(c,L([112,98,84]),s*.6); w=ss(.62,.8,fbm(114,2.1)); c=mix(c,L([206,196,180]),w*.3); c=mix(c,L([150,140,126])*.8,j*.8); return save('baldosin',c,.6-j*.4+r.normal(0,.05,R*C)[id_]+fbm(115,1.)*.1)
def seto():
    r=rng(121); im=Image.new('RGB',(N,N),(14,20,8)); hm=Image.new('L',(N,N),0); d=ImageDraw.Draw(im); dh=ImageDraw.Draw(hm); K=17000
    for k in range(K):
        f=k/K; x,y=r.random(2)*N; a=r.random()*6.283; l=r.uniform(16,30); w=l*r.uniform(.34,.5); b=.22+.85*f**1.15; g=np.array([[76,108,38],[92,124,46],[64,96,40],[112,134,56]][r.integers(0,4)])*b*r.uniform(.8,1.25); ca,sa=np.cos(a),np.sin(a); T=np.linspace(0,1,7); up=[(l*t,w*.5*np.sin(np.pi*t**.8)) for t in T]; pol=up+[(p[0],-p[1]) for p in up[::-1]]; hv=int(30+215*f)
        for ox in (0,N,-N):
            if not -40<x+ox<N+40: continue
            for oy in (0,N,-N):
                if not -40<y+oy<N+40: continue
                q=[(x+ox+p*ca-s*sa,y+oy+p*sa+s*ca) for p,s in pol]; d.polygon(q,fill=tuple(int(min(255,t)) for t in g)); h2=q[:7]+[(x+ox+l*ca,y+oy+l*sa),(x+ox,y+oy)]; d.polygon(h2,fill=tuple(int(min(255,t*1.16)) for t in g)); d.line([(x+ox,y+oy),(x+ox+l*ca,y+oy+l*sa)],fill=tuple(int(min(255,t*1.35)) for t in g)); dh.polygon(q,fill=hv)
    c=np.asarray(im)/255.; h=blur(np.asarray(hm)/255.,.8); c=c*(.45+.55*ao(h,7,1.8))[...,None]; return save('seto',c,h,82)
def corteza():
    a=fbm(131,1.5,ax=1.,ay=.18); d,i=worley(132,420,ay=.22); g=d[...,1]-d[...,0]; pl=ss(1,16,g+(fbm(133,1.4)-.5)*14); r=rng(134); t=r.random(420)[i[...,0]]; c=mix(np.ones((N,N,1))*L([150,134,114]),L([112,96,80]),t); c*=(.7+.6*a)[...,None]; c=mix(L([46,38,32])*np.ones((N,N,1)),c,.15+.85*pl); h=pl*.7+a*.4+fbm(135,1.1)*.15; c*=(.55+.45*ao(norm(h),6,1.5))[...,None]; return save('corteza',c,h)

def piedra():
    """mampostería de zócalo: cantos irregulares tomados con mortero"""
    n=64; p=rng(141).random((n,2))*N; S=np.array([.62,1.])
    for _ in range(6): # relajación de Lloyd: piedras de tamaño parecido
        _,i=worley(0,n,.62,1.,1,p); i=i[...,0].ravel(); q=(YX-p[i]+N/2)%N-N/2; p=(p+np.stack([np.bincount(i,q[:,k],n)/np.maximum(np.bincount(i,minlength=n),1) for k in (0,1)],-1))%N
    wx=(fbm(142,3.3)-.5)*60; wy=(fbm(143,3.3)-.5)*60; T=cKDTree((p*S)%(N*S),boxsize=N*S); d,i=T.query(((YX+np.stack([wx.ravel(),wy.ravel()],-1))%N)*S,k=2); e=(d[:,1]-d[:,0]).reshape(N,N); i=i[:,0].reshape(N,N); r=rng(144)
    e=e+(fbm(149,1.6)-.5)*7; st=ss(4,10,e); cols=L([[196,176,142],[178,156,122],[206,190,160],[164,146,120],[188,160,122],[172,164,148]]); c=cols[r.integers(0,6,n)][i]*r.normal(1,.09,(n,1))[i]; c*=(.74+.5*fbm(145,1.4))[...,None]; ve=fbm(146,1.8,ax=.5,ay=2.); c*=(.9+.2*ve)[...,None]; c=mix(L([176,166,148])*(.8+.3*fbm(147,.8))[...,None],c,st)
    h=st*(.55+.25*r.random(n)[i]+.2*ss(10,60,e))+fbm(148,1.3)*.28; c*=(.5+.5*ao(norm(h),6,1.7))[...,None]; return save('piedra',c,h)

# ---- racimos de hojas con transparencia para las copas
def hojas(kind):
    M=1024; r=rng(200+kind); im=Image.new('RGBA',(M,M),(0,0,0,0)); d=ImageDraw.Draw(im); C=M/2
    pal=[[[96,124,52],[82,110,44],[112,138,64],[72,98,42]],[[84,104,58],[96,116,70],[72,92,50]],[[138,146,112],[120,130,98],[154,160,128],[104,116,84]],[[60,92,34],[74,106,40],[50,82,32],[90,118,46]]][kind]; n=[230,900,620,250][kind]
    for k in range(9): # ramillas
        a=k/9*6.283+r.normal(0,.2); x=y=C; 
        for s in range(9): a+=r.normal(0,.16); x2,y2=x+np.cos(a)*46,y+np.sin(a)*46; d.line([(x,y),(x2,y2)],fill=(92,78,58,255),width=max(2,7-s)); x,y=x2,y2
    for k in range(n):
        f=k/n; a=r.random()*6.283; R=np.sqrt(r.random())*C*.80; x,y=C+np.cos(a)*R,C+np.sin(a)*R; b=(.55+.55*f)*r.uniform(.82,1.2); g=np.array(pal[r.integers(0,len(pal))])*b; th=a+r.normal(0,.75) if kind!=0 else r.random()*6.283; l=[r.uniform(74,112),r.uniform(70,120),r.uniform(44,70),r.uniform(70,100)][kind]; w=l*[.52,.045,.24,.42][kind]; ca,sa=np.cos(th),np.sin(th)
        if kind==1: d.line([(x,y),(x+ca*l,y+sa*l)],fill=tuple(int(t) for t in g)+(255,),width=4); continue
        T=np.linspace(0,1,9); up=[(l*t,w*.5*np.sin(np.pi*t**.75)*(1+.12*np.sin(t*40)*(kind==0))) for t in T]; bend=r.normal(0,.12); P=lambda p,s:(x+p*ca-(s+bend*p*p/l)*sa,y+p*sa+(s+bend*p*p/l)*ca); q=[P(*p) for p in up]+[P(p,-s) for p,s in up[::-1]]; col=lambda m:tuple(int(min(255,t*m)) for t in g)+(255,); d.polygon(q,fill=col(.9)); d.polygon([P(*p) for p in up]+[P(l,0),P(0,0)],fill=col(1.1)); d.line([P(0,0),P(l*.5,0),P(l,0)],fill=col(1.4),width=2)
    A=np.asarray(im).astype(float)/255; a=A[...,3]; bl=ndi.gaussian_filter(a,24); c=A[...,:3]; w=a[...,None]; fill=np.stack([ndi.gaussian_filter(c[...,k]*a,18)/(ndi.gaussian_filter(a,18)+1e-4) for k in range(3)],-1); c=c*w+fill*(1-w); o=np.dstack([c,a]); Image.fromarray((np.clip(o,0,1)*255).astype(np.uint8)).resize((512,512),Image.LANCZOS).save(OUT+f'hoja{kind}.webp',quality=84,method=5,exact=True); return f'hoja{kind}',None
def hoja(k): return hojas(k)
F=[asfalto,cesped,tierra,hormigon,balasto,arena,enfoscado,ladrillo,teja,baldosin,seto,corteza,piedra]
def run(j): return hojas(j) if isinstance(j,int) else globals()[j]()
if __name__=='__main__':
    J=[f.__name__ for f in F]+[0,1,2,3]
    if len(sys.argv)>1: J=[int(a) if a.isdigit() else a for a in sys.argv[1:]]
    with ProcessPoolExecutor(3) as ex: res=list(ex.map(run,J))
    p=OUT+'medias.json'; m=json.load(open(p)) if os.path.exists(p) else {}; m.update({k:v for k,v in res if v}); json.dump(m,open(p,'w')); print(m); os.system(f'du -sh {OUT}')
