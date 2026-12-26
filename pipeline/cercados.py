"""Qué cerramiento lleva cada finca y dónde no hay ninguno. Regla sacada de 84 fotos de calle puestas junto a las vallas que ponía el juego:
· pegada a autovía o autovía urbana no hay tapia de jardín (hay bionda o pantalla) y en las avenidas sólo si la casa está a menos de 14 m;
· a más de 20 m de la casa ya no hay obra: o malla simple, o seto natural, o nada;
· el seto recortado es raro: sólo donde la ortofoto enseña una franja verde sobre la linde (y el modelo de copas da su altura). Lo corriente es reja sobre murete, tapia o malla;
· si detrás de la línea sigue el asfalto, la calle es más ancha que la dibujada y ahí no hay valla.
filtra(F,rx,ry) recibe y devuelve [(tipo, semilla, coordenadas)]; tipo = 0 frente · 1 linde, más 8·estilo:
0 obra (reja, tapia, malla verde) · 1 malla simple · 2 seto recortado · 3 adelfa o seto natural · 4 obra con planta que asoma · 5 ciprés o tuya alto · 6 cañizo, brezo o rafia sobre malla"""
import os,pickle,numpy as np,shapely
from shapely import STRtree
from geo import *
import arbolado
SIN=[(-506,3452,-455,3482)]      # donde la foto tiene la calle más ancha de lo que dibujamos: Cabezo de Torres (-474,3465)
from scipy.ndimage import maximum_filter1d
class Cercados:
    def __init__(o,E,LS,w,sw,lev,surf,G):
        o.E=E; o.LS=LS; o.w=w; o.sw=sw; o.CO=arbolado.CO_; o.chm=np.load('data/raw/chm.npy',mmap_mode='r'); o.G=G; o.TG=STRtree(G); o.c={}
        o.co=np.nonzero((surf==0)&(lev==0))[0]; o.TC=STRtree(LS[o.co]); cl=np.array([e['cls'] for e in E],object); o.au=o.co[np.isin(cl[o.co],('motorway','trunk'))]; o.TA=STRtree(LS[o.au]); o.cl=cl
        v=[i for i in o.co if cl[i] in('residential','unclassified','service','tertiary','living_street') and w[i]<8]; o.vec=np.array(v); o.TV=STRtree(LS[o.vec])
    def suelo(o,X,Y):
        r=np.zeros(len(X),np.uint8); kx,ky=((X-X0)//1000).astype(int),((Y-Y0)//1000).astype(int)
        for k in set(zip(kx.tolist(),ky.tolist())):
            if len(o.c)>12 and k not in o.c: o.c.pop(next(iter(o.c)))
            if k not in o.c: f=f'data/raw/cubierta/{k[0]}_{k[1]}.npz'; o.c[k]=np.load(f)['suelo'] if os.path.exists(f) else None
            m=(kx==k[0])&(ky==k[1])
            if o.c[k] is not None: r[m]=o.c[k][((Y[m]-Y0)%1000).astype(int),((X[m]-X0)%1000).astype(int)]
        return r
    def verde(o,X,Y):
        r=np.zeros(len(X),bool); kx,ky=((X-X0)//1000).astype(int),((Y-Y0)//1000).astype(int)
        for k in set(zip(kx.tolist(),ky.tolist())):
            q=o.CO.reg(k); m=(kx==k[0])&(ky==k[1])
            if q is not None: r[m]=q[0][((Y[m]-Y0)%1000*2).astype(int),((X[m]-X0)%1000*2).astype(int)]
        return r
    def alto(o,X,Y):
        a=(X-X0).astype(int); b=(Y1-Y).astype(int); return np.max([o.chm[np.clip(b+j,0,o.chm.shape[0]-1),np.clip(a+i,0,o.chm.shape[1]-1)] for j in(-1,0,1) for i in(-1,0,1)],0)
    def rasgos(o,c):
        L=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))]; s=np.arange(0,L[-1]+.4,.8); s=np.minimum(s,L[-1]); X=np.interp(s,L,c[:,0]); Y=np.interp(s,L,c[:,1]); j=np.clip(np.searchsorted(L,s,'right')-1,0,len(c)-2); d=np.diff(c,axis=0)[j]; d/=np.maximum(np.hypot(*d.T),1e-6)[:,None]; N=np.column_stack([d[:,1],-d[:,0]])      # a la derecha del trazo, el interior de la finca
        p=shapely.points(X,Y); casa=np.full(len(X),99.); q,dd=o.TG.query_nearest(p,max_distance=40,return_distance=True,all_matches=False); casa[q[0]]=dd
        via=np.full(len(X),99.); cl=np.full(len(X),'',object); q,dd=o.TC.query_nearest(p,max_distance=30,return_distance=True,all_matches=False); e=o.co[q[1]]; via[q[0]]=dd-o.w[e]/2; cl[q[0]]=o.cl[e]
        au=np.full(len(X),99.); 
        if len(o.au): q,dd=o.TA.query_nearest(p,max_distance=40,return_distance=True,all_matches=False); au[q[0]]=dd-o.w[o.au[q[1]]]/2
        return s,L,X,Y,N,casa,via,cl,au
    def filtra(o,F,rx,ry):
        out=[]; h=lambda a,b:((int(a)*73856093)^(int(b)*19349663))%9973/9973
        for k,sd,c in F:
            if k==2: out.append((k,sd,c)); continue
            if any(x0<np.mean(np.asarray(c)[:,0])<x1 and y0<np.mean(np.asarray(c)[:,1])<y1 for x0,y0,x1,y1 in SIN): continue
            c=np.asarray(c,float)
            if len(c)<2 or np.hypot(*np.diff(c,axis=0).T).sum()<.8: continue
            s,L,X,Y,N,casa,via,cl,au=o.rasgos(c); v=np.max([o.verde(X+N[:,0]*z,Y+N[:,1]*z) for z in(-.4,.5,1.3)],0); H=o.alto(X+N[:,0]*.5,Y+N[:,1]*.5)
            if k==1:
                g=v.mean(); a=np.median(H); e=5 if g>.55 and a>=2.2 else 2 if g>.55 and a>=1 else 4 if g>.7 else 6 if h(sd,3)<.10 else 0; out.append((1+8*e,sd,c)); continue
            sep=np.where((via>-.6)&(casa>1.3),np.clip(.5-via,0,.8),0); sep=maximum_filter1d(sep,5,mode='nearest')      # nunca pegada al asfalto: medio metro de cuneta, retranqueando hacia la finca
            asf=np.mean([o.suelo(X+N[:,0]*z,Y+N[:,1]*z)==14 for z in(.8,2.,3.4)],0)>.5
            au_=(au<via+.5)&(casa>5)|(au<14)&(casa>14); gr=np.isin(cl,('primary','secondary'))&(casa>14); lejos=casa>20; ok=~(asf|au_|gr)
            # tramos seguidos del mismo caso; los huecos de menos de 4 m se rellenan
            t=np.where(~ok,0,np.where(lejos,2,1)); i=0; T=[]
            while i<len(t):
                j=i
                while j+1<len(t) and t[j+1]==t[i]: j+=1
                T.append([t[i],i,j]); i=j+1
            for q in range(1,len(T)-1):
                if T[q][2]-T[q][1]<4 and T[q-1][0]: T[q][0]=T[q-1][0]
            q=0
            while q<len(T):
                a=T[q]; 
                while q+1<len(T) and T[q+1][0]==a[0]: q+=1; a[2]=T[q][2]
                q+=1
                if not a[0] or a[2]-a[1]<4: continue
                m=slice(a[1],a[2]+1); g=v[m].mean(); al=np.median(H[m]); z=h(sd,1); u=h(sd,2)
                if a[0]==2:
                    x_=o.suelo(X[m]+N[m,0]*3,Y[m]+N[m,1]*3); cul=np.isin(x_,(2,6,7,13)).mean(); e=5 if g>.6 and al>=2.4 else 3 if g>.45 else 1 if z<(.6 if cul>.4 else .34) else 6 if z<.44 and cul>.4 else -1
                else: e=(5 if al>=2.2 else 2 if z<.62 else 4) if g>.6 and al>=1 else 4 if g>.3 and z<.75 else 6 if z>.93 else 1 if z<.06 else 0
                if e<0: continue
                s0,s1=s[a[1]],s[a[2]]; w_=np.flatnonzero((L>s0+.05)&(L<s1-.05)); P=np.vstack([[X[a[1]],Y[a[1]]],c[w_],[X[a[2]],Y[a[2]]]]); sp=np.r_[s0,L[w_],s1]; jn=np.clip(np.searchsorted(s,sp),0,len(s)-1); P=P+N[jn]*np.interp(sp,s,sep)[:,None]; out.append((8*e,sd,P))
        return out+o.bancales(out,rx,ry)
    def bancales(o,F,rx,ry):
        """mallas de los huertos y solares que dan a un carril, donde no hay casa que las ponga"""
        ox,oy=X0+rx*1000,Y0+ry*1000; bx=shapely.box(ox,oy,ox+1000,oy+1000); out=[]; T=STRtree([shapely.LineString(c) for *_,c in F]) if F else None
        for i in o.vec[o.TV.query(bx,predicate='intersects')]:
            l=o.LS[i]
            if l.length<16: continue
            for sg in(1,-1):
                c=np.asarray(shapely.get_coordinates(l.offset_curve(-sg*(o.w[i]/2+max(o.sw[i],0)+1.1))))
                if len(c)<2: continue
                if sg<0: c=c[::-1]
                # interior a la derecha del trazo en los dos lados
                a=shapely.LineString(c); 
                if a.length<12: continue
                s,L,X,Y,N,casa,via,cl,au=o.rasgos(c); x_=np.stack([o.suelo(X+N[:,0]*z,Y+N[:,1]*z) for z in(1.5,4.,7.)]); cul=np.isin(x_,(2,6,7,13)).mean(0)>.6; sec=np.isin(x_,(0,11,12)).mean(0)>.6; tr=((s+int(i)*17)//45).astype(int); z=np.array([((int(i)*73856093)^(int(b)*83492791)^sg)%9973/9973 for b in tr]) 
                ok=(casa>5)&(via>.7)&(au>10)&(X>=ox)&(X<ox+1000)&(Y>=oy)&(Y<oy+1000)&((cul&(z<.42))|(sec&(z<.16)))
                if T is not None: q=T.query(shapely.points(X,Y),predicate='dwithin',distance=5.); ok[q[0]]=False
                k=0
                while k<len(ok):
                    if not ok[k]: k+=1; continue
                    j=k
                    while j+1<len(ok) and ok[j+1] and tr[j+1]==tr[k]: j+=1
                    if j-k>=14:
                        e=6 if z[k]<.05 else 3 if o.verde(X[k:j+1]+N[k:j+1,0]*.4,Y[k:j+1]+N[k:j+1,1]*.4).mean()>.55 else 1; w_=np.flatnonzero((L>s[k]+.05)&(L<s[j]-.05)); out.append((8*e,int(i)*2+(sg>0)+int(tr[k])*31,np.vstack([[X[k],Y[k]],c[w_],[X[j],Y[j]]])))
                    k=j+1
        return out
    def plantas(o,F,rx,ry):
        """las plantas de los setos que no se recortan: [(x,y,alto,radio,especie+32)]"""
        out=[]; h=lambda a,b:((int(a)*73856093)^(int(b)*19349663))%9973/9973
        for k,sd,c in F:
            if k==2 or k<8 or (k>>3) not in(3,4,5): continue
            e=k>>3; c=np.asarray(c,float); s,L,X,Y,N,casa,via,cl,au=o.rasgos(c); paso={3:1.4,4:1.8,5:1.2}[e]; rg=np.random.default_rng(int(sd)*7+k); z=h(sd,7); H=float(np.median(o.alto(X,Y))); esp=9 if e==3 else 5 if e==5 else 9 if z<.45 else 12 if z<.8 else 2
            t=np.arange(paso*.6,L[-1]-paso*.3,paso); t=t+rg.normal(0,paso*.12,len(t)); t=t[(rg.random(len(t))>{3:.08,4:.25,5:.05}[e])&(t>0)&(t<L[-1])]
            if not len(t): continue
            x=np.interp(t,s,X); y=np.interp(t,s,Y); j=np.clip((t/.8).astype(int),0,len(s)-1); d={3:.85,4:.95,5:.62}[e]; x+=N[j,0]*d; y+=N[j,1]*d; ok=casa[j]>1.6
            base={3:2.2,4:2.1,5:np.clip(H,2.3,3.6)}[e]*(.92+.16*h(sd,9)); alt=base*rg.uniform(.85,1.15,len(t)); r={3:1.,4:.95,5:.74}[e]*rg.uniform(.85,1.15,len(t))
            out+=[(float(a),float(b),float(q),float(w_),esp+32) for a,b,q,w_,g in zip(x,y,alt,r,ok) if g]
        return out
    def medianas(o,f):
        """la mediana de la Ronda Sur es césped con datileras: en las fotos (619,-1936), (1133,-1766), (1754,-1544) y (1943,-1339) no hay seto; en la Costera Norte (-815,4083), tampoco"""
        import json
        if getattr(o,'_rs',None) is None: d=json.load(open('pipeline/avenidas.json')); o._rs=shapely.union_all([shapely.LineString(d[k]['eje']).buffer(14) for k in('rs','cn') if k in d]); shapely.prepare(o._rs)
        return [z for z in f if z[0]!=2 or not o._rs.contains(shapely.Point(np.mean(z[2],0)))]
