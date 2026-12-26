"""Fichas de fachada: rasgos sacados a ojo de las fotos del Catastro (07_fachadas.py). Las fotos no salen de data/raw; aquí sólo quedan rasgos (pipeline/fichas.json).
Uso: 08_fichas.py pedir [n]            muestra repartida por barrio, época y tipo, al final de pedidos.txt
     08_fichas.py hojas DIR [n]        hojas de contactos de las fotos sin ficha, con la referencia rotulada
     08_fichas.py anota FICHERO        lee fichas escritas a mano (una por línea, claves abajo), mide el color de cada paño en la foto corrigiendo la luz -> fichas.json
Claves: m material (L ladrillo, E enfoscado, G gresite, A aplacado, H hormigón, V vidrio, C chapa, P piedra) · c punto x,y de la miniatura (fracción o píxeles; un tercer número, 1-9, fija la claridad a ojo) o #rrggbb · l luz (s sombra, l sol, n nublado)
 m2 c2 segundo paño y d dónde va (p petos, f cantos de forjado, a antepechos, v paños entre huecos) · pt ritmo de vanos (W ventana, w ventanuco, B balcón, T terraza metida, M mirador, C ventana corrida, F balcón francés enrasado, J celosía de escalera, N ventana estrecha y alta) · as=1 sin simetría
 ba baranda (m metal, o obra, x mixta, v vidrio) · bf barrote 1-4 · bc su color (n g a b m v) · pe persiana (b g h m G v n) · ma marco (a aluminio, m marrón, b blanco, w madera, n negro)
 to toldo color+cantidad (v n a r c m o + 0-3) · ac aires 0-3 · bm cb bajo: material y color · co locales 0-3 · ci terrazas cerradas 0-3 · ww wh ps ancho y alto de ventana y vano en dm · rc recercado · vu cuerpo volado · es contraventanas · cn cornisa · en entresuelo de oficinas · zo zócalo de casa (0 nada, 1 pintado, 2 piedra lisa, 3 mampostería, 4 gres, 5 azulejo) · so soportal · tv vuelo de terrazas y balcones (1 a ras, 2 asoman, 3 volados y corridos) · F plantas contadas"""
import sys,os,json,pickle,glob; sys.path.insert(0,'pipeline')
from PIL import ImageFile; ImageFile.LOAD_TRUNCATED_IMAGES=True # alguna foto del Catastro llega sin los últimos bytes
import numpy as np,shapely
D='data/raw/fachadas'; FJ='pipeline/fichas.json'
def edificios():
    """por referencia catastral: el cuerpo mayor -> (x, y, plantas, estilo, época, área, índice en blds2)"""
    ct=pickle.load(open('data/raw/catastro.pkl','rb')); B=pickle.load(open('data/raw/blds2.pkl','rb')); ref=[s.split('.')[-1].split('_')[0] for s in ct['id_source']]
    G=np.array(B['G']); fl=B['flag']; F=np.array(B['F']); p=shapely.points(shapely.get_coordinates(shapely.point_on_surface(G))); g=np.array(ct['g']); a,e=shapely.STRtree(g).query(p,predicate='within'); R={}
    for q,j in zip(a,e):
        if fl[q]&(2|8): continue
        r=ref[j]; v=B['ar'][q]*F[q]
        if r not in R or v>R[r][0]: R[r]=(v,float(B['C'][q][0]),float(B['C'][q][1]),int(F[q])+(1 if fl[q]&48==16 else 0),int(B['st'][q]),int(B['ep'][q]),float(B['ar'][q]),int(q),int(fl[q]))
    return {r:v[1:] for r,v in R.items()}
def zona(x,y):
    if np.hypot((x-900)/1.25,y-60)<620: return 'casco'
    if y>250 and np.hypot(x-700,y-900)<1500: return 'norte'
    if -1500<y<=-250 and abs(x-900)<1100: return 'carmen'
    if np.hypot(x,y+5400)<1100 or -500<x<1100 and -6300<y<-4000: return 'alberca' # con Santo Ángel
    if np.hypot(x-900,y)<2200: return 'ensanche'
    return 'pedania'
