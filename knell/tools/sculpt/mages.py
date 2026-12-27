# The six, seen mostly from behind. Built facing the viewer, then turned round.
from beasts import *
def turn(o): 
    for k in ('V','N'): o[k]=o[k]*np.array([-1,1,-1],np.float32)
    return o
def clay(): return Clay(lo=(-1.1,-.05,-1.0),hi=(1.1,2.9,1.0),h=.024)
def legs(c,w=.15,m=3): c.j='leg'; c.chain([(w,.9,0,.10),(w+.02,.5,.03,.085),(w+.03,.12,0,.075)],mir=1,k=.03,m=m); c.ell((w+.03,.07,.08),(.085,.07,.17),mir=1,k=.03,m=m)
def trunk(c,w=.30,h=1.0,m=1,y=1.72): c.j='body'; c.chain([(0,.95,0,.20),(0,1.4,.0,.21),(0,y-.05,.0,.20)],k=.08,m=m); c.chain([(0,y,.0,.15),(w,y-.04,-.01,.12)],mir=1,k=.08,m=m)
def cowl(c,y,z=.02,s=1.,m=1,peak=.12,droop=.0,m2=3): # a hood with cloth weight in it
    c.j='head'; c.ell((0,y,z),(.17*s,.20*s,.18*s),m=m2,k=0)
    def f(u,v): 
        a=u*2*pi; up=np.clip(np.sin(a),0,1); dn=np.clip(-np.sin(a),0,1); r=(.215+.012*np.sin(a*7)*(1-v))*s; X=np.cos(a)*r*(1.02-.16*v); Y=y+.01+np.sin(a)*r*1.20+peak*up*np.sin(v*pi*.9)-.05*dn*(1-v); Z=z+.20*s-(.44*s)*v+.07*up*(1-v)-.06*dn*(1-v); k=np.clip((v-.66)/.34,0,1)**1.6; return X*(1-k),Y*(1-k)+(y+.02-droop)*k,Z-(.05+droop)*k
    c.sheet(f,40,18,m,'head')
