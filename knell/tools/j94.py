# a bot plays whole runs through the real buttons
import sys
PACK=len(sys.argv)>2 and sys.argv[2]=='pack'
src=open('t1.py').read().split('N=[')[0].replace('knell/y/','knell/n_pub/' if PACK else 'knell/n/').replace('trial.html','knell.html' if PACK else 'game.html'); exec(src)
N=int(sys.argv[1]) if len(sys.argv)>1 else 1
async def m():
    async with async_playwright() as p:
        b,pg=await open_(p,390,844)
        r=await pg.evaluate("""async(N)=>{const out=[],errs=[];addEventListener('unhandledrejection',e=>errs.push('REJ '+(e.reason?.stack||e.reason).slice(0,500)));addEventListener('error',e=>errs.push('ERR '+e.message));const D=GAME.D,$=q=>document.querySelector(q),st=async n=>{for(let i=0;i<n;i++){GAME.step(1/30,false);if(i%3==0)await new Promise(r=>setTimeout(r,0))}};GAME.step(1/60,false);const rnd=a=>a[Math.random()*a.length|0];const used={},seen={};let clip=0;
        const teams=[[0,2,3],[1,3,4],[2,4,5],[0,1,5]];
        for(let n=0;n<N;n++){GAME.g.own=[0,1,2,3,4,5];GAME.g.up={hp:3,relic:1,reroll:1,heal:2};GAME.g.last=teams[n%4];GAME.camp();await st(3);$('#cGo').click();await st(3);let stuck=0,rounds=0,t0=GAME.grand.t;while(stuck<400){if(errs.length>3)break;const w=GAME.shown;if(GAME.mode==='fight'){if(GAME.busy){await st(4);stuck++;continue}stuck=0;const B=GAME.B;if(!B){await st(4);continue}B.us.forEach(u=>{if(u.hp>0)u.hp=Math.max(u.hp,u.max*.7|0)});const u=B.us.find(u=>u.hp>0&&!u.did);if(!u){await st(4);continue}GAME.pick(u.i);if(B.s.grief>=100){GAME.choose(9);const a=B.foes.filter(f=>f.hp>0);GAME.tapFoe(rnd(a).i);seen['end'+u.e]=1;await st(2);continue}const J=[3,2,1,0].filter(j=>D.ready(B,u,j));if(!J.length){$('#skip').click();await st(2);continue}const j=Math.random()<.5?J[J.length-1]:rnd(J),k=u.sk[j].k,d=D.SK[k];used[k]=(used[k]||0)+1;GAME.choose(j);await st(1);if(d.to==='foe')GAME.tapFoe(rnd(B.foes.filter(f=>f.hp>0)).i);else if(d.to==='ally')GAME.pick(rnd(B.us.filter(z=>z.hp>0)).i);else GAME.choose(j);await st(2);if(!GAME.busy)stuck+=20;continue}
          if(w==='map'){const c=[...document.querySelectorAll('.nd.can')];if(!c.length){out.push('no way on');break}const f=c.find(x=>x.className.includes('kel'))||rnd(c);const lab=f.getAttribute('aria-label');seen[lab]=(seen[lab]||0)+1;f.click();await st(1);$('#mG').click();await st(3);stuck=0;continue}
          if(w==='gift'){const c=[...document.querySelectorAll('#gL button')],m=c.find(x=>x.textContent.includes('New mix'));(m||rnd(c)).click();await st(3);stuck=0;continue}
          if(w==='place'){const c=[...document.querySelectorAll('#pL button:not(:disabled)')];if(!$('#pB').hidden&&(Math.random()<.5||!c.length||document.querySelector('.still')))$('#pB').click();else rnd(c).click();await st(3);stuck++;continue}
          if(w==='over'){out.push([$('#oT').textContent,$('#oD').textContent,$('#oE').textContent.slice(0,5)].join(' | ')+' fights time '+(GAME.grand.t-t0|0)+'s');break}await st(4);stuck++}
          if(stuck>=400)out.push('STUCK '+GAME.shown+GAME.mode+GAME.busy+' '+JSON.stringify(GAME.s?.st).slice(0,200));if(errs.length>3)break;}
        return {out,errs:errs.slice(0,4),used:Object.keys(used).length,seen}}""",N); print(r); await b.close()
asyncio.run(m())
