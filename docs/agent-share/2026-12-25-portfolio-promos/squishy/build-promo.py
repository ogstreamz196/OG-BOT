#!/usr/bin/env python3
"""Build editable Squishy City poster layouts, JPEGs and a silent 22s still-based promo.
Sources are exact authorized title/icon artwork and verified native gameplay screenshots.
No live app content, scoring, media generation or accounts are touched.
"""
from pathlib import Path
from PIL import Image, ImageFont
import base64, html, json, math, os, shutil, subprocess, tempfile

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
MOTION = ROOT / "motion"
MOTION.mkdir(exist_ok=True)
FONT_BOLD = "/usr/share/fonts/truetype/artifacts/nunito/Nunito_700Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/artifacts/nunito/Nunito_400Regular.ttf"
PURPLE = "#39206C"
MID = "#6238A4"
INK = "#24304C"
PINK = "#F65DB5"
SKY = "#52C9FF"
YELLOW = "#FFD95B"
GREEN = "#8BE34F"
CREAM = "#FFFDF6"

def esc(s): return html.escape(str(s), quote=True)
def font_size(text, size, maxw, bold=True):
    if not maxw: return size
    while size > 12:
        f = ImageFont.truetype(FONT_BOLD if bold else FONT_REG, size)
        if f.getlength(text) <= maxw: return size
        size -= 1
    return size

class Poster:
    def __init__(self, w, h, label):
        self.w,self.h,self.label=w,h,label
        self.parts=[]
        self.defs=[]
        self.seq=0
        self.defs.append("""<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="#F9EEFF"/><stop offset=".42" stop-color="#FFF9E0"/>
          <stop offset="1" stop-color="#D9F4FF"/></linearGradient>
          <linearGradient id="card" x1="0" y1="0" x2="1" y2=".9"><stop stop-color="#FFFFFF"/><stop offset="1" stop-color="#F4EFFF"/></linearGradient>
          <linearGradient id="button" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#6336AE"/><stop offset="1" stop-color="#39206C"/></linearGradient>
          <filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#43305D" flood-opacity=".16"/></filter>""")
        self.rect(0,0,w,h,"url(#bg)")
        # Gentle existing candy palette, original geometric decoration only.
        self.circle(w*.96,h*.08,w*.16,"#B8EAFF",.8)
        self.circle(w*.03,h*.93,w*.21,"#FCD4F0",.75)
        self.circle(w*.97,h*.88,w*.14,"#FFEDA1",.65)
        self.circle(w*.40,h*.96,w*.11,"#D9F4CF",.6)
        self.circle(w*.03,h*.25,w*.055,"#FBE3A6",.65)
    def rect(self,x,y,w,h,fill,rx=0,stroke=None,sw=0,shadow=False,opacity=None):
        st=f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
        fl=' filter="url(#shadow)"' if shadow else ""
        op=f' opacity="{opacity}"' if opacity is not None else ""
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"{st}{fl}{op}/>')
    def circle(self,cx,cy,r,color,opacity=1):
        self.parts.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{color}" opacity="{opacity}"/>')
    def text(self,x,y,t,size=36,fill=INK,bold=True,anchor="start",maxw=None,letter=0):
        size=font_size(t,int(size),maxw,bold)
        self.parts.append(f'<text x="{x}" y="{y}" font-family="Nunito, sans-serif" font-size="{size}" font-weight="{700 if bold else 400}" fill="{fill}" text-anchor="{anchor}" letter-spacing="{letter}">{esc(t)}</text>')
    def star(self,x,y,r,fill=YELLOW):
        pts=[]
        for i in range(10):
            a=-math.pi/2+i*math.pi/5
            rr=r if i%2==0 else r*.43
            pts.append(f"{x+math.cos(a)*rr:.1f},{y+math.sin(a)*rr:.1f}")
        self.parts.append(f'<polygon points="{" ".join(pts)}" fill="{fill}" stroke="#FFFFFF" stroke-width="3" stroke-linejoin="round"/>')
    def image(self,asset,x,y,w,h,r=25,frame=True,fit="meet"):
        self.seq+=1; cid=f"crop{self.seq}"
        f=ASSETS/asset
        mime="image/jpeg" if f.suffix.lower() in (".jpg",".jpeg") else "image/png"
        uri=f"data:{mime};base64,"+base64.b64encode(f.read_bytes()).decode()
        if frame: self.rect(x-6,y-6,w+12,h+12,"#FFFFFF",r+6,shadow=True,stroke="#E8DDFB",sw=2)
        self.defs.append(f'<clipPath id="{cid}"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/></clipPath>')
        self.rect(x,y,w,h,"#E8F4FF",r)
        self.parts.append(f'<image x="{x}" y="{y}" width="{w}" height="{h}" preserveAspectRatio="xMidYMid {fit}" clip-path="url(#{cid})" xlink:href="{uri}"/>')
    def badge(self,x,y,w,h,t,fill="#FFFFFF",color=PURPLE,size=26):
        self.rect(x,y,w,h,fill,h/2,stroke="#FFFFFF",sw=2)
        self.text(x+w/2,y+h*.69,t,size,color,True,"middle",w-26)
    def header(self,x,y,icon=105,title=43):
        self.image("official-mascot-icon.png",x,y,icon,icon,24,True)
        self.text(x+icon+24,y+icon*.50,"Squishy City",title,PURPLE,True,maxw=510)
        self.text(x+icon+24,y+icon*.82,"SQUASHY ADVENTURES",20,MID,True,letter=1.2,maxw=500)
    def caption(self,x,y,label,size=24,anchor="start",maxw=None):
        self.text(x,y,label,size,MID,True,anchor,maxw)
    def cta(self,x,y,w,h,sub=""):
        self.rect(x,y,w,h,PURPLE,h*.25,stroke="#FFFFFF",sw=3)
        self.text(x+w/2,y+h*(.56 if sub else .69),"squishy.city",min(62,int(h*.50)), "#FFFFFF",True,"middle",w-40)
        if sub:self.text(x+w/2,y+h*.84,sub,min(25,int(h*.22)),"#FFF0D7",True,"middle",w-60)
    def save(self,name):
        path=ROOT/name
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{self.w}" height="{self.h}" viewBox="0 0 {self.w} {self.h}"><title>{esc(self.label)}</title><desc>Squishy City campaign graphic with editable vector text and embedded authorized artwork or game screenshots.</desc><defs>{"".join(self.defs)}</defs>{"".join(self.parts)}</svg>',encoding="utf-8")
        return path

