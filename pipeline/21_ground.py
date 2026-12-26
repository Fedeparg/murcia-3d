"""Suelo por teselas de 250 m: partición exacta (sin solapes) en clases de superficie + marcas viales, pasos, árboles y mobiliario.
Clases: 0 calzada 1 acera 2 plaza/peatonal 3 carril bici 4 césped/jardín 5 natural 9 agua 10 pista deportiva 11 aparcamiento 12 camino de tierra 13 pavimento de parcela 14 balasto 15 arena/juegos 17 plataforma tranvía 18 piscina"""
import sys; sys.path.insert(0,'pipeline')
import shapely.ops
from scipy.ndimage import uniform_filter
import os,numpy as np,shapely,pickle,math,collections,time,json,pyarrow.parquet as pq,re
from shapely import STRtree
from scipy.spatial import cKDTree
from scipy import ndimage as ndi
from multiprocessing import Pool
from geo import *; from pack import *
T0=time.time(); log=lambda *a:print(f'[{time.time()-T0:5.1f}s]',*a,flush=True)
pr=lambda g:shapely.transform(g,lambda a:np.column_stack(fwd(a[:,0],a[:,1])))
rd=pickle.load(open('data/raw/roads.pkl','rb')); E=rd['E']; npos=rd['npos']; B=pickle.load(open('data/raw/blds2.pkl','rb')); G=B['G']
from suelo import cota as smp
LS=np.array([shapely.LineString(e['c']) for e in E]); import avenidas; AV=avenidas.Suelo(E,LS); MED=np.array([bool(e.get('av')) for e in E]); lev=np.array([e['level'] for e in E]); MUR=np.array([bool(e.get('muro')) for e in E]); surf=np.array([e['surf'] for e in E]); w=np.array([e['w'] for e in E]); sw=np.array([e['sw'] for e in E]); rk=np.array([e['rank'] for e in E]); urb=np.array([e['urb'] for e in E])
TE=STRtree(LS); TB=STRtree(G)
lu=[]
for f,mp in(('land_use',dict(park=4,grass=4,garden=4,village_green=4,recreation_ground=4,dog_park=15,pitch=10,playground=15,track=15,pedestrian=2,plaza=2,cemetery=13,school=13,meadow=4,golf_course=4,green=4)),('water',dict(swimming_pool=18,pond=9,water=9,reservoir=9,river=9,basin=9,canal=9,stream=9,ditch=9,drain=9)),('infrastructure',dict(parking=11,platform=1)),('land',dict(sand=15,grassland=4,wood=4))):
    for x in pq.read_table(f'data/raw/{f}.parquet').to_pylist():
        c=mp.get(x['class']); 
        if c is None: continue
        g=pr(shapely.from_wkb(x['geometry'])); 
        if 'Line' in g.geom_type:
            if x['class'] in('ditch','drain','stream','canal') and not any('tunnel' in str(v) for v in (x.get('source_tags') or [])): g=g.buffer(dict(ditch=.6,drain=.7,stream=1.2,canal=2.).get(x['class']),cap_style='flat')
            else: continue
        if 'Poly' not in g.geom_type: continue
        lu.append((c,shapely.make_valid(g)))
# piscinas vistas en la ortofoto (24_vegetacion.py), con su forma; las de OSM se quedan donde la foto no ha visto ninguna
import arbolado; HIL=arbolado.Hileras(); _c=np.nonzero((surf==0)&(lev==0))[0]; HIL.vias=(STRtree(LS[_c]),LS[_c],w[_c]); _c=np.array([i for i in _c if E[i]['cls'] in('motorway','trunk')]); HIL.autov=(STRtree(LS[_c]),LS[_c],w[_c])
VEG=lambda rx,ry:np.load(f'data/raw/veg/{rx}_{ry}.npz',allow_pickle=True)
_pf=[shapely.from_wkb(p) for rx in range(10) for ry in range(15) if os.path.exists(f'data/raw/veg/{rx}_{ry}.npz') for p in VEG(rx,ry)['pool']]
# ¿piscina de verdad? El detector de color también pica con plazas azules de aparcamiento, pistas de pádel, camiones, toldos y sombras: se exige color de agua en
# todo el vaso, tamaño y forma de piscina, y una casa cerca. Las que OSM ya da por piscina pasan siempre
import pnoa
def piscinas(P):
    P=np.array(P); q=[]; o=[]
    for k,g in enumerate(P):
        e=g.buffer(-.5); e=e if not e.is_empty else g; a,b,c,d=e.bounds; X,Y=np.meshgrid(np.linspace(a,c,9),np.linspace(b,d,9)); z=np.c_[X.ravel(),Y.ravel()][shapely.contains_xy(e,X.ravel(),Y.ravel())]
        if not len(z): z=shapely.get_coordinates(e.representative_point())
        q.append(z); o+=[k]*len(z)
    q=np.vstack(q); c=pnoa.sample(q[:,0],q[:,1]); o=np.array(o); c=np.stack([np.bincount(o,c[:,i],len(P)) for i in range(3)],1)/np.bincount(o,minlength=len(P))[:,None]
    vr,az,lu_=c[:,1]-c[:,0],c[:,2]-c[:,1],c@[.3,.55,.15]; mr=[shapely.get_coordinates(m) for m in shapely.minimum_rotated_rectangle(P)]; l=np.sort([[np.hypot(*(m[1]-m[0])),np.hypot(*(m[2]-m[1]))] for m in mr],1)
    def cae(f,cl,b=0):
        g=[shapely.make_valid(pr(shapely.from_wkb(x['geometry']))) for x in pq.read_table(f'data/raw/{f}.parquet',columns=['class','geometry']).to_pylist() if x['class'] in cl]
        return np.isin(np.arange(len(P)),STRtree([x for x in g if 'Poly' in x.geom_type]).query(shapely.buffer(P,b),predicate='intersects')[0])
    calz=np.isin(np.arange(len(P)),STRtree([shapely.LineString(e['c']).buffer(e['w']/2-.3) for e in E if e['level']==0 and e['rank']<7]).query(P,predicate='intersects')[0])
    ct=pickle.load(open('data/raw/catastro.pkl','rb')); cg=np.array(ct['g']); casa=cg[(np.array(ct['type_source'],object)=='1_residential')&(shapely.area(cg)>35)]; i,d=STRtree(casa).query_nearest(P,return_distance=True,all_matches=False); dc=np.full(len(P),1e9); dc[i[0]]=d
    agua=(lu_>68)&((vr>=24)&(az>=0)|(vr>=50)&(az>=-6)|(vr>=36)&(lu_>=125)&(az>=-3)|(vr>=40)&(lu_>=125)&(az>=-8)&(l[:,1]>=6)|(vr>=20)&(az>=15)&(dc<12)); forma=(l[:,0]>=2)&(l[:,0]<np.where(vr>=50,13,9))&(l[:,1]<27)&(l[:,1]<5*l[:,0]); cerca=(dc<60)|((vr>=36)&(lu_>=85)&(dc<170))
    nave=cae('land_use',['industrial','retail','commercial','works','landfill','quarry','construction']); no=calz|cae('infrastructure',['parking','parking_space'],1)|cae('land_use',['pitch','track'])|(nave&~((vr>=36)&(dc<25)))
    osm=cae('water',['swimming_pool'],1); return osm&(vr>=14)&(lu_>68)|(agua&forma&cerca&~no)
