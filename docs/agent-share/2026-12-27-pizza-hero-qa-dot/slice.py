from playwright.sync_api import sync_playwright
from pathlib import Path
import json, mimetypes
root=Path('/tmp/pizza-verify/games/pizza-hero')
out=Path('/tmp/pizza-verify/slice-shots');out.mkdir(exist_ok=True)
results=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'])
 for name,w,h in [('portrait',390,844),('landscape',844,390),('desktop',1440,900)]:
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

  box('#play');box('button.mode[data-mode="slice"]')
  press('button.mode[data-mode="slice"]');press('#play');adv(105)
  assert state()=='play'
  initial=p.evaluate('({mode:PH.s.mode,lives:PH.s.lives,need:PH.s.need,score:PH.s.score})');assert initial=={'mode':'slice','lives':3,'need':8,'score':0},initial
  swipe=None
  for attempt in range(120):
   adv(3)
   swipe=p.evaluate("""({w,h})=>{for(let it of PH.s.items){if(it.gone||!['pepperoni','tomato','olive','mushroom','pepper','basil','cheese'].includes(it.kind))continue;let [x,y]=PH.toScreen(it.x,it.y,1.1);if(x>55&&x<w-55&&y>Math.min(130,h*.35)&&y<h-90)return {x,y}}return null}""",{'w':w,'h':h})
   if swipe:break
  assert swipe
  x,y=swipe['x'],swipe['y']
  if name=='desktop':
   p.mouse.move(x-30,y);p.mouse.down();p.mouse.move(x+30,y,steps=6);p.mouse.up()
  else:
   cdp=ctx.new_cdp_session(p)
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x-30,'y':y,'id':0}]})
   for k in range(1,7):cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x-30+10*k,'y':y,'id':0}]})
   cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
  score=p.evaluate('PH.s.score');assert score>0,(name,score,swipe)
  adv(1);snap('actual-swipe'); print(name,'actual swipe scored',score,flush=True)
  # Let the real game clock run normally in 1/30s steps; don't set time or inject score.
  n=p.evaluate("""()=>{let n=0;while(!['ending','over'].includes(PH.s.state)&&n<2400){PH.step(1/30);n++}return n}""")
  p.evaluate('window.__freezePizza=false'); p.wait_for_function("PH.s.state==='over'", timeout=15000); p.evaluate('window.__freezePizza=true')
  assert state()=='over',(name,state(),n)
  p.locator('section[data-on="over"]').wait_for(state='visible')
  p.locator('section[data-on="over"]').evaluate("async el=>{await Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{})))}")
  adv(30); visible_score=p.locator('#final').inner_text();assert visible_score==str(p.evaluate('PH.s.score'))
  p.locator('#again').scroll_into_view_if_needed();box('#again');snap('natural-result')
  assert not errors,errors
  assert not bad,bad
  results.append({'profile':name,'actual_swipe_score':score,'natural_result_score':visible_score,'elapsed_simulation_steps_to_result':n,'page_errors':errors,'blocked_or_missing':bad})
  print(results[-1],flush=True);ctx.close()
 b.close()
(out/'results.json').write_text(json.dumps(results,indent=2))
