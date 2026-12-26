"""Descarga de Overture Maps (OSM, catastro, Microsoft...) la zona de Murcia."""
import os, sys, time, concurrent.futures as cf
import pyarrow as pa, pyarrow.parquet as pq, pyarrow.compute as pc, pyarrow.fs as fs
REL='2026-12-16.0'
BBOX=(-1.215,37.905,-1.075,38.070)  # W S E N
OUT='data/raw'
prox=os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=prox,tls_ca_file_path=os.environ.get('SSL_CERT_FILE') or __import__('certifi').where())
def files(theme,typ):
    sel=fs.FileSelector(f'overturemaps-us-west-2/release/{REL}/theme={theme}/type={typ}/')
    return [f.path for f in s3.get_file_info(sel) if f.path.endswith('.parquet')]
def job(path):
    for k in range(4):
        try:
            pf=pq.ParquetFile(s3.open_input_file(path)); md=pf.metadata
            names=[md.row_group(0).column(i).path_in_schema for i in range(md.num_columns)]
            ix={n:names.index('bbox.'+n) for n in('xmin','xmax','ymin','ymax')}
            rgs=[]
            for r in range(md.num_row_groups):
                rg=md.row_group(r); s={n:rg.column(i).statistics for n,i in ix.items()}
                if s['xmin'].min<=BBOX[2] and s['xmax'].max>=BBOX[0] and s['ymin'].min<=BBOX[3] and s['ymax'].max>=BBOX[1]: rgs.append(r)
            if not rgs: return None
            t=pf.read_row_groups(rgs); b=t['bbox']
            g=lambda n: pc.struct_field(b,n)
            m=pc.and_(pc.and_(pc.less_equal(g('xmin'),BBOX[2]),pc.greater_equal(g('xmax'),BBOX[0])),pc.and_(pc.less_equal(g('ymin'),BBOX[3]),pc.greater_equal(g('ymax'),BBOX[1])))
            t=t.filter(m)
            return t if t.num_rows else None
        except Exception as e:
            err=e; time.sleep(1+k*2)
    print('FALLO',path,err); return None
for theme,typ in [('transportation','segment'),('transportation','connector'),('buildings','building'),('buildings','building_part'),('base','land'),('base','land_use'),('base','land_cover'),('base','water'),('base','infrastructure'),('places','place'),('addresses','address'),('divisions','division_area')]:
    if len(sys.argv)>1 and typ not in sys.argv[1:]: continue
    t0=time.time(); fl=files(theme,typ)
    with cf.ThreadPoolExecutor(24) as ex: ts=[t for t in ex.map(job,fl) if t is not None]
    if not ts: print(typ,'0 filas',len(fl)); continue
    t=pa.concat_tables(ts,promote_options='permissive'); pq.write_table(t,f'{OUT}/{typ}.parquet')
    print(typ,t.num_rows,'filas',len(fl),'ficheros',round(time.time()-t0),'s',flush=True)
