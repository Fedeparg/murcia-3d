"""Fachadas vistas desde la calle: cruza las panorámicas de tools/calle.py (sólo referencia; no salen de data/raw) con las plantas del Catastro y endereza cada fachada, vista de frente.
Uso: 09_vistas.py cubre              mejor foto para cada edificio -> data/raw/calle/vistas.pkl
     09_vistas.py hojas DIR n [zona]  hojas de contactos con las n siguientes sin ficha, por lo que se ven y lo que enseñan
     09_vistas.py oblicuas DIR n [zona] las n mejores fachadas de ciudad sin ficha, enderezadas aunque se vean de lado (hasta 65°) con la cámara resuelta de cada foto y uniendo hasta tres seguidas
                                      con AMPLIO=1, criterio ancho (una planta, más de lado, tapado a medias), sólo una foto o tres, y recortes mayores
     09_vistas.py mejores DIR n zonas   lo que las otras descartan: prueba hasta ocho fotos por fachada y compone cada columna con la que menos árbol, coche o hueco tiene
     09_vistas.py alturas             mide la cornisa en las panorámicas ya bajadas y la compara con la altura del juego
Cada recorte abarca la fachada (marcas en los bordes) con un margen de 2 m a los lados; abajo, la calle; altura, la del edificio del juego más 3 m."""
import sys,os,json,pickle,importlib.util as iu; sys.path[:0]=['pipeline','tools']
import numpy as np,shapely,calle
sp=iu.spec_from_file_location('fichas','pipeline/08_fichas.py'); FC=iu.module_from_spec(sp); sp.loader.exec_module(FC); V='data/raw/calle/vistas.pkl'; MV='data/raw/calle/fachadas/'
def cubre():
    I=calle.indice(); k=np.arange(len(I['p'])); pan=I['p']; rum=np.radians(I['r']); PX=np.column_stack([I['x'][k],I['y'][k]]); PT=shapely.points(PX)
    # la vía de cada foto: fuera las de autovía (delante hay pantalla acústica o quitamiedos); las de avenida, primero, que es por donde se va
    E=pickle.load(open('data/raw/roads.pkl','rb'))['E']; E=[e for e in E if e['cls'] not in('footway','path','cycleway','steps','track','service','pedestrian') and len(e['c'])>1]; TE=shapely.STRtree([shapely.LineString(e['c']) for e in E]); MO=shapely.STRtree([shapely.LineString(e['c']) for e in E if e['cls']=='motorway']); a_,b_=TE.query_nearest(PT,max_distance=25,all_matches=False); via=np.array(['']*len(k),object); via[a_]=[E[j]['cls'] for j in b_]
    aut=via=='motorway'; aut[MO.query(PT,predicate='dwithin',distance=22)[0]]=True; ave=np.isin(via,['primary','secondary','tertiary']); print('de autovía',aut.sum(),'de avenida',ave.sum(),'de',len(k)); k=k[~aut]; pan=pan[~aut]; rum=rum[~aut]; ave=ave[~aut]; PX=PX[~aut]; PT=PT[~aut]
    TP=shapely.STRtree(PT); B=pickle.load(open('data/raw/blds2.pkl','rb')); G=np.array(B['G']); T=shapely.STRtree(G); año=1970+I['t'][k]/3.156e7; R=FC.edificios(); O={}
    for r,(x,y,F,st,ep,ar,q,fl) in R.items():
        if fl&1 or st==4: continue
        g=G[q]; H=float(B['hgt'][q]); c=np.asarray(g.exterior.coords)[:,:2]; cand=[]
        J=TP.query(g.buffer(28),predicate='contains')
        if not len(J): continue
        for u,v in zip(c[:-1],c[1:]):
            L=np.hypot(*(v-u))
            if L<3.5: continue
            t=(v-u)/L; n=np.array([t[1],-t[0]]); d=PX[J]-(u+v)/2; h=d@n; s=d@t; ok=(h>3)&(h<np.where(pan[J],21,28))&(np.abs(s)<L/2+h*np.where(pan[J],.9,1.7))
            for j,h_,s_ in zip(J[ok],h[ok],s[ok]):
                ve=min(L,h_*2.6)
                if not pan[j]: # foto normal: cuánta fachada cae en ±31° del rumbo
                    a_=(np.arctan2(*(u+(v-u)*np.linspace(0,1,9)[:,None]-PX[j]).T)-rum[j]+np.pi)%(2*np.pi)-np.pi; f_=(np.abs(a_)<.54).mean(); ve=L*f_*.55
                    if L*f_<4 or f_<.5 or np.hypot(h_,s_)<H*.8: continue
                cand.append((ve*min(H,15)/(1+(np.hypot(h_,s_)/max(7,H*.75))**2)*np.cos(np.arctan2(abs(s_),h_)+.0)*(1-.03*(2026-año[j]))*(1.5 if ave[j] and FC.zona(x,y)!='pedania' else 1),j,u,v,n))
        cand.sort(key=lambda z:-z[0])
        for z,j,u,v,n in cand[:12]:
            p=PX[j]; ls=[shapely.LineString([p,u+(v-u)*f+n*.5]) for f in(.2,.5,.8)]
            if T.query(PT[j],predicate='within').size or sum(T.query(l,predicate='intersects').size>0 for l in ls)>1: continue
            if MO.query(ls[1],predicate='intersects').size: continue
            O[r]=dict(z=z,i=int(k[j]),u=u,v=v,H=H,F=F,st=st,ep=ep,x=x,y=y); break
    pickle.dump(O,open(V,'wb')); import collections; print('con foto',len(O),'de',len(R)); print(collections.Counter(FC.zona(o['x'],o['y']) for o in O.values())); print(collections.Counter((o['st'],o['ep']) for o in O.values()).most_common(40)); print('panorámicas distintas',len({o['i'] for o in O.values()}))
