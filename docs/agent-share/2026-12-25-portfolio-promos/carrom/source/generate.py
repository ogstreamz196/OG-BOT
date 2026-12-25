from pathlib import Path
import base64, math, random, html, subprocess, os, json
from PIL import Image
ROOT=Path(__file__).resolve().parent.parent
SRC=ROOT/'source'
def embed(p):
 return 'data:image/png;base64,'+base64.b64encode((SRC/p).read_bytes()).decode()
icon=embed('icon-512.png')
def txt(x,y,s,size=48,fill='#f4f7ff',weight=700,font='Inter',anchor='start',spacing=0):
 return f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-family="{font}" font-size="{size}" font-weight="{weight}" fill="{fill}" letter-spacing="{spacing}">{html.escape(s)}</text>'
def rect(x,y,w,h,r=0,fill='#10183e',stroke='none',sw=1):
 return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'
def circ(x,y,r,f,st='none',sw=1):return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{f}" stroke="{st}" stroke-width="{sw}"/>'
def line(x1,y1,x2,y2,c,sw=2,op=1):return f'<path d="M{x1} {y1} L{x2} {y2}" fill="none" stroke="{c}" stroke-width="{sw}" opacity="{op}" stroke-linecap="round"/>'
DEFS='''<defs>
<linearGradient id="bg" x2="1" y2="1"><stop stop-color="#0a1025"/><stop offset=".55" stop-color="#0a1230"/><stop offset="1" stop-color="#173b9c"/></linearGradient>
<radialGradient id="light"><stop stop-color="#416eff" stop-opacity=".48"/><stop offset="1" stop-color="#416eff" stop-opacity="0"/></radialGradient>
<radialGradient id="redglow"><stop stop-color="#ab1637" stop-opacity=".38"/><stop offset="1" stop-color="#ab1637" stop-opacity="0"/></radialGradient>
<linearGradient id="wood" x2="1" y2="1"><stop stop-color="#dea35a"/><stop offset=".3" stop-color="#e6b16b"/><stop offset="1" stop-color="#c0813a"/></linearGradient>
<linearGradient id="rail" x2="1" y2="1"><stop stop-color="#5a2414"/><stop offset=".5" stop-color="#2e0f07"/><stop offset=".85" stop-color="#6b2d17"/><stop offset="1" stop-color="#250d07"/></linearGradient>
<linearGradient id="brass" x2=".8" y2="1"><stop stop-color="#fff0b5"/><stop offset=".45" stop-color="#bf8527"/><stop offset=".75" stop-color="#f7da85"/><stop offset="1" stop-color="#87551b"/></linearGradient>
<radialGradient id="pocket" cx=".4" cy=".35"><stop stop-color="#050302"/><stop offset=".75" stop-color="#140a05"/><stop offset="1" stop-color="#3d2010"/></radialGradient>
<radialGradient id="ivory" cx=".3" cy=".25"><stop stop-color="#ffffff"/><stop offset="1" stop-color="#f1e6cf"/></radialGradient>
<radialGradient id="black" cx=".3" cy=".25"><stop stop-color="#59483c"/><stop offset=".5" stop-color="#2c201a"/><stop offset="1" stop-color="#050302"/></radialGradient>
<radialGradient id="queen" cx=".3" cy=".25"><stop stop-color="#ff6b83"/><stop offset="1" stop-color="#a3122c"/></radialGradient>
<radialGradient id="striker" cx=".3" cy=".25"><stop stop-color="#9ed7ff"/><stop offset="1" stop-color="#1546a8"/></radialGradient>
<linearGradient id="silver" x2="0" y2="1"><stop stop-color="#ffffff"/><stop offset=".55" stop-color="#dfe6f2"/><stop offset="1" stop-color="#9aa6bd"/></linearGradient>
<linearGradient id="cta" x2="1" y2="0"><stop stop-color="#436aff"/><stop offset="1" stop-color="#1a49c5"/></linearGradient>
<clipPath id="woodclip"><rect x="60" y="60" width="780" height="780" rx="8"/></clipPath>
<clipPath id="iconclip"><rect x="0" y="0" width="512" height="512" rx="80"/></clipPath>
</defs>'''
def board(x,y,size,shot=False):
 # Dimensions and default colours from repo boardArt.ts and game/config.ts. Illustration, not screenshot.
 o=f'<g transform="translate({x} {y}) scale({size/900})">'
 o+=rect(-10,16,920,910,40,'#01040c')+rect(0,0,900,900,33,'url(#rail)','#a05c2c',4)+rect(19,19,862,862,24,'none','#a56435',3)
 o+=rect(60,60,780,780,8,'url(#wood)','#2b1308',5)
 rng=random.Random(72)
 o+='<g clip-path="url(#woodclip)">'
 for i in range(110):
  yy=rng.randint(52,850);dy=rng.randint(-7,7);a=rng.randint(12,35)/100
  o+=f'<path d="M55 {yy} Q{rng.randint(140,400)} {yy+dy} 550 {yy} T845 {yy+dy}" fill="none" stroke="#4e2a0c" opacity="{a/2}" stroke-width="{rng.choice([.5,.9,1.4])}"/>'
 o+='</g>'
 # authentic four corner pockets, brass-lipped caps
 for px,py in [(106,106),(794,106),(106,794),(794,794)]:
  o+=circ(px,py,39,'url(#brass)','#6d411b',2)+circ(px,py,34,'url(#pocket)','#2c160b',2)
 for xx,yy in [(12,12),(848,12),(12,848),(848,848)]:
  o+=rect(xx,yy,40,40,8,'url(#brass)','#5b350b',2)
 # baseline x285..615, y170/730; repeated on sides
 for rot in [0,90,180,270]:
  o+=f'<g transform="rotate({rot} 450 450)">'
  o+=line(285,170,615,170,'#5f2818',3)+line(285,208,615,208,'#5f2818',3)
  for xx in [285,615]:
   o+=circ(xx,189,18,'none','#6b2d18',3)+circ(xx,189,10,'#a6222d','#6b2d18',1.5)
  o+=line(141,141,230,230,'#5f2818',4)+line(230,230,218,201,'#5f2818',3)+line(230,230,201,218,'#5f2818',3)
  o+='</g>'
 o+=circ(450,450,119,'none','#6b2d18',3)+circ(450,450,103,'none','#a94f2a',1.6)+circ(450,450,26,'none','#6b2d18',2)
 for rot in range(0,360,45):
  o+=f'<path d="M450 331 Q470 365 450 396 Q430 365 450 331" transform="rotate({rot} 450 450)" fill="#9d4c24" opacity=".28" stroke="#6b2d18" stroke-width="1.5"/>'
 def coin(cx,cy,typ,r=20):
  ring={'ivory':'#6b4925','black':'#cdb58a','queen':'#ffd778','striker':'#e1eeff'}[typ]
  return circ(cx+2,cy+4,r,'#4e270e','none')+circ(cx,cy,r,f'url(#{typ})','#3a2315',1.6)+circ(cx,cy,r*.72,'none',ring,1.5)+circ(cx,cy,r*.48,'none',ring,.9)+circ(cx-5,cy-6,r*.14,'#fff','none')
 # legal visual illustration: 9 each colour and the red queen, staggered loose spread
 coords=[(450,450,'queen'),(405,425,'ivory'),(446,402,'black'),(491,425,'ivory'),(492,475,'black'),(449,498,'ivory'),(403,475,'black'),
 (349,399,'black'),(418,350,'ivory'),(519,361,'black'),(555,418,'ivory'),(542,513,'black'),(468,557,'ivory'),(360,524,'black'),(330,463,'ivory'),
 (580,280,'black'),(285,320,'ivory'),(622,540,'black'),(281,598,'ivory')]
 for a,b,t in coords:o+=coin(a,b,t)
 o+=coin(450,730,'striker',26)
 if shot:
  o+=f'<path d="M450 697 L450 568" stroke="#f8f1dc" stroke-width="4" stroke-dasharray="10 13" opacity=".86"/><path d="M438 584 L450 566 L462 584" fill="none" stroke="#f8f1dc" stroke-width="4"/>'
 o+='</g>'
 return o
