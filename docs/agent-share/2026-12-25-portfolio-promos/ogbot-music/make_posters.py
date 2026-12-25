#!/usr/bin/env python3
"""Editable OG B0T Music posters; creates SVG source with linked static original artwork."""
from pathlib import Path
from xml.sax.saxutils import escape
import math
HERE=Path(__file__).resolve().parent
# No music track imagery or data fetched. Clip master mascot above its embedded legacy lettering.
DEFS='''<linearGradient id="bg" x2="1" y2="1"><stop stop-color="#060918"/><stop offset=".58" stop-color="#130f29"/><stop offset="1" stop-color="#080a16"/></linearGradient>
<radialGradient id="glow"><stop stop-color="#5c246b" stop-opacity=".58"/><stop offset="1" stop-color="#0a0b1a" stop-opacity="0"/></radialGradient>
<linearGradient id="panel" x2="0" y2="1"><stop stop-color="#161c38"/><stop offset="1" stop-color="#0b1023"/></linearGradient>
<linearGradient id="silver" x2="0" y2="1"><stop stop-color="#fbfdff"/><stop offset="1" stop-color="#cbd2df"/></linearGradient>
<pattern id="grid" width="62" height="62" patternUnits="userSpaceOnUse"><path d="M62 0H0V62" fill="none" stroke="#38436b" stroke-opacity=".14"/></pattern>'''
C={'white':'#f5f7fc','silver':'#cfd6e5','red':'#ef4444','muted':'#b9c1d3'}
def tx(x,y,text,size,fill='white',family='Lilita One',weight='400',anchor='start'):
 return f'<text x="{x}" y="{y}" font-family="{family}" font-size="{size}" font-weight="{weight}" fill="{C.get(fill,fill)}" text-anchor="{anchor}">{escape(text)}</text>'
def rect(x,y,w,h,fill,stroke='none',rx=24,sw=2):return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'
def visualizer(x,y,w,h):
 vals=[.24,.42,.67,.38,.82,.55,.94,.63,.37,.76,.48,.90,.58,.31,.71,.48,.24,.43,.66,.28]
 return ''.join(rect(x+i*w/20,y+h*(1-v)/2,w/20-7,h*v,'#ef4444' if i%3==0 else '#aab4ca',rx=3,sw=0) for i,v in enumerate(vals))
def mascot(x,y,w,h,id):
 # The upper 0..480 pixels of the original mascot, below-image logo wordmark omitted from crop.
 # Stretch is never used; explicit proportional placement with clipped frame.
 scale=max(w/900,h/405);iw=900*scale;ih=714*scale;ix=x+(w-iw)/2;iy=y-83*scale
 return f'<defs><clipPath id="{id}">{rect(x,y,w,h,"white",rx=30)}</clipPath></defs>{rect(x,y,w,h,"#0b1023","#35405c",30,3)}<g clip-path="url(#{id})"><image href="assets/og-bot-master-logo-900.png" xlink:href="assets/og-bot-master-logo-900.png" x="{ix:.2f}" y="{iy:.2f}" width="{iw:.2f}" height="{ih:.2f}" preserveAspectRatio="none"/></g>'
def music(x,y,s,id):return f'<defs><clipPath id="{id}">{rect(x,y,s,s,"white",rx=32)}</clipPath></defs>{rect(x,y,s,s,"#0b1023","#ae82c5",32,3)}<image href="assets/musichub-hero.jpg" xlink:href="assets/musichub-hero.jpg" x="{x}" y="{y}" width="{s}" height="{s}" clip-path="url(#{id})"/>'
def pill(x,y,w,h,text):return rect(x,y,w,h,'#ef4444',rx=h/2)+tx(x+w/2,y+h*.71,text,h*.45,'#fff','Inter','700','middle')
def brand(x,y,size,subsize):return tx(x,y,'OG B0T MUSIC',size,'white')+tx(x,y+subsize+14,'PART OF THE OGSTREAMZ HUB',subsize,'muted','Inter','700')
def svg(w,h,body):return f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs>{DEFS}</defs><rect width="{w}" height="{h}" fill="url(#bg)"/><rect width="{w}" height="{h}" fill="url(#grid)"/><ellipse cx="{w*.73}" cy="{h*.45}" rx="{w*.55}" ry="{h*.55}" fill="url(#glow)"/>{body}</svg>'
# Text remains live/editable; image paths relative to poster directory.
w,h=1920,1080;b=brand(110,190,108,28);b+=rect(110,262,175,8,'#ef4444',rx=4);b+=tx(110,410,'MAKE A TRACK.',121)+tx(110,545,'MAKE IT YOURS.',118,'silver');b+=tx(110,629,'Choose a style. Explore your library.',34,'muted','Inter','400');b+=visualizer(110,682,650,80);b+=pill(110,828,650,82,'music.ogbot.co.uk');b+=mascot(1040,150,780,440,'mascotL')+music(1380,570,405,'waveL');b+=rect(1000,740,350,180,'url(#panel)','#35405c',28);b+=tx(1032,810,'MAKE · KEEP',45,'white')+tx(1032,869,'SHARE',59,'red');(HERE/'01-banner-1920x1080.svg').write_text(svg(w,h,b))
w,h=1080,1920;b=brand(92,225,99,30);b+=rect(92,305,142,7,'#ef4444',rx=4);b+=tx(92,440,'YOUR IDEA.',115)+tx(92,575,'YOUR SOUND.',112,'silver');b+=mascot(94,665,892,480,'mascotV')+music(676,1050,300,'waveV');b+=rect(94,1170,535,176,'url(#panel)','#35405c',24);b+=tx(123,1245,'MAKE A TRACK',48)+tx(123,1303,'EXPLORE YOUR LIBRARY',27,'muted','Inter','700');b+=visualizer(95,1426,875,74);b+=pill(93,1550,894,94,'music.ogbot.co.uk');b+=tx(94,1724,'Create. Keep. Share.',45,'silver','Inter','700');(HERE/'02-story-1080x1920.svg').write_text(svg(w,h,b))
w,h=1080,1080;b=brand(72,154,95,25);b+=rect(72,222,124,6,'#ef4444',rx=3);b+=tx(72,362,'CREATE.',103)+tx(72,475,'KEEP.',103,'silver')+tx(72,588,'SHARE.',103,'red');b+=mascot(510,274,500,270,'mascotS')+music(710,525,285,'waveS');b+=visualizer(72,662,540,66);b+=tx(72,790,'Your music, your way.',28,'muted','Inter','700');b+=pill(72,885,936,84,'music.ogbot.co.uk');(HERE/'03-square-1080x1080.svg').write_text(svg(w,h,b))
