"""Build editable hair curves from the actual character's long locks and fitted
hairline. Reduce them into bundles, preserving measured fibre spread, for WebGL.
Run with Python + NumPy after unpack.mjs. No downloaded or ML assets."""
import numpy as np
from mesh import WORK
from pathlib import Path
import json
COUNT=80000
K=23
def unit(x):
    return x/np.maximum(1e-8,np.linalg.norm(x,axis=-1,keepdims=True))
def spline(points,t):
    # Catmull-Rom, with the end tangents continued beyond the tips
    u=t*(len(points)-1)
    i=np.minimum(np.floor(u).astype(int),len(points)-2)
    f=(u-i)[:,None]
    q=np.vstack((2*points[0]-points[1],points,2*points[-1]-points[-2]))
    a,b,c,d=[q[i+k] for k in range(4)]
    return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)))

def guides(role,rng):
    r=np.fromfile(WORK/(role+'.fibres'),'u1').reshape(-1,32)
    # Detect repeats instead of silently multiplying the previous bake.
    if r[:,31].any():raise ValueError('Unpack the original costume before baking a new groom')
    steps=np.linspace(0,1,K)
    q=r.view('<i2')[:,:3]/30000.
    tangent=r[:,8:11].view('i1')/127.
    half=tangent*r[:,11:12]/20000.
    n=r[:,12:15].view('i1')/127.
    cut=np.r_[0,np.flatnonzero((r[1:,24]<=r[:-1,24])|(r[1:,7]!=r[:-1,7]))+1,len(q)]
    for a,b in zip(cut,cut[1:]):
        if b-a<3:continue
        poly=q[a:b]
        # A guide starts and ends on a segment boundary.
        vertices=np.vstack((q[a]-half[a],(poly[:-1]+half[a:b-1]+poly[1:]-half[a+1:b])*.5,q[b-1]+half[b-1]))
        if np.max(np.linalg.norm(np.diff(vertices,axis=0),axis=1))>.04:continue
        path=spline(vertices,steps)
        nearest=np.rint(steps*(b-a-1)).astype(int)+a
        # Remove hard kinks introduced by the quantised nearest surface.
        path[1:-1]=.25*(path[:-2]+2*path[1:-1]+path[2:])
        yield path, n[nearest],r[nearest],0
    # Fitted to the two slopes of the part, roots underneath the shell.
    # Distinct paths across the brow, temporal wisps, side locks and damp fringe.
    ghost=role=='visitor'
    base=np.array([[4,922,60],[10,915,82],[19,897,102],[30,878,112],[47,854,116],[55,828,118],[63,798,113],[76,766,106],[89,728,80],[90,695,58],[87,657,54]],float)
    for side in (-1,1):
        for i in range(326 if not ghost else 322):
            p=base.copy()
            fullness=rng.uniform(-1,1)
            p[:,0]+=np.array([2,4,8,12,15,19,21,24,23,20,19])*fullness
            p[:,0]*=side
            if side<0:p[:,0]-=3
            else:
                p[:,2]-=np.array([0,0,0,2,4,5,5,7,11,6,4])
                p[:,0]+=4
            p[:,2]+=np.array([-2,1,2,4,6,6,7,6,3,3,2])*rng.uniform(-.85,1.1)
            p[:,1]+=rng.normal(0,2.4)
            p[:,2]-=np.maximum(0,fullness)*np.array([3,4,8,9,11,13,14,13,13,14,10])
            end=rng.uniform(.64,1.)
            typ=1
            if i<54: # short baby hairs that turn away from the forehead
                p[:6]=np.array([[1,885,87],[6,875,95],[11,870,98],[18,867,101],[29,858,110],[39,850,114]],float)
                p[:6,0]=p[:6,0]*side+(.7+fullness*10)
                p[:6,1]+=(fullness*4+rng.normal(0,1.6))
                p[2:5,1]-=rng.uniform(.1,4.0)
                p[:6,2]+=rng.uniform(-3,4)
                end=rng.uniform(.28,.48)
                typ=2
            if ghost and i>=286: # small clumps across the face, away from the eyeballs
                wave=(i%9)/8
                bend=rng.normal(0,1.6)
                p[:,0]=side*np.array([4,9,14,16,20,20,18,15,10,7,5])*(.13+2.35*wave)+bend
                p[2:,0]+=np.sin(np.arange(9)*.82+wave*9)*3
                p[:,2]=[66,87,103,111,113,113,121,132,122,114,111]
                p[2:,2]+=rng.uniform(-3,3)
                end=rng.uniform(.73,1.)
                typ=3
            if not ghost:
                # Let the outer corner of the left eyelid stay in the light.
                p[4:8,0]+=side*np.array([1.,4.,7.,4.])*(1.-max(fullness,0))
                if 54<=i<94:
                    # Sideburns bridge the transition from swept hair to ear.
                    p[4:,0]=side*(np.array([52,61,65,68,69,69,80])+fullness*4)
                    p[4:,2]=[108,110,103,88,73,58,36]
                    end=rng.uniform(.73,.96)
                    typ=2
            p+=rng.normal(0,.9,p.shape)
            path=spline(p*.001,steps*end)
            normal=unit((path-[0,.824,-.019])*[1,.38,1])
            aux=np.zeros((K,32),'u1')
            aux[:,7]=rng.integers(20,239)
            aux[:,15]=np.linspace(148,230,K)
            aux[:,16]=5
            aux[:,20]=255
            yield path,normal,aux,typ

    # Thin separate locks in front of the shoulders. Follow the original
    # asymmetry of the drape, with sparse tips on the short side.
    for side in [-1,1]:
        for i in range(86 if side==1 else 64):
            path=np.array([[65,843,84],[77,801,103],[85,766,93],[86,728,63],
                           [90,692,53],[99,655,46],[112,625,51],[119,591,82],
                           [107,552,109],[106,519,112],[115,479,126],[103,452,136]],float)
            path[:,0]*=side
            path[:,0]+=rng.normal(0,5)+np.sin(np.arange(len(path))*.7+rng.uniform(0,6))*rng.uniform(2,8)
            path[:,2]+=rng.normal(0,4)
            path+=rng.normal(0,1.2,path.shape)
            path=spline(path*.001,steps*rng.uniform(.68,1.))
            aux=np.zeros((K,32),'u1')
            aux[:,7]=rng.integers(50,235)
            aux[:,15]=rng.integers(158,226)
            neck=np.clip((.735-path[:,1])/.144,0.,1.)
            aux[:,16:18]=[5,3]
            aux[:,21]=np.rint(neck*255)
            aux[:,20]=255-aux[:,21]
            yield path,unit((path-[0,.74,-.026])*[1,.2,1]),aux,2

