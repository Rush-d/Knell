import sys; sys.path.insert(0,'/home/claude/knell/build'); from emb import *; import json; from PIL import Image
def face(n,e,cell=144,dark=1):
    im=cv2.imread(f'/tmp/cut/{n}.png',cv2.IMREAD_UNCHANGED).astype(np.float32)/255; im=im[...,[2,1,0,3]]; a=im[...,3:]; rgb=im[...,:3]
    v=rgb[a[...,0]>.5]; hi=np.percentile(v.max(1),97); rgb=np.clip(rgb/max(hi,.05)*.95,0,1)**.80; g=rgb.mean(2,keepdims=True); rgb=np.clip(g+(rgb-g)*1.25,0,1); rgb=np.clip((rgb-.06)*1.08,0,1)
    g=ground(e,320,320,zlib.crc32(n.encode())%9999,.9 if dark else 1.); A=a[...,0]; k=np.ones((9,9)); O_=cv2.GaussianBlur(cv2.dilate(A,k),(0,0),6)[...,None]; g=g+col(e,'2')*(cv2.GaussianBlur(A,(0,0),22)*.45)[...,None]; g=g*(1-O_*.75); o=g*(1-a)+(rgb**2.2)*a; yy=np.linspace(0,1,320)[:,None,None]; o=o*(1.05-.55*np.clip((yy-.55)/.45,0,1)); o,AA=framed(o.astype(np.float32),'circle',320,320,wd=1.6); return finish(o,AA,(cell,cell))
O='/home/claude/knell/n/'; N=json.load(open('/tmp/cut/names.json')); h=atlas([face(f'h{i}',e) for i,e in enumerate('FBSLVR')],6,(144,144),O+'g_he.webp'); m=atlas([face('m_'+n,'g') for n in N],6,(144,144),O+'g_mo.webp')
G=np.zeros((h.shape[0]+m.shape[0],h.shape[1],4),np.uint8); G[:h.shape[0]]=h; G[h.shape[0]:]=m; G=G/255.; Image.fromarray(((G[...,:3]*G[...,3:]+np.array([30,28,21])/255*(1-G[...,3:]))*255).astype(np.uint8)).save('/tmp/faces.png'); print(len(N))
