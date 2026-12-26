"""Avenidas principales, de fachada a fachada. Cada avenida tiene un eje propio (el centro entre sus dos calzadas, o la calle misma) y una ficha con su sección real por tramos,
medida en la ortofoto enderezada a lo largo del eje. Las fichas están en pipeline/avenidas.json; las usan 10_roads.py (carriles, anchos y sitio de cada calzada), 21_ground.py (medianas,
plataforma del tranvía, aparcamiento y arbolado) y 24_street.py (marcas).
  avenidas.py ejes                     calcula los ejes que falten desde data/raw/roads10.pkl
  avenidas.py mide [CLAVE...]          lee pipeline/avenidas_notas.txt, ajusta cada borde a la ortofoto y escribe las fichas en avenidas.json
  avenidas.py tira CLAVE s0 s1 F.png   ortofoto enderezada: s hacia la derecha, izquierda del eje arriba, con reglas en metros"""
import sys,os; sys.path.insert(0,'pipeline')
import numpy as np,shapely,json,math,heapq,collections,pickle,re
FJ='pipeline/avenidas.json'
# clave: (nombre en el callejero, recuadro x0,y0,x1,y1 donde buscarlo)
AV=dict(jc=('Avenida Juan Carlos I',(-1500,700,700,3500)),gv=('Gran Vía Escultor Francisco Salzillo',(600,-300,800,700)),rn=('Ronda Norte',(-400,600,800,1000)),pr=('Avenida General Primo de Rivera',(400,600,800,900)),
 jb=('Avenida Don Juan de Borbón',(-500,700,1500,4500)),rl=('Ronda de Levante',(800,500,1900,900)),al=('Gran Vía Alfonso X El Sabio',(700,200,1100,900)),co=('Avenida de la Constitución',(600,500,900,900)),li=('Avenida de la Libertad',(400,400,900,900)),
 fa=('Avenida de la Fama',(1500,-300,2000,700)),jp=('Avenida Intendente Jorge Palacios',(1500,-400,2300,-150)),tf=('Avenida Teniente Flomesta',(800,-400,1300,-150)),pg=('Paseo de Garay',(1200,-450,1700,-300)),rg=('Ronda de Garay',(1400,-400,1700,300)),
 im=('Avenida Infante Juan Manuel',(1000,-600,2400,-200)),fl=('Calle Floridablanca',(500,-1200,900,-600)),ro=('Paseo Marqués de Corvera',(200,-1400,900,-700)),ca=('Avenida Ciudad de Almería',(200,-1700,1100,-700)),rs=('Ronda Sur',(-400,-2400,2300,-900)),tr=('Calle Torre de Romo',(850,-1400,1600,-500)),pa=('Avenida del Palmar',(-1900,-4600,700,-1000)),
 mi=('Avenida Miguel Induráin',(2200,-400,3000,1600)),cn=('Costera Norte',(-4900,200,-300,4500)),rm=('Avenida Reino de Murcia',(-500,1400,2500,3200)),ab=('Avenida Abenarabi',(300,1100,1300,1600)),
 lm=(('Calle Mayor','Avenida Juan Carlos I','Calle La Gloria'),(-480,-4900,1120,-4450)),ps=('Calle Pintor Sobejano',(255,-235,575,-184.5)))      # travesía de La Alberca y Santo Ángel: tres nombres, un eje
def normal(p):
    d=np.empty_like(p); d[1:-1]=p[2:]-p[:-2]; d[0]=p[1]-p[0]; d[-1]=p[-1]-p[-2]; d/=np.maximum(np.hypot(*d.T),1e-9)[:,None]; return np.column_stack([-d[:,1],d[:,0]])
def cada(l,ds): n=max(2,int(round(l.length/ds))); return shapely.get_coordinates(shapely.line_interpolate_point(l,np.linspace(0,l.length,n+1)))
def eje(rd,clave,pts=None):
    'eje de la avenida: ida y vuelta por el grafo entre sus dos extremos, y el punto medio suavizado'
    from scipy.ndimage import gaussian_filter1d; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree
    nom,bb=AV[clave]; E,npos=rd['E'],np.asarray(rd['npos'],float); nom=nom if isinstance(nom,tuple) else (nom,); mio=lambda e:(e.get('name') or '') in nom and e['rank']>=1 and bb[0]<=e['c'][:,0].mean()<=bb[2] and bb[1]<=e['c'][:,1].mean()<=bb[3]
    k=[i for i,e in enumerate(E) if mio(e)]; assert k,('sin aristas',clave)
    if pts is None:
        n=sorted({E[i]['a'] for i in k}|{E[i]['b'] for i in k}); P=npos[n]; T=cKDTree(P); prs=T.query_pairs(130,output_type='ndarray'); from scipy.sparse import coo_matrix
        z={v:u for u,v in enumerate(n)}; prs=np.vstack([prs]+[[(z[E[i]['a']],z[E[i]['b']])] for i in k]); c=connected_components(coo_matrix((np.ones(len(prs)),(prs[:,0],prs[:,1])),(len(P),len(P))))[1]; b=np.bincount(c).argmax(); P=P[c==b]; D=np.hypot(*(P[:,None]-P[None]).transpose(2,0,1)); i,j=np.unravel_index(D.argmax(),D.shape); pts=[P[i],P[j]]
    dn=[i for i,e in enumerate(E) if e['rank']>=1 and e['level']==0 or mio(e)]; out=collections.defaultdict(list); marg=300
    for i in dn:
        e=E[i]; m=e['c'].mean(0)
        if not(bb[0]-marg<m[0]<bb[2]+marg and bb[1]-marg<m[1]<bb[3]+marg): continue
        w=e['len']*(1 if mio(e) else 6 if e['rank']>=4 else 15); out[e['a']].append((e['b'],w,i,0)); 
        if not e['one']: out[e['b']].append((e['a'],w,i,1))
        else: out[e['b']].append((e['a'],w*3+25,i,1))      # a contramano, sólo si no hay otra
    nn=[u for u in out]; T=cKDTree(npos[nn])
    def ruta(p,q):
        a=nn[T.query(p)[1]]; z=nn[T.query(q)[1]]; d={a:0}; pv={}; h=[(0,a)]
        while h:
            x,u=heapq.heappop(h)
            if u==z: break
            if x>d[u]: continue
            for v,w,i,r in out[u]:
                if x+w<d.get(v,1e18): d[v]=x+w; pv[v]=(u,i,r); heapq.heappush(h,(x+w,v))
        c=[]; u=z
        while u!=a: u,i,r=pv[u]; g=E[i]['c']; c.append(g[::-1] if r else g)
        c=np.vstack(c[::-1]); return c[np.r_[True,np.hypot(*np.diff(c,axis=0).T)>.05]]
    A=np.vstack([ruta(p,q) for p,q in zip(pts,pts[1:])]); R=np.vstack([ruta(p,q) for p,q in zip(pts[::-1],pts[::-1][1:])]); B=shapely.LineString(R); p=cada(shapely.LineString(A),4); g=shapely.points(p); s=shapely.line_locate_point(B,g); q=shapely.get_coordinates(shapely.line_interpolate_point(B,s)); m=np.where((np.hypot(*(p-q).T)<60)[:,None],(p+q)/2,p)
    sg=4.; ex=np.vstack([2*m[0]-m[12:0:-1],m,2*m[-1]-m[-2:-14:-1]]); m=gaussian_filter1d(ex,sg,axis=0)[12:-12]; return cada(shapely.LineString(m),5.)
