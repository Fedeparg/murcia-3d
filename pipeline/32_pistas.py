"""Pistas deportivas: de cada `pitch` de Overture, el marco (centro, giro, medidas), el deporte y el color real del suelo según la ortofoto.
  python pipeline/32_pistas.py  -> app/data/pistas.json: [[x, y, giro en centésimas de radián, largo dm, ancho dm, deporte, color], …]. Lo dibuja app/js/pistas.js
Deportes: 0 fútbol 11 · 1 fútbol 7 · 2 fútbol sala · 3 baloncesto · 4 tenis · 5 pádel · 6 fútbol sala y baloncesto · 7 sólo suelo.
Donde el mapa no dice deporte se deduce de las medidas. No salen las que tapa un edificio ni las de un singular que ya trae las suyas."""
import sys,json,math,pickle; sys.path.insert(0,'pipeline')
import numpy as np,shapely,pyarrow.parquet as pq; from shapely import STRtree
from geo import *; import pnoa
pr=lambda g:shapely.transform(g,lambda a:np.column_stack(fwd(a[:,0],a[:,1])))
FUERA=[(-560,6150,170),(-782,-4728,45)]      # estadio de la Nueva Condomina y pádel del cuartel de La Alberca: los dibujan landmarks.js y lm_alberca.js
B=pickle.load(open('data/raw/blds2.pkl','rb')); G=np.asarray(B['G']); TB=STRtree(G); S_=json.load(open('pipeline/31_singulares.json')); QU=np.zeros(len(G),bool); QU[TB.query(shapely.points(S_['quitar']+S_['fuera']),predicate='within')[1]]=True   # construcciones que no lo son (el Catastro da por edificio muchas pistas): 20 ya no las levanta
E=pickle.load(open('data/raw/roads.pkl','rb'))['E']; R=np.array([shapely.LineString(e['c'][:,:2]).buffer(e['w']/2) for e in E if e['level']==0 and e['rank']>0]); TR=STRtree(R); TJ=STRtree([shapely.LineString(e['c'][:,:2]).buffer(e['w']/2) for e in E if e['level']==0 and e['cls'] not in('footway','path','steps','cycleway','pedestrian','track')])
def marco(g):
    'rectángulo mínimo: centro, giro del lado largo, largo y ancho'
    c=shapely.get_coordinates(shapely.minimum_rotated_rectangle(g)); a,b=c[1]-c[0],c[2]-c[1]; l,w=np.hypot(*a),np.hypot(*b); d=a if l>=w else b; t=math.atan2(d[1],d[0])%math.pi
    return c[:4].mean(0),t,max(l,w),min(l,w)
def color(c,t,l,w):
    'mediana del suelo, sin sombras ni rayas, y su familia'
    u,v=np.meshgrid(np.linspace(-.42,.42,24)*l,np.linspace(-.42,.42,16)*w); X=c[0]+u*math.cos(t)-v*math.sin(t); Y=c[1]+u*math.sin(t)+v*math.cos(t); p=pnoa.sample(X.ravel(),Y.ravel()); p=p[~np.isnan(p[:,0])]
    if len(p)<40: return None
    L=p.mean(1); a,b=np.percentile(L,[35,85]); q=np.median(p[(L>=a)&(L<=b)],0); return q
def cancha(l,w,s):
    s=s or ''
    if any(k in s for k in('skate','bmx','equest','bull','baseball','boules','volley','pelota')): return 7
    if 'padel' in s: return 5
    if 'tennis' in s: return 5 if l<24 and w<=12.5 else 4
    if 'soccer' in s or 'rugby' in s or 'futsal' in s:
        if 'basket' in s: return 6
        return 0 if l>82 and w>44 else 1 if l>46 and w>26 else 2
    if 'basket' in s: return 3
    if l>82 and w>44: return 0
    if l>46 and w>28: return 1
    if 17<=l<=23.5 and 8.5<=w<=12: return 5
    if 30<=l<=48 and 15<=w<=28: return 6
    if 22<=l<30 and 11<=w<=18: return 3
    return 7
