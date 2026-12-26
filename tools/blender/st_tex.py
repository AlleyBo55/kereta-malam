import bpy,sys,json,numpy as np
D=sys.argv[sys.argv.index("--")+1]
for n in ["palmerah","kebayoran","pondokranji","jurangmangu","sudimara"]:
    try: L=np.load(f"{D}/st_{n}_dn.npy").astype('f'); A=np.load(f"{D}/st_{n}_alb.npy").astype('f')
    except Exception: continue
    q=np.maximum(L*A,0); lit=q.max(2); g=float(np.percentile(lit[lit>1e-4],99.3)); q=np.clip(q/g,0,1); s=np.where(q<.0031308,q*12.92,1.055*q**(1/2.4)-.055); h,w=s.shape[:2]; i=bpy.data.images.new(n,w,h); i.colorspace_settings.name='Non-Color'; i.pixels.foreach_set(np.dstack([s,np.ones((h,w))]).astype('f').ravel()); i.filepath_raw=f"{D}/{n}.jpgsrc.png"; i.file_format='PNG'; i.save(); json.dump(round(g,4),open(f"{D}/{n}.gain.json","w")); print("KRL tex",n,"gain",round(g,3),"mean",round(float(q.mean()),3))
