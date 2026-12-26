"""Lectura de la ortofoto PNOA (teselas z18 en caché) por ventanas en coordenadas locales."""
import numpy as np,math,functools; from PIL import Image; from geo import *
Z=18; N=2**Z
def px(x,y):
    lon,lat=inv(np.asarray(x,float),np.asarray(y,float)); return (lon+180)/360*N*256,(1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)/2*N*256
@functools.lru_cache(700)
def tile(i,j):
    try: return np.asarray(Image.open(f'data/raw/pnoa18/{i}_{j}.jpg').convert('RGB'))
    except Exception: return None
def sample(x,y):
    """color sRGB en puntos sueltos -> (n,3) float, NaN si falta la tesela"""
    u,v=px(x,y); u=np.floor(u).astype(int); v=np.floor(v).astype(int); o=np.full((len(u),3),np.nan); k=(u>>8)*1000003+(v>>8)
    s=np.argsort(k,kind='stable'); c=np.flatnonzero(np.r_[True,np.diff(k[s])>0,True])   # agrupado por tesela (rápido con muchos puntos)
    for a,b in zip(c,c[1:]):
        m=s[a:b]; f=m[0]; t=tile(int(u[f]>>8),int(v[f]>>8))
        if t is not None: o[m]=t[v[m]&255,u[m]&255]
    return o
