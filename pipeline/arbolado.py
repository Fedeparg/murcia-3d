"""Arbolado de calle medido en la ortofoto: por cada acera, qué tramos cubre la copa, cuánto vuela sobre la calzada y qué altura da chm.npy; con eso se planta la hilera (paso, radio y altura) en su alcorque.
  python pipeline/arbolado.py copas [rx_ry…]  -> data/raw/copas/{rx}_{ry}.npz (máscara de copas a 0,5 m; sólo si cambia la ortofoto)
  python pipeline/arbolado.py                 -> data/raw/arbolado.npz (lo lee 21_ground.py con quita() y pone())
Lo medido en avenidas.json manda: esas calles no se tocan aquí."""
import sys,os,time,pickle,collections; sys.path.insert(0,'pipeline')
import numpy as np,shapely; from shapely import STRtree; from scipy import ndimage as ndi; from scipy.spatial import cKDTree
from geo import *
T0=time.time(); log=lambda *a:print(f'[{time.time()-T0:5.1f}s]',*a,flush=True); SAL='data/raw/arbolado.npz'
def copas(todo):
    import importlib; V=importlib.import_module('24_vegetacion'); ss,S,MG=V.ss,V.S,V.MG; os.makedirs('data/raw/copas',exist_ok=True); g=ndi.gaussian_filter
    for rx,ry in todo:
        f=f'data/raw/copas/{rx}_{ry}.npz'; ox,oy=X0+rx*1000,Y0+ry*1000; x0,y1=ox-MG,oy+1000+MG; n=int((1000+2*MG)/S); bx=shapely.box(x0,y1-n*S,x0+n*S,y1); a=V.foto(x0,y1,n); L=a.mean(-1); R,G,B=[g(a[...,c],1.6) for c in range(3)]; gR,gB,Ls=G-R,G-B,g(L,.9)
        xs=x0+(np.arange(n)+.5)*S; ys=y1-(np.arange(n)+.5)*S; cj,ci=max(0,int(Y1-y1)-2),max(0,int(x0-X0)-2)
        H=ndi.map_coordinates(np.array(V.chm[cj:int(Y1-y1+n*S)+4,ci:int(x0-X0+n*S)+4],np.float32),[np.repeat((Y1-ys-.5-cj)[:,None],n,1),np.repeat((xs-X0-.5-ci)[None],n,0)],order=1,mode='constant')
        import rasterio.features as rf; from rasterio.transform import Affine; q=V.G[V.TB.query(bx)]; bm=rf.rasterize([(z,1) for z in q],out_shape=(n,n),transform=Affine(S,0,x0,0,-S,y1),fill=0,dtype='uint8').astype(bool) if len(q) else np.zeros((n,n),bool)
        # mismas reglas que 24_vegetacion: verde frente a rojo y azul, oscuro frente al entorno, o alto en el modelo de copas
        verde=ss(-1.5,4.5,gR+.25*np.clip(gB,-6,14))*ss(-3.5,3.,gB); osc=ss(96,66,Ls)*(.35+.65*ss(5,-9,Ls-g(L,9))+.65*ss(76,56,Ls)).clip(0,1); alto=ss(1.6,3.2,H); T=verde*osc*(1-ss(3.5,-1.5,gB)*ss(62,46,Ls)*(1-alto*.8)); T=np.maximum(T,alto*verde*ss(118,92,Ls)); T=np.maximum(T,alto*ss(3.2,5.5,H)*ss(80,60,Ls)*.8); T[bm]=0
        M=T>.46; M=ndi.binary_opening(M)|ndi.binary_opening(T>.6); m=int(MG/S); c=lambda z:z[m:m+2000,m:m+2000][::-1]; np.savez_compressed(f,m=np.packbits(c(M)),s=np.packbits(c(Ls<50)),v=np.clip(c(g(gR,2.))[::4,::4]+128,0,255).astype(np.uint8),l=np.clip(c(Ls)[::4,::4],0,255).astype(np.uint8)); log(rx,ry,round(float(M.mean()),3))
