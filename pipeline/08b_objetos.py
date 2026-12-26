"""Objetos y señales que Mapillary detecta en sus fotos (CC BY-SA 4.0), con su posición: farolas, bancos, vallas publicitarias, señales...
  -> data/raw/calle/objetos.json: [{v:tipo, x, y, r:rumbo, n:fotos, t:último año}]"""
import json,sys,time,urllib.request,urllib.parse,collections,importlib.util; sys.path.insert(0,'pipeline')
import geo; from concurrent.futures import ThreadPoolExecutor
fallos=[]
def pide(b):
    u='https://graph.mapillary.com/map_features?'+urllib.parse.urlencode({'fields':'id,object_value,geometry,aligned_direction,first_seen_at,last_seen_at','bbox':','.join('%.5f'%v for v in b),'limit':2000})
    for i in range(3):
        try: return json.load(urllib.request.urlopen(u,timeout=90))['data']
        except Exception as e: err=str(e)[:80]; time.sleep(2*(i+1))
    fallos.append(err)
def celda(b,n=0):
    d=pide(b)
    if n<4 and (d is None or len(d)>=2000):
        if d is None: fallos.pop()
        x,y=(b[0]+b[2])/2,(b[1]+b[3])/2; return [f for c in((b[0],b[1],x,y),(x,b[1],b[2],y),(b[0],y,x,b[3]),(x,y,b[2],b[3])) for f in celda(c,n+1)]
    return d or []
P=.01; C=[(-1.20+i*P,37.915+j*P,-1.20+(i+1)*P,37.915+(j+1)*P) for i in range(12) for j in range(15)]; F={}
with ThreadPoolExecutor(8) as ex:
    for d in ex.map(celda,C):
        for f in d: F[f['id']]=f
L=[]
for f in F.values():
    x,y=geo.fwd(*f['geometry']['coordinates'][:2])
    if abs(x)<5000 and -7500<y<8000: L.append(dict(v=f['object_value'],x=round(x,2),y=round(y,2),r=f.get('aligned_direction'),t=str(f.get('last_seen_at'))[:4]))
json.dump(L,open('data/raw/calle/objetos.json','w')); print(len(L),'objetos',len(fallos),'fallos',fallos[:2]); print(collections.Counter(l['v'] for l in L).most_common(70))