def landscape():
    p=Poster(1920,1080,"Small Squishy. Big City. — landscape")
    p.header(76,70,126,48)
    p.star(720,92,27);p.star(710,250,18,PINK)
    p.text(76,340,"Small Squishy.",95,PURPLE,maxw=710)
    p.text(76,454,"Big City.",112,PURPLE,maxw=720)
    p.text(79,542,"Explore a colourful 3D town.",39,INK,maxw=690)
    p.text(79,596,"Find mini-games and build",39,INK,maxw=690)
    p.text(79,650,"your own adventure.",39,INK,maxw=690)
    p.badge(78,704,244,65,"AGES 5–12","#FFF2B1",PURPLE,27)
    p.badge(340,704,188,65,"NO ADS","#D8F8CE",PURPLE,27)
    p.cta(76,820,620,118,"PLAY FREE IN YOUR BROWSER")
    p.image("official-title-art.jpg",840,67,1005,528,30)
    p.caption(842,631,"OFFICIAL ILLUSTRATED TITLE ART",24,maxw=990)
    p.image("city-live-check.png",840,668,490,306,24)
    p.image("tower-builder-gameplay-crop.png",1355,668,490,306,24)
    p.caption(843,1011,"EXPLORE THE CITY · GAME SCREENSHOT",23,maxw=490)
    p.caption(1357,1011,"TOWER BUILDER · GAMEPLAY CROP",23,maxw=490)
    return p.save("squishy-city-landscape-1920x1080.svg")