def mantle(c,y,r=.40,l=.34,m=2,folds=11,open_=.5,tat=.08,seed=3,z0=0.,fl=1.75): robe(c,y,y-l,.19,.16,folds,fl*r/.33,open_,m,tat=tat,amp=.11,seed=seed,nu=80,nv=10,z0=z0)
def belt(c,y=1.12,r=.235,m=3): c.tube([(r*cos(a),y+.012*sin(a*3),r*.92*sin(a),.028) for a in np.linspace(0,6.283,21)],m,'body',n=6,sub=1); c.box((0,y,r*.94),(.05,.045,.02),m=5,k=0)
def furring(c,y,n=46,r=.34,l=.20,m=8,seed=1,dy=-.75): 
    q=np.random.RandomState(seed)
    for ring in range(3):
        for i in range(n//2): a=i/(n//2)*6.283+q.rand()*.3; rr=r*(.62+.2*ring); d=A([cos(a),dy-.2*ring,sin(a)*.9]); d/=np.linalg.norm(d); p=A([cos(a)*rr,y+.05-ring*.055,sin(a)*rr*.82]); c.spike(p,p+d*l*(.8+.5*q.rand()),.055,m,'body',n=4)
def ash():
    c=clay(); legs(c); trunk(c); robe(c,1.70,.10,.24,.20,9,1.9,.0,1,tat=.22,amp=.13,seed=2,nu=100,nv=24); robe(c,1.74,.16,.27,.21,7,1.85,1.9,2,tat=.42,amp=.16,seed=5,nu=90,nv=22,z0=-.03,cz=-.12); mantle(c,1.80,.33,.32,1,9,.5,.10,4); cowl(c,1.98,.03,1.02,1,.15,.05); belt(c)
    c.orb((.062,1.99,.185),(.022,.016,.014),E1,'head',mir=1); [c.tube([(.30*sg,1.70,-.02,.05),(.40*sg,1.66,-.02,.04),(.46*sg,1.72,-.04,.01)],5,'body',n=6) for sg in (1,-1)]; return turn(c.finish(3500))
def grave():
    c=clay(); legs(c); trunk(c,.33); robe(c,1.70,.14,.25,.21,8,1.75,.45,1,tat=.25,amp=.12,seed=12,nu=100,nv=22); furring(c,1.74,52,.36,.25,8,3); c.j='head'; c.ell((0,1.97,.05),(.14,.18,.15),m=4,k=.02); c.tube([(0,1.96,.17,.07),(0,1.92,.32,.045),(0,1.84,.42,.006)],7,'head'); c.orb((.058,1.99,.185),(.024,.024,.014),E1,'head',mir=1)
    def brim(u,v): a=u*2*pi; r=.16+.30*v; return np.cos(a)*r,2.075-.05*v+.05*np.cos(a*2)*v+.025*np.sin(a*3+1)*v,.02+np.sin(a)*r
    c.sheet(brim,44,6,6,'head'); c.j='head'; c.chain([(0,2.08,.02,.165),(0,2.22,.0,.145),(.02,2.40,-.05,.11),(.05,2.47,-.10,.06)],k=.04,m=6); c.tube([(.17*cos(a),2.115,.02+.17*sin(a),.022) for a in np.linspace(0,6.283,17)],5,'head',n=5,sub=1); belt(c,1.10)
    for x in (-.17,.0,.18): c.orb((x,.98,-.27),(.055,.065,.055),7,'body'); c.orb((x,.985,-.318),(.016,.018,.01),3,'body')
    return turn(c.finish(4200))
def storm():
    c=clay(); legs(c,.19); trunk(c,.42,y=1.74); c.j='body'; c.ell((0,1.45,.0),(.36,.40,.29),k=.1,m=1); robe(c,1.72,.18,.33,.27,8,1.55,.5,2,tat=.22,amp=.12,seed=22,nu=100,nv=20); robe(c,1.80,.12,.38,.27,7,1.55,1.9,1,tat=.30,amp=.15,seed=25,nu=90,nv=22,z0=-.05,cz=-.12); furring(c,1.80,60,.46,.21,8,5)
    c.j='body'; [c.ell((.47+.05*i,1.74-.085*i,0),(.175-.015*i,.09,.18-.015*i),R=(0,0,-.5),mir=1,k=0,m=5) for i in range(3)]; c.j='head'; c.ell((0,2.02,.03),(.165,.20,.18),m=4,k=.02); c.ell((0,2.09,.0),(.19,.185,.205),m=5,k=0); c.box((0,2.16,.0),(.018,.13,.20),m=5,k=.01); c.tube([(.195*cos(a),2.045,.205*sin(a),.022) for a in np.linspace(0,6.283,17)],5,'head',n=5,sub=1)
    horns(c,[(.17,2.12,.0),(.34,2.17,-.02),(.44,2.34,.03),(.40,2.52,.10)],.062); c.orb((.06,2.02,.19),(.022,.016,.014),E1,'head',mir=1); belt(c,1.05,.34); return turn(c.finish(4200))
def wick():
    c=clay(); legs(c,.14); trunk(c,.28,y=1.60); robe(c,1.58,.10,.25,.21,10,1.8,.0,1,tat=.12,amp=.12,seed=32,nu=100,nv=22); mantle(c,1.70,.36,.42,2,12,.4,.06,34); cowl(c,1.86,.03,1.0,1,.08,.10); belt(c,1.02,.25); c.orb((.062,1.87,.185),(.022,.016,.014),E1,'head',mir=1)
    # a frame of candles on the back, some of them lit
    c.j='body'; c.box((0,1.12,-.30),(.25,.045,.10),m=9,k=0); c.box((0,1.44,-.27),(.25,.022,.05),m=9,k=0); c.box((.24,1.34,-.27),(.020,.26,.022),m=9,k=0,mir=1); q=np.random.RandomState(9)
    for i,(x,h) in enumerate(((-.17,.44),(-.06,.60),(.055,.50),(.17,.66))):
        c.tube([(x,1.16,-.31,.050),(x,1.16+h*.6,-.31,.046),(x+.01,1.16+h,-.31,.040)],7,'body',n=9,sub=2); c.orb((x+.01,1.16+h+.075,-.31),(.030,.068,.030),E1,'body',n=8)
        c.tube([(x+.045,1.16+h*.96,-.30,.014),(x+.05,1.16+h*.70,-.30,.020)],7,'body',n=5,sub=2)
    return turn(c.finish(3500))
def hollow():
    c=clay(); legs(c,.13); trunk(c,.27); robe(c,1.68,.06,.21,.18,9,1.95,.0,1,tat=.10,amp=.12,seed=42,nu=100,nv=24); robe(c,1.74,.10,.25,.19,6,1.7,2.2,6,tat=.40,amp=.16,seed=45,nu=80,nv=22,z0=-.03,cz=-.20)
    def col(u,v): a=pi/2+.8+u*(2*pi-1.6); r=.15+.17*v**.8; return np.cos(a)*r*1.1,1.72+v*(.46+.22*np.sin(u*pi)),.0+np.sin(a)*r*.9-.06*v
    c.sheet(col,36,8,6,'head'); c.j='head'; c.ell((0,1.98,.04),(.135,.19,.15),m=4,k=.02); c.ell((0,2.05,.0),(.148,.165,.16),m=3,k=.01); c.orb((.055,1.99,.180),(.022,.016,.014),E1,'head',mir=1)
    c.tube([(.30*sin(a),2.12+.30*cos(a),-.16,.018+.012*abs(cos(a*3))) for a in np.linspace(0,6.283,33)],E1,'head',n=6,sub=1)
    for i in range(9): a=(i-4)*.36; c.spike((.315*sin(a),2.12+.315*cos(a),-.16),((.44+.08*(i%2))*sin(a),2.12+(.44+.08*(i%2))*cos(a),-.17),.030,5,'head',n=4)
    c.tube([(.235*cos(a),1.10,.215*sin(a),.024) for a in np.linspace(0,6.283,17)],5,'body',n=6,sub=1); mantle(c,1.76,.27,.20,6,9,.6,.04,44); return turn(c.finish(3000))
def leech():
    c=clay(); legs(c,.15); trunk(c,.31,y=1.58); c.j='body'; c.ell((0,1.50,-.10),(.32,.30,.24),k=.1,m=1); robe(c,1.62,.12,.29,.25,8,1.75,.0,1,tat=.30,amp=.14,seed=52,nu=100,nv=22,z0=-.03); mantle(c,1.72,.40,.44,2,8,.5,.22,54,z0=-.02); cowl(c,1.80,.12,1.05,2,.05,.02); c.orb((.065,1.80,.285),(.032,.032,.018),E1,'head',mir=1); belt(c,1.0,.27)
    q=np.random.RandomState(5)
    for x,y,z,s in ((-.20,1.66,-.22,1.0),(.06,1.74,-.27,1.25),(.25,1.60,-.20,.85),(-.04,1.50,-.33,.8),(.17,1.44,-.31,.7),(-.26,1.46,-.27,.7)): c.tube([(x,y-.03,z,.028*s),(x*1.05,y+.07*s,z-.05*s,.022*s)],7,'body',n=6,sub=2); c.orb((x*1.05,y+.09*s,z-.06*s),(.085*s,.050*s,.085*s),6,'body',n=10); c.orb((x*1.05,y+.075*s,z-.06*s),(.066*s,.030*s,.066*s),E1,'body',n=8)
    for x in (-.24,.24): c.tube([(x,.94,-.18,.062),(x,.80,-.20,.066)],E1,'body',n=9,sub=1); c.tube([(x,.97,-.18,.05),(x,.94,-.18,.068)],3,'body',n=9,sub=1); c.tube([(x,.80,-.20,.069),(x,.775,-.20,.066)],3,'body',n=9,sub=1)
    return turn(c.finish(4200))
SL=[(.105,.20,1),(.10,.16,1),(.15,.17,1),(.105,.21,1),(.09,.21,1),(.10,.19,1)]
def arm(i,staff):
    c=Clay(lo=(-.5,-1.15,-.35),hi=(.5,.35,1.),h=.020); c.j='arm'; r0,r1,m=SL[i]; hm=5 if i==2 else 3 if i in (0,5) else 4
    c.chain([(0,.0,0,r0*.86),(0,-.40,-.06,r0*.72),(0,-.62,.12,.055),(0,-.74,.32,.046)],k=.03,m=m); c.ell((0,-.77,.38),(.055,.07,.065),k=.03,m=hm)
    for q in range(4): c.chain([(.045,-.74-.030*q,.40,.019),(.035,-.745-.030*q,.455,.019),(-.02,-.745-.030*q,.460,.017)],k=.008,m=hm)
    if i==2: c.chain([(0,-.56,.05,.10),(0,-.70,.27,.085)],k=.0,m=5)
    P=A([(0,.06,0,r0*1.05),(0,-.22,-.05,r0*1.08),(0,-.42,-.06,r0*1.20),(0,-.60,.10,(r0+r1)*.55),(0,-.70,.25,r1)],float)
    def f(u,v): k=v*(len(P)-1); n=np.clip(k.astype(int),0,len(P)-2); t=(k-n)[...,None]; C=P[n]*(1-t)+P[n+1]*t; d=P[n+1]-P[n]; d=d[...,:3]/np.linalg.norm(d[...,:3],axis=-1,keepdims=True); a=u*2*pi; U=np.cross(d,[1,0,0.]); W=np.cross(d,U); r=C[...,3]*(1+.10*np.sin(a*5+v*6)*v); p=C[...,:3]+U*(np.cos(a)*r)[...,None]+W*(np.sin(a)*r)[...,None]; dn=np.clip(C[...,1]-p[...,1],0,1)*v**2*1.3; return p[...,0],p[...,1]-dn-.05*np.sin(u*41)*v**6,p[...,2]
    c.sheet(f,30,16,m,'arm')
    if not staff: return turn(c.finish(900))
    G=(0,-.79,.415); wood=9; q=np.random.RandomState(i+3)
    def pole(top,bot=-1.62,r=.024,wob=.03,m=9): c.tube([(wob*sin(t*5+i),bot+(top-bot)*t/8,.415+wob*.6*cos(t*4),r*(1+.12*sin(t*9))) if 2<t<5 or 1 else 0 for t in range(9)],m,'arm',n=7,sub=3)
    if i==0: pole(.70); [c.tube([(0,.66,.415,.022),(.13*cos(a),.76,.415+.13*sin(a),.018),(.15*cos(a),.93,.415+.15*sin(a),.015),(.06*cos(a),1.10,.415+.06*sin(a),.006)],5,'arm',n=5) for a in np.arange(5)*1.2566]; c.orb((0,.86,.415),(.085,.11,.085),E1,'arm',n=12); c.spike((0,.92,.415),(.02,1.20,.415),.055,E1,'arm',n=6)
    if i==1: pole(.80,r=.026); B=[(-.02,.74,.44),(-.02,.92,.62),(-.02,.90,.95),(-.02,.66,1.20)]; T=[]; F=[]; n=16
    if i==1:
        for k in range(n+1):
            t=k/n; b=lambda t:((1-t)**3*A(B[0])+3*(1-t)**2*t*A(B[1])+3*(1-t)*t*t*A(B[2])+t**3*A(B[3])); p=b(t); d=b(min(1,t+.01))-b(max(0,t-.01)); d/=np.linalg.norm(d); nn=np.cross([1,0,0],d); w=.14*(1-t)**.6+.004; T+=[p+nn*w*.18+A([.012*(1-t),0,0]),p+nn*w*.18-A([.012*(1-t),0,0]),p-nn*w]
        for k in range(n):
            for a,b_ in ((0,1),(1,2),(2,0)): x,y=k*3+a,k*3+b_; F+=[[x,y,x+3],[y,y+3,x+3]]
        c.mesh(T,F,5,'arm'); c.tube([(0,.68,.40,.045),(0,.80,.43,.05)],5,'arm',n=8,sub=2); c.orb((0,.62,.415),(.05,.05,.05),7,'arm')
    if i==2: pole(.62,r=.032,wob=.01,m=5); [c.tube([(0,.55,.415,.030),(.12*s,.70,.415,.026),(.13*s,.95,.415,.016),(.05*s,1.16,.415,.004)],5,'arm',n=6) for s in (1,-1)]; c.orb((0,.88,.415),(.075,.075,.075),E1,'arm',n=12); [c.tube([(.05*cos(a),.30+k*.05,.415+.05*sin(a),.010) for a in np.linspace(0,6.283,11)],5,'arm',n=4,sub=1) for k in range(4)]
    if i==3: pole(.72); c.tube([(0,.70,.415,.024),(.0,.94,.46,.022),(0,1.04,.62,.019),(0,.96,.78,.015),(0,.86,.79,.012)],9,'arm',n=6); z=.79; [c.tube([(.075*cos(a),.76,z+.075*sin(a),.010),(.09*cos(a),.56,z+.09*sin(a),.010)],5,'arm',n=4,sub=1) for a in np.arange(6)*1.047]; c.tube([(0,.86,z,.02),(0,.81,z,.09),(0,.76,z,.105)],5,'arm',n=10,sub=1); c.tube([(0,.565,z,.105),(0,.53,z,.10)],5,'arm',n=10,sub=1); c.orb((0,.66,z),(.058,.085,.058),E1,'arm',n=10)
    if i==4: pole(.62,m=3,wob=.012); [c.tube([(0,.58,.415,.026),(.14*cos(a),.70,.415+.14*sin(a),.022),(.13*cos(a),.90,.415+.13*sin(a),.014),(.03*cos(a),1.02,.415+.03*sin(a),.004)],5,'arm',n=5) for a in (0.5,2.6,4.7)]; c.orb((0,.83,.415),(.072,.072,.072),3,'arm',n=12); c.tube([(.105*cos(a),.83+.03*sin(a),.415+.105*sin(a),.009) for a in np.linspace(0,6.283,17)],E1,'arm',n=5,sub=1)
    if i==5: pole(.74,r=.028,wob=.06); [c.tube([(.0,.55+.06*k,.415,.022),(.12*cos(a),.72+.06*k,.415+.12*sin(a),.015),(.20*cos(a),.86+.05*k,.415+.18*sin(a),.004)],9,'arm',n=5) for k,a in enumerate((.4,2.5,4.4))]; [(c.orb((x,y+.03,z),(s,s*.55,s),6,'arm',n=10),c.orb((x,y+.012,z),(s*.75,s*.35,s*.75),E1,'arm',n=8)) for x,y,z,s in ((0,.80,.415,.12),(.08,.60,.46,.07),(-.09,.46,.40,.06))]
    return turn(c.finish(900))
MG=dict(h0=ash,h1=grave,h2=storm,h3=wick,h4=hollow,h5=leech)
for i in range(6): MG[f'a{i}']=lambda i=i:arm(i,0); MG[f's{i}']=lambda i=i:arm(i,1)
