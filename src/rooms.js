import * as THREE from 'three'; import { url } from './load.js';
/** A carriage that has become rooms: old paper over walls, doors and windows, wet carpet, office ceiling. One sheet of four grey pictures
 *  (rooms.webp) is packed into the channels of a single texture: r carpet 1 m, g ceiling tiles 1.2 m, b damp (smooth field, cut into tide lines here), a wallpaper .96 m */
export const RM = { value: null }; { const t = RM.value = new THREE.DataTexture(new Uint8Array([150, 190, 90, 165]), 1, 1); t.needsUpdate = true;
  }
export function loadRooms() {
  if (typeof document !== 'undefined' && globalThis.createImageBitmap) (async () => {
    const i = await createImageBitmap(await (await fetch(url('rooms.webp'))).blob()), n = i.width / 2, c = Object.assign(document.createElement('canvas'), { width: n, height: n }), g = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(n * n * 4);
    for (let k = 0; k < 4; k++) { g.drawImage(i, -(k % 2) * n, -(k >> 1) * n); const s = g.getImageData(0, 0, n, n).data; for (let j = 0; j < s.length; j += 4) d[j + k] = s[j + 1]; await new Promise(r => setTimeout(r)) }   // a breath between the four
    i.close?.(); const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.flipY = false; t.needsUpdate = true; RM.value = t
  })().catch(e => console.warn('rooms', e)) }
