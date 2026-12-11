# Pack raw binary files into lossless RGB PNGs (3 bytes per pixel) so they can be served as images.
import sys, os, numpy as np
from PIL import Image
for p in sys.argv[1:]:
    b=np.fromfile(p,dtype=np.uint8); n=len(b)
    hdr=np.frombuffer(np.uint32(n).tobytes(),dtype=np.uint8)
    data=np.concatenate([hdr,np.zeros(2,np.uint8),b])  # 6-byte header: length + pad
    w=1024; px=-(-len(data)//3); h=-(-px//w)
    buf=np.zeros(w*h*3,np.uint8); buf[:len(data)]=data
    Image.fromarray(buf.reshape(h,w,3),'RGB').save(p+'.png',optimize=True)
    os.remove(p); print(p, n, '->', os.path.getsize(p+'.png'))
