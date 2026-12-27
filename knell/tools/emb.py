# Every picture in the interface: carved emblems lit by the magic behind them, on dark stone.
from glass import *
from PIL import Image
G_=lambda a,s:cv2.GaussianBlur(a,(0,0),s) if s<6 else cv2.resize(cv2.GaussianBlur(cv2.resize(a,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA),(0,0),s/4),(a.shape[1],a.shape[0]))
fbm=lambda h,w,seed,s=1:noise(h,w,S*22*s,seed)*.5+noise(h,w,S*10*s,seed+1)*.3+noise(h,w,S*4*s,seed+2)*.2
def shape_(kind,h,w):
    yy,xx=np.mgrid[0:h,0:w]; u=(xx+.5)/w*2-1; v=(yy+.5)/h*2-1
    if kind=='circle': return (1-np.hypot(u,v))*w/2
    r=.20; qx=np.abs(u)-(1-r); qy=np.abs(v)-(1-r); return -(np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-r)*w/2
def ground(e,h,w,seed,k=1.):
    yy,xx=np.mgrid[0:h,0:w]; u=(xx/w-.5)*2; v=(yy/h-.54)*2; n=fbm(h,w,seed); n2=fbm(h,w,seed+9,.6); r=np.hypot(u,v)+(n-.5)*.9; g=np.clip(1-r/1.15,0,1)**1.4*(.45+1.1*n2)
    return np.array([.0085,.0080,.0100])*(.6+.9*n[...,None])+col(e,'2')*(g*.26*k)[...,None]+col(e,'1')*(np.clip(1-r/1.5,0,1)*.17*k)[...,None]
def carve(img,e,L,x0,y0,h,w,glow=1.,rim=1.):
    fill=lambda P:(lambda M:(cv2.fillPoly(M,[np.round((np.asarray(P)-[x0,y0])*S*16).astype(np.int32)],255,lineType=cv2.LINE_AA,shift=4),M.astype(np.float32)/255)[1])(np.zeros((h,w),np.uint8))
    Ms=[(t,fill(P)) for t,P in L]; al=np.zeros((h,w),np.float32); hot=np.zeros((h,w,3),np.float32)
    for t,m in Ms: al=np.maximum(al,m)
    img=img+col(e,'2')*(G_(al,S*7)*.55*glow+G_(al,S*2.2)*.40*glow)[...,None]; ed=G_(al,S*.55); img=img*(1-np.clip(ed*1.5,0,1)*.92)[...,None]
    tex=.80+.40*fbm(h,w,77,.35)
    for t,m in Ms:
        b8=(m>.5).astype(np.uint8); d=cv2.distanceTransform(b8,cv2.DIST_L2,5)/S; R=5.; z=np.sqrt(np.clip(1-(1-np.minimum(d,R)/R)**2,0,1))*R; z=G_(z.astype(np.float32),S*.42); gy,gx=np.gradient(z*S*.9); nz=1/np.sqrt(gx*gx+gy*gy+1); nx,ny=-gx*nz,-gy*nz
        c=col(e,t); up=np.clip(-ny*.72-nx*.45+nz*.52,0,1); sp=np.clip(-ny*.50-nx*.32+nz*.80,0,1)**18; lo=np.clip(ny*.9+nx*.25,0,1)
        yy=np.linspace(0,1,h)[:,None]; k0=t.endswith('0') and t[0]=='k'
        lit=c*((.20+1.05*up)*tex*(1.10-.35*yy))[...,None]+(c**.6)*(sp*.50)[...,None]+col(e,'3')*(lo*.30*rim)[...,None]
        if k0: lit=np.zeros_like(lit)+[.004,.003,.005]
        img=img*(1-(G_(m,S*.9)*.55)[...,None]) if not k0 else img
        img=img*(1-m[...,None])+lit*m[...,None]
        if t[-1]=='4' and t[0] not in 'nw': hot+=c*(m*.5)[...,None]
    return img+G_(hot,S*2.4)*.55*glow+G_(hot,S*8)*.4*glow,al
def finish(img,A,out): im=np.dstack([np.clip(img,0,1)**(1/2.2)*A[...,None],A]).astype(np.float32); z=cv2.resize(im,out,interpolation=cv2.INTER_AREA); z[...,:3]=np.where(z[...,3:]>0,z[...,:3]/np.maximum(z[...,3:],1e-4),0); return (np.clip(z,0,1)*255+.5).astype(np.uint8)
def framed(img,kind,h,w,wd=2.6):
    d=shape_(kind,h,w)/S; A=np.clip(d*S,0,1); yy,xx=np.mgrid[0:h,0:w]; an=np.arctan2(yy/h-.5,xx/w-.5); wear=.55+.75*noise(h,w,S*5,5); lt=np.clip(-np.sin(an)*.6-np.cos(an)*.25+.45,0,1); prof=np.clip(1-np.abs(d-wd/2)/(wd/2),0,1); f=np.array([.20,.145,.085])*((.18+1.1*lt)*wear*(.35+.65*prof))[...,None]; q=np.clip((wd-d)*S*.5+.5,0,1)[...,None]; img=img*(1-np.clip(1-(d-wd)/7,0,1)[...,None]*.75); return img*(1-q)+f*q,A
