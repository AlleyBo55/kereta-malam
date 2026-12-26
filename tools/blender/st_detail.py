# tileable close-up detail for the platforms (1.6 m a tile): R worn concrete, G asphalt grit and stones, B rain streaks (runs along v)
import bpy,sys,numpy as np
D=sys.argv[sys.argv.index("--")+1]; N=1024; g=np.random.default_rng(7); f=np.fft.fftfreq(N)*N; fy,fx=np.meshgrid(f,f,indexing='ij')
def noise(lo,hi,a=1.,sy=1.,sx=1.): k=np.hypot(fy*sy,fx*sx); w=np.where((k>=lo)&(k<=hi),np.maximum(k,1e-3)**-a,0); q=np.fft.ifft2(np.fft.fft2(g.standard_normal((N,N)))*w).real; return (q-q.mean())/q.std()
def pts(n,r0,r1,sharp=1.):   # round pits / stones, wrapping round
    o=np.zeros((N,N)); 
    for _ in range(n):
        r=g.uniform(r0,r1); cy,cx=g.uniform(0,N,2); m=int(r*1.6+2); yy=np.arange(int(cy)-m,int(cy)+m+1); xx=np.arange(int(cx)-m,int(cx)+m+1); d=np.hypot((yy-cy)[:,None]*g.uniform(.7,1.4),(xx-cx)[None]); v=np.clip((r-d)/sharp,0,1); I=np.ix_(yy%N,xx%N); o[I]=np.maximum(o[I],v*g.uniform(.5,1))
    return o
n01=lambda q,s=2.2:np.clip(q/(2*s)+.5,0,1)
c=.60+.10*noise(2,14,1.1)+.06*noise(14,90,.8)+.05*noise(120,500,0)
c-=.33*pts(900,.8,2.6)+.15*pts(60,3,8,2.); st=np.clip(noise(2,9,1.4)-.7,0,1); c-=.13*st*(1+.4*noise(20,60,.5))
for k in range(5):   # hairline cracks: the zero line of a noise
    pass
z=noise(3,40,1.7); gy,gx=np.gradient(z); dist=np.abs(z)/np.maximum(np.hypot(gy,gx),1e-4); mask=n01(noise(1,5,1.)-.9,1.)>.5; c-=.38*np.clip(1.5-dist,0,1)*mask
tro=noise(60,300,.3,1,.10); c+=.03*tro
a=.42+.05*noise(2,20,1.); 
st1=pts(15000,1.6,5.2,1.3); a+=.42*st1-.12*(st1<.02); a+=.06*noise(200,500,0); a-=.25*np.clip(1.6-np.abs(noise(2,30,1.7))/.03,0,1)*(noise(1,4,1.)>.8)
b=.66+.13*noise(3,200,.75,sy=9.,sx=1.)+.07*noise(2,10,1.2)-.18*np.clip(noise(4,120,.6,sy=14.,sx=1.)-1.1,0,1.5)+.03*noise(150,500,0)
q=np.clip(np.dstack([c,a,b,np.ones((N,N))]),0,1).astype('f'); i=bpy.data.images.new("d",N,N); i.colorspace_settings.name='Non-Color'; i.pixels.foreach_set(q.ravel()); i.filepath_raw=D+"/st_d.png"; i.file_format='PNG'; i.save(); print("KRL detail",[round(float(x.mean()),2) for x in(c,a,b)])
