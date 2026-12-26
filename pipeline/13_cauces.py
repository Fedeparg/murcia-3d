"""Cauces: lámina de agua del Segura y del Reguerón (Guadalentín), plana de orilla a orilla y sin subir nunca aguas abajo.
El relieve lleva los puentes como si fueran presas: aquí se excava el lecho hasta el nivel del agua y se deja la orilla por encima.
Va después de 12 y antes de 20/21/22. Escribe ground25.npy, ground5.npy y data/raw/agua.pkl (polígonos y nivel). El nivel sale siempre de base25.npy, el relieve sin rasantes."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,shapely,pickle,pyarrow.parquet as pq
from shapely import STRtree
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from geo import *; from suelo import P as MP,NX,NY,DIR,cuantiza,guarda
pr=lambda g:shapely.transform(g,lambda a:np.column_stack(fwd(a[:,0],a[:,1])))
g=np.load(DIR+'ground25.npy'); go=np.load(DIR+'base25.npy')[::2,::2]; H,W=g.shape; box=shapely.box(X0-450,Y0-450,X0+10450,Y0+15450); PASO=10
wat=[(x['class'],(x['names'] or {}).get('primary') or '',shapely.make_valid(pr(shapely.from_wkb(x['geometry'])))) for x in pq.read_table('data/raw/water.parquet').to_pylist()]
lin=[(n,q) for c,n,a in wat if c=='river' and 'Line' in a.geom_type and a.intersects(box) for q in shapely.get_parts(a.intersection(box)) if q.length>1]
pol=[a for c,n,a in wat if c=='river' and 'Poly' in a.geom_type and a.intersects(box)]
# --- nivel: percentil bajo del relieve junto al eje, suavizado y monótono aguas abajo
PX=[];PZ=[];ejes={}
for r in('Segura','Guadalentín'):
    m=shapely.line_merge(shapely.union_all([q for n,q in lin if r in n])); lados=ndi.minimum_filter(go,5 if r=='Segura' else 3)
    for q in shapely.get_parts(m):
        if q.length<60: continue
        s=np.arange(0,q.length,PASO); p=shapely.get_coordinates(shapely.line_interpolate_point(q,s)); z=ndi.map_coordinates(lados,[(p[:,1]-Y0+500)/5,(p[:,0]-X0+500)/5],order=0)
        z=ndi.gaussian_filter1d(ndi.percentile_filter(z,25,17,mode='nearest'),6,mode='nearest'); k=max(1,len(z)//6)
        if np.median(z[:k])<np.median(z[-k:]): z=z[::-1]; p=p[::-1]          # la línea venía dibujada al revés; al Reguerón, un metro más de hondo: el LiDAR se queda en el carrizo
        z=np.minimum.accumulate(z)-(1. if r!='Segura' else .1); PX.append(p); PZ.append(z); ejes.setdefault(r,[]).append(q); print(r,round(q.length),'m · nivel',z[0].round(2),'→',z[-1].round(2))
PX=np.vstack(PX); PZ=np.concatenate(PZ); T=cKDTree(PX)
def nivel(x,y):
    d,i=T.query(np.column_stack([np.ravel(x),np.ravel(y)]),k=4,distance_upper_bound=160); w=1/np.maximum(d,1)**2; w[~np.isfinite(d)]=0; s=w.sum(1); return np.where(s>0,(w*np.r_[PZ,0][i]).sum(1)/np.maximum(s,1e-12),np.nan)
# --- lámina: el polígono donde lo hay; si no, el ancho visto en la ortofoto (Segura 12 m; Reguerón, un hilo de 5 m dentro de un cauce de 16)
P=shapely.union_all(pol); S=shapely.union_all(ejes['Segura']); R=shapely.union_all(ejes['Guadalentín'])
agua=shapely.make_valid(shapely.union_all([P,S.difference(P).buffer(6.),R.difference(P).buffer(2.5)])); cauce=shapely.union_all([agua,R.buffer(8.)])
# --- relieve (en las autovías se respeta la plataforma entera: el talud del Reguerón se comía el arcén de la MU-30)
rd=pickle.load(open(DIR+'roads.pkl','rb'))['E']; suelo=[e for e in rd if e['level']==0]; vias=np.array([shapely.LineString(e['c']) for e in suelo]); med=np.array([max(e['w']/2+e['sw'],(max(e['hi'],e['hd'])+.9) if e.get('hi') else 0) for e in suelo]); TV=STRtree(shapely.buffer(vias,med+1.8)); bm=ndi.binary_dilation(np.load('data/raw/bmask5.npy'),iterations=1)
shapely.prepare(cauce); zona=cauce.buffer(16); shapely.prepare(zona); jj,ii=np.mgrid[0:H,0:W]; xs=X0-500+ii.ravel()*MP; ys=Y0-500+jj.ravel()*MP; m=shapely.contains_xy(zona,xs,ys); xs,ys=xs[m],ys[m]; jj,ii=jj.ravel()[m],ii.ravel()[m]
pt=shapely.points(xs,ys); L=nivel(xs,ys); da=shapely.distance(agua,pt); dc=shapely.distance(cauce,pt); via=np.zeros(len(pt),bool); via[TV.query(pt,predicate='intersects')[0]]=True; ed=bm[np.minimum(jj//2,bm.shape[0]-1),np.minimum(ii//2,bm.shape[1]-1)]
z=g[jj,ii]; n=z.copy(); ok=np.isfinite(L); firme=via|ed
d=ok&(da==0)&~via; ds=shapely.distance(agua.boundary,pt); n[d]=L[d]+np.where(ds[d]<1.5*MP,.35,0.)                                                              # lecho
f=ok&(da>0)&(dc==0)&~firme; n[f]=np.minimum(z[f],L[f]+.25+.12*da[f])                       # cauce seco del Reguerón
o=ok&(dc>0)&~firme; n[o]=np.minimum(z[o],L[o]+.4+.62*np.maximum(dc[o]-1,0))                                # talud: baja hasta la orilla
b=ok&(da>0); n[b]=np.maximum(n[b],L[b]+.35)                                                # y nunca por debajo del agua
g[jj,ii]=n; dz=n-z; print('nudos',len(z),'· lecho rebajado',(dz[d]<-.2).sum(),'máx',(-dz[d]).max().round(1),'· talud rebajado',(dz[o]<-.2).sum(),'· orilla subida',(dz[b]>.05).sum(),'máx',dz[b].max().round(2)); cr=[e['cls'] for e,l in zip(suelo,vias) if l.intersects(agua)]; print('calles a ras que cruzan el agua:',len(cr),cr[:8])
guarda(g)
# --- nivel en malla de 25 m para el navegador (NaN lejos del río)
gx=X0+np.arange(401)*25.; gy=Y0+np.arange(601)*25.; X,Y=np.meshgrid(gx,gy); cerca=shapely.distance(agua,shapely.points(X.ravel(),Y.ravel()))<60; N=np.full(X.size,np.nan); N[cerca]=nivel(X.ravel()[cerca],Y.ravel()[cerca]); pickle.dump(dict(agua=agua,cauce=cauce,nivel=N.reshape(X.shape)),open(DIR+'agua.pkl','wb')); print('malla de nivel',np.isfinite(N).sum(),'nudos')
