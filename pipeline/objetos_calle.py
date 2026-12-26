"""Objetos reales de la calle (data/raw/calle/objetos.json, detecciones de Mapillary) llevados al callejero: qué semáforos hay y qué entrada regulan, y
qué señales, farolas, postes... hay en cada sitio. Lo usan 22_graph.py (banderas de semáforo) y 24_street.py (todo lo demás). Las detecciones fallan
de 1 a 4 m y se repiten: aquí se agrupan y se asocian a una arista (i), a un punto de su eje (t) y a un lado (o > 0 = izquierda).
Rumbo de cada detección: hacia dónde MIRA la cara (hacia la cámara); en las vistas por detrás («back») es al revés."""
import json,math,collections,os,numpy as np,shapely
from scipy.spatial import cKDTree
OBJ='data/raw/calle/objetos.json'; IDX='data/raw/calle/indice.npz'
ang=lambda a:(a+math.pi)%(2*math.pi)-math.pi
rad=lambda r:math.radians(90-r)                                       # rumbo de brújula -> ángulo matemático
class Calle:
    def __init__(s,E,npos):
        s.E=E; s.npos=npos; s.O=[dict(o,a=rad(o['r'] or 0)) for o in json.load(open(OBJ))] if os.path.exists(OBJ) else []
        s.X=np.array([(o['x'],o['y']) for o in s.O]).reshape(-1,2); s.K=[i for i,e in enumerate(E) if e['rank']>=1 and e['level']==0 and e['surf']==0]
        s.LS={i:shapely.LineString(np.asarray(E[i]['c'])[:,:2]) for i in s.K}; s.T=shapely.STRtree([s.LS[i] for i in s.K])
        s.F=cKDTree(np.column_stack([np.load(IDX)[k] for k in 'xy'])) if os.path.exists(IDX) else None
        s.nd=collections.defaultdict(list)
        for i in s.K: s.nd[E[i]['a']].append((i,0)); s.nd[E[i]['b']].append((i,1))
        s.auto=lambda i:E[i]['cls']=='motorway' or bool(E[i].get('aut'))
    def visto(s,x,y,r=16,n=4): return s.F is not None and len(s.F.query_ball_point((x,y),r))>=n
    def rumbo(s,i,t): l=s.LS[i]; p,q=l.interpolate(max(0,t-2)),l.interpolate(min(l.length,t+2)); return math.atan2(q.y-p.y,q.x-p.x)
    def sitio(s,i,x,y):
        'arista i: (t a lo largo, o a la izquierda del eje, distancia)'
        l=s.LS[i]; p=shapely.Point(x,y); t=l.project(p); q=l.interpolate(t); d=s.rumbo(i,t); return t,-(x-q.x)*math.sin(d)+(y-q.y)*math.cos(d),l.distance(p)
    def cerca(s,x,y,r=14): return [s.K[int(j)] for j in s.T.query(shapely.Point(x,y),predicate='dwithin',distance=r)]
    def via(s,x,y,f=None,mas=7.,r=26):
        """arista y sentido (1 hacia b, 0 hacia a) que ve de frente un objeto cuya cara mira hacia f; sin f, la calzada más cercana.
        -> (sobra, i, sentido, t, o) con sobra = metros fuera de la calzada"""
        m=None
        for i in s.cerca(x,y,r):
            e=s.E[i]; t,o,d=s.sitio(i,x,y); so=d-e['w']/2
            if so>mas: continue
            for se,n in((1,e['lf']),(0,e['lb'])):
                if not n: continue
                g=0.
                if f is not None:
                    g=abs(ang(f+math.pi-s.rumbo(i,t)-(0 if se else math.pi)))
                    if g>1.0: continue
                c=max(so,-1.)+g*4+(1.5 if e['cls'] in('service','unknown') else 0)+(.8 if (o<0)!=bool(se) and not e['one'] else 0)
                if m is None or c<m[0]: m=(c,i,se,t,o,so)
        return m and (m[5],*m[1:5])
    def junta(s,q,r,g=1.2):
        'agrupa detecciones (índices) a menos de r y con rumbo parecido -> [(x, y, ángulo, n)]'
        q=list(q); L=[]
        if not q: return L
        P=s.X[q]; T=cKDTree(P); hecho=np.zeros(len(q),bool)
        for k in np.argsort([-len(v) for v in T.query_ball_point(P,r)]):
            if hecho[k]: continue
            w=[j for j in T.query_ball_point(P[k],r) if not hecho[j] and (g is None or abs(ang(s.O[q[j]]['a']-s.O[q[k]]['a']))<g)]; hecho[w]=True; a=[s.O[q[j]]['a'] for j in w]
            L.append((*P[w].mean(0),math.atan2(np.sin(a).mean(),np.cos(a).mean()),len(w)))
        return L
    def de(s,*v): return [k for k,o in enumerate(s.O) if any(o['v'].startswith(z) for z in v)]
    # ------------------------------------------------------------ semáforos
    def semaforos(s):
        """marca en las aristas los semáforos que se ven en las fotos: sigb/siga (como el paso 10) y, en `alb`/`ala`, a cuántos metros del extremo hay que
        parar si el semáforo está a media manzana. Devuelve {(i, extremo): [(x, y)...]} con los postes vistos"""
        E=s.E; R=collections.defaultdict(list); q=[k for k in s.de('object--traffic-light--general') if 'side' not in s.O[k]['v']]
        for k in q:
            if 'back' in s.O[k]['v']: s.O[k]['a']=ang(s.O[k]['a']+math.pi)
        JU=s.junta(q,4.5); juntos=lambda x,y:sum(b[3] for b in JU if math.hypot(b[0]-x,b[1]-y)<38)      # detecciones de todo el cruce, miren adonde miren
        for x,y,f,n in JU:
            v=s.via(x,y,f,9.) or s.via(x,y,f,14.)
            if not v or s.auto(v[1]): continue
            _,i,se,t,o=v; L=E[i]['len']; falta=L-t if se else t
            for _ in range(7):                                            # detrás del cruce, o en un tramo corto dentro de él: regula lo que llega de atrás
                if not(E[i].get('rb') or L<16 or L-falta<min(13,L*.4)): break
                h=s.rumbo(i,0 if se else L)+(0 if se else math.pi); m=None
                for j,en in s.nd[E[i]['a' if se else 'b']]:
                    if j==i or not(E[j]['lf'] if en else E[j]['lb']): continue
                    g=abs(ang(s.rumbo(j,E[j]['len'] if en else 0)+(0 if en else math.pi)-h))
                    if g<.7 and (m is None or g-E[j]['rank']*.1<m[0]): m=(g-E[j]['rank']*.1,j,en)
                if not m: break
                falta=-(L-falta) if falta>=0 else falta-L; _,i,se=m; L=E[i]['len']
            if E[i].get('rb') or E[i]['rank']<2 and n<2 or E[i]['rank']<1: continue
            R[i,se].append((x,y,falta,n))
        out={}
        for (i,se),l in R.items():
            f=float(np.median([z[2] for z in l])); L=E[i]['len']; fin=len(s.nd[E[i]['b' if se else 'a']])>2; k='sigb' if se else 'siga'
            if E[i].get(k): out[i,se]=l; continue
            if sum(z[3] for z in l)<2 and max(juntos(z[0],z[1]) for z in l)<3: continue                           # una sola detección suelta no basta para poner un semáforo nuevo
            E[i][k]=E[i]['foto']=1; out[i,se]=l
            if f>(22 if fin else 6) : E[i]['alb' if se else 'ala']=round(min(f,L-6),1)
        # quien viene de frente por la misma calle para en el mismo paso o cruce, aunque no haya fotos en ese sentido
        for i,se in list(out):
            e=E[i]; L=e['len']; d=e.get('alb' if se else 'ala'); k='siga' if se else 'sigb'
            if d and e['lb'] and e['lf'] and not e.get(k):
                e[k]=1; e['ala' if se else 'alb']=round(min(max(L-d+6.8,1.5),L-2),1)
            elif not d:
                h=s.rumbo(i,L if se else 0)+(0 if se else math.pi)
                for j,q in s.nd[e['b' if se else 'a']]:
                    if j!=i and (E[j]['lf'] if q else E[j]['lb']) and E[j]['cls']==e['cls'] and not E[j].get('rb') and abs(ang(s.rumbo(j,E[j]['len'] if q else 0)+(0 if q else math.pi)-h))>2.6: E[j].setdefault('sigb' if q else 'siga',1)
        # calzadas separadas: el paso con semáforo cruza también la otra calzada de la avenida
        for i,se in list(out):
            e=E[i]; L=e['len']; d=e.get('alb' if se else 'ala',2.); t=min(max(L-d+3.4 if se else d-3.4,0),L); q=s.LS[i].interpolate(t); h=s.rumbo(i,t)+(0 if se else math.pi)
            if not e['one'] or not e['name']: continue
            for j in s.cerca(q.x,q.y,30):
                f=E[j]; tj,o,_=s.sitio(j,q.x,q.y); hj=s.rumbo(j,tj)
                if j==i or not f['one'] or f['name']!=e['name'] or f.get('rb') or abs(ang(hj-h))<2.6 or f.get('sigb') or not 6<tj<f['len']-.5: continue
                f['sigb']=1; r=f['len']-tj+3.4
                if r>(22 if len(s.nd[f['b']])>2 else 6): f['alb']=round(min(r,f['len']-3),1)
                break
        # en un cruce con semáforos en dos orientaciones, los tienen todas las entradas importantes
        for n in {E[i]['b' if se else 'a'] for i,se in out if not E[i].get('alb' if se else 'ala')}:
            en=[(j,q) for j,q in s.nd[n] if (E[j]['lf'] if q else E[j]['lb']) and E[j]['rank']>=2]; si=[z for z in en if E[z[0]].get('sigb' if z[1] else 'siga')]
            h=[s.rumbo(j,E[j]['len'] if q else 0) for j,q in si]
            if any(E[j].get('rb') for j,_ in s.nd[n]) or not any(abs(math.sin(a-b))>.6 for a in h for b in h): continue
            for j,q in en: E[j].setdefault('sigb' if q else 'siga',1)
        return out
