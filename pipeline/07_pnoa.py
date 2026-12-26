"""Ortofoto PNOA máxima actualidad (IGN/SCNE, CC BY 4.0), zoom 18 (~0,47 m) -> data/raw/pnoa.npy a 0,5 m en la proyección local. Pocas conexiones y con pausa si el servidor lo pide."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,requests,io,os,math,time,threading
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from geo import *
Z=int(sys.argv[1]) if len(sys.argv)>1 else 18; D=f'data/raw/pnoa{Z}'; os.makedirs(D,exist_ok=True); n=2**Z; L=threading.local()
def ll2t(lon,lat): return (lon+180)/360*n,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
box=[inv(x,y) for x in(X0-50,X1+50) for y in(Y0-50,Y1+50)]; P=[ll2t(*b) for b in box]; x0,x1=int(min(p[0] for p in P)),int(max(p[0] for p in P)); y0,y1=int(min(p[1] for p in P)),int(max(p[1] for p in P)); print((x1-x0+1)*(y1-y0+1),'teselas',x0,x1,y0,y1,flush=True)
def get(t):
    x,y=t; f=f'{D}/{x}_{y}.jpg'
    if os.path.exists(f): return 0
    if not hasattr(L,'s'): L.s=requests.Session(); L.s.headers['User-Agent']='murcia3d-pipeline/1.0'
    for k in range(5):
        try:
            r=L.s.get(f'https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/{Z}/{x}/{n-1-y}.jpeg',timeout=25)
            if r.status_code==200: open(f+'.p','wb').write(r.content); os.replace(f+'.p',f); return 1
            if r.status_code in(429,503): time.sleep(5*(k+1)); continue
            return -1
        except Exception: time.sleep(1+k)
    return -1
T=time.time(); todo=[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]
with ThreadPoolExecutor(8) as ex:
    r=[]
    for i,q in enumerate(ex.map(get,todo)):
        r.append(q)
        if i%1500==0: print(i,round(time.time()-T),flush=True)
print('bajadas',r.count(1),'ya estaban',r.count(0),'fallos',r.count(-1),round(time.time()-T),'s')
