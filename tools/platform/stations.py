"""The five night platforms of the ride, after photographs of each station.
Every station has a unique 20 m hall in the middle and one or two sections that repeat."""
import math, random, numpy as np
from kit import *
UP=5.35; ESC=((3.22,1,0),(4.86,1,1)); FOOT=5.3   # rise; (depth of the near skirt, , going up); along the platform
SL=math.tan(math.radians(30))
def ramp(u,a,b): return 0. if u<a else (u-a)**2/(2*b) if u<a+b else u-a-b/2
def climb(u): return SL*(ramp(u,.8,1.)-ramp(u,.8+UP/SL,1.))
RUNU=.8+UP/SL+1.+.7
SECTIONS=dict(palmerah=('hall','deck','open'),kebayoran=('hall','open'),pondokranji=('hall','open'),jurangmangu=('hall','open'),sudimara=('hall','open'))
DEPTH=dict(palmerah=8.2,kebayoran=6.,pondokranji=6.2,jurangmangu=5.8,sudimara=5.6)
ISLAND=('kebayoran','sudimara'); ISLAND_W=6.55; THIRD=F-ISLAND_W-1.62

class Side:
    """depth from the platform edge, along, up"""
    def __init__(s,K,sd,turn=False): s.K=K; s.sd=sd; s.e=E if sd>0 else F; s.turn=turn
    def y(s,y): return L-y if s.turn else y   # a hall can face the other way along the platform
    def f(s,d): return s.e+s.sd*d
    def box(s,m,d0,d1,y0,y1,z0,z1,bev=0): s.K.box(m,s.f(d0),s.f(d1),s.y(y0),s.y(y1),z0,z1,bev)
    def p(s,d,y,z): return (s.f(d),s.y(y),z)
    def tube(s,m,a,b,r,r1=None,n=12): s.K.tube(m,s.p(*a),s.p(*b),r,r1,n)
    def beam(s,m,a,b,w,h=None,bev=0): s.K.beam(m,s.p(*a),s.p(*b),w,h,bev)
    def ibeam(s,m,a,b,w,h,**k): s.K.ibeam(m,s.p(*a),s.p(*b),w,h,**k)
    def pipe(s,m,pts,r,**k): s.K.pipe(m,[s.p(*q) for q in pts],r,**k)

def track(K,centres,wires):
    K.bin='lm'; r=random.Random(7)
    spans=[(F-.2,E+.2)]+([(THIRD-1.85,THIRD+1.85)] if len(centres)>2 else [])
    for a,b in spans:
        nx=int((b-a)/.16); ny=125; bm=K.bm('ballast')
        def h(i,j):
            x=a+(b-a)*i/nx; d=min(abs(x-c) for c in centres); return R0-.15-.10*max(0,min(1,(d-1.25)/.6))+(r.uniform(-.018,.018) if 0<j<ny else 0)
        g=[[bm.verts.new((a+(b-a)*i/nx,L*j/ny,h(i,j))) for j in range(ny+1)] for i in range(nx+1)]
        for i in range(nx):
            for j in range(ny): bm.faces.new([g[i][j],g[i+1][j],g[i+1][j+1],g[i][j+1]])
    K.bin='vol'
    for c in centres:
        for j in range(33):
            y=(j+.5)*L/33; K.box('sleeper',c-1.0,c+1.0,y-.12,y+.12,R0-.22,R0-.105,.012)
            for q in(-.545,.545):
                for o in(-1,1): K.box('rail',c+q+o*.085-.03,c+q+o*.085+.03,y-.045,y+.045,R0-.105,R0-.07)
        for q in(-.545,.545): K.box('rail',c+q-.055,c+q+.055,0,L,R0-.105,R0-.092); K.box('rail',c+q-.009,c+q+.009,0,L,R0-.092,R0-.03); K.box('rail',c+q-.033,c+q+.033,0,L,R0-.04,R0-.006); K.box('railtop',c+q-.026,c+q+.026,0,L,R0-.006,R0+.003)
        if wires:
            for z in(4.35,5.25): K.tube('cable',(c,0,z),(c,L,z),.008,n=5)
            for y in np.arange(2,L,4): K.tube('cable',(c,y,4.35),(c,y,5.25),.004,n=4)

def slab(S,depth,floor,lip,edge=.15,face='face'):
    K=S.K; K.bin='lm'; n=5
    for a in range(0,20,n): S.box(floor,edge,depth,a,a+n,T-.12,T)
    S.box(lip,0,edge,0,L,T-.19,T+.004); S.box(face,.16,.42,0,L,R0-.3,T-.19)
def dots(S,d,w,y0=0,y1=L,m='yellow'):
    S.K.bin='lm'; S.box(m,d,d+w,y0,y1,T,T+.006)
def bin_(S,d,y):
    K=S.K; K.bin='vol'; c=S.p(d,y,T)
    K.lathe('dark',c,[(.15,0),(.18,.02),(.20,.66),(.205,.70),(.17,.73),(.15,.70),(.14,.40)],18)
def rails(S,m,d,a,b,z0,z1,h=1.0,step=.115):
    """A steel balustrade between two points, level or raking."""
    K=S.K; K.bin='vol'; n=max(2,int(abs(b-a)/step)); g=lambda y:z0+(z1-z0)*(y-a)/(b-a)
    for z,r in((h,.026),(.88*h,.013),(.09,.013)): S.tube(m,(d,a,z0+z),(d,b,z1+z),r,n=8)
    for j in range(n+1):
        y=a+(b-a)*j/n; big=j%max(1,int(1.4/step))==0
        (S.beam(m,(d,y,g(y)),(d,y,g(y)+h),.045) if big else S.tube(m,(d,y,g(y)+.09),(d,y,g(y)+.88*h),.0075,n=5))
