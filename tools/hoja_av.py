import sys; sys.path.insert(0,'pipeline')
from avenidas import *; from PIL import Image
# hoja.py clave s0 largo filas T k salida [E]
k,s0,L,n,T,kk,out=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]),int(sys.argv[4]),float(sys.argv[5]),float(sys.argv[6]),sys.argv[7]
E=pickle.load(open('data/raw/roads10.pkl','rb'))['E'] if len(sys.argv)>8 else None
im=[tira(k,s0+i*L,s0+i*L+L,T,int(kk),E) for i in range(n)]; o=Image.new('RGB',(im[0].width,sum(i.height for i in im))); y=0
for i in im: o.paste(i,(0,y)); y+=i.height
o.save(out)
