# Repaints the homepage hero layers: python3 scripts/paint-art.py public/art  (needs numpy, scipy, pillow)
import numpy as np, sys, math, random
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
W,H=2400,1500
rng=np.random.default_rng(7); random.seed(7)
def noise(h,w,scale,seed):
    r=np.random.default_rng(seed); g=r.random((int(h/scale)+4,int(w/scale)+4)).astype(np.float32)
    z=zoom(g,scale,order=3)
    return z[:h,:w]
def fbm(h,w,scale,seed,oct=5):
    s=0;a=1;t=0
    for i in range(oct):
        sc=max(scale/2**i,1.5); s=s+a*noise(h,w,sc,seed+i*31); t+=a; a*=.55
    return s/t
def hexc(c): return np.array([int(c[i:i+2],16) for i in (1,3,5)],np.float32)
def mix(a,b,t): return a+(b-a)*t[...,None]
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def grad(stops,h=H,w=W):
    y=np.linspace(0,1,h); p=[s[0] for s in stops]
    c=np.stack([np.interp(y,p,[hexc(s[1])[i] for s in stops]) for i in range(3)],1)
    return np.repeat(c[:,None,:],w,1).astype(np.float32)
YY,XX=np.mgrid[0:H,0:W].astype(np.float32)
WX=(fbm(H,W,120,101)-.5)*2; WY=(fbm(H,W,120,202)-.5)*2
def warp(a,amt):
    return map_coordinates(a,[YY+WY*amt,XX+WX*amt],order=1,mode='nearest')
def brush(rgb,amt=5):
    fx=(fbm(H,W,11,303,3)-.5)*2*amt; fy=(fbm(H,W,11,404,3)-.5)*2*amt
    return np.stack([map_coordinates(rgb[...,i],[YY+fy,XX+fx],order=1,mode='nearest') for i in range(rgb.shape[2])],2)
def grain(rgb,k=1.0):
    g=(noise(H,W,2,9)-.5)*12+(noise(H,W,5,10)-.5)*9
    return np.clip(rgb+(g*k)[...,None],0,255)
def save(rgb,a,name,w=2400,q=82):
    arr=np.dstack([rgb,a*255]) if a is not None else rgb
    im=Image.fromarray(np.clip(arr,0,255).astype(np.uint8))
    im=im.resize((w,int(w*H/W)),Image.LANCZOS); im.save(name,quality=q,method=6)

PAL={
 'day':dict(sky=[(0,'#2f5f6b'),(.3,'#5d8f93'),(.52,'#a9c2b4'),(.66,'#efdcb4'),(1,'#f3d9a8')],
   cl=('#6f8a94','#c9c3b4','#fff1d4'),sun=(.22,.56,'#ffe2a6'),
   ridges=['#8fa9aa','#6d9090','#4f7670','#5d7448','#73803f'],mist='#e9e0c6',
   leaf=('#17302c','#2f4a33','#5f6f33','#a79a47','#e3c570'),bark=('#231b16','#5a4230','#a9845a'),
   grass=('#263b24','#4d5f2a','#8a8a38','#d2b45a'),flower=['#efe6cf','#d9a441','#b9553a'],water=('#7fa6a6','#f4deac')),
 'night':dict(sky=[(0,'#070d14'),(.3,'#10222d'),(.55,'#1f3b45'),(.68,'#45605f'),(1,'#56706a')],
   cl=('#14252f','#304a55','#93a8a6'),sun=(.64,.12,'#dfe8d8'),
   ridges=['#35525a','#28434a','#1d3538','#182c26','#152619'],mist='#6b8584',
   leaf=('#050c0d','#0c1a19','#162a23','#2b4236','#6f8468'),bark=('#070707','#17150f','#4a4c40'),
   grass=('#08100b','#111f14','#24361f','#5f7048'),flower=['#9fb0a6','#8d8a5c','#6d5a55'],water=('#2b4a55','#b9ccc0')),
}

