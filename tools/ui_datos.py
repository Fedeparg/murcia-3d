# Cursos de agua con nombre para la interfaz (plano, inicio y perfil de llegada). Uso: python tools/ui_datos.py  -> app/data/agua.json
import json,os,re,sys
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));sys.path.insert(0,R+'/pipeline')
import numpy as np,pyarrow.parquet as pq,shapely
from shapely.ops import linemerge
from geo import fwd
t=pq.read_table(R+'/data/raw/water.parquet').to_pydict();N={};caja=shapely.box(-5000,-7500,5000,7600)
for nm,w,c in zip(t['names'],t['geometry'],t['class']):
    p=(nm or {}).get('primary') or '';g=shapely.from_wkb(w)
    if not p or c=='stream' or not re.match('Río|Acequia|Azarbe|Canal|Landrona|Brazal',p) or g.geom_type not in('LineString','MultiLineString'):continue
    g=shapely.transform(g,lambda a:np.c_[fwd(a[:,0],a[:,1])]).intersection(caja)
    if g.is_empty:continue
    p='Reguerón' if p=='Río Guadalentín' else re.sub('^Acequia (Mayor|Menor) (de |del )?',lambda m:'Acequia '+(m[2] or ''),p).replace(' o Barreras','') # Reguerón: así se llama aquí
    N.setdefault(p,[]).extend(x for x in shapely.get_parts(g) if x.geom_type=='LineString')
out=[]
for p,v in sorted(N.items()):
    m=linemerge(v) if len(v)>1 else v[0];rio=p in('Río Segura','Reguerón')
    out.append([p,int(rio),[np.round(np.array(l.simplify(6).coords)).astype(int).ravel().tolist() for l in shapely.get_parts(m) if l.length>15]])
json.dump(out,open(R+'/app/data/agua.json','w'),ensure_ascii=False,separators=(',',':'));print(len(out),os.path.getsize(R+'/app/data/agua.json'))
