// Tiling height maps for the cast: linen thread, crumpled cotton, skin.
//   relief linen|crease|skin out.pgm size
#include <cmath>
#include <cstdio>
#include <cstring>
#include <cstdlib>
#include <cstdint>
#include <vector>
#include <algorithm>
using namespace std;static int n;
static float h(int x,int y,int s){uint32_t a=x*73856093u^y*19349663u^s*83492791u;a^=a>>16;a*=0x7feb352d;a^=a>>15;a*=0x846ca68b;a^=a>>16;return a/4294967296.f;}
static float noise(float x,float y,int px,int py,int s){int a=floor(x),b=floor(y);float u=x-a,v=y-b;u=u*u*(3-2*u);v=v*v*(3-2*v);auto g=[&](int i,int j){return h(((a+i)%px+px)%px,((b+j)%py+py)%py,s);};return(g(0,0)*(1-u)+g(1,0)*u)*(1-v)+(g(0,1)*(1-u)+g(1,1)*u)*v;}
int main(int c,char**v){n=atoi(v[3]);vector<float> o(n*n);const float T=6.2831853f;
  for(int y=0;y<n;y++)for(int x=0;x<n;x++){float u=x/float(n),w=y/float(n),q=0;
    if(!strcmp(v[1],"linen")){ // 128 threads each way over .10 m
      const int K=128;float a=u*K,b=w*K;a+=.35f*(noise(u*9,w*9,9,9,1)-.5f);b+=.35f*(noise(u*9,w*9,9,9,2)-.5f);int i=floor(a),j=floor(b);float fa=a-i-.5f,fb=b-j-.5f;i=(i%K+K)%K;j=(j%K+K)%K;
      float warp=.34f+.22f*h(i,0,3)+.20f*noise(w*14+h(i,1,3)*14,i,14,K,4),weft=.34f+.22f*h(0,j,5)+.24f*noise(u*14+h(1,j,5)*14,j,14,K,6);
      float A=sqrt(max(0.f,1-pow(fa/warp,2.f))),B=sqrt(max(0.f,1-pow(fb/weft,2.f)));bool up=(i+j)&1;q=max(A*(up?1:.55f),B*(up?.55f:1));q=.10f+.75f*q+.15f*noise(u*256,w*256,256,256,7);}
    else if(!strcmp(v[1],"crease")){ // ridged folds, two scales, .5 m
      float a=0,s=1,W=0;for(int k=0,f=5;k<5;k++,f*=2){float wx=noise(u*f/2+3,w*f/2,max(1,f/2),max(1,f/2),20+k)*1.2f;float r=1-fabs(2*noise(u*f+wx*0,w*f,f,f,30+k)-1);a+=s*r*r;W+=s;s*=.56f;}q=a/W;}
    else{ // plump cells split by fine furrows, .03 m, with a pore at some corners
      const int K=44;float a=u*K,b=w*K;int i=floor(a),j=floor(b);float d1=9,d2=9;int id=0;for(int p=-1;p<=1;p++)for(int r=-1;r<=1;r++){int s=((i+p)%K+K)%K,t=((j+r)%K+K)%K;float X=i+p+.1f+.8f*h(s,t,11)-a,Y=j+r+.1f+.8f*h(s,t,12)-b,d=sqrt(X*X+Y*Y);if(d<d1)d2=d1,d1=d,id=s*K+t;else d2=min(d2,d);}
      float e=min(1.f,(d2-d1)*3.2f);q=.30f+.55f*sqrt(e)+.15f*noise(u*176,w*176,176,176,13);if(h(id,1,14)>.86f)q-=.55f*exp(-d1*d1*26);}
    o[y*n+x]=q;}
  float lo=9,hi=-9;for(float a:o)lo=min(lo,a),hi=max(hi,a);vector<uint8_t> b(n*n);for(int i=0;i<n*n;i++)b[i]=255*(o[i]-lo)/(hi-lo);FILE*f=fopen(v[2],"wb");fprintf(f,"P5\n%d %d\n255\n",n,n);fwrite(b.data(),1,n*n,f);fclose(f);(void)T;(void)c;}
