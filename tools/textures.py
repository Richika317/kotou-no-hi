# 実写風の質感を計算で作る（全部つなぎ目なし）
import numpy as np, cv2, os
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
R=np.random.default_rng(7); N=1024; O='assets/'
def spec(beta,n=N,ax=1.,ay=1.,lo=0,seed=None):
    r=np.random.default_rng(seed) if seed is not None else R
    f=np.fft.fft2(r.standard_normal((n,n)))
    fy=np.fft.fftfreq(n)[:,None]*n*ay; fx=np.fft.fftfreq(n)[None]*n*ax
    k=np.sqrt(fx*fx+fy*fy); k[0,0]=1
    a=k**(-beta/2); a[k<lo]=0; a[0,0]=0
    h=np.real(np.fft.ifft2(f*a)); return (h/h.std()).astype(np.float32)
def n01(a,s=2.2): return np.clip(a/(2*s)+.5,0,1)
def worley(cnt,warp=None,sx=1,sy=1,k=2):
    p=R.random((cnt,2)); y,x=np.mgrid[0:N,0:N].astype(np.float32)/N
    if warp is not None: x=(x+warp[0])%1; y=(y+warp[1])%1
    P=p*[sx,sy]; t=cKDTree(P,boxsize=[sx,sy])
    d,i=t.query(np.stack([(x*sx).ravel()%sx,(y*sy).ravel()%sy],1),k=k,workers=-1)
    return d.reshape(N,N,k).astype(np.float32),i.reshape(N,N,k)
def mix(a,b,t): 
    t=np.asarray(t)
    if t.ndim==2: t=t[...,None]
    return a*(1-t)+b*t
C=lambda *c: np.array(c,np.float32)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def wb(h,s): return gaussian_filter(h,s,mode='wrap')
def save(name,rgb,h,strength,ao=1.0):
    h=(h-h.min())/(h.max()-h.min())
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*strength; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*strength
    l=1/np.sqrt(dx*dx+dy*dy+1)
    occ=np.clip(1-(wb(h,9)-h)*2.6*ao-(wb(h,3)-h)*2*ao,.25,1.12)
    rgb=np.clip(rgb*occ[...,None],0,1)
    cv2.imwrite(O+name+'_c.webp',(rgb[...,::-1]*255+.5).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,74])
    nm=np.stack([h,dy*l*.5+.5,-dx*l*.5+.5],-1)
    cv2.imwrite(O+name+'_n.webp',(np.clip(nm,0,1)*255+.5).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,80])
class Canvas:
    def __init__(s,rgb,h): s.c=(np.clip(rgb,0,1)*255).astype(np.uint8).copy(); s.h=(np.clip(h,0,1)*255).astype(np.uint8).copy()
    def poly(s,pts,col,hh):
        lo=pts.min(0); hi=pts.max(0)
        for ox in (-N,0,N):
            if hi[0]+ox<0 or lo[0]+ox>N: continue
            for oy in (-N,0,N):
                if hi[1]+oy<0 or lo[1]+oy>N: continue
                q=((pts+[ox,oy])*16).astype(np.int32)
                cv2.fillPoly(s.c,[q],tuple(float(v)*255 for v in np.clip(col,0,1)),cv2.LINE_AA,4)
                cv2.fillPoly(s.h,[q],float(np.clip(hh,0,1))*255,cv2.LINE_AA,4)
    def out(s): return s.c.astype(np.float32)/255,s.h.astype(np.float32)/255
def leaf(x,y,L,W,a,bend=0,n=9):
    t=np.linspace(0,1,n); w=W*np.sin(np.pi*t**.8)**.9
    px=np.concatenate([t*L-L/2,(t*L-L/2)[::-1]]); m=bend*(t-.5)**2*L
    py=np.concatenate([w+m,(-w+m)[::-1]]); c,s=np.cos(a),np.sin(a)
    return np.stack([x+px*c-py*s,y+px*s+py*c],1)
def strand(x,y,L,w,a,b):
    t=np.linspace(0,1,5); ang=a+b*t; dx=np.cumsum(np.cos(ang))*L/5; dy=np.cumsum(np.sin(ang))*L/5
    nx=-np.sin(ang); ny=np.cos(ang); ww=w*(1-t*.7)
    return np.concatenate([np.stack([x+dx+nx*ww,y+dy+ny*ww],1),np.stack([x+dx-nx*ww,y+dy-ny*ww],1)[::-1]])

