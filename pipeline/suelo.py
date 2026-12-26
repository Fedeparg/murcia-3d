"""Relieve a 2,5 m. cota(x,y): altura del suelo sobre los mismos triángulos que dibuja y pisa el juego (app/js/terrain.js)."""
import os,numpy as np
from geo import *
P=2.5; NX=int((X1-X0+1000)/P)+1; NY=int((Y1-Y0+1000)/P)+1; DIR=os.environ.get('RELIEVE','data/raw/')     # RELIEVE=otra carpeta para ensayar
_g={}
def carga(n='ground25'):
    if n not in _g: _g[n]=np.load(f'{DIR}{n}.npy')
    return _g[n]
def cota(x,y,g=None):
    g=carga() if g is None else g; x=np.atleast_1d(np.asarray(x,float)); y=np.atleast_1d(np.asarray(y,float))
    u=np.clip((x-X0+500)/P,0,NX-1.001); v=np.clip((y-Y0+500)/P,0,NY-1.001); i=u.astype(int); j=v.astype(int); u=u-i; v=v-j; a=g[j,i]; c=g[j+1,i+1]
    return np.where(u>=v,a+u*(g[j,i+1]-a)+v*(c-g[j,i+1]),a+v*(g[j+1,i]-a)+u*(c-g[j+1,i]))

# --- forma en que viaja al juego: nudos de 5 m a 2 cm y, entre ellos, residuos de 2 cm sólo donde hacen falta (app/data/terrain.bin)
def _entre(c): return (c[:-1,:-1]+c[:-1,1:])/2,(c[:-1,:-1]+c[1:,:-1])/2,(c[:-1,:-1]+c[1:,1:])/2       # medio lado x, medio lado y, centro (diagonal)
def cuantiza(H,F=None):
    """-> nudos de 5 m (enteros, 1/50 m) y residuos int8 [3,ny,nx]: medio lado x, medio lado y y centro de cada casilla de 5 m. F = franja25: junto a las calles se guarda todo; en el campo, de 16 cm para arriba"""
    c=np.round(H[::2,::2]*50.).astype(np.int32); F=np.load(DIR+'franja25.npy') if F is None else F; R=[]
    for (a,b),m in zip(((0,1),(1,0),(1,1)),_entre(c.astype(np.float64))):
        r=np.round(H[a:NY-1+a,b:NX-1+b][::2,::2]*50.-m); t=np.where(F[a:NY-1+a,b:NX-1+b][::2,::2]>100,TOL[0],TOL[1]); R.append(np.where(np.abs(r)>=t,np.clip(r,-127,127),0).astype(np.int8))
    return c,np.stack(R)
TOL=(2,8)      # umbral en unidades de 2 cm: junto a calles, en el campo
def rehace(c,R):
    H=np.empty((NY,NX),np.float64); H[::2,::2]=c; ex,ey,ce=_entre(c.astype(np.float64)); H[:-1:2,1::2]=ex+R[0]; H[1::2,:-1:2]=ey+R[1]; H[1::2,1::2]=ce+R[2]; H[-1,1::2]=(c[-1,:-1]+c[-1,1:])/2; H[1::2,-1]=(c[:-1,-1]+c[1:,-1])/2; return (H/50.).astype(np.float32)
def guarda(H):
    'deja en ground25/ground5 exactamente lo que verá el juego'
    H=rehace(*cuantiza(H)); np.save(DIR+'ground25.npy',H); np.save(DIR+'ground5.npy',H[::2,::2]); return H
def empaqueta(dst='app/data/'):
    from pack import pack
    c,R=cuantiza(carga()); g=c[100:3101,100:2101]; p=g.copy(); p[1:,1:]=g[1:,1:]-g[:-1,1:]-g[1:,:-1]+g[:-1,:-1]; p[0,1:]=np.diff(g[0]); p[1:,0]=np.diff(g[:,0]); z=((p<<1)^(p>>31)).astype(np.uint16)
    r=R[:,100:3100,100:2100].reshape(3,60,50,40,50).transpose(1,3,0,2,4).reshape(2400,-1); s=np.where((r!=0).any(1))[0]
    n=pack(dst+'terrain.bin',dict(lo=(z&255).astype(np.uint8),hi=(z>>8).astype(np.uint8),t=s.astype(np.uint16),r=r[s]),dict(nx=2001,ny=3001,x0=X0,y0=Y0,s=5,q=50)); print('relieve',n,'· teselas con detalle',len(s),'·',round(float((r!=0).mean()*100),1),'% de residuos'); return n
