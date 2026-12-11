import math, os, json, subprocess, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
HERE=os.path.dirname(os.path.abspath(__file__))
WORK=os.environ.get("JH_WORK",os.path.join(HERE,".work")); os.makedirs(os.path.join(WORK,"tiles12"),exist_ok=True)
OUT=os.path.join(HERE,"..","..","public","map")
S,N,W,E=43.576,43.608,-110.892,-110.818  # east edge extended to Teton Village (base area)
H=np.load(os.path.join(WORK,"h_raw.npy"))
rows,cols=H.shape
mpp_x=( (E-W)/360*40075016.7*math.cos(math.radians((S+N)/2)) )/cols
mpp_y=((N-S)/360*40007863)/rows
# world frame is fixed to the first map version (centre of the original upper-mountain grid), so that
# coordinates stay stable when the grid grows; the grid shares its NW corner with that version.
mpp_x,mpp_y=3.4620217750488624,3.4526742610567935
ORIGIN_X,ORIGIN_Z=1211*mpp_x/2,1030*mpp_y/2     # grid metres from the NW corner to world (0,0)
ORIGIN_LAT,ORIGIN_LON=43.592,-110.866
print("cell m",mpp_x,mpp_y)
# --- smooth: heavier blur on artefact-prone gentle terrain, lighter on cliffs
h1=gaussian_filter(H,2.0); h3=gaussian_filter(H,3.5)
gy,gx=np.gradient(h3,mpp_y,mpp_x); slope=np.degrees(np.arctan(np.hypot(gx,gy)))
w=np.clip((slope-30)/20,0,1)  # steep -> keep detail
h=h3*(1-w)+h1*w
np.save(os.path.join(WORK,"h_smooth.npy"),h)
import importlib.util
_spec=importlib.util.spec_from_file_location("features",os.path.join(os.path.dirname(os.path.abspath(__file__)),"features.py"))
FEAT=importlib.util.module_from_spec(_spec); _spec.loader.exec_module(FEAT)
h,FM,FEATS,FX=FEAT.build(h)
_spec=importlib.util.spec_from_file_location("village",os.path.join(os.path.dirname(os.path.abspath(__file__)),"village.py"))
VIL=importlib.util.module_from_spec(_spec); _spec.loader.exec_module(VIL)
h,VM,VILLAGE=VIL.build(h,FEAT.ll2px,mpp_x,mpp_y,ORIGIN_X,ORIGIN_Z)
json.dump(VILLAGE,open(f"{OUT}/village.json","w"),separators=(',',':'))
Image.fromarray((np.clip(np.dstack([VM['road'],VM['path'],np.maximum(VM['lot'],VM['building'])]),0,1)*255).astype(np.uint8)).save(f"{OUT}/ground.png")
gy,gx=np.gradient(h,mpp_y,mpp_x)
slope=np.degrees(np.arctan(np.hypot(gx,gy)))
# world: x east, z south, y up. gy is d/drow (south) 
n=np.dstack([-gx,np.ones_like(h),-gy]); n/=np.linalg.norm(n,axis=2,keepdims=True)
Image.fromarray(((n*0.5+0.5)*255+0.5).astype(np.uint8)).save(f"{OUT}/normal.png")
hmin,hmax=float(h.min())-5,float(h.max())+5
q=((h-hmin)/(hmax-hmin)*65535).round().astype('<u2'); q.tofile(f"{OUT}/height.bin")
# --- masks
rng=np.random.default_rng(7)
def fnoise(shape,sig,seed):
    r=np.random.default_rng(seed).standard_normal(shape); g=gaussian_filter(r,sig); return (g-g.mean())/g.std()
