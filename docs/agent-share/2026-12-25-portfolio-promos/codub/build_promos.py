#!/usr/bin/env python3
"""Editable CoDUB promotional layout builder. Uses unmodified existing artwork; silent motion."""
from pathlib import Path
from PIL import Image, ImageFont
from io import BytesIO
import base64, html, subprocess
ROOT=Path(__file__).resolve().parent
AS=ROOT/'assets'
MOTION=ROOT/'motion-source'
MOTION.mkdir(exist_ok=True)
INK='#14213D'; NAVY='#1F3560'; CREAM='#FBF7F0'; WHITE='#FFFDF9'; ORANGE='#F26B1D'; BURNT='#C2410C'; SOFT='#FCEEE3'; BLUE='#1E6FB8'; PALE='#E8F1FB'; MUTED='#5A6577'; LINE='#E6DCCB'; GOLD='#F7A35C'
FONT='/usr/share/fonts/truetype/artifacts/inter/Inter_'
def pngdata(path):
    im=Image.open(path); out=BytesIO(); im.save(out,format='PNG'); return 'data:image/png;base64,'+base64.b64encode(out.getvalue()).decode()
MASCOT=pngdata(AS/'codub-mascot.webp')
PRODUCT=pngdata(AS/'squishy-city-poster.webp')
def esc(s):return html.escape(s,quote=True)
def rect(x,y,w,h,fill,rx=0,stroke=None,sw=1):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"'+(f' stroke="{stroke}" stroke-width="{sw}"' if stroke else '')+'/>'
def circle(x,y,r,fill='none',stroke=None,sw=1,op=1):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" opacity="{op}"'+(f' stroke="{stroke}" stroke-width="{sw}"' if stroke else '')+'/>'
def line(x1,y1,x2,y2,c,w=3,op=1):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{c}" stroke-width="{w}" opacity="{op}" stroke-linecap="round"/>'
def txt(x,y,s,size=32,color=INK,bold=False,anchor='start',maxw=None):
    if maxw is not None:
        f=ImageFont.truetype(FONT+('700Bold.ttf' if bold else '400Regular.ttf'),size)
        assert f.getlength(s)<=maxw,(s,f.getlength(s),maxw,size)
    return f'<text x="{x}" y="{y}" font-family="Inter, Arial, sans-serif" font-size="{size}" font-weight="{700 if bold else 400}" fill="{color}" text-anchor="{anchor}">{esc(s)}</text>'
def lines(x,y,ss,size,lh,color=INK,bold=False,maxw=None,anchor='start'):
    return ''.join(txt(x,y+i*lh,t,size,color,bold,anchor,maxw) for i,t in enumerate(ss))
def image(data,x,y,w,h):
    return f'<image x="{x}" y="{y}" width="{w}" height="{h}" href="{data}" xlink:href="{data}" preserveAspectRatio="xMidYMid meet"/>'
def wordmark(x,y,scale=1,light=False):
    size=round(40*scale);f=ImageFont.truetype(FONT+'700Bold.ttf',size)
    a=f.getlength('Co');b=f.getlength('DUB')
    c=WHITE if light else INK
    return txt(x,y,'Co',size,c,True)+txt(x+a,y,'DUB',size,ORANGE,True)+txt(x+a+b+12*scale,y,'Studio',size,c,True)
def sparkle(x,y,r,c=GOLD):
    return f'<path d="M{x},{y-r} Q{x+2},{y-2} {x+r},{y} Q{x+2},{y+2} {x},{y+r} Q{x-2},{y+2} {x-r},{y} Q{x-2},{y-2} {x},{y-r}Z" fill="{c}"/>'
def defs():
    return f'''<defs>
      <linearGradient id="stage" x1="0" y1="0" x2="1" y2="1">
        <stop stop-color="{INK}"/><stop offset="1" stop-color="#264779"/>
      </linearGradient>
      <radialGradient id="halo"><stop stop-color="#277CCA" stop-opacity=".7"/><stop offset=".6" stop-color="#25528A" stop-opacity=".38"/><stop offset="1" stop-color="#14213D" stop-opacity="0"/></radialGradient>
      <linearGradient id="orange" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#F7A35C"/><stop offset="1" stop-color="#F26B1D"/></linearGradient>
    </defs>'''
def wrap(w,h,body,title,desc):
    return f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img"><title>{esc(title)}</title><desc>{esc(desc)}</desc>{defs()}{body}</svg>'
