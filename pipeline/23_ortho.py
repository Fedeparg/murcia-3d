"""Ortofoto sintética (2,44 m/px): color Sentinel-2 + calles, cubiertas y agua vectoriales. Textura del terreno lejano y tinte del suelo natural."""
import sys; sys.path.insert(0,'pipeline')
import numpy as np,pickle,math,shapely,pyarrow.parquet as pq
from PIL import Image,ImageDraw,ImageFilter
from geo import *; Image.MAX_IMAGE_PIXELS=None
rd=pickle.load(open('data/raw/roads.pkl','rb')); E=rd['E']; B=pickle.load(open('data/raw/blds2.pkl','rb'))
import re
W,H=8192,12288; S=W/10000; px=lambda c:[(float((x-X0)*S),float((7500-y)*S)) for x,y in c]
a=np.load('data/raw/s2_near.npy').astype(np.float32); a=np.moveaxis(a,0,-1)   # X0-500..X1+500, norte arriba Y1+500
r0=int((Y1+500-7500)/5); a=a[r0:r0+3000,100:2100]
g=a.mean(-1,keepdims=True); a=(a-g)*1.02+g; a=255*(np.clip(a/255,0,1)**1.12)*.93
im=Image.fromarray(np.clip(a,0,255).astype('uint8')).resize((W,H),Image.BICUBIC); 
rng=np.random.default_rng(1); n=rng.normal(0,1,(H//2,W//2)); n=np.asarray(Image.fromarray((n*20+128).clip(0,255).astype('uint8')).resize((W,H),Image.BILINEAR),np.float32)-128; im=Image.fromarray((np.asarray(im,np.float32)+n[...,None]*.35).clip(0,255).astype('uint8'))
base=im.copy()
d=ImageDraw.Draw(im)
def line(c,w,col): d.line(px(c),fill=col,width=max(1,int(round(w*S))),joint='curve')
lv=lambda e:e['level']>=0
for e in E:
    if lv(e) and e['sw']>0: line(e['c'],e['w']+2*e['sw'],(172,164,150))
for e in E:
    if e['surf']==2: line(e['c'],e['w'],(186,166,142))
    elif e['surf']==12 and e['cls']=='track': line(e['c'],e['w'],(176,158,126))
for f,m in(('land_use',dict(park=(92,112,62),grass=(98,118,66),garden=(90,110,62),pitch=(82,122,74))),('water',dict(river=(74,86,66),pond=(60,84,84),water=(62,86,86),reservoir=(58,84,88),swimming_pool=(92,176,196)))):
    for x in pq.read_table(f'data/raw/{f}.parquet',columns=['class','geometry']).to_pylist():
        if x['class'] not in m: continue
        q=shapely.transform(shapely.from_wkb(x['geometry']),lambda a:np.column_stack(fwd(a[:,0],a[:,1])))
        for p in shapely.get_parts(q):
            if p.geom_type=='Polygon': d.polygon(px(np.asarray(p.exterior.coords)[:,:2]),fill=m[x['class']])
for k in range(8):
    for e in E:
        if e['rank']==k and lv(e) and e['surf']==0: line(e['c'],e['w'],(104,102,101) if e['urb'] or k>3 else (128,122,112))
def roofc(st,ro,seed):
    if ro==1: return [(168,98,66),(178,112,78),(152,87,60)][seed%3]
    if st==4: return [(206,206,202),(188,194,197),(214,211,204),(160,174,182),(178,140,110)][seed%5]
    return (160,104,80) if seed%10<6 else ((178,167,154) if seed%10<8 else (196,189,178))
rng=np.random.default_rng(30150)   # misma semilla que 20_buildings no es necesaria: tono aproximado
sd=np.random.default_rng(7).integers(0,65536,len(B['G']))
for q,st,ro,s in zip(B['G'],B['st'],B['roof'],sd): d.polygon(px(np.asarray(q.exterior.coords)[:,:2]),fill=roofc(st,ro,int(s)))
out=Image.blend(base,im,.86).resize((4096,6144),Image.LANCZOS); out=out.filter(ImageFilter.UnsharpMask(1.2,60,2)); tot=0
import os
for i in range(4):
    for j in range(6):
        f=f'app/data/o/{i}_{j}.jpg'; out.crop((i*1024,(5-j)*1024,i*1024+1024,(5-j)*1024+1024)).save(f,quality=80,optimize=True,progressive=True); tot+=os.path.getsize(f)
# color base sin edificios ni calles para teñir el suelo natural cercano (1 px = 9,8 m) y horizonte
base.resize((1024,1536),Image.BOX).save('app/data/o/base.jpg',quality=88)
f=np.load('data/raw/s2_far.npy').astype(np.float32); m=(f.sum(0)==0); f=np.moveaxis(f,0,-1); h=np.load('data/raw/dtm100.npy')[::-1]; h2=np.asarray(Image.fromarray(h).resize((1040,1040),Image.BILINEAR)); fill=np.where((h2>120)[...,None],np.array([112,104,74]),np.array([124,122,84])).astype(np.float32); f=np.where(m[...,None],fill,f); f=255*(np.clip(f/255,0,1)**1.12)*.93
Image.fromarray(f.clip(0,255).astype('uint8')).resize((1024,1024),Image.LANCZOS).save('app/data/o/far.jpg',quality=84); out.resize((800,1200)).save('shots/ortho.png'); print(tot,os.path.getsize('app/data/o/far.jpg'))
