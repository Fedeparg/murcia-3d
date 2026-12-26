"""Buscador de direcciones: calles y números reales (OpenAddresses vía Overture, CC BY 4.0) + calles de OSM sin números -> app/data/lugares.json
Formato: {v, sitios:[[nombre,x,y]], zonas:[...], calles:[[nombre, iz, x, y, [n1,dx1,dy1, n2,dx2,dy2, ...]]]}; dx,dy en metros respecto a x,y. Número con letra: texto."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,pyarrow.parquet as pq,shapely,json,unicodedata,re,collections,os
from shapely import STRtree
from geo import *
qt=lambda s:re.sub(r'[^a-z0-9 ]+',' ',''.join(c for c in unicodedata.normalize('NFD',s.lower()) if unicodedata.category(c)!='Mn')).strip()
TIP=r'^(calle|avenida|plaza|paseo|camino|carril|carretera|ronda|vereda|travesia|callejon|senda|alameda|glorieta|autovia|urbanizacion|partida|paraje|calle de|cuesta|rincon|pasaje) '
nuc=lambda s:re.sub(r'\b(de|del|la|las|los|el|y)\b',' ',qt(s)); nuc_=lambda s:' '.join(nuc(s).split())
rd=pq.read_table('data/raw/segment.parquet',columns=['names','geometry','subtype']).to_pylist(); osm=collections.defaultdict(collections.Counter); geo=collections.defaultdict(list)
for r in rd:
    n=(r['names'] or {}).get('primary')
    if r['subtype']!='road' or not n: continue
    g=shapely.from_wkb(r['geometry']); osm[nuc_(n)][n]+=1; geo[n].append(g)
PAL=collections.defaultdict(collections.Counter)
for n,c in list(((n,sum(1 for _ in g)) for n,g in geo.items()))+[((r['names'] or {}).get('primary') or '',1) for r in pq.read_table('data/raw/division_area.parquet',columns=['names']).to_pylist()+pq.read_table('data/raw/place.parquet',columns=['names']).to_pylist()]:
    for w in re.findall(r'[^\W\d_]{3,}',n): PAL[qt(w)][w.lower()]+=1
def til(w):
    c=PAL.get(qt(w)); b=c.most_common(1)[0][0] if c else w
    a=next((x for x,k in (c or {}).items() if qt(x)!=x and k>=.4*c.most_common(1)[0][1]),None) if c else None
    return a or b
MEN={'de','del','la','las','los','el','y','a','en'}
def bonito(s):
    k=nuc_(s)
    if k in osm: return osm[k].most_common(1)[0][0]
    w=[til(p) if re.fullmatch(r'[^\W\d_]{3,}',p) else p for p in s.lower().split()]; return ' '.join(p if i and p in MEN else (p.upper() if re.fullmatch(r'[ivx]+',p) and len(p)>1 else p[:1].upper()+p[1:]) for i,p in enumerate(w))
# zonas: barrio o pedanía que contiene el punto (la división más pequeña)
dv=[]
for r in pq.read_table('data/raw/division_area.parquet').to_pylist():
    n=(r['names'] or {}).get('primary')
    if n and r['subtype'] in ('locality','neighborhood','macrohood','microhood','localadmin'): g=shapely.from_wkb(r['geometry']); dv.append((g.area,n,g))
dv.sort(key=lambda t:t[0]); tr=STRtree([d[2] for d in dv]) if dv else None
def zonas(lon,lat,mun):
    o=np.array(mun,dtype=object)
    if tr is None: return o
    i,j=tr.query(shapely.points(lon,lat),predicate='within'); 
    for a in np.lexsort((-j,i)): o[i[a]]=dv[j[a]][1]
    return o
A=pq.read_table('data/raw/address.parquet').to_pylist(); P=shapely.get_coordinates(shapely.from_wkb([a['geometry'] for a in A])); X,Y=fwd(P[:,0],P[:,1]); mun=[(a['address_levels'] or [{}])[-1].get('value') or '' for a in A]; Z=zonas(P[:,0],P[:,1],mun)
ok=(X>X0+40)&(X<X1-40)&(Y>Y0+40)&(Y<7460); G=collections.defaultdict(dict)
for i in np.where(ok)[0]:
    a=A[i]; n=(a['number'] or '').strip()
    if a['street'] and n: G[(bonito(a['street']),Z[i],a['postcode'])].setdefault(n,(X[i],Y[i]))
calles=[]; hay=collections.defaultdict(list)
# una calle que cruza varios barrios es una sola: se unen los trozos del mismo nombre a menos de 250 m
U=collections.defaultdict(list)
for (n,z,cp),d in G.items():
    p=np.array(list(d.values())); g=U[nuc_(n)+'|'+qt(n).split()[0]]; j=[u for u in g if np.min(np.hypot(u[2][:,0,None]-p[None,:,0],u[2][:,1,None]-p[None,:,1]))<250]
    e=[n,collections.Counter({z:len(d)}),p,dict(d)]
    for u in j: e[1]+=u[1]; e[2]=np.vstack([e[2],u[2]]); [e[3].setdefault(k,v) for k,v in u[3].items()]; g[:]=[x for x in g if x is not u]
    g.append(e)
G={(e[0],e[1].most_common(1)[0][0],i):e[3] for i,e in enumerate(e for g in U.values() for e in g)}
for (n,z,cp),d in G.items():
    p=np.array(list(d.values())); c=np.median(p,0); k=p[np.argmin(((p-c)**2).sum(1))].round().astype(int); L=[]
    for q in sorted(d,key=lambda q:(int(re.match(r'\d+',q)[0]) if re.match(r'\d+',q) else 9e9,q)): x,y=d[q]; L+=[int(q) if q.isdigit() else q,int(round(x-k[0])),int(round(y-k[1]))]
    calles.append([n,z,int(k[0]),int(k[1]),L]); hay[nuc_(n)].append(k)
extra=0
for n,gs in geo.items():
    m=shapely.line_interpolate_point(max(gs,key=lambda g:g.length),.5,normalized=True); x,y=[float(v) for v in fwd(m.x,m.y)]
    if not(X0+40<x<X1-40 and Y0+40<y<7460) or any(np.hypot(k[0]-x,k[1]-y)<900 for k in hay[nuc_(n)]): continue
    calles.append([n,zonas(np.array([m.x]),np.array([m.y]),[''])[0],round(x),round(y),[]]); extra+=1
for c in calles: c[1]=' '.join(til(w) if not w.islower() and re.fullmatch(r'[^\W\d_]{3,}',w) and qt(til(w))==qt(w) and til(w)!=w.lower() else w for w in c[1].split(' o ')[0].split()); c[1]=' '.join(w if w in MEN else w[:1].upper()+w[1:] for w in c[1].split())
zs=sorted({c[1] for c in calles}); iz={z:i for i,z in enumerate(zs)}; calles=sorted([[c[0],iz[c[1]],*c[2:]] for c in calles],key=lambda c:qt(c[0]))
S=[['Plaza Circular',831,740],['Universidad de Murcia (Espinardo)',-2655,3585],['Nueva Condomina',-560,6150],['Catedral',925,-120],['Estación del Carmen',905,-1230],['Plaza de toros',1535,-25],['Universidad de Murcia (La Merced)',1155,345],['Paseo del Malecón',470,-330],['Santuario de la Fuensanta',1890,-5250],['Monteagudo',3700,3800],['IKEA',-430,4580]]
json.dump(dict(v=1,fuente='OpenAddresses vía Overture Maps (CC BY 4.0) y OpenStreetMap (ODbL)',sitios=S,zonas=zs,calles=calles),open('app/data/lugares.json','w'),ensure_ascii=False,separators=(',',':'))
print('calles',len(calles),'sin número',extra,'direcciones',sum(len(c[4])//3 for c in calles),'zonas',len(zs),zs[:60],os.path.getsize('app/data/lugares.json')//1000,'KB')