def palisade(S,m,d,h=1.75,gap=(99,99),curb=.12):
    K=S.K; K.bin='vol'; ok=lambda y:not gap[0]<=y<=gap[1]
    for y in np.arange(0,L,2.):
        if ok(y+.01): S.box(m,d-.045,d+.045,y-.045,y+.045,T,T+h+.14,.006); S.box(m,d-.055,d+.055,y-.055,y+.055,T+h+.14,T+h+.155)
    for y in np.arange(0,L,2.):
        if ok(y+1): [S.box(m,d-.02,d+.02,y,y+2,T+z,T+z+.05) for z in(.22,h-.14)]
    for y in np.arange(.1,L,.1):
        if ok(y): S.box(m,d+.02,d+.034,y-.021,y+.021,T+curb,T+h)
    K.bin='lm'; S.box('concrete',d-.10,d+.10,0,L,T,T+curb)
def mesh_fence(S,m,d,h=2.1):
    K=S.K; K.bin='vol'
    for y in np.arange(0,L,2.5): S.box(m,d-.03,d+.03,y-.03,y+.03,T,T+h+.05,.005)
    for y in np.arange(.05,L,.1): S.box(m,d-.0035,d+.0035,y-.0035,y+.0035,T+.08,T+h)
    for z in np.arange(.10,h+.01,.2): S.box(m,d-.0045,d+.0045,0,L,T+z-.004,T+z+.004)
    for z in(.08,h): S.box(m,d-.02,d+.02,0,L,T+z-.02,T+z+.02)
def beyond(S,d,wall,sod=(6.,),seed=1,win=.16,dz=-.6):
    """The street behind the fence at midnight."""
    K=S.K; r=random.Random(seed); K.bin='lm'; z=T+dz
    S.box('road',d,wall+.3,0,L,z-.05,z); y=0
    while y<L-.1:
        w=r.uniform(3.6,6.2); w=L-y if L-y-w<2.6 else w; h=r.uniform(3.0,5.4); o=r.uniform(0,.9); S.box('house',wall+o,wall+o+2,y+.03,y+w-.03,z,z+h); S.box('roofd',wall+o-.5,wall+o+2.4,y,y+w,z+h,z+h+.10)
        for q in np.arange(.7,w-1.2,1.7):
            lit=r.random()<win; S.box('dark',wall+o-.03,wall+o,y+q-.05,y+q+1.0,z+1.05,z+2.2); S.box(('warmwin' if r.random()<.7 else 'coolwin') if lit else 'dark',wall+o-.036,wall+o-.031,y+q,y+q+.95,z+1.1,z+2.15)
        y+=w
    K.bin='vol'
    for y in sod: S.tube('concrete',(wall-1.2,y,z),(wall-1.2,y,z+5.8),.10,.065,10); S.tube('greyst',(wall-1.2,y,z+5.6),(wall-2.4,y,z+5.95),.025,n=6); S.box('dark',wall-2.85,wall-2.3,y-.10,y+.10,z+5.93,z+6.02,.01); S.box('sod',wall-2.78,wall-2.38,y-.07,y+.07,z+5.90,z+5.93)
    for q in(0,.35,.62): S.tube('cable',(wall-1.2+q*.3,0,z+5.3-q),(wall-1.2+q*.3,L,z+5.3-q),.011,n=4)
def camera(S,d,y,z,drop=.3):
    K=S.K; K.bin='vol'; S.tube('steelw',(d,y,z),(d,y,z-drop),.014,n=8); S.beam('white',(d,y-.10,z-drop-.03),(d,y+.16,z-drop-.09),.075,.075,.012); S.beam('dark',(d,y+.16,z-drop-.09),(d,y+.175,z-drop-.093),.06,.06)
def extinguisher(S,d,y):
    K=S.K; K.bin='vol'; S.tube('redbtn',(d,y,T+.75),(d,y,T+1.18),.075,n=16); S.tube('redbtn',(d,y,T+1.18),(d,y,T+1.25),.075,.025,16); S.box('dark',d-.03,d+.03,y-.02,y+.07,T+1.24,T+1.29); S.tube('rubber',(d-.05,y+.03,T+1.24),(d-.07,y+.09,T+.86),.012,n=6)
def speaker(S,d,y,z):
    K=S.K; K.bin='vol'; S.box('cream',d-.10,d+.10,y-.16,y+.16,z-.11,z+.11,.012); S.box('dark',d-.104,d-.10,y-.13,y+.13,z-.08,z+.08)