class Eje:
    'coordenadas a lo largo (s) y a través (t, izquierda +) de una avenida'
    def __init__(o,c): o.c=np.asarray(c,float); o.l=shapely.LineString(o.c); o.L=o.l.length; o.S=np.r_[0,np.cumsum(np.hypot(*np.diff(o.c,axis=0).T))]; o.N=normal(o.c)
    def xy(o,s,t):
        s,t=np.broadcast_arrays(np.asarray(s,float),np.asarray(t,float)); p=np.stack([np.interp(s,o.S,o.c[:,k]) for k in(0,1)],-1); n=np.stack([np.interp(s,o.S,o.N[:,k]) for k in(0,1)],-1); n/=np.hypot(n[...,0],n[...,1])[...,None]; return p+n*t[...,None]
    def st(o,P):
        P=np.asarray(P,float).reshape(-1,2); s=shapely.line_locate_point(o.l,shapely.points(P)); p=np.stack([np.interp(s,o.S,o.c[:,k]) for k in(0,1)],-1); n=np.stack([np.interp(s,o.S,o.N[:,k]) for k in(0,1)],-1); n/=np.hypot(n[:,0],n[:,1])[:,None]; d=P-p; return s,np.where((d*n).sum(1)>=0,1,-1)*np.hypot(*d.T)
def por_via(rd,c):
    'donde hay tranvía, el eje pasa a ser el centro entre las dos vías: todo lo demás va paralelo a ellas'
    from scipy.ndimage import gaussian_filter1d; ax=Eje(c); under=lambda r:any(f in('is_tunnel','is_under_construction','is_abandoned') for f,_ in r['flags']); P=np.vstack([cada(r['g'],2) for r in rd['rail'] if r['cls']=='tram' and not under(r)]); s,t=ax.st(P); m=(np.abs(t)<11)&(s>1)&(s<ax.L-1); s,t=s[m],t[m]; S=np.arange(0,ax.L+1,5.); o=np.full(len(S),np.nan)
    if len(s)<100: return c
    for i,a in enumerate(S):
        q=t[np.abs(s-a)<4]; q=np.sort(q)
        if len(q)>2 and 4.<q[-1]-q[0]<14: o[i]=(q[0]+q[-1])/2
    k=np.isfinite(o); o=np.interp(S,S[k],o[k]); o[S>S[k][-1]+20]*=0; o[S<S[k][0]-20]*=0; o=gaussian_filter1d(o,3.,mode='nearest'); return cada(shapely.LineString(ax.xy(np.minimum(S,ax.L),o)),5.)
def carga(): return json.load(open(FJ)) if os.path.exists(FJ) else {}
# ---- notas: secciones leídas a ojo en la ortofoto enderezada. Cada línea «s | t TIPO t TIPO … t» va de izquierda a derecha en el sentido del eje; entre dos líneas con los mismos tipos los bordes se interpolan
# <  > carril en contra / a favor del eje (con b: bus)   P aparcamiento en línea   E en espiga   B en batería   V vía del tranvía sobre losa   G tranvía sobre césped   S seto   H césped   I tierra   D isleta o mediana dura
# A acera   K carril bici   k carril bici a ras del asfalto, con raya continua y balizas   X isleta pintada. . hueco sin medir. T carril de aceleración. «s | -» corta (cruce o glorieta). Z s ancho = paso de peatones.  arb ESPECIE t altura radio: s0-s1/paso o lista de s.  especie S0 S1 T0 T1 ESPECIE [altura radio] cambia los árboles vistos
NT='pipeline/avenidas_notas.txt'; CALZ='<>PXbo'; ESP=dict(platano=0,palmera=1,naranjo=2,pino=4,cipres=5,ficus=6,olivo=7,jacaranda=8,adelfa=9,chopo=10,washingtonia=11,mata=12,morera=13,tipuana=14,melia=16,plumosa=19,bloque=20,gruesa=18)
def lee():
    o={}; k=None
    for n,l in enumerate(open(NT,encoding='utf8')):
        l=l.split('#')[0].strip()
        if not l: continue
        if l[0]=='@': k=l[1:].split()[0]; o[k]=dict(sec=[],paso=[],arb=[],esp=[],quita=[],palmas=[],far=[],bio=[]); q=o[k]; continue
        if '|' in l:
            a,b=l.split('|'); b=b.split()
            if b==['=']: q['sec'].append((float(a),q['sec'][-1][1],q['sec'][-1][2])); continue
            q['sec'].append((float(a),None,None) if b==['-'] else (float(a),[float(z) for z in b[::2]],b[1::2])); assert b==['-'] or len(b)%2 and all(float(x)>=float(y) for x,y in zip(b[::2],b[2::2])),(n+1,l); continue
        w=l.split()
        if w[0]=='Z': q['paso'].append([float(z) for z in w[1:3]])
        elif w[0] in('arb','far'):
            c,r=l.split(':'); c=c.split(); v=[]
            for z in r.split():
                if '/' in z: x,p=z.split('/'); x0,x1=map(float,x.split('-')); m=max(1,round((x1-x0)/float(p))); v+=[x0+(x1-x0)*i/m for i in range(m+1)]
                else: v.append(float(z))
            if w[0]=='far': q['far']+=[(z,float(c[1]),int(c[-1]=='doble')) for z in v]; continue      # far t [doble]: s0-s1/paso
            q['arb'].append((ESP[c[1]],*map(float,c[2:5]),v))
        elif w[0]=='especie': q['esp'].append((*map(float,w[1:5]),ESP[w[5]],*map(float,w[6:])))
        elif w[0]=='quita': q['quita'].append([float(z) for z in w[1:5]])
        elif w[0]=='bionda': q['bio'].append([float(z) for z in w[1:4]])      # bionda t s0 s1: entre la calzada y el carril bici o el arcén
        elif w[0]=='palmas': q['palmas'].append((*map(float,w[1:5]),ESP[w[5]],*map(float,w[6:])))      # s0 s1, t de la hilera en cada extremo, especie [radio separación mínima]
        else: raise SystemExit(f'línea {n+1}: {l}')
    return o
def tramos(q):
    'parejas de líneas consecutivas -> [(s0,s1,tipos,bordes0,bordes1)]'
    r=[]
    for (a,t0,y0),(b,t1,y1) in zip(q['sec'],q['sec'][1:]):
        if t0 is None or b<=a: continue
        r.append((a,b,y0,t0,t1 if t1 is not None and y1==y0 else t0))
    return r
CLARO=set('VADEKBk'); VERDE=set('SHG')
def busca(ax,k,hint,x,y):
    """borde entre los tipos x|y (izquierda|derecha) a lo largo de s=k, cerca de hint: programación dinámica sobre el salto de color esperado, con el perfil suavizado a lo largo. -> t, nitidez"""
    from scipy.ndimage import median_filter,uniform_filter1d
    f=lambda c:0 if c in CALZ else 1 if c in CLARO else 2 if c in VERDE else 3; a,b=f(x),f(y)
    if a==b: return hint,np.zeros(len(k))
    d=np.arange(-1.6,1.61,.1); w=np.arange(-.9,.91,.1); s=k[:,None]; T=(hint[:,None]+np.arange(-2.5,2.51,.1)[None]); import pnoa
    q=ax.xy(np.broadcast_to(s,T.shape),T); C=MUE(q); L=C@[.3,.55,.15]; G=2*C[...,1]-C[...,0]-C[...,2]; R=C[...,0]-C[...,2]
    pl={(0,1):(1,0,.7),(0,2):(-.3,1.5,.4),(0,3):(.6,0,1.),(1,2):(-1,1.5,-.3),(1,3):(-.6,0,.4),(2,3):(.7,-1.,.7)}
    sg=1 if (a,b) in pl else -1; wl,wg,wr=pl[(a,b) if sg>0 else (b,a)]; F=(wl*L+wg*G+wr*R)*sg      # F sube al pasar de x (t alto) a y (t bajo)
    F=median_filter(F,size=(7,1),mode='nearest'); F=uniform_filter1d(F,3,axis=0,mode='nearest'); cs=np.cumsum(np.c_[np.zeros(len(F)),F],1); n=T.shape[1]; i=np.arange(9,n-9); g=(cs[:,i]-cs[:,i-9])/9-(cs[:,i+9]-cs[:,i])/9; u=np.arange(-2.5,2.51,.1)[i]      # columnas: t creciente; x está en t alto
    g=-g; m=np.clip(g,-10,45)-6*u[None]**2; lam=60.; D=np.zeros_like(m); B=np.zeros(m.shape,int); D[0]=m[0]; e=np.arange(-3,4)
    for r in range(1,len(m)):
        z=np.stack([np.pad(D[r-1],3,constant_values=-1e9)[3+o:3+o+len(u)]-lam*abs(o)*.1/max(1e-6,(k[r]-k[r-1]))*2 for o in e]); j=z.argmax(0); D[r]=m[r]+z[j,np.arange(len(u))]; B[r]=np.arange(len(u))+e[j]
    j=int(D[-1].argmax()); o=np.zeros(len(m),int)
    for r in range(len(m)-1,-1,-1): o[r]=j; j=int(np.clip(B[r][j],0,len(u)-1))
    return hint+u[o],g[np.arange(len(m)),o]