def sand():
    g=spec(.4); m=spec(2.6); w=spec(3,lo=2)
    y,x=np.mgrid[0:N,0:N]/N
    rip=np.sin(2*np.pi*(y*14+w*.16+.4*np.sin(2*np.pi*x)))*.5+.5
    h=.45+rip**1.4*.22*n01(spec(2.5,lo=1))+g*.022+m*.04
    rgb=mix(C(.60,.52,.40),C(.74,.66,.53),n01(m+rip*.8-.4))*(1+g[...,None]*.055)
    sp=R.random((N,N)); rgb[sp>.985]*=.62; rgb[sp<.008]=rgb[sp<.008]*1.25
    cv=Canvas(rgb,h)
    for _ in range(170):
        r=R.uniform(2,8); col=mix(C(.42,.39,.35),C(.80,.76,.68),np.array(R.random()))*R.uniform(.7,1.05)
        a=np.linspace(0,6.28,11)[:-1]; rr=r*R.uniform(.75,1.15,10); cx,cy=R.random(2)*N
        for k in range(3): 
            s=1-k*.3; cv.poly(np.stack([cx+np.cos(a)*rr*s*1.25,cy+np.sin(a)*rr*s],1),col*(1+.07*k),.66+.1*k)
    rgb,h=cv.out(); rgb*=1+spec(.3)[...,None]*.02; save('sand',rgb,h+g*.015,4)
def forest():
    m=n01(spec(2.4)); g=spec(.7)
    rgb=mix(C(.11,.08,.055),C(.21,.155,.10),m)*(1+g[...,None]*.16); h=.25+m*.15+g*.02
    cv=Canvas(rgb,h); P=[C(.36,.22,.11),C(.28,.17,.09),C(.43,.30,.16),C(.22,.14,.085),C(.33,.27,.15),C(.46,.36,.22),C(.25,.24,.11)]
    tot=5200
    for i in range(tot):
        q=i/tot; x,y=R.random(2)*N; a=R.uniform(0,6.28); col=P[R.integers(7)]*R.uniform(.55,1.1)*(.6+.45*q); hh=.3+.42*q+R.uniform(-.06,.06)
        if R.random()<.5:
            L=R.uniform(22,50); W=L*R.uniform(.15,.26); b=R.uniform(-.5,.5)
            cv.poly(leaf(x,y,L,W,a,b),col,hh); cv.poly(leaf(x+np.sin(a)*W*.3,y-np.cos(a)*W*.3,L*.9,W*.55,a,b),col*1.13,hh+.04)
            cv.poly(leaf(x,y,L*.95,.7,a,b),col*.62,hh-.05)
        else: cv.poly(strand(x,y,R.uniform(18,46),R.uniform(.6,1.1),a,R.uniform(-.5,.5)),C(.40,.27,.14)*R.uniform(.6,1.25),hh+.05)
    for _ in range(34):
        x,y=R.random(2)*N; a=R.uniform(0,6.28); L=R.uniform(60,190); w=R.uniform(2,5); b=R.uniform(-.5,.5)
        for k in range(3): cv.poly(strand(x-np.sin(a)*k*.5,y+np.cos(a)*k*.5,L,w*(1-k*.3),a,b),C(.23,.18,.13)*(1+k*.22),.82+k*.05)
    rgb,h=cv.out(); mo=ss(.62,.8,n01(spec(2.8)))*ss(-.5,1,spec(.9)); rgb=mix(rgb,C(.13,.17,.05)*(1+g[...,None]*.3),mo*.8)
    save('forest',rgb*(1+spec(.4)[...,None]*.05),wb(h,.7)+g*.01,5)
def grass():
    m=n01(spec(2.2)); g=spec(.8); rgb=mix(C(.12,.10,.06),C(.17,.16,.08),m)*(1+g[...,None]*.12); cv=Canvas(rgb,.2+m*.1)
    tot=26000
    for i in range(tot):
        q=i/tot; x,y=R.random(2)*N; v=R.random(); mm=m[int(y)%N,int(x)%N]
        col=mix(mix(C(.17,.24,.07),C(.29,.34,.12),np.array(v)),C(.45,.40,.22),np.array(float(R.random()<.16)*.85+.2*(1-mm)))*(.45+.6*q)*R.uniform(.8,1.15)
        cv.poly(strand(x,y,R.uniform(14,44),R.uniform(.8,1.7),R.uniform(0,6.28),R.uniform(-1,1)),col,.25+.55*q+R.uniform(-.08,.08))
    rgb,h=cv.out(); save('grass',rgb,wb(h,.6),5)
