"""Plantas reales de los edificios singulares modernos (campus, Condomina, hospitales...): Catastro -> app/js/lm_plantas.js y docs/singulares.json.

Cada edificio se nombra por un punto (x,y) interior a su planta. 20_buildings.py lee docs/singulares.json: marca esas plantas con flag 1
(no se dibuja el genérico, pero siguen chocando) y omite las construcciones auxiliares de Overture que dibujamos nosotros (marquesinas solares)."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,shapely,pickle,json
from shapely import STRtree
from geo import *
C=pickle.load(open('data/raw/catastro.pkl','rb')); g=C['g']; T=STRtree(g)
from suelo import cota; Z=lambda x,y:float(np.ravel(cota(x,y))[0])
S=json.load(open('pipeline/31_singulares.json')); out={}; ids=[]
for k,pt in S['catastro'].items():
    i=T.query(shapely.Point(pt[:2]),predicate='within')
    if not len(i): print('SIN PLANTA',k,pt); continue
    i=min(i,key=lambda j:g[j].area); q=g[i]; q=max(q.geoms,key=lambda a:a.area) if hasattr(q,'geoms') else q; tol=pt[2] if len(pt)>2 else .35
    q=shapely.geometry.polygon.orient(q.simplify(tol)); R=[[[round(a,1),round(b,1),round(Z(a,b),1)] for a,b in list(r.coords)[:-1]] for r in [q.exterior,*[r for r in q.interiors if shapely.Polygon(r).area>9]]]
    out[k]=dict(p=R[0],h=R[1:],alt=float(C['height'][i]) if C['height'][i]==C['height'][i] else 0); ids.append(str(C['id'][i])); z=[a[2] for a in R[0]]; print(k,i,len(R[0]),len(R)-1,'z',min(z),max(z),'h',out[k]['alt'])
# Overture que sobra: marquesinas y siluetas mal trazadas que caen en los puntos indicados
d=pickle.load(open('data/raw/bld.pkl','rb')); og=np.array(d['g']); OT=STRtree(og); fuera=[]
for x,y in S['quitar']:
    j=OT.query(shapely.Point(x,y),predicate='intersects'); fuera+=[d['b'][a]['id'] for a in j]
    if not len(j): print('nada que quitar en',x,y)
fc=[str(C['id'][j]) for p in S['fuera'] for j in T.query(shapely.Point(p),predicate='within')]
json.dump(dict(extra=S.get('extra',[]),catastro=ids,fuera=fc,overture=sorted(set(fuera))),open('docs/singulares.json','w'),indent=0)
open('app/js/lm_plantas.js','w').write('// Generado por pipeline/31_singulares.py: plantas del Catastro [x, y, cota del terreno] en coordenadas de mapa, patios (h) y altura (alt).\nexport const PLANTAS = '+json.dumps(out,separators=(',',':')).replace('.0,',',').replace('.0]',']')+';\n// cota del terreno en puntos sueltos\nexport const COTAS = '+json.dumps({k:round(Z(*p),2) for k,p in S.get('cotas',{}).items()},separators=(',',':'))+';\n'); print(len(out),'plantas')
