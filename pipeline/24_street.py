"""La calle como espacio: marcas viales, símbolos pintados, señales, semáforos, farolas, mobiliario, terrazas, placas de calle, paneles de
destino, barreras de autovía, catenaria y postes. Lee roads.pkl, blds2.pkl y las teselas de suelo ya hechas (app/data/g), así que se ejecuta
DESPUÉS de 21_ground.py y siempre que cambien las calles o el suelo. Escribe app/data/s/{rx}_{ry}.bin, que manda sobre las marcas, los objetos y
los coches aparcados de app/data/g (ver region() en worker.js).
  python pipeline/24_street.py [rx_ry ...]
Tipos de objeto (ot): ver TIPOS en app/js/street.js. Tipos de línea (lk): 1 continua · 2 discontinua urbana · 3 discontinua corta · 4 discontinua de
autovía · 5 borde · 6 plaza blanca · 7 detención · 8 ceda · 9 carril · 10 plaza azul (ORA) · 11 amarilla · 12 cebreado · 13 paso ciclista · 14 carril bus ·
15 carril de tren · 16 traviesas."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,shapely,pickle,math,collections,time,json,gzip,re,functools,os,pyarrow.parquet as pq
import rasterio.features as rf; from rasterio.transform import Affine
from shapely import STRtree
from shapely.ops import substring
from scipy.spatial import cKDTree; from scipy import ndimage as ndi; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import dijkstra
from multiprocessing import Pool
from geo import *; from pack import *
T0=time.time(); log=lambda *a:print(f'[{time.time()-T0:5.1f}s]',*a,flush=True)
pr=lambda g:shapely.transform(g,lambda a:np.column_stack(fwd(a[:,0],a[:,1])))
rd=pickle.load(open('data/raw/roads.pkl','rb')); E=rd['E']; npos=rd['npos']; TR=pickle.load(open('data/raw/trim.pkl','rb')); B=pickle.load(open('data/raw/blds2.pkl','rb')); G=B['G']; SG=B['signs']
for e,(a,b) in zip(E,TR): e['ta'],e['tb']=a,b
LS=np.array([shapely.LineString(e['c']) for e in E]); TE=STRtree(LS); TB=STRtree(G); lev=np.array([e['level'] for e in E])
TPU=STRtree([l.buffer(max(e['w']/2,e.get('hi') or 0,e.get('hd') or 0)+.5,cap_style='flat') for l,e in zip(LS,E) if e['level']>0 and e['len']>6])      # huella de los puentes
keep=[i for i,e in enumerate(E) if (e['c'][:,0]>X0-250).all() and (e['c'][:,0]<X1+250).all() and (e['c'][:,1]>Y0-250).all() and (e['c'][:,1]<7750).all()]; GI={i:k for k,i in enumerate(keep)}   # índice de la arista en graph.bin (mismo filtro que 22_graph.py)
nd=collections.defaultdict(list)
for i,e in enumerate(E):
    if e['rank']>0 and e['level']==0: nd[e['a']].append((i,0)); nd[e['b']].append((i,1))
# ================= lo que se ve en las fotos: ver objetos_calle.py. Donde hay fotos mandan ellas; donde no, las reglas de siempre
import objetos_calle as OC; CA=OC.Calle(E,npos); SEM=CA.semaforos(); REAL=OC.reales(CA)
Xc=list(rd['cross'])+OC.cebras(CA,rd['cross'],SEM); xby=collections.defaultdict(list)
for x in Xc: xby[x[4]].append(x[5])
ANG=lambda a:(a+math.pi)%(2*math.pi)-math.pi
def head(i,end,d=8.):
    'rumbo matemático de salida desde el extremo end de la arista i'
    c=E[i]['c'] if end==0 else E[i]['c'][::-1]; p=c[0]; k=1
    while k<len(c)-1 and np.hypot(*(c[k]-p))<d: k+=1
    return math.atan2(c[k][1]-p[1],c[k][0]-p[0])
outs=lambda i,end:E[i]['lf'] if end==0 else E[i]['lb']      # carriles que salen del nodo por ese extremo
junc=lambda i,end:len(nd[E[i]['b' if end else 'a']])>2
inf=pq.read_table('data/raw/infrastructure.parquet').to_pylist()
PT=collections.defaultdict(list)
for x in inf:
    if x['class'] in('bus_stop','bench','waste_basket','recycling','fountain','drinking_water','street_lamp','bollard','post_box','fire_hydrant','bicycle_parking','waste_disposal','bicycle_rental','power_tower','charging_station','stop_position','atm','information','street_cabinet','power_pole'):
        c=shapely.get_coordinates(shapely.centroid(pr(shapely.from_wkb(x['geometry']))))[0]; PT[x['class']].append((float(c[0]),float(c[1]),(x['names'] or {}).get('primary') or '',dict(x['source_tags'] or [])))
PL=[(c,*p) for c,l in PT.items() for p in l]; TP=STRtree(shapely.points([(p[1],p[2]) for p in PL]))
TS=STRtree(shapely.points([(s[0],s[1]) for s in SG]))
tram=[r['g'] for r in rd['rail'] if r['cls']=='tram' and not any(f in('is_tunnel','is_under_construction') for f,_ in r['flags'])]; TT=STRtree(tram)
rail=[(r['cls'],r['g']) for r in rd['rail'] if r['cls'] in('tram','standard_gauge') and not any(f in('is_tunnel','is_under_construction','is_abandoned','is_under') for f,_ in r['flags'])]; TRL=STRtree([g for _,g in rail])
CENTRO=(870,40); dc=lambda x,y:math.hypot(x-CENTRO[0],y-CENTRO[1])
casco=lambda x,y:dc(x,y)<560                                      # ciudad medieval: farol fernandino
ora=lambda x,y:-150<x<1750 and -1050<y<1250                       # zona azul
ciudad=lambda x,y:-500<x<2300 and -1700<y<2300
import avenidas; FI=avenidas.fichas()
VALLAS=json.load(open('pipeline/vallas.json'))
TCO=STRtree([pr(shapely.from_wkb(x['geometry'])) for x in pq.read_table('data/raw/land_use.parquet',columns=['class','geometry']).to_pylist() if x['class'] in('school','kindergarten')])
BUS=re.compile(r'Gran V.a (Esc|Alf)|Constituci|Alameda de Col|Ronda (Norte|de Levante)|Primo de Rivera|Avenida de la Libertad|Princesa|Jaime I|Floridablanca|Infante',re.I)
# ================= paneles de destino con rutas de verdad: Dijkstra inverso desde cada destino
LUG=[('Centro',831,300,1),('Universidad',-2655,3585,1),('Nueva Condomina',-560,6150,1),('Estación',905,-1180,1),('Cartagena',None,(0,-1),2),('Alicante',None,(1,.75),2),('Albacete',None,(-.35,1),2),('El Palmar',-1950,-5250,1),('La Alberca',-60,-5450,1),('Santo Ángel',1080,-5300,1),('Espinardo',-1400,2700,1),('Alcantarilla',None,(-1,-.25),2),('Beniaján',None,(1,-.35),1),('Puente Tocinos',3400,900,1),('Churra',100,4300,1),('Cabezo de Torres',1300,5200,1),('Aljucer',-900,-2700,1),('Monteagudo',3600,3900,1),('Fuensanta',1890,-5250,1),('Zarandona',2100,2500,1),('Guadalupe',-3300,2000,1),('Algezares',3500,-5200,1),('Barrio del Carmen',760,-800,1)]
def rutas():
    N=len(npos); u=[];v=[];c=[];q=[]; vel=dict(motorway=25,primary=15,secondary=12,tertiary=10)
    for i,e in enumerate(E):
        if e['rank']<1: continue
        t=e['len']/vel.get(e['cls'],6.5)+.5+(4 if e['cls'] in('service','unknown') else 0)
        if e['lf']: u.append(e['a']);v.append(e['b']);c.append(t);q.append((i,1))
        if e['lb']: u.append(e['b']);v.append(e['a']);c.append(t);q.append((i,0))
    u,v,c=map(np.array,(u,v,c)); o=np.lexsort((c,v,u)); u,v,c=u[o],v[o],c[o]; f=np.r_[True,(np.diff(u)!=0)|(np.diff(v)!=0)]; sig={(int(a),int(b)):q[k] for a,b,k in zip(u[f],v[f],o[f])}
    M=coo_matrix((c[f],(v[f],u[f])),shape=(N,N)).tocsr(); big=np.zeros(N,bool)
    for e in E:
        if e['rank']>=4: big[e['a']]=big[e['b']]=True
    mot=np.zeros(N,bool)
    for e in E:
        if e['rank']>=6: mot[e['a']]=mot[e['b']]=True
    din=np.zeros(N,int); np.add.at(din,v,1); dst=[]
    for n,x,y,k in LUG:
        if x is None: d=y; s=np.where(mot&(din>0),npos[:,0]*d[0]+npos[:,1]*d[1],-1e9); s[(abs(npos[:,0])>5700)|(npos[:,1]<-8000)|(npos[:,1]>8000)]=-1e9; dst.append(int(np.argmax(s)))
        else: r=np.hypot(npos[:,0]-x,npos[:,1]-y); r[~big|(din==0)]=1e9; dst.append(int(np.argmin(r)))
    D,Pd=dijkstra(M,indices=dst,return_predecessors=True); return D,Pd,sig
def paneles():
    'para cada aproximación principal a un cruce o rotonda: destinos agrupados por la salida que lleva a ellos'
    D,Pd,sig=rutas(); out=[]
    for i,e in enumerate(E):
        if e['rank']<4 or e['cls']=='motorway' or e['link'] or e['level'] or e.get('rb') or e['len']<48: continue
        for end in(1,0):
            if not(e['lf'] if end else e['lb']): continue
            n=e['b' if end else 'a']; o=[j for j,_ in nd[n] if j!=i]
            if len(o)<2 or not any(E[j].get('rb') or E[j]['rank']>=4 for j in o): continue
            h=ANG(head(i,end)+math.pi); p0=npos[n]; op={}
            for k,(nm,*_,pri) in enumerate(LUG):
                if not np.isfinite(D[k,n]) or D[k,n]<35: continue
                u=n; ok=False
                for _ in range(26):
                    v=int(Pd[k,u]); 
                    if v<0: break
                    s=sig.get((u,v)); 
                    if s is None: break
                    j,fw=s; u=v
                    if E[j].get('rb') or E[j]['len']<14: continue
                    ok=j!=i; break
                if not ok: continue
                c=E[j]['c'] if fw else E[j]['c'][::-1]; L=shapely.LineString(c); q=L.interpolate(min(28,L.length)); a=ANG(math.atan2(q.y-p0[1],q.x-p0[0])-h); g=1 if abs(a)<.62 else 0 if a>0 and a<2.7 else 2 if a<0 and a>-2.7 else 3
                if g==3: continue
                sc=D[k,n]*(1. if pri==1 else .55); op.setdefault(g,[]).append((sc,nm))
            if len(op)<2: continue
            it=[]
            for g in(1,0,2):
                l=sorted(op.get(g,[]))[:2]; it+=[(g,nm) for _,nm in l]
            if len(it)>=3: out.append((i,end,'U|'+'|'.join('^<>'[1 if g==0 else 2 if g==2 else 0]+nm for g,nm in it[:5])))
    return out
def porticos():
    'autovía: en cada salida, banderola sobre la calzada con los rótulos reales de OSM'
    out=[]
    lim=lambda l:list(dict.fromkeys(l))
    for n,l in nd.items():
        O=[(j,en) for j,en in l if outs(j,en)]; I=[(j,en) for j,en in l if outs(j,1-en)]
        for i,en in I:
            e=E[i]
            if e['cls']!='motorway' or e['level'] or e['len']<30 or e.get('aut'): continue      # aut: autovía medida, sus pórticos, biondas y farolas son de autovia.js
            h=ANG(head(i,en)+math.pi); S=sorted(((ANG(head(j,q,25)-h),j) for j,q in O if j!=i),reverse=True)
            if len(S)<2: continue
            t=[]
            for a,j in S[:2] if len(S)==2 else (S[0],S[-1]):
                d=lim(E[j]['dest']); u=j; 
                if not d:   # el rótulo puede estar unas aristas más adelante
                    for _ in range(3):
                        z=[q for q,ee in nd[E[u]['b']] if ee==0 and q!=u]
                        if len(z)!=1: break
                        u=z[0]; d=lim(E[u]['dest'])
                        if d: break
                t.append((d[:5],E[j]['ref']))
            if t[1][0]: out.append((i,en,'A|'+'^'+';'.join(([t[0][1]] if t[0][1] else [])+t[0][0][:3])+'|>'+';'.join(t[1][0]) if t[0][0] or t[0][1] else 'A|>'+';'.join(t[1][0])))
    return out
PAN=collections.defaultdict(list)
# ================= suelo ya partido en clases
def rdpack(p):
    d=gzip.decompress(open(p,'rb').read()); n=int.from_bytes(d[:4],'little'); h=json.loads(d[4:4+n]); T_={v:np.dtype(k) for k,v in T.items()}; return h['meta'],{k:np.frombuffer(d,T_[t],c,4+n+o) for k,(t,o,c) in h['a'].items()}
@functools.lru_cache(12)
def suelo(rx,ry):
    p=f'app/data/g/{rx}_{ry}.bin'
    if not os.path.exists(p): return None
    m,a=rdpack(p); x=m['ox']+np.cumsum(a['x'],dtype=np.uint16)/64; y=m['oy']+np.cumsum(a['y'],dtype=np.uint16)/64; e=np.cumsum(a['rl'].astype(int)); s=np.r_[0,e[:-1]]; P=[]; r=0
    for c,n in zip(a['pc'],a['pn']):
        R=[np.column_stack([x[s[r+k]:e[r+k]],y[s[r+k]:e[r+k]]]) for k in range(n)]; r+=n
        if len(R[0])>2: P.append((shapely.Polygon(R[0],[q for q in R[1:] if len(q)>2]),{25:9,26:3}.get(int(c),int(c))))   # 25 = agua de río, de cota plana
    return P,np.column_stack([m['ox']+np.cumsum(a['tx'],dtype=np.uint16)/4,m['oy']+a['ty']/4])   # árboles a 1/4 m, x en diferencias
RS=.25; MG=40
class Sitio:
    'raster de clases y distancias a calzada y fachada, y ocupación, de una región de 1 km'
    def __init__(s,ox,oy,rx,ry):
        s.x0,s.y0=ox-MG,oy-MG; n=int((1000+2*MG)/RS); s.n=n; tf=Affine(RS,0,s.x0,0,RS,s.y0); bx=shapely.box(s.x0,s.y0,s.x0+n*RS,s.y0+n*RS); P=[]; T_=[]
        for i in(-1,0,1):
            for j in(-1,0,1):
                q=suelo(rx+i,ry+j)
                if q: k=q[0] if i==j==0 else [z for z in q[0] if z[0].bounds[2]>s.x0 and z[0].bounds[0]<s.x0+n*RS and z[0].bounds[3]>s.y0 and z[0].bounds[1]<s.y0+n*RS]; P+=k; T_.append(q[1])
        s.c=rf.rasterize(P,out_shape=(n,n),transform=tf,fill=5,dtype='uint8') if P else np.full((n,n),5,np.uint8); b=TB.query(bx); s.b=rf.rasterize([(G[i],1) for i in b],out_shape=(n,n),transform=tf,fill=0,dtype='uint8',all_touched=True) if len(b) else np.zeros((n,n),np.uint8)
        h=lambda m:ndi.distance_transform_edt(~(m[::2,::2]|m[1::2,::2]|m[::2,1::2]|m[1::2,1::2])).astype(np.float32)*.5-.25
        s.dr=h(np.isin(s.c,(0,3,17,14,9,255,18))); s.db=h(s.b>0); s.oc=collections.defaultdict(list); t=np.vstack(T_) if T_ else np.zeros((0,2)); 
        for x,y in t[(t[:,0]>s.x0)&(t[:,0]<s.x0+n*RS)&(t[:,1]>s.y0)&(t[:,1]<s.y0+n*RS)]: s.oc[int(x//4),int(y//4)].append((x,y,.45))
    def ij(s,x,y,r=RS): return int((y-s.y0)/r),int((x-s.x0)/r)
    def cls(s,x,y):
        i,j=s.ij(x,y); return int(s.c[i,j]) if 0<=i<s.n and 0<=j<s.n else 255
    def road(s,x,y):
        i,j=s.ij(x,y,.5); return float(s.dr[i,j]) if 0<=i<s.n//2 and 0<=j<s.n//2 else 0.
    def wall(s,x,y):
        i,j=s.ij(x,y,.5); return float(s.db[i,j]) if 0<=i<s.n//2 and 0<=j<s.n//2 else 0.
    def libre(s,x,y,r):
        a,b=int(x//4),int(y//4)
        for i in(a-1,a,a+1):
            for j in(b-1,b,b+1):
                for u,v,q in s.oc.get((i,j),()):
                    if (u-x)**2+(v-y)**2<(q+r)**2: return False
        return True
    def ocupa(s,x,y,r): s.oc[int(x//4),int(y//4)].append((x,y,r))
    def cabe(s,x,y,r=.3,rr=.3,rb=.3): return s.road(x,y)>=rr and s.wall(x,y)>=rb and s.libre(x,y,r) and s.cls(x,y) not in(11,10,4 if rr>9 else 99)
# ---- paso libre: nada con lo que se choque puede quedar en la trayectoria de un carril, un carril bici o una calle peatonal
def ejes(j):
    'ejes de circulación de la arista j: [(desvío respecto del eje, medio ancho que hay que dejar libre)]'
    e=E[j]; n=e['lf']+e['lb']
    if e['surf']==3: return [(0.,.7)] if e['w']<=2.1 else [(-.55,.7),(.55,.7)]
    if not n: return [(0.,.9 if e['cls']=='pedestrian' and e['w']>=4 else .4)]
    of=1.05 if e['pk']==1 else -1.05 if e['pk']==2 else 0; tw=n*e['lw']; h=min(1.15,max(.95,e['lw']/2-.2))
    return [(-tw/2+(c+.5)*e['lw']+of,h) for c in range(n)]
EJ=[ejes(j) for j in range(len(E))]
def estorba(x,y,r,tol=0.):
    'arista cuya trayectoria pisa un círculo de radio r: (falta, dx, dy hacia fuera) o None'
    pt=shapely.Point(x,y); best=None
    for j in TE.query(pt,predicate='dwithin',distance=r+9.):
        j=int(j); L=E[j]['len']
        if lev[j]!=0: continue
        t=LS[j].project(pt)
        if (t<=0 or t>=L) and LS[j].distance(pt)>r+1.: continue
        a=LS[j].interpolate(max(0,t-.5)); b=LS[j].interpolate(min(L,t+.5)); l=math.hypot(b.x-a.x,b.y-a.y) or 1; nx,ny=-(b.y-a.y)/l,(b.x-a.x)/l; q=LS[j].interpolate(t); o=(x-q.x)*nx+(y-q.y)*ny
        for d,h in EJ[j]:
            f=r+h-abs(o-d)-(tol if E[j]['rank'] else 0)                  # tol: lo que se perdona en los carriles de coche
            if f>0 and (best is None or f>best[0]): g=1 if o>=(0 if len(EJ[j])>1 else d) else -1; best=(f,nx*g,ny*g)
    return best
CH={0:.12,1:.1,2:.6,3:.22,4:.7,5:.3,6:3.,8:.1,9:.25,10:.06,11:.15,12:.4,13:.5,16:.2,17:.1,19:.35,20:.45,21:.85,22:.85,23:1.4,24:.7,26:.2,27:.1,28:.3,35:.4,36:.35,37:.15}   # radio con el que se choca
RAD={0:.35,1:.3,2:.95,3:.35,4:1.,5:2.1,8:.25,9:.4,10:.2,12:1.5,13:2.2,16:.4,17:.3,19:.6,20:.8,21:1.15,22:1.5,23:1.8,24:.8,25:1.1,26:.3,27:.3,28:.6,29:.3,35:3.9,36:.6,37:.3,38:.2,41:.9}
FR=cKDTree([z[:2] for z in REAL['farola'] if not casco(*z[:2])]) if REAL['farola'] else None
# altura y época (0 = la más vieja … 5) de las casas que dan a cada calle: deciden si hay tendido aéreo
hash_=lambda t:int.from_bytes(__import__('hashlib').md5(t.encode()).digest()[:4],'little')
BAJ=np.full(len(E),99.); EPO=np.full(len(E),9.)
_u=np.array([i for i,e in enumerate(E) if e['urb'] and e['level']==0 and 1<=e['rank']<=4]); _a,_b=TB.query(LS[_u],predicate='dwithin',distance=15.); _k=np.asarray(B['ar'])[_b]>40; _a,_b=_a[_k],_b[_k]; _q=np.flatnonzero(np.r_[True,np.diff(_a)>0,True])
for _i,_j in zip(_q,_q[1:]):
    if _j-_i>=3: BAJ[_u[_a[_i]]]=np.median(np.asarray(B['hgt'])[_b[_i:_j]]); EPO[_u[_a[_i]]]=np.median(np.asarray(B['ep'])[_b[_i:_j]])
def tendido(i,x,y,dc_):
    '(lado, 1 = hormigón) si la calle lleva postes'
    e=E[i]
    if not e['urb'] or not 1<=e['rank']<=4 or e['surf']!=0 or e.get('av') or BAJ[i]>8 or EPO[i]>3 or dc_<1000 or CA.visto(x,y,14,5): return None
    h=hash_(e['name']) if e['name'] else hash_('%d_%d'%(x//180,y//180))
    if h%100>=46: return None
    c=e['c'][-1]-e['c'][0]; lado=1 if (c[1]+.37*c[0]>0)==bool(h>>8&1) else -1      # el mismo lado de la calle en todos sus tramos, los dibuje OSM en el sentido que sea
    return lado,h>>9&1
def region(rr):
    rx,ry=rr; ox,oy=X0+rx*1000,Y0+ry*1000; core=shapely.box(ox,oy,ox+1000,oy+1000); S=Sitio(ox,oy,rx,ry); o=collections.defaultdict(list); names=[]; nix={}
    dentro=lambda x,y:ox<=x<ox+1000 and oy<=y<oy+1000
    tes=lambda x,y:int((y-oy)//250)*4+int((x-ox)//250)
    def txt(s):
        if s not in nix: nix[s]=len(names); names.append(s)
        return nix[s]
    def obj(t,x,y,a,v=0,r=None):
        S.ocupa(x,y,RAD.get(t,.3) if r is None else r)
        if t in(0,1,6,17,18,37) and len(TPU.query(shapely.Point(x,y),predicate='intersects')): return      # ni farolas ni postes debajo de un puente: atravesaban el tablero
        if dentro(x,y): o['o'].append((t,x,y,a,v))
    def sim(t,x,y,a):
        if dentro(x,y): o['y'].append((t,x,y,a))
    def pan(t,x,y,a,s,v=0):
        if dentro(x,y): o['p'].append((t,x,y,a,txt(s),v))
    def linea(tp,line,off=0.):
        g=line.parallel_offset(abs(off),'left' if off>0 else 'right') if abs(off)>.01 else line
        if g.is_empty: return
        for q in shapely.get_parts(g):
            if q.geom_type!='LineString' or not q.intersects(core): continue
            b=q.bounds
            for ty in range(4):
                for tx in range(4):
                    X_,Y_=ox+tx*250,oy+ty*250
                    if b[0]>X_+250 or b[2]<X_ or b[1]>Y_+250 or b[3]<Y_: continue
                    for z in shapely.get_parts(shapely.clip_by_rect(q,X_,Y_,X_+250,Y_+250)):
                        if z.geom_type=='LineString' and z.length>.25: o['l'].append((ty*4+tx,tp,np.asarray(z.simplify(.03).coords)))
    seg=lambda tp,p,q:linea(tp,shapely.LineString([p,q]))
    def barrera(k,h,c,av=None):
        'elemento lineal (bionda, New Jersey, cable...): se asigna a la tesela de su punto medio'
        if k in(4,5,7):                                                  # se abre donde la cruza un ramal, un camino o el acceso a un puente
            def pasa(x,y):
                pt=shapely.Point(x,y)
                if k==5: return not estorba(x,y,.32)
                for j in TE.query(pt,predicate='dwithin',distance=14.):
                    j=int(j); e=E[j]; D=LS[j].distance(pt)
                    if av and e.get('av')==av: continue      # bionda medida en la ficha: sólo se abre en las calles que la cruzan
                    if lev[j]==0 and (D<e['w']/2+(.4 if e['cls']=='motorway' and not e['link'] else 1. if e['rank'] else .35)): return False
                    if k==4 and lev[j]==0 and e['rank']>=3 and any(len(nd[e[z]])>2 and math.hypot(npos[e[z]][0]-x,npos[e[z]][1]-y)<14 for z in 'ab'): return False
                return True
            t=[]; D_=[]                                                    # cada 1,3 m, para que no se cuele un cruce entre dos postes
            for q in range(len(c)):
                b=pasa(*c[q])
                if b and t and q: b0=all(pasa(c[q-1][0]+(c[q][0]-c[q-1][0])*u,c[q-1][1]+(c[q][1]-c[q-1][1])*u) for u in(.33,.67))
                else: b0=b
                if not b0: D_.append(t); t=[]
                if b: t.append(c[q])
            D_.append(t)
            for t in D_:
                if len(t)>1: l_=np.asarray(t); m=l_[len(l_)//2]; (o['b'].append((tes(*m),k,int(h*10),l_)) if dentro(*m) else None)
            return
        c=np.asarray(c); m=c[len(c)//2]
        if dentro(*m): o['b'].append((tes(*m),k,int(h*10),c))
    LIN={}                                                               # línea de detención pintada: 2*arista+sentido → metros desde el nudo de llegada
    kk=np.sort(TE.query(shapely.box(ox-MG,oy-MG,ox+1000+MG,oy+1000+MG),predicate='intersects')); kk=[int(i) for i in kk if lev[i]==0]; PP={}
    def P(i,at,off=0.):
        c0=LS[i]; L=E[i]['len']; p=c0.interpolate(at); q0=c0.interpolate(max(0,at-.6)); q1=c0.interpolate(min(L,at+.6)); d=math.atan2(q1.y-q0.y,q1.x-q0.x); return p.x-math.sin(d)*off,p.y+math.cos(d)*off,d
    desf=lambda e:1.05 if e['pk']==1 else -1.05 if e['pk']==2 else 0
    # punto de detención de cada extremo con semáforo o preferencia: antes del paso de peatones si lo hay
    def alto(i,end):
        e=E[i]; L=e['len']; xs=xby.get(i,[]); at=L-e['tb']-.3 if end else e['ta']+.3; near=[z for z in xs if abs(z-at)<9]
        if e.get('alb' if end else 'ala') and not (near and abs((L-at if end else at)-e['alb' if end else 'ala'])<9):   # semáforo a media manzana: antes de su paso
            at=L-e['alb'] if end else e['ala']; near=[z for z in xs if abs(z-at)<9]
        if near: at=min(near)-3.4 if end else max(near)+3.4
        return min(max(at,1.2),L-1.2)
    # ---------------------------------------------------------------- marcas longitudinales
    for i in kk:
        e=E[i]; L=e['len']; a,b=e['ta'],e['tb']
        if e['surf']==3 and L>3:                                        # carril bici: eje discontinuo, bicicletas pintadas y cruces con la calzada
            for at in np.arange(4,L-2,42): x,y,d=P(i,at,-.55 if e['w']>2.1 else 0); sim(7,x,y,d); 
            if e['w']>2.1 and L>8: linea(3,LS[i])
            for j in TE.query(LS[i],predicate='intersects'):
                f=E[j]
                if f['surf']!=0 or f['rank']<1 or f['level'] or f['w']<3: continue
                q=LS[i].intersection(LS[j])
                for z in shapely.get_parts(q):
                    if z.geom_type!='Point': continue
                    t=LS[i].project(z); h=f['w']/2+.6; s=substring(LS[i],max(0,t-h),min(L,t+h))
                    if s.length>2: linea(13,s,e['w']/2); linea(13,s,-e['w']/2)
            continue
        if e['rank']<1 or e['surf']!=0 or L-a-b<3: continue
        xs=sorted(t_ for t_ in xby.get(i,[]) if a-3<t_<L-b+3); cuts=[a]+[v for z in xs for v in(z-3.,z+3.)]+[L-b]; H=e['w']/2; of=desf(e); lw=e['lw']; tw=(e['lf']+e['lb'])*lw; big=e['rank']>=3; mx,my=LS[i].interpolate(L/2).coords[0]; h01=(i*2654435761%4294967296)/4294967296
        azul=ora(mx,my) and e['urb'] and e['cls'] in('residential','tertiary','secondary') and h01<.75; bus=bool(e.get('bus')) if e.get('av') else e['urb'] and e['lf']>=2 and (e['one'] or e['lb']>=2) and bool(BUS.search(e['name'])) and not e.get('rb')
        for p,q in zip(cuts[::2],cuts[1::2]):
            if q-p<2 or e['cls'] in('unknown','service') or e.get('mudo'): continue
            if e.get('av'):                                              # avenida medida: las rayas van por los bordes leídos en la foto, no por un ancho medio
                for cl,z in avenidas.rayas(FI[e['av']],LS[i],p,q): linea(dict(C=1,c=2,b=14,p=10 if azul else 6,v=5,x=5,t=17)[cl],shapely.LineString(z))
                if any(p<b_ and a_<q for a_,b_ in e['cub']):
                    for bit,sd in((1,-1),(2,1)):                         # separación de plazas en línea
                        if e['pk']&bit and (n:=int((q-p)/5.3))>0:
                            for z in range(n+1): at=p+(q-p-n*5.3)/2+z*5.3; u=P(i,at,sd*(H-2.1)); v=P(i,at,sd*(H-.02)); S.cls(*v[:2]) in(0,1) and S.cls(*u[:2])==0 and seg(10 if azul else 6,u[:2],v[:2])
                    continue
            s=substring(LS[i],p,q)
            if s.geom_type!='LineString' or s.length<1: continue
            if not e['one'] and e['lb']:
                if e['rank']>=3: linea(1 if (e['lf']>1 or L<60) else 2,s,of)
                elif e['w']>=5.6 and e['urb'] and L>50 and e['cls']=='residential' and tw>5.4: linea(3,s,of)
            for z in range(1,e['lf']):
                x=(tw/2-z*lw) if e['one'] else -z*lw; linea(14 if bus and z==e['lf']-1 else 4 if e['cls']=='motorway' else 2,s,x+of)
            for z in range(1,e['lb']): linea(2,s,z*lw+of)
            if e['cls']=='motorway' or (big and not e['urb']): h=H-.35 if e['cls']!='motorway' else tw/2+.1; linea(5,s,h); linea(5,s,-h)
            elif e.get('rb') and e['rank']>=3: linea(3 if e['lf']>1 else 5,s,0 if e['lf']>1 else H-.3)
            # aparcamiento: línea exterior y separación de plazas
            for bit,sd in((1,-1),(2,1)):
                if not e['pk']&bit: continue
                k=10 if azul else 6; linea(k,s,sd*(H-2.1)); n=int((q-p)/5.3)
                if n<1: continue
                for z in range(n+1): at=p+(q-p-n*5.3)/2+z*5.3; u=P(i,at,sd*(H-2.1)); v=P(i,at,sd*(H-.02)); seg(k,u[:2],v[:2])
        if e['urb'] and not e['pk'] and not e.get('av') and big and h01<.3 and L>30 and not e.get('rb') and e['cls']!='motorway': linea(11,substring(LS[i],a+2,L-b-2),-(H-.18)) if L-a-b>8 else None
        bl=0 if e.get('bus')!=2 else e['lf']-1      # carril bus: el de la derecha, o el de la izquierda si así se ve en la foto
        # símbolos sobre los carriles
        for end in(1,0) if not e.get('mudo') else ():
            nl=e['lf'] if end else e['lb']
            if not nl or e['cls'] in('unknown','service') : continue
            at=alto(i,end); sg=1 if end else -1; jn=junc(i,end); n=e['b' if end else 'a']; rb_=any(E[j].get('rb') for j,_ in nd[n] if j!=i)
            car=lambda c:(-sg*(tw/2-(c+.5)*lw) if not e['one'] else -(tw/2-(c+.5)*lw))+of      # centro del carril c (0 = derecha)
            sem=e.get('sigb') if end else e.get('siga'); st=e.get('stop'); ced=not sem and jn and e['rank']>=2 and not e.get('rb') and (e.get('giv') or st or rb_ or any(E[j]['rank']>e['rank'] for j,_ in nd[n]))
            if (sem and (L>9 or xs)) or ced:
                x0,y0,d=P(i,at,0); LIN.__setitem__(2*GI[i]+1-end,(L-at if end else at)) if i in GI and dentro(x0,y0) else None; w0,w1=((of-tw/2,of+tw/2) if e['one'] else (of-tw/2,of-.1) if end else (of+.1,of+tw/2)); nx,ny=-math.sin(d),math.cos(d); seg(7 if sem or st else 8,(x0+nx*w0,y0+ny*w0),(x0+nx*w1,y0+ny*w1))
                if ced and L>16:
                    for c in range(nl): x,y,d=P(i,at-sg*(4.2 if not st else 3),car(c)); sim(6 if st else 5,x,y,d+(0 if end else math.pi))
            if jn and not e.get('rb') and (e['rank']>=4 or nl>1) and L>26 and e['cls']!='motorway':
                h=ANG(head(i,1 if end else 0)+math.pi); dirs=set()
                for j,en in nd[n]:
                    if j==i or not outs(j,en): continue
                    t=ANG(head(j,en)-h); dirs.add(1 if abs(t)<.55 else 0 if 0<t<2.7 else 2 if -2.7<t<0 else 3)
                if rb_: dirs={1}
                fr_=REAL['flecha'].get((i,end))                          # filas de flechas que se ven en las fotos: {metros al extremo: {carril: tipo}}
                if dirs-{3}:
                    for c in range(nl):
                        D_={1} if 1 in dirs else set()
                        if c==0 and 2 in dirs: D_|={2}
                        if c==nl-1 and 0 in dirs: D_|={0}
                        if nl>2 and c==0 and 2 in D_: D_={2}
                        if not D_: D_=dirs-{3}
                        t=0 if D_=={1} else 1 if D_=={2} else 2 if D_=={0} else 3 if D_=={1,2} else 4 if D_=={0,1} else 3 if 2 in D_ else 4
                        if bus and c==bl: continue
                        for back in(7.5+(5 if ced else 0),30+(5 if ced else 0)) if not fr_ else fr_:
                            z=at-sg*back if not fr_ else L-back if end else back; t=fr_[back].get(c,t) if fr_ else t
                            if (z>a+4 if end else z<L-b-4) and all(abs(z-q)>5 for q in xs): x,y,d=P(i,z,car(c)); sim(t,x,y,d+(0 if end else math.pi))
            if bus:
                for z in np.arange(a+14,L-b-10,55):
                    for q,ty in((0,10),(3.6,9),(7.2,8)):
                        u=z+(7.2-q if end else q); x,y,d=P(i,u,car(bl)); 
                        if all(abs(u-w)>4.5 for w in xs): sim(ty,x,y,d+(0 if end else math.pi))
            if e['urb'] and e['cls'] in('residential','living_street') and L>70 and e['name'] and h01<.33:   # ciclocarril 30
                z=a+11 if end else L-b-11; x,y,d=P(i,z,car(0)); f=0 if end else math.pi; sim(11,x,y,d+f); x,y,d=P(i,z+(4.2 if end else -4.2),car(0)); sim(7,x,y,d+f)
        # imbornales junto al bordillo y registros en la acera
        if e['urb'] and e['cls'] not in('motorway','unknown'):
            for at in np.arange(a+6+h01*8,L-b-3,34):
                for sd in(-1,1): x,y,d=P(i,at,sd*(H-.3)); S.cls(x,y)==0 and sim(14,x,y,d+math.pi/2)
            if e['sw']>1.4:
                for at in np.arange(a+3+h01*17,L-b-3,23): sd=1 if int(at)%2 else -1; x,y,d=P(i,at,sd*(H+.95)); S.cls(x,y)==1 and S.road(x,y)>.4 and sim(15,x,y,d)
    # cebreados en las bifurcaciones de ramales
    for i in kk:
        e=E[i]
        if not e['link'] or e['rank']<1: continue
        for end in(0,1):
            n=e['b' if end else 'a']; f=[j for j,q in nd[n] if j!=i and q==end and E[j]['w']>=e['w']-1 and E[j]['cls']==e['cls'] and abs(ANG(head(j,q,25)-head(i,q,25)))<.5]
            if not f: continue
            j=f[0]; A=LS[i] if end==0 else LS[i].reverse(); C_=LS[j] if end==0 else LS[j].reverse(); ps=[]; hi,hj=(((e['lf']+e['lb'])*e['lw'])/2,((E[j]['lf']+E[j]['lb'])*E[j]['lw'])/2)
            for s in np.arange(4,min(A.length,C_.length,110),1.5):
                p=C_.interpolate(s); q=A.interpolate(A.project(p)); d=p.distance(q); g=d-hi-hj
                if d>.1 and .35<g<4.2: ux,uy=(q.x-p.x)/d,(q.y-p.y)/d; ps.append(((p.x+ux*hj,p.y+uy*hj),(q.x-ux*hi,q.y-uy*hi)))
            if len(ps)>3:
                linea(5,shapely.LineString([p for p,_ in ps])); linea(5,shapely.LineString([q for _,q in ps]))
                for z in range(2,len(ps)): seg(12,ps[z][0],ps[z-2][1])
                if end==0 and not(e.get('aut') and E[j].get('aut')):           # hito de vértice (verde, H-75) en la punta de la isleta, y balizas cilíndricas por delante
                    (x,y),(u,v)=ps[-1]; w=math.atan2(ps[-1][0][1]-ps[-3][0][1],ps[-1][0][0]-ps[-3][0][0]); x,y=(x+u)/2,(y+v)/2
                    if g>1.6 and S.libre(x,y,1.): obj(36,x,y,w+math.pi,0,1.)
                    for q in range(len(ps)-4,3,-3): (x,y),(u,v)=ps[q]; math.hypot(x-u,y-v)>1.1 and obj(38,(x+u)/2,(y+v)/2,0.,0,.3)
    for q in TRL.query(core,predicate='intersects'):
        k=9 if rail[q][0]=='tram' else 15; k==15 and linea(16,rail[q][1])
        for off in(-.72,.72): linea(k,rail[q][1],off)
    # ---------------------------------------------------------------- lo que se ve en las fotos, en su sitio (ajustado a la acera o al arcén)
    cae=lambda x,y,m=MG-3:ox-m<x<ox+1000+m and oy-m<y<oy+1000+m; visto=lambda x,y:CA.visto(x,y,14,5)
    def pon(i,t,o_,r,rb=.3,rr=.1,no=(0,3,9,14,17,18,255)):
        'sitio libre más cercano hacia fuera de la calle'
        for ex in(0,.35,.8,1.4,2.2):
            x,y,d=P(i,min(max(t,.5),E[i]['len']-.5),o_+math.copysign(ex,o_))
            if S.road(x,y)>=rr and S.wall(x,y)>=rb and S.cls(x,y) not in no and S.libre(x,y,r): return x,y,d
        return None
    fuera=lambda i,o_,m:math.copysign(max(abs(o_),E[i]['w']/2+m),o_)     # al menos a m metros del borde de la calzada
    for x,y,f,i,t,o_,cs in REAL['señal']:
        if not cae(x,y): continue
        u=pon(i,t,o_,.15,.12)
        if u:
            obj(10,u[0],u[1],f,cs[0])
            if len(cs)>1 and dentro(*u[:2]): o['o'].append((34,u[0],u[1],f,cs[1]))      # segunda placa en el mismo poste
    pst={}
    for k,(x,y,f,i,t,o_,n) in enumerate(REAL['poste']):
        e=E[i]
        if not cae(x,y,90) or e['urb'] and e['rank']>=4 or dc(x,y)<1000: continue
        u=P(i,t,fuera(i,o_,.7))
        if cae(x,y):
            if S.road(*u[:2])<.4 or S.wall(*u[:2])<.45 or S.cls(*u[:2]) in(9,18,17,14,255) or not S.libre(*u[:2],.35): continue
            obj(37,*u,0)
        pst[k]=u
    for k,j in REAL['cable']:
        if k in pst and j in pst and dentro(*pst[k][:2]): barrera(6,7.1,[pst[k][:2],pst[j][:2]])
    TP_=cKDTree([v[:2] for v in pst.values()]) if pst else None; VP=list(pst.values())
    for x,y,f,i,t,o_,n in REAL['farola']:
        e=E[i]
        if not cae(x,y) or casco(x,y) or e.get('av') and FI[e['av']].A.get('farolas'): continue
        alta=e['rank']>=4 and e['w']>=8.5 or e['rank']>=3 and e['urb'] or e['rank']>=5 or e['w']>11; u=pon(i,t,fuera(i,o_,.45),.4,.6)
        q=TP_.query((x,y)) if TP_ else (99,0)
        if q[0]<5 and dentro(*VP[q[1]][:2]) and not len(TPU.query(shapely.Point(VP[q[1]][:2]),predicate='intersects')): v=VP[q[1]]; o['o'].append((18,v[0],v[1],v[2]+(-math.pi/2 if o_>0 else math.pi/2),0))      # brazo de alumbrado en el poste de la línea
        elif u: obj(0 if alta else 17,u[0],u[1],u[2]+(-math.pi/2 if o_>0 else math.pi/2),0)
    for t_ in(3,19,2,11,12,9):
        for x,y,f,i,t,o_,n in REAL[t_]:
            if cae(x,y): u=pon(i,t,fuera(i,o_,.5),RAD.get(t_,.3),.4); u and obj(t_,u[0],u[1],u[2]+(-math.pi/2 if o_>0 else math.pi/2),0)
    for x,y,f,i,t,o_,n in REAL['valla']:                                  # vallas de 8×3 m en solares y cunetas; lo pegado a una fachada es rótulo de comercio y no se pone
        if not cae(x,y,MG-6) or dc(x,y)<700: continue
        nx,ny=-math.sin(f),math.cos(f); e=E[i]; so=abs(o_)-e['w']/2; pts=[(x+nx*u,y+ny*u) for u in(-4.1,-2,0,2,4.1)]
        if so>1.2 and all(S.road(*p)>.9 and S.wall(*p)>1. and S.cls(*p) in(1,2,4,5,11,12,13,15) for p in pts) and S.libre(x,y,3.9) and S.libre(x+math.cos(f)*4.5,y+math.sin(f)*4.5,3.) and not any(estorba(*p,.3) for p in pts): obj(35,x,y,f,int(x*3+y*7)%10)
        elif e['urb'] and e['rank']>=3 and so<4 and n>1: u=pon(i,t,fuera(i,o_,.8),.7,1.5); u and S.cls(*u[:2])==1 and obj(28,*u,0)
    for x,y,h_ in VALLAS:                                                 # leídas a mano en las fotos (pipeline/vallas.json: x, y, rumbo al que miran); los detectores no las dieron
        f=math.pi/2-math.radians(h_); nx,ny=-math.sin(f),math.cos(f); pts=[(x+nx*u,y+ny*u) for u in(-4.,0,4.)]
        if cae(x,y,MG-6) and all(S.road(*p)>.7 and S.wall(*p)>.8 for p in pts) and not any(estorba(*p,.3) for p in pts): obj(35,x,y,f,int(x*3+y*7)%10)
    # ---------------------------------------------------------------- pasos de peatones y su señalización
    sem_hecho=[]
    for x,y,an,wd,i,tt in Xc:
        if not(ox-30<=x<ox+1030 and oy-30<=y<oy+1030): continue
        e=E[i]
        if e['w']<3 or e['surf']!=0 or e['cls'] in('unknown',): continue
        se_=next((q for q,k,l,d in((1,'sigb','alb',e['len']-tt),(0,'siga','ala',tt)) if e.get(k) and (e.get(l) and abs(d-e[l])<10 or d<26 and not e.get(l))),None); sg_=se_ is not None
        if dentro(x,y): o['z'].append((x,y,an,e['w'],1 if sg_ else 0))
        H=e['w']/2; nx,ny=-math.sin(an),math.cos(an); cx,cy=math.cos(an),math.sin(an)
        if sg_:                                                       # semáforo de peatones a cada lado, mirando a quien cruza desde enfrente
            for sd in(1,-1):
                px,py=x+nx*sd*(H+.5)+cx*2.5,y+ny*sd*(H+.5)+cy*2.5
                if S.road(px,py)>=.1 and S.wall(px,py)>.15: S.ocupa(px,py,.3); o['s'].append((2,px,py,math.atan2(-ny*sd,-nx*sd),GI.get(i,0),se_)) if dentro(px,py) and i in GI else None
        elif e['urb'] and (e['rank']>=3 or hash((round(x),round(y)))%10<6):
            for sd,av in((-1,e['lf']),(1,e['lb'])):
                if not av: continue
                px,py=x+nx*sd*(H+.45)-cx*2.6*-sd,y+ny*sd*(H+.45)-cy*2.6*-sd; dx=an if sd<0 else an+math.pi
                px,py=x+nx*sd*(H+.45)-math.cos(dx)*2.6,y+ny*sd*(H+.45)-math.sin(dx)*2.6
                if not visto(px,py) and S.cabe(px,py,.15,.15,.15): obj(10,px,py,dx+math.pi,7)
        if e['urb'] and e['sw']>1.6 and ciudad(x,y):                    # bolardos que protegen el rebaje
            for sd in(1,-1):
                for u in(-2.9,-4.2,2.9,4.2):
                    px,py=x+nx*sd*(H+.35)+cx*u,y+ny*sd*(H+.35)+cy*u
                    if S.cls(px,py) in(1,2) and S.cabe(px,py,.35,.1,.8): obj(8,px,py,an,0)
    # ---------------------------------------------------------------- semáforos de vehículos
    for i in kk:
        e=E[i]
        if e['rank']<1 or i not in GI: continue
        for end,has in((1,e.get('sigb')),(0,e.get('siga'))):
            nl=e['lf'] if end else e['lb']
            if not has or not nl or (e['len']<9 and not xby.get(i) and not e.get('foto')): continue
            at=alto(i,end); sg=1 if end else -1; 
            for sds in((-1,1),(1,)) if (nl>=3 and e['one']) else ((-1,1),):   # a la derecha; si no cabe, a la izquierda en sentido único
                puesto=False
                for sd in(sds if e['one'] else sds[:1]):
                    for ex,al in(((1.3,.7),(1.3,-1.2),(1.3,2.4)) if e['sw']<.5 and e['rank']>=3 else ())+((.5,.7),(.5,-1.2),(.9,.7),(1.4,.3),(.5,2.4),(.9,-2.5),(2.1,.3),(2.1,-2.5),(2.9,0),(.5,4),(.5,-4.5),(.9,-6),(1.4,4),(1.4,-5),(2.9,-4),(3.8,0),(3.8,-3)):
                        x,y,d=P(i,min(max(at+sg*al,.5),e['len']-.5),sg*sd*(e['w']/2+ex)); f=d if end else d+math.pi
                        if S.road(x,y)>=.05 and S.wall(x,y)>=.1 and S.libre(x,y,.2):
                            S.ocupa(x,y,.35); puesto=True
                            if dentro(x,y): o['s'].append((1 if (nl>=2 or e['rank']>=3) and sd<0 and ex<3 else 0,x,y,f+math.pi,GI[i],end))
                            break
                    if puesto: break
    # ---------------------------------------------------------------- señales verticales
    def senal(v,i,at,sd,f,ex=.45):
        for z in(ex,ex+.35,ex+.8):
            x,y,d=P(i,min(max(at,.5),E[i]['len']-.5),sd*(E[i]['w']/2+z))
            if visto(x,y): return False                                 # hay fotos: sólo las señales que se ven
            if S.cabe(x,y,.15,.12,.12): obj(10,x,y,d+(math.pi if f else 0),v); return True
        return False
    for i in kk:
        e=E[i]; L=e['len']; h01=((i*2654435761)%4294967296)/4294967296
        if e['rank']<2 or e['cls']=='motorway' or e.get('rb'): 
            if e.get('rb') and e['len']>7: 
                for n,q in((e['a'],0),):   # panel de sentido obligatorio en la isleta, frente a cada entrada
                    if any(E[j]['rank']>=3 and not E[j].get('rb') and outs(j,1-en) for j,en in nd[n]) and any(E[j]['rank']>=3 for j,_ in nd[n]): x,y,d=P(i,min(3,L/2),e['w']/2+.9); S.road(x,y)>.3 and S.libre(x,y,.4) and obj(33,x,y,d-math.pi/2,0,.5)
            continue
        for end in(1,0):
            nl=e['lf'] if end else e['lb']; n=e['b' if end else 'a']; sg=1 if end else -1; rb_=any(E[j].get('rb') for j,_ in nd[n]); jn=junc(i,end); sem=e.get('sigb') if end else e.get('siga')
            if L<14: continue
            if nl and not sem and (rb_ or jn):
                at=alto(i,end)+sg*.4; mayor=any(E[j]['rank']>e['rank'] for j,_ in nd[n]); v=1 if e.get('stop') else 0 if (rb_ or mayor or e.get('giv')) else None
                if v is None and e['urb'] and e['rank']==2 and h01<.4: v=1 if h01<.16 else 0
                if v is not None: senal(v,i,at,-sg,end)
                if rb_ and L>45: senal(16 if not e['urb'] else 2,i,at-sg*(22 if e['urb'] else 45),-sg,end)
            m=e['a' if end else 'b']                                   # entrada a la calle por el extremo contrario
            if jn and e['one'] and end==1 and L>18:                    # sentido único: prohibido el paso al que venga de frente
                senal(8,i,L-e['tb']-.8,1,0); senal(8,i,L-e['tb']-.8,-1,0) if e['w']>6 else None
            ent=e['ta']+3.5 if end else L-e['tb']-3.5                   # señales para el que acaba de entrar en el sentido nl
            if nl and len(nd[m])>2 and L>45 and e['urb']:
                z=(i*7+end)%11
                if e['one'] and z<3: senal(19,i,ent,-sg,end)
                elif e['cls']=='residential' and z<6: senal(28 if z<5 else 3,i,ent+sg*4,-sg,end)
                elif e['rank']>=3 and z<6: senal({30:3,40:4,50:5}.get(e['sp'],5),i,ent+sg*9,-sg,end)
                elif not e['pk'] and z<9 and e['rank']>=2: senal(13 if z<8 else 14,i,ent+sg*12,-sg,end)
                elif e['pk'] and z<9: senal(15,i,ent+sg*7,-sg,end)
            if nl and not e['urb'] and L>120 and e['rank']>=3: senal({40:4,50:5,60:22,70:23,80:24,90:25}.get(e['sp'],5),i,ent+sg*25,-sg,end,.7)
            if nl and jn and sem and e['rank']>=3 and (i+end)%3==0 and L>30 and not e['one']: senal(20,i,alto(i,end)-sg*6,-sg,end)
        if e['urb'] and e['cls']=='residential' and L>30 and (len(nd[e['a']])==1 or len(nd[e['b']])==1) and e['name']: 
            q=0 if len(nd[e['b']])==1 else 1; senal(30,i,e['ta']+2 if q==0 else L-e['tb']-2,-1 if q==0 else 1,1-q)
    # ---------------------------------------------------------------- objetos situados de verdad (OSM)
    for z in TP.query(shapely.box(ox-25,oy-25,ox+1025,oy+1025)):
        c,x,y,nm,tg=PL[z]; pt=shapely.Point(x,y); tp=dict(street_lamp=1,bench=2,waste_basket=3,bus_stop=5,fountain=6,drinking_water=7,bollard=8,post_box=9,fire_hydrant=11,bicycle_parking=12,bicycle_rental=13,power_tower=14,charging_station=15,recycling=4,waste_disposal=4).get(c)
        if tp is None: continue
        j=[int(v) for v in TE.query_nearest(pt,max_distance=25) if E[v]['rank']>0 and lev[v]==0]; a=0.
        if j:
            j=j[0]; t=LS[j].project(pt); p=LS[j].interpolate(t); dd=max(p.distance(pt),.01); a=math.atan2(p.y-y,p.x-x)
            if tp in(5,4,9,13,12,2,3) and (S.road(x,y)<(1. if tp==5 else .7)):
                d=E[j]['w']/2+(1.5 if tp==5 else 1.); 
                if dd>.3: x,y=p.x+(x-p.x)/dd*d,p.y+(y-p.y)/dd*d
        if tp==5:
            if not j or isinstance(j,list): continue
            # anchura libre de acera: marquesina si cabe, si no poste con bandera
            w_=0
            while w_<4 and S.cls(x-math.cos(a)*w_,y-math.sin(a)*w_) in(1,2,13,4,5) and S.wall(x-math.cos(a)*w_,y-math.sin(a)*w_)>.2: w_+=.25
            if w_>=1.5 and tg.get('shelter')!='no' and (tg.get('shelter')=='yes' or E[j]['rank']>=3 and E[j]['urb']) and S.libre(x,y,1.4): obj(5,x,y,a,0); pan(6,x+math.sin(a)*0,y,a,nm or 'Parada')
            else:
                x,y=x+math.cos(a)*.9,y+math.sin(a)*.9
                if S.road(x,y)>.15 and S.wall(x,y)>.1: obj(27,x,y,a,0); pan(7,x,y,a,nm or 'Parada')
            continue
        if tp==4:
            rr_=[1,2,3] if c=='recycling' else [0]
            for q,v in enumerate(rr_):
                u=x-math.sin(a)*(q*2.1-1.5),y+math.cos(a)*(q*2.1-1.5)
                if S.road(*u)>.5 and S.wall(*u)>.6: obj(4,*u,a,v)
            continue
        if tp not in(6,14) and not(S.road(x,y)>.1 and S.wall(x,y)>.05): continue
        if tp==14 and S.road(x,y)<2: continue
        obj(tp,x,y,a,int((x*7+y*3)%256)); tp==13 and pan(8,x,y,a,nm or 'MUyBICI')
    # ---------------------------------------------------------------- barandilla de acera junto a los pasos: delante de los colegios y en parte de las calles con tráfico
    for x,y,an,wd,i,tt in Xc:
        e=E[i]
        if not dentro(x,y) or not e['urb'] or e['rank']<2 or e['sw']<1.7 or e['pk']==3: continue
        cole=len(TCO.query(shapely.Point(x,y),predicate='dwithin',distance=45.))>0
        if not cole and (e['rank']<4 or (int(x)*7+int(y)*13)%5): continue
        for sd in(-1,1):
            if e['pk']&(1 if sd<0 else 2): continue
            for sg in(-1,1):
                for u in(3.4,5.4,7.4,9.4,11.4)[:5 if cole else 3]:
                    at=tt+sg*u
                    if not 6<at<e['len']-6 or any(abs(at-z)<3.2 for z in xby.get(i,[])): break
                    X_,Y_,d=P(i,at,sd*(e['w']/2+.3))
                    if S.cls(X_,Y_)!=1 or S.wall(X_,Y_)<1.4 or not S.libre(X_,Y_,.35): break
                    obj(39,X_,Y_,d+math.pi/2,0,.3)
    # ---------------------------------------------------------------- farolas y mobiliario a lo largo de las calles
    for i in kk:
        e=E[i]; L=e['len']; rng=np.random.default_rng(i)
        ped=e['cls'] in('pedestrian','living_street')
        if (e['rank']<1 and not ped) or L<5 or e['cls']=='unknown': continue
        mx,my=LS[i].interpolate(L/2).coords[0]; H=e['w']/2; cc=casco(mx,my)
        # tendido aéreo de barrio: en las calles con fotos lo hay en la mitad de las de casas bajas de antes de 2003 y en ninguna de bloques. Postes a un lado cada ~30 m con su brazo de luz, y acometidas a las fachadas
        tend=L>16 and tendido(i,mx,my,dc(mx,my))
        if tend:
            sg_,ho=tend; pv=None; n_=max(1,int(round(L/31)))
            for q in range(n_):
                at=(q+.5)*L/n_; u=None
                for ex in(.45,.8,1.2):
                    x,y,d=P(i,at,sg_*(H+ex))
                    if S.road(x,y)>=.2 and S.wall(x,y)>.3 and S.cls(x,y) not in(3,9,11,14,17,18,255) and S.libre(x,y,.3) and all(abs(at-z)>3 for z in xby.get(i,[])): u=(x,y,d); break
                if not u: pv=None; continue
                x,y,d=u; obj(37,x,y,d,1 if ho else 0)
                if dentro(x,y): o['o'].append((18,x,y,d+(-math.pi/2 if sg_>0 else math.pi/2),0))
                if pv and math.hypot(pv[0]-x,pv[1]-y)<48: barrera(6,7.1,[pv,(x,y)])
                pv=(x,y); nx,ny=-math.sin(d),math.cos(d)
                for sd,de in((sg_,rng.uniform(-9,9)),(-sg_,rng.uniform(-6,6)),(-sg_,rng.uniform(4,13))):          # acometidas: a la casa de este lado y a las de enfrente
                    x0,y0=x+math.cos(d)*de,y+math.sin(d)*de; g=shapely.LineString([(x0,y0),(x0+nx*sd*17,y0+ny*sd*17)]); c=[(shapely.Point(x0,y0).distance(g.intersection(G[k])),k) for k in TB.query(g,predicate='intersects')]
                    if c and rng.random()<.8:
                        m_,k=min(c); 
                        if m_>.4 and B['hgt'][k]>=5.3: barrera(9,7.,[(x,y),(x0+nx*sd*m_,y0+ny*sd*m_)])
        elif e['urb'] and e['rank'] in(1,2,3) and L>30 and BAJ[i]<8.5 and EPO[i]<=3 and dc(mx,my)>900 and hash_(e['name'] or str(i))%5<2:      # sin postes: cables que cruzan de fachada a fachada
            for at in np.arange(rng.uniform(8,20),L-6,rng.uniform(34,52)):
                x0,y0,d=P(i,at); nx,ny=-math.sin(d),math.cos(d); ex_=[]
                for sd in(1,-1):
                    g=shapely.LineString([(x0,y0),(x0+nx*sd*12+math.cos(d)*sd*1.5,y0+ny*sd*12+math.sin(d)*sd*1.5)]); c=[(shapely.Point(x0,y0).distance(g.intersection(G[k])),k) for k in TB.query(g,predicate='intersects')]
                    if c and B['hgt'][min(c)[1]]>=6 and min(c)[0]>1.4: p_=g.interpolate(min(c)[0]); ex_.append((p_.x,p_.y))
                if len(ex_)==2: barrera(10,5.5,ex_)
        # farolas
        if e['cls']=='motorway':
            if ciudad(mx,my) and not e['link'] and not e.get('aut'):
                for at in np.arange(18,L-4,38): x,y,d=P(i,at,-(H+1.3)); S.road(x,y)>.5 and S.libre(x,y,.5) and obj(0,x,y,d+math.pi/2,1)
        elif (e['urb'] or e['rank']>=5) and e.get('av') not in('rs','cn'):      # Ronda Sur y Costera Norte las llevan dobles, en la mediana
            tipo=0 if e['rank']>=4 and e['w']>=8.5 and not ped else 1 if cc or (ped and dc(mx,my)<900) else 0 if e['rank']>=3 or e['w']>11 else 17; st=30 if tipo==0 else 19 if tipo==1 else 25; n=max(1,int(L//st)) if L>12 else 0
            for q in range(n):
                at=(q+.5)*L/n
                if FR is not None and FR.query(P(i,at)[:2])[0]<st*.7: continue           # ya hay una real cerca
                if tend and tipo==17: continue                         # la luz va en los postes
                for sd in((1 if (q+i)%2 else -1,-1 if (q+i)%2 else 1) if tipo!=1 else (1,-1)):
                    hecho=False
                    if e.get('av') and S.cls(*P(i,at,sd*(H+.8))[:2]) in(4,5,17): continue   # las de la mediana las pone la ficha
                    for ex in(.45,.8):
                        x,y,d=P(i,at,sd*(H+ex)); a=d+(-math.pi/2 if sd>0 else math.pi/2)
                        if S.cls(x,y) in(1,2,4,13,5) and S.road(x,y)>=.1 and S.wall(x,y)>(.5 if tipo else .8) and S.libre(x,y,.5): obj(tipo,x,y,a,0); hecho=True; break
                    if not hecho and tipo!=0 and not tend:             # calle estrecha: brazo mural en la fachada
                        x0,y0,d=P(i,at); nx,ny=-math.sin(d)*sd,math.cos(d)*sd; g=shapely.LineString([(x0,y0),(x0+nx*9,y0+ny*9)]); w=[shapely.Point(x0,y0).distance(g.intersection(G[k])) for k in TB.query(g,predicate='intersects')]
                        if w and min(w)>1.2: m=min(w); obj(18,x0+nx*(m+.02),y0+ny*(m+.02),math.atan2(-ny,-nx),1 if cc else 0,0); hecho=True
                    if hecho and not(tipo==1 and L>30 and ped and H>4): break
        if e['rank']<1 and not ped: continue
        a0,b0=e['ta']+2.5,L-e['tb']-2.5
        # coches en sus plazas, con hueco para contenedores
        if e['pk'] and e['surf']==0:
            xs=sorted(t_ for t_ in xby.get(i,[]) if e['ta']-3<t_<L-e['tb']+3); cuts=[e['ta']]+[v for z in xs for v in(z-3.,z+3.)]+[L-e['tb']]
            for bit,sd in((1,-1),(2,1)):
                if not e['pk']&bit: continue
                nc=0
                for p,q in zip(cuts[::2],cuts[1::2]):
                    n=int((q-p)/5.3)
                    for z in range(n):
                        at=p+(q-p-n*5.3)/2+(z+.5)*5.3; x,y,d=P(i,at,sd*(H-1.08)); f=d+(math.pi if (sd>0 and not e['one']) else 0); nc+=1
                        gr=(nc+i*7)%26 if e['cls'] in('residential','tertiary','secondary') and L>40 and z<n-1 else -1
                        if gr==4 or gr==5:                                     # isla de contenedores en la banda de aparcamiento, dos plazas: dos grises, amarillo y azul; una de cada dos, con el iglú del vidrio en la acera
                            for u,v in zip((-.3,1.67) if gr==4 else (-1.67,.3),(0,0) if gr==4 else (1,2)):
                                x,y,d=P(i,at+u,sd*(H-.85)); obj(4,x,y,d+(math.pi/2 if sd<0 else -math.pi/2),v)
                            if gr==5 and i%2: x,y,d=P(i,at+3.6,sd*(H+1.)); S.cls(x,y) in(1,2) and S.wall(x,y)>1.2 and S.libre(x,y,.8) and obj(4,x,y,d,3)
                        elif rng.random()<e.get('oc',(.8,.8))[0 if sd<0 else 1] and dentro(x,y): o['c'].append((x,y,f+rng.normal(0,.012),int(rng.integers(256))))
        if not e['urb']:
            # postes de madera con cable en la huerta y el extrarradio
            if e['rank']<=3 and L>40 and rng.random()<.5 and not visto(mx,my) and e['cls'] not in('service','unknown'):
                pv=None
                for at in np.arange(4,L,38):
                    x,y,d=P(i,at,H+1.1); ok=S.cabe(x,y,.4,.5,.6)
                    if ok: obj(37,x,y,d,0)
                    if ok and pv: barrera(6,7.1,[pv,(x,y)])
                    pv=(x,y) if ok else None
            continue
        # acera: papeleras, bancos, contenedores, mupis, buzones, armarios, parquímetros, jardineras
        for sd in(-1,1):
            at=a0+rng.uniform(1,9); k=int(rng.integers(9)); azul=ora(mx,my) and e['pk'] and rng.random()<.6
            while at<b0:
                x,y,d=P(i,at,sd*(H+.55)); a=d+(-math.pi/2 if sd>0 else math.pi/2); w_=0
                while w_<8 and S.cls(x-math.cos(a)*w_,y-math.sin(a)*w_) in(1,2) and S.wall(x-math.cos(a)*w_,y-math.sin(a)*w_)>.3: w_+=.25
                k+=1; t=None; b=a; v=0; r=rng.random()
                if w_>=1.3 and all(abs(at-z)>4 for z in xby.get(i,[])):
                    if ped: t=(2,20,3,2,20,8)[k%6] if w_>1.2 and H>2.4 else None
                    elif k%27==0: t=19                                   # densidades medidas en las calles con fotos (el doble, porque no se detectan todas)
                    elif k%10==0: t=3
                    elif azul and k%9==5: t=26
                    elif w_>=3.2 and k%9==1: t=2; b=a+math.pi if w_>4 else a
                    elif w_>=3 and e['rank']>=4 and k%13==6: t=28; b=d
                    elif w_>=2.4 and k%11==3 and e['rank']>=2: t=12
                    elif w_>=2.6 and k%7==2 and dc(mx,my)<1700: t=20
                    elif w_>=2.2 and k%23==11: t=9
                    elif w_>=1.9 and not e['pk'] and e['rank'] in(2,3,4) and not cc and k%13==5:        # contenedores en la acera donde no hay aparcamiento: grises, y a veces el amarillo o el azul
                        for u,v in((-1.05,0),(1.05,0),(3.15,1+k%2)):
                            x,y,d=P(i,at+u,sd*(H+.8))
                            if (u<3 or k%26==5) and S.cls(x,y) in(1,2) and S.road(x,y)>.45 and S.wall(x,y)>.7 and S.libre(x,y,.9) and all(abs(at+u-z)>4 for z in xby.get(i,[])): obj(4,x,y,b,v)
                    elif w_>=2.8 and k%41==17: t=24
                    elif w_>=2.2 and k%67==9: t=25; v=1
                    if t is not None:
                        q=RAD.get(t,.3); off={2:.75,28:.75,12:1.,20:.6,24:1.1,25:.7}.get(t,.45); x,y,d=P(i,at,sd*(H+off)); 
                        if S.cls(x,y) in(1,2) and S.road(x,y)>=min(.55,q*.55) and S.wall(x,y)>.7 and S.libre(x,y,q): obj(t,x,y,b,v)
                at+=rng.uniform(7,13)
            # bolardos en aceras estrechas del casco
            if cc and not ped and not e['pk'] and e['sw']>1.2 and L>14:
                for at in np.arange(a0+1,b0-1,2.4): x,y,d=P(i,at,sd*(H+.3)); S.cls(x,y)==1 and S.wall(x,y)>.9 and S.libre(x,y,.4) and obj(8,x,y,d,0)
        # embocadura de calles peatonales: bolardos y prohibición de paso
        if ped and L>10:
            for end in(0,1):
                n=e['b' if end else 'a']
                if any(E[j]['surf']==0 and E[j]['rank']>1 for j,_ in nd[n]) or (e['cls']=='pedestrian' and any(E[int(j)]['surf']==0 and E[int(j)]['rank']>1 and lev[j]==0 for j in TE.query(shapely.Point(npos[n]),predicate='dwithin',distance=1.))):
                    m=max([E[int(j)]['w']/2 for j in TE.query(shapely.Point(npos[n]),predicate='dwithin',distance=1.) if E[int(j)]['surf']==0 and E[int(j)]['rank']>1],default=3); at=min(m+1.6,L*.6)
                    for u in np.arange(-H+.4,H-.2,1.55): x,y,d=P(i,L-at if end else at,u); S.cls(x,y) in(1,2) and S.wall(x,y)>.3 and S.road(x,y)>.4 and S.libre(x,y,.3) and obj(8,x,y,d,0)
    # avenidas medidas: farolas de mediana, y rayas y coches de las bahías en batería y en espiga
    for f_ in FI.values():
        if not f_.ax.l.intersects(core): continue
        alto_=f_.altos(E)
        for t_,p_,q_ in f_.A.get('biondas',[]):
            z_=f_.ax.xy(np.arange(p_,q_,4.),np.full(len(np.arange(p_,q_,4.)),float(t_))); z_=[tuple(z) for z in z_]      # trozos fijos de 32 m, los mismos desde cualquier región
            for j in range(0,len(z_)-1,8):
                if ox-MG<z_[j][0]<ox+1000+MG and oy-MG<z_[j][1]<oy+1000+MG: barrera(4,.8,z_[j:j+9],f_.k)
        for s_,t_,do in f_.A.get('farolas',[]):
            if any(p<s_<q for p,q in alto_): continue
            u=f_.ax.xy(np.array([s_-.5,s_,s_+.5]),np.full(3,float(t_))); x,y=u[1]; d=math.atan2(u[2,1]-u[0,1],u[2,0]-u[0,0])
            for k in range(7):                                              # si cae en una palmera o en un poste del tranvía, se corre
                if S.libre(x,y,.5): break
                x,y=u[1]+(u[2]-u[0])*(1.1*(k//2+1)*(1 if k%2 else -1))
            if S.cls(x,y) in(1,2,4,5,13) and S.libre(x,y,.3): [obj(0,x,y,d+a,0) for a in((-math.pi/2,math.pi/2) if do else (-math.pi/2 if t_>0 else math.pi/2,))]
        for z in f_.T:
            for j,ty in enumerate(z['tipos']):
                if ty=='k':                                                 # carril bici a ras: un hito cada 10 m sobre la raya
                    v=j+1 if j and z['tipos'][j-1][0] in 'A' or j==0 else j
                    for s_ in np.arange(z['s'][0]+6,z['s'][-1]-4,10.):
                        b=f_.bordes(z,s_); x,y=f_.ax.xy(np.array([s_]),np.array([b[v]+(.28 if v>j else -.28)]))[0]
                        if S.libre(x,y,.5): obj(8,x,y,0.,0)
                if ty[0]=='X' and f_.k=='lm':                                 # mediana pintada de verde de la travesía de La Alberca; se corta en cruces y pasos
                    c_=[]
                    for s_ in np.arange(z['s'][0]+.5,z['s'][-1],1.5):
                        b=f_.bordes(z,s_); x,y=f_.ax.xy(np.array([s_]),np.array([(b[j]+b[j+1])/2]))[0]; pt=shapely.Point(x,y)
                        if any(abs(s_-q[0])<q[1]/2+1.5 for q in f_.A.get('pasos',[])) or any(E[int(v)]['rank']>=1 and E[int(v)].get('av')!='lm' and not lev[int(v)] for v in TE.query(pt,predicate='dwithin',distance=4.)):
                            if len(c_)>2: linea(18,shapely.LineString(c_))
                            c_=[]
                        else: c_.append((x,y))
                    if len(c_)>2: linea(18,shapely.LineString(c_))
                if ty[0] not in 'EB': continue
                s0,s1=z['s'][0],z['s'][-1]; de=2.6; m=int((s1-s0-(2.5 if ty[0]=='E' else .4))/de); dcha=j>0 and z['tipos'][j-1][0] in '<>X'; rng=np.random.default_rng(int(s0))      # dcha: el carril queda a su izquierda
                fl=(1 if dcha==(z['tipos'][j-1 if dcha else j+1][0]=='>') else -1)      # la espiga se abre en el sentido del carril de al lado
                for k in range(m+1):
                    s_=s0+.2+k*de; b=f_.bordes(z,min(s_,s1)); ca,fo=(b[j],b[j+1]) if dcha else (b[j+1],b[j]); an=abs(ca-fo)*.62*fl if ty[0]=='E' else 0.; s_+=max(0,-an)
                    p,q=f_.ax.xy(np.array([s_,s_+an]),np.array([ca,fo])); seg(6,tuple(p),tuple(q))
                    if k<m and rng.random()<.82:
                        c=f_.ax.xy(np.array([s_+an/2+de/2]),np.array([(ca+fo)/2]))[0]; r_=math.atan2(q[1]-p[1],q[0]-p[0])
                        if dentro(*c): o['c'].append((c[0],c[1],r_+(math.pi if rng.random()<.2 else 0),int(rng.integers(256))))
    # aparcamientos de superficie (batería)
    for i in kk:
        e=E[i]; L=e['len']
        ba=e.get('bat',0); pa=e['sub']=='parking_aisle'
        if not pa and not ba or L<=8: continue
        rng=np.random.default_rng(i)
        for sd in(-1,1):
            if not pa and not ba&(1 if sd<0 else 2): continue
            at=e['ta']+(1.6 if pa else 6.3); pv=False; oc=.5 if pa else .78
            while at<L-e['tb']-(1.4 if pa else 6.2):
                x,y,d=P(i,at,sd*(e['w']/2+2.5)); q=P(i,at,sd*(e['w']/2+4.6)); ok=S.cls(x,y)!=0 and S.cls(q[0],q[1])!=0 and S.wall(x,y)>2.1 and S.cls(x,y) in(11,13,1,5) and S.libre(x,y,.9)
                if ok or pv: seg(6,P(i,at-1.25,sd*(e['w']/2+.1))[:2],P(i,at-1.25,sd*(e['w']/2+4.8))[:2])
                if ok and rng.random()<oc and dentro(x,y): o['c'].append((x,y,d+math.pi/2*(1 if rng.random()<.6 else -1),int(rng.integers(256))))
                pv=ok; at+=2.5
    # ---------------------------------------------------------------- terrazas de bar delante de su fachada
    for z in TS.query(shapely.box(ox-20,oy-20,ox+1020,oy+1020)):
        sx,sy,an,wd,nm,cat,zz=SG[z]
        if cat!=2 or (z*2654435761%4294967296)/4294967296>.8: continue
        nx,ny=math.cos(an),math.sin(an); W_=0
        while W_<13:
            q=W_+.6; c=S.cls(sx+nx*q,sy+ny*q)
            if c not in(1,2,13) or (q>1.2 and S.wall(sx+nx*q,sy+ny*q)<.4): break
            W_+=.25
        W_+=.35
        if W_<3.3: continue
        d0=2.3 if W_>4.6 else 1.95; fil=1 if W_<5.6 else 2 if W_<9 else 3; som=W_>4.4; paso=2.45 if som else 2.; col=int(z)%6; m=max(1,min(4,int((wd+3)/paso)))
        for f in range(fil):
            for q in range(m):
                u=(q-(m-1)/2)*paso; dd=d0+f*paso+(paso/2-.95 if som else 0); x,y=sx+nx*dd-ny*u,sy+ny*dd+nx*u; t=22 if som and (q+f)%2==0 else 21
                if S.cls(x,y) in(1,2,13) and S.road(x,y)>=1. and S.wall(x,y)>1.6 and S.libre(x,y,.85): obj(t,x,y,an+((z+q)%5-2)*.12,col,.85 if t==21 else 1.05)
    # kioscos en plazas y aceras muy anchas
    for i in kk:
        e=E[i]
        if e['urb'] and e['rank']>=4 and e['len']>50 and i%7==0 and dc(*LS[i].interpolate(.5,normalized=True).coords[0])<2300:
            for sd in(-1,1):
                x,y,d=P(i,e['len']*.6,sd*(e['w']/2+2.3)); 
                if S.cls(x,y) in(1,2) and S.road(x,y)>1.7 and S.wall(x,y)>4 and S.libre(x,y,1.9): obj(23,x,y,d+(-math.pi/2 if sd>0 else math.pi/2),i%3); break
    # ---------------------------------------------------------------- placas con el nombre de la calle en las esquinas
    pl=set()
    for i in kk:
        e=E[i]; nm=e['name'].strip()
        if not nm or e['cls'] in('motorway','track','path','service','unknown') or e['len']<9 or not e['urb']: continue
        for end in(0,1):
            n=e['b' if end else 'a']; otros={E[int(j)]['name'] for j in TE.query(shapely.Point(npos[n]),predicate='dwithin',distance=.6) if int(j)!=i}
            if not(otros-{nm}) or (n,nm) in pl: continue
            t=e['tb'] if end else e['ta']; done=0
            for ds in(3.,5.5,9.,13.):
                at=t+ds; 
                if at>e['len']*.8: break
                x0,y0,d=P(i,e['len']-at if end else at)
                for sd in((-1,1) if not end else (1,-1)):
                    nx,ny=-math.sin(d)*sd,math.cos(d)*sd; R=e['w']/2+e['sw']+5; g=shapely.LineString([(x0,y0),(x0+nx*R,y0+ny*R)]); best=None
                    for k in TB.query(g,predicate='intersects'):
                        if B['flag'][k]&3 or B['hgt'][k]<4.3: continue
                        u=shapely.Point(x0,y0).distance(g.intersection(G[k])); best=(u,k) if best is None or u<best[0] else best
                    if best and best[0]>1.:
                        x,y=x0+nx*best[0],y0+ny*best[0]; r=G[best[1]].exterior if G[best[1]].geom_type=='Polygon' else G[best[1]].convex_hull.exterior; s=r.project(shapely.Point(x,y)); u,v=r.interpolate(max(0,s-.35)),r.interpolate(min(r.length,s+.35)); tx,ty=v.x-u.x,v.y-u.y; l=math.hypot(tx,ty)
                        if l<.6: continue
                        wx,wy=-ty/l,tx/l
                        if wx*nx+wy*ny>0: wx,wy=-wx,-wy
                        if wx*nx+wy*ny>-.85: continue
                        pan(0,x+wx*.03,y+wy*.03,math.atan2(wy,wx),nm,1 if dc(x,y)<1100 else 0); done=1; break
                if done: break
            if not done and e['cls'] in('residential','tertiary','secondary','primary') and i%2==0:     # sin fachada a mano: poste con la placa
                x,y,d=P(i,e['len']-t-1.2 if end else t+1.2,(1 if end else -1)*(e['w']/2+.5)); 
                if S.cabe(x,y,.2,.15,.2): S.ocupa(x,y,.2); pan(1,x,y,d+math.pi/2,nm)
            pl.add((n,nm))
    # ---------------------------------------------------------------- paneles de destinos
    for i,end,s in PAN.get((rx,ry),[]):
        e=E[i]; sg=1 if end else -1; a=alto(i,end)
        if s[0]=='U':
            for back in(26,20,34,15,42):
                at=a-sg*back
                if not 6<at<e['len']-6: continue
                hecho=False
                for ex in(1.3,1.8,2.4):
                    x,y,d=P(i,at,-sg*(e['w']/2+ex))
                    if S.road(x,y)>.95 and S.wall(x,y)>1.4 and S.libre(x,y,1.1): S.ocupa(x,y,1.1); pan(2,x,y,d+(math.pi if end else 0),s); hecho=True; break
                if hecho: break
        else:
            at=(e['len']-6 if end else 6) if e['len']<70 else (e['len']-30 if end else 30); x,y,d=P(i,at); pan(4,x,y,d+(math.pi if end else 0),s,int(min(255,round(e['w']*10))))
    # ---------------------------------------------------------------- autovía: biondas y New Jersey
    def contraria(i,at):
        'calzada contraria a la izquierda de la autovía: (hueco entre bordes de asfalto, hueco entre carriles, punto medio) o None'
        x,y,d=P(i,at); nx,ny=-math.sin(d),math.cos(d); ray=shapely.LineString([(x,y),(x+nx*24,y+ny*24)]); e=E[i]; best=None
        for j in TE.query(ray,predicate='intersects'):
            j=int(j); f=E[j]
            if j==i or f['cls']!='motorway' or lev[j]!=lev[i]: continue
            z=ray.intersection(LS[j]).centroid; s_=LS[j].project(z); u,v=LS[j].interpolate(max(0,s_-1)),LS[j].interpolate(min(f['len'],s_+1))
            if (v.x-u.x)*math.cos(d)+(v.y-u.y)*math.sin(d)>-.5: continue
            D=math.hypot(z.x-x,z.y-y); g=D-e['w']/2-f['w']/2; h=D-(e['lf']*e['lw']+f['lf']*f['lw'])/2
            if best is None or g<best[0]: m=e['lf']*e['lw']/2+h/2; best=(g,h,x+nx*m,y+ny*m)
        return best
    for i in kk:
        e=E[i]; L=e['len']
        if e['cls']!='motorway' or L<8 or e.get('aut'): continue
        SS=np.r_[np.arange(0,L-2,4.),L]; con=[contraria(i,min(max(at,.7),L-.7)) for at in SS]
        for sd in(-1,1):
            c=[]
            for at,k in zip(SS,con):
                x,y,d=P(i,at,sd*(e['w']/2+.55))
                if S.road(x,y)<.12 or (sd>0 and k and k[0]<4.5):          # sobre calzada, o mediana estrecha: ahí va la New Jersey
                    if len(c)>2: barrera(4,.8,c)
                    c=[]; continue
                c.append((x,y))
            if len(c)>2: barrera(4,.8,c)
        # mediana estrecha: una sola New Jersey entre las dos calzadas; la pone la calzada que va hacia el norte
        c=[]
        for at,k in zip(SS,con):
            d=P(i,at)[2]
            if k and k[0]<4.5 and k[1]>.6 and math.sin(d)+.35*math.cos(d)>0: c.append(k[2:]); continue
            if len(c)>1: barrera(5,.85,c)
            c=[]
        if len(c)>1: barrera(5,.85,c)
    # ---------------------------------------------------------------- pretil de piedra del Segura en el tramo urbano: borde entre el paseo y el cajero del río
    ag=S.c==9; lb,nl_=ndi.label(ag)
    if nl_ and ciudad(ox+500,oy+500):
        tam=np.bincount(lb.ravel())*RS*RS; ag=np.isin(lb,[k for k in range(1,nl_+1) if tam[k]>4000])
        if ag.any():
            Z=ag|((ndi.distance_transform_edt(~ag)*RS<16)&np.isin(S.c,(4,5,9))); l2,_=ndi.label(Z); Z=np.isin(l2,np.unique(l2[ag])); Z=ndi.binary_opening(Z,iterations=4)
            for gj,v in rf.shapes(Z.astype(np.uint8),mask=Z,transform=Affine(RS,0,S.x0,0,RS,S.y0)):
                for an_ in shapely.get_parts(shapely.geometry.shape(gj).simplify(.7).boundary if hasattr(shapely,'geometry') else shapely.Polygon(gj['coordinates'][0],gj['coordinates'][1:]).simplify(.7).boundary):
                    c=[]; L=an_.length
                    if L<30: continue
                    for at in np.r_[np.arange(0,L,3.),L]:
                        q=an_.interpolate(at); r=an_.interpolate(min(L,at+.5)); t_=an_.interpolate(max(0,at-.5)); d=math.atan2(r.y-t_.y,r.x-t_.x); ok=False
                        for sg in(1,-1):                               # hacia fuera debe haber paseo, y hacia dentro, orilla
                            nx,ny=-math.sin(d)*sg,math.cos(d)*sg
                            if S.cls(q.x+nx*.8,q.y+ny*.8) in(1,2,3,13) and S.cls(q.x-nx*.8,q.y-ny*.8) in(4,5,9): ok=True; break
                        if ok and S.wall(q.x,q.y)>1.3: c.append((q.x-nx*.35,q.y-ny*.35))
                        else:
                            if len(c)>3: barrera(7,.95,c)
                            c=[]
                        if len(c)>24: barrera(7,.95,c); c=c[-1:]       # tramos cortos: cada uno a su tesela
                    if len(c)>3: barrera(7,.95,c)
    # ---------------------------------------------------------------- tranvía: catenaria y paradas
    vias=[tram[q] for q in TT.query(shapely.box(ox-MG,oy-MG,ox+1000+MG,oy+1000+MG),predicate='intersects')]; ap=[]   # apoyos y sus puntos en cada vía
    def dirv(g,at): p,r,s_=g.interpolate(at),g.interpolate(min(g.length,at+1)),g.interpolate(max(0,at-1)); return p,math.atan2(r.y-s_.y,r.x-s_.x)
    for q,g in enumerate(vias):
        for at in np.arange(6,g.length,33.):
            p,d=dirv(g,at); nx,ny=-math.sin(d),math.cos(d)
            if not(S.x0<p.x<S.x0+1079 and S.y0<p.y<S.y0+1079) or any(math.hypot(a[0]-p.x,a[1]-p.y)<21 and abs((a[0]-p.x)*nx+(a[1]-p.y)*ny)<9 for a in ap): continue
            ln=shapely.LineString([(p.x-nx*9,p.y-ny*9),(p.x+nx*9,p.y+ny*9)]); otra=None
            for z in TT.query(ln,predicate='intersects'):
                for w in shapely.get_parts(ln.intersection(tram[z])):
                    if w.geom_type=='Point': u=(w.x-p.x)*nx+(w.y-p.y)*ny; otra=u if abs(u)>2.2 and (otra is None or abs(u)<abs(otra)) else otra
            hecho=False
            if otra is not None and abs(otra)>3.2:
                x,y=p.x+nx*otra/2,p.y+ny*otra/2
                if S.libre(x,y,.3): obj(29,x,y,d+math.pi/2,min(255,int(abs(otra)*20))); hecho=True      # poste central con doble ménsula
            if not hecho:                                            # postes laterales, uno por vía
                for sd in(-1,1):
                    if otra is not None and otra*sd>0:
                        b=(p.x+nx*otra,p.y+ny*otra)
                    else: b=(p.x,p.y)
                    for ex in(2.3,2.9,3.8):
                        x,y=b[0]+nx*sd*ex,b[1]+ny*sd*ex
                        if S.cls(x,y) not in(0,3,17,255) and S.wall(x,y)>.3 and S.libre(x,y,.3): obj(30,x,y,math.atan2(-ny*sd,-nx*sd),int(ex*20)); hecho=True; break
                    if hecho and otra is None: break
            if hecho: ap.append((p.x,p.y,d,otra or 0))
    for q,g in enumerate(vias):                                       # hilo de contacto y sustentador de apoyo en apoyo
        t=sorted(g.project(shapely.Point(x,y)) for x,y,d,u in ap if g.distance(shapely.Point(x,y))<abs(u)+1.2); c=[g.interpolate(v) for v in t]
        for v,w,a,b in zip(t,t[1:],c,c[1:]):
            if 3<w-v<75: barrera(8,5.6,[(a.x,a.y),(b.x,b.y)])
    st=collections.defaultdict(list)
    for x,y,nm,tg in PT['stop_position']:
        if tg.get('tram')=='yes' and ox-60<x<ox+1060 and oy-60<y<oy+1060: st[nm].append((x,y))
    for nm,l in st.items():
        c=np.mean(l,0); 
        if not dentro(*c): continue
        k=tram[int(TT.nearest(shapely.Point(l[0])))]; t=k.project(shapely.Point(l[0])); p,r=k.interpolate(max(0,t-3)),k.interpolate(min(k.length,t+3)); d=math.atan2(r.y-p.y,r.x-p.x); nx,ny=-math.sin(d),math.cos(d); sep=abs((l[0][0]-l[-1][0])*nx+(l[0][1]-l[-1][1])*ny) if len(l)>1 else 0

        def coste(x,y,w):
            'cuánto pisa el andén: puntos del borde en la trayectoria de un carril (peor) o sobre calzada'
            c=0
            for l in(-17,-11,-5,0,5,11,17):
                for q in(-w/2,w/2):
                    X,Y=x+math.cos(d)*l+nx*q,y+math.sin(d)*l+ny*q; f=estorba(X,Y,.05); c+=(3 if f else 0)+(S.cls(X,Y)==0)
            return c
        if sep>4.8: x,y,an,w=c[0],c[1],d,sep-2.9                      # andén central entre vías
        else:
            best=None
            for w,p_ in((3.,0),(2.4,1.5),(1.9,3)):                        # el lado y el ancho que menos invadan la calzada
                for sd in(1,-1):
                    z=1.55+w/2+(sep if sep>2.5 and ((l[-1][0]-l[0][0])*nx+(l[-1][1]-l[0][1])*ny)*sd>0 else 0); x,y=l[0][0]+nx*sd*z,l[0][1]+ny*sd*z; k_=coste(x,y,w)+p_
                    if best is None or k_<best[0]: best=(k_,x,y,d if sd<0 else d+math.pi,w)
            k_,x,y,an,w=best
            if k_>=6: log('andén estrecho',nm,k_)
        if S.wall(x,y)>1.5: pan(9,x,y,an,nm,int(min(w,6)*20))
    # ---------------------------------------------------------------- paso libre: lo que pisa una trayectoria se aparta hacia fuera o se quita
    v=[]; ult=None
    for t,x,y,a,k in o['o']:
        if t==34:                                                    # la segunda placa va con su poste
            if ult: v.append((34,*ult,a,k))
            continue
        ult=None
        if t==6 and (estorba(x,y,2.) or (0,))[0]>0: continue
        if t in CH and t!=6:
            f=estorba(x,y,CH[t])
            if f and t in(21,22,2,20): continue
            for _ in range(3):
                if not f: break
                x+=f[1]*(f[0]+.03); y+=f[2]*(f[0]+.03); f=estorba(x,y,CH[t])
            if f or S.wall(x,y)<min(.12,CH[t]) and t!=18: continue
        v.append((t,x,y,a,k)); ult=(x,y) if t==10 else None
    quita=len(o['o'])-len(v); o['o']=v
    n0=len(o['c']); o['c']=[c for c in o['c'] if all((estorba(c[0]+math.cos(c[2])*u,c[1]+math.sin(c[2])*u,.9,.3) or (0,))[0]<.15 and not any(E[int(j)]['rank']==1 and not lev[int(j)] and LS[int(j)].distance(shapely.Point(c[0]+math.cos(c[2])*u,c[1]+math.sin(c[2])*u))<E[int(j)]['w']/2+.7 for j in TE.query(shapely.Point(c[0],c[1]),predicate='dwithin',distance=8.)) for u in(-1.4,0,1.4))]; quita+=n0-len(o['c'])   # ni coches aparcados sobre un carril, un camino o un carril bici
    # carril bici rojo o de asfalto gris, según el color de la ortofoto en 130 m a la redonda: índices de los polígonos de clase 3 que van en gris
    gris=[]; zi,zj=np.where(ndi.binary_erosion(S.c==3,iterations=2))
    if len(zi):
        h=np.random.default_rng(0).permutation(len(zi))[:60000]; q=np.column_stack([S.x0+(zj[h]+.5)*RS,S.y0+(zi[h]+.5)*RS]); c_=avenidas.MUE(q[None])[0]; ok=(c_.mean(1)>72)&(c_[:,1]-c_[:,2]<14); q=q[ok]; rg=(c_[:,0]-c_[:,1])[ok]; TQ=cKDTree(q) if len(q) else None
        m_,a_=rdpack(f'app/data/g/{rx}_{ry}.bin'); gx=ox+np.cumsum(a_['x'],dtype=np.uint16)/64; gy=oy+np.cumsum(a_['y'],dtype=np.uint16)/64; e_=np.cumsum(a_['rl'].astype(int)); r_=np.cumsum(a_['pn'].astype(int)); k0=0
        for k,(c0,r1) in enumerate(zip(a_['pc'],r_)):
            v0=e_[r1-a_['pn'][k]-1] if r1>a_['pn'][k] else 0; v1=e_[r1-a_['pn'][k]]
            if c0==3: j=TQ.query_ball_point((gx[v0:v1].mean(),gy[v0:v1].mean()),130) if TQ else []; (len(j)<40 or np.median(rg[j])<4) and gris.append(k)
    # ================= empaquetado
    qz=lambda v,o_:np.clip(np.round((np.asarray(v,float)-o_)*64),0,65535).astype(np.uint16); AN=lambda v:np.round((np.asarray(v,float)%(2*math.pi))/(2*math.pi)*65535).astype(np.uint16); m={}; A=lambda k,n:np.array(o[k],float).reshape(-1,n)
    l=o['l']; cc=np.vstack([z for *_,z in l]) if l else np.zeros((0,2)); m.update(lt=np.array([a for a,*_ in l],np.uint8),lk=np.array([a for _,a,_ in l],np.uint8),ln=np.array([len(z) for *_,z in l],np.uint16),lx=delta(qz(cc[:,0],ox)),ly=delta(qz(cc[:,1],oy)))
    z=A('z',5); m.update(zx=qz(z[:,0],ox),zy=qz(z[:,1],oy),za=AN(z[:,2]),zw=np.round(z[:,3]*10).clip(0,255).astype(np.uint8),zs=z[:,4].astype(np.uint8))
    z=A('y',4); m.update(yt=z[:,0].astype(np.uint8),yx=qz(z[:,1],ox),yy=qz(z[:,2],oy),ya=AN(z[:,3]))
    z=A('o',5); m.update(ot=z[:,0].astype(np.uint8),ox=qz(z[:,1],ox),oy=qz(z[:,2],oy),oa=AN(z[:,3]),ov=z[:,4].astype(np.uint8))
    z=A('c',4); m.update(cx=qz(z[:,0],ox),cy=qz(z[:,1],oy),ca=AN(z[:,2]),cv=z[:,3].astype(np.uint8))
    z=A('p',6); m.update(pt=z[:,0].astype(np.uint8),px=qz(z[:,1],ox),py=qz(z[:,2],oy),pa=AN(z[:,3]),pn=z[:,4].astype(np.uint16),pv=z[:,5].astype(np.uint8))
    z=A('s',6); m.update(fk=z[:,0].astype(np.uint8),fx=qz(z[:,1],ox),fy=qz(z[:,2],oy),fa=AN(z[:,3]),fe=z[:,4].astype(np.uint32),fd=(1-z[:,5]).astype(np.uint8))
    l=o['b']; cc=np.vstack([z for *_,z in l]) if l else np.zeros((0,2)); m.update(bt=np.array([a[0] for a in l],np.uint8),bk=np.array([a[1] for a in l],np.uint8),bh=np.array([a[2] for a in l],np.uint8),bn=np.array([len(a[3]) for a in l],np.uint16),bx=np.round(cc[:,0]*50).astype(np.int32),by=np.round(cc[:,1]*50).astype(np.int32))
    m={('p_'+k if k in('pt','px','py','pa','pn','pv') else k):v for k,v in m.items()}
    m['pg']=np.array(gris,np.uint16)
    n=pack(f'app/data/s/{rx}_{ry}.bin',m,dict(ox=ox,oy=oy,txt=names)); return rr,n,LIN,{**{k:len(v) for k,v in o.items()},'quita':quita},collections.Counter(int(a[0]) for a in o['o'])
if __name__=='__main__':
    os.makedirs('app/data/s',exist_ok=True); a=sys.argv[1:]; todo=[tuple(map(int,s.split('_'))) for s in a] if a else [(x,y) for y in range(15) for x in range(10)]
    pp=paneles(); po=porticos(); log('paneles',len(pp),'pórticos',len(po))
    for i,end,s in pp+po:
        c=E[i]['c'].mean(0); r=int((c[0]-X0)//1000),int((c[1]-Y0)//1000)
        for q in(-1,0,1):
            for w in(-1,0,1): PAN[r[0]+q,r[1]+w].append((i,end,s))
    if a: print([p[2] for p in pp[:8]],[p[2] for p in po[:12]])
    tot=0; C=collections.Counter(); O=collections.Counter()
    al=np.zeros(2*len(keep),np.uint16)
    if a and os.path.exists('app/data/altos.bin'): import gzip,json; z=gzip.open('app/data/altos.bin').read(); q=int.from_bytes(z[:4],'little'); t=json.loads(z[4:4+q])['a']['v']; al=np.frombuffer(z,np.uint16,t[2],4+q+t[1]).copy() if t[2]==len(al) and t[0]=='u16' else al
    with Pool(3) as p:
        for rr,n,ln,c,v in p.imap_unordered(region,todo):
            tot+=n; C.update(c); O.update(v)
            for h,m in ln.items(): al[h]=min(65535,max(1,round(m*5)))      # quintos de metro; 0 = sin línea
            if a: log(rr,n,c,dict(v))
    pack('app/data/altos.bin',dict(v=al)); log('líneas de detención',int((al>0).sum()))
    log('bytes',tot,dict(C)); log('objetos',dict(sorted(O.items())))
