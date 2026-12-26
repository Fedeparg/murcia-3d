"""Foto REAL a pie de calle (Mapillary, CC BY-SA). Sólo referencia para mirar y medir: no copiarla a app/, docs/ ni git, ni usarla de textura; salen personas y matrículas.
  python tools/calle.py x y rumbo salida.jpg [distancia=30] [campo=80] [desde=2015]
x,y del juego; rumbo en grados, 0 = norte y 90 = este (como ir() de play.mjs). Usa la mejor foto cercana que mire hacia allí
(las de 360 se enderezan y miran a donde se pida) e imprime su posición, rumbo y año para repetir la vista en el juego.
  python tools/calle.py lista x y [radio=40]     -> qué fotos hay cerca"""
import sys,os,json,io,time,math,urllib.request
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,'pipeline')
import numpy as np,geo; from PIL import Image,ImageDraw
D='data/raw/calle/'
def indice():
    p=D+'indice.npz'
    if not os.path.exists(p) or os.path.getmtime(p)<os.path.getmtime(D+'indice.json'):
        F=json.load(open(D+'indice.json')); g=np.array([(f.get('computed_geometry') or f['geometry'])['coordinates'][:2] for f in F]); X,Y=geo.fwd(g[:,0],g[:,1])
        r=np.array([f.get('computed_compass_angle',f.get('compass_angle')) or 0 for f in F]); t=p+'.%d.npz'%os.getpid()
        np.savez(t,id=np.array([f['id'] for f in F]),x=X,y=Y,r=r,p=np.array([bool(f.get('is_pano')) for f in F]),t=np.array([f['captured_at']/1e3 for f in F]),s=np.array([str(f.get('sequence')) for f in F])); os.replace(t,p)
    return np.load(p)
def baja(i,pano):
    f=f'{D}{i}.jpg'
    if not os.path.exists(f):
        c='thumb_2048_url'; u=json.load(urllib.request.urlopen(f'https://graph.mapillary.com/{i}?fields={c}',timeout=60))[c]; time.sleep(.3)
        b=urllib.request.urlopen(u,timeout=60).read(); open(f+'.t%d'%os.getpid(),'wb').write(b); os.replace(f+'.t%d'%os.getpid(),f)
    return Image.open(f).convert('RGB')
def mira(im,giro,campo,W=1280,H=800,alza=4):
    a=np.asarray(im,np.float32); h,w=a.shape[:2]; f=W/2/math.tan(math.radians(campo)/2); X,Y=np.meshgrid(np.arange(W)-W/2+.5,H/2-.5-np.arange(H)); e=math.radians(alza)
    y=Y*math.cos(e)+f*math.sin(e); z=f*math.cos(e)-Y*math.sin(e); lo=np.arctan2(X,z)+math.radians(giro); la=np.arctan2(y,np.hypot(X,z))
    u=((lo/(2*math.pi)+.5)%1)*w-.5; v=np.clip((.5-la/math.pi)*h-.5,0,h-1.001); u0=np.floor(u).astype(int); v0=v.astype(int); fu=(u-u0)[...,None]; fv=(v-v0)[...,None]; q=lambda i,j:a[np.minimum(j,h-1),i%w]
    return Image.fromarray(((q(u0,v0)*(1-fu)+q(u0+1,v0)*fu)*(1-fv)+(q(u0,v0+1)*(1-fu)+q(u0+1,v0+1)*fu)*fv).astype('uint8'))
if __name__=='__main__':
    I=indice(); A=sys.argv[1:]; año=np.array([time.gmtime(t).tm_year for t in I['t']])
    if A[0]=='lista':
        x,y=map(float,A[1:3]); R=float(A[3]) if len(A)>3 else 40; d=np.hypot(I['x']-x,I['y']-y); k=np.where(d<R)[0]; k=k[np.argsort(d[k])]; print(len(k),'fotos')
        for i in k[:40]: print(f"{I['id'][i]} ({I['x'][i]:.0f},{I['y'][i]:.0f}) a {d[i]:.0f} m, rumbo {I['r'][i]:.0f}, {año[i]}{' 360' if I['p'][i] else ''}")
        sys.exit()
    x,y,r=map(float,A[:3]); out=A[3]; R=float(A[4]) if len(A)>4 else 30; campo=float(A[5]) if len(A)>5 else 80; desde=int(A[6]) if len(A)>6 else 2015
    d=np.hypot(I['x']-x,I['y']-y); g=np.abs((I['r']-r+180)%360-180); c=d+(2026-año)*1.5+np.where(I['p'],0,8+g*.4); c[(d>R)|(año<desde)|(~I['p']&(g>45))]=1e9; i=int(np.argmin(c))
    if c[i]>=1e9: sys.exit('No hay foto que mire hacia ahí en ese radio')
    im=baja(I['id'][i],I['p'][i]); rr=r if I['p'][i] else float(I['r'][i])
    if I['p'][i]: im=mira(im,r-float(I['r'][i]),campo)
    else: im.thumbnail((1280,1280))
    im.save(out,quality=88); print(f"{out}: foto {I['id'][i]} en ({I['x'][i]:.1f},{I['y'][i]:.1f}) rumbo {rr:.0f}, {año[i]}{', de 360' if I['p'][i] else ', foto normal'}")
