import numpy as np, subprocess, wave, glob, os
from scipy.signal import fftconvolve, butter, sosfilt, resample
SR=44100; rng=np.random.default_rng(3)
def bq(x,f,t,o=2): return sosfilt(butter(o,f,t,fs=SR,output='sos'),x,axis=0)
R={os.path.basename(f)[:-4]:np.fromfile(f,'<f4').astype(float) for f in glob.glob('raw/*.f32')}
for k in R: R[k]/=np.abs(R[k]).max()+1e-9
def pit(x,s): return resample(x,max(8,int(len(x)/s)))
def lay(sec,*L):
    y=np.zeros(int(sec*SR))
    for x,g,at in L:
        i=int(at*SR); n=min(len(x),len(y)-i); y[i:i+n]+=x[:n]*g
    return y
T=lambda s:np.arange(int(s*SR))/SR
def sub(f0,f1,d,s=1.2,k=12): t=T(s); return np.tanh(2*np.sin(2*np.pi*np.cumsum(f1+(f0-f1)*np.exp(-t*k))/SR))*np.exp(-t*d)
def bell(f,s=3,d=1.,br=1): t=T(s); return sum(a*np.sin(2*np.pi*f*r*t+r*9)*np.exp(-t*dc*d) for r,a,dc in ((.5,.7,.6),(1,1,.9),(1.183,.7,1.2),(1.506,.5,1.6),(2,.8*br,1.9),(2.514,.4*br,2.8),(2.662,.3*br,3.2),(3.011,.3*br,4),(4.166,.25*br,6),(5.43,.15*br,8)))/3
def nz(s,lo,hi,env): t=T(s); return bq(rng.standard_normal(len(t)),[lo,hi],'band')*env(t)
def drive(x,g): return np.tanh(x*g)/np.tanh(g)
def growl(s,f0,f1,amp):  # throat: rough pulse train through moving formants
    t=T(s); f=f0+(f1-f0)*t/s+9*np.sin(t*37)+rng.standard_normal(len(t)).cumsum()*.004; ph=np.cumsum(f)/SR; src=(2*(ph%1)-1)*(1+.7*np.sign(np.sin(2*np.pi*ph/3)))+.5*rng.standard_normal(len(t)); y=0
    for a,b,g in ((220,420,1),(620,900,.7),(1500,2300,.35)): y=y+bq(src,[a,b],'band')*g
    return drive(y*amp(t),3)
def ir(sec,damp):
    t=T(sec); r=rng.standard_normal((len(t),2))*np.exp(-t*6.9/sec)[:,None]; r=bq(r,damp,'low',1); r[:int(.012*SR)]=0; r=bq(r,160,'high',1); return r/np.sqrt((r**2).sum(0))
