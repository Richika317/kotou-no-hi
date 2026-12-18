# 題字。Yuji Boku（SIL OFL）の字形を、縦に組んだ1枚の絵にする
import glob
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
F={}
for f in glob.glob('node_modules/@fontsource/yuji-boku/files/*-400-normal.woff2'):
    t=TTFont(f); m=t.getBestCmap()
    for ch in '孤島の灯':
        if ord(ch) in m and ch not in F: F[ch]=(t,m[ord(ch)])
out=[]
# 文字, 中心x, 上端y, 幅の目安, 傾き
for ch,cx,y,w in (('孤',150,0,236),('島',176,232,214),('の',122,470,118),('灯',158,588,292)):
    t,g=F[ch]; gs=t.getGlyphSet(); b=BoundsPen(gs); gs[g].draw(b); x0,y0,x1,y1=b.bounds; k=w/(x1-x0); p=SVGPathPen(gs,ntos=lambda v:str(round(v,1)).rstrip('0').rstrip('.') if '.' in str(round(v,1)) else str(round(v,1))); gs[g].draw(TransformPen(p,(k,0,0,-k,cx-w/2-x0*k,y+y1*k))); out.append((ch,p.getCommands(),(y1-y0)*k)); print(ch,round((y1-y0)*k))
open('src/view/logo.ts','w').write('// tools/logo.py が作る題字。書体は Yuji Boku（SIL Open Font License）\nexport const LOGO = `<svg viewBox="-8 -8 330 860" role="img" aria-label="孤島の灯">'+''.join(f'<path class="{"fire" if c=="灯" else "ink"}" d="{d}"/>' for c,d,_ in out)+'</svg>`;\n')
