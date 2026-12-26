"""Calles estrechas: el eje de OSM va a menudo descentrado (1-2 m) y el coche roza las fachadas. Donde hay edificios a los dos lados y menos de ~7 m entre ellos,
corre el eje hacia el centro del hueco (1,5 m como mucho, suavizado a lo largo). Los nudos se mueven a la vez que todas las calles que llegan a ellos: las conexiones no cambian. Lo llama 10_roads.py."""
import sys; sys.path.insert(0,'pipeline')
from scipy.linalg import solveh_banded
import numpy as np,shapely,pickle,collections
from shapely import STRtree
import rasterio.features as rf; from rasterio.transform import Affine
from geo import *
HUECO=7.; TOPE=1.5; TNUDO=1.; RES=.2; CL={'residential','living_street','unclassified','service','unknown','tertiary','pedestrian'}
def edificios():
    c=[g for g in pickle.load(open('data/raw/catastro.pkl','rb'))['g'] if g is not None and not g.is_empty]; c=np.array(c); b=~shapely.is_valid(c); c[b]=shapely.make_valid(c[b])
    o=np.array([g for g in pickle.load(open('data/raw/bld.pkl','rb'))['g'] if not g.is_empty]); b=~shapely.is_valid(o); o[b]=shapely.make_valid(o[b]); a,_=STRtree(c).query(o,predicate='intersects'); m=np.ones(len(o),bool); m[a]=False      # igual que 20: Catastro, y de Overture lo que falte
    return np.concatenate([c,o[m]])
def objetivo(P,N,G,T):
    "para cada punto P con normal N: desplazamiento (izquierda +) hasta el centro del hueco entre fachadas, o nan; y ancho del hueco"
    t=np.arange(-8,8.01,RES); out=np.full(len(P),np.nan); an=np.full(len(P),np.nan); cel=np.floor(P/500).astype(int); ordn=np.lexsort(cel.T); ks,ini=np.unique(cel[ordn],axis=0,return_index=True)
    for k,q in zip(ks,np.split(ordn,ini[1:])):
        x0,y0=k*500-10.; g=G[T.query(shapely.box(x0,y0,x0+520,y0+520))]
        if not len(g): continue
        R=rf.rasterize([(a,1) for a in g],out_shape=(2600,2600),transform=Affine(RES,0,x0,0,RES,y0),dtype='uint8')
        X=P[q,0][:,None]+N[q,0][:,None]*t; Y=P[q,1][:,None]+N[q,1][:,None]*t; M=R[np.clip(((Y-y0)/RES).astype(int),0,2599),np.clip(((X-x0)/RES).astype(int),0,2599)]>0; c=len(t)//2
        nt=len(t); ix=np.arange(nt); r=np.arange(len(q)); j=np.where(M,99,np.abs(ix-c)).argmin(1); izq=np.maximum.accumulate(np.where(M,ix,-1),1)[r,j]; der=np.minimum.accumulate(np.where(M,ix,nt)[:,::-1],1)[:,::-1][r,j]
        w=(der-izq-1)*RES; ok=(~M[r,j])&(np.abs(t[j])<=TOPE+.2)&(izq>=0)&(der<nt)&(w>=2.4)&(w<=HUECO); out[q[ok]]=((izq+der)[ok]/2-c)*RES; an[q[ok]]=w[ok]
    return out,an
def normal(p):
    d=np.empty_like(p); d[1:-1]=p[2:]-p[:-2]; d[0]=p[1]-p[0]; d[-1]=p[-1]-p[-2]; d/=np.maximum(np.hypot(*d.T),1e-9)[:,None]; return np.column_stack([-d[:,1],d[:,0]])
def suaviza(W,b,p2,p1):
    "(diag(W) + p2·D2'D2 + p1·D1'D1) x = b, en banda (cinco diagonales)"
    n=len(W); B=np.zeros((3,n)); u=np.ones(n-1); B[2]=W; B[2,:-1]+=p1*u; B[2,1:]+=p1*u; B[1,1:]-=p1*u; m=n-2
    if m>0: B[2,:m]+=p2; B[2,1:m+1]+=4*p2; B[2,2:]+=p2; B[1,1:m+1]-=2*p2; B[1,2:]-=2*p2; B[0,2:]+=p2
    return solveh_banded(B,b)
