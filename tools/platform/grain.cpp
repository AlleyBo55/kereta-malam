// Draws the close-up detail of the platform materials. Every tile repeats
// seamlessly. No photographs are used.
//   grain <colour.ppm> <relief.ppm>   (3 x 3 tiles of 1024 each)
// Order: concrete, asphalt, granite, paint, render, ballast, brushed, rust, grime.
// Colour is stored as sqrt(ratio/2) around the mean. Relief is slope x, slope y
// and roughness. Grime keeps raw masks: stains, drips, puddles; its relief
// tile holds water ripples.
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <vector>
#include <algorithm>
#include <functional>
using namespace std;
const int S=1024; typedef vector<float> F;
static uint32_t H(uint32_t a){a^=a>>16;a*=0x7feb352d;a^=a>>15;a*=0x846ca68b;return a^(a>>16);}
static float R(int a,int b,int c=0){return H(a*73856093u^b*19349663u^c*83492791u)/4294967296.f;}
static float cl(float x,float a=0,float b=1){return min(b,max(a,x));}
static float ss(float a,float b,float x){float t=cl((x-a)/(b-a));return t*t*(3-2*t);}
static int md(int a,int n){return ((a%n)+n)%n;}
static float noise(float u,float v,int fx,int fy,int s){
  float x=u*fx,y=v*fy;int i=floor(x),j=floor(y);float p=x-i,q=y-j;p=p*p*(3-2*p);q=q*q*(3-2*q);
  auto g=[&](int a,int b){return R(md(a,fx),md(b,fy),s);};
  return (g(i,j)*(1-p)+g(i+1,j)*p)*(1-q)+(g(i,j+1)*(1-p)+g(i+1,j+1)*p)*q;}
static float fbm(float u,float v,int fx,int fy,int s,int n,float k=.55){float a=0,w=.5,t=0;for(int i=0;i<n;i++){a+=w*noise(u,v,fx,fy,s+i);t+=w;fx*=2;fy*=2;w*=k;}return a/t;}
// Nearest and second nearest scattered point; id of the nearest and offset to it.
struct Cell{float a,b,x,y;int id;};
static Cell cells(float u,float v,int n,int s,float jitter=.9f){
  float X=u*n,Y=v*n;int i=floor(X),j=floor(Y);Cell c{9,9,0,0,0};
  for(int q=-1;q<=1;q++)for(int p=-1;p<=1;p++){int a=md(i+p,n),b=md(j+q,n);
    float dx=i+p+.5f+jitter*(R(a,b,s)-.5f)-X,dy=j+q+.5f+jitter*(R(a,b,s+1)-.5f)-Y,d=sqrt(dx*dx+dy*dy);
    if(d<c.a){c.b=c.a;c.a=d;c.x=dx;c.y=dy;c.id=H(a*7919u+b*104729u+s);}else if(d<c.b)c.b=d;}
  return c;}
