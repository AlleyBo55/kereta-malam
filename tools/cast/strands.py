"""Attach the baked light and the Gaussian strands to the packed figure."""
from pathlib import Path
import sys
import numpy as np
sys.path.insert(0,str(Path(__file__).parent))
from prepare import clip,out
for who in sys.argv[1:]:
    d=np.load(out/f'{who}.npz'); raw=d['raw']; light=np.fromfile(out/f'{who}.light','i1').reshape(-1,9)
    fig=np.zeros((len(raw),36),'u1'); fig[:,:25]=raw; fig[:,25:34]=light.view('u1'); fig.tofile(out/f'{who}.fig'); d['tri'].astype('<u4').tofile(out/f'{who}.tri')
    b=(out/f'{who}.hair').read_bytes(); n=int(np.frombuffer(b,'<u4',1)[0]); h=np.frombuffer(b,'<f4',n*14,4).reshape(n,14).astype(float); seat=h[:,9].astype(int)
    w=np.zeros((n,52)); np.add.at(w,(np.arange(n)[:,None],raw[seat,16:20]&63),raw[seat,20:24]/255)
    # One strand bends as a whole. Its bones change gradually from root to tip.
    s=np.cumsum(np.r_[True,h[1:,11]<h[:-1,11]])
    for _ in range(14):
        a=np.r_[w[:1],w[:-1]]; c=np.r_[w[1:],w[-1:]]; a=np.where((np.r_[s[:1],s[:-1]]==s)[:,None],a,w); c=np.where((np.r_[s[1:],s[-1:]]==s)[:,None],c,w); w=.5*w+.25*(a+c)
    ids=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,ids,1); ww=np.rint(ww/ww.sum(1)[:,None]*255).astype(int); ww[:,0]+=255-ww.sum(1); W=np.zeros_like(w); np.add.at(W,(np.arange(n)[:,None],ids),ww/255)
    m=np.einsum('ij,jkl->ikl',W,clip); inv=np.linalg.inv(m[:,:,:3]); p=np.einsum('ijk,ik->ij',inv,h[:,:3]-m[:,:,3]); a=np.einsum('ijk,ik->ij',inv,h[:,3:6]); nn=np.einsum('ijk,ik->ij',inv,h[:,6:9])
    L=np.linalg.norm(a,axis=1); a/=L[:,None]; nn/=np.linalg.norm(nn,axis=1)[:,None]
    r=np.zeros((n,32),'u1'); r[:,:6]=np.rint(p*30000).astype('<i2').view('u1').reshape(n,6); r[:,6]=np.rint(h[:,10]*200000).clip(1,255); r[:,7]=np.rint(h[:,12]*255)
    r[:,8:11]=np.rint(a*127).astype('i1').view('u1'); r[:,11]=np.rint(L*20000).clip(1,255); r[:,12:15]=np.rint(nn*127).astype('i1').view('u1'); r[:,15]=np.rint(h[:,13]*255).clip(0,255)
    r[:,16:20]=ids; r[:,20:24]=ww; r[:,24]=np.rint(h[:,11]*255); r.tofile(out/f'{who}.gs'); print(who,len(fig),n)
