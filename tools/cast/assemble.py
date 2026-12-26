"""Fit the draped clothes, her hair and her skin together and pack them.
Blender's own Python, after prepare.py and dress.cpp. Then light.cpp and pack.mjs.
"""
from pathlib import Path
import sys
import numpy as np
sys.path.insert(0,str(Path(__file__).parent))
from prepare import clip,smooth,welded,diffuse,src,out
def near(a,b,k=1,cell=.03):
    """k nearest of b for every a, by brute force in slices. Small and exact."""
    ids=np.empty((len(a),k),int); ds=np.empty((len(a),k)); bb=(b*b).sum(1)
    for i in range(0,len(a),1500):
        q=a[i:i+1500]; d=(q*q).sum(1)[:,None]+bb-2*q@b.T
        j=np.argpartition(d,k-1,axis=1)[:,:k] if k>1 else d.argmin(1)[:,None]
        ids[i:i+1500]=j; ds[i:i+1500]=np.sqrt(np.maximum(0,np.take_along_axis(d,j,1)))
    return ids,ds
def normals(p,t,id=None):
    c=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]); id=np.arange(len(p)) if id is None else id; n=np.zeros((id.max()+1,3))
    for k in range(3): np.add.at(n,id[t[:,k]],c)
    n/=np.maximum(1e-12,np.linalg.norm(n,axis=1))[:,None]; return n[id]
def cut(f,tri,cols):
    """Trim a mesh along the smooth line f=0 instead of along its triangles."""
    keep=f>0; inside=keep[tri].sum(1); faces=[tri[inside==3]]; new={}; add=[]; n=len(f)
    def mid(a,b):
        k=(min(a,b),max(a,b))
        if k not in new: new[k]=n+len(add); add.append((a,b,f[a]/(f[a]-f[b])) if True else 0)
        return new[k]
    out=[]
    for t in tri[(inside>0)&(inside<3)]:
        while not (keep[t[0]] and not keep[t[2]]): t=np.roll(t,1)
        a,b,c=t
        if keep[b]: x,y=mid(b,c),mid(a,c); out+=[[a,b,x],[a,x,y]]
        else: out+=[[a,mid(a,b),mid(a,c)]]
    tri=np.concatenate(faces+[np.array(out,int).reshape(-1,3)])
    if add:
        a,b,t=(np.array(v) for v in zip(*add)); a=a.astype(int); b=b.astype(int)
        cols=[np.concatenate([c,(c[a].T*(1-t)+c[b].T*t).T]) for c in cols]
    used,inv=np.unique(tri,return_inverse=True); return inv.reshape(-1,3),[c[used] for c in cols]
def push(q,to,tn,gap,reach):
    """How far each point has to move along the cloth normals to clear it by gap."""
    i,d=near(q,to,4); w=1/(d+.002); w/=w.sum(1)[:,None]
    n=(tn[i]*w[:,:,None]).sum(1); n/=np.maximum(1e-9,np.linalg.norm(n,axis=1))[:,None]
    h=((q[:,None]-to[i])*tn[i]).sum(2); h=(h*w).sum(1); return n,np.where(d[:,0]<reach,gap-h,0)
def unpose(q,w):
    m=np.einsum('ij,jkl->ikl',w,clip); return np.linalg.solve(m[:,:,:3],(q-m[:,:,3])[:,:,None])[:,:,0]
def edges(t): e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); return np.r_[e,e[:,::-1]]
def relax(w,e,times):
    d=np.bincount(e[:,0],minlength=len(w)).clip(1)
    for _ in range(times):
        a=np.zeros_like(w)
        for k in range(w.shape[1]):
            if w[:,k].any(): a[:,k]=np.bincount(e[:,0],w[e[:,1],k],len(w))/d
        w=.5*w+.5*a
    return w
def garment(name):
    b=(out/f'{name}.bin').read_bytes(); n,m=np.frombuffer(b,'<u4',2); o=8
    q=np.frombuffer(b,'<f4',n*3,o).reshape(-1,3).astype(float); o+=12*n
    t=np.frombuffer(b,'<i4',m*3,o).reshape(-1,3); o+=12*m
    uv=np.frombuffer(b,'<f4',m*6,o).reshape(-1,3,2); o+=24*m
    # Every panel faces away from her.
    c=np.cross(q[t[:,1]]-q[t[:,0]],q[t[:,2]]-q[t[:,0]]); m=q[t].mean(1); body=m[:,1]<1.2
    if (c[body]*(m[body]-[-.02,0,0])*[1,0,1]).sum()<0: t=t[:,::-1]; uv=uv[:,::-1]
    return q,t,uv,np.frombuffer(b,'u1',n,o)
