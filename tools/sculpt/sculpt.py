# Clay. Shapes are pressed into a block, the surface is cut out of it, and every vertex remembers what it is made of, which joint it hangs from and how deep in a crease it sits.
import numpy as np, math
from skimage import measure
from scipy.ndimage import map_coordinates, gaussian_filter
import fast_simplification as fs
A=np.array; sin,cos,pi=math.sin,math.cos,math.pi
def rot(rx=0,ry=0,rz=0):
    cx,sx,cy,sy,cz,sz=cos(rx),sin(rx),cos(ry),sin(ry),cos(rz),sin(rz)
    return A([[1,0,0],[0,cx,-sx],[0,sx,cx]])@A([[cy,0,sy],[0,1,0],[-sy,0,cy]])@A([[cz,-sz,0],[sz,cz,0],[0,0,1]])
_r=np.random.RandomState(4); LAT=_r.rand(32,32,32).astype(np.float32)
def noise(P,f): # P: (...,3)
    return map_coordinates(LAT,[(P[...,i]*f+7.3*i)%32 for i in range(3)],order=1,mode='wrap')
JN={'head':0,'arm':1,'body':2,'leg':3,'veil':4,'beast':5,'stick':6}
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def joints(n,P):
    x,y,z=P[...,0],P[...,1],P[...,2]; o=np.zeros(P.shape[:-1]+(4,),np.float32); sp=ss(1.15,1.75,y)
    if n==0: o[...,0]=1;o[...,2]=1
    elif n==1: o[...,1]=1;o[...,2]=1
    elif n==2: o[...,2]=sp;o[...,3]=-1
    elif n==3: o[...,2]=sp;o[...,3]=1-ss(.6,1.3,y)
    elif n==4: o[...,0]=ss(1.75,2.3,y);o[...,2]=sp;o[...,3]=-1
    elif n==5: o[...,2]=ss(-.7,.35,z);o[...,3]=-1
    return o