static float U(int id,int k){return R(id,k,91);}
struct Px{float r=1,g=1,b=1,h=0,k=.5;};
static vector<uint8_t> col(S*3*S*3*3),rel(S*3*S*3*3);
static void tile(int n,float relief,bool raw,function<Px(float,float)> f){
  vector<Px> t(S*S);
  #pragma omp parallel for schedule(dynamic,16)
  for(int y=0;y<S;y++)for(int x=0;x<S;x++)t[y*S+x]=f((x+.5f)/S,(y+.5f)/S);
  double m[3]={0,0,0};for(auto&p:t){m[0]+=p.r;m[1]+=p.g;m[2]+=p.b;}for(double&q:m)q/=S*S;
  auto q=[](float x){return (uint8_t)cl(x*255+.5f,0,255);};
  for(int y=0;y<S;y++)for(int x=0;x<S;x++){
    Px&p=t[y*S+x];size_t o=((size_t)(n/3*S+y)*S*3+(n%3)*S+x)*3;float c[3]={p.r,p.g,p.b};
    for(int k=0;k<3;k++)col[o+k]=q(raw?c[k]:sqrt(max(0.f,c[k])/m[k]*.5f));
    auto h=[&](int a,int b){return t[md(b,S)*S+md(a,S)].h;};
    rel[o]=q(.5f+relief*(h(x+1,y)-h(x-1,y)));rel[o+1]=q(.5f+relief*(h(x,y+1)-h(x,y-1)));rel[o+2]=q(p.k);}
}
int main(int c,char**v){
  // 2 m of power-floated concrete: cement clouds, sand, pits, hairline cracks, old repairs.
  tile(0,3.2f,false,[](float u,float v){Px p;
    float wu=u+.02f*(noise(u,v,6,6,3)-.5f),wv=v+.02f*(noise(u,v,6,6,4)-.5f);
    float cloud=fbm(wu,wv,5,5,11,6,.62f),sand=noise(u,v,512,512,17),fine=noise(u,v,1024,1024,18),mid=fbm(u,v,40,40,19,4);
    Cell g=cells(u,v,150,21),k=cells(wu+.03f*(fbm(u,v,12,12,5,4)-.5f),wv+.03f*(fbm(u,v,12,12,6,4)-.5f),5,31);
    float pit=(U(g.id,1)>.93f)*(1-ss(.10f,.34f,g.a));
    float crack=(1-ss(.0015f,.007f,k.b-k.a))*ss(.50f,.62f,noise(u,v,7,7,41));
    float trowel=noise(u+.3f*v,v,9,120,43);
    float t=.62f+.62f*cloud+.16f*(mid-.5f)+.10f*(sand-.5f)+.07f*(fine-.5f)+.05f*(trowel-.5f);
    t*=1-.5f*pit;t*=1-.52f*crack;float w=(cloud-.5f)*.16f;
    p.r=t*(1+w);p.g=t;p.b=t*(1-w*1.2f);
    p.h=.10f*(sand-.5f)+.10f*(fine-.5f)+.18f*(mid-.5f)-.5f*pit-.55f*crack;
    p.k=cl(.50f-.42f*(cloud-.5f)+.24f*(mid-.5f)+.25f*pit+.2f*crack);return p;});
  // 1 m of asphalt: crushed stone in bitumen, polished on top by shoes.
  tile(1,1.9f,false,[](float u,float v){Px p;
    float wu=u+.004f*noise(u,v,90,90,2),wv=v+.004f*noise(u,v,90,90,3);
    Cell a=cells(wu,wv,96,51),b=cells(wu,wv,210,53);float up=ss(.0f,.30f,a.b-a.a),big=U(a.id,1)>.42f;
    float st=big?up:ss(.0f,.35f,b.b-b.a)*.55f,tone=big?U(a.id,2):U(b.id,2),wear=fbm(u,v,4,4,57,5);
    float fine=noise(u,v,1024,1024,59);
    float t=.55f+st*(.18f+1.35f*tone*tone*tone)*(.55f+.9f*wear)+.22f*(fine-.5f)+.25f*(wear-.5f);
    float w=(U(a.id,3)-.45f)*.20f*st;p.r=t*(1+w);p.g=t;p.b=t*(1-w);
    p.h=st*(.55f+.3f*U(a.id,4))+.10f*fine;p.k=cl(.72f-.30f*st*wear+.1f*(fine-.5f));return p;});
  // .6 m of salt-and-pepper granite, polished, with a film of shoe dirt.
  tile(2,.35f,false,[](float u,float v){Px p;
    Cell a=cells(u,v,230,61),b=cells(u,v,120,63);float cloud=fbm(u,v,5,5,65,6,.6f),fine=noise(u,v,1024,1024,67);
    float q=U(a.id,1),t=.93f+(q>.86f?.40f:q<.20f?-.46f:.12f*(q-.5f))*(1-ss(.35f,.6f,a.a));
    if(U(b.id,1)>.9f)t-=.22f*(1-ss(.2f,.45f,b.a));t+=.10f*(fine-.5f)+.20f*(cloud-.5f);
    float w=(U(a.id,3)-.5f)*.08f;p.r=t*(1+w+.02f);p.g=t;p.b=t*(1-w);
    float sc=ss(.80f,.90f,noise(u+.6f*v,v,14,230,69))*ss(.5f,.7f,noise(u,v,9,9,70));
    p.h=.14f*cloud+.05f*fine;p.k=cl(.34f+.72f*(cloud-.42f)+.12f*sc);return p;});
  // 1 m of brushed enamel paint on steel: orange peel, runs, grey dust, chips.
  tile(3,1.5f,false,[](float u,float v){Px p;
    float peel=fbm(u,v,130,130,71,2),dust=fbm(u,v,6,6,73,5),run=noise(u,v,70,5,75),br=noise(u,v,300,12,76);
    Cell a=cells(u+.01f*(noise(u,v,40,40,7)-.5f),v+.01f*(noise(u,v,40,40,8)-.5f),16,77);
    float chip=(U(a.id,1)>.975f)*(1-ss(.06f+.16f*U(a.id,2),.14f+.17f*U(a.id,2),a.a+.07f*(noise(u,v,150,150,79)-.5f)));
    float t=.94f+.22f*(dust-.5f)+.07f*(run-.5f)+.03f*(br-.5f)+.03f*(peel-.5f);
    p.r=t*(1-.42f*chip);p.g=t*(1-.60f*chip);p.b=t*(1-.72f*chip);
    p.h=.20f*peel+.06f*run+.05f*br-.35f*chip;p.k=cl(.42f+.55f*(dust-.5f)+.35f*chip);return p;});
  // 2 m of painted cement render: roller nap, trowel waves, damp bloom.
  tile(4,2.0f,false,[](float u,float v){Px p;
    float nap=fbm(u,v,220,220,81,2),wave=fbm(u,v,9,14,83,4),damp=fbm(u+.03f*noise(u,v,20,20,6),v,3,3,85,6,.6f);
    Cell k=cells(u+.05f*(fbm(u,v,10,10,8,4)-.5f),v+.05f*(fbm(u,v,10,10,9,4)-.5f),4,87);
    float crack=(1-ss(.0012f,.0055f,k.b-k.a))*ss(.55f,.66f,noise(u,v,6,6,89));
    float bloom=ss(.55f,.78f,damp);float t=.93f+.10f*(nap-.5f)+.12f*(wave-.5f)-.18f*bloom+.10f*(damp-.5f);
    t*=1-.38f*crack;p.r=t;p.g=t*(1-.012f*bloom);p.b=t*(1-.06f*bloom);
    p.h=.26f*nap+.55f*wave-.45f*crack;p.k=cl(.62f+.4f*(damp-.5f));return p;});
  // 1.6 m of track ballast: broken stone, every face at its own angle.
  tile(5,2.6f,false,[](float u,float v){Px p;float best=-9,tone=1,ed=0,wm=0;
    for(int L=0;L<3;L++){int n=30+9*L;Cell a=cells(u+.0060f*(noise(u,v,70,70,4+L)-.5f),v+.0060f*(noise(u,v,70,70,14+L)-.5f),n,101+L*7,.95f);
      float e=ss(0.f,.20f,a.b-a.a);
      float h=.95f*U(a.id,1)+(U(a.id,2)-.5f)*a.x*1.5f+(U(a.id,3)-.5f)*a.y*1.5f-.75f*a.a*a.a-(1-e)*.95f-.1f*L;
      if(h>best){best=h;tone=.50f+.95f*U(a.id,4)*U(a.id,4)+.2f*U(a.id,6);ed=e;wm=U(a.id,5);}}
    float g=fbm(u,v,150,150,121,3),d=fbm(u,v,5,5,123,4);
    float t=tone*(.72f+.55f*g)*(.18f+.82f*ss(-.55f,.45f,best))*(.35f+.65f*ed)*(.8f+.4f*d);
    p.r=t*(1.02f+.20f*wm);p.g=t;p.b=t*(1-.20f*wm);p.h=best*1.15f+.16f*g;p.k=.8f;return p;});
  // .5 m of brushed stainless steel, lines along u, finger marks and scratches.
  tile(6,.55f,false,[](float u,float v){Px p;
    float a=noise(u,v,8,1024,131),b=noise(u,v,20,512,133),c2=noise(u,v,4,170,135),sm=fbm(u,v,6,6,137,5);
    float sc=ss(.90f,.97f,noise(u+.35f*v,v,5,340,139));float t=.93f+.18f*(a-.5f)+.12f*(b-.5f)+.05f*(c2-.5f)+.14f*sc+.06f*(sm-.5f);
    p.r=p.g=p.b=t;p.h=.35f*a+.35f*b+.3f*c2+.4f*sc;p.k=cl(.36f+.50f*(sm-.40f)+.14f*(a-.5f));return p;});
  // 1 m of rust scale; the shader also tints it into moss and mould.
  tile(7,2.2f,false,[](float u,float v){Px p;
    float a=fbm(u,v,8,8,141,7,.62f),b=fbm(u,v,60,60,143,4),s=noise(u,v,600,600,145);Cell k=cells(u+.02f*(b-.5f),v+.02f*(a-.5f),46,147);
    float fl=ss(.02f,.24f,k.b-k.a),t=.45f+.75f*a+.35f*(b-.5f)+.2f*(s-.5f);t*=.72f+.28f*fl;
    float o=ss(.42f,.62f,b*.5f+a*.5f);p.r=t*(1+.22f*o);p.g=t*(1-.06f*o);p.b=t*(1-.42f*o);
    p.h=.7f*b+.25f*s+.35f*fl;p.k=cl(.75f+.2f*(a-.5f));return p;});
  // 4 m of history: stains, drip runs, where water stands; and its ripples.
  tile(8,2.6f,true,[](float u,float v){Px p;
    float wu=u+.05f*(fbm(u,v,8,8,151,4)-.5f),wv=v+.05f*(fbm(u,v,8,8,152,4)-.5f);
    float st=fbm(wu,wv,6,6,153,7,.60f),ring=0;
    for(int L=0;L<2;L++){Cell a=cells(wu,wv,7+6*L,155+L);float r=.12f+.26f*U(a.id,1),d=a.a+.05f*(noise(u,v,60,60,157)-.5f);
      if(U(a.id,2)>.5f)ring=max(ring,.9f*(1-ss(.0f,.035f,fabs(d-r)))*U(a.id,3)+.35f*(1-ss(r-.04f,r,d)));}
    Cell gum=cells(u,v,42,159);float spot=(U(gum.id,1)>.86f)*(1-ss(.08f+.10f*U(gum.id,2),.12f+.12f*U(gum.id,2),gum.a));
    p.r=cl(.15f+1.0f*ss(.44f,.74f,st)*.75f+.30f*ring+.45f*spot);
    float run=0;for(int L=0;L<3;L++){int n=44+31*L;float x=u*n+.35f*noise(u,v,n,14,161+L);int i=floor(x);float f=x-i;int id=md(i,n);
      float w=.10f+.36f*R(id,1,163+L),on=R(id,2,163+L)>.55f,len=noise(.37f+id*.0137f,v,1,3,165+L);
      run=max(run,on*(1-ss(w*.4f,w,fabs(f-.5f)))*ss(.25f,.75f,len)*(.4f+.6f*R(id,3,163+L)));}
    p.g=cl(run*(.65f+.7f*(fbm(u,v,40,12,167,4)-.2f)));
    p.b=cl(fbm(wu,wv,4,4,171,6,.52f)*1.9f-.45f);
    p.h=.5f*fbm(u,v,26,26,173,3)+.12f*noise(u,v,150,150,175);p.k=st;return p;});
  auto w=[](const char*f,vector<uint8_t>&d){FILE*o=fopen(f,"wb");fprintf(o,"P6\n%d %d\n255\n",S*3,S*3);fwrite(d.data(),1,d.size(),o);fclose(o);};
  w(v[1],col);w(v[2],rel);
}