conc=h-gaussian_filter(h,25)          # + ridge, - gully
rockN=fnoise(h.shape,4,1)*0.5+fnoise(h.shape,12,2)*0.5
rock=np.clip((slope-41+rockN*4 + np.clip(conc,0,20)*0.3)/12,0,1)
rock=gaussian_filter(rock,2.2)
rock=np.maximum(rock,FM['walls']*1.6)
rock=np.clip((rock-0.12)/0.88,0,1)
rock=np.maximum(rock,np.clip(FM['walls']*1.2,0,1))
ao=np.clip(0.5+conc/30,0,1)
clump=fnoise(h.shape,10,3)*0.6+fnoise(h.shape,35,4)*0.8+fnoise(h.shape,3,5)*0.25
treeline=np.clip((3010-h)/220,0,1)
dens=treeline*np.clip((38-slope)/10,0,1)*np.clip(clump+0.35,0,1)*(1-rock)
dens*=np.clip(1-np.clip(conc,0,99)/25,0.4,1)   # thinner on ridgetops
dens*=(1-FM['corridor'])*(1-FM['glade']*0.85)*(1-FM['lift'])
dens*=(1-VM['notrees'])*(1-VM['open']*0.85)
dens=gaussian_filter(dens,1.5)
dens*=(1-FM['corridor']*0.9)*(1-FM['lift'])
Image.fromarray((np.clip(np.dstack([FM["groomed"],FM["corridor"],FM["cat"]]),0,1)*255).astype(np.uint8)).save(f"{OUT}/runs.png")
m=np.dstack([rock,dens,ao]); Image.fromarray((np.clip(m,0,1)*255).astype(np.uint8)).save(f"{OUT}/masks.png")
# --- trees (scatter)
Wm,Hm=cols*mpp_x,rows*mpp_y
def sample(a,x,z):
    return map_coordinates(a,[z/mpp_y,x/mpp_x],order=1,mode='nearest')