def sky(P,night):
    rgb=grad(P['sky'])
    sx,sy,sc=P['sun']; d=np.hypot((XX-sx*W),(YY-sy*H)*1.3)
    rgb=mix(rgb,hexc(sc),np.exp(-(d/520)**2)*(.75 if not night else .25))
    if night:
        r=np.random.default_rng(3); st=np.zeros((H,W),np.float32)
        for _ in range(1500):
            x,y=r.integers(2,W-2),r.integers(2,int(H*.6)); st[y,x]=r.random()**3*255
        st=gaussian_filter(st,.8)*2.6
        rgb=mix(rgb,hexc('#eef2e4'),np.clip(st/255,0,1))
    # streaked high cloud
    s=zoom(fbm(H//6+2,W//24+2,9,71),(6,24),order=3)[:H,:W]; s=warp(s,60)
    rgb=mix(rgb,hexc(P['cl'][2]),smooth(.52,.8,s)*smooth(.78,.4,YY/H)*(.35 if not night else .18))
    rgb=brush(rgb,6)
    if night:
        md=np.hypot(XX-sx*W,YY-sy*H)
        moon=smooth(48,44,md)*(1-.18*smooth(.45,.65,fbm(H,W,26,55)))
        rgb=mix(rgb,hexc('#f1ecd6'),moon)
    return grain(rgb)

def clouds(P,seed):
    r=np.random.default_rng(seed)
    hf=np.zeros((H,W),np.float32)
    def bank(cx,base,width,height,n):
        for _ in range(n):
            u=r.uniform(-1,1); x=cx+u*width/2
            top=height*(1-u*u)**.6
            rad=r.uniform(.16,.38)*height*(1-.45*abs(u))+10
            y=base-r.uniform(0,max(top-rad,1))
            x0,x1=int(max(x-rad,0)),int(min(x+rad+1,W)); y0,y1=int(max(y-rad,0)),int(min(y+rad+1,H))
            if x1<=x0 or y1<=y0: continue
            z=rad*rad-(XX[y0:y1,x0:x1]-x)**2-(YY[y0:y1,x0:x1]-y)**2
            z=np.sqrt(np.clip(z,0,None))
            z*=smooth(base+25,base-35,YY[y0:y1,x0:x1])
            hf[y0:y1,x0:x1]=np.maximum(hf[y0:y1,x0:x1],z)
    bank(1700,820,1300,520,330); bank(330,610,760,270,160); bank(1020,330,520,130,80); bank(2260,400,430,190,80); bank(900,900,900,130,120)
    hf=warp(hf,34)
    det=fbm(H,W,60,seed+5,5)-.5; fine=fbm(H,W,18,seed+9,4)-.5
    body=smooth(0,26,hf)
    h2=gaussian_filter(hf,11)+det*42*body+fine*7*body
    dy,dx=np.gradient(h2)
    nz=1/np.sqrt(dx*dx+dy*dy+1); lit=np.clip((dx*.45+dy*.6+.55)*nz,0,1)
    broad=gaussian_filter(hf,45); by,bx=np.gradient(broad)
    big=np.clip(.5+(bx*.5+by*.9)*.55,0,1)
    t=np.clip(lit*.5+big*.65,0,1)
    a,b,c=map(hexc,P['cl'])
    rgb=np.where((t<.55)[...,None],mix(np.broadcast_to(a,(H,W,3)),b,smooth(.1,.55,t)),mix(np.broadcast_to(b,(H,W,3)),c,smooth(.55,.95,t)))
    alpha=np.clip(smooth(0,70,gaussian_filter(hf,5)+det*46+fine*12),0,1)*.96
    alpha=gaussian_filter(alpha,1.4)
    out=grain(brush(gaussian_filter(rgb,(1.5,1.5,0)),4),.7); al=brush(alpha[...,None],7)[...,0]
    return out,al

def ridge_line(base,amp,scale,seed):
    n=fbm(8,W,scale,seed,6)[3]
    n=(n-n.mean())/(n.std()+1e-6)
    return base+n*amp*.45

def hills(P,night):
    canvas=Image.new('RGBA',(W,H),(0,0,0,0))
    col=[hexc(c) for c in P['ridges']]; mist=hexc(P['mist']); light=hexc(P['leaf'][4])
    specs=[(850,120,420,11),(940,95,360,12),(1040,80,330,13),(1160,70,520,14),(1300,55,600,15)]
    for i,(base,amp,sc,seed) in enumerate(specs):
        line=ridge_line(base,amp,sc,seed)
        depth=(YY-line[None,:])
        a=smooth(-1.5,1.5,depth)
        tex=fbm(H,W,90,seed+40); fold=zoom(fbm(H//2+2,W//8+2,14,seed+50),(2,8),order=3)[:H,:W]
        rgb=np.broadcast_to(col[i],(H,W,3)).astype(np.float32)
        rgb=mix(rgb,light,smooth(.5,.8,warp(fold,50))*smooth(260,0,depth)*(.42 if i>1 else .2))
        rgb=mix(rgb,col[i]*.55,smooth(.5,.25,tex)*.6)
        rgb=mix(rgb,mist,smooth(40,230,depth)*(.8-.15*i))
        layer=Image.fromarray(np.dstack([brush(rgb,4),a*255]).clip(0,255).astype(np.uint8),'RGBA')
        d=ImageDraw.Draw(layer)
        r=random.Random(seed)
        forest=fbm(H,W,170,seed+80)
        count=[2600,3200,3000,2200,700][i]; size=[5,9,14,22,30][i]
        pts=[]
        while len(pts)<count:
            x=r.uniform(0,W); y=line[int(x)]+abs(r.gauss(0,1))*[40,50,60,75,60][i]
            if y<H and forest[int(y),int(x)]>.49: pts.append((y,x))
        for y,x in sorted(pts):
            s=size*r.uniform(.6,1.35)
            base_c=col[i]*r.uniform(.55,.85)
            conifer=r.random()<(.6 if i<2 else .25)
            for k in range(14 if i>1 else 6):
                u=k/(13 if i>1 else 5)
                if conifer:
                    px=x+r.uniform(-1,1)*s*.45*u; py=y-s*1.7*(1-u)
                else:
                    ang=r.uniform(0,6.28); q=r.random()**.5
                    px=x+math.cos(ang)*q*s*.75; py=y-s*.6+math.sin(ang)*q*s*.65
                li=max(0,((x-px)+(y-s*.6-py))/(s*1.4))
                c=base_c+(light-base_c)*min(li*(.5 if i>1 else .22),1)
                rr=s*r.uniform(.18,.34)
                d.ellipse([px-rr,py-rr*.8,px+rr,py+rr*.8],fill=tuple(int(v) for v in np.clip(c,0,255))+(255,))
        la=np.array(layer); la[...,3]=np.minimum(la[...,3],(smooth(-size*2.2,-size*.5,depth)*255).astype(np.uint8))
        canvas.alpha_composite(Image.fromarray(la,'RGBA'))
        if i==2:  # river in the valley
            wm=Image.new('L',(W,H),0); wd=ImageDraw.Draw(wm)
            L=[];R=[]
            for k in range(101):
                u=k/100; y=1105+u*330
                x=1120+math.sin(u*6.2+.6)*(70+260*u)-200*u
                hw=4+150*u**1.8; L.append((x-hw,y)); R.append((x+hw,y))
            wd.polygon(L+R[::-1],fill=255)
            river=(np.array(wm).astype(np.float32)/255)
        if i==4:
            pass
    arr=np.array(canvas).astype(np.float32)
    # river with reflected light
    w1,w2=map(hexc,P['water'])
    rip=zoom(fbm(H//3+2,W//40+2,5,91),(3,40),order=3)[:H,:W]
    wrgb=mix(np.broadcast_to(w1,(H,W,3)),w2,smooth(.45,.75,rip))
    wa=gaussian_filter(warp(river,26),1.5)
    arr[...,:3]=arr[...,:3]*(1-wa[...,None])+wrgb*wa[...,None]
    # meadow strokes
    im=Image.fromarray(arr.clip(0,255).astype(np.uint8),'RGBA'); d=ImageDraw.Draw(im); r=random.Random(5)
    g=[hexc(c) for c in P['grass']]; patch=fbm(H,W,140,77)
    for _ in range(46000):
        x=r.uniform(0,W); y=r.uniform(1180,H)
        if wa[int(y),int(x)]>.2: continue
        k=(y-1180)/320; p=patch[int(y),int(x)]
        t=min(max((p-.35)*3.2+r.uniform(-.5,.5),0),2.999); c=g[int(t)]+(g[int(t)+1]-g[int(t)])*(t%1)
        ln=3+26*k*r.uniform(.4,1)
        d.line([(x,y),(x+r.uniform(-.35,.35)*ln,y-ln)],fill=tuple(int(v) for v in c)+(int(110+120*k),),width=1+int(k*2))
    out=np.array(im).astype(np.float32)
    return grain(out[...,:3]),out[...,3]/255

def foreground(P,night):
    S=1
    im=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(im); r=random.Random(21)
    bark=[hexc(c) for c in P['bark']]; leaf=[hexc(c) for c in P['leaf']]
    def T(c,a=255): return tuple(int(v) for v in np.clip(c,0,255))+(a,)
    tips=[]
    def limb(x,y,ang,ln,wd,depth):
        pts=[(x,y)]
        a=ang
        for i in range(6):
            a+=r.uniform(-.16,.16); x+=math.cos(a)*ln/6; y+=math.sin(a)*ln/6; pts.append((x,y))
        for i in range(6):
            w0=wd*(1-i/6*.45)
            (x0,y0),(x1,y1)=pts[i],pts[i+1]
            d.line([pts[i],pts[i+1]],fill=T(bark[0]),width=max(int(w0),1))
            d.ellipse([x1-w0/2,y1-w0/2,x1+w0/2,y1+w0/2],fill=T(bark[0]))
            if w0>10:
                nx,ny=-(y1-y0),(x1-x0); n=math.hypot(nx,ny) or 1; nx/=n;ny/=n
                if nx>0: nx,ny=-nx,-ny
                for _ in range(int(w0*1.6)):
                    o=r.uniform(-.48,.48)*w0; u=r.random()
                    px=x0+(x1-x0)*u+nx*o; py=y0+(y1-y0)*u+ny*o
                    t=max(0,min(1,o/w0+.5+r.uniform(-.25,.25)))
                    c=bark[0]+(bark[1]-bark[0])*min(t*1.6,1) if t<.72 else bark[1]+(bark[2]-bark[1])*(t-.72)/.28
                    d.line([(px,py),(px+(x1-x0)*.22,py+(y1-y0)*.22)],fill=T(c),width=r.choice([2,3,4]))
        if depth>0:
            for k in range(3 if depth>2 else 2):
                j=r.choice([3,4,6,6])
                limb(pts[j][0],pts[j][1],a+r.uniform(-1.0,1.0)-.08,ln*r.uniform(.6,.8),wd*(1-j/6*.45)*.72,depth-1)
        else: tips.append(pts[-1])
        if depth==1: tips.append(pts[-1])
    limb(2230,1530,-1.66,460,112,4)
    limb(2195,1010,-2.3,250,40,2)
    limb(2215,900,-.9,300,40,2)
    lobes=[(2250,230,330,250),(2040,400,270,190),(2330,520,240,200),(2070,190,210,160),(1900,500,170,120),(2130,620,200,120),(2390,100,230,200)]
    clumps=[]
    for lx,ly,rx,ry in lobes:
        for _ in range(int(rx*ry/1500)):
            a=r.uniform(0,6.28); q=r.random()**.5
            clumps.append((lx+math.cos(a)*q*rx,ly+math.sin(a)*q*ry,r.uniform(34,72)))
    clumps+=[(x,y,r.uniform(30,55)) for x,y in tips if y<800 and x>1800]
    # interior mass first, then lit clumps from top to bottom
    for lx,ly,rx,ry in lobes:
        for _ in range(int(rx*ry/45)):
            a=r.uniform(0,6.28); q=r.random()**.5*.85
            x=lx+math.cos(a)*q*rx; y=ly+math.sin(a)*q*ry; l=r.uniform(9,16)
            d.ellipse([x-l,y-l*.55,x+l,y+l*.55],fill=T(leaf[0]+(leaf[1]-leaf[0])*r.random(),235))
    clumps.sort(key=lambda c:c[1]+r.uniform(-130,130),reverse=True)
    for cx,cy,R in clumps:
        high=max(0,min(1,(750-cy)/750))*.45+max(0,min(1,(2350-cx)/600))*.35
        for _ in range(int(R*R*.085)):
            a=r.uniform(0,6.28); q=abs(r.gauss(0,.62))
            x=cx+math.cos(a)*q*R*1.25; y=cy+math.sin(a)*q*R*.85
            li=((cx-x)/R*.45+(cy-y)/R*.8)*.5+.12+high*.65+r.uniform(-.2,.2)
            t=max(0,min(li,1))*3.999; c=leaf[int(t)]+(leaf[int(t)+1]-leaf[int(t)])*(t%1)
            l=r.uniform(6,12); w=l*.42; th=r.uniform(-.8,.8)+.55
            ux,uy=math.cos(th),math.sin(th)
            d.polygon([(x-ux*l,y-uy*l),(x-uy*w,y+ux*w),(x+ux*l,y+uy*l),(x+uy*w,y-ux*w)],fill=T(c))
    # limbs showing through the gaps
    for x,y,a,ln,wd in [(2225,830,-1.95,230,26),(2240,760,-1.15,200,20)]:
        limb(x,y,a,ln,wd,0)
    # bank and grasses
    def ground(x): return 1420-70*math.exp(-((x-2250)/420)**2)-55*math.exp(-((x-60)/330)**2)+12*math.sin(x/97)
    d.polygon([(0,H)]+[(x,ground(x)+18) for x in range(0,W+20,20)]+[(W,H)],fill=T(hexc(P['grass'][0])))
    g=[hexc(c) for c in P['grass']]
    for i in range(15000):
        x=r.uniform(0,W); base=ground(x)+r.uniform(0,110)
        edge=max(math.exp(-((x-2250)/520)**2),math.exp(-((x-80)/400)**2))
        ln=r.uniform(14,45)+edge*r.uniform(0,115)
        bend=r.uniform(-.45,.55)*ln
        t=min(max(r.gauss(.9,.7)+(0.7 if ln>90 else 0),0),2.999); c=g[int(t)]+(g[int(t)+1]-g[int(t)])*(t%1)
        d.line([(x,base),(x+bend*.3,base-ln*.6),(x+bend,base-ln)],fill=T(c),width=r.choice([1,2,2,3]),joint='curve')
    for i in range(520):
        x=r.choice([r.gauss(150,200),r.gauss(2050,260)]); y=ground(x)-r.uniform(-60,75)
        c=hexc(r.choice(P['flower'])); s=r.uniform(2.5,6)
        d.line([(x,y),(x+r.uniform(-6,6),y+r.uniform(25,60))],fill=T(g[1]),width=2)
        for k in range(6):
            a=k*1.047+r.random()
            px,py=x+math.cos(a)*s,y+math.sin(a)*s*.7
            d.ellipse([px-s*.6,py-s*.45,px+s*.6,py+s*.45],fill=T(c*r.uniform(.85,1.05)))
        d.ellipse([x-s*.35,y-s*.3,x+s*.35,y+s*.3],fill=T(bark[2]))
    out=np.array(im).astype(np.float32)
    rgb=brush(out[...,:3],2.5); a=brush(out[...,3:],2.5)[...,0]/255
    return grain(rgb,.7),a

out=sys.argv[1]
for name,P in PAL.items():
    n=name=='night'
    s=sky(P,n); c,ca=clouds(P,7)
    if n: ca*=.8
    h,ha=hills(P,n); f,fa=foreground(P,n)
    save(s,None,f'{out}/sky-{name}.webp'); save(c,ca,f'{out}/clouds-{name}.webp')
    save(h,ha,f'{out}/hills-{name}.webp'); save(f,fa,f'{out}/trees-{name}.webp')
    pass
    print(name,flush=True)
