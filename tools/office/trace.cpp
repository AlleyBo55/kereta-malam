// Path tracer for Kai's office. Reads the geometry that the game itself built
// (dump.mjs) and writes how much light reaches every vertex, plus two plan
// drawings of the light: one for the floor and one for the desktops.
//   clang++ -O3 -march=native -ffast-math -std=c++20 trace.cpp -o trace
//   trace scene.bin out.bin samples map-samples
// Two circuits are kept apart: A, the ceiling and lamps, which dim during the
// scare, and B, whatever stays on (screens, neon, exit, the city).
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <chrono>
#include <thread>
#include <vector>
using std::vector; typedef uint32_t u32;
struct V{float x=0,y=0,z=0;
  V operator+(V b)const{return{x+b.x,y+b.y,z+b.z};} V operator-(V b)const{return{x-b.x,y-b.y,z-b.z};}
  V operator*(float s)const{return{x*s,y*s,z*s};} V operator*(V b)const{return{x*b.x,y*b.y,z*b.z};}
  V&operator+=(V b){x+=b.x;y+=b.y;z+=b.z;return*this;} float operator[](int i)const{return(&x)[i];}};
static float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static V cross(V a,V b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static V norm(V a){float l=dot(a,a);return l>1e-20f?a*(1/std::sqrt(l)):V{0,1,0};}
static V mn(V a,V b){return{std::min(a.x,b.x),std::min(a.y,b.y),std::min(a.z,b.z)};}
static V mx(V a,V b){return{std::max(a.x,b.x),std::max(a.y,b.y),std::max(a.z,b.z)};}
static float lum(V c){return dot(c,{.2126f,.7152f,.0722f});}
struct Rng{uint64_t s;float f(){s=s*6364136223846793005ull+1442695040888963407ull;u32 x=((s>>18)^s)>>27,r=s>>59;x=(x>>r)|(x<<((32-r)&31));return x*2.3283064e-10f;}};
struct Tri{V a,e,f;V n,albedo;int glow;bool thin;};
struct Node{V lo;u32 left;V hi;u32 count;};
struct Scene{vector<Tri> t;vector<Node> nodes;
  void build(){
    size_t n=t.size();vector<V> c(n),lo(n),hi(n);vector<u32> id(n);
    for(size_t i=0;i<n;i++){V b=t[i].a+t[i].e,d=t[i].a+t[i].f;lo[i]=mn(t[i].a,mn(b,d));hi[i]=mx(t[i].a,mx(b,d));c[i]=(lo[i]+hi[i])*.5f;id[i]=i;}
    nodes.clear();nodes.reserve(2*n);nodes.push_back({{},0,{},(u32)n});
    struct Job{u32 node,first,count;};vector<Job> st{{0,0,(u32)n}};
    while(!st.empty()){
      Job j=st.back();st.pop_back();V a{1e9,1e9,1e9},b{-1e9,-1e9,-1e9},ca=a,cb=b;
      for(u32 i=j.first;i<j.first+j.count;i++){u32 q=id[i];a=mn(a,lo[q]);b=mx(b,hi[q]);ca=mn(ca,c[q]);cb=mx(cb,c[q]);}
      Node&N=nodes[j.node];N.lo=a;N.hi=b;N.left=j.first;N.count=j.count;
      if(j.count<=3)continue;
      float best=1e30f;int ax=-1,cut=0;const int B=16;
      auto area=[](V l,V h){V d=h-l;return d.x<0?0.f:d.x*d.y+d.y*d.z+d.z*d.x;};
      for(int k=0;k<3;k++){float w=cb[k]-ca[k];if(w<1e-7f)continue;
        V bl[B],bh[B];int m[B]={};for(int i=0;i<B;i++){bl[i]={1e9,1e9,1e9};bh[i]={-1e9,-1e9,-1e9};}
        for(u32 i=j.first;i<j.first+j.count;i++){u32 q=id[i];int s=std::min(B-1,int(B*(c[q][k]-ca[k])/w));m[s]++;bl[s]=mn(bl[s],lo[q]);bh[s]=mx(bh[s],hi[q]);}
        float right[B];V l{1e9,1e9,1e9},h{-1e9,-1e9,-1e9};int r=0;for(int i=B-1;i>0;i--){l=mn(l,bl[i]);h=mx(h,bh[i]);r+=m[i];right[i]=r?r*area(l,h):0;}
        l={1e9,1e9,1e9};h={-1e9,-1e9,-1e9};r=0;for(int i=1;i<B;i++){l=mn(l,bl[i-1]);h=mx(h,bh[i-1]);r+=m[i-1];if(!r||r==(int)j.count)continue;float s=r*area(l,h)+right[i];if(s<best){best=s;ax=k;cut=i;}}}
      if(ax<0||best>=j.count*area(a,b)&&j.count<8)continue;
      float w=cb[ax]-ca[ax],o=ca[ax];
      u32 mid=std::partition(id.begin()+j.first,id.begin()+j.first+j.count,[&](u32 q){return std::min(B-1,int(B*(c[q][ax]-o)/w))<cut;})-id.begin();
      if(mid==j.first||mid==j.first+j.count)continue;
      u32 L=nodes.size();nodes.push_back({});nodes.push_back({});nodes[j.node].left=L;nodes[j.node].count=0;
      st.push_back({L,j.first,mid-j.first});st.push_back({L+1,mid,j.first+j.count-mid});
    }
    vector<Tri> s(n);for(size_t i=0;i<n;i++)s[i]=t[id[i]];t.swap(s);
  }
  // Nearest hit, or any hit closer than far.
  int hit(V o,V d,float&far,bool any)const{
    auto one=[](float q){return std::fabs(q)<1e-8f?1e8f:1/q;};V inv{one(d.x),one(d.y),one(d.z)};int found=-1;u32 stack[64];int sp=0;stack[sp++]=0;
    auto box=[&](const Node&N){float a=(N.lo.x-o.x)*inv.x,b=(N.hi.x-o.x)*inv.x,l=std::min(a,b),h=std::max(a,b);
      a=(N.lo.y-o.y)*inv.y;b=(N.hi.y-o.y)*inv.y;l=std::max(l,std::min(a,b));h=std::min(h,std::max(a,b));
      a=(N.lo.z-o.z)*inv.z;b=(N.hi.z-o.z)*inv.z;l=std::max(l,std::min(a,b));h=std::min(h,std::max(a,b));
      return h>=std::max(l,0.f)&&l<far?std::max(l,0.f):1e30f;};
    while(sp){const Node*N=&nodes[stack[--sp]];
      for(;;){
        if(N->count){for(u32 i=N->left;i<N->left+N->count;i++){const Tri&T=t[i];V p=cross(d,T.f);float det=dot(T.e,p);if(std::fabs(det)<1e-14f)continue;
            float q=1/det;V s=o-T.a;float u=dot(s,p)*q;if(u<0||u>1)continue;V r=cross(s,T.e);float v=dot(d,r)*q;if(v<0||u+v>1)continue;float k=dot(T.f,r)*q;if(k>0&&k<far){far=k;found=i;if(any)return i;}}break;}
        const Node*L=&nodes[N->left],*R=L+1;float a=box(*L),b=box(*R);if(a>b){std::swap(a,b);std::swap(L,R);}if(a==1e30f)break;if(b<1e30f)stack[sp++]=R-&nodes[0];N=L;}}
    return found;}
};
struct Glow{V a,e,f,n,L;float area;};
struct Circuit{vector<Glow> g;vector<float> cdf;float total=0;
  void add(Glow q){q.area=.5f*std::sqrt(dot(cross(q.e,q.f),cross(q.e,q.f)));if(q.area<1e-9f||lum(q.L)<1e-5f)return;q.n=norm(cross(q.e,q.f));g.push_back(q);total+=q.area*lum(q.L);cdf.push_back(total);}
  // One light sample out of twelve, chosen by how much it could matter.
  V direct(const Scene&s,V p,V n,Rng&r)const{
    if(g.empty())return{};V dir,L;float wsum=0,want=0,dist=0;const int M=12;
    for(int i=0;i<M;i++){u32 k=std::min<size_t>(g.size()-1,std::lower_bound(cdf.begin(),cdf.end(),r.f()*total)-cdf.begin());const Glow&q=g[k];
      float a=std::sqrt(r.f()),b=r.f();V at=q.a+q.e*(a*(1-b))+q.f*(a*b),d=at-p;float d2=dot(d,d),l=std::sqrt(d2);d=d*(1/l);
      float c=dot(n,d),e=-dot(q.n,d);if(c<=0||e<=0)continue;
      float target=lum(q.L)*c*e/std::max(d2,1e-4f),pdf=lum(q.L)/total,w=target/pdf;wsum+=w;if(r.f()*wsum<w){dir=d;dist=l;L=q.L;want=target;}}
    if(want<=0)return{};float far=dist-.0008f;if(s.hit(p,dir,far,true)>=0)return{};
    return L*(wsum/M/lum(L)/3.14159265f);}
};
static V sky(V d){float h=d.y;V c=h>.32f?V{.007f,.009f,.014f}:h>-.02f?V{.060f,.052f,.044f}:V{.050f,.032f,.016f};return c*1.3f;}
static void basis(V n,V&a,V&b){float s=std::copysign(1.f,n.z),p=-1/(s+n.z),q=n.x*n.y*p;a={1+s*n.x*n.x*p,s*q,-s*n.x};b={q,s+n.y*n.y*p,-n.y};}
static V around(V n,float u,float v){V a,b;basis(n,a,b);float r=std::sqrt(u),t=6.2831853f*v;return norm(a*(r*std::cos(t))+b*(r*std::sin(t))+n*std::sqrt(std::max(0.f,1-u)));}
struct Light{V a,b;float bad=0;};
struct World{Scene s;Circuit A,B;
  Light gather(V p,V n,int N,Rng&r)const{
    Light o;int side=std::max(1,(int)std::sqrt((float)N));N=side*side;p+=n*.0012f;float ox=r.f(),oy=r.f();int bad=0;
    for(int i=0;i<N;i++){
      Light q;q.a=A.direct(s,p,n,r);q.b=B.direct(s,p,n,r);
      V x=p,m=n,T{1,1,1};
      for(int k=0;k<4;k++){
        V d=k?around(m,r.f(),r.f()):around(n,(i%side+std::fmod(ox+r.f(),1.f))/side,(i/side+std::fmod(oy+r.f(),1.f))/side);
        float far=1e9;int h=s.hit(x,d,far,false);
        if(h<0){q.b+=T*sky(d);break;}
        const Tri&t=s.t[h];bool back=dot(t.n,d)>0;
        if(back&&!t.thin){if(!k&&far<.6f)bad++;break;}
        if(t.glow)break;
        T=T*t.albedo;m=back?t.n*-1:t.n;x=x+d*far+m*.0008f;
        q.a+=T*A.direct(s,x,m,r);q.b+=T*B.direct(s,x,m,r);
        if(k>0){float keep=std::min(.95f,std::max({T.x,T.y,T.z})*1.6f);if(r.f()>keep)break;T=T*(1/keep);}
      }
      auto cap=[](V c){float l=lum(c);return l>24?c*(24/l):c;};o.a+=cap(q.a);o.b+=cap(q.b);
    }
    o.a=o.a*(1.f/N);o.b=o.b*(1.f/N);o.bad=float(bad)/N;return o;}
};
template<class F>static void parallel(size_t n,size_t step,F f){
  unsigned c=std::max(1u,std::thread::hardware_concurrency()-2);std::atomic<size_t> at{0};vector<std::thread> t;
  for(unsigned i=0;i<c;i++)t.emplace_back([&]{for(;;){size_t a=at.fetch_add(step);if(a>=n)return;f(a,std::min(n,a+step));}});for(auto&x:t)x.join();}
template<class T>static vector<T> block(FILE*f){u32 n;if(fread(&n,4,1,f)!=1){fprintf(stderr,"short file\n");exit(1);}vector<T> v(n/sizeof(T));if(n&&fread(v.data(),1,n,f)!=n)exit(1);return v;}
struct Kit{vector<float> pos;vector<int8_t> nor;vector<uint8_t> tone;vector<u32> owner,index;vector<float> glow,panels,panelL,sheets,sheetN;
  void read(FILE*f){pos=block<float>(f);nor=block<int8_t>(f);tone=block<uint8_t>(f);owner=block<u32>(f);index=block<u32>(f);glow=block<float>(f);panels=block<float>(f);panelL=block<float>(f);sheets=block<float>(f);sheetN=block<float>(f);}
  void into(World&w)const{
    auto P=[&](u32 i){return V{pos[i*3],pos[i*3+1],pos[i*3+2]};};
    auto face=[&](V a,V b,V c,V al,int g,bool thin){Tri t{a,b-a,c-a,{},al,g,thin};V n=cross(t.e,t.f);if(dot(n,n)<1e-18f)return;t.n=norm(n);w.s.t.push_back(t);};
    vector<char> lit(index.size()/3);
    for(size_t i=0;i+4<glow.size();i+=5){u32 t=(u32)glow[i];lit[t]=1;V a=P(index[t*3]);(glow[i+4]>.5f?w.B:w.A).add({a,P(index[t*3+1])-a,P(index[t*3+2])-a,{},{glow[i+1],glow[i+2],glow[i+3]},0});}
    for(size_t t=0;t<index.size()/3;t++){u32 q=index[t*3];auto c=[&](int k){float v=tone[q*4+k]/255.f;return std::min(.86f,v*v);};
      V al{c(0),c(1),c(2)};int m=tone[q*4+3];if(m>=8&&m<=10)al=al*.72f;else if(m==5||m==7||m==17)al=al*.85f;
      // 18 is netting: half the light goes through, so leave out half of it.
      if(m==18&&(t&1))continue;
      face(P(q),P(index[t*3+1]),P(index[t*3+2]),al,lit[t],m==18);}
    for(size_t i=0;i+8<panels.size();i+=9){V a{panels[i],panels[i+1],panels[i+2]},b{panels[i+3],panels[i+4],panels[i+5]},c{panels[i+6],panels[i+7],panels[i+8]};size_t k=i/18;
      face(a,b,c,{},1,true);w.B.add({a,b-a,c-a,{},{panelL[k*3],panelL[k*3+1],panelL[k*3+2]},0});}
    for(size_t i=0;i+8<sheets.size();i+=9){V a{sheets[i],sheets[i+1],sheets[i+2]},b{sheets[i+3],sheets[i+4],sheets[i+5]},c{sheets[i+6],sheets[i+7],sheets[i+8]};face(a,b,c,{.55f,.53f,.49f},0,true);}
  }};
static void quad(World&w,V a,V e,V f,V al,V L,Circuit*c){
  for(int k=0;k<2;k++){V p=k?a+e:a,q=k?f:e,r=k?f-e:f;Tri t{p,q,r,norm(cross(q,r)),al,c?1:0,true};w.s.t.push_back(t);if(c)c->add({p,q,r,{},L,0});}}
static vector<Light> vertices(const World&w,const Kit&k,int N,u32 seed){
  size_t n=k.pos.size()/3;vector<Light> o(n+k.sheets.size()/3);
  parallel(o.size(),512,[&](size_t a,size_t b){for(size_t i=a;i<b;i++){Rng r{(i+1)*0x9E3779B97F4A7C15ull+seed};r.f();r.f();
    if(i<n){V nn=norm({k.nor[i*4]/127.f,k.nor[i*4+1]/127.f,k.nor[i*4+2]/127.f});o[i]=w.gather({k.pos[i*3],k.pos[i*3+1],k.pos[i*3+2]},nn,N,r);}
    else{size_t j=i-n;o[i]=w.gather({k.sheets[j*3],k.sheets[j*3+1],k.sheets[j*3+2]},{k.sheetN[j*3],k.sheetN[j*3+1],k.sheetN[j*3+2]},N,r);}}});
  // A corner sunk into its neighbour sees nothing. Borrow from the rest of
  // the same part, nearest first, preferring faces that look the same way.
  size_t fixed=0;for(size_t a=0;a<n;){size_t b=a;while(b<n&&k.owner[b]==k.owner[a])b++;
    bool any=false,all=true;for(size_t i=a;i<b;i++){bool q=o[i].bad>.22f;any|=q;all&=q;}
    if(any)for(size_t i=a;i<b;i++)if(o[i].bad>.22f){V sa{},sb{};float s=0;fixed++;
      for(size_t j=a;j<b;j++)if(o[j].bad<=.22f){float d=0,c=0;for(int x=0;x<3;x++){float q=k.pos[i*3+x]-k.pos[j*3+x];d+=q*q;c+=k.nor[i*4+x]*k.nor[j*4+x]/16129.f;}float g=std::max(.02f,c);g*=g/(d*d+1e-8f);sa+=o[j].a*g;sb+=o[j].b*g;s+=g;}
      // Grime and shade gather where two things meet.
      if(s>0){o[i].a=sa*(.55f/s);o[i].b=sb*(.55f/s);}else o[i].a=o[i].b=V{.01f,.01f,.01f};}
    a=b;}
  // Even out sampling noise between close vertices of one flat face.
  for(size_t a=0;a<n;){size_t b=a;while(b<n&&k.owner[b]==k.owner[a])b++;
    if(b-a>24&&b-a<6000){vector<Light> c(o.begin()+a,o.begin()+b);
      for(size_t i=a;i<b;i++){V sa{},sb{};float s=0;for(size_t j=a;j<b;j++){float d=0,q=0;for(int x=0;x<3;x++){float v=k.pos[i*3+x]-k.pos[j*3+x];d+=v*v;q+=k.nor[i*4+x]*k.nor[j*4+x]/16129.f;}
          if(d>.0081f||q<.93f)continue;float g=std::exp(-d*520)*q;sa+=c[j-a].a*g;sb+=c[j-a].b*g;s+=g;}o[i].a=sa*(1/s);o[i].b=sb*(1/s);}}
    a=b;}
  printf("%zu points, %zu sunk\n",o.size(),fixed);return o;}
static int W=768,H=1216;
static vector<Light> plan(const World&w,bool desk,int N){
  vector<Light> o(W*H);vector<char> ok(W*H);
  parallel(H,4,[&](size_t a,size_t b){for(size_t y=a;y<b;y++)for(int x=0;x<W;x++){size_t i=y*W+x;Rng r{(i+7)*0x9E3779B97F4A7C15ull+desk};r.f();r.f();
    V p{-6+12*(x+.5f)/W,desk?.7532f:0.f,-7.65f+19*(y+.5f)/H};
    if(desk){float far=.02f;V q=p;q.y=.7565f;int h=w.s.hit(q,{0,-1,0},far,false);if(h<0){q.y=.7536f;far=.012f;h=w.s.hit(q,{0,-1,0},far,false);}if(h<0||q.y-far<.742f||q.y-far>.7536f){o[i].bad=2;continue;}p.y=q.y-far;}
    o[i]=w.gather(p,{0,1,0},N,r);ok[i]=o[i].bad<.2f;}});
  // Take out single hot samples first.
  {vector<Light> c=o;parallel(H,8,[&](size_t a,size_t b){for(size_t y=a;y<b;y++)for(int x=0;x<W;x++){size_t i=y*W+x;if(!ok[i])continue;float la[24],lb[24];int s=0;
      for(int v=-2;v<=2;v++)for(int u=-2;u<=2;u++){int X=x+u,Y=(int)y+v;if((!u&&!v)||X<0||Y<0||X>=W||Y>=H||!ok[Y*W+X])continue;la[s]=lum(c[Y*W+X].a);lb[s++]=lum(c[Y*W+X].b);}
      if(s<6)continue;std::sort(la,la+s);std::sort(lb,lb+s);float ha=la[s*3/4]*1.15f+.002f,hb=lb[s*3/4]*1.15f+.002f,q=lum(c[i].a),r=lum(c[i].b);if(q>ha)o[i].a=c[i].a*(ha/q);if(r>hb)o[i].b=c[i].b*(hb/r);}});}
  // Edge-aware smoothing, then spread valid light under whatever stands there.
  for(int pass=0;pass<3;pass++){vector<Light> c=o;int st=1<<pass;parallel(H,8,[&](size_t a,size_t b){for(size_t y=a;y<b;y++)for(int x=0;x<W;x++){size_t i=y*W+x;if(!ok[i])continue;V sa{},sb{};float s=0,la=lum(c[i].a)+lum(c[i].b);
        for(int v=-2;v<=2;v++)for(int u=-2;u<=2;u++){int X=x+u*st,Y=(int)y+v*st;if(X<0||Y<0||X>=W||Y>=H)continue;size_t j=Y*W+X;if(!ok[j])continue;float l=lum(c[j].a)+lum(c[j].b),e=(l-la)/(.10f*la+.004f)*(1<<pass)*.7f;float g=std::exp(-(u*u+v*v)*.45f-e*e*.5f);sa+=c[j].a*g;sb+=c[j].b*g;s+=g;}
        o[i].a=sa*(1/s);o[i].b=sb*(1/s);}});}
  for(int pass=0;pass<90;pass++){vector<Light> c=o;vector<char> k=ok;bool more=false;for(int y=0;y<H;y++)for(int x=0;x<W;x++){size_t i=y*W+x;if(k[i])continue;V sa{},sb{};int s=0;
      for(int v=-1;v<=1;v++)for(int u=-1;u<=1;u++){int X=x+u,Y=y+v;if(X<0||Y<0||X>=W||Y>=H||!k[Y*W+X])continue;sa+=c[Y*W+X].a;sb+=c[Y*W+X].b;s++;}
      if(s){o[i].a=sa*(1.f/s);o[i].b=sb*(1.f/s);ok[i]=1;more=true;}}if(!more)break;}
  return o;}
int main(int c,char**v){
  auto t0=std::chrono::steady_clock::now();auto lap=[&](const char*s){printf("%-10s %.1f s\n",s,std::chrono::duration<float>(std::chrono::steady_clock::now()-t0).count());fflush(stdout);};
  FILE*f=fopen(v[1],"rb");if(!f)return 1;Kit suite,chair;suite.read(f);chair.read(f);fclose(f);int N=atoi(v[3]),M=atoi(v[4]);if(M<32){W/=2;H/=2;}
  World w;suite.into(w);
  // Flat pieces that are not in the batches: floor finishes, boards, signs.
  auto ground=[&](float x,float z,float x1,float z1,V al){quad(w,{x,0,z1},{x1-x,0,0},{0,0,z-z1},al,{},nullptr);};
  V tile{.070f,.078f,.085f};
  ground(-6,-7.65f,6,.22f,tile);ground(-6,.22f,4.42f,6.06f,tile);ground(4.42f,.22f,6,6.06f,{.36f,.35f,.32f});ground(-6,6.06f,6,6.9f,tile);
  ground(-6,6.9f,1.25f,9.6f,tile);ground(1.25f,6.9f,4.9f,9.6f,{.29f,.21f,.14f});ground(4.9f,6.9f,6,9.6f,tile);ground(-6,9.6f,6,11.4f,tile);
  quad(w,{5.91f,1.005f,-4.5f},{0,0,2.62f},{0,1.31f,0},{.24f,.26f,.25f},{},nullptr);
  quad(w,{-.47f,2.5f,-7.45f},{.94f,0,0},{0,.26f,0},{},{.25f,1.05f,.62f},&w.B);
  quad(w,{-.795f,.006f,-7.53f},{1.59f,0,0},{0,2.314f,0},{},{.13f,.21f,.22f},&w.B);
  quad(w,{-4.3f,1.45f,-7.503f},{2.4f,0,0},{0,.5f,0},{},{.45f,.33f,.24f},&w.B);
  quad(w,{5.78f,1.5f,7.3f},{0,0,2.4f},{0,.5f,0},{},{.45f,.33f,.24f},&w.B);
  printf("%zu triangles, %zu + %zu lights, power %.1f + %.1f\n",w.s.t.size(),w.A.g.size(),w.B.g.size(),w.A.total,w.B.total);
  w.s.build();lap("tree");
  auto a=vertices(w,suite,N,1);lap("vertices");auto fl=plan(w,false,M);lap("floor");auto de=plan(w,true,M);lap("desks");
  World u=w;chair.into(u);u.s.build();auto b=vertices(u,chair,N,2);lap("chair");
  const float ra=5.f,rb=1.6f;f=fopen(v[2],"wb");
  auto put=[&](const vector<Light>&l,size_t from,size_t n,bool second){float q=second?rb:ra;vector<uint8_t> o(n*4);for(size_t i=0;i<n;i++)for(int k=0;k<3;k++){float e=second?l[from+i].b[k]:l[from+i].a[k];o[i*4+k]=(uint8_t)std::lround(255*std::sqrt(std::clamp(e/q,0.f,1.f)));}fwrite(o.data(),1,o.size(),f);};
  size_t n1=suite.pos.size()/3,n2=chair.pos.size()/3;u32 head[6]={u32(a.size()*2),u32(b.size()*2),(u32)W,(u32)H,0,0};float rg[2]={ra,rb};memcpy(head+4,rg,8);fwrite(head,4,6,f);
  put(a,0,n1,false);put(a,0,n1,true);put(a,n1,a.size()-n1,false);put(a,n1,a.size()-n1,true);put(b,0,n2,false);put(b,0,n2,true);put(b,n2,b.size()-n2,false);put(b,n2,b.size()-n2,true);
  for(auto*m:{&fl,&de}){put(*m,0,m->size(),false);put(*m,0,m->size(),true);}fclose(f);
  auto mid=[&](const vector<Light>&l){vector<float> x;for(auto&q:l)x.push_back(lum(q.a)+lum(q.b));std::sort(x.begin(),x.end());printf("light: 10%% %.3f  50%% %.3f  90%% %.3f  99%% %.3f\n",x[x.size()/10],x[x.size()/2],x[x.size()*9/10],x[x.size()*99/100]);};mid(a);mid(fl);mid(de);lap("done");}
