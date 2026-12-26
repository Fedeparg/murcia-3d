"""Cubierta real del suelo sin edificar, sobre la clase fina de 24_vegetacion.py. Las fotos de calle enseñan que lo que en la ortofoto sale pardo y áspero
es hierba seca alta con matas, no tierra; que lo claro sí está pelado; y que un paño verde, liso y grande es un bancal sembrado.
  python pipeline/cubierta.py [rx_ry…]  -> data/raw/cubierta/{rx}_{ry}.npz (suelo: 1000×1000, 1 m, fila 0 al sur). Lo lee 21_ground.py.
Clases nuevas: 11 herbazal seco alto con matas · 12 tierra pelada · 13 bancal verde · 14 asfalto fuera de la calzada dibujada (aparcamientos y arcenes). Las demás, como en 24_vegetacion.py"""
import sys,os,importlib; sys.path.insert(0,'pipeline')
import numpy as np,shapely,rasterio.features as rf
from rasterio.transform import Affine; from scipy import ndimage as ndi; from multiprocessing import Pool
MG=40
def region(rr):
    V=importlib.import_module('24_vegetacion'); from geo import X0,Y0; rx,ry=rr; ox,oy=X0+rx*1000,Y0+ry*1000; x0,y1=ox-MG,oy+1000+MG; n=1000+2*MG; A=Affine(1,0,x0,0,-1,y1); bx=shapely.box(x0,y1-n,x0+n,y1)
    ras=lambda gs:rf.rasterize([(g,1) for g in gs if not g.is_empty],out_shape=(n,n),transform=A,fill=0,dtype='uint8').astype(bool) if len(gs) else np.zeros((n,n),bool)
    a=V.foto(x0,y1,2*n).reshape(n,2,n,2,3); L2=a.mean(-1); a=a.mean((1,3)); L=a.mean(-1)
    # clase de partida y copas, con el margen de las regiones vecinas
    C0=np.zeros((n,n),np.uint8); M=np.zeros((n,n),bool); S=np.zeros((n,n),bool)
    for i in(-1,0,1):
        for j in(-1,0,1):
            k=(rx+i,ry+j); f=f'data/raw/veg/{k[0]}_{k[1]}.npz'; g=f'data/raw/copas/{k[0]}_{k[1]}.npz'
            if not os.path.exists(f): continue
            z=np.load(f,allow_pickle=True)['suelo'][::-1]; c=np.load(g) if os.path.exists(g) else {'m':np.zeros(500000,np.uint8),'s':np.zeros(500000,np.uint8)}; u=lambda q:np.unpackbits(c[q]).reshape(2000,2000).reshape(1000,2,1000,2).max((1,3))[::-1].astype(bool)
            y=MG-j*1000; x=MG+i*1000; ya,yb,xa,xb=max(0,y),min(n,y+1000),max(0,x),min(n,x+1000)
            for D,s in((C0,z),(M,u('m')),(S,u('s'))): D[ya:yb,xa:xb]=s[ya-y:yb-y,xa-x:xb-x]
    k=V.TE.query(bx); k=k[V.lev[k]==0]; cal=ras(shapely.buffer(V.LS[k],V.w[k]/2+V.sw[k]+.3)); cz=k[V.surf[k]==0]; asf0=ras(shapely.buffer(V.LS[cz],V.w[cz]/2)); bm=ras(V.G[V.TB.query(bx)]); wat=ras(V.WA[V.TW.query(bx)])
    au=[E for E in k if V.E[E]['cls'] in('motorway','trunk')]; dA=ndi.distance_transform_edt(~ras(shapely.buffer(V.LS[au],V.w[au]/2))) if len(au) else np.full((n,n),999.)
    g2=lambda z,s=2.:ndi.gaussian_filter(z,s); s0=np.sqrt(np.maximum(0,g2((L2**2).transpose(0,2,1,3).reshape(n,n,4).mean(-1),3.)-g2(L,3.)**2)); liso=(s0<7.5)&(g2(a[...,1]-a[...,0])>2.5)&(g2(a[...,1]-a[...,2])>3)&~cal&~bm&~wat    # un bancal verde y liso no es copa, aunque sea oscuro
    H=np.array(V.chm[max(0,int(V.Y1-y1)):int(V.Y1-y1)+n,max(0,int(x0-X0)):int(x0-X0)+n],np.float32); H=np.pad(H,((max(0,-int(V.Y1-y1)),0),(max(0,-int(x0-X0)),0)))[:n,:n]; H=np.pad(H,((0,n-H.shape[0]),(0,n-H.shape[1])))
    ban0=ndi.binary_opening(liso&(ndi.uniform_filter((liso&(H<1.2)).astype(np.float32),15)>.7),iterations=4); M&=~ban0; S&=~ban0
    no=ndi.binary_dilation(M,iterations=1)|S|bm|wat|ndi.binary_dilation(cal,iterations=1); W=(~no).astype(np.float32)
    def sm(z,s): return ndi.gaussian_filter(z*W,s)/np.maximum(ndi.gaussian_filter(W,s),1e-3)       # media de lo que se ve de verdad: ni copas, ni sombras, ni calles
    R,G,B=[sm(a[...,c],2.) for c in range(3)]; Ls=(R+G+B)/3; gr=G-R; gb=G-B; rb=R-B; hue=ndi.gaussian_filter(W,2.)<.06
    q=L2.transpose(0,2,1,3).reshape(n,n,4); v1=(q**2).mean(-1); sd=np.sqrt(np.maximum(0,sm(v1,3.)-sm(L,3.)**2)); mata=ndi.uniform_filter(M.astype(np.float32),15)
    ruido=ndi.gaussian_filter(np.random.default_rng(rx*31+ry).normal(size=(n,n)),6.); ruido/=ruido.std()                                   # el borde entre pelado y herbazal es a corros
    C=C0.copy(); dB=ndi.distance_transform_edt(~bm) if bm.any() else np.full((n,n),999.); nat=(np.isin(C0,(0,2,6,9))|((C0==3)&((rb>19)|(dB>14)&(rb>15))))&~bm      # el pavimento claro que tira a pardo o queda lejos de las casas es tierra
    ver=(gr>2.2)&(gb>3); f=ndi.uniform_filter((ver&(sd<9)&~M).astype(np.float32),13)
    seco=nat&~ver; t=Ls+4*ruido-18*np.minimum(mata,.4)
    C[seco&(t<124)]=11; C[seco&(t>=124)&(t<139)]=0; C[seco&(t>=139)]=np.where(rb<17,9,12)[seco&(t>=139)]
    lab=nat&~ver&(sd<9.5)&(Ls<118)&(dA>30)&(ndi.uniform_filter((sd<9.5).astype(np.float32),17)>.75)&(mata<.12); C[ndi.binary_opening(lab,iterations=4)]=2          # labrado: liso, oscuro y grande
    C[ver&nat]=6; ban=ndi.binary_opening((f>.72)&(nat|(C0==7)),iterations=3)|(ban0&(nat|(C0==7))); C[ndi.binary_dilation(ban,iterations=3)&(ver|ban0)&(nat|(C0==7))]=13
    C[(dA<34)&(C==6)&~M]=np.where(gr>5,6,11)[(dA<34)&(C==6)&~M]                                       # al borde de la autovía, verde de verdad o herbazal
    # asfalto y solera gris que la calzada dibujada no cubre: gris neutro, liso, pegado a la calle
    gris=(np.abs(gr)<4.6)&(rb>-4)&(rb<17)&(Ls>74)&(Ls<158)&(sd<11.5)&~no&~bm; gris=ndi.binary_opening(gris,iterations=1); gris=ndi.binary_closing(gris|asf0,iterations=2)&~asf0
    lb,m=ndi.label(gris|asf0); 
    if m:
        toca=np.unique(lb[asf0]); dentro=np.isin(lb,toca[toca>0]); cerca=ndi.distance_transform_edt(~asf0)<16; g=gris&dentro&cerca; g=ndi.binary_opening(g,iterations=1); l2,m2=ndi.label(g)
        if m2: g=(np.bincount(l2.ravel())>45)[l2]&g; C[g&~bm]=14
    # lo que no se ve (copa, sombra) toma la clase de lo que tiene al lado; pinar y frutales mandan sobre eso
    fijo=(np.isin(C0,(1,3,4,5,7,8))&~nat)|(C==13); idx=ndi.distance_transform_edt(hue&~fijo,return_distances=False,return_indices=True); C=C[idx[0],idx[1]]
    P=np.stack([ndi.uniform_filter((C==c).astype(np.float32),5) for c in range(15)]).argmax(0).astype(np.uint8)
    P=P[MG:MG+1000,MG:MG+1000][::-1]; os.makedirs('data/raw/cubierta',exist_ok=True); np.savez_compressed(f'data/raw/cubierta/{rx}_{ry}.npz',suelo=P); return rr,np.bincount(P.ravel(),minlength=15)
if __name__=='__main__':
    import time; T0=time.time(); todo=[tuple(map(int,s.split('_'))) for s in sys.argv[1:]] or [(x,y) for y in range(15) for x in range(10)]; T=np.zeros(15,int)
    with Pool(min(2,len(todo))) as p:
        for rr,c in p.imap_unordered(region,todo): T+=c; print(f'[{time.time()-T0:5.1f}s]',rr,np.round(c/1e6,2),flush=True) if len(todo)<20 else None
    print(f'[{time.time()-T0:5.1f}s]','clases',np.round(T/T.sum(),3))
