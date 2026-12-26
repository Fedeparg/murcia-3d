# zoom_av.py salida "k a b"…: trozos cortos ampliados y aclarados, con la escala t (metros a la izquierda del eje)
import sys; sys.path.insert(0,'pipeline')
from avenidas import *; from PIL import Image,ImageDraw
J=carga(); o=Image.new('RGB',(1500,1830)); d=ImageDraw.Draw(o); x=y=0
for q in sys.argv[2:]:
    kk,a,b=q.split(); a=float(a); b=float(b); ax=Eje(J[kk]['eje']); f=foto(ax,a,b,20,22); f=np.clip((f-15)*1.7,0,255).astype(np.uint8)
    im=Image.fromarray(f).resize((int((b-a)*14),560))
    if x+im.width+20>1500: x=0; y+=610
    o.paste(im,(x+20,y))
    for t in range(-20,21,5): d.text((x,y+(20-t)*14-5),str(t),fill=(255,255,0)); d.line([(x+16,y+(20-t)*14),(x+22,y+(20-t)*14)],fill=(255,255,0))
    d.text((x+30,y+565),q,fill=(255,255,255)); x+=im.width+30
o.crop((0,0,1500,y+600)).save(sys.argv[1])
