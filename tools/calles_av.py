# calles_av.py k...: calles pegadas al eje: tramo s, t, sentido, carriles, ancho actual
import sys; sys.path.insert(0,'pipeline')
from avenidas import *
E=pickle.load(open('data/raw/roads10b.pkl','rb'))['E']; J=carga()
for k in sys.argv[1:]:
    ax=Eje(J[k]['eje']); print('==',k,J[k]['nombre'],round(ax.L)); r=[]
    for i,e in enumerate(E):
        if e['rank']<1 or e['surf']!=0: continue
        l=shapely.LineString(e['c'])
        if l.distance(ax.l)>24 or l.length<18: continue
        s,t=ax.st(np.asarray([l.interpolate(.1,True).coords[0],l.interpolate(.9,True).coords[0]])); 
        if abs(s[1]-s[0])<.75*.8*l.length: continue
        r.append((min(s),f"s {s[0]:.0f}>{s[1]:.0f} t {t[0]:.0f} {e['cls'][:5]} {'one' if e['one'] else 'dos'} {e['lf']}+{e['lb']} w{e['w']} pk{e['pk']} L{e['level']} {e['name'][:22]}"))
    for _,x in sorted(r): print('  ',x)