def mueve(rd,es,S,NN,off,o,L,fijo,log=print,TOPE=TOPE,TNUDO=TNUDO):
    "corre cada eje es[q] lo que pide o (muestras S[i], normales NN; nan = sin opinión), con los nudos a la vez que sus calles"
    E=rd['E']; npos=rd['npos']
    D={}; Q=collections.defaultdict(list)
    for q,i in enumerate(es):
        t=o[off[q]:off[q+1]]; k=np.isfinite(t); n=len(t)
        if k.mean()<.25 or k.sum()<3: 
            for nd,j in((E[i]['a'],0),(E[i]['b'],-1)): Q[nd].append((NN[off[q]:off[q+1]][j],0.,.4)); 
            continue
        ds=S[i][1]; W=np.where(k,1.,.02); b=np.where(k,np.clip(np.nan_to_num(t),-TOPE,TOPE),0)*W; D[i]=suaviza(W,b,30/ds**3,2/ds)      # suavizado: ~10 m de alcance
        for nd,j in((E[i]['a'],0),(E[i]['b'],-1)): Q[nd].append((NN[off[q]:off[q+1]][j],D[i][j],1.))
    V=np.zeros((len(npos),2))
    for nd,l in Q.items():
        if fijo[nd] or not any(w==1 for *_,w in l): continue
        n=np.array([a for a,_,_ in l]); d=np.array([b for _,b,_ in l]); w=np.array([c for *_,c in l]); v=np.linalg.solve((n*w[:,None]).T@n+.25*np.eye(2),(n*w[:,None]).T@d); h=np.hypot(*v); V[nd]=v*min(1,TNUDO/max(h,1e-9))
    for _ in range(12):      # tramos cortos: sus dos nudos se mueven juntos, para no plegarlos
        for i,e in enumerate(E):
            a,b=e['a'],e['b']; h=np.hypot(*(V[a]-V[b]))
            if h>.25*L[i].length: V[a]=V[b]=0 if fijo[a] or fijo[b] else (V[a]+V[b])/2
    pos={i:q for q,i in enumerate(es)}; nm=0; dm=[]; nue=[None]*len(E)
    for i,e in enumerate(E):
        va,vb=V[e['a']],V[e['b']]
        if i not in D and not va.any() and not vb.any(): continue
        l=L[i]; Ln=l.length; s=np.unique(np.r_[0,Ln,shapely.line_locate_point(l,shapely.points(np.asarray(e['c'])[1:-1])) if len(e['c'])>2 else [],np.linspace(0,Ln,max(2,int(Ln/4)+1)) if Ln>5 else []]); s=s[np.r_[True,(np.diff(s)>.3)[:-1],True]] if len(s)>2 else s
        if s[-1]!=Ln: s[-1]=Ln
        p=shapely.get_coordinates(shapely.line_interpolate_point(l,s)); m=np.zeros_like(p); r=min(Ln/2,10.); fa=np.clip(1-s/r,0,1)[:,None]; fb=np.clip(1-(Ln-s)/r,0,1)[:,None]; fa=fa*fa*(3-2*fa); fb=fb*fb*(3-2*fb)
        if i in D: q=pos[i]; m=np.column_stack([np.interp(s,S[i],(NN[off[q]:off[q+1]]*D[i][:,None])[:,z]) for z in(0,1)])
        m=m*(1-fa)*(1-fb)+va*fa+vb*fb; c=p+m; c[0]=npos[e['a']]+va if np.hypot(*(npos[e['a']]-p[0]))<.02 else p[0]+va; c[-1]=npos[e['b']]+vb if np.hypot(*(npos[e['b']]-p[-1]))<.02 else p[-1]+vb
        g=shapely.LineString(c).simplify(.04)
        if not np.isfinite(c).all() or g.length<.5*Ln or g.length>1.5*Ln+.5: log('eje que se plegaba, se deja casi igual',i,round(Ln,1),round(g.length,1)); k=(s/max(Ln,1e-9))[:,None]; c=p+va*(1-k)+vb*k; g=shapely.LineString(c)
        nue[i]=np.asarray(g.coords); nm+=1; dm.append(np.abs(np.hypot(*m.T)).max())
    for i,c in enumerate(nue):
        if c is not None: E[i]['c']=c; E[i]['len']=float(shapely.LineString(c).length)
    rd['npos']=npos+V; X=[]
    for x in rd['cross']:
        if nue[x[4]] is not None: l=shapely.LineString(E[x[4]]['c']); t=min(1,x[5]/max(L[x[4]].length,1e-6))*l.length; p=l.interpolate(t); q=l.interpolate(min(l.length,t+1)); r=l.interpolate(max(0,t-1)); x=(p.x,p.y,float(np.arctan2(q.y-r.y,q.x-r.x)),x[3],x[4],t)
        X.append(x)
    rd['cross']=X
    log('ejes movidos',nm,'· nudos',int((np.hypot(*V.T)>.01).sum()),'· desplazamiento p50 %.2f máx %.2f'%(np.median(dm) if dm else 0,max(dm,default=0)))