def rock():
    w=(spec(3.2)*.03,spec(3.2)*.03); h=np.zeros((N,N),np.float32); cr=0
    for c,a in((7,.55),(26,.30),(120,.13)):
        d,i=worley(c,w,sx=1,sy=1.0); e=d[...,1]-d[...,0]; lv=R.random(c+1)[i[...,0]].astype(np.float32)
        tl=(R.standard_normal(c+1)[i[...,0]]*(d[...,0])*c**.5).astype(np.float32)
        h+=a*(lv*.6+tl*.35); cr=cr+(1-ss(0,.016*np.sqrt(30/c),e))*(.9 if c<50 else .35)
    cr=np.clip(cr,0,1); f=spec(2.3,lo=3); g=spec(1.1); st=spec(2.5,ax=.3,ay=2.4)
    h=wb(h,2.2)+f*.07+g*.012+st*.05-cr*.16
    t=n01(spec(2.6)); rgb=mix(C(.27,.262,.25),C(.47,.45,.415),n01(f*.7+t*2-1+st*.4))*(1+g[...,None]*.07+st[...,None]*.05)
    rgb=mix(rgb,C(.40,.33,.25),ss(.6,.9,n01(spec(2.8)))*.45); rgb*=(1-wb(cr,1)*.6)[...,None]
    li=ss(.68,.76,n01(spec(2.2,lo=4))+g*.03); rgb=mix(rgb,C(.53,.54,.46)*(1+g[...,None]*.1),li*.5)
    save('rock',rgb,h,9)
def bark():
    w=(spec(3,ay=.6)*.022,spec(3)*.04); d,i=worley(64,w,sx=3.0,sy=1); e=(d[...,1]-d[...,0]); e/=np.percentile(e,90)
    pl=ss(.06,.42,e); g=spec(1.2,ax=.8,ay=.35); s=spec(2.2,ax=.4,ay=2.6); lay=np.floor((n01(spec(2.6,ax=1,ay=1.3))*.6+pl*.4)*6)/6
    h=pl*.55+lay*.28*pl+(s*.03+g*.02)*(.4+pl)+R.random(66)[i[...,0]]*.10*pl
    t=R.random(66)[i[...,0]].astype(np.float32)
    rgb=mix(C(.10,.075,.058),mix(C(.27,.205,.16),C(.40,.325,.265),np.clip(t*.6+lay*.5,0,1)),pl)*(1+g[...,None]*.10+s[...,None]*.08)
    save('bark',rgb,wb(h,.8),8)
def wood():
    y,x=np.mgrid[0:N,0:N]/N; B=5; b=(y*B).astype(int); v=(y*B)%1; rgb=np.zeros((N,N,3),np.float32); h=np.zeros((N,N),np.float32)
    g=spec(1.5,ax=14,ay=.8); g/=g.std(); fine=spec(.8,ax=18,ay=1); fine/=fine.std(); wv=spec(3,ax=2,ay=1)
    for k in range(B):
        m=b==k; rings=np.sin((v*9+wv*.8+k*3.1+np.sin(x*6.28)*.35)*6.28)*.5+.5
        c=mix(C(.25,.19,.135),C(.43,.345,.25),np.array(R.random()))
        rgb[m]=(c*(1+.11*(rings[...,None]-.5)+g[...,None]*.12+fine[...,None]*.07))[m]; h[m]=(.6+rings*.06+g*.05+fine*.03+R.uniform(-.08,.08))[m]
    ed=ss(0,.035,np.minimum(v,1-v)); h*=.35+.65*ed; rgb*=(.35+.65*ed)[...,None]
    for _ in range(9):
        cx=R.random(); cy=(R.integers(B)+R.uniform(.3,.7))/B; dx=np.abs(x-cx); dx=np.minimum(dx,1-dx); r=np.sqrt((dx*N/1.5)**2+((y-cy)*N)**2)
        k=np.exp(-(r/R.uniform(9,15))**2); rgb*=(1-.7*k)[...,None]; h-=k*.1
    rgb*=(1-.25*ss(.55,.9,n01(spec(2.4,ax=2,ay=.8))))[...,None]; save('wood',rgb,h,7)
