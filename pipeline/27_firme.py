"""Firme y baldosa por tramo, deducidos de la ortofoto PNOA (IGN, CC BY 4.0) y corregidos a mano con fotos (pipeline/firme_fotos.json) -> app/data/firme.bin, 2 bytes por arista de graph.bin.
  python pipeline/27_firme.py baja    teselas z19 (~0,23 m) sólo donde hay aceras, una cada ~90 m de calle -> data/raw/pnoa19
  python pipeline/27_firme.py mide    vuelve a medir las aceras (1 min) -> data/raw/lab/firme.pkl
  python pipeline/27_firme.py         clasifica y escribe. El índice es la arista de graph.bin: si cambian 10 o 22 hay que relanzarlo.
Byte 0: tipo de acera (0 sin dato · 1 crema con cenefa roja · 2 rojiza · 3 gris de pastilla · 4 adoquín gris · 5 crema lisa · 6 hormigón · 7 gris azulado con franjas azules) + 8 × firme (0 asfalto · 1 hormigón · 2 tierra · 3 grava)
Byte 1: tono del asfalto en la ortofoto (0 oscuro … 255 claro)"""
import sys,os,io,math,json,time,pickle,threading; sys.path.insert(0,'pipeline')
import numpy as np,shapely; from PIL import Image; from geo import *; from pack import *; import pnoa
E=pickle.load(open('data/raw/roads.pkl','rb'))['E']; T0=time.time(); D='data/raw/pnoa19'; li=lambda c:np.where(c/255<.04045,c/255/12.92,((np.maximum(c,0)/255+.055)/1.055)**2.4)
cl=np.array([e['cls'] for e in E]); surf=np.array([e['surf'] for e in E]); w=np.array([e['w'] for e in E]); sw=np.array([e['sw'] for e in E]); lev=np.array([e['level'] for e in E]); urb=np.array([e['urb'] for e in E]); nom=np.array([e['name'] for e in E],object); sf=np.array([e['sf'] for e in E]); mid=np.array([e['c'][len(e['c'])//2][:2] for e in E])
dentro=(mid[:,0]>X0)&(mid[:,0]<X1)&(mid[:,1]>Y0)&(mid[:,1]<Y1)
AC=(lev==0)&dentro&(((surf==0)&(sw>.9)&(cl!='motorway'))|(surf==2)|((surf==1)&(w>1.4)&urb))          # tramos con acera
def secciones(i,paso):
    c=E[i]['c'][:,:2]; d=np.diff(c,axis=0); L=np.hypot(*d.T); s=np.r_[0,np.cumsum(L)]; n=max(1,int(s[-1]/paso)); t=(np.arange(n)+.5)/n*s[-1]; j=np.clip(np.searchsorted(s,t)-1,0,len(L)-1); u=d[j]/np.maximum(L[j],1e-6)[:,None]; return c[j]+u*(t-s[j])[:,None],np.column_stack([-u[:,1],u[:,0]])
def px19(p): u,v=pnoa.px(p[:,0],p[:,1]); return u*2,v*2
if sys.argv[1:]==['baja']:
    import requests; from concurrent.futures import ThreadPoolExecutor
    os.makedirs(D,exist_ok=True); q=np.concatenate([secciones(i,90)[0] for i in np.where(AC)[0]]); u,v=px19(q); todo=sorted({(int(a)>>8,int(b)>>8) for a,b in zip(u,v)}); todo=[t for t in todo if not os.path.exists(f'{D}/{t[0]}_{t[1]}.jpg')]; print(len(todo),'teselas',flush=True); H=threading.local()
    def get(t):
        if not hasattr(H,'s'): H.s=requests.Session(); H.s.headers['User-Agent']='murcia3d-pipeline/1.0'
        for k in range(4):
            try:
                r=H.s.get(f'https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/19/{t[0]}/{2**19-1-t[1]}.jpeg',timeout=25)
                if r.status_code==200: f=f'{D}/{t[0]}_{t[1]}.jpg'; open(f+'.p','wb').write(r.content); os.replace(f+'.p',f); return 1
                if r.status_code in(429,503): time.sleep(5*(k+1)); continue
                return 0
            except Exception: time.sleep(1+k)
        return 0
    with ThreadPoolExecutor(6) as ex: print('bajadas',sum(ex.map(get,todo)),round(time.time()-T0),'s')
    sys.exit()
import functools
@functools.lru_cache(1500)
def tesela(i,j):
    f=f'{D}/{i}_{j}.jpg'; return np.asarray(Image.open(f).convert('RGB')) if os.path.exists(f) else None
def color19(p):
    u,v=px19(p); u=np.floor(u).astype(int); v=np.floor(v).astype(int); o=np.full((len(u),3),np.nan); k=(u>>8)*1000003+(v>>8); s=np.argsort(k,kind='stable'); c=np.flatnonzero(np.r_[True,np.diff(k[s])>0,True])
    for a,b in zip(c,c[1:]):
        m=s[a:b]; f=m[0]; t=tesela(int(u[f]>>8),int(v[f]>>8))
        if t is not None: o[m]=t[v[m]&255,u[m]&255]
    return o
G=np.array(pickle.load(open('data/raw/blds2.pkl','rb'))['G']); TB=shapely.STRtree(G)
LAB='data/raw/lab/firme.pkl'
if sys.argv[1:]==['mide'] or not os.path.exists(LAB):
    # --- aceras: perfil transversal cada 1,5 m desde medio metro antes del bordillo hasta la fachada, a 25 cm; se quitan sombra, verde, coches y edificios
    OF=np.arange(-.5,4.8,.25)
    def mide(L): # por lotes de aristas: cabe en memoria
        P=[];O=[];Q=[]
        for i in L:
            q,n=secciones(i,1.5)
            for sg in(1,-1):
                P.append(q[:,None]+n[:,None]*(sg*(w[i]/2+OF if surf[i]==0 else OF[:len(OF)]*(w[i]/2/OF[-1])))[None,:,None]); O.append(np.full(len(q),i)); Q.append(np.repeat([OF>max(sw[i],1.2)+1.2 if surf[i]==0 else OF<0],len(q),0))
        P=np.concatenate(P);O=np.concatenate(O);Q=np.concatenate(Q); C=color19(P.reshape(-1,2)).reshape(P.shape[0],-1,3); hay=np.isfinite(C[:,8,0]); P,O,Q,C=P[hay],O[hay],Q[hay],C[hay]
        b=np.zeros(P.shape[0]*P.shape[1],bool); b[TB.query(shapely.points(P.reshape(-1,2)),predicate='dwithin',distance=.5)[0]]=True; b=b.reshape(P.shape[:2]); Y=C.mean(-1); l=li(C); rg=l[...,0]/np.maximum(l[...,1],1e-4); bg=l[...,2]/np.maximum(l[...,1],1e-4)
        mal=Q|b|~np.isfinite(Y)|(Y<80)|(Y>236)|(rg<.93)
        rojo=~mal&(rg>1.22)&(bg>.68)&(bg<1.05)&(rg<2.1); tierra=~mal&(rg>1.12)&(bg<=.68); claro=~mal&~rojo&(Y>150); crema=claro&(rg>1.04)&(bg<.88); val=~mal
        m=val.sum(1)>=3
        fr=dict(rojo=(rojo.sum(1)*.25)[m],crema=(crema.sum(1)/val.sum(1).clip(1))[m],claro=(claro.sum(1)/val.sum(1).clip(1))[m],tierra=(tierra.sum(1)/val.sum(1).clip(1))[m],luz=np.nanmedian(np.where(val,Y,np.nan)[m],1),ancho=(val.sum(1)*.25)[m]); return O[m],fr
    T_=np.where(AC)[0]; r=[mide(T_[k:k+2500]) for k in range(0,len(T_),2500)]; O=np.concatenate([a for a,_ in r]); fr={k:np.concatenate([f[k] for _,f in r]) for k in r[0][1]}; print(len(O),'secciones',round(time.time()-T0),'s')
    s=np.argsort(O,kind='stable'); O=O[s]; fr={k:v[s] for k,v in fr.items()}
    N={}
    for i in np.where(AC)[0]: N.setdefault((nom[i] or f'#{i}',surf[i]),[]).append(i)
    F={}
    for k,L in N.items():
        L=np.array(L); q=mid[L]
        for i in L:
            z=L[np.hypot(*(q-mid[i]).T)<130]; x=np.concatenate([np.arange(np.searchsorted(O,j),np.searchsorted(O,j,'right')) for j in z])
            if len(x)>=10: F[i]=dict(n=len(x),rojo=float(np.mean(fr['rojo'][x]>.6)),anch=float(np.mean(np.minimum(fr['rojo'][x]/fr['ancho'][x],1))),**{h:float(np.mean(fr[h][x])) for h in('crema','claro','tierra')},luz=float(np.median(fr['luz'][x])))
    pickle.dump(F,open(LAB,'wb')); print('tramos con medida',len(F),'de',AC.sum(),round(time.time()-T0),'s')
F=pickle.load(open(LAB,'rb'))
# --- tipo de acera. Umbrales contrastados con ~40 calles vistas en foto (aciertan unas dos de cada tres; los fallos conocidos van en firme_fotos.json)
sem=lambda s:sum(ord(c)*(i*7+3) for i,c in enumerate(s))
def tipo(f,s):
    if f['rojo']>=.15: return 2 if f['anch']>=.11 or f['rojo']>=.30 else 1
    if f['claro']>=.35: return 5 if f['crema']/max(f['claro'],.01)>.45 else 6
    if f['rojo']>=.07: return 1
    return 3+s%2
fo=json.load(open('pipeline/firme_fotos.json')); ac=np.zeros(len(E),np.uint8)
for i,f in F.items(): ac[i]=tipo(f,sem(nom[i] or str(i)))
falta=np.where(AC&(ac==0))[0]; con=np.where(ac>0)[0]; from scipy.spatial import cKDTree; KT=cKDTree(mid[con]); d,j=KT.query(mid[falta],k=9,distance_upper_bound=400)
for i,a,b in zip(falta,d,j):       # sin medida (arbolado, sombra): la de su misma calle o, si no, la más común alrededor
    b=con[b[np.isfinite(a)]]; m=[k for k in b if nom[k] and nom[k]==nom[i]]; v=ac[m[:3]] if m else ac[b]; ac[i]=np.bincount(v).argmax() if len(v) else 1
for i in np.where(AC)[0]:
    if nom[i] in fo: ac[i]=fo[nom[i]]
ve={n for i in np.where(AC&(ac==7))[0] for n in(E[i]['a'],E[i]['b'])}      # los ramales sin nombre que salen del paseo, igual que él
for i in np.where((lev==0)&np.isin(surf,(1,2)))[0]:
    if (not nom[i] or nom[i] in fo and fo[nom[i]]==7) and (E[i]['a'] in ve or E[i]['b'] in ve): ac[i]=7
# --- firme de la calzada en la ortofoto z18: tres puntos por sección, sin sombra ni copas
P=[];O=[]
for i in np.where((lev==0)&np.isin(surf,(0,12)))[0]:
    q,n=secciones(i,3)
    for o in(0,-.2,.2): P.append(q+n*o*w[i]); O.append(np.full(len(q),i))
P=np.concatenate(P);O=np.concatenate(O); C=pnoa.sample(P[:,0],P[:,1]); Y=C.mean(-1); tj=np.zeros(len(P),bool); tj[TB.query(shapely.points(P),predicate='dwithin',distance=1.5)[0]]=True; m=~tj&np.isfinite(Y)&(Y>85)&(C[:,1]-C[:,0]<4); O,C,Y=O[m],C[m],Y[m]; s=np.argsort(O,kind='stable'); O,C,Y=O[s],C[s],Y[s]; b=np.flatnonzero(np.r_[True,np.diff(O)>0,True]); fi=np.zeros(len(E),np.uint8); luz=np.full(len(E),np.nan); nat=np.isin(sf,('unpaved','dirt','gravel'))
for a,c in zip(b,b[1:]):
    if c-a<6: continue
    i=O[a]; q=C[a:c]; rb=np.median(q[:,0]-q[:,2]); rv=np.median(q[:,0]-q[:,1]); L=np.median(Y[a:c]); y=Y[a:c]; luz[i]=np.median(y[y>.86*np.percentile(y,85)])   # el tono, sólo con lo que está al sol: la sombra de casas y árboles no es asfalto oscuro
    if surf[i]!=0 or cl[i] in('motorway','primary','secondary') or (urb[i] and sw[i]>.9 and not nat[i]): continue
    campo=not urb[i]; suelta=cl[i] in('service','unknown')      # en lo urbano sólo se cambia el firme si OSM lo dice; las explanadas de servicio muy claras son zahorra
    fi[i]=(2 if sf[i]!='paved' and (rb>=(21 if suelta else 24) and rv>=4.5 or suelta and rb>=18 and L>=155) else 1 if rb>=13 and L>=150 else 3 if rb>=9 or L>=135 else 0) if campo else 0
fi[(surf==0)&nat]=2
to=np.clip(np.nan_to_num((luz-95)/70*255,nan=110),0,255); to=np.where(cl=='motorway',to,np.maximum(to,72)).astype(np.uint8) # y nunca por debajo del segundo escalón: ninguna calle vista en foto es negra
g=[i for i,e in enumerate(E) if (e['c'][:,0]>X0-250).all() and (e['c'][:,0]<X1+250).all() and (e['c'][:,1]>Y0-250).all() and (e['c'][:,1]<7750).all()]   # el mismo filtro que 22_graph.py
print('aristas',len(g),'acera',np.bincount(ac[g],minlength=7).tolist(),'firme',np.bincount(fi[g][surf[g]==0],minlength=4).tolist()); print('bytes',pack('app/data/firme.bin',dict(a=(ac+8*fi)[g].astype(np.uint8),t=to[g]),dict(n=len(g))))
