"""Ortofoto real (PNOA, IGN) para el terreno lejano: 24 teselas de 2,5 km; y tinte del suelo natural cercano, sin edificios."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,os,pnoa; from PIL import Image; from multiprocessing import Pool; from scipy import ndimage as ndi; from geo import *
K=4
def blk(a):
    i,j,n=a; x0,y1=X0+i*2500,Y0+(j+1)*2500; m=n*K; g=33; xs=np.linspace(x0,x0+2500,g); ys=np.linspace(y1,y1-2500,g); XX,YY=np.meshgrid(xs,ys); u,v=pnoa.px(XX.ravel(),YY.ravel()); u=u.reshape(g,g); v=v.reshape(g,g)
    t=(np.arange(m)+.5)/m*(g-1); I=np.minimum(t.astype(int),g-2); f=(t-I).astype(np.float64)
    def up(z): r=z[:,I]*(1-f)+z[:,I+1]*f; return r[I]*(1-f)[:,None]+r[I+1]*f[:,None]
    U=np.floor(up(u)).astype(np.int32); V=np.floor(up(v)).astype(np.int32); a0,b0,a1,b1=U.min()>>8,V.min()>>8,U.max()>>8,V.max()>>8; M=np.zeros(((b1-b0+1)*256,(a1-a0+1)*256,3),np.uint8)
    for p in range(a0,a1+1):
        for q in range(b0,b1+1):
            T=pnoa.tile(p,q)
            if T is not None: M[(q-b0)*256:(q-b0+1)*256,(p-a0)*256:(p-a0+1)*256]=T
    r=M[V-b0*256,U-a0*256].astype(np.float32).reshape(n,K,n,K,3).mean((1,3)); return i,j,r
def tono(r): # el vuelo tiene bruma azulada y poco contraste: se acerca al color del suelo real
    r=r/255; l=r.mean(-1,keepdims=True); r=l+(r-l)*1.12; r=np.clip((r-.03)/.95,0,1)*np.array([1.02,1.,.95]); return np.clip(r,0,1)*255
if __name__=='__main__':
    n=1024; tot=0; full=np.zeros((6*n,4*n,3),np.uint8)
    with Pool(3) as P:
        for i,j,r in P.imap_unordered(blk,[(i,j,n) for i in range(4) for j in range(6)]):
            r=tono(r).astype(np.uint8); full[(5-j)*n:(6-j)*n,i*n:(i+1)*n]=r; f=f'app/data/o/{i}_{j}.jpg'; Image.fromarray(r).save(f,quality=80,optimize=True,progressive=True); tot+=os.path.getsize(f)
    b=np.load('data/raw/bmask5.npy')[100:3100,100:2100][::-1]; b=ndi.binary_dilation(b,iterations=1); H,W=3072,2048; s=np.asarray(Image.fromarray(full).resize((W,H),Image.BOX),np.float32); w=1-np.asarray(Image.fromarray((b*255).astype('uint8')).resize((W,H),Image.BILINEAR),np.float32)/255; w=w**3+1e-3
    a=s
    for sg in (2,6,16): g=np.stack([ndi.gaussian_filter(s[...,c]*w,sg) for c in range(3)],-1)/np.maximum(ndi.gaussian_filter(w,sg),1e-6)[...,None]; k=np.clip(ndi.gaussian_filter(w,sg)*3,0,1)[...,None]; a=a*0+(a if sg==2 else a); s2=g if sg==2 else s2*(kk)+g*(1-kk); kk=k
    out=s*w[...,None]+s2*(1-w[...,None]); Image.fromarray(out.clip(0,255).astype(np.uint8)).save('app/data/o/base.jpg',quality=84); Image.fromarray(full).resize((800,1200)).save('shots/ortho.png'); print(tot//1000,'KB',os.path.getsize('app/data/o/base.jpg')//1000,'KB base')
