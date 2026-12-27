src=open('t1.py').read().split('N=[')[0].replace('knell/y/','knell/n/').replace('trial.html','game.html'); exec(src)
import base64,json
async def m():
    async with async_playwright() as p:
        b,pg=await open_(p,390,844)
        r=await pg.evaluate("""async()=>{const {THREE,U}=await import('./ink.js');const {rigJS}=await import('./rig.js');const G=GAME,R=G.renderer,g=G.grand,D=G.D,Z=320,out={},t=new THREE.WebGLRenderTarget(Z,Z,{samples:4}),px=new Uint8Array(Z*Z*4),cv=document.createElement('canvas');cv.width=cv.height=Z;const x=cv.getContext('2d'),I=x.createImageData(Z,Z);U.uFd.value=0;
        const mk=()=>{const sc=new THREE.Scene(),kl=new THREE.DirectionalLight('#fff0d8',9),rl=new THREE.DirectionalLight('#bcd4ff',5);kl.position.set(-3,4,6);rl.position.set(4,3,-3);sc.add(kl,rl,new THREE.HemisphereLight('#c8d6e0','#9a9478',5.5));sc.fog=new THREE.FogExp2(0,.0001);return sc};
        const shot=(sc,c2,n)=>{R.setClearColor(0,0);R.setRenderTarget(t);R.clear();R.render(sc,c2);R.readRenderTargetPixels(t,0,0,Z,Z,px);R.setRenderTarget(null);R.setClearColor(0,1);for(let r=0;r<Z;r++)I.data.set(px.subarray((Z-1-r)*Z*4,(Z-r)*Z*4),r*Z*4);x.putImageData(I,0,0);out[n]=cv.toDataURL('image/png')};
        const c2=new THREE.PerspectiveCamera(20,1,.1,80);
        G.hall.crew.forEach((p,i)=>{const sc=mk(),q=p.g,par=q.parent;q.visible=true;q.position.set(0,0,0);q.rotation.set(0,Math.PI-.35,0);p.arms.forEach(a=>a.rotation.set(.12,0,a.s*.12));sc.add(q);q.updateMatrixWorld(true);const y=[1.98,2.02,2.08,1.84,2.06,1.80][i],X=.03;c2.fov=[10.5,11.5,12.5,11.5,12.5,11.5][i];c2.position.set(0,y+.05,7);c2.lookAt(X,y-.02,.1);c2.updateProjectionMatrix();c2.updateMatrixWorld();shot(sc,c2,'h'+i);par.add(q)});
        const L={};for(const f of Object.values(D.FOE))L[f.b+(f.v||0)]??={b:f.b,v:f.v||0,s:1};const names=Object.keys(L);
        for(const n of names){const sc=mk();g.muster([L[n],{b:'ghoul',v:0,s:.7}]);g.take(1);const a=g.foes[0];a.rig.set('none',9);for(let i=0;i<30;i++)a.rig.update(1/60,a.m,a.pos.set(0,0,0));a.m.visible=true;const par=a.m.parent;sc.add(a.m);a.m.rotation.set(0,-.22,0);a.m.position.set(0,0,0);a.m.updateMatrixWorld(true);const h=rigJS(0,2.42,.9,[1,0,1,0],a.Q);const kk=n.replace(/\\d/,''),w={wendigo:2.1,treant:2.0,werewolf:1.55,wolf:1.45,bat:1.75,gargoyle:1.55,knight:1.7,skeleton:1.35,fiend:1.35,countess:1.25,vampire:1.2,ghoul:1.05,wraith:1.15,plague:1.75,drowner:1.4}[kk]||1.25,up={wendigo:.45,treant:.35,werewolf:.12,wolf:.05,bat:.0,knight:.15,skeleton:.25,fiend:.22,countess:.42,vampire:.42,plague:.15,gargoyle:.15}[kk]||0;c2.fov=Math.atan(w/18)*2*57.3;c2.position.set(-1,h.y+up+.6,h.z+18);c2.lookAt(h.x,h.y+up,h.z);c2.updateProjectionMatrix();c2.updateMatrixWorld();shot(sc,c2,'m_'+n);par.add(a.m)}
        return {out,names}}"""); 
        import os; os.makedirs('/tmp/cut',exist_ok=True); json.dump(r['names'],open('/tmp/cut/names.json','w'))
        for k,v in r['out'].items(): open(f'/tmp/cut/{k}.png','wb').write(base64.b64decode(v.split(',')[1]))
        await b.close()
asyncio.run(m())
