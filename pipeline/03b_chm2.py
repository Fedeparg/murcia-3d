"""Vegetación v2 (Meta, DINOv3): mejor detección de árboles aislados y urbanos."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,math
exec(open('pipeline/03_rasters.py').read().split('def chm()')[0].split('"""',2)[2])
def qk(lon,lat,z):
    x=int((lon+180)/360*2**z); y=int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**z); return ''.join(str(((x>>i)&1)+2*((y>>i)&1)) for i in range(z-1,-1,-1))
ks={qk(*inv(x,y),10) for x in(X0,0,X1) for y in(Y0,0,Y1)}; print(ks); o=None
for k in ks:
    a=warp(f'/vsicurl/https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/{k}.tif',X0,Y0,X1,Y1,1.0,Resampling.bilinear)[0].astype(np.float32); a[~np.isfinite(a)|(a<0)|(a>80)]=0; o=a if o is None else np.maximum(o,a)
print(o.max(),(o>2).mean(),(o>1).mean()); np.save('data/raw/chm.npy',o)
from PIL import Image
win=lambda x,y,r:o[int(Y1-y-r):int(Y1-y+r),int(x-X0-r):int(x-X0+r)]
Image.fromarray(np.clip(np.hstack([win(-400,-5000,500),win(900,300,500)])*14,0,255).astype('uint8')).save('shots/chm.png')
