// Draws the close-up detail of four materials: oak boards, sweatshirt knit,
// loop-pile carpet and upholstery weave. Each tile repeats seamlessly.
//   grain <out.ppm>   (1024 wide; per material a colour tile, then a relief tile)
// Colour is stored as sqrt(ratio/2) around the mean; relief is slope x, slope y
// and a third value: roughness for wood, height for cloth.
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <vector>
#include <algorithm>
using namespace std;
const int S=1024; typedef vector<float> F;
static uint32_t H(uint32_t a){a^=a>>16;a*=0x7feb352d;a^=a>>15;a*=0x846ca68b;return a^(a>>16);}
static float R(int a,int b,int c=0){return H(a*73856093u^b*19349663u^c*83492791u)/4294967296.f;}
static float ease(float t){return t*t*(3-2*t);}
static float clampf(float x,float a,float b){return min(b,max(a,x));}
static float step2(float a,float b,float x){return ease(clampf((x-a)/(b-a),0,1));}
// Periodic value noise with fx by fy cells over the tile. u,v in 0..1.
static float noise(float u,float v,int fx,int fy,int s){
  float x=u*fx,y=v*fy;int i=floor(x),j=floor(y);float p=ease(x-i),q=ease(y-j);
  auto g=[&](int a,int b){return R(((a%fx)+fx)%fx,((b%fy)+fy)%fy,s);};
  return (g(i,j)*(1-p)+g(i+1,j)*p)*(1-q)+(g(i,j+1)*(1-p)+g(i+1,j+1)*p)*q;}