def recorte(o,I,an=390,alt=300):
    if not I['p'][o['i']]: # foto normal: entera, con los bordes de la fachada marcados (focal supuesta de 66°)
        im=calle.baja(I['id'][o['i']],False); im.thumbnail((an,alt)); lo=(np.arctan2(*(np.array([o['u'],o['v']])-[I['x'][o['i']],I['y'][o['i']]]).T)-np.radians(float(I['r'][o['i']]))+np.pi)%(2*np.pi)-np.pi; e=np.clip(im.width/2+.77*max(im.size)*np.tan(np.clip(lo,-1.2,1.2)),1,im.width-2); return im,min(e),max(e)
    a=np.asarray(calle.baja(I['id'][o['i']],bool(I['p'][o['i']])),np.float32); h,w=a.shape[:2]; u,v=o['u'],o['v']; L=np.hypot(*(v-u)); t=(v-u)/L; p=np.array([I['x'][o['i']],I['y'][o['i']]]); m=2.; H=max(o['H'],3)+3; W=L+2*m; s0=-m
    if W>1.9*H*an/alt: c=np.clip((p-u)@t,0,L); W=1.9*H*an/alt; s0=np.clip(c-W/2,-m,L+m-W)
    k=min(an/W,alt/(H+2)); nw,nh=int(W*k),int((H+2)*k); S,Z=np.meshgrid(s0+(np.arange(nw)+.5)/k,H-(np.arange(nh)+.5)/k); E=u[0]+t[0]*S-p[0]; N=u[1]+t[1]*S-p[1]; lo=np.arctan2(E,N)-np.radians(float(I['r'][o['i']])); la=np.arctan2(Z-2.2,np.hypot(E,N))
    if I['p'][o['i']]: U=((lo/(2*np.pi)+.5)%1)*w-.5; Y=(.5-la/np.pi)*h-.5
    else: # foto normal: focal supuesta de 66° a lo ancho (en vertical, a lo alto) y cámara horizontal
        f=.77*max(w,h); lo=(lo+np.pi)%(2*np.pi)-np.pi; bi=np.abs(lo)<1.3; D_=np.hypot(E,N)*np.cos(lo); U=np.where(bi,w/2+f*np.tan(np.clip(lo,-1.3,1.3)),-9); Y=h/2-f*(Z-1.8)/np.maximum(D_,.1); fu_=(U<0)|(U>w-2)|(Y<0)|(Y>h-2); a[0,0]=235; U=np.where(fu_,0,U); Y=np.where(fu_,0,Y)
    Y=np.clip(Y,0,h-1.01); u0=np.floor(U).astype(int); v0=Y.astype(int); fu=(U-u0)[...,None]; fv=(Y-v0)[...,None]; q=lambda i,j:a[np.minimum(j,h-1),i%w]
    from PIL import Image; return Image.fromarray(((q(u0,v0)*(1-fu)+q(u0+1,v0)*fu)*(1-fv)+(q(u0,v0+1)*(1-fu)+q(u0+1,v0+1)*fu)*fv).astype('uint8')),(-s0)*k,(L-s0)*k
def sirve(im,a,b):
    """¿se ve fachada entre las marcas? fuera lo tapado por árboles o cielo, lo borroso y lo negro"""
    A=np.asarray(im,np.float32); h=A.shape[0]; A=A[int(h*.18):int(h*.72),max(0,int(a)):max(int(a)+8,int(b))]; r,g,v=A[...,0],A[...,1],A[...,2]; L=A.mean(2)
    hay=np.abs(A-235).max(2)>1.5 # el gris del hueco sin foto no cuenta
    if hay.mean()<.6: return False
    cielo=(((v>r*1.12)&(L>70))|(L>215))[hay]; verde=((g>r*1.03)&(g>v*1.08))[hay]; lap=np.abs(L[1:-1,1:-1]*4-L[:-2,1:-1]-L[2:,1:-1]-L[1:-1,:-2]-L[1:-1,2:]); L=L[hay]; return cielo.mean()<.42 and verde.mean()<.3 and np.median(L)>30 and np.percentile(lap,85)>12
