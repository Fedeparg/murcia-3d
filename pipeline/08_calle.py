"""Inventario de fotos a pie de calle de Mapillary (CC BY-SA 4.0) en Murcia.
Sólo referencia para medir y mirar: ni las fotos ni el índice van a app/.
La clave la pone la red del entorno (cabecera Authorization); aquí no aparece.
Uso: python pipeline/08_calle.py   ->  data/raw/calle/indice.json"""
import json,os,time,urllib.request,urllib.parse,collections
from concurrent.futures import ThreadPoolExecutor
D='data/raw/calle';os.makedirs(D,exist_ok=True)
CAMPOS='id,captured_at,computed_geometry,geometry,computed_compass_angle,compass_angle,is_pano,sequence,width,height,thumb_1024_url'
fallos=[]
def pide(b):
    u='https://graph.mapillary.com/images?'+urllib.parse.urlencode({'fields':CAMPOS,'bbox':','.join('%.5f'%v for v in b),'limit':2000})
    for i in range(3):
        try: return json.load(urllib.request.urlopen(u,timeout=60))['data']
        except Exception as e: err=e;time.sleep(3*(i+1))
    fallos.append((b,str(err)));return None
def celda(b,n=0):
    d=pide(b)
    if n<4 and (d is None or len(d)>=2000):
        if d is None: fallos.pop()
        x,y=(b[0]+b[2])/2,(b[1]+b[3])/2
        return [f for c in((b[0],b[1],x,y),(x,b[1],b[2],y),(b[0],y,x,b[3]),(x,y,b[2],b[3])) for f in celda(c,n+1)]
    return d or []
if __name__=='__main__':
    P=.01;C=[(-1.22+i*P,37.90+j*P,-1.22+(i+1)*P,37.90+(j+1)*P) for i in range(17) for j in range(16)]
    F={};hosts=collections.Counter()
    with ThreadPoolExecutor(6) as ex:
        for d in ex.map(celda,C):
            for f in d:
                u=f.pop('thumb_1024_url',None)
                if u:hosts[urllib.parse.urlparse(u).hostname]+=1
                F[f['id']]=f
    json.dump(list(F.values()),open(D+'/indice.json','w'))
    print(len(F),'fotos;',len(fallos),'celdas sin respuesta',fallos[:2]);print('servidores',hosts.most_common(12))
    print('por año',sorted(collections.Counter(time.gmtime(f['captured_at']/1e3).tm_year for f in F.values()).items()))
    print('panorámicas',sum(bool(f.get('is_pano')) for f in F.values()))
