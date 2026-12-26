// Sews the car three woman's nightgown and T-shirt from flat panels and lets
// them fall over a dress form measured by prepare.py. Metres, floor at zero,
// in the first frame of her idle.   dress gown|tee joints.txt out.bin
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <cstring>
#include <vector>
#include <array>
#include <map>
#include <algorithm>
using namespace std;
struct V{float x=0,y=0,z=0;};
static V operator+(V a,V b){return{a.x+b.x,a.y+b.y,a.z+b.z};} static V operator-(V a,V b){return{a.x-b.x,a.y-b.y,a.z-b.z};}
static V operator*(V a,float s){return{a.x*s,a.y*s,a.z*s};} static float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static float len(V a){return sqrt(dot(a,a));} static V cross(V a,V b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static V unit(V a){float l=len(a);return l>1e-9f?a*(1/l):V{0,1,0};}
static float cl(float x,float a,float b){return min(b,max(a,x));} static float mix(float a,float b,float t){return a+(b-a)*t;}
static float sm(float x,float a,float b){float t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);}
static float rnd(int a,int b){uint32_t h=a*73856093u^b*19349663u;h^=h>>16;h*=0x7feb352d;h^=h>>15;h*=0x846ca68b;h^=h>>16;return h/4294967296.f;}
const float PI=3.14159265f; static V J[52],K0[52]; static bool gown;
// She is dressed with her arms held away from her sides, then lowers them.
static void raise(float a){for(int s:{7,26}){float w=s==7?a:-a,c=cos(w),n=sin(w);V o=K0[s];for(int i=s+1;i<s+18&&i<44;i++){V d=K0[i]-o;d.z*=1-.6f*min(1.f,fabs(a));J[i]=o+V{d.x*c-d.y*n,d.x*n+d.y*c,d.z};}}}
// Bodice and hips: height, centre x, half width, centre z, half depth.
static float form[][5]={{.70,-.018,.158,-.004,.112},{.80,-.018,.166,-.006,.120},{.90,-.018,.166,-.010,.122},{.97,-.017,.150,-.006,.112},{1.03,-.015,.124,.002,.096},
  {1.09,-.013,.107,.010,.086},{1.14,-.013,.107,.017,.090},{1.18,-.017,.112,.017,.097},{1.215,-.019,.121,.016,.109},{1.25,-.016,.123,.017,.107},{1.28,-.014,.121,.012,.099},
  {1.31,-.018,.122,-.002,.084},{1.34,-.022,.119,-.010,.078},{1.365,-.024,.107,-.014,.072},{1.39,-.026,.080,-.019,.065},{1.41,-.027,.059,-.019,.053},{1.44,-.029,.046,-.013,.046},{1.50,-.034,.046,-.006,.048}};
static float capsule(V p,V a,V b,float r,float q){V d=b-a;float t=cl(dot(p-a,d)/dot(d,d),0,1);return len(p-a-d*t)-mix(r,q,t);}
static float blend(float a,float b,float k){float h=max(k-fabs(a-b),0.f)/k;return min(a,b)-h*h*k*.25f;}
static float body(V p){
  const int n=sizeof(form)/sizeof(form[0]);int i=0;float y=cl(p.y,form[0][0],form[n-1][0]);while(i<n-2&&y>form[i+1][0])i++;
  float t=(y-form[i][0])/(form[i+1][0]-form[i][0]),c[5];for(int k=1;k<5;k++)c[k]=mix(form[i][k],form[i+1][k],t);
  float pad=!gown?.009f*sm(p.y,1.02f,.98f)*0:0;(void)pad;
  float X=p.x-c[1],Z=p.z-c[3],a=c[2],b=c[4];if(!gown){float q=sm(p.y,1.10f,.97f);a+=.010f*q;b+=.010f*q;}
  float e=sqrt(X*X/(a*a)+Z*Z/(b*b)),g=sqrt(X*X/(a*a*a*a)+Z*Z/(b*b*b*b));float d=g>1e-6f?e*(e-1)/g:-min(a,b);
  if(p.y<form[0][0])d=max(d,form[0][0]-p.y);if(p.y>form[n-1][0])d=max(d,p.y-form[n-1][0]);
  auto limb=[&](int s,int e,int h,int m){
    V in=J[s]+(V{-.027f,1.385f,-.028f}-J[s])*.45f;d=blend(d,capsule(p,in,J[s],.040f,.050f),.03f);
    float u=blend(capsule(p,J[s],J[e],.054f,.037f),capsule(p,J[e],J[h],.035f,.025f),.01f);d=blend(d,u,.012f);d=min(d,capsule(p,J[h],J[m],.028f,.034f));};
  limb(7,8,9,16);limb(26,27,28,35);
  for(int s:{44,48}){d=blend(d,capsule(p,J[s]+V{0,-.02f,0},J[s+1],.086f,.056f),.03f);d=min(d,blend(capsule(p,J[s+1],J[s+2]+V{0,.02f,0},.055f,.040f),capsule(p,J[s+2]+V{0,-.05f,0},J[s+3],.040f,.030f),.02f));}
  return d;}