# ================= SEÑALES: tipo de la detección -> celda de signTexture() en app/js/street.js
_R=dict(zip(('yield','stop','roundabout','maximum-speed-limit-30','maximum-speed-limit-40','maximum-speed-limit-50','maximum-speed-limit-20'),range(7)))
_R.update({'no-entry':8,'go-straight':9,'turn-right':10,'turn-right-ahead':10,'turn-left':11,'turn-left-ahead':11,'keep-right':12,'keep-left':50,'no-parking':13,'no-stopping':14,'bicycles-only':18,'one-way-straight':19,'no-left-turn':20,'no-right-turn':21,
  **{'maximum-speed-limit-%d'%v:22+k for k,v in enumerate((60,70,80,90,100,120))},'maximum-speed-limit-10':59,'speed-limit-zone':28,'no-overtaking':44,'no-pedestrians':45,'height-limit':46,'weight-limit':47,'no-heavy-goods-vehicles':48,'no-u-turn':49,'go-straight-or-turn-right':57,'road-closed-to-vehicles':58})
_W={'roundabout':16,'pedestrians-crossing':17,'children':35,'road-bump':36,'uneven-road':36,'curve-right':33,'curve-left':37,'traffic-signals':38,'trams-crossing':39,'two-way-traffic':40,'junction-with-a-side-road-perpendicular-right':41,'junction-with-a-side-road-perpendicular-left':42,
  'crossroads':43,'bicycles-crossing':51,'road-narrows':52,'road-narrows-left':52,'road-narrows-right':52,'double-curve-first-right':53,'double-curve-first-left':60,'other-danger':56,'dip':62}
