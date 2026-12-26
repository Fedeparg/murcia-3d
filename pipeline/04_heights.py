"""Altura de cada edificio: combina GlobalBuildingAtlas (TUM), plantas de OSM, y Copernicus DSM - MDT; calibra con edificios de plantas conocidas."""
import sys,os; sys.path.insert(0,'pipeline')
import duckdb,numpy as np,shapely,shapely.wkb,pickle
from shapely import STRtree
from geo import *
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CURL_CA_BUNDLE=os.environ.get('CURL_CA_BUNDLE') or __import__('certifi').where())
import rasterio; from rasterio.vrt import WarpedVRT; from rasterio.transform import from_origin; from rasterio.enums import Resampling
c=duckdb.connect(); c.sql("set enable_progress_bar=false")
R='data/raw/'
def load(sql):
    t=c.sql(sql).arrow(); 
    if hasattr(t,'read_all'): t=t.read_all()
    return t
def proj(g): return shapely.transform(g,lambda a:np.column_stack(fwd(a[:,0],a[:,1])))
w,s,e,n=-1.2,37.915,-1.08,38.06
import pyarrow.parquet as pq
b=pq.read_table(R+'building.parquet',columns=['id','names','subtype','class','height','num_floors','sources','geometry','bbox','min_height','roof_shape','level']).to_pylist()
g=proj(shapely.from_wkb([x['geometry'] for x in b]))
pf=pq.ParquetFile(R+'gba.parquet'); md=pf.metadata
nm=[md.row_group(0).column(i).path_in_schema for i in range(md.num_columns)]; ix={k:nm.index('bbox.'+k) for k in('xmin','xmax','ymin','ymax')}
rg=[r for r in range(md.num_row_groups) if md.row_group(r).column(ix['xmin']).statistics.min<=e and md.row_group(r).column(ix['xmax']).statistics.max>=w and md.row_group(r).column(ix['ymin']).statistics.min<=n and md.row_group(r).column(ix['ymax']).statistics.max>=s]
print('rowgroups',len(rg),'de',md.num_row_groups)
t=pf.read_row_groups(rg,columns=['source','height','var','geometry','bbox']); import pyarrow.compute as pc
f=lambda k:pc.struct_field(t['bbox'],k)
t=t.filter(pc.and_(pc.and_(pc.less(f('xmin'),e),pc.greater(f('xmax'),w)),pc.and_(pc.less(f('ymin'),n),pc.greater(f('ymax'),s))))
gb=proj(shapely.from_wkb(t['geometry'].to_pylist())); gh=np.array(t['height'].to_pylist(),float); print('GBA',len(gb),np.nanpercentile(gh,[5,25,50,75,95,99,100]).round(1), np.unique(t['source'].to_pylist(),return_counts=True))
gb=shapely.make_valid(gb); g=shapely.make_valid(g)
tr=STRtree(gb); qi,ti=tr.query(g,predicate='intersects'); ar=shapely.area(shapely.intersection(g[qi],gb[ti])); ga=shapely.area(g)
num=np.bincount(qi,ar*gh[ti],len(g)); den=np.bincount(qi,ar,len(g)); hg=np.where(den>0.25*ga,num/np.maximum(den,1e-6),np.nan); print('cobertura GBA',np.isfinite(hg).mean())
# DSM Copernicus
u='/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{0}_00_{1}_00_DEM/Copernicus_DSM_COG_10_{0}_00_{1}_00_DEM.tif'
W=int((X1-X0+1000)/10);H=int((Y1-Y0+1000)/10); ds=None
for la in('N37','N38'):
    with rasterio.open(u.format(la,'W002')) as sr, WarpedVRT(sr,crs=PROJ,transform=from_origin(X0-500,Y1+500,10,10),width=W,height=H,resampling=Resampling.bilinear,nodata=-999,src_nodata=-999) as v:
        a=v.read(1); ds=a if ds is None else np.where(ds>-900,ds,a)
ds=ds[::-1]; dt=np.load(R+'dtm5.npy')[:-1,:-1]; dt=dt.reshape(H,2,W,2).mean((1,3)); nd=ds-dt; print('ndsm',nd.shape,np.percentile(nd,[1,25,50,75,95,99]).round(1)); np.save(R+'ndsm10.npy',nd.astype(np.float32))
cx=shapely.get_x(shapely.centroid(g)); cy=shapely.get_y(shapely.centroid(g)); ii=np.clip(((cy-Y0+500)/10).astype(int),0,H-1); jj=np.clip(((cx-X0+500)/10).astype(int),0,W-1); hd=nd[ii,jj]
fl=np.array([x['num_floors'] or np.nan for x in b],float); oh=np.array([x['height'] or np.nan for x in b],float)
pickle.dump(dict(g=g,b=b,hg=hg,hd=hd,fl=fl,oh=oh,ga=ga,cx=cx,cy=cy),open('data/raw/bld.pkl','wb'))
k=np.isfinite(fl)
for F in range(1,14):
    m=k&(fl==F)
    if m.sum()>2: print(F,'plantas n',m.sum(),'GBA',np.nanpercentile(hg[m],[25,50,75]).round(1),'DSM',np.percentile(hd[m],[25,50,75]).round(1),'Overture h',np.nanmedian(oh[m]))
