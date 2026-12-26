"""Aristas ya medidas de una avenida y lo que se han movido: ver_av.py clave [s0 s1]"""
import sys; sys.path.insert(0,'pipeline')
from avenidas import *
a=pickle.load(open('data/raw/roads10b.pkl','rb')); b=pickle.load(open('data/raw/roads10.pkl','rb')); k=sys.argv[1]; ax=Eje(carga()[k]['eje']); n=len(a['npos']); d=np.hypot(*(b['npos'][:n]-a['npos']).T); s,t=ax.st(b['npos'][:n]); near=np.abs(t)<60
for i in np.argsort(-d)[:12]:
    if d[i]>2.5: print('nudo',i,'mueve %.1f'%d[i],'s %.0f t %.1f'%(s[i],t[i]))
r=[]
for i,e in enumerate(b['E']):
    if e.get('av')==k: s,t=ax.st(e['c'][[0,-1]]); r.append((s.min(),f"{i} {e['cls'][:5]} s {s[0]:.0f}>{s[1]:.0f} t {t[0]:.1f}>{t[1]:.1f} w{e['w']:.1f} l{e['lf']}{e['lb']} lw{e['lw']:.2f} p{e['pk']} cub {[tuple(round(z) for z in q) for q in e['cub']]}"))
s0,s1=(float(z) for z in sys.argv[2:4]) if len(sys.argv)>3 else (0,1e9)
[print(x) for q,x in sorted(r) if s0<=q<=s1]
