import asyncio,time
from playwright.async_api import async_playwright
R="window.GAME&&document.body.classList.contains('ready')"
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); c=await b.new_context(viewport={'width':390,'height':844},offline=True,has_touch=True,reduced_motion='reduce'); g=await c.new_page(); g.on('pageerror',lambda e:print('ERR',str(e)[:300]))
        U='file:///home/claude/knell/n_pub/knell.html'; await g.goto(U); await g.wait_for_function(R,timeout=60000); await g.evaluate("GAME.manual=true"); await g.wait_for_timeout(1500); print('sounds',await g.evaluate("Object.keys(GAME.fx.audio.b).length"))
        await g.locator('#tGo').tap(); await g.locator('#cGo').tap(); await g.locator('.nd.can').first.tap(); await g.locator('#mG').tap(); a=await g.evaluate("JSON.stringify([GAME.mode,GAME.s.row,GAME.s.col,GAME.s.team])")
        await g.reload(); await g.wait_for_function(R,timeout=60000); await g.evaluate("GAME.manual=true"); t=await g.locator('#tGo').text_content(); await g.locator('#tGo').tap(); print(a, t, await g.evaluate("JSON.stringify([GAME.mode,GAME.s.row,GAME.s.col,GAME.s.team])")); await b.close()
asyncio.run(m())
