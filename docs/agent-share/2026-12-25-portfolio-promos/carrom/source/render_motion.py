"""Editable silent 22-second motion graphic from generated SVG scenes.
No audio; board art is an illustration, not replay footage.
Run generate.py first; then this script. Requires Pillow and ffmpeg.
"""
from pathlib import Path
from PIL import Image,ImageDraw
import subprocess,math
R=Path(__file__).resolve().parent.parent; S=R/'source'
names=['01-aim','02-challenge','03-bot','04-end']
images=[Image.open(S/(n+'.png')).convert('RGB') for n in names]
w,h=1080,1920;fps=24;frames=132;total=frames*4
cmd=['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}','-r',str(fps),'-i','-','-an','-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',str(R/'carrom-motion-vertical.mp4')]
p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
for i in range(total):
 j=min(3,i//frames);k=i-j*frames;u=k/frames
 im=images[j].copy()
 # Light travels up the existing illustrated aim guide, independent of game simulation.
 overlay=Image.new('RGBA',(w,h));d=ImageDraw.Draw(overlay)
 prog=(k/48)%1
 if j<3:
  yy=1197-153*prog;rr=6+2*math.sin(math.pi*prog)
  for r,a in [(rr+11,22),(rr+6,52),(rr,230)]:
   d.ellipse((540-r,yy-r,540+r,yy+r),fill=(225,242,255,a))
  radius=31+9*(.5-.5*math.cos(2*math.pi*k/38))
  d.ellipse((540-radius,1197-radius,540+radius,1197+radius),outline=(132,198,255,130),width=3)
 # Small timeline strip in safe area below the site URL.
 d.rounded_rectangle((150,1881,930,1887),radius=3,fill=(125,161,244,70))
 d.rounded_rectangle((150,1881,max(151,150+780*(i+1)/total),1887),radius=3,fill=(205,221,255,235))
 im=Image.alpha_composite(im.convert('RGBA'),overlay).convert('RGB')
 # Quick soft crossfade at scene boundaries, leaving each destination and end card readable.
 if j<3 and k>=frames-12:
  blend=(k-(frames-12))/12
  im=Image.blend(im,images[j+1],blend)
 p.stdin.write(im.tobytes())
p.stdin.close()
if p.wait()!=0: raise SystemExit('ffmpeg render failed')
