"""Grafo viario (navegación, tráfico, minimapa), vía del tranvía, estructuras y relieve."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,pickle,json,math,collections,shapely,re,pyarrow.parquet as pq
from scipy import ndimage as ndi; from scipy.sparse.csgraph import connected_components; from scipy.sparse import coo_matrix
from geo import *; from pack import *
rd=pickle.load(open('data/raw/roads.pkl','rb')); E=rd['E']; npos=rd['npos']; tr=pickle.load(open('data/raw/trim.pkl','rb')); gr=np.load('data/raw/ground5.npy')
import objetos_calle; objetos_calle.Calle(E,npos).semaforos()                # semáforos que se ven en las fotos (los mismos que usa 24_street.py)
# vías de servicio que en OSM pasan por dentro de un edificio (muelles, garajes, galerías de centro comercial): se dibujan, pero ni el tráfico ni el piloto cuentan con ellas
_J=[i for i,e in enumerate(E) if e['cls'] in('service','unknown') and e['level']==0 and e['lf']+e['lb']>0]; _B=pickle.load(open('data/raw/blds2.pkl','rb'))['G']; _T=shapely.STRtree(_B); _L=np.array([shapely.LineString(E[i]['c']) for i in _J]); _i,_j=_T.query(_L.copy(),predicate='intersects'); _d=np.zeros(len(_J)); np.add.at(_d,_i,shapely.length(shapely.intersection(_L[_i],np.asarray(_B,object)[_j]))); _n=0
for i,d,l in zip(_J,_d,shapely.length(_L)):
    if d>max(1.5,min(4.,.25*l)): E[i]['lf']=E[i]['lb']=0; _n+=1
print('vías de servicio por dentro de edificios, sin tráfico',_n)
keep=[]
for i,e in enumerate(E):
    c=e['c']; 
    if (c[:,0]>X0-250).all() and (c[:,0]<X1+250).all() and (c[:,1]>Y0-250).all() and (c[:,1]<7750).all(): keep.append(i)
used=sorted({n for i in keep for n in(E[i]['a'],E[i]['b'])}); nm={n:k for k,n in enumerate(used)}
C=['motorway','primary','secondary','tertiary','unclassified','residential','living_street','service','unknown','pedestrian','track','cycleway','footway','path','steps']; names=['']; ni={'':0}; A=collections.defaultdict(list); X=[];Y=[]
for i in keep:
    e=E[i]
    if e['name'] not in ni: ni[e['name']]=len(names); names.append(e['name'])
    c=np.round(e['c']*50).astype(np.int32); k=np.r_[True,(np.abs(np.diff(c,axis=0)).sum(1)>0)]; c=c[k]
    if len(c)<2: c=np.round(e['c'][[0,-1]]*50).astype(np.int32)
    X.append(c[:,0]);Y.append(c[:,1]); A['n'].append(len(c)); A['a'].append(nm[e['a']]);A['b'].append(nm[e['b']]); A['cls'].append(C.index(e['cls'])); A['lf'].append(e['lf']);A['lb'].append(e['lb']); A['w'].append(min(255,round(e['w']*10))); A['lw'].append(round(e['lw']*20)); A['sw'].append(round(e['sw']*20)); [A[z].append(min(255,round((e.get(z) or e['w']/2)*10))) for z in('hi','hd')]; A['sp'].append(e['sp']); A['name'].append(ni[e['name']])
    fl=e['one']|(2 if e.get('rb') else 0)|(4 if e.get('sigb') else 0)|(8 if e.get('siga') else 0)|(16 if e['link'] else 0)|(32 if e['urb'] else 0)|(64 if e.get('giv') else 0)|(128 if e.get('stop') else 0)|(e['pk']<<8)|(1024 if e['level']>0 else 0)|(2048 if e['level']<0 else 0)
    A['fl'].append(fl); A['surf'].append(e['surf']); A['ta'].append(min(255,round(tr[i][0]*10)));A['tb'].append(min(255,round(tr[i][1]*10)))
    if e['level']: A['si'].append(len(A['fl'])-1); A['sza'].append(round(e['za']*100));A['szb'].append(round(e['zb']*100));A['sh'].append(round(e.get('hump',0)*100))
ty=dict(n=np.uint16,a=np.uint32,b=np.uint32,cls=np.uint8,lf=np.uint8,lb=np.uint8,w=np.uint8,lw=np.uint8,sw=np.uint8,sp=np.uint8,name=np.uint16,fl=np.uint16,surf=np.uint8,ta=np.uint8,tb=np.uint8,hi=np.uint8,hd=np.uint8,si=np.uint32,sza=np.uint16,szb=np.uint16,sh=np.int16)
ar={k:np.array(v).astype(ty[k]) for k,v in A.items()}
x=np.concatenate(X);y=np.concatenate(Y); ar['dx']=np.diff(x,prepend=0).astype(np.int32);ar['dy']=np.diff(y,prepend=0).astype(np.int32); np_=np.round(npos[used]*50).astype(np.int32); ar['nx']=np_[:,0];ar['ny']=np_[:,1]
# tranvía: cadena L1 en ambos sentidos
T=[r for r in rd['rail'] if r['cls']=='tram']; tramlines=[np.round(np.asarray(r['g'].coords),2).tolist() for r in T if r['name']=='L1']; 
lv=[[(v,b) for v,b in r['lv']] for r in T if r['name']=='L1']
st=[]
for q in pq.read_table('data/raw/infrastructure.parquet',columns=['class','names','geometry']).to_pylist():
    if q['class'] in('stop_position','platform'):
        g=shapely.centroid(shapely.from_wkb(q['geometry'])); X_,Y_=fwd(g.x,g.y); n=(q['names'] or {}).get('primary')
        if n and X0<X_<X1 and Y0<Y_<Y1: st.append([n,round(float(X_),1),round(float(Y_),1)])
# barrios / pedanías para el nombre de zona
P=lambda x,y:[round(float(x),1),round(float(y),1)]
places=dict(umu=[-2655,3585],condomina=[-560,6150],catedral=[925,-120],circular=[831,740],fuensanta=[1890,-5250],estacion=[905,-1230],ikea=[-430,4580],monteagudo=[3700,3800],merced=[1155,345],toros=[1535,-25],malecon=[470,-330])
print('nodos',len(used),'aristas',len(keep),'nombres',len(names)); n=pack('app/data/graph.bin',ar,dict(cls=C,names=names,tram=tramlines,tramlv=lv,paradas=st,places=places)); print('grafo',n)
# relieve: 5 m con los nudos intermedios de 2,5 m donde hacen falta (pipeline/suelo.py)
import suelo; suelo.empaqueta()
f=np.load('data/raw/dtm100.npy'); q=np.round(f*10).astype(np.int32); print('lejano',pack('app/data/far.bin',dict(h=delta(q.astype(np.uint16),1)),dict(n=521,x0=-26000,s=100,q=10)))