_k=piscinas(_pf); log('piscinas',_k.sum(),'de',len(_pf)); _pf=[g for g,k in zip(_pf,_k) if k]
# agua de río con cota propia (13_cauces.py): sale como clase 25 y el navegador la pinta plana, con la clase 9
AG=pickle.load(open('data/raw/agua.pkl','rb')) if os.path.exists('data/raw/agua.pkl') else None
if AG: lu=[(c,g) for c,g in lu if not(c==9 and g.intersection(AG['agua']).area>.5*g.area)]; lu+=[(25,shapely.make_valid(q)) for x in range(10) for y in range(15) for q in [AG['agua'].intersection(shapely.box(X0+x*1000-20,Y0+y*1000-20,X0+x*1000+1020,Y0+y*1000+1020))] if not q.is_empty]
if AG:   # ribera con carrizo: cauces sin lámina ancha (el Segura urbano, con polígono propio, conserva su arbolado)
    _an=AG['agua'].buffer(-9).buffer(11); CARR=AG['cauce'].buffer(3).difference(_an); shapely.prepare(CARR)
_t=STRtree(_pf); lu=[(c,g) for c,g in lu if c!=18 or not len(_t.query(g.buffer(1),predicate='intersects'))]; lu+=[(18,p) for p in _pf]
if __import__('os').path.exists('pipeline/suelos_alberca.json'):                # plazas y explanadas medidas a mano: se recortan de lo que haya debajo
    _q=[(o['c'],shapely.make_valid(shapely.Polygon(o['p'],o.get('h')))) for o in __import__('json').load(open('pipeline/suelos_alberca.json'))]; _u=shapely.union_all([g for _,g in _q])
    lu=[(c,shapely.make_valid(g.difference(_u)) if g.intersects(_u) else g) for c,g in lu]; lu=[(c,g) for c,g in lu if not g.is_empty]+_q
LC=np.array([c for c,_ in lu]); LG=np.array([g for _,g in lu]); TL=STRtree(LG)
RL=[r for r in rd['rail']]; under=lambda r:any(f in('is_tunnel','is_under_construction','is_abandoned') for f,_ in r['flags'])
railg=[(17 if r['cls']=='tram' else 14,r['g']) for r in RL if not under(r) and r['cls'] in('tram','standard_gauge')]
def verdea(L):                                                                   # el tranvía va sobre césped donde la ortofoto lo enseña (campus, rondas del norte): clase 4 en vez de 17
    o=[]
    for c,g in L:
        if c!=17 or g.length<12: o.append((c,g)); continue
        s_=np.arange(0,g.length,1.5); xy=shapely.get_coordinates(shapely.line_interpolate_point(g,s_)); q=pnoa.sample(xy[:,0],xy[:,1]); ok=np.where(np.isnan(q[:,0]),0,(q[:,1]-(q[:,0]+q[:,2])/2>5.5)&(q.mean(1)<124)); v=ndi.uniform_filter1d(ok.astype(float),21,mode='nearest')>.5
        k_=np.flatnonzero(np.diff(v.astype(int)))+1; b_=[0.,*s_[k_],g.length]
        o+=[(4 if v[0 if i==0 else k_[i-1]] else 17,shapely.ops.substring(g,b_[i],b_[i+1])) for i in range(len(b_)-1)]
    return o
railg=verdea(railg); TR=STRtree([g for _,g in railg]) if railg else None; RC=np.array([c for c,_ in railg]); RG=np.array([g for _,g in railg])
# --- recorte de marcas en los cruces
nd=collections.defaultdict(list)
for i,e in enumerate(E):
    if e['rank']>0 and e['level']==0: nd[e['a']].append((i,0)); nd[e['b']].append((i,1))
def ang(i,end):
    c=E[i]['c']; l=0; k=1; p=c[0] if end==0 else c[-1]; s=c if end==0 else c[::-1]
    while k<len(s)-1 and np.hypot(*(s[k]-p))<6: k+=1
    return math.atan2(s[k][1]-p[1],s[k][0]-p[0])
trim=np.zeros((len(E),2)); junc=np.zeros((len(E),2),bool)
for n,l in nd.items():
    if len(l)<2: continue
    A=[(i,e,ang(i,e)) for i,e in l]
    for i,e,a in A:
        t=0
        for j,f,b in A:
            if j==i and f==e: continue
            d=abs((a-b+math.pi)%(2*math.pi)-math.pi)
            if E[j]['rank']<=1 and E[i]['rank']>=4: continue
            if d>2.75: continue            # continuación recta
            if len(A)==2 and d>1.9: continue
            t=max(t,(E[j]['w']/2)/max(math.sin(min(d,math.pi-d)) if d<2.75 else 1,.42)+1.8); junc[i,e]=len(A)>2
        trim[i,e]=min(t,.45*E[i]['len'])
for i,e in enumerate(E): e['ta'],e['tb']=float(trim[i,0]),float(trim[i,1])
def main_pre():
    pickle.dump([(e['ta'],e['tb']) for e in E],open('data/raw/trim.pkl','wb'))
Xc=rd['cross']; TX=STRtree(shapely.points([(x[0],x[1]) for x in Xc])); xby=collections.defaultdict(list)
for x in Xc: xby[x[4]].append(x[5])
chm=np.load('data/raw/chm.npy',mmap_mode='r')  # norte arriba, 1 m, X0..X1,Y0..8000
inf=[(x['class'],*shapely.get_coordinates(shapely.centroid(pr(shapely.from_wkb(x['geometry']))))[0]) for x in pq.read_table('data/raw/infrastructure.parquet',columns=['class','geometry']).to_pylist() if x['class'] in('bus_stop','bench','waste_basket','recycling','fountain','drinking_water','street_lamp','bollard','post_box','fire_hydrant','bicycle_parking','waste_disposal','bicycle_rental','power_tower','artwork','charging_station','give_way','stop')]
IP=np.array([(x,y) for _,x,y in inf]); TI=STRtree(shapely.points(IP))
ot=pq.read_table('data/raw/land.parquet',columns=['class','geometry']).to_pylist(); OT=np.array([shapely.get_coordinates(pr(shapely.from_wkb(x['geometry'])))[0] for x in ot if x['class']=='tree'])
for x in ot:
    if x['class']=='tree_row':
        g=pr(shapely.from_wkb(x['geometry'])); OT=np.vstack([OT,shapely.get_coordinates(shapely.line_interpolate_point(g,np.arange(0,g.length,7)))])