_M={}
def MUE(q):
    'color interpolado de la ortofoto en una nube de puntos'
    import pnoa; sh=q.shape[:-1]; u,v=pnoa.px(q[...,0].ravel(),q[...,1].ravel()); u-=.5; v-=.5; i,j=np.floor(u).astype(int),np.floor(v).astype(int); fu,fv=(u-i)[:,None],(v-j)[:,None]
    def P(i,j):
        o=np.zeros((len(i),3),np.float32); k=(i>>8)*1000003+(j>>8)
        for z in np.unique(k):
            m=k==z; t=pnoa.tile(int(i[m][0]>>8),int(j[m][0]>>8))
            if t is not None: o[m]=t[j[m]&255,i[m]&255]
        return o
    return ((P(i,j)*(1-fu)+P(i+1,j)*fu)*(1-fv)+(P(i,j+1)*(1-fu)+P(i+1,j+1)*fu)*fv).reshape(sh+(3,))
def mide(claves=None):
    'ajusta los bordes a la foto y guarda las fichas'
    from scipy.ndimage import gaussian_filter1d; N=lee(); J=carga()
    for c,q in N.items():
        if claves and c not in claves: continue
        ax=Eje(J[c]['eje']); T=[]; err=[]
        # cada borde se sigue de un tramo al siguiente mientras separe lo mismo y no dé un salto: se mide de una vez y sale continuo
        TR=tramos(q); cad=[]; act={}
        for n,(a,b,ty,A,B) in enumerate(TR):
            nue={}
            for j in range(1,len(ty)):
                x,y=ty[j-1][0],ty[j][0]; fx=min(A[j-1]-A[j],A[j]-A[j+1])
                if x in CALZ and y in CALZ or 'P' in(x,y) and not(x in VERDE or y in VERDE) or {x,y}<=set('VSD') or {x,y}&set('EBk') or fx<1.: continue
                k=next((k for k,(jj,t,z,e) in act.items() if z==(x,y) and abs(t-A[j])<.7 and e==a),None); 
                if k is None: k=len(cad); cad.append([])
                else: act.pop(k)
                cad[k].append((n,j)); nue[k]=(j,B[j],(x,y),b)
            act=nue
        S_=[np.linspace(a,b,max(2,int(round((b-a)/2)))+1) for a,b,*_ in TR]; H_=[np.stack([np.interp(k,[z[0],z[1]],[u,v]) for u,v in zip(z[3],z[4])],1) for k,z in zip(S_,TR)]; O_=[h.copy() for h in H_]; F_=[np.zeros(h.shape[1],bool) for h in H_]
        for l in cad:
            k=np.concatenate([S_[n] for n,_ in l]); h=np.concatenate([H_[n][:,j] for n,j in l]); 
            if k[-1]-k[0]<12: continue
            u,ix=np.unique(k,return_index=True); n,j=l[0]; ty=TR[n][2]; h=h[ix]; t,gg=busca(ax,u,h,ty[j-1][0],ty[j][0]); ok=gg>6
            if ok.mean()<.35: continue
            dl=np.interp(u,u[ok],(t-h)[ok]); dl=gaussian_filter1d(dl,3,mode='nearest'); err.append(np.abs(dl).mean())
            for n,j in l: O_[n][:,j]=H_[n][:,j]+np.interp(S_[n],u,dl); F_[n][j]=True
        for (a,b,ty,A,B),k,hin,out,fijo in zip(TR,S_,H_,O_,F_):
            for j in np.where(~fijo)[0]:      # rayas y bordes sin medir: se mueven con el bordillo medido más próximo de su calzada; los demás, como se leyeron
                l=[i for i in range(j) if fijo[i] and all(z[0] in CALZ for z in ty[i:j])]; r=[i for i in range(j+1,len(ty)+1) if fijo[i] and all(z[0] in CALZ for z in ty[j:i])]
                if l and r: l,r=l[-1],r[0]; f=(hin[:,l]-hin[:,j])/np.maximum(hin[:,l]-hin[:,r],.1); out[:,j]=out[:,l]+(out[:,r]-out[:,l])*f
                elif (l or r) and 0<j<len(ty) and ty[j-1][0] in CALZ and ty[j][0] in CALZ and ty[j-1][0]!='P' and ty[j][0]!='P': i=l[-1] if l else r[0]; d=(j-i if l else i-j); out[:,j]=hin[:,j]+(out[:,i]-hin[:,i])*max(0,1-.35*(d-1))
            out=np.minimum.accumulate(out,1); n=len(k)-1; p=np.unique(np.r_[0:n+1:3,n]); T.append(dict(s=np.round(k[p],1).tolist(),tipos=ty,t=np.round(out[p],2).tolist(),medido=[int(z) for z in fijo]))
        J[c]['tramos']=T; J[c]['pasos']=q['paso']; J[c]['arbol']=[]
        for e,t,h_,r,v in q['arb']: J[c]['arbol']+=[[s,t,h_,r,e] for s in v]
        for w in q['palmas']: J[c]['arbol']+=palmas(ax,*w)
        if c=='jc': J[c]['arbol']=[[s,t,h_*1.35 if e==18 and abs(t+1.7)<1 else h_,r,e] for s,t,h_,r,e in J[c]['arbol']]      # la sombra va casi a lo largo de la hilera y no da la altura: en la foto a pie de calle llegan a la farola doble
        J[c]['especies']=q['esp']; J[c]['quita']=q['quita']; J[c]['farolas']=q['far']; J[c]['biondas']=q['bio']; print(c,len(T),'tramos ·',len(J[c]['arbol']),'árboles en hilera · corrección media sobre la lectura a ojo %.2f m'%(np.mean(err) if err else 0))
    json.dump(J,open(FJ,'w'),ensure_ascii=False,separators=(',',':'))
