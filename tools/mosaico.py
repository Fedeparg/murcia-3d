"""Junta capturas en un mosaico para revisarlas de un vistazo: mosaico.py salida.png ancho a.png b.png ..."""
import sys; from PIL import Image
o,w=sys.argv[1],int(sys.argv[2]); I=[Image.open(f).convert('RGB') for f in sys.argv[3:]]; n=2 if len(I)>1 else 1; r=-(-len(I)//n); h=int(w*I[0].height/I[0].width); M=Image.new('RGB',(w*n,h*r))
for k,i in enumerate(I): M.paste(i.resize((w,h),Image.LANCZOS),(k%n*w,k//n*h))
M.save(o)