def pedir(n):
    """lo que más enseña primero: grupos barrio × época × familia × altura, por lo que ocupan a la vista; cada foto más del mismo grupo vale menos. Sustituye en su sitio a las pedidas antes por aquí (pedidos.mios)"""
    R=edificios(); o={r:k for k,r in enumerate(json.load(open(D+'/orden.json')))}; C={}
    for r,(x,y,f,st,ep,ar,_,fl) in R.items():
        if r not in o or fl&1 or st in(4,7) or ar<45 or ar>2500: continue
        C.setdefault((zona(x,y),ep,1 if st in(1,2) else st,0 if f<4 else 1 if f<7 else 2),[]).append((o[r],min(f*3,30)*ar**.5*(1.6 if zona(x,y)!='pedania' else .8),r))
    G=[(sum(v[1] for v in V)**.6,sorted(V),k) for k,V in C.items() if len(V)>=4]; q=[0]*len(G); L=[]; ya={f[:-4] for f in os.listdir(D)}|set(open(D+'/sin_foto.txt').read().split() if os.path.exists(D+'/sin_foto.txt') else [])
    for _ in range(n):
        g=max(range(len(G)),key=lambda g:G[g][0]/(1+q[g])**1.3); V=[v for v in G[g][1] if v[2] not in ya and v[2] not in L]
        if V: L.append(V[min(len(V)-1,int(len(V)*(.04+.11*(q[g]%4))))][2]) # ni el más visible ni el último: repartidos por la mitad que se ve
        q[g]+=1
    f=D+'/pedidos_todos.txt'; P=open(f).read().split(); m=D+'/pedidos.mios'; M=set(open(m).read().split()) if os.path.exists(m) else set(); it=iter(L); N=[]
    for r in P: N.append(r) if r not in M or r in ya else N.append(next(it,None))
    N=[r for r in N if r]+list(it); open(f+'.t','w').write(''.join(r+'\n' for r in dict.fromkeys(N))); os.replace(f+'.t',f); open(m,'w').write('\n'.join(M|set(L))); print('grupos',len(G),'pedidas',len(L)); [print(R[r][:5],zona(*R[r][:2])) for r in L[:14]]