SOL=(math.radians(172),1.08)      # rumbo de las sombras del vuelo y metros de sombra por metro de altura (medido en los bloques de Juan Carlos I)
def palmas(ax,s0,s1,t0,t1,esp,r=1.9,sep=None):
    """palmeras por su sombra: la copa es una mancha oscura redonda sobre el asfalto claro; se lleva a la hilera (base en t0..t1) siguiendo el rumbo del sol, y el largo da la altura -> [[s,t,h,r,especie]]"""
    from scipy.ndimage import gaussian_filter,maximum_filter; q=.25; sep=sep or(7. if esp==19 else 5.); s=np.arange(s0-14,s1+14,q); m=ax.xy(np.array([(s0+s1)/2-1,(s0+s1)/2+1]),0); a=SOL[0]-math.atan2(*(m[1]-m[0])[::-1]); ds,dt=math.cos(a),math.sin(a); tm=max(t0,t1),min(t0,t1)
    t=np.arange(tm[0]+(13*dt if dt>0 else 4*dt)+1.5,tm[1]+(13*dt if dt<0 else 4*dt)-1.5,-q); S,T=np.meshgrid(s,t); L=np.minimum(MUE(ax.xy(S,T))@[.3,.55,.15],125); f=gaussian_filter(L,1.05/q)-gaussian_filter(L,3.4/q); y,x=np.where((f==-maximum_filter(-f,size=(int(5/q),int(4/q))))&(f<-4.5)); o=[]
    for i,j in zip(y,x):
        l=(t[i]-np.interp(s[j],[s0,s1],[t0,t1]))/dt
        if abs(dt)<.55: l=min(max(l,8.5),10.5) if 4<l<15 else 0      # sombra casi paralela a la hilera: el largo no se lee bien y se supone
        b=s[j]-l*ds
        if 5<l<13 and s0<=b<=s1: o.append((-f[i,j],b,l/SOL[1]))
    o.sort(reverse=True); v=[]
    for n,b,h in o:
        if all(abs(b-z[0])>sep for z in v): v.append((b,h))
    v.sort(); g=[b[0]-a[0] for a,b in zip(v,v[1:])]
    if len(g)>5:      # las que tapa un coche o una raya: huecos de dos o tres pasos
        p=float(np.median(g)); u=[]
        for (a,ha),(b,hb) in zip(v,v[1:]): m=round((b-a)/p); u+=[(a+(b-a)*i/m,(ha+hb)/2) for i in range(1,m)] if 2<=m<=4 else []
        v+=u
    return [[round(float(b),1),round(float(np.interp(b,[s0,s1],[t0,t1])),2),round(float(h)+.8,1),r,int(esp)] for b,h in sorted(v)]
def foto(ax,s0,s1,T,k): S,TT=np.meshgrid(np.arange(s0,s1,1/k),np.arange(T,-T,-1/k)); return MUE(ax.xy(S,TT))
COL=dict(k=(255,60,60),P=(255,120,0),V=(255,255,120),G=(160,255,120),S=(0,255,0),H=(120,255,60),D=(255,255,255),A=(255,170,200),K=(255,60,60),E=(255,120,0),B=(255,120,0),I=(200,150,90),X=(255,255,255))
def pinta(d,A,s0,s1,T,k,W):
    'encima de la foto: los bordes medidos, las rayas entre carriles, los pasos y los árboles en hilera'
    X=lambda s,t:(34+(s-s0)*k,(T-t)*k)
    for z in A.get('tramos',[]):
        s=np.array(z['s']); t=np.array(z['t']); 
        if s[-1]<s0 or s[0]>s1: continue
        for j in range(t.shape[1]):
            a=z['tipos'][j-1][0] if j else '-'; b=z['tipos'][j][0] if j<len(z['tipos']) else '-'; ra=a in CALZ and b in CALZ; c=(0,220,255) if ra else COL.get(b if b not in CALZ and b!='-' else a,(255,0,255)); p=[X(u,v) for u,v in zip(s,t[:,j])]; d.line(p,fill=c,width=1)
        m=(s[0]+s[-1])/2; m=min(max(m,s0+3),s1-6); i=np.array([np.interp(m,s,t[:,j]) for j in range(t.shape[1])]); [d.text((X(m,0)[0],X(0,(i[j]+i[j+1])/2)[1]-5),z['tipos'][j],fill=(255,0,255)) for j in range(len(z['tipos']))]; d.line([X(s[0],t[0].max()),X(s[0],t[0].min())],fill=(255,0,255))
    for s,w in A.get('pasos',[]): d.rectangle([X(s-w/2,T-1),X(s+w/2,T-2)],outline=(255,255,255))
    for s,t,h,r,e in A.get('arbol',[]):
        if s0<s<s1: x,y=X(s,t); d.ellipse([x-r*k,y-r*k,x+r*k,y+r*k],outline=(255,0,0) if e in(1,11) else (0,120,255)); d.point((x,y),fill=(255,0,0))
def tira(clave,s0,s1,T=30.,k=4,E=None):
    from PIL import Image,ImageDraw; J=carga(); ax=Eje(J[clave]['eje']); f=foto(ax,s0,s1,T,k)
    if os.environ.get('SOMBRA'):      # calles hundidas en sombra: se aclara cada zona según su luz media
        from scipy.ndimage import median_filter,gaussian_filter,minimum_filter
        l=f@[.3,.55,.15]; osc=gaussian_filter((l<62).astype(float),1.2*k/4); m=gaussian_filter(np.where(l<62,l,0),3*k)/np.maximum(gaussian_filter((l<62).astype(float),3*k),.05); u=np.clip((f-np.array([13,17,30])*(m/30)[...,None].clip(.6,1.2)*.75)*4.2+20,0,255); f=f*(1-osc[...,None])+u*osc[...,None]
    c=np.clip((f-20)*1.25,0,255).astype(np.uint8); im=Image.fromarray(c); W,H=im.size; o=Image.new('RGB',(W+34,H+16),(20,20,20)); o.paste(im,(34,0)); d=ImageDraw.Draw(o)
    for t in range(-int(T)+(int(T)%5),int(T)+1,5):
        y=(T-t)*k; d.line([(26 if t%10 else 20,y),(34,y)],fill=(255,255,0)); d.text((1,y-6),f'{t:+d}',fill=(255,255,0)) if t%10==0 or k>5 else 0
        if t==0: d.line([(34,y),(34+W,y)],fill=(255,255,0,60),width=1)
    for s in range(int(math.ceil(s0/10)*10),int(s1),10): x=34+(s-s0)*k; d.line([(x,H),(x,H+(8 if s%50==0 else 4))],fill=(255,255,0)); s%50==0 and d.text((x+3,H+3),str(s),fill=(255,255,0))
    pinta(d,J[clave],s0,s1,T,k,W)
    if E is not None:      # ejes de las calles, para ver qué calzada es cuál
        z=ax.xy(np.arange(s0,s1,10),0); b=(*z.min(0)-T,*z.max(0)+T)
        for e in E:
            m=e['c'].mean(0)
            if e['rank']<1 or not(b[0]-150<m[0]<b[2]+150 and b[1]-150<m[1]<b[3]+150): continue
            q=cada(shapely.LineString(e['c']),3); st=np.column_stack(ax.st(q)); m=(st[:,0]>s0)&(st[:,0]<s1)&(np.abs(st[:,1])<T); st=st[m]
            for a in st[::2]: x,y=34+(a[0]-s0)*k,(T-a[1])*k; d.point([(x,y),(x+1,y)],fill=(0,255,255))
    return o
# ================= aplicación al callejero (10_roads.py)
def grupos(ty):
    'calzadas de una sección: [(i0,i1,[(j,sentido)…carriles],P izquierda,P derecha)] con i0..i1 los tipos contiguos de asfalto'
    o=[]; i=0
    while i<len(ty):
        if ty[i][0] not in CALZ: i+=1; continue
        j=i
        while j<len(ty) and ty[j][0] in CALZ: j+=1
        l=[(k,1 if ty[k][0]=='>' else -1) for k in range(i,j) if ty[k][0] in '<>']
        if l: o.append((i,j,l,ty[i][0]=='P',ty[j-1][0]=='P'))
        i=j
    return o
