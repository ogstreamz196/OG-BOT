#!/usr/bin/env python3
"""24s silent OG B0T Music motion-graphics reel. No audio source, melody or track is loaded."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps
import numpy as np, math,sys,subprocess,os
from functools import lru_cache
P=Path(__file__).resolve().parent;A=P/'assets';FPS=30;W,H=1080,1920
L=A/'LilitaOne-Regular.ttf';INTER=A/'Inter-Regular.ttf';IB=A/'Inter-Bold.ttf'
WHITE=(245,247,252);SILVER=(207,214,229);MUTED=(185,193,211);RED=(239,68,68);PANEL=(13,19,39)
# Only the supplied owner's original static brand visuals. Crop the existing mascot above its old lettering.
ASSETS={'mascot':Image.open(A/'og-bot-master-logo-900.png').convert('RGB').crop((0,83,900,488)), 'wave':Image.open(A/'musichub-hero.jpg').convert('RGB')}
SHOTS=[(4,'mascot',('YOUR IDEA.','YOUR SOUND.'),'Make a track'),(4,'wave',('MAKE','A TRACK.'),'Start with an idea.'),(4,'mascot',('CHOOSE','A STYLE.'),'Explore your options.'),(4,'wave',('YOUR','LIBRARY.'),'Keep your tracks together.'),(4,'mascot',('SHARE','A LINK.'),'Send your own creation.'),(4,None,('OG B0T MUSIC.','MAKE IT YOURS.'),'music.ogbot.co.uk')]
@lru_cache(None)
def f(path,size):return ImageFont.truetype(str(path),int(size))
def txt(d,s,x,y,size,width,fill=WHITE,path=L,anchor='lt'):
 while size>12 and d.textlength(s,font=f(path,size))>width:size-=2
 d.text((x,y),s,font=f(path,size),fill=fill,anchor=anchor)
def rr(d,box,r=25,fill=PANEL,outline=(54,64,95),width=2):d.rounded_rectangle(box,radius=r,fill=fill,outline=outline,width=width)
def background():
 y,x=np.mgrid[0:H,0:W];X=x/W;Y=y/H;a=np.exp(-((X-.76)**2/.17+(Y-.46)**2/.2)*3);b=np.exp(-((X-.18)**2/.15+(Y-.62)**2/.19)*3)
 arr=np.stack((6+27*a+13*b,9+9*a+8*b,24+39*a+27*b),-1);im=Image.fromarray(np.uint8(arr),'RGB');d=ImageDraw.Draw(im)
 for k in range(0,W,62):d.line((k,0,k,H),fill=(16,21,42),width=1)
 for k in range(0,H,62):d.line((0,k,W,k),fill=(16,21,42),width=1)
 return im

def base(kind,title,sub,i):
 im=background();d=ImageDraw.Draw(im)
 if not kind:
  txt(d,title[0],W//2,500,119,880,WHITE,L,'mt');txt(d,title[1],W//2,660,104,880,SILVER,L,'mt');txt(d,'PART OF THE OGSTREAMZ HUB',W//2,810,34,860,MUTED,IB,'mt');rr(d,(100,1002,980,1130),64,RED,RED,2);txt(d,sub,W//2,1066,51,810,WHITE,IB,'mm');return im
 txt(d,'OG B0T MUSIC',95,225,105,880,WHITE,L);txt(d,'PART OF THE OGSTREAMZ HUB',98,349,32,880,MUTED,IB);d.line((100,413,260,413),fill=RED,width=7)
 txt(d,title[0],95,465,117,890,WHITE,L);txt(d,title[1],95,594,118,890,SILVER,L)
 rr(d,(95,780,985,1295),31,(10,15,29),(49,59,88),3)
 txt(d,sub,98,1340,43,880,WHITE,IB);txt(d,'music.ogbot.co.uk',98,1480,36,880,MUTED,IB);return im

def scene_frame(b,kind,i,n):
 im=b.copy();d=ImageDraw.Draw(im);q=i/max(n-1,1);q=q*q*(3-2*q)
 if kind:
  # Graphic motion is not sourced from any audio recording or track.
  src=ASSETS[kind]; w0,h0=1050,470
  if kind=='wave': w0,h0=488,488
  else:w0,h0=862,480
  scale=min(w0/src.width,h0/src.height)*(.94+.06*q);ww,hh=int(src.width*scale),int(src.height*scale);cx=540+int(14*(q-.5));cy=1035+int(12*(.5-q));xx=cx-ww//2;yy=cy-hh//2
  # Ensure source remains contained by frame; no accidental crop/obscured content.
  assert xx>=96 and yy>=781 and xx+ww<=984 and yy+hh<=1294,(kind,xx,yy,ww,hh)
  tile=src.resize((ww,hh),Image.Resampling.LANCZOS);mask=Image.new('L',(ww,hh));ImageDraw.Draw(mask).rounded_rectangle((0,0,ww,hh),radius=20,fill=255);im.paste(tile,(xx,yy),mask)
 # Decorative bars cycle smoothly using purely geometric phases, not any musical envelope or beats.
 d=ImageDraw.Draw(im);x0=98;yb=1413 if kind else 1280
 for j in range(20):
  h=14+42*(0.25+0.75*(.5+.5*math.sin(j*1.29+q*7.0)))
  xx=x0+j*44;d.rounded_rectangle((xx,yb-h/2,xx+32,yb+h/2),radius=5,fill=RED if j%3==0 else SILVER)
 if kind=='mascot' and i<6 and n==120: # brief fade into visual panel only on scene entrance (all still-based)
  pass
 if not kind and i>=n-7:im=Image.blend(im,Image.new('RGB',(W,H),(6,9,24)),(i-(n-7)+1)/7)
 return im

def render(preview=False):
 target=P/'ogbot-music-vertical-1080x1920-24s-silent.mp4'
 if not preview:
  cmd=['ffmpeg','-v','error','-y','-f','rawvideo','-pixel_format','rgb24','-video_size',f'{W}x{H}','-framerate','30','-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-threads','3','-movflags','+faststart','-metadata','title=OG B0T Music | Silent visual promo',str(target)];p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
 for k,(duration,kind,title,sub) in enumerate(SHOTS):
  b=base(kind,title,sub,k);n=duration*FPS
  if preview:scene_frame(b,kind,n//2,n).save(P/f'preview-reel-{k}.jpg',quality=92)
  else:
   for i in range(n):p.stdin.write(scene_frame(b,kind,i,n).tobytes())
   print(k+1,kind,'complete',flush=True)
 if not preview:p.stdin.close();assert p.wait()==0;print(target,os.path.getsize(target),flush=True)
if __name__=='__main__':render('preview' in sys.argv)