def tile(n,e,L,kind,out,s=.80,k=1.,bg=None):
    w=h=S*100; seed=zlib.crc32(n.encode())%9999; img=ground(bg or e,h,w,seed,k); img,_=carve(img,e,T(L,s=s),0,10,h,w); img,A=framed(img,kind,h,w); return finish(img,A,out)
def loose(n,e,L,out,s=1.,gl=.0): # small signs: no ground, a dark edge so they read on anything
    w=h=S*108; img,al=carve(np.zeros((h,w,3)),e,T(L,s=s),-4,6,h,w,glow=.35); A=np.clip(G_(cv2.dilate(al,np.ones((int(S*4),int(S*4)))),S*.8)*1.15,0,1); return finish(img,A,out)
bolt=BO
SP['toll']=('S',[('1',b('12,58! 10,42 24,36 30,20 52,16 66,28 84,32 92,46 86,58!')),('2',b('16,52! 18,42 30,40 36,26 52,23 62,34 78,38 84,50!'))]+[('4',mv(p('54,56 38,82 50,82 40,110 68,74 55,74 64,56'),0)),('3',mv(p('54,56 38,82 50,82 40,110 68,74 55,74 64,56'),dx=-27,dy=-6,s=.62)),('3',mv(p('54,56 38,82 50,82 40,110 68,74 55,74 64,56'),dx=26,dy=-6,s=.62))])
SP['stand']=('S',[('n2',p('46,44 54,44 56,110 44,110')),('n3',p('46,44 50,44 50,110 44,110')),('n3',c(50,40,8)),('w2',b('22,112! 32,102 68,102 78,112!')),('4',p('62,6 40,26 49,28 44,40 64,22 54,20')),('3',p('18,40 32,54 26,58 42,74 30,58 38,54')),('3',p('82,40 68,54 74,58 58,74 70,58 62,54'))])
SP['sign']=('B',[('3',band(50,60,31,40,-60,240)),('4',b('24,34! 38,54 40,92! 28,66')),('4',b('48,26! 58,54 54,100! 44,64')),('4',b('74,34! 76,60 66,92! 62,62'))])
SP['spears']=('L',T(SP['spears'][1],s=.86,dy=4)); SP['dawn']=('L',[(t,q) for t,q in T(SP['dawn'][1],s=.84,dy=2) if t[0]!='F']+[('F1',p('8,76 92,76 92,86 8,86')),('F2',p('8,88 92,88 92,98 8,98'))])
SP['wall']=('F',flame(-30,2,.70)+flame(30,2,.70)+flame(0,-6,.98))
RL['wax']=('B',[('2',b('50,14 60,40 74,58 72,82 50,96 28,82 26,58 40,40')),('3',b('46,34 40,52 34,68 40,84 44,66')),('4',c(58,70,6))])
RL['clapper']=('L',[('2',b('18,30! 82,30! 86,60 82,90! 18,90! 14,60')),('k0',b('32,44! 68,44! 70,60 68,76! 32,76! 30,60')),('4',p('26,56 78,56 78,64 26,64'))])
RL['cord']=('B',[('2',mv(heart,dx=8,dy=-6,s=.80)),('4',mv(heart,dx=-10,dy=10,s=.80))])
SK_=T(skull,dy=2)
IC['grief']=('B',skull); IC['grief']=('B',[('3',skull[0][1]),('k0',skull[1][1]),('k0',skull[2][1]),('k0',skull[3][1])])
IC['call']=('n',[('3',b('20,20! 34,34 40,60! 24,46')),('3',b('80,20! 66,34 60,60! 76,46')),('4',b('50,34! 66,48 66,70 50,96! 34,70 34,48')),('k0',c(42,60,4)),('k0',c(58,60,4))])
IC['weak']=('R',[('3',p('50,110 86,70 68,70 68,50 32,50 32,70 14,70')),('2',p('32,44 68,44 68,32 32,32')),('1',p('32,26 68,26 68,16 32,16'))])
IC['taunt']=('S',[('3',band(50,60,34,44,0,360)),('2',band(50,60,16,25,0,360)),('4',c(50,60,8)),('4',p('46,6 54,6 52,30 48,30')),('4',p('46,114 54,114 52,90 48,90')),('4',p('-4,56 -4,64 20,62 20,58')),('4',p('104,56 104,64 80,62 80,58'))])
IC['find']=('L',[('2',p('24,30 76,30 94,54 50,104 6,54')),('3',p('24,30 50,54 6,54')),('4',p('24,30 76,30 50,54')),('3',p('50,54 94,54 50,104')),('1',p('6,54 50,54 50,104'))])
IC['zz']=('S',[('3',star(38,70,34,14,5)),('4',star(38,70,20,9,5)),('3',star(76,34,22,9,5,20)),('3',star(80,92,14,6,5,40))])
IC['lvl']=('L',[('3',p('50,14 90,52 72,60 50,40 28,60 10,52')),('4',p('50,46 90,84 72,92 50,72 28,92 10,84'))])
def bar(e,W=240,H=36): # what is left of someone, or of your patience
    n=fbm(H*4,W*4,zlib.crc32(e.encode())%999,.6); n=(n-n.min())/(n.max()-n.min()); y=np.linspace(-1,1,H*4)[:,None]; l=np.clip(1-y*y,0,1)**.5; im=col(e,'1')*(1-n)[...,None]+(col(e,'3') if e=='F' else col(e,'2')*1.25)*(n**1.6)[...,None]; im=im*(.35+.9*l)[...,None]+(col(e,'4')*.5)*(np.exp(-((y+.55)/.16)**2)*(.4+.6*n))[...,None]; im=np.clip(im,0,1)**(1/2.2); return (cv2.resize(im.astype(np.float32),(W,H),interpolation=cv2.INTER_AREA)*255).astype(np.uint8)