_I={'pedestrians-crossing':7,'parking':15,'dead-end':30,'living-street':29}
_C={'chevron-right':54,'chevron-left':55}
def celda(v):
    p=v.split('--')
    return None if len(p)<2 else {'regulatory':_R,'warning':_W,'information':_I,'complementary':_C}.get(p[0],{}).get(p[1])
def reales(C):
    """lo que ven las fotos, ya asociado a su calle (sin las autovías, que son de 26_autovia.py):
    señal: [(x, y, cara, i, t, lado, [celdas])]   farola, poste, valla y mobiliario (tipo de street.js): [(x, y, cara, i, t, o)]   cable: [(k, l)]
    flecha: {(i, extremo): {metros al extremo: {carril: símbolo}}}"""
    E=C.E; Z={}; S=[]
    por=collections.defaultdict(list)
    for k,o in enumerate(C.O):
        c=celda(o['v'])
        if c is not None: por[c].append(k)
    for c,q in por.items():
        for x,y,f,n in C.junta(q,5.):
            v=None if c==8 else C.via(x,y,f,7.)
            if v: _,i,se,t,o=v; f=C.rumbo(i,t)+(math.pi if se else 0)
            else:                                                         # de cara al que viene por donde no debe, o en una calle sin ese sentido
                m=None
                for j in C.cerca(x,y,20):
                    t,o,d=C.sitio(j,x,y); so=d-E[j]['w']/2; g=ang(f-C.rumbo(j,t)); g=min(abs(g),abs(ang(g+math.pi))); g2=abs(ang(f-C.rumbo(j,t))) if c==8 and E[j]['one'] else 0
                    if so<7 and g<.7 and g2<1 and (m is None or max(so,-1)+4*g<m[0]): m=(max(so,-1)+4*g,j,t,o)
                if not m: continue
                _,i,t,o=m; h=C.rumbo(i,t); f=h if abs(ang(f-h))<1.57 else h+math.pi; se=0
            if C.auto(i): continue
            e=E[i]; H=e['w']/2; sd=(1 if o>0 else -1) if e['one'] or c==8 or abs(o)>H else (-1 if se else 1); S.append((x,y,ang(f),i,t,sd*min(max(abs(o),H+.45),H+4.),c,n))
    S.sort(key=lambda z:(-z[7],z[6])); T=cKDTree([z[:2] for z in S]) if S else None; hecho=set(); L=[]
    PRI=(1,0,8,2,12,50)                                                   # la que va arriba
    for k,z in enumerate(S):
        if k in hecho: continue
        w=[j for j in T.query_ball_point(z[:2],3.2) if j not in hecho and S[j][3]==z[3] and abs(ang(S[j][2]-z[2]))<.8 and S[j][5]*z[5]>0]; hecho.update(w); cs=[]
        for j in sorted(w,key=lambda j:(j!=k,-S[j][7])):
            if S[j][6] not in cs: cs.append(S[j][6])
        cs=sorted(cs[:2],key=lambda c:PRI.index(c) if c in PRI else 9); L.append((*z[:6],cs))
    Z['señal']=L
    def lista(v,r,mas):
        out=[]
        for x,y,f,n in C.junta(C.de(*v),r,None):
            w=C.via(x,y,None,mas,mas+12)
            if w and not C.auto(w[1]): out.append((x,y,f,w[1],w[3],w[4],n))
        return out
    Z['farola']=lista(('object--street-light',),7,9.); Z['poste']=lista(('object--support--utility-pole',),6,14.); Z['valla']=lista(('object--sign--advertisement',),6,40.)
    for t,v,r in((3,'object--trash-can',5),(19,'object--junction-box',4),(2,'object--bench',4),(11,'object--fire-hydrant',4),(12,'object--bike-rack',5),(9,'object--mailbox',5)): Z[t]=lista((v,),r,9.)
    # los cables van de poste a poste a lo largo de la calle
    P=Z['poste']; Z['cable']=[]
    if P:
        T=cKDTree([p[:2] for p in P])
        for k,p in enumerate(P):
            h=C.rumbo(p[3],p[4]); m=None
            for j in T.query_ball_point(p[:2],58):
                dx,dy=P[j][0]-p[0],P[j][1]-p[1]; a=dx*math.cos(h)+dy*math.sin(h); b=-dx*math.sin(h)+dy*math.cos(h)
                if a>14 and abs(b)<a*.22 and (m is None or a<m[0]): m=(a,j)
            if m: Z['cable'].append((k,m[1]))
    F=collections.defaultdict(list)
    for v,s_ in(('straight',0),('right',1),('left',2),('split-right-or-straight',3),('split-left-or-straight',4)):
        for x,y,f,n in C.junta([k for k in C.de('marking--discrete--arrow--') if C.O[k]['v'].split('--')[3]==v],4.):
            w=C.via(x,y,f,.6,14) or C.via(x,y,None,.6,14)
            if not w or C.auto(w[1]): continue
            _,i,se,t,o=w; e=E[i]; nl=e['lf'] if se else e['lb']; tw=(e['lf']+e['lb'])*e['lw']; of=1.05 if e['pk']==1 else -1.05 if e['pk']==2 else 0; d=e['len']-t if se else t
            c=min(range(nl),key=lambda c:abs((-(1 if se else -1)*(tw/2-(c+.5)*e['lw']))+of-o))
            if 5<d<70: F[i,se].append((d,c,s_,n))
    Z['flecha']={}
    for k,l in F.items():
        l.sort(); fi=[[l[0]]]
        for z in l[1:]:
            if z[0]-fi[-1][-1][0]>6: fi.append([z])
            else: fi[-1].append(z)
        Z['flecha'][k]={round(float(np.mean([z[0] for z in f])),1):{z[1]:z[2] for z in sorted(f,key=lambda z:z[3])} for f in fi}
    return Z
