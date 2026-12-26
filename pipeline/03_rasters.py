"""Altura de vegetación a 1 m (Meta/WRI) y color Sentinel-2 (ESA/Copernicus)."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np, rasterio, os, requests
from rasterio.vrt import WarpedVRT; from rasterio.transform import from_origin; from rasterio.enums import Resampling
from geo import *
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',GDAL_HTTP_MULTIPLEX='YES',CURL_CA_BUNDLE=os.environ.get('CURL_CA_BUNDLE') or __import__('certifi').where(),GDAL_NUM_THREADS='4')
def warp(url,x0,y0,x1,y1,res,rs):
    W,H=int((x1-x0)/res),int((y1-y0)/res)
    with rasterio.open(url) as s:
        print(url[-60:],s.crs,s.res,s.count,s.dtypes[0],flush=True)
        with WarpedVRT(s,crs=PROJ,transform=from_origin(x0,y1,res,res),width=W,height=H,resampling=rs) as v: return v.read()
def chm():
    a=warp('/vsicurl/https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/033111312.tif',X0,Y0,X1,Y1,1.0,Resampling.bilinear)[0]
    print('chm',a.shape,a.max(),(a>2).mean()); np.save('data/raw/chm.npy',np.clip(a,0,60).astype(np.float32))
def s2():
    best=None; base='https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/30/S/XH/2026/'
    import re
    c=[]
    for m in (4,5,6,9,10):
        t=requests.get('https://sentinel-cogs.s3.us-west-2.amazonaws.com/',params={'list-type':2,'prefix':f'sentinel-s2-l2a-cogs/30/S/XH/2026/{m}/','delimiter':'/'}).text
        c+=[(m,d) for d in re.findall(r'(S2\w+_30SXH_\w+)/<',t)]
    import concurrent.futures as cf
    def cc(md):
        m,d=md
        try:
            j=requests.get(f'{base}{m}/{d}/{d}.json',timeout=30).json(); p=j['properties']
            return p.get('eo:cloud_cover',99),p.get('s2:nodata_pixel_percentage',100),m,d
        except Exception as e: return 99,100,m,d
    with cf.ThreadPoolExecutor(16) as ex: r=sorted(x for x in ex.map(cc,c) if x[1]<5)
    print(r[:6]); _,_,m,d=r[0]
    a=warp(f'/vsicurl/{base}{m}/{d}/TCI.tif',X0-500,Y0-500,X1+500,Y1+500,5.0,Resampling.cubic); np.save('data/raw/s2_near.npy',a)
    a=warp(f'/vsicurl/{base}{m}/{d}/TCI.tif',-26000,-26000,26000,26000,50.0,Resampling.average); np.save('data/raw/s2_far.npy',a); print(a.shape,(a.sum(0)==0).mean())
globals()[sys.argv[1]]()