def portrait():
    p=Poster(1080,1920,"Your next adventure starts here — portrait")
    p.header(72,59,112,48)
    p.badge(819,78,187,54,"NO ADS","#D8F8CE",PURPLE,24)
    p.star(1010,203,25);p.star(960,363,22,PINK)
    p.text(72,280,"Your next adventure",83,PURPLE,maxw=945)
    p.text(72,385,"starts here.",99,PURPLE,maxw=935)
    p.image("official-title-art.jpg",72,445,936,491,30)
    p.caption(75,976,"OFFICIAL ILLUSTRATED TITLE ART",24,maxw=935)
    p.text(72,1036,"The city is yours to explore.",38,PURPLE,maxw=936)
    for x,y,asset,label in [
        (72,1070,"city-live-check.png","SQUISHY CITY · GAME SCREENSHOT"),
        (562,1070,"tower-builder-gameplay-crop.png","TOWER BUILDER · GAMEPLAY CROP"),
        (72,1390,"glide-gameplay.png","SQUISHY GLIDE · GAME SCREENSHOT"),
        (562,1390,"bubble-blast-gameplay.png","BUBBLE BLAST · GAME SCREENSHOT"),
    ]:
        p.image(asset,x,y,446,279,20)
        p.caption(x+2,y+309,label,21,maxw=446)
    p.cta(72,1756,936,110,"PLAY FREE • AGES 5–12")
    return p.save("squishy-city-portrait-1080x1920.svg")

def square():
    p=Poster(1080,1080,"Build. Explore. Play. — square")
    p.header(56,46,90,42)
    p.badge(835,62,190,53,"NO ADS","#D8F8CE",PURPLE,25)
    p.star(1002,168,26,PINK)
    p.text(56,235,"Build. Explore. Play.",78,PURPLE,maxw=966)
    p.text(59,285,"A whole city of little adventures.",37,INK,maxw=960)
    p.image("tower-builder-gameplay-crop.png",56,331,608,380,24)
    p.caption(58,748,"TOWER BUILDER · GAMEPLAY CROP",24,maxw=608)
    p.image("glide-gameplay.png",697,331,327,204,20)
    p.caption(699,564,"SQUISHY GLIDE · GAME SCREENSHOT",20,maxw=327)
    p.image("bubble-blast-gameplay.png",697,593,327,204,20)
    p.caption(699,826,"BUBBLE BLAST · GAME SCREENSHOT",20,maxw=327)
    p.text(58,810,"Find a challenge you love.",39,PURPLE,maxw=610)
    p.text(58,855,"Play at your own pace.",32,INK,maxw=610)
    p.cta(56,908,968,112,"PLAY FREE • AGES 5–12")
    return p.save("squishy-city-square-1080x1080.svg")

def motion_scene(index, headline, subtitle, asset, label, second=None, secondlabel=None):
    p=Poster(1080,1920,"Squishy City promo scene "+str(index))
    p.header(70,67,112,50)
    p.badge(818,84,192,56,"NO ADS","#D8F8CE",PURPLE,24)
    p.star(1005,265,28);p.star(960,470,20,PINK)
    for i,line in enumerate(headline):
        p.text(72,300+i*105,line,94,PURPLE,maxw=936)
    y=530
    w=936
    iw,ih=Image.open(ASSETS/asset).size
    h=round(w*ih/iw)
    p.image(asset,72,y,w,h,30)
    p.caption(75,y+h+39,label,25,maxw=936)
    if second:
        p.image(second,72,y+h+100,450,281,22)
        p.caption(74,y+h+413,secondlabel or "GAME SCREENSHOT",22,maxw=450)
        for i,line in enumerate(subtitle):
            p.text(556,y+h+155+i*65,line,40,PURPLE,maxw=450)
    else:
        start=y+h+145
        for i,line in enumerate(subtitle):
            p.text(72,start+i*74,line,47,PURPLE,maxw=936)
        p.image("official-mascot-icon.png",72,1430,170,170,28)
        p.text(270,1500,"Little Squishys.",46,PURPLE,maxw=720)
        p.text(270,1558,"Big adventures.",46,PURPLE,maxw=720)
    p.cta(72,1745,936,108,"PLAY FREE • AGES 5–12")
    return p.save(f"motion/scene-{index:02}.svg")