class Clay:
    def __init__(s,lo=(-1.7,-.05,-1.5),hi=(1.7,3.7,2.2),h=.030):
        s.lo=A(lo,float);s.h=h;s.n=tuple(int((b-a)/h)+1 for a,b in zip(lo,hi)); s.D=np.full(s.n,9.,np.float32); s.ax=[s.lo[i]+np.arange(s.n[i])*h for i in range(3)]; s.best=np.full(s.n,9.,np.float32); s.M=np.zeros(s.n,np.uint8); nj=7; s.J=np.full((nj,)+s.n,9.,np.float32); s.I=np.zeros(s.n,np.float32); s.ex=[]; s.j='body'; s.m=11; s.k=.08
    def _box(s,a,b,p):
        i0=[max(0,int((min(a[i],b[i])-p-s.lo[i])/s.h)) for i in range(3)]; i1=[min(s.n[i],int((max(a[i],b[i])+p-s.lo[i])/s.h)+2) for i in range(3)]; sl=tuple(slice(u,v) for u,v in zip(i0,i1))
        if any(u>=v for u,v in zip(i0,i1)): return None,None
        g=np.stack(np.meshgrid(*[s.ax[i][sl[i]] for i in range(3)],indexing='ij'),-1); return sl,g
    def _add(s,sl,d,k,m,j):
        k=s.k if k is None else k; m=s.m if m is None else m; j=s.j if j is None else j; D=s.D[sl]
        if k>0: h=np.maximum(k-np.abs(D-d),0)/k; s.D[sl]=np.minimum(D,d)-h*h*k*.25
        else: s.D[sl]=np.minimum(D,d)
        w=d<s.best[sl]; s.best[sl]=np.where(w,d,s.best[sl]); s.M[sl]=np.where(w,m,s.M[sl]); q=s.J[(JN[j],)+sl]; s.J[(JN[j],)+sl]=np.minimum(q,d)
    def _cut(s,sl,d,k,m):
        D=s.D[sl]; h=np.maximum(k-np.abs(-d-D),0)/max(k,1e-4); s.D[sl]=np.maximum(D,-d)+h*h*k*.25
        if m==3: s.I[sl]=np.maximum(s.I[sl],np.clip(1.15-np.maximum(d,0)/(s.h*1.5),0,1)); return
        if m is not None: s.M[sl]=np.where(d<s.h*.9,m,s.M[sl])
    def _cone(s,g,a,b,ra,rb):
        ba=b-a; L=max(1e-6,float(ba@ba)); t=np.clip(((g-a)@ba)/L,0,1); return np.linalg.norm(g-a-t[...,None]*ba,axis=-1)-(ra+(rb-ra)*t)
    # a chain of points: (x,y,z,r)
    def chain(s,P,k=None,m=None,j=None,mir=0,cut=0,flat=None):
        for sg in ((1,-1) if mir else (1,)):
            for p,q in zip(P[:-1],P[1:]):
                a,b=A(p[:3],float)*[sg,1,1],A(q[:3],float)*[sg,1,1]; ra,rb=p[3],q[3]; sl,g=s._box(a,b,max(ra,rb)+.16)
                if sl is None: continue
                if flat is not None: 
                    c=(a+b)/2; g=c+(g-c)*A(flat)
                d=s._cone(g,a,b,ra,rb); (s._cut(sl,d,cut,m) if cut else s._add(sl,d,k,m,j))
    def ell(s,c,r,R=None,k=None,m=None,j=None,mir=0,cut=0):
        for sg in ((1,-1) if mir else (1,)):
            C=A(c,float)*[sg,1,1]; r_=A(r,float); mr=r_.max(); sl,g=s._box(C,C,mr+.16)
            if sl is None: continue
            q=g-C
            if R is not None: Q=rot(R[0],R[1]*sg,R[2]*sg); q=q@Q
            k0=np.linalg.norm(q/r_,axis=-1); k1=np.linalg.norm(q/(r_*r_),axis=-1); d=k0*(k0-1)/np.maximum(k1,1e-5); d=np.where(k0<.02,-r_.min(),d).astype(np.float32); (s._cut(sl,d,cut,m) if cut else s._add(sl,d,k,m,j))
    def box(s,c,r,R=None,e=.03,k=None,m=None,j=None,mir=0,cut=0,taper=0):
        for sg in ((1,-1) if mir else (1,)):
            C=A(c,float)*[sg,1,1]; r_=A(r,float); sl,g=s._box(C,C,float(np.linalg.norm(r_))+.12)
            if sl is None: continue
            q=g-C
            if R is not None: Q=rot(R[0],R[1]*sg,R[2]*sg); q=q@Q
            q=q.copy()
            if taper: f=1/(1-taper*(q[...,1]/r_[1]*.5+.5)).clip(.2,3); q[...,0]*=f; q[...,2]*=f
            w=np.abs(q)-(r_-e); d=(np.linalg.norm(np.maximum(w,0),axis=-1)+np.minimum(w.max(-1),0)-e).astype(np.float32); (s._cut(sl,d,cut,m) if cut else s._add(sl,d,k,m,j))
    def rough(s,amp,f,where=None,ridged=0): # displace whatever is there
        idx=np.abs(s.D)<.16; P=np.stack([s.ax[i][q] for i,q in enumerate(np.nonzero(idx))],-1); n=noise(P,f)*.65+noise(P,f*2.3)*.35-.5
        if ridged: n=.25-np.abs(n)*1.2
        if where is not None: n=n*where(P)
        s.D[idx]+=n*amp
    def by_mat(s,m,amp,f,ridged=0):
        idx=(np.abs(s.D)<.14)&np.isin(s.M,m); P=np.stack([s.ax[i][q] for i,q in enumerate(np.nonzero(idx))],-1); n=noise(P,f)*.65+noise(P,f*2.3)*.35-.5
        if ridged: n=.25-np.abs(n)*1.2
        s.D[idx]+=n*amp
    # ---- things too thin or too sharp for clay ----
    def mesh(s,V,F,m,j,jf=None,N=None): s.ex.append((A(V,np.float32),A(F,np.int32),m,j,jf,N))
    def spike(s,a,b,r,m=7,j=None,mir=0,n=6,bend=None):
        for sg in ((1,-1) if mir else (1,)):
            a_,b_=A(a,float)*[sg,1,1],A(b,float)*[sg,1,1]; d=b_-a_; L=np.linalg.norm(d); d/=L; u=np.cross(d,[0,1,.13]); u/=np.linalg.norm(u); w=np.cross(d,u); V=[];F=[]; bd=A(bend or (0,0,0),float)*[sg,1,1]; R=4
            for i in range(R):
                t=i/R; c=a_+d*L*t+bd*math.sin(t*pi/2)**2; 
                for q in range(n): V.append(c+(u*cos(q/n*2*pi)+w*sin(q/n*2*pi))*r*(1-t)**.8)
            V.append(b_+bd)
            for i in range(R-1):
                for q in range(n): x,y=i*n+q,i*n+(q+1)%n; F+=[[x,y,x+n],[y,y+n,x+n]]
            F+=[[(R-1)*n+q,(R-1)*n+(q+1)%n,R*n] for q in range(n)]; s.mesh(V,F,s.m if m is None else m,j or s.j)
    def tube(s,P,m,j=None,mir=0,n=8,sub=5,cap=1):
        P=A(P,float)
        for sg in ((1,-1) if mir else (1,)):
            Q=P*[sg,1,1,1]; T=[]
            for i in range(len(Q)-1):
                p0,p1,p2,p3=Q[max(i-1,0)],Q[i],Q[i+1],Q[min(i+2,len(Q)-1)]
                for q in range(sub): t=q/sub; T.append(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t**3))
            T.append(Q[-1]); T=A(T); V=[];F=[]; u=None
            for i in range(len(T)):
                d=T[min(i+1,len(T)-1),:3]-T[max(i-1,0),:3]; d/=np.linalg.norm(d)+1e-9; u=np.cross(d,[.3,.1,1]) if u is None else u-d*(u@d); u/=np.linalg.norm(u)+1e-9; w=np.cross(d,u)
                for q in range(n): V.append(T[i,:3]+(u*cos(q/n*2*pi)+w*sin(q/n*2*pi))*max(T[i,3],.003))
            for i in range(len(T)-1):
                for q in range(n): x,y=i*n+q,i*n+(q+1)%n; F+=[[x,x+n,y],[y,x+n,y+n]]
            s.mesh(V,F,m,j or s.j)
    def sheet(s,f,nu,nv,m,j=None,close=0,jf=None): # f(u,v) -> xyz, arrays
        u,v=np.meshgrid(np.linspace(0,1,nu),np.linspace(0,1,nv),indexing='ij'); V=np.stack(f(u,v),-1).reshape(-1,3); F=[]
        for i in range(nu-1):
            for q in range(nv-1): x=i*nv+q; F+=[[x,x+nv,x+1],[x+1,x+nv,x+nv+1]]
        s.mesh(V,F,m,j or s.j,jf)
    def orb(s,c,r,m,j=None,mir=0,n=10,R=None):
        for sg in ((1,-1) if mir else (1,)):
            V=[];F=[]
            for i in range(n//2+1):
                for q in range(n): a,b=i/(n//2)*pi,q/n*2*pi; p=A([sin(a)*cos(b)*r[0],cos(a)*r[1],sin(a)*sin(b)*r[2]]); p=p if R is None else rot(R[0],R[1]*sg,R[2]*sg)@p; V.append(p+A(c,float)*[sg,1,1])
            for i in range(n//2):
                for q in range(n): x,y=i*n+q,i*n+(q+1)%n; F+=[[x,y,x+n],[y,y+n,x+n]]
            s.mesh(V,F,m,j or s.j)
    def finish(s,tris=12000):
        D=gaussian_filter(s.D,.45); G=np.stack(np.gradient(D,s.h),0); smp=lambda F,P:map_coordinates(F,((P-s.lo)/s.h).T,order=1,mode='nearest')
        V,F,_,_=measure.marching_cubes(D,0.); V=V*s.h+s.lo; F=F[:,::-1]
        # keep what matters: drop crumbs
        import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components as cc
        n=len(V); g=sp.coo_matrix((np.ones(len(F)*2),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),(n,n)); _,l=cc(g,False); c=np.bincount(l); keep=c[l[F[:,0]]]>60; F=F[keep]
        if len(F)>tris: V,F=fs.simplify(V.astype(np.float32),F.astype(np.int32),target_count=tris,agg=3)
        used=np.unique(F); mp=np.full(len(V),-1); mp[used]=np.arange(len(used)); V=V[used]; F=mp[F]
        N=np.stack([smp(G[i],V) for i in range(3)],-1); N/=np.linalg.norm(N,axis=-1,keepdims=True)+1e-9
        def mat(V,N): I=np.clip(np.round((V-N*s.h*.5-s.lo)/s.h).astype(int),0,A(s.n)-1); return s.M[I[:,0],I[:,1],I[:,2]].astype(int)
        # finer triangles along every seam between two materials, so the edge runs clean
        for _ in range(2):
            M=mat(V,N); q=M[F]; b=(q[:,0]!=q[:,1])|(q[:,1]!=q[:,2]); T=F[b]
            if not len(T): break
            e=np.sort(np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1); u,iv=np.unique(e,axis=0,return_inverse=True); iv=iv.reshape(-1); n0=len(V); V=np.concatenate([V,(V[u[:,0]]+V[u[:,1]])/2]); n1=N[u[:,0]]+N[u[:,1]]; N=np.concatenate([N,n1/(np.linalg.norm(n1,axis=-1,keepdims=True)+1e-9)]); k=len(T); x,y,z=n0+iv[:k],n0+iv[k:2*k],n0+iv[2*k:]; F=np.concatenate([F[~b],np.stack([T[:,0],x,z],1),np.stack([x,T[:,1],y],1),np.stack([z,y,T[:,2]],1),np.stack([x,y,z],1)])
        M=mat(V,N)
        W=np.stack([smp(s.J[i],V) for i in range(7)],-1); W=np.exp(-(W-W.min(-1,keepdims=True))/.022); W[W<.02]=0; W/=W.sum(-1,keepdims=True); JJ=sum(W[:,i:i+1]*joints(i,V) for i in range(7)); 
        ls=W[:,3]; JJ[:,3]=np.where(ls>.5,np.maximum(JJ[:,3],0),np.where(ls>.02,np.maximum(JJ[:,3],0),-1))
        out=[(V,F,M,JJ,N)]
        for v,f,m,j,jf,nn in s.ex:
            n=np.zeros_like(v); t=v[f]; c=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); [np.add.at(n,f[:,i],c) for i in range(3)]; n/=np.linalg.norm(n,axis=-1,keepdims=True)+1e-9; out.append((v,f,np.full(len(v),m),joints(JN[j],v) if jf is None else jf(v),n))
        V=np.concatenate([o[0] for o in out]); N=np.concatenate([o[4] for o in out]); M=np.concatenate([o[2] for o in out]); JJ=np.concatenate([o[3] for o in out]); F=[];b=0
        for o in out: F.append(o[1]+b); b+=len(o[0])
        F=np.concatenate(F); ao=np.ones(len(V))
        for h,w in ((.05,.55),(.11,.5),(.22,.42),(.42,.36)): ao-=w*np.clip(1-np.maximum(smp(D,V+N*h),0)/h,0,1)*.55
        ao=np.clip(ao,0,1); n0=len(out[0][0]); ink=smp(gaussian_filter(s.I,.6),out[0][0]); ao[:n0]*=1-np.clip(ink*1.05,0,1)*.97; return dict(V=V.astype(np.float32),F=F.astype(np.uint32),M=M.astype(np.uint8),J=JJ.astype(np.float32),N=N.astype(np.float32),ao=ao.astype(np.float32))