static float fbm(float u,float v,int fx,int fy,int s,int n){float a=0,w=.5,t=0;for(int i=0;i<n;i++){a+=w*noise(u,v,fx,fy,s+i);t+=w;fx*=2;fy*=2;w*=.55;}return a/t;}
struct Tile{F r,g,b,h,k;Tile():r(S*S),g(S*S),b(S*S),h(S*S),k(S*S){}};
static vector<uint8_t> out;
static void put(Tile&t,float relief,bool height){
  double m[3]={0,0,0};for(int i=0;i<S*S;i++){m[0]+=t.r[i];m[1]+=t.g[i];m[2]+=t.b[i];}for(double&x:m)x/=S*S;
  auto q=[](float x){return (uint8_t)clampf(x*255+.5f,0,255);};
  for(int i=0;i<S*S;i++){out.push_back(q(sqrt(t.r[i]/m[0]*.5)));out.push_back(q(sqrt(t.g[i]/m[1]*.5)));out.push_back(q(sqrt(t.b[i]/m[2]*.5)));}
  for(int y=0;y<S;y++)for(int x=0;x<S;x++){auto h=[&](int a,int b){return t.h[((b+S)%S)*S+(a+S)%S];};
    out.push_back(q(.5+relief*(h(x+1,y)-h(x-1,y))));out.push_back(q(.5+relief*(h(x,y+1)-h(x,y-1))));out.push_back(q(height?t.h[y*S+x]:t.k[y*S+x]));}
}
// 0.6 m across, 2.4 m along. Five boards, each sawn from its own log.
static void oak(Tile&t){
  #pragma omp parallel for
  for(int y=0;y<S;y++)for(int x=0;x<S;x++){
    float u=(x+.5f)/S,v=(y+.5f)/S;int b=u*5;float e=u*5-b;float X=(e-.5f)*.12f;
    float cx=(R(b,1)-.5f)*.12f,depth=.012f+.055f*R(b,2),sl=.030f*(.4f+R(b,3));
    float wander=.010f*sin(6.2832f*(v+R(b,4)))+.006f*sin(6.2832f*(2*v+R(b,5)))+.0035f*(noise(u,v,20,9,31)-.5f);
    float dz=depth+sl*(.5f+.5f*cos(6.2832f*(v+R(b,6))))+.006f*(noise(u,v,15,7,33)-.5f);
    float d=hypot(X-cx-wander,dz)+.0011f*(noise(u,v,60,12,35)-.5f);
    float ring=d/.0031f+.9f*noise(d*40-floor(d*40),.3f,8,1,37+b);
    float f=ring-floor(ring), year=R((int)floor(ring),b,7);
    // Porous spring wood, then dense summer wood that ends in a crisp line.
    float late=step2(.18f,.95f,f)*(1-step2(.97f,1.f,f)), spring=1-step2(.05f,.38f,f);
    float fib=fbm(u,v,340,10,41,2), fine=noise(u,v,1024,42,43), slow=fbm(u,v,10,3,45,3);
    float pore=step2(.60f,.80f,noise(u,v,620,76,47))*(.18f+.95f*spring);
    float ray=step2(.80f,.93f,noise(u,v,150,190,49))*step2(.4f,.8f,noise(u,v,9,14,51));
    float tone=1.02f-.20f*late*(.5f+.8f*year)-.10f*spring+.24f*(fib-.5f)+.13f*(fine-.5f)+.26f*(slow-.5f)+.07f*ray;
    tone*=.90f+.22f*R(b,9);
    float edge=min(e,1-e)*.12f, joint=1-step2(.0002f,.0009f,edge);
    tone*=1-.42f*joint;tone=max(.1f,tone);
    int i=y*S+x;float warm=.5f*(1-tone)+.05f*(R(b,8)-.5f);
    t.r[i]=tone*(1+.10f*warm)*(1-.42f*pore);t.g[i]=tone*(1-.10f*warm)*(1-.50f*pore);t.b[i]=tone*(1-.42f*warm)*(1-.58f*pore);
    t.h[i]=.5f-.32f*pore-.10f*spring+.07f*(fib-.5f)-.4f*joint;
    t.k[i]=clampf(.46f+.26f*pore-.10f*late+.16f*(slow-.5f)+.10f*(fine-.5f)-.12f*ray,0,1);
  }
}
// 0.14 m. Rows of V-shaped stitches in a melange yarn, with a little pilling.
static void knit(Tile&t){
  const int W=128,C=160;
  #pragma omp parallel for
  for(int y=0;y<S;y++)for(int x=0;x<S;x++){
    float u=(x+.5f)/S,v=(y+.5f)/S;
    float bend=.35f*(noise(u,v,14,18,61)-.5f),a=u*W+bend,w=a-floor(a),best=0,col=0;
    for(int leg=0;leg<2;leg++){
      float c=leg?.735f:.265f,s=leg?-1:1, along=v*C+s*(w-c)*1.25f+.3f*(noise(u,v,18,14,63)-.5f);
      int id=floor(along);float q=along-id-.5f,r=(w-c-s*q*.10f)/.27f;
      float h=1-r*r-1.9f*q*q*q*q*4; h=h>0?sqrt(h):0;
      h*=.88f+.24f*R(((int)floor(a)+W)%W*2+leg,(id+C)%C,3);
      if(h>best){best=h;col=R(((int)floor(a)+W)%W*2+leg,(id+C)%C,5);}
    }
    float fluff=fbm(u,v,150,150,65,2),pill=step2(.74f,.9f,noise(u,v,46,46,67)),mel=fbm(u,v,36,120,69,3);
    float tone=(.42f+.62f*best)*(.90f+.16f*col+.20f*(mel-.5f)+.20f*(fluff-.5f))+.07f*pill;
    int i=y*S+x;t.r[i]=t.g[i]=t.b[i]=tone;t.h[i]=clampf(.72f*best+.24f*fluff+.12f*pill,0,1);
  }
}
// One 0.5 m carpet tile. Loops of twisted yarn in tufted rows, low and high.
static void loops(Tile&t){
  const int rows=150,cols=118;fill(t.h.begin(),t.h.end(),0.f);
  for(int i=0;i<S*S;i++){t.r[i]=t.g[i]=t.b[i]=.10f;}
  for(int c=0;c<rows;c++)for(int k=0;k<cols;k++){
    float U=(c+.5f)/rows,V=(k+.5f+.5f*(c&1))/cols;
    // Long broken stripes, the way tile makers mix their yarn cones.
    float stripe=noise(U,V,50,4,71),cloud=fbm(U,V,5,3,73,3),pick=R(c,k,75);
    float mix=stripe*.62f+cloud*.55f+.30f*(pick-.5f);
    float tone=mix>.76f?1.75f:mix>.60f?1.22f:mix>.42f?.86f:.52f;tone*=.88f+.24f*R(c,k,77);
    float cool=R(c,k,79)-.5f,high=.60f+.40f*step2(.35f,.65f,noise(U,V,75,9,81))*(.7f+.3f*R(c,k,83));
    float px=U*S+(R(c,k,85)-.5f)*1.7f,py=V*S+(R(c,k,87)-.5f)*2.4f,rx=S/(float)rows*.66f,ry=S/(float)cols*.62f,tw=(R(c,k,89)-.5f)*.5f;
    for(int y=floor(py-ry-1);y<=py+ry+1;y++)for(int x=floor(px-rx-1);x<=px+rx+1;x++){
      float a=(x+.5f-px)/rx,b=(y+.5f-py)/ry;a+=b*tw;float q=1-a*a-b*b;if(q<=0)continue;
      float h=high*(.35f+.65f*sqrt(q)),ply=.5f+.5f*sin((a*1.3f+b*2.f)*4.2f+6.28f*pick);h+=.05f*ply;
      int i=((y%S+S)%S)*S+((x%S+S)%S);if(h<=t.h[i])continue;t.h[i]=h;
      float s=tone*(.80f+.26f*ply);t.r[i]=s*(1-.05f*cool);t.g[i]=s;t.b[i]=s*(1+.09f*cool);
    }
  }
  // Light barely reaches the backing between the loops.
  F soft=t.h;for(int n=0;n<3;n++){F a=soft;for(int y=0;y<S;y++)for(int x=0;x<S;x++){float s=0;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++)s+=a[((y+j+S)%S)*S+(x+i+S)%S];soft[y*S+x]=s/25;}}
  for(int i=0;i<S*S;i++){float ao=clampf(.42f+.75f*t.h[i]+.9f*(t.h[i]-soft[i]),.10f,1.35f);t.r[i]*=ao;t.g[i]*=ao;t.b[i]*=ao;}
}
// 0.12 m. Two yarn colours in an uneven crepe weave.
static void weave(Tile&t){
  const int n=96;
  #pragma omp parallel for
  for(int y=0;y<S;y++)for(int x=0;x<S;x++){
    float u=(x+.5f)/S,v=(y+.5f)/S,a=u*n+.4f*(noise(u,v,20,20,91)-.5f),b=v*n+.4f*(noise(u,v,20,20,93)-.5f);
    int i=floor(a),j=floor(b);float p=a-i-.5f,q=b-j-.5f;i=(i+n)%n;j=(j+n)%n;
    bool over=((i+j)&1)^(R(i/2,j/2,95)>.78f);
    float across=over?p:q,run=over?q:p,fat=.42f+.10f*R(over?i:j,over?1:2,97);
    float h=1-across*across/(fat*fat)-run*run*1.1f;h=h>0?sqrt(h):0;
    float ply=.5f+.5f*sin((run*1.6f+across*1.2f)*9),tone=(over?1.12f:.78f)*(.86f+.28f*R(over?i:j,over?i+j:j-i,99));
    tone*=(.34f+.72f*h)*(.88f+.2f*ply)*(.92f+.16f*fbm(u,v,60,60,101,2));
    int k=y*S+x;t.r[k]=t.g[k]=t.b[k]=max(.04f,tone);t.h[k]=clampf(h*.85f+.10f*ply,0,1);
  }
}
int main(int c,char**v){
  {Tile t;oak(t);put(t,.75f,false);} {Tile t;knit(t);put(t,.55f,true);} {Tile t;loops(t);put(t,.55f,true);} {Tile t;weave(t);put(t,.6f,true);}
  FILE*f=fopen(v[1],"wb");fprintf(f,"P6\n%d %d\n255\n",S,S*8);fwrite(out.data(),1,out.size(),f);fclose(f);
}