def stone(W=512,seed=3): # the slab panels are cut from
    r=np.random.RandomState(seed); t=np.zeros((W,W),np.float32)
    for f,a in ((4,.42),(9,.27),(21,.18),(60,.13)): g=r.rand(f,f).astype(np.float32); g=np.pad(g,((2,2),(2,2)),mode='wrap'); c_=cv2.resize(g,None,fx=W/f,fy=W/f,interpolation=cv2.INTER_CUBIC); o=int(2*W/f); t+=c_[o:o+W,o:o+W]*a
    gy,gx=np.gradient(G_(t,1.2)); sh=np.clip(.5-(gy*.7+gx*.4)*26,0,1.6); im=np.array([.0125,.0118,.0135])*(.55+.9*t[...,None])*(.4+1.2*sh[...,None]); return (np.clip(im,0,1)**(1/2.2)*255).astype(np.uint8)
def ember(W=600,H=120): 
    n=fbm(H*2,W*2,41,1.3); n=(n-n.min())/(n.max()-n.min()); y=np.linspace(0,1,H*2)[:,None]; x=np.linspace(-1,1,W*2)[None]; im=np.array(H_('#7a2c0c'))**2.2*(1-n)[...,None]+np.array(H_('#d8691c'))**2.2*n[...,None]; im=im*(1.15-.45*y)[...,None]*(1-.35*np.abs(x)**3)[...,None]; return (cv2.resize((np.clip(im,0,1)**(1/2.2)).astype(np.float32),(W,H),interpolation=cv2.INTER_AREA)*255).astype(np.uint8)
H_=H; O='/home/claude/knell/n/'; TL='rctq'
if __name__=='__main__':
    a=atlas([tile(k,*SP[k],'sq',(176,176)) for k in SP],6,(176,176),O+'g_sp.webp')
    m=atlas([tile('mx'+k,E[int(k[0])],[(t if t[0] in 'k' else t,q) for t,q in mix(k)],'sq',(132,132),s=.94) for k in MX],5,(132,132),O+'g_mx.webp')
    e=atlas([loose('el'+k,k,T(EL[k],s=1.04),(88,88)) for k in E],6,(88,88),O+'g_el.webp')
    q=atlas([tile('rl'+k,*RL[k],'sq',(132,132),s=.78,k=.55,bg='g') for k in RL],6,(132,132),O+'g_rl.webp')
    n=atlas([tile('pl'+k,PL[k][0],PL[k][1],'circle',(120,120),s=.70,k=.5,bg='g') for k in TL],4,(120,120),O+'g_pl.webp')
    KEYS='hit all up sh hp zz eye call coin ember heart grief book set x weak taunt find lvl'.split(); i=atlas([loose('ic'+k,*IC[k],(80,80)) for k in KEYS],len(KEYS),(80,80),O+'g_ic.webp')
    Image.fromarray(bar('B')).save(O+'g_hp.webp',quality=88); Image.fromarray(bar('F')).save(O+'g_gr.webp',quality=88); Image.fromarray(stone()).save(O+'g_pa.webp',quality=80); Image.fromarray(ember()).save(O+'g_go.webp',quality=86)
    bg=np.array([26,24,28]); on=lambda G,s=1:(lambda im:im.resize((int(im.width*s),int(im.height*s)),Image.LANCZOS))(Image.fromarray((G[...,:3]*(G[...,3:]/255.)+bg*(1-G[...,3:]/255.)).astype(np.uint8)))
    sh=Image.new('RGB',(1700,1180),tuple(bg)); sh.paste(on(a,.85),(0,0)); sh.paste(on(m),(910,0)); sh.paste(on(q,.85),(910,405)); sh.paste(on(n),(0,620)); sh.paste(on(e),(490,620)); sh.paste(on(i),(0,750)); sh.paste(on(i,.35),(0,840)); sh.paste(on(a,.32),(0,880)); sh.paste(Image.open(O+'g_hp.webp'),(500,760+90)); sh.paste(Image.open(O+'g_gr.webp'),(760,850)); sh.paste(Image.open(O+'g_go.webp'),(400,920)); sh.paste(Image.open(O+'g_pa.webp'),(1060,850)); sh.save('/tmp/emb.png')
