import math, os, subprocess, numpy as np
from PIL import Image
Z=15
WORK=os.environ.get("JH_WORK",os.path.join(os.path.dirname(os.path.abspath(__file__)),".work")); os.makedirs(os.path.join(WORK,"tiles"),exist_ok=True)
def t(lat,lon):
    n=2**Z; x=(lon+180)/360*n; y=(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n; return x,y
S,N,W,E=43.576,43.608,-110.892,-110.818  # east edge extended to Teton Village (base area)
x0,y0=t(N,W); x1,y1=t(S,E)
tx=range(int(x0),int(x1)+1); ty=range(int(y0),int(y1)+1)
print(len(tx),len(ty))
rows=[]
for y in ty:
    r=[]
    for x in tx:
        p=os.path.join(WORK,"tiles",f"{Z}_{x}_{y}.png")
        if not os.path.exists(p):
            subprocess.run(["curl","-s","-o",p,f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png"],check=True)
        a=np.asarray(Image.open(p).convert("RGB")).astype(np.float64)
        r.append(a[...,0]*256+a[...,1]+a[...,2]/256-32768)
    rows.append(np.hstack(r))
H=np.vstack(rows)
# crop to bbox in pixel coords
px0=int((x0-tx[0])*256); py0=int((y0-ty[0])*256); px1=int((x1-tx[0])*256); py1=int((y1-ty[0])*256)
H=H[py0:py1,px0:px1]
print(H.shape,H.min(),H.max())
np.save(os.path.join(WORK,"h_raw.npy"),H)
i=np.unravel_index(H.argmax(),H.shape); print("max at",i)
# meters per pixel
mpp=156543.03392*math.cos(math.radians((S+N)/2))/2**Z; print("mpp",mpp, "size m",H.shape[1]*mpp,H.shape[0]*mpp)
# tram top check
for name,la,lo in [("tram",43.5972,-110.8706),("corbets",43.5961,-110.8681)]:
    X,Y=t(la,lo); print(name,H[int((Y-ty[0])*256)-py0,int((X-tx[0])*256)-px0])
