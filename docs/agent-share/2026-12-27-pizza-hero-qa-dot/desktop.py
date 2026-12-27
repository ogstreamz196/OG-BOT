from playwright.sync_api import sync_playwright
from pathlib import Path
import json, mimetypes
root=Path('/tmp/pizza-verify/games/pizza-hero')
out=Path('/tmp/pizza-verify/shots');out.mkdir(exist_ok=True)
results=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'])
 for name,w,h in [('desktop',1440,900)]:
  ctx=b.new_context(viewport={'width':w,'height':h},has_touch=name!='desktop',service_workers='block')
  bad=[]; errors=[]
  def route(r):
   from urllib.parse import urlparse
   u=urlparse(r.request.url)
   if u.netloc!='pizza.test' or r.request.method!='GET' or not u.path.startswith('/games/pizza-hero/'):
    bad.append('blocked '+u.path);r.abort();return
   path=root/u.path.removeprefix('/games/pizza-hero/')
   if path.is_file() and path.resolve().is_relative_to(root):
    r.fulfill(status=200,body=path.read_bytes(),content_type=mimetypes.guess_type(str(path))[0] or 'application/octet-stream')
   else: bad.append('missing '+u.path);r.fulfill(status=404,body='')
  ctx.route('**/*',route)
  ctx.add_init_script("localStorage.setItem('pizza-hero-sound','off'); let seed=11; Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296; const raf=window.requestAnimationFrame.bind(window); window.requestAnimationFrame=cb=>raf(t=>{if(!window.__freezePizza)cb(t)});")
  p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto('http://pizza.test/games/pizza-hero/index.html?debug',wait_until='domcontentloaded',timeout=30000)
  p.wait_for_function("window.PH && document.body.dataset.state==='menu'",timeout=60000)
  p.locator('#load').wait_for(state='detached',timeout=60000)
  assert p.locator('section[data-on="menu"] [data-sound]').get_attribute('aria-pressed')=='false'
  p.evaluate("window.__freezePizza=true; window.PH.render()")
  p.evaluate("document.fonts.ready")
  def box(sel):
   x=p.locator(sel).bounding_box()
   assert x and x['x']>=-1 and x['y']>=-1 and x['x']+x['width']<=w+1 and x['y']+x['height']<=h+1 and min(x['width'],x['height'])>=44, (name,sel,x)
  def snap(label):
   p.evaluate('window.PH.render()');p.screenshot(path=str(out/f'{name}-{label}.png'),animations='disabled',timeout=120000)
  def press(sel):
   if name=='desktop':p.locator(sel).click()
   else:p.locator(sel).tap()
  def adv(n):p.evaluate('(n)=>{for(let i=0;i<n;i++)window.PH.step(1/30)}',n)
  def state():return p.evaluate('window.PH.s.state')
  def catch(n):return p.evaluate("""n=>{let ph=window.PH;for(let i=0;i<5400;i++){let s=ph.s;if(s.state!=='play'||s.kinds.length>=n)break;let f=s.items.filter(f=>!f.gone&&f.kind!=='cutter').sort((a,b)=>a.y-b.y)[0];if(f)ph.set({tx:f.x});ph.step(1/30)}return {state:ph.s.state,need:ph.s.need,n:ph.s.kinds.length}}""",n)
  for sel in ['#play','button.mode[data-mode="classic"]','button.mode[data-mode="slice"]']:box(sel)
  snap('menu');press('button.mode[data-mode="classic"]');press('#play');adv(105); assert state()=='play'
  for sel in ['#pause','#left','#right']:box(sel)
  # Actual key input in the isolated game; no score/ingredient mutation.
  x=p.evaluate('PH.s.px');p.keyboard.down('ArrowLeft');adv(9);p.keyboard.up('ArrowLeft');assert p.evaluate('PH.s.px')<x-.03
  print(name,'classic controls okay',flush=True)
  press('#pause');assert state()=='paused';p.wait_for_timeout(700); print('paused hints',p.locator('[data-finger-hand]').count(),flush=True); snap('paused');press('#resume');adv(70);assert state()=='play'
  assert catch(7)=={'state':'play','need':8,'n':7};snap('seven-of-eight')
  assert catch(8)['state'] in ['toOven','bake']
  for k in range(90):
   if state()=='bake':break
   adv(1)
  assert state()=='bake'
  measures=p.evaluate("""()=>{const ph=PH, zone=ph.zone(),s=[];for(let i=0;i<195;i++){ph.step(1/30);s.push(ph.s.bakeT)}return {state:ph.s.state,min:Math.min(...s),max:Math.max(...s),positive:s.some((v,i)=>i>0&&v>s[i-1]+.001),negative:s.some((v,i)=>i>0&&v<s[i-1]-.001),zone}}""")
  assert measures['state']=='bake' and measures['positive'] and measures['negative'] and measures['min']<.03 and measures['max']>.97,measures
  p.evaluate("""()=>{let [a,b]=PH.zone();for(let i=0;i<300;i++){PH.step(1/30);if(Math.abs(PH.s.bakeT-(a+b)/2)<.012)break;}}""")
  assert p.locator('#take').evaluate("el=>el.classList.contains('now')")
  box('#take');snap('golden-oven');press('#take');assert state()=='serve';assert p.locator('#serve-stars .st.on').count()==3
  adv(30);snap('served');box('#next');press('#next');adv(60);assert state()=='play'
  need=p.evaluate('PH.s.need');assert 10<=need<=12
  assert not errors,errors
  assert not bad,bad
  results.append({'profile':name,'first_round_toppings':8,'second_round_toppings':need,'oven_reflected':True,'pause_resume':True,'page_errors':errors,'blocked_or_missing':bad})
  print(results[-1],flush=True);ctx.close()
 b.close()
(out/'results.json').write_text(json.dumps(results,indent=2))
