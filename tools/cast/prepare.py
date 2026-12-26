"""Measure the woman from tools/blender/floral.py in the pose she stands in.
Separates her hair, skin and old bodice and writes a dress form for cloth.cpp.
Run with Blender's own Python: <Blender>/python/bin/python3.13 tools/cast/prepare.py
"""
from pathlib import Path
import json, subprocess
import numpy as np
src=Path('.work/floral'); out=Path('.work/cast'); out.mkdir(parents=True,exist_ok=True)
def smooth(x,lo,hi):
    v=np.clip((x-lo)/(hi-lo),0,1); return v*v*(3-2*v)
rig=json.loads((src/'rig.json').read_text())
clip=np.fromfile(out/'motion.raw','<f4').reshape(-1,52,3,4)[0]
png=out/'face.ppm'
if not png.exists(): subprocess.run(['magick',str(src/'Image_0.jpeg'),'-depth','8',str(png)],check=True)
b=png.read_bytes(); image=np.frombuffer(b[-2048*2048*3:],'u1').reshape(2048,2048,3)/255
def load(s):
    raw=np.fromfile(src/f'mesh{s}.raw','u1').reshape(-1,24); tri=np.fromfile(src/f'tris{s}.raw','<u4').reshape(-1,3).astype(int)
    h=raw.view('<i2'); p=h[:,:3]/30000; n=h[:,3:6]/32000; uv=h[:,6:8]/30000
    w=np.zeros((len(p),52)); np.add.at(w,(np.arange(len(p))[:,None],raw[:,16:20]&63),raw[:,20:24]/255)
    m=np.einsum('ij,jkl->ikl',w,clip)
    return p,n,uv,tri,w,np.einsum('ijk,ik->ij',m,np.c_[p,np.ones(len(p))])
def welded(p,tri):
    # UV seams duplicate points. Diffuse over the joined surface.
    _,id=np.unique(np.rint(p*30000).astype(int),axis=0,return_inverse=True); id=id.ravel()
    t=id[tri]; e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); e=np.r_[e,e[:,::-1]]
    return id,e
def diffuse(f,id,e,times,keep=0.):
    n=id.max()+1; c=np.maximum(1,np.bincount(id,minlength=n)); g=np.bincount(id,f,n)/c; g0=g.copy(); d=np.maximum(1,np.bincount(e[:,0],minlength=n))
    for _ in range(times): g=.5*g+.5*np.bincount(e[:,0],g[e[:,1]],n)/d; g=g*(1-keep)+g0*keep
    return g[id]
def solid(f,id,e):
    # Drop specks of either kind: highlights in the hair, shadows on the skin.
    n=id.max()+1; g=np.zeros(n,bool); g[id]=f
    for want in (True,False):
        a=np.arange(n); k=g[e[:,0]]==g[e[:,1]]; x,y=e[k].T
        while True:
            b=a.copy(); np.minimum.at(b,x,a[y]); b=b[b]
            if (b==a).all(): break
            a=b
        size=np.bincount(a,minlength=n)[a]; g=np.where((g==want)&(size<n*.012),~g,g)
    return g[id]
if __name__=='__main__':
    for s in ('','-s'):
        p,n,uv,tri,w,q=load(s); id,e=welded(p,tri)
        px=image[np.clip(((1-uv[:,1])*2047).round().astype(int),0,2047),np.clip((uv[:,0]*2047).round().astype(int),0,2047)]
        px2=image[np.clip((uv[:,1]*2047).round().astype(int),0,2047),np.clip((uv[:,0]*2047).round().astype(int),0,2047)]
        # The archive's V direction: whichever makes the scalp dark.
        top=p[:,1]>.86; px=px if px[top].mean()<px2[top].mean() else px2
        dark=(px[:,0]<.565)&(p[:,1]>.30)&(np.abs(p[:,0])<.2)
        eyes=(p[:,2]>.028)&((np.hypot((np.abs(p[:,0]+.0013)-.034)/.0205,(p[:,1]-.812)/.024)<1)|(p[:,1]<.785)&(np.abs(p[:,0])<.05)&(p[:,1]>.68))
        hair=diffuse(solid(dark&~eyes|(p[:,0]<-.0545)&(p[:,1]>.765)&(p[:,1]<.875)&(p[:,2]>-.01),id,e).astype(float),id,e,4 if s=='' else 2)
        np.savez(out/f'body{s}.npz',p=p,n=n,uv=uv,tri=tri,w=w,q=q,hair=hair,id=id,e=e,px=px)
        print(s,len(p),'hair',(hair>.5).sum(),'posed',q.min(0).round(3),q.max(0).round(3))
        if s=='':
            piv=np.c_[np.array(rig['pivots']),np.ones(52)]; J=np.einsum('jkl,jl->jk',clip,piv)
            for i in (0,1,2,3,4,5,6,7,8,9,16,26,27,28,35,44,45,46,48,49,50): print(rig['names'][i],J[i].round(3))
            np.savetxt(out/'joints.txt',J,fmt='%.5f')
            bare=hair<.12; rows=[]
            for y in np.arange(.80,1.52,.02):
                k=bare&(np.abs(q[:,1]-y)<.012)&(np.abs(q[:,0])<.19)&((w[:,6:44].sum(1)<.35))
                if k.sum()>6: x,z=q[k,0],q[k,2]; rows.append([y,(x.min()+x.max())/2,(x.max()-x.min())/2,(z.min()+z.max())/2,(z.max()-z.min())/2,k.sum()])
            print(np.array(rows).round(3))
            for a,b,l in ((7,8,'upper'),(8,9,'fore'),(26,27,'upperR'),(27,28,'foreR'),(44,45,'thigh'),(45,46,'shin')):
                d=J[b]-J[a]; L=np.linalg.norm(d); d/=L; t=(q-J[a])@d; r=np.linalg.norm(q-J[a]-t[:,None]*d,axis=1); k=(w[:,[a,b]].sum(1)>.8)&bare
                print(l,round(L,3),[round(float(np.percentile(r[k&(abs(t-f*L)<.012)],85)),3) if (k&(abs(t-f*L)<.012)).sum()>4 else None for f in (.1,.3,.5,.7,.9,1)])