IR=ir(2.6,2600)
def out(name,x,wet=.35,peak=.9,fade=.4):
    x=np.concatenate([x,np.zeros(int(.6*SR))]) if wet>.2 else x
    w=np.stack([fftconvolve(x,IR[:,c])[:len(x)] for c in (0,1)],1); y=x[:,None]+w*wet
    # presence lift so it still reads on a phone speaker, then limit
    y=y+.5*bq(np.tanh(y*3),[700,4500],'band',1); n=int(fade*SR); y[-n:]*=np.linspace(1,0,n)[:,None]**2; y=np.tanh(y/np.percentile(np.abs(y),99.7)*1.1); y*=peak/np.abs(y).max()
    a=np.argmax(np.abs(y).max(1)>.04); y=np.concatenate([np.zeros((441,2)),y[max(0,a-20):]])
    w=f'/tmp/s_{name}.wav'
    with wave.open(w,'wb') as h: h.setnchannels(2); h.setsampwidth(2); h.setframerate(SR); h.writeframes((y*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',w,'-b:a','96k',f'../g/audio/{name}.mp3'],check=True)
E_=lambda a,d:(lambda t:np.minimum(t/a,1)*np.exp(-t*d))
S,L,A,X,F,W=[lambda k,n=n:R[n+str(k)] for n in('slice','lightning','arc','explosion','fireball','wood')]
wet=pit(R['splash1'],.55); goo=pit(R['bubbles1'],.5)
out('blood1',lay(1.1,(S(1),1,0),(sub(150,48,9,.6),.8,0),(wet,.55,.03)),.3)
out('blood2',lay(1.3,(S(2),.9,0),(pit(S(1),.7),.6,.06),(sub(140,42,7,.8),.9,0),(pit(R['ice1'],.45),.4,.03),(wet,.6,.06)),.35)
out('blood3',lay(1.7,(S(2),1,0),(pit(S(2),.65),.9,.11),(sub(130,36,5),1.1,.1),(pit(R['clang2'],.5),.3,0),(wet,.8,.12),(goo,.4,.2)),.45)
out('pyre1',lay(1.3,(F(1),.7,0),(X(1),1,0),(sub(120,44,7,.8),.8,0)),.3)
out('pyre2',lay(1.7,(F(2),.8,0),(X(2),1,0),(pit(X(1),.6),.6,.05),(sub(110,38,5),1,0)),.4)
out('pyre3',lay(2.2,(F(3),.8,0),(X(3),1.1,0),(pit(X(2),.55),.8,.09),(pit(W(1),.6),.35,.12),(sub(100,32,3.4,1.8),1.2,0)),.5)
out('storm1',lay(1.1,(L(1),1,0),(pit(A(1),1),.45,.02),(sub(160,52,10,.5),.6,0)),.3)
out('storm2',lay(1.5,(L(2),1,0),(pit(L(1),1.25),.6,.08),(A(1),.4,.05),(sub(150,44,7,.8),.8,0)),.4)
out('storm3',lay(2.1,(L(3),1.1,0),(L(2),.7,.09),(pit(L(1),1.4),.6,.17),(A(2),.5,.05),(sub(120,34,4,1.4),1,0)),.5)
def loop(name,x,sec=2.0,xf=.35):
    n=int(sec*SR);m=int(xf*SR); x=np.resize(x,n+m) if len(x)<n+m else x[:n+m]; y=x[:n].copy(); u=np.linspace(0,1,m); y[:m]=y[:m]*np.sqrt(u)+x[n:]*np.sqrt(1-u); y/=np.percentile(abs(y),99.5)*1.3; y=np.tanh(y)*.8
    w=f'/tmp/s_{name}.wav'
    with wave.open(w,'wb') as h: h.setnchannels(1); h.setsampwidth(2); h.setframerate(22050); h.writeframes((resample(y,n//2)*32767).clip(-32767,32767).astype('<i2').tobytes())
    subprocess.run(['cp',w,f'../g/audio/{name}.wav'])
t=T(2.4); am=1+.5*np.sin(2*np.pi*11*t)*np.sin(2*np.pi*3*t)
loop('beamS',(nz(2.4,900,6000,lambda t:1)*(rng.random(len(t)//200+1).repeat(200)[:len(t)]**3)*2+.8*np.sign(np.sin(2*np.pi*55*t))*am*.4+.3*np.sin(2*np.pi*110*t+4*np.sin(2*np.pi*57*t))))
loop('beamF',nz(2.4,60,900,lambda t:1)*(1+.5*bq(rng.standard_normal(len(t)),9,'low')*12)+.35*nz(2.4,1500,5000,lambda t:1)*(rng.random(len(t)//900+1).repeat(900)[:len(t)]**4))
loop('beamB',.6*growl(2.4,62,62,lambda t:1)+.5*nz(2.4,200,1400,lambda t:1)*am)
out('bell',lay(4.2,(bell(73.4,4.2,.75),1,0),(bell(146.8,3,1.2,1.4),.4,0),(R['clang2'],.25,0),(sub(90,30,2.2,2.5),1.1,0),(X(3),.5,.02)),.7,fade=1.2)
rev=lambda x:x[::-1]
out('void',lay(4.0,(rev(X(3))[-int(1.0*SR):] if len(X(3))>SR else rev(X(3)),.35,0),(nz(1.1,80,1800,lambda t:(t/1.1)**3),.8,0),(sub(24,70,.4,2.2,1.),.9,.1),(growl(2.2,38,30,lambda t:np.sin(np.pi*np.minimum(t/2.2,1))),.5,.2),(X(3),1.2,2.1),(sub(110,26,2.2,1.8),1.3,2.1)),.6,fade=1)
out('titan',lay(3.6,(W(2),.8,0),(pit(W(1),.5),.8,.1),(pit(R['ice1'],.35),.5,.05),(growl(1.2,60,40,E_(.1,1.6)),.5,.1),(X(3),1.1,.62),(pit(X(2),.5),1,.66),(sub(100,26,2,2.4),1.4,.62),(W(2),.6,.7)),.6,fade=.9)
out('wyrm',lay(3.6,(growl(1.9,95,44,lambda t:np.minimum(t/.12,1)*np.exp(-t*.9)),1,0),(growl(1.9,142,70,lambda t:np.minimum(t/.2,1)*np.exp(-t*1.1)),.6,.03),(L(3),.9,.15),(L(2),.7,.75),(pit(L(1),1.2),.6,1.05),(X(3),.9,1.3),(sub(90,28,2,2),1.2,1.3)),.6,fade=.9)
sw=[]; 
for i in range(7): sw+=[(pit(R['clang1'],1.1+.13*(i%4)),.34,.12+i*.13),(S(1+i%3),.5,.1+i*.13)]
out('swords',lay(3.4,(rev(bell(220,1,1)),.2,0),*sw,(R['clang2'],.8,1.12),(X(3),1,1.12),(sub(110,30,2.2,2),1.3,1.12)),.6,fade=.9)
out('perfect',lay(.9,(bell(1174.7,.9,4,1),.8,0),(bell(1760,.7,5,1),.4,0)),.25,.5,.2)
out('miss',lay(.5,(bq(R['post1'],420,'low'),.8,0),(sub(90,55,14,.4),.8,0),(nz(.3,100,500,E_(.003,18)),.8,0)),.1,.7,.1)
out('hurt',lay(1.0,(sub(80,38,6,.8),1.2,0),(growl(.7,120,60,E_(.02,7)),.5,.02),(sub(70,38,8,.5),.8,.22)),.3,.85)
out('die',lay(1.2,(growl(.9,260,110,E_(.03,4)),.5,0),(nz(1.1,400,2600,E_(.08,4)),.5,.05),(pit(W(1),1.3),.4,0)),.45,.55)
out('tick',lay(.25,(pit(R['clang1'],1.6)[:int(.12*SR)],.7,0),(nz(.1,900,4000,E_(.001,60)),.6,0)),.12,.5,.08)
out('open',lay(2.6,(bell(110,2.6,1.1),.8,0),(pit(W(2),.4),.4,0),(nz(1.6,60,500,E_(.2,2)),.7,0),(sub(70,30,2,1.6),.9,0)),.6,fade=.8)
out('rise',lay(1.6,(rev(bell(293.7,1.2,2)),.5,0),(bell(587,1.,2.4,.6),.6,1.1),(bell(880,1.,2.4,.6),.4,1.1)),.5,.6)
out('fall',lay(4.4,(bell(55,4.2,.7),1,0),(growl(2.4,70,32,E_(.3,1)),.7,.1),(W(2),.6,.05),(sub(60,24,1,3),1.1,0)),.7,fade=1.5)