def straw():
    cv=Canvas(np.ones((N,N,3))*C(.10,.075,.04),np.ones((N,N))*.1); tot=9000
    for i in range(tot):
        q=i/tot; x,y=R.random(2)*N; col=mix(C(.34,.27,.15),C(.56,.48,.31),np.array(R.random()))*(.4+.65*q)*R.uniform(.75,1.1)
        cv.poly(strand(x,y,R.uniform(90,220),R.uniform(1.2,2.8),np.pi/2+R.normal(0,.10),R.uniform(-.15,.15)),col,.2+.65*q+R.uniform(-.08,.08))
    rgb,h=cv.out(); save('straw',rgb,wb(h,.6),5)
def cloth():
    y,x=np.mgrid[0:N,0:N]/N; wv=np.sin(x*6.28*90)*np.sin(y*6.28*90); f=spec(2.6); g=spec(.8); s=spec(1.4,ax=.6,ay=2)
    h=.5+wv*.07+f*.09+g*.03; rgb=mix(C(.22,.205,.175),C(.33,.31,.265),n01(f+s*.5))*(1+wv[...,None]*.1+g[...,None]*.09); save('cloth',rgb,h,6)
def water():
    h=sum(spec(b,ax=1,ay=a,lo=l)*w for b,a,l,w in((3.4,1.6,3,1),(2.9,1.2,8,.35))); h=(h-h.min())/(h.max()-h.min())
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*22; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*22; l=1/np.sqrt(dx*dx+dy*dy+1)
    nm=np.stack([h,-dy*l*.5+.5,-dx*l*.5+.5],-1); nm=cv2.resize(nm,(512,512),interpolation=cv2.INTER_AREA)
    cv2.imwrite(O+'water_n.webp',(nm*255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,88])
