import sys; sys.path.insert(0,'pipeline')
import shapely.ops,shapely,numpy as np,json,pickle,re,pyarrow.parquet as pq
from geo import *
d=pickle.load(open('data/raw/bld.pkl','rb')); b=d['b']; g=d['g']; dtm=np.load('data/raw/dtm5.npy')
H=lambda x,y: float(dtm[int((y-Y0+500)/5),int((x-X0+500)/5)])
P=lambda q:[[round(float(a),2) for a in c[:2]] for c in q.exterior.coords[:-1]]
want={'catedral':'^Catedral de Murcia','ayuntamiento':'^Ayuntamiento de Murcia$','episcopal':'^Palacio Episcopal de','romea':'^Teatro Romea','casino':'^Real Casino','toros':'^Plaza de Toros de Murcia','fuensanta':'^Santuario de Nuestra','cc_condomina':'^Centro Comercial Nueva Condomina','auditorio':'^Auditorio y Centro','corte_ingles':'^El Corte Ingl','almudi':'^Centro de Arte Palacio Almud','merced':'^Facultad de Derecho','estacion':'staci.n.*(Carmen|Murcia)','minarete':'^Campanile'}
out={}
for k,r in want.items():
    for i,x in enumerate(b):
        n=(x['names'] or {}).get('primary') or ''
        if re.search(r,n):
            q=max(g[i].geoms,key=lambda a:a.area) if hasattr(g[i],'geoms') else g[i]
            out[k]=dict(nombre=n,id=x['id'],cota=round(H(*q.centroid.coords[0]),1),centro=[round(v,1) for v in q.centroid.coords[0]],area=round(q.area),footprint=P(q.simplify(.3)))
def near(x,y,r,mina=0):
    for i in range(len(b)):
        if abs(d['cx'][i]-x)<r and abs(d['cy'][i]-y)<r and d['ga'][i]>mina: yield i
print('estadio?',[(b[i]['names'],b[i]['class'],round(d['ga'][i]),round(d['cx'][i]),round(d['cy'][i])) for i in near(-400,6300,260,2000)])
print('monteagudo?',[(b[i]['names'],b[i]['class'],round(d['ga'][i]),round(d['cx'][i]),round(d['cy'][i])) for i in near(3734,3932,120,30)])
print('alberca igl?',[(b[i]['names'],b[i]['class'],round(d['ga'][i]),round(d['cx'][i]),round(d['cy'][i])) for i in range(len(b)) if b[i]['subtype']=='religious'][:80])
for k,v in out.items(): print(k,v['nombre'],v['centro'],v['area'],v['cota'])
s=pq.read_table('data/raw/segment.parquet').to_pylist(); W=pq.read_table('data/raw/water.parquet').to_pylist()
pr=lambda x: shapely.transform(shapely.from_wkb(x['geometry']),lambda a:np.column_stack(fwd(a[:,0],a[:,1])))
riv=shapely.unary_union([pr(w).buffer(15) for w in W if w['class']=='river' and 'Segura' in str((w['names'] or {}).get('primary'))])
for x in s:
    if x['subtype']!='road': continue
    for r in x['level_rules'] or []:
        if r['value']>0:
            q=pr(x); a,bb=r['between'] or (0,1); sub=shapely.ops.substring(q,a,bb,normalized=True) if hasattr(shapely,'ops') else q
            if sub.intersects(riv) and -1500<sub.centroid.x<3500: print('puente',(x['names'] or {}).get('primary'),x['class'],round(sub.length),np.round(sub.coords[0]),np.round(sub.coords[-1]))
for k,(cx,cy) in dict(estadio=(-415,6355),ig_alberca=(95,-4855),ig_carmen=(879,-637),ig_bartolome=(823,42),ig_domingo=(892,246),ig_juan=(1259,-201),ig_nicolas=(443,93),ig_lorenzo=(1093,151),ig_palmar=(-1910,-4741),convento_luz=(1369,-5754),convento_catalina=(352,-5606)).items():
    i=int(np.argmin((d['cx']-cx)**2+(d['cy']-cy)**2)); q=max(g[i].geoms,key=lambda a:a.area) if hasattr(g[i],'geoms') else g[i]
    out[k]=dict(nombre=(b[i]['names'] or {}).get('primary') or k,id=b[i]['id'],cota=round(H(cx,cy),1),centro=[round(v,1) for v in q.centroid.coords[0]],area=round(q.area),footprint=P(q.simplify(.3)))
out['monteagudo']=dict(nombre='Castillo y Cristo de Monteagudo',id=None,cota=round(max(H(3734+a,3932+c) for a in range(-40,41,5) for c in range(-40,41,5)),1),centro=[3734,3932],area=0,footprint=[])
json.dump(out,open('docs/monumentos.json','w'),ensure_ascii=False)
