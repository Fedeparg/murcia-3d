"""Etapa 1: red viaria -> aristas entre conectores con anchura, carriles, sentido, velocidad, nivel, rotondas, semáforos.
Etapa 2: limpieza y nivelado del terreno bajo las calles, y perfiles de puentes y túneles."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,shapely,pickle,json,re,math,collections,pyarrow.parquet as pq,time
from shapely import STRtree
from shapely.ops import substring
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from geo import *
T0=time.time(); log=lambda *a:print(f'[{time.time()-T0:5.1f}s]',*a,flush=True)
M=600
bld=pickle.load(open('data/raw/bld.pkl','rb')); bg=bld['g']
seg=pq.read_table('data/raw/segment.parquet').to_pylist(); con=pq.read_table('data/raw/connector.parquet',columns=['id','geometry']).to_pylist()
pr=lambda g:shapely.transform(g,lambda a:np.column_stack(fwd(a[:,0],a[:,1])))
cxy=dict(zip([c['id'] for c in con],shapely.get_coordinates(pr(shapely.from_wkb([c['geometry'] for c in con])))))
box=shapely.box(X0-M,Y0-M,X1+M,Y1+M)
# --- máscara urbana (densidad de edificios) en rejilla de 10 m
W=int((X1-X0+1000)/10);H=int((Y1-Y0+1000)/10)
import rasterio.features as rf; from rasterio.transform import Affine
def raster(shapes,res,dtype='uint8',fill=0,all_touched=False):
    w,h=int((X1-X0+1000)/res),int((Y1-Y0+1000)/res); return rf.rasterize(shapes,out_shape=(h,w),transform=Affine(res,0,X0-500,0,res,Y0-500),fill=fill,all_touched=all_touched,dtype=dtype)
bm=raster([(g,1) for g in bg if not g.is_empty],5); dens=ndi.uniform_filter(bm.astype(np.float32),25)
lu=pq.read_table('data/raw/land_use.parquet',columns=['class','geometry']).to_pylist(); rs=raster([(pr(shapely.from_wkb(x['geometry'])),1) for x in lu if x['class'] in('residential','retail','commercial','university','hospital')],5)
sm=ndi.gaussian_filter(dens,3); urban=(sm>0.17)|((rs>0)&(sm>.07)); np.save('data/raw/urban5.npy',urban); np.save('data/raw/bmask5.npy',bm.astype(bool)); log('urbano',urban.mean())
def at(gr,x,y,res=5): return gr[np.clip(((np.asarray(y)-Y0+500)/res).astype(int),0,gr.shape[0]-1),np.clip(((np.asarray(x)-X0+500)/res).astype(int),0,gr.shape[1]-1)]
# --- trocear segmentos
E=[]; nodes={}; npos=[]
def nid(cid,p):
    if cid not in nodes: nodes[cid]=len(npos); npos.append(p)
    return nodes[cid]
rank=dict(motorway=7,primary=6,secondary=5,tertiary=4,unclassified=2,residential=2,living_street=1,service=1,unknown=1,pedestrian=0,track=0,cycleway=0,footway=0,path=0,steps=0)
rail=[]
ARR=json.load(open('pipeline/arreglos_calles.json'))      # errores del callejero vistos en la ortofoto: el tramo de esa clase cuyo centro cae a menos de 3 m se quita o cambia de clase
def arregla(q,cls):
    p=q.interpolate(.5,normalized=True); return next((z['haz'] for z in ARR if z['cls']==cls and math.hypot(z['x']-p.x,z['y']-p.y)<3),cls)
for s in seg:
    g=pr(shapely.from_wkb(s['geometry']))
    if not g.intersects(box) or g.geom_type!='LineString': continue
    fl=[(f,r['between'] or [0,1]) for r in (s['road_flags'] or []) for f in r['values']]; lv=[(r['value'],r['between'] or [0,1]) for r in (s['level_rules'] or []) if r['value']]
    lv+=[(1,b) for f,b in fl if f=='is_bridge' and s['class'] not in('service','unknown') and (b[1]-b[0])*g.length>7 and not any(x<(b[0]+b[1])/2<y for _,(x,y) in lv)]      # puentes que en origen no traen nivel: cruzaban la autovía a ras de suelo
    nm=(s['names'] or {}).get('primary') or ''
    if s['subtype']=='rail': rail.append(dict(g=g,cls=s['class'],name=nm,lv=lv,flags=[(f,r['between'] or [0,1]) for r in (s['rail_flags'] or []) for f in r['values']])); continue
    if s['subtype']!='road' or any(f=='is_under_construction' for f,_ in fl): continue
    L=g.length
    if L<.5: continue
    one=0
    for r in s['access_restrictions'] or []:
        w=r['when'] or {}
        if r['access_type']=='denied' and w.get('heading') and not w.get('during'): one=1 if w['heading']=='backward' else -1
    sp=next((r['max_speed']['value'] for r in (s['speed_limits'] or []) if r['max_speed']),0)
    wd=next((r['value'] for r in (s['width_rules'] or [])),0)
    sf=next((r['value'] for r in (s['road_surface'] or [])),'')
    ref=next((r['ref'] for r in (s['routes'] or []) if r['ref']),'')
    dest=[l['value'] for d in (s['destinations'] or []) for l in (d['labels'] or [])]
    cs=sorted((c['at'],c['connector_id']) for c in s['connectors'])
    cuts=sorted(set([a for a,_ in cs]+[x for _,b in lv for x in b]))
    ids={a:i for a,i in cs}
    for a,b in zip(cuts,cuts[1:]):
        if (b-a)*L<.3: continue
        q=substring(g,a,b,normalized=True)
        if q.geom_type!='LineString': continue
        cl=arregla(q,s['class'])
        if cl=='quita': continue
        m=(a+b)/2; level=next((v for v,(x,y) in lv if x<=m<=y),0)
        c=np.asarray(q.coords); 
        if one==-1: c=c[::-1]
        ka=ids.get(a,f"{s['id']}@{a:.6f}"); kb=ids.get(b,f"{s['id']}@{b:.6f}")
        na,nb=nid(ka,cxy.get(ka,q.coords[0])),nid(kb,cxy.get(kb,q.coords[-1]))
        if one==-1: na,nb=nb,na
        E.append(dict(c=c,cls=cl,sub=s['subclass'] or '',name=nm,ref=ref,one=1 if one else 0,sp=sp,wd=wd,sf=sf,level=level,a=na,b=nb,dest=dest,link=any(f=='is_link' for f,_ in fl)))
log('aristas',len(E),'nodos',len(npos))
# extremos exactamente en el nodo
npos=np.array(npos,float)
# --- hueco entre fachadas
tr=STRtree(bg); P=[];Q=[];own=[]
for i,e in enumerate(E):
    l=shapely.LineString(e['c']); e['len']=l.length; n=max(1,int(l.length//9)); 
    for k in range(n):
        t=(k+.5)/n*l.length; p=l.interpolate(t); q=l.interpolate(min(l.length,t+.5)); p0=l.interpolate(max(0,t-.5)); dx,dy=q.x-p0.x,q.y-p0.y; d=math.hypot(dx,dy) or 1; P.append((p.x,p.y)); Q.append((-dy/d,dx/d)); own.append(i)
P=np.array(P);Q=np.array(Q);own=np.array(own); R=16.
def side(sg):
    ln=shapely.linestrings(np.stack([P,P+Q*R*sg],1)); qi,ti=tr.query(ln,predicate='intersects'); d=shapely.distance(shapely.points(P[qi]),shapely.intersection(ln[qi],bg[ti])); o=np.full(len(P),R); np.minimum.at(o,qi,d); return o
dl,dr=side(1),side(-1); log('rayos',len(P))
order=np.argsort(own,kind='stable'); st=np.searchsorted(own[order],np.arange(len(E)+1))
# --- en las zonas de chalés la fachada queda lejos de la calle: el ancho entre tapias se mide en la ortofoto (franja gris continua a cada lado del eje)
import pnoa
def tapias():
    n=len(P); d=np.arange(0,11,.5); m=np.zeros(n,bool); need=np.array([e['cls'] in('residential','unclassified','living_street','tertiary') for e in E])[own]&((dl+dr)>11.5); k=np.where(need)[0]; o=np.full((n,2),np.nan)
    for z,sg in((0,1),(1,-1)):
        q=P[k][:,None]+Q[k][:,None]*(d*sg)[None,:,None]; c=pnoa.sample(q[...,0].ravel(),q[...,1].ravel()).reshape(len(k),len(d),3); L=c.mean(-1); r=np.nanmedian(L[:,:4],1)
        ok=(r>84)&(np.abs(c[:,:4,0]-c[:,:4,1]).max(1)<12); bad=(L<r[:,None]*.70)|(np.abs(c[...,0]-c[...,1])>14)|(c[...,1]-c[...,2]>20); bad[:,:4]=False
        b2=bad&np.roll(bad,-1,1); f=np.where(b2.any(1),d[np.argmax(b2,1)],11.); f[~ok]=np.nan; o[k,z]=f
    return o
tap=tapias(); log('tapias medidas',np.isfinite(tap[:,0]).sum())
wide3=re.compile(r'Acceso (Sur|Norte)|Gran V.a Esc|Ronda (de Levante|Norte|Sur|Oeste)|Juan Carlos|Juan de Borb|Miguel Indur|Autov.a de Murcia',re.I)
rural=re.compile(r'^(Carril|Vereda|Senda|Camino|Cañada|Acequia|Brazal)',re.I)
for i,e in enumerate(E):
    k=order[st[i]:st[i+1]]; l,r=(np.percentile(dl[k],25),np.percentile(dr[k],25)) if len(k) else (R,R); e['dl'],e['dr']=float(l),float(r); av=l+r; tl_,tr_=tap[k,0] if len(k) else np.zeros(0),tap[k,1] if len(k) else np.zeros(0); tl_,tr_=tl_[np.isfinite(tl_)],tr_[np.isfinite(tr_)]; cha=0.
    if len(tl_)>=2 and len(tr_)>=2 or (len(tl_) and len(tr_) and len(k)<4): a_,b_=float(np.median(tl_)),float(np.median(tr_)); cha=float(np.clip(a_+b_,5.,16.)) if a_+b_<av-2.2 else 0.; l,r,av=(a_,b_,cha) if cha else (l,r,av)
    elif len(k) and av>13 and e['cls'] in('residential','living_street') and np.percentile(dl[k]+dr[k],80)-np.percentile(dl[k]+dr[k],20)>5: cha=9.4; l=r=4.7; av=cha   # calle de chalés tapada por el arbolado
    mid=e['c'][len(e['c'])//2]; u=bool(np.mean(at(urban,e['c'][:,0],e['c'][:,1]))>.5); e['urb']=u; c=e['cls']; one=e['one']; lf,lb,pk,sw,surf=1,0 if one else 1,0,0.,0
    lw=3.25
    if c=='motorway': 
        if e['link']: w=6.4; lw=3.6
        else: lf=3 if (wide3.search(e['name']) or 'A-30' in e['ref']) else 2; w=lf*3.5+3.4; lw=3.5
    elif c in('primary','secondary'):
        if e['link']: w=5.0; lw=3.6
        elif one: lf=3 if wide3.search(e['name']) and av>13 else (2 if (c=='primary' or av>11 or not u) and av>8.5 else 1); w=lf*3.25+(.7 if lf>1 else 1.2)
        elif u and av>19 and c=='primary': lf=lb=2; w=13.6
        else: w=7.2 if u else 8.6; lw=3.3
    elif c=='tertiary': w=(4.2 if one else 6.8); lw=3.2
    elif c in('residential','unclassified'):
        if rural.search(e['name']) and not u or (not u and c=='residential'): w=4.4 if not one else 3.8; lw=2.1 if not one else 3.2
        elif c=='unclassified': w=5.8 if not one else 4.; lw=2.8
        else: w=3.7 if one else 5.8; lw=3. if one else 2.8
    elif c=='living_street': w=min(max(av-1.6,3.2),5.5); surf=2; lf=1; lb=0 if one else 1; lw=2.6
    elif c=='service': w=5.6 if e['sub']=='parking_aisle' else 4.2 if one else 5.; lw=2.5
    elif c=='unknown': w=4.; lw=2.
    elif c=='pedestrian': w=min(max(av+.6,3.),9.); surf=2; lf=lb=0
    elif c=='track': w=3.2; surf=12; lf=lb=0
    elif c=='cycleway': w=2.4; surf=3; lf=lb=0
    else: w=2.0 if u else 1.6; surf=1 if u else 12; lf=lb=0
    if e['wd'] and 2<e['wd']<30: w=max(w,min(e['wd'],w*1.6))
    if u and c in('residential','tertiary','secondary','primary') and not e['link'] and av<32:
        free=av-w
        if free>7.4 and c!='primary': pk=3; w+=4.2
        elif free>5. and c!='primary': pk=1 if r>l else 2; w+=2.1
    if cha and u and surf==0 and c in('residential','unclassified','tertiary') and not one:   # calzada con una fila de coches y aceras estrechas pegadas a las tapias
        pk=1 if r>l else 2; w=float(np.clip(cha-2.7,4.8,8.4)); pk=0 if w<6.6 else (3 if w>8.3 else pk)
    if u and av<30: w=min(w,max(2.7,av-1.2)) if surf==0 else w
    if u and rank[c]>=1 and c not in('motorway','unknown') and surf==0:
        sw=float(np.clip(max(l,r)-w/2+.4,1.,4.6)) if av<30 else 2.6
        if c=='service': sw=min(sw,1.4)
        if cha: sw=float(np.clip((av-w)/2,1.,2.2))
    e.update(w=float(w),lf=lf,lb=lb,pk=pk,sw=sw,surf=surf,lw=lw,rank=rank[c])
    if not e['sp']: e['sp']=dict(motorway=60 if e['link'] else 100,primary=50 if u else 70,secondary=50 if u else 60,tertiary=40 if u else 50,residential=30 if u else 40,unclassified=40,living_street=20).get(c,20)
log('anchuras',{c:round(np.mean([e['w'] for e in E if e['cls']==c]),1) for c in rank}); log('aparcamiento',collections.Counter(e['pk'] for e in E if e['cls']=='residential'))
# --- rotondas: ciclos dirigidos cortos girando a izquierdas
out=collections.defaultdict(list)
for i,e in enumerate(E):
    if e['rank']>0 and e['level']==0: out[e['a']].append(i)
hd=lambda c,k:math.atan2(c[k+1][1]-c[k][1],c[k+1][0]-c[k][0]); wr=lambda a:(a+math.pi)%(2*math.pi)-math.pi
def turning(c): return sum(wr(hd(c,k+1)-hd(c,k)) for k in range(len(c)-2))
rb=set()
# OSM no marca el sentido en las rotondas (va implícito): se recorren en el sentido de digitalización
for i,e in enumerate(E):
    if e['rank']==0 or i in rb or e['len']>330 or e['level']: continue
    path=[i]; L=e['len']; tu=turning(e['c']); n=e['b']; ok=False; h=hd(e['c'],len(e['c'])-2); key=(e['name'],e['cls'])
    for _ in range(40):
        if n==e['a']: tu+=wr(hd(e['c'],0)-h); ok=True; break
        best=None
        for j in out[n]:
            t=wr(hd(E[j]['c'],0)-h); sc=((E[j]['name'],E[j]['cls'])==key)*10+t
            if j not in path and abs(t)<1.6 and (best is None or sc>best[0]): best=(sc,j,t)
        if not best: break
        _,j,t=best; tu+=t+turning(E[j]['c']); L+=E[j]['len']; path.append(j); n=E[j]['b']; h=hd(E[j]['c'],len(E[j]['c'])-2)
        if L>650: break
    if ok and 22<L<650 and abs(tu-2*math.pi)<.6:
        A=shapely.Polygon(np.vstack([E[j]['c'] for j in path])); 
        if A.is_valid and 4*math.pi*A.area/L**2>.865: rb.update(path)
for i in rb: 
    e=E[i]; e['rb']=1; e['pk']=0; e['one']=1; e['lb']=0; e['lf']=2 if e['rank']>=4 and e['w']<20 else 1; e['w']=8.4 if e['lf']==2 else 6.; e['lw']=3.7 if e['lf']==2 else 4.; e['sw']=min(e['sw'],2.2)
log('aristas de rotonda',len(rb))
# --- semáforos y pasos
inf=pq.read_table('data/raw/infrastructure.parquet').to_pylist()
def pts(k): return np.array([shapely.get_coordinates(pr(shapely.from_wkb(x['geometry'])))[0] for x in inf if x['class']==k])
sig=pts('traffic_signals'); cro=pts('crossing'); giv=pts('give_way'); stp=pts('stop')
drv=[i for i,e in enumerate(E) if e['rank']>0]; ls=np.array([shapely.LineString(E[i]['c']) for i in drv]); td=STRtree(ls)
def nearest(p,r=12):
    if not len(p): return []
    a,b=td.query_nearest(shapely.points(p),max_distance=r); d={}
    for x,y in zip(a,b): 
        if x not in d or E[drv[y]]['rank']>E[drv[d[x]]]['rank']: d[x]=y
    return [(x,drv[y]) for x,y in d.items()]
for x,i in nearest(sig,10):
    e=E[i]; t=shapely.LineString(e['c']).project(shapely.Point(sig[x]))
    if e['one'] or e['len']-t<t: e['sigb']=1; e['sigbt']=min(e.get('sigbt',1e9),e['len']-t)
    if not e['one'] and t<e['len']-t: e['siga']=1
nd=collections.defaultdict(list)
for i in drv: nd[E[i]['a']].append((i,0)); nd[E[i]['b']].append((i,1))
# si un cruce tiene un semáforo en el nodo, todas sus entradas lo tienen
sn=cKDTree(npos).query(sig,distance_upper_bound=6)[1] if len(sig) else []
for n in set(int(v) for v in sn if v<len(npos)):
    if len(nd[n])>=3:
        for i,end in nd[n]:
            if end==1: E[i]['sigb']=1
            elif not E[i]['one']: E[i]['siga']=1
for k,p in(('stop',stp),('giv',giv)):
    for x,i in nearest(p,8): E[i][k]=1
X=[]
for x,i in nearest(cro,8):
    l=shapely.LineString(E[i]['c']); t=l.project(shapely.Point(cro[x])); p=l.interpolate(t); q=l.interpolate(min(l.length,t+1)); p0=l.interpolate(max(0,t-1)); 
    if E[i]['level']==0: X.append((p.x,p.y,math.atan2(q.y-p0.y,q.x-p0.x),E[i]['w'],i,t))
log('semáforos',sum(1 for e in E if e.get('sigb') or e.get('siga')),'pasos de peatones',len(X))
# ================= NIVELES
# El relieve, las rasantes y las estructuras salen de 11, 12 y 12b; aquí sólo se decide qué «túneles» son pasadizos cortos bajo un edificio, a nivel de calle
h=ndi.gaussian_filter(np.load('data/raw/dtm5.npy').astype(np.float64),1); smp=lambda x,y:ndi.map_coordinates(h,[(y-Y0+500)/5,(x-X0+500)/5],order=1,mode='nearest'); f=np.linspace(0,1,7)
for e in E:
    if e['level']<0 and e['len']<45:
        z=smp(*shapely.get_coordinates(shapely.line_interpolate_point(shapely.LineString(e['c']),f,normalized=True)).T)
        if (z-(z[0]*(1-f)+z[-1]*f)).max()<1.3: e['level']=0
log('puentes',sum(e['level']>0 for e in E),'túneles',sum(e['level']<0 for e in E))
import centra,anchos,avenidas; rd=centra.centra(dict(E=E,npos=npos,rail=rail,cross=X,sig=sig),log); pickle.dump(rd,open('data/raw/roads10a.pkl','wb')); rd=anchos.aplica(rd,log); pickle.dump(rd,open('data/raw/roads10b.pkl','wb')); pickle.dump(avenidas.aplica(rd,log),open('data/raw/roads10.pkl','wb')); log('listo')      # 12_clearance.py le pone las cotas y escribe roads.pkl