# ---- 葉のまとめ画像 2048x1024, 透過。左上から 針葉枝(0,0,1024) / 広葉枝(1024,0,512) シダ(1536,0,512) 草(1024,512,512) 枯草(1536,512,512)
def foliage():
    S=2; W,H=2048,1024; c=np.zeros((H*S,W*S,3),np.uint8); a=np.zeros((H*S,W*S),np.uint8)
    def pol(p,col):
        q=(p*S*16).astype(np.int32); cv2.fillPoly(c,[q],tuple(float(v)*255 for v in np.clip(col,0,1)),cv2.LINE_AA,4); cv2.fillPoly(a,[q],255,cv2.LINE_AA,4)
    def ndl(x,y,ang,L,col,w=1.9): pol(strand(x,y,L,w,ang,R.uniform(-.25,.25)),col)
    def twig(x,y,ang,L,w):   # 針葉
        n=int(L/3.1); px,py=x,y; an=ang; ps=[]
        for i in range(n):
            an+=R.normal(0,.018); px+=np.cos(an)*3.1; py+=np.sin(an)*3.1; ps.append((px,py,an))
        for lay in range(2):
            for i,(u,v,an) in enumerate(ps):
                t=i/n; Ln=34*(1-.45*t)*min(1,.5+t*4)
                for s in(-1,1):
                    col=mix(C(.07,.125,.045),C(.17,.25,.09),np.array(R.random()*.6+.4*t))*(.7+.35*lay)
                    ndl(u,v,an+s*R.uniform(.45,1.05),Ln*R.uniform(.7,1.1),col)
        pol(np.array([[x-np.sin(ang)*w,y+np.cos(ang)*w],[ps[-1][0],ps[-1][1]],[x+np.sin(ang)*w,y-np.cos(ang)*w]]),C(.17,.12,.08)); return ps
    # 枝は下から上へ伸びる
    X,Y=512,1010; main=[(X+np.sin(t*3)*10,Y-t*940,-np.pi/2) for t in np.linspace(0,1,60)]
    for i in range(5,56,3):
        t=i/60; x,y,_=main[i]
        for s in(-1,1): twig(x,y,-np.pi/2+s*R.uniform(.75,1.0),(430*(1-t)**.8+70)*R.uniform(.8,1.05),3)
    twig(X,Y,-np.pi/2,930,6)
    def broad(x,y,ang,L,col):
        W_=L*.30; pol(leaf(x+np.cos(ang)*L/2,y+np.sin(ang)*L/2,L,W_,ang),col); 
        pol(leaf(x+np.cos(ang)*L/2+np.sin(ang)*W_*.4,y+np.sin(ang)*L/2-np.cos(ang)*W_*.4,L*.92,W_*.5,ang),col*1.13)
        pol(leaf(x+np.cos(ang)*L/2,y+np.sin(ang)*L/2,L*.96,1.0,ang),col*1.5)
    for _ in range(26):
        y0=R.uniform(120,500); an=-np.pi/2+R.uniform(-1.15,1.15)*(1.1-.5*(500-y0)/400); L=R.uniform(70,190); x0=1280+R.normal(0,8)
        x1=np.clip(x0+np.cos(an)*L,1075,1485); y1=max(50,y0+np.sin(an)*L); pol(np.array([[x0-2.5,y0],[x1,y1],[x0+2.5,y0]]),C(.2,.15,.09))
        for t in np.linspace(.15,1,9):
            col=mix(C(.11,.18,.05),C(.24,.33,.10),np.array(R.random())); xx=x0+(x1-x0)*t; yy=y0+(y1-y0)*t; aa=an+R.choice([-1,1])*R.uniform(.3,1.1); L2=R.uniform(28,46)
            ex=xx+np.cos(aa)*L2; ey=yy+np.sin(aa)*L2
            if 1030<ex<1530 and 4<ey<508: broad(xx,yy,aa,L2,col)
    for t in np.linspace(.06,.985,30): # シダ
        y=505-t*495; x=1792+np.sin(t*2.2)*18; LL=205*np.sin(np.pi*(t**.62*.9+.08))**.8+6
        for s in(-1,1):
            an=-np.pi/2+s*(1.25-.5*t); m=max(5,int(LL/8))
            for j in range(m):
                u=j/m; bx=x+np.cos(an)*LL*u; by=y+np.sin(an)*LL*u+u*u*14; l2=(17*(1-u)**.8+4)*(1-.35*t)
                for s2 in(-1,1): pol(leaf(bx+np.cos(an+s2*1.0)*l2/2,by+np.sin(an+s2*1.0)*l2/2,l2,3.4,an+s2*1.0,0,6),mix(C(.12,.19,.05),C(.27,.36,.12),np.array(R.random()*.6+.4*u)))
            pol(np.array([[x,y-1],[x+np.cos(an)*LL,y+np.sin(an)*LL+14],[x,y+1]]),C(.22,.24,.10))
    pol(np.array([[1789,511],[1792+np.sin(2.2)*18,10],[1795,511]]),C(.26,.24,.11))
    for x0,cols,n in((1024,(C(.15,.22,.06),C(.33,.38,.15)),120),(1536,(C(.40,.34,.19),C(.62,.54,.34)),90)):
        for i in range(n):
            q=i/n; x=x0+256+R.normal(0,62); L=R.uniform(230,480)*(1.05-.35*q); b=np.clip((x-x0-256)/190+R.normal(0,.35),-1.1,1.1); t=np.linspace(0,1,10); ang=-np.pi/2+b*t**1.4*1.15
            dx=np.cumsum(np.cos(ang))*L/10; dy=np.cumsum(np.sin(ang))*L/10; w=R.uniform(2.6,5)*(1-t**1.6)+.4
            nx=-np.sin(ang); ny=np.cos(ang); bx=np.clip(x+dx,x0+5,x0+507); by=np.clip(1020+dy,518,1020)
            col=mix(cols[0],cols[1],np.array(R.random()))*(.6+.5*q)
            pol(np.concatenate([np.stack([bx+nx*w,by+ny*w],1),np.stack([bx-nx*w,by-ny*w],1)[::-1]]),col); pol(np.concatenate([np.stack([bx+nx*w,by+ny*w],1),np.stack([bx,by],1)[::-1]]),col*1.16)
    c=cv2.resize(c,(W,H),interpolation=cv2.INTER_AREA).astype(np.float32); a=cv2.resize(a,(W,H),interpolation=cv2.INTER_AREA)
    af=a[...,None]/255.; bg=None; col=c/np.maximum(af,.02); k=(a>90).astype(np.float32)[...,None]; num=col*k; den=k.copy(); fill=col*k
    nb=num.copy(); db=den.copy()
    for s in(2,6,20,60): 
        nb=cv2.GaussianBlur(num,(0,0),s); db=cv2.GaussianBlur(den[...,0],(0,0),s)[...,None]; mis=(fill.sum(-1,keepdims=True)==0)&(db>1e-3); fill=np.where(mis,nb/np.maximum(db,1e-3),fill)
    from PIL import Image
    Image.fromarray(np.dstack([np.clip(fill,0,255).astype(np.uint8),a])).save(O+'foliage.webp',quality=86,method=4,exact=True)
import sys
for f in (sys.argv[1:] or 'sand forest grass rock bark wood straw cloth water foliage'.split()): globals()[f](); print(f,flush=True)