def endcard():
    p=Poster(1080,1920,"Six-word end card")
    p.header(70,67,112,50)
    p.star(155,350,52);p.star(925,350,35,PINK)
    p.image("official-mascot-icon.png",280,330,520,520,60)
    p.star(130,860,32,SKY);p.star(950,940,28,YELLOW)
    for i,line in enumerate(["Little Squishys.","Big adventures.","Play free."]):
        p.text(540,1040+i*126,line,98,PURPLE,True,"middle",940)
    p.cta(72,1482,936,160,"NO ADS • AGES 5–12")
    p.text(540,1704,"A little world to make your own.",36,INK,True,"middle",930)
    return p.save("motion/scene-05.svg")

def render(svg, png):
    subprocess.run(["inkscape",str(svg),"--export-type=png","--export-filename="+str(png)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)

def video(frames, output):
    fps=24; scene_frames=112; overlap=8; stride=scene_frames-overlap
    total=len(frames)*scene_frames-(len(frames)-1)*overlap
    assert total==528
    ims=[Image.open(f).convert("RGB") for f in frames]
    assert all(im.size==(1080,1920) for im in ims)
    cmd=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s","1080x1920","-r",str(fps),"-i","-","-an","-c:v","libx264","-preset","fast","-crf","18","-pix_fmt","yuv420p","-movflags","+faststart",str(output)]
    proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    def at(i,n):
        t=max(0,min(1,n/(scene_frames-1)))
        # Modest smooth push-in; all headline/footer text lies within safe margins.
        z=1+0.018*(t*t*(3-2*t))
        w,h=round(1080*z),round(1920*z)
        im=ims[i].resize((w,h),Image.Resampling.BILINEAR)
        x=(w-1080)//2;y=(h-1920)//2
        return im.crop((x,y,x+1080,y+1920))
    try:
        for g in range(total):
            i=min(len(ims)-1,g//stride); n=g-i*stride
            im=at(i,n)
            if i>0 and n<overlap:
                alpha=(n+1)/(overlap+1)
                im=Image.blend(at(i-1,n+stride),im,alpha)
            proc.stdin.write(im.tobytes())
    finally:
        proc.stdin.close()
    if proc.wait()!=0: raise RuntimeError("FFmpeg failed")

def main():
    posters=[landscape(),portrait(),square()]
    scenes=[
        motion_scene(1,["Small Squishy.","Big City."],["Find a new adventure","around every corner."],"official-title-art.jpg","OFFICIAL ILLUSTRATED TITLE ART"),
        motion_scene(2,["Explore","the city."],["Follow rainbow paths.","Discover native mini-games."],"city-live-check.png","SQUISHY CITY · ACTUAL GAME SCREENSHOT"),
        motion_scene(3,["Build. Bounce.","Repeat."],["Collect.","Build.","Play."],"tower-builder-gameplay-crop.png","TOWER BUILDER · ACTUAL GAMEPLAY CROP","bubble-blast-gameplay.png","BUBBLE BLAST · GAME SCREENSHOT"),
        motion_scene(4,["Take to","the skies."],["Glide through rainbow hoops.","Find your own way to play."],"glide-gameplay.png","SQUISHY GLIDE · ACTUAL GAME SCREENSHOT"),
        endcard(),
    ]
    with tempfile.TemporaryDirectory(prefix="squishy-promo-render-") as tmp:
        tmp=Path(tmp)
        for n,svg in enumerate(posters):
            png=tmp/f"poster-{n}.png";render(svg,png)
            im=Image.open(png).convert("RGB")
            im.save(svg.with_suffix(".jpg"),quality=94,subsampling=0,optimize=True)
        scene_frames=[]
        for n,svg in enumerate(scenes):
            png=tmp/f"scene-{n}.png";render(svg,png);scene_frames.append(png)
        video(scene_frames,ROOT/"squishy-city-silent-promo-1080x1920.mp4")
    timeline={"format":"1080x1920", "fps":24,"duration_seconds":22,"audio":"none",
              "scene_frames":112,"crossfade_frames":8,"zoom":"smooth 1.000 to 1.018",
              "scenes":[str(p.relative_to(ROOT)) for p in scenes],
              "note":"Still-image motion design, not gameplay footage. Exact source screenshots and owner illustrative title art."}
    (MOTION/"timeline.json").write_text(json.dumps(timeline,indent=2)+"\n")
if __name__=="__main__":main()

