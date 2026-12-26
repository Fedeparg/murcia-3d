"""Parcelas trazadas a mano sobre la ortofoto en urbanizaciones sin fotos de calle (parcelas_alberca.json). Dentro de `zona` mandan estas lindes y no el reparto por cercanía de 21_ground.py.
lindes: [código, puntos] con el código de cercas.js (tipo + 8·estilo): tipo 1 linde · 3 frente a la calle sin portón automático · 0 con estilo 7, portón o cancela de lado a lado.
suelos: [clase, puntos]; el que va después tapa al anterior · quita: punto dentro de un edificio que en la foto es piscina, pista, rampa o terraza · pon: [plantas, 1 teja / 0 plana, color, puntos]
Lo que no se ve desde arriba (altura y material de los muros, forma de los portones) es supuesto: el tipo corriente en las calles de más al norte que sí tienen foto."""
import json,os,numpy as np,shapely
from shapely import STRtree
F='pipeline/parcelas_alberca.json'; D=json.load(open(F)) if os.path.exists(F) else {}
Pol=lambda p:shapely.make_valid(shapely.Polygon(p)); VACIO=shapely.Polygon()
ZONA=shapely.union_all([Pol(p) for p in D.get('zona',[])]) if D.get('zona') else VACIO; shapely.prepare(ZONA)
def quita(G):
    "máscara de las plantas que sobran"
    m=np.zeros(len(G),bool)
    if D.get('quita'): m[STRtree(np.asarray(G)).query(shapely.points(D['quita']),predicate='within')[1]]=True
    return m
def pon(): return [(Pol(p),f,t,c) for f,t,c,p in D.get('pon',[])]
def suelos(lu):
    """mete los suelos trazados en la lista [(clase, polígono)] de 21: tapan todo menos el agua de las piscinas"""
    S=[(c,Pol(p)) for c,p in D.get('suelos',[])]
    if not S: return lu
    U=shapely.union_all([g for _,g in S]); ag=[g for c,g in lu if c==18 and g.intersects(U)]; ag=shapely.union_all(ag) if ag else VACIO; q=[]; en=ag
    for c,g in S[::-1]:
        q.append((c,g.difference(en))); en=en.union(g)
    lu=[(c,g if c==18 or not g.intersects(U) else shapely.make_valid(g.difference(U))) for c,g in lu]; return [(c,g) for c,g in lu if not g.is_empty]+[(c,shapely.make_valid(g)) for c,g in q if g.area>.5]
_dueno=None
def _semillas():
    """un portón lleva el estilo del frente en el que está: los tramos que se tocan en un portón comparten semilla"""
    L=D.get('lindes',[]); s=list(range(len(L)))
    def r(i):
        while s[i]!=i: i=s[i]
        return i
    e={}
    for i,(k,p) in enumerate(L):
        if k&7!=1:
            for q in(p[0],p[-1]): e.setdefault(tuple(q),[]).append(i)
    for v in e.values():
        if any(L[i][0]==56 for i in v):
            for i in v[1:]: s[r(i)]=r(v[0])
    return [40000+r(i) for i in range(len(L))]
def cercas(F,ox,oy,via,casas):
    """F de 21 -> sin lo que cae en la zona y con lo trazado, recortado a la región; via: calzadas (la obra no las pisa); casas: STRtree de las plantas. Interior de la finca a la derecha del trazo"""
    bx=shapely.box(ox,oy,ox+1000,oy+1000)
    if ZONA.is_empty or not ZONA.intersects(bx): return F
    F=[(k,s,c) for k,s,c in F if k==2 or not ZONA.contains(shapely.Point(*np.mean(np.asarray(c)[:,:2],0)))]; global _dueno; _dueno=_dueno or _semillas(); V=via.intersection(ZONA.buffer(30)).buffer(.15)
    for (k,p),s in zip(D['lindes'],_dueno):
        g=shapely.LineString(p)
        if not g.intersects(bx): continue
        if k&7!=1 and not V.is_empty:      # la calle, a la izquierda
            c=np.asarray(p); m=c[len(c)//2-1:len(c)//2+1]; t=m[1]-m[0]; t/=max(np.hypot(*t),1e-6); n=np.array([t[1],-t[0]])*3; q=m.mean(0)
            if V.distance(shapely.Point(*(q+n)))<V.distance(shapely.Point(*(q-n))): g=g.reverse()
        g=g.intersection(bx).difference(V)
        if k!=56:
            j=casas.query(g,predicate='intersects')
            if len(j): g=g.difference(shapely.union_all([casas.geometries[i].buffer(.12) for i in j]))
        for z in shapely.get_parts(g):
            if z.geom_type=='LineString' and z.length>.7: F.append((k,s,np.asarray(z.coords)))
    return F
def arboles(T):
    "fuera las copas que la foto no tiene: [x, y] a menos de 2 m"
    P=D.get('arboles') or []
    return [z for z in T if not any((z[0]-x)**2+(z[1]-y)**2<4 for x,y in P)] if P else T
def sin_raya(c):
    "calle de la zona: en la foto no se ve raya central en ninguna"
    return not ZONA.is_empty and ZONA.contains(shapely.Point(*np.asarray(c)[len(c)//2][:2]))