KO=cKDTree(OT)
def U(gs):
    if not len(gs): return shapely.Polygon()
    try: return shapely.union_all(np.asarray(gs))
    except shapely.errors.GEOSException: return shapely.union_all(shapely.make_valid(np.asarray(gs)),grid_size=.01)
def buf(idx,wd): return U(shapely.buffer(LS[idx],wd,quad_segs=4)) if len(idx) else shapely.Polygon()
def polys(g,mina=.4):
    if g.is_empty: return []
    if g.geom_type=='Polygon': g=[g]
    else: g=[q for q in shapely.get_parts(shapely.get_parts(g)) if q.geom_type=='Polygon']
    return [q for q in g if q.area>mina]
def Pg(g):
    'sólo la parte poligonal'
    if g.geom_type in('Polygon','MultiPolygon'): return g if g.is_valid else Pg(shapely.make_valid(g))
    q=[x for x in shapely.get_parts(shapely.get_parts(g)) if x.geom_type=='Polygon']; return shapely.multipolygons(q) if q else shapely.Polygon()
Dif=lambda a,b:Pg(shapely.difference(Pg(a),Pg(b),grid_size=1/64)); Int=lambda a,b:Pg(shapely.intersection(Pg(a),Pg(b),grid_size=1/64))
HOLES=[]   # rampas abiertas de túneles: el terreno se elimina (clase 255)
for i,e in enumerate(E):
    if e['level']<0 and e['rank']>0:
        l=LS[i]; n=max(4,int(l.length/2)); f=np.linspace(0,1,n+1); q=shapely.get_coordinates(shapely.line_interpolate_point(l,f,normalized=True)); dk=e['za']*(1-f)+e['zb']*f+e['hump']*4*f*(1-f); op=(smp(q[:,0],q[:,1])-dk)<5.; k=0
        while k<n:
            if op[k]:
                j=k
                while j<n and op[j]: j+=1
                s=shapely.ops.substring(l,f[k],f[j],normalized=True)
                if s.length>.5: HOLES.append(s.buffer(e['w']/2+(.45 if e.get('muro') else .3),cap_style='flat'))
                k=j
            k+=1
TH=STRtree(HOLES); HOLES=np.array(HOLES)
ARR=[]     # arranques de los tableros de autovía: hasta que el tablero se separa 2,2 m del suelo se pinta asfalto, y ni acera ni carril bici asoman por él
for i,e in enumerate(E):
    if e['level']>0 and e['cls']=='motorway':
        l=LS[i]; n=max(4,int(l.length/2)); f=np.linspace(0,1,n+1); q=shapely.get_coordinates(shapely.line_interpolate_point(l,f,normalized=True)); dk=e['za']*(1-f)+e['zb']*f+e['hump']*4*f*(1-f); al=(dk-smp(q[:,0],q[:,1]))>2.2
        for F_,ini in((al,1),(al[::-1],0)):
            k=int(np.argmax(F_)) if F_.any() else n
            if k: g=shapely.ops.substring(l,0 if ini else 1-f[k],f[k] if ini else 1,normalized=True); ARR.append(g.buffer(e['w']/2+.6,cap_style='flat'))
TD=STRtree(ARR)
STY=np.asarray(B['st']); BU=np.asarray(B['u']); FL=np.asarray(B['F'])
BAJA=((STY==3)|((STY==5)&(FL<=3))|((STY==2)&(FL<=2)))   # casas que cierran su parcela con tapia o valla
SINC=[shapely.box(*z) for z in __import__('json').load(open('pipeline/sin_cercas.json'))]      # recintos abiertos en la foto: aquí la regla de fincas no pone valla
# tampoco dentro de los recintos comunes (colegios, cementerios, pistas, parques…): la regla parte por Voronoi y cruzaba los patios en zigzag. Encogidos 1,5 m para no tocar la valla del borde
SINC+=[g for x in pq.read_table('data/raw/land_use.parquet',columns=['class','geometry']).to_pylist() if x['class'] in('school','college','university','kindergarten','hospital','clinic','cemetery','pitch','track','stadium','playground','park')
       for g in[shapely.make_valid(pr(shapely.from_wkb(x['geometry']))).buffer(-1.5)] if not g.is_empty]; TSINC=STRtree(SINC)
import cercados; CER=cercados.Cercados(E,LS,w,sw,lev,surf,G)
def sin_cercas(F):
    o=[]
    for a,b,c in F:
        g=shapely.LineString(c); k=[SINC[z] for z in TSINC.query(g,predicate='intersects')]
        if not k: o.append((a,b,c)); continue
        g=g.difference(shapely.union_all(k)); o+=[(a,b,np.asarray(p.coords)) for p in shapely.get_parts(g) if p.geom_type=='LineString' and p.length>.8]
    return o