def dressed(name,B):
    q,t,uv,tag=garment(name); bare=B['hair']<.1; w0=B['w']; e=edges(t)
    arm=np.r_[7:25,26:44]; torso=np.r_[0:4]; w=np.zeros((len(q),52)); sleeve=(tag==3)|(tag==4)
    x=q[:,0]+.02; r=np.abs(x)
    ring=[k for k in range(len(q))]
    # Sleeves follow the arm bones along their length, the body the spine.
    J=np.loadtxt(out/'joints.txt'); y=q[:,1]
    spine=np.stack([np.interp(y,J[[0,1,2,3],1]+.04,np.eye(4)[k]) for k in range(4)],1); w[:,:4]=spine
    side=np.where(x>0,7,26); on=np.zeros(len(q))
    for s in (7,26):
        k=side==s; a,b,c=J[s],J[s+1],J[s+2]
        l1=np.linalg.norm(b-a); l2=np.linalg.norm(c-b); t1=((q-a)@(b-a))/l1**2; t2=((q-b)@(c-b))/l2**2
        into=smooth(t1,-.10,.34)*k; fore=smooth(t2,-.20,.22); hand=smooth(t2,.86,1.10)
        isarm=(sleeve&(q[:,1]<1.42)&(np.hypot(q[:,0]-J[3,0],0)>.10))*into
        w[:,:4]*=(1-isarm)[:,None]; w[:,s]+=isarm*(1-fore); w[:,s+1]+=isarm*fore*(1-hand); w[:,s+2]+=isarm*hand
    legs=smooth(.98-y,0,.42)*(.62 if name=='gown' else .12)*(~sleeve); left=smooth(x,-.13,.13)
    w*=(1-legs)[:,None]; w[:,44]+=legs*left; w[:,48]+=legs*(1-left)
    w=relax(w,e,26 if name=='gown' else 12); w/=w.sum(1)[:,None]
    return q,t,uv,tag,w
def compact(q,w,uv,tag,mat,tri): return dict(q=q,w=w,uv=uv,tag=tag,mat=np.full(len(q),mat),tri=tri)
def split(q,t,uv,tag,w,mat):
    key=np.c_[t.ravel(),np.rint(uv.reshape(-1,2)*4000).astype(int)]; u,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
    return compact(q[u[:,0]],w[u[:,0]],uv.reshape(-1,2)[first]/8,tag[u[:,0]],mat,inv.reshape(-1,3))