struct Edge{int a,b;float l,k;};
struct Cloth{vector<V> x,v;vector<array<float,2>> uv;vector<uint8_t> tag;vector<Edge> e;map<pair<int,int>,int> have;vector<array<int,3>> tri;typedef array<float,2> U;vector<array<U,3>> cut;
  int add(V p,float a,float b,int t){x.push_back(p);uv.push_back({a,b});tag.push_back(t);return x.size()-1;}
  void link(int a,int b,float l,float k){if(a==b)return;auto q=minmax(a,b);if(have.count(q))return;have[q]=1;e.push_back({a,b,l,k});}};
static Cloth g;struct Pin{int i;V to;float k;};static vector<Pin> pins;
// The collar is seated round the root of her neck: high behind, low in front.
static V collar(float th,float up){const float f=-sin(th),y=(gown?1.420f:1.411f)+(f<0?-.012f*f:-(gown?.032f:.047f)*pow(f,1.5f))+up;V c{-.027f,y,-.022f},d{-cos(th),0,-sin(th)};float a=.02f,b=.16f;
  for(int i=0;i<24;i++){float m=(a+b)/2;(body(c+d*m)<(gown?.0050f:.0055f)?a:b)=m;}return c+d*a;}
static void sew(){
  const float cx=-.020f,cz=-.006f;
  // Rows run from the hem to the shoulder seam. Below the yoke the same
  // columns are cut wider, so the panel has to gather.
  const int F=gown?72:52,M=F/2,NK=gown?15:11,yoke=gown?15:0,arm=gown?22:20;const float hem=gown?.058f:.862f,sh=1.408f;
  const float hole=gown?.200f:.190f,T=gown?.0112f:.0100f;const int A=int((sh-.032f-hole-hem)/T),B=A+arm,seam=gown?B-yoke:-1;
  const float va=A*T,top0=sh-hem;
  auto half=[&](int r){if(!gown)return mix(.232f,.212f,sm(r,0,A))-.044f*sm(r,A-3,A+10);
    const int belt=int((1.075f-hem)/T);if(abs(r-belt)<=1)return .212f;if(r<belt)return mix(.560f,.375f,pow(r/float(belt),.75f));if(r<=seam)return mix(.262f,.268f,sm(r,belt,seam));return .186f-.012f*sm(r,seam,B);};
  auto pat=[&](int side,int r,int i){float s=i/float(F)*2-1,X=s*half(r);if(r<=A)return array<float,2>{X,r*T};
    float t=(r-A)/float(arm),a=fabs(s),nk=NK/float(M),top=a>=nk?top0-.034f*(a-nk)/(1-nk):top0-(side?(gown?.088f:.100f):.018f)*sqrt(max(0.f,1-(a/nk)*(a/nk)));
    return array<float,2>{X,va+t*(top-va)};};
  auto start=[&](int side,int r,int i){auto q=pat(side,r,i);float th=PI*i/F,t=max(0.f,(r-A)/float(arm)),y=q[1]+hem+.012f;
    float rx=r<=A?(gown?.29f-.10f*r/A:.176f):mix(gown?.20f:.185f,.165f,t),rz=r<=A?(gown?.24f-.06f*r/A:.175f):mix(.165f,.075f,t);
    float n=1+(gown&&r<=seam?.05f*sin(i*2*PI/F*9+side*2)+.03f*sin(i*2*PI/F*17+1.3f*side+r*.01f):0);
    float z=sin(th)*rz*n;if(t>0){float a=fabs(i/float(M)-1);z=max(z,.008f);z=mix(z,mix(.066f,.012f,sm(a,.25f,1)),t*t);if(r==B)z=a>=NK/float(M)?0:z;}
    return V{cx-cos(th)*rx,y,cz+(side?1:-1)*z};};
  map<array<int,3>,int> ids;
  auto id=[&](int side,int r,int i)->int{int sd=side;if((i==0||i==F)&&r<=A)sd=0;if(r==B&&abs(i-M)>=NK)sd=0;if((i==0||i==F)&&r==B)sd=0;
    array<int,3> k{sd,r,i};auto f=ids.find(k);if(f!=ids.end())return f->second;auto q=pat(side,r,i);
    return ids[k]=g.add(start(side,r,i),q[0]+(sd?2:0),q[1],r<(gown?3:3)?1:gown&&r>seam?2:0);};
  const float D=2e-6f,BEND=gown?1.6e-4f:1.2e-4f;
  auto quad=[&](int a,int b,int c,int d,float ab,float bc,float cd,float da,bool flip,bool alt,array<Cloth::U,4> uv){
    g.link(a,b,ab,0);g.link(b,c,bc,0);g.link(c,d,cd,0);g.link(d,a,da,0);float w=(ab+cd)/2,h=(bc+da)/2,z=hypot(w,h);g.link(a,c,z,D);g.link(b,d,z,D);
    int id[4]={a,b,c,d};auto t=[&](int p,int q,int r){if(id[p]==id[q]||id[q]==id[r]||id[p]==id[r])return;if(flip)swap(q,r);g.tri.push_back({id[p],id[q],id[r]});g.cut.push_back({uv[p],uv[q],uv[r]});};
    if(alt){t(0,1,2);t(0,2,3);}else{t(0,1,3);t(1,2,3);}};
  auto cloth=[&](int side,int r,int i){auto q=pat(side,r,i);return Cloth::U{q[0]+side*2,q[1]};};
  auto dist=[&](array<float,2>p,array<float,2>q){return hypot(p[0]-q[0],p[1]-q[1]);};
  auto rise=[&](int side,int r,int i){return max(.0025f,pat(side,r+1,i)[1]-pat(side,r,i)[1]);};
  for(int side=0;side<2;side++)for(int r=0;r<B;r++)for(int i=0;i<F;i++)
    quad(id(side,r,i),id(side,r,i+1),id(side,r+1,i+1),id(side,r+1,i),dist(pat(side,r,i),pat(side,r,i+1)),rise(side,r,i+1),dist(pat(side,r+1,i),pat(side,r+1,i+1)),rise(side,r,i),side==1,(r+i)&1,{cloth(side,r,i),cloth(side,r,i+1),cloth(side,r+1,i+1),cloth(side,r+1,i)});
  for(int side=0;side<2;side++)for(int r=0;r<=B;r++)for(int i=0;i<=F;i++){
    float k=r<3?BEND*.4f:BEND;if(i+2<=F)g.link(id(side,r,i),id(side,r,i+2),dist(pat(side,r,i),pat(side,r,i+2)),k);
    else if(r<=A){int j=i+2-F;g.link(id(side,r,i),id(1-side,r,F-j),2*2*half(r)/F,k);}
    if(r+2<=B)g.link(id(side,r,i),id(side,r+2,i),rise(side,r,i)+rise(side,r+1,i),k);}
  // Sleeves: full, eased into the armhole, caught in a cuff with a frill.
  const int N=2*arm;
  for(int s=-1;s<=1;s+=2){int col=s<0?0:F,a=s<0?26:7;V P[3]={J[a],J[a+1],J[a+2]};
    vector<vector<int>> ring(1);for(int r=A;r<=B;r++)ring[0].push_back(id(1,r,col));for(int r=B-1;r>A;r--)ring[0].push_back(id(0,r,col));
    float c0=0;for(int j=0;j<N;j++){int k=(j+1)%N;auto at=[&](int j){return pat(j<=arm?1:0,j<=arm?A+j:2*B-A-j,col);};c0+=dist(at(j),at(k));}
    float L=gown?.565f:.150f,W=gown?.0112f:.0100f;int K=int(L/W),cuff=gown?K-7:999;
    auto circ=[&](int k){float t=k/float(K);if(!gown)return mix(c0,.282f,sm(t,0,.9f));if(k>=cuff)return k<cuff+3?.170f:.170f+.045f*(k-cuff-2);
      return k<1?c0:mix(.47f,.40f,sm(t,.1f,.95f));};
    float l1=len(P[1]-P[0]),l2=len(P[2]-P[1]);
    for(int k=1;k<=K;k++){ring.push_back({});float at=k*W*(gown?.90f:1);V c=at<l1?P[0]+(P[1]-P[0])*(at/l1):P[1]+(P[2]-P[1])*((at-l1)/l2),d=unit(at<l1?P[1]-P[0]:P[2]-P[1]);
      V up=unit(V{(float)s,0,0}-d*(d.x*s)),fw=cross(d,up);if(fw.z<0)fw=fw*-1;float t=k/float(K);
      for(int j=0;j<N;j++){float an=2*PI*j/N,R=max(circ(k)/(2*PI),.040f)*(1+(gown&&k<cuff?.10f*sin(an*7+k*.03f):0));
        V q=c+up*(-cos(an)*R)+fw*(sin(an)*R);ring[k].push_back(g.add(q,(s<0?5:7)+(j/float(N)-.5f)*circ(k),k*W,gown?(k>=cuff-1&&k<cuff+3?3:4):(k>K-3?1:4)));}(void)t;}
    auto at=[&](int k,int j){return Cloth::U{(s<0?5:7)+(j/float(N)-.5f)*circ(k),k*W};};
    for(int k=0;k<K;k++)for(int j=0;j<N;j++){int q=(j+1)%N;quad(ring[k][j],ring[k][q],ring[k+1][q],ring[k+1][j],circ(k)/N,W,circ(k+1)/N,W,s<0,(k+j)&1,{at(k,j),at(k,j+1),at(k+1,j+1),at(k+1,j)});}
    for(int k=0;k<=K;k++)for(int j=0;j<N;j++){if(k)g.link(ring[k][j],ring[k][(j+2)%N],circ(k)*2/N,BEND);if(k+2<=K)g.link(ring[k][j],ring[k+2][j],2*W,BEND);}
  }
  // A narrow band binds the neckline.
  vector<int> neck;for(int i=M-NK;i<=M+NK;i++)neck.push_back(id(0,B,i));for(int i=M+NK-1;i>M-NK;i--)neck.push_back(id(1,B,i));
  const int H=neck.size();float c=0;for(int j=0;j<H;j++){auto at=[&](int j){j%=H;return j<=2*NK?pat(0,B,M-NK+j):pat(1,B,M+NK-(j-2*NK));};c+=dist(at(j),at(j+1));}
  vector<vector<int>> band{neck};const float bh=gown?.0085f:.0080f;auto bc=[&](int k){return c*(gown?1-.055f*k:1-.050f*k);};
  for(int k=1;k<=2;k++){band.push_back({});for(int j=0;j<H;j++){V n=g.x[neck[j]];band[k].push_back(g.add({cx+(n.x-cx)*(1-.06f*k),n.y+(gown?.007f:.003f)*k,cz+(n.z-cz)*(1-.05f*k)},9+j*c/H,k*bh,3));}}
  for(int k=0;k<2;k++)for(int j=0;j<H;j++){int q=(j+1)%H;quad(band[k][j],band[k][q],band[k+1][q],band[k+1][j],bc(k)/H,bh,bc(k+1)/H,bh,false,(k+j)&1,{Cloth::U{8.2f+j*c/H,k*bh},{8.2f+(j+1)*c/H,k*bh},{8.2f+(j+1)*c/H,(k+1)*bh},{8.2f+j*c/H,(k+1)*bh}});}
  for(int k=0;k<=2;k++)for(int j=0;j<H;j++){g.link(band[k][j],band[k][(j+2)%H],bc(k)*2/H,BEND*.2f);if(!k)g.link(band[0][j],band[2][j],2*bh,BEND*.2f);}
  // Seats: columns run from her right, across her back, and return in front.
  {for(int k=0;k<=2;k++)for(int j=0;j<H;j++)pins.push_back({band[k][j],collar(PI*2*j/H,k*bh*.93f),k?2e-7f:4e-7f});}
  g.v.assign(g.x.size(),V{});printf("%zu points %zu triangles, %d rows\n",g.x.size(),g.tri.size(),B);
}
static void drape(){
  const int n=g.x.size(),frames=gown?360:320,sub=13;const float dt=1/60.f/sub;vector<V> p(n);
  for(size_t i=g.e.size()-1;i>0;i--)swap(g.e[i],g.e[size_t(rnd(i,3)*(i+1))]);
  vector<vector<int>> nb(n);for(auto&e:g.e){nb[e.a].push_back(e.b);nb[e.b].push_back(e.a);}for(auto&a:nb)sort(a.begin(),a.end());
  const float thick=.0078f,cell=.0125f;const int HS=1<<17;vector<int> head,next(n);vector<float> gap(n,0);
  auto key=[&](int a,int b,int c){return(uint32_t(a*73856093)^uint32_t(b*19349663)^uint32_t(c*83492791))&(HS-1);};
  for(int i=0;i<n;i++)g.v[i]=V{rnd(i,1)-.5f,0,rnd(i,2)-.5f}*.12f;
  for(int f=0;f<frames;f++){raise((gown?1.05f:.62f)*(1-sm(f,60,190)));float calm=f>frames*.68f?.94f:.992f,on=sm(f,0,26);
    vector<pair<int,int>> pairs;head.assign(HS,-1);auto ci=[&](float a){return(int)floor(a/cell);};
    for(int i=0;i<n;i++){auto k=key(ci(g.x[i].x),ci(g.x[i].y),ci(g.x[i].z));next[i]=head[k];head[k]=i;}
    for(int i=0;i<n;i++){int a=ci(g.x[i].x),b=ci(g.x[i].y),c=ci(g.x[i].z);for(int dx=-1;dx<=1;dx++)for(int dy=-1;dy<=1;dy++)for(int dz=-1;dz<=1;dz++)for(int j=head[key(a+dx,b+dy,c+dz)];j>=0;j=next[j])
      if(j>i&&len(g.x[i]-g.x[j])<.0125f&&!binary_search(nb[i].begin(),nb[i].end(),j))pairs.push_back({i,j});}
    sort(pairs.begin(),pairs.end());pairs.erase(unique(pairs.begin(),pairs.end()),pairs.end());
    for(int i=0;i<n;i++)gap[i]=body(g.x[i]);
    for(int s=0;s<sub;s++){
      for(int i=0;i<n;i++){p[i]=g.x[i];g.v[i]=g.v[i]*pow(calm,1.f/3)+V{0,-9.81f*dt*on,0};float l=len(g.v[i]);if(l>1.6f)g.v[i]=g.v[i]*(1.6f/l);g.x[i]=g.x[i]+g.v[i]*dt;}
      const float w=1/.0022f;
      for(auto&e:g.e){V d=g.x[e.a]-g.x[e.b];float l=len(d);if(l<1e-8f)continue;float a=e.k/(dt*dt),C=l-e.l;V q=d*(C/(l*(2*w+a))*w);g.x[e.a]=g.x[e.a]-q;g.x[e.b]=g.x[e.b]+q;}
      {const float pull=sm(f,8,70);for(auto&q:pins){float a=q.k/(dt*dt);g.x[q.i]=g.x[q.i]+(q.to-g.x[q.i])*(pull*w/(w+a)*.35f);}}
      for(auto&q:pairs){V d=g.x[q.first]-g.x[q.second];float l=len(d);if(l<thick&&l>1e-7f){V m=d*((thick-l)*.5f/l);g.x[q.first]=g.x[q.first]+m;g.x[q.second]=g.x[q.second]-m;
        V rel=((g.x[q.first]-p[q.first])-(g.x[q.second]-p[q.second]))*.1f;g.x[q.first]=g.x[q.first]-rel;g.x[q.second]=g.x[q.second]+rel;}}
      for(int i=0;i<n;i++){if(gap[i]>.035f)continue;float d=body(g.x[i])-.0045f;if(d>=0)continue;const float h=.0008f;V&q=g.x[i];
        V m=unit({body(q+V{h,0,0})-body(q-V{h,0,0}),body(q+V{0,h,0})-body(q-V{0,h,0}),body(q+V{0,0,h})-body(q-V{0,0,h})});
        q=q-m*max(d,-.006f);V mv=q-p[i],tan=mv-m*dot(mv,m);q=q-tan*(gown?(m.y>.35f?.85f:.35f):(m.y>.6f?.5f:0.f));}
      for(int i=0;i<n;i++)g.v[i]=(g.x[i]-p[i])*(1/dt);}
    if(f%60==59){double sp=0;for(V&a:g.v)sp+=len(a);V lo{9,9,9},hi{-9,-9,-9};for(V a:g.x){lo={min(lo.x,a.x),min(lo.y,a.y),min(lo.z,a.z)};hi={max(hi.x,a.x),max(hi.y,a.y),max(hi.z,a.z)};}
      printf("%d speed %.4f x %.2f..%.2f y %.2f..%.2f z %.2f..%.2f pairs %zu\n",f+1,sp/n,lo.x,hi.x,lo.y,hi.y,lo.z,hi.z,pairs.size());fflush(stdout);}
  }
  // Iron out the zigzag of the grid, but keep the folds.
  vector<vector<int>> ring(n);vector<uint8_t> rim(n,1);{map<pair<int,int>,int> c;for(auto&t:g.tri)for(int k=0;k<3;k++){int a=t[k],b=t[(k+1)%3];c[minmax(a,b)]++;}
    for(auto&q:c){ring[q.first.first].push_back(q.first.second);ring[q.first.second].push_back(q.first.first);}fill(rim.begin(),rim.end(),0);for(auto&q:c)if(q.second==1)rim[q.first.first]=rim[q.first.second]=1;
    for(int i=0;i<n;i++)if(rim[i]){vector<int> k;for(int j:ring[i])if(rim[j]&&c[minmax(i,j)]==1)k.push_back(j);ring[i]=k;}}
  for(int it=0;it<(gown?46:40);it++){vector<V> q=g.x;for(int i=0;i<n;i++)if(ring[i].size()>1){V m{};for(int j:ring[i])m=m+g.x[j];q[i]=g.x[i]+(m*(1.f/ring[i].size())-g.x[i])*(it&1?-.52f:.55f)*(it<22||!gown||g.tag[i]==4?1.f:0.f);}
    for(int i=0;i<n;i++)for(int k=0;k<2;k++){float d=body(q[i])-.004f;if(d<0){const float h=.0008f;V&a=q[i];a=a-unit({body(a+V{h,0,0})-body(a-V{h,0,0}),body(a+V{0,h,0})-body(a-V{0,h,0}),body(a+V{0,0,h})-body(a-V{0,0,h})})*d;}}g.x=q;}
  double st=0;int c=0,in=0;for(auto&e:g.e)if(e.k==0){st+=fabs(len(g.x[e.a]-g.x[e.b])/e.l-1);c++;}for(V&a:g.x)in+=body(a)<0;printf("strain %.3f inside %d\n",st/c,in);
}
int main(int c,char**v){gown=!strcmp(v[1],"gown");FILE*f=fopen(v[2],"r");for(V&a:J)if(fscanf(f,"%f %f %f",&a.x,&a.y,&a.z)!=3)return 1;fclose(f);
  copy(J,J+52,K0);raise(gown?1.05f:.62f);sew();drape();f=fopen(v[3],"wb");uint32_t h[2]={(uint32_t)g.x.size(),(uint32_t)g.tri.size()};fwrite(h,4,2,f);fwrite(g.x.data(),12,h[0],f);for(auto&t:g.tri)fwrite(t.data(),4,3,f);fwrite(g.cut.data(),24,h[1],f);fwrite(g.tag.data(),1,h[0],f);fclose(f);}
