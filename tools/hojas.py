# hojas.py salida "k s0 largo T"... : tiras apiladas a escala que llene 1500 px
import sys; sys.path.insert(0,'pipeline')
from avenidas import *; from PIL import Image
im=[]
for a in sys.argv[2:]:
    k,s,L,T=a.split(); s,L,T=float(s),float(L),float(T); i=tira(k,s,s+L,T,int(1450/L)); im.append(i)
o=Image.new('RGB',(max(i.width for i in im),sum(i.height for i in im))); y=0
for i in im: o.paste(i,(0,y)); y+=i.height
o.save(sys.argv[1])
