"""Edificios por parcela: altura calibrada, plantas, estilo, medianeras, fachada a calle, cubierta y rótulos comerciales."""
import sys,os; sys.path.insert(0,'pipeline')
import numpy as np,shapely,pickle,json,math,re,collections,time,pyarrow.parquet as pq
import shapely.affinity
from shapely import STRtree
from scipy.spatial import cKDTree
from scipy import ndimage as ndi
from geo import *; from pack import *
T0=time.time(); log=lambda *a:print(f'[{time.time()-T0:5.1f}s]',*a,flush=True)
d=pickle.load(open('data/raw/bld.pkl','rb')); rd=pickle.load(open('data/raw/roads.pkl','rb')); E=rd['E']; b=d['b']; gr=np.load('data/raw/ground5.npy')
from suelo import cota as smp
lmk={v['id']:k for k,v in json.load(open('docs/monumentos.json')).items() if v['id']}
sg=json.load(open('docs/singulares.json')); sgc=set(sg['catastro']); sgf=set(sg['fuera']); sgo=set(sg['overture']) # 31_singulares.py: edificios que dibuja lm_*.js con la planta del Catastro
# --- plantas: Catastro (EUBUCCO) como base; de Overture sólo lo que falta y los edificios singulares
import pnoa
ct=pickle.load(open('data/raw/catastro.pkl','rb')); cg=ct['g']; bad=~shapely.is_valid(cg); cg[bad]=shapely.make_valid(cg[bad]); og=np.array(d['g']); bad=~shapely.is_valid(og); og[bad]=shapely.make_valid(og[bad]); ot=STRtree(og)
i0,j0=STRtree(cg).query(og,predicate='intersects'); a0=shapely.area(shapely.intersection(og[i0],cg[j0])); cov=np.zeros(len(og)); np.add.at(cov,i0,a0); cov/=np.maximum(shapely.area(og),1); sing=np.array([x['id'] in lmk for x in b])
quita=np.zeros(len(cg),bool); m0=sing[i0]&(a0>.35*shapely.area(cg)[j0]); quita[j0[m0]]=True; log('Catastro bajo monumentos',quita.sum())
hgo=d['hg']; flo=d['fl']; G=[];S=[];NF=[];YR=[];US=[]
def add(g,s,nf,yr,us,minA):
    for q in (g.geoms if hasattr(g,'geoms') else [g]):
        if q.geom_type!='Polygon': continue
        q=q.simplify(.22)
        if q.area<minA or not q.is_valid or len(q.exterior.coords)<4: continue
        c=q.centroid
        if not(X0<=c.x<X1 and Y0<=c.y<7500) or math.hypot(c.x-3734,c.y-3932)<48: continue # la cima de Monteagudo la dibuja landmarks.js
        G.append(shapely.geometry.polygon.orient(shapely.Polygon(q.exterior,[r for r in q.interiors if shapely.Polygon(r).area>9]))); S.append(s); NF.append(nf); YR.append(yr); US.append(us)
UM={'1_residential':1,'3_industrial':2,'2_agriculture':3,'4_3_publicServices':4,'4_2_retail':5,'4_1_office':6}
# parcelas trazadas a mano sobre la ortofoto (parcelas.py, La Alberca): piscinas, pistas y rampas que el Catastro da por casas, y casas que le faltan
if os.path.exists('pipeline/parcelas.py'): import parcelas; qp=parcelas.quita(cg); quita|=qp; qo=parcelas.quita(og); PP=parcelas.pon(); ZM=parcelas.ZONA; log('trazados a mano: quitados',int(qp.sum()+qo.sum()),'· puestos',len(PP))
else: qo=np.zeros(len(og),bool); PP=[]; ZM=shapely.Polygon()
# --- parcelas dadas por edificio: el Catastro dibuja como planta campos, pistas, balsas, aparcamientos en superficie y jardines enteros. Las vistas en la ortofoto van en huellas.json; las demás, por regla:
# a) baja y grande con una casa detectada que ocupa del 8 al 30 %: es la finca; b) baja y con viales de aparcamiento por encima de los que la huella detectada se aparta: es el centro comercial con su aparcamiento
HU=json.load(open('pipeline/huellas.json')) if os.path.exists('pipeline/huellas.json') else {}; tcg=STRtree(cg); acg=shapely.area(cg); hcg=np.array([float(z) if z==z and z is not None else 0. for z in ct['height']]); lib=np.array([not quita[i] and ct['id'][i] not in sgc and ct['id'][i] not in sgf for i in range(len(cg))])
def enp(P): # la planta que contiene (o casi) cada punto
    o=[]
    for p in P:
        c=[i for i in tcg.query(shapely.Point(p).buffer(1.5),predicate='intersects') if lib[i]]
        if c: o.append(min(c,key=lambda i:(cg[i].distance(shapely.Point(p)),acg[i])))
    return o
def huella(i): o=[k for k in ot.query(cg[i],predicate='intersects') if not sing[k] and shapely.intersection(og[k],cg[i]).area>.3*shapely.area(og[k])]; return o,(shapely.intersection(shapely.union_all(og[o]),cg[i]) if o else shapely.Polygon())
nada_=set(enp(HU.get('nada') or [])); fin={i:huella(i)[1] for i in enp(HU.get('huella') or []) if i not in nada_}; nm=len(fin); vs=np.array([shapely.LineString(e['c']).buffer(e['w']/2) for e in E if e['level']==0 and e['rank']>0 and e['cls'] in('service','unknown') and len(e['c'])>1]); tv=STRtree(vs)
for i in np.where((acg>300)&(hcg<=6.5)&lib)[0]:
    if i in nada_ or i in fin or ZM.contains(shapely.Point(cg[i].centroid)): continue
    js=tv.query(cg[i],predicate='intersects'); via=shapely.intersection(cg[i],shapely.union_all(vs[js])).area if len(js) else 0; cm=via>max(25,.02*acg[i])
    if not cm and acg[i]>1300: continue
    o,u=huella(i); f=u.area/acg[i]
    if .08<=f<.30 and acg[i]<1300 and max(shapely.area(og[o]))>60 or cm and .08<f<.95 and shapely.intersection(u,shapely.union_all(vs[js])).area<.4*via: fin[i]=u
log('parcelas que no eran edificio',len(nada_),'· reducidas a su huella',nm,'a mano y',len(fin)-nm,'por regla · m² de menos',round(sum(acg[i] for i in nada_)+sum(acg[i]-u.area for i,u in fin.items())))
if HU.get('nada'): qo[ot.query(shapely.points(HU['nada']),predicate='within')[1]]=True; qo&=~sing # también lo que sólo vio la detección automática
for i,g in enumerate(cg):
    if quita[i] or ct['id'][i] in sgf or i in nada_: continue
    g=fin.get(i,g); h=ct['height'][i]; y=ct['age'][i]; add(g,-2 if ct['id'][i] in sgc else -1,h/2.5 if h==h else 1,y if y==y and 1500<y<2030 else 1975,UM.get(ct['type_source'][i],1),11)
for p in sg['extra']: add(shapely.Polygon(p),-2,2,2000,4,11)
for p,f_,*_ in PP: add(p,-1,f_,2015,1,11)
nc=len(G)
# toldos, pérgolas y marquesinas que la detección automática (Microsoft) tomó por edificios: sin parcela del Catastro, en plena vía o plaza peatonal o atravesados por una calle
ped=[shapely.LineString(e['c']).buffer(3. if e['cls']=='pedestrian' else .5) for e in E if e['level']==0 and e['cls'] in('pedestrian','living_street','residential','footway','tertiary','secondary','primary') and len(e['c'])>1]; ml=np.array(['Microsoft' in str(x['sources']) for x in b])&(cov<.12)&~sing; ki=np.where(ml)[0]; tol=np.zeros(len(og),bool)
qa,qb=STRtree(np.array(ped)).query(og[ki],predicate='intersects'); ia=shapely.area(shapely.intersection(og[ki][qa],np.array(ped)[qb])); tol[ki[qa[ia>np.minimum(6,.12*shapely.area(og[ki][qa]))]]]=True
cn=shapely.area(shapely.intersection(og[ki],shapely.union_all(cg[np.unique(STRtree(cg).query(shapely.box(300,-700,1700,1100),predicate='intersects'))]))); xy=shapely.get_coordinates(shapely.centroid(og[ki])); tol[ki[(np.hypot((xy[:,0]-900)/1.25,xy[:,1]-60)<620)&(cn<.12*shapely.area(og[ki]))]]=True # en el casco todo edificio tiene parcela
log('toldos quitados',tol.sum(),'de',ml.sum())
for i,g in enumerate(og):
    if b[i]['id'] in sgo or tol[i] or qo[i]: continue
    if sing[i] or cov[i]<.12: f=flo[i] if np.isfinite(flo[i]) else np.interp(hgo[i],[0,4.5,7,9.5,12,14.5,17,19,21.5,24,28,33,44],[1,1,1.8,2.7,3.6,4.6,5.8,7,8.2,10,12.5,15,20]) if np.isfinite(hgo[i]) else 1; add(g,i,f,2012 if cov[i]<.02 else 1980,1,45 if not sing[i] else 11)
