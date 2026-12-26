"""Mira la ortofoto real: python tools/orto.py x y radio salida.png [0 = sin contornos del Catastro]. Etiquetas: plantas/año (2 cifras)."""
import sys,os; os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,'pipeline')
import numpy as np,pickle,shapely,pnoa; from PIL import Image,ImageDraw
cx,cy,R=map(float,sys.argv[1:4]); out=sys.argv[4]; dib=len(sys.argv)<6 or sys.argv[5]!='0'
u0,v0=pnoa.px(cx-R,cy+R); u1,v1=pnoa.px(cx+R,cy-R); u0,v0,u1,v1=map(int,(u0,v0,u1,v1)); a0,b0=u0>>8,v0>>8; im=Image.new('RGB',(((u1>>8)-a0+1)*256,((v1>>8)-b0+1)*256))
for p in range(a0,(u1>>8)+1):
    for q in range(b0,(v1>>8)+1):
        T=pnoa.tile(p,q)
        if T is not None: im.paste(Image.fromarray(T),((p-a0)*256,(q-b0)*256))
im=im.crop((u0-a0*256,v0-b0*256,u1-a0*256,v1-b0*256)); k=1100/im.width; im=im.resize((1100,int(im.height*k)),Image.BICUBIC)
if dib:
    C=pickle.load(open('data/raw/catastro.pkl','rb')); g=C['g']; d=ImageDraw.Draw(im)
    def P(c): u,v=pnoa.px([c[0]],[c[1]]); return ((u[0]-u0)*k,(v[0]-v0)*k)
    for i in np.where(shapely.intersects(g,shapely.box(cx-R,cy-R,cx+R,cy+R)))[0]:
        for p in shapely.get_parts(g[i]):
            if p.geom_type=='Polygon': d.line([P(c) for c in p.exterior.coords],fill=(0,255,255),width=1)
        c=g[i].centroid
        if R<260: a=C['age'][i]; d.text(P((c.x,c.y)),f"{C['height'][i]/2.5:.0f}/{str(int(a))[2:] if a==a else '?'}",fill=(255,240,0))
im.save(out); print(out,im.size)