# ------------------------------------------------------------------ Palmerah
def escalators(S):
    K=S.K; y0=FOOT
    N=int(RUNU/.4)+1
    pts=[u for u in np.concatenate([np.arange(-.2,2.4,.2),np.arange(2.4,.8+UP/SL-.4,1.),np.arange(.8+UP/SL-.4,RUNU+.45,.2)])]
    for d,_,up in ESC:
        c=d+.79   # centre line of the steps
        # steps: riser, tread, yellow demarcation. They move in the game.
        K.bin='step'
        for k in range(-1,N):
            u=k*.4; z=climb(u+.2)+T; K.flag=1+(k+1)+(64 if up else 0)
            S.box('tread',c-.5,c+.5,y0+u,y0+u+.402,z-.30,z); 
            for a,b in((-.5,-.455),(.455,.5)): S.box('comb',c+a,c+b,y0+u+.01,y0+u+.395,z,z+.002)
            S.box('comb',c-.45,c+.45,y0+u+.003,y0+u+.035,z,z+.002)
        K.flag=0
        # landing plates and combs
        K.bin='lm'
        for u0,u1,z in((-1.15,0,0),(RUNU,RUNU+1.25,UP)): S.box('stain',c-.62,c+.62,y0+u0,y0+u1,T+z,T+z+.012)
        K.bin='vol'
        for u,z in((-.12,0),(RUNU,UP)): S.box('comb',c-.5,c+.5,y0+u,y0+u+.12,T+z+.012,T+z+.02)
        for s in(-1,1):
            w=c+s*.56; o=c+s*.70
            K.bin='lm'; bm=K.bm('stain')
            # skirt beside the steps, sloping deck, outer cladding down to the floor
            def strip(m,prof,flip=False):
                b=K.bm(m); R=[[b.verts.new(S.p(dd,y0+u,max(T+.0,T+climb(u)+zz) if zz<-.2 else T+climb(u)+zz)) for dd,zz in prof] for u in pts]
                for A,B in zip(R,R[1:]):
                    for i in range(len(prof)-1): b.faces.new([A[i],A[i+1],B[i+1],B[i]] if (s*S.sd>0)!=flip else [B[i],B[i+1],A[i+1],A[i]])
            strip('stain',[(c+s*.505,-.10),(c+s*.505,.10),(c+s*.545,.155),(c+s*.70,.17),(c+s*.745,.15),(c+s*.745,.06)])
            strip('acp',[(c+s*.745,.06),(c+s*.745,-1.02)])
            # newel base
            for u,z in((-.62,0),(RUNU+.02,UP)): S.box('stain',min(c+s*.545,c+s*.745),max(c+s*.545,c+s*.745),y0+u,y0+u+.62,T+z,T+z+.155,.02)
            # toughened glass, with a joint every step or so
            K.bin='glass'; b=K.bm('glass'); g=[u for u in pts if -.2<=u]
            for A,B in zip(g,g[1:]):
                for q in(.004,-.004): b.faces.new([b.verts.new(S.p(w+s*.06+q,y0+uu,T+climb(uu)+zz)) for uu,zz in((A,.16),(B-.006,.16),(B-.006,.93),(A,.93))])
            for u,z,k in((-.2,0,-1),(g[-1],UP,1)):
                f=[S.p(w+s*.06,y0+u+k*.385*math.sin(t),T+z+.545-.385*math.cos(t)) for t in np.linspace(0,math.pi,10)]; b.faces.new([b.verts.new(q) for q in f])
            # rubber handrail on its aluminium guide
            K.bin='vol'
            curl=lambda u,z,k,r:[(u+k*r*math.sin(t),z+.55-r*math.cos(t)) for t in np.linspace(.12,math.pi,11)]
            P=curl(-.2,0,-1,.42)+[(u,climb(u)+.97) for u in pts if u>-.1]+curl(pts[-1],UP,1,.42)[::-1]
            S.pipe('rubber',[(w+s*.06,y0+u,T+z) for u,z in P],.040,n=10,ry=.017)
            P=curl(-.2,0,-1,.395)+[(u,climb(u)+.945) for u in pts if u>-.1]+curl(pts[-1],UP,1,.395)[::-1]
            S.pipe('alu',[(w+s*.06,y0+u,T+z) for u,z in P],.022,n=6,ry=.010)
        # green go lamp, emergency button, key panel
        S.box('green' if up else 'red',c+.62,c+.68,y0-.625,y0-.62,T+.075,T+.115); S.box('dark',c+.58,c+.72,y0-.622,y0-.60,T+.04,T+.13); S.tube('redbtn',(c-.65,y0-.35,T+.155),(c-.65,y0-.35,T+.18),.024,n=14)
        # white soffit under the truss
        K.bin='lm'; b=K.bm('white'); R=[[b.verts.new(S.p(dd,y0+u,max(T+.001,T+climb(u)-1.02))) for dd in(c-.745,c+.745)] for u in pts if climb(u)>1.0]
        for A,B in zip(R,R[1:]): b.faces.new([A[0],B[0],B[1],A[1]] if S.sd>0 else [A[1],B[1],B[0],A[0]])
