// Bakes how light from every direction reaches each point of a figure, with
// its own soft shadows and one bounce (second order spherical harmonics),
// and grows hair along the flow of the modelled locks as Gaussian strands.
//   light figure.scene out.light [out.hair strands ghost|guide]
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <cstring>
#include <vector>
#include <algorithm>
#include <unordered_map>
using namespace std;typedef float F;
struct V{F x=0,y=0,z=0;F operator[](int i)const{return(&x)[i];}};
static V operator+(V a,V b){return{a.x+b.x,a.y+b.y,a.z+b.z};}static V operator-(V a,V b){return{a.x-b.x,a.y-b.y,a.z-b.z};}static V operator*(V a,F s){return{a.x*s,a.y*s,a.z*s};}
static F dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}static V cross(V a,V b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}static F len(V a){return sqrt(dot(a,a));}static V unit(V a){F l=len(a);return l>1e-12f?a*(1/l):V{0,1,0};}
static V least(V a,V b){return{min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}static V most(V a,V b){return{max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
struct Rng{uint32_t s;F operator()(){s^=s<<13;s^=s>>17;s^=s<<5;return(s>>8)/16777216.f;}};static Rng seed(uint32_t a){a=(a^61)^(a>>16);a*=9;a^=a>>4;a*=0x27d4eb2d;a^=a>>15;return{a|1};}
static vector<V> P,N;static vector<uint32_t> T;static vector<uint8_t> M,H;
struct Node{V lo,hi;int a,n;};static vector<Node> B;static vector<int> I;
static void build(int at,int a,int n){V lo{1e9,1e9,1e9},hi{-1e9,-1e9,-1e9},cl=lo,ch=hi;for(int i=a;i<a+n;i++){V c{};for(int k=0;k<3;k++){V p=P[T[I[i]*3+k]];lo=least(lo,p);hi=most(hi,p);c=c+p*(1/3.f);}cl=least(cl,c);ch=most(ch,c);}
  B[at]={lo,hi,a,n};if(n<=4)return;V e=ch-cl;int ax=e.x>e.y?(e.x>e.z?0:2):(e.y>e.z?1:2);int m=n/2;nth_element(I.begin()+a,I.begin()+a+m,I.begin()+a+n,[&](int p,int q){return P[T[p*3]][ax]+P[T[p*3+1]][ax]+P[T[p*3+2]][ax]<P[T[q*3]][ax]+P[T[q*3+1]][ax]+P[T[q*3+2]][ax];});
  int c=B.size();B.resize(c+2);B[at].a=c;B[at].n=0;build(c,a,m);build(c+1,a+m,n-m);}
struct Hit{F t;int i;F u,v;};
static Hit trace(V o,V d,F far){Hit h{far,-1,0,0};V r{1/d.x,1/d.y,1/d.z};int st[64],s=0;st[s++]=0;
  auto box=[&](const Node&b){F a=(b.lo.x-o.x)*r.x,c=(b.hi.x-o.x)*r.x,lo=min(a,c),hi=max(a,c);a=(b.lo.y-o.y)*r.y;c=(b.hi.y-o.y)*r.y;lo=max(lo,min(a,c));hi=min(hi,max(a,c));a=(b.lo.z-o.z)*r.z;c=(b.hi.z-o.z)*r.z;lo=max(lo,min(a,c));hi=min(hi,max(a,c));return hi>=max(lo,0.f)&&lo<h.t?lo:1e9f;};
  while(s){const Node&b=B[st[--s]];if(b.n){for(int k=b.a;k<b.a+b.n;k++){int i=I[k];V a=P[T[i*3]],e=P[T[i*3+1]]-a,f=P[T[i*3+2]]-a,p=cross(d,f);F q=dot(e,p);if(fabs(q)<1e-14f)continue;q=1/q;V w=o-a;F u=dot(w,p)*q;if(u<0||u>1)continue;V g=cross(w,e);F v=dot(d,g)*q;if(v<0||u+v>1)continue;F t=dot(f,g)*q;if(t>1e-5f&&t<h.t)h={t,i,u,v};}}
    else{F x=box(B[b.a]),y=box(B[b.a+1]);if(x<y){if(y<1e8f)st[s++]=b.a+1;if(x<1e8f)st[s++]=b.a;}else{if(x<1e8f)st[s++]=b.a;if(y<1e8f)st[s++]=b.a+1;}}}return h;}
static void sh(V d,F*o){o[0]=.282095f;o[1]=.488603f*d.y;o[2]=.488603f*d.z;o[3]=.488603f*d.x;o[4]=1.092548f*d.x*d.y;o[5]=1.092548f*d.y*d.z;o[6]=.315392f*(3*d.z*d.z-1);o[7]=1.092548f*d.x*d.z;o[8]=.546274f*(d.x*d.x-d.y*d.y);}
struct Grid{F c;unordered_map<uint64_t,vector<int>> m;static uint64_t k(int a,int b,int d){return(uint64_t(a+4096)<<40)|(uint64_t(b+4096)<<20)|uint64_t(d+4096);}
  void add(int i){V p=P[i];m[k(floor(p.x/c),floor(p.y/c),floor(p.z/c))].push_back(i);}
  int near(V p,F&best)const{int r=-1;best=1e9;int a=floor(p.x/c),b=floor(p.y/c),d=floor(p.z/c);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){auto f=m.find(k(a+x,b+y,d+z));if(f!=m.end())for(int i:f->second){F q=dot(P[i]-p,P[i]-p);if(q<best)best=q,r=i;}}best=sqrt(best);return r;}};
int main(int c,char**v){
  FILE*f=fopen(v[1],"rb");uint32_t h[2];if(!f||fread(h,4,2,f)!=2)return 1;int n=h[0],m=h[1];P.resize(n);N.resize(n);T.resize(m*3);M.resize(n);H.resize(n);size_t ok=fread(P.data(),12,n,f)+fread(N.data(),12,n,f)+fread(T.data(),4,m*3,f)+fread(M.data(),1,n,f)+fread(H.data(),1,n,f);fclose(f);if(ok!=size_t(4*n+3*m))return 2;
  I.resize(m);for(int i=0;i<m;i++)I[i]=i;B.reserve(m*2);B.resize(1);build(0,0,m);
  const int R=getenv("RAYS")?atoi(getenv("RAYS")):256;vector<F> A(n*9),C(n*9);
  // Mean albedo that the bounce picks up: hair, skin, white cotton, jersey, denim.
  auto rho=[&](int i){return M[i]==0?(H[i]>110?.03f:.42f):M[i]==1?.62f:M[i]==2?.50f:M[i]==4?.30f:.10f;};
  for(int pass=0;pass<2;pass++){
    #pragma omp parallel for schedule(dynamic,256)
    for(int i=0;i<n;i++){Rng r=seed(i*9781+5);V w=N[i],a=unit(cross(fabs(w.y)<.9f?V{0,1,0}:V{1,0,0},w)),b=cross(w,a);F s[9]={};F y[9];F ox=r(),oy=r();
      for(int k=0;k<R;k++){F u=fmod((k+.5f)/R+ox/R,1.f),t=fmod(k*.61803399f+oy,1.f)*6.2831853f,q=sqrt(u);V d=unit(a*(q*cos(t))+b*(q*sin(t))+w*sqrt(max(0.f,1-u)));
        Hit g=trace(P[i]+w*.0016f,d,2.5f);if(g.i<0){sh(d,y);for(int j=0;j<9;j++)s[j]+=y[j];}
        else if(pass){uint32_t*t3=&T[g.i*3];F z=1-g.u-g.v,e=rho(t3[0]);for(int j=0;j<9;j++)s[j]+=e*(A[t3[0]*9+j]*z+A[t3[1]*9+j]*g.u+A[t3[2]*9+j]*g.v);}}
      for(int j=0;j<9;j++)C[i*9+j]=s[j]/R;}
    A=C;}
  f=fopen(v[2],"wb");for(F a:A){int8_t q=max(-127.f,min(127.f,roundf(a*127/.36f)));fwrite(&q,1,1,f);}fclose(f);double av=0;for(int i=0;i<n;i++)av+=A[i*9]/.282095;printf("light %d points, open %.2f\n",n,av/n);
  if(c<6)return 0;
  // ---- hair
  const int strands=atoi(v[4]);const bool ghost=!strcmp(v[5],"ghost");vector<uint8_t> hair(n);Grid all{.02f,{}},cloth{.03f,{}};for(int i=0;i<n;i++){hair[i]=M[i]==0&&H[i]>110;if(M[i]==0)all.add(i);else cloth.add(i);}
  // Weld for neighbours, then find the direction the locks run in.
  unordered_map<uint64_t,int> weld;vector<int> id(n);int G=0;for(int i=0;i<n;i++){uint64_t k=(uint64_t(int(P[i].x*20000)+60000)<<42)^(uint64_t(int(P[i].y*20000)+60000)<<21)^uint64_t(int(P[i].z*20000)+60000);auto q=weld.find(k);id[i]=q==weld.end()?(weld[k]=G++):q->second;}
  vector<vector<int>> nb(G);vector<V> gp(G),gn(G);vector<uint8_t> gh(G);for(int i=0;i<n;i++){gp[id[i]]=P[i];gn[id[i]]=N[i];gh[id[i]]|=hair[i];}
  for(int i=0;i<m;i++)for(int k=0;k<3;k++){int a=id[T[i*3+k]],b=id[T[i*3+(k+1)%3]];if(a!=b){nb[a].push_back(b);nb[b].push_back(a);}}
  const V crown{-.030f,1.655f,.025f};vector<V> D(G),E(G);
  auto want=[&](V p){V q=p-crown;F t=max(0.f,min(1.f,(p.y-1.52f)/.13f));return unit(V{q.x*9*t,-1+.75f*t*(p.y>1.63f),(q.z-.02f)*7*t});};
  auto flat=[](V a,V n){return a-n*dot(a,n);};
  for(int i=0;i<G;i++){D[i]=unit(flat(want(gp[i]),gn[i]));V a=unit(cross(fabs(gn[i].y)<.9f?V{0,1,0}:V{1,0,0},gn[i])),b=cross(gn[i],a);F xx=0,xy=0,yy=0,ex=0,ey=0;(void)ex;(void)ey;
    for(int j:nb[i]){V e=gp[j]-gp[i];F l=len(e);if(l<1e-7f)continue;e=e*(1/l);F s=len(gn[j]-gn[i])/l,u=dot(e,a),w=dot(e,b);xx+=s*u*u;xy+=s*u*w;yy+=s*w*w;}
    F t=.5f*atan2(2*xy,xx-yy)+1.5707963f;V q=a*cos(t)+b*sin(t);F str=min(1.f,sqrt((xx-yy)*(xx-yy)+4*xy*xy)/(xx+yy+1e-6f)*1.4f);if(dot(q,D[i])<0)q=q*-1;E[i]=q*(fabs(dot(q,D[i]))>.35f?str:0);}
  for(int it=0;it<40;it++){vector<V> Q=D;for(int i=0;i<G;i++)if(gh[i]){V s=D[i]*.6f+E[i]*.55f+unit(flat(want(gp[i]),gn[i]))*.10f;for(int j:nb[i])if(gh[j])s=s+D[j]*.5f;Q[i]=unit(flat(s,gn[i]));}D=Q;}
  vector<double> area;vector<int> face;double sum=0;for(int i=0;i<m;i++)if(hair[T[i*3]]&&hair[T[i*3+1]]&&hair[T[i*3+2]]){V a=P[T[i*3]];double q=len(cross(P[T[i*3+1]]-a,P[T[i*3+2]]-a))/2;V nn=N[T[i*3]];if(nn.y<-.55f)continue;sum+=q;area.push_back(sum);face.push_back(i);}
  vector<int> edge;for(int i=0;i<G;i++)if(gh[i]&&gp[i].y>1.50f&&gp[i].z>.0f)for(int j:nb[i])if(!gh[j]){edge.push_back(i);break;}
  struct Splat{V p,a,n;int at;F r,t,u,o;};vector<vector<Splat>> out(strands);
  #pragma omp parallel for schedule(dynamic,32)
  for(int s=0;s<strands;s++){Rng r=seed(s*7919+31);for(int k=0;k<6;k++)r();double q=r()*sum;int t=face[min(face.size()-1,size_t(lower_bound(area.begin(),area.end(),q)-area.begin()))];F u=r(),w=r();if(u+w>1)u=1-u,w=1-w;V p=P[T[t*3]]*(1-u-w)+P[T[t*3+1]]*u+P[T[t*3+2]]*w;
    const bool veil=ghost&&s<strands/14,line=!veil&&s%15==1&&!edge.empty();
    // Fine hair along the hairline starts on the skin, so no edge shows.
    if(line){int b=edge[min(edge.size()-1,size_t(r()*edge.size()))];V to{};for(int j:nb[b])if(!gh[j])to=to+unit(gp[j]-gp[b]);p=gp[b]+unit(to)*(.0065f*r()*r());}if(veil){F x=(r()-.5f)*.125f;p={crown.x+x,1.615f-x*x*3.5f,.0f};Hit g=trace({p.x,p.y,.4f},{0,-.05f,-1},1);if(g.i>=0)p=V{p.x,p.y,.4f-g.t};}
    F stray=r();const F lift=line?.0006f+.0012f*r():stray>.972f?.004f+.004f*r():.0004f+.0030f*r()*r(),wave=.0010f+.0022f*r(),ph=r()*6.28f,wl=24+30*r();
    const F step=.0125f,L=veil?.10f+.19f*r():ghost?.16f+.34f*r()*(p.y<1.45f?1.25f:.9f):.10f+.24f*r();int K=L/step;V dir=want(p),last=p;int seat=-1;bool fell=false;int lies=0;F tint=r(),occ=1;
    F dist;for(int k=0;k<=K;k++){
      int i=all.near(p,dist);bool on=i>=0&&dist<.016f&&(hair[i]||veil||(line&&k<3))&&!fell;V nn{0,0,1};
      if(!ghost&&!on&&k>2&&i>=0&&dist<.05f&&p.y>1.43f&&p.z>.045f)break;
      if(on){seat=i;nn=N[i];V d=line&&!hair[i]?D[id[i]]*.3f+unit(V{(p.x-crown.x)*6,.2f,-1}):veil&&!hair[i]?unit(flat(V{0,-1,.10f}+V{(tint-.5f)*.2f,0,0},nn)):D[id[i]];dir=unit(dir*.45f+d*.55f);occ=max(.12f,A[i*9]/.282095f);
        p=p-nn*dot(p-P[i],nn)*.85f+nn*(lift*min(1.f,k*.4f)*(veil?2.2f:1));if(hair[i]&&N[i].y<-.6f)fell=true;}
      else{if(k<2)break;fell=true;dir=unit(dir*.72f+V{(r()-.5f)*.10f,-.42f,(r()-.5f)*.10f});nn=unit(V{p.x-crown.x,.15f,p.z+.01f});}
      F cd;int j=cloth.near(p,cd);if(j>=0&&cd<.035f&&p.y<1.46f){F g=dot(p-P[j],N[j]);if(g<.0045f)p=p+N[j]*(.0045f-g+.002f*tint);dir=unit(dir-N[j]*min(0.f,dot(dir,N[j])));if(N[j].y>.72f&&++lies>2)break;if(fell){seat=j;occ=max(.15f,A[j*9]/.282095f);nn=N[j];}}
      if(k&&seat>=0){V a=p-last;F l=len(a);if(l>.002f&&l<.03f){F tt=k/F(K),thin=pow(1-tt,.45f)*min(1.f,.55f+k*.2f);out[s].push_back({(p+last)*.5f,a*(.5f),nn,seat,(line?.00010f:.00028f+.00024f*tint)*thin+.00008f,tt,tint,occ});}}
      last=p;V side=unit(cross(dir,nn));p=p+dir*step+side*(wave*cos(ph+k*step*wl*2)*(k?1:0));}
  }
  vector<Splat> S;for(auto&a:out)for(auto&b:a)S.push_back(b);f=fopen(v[3],"wb");uint32_t k=S.size();fwrite(&k,4,1,f);for(auto&a:S){F q[14]={a.p.x,a.p.y,a.p.z,a.a.x,a.a.y,a.a.z,a.n.x,a.n.y,a.n.z,F(a.at),a.r,a.t,a.u,a.o};fwrite(q,4,14,f);}fclose(f);printf("hair %u splats, %d strands\n",k,strands);
}