class Copas:
    """máscara de copas de toda la ciudad, leída a trozos: en(x,y) -> copa, en sombra de edificio"""
    def __init__(o): o.c={}
    def reg(o,k):
        if k not in o.c:
            if len(o.c)>9: o.c.pop(next(iter(o.c)))      # sólo lo cercano: con tres procesos, todo junto no cabe en memoria
            f=f'data/raw/copas/{k[0]}_{k[1]}.npz'
            if os.path.exists(f): z=np.load(f); u=lambda q:np.unpackbits(z[q]).reshape(2000,2000).astype(bool); o.c[k]=(u('m'),u('s'),z['l'])
            else: o.c[k]=None
        return o.c[k]
    def lum(o,x,y):
        'claridad de la foto (malla de 2 m)'
        q=np.full(x.shape,120.); kx,ky=((x-X0)//1000).astype(int),((y-Y0)//1000).astype(int)
        for k in set(zip(kx.ravel().tolist(),ky.ravel().tolist())):
            r=o.reg(k); m=(kx==k[0])&(ky==k[1])
            if r is not None: q[m]=r[2][((y[m]-Y0)%1000/2).astype(int),((x[m]-X0)%1000/2).astype(int)]
        return q
    def en(o,x,y):
        x,y=np.asarray(x,float),np.asarray(y,float); M,S=np.zeros(x.shape,bool),np.zeros(x.shape,bool); kx,ky=((x-X0)//1000).astype(int),((y-Y0)//1000).astype(int)
        for k in set(zip(kx.ravel().tolist(),ky.ravel().tolist())):
            r=o.reg(k)
            if r is None: continue
            q=(kx==k[0])&(ky==k[1]); i=((x[q]-X0-1000*k[0])*2).astype(int).clip(0,1999); j=((y[q]-Y0-1000*k[1])*2).astype(int).clip(0,1999); M[q]=r[0][j,i]; S[q]=r[1][j,i]
        return M,S
def hash_(s):
    h=0
    for c in s: h=(h*31+ord(c))%1000003
    return h%1000/1000
# especie por calle, vista en fotos a pie de calle (una hoja de contacto por calle); el resto, por barrio y tamaño
CALLES={}
for sp,t in {14:'Avenida Abenarabi|Avenida Marina Española|Avenida Almirante Loaysa|Avenida Miguel de Cervantes|Calle Miguel de Unamuno|Calle Navegante Juan Fernández|Calle de la Olma|Calle Almirante Churruca|Paseo Virgen de la Fuensanta|Calle General Palarea|Calle Pina|Avenida de los Pinos|Calle de Ceuta',
    13:'Calle Mayor|Calle Pintor Sobejano|Ronda de Levante|Avenida Ciclista Mariano Rojas|Calle Mar Menor|Avenida Antonete Gálvez|Calle San Antón|Avenida de los Jerónimos|Avenida Pérez Urruti|Calle Pintor Molina Sánchez|Camino Viejo de Casillas|Ronda de Garay|Calle Obispo Frutos|Calle Maestro Javier Paulino Torres',
    16:'Avenida Primero de Mayo|Avenida Teniente Montesinos|Paseo de Garay',4:'Avenida Alto Atalayas',5:'Avenida de Alicante'}.items():
    for q in t.split('|'): CALLES[q]=sp
def especie(nom,r,H,W,x,y):
    """0 plátano · 2 naranjo · 8 jacaranda · 11 washingtonia · 13 morera · 14 tipuana · 16 melia · 4 pino (La Alberca)"""
    if nom in CALLES: return CALLES[nom]
    if H>8.5 and r<2.1: return 11
    if H<4.7 and r<2.1: return 2
    b=(int(x//400)*7919+int(y//400)*104729)%997/997.      # barrio: manzanas de 400 m
    u=hash_(nom) if nom else b; u=(u+.35*b)%1
    if r>3.5 and H>9: return 14 if u<.6 else 0 if u<.8 else 16
    if r>3.: return 13 if u<.5 else 14 if u<.8 else 8 if u<.9 else 16
    return 13 if u<.82 else 8 if u<.91 else 2 if H<5.4 else 16
def tramos(c,hueco,minimo):
    """tramos seguidos de True, cerrando huecos cortos"""
    c=ndi.binary_closing(np.pad(c,hueco),np.ones(hueco+1))[hueco:-hueco] if hueco else c; lb,n=ndi.label(c); return [(a[0].start,a[0].stop) for a in ndi.find_objects(lb) if a[0].stop-a[0].start>=minimo]
# hileras que la foto enseña y la máscara no (línea, paso, altura, radio, especie): Calle Mayor de La Alberca, moreras en las dos aceras
A_MANO=[([(9,-4817.5),(35,-4811),(66,-4805.5)],7,6.5,2.2,13),([(4,-4829.5),(26,-4822.3),(66,-4814.8)],7,6.5,2.2,13)]
def hileras():
    rd=pickle.load(open('data/raw/roads.pkl','rb')); E=rd['E']; LS=np.array([shapely.LineString(np.asarray(e['c'])[:,:2]) for e in E]); lev=np.array([e['level'] for e in E]); surf=np.array([e['surf'] for e in E]); w=np.array([e['w'] for e in E]); sw=np.array([e['sw'] for e in E]); rk=np.array([e['rank'] for e in E]); TE=STRtree(LS)
    import json; con={k for k,v in json.load(open('pipeline/avenidas.json')).items() if v.get('arbol')}; G=np.array(pickle.load(open('data/raw/blds2.pkl','rb'))['G']); TB=STRtree(G); chm=np.load('data/raw/chm.npy',mmap_mode='r'); K=Copas()
    alt=lambda x,y:chm[(Y1-y).astype(int).clip(0,chm.shape[0]-1),(x-X0).astype(int).clip(0,chm.shape[1]-1)]
    P=[]; Q=[]; km=0; kc=0
    for z,e in enumerate(E):
        if e['level'] or not e['urb'] or surf[z] or rk[z]<1 or w[z]<3.4 or w[z]>24 or e.get('av') in con or e['cls'] in('motorway','trunk','service') or e.get('link') or LS[z].length<10 or sw[z]<1.3: continue      # sin acera no hay hilera: esas copas son de las parcelas y se quedan como están
        L=LS[z].length; n=int(L); s=np.arange(n)+.5; p=shapely.get_coordinates(shapely.line_interpolate_point(LS[z],s)); a=shapely.get_coordinates(shapely.line_interpolate_point(LS[z],np.maximum(0,s-1.5))); b=shapely.get_coordinates(shapely.line_interpolate_point(LS[z],np.minimum(L,s+1.5))); d=b-a; d/=np.hypot(*d.T)[:,None]+1e-9; hw=w[z]/2; km+=L

        D={}
        for lado in(1,-1):
            N=np.column_stack([d[:,1],-d[:,0]])*lado; f=e['dl'] if lado<0 else e['dr']; f=float(f) if f else 16.; ac=max(sw[z],.6); t0=hw+min(1.,max(.55,ac*.42)); t=np.arange(.25,max(hw+ac,min(f-.3,hw+5))+.01,.5); X=p[:,None,0]+N[:,None,0]*t; Y=p[:,None,1]+N[:,None,1]*t; M,S=K.en(X,Y)
            tr=(t>hw-1.6)&(t<hw+max(ac,1.6)+.6); c=M[:,tr].mean(1)>.34
            D[lado]=(N,ac,t0,t,M,S,tr,c)
        for lado in D:
            N,ac,t0,t,M,S,tr,c=D[lado]; otro=D[-lado]; Z=K.lum(p[:,None,0]+N[:,None,0]*t,p[:,None,1]+N[:,None,1]*t); osc=ndi.uniform_filter1d(((Z[:,tr].min(1)<np.median(Z[:,t<hw*.55],1)*.84)&(Z[:,tr].min(1)<100)|(S[:,tr].mean(1)>.6)).astype(float),5)>.5; falta=False
            # acera en sombra de los bloques, donde la foto no distingue la copa: si enfrente hay hilera, aquí también (es lo corriente y así salen las calles en túnel)
            if otro[7].mean()>.35 and c.mean()<.6 and ac>1.3 and osc.mean()>.3: falta=True; c0=c; c=c|osc
            if not c.any(): continue
            # copa seguida desde el tronco hacia el eje y hacia la fachada
            i0=int(np.argmin(np.abs(t-t0))); dentro=np.zeros(n); fuera=np.zeros(n)
            for k in range(n):
                if not c[k] or (falta and not c0[k]): continue
                i=i0; h=0
                while i>=0 and h<3: h=0 if M[k,i] else h+1; i-=1
                dentro[k]=t0-t[min(i+h+1,len(t)-1)]+.25; i=i0; h=0
                while i<len(t) and h<3: h=0 if M[k,i] else h+1; i+=1
                fuera[k]=t[max(i-h-1,0)]-t0+.25
            R=tramos(c,3,3); tot=sum(v-u for u,v in R)
            # sombra de los bloques: si la hilera ya se ve en buena parte, el tramo oscuro entre dos copas también es hilera
            if tot>.25*n: c2=c.copy(); [c2.__setitem__(slice(R[i][1],R[i+1][0]),True) for i in range(len(R)-1) if R[i+1][0]-R[i][1]<22 and osc[R[i][1]:R[i+1][0]].mean()>.7]; R=tramos(c2,3,3)
            Mo=otro[4]; j0=int(np.argmin(np.abs(otro[3]-otro[2]))); fo=Mo[otro[7]]; ref=(np.clip(fo[:,:j0+1].sum(1).mean()*.5 if len(fo) else 2.,1.2,4.5),np.clip(fo[:,j0+1:].sum(1).mean()*.5 if len(fo) else 1.5,1.,3.5))
            for u,v in R:
                q=c[u:v]&(dentro[u:v]>0)
                if not q.any(): q=np.ones(v-u,bool); dentro[u:v]=ref[0]*.9; fuera[u:v]=ref[1]*.9
                di=np.percentile(np.clip(dentro[u:v][q],0,hw+1),65); fu=np.percentile(np.clip(fuera[u:v][q],0,6),65); l=v-u; W=di+fu; r=np.clip(max(W/2,di*.92),1.15,5.6); xy=p[u:v]+N[u:v]*t0; h=np.stack([alt(xy[:,0]-N[u:v,0]*g,xy[:,1]-N[u:v,1]*g) for g in(-1.5,0,1.5,3)],1).max(1); h=float(np.percentile(h,75))*1.1
                if l<W*.55 and l<4: continue
                solo=l<1.5*W; m=1 if solo else max(2,round(l/np.clip(.80*2*r,4.2,8.5))); paso=l/m; r=max(r,min(paso*.54,4.8)) if not solo else np.clip((l+W)/4,1.15,5); H=max(h,1.35*r+2.6,4.); H=min(H,15.); sp=especie(e['name'] or '',r,h if h>4 else H,W,*xy[len(xy)//2])
                kc+=l
                for g in range(m):
                    k=u+(g+.5)*paso-.5; k0=int(np.clip(k,0,n-1)); x,y=p[k0]+N[k0]*t0; P.append([x,y,H,r,sp,z,lado])
            Q.append(shapely.LineString(p[::max(1,min(4,n-1))]+N[::max(1,min(4,n-1))]*(hw+ac)/2).buffer((hw+ac)/2+.7,cap_style='flat') if n>5 else shapely.Point(0,0).buffer(.01))
    for q in P:      # avenida del Malecón: washingtonias altas en la mediana (entre las dos calzadas) y ficus en la acera del jardín
        if 250<q[0]<560 and -270<q[1]<-150 and E[q[5]]['name'] in('Calle Pintor Sobejano','Plano de San Francisco') and E[q[5]]['one']:
            a=LS[q[5]].interpolate(LS[q[5]].project(shapely.Point(q[:2]))); d=max(np.hypot(q[0]-a.x,q[1]-a.y),.1); f=shapely.Point(a.x+(q[0]-a.x)*13/d,a.y+(q[1]-a.y)*13/d); m=any(E[j]['one'] and E[j]['name'] in('Calle Pintor Sobejano','Plano de San Francisco') and j!=q[5] for j in TE.query(shapely.LineString([q[:2],f]),predicate='intersects'))
            if m: q[2:5]=(14.5,2.,11)
            elif q[1]<a.y: q[2:5]=(max(q[2],10.5),max(q[3],4.2),6)
    for l,paso,H,r,sp in A_MANO:
        l=shapely.LineString(l)
        for q in np.arange(paso/2,l.length,paso):
            a=l.interpolate(q); z=TE.query_nearest(a)[0]; b=LS[z].interpolate(LS[z].project(a)); d=max(a.distance(b),.1); f=max(1.,(w[z]/2+.75)/d); P.append((b.x+(a.x-b.x)*f,b.y+(a.y-b.y)*f,H,r,sp,z,0))      # como poco, en el bordillo
    P=np.array(P,float); log('hileras: calles',round(km/1000),'km, bajo copa',round(kc/1000,1),'km de acera; árboles',len(P))
    # la acera dibujada como senda propia (OSM) no puede tragarse la hilera: el alcorque va a su lado de la calzada o, si no cabe, al otro
    kq=np.where((lev==0)&(surf!=0)&(surf!=1))[0]; TQ=STRtree(shapely.buffer(LS[kq],w[kq]/2+.38)); mv=0
    for i,j in np.unique(TQ.query(shapely.points(P[:,:2]),predicate='within').T,axis=0) if len(kq) else []:
        q=P[i]; z=int(q[5]); a=shapely.Point(q[:2]); b=LS[z].interpolate(LS[z].project(a)); d=max(a.distance(b),.1); u=np.array([a.x-b.x,a.y-b.y])/d; m=kq[j]; c=LS[m].distance(shapely.Point(b.x,b.y)); hs=w[m]/2+.42
        for t in(c-hs,c+hs):
            if t>=w[z]/2+.5 and t<d+3.2: P[i,:2]=b.x+u[0]*t,b.y+u[1]*t; mv+=1; break
    log('apartados de una senda',mv)
    # fuera de casas, de la calzada de otras calles y de otro tronco; variación suave de altura y copa
    pt=shapely.points(P[:,:2]); mal=np.zeros(len(P),bool); mal[TB.query(shapely.buffer(pt,.7),predicate='intersects')[0]]=True; ok=(lev==0)&(surf==0)&(rk>=1); k=np.where(ok)[0]; T=STRtree(shapely.buffer(LS[k],w[k]/2+.35)); mal[T.query(pt,predicate='within')[0]]=True; P=P[~mal]
    o=np.argsort(-P[:,3]); P=P[o]; t=cKDTree(P[:,:2]); v=np.ones(len(P),bool)
    for i in range(len(P)):
        if v[i]:
            for j in t.query_ball_point(P[i,:2],max(2.6,P[i,3]*.95)):
                if j>i: v[j]=False
    P=P[v]; g=np.random.default_rng(7); P[:,2]*=g.uniform(.9,1.08,len(P)); P[:,3]*=g.uniform(.93,1.08,len(P)); log('quedan',len(P),'especies',dict(collections.Counter(P[:,4].astype(int).tolist())),'radio medio',P[:,3].mean().round(2),'alto',P[:,2].mean().round(2))
    np.savez_compressed(SAL,p=P,c=canas(K,LS,lev,w,TB),l=pinos(K),q=np.array([shapely.to_wkb(z) for z in Q],object)); return P,E
CANAS_FOTO=[[(-943,1408),(-936,1388),(-928,1372)]]      # talud de la salida a Reina Sofía
def canas(K,LS,lev,w,TB):
    """cañaverales: sólo en las orillas de acequias, azarbes y ramblas de verdad (water.parquet) y sólo donde la ortofoto enseña una franja verde y oscura"""
    import pyarrow.parquet as pq; urb=np.load('data/raw/urban5.npy',mmap_mode='r'); pr=lambda g:shapely.transform(g,lambda a:np.column_stack(fwd(a[:,0],a[:,1]))); C=[]; g=np.random.default_rng(5); km=0
    for x in pq.read_table('data/raw/water.parquet',columns=['class','geometry','level']).to_pylist():
        if x['class'] not in('ditch','canal','drain','stream') or (x['level'] or 0)<0: continue
        l=pr(shapely.from_wkb(x['geometry']))
        if l.geom_type!='LineString' or l.length<12: continue
        n=int(l.length/1.9); s=(np.arange(n)+.5)*1.9; p=shapely.get_coordinates(shapely.line_interpolate_point(l,s)); b=shapely.get_coordinates(shapely.line_interpolate_point(l,np.minimum(l.length,s+1)))-p; b/=np.hypot(*b.T)[:,None]+1e-9; N=np.column_stack([b[:,1],-b[:,0]]); km+=l.length
        t=np.arange(-6,6.1,1.); M,_=K.en(p[:,None,0]+N[:,None,0]*t,p[:,None,1]+N[:,None,1]*t); f=ndi.uniform_filter1d(M.astype(float),5,axis=0); ruido=np.sin(p[:,0]*.031+2*np.sin(p[:,1]*.017))
        for lado in(-1,1):
            m=f[:,(t*lado>=0)&(t*lado<=4)].mean(1); k=np.where((m>.45)&(ruido>-.6)&(g.random(n)<.85))[0]
            if len(k): o=g.uniform(1.1,2.6,len(k)); q=p[k]+N[k]*(lado*o)[:,None]+b[k]*g.uniform(-.7,.7,len(k))[:,None]; C.append(np.column_stack([q,g.uniform(2.6,4.4,len(k))*np.clip(.7+.5*m[k],.8,1.1),g.uniform(1.0,1.5,len(k)),np.full(len(k),15.)]))
    for a in CANAS_FOTO:      # cañaverales vistos en foto que no van junto a un cauce dibujado
        l=shapely.LineString(a); n=int(l.length/.8); q=shapely.get_coordinates(shapely.line_interpolate_point(l,(np.arange(n)+.5)*.8))+g.uniform(-1.6,1.6,(n,2)); C.append(np.column_stack([q,g.uniform(3.2,4.8,n),g.uniform(1.,1.5,n),np.full(n,15.)]))
    C=np.vstack(C); i=((C[:,0]-X0+500)//5).astype(int); j=((C[:,1]-Y0+500)//5).astype(int); d=(i>=0)&(j>=0)&(i<urb.shape[1])&(j<urb.shape[0]); C=C[d]; u_=np.asarray(urb)[j[d],i[d]].astype(bool); pt=shapely.points(C[:,:2]); mal=np.zeros(len(C),bool); mal[TB.query(shapely.buffer(pt,np.where(u_,9.,2.)),predicate='intersects')[0]]=True; k=np.where(lev==0)[0]; mal[STRtree(shapely.buffer(LS[k],w[k]/2+1.3)).query(pt,predicate='within')[0]]=True; C=C[~mal]; log('acequias',round(km/1000),'km; cañas',len(C)); return C
# La Alberca: especie y altura por rincones, vistas en fotos de calle (x0,y0,x1,y1, especie, altura mínima y máxima)
ZONAS=[(684,-4762,732,-4712,14,12,14),(74,-4840,86,-4817,6,8.6,11),(0,-4826,74,-4804,13,6,7),(545,-4778,665,-4735,5,8,10),(170,-4801,283,-4765,4,7,11),(283,-4801,300,-4765,5,9,11),(-700,-4800,-610,-4775,14,4,5)]
ZONAS+=[(1036,-142,1086,-84,2,3.2,3.9)]      # plaza de los Apóstoles: naranjos bajos que no tapan la Catedral (foto a pie de calle)
# rodales vistos en foto a pie de calle: caja y reparto de especies (especie, parte, alto mínimo y máximo, radio de copa mínimo y máximo)
RODALES=[((1601,-1609,1638,-1588),[(1,1,7.5,11,2.3,2.9)]),((1612,-1647,1653,-1620),[(1,1,7,10.5,2.3,2.9)]),        # isletas de la Ronda Sur con Ronda de Garay: datileras
    ((1955,-1200,2034,-1112),[(4,.72,9,12,2.4,3.6),(11,.28,9,13,1.5,1.9)]),((1955,-1112,2047,-1080),[(4,.72,9,12,2.4,3.6),(11,.28,9,13,1.5,1.9)]),        # pinar con washingtonias junto a la Ronda Sur
    ((-1154,1428,-1112,1495),[(15,.62,3.6,4.8,1.3,1.7),(11,.38,10,15,1.5,1.9)])]        # lazo de la A-30: cañas y washingtonias
CICAS=[(832.5,825.3),(816.3,819.1),(812.6,802.6),(827,790.7),(842.5,795.2),(846.8,813.9)]      # las de la fuente circular las dibuja lm_circular.js
SOLOS=[(933,255,19.,9.,6)]      # ejemplares contrastados con foto, uno a uno: el ficus centenario de Santo Domingo
FUERA=[(x-3.2,y-3.2,x+3.2,y+3.2) for x,y in CICAS]+[(925.5,247.5,940.5,260)]+[(714,-287,741,-266)]      # escalinata del Puente de los Peligros: ahí no hay árboles ni arbustos
LADERA=(-900,-6200,1100,-5700)      # pinar continuo de fondo: se rellena con pinos donde la ortofoto es copa y no hay árbol
def pinos(K):
    a,b,c,d=LADERA; g=np.random.default_rng(3); X,Y=np.meshgrid(np.arange(a,c,5.),np.arange(b,d,5.)); X=X.ravel()+g.uniform(-1.8,1.8,X.size); Y=Y.ravel()+g.uniform(-1.8,1.8,Y.size); chm=np.load('data/raw/chm.npy',mmap_mode='r'); h=np.array(chm[int(Y1-d)-3:int(Y1-b)+3,int(a-X0)-3:int(c-X0)+3])[(Y1-Y-int(Y1-d)+3).astype(int),(X-X0-int(a-X0)+3).astype(int)]; m=K.en(X,Y)[0]&(h>3.); n=m.sum(); return np.column_stack([X[m],Y[m],np.clip(h[m]*1.15,4.5,11)*g.uniform(.92,1.1,n),g.uniform(2.2,3.1,n),np.full(n,4.)])
class Hileras:
    """lo que usa 21_ground.py: calle(TT,caja) quita lo suelto de las aceras medidas y pone las hileras; caen en la región en la que tienen el tronco"""
    def __init__(o): z=np.load(SAL,allow_pickle=True); o.P=z['p']; o.C=z['c']; o.L=z['l']; o.kc=cKDTree(o.C[:,:2]); o.Q=shapely.from_wkb(z['q']); o.T=STRtree(o.Q); o.k=cKDTree(o.P[:,:2])
    def calle(o,TT,caja):
        a,b,c,d=caja.bounds; T=np.array(TT,float).reshape(-1,5); v=np.ones(len(T),bool)
        if len(T): dk,ik=o.k.query(T[:,:2]); fr=np.zeros(len(T),bool); fr[o.T.query(shapely.points(T[:,:2]),predicate='within')[0]]=True; v&=~(fr&(dk<np.maximum(4.5,1.2*o.P[ik,3]+.35*T[:,3]))); v&=~(dk<np.maximum(2.4,o.P[ik,3]*1.15)); ce=(dk<11)&(T[:,3]<4.5)&~((T[:,4]==1)&(T[:,2]>7)); T[ce,4]=o.P[ik[ce],4];     # lo suelto pegado a una hilera es de su misma especie
        if len(T): v&=~((o.kc.query(T[:,:2])[0]<1.8)&(T[:,2]<5))
        q=o.P[(o.P[:,0]>=a)&(o.P[:,0]<c)&(o.P[:,1]>=b)&(o.P[:,1]<d)][:,:5].copy(); q[:,4]+=np.where(np.isin(q[:,4],(0,1,6,8,9)),32,0); den=lambda Z,a,b,c,d:(Z[:,0]>=a)&(Z[:,0]<c)&(Z[:,1]>=b)&(Z[:,1]<d)
        def zona(T):
            for x0,y0,x1,y1,e,h0,h1 in ZONAS:
                k=den(T,x0,y0,x1,y1)&(T[:,4]!=1)&(T[:,3]>.9 if e!=2 else True)
                if e==5: k&=(np.arange(len(T))%5<3); T[k,3]=np.minimum(T[k,3],1.1)      # ciprés en grupos, con pino y olivo entre medias
                if e==2: T[k,3]=np.minimum(T[k,3],1.35)
                T[k,2]=np.clip(T[k,2],h0,h1); T[k,4]=e+32 if e in(0,1,6,8,9) else e
        if len(T): zona(T)
        if len(T): o.margen(T,a,b)
        for (x0,y0,x1,y1),R in RODALES:
            for j in np.flatnonzero(den(T,x0,y0,x1,y1)&(T[:,3]>.8)) if len(T) else []:
                u,h,g=[((T[j,0]*a_+T[j,1]*b_)*43.7)%1 for a_,b_ in((1.31,.77),(.61,1.9),(2.3,.37))]
                for e,q_,h0,h1,r0,r1 in R:
                    u-=q_
                    if u<=0 or e==R[-1][0]: T[j,2:]=h0+(h1-h0)*h,r0+(r1-r0)*g,e+(32 if e in(0,1,6,8,9) else 0); v[j]=True; break
        if len(T):      # el vuelo de altura no ve bien las palmeras: en las calles, ninguna adulta baja de 7 m
            j=(T[:,4]==1)&(T[:,2]<7)&(T[:,3]>1.7); T[j,2]=7.2+((T[j,0]*7.3+T[j,1]*3.1)%1)*4
        if len(q): zona(q)
        L=o.L[den(o.L,a,b,c,d)]
        if len(L) and len(T): L=L[cKDTree(T[:,:2]).query(L[:,:2])[0]>4.2]; T=np.vstack([T,L]); v=np.r_[v,np.ones(len(L),bool)]
        n=o.C[(o.C[:,0]>=a)&(o.C[:,0]<c)&(o.C[:,1]>=b)&(o.C[:,1]<d)]; T=np.vstack([Z.reshape(-1,5) for Z in(T[v],q,n)]); T=np.vstack([T,o.relleno(T,a,b)])
        return [(x,y,h,r_,e+32) for x,y,h,r_,e in SOLOS if a<=x<c and b<=y<d]+[tuple(z) for z in T if not any(x0<z[0]<x1 and y0<z[1]<y1 for x0,y0,x1,y1 in FUERA)]
    autov=None
    def margen(o,T,a,b):
        """en los márgenes de la autovía, sobre terreno sin cultivar, lo que hay en las fotos es pino carrasco, retama y lentisco, con algún eucalipto; nada de naranjos ni palmeras sueltas"""
        f=f'data/raw/cubierta/{int((a-X0+1)//1000)}_{int((b-Y0+1)//1000)}.npz'
        if o.autov is None or not os.path.exists(f) or not len(o.autov[1]): return
        C=np.load(f)['suelo']; q=np.isin(ndi.uniform_filter(np.isin(C,(0,9,11,12)).astype(np.float32),15)>.55,True); c=q[(T[:,1]-b).astype(int).clip(0,999),(T[:,0]-a).astype(int).clip(0,999)]; K,L_,w=o.autov; (ia,ib),dd=K.query_nearest(shapely.points(T[:,:2]),max_distance=95,return_distance=True,all_matches=False); d=np.full(len(T),999.); d[ia]=dd-w[ib]/2
        j=np.flatnonzero(c&(d<75)&~((T[:,4]==1)&(T[:,2]>8.5))&(T[:,4]<11)); u=((T[j,0]*1.31+T[j,1]*.77)*43.7)%1; g=(T[j,3]>1.9)|(T[j,2]>4.6)
        T[j,4]=np.where(g,np.where(u<.74,4,np.where(u<.84,10,np.where(u<.93,6+32,7))),np.where(u<.46,4,np.where(u<.80,12,np.where(u<.90,9+32,7)))); k=j[T[j,4]==12]; T[k,2]=np.minimum(T[k,2],1.4+u[T[j,4]==12]); k=j[T[j,4]==4]; xi=(T[k,0]-X0).astype(int); yi=(Y1-T[k,1]).astype(int); hc=np.max([o.chm_()[np.clip(yi+t,0,15499),np.clip(xi+u_,0,9999)] for t in(-1,0,1) for u_ in(-1,0,1)],0); T[k,2]=np.where(hc>1.5,np.clip(hc*1.06,1.15*T[k,3]+.8,16),np.maximum(T[k,2],1.5*T[k,3]+1.2)); k=j[(T[j,4]==4)&(T[j,2]<6.6)]; T[k,4]=21+32; T[k,2]=np.minimum(T[k,2],T[k,3]*1.9+1)      # 21: pino joven, vestido hasta el suelo
    vias=None      # (árbol de ejes, ejes, ancho): lo pone 21_ground.py
    def relleno(o,T,a,b):
        """manchas verdes de la ortofoto que se han quedado sin ningún árbol: a menos de 60 m de una calle se llenan de matas y pinos bajos, que es lo que hay en taludes y ribazos"""
        rx,ry=int((a-X0+1)//1000),int((b-Y0+1)//1000); q=CO_.reg((rx,ry)); f=f'data/raw/cubierta/{rx}_{ry}.npz'; no=np.zeros((0,5))
        if q is None or o.vias is None or not os.path.exists(f): return no
        M=q[0].copy(); C=np.load(f)['suelo']; yy,xx=np.mgrid[-14:15,-14:15]
        for x,y,_,r,_e in T: i,j=int((x-a)*2),int((y-b)*2); r=min(r*2.3,14); j0,j1,i0,i1=max(0,j-14),min(2000,j+15),max(0,i-14),min(2000,i+15); M[j0:j1,i0:i1]&=~((xx**2+yy**2<=r*r)[j0-j+14:j1-j+14,i0-i+14:i1-i+14])
        M&=np.kron(np.isin(C,(0,5,6,8,9,11,12)),np.ones((2,2),bool)); M=ndi.binary_opening(M,iterations=2); D=ndi.distance_transform_edt(M); rg=np.random.default_rng(rx*100+ry); j,i=np.nonzero(M); 
        if not len(j): return no
        k=np.argsort(-D[j,i]-rg.random(len(j))*1.5); j,i=j[k],i[k]; ocu=np.zeros(M.shape,bool); P=[]
        for u,v_ in zip(j.tolist(),i.tolist()):
            if ocu[u,v_]: continue
            P.append((a+v_/2+.25,b+u/2+.25)); ocu[max(0,u-4):u+5,max(0,v_-4):v_+5]=True
        P=np.array(P); K,L_,w=o.vias; g=shapely.points(P); (ia,ib),dd=K.query_nearest(g,max_distance=70,return_distance=True,all_matches=False); d=np.full(len(P),99.); d[ia]=dd-w[ib]/2; ok=(d<60)&(d>1.6); P=P[ok]; n=len(P)
        if not n: return no
        x=((P[:,0]-X0)).astype(int); y=(Y1-P[:,1]).astype(int); H=np.max([o.chm_()[np.clip(y+t,0,15499),np.clip(x+u,0,9999)] for t in(-1,0,1) for u in(-1,0,1)],0); u=rg.random(n); e=np.where(H>2.6,21,np.where(u<.40,12,np.where(u<.62,9,np.where(u<.80,21,7)))); alt=np.where(H>2.6,H*1.05,np.select([e==12,e==9,e==21],[1.3+.9*rg.random(n),1.7+rg.random(n),2.6+1.6*rg.random(n)],2.4+rg.random(n)))
        for (x0,y0,x1,y1),R in RODALES:
            if any(z[0]==15 for z in R): m=(P[:,0]>x0-3)&(P[:,0]<x1+3)&(P[:,1]>y0-3)&(P[:,1]<y1+3); e=np.where(m,15,e); alt=np.where(m,3.4+1.4*u,alt)
        return np.column_stack([P,alt.clip(1,14),np.where(e==21,1.75,1.45)*rg.uniform(.85,1.2,n),e+np.where((e==9)|(e==21),32,0)])
    def chm_(o):
        if getattr(o,'_h',None) is None: o._h=np.load('data/raw/chm.npy',mmap_mode='r')
        return o._h
CO_=Copas()
if __name__=='__main__':
    if sys.argv[1:2]==['copas']:
        a=[tuple(map(int,s.split('_'))) for s in sys.argv[2:]]
        if not a:
            E=pickle.load(open('data/raw/roads.pkl','rb'))['E']; C=collections.Counter()
            for e in E:
                if e["level"]==0: p=np.asarray(e["c"])[len(e["c"])//2]; C[(int((p[0]-X0)//1000),int((p[1]-Y0)//1000))]+=e['len']
            a=[k for k,v in C.most_common() if v>1500 and 0<=k[0]<10 and 0<=k[1]<15]; log(len(a),'regiones')
        copas(a)
    else: hileras()