def centra(rd,log=print):
    E=rd['E']; npos=np.array(rd['npos'],float); G=edificios(); T=STRtree(G); L=[shapely.LineString(e['c']) for e in E]; fijo=np.zeros(len(npos),bool)
    for e in E:
        if e['level']!=0 or e['cls'] in('motorway','trunk','primary','secondary') or e.get('rb'): fijo[[e['a'],e['b']]]=True
    es=[i for i,e in enumerate(E) if e['level']==0 and e['cls'] in CL and not e.get('rb') and L[i].length>3]; S={}; P=[]; NN=[]; off=[0]
    for i in es:
        n=max(3,int(np.ceil(L[i].length/2))); s=np.linspace(0,L[i].length,n+1); p=shapely.get_coordinates(shapely.line_interpolate_point(L[i],s)); S[i]=s; P.append(p); NN.append(normal(p)); off.append(off[-1]+n+1)
    P=np.vstack(P); NN=np.vstack(NN); o,an=objetivo(P,NN,G,T); log('muestras en calle estrecha',np.isfinite(o).sum(),'de',len(o),'· descentre p50 %.2f p90 %.2f'%tuple(np.nanpercentile(np.abs(o),[50,90])))
    # el ancho supuesto por clase tampoco cabe a veces: en las calles estrechas manda el hueco medido entre fachadas (y sin aparcamiento si no hay sitio)
    na=0
    for q,i in enumerate(es):
        t=an[off[q]:off[q+1]]; k=np.isfinite(t); e=E[i]
        if k.mean()<.3 or k.sum()<2: continue
        gp=float(np.percentile(t[k],15)); w=max(2.6,gp-.5)
        if w<e['w']-.05: na+=1; e['w']=round(w,1); e['pk']=0 if w<5.5 else e['pk']; e['lw']=min(e['lw'],round(w/max(1,e['lf']+e['lb']),2)); 
        e['sw']=min(e['sw'],round(max(0.,(gp-e['w'])/2),2))
    log('calles con el ancho ajustado al hueco',na)
    mueve(rd,es,S,NN,off,o,L,fijo,log)
    # comprobación: holgura del eje a la fachada antes y después, y extremos cosidos a sus nudos
    k=np.where(np.isfinite(an))[0]; e_=np.searchsorted(off,k,'right')-1; f=(k-np.array(off)[e_])/(np.diff(off)[e_]-1); p2=shapely.get_coordinates(np.array([shapely.line_interpolate_point(shapely.LineString(E[es[q]]['c']),u,normalized=True) for q,u in zip(e_,f)])); dd=lambda p:shapely.distance(shapely.points(p),G[T.nearest(shapely.points(p))]); a,b=dd(P[k]),dd(p2)
    log('a menos de 1,1 m de una fachada: antes %d después %d de %d muestras'%((a<1.1).sum(),(b<1.1).sum(),len(k)))
    cos=max(max(np.hypot(*(e['c'][0]-rd['npos'][e['a']])),np.hypot(*(e['c'][-1]-rd['npos'][e['b']]))) for e in E); log('descosido máximo en nudos %.3f'%cos); return rd
if __name__=='__main__':
    rd=pickle.load(open(sys.argv[1],'rb')); print('descosido de partida %.3f'%max(max(np.hypot(*(e['c'][0]-rd['npos'][e['a']])),np.hypot(*(e['c'][-1]-rd['npos'][e['b']]))) for e in rd['E'])); pickle.dump(centra(rd),open(sys.argv[2],'wb'))