S=np.array(S); G=np.array(G); n=len(G); F=np.clip(np.round(NF),1,26).astype(int); YR=np.array(YR); US=np.array(US); ar=shapely.area(G); C=shapely.get_coordinates(shapely.centroid(G)); rng=np.random.default_rng(30150); log('edificios',n,'de Catastro',nc); log('plantas',np.bincount(F))
# --- usos
lu=pq.read_table('data/raw/land_use.parquet',columns=['class','geometry']).to_pylist(); pr=lambda g:shapely.transform(g,lambda a:np.column_stack(fwd(a[:,0],a[:,1])))
def inside(cl):
    p=[pr(shapely.from_wkb(x['geometry'])) for x in lu if x['class'] in cl]; p=[x for x in p if 'Poly' in x.geom_type]; o=np.zeros(n,bool); o[STRtree(shapely.points(C)).query(p,predicate='contains')[1]]=True; return o
ind=(US==2)|(inside(['industrial','works'])&(US!=1)); ret=(US==5); edu=(US==4)|(inside(['school','university','hospital','college'])&(ar>300)&(US!=1))
# --- cubiertas: color y tipo reales, de la ortofoto
rc=np.full((n,3),np.nan); teja=np.zeros(n); tono=np.zeros(n); u_,v_=pnoa.px(C[:,0],C[:,1])
for i in np.lexsort((u_//256,v_//256)):
    q=G[i]; e=q.buffer(-.8); e=e if e.area>6 else q; x0,y0,x1,y1=e.bounds; st_=max(.5,math.sqrt(e.area/160)); X,Y=np.meshgrid(np.arange(x0,x1+.01,st_),np.arange(y0,y1+.01,st_)); X=X.ravel();Y=Y.ravel(); m=shapely.contains_xy(e,X,Y)
    if m.sum()<3: continue
    c=pnoa.sample(X[m],Y[m]); c=c[~np.isnan(c[:,0])]
    if len(c)<3: continue
    l=c.mean(1); c2=c[(l>=np.percentile(l,25))]; rc[i]=np.median(c2,0); teja[i]=((c[:,0]>c[:,2]*1.28)&(c[:,0]>c[:,1]*1.09)&(l>45)).mean()
k=np.isfinite(rc[:,0]); log('cubiertas con ortofoto',k.mean().round(3),'rojizas',(teja>.5).mean().round(3)); rc[~k]=(165,150,135)
# el Catastro dibuja algunas piscinas como construcciones: fuera, las pinta 24_vegetacion.py como agua
kp=~((rc[:,2]-rc[:,0]>14)&(rc[:,1]-rc[:,0]>6)&(ar<130)&(S<0)&(F<=2)); log('piscinas quitadas de los edificios',(~kp).sum()); G,S,F,YR,US,ar,C,rc,teja,tono,ind,ret,edu,k=[z[kp] for z in(G,S,F,YR,US,ar,C,rc,teja,tono,ind,ret,edu,k)]; n=len(G)
# casetas y restos de planta (<90 m²) metidos en el hueco de una rampa: su portal quedaba en mitad del carril ((610,1809))
hu=[x for x in E if x['level']<0 and x['rank']>0 and x['len']<60]; kp=np.ones(n,bool)
if hu: kp[STRtree(G).query(np.array([shapely.LineString(x['c']).buffer(x['w']/2+.6,cap_style='flat') for x in hu]),predicate='intersects')[1]]=False; kp|=ar>=90
log('restos en rampas quitados',(~kp).sum(),np.round(C[~kp][:12]).astype(int).tolist()); G,S,F,YR,US,ar,C,rc,teja,tono,ind,ret,edu,k=[z[kp] for z in(G,S,F,YR,US,ar,C,rc,teja,tono,ind,ret,edu,k)]; n=len(G)
# derribados o tapados por una calle nueva, vistos uno a uno en la ortofoto (pipeline/derribos.json): 'antes' quita la planta entera, 'tras' sólo el resto que deja el recorte por la calzada
DER=json.load(open('pipeline/derribos.json')) if os.path.exists('pipeline/derribos.json') else {}
def derri(que):
    v=np.ones(len(G),bool); P=DER.get(que) or []
    if P: _,b_=STRtree(G).query(shapely.points(P),predicate='within'); v[b_]=False; v|=(S>=0)&np.array([bool(sing[z]) if z>=0 else False for z in S])
    log('derribos',que,(~v).sum(),'de',len(P)); return v
kp=derri('antes'); G,S,F,YR,US,ar,C,rc,teja,tono,ind,ret,edu,k=[z[kp] for z in(G,S,F,YR,US,ar,C,rc,teja,tono,ind,ret,edu,k)]; n=len(G)
# --- la planta del Catastro y el eje de OSM no siempre casan (2-4 m): el edificio que invade la calzada se recorta lo justo para que quepa un coche.
# Si la calle lo parte (un pasaje), quedan todos los trozos de más de 20 m², cada uno como edificio. Si se pierde más de un cuarto de la planta no es un desajuste: se deja entero (docs/recortes.json, para mirarlos)
# Regla: nadie pisa la calzada dibujada (con sus dos semianchos, si están medidos) ni la acera, hasta 1,2 m, allí donde la alineación de esa calle deja sitio para ella (dl/dr de 10_roads: cuartil bajo de lo que hay libre a cada lado).
# Si con ese recorte se pierde más de un cuarto de la planta, se quita sólo la calzada (hasta media planta) y, si ni así, se prueba con el paso justo de un coche; en vías de servicio (pasajes, garajes), siempre éste
ej=[x for x in E if x['level']==0 and x['rank']>0 and len(x['c'])>1]; lj=np.array([shapely.LineString(x['c']) for x in ej]); GRA=('primary','secondary','tertiary'); SER=('service','unknown')
justo=np.array([x['w']/2 if x['cls'] in GRA else min(x['w']/2,1.4 if x['cls'] in SER else 1.6) for x in ej]); lado=[]
for sg_,kh,kd_ in((1,'hi','dl'),(-1,'hd','dr')):
    h_=np.array([j_ if x['cls'] in SER else x.get(kh) or x['w']/2 for x,j_ in zip(ej,justo)]); ac_=np.array([0 if x['cls'] in SER+('motorway','trunk','track') else np.clip(x[kd_]-h-.1,0,1.2) for x,h in zip(ej,h_)]); lado.append(([l.buffer(sg_*(h+a),single_sided=True) for l,h,a in zip(lj,h_,ac_)],[l.buffer(sg_*h,single_sided=True) for l,h in zip(lj,h_)]))
fd=np.array([shapely.union(shapely.make_valid(l.buffer((x.get('hi') or x['w']/2)+.3,single_sided=True)),shapely.make_valid(l.buffer(-(x.get('hd') or x['w']/2)-.3,single_sided=True))) for l,x in zip(lj,ej)]); fr=shapely.buffer(lj,justo,cap_style='flat'); fn=shapely.buffer(lj,[0 if x['cls'] in SER+('motorway','trunk','track','pedestrian','living_street') or x.get('hi') else x['w']/2+1.2 for x in ej],cap_style='flat'); fa,fc=(np.array([shapely.union(shapely.make_valid(x),shapely.make_valid(y)) for x,y in zip(lado[0][k_],lado[1][k_])]) for k_ in(0,1)); cen=shapely.buffer(lj,[min(j_ if x['cls'] in SER else x['w']/2,x.get('hi') or 99,x.get('hd') or 99) for x,j_ in zip(ej,justo)],cap_style='flat'); fa,fc=(shapely.union(z_,cen) for z_ in(fa,fc)); inv=collections.defaultdict(list); a,e=STRtree(shapely.union(shapely.union(fa,fn),fd)).query(G,predicate='intersects')
for q,j in zip(a,e):
    if (S[q]==-1 or S[q]>=0 and (not sing[S[q]] or ej[j]['cls'] in GRA)) and (ej[j]['cls'] not in SER or not any(G[q].contains(shapely.Point(p)) for p in(ej[j]['c'][0],ej[j]['c'][-1]))): inv[int(q)].append(j)
nr=0; perd=0.; mas=[]; duda=[]; nada=[]; ajus=0
def corta(q,fs,mi=.75):
    g=shapely.make_valid(G[q].difference(shapely.union_all(fs))); p=sorted((x for x in shapely.get_parts(shapely.get_parts(g)) if x.geom_type=='Polygon'),key=lambda x:-x.area); p=p[:1]+[x for x in p[1:] if x.area>20]; p=[y if (y:=x.buffer(-.3,join_style='mitre').buffer(.3,join_style='mitre').simplify(.2)).is_valid and y.geom_type=='Polygon' and y.area>.9*x.area else x for x in p]; que=sum(x.area for x in p); return p,que,not p or p[0].area<11 or que<mi*ar[q] or (mi<.75 and que<30)
for q,js in inv.items():
    if S[q]>=0 and not sing[S[q]]:      # sin parcela del Catastro y atravesado por una calle: detección falsa (sombras, asfalto nuevo); dejaba paredes de 3,5 m cruzadas en la avenida de Levante y en Ibn Mardanis
        cs=[j for j in js if ej[j]['cls'] not in SER]
        if cs and corta(q,fr[cs])[1]<.85*ar[q]: nada.append(q); continue
    sv=[j for j in js if ej[j]['cls'] in SER]; mal=True
    if F[q]<=2: p,que,mal=corta(q,[*fa[js],*fd[js]],.7) # lo bajo no pisa nada de lo dibujado, tampoco el carril de un aparcamiento
    elif sv: p,que,mal=corta(q,[*fa[js],*fd[sv]],.93) # lo alto sólo cede la esquina
    if mal and F[q]<=2: p,que,mal=corta(q,fd[js],.5)
    if mal: p,que,mal=corta(q,[*fa[js],*fn[js]] if YR[q]>=1979 else fa[js]) # lo nuevo se hizo ya con su acera
    if mal: p,que,mal=corta(q,fa[js])
    if mal: p,que,mal=corta(q,fc[js],.5) # sin acera: mejor una casa con menos fondo, que no se ve, que una casa en mitad de la calle
    if mal and F[q]<=1 and ar[q]<90: # caseta, cochera o casa de una planta: no se deja con medio cuerpo en la calzada; se queda lo que cabe fuera y, si no llega a caseta, se quita
        p,que,_=corta(q,fd[js],.01); mal=not p or p[0].area<6 or p[0].buffer(-.8).is_empty
        if mal and any(ej[j]['cls'] not in SER for j in js): nada.append(q); continue
    if mal: p,que,mal=corta(q,fr[js]); ajus+=1
    if mal: # pasa por medio: con dejar sitio a un coche basta; si no queda casa, es que ya no está (o el eje va mal) y estorba más que ayuda
        p,que,mal=corta(q,fr[js],.4)
        if mal and S[q]<0:      # sigue en medio: lo bajo y pequeño se quita; lo demás se abre por donde pasa la calle, salvo los pasajes de servicio bajo edificios grandes (22_graph.py los saca del tráfico)
            cs=[j for j in js if ej[j]['cls'] not in SER]
            if F[q]<=2 and ar[q]<400: nada.append(q); continue
            if cs: p,que,_=corta(q,fr[cs]); mal=not p or p[0].area<11 or que<30
    if ar[q]-que<.2: continue
    if mal: duda.append([round(C[q,0]),round(C[q,1]),round(ar[q]),round(que),int(F[q])]); continue
    perd+=ar[q]-que; nr+=1; p=[shapely.geometry.polygon.orient(x) for x in p]; G[q]=p[0]; mas+=[(q,x) for x in p[1:]]
log('con el paso justo de un coche',ajus,'quitados',len(nada),[(round(C[q,0]),round(C[q,1]),round(ar[q]),int(F[q]),int(S[q]>=0)) for q in sorted(nada,key=lambda q:-ar[q])[:40]])
if mas:
    v=np.array([q for q,_ in mas]); S,F,YR,US,rc,teja,tono,ind,ret,edu,k=[np.concatenate([z,z[v]]) for z in(S,F,YR,US,rc,teja,tono,ind,ret,edu,k)]; g=np.empty(len(mas),object); g[:]=[x for _,x in mas]; G=np.concatenate([G,g]); n=len(G)
if nada: v=np.ones(n,bool); v[nada]=False; G,S,F,YR,US,rc,teja,tono,ind,ret,edu,k=[z[v] for z in(G,S,F,YR,US,rc,teja,tono,ind,ret,edu,k)]; n=len(G)
kp=derri('tras'); G,S,F,YR,US,rc,teja,tono,ind,ret,edu,k=[z[kp] for z in(G,S,F,YR,US,rc,teja,tono,ind,ret,edu,k)]; n=len(G)
ar=shapely.area(G); C=shapely.get_coordinates(shapely.centroid(G)); json.dump(sorted(duda,key=lambda x:x[3]-x[2]),open('docs/recortes.json','w')); log('edificios recortados por la calzada',nr,'de',len(inv),'· m² perdidos',round(perd),'· trozos separados',len(mas),'· sin recortar por perder más de un cuarto',len(duda))
# retranqueos vistos en foto que el Catastro no da: [x, y, metros]; se retira la cara que mira a la calle más próxima y la trasera no se mueve
for x_,y_,d_ in json.load(open('pipeline/retranqueos.json')):
    for i in STRtree(G).query(shapely.Point(x_,y_),predicate='within'):
        j=min((shapely.distance(l,G[i]),k_) for k_,l in enumerate(lj) if ej[k_]['cls'] not in SER and abs(ej[k_]['c'][0][0]-x_)<400)[1]; c_=np.asarray(G[i].exterior.coords)[:,:2]; e_=c_[1:]-c_[:-1]; l_=np.hypot(*e_.T); v_=shapely.get_coordinates(shapely.shortest_line(shapely.centroid(G[i]),lj[j])); v_=v_[1]-v_[0]; no_=np.column_stack([e_[:,1],-e_[:,0]])/np.maximum(l_,.01)[:,None]; m_=np.where((l_>5)&(no_@v_>0))[0]
        if not len(m_): continue
        g=G[i].intersection(shapely.affinity.translate(G[i],*(-no_[m_[np.argmax(l_[m_])]]*d_)))
        if g.geom_type=='Polygon' and g.is_valid: print('retranqueo',x_,y_,round(G[i].area),'→',round(g.area)); G[i]=shapely.geometry.polygon.orient(g)
# --- paredes
tr=STRtree(G)
# una pared que linda sólo en parte con el vecino (o con dos de distinta altura) se parte por donde cambia: si no, se escondería entera y se vería el edificio por dentro
def linda(P,q):
    r_=np.full(len(P),-1); a,e=tr.query(shapely.points(P),predicate='within'); ok=q[a]!=e; r_[a[ok]]=F[e[ok]]; return r_
AN=[(i,k,j) for i,q in enumerate(G) for k,r in enumerate([q.exterior,*q.interiors]) for j in range(len(r.coords)-1)]; AN=np.array(AN); AC=np.vstack([np.hstack([c[:-1],c[1:]]) for q in G for r in [q.exterior,*q.interiors] for c in (np.asarray(r.coords)[:,:2],)])
at=AC[:,2:]-AC[:,:2]; AL=np.hypot(*at.T); at/=np.maximum(AL,1e-6)[:,None]; aN=np.column_stack([at[:,1],-at[:,0]]); s_=np.where(AL>1.2)[0]; q_=AN[s_,0]; f0,f1,f2=[linda(AC[s_,:2]+at[s_]*d[:,None]+aN[s_]*.6,q_) for d in(np.full(len(s_),.35),AL[s_]/2,AL[s_]-.35)]; s_=s_[(f0!=f1)|(f1!=f2)]
nm=np.maximum(3,np.ceil(AL[s_]/.35).astype(int)); w_=np.repeat(s_,nm); o_=np.arange(len(w_))-np.repeat(np.r_[0,np.cumsum(nm)[:-1]],nm); d_=(o_+.5)*AL[w_]/np.repeat(nm,nm); es=linda(AC[w_,:2]+at[w_]*d_[:,None]+aN[w_]*.6,AN[w_,0]); pun={}
for e_,g_ in zip(s_,np.split(es,np.cumsum(nm)[:-1])):
    n_=len(g_); paso_=AL[e_]/n_; c_=[k*paso_ for k in np.where(g_[1:]!=g_[:-1])[0]+1]; u_=[]
    for c in c_:
        if c-(u_[-1] if u_ else 0)>.6 and AL[e_]-c>.6: u_.append(c)
    if u_: i,k,j=AN[e_]; pun.setdefault(int(i),{}).setdefault(int(k),{})[int(j)]=[AC[e_,:2]+at[e_]*c for c in u_]
for i,an in pun.items():
    rr=[]
    for k,r in enumerate([G[i].exterior,*G[i].interiors]):
        co=np.asarray(r.coords)[:-1,:2]; rr.append([p for j,x in enumerate(co) for p in(x,*an.get(k,{}).get(j,[]))])
    G[i]=shapely.Polygon(rr[0],rr[1:])
log('paredes partidas por medianería a medias',sum(len(v) for a in pun.values() for v in a.values()),'en',len(pun),'edificios'); tr=STRtree(G); W=[];wo=[]
for i,q in enumerate(G):
    for r in [q.exterior,*q.interiors]:
        c=np.asarray(r.coords)[:,:2]
        for a,e in zip(c[:-1],c[1:]): W.append((*a,*e)); wo.append(i)
W=np.array(W);wo=np.array(wo); m=(W[:,:2]+W[:,2:])/2; t=W[:,2:]-W[:,:2]; L=np.hypot(*t.T); t/=np.maximum(L,1e-6)[:,None]; N=np.column_stack([t[:,1],-t[:,0]]); mW=m
urb=np.load('data/raw/urban5.npy'); uat=lambda x,y:urb[np.clip(((y-Y0+500)/5).astype(int),0,urb.shape[0]-1),np.clip(((x-X0+500)/5).astype(int),0,urb.shape[1]-1)]
u=uat(C[:,0],C[:,1])
nb=np.full(len(W),-1); a,e=tr.query(shapely.points(m+N*.6),predicate='within'); ok=wo[a]!=e; nb[a[ok]]=e[ok]
party=np.bincount(wo[nb>=0],L[nb>=0],n)/np.maximum(np.bincount(wo,L,n),1)
# estilos: 0 casco histórico,1 bloque ladrillo,2 bloque enfoscado,3 chalé,4 nave,5 casa entre medianeras,6 oficinas/vidrio,7 institucional
# época: 0 <1940 · 1 autarquía · 2 desarrollismo 60-78 · 3 1979-95 · 4 burbuja 96-2010 · 5 reciente
ep=np.digitize(YR,[1940,1960,1979,1996,2011]); hist=(np.hypot((C[:,0]-900)/1.25,C[:,1]-60)<620)&(C[:,1]>-250)
rs=rng.random(n); lad=np.array([.05,.12,.55,.78,.42,.10])[ep]; blo=(F>=4)|((F==3)&(ar>230)&(party>.12)&(ep>=1)); st=np.where(blo,np.where(rs<lad,1,2),np.where(party>.18,5,3))
st=np.where(hist&(((ep<=1)&(F<=7))|((ep==2)&(F<=3))),0,st); st=np.where((ep==0)&blo&u,0,st); st=np.where(((US==6)&(F>=3))|((F>=7)&(ep>=4)&(rs>.95)),6,st)
st=np.where((ind&(ar>130)&(F<=5))|((US!=1)&(ar>900)&(F<=2)&~edu),4,st); st=np.where(edu&(ar>220),7,st); st=np.where(ret&(ar>700)&(F<=4),4,st); st=np.where((US==3)&(ar>400)&(F<=2),4,st); F=np.where(st==4,np.clip(F,2,4),F); st=np.where((ep==0)&(st==3)&(party>.05),5,st)
shed=(F<=1)&((ar<26)|((ar<60)&(US!=1)))
# --- fichas de fachada (08_fichas.py): la propia si hay foto; si no, la presta el vecino más parecido (misma promoción) o, al azar, uno de su época, altura y barrio
import importlib.util as iu; sp=iu.spec_from_file_location('fichas','pipeline/08_fichas.py'); FC=iu.module_from_spec(sp); sp.loader.exec_module(FC); FI=np.zeros(n,np.uint16); FR=np.zeros((0,40),np.uint8); fF=np.zeros(n,int)
F0=F.copy(); fj={r:q for r,q in json.load(open(FC.FJ)).items() if 'no' not in q} if os.path.exists(FC.FJ) else {}
if fj:
    rf=np.array([s_.split('.')[-1].split('_')[0] for s_ in ct['id_source']]); K=list(fj); FR=np.array([FC.fila(fj[r]) for r in K]); ix_={r:k for k,r in enumerate(K)}; sel=np.where(np.isin(rf,K))[0]; pt_=shapely.point_on_surface(G); a,e=STRtree(np.array(cg)[sel]).query(pt_,predicate='within'); pro=np.full(n,-1); pro[a]=[ix_[rf[sel[j]]] for j in e]
    pro[shed]=-1; dn=np.array([max(np.where(pro==k)[0],key=lambda i:ar[i]*F[i],default=-1) for k in range(len(K))])
    for k,i in enumerate(dn): # las plantas contadas valen para el cuerpo principal; su material decide si es bloque de ladrillo o enfoscado
        if i>=0 and 'F' in fj[K[k]] and abs(int(fj[K[k]]['F'])-F[i])<=4: F[i]=int(fj[K[k]]['F'])
    fF=pro>=0; FI[fF]=pro[fF]+1; vz_=np.array([FC.zona(*c) for c in C]); D_=dn[dn>=0]; kD=np.where(dn>=0)[0]; r2=np.random.default_rng(77); fam=lambda s_:np.where(np.isin(s_,[1,2]),1,s_); fD=fam(st[D_]); fT=fam(st); ves=azar=0
    FR,habit=FC.domadas(FR,[vz_[i] if i>=0 else '' for i in dn]); usa=collections.defaultdict(list); rep=0 # dónde se ha prestado ya cada ficha: no se repite a menos de 80 m
    cel=lambda i:(int(C[i][0]//80),int(C[i][1]//80))
    def cerca(i,r=80): x,y=cel(i); return [k for a in(-1,0,1) for b_ in(-1,0,1) for k,u_,v_ in usa[x+a,y+b_] if math.hypot(u_-C[i][0],v_-C[i][1])<r]
    def presta(i,k): usa[cel(i)].append((k,*C[i])); return 0x8000|(len(K)*(1+(int(C[i][0]*3+C[i][1]*5)%FC.VAR))+k+1)
    for i in np.where(fF)[0]: usa[cel(i)].append((pro[i],*C[i]))
    for i in np.where(~fF&~shed&np.isin(st,[0,1,2,3,5])&(S==-1))[0]:
        m_=np.where(fD==fT[i])[0]
        if len(m_)<4: continue
        j=D_[m_]; d_=np.hypot(*(C[j]-C[i]).T); g_=(d_<70)&(np.abs(YR[j]-YR[i])<=1)&(np.abs(F[j]-F[i])<=1)
        g_&=(np.abs(YR[j]-YR[i])<1)&(F[j]==F[i])&(np.abs(ar[j]-ar[i])<.3*ar[i]) # misma promoción: el gemelo de al lado sí se repite, pero sólo una vez
        if g_.any():
            k_=kD[m_[np.where(g_)[0][np.argmin(d_[g_])]]]
            if cerca(i).count(k_)<2: FI[i]=presta(i,k_); ves+=1; continue
        w=np.exp(-np.abs(ep[j]-ep[i])*1.4-np.abs(np.minimum(F[j],9)-min(F[i],9))/(1.1 if F[i]<4 else 2.5)-d_/1500)*np.where(vz_[j]==vz_[i],2.,1.)*(np.abs(ep[j]-ep[i])<=1)*np.where((F[i]==3)&(FR[kD[m_],3]==1),2.6,1.) # las de tres plantas, más de la mitad en ladrillo
        if (w>0).sum()<4 or w.sum()<=0: continue
        if r2.random()>min(.85,(w>0).sum()/14): continue # con pocas fotos parecidas, parte sigue con el programa inventado: si no, saldrían todos iguales
        c_=np.where(w>0)[0]; o_=c_[np.argsort(-w[c_]*r2.random(len(c_)))][:40]; q_=np.where(~np.isin(kD[m_[o_]],cerca(i)))[0]
        if not len(q_): rep+=1; continue # todas usadas cerca: mejor el programa inventado, de colores corrientes
        FI[i]=presta(i,kD[m_[o_[q_[0]]]]); azar+=1
    L_=FI>0; mt=FR[(FI[L_]&0x7fff).astype(int)-1,3]; q_=np.isin(st[L_],[1,2])&(mt>0); s_=st[L_]; s_[q_]=np.where(mt[q_]==1,1,2); s_[q_&(mt==6)]=6; st[L_]=s_; log('fichas',len(K),'edificios con foto',fF.sum(),'del vecino',ves,'de su tipo',azar,'sin ficha por no repetir',rep)
# contado en 130 fotos: de tres plantas del Catastro se ven dos a la calle (32 de 36; la otra es el casetón de la escalera o un trastero detrás); de dos, una de cada cinco enseña sólo una (más en las antiguas); de cuatro, la mitad; de cinco o más, casi siempre falta una
rc_=np.random.default_rng(411); vF=np.zeros(n,bool)
if fj:
    for k,r in enumerate(fj):
        if dn[k]>=0 and 'F' in fj[r]: vF[dn[k]]=True
pc=np.where(np.isin(st,[3,5])&(F==3),.87,np.where((st==5)&(F==2),np.where(ep<=1,.38,.15),np.where((st==3)&(F==2),.12,np.where(np.isin(st,[1,2])&(F==3),.85,np.where(np.isin(st,[1,2])&(F==4),.5,0.))))); cas=(rc_.random(n)<pc)&~vF&~shed&(S==-1); F=np.where(cas,F-1,F); cas|=vF&(F0>F); log('casetones',cas.sum())
# áticos retranqueados: la última planta se separa de la calle (se resuelve más abajo, cuando se sabe qué paredes dan a la calle)
wat=(st!=0)&np.isin(st,[1,2])&(F>=5)&(ar>140)&(rng.random(n)<np.array([.0,.1,.42,.55,.85,.8])[ep])
for k,r in enumerate(fj): # ático visto o descartado en la foto
    if dn[k]>=0 and 'at' not in fj[r] and 'F' in fj[r]: wat[dn[k]]=False # las contadas son las que dan a la calle
    if 'at' in fj[r] and dn[k]>=0: wat[dn[k]]=fj[r]['at']=='1' and F[dn[k]]>=3
F=np.where(wat,F-1,F); c5=~wat&~vF&np.isin(st,[1,2])&(F>=5)&(S==-1)&(rc_.random(n)<.6); F=np.where(c5,F-1,F); cas|=c5
hgt=np.where(np.isin(st,[0,1,2,6]),4.0+3.0*(F-1),np.where(st==4,3.6*F,np.where(st==7,3.7*F,3.1*F+.2))); hgt=np.where(shed,2.6,hgt)
roof=np.where((teja>.5)&(ar<900)&(F<=5)&~wat&~shed&(st!=4),1,0); roof=np.where((st==4)&(ar<9000)&(ar>150),2,roof); roof=np.where(~k&np.isin(st,[3,5]),(rng.random(n)<.5)*1,roof)
gz=smp(C[:,0],C[:,1]); vz=smp(W[:,0],W[:,1]); lo=gz.copy(); np.minimum.at(lo,wo,vz); hi=gz.copy(); np.maximum.at(hi,wo,vz); base=lo; top=(lo*.4+hi*.6)+hgt; log('desnivel p99',np.percentile(hi-lo,99).round(1))
# --- fachada a calle
rl=[i for i,x in enumerate(E) if x['level']==0 and x['cls'] not in('track','path','motorway')]; rt=STRtree([shapely.LineString(E[i]['c']) for i in rl]); P=shapely.points(m+N*1.); q,ei=rt.query_nearest(P,max_distance=16,all_matches=False)
kind=np.full(len(W),2,np.uint8); near=shapely.shortest_line(P[q],np.array([shapely.LineString(E[rl[j]]['c']) for j in ei])); nc=shapely.get_coordinates(near).reshape(-1,2,2); v=nc[:,1]-nc[:,0]; ds=np.hypot(*v.T); cosn=(v*N[q]).sum(1)/np.maximum(ds,.01)
lim=np.array([E[rl[j]]['w']/2+max(E[rl[j]]['sw'],1)+4.5 for j in ei]); s=(ds<np.maximum(lim,7))&((cosn>.45)|(ds<.3)); kind[q[s]]=1; wrank=np.zeros(len(W)); wrank[q]=[E[rl[j]]['rank'] for j in ei]; via=np.full(len(W),-1); via[q]=ei
kind[nb>=0]=3; nt=np.zeros(len(W)); nt[nb>=0]=top[nb[nb>=0]]; nt=np.clip(np.where(nb>=0,(nt-base[wo])*4,0),0,255).astype(np.uint8)
log('paredes',len(W),np.bincount(kind))
flag=np.zeros(n,np.uint8); flag[S==-2]=1
for j,i in enumerate(S):
    if i>=0 and b[i]['id'] in lmk: flag[j]|=1
flag[shed]|=2; flag[u]|=4
# --- rótulos: comercios de Overture Places en la fachada más próxima
pl=pq.read_table('data/raw/place.parquet').to_pylist(); px=[]
skip=re.compile(r'mountain|river|park$|bus_station|landmark|street|bridge|train|metro|parking|atm|neighborhood|topic|public_plaza',re.I)
def cat(x):
    c=(x.get('categories') or {}).get('primary') or (x.get('taxonomy') or {}).get('primary') or x.get('basic_category') or ''; return c or ''
# el rótulo dice el tipo de negocio, nunca el nombre: ni marcas ni nombres de personas. (categoría, letreros posibles, ramo del escaparate); lo que no está aquí son despachos y empresas de piso, sin local a la calle
CK=[(r'pharm|farmac|drugstore','Farmacia',1),(r'barber','Barbería',5),(r'hair','Peluquería|Peluquería|Peluqueros|Salón de peluquería',5),(r'nail','Uñas|Manicura',5),(r'cosmetic|fragrance|beauty_(supply|product)|perfum','Perfumería|Cosmética',5),(r'beauty|spa$|esthet|laser|skin|massage|wellness|tattoo','Estética|Centro de estética|Belleza',5),
 (r'ice_cream|dessert|candy|custom_cakes','Heladería|Pastelería|Confitería|Dulces',2),(r'bakery|churr','Panadería|Horno|Confitería|Pan y café',2),(r'coffee|cafe$|tea_','Cafetería|Café|Café bar|Desayunos',2),(r'pizz|italian','Pizzería|Cocina italiana',2),(r'burger|kebab|fast_food|chicken|sandwich|turkish','Hamburguesería|Kebab|Asador de pollos|Comidas para llevar',2),(r'chinese|japan|sushi|asian|thai|indian','Cocina oriental|Restaurante',2),(r'restaurant|food_and_drink|caterer|cafeteria','Restaurante|Mesón|Casa de comidas|Restaurante|Arrocería|Asador',2),(r'tapas','Tapas|Taberna|Bar de tapas|Tapas y vinos',2),(r'^bar|pub$|beer|cocktail|night|lounge|dance_club|_bar$','Bar|Cervecería|Café bar|Taberna|Copas',2),
 (r'bank|credit_union|atm','Banco|Caja',3),(r'insur','Seguros',3),(r'real_estate|property|home_developer|holiday_rental','Inmobiliaria|Pisos',12),(r'travel_|tour','Viajes',12),(r'driving_school','Autoescuela',9),(r'lottery','Loterías',11),(r'tobacco|smoke|vape','Estanco|Tabacos',11),
 (r'butcher','Carnicería|Charcutería',4),(r'fishm|seafood','Pescadería',4),(r'produce','Frutería|Frutas y verduras',4),(r'winery|liquor|wine','Vinos|Bodega',4),(r'health_food|herb|vitamin','Herbolario|Dietética',4),(r'grocer|super|market$|convenience|food_and_bev|deli$','Alimentación|Supermercado|Ultramarinos|Comestibles',4),
 (r'shoe','Zapatería|Calzados',6),(r'women','Moda mujer|Boutique|Moda',6),(r'mens_','Moda hombre|Sastrería',6),(r'child.*cloth|baby','Moda infantil',6),(r'bridal','Novias',6),(r'lingerie','Lencería|Corsetería',6),(r'cloth|fashion|apparel|sewing|boutique','Moda|Boutique|Ropa|Complementos|Arreglos de ropa',6),(r'sporting|bike|bicycle','Deportes|Bicicletas',6),
 (r'jewel|watch','Joyería|Joyería y relojería|Relojería',11),(r'book|librar|comic','Librería',10),(r'printing|office_suppl|stationer|copy','Papelería|Copistería|Imprenta',10),(r'mobile|phone|telecom|computer|electronics','Telefonía|Informática|Electrónica',11),(r'furniture|mattress|home_goods|lighting|interior','Muebles|Decoración|Colchones|Iluminación|Hogar',11),(r'hardware|locksmith|paint|building_supply|home_improv|plumb','Ferretería|Pinturas|Cerrajería|Saneamientos',11),(r'flor|flower|gift|toy|craft|hobby|party_s','Regalos|Juguetes|Floristería|Manualidades|Papelería',11),(r'^pet|veter','Clínica veterinaria|Mascotas',7),(r'laundr|dry_clean','Tintorería|Lavandería',11),(r'photo|camera','Fotografía',11),(r'appliance|second_hand|fabric|shopping$|store$|shop$','Bazar|Electrodomésticos|Regalos|Tejidos|Hogar',11),
 (r'eyewear|optom|optic','Óptica|Óptica y audífonos',7),(r'dent','Clínica dental|Dentista',7),(r'podia|physic|physio|clinic|doctor|medic|nutri|ophthal|gynec|speech','Clínica|Fisioterapia|Podología|Centro médico',7),
 (r'tire','Neumáticos',8),(r'auto_dealer|car_dealer|auto_broker|motorcycle_dealer|car_rental','Automóviles|Motos',8),(r'auto_parts','Recambios',8),(r'car_wash|gas_station','Lavado|Estación de servicio',8),(r'^auto|motor|garage|car_','Taller mecánico|Talleres|Chapa y pintura|Electricidad del automóvil',8),
 (r'gym|fitness|pilates|yoga|martial|sport','Gimnasio|Pilates|Gimnasio',9),(r'preschool|child_care','Escuela infantil',9),(r'dance|music_school|language|tutor|academy|vocational|specialty_school','Academia|Academia de idiomas|Escuela de baile|Academia de música',9),(r'hotel|lodging','Hotel|Hostal',12),(r'post_office|shipping|courier','Envíos|Paquetería',12),(r'manufact|wholesal|suppl|warehouse|industr|metal|machine|distribut|freight|equipment','Almacén|Suministros|Industrias|Distribuciones|Talleres',8)]
CK=[(re.compile(r),v.split('|'),k) for r,v,k in CK]
for x in pl:
    nm=(x['names'] or {}).get('primary') or ''; c=cat(x)
    if not nm or skip.search(c) or (x.get('confidence') or 0)<.5 or x.get('operating_status') in('permanently_closed',): continue
    q_=next(((v,k) for r,v,k in CK if r.search(c)),None)
    if q_ is None: continue
    g=shapely.from_wkb(x['geometry']); px.append((g.x,g.y,q_[0][int(x['id'][:6],16)%len(q_[0])],q_[1],x.get('confidence') or 0))
P=np.column_stack(fwd(np.array([p[0] for p in px]),np.array([p[1] for p in px]))); log('comercios',len(px))
sinl=np.zeros(n,bool); k_=np.where((FI>0)&(FI<0x8000)&(fF>=0))[0]; sinl[k_]=FR[FI[k_].astype(int)-1,27]==1 # ficha propia con co=0: en la foto no hay local, así que ni rótulo ni escaparate
fw=np.where((kind==1)&(L>2.6)&(flag[wo]&3==0)&~sinl[wo])[0]; wl=shapely.linestrings(W[fw].reshape(-1,2,2)); wt=STRtree(wl); q,j=wt.query_nearest(shapely.points(P),max_distance=22,all_matches=False)
used=collections.defaultdict(list); signs=[]; o=np.argsort([-px[i][4] for i in q])
# carteles de tienda que salen en las fotos de calle (08b_objetos.py), agrupados a 3 m: el rótulo del mapa más próximo se corre hasta ellos, y donde no hay ninguno va uno genérico
OB='data/raw/calle/objetos.json'; ob=np.array([(z['x'],z['y']) for z in json.load(open(OB)) if z['v']=='object--sign--store']) if os.path.exists(OB) else np.zeros((0,2)); la_=np.arange(len(ob)); visto=collections.defaultdict(list)
for x_,y_ in STRtree(shapely.points(ob)).query(shapely.points(ob),predicate='dwithin',distance=3).T if len(ob) else []: la_[la_==max(la_[x_],la_[y_])]=min(la_[x_],la_[y_])
ob=np.array([ob[la_==k].mean(0) for k in np.unique(la_)]) if len(ob) else ob; qo,jo=wt.query_nearest(shapely.points(ob),max_distance=9,all_matches=False) if len(ob) else ([],[])
for x_,y_ in zip(qo,jo): w=fw[y_]; visto[w].append(float((ob[x_]-W[w,:2])@t[w]))
for z in o:
    i,w=q[z],fw[j[z]]; wd=min(max(2.2,.34*len(px[i][2])+.6),5.2,L[w]-.5); pos=float(np.clip((P[i]-W[w,:2])@t[w],wd/2+.2,L[w]-wd/2-.2)); placed=False; ve_=[a for a in visto.get(w,[]) if abs(a-pos)<14]
    if ve_: a=min(ve_,key=lambda a:abs(a-pos)); visto[w].remove(a); pos=float(np.clip(a,wd/2+.2,L[w]-wd/2-.2))
    for dl in (0,3,-3,6,-6,9,-9,13,-13,17,-17):
        q0=pos+dl
        if wd/2+.1<=q0<=L[w]-wd/2-.1 and all(abs(q0-a)>(wd+z2)/2+.3 for a,z2 in used[w]): placed=True; break
    if not placed: continue
    used[w].append((q0,wd)); c=W[w,:2]+t[w]*q0; signs.append((c[0],c[1],math.atan2(N[w,1],N[w,0]),wd,px[i][2],px[i][3],float(smp(*c)[0])))
GEN=[('Alimentación',4),('Cafetería',2),('Peluquería',5),('Bazar',11),('Papelería',10),('Moda',6),('Frutería',4),('Panadería',2),('Bar',2),('Seguros',3),('Óptica',7),('Muebles',11),('Inmobiliaria',12),('Clínica dental',7),('Ferretería',11)]; GNA=[('Talleres',8),('Almacén',11),('Recambios',8),('Suministros',11),('Neumáticos',8),('Muebles',11),('Materiales de construcción',11)]; gen=0
for w in visto:
    for a in visto[w]:
        nm,cc=(GNA if st[wo[w]]==4 else GEN)[int(abs(W[w,0]*7+W[w,1]*13+a*3))%(7 if st[wo[w]]==4 else 15)]; wd=min(max(2.2,.34*len(nm)+.6),5.2,L[w]-.5); a=float(np.clip(a,wd/2+.15,max(wd/2+.15,L[w]-wd/2-.15)))
        if wd<1.6 or any(abs(a-b_)<(wd+z2)/2+.3 for b_,z2 in used[w]): continue
        used[w].append((a,wd)); c=W[w,:2]+t[w]*a; signs.append((c[0],c[1],math.atan2(N[w,1],N[w,0]),wd,nm,cc,float(smp(*c)[0]))); gen+=1
# vida comercial alrededor de cada edificio (locales del mapa y vistos a menos de 70 m): decide cuántos bajos son tienda y cuántos están echados
vc_=np.zeros(n,int); np.add.at(vc_,STRtree(shapely.points(np.array([s_[:2] for s_ in signs]))).query(shapely.points(C),predicate='dwithin',distance=70)[0],1); VC=np.digitize(vc_,[2,7,18]).astype(np.uint8); log('edificios sin local por ficha',int(sinl.sum())); log('locales por alrededores',np.bincount(VC),'genéricos',gen)
# calles de tiendas: donde hay muchos locales juntos la fachada va llena, y los huecos que deja el mapa se cubren con comercio corriente de centro
CEN=[('Moda',6),('Zapatería',6),('Complementos',6),('Moda mujer',6),('Cafetería',2),('Joyería',11),('Perfumería',5),('Regalos',11),('Óptica',7),('Boutique',6),('Telefonía',11),('Bar',2),('Moda infantil',6),('Hogar',11),('Librería',10),('Tapas',2),('Bolsos',6),('Dulces',2),('Decoración',11),('Peluquería',5),('Herbolario',4),('Moda hombre',6)]; rel=0; rg=np.random.default_rng(11)
peat=np.array([v>=0 and (E[rl[v]]['cls'] in('pedestrian','living_street') or bool(re.search('Gran Vía|Alfonso X|Constitución|Jaime I|Flores|Libertad',E[rl[v]]['name'] or ''))) for v in via])
for w in np.where((kind==1)&(L>4)&(flag[wo]&3==0)&np.isin(st[wo],[0,1,2,6])&(F[wo]>1)&(VC[wo]>=2)&~sinl[wo])[0]:
    lle=(.95 if peat[w] else .7) if VC[wo[w]]==3 else (.6 if peat[w] else .25)
    ob_=sorted(used[w]) if w in used else []; cor=[0.]+[z_ for a_,w_ in ob_ for z_ in(a_-w_/2,a_+w_/2)]+[L[w]]; port=False
    for a0,b0 in zip(cor[::2],cor[1::2]):
        if not port and L[w]>7 and b0-a0>5.5: # sitio del portal, a un lado del hueco
            port=True
            if rg.random()<.5: b0-=2.6
            else: a0+=2.6
        lib=b0-a0; m_=max(1,int(lib//4.6)) if lib>3.1 else 0
        for k_ in range(m_):
            if rg.random()>lle: continue
            nm,cc=CEN[rg.integers(len(CEN))]; wd=float(np.clip(lib/m_-1.1,2.,4.4)); a=a0+lib*(k_+.5)/m_; used[w].append((a,wd)); c=W[w,:2]+t[w]*a; signs.append((c[0],c[1],math.atan2(N[w,1],N[w,0]),wd,nm,cc,float(smp(*c)[0]))); rel+=1
log('relleno de calles de tiendas',rel)
log('rótulos',len(signs)); shop=np.zeros(len(W),np.uint8); 
for w in used: shop[w]=1
kind=np.where((kind==1)&(shop==1),4,kind).astype(np.uint8)
# --- áticos: cuerpo nuevo sobre la cubierta, a 2,8 m de las paredes de calle y patio de manzana
xg=[];xi=[]
for i in np.where(wat&(flag&1==0))[0]:
    a_,b_=np.searchsorted(wo,[i,i+1]); r=np.arange(a_,b_); r=r[(kind[r]==1)|(kind[r]==4)|((kind[r]==2)&(L[r]>7))]
    if not len(r): continue
    q=G[i].difference(shapely.union_all(shapely.linestrings(W[r].reshape(-1,2,2))).buffer(2.8,cap_style='square')).simplify(.3); q=max(q.geoms,key=lambda z:z.area) if hasattr(q,'geoms') and len(q.geoms) else q
    if q.geom_type!='Polygon' or q.area<45 or not q.is_valid: continue
    xg.append(shapely.geometry.polygon.orient(shapely.Polygon(q.exterior))); xi.append(i)
# --- chalés de dos alturas: la última planta ocupa sólo parte (la que en la ortofoto lleva teja, si se distingue) y deja terraza en el resto
XR=[0]*len(xg); vil=np.where((st==3)&(ep>=1)&(F>=2)&~cas&~vF&(ar>80)&(ar<700)&~shed&(flag&1==0))[0]; uu,vv=pnoa.px(C[vil,0],C[vil,1]); sep=0; DH=np.full(n,3.)
for i in vil[np.lexsort((uu//256,vv//256))]:
    q=G[i]; rr=shapely.minimum_rotated_rectangle(q); c=np.asarray(rr.exterior.coords); e1,e2=c[1]-c[0],c[2]-c[1]; l1,l2=np.hypot(*e1),np.hypot(*e2)
    if min(l1,l2)<5.5: continue
    x0,y0,x1,y1=q.bounds; g=max(.55,math.sqrt(ar[i]/150)); X,Y=np.meshgrid(np.arange(x0+g/2,x1,g),np.arange(y0+g/2,y1,g)); m=shapely.contains_xy(q,X.ravel(),Y.ravel()); X=X.ravel()[m];Y=Y.ravel()[m]
    if len(X)<20: continue
    p=pnoa.sample(X,Y); l=p.mean(1); red=((p[:,0]>p[:,2]*1.28)&(p[:,0]>p[:,1]*1.09)&(l>45)).astype(float); mj=None
    for a,L_ in ((e1/l1,l1),(e2/l2,l2)):
        w=(X-c[0,0])*a[0]+(Y-c[0,1])*a[1]
        for fr in (.45,.55,.65,.74):
            for sg_ in (1,-1):
                s_=w<fr*L_ if sg_>0 else w>(1-fr)*L_; k_=s_.sum()
                if k_<12 or len(s_)-k_<6 or ar[i]*k_/len(s_)<42 or min(fr*L_,(1-fr)*L_)<2.2: continue
                d_=red[s_].mean()-red[~s_].mean()
                if mj is None or d_>mj[0]: mj=(d_,a,L_,fr,sg_,red[s_].mean(),red[~s_].mean())
    if mj is None: continue
    d_,a,L_,fr,sg_,t1,t2=mj; real=d_>.3
    if not real:
        if F[i]<3 and rng.random()>.2: continue
        fr=float(rng.choice([.55,.62,.7])); a,L_=((e1/l1,l1),(e2/l2,l2))[int((l2>l1)!=(rng.random()<.25))]; sg_=1 if rng.random()<.5 else -1; t1=t2=red.mean(); wk=np.where((wo==i)&(kind[:len(wo)]==1))[0]
        if len(wk): z_=mW[wk[np.argmax(L[wk])]]-c[0]; sg_=1 if z_@a<L_/2 else -1 # el cuerpo de dos plantas da a la calle; la terraza, atrás
        if (1-fr)*L_<2.2 or fr*L_<4.5: continue
    s0,s1=((-5,fr*L_) if sg_>0 else ((1-fr)*L_,L_+5)); b_=np.array([-a[1],a[0]]); o=c[0]; q2=q.intersection(shapely.Polygon([o+a*s0-b_*99,o+a*s1-b_*99,o+a*s1+b_*99,o+a*s0+b_*99])); q2=max(q2.geoms,key=lambda z:z.area) if hasattr(q2,'geoms') and len(q2.geoms) else q2
    if q2.geom_type!='Polygon' or q2.area<38 or not q2.is_valid: continue
    xg.append(shapely.geometry.polygon.orient(shapely.Polygon(q2.exterior))); xi.append(i); XR.append(int(t1>.42)); F[i]-=1; DH[i]=3.1; top[i]-=3.1; hgt[i]-=3.1; roof[i]=int(t2>.5); sep+=real
log('chalés de dos alturas',len(xg)-XR.__len__()+len(XR)-np.isin(xi,np.where(wat)[0]).sum(),'con teja que los delata',sep)
# --- casetones: cuerpo pequeño al fondo de la azotea, lejos de la calle
nc_=0
for i in np.where(cas&(flag&1==0)&(roof==0)&(ar>45)&(ar<1200))[0]:
    a_,b_=np.searchsorted(wo,[i,i+1]); r=np.arange(a_,b_); ca_=r[(kind[r]==1)|(kind[r]==4)]; q=G[i].buffer(-.25)
    if len(ca_): q=q.difference(shapely.union_all(shapely.linestrings(W[ca_].reshape(-1,2,2))).buffer(3.4,cap_style='square'))
    q=max(q.geoms,key=lambda z:z.area) if hasattr(q,'geoms') and len(q.geoms) else q
    if q.geom_type!='Polygon' or q.area<9: continue
    k_=r[np.argmax(L[r])]; u_=t[k_]; v_=np.array([-u_[1],u_[0]]); co_=np.asarray(q.exterior.coords)[:,:2]; pa=co_@u_; pb=co_@v_; A=float(np.clip(ar[i]*rc_.uniform(.16,.32),9,34)); la=min(pa.max()-pa.min(),A**.5*rc_.uniform(1.,1.5)); lb=min(pb.max()-pb.min(),A/max(la,1)); a0=pa.min() if rc_.random()<.5 else pa.max()-la; b0=pb.min() if len(ca_) and np.mean(mW[ca_]@v_)>pb.mean() else pb.max()-lb
    q2=q.intersection(shapely.Polygon([u_*x+v_*y for x,y in((a0,b0),(a0+la,b0),(a0+la,b0+lb),(a0,b0+lb))]))
    if q2.geom_type!='Polygon' or q2.area<7: continue
    xg.append(shapely.geometry.polygon.orient(shapely.Polygon(q2.exterior))); xi.append(i); XR.append(0); nc_+=1
flag[cas]|=32; log('casetones con sitio',nc_)
xi=np.array(xi); log('áticos',len(xi)); cat=np.concatenate; flag[xi]|=16; perd=np.setdiff1d(np.where(wat)[0],xi); F[perd]+=1; top[perd]+=3; hgt[perd]+=3
cnt=[len(q.exterior.coords)-1 for q in xg]; kind=cat([kind,np.full(sum(cnt),2,np.uint8)]); nt=cat([nt,np.zeros(sum(cnt),np.uint8)]); wo=cat([wo,np.repeat(np.arange(n,n+len(xi)),cnt)]); G=cat([G,np.array(xg)]); m0=n; n+=len(xi)
FI=cat([FI,FI[xi]]); VC=cat([VC,VC[xi]]); base=cat([base,top[xi]+.02]); top=cat([top,top[xi]+3.02]); F=cat([F,np.ones(len(xi),int)]); st=cat([st,st[xi]]); ep=cat([ep,ep[xi]]); roof=cat([roof,np.array(XR,int)]); flag=cat([flag,(flag[xi]&4)|8]).astype(np.uint8); rc=cat([rc,rc[xi]]); C=shapely.get_coordinates(shapely.centroid(G)); ar=shapely.area(G); hgt=cat([hgt,np.full(len(xi),3.02)]); u=cat([u,u[xi]])
seed=rng.integers(0,65536,m0); seed=cat([seed,seed[xi]]); r5=lambda a:np.round(np.clip(a,0,255)/255*[31,63,31]).astype(int); q5=r5(rc); col=(q5[:,0]<<11|q5[:,1]<<5|q5[:,2]).astype(np.uint16); sty=(st|ep<<3).astype(np.uint8)
pickle.dump(dict(G=G,F=F,st=st,roof=roof,base=base,top=top,signs=signs,flag=flag,C=C,ar=ar,hgt=hgt,u=u,rc=rc,ep=ep),open('data/raw/blds2.pkl','wb'))
# --- cubiertas inclinadas: anillo interior (aproxima el esqueleto recto) para plantas de cualquier forma
RN=np.zeros(n,np.uint8); RH=np.zeros(n,np.uint8); RI=[None]*n
for i in np.where((roof==1))[0]:
    q=shapely.Polygon(G[i].exterior).simplify(.45); q=q if q.is_valid and q.geom_type=='Polygon' else shapely.Polygon(G[i].exterior); a_,b_=0.,12.
    for _ in range(9):
        z=(a_+b_)/2
        if q.buffer(-z,join_style='mitre').is_empty: b_=z
        else: a_=z
    for k in (.93,.75,.55,.38,.22):
        z=min(a_*k,5.5); r=q.buffer(-z,join_style='mitre')
        if z>.4 and r.geom_type=='Polygon' and not r.is_empty and not len(r.interiors) and len(r.exterior.coords)<60:
            c=np.asarray(shapely.geometry.polygon.orient(r).exterior.coords)[:-1]; RI[i]=c; RN[i]=len(c); RH[i]=min(255,round(z*.40*50)); break
log('tejados a varias aguas',(RN>0).sum(),'de',(roof==1).sum())
# --- empaquetar por bloques de 2,5 km
ws=np.searchsorted(wo,np.arange(n+1)); tot=0; bi=((C[:,0]-X0)//2500).astype(int); bj=((C[:,1]-Y0)//2500).astype(int)
for ix in range(4):
    for iy in range(6):
        k=np.where((bi==ix)&(bj==iy))[0]; ox,oy=X0+ix*2500-100,Y0+iy*2500-100
        k=k[np.lexsort((C[k,0],(C[k,1]-oy)//100))]; xy=[];rl_=[];nr=[];kd=[];nn=[]
        for i in k:
            q=G[i]; rr=[q.exterior,*q.interiors]; nr.append(len(rr))
            for r in rr: c=np.asarray(r.coords)[:-1,:2]; rl_.append(len(c)); xy.append(c)
            kd.append(kind[ws[i]:ws[i+1]]); nn.append(nt[ws[i]:ws[i+1]])
        ri=[RI[i] for i in k if RN[i]]; ri=np.round((np.vstack(ri)-[ox,oy])*24).clip(0,65535).astype(np.uint16) if ri else np.zeros((0,2),np.uint16)
        us_=np.unique(FI[k]&0x7fff); us_=us_[us_>0]; fi_=np.where(FI[k]>0,(FI[k]&0x8000)|(np.searchsorted(us_,FI[k]&0x7fff)+1),0).astype(np.uint16); fr_=FR[us_.astype(int)-1] if len(us_) else np.zeros((0,40),np.uint8)
        xy=np.vstack(xy); Q=np.round((xy-[ox,oy])*24).clip(0,65535).astype(np.uint16)
        tot+=pack(f'app/data/b/{ix}_{iy}.bin',dict(x=delta(Q[:,0]),y=delta(Q[:,1]),rl=np.array(rl_,np.uint16),nr=np.array(nr,np.uint8),kind=np.concatenate(kd),nt=np.concatenate(nn),base=delta(np.round(base[k]*50).astype(np.uint16)),top=np.round((top-base)[k]*50).astype(np.uint16),fl=F[k].astype(np.uint8),st=sty[k],col=col[k],rn=RN[k],rh=RH[k],rx=delta(ri[:,0]),ry=delta(ri[:,1]),roof=roof[k].astype(np.uint8),flag=flag[k],vc=VC[k],fi=fi_,fr=fr_.ravel(),seed=seed[k].astype(np.uint16)),dict(ox=ox,oy=oy,n=len(k),q=24))
log('bytes',tot)