class Ficha:
    'una avenida medida: bordes en cualquier s'
    def __init__(o,A,k=''): o.A=A; o.k=k; o.auto=A.get('cls')=='motorway'; o.ax=Eje(A['eje']); o.T=[dict(z,s=np.array(z['s']),t=np.array(z['t'])) for z in A.get('tramos',[])]; [z.update(g=grupos(z['tipos'])) for z in o.T]; o.ini=np.array([z['s'][0] for z in o.T]); o.fin=np.array([z['s'][-1] for z in o.T])
    def altos(o,E):
        'tramos (s0,s1) de la ficha que van en tablero o en túnel'
        r=[]
        if o.auto:
            for e in E:
                if e['level']!=0 and e['cls']=='motorway' and e.get('av')==o.k: s,_=o.ax.st(np.asarray(e['c'])[[0,-1]]); r.append((s.min(),s.max()))
        return r
    def en(o,s):
        k=np.where((o.ini<=s)&(o.fin>=s))[0]; return o.T[k[-1]] if len(k) else None
    def bordes(o,z,s): return np.array([np.interp(s,z['s'],z['t'][:,j]) for j in range(z['t'].shape[1])])
    def calzada(o,s,t,sen,uno):
        """la calzada que corresponde a una calle que pasa por (s,t) en el sentido sen: dict con centro, ancho, carriles… visto en el sentido de la calle"""
        z=o.en(s)
        if z is None: return None
        b=o.bordes(z,s); best=None
        if any(y[0]=='.' and b[j+1]<=t<=b[j] for j,y in enumerate(z['tipos'])): return None      # franja sin medir (rampa de un paso inferior): la calle que va por ella se queda como estaba
        for i,j,l,pi,pd in z['g']:
            c=[k for k,d in l if d==sen] if uno else [k for k,_ in l]
            if not c or (not uno and len({d for _,d in l})<2 and len(l)>1): continue
            k0,k1=min(c),max(c)+1; p0=pi and k0==i+1; p1=pd and k1==j-1; a=b[i] if k0==i or p0 else b[k0]; d=b[j] if k1==j or p1 else b[k1]      # t de los bordes izquierdo (alto) y derecho, con su fila de coches
            if k0>i and not p0 and all(z['tipos'][q][0] in 'X' for q in range(i,k0)): a=b[i]
            dist=0 if d<=t<=a else min(abs(t-a),abs(t-d)); ac=0
            if o.auto:      # autovía: arcenes y carril de aceleración cuentan en el asfalto, no en el centro ni en los carriles
                q=k0
                while q>0 and z['tipos'][q-1][0] in 'XT': q-=1
                a=b[q]; q=k1
                while q<len(z['tipos']) and z['tipos'][q][0] in 'XT': ac|=z['tipos'][q][0]=='T'; q+=1
                d=b[q]
            if dist>4.5 or best is not None and best[0]<=dist: continue
            lc=[b[k]-b[k+1] for k in c]; f=[k for k in c if dict(l)[k]==sen]; g=[k for k in c if dict(l)[k]!=sen]; w=a-d; tot=b[k0]-b[k1]; lw=float(tot/len(c)); cl=(b[k0]+b[k1])/2; pk=(2 if p0 else 0)|(1 if p1 else 0)
            if sen<0: pk=(pk>>1)|((pk&1)<<1)
            if uno or not g: cen=cl
            else: m=b[k0+sum(1 for k in c if dict(l)[k]<0)]; cen=m; lw=float(min(np.mean([b[k]-b[k+1] for k in f]),np.mean([b[k]-b[k+1] for k in g])))
            of={0:0,3:0,1:1.05,2:-1.05}[pk]; tc=cen-of*sen      # el eje de la arista: el centro de los carriles menos el desvío que le suponen el aparcamiento de un solo lado
            best=(dist,dict(ac=int(ac),t=float(tc),w=float(max(w,2*max(a-tc,tc-d)) if not uno else w),lf=len(f),lb=len(g),pk=pk,lw=lw,izq=float(a),der=float(d),bus=(1 if 'b' in z['tipos'][max(f) if sen>0 else min(f)] else 2 if 'b' in z['tipos'][min(f) if sen>0 else max(f)] else 0) if f else 0,hi=float(a-tc if sen>0 else tc-d),hd=float(tc-d if sen>0 else a-tc)))
        return best and best[1]
def fichas():
    'las avenidas de avenidas.json y las autovías y rondas de autovias.json, con el mismo formato'
    J=carga(); g='pipeline/autovias.json'; J.update(json.load(open(g)) if os.path.exists(g) else {}); return {k:Ficha(A,k) for k,A in J.items() if A.get('tramos') or A.get('especies')}
def plazas(E):
    'las líneas sin clase y de servicio que cruzan una plaza peatonal no son calzada: van a ras, con la losa de la plaza'
    import pyarrow.parquet as pq; from geo import fwd; P=[]
    for r in pq.read_table('data/raw/land_use.parquet',columns=['class','geometry']).to_pylist():
        if r['class'] in('pedestrian','plaza'):
            g=shapely.from_wkb(r['geometry'])
            if 'Polygon' in g.geom_type: P.append(shapely.make_valid(shapely.transform(g,lambda c:np.column_stack(fwd(c[:,0],c[:,1])))))
    T=shapely.STRtree(P); n=0
    for e in E:
        if e['surf']!=0 or e['cls'] not in('unknown','service') or e['level']: continue
        l=shapely.LineString(e['c']); k=T.query(l,predicate='intersects')
        if len(k) and shapely.intersection(l,shapely.union_all([P[j] for j in k])).length>.45*l.length: e['surf']=2; e['pk']=0; n+=1
    return n
