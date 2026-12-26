"""Contenedor binario: [u32 longitud cabecera][cabecera JSON][arrays alineados a 4], comprimido con gzip."""
import json,gzip,numpy as np
T={'uint8':'u8','int8':'i8','uint16':'u16','int16':'i16','uint32':'u32','int32':'i32','float32':'f32'}
def pack(path,arrs,meta=None):
    hd={'meta':meta or {},'a':{}}; blob=bytearray()
    for k,a in arrs.items():
        a=np.ascontiguousarray(a); hd['a'][k]=[T[a.dtype.name],len(blob),int(a.size)]; blob+=a.tobytes(); blob+=b'\0'*(-len(blob)%4)
    h=json.dumps(hd,ensure_ascii=False,separators=(',',':')).encode(); h+=b' '*(-len(h)%4)
    d=gzip.compress(len(h).to_bytes(4,'little')+h+bytes(blob),9,mtime=0); open(path,'wb').write(d); return len(d)
def delta(a,axis=0):
    if not a.size: return a.astype(np.uint16)
    return np.diff(a.astype(np.int32),axis=axis,prepend=np.zeros_like(np.take(a,[0],axis)).astype(np.int32)).astype(np.uint16)