/** what each carriage material turns into: 1 papered / carpeted / tiled, 2 cloth. The rest stays what it is under the same sick light */
export const KIND = { wall: 1, floor: 1, ceil: 1, grey: 1, steel: 1, moquette: 2 };
export const ROOM_F = `uniform sampler2D uRm;
  float krlTide(float h, float t){ float d=h-t; return smoothstep(-.005,.006,d)*(.34+.66*exp(-max(d,0.)*30.)); }
  /* light of the two rows of tubes on a face, for surfaces without a baked map */
  float krlTube(vec3 w, vec3 n){ vec2 a=vec2(.57-w.x,2.13-w.y), b=vec2(-.57-w.x,a.y); return .085+.205*(max(dot(n.xy,a),0.)/max(dot(a,a),.05)+max(dot(n.xy,b),0.)/max(dot(b,b),.05)); }
  float krlSocket(vec2 p, out float cut){ p=mat2(.995,.10,-.10,.995)*p; vec2 b=abs(p)-.034; float d=length(max(b,0.))-.007, r=length(p); cut=smoothstep(.0012,-.0012,d); float s=1.-.34*smoothstep(.0205,.0190,r)*(.75+.25*smoothstep(-.02,.02,-p.y)); s+=.16*smoothstep(.0016,0.,abs(r-.0215)); s*=1.-.93*smoothstep(.0032,.0024,min(length(p-vec2(.0095,0.)),length(p+vec2(.0095,0.)))); return s*(1.-.30*smoothstep(-.006,0.,d)); }
  vec3 krlPaper(vec3 w, vec3 n, float E){
    bool sd=abs(n.x)>=abs(n.z); float u=sd?w.z+step(0.,w.x)*3.37:w.x+7.13, v=w.y; vec2 p=vec2(u,v)/.96, gx=dFdx(p), gy=dFdy(p); float s=floor(p.x*2.), f=fract(p.x*2.), hs=fract(sin(s*12.9898+1.7)*43758.5);
    vec2 q=p+vec2(floor(hs*2.)*.5,floor(hs*8.)*.125+(hs-.5)*.02); float A=textureGrad(uRm,q,gx,gy).a, A2=textureGrad(uRm,q+vec2(.0004,.0022),gx,gy).a, big=texture2D(uRm,vec2(u*.17+.1,v*.21),1.5).b, mid=texture2D(uRm,vec2(u*.83,v*.36+.37),1.).b, pl=texture2D(uRm,vec2(s*.377+.13,v*.46)).b;
    float h=big*.70+mid*.30, up=krlTide(h,mix(.40,.84,smoothstep(.05,1.35,v))), dn=krlTide(1.-h,mix(.86,.50,smoothstep(1.15,2.1,v))), low=smoothstep(.62,.0,v+(mid-.5)*.5);
    vec3 c=mix(vec3(.30,.195,.040),vec3(.71,.525,.135),clamp((A-.18)/.52,0.,1.15)); c*=mix(vec3(1.),vec3(.80,.70,.44),big); c*=mix(vec3(1.),vec3(.50,.38,.22),up); c*=mix(vec3(1.),vec3(.55,.42,.24),dn*.95); c*=1.-low*vec3(.42,.48,.56); c*=1.+(A-A2)*1.1;
    /* the joint has let go: bare plaster, the rolled edge of the paper and its shadow */
    float pk=.066*smoothstep(.77,.97,pl)*(.75+.5*mid), dr=f*.48, un=smoothstep(.0012,-.0012,dr-pk)*step(.003,pk), cu=smoothstep(.0,.002,dr-pk)*smoothstep(.015,.011,dr-pk)*step(.003,pk), x=clamp((dr-pk)/.013,0.,1.);
    c=mix(c,vec3(.43,.345,.15)*(.72+.42*mid)*(.86+.2*A)*mix(1.,.40,smoothstep(.022,0.,pk-dr)),un); c=mix(c,mix(c*1.12+.03,vec3(.60,.47,.21),smoothstep(.22,.06,x))*(1.08-.55*x*x),cu); c*=1.-.40*step(.003,pk)*smoothstep(.030,.013,dr-pk)*step(.013,dr-pk);
    if(v<.105&&n.y<.5){ float k=v/.105; c=mix(vec3(.17,.115,.045),vec3(.42,.325,.145),smoothstep(.0,.5,k+(mid-.5)*.5))*(.82+.3*mid); c*=1.+.55*smoothstep(.90,.95,k)-1.1*smoothstep(.965,1.,k); }
    if(sd){ vec2 o=vec2(w.z,v)-(w.x>0.?vec2(-5.31,1.43):vec2(4.27,1.615)); float r=dot(o,o); if(r<.03){ float k, z=krlSocket(o,k); c*=1.-.42*exp(-r*170.)-.25*smoothstep(.05,.035,length(o+vec2(0.,.007))); c=mix(c,vec3(.60,.52,.32)*z*(1.-.35*smoothstep(.45,.75,mid)),k); } }
    return c*E; }
  /* a: how wet */
  vec4 krlCarpet(vec3 w, float E){
    float C=texture2D(uRm,w.xz*vec2(1.,-1.)).r, C2=texture2D(uRm,w.zx*.43+.21).r, big=texture2D(uRm,w.xz*vec2(.31,.17)+.3,1.5).b, mid=texture2D(uRm,w.xz*.87+.41,1.).b, h=big*.72+mid*.28, wt=smoothstep(.70,.79,h), pa=smoothstep(.50,.12,abs(w.x)+(mid-.5)*.22);
    float t=mix(C,.60,.28*pa+.30*wt)*(.72+.46*C2); vec3 c=mix(vec3(.060,.037,.012),vec3(.50,.345,.130),t*t*(1.6-.6*t)); c*=mix(vec3(1.),vec3(.70,.66,.60),pa*(.65+.5*mid)); c*=1.-vec3(.30,.36,.44)*krlTide(h,.60)*.9; c*=1.-wt*vec3(.56,.60,.64); c*=.62+.38*smoothstep(1.42,1.0,abs(w.x)+(mid-.5)*.3); return vec4(c*E,wt); }
  vec3 krlTile(vec3 w, float E, float lit){
    vec2 g=w.xz/vec2(.60,.69)+vec2(.5,-.029), id=floor(g), f=g-id; float hc=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5), hd=fract(hc*57.3); vec2 e2=min(f,1.-f)*vec2(.60,.69); float e=min(e2.x,e2.y);
    float T=texture2D(uRm,w.xz/1.2+floor(hc*4.)*.25).g, big=texture2D(uRm,w.xz*.23+.6,1.5).b, mid=texture2D(uRm,w.xz*.62+hc,3.).b, h=big*.5+mid*.5;
    vec3 c=mix(vec3(.10,.070,.028),vec3(.74,.60,.30),T); float t=mix(.80,.56,step(.72,hd)); c*=mix(vec3(1.),vec3(.46,.30,.13),krlTide(h,t)*.9*smoothstep(0.,.05,h-t+.02)); c*=mix(vec3(1.),vec3(.62,.45,.24),.8*krlTide(h,t+.10)); 
    float sg=smoothstep(.55,1.,hc); c*=1.-sg*.42*smoothstep(.0,.9,f.y)*smoothstep(0.,.25,f.x)*smoothstep(1.,.75,f.x); c*=1.-(.35+.55*sg)*smoothstep(.034,.012,e);
    vec3 bar=vec3(.62,.49,.23)*(.80+.25*mid)*(1.-.55*smoothstep(.0095,.0125,e)); c=mix(c,bar,smoothstep(.0135,.0120,e)); return c*E; }
  /* 0 the carriage, 1 the room. The front creeps out of floor, corners and joints as damp does; x covered, y wet and dark just ahead of it */
  vec2 krlCreep(vec3 w, vec3 n, float a){ if(a>.999) return vec2(1.,0.); vec2 q=abs(n.y)>.6?w.zx+vec2(0.,w.y*.7):vec2(w.z+w.x*.7,w.y); float f=texture2D(uRm,q*vec2(.31,.27)).b*.52+texture2D(uRm,q*vec2(1.3,.9)+.3).b*.20+.28*clamp(w.y/2.2,0.,1.), s=a*1.32-f; return vec2(smoothstep(.10,.125,s),smoothstep(-.09,.09,s)*(.75+.25*smoothstep(.03,.0,abs(s+.04)))); }`;
