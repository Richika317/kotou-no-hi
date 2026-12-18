# Poly Haven（CC0）の実写素材を取得し、ゲーム用に軽くまとめる
import json,subprocess,os,cv2,numpy as np,sys
D='/tmp/ph/'; O='assets/'; os.makedirs(D,exist_ok=True); R=np.random.default_rng(5); J={}
def get(u,o):
    if not os.path.exists(o): subprocess.run(['curl','-sf','-m','200','-A','kotou-game/1.0',u,'-o',o],check=True)
    return o
def files(a):
    if a not in J: J[a]=json.load(open(get(f'https://api.polyhaven.com/files/{a}',D+f'f_{a}.json')))
    return J[a]
def tex(a,k,res='2k',flag=cv2.IMREAD_COLOR):
    e=files(a)[k][res]; f='png' if k.lower().endswith('alpha') and 'png' in e else 'jpg' if 'jpg' in e else 'png'; return cv2.imread(get(e[f]['url'],D+f'{a}_{k}_{res}.{f}'),flag)
def webp(n,im,q): cv2.imwrite(O+n+'.webp',im,[cv2.IMWRITE_WEBP_QUALITY,q])
def ground(name,a,size=1024,rot=False,q=76,nq=80,mean=None,sat=1.,con=1.,nor=1.):
    c=tex(a,'Diffuse').astype(np.float32)/255; n=tex(a,'nor_gl').astype(np.float32)/255; h=tex(a,'Displacement') if 'Displacement' in files(a) else None
    h=np.full(c.shape[:2],.5,np.float32) if h is None else h[...,0].astype(np.float32); h=(h-np.percentile(h,1))/(np.percentile(h,99)-np.percentile(h,1)+1e-6); h=np.clip(h,0,1)
    if rot: # 木目を横向きに
        c=cv2.rotate(c,cv2.ROTATE_90_CLOCKWISE); h=cv2.rotate(h,cv2.ROTATE_90_CLOCKWISE); n=cv2.rotate(n,cv2.ROTATE_90_CLOCKWISE); r,g=n[...,2].copy(),n[...,1].copy(); n[...,2]=g; n[...,1]=1-r
    f=lambda x: cv2.resize(x,(size,size),interpolation=cv2.INTER_AREA); c,n,h=f(c),f(n),f(h)
    lin=c**2.2; low=np.stack([cv2.blur(np.pad(lin[...,i],size//2,mode='wrap'),(size//3,)*2)[size//2:-size//2,size//2:-size//2] for i in range(3)],-1); lin*=(lin.mean((0,1))/np.maximum(low,1e-3))**.6   # 大きなむらを抑え、くり返しを目立たなくする
    g=lin.mean(-1,keepdims=True); lin=g+(lin-g)*sat; m=lin.mean((0,1)); lin=m+(lin-m)*con
    if mean is not None: lin*=np.array(mean[::-1],np.float32)/np.maximum(lin.mean((0,1)),1e-4)
    webp(name+'_c',(np.clip(lin,0,1)**(1/2.2)*255+.5).astype(np.uint8),q); o=np.stack([h,(n[...,1]-.5)*nor+.5,(n[...,2]-.5)*nor+.5],-1); webp(name+'_n',(np.clip(o,0,1)*255+.5).astype(np.uint8),nq); print(name,a,(lin.mean((0,1))[::-1]).round(3),flush=True)
def grounds():
    ground('sand','sand_01',mean=(.37,.305,.215)); ground('forest','forest_leaves_03',mean=(.085,.066,.040)); ground('grass','forrest_ground_01',mean=(.088,.092,.040),sat=.85); ground('rock','rock_boulder_dry',mean=(.21,.20,.185),sat=.55,nor=1.2); ground('bark','pine_bark',mean=(.125,.092,.070),sat=.75); ground('wood','rough_wood',rot=True,mean=(.155,.125,.092)); ground('straw','thatch_roof_angled',mean=(.215,.17,.10)); ground('cloth','hessian_230',size=512,mean=(.085,.076,.058),sat=.6)
# ---- 草木
def sprites(a,kd,ka,mina=1500,res='2k'):
    c=tex(a,kd,res); al=tex(a,ka,res,cv2.IMREAD_GRAYSCALE); al=cv2.resize(al,(c.shape[1],c.shape[0])); n,l,s,_=cv2.connectedComponentsWithStats((cv2.dilate(al,np.ones((5,5),np.uint8))>60).astype(np.uint8)); o=[]
    for i in range(1,n):
        x,y,w,h,ar=s[i]
        if ar<mina: continue
        m=(l[y:y+h,x:x+w]==i); o.append((np.dstack([c[y:y+h,x:x+w],np.where(m,al[y:y+h,x:x+w],0)]),(x,y,w,h)))
    return sorted(o,key=lambda q:-q[1][2]*q[1][3])
class Cv:
    def __init__(s,w,h,ss=2): s.s=ss; s.c=np.zeros((h*ss,w*ss,3),np.float32); s.a=np.zeros((h*ss,w*ss),np.float32)
    def paste(s,sp,base,at,ang,L,gain=1.,flip=False,tint=(1,1,1),wide=1.):
        """sp の base（下の中央からの比率）を at に合わせ、上方向を ang（0=上、時計回り）へ、長さ L で貼る"""
        h,w=sp.shape[:2]; k=L/h*s.s; M=np.array([[k*wide*(-1 if flip else 1),0,0],[0,k,0]],np.float64); c,si=np.cos(ang),np.sin(ang); M=np.array([[c,-si],[si,c]])@M[:,:2]; p=M@np.array([base[0]*w,base[1]*h]); A=np.hstack([M,(np.array(at)*s.s-p)[:,None]]); cs=np.array([[0,0],[w,0],[0,h],[w,h]])@A[:,:2].T+A[:,2]; x0,y0=np.floor(cs.min(0)).astype(int)-1; x1,y1=np.ceil(cs.max(0)).astype(int)+2; H,W=s.a.shape; x0,y0=max(0,x0),max(0,y0); x1,y1=min(W,x1),min(H,y1)
        if x1<=x0 or y1<=y0: return
        A[:,2]-=[x0,y0]; q=sp.astype(np.float32); al=q[...,3:]/255; q=np.dstack([q[...,:3]*al,al[...,0]]); st=1/max(k,1e-3)
        if st>1.5: b=int(st)|1; q=cv2.blur(q,(b,b))
        r=cv2.warpAffine(q,A,(x1-x0,y1-y0),flags=cv2.INTER_LINEAR); a=r[...,3:]; s.c[y0:y1,x0:x1]=s.c[y0:y1,x0:x1]*(1-a)+r[...,:3]*gain*np.array(tint[::-1],np.float32); s.a[y0:y1,x0:x1]=s.a[y0:y1,x0:x1]*(1-a[...,0])+a[...,0]
    def line(s,p,q,w0,w1,col):
        p,q=np.array(p,float),np.array(q,float); d=q-p; n=np.array([-d[1],d[0]])/(np.hypot(*d)+1e-6); P=((np.array([p+n*w0,q+n*w1,q-n*w1,p-n*w0]))*s.s*16).astype(np.int32); cv2.fillPoly(s.c,[P],[float(v) for v in col[::-1]],cv2.LINE_AA,4); cv2.fillPoly(s.a,[P],1.,cv2.LINE_AA,4)
    def out(s): f=lambda x: cv2.resize(x,(x.shape[1]//s.s,x.shape[0]//s.s),interpolation=cv2.INTER_AREA); return f(s.c),f(s.a)
def foliage():
    fir=[q for q,b in sprites('fir_sapling_medium','twigs_diff','twigs_alpha') if b[2]>90 and b[3]>110 and b[2]/b[3]<1.5 and b[0]>330][:5]; print('針葉',[q.shape for q in fir])
    lf=[q for q,b in sprites('island_tree_01','leaves_diff','leaves_alpha') if b[3]>200]; print('広葉',[q.shape for q in lf]); fe=[q for q,b in sprites('fern_02','Diffuse','Alpha') if b[3]>500]; print('シダ',[q.shape for q in fe])
    def clumps(k): return [q[:int(q.shape[0]*.85)] for q,b in sprites('grass_medium_01',k,'Alpha',9000,'4k') if b[1]>2950 and b[2]>300 and b[2]/b[3]<3]
    gr=clumps('Diffuse'); dr=clumps('dry_diff'); print('草',[q.shape for q in gr],len(dr))
    P=Cv(1024,1024); X,Y=512,1012
    def twig(x,y,ang,L,front):
        n=max(2,int(L/46)); px,py=x,y
        for i in range(n):
            t=i/n; nx,ny=px+np.sin(ang)*L/n,py-np.cos(ang)*L/n; P.line((px,py),(nx,ny),3.2*(1-t)+1,3.2*(1-t-.5/n)+1,(62,50,38))
            for s in(-1,1): P.paste(fir[R.integers(len(fir))],(.5,.98),(px,py),ang+s*R.uniform(.5,.95),R.uniform(85,125)*(1-.3*t),R.uniform(.75,1.1)*(.8+.3*front),R.random()<.5)
            px,py=nx,ny
        P.paste(fir[0],(.5,.98),(px-np.sin(ang)*25,py+np.cos(ang)*25),ang,R.uniform(110,140),1.05)
    for lay in range(2):
        for i in range(11):
            t=.05+i/11*.86; y=Y-t*930; x=X+np.sin(t*3)*10
            for s in(-1,1): twig(x,y,s*R.uniform(.72,.98),(400*(1-t)**.85+45)*R.uniform(.8,1.02)*(1 if lay else .9),lay)
        P.line((X,Y),(X+3,80),6,1.5,(62,50,38))
    twig(X,Y-200,0,690,1)
    B=Cv(512,512)
    for k in range(17):
        a=R.uniform(-1.05,1.05); L=R.uniform(150,400)*(1-.25*abs(a)); x,y=256.,500.; n=7; pts=[]
        for i in range(n): a2=a*(.35+.65*i/n)+R.normal(0,.06); nx,ny=x+np.sin(a2)*L/n,y-np.cos(a2)*L/n; B.line((x,y),(nx,ny),1.5*(1-i/n)+.6,1.5*(1-(i+1)/n)+.6,(74,62,44)); x,y=nx,ny; pts.append((x,y,a2))
        for i,(x,y,a2) in enumerate(pts[1:]):
            for s in(-1,1,-1,1)[:2 if i<2 else 4]:
                aa=a2+s*R.uniform(.35,1.25); l=R.uniform(52,78)
                if 8<x+np.sin(aa)*l<504 and y-np.cos(aa)*l>6: B.paste(lf[R.integers(len(lf))],(.5,.97),(x,y),aa,l,R.uniform(.7,1.12),R.random()<.5)
    F=Cv(512,512)
    for k,a in enumerate([-.98,.95,-.62,.66,-.3,.34,0]): F.paste(fe[k%len(fe)],(.5,.99),(256+a*14,506),a,(470 if abs(a)<.5 else 420)*R.uniform(.93,1.02),.85+.05*k,k%2==0,(1,1,.95),1.25)
    def tuft(S,g):
        C=Cv(512,512); S=sorted(S,key=lambda q:q.shape[1]/q.shape[0])
        for i,(x,a,L) in enumerate([(190,-.30,200),(325,.30,200),(215,-.14,290),(300,.16,280),(256,0,360),(185,-.2,170),(330,.2,170),(256,.04,230)]): C.paste(S[i%len(S)],(.5,1.),(x,511),a,L,g*(.72+.05*i),i%2==0,(1,1,1),.95)
        return C
    cv=np.zeros((1024,2048,3),np.float32); al=np.zeros((1024,2048),np.float32)
    for C,x,y in((P,0,0),(B,1024,0),(F,1536,0),(tuft(gr,1.22),1024,512),(tuft(dr,1.),1536,512)):
        c,a=C.out(); h,w=a.shape; a[:3]=0; a[:,:3]=0; a[:,-3:]=0; cv[y:y+h,x:x+w]=c; al[y:y+h,x:x+w]=a
    al=np.clip(al,0,1); col=cv/np.maximum(al,.02)[...,None]; k=(al>.35).astype(np.float32)[...,None]; fill=col*k
    for s in(2,6,20,60): nb=cv2.GaussianBlur(col*k,(0,0),s); db=cv2.GaussianBlur(k[...,0],(0,0),s)[...,None]; mis=(fill.sum(-1,keepdims=True)==0)&(db>1e-3); fill=np.where(mis,nb/np.maximum(db,1e-3),fill)
    from PIL import Image; Image.fromarray(np.dstack([np.clip(fill,0,255).astype(np.uint8)[...,::-1],(al*255).astype(np.uint8)])).save(O+'foliage.webp',quality=84,method=4,exact=True)
    b=np.array([190,170,150],np.float32); cv2.imwrite('shots/fol.jpg',np.clip(cv2.resize(fill*al[...,None]+b*(1-al[...,None]),(1600,800))[:,800:],0,255).astype(np.uint8))
def models():
    for a,n in(('namaqualand_boulder_02','bould1'),('namaqualand_boulder_05','bould2'),('treasure_chest','chest')):
        d=D+a+'/'; os.makedirs(d+'textures',exist_ok=True); g=files(a)['gltf']['1k']['gltf']; get(g['url'],d+a+'.gltf')
        for k,v in g['include'].items(): get(v['url'],d+k)
        c=tex(a,'Diffuse','1k'); m=tex(a,'nor_gl','1k'); m[...,0]=128; webp(n+'_c',c,78); webp(n+'_n',m,80)
for f in (sys.argv[1:] or ['grounds','foliage','models']): globals()[f]()
