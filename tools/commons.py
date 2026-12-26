"""Fotos libres de Wikimedia Commons, sólo como referencia (como las de Mapillary: fuera de app/, docs/ y git).
  commons.py inventario                  -> data/raw/commons/indice.json (geolocalizadas en todo el mapa)
  commons.py lista x y radio             -> título, posición en el juego y distancia
  commons.py busca "texto" [n]           -> por palabras (también las que no llevan posición)
  commons.py baja "File:Título.jpg" salida.jpg [ancho=1280]
  commons.py cola lista.txt [n=8]        -> por cada línea «carpeta | Categoría de Commons», baja n fotos a img/carpeta/
Va despacio a propósito: una petición cada 15 s entre todos; si responde 429 espera lo que pida."""
import sys,os,json,time,urllib.request,urllib.parse,urllib.error,fcntl; os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,'pipeline')
from geo import fwd,inv
D='data/raw/commons/'; os.makedirs(D+'img',exist_ok=True); UA={'User-Agent':'ReferencePhotoScript/1.0 (pon aqui un contacto) python-urllib'} # Wikimedia pide un contacto en esta cabecera: pon el tuyo
def pide(u):
    with open(D+'.turno','w') as c:
        fcntl.flock(c,fcntl.LOCK_EX); time.sleep(15)
        for k in range(6):
            try: b=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=40).read(); pide.no=0; return b
            except urllib.error.HTTPError as e:
                cu=e.read(300) if e.code==429 else b''
                if b'robot policy' in cu: # nos dice que no: se apunta y, a la tercera seguida, se para del todo
                    pide.no+=1
                    if pide.no>=3: sys.exit('PARO: Wikimedia rechaza por su política de robots')
                    time.sleep(120); raise
                if e.code!=429 or k==5: raise
                time.sleep(int(e.headers.get('Retry-After') or 30)+5)
pide.no=0
def api(**q): return json.loads(pide('https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode(dict(q,format='json',action='query'))))
A=sys.argv[1:]
if A[0]=='inventario':
    f=D+'celdas.json'; C=json.load(open(f)) if os.path.exists(f) else {}; S={} # se guarda a cada celda: si se corta, sigue por donde iba
    for X in range(-4500,5000,1500):
        for Y in range(-7000,7600,1500):
            k=f'{X},{Y}'; lon,lat=inv(X,Y)
            if k not in C: C[k]=api(list='geosearch',gscoord=f'{lat:.5f}|{lon:.5f}',gsradius=1100,gsnamespace=6,gslimit=500)['query']['geosearch']; json.dump(C,open(f,'w'))
            r=C[k]
            for g in r: x,y=fwd(g['lon'],g['lat']); S[g['title']]=[round(float(x)),round(float(y))]
            if len(r)==500: print('lleno',X,Y)
            json.dump(S,open(D+'indice.json','w'),ensure_ascii=False)
    print(len(S),'fotos')
elif A[0]=='lista':
    x,y,r=map(float,A[1:4]); L=sorted((((p[0]-x)**2+(p[1]-y)**2)**.5,t,p) for t,p in json.load(open(D+'indice.json')).items()); [print(f'{d:5.0f} m {p} {t}') for d,t,p in L if d<r]
elif A[0]=='busca':
    for g in api(list='search',srsearch=A[1],srnamespace=6,srlimit=A[2] if len(A)>2 else 20)['query']['search']: print(g['title'])
elif A[0]=='baja':
    w=A[3] if len(A)>3 else 1280; p=api(titles=A[1],prop='imageinfo',iiprop='url|extmetadata|size')['query']['pages']; i=next(iter(p.values()))['imageinfo'][0]
    w=min((s for s in (500,960,1280,1920) if s>=int(w)),default=1920); u=i['url'].split('?')[0]; n=u.rsplit('/',1)[1]; u=u if i['width']<=w else u.replace('/commons/','/commons/thumb/')+f'/{w}px-{n}' # medidas normalizadas, las únicas que admite
    b=pide(u); open(A[2],'wb').write(b); print(A[2],i['extmetadata'].get('LicenseShortName',{}).get('value'))
elif A[0]=='cola':
    n=int(A[2]) if len(A)>2 else 8
    for ln in open(A[1]):
        if '|' not in ln: continue
        d,c=[s.strip() for s in ln.split('|')]; os.makedirs(D+'img/'+d,exist_ok=True); hay=len(os.listdir(D+'img/'+d))
        if hay>=n: continue
        try: P=list(api(generator='categorymembers',gcmtitle='Category:'+c,gcmtype='file',gcmlimit=60,prop='imageinfo',iiprop='url|size|mime').get('query',{}).get('pages',{}).values())
        except Exception as e: print(d,'fallo',str(e)[:80],flush=True); continue
        P=[p for p in P if p.get('imageinfo') and 'jpeg' in p['imageinfo'][0]['mime'] and p['imageinfo'][0]['width']>=900]; P.sort(key=lambda p:-min(p['imageinfo'][0]['width'],3000)); print(d,c,len(P),flush=True)
        for q in P[::max(1,len(P)//n)][:n-hay]:
            i=q['imageinfo'][0]; f=f"{D}img/{d}/{q['pageid']}.jpg"
            if os.path.exists(f): continue
            u=i['url'].split('?')[0]; u=u if i['width']<=1280 else u.replace('/commons/','/commons/thumb/')+'/1280px-'+u.rsplit('/',1)[1]
            try: b=pide(u); open(f,'wb').write(b); open(D+'img/titulos.txt','a').write(f"{d}/{q['pageid']}.jpg {q['title']}\n")
            except Exception as e: print(' ',q['title'],str(e)[:80],flush=True)
elif A[0]=='directas': # lista de {d,n,u,w}: ya resueltas, sin pasar por la API
    for q in json.load(open(A[1])):
        f=f"{D}img/{q['d']}/{q['id']}.jpg"; os.makedirs(os.path.dirname(f),exist_ok=True)
        if os.path.exists(f): continue
        u=q['u'].split('?')[0]; u=u if q['w']<=1280 else u.replace('/commons/','/commons/thumb/')+'/1280px-'+u.rsplit('/',1)[1]
        try: b=pide(u); open(f,'wb').write(b); open(D+'img/titulos.txt','a').write(f"{q['d']}/{q['id']}.jpg {q['n']}\n"); print('ok',q['d'],q['n'],flush=True)
        except urllib.error.HTTPError as e: print('no',q['n'],e.code,flush=True)
