"""python3 prep.py fill|encode <bakedir> <outdir> [station...]   (Blender's own Python has numpy)
fill: closes the gaps between light map islands before denoising. encode: writes the pictures and the light volumes."""
import sys, os, json, numpy as np
mode,D,O=sys.argv[1:4]; names=sys.argv[4:] or ['palmerah','kebayoran','pondokranji','jurangmangu','sudimara']; os.makedirs(O,exist_ok=True)
def down(q,w):
    h=lambda a:a[0::2,0::2]+a[1::2,0::2]+a[0::2,1::2]+a[1::2,1::2]
    return h(q),h(w)
def fill(q):
    w=(q.sum(2)>1e-5).astype('f'); P=[(q*w[...,None],w)]
    while P[-1][1].shape[0]>3 and P[-1][1].shape[0]%2==0: P.append(down(*P[-1]))
    q0,w0=P[-1]; cur=q0/np.maximum(w0,1e-6)[...,None]
    for a,b in P[-2::-1]:
        up=cur.repeat(2,0).repeat(2,1); cur=np.where((b>1e-6)[...,None],a/np.maximum(b,1e-6)[...,None],up)
    return cur
def ppm(f,q): h,w=q.shape[:2]; open(f,'wb').write(b'P6\n%d %d\n255\n'%(w,h)+np.clip(q*255+.5,0,255).astype('u1').tobytes())
for n in names:
    J=json.load(open(f'{D}/{n}.json')); M={}
    for s in J:
        f=f'{D}/st_{n}_{s}'
        if mode=='fill': np.save(f+'_f.npy',fill(np.load(f+'.npy')).astype('f4')); continue
        q=np.load(f+'_f_dn.npy').astype('f'); q=np.maximum(q,0); raw=np.load(f+'.npy'); lit=raw.sum(2)>1e-5; r=float(np.clip(np.percentile(q[lit].max(1),99.5),.2,6)); e=np.sqrt(np.clip(q/r,0,1))[::-1]
        ppm(f'{O}/pf-{n}-{s}.ppm',e); h=q.shape[0]//2; ppm(f'{O}/pf-{n}-{s}_s.ppm',np.sqrt(np.clip(q.reshape(h,2,h,2,3).mean((1,3))/r,0,1))[::-1])
        v=np.maximum(np.load(f'{D}/{n}_{s}_vol.npy').astype('f'),0); a=v.mean(0); L=v@np.array([.21,.72,.07],'f'); d=lambda i:(L[i]-L[i+1])/np.maximum(L[i]+L[i+1],1e-5)
        dirs=np.stack([d(0),d(4),-d(2)],-1); vr=float(np.percentile(a.max(-1),99.7)); V=np.full((2,)+a.shape[:3]+(4,),255,'u1'); V[0,...,:3]=np.sqrt(np.clip(a/vr,0,1))*255+.5; V[1,...,:3]=np.clip(dirs*.5+.5,0,1)*255+.5
        V.tofile(f'{O}/{n}_{s}.vol'); M[s]=dict(range=r,vrange=vr,size=[a.shape[2],a.shape[1],a.shape[0]]); print(n,s,'light',round(r,3),'mean',round(float(q[lit].mean()),4),'volume',round(vr,3))
    if mode=='encode':
        for k,s in enumerate(x for x in J if os.path.exists(f'{D}/{n}_{x}_pano.npy')):
            p=np.load(f'{D}/{n}_{s}_pano.npy'); ppm(f'{O}/pf-{n}-{s}-env.ppm',np.sqrt(np.clip(p/4,0,1))[::-1])
        json.dump(M,open(f'{O}/{n}.light.json','w'))
