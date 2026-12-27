import re,concurrent.futures,pathlib,hashlib,urllib.request,urllib.parse,sys,time,json
root=pathlib.Path('/tmp/cityqa')
allowed=re.compile(r'^/assets/[A-Za-z0-9_.@-]+\.(?:js|css|woff2?|ttf|png|webp|svg|jpg|jpeg|avif)$')
seed=set()
for p in [root/'dash.html',root/'glide.html']:
 seed.update(x for x in re.findall(r'(?:src|href)="(/assets/[^"]+)"',p.read_text()) if allowed.fullmatch(x))
seen=set(); results={}; problems={}
def fetch(path):
 for attempt in range(2):
  try:
   with urllib.request.urlopen(urllib.request.Request('https://squishy.city'+path,headers={'User-Agent':'Mozilla/5.0','Cache-Control':'no-cache'}),timeout=20) as r:
    assert r.url=='https://squishy.city'+path
    d=r.read(10_000_001);assert len(d)<=10_000_000
    if path.endswith('.js'):assert b'<html' not in d[:100]
    p=root/path.lstrip('/');p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(d)
    refs=set()
    if path.endswith('.js'):
     for x in re.findall(r'(?:\bfrom\s*|\bimport\s*)["\'](\./[^"\']+)["\']',d.decode()):
      y=urllib.parse.urljoin(path,x)
      if allowed.fullmatch(y):refs.add(y)
    if path.endswith('.css'):
     for x in re.findall(r'url\(["\']?([^)"\']+)["\']?\)',d.decode()):
      y=urllib.parse.urljoin(path,x)
      if allowed.fullmatch(y):refs.add(y)
    return path,len(d),hashlib.sha256(d).hexdigest(),refs,None
  except Exception as e:err=str(e)
 return path,0,None,set(),err
for depth in range(15):
 pending=seed-seen
 if not pending:break
 assert len(pending|seen)<=180,(depth,len(pending|seen))
 print('depth',depth,'pending',len(pending),flush=True)
 with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
  for path,size,digest,refs,err in ex.map(fetch,sorted(pending)):
   seen.add(path)
   if err:problems[path]=err
   else:results[path]=[size,digest];seed.update(refs)
 print('total',len(results),sum(x[0] for x in results.values()),'problems',problems,flush=True)
(root/'manifest.json').write_text(json.dumps({'assets':results,'errors':problems},indent=2))
print('DONE',len(results),problems)