def cercas(rx,ry,SR,NO):
    """cerramientos de parcela: frentes a la calle (tipo 0) y medianeras entre jardines (tipo 1). Las lindes salen de repartir el suelo entre las casas vecinas (Voronoi).
    -> [(tipo, semilla, coordenadas)]"""
    ox,oy=X0+rx*1000,Y0+ry*1000; bx=shapely.box(ox,oy,ox+1000,oy+1000); k=TB.query(bx.buffer(45),predicate='intersects'); k=k[~((B['flag'][k]&8)>0)]; out=[]
    if len(k)<2: return out
    gs=shapely.simplify(G[k],.4); lab=np.arange(len(k)); tk=STRtree(gs); a,b=tk.query(gs,predicate='dwithin',distance=.5)      # las casas que se tocan y son del mismo grupo cierran juntas sólo si son la misma finca
    co=[];ow=[]
    for i,g in enumerate(gs):
        for q in shapely.get_parts(g):
            if q.geom_type!='Polygon': continue
            c=shapely.get_coordinates(shapely.segmentize(q.exterior,3.5))[:-1]; co.append(c); ow.append(np.full(len(c),i))
    co=np.vstack(co); ow=np.concatenate(ow); co,u=np.unique(np.round(co,1),axis=0,return_index=True); ow=ow[u]; kt=cKDTree(co); baja=BAJA[k]
    # --- frentes: borde exterior de aceras (o de la calzada si no hay) delante de casas bajas
    ed=SR.boundary; near=lambda P:kt.query(P)
    for l in shapely.get_parts(ed):
        l=l.simplify(.12); L=l.length
        if L<6 or not l.intersects(bx): continue
        n=max(2,int(L/1.25)); t=np.linspace(0,L,n+1); P=shapely.get_coordinates(shapely.line_interpolate_point(l,t)); d=np.gradient(P,axis=0); d/=np.maximum(np.hypot(*d.T),1e-6)[:,None]; N=np.column_stack([-d[:,1],d[:,0]])
        for sg in(1,-1):
            Q=P+N*sg*1.0; Q2=P+N*sg*3.4; pq=shapely.points(Q); ok=~shapely.contains_xy(SR,Q[:,0],Q[:,1])&~shapely.contains_xy(SR,Q2[:,0],Q2[:,1])
            if not ok.any(): continue
            dd,ii=near(P+N*sg*6.); o=ow[ii]; bi=tk.query_nearest(pq,return_distance=True,all_matches=False); db=np.full(len(P),9e9); db[bi[0][0]]=bi[1]
            ok&=(dd<30)&baja[o]&(db>.9)&~shapely.contains_xy(NO,Q[:,0],Q[:,1])&(P[:,0]>=ox)&(P[:,0]<ox+1000)&(P[:,1]>=oy)&(P[:,1]<oy+1000)
            # la finca cambia cuando cambia la casa más cercana; se alisan cambios de un solo punto
            i=0
            while i<len(P):
                if not ok[i]: i+=1; continue
                j=i
                while j+1<len(P) and ok[j+1] and (o[j+1]==o[i] or (j+2<len(P) and o[j+2]==o[i])): j+=1
                if j-i>=2:
                    c=shapely.get_coordinates(shapely.LineString(P[i:j+1]+N[i:j+1]*sg*.16).simplify(.1)); c=c if sg<0 else c[::-1]; out.append((0,int(k[o[i]]),c))       # el interior de la parcela queda a la derecha... (izquierda del sentido inverso)
                i=j+1
    # --- lindes entre jardines
    from scipy.spatial import Voronoi
    V=Voronoi(co); rp=V.ridge_points; rv=np.array(V.ridge_vertices); m=(ow[rp[:,0]]!=ow[rp[:,1]])&(rv>=0).all(1); rp,rv=rp[m],rv[m]; a=np.sort(ow[rp],axis=1); m=baja[a[:,0]]|baja[a[:,1]]; A_,B_=V.vertices[rv[:,0]],V.vertices[rv[:,1]]; m&=(np.hypot(*(co[rp[:,0]]-(A_+B_)/2).T)<24)&(np.hypot(*(A_-B_).T)<60); gr=collections.defaultdict(list)
    for q,z0,z1 in zip(a[m].tolist(),A_[m],B_[m]): gr[tuple(q)].append((z0,z1))
    a=[q[0] for q in gr]; b=[q[1] for q in gr]; ln=[shapely.multilinestrings(np.round(np.array(z),2)) for z in gr.values()]; zz=[]
    for i,j,l in zip(a,b,ln):
        l=shapely.line_merge(l)
        for z in shapely.get_parts(l):
            if z.geom_type=='LineString' and z.length>3: zz.append((min(k[i],k[j]),z.simplify(1.6)))
    if not zz: return out
    # se muestrean cada 0,7 m y se quedan los tramos que no pisan casas, calles ni piscinas
    ps=[]
    for s_,z in zz: ps.append(shapely.get_coordinates(shapely.line_interpolate_point(z,np.linspace(0,z.length,max(3,int(z.length/.7)+1)))))
    Q=np.vstack(ps); dd=kt.query(Q)[0]; pq=shapely.points(Q); fu=[shapely.buffer(g,.4,quad_segs=1) for g in(NO,SR)]; shapely.prepare(fu); ok=(dd<20)&(Q[:,0]>=ox)&(Q[:,0]<ox+1000)&(Q[:,1]>=oy)&(Q[:,1]<oy+1000); ok[tk.query(pq,predicate='dwithin',distance=.35)[0]]=False; ok&=~shapely.contains_xy(fu[0],Q)&~shapely.contains_xy(fu[1],Q); n0=0
    for (s_,z),q in zip(zz,ps):
        g=ok[n0:n0+len(q)]; n0+=len(q); i=0
        while i<len(q):
            if not g[i]: i+=1; continue
            j=i
            while j+1<len(q) and g[j+1]: j+=1
            if j-i>=3: out.append((1,int(s_),shapely.get_coordinates(shapely.LineString(q[i:j+1]).simplify(.15))))
            i=j+1
    return out