def hojas(sal,n=9999):
    from PIL import Image,ImageDraw,ImageFont
    fi=json.load(open(FJ)) if os.path.exists(FJ) else {}; vis=set(open(sal+'/vistas.txt').read().split()) if os.path.exists(sal+'/vistas.txt') else set(); R=edificios(); F=[f for f in sorted(glob.glob(D+'/*.jpg'),key=os.path.getmtime)]; F=[f for f in F if (r:=os.path.basename(f)[:-4]) not in fi and r not in vis][:n]; ft=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',17)
    k0=len(glob.glob(sal+'/hoja*.jpg')); W_,H_=392,294
    for h in range(0,len(F),20):
        M=Image.new('RGB',(1980,1280),'white'); d=ImageDraw.Draw(M)
        for k,f in enumerate(F[h:h+20]):
            r=os.path.basename(f)[:-4]; im=Image.open(f).convert('RGB'); im.thumbnail((W_,H_)); x,y=(k%5)*396,(k//5)*320; M.paste(im,(x,y+24)); v=R.get(r); t=f'{r[:7]} '+(f'F{v[2]} st{v[3]} ep{v[4]} {zona(v[0],v[1])}' if v else '¿?'); d.text((x+4,y+2),t,fill='black',font=ft); open(sal+'/vistas.txt','a').write(r+'\n')
        M.save(f'{sal}/hoja{k0+h//20:03d}.jpg',quality=82); print(f'{sal}/hoja{k0+h//20:03d}.jpg',len(F[h:h+20]))
LUZ=dict(s=((1.10,1.,.88),1.28),l=((.97,1.,1.05),1.),n=((1.02,1.,.97),1.12)); MAT='.LEGAHVCP'
def color(im,p,l,m=''):
    if p[0]=='#': return [int(p[k:k+2],16) for k in(1,3,5)]
    x,y,*lu=[float(v) for v in p.split(',')]; w=im.width; r=max(3,round(w*(.04 if m=='L' else .016))); X,Y=(round(x),round(y)) if x>1 else (round(x*w),round(y*im.height)); a=np.asarray(im.crop((X-r,Y-r,X+r,Y+r))).reshape(-1,3).astype(float); b=a[:,0]/np.maximum(a[:,2],1); a=a[b>=np.percentile(b,60)] if m=='L' else a; c=np.median(a,0) # en el ladrillo, lo más rojizo de alrededor: ni junta ni persiana
    k,g=LUZ[l]; c=(np.power(c/255,2.2)*np.array(k)); L=c@[.3,.55,.15]; c=L+(c-L)*(.45 if m=='H' else 1); c*=(lu[0]/10.4)**2.2/max(L,1e-3) if lu else min(g**2.2,.62/max(L,1e-3)) if g>1 else 1.; return [int(v) for v in np.clip(np.power(c,1/2.2)*255,10,248)]
def anota(f):
    from PIL import Image
    from PIL import ImageDraw; V=[]; RF=None; fi=json.load(open(FJ)) if os.path.exists(FJ) else {}; fo={os.path.basename(p)[:7]:p for p in glob.glob('data/raw/calle/fachadas/*.jpg')+glob.glob(D+'/*.jpg')} # recorte enderezado de 09_vistas.py o foto del Catastro
    for ln in open(f):
        t=ln.split()
        if not t or t[0][0]=='#': continue
        q=dict(v.split('=',1) for v in t[1:]); p=fo.get(t[0])
        if not p: # sin foto propia (vista de lejos o descrita): vale si todos los colores van escritos
            import re; RF=RF or [s.split('.')[-1].split('_')[0] for s in pickle.load(open('data/raw/catastro.pkl','rb'))['id_source']]; r=next((z for z in RF if z.startswith(t[0])),None)
            if r and ('no' in q or all(q[k][0]=='#' for k in('c','c2','cb') if k in q)): fi[r]=q; q.pop('l',0)
            else: print('sin foto',t[0])
            continue
        r=os.path.basename(p)[:-4]
        if 'no' in q: fi[r]={'no':q['no']}; continue
        im=Image.open(p).convert('RGB'); im.thumbnail((640,640)); l=q.pop('l','n'); v=im.copy(); v.thumbnail((400,300)); dd=ImageDraw.Draw(v); y0=0
        for k in('c','c2','cb'):
            pt_=q.get(k)
            if k in q: q[k]='#%02x%02x%02x'%tuple(color(im,q[k],q.get('l'+k[1:],l),q.get(dict(c='m',c2='m2',cb='bm')[k],'')))
            if pt_:
                dd.rectangle((0,y0,34,y0+34),fill=q[k],outline='white'); y0+=36
                if pt_[0]!='#': x,y=[float(z) for z in pt_.split(',')[:2]]; x*=v.width if x<=1 else v.width/im.width; y*=v.height if y<=1 else v.height/im.height; dd.rectangle((x-5,y-5,x+5,y+5),outline='magenta',width=2)
        V.append((t[0],v)); fi[r]=q
    if V:
        M=Image.new('RGB',(2000,300*((len(V)+4)//5))); [M.paste(v,((k%5)*400,(k//5)*300)) for k,(_,v) in enumerate(V)]; M.save(f+'.jpg',quality=82)
    json.dump(fi,open(FJ,'w'),ensure_ascii=False,indent=0,sort_keys=True); print('fichas',len(fi),'útiles',sum('no' not in v for v in fi.values()))
def fila(q):
    """ficha -> 40 bytes, en el orden que lee ficha() de edificios.js"""
    q={'to':'n0','ci':'0','ac':'1','es':'0','rc':'0',**q} # lo que no se apunta es que no se vio
    o=np.zeros(40,np.uint8); h=lambda c:[int(c[k:k+2],16) for k in(1,3,5)]; n=lambda k,t:t.index(q[k])+1 if k in q and q[k] in t else 0; e=lambda k:int(q[k])+1 if k in q else 0
    def viva(c): # pintura muy viva: al sol del juego sube un punto más, así que se le quita parte de lo que pasa del 42 % de saturación
        a,b=max(c),min(c); k=1-b/max(a,1); q=(1-min(k,.42+(k-.42)*.48))*a if k>.42 else b; return c if k<=.42 else [round(q+(x-b)*(a-q)/max(a-b,1)) for x in c]
    lad=lambda c,m:[round((a*.8+b*.2)*.88+.12*(.3*c[0]+.55*c[1]+.15*c[2])) for a,b in zip(c,(172,132,106))] if m=='L' else viva(c) # las fotos en sombra dan el ladrillo oscuro y morado: se arrima al tostado corriente y se apaga un poco, que el dibujo del ladrillo ya lo enciende
    if 'm' in q and 'c' in q: o[0:3]=lad(h(q['c']),q['m']); o[3]=MAT.index(q['m'])
    if 'm2' in q and 'c2' in q: o[4:7]=lad(h(q['c2']),q['m2']); o[7]=MAT.index(q['m2']); o[8]=sum(v for c,v in zip('pfav',(1,2,4,8)) if c in q.get('d',''))
    for k,c in enumerate(q.get('pt','')[:5]): o[9+k]=ord(c)
    o[14]=2 if q.get('as')=='1' else 1; o[15]=n('ba','moxv'); o[16]=int(q['bf']) if 'bf' in q else 0; o[17]=n('bc','ngabmv'); o[18]=n('pe','bghmGvxn'); o[19]=n('ma','ambwn')
    if 'to' in q: o[20]=max(0,'.vnarcmo'.find(q['to'][0])); o[21]=int(q['to'][1])+1
    o[22]=e('ac')
    if 'bm' in q and 'cb' in q: o[23:26]=lad(h(q['cb']),q['bm']); o[26]=MAT.index(q['bm'])
    o[27]=e('co'); o[28]=e('ci')
    for k,c in((29,'ww'),(30,'wh'),(31,'ps')): o[k]=int(q[c]) if c in q else 0
    o[32]=e('rc'); o[33]=e('vu'); o[34]=e('es'); o[35]=e('cn'); o[36]=e('en'); o[37]=e('zo'); o[38]=e('so'); o[39]=int(q.get('tv',0)); return o
VAR=3
def domadas(FR,zo):
    """filas para prestar: las originales y, detrás, VAR versiones de cada una con el color llevado a lo habitual de su zona. Un color vivo sólo sale en el edificio de su ficha"""
    import colorsys
    def vive(c,m): # cuánto se pasa de lo corriente: ladrillo tostado, ocres y cremas aguantan más saturación que rosas, verdes o azules
        h,l,_=colorsys.rgb_to_hsv(*(np.clip(c,1,255)/255)); h*=360; to=(.50 if 12<=h<=34 else .40) if m==1 else .42 if 26<=h<=46 else .33 if 14<h<56 else .13; return h,l,_,to
    def doma(c,m):
        h,s_,v,to=vive(c,m); s_=min(s_,to); v=min(max(v,.50 if m==1 else .56),.93); return np.array(colorsys.hsv_to_rgb(h/360,s_,v))*255
    bue={} # tonos corrientes vistos en cada zona, por familia de material
    for z in set(zo):
        for lad in(0,1): bue[z,lad]=np.array([doma(f[:3].astype(float),f[3]) for f,y in zip(FR,zo) if (y==z or z=='') and f[3] and (f[3]==1)==bool(lad) and vive(f[:3].astype(float),f[3])[1]<=vive(f[:3].astype(float),f[3])[3]*1.15])
    tod={lad:np.vstack([v for (z,l),v in bue.items() if l==lad and len(v)]) for lad in(0,1)}; r=np.random.default_rng(5); O=[FR]
    for v in range(VAR):
        X=FR.copy()
        for f,z in zip(X,zo):
            for o,mo in((0,3),(4,7),(23,26)):
                if not f[mo]: continue
                c=doma(f[o:o+3].astype(float),f[mo]); T=bue.get((z,int(f[mo]==1)),[]); T=T if len(T)>4 else tod[int(f[mo]==1)]; t=T[np.argmin(np.abs(T-c).sum(1))] if v==0 or o else T[r.integers(len(T))]; viv=vive(f[o:o+3].astype(float),f[mo]); k=.75 if viv[1]>viv[3] else (0. if v==0 or o else .55); f[o:o+3]=np.clip(c*(1-k)+t*k,10,248)
        O.append(X)
    return np.vstack(O),tod
if __name__=='__main__':
    a=sys.argv; {'pedir':lambda:pedir(int(a[2]) if len(a)>2 else 160),'anota':lambda:anota(a[2]),'hojas':lambda:hojas(a[2],int(a[3]) if len(a)>3 else 9999)}[a[1]]()
