"""Explanación: ajusta el relieve de 2,5 m a las rasantes de 12_clearance.py (que lo lanza al acabar). Calzada y acera llanas de lado a lado; fuera, talud hasta el terreno."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,pickle,time,scipy.sparse as sp
from scipy.sparse.linalg import cg
from scipy.spatial import cKDTree
from geo import *; from suelo import P,NX,NY,DIR
T0=time.time(); log=lambda *a:print(f'[{time.time()-T0:5.1f}s] explana:',*a,flush=True)
B=np.load(DIR+'tendido25.npy').astype(np.float32); fijo=np.load(DIR+'fijo25.npy'); q=np.load(DIR+'rasantes.npz'); X,z,z0,SE,k,lv,ds,w,sw,D=[q[a] for a in('X','z','z0','SE','k','lv','ds','w','sw','D')]; X=X+np.column_stack([-D[:,1],D[:,0]])*q['des'][:,None]; w=np.where((k==0)&(q['des']!=0),q['anp'],w)      # autovías: eje y ancho de la plataforma de verdad
IMP=np.array([8,6,5,4,3,2.5,2,1.5,1.5,1.2,.8,1.2,.5,.4,.2,6])
a=np.where((SE[1:]==SE[:-1])&(lv[:-1]==0)&(k[:-1]!=14))[0]; A,V=X[a],X[a+1]-X[a]; L2=np.maximum((V**2).sum(1),1e-6); hw=w[a]/2; R1=hw+np.where(k[a]<9,np.maximum(sw[a],.8),.3)+.6; dif=np.abs(z[a]-z0[a]); R2=R1+3.5+np.minimum(8.,1.2*dif)
W=np.zeros(NX*NY); S=np.zeros(NX*NY); F=np.zeros(NX*NY,np.float32); FD=np.zeros(NX*NY,bool); m=np.ceil((2*R2+4.5)/P).astype(int)+1
for sz in np.unique(m):
    I=np.where(m==sz)[0]; o=np.arange(sz); paso=max(1,int(4e6/sz**2))
    for c in range(0,len(I),paso):
        s=I[c:c+paso]; mid=A[s]+V[s]/2; i0=np.ceil((mid[:,0]-X0+500)/P-(sz-1)/2).astype(int); j0=np.ceil((mid[:,1]-Y0+500)/P-(sz-1)/2).astype(int); e=(slice(None),None,None)
        i=i0[e]+o[None,None,:]; j=j0[e]+o[None,:,None]; x=X0-500+i*P-A[s,0][e]; y=Y0-500+j*P-A[s,1][e]; t=np.clip((x*V[s,0][e]+y*V[s,1][e])/L2[s][e],0,1); d=np.hypot(x-V[s,0][e]*t,y-V[s,1][e]*t)
        ok=(d<R2[s][e])&(i>=0)&(j>=0)&(i<NX)&(j<NY); g,_,_=np.where(ok); sg=s[g]; d=d[ok]; t=t[ok]; n=(np.broadcast_to(j,ok.shape)*NX+np.broadcast_to(i,ok.shape))[ok]; zz=z[a[sg]]*(1-t)+z[a[sg]+1]*t; p=IMP[k[a[sg]]]/(.3+np.maximum(0,d-hw[sg]))**4; f=np.clip((R2[sg]-d)/(R2[sg]-R1[sg]),0,1)
        np.add.at(W,n,p); np.add.at(S,n,p*zz); np.maximum.at(F,n,(f*f*(3-2*f)).astype(np.float32)); FD[n[(k[a[sg]]<9)&(d<hw[sg]+1.5)]]=True
log('franjas'); h=B.ravel().astype(np.float64); t=W>0; h[t]+=F[t]*(S[t]/W[t]-h[t]); fj=fijo.ravel(); h[fj]=B.ravel()[fj]
# --- repaso: que los triángulos que toca la calzada den la rasante en el eje y en los bordes
def tri(x,y):
    u=np.clip((x-X0+500)/P,0,NX-1.001); v=np.clip((y-Y0+500)/P,0,NY-1.001); i=u.astype(int); j=v.astype(int); u=u-i; v=v-j; n=j*NX+i; return np.column_stack([n,np.where(u>=v,n+1,n+NX),n+NX+1]).astype(np.int32),np.column_stack([1-np.maximum(u,v),np.abs(u-v),np.minimum(u,v)]).astype(np.float32)
g=np.where((lv==0)&((k<12)|(k==15)))[0]; N_=np.column_stack([-D[:,1],D[:,0]]); n=[];c=[];b=[];pw=[]; g_=g
for o,e,p in((0,0,1.),(-.45,0,1.),(.45,0,1.),(-.5,1.,.5),(.5,1.,.5),(-.25,0,.7),(.25,0,.7)):
    g=g_ if abs(o)!=.25 else g_[w[g_]>5]
    for av in(0,1):       # y a medio camino entre muestras
        s=g if not av else g[(g+1<len(z))&(SE[np.minimum(g+1,len(z)-1)]==SE[g])]; x=X[s]+N_[s]*(w[s]*o+np.sign(o)*e*np.minimum(np.where(k[s]<9,np.maximum(sw[s],.6),.2),2.))[:,None]; zt=z[s]
        if av: x=x+(X[s+1]-X[s])/2; zt=(z[s]+z[s+1])/2
        q1,q2=tri(x[:,0],x[:,1]); n.append(q1);c.append(q2);b.append(zt);pw.append(np.full(len(s),p)*np.where(k[s]<9,1.,.6)*np.sqrt(np.minimum(IMP[k[s]],4.)/2.5))
n=np.vstack(n);c=np.vstack(c);b=np.concatenate(b);pw=np.concatenate(pw); u=np.zeros(NX*NY,np.int32); u[n.ravel()]=1; us=np.where(u)[0]; u[us]=np.arange(len(us)); M=sp.csr_matrix((c.ravel(),u[n.ravel()],np.arange(0,3*len(b)+1,3,dtype=np.int32)),shape=(len(b),len(us))); del n,c,u; r=b-M@h[us]; log('muestras',len(b),'nudos',len(us),'· error antes p50 %.3f p99 %.3f'%tuple(np.percentile(np.abs(r),[50,99])))
# la corrección tiene que ser suave: donde se pisan calzadas con rasantes distintas (ramales sobre un paso inferior) el ajuste suelto dejaba el firme en dientes de sierra de medio metro
ix_=np.full(NX*NY,-1,np.int32); ix_[us]=np.arange(len(us)); L_=sp.csr_matrix((len(us),len(us)),dtype=np.float32)
for sal in(1,NX): v=us[(us+sal<NX*NY)]; a_,b_=ix_[v],ix_[v+sal]; o=b_>=0; a_,b_=a_[o],b_[o]; G_=sp.csr_matrix((np.r_[np.ones(len(a_)),-np.ones(len(a_))].astype(np.float32),(np.r_[np.arange(len(a_)),np.arange(len(a_))],np.r_[a_,b_])),shape=(len(a_),len(us))); L_=L_+G_.T@G_
del ix_
rob=1/(1+(r/.35)**2); Q2=sp.diags((pw*rob)**2); A_=(M.T@Q2@M+sp.identity(len(us),dtype=np.float32)*.02+L_*np.float32(.12)).tocsr().astype(np.float32); dx,_=cg(A_,M.T@(Q2@r),maxiter=120,rtol=1e-4,M=sp.diags(1/A_.diagonal())); h[us]+=dx; h[fj]=B.ravel()[fj]; r=b-M@h[us]; log('error después p50 %.3f p90 %.3f p99 %.3f p99.9 %.3f'%tuple(np.percentile(np.abs(r),[50,90,99,99.9])))
# --- el terreno no asoma por encima de un tablero (junto al estribo llega enrasado)
u=np.where((lv>0)[:-1]&(SE[1:]==SE[:-1]))[0]; f=(np.arange(4)+.5)/4; ex=(X[u][:,None]+(X[u+1]-X[u])[:,None]*f[None,:,None]).reshape(-1,2); ez=(z[u][:,None]+(z[u+1]-z[u])[:,None]*f[None]).ravel(); ei=np.repeat(u,4); K=cKDTree(ex)
rd=pickle.load(open(DIR+'roads.pkl','rb')); est=cKDTree(rd['npos'][[n for e in rd['E'] if e['level']>0 for n in(e['a'],e['b'])]]); H=h.reshape(NY,NX); gz=np.where(t,S/np.maximum(W,1e-30),1e9)
o=np.arange(-9,10); ci=np.round((ex[:,0]-X0+500)/P).astype(int); cj=np.round((ex[:,1]-Y0+500)/P).astype(int); i=np.unique(np.concatenate([(cj+a)*NX+ci+b for a in o for b in o])); i=i[(i>=0)&(i<NX*NY)]; pq=np.column_stack([X0-500+(i%NX)*P,Y0-500+(i//NX)*P])
d,ix=K.query(pq,k=16); lat=np.maximum(0,d-(w[ei[ix]]/2+np.minimum(sw[ei[ix]],1.8)+.6)); de=est.query(pq)[0]; cap=ez[ix]-.03-.32*np.clip((de[:,None]-5)/5,0,1)+lat*1.1; cap[lat>9]=1e9; cap[(k[ei[ix]]>8)&FD[i][:,None]]=1e9;      # la pasarela que arranca de una calle no le hunde el firme
cap=cap.min(1); ras=(F[i]>.98)&(np.abs(gz[i]-ez[ix[:,0]])<.5); cap=np.where(ras,np.where(lat[:,0]<=0,ez[ix[:,0]]-.02,1e9),cap); v=h[i]>cap; h[i[v]]=cap[v]; log('nudos que asomaban por un tablero',v.sum())
np.save(DIR+'ground25.npy',H.astype(np.float32)); np.save(DIR+'franja25.npy',(np.where(t,F,0).reshape(NY,NX)*255).astype(np.uint8)); np.save(DIR+'ground5.npy',H[::2,::2].astype(np.float32)); log('listo')