def logo(x,y,sz):
 return f'<g transform="translate({x},{y}) scale({sz/512})" clip-path="url(#iconclip)"><image href="{icon}" x="0" y="0" width="512" height="512"/></g>'
def frame(w,h):
 return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><title>O.G Carrom Board promotional artwork</title>{DEFS}'+rect(0,0,w,h,0,'url(#bg)')+f'<ellipse cx="{w*.8}" cy="{h*.5}" rx="{w*.7}" ry="{h*.7}" fill="url(#light)"/><ellipse cx="0" cy="0" rx="{w*.5}" ry="{h*.5}" fill="url(#redglow)"/>'+rect(24,24,w-48,h-48,31,'none','#708ac5',2)
def label(x,y,s,anchor='start'):return txt(x,y,s,16,'#a9bde6',600,'Inter',anchor,2)
def cta(x,y,w,h,s='PLAY FREE  →'):
 return rect(x,y,w,h,18,'url(#cta)','#90acff',1.5)+txt(x+w/2,y+h*.65,s,h*.35,'#fff',800,'Inter','middle',1)
def make(w,h,key,headline,sub,feature,stage=''):
 o=frame(w,h)
 if w>h:
  o+=logo(64,62,118)+txt(205,118,'O.G CARROM BOARD',44,'url(#silver)',900,'Inter')+label(205,150,'OFFICIAL GAME')
  for i,s in enumerate(headline):o+=txt(85,320+i*124,s,114,'url(#silver)' if i!=len(headline)-1 else '#99b8ff',900,'Inter')
  y=320+len(headline)*124
  for i,s in enumerate(sub):o+=txt(90,y+22+i*49,s,39,'#dce5fa',500)
  o+=cta(90,877,445,81)+txt(91,1000,'carrom.ogbot.co.uk',31,'#c4d4ff',600)
  o+=board(1040,102,792,True)+label(1436,931,'BOARD ILLUSTRATION · NOT A SCREENSHOT','middle')
  o+=txt(1436,994,feature,38,'#e8efff',700,'Inter','middle')
 elif h>w:
  o+=logo(65,61,132)+txt(225,115,'O.G CARROM BOARD',42,'url(#silver)',900,'Inter')+label(225,146,'OFFICIAL GAME')
  for i,s in enumerate(headline):o+=txt(w/2,322+i*109,s,min(104, int(1490/max(1,len(s)))),'url(#silver)' if i==0 else '#9db9ff',900,'Inter','middle')
  o+=board(124,523,832,True)+label(w/2,1398,'BOARD ILLUSTRATION · NOT A SCREENSHOT','middle')
  for i,s in enumerate(sub):o+=txt(w/2,1489+i*58,s,43,'#e1e9fc',600,'Inter','middle')
  o+=txt(w/2,1647,feature,34,'#c6d7ff',700,'Inter','middle')+cta(153,1698,774,95)+txt(w/2,1845,'carrom.ogbot.co.uk',37,'#d5e0ff',600,'Inter','middle')
 else:
  o+=logo(50,52,94)+txt(162,94,'O.G CARROM BOARD',38,'url(#silver)',900,'Inter')+label(162,122,'OFFICIAL GAME')
  for i,s in enumerate(headline):o+=txt(w/2,226+i*82,s,76,'url(#silver)' if i==0 else '#9db9ff',900,'Inter','middle')
  o+=board(282,352,516,True)+label(w/2,894,'BOARD ILLUSTRATION · NOT A SCREENSHOT','middle')
  o+=txt(w/2,936,sub[0],29,'#dce5fa',700,'Inter','middle')+txt(w/2,968,feature,25,'#b5ccff',600,'Inter','middle')
  o+=cta(61,988,365,54)+txt(468,1026,'carrom.ogbot.co.uk',27,'#d5e0ff',600)
 return o+'</svg>'
designs=[('carrom-wide',1920,1080,['STRIKE.','POCKET.','PLAY.'],['Master your aim.','Challenge friends or OG B0T.'],'1v1 · 2v2 · VS OG B0T'),('carrom-story',1080,1920,['YOUR SHOT.','YOUR TABLE.'],['Play online with friends.','Or sharpen your shots vs OG B0T.'],'1v1 · 2v2 · BROWSER PLAY'),('carrom-square',1080,1080,['THE BOARD','IS CALLING.'],['Take on friends or OG B0T.'],'PLAY CARROM IN YOUR BROWSER')]
for name,w,h,head,sub,feature in designs:
 (ROOT/(name+'.svg')).write_text(make(w,h,name,head,sub,feature))
# editable motion scenes, each independent SVG with actual original branding and illustrative board.
scenes=[('01-aim',['LINE IT UP.','MAKE IT COUNT.'],['Discover classic carrom.','Aim, strike and pocket.'],'FREE BROWSER PLAY'),('02-challenge',['CHALLENGE','YOUR FRIENDS.'],['Choose 1v1 or 2v2.','Meet at the board.'],'PLAY WITH FRIENDS'),('03-bot',['SHARPEN','YOUR GAME.'],['Take on OG B0T.','Find your next great shot.'],'PRACTICE VS OG B0T'),('04-end',['TAKE YOUR SHOT.','PLAY CARROM FREE.'],['Your next match starts here.','Open your browser and play.'],'O.G CARROM BOARD')]
for name,head,sub,feature in scenes:
 (SRC/(name+'.svg')).write_text(make(1080,1920,name,head,sub,feature))
def render(svg,out):
 env=dict(os.environ)
 subprocess.run(['inkscape',str(svg),'--export-type=png','--export-filename='+str(out)],check=True,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
for name,w,h,*_ in designs:
 p=SRC/(name+'.png');render(ROOT/(name+'.svg'),p)
 im=Image.open(p).convert('RGB');assert im.size==(w,h);im.save(ROOT/(name+'.jpg'),quality=94,subsampling=0,optimize=True)
for name,*_ in scenes:render(SRC/(name+'.svg'),SRC/(name+'.png'))
