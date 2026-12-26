"""Her recorded idle rests both wrists inside the hips of the skirt. Swing each
arm out from its shoulder until the forearm and hand clear the denim, in every
frame, and write the corrected clip. Runs first, before prepare.py.
"""
from pathlib import Path
import json
import numpy as np
src=Path('.work/floral'); out=Path('.work/cast'); out.mkdir(parents=True,exist_ok=True)
clip=np.fromfile(src/'motion.raw','<f4').reshape(-1,52,3,4).astype(float); piv=np.c_[np.array(json.loads((src/'rig.json').read_text())['pivots']),np.ones(52)]
F=len(clip); four=lambda m:np.concatenate([m,np.broadcast_to([0,0,0,1.],m.shape[:-2]+(1,4))],-2)
def joints(m): return np.einsum('jkl,jl->jk',m,piv)
def ring(y):
    t=np.clip((y-.575)/(1.012-.575),0,1); return -.018+.016*(1-t),np.interp(y,[.575,.70,.80,.90,.97,1.012],[.208,.196,.186,.180,.166,.152]),np.interp(y,[.575,.80,1.0],[.030,.006,-.002]),np.interp(y,[.575,.70,.80,.90,.97,1.012],[.158,.148,.140,.135,.124,.114])
def depth(P,r,sg):
    """How far a point still has to travel sideways to leave the skirt."""
    c,a,cz,b=ring(P[:,1]); u=np.abs((P[:,2]-cz)/(b+r)).clip(0,1); return np.where(P[:,1]<1.03,sg*c+(a+r)*np.sqrt(1-u*u)-sg*P[:,0],-1)
def samples(m,s):
    J=joints(m); a,b,c=J[s+1],J[s+2],J[s+8]; return np.array([a+(b-a)*t for t in (.35,.5,.65,.8,.95)]+[b+(c-b)*t for t in (.3,.7,1)]+[J[i] for i in range(s+3,s+18)]),np.array([.040,.038,.036,.034,.032,.034,.034,.030]+[.020]*15)+.012
new=clip.copy()
for s,sg in ((7,1),(26,-1)):
    ang=np.zeros(F)
    for f in range(F):
        back=four(clip[0,0])@np.linalg.inv(four(clip[f,0]))
        for a in np.arange(0,.40,.004):
            J=joints(clip[f]); P,r=samples(clip[f],s); o=J[s]; c,n=np.cos(sg*a),np.sin(sg*a); R=np.array([[c,-n,0],[n,c,0],[0,0,1]]); P=(P-o)@R.T+o; P=np.c_[P,np.ones(len(P))]@back.T
            if depth(P[:,:3],r,sg).max()<=0: break
        ang[f]=a
    loop=ang[:-1]; k=np.max([np.roll(loop,i) for i in range(-4,5)],0); k=np.mean([np.roll(k,i) for i in range(-4,5)],0); k=np.r_[k,k[0]]
    print('left' if s==7 else 'right','needs',ang.min().round(3),ang.max().round(3),'given',k.min().round(3),k.max().round(3))
    for f in range(F):
        o=joints(clip[f])[s]; c,n=np.cos(sg*k[f]),np.sin(sg*k[f]); T=np.eye(4); T[:3,:3]=[[c,-n,0],[n,c,0],[0,0,1]]; T[:3,3]=o-T[:3,:3]@o
        new[f,s:s+18]=(T@four(clip[f,s:s+18]))[:,:3]
new.astype('<f4').tofile(out/'motion.raw')
