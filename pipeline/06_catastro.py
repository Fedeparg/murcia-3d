"""Atributos catastrales por edificio (altura, año, uso) de la copia abierta EUBUCCO v0.1 en Source Cooperative (origen: Dirección General del Catastro).
Se lee sólo el rectángulo de Murcia gracias al índice espacial del FlatGeobuf."""
import sys; sys.path.insert(0,'pipeline')
import pyogrio,os,time,numpy as np,pickle,shapely
from geo import *
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_MULTIRANGE='YES',GDAL_HTTP_MERGE_CONSECUTIVE_RANGES='YES',VSI_CACHE='TRUE',CPL_VSIL_CURL_CHUNK_SIZE='1048576',CPL_VSIL_CURL_CACHE_SIZE='200000000')
U='/vsicurl/https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/abry-tudelft/eubucco/flatgeobuf/country/ESP.fgb'
t=time.time(); inf=pyogrio.read_info(U); print(inf['crs'],inf['features'],list(zip(inf['fields'],inf['dtypes'])),round(time.time()-t,1),flush=True)
lo0,la0=inv(X0-200,Y0-200); lo1,la1=inv(X1+200,Y1+200)
d=pyogrio.read_dataframe(U,bbox=(lo0,la0,lo1,la1)) if False else pyogrio.raw.read(U,bbox=(lo0,la0,lo1,la1)); meta,_,geo,cols=d
g=shapely.from_wkb(geo); g=shapely.transform(g,lambda a:np.column_stack(fwd(a[:,0],a[:,1]))); D=dict(zip(meta['fields'],cols)); print(len(g),{k:v[:3] for k,v in D.items()},round(time.time()-t),'s')
pickle.dump(dict(g=g,**D),open('data/raw/catastro.pkl','wb'))
import collections; print(collections.Counter(D['type']).most_common(8)); print(collections.Counter(D['type_source']).most_common(12)); a=D['age']; print('año',np.isfinite(a).mean(),np.nanpercentile(a,[5,25,50,75,95])); h=D['height']; print('altura',np.isfinite(h).mean(),np.nanpercentile(h,[5,25,50,75,95,99.5]))