def aplica(rd,log=print):
    'lleva las calles de las avenidas a su sitio medido, con sus carriles y anchos; las bocacalles se doblan para seguir llegando a sus nudos'
    log('plazas: a ras',plazas(rd['E']),'calles'); E=rd['E']; npos=np.array(rd['npos'],float); X=[list(x) for x in rd['cross']]; F=fichas(); 
    def muestrea(e,f):
        l=shapely.LineString(e['c']); n=max(2,int(l.length/3)); u=np.linspace(0,l.length,n+1); p=shapely.get_coordinates(shapely.line_interpolate_point(l,u)); s,t=f.ax.st(p); d=np.gradient(p,axis=0); q=f.ax.xy(np.clip(s+.5,0,f.ax.L),0)-f.ax.xy(np.clip(s-.5,0,f.ax.L),0); c=(d*q).sum(1)/np.maximum(np.hypot(*d.T)*np.hypot(*q.T),1e-9); r=[]
        for a,b,z in zip(s,t,c):
            r.append(None if abs(z)<(.91 if f.auto else .985 if e['link'] or e['len']<18 else .93) or a<=.5 or a>=f.ax.L-.5 else f.calzada(a,b,1 if z>0 else -1,bool(e['one'])))
        return u,p,s,t,np.sign(c),r
    caja={k:shapely.box(*f.ax.l.bounds).buffer(40) for k,f in F.items()}; cand=[]; kk=list(F); arb=shapely.STRtree([caja[k] for k in kk])
    for i,e in enumerate(E):
        au=e['cls']=='motorway'
        if e['surf']!=0 or e['rank']<1 or e['level']!=0 and not au or e.get('rb'): continue
        m=shapely.line_interpolate_point(shapely.LineString(e['c']),e['len']/2) if au else shapely.Point(e['c'].mean(0))
        for k in arb.query(m,predicate='within'):
            k=kk[k]
            if F[k].auto:
                if au and bool(F[k].A.get('ramal'))==bool(e['link']) and F[k].ax.l.distance(m)<9: cand.append((i,k))
            elif (F[k].ax.l.distance(m)<34 or shapely.LineString(e['c']).distance(F[k].ax.l)<26): cand.append((i,k))
    # --- donde cambian los carriles o el aparcamiento se parte la calle
    nuevas=0; k=0
    while k<len(cand):
        i,c=cand[k]; k+=1; e=E[i]; L=shapely.LineString(e['c']).length
        if L<44: continue
        u,p,s,t,z,r=muestrea(e,F[c]); cl=[None if a is None else (a['lf'],a['lb'],a['pk'],a['bus'],a['ac']) for a in r]; ca=[j for j in range(1,len(cl)) if cl[j]!=cl[j-1] and None not in(cl[j],cl[j-1]) and 20<u[j]<L-20]
        if not ca: continue
        j=ca[0]; at=(u[j]+u[j-1])/2; q=np.array(shapely.LineString(e['c']).interpolate(at).coords[0]); cs=shapely.LineString(e['c']); us=shapely.line_locate_point(cs,shapely.points(e['c'])); us[0]=0; us[-1]=L; n=len(npos); npos=np.vstack([npos,q]); g=dict(e); h=len(E); g['c']=np.vstack([q,e['c'][us>at+.05]]); g['a']=n; e['c']=np.vstack([e['c'][us<at-.05],q]); e['b']=n
        for y in(e,g): y['len']=float(shapely.LineString(y['c']).length)
        e.pop('sigb',None); e.pop('sigbt',None); g.pop('siga',None)
        if e['one']: e.pop('stop',None); e.pop('giv',None)
        E.append(g); nuevas+=1; cand+=[(h,c)]; k-=1
        for x in X:
            if x[4]==i and x[5]>at: x[4]=h; x[5]-=at
    # --- cada calle con su calzada
    N={}; V=np.zeros((len(npos),2)); W=np.zeros(len(npos)); claim=collections.defaultdict(list); nm=0
    for i,c in cand:
        f=F[c]; u,p,s,t,z,r=muestrea(E[i],f); ok=np.array([a is not None for a in r]); L=u[-1]
        if ok.sum()<2 or ok.mean()<.4 and ok.sum()*3<30: continue
        if i in N and N[i]['n']>=ok.sum(): continue
        N[i]=dict(c=c,n=int(ok.sum()),u=u,p=p,s=s,ok=ok,r=r,z=z)
    # dos calles paralelas no pueden llevarse la misma calzada: gana la de más categoría y más larga
    oc=collections.defaultdict(list)
    for i in sorted(N,key=lambda i:(-E[i]['rank'],-N[i]['n'])):
        q=N[i]; choca=0
        for s,a in zip(q['s'],q['r']):
            if a is not None and any(abs(s-s2)<1.6 and abs(a['t']-t2)<2.2 and min(N[j]['s'].max(),q['s'].max())-max(N[j]['s'].min(),q['s'].min())>.3*np.ptp(q['s']) for h in(-1,0,1) for s2,t2,j in oc[q['c'],int(s//3)+h]): choca+=1
        if choca>.5*q['n']: q['mal']=True; continue
        for s,a in zip(q['s'],q['r']):
            if a is not None: oc[q['c'],int(s//3)].append((s,a['t'],i))
    for i in [i for i in N if N[i].get('mal')]: E[i]['mudo']=1; del N[i]      # comparte asfalto con otra: sin marcas propias
    for i,q in N.items():
        e=E[i]; f=F[q['c']]; ok=q['ok']; u=q['u']; tt=np.array([a['t'] if a else np.nan for a in q['r']]); d=np.zeros((len(u),2)); d[ok]=f.ax.xy(q['s'][ok],tt[ok])-q['p'][ok]; k=np.where(ok)[0]; D=np.column_stack([np.interp(u,u[k],d[k,z]) for z in(0,1)]); D*=np.clip(1-np.maximum(np.maximum(u[k[0]]-u,u-u[k[-1]]),0)/12,0,1)[:,None]; q['D']=D
        for nd,j,b in((e['a'],0,ok[:2].any()),(e['b'],-1,ok[-2:].any())):
            if b and np.hypot(*D[j])<4.6: w=e['rank']; V[nd]+=D[j]*w; W[nd]+=w      # nadie arrastra un cruce más de 4,6 m
        R=[a for a in q['r'] if a]; mo=collections.Counter((a['lf'],a['lb'],a['pk'],a['bus']) for a in R).most_common(1)[0][0]; e['lf'],e['lb'],e['pk']=mo[:3]; e['bus']=int(mo[3]); R=[a for a in R if (a['lf'],a['lb'],a['pk'],a['bus'])==mo]; e['w']=round(min(25.4,float(np.median([a['w'] for a in R]))),2); e['lw']=round(min(4.6,max(2.5,float(np.median([a['lw'] for a in R])))),2); e['av']=q['c']; e.update(mudo=1,aut=1) if f.auto and f.A.get('mudo') else None; e['hi'],e['hd']=(round(float(np.median([a[z] for a in R])),2) for z in('hi','hd')); e['sw']=0. if f.auto else max(e['sw'],1.6)
        j=np.where(ok)[0]; e['cub']=[(float(u[g[0]]) if g[0]>0 else 0.,float(u[g[-1]]) if g[-1]<len(u)-1 else 1e9) for g in np.split(j,np.where(np.diff(j)>1)[0]+1)]
    V[W>0]/=W[W>0][:,None]; mueve=np.hypot(*V.T)>.01
    # los nudos del cruce que no toca la ficha pero están a un paso de uno que sí, le siguen
    for _ in range(3):
        for i,e in enumerate(E):
            if e['len']<7 and e['level']==0 and mueve[e['a']]!=mueve[e['b']]:
                a,b=(e['a'],e['b']) if mueve[e['a']] else (e['b'],e['a']); V[b]=V[a]*.6; mueve[b]=True
    viejo=[shapely.LineString(e['c']) for e in E]; dm=[]
    for i,e in enumerate(E):
        va,vb=V[e['a']],V[e['b']]
        if i not in N and not va.any() and not vb.any(): continue
        l=viejo[i]; Ln=l.length; s=np.unique(np.r_[0,Ln,shapely.line_locate_point(l,shapely.points(np.asarray(e['c'])[1:-1])) if len(e['c'])>2 else [],np.linspace(0,Ln,max(2,int(Ln/3)+1)) if Ln>5 else []]); s=s[np.r_[True,(np.diff(s)>.3)[:-1],True]] if len(s)>2 else s; s[-1]=Ln
        p=shapely.get_coordinates(shapely.line_interpolate_point(l,s)); m=np.zeros_like(p); r=min(Ln/2,8. if i in N else 14.); fa=np.clip(1-s/r,0,1)[:,None]; fb=np.clip(1-(Ln-s)/r,0,1)[:,None]; fa=fa*fa*(3-2*fa); fb=fb*fb*(3-2*fb)
        if i in N: q=N[i]; m=np.column_stack([np.interp(s,q['u'],q['D'][:,z]) for z in(0,1)])
        m=m*(1-fa)*(1-fb)+va*fa+vb*fb; c=p+m; g=shapely.LineString(c).simplify(.04)
        if g.length<.5*Ln or g.length>1.5*Ln+3: k=(s/max(Ln,1e-9))[:,None]; g=shapely.LineString(p+va*(1-k)+vb*k)
        e['c']=np.asarray(g.coords); e['len']=float(g.length); dm.append(np.hypot(*m.T).max())
    rd['npos']=npos+V
    # --- pasos de peatones: en la avenida mandan los que se ven en la foto
    Y=[]
    for x in X:
        i=x[4]
        if i in N and F[N[i]['c']].A.get('pasos') and any(a-2<x[5]<b+2 for a,b in E[i]['cub']): continue
        if len(E[i]['c']) and not E[i]['c'] is None: l=shapely.LineString(E[i]['c']); t=min(1,x[5]/max(viejo[i].length,1e-6))*l.length; p=l.interpolate(t); q=l.interpolate(min(l.length,t+1)); r=l.interpolate(max(0,t-1)); x=[p.x,p.y,float(np.arctan2(q.y-r.y,q.x-r.x)),E[i]['w'],i,t]
        Y.append(tuple(x))
    np_=0
    for c,f in F.items():
        for s,w in f.A.get('pasos',[]):
            cru=f.ax.xy(np.array([s,s]),np.array([45.,-45.])); cl=shapely.LineString(cru)
            for i,q in N.items():
                if q['c']!=c or not(q['s'].min()-3<s<q['s'].max()+3): continue
                l=shapely.LineString(E[i]['c']); z=l.intersection(cl)
                if z.is_empty: continue
                z=shapely.get_parts(z)[0]; z=shapely.Point(z.coords[0]); t=l.project(z); a=l.interpolate(max(0,t-1)); b=l.interpolate(min(l.length,t+1)); Y.append((z.x,z.y,float(math.atan2(b.y-a.y,b.x-a.x)),E[i]['w'],i,t)); np_+=1
    rd['cross']=Y
    for r in rd['rail']:
        if r['cls']=='tram': r['g']=via(r['g'],F)
    cos=max(max(np.hypot(*(e['c'][0]-rd['npos'][e['a']])),np.hypot(*(e['c'][-1]-rd['npos'][e['b']]))) for e in E)
    log('avenidas:',len(N),'calles medidas ·',nuevas,'partidas donde cambian los carriles ·',int(mueve.sum()),'nudos movidos, p50 %.2f máx %.2f ·'%(np.median(np.hypot(*V.T)[mueve]),np.hypot(*V.T).max()),np_,'pasos de peatones · descosido %.3f'%cos); return rd
def vias(z,b):
    'centros de las vías en una sección'
    o=[]
    for j,y in enumerate(z['tipos']):
        if y[0]=='V' or y[0]=='G' and b[j]-b[j+1]<4.8: o.append((b[j]+b[j+1])/2)
        elif y[0]=='G': m=(b[j]+b[j+1])/2; o+=[m+1.6,m-1.6]
    return o
def via(g,F):
    'la vía de OSM, llevada al centro de su plataforma'
    l=g; u=np.linspace(0,l.length,max(2,int(l.length/3))+1); p=shapely.get_coordinates(shapely.line_interpolate_point(l,u)); D=np.zeros_like(p); ok=np.zeros(len(p),bool)
    for f in F.values():
        if f.ax.l.distance(l)>12: continue
        s,t=f.ax.st(p)
        for k in np.where((np.abs(t)<12)&(s>1)&(s<f.ax.L-1))[0]:
            z=f.en(s[k])
            if z is None: continue
            v=vias(z,f.bordes(z,s[k]))
            if not v: continue
            c=min(v,key=lambda a:abs(a-t[k]))
            if abs(c-t[k])<3.: D[k]=f.ax.xy(s[k],c)-p[k]; ok[k]=True
    if not ok.any(): return g
    k=np.where(ok)[0]; from scipy.ndimage import gaussian_filter1d; m=np.column_stack([np.interp(u,u[k],D[k,z]) for z in(0,1)]); di=np.abs(u[:,None]-u[k][None]).min(1) if len(u)*len(k)<4e7 else np.array([np.abs(a-u[k]).min() for a in u]); m*=np.clip(1-di/40,0,1)[:,None]; m=gaussian_filter1d(m,2.,axis=0,mode='nearest'); return shapely.LineString(p+m).simplify(.03)
# ================= suelo, arbolado y rayas de las fichas (21_ground.py y 24_street.py)
CLAS=dict(V=17,G=4,S=4,H=4,I=5,D=1,A=1,K=3); ASF='<>PXEBboTk'; DURO=.35
class Suelo:
    """las franjas medidas convertidas en polígonos. asf: calzada; med: lo que hay entre calzadas (no se asfalta salvo donde lo cruza otra calle); ace: aceras de los lados"""
    def __init__(o,E,LS):
        o.F=fichas(); o.E=E; o.LS=LS; o.asf=[]; o.med=[]; o.ace=[]; o.cor=[]; o.seto=[]
        for k,f in o.F.items():
            pas=f.A.get('pasos',[]); alto=f.altos(E)
            for z in f.T:
                s=np.unique(np.r_[np.arange(z["s"][0],z["s"][-1],4.),z["s"][-1]])
                if len(s)<2: continue
                if alto:      # los tableros no son suelo
                    en=np.array([any(p<x<q for p,q in alto) for x in s])
                    for s in [s[g] for g in np.split(np.arange(len(s)),np.where(np.diff(en.astype(int)))[0]+1) if not en[g[0]]]:
                        if len(s)<2: continue
                        b=np.array([np.interp(s,z['s'],z['t'][:,j]) for j in range(z['t'].shape[1])]); ca=[j for j,y in enumerate(z['tipos']) if y[0] in ASF]
                        for j in ca: o.asf.append(shapely.make_valid(shapely.Polygon(np.vstack([f.ax.xy(s,b[j]),f.ax.xy(s,b[j+1])[::-1]]))))
                        o.cor.append(shapely.make_valid(shapely.Polygon(np.vstack([f.ax.xy(s,b[ca[0]]),f.ax.xy(s,b[ca[-1]+1])[::-1]]))))
                    continue
                b=np.array([np.interp(s,z['s'],z['t'][:,j]) for j in range(z['t'].shape[1])]); ty=[y[0] for y in z['tipos']]; ca=[j for j,y in enumerate(ty) if y in ASF]
                pol=lambda j0,j1: shapely.make_valid(shapely.Polygon(np.vstack([f.ax.xy(s,b[j0]),f.ax.xy(s,b[j1])[::-1]])))
                if ca: o.cor.append(pol(ca[0],ca[-1]+1))
                zz=[p for p in pas if s[0]-3<p[0]<s[-1]+3]; cz=shapely.union_all([shapely.Polygon(f.ax.xy(np.array([p[0]-p[1]/2-.3,p[0]+p[1]/2+.3,p[0]+p[1]/2+.3,p[0]-p[1]/2-.3]),np.array([40,40,-40,-40.]))) for p in zz]) if zz else None
                for j,y in enumerate(ty):
                    g=pol(j,j+1)
                    if y=='.': continue      # hueco: no se sabe o no es suelo (un paso inferior)
                    if y in ASF: o.asf.append(g); continue
                    l=o.med if ca and ca[0]<j<ca[-1] or y in 'VG' else o.ace
                    if y in 'SHIG' and zz:      # el paso de peatones atraviesa la mediana en duro
                        h=shapely.intersection(g,cz); g=shapely.difference(g,cz); l.append((17 if y=='G' else 1,h))
                    l.append((CLAS[y],g))
                    if y=='S': o.seto.append((k,z,j))
        T=shapely.STRtree; o.TA=T(o.asf); o.TM=T([g for _,g in o.med]); o.TS=T([g for _,g in o.ace]); o.TC=T(o.cor)
    def cerca(o,big):
        'asfalto, medianas por clase y aceras por clase dentro de una caja'
        return [o.asf[i] for i in o.TA.query(big,predicate='intersects')],[o.med[i] for i in o.TM.query(big,predicate='intersects')],[o.ace[i] for i in o.TS.query(big,predicate='intersects')]
    def fuera(o,i):
        'trozos de la arista i que la ficha no cubre (el asfalto de lo que sí cubre sale de las franjas)'
        e=o.E[i]; L=e['len']; r=[]; u=0.
        for a,b in e['cub']:
            a=min(a,L); b=min(b,L)
            if a-u>.5: r.append(shapely.ops.substring(o.LS[i],max(0,u-1.5),min(L,a+1.5)))
            u=max(u,b)
        if L-u>.5: r.append(shapely.ops.substring(o.LS[i],max(0,u-1.5),L))
        return r
    def cruza(o,idx,M):
        'asfalto de las calles que atraviesan una mediana (no de las que van pegadas a ella)'
        r=[]
        for i in idx:
            e=o.E[i]
            if e.get('av') or e.get('mudo') or e['rank']<1: continue
            for g in shapely.get_parts(shapely.intersection(o.LS[i],M)):
                if g.geom_type!='LineString' or g.length<.6: continue
                c=np.asarray(g.coords); d=(c[-1]-c[0])/max(np.hypot(*(c[-1]-c[0])),1e-9); m=c.mean(0); f=min(o.F.values(),key=lambda f:f.ax.l.distance(shapely.Point(m))); s,_=f.ax.st(m[None]); t=(f.ax.xy(s+1,0)-f.ax.xy(s-1,0))[0]
                if abs(d[0]*t[1]-d[1]*t[0])/max(np.hypot(*t),1e-9)>DURO: r.append(shapely.LineString([c[0]-d*2,*c[1:-1],c[-1]+d*2]).buffer(e['w']/2+.6,cap_style='flat'))
        return r
    def arboles(o,TT,caja):
        """TT (x,y,altura,radio,especie) vistos en la foto → los de las avenidas, ordenados: fuera los del corredor (los ponen las hileras de la ficha); los de acera cuya copa cae sobre la
        calzada se llevan a su acera; y las especies mandadas. Devuelve (los que quedan, los de las hileras)"""
        TT=np.asarray(TT,float).reshape(-1,5).copy(); v=np.ones(len(TT),bool)
        if len(TT) and len(o.cor):
            p=shapely.points(TT[:,:2]); i,_=o.TC.query(p,predicate='within'); en=np.zeros(len(TT),bool); en[i]=True; al=[g for c,g in o.ace if c in(1,4,5) and g.area>1]
            if al and en.any():
                k=np.where(en)[0]; a,b=shapely.STRtree(al).query_nearest(p[k],max_distance=3.6); _,u=np.unique(a,return_index=True)
                for q in u: j=k[a[q]]; g=al[b[q]]; h=g.buffer(-.75); w=shapely.shortest_line(g if h.is_empty else h,p[j]); TT[j,:2]=np.asarray(w.coords)[0]; en[j]=False
            v&=~en
        for f in o.F.values():
            if not len(TT) or f.ax.l.distance(caja)>60: continue
            s,t=f.ax.st(TT[:,:2]); den=lambda a,b,c,d:(s>a)&(s<b)&(t>min(c,d))&(t<max(c,d))
            for q in f.A.get('quita',[]): v&=~den(*q)
            for a,b,c,d,e,*h in f.A.get('especies',[]):
                k=den(a,b,c,d); TT[k,4]=e+32 if e in(0,1,6,8,9) else e
                if h: TT[k,2]=h[0]
                if len(h)>1: TT[k,3]=h[1]
        N=[]
        for f in o.F.values():
            for s,t,h,r,e in f.A.get('arbol',[]):
                q=f.ax.xy(np.array([s]),np.array([t]))[0]
                if caja.contains(shapely.Point(q)):
                    if e==20: u=f.ax.xy(np.array([s-1,s+1]),np.array([t,t])); r=math.degrees(math.atan2(u[1,0]-u[0,0],u[1,1]-u[0,1]))%180/18      # el seto en bloque lleva en el radio su rumbo
                    N.append((*q,h,r,e+32 if e in(0,1,6,8,9) else e))      # +32: especie comprobada, que worker.js no la cambie
        return TT[v],N
    def setos(o,caja,R):
        'polilíneas de seto (puntos, ancho, alto) de una región, cortadas donde hay calzada o paso'
        r=[]
        for k,z,j in o.seto:
            f=o.F[k]; s=np.r_[np.arange(z['s'][0]+.6,z['s'][-1]-.6,4.),z['s'][-1]-.6]
            if len(s)<2: continue
            b0,b1=np.interp(s,z['s'],z['t'][:,j]),np.interp(s,z['s'],z['t'][:,j+1]); l=shapely.LineString(f.ax.xy(s,(b0+b1)/2))
            if not l.intersects(caja): continue
            c=[shapely.LineString(f.ax.xy(np.array([p[0]]*2),np.array([40.,-40.]))).buffer(p[1]/2+.8,cap_style='flat') for p in f.A.get('pasos',[])]
            for g in shapely.get_parts(shapely.difference(shapely.intersection(l,caja),shapely.union_all([R,*c]))):
                if g.geom_type=='LineString' and g.length>1.5: r.append((np.asarray(g.coords),min(float(np.median(b0-b1))-.5,2.),.9))
        return r
def rayas(f,LS,p,q):
    """rayas longitudinales de una calle entre las distancias p y q, sacadas de los bordes medidos: [(clase, puntos)]. Clases: C continua de sentidos contrarios, c discontinua, b carril bus,
    p banda de aparcamiento, v borde de la plataforma del tranvía, x borde de isleta pintada o arcén, t carril de aceleración"""
    n=max(2,int((q-p)/2)+1); u=np.linspace(p,q,n); s,t=f.ax.st(shapely.get_coordinates(shapely.line_interpolate_point(LS,u))); run={}; out=[]
    def suelta(k):
        c=run.pop(k)
        if len(c)>1: out.append((k[1],np.array(c)))
    for a,b in zip(s,t):
        z=f.en(a); viv=set()
        if z is not None and z['g']:
            B=f.bordes(z,a); ty=z['tipos']; d,g=min(((0 if B[y[1]]<=b<=B[y[0]] else min(abs(b-B[y[0]]),abs(b-B[y[1]])),y) for y in z['g']),key=lambda x:x[0])
            if d<3.5:
                i0,i1=g[:2]
                for j in range(i0,i1+1):
                    A=ty[j-1] if j>0 else ' '; D=ty[j] if j<len(ty) else ' '; x,y=A[0],D[0]; k=None; de=0
                    if i0<j<i1:
                        c={x,y}
                        k=None if 'o' in c else 'C' if c=={'<','>'} else 'x' if 'X' in c else 'p' if 'P' in c else 'x' if c&{'E','B'} else 't' if 'T' in c and x!=y else ('b' if ('b' in A)!=('b' in D) else 'c')
                    elif 'k' in (x,y): k='x'
                    elif x in 'VG' and x!=' ': k='x' if x=='G' else 'v'; de=-.32
                    elif y in 'VG' and y!=' ': k='x' if y=='G' else 'v'; de=.32
                    if k: key=((''.join(ty[i0:i1]),j-i0),k); viv.add(key); run.setdefault(key,[]).append(f.ax.xy(np.array([a]),np.array([B[j]+de]))[0])
        for k in [k for k in run if k not in viv]: suelta(k)
    for k in list(run): suelta(k)
    return out
if __name__=='__main__':
    if sys.argv[1]=='ejes':
        rd=pickle.load(open('data/raw/roads10b.pkl','rb')); J=carga()
        for k in(sys.argv[2:] or AV):
            if k in J and not sys.argv[2:]: continue
            c=eje(rd,k,J.get(k,{}).get('pasa')); c=por_via(rd,c) if k in('jc','jb') else c; J.setdefault(k,{})['eje']=np.round(c,2).tolist(); J[k]['nombre']=AV[k][0] if isinstance(AV[k][0],str) else AV[k][0][0]; print(k,J[k]['nombre'],round(shapely.LineString(c).length),'m',c[0].round(),c[-1].round())
        json.dump(J,open(FJ,'w'),ensure_ascii=False)
    elif sys.argv[1]=='mide': mide(sys.argv[2:])
    elif sys.argv[1]=='aplica': pickle.dump(aplica(pickle.load(open('data/raw/roads10b.pkl','rb'))),open('data/raw/roads10.pkl','wb'))      # 10_roads.py deja roads10b.pkl, el callejero sin avenidas: se repite en segundos
    elif sys.argv[1]=='tira':
        from PIL import Image; E=pickle.load(open('data/raw/roads10b.pkl','rb'))['E'] if 'E' in sys.argv else None; tira(sys.argv[2],float(sys.argv[3]),float(sys.argv[4]),E=E).save(sys.argv[5])