def paper(w,h):
    return rect(0,0,w,h,CREAM)+circle(w-45,45,220,'#F3EDE3')+circle(w-45,45,145,'none',LINE,2)+circle(0,h,220,'#FCEEE3')+circle(0,h,137,'none','#EADACB',2)
def stage(x,y,w,h,robot):
    cx=x+w/2;cy=y+h*.43
    z=rect(x,y,w,h,'url(#stage)',48)+circle(cx,cy,min(w,h)*.49,'url(#halo)')
    z+=circle(cx,cy,min(w,h)*.37,'none','#7BC8FF',2,.35)+circle(cx,cy,min(w,h)*.43,'none','#F7A35C',2,.3)
    z+=sparkle(x+w*.17,y+h*.18,14)+sparkle(x+w*.83,y+h*.21,20,'#BCE5FD')+sparkle(x+w*.82,y+h*.65,12)+sparkle(x+w*.14,y+h*.67,9,'#BCE5FD')
    z+=image(MASCOT,*robot)
    return z
def label(x,y,s,c=BURNT):
    return txt(x,y,s,22,c,True)
def urlrow(x,y,light=False):
    return txt(x,y,'codubstudio.co.uk',30,WHITE if light else INK,True)+txt(x,y+42,'codub.download',26,'#C8D9F0' if light else MUTED,False)
def productcard(x,y,w,h):
    # Actual product preview at its native 1180:760 aspect ratio, not a fake UI.
    return rect(x-10,y-10,w+20,h+20,WHITE,24,LINE,2)+image(PRODUCT,x,y,w,h)
def steps(x,y,w,labels,light=False):
    gap=14;cw=(w-2*gap)/3
    a=''
    for i,(title,sub) in enumerate(labels):
      xx=x+i*(cw+gap)
      a+=rect(xx,y,cw,108,WHITE if not light else '#233D64',18,LINE if not light else '#42628D',1)
      a+=txt(xx+18,y+34,('0'+str(i+1)),22,BURNT if not light else GOLD,True)
      a+=txt(xx+18,y+64,title,25,INK if not light else WHITE,True,maxw=cw-36)
      a+=txt(xx+18,y+91,sub,17,MUTED if not light else '#DCE9FA',False,maxw=cw-36)
    return a
# 1920 x 1080: wide visual, generous left typography and owner mascot as hero
b=paper(1920,1080)+wordmark(104,115,1.25)
b+=label(104,197,'PARENT-LED CREATIVE STUDIO')
b+=lines(104,333,['Big ideas.','Real creations.'],100,112,INK,True,930)
b+=lines(108,545,['Your child imagines the game.','Our team handles the building.'],40,58,INK,False,920)
b+=steps(108,665,888,[('Imagine','Their game idea'),('Plan','CoDUB coaching'),('Build','Our team builds')])
b+=rect(108,826,435,72,BURNT,36)+txt(325.5,874,'Explore CoDUB Studio',27,WHITE,True,'middle',400)
b+=txt(109,966,'codubstudio.co.uk  ·  codub.download',32,INK,True, maxw=910)
b+=stage(1070,80,746,920,(1143,128,600,600))
b+=txt(1114,746,'CoDUB',34,WHITE,True)+txt(1114,779,'AI project coach',21,'#C8D9F0')
b+=productcard(1442,746,318,205)+txt(1114,869,'Squishy City',25,WHITE,True)+txt(1114,898,'Creator artwork',18,'#C8D9F0')
(ROOT/'codub-studio-banner-1920x1080.svg').write_text(wrap(1920,1080,b,'Big ideas. Real creations.','The CoDUB robot beside an actual Squishy City Creator preview and the Imagine, Plan, Build steps.'))
# 1080 x 1920: story-safe hero, no text in platform overlay bottom area
b=paper(1080,1920)+wordmark(70,130,1.35)
b+=label(70,220,'PARENT-LED CREATIVE STUDIO')
b+=lines(70,332,['Dream it.','Build it together.'],80,94,INK,True,940)
b+=lines(74,500,['Your child plans. Our team builds.','You stay involved.'],34,48,INK,False,932)
b+=stage(70,595,940,630,(252,612,575,575))
b+=productcard(90,1256,430,277)
b+=lines(565,1303,['From games','to new ideas.'],39,49,INK,True,400)
b+=lines(565,1422,['Squishy City Creator','Actual product image'],22,33,MUTED,False,390)
b+=rect(72,1572,485,75,BURNT,37)+txt(314.5,1620,'Explore CoDUB Studio',30,WHITE,True,'middle',450)
b+=txt(73,1697,'codubstudio.co.uk',34,INK,True)+txt(73,1740,'codub.download',27,MUTED)
(ROOT/'codub-studio-story-1080x1920.svg').write_text(wrap(1080,1920,b,'Dream it. Build it together.','An original CoDUB mascot hero, a real Squishy City Creator image, and a parent-led invitation.'))
# 1080 x 1080: social thumbnail, family reassurance emphasis
b=paper(1080,1080)+wordmark(58,83,1.0)
b+=label(60,145,'THE CREATIVE STUDIO FOR FAMILIES')
b+=lines(58,235,['Their idea.','Your guidance.'],72,84,INK,True,960)
b+=lines(60,405,['A parent-led creative studio.','Plan games and apps with CoDUB.'],30,42,INK,False,960)
b+=productcard(72,535,434,280)
b+=txt(72,863,'Squishy City Creator',23,INK,True)+txt(72,894,'Actual product image',18,MUTED)
b+=stage(548,476,474,438,(596,482,378,378))
b+=rect(58,949,964,71,BURNT,32)+txt(540,994,'codubstudio.co.uk   ·   codub.download',30,WHITE,True,'middle',900)
(ROOT/'codub-studio-post-1080x1080.svg').write_text(wrap(1080,1080,b,'Their idea. Your guidance.','CoDUB robot and existing Squishy City Creator artwork, with the family-led creative studio invitation.'))
# Motion layouts: independent editable SVG scenes, not invented interface or animated real footage.
def motion_base(k,tag):
    b=paper(1080,1920)+wordmark(72,130,1.3)
    b+=line(72,185,1008,185,LINE,2)
    b+=label(73,246,tag)
    b+=txt(1008,246,f'0{k} / 05',22,MUTED,True,'end')
    return b