def hojas(sal,n,zona=None):
    from PIL import Image,ImageDraw,ImageFont; n*=4; bu=[]
    os.makedirs(MV,exist_ok=True); os.makedirs(sal,exist_ok=True); O=pickle.load(open(V,'rb')); I=calle.indice(); fi=json.load(open(FC.FJ)) if os.path.exists(FC.FJ) else {}; vf=sal+'/vistas.txt'; vis=set(open(vf).read().split()) if os.path.exists(vf) else set(); C={}; q={}
    fam=lambda o:(FC.zona(o['x'],o['y']),o['ep'],1 if o['st'] in(1,2) else o['st'],0 if o['F']<4 else 1 if o['F']<7 else 2)
    for r,o in O.items():
        k=fam(o)
        if r in fi or r in vis: q[k]=q.get(k,0)+1
        elif o['z']>4 and (I['p'][o['i']] or zona) and (not zona or zona==k[0]): C.setdefault(k,[]).append((-o['z']*(1.35 if I['p'][o['i']] else 1),r))
    [v.sort() for v in C.values()]; W={k:len(v)**.5*(1.5 if k[0]!='pedania' else 1) for k,v in C.items()}; L=[]
    while len(L)<n and C:
        k=max(C,key=lambda k:W[k]/(1+q.get(k,0))); L.append(C[k].pop(0)[1]); q[k]=q.get(k,0)+1
        if not C[k]: del C[k]
    ft=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',15); k0=len([f for f in os.listdir(sal) if f.startswith('v')and f.endswith('.jpg')])
    for r in L:
        if len(bu)>=n//4: break
        open(vf,'a').write(r+'\n')
        try: im,a_,b_=recorte(O[r],I,274,214)
        except Exception as e: continue
        if I['p'][O[r]['i']] and not sirve(im,a_,b_): continue
        im.save(MV+r+'.jpg',quality=92); bu.append((r,im,a_,b_))
    for h in range(0,len(bu),12):
        M=Image.new('RGB',(1112,702),'white'); d=ImageDraw.Draw(M)
        for k,(r,im,a_,b_) in enumerate(bu[h:h+12]): o=O[r]; x,y=(k%4)*278,(k//4)*234; d.text((x+2,y+1),f"{r[:7]} F{o['F']} s{o['st']} e{o['ep']} {FC.zona(o['x'],o['y'])[:5]}",fill='black',font=ft); M.paste(im,(x,y+18)); [d.line((x+z,y+14,x+z,y+22),fill='magenta',width=3) for z in(a_,b_) if 0<=z<=im.width]
        f=f'{sal}/v{k0+h//12:03d}.jpg'; M.save(f,quality=84); print(f,len(bu[h:h+12]),flush=True)
# ---- enderezado con la cámara resuelta (posición, giro, focal y distorsión que da Mapillary): sirve cualquier foto, aunque mire a lo largo de la calle
PO='data/raw/calle/poses.json'
def poses(ids):
    """datos de cámara de cada foto, de 50 en 50; se guardan"""
    import urllib.request,time; Q=json.load(open(PO)) if os.path.exists(PO) else {}; f=[i for i in dict.fromkeys(map(str,ids)) if i not in Q]
    for k in range(0,len(f),50):
        try: r=json.load(urllib.request.urlopen('https://graph.mapillary.com/?ids='+','.join(f[k:k+50])+'&fields=camera_type,camera_parameters,computed_rotation,width,height',timeout=60))
        except Exception as e: print('sin poses',type(e).__name__); break
        for i in f[k:k+50]: v=r.get(i) or {}; Q[i]=[v.get('camera_type'),v.get('camera_parameters'),v.get('computed_rotation'),v.get('width'),v.get('height')]
        time.sleep(.2)
    if f: json.dump(Q,open(PO+'.t','w')); os.replace(PO+'.t',PO)
    return Q
def giro(r):
    a=np.linalg.norm(r); k=np.array(r)/max(a,1e-9); K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]); return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
