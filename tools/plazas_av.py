# calles con calzada dentro de plazas peatonales
import sys; sys.path.insert(0,'pipeline')
import pyarrow.parquet as pq,shapely,numpy as np,pickle
from geo import *
P=[]
for f in('land_use','land'):
  for r in pq.read_table(f'data/raw/{f}.parquet').to_pylist():
    if r['class'] in('pedestrian','plaza'):
        g=shapely.from_wkb(r['geometry'])
        if 'Polygon' in g.geom_type: P.append(((r['names'] or {}).get('primary'),shapely.transform(g,lambda c:np.column_stack(fwd(c[:,0],c[:,1])))))
print(len(P)); T=shapely.STRtree([p for _,p in P]); b=shapely.box(855,-165,905,-105); print('Belluga',[P[i][0] for i in T.query(b,predicate='intersects')])
E=pickle.load(open('data/raw/roads10b.pkl','rb'))['E']
for i,e in enumerate(E):
    if e['surf']!=0 or e['rank']>2 or e['level'] or e['cls']=='motorway': continue
    l=shapely.LineString(e['c']); k=T.query(l,predicate='intersects')
    if not len(k): continue
    f=shapely.intersection(l,shapely.union_all([P[j][1] for j in k])).length/l.length
    if f>.35: print(i,e['cls'],e['name'],round(l.length),round(f,2),e['c'].mean(0).round().tolist(),[P[j][0] for j in k])
