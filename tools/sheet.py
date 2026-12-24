# contact sheet of cutouts on magenta-ish and dark backgrounds
import sys,glob,os
from PIL import Image,ImageDraw
d=sys.argv[1];o=sys.argv[2];names=sys.argv[3:]
fs=[os.path.join(d,n+'.png') for n in names] if names else sorted(glob.glob(d+'/*.png'))
W=1900;x=y=10;rh=0;s=Image.new('RGB',(W,4200),(70,40,90));dr=ImageDraw.Draw(s)
for f in fs:
    im=Image.open(f).convert('RGBA');im.thumbnail((620,420))
    if x+im.width>W-10:x=10;y+=rh+22;rh=0
    s.paste(im,(x,y+12),im);dr.text((x,y),os.path.basename(f)[:-4]+' '+str(Image.open(f).size),fill='yellow');x+=im.width+14;rh=max(rh,im.height)
s.crop((0,0,W,y+rh+30)).save(o,quality=90)
