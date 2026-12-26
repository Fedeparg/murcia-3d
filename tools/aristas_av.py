"""Aristas de calle junto al eje de una avenida: aristas_av.py clave s0 s1 [T]"""
import sys; sys.path.insert(0,'pipeline')
from avenidas import *
F='data/raw/roads10b.pkl' if os.path.exists('data/raw/roads10b.pkl') else 'data/raw/roads10.pkl'
rd=pickle.load(open(F,'rb')); J=carga(); k,s0,s1=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]); T=float(sys.argv[4]) if len(sys.argv)>4 else 32; ax=Eje(J[k]['eje']); L=[]
b=ax.c[(ax.S>s0-60)&(ax.S<s1+60)]; x0,y0=b.min(0)-60; x1,y1=b.max(0)+60
for i,e in enumerate(rd['E']):
    m=e['c'].mean(0)
    if e['surf']!=0 or e['rank']<1 or not(x0<m[0]<x1 and y0<m[1]<y1): continue
    s,t=ax.st(e['c'][[0,-1]])
    if s.max()<s0 or s.min()>s1 or np.abs(t).min()>T: continue
    L.append((round(s.min()),f"{i} {e['cls'][:5]} {e['name'][-22:]:22s} {'1' if e['one'] else '2'} s {s[0]:.0f}>{s[1]:.0f} t {t[0]:.1f}>{t[1]:.1f} w{e['w']:.1f} l{e['lf']}{e['lb']} p{e['pk']} n{e['level']} {'R' if e.get('rb') else ''}{'S' if e.get('sigb') else ''}{'s' if e.get('siga') else ''} {e['sub']}"))
for _,l in sorted(L): print(l)
