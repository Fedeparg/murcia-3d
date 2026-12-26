"""Giros prohibidos y accesos privados de Overture → app/js/giros.js (en decímetros; graph.js los casa por posición, no por índice)."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,shapely,pyarrow.parquet as pq
from geo import *
S={}
for r in pq.read_table('data/raw/segment.parquet',columns=['id','class','subtype','connectors','prohibited_transitions','access_restrictions','geometry']).to_pylist():
    if r['subtype']!='road': continue
    g=shapely.from_wkb(r['geometry']); x,y=fwd(*np.asarray(g.coords).T[:2]); r['g']=shapely.LineString(np.c_[x,y]); S[r['id']]=r
def at(s,c):
    for q in s['connectors']:
        if q['connector_id']==c: return q['at']*s['g'].length
G=[];mal=0
for s in S.values():
    for p in s['prohibited_transitions'] or []:
        q=p['sequence']; w=p['when'] or {}
        if w.get('during') or w.get('vehicle') or (w.get('mode') and not set(w['mode'])&{'vehicle','motor_vehicle','car'}): continue
        t=S.get(q[-1]['segment_id']); 
        if len(q)!=1 or t is None: mal+=1; continue
        c=q[0]['connector_id']; a,b=at(s,c),at(t,c)
        if a is None or b is None: mal+=1; continue
        for hd in ([w['heading']] if w.get('heading') else ['forward','backward']):
            u=a-6 if hd=='forward' else a+6; v=b+6 if p['final_heading']=='forward' else b-6
            if u<-5 or u>s['g'].length+5 or v<-5 or v>t['g'].length+5: continue
            f=lambda L,d:L.interpolate(min(max(d,0),L.length)); P,N,Q=f(s['g'],u),f(s['g'],a),f(t['g'],v)
            if X0<N.x<X1 and Y0<N.y<Y1: G.append([round(k*10) for k in(P.x,P.y,N.x,N.y,Q.x,Q.y)])
V=[]
for s in S.values():
    for a in s['access_restrictions'] or []:
        w=a['when'] or {}
        if a['access_type']=='denied' and not any(w.get(k) for k in('during','heading','mode','using','recognized','vehicle')) and s['class'] in('residential','service','unclassified','living_street','unknown','tertiary'):
            L=s['g'].length; b=a['between'] or [0,1]
            for d in np.arange(b[0]*L+min(8,L*(b[1]-b[0])/2),b[1]*L,25): 
                p=s['g'].interpolate(d)
                if X0<p.x<X1 and Y0<p.y<Y1: V.append([round(p.x*10),round(p.y*10)])
G=[list(q) for q in sorted({tuple(q) for q in G})]
j=lambda a:'['+','.join(str(k) for q in a for k in q)+']'
open('app/js/giros.js','w').write('// Generado por pipeline/22b_giros.py: giros prohibidos [desde, nudo, hacia] y puntos de calles de acceso privado, en decímetros.\nexport const GIROS = '+j(G)+';\nexport const PRIVADO = '+j(V)+';\n')
print('giros',len(G),'sin casar',mal,'privado',len(V))