cand=200000*6
x=rng.uniform(0,Wm,cand); z=rng.uniform(0,Hm,cand)
d=sample(dens,x,z); keep=rng.uniform(0,1,cand)<d**1.3*0.9
x,z=x[keep],z[keep]
# poisson-ish thinning on 3m grid
key=(x//3.2).astype(np.int64)*100000+(z//3.2).astype(np.int64)
_,idx=np.unique(key,return_index=True); x,z=x[idx],z[idx]
el=sample(h,x,z)
hgt=rng.uniform(9,22,len(x))*np.clip((3080-el)/300,0.35,1)   # krummholz near treeline
rot=rng.uniform(0,6.283,len(x))
print("trees",len(x))
# coordinates relative to centre
cx,cz=ORIGIN_X,ORIGIN_Z
np.stack([x-cx,z-cz,hgt,rot],1).astype('<f4').tofile(f"{OUT}/trees.bin")
# --- rocks
cand=400000
x=rng.uniform(0,Wm,cand); z=rng.uniform(0,Hm,cand)
r=sample(rock,x,z); s=sample(slope,x,z)
keep=(rng.uniform(0,1,cand)< (r*(1-r)*4)**2*0.06 + (r>0.15)*(s<55)*0.004)
x,z=x[keep],z[keep]; sc=rng.lognormal(1.0,0.5,len(x)).clip(1,12)
print("rocks",len(x))
np.stack([x-cx,z-cz,sc,rng.uniform(0,6.283,len(x))],1).astype('<f4').tofile(f"{OUT}/rocks.bin")
# --- far terrain z12
Z=12
def t(lat,lon):
    n2=2**Z; return (lon+180)/360*n2,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n2
clat,clon=ORIGIN_LAT,ORIGIN_LON
R=22000; dlat=R/111320; dlon=R/(111320*math.cos(math.radians(clat)))
fx0,fy0=t(clat+dlat,clon-dlon); fx1,fy1=t(clat-dlat,clon+dlon)
TX=range(int(fx0),int(fx1)+1); TY=range(int(fy0),int(fy1)+1)
big=[]
for y in TY:
    r=[]
    for xx in TX:
        p=os.path.join(WORK,"tiles12",f"{xx}_{y}.png")
        if not os.path.exists(p): subprocess.run(["curl","-s","-o",p,f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{xx}/{y}.png"],check=True)
        a=np.asarray(Image.open(p).convert("RGB")).astype(np.float64); r.append(a[...,0]*256+a[...,1]+a[...,2]/256-32768)
    big.append(np.hstack(r))
B=np.vstack(big)
px0=(fx0-TX[0])*256; py0=(fy0-TY[0])*256; px1=(fx1-TX[0])*256; py1=(fy1-TY[0])*256
FR=768
ys=np.linspace(py0,py1,FR); xs=np.linspace(px0,px1,FR)
F=map_coordinates(gaussian_filter(B,1.0),np.meshgrid(ys,xs,indexing='ij'),order=3)
fmin,fmax=float(F.min())-5,float(F.max())+5
((F-fmin)/(fmax-fmin)*65535).round().astype('<u2').tofile(f"{OUT}/far.bin")
# far masks: forest density for tint
fgy,fgx=np.gradient(F,2*R/FR); fs=np.degrees(np.arctan(np.hypot(fgx,fgy)))
fd=np.clip((2950-F)/250,0,1)*np.clip((F-1990)/60,0.25,1)*np.clip((36-fs)/10,0,1)*np.clip(fnoise(F.shape,3,9)*0.8+0.65,0,1)
frock=np.clip((fs-34)/12,0,1)
fn=np.dstack([-fgx,np.ones_like(F),-fgy]); fn/=np.linalg.norm(fn,axis=2,keepdims=True)
Image.fromarray(((fn*0.5+0.5)*255+0.5).astype(np.uint8)).save(f"{OUT}/far_normal.png")
Image.fromarray((np.dstack([frock,gaussian_filter(fd,1),np.full_like(F,0.5)])*255).astype(np.uint8)).save(f"{OUT}/far_masks.png")
def ll2xz(la,lo):
    return ((lo-W)/(E-W)*Wm-cx, (N-la)/(N-S)*Hm-cz)
def px2xz(c,r): return (c*mpp_x-cx, r*mpp_y-cz)
features=[]
for f in FEATS:
    lx,lz=px2xz(*f["label"])
    features.append({**f,"label":[round(lx,1),round(lz,1)],"path":[[round(a,1) for a in px2xz(*q)] for q in f["path"]]})
tx,tz=px2xz(*FX["anchors"]["tram_top"])
L=[{"name":"Tram Top · Corbet's Cabin","x":round(tx,1),"z":round(tz,1),"type":"summit","conf":"high"}]
for f in features:
    if f["type"]!="lift line" and f["name"] and not f.get("minor"): L.append({"name":f["name"],"x":f["label"][0],"z":f["label"][1],"type":f["type"],"difficulty":f["difficulty"],"conf":f["conf"]})
anch={k:[round(a,1) for a in px2xz(*v)] for k,v in FX["anchors"].items()}
P=lambda q:[round(a,1) for a in px2xz(*q)]
lifts={k:{**v,"bottom":P(v["bottom"]),"top":P(v["top"]),"pylons":[P(q) for q in v["pylons"]]} for k,v in FX["lifts"].items()}
json.dump({"source":"OpenStreetMap (© OpenStreetMap contributors, ODbL) fitted to the DEM","anchors":anch,"lifts":lifts,"features":features},open(f"{OUT}/features.json","w"))
meta={"width":cols,"height":rows,"sizeX":Wm,"sizeZ":Hm,"x0":-cx,"z0":-cz,"hmin":hmin,"hmax":hmax,
      "bbox":{"south":S,"north":N,"west":W,"east":E},
      "far":{"res":FR,"size":2*R,"hmin":fmin,"hmax":fmax},
      "landmarks":L,"source":"AWS Terrain Tiles (Terrarium; USGS 3DEP in the US), zoom 15 / 12; runs and lifts: OpenStreetMap (© OpenStreetMap contributors, ODbL)"}
json.dump(meta,open(f"{OUT}/meta.json","w"),indent=1)
print(json.dumps(meta)[:400])
