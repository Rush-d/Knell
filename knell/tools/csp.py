import asyncio,sys
from playwright.async_api import async_playwright
CSP="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: https://cdnjs.cloudflare.com; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; worker-src blob:"
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for nods in (0,1):
            c=await b.new_context(viewport={'width':390,'height':844},has_touch=True,reduced_motion='reduce'); g=await c.new_page(); g.on('pageerror',lambda e:print('ERR',str(e)[:300])); g.on('console',lambda e:print('CON',e.text[:250]) if e.type=='error' else None)
            if nods: await g.add_init_script("delete window.DecompressionStream")
            h=open(sys.argv[1],'rb').read()
            async def r(q): await q.fulfill(status=200,headers={'content-type':'text/html; charset=utf-8','content-security-policy':CSP},body=h)
            await g.route('http://k.test/**',r); await g.goto('http://k.test/')
            try: await g.wait_for_function("window.GAME&&document.body.classList.contains('ready')",timeout=60000); await g.evaluate("GAME.manual=true"); await g.wait_for_timeout(1500); await g.locator('#tGo').tap(); await g.locator('#cGo').tap(); await g.locator('.nd.can').first.tap(); await g.locator('#mG').tap(); print('READY no-gunzip' if nods else 'READY',await g.evaluate("GAME.mode+' sounds '+Object.keys(GAME.fx.audio.b).length"))
            except Exception as e: print('STUCK',str(e)[:80])
            await c.close()
        await b.close()
asyncio.run(m())
