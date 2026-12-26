"""Rasantes. Todas las calles, puentes y túneles se calculan juntos en un sistema de mínimos cuadrados: el perfil sigue al relieve, pero es suave, no pasa
de la pendiente de su clase, casa en cruces y calzadas pegadas, y deja gálibo donde una vía pasa sobre otra. Luego el terreno de 2,5 m se ajusta a esas
rasantes (calzada llana de lado a lado, talud fuera). Entra base25.npy (11) y roads.pkl (10); salen ground25.npy, ground5.npy y za/zb/hump en roads.pkl."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,pickle,shapely,collections,time,os
import scipy.sparse as sp; from scipy.sparse.linalg import splu,lsqr; from scipy.spatial import cKDTree
from geo import *; from suelo import P,NX,NY,DIR,cota
T0=time.time(); log=lambda *a:print(f'[{time.time()-T0:5.1f}s]',*a,flush=True)
B=np.load(DIR+'base25.npy'); fijo=np.load(DIR+'fijo25.npy'); rd=pickle.load(open(sys.argv[1] if len(sys.argv)>1 else 'data/raw/roads10.pkl','rb')); E=rd['E']; npos=rd['npos']; N=len(npos)
# ---------- el MDT lleva muchos tableros de puente como si fueran presas: bajo cada tablero se tiende el terreno entre lo que hay a los lados
import rasterio.features as rf; from rasterio.transform import Affine
def mascara(gs): return rf.rasterize([(g,1) for g in gs],out_shape=(NY,NX),transform=Affine(P,0,X0-500-P/2,0,P,Y0-500-P/2),all_touched=True,dtype='uint8').astype(bool)
def tiende(h,m):
    'interpolación armónica dentro de la máscara; nunca sube el terreno'
    m=m.copy(); m[[0,-1]]=False; m[:,[0,-1]]=False; j,i=np.where(m); n=len(j); num=np.full(h.shape,-1); num[j,i]=np.arange(n); A=[sp.identity(n)*4.]; b=np.zeros(n)
    for a,c in((0,1),(0,-1),(1,0),(-1,0)): q=num[j+a,i+c]; d=q>=0; A.append(sp.csr_matrix((-np.ones(d.sum()),(np.where(d)[0],q[d])),shape=(n,n))); b[~d]+=h[j[~d]+a,i[~d]+c]
    h[j,i]=np.minimum(h[j,i],splu(sum(A).tocsc()).solve(b)); return h
# ---------- tableros cortos: en OSM el puente a veces acaba encima de la calle de abajo (cruces oblicuos). El estribo se corre hasta librarla
from shapely.ops import substring
def alarga():
    g=np.array([shapely.LineString(e['c']) for e in E]); inc=collections.defaultdict(list); n=0
    for i,e in enumerate(E): inc[e['a']].append(i); inc[e['b']].append(i)
    baj=[i for i,e in enumerate(E) if e['level']==0 and e['cls']!='steps']; T=shapely.STRtree(g[baj])
    for i,e in enumerate(E):
        if e['level']<=0: continue
        for ex in('a','b'):
            nd=e[ex]; o=[j for j in inc[nd] if j!=i]
            if len(o)!=1 or E[o[0]]['level']!=0: continue
            j=o[0]; f=E[j]; cr=[baj[q] for q in T.query(g[i],predicate='crosses')]; cr={c for q in cr for m in(E[q]['a'],E[q]['b']) for c in inc[m] if E[c]['level']==0 and c!=j and not {E[c]['a'],E[c]['b']}&{f['a'],f['b']}}
            if not cr: continue
            z=shapely.union_all([g[c].buffer(E[c]['w']/2+min(E[c]['sw'],2.)+1.5+(e['w']/2 if E[c]['rank']>0 else .5)) for c in cr]); l=g[j] if f['a']==nd else shapely.reverse(g[j]); L=l.length
            if not z.contains(shapely.Point(l.coords[0])): continue
            t=np.arange(0,min(L,60),.5); d=~shapely.contains(z,shapely.line_interpolate_point(l,t)); s=float(t[np.argmax(d)]) if d.any() else L
            if s<1: continue
            n+=1; k=g[i] if e[ex]==e['b'] else shapely.reverse(g[i])
            if s>L-3: f['level']=e['level']; continue
            a,b=substring(l,0,s),substring(l,s,L); c=np.vstack([np.asarray(k.coords),np.asarray(a.coords)[1:]]); e['c']=c if ex=='b' else c[::-1]; c=np.asarray(b.coords); f['c']=c if f['a']==nd else c[::-1]; npos[nd]=c[0]
            for q in(i,j): g[q]=shapely.LineString(E[q]['c']); E[q]['len']=g[q].length
    return n
def pasitos():
    "pasarelas de menos de 30 m sobre una acequia tapada o un bordillo, sin nada debajo: en el juego eran un tablero con pretil a ras de calle, y el pretil cerraba el final de la calle de al lado"
    g=np.array([shapely.LineString(e['c']) for e in E]); T=shapely.STRtree(g); n=0
    for i,e in enumerate(E):
        if e['level']<=0 or e['cls'] not in('footway','path','cycleway','pedestrian','steps') or g[i].length>30: continue
        if any(E[j]['level']<=0 and not {E[j]['a'],E[j]['b']}&{e['a'],e['b']} for j in T.query(g[i],predicate='crosses')): continue
        xy=shapely.get_coordinates(shapely.line_interpolate_point(g[i],np.linspace(0,1,31),normalized=True)); z=cota(xy[:,0],xy[:,1],B); f=np.linspace(0,1,31)
        if (z[0]*(1-f)+z[-1]*f-z).max()<.35: e['level']=0; n+=1
    return n
print('pasarelas sin nada debajo, a tierra',pasitos())
for x_,y_ in((697,-5900),):                                  # «túneles» de OSM que son sólo una pérgola o un voladizo sobre el camino: a ras
    for e in E:
        if e['level']<0 and shapely.LineString(e['c']).distance(shapely.Point(x_,y_))<4: e['level']=0; print('a ras',e['cls'],x_,y_)
for _ in range(3): print('estribos corridos',alarga())
def parte(i,cs,lv):
    "corta la arista i en las distancias cs; lv = nivel de cada trozo. El primero conserva el índice; los demás van al final"
    global npos
    e=E[i]; l=shapely.LineString(e['c']); L=l.length; T=[0.,*cs,L]; nn=[e['a']]+[len(npos)+q for q in range(len(cs))]+[e['b']]; npos=np.vstack([npos]+[np.asarray(l.interpolate(c).coords) for c in cs]); ids=[]; e0=dict(e)
    for q in range(len(lv)):
        d=dict(e0,c=np.asarray(substring(l,T[q],T[q+1]).coords),a=nn[q],b=nn[q+1],level=lv[q],len=T[q+1]-T[q])
        if q<len(lv)-1: [d.pop(k,0) for k in('sigb','sigbt','stop','giv')]
        if q: d.pop('siga',0)
        if q: ids.append(len(E)); E.append(d)
        else: ids.append(i); E[i]=d
    rd['cross']=[(*x[:4],ids[q:=min(int(np.searchsorted(cs,x[5])),len(ids)-1)],x[5]-T[q]) if x[4]==i else x for x in rd['cross']]; return ids
def trincheras(sg=-1):
    "rampas de los pasos inferiores: donde van hundidas junto a otra calle se tratan como túnel abierto (muros de contención y hueco), que una malla de 2,5 m no puede con ese escalón. Con sg=1, lo mismo hacia arriba: accesos de puente pegados a una calle más baja"
    g=np.array([shapely.LineString(e['c']) for e in E]); T=shapely.STRtree(g); inc=collections.defaultdict(list); n=0; tn=[i for i,e in enumerate(E) if e['level']*sg>0 and e['rank']>0]
    for i,e in enumerate(E): inc[e['a']].append(i); inc[e['b']].append(i)
    for i in tn:
        for nd in(E[i]['a'],E[i]['b']):
            o=[j for j in inc[nd] if j!=i and E[j]['level']==0 and E[j]['rank']>0]
            if len(o)!=1: continue
            j=o[0]; f=E[j]; l=g[j] if f['a']==nd else shapely.reverse(g[j]); L=l.length; t=np.arange(0,min(L,140),2.); p=shapely.line_interpolate_point(l,t); xy=shapely.get_coordinates(p); z=cota(xy[:,0],xy[:,1],B); hondo=np.zeros(len(t)); pisa=np.zeros(len(t),bool)
            for q in T.query(l.buffer(f['w']/2+16)):
                h=E[q]
                if q==j or h['level']!=0 or h['cls']=='steps' or {h['a'],h['b']}&{f['a'],f['b'],E[i]['a'],E[i]['b']}: continue
                d=shapely.distance(g[q],p); pisa|=d<f['w']/2+h['w']/2-.2; k=d<f['w']/2+h['w']/2+min(h['sw'],2.)+(3.5 if sg<0 else 2.5)
                if k.any(): a=shapely.get_coordinates(shapely.line_interpolate_point(g[q],shapely.line_locate_point(g[q],p))); hondo=np.maximum(hondo,np.where(k,(z-cota(a[:,0],a[:,1],B))*sg,0))
            v=(hondo>(.7 if sg<0 else 1.1))&~(pisa&((sg>0)|(hondo<1.6)))      # si las calzadas se solapan ya están confluyendo: a ras
            if not v.any() or t[np.argmax(v)]>16: continue
            m=np.argmax(v); fin=np.where(~v[m:])[0]; s=float(t[m+fin[0]]) if len(fin) else L; n+=1
            q=max(1,round(s/40)); cs=[s*u/q for u in range(1,q+(s<L-6))]; lv=[sg]*q+[0]*(s<L-6)      # a trozos: el perfil de cada estructura es una sola parábola
            if f['a']!=nd: cs=[L-c for c in cs[::-1]]; lv=lv[::-1]
            for c,v in zip(parte(j,cs,lv) if cs else [j],lv if cs else [sg]):
                E[c]['level']=v
                if v<0: E[c]['zanja']=1
                else: E[c].pop('zanja',0)
    return n
def despega(sg=1):
    """ramales de puente: mientras el ramal va pegado a la calzada de la que sale (o a la que llega) comparte su cota. a) un ramal que en OSM es puente desde el
    mismo nudo va a ras hasta que las dos plataformas se separan; b) uno a ras que llega a un tablero es tablero desde que las plataformas se tocan. sg=-1: lo mismo con las bocas de los túneles"""
    n=[0,0]
    for modo in(0,1):
        g=np.array([shapely.LineString(e['c']) for e in E]); inc=collections.defaultdict(list)
        for i,e in enumerate(E):
            if e['rank']>0: inc[e['a']].append(i); inc[e['b']].append(i)
        def desde(i,nd,m=340.):      # línea que sale del nudo; si se acaba, sigue por la vía que mejor la continúa
            c=np.asarray(g[i].coords); c=c if E[i]['a']==nd else c[::-1]; o=E[i]['b'] if E[i]['a']==nd else E[i]['a']; us={i}
            while np.hypot(*np.diff(c,axis=0).T).sum()<m:
                u=c[-1]-c[max(-len(c),-3)]; u=u/max(np.hypot(*u),1e-6); b=(.9,None)
                for j in inc[o]:
                    if j in us or (E[j]['level']*sg>0)!=(E[i]['level']*sg>0): continue
                    d=np.asarray(g[j].coords); d=d if E[j]['a']==o else d[::-1]; v=d[min(2,len(d)-1)]-d[0]; k=u@v/max(np.hypot(*v),1e-6)
                    if k>b[0]: b=(k,(j,d))
                if b[1] is None: break
                j,d=b[1]; us.add(j); c=np.vstack([c,d[1:]]); o=E[j]['b'] if E[j]['a']==o else E[j]['a']
            return shapely.LineString(c)
        def lado(j,nd,q,l):      # semiplataforma de j por el lado en el que está el punto q
            e=E[j]
            if not e.get('hi'): return e['w']/2
            s_=l.project(q); a,b=l.interpolate(max(0,s_-1)),l.interpolate(s_+1); iz=(b.x-a.x)*(q.y-a.y)-(b.y-a.y)*(q.x-a.x)>0; return e['hi'] if iz==(e['a']==nd) else e['hd']
        for i in range(len(E)):
            e=E[i]
            if e['rank']<=0 or (e['level']*sg>0)!=(modo==0) or e['level']*sg<0: continue
            for nd in(e['a'],e['b']):
                e=E[i]
                if nd not in(e['a'],e['b']) or (e['level']*sg>0)!=(modo==0): continue
                if modo==1 and ('gr' in e or not any(E[j]['level']*sg>0 for j in inc[nd] if j!=i)): continue
                l=desde(i,nd); L=shapely.LineString(e['c']).length; p=l.interpolate(min(15,l.length)); o=np.array(l.coords[0]); u=np.array([p.x,p.y])-o; u/=max(np.hypot(*u),1e-6); t=np.arange(1.,min(L,320.),2.); q=[l.interpolate(x) for x in t]; s_=0
                cand=[(j,nd) for j in inc[nd] if j!=i and (E[j]['level']*sg>0)==(modo==1) and E[j]['level']*sg>=0]
                if modo==1: cand+=[(j,m) for k in inc[nd] if k!=i and E[k]['level']*sg>0 for m in(E[k]['a'],E[k]['b']) if m!=nd for j in inc[m] if j not in(i,k) and E[j]['level']*sg>0]      # el tablero en el que desemboca, un nudo más allá
                if modo==0: cand+=[E[k]['gr'] for k in inc[nd] if k!=i and 'gr' in E[k]]        # el trozo anterior ya va a ras pegado a esa calzada: se sigue midiendo contra ella
                quien=None
                for j,m in cand:
                    for h in ([desde(j,m)] if m==nd else [desde(j,m),]):
                        v=h.interpolate(min(15,h.length)); v=np.array([v.x,v.y])-np.array(h.coords[0]); v/=max(np.hypot(*v),1e-6)
                        if u@v<.8: continue
                        k=np.array([h.distance(x)<e['w']/2+lado(j,m,x,h)+.6 and h.project(x)<h.length-1 for x in q]); a=int(np.argmin(k)) if not k.all() else len(k); a=len(k) if k.all() else a
                        if a and float(t[a-1])>s_: s_=float(t[a-1]); quien=(j,m)
                if s_<6: continue
                n[modo]+=1; print('  despega' if modo==0 else '  sube',e['cls'],e['name'],np.round(npos[nd]).astype(int).tolist(),'%.0f de %.0f m'%(s_,L)) if sg<0 else None
                if s_>L-8:
                    E[i]['level']=modo*sg
                    if modo==0 and sg<0: E[i]['gr']=quien
                else: parte(i,[s_] if e['a']==nd else [L-s_],[modo*sg,(1-modo)*sg] if e['a']==nd else [(1-modo)*sg,modo*sg])
                g=np.append(g,[None]*(len(E)-len(g))); 
                for k in(i,len(E)-1): g[k]=shapely.LineString(E[k]['c'])
                inc=collections.defaultdict(list)
                for k,x in enumerate(E):
                    if x['rank']>0: inc[x['a']].append(k); inc[x['b']].append(k)
                break
    return n
def bocas():
    "ramales que se hunden junto a la calzada de la que salen (Ronda Norte en (-282,770)): a ras, trozo a trozo, hasta que hay sitio para el muro"
    n=0
    for _ in range(6):
        k=sum(despega(-1)); n+=k
        if not k: break
    return n
def terraplen():
    """«puentes» de OSM que en gran parte van por tierra (el ramal de la A-30 en (-600,700) figura como un puente de 505 m): desde cada extremo, la calzada va a ras hasta 12 m antes
    del primer cruce o hasta donde el terreno cae de golpe, si ese trozo pasa de 40 m"""
    g=np.array([shapely.LineString(e['c']) for e in E]); T=shapely.STRtree(g); n=0
    try: ag=pickle.load(open('data/raw/agua.pkl','rb'))['agua']
    except FileNotFoundError: ag=None
    for i in range(len(E)):
        e=E[i]
        if e['level']<=0 or not e['link'] or e['len']<90: continue                     # sólo ramales: en las calzadas principales hay que mirar la gemela
        l=g[i]; L=l.length; t=np.arange(0,L,2.); xy=shapely.get_coordinates(shapely.line_interpolate_point(l,t)); z=cota(xy[:,0],xy[:,1],B); no=np.zeros(len(t),bool); d=np.abs(z[4:]-z[:-4])/8; no[2:-2]|=d>.16
        for j in T.query(l,predicate='crosses'):
            if j==i or E[j]['level']>=e['level'] or {E[j]['a'],E[j]['b']}&{e['a'],e['b']}: continue
            for q in shapely.get_parts(l.intersection(g[j])):
                s_=l.project(q); no|=np.abs(t-s_)<12+E[j]['w']/2+e['w']/2
        if ag is not None and l.intersects(ag): no|=shapely.distance(shapely.points(xy),ag)<8
        if not no.any(): e['level']=0; n+=1; print('  a tierra',e['cls'],e['name'],np.round(xy[len(xy)//2]).astype(int).tolist(),'%.0f m entero'%L); continue
        k=np.where(no)[0]; a,b=float(t[k[0]]),float(t[k[-1]]); cs=[c for c in((a if a>40 else 0),(b if L-b>40 else 0)) if c]
        if not cs: continue
        lv=([0] if a>40 else [])+[e['level']]+([0] if L-b>40 else []); n+=1; print('  a tierra',e['cls'],e['name'],np.round(xy[len(xy)//2]).astype(int).tolist(),'%.0f+%.0f de %.0f m'%(a if a>40 else 0,L-b if L-b>40 else 0,L)); parte(i,cs,lv)
    return n
def trocea():
    "tableros largos de calzada, a trozos de unos 45 m: cada estructura es una sola parábola y una de 500 m no puede seguir ni a la calzada de al lado ni al terreno"
    n=0
    for i in range(len(E)):
        e=E[i]
        if e['level']<=0 or e['rank']<=0 or e['len']<75: continue
        q=round(e['len']/45); parte(i,[e['len']*u/q for u in range(1,q)],[e['level']]*q); n+=1
    return n
def pasos_agua():
    "caminos y calles que en OSM cruzan el río a ras: se les pone puente"
    try: ag=pickle.load(open('data/raw/agua.pkl','rb'))['agua']
    except FileNotFoundError: return 0
    n=0
    for i in range(len(E)):
        e=E[i]
        if e['level'] or e['cls']=='steps': continue
        l=shapely.LineString(e['c']); 
        if not l.intersects(ag): continue
        x=[q for q in shapely.get_parts(l.intersection(ag)) if q.length>1]
        if not x: continue
        t=[l.project(shapely.Point(p)) for q in x for p in(q.coords[0],q.coords[-1])]; a,b=max(0,min(t)-3),min(l.length,max(t)+3); L=l.length; n+=1; cs=[c for c in(a,b) if 5<c<L-5]
        parte(i,cs,[int(a<=(u+v)/2<=b) for u,v in zip([0,*cs],[*cs,L])]) if cs else e.update(level=1)
    return n
print('puentes sobre el río',pasos_agua(),'· trincheras',trincheras(),trincheras(),'· accesos con muro',trincheras(1),trincheras(1),'· puentes que van por tierra',terraplen(),'· ramales a ras / con tablero',despega(),bocas(),'· tableros a trozos',trocea())
# pasadas siguientes (el guion se relanza hasta tres veces): rampas de túnel que, ya resueltas, siguen hundidas junto a otra calle
PAS=int(os.environ.get('ZANJAS','0')); ZJ=pickle.load(open(DIR+'zanjas.pkl','rb')) if PAS else []
if PAS:
    for j,desde_a,s_ in ZJ:
        f=E[j]; L=shapely.LineString(f['c']).length
        if isinstance(s_,tuple):      # calle que va más de un metro por debajo de otra pegada, a media cuadra: caja con muros, a la cota de su relieve
            a,b=s_; a=0. if a<6 else a; b=L if b>L-6 else b; q=max(1,round((b-a)/40)); cs=[a+(b-a)*u/q for u in range(q+1)]; cs=[c for c in cs if 0<c<L]; lv=[0]*(a>0)+[-1]*q+[0]*(b<L); ids=parte(j,cs,lv) if cs else [j]
            if not cs: f['level']=-1
            for c,v in zip(ids,lv if cs else [-1]):
                if v<0: E[c]['muro']=1
            continue
        if s_>L-6: f['level']=-1; f['zanja']=1
        else: E[(ids:=parte(j,[s_] if desde_a else [L-s_],[-1,0] if desde_a else [0,-1]))[0 if desde_a else 1]]['zanja']=1; E[ids[1 if desde_a else 0]].pop('zanja',0)
    print('bocas a ras',bocas())
N=len(npos)
m=mascara([shapely.LineString(e['c']).buffer(e['w']/2+4.5,cap_style='flat') for e in E if e['level']>0 and e['len']>5]); b0=B.copy(); B=tiende(B,m); print('presas bajo puentes: nudos rebajados >1 m',(b0-B>1).sum(),'máx %.1f'%(b0-B).max())
# pasarelas más anchas de lo que dice OSM (medidas en la ortofoto; las mismas de structures.js): el rellano de cada extremo, tan ancho como el tablero
ANCHAS={'Puente Nuevo':8.6,'Pasarela del Malecón':4.6,'Puente de Vistabella':5.8}; ptes={n for e in E if e['level']>0 and e['name'] in ANCHAS for n in(e['a'],e['b'])}
for e in E:
    if e['name'] in ANCHAS and (e['level']>0 or (e['level']==0 and e['len']<9 and {e['a'],e['b']}&ptes)): e['w']=ANCHAS[e['name']]
CL=['motorway','primary','secondary','tertiary','unclassified','residential','living_street','service','unknown','pedestrian','track','cycleway','footway','path','steps','tram']
PEN=[.055,.07,.075,.09,.12,.15,.15,.16,.16,.13,.22,.10,.22,.28,.9,.06]      # pendiente máxima
ELE=[34,24,20,17,14,13,11,9,9,9,8,10,6,5,3,26]                               # longitud de suavizado (m)
IMP=[8,6,5,4,3,2.5,2,1.5,1.5,1.2,.8,1.2,.5,.4,.2,6]                          # quién manda donde se solapan
# ---------- muestras cada ~3 m: calzadas a ras (una incógnita cada una) y estructuras (cota en a, cota en b y abombamiento)
def alza(up,peat,t):
    if not(up and peat): return 4*t*(1-t)
    s=np.clip(np.minimum(t,1-t)/.27,0,1); return s*s*(3-2*s)
R=[dict(c=e['c'],k=CL.index(e['cls']),w=e['w'],sw=e['sw'],lv=int(np.sign(e['level'])),a=e['a'],b=e['b'],i=i) for i,e in enumerate(E) if e['cls'] in CL]
for r in rd['rail']:      # el tranvía también quiere su plataforma llana
    if r['cls']!='tram': continue
    L=r['g'].length; q=[0.,1.]+[v for _,b in r['lv'] for v in b]
    from shapely.ops import substring
    for a,b in zip(sorted(set(q)),sorted(set(q))[1:]):
        if any(x<=(a+b)/2<=y for _,(x,y) in r['lv']) or (b-a)*L<6: continue
        R.append(dict(c=np.asarray(substring(r['g'],a,b,normalized=True).coords),k=15,w=3.4,sw=0.,lv=0,a=-1,b=-1,i=-1))
ZN=np.array([r['i']>=0 and bool(E[r['i']].get('zanja')) for r in R]); MU=np.array([r['i']>=0 and bool(E[r['i']].get('muro')) for r in R]); SX=[];SE=[];SS=[];SV=[];SC=[];off=[0];nv=N; H={}
for q,r in enumerate(R):
    l=shapely.LineString(r['c']); L=l.length; r['L']=L; n=max(1,int(round(L/(3 if r['k']<9 or r['k']==15 else 4)))); t=np.linspace(0,1,n+1); SX.append(shapely.get_coordinates(shapely.line_interpolate_point(l,t*L))); SE.append(np.full(n+1,q)); SS.append(t*L); v=np.zeros((n+1,3),int); c=np.zeros((n+1,3))
    if r['a']<0: r['a'],r['b']=nv,nv+1; nv+=2
    if r['lv']==0: v[1:-1,0]=nv+np.arange(n-1); nv+=n-1; v[0,0]=r['a']; v[-1,0]=r['b']; c[:,0]=1
    else: v[:]=[r['a'],r['b'],nv]; H[q]=nv; nv+=1; c[:]=np.column_stack([1-t,t,alza(r['lv']>0,r['k']>8,t)])
    SV.append(v);SC.append(c); off.append(off[-1]+n+1)
X=np.vstack(SX);SE=np.concatenate(SE);SS=np.concatenate(SS);SV=np.vstack(SV);SC=np.vstack(SC);off=np.array(off);S=len(X); M=sp.csr_matrix((SC.ravel(),(np.repeat(np.arange(S),3),SV.ravel())),shape=(S,nv))
A_=lambda f:np.array([f(r) for r in R]); K=A_(lambda r:r['k']);WD=A_(lambda r:r['w']);LV=A_(lambda r:r['lv']);LEN=A_(lambda r:r['L']);ND=np.diff(off)-1; DS=LEN/ND; k_=K[SE];ds=DS[SE];w_=WD[SE];lv=LV[SE]; pen=np.array(PEN)[k_]; ele=np.array(ELE)[k_]
sw_=A_(lambda r:min(r['sw'],2.5))[SE]; last=off[1:]-1; ini=np.zeros(S,bool); ini[off[:-1]]=True; fin=np.zeros(S,bool); fin[last]=True
D=np.empty_like(X); D[1:-1]=X[2:]-X[:-2]; D[ini]=X[off[:-1]+1]-X[off[:-1]]; D[last]=X[last]-X[last-1]; D/=np.maximum(np.hypot(*D.T),1e-6)[:,None]; log('tramos',len(R),'muestras',S,'incógnitas',nv,'estructuras',len(H))
# ---------- ecuaciones; cada fila es una combinación de muestras
rows=[]
def eq(I,C,b,w): rows.append((np.asarray(I),np.asarray(C,float),np.broadcast_to(np.asarray(b,float),len(I)).copy(),np.broadcast_to(np.asarray(w,float),len(I)).copy()))
def monta(rs):
    I=[];J=[];V=[];Q=[];n=0
    for i,c,b,w in rs:
        m=i.shape[0]; I.append(np.repeat(np.arange(n,n+m),i.shape[1]));J.append(i.ravel());V.append((c*w[:,None]).ravel());Q.append(b*w);n+=m
    return sp.csr_matrix((np.concatenate(V),(np.concatenate(I),np.concatenate(J))),shape=(n,S))@M,np.concatenate(Q)
# 1) el relieve: media a lo ancho de la calzada
nx=np.column_stack([-D[:,1],D[:,0]]); z0=np.zeros(S)
_hh=np.array([(E[r['i']].get('hi') or 0,E[r['i']].get('hd') or 0) if r['i']>=0 else (0,0) for r in R],float); des_=((_hh[:,0]-_hh[:,1])/2)[SE]; anp_=np.maximum(w_,_hh.sum(1)[SE])      # autovías medidas: la plataforma no va centrada en los carriles (arcén y carril de salida a la derecha)
for o,p in((-.4,.25),(0,.5),(.4,.25)): q=X+nx*(des_+anp_*o)[:,None]; z0+=p*cota(q[:,0],q[:,1],B)
inc_=collections.defaultdict(list)
for q,r in enumerate(R): inc_[r['a']].append(q); inc_[r['b']].append(q)
gr=np.where(lv==0)[0]; est=np.where(lv!=0)[0]; wd=np.sqrt(ds[gr])*np.where(k_[gr]>=12,1.4,1.)
arr=np.where(lv>0)[0]; tA=cKDTree(X[arr]) ; dd,ii=tA.query(X[gr],distance_upper_bound=40); bajo=dd<np.where(np.isfinite(dd),w_[arr[np.minimum(ii,len(arr)-1)]]/2,0)+9; cont=np.zeros(len(R),bool); cont[[c for q in np.where(LV>0)[0] for n in(R[q]['a'],R[q]['b']) for c in inc_[n]]]=True; cont=cont[SE[gr]]; wd[bajo&cont]*=.12; wd[~bajo&cont&(dd<38)&(k_[gr]<9)]*=.5; wd[bajo&~cont]*=1.3; e_=np.where(LV<0)[0]; tT=cKDTree(X[np.isin(SE,e_)]); d2=tT.query(X[gr],distance_upper_bound=25)[0]; ct=np.zeros(len(R),bool); ct[[c for q in e_ for n in(R[q]['a'],R[q]['b']) for c in inc_[n]]]=True; ct=ct[SE[gr]]; wd[(d2<w_[gr]/2+12)&~ct]*=4; wd[(d2<25)&ct]*=.4      # la calle de abajo se queda donde está: sube el puente     # debajo y al pie de un puente el relieve no es de fiar
# pendiente admisible: la de su clase o, en las cuestas de verdad, la del terreno (hasta un tope)
TOPE=np.array([.065,.09,.11,.15,.18,.2,.2,.2,.2,.2,.45,.16,.5,.6,1.5,.07])[k_]; zl=z0.copy(); 
from scipy.ndimage import gaussian_filter1d as gf
for q in range(len(R)): a,b=off[q],off[q+1]; zl[a:b]=gf(z0[a:b],min(6.,(b-a)/3),mode='nearest')
pte=np.zeros(S); pte[1:-1]=np.abs(zl[2:]-zl[:-2]); pte[ini]=0; pte[ini]=np.abs(zl[off[:-1]+1]-zl[off[:-1]])*2; pte[last]=np.abs(zl[last]-zl[last-1])*2; pen=np.clip(pte/(2*ds)*1.12,pen,TOPE)
# 2) suavidad: segunda diferencia a lo largo y a través de los nudos
m=np.where(~ini&~fin&(lv==0))[0]; eq(np.column_stack([m-1,m,m+1]),np.tile([1.,-2.,1.],(len(m),1)),0,ele[m]**2/ds[m]**1.5)
q=np.array([q for q in H if K[q]>8]); eq(np.column_stack([off[q],off[q+1]-1]),np.tile([1.,-1.],(len(q),1)),0,np.where(LEN[q]<14,3.,.12/np.sqrt(LEN[q])))      # las pasarelas cortas (rellanos, enlaces con la escalera) van llanas; las largas sólo tienden a serlo
hv=np.array([[q,v] for q,v in H.items()]); peat=(K[hv[:,0]]>8)&(LV[hv[:,0]]>0); Lh=LEN[hv[:,0]]; HW=np.where(peat,.06,np.minimum(8*np.array(ELE)[K[hv[:,0]]]**2/Lh**1.5,6.)); HM=sp.csr_matrix((HW,(np.arange(len(hv)),hv[:,1])),shape=(len(hv),nv))
adj=collections.defaultdict(list)
for q,r in enumerate(R):
    if r['k']!=14: adj[r['a']].append((off[q],off[q]+1,DS[q],q)); adj[r['b']].append((off[q+1]-1,off[q+1]-2,DS[q],q))
I=[];C=[];W=[]
for n,l in adj.items():
    for x in range(len(l)):
        for y in range(x+1,len(l)):
            a,b=l[x],l[y]; u=X[a[1]]-X[a[0]]; v=X[b[1]]-X[b[0]]; c=u@v/max(np.hypot(*u)*np.hypot(*v),1e-6)
            if c>-.82: continue
            da,db=max(a[2],1.),max(b[2],1.); s=(da+db)/2; e=min(ELE[K[a[3]]],ELE[K[b[3]]]); g=e*e*np.sqrt(s)/s; I.append((a[1],a[0],b[1]));C.append((1/da,-1/da-1/db,1/db));W.append(g)
eq(np.array(I),np.array(C),0,np.array(W)); log('continuidad en nudos',len(I))
# pasarelas que se apoyan en el terreno a mitad de camino (entre dos tableros no hay tramo de suelo que lo diga): la rampa sur de la de la avenida del Palmar baja al quijero del Reguerón
for px,py in((-1830,-4544),(-1845,-4505)):
    m=np.where((ini|fin)&(lv>0)&(k_>8)&(np.hypot(X[:,0]-px,X[:,1]-py)<6))[0]; eq(m[:,None],np.ones((len(m),1)),z0[m],6.)
# 3) calzadas que se tocan o se cruzan a ras: misma cota
tr=cKDTree(X); Rm=(w_/2+sw_).max()+2
def pega(sel,arb,ids,fac,marg):
    """empareja cada muestra con el punto más próximo de las otras calles de su nivel: (muestra, j, j+1, u, distancia, tope)"""
    out=[]
    for a in range(0,len(sel),20000):
        s=sel[a:a+20000]; L=arb.query_ball_point(X[s],w_[s]/2+fac,workers=2); n=np.fromiter(map(len,L),int); i=np.repeat(s,n); j=ids[np.fromiter((x for l in L for x in l),int,n.sum())]; ok=SE[i]!=SE[j]; i,j=i[ok],j[ok]; d=np.hypot(*(X[i]-X[j]).T); o=np.lexsort((d,SE[j],i)); i,j,d=i[o],j[o],d[o]; f=np.r_[True,(i[1:]!=i[:-1])|(SE[j][1:]!=SE[j][:-1])]; i,j=i[f],j[f]
        t=((X[i]-X[j])*D[j]).sum(1)/ds[j]; j1=np.where(t>=0,j+1,j-1); mal=(SE[np.clip(j1,0,S-1)]!=SE[j])|(j1<0)|(j1>=S); j1=np.where(mal,j,j1); u=np.where(mal,0,np.clip(np.abs(t),0,1)); d=np.hypot(*(X[i]-X[j]*(1-u)[:,None]-X[j1]*u[:,None]).T); top=(w_[i]+w_[j])/2; ok=d<top+marg; ok&=~(mal&(np.abs(t)*ds[j]>top)); out.append(np.column_stack([i[ok],j[ok],j1[ok],u[ok],d[ok],top[ok]]))
    return np.vstack(out)
vec=collections.defaultdict(set)
for q,r in enumerate(R): vec[r['a']].add(q); vec[r['b']].add(q)
veci=lambda q:{q}|vec[R[q]['a']]|vec[R[q]['b']]
GE=np.array([shapely.LineString(r['c']) for r in R]); up=np.where(LV!=0)[0]; gb=np.where(((LV==0)|(MU&(K<9)))&(K!=14))[0]; a_,b_=shapely.STRtree(GE[gb]).query(GE[up],predicate='crosses'); cz={(int(up[a]),int(gb[b])) for a,b in zip(a_,b_)}
amp={(c,d) for a,b in cz for c in veci(a) for d in veci(b)}; amp|={(d,c) for c,d in amp}       # tramos contiguos a un cruce a distinto nivel: que pasen cerca en planta no quiere decir que se toquen
nudo=lambda a,b:R[a]['a'] in(R[b]['a'],R[b]['b']) or R[a]['b'] in(R[b]['a'],R[b]['b'])
g8=np.where((lv==0)&(k_!=14))[0]; Pg=pega(g8,cKDTree(X[g8]),g8,9.,2.); i,j,j1=Pg[:,:3].astype(int).T; u,d,top=Pg[:,3:].T; sol=np.clip((top+.8-d)/1.5,0,1); cer=sol<=0; libre=np.array([(a,b) not in amp or nudo(a,b) for a,b in zip(SE[i],SE[j])],bool); same=np.abs(z0[i]-(z0[j]*(1-u)+z0[j1]*u)); libre|=(np.abs((D[i]*D[j]).sum(1))>.95)&(k_[i]<9)&(k_[j]<9)&((d<top-.6)|(same<.9)&(d<top)); same=np.where((np.abs((D[i]*D[j]).sum(1))>.95)&(d<top-.6),0,same); wc=np.where(cer,.35*(same<.6)*np.clip((top+2-d)/1.2,0,1),3.5*sol*np.clip((2.2-same)/1.4,.02,1))*np.sqrt(ds[i]); juntas=(k_[i]==0)&(k_[j]==0)&((D[i]*D[j]).sum(1)>.97)&(d<top-1.2)&(same<1.); wc=np.where(juntas,9.*np.sqrt(ds[i]),wc)      # tronco y carril de salida que comparten plataforma: un solo plano (quedaba un escalón de 30 cm entre los dos en (-4451,-4937))
m=(wc>.02)&(libre|juntas); eq(np.column_stack([i,j,j1])[m],np.column_stack([np.ones(m.sum()),-(1-u[m]),-u[m]]),0,wc[m]); log('acoples a ras',m.sum())
t8=arr; 
Pt=pega(arr,tA,arr,9.,.6); i,j,j1=Pt[:,:3].astype(int).T; u=Pt[:,3]; eq(np.column_stack([i,j,j1]),np.column_stack([np.ones(len(i)),-(1-u),-u]),0,np.where((k_[i]==0)&(k_[j]==0)&((D[i]*D[j]).sum(1)>.97)&(Pt[:,4]<Pt[:,5]-1.2),9.,2.)*np.sqrt(ds[i])); log('acoples entre tableros',len(i))
mu_=MU[SE]; m=np.where(mu_)[0]; ob=z0[m].copy()
for sg in(1,-1): c_=cota(*(X[m]+nx[m]*(sg*(w_[m]/2+2.6))[:,None]).T,B); ob=np.where((c_<ob)&(c_>z0[m]-.7),c_,ob)      # por el lado bajo, enrasada con lo que hay
if os.environ.get('FUGAS') and len(m):      # las que se encajan porque el talud de un estribo o de la vía de al lado se les metía en el carril ya tenían buena cota: la de la pasada anterior
    qa=np.load(DIR+'rasantes.npz'); ga=np.where((qa['lv']<=0)&(qa['k']<9)&(qa['k']>0))[0]; da,ia=cKDTree(qa['X'][ga]).query(X[m],k=4); pa=np.abs((qa['D'][ga][ia]*D[m][:,None]).sum(-1))>.9; da=np.where(pa,da,99.); ja=da.argmin(1); ob=np.where(da.min(1)<2.,qa['z'][ga][ia[np.arange(len(m)),ja]],ob)
eq(m[:,None],np.ones((len(m),1)),ob,1.3*np.sqrt(ds[m]))      # la caja con muros no baja: sigue a su relieve
m=np.where(ZN[SE]&~mu_&(k_<9))[0]; lat_=np.minimum(cota(*(X[m]+nx[m]*11.).T,B),cota(*(X[m]-nx[m]*11.).T,B)); m=m[lat_-z0[m]>1.]; eq(m[:,None],np.ones((len(m),1)),z0[m],1.*np.sqrt(ds[m])); log('rampas cuya excavación ya está en el relieve',len(m),'muestras')      # túnel de Atalayas en (1700,634): el MDT lleva la rampa de verdad, al 6 %; sin esto subía al 17 % en la boca
t_=np.where((lv<0)&~mu_)[0]
if len(t_): Pu=pega(t_,cKDTree(X[t_]),t_,9.,.6); i,j,j1=Pu[:,:3].astype(int).T; u=Pu[:,3]; m=np.array([E[R[a]['i']]['level']==E[R[b]['i']]['level'] for a,b in zip(SE[i],SE[j])],bool); i,j,j1,u=i[m],j[m],j1[m],u[m]; eq(np.column_stack([i,j,j1]),np.column_stack([np.ones(len(i)),-(1-u),-u]),0,2.*np.sqrt(ds[i]))      # ramales de un mismo túnel
# 4) cruces a distinto nivel: (arriba, abajo, abajo+1, u, gálibo)
gl=np.where(((lv==0)|(MU[SE]&(k_<9)))&(k_!=14))[0]; Pc=pega(arr,cKDTree(X[gl]),gl,9.,0.); 
tn=np.where((lv<0)&~mu_)[0]; Pn=pega(tn,cKDTree(X[gl]),gl,9.,0.) if len(tn) else np.zeros((0,6))
if len(Pn):      # la acera que acompaña a la rampa, o la calle peatonal que muere a su lado, no la cruzan: pedirles gálibo hundía la boca y la dejaba al 30 % ((498,1557), (661,1695))
    i,j=Pn[:,0].astype(int),Pn[:,1].astype(int); lado_=~np.array([(x_,y_) in cz for x_,y_ in zip(SE[i],SE[j])],bool)&(k_[j]>8)&(Pn[:,4]>w_[i]/2*.75); log('aceras junto a rampas que ya no piden gálibo',int(lado_.sum())); Pn=Pn[~lado_]
# rampa y vía de servicio en paralelo que sólo se rozan por el borde: no es un cruce, no pide gálibo; se estrechan las dos hasta caber con el muro en medio
if len(Pn):
    i,j=Pn[:,0].astype(int),Pn[:,1].astype(int); d,top=Pn[:,4],Pn[:,5]; roce=(np.abs((D[i]*D[j]).sum(1))>.8)&(d>top*.68)&(k_[i]<9)&(k_[j]<9); f_={}
    for a,b,x_,t_x in zip(SE[i[roce]],SE[j[roce]],d[roce],top[roce]):
        if R[a]['a'] in(R[b]['a'],R[b]['b']) or R[a]['b'] in(R[b]['a'],R[b]['b']): continue
        v=(x_-.2)/t_x
        for c in(a,b): f_[c]=min(f_.get(c,1.),v)
    for c,v in f_.items():
        e=E[R[c]['i']]
        if v<1:
            R[c]['w']*=v; w_[SE==c]*=v
            for kk in('w','lw'):
                if e.get(kk): e[kk]=e[kk]*v
    Pn=Pn[~roce]; log('rampas que rozan la calle de al lado',int(roce.sum()),'muestras · calzadas estrechadas',sum(v<1 for v in f_.values()),'· la que más ×%.2f'%min([1.,*f_.values()]))
def toca(i,j): a,b=R[SE[i]],R[SE[j]]; return a['a'] in(b['a'],b['b']) or a['b'] in(b['a'],b['b'])
def dirx(i,j): return np.abs((D[i]*D[j]).sum(1))
C0=Pc; i,j=C0[:,0].astype(int),C0[:,1].astype(int); tc=np.array([toca(a,b) for a,b in zip(i,j)],bool); crz=np.array([(a,b) in cz for a,b in zip(SE[i],SE[j])],bool); jun=np.array([(a,b) in amp for a,b in zip(SE[i],SE[j])],bool)
GAL=np.where(k_[j]<9,np.where(k_[i]<9,5.,5.1),np.where(k_[j]==15,5.2,2.9))+np.where(k_[i]<9,.0,-.1)
log('muestras de tablero sobre otra calle',len(i),'· de ellas en cruce',(crz&~tc).sum(),'· en túnel',len(Pn))
FH=sp.csr_matrix((0,nv)); act_h=np.zeros(len(hv),bool)
def solve(rs,x0=None):
    A,b=monta(rs); A=sp.vstack([A,HM,FH,sp.identity(nv)*1e-4]).tocsr(); b=np.r_[b,np.zeros(len(hv)+FH.shape[0]),np.full(nv,1e-4*50)]; return splu((A.T@A).tocsc(),permc_spec='MMD_AT_PLUS_A',diag_pivot_thresh=0,options=dict(SymmetricMode=True)).solve(A.T@b)
libre_=~cont&~bajo; z=None; base=list(rows); wr=np.ones(len(gr)); act=np.zeros(S-1,bool); ds1=ds[:-1]; mism=SE[1:]==SE[:-1]; lo=[];
act_c=np.zeros(len(C0),bool); act_n=np.zeros(len(Pn),bool); act_t=np.zeros(len(tn),bool); act_p=np.zeros(len(C0),bool); BT=cota(X[tn,0],X[tn,1],B) if len(tn) else np.zeros(0)
for it in range(10):
    rs=base+[(gr[:,None],np.ones((len(gr),1)),z0[gr],wd*wr)]
    if z is not None:
        dz=np.diff(z); p=np.minimum(pen[:-1],1); act|=mism&(np.abs(dz)>p*ds1*1.01)&~((lv[:-1]>0)&(k_[:-1]>8)); a=np.where(act)[0]; viol=np.abs(dz[a])>p[a]*ds1[a]*.98; a=a[viol|(it<4)]; rs.append((np.column_stack([a+1,a]),np.tile([1.,-1.],(len(a),1)),np.sign(dz[a])*p[a]*ds1[a]*.96,12./np.sqrt(ds1[a])*(2 if it>5 else 1)))
        i,j,j1=C0[:,:3].astype(int).T; u=C0[:,3]; g=z[i]-z[j]*(1-u)-z[j1]*u; cruza=(crz|(g>2.4))&~tc&~((k_[i]>8)&(LEN[SE[i]]<14)); act_c|=cruza&(g<GAL); s=act_c&(g<GAL+.25); rs.append((np.column_stack([i,j,j1])[s],np.column_stack([np.ones(s.sum()),-(1-u[s]),-u[s]]),GAL[s],4.*np.sqrt(ds[i[s]])))
        par=(~cruza&(g<2.4)&~tc&~jun&(dirx(i,j)>.7))|(tc&(dirx(i,j)>.75)&(C0[:,4]<C0[:,5]-.3)); s=par; rs.append((np.column_stack([i,j,j1])[s],np.column_stack([np.ones(s.sum()),-(1-u[s]),-u[s]]),np.zeros(s.sum()),np.where((k_[i[s]]==0)&(k_[j[s]]==0)&((D[i[s]]*D[j[s]]).sum(1)>.97)&(C0[s,4]<C0[s,5]-1.2),9.,1.5)*np.sqrt(ds[i[s]])))   # calle a ras pegada al tablero: enrasadas
        # un tablero no cuelga entre sus estribos: flecha ≥ 0 en pasarelas y casi en los rodados
        fl=x[hv[:,1]]; act_h|=(LV[hv[:,0]]>0)&(fl<np.where(K[hv[:,0]]>8,-.02,np.where(Lh<200,-.25,-9))); act_h&=~(peat&np.isin(hv[:,0],SE[C0[act_c,0].astype(int)]))      # la pasarela a la que se le pide gálibo sí tiene que arquearse: con la flecha clavada a cero levantaba sus arranques tres metros sobre la calle
        FH=sp.csr_matrix((np.full(act_h.sum(),25.),(np.arange(act_h.sum()),hv[act_h,1])),shape=(int(act_h.sum()),nv))
        if len(tn):
            i,j,j1=Pn[:,:3].astype(int).T; u=Pn[:,3]; t2=np.array([toca(a,b) for a,b in zip(i,j)],bool) if it==1 else t2; g=z[j]*(1-u)+z[j1]*u-z[i]; act_n|=~t2&(g<4.9); s=act_n&(g<5.2)&~t2; rs.append((np.column_stack([i,j,j1])[s],np.column_stack([-np.ones(s.sum()),1-u[s],u[s]]),np.full(s.sum(),5.05),2.5*np.sqrt(ds[i[s]])))
            pr=np.minimum(SS[tn],LEN[SE[tn]]-SS[tn]); des=BT-np.minimum(5.4,2.+pr*.12); act_t|=(z[tn]>des)&(k_[tn]<9)&(pr>12)&~ZN[SE[tn]]; s=act_t; rs.append((tn[s][:,None],np.ones((s.sum(),1)),des[s],.25*np.sqrt(ds[tn[s]])))
    x=solve(rs); zn=M@x; r=zn[gr]-z0[gr]; wr=np.where((np.abs(r)>1.)&libre_,.8,np.maximum(.3,1/np.sqrt(1+(r/.5)**2))) if it<8 else wr
    if 1<=it<8:      # cuestas de verdad (cabezos, ladera de la sierra): si el tope de pendiente despega la calle del terreno más de 60 cm, el que cede es el tope
        ab=np.zeros(len(R),bool); ab[SE[gr[(np.abs(r)>.6)&libre_]]]=True; ab=ab[SE]&(lv==0); pen=np.where(ab,np.minimum(np.maximum(pen,np.minimum(pte/(2*ds)*1.15,pen*1.35)),TOPE*2.2),pen)
    ch=0 if z is None else np.abs(zn-z).max(); z=zn; dz=np.diff(z); log(f'vuelta {it}: cambio máx {ch:.2f} · resto frente al relieve p50 {np.percentile(np.abs(r),50):.3f} p99 {np.percentile(np.abs(r),99):.2f} máx {np.abs(r).max():.1f} · pendiente pasada en',int((mism&(np.abs(dz)>pen[:-1]*ds1*1.1)).sum()))
i,j,j1=C0[:,:3].astype(int).T; u=C0[:,3]; g=z[i]-z[j]*(1-u)-z[j1]*u; m=crz&~tc; mal=m&(g<GAL-.6); log('gálibo: p1 %.2f · muestras cortas %d'%(np.percentile(g[m],1),mal.sum()),[(CL[k_[a]],CL[k_[b]],round(float(h),1),*X[a].round().astype(int).tolist()) for a,b,h in zip(i[mal],j[mal],g[mal])][::max(1,mal.sum()//14)])
if PAS<3:
    zj=[]; ln=np.where((lv==0)&(k_<9))[0]; TL=cKDTree(X[ln]); deg=collections.Counter(n for r in R if r['lv']==0 for n in(r['a'],r['b'])); hondos={n for r,mu in zip(R,MU) if r['lv']<0 and r['k']<9 and not mu for n in(r['a'],r['b'])}
    for q,r in enumerate(R):
        if r['lv'] or r['k']>8 or r['i']<0: continue
        for n,a in((r['a'],True),(r['b'],False)):
            if n not in hondos or deg[n]>3: continue
            m=np.arange(off[q],off[q+1]); m=m if a else m[::-1]; s_=0.
            for i in m:
                j=ln[TL.query_ball_point(X[i],r['w']/2+16)]; j=j[SE[j]!=q]; j=j[[not({R[t]['a'],R[t]['b']}&{r['a'],r['b']}) for t in SE[j]]] if len(j) else j; j=j[np.hypot(*(X[j]-X[i]).T)<r['w']/2+w_[j]/2+sw_[j]+4.]
                h_=(z[j]-z[i]).max() if len(j) else 0.; la=X[i]+np.array([[1.],[-1.]])*nx[i]*(r['w']/2+4); h_=max(h_,float(cota(la[:,0],la[:,1],B).max()-z[i])-.9)      # hondura frente a la calle de al lado o al terreno
                if i==m[0] and deg[n]>1 and h_<2: break      # cruce en la misma boca: sólo si de verdad queda en un pozo
                if h_<.35 or (h_<1.6 and len(j) and (np.hypot(*(X[j]-X[i]).T)<r['w']/2+w_[j]/2-.2).any()): break
                s_=abs(SS[i]-SS[m[0]])+DS[q]
            if s_>4: zj.append((r['i'],a,min(s_,r['L']))); break
    # calles pegadas a otra más alta sin sitio para el talud (Carretera de Madrid en (-3351,5332), Camino de Salasbosque en (-401,-4078)): la malla de 2,5 m metía el talud en el carril
    ya={v[0] for v in zj}; YE=X+nx*des_[:,None]; Yw=np.maximum(w_,anp_); TY=cKDTree(YE[ln]); mz=[]
    for q,r in enumerate(R):
        if r['lv'] or not 0<r['k']<9 or r['i']<0 or E[r['i']]['cls']=='service' or r['i'] in ya or r['L']<12: continue      # las autovías no: llevan su propia barrera
        m=np.arange(off[q],off[q+1]); alto_=np.zeros(len(m))
        for u,(a,l) in enumerate(zip(m,TY.query_ball_point(YE[m],15))):
            j=ln[l]; j=j[SE[j]!=q]; j=j[[not({R[t]['a'],R[t]['b']}&{r['a'],r['b']}) for t in SE[j]]] if len(j) else j
            if not len(j): continue
            v=YE[j]-YE[a]; ok=(np.abs(v@D[a])<3.2)&(np.abs(D[j]@D[a])>.85)&(np.abs(v@nx[a])<Yw[a]/2+Yw[j]/2+2.2)&(np.abs(v@nx[a])>Yw[a]/2+Yw[j]/2-.4)
            if ok.any(): alto_[u]=(z[j[ok]]-z[a]).max()
        g_=np.where(alto_>.8)[0]
        if not len(g_) or alto_.max()<1.3: continue
        c_=np.split(g_,np.where(np.diff(g_)>4)[0]+1); c_=max(c_,key=len)
        if len(c_)<4 or alto_[c_].max()<1.3: continue
        a,b=max(0,c_[0]-1),min(len(m)-1,c_[-1]+1); mz.append((r['i'],True,(float(SS[m[a]]),float(SS[m[b]]))))
    log('calles con muro al lado',len(mz),[(*X[off[q_]].round().astype(int).tolist(),) for q_ in [next(q for q,r in enumerate(R) if r['i']==v[0]) for v in mz]],[E[v[0]]['name'] for v in mz]); zj+=mz
    pickle.dump(ZJ+zj,open(DIR+'zanjas.pkl','wb')); log('zanjas para la pasada',PAS+2,len(zj),[(*E[j]['c'][0].round().astype(int).tolist(),np.round(s_).tolist()) for j,_,s_ in zj])
    if zj: os.environ['ZANJAS']=str(PAS+1); os.execv(sys.executable,[sys.executable,*sys.argv])
for q,r in enumerate(R):
    if r['i']>=0 and r['lv']: e=E[r['i']]; e['za'],e['zb'],e['hump']=float(x[r['a']]),float(x[r['b']]),float(x[H[q]])
np.save(DIR+'tendido25.npy',B); np.savez_compressed(DIR+'rasantes.npz',X=X.astype(np.float32),z=z.astype(np.float32),z0=z0.astype(np.float32),SE=SE,k=k_,lv=lv,ds=ds,w=w_,des=des_,anp=np.maximum(anp_,w_),sw=sw_,D=D.astype(np.float32)); rd['npos']=npos; pickle.dump(rd,open(DIR+'roads.pkl','wb')); log('perfiles guardados')
import subprocess; r_=subprocess.call([sys.executable,'pipeline/12b_explana.py'])
# última vuelta: con el terreno ya hecho se mira dónde un talud (estribo de puente, autovía o paseo en alto pegados) asoma dentro del carril; esos trozos van en caja con muros
NF=int(os.environ.get('FUGAS','0'))
if r_ or NF>1: sys.exit(r_)      # dos vueltas: la segunda recoge los tramos vecinos de las cajas nuevas
g=np.where((lv==0)&(k_>0)&(k_<9)&(np.abs(X[:,0])<4970)&(np.abs(X[:,1])<7470))[0]; H_=np.load(DIR+'ground25.npy'); fu=np.zeros(S)
for sg in(1,-1):
    for o in(.2,.8): c_=X[g]+nx[g]*(des_[g]+sg*np.maximum(w_[g]/2-o,.3))[:,None]; fu[g]=np.maximum(fu[g],cota(c_[:,0],c_[:,1],H_)-z[g])
fz=[]; ZJ=pickle.load(open(DIR+'zanjas.pkl','rb')) if PAS else []; ig={r['i']:q for q,r in enumerate(R) if r['i']>=0}
for q,r in enumerate(R):
    if r['i']<0 or r['lv'] or r['L']<10: continue
    m=np.where(fu[off[q]:off[q+1]]>.4)[0]
    if not len(m): continue
    for c_ in np.split(m,np.where(np.diff(m)>5)[0]+1):
        if len(c_)<3 and fu[off[q]+c_].max()<.8: continue
        s_=SS[off[q]+c_]; a,b=float(max(0,s_[0]-7)),float(min(r['L'],s_[-1]+7))
        if fz and fz[-1][0]==r['i'] and a<fz[-1][2]+8: fz[-1]=(r['i'],fz[-1][1],b)
        else: fz.append((r['i'],a,b))
log('taludes que asoman en el carril',len(fz),[(E[i]['cls'],*X[off[ig[i]]].round().astype(int).tolist(),round(a),round(b)) for i,a,b in fz])
if not fz: sys.exit(0)
pickle.dump(ZJ+[(i,True,(a,b)) for i,a,b in sorted(fz,key=lambda v:(v[0],-v[1]))],open(DIR+'zanjas.pkl','wb')); os.environ.update(FUGAS=str(NF+1),ZANJAS='3'); os.execv(sys.executable,[sys.executable,*sys.argv])