VOID=(3.12,6.55,7.2,20.)
def palmerah(K,sec):
    D=DEPTH['palmerah']; hall=sec=='hall'; cover=sec!='open'
    for sd in(1,-1):
        S=Side(K,sd,hall and sd>0); slab(S,D,'granite','orange')
        S.box('granite2',.151,.70,0,L,T,T+.003)
        esc=hall and sd>0
        if esc:
            dots(S,.70,.30)
            for a,b,c,d in((1.0,3.7,3.5,3.8),(3.7,4.0,3.5,4.08),(4.0,5.5,3.78,4.08)): dots(S,a,b-a,c,d)
        else: dots(S,.70,.30)
        if not cover:
            # open end of the platform: mesh fence, slim masts, the night
            K.bin='lm'; S.box('concrete',D-.3,D,0,L,T,T+.22); mesh_fence(S,'greyst',D-.15,2.2)
            K.bin='vol'
            for y in(5.,15.):
                S.box('concrete',5.6,6.,y-.2,y+.2,T,T+.25,.02); S.tube('greyst',(5.8,y,T+.25),(5.8,y,4.1),.057,.045,14); S.tube('greyst',(5.8,y,3.98),(4.9,y,4.12),.028,n=8); S.box('greyst',4.42,5.0,y-.12,y+.12,4.08,4.16,.02); S.box('panelw',4.47,4.95,y-.09,y+.09,4.074,4.08)
            beyond(S,D,D+6.2,(3.,13.),5+sd); continue
        for y in((1.3,12.5,17.5) if esc else (2.5,7.5,12.5,17.5)):   # panelled piers; the bay before the escalators is clear
            r=.45; K.bin='lm'; x=S.f(2.55); y=S.y(y)
            K.box('granite2',x-r-.02,x+r+.02,y-r-.02,y+r+.02,T,T+.14,.008); K.box('acp',x-r,x+r,y-r,y+r,T+.14,4.05,.018)
            K.box('steelw',x-r-.05,x+r+.05,y-r-.05,y+r+.05,4.05,4.12,.01)
        # outer wall: solid base, open window bays, white head
        K.bin='lm'; w=D-.18
        for a in range(0,20,5):
            S.box('white',w,D+.06,a,a+5,T,.86); S.box('white',w,D+.06,a,a+5,2.55,4.42); S.box('white',w,D+.06,a,a+.55,.86,2.55); S.box('white',w,D+.06,a+4.45,a+5,.86,2.55)
            S.box('granite2',w-.02,w,a,a+5,T,T+.14); S.box('white',w-.05,D+.08,a+.5,a+4.5,.83,.875,.008)
            K.bin='vol'
            for h in(.875,1.72,2.50): S.box('alu',w+.06,w+.11,a+.55,a+4.45,h,h+.05,.004)
            for j in range(7): q=a+.55+j*.6417; S.box('alu',w+.06,w+.11,q-.025 if j else q,q+.025,.9,2.5,.004)
            K.bin='glass'
            for j in range(6):
                if (a//5*7+j*3)%5: q=a+.58+j*.6417; K.quad('glass',S.p(w+.085,q,1.77),S.p(w+.085,q+.585,1.77),S.p(w+.085,q+.585,2.5),S.p(w+.085,q,2.5))
            K.bin='lm'
        # navy steel under the transfer hall
        K.bin='lm'; v0,v1,vy0,vy1=VOID
        for y in np.arange(1.25,L,2.5):
            if esc and y>vy0: S.ibeam('navy',(-3.62,y,4.17),(v0-.02,y,4.17),.20,.46); S.ibeam('navy',(v1+.31,y,4.17),(D,y,4.17),.20,.46)
            else: S.ibeam('navy',(-3.62,y,4.17),(D,y,4.17),.20,.46)
        for d in(-1.6,-.2,2.55,7.2): S.ibeam('navy',(d,0,4.20),(d,L,4.20),.16,.36)
        if esc:
            K.corr('deck',S.f(-3.62),4.42,S.f(v0),4.42); K.corr('deck',S.f(v1+.31),4.42,S.f(D),4.42); K.corr('deck',S.f(v0),4.42,S.f(v1),4.42,L-vy0,L)
            # the well: white upstands, then the light of the empty hall upstairs
            S.box('white',v0-.12,v0,vy0-.12,L,3.92,UP+T); S.box('white',v0-.12,v1+.12,vy0-.12,vy0,3.92,UP+T)
            S.box('granite',-3.62,v0-.12,0,L,UP+T-.10,UP+T); S.box('granite',v1+.32,D+1,0,L,UP+T-.10,UP+T); S.box('granite',v0-.12,v1+.12,0,vy0-.12,UP+T-.10,UP+T); S.box('granite',v0,v1,FOOT+RUNU+1.2,L,UP+T-.10,UP+T)
            rails(S,'steelw',v0-.06,vy0,L,UP+T,UP+T,1.05)
            # the big blank wall that climbs beside the escalators into the hall above
            K.bin='lm'
            for a in np.arange(4.3,19.9,3.14): S.box('white',v1+.02,v1+.30,a,min(L,a+3.14),T+.16,UP+3.3)
            S.box('granite2',v1-.005,v1+.315,4.285,L,T,T+.16); S.box('acp',v1-.01,v1+.32,4.24,4.31,T,4.42,.006); S.box('white',v1-.03,v1+.33,4.3,L,UP+3.3,UP+3.42)
            K.bin='vol'; S.tube('steelw',(v0-.06,vy0-.06,UP+1.02),(v1+.06,vy0-.06,UP+1.02),.026,n=8)
            for q in np.arange(v0,v1,.115): S.tube('steelw',(q,vy0-.06,UP+T),(q,vy0-.06,UP+.9),.0075,n=5)
            K.bin='lm'; S.box('white',D-.1,D+.1,-0,L,UP+T,UP+3.1); 
            for y in np.arange(0,L,2.5):    # arched blue trusses of the hall roof
                arc=[(-3.62+(D+3.62)*t, UP+3.0+2.7*math.cos(math.pi/2*t)) for t in np.linspace(0,1,13)]; K.bin='vol'
                for q in(0,.42): S.pipe('navy',[(d,y,z+q) for d,z in arc],.045,n=6)
                for j in range(12): S.tube('navy',(arc[j][0],y,arc[j][1]+(.42 if j%2 else 0)),(arc[j+1][0],y,arc[j+1][1]+(0 if j%2 else .42)),.02,n=5)
            K.bin='lm'; b=K.bm('white'); A=[[b.verts.new(S.p(d,y,z+.52)) for d,z in arc] for y in(0,L)]
            for i in range(12): b.faces.new([A[0][i],A[0][i+1],A[1][i+1],A[1][i]])
            K.bin='vol'
            for y in(3.75,8.75,13.75,18.75): lamp_tube(K,S.f(1.4),S.y(y),UP+4.7,'tube',1.4); lamp_tube(K,S.f(6.6),S.y(y),UP+3.9,'tube',1.4)
            for y,z in((5.6,3.62),(8.6,5.0),(11.4,6.6),(14.2,8.0)): lamp_tube(K,S.f(v1-.09),S.y(y),z,'tube',1.4)
            for y in(1.6,): lamp_tube(K,S.f(7.35),S.y(y),3.55,'tube',1.4)
            lamp_tube(K,S.f(2.75),S.y(9.2),3.62,'tube',1.4)
        else: K.corr('deck',S.f(-3.62),4.42,S.f(D),4.42)
        # plain enamel pendants: most are lit, a few have died
        r=random.Random(sec+str(sd)); K.bin='vol'
        for y in(0.,5.,10.,15.):
            for d in(1.35,4.75):
                if esc and d>3 and y>4: continue
                on=r.random()<.80; c=S.p(d,y,3.42); S.tube('cable',(d,y,3.72),(d,y,4.42),.007,n=5); K.lathe('dark',c,[(.035,.30),(.05,.29),(.055,.20),(.10,.17),(.17,.09),(.205,0),(.212,-.005)],22); K.lathe('white',c,[(.208,0),(.165,.085),(.06,.16)],22)
                if on: K.lamps.append([round(c[0],3),3.45,-S.y(y),0,1,'dome'])
                K.lathe('dome' if on else 'tubed',c,[(.001,-.005),(.05,.005),(.066,.04),(.055,.09),(.03,.13)],14)
        # cable tray, conduit, sprinkler main
        for d in(3.3,): 
            if not esc: S.box('alu',d-.13,d+.13,0,L,3.80,3.812); S.box('alu',d-.13,d-.12,0,L,3.80,3.86); S.box('alu',d+.12,d+.13,0,L,3.80,3.86); [S.tube('cable',(d+q,0,3.828),(d+q,L,3.828),.012,n=6) for q in(-.08,-.03,.03,.07)]
        S.tube('redbtn',(7.55,0,3.72),(7.55,L,3.72),.042,n=10); S.tube('pvc',(7.75,0,3.66),(7.75,L,3.66),.022,n=8)
        camera(S,1.75,11.4,3.95,.22); speaker(S,3.02,16.,3.5)
        if esc: escalators(S)
        if hall:
            bin_(S,3.35 if sd<0 else 7.4,5.0); extinguisher(S,D-.29,4.75)
        elif sd>0 or True: bin_(S,3.4,17.5)
        beyond(S,D+.1,D+6.4,(8.,),5+sd,.10)
    track(K,(-4.,0.),False)

# ------------------------------------------------------------------ Kebayoran
def kebayoran(K,sec):
    hall=sec=='hall'; D=6.
    for sd in(1,-1):
        S=Side(K,sd); isl=sd<0; W=ISLAND_W if isl else D
        slab(S,W,'epoxy','orange' if not isl else 'sand')
        for a in(.80,.868,.936): S.box('yline',a,a+.036,0,L,T,T+.003)
        for y in np.arange(.8,L,2.41): S.box('redbtn',1.16,1.24,y,y+.17,T,T+.002)
        if isl:
            S.box('sand',W-.14,W,0,L,T-.18,T+.005); S.box('face',W-.40,W-.15,0,L,R0-.3,T-.12)
            for a in(W-.98,W-.91,W-.84): S.box('yline',a,a+.036,0,L,T,T+.003)
        P0=3.3 if isl else 4.1
        for y in(2,6,10,14,18):   # tapering white steel trees
            K.bin='lm'; b=K.bm('steelw')
            S.box('steelw',P0-.24,P0+.24,y-.20,y+.20,T,T+.03,.006)
            arms=[-1] if not isl else [-1,1]
            S.beam('steelw',(P0,y,T+.03),(P0,y,2.0),.26,.20,.02)
            for k in arms:
                reach=P0-.15 if k<0 else W-.15-P0; C=[]
                for t in np.linspace(0,1,15):
                    a=t*math.pi/2; dd=1.15*(1-math.cos(a)); zz=1.95+1.12*math.sin(a); C.append((dd,zz))
                C+=[(1.15+(reach-1.15)*t,3.07+.42*t) for t in np.linspace(.12,1,7)]
                R=[]
                for i,(a0,z0) in enumerate(C):
                    A=C[max(i-1,0)]; B=C[min(i+1,len(C)-1)]; l=math.hypot(B[0]-A[0],B[1]-A[1]); tx,tz=(B[0]-A[0])/l,(B[1]-A[1])/l; h=.125-.062*a0/reach
                    R.append([b.verts.new(S.p(P0+k*(a0+o*tz*h),y+w*.075,z0-o*tx*h)) for o,w in((-1,-1),(1,-1),(1,1),(-1,1))])
                for A,B in zip(R,R[1:]):
                    for i in range(4): b.faces.new([A[i],A[(i+1)%4],B[(i+1)%4],B[i]])
                b.faces.new(R[0]); b.faces.new(R[-1])
            if not isl: S.beam('steelw',(P0,y,2.45),(D-.05,y,2.98),.13,.16,.01)
            K.bin='vol'; q=P0+.02   # rainwater pipe with its elbows
            S.pipe('pvc',[(q,y+.17,2.9),(q,y+.17,T+.22),(q,y+.18,T+.12),(q-.06,y+.20,T+.07),(q-.24,y+.20,T+.065)],.045,n=10)
            for z in(.35,1.3,2.4): S.tube('pvc',(q,y+.17,z),(q,y+.17,z+.05),.054,n=10)
        K.bin='vol'
        ridge=lambda d:3.20+.42*abs(d-P0)/P0 if isl else (3.18+.42*max(0,P0-d-.6)/3.5 if d<P0 else 3.18-.09*(d-P0))
        for d in np.arange(.25,W,.92): S.beam('steelw',(d,0,ridge(d)+.09),(d,L,ridge(d)+.09),.05,.09)
        for y in(0,4,8,12,16):   # slim tie rods crossing each bay
            S.tube('greyst',(.4,y+2,ridge(.4)+.05),(3.,y+6 if y<16 else 20,ridge(3.)+.05),.008,n=5)
        K.bin='lm'
        if isl: K.corr('roofg',S.f(-.1),ridge(-.1)+.15,S.f(P0),ridge(P0)+.15); K.corr('roofg',S.f(P0),ridge(P0)+.15,S.f(W+.1),ridge(W+.1)+.15)
        else: K.corr('roofg',S.f(-.15),ridge(-.15)+.15,S.f(P0-.6),ridge(P0-.6)+.15); K.corr('roofg',S.f(P0-.6),ridge(P0-.6)+.15,S.f(D+.5),ridge(D+.5)+.15)
        K.bin='vol'; S.box('steelw',-.20,-.14,0,L,ridge(0)+.06,ridge(0)+.26)
        r=random.Random(sec+str(sd))
        for y in(4,8,12,16,20):
            m=r.choice(['tube','tube','tube','tubeg','tubed']); lamp_tube(K,S.f(1.75),y-.0,ridge(1.75)-.02,m,1.2,False)
            if y%8==4: lamp_tube(K,S.f(4.9),y,2.98 if not isl else 3.2,'tube' if y!=12 else 'tubew',1.2,False)
        S.tube('pvc',(2.6,0,ridge(2.6)+.02),(2.6,L,ridge(2.6)+.02),.014,n=6)
        if isl:
            bin_(S,4.,16.6); camera(S,2.2,9.,3.45)
            if hall: mosaic_piers(S,3.3,(4,12))
            continue
        palisade(S,'teal',5.82,1.72,(99,99) if not hall else (10.,16.))
        bin_(S,5.2,17.2 if not hall else 8.4); camera(S,2.2,7.,3.35)
        if hall: concourse(S)
        else:
            K.bin='lm'; S.box('white',9.3,9.5,0,L,T-.4,4.6)
            for y in(3.,8.,13.,18.): S.box('concrete',9.18,9.32,y-.2,y+.2,T-.4,4.6); 
            K.bin='vol'
            for y in(5.5,15.5): S.box('dark',9.24,9.3,y-1.1,y+1.1,1.,2.4); [S.box('alu',9.22,9.26,y+q-.02,y+q+.02,1.,2.4) for q in(-1.1,-.37,.37,1.1)]; S.box('coolwin' if y<9 else 'dark',9.236,9.24,y-1.05,y-.40,1.05,2.35)
            K.bin='lm'; S.box('road',6.,9.4,0,L,T-.45,T-.4)
        # nothing behind but a lit wall and the dark above it
    K.bin='lm'; e=THIRD-1.62; K.box('face',e-3.3,e-.09,0,L,R0-.26,T-.11); K.box('concrete',e-3.36,e,0,L,T-.11,T); K.box('white',e-3.6,e-3.3,0,L,T,3.5); K.corr('roofg',e-3.8,3.35,e+.2,3.2)
    K.bin='vol'
    for y in(2.5,7.5,12.5,17.5): K.box('steelw',e-1.9,e-1.76,y-.07,y+.07,T,3.25); K.box('dark',e-3.3,e-3.27,y-1.,y+1.,.9,2.2); lamp_tube(K,e-1.4,y,3.06,'tubeg' if y<8 else 'tube',1.2,False)
    if hall: bridge(K)
    track(K,(-4.,0.,THIRD),True)
def mosaic_piers(S,d,ys):
    K=S.K; K.bin='lm'
    for y in ys: S.box('mosaic',d-.36,d+.36,y-.36,y+.36,T,1.15,.008); S.box('white',d-.33,d+.33,y-.33,y+.33,1.15,5.2,.01)
def concourse(S):
    """Cream stairs behind the paling, up to the footbridge."""
    K=S.K; mosaic_piers(S,6.75,(9.2,16.9)); K.bin='lm'
    S.box('epoxy',6.,9.4,9.,17.5,T-.12,T); S.box('road',6.,9.4,0,9.,T-.45,T-.4); S.box('road',6.,9.4,17.5,L,T-.45,T-.4)
    S.box('white',9.4,9.6,0,L,T-.4,7.); n=25
    for j in range(n):   # one long flight parallel to the track
        y=15.6-.29*j; z=T+.178*(j+1); S.box('concrete',7.3,9.3,y-.29,y,max(T,z-.5),z); 
    for d in(7.3,9.25): rails(S,'cream',d,15.6,15.6-.29*n,T+.12,T+.178*n,1.02)
    S.box('cream',7.22,7.32,15.6-.29*n,15.6,T,T+.02)
    b=K.bm('cream'); 
    q=[S.p(7.27,15.75,T),S.p(7.27,15.6-.29*n,T+.178*n-.38),S.p(7.27,15.6-.29*n,T+.178*n+.08),S.p(7.27,15.75,T+.22)]; b.faces.new([b.verts.new(p) for p in q]); b.faces.new([b.verts.new(p) for p in q[::-1]])
    S.box('concrete',6.4,9.4,0,15.6-.29*n,T+.178*n-.25,T+.178*n)
    K.bin='vol'
    for y in(4.,12.8,18.4): lamp_tube(K,S.f(8.6),y,4.1 if y<9 else 5.3,'tubew',1.2)
def bridge(K):
    K.bin='lm'; K.box('concrete',F-ISLAND_W-3,E+9.4,.6,4.2,4.45,4.75); 
    for y in(.55,4.15): K.box('white',F-ISLAND_W-3,E+9.4,y,y+.10,4.2,5.0)
    S=Side(K,1); K.bin='vol'
    for y in(.62,4.2):
        for z in(5.95,5.8,5.1): K.tube('steelw',(F-9,y,z),(E+9,y,z),.022,n=6)
        for x in np.arange(F-9,E+9,.14): K.tube('steelw',(x,y,5.0),(x,y,5.8),.008,n=4)
    for x in(-9.,-2.,5.): lamp_tube(K,x,2.4,4.36,'tube',1.2,False)

# ------------------------------------------------------------------ Pondok Ranji
def pondokranji(K,sec):
    hall=sec=='hall'; D=6.2
    for sd in(1,-1):
        S=Side(K,sd); slab(S,D,'asphalt','orange'); dots(S,.62,.40); S.box('yline',.25,.35,0,L,T,T+.003)
        K.bin='lm'; y0=2.5
        for y in(2.5,7.5,12.5,17.5):
            S.tube('greyst',(2.5,y,T),(2.5,y,3.02),.095,n=20); S.box('greyst',2.30,2.70,y-.2,y+.2,T,T+.025,.005)
            K.bin='vol'
            for q in(-1,1):
                for w in(-1,1): S.tube('stain',(2.5+q*.15,y+w*.15,T+.025),(2.5+q*.15,y+w*.15,T+.055),.014,n=6)
            for d in(1.1,3.9): S.tube('greyst',(2.5,y,2.15),(d,y,2.98),.042,n=12)
            S.tube('greyst',(2.5,y,2.15),(2.5,y+.95,2.86),.032,n=10); S.tube('greyst',(2.5,y,2.15),(2.5,y-.95,2.86),.032,n=10)
            K.bin='lm'; S.ibeam('greyst',(.05,y,3.10),(D,y,3.22),.12,.18)
        K.bin='vol'   # open lattice girder along the posts
        for z in(2.36,2.90): S.box('greyst',2.47,2.53,0,L,z-.025,z+.025)
        for j in range(24): a,b=(2.38,2.88) if j%2 else (2.88,2.38); S.beam('greyst',(2.5,j*L/24,a),(2.5,(j+1)*L/24,b),.032)
        for d in np.arange(.2,D,.86): S.box('greyst',d-.025,d+.025,0,L,3.185+.02*d,3.265+.02*d)
        K.bin='lm'; K.corr('roofd',S.f(.0),3.27,S.f(D+.2),3.40); S.box('sheetg',-.05,0,0,L,3.02,3.44)
        r=random.Random(sec+str(sd)); 
        for y in(0,5,10,15):
            lamp_tube(K,S.f(1.45),y+1.,2.98,r.choice(['tube','tube','tubed','tube']),1.2); lamp_tube(K,S.f(4.5),y+3.2,3.02,r.choice(['tube','tube','tubeg']),1.2)
        S.tube('pvc',(3.1,0,3.05),(3.1,L,3.05),.016,n=6); camera(S,1.9,13.2,3.18)
        w=D-.22; K.bin='lm'
        if hall and sd>0:
            # ticket gates through the wall, closed for the night
            for a,b in((0,3.0),(7.6,12.2),(13.3,20)): S.box('white',w,D,a,b,T,3.3)
            S.box('white',w,D,3.0,7.6,2.45,3.3); S.box('white',w,D,12.2,13.3,2.15,3.3)
            S.box('granite',w,D+4.6,3.0,7.6,T-.1,T); S.box('white',D+4.5,D+4.7,2.8,7.8,T,2.6); S.box('white',D,D+4.6,2.86,3.,T,2.6); S.box('white',D,D+4.6,7.6,7.74,T,2.6); S.box('white',D,D+4.6,3.,7.6,2.6,2.7)
            K.bin='vol'; S.box('dark',D+4.42,D+4.5,4.1,6.5,T,2.2); 
            for q in range(5): S.box('alu',D+4.40,D+4.44,4.1+q*.6-.02,4.1+q*.6+.02,T,2.2)
            for q in range(14): S.box('alu',D+4.38,D+4.41,4.1,6.5,T+.08+q*.155,T+.10+q*.155)
            for a in(3.3,4.35,5.40,6.45):
                S.box('stain',D+.9,D+2.3,a,a+.26,T,T+.95,.03); S.box('dark',D+.88,D+2.32,a-.01,a+.27,T+.95,T+1.0,.012); S.box('gatec',D+.895,D+.9,a+.06,a+.20,T+.6,T+.86); S.box('red',D+.89,D+.895,a+.09,a+.17,T+.7,T+.78)
                if a<6: K.quad('teal2',S.p(D+1.6,a+.27,T+.2),S.p(D+1.6,a+.62,T+.25),S.p(D+1.6,a+.62,T+.8),S.p(D+1.6,a+.27,T+.85)); K.quad('teal2',S.p(D+1.6,a+1.04,T+.2),S.p(D+1.6,a+.69,T+.25),S.p(D+1.6,a+.69,T+.8),S.p(D+1.6,a+1.04,T+.85))
            for a in(4.,6.6): S.box('panelw',D+1.6,D+2.8,a-.15,a+.15,2.585,2.595); S.box('alu',D+1.56,D+2.84,a-.19,a+.19,2.59,2.6)
            K.bin='lm'; S.box('dark',w+.02,w+.06,12.2,13.3,T,2.15); K.bin='vol'; S.box('greyst',w-.02,w+.03,12.22,13.28,T,2.13,.006); S.tube('stain',(w-.07,12.36,.95),(w-.07,12.36,1.12),.011,n=8); [S.box('dark',w-.026,w-.02,12.5,13.0,T+.25+q*.045,T+.27+q*.045) for q in range(7)]
            for q in(2.94,7.6): S.box('alu',w-.03,w+.02,q,q+.06,T,2.45,.004)
            S.box('steelw',w-.36,w-.02,17.3,18.15,2.35,2.93,.02); S.tube('dark',(w-.37,17.62,2.64),(w-.36,17.62,2.64),.21,n=24); [S.tube('steelw',(w-.375,17.62,2.64),(w-.373,17.62,2.64),q,n=24) for q in(.03,)]; S.pipe('pvc',[(w-.1,17.3,2.42),(w-.05,17.25,2.3),(w-.05,17.25,T+.1)],.014,n=6)
            bin_(S,5.5,8.3); extinguisher(S,w-.10,11.6)
        else:
            for a in range(0,20,4): S.box('white',w,D,a+.13,a+4,T+.38,2.52); S.box('greyst',w-.04,D,a,a+.13,T,2.62); S.box('face',w-.01,D,a+.13,a+4,T,T+.38)
            S.box('greyst',w-.05,D+.02,0,L,2.52,2.60)
            bin_(S,5.4,7.2)
        if hall and sd>0:
            K.bin='lm'
            for j in range(80): S.box('stripe' if j%16 in(0,1,2) else('sheetg' if j%3 else 'steelw'),D+.8+.05*(j%2),D+1.2,j*.25,j*.25+.25,3.75,8.4)
            S.box('dark',D+.75,D+1.3,0,L,3.55,3.75)
        beyond(S,D+(5. if hall and sd>0 else .1),D+7.,(9.,) if sd<0 else (4.,14.),11+sd,.12)
    track(K,(-4.,0.),True)

# ------------------------------------------------------------------ Jurangmangu
def jurangmangu(K,sec):
    hall=sec=='hall'; D=5.8
    for sd in(1,-1):
        S=Side(K,sd); slab(S,D,'asphalt2','orange'); dots(S,.78,.40)
        for y in(1.8,6.8,11.8,16.8):
            K.bin='lm'; S.box('concrete',3.06,3.54,y-.24,y+.24,T,T+.92,.02); S.tube('greyst',(3.3,y,T+.92),(3.3,y,3.32),.085,n=18)
            K.bin='vol'; S.box('greyst',3.12,3.48,y-.18,y+.18,T+.92,T+.945)
            for d,z in((1.1,3.30),(5.3,3.12)): S.tube('greyst',(3.3,y,T+1.7),(d,y,z),.045,n=12)
            S.box('steelw',3.14,3.46,y+.09,y+.26,T+1.95,T+2.42,.01)
            K.bin='lm'; S.ibeam('greyst',(-.1,y,3.45),(D,y,3.12),.11,.16)
        K.bin='vol'
        for d in np.arange(.2,D,.95): S.box('greyst',d-.025,d+.025,0,L,3.50-.057*d,3.58-.057*d)
        K.bin='lm'; K.corr('roofd',S.f(-.2),3.61,S.f(D+.1),3.25); S.box('steelw',-.24,-.19,0,L,3.42,3.74)
        r=random.Random(sec+str(sd))
        for y in(0,5,10,15): lamp_tube(K,S.f(2.),y+1.6,3.28,r.choice(['tube','tube','tubed']),1.2); lamp_tube(K,S.f(4.6),y+1.6,3.10,r.choice(['tube','tubew','tubed','tube']),1.2)
        camera(S,2.4,9.,3.4); bin_(S,4.9,10.4)
        if sd<0:
            K.bin='lm'; S.box('white',D-.2,D,0,L,T,3.2); K.bin='vol'
            for y in(.6,3.3,12.,14.7): S.box('greyst',D-.25,D-.2,y,y+2.4,T,2.15); [S.box('dark',D-.257,D-.25,y,y+2.4,T+z,T+z+.012) for z in np.arange(.12,2.1,.12)]; S.box('cream',D-.34,D-.2,y-.05,y+2.45,2.15,2.40,.01)
        else: mesh_fence(S,'teal',D-.15,2.05)
        beyond(S,D+.1,D+6.,(6.,16.),21+sd,.12)
    if hall: K.bin='lm'; K.box('concrete',-14,12,3.,13.,5.2,5.9); K.box('concrete',-14,12,2.8,3.,4.9,6.7); K.box('concrete',-14,12,13.,13.2,4.9,6.7)
    track(K,(-4.,0.),True)

# ------------------------------------------------------------------ Sudimara
def sudimara(K,sec):
    """Butterfly canopy whose valley gutter rotted through years ago. It still drips when the rain is over."""
    hall=sec=='hall'
    for sd in(1,-1):
        S=Side(K,sd); isl=sd<0; D=ISLAND_W if isl else 5.6; P=3.2 if isl else 2.9
        slab(S,D,'oldfloor','sand'); dots(S,.66,.38); S.box('yline',.36,.45,0,L,T,T+.003)
        if isl: S.box('sand',D-.15,D,0,L,T-.18,T+.005); S.box('face',D-.42,D-.16,0,L,R0-.3,T-.12); dots(S,D-1.04,.38)
        V0=3.02; rise=lambda d:V0+.21*abs(d-P)
        for y in(2,6,10,14,18):
            K.bin='lm'; S.box('concrete',P-.22,P+.22,y-.22,y+.22,T,T+.16,.02); S.box('steelw',P-.11,P+.11,y-.11,y+.11,T+.16,V0+.05,.012)
            for q in(-1,1):
                end=P+q*(P-.1) if q<0 else D-.05
                S.beam('steelw',(P,y,V0-.02),(end,y,rise(end)-.02),.11,.17,.01); S.beam('steelw',(P,y,2.25),(P+q*1.35,y,rise(P+q*1.35)-.10),.075,.09,.008)
            K.bin='vol'; S.pipe('pvc',[(P+.02,y+.155,V0-.05),(P+.02,y+.155,T+.24),(P+.02,y+.17,T+.12),(P+.02,y+.34,T+.05)],.042,n=10)
            [S.tube('steelw',(P+.02,y+.155,z),(P+.02,y+.155,z+.03),.051,n=10) for z in(.6,1.7,2.6)]
        K.bin='vol'
        ds=[d for d in np.arange(.12,D,.80) if abs(d-P)>.3]
        for d in ds: S.box('steelw',d-.03,d+.03,0,L,rise(d)+.065,rise(d)+.145)
        K.bin='lm'
        K.corr('roofp',S.f(-.1),rise(-.1)+.15,S.f(P-.15),rise(P-.15)+.15,pitch=.25,amp=.028); K.corr('roofp',S.f(P+.15),rise(P+.15)+.15,S.f(D+.1),rise(D+.1)+.15,pitch=.25,amp=.028)
        # the gutter: a stained tray and the green beam beneath it
        S.box('moss',P-.05,P+.05,0,L,V0+.0,V0+.12); S.box('rail',P-.16,P+.16,0,L,V0+.12,V0+.14); S.box('steelw',P-.17,P-.155,0,L,V0+.12,V0+.24); S.box('steelw',P+.155,P+.17,0,L,V0+.12,V0+.24)
        K.bin='vol'; S.box('sand',-.14,-.10,0,L,rise(0)+.0,rise(0)+.26); r=random.Random(sec+str(sd)+'c')
        for j in range(4):
            y=r.uniform(1,15); S.pipe('cable',[(P+.2,y+q*3.4,V0+.02-.18*math.sin(math.pi*q)) for q in np.linspace(0,1,9)],.008,n=5)
        for y in(4.,8.,12.,16.,20.):
            m=r.choice(['tube','tubed','tubeg','tube','tubew']); lamp_tube(K,S.f(1.55),y,rise(1.55)-.02,m,1.2)
            if y in(8.,16.): lamp_tube(K,S.f(4.5),y-1,rise(4.5)-.02,r.choice(['tube','tubeg','tubed']),1.2)
        camera(S,2.2,11.,3.15)
        if isl:
            bin_(S,3.8,12.6); continue
        K.bin='lm'; S.box('concrete',5.38,D,0,L,T,T+.14); mesh_fence(S,'teal2',5.48,2.05)
        bin_(S,4.9,10.9)
        for y in((8.6,17.2) if hall else (3.4,14.8)):
            K.bin='vol'; K.lathe('pot',S.p(4.95,y,T),[(.16,0),(.20,.05),(.245,.44),(.265,.46),(.265,.50),(.235,.50),(.22,.43),(.02,.42)],20); q=random.Random(int(y*9))
            for i in range(26):   # what is left of the plants
                a=q.uniform(0,6.283); h=q.uniform(.45,1.05); c=S.p(4.95,y,T+.42); R=.34*h
                K.pipe('rail',[(c[0]+math.cos(a)*R*t*t,c[1]+math.sin(a)*R*t*t,c[2]+h*t*(1-.25*t)) for t in(0,.35,.7,1.)],.0045,n=4)
        beyond(S,D+.1,D+8.,(5.,),31,.10,-.7)
    K.bin='lm'; e=THIRD-1.62; K.box('face',e-3.3,e-.09,0,L,R0-.26,T-.11); K.box('concrete',e-3.36,e,0,L,T-.11,T); K.box('white',e-3.6,e-3.3,0,L,T,3.2); K.corr('roofd',e-3.8,3.35,e+.2,3.2)
    K.bin='vol'
    for y in(3.,13.): K.box('steelw',e-1.9,e-1.76,y-.07,y+.07,T,3.25); lamp_tube(K,e-1.4,y,3.06,'tubeg' if y<8 else 'tubed',1.2,False)
    track(K,(-4.,0.,THIRD),True)
BUILD=dict(palmerah=palmerah,kebayoran=kebayoran,pondokranji=pondokranji,jurangmangu=jurangmangu,sudimara=sudimara)