def actor(who,s):
    B=dict(np.load(out/f'body{s}.npz')); q,w,uv,tri,hair,id,e=(B[k] for k in ('q','w','uv','tri','hair','id','e')); p=B['p']; x,y,z=q.T
    ghost=who=='visitor'; cq,ct,cuv,ctag,cw=dressed('gown' if ghost else 'tee',B); cn=normals(cq,ct)
    J=np.loadtxt(out/'joints.txt'); parts=[]
    # Around the neck and under short sleeves the cloth lies on her: seat it
    # over the real skin, and let it move with the skin it touches.
    S=np.where((hair<.12)&(y>1.05)&(y<1.50))[0]; S=S[(w[S][:,5:6].sum(1)<.3)]; sn=normals(q,tri,id)[S]; ce=edges(ct); cd=np.bincount(ce[:,0],minlength=len(cq)).clip(1)
    if ((q[S]-[-.02,0,-.02])*sn*[1,0,1]).sum()<0: sn=-sn
    tight=np.maximum(smooth(cq[:,1],1.335,1.375)*(np.hypot(cq[:,0]+.027,cq[:,2]+.02)<.115),0 if ghost else (ctag==4)|(ctag==1)&(cq[:,1]>1.05))
    n,h=push(cq,q[S],sn,.0045,.045); h=np.clip(h,0,.03)*tight
    for _ in range(4): h=np.maximum(h,np.bincount(ce[:,0],h[ce[:,1]],len(h))/cd*.97)
    for _ in range(4): h=.5*h+.5*np.maximum(h,np.bincount(ce[:,0],h[ce[:,1]],len(h))/cd)
    cq=cq+n*h[:,None]; cn=normals(cq,ct); print('seated by',h.max().round(4))
    i,d=near(cq,q[S],6); k=1/(d+.004); k/=k.sum(1)[:,None]; sw=np.einsum('ij,ijk->ik',k,w[S][i]); f=tight.astype(float)
    for _ in range(10): f=np.maximum(f*.5+.5*np.bincount(ce[:,0],f[ce[:,1]],len(f))/cd,f*tight)
    f=f*(1-smooth(d[:,0],.02,.06)); cw=cw*(1-f)[:,None]+relax(sw,ce,6)*f[:,None]; cw/=cw.sum(1)[:,None]
    if not ghost:
        # The skirt as it was cut, fitted straight onto her hips. Every ring
        # keeps its height, so the waistband and hem stay level.
        k=np.load(out/'skirt.npz'); m3,ot,suv=k['p'],k['tri'],k['uv']; lo,hi=m3[:,1].min(),m3[:,1].max(); t=(m3[:,1]-lo)/(hi-lo); yy=.575+t*(1.012-.575)
        half=lambda c:np.array([[a.min(),a.max()] for a in (m3[np.abs(t-v)<.07][:,c] for v in np.linspace(0,1,9))])
        X,Z=half(0),half(2); g=np.linspace(0,1,9); fit=lambda h,c,r:(m3[:,c]-np.interp(t,g,h.mean(1)))/np.interp(t,g,(h[:,1]-h[:,0])/2)*r
        sq=np.c_[-.018+.016*(1-t)+fit(X,0,np.interp(yy,[.575,.70,.80,.90,.97,1.012],[.208,.196,.186,.180,.166,.152])),yy,np.interp(yy,[.575,.80,1.0],[.030,.006,-.002])+fit(Z,2,np.interp(yy,[.575,.70,.80,.90,.97,1.012],[.158,.148,.140,.135,.124,.114]))]
        sw=np.zeros((len(sq),52)); low=smooth(.90-yy,0,.33)*.42; left=smooth(sq[:,0]+.01,-.12,.12); sw[:,0]=1-low; sw[:,44]=low*left; sw[:,48]=low*(1-left); sp=sq
        # Denim is stiff. Share the hips and thighs smoothly around the hem.
        si,se=welded(sq,ot); W=sw; sn=normals(sq,ot,si)
        if ((sq-[-.018,0,0])*sn*[1,0,1]).sum()<0: ot=ot[:,::-1]; sn=-sn
        print('skirt',sq.min(0).round(3),sq.max(0).round(3)); parts.append(compact(sq,W,suv,np.zeros(len(sp)),3,ot))
        n,h=push(cq,sq,sn,.0045,.05); h=np.maximum(0,h)*(cq[:,1]<sq[:,1].max()-.004); ce=edges(ct); d=np.maximum(1,np.bincount(ce[:,0]))
        for _ in range(5): h=np.maximum(h,np.bincount(ce[:,0],h[ce[:,1]],len(h))/d*.96)
        cq=cq+n*h[:,None]; cn=normals(cq,ct)
    # Her hair falls outside the new cloth, thickness and all.
    G=id.max()+1; cnt=np.bincount(id,minlength=G); H=hair>.35; n,h=push(q,cq,cn,.007,.075); h=np.where(H&(y<1.53),np.clip(h,0,.075),0)*smooth(1.53-y,0,.12)
    hh=np.bincount(id,h,G)/cnt; dg=np.bincount(e[:,0],minlength=G).clip(1); hs=np.bincount(id,H,G)/cnt
    for _ in range(30 if s=='' else 16): hh=np.maximum(hh,np.bincount(e[:,0],hh[e[:,1]],G)/dg*.985)*(hs>0)
    for _ in range(6): hh=.5*hh+.5*np.bincount(e[:,0],hh[e[:,1]],G)/dg
    nn=np.stack([np.bincount(id,n[:,k]*(h>0),G) for k in range(3)],1)
    for _ in range(24): nn=.5*nn+.5*np.stack([np.bincount(e[:,0],nn[e[:,1],k],G)/dg for k in range(3)],1)
    nn/=np.maximum(1e-9,np.linalg.norm(nn,axis=1))[:,None]; move=(nn*hh[:,None])[id]*(H*1.)[:,None]
    q=q+move
    qg=np.stack([np.bincount(id,q[:,k],G)/cnt for k in range(3)],1); soft=(smooth(1.55-qg[:,1],0,.10)*(hs>.5))[:,None]; same=(hs[e[:,0]]>0)&(hs[e[:,1]]>0); eh=e[same]; dh=np.bincount(eh[:,0],minlength=G).clip(1)
    for it in range(56): m=np.stack([np.bincount(eh[:,0],qg[eh[:,1],k],G)/dh for k in range(3)],1); qg=qg+(m-qg)*soft*(-.50 if it&1 else .54)*(np.bincount(eh[:,0],minlength=G)>2)[:,None]
    q=np.where((H&(y<1.55))[:,None],qg[id],q)
    # Skin under the cloth steps inside it.
    arm=w[:,7:25].sum(1)+w[:,26:44].sum(1); tube=np.zeros(len(cq),bool); tube[ct[cuv[:,:,0].min(1)>4]]=True; tube&=cq[:,1]<1.40
    for part,pick,gap,reach in ((arm>.5,tube,-.0045,.035),((arm<=.5)&(y>1.25)&(y<1.47),~tube,-.006,.030)):
        n,h=push(q,cq[pick],cn[pick],gap,reach); h=np.minimum(0,h)*part*(~H)
        top=cq[pick][near(q,cq[pick])[0][:,0],1]; h*=1-smooth(y-top,.0,.012); low=cq[pick][:,1].min(); h*=smooth(y,low-.045,low-.012)
        v=np.stack([np.bincount(id,n[:,k]*h,G)/cnt for k in range(3)],1)
        for _ in range(5): v=.5*v+.5*np.stack([np.bincount(e[:,0],v[e[:,1],k],G)/dg for k in range(3)],1)
        q=q+v[id]*(~H)[:,None]
    # Trim lines, in posed metres. Each one is well hidden.
    a=near(q,cq[(ctag!=3)],1)[1][:,0]
    chest=np.interp(z,[-.10,-.03,.09],[1.43,1.375,1.300]); skin=np.full(len(q),-1.)
    skin=np.maximum(skin,np.minimum(y-chest,(.100-np.abs(x+.024)+.6*np.maximum(0,y-1.42))))
    for s0 in (7,26):
        A,b,c=J[s0:s0+3]; on=(w[:,s0:s0+18].sum(1)-.5)*.2
        t=((q-b)@(c-b))/np.linalg.norm(c-b) if ghost else ((q-A)@(b-A))/np.linalg.norm(b-A)
        skin=np.maximum(skin,np.minimum(on,t-(.165 if ghost else .060)) if ghost else np.minimum(on,t-.060))
    leg=np.full(len(q),-1.)
    for h0 in (44,48):
        # The old hem hung beside her thighs at this height.
        a0,k0=J[h0],J[h0+1]; t=((q-a0)@(k0-a0))/((k0-a0)@(k0-a0)); d=np.linalg.norm(q-a0-t.clip(0,1)[:,None]*(k0-a0),axis=1); leg=np.maximum(leg,np.where(t<.97,.085-d,.2)*(w[:,h0:h0+4].sum(1)>.5)-1e-4)
    skin=np.maximum(skin,np.minimum(leg,(.24 if ghost else .695)-y))
    hf=np.minimum((hair-.42)*.05,np.where(z>-.02,q[:,1]-1.215-.35*np.abs(x+.115),.05))
    f=np.where(hair>.42,hf,np.minimum(skin,.05))
    # Joined where hair meets kept skin.
    both=np.where(hair>.42,hf,np.maximum(hf,skin)); f=(np.bincount(id,both,G)/cnt)[id]; f=np.where(np.abs(f)<1e-6,1e-6,f)
    # Hair keeps its own colour right up to a trimmed edge.
    tone=np.where(skin<=0,1.,np.clip((hair-.30)/.24,0,1)); t2,(q2,w2,u2,h2)=cut(f,tri,[q,w,uv,tone]); parts.insert(0,compact(q2,w2,u2,np.clip(h2,0,1)*255,0,t2))
    parts.append(split(cq,ct,cuv,ctag,cw,1 if ghost else 2))
    Q=[];T=[];o=0
    for a in parts: T.append(a['tri']+o); o+=len(a['q']); Q.append(a)
    q=np.concatenate([a['q'] for a in Q]); w=np.concatenate([a['w'] for a in Q]); uv=np.concatenate([a['uv'] for a in Q]); tag=np.concatenate([a['tag'] for a in Q]); mat=np.concatenate([a['mat'] for a in Q]); tri=np.concatenate(T)
    ids=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,ids,1); ww=np.rint(ww/ww.sum(1)[:,None]*255).astype(int); ww[:,0]+=255-ww.sum(1); W=np.zeros_like(w); np.add.at(W,(np.arange(len(w))[:,None],ids),ww/255)
    rest=unpose(q,W); key=np.unique(np.c_[np.rint(q*20000),mat].astype(int),axis=0,return_inverse=True)[1].ravel()
    # The face keeps the source's own shading normals.
    nr=normals(rest,tri,key); np_=normals(q,tri,key); ids=ids.astype('u1'); ids[:,0]+=(mat*64).astype('u1')
    raw=np.c_[np.rint(np.c_[rest*30000,nr*32000,uv*30000]).clip(-32767,32767).astype('<i2').view('u1').reshape(len(q),16),ids,ww.astype('u1'),np.rint(tag).astype('u1')]
    np.savez(out/f'{who}{s}.npz',raw=raw,q=q,n=np_,tri=tri,mat=mat,tag=tag,uv=uv)
    with open(out/f'{who}{s}.scene','wb') as f: f.write(np.array([len(q),len(tri)],'<u4').tobytes()+q.astype('<f4').tobytes()+np_.astype('<f4').tobytes()+tri.astype('<u4').tobytes()+mat.astype('u1').tobytes()+np.rint(tag).astype('u1').tobytes())
    print(who+s,len(q),len(tri),[int((mat[tri[:,0]]==k).sum()) for k in range(4)])
if __name__=='__main__': actor(sys.argv[1],sys.argv[2] if len(sys.argv)>2 else '')
