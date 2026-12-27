import sys,json,gzip,struct,numpy as np; from beasts import ALL; from mages import MG; ALL={**ALL,**MG}
from multiprocessing import Pool
def one(k): return k,ALL[k]()
def run(names):
    import os,pickle; os.makedirs('/tmp/sc',exist_ok=True)
    with Pool(2) as p:
        for k,o in p.imap(one,names): pickle.dump(o,open(f'/tmp/sc/{k}.pkl','wb')); print(k,len(o['V']),len(o['F']))
    H={};B=b''
    def add(a):
        nonlocal B
        while len(B)%4: B+=b'\0'
        o=len(B); B+=a.tobytes(); return o
    for k in ALL:
        if not os.path.exists(f'/tmp/sc/{k}.pkl'): continue
        o=pickle.load(open(f'/tmp/sc/{k}.pkl','rb')); V=o['V']; lo=V.min(0); s=(V.max(0)-lo).max(); order=np.lexsort(V.T); 
        H[k]=dict(n=len(V),t=len(o['F']),lo=[round(float(x),4) for x in lo],s=float(s),p=add(np.round((V-lo)/s*65535).astype('<u2')),N=add(np.round(o['N']*127).astype('i1')),m=add(o['M']),a=add(np.round(o['ao']*255).astype('u1')),j=add(np.round(o['J']*127).astype('i1')),f=add(o['F'].astype('<u2')))
        assert len(V)<65536
    h=json.dumps(H,separators=(',',':')).encode(); raw=struct.pack('<I',len(h))+h; raw+=b'\0'*(-len(raw)%4); raw+=B; z=gzip.compress(raw,9); open('/home/claude/knell/n/beasts.bin','wb').write(z); print('KB',len(raw)//1024,'->',len(z)//1024)
if __name__=='__main__': run([k for k in (sys.argv[1].split(',') if len(sys.argv)>1 else ALL)])