def render_scene(n,b,title):
    (MOTION/f'scene-{n:02}.svg').write_text(wrap(1080,1920,b,title,'CoDUB brand motion poster using existing mascot and product art; text is editable.'))
b=motion_base(1,'BIG IDEAS BEGIN HERE')
b+=lines(73,370,['What will','they imagine?'],95,108,INK,True,935)
b+=stage(70,635,940,785,(230,688,620,620))
b+=lines(73,1550,['A parent-led creative studio','for ideas, games and apps.'],37,52,INK,False,935)
render_scene(1,b,'What will they imagine?')
b=motion_base(2,'01 / IMAGINE & PLAN')
b+=lines(73,365,['They imagine.','CoDUB helps','them plan.'],84,98,INK,True,935)
b+=stage(70,675,940,680,(265,697,550,550))
b+=steps(73,1450,934,[('Imagine','Their own idea'),('Plan','Project coach'),('Shape','Clear request')])
b+=txt(74,1640,'Moderated AI coaching.',35,INK,True)
render_scene(2,b,'Imagine and plan')
b=motion_base(3,'02 / THE TEAM BUILDS')
b+=lines(73,366,['From an idea','to something','they can play.'],81,95,INK,True,935)
b+=rect(70,672,940,760,'url(#stage)',48)
b+=productcard(100,758,880,567)
b+=txt(100,1390,'Squishy City Creator · actual product image',25,WHITE,True,maxw=880)
b+=lines(74,1550,['Our team handles the building.','Every idea is checked.'],36,52,INK,False,935)
render_scene(3,b,'The team builds')
b=motion_base(4,'03 / PARENTS STAY INVOLVED')
b+=lines(73,365,['Your guidance.','Their creativity.'],84,100,INK,True,935)
b+=rect(70,635,940,715,'url(#stage)',48)+image(MASCOT,280,665,520,520)
b+=steps(73,1440,934,[('Chats','See conversations'),('Plans','Review ideas'),('Versions','See what is new')])
b+=txt(73,1642,'Parents stay in control.',37,INK,True)
render_scene(4,b,'Parents stay involved')
b=motion_base(5,'EXPLORE CODUB STUDIO')
b+=lines(73,369,['Their ideas.','Your guidance.','Real creations.'],84,96,INK,True,935)
b+=stage(70,670,940,640,(265,688,550,550))
b+=rect(70,1413,940,248,BURNT,38)+txt(540,1500,'Explore CoDUB Studio',42,WHITE,True,'middle',880)+txt(540,1570,'codubstudio.co.uk',39,WHITE,True,'middle',880)+txt(540,1623,'codub.download',30,WHITE,False,'middle',880)
render_scene(5,b,'Their ideas. Your guidance. Real creations.')
print('SVG layouts generated')
