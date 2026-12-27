import urllib.request, re, pathlib, hashlib, json, urllib.parse
from html.parser import HTMLParser
from playwright.sync_api import sync_playwright
root=pathlib.Path('/tmp/privacy-qa');base='https://squishy.city'
def fetch(path):
 req=urllib.request.Request(base+path,headers={'Cache-Control':'no-cache','Pragma':'no-cache','User-Agent':'Mozilla/5.0'})
 with urllib.request.urlopen(req,timeout=25) as r: return r.read(),r.headers.get('Content-Type','application/octet-stream')
raw,typ=fetch('/privacy');html=raw.decode();print('live sha256',hashlib.sha256(raw).hexdigest(),'host analytics present',bool(re.search(r'/__l5e/events\.',html)), 'commit',re.findall(r'data-commit-sha="([0-9a-f]{7,40})"',html)[:1],flush=True)
# Never store/print the injected context token; remove every script from this no-JS test fixture.
clean=re.sub(r'<script\b[^>]*>.*?</script\s*>','',html,flags=re.I|re.S)
assert 'Website visitor statistics' in clean
assert re.search(r'id=["\']delete["\']',clean)
class Links(HTMLParser):
 def __init__(self):super().__init__();self.paths=[]
 def handle_starttag(self,tag,attrs):
  d=dict(attrs)
  if tag=='link' and d.get('rel')=='stylesheet': self.paths.append(d.get('href',''))
  if tag=='img':self.paths.append(d.get('src',''))
p=Links();p.feed(clean);assets={}
for path in sorted(set(p.paths)):
 u=urllib.parse.urljoin(base+'/privacy',path);q=urllib.parse.urlsplit(u)
 if q.netloc!='squishy.city' or not q.path.startswith(('/assets/','/icon','/favicon')):continue
 if not re.search(r'\.(?:css|png|webp|svg|ico|woff2)$',q.path):continue
 b,ct=fetch(q.path);assets[q.path]=(b,ct)
 # CSS static fonts/images only, not remote or media.
 if q.path.endswith('.css'):
  for rel in re.findall(r'url\(["\']?([^"\')]+)',b.decode(errors='replace')):
   v=urllib.parse.urlsplit(urllib.parse.urljoin(u,rel))
   if v.netloc=='squishy.city' and re.search(r'\.(?:png|webp|svg|woff2)$',v.path) and v.path not in assets:
    try:assets[v.path]=fetch(v.path)
    except Exception:pass
print('static paths',[(k,len(b)) for k,(b,ct) in assets.items()],flush=True)
report=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--host-resolver-rules=MAP * ~NOTFOUND'])
 for name,w,h in [('portrait',390,844),('landscape',844,390),('desktop',1440,900)]:
  ctx=b.new_context(viewport={'width':w,'height':h},java_script_enabled=False,service_workers='block',reduced_motion='reduce')
  failures=[];calls=[]
  def route(r):
   u=urllib.parse.urlsplit(r.request.url);calls.append(u.path)
   if u.netloc=='squishy.city' and u.path=='/privacy' and r.request.method=='GET':r.fulfill(status=200,content_type='text/html; charset=utf-8',body=clean)
   elif u.netloc=='squishy.city' and u.path in assets and r.request.method=='GET':
    data,ct=assets[u.path];r.fulfill(status=200,content_type=ct,body=data)
   else:
    failures.append(u.path);r.abort()
  ctx.route('**/*',route)
  ctx.route_web_socket('**/*',lambda ws: ws.close())
  page=ctx.new_page();page.goto(base+'/privacy#delete',wait_until='load');page.locator('#delete').wait_for()
  m=page.evaluate('''() => {const el=document.getElementById('delete'); const r=el.getBoundingClientRect();const h=el.querySelector('h1,h2,h3')||el;const hr=h.getBoundingClientRect();return {width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,anchorY:r.top,headingY:hr.top,headingHeight:hr.height,heading:h.innerText.slice(0,120),font:getComputedStyle(h).fontSize,hasStats:document.body.innerText.includes('Website visitor statistics'),bodyHeight:document.body.scrollHeight}}''')
  page.screenshot(path=str(root/'captures'/f'{name}-delete.png'),animations='disabled')
  assert m['scrollWidth']<=m['width']+1,m
  assert -2<=m['headingY']<h,m
  assert m['hasStats'],m
  assert not any('events.' in call for call in calls),calls
  page.goto(base+'/privacy',wait_until='load')
  page.screenshot(path=str(root/'captures'/f'{name}-top.png'),animations='disabled')
  stats=page.get_by_text('Website visitor statistics',exact=True)
  stats.scroll_into_view_if_needed()
  page.screenshot(path=str(root/'captures'/f'{name}-stats.png'),animations='disabled')
  report.append({'size':name,'viewport':[w,h],'metrics':m,'blocked_paths':failures,'request_count':len(calls)})
  ctx.close()
 b.close()
(root/'results.json').write_text(json.dumps({'live_html_sha256':hashlib.sha256(raw).hexdigest(),'published_commit':'7284c515b02ad9d833bd79a5e6f207eb47157d27','host_sdk_present':True,'assets':[{ 'path':k,'bytes':len(v[0]),'sha256':hashlib.sha256(v[0]).hexdigest()} for k,v in assets.items()],'tests':report},indent=2))
print(json.dumps(report,indent=2))