O=[]; P=[]; n=dict(tapa=0,fuera=0,dobla=0,foto=0,chica=0)
for x in pq.read_table('data/raw/land_use.parquet').to_pylist():
    if x['class']!='pitch': continue
    g=shapely.make_valid(pr(shapely.from_wkb(x['geometry'])))
    if 'Poly' not in g.geom_type or g.area<60: n['chica']+=1; continue
    P.append((g,dict(x.get('source_tags') or []).get('sport')))
for x,y,s in[(1431,-5208,'tennis'),(1393,2939,'tennis'),(2268,-2424,'tennis'),(1419,2954,'padel'),(3500,-2303,'padel'),(-3354,3574,'padel'),(4234,-20,'multi')]:   # pistas que Overture no trae: su planta es la de la construcción quitada
    for k in TB.query(shapely.Point(x,y).buffer(1.5),predicate='intersects')[:1]: P.append((G[k],s))
P.sort(key=lambda q:-q[0].area); hechas=[]
for g,s in P:
    c,t,l,w=marco(g)
    if abs(c[0])>4990 or abs(c[1])>7490: continue
    if any(math.hypot(c[0]-a,c[1]-b)<r for a,b,r in FUERA): n['fuera']+=1; continue
    k=TB.query(g,predicate='intersects'); k=k[~QU[k]]
    if len(k) and shapely.area(shapely.intersection(shapely.union_all(G[k]),g))>.12*g.area: n['tapa']+=1; continue
    if any(h.intersection(g).area>.3*g.area for h in hechas): n['dobla']+=1; continue
    q=color(c,t,l,w)
    if q is None: n['foto']+=1; continue
    if q.min()>186 and q.max()-q.min()<16: n['cubierta']=n.get('cubierta',0)+1; continue      # blanca y lisa: es la chapa de una pista cubierta
    d=cancha(l,w,s); hechas.append(g)
    # un polígono puede llevar varias pistas pegadas de tenis o pádel: se reparten a lo ancho y a lo largo
    L,W=(36.,17.5) if d==4 else (21.,11.) if d==5 else (l,w); nu,nv=1,1; T=t; a,b=l,w
    if d in(4,5):
        op=[]
        for gi in(0,1):
            a_,b_=(l,w) if not gi else (w,l); i,j=max(1,round(a_/L)),max(1,round(b_/W)); op.append((abs(math.log(a_/i/L))+abs(math.log(b_/j/W)),gi,i,j))
        _,gi,nu,nv=min(op); T=t+gi*math.pi/2; a,b=(l,w) if not gi else (w,l)
    for i in range(nu):
        for j in range(nv):
            u,v=((i+.5)/nu-.5)*a,((j+.5)/nv-.5)*b; X=c[0]+u*math.cos(T)-v*math.sin(T); Y=c[1]+u*math.sin(T)+v*math.cos(T); A_,B_=a/nu,b/nv
            if A_<B_: A_,B_,TT=B_,A_,T+math.pi/2
            else: TT=T
            if len(TR.query(shapely.Point(X,Y).buffer(min(A_,B_)*.4),predicate='intersects')): n['calle']=n.get('calle',0)+1; continue
            ca,sa=math.cos(TT),math.sin(TT); z_=shapely.Polygon([(X+u*(A_/2-.6)*ca-v*(B_/2-.6)*sa,Y+u*(A_/2-.6)*sa+v*(B_/2-.6)*ca) for u,v in((-1,-1),(1,-1),(1,1),(-1,1))])
            if len(TJ.query(z_,predicate='intersects')): n['calle']=n.get('calle',0)+1; continue      # la valla cortaría la calzada
            O.append([round(X,1),round(Y,1),round(TT%math.pi*100),round(A_*10),round(B_*10),d,'%02x%02x%02x'%tuple(int(z) for z in q)])
for x,y in[(-2560.3,3256),(-2564.6,3234.5),(-2568.6,3212.8),(-2574,3248),(-2579.2,3226.4)]: O.append([x,y,137,200,100,5,'a0685a'])      # pádel del campus de Espinardo, leído en la ortofoto
json.dump(O,open('app/data/pistas.json' if len(sys.argv)<2 else sys.argv[1],'w'),separators=(',',':'))
import collections; print(len(O),n,collections.Counter(o[5] for o in O))
