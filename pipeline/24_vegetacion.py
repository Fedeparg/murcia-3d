"""Vegetación y suelo reales a partir de la ortofoto PNOA (0,47 m) y del modelo de altura de copas (1 m).
Por bloques de 1 km: copas una a una (posición, altura, radio, especie), piscinas con su forma, y clase fina de suelo a 1 m.
Salidas: data/raw/veg/{rx}_{ry}.npz (lo lee 21_ground.py) y app/data/o/base.jpg (color del suelo sin copas, casas ni calles).
Clases finas: 0 tierra y pasto seco · 1 césped · 2 labrado en surcos · 3 pavimento claro de parcela · 4 barro cocido · 5 matorral de sierra · 6 huerta verde · 7 bajo frutales · 8 pinocha y hojarasca · 9 grava/zahorra"""
import sys,os,time,pickle; sys.path.insert(0,'pipeline')
import numpy as np,shapely,pnoa,rasterio.features as rf
from rasterio.transform import Affine
from scipy import ndimage as ndi; from scipy.spatial import cKDTree
from shapely import STRtree; from PIL import Image; from multiprocessing import Pool
from geo import *
T0=time.time(); log=lambda *a:print(f'[{time.time()-T0:5.1f}s]',*a,flush=True)
S,MG=.5,32          # metros por píxel y margen
rd=pickle.load(open('data/raw/roads.pkl','rb')); E=rd['E']; B=pickle.load(open('data/raw/blds2.pkl','rb')); G=B['G']; ST=np.asarray(B['st'])
gr=np.load('data/raw/ground5.npy'); chm=np.load('data/raw/chm.npy',mmap_mode='r'); urban=np.load('data/raw/urban5.npy')
LS=np.array([shapely.LineString(e['c']) for e in E]); lev=np.array([e['level'] for e in E]); surf=np.array([e['surf'] for e in E]); w=np.array([e['w'] for e in E]); sw=np.array([e['sw'] for e in E]); rk=np.array([e['rank'] for e in E]); TE=STRtree(LS); TB=STRtree(G)
import pyarrow.parquet as pq
pr=lambda g:shapely.transform(g,lambda a:np.column_stack(fwd(a[:,0],a[:,1])))
WA=[pr(shapely.from_wkb(x['geometry'])) for x in pq.read_table('data/raw/water.parquet',columns=['class','geometry']).to_pylist() if x['class'] in('pond','water','reservoir','river','basin','canal')]; WA=np.array([g for g in WA if 'Poly' in g.geom_type]); TW=STRtree(WA)
PK=[pr(shapely.from_wkb(x['geometry'])) for x in pq.read_table('data/raw/land_use.parquet',columns=['class','geometry']).to_pylist() if x['class'] in('park','garden','grass','village_green')]; PK=np.array([g for g in PK if 'Poly' in g.geom_type]); TP=STRtree(PK)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def foto(x0,y1,n):
    """ventana n×n a S m/px, norte arriba, bilineal"""
    g=17; W=n*S; xs=np.linspace(x0,x0+W,g); ys=np.linspace(y1,y1-W,g); X,Y=np.meshgrid(xs,ys); u,v=pnoa.px(X.ravel(),Y.ravel()); u=u.reshape(g,g)-.5; v=v.reshape(g,g)-.5
    t=(np.arange(n)+.5)/n*(g-1); I=np.minimum(t.astype(int),g-2); f=t-I
    def up(z): r=z[:,I]*(1-f)+z[:,I+1]*f; return r[I]*(1-f)[:,None]+r[I+1]*f[:,None]
    U,V=up(u),up(v); a0,b0,a1,b1=int(U.min())>>8,int(V.min())>>8,int(U.max()+1)>>8,int(V.max()+1)>>8; M=np.full(((b1-b0+1)*256,(a1-a0+1)*256,3),90,np.uint8)
    for p in range(a0,a1+1):
        for q in range(b0,b1+1):
            T=pnoa.tile(p,q)
            if T is not None: M[(q-b0)*256:(q-b0+1)*256,(p-a0)*256:(p-a0+1)*256]=T
    return np.stack([ndi.map_coordinates(M[...,c].astype(np.float32),[V-b0*256,U-a0*256],order=1,mode='nearest') for c in range(3)],-1)
