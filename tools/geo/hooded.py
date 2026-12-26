"""Build the game versions from the supplied -YFan- FBX and alterego.visual gown.
Run hooded_export.py, the Kyunti extraction and fit, then this script.
All edits use the unposed landmarks so the woman has the same face in both shots.
"""
from pathlib import Path
import struct
import numpy as np
from wardrobe import normals, compile_ao

root = Path('.work/hood')
dest = Path('public/a/hooded')
dest.mkdir(exist_ok=True)
tags = dict(skin=1,eyes=12,tooth=13,bottom=13,tongue=14,cap=3,hair=4,
            jacket=6,cord=6,tee=7,boot=8,shorts=9)
def smooth(a,b,t):
    u=np.clip((t-a)/(b-a),0,1)
    return u*u*(3-2*u)

def bump(x,w):
    return np.exp(-(x/w)**2)

def head_matrix(kind):
    d=np.load(root/(kind+'-eyes.npz'))
    # Recover the rigid face frame so edits follow her head tilt.
    b,p=d['bind'],d['p']
    u,_,vt=np.linalg.svd((b-b.mean(0)).T@(p-p.mean(0)))
    return u@vt

def sculpt(p,b,rot,guide):
    x,y,z=b.T
    a=abs(x)
    front=smooth(.033,.066,z)
    cheek=bump(a-.041,.022)*bump(y-1.505,.026)
    jaw=bump(a-.042,.028)*bump(y-1.469,.030)
    chin=bump(x,.029)*bump(y-1.439,.018)
    bridge=bump(x,.011)*bump(y-1.512,.015)
    # A smaller, softer chin, gentle cheek volume and a relaxed nose tip.
    dx=-x*.056*jaw+x*.014*cheek
    dy=.0023*chin+.0019*cheek
    dz=.00165*cheek-.0013*bridge-.0016*chin
    # The corners rise in a curve, the middle of the lower lip loosens.
    # On the train before the blink the same lip line stretches too far.
    lip=bump(y-1.476,.016)
    corner=smooth(.003,.025,a)*bump(np.maximum(0,a-.026),.013)*lip
    dx+=x*(.17 if guide else .36)*lip*bump(x,.035)
    dy+=(.0064 if guide else .0122)*corner*(1+.10*np.sign(x))
    dy+=(.00055 if guide else .0028)*np.tanh((y-1.4756)*1100)*lip*bump(x,.021)
    dz-=.0028*corner
    p+=np.column_stack((dx,dy,dz))*front[:,None]@rot

def collect(kind):
    guide=kind=='guide'
    rot=head_matrix(kind)
    if not guide: gown=np.load(root/'kyunti.npz')
    for tag,num in tags.items():
        if not guide and num in (6,7,8,9): continue
        d=np.load(root/f'{kind}-{tag}.npz')
        b,p,f,uv=d['bind'],d['p'],d['f'],d['uv']
        mask=np.ones(len(f),bool)
        x,y,z=b.T
        if tag=='eyes':
            # Glass is shaded on the same sphere so the pinlights in
            # the ghost's eyes sit behind the lids, including in mirrors.
            mask=d['mat']==0
        if tag=='skin':
            sculpt(p,b,rot,guide)
            if guide:
                u,v,w=b[f].mean(1).T
                arm=(d['arm'][f]!=0).any(1)
                mask=(v>.38)&((v<.81)|(v>.97))&((v<1.089)|(v>1.275))
                mask=np.where(arm,(abs(u)>.633)|(v>1.34),mask)
            else:
                mask=gown['skin_visible'].astype(bool)
                p[:,1]-=.026*(1-smooth(.03,.245,p[:,1]))
        if tag=='hair':
            # Sweep the same fringe just clear of her iris in both poses.
            sweep=smooth(.023,.085,z)*bump(x+.033,.039)*bump(y-1.54,.057)
            p+=np.column_stack((-.012*sweep,.005*sweep,.001*sweep))@rot
        # Normals are accumulated before welding identical UV corners.
        n=normals(p,f)
        f=f[mask]
        uv=uv[mask]
        values=np.column_stack((f.ravel(),uv.reshape(-1,2)))
        vertex,tri=np.unique(values,axis=0,return_inverse=True)
        idx=vertex[:,0].astype(int)
        yield num,p[idx],n[idx],b[idx],vertex[:,1:],tri.reshape(-1,3)
    if not guide:
        p,f=gown['p'],gown['f']
        # Keep the authored folds continuous where the atlas splits.
        unique,inv=np.unique(p.round(6),axis=0,return_inverse=True)
        inv=inv.ravel()
        yield 5,p,normals(unique,inv[f])[inv],p,gown['uv'],f

def pack(kind,trace):
    chunks=[]; tris=[]; start=0
    for tag,p,n,b,uv,f in collect(kind):
        chunks.append(np.column_stack((p,n,b,uv,np.full(len(p),tag))))
        tris.append(f+start)
        start+=len(p)
    data=np.vstack(chunks)
    tri=np.ascontiguousarray(np.vstack(tris),'i4')
    xyz=np.ascontiguousarray(data[:,:3],'f4')
    normal=np.ascontiguousarray(data[:,3:6],'f4')
    occlusion=np.empty(len(data),'f4')
    # Omit alpha-tested hair cards from the contact shadow casting set.
    solid=tri[data[tri[:,0],11]!=4]
    trace(len(xyz),len(solid),xyz.ctypes.data,normal.ctypes.data,solid.ctypes.data,occlusion.ctypes.data,32)
    if kind=='ghost':
        dress=data[:,11]==5
        cloth=np.load(root/'kyunti.npz')
        occlusion[dress]=cloth['ao'].ravel()
        data[dress,11]+=5*cloth['isPatch'].ravel()
    packed=np.column_stack((data[:,:3]*16384,data[:,3:6]*32000,data[:,6:9]*16384,
                            data[:,9:11]*30000,data[:,11],occlusion*30000))
    assert np.isfinite(packed).all() and abs(packed).max()<32767
    print(kind,len(xyz),'vertices,',len(tri),'triangles')
    def aligned(data):
        return data + bytes((-len(data))%4)
    return (struct.pack('<II',len(xyz),tri.size)+aligned(packed.round().astype('<i2').tobytes())+
            aligned(tri.astype('<u2' if len(xyz)<65536 else '<u4').tobytes()))

if __name__=='__main__':
    trace=compile_ao(root)
    out=b'KRLHOD01'+pack('ghost',trace)+pack('guide',trace)
    (dest/'rani.bin').write_bytes(out)
