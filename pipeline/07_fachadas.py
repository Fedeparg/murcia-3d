"""Fotos de fachada del Catastro (servicio web libre OVCFotoFachada), sólo como referencia para sacar rasgos: color, material, balcones, bajos.
NO se publican ni entran en app/ ni en el repositorio (salen personas y matrículas). Van a data/raw/fachadas/<refcat>.jpg.
Uso: 07_fachadas.py [máximo]; lo urgente se apunta en data/raw/fachadas/pedidos.txt"""
import sys,os,time,json,pickle,urllib.request,urllib.error; sys.path.insert(0,'pipeline')
import numpy as np,shapely,pyarrow.parquet as pq
from geo import *
D='data/raw/fachadas'; os.makedirs(D,exist_ok=True); U='https://ovc.catastro.meh.es/OVCServWeb/OVCWcfLibres/OVCFotoFachada.svc/RecuperarFotoFachadaGet?ReferenciaCatastral='
def orden():
    f=D+'/orden.json'
    if os.path.exists(f): return json.load(open(f))
    d=pickle.load(open('data/raw/catastro.pkl','rb')); g=np.array(d['g']); h=np.nan_to_num(np.array(d['height'],float)); A=shapely.area(g); ref=[s.split('.')[-1].split('_')[0] for s in d['id_source']]
    W=dict(primary=1,trunk=.7,secondary=1,tertiary=.9,pedestrian=.9,residential=.5,living_street=.55,unclassified=.4); L=[];w=[]
    for r in pq.read_table('data/raw/segment.parquet',columns=['geometry','class','subtype']).to_pylist():
        if r['subtype']=='road' and r['class'] in W: c=shapely.get_coordinates(shapely.from_wkb(r['geometry'])); x,y=fwd(c[:,0],c[:,1]); L.append(shapely.LineString(np.column_stack([x,y]))); w.append(W[r['class']])
    t=shapely.STRtree(L); w=np.array(w); i,j=t.query(g,predicate='dwithin',distance=22); v=np.zeros(len(g)); np.maximum.at(v,i,w[j])
    s=v*np.minimum(h,40)*np.sqrt(np.minimum(A,2500)); s[h<4]*=.3; S={}
    for r,k in zip(ref,s): S[r]=max(S.get(r,0),float(k))
    o=sorted((r for r in S if S[r]>0),key=lambda r:-S[r]); json.dump(o,open(f,'w')); return o
def baja(r):
    p=f'{D}/{r}.jpg'
    if os.path.exists(p): return 'ya'
    q=urllib.request.Request(U+r,headers={'User-Agent':'Mozilla/5.0 (compatible; research-script)'})
    with urllib.request.urlopen(q,timeout=40) as x: b=x.read(); t=x.headers.get('Content-Type','')
    if 'jpeg' not in t or len(b)<4000: open(D+'/sin_foto.txt','a').write(r+'\n'); return 'sin'
    open(p,'wb').write(b); return 'ok'
if __name__=='__main__':
    # El servicio corta con un 403 si se va deprisa: PASO s entre fotos; a cada corte, 30 min de descanso y paso más lento; al segundo se deja; una conexión cerrada cuenta como corte.
    import fcntl; ll=open(D+'/.candado','w'); fcntl.flock(ll,fcntl.LOCK_EX|fcntl.LOCK_NB)
    n=int(sys.argv[1]) if len(sys.argv)>1 else 100; o=orden(); PASO=int(os.environ.get('PASO',480)); c=dict(ok=0,sin=0,fallo=0); cortes=0; F=lambda f:open(D+'/'+f).read().split() if os.path.exists(D+'/'+f) else []; malas=set()
    print('parcelas',len(o),flush=True)
    while c['ok']<n:
        sin=set(F('sin_foto.txt'))|malas; r=next((r for r in F('pedidos.txt')+o if r not in sin and not os.path.exists(f'{D}/{r}.jpg')),None) # pedidos.txt: una referencia por línea, van delante
        if r is None: break
        try: c[baja(r)]+=1
        except Exception as e:
            c['fallo']+=1; print(time.strftime('%H:%M'),r,str(e)[:90],flush=True)
            if getattr(e,'code',0) in (403,429,503) or 'closed connection' in str(e):
                cortes+=1
                if cortes>=int(os.environ.get('CORTES',2)): print('PARO: tres cortes',c,flush=True); sys.exit(3)
                PASO*=1.5; time.sleep(1800); continue
            malas.add(r)
        if sum(c.values())%30==0: print(time.strftime('%H:%M'),c,flush=True)
        time.sleep(PASO)
    print('FIN',c,flush=True)
