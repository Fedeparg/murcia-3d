"""Cola de fotos del Catastro: sólo parcelas cuya fachada NO se ve ya en las fotos de calle (08_calle.py).
Escribe pedidos.txt (lo que falta, por utilidad) y retira las vistas a vistas_calle.txt."""
import sys,json,pickle,os,importlib.util; sys.path.insert(0,'pipeline')
import numpy as np,shapely
s=importlib.util.spec_from_file_location('f','pipeline/07_fachadas.py'); f=importlib.util.module_from_spec(s); s.loader.exec_module(f); D=f.D
d=pickle.load(open('data/raw/catastro.pkl','rb')); g=np.array(d['g']); h=np.nan_to_num(np.array(d['height'],float)); ref=np.array([s.split('.')[-1].split('_')[0] for s in d['id_source']])
I=np.load('data/raw/calle/indice.npz'); P=shapely.points(I['x'],I['y'])
# vista = foto a menos de 35 m que la tiene en el campo (360, o rumbo a ±55°) y sin otro edificio en medio
i,j=shapely.STRtree(P).query(g,predicate='dwithin',distance=35); L=shapely.shortest_line(P[j],g[i]); c=shapely.get_coordinates(L).reshape(-1,2,2); v=c[:,1]-c[:,0]
b=shapely.centroid(g[i]); q=np.c_[(c[:,1,0]+shapely.get_x(b))/2,(c[:,1,1]+shapely.get_y(b))/2]-c[:,0]; a=np.degrees(np.arctan2(q[:,0],q[:,1])); ok=I['p'][j]|(np.abs((a-I['r'][j]+180)%360-180)<55); i,j,c,v=i[ok],j[ok],c[ok],v[ok]
R=shapely.linestrings(np.stack([c[:,0],c[:,0]+v*.93],1)); T=shapely.STRtree(g); n=np.zeros(len(R),bool); u,w=T.query(R,predicate='intersects'); m=w!=i[u]; n[u[m]]=True
vis=set(ref[i[~n]]); print('parcelas vistas en fotos de calle',len(vis),'de',len(set(ref)))
G={}
for k,r in enumerate(ref): G.setdefault(r,[]).append(k)
E=pickle.load(open('data/raw/roads10.pkl','rb'))['E']
AV=['Gran Vía','Ronda de Levante','Constituc','Torre de Romo','Primo de Rivera','Alfonso X','Libertad','Infante','Floridablanca','Juan de Borb','Jaime I','Primero de Mayo','La Fama','El Rollo','Circular','Ronda Norte','Alameda de Col','San Antón','Juan XXIII','Intendente','Santiago y Zaraiche','Avenida de Murcia','Avenida de Beniaj']
tr=set(p[:14] for p in (open(D+'/sin_foto.txt').read().split() if os.path.exists(D+'/sin_foto.txt') else [])); hecha=lambda r:r in tr or os.path.exists(f'{D}/{r}.jpg')
ce=shapely.centroid(g); CI=(np.abs(shapely.get_x(ce)-850)<1750)&(np.abs(shapely.get_y(ce)-450)<2250) # sólo la ciudad: Libertad, Constitución o Primero de Mayo se repiten en las pedanías
av={}
for a in AV:
    l=[shapely.LineString(np.asarray(e['c'])[:,:2]) for e in E if a in (e.get('name') or '')]
    if not l: continue
    z=shapely.unary_union(l); k=np.where((shapely.distance(g,z)<32)&(h>8)&(shapely.area(g)>90)&CI)[0]; C=[]
    for x in k[np.argsort(-h[k]*np.sqrt(np.minimum(shapely.area(g[k]),1500)))]:
        r=ref[x]; p=shapely.get_coordinates(shapely.centroid(g[x]))[0]
        if r in vis or hecha(r) or any(np.hypot(*(p-o))<45 for _,o in C): continue # una cada 45 m: la de al lado se parece
        C.append((r,p))
    av[a]=[r for r,_ in C]; print('%-22s %3d'%(a,len(C)))
orig=D+'/pedidos_todos.txt'
if not os.path.exists(orig): os.rename(D+'/pedidos.txt',orig)
ped=[r for r in open(orig).read().split() if not hecha(r)]; que=[r for r in ped if r not in vis]; print('pedidos',len(ped),'→ siguen haciendo falta',len(que)); open(D+'/vistas_calle.txt','w').write('\n'.join(r for r in ped if r in vis))
# reparto: dos de avenida, una de lo pedido por los agentes; las avenidas por turnos para que ninguna se quede a cero si el servicio corta
t=[]; k=0
while any(len(v)>k for v in av.values()): t+=[v[k] for v in av.values() if len(v)>k]; k+=1
o=[]
while t or que: o+=t[:2]+que[:1]; t=t[2:]; que=que[1:]
o=list(dict.fromkeys(o)); open(D+'/pedidos.tmp','w').write('\n'.join(o)+'\n'); os.replace(D+'/pedidos.tmp',D+'/pedidos.txt'); print('cola',len(o))
j=D+'/orden.json'; O=json.load(open(j)); N=[r for r in O if r not in vis]; json.dump(N,open(j,'w')); print('orden general',len(O),'→',len(N))
