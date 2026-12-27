import numpy as np, mido, subprocess, json, os, re, sys
from scipy.signal import fftconvolve, butter, sosfilt
SR=44100; SF='/usr/share/sounds/sf2/FluidR3_GM.sf2'; rng=np.random.default_rng(7)
N={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def p(s):
    m=re.match(r'([A-G])([#b]?)(-?\d)',s); return 12*(int(m[3])+1)+N[m[1]]+{'#':1,'b':-1,'':0}[m[2]]
def ch(s):   # chord -> root pc, tones
    m=re.match(r'([A-G][#b]?)(m|dim|7)?',s); r=p(m[1]+'0')%12; t={None:[0,4,7],'m':[0,3,7],'dim':[0,3,6],'7':[0,4,7,10]}[m[2]]; return r,[(r+x)%12 for x in t]
def near(pc,c): # pitch class nearest to centre c
    x=c-((c-pc)%12); return x if c-x<=6 else x+12
PRG=dict(organ=19,choir=52,strings=48,trem=44,pizz=45,cello=42,bass=43,violin=40,harpsi=6,bells=14,xylo=13,timp=47,taiko=116,gtr=30,tuba=58,tbn=57,horn=60,brass=61,celesta=8,mbox=10,sbass=38,oohs=53)
class Song:
    def __init__(s,bpm,beats): s.bpm=bpm; s.beats=beats; s.g=beats*4; s.q=60/bpm/4; s.ev={}; s.bar=0; s.lead=[]; s.knell=[]; s.sec=[]
    def add(s,ins,t,d,n,v,stem='b'): s.ev.setdefault((ins,stem),[]).append((t,d,n,v))   # t,d in 16ths
def melody(txt):
    out=[]
    for b in txt.split('|'):
        t=0
        for k in b.split():
            a,d=k.split(':'); d=int(d)
            if a!='r': out.append((len([0 for _ in ()]),t,d,a))
            t+=d
        out.append(('bar',t))
    r=[];bar=0
    for o in out:
        if o[0]=='bar': r.append(('len',bar,o[1])); bar+=1
        else: r.append((bar,o[1],o[2],p(o[3])))
    return [x for x in r if x[0]!='len'],[x for x in r if x[0]=='len']
def lead(s,b0,txt,layers,vel=100,play=True):
    ns,ln=melody(txt)
    for _,b,L in ln: assert L==s.g,(txt[:40],b,L)
    for b,t,d,n in ns:
        T=(b0+b)*s.g+t; acc=12 if t%4==0 else 0
        for ins,o,vv in layers: s.add(ins,T,d*(.95 if d>2 else .85),n+12*o,min(127,int((vel-10+acc)*vv)),'l')
        if play:
            s.lead.append((T,d,n))
            for o in (-12,-24): s.add('gtr',T,min(d,3)*.9,n+o,112 if t%4==0 else 100,'l')
def pad(s,b0,chs,ins,c,v,parts=3,stem='b'):
    for i,c0 in enumerate(chs):
        for k,pc in enumerate(ch(c0)[1][:parts]): s.add(ins,(b0+i)*s.g,s.g*1.02,near(pc,c+k*4),v,stem)
def low(s,b0,chs,ins,c,v,pat):   # pat: string per bar in 16ths: x hit, o fifth, ^ octave
    for i,c0 in enumerate(chs):
        r=near(ch(c0)[0],c)
        for t,q in enumerate(pat):
            if q in 'xXo^': s.add(ins,(b0+i)*s.g+t,1.7 if ins!='bass' else 3,r+{'o':7,'^':12}.get(q,0),v+(14 if q=='X' else 0)+int(rng.integers(-5,5)))
def arp(s,b0,chs,ins,c,v,order,step=2,stem='b'):
    for i,c0 in enumerate(chs):
        t=sorted(near(x,c+4) for x in ch(c0)[1]); t=t+[t[0]+12]
        for k in range(0,s.g,step): s.add(ins,(b0+i)*s.g+k,step*.9,t[order[(k//step)%len(order)]],v+(10 if k%4==0 else 0)+int(rng.integers(-6,6)),stem)
def drums(s,b0,n,pats):  # {inst/key:pat}
    for b in range(n):
        for (ins,key,v),pt in pats.items():
            for t,q in enumerate(pt[(b*s.g)%len(pt):][:s.g]):
                if q in 'xXo': s.add(ins,(b0+b)*s.g+t,2,key,min(127,v+{'X':18,'x':0,'o':-22}[q]+int(rng.integers(-5,5))))
def chugs(s,b,chs,pat,v=100,c=40):
    for i,c0 in enumerate(chs):
        r=near(ch(c0)[0],c)
        for t,q in enumerate(pat[:s.g]):
            if q in 'xX':
                for o in (0,7): s.add('gtr',(b+i)*s.g+t,1.0 if q=='x' else 1.7,r+o,v+(12 if q=='X' else -8))
                s.add('sbass',(b+i)*s.g+t,1.3,r-12,v)
def kit(s,b,n,k,sn,h,crash=True):
    P={K:k,SN:sn,HH:h}
    if crash: P[CR]='X'+'.'*(s.g*4-1)
    drums(s,b,n,P)
def knell(s,bar,t=0): s.knell.append(bar*s.g+t)
def toll(s,bar,t,n,v=110): s.add('bells',bar*s.g+t,16,n,v); s.add('bells',bar*s.g+t,16,n-12,v-15)
TA=('taiko',48,96);TL=('taiko',40,112);TI=lambda n,v=100:('timp',n,v)
K=('drum',36,112);SN=('drum',38,100);TM=('drum',41,100);TH=('drum',45,96);CR=('drum',49,96);RD=('drum',51,70);HH=('drum',42,62);CH=('drum',52,90)

# ------------------------------------------------ I. THE DROWNED NAVE
def nave():
    s=Song(116,4); b=0
    A=['Dm','Bb','Gm','A']*2; B=['Dm','C','Bb','A','Gm','Dm','A','Dm']; C=['Dm','Bb','F','C','Gm','Dm','E','A']
    mA="D5:2 D5:2 F5:4 E5:2 D5:2 A4:4|Bb4:2 Bb4:2 D5:4 F5:4 D5:4|G4:2 A4:2 Bb4:4 D5:2 C5:2 Bb4:4|A4:4 C#5:4 E5:8|D5:2 D5:2 F5:4 A5:4 F5:4|G5:2 F5:2 D5:4 Bb4:4 D5:4|G5:4 F5:2 E5:2 D5:4 Bb4:4|C#5:4 E5:4 A4:8"
    s.sec.append(('intro',0)); pad(s,0,['Dm','Dm'],'choir',62,64); pad(s,0,['Dm']*2,'strings',50,60)
    for k in (0,1): toll(s,k,0,62)
    b=2; pad(s,b,['Dm','Gm','Bb','A'],'choir',62,72); pad(s,b,['Dm','Gm','Bb','A'],'trem',57,58); low(s,b,['Dm','Gm','Bb','A'],'bass',36,84,'x.......x.......'); drums(s,b,4,{TL:'X.......x...x...'})
    lead(s,b,"D5:8 A4:8|Bb4:8 G4:8|D5:4 F5:4 D5:8|C#5:4 E5:4 A5:8",[('bells',0,.8),('harpsi',0,.9),('celesta',1,.6)],92)
    b=6; s.sec.append(('a',b)); arp(s,b,A,'strings',50,74,[0,2,1,2]); low(s,b,A,'cello',40,92,'X.x.x.x.X.x.x.x.'); low(s,b,A,'bass',36,96,'X.....x.X.....x.'); drums(s,b,8,{TL:'X.....x...x.....',TA:'....x.......x.xx'}); pad(s,b+4,A[4:],'choir',62,66)
    lead(s,b,mA,[('harpsi',0,1),('harpsi',-1,.75),('violin',0,.75)],108); toll(s,b,0,62)
    b=14; s.sec.append(('b',b)); pad(s,b,B,'choir',60,88); pad(s,b,B,'organ',50,62); low(s,b,B,'bass',36,100,'X.......x...x...'); arp(s,b,B,'harpsi',62,58,[0,1,2,3]); drums(s,b,8,{TL:'X.........x.....',TA:'........X.....x.',CH:'x...............'+'.'*48}); 
    lead(s,b,"D5:6 E5:2 F5:4 A5:4|G5:6 E5:2 C5:8|F5:6 D5:2 Bb4:4 D5:4|E5:4 C#5:4 A4:8|Bb4:4 D5:4 G5:6 F5:2|A5:4 F5:4 D5:8|C#5:3 E5:3 A5:2 G5:4 E5:4|D5:8 D5:4 A4:4",[('violin',0,1),('horn',-1,.9),('choir',0,.85)],110); knell(s,b); toll(s,b,0,62)
    b=22; s.sec.append(('break',b)); D=['Dm','Bb','Gm','A']; pad(s,b,D,'oohs',62,70); pad(s,b,D,'trem',50,62); low(s,b,D,'bass',36,76,'x...............'); drums(s,b,4,{TI(38,70):'x.......x.......'}); drums(s,b+3,1,{SN:'....o.o.xoxoXxXx',TI(45,96):'x.x.x.x.xxxxxxxx'})
    lead(s,b,"D5:8 A5:8|Bb5:8 A5:8|G5:4 F5:4 E5:8|A4:4 B4:4 C#5:4 E5:4",[('violin',0,1),('celesta',1,.8),('bells',0,.6)],98); knell(s,b); toll(s,b,0,62)
    b=26; s.sec.append(('c',b)); pad(s,b,C,'choir',62,100); pad(s,b,C,'organ',50,86); pad(s,b,C,'brass',50,82); low(s,b,C,'cello',40,104,'X.xxX.xxX.xxX.xx'); low(s,b,C,'bass',36,110,'X.x.X.x.X.x.X.x.'); drums(s,b,8,{TL:'X..x..x.X..x..x.',TA:'....X.......X.xx',K:'X.......X.......',SN:'....x.......x...',CR:'X...............'+'.'*48})
    lead(s,b,"D5:2 A4:2 D5:2 F5:2 A5:4 F5:2 D5:2|Bb4:2 D5:2 F5:2 D5:2 Bb5:4 F5:4|A5:2 F5:2 C5:2 F5:2 A5:4 C6:4|G5:2 E5:2 C5:2 E5:2 G5:4 E5:4|Bb5:2 G5:2 D5:2 G5:2 Bb5:4 A5:2 G5:2|A5:2 F5:2 D5:2 F5:2 A5:4 D5:4|G#5:2 E5:2 B4:2 E5:2 G#5:4 B5:4|A5:1 G5:1 F5:1 E5:1 D5:2 C#5:2 E5:8",[('organ',0,.95),('violin',0,.9),('harpsi',0,.8)],116); knell(s,b); toll(s,b,0,62)
    b=34; s.sec.append(('a2',b)); pad(s,b,A,'choir',62,100); pad(s,b,A,'organ',50,80); arp(s,b,A,'strings',62,84,[0,2,1,3]); low(s,b,A,'cello',40,104,'X.xxX.xxX.xxX.xx'); low(s,b,A,'bass',36,110,'X.x.X.x.X.x.X.x.'); drums(s,b,8,{TL:'X..x..x.X.x...x.',TA:'....X.......X.xx',K:'X.......X.......',SN:'....x.......x...',CR:'X...............'+'.'*48})
    lead(s,b,mA,[('organ',0,.9),('violin',1,.75),('brass',0,.85),('harpsi',0,.8)],118); knell(s,b); toll(s,b,0,62)
    b=42; s.sec.append(('end',b)); pad(s,b,['Dm','Dm'],'organ',50,104); pad(s,b,['Dm','Dm'],'choir',62,104); low(s,b,['Dm'],'bass',36,115,'X...............'); drums(s,b,1,{TL:'X...............',CR:'X...............',TI(38,120):'X...............'}); knell(s,b); toll(s,b,0,62,120); toll(s,b+1,0,50,90)
    for b,cs,pt in ((6,A,'X.......X.x.x...'),(14,B,'X...x...X...x.x.'),(26,C,'X.xxX.xxX.xxX.xx'),(34,A,'X.xxX.xxX.xxXxxx')): chugs(s,b,cs,pt,88 if b<20 else 104)
    kit(s,2,4,'X.......X.......','................','x...x...x...x...',False); kit(s,6,8,'X.....x.X.x.....','....X.......X...','x.x.x.x.x.x.x.x.'); kit(s,14,8,'X.....x.X.x...x.','....X.......X...','x.x.x.x.x.x.x.x.'); kit(s,26,16,'X.x...x.X.x...x.','....X.......X..o','x.x.x.x.x.x.x.x.')
    s.bars=45; return s
# ------------------------------------------------ II. OSSUARY WALTZ
def waltz():
    s=Song(172,3); A=['Gm','Gm','Cm','Cm','D','D','Gm','Gm','Gm','G7','Cm','Ab','D','D','Gm','Gm']; B=['Eb','Bb','F','Gm','Eb','Bb','D','D','Cm','Gm','Ab','Eb','Cm','D','Gm','Gm']; C=['Gm','Gm','Eb','Eb','C#dim','C#dim','D','D']*2
    mA="G5:4 Bb5:4 D6:4|D6:4 C#6:2 D6:2 Bb5:4|C6:4 Eb6:4 C6:4|G5:12|F#5:4 A5:4 C6:4|C6:4 B5:2 C6:2 A5:4|Bb5:4 A5:4 G5:4|D5:12|G5:4 Bb5:4 D6:4|F6:4 E6:2 F6:2 D6:4|Eb6:4 D6:4 C6:4|Ab5:8 C6:4|D6:4 C6:4 A5:4|F#5:2 G5:2 A5:2 C6:2 Bb5:2 A5:2|G5:4 D5:4 G5:4|G5:12"
    mC="G5:2 F#5:2 G5:2 A5:2 Bb5:4|A5:2 G5:2 Bb5:4 D6:4|Eb6:2 D6:2 Eb6:2 F6:2 G6:4|F6:2 Eb6:2 D6:4 Bb5:4|C#6:4 E6:4 G6:4|E6:4 C#6:4 Bb5:4|A5:2 Bb5:2 A5:2 G5:2 F#5:4|D5:12"
    def oom(b,ch_,v,ins='pizz'):
        for i,c0 in enumerate(ch_):
            r,t=ch(c0); s.add('bass',(b+i)*12,4,near(r,38),v+14); s.add(ins,(b+i)*12,3,near(r,45),v+8)
            for q in (4,8):
                for k,pc in enumerate(t[:3]): s.add(ins,(b+i)*12+q,2.4,near(pc,58+k*4),v-8)
    s.sec.append(('intro',0)); oom(0,['Gm']*8,70); pad(s,4,['Gm','Cm','D','D'],'trem',58,56); drums(s,0,8,{('drum',37,66):'....x...x...'}); toll(s,0,0,67,100); toll(s,4,0,67,100)
    lead(s,4,"G5:12|Eb5:12|D5:4 F#5:4 A5:4|D6:12",[('mbox',0,1),('xylo',0,.8)],92)
    b=8; s.sec.append(('a',b)); oom(b,A,86); pad(s,b+8,A[8:],'oohs',62,66); drums(s,b,16,{('drum',37,78):'....x...x...',TL:'X...........'}); lead(s,b,mA,[('xylo',0,1),('pizz',0,1),('mbox',0,.8)],110); knell(s,b); toll(s,b,0,67)
    b=24; s.sec.append(('b',b)); oom(b,B,82,'harpsi'); pad(s,b,B,'strings',55,72); pad(s,b,B,'choir',62,70); drums(s,b,16,{TL:'X.......x...',RD:'....x...x...'})
    lead(s,b,"G5:8 Bb5:4|F5:8 D5:4|A5:8 C6:4|Bb5:6 A5:2 G5:4|G5:8 Eb6:4|D6:8 Bb5:4|A5:4 Bb5:4 C6:4|D6:12|Eb6:8 C6:4|D6:8 Bb5:4|C6:8 Ab5:4|Bb5:8 G5:4|C6:4 Bb5:4 Ab5:4|A5:4 C6:4 F#5:4|G5:4 Bb5:4 A5:4|G5:12",[('violin',0,1.05),('cello',-1,.8),('celesta',0,.6)],112); knell(s,b); toll(s,b,0,63)
    b=40; s.sec.append(('break',b)); X=['Gm','Gm','Eb','Eb','Cm','Cm','D','D']; pad(s,b,X,'choir',60,74); pad(s,b,X,'trem',50,60); drums(s,b,8,{TI(43,80):'x...........'}); drums(s,b+6,2,{SN:'o.o.o.xoxoxoXxXxXxXxXxXx',TI(38,100):'x.x.x.x.x.x.xxxxxxxxxxxx'})
    lead(s,b,"G5:8 D5:4|G5:12|Bb5:8 G5:4|Eb5:12|C5:4 Eb5:4 G5:4|C6:12|D6:4 A5:4 F#5:4|D5:4 F#5:4 A5:4",[('mbox',0,1.1),('bells',0,.7),('celesta',0,.8)],100); knell(s,b); toll(s,b,0,67)
    b=48; s.sec.append(('c',b)); oom(b,C,100,'strings'); low(s,b,C,'cello',43,108,'X.xxX.xxX.xx'); pad(s,b,C,'brass',50,92); pad(s,b,C,'choir',62,98); pad(s,b,C,'organ',50,76); drums(s,b,16,{TL:'X.....x...x.',TA:'....X...X.xx',K:'X...........',SN:'....x...x...',CR:'X...........'+'.'*84})
    lead(s,b,mC+'|'+mC.replace("D5:12","D6:12"),[('xylo',0,1),('violin',0,.95),('brass',-1,.85),('harpsi',0,.8)],118); knell(s,b); knell(s,b+8); toll(s,b,0,67); toll(s,b+8,0,67)
    b=64; s.sec.append(('a2',b)); oom(b,A,104,'strings'); pad(s,b,A,'choir',62,100); pad(s,b,A,'organ',50,80); low(s,b,A,'cello',43,104,'X...x.x.x.x.'); drums(s,b,16,{TL:'X.....x...x.',TA:'....X...X.xx',K:'X...........',SN:'....x...x...',CR:'X...........'+'.'*84})
    lead(s,b,mA,[('xylo',0,1),('violin',0,1),('organ',0,.8),('mbox',1,.6)],120); knell(s,b); toll(s,b,0,67)
    b=80; s.sec.append(('end',b)); pad(s,b,['Gm']*3,'organ',50,104); pad(s,b,['Gm']*3,'choir',62,104); drums(s,b,1,{TL:'X...........',CR:'X...........',TI(43,120):'X...........'}); low(s,b,['Gm'],'bass',38,115,'X...........'); knell(s,b); toll(s,b,0,67,120)
    for b,cs in ((8,A),(24,B),(48,C),(64,A)): chugs(s,b,cs,'X...x.x.x.x.' if b<40 else 'X.xxX.xxX.xx',84 if b<40 else 102,43)
    for b in (8,24,48,64): kit(s,b,16,'X.........x.','....x...X...','x.x.x.x.x.x.')
    s.bars=85; return s
# ------------------------------------------------ III. BLACK VESPERS
def vespers():
    s=Song(146,4); A=['Em','Em','F','Em','Em','Em','C','B']; B=['Em','C','G','D','Am','Em','F#','B']; C=['Em','Em','F','F','Em','Em','F#','B']; D=['Am','Em','B','Em','Am','Em','C','B']
    ch1='X.xxX.xxX.x.XxXx'; ch2='XxxxX.x.XxxxX.x.'
    def chug(b,chs,pat,v=104):
        for i,c0 in enumerate(chs):
            r=near(ch(c0)[0],40)
            for t,q in enumerate(pat):
                if q in 'xX':
                    for o in (0,7): s.add('gtr',(b+i)*16+t,1.0 if q=='x' else 1.6,r+o,v+(12 if q=='X' else -8))
                    s.add('sbass',(b+i)*16+t,1.3,r-12,v)
    beat={K:'X..xX.x.X..xX.x.',SN:'....X.......X...',HH:'x.x.x.x.x.x.x.x.',TL:'X.......X.....x.',CR:'X...............'+'.'*48}
    dbl={K:'XxxxXxxxXxxxXxxx',SN:'....X.......X..o',RD:'x...x...x...x...',TL:'X.......X.......',CR:'X...............'+'.'*48}
    mA="E5:2 B4:2 E5:2 G5:2 F#5:2 G5:2 E5:4|B5:4 A5:2 G5:2 F#5:4 D#5:4|F5:2 C5:2 F5:2 A5:2 G5:2 A5:2 F5:4|E5:4 B4:4 E5:8|E5:2 B4:2 E5:2 G5:2 B5:2 A5:2 G5:4|B5:4 E6:4 D6:2 B5:2 G5:4|C6:2 B5:2 A5:2 G5:2 E5:4 G5:4|F#5:4 D#5:4 B4:8"
    s.sec.append(('intro',0)); X=['Em','Em','C','B']; pad(s,0,X,'organ',52,92); pad(s,0,X,'choir',60,80); low(s,0,X,'bass',40,90,'X.......X.......'); drums(s,2,2,{TL:'X...X...X.X.XxXx',SN:'................oooooooxxxxxXXXX'})
    lead(s,1,"E5:8 B5:8|C6:4 B5:4 G5:8|F#5:4 A5:4 B5:8",[('organ',0,1),('violin',0,.7)],108); toll(s,0,0,64); toll(s,2,0,64)
    b=4; s.sec.append(('a',b)); chug(b,A,ch1); drums(s,b,8,beat); pad(s,b,A,'strings',55,72); lead(s,b,mA,[('organ',0,.95),('violin',0,1),('harpsi',0,.9)],116); knell(s,b); toll(s,b,0,64)
    b=12; s.sec.append(('a1',b)); chug(b,A,ch2); drums(s,b,8,beat); pad(s,b,A,'choir',62,92); lead(s,b,mA,[('organ',0,.9),('violin',1,.8),('brass',0,.85)],118); knell(s,b); toll(s,b,0,64)
    b=20; s.sec.append(('b',b)); chug(b,B,'X.......X...x...',98); pad(s,b,B,'choir',62,106); pad(s,b,B,'organ',52,82); drums(s,b,8,{K:'X.........x.....',SN:'........X.......',TL:'X.......X.......',CR:'X...............',TA:'............x.xx'})
    lead(s,b,"B5:6 A5:2 G5:8|E5:6 G5:2 C6:8|B5:6 D6:2 G5:8|A5:4 F#5:4 D5:8|C6:6 B5:2 A5:4 C6:4|B5:4 G5:4 E5:8|A#5:4 C#6:4 F#5:8|D#5:4 F#5:4 B5:8",[('choir',0,1),('violin',0,1.05),('horn',-1,.9)],118); knell(s,b); toll(s,b,0,64)
    b=28; s.sec.append(('c',b)); chug(b,C,ch2); drums(s,b,8,dbl); pad(s,b,C,'trem',62,84)
    lead(s,b,"E5:1 F#5:1 G5:2 B5:2 G5:2 E5:4 B5:4|E6:4 D6:2 B5:2 G5:4 E5:4|F5:1 G5:1 A5:2 C6:2 A5:2 F5:4 C6:4|F6:4 E6:2 C6:2 A5:4 F5:4|G5:1 A5:1 B5:2 E6:2 B5:2 G5:4 E5:4|B5:2 G5:2 E5:2 G5:2 B5:4 E6:4|C#6:2 A#5:2 F#5:2 A#5:2 C#6:4 E6:4|D#6:2 B5:2 F#5:2 B5:2 D#6:8",[('violin',0,1.05),('organ',0,.9),('harpsi',0,1)],118); knell(s,b); toll(s,b,0,64)
    b=36; s.sec.append(('break',b)); X=['Em','C','Am','B']; pad(s,b,X,'choir',62,84); pad(s,b,X,'oohs',55,80); low(s,b,X,'bass',40,80,'x...............'); drums(s,b,4,{TI(40,84):'x.......x...x...'}); drums(s,b+3,1,{SN:'o.o.xoxoxxxxXXXX',TL:'X...X...X.X.XXXX'})
    lead(s,b,"E5:8 G5:8|E6:8 D6:4 C6:4|C6:4 B5:4 A5:8|B4:4 D#5:4 F#5:4 A5:4",[('bells',0,.9),('celesta',1,.9),('violin',0,.8)],104); knell(s,b); toll(s,b,0,64)
    b=40; s.sec.append(('d',b)); chug(b,D,ch2,110); drums(s,b,8,dbl); pad(s,b,D,'choir',62,112); pad(s,b,D,'organ',52,92); pad(s,b,D,'brass',52,88)
    lead(s,b,"C6:2 A5:2 E5:2 A5:2 C6:2 B5:2 A5:4|B5:2 G5:2 E5:2 G5:2 B5:2 A5:2 G5:4|A5:2 F#5:2 D#5:2 F#5:2 A5:4 B5:4|G5:2 F#5:2 E5:4 B5:8|E6:2 C6:2 A5:2 C6:2 E6:2 D6:2 C6:4|D6:2 B5:2 G5:2 B5:2 E6:4 D6:4|C6:1 B5:1 A5:1 G5:1 C6:2 E6:2 D6:2 C6:2 G5:4|B5:1 A5:1 G5:1 F#5:1 B5:2 D#6:2 F#6:8",[('organ',0,1),('violin',0,1.05),('brass',-1,.9),('harpsi',0,1)],121); knell(s,b); toll(s,b,0,64)
    b=48; s.sec.append(('a2',b)); chug(b,A,ch2,112); drums(s,b,8,dbl); pad(s,b,A,'choir',62,112); pad(s,b,A,'organ',52,90); lead(s,b,mA,[('organ',0,1),('violin',1,.9),('brass',0,.95),('choir',0,.9)],122); knell(s,b); toll(s,b,0,64)
    b=56; s.sec.append(('fin',b)); X=['C','D','Em','Em']; chug(b,X[:2],'X..X..X.X..X..X.',112); pad(s,b,X,'choir',62,116); pad(s,b,X,'organ',52,106); pad(s,b,X,'brass',52,96); drums(s,b,2,{K:'X..X..X.X..X..X.',SN:'....X.......XxXx',CR:'X...............',TL:'X..X..X.X..X..X.'}); drums(s,b+2,1,{TL:'X...............',CR:'X...............',TI(40,122):'X...............'})
    lead(s,b,"E6:3 D6:3 C6:2 G5:4 C6:4|F#6:3 E6:3 D6:2 A5:4 D6:4",[('organ',0,1),('violin',0,1.05),('brass',0,.95)],122); knell(s,b); knell(s,b+2); toll(s,b,0,64); toll(s,b+2,0,64,120); chug(b+2,['Em'],'X...............',116)
    s.bars=60; return s

# ------------------------------------------------ render
def midi(evs,prog,s,fn,human):
    m=mido.MidiFile(ticks_per_beat=480); tr=mido.MidiTrack(); m.tracks.append(tr); tr.append(mido.MetaMessage('set_tempo',tempo=mido.bpm2tempo(s.bpm))); chn=9 if prog is None else 0
    if prog is not None: tr.append(mido.Message('program_change',channel=0,program=prog))
    q=[]
    for t,d,n,v in evs:
        j=int(rng.normal(0,human)); a=max(0,int(t*120)+j); q.append((a,1,n,v)); q.append((a+max(30,int(d*120)),0,n,0))
    q.sort(); last=0
    for a,on,n,v in q: tr.append(mido.Message('note_on' if on else 'note_off',channel=chn,note=int(n),velocity=int(max(1,min(127,v))),time=a-last)); last=a
    m.save(fn)
def bq(x,f,t,o=2): return sosfilt(butter(o,f,t,fs=SR,output='sos'),x,axis=0)
def verb(sec=3.4,damp=3200):  # cathedral: early stone slaps, then a dark diffuse tail
    n=int(sec*SR); t=np.arange(n)/SR; r=rng.standard_normal((n,2))*np.exp(-t*6.9/sec)[:,None]; r=bq(r,damp,'low',1)+.35*bq(r,900,'low',1); r[:int(.018*SR)]=0
    for d,g in ((.019,.8),(.031,.6),(.047,.5),(.071,.35)): r[int(d*SR),0]+=g*3; r[int(d*SR*1.07),1]+=g*3
    r=bq(r,140,'high',1); return r/np.sqrt((r**2).sum(0))
IR=verb()
# gain, pan, reverb send
MX=dict(organ=(.62,0,.40),choir=(1.15,0,.55),oohs=(1.0,0,.6),strings=(.8,-.25,.35),trem=(.8,.25,.4),pizz=(1.3,.2,.3),cello=(1.0,.15,.22),bass=(1.1,0,.10),violin=(.75,-.15,.38),harpsi=(.72,.22,.25),bells=(1.15,0,.6),xylo=(.9,-.1,.3),timp=(1.2,0,.35),taiko=(1.15,0,.25),gtr=(.40,0,.10),sbass=(.62,0,.02),brass=(.62,.1,.35),horn=(.9,.2,.4),celesta=(1.0,.3,.5),mbox=(1.2,.1,.45),drum=(1.0,0,.16))
import glob
def wavf(f):
    x=np.frombuffer(subprocess.run(['ffmpeg','-loglevel','error','-i',f,'-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True).stdout,'<f4').reshape(-1,2).astype(float); a=np.argmax(np.abs(x).max(1)>.05); return x[a:]
SFX={os.path.basename(f)[:-4]:wavf(f) for f in glob.glob('../g_v1/audio/*.mp3') if not re.search('_[bl]\\.',f)}
SCH=['blood','pyre','storm']; GRD=['bell','titan','void','wyrm','swords']
def struck(name,s,c,L):
    y=np.zeros((L,2)); T=lambda n:np.arange(n)/SR
    def put(x,t,g,cut=None):
        i=int(t*SR); x=x if cut is None else x[:int(cut*SR)]*np.minimum(1,np.linspace(6,0,int(min(cut*SR,len(x)))))[:,None][:len(x)]; n=min(len(x),L-i); y[i:i+n]+=x[:n]*g
    n=int(.34*SR); t=T(n); boom=np.tanh(np.sin(2*np.pi*np.cumsum(52+120*np.exp(-t*34))/SR)*2.2)*np.exp(-t*11); snap=bq(rng.standard_normal(n),[1400,7000],'band')*np.exp(-t*42); body=bq(rng.standard_normal(n),[180,900],'band')*np.exp(-t*20)
    hitA=np.stack([boom*.8+snap*.55+body*.6]*2,1); hitB=np.stack([boom*.5+snap*.42+body*.35]*2,1); gi=0
    for t0,l,d,a in c:
        sec=[k for k,(_,b) in enumerate(s.sec) if b*s.g*s.q<=t0+.01][-1]; sc=SCH[(sec+OFF[name])%3]
        if l==2: put(hitA,t0,1.0); put(SFX[ORDER[name][gi%len(ORDER[name])]],t0,.62); gi+=1
        else: put(hitA if a else hitB,t0,.85 if a else .7); put(SFX[sc+('3' if a else '1' if gi%2 else '2')],t0,.34 if a else .24,.9 if a else .42)
        if d: put(SFX['pyre2'],t0+d,.35,.8)
    return y
OFF=dict(nave=0,waltz=1,vespers=2); ORDER=dict(nave=['bell','titan','void','swords','wyrm'],waltz=['titan','swords','void','bell','wyrm','titan','bell','void'],vespers=['swords','wyrm','bell','titan','void','swords','wyrm','bell','void'])
def render(name,s,charts):
    L=int((s.bars*s.g*s.q+3)*SR); st={'b':np.zeros((L,2)),'l':np.zeros((L,2))}; wet={'b':np.zeros((L,2)),'l':np.zeros((L,2))}
    for (ins,stem),ev in s.ev.items():
        fn=f'/tmp/{name}_{ins}_{stem}'; midi(ev,None if ins=='drum' else PRG[ins],s,fn+'.mid',2 if stem=='l' or ins in('gtr','drum','sbass') else 5)
        subprocess.run(['fluidsynth','-ni','-R','0','-C','0','-g','0.5','-r',str(SR),'-F',fn+'.wav',SF,fn+'.mid'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True)
        x=np.frombuffer(open(fn+'.wav','rb').read()[44:],'<i2').reshape(-1,2)[:L].astype(float)/32768
        if ins=='gtr': # double-tracked, driven, cabinet
            y=np.tanh(bq(x.mean(1),120,'high')*14); y=bq(bq(y,4200,'low',4),90,'high'); d=int(.017*SR); x=np.stack([y,np.concatenate([np.zeros(d),y[:-d]])],1)*.35
        if ins=='taiko': x=x+.9*np.tanh(bq(x,110,'low')*4)*.4
        if ins=='sbass': x=np.tanh(bq(x,900,'low')*4)*.3
        if ins in('strings','cello','brass','choir','organ','violin','horn'): x=bq(x,70 if ins!='organ' else 38,'high',1)
        g,pn,sd=MX[ins]; x=x*g*np.array([1-max(0,pn),1+min(0,pn)]); y=np.zeros((L,2)); y[:len(x)]=x; st[stem]+=y; wet[stem]+=y*sd
    T=np.arange(L)/SR
    for k in s.knell:  # each great spell: sub drop, inharmonic bronze bell, air rushing in beforehand
        t0=k*s.q; i=int(t0*SR); n=min(L-i,int(3.2*SR)); t=np.arange(n)/SR
        f=30+44*np.exp(-t*9); y=np.tanh(np.sin(2*np.pi*np.cumsum(f)/SR)*1.8)*np.exp(-t*1.7)*.42
        b=sum(a*np.sin(2*np.pi*98*r*t+r)*np.exp(-t*dc) for r,a,dc in ((.5,.9,.7),(1,1,.9),(1.183,.7,1.2),(1.506,.5,1.5),(2,.8,1.8),(2.514,.4,2.6),(2.662,.3,3),(3.011,.3,3.6),(4.166,.25,5)))*.055
        st['b'][i:i+n]+=(y+b)[:,None]; wet['b'][i:i+n]+=(b*1.2)[:,None]
        r0=max(0,int((t0-s.g*s.q*.5)*SR)); m=i-r0
        if m>1000:
            u=np.linspace(0,1,m); z=rng.standard_normal((m,2)); z=bq(z,[500,5200],'band',1)*(u**3)[:,None]*.09; st['b'][r0:i]+=z; wet['b'][r0:i]+=z*.5
    # unison riff under the lead: the same tune, two octaves of guitar, so every hit is in key
    out={}
    for k in 'bl': w=np.stack([fftconvolve(wet[k][:,c],IR[:,c])[:L] for c in (0,1)],1); out[k]=st[k]+w*.95
    for k in out:   # master EQ: tame the sub, give phones body, bite and air; harmonics stand in for lost bass
        x=out[k]; lo=bq(x,85,'low'); h=bq(np.tanh(lo*5)*.5,[110,420],'band',1); out[k]=bq(x,78,'high',2)+.55*h+.35*bq(x,[250,900],'band',1)+.75*bq(x,1800,'high',1)+.5*bq(x,5000,'high',1)
    out['l']*=.52/np.sqrt((out['l']**2).mean()/(out['b']**2).mean())   # the part you play sits clearly on top
    mix=out['b']+out['l']
    # glue: slow level riding shared by both stems, then a soft ceiling
    e=np.sqrt(bq((mix**2).mean(1),3,'low',1).clip(1e-9)); g=(np.maximum(e,.03)/.16)**-.38
    for k in out: out[k]*=g[:,None]
    pk=np.percentile(np.abs(out['b']+out['l']),99.9); G=.74/pk
    f=np.ones(L); fo=int(2.5*SR); f[-fo:]=np.linspace(1,0,fo)**1.5
    PRE=int(.6*SR); import wave
    def save(y,f_,br):
        z=np.concatenate([np.zeros((PRE,2)),y]); a=int(.1*SR); z[a:a+90]=np.sin(np.arange(90)*.5)[:,None]*.7
        w='/tmp/'+f_+'.wav'
        with wave.open(w,'wb') as h: h.setnchannels(2); h.setsampwidth(2); h.setframerate(SR); h.writeframes((np.clip(z,-1,1)*32767).astype('<i2').tobytes())
        subprocess.run(['ffmpeg','-y','-loglevel','error','-i',w,'-b:a',br,f'../g/audio/{f_}.mp3'],check=True)
    save(np.tanh(out['b']*G*.80)*.95*f[:,None],name+'_b','128k')
    for lv,(k,c) in enumerate(charts.items()): save(np.tanh((out['l']*G*.80+struck(name,s,c,L)*.62))*.95*f[:,None],f'{name}_h{lv}','112k')
    m=out['b']*G+out['l']*G; print(name,'sec',round(L/SR,1),'rms',round(float(np.sqrt((m**2).mean())),3),'lead/back',round(float(np.sqrt((out['l']**2).mean()/(out['b']**2).mean())),2)); return m
# ------------------------------------------------ charts
def chart(s):
    res={}; kn=set(s.knell); q=s.q
    for lv,(mind,grid,holds,pairs) in enumerate(((.46,4,8,0),(.25,2,8,.35),(.16,1,8,.6))):
        ns=[]; last=-9; side=0; lp=None; end=-9; same=0; i=0
        for T,d,n in sorted(s.lead):
            t=T*q
            if t<1.2 or T in kn or any(0<k-T and (k-T)*q<.45 for k in kn) or any(0<T-k and (T-k)*q<(.9,.62,.4)[lv] for k in kn): lp=n; continue
            if T%grid or t-last<mind-.004 or t<end+(.34,.24,.16)[lv]: continue
            want=side if lp is None or n==lp else (1 if n>lp else 0)      # the tune climbs: right hand; falls: left
            fast=t-last<.24
            if fast: want=1-side
            same=same+1 if want==side else 0
            if same>=(2 if lv<2 else 3): want=1-side; same=0
            side=want; lp=n; i+=1; dur=0
            if d>=holds: dur=round(min(d-2,12)*q,3)
            nx=[k for k in kn if k>T]
            if dur and nx: dur=round(min(dur,min(nx)*q-.55-t),3)
            if dur<.55: dur=0
            acc=1 if T%s.g==0 or (T%(s.g//2)==0 and s.beats==4 and lv) else 0
            ns.append([round(t,4),side,dur,acc]); last=t; end=t+dur if dur else -9
            if acc and not dur and T%s.g==0 and rng.random()<pairs: ns.append([round(t,4),1-side,0,1])
        for k in s.knell: ns.append([round(k*q,4),2,0,2])
        ns.sort(); res[['novice','adept','heretic'][lv]]=ns
    return res
os.makedirs('../g/audio',exist_ok=True); D={}
for nm,f in (('nave',nave),('waltz',waltz),('vespers',vespers)):
    if len(sys.argv)>1 and nm not in sys.argv[1:]: continue
    s=f(); c=chart(s); render(nm,s,c); D[nm]=dict(bpm=s.bpm,beats=s.beats,len=round(s.bars*s.g*s.q,3),sections=[[a,round(b*s.g*s.q,3)] for a,b in s.sec],charts=c); print({k:len(v) for k,v in c.items()},'nps',{k:round(len(v)/D[nm]['len'],2) for k,v in c.items()},'holds',{k:sum(1 for x in v if x[2]) for k,v in c.items()})
if len(D)==3: open('../g/charts.js','w').write('// Note charts, made together with the music. [seconds, side 0 left / 1 right (2 = great spell, either), hold seconds, accent]\nexport const SONGS = '+json.dumps(D,separators=(',',':')).replace('},"','},\n"')+';\n')
