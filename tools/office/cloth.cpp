// Sews a zipped hoodie from flat panels and lets it fall over the back of an
// office chair. Shapes match chair() in src/office-desks.js; coordinates are
// those of its backrest group.   cloth <out.bin>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <vector>
#include <array>
#include <map>
#include <algorithm>
#include <unordered_map>
using namespace std;
struct V{float x=0,y=0,z=0;};
static V operator+(V a,V b){return{a.x+b.x,a.y+b.y,a.z+b.z};} static V operator-(V a,V b){return{a.x-b.x,a.y-b.y,a.z-b.z};}
static V operator*(V a,float s){return{a.x*s,a.y*s,a.z*s};} static float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static float len(V a){return sqrt(dot(a,a));} static V cross(V a,V b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static float cl(float x,float a,float b){return min(b,max(a,x));}
static float rnd(int a,int b){uint32_t h=a*73856093u^b*19349663u;h^=h>>16;h*=0x7feb352d;h^=h>>15;h*=0x846ca68b;h^=h>>16;return h/4294967296.f;}
const float T=.016f,PI=3.14159265f;
// ---- the chair
static float box(V p,V c,V h,float r){V q{fabs(p.x-c.x)-h.x+r,fabs(p.y-c.y)-h.y+r,fabs(p.z-c.z)-h.z+r};
  V o{max(q.x,0.f),max(q.y,0.f),max(q.z,0.f)};return len(o)+min(0.f,max(q.x,max(q.y,q.z)))-r;}
static float chair(V p){
  // Net on its bent frame.
  float x=cl(p.x,-.25,.25),y=cl(p.y,-.02,.53);
  float surf=.022f-1.05f*x*x-.034f*exp(-pow((y-.13f)/.12f,2.f))+.030f*max(0.f,y-.33f);
  float w=.222f-.026f*pow((y-.32f)/.3f,2.f)-.018f*max(0.f,.25f-y)/.25f;
  float e=pow(pow(fabs(p.x)/(w+.012f),3.2f)+pow(fabs(p.y-.25f)/.274f,3.2f),1/3.2f);
  float in=(e-1)*.22f,th=fabs(p.z-surf)-.010f;
  float d=len(V{max(in,0.f),max(th,0.f),0})+min(0.f,max(in,th))-.004f;
  // Everything else stands upright under the leaning back.
  const float c=cos(.144f),s=sin(.144f);V q{p.x,p.y*c-p.z*s+.498f,p.y*s+p.z*c+.206f};
  d=min(d,box(q,{0,.452,-.012},{.240,.036,.224},.030));
  d=min(d,box(q,{0,.55,.285},{.034,.17,.016},.010));
  for(int k=-1;k<=1;k+=2){d=min(d,box(q,{k*.288f,.672,-.018},{.045,.016,.131},.014));d=min(d,box(q,{k*.292f,.53,.022},{.012,.13,.026},.008));}
  return d;}
struct Edge{int a,b;float l,k;};
struct Garment{
  vector<V> x,v,o;vector<array<float,2>> uv;vector<uint8_t> rib,inside;vector<Edge> e;map<pair<int,int>,int> have;
  vector<array<int,3>> tri;vector<vector<int>> cords;vector<int> zipL,zipR;
  int add(V p,float a,float b,bool r=false){x.push_back(p);uv.push_back({a,b});rib.push_back(r);inside.push_back(0);return x.size()-1;}
  void link(int a,int b,float l,float k){if(a==b)return;auto q=minmax(a,b);if(have.count(q))return;have[q]=1;e.push_back({a,b,l,k});}
};
static Garment sew(int seed){
  Garment g;const int F=36,A=25,B=A+15,NK=6,M=F/2;
  const float hem=.86f;
  auto half=[&](int r){float t=max(0.f,(r-A)/float(B-A));return .285f-.055f*sin(min(1.f,t*1.6f)*PI/2);};
  auto pat=[&](int side,int r,int i){float s=i/float(F)*2-1,X=s*half(r);if(r<=A)return array<float,2>{X,r*T};
    float t=(r-A)/float(B-A),a=fabs(X),top;const float neck=.230f*NK/M;
    top=a>=neck?.64f+.035f*(1-(a-neck)/(.230f-neck)):.675f-(side?.080f:.022f)*sqrt(max(0.f,1-(a/neck)*(a/neck)));
    return array<float,2>{X,A*T+t*(top-A*T)};};
  auto start=[&](int side,int r,int i){auto q=pat(side,r,i);float th=PI*i/F,t=max(0.f,(r-A)/float(B-A)),n=fabs(i-M)<NK?.62f:0;
    float sq=max(n,1-t*t*t);return V{-.255f*cos(th),q[1]-.092f,(side?-.100f:.105f)*sin(th)*sq-.004f};};
  map<array<int,4>,int> ids;
  // side 0 back, 1 front. The front is split down the middle for the zip.
  auto id=[&](int side,int r,int i,int half)->int{
    int sd=side,h=0;bool edge=(i==0||i==F)&&r<=A,shoulder=r==B&&abs(i-M)>=NK;
    if(edge||shoulder)sd=0;else if(side&&i==M)h=half;
    if((i==0||i==F)&&r==B)sd=0;
    array<int,4> k{sd,r,i,h};auto f=ids.find(k);if(f!=ids.end())return f->second;
    auto q=pat(side,r,i);V p=start(side,r,i);if(h)p.x+=h*.012f;return ids[k]=g.add(p,q[0]+(sd?1.3f:0),q[1],r<4);};
  auto quad=[&](int a,int b,int c,int d,array<float,2> pa,array<float,2> pb,array<float,2> pc,array<float,2> pd,float sx,bool flip,bool alt){
    auto L=[&](array<float,2>p,array<float,2>q){return hypot((p[0]-q[0])*sx,p[1]-q[1]);};
    const float K=0,D=3e-6;g.link(a,b,L(pa,pb),K);g.link(b,c,L(pb,pc),K);g.link(c,d,L(pc,pd),K);g.link(d,a,L(pd,pa),K);g.link(a,c,L(pa,pc),D);g.link(b,d,L(pb,pd),D);
    auto t=[&](int p,int q,int r){if(p==q||q==r||p==r)return;if(flip)swap(q,r);g.tri.push_back({p,q,r});};
    if(alt){t(a,b,c);t(a,c,d);}else{t(a,b,d);t(b,c,d);}};
  const float BEND=6e-4;
  for(int side=0;side<2;side++)for(int r=0;r<B;r++)for(int i=0;i<F;i++){
    int h=i<M?-1:1;float sx=r<4?hem:1;
    quad(id(side,r,i,h),id(side,r,i+1,h),id(side,r+1,i+1,h),id(side,r+1,i,h),pat(side,r,i),pat(side,r,i+1),pat(side,r+1,i+1),pat(side,r+1,i),sx,side==1,(r+i)&1);}
  auto D=[&](array<float,2>p,array<float,2>q){return hypot(p[0]-q[0],p[1]-q[1]);};
  for(int side=0;side<2;side++)for(int r=0;r<=B;r++)for(int i=0;i<=F;i++)for(int h=-1;h<=1;h+=2){
    if(side&&((h<0&&i>M)||(h>0&&i<M)))continue; if(!side&&h>0)continue;
    if(i+2<=F&&(!side||h>0||i+2<=M))g.link(id(side,r,i,h),id(side,r,i+2,h),D(pat(side,r,i),pat(side,r,i+2))*(r<4?hem:1),r<4?BEND*.3f:BEND);
    if(r+2<=B)g.link(id(side,r,i,h),id(side,r+2,i,h),D(pat(side,r,i),pat(side,r+2,i)),r<4?BEND*.3f:BEND);}
  for(int r=0;r<=B;r++){g.zipL.push_back(id(1,r,M,-1));g.zipR.push_back(id(1,r,M,1));}
  // Zipped part of the way up, each a little differently.
  for(int r=0;r<=(seed==0?31:seed==1?27:35);r++)g.link(g.zipL[r],g.zipR[r],.005f,0);
  // Sleeves grow out of the armholes.
  const int N=2*(B-A),K=37;
  for(int s=-1;s<=1;s+=2){int col=s<0?0:F;vector<vector<int>> ring(K+1);
    for(int r=A;r<=B;r++)ring[0].push_back(id(1,r,col,s));for(int r=B-1;r>A;r--)ring[0].push_back(id(0,r,col,s));
    float c0=0;for(int j=0;j<N;j++){auto side=[&](int j){return j<=B-A?1:0;};auto row=[&](int j){return j<=B-A?A+j:2*B-A-j;};int k=(j+1)%N;c0+=D(pat(side(j),row(j),col),pat(j==B-A?0:side(k),row(k),col));}
    auto circ=[&](int k){float t=k/float(K);return k>K-4?.178f:c0+( .268f-c0)*pow(t,.62f);};
    float ang=(seed%3==1&&s>0)?.45f:.95f+.12f*rnd(seed,s+4);V dir{s*cos(ang),-sin(ang),(seed%3==1&&s>0)?-.35f:.02f};dir=dir*(1/len(dir));V up{s*sin(ang),cos(ang),0};V ctr{s*.262f,.435f,-.004f};
    for(int k=1;k<=K;k++)for(int j=0;j<N;j++){float a=2*PI*j/N,R=circ(k)/(2*PI);
      V p=ctr+dir*(k*T)+up*(-cos(a)*R)+V{0,0,-sin(a)*R};ring[k].push_back(g.add(p,3+s+(j/float(N)-.5f)*circ(k),k*T,k>K-4));}
    auto P=[&](int k,int j){return array<float,2>{(j-N/2)*circ(k)/N,k*T};};
    for(int k=0;k<K;k++)for(int j=0;j<N;j++){int q=(j+1)%N;quad(ring[k][j],ring[k][q],ring[k+1][q],ring[k+1][j],P(k,j),P(k,j+1),P(k+1,j+1),P(k+1,j),1,s<0,(k+j)&1);}
    for(int k=0;k<=K;k++)for(int j=0;j<N;j++){if(k)g.link(ring[k][j],ring[k][(j+2)%N],circ(k)*2/N*.995f,BEND);if(k+2<=K)g.link(ring[k][j],ring[k+2][j],2*T,BEND);}
  }
  // The hood: a strip standing on the neckline, joined along the top.
  vector<int> neck;for(int i=M;i>M-NK;i--)neck.push_back(id(1,B,i,-1));for(int i=M-NK;i<=M+NK;i++)neck.push_back(id(0,B,i,0));for(int i=M+NK-1;i>=M;i--)neck.push_back(id(1,B,i,1));
  const int J=neck.size(),Q=22;vector<vector<int>> hood(Q+1);hood[0]=neck;
  auto HP=[&](int k,int j){float w=.50f+.10f*sin(min(1.f,k/9.f)*PI/2);return array<float,2>{(j-(J-1)/2.f)*w/(J-1),k*T};};
  for(int k=1;k<=Q;k++)for(int j=0;j<J;j++){if(k==Q&&j>J/2){hood[k].push_back(hood[k][J-1-j]);continue;}
    V n=g.x[neck[j]];float t=k/float(Q),shut=1-t*t*t*t;V p{n.x*(1+.5f*t)*shut,n.y+k*T*.80f+.02f*t,n.z*(1+.2f*t)+k*T*(.62f+.10f*seed)};
    auto q=HP(k,j);hood[k].push_back(g.add(p,6+q[0],q[1]));}
  for(int k=0;k<Q;k++)for(int j=0;j+1<J;j++)quad(hood[k][j],hood[k][j+1],hood[k+1][j+1],hood[k+1][j],HP(k,j),HP(k,j+1),HP(k+1,j+1),HP(k+1,j),1,false,(k+j)&1);
  for(int k=0;k<=Q;k++)for(int j=0;j<J;j++){if(j+2<J)g.link(hood[k][j],hood[k][j+2],D(HP(k,j),HP(k,j+2)),BEND);if(k+2<=Q)g.link(hood[k][j],hood[k+2][j],2*T,(j<2||j>J-3)?BEND*.1f:BEND);}
  g.v.assign(g.x.size(),V{});return g;
}
static vector<V> normals(Garment&g){vector<V> n(g.x.size());for(auto&t:g.tri){V f=cross(g.x[t[1]]-g.x[t[0]],g.x[t[2]]-g.x[t[0]]);for(int k:t)n[k]=n[k]+f;}for(V&a:n){float l=len(a);a=l>1e-9?a*(1/l):V{0,1,0};}return n;}
static void drape(Garment&g,int seed){
  const int cloth=g.x.size();
  // Drawstrings hang from both ends of the hood hem.
  for(int s=0;s<2;s++){int from=(s?g.zipR:g.zipL).back();vector<int> c{from};for(int i=1;i<=(s?15:12);i++){int k=g.add(g.x[from]+V{(s?1:-1)*.012f,-i*.002f,-.016f*i},0,0);g.v.push_back({});g.link(c.back(),k,.016f,0);c.push_back(k);}g.cords.push_back(c);}
  const int n=g.x.size();vector<V> rest=g.x,p(n);const int frames=420,sub=14;const float dt=1/60.f/sub;
  for(int i=0;i<n;i++)g.v[i]=V{rnd(i/40,seed)-.5f,0,rnd(i/40,seed+9)-.5f}*.25f;
  // Shuffle so no direction of the weave is solved first.
  for(size_t i=g.e.size()-1;i>0;i--)swap(g.e[i],g.e[size_t(rnd(i,seed+3)*(i+1))]);
  vector<vector<int>> near(n);{unordered_map<long long,int> z;}
  map<pair<int,int>,int> linked;vector<vector<int>> nb(n);for(auto&e:g.e){nb[e.a].push_back(e.b);nb[e.b].push_back(e.a);}
  const float thick=.0125f,cell=.0125f;vector<int> head,next(n);const int HS=1<<15;
  auto key=[&](int a,int b,int c){return (uint32_t(a*73856093)^uint32_t(b*19349663)^uint32_t(c*83492791))&(HS-1);};
  for(int f=0;f<frames;f++){if(getenv("SHOW")&&f%20==0&&seed==0){V a=g.x[g.zipL.back()],b{};for(int i=0;i<cloth;i++)b=b+g.x[i]*(1.f/cloth);int in=0;for(int i=0;i<cloth;i++)in+=chair(g.x[i])<.007f;printf("%d neck %.2f %.2f %.2f mean %.2f %.2f %.2f touch %d\n",f,a.x,a.y,a.z,b.x,b.y,b.z,in);}float calm=f>300?.94f:.995f;
    // Neighbours within reach this frame.
    vector<pair<int,int>> pairs;head.assign(HS,-1);auto ci=[&](float a){return (int)floor(a/cell/1.6f);};
    for(int i=0;i<n;i++){auto k=key(ci(g.x[i].x),ci(g.x[i].y),ci(g.x[i].z));next[i]=head[k];head[k]=i;}
    for(int i=0;i<n;i++){int a=ci(g.x[i].x),b=ci(g.x[i].y),c=ci(g.x[i].z);for(int dx=-1;dx<=1;dx++)for(int dy=-1;dy<=1;dy++)for(int dz=-1;dz<=1;dz++)for(int j=head[key(a+dx,b+dy,c+dz)];j>=0;j=next[j])if(j>i&&len(g.x[i]-g.x[j])<.0195f&&find(nb[i].begin(),nb[i].end(),j)==nb[i].end())pairs.push_back({i,j});}
    sort(pairs.begin(),pairs.end());pairs.erase(unique(pairs.begin(),pairs.end()),pairs.end());
    for(int s=0;s<sub;s++){
      for(int i=0;i<n;i++){p[i]=g.x[i];g.v[i]=g.v[i]*pow(calm,1.f/3)+V{0,-9.81f*dt,(f<90&&i<cloth&&g.uv[i][0]>5)?5.f*dt:0};float l=len(g.v[i]);if(l>2.5f)g.v[i]=g.v[i]*(2.5f/l);g.x[i]=g.x[i]+g.v[i]*dt;}
      const float w=1/.004f;
      for(auto&e:g.e){V d=g.x[e.a]-g.x[e.b];float l=len(d);if(l<1e-8)continue;float a=e.k/(dt*dt),C=l-e.l;V q=d*(C/(l*(2*w+a*(e.k>1e-5?.35f:1)))*w);g.x[e.a]=g.x[e.a]-q;g.x[e.b]=g.x[e.b]+q;}
      for(auto&q:pairs){V d=g.x[q.first]-g.x[q.second];float l=len(d);if(l<thick&&l>1e-7){V m=d*((thick-l)*.5f/l);g.x[q.first]=g.x[q.first]+m;g.x[q.second]=g.x[q.second]-m;
        V rel=((g.x[q.first]-p[q.first])-(g.x[q.second]-p[q.second]))*.12f;g.x[q.first]=g.x[q.first]-rel;g.x[q.second]=g.x[q.second]+rel;}}
      for(int i=0;i<n;i++){float d=chair(g.x[i])-.0055f;if(d>=0)continue;const float h=.0008f;V&q=g.x[i];
        V m{chair(q+V{h,0,0})-chair(q-V{h,0,0}),chair(q+V{0,h,0})-chair(q-V{0,h,0}),chair(q+V{0,0,h})-chair(q-V{0,0,h})};float l=len(m);if(l<1e-9)continue;m=m*(1/l);
        q=q-m*max(d,-.006f);V mv=q-p[i],tan=mv-m*dot(mv,m);q=q-tan*(m.y>.35f?.93f:.6f);}
      for(int i=0;i<n;i++)g.v[i]=(g.x[i]-p[i])*(1/dt);
    }}
  // Iron the crumples out of the hanging hood. Shrink and grow alternately
  // so the pouch keeps its volume, with the neckline as an anchor.
  vector<vector<int>> ring(cloth);for(auto&t:g.tri)for(int k=0;k<3;k++){ring[t[k]].push_back(t[(k+1)%3]);ring[t[k]].push_back(t[(k+2)%3]);}
  for(int it=0;it<44;it++){vector<V> q=g.x;for(int i=0;i<cloth;i++){bool hood=g.uv[i][0]>5;if(!hood&&it>5)continue;V m{};for(int k:ring[i])m=m+g.x[k];m=m*(1.f/ring[i].size());
      q[i]=g.x[i]+(m-g.x[i])*((it&1?-.45f:.5f)*(hood?1:.6f));}
    for(int i=0;i<cloth;i++){float d=chair(q[i])-.0045f;if(d<0){const float h=.0008f;V&a=q[i];V m{chair(a+V{h,0,0})-chair(a-V{h,0,0}),chair(a+V{0,h,0})-chair(a-V{0,h,0}),chair(a+V{0,0,h})-chair(a-V{0,0,h})};float l=len(m);if(l>1e-9)a=a-m*(d/l);}}
    g.x=q;}
  double speed=0,bad=0,stretch=0;for(V&a:g.v)speed+=len(a);for(int i=0;i<n;i++)bad+=chair(g.x[i])<0;for(auto&e:g.e)if(e.k==0)stretch+=fabs(len(g.x[e.a]-g.x[e.b])/e.l-1);
  V lo{9,9,9},hi{-9,-9,-9};for(V a:g.x){lo={min(lo.x,a.x),min(lo.y,a.y),min(lo.z,a.z)};hi={max(hi.x,a.x),max(hi.y,a.y),max(hi.z,a.z)};}
  printf("hoodie %d: %d points %zu triangles, speed %.4f, inside %g, strain %.3f, x %.2f..%.2f y %.2f..%.2f z %.2f..%.2f\n",seed,cloth,g.tri.size(),speed/n,bad,stretch/g.e.size(),lo.x,hi.x,lo.y,hi.y,lo.z,hi.z);
}
int main(int c,char**v){
  const int kinds=3;vector<Garment> all;for(int s=0;s<kinds;s++)all.push_back(sew(s));
  #pragma omp parallel for
  for(int s=0;s<kinds;s++)drape(all[s],s);
  FILE*f=fopen(v[1],"wb");auto u32=[&](uint32_t a){fwrite(&a,4,1,f);};auto i16=[&](float a){int16_t q=cl(roundf(a),-32767,32767);fwrite(&q,2,1,f);};
  int cloth=all[0].x.size();for(auto&k:all[0].cords)cloth-=k.size()-1;
  u32(kinds);u32(cloth);u32(all[0].tri.size());u32(all[0].cords[0].size());u32(all[0].cords[1].size());u32(all[0].zipL.size());
  for(auto&t:all[0].tri)for(int k:t){uint16_t q=k;fwrite(&q,2,1,f);}
  for(auto*z:{&all[0].zipL,&all[0].zipR})for(int k:*z){uint16_t q=k;fwrite(&q,2,1,f);}
  for(int i=0;i<cloth;i++){i16(all[0].uv[i][0]*4000);i16(all[0].uv[i][1]*4000);}
  for(int i=0;i<cloth;i++){i16(all[0].rib[i]);}
  for(auto&g:all){for(int i=0;i<cloth;i++){i16(g.x[i].x*20000);i16(g.x[i].y*20000);i16(g.x[i].z*20000);}for(auto&k:g.cords)for(int i:k){i16(g.x[i].x*20000);i16(g.x[i].y*20000);i16(g.x[i].z*20000);}}
  fclose(f);
}
