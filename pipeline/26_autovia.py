"""Autovías medidas. Sección (carriles, arcenes, carriles de trenzado) ajustada a las rayas de la ortofoto cada 10 m; bordes, pórticos y farolas, de las notas tomadas
de fotos a pie de calle (autovias_notas.txt) y, donde no hay nota, por regla. Escribe pipeline/autovias.json (fichas para 10/21/24) y app/data/autovia.bin (app/js/autovia.js)."""
import sys,os,math,json,pickle,re,collections; os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,'pipeline')
import numpy as np,shapely; from scipy.ndimage import uniform_filter1d; import pnoa; from pack import pack
FJ='pipeline/autovias.json'; DEP='--ver' in sys.argv; TS=500
# ------------------------------------------------ ejes: cadenas de aristas de autovía. Se congelan en el JSON la primera vez, porque 10_roads.py mueve luego las aristas hacia el centro de los carriles
def cadenas():
    E=pickle.load(open('data/raw/roads10.pkl','rb'))['E']; M=[i for i,e in enumerate(E) if e['cls']=='motorway']; C={i:np.asarray(E[i]['c'])[:,:2] for i in M}; ini=collections.defaultdict(list); fin=collections.defaultdict(list)
    for i in M: ini[E[i]['a']].append(i); fin[E[i]['b']].append(i)
    def dirh(i,f): c=C[i]; d=c[-1]-c[max(0,len(c)-3)] if f else c[min(2,len(c)-1)]-c[0]; return d/max(1e-6,np.hypot(*d))
    ov=lambda i,j:dirh(i,1)@dirh(j,0)+(.5 if E[j]['name']==E[i]['name'] and E[i]['name'] else 0)+(.3 if E[j].get('ref')==E[i].get('ref') else 0)
    sig=lambda i:max((j for j in ini[E[i]['b']] if j!=i and E[j]['link']==E[i]['link']),key=lambda j:ov(i,j),default=None); ant=lambda j:max((i for i in fin[E[j]['a']] if i!=j and E[j]['link']==E[i]['link']),key=lambda i:ov(i,j),default=None)
    nx={i:j for i in M if (j:=sig(i)) is not None and ant(j)==i}; V={}
    for i in sorted(set(M)-set(nx.values())):
        q=[i]
        while q[-1] in nx and nx[q[-1]] not in q: q.append(nx[q[-1]])
        c=np.vstack([C[q[0]]]+[C[k][1:] for k in q[1:]])
        if not ((np.abs(c[:,0])<5000)&(np.abs(c[:,1])<7500)).any(): continue
        l=shapely.LineString(c); s=np.cumsum([0]+[shapely.LineString(C[k]).length for k in q]); n=collections.Counter(E[k]['name'] or E[k].get('ref') or '' for k in q).most_common(1)[0][0]
        P=[[round(float(s[k]),1),round(float(s[k+1]),1)] for k in range(len(q)) if E[q[k]]['level']>0]; D=[[round(float(s[k+1]),1),E[q[k]]['dest']] for k in range(len(q)) if E[q[k]].get('dest')]
        lin=l.simplify(.05); V['%s%d_%d'%('r' if E[i]['link'] else 't',round(c[0,0]),round(c[0,1]))+('' if '%s%d_%d'%('r' if E[i]['link'] else 't',round(c[0,0]),round(c[0,1])) not in V else 'b')]=dict(nombre=n,ramal=int(bool(E[i]['link'])),nc=int(np.median([E[k]['lf'] for k in q])),eje=np.round(shapely.get_coordinates(l.segmentize(5)),2).tolist(),puentes=P,dest=D)
    return V
class Eje:
    def __init__(o,c): o.c=np.asarray(c,float); d=np.hypot(*np.diff(o.c,axis=0).T); o.S=np.r_[0,np.cumsum(d)]; o.L=o.S[-1]; o.l=shapely.LineString(o.c)
    def xy(o,s,t=0.):
        s=np.atleast_1d(np.asarray(s,float)); f=lambda u:np.c_[np.interp(u,o.S,o.c[:,0]),np.interp(u,o.S,o.c[:,1])]; p=f(s); a=f(s+4)-f(s-4); a/=np.maximum(np.hypot(*a.T),1e-6)[:,None]; return p+np.c_[-a[:,1],a[:,0]]*np.broadcast_to(np.asarray(t,float),s.shape)[:,None]
    def rumbo(o,s): a,b=o.xy(s-3)[0],o.xy(s+3)[0]; return math.atan2(b[1]-a[1],b[0]-a[0])
    def st(o,P):
        g=shapely.points(np.asarray(P,float)); s=shapely.line_locate_point(o.l,g); p=o.xy(s); q=o.xy(s,1.); n=q-p; return s,((np.asarray(P)-p)*n).sum(1)
# ------------------------------------------------ medida: realce de rayas claras a través de la vía
def perfil(ax,ds,vent,am=13,q=20):
    S=np.arange(0,ax.L,ds); ss=np.arange(-vent,ax.L+vent); tt=np.arange(am+1.2,-am-1.2,-1/q); p=ax.xy(ss); n=ax.xy(ss,1.)-p; Q=p[None]+n[None]*tt[:,None,None]; g=np.nan_to_num(pnoa.sample(Q[...,0].ravel(),Q[...,1].ravel()).reshape(len(tt),len(ss),3)@np.array([.3,.5,.2]),nan=80); k=int(.75*q)
    hp=np.zeros_like(g); hp[k:-k]=g[k:-k]-np.maximum(g[:-2*k],g[2*k:]); hp=np.clip(hp/np.maximum(uniform_filter1d(g,2*k+1,axis=0),30),-.1,.6); H=[]
    for s in S: w=hp[:,np.abs(ss-s)<=vent]; H.append(.5*w.mean(1)+.5*np.percentile(w,82,axis=1))
    return S,tt,np.array(H)