def make(role):
    rng=np.random.default_rng(1747 if role=='visitor' else 723)
    c,n,aux,kind=map(np.asarray,zip(*guides(role,rng)))
    # Frame for interpolation. The strands turn with their parent lock.
    t=np.linspace(0,1,K,dtype='f4')[None,:,None]
    tang=unit(np.gradient(c,axis=1))
    across=unit(np.cross(tang,n))
    up=unit(np.cross(across,tang))
    weight=np.choose(kind,[1.,1.25,.29,.30])
    number=2+rng.multinomial(COUNT-len(c)*2,weight/weight.sum())
    idx=np.repeat(np.arange(len(c)),number)
    spread=np.choose(kind,[.00124,.00095,.00043,.00062])[:,None,None]
    if role=='visitor':spread*=.63
    # Random deviations and wave phase persist for a strand's whole length.
    u,v,w=rng.normal(size=(3,COUNT,1,1)).astype('f4')
    frequency=rng.uniform(1,2.5,(COUNT,1,1)).astype('f4')
    drift=(rng.random((COUNT,1,1))<.035)*2.8+1.
    scatter=spread[idx]*(.8+.34*t+.3*np.sin(t*5+v))
    side=scatter*(u*.86+.29*np.sin(t*frequency*4+v*4)+.38*t*w*drift)
    height=scatter*(.5+v*.54+.14*np.cos(t*frequency*4+u)+.84*t*t*drift)
    curves=c[idx]+across[idx]*side+up[idx]*height
    curves+=tang[idx]*(.002*u+t*.0022*w)
    radii=(rng.uniform(.000028,.000048,(COUNT,1,1))*np.choose(kind[idx],[1,1,.74,1.08])[:,None,None]
           *np.sqrt(1.-.991*t**3.1))
    assert np.isfinite(curves).all() and len(curves)==COUNT
    # Each bundle has a different distribution of roots across its width.
    # Store the centroid, RMS width and relative optical density of four bands.
    starts=np.cumsum(number)-number
    mean=lambda x:np.add.reduceat(x,starts,axis=0)/number[:,None,None]
    center=mean(curves)
    delta=side-mean(side)[idx]
    width=np.sqrt(mean(delta*delta)).clip(.00021,.0024)
    bands=np.concatenate([mean(np.exp(-.5*((delta/width[idx]-j)/.44)**2)*radii)*number[:,None,None] for j in [-1.5,-.5,.5,1.5]],2)
    density=np.clip(1.-np.exp(-bands/(width*.40)),0,1)
    np.savez(WORK/(role+'-groom.npz'),points=curves.astype('f4'),radii=radii[:,:,0].astype('f4'),
        bundles=number,kind=kind)
    # Each bundle gets one stable ID. Preserve the near face even on phones.
    rank=rng.random(len(c))+.19*(kind>0)+.09*(c[:,0,2]>.05)
    detail=[]
    for small in (False,True):
        raw=[]
        wanted=np.argsort(-rank)[:int(len(c)*.415) if small else len(c)]
        samples=13 if small else 18
        for i in wanted:
            length=np.linalg.norm(np.diff(center[i],axis=0),axis=1).sum()
            m=int(np.clip(np.ceil(length/(.014 if small else .0105)),3,samples))
            s=np.rint(np.linspace(0,K-1,m+1)).astype(int)
            mid=(s[1:]+s[:-1])//2
            points=center[i,s]
            axis=np.diff(points,axis=0)
            half=np.linalg.norm(axis,axis=1)*.5
            g=aux[i,mid].copy()
            g.view('<i2')[:,:3]=np.rint((points[1:]+points[:-1])*15000)
            g[:,6]=np.rint((width[i,mid,0]*.68).clip(.000145,.00125)*200000)
            g[:,8:11]=np.rint(unit(axis)*127).astype('i1').view('u1')
            g[:,11]=np.rint(half*20000).clip(1,255)
            g[:,12:15]=np.rint(unit(n[i,mid])*127).astype('i1').view('u1')
            g[:,24]=np.rint((np.arange(m)+.5)*255/m)
            g[:,25]=number[i].clip(1,255)
            g[:,26]=kind[i]
            g[:,27]=1
            g[:,28:32]=np.rint(density[i,mid]*255)
            raw.append(g)
        a=np.concatenate(raw)
        name=role+('-s' if small else '')
        a.tofile(WORK/(name+'.baked'))
        detail.append(dict(asset=name,bundles=len(wanted),segments=len(a)))
    print(role,'master curves',len(curves),detail,flush=True)
    return detail
if __name__=='__main__':
    data={role:make(role) for role in ('guide','visitor')}
    (WORK/'bake.json').write_text(json.dumps(data,indent=2))