/** in the main material, after everything else has been done to the light: rm0 is the light before shadows and stains */
export const ROOM_0 = 'vec3 rm0=outgoingLight; ';
export const ROOM = `if(vEv.w>0.){ vec3 w=vKrlW, n=normalize(cross(dFdx(w),dFdy(w))); if(dot(n,vec3(-w.x,1.2-w.y,0.))<0.) n=-n; vec2 k=krlCreep(w,n,vEv.w); const vec3 Y=vec3(.3,.59,.11); float b=w.z-uPass.x, lp=vLit+.62*uPass.y*exp(-b*b*(uPass.y>.6?.10:.9))*smoothstep(2.3,.6,w.y), L=dot(rm0,Y); vec3 c;
    #ifdef KRM
      #ifdef USE_LIGHTMAP
        float E=dot(irradiance,Y)*RECIPROCAL_PI*lp;
      #else
        float E=krlTube(w,n)*lp;
      #endif
    #endif
    #if defined(KRM) && KRM==1
      if(w.y<.03&&abs(n.y)>.5){ vec4 q=krlCarpet(w,E); c=q.rgb;
        #ifdef STANDARD
          c+=min(reflectedLight.indirectSpecular,vec3(1.))*vec3(1.,.88,.60)*lp*q.a*.34;
        #endif
      } else if(w.y>1.97&&abs(n.y)>.45) c=krlTile(w,E,lp); else c=krlPaper(w,n,E);
    #elif defined(KRM)
      float D=texture2D(uRm,vec2(w.z*.7,w.y*.9+w.x*.8)).b, F=texture2D(uRm,vec2(w.z,w.y+w.x)*1.3).r; c=mix(mix(vec3(L),rm0,.10)*vec3(1.10,.92,.40),E*vec3(.235,.182,.058),.60)*(.70+.5*F)*(1.-vec3(.40,.46,.54)*krlTide(D,.62));
    #else
      c=mix(vec3(L),rm0,.07)*vec3(1.08,.92,.38);
    #endif
    c*=vec3(1.12,.955,.50)*1.12; float sh=clamp(dot(outgoingLight,Y)/max(L,1e-5),0.,1.); outgoingLight=mix(outgoingLight*mix(vec3(1.),vec3(.42,.30,.16),k.y),c*sh,k.x); }`;
/** the panes, papered over from behind: set back in their frames */
export const ROOM_P = `if(vEv.w>0.){ float lb=vKrlW.z-uPass.x, lp=vLit+.62*uPass.y*exp(-lb*lb*(uPass.y>.6?.10:.9))*smoothstep(2.3,.6,vKrlW.y); vec3 w=vKrlW, n=abs(w.z)>9.6?vec3(0.,0.,-sign(w.z)):vec3(-sign(w.x),0.,0.); vec2 k=krlCreep(w,n,vEv.w); float a=abs(w.z), e=1.; if(a<9.4){ vec2 r=a<1.2?vec2(0.,.99):a<2.4?vec2(2.085,.155):a<3.2?vec2(2.735,.155):a<6.?vec2(4.82,.99):a<7.2?vec2(6.905,.155):a<8.?vec2(7.555,.155):vec2(8.76,.46); float o=r.y<.2?0.:1.; vec2 y=o>0.?vec2(.95,1.76):vec2(.86,1.68); e=(.42+.58*smoothstep(-.005,.045,r.y-abs(a-r.x)))*(.50+.50*smoothstep(.0,.03,w.y-y.x))*(.34+.66*smoothstep(.0,.11,y.y-w.y)); }
    vec3 c=krlPaper(w,n,krlTube(w,n)*lp*e)*vec3(1.12,.955,.50)*1.12; gl_FragColor=mix(vec4(gl_FragColor.rgb*(1.-.6*k.y),max(gl_FragColor.a,k.y*.55)),vec4(c,1.),k.x); }`;
/** hoops, tubes and screens only take the colour of the air */
export const ROOM_T = 'outgoingLight*=mix(vec3(1.),vec3(1.12,.90,.30),vEv.w);';