def cebras(C,X,SEM):
    'pasos de peatones que se ven en las fotos o que pide un semáforo a media manzana y que OSM no tiene: mismas tuplas que rd["cross"]'
    E=C.E; P=[tuple(x[:2]) for x in X]; N=[]
    def pon(i,t):
        e=E[i]; L=e['len']
        if L<14 or e['w']<3 or e['cls'] in('service','unknown') or e.get('rb'): return
        t=min(max(t,5.5),L-5.5); q=C.LS[i].interpolate(t)
        if any((q.x-x)**2+(q.y-y)**2<14**2 for x,y in P): return
        P.append((q.x,q.y)); N.append((q.x,q.y,C.rumbo(i,t),e['w'],i,t))
    for i,e in enumerate(E):
        if e.get('alb'): pon(i,e['len']-e['alb']+3.4)
        if e.get('ala'): pon(i,e['ala']-3.4)
    for x,y,f,n in C.junta(C.de('marking--discrete--crosswalk-zebra'),7,None):
        w=C.via(x,y,None,1.5,14)
        if w and not C.auto(w[1]): pon(w[1],w[3])
    return N
if __name__=='__main__':
    import pickle
    R=pickle.load(open('data/raw/roads.pkl','rb')); E=R['E']; n0=sum(bool(e.get('sigb'))+bool(e.get('siga')) for e in E); C=Calle(E,R['npos']); S=C.semaforos()
    print('entradas con semáforo',n0,'->',sum(bool(e.get('sigb'))+bool(e.get('siga')) for e in E),'vistas',len(S),'a media manzana',sum(('alb' in e)+('ala' in e) for e in E))
    for p in((1117,-1766),(2908,-603),(130,-268)): 
        for (i,se),l in S.items():
            if min(math.hypot(z[0]-p[0],z[1]-p[1]) for z in l)<45: e=E[i]; print(p,i,se,e['name'][:22],e['cls'],round(e['len']),'fin',np.round(R['npos'][e['b' if se else 'a']]).tolist(),'alto',e.get('alb' if se else 'ala'),[(round(z[0]),round(z[1]),round(z[2]),z[3]) for z in l])
    a=[e.get('alb') or e.get('ala') for e in E if e.get('alb') or e.get('ala')]; print(sorted(np.round(a).astype(int).tolist()))
    Z=reales(C); print({k:len(v) for k,v in Z.items()},'cebras nuevas',len(cebras(C,R['cross'],S)),'de',len(R['cross'])); print('dobles',sum(len(z[6])>1 for z in Z['señal']),collections.Counter(c for z in Z['señal'] for c in z[6]).most_common(12))