def pixel(q,d):
    """rayo (…,3) en este-norte-arriba -> x, y de 0 a 1 en la foto y si cae dentro"""
    c=d@giro(q[2]).T; X,Y,Z=c[...,0],c[...,1],c[...,2]; w,h=q[3],q[4]
    if q[0] in('spherical','equirectangular'): return np.arctan2(X,Z)/(2*np.pi)+.5,np.arctan2(Y,np.hypot(X,Z))/np.pi+.5,np.ones(X.shape,bool)
    f,k1,k2=(list(q[1] or [.6,0,0])+[0,0])[:3]; z=np.maximum(Z,.05)
    if q[0]=='fisheye': l=np.hypot(X,Y); t=np.arctan2(l,z); g=t*(1+t*t*(k1+t*t*k2))/np.maximum(l,1e-6); x,y=X*g,Y*g
    else: x,y=X/z,Y/z; r2=np.minimum(x*x+y*y,2.); g=1+r2*(k1+r2*k2); x,y=x*g,y*g
    m=max(w,h); U=f*x*m/w+.5; V=f*y*m/h+.5; ar=(giro(q[2])@[0,0,1.])[:2]
    if ar[1]>.7: U,V=1-U,1-V # la cámara iba boca abajo: el giro habla del sensor, pero la miniatura llega ya derecha
    elif abs(ar[0])>.7: U,V=(V,1-U) if ar[0]>0 else (1-V,U)
    return U,V,(Z>.2)&(U>.002)&(U<.998)&(V>.002)&(V<.998)
def paño(u,v,H,F,I,Q,an,alt,hc=1.9,m=1.5,arriba=2.):
    """fachada u→v de frente, uniendo las fotos F (índices): en cada columna, la que la ve con más resolución"""
    from PIL import Image; L=np.hypot(*(v-u)); t=(v-u)/L; n=np.array([t[1],-t[0]]); W=L+2*m; T=H+arriba; k=min(an/W,alt/(T+1.5)); nw,nh=int(W*k),int((T+1.5)*k); S,Z=np.meshgrid(-m+(np.arange(nw)+.5)/k,T-(np.arange(nh)+.5)/k); M=np.full((nh,nw,3),235.,np.float32); q0=np.zeros(nw)
    for i in F:
        q=Q.get(str(I['id'][i]))
        if not q or not q[2] or not q[3]: continue
        p=np.array([I['x'][i],I['y'][i]]); hh=(p-u)@n; d=np.stack([u[0]+t[0]*S-p[0],u[1]+t[1]*S-p[1],Z-hc],-1); U,V,ok=pixel(q,d); a=calle.baja(I['id'][i],bool(I['p'][i])); wa,ha=a.size; fo=wa/6.283 if I['p'][i] else (q[1] or [.6])[0]*max(wa,ha)
        r=np.hypot(d[0,:,0],d[0,:,1]); w=fo*hh/r**2*ok.mean(0)**1.5*(ok.mean(0)>.35)*(hh/r>(.32 if AMP else .40)); g=w>q0*1.05
        if not g.any(): continue
        # reducción previa para que no salga con dientes
        e=max(1.,np.median((fo/np.maximum(r[g],1)))/k); im=a.resize((max(8,int(wa/e)),max(8,int(ha/e))),Image.LANCZOS) if e>1.3 else a; A=np.asarray(im,np.float32); hA,wA=A.shape[:2]; x=np.clip(U*wA-.5,0,wA-1.01); y=np.clip(V*hA-.5,0,hA-1.01); x0=x.astype(int); y0=y.astype(int); fx=(x-x0)[...,None]; fy=(y-y0)[...,None]
        P=(A[y0,x0]*(1-fx)+A[y0,x0+1]*fx)*(1-fy)+(A[y0+1,x0]*(1-fx)+A[y0+1,x0+1]*fx)*fy; P[~ok]=235; M[:,g]=P[:,g]; q0[g]=w[g]
    return Image.fromarray(M.astype('uint8')),m*k,(L+m)*k,(q0>0).mean(),float(np.median(q0)),k
def tramos(g):
    """fachadas de una planta: lados seguidos casi en línea, unidos"""
    c=np.asarray(g.exterior.simplify(.5).coords)[:,:2]; o=[]
    for u,v in zip(c[:-1],c[1:]):
        w=o[-1][1]-o[-1][0] if o else 0
        if o and abs(w[0]*(v-u)[1]-w[1]*(v-u)[0])<.12*np.hypot(*w)*np.hypot(*(v-u)) and w@(v-u)>0: o[-1]=(o[-1][0],v)
        else: o.append((u,v))
    return o