def region(rr):
    rx,ry=rr; ox,oy=X0+rx*1000,Y0+ry*1000; x0,y1=ox-MG,oy+1000+MG; n=int((1000+2*MG)/S); A=Affine(S,0,x0,0,-S,y1); bx=shapely.box(x0,y1-n*S,x0+n*S,y1); rng=np.random.default_rng(rx*100+ry)
    ras=lambda gs,**k:rf.rasterize([(g,1) for g in gs if not g.is_empty],out_shape=(n,n),transform=A,fill=0,dtype='uint8',**k).astype(bool) if len(gs) else np.zeros((n,n),bool)
    a=foto(x0,y1,n); L=a.mean(-1); s1=lambda z,s:ndi.gaussian_filter(z,s); R_,G_,B_=[s1(a[...,c],1.6) for c in range(3)]; gR,gB,Ls=G_-R_,G_-B_,s1(L,.9)
    k=TE.query(bx); k=k[(lev[k]==0)]; r=k[surf[k]==0]; calz=ras(shapely.buffer(LS[r],w[r]/2)); acera=ras(shapely.buffer(LS[r],w[r]/2+sw[r])); cam=ras(shapely.buffer(LS[k],np.maximum(w[k]/2,.8)))
    bq=TB.query(bx); bm=ras(G[bq]); dB=ndi.distance_transform_edt(~bm)*S if bm.any() else np.full((n,n),999.); wat=ras(WA[TW.query(bx)]); park=ras(PK[TP.query(bx)])
    xs=x0+(np.arange(n)+.5)*S; ys=y1-(np.arange(n)+.5)*S
    lo=lambda f,res,o:ndi.map_coordinates(f,[np.repeat(((ys-Y0+500)/res)[:,None],n,1),np.repeat(((xs-X0+500)/res)[None],n,0)],order=o,mode='nearest')
    el=lo(gr,5,1); ub=lo(urban.astype(np.float32),5,1)>.5
    H=ndi.map_coordinates(np.array(chm[max(0,int(Y1-y1)-2):int(Y1-y1+n*S)+4,max(0,int(x0-X0)-2):int(x0-X0+n*S)+4],np.float32),[np.repeat((Y1-ys-.5-max(0,int(Y1-y1)-2))[:,None],n,1),np.repeat((xs-X0-.5-max(0,int(x0-X0)-2))[None],n,0)],order=1,mode='constant')
    # --- vegetación: verde frente a rojo y azul; las sombras tiran a azul. El croma del JPEG es basto (2 m), el detalle lo pone la luminancia
    verde=ss(-1.5,4.5,gR+.25*np.clip(gB,-6,14))*ss(-3.5,3.,gB)
    Lloc=ndi.gaussian_filter(L,9); osc=ss(96,66,Ls)*(.35+.65*ss(5,-9,Ls-Lloc)+.65*ss(76,56,Ls)).clip(0,1); alto=ss(1.6,3.2,H)
    sombra=ss(3.5,-1.5,gB)*ss(62,46,Ls)
    T=verde*osc*(1-sombra*(1-alto*.8)); T=np.maximum(T,alto*verde*ss(118,92,Ls)); T=np.maximum(T,alto*ss(3.2,5.5,H)*ss(80,60,Ls)*.8)     # copas en la sombra de la ciudad: sólo por altura
    sierra=(ndi.uniform_filter(((el>88)&~ub).astype(np.float32),41)>.5)&(np.repeat((ys<-4300)[:,None],n,1)|(el>120)|np.repeat((ys>2500)[:,None],n,1))
    # arbolitos sueltos sobre tierra clara: mancha oscura pequeña que no tira a rojo ni a azul (el croma ya no los distingue)
    man=ndi.gaussian_filter(L,1.6)-ndi.gaussian_filter(L,7); T=np.maximum(T,ss(-8,-15,man)*ss(-15,-8,gR)*ss(1,6,gB)*ss(1.5,3,dB)*(~acera)*ss(108,84,Ls))
    T[bm|wat]=0; M=T>.46; M=ndi.binary_opening(M,iterations=1)|(ndi.binary_opening(T>.6)); D=ndi.distance_transform_edt(M)*S
    # --- copas: máximos de la distancia al borde + relieve de luz y altura (copas juntas)
    tx=s1(L,2.)-s1(L,6.); F=np.minimum(s1(D,1.),4.2)+.05*np.clip(tx,-14,14)+.10*np.minimum(s1(H,2.),14)*M
    m1=ndi.maximum_filter(F,size=7); big=(D>2.6)|(H>5); m2=ndi.maximum_filter(F,size=13); pk=M&(D>.7)&np.where(big,F>=m2,F>=m1); j,i=np.where(pk); f=F[j,i]; o=np.argsort(-f); j,i,f=j[o],i[o],f[o]
    P=np.column_stack([i,j])*S; keep=np.ones(len(P),bool)
    if len(P):
        t=cKDTree(P); sep=np.where(H[j,i]>5,3.4+.12*H[j,i],np.clip(1.25*D[j,i],1.9,3.6))
        for q in range(len(P)):
            if keep[q]:
                for z in t.query_ball_point(P[q],sep[q]):
                    if z>q: keep[z]=False
    j,i=j[keep],i[keep]; P=P[keep]; N=len(P)
    out=np.zeros((0,5),np.float32); cit=np.zeros((n,n),bool)
    if N:
        mj,mi=np.where(M); d,q=cKDTree(P).query(np.column_stack([mi,mj])*S,distance_upper_bound=8.5); ok=np.isfinite(d); ar=np.bincount(q[ok],minlength=N)*S*S; cx=np.bincount(q[ok],mi[ok]*S,N)/np.maximum(ar/S/S,1); cy=np.bincount(q[ok],mj[ok]*S,N)/np.maximum(ar/S/S,1)
        rad=np.sqrt(ar/np.pi); use=ar>1.8; X,Y=x0+(cx+S/2),y1-(cy+S/2); c=lambda v:np.clip((v/S).astype(int),0,n-1); ci,cj=c(cx),c(cy)
        hc=ndi.maximum_filter(H,size=5)[cj,ci]*1.1; els=el[cj,ci]; sr=sierra[cj,ci]; u_=ub[cj,ci]; lz=L[cj,ci]; gg=gR[cj,ci]; db=dB[cj,ci]; pq_=park[cj,ci]
        # marco regular de frutales: vecinos a distancia parecida y copas parecidas
        t=cKDTree(P); kd,ki=t.query(P,k=min(6,N)); kd=np.where(np.isfinite(kd),kd,99); nn=kd[:,1:5]; md=np.median(nn,1); rg=(np.std(nn,1)/np.maximum(md,.1)); same=np.std(rad[np.minimum(ki[:,1:5],N-1)],1)
        fr=(rad<3.1)&(hc<6.)&(md>1.9)&(md<8.)&(rg<.42)&(same<1.)&~sr&~pq_; t30=cKDTree(P); fr_=fr.astype(float); vz=t30.query_ball_point(P,16); fr=np.array([fr_[v].mean()>.40 and len(v)>=7 for v in vz]); fr&=(rad<3.5)&(hc<6.5)&~sr&((dB[cj,ci]>5)|~u_)
        cell=((X//70).astype(int)*7919+(Y//70).astype(int)*104729)%1000/1000.; s=rng.random(N); e2=rng.random(N); h=np.maximum(hc,1.25*rad+1.1); sp=np.zeros(N,int)
        # calle más próxima: los árboles de alineación de una misma calle son de la misma especie
        kk=k[(rk[k]>0)&(surf[k]!=12)]; cal=np.full(N,-1); dc=np.full(N,99.)
        if len(kk):
            tk=STRtree(LS[kk]); (qa,qb),dd=tk.query_nearest(shapely.points(X,Y),max_distance=14,return_distance=True,all_matches=False); cal[qa]=kk[qb]; dc[qa]=dd-w[kk[qb]]/2
        al=(dc<4.5)&u_&(dc>-6); hn={z:(hash_(E[z]['name']) if E[z]['name'] else (z*37%100)/100) for z in np.unique(cal[cal>=0])}; hs=np.array([hn[z] if z>=0 else 0 for z in cal])
        alb=(Y<-4300)                                              # La Alberca y Santo Ángel: pinar urbano
        for q in range(N):
            z=s[q]; ra,hh=rad[q],h[q]
            if fr[q]: sp[q]=(3 if cell[q]<.6 else 2 if cell[q]<.88 else 7); h[q]=np.clip(1.15*ra+1.15,1.9,4.2) if sp[q]!=7 else np.clip(1.3*ra+1.2,2.2,5)
            elif sr[q]:                                            # sierra: pino carrasco y, lo bajo, lentisco y coscoja
                sp[q]=4 if hc[q]>2.6 or ra>1.9 else 9; h[q]=max(hc[q],1.7*ra+2.2) if sp[q]==4 else np.clip(ra*1.1,.7,2.2)
            elif al[q] and not(alb[q] and hc[q]>5.5):
                e=hs[q]; sp[q]=(0 if e<.34 else 8 if e<.55 else 6 if e<.68 else 2 if e<.82 else 1) if hh>4.6 or ra>2.2 else (2 if e>.3 else 0); 
                if z<.08: sp[q]=[0,8,2,6][int(e2[q]*4)]
            elif alb[q] and (db[q]<45 or u_[q]):                    # jardines de chalé
                if hh>6 or ra>3: sp[q]=4 if z<.80 else 1 if z<.85 else 6 if z<.91 else 10 if z<.94 else 0
                elif hh>3.4: sp[q]=4 if z<.26 else 7 if z<.45 else 2 if z<.6 else 5 if z<.76 and ra<1.7 else 1 if z<.86 else 0
                else: sp[q]=9 if z<.5 else 2 if z<.68 else 7 if z<.8 else 5 if ra<1.5 else 3
            elif u_[q] or pq_[q]:
                if hh>7 or ra>3.2: sp[q]=0 if z<.38 else 6 if z<.6 else 4 if z<.75 else 8 if z<.88 else 1
                elif hh>3.6: sp[q]=2 if z<.22 else 8 if z<.40 else 1 if z<.6 else 0 if z<.80 else 5 if ra<1.8 else 7
                else: sp[q]=9 if z<.55 else 2 if z<.85 else 7
            else:                                                  # huerta suelta y casas de campo
                if hh>7: sp[q]=4 if z<.24 else 10 if z<.42 else 1 if z<.62 else 6 if z<.8 else 0
                elif hh>3.6: sp[q]=7 if z<.34 else 1 if z<.44 else 3 if z<.66 else 2 if z<.76 else 0 if z<.9 else 5
                else: sp[q]=3 if z<.38 else 9 if z<.7 else 7
            if ra<1.35 and hc[q]>5 and not al[q]: sp[q]=5 if z<.6 else 1
            if ra<1.0 and sp[q] in(4,0,6,8) and hc[q]<5: sp[q]=9
            if sp[q]==9: h[q]=np.clip(h[q],.8,2.6)
        keepb=use&~((sp==9)&(rad<.85))
        # --- el tronco nunca en calzada: se lleva a la tapia o acera más próxima y la copa vuela sobre la calle
        dn,(nj,ni)=ndi.distance_transform_edt(calz|cam,return_indices=True); bad=(calz|cam)[cj,ci]
        d2,(ej,ei)=ndi.distance_transform_edt(calz|cam|bm,return_distances=True,return_indices=True); d3,(fj,fi)=ndi.distance_transform_edt(~(ndi.binary_erosion(~(calz|cam|bm|wat),iterations=1)),return_indices=True)
        mv=d3[cj,ci]*S; ok=mv<4.6; pz=mv>0; X=np.where(pz&ok,x0+(fi[cj,ci]+.5)*S,X); Y=np.where(pz&ok,y1-(fj[cj,ci]+.5)*S,Y); keepb&=ok
        for q in np.where(fr&keepb)[0]: cit[max(0,cj[q]-5):cj[q]+6,max(0,ci[q]-5):ci[q]+6]=True
        m=keepb&(X>=ox)&(X<ox+1000)&(Y>=oy)&(Y<oy+1000); out=np.column_stack([X,Y,h.clip(.6,30),rad.clip(.6,6.8),sp])[m].astype(np.float32)
    # --- piscinas: turquesa; se vectoriza su contorno
    az=(B_-R_>16)&(G_-R_>7)&(Ls>62)&~bm&~wat&~ndi.binary_dilation(calz,iterations=2); az=ndi.binary_opening(az,iterations=1); az=ndi.binary_closing(az,iterations=2)&~bm; lb,nl=ndi.label(az); pis=[]
    if nl:
        sz=ndi.sum(az,lb,range(1,nl+1))*S*S
        for g,v in rf.shapes(lb.astype(np.int32),mask=az,transform=A):
            g=shapely.geometry.shape(g); ar=g.area
            if not 9<ar<1500: continue
            g=shapely.Polygon(g.exterior).buffer(1.1).buffer(-2.).buffer(.75).simplify(.28)      # contorno suave, sin escalones
            if g.geom_type!='Polygon' or g.is_empty or g.area<8: continue
            mr=g.minimum_rotated_rectangle; 
            if g.area/mr.area<.55: continue
            if g.area/mr.area>.84: g=mr.buffer(-.08)
            c=g.centroid
            if ox<=c.x<ox+1000 and oy<=c.y<oy+1000: pis.append(g)
    # --- clase fina del suelo a 1 m
    copa=ndi.binary_dilation(M,iterations=1); som=(Ls<58)&~copa; std=np.sqrt(np.maximum(0,ndi.uniform_filter(L*L,9)-ndi.uniform_filter(L,9)**2)); RG=R_-G_; RB=R_-B_
    vp=(verde>.62)&(gB>4); cerca=ub|(dB<28); C=np.zeros((n,n),np.uint8); suave=std<11
    C[~sierra&~cerca&suave&(ndi.uniform_filter((~vp&~copa).astype(np.float32),25)>.7)&(dB>18)]=2
    C[sierra]=5; C[ndi.binary_dilation(cit,iterations=2)&~cerca]=7; C[ndi.binary_dilation(cit,iterations=2)&cerca&(RG>1)]=7
    jard=(ub&(dB<30))|(dB<13); C[vp&~sierra]=np.where(jard[vp&~sierra],1,6); C[ndi.binary_dilation(cit,iterations=2)&(dB>12)&~sierra]=7
    pav=cerca&~vp&~sierra&(dB<26)&(Ls>92)&(np.abs(RG)<13)&(RB<34)&(std<30); C[pav]=3; C[cerca&~vp&~sierra&(dB<18)&(RG>17)&(Ls>66)]=4; C[~sierra&~vp&(Ls>128)&(RB<40)&(dB<60)&~pav]=9
    nob=copa|som; den=ndi.uniform_filter((M&(H>4.5)).astype(np.float32),21)>.62; idx=ndi.distance_transform_edt(nob|bm|calz,return_distances=False,return_indices=True); C=C[idx[0],idx[1]]; C[den&~pav&(H>4)]=8
    C=C[::2,::2]; no=(bm|calz)[::2,::2]; cn=[ndi.uniform_filter((C==v).astype(np.float32),5) for v in range(10)]; C=np.argmax(cn,0).astype(np.uint8); m=int(MG); C=C[m:m+1000,m:m+1000]
    # --- color del suelo limpio (para el tinte): 4 m por píxel, con peso
    wt=(~(copa|som|bm|calz|(az))).astype(np.float32); m=int(MG/S); q=8; cut=lambda z:z[m:m+2000,m:m+2000].reshape(250,q,250,q,*z.shape[2:]).mean((1,3)); col=cut(a*wt[...,None]); ww=cut(wt)
    np.savez_compressed(f'data/raw/veg/{rx}_{ry}.npz',t=out,col=col.astype(np.float32),w=ww.astype(np.float32),suelo=C[::-1],pool=np.array([shapely.to_wkb(g) for g in pis],object)); return rr,len(out),len(pis),np.bincount(out[:,4].astype(int),minlength=12),np.bincount(C.ravel(),minlength=10)
def hash_(s):
    h=0
    for c in s: h=(h*31+ord(c))%1000003
    return h%1000/1000
def base():
    """tinte del suelo: se rellenan los huecos con el entorno (pirámide de gaussianas)"""
    H,W=15*250,10*250; col=np.zeros((H,W,3),np.float32); w_=np.zeros((H,W),np.float32)
    for ry in range(15):
        for rx in range(10):
            z=np.load(f'data/raw/veg/{rx}_{ry}.npz',allow_pickle=True); j=(14-ry)*250; col[j:j+250,rx*250:rx*250+250]=z['col']; w_[j:j+250,rx*250:rx*250+250]=z['w']
    out=np.zeros_like(col); left=np.ones((H,W),np.float32)
    for sg in(.6,2,5,12,30): g=ndi.gaussian_filter(w_,sg); c=np.stack([ndi.gaussian_filter(col[...,k],sg) for k in range(3)],-1)/np.maximum(g,1e-5)[...,None]; a=np.clip(g*(1.6 if sg<1 else 4),0,1)*left; out+=c*a[...,None]; left-=a
    out+=np.array([128,118,98])*left[...,None]; r=out/255; l=r.mean(-1,keepdims=True); r=l+(r-l)*1.12; r=np.clip((r-.03)/.95,0,1)*np.array([1.02,1.,.95])      # mismo tono que 23_pnoa.py
    Image.fromarray((np.clip(r,0,1)*255).astype(np.uint8)).resize((2048,3072),Image.LANCZOS).save('app/data/o/base.jpg',quality=84); log('base.jpg',os.path.getsize('app/data/o/base.jpg')//1000,'KB')
if __name__=='__main__':
    os.makedirs('data/raw/veg',exist_ok=True); a=sys.argv[1:]; todo=[tuple(map(int,s.split('_'))) for s in a if '_' in s] or [(x,y) for y in range(15) for x in range(10)]
    if a!=['base']:
        tot=0; SPc=np.zeros(12,int); CC=np.zeros(10,int)
        with Pool(3) as p:
            for rr,n,np_,c,cc in p.imap_unordered(region,todo): tot+=n; SPc+=c; CC+=cc; log(rr,'copas',n,'piscinas',np_) if len(todo)<30 or rr[0]==0 else None
        log('copas',tot,'por especie',SPc,'suelo',np.round(CC/CC.sum(),3))
    if len(todo)==150 : base()