suave=lambda z,k:np.convolve(np.pad(z,len(k)//2,'edge'),np.array(k)/sum(k),'valid')
def tronco(ax,nf,Tf):
    S,tt,H=perfil(ax,10,20); wr=np.arange(3.2,3.76,.05); C=np.arange(-3,3.01,.1); al=lambda i,t:np.interp(-t,-tt,H[i]); W=np.zeros((len(S),len(wr),len(C)))
    for i,s in enumerate(S):
        n=nf(s); T=Tf(s)
        for a,w in enumerate(wr):
            b=n*w/2; v=al(i,C-b)*1.1+al(i,C+b)*.6+sum(al(i,C+b-k*w) for k in range(1,n)); v=v+(.5*al(i,C-b-3.5) if T else 0)+(1.1*np.max([al(i,C+b+o) for o in(.4,.6,.8,1.,1.2)],0) if n>2 else 0); W[i,a]=v/(n+1)
    # con tres carriles el ancho no pasa de 3,5: más es que la raya izquierda se ha ido a la barrera de la mediana, que además se busca a 0,4-1,2 m de ella
    M=W.max(2); num=np.stack([np.convolve(M[:,a],np.ones(31),'same')[:len(S)] for a in range(len(wr))],1); num[:,wr>3.51]-=9*(np.array([nf(s) for s in S])>2)[:,None]; wi=num.argmax(1); w=suave(wr[wi],[1]*21)
    U=W[np.arange(len(S)),wi]-.006*C**2; D=np.abs(C[:,None]-C[None]); pen=.15*D**1.5+np.where(D>.8,9,0); G=U[0].copy(); R=[]
    for i in range(1,len(S)): Z=G[None]-pen; j=Z.argmax(1); R.append(j); G=Z[np.arange(len(C)),j]+U[i]
    P=[int(G.argmax())]
    for r in R[::-1]: P.append(int(r[P[-1]]))
    return S,suave(C[P[::-1]],[1,2,3,2,1]),w
def ramal(ax,n=1):
    S,tt,H=perfil(ax,5,10,11); wr=np.arange(3.5,5.01,.1)*(1 if n==1 else 1.75); C=np.arange(-3.5,3.51,.1); al=lambda i,t:np.interp(-t,-tt,H[i]); W=np.stack([np.stack([1.25*al(i,C+w/2)+.8*al(i,C-w/2)-.02*abs(w-4) for w in wr]) for i in range(len(S))]); U=W-.012*np.abs(C)[None,None]
    pc=.2*np.abs(C[:,None]-C[None]); pc[np.abs(C[:,None]-C[None])>.55]=9; pw=.2*np.abs(wr[:,None]-wr[None]); G=U[0].copy(); R=[]
    for i in range(1,len(S)): A=G[:,None,:]-pc[None]; jc=A.argmax(2); A1=A.max(2); B=A1[None]-pw[:,:,None]; jw=B.argmax(1); G=B.max(1)+U[i]; R.append((jw,jc))
    a,b=np.unravel_index(G.argmax(),G.shape); P=[(a,b)]
    for jw,jc in R[::-1]: a0=jw[a,b]; b=jc[a0,b]; a=a0; P.append((a,b))
    P=P[::-1]; return S,suave(C[[p[1] for p in P]],[1,2,3,2,1]),suave(wr[[p[0] for p in P]],[1,2,3,2,1])/n
# ------------------------------------------------ notas
def notas():
    N={}; k=None
    for l in open('pipeline/autovias_notas.txt',encoding='utf8'):
        l=l.rstrip()
        if not l or l[0]=='#': continue
        if l[0]=='@': k=l[1:].split(); N[k[0]]=dict(xy=tuple(map(float,k[1:3])) if len(k)>2 else None,n=int(k[3]) if len(k)>3 else None,kv=k[4] if len(k)>4 else None,X=[]); k=k[0]; continue
        N[k]['X'].append(l.split(' ',3 if l[0] in 'PDI' or l[0] in 'n' else 99) if l[0]!='P' else ['P',l.split()[1],l.split()[2],l.split(' ',3)[3]])
    return N
num=lambda a:float(a.rstrip('~'))
def senales(V,F,A,Tw,otro):
    'señales de código que las fotos sitúan junto a una calzada (objetos.json), llevadas a su sitio en el margen o la mediana -> carteles «s»'
    p='data/raw/calle/objetos.json'
    if not os.path.exists(p): return []
    COD={'regulatory--yield':'CEDA','regulatory--no-entry':'NO','warning--traffic-merges':'INCOR','information--traffic-merges':'INCOR','warning--curve-right':'CURVAD','warning--curve-left':'CURVAI','complementary--chevron-right':'CHEVD','complementary--chevron-left':'CHEVI'}; Z=[]
    for o in json.load(open(p)):
        m=re.search(r'maximum-speed-limit-(\d+)',o['v']); c='V'+m.group(1) if m else next((b for a,b in COD.items() if o['v'].startswith(a)),None)
        if c and (c[0]!='V' or int(c[1:]) in(40,50,60,70,80,90,100,120)): Z.append((c,o['x'],o['y'],o['r']))
    P=np.array([z[1:3] for z in Z]); g=shapely.points(P); mej=[(9.,None)]*len(Z)
    for k in V:
        f=F[k]; m=np.flatnonzero(shapely.dwithin(g,A[k].l,24))
        if not len(m): continue
        s,t=A[k].st(P[m]); n=np.array([f['nf'](z) for z in s]); c=np.interp(s,f['S'],f['c']); w=np.interp(s,f['S'],f['w'])*n/2; hi=c+w; hd=c-w-Tw(f,s)
        for i,si,ti,a,b in zip(m,s,t,hi,hd):
            if not 6<si<A[k].L-6: continue
            d=max(0,ti-a,b-1.5-ti); d+=0 if ti<c.mean() else .6
            if d<mej[i][0]: mej[i]=(d,(k,float(si),'I' if ti>a else 'D',float(a),float(b)))
    G=collections.defaultdict(list)
    for z,(d,q) in zip(Z,mej):
        if q: G[q[0],q[2],z[0]].append(q)
    R=[]; puesto=[]
    for (k,lado,c),q in sorted(G.items(),key=lambda x:-len(x[1])):
        q.sort(key=lambda z:z[1]); i=0
        while i<len(q):
            j=i
            while j+1<len(q) and q[j+1][1]-q[i][1]<30: j+=1
            s=float(np.median([z[1] for z in q[i:j+1]])); a,b=q[i][3:5]; i=j+1; ram=V[k]['ramal']
            if lado=='I' and not ram:
                h=np.interp(s,F[k]['S'],F[k]['hueco'])
                if h<4: continue
                t=a+2.2
            elif lado=='I': t=a+1.9
            else: t=b-(1.6 if ram else next((float(x[1]) for x in F[k]['X'] if x[0]=='E'),1.5))-1.
            if any(k==k_ and lado==l_ and abs(s-s_)<(9 if c[:4]=='CHEV' else 40) for k_,l_,s_ in puesto): continue          # una por sitio: gana la más vista
            puesto.append((k,lado,s)); up=int(any(p[0]<=s<=p[1] for p in V[k]['puentes'])); R.append(('s',s,k,A[k].xy(s,t)[0],A[k].rumbo(s),2.,up,'s;;%s;'%c))
    return R
def main():
    J=J0=json.load(open(FJ)) if os.path.exists(FJ) else {}; V={k:v for k,v in J.items() if v.get('cls')=='motorway'} if J and '--ejes' not in sys.argv else cadenas(); N=notas(); NV={}
    for k,n in N.items():
        if n['xy'] and n['n']: q=[v for v in V if not V[v]['ramal'] and math.dist(V[v]['eje'][0],n['xy'])<6]; NV[n['kv'] or max(q,key=lambda v:len(V[v]['eje']))]=(k,n)      # dos calzadas pueden nacer en el mismo punto: entonces la nota lleva la clave
    zona=lambda k:[(float(x[1]),float(x[2])) for x in NV[k][1]['X'] if x[0]=='Z'] if k in NV else []
    A={k:Eje(v['eje']) for k,v in V.items()}; TR=[k for k in V if not V[k]['ramal']]; RA=[k for k in V if V[k]['ramal']]; F={}; tl=[A[k].l for k in TR]
    # ramales: a qué tronco llegan o de cuál salen
    U=collections.defaultdict(list)
    for r in RA:
        for end in(0,1):
            p=A[r].c[-1 if end else 0]; d=[(l.distance(shapely.Point(p)),k) for l,k in zip(tl,TR)]; d=min(d)
            if d[0]<3: U[d[1]].append((float(A[d[1]].st([p])[0][0]),end,r))        # end 1 = entra al tronco
    for k in TR:
        ax=A[k]; X=NV[k][1]['X'] if k in NV else []; n0=(NV[k][1]['n'] if k in NV and not zona(k) else None) or V[k]['nc']; nn=[(num(x[1]),num(x[2]),int(x[3])) for x in X if x[0]=='n']; nf=lambda s,nn=nn,n0=n0:next((c for a,b,c in nn if a<=s<b),n0)      # atados aquí: si no, todos los troncos acaban con los carriles del último
        T=[(num(x[1]),num(x[2]),x[1][-1]=='~',x[2][-1]=='~') for x in X if x[0]=='T']
        if zona(k) or not T:                                                              # regla: 190 m de carril tras una entrada y 160 antes de una salida; si se tocan, trenzado
            ev=sorted((s+(35 if e else -35)*(1),e) for s,e,_ in U[k]); TN,T=T,[]
            for j,(s,e) in enumerate(ev):
                if e: nx_=next((q for q,f in ev[j+1:j+2] if not f),None); T.append((s,nx_,False,False) if nx_ and nx_-s<430 else (s,min(s+190,ax.L),False,True))
                elif not (j and ev[j-1][1] and s-ev[j-1][0]<430): T.append((max(0,s-160),s,True,False))
            T=TN+[t for t in T if not any(a<t[1] and t[0]<b for a,b in zona(k))]          # notas parciales: la regla, fuera de su zona
        F[k]=dict(S=None,T=T,X=X,nf=nf); S,c,w=tronco(ax,nf,lambda s:any(a<s<b for a,b,_,_ in T)); F[k].update(S=S,c=c,w=w)
    # nariz real de cada ramal: donde su raya izquierda corta la derecha del tronco
    def ct(k,s): f=F[k]; return np.interp(s,f['S'],f['c'])
    def bd(k,s): f=F[k]; s=np.atleast_1d(s); return np.interp(s,f['S'],f['c'])-np.interp(s,f['S'],f['w'])*np.array([f['nf'](z) for z in s])/2   # raya derecha de los carriles
    NAR={}
    for r in RA:
        S,c,w=ramal(A[r],2 if V[r]['nc']>1 else 1); z=next((x['X'] for x in N.values() if x['xy'] and math.dist(x['xy'],A[r].c[0])<4),[]); z=[list(map(float,x[1:4])) for x in z if x[0]=='C']
        if z: z=np.array(z); c=np.interp(S,z[:,0],z[:,1]); w=np.interp(S,z[:,0],z[:,2])                                            # centro y ancho leídos a mano donde la sombra engaña al ajuste
        F[r]=dict(S=S,c=c,w=w,X=[],T=[],nf=lambda s,n=V[r]['nc']:n)
    for k in TR:
        for s0,e,r in U[k]:
            f=F[r]; q=np.arange(0,min(A[r].L,170),2.5); q=A[r].L-q if e else q; P=A[r].xy(q,np.interp(q,f['S'],f['c'])+np.interp(q,f['S'],f['w'])*V[r]['nc']/2); s,t=A[k].st(P); g=bd(k,s)-t; j=int(np.argmax(g>0.05)) if (g>.05).any() else 0
            j7=next((i for i in range(len(g)) if g[i]>7),len(g)); m=max([i+1 for i in range(min(j7,len(g)-1)) if g[i]<=.6],default=0); m=max(0,m-2)          # nariz: la última vez que las dos rayas se tocan antes de abrirse del todo
            m=max(0,m); NAR[r,e]=(k,float(q[m]),float(s[m])); H_=next((float(s[i]) for i in range(m,len(g)) if g[i]>7),float(s[-1])); F[k].setdefault('cu',[]).append((float(s[m]),H_,e,r))
        # el extremo del carril T se clava a la nariz medida si está cerca
        N_=[(c[0],c[2]) for c in F[k].get('cu',[])]
        for i,(a,b,ca,cb) in enumerate(F[k]['T']):
            z=[n for n,e in N_ if e and abs(n-a)<45]; a=min(z,key=lambda n:abs(n-a)) if z and not ca else a; z=[n for n,e in N_ if not e and abs(n-b)<45]; b=min(z,key=lambda n:abs(n-b)) if z and not cb else b; F[k]['T'][i]=(a,b,ca,cb)
    # ------------------------------------------------ salida
    L=[]; Q=[]; PA=[]; OB=[]; J={}                                                        # líneas (tipo, puente, s inicial, puntos), cuadros pintados, carteles, objetos
    def corta(k,ty,s0,s1,tf,h=0,paso=10.):
        'polilínea a t=tf(s), partida en los puentes y cada 100 m'
        ax=A[k]; s0,s1=max(0,s0),min(ax.L,s1)
        if s1-s0<1: return
        br=sorted({s0,s1,*[z for p in V[k]['puentes'] for z in p if s0<z<s1]}); 
        for a,b in zip(br,br[1:]):
            up=any(p[0]-.1<=(a+b)/2<=p[1]+.1 for p in V[k]['puentes']); m=max(1,round((b-a)/100))
            for q in range(m):
                u,v=a+(b-a)*q/m,a+(b-a)*(q+1)/m; ss=np.linspace(u,v,max(2,int(math.ceil((v-u)/paso))+1)); P=ax.xy(ss,tf(ss)); md=P[len(P)//2]
                if abs(md[0])<5050 and abs(md[1])<7550: L.append((ty,int(up),u,h,P))
    def Tw(f,s):                                                            # anchura del carril T en s
        s=np.atleast_1d(s); w=np.zeros(len(s))
        for a,b,ca,cb in f['T']: u=np.where((s>=a-.01)&(s<=b+.01),3.5,0.); u=np.where(ca,np.minimum(u,3.5*np.clip((s-a)/45,0,1)),u); u=np.where(cb,np.minimum(u,3.5*np.clip((b-s)/55,0,1)),u); w=np.maximum(w,u)
        return w
    otro={}                                                                  # distancia al borde izquierdo de la calzada contraria
    for k in TR:
        f=F[k]; ax=A[k]; S=f['S']; hw=f['w']*np.array([f['nf'](s) for s in S])/2; f['zi']=f['c']+hw; f['zd']=f['c']-hw; P=ax.xy(S,f['zi']); m=np.full(len(S),99.); mk=[None]*len(S)
        for j in TR:
            if j==k: continue
            g=shapely.points(P); d=shapely.distance(A[j].l,g); q=np.where(d<25)[0]
            if not len(q): continue
            s,t=A[j].st(P[q]); zi=np.interp(s,F[j]['S'],F[j].get('zi',F[j]['c']+F[j]['w']*V[j]['nc']/2)); 
            for a,b,c_ in zip(q,t-zi,s):
                if -1<b<m[a] and abs((ax.rumbo(S[a])-A[j].rumbo(c_)+math.pi)%(2*math.pi)-math.pi)>2.4: m[a]=b; mk[a]=j
        f['hueco']=m; f['par']=mk
    def tramos(X,le,ini,fin,defecto):
        R=sorted((num(x[1]),num(x[2]),x[3]) for x in X if x[0]==le); o=[]; s=ini
        for a,b,p in R:
            if a>s+30 and defecto: o.append((s,a,defecto))
            o.append((max(a,ini),b,p)); s=max(s,b)
        if fin-s>30 and defecto: o.append((s,fin,defecto))
        return o
    AR=0.7
    # por dónde se circula: carriles de cada vía (en su eje) y calles corrientes a ras; una barrera no puede cruzarlos
    BA=[]
    for k in V:
        f=F[k]; n=V[k]['nc']; q=np.arange(0,A[k].L,10.); m=np.array([f['nf'](z) for z in q])*np.interp(q,f['S'],f['w'])/2; c=np.interp(q,f['S'],f['c']); a=A[k].xy(q,c+m-.15); b=A[k].xy(q,c-m-Tw(f,q)+.15)
        BA+=[(shapely.Polygon([a[i],a[i+1],b[i+1],b[i]]).convex_hull,k,A[k].rumbo(q[i]+5)) for i in range(len(q)-1)]
    TB=shapely.STRtree([b[0] for b in BA]); E=pickle.load(open('data/raw/roads.pkl','rb'))['E']; CA=[shapely.LineString(np.asarray(e['c'])[:,:2]).buffer(max(e['w']/2,1.2)+.35,cap_style='flat') for e in E if e['cls'] not in('motorway','footway','path','steps','pedestrian','track') and not e['level']]; TC=shapely.STRtree(CA)
    def libre(k,ss,P,sep=.25):
        g=shapely.points(P); o=np.ones(len(P),bool); up=np.array([any(p[0]-.1<=z<=p[1]+.1 for p in V[k]['puentes']) for z in ss]); i,j=TB.query(g,predicate='dwithin',distance=sep)
        for a,b in zip(i,j):
            if abs((BA[b][2]-A[k].rumbo(ss[a])+math.pi/2)%math.pi-math.pi/2)<.9 and BA[b][1]!=k:
                ru=A[k].rumbo(ss[a]); c=BA[b][0].centroid
                if BA[b][0].distance(g[a])<.25 or (c.x-P[a][0])*math.sin(ru)-(c.y-P[a][1])*math.cos(ru)>0: o[a]=False          # a la derecha del borde hay otra calzada pegada: cuña sin cerrar
        i,_=TC.query(g,predicate='intersects'); o[i[~up[i]]]=False; return o
    def barre(k,ty,s0,s1,tf,h=0,sep=.25):
        'como corta(), pero sólo donde no estorba al paso'
        ss=np.arange(max(0,s0),min(A[k].L,s1)+.01,2.); 
        if len(ss)<3: return
        o=libre(k,ss,A[k].xy(ss,tf(ss)),sep); o=np.convolve(np.pad(o.astype(int),2,'edge'),np.ones(5),'valid')>4; i=0
        while i<len(ss):
            if not o[i]: i+=1; continue
            j=i
            while j+1<len(ss) and o[j+1]: j+=1
            if j-i>4: corta(k,ty,ss[i],ss[j],tf,h)
            i=j+1
    IZ=[]; CU=[]                                                             # raya izquierda de los carriles de cada vía, a trozos, para ver qué se abre a la derecha
    for k in V:
        f=F[k]; q=np.arange(0,A[k].L+7.9,8.); q[-1]=A[k].L; P=A[k].xy(q,np.interp(q,f['S'],f['c'])+np.interp(q,f['S'],f['w'])*np.array([f['nf'](z) for z in q])/2); IZ+=[(k,q[i],shapely.LineString(P[i:i+2])) for i in range(len(q)-1)]
    TI=shapely.STRtree([z[2] for z in IZ])
    for k in V:
        f=F[k]; ax=A[k]; S=f['S']; ram=V[k]['ramal']; n=V[k]['nc']; X=f['X']; nota=k in NV and not zona(k)
        cf=lambda s,f=f:np.interp(s,f['S'],f['c']); wf=lambda s,f=f:np.interp(s,f['S'],f['w'])
        if ram: hi=lambda s:cf(s)+wf(s)*n/2; hd=lambda s:cf(s)-wf(s)*n/2; nl=lambda s:n
        else: hi=lambda s,f=f:cf(s)+wf(s)*np.array([f['nf'](z) for z in np.atleast_1d(s)])/2; hd=lambda s,f=f:cf(s)-wf(s)*np.array([f['nf'](z) for z in np.atleast_1d(s)])/2; nl=f['nf']
        tw=lambda s,f=f:Tw(f,s); s0,s1=0.,ax.L
        if ram:
            if (k,0) in NAR: s0=NAR[k,0][1]
            if (k,1) in NAR: s1=NAR[k,1][1]
        ar=next((float(x[1]) for x in X if x[0]=='E'),1.5); XD=lambda s,ar=ar:(ar-(ar-.9)*tw(s)/3.5) if not ram else 1.6*np.ones(np.shape(np.atleast_1d(s)))
        # ficha: bandas de izquierda a derecha
        G=sorted({0.,ax.L,*[float(z) for a,b,ca,cb in f['T'] for z in(a,b)],*[z for x in X if x[0]=='n' for z in(num(x[1]),num(x[2]))]}); TT=[]
        for a,b in zip(G,G[1:]):
            if b-a<2: continue
            ss=np.unique(np.r_[a+.01,S[(S>a)&(S<b)],b-.01]); m=int(nl((a+b)/2)); T_=float(tw((a+b)/2)[0])>.5; w=wf(ss); c=cf(ss); fade=np.ones(len(ss))
            if ram: d0=s0 if (k,0) in NAR else 0; d1=ax.L-s1 if (k,1) in NAR else 0; fade=np.minimum(np.clip(ss/max(d0,1),0,1) if d0 else 1,np.clip((ax.L-ss)/max(d1,1),0,1) if d1 else 1); c=c*fade
            B=[c+m*w/2+AR]+[c+m*w/2-j*w for j in range(m+1)]; B+=[B[-1]-tw(ss)] if T_ else []; B+=[B[-1]-XD(ss)]; TT.append(dict(s=np.round(ss,1).tolist(),tipos=['X']+['>']*m+(['T'] if T_ else [])+['X'],t=np.round(np.array(B).T,2).tolist()))
        J[k]={**V[k],'cls':'motorway','via':V[k]['nombre'],'mudo':1,'tramos':TT}; J[k].pop('farolas',None)
        # rayas
        m0=int(nl((s0+s1)/2))
        if ram: corta(k,1,s0,s1,hi); corta(k,1,s0,s1,hd); [corta(k,0,s0,s1,lambda s,j=j:hi(s)-wf(s)*j) for j in range(1,n)]
        else:
            corta(k,1,0,ax.L,hi)
            for a,b in zip(G,G[1:]):
                m=int(nl((a+b)/2)); [corta(k,0,a,b,lambda s,j=j:hi(s)-wf(s)*j) for j in range(1,m)]; T_=float(tw((a+b)/2)[0])>.5; corta(k,2 if T_ else 1,a,b,hd)
                if T_: corta(k,1,a,b,lambda s:hd(s)-tw(s))
        # flechas
        for x in X:
            if x[0]!='A': continue
            for s in map(float,x[1:]):
                m=int(nl(s)); up=int(any(p[0]<=s<=p[1] for p in V[k]['puentes'])); sale=any(a<s<b and not cb and b-s<330 for a,b,ca,cb in f['T'])
                for j in range(m+(1 if float(tw(s)[0])>3 else 0)): p=ax.xy(s,hi(s)-wf(s)*(j+.5) if j<m else hd(s)-1.75)[0]; OB.append((1 if j==m and sale else 0,p[0],p[1],ax.rumbo(s),up,0))
        # bordes
        for a,b,p in tramos(X,'D',s0,s1,None if nota else ('bio2' if not ram else 'bio')):
            y=.55 if ram else 0
            for q in p.split('+'):
                t=q.split(':'); ty=dict(nj=20,njaz=21,bio=22,bio2=23,bio3=24,paz=25,muro=26,val=27,pan=28,adelfa=40).get(t[0])
                if ty is None: continue
                col=dict(verde=0,arena=1,negra=2,clara=3,gris=4,barro=5,arcilla=6,campo=7,cristal=8,paja=9).get(t[1],0) if ty==28 else 0; h=float(t[2 if ty==28 else 1]) if len(t)>(2 if ty==28 else 1) else 0; base=0.
                if ty in(27,28): base=next((float(z.split(':')[1]) for z in p.split('+') if z.startswith('muro')),0.) if 'muro' in p else (.8 if p.startswith('nj') else 0.)
                off=0 if ty<26 else (.0 if p.startswith('nj') and ty in(27,28) else 1.0 if ty!=40 else 2.0)
                barre(k,ty+(col if ty==28 else 0),a,b,lambda s,off=off:hd(s)-tw(s)-XD(s)-.15-off,h+100*round(base,1),.25 if nota else 2.6)          # por regla no se cierra la cuña mientras es estrecha
        if not ram:
            hu=f['hueco']; Z=[]
            if nota: Z=[(a,b,p) for a,b,p in tramos(X,'I',0,ax.L,'nj' if k=='x' else None) if p!='nada']
            else:                                                            # regla: hueco estrecho → una sola New Jersey (la pone la vía de clave menor); ancho → bionda por calzada
                i=0
                while i<len(S):
                    j=i; e=(hu[i]<3.2,f['par'][i])
                    while j+1<len(S) and (hu[j+1]<3.2,f['par'][j+1])==e: j+=1
                    if not e[0]: Z.append((S[i],S[min(j+1,len(S)-1)],'bio2'))
                    elif e[1] not in NV and k<e[1]: Z.append((S[i],S[min(j+1,len(S)-1)],'nj'))
                    i=j+1
            for a,b,p in Z:
                q=p.split('+')[0]; ty=dict(nj=20,njaz=21,bio=22,bio2=23,bio3=24,paz=25)[q]; g=np.where(hu<3.2,hu/2,AR+.15); g=suave(np.clip(g,.45,1.6),[1]*5); barre(k,ty,a,b,lambda s,g=g:hi(s)+np.interp(s,S,g))
        # cebreado de las cuñas: allí donde a la derecha de esta calzada se abre o se cierra otra del mismo sentido
        q=np.arange(0,ax.L,2.75); q=q[(q>=s0)&(q<=s1)] if ram else q
        if len(q)>8:
            a=ax.xy(q,hd(q)-tw(q)); b=ax.xy(q,hd(q)-tw(q)-14.); a0=ax.xy(q,hd(q)-tw(q)+6.); G_=np.full(len(q),99.)
            for m,(u,v,z) in enumerate(zip(a0,a,b)):
                sg=shapely.LineString([u,z])
                for w in TI.query(sg,predicate='intersects'):
                    k2,l,ln_=IZ[w]
                    if k2==k: continue
                    pt=sg.intersection(ln_); pt=pt if pt.geom_type=='Point' else pt.centroid; d_=math.hypot(pt.x-u[0],pt.y-u[1])-6.; sl=float(shapely.line_locate_point(A[k2].l,pt))
                    if abs((A[k2].rumbo(sl)-ax.rumbo(q[m])+math.pi)%(2*math.pi)-math.pi)<.45 and abs(d_)<abs(G_[m]): G_[m]=d_
            m=0
            while m<len(q):
                if not .5<G_[m]<8.5: m+=1; continue
                n_=m
                while n_+1<len(q) and .5<G_[n_+1]<8.5: n_+=1
                ini=G_[max(0,m-3):m].min() if m else 99; fin=G_[n_+1:n_+4].min() if n_+1<len(q) else 99; sale=ini<=.5 or (m==0 and G_[0]<1.2); entra=fin<=.5 or (n_==len(q)-1 and G_[-1]<1.2)
                if (sale or entra) and n_-m>5:
                    up=lambda z:int(any(p_[0]<=z<=p_[1] for p_ in V[k]['puentes'])); rg=range(m+1,min(n_,m+27),2) if sale else range(n_-1,max(m,n_-27),-2); ult=m
                    for z in rg:
                        g=G_[z]; ult=z; e0=float((hd(q[z])-tw(q[z]))[0]) if not ram else float(hd(q[z])); de=.7*min(4.5,g)*(1 if sale else -1); Q.append((up(q[z]),ax.xy([q[z]+de-.5,q[z]+de+.5,q[z]-de+.5,q[z]-de-.5],[e0-.12,e0-.12,e0-g+.12,e0-g+.12])))
                    g=G_[ult]; e0=float((hd(q[ult])-tw(q[ult]))[0]) if not ram else float(hd(q[ult])); sh=q[ult]+(2. if sale else -2.); ce=ax.xy(sh,e0-g/2)[0]; CU.append((k,sale,sh,ce))
                    if sale:
                        OB.append((2,ce[0],ce[1],ax.rumbo(sh),up(sh),0))                              # hito verde de vértice y balizas cilíndricas en los dos bordes
                        for dz in(4,8,12):
                            z=max(m,ult-round(dz/2.75)); g=G_[z]; e0=float((hd(q[z])-tw(q[z]))[0]) if not ram else float(hd(q[z])); OB+=[(8,*ax.xy(q[z],e0-o_)[0],ax.rumbo(q[z]),up(q[z]),0) for o_ in(.35,g-.35) if g>1.6]
                    else: c2=ax.xy(sh-2.5,e0-g/2)[0]; PA.append(('s',sh,k,c2,ax.rumbo(sh),2.,up(sh),'s;m;RECTO;'))      # sentido obligatorio al pie de cada incorporación
                m=n_+1
        # pórticos
        for x in X:
            if x[0]=='P' and x[2]=='l': s=float(x[1]); w_=max(max(2.6,min(4.6,max(len(re.sub(r'[\[\]{}]|[a-z]:','',l)) for l in c_.split(';')[2].split('/'))*.235+(1.2 if c_.endswith('>') else .5))) for c_ in x[3].split('|')); PA.append(('l',s,k,ax.xy(s,float((hd(s)-tw(s)-XD(s))[0])-1.1-w_/2)[0],ax.rumbo(s),w_,0,x[3])); continue
            if x[0]=='P': s=float(x[1]); PA.append((x[2],s,k,ax.xy(s,float(hi(s)[0]))[0],ax.rumbo(s),float((hi(s)-hd(s)+tw(s)+XD(s))[0]),int(any(p[0]<=s<=p[1] for p in V[k]['puentes'])),x[3]))
            if x[0]=='V': s=float(x[1]); p=ax.xy(s,float(x[2]))[0]; g_=[float(z) for z in x[4:]]; PA.append(('v',s,k,p,ax.rumbo(s)-(.14 if float(x[2])<0 else -.14),g_[1] if len(g_)>1 else 10.,0,'v;%g;%d;%d'%(float(x[3]),g_[0] if g_ else round(s)%6,g_[2] if len(g_)>2 else 1)))
        if not nota and not ram:                                             # regla: en cada salida con destinos en OSM, banderola 250 m antes y otra en la cuña
            for sn,sh,e,r in f.get('cu',[]):
                T_=list(dict.fromkeys(z for q in V[r]['dest'][:1] for z in q[1]))[:4]
                if e or not T_: continue
                R_='/'.join('[%s]'%t if re.match(r'^[A-Z]{1,2}-?\d+[A-Z]?$',t) else t for t in T_)
                for s,ca,fl in((sn-260,'250 m ↗','>'),(sn-12,'↗','>')):
                    if s>20 and not any(a<=s<=b for a,b in zona(k)): PA.append(('b',s,k,ax.xy(s,float(hi(s)[0]))[0],ax.rumbo(s),float((hi(s)-hd(s)+tw(s)+XD(s))[0]),int(any(p[0]<=s<=p[1] for p in V[k]['puentes'])),'a;%s;%s;%s'%(ca,R_,fl)))
        # farolas (las enciende 24_street.py) , hitos y captafaros
        FA=[]
        for x in X:
            if x[0]=='F': FA+=[[round(float(s),1),round(float((hd(s)-tw(s)-XD(s)-.9)[0]),2),0] for s in np.arange(float(x[1]),float(x[2]),float(x[3]))]
        if FA: J[k]['farolas']=FA
        OB+=[(6,*ax.xy(z[0],z[1]+.35)[0],ax.rumbo(z[0]),1,0) for z in FA if any(p[0]<=z[0]<=p[1] for p in V[k]['puentes'])]          # las de los puentes las dibuja autovia.js; las demás, 24_street.py
        def poste(ty,ss,dt):
            P=np.array([ax.xy(s,float((hd(s)-tw(s)-XD(s)-dt)[0]))[0] for s in ss]).reshape(-1,2); o=libre(k,ss,P,1.2 if ty==4 else 5.) if len(ss) else []; return [(ty,*p,ax.rumbo(s),int(any(a<=s<=b for a,b in V[k]['puentes'])) if ty==4 else 0,0) for s,p,v in zip(ss,P,o) if v]
        if not ram: OB+=poste(4,np.arange(25,ax.L,50),.5)+poste(5,np.arange(900,ax.L,2000),1.6)
    num_=[(p[3],p[4],m.group(1),p[2]) for p in PA for m in [re.search(r'↗ (\d+[A-Z]?)',p[7])] if m]
    ya=[]
    for k,sale,sh,ce in CU:
        if not sale or any(math.dist(ce,c)<45 for c in ya): continue
        ya.append(ce); sig=[z[2] for z in CU if z[0]==k and z[1]]
        rs=[r for r in U.get(k,[]) if not r[1] and abs(r[0]-sh)<190] if k in U else []; T_=[]
        for r in rs: T_+=[z for q in V[r[2]]['dest'][:1] for z in q[1]]
        T_=[t for t in dict.fromkeys(T_) if not re.match(r'^[A-Z]{1,2}-?\d+[A-Z]?$',t)][:3]
        N_=[(sh-float(A[k].st([z[0]])[0][0]),z[2]) for z in num_ if z[3]==k]; N_=min([z for z in N_ if -30<z[0]<1700 and not any(sh-z[0]+60<q<sh-60 for q in sig)],default=None); T_=(['↗ '+N_[1]] if N_ else [])+T_[:3 if N_ else 2]
        if T_: b_=any(p[2]==k and 0<sh-p[1]<900 and '|b;' in '|'+p[7] for p in PA); d_=A[k].rumbo(sh); PA.append(('f',sh,k,(ce[0]+3*math.cos(d_),ce[1]+3*math.sin(d_)),d_,2.6,int(any(a<=sh<=b for a,b in V[k]['puentes'])),'%s;;%s;'%('b' if b_ else 'a','/'.join(T_))))
    PA+=senales(V,F,A,Tw,otro)
    den=lambda x,y:abs(x)<5000 and abs(y)<7500; OB=[o for o in OB if den(o[1],o[2])]; PA=[p for p in PA if den(*p[3])]; Q=[q for q in Q if den(*q[1][0])]
    J.update({k:v for k,v in J0.items() if v.get('cls')!='motorway'})                    # Ronda Sur y Costera Norte se miden aparte
    for k in('rs','cn'):                                                     # sus farolas: báculos dobles en el eje de la mediana, cada 35 m
        if k not in J: continue
        FA=[]
        for z in J[k]['tramos']:
            if 'S' not in z['tipos']: continue
            q=z['tipos'].index('S'); t=np.array(z['t']); s_=np.array(z['s'])
            for x in np.arange(math.ceil((s_[0]+4)/35)*35,s_[-1]-3,35.):
                a,b=np.interp(x,s_,t[:,q]),np.interp(x,s_,t[:,q+1])
                if a-b>1.4: FA.append([float(x),round(float(a+b)/2,2),1])
        J[k]['farolas']=FA
    json.dump(J,open(FJ+'.t','w'),ensure_ascii=False,separators=(',',':')); os.replace(FJ+'.t',FJ)
    e=lambda z:np.round(np.asarray(z,float)*50).astype(np.int32); P=np.vstack([l[4] for l in L])
    B=dict(lt=np.array([l[0] for l in L],np.uint8),lu=np.array([l[1] for l in L],np.uint8),ls=np.array([round(l[2]*10) for l in L],np.uint32),lh=np.array([round(l[3]%10*10)+1000*round(l[3]//10) for l in L],np.uint16),ln=np.array([len(l[4]) for l in L],np.uint8),lx=np.diff(e(P[:,0]),prepend=0).astype(np.int32),ly=np.diff(e(P[:,1]),prepend=0).astype(np.int32),
        qu=np.array([q[0] for q in Q],np.uint8),qx=e([q[1][:,0] for q in Q]).ravel(),qy=e([q[1][:,1] for q in Q]).ravel(),ot=np.array([o[0] for o in OB],np.uint8),ou=np.array([o[4] for o in OB],np.uint8),oh=np.array([round(o[5]*10) for o in OB],np.uint8),ox=e([o[1] for o in OB]),oy=e([o[2] for o in OB]),oa=np.array([round(o[3]*1e4) for o in OB],np.int16),
        px=e([p[3][0] for p in PA]),py=e([p[3][1] for p in PA]),pa=np.array([round(p[4]*1e4) for p in PA],np.int16),pw=np.array([round(p[5]*10) for p in PA],np.uint8),pu=np.array([p[6] for p in PA],np.uint8))
    b=pack('app/data/autovia.bin',B,dict(pt=[p[0] for p in PA],tx=[p[7] for p in PA])); print(len(TR),'troncos',len(RA),'ramales',len(L),'líneas',len(Q),'cuadros',len(OB),'objetos',len(PA),'carteles',b,'bytes; ficha',os.path.getsize(FJ))
    for q in PA: assert q[5]>1 and np.isfinite([*q[3],q[4],q[5]]).all() and all(len(z.split(';'))==4 and (z.split(';')[2] or z[0]=='k') for z in q[7].split('|')),('cartel sin ancho, rumbo o texto',q)
    if DEP: pickle.dump((V,{k:{a:b for a,b in f.items() if a!='nf'} for k,f in F.items()},NAR),open('data/raw/autovia_dep.pkl','wb'))
if __name__=='__main__': main()
