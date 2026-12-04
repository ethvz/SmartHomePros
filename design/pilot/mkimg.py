"""Before/after pictures for design/pilot/index.html, from tools/sweep/last/look/{before,after}."""
from PIL import Image
import glob, os
L='tools/sweep/last/look'; O='design/pilot/img'
PAIRS=[('1180x820','dash-top'),('1180x820','dash-menu'),('820x1180','dash-top'),('390x844','dash-top'),('844x390','dash-top'),
       ('1180x820','pitch-home'),('1180x820','pitch-menu'),('1180x820','pitch-doorbell'),('820x1180','pitch-home')]
for sz,name in PAIRS:
    b=glob.glob(f'{L}/before/{sz}/*{name}.png')[0]; a=f'{L}/after/{sz}/{name}.png'
    for tag,f in (('b',b),('a',a)):
        im=Image.open(f).convert('RGB'); w=int(sz.split('x')[0]); w=w if w>600 else w*2
        im=im.resize((w,int(im.height*w/im.width)),Image.LANCZOS)
        im.save(f'{O}/{sz}-{name}-{tag}.jpg',quality=84,optimize=True)
print(sum(os.path.getsize(f) for f in glob.glob(O+'/*.jpg'))//1024,'KB',len(glob.glob(O+'/*.jpg')))
