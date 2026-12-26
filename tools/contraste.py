"""Hojas foto real | juego en puntos repartidos, para ver qué es lo que más se aleja. Las hojas llevan fotos de Mapillary: van a data/raw/calle/hojas (fuera de git).
  python tools/contraste.py elige N semilla [x0 y0 x1 y1]   -> puntos.json y fotos
  python tools/contraste.py juego                          -> imprime los argumentos de play.mjs
  python tools/contraste.py hoja salida.jpg [desde hasta]   -> junta las parejas"""
import sys,os,json,time; os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path[:0]=['tools','pipeline']
import numpy as np,calle; from PIL import Image,ImageDraw
H=calle.D+'hojas/'; os.makedirs(H,exist_ok=True); A=sys.argv[1:]
if A[0]=='elige':
    N=int(A[1]); g=np.random.default_rng(int(A[2])); B=list(map(float,A[3:7])) or [-3000,-5200,3500,6500]; I=calle.indice(); x,y,p=I['x'],I['y'],I['p']; a=np.array([time.gmtime(t).tm_year for t in I['t']])
    k=np.where((x>B[0])&(x<B[2])&(y>B[1])&(y<B[3])&(a>=2017))[0]; k=k[g.permutation(len(k))]; E=[]; paso=np.sqrt((B[2]-B[0])*(B[3]-B[1])/N/3); 
    while len(E)<N and paso>30:
        for i in k:
            if len(E)>=N: break
            if all(np.hypot(x[i]-x[j],y[i]-y[j])>paso for j in E): E.append(i)
        paso*=.7
    import pickle,shapely; W=pickle.load(open('data/raw/roads10.pkl','rb'))['E']; G=[shapely.LineString(np.asarray(e['c'])[:,:2]) for e in W]; T=shapely.STRtree(G)
    def ajusta(X,Y,r): # el GPS baila unos metros: se lleva a la calzada que va en ese rumbo
        P=shapely.Point(X,Y); b=None
        for j in T.query(P.buffer(14)):
            c=G[j]; u=c.project(P); A,B=c.interpolate(max(0,u-2)),c.interpolate(u+2); v=np.degrees(np.arctan2(B.x-A.x,B.y-A.y)); q=(v-r+180)%360-180; inv=abs(q)>90
            if min(abs(q),180-abs(q))>25 or W[j]['w']<3 or (inv and W[j]['one']): continue
            d=c.distance(P)
            if b is None or d<b[0]: k=c.interpolate(u); t=np.radians(v); s=(X-k.x)*np.cos(t)-(Y-k.y)*np.sin(t); m=max(0,W[j]['w']/2-1.4); s=np.clip(s,-m,m) if W[j]['one'] else (-1 if inv else 1)*np.clip(abs(s),min(m,1.5),m); b=(d,k.x+s*np.cos(t),k.y-s*np.sin(t))
        return b[1:] if b else (X,Y)
    L=[]
    for n,i in enumerate(E):
        try: im=calle.baja(I['id'][i],p[i])
        except Exception as e: print('sin foto',n,str(e)[:60]); continue
        im=calle.mira(im,0,75,960,600) if p[i] else im
        w,h=im.size; h2=int(w*.625); im=im.crop((0,max(0,(h-h2)//2),w,max(0,(h-h2)//2)+min(h,h2))).resize((560,350)); q=len(L); im.save(f'{H}f{q}.jpg'); X,Y=ajusta(float(x[i]),float(y[i]),float(I['r'][i])); L.append(dict(x=round(float(X),1),y=round(float(Y),1),r=round(float(I['r'][i])),a=int(a[i])))
    json.dump(L,open(H+'puntos.json','w')); print(len(L),'puntos'); [print(n,l) for n,l in enumerate(L)]
elif A[0]=='juego':
    for n,l in enumerate(json.load(open(H+'puntos.json'))): print(f'ct{n}'); print(f"m.go();await ir({l['x']},{l['y']},{l['r']});m.vista(1)")
else:
    L=json.load(open(H+'puntos.json')); a,b=(int(A[2]),int(A[3])) if len(A)>3 else (0,len(L)); L=list(enumerate(L))[a:b]; f=-(-len(L)//2); M=Image.new('RGB',(1520,f*240)); d=ImageDraw.Draw(M)
    for q,(n,l) in enumerate(L):
        X,Y=q%2*762,q//2*240; M.paste(Image.open(f'{H}f{n}.jpg').resize((378,236)),(X,Y)); g=Image.open(f'shots/ct{n}.png').convert('RGB'); w,h=g.size; c=min(w,h*1.6); M.paste(g.crop((int((w-c)/2),0,int((w+c)/2),int(c/1.6))).resize((378,236)),(X+380,Y)); d.text((X+4,Y+4),f"{n} ({l['x']:.0f},{l['y']:.0f}) {l['a']}",fill=(255,0,0))
    M.save(A[1],quality=88); print(A[1],M.size)
