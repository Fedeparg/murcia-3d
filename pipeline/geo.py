"""Proyección local: x=este, y=norte (metros) centrada en Murcia. En el juego: X=x, Y=altura, Z=-y."""
import numpy as np
from pyproj import Transformer
LON0,LAT0=-1.140,37.985
PROJ=f'+proj=tmerc +lat_0={LAT0} +lon_0={LON0} +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m'
_f=Transformer.from_crs('EPSG:4326',PROJ,always_xy=True); _i=Transformer.from_crs(PROJ,'EPSG:4326',always_xy=True)
def fwd(lon,lat): return _f.transform(lon,lat)
def inv(x,y): return _i.transform(x,y)
# mundo jugable
X0,X1,Y0,Y1=-5000,5000,-7500,8000
