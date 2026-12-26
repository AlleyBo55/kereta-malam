// Both looks start with the MetaHuman MTD Archetype. Preserve the pattern
// at the yoke, pockets and waist. The extra length in the sleeves, skirt
// and denim needs a physical thread scale independent of the source UVs.
export const WARDROBE = `
  uniform sampler2D wardrobe;
  float threadLine(float d,float centre,float aa) {
    return 1.-smoothstep(.47,.86+aa,abs(d-centre));
  }
`
export const WEAR_NORMAL = `
  vec4 garment=vec4(0.);
  float stitch=0.,seam=0.,knit=0.,rib=0.;
  if(cloth) {
    bool denim=layer.x>5.5;
    bool leg=denim && aux.x<0.;
    bool sleeve=!denim && aux.y<.30;
    vec2 pattern=aux.xy;
    garment=texture2D(wardrobe,pattern,-.52);
    float border=clamp((garment.a*255.-95.)*.1,0.,16.);
    float pxWidth=max(length(dFdx(pattern)),length(dFdy(pattern)))*2048.;
    float aa=.33*pxWidth;
    float native=1.;
    if(denim) {
      native=leg ? 0. : smoothstep(.767,.823,p.y);
    } else if(sleeve && human>.5) {
      // Use local distance along the arm for ribbing across both cuffs.
      vec3 wrist=p.x>0. ? vec3(.484,1.155,-.114) : vec3(-.237,.874,.064);
      vec3 axis=p.x>0. ? vec3(.2283,.0176,-.1173) : vec3(-.0373,-.2457,.0664);
      float along=dot(wrist-p,normalize(axis));
      rib=1.-smoothstep(.059,.065,along);
      native=.18+.82*smoothstep(.332,.462,along);
      pattern.y=pattern.y*1.24+along*1.05;
    } else if(human<.5) {
      native=.19+.81*smoothstep(.86,1.23,p.y);
      pattern.y+=min(0.,p.y-1.1)*.73;
    }
    seam=(1.-smoothstep(.2,2.8+.17*pxWidth,border))*native;
    stitch=(threadLine(border,4.,aa)+threadLine(border,9.,aa))*
            (1.-smoothstep(1.2,6.2,pxWidth))*native;
    if(leg) {
      // Inseam, felled outseam, and the turn-up just above the ankle.
      float outseam=abs(aux.x+.50)*.641;
      float inseam=(.5-abs(aux.x+.50))*.641;
      float mm=1000.*max(fwidth(outseam),fwidth(aux.y));
      seam=1.-smoothstep(.0008,.0028+.00035*mm,min(outseam,inseam));
      float d=outseam*1000., h=aux.y*1000.;
      stitch=(threadLine(d,3.85,.28*mm)+threadLine(d,7.7,.28*mm)+
              threadLine(h,12.,.28*mm)+threadLine(h,16.,.28*mm))*
              (1.-smoothstep(2.,8.,mm));
      pattern.x*=.64;
    }
    garment=mix(vec4(.502,.502,.698,1.),garment,native);
    // UE stores tangent normal Y in DirectX convention. Derive a basis
    // in the posed world frame, including mirrored pattern pieces.
    vec3 dx=-dFdx(eye),dy=-dFdy(eye);
    vec2 s=dFdx(pattern),t=dFdy(pattern);
    vec3 a=cross(dy,N),b=cross(N,dx);
    vec3 T=a*s.x+b*t.x,B=a*s.y+b*t.y;
    T*=inversesqrt(max(1.e-16,dot(T,T)));
    B*=inversesqrt(max(1.e-16,dot(B,B)));
    vec2 weaveN=weave(pattern*vec2(11.8,13.6),vec2(denim ? 1. : 0.,1.));
    vec2 wrinkle=weave(pattern*2.6,vec2(1.,0.));
    vec2 bump=(garment.rg-.502)*vec2(1.05,-1.05);
    bump+=weaveN*.19+wrinkle*.098;
    knit=weaveN.x+.53*weaveN.y;
    N=normalize(N+T*bump.x+B*bump.y);
  }
`
export const WEAR_COLOR = `
    bool denim=id>5.5;
    float ao=mix(.12,1.,clamp(aux.z,0.,1.));
    vec3 dye;
    float moisture=0.;
    if(guide) {
      if(denim){
        // Fade the face of the twill across the thighs and knee. Keep
        // the pocket panels dark, except at the worn edges of the seams.
        float front=smoothstep(.012,.125,z);
        float outer=smoothstep(.156,.218,x);
        float thigh=bell(vec2(x-.113,y-.681),vec2(.068,.21));
        float knee=bell(vec2(x-.118,y-.49),vec2(.083,.082));
        float wear=front*(.38+.65*thigh+.33*knee)+.19*outer;
        dye=vec3(.055,.110,.183)+vec3(.056,.082,.095)*wear;
        dye*=.91+.09*smoothstep(.084,.309,y);
        dye*=1.+.12*noise.r+.11*micro.b;
        dye*=.75+.25*smoothstep(.0,.09,abs(p.x));
      } else {
        // A double-knit neckline and cuffs in the same dye lot as the body.
        float collar=step(.928,aux.y)*step(.372,aux.x)*step(aux.x,.776);
        rib=max(rib,collar);
        float hem=step(.4,aux.y)*(1.-smoothstep(1.099,1.107,y-.016*p.x));
        float grainline=sin(1890.*aux.x)*(1.-smoothstep(.0005,.0027,fwidth(aux.x)));
        float facing=(1.-smoothstep(.014,.017,x))*smoothstep(.067,.111,z);
        float ribbing=max(facing,max(rib,hem));
        float wale=cos(850.*aux.x)*(1.-smoothstep(.0018,.004,fwidth(aux.x)));
        dye=mix(vec3(.232,.367,.524),vec3(.153,.242,.344),.64*ribbing);
        dye*=1.+.132*grainline*ribbing+.079*wale;
        dye*=1.-.23*exp(-pow(abs((x-.015)/.0018),2.))*facing;
        float pitch=abs(mod(y-1.094+.0255,.051)-.0255);
        dye*=1.-.34*bell(vec2(x,pitch),vec2(.010,.009))*facing;
      }
    } else {
      // Water wicks upwards from the uneven hem and from the ends of
      // her hair. The deepest wet folds retain dark silt from the flood.
      float wick=texture2D(grain,vec2(9.*p.x+4.*z,1.86*y)).r-.5;
      float line=y+.072*noise.b+.19*wick+.032*sin(p.x*46.+2.*noise.r);
      float soaked=1.-smoothstep(.258,.51,line);
      float drip=bell(vec2(x-.103,y-1.108),vec2(.043,.27))*smoothstep(.04,.167,z);
      float silt=1.-smoothstep(.14,.31,line+.055*noise.r);
      moisture=clamp(soaked+drip*.75+.23*smoothstep(-.08,.30,wick+.28*noise.g),0.,1.);
      dye=mix(vec3(.425,.444,.372),vec3(.454,.501,.468),smoothstep(.32,.91,y));
      dye*=mix(vec3(1.),vec3(.33,.42,.43),moisture);
      dye*=mix(vec3(1.),vec3(.47,.40,.32),silt);
      dye*=.949+.201*noise.r+.102*micro.b;
      // Narrow, self-fabric waistband. Twin lines of topstitching sit
      // just inside the rolled seam that gathers the skirt.
      float band=abs(y-1.071);
      float bandAA=clamp(fwidth(y),.00025,.006);
      float inset=1.-smoothstep(.017,.017+bandAA,band);
      float welt=1.-smoothstep(.0006,.0015+bandAA,abs(band-.017));
      float silk=pow(hot,28.);
      dye*=1.-.12*inset-.32*welt;
      dye+=inset*(.024+.16*silk)*vec3(.8,.98,1.);
      stitch=max(stitch,1.-smoothstep(.0004,.0014+bandAA,abs(band-.012)));
    }
    float underChin=bell(vec2(x,y-1.452),vec2(.082,.061));
    float locks=(1.-smoothstep(.084,.169,x))*smoothstep(1.,1.38,y);
    if(!denim) ao*=(1.-.56*underChin)*(1.-(guide?.21:.56)*locks);
    float relief=clamp(garment.b/.698,.57,1.16);
    float fuzz=1.+.088*knit+.067*noise.r+.065*micro.r;
    float stitchLight=.69+.31*sin((aux.x+aux.y)*2080.);
    dye*=relief*fuzz*(1.-.27*seam);
    dye+=stitch*stitchLight*(denim ? vec3(.20,.128,.067) : dye*.30);
    float soft=pow(1.-light(N,V),4.)*(.042+.081*key);
    vec3 reflection=vec3(.66,.81,.82)*
      (soft*(1.-.47*moisture)+.017*pow(hot,13.)+.086*moisture*pow(hot,52.));
    c=(dye*(.184+.70*wrap+.092*edge)+reflection)*ao;
    c*=.82+.18*smoothstep(.65,1.19,y);
    if(id>6.5){
      bool nacre=y>1.068;
      vec3 metal=nacre?vec3(.76,.742,.65):vec3(.319,.162,.063);
      float glint=.68*pow(hot,38.)+.42*pow(hot,130.);
      c=metal*(.33+.65*key+.4*edge)+vec3(.97,.95,.8)*glint;
      c*=.74+.26*ao;
    }
`