def region(rr):
    rx,ry=rr; ox,oy=X0+rx*1000,Y0+ry*1000; o=collections.defaultdict(list); rng=np.random.default_rng(rx*100+ry); SRt=[]; NOt=[]
    for t in range(16):
        x0,y0=ox+(t%4)*250,oy+(t//4)*250; bx=shapely.box(x0,y0,x0+250,y0+250); big=shapely.box(x0-30,y0-30,x0+280,y0+280)
        k=TE.query(big,predicate='intersects'); k=k[lev[k]==0]; r=k[surf[k]==0]
        # en las avenidas medidas (pipeline/avenidas.json) el asfalto son las franjas de la ficha; lo demás, como siempre, un ancho por calle. Las medianas no se rellenan
        va,vm,vs=AV.cerca(big) if len(MED) else ([],[],[]); lr=r[~MED[r]]; R=U([buf(lr,w[lr]/2),*va,*[g.buffer(E[i]['w']/2,quad_segs=4) for i in r[MED[r]] for g in AV.fuera(i)],*[ARR[j] for j in TD.query(big)]]); R0=R; R=R.buffer(3.2,quad_segs=4).buffer(-3.2,quad_segs=4).simplify(.06)
        if vs: R=Dif(R,U([q for q in polys(Int(Dif(R,R0.buffer(.1)),U([g for c,g in vs if c in(1,3)]))) if q.area>25]))      # al cerrar huecos el asfalto no se come las aceras medidas entre calzada y vía de servicio
        if vm:
            M=U([g for _,g in vm]); ab=AV.cruza(r,M); M=Dif(M,U([*va,*ab])); R=Dif(R,M); vm=[(c,Int(g,M)) for c,g in vm]; vs=[(c,g) for c,g in vs]
        R=U([shapely.Polygon(q.exterior,[h for h in q.interiors if shapely.Polygon(h).area>7]) for q in polys(R)])
        rbs=[i for i in r if E[i].get('rb')]; isl=shapely.Polygon()   # isletas de rotonda ajardinadas
        if rbs:
            hs=[shapely.Polygon(h) for q in polys(R) for h in q.interiors]; hs=[h for h in hs if 12<h.area<5200 and any(LS[i].distance(h)<w[i]/2+1 for i in rbs)]; isl=U([shapely.difference(h,h.exterior.buffer(1.1)) for h in hs])
        l=TL.query(big,predicate='intersects'); lc=LC[l]
        P11=U(LG[l[lc==11]]); C=buf(k[surf[k]==3],w[k[surf[k]==3]]/2); s2=k[surf[k]==2]; P2=U([buf(s2,w[s2]/2),*LG[l[lc==2]]])
        su=r[sw[r]>0]; f1=k[surf[k]==1]; S=U([buf(su,w[su]/2+sw[su]),buf(f1,w[f1]/2),*[g for c,g in vs if c==1]]); 
        # aparcamiento en batería medido en la ortofoto (10 → e['bat']): bahía de 5 m por fuera de la calzada, y la acera detrás
        BA=[]; AB=[]
        for i in r:
            e=E[i]; b_=e.get('bat',0); L_=e['len']; a_,z_=e['ta']+5.,L_-e['tb']-5.
            if not b_ or z_-a_<8: continue
            g_=shapely.ops.substring(LS[i],a_,z_); H_=w[i]/2
            for bit,sd in((1,-1),(2,1)):
                if b_&bit: BA.append(shapely.buffer(g_,sd*(H_+4.9),single_sided=True)); AB.append(shapely.buffer(g_,sd*(H_+4.9+max(1.2,sw[i])),single_sided=True))
        BA=Dif(U(BA),R) if BA else shapely.Polygon(); S=U([S,*AB]) if AB else S
        SR=U([S,R,C,P2,BA]); med=Dif(SR.buffer(1.8,quad_segs=2).buffer(-1.8,quad_segs=2),SR) ; S=U([S,med])
        rt=TR.query(big,predicate='intersects') if TR is not None else []; T17=U([g.buffer(1.75,cap_style='flat') for g in RG[rt][RC[rt]==17]]) if len(rt) else shapely.Polygon(); T4=U([g.buffer(2.3,cap_style='flat') for g in RG[rt][RC[rt]==4]]) if len(rt) else shapely.Polygon(); T14=U([g.buffer(2.6) for g in RG[rt][RC[rt]==14]]) if len(rt) else shapely.Polygon()
        tk=k[surf[k]==12]; T12=buf(tk,w[tk]/2)
        bq=TB.query(big,predicate='intersects'); uu=B['u'][bq]; Bu=U(shapely.buffer(G[bq],np.where(uu&(STY[bq]!=3),7.,1.5),quad_segs=1)); Bu=Bu.buffer(-1.2,quad_segs=1).simplify(.4)
        hq=TH.query(big,predicate='intersects'); layers=[(255,U(HOLES[hq]) if len(hq) else shapely.Polygon()),(0,R),*vm,*[z for z in vs if z[0]!=1],(11,BA),(17,T17),(4,T4),(14,T14),(4,isl),(25,U(LG[l[lc==25]])),(9,U(LG[l[lc==9]])),(3,C),(1,S),(18,U(LG[l[lc==18]])),(10,U(LG[l[lc==10]])),(15,U(LG[l[lc==15]])),(2,P2),(11,P11),(12,T12),(4,U(LG[l[lc==4]])),(13,U([Bu,*LG[l[lc==13]]]))]
        done=shapely.Polygon(); left=bx
        for c,g in layers:
            if left.is_empty: break
            if g.is_empty: continue
            q=Int(shapely.make_valid(g),left); 
            if q.is_empty: continue
            left=Dif(left,q)
            for p in polys(q): o['p'].append((t,c,p))
        for p in polys(left): o['p'].append((t,5,p))
        prepR=R; shapely.prepare(prepR)
        # --- marcas viales
        def add(tp,line,off=0.):
            g=line.parallel_offset(abs(off),'left' if off>0 else 'right') if abs(off)>.01 else line
            if off<0 and g.geom_type=='LineString' and False: g=g.reverse()
            for q in shapely.get_parts(g):
                q=q.intersection(bx)
                for z in shapely.get_parts(q):
                    if z.geom_type=='LineString' and z.length>.6: o['l'].append((t,tp,np.asarray(z.simplify(.03).coords)))
        for i in r:
            e=E[i]; L=e['len']
            if not shapely.intersects(LS[i],bx) or e['rank']<1: continue
            a,b=e['ta'],e['tb']; 
            if L-a-b<3: continue
            xs=sorted(t_ for t_ in xby.get(i,[]) if a-3<t_<L-b+3); cuts=[a]+[v for z in xs for v in(z-3.,z+3.)]+[L-b]
            H=e['w']/2; of=(1.05 if e['pk']==1 else -1.05 if e['pk']==2 else 0); tw=(e['lf']+e['lb'])*e['lw']; big_=e['rank']>=3 or e['cls']=='motorway'
            for p,q in zip(cuts[::2],cuts[1::2]):
                if q-p<2: continue
                s=shapely.ops.substring(LS[i],p,q)
                if s.geom_type!='LineString' or s.length<1: continue
                if e['cls'] in('unknown','service') : continue
                if not e['one'] and e['lb']:
                    if e['rank']>=3: add(1 if (e['lf']>1 or e['w']>9.5) else (2 if L>60 else 1),s,of)
                    elif e['w']>=5.6 and e['urb'] and L>50 and e['cls']=='residential' and tw>5.4: add(3,s,of)
                for z in range(1,e['lf']):
                    x=(tw/2-z*e['lw']) if e['one'] else -z*e['lw']; add(4 if e['cls']=='motorway' else 2,s,x+of)
                for z in range(1,e['lb']): add(2,s,z*e['lw']+of)
                if e['cls']=='motorway' or (big_ and not e['urb']): add(5,s,H-.35 if e['cls']!='motorway' else tw/2+.1); add(5,s,-(H-.35 if e['cls']!='motorway' else tw/2+.1))
                if e['pk']&1: add(6,s,-(H-2.1))
                if e['pk']&2: add(6,s,H-2.1)
            # línea de detención / ceda
            def bar(tp,at,fw):
                p=LS[i].interpolate(at); q0=LS[i].interpolate(max(0,at-.5)); q1=LS[i].interpolate(min(L,at+.5)); d=math.atan2(q1.y-q0.y,q1.x-q0.x)
                if not bx.contains(p): return
                nx,ny=-math.sin(d),math.cos(d); lo_,hi_=((-tw/2+of,tw/2+of) if e['one'] else ((-tw/2+of,of-.1) if fw else (of+.1,tw/2+of)))
                o['l'].append((t,tp,np.array([[p.x+nx*lo_,p.y+ny*lo_],[p.x+nx*hi_,p.y+ny*hi_]])))
            for fw,has,tr_,jn in((1,e.get('sigb'),b,junc[i,1]),(0,e.get('siga') and not e['one'],a,junc[i,0])):
                if not fw and e['one']: continue
                at=(L-tr_-.3) if fw else tr_+.3; near=[z for z in xs if abs(z-at)<9]
                if near: at=(min(near)-3.6) if fw else (max(near)+3.6)
                if at<2 or at>L-1: continue
                if has: bar(7,at,fw); e_=(i,fw,at)
                elif jn and e['rank']>=2 and not e.get('rb') and (e.get('giv') or e.get('stop') or any(E[j]['rank']>e['rank'] or E[j].get('rb') for j,_ in nd[e['b'] if fw else e['a']])): bar(7 if e.get('stop') else 8,at,fw); 
        for g,c in zip(RG[rt],RC[rt]) if len(rt) else []:
            if c in(17,14,4):
                for off in(-.72,.72): add(9,g,off)
        for z in TX.query(bx,predicate='intersects'):
            x,y,an,wd,i,tt=Xc[z]; 
            if E[i]['w']<3 or E[i]['surf']!=0: continue
            o['z'].append((x,y,an,wd,1 if E[i].get('sigb') or E[i].get('siga') else 0))
            H=wd/2+.55; nx,ny=-math.sin(an),math.cos(an)
            if E[i]['urb'] and not(E[i].get('sigb') or E[i].get('siga')) and rng.random()<.55: o['o'].append((10,x-nx*H-math.cos(an)*2.4,y-ny*H-math.sin(an)*2.4,an+math.pi,7))
        # --- mobiliario: farolas, coches aparcados, señales
        for i in k:
            e=E[i]; L=e['len']; 
            if e['rank']<1 and e['cls'] not in('pedestrian',): continue
            if L<4: continue
            c0=LS[i]
            def P(at,off):
                p=c0.interpolate(at); q0=c0.interpolate(max(0,at-.6)); q1=c0.interpolate(min(L,at+.6)); d=math.atan2(q1.y-q0.y,q1.x-q0.x); return p.x-math.sin(d)*off,p.y+math.cos(d)*off,d
            if e['urb'] and e['cls'] not in('motorway','unknown') or e['rank']>=5 and e['cls']!='motorway' and rng.random()<.6:
                st=27 if e['rank']>=3 else 31; n=int(L//st)
                for q in range(n):
                    at=(q+.5)*L/n; sd=1 if (q+i)%2 else -1; x,y,d=P(at,sd*(e['w']/2+.55)); pt=shapely.Point(x,y)
                    if bx.contains(pt) and not prepR.contains(pt) and not len(TB.query(pt,predicate='within')): o['o'].append((0 if e['rank']>=3 else 1,x,y,d+(-math.pi/2 if sd>0 else math.pi/2),0))
            if e['pk'] and L>16:
                for bit,sd in((1,-1),(2,1)):
                    if not e['pk']&bit: continue
                    at=e['ta']+4.5
                    while at<L-e['tb']-4.5:
                        if rng.random()<.74 and all(abs(at-z)>6.5 for z in xby.get(i,[])):
                            x,y,d=P(at,sd*(e['w']/2-1.05)); 
                            if bx.contains(shapely.Point(x,y)): o['c'].append((x,y,d+(math.pi if (sd>0 and not e['one']) else 0)+rng.normal(0,.012),rng.integers(256)))
                        at+=rng.uniform(5.1,5.9)
            if e['sub']=='parking_aisle' and L>8:
                for sd in(-1,1):
                    at=e['ta']+1.6
                    while at<L-e['tb']-1.4:
                        x,y,d=P(at,sd*(e['w']/2+2.55)); pt=shapely.Point(x,y); 
                        if bx.contains(pt) and not prepR.contains(shapely.Point(*P(at,sd*(e['w']/2+4.4))[:2])) and not prepR.contains(pt) and not len(TB.query(pt.buffer(1.9),predicate='intersects')):
                            a0=P(at-1.25,sd*(e['w']/2+.1)); a1=P(at-1.25,sd*(e['w']/2+4.9)); o['l'].append((t,6,np.array([a0[:2],a1[:2]])))
                            if rng.random()<.5: o['c'].append((x,y,d+math.pi/2*(1 if rng.random()<.6 else -1),rng.integers(256)))
                        at+=2.5
            # señales en la entrada de rotondas y límites
            if e['rank']>=2 and e['cls']!='motorway' and not e.get('rb') and L>24:
                for end,nn in((1,e['b']),(0,e['a'])):
                    if end==0 and e['one']: continue
                    into=[j for j,_ in nd[nn] if E[j].get('rb')]; tr_=e['tb'] if end else e['ta']; at=L-tr_-2.2 if end else tr_+2.2; sd=-1 if end else 1
                    v=None
                    if into: v=0
                    elif e.get('stop') and junc[i,end]: v=1
                    elif junc[i,end] and any(E[j]['rank']>e['rank'] for j,_ in nd[nn]) and not(e.get('sigb') or e.get('siga')): v=0
                    if v is not None:
                        x,y,d=P(at,sd*(e['w']/2+.5)); pt=shapely.Point(x,y)
                        if bx.contains(pt) and not prepR.contains(pt): o['o'].append((10,x,y,d+(math.pi if end else 0),v)); 
                        if into:
                            x,y,d=P(max(2,at-14) if end else min(L-2,at+14),sd*(e['w']/2+.5)); pt=shapely.Point(x,y)
                            if bx.contains(pt) and not prepR.contains(pt): o['o'].append((10,x,y,d+(math.pi if end else 0),2))
                if L>140 and e['rank']>=3 and rng.random()<.7:
                    x,y,d=P(L*.35,-(e['w']/2+.5)); pt=shapely.Point(x,y)
                    if bx.contains(pt) and not prepR.contains(pt): o['o'].append((10,x,y,d+math.pi,{30:3,40:4,50:5}.get(e['sp'],5)))
        for z in TI.query(bx,predicate='intersects'):
            c,x,y=inf[z]; tp=dict(street_lamp=1,bench=2,waste_basket=3,recycling=4,waste_disposal=4,bus_stop=5,fountain=6,drinking_water=7,bollard=8,post_box=9,fire_hydrant=11,bicycle_parking=12,bicycle_rental=13,power_tower=14,charging_station=15).get(c)
            if tp is None: continue
            pt=shapely.Point(x,y); a=0; j=TE.query_nearest(pt,max_distance=25)
            j=[v for v in j if rk[v]>0]
            if j:
                j=j[0]; tt=LS[j].project(pt); p=LS[j].interpolate(tt); a=math.atan2(p.y-y,p.x-x)
                if tp in(5,4,9) and (prepR.contains(pt) or p.distance(pt)<w[j]/2+1.3): d=w[j]/2+(1.9 if tp==5 else 1.2); dd=max(p.distance(pt),.01); x,y=(p.x+(x-p.x)/dd*d,p.y+(y-p.y)/dd*d) if dd>.3 else (x,y)
            pt=shapely.Point(x,y)
            if prepR.contains(pt) or len(TB.query(pt,predicate='within')): continue
            o['o'].append((tp,x,y,a,int(rng.integers(256))))
        if t==0: pass
        # contenedores de basura en calles urbanas
        SRt.append(U([SR,S,R,isl,*[g for _,g in[*vm,*vs]]])); NOt.append(U([T12.buffer(.9),*[g.buffer(.6) for _,g in[*vm,*vs]],*[g_ for c_,g_ in layers if c_ in(255,17,14,3,9,25,18,10,15,2,11)]]))   # las tapias se abren donde sale un sendero
    # --- árboles: copas reales de la ortofoto (24_vegetacion.py) más los puntuales de OSM que la foto no haya visto
    vg=VEG(rx,ry); T=vg['t']; T[np.isin(T[:,4],(2,3))&((T[:,2]>5.2)|(T[:,3]>2.7)),4]=6; T[(T[:,4]==7)&((T[:,2]>8)|(T[:,3]>4)),4]=0; kt=cKDTree(T[:,:2]) if len(T) else None; mO=(OT[:,0]>=ox)&(OT[:,0]<ox+1000)&(OT[:,1]>=oy)&(OT[:,1]<oy+1000); TT=[tuple(map(float,z)) for z in T]
    for X,Y in OT[mO]:
        if kt is not None and kt.query((X,Y))[0]<3.: continue
        h_=float(np.array(chm[max(0,int(Y1-Y)-1):int(Y1-Y)+2,max(0,int(X-X0)-1):int(X-X0)+2]).max(initial=0)); s_=rng.random(); h_=max(4.2,h_*1.1); TT.append((float(X),float(Y),h_,min(4.,.38*h_),0 if s_<.4 else 8 if s_<.6 else 2 if s_<.85 else 6))
    # plaza del Cardenal Belluga: dos copas falsas (la sombra del imafronte) fuera, y la hilera del lado norte es de naranjos
    TT=[(*z[:4],2) if 880<z[0]<945 and -114<z[1]<-98 else z for z in TT if min(math.hypot(z[0]-955.8,z[1]+121.8),math.hypot(z[0]-957.8,z[1]+127.8))>2.5]
    caja=shapely.box(ox,oy,ox+1000,oy+1000); TT=HIL.calle(TT,caja); TT,AR=AV.arboles(TT,caja) if TT else (TT,[])      # hileras de acera medidas (arbolado.py) y, por encima, las avenidas con ficha
    if len(TT):
        TT=np.array(TT); SRa=U(SRt); pt=shapely.points(TT[:,:2]); near_=TE.query(shapely.box(ox,oy,ox+1000,oy+1000)); near_=near_[((lev[near_]==0)|MUR[near_])&(surf[near_]!=1)]; RB=U([buf(near_,w[near_]/2+.3),*[g.buffer(2.) for g in RG[TR.query(shapely.box(ox,oy,ox+1000,oy+1000))]]]); shapely.prepare(RB); bad=shapely.intersects(RB,pt); bad[TB.query(pt,predicate='within')[0]]=True
        wt=l_[np.isin(LC[l_],(9,18,25))] if len(l_:=TL.query(shapely.box(ox,oy,ox+1000,oy+1000))) else []
        if len(wt): W_=U(LG[wt]); shapely.prepare(W_); bad|=shapely.intersects(W_,pt)
        if AG:   # en el Reguerón y el Segura de huerta lo que la foto da por copas es carrizo: matas bajas, sin palmeras ni árboles grandes en el lecho
            can=~bad&(shapely.distance(CARR,pt)<=0); TT[can,2]=np.clip(TT[can,2]*.4,1.8,3.6); TT[can,3]=np.clip(TT[can,3]*.55,.9,1.7); TT[can,4]=9
        if AR:   # las hileras medidas mandan: lo que la foto vio a menos de 2,5 m de una de ellas es la misma copa
            bad|=cKDTree(np.array(AR)[:,:2]).query(TT[:,:2])[0]<2.5
        o['t']=[tuple(z) for z in TT[~bad]]
    o['t']+=[tuple(map(float,z)) for z in AR]
    if o['t'] and (SN_:=[shapely.Polygon(q['p']) for q in json.load(open('pipeline/suelos_alberca.json')) if q.get('sin')]): SN_=shapely.union_all(SN_); o['t']=[z for z in o['t'] if not shapely.intersects_xy(SN_,z[0],z[1])]      # suelos sin árboles: en la pista la foto tomaba el césped por copas
    if len(PM_:=[tuple(map(float,z)) for z in json.load(open('pipeline/plantados.json')) if ox<=z[0]<ox+1000 and oy<=z[1]<oy+1000]): o['t']=[z for z in o['t'] if min(math.hypot(z[0]-q[0],z[1]-q[1]) for q in PM_)>5.2]+PM_      # árboles contados uno a uno en foto (plantados.json: x, y, alto, radio, especie)
    pu=TE.query(shapely.box(ox-40,oy-40,ox+1040,oy+1040),predicate='intersects'); pu=pu[lev[pu]>0]; NOt.append(U([buf(pu,w[pu]/2+1.2)]) if len(pu) else shapely.Polygon())   # bajo los puentes no hay tapias: en los tableros bajos asomaban y cortaban el paso
    mw=[k for k in TE.query(shapely.box(ox-40,oy-40,ox+1040,oy+1040),predicate='intersects') if E[k]['cls']=='motorway' and E[k]['level']==0]; AV_=U([shapely.buffer(LS[k],sg*((E[k].get(c) or E[k]['w']/2)+m),single_sided=True) for k in mw for sg,c,m in((1,'hi',4.5),(-1,'hd',4.5))]) if mw else None      # ni tapias de finca pegadas al arcén de la autovía
    if len(pu) and o['t']: pz=NOt[-1].buffer(.4); shapely.prepare(pz); o['t']=[z for z in o['t'] if not shapely.intersects_xy(pz,z[0],z[1])]      # ni árboles, que atravesaban el tablero
    av=TE.query(shapely.box(ox-20,oy-20,ox+1020,oy+1020),predicate='intersects'); av=[k for k in av if E[k]['cls']=='motorway' or E[k]['rank']>0 and not E[k]['sw'] and E[k]['surf']==0 and (E[k]['level']==0 or MUR[k])]      # copas sobre los carriles de la autovía: se recortan hasta el borde del arcén, y fuera lo que nace encima. En caminos sin acera, lo mismo con las copas bajas
    if av and o['t']:
        z=np.array(o['t'],float); pz=shapely.points(z[:,:2]); d=np.full(len(z),99.); dc=d.copy(); ST=shapely.STRtree(pz)
        for k in av:
            l,e=LS[k],E[k]; q=ST.query(l,predicate='dwithin',distance=20); t=shapely.line_locate_point(l,pz[q]); a,b=(shapely.get_coordinates(shapely.line_interpolate_point(l,np.clip(t+s_,0,l.length))) for s_ in(-.5,.5)); iz=(b[:,0]-a[:,0])*(z[q,1]-a[:,1])-(b[:,1]-a[:,1])*(z[q,0]-a[:,0])>0
            D_=d if e['cls']=='motorway' else dc; D_[q]=np.minimum(D_[q],shapely.distance(l,pz[q])-np.where(iz,e.get('hi') or e['w']/2,e.get('hd') or e['w']/2))
        d=np.where((z[:,2]<7)&(dc<d),np.maximum(dc+.4,1.2),d)
        r_=np.minimum(z[:,3],np.maximum(d-.2,.1)); f_=r_/np.maximum(z[:,3],.1); z[:,2]*=np.clip(.45+.55*f_,0,1); z[:,3]=r_; o['t']=[tuple(c) for c in z[(d>1.1)|(f_>.99)]]
    if AV_ is not None: NOt.append(AV_)
    mu=[k for k in TE.query(shapely.box(ox-40,oy-40,ox+1040,oy+1040),predicate='intersects') if MUR[k]]; NOt.append(U([buf(np.array(mu),w[mu]/2+1.)]) if mu else shapely.Polygon())      # las calles en caja llevan ya sus muros
    o['f']=sin_cercas(CER.filtra(cercas(rx,ry,U(SRt),U(NOt)),rx,ry))      # cercados.py quita las que la foto desmiente y elige el tipo
    o['t']+=CER.plantas(o['f'],rx,ry)
    o['f']+=[(2,round(w_*10)+256*round(h_*10),c_) for c_,w_,h_ in AV.setos(shapely.box(ox,oy,ox+1000,oy+1000),R)]; o['f']=CER.medianas(o['f'])      # setos corridos de las medianas medidas
    o['l']=[]; o['z']=[]; o['o']=[]; o['c']=[]   # marcas, mobiliario y coches aparcados: los pone 24_street.py (ejecutarlo después)
    # ---- empaquetado
    q=lambda v,o_:np.clip(np.round((np.asarray(v)-o_)*64),0,65535).astype(np.uint16); m={}
    pt_,pc,pn,rl,vx,vy=[],[],[],[],[],[]
    for t,c,p in o['p']:
        rs=[p.exterior,*p.interiors]; pt_.append(t);pc.append(c);pn.append(len(rs))
        for r in rs: z=np.asarray(r.coords)[:-1]; rl.append(len(z)); vx.append(z[:,0]);vy.append(z[:,1])
    m.update(pt=np.array(pt_,np.uint8),pc=np.array(pc,np.uint8),pn=np.array(pn,np.uint16),rl=np.array(rl,np.uint16),x=delta(q(np.concatenate(vx),ox)),y=delta(q(np.concatenate(vy),oy)))
    l=o['l']; cc=np.vstack([z for *_,z in l]) if l else np.zeros((0,2)); m.update(lt=np.array([a for a,*_ in l],np.uint8),lk=np.array([a for _,a,_ in l],np.uint8),ln=np.array([len(z) for *_,z in l],np.uint16),lx=delta(q(cc[:,0],ox)),ly=delta(q(cc[:,1],oy)))
    AN=lambda v:np.round((np.asarray(v,float)%(2*math.pi))/(2*math.pi)*65535).astype(np.uint16)
    z=np.array(o['z'],float).reshape(-1,5); m.update(zx=q(z[:,0],ox),zy=q(z[:,1],oy),za=AN(z[:,2]),zw=np.round(z[:,3]*10).clip(0,255).astype(np.uint8),zs=z[:,4].astype(np.uint8))
    z=np.array(o['o'],float).reshape(-1,5); m.update(ot=z[:,0].astype(np.uint8),ox=q(z[:,1],ox),oy=q(z[:,2],oy),oa=AN(z[:,3]),ov=z[:,4].astype(np.uint8))
    z=np.array(o['c'],float).reshape(-1,4); m.update(cx=q(z[:,0],ox),cy=q(z[:,1],oy),ca=AN(z[:,2]),cv=z[:,3].astype(np.uint8))
    # árboles: x,y a 1/4 m por filas de 25 m; altura a 1/8 m; radio de copa a 1/20 m; especie
    z=np.array(o['t'],float).reshape(-1,5); s=np.lexsort((z[:,0],(z[:,1]-oy)//25)); z=z[s]; q4=lambda v,o_:np.clip(np.round((v-o_)*4),0,3999).astype(np.uint16); m.update(tx=delta(q4(z[:,0],ox)),ty=q4(z[:,1],oy),th=np.round(z[:,2]*8).clip(0,255).astype(np.uint8),tr=np.round(z[:,3]*20).clip(0,255).astype(np.uint8),ts=z[:,4].astype(np.uint8))
    f=o['f']; cc=np.vstack([c for *_,c in f]) if f else np.zeros((0,2)); m.update(vk=np.array([a for a,*_ in f],np.uint8),vs=np.array([b if a==2 else (b*7919)%65521 for a,b,_ in f],np.uint16),vn=np.array([len(c) for *_,c in f],np.uint16),vx=delta(q(cc[:,0],ox)),vy=delta(q(cc[:,1],oy)))
    # clase fina de suelo a 2 m por mayoría suavizada (fila 0 al sur): el sombreador ya rompe los bordes con ruido
    cl=np.kron(vg['col'][::-1],np.ones((4,4,1),np.float32)); cl=cl*(255 if cl.max()<2 else 1); lu_=cl@[.3,.55,.15]; vg=dict(vg); f_=f'data/raw/cubierta/{rx}_{ry}.npz'; vg['suelo']=np.load(f_)['suelo'] if os.path.exists(f_) else vg['suelo']; vg['suelo']=np.where((vg['suelo']==5)&(lu_>150),9,vg['suelo'])   # en la sierra, lo claro es explanada o camino, no matorral
    av_=[LS[k].buffer(w[k]/2+38) for k in TE.query(shapely.box(ox-60,oy-60,ox+1060,oy+1060)) if E[k]['cls'] in('motorway','trunk') and lev[k]==0]      # junto a la autovía no hay huerta regada: herbazal seco, como en las fotos
    if av_:
        import rasterio.features as rf; from rasterio.transform import Affine; mk=rf.rasterize([(g,1) for g in av_],out_shape=(1000,1000),transform=Affine(1,0,ox,0,1,oy),fill=0,dtype='uint8').astype(bool); vg['suelo']=np.where(mk&(vg['suelo']==6)&(not os.path.exists(f_)),0,vg['suelo'])
    v=np.stack([uniform_filter((vg['suelo']==c).astype(np.float32),5,mode='nearest')[::2,::2]+uniform_filter((vg['suelo']==c).astype(np.float32),3,mode='nearest')[1::2,1::2] for c in range(15)]); m['fino']=v.argmax(0).astype(np.uint8).ravel()
    sg=[s for s in B['signs'] if ox<=s[0]<ox+1000 and oy<=s[1]<oy+1000]
    m.update(sx=q([s[0] for s in sg],ox),sy=q([s[1] for s in sg],oy),sa=AN([s[2] for s in sg]),sw=np.round(np.array([s[3] for s in sg])*20).astype(np.uint8) if sg else np.zeros(0,np.uint8),sc=np.array([s[5] for s in sg],np.uint8),sz=np.round(np.array([s[6] for s in sg])*50).astype(np.uint16) if sg else np.zeros(0,np.uint16))
    if AG:   # nivel del río en malla de 25 m (cm sobre el mar; 0 = sin río)
        k=AG['nivel'][ry*40:ry*40+41,rx*40:rx*40+41]
        if np.isfinite(k).any(): m['rio']=np.nan_to_num(np.round(k*100)).astype(np.uint16).ravel()
    n=pack(f'app/data/g/{rx}_{ry}.bin',m,dict(ox=ox,oy=oy,names=[s[4] for s in sg])); return rr,n,{k:len(v) for k,v in o.items()},len(m['x'])
if __name__=='__main__':
    main_pre(); a=sys.argv[1:]; todo=[tuple(map(int,s.split('_'))) for s in a] if a else [(x,y) for y in range(15) for x in range(10)]
    log('inicio'); tot=0; C=collections.Counter()
    with Pool(3) as p:
        for rr,n,c,v in p.imap_unordered(region,todo): 
            tot+=n; C.update(c); C['v']+=v; log(rr,n,c,v) if a else None
    log('bytes',tot,dict(C))
