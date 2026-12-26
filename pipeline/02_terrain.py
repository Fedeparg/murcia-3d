"""Relieve: Mapterhorn (LiDAR/MDT del IGN) -> malla regular. Fino para la zona jugable, grueso para las sierras del horizonte."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np, io, math, requests, concurrent.futures as cf, json, time
from pmtiles.reader import Reader
from pmtiles.tile import zxy_to_tileid
from PIL import Image
from geo import *
U='https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/mapterhorn/mapterhorn/'
S=requests.Session(); S.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=32))
def mk(name):
    c={}
    def get(off,ln):
        k=(off,ln)
        if k in c: return c[k]
        for i in range(5):
            try:
                r=S.get(U+name,headers={'Range':f'bytes={off}-{off+ln-1}'},timeout=60); r.raise_for_status(); break
            except Exception as e: time.sleep(1+i)
        if ln<4_000_000: c[k]=r.content
        return r.content
    return Reader(get)
def tilexy(lon,lat,z):
    n=2**z; return (lon+180)/360*n,(1-np.arcsinh(np.tan(np.radians(lat)))/np.pi)/2*n
def mosaic(rd,z,w,s,e,n):
    x0,y0=[int(v) for v in tilexy(w,n,z)]; x1,y1=[int(v) for v in tilexy(e,s,z)]
    out=None; miss=0
    def g(t):
        d=rd.get(z,*t); 
        if d is None: return t,None
        a=np.asarray(Image.open(io.BytesIO(d)).convert('RGB')).astype(np.float64); return t,a[...,0]*256+a[...,1]+a[...,2]/256-32768
    ts=[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]
    g(ts[0])
    with cf.ThreadPoolExecutor(16) as ex:
        for (x,y),a in ex.map(g,ts):
            if a is None: miss+=1; continue
            T=a.shape[0]
            if out is None: out=np.full(((y1-y0+1)*T,(x1-x0+1)*T),np.nan)
            out[(y-y0)*T:(y-y0+1)*T,(x-x0)*T:(x-x0+1)*T]=a
    print('z',z,'teselas',len(ts),'faltan',miss,None if out is None else out.shape); return out,x0,y0,T,z
def sample(m,x,y):
    from scipy.ndimage import map_coordinates
    o,x0,y0,T,z=m; lon,lat=inv(x,y); tx,ty=tilexy(lon,lat,z)
    return map_coordinates(o,[(ty-y0)*T-.5,(tx-x0)*T-.5],order=1,mode='nearest')
if __name__=='__main__':
    hi=mk('6-31-24.pmtiles'); print(hi.header()['min_zoom'],hi.header()['max_zoom'])
    zf=min(15,hi.header()['max_zoom'])
    w,s=inv(X0-700,Y0-700); e,n=inv(X1+700,Y1+700)
    m=mosaic(hi,zf,w,s,e,n)
    xs=np.arange(X0-500,X1+501,2.5); ys=np.arange(Y0-500,Y1+501,2.5); h=np.empty((len(ys),len(xs)),np.float32)      # a 2,5 m (z15 da unos 3,8 m por píxel); dtm5 son los nudos pares
    for a in range(0,len(ys),400): gx,gy=np.meshgrid(xs,ys[a:a+400]); h[a:a+400]=sample(m,gx,gy)
    print('fino',h.shape,np.nanmin(h),np.nanmax(h),np.isnan(h).sum()); np.save('data/raw/dtm25.npy',h); np.save('data/raw/dtm5.npy',h[::2,::2])
    pl=mk('planet.pmtiles'); print('planet',pl.header()['max_zoom'])
    R=26000; w,s=inv(-R-500,-R-500); e,n=inv(R+500,R+500)
    try: m2=mosaic(hi,13,w,s,e,n); assert not np.isnan(m2[0]).any()
    except Exception as ex: print('uso planet',ex); m2=mosaic(pl,12,w,s,e,n)
    xs=np.arange(-R,R+1,100.); gx,gy=np.meshgrid(xs,xs); h2=sample(m2,gx,gy).astype(np.float32); print('grueso',h2.shape,h2.min(),h2.max()); np.save('data/raw/dtm100.npy',h2)