AMP=bool(os.environ.get('AMPLIO'))
def oblicuas(sal,n,zona=None,varias=False):
    TW,TH=(380,292) if AMP else (274,232); from PIL import Image,ImageDraw,ImageFont; os.makedirs(MV,exist_ok=True); os.makedirs(sal,exist_ok=True); I=calle.indice(); PX=np.column_stack([I['x'],I['y']]); año=1970+I['t']/3.156e7; PT=shapely.points(PX); vale=año>2013.5; R=FC.edificios(); B=pickle.load(open('data/raw/blds2.pkl','rb')); G=np.array(B['G']); T=shapely.STRtree(G); fi=json.load(open(FC.FJ)); vf=sal+'/vistas.txt'; vis=set(open(vf).read().split()) if os.path.exists(vf) else set()
    E=pickle.load(open('data/raw/roads.pkl','rb'))['E']; av=[shapely.LineString(e['c']) for e in E if e['cls'] in('primary','secondary','tertiary') and len(e['c'])>1]; D1=[]; TA=shapely.STRtree(av); MO=shapely.union_all([shapely.LineString(e['c']) for e in E if e['cls']=='motorway' and len(e['c'])>1]).buffer(22); shapely.prepare(MO); vale&=~shapely.contains(MO,PT); hu=(I['t']/3600)%24; me_=(I['t']/2.63e6)%12; ve=np.abs(me_-6)<3; vale&=(hu>np.where(ve,5.8,7.8))&(hu<np.where(ve,18.6,16.3)); g1=np.array([(f.get('computed_geometry') or f['geometry'])['coordinates'][:2]+f['geometry']['coordinates'][:2] for f in json.load(open('data/raw/calle/indice.json'))]); vale&=np.hypot((g1[:,0]-g1[:,2])*87800,(g1[:,1]-g1[:,3])*111000)<8 # donde la reconstrucción y el GPS discrepan, no hay de quién fiarse
    K=np.where(vale)[0]; TP=shapely.STRtree(PT[K]); C=[]
    for r,(x,y,F,st,ep,ar,q,fl) in R.items():
        zo=FC.zona(x,y)
        if fl&1 or st==4 or not AMP and (F<2 or zo in('pedania','alberca') and F<3 and not zona) or r in fi and 'no' not in fi[r] or r in vis or zona and zo not in zona.split(','): continue
        g=G[q]; H=float(B['hgt'][q])+(3 if fl&48==16 else 0); J=K[TP.query(g.buffer(32),predicate='contains')]; ca=[]
        if not len(J): continue
        for u,v in tramos(g):
            L=np.hypot(*(v-u))
            if L<(4 if AMP else 5): continue
            if L>34: c=(PX[J].mean(0)-u)@(v-u)/L; a0=np.clip(c-17,0,L-34); u,v=u+(v-u)/L*a0,u+(v-u)/L*(a0+34); L=34.
            t=(v-u)/L; no=np.array([t[1],-t[0]]); hh=(PX[J]-u)@no; ok=(hh>2.8)&(hh<30)
            if not ok.any(): continue
            j=J[ok]; hh=hh[ok]; s=np.linspace(.06,.94,9)*L; Pn=u+t*s[:,None]; d=Pn[None]-PX[j][:,None]; ds=np.hypot(d[...,0],d[...,1]); a=(np.arctan2(d[...,0],d[...,1])-np.radians(I['r'][j])[:,None]+np.pi)%(2*np.pi)-np.pi; pan=I['p'][j]
            hv=np.where(pan[:,None],1,np.clip((1.8+ds*np.cos(a)*.5)/H,0,1)); w=np.where(pan,326,1150)[:,None]*hh[:,None]/ds**2; w=np.minimum(w,13)*hv**2.5*((np.abs(a)<.62)|pan[:,None])*(hh[:,None]/ds>(.33 if AMP else .42))*(1-.02*(2026-año[j]))[:,None]
            w[(ds.min(1)>45)]=0; o_=np.argsort(-w.sum(1)); li=[]
            for k in o_[:40]: # las diez mejores que no tengan nada delante
                if len(li)>=10 or w[k].sum()<9*(.7 if AMP else 1.2): break
                if T.query(PT[j[k]],predicate='within').size: continue
                tap=np.array([T.query(shapely.LineString([PX[j[k]],Pn[z]+no*.6]),predicate='intersects').size>0 for z in(1,4,7)])
                if tap.sum()<2: li.append((int(j[k]),not tap[0],not tap[1],not tap[2]))
            if li: z=w[o_[0]].mean()*min(H,18)*min(L,22)**.5; ca.append((z,li,u,v))
        ca.sort(key=lambda z:-z[0]); D1+=[(r,H,F,st,ep,zo,*c) for c in ca[:2]]
    Q=poses([I['id'][l[0]] for d in D1 for l in d[7]]); print('fachadas',len(D1),'poses',len(Q),flush=True); mj={}; AL={}
    for r,H,F,st,ep,zo,_,li,u,v in D1: # con la cámara de verdad: qué parte de la fachada, en ancho y en alto, sale en cada foto
        L=np.hypot(*(v-u)); t=(v-u)/L; no=np.array([t[1],-t[0]]); s=np.linspace(.04,.96,12)*L; zz=np.linspace(.4,min(H,24),7); SS,ZZ=np.meshgrid(s,zz); W_=[]; id_=[]
        for l in li:
            i=l[0]; q=Q.get(str(I['id'][i]))
            if not q or not q[2] or not q[3]: continue
            d=np.stack([u[0]+t[0]*SS-PX[i][0],u[1]+t[1]*SS-PX[i][1],ZZ-1.9],-1); _u,_v,ok=pixel(q,d); hh=(PX[i]-u)@no; ds=np.hypot(d[0,:,0],d[0,:,1]); fo=326 if I['p'][i] else 2048*(q[1] or [.6])[0]; li3=np.repeat(l[1:],4); id_.append(i); W_.append(np.minimum(fo*hh/ds**2,14)*np.where(ok.mean(0)>.5,ok.mean(0)**1.5,0)*(hh/ds>(.33 if AMP else .42))*li3*(1-.02*(2026-año[i])))
        if not W_: continue
        W_=np.array(W_); o8=np.argsort(-W_.sum(1))[:8]; AL.setdefault(r,[]).append((W_.max(0).mean()*min(H,18)*min(L,22)**.5,[id_[b] for b in o8],u,v,H,F,st,ep,zo)); sq=I['s'][id_]; f=[int(W_.sum(1).argmax())]; mx=W_[f[0]].copy()
        for _2 in range(2):
            g_=np.maximum(W_-mx,0).sum(1)*np.where(sq==sq[f[0]],1.3,.5); g_[f]=0; b=int(g_.argmax())
            if g_[b]<.15*mx.sum(): break
            f.append(b); mx=np.maximum(mx,W_[b])
        if (mx>(1.5 if AMP else 2.2)).mean()<(.4 if AMP else .55): continue
        z=mx.mean()*min(H,18)*min(L,22)**.5*(mx>2.2).mean()**2
        if r not in mj or z>mj[r][0]: ave=TA.query(shapely.Point((u+v)/2),predicate='dwithin',distance=22).size>0; mj[r]=(z*(1.7 if ave else 1),r,[id_[b] for b in f],u,v,H,F,st,ep,zo,ave)
    if varias: return AL,I,Q
    C=sorted(mj.values(),key=lambda z:-z[0]); print('fachadas que salen casi enteras',len(C),'en avenida',sum(c[-1] for c in C),flush=True); fam=lambda c:(c[9],c[8],1 if c[7] in(1,2) else c[7],0 if c[6]<4 else 1 if c[6]<7 else 2,c[-1]); q={}; D={}; N=[]
    for c in C: D.setdefault(fam(c),[]).append(c)
    W={k:len(v)**.5*(1.6 if k[-1] else 1)*(1.4 if k[2]==1 else 1)*(.45 if k[0]=='pedania' else 1) for k,v in D.items()}
    while len(N)<n*5 and D:
        k=max(D,key=lambda k:W[k]/(1+q.get(k,0))); N.append(D[k].pop(0)); q[k]=q.get(k,0)+1
        if not D[k]: del D[k]
    bu=[]; ft=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',14); k0=len([f for f in os.listdir(sal) if f.startswith('o')and f.endswith('.jpg')]); X=json.load(open('data/raw/calle/oblicuas.json')) if os.path.exists('data/raw/calle/oblicuas.json') else {}; tir=0
    def hoja():
        nonlocal k0
        M=Image.new('RGB',((TW+4)*4,(TH+20)*3),'white'); d=ImageDraw.Draw(M)
        for k,(c,im,a,b) in enumerate(bu): x,y=(k%4)*(TW+4),(k//4)*(TH+20); d.text((x+2,y),f"{c[1][:7]} F{c[6]} s{c[7]} e{c[8]} {c[9][:4]}{' av' if c[-1] else ''}",fill='black',font=ft); M.paste(im,(x,y+17)); [d.line((x+e,y+13,x+e,y+22),fill='magenta',width=3) for e in(a,b)]
        M.save(f'{sal}/o{k0:03d}.jpg',quality=85); k0+=1; bu.clear()
    he=0
    for c in N:
        if he>=n: break
        try: im,a,b,cu,_,k=paño(c[3],c[4],c[5],c[2],I,Q,TW,TH)
        except Exception as e: print(c[1][:7],type(e).__name__,str(e)[:60]); continue
        open(vf,'a').write(c[1]+'\n')
        if cu<(.5 if AMP else .7) or not sirve(im,a,b): tir+=1; continue
        im.save(MV+c[1]+'.jpg',quality=92); X[c[1]]=dict(f=c[2],u=list(map(float,c[3])),v=list(map(float,c[4])),H=c[5]); bu.append((c,im,a,b)); he+=1
        if len(bu)==12: hoja(); print(k0,he,tir,flush=True)
    if bu: hoja()
    json.dump(X,open('data/raw/calle/oblicuas.json','w')); print('recortes',he,'descartados',tir)
def limpia(im):
    """por columnas: qué parte es fachada de verdad (ni árbol, ni cielo por debajo de la cornisa, ni hueco, ni borrón)"""
    A=np.asarray(im,np.float32); h=A.shape[0]; A=A[int(h*.2):int(h*.80)]; r,g,v=A[...,0],A[...,1],A[...,2]; L=A.mean(2); hay=np.abs(A-235).max(2)>1.5; verde=(g>r*1.03)&(g>v*1.10); cielo=(v>r*1.18)&(L>95); neg=L<28
    q=(hay&~verde&~cielo&~neg).mean(0); k=np.ones(9)/9; de=np.abs(np.diff(L,axis=0,prepend=L[:1])).mean(0); return np.convolve(q,k,'same')*np.clip(np.convolve(de,k,'same')/4,.35,1)
def mejores(sal,n,zona):
    from PIL import Image,ImageDraw,ImageFont; AL,I,Q=oblicuas(sal,n,zona,True); fi=json.load(open(FC.FJ)); vf=sal+'/vistas.txt'; ft=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',14); TW,TH=380,292; bu=[]; he=tir=0; XF='data/raw/calle/oblicuas.json'; X=json.load(open(XF)) if os.path.exists(XF) else {}; k0=len([f for f in os.listdir(sal) if f.startswith('m')and f.endswith('.jpg')])
    def hoja():
        nonlocal k0
        M=Image.new('RGB',((TW+4)*4,(TH+20)*3),'white'); d=ImageDraw.Draw(M)
        for k,(r,c,im,a,b) in enumerate(bu): x,y=(k%4)*(TW+4),(k//4)*(TH+20); d.text((x+2,y),f"{r[:7]} F{c[5]} s{c[6]} e{c[7]} {c[8][:4]}",fill='black',font=ft); M.paste(im,(x,y+17)); [d.line((x+e,y+13,x+e,y+22),fill='magenta',width=3) for e in(a,b)]
        M.save(f'{sal}/m{k0:03d}.jpg',quality=86); k0+=1; bu.clear(); json.dump(X,open(XF+'.t','w')); os.replace(XF+'.t',XF); print(k0,he,tir,flush=True)
    for r,V_ in sorted(AL.items(),key=lambda t:-max(c[0] for c in t[1])):
        if he>=n: break
        open(vf,'a').write(r+'\n'); me=None
        for c in sorted(V_,key=lambda z:-z[0]):
            T=[]
            for i in c[1]:
                try: im,a,b,cu,_,k=paño(c[2],c[3],c[4],[i],I,Q,TW,TH)
                except Exception: continue
                A=np.asarray(im).astype(np.float32); q=limpia(im); q[:max(0,int(a))]*=.3; q[int(b)+1:]*=.3; T.append((q,A,i)) if T==[] or A.shape==T[0][1].shape else None
                if len(T)>=3 and np.max([t[0] for t in T],0)[int(a):int(b)].mean()>.82: break
            if not T: continue
            T.sort(key=lambda t:-t[0][int(a):int(b)].sum()); q0=T[0][0].copy(); M=T[0][1].copy(); us=[T[0][2]]
            for q,A,i in T[1:3]: # añade otra foto sólo donde gana con claridad y en trozo ancho
                g=np.convolve((q>q0+.25).astype(float),np.ones(25)/25,'same')>.6
                if g.sum()>30: M[:,g]=A[:,g]; q0[g]=q[g]; us.append(i)
            z=q0[int(a):int(b)].mean()
            if me is None or z>me[0]: me=(z,c,Image.fromarray(M.astype('uint8')),a,b,us)
        if me is None or me[0]<.42: tir+=1; continue
        _,c,im,a,b,us=me; im.save(MV+r+'.jpg',quality=92); X[r]=dict(f=[int(i) for i in us],u=list(map(float,c[2])),v=list(map(float,c[3])),H=float(c[4])); bu.append((r,c,im,a,b)); he+=1
        if len(bu)==12: hoja()
    if bu: hoja()
    print('recortes',he,'descartados',tir)
def alturas():
    """cornisa medida en cada fachada enderezada (última fila de cielo, columna a columna) frente a la del juego; suelto lleva un 10-15 % de error, el conjunto no"""
    import collections; X=json.load(open('data/raw/calle/oblicuas.json')); I=calle.indice(); Q=json.load(open(PO)); R=FC.edificios(); A=collections.defaultdict(list); sal=[]
    for r,o in X.items():
        if r not in R: continue
        try: im,a,b,cu,_,k=paño(np.array(o['u']),np.array(o['v']),o['H'],o['f'],I,Q,240,260,arriba=9.)
        except Exception: continue
        M=np.asarray(im,np.float32)[:,max(0,int(a)+3):int(b)-3]; L=M.mean(2); va=(np.abs(M-235).max(2)<1.5); cie=((M[...,2]>M[...,0]*1.04)&(L>75))|(L>205); T=o['H']+9; z=[]
        for c in range(0,M.shape[1],2):
            f=np.where(~va[:,c])[0]
            if len(f)<30 or cie[f[:4],c].mean()<.9: continue
            g=np.where(~cie[f,c])[0]
            if len(g) and g[0]>5: z.append(T-f[g[0]]/k)
        if len(z)<M.shape[1]*.2: continue
        q=np.percentile(z,[25,50,75])
        if q[2]-q[0]>1.6: continue
        e=R[r]; sal.append((r[:7],e[2],e[3],e[4],round(o['H'],1),round(q[1],1))); A[(e[3],e[4])].append((q[1]-1.9)/max(o['H']-1.9,1))
    for k,v in sorted(A.items()): print('st %d ep %d'%k,len(v),'medida/juego mediana %.2f'%np.median(v))
    if sal: v=np.array([(s[5]-1.9)/(s[4]-1.9) for s in sal]); print('todas',len(v),'p10 p50 p90',np.percentile(v,[10,50,90]).round(2)); print('raras',[s for s in sal if not .74<(s[5]-1.9)/(s[4]-1.9)<1.3])
def lejos(sal,fv):
    """edificios de avenida vistos de lejos, desde un cruce (fv: pickle {avenida: [(ref, plantas, st, ep, foto, distancia)]}): recorte ampliado de cada uno, 12 por hoja"""
    from PIL import Image,ImageDraw,ImageFont
    O=pickle.load(open(fv,'rb')); I=calle.indice(); R=FC.edificios(); B=pickle.load(open('data/raw/blds2.pkl','rb')); bu=[]; ft=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',13); os.makedirs(MV,exist_ok=True)
    for av in sorted(O,key=lambda k:-len(O[k])):
        for r,f,st,ep,i,D in O[av]:
            g=B['G'][R[r][6]]; c=np.asarray(g.exterior.coords)[:,:2]-[I['x'][i],I['y'][i]]; a0=np.arctan2(*np.mean(c,0)); a=(np.arctan2(c[:,0],c[:,1])-a0+np.pi)%(2*np.pi)-np.pi; me=(a.max()+a.min())/2; an=np.degrees(a.max()-a.min()); H=B['hgt'][R[r][6]]+3; d=np.hypot(*c.T).min(); al=np.degrees(np.arctan2(H,d)); ca=min(100,max(an*1.25,al*1.35*1.28,16)); ru=np.degrees(a0+me)
            try: im=calle.baja(I['id'][i],bool(I['p'][i]))
            except Exception: continue
            if I['p'][i]: im=calle.mira(im,ru-float(I['r'][i]),ca,274,214,al*.42)
            else:
                f_=.77*max(im.size); x=im.width/2+f_*np.tan(np.radians((ru-float(I['r'][i])+180)%360-180)); w=2*f_*np.tan(np.radians(ca/2)); h=w*214/274; y1=im.height/2+h*.2; X0=max(0,x-w/2); X1=min(im.width,x+w/2); Y0=max(0,y1-h); Y1=min(im.height,y1)
                if X1-X0<w*.5: continue
                im=im.crop((int(X0),int(Y0),int(X1),int(Y1))); im.thumbnail((274,214)) if im.width>274 else None; k=min(274/im.width,214/im.height); im=im.resize((int(im.width*k),int(im.height*k)))
            L=np.asarray(im,np.float32).mean(2); lap=np.abs(L[1:-1,1:-1]*4-L[:-2,1:-1]-L[2:,1:-1]-L[1:-1,:-2]-L[1:-1,2:])
            if np.median(L)<35 or np.percentile(lap,85)<11: continue
            im.save(MV+r+'.jpg',quality=92); bu.append((r,f,st,ep,D,av.split()[-1][:9],im))
    for h in range(0,len(bu),12):
        M=Image.new('RGB',(1112,702),'white'); d_=ImageDraw.Draw(M)
        for k,(r,f,st,ep,D,av,im) in enumerate(bu[h:h+12]): x,y=(k%4)*278,(k//4)*234; d_.text((x+2,y+1),f"{r[:7]} F{f} s{st} e{ep} {D}m {av}",fill='black',font=ft); M.paste(im,(x,y+18)); d_.line((x+im.width//2,y+13,x+im.width//2,y+21),fill='magenta',width=3)
        M.save(f'{sal}/a{h//12:02d}.jpg',quality=84)
    print('recortes',len(bu))
if __name__=='__main__': a=sys.argv; {'cubre':cubre,'hojas':lambda:hojas(a[2],int(a[3]),a[4] if len(a)>4 else None),'lejos':lambda:lejos(a[2],a[3]),'oblicuas':lambda:oblicuas(a[2],int(a[3]),a[4] if len(a)>4 else None),'mejores':lambda:mejores(a[2],int(a[3]),a[4]),'alturas':lambda:alturas()}[a[1]]()
