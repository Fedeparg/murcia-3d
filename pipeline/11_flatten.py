"""Relieve de partida a 2,5 m (base25.npy): MDT sin el bulto de los edificios, y llano bajo los edificios singulares."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np, json, re, shapely, pickle, os
from scipy import ndimage as ndi
from geo import *; from suelo import P,NX,NY,DIR
import rasterio.features as rf; from rasterio.transform import Affine
h=np.load('data/raw/dtm25.npy').astype(np.float32); assert h.shape==(NY,NX),h.shape
# --- bajo los edificios se rellena con el suelo de alrededor; en la ciudad se quita además el ruido de coches y setos
bg=pickle.load(open('data/raw/bld.pkl','rb'))['g']; bm=rf.rasterize([(g,1) for g in bg if not g.is_empty],out_shape=(NY,NX),transform=Affine(P,0,X0-500-P/2,0,P,Y0-500-P/2),all_touched=True,dtype='uint8').astype(bool); bm=ndi.binary_dilation(bm)
u5=np.load('data/raw/urban5.npy').astype(np.float32); urb=np.repeat(np.repeat(u5,2,0),2,1); urb=np.pad(urb,((0,NY-urb.shape[0]),(0,NX-urb.shape[1])),'edge')
G=lambda a,s:ndi.gaussian_filter(a,s,truncate=3)
gd=rf.rasterize([(g,1) for g in [*bg,*pickle.load(open('data/raw/catastro.pkl','rb'))['g']] if g is not None and not g.is_empty and g.area>450],out_shape=(NY,NX),transform=Affine(P,0,X0-500-P/2,0,P,Y0-500-P/2),all_touched=True,dtype='uint8').astype(bool); gd=ndi.binary_dilation(gd,iterations=3)   # a las naves grandes el MDT les deja un bulto más ancho que la planta
w=(~(bm|gd)).astype(np.float32); num=np.zeros_like(h); den=np.zeros_like(h)
for s,k in((3,1.),(9,.05),(28,.002)): num+=k*G(h*w,s); den+=k*G(w,s)
sl=np.hypot(*np.gradient(G(h,8),P)).astype(np.float32); f=np.clip((.32-sl)/.12,0,1)*G(bm.astype(np.float32),1.2); f=np.where(bm,np.maximum(f,np.clip((.32-sl)/.12,0,1)),f); fl=num/np.maximum(den,1e-9); f=np.maximum(f,np.where(gd,np.clip((h-fl-.6)/.8,0,1),0)); h1=h*(1-f)+fl*f   # donde la ladera es fuerte manda el MDT
u=G(urb,6); h=u*G(h1,2.2)+(1-u)*G(h1,.6); print('edificios: cambio p99 %.2f m'%np.percentile(np.abs(h1-np.load('data/raw/dtm25.npy'))[bm],99))
# --- edificios singulares: el relieve LiDAR incluye el propio bulto de los grandes
mon=json.load(open('docs/monumentos.json')); js=open('app/js/landmarks.js').read(); cota={k:float(c) for k,c in re.findall(r"key: '(\w+)'.*?cota: ([\d.]+)",js)}; ids=dict(re.findall(r"key: '(\w+)'.*?id: '([0-9a-f-]{36})'",js))
for k,i in ids.items(): mon.setdefault(k,dict(nombre=k,id=i,cota=cota[k],centro=None,area=0,footprint=[]))
mon.pop('minarete',None); json.dump(mon,open('docs/monumentos.json','w'),ensure_ascii=False)
# los que se dibujan en lm_*.js no llevan la cota en landmarks.js: su solera es ésta («biblioteca» es hoy la Regional: va con su propia cota, como los demás)
cota.update(aulario=100.,thader=91.,ikea=80.,cc_condomina=108.6,estadio=108.2); L=open('app/js/lm_plantas.js').read(); L=json.JSONDecoder().raw_decode(L[L.index('{'):])[0]
llanos={k:v['footprint'] for k,v in mon.items() if len(v['footprint'])>2 and k in cota}; llanos.update({k:[q[:2] for q in L[k]['p']] for k in('aulario','thader','ikea')})
xs=X0-500+np.arange(NX)*P; ys=Y0-500+np.arange(NY)*P; fijo=np.zeros(h.shape,bool)
# los demás singulares se modelaron sobre la cota que lm_plantas.js guarda en cada vértice: su solar se queda como estaba (interpolado desde el perímetro) y empalma en 12 m
for k,v in L.items():
    if k in llanos: continue
    p=np.array(v['p'],float); f=np.arange(0,1,.125)[:,None,None]; q=(p[None]*(1-f)+np.roll(p,-1,0)[None]*f).reshape(-1,3); Q=shapely.Polygon(p[:,:2]).buffer(0); x0,y0,x1,y1=Q.bounds; a,b=np.searchsorted(xs,[x0-16,x1+16]); c,d=np.searchsorted(ys,[y0-16,y1+16]); X,Y=np.meshgrid(xs[a:b],ys[c:d]); D=shapely.distance(Q,shapely.points(X,Y))
    w=1/(.5+(X[...,None]-q[:,0])**2+(Y[...,None]-q[:,1])**2)**1.5; z=(w*q[:,2]).sum(-1)/w.sum(-1); t=np.clip((D-2.5)/12,0,1); t=t*t*(3-2*t); h[c:d,a:b]=z*(1-t)+h[c:d,a:b]*t
for k,v in llanos.items():
    Q=shapely.Polygon(v).buffer(0); z=cota[k]; pad=30; x0,y0,x1,y1=Q.bounds; a,b=np.searchsorted(xs,[x0-pad,x1+pad]); c,d=np.searchsorted(ys,[y0-pad,y1+pad]); X,Y=np.meshgrid(xs[a:b],ys[c:d]); D=shapely.distance(Q,shapely.points(X,Y)); s=h[c:d,a:b]
    if k=='estadio': D2=shapely.distance(Q.buffer(-14),shapely.points(X,Y)); t=np.clip(D2/9,0,1); r=np.minimum(s,(z-.35)*(1-t)+s*t)
    else: t=np.clip((D-3)/22,0,1); t=t*t*(3-2*t); r=(z-.05)*(1-t)+s*t
    print(k,'corrección máx. %.1f m'%np.abs(r-s).max()); h[c:d,a:b]=r; fijo[c:d,a:b]|=D<=P
np.save(DIR+'base25.npy',h.astype(np.float32)); np.save(DIR+'fijo25.npy',fijo)
