from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlparse
import json,mimetypes,re,time
root=Path('/tmp/cityqa');out=root/'shots';out.mkdir(exist_ok=True)
results=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--mute-audio'])
 for game in ['dash','glide']:
  for profile,w,h in [('portrait',390,844),('landscape',844,390),('desktop',1440,900)]:
   missing=[];blocked=[];errors=[];mocktops=[]
   ctx=b.new_context(viewport={'width':w,'height':h},has_touch=profile!='desktop',service_workers='block')
   def route(r):
    u=urlparse(r.request.url);p=u.path
    if u.netloc!='city.test' or r.request.method!='GET':
     # Real read-only leaderboard request isolated to synthetic empty results; all other network blocked.
     if p.endswith('/rpc/squishy_tops') and r.request.method in ['POST','OPTIONS']:
      mocktops.append(r.request.method);r.fulfill(status=200,body='[]',content_type='application/json',headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'});return
     blocked.append({'host':u.netloc,'path':p,'method':r.request.method});r.abort();return
    if p in ('/dash','/glide'):
     html=re.sub(r'<script[^>]*src="[^"]*__l5e/[^"]+"[^>]*></script>','',(root/(p[1:]+'.html')).read_text())
     r.fulfill(body=html,content_type='text/html');return
    f=root/p.lstrip('/')
    if f.is_file() and f.resolve().is_relative_to(root) and re.search(r'\.(?:js|css|woff2?|ttf|png|webp|svg|jpg|jpeg|avif|ico|webmanifest)$',p) and not p.startswith('/__l5e'):
     r.fulfill(body=f.read_bytes(),content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream');return
    missing.append(p);r.fulfill(status=404,body='')
   ctx.route('**/*',route)
   ctx.add_init_script('''localStorage.setItem('squishys-save-v1',JSON.stringify({state:{birth:{year:2016,month:3},tour:3,socialMode:'off',socialChosen:true,settings:{musicVolume:0,sfxVolume:0,voice:false,emojiRooms:false}},version:1}));window.__drawn=[];window.__progress=0;const oval=CanvasRenderingContext2D.prototype.ellipse;CanvasRenderingContext2D.prototype.ellipse=function(x,y,rx,ry,...a){if(y===30.5&&rx===5.5&&ry===5.5){window.__progress=(x-165)/128;}return oval.call(this,x,y,rx,ry,...a)};const native=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t,x,y,...a){if(typeof t==='string'&&(/Combo|Rising|Hold to rise|\/\d+|COINS/.test(t))){window.__drawn.push({text:t,fill:String(this.fillStyle),x,y});if(window.__drawn.length>500)window.__drawn.shift();}return native.call(this,t,x,y,...a)};''')
   p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto('http://city.test/'+game,wait_until='domcontentloaded',timeout=30000)
   p.get_by_role('button',name='Play',exact=False).last.wait_for(state='visible',timeout=20000)
   def snap(label):p.screenshot(path=str(out/f'{game}-{profile}-{label}.png'),animations='disabled',timeout=30000)
   if profile=='portrait':
    p.get_by_role('dialog',name='Turn your device sideways').wait_for()
    snap('orientation-gate')
    # Simulate rotating the device as the product explicitly requests, not altering game state.
    p.set_viewport_size({'width':844,'height':390})
    p.get_by_role('dialog',name='Turn your device sideways').wait_for(state='detached',timeout=10000)
    w,h=844,390
   title='Squishy Dash' if game=='dash' else 'Squishy Glide'
   p.get_by_role('heading',name=title,exact=False).wait_for()
   snap('intro')
   play=p.get_by_role('button',name=re.compile('Play$'))
   assert play.count()==1,(game,profile,play.count())
   if profile=='desktop':play.click()
   else:play.tap()
   p.get_by_role('heading',name=title,exact=False).wait_for(state='detached',timeout=10000)
   p.wait_for_timeout(400)
   canvas=p.locator('canvas[aria-label="'+title+'"]')
   cb=canvas.bounding_box()
   assert cb and cb['width']>0 and cb['height']>0
   def check_box(loc):
    x=loc.bounding_box();assert x and x['x']>=-1 and x['y']>=-1 and x['x']+x['width']<=w+1 and x['y']+x['height']<=h+1 and min(x['width'],x['height'])>=44,(game,profile,x)
   home=p.get_by_role('button',name='Home',exact=True);check_box(home)
   if game=='dash':
    jump=p.get_by_role('button',name='Jump',exact=True);duck=p.get_by_role('button',name='Duck',exact=True);check_box(jump);check_box(duck)
    # Real play, actual key and touch/pointer actions, no gameplay-state writes.
    p.wait_for_function('window.__progress>=440/2460',timeout=10000)
    if profile=='desktop':p.keyboard.press('Space')
    else:jump.tap()
    p.wait_for_function("window.__drawn.some(x=>x.text.startsWith('Combo ×')&&x.fill==='#ffffff')",timeout=5000)
    snap('combo')
    if profile=='desktop':duck.click()
    else:duck.tap()
    p.wait_for_timeout(180);snap('play')
   else:
    # Real held input on canvas; on phones use CDP touch press, release, not a fabricated state.
    x=cb['x']+cb['width']*.55;y=cb['y']+cb['height']*.6
    if profile=='desktop':
     p.mouse.move(x,y);p.mouse.down()
    else:
     cdp=ctx.new_cdp_session(p);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':0}]})
    p.wait_for_timeout(550);snap('rising')
    if profile=='desktop':p.mouse.up()
    else:cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    p.wait_for_timeout(450);snap('gliding')
   home.click();dialog=p.get_by_role('dialog',name='Go home?');dialog.wait_for();p.wait_for_timeout(750)
   keep=dialog.get_by_role('button',name=re.compile('Keep playing'));check_box(keep);snap('pause')
   # Confirm actual Home prompt freeze: same exact canvas pixels while modal remains open.
   before=canvas.evaluate('el=>el.toDataURL()');p.wait_for_timeout(650);after=canvas.evaluate('el=>el.toDataURL()');assert before==after,(game,profile,'pause canvas changed')
   keep.click();dialog.wait_for(state='detached',timeout=10000);p.wait_for_timeout(300)
   assert p.locator('body').evaluate('el=>el.scrollWidth<=window.innerWidth+1')
   drawn=p.evaluate('window.__drawn');combo=[x for x in drawn if x['text'].startswith('Combo ×') and x['fill']=='#ffffff']
   rise=any('Rising' in x['text'] for x in drawn);release=any('Hold to rise' in x['text'] for x in drawn)
   print(game,profile, 'combo',combo[-2:], 'rise',rise,release,'error',errors,'missing',missing,'blocked',blocked,flush=True)
   if game=='glide':assert rise and release,(game,profile,drawn[-5:])
   assert not errors,errors
   results.append({'game':game,'profile':profile,'portrait_rotated_to_landscape':profile=='portrait','pause_canvas_frozen':True,'combo_white_text':bool(combo),'rise_and_release':rise and release,'missing':missing,'blocked':blocked,'mocked_leaderboard_reads':len(mocktops),'page_errors':errors})
   ctx.close()
 b.close()
(out/'results.json').write_text(json.dumps(results,indent=2))
