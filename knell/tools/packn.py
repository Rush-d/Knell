import base64,re,subprocess,json,os,shutil
V='/home/claude/knell/n/'; O='/home/claude/knell/n_pub/'; os.makedirs(O,exist_ok=True); T='/home/claude/knell/build/node_modules'
js=subprocess.run(['/tmp/esb/node_modules/.bin/esbuild',V+'play.js','--bundle','--minify','--format=esm','--target=es2022','--legal-comments=none','--charset=utf8'],capture_output=True,text=True,env={**os.environ,'NODE_PATH':T}); print(js.stderr[:800]); j=js.stdout.replace('</script','<\\/script')
b=lambda f:base64.b64encode(open(V+f,'rb').read()).decode()
h=open(V+'game.html').read(); h=re.sub(r'<script type="importmap">.*?</script>\n?','',h,flags=re.S)
for f,m in (('cu.woff2','font/woff2'),('b600.woff2','font/woff2'),('b800.woff2','font/woff2')): h=h.replace(f'url({f})',f'url(data:{m};base64,{b(f)})')
# the icon picture is used three times; keep one copy
pass
V2=''
for n in 'g_sp g_mx g_el g_rl g_pl g_ic g_he g_mo g_hp g_gr g_go g_pa'.split(): h=h.replace(f'url({n}.webp)',f'var(--{n})'); V2+=f'--{n}:url(data:image/webp;base64,'+b(n+'.webp')+');'
h=h.replace(':root{',':root{'+V2,1); assert '.webp)' not in h
A={f'audio/{n}.mp3':b(f'audio/{n}.mp3') for n in 'bell blood1 blood2 blood3 die fall hurt miss open pyre1 pyre2 pyre3 rise storm1 storm2 storm3 swords tick titan void wyrm nave_1 nave_2 nave_boss vespers_1 vespers_2 vespers_boss'.split()}
c=open(V+'CREDITS.txt').read().replace('--','- -')
h=h.replace('<html lang="en">','<!--\n'+c+'\n-->\n<html lang="en">',1).replace('<script type="module" src="play.js"></script>','<script>window.IMAGES='+json.dumps({'tex':'data:image/webp;base64,'+b('tex.webp'),'hgt':'data:image/webp;base64,'+b('hgt.webp'),'card':'data:image/webp;base64,'+b('card.webp')})+';window.AUDIO='+json.dumps(A)+';window.BEASTS='+json.dumps(b('beasts.bin'))+'</script><script type="module">'+j+'</script>')
open(O+'knell.html','w').write(h); print(len(h)//1024,'KB', 'src=' in h[-200:], len(re.findall(r'https?://cdn',h)))
