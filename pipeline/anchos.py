"""Sección medida de cada calle: bordillo a bordillo y aparcamiento, leídos en la ortofoto PNOA de 25 cm (z19). Lo que sabe sale de data/raw/secciones.npz, que hace
tools/secciones (una red pequeña entrenada con las avenidas medidas a mano y ~100 calles leídas a ojo): por muestra, el punto del eje donde se midió, el rumbo, los dos
bordillos y los dos límites de propiedad, cuánto se fía y si hay coches en cordón o en batería. Aquí se llevan esas medidas a la red de calles: el eje se corre al centro de
la calzada (centra.mueve) y la calzada toma su ancho, su aparcamiento y su acera. Lo llama 10_roads.py entre centra y avenidas."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,shapely,collections,os,centra
from geo import X0,Y0
RURAL={'carril','vereda','senda','camino','cañada','acequia','brazal'}
F='data/raw/secciones.npz'; MAXW=dict(service=7.,unknown=6.,living_street=8.,residential=11.6,unclassified=11.6,tertiary=13.6,secondary=17.,primary=19.); MINC=.45                       # confianza mínima de un bordillo
SI={'primary','secondary','tertiary','residential','unclassified','service','living_street','unknown'}
def lee(E,L,av):
    "medidas de cada arista: {i: [(s, hi, hd, ci, cd, pi, pd, ki×3, kd×3, oi, od)]} (hi/hd = bordillo a la izquierda y derecha del eje de ahora; p = límites; k = probabilidad de no aparcar, cordón y batería a cada lado; o = plazas ocupadas)"
    Z=np.load(F); k=np.array([i for i,e in enumerate(E) if e['level']==0 and e['cls'] in SI and i not in av]); T=shapely.STRtree(np.array([L[i] for i in k],object)); P=Z['p']; U=Z['u']; O=Z['o']; M=collections.defaultdict(list); pts=shapely.points(P)
    a,b=T.query(pts,predicate='dwithin',distance=3.); mej={}
    for q,j in zip(a,b):
        i=k[j]; l=L[i]; s=shapely.line_locate_point(l,pts[q]); s1,s2=max(0,s-3),min(l.length,s+3); A=shapely.get_coordinates(shapely.line_interpolate_point(l,[s1,s2])); d=A[1]-A[0]; n=np.hypot(*d)
        if n<.5: continue
        d/=n; c=float(d@U[q])
        if abs(c)<.94: continue
        r=P[q]-shapely.get_coordinates(shapely.line_interpolate_point(l,s))[0]; of=float(d[0]*r[1]-d[1]*r[0]); x=(abs(of)+3*(1-abs(c)),i,s,of,c)     # of: el punto medido, a la izquierda de este eje
        if q not in mej or x[0]<mej[q][0]: mej[q]=x
    for q,(_,i,s,of,c) in mej.items():
        h,cf,pr,kk=Z['h'][q],Z['c'][q],Z['pr'][q],Z['k'][q]; z=(0,1) if c>0 else (1,0); M[i].append((s,h[z[0]]+of,h[z[1]]-of,cf[z[0]],cf[z[1]],pr[z[0]]+of,pr[z[1]]-of,*kk[z[0]],*kk[z[1]],O[q][z[0]],O[q][z[1]]))
    return {i:np.array(sorted(m)) for i,m in M.items()}
def aplica(rd,log=print):
    if not os.path.exists(F): log('sin data/raw/secciones.npz: anchos por clase'); return rd
    E=rd['E']; L=[shapely.LineString(e['c']) for e in E]; npos=rd['npos']; import avenidas,copy
    av={i for i,e in enumerate(avenidas.aplica(copy.deepcopy(rd),lambda *a:None)['E']) if e.get('av')}                 # las avenidas ya medidas mandan: ni se tocan ni se mueven sus nudos
    M=lee(E,L,av); fijo=np.zeros(len(npos),bool); W={}; BAT=5.
    for i,e in enumerate(E):
        if i in av or e['level']!=0 or e['cls'] in('motorway','trunk') or e.get('rb'): fijo[[e['a'],e['b']]]=True
    for i,m in M.items():
        e=E[i]; ok=np.minimum(m[:,3],m[:,4])>=MINC
        if not ok.any() or e.get('rb'): continue
        m=m[ok]; hi,hd=m[:,1].copy(),m[:,2].copy(); ki,kd=(int(np.log(np.maximum(m[:,z:z+3],1e-3)).mean(0).argmax()) for z in(7,10)); oi,od=(float(np.nanmean(m[:,z])) if np.isfinite(m[:,z]).any() else .75 for z in(13,14)); one=e['one']
        if ki==2: hi-=BAT          # la batería va fuera de la calzada, en su bahía
        if kd==2: hd-=BAT
        w=float(np.average(hi+hd,weights=m[:,3]*m[:,4]))
        cf=float(np.mean(np.minimum(m[:,3],m[:,4])))
        if e['sub']=='parking_aisle' or not e['urb'] and cf<.6 and e['name'].split(' ')[0].lower() in RURAL: continue      # pasillos de aparcamiento, y caminos de huerta entre árboles
        if w>MAXW[e['cls']]*1.12: continue      # una explanada o un aparcamiento: no hay bordillo que medir
        w=min(w,MAXW[e['cls']]); mi=2.7 if one else 3.1
        while (ki==1)+(kd==1) and w<mi+1.75*((ki==1)+(kd==1)):          # no caben tantos coches aparcados: se quita el lado menos seguro
            p_=[np.log(np.maximum(m[:,z:z+3],1e-3)).mean(0) for z in(7,10)]; q_=[p_[z][1]-p_[z][0] if k_==1 else 1e9 for z,k_ in enumerate((ki,kd))]
            if q_[0]<q_[1]: ki=0
            else: kd=0
        W[i]=dict(m=m,s=m[:,0],hi=hi,hd=hd,w=w,ki=ki,kd=kd,oi=oi,od=od,c=float(np.mean(np.minimum(m[:,3],m[:,4]))))
    # tramos seguidos de la misma calle: el ancho no salta en cada esquina
    nd=collections.defaultdict(list)
    for i in W: nd[E[i]['a']].append((i,0)); nd[E[i]['b']].append((i,1))
    def cab(i,z):
        c=np.asarray(E[i]['c']); p,q=(c[0],c[min(2,len(c)-1)]) if z==0 else (c[-1],c[max(-3,-len(c))]); d=q-p; return d/max(np.hypot(*d),1e-6)
    par=[]
    for n,l in nd.items():
        for u in range(len(l)):
            for v in range(u):
                (i,a),(j,b)=l[u],l[v]
                if i!=j and E[i]['cls']==E[j]['cls'] and E[i]['one']==E[j]['one'] and cab(i,a)@cab(j,b)<-.93 and abs(W[i]['w']-W[j]['w'])<2.2 and (W[i]['ki'],W[i]['kd']) in((W[j]['ki'],W[j]['kd']),(W[j]['kd'],W[j]['ki'])): par.append((i,j))
    peso={i:W[i]['c']*min(E[i]['len'],120) for i in W}; w0={i:W[i]['w'] for i in W}; w1=dict(w0); ve=collections.defaultdict(list)
    for i,j in par: ve[i].append(j); ve[j].append(i)
    for _ in range(12): w1={i:(w0[i]*peso[i]+sum(w1[j]*35 for j in ve[i]))/(peso[i]+35*len(ve[i])) for i in W}
    # corre los ejes al centro de la calzada
    cer={n for i in W for n in(E[i]['a'],E[i]['b'])}; es=[i for i,e in enumerate(E) if e['level']==0 and not e.get('rb') and i not in av and e['cls'] in centra.CL|SI and L[i].length>3 and (i in W or e['a'] in cer or e['b'] in cer)]; S={}; NN=[]; off=[0]; o=[]
    for i in es:
        n=max(3,int(np.ceil(L[i].length/2))); s=np.linspace(0,L[i].length,n+1); p=shapely.get_coordinates(shapely.line_interpolate_point(L[i],s)); S[i]=s; NN.append(centra.normal(p)); off.append(off[-1]+n+1); o.append(np.interp(s,W[i]['s'],(W[i]['hi']-W[i]['hd'])/2) if i in W else np.full(n+1,np.nan))
    centra.mueve(rd,es,S,np.vstack(NN),off,np.concatenate(o),L,fijo,log,TOPE=3.2,TNUDO=2.6)
    # calles de borde de barrio (junto a un solar, un colegio, un aparcamiento) que la densidad de edificios daba por campo: con ancho de calle y la trama urbana a menos de 40 m, llevan acera
    import scipy.ndimage as ndi; ur=ndi.binary_dilation(np.load('data/raw/urban5.npy'),iterations=8); nu=0
    for i in W:
        e=E[i]
        if e['urb'] or e['cls'] not in('residential','living_street','tertiary') or w1[i]<5.6 or e['name'].split(' ')[0].lower() in RURAL: continue
        p=shapely.get_coordinates(shapely.line_interpolate_point(L[i],np.linspace(0,1,9),normalized=True)); r,c=((p[:,1]-Y0+500)//5).astype(int),((p[:,0]-X0+500)//5).astype(int)
        if ur[np.clip(r,0,ur.shape[0]-1),np.clip(c,0,ur.shape[1]-1)].mean()>.6: e['urb']=True; e['sw']=max(e['sw'],1.8); nu+=1
    log('calles de borde que pasan a urbanas',nu)
    # los trozos sin medida (cortos, tapados) siguen a la calle que continúan
    nh=0
    for _ in range(4):
        nu_={}
        for i,e in enumerate(E):
            if i in W or i in av or e['level']!=0 or e.get('rb') or e['cls'] not in SI or e['sub']=='parking_aisle': continue
            v=[]
            for n,a in((e['a'],0),(e['b'],1)): v+=[(j,a!=b) for j,b in nd.get(n,()) if E[j]['cls']==e['cls'] and E[j]['one']==e['one'] and (E[j]['name']==e['name'] or e['len']<30) and cab(i,a)@cab(j,b)<-.9]      # a!=b: van en el mismo sentido
            if not v or (e['len']>90 and len(v)<2): continue
            j,mis=min(v,key=lambda z:abs(w1[z[0]]-np.mean([w1[y[0]] for y in v]))); q=W[j]; sw_=lambda a,b:(a,b) if mis else (b,a); ki,kd=sw_(q['ki'],q['kd']); oi,od=sw_(q['oi'],q['od']); nu_[i]=dict(m=None,w=float(np.mean([w1[y[0]] for y in v])),ki=ki,kd=kd,oi=oi,od=od,c=q['c']*.8,de=j)
        if not nu_: break
        for i,q in nu_.items(): W[i]=q; w1[i]=q['w']; nd[E[i]['a']].append((i,0)); nd[E[i]['b']].append((i,1)); nh+=1
        for i,q in nu_.items():
            if E[q['de']]['urb'] and not E[i]['urb'] and E[i]['len']<90: E[i]['urb']=True; E[i]['sw']=max(E[i]['sw'],E[q['de']]['sw'])
    log('tramos que heredan la sección de su calle',nh)
    # sitio que dejan los edificios alrededor del eje ya corrido: ninguna calzada se mete en una fachada
    G=centra.edificios(); T=shapely.STRtree(G); ks=list(W); ln=[shapely.LineString(np.asarray(E[i]['c'])[:,:2]) for i in ks]; nn=[max(3,int(l.length/2.5)) for l in ln]; pt=np.concatenate([shapely.line_interpolate_point(l,np.linspace(min(2.,l.length/4),l.length-min(2.,l.length/4),n)) for l,n in zip(ln,nn)]); D=np.full(len(pt),12.)
    (a_,_),d_=T.query_nearest(pt,max_distance=12.,return_distance=True,all_matches=False); D[a_]=d_; hol={}
    for i,a,n in zip(ks,np.r_[0,np.cumsum(nn)],nn): d=D[a:a+n]; hol[i]=99. if (d<.05).mean()>.25 else 2*float(np.percentile(d,12))-.3
    cam=[]
    for i,q in W.items():
        e=E[i]; n=max(1,e['lf']+e['lb']); w=w1[i]; mi=2.6 if e['one'] else 2.8; pk=(1 if q['kd']==1 else 0)|(2 if q['ki']==1 else 0); w=max(w,mi+2.*bin(pk).count('1'))
        if w>hol[i]:
            w=max(2.6,hol[i])
            if pk==3 and w<6.4: pk=2 if q['oi']>q['od'] else 1
            if pk and w<4.5: pk=0
        cam.append(w-e['w']); e['w']=round(w,2); e['med']=round(q['c'],2)
        lib=w-2.1*bin(pk).count('1'); pr=np.zeros(0) if q['m'] is None else q['m'][:,5]+q['m'][:,6]-q['m'][:,1]-q['m'][:,2]; pr=pr[np.isfinite(pr)]
        if e['cls']!='living_street' and e['surf']==0: e['pk']=pk; e['bat']=(1 if q['kd']==2 else 0)|(2 if q['ki']==2 else 0); e['oc']=[round(min(.97,max(.3,q[z])),2) for z in('od','oi')]      # coches por plaza, a la derecha y a la izquierda
        if e['lf']+e['lb']>0: 
            if e['one'] and e['rank']>=4 and e['len']>=60: e['lf']=max(1,e['lf']-1,min(4,e['lf']+1,int(round(lib/3.35))))      # de carril en carril: los trozos cortos guardan los suyos
            e['lw']=round(min(lib/(e['lf']+e['lb']),3.7),2)
        if e['sw']>0 and len(pr): e['sw']=float(np.clip(np.median(pr)/2+.25,.6,4.6))
    for _ in range(3):                      # un tramo entre dos de la misma calle con otro número de carriles hace embudo
        for i in W:
            e=E[i]
            if not e['one'] or e['rank']<4: continue
            v=[[E[j]['lf'] for j,b in nd.get(n,()) if j!=i and E[j]['name']==e['name'] and E[j]['one'] and cab(i,a)@cab(j,b)<-.9] for n,a in((e['a'],0),(e['b'],1))]
            if v[0] and v[1] and v[0][0]==v[1][0]!=e['lf'] and (e['w']-2.1*bin(e['pk']).count('1'))/v[0][0]>2.7: e['lf']=v[0][0]; e['lw']=round(min((e['w']-2.1*bin(e['pk']).count('1'))/e['lf'],3.7),2)
    log('secciones medidas',len(W),'· cambio de ancho p10 p50 p90',np.round(np.percentile(cam,[10,50,90]),1),'· con aparcamiento',sum(E[i]['pk']>0 for i in W),'· en batería',sum(E[i].get('bat',0)>0 for i in W)); return rd
