import { BufferAttribute } from 'three';

// Small structural details for the 20 m sections in tools/blender/stations.py.
// Use the existing fittings atlas and batch so these also appear in reflections.
export function platformArchitecture(i, geo, small) {
  const P = [], U = [], C = [], I = [], base = geo.attributes.position.count;
  const seam = [.018,.023,.027], iron = [.064,.077,.082], zinc = [.15,.17,.18], silver = [.32,.34,.34];
  for (const side of [1, -1]) {
    // Frame coordinates in metres from the platform edge, along the track, then up.
    const edge = side > 0 ? 1.62 : -5.62;
    let unique = false, extension = false;
    function panel(a,b,c,d, color, gain = 1) {
      const n = base + P.length/3;
      for (const [depth, along, h] of [a,b,c,d]) {
        P.push(edge + side*depth, h, -along);
        const hall=i===0 || (i===2 && side>0);
        U.push((unique ? -510 : 510)/1024, extension ? 2.026 : hall ? -.026 : .026);
        C.push(color[0]*gain, color[1]*gain, color[2]*gain);
      }
      I.push(n,n+1,n+2, n,n+2,n+3);
    }
    function face(x, a,b, low,high, color) {
      panel([x,a,low],[x,b,low],[x,b,high],[x,a,high],color);
    }
    // Rectangular sections with a highlighted flange and a dark underside.
    function section(x, back, a,b, low,high, color) {
      face(x,a,b,low,high,color);
      for (const z of [a,b]) panel([x,z,low],[back,z,low],[back,z,high],[x,z,high],color,.59);
      for (const h of [low,high]) panel([x,a,h],[x,b,h],[back,b,h],[back,a,h],color,h === low ? .27 : 1.45);
    }
    // Powder-coated handrails with a second, lower stainless grip.
    function balustrade(x,a,b,base,rise) {
      const cream=[.56,.461,.297];
      for(const [y,t,c] of [[.08,.032,cream],[.85,.021,zinc],[.962,.067,cream],[1.029,.009,[.77,.672,.502]]]){
        panel([x,a,base+y],[x,b,base+rise+y],[x,b,base+rise+y+t],[x,a,base+y+t],c);
      }
      const n=Math.ceil(Math.abs(b-a)/(small?.215:.135));
      for(let j=0;j<=n;j++){
        const z=a+(b-a)*j/n,y=base+rise*j/n,th=j%8?.011:.023;
        face(x,z-th,z+th,y,y+.987,cream);
        if(!small)face(x-.003,z-th,z-th+.006,y,y+.987,zinc);
      }
    }
    if(i===0){
      // The open fencing and freestanding pole lights start at the end of the hall.
      extension=true;
      const back=6.12, mesh=[.104,.127,.138];
      for(let t=0;t<20;t+=2){
        section(back-.04,back+.037,t,t+.066,-.03,2.08,zinc);
        section(back-.087,back+.08,t-.05,t+.113,-.03,.092,iron);
      }
      for(const h of [.12,1.06,2.01])section(back-.037,back+.017,0,20,h,h+.044,zinc);
      for(let j=0;j<(small?100:160);j++){
        const t=(j+.5)*(small?.2:.125);
        face(back,t,t+.011,.16,2.03,mesh);
      }
      for(let j=1;j<11;j++) face(back-.009,0,20,.124+.16*j,.134+.16*j,mesh);
      for(const t of [4,14]){
          section(5.69,5.84,t-.09,t+.09,-.03,.19,zinc);
          section(5.735,5.816,t-.036,t+.036,.19,3.44,silver);
          section(5.31,5.77,t-.041,t+.041,3.39,3.44,zinc);
          section(5.305,5.46,t-.48,t+.48,3.33,3.4,iron);
          section(5.312,5.45,t-.45,t+.45,3.31,3.335,[3.1,3.64,3.83]);
      }
      extension=false;
    }
    if (i === 0) {
      // Palmerah. Riveted stainless jackets, tiled plinths and the
      // suspended underside of the blue cross-beams below the hall.
      for (const z of [2.5,7.5,12.5,17.5]) {
        for(const t of [-.41,.41]) section(2.126,2.161,z+t-.014,z+t+.014,1.1,4.27,silver);
        for (const y of [1.13,2.68,4.12]) section(2.119,2.974,z-.419,z+.419,y,y+.014,iron);
        for (const t of [-.411,.411]) for (const y of [1.13,2.68,4.12])
          panel([2.135,z+t,y],[2.965,z+t,y],[2.965,z+t,y+.013],[2.135,z+t,y+.013],iron);
        section(2.079,3.021,z-.471,z+.471,.006,.084,zinc);
        section(2.03,3.07,z-.52,z+.52,4.225,4.269,iron);
      }
      // White sill, mullion reveals and transoms under the cladding.
      for(let bay=0;bay<20;bay+=5) {
        section(6.07,6.18,bay+.78,bay+4.22,2.55,2.59,silver);
        for (const t of [bay+.795,bay+4.153]) section(6.073,6.165,t,t+.058,.75,2.56,silver);
        for(let k=0;k<5;k++) {
          const z=bay+.839+k*.67;
          face(6.145,z,z+.011,.8,2.53,[.36,.37,.372]);
          face(6.156,z,z+.626,1.62,1.636,seam);
          if(!small)face(6.158,z+.014,z+.629,2.497,2.51,iron);
        }
      }
      // Only the central span carries an escalator. Its lower return starts
      // between the two bench bays and its head is concealed by the deck.
      unique=true;
      const a=6.67, b=13.39, low=-.018, top=4.16;
      const stair=(x0,x1,y0,y1,c)=>{
        panel([x0,a,y0],[x1,a,y0],[x1,b,y1],[x0,b,y1],c);
      };
      // Tactile paving turns toward the landing between the columns.
      const pave=(d,e,t,u,h,c)=>panel([d,t,h],[e,t,h],[e,u,h],[d,u,h],c);
      pave(.99,4.71,4.06,4.4,-.019,[.53,.325,.021]);
      pave(4.37,4.71,4.4,a,-.019,[.53,.325,.021]);
      for(let j=0;j<4;j++){
        const v=.04+j*.079;
        pave(1.03,4.34,4.06+v,4.08+v,-.016,[.67,.419,.033]);
        pave(4.37+v,4.385+v,4.4,6.24,-.016,[.67,.419,.033]);
      }
      pave(3.74,5.31,6.24,6.6,-.015,[-1,-1,-1]);
      stair(3.64,5.42,low-.31,top-.31,iron);
      const steps=24;
      for(let j=0;j<steps;j++){
        const z=a+(b-a)*j/steps,z1=z+(b-a)/steps,h=low+(top-low)*(j+1)/steps;
        panel([3.79,z,h],[5.27,z,h],[5.27,z1,h],[3.79,z1,h],zinc);
        panel([3.79,z,h],[5.27,z,h],[5.27,z,h-.175],[3.79,z,h-.175],iron);
        if(!small) panel([3.79,z,h+.003],[5.27,z,h+.003],[5.27,z+.019,h+.003],[3.79,z+.019,h+.003],[.49,.32,.04]);
      }
      for(const x of [3.68,5.35]){
        const rail=(l,h,c,off=0)=>panel([x+off,a,low+l],[x+off,b,top+l],[x+off,b,top+h],[x+off,a,low+h],c);
        if(side>0){
          rail(-.37,.22,[.42,.412,.387]);
          rail(.21,.22,[.55,.546,.527]);
          stair(x-.11,x+.11,low+.22,top+.22,silver);
          balustrade(x,a,b,low+.22,top-low);
          continue;
        }
        rail(-.37,.29,zinc);
        rail(.29,.334,silver);
        rail(.334,1.04,[.085,.15,.164]);
        rail(1.04,1.09,seam);
        rail(.74,.86,[.21,.31,.317],-.002);
        stair(x-.06,x+.06,low+1.09,top+1.09,iron);
        for(let j=0;j<7;j++){
          const z=a+(b-a)*j/7,h=low+(top-low)*j/7;
          face(x-.005,z,z+.015,h-.31,h+1.06,silver);
        }
        section(x-.07,x+.07,a-.38,a+.04,low,.88,zinc);
        section(x-.079,x+.079,a-.39,a,.88,.956,iron);
        face(x-.08,a-.34,a-.26,.68,.728,[.03,.87,.19]);
      }
      if(side>0){
        // Recessed ATM row beneath the low eave beyond the stair landing.
        section(4.42,6.12,15.96,19.94,2.6,2.72,[.38,.37,.32]);
        section(4.63,4.78,16.31,19.66,2.544,2.6,[1.28,1.17,.86]);
        face(5.961,16.04,19.91,0,2.6,[.246,.224,.18]);
        for(const t of [16.08,19.79]){
          panel([4.52,t,2.6],[5.83,t,1.92],[5.83,t,2.05],[4.7,t,2.6],zinc);
          section(5.79,6.,t,t+.095,-.03,2.68,zinc);
        }
        balustrade(3.95,16.02,19.91,-.03,0);
      }
      unique=false;
      // The deep blue cross beams carry conduits on suspended steel saddles.
      // Keep them behind the pendant lamps.
      section(3.36,3.62,0,20,3.72,3.78,iron);
      face(3.353,0,20,3.77,3.79,zinc);
      for (let z=1.25;z<20;z+=2.5) {
        section(3.29,3.69,z-.032,z+.032,3.679,3.721,zinc);
        for (const d of [3.315,3.65]) face(d,z-.012,z+.012,3.72,3.91,iron);
        if (!small && side>0) {
          for (const d of [1.90,5.20]) {
            section(d-.088,d+.088,z-.027,z+.027, d<2 ? 3.745 : 3.617,3.9,zinc);
          }
        }
      }
    }
    if (i === 1) {
      // Kebayoran. Narrow, tapered webs inside the white cantilever frames.
      for (const z of [2,6,10,14,18]) {
        section(3.952,4.248,z-.15,z+.15,.03,.09,iron);
        // Downpipes follow each curved roof support into the base drain.
        section(3.972,4.046,z+.087,z+.161,.103,2.91,silver);
        section(3.795,4.03,z+.089,z+.16,.075,.154,silver);
        for (const h of [.245,1.04,2.54]) section(3.965,4.058,z+.073,z+.172,h,h+.019,iron);
        for (const e of [-1,1]) {
          const t = z+e*.086;
          const curve=r=>[4.1-1.47*r*r,t,1.87+2.48*r-1.17*r*r];
          for(let j=0;j<9;j++){
            const c=curve(j/9),d=curve((j+1)/9);
            panel(c,d,[d[0],t,3.16+.17*(3.6-d[0])],[c[0],t,3.16+.17*(3.6-c[0])],[.324,.322,.306]);
          }
          panel([4.19,t,2.18],[4.19,t,2.38],[4.87,t,2.62],[4.52,t,2.43],silver);
          face(3.993, t-.012,t+.012,.092,2.014,zinc);
        }
      }
      unique=true;
      // One central cross-deck with cream rails on the exposed flights.
      if (side>0) {
        section(-7.71,.13,0,20,4.59,4.79,[.136,.127,.109]);
        for(const z of [1.35,4.95,8.55,12.15,15.75,19.35]){
          section(-7.65,.1,z,z+.167,4.337,4.59,[.194,.191,.172]);
          for (const x of [-4.9,-2.31]){
            section(x,x+.025,z+.02,z+.047,4.03,4.36,seam);
            section(x-.103,x+.128,z-.097,z+.15,3.961,4.045,iron);
            section(x-.094,x+.118,z-.084,z+.137,3.941,3.961,[1.77,1.69,1.36]);
          }
        }
        for(const x of [5.68,8.02]) {
          balustrade(x,15.9,11.34,.093,2.72);
          panel([x,15.9,-.03],[x,11.34,2.69],[x,11.34,2.84],[x,15.9,.12],[.415,.411,.384]);
        }
        for(let j=0;j<16;j++){
          const z=15.9-j*.285,y=-.03+.17*(j+1);
          panel([5.7,z+.006,y],[8,z+.006,y],[8,z+.006,y-.03],[5.7,z+.006,y-.03],iron);
        }
      }
      // Raking safety rails on the flight behind the green paling.
      if (side > 0) {
        for (const x of [6.92,9.08]) {
          for (const h of [.09,.41,.72]) {
            if (x===6.92 && h===.72) continue;
            panel([x,3.1,h],[x,7.9,h+2.72],[x,7.9,h+2.76],[x,3.1,h+.04],silver);
          }
          balustrade(x-.027,3.1,7.9,-.24,2.72);
          if (x===9.08) for (let j=0; j<=16; j+=2) {
            const z = 3.1+j*.3, y = j*.17-.33;
            face(x,z-.02,z+.02,y,y+1.08,zinc);
          }
        }
        section(6.90,9.10,7.82,9.5,2.16,2.39,zinc);
        section(6.90,7.08,9.28,9.46,-.33,2.16,iron);
        if (!small) for (let j=0; j<16; j++) {
          const z = 3+j*.3, y = -.33+.17*(j+1);
          panel([6.90,z-.006,y],[9.1,z-.006,y],[9.1,z-.006,y-.034],[6.90,z-.006,y-.034],iron);
        }
      }
      unique=false;
    }
    if (i === 2) {
      // The two low awnings carry open diagonal trusses, sign frames
      // and a striped impact guard between the circular stanchions.
      extension=side>0;
      if(side>0) {
        face(5.98,0,20,-.03,2.33,[.174,.168,.157]);
        section(5.94,6.02,0,20,-.03,.396,[.099,.101,.094]);
        for(let a=0;a<20;a+=4)section(5.9,6.,a,a+.125,-.03,2.365,zinc);
      }
      extension=false;
      for(const y of [2.21,2.914]) section(2.313,2.387,0,20,y,y+.062,zinc);
      for(let j=0;j<20;j++){
        const h=j%2?2.231:2.919,y=j%2?2.919:2.231;
        face(2.331,j,j+.034,h,h+.067,zinc);
        panel([2.34,j,h],[2.34,j+1,y],[2.34,j+1,y+.06],[2.34,j,h+.06],zinc);
      }
      for(const z of [2.5,12.5]){
        section(2.182,2.276,z+.11,z+4.89,2.183,2.26,seam);
        for(let k=0;k<32;k++){
          const t=z+.12+k*.148;
          panel([2.179,t,2.183],[2.179,t+.074,2.183],[2.179,t+.12,2.26],[2.179,t+.046,2.26],[.51,.313,.025]);
        }
      }
    }
    if (i === 2 && side > 0) {
      // Deep cream surround to the ticket hall and visible gate readers.
      for (const a of [3.036,5.92]) section(5.87,6.13,a,a+.067,-.029,2.28,silver);
      section(5.84,6.13,3.03,5.977,2.217,2.302,zinc);
      section(6.44,6.56,3.31,5.62,2.412,2.47,[1.27,1.44,1.55]);
      // Pondok Ranji. Recesses, aluminium frames and reflected strips of light
      // in the black panes of the service rooms along the platform.
      for (const [a,b] of [[0,1.15],[2.17,8.17],[10.63,16.25],[17.27,20]])
        if(a!==2.17)section(5.926,5.95,a,b,-.03,.10,iron);
      for (const z of [1.2,16.3]) {
        for (const t of [z-.028,z+.948]) section(5.891,5.95,t-.028,t+.028,-.03,2.10,iron);
        section(5.889,5.95,z-.056,z+.976,2.09,2.15,iron);
        face(5.913,z,z+.92,-.027,.14,zinc);
      }
      if (side>0) {
        // The two sliding leaves of the lift, its call button and the short
        // tactile approach all belong to one entrance, not every service bay.
        unique = true;
        section(5.866,5.944,1.035,2.285,-.029,2.194,seam);
        for (const a of [1.115,1.667]) {
          face(5.857,a,a+.54,-.021,2.095,zinc);
          face(5.853,a+.011,a+.038,-.021,2.095,silver);
          face(5.853,a+.49,a+.535,-.021,2.095,[.117,.13,.14]);
        }
        for (const a of [1.03,2.21]) section(5.804,5.92,a,a+.08,-.029,2.156,silver);
        section(5.802,5.93,1.03,2.29,2.133,2.194,zinc);
        section(5.75,5.9,1.03,2.29,-.029,-.011,zinc);
        section(5.882,5.95,2.368,2.495,.90,1.182,iron);
        face(5.875,2.406,2.452,1.071,1.117,[.88,.35,.064]);
        panel([.77,1.48,-.016],[5.56,1.48,-.016],[5.56,1.84,-.016],[.77,1.84,-.016],[-1,-1,-1]);
        unique = false;
      }
      for(const t of [3.18,4.10,5.04,5.76]){
        face(6.074,t+.02,t+.15,.68,.75,[.09,.9,.43]);
        face(6.068,t+.02,t+.15,.32,.51,seam);
      }
      for (const t of [8.2,9.4,10.6]) face(5.893,t-.024,t-.012,0,2.22,zinc);
      for (const h of [0,.76,1.85,2.135]) section(5.898,5.92,8.17,10.63,h,h+.043,iron);
      for (const t of [8.35,9.75]) {
        face(5.915,t,t+.61,1.973,1.992,[.115,.169,.172]);
        face(5.915,t,t+.61,2.006,2.015,[.052,.088,.089]);
      }
      if (!small) for (let j=-6;j<=6;j++) {
        const h = j*.032, r = Math.sqrt(.22*.22-h*h);
        face(5.592,18.2-r,18.2+r,2.445+h,2.455+h,zinc);
      }
    }
    if (i === 3) {
      // Jurangmangu. Steel struts and junction boxes on concrete pedestals.
      section(5.36,5.44,0,20,2.988,3.095,[.018,.047,.12]);
      if (side<0) {
        // Recessed roller shutters on the opposing platform. Separate the
        // slats from the side channels and the bottom locking rails.
        for (const z of [.6,3.3,12,14.7]) {
          for (const a of [z-.055,z+2.39]) section(5.464,5.62,a,a+.065,-.03,2.15,iron);
          section(5.43,5.62,z-.055,z+2.455,2.125,2.258,zinc);
          face(5.53,z,z+2.4,-.028,.065,iron);
          if (!small) section(5.49,5.55,z+1.135,z+1.265,.05,.126,zinc);
        }
      }
      for (const z of [1.8,6.8,11.8,16.8]) {
        section(3.137,3.463,z-.163,z+.163,.89,.923,iron);
        section(3.195,3.405,z-.105,z+.105,1.595,1.682,zinc);
        section(3.128,3.44,z+.09,z+.27,2.41,2.446,zinc);
        face(3.132,z+.117,z+.247,1.977,2.354,iron);
        face(3.127,z+.126,z+.238,1.992,2.339,zinc);
        if (!small) {
          section(3.252,3.281,z+.096,z+.127,.91,1.94,iron);
          for (const a of [-.119,.119]) section(3.166,3.206,z+a-.021,z+a+.021,.923,.96,zinc);
        }
      }
    }
    if (i === 4 && side > 0) {
      // Sudimara. Old red oxide brackets with dark webs at the knee joints.
      const oxide = [.17,.045,.018];
      for (const z of [2,6,10,14,18]) {
        section(2.77,3.03,z-.13,z+.13,.32,.365,iron);
        section(2.792,3.008,z-.111,z+.111,2.185,2.35,oxide);
        for (const e of [-1,1]) {
          const t = z+e*.054;
          for (const d of [-1,1]) {
            const x = 2.9+d*.09;
            panel([x,t,2.27],[x+d*.34,t,2.475],[x+d*.34,t,2.58],[x,t,2.49],oxide);
          }
          if (!small) face(2.784,t-.019,t+.019,2.24,2.281,zinc);
        }
      }
      {
        const teal = [.056,.175,.177];
        for (let z=0;z<20;z+=2.5) {
          section(5.38,5.516,z-.058,z+.058,-.03,.111,iron);
          section(5.398,5.51,z-.05,z+.05,2.065,2.106,teal);
          if (!small) for (const h of [.32,1.64]) face(5.405,z-.077,z+.077,h,h+.046,zinc);
        }
        // Sparse dry leaves on the existing twigs, with a rolled lip on each
        // of the tapered pots. Vary the foliage without a per-frame update.
        for (const z of [4.1,12.2,16.1]) {
          for (let k=0;k<9;k++) {
            const a=k*Math.PI/9, b=a+Math.PI/9;
            const rim = (t,h) => [4.75-.277*Math.sin(t),z+.277*Math.cos(t),h];
            panel(rim(a,.542),rim(b,.542),rim(b,.59),rim(a,.59),zinc,.52+.38*Math.cos(a));
          }
          for (let k=0;k<(small ? 9 : 21);k++) {
            const a=z+k*2.4, r=.11+.19*Math.abs(Math.sin(a*1.75));
            const point=(v,h,w=0) => [4.75+v*r*Math.cos(a)+w*Math.sin(a),z+v*r*Math.sin(a)-w*Math.cos(a),h];
            const h=.79+r*1.67;
            panel(point(.32,.701),point(.87,h-.085,.03),point(1.3,h),point(.87,h-.085,-.03),
              k%3 ? [.133,.067,.026] : [.096,.107,.036],.6+.36*Math.cos(a));
          }
        }
        // One leaning palm outside the station, visible above the lower
        // planting through the mesh. Split each frond over a curved midrib.
        unique = true;
        const bark = [.043,.033,.022];
        panel([7.21,13.51,-.56],[7.31,13.75,-.56],[7.49,14.25,3.1],[7.39,14.11,3.1],bark);
        panel([7.31,13.75,-.56],[7.42,13.56,-.56],[7.54,14.14,3.1],[7.49,14.25,3.1],bark,.54);
        for (let k=0;k<11;k++) {
          const a=k*2.4, length=1.69+.37*Math.cos(k*1.7);
          const tip=(t,w=0) => [
            7.45+length*t*Math.cos(a)+w*Math.sin(a),
            14.18+length*t*Math.sin(a)-w*Math.cos(a),
            3.05+t*(1.28+.64*Math.sin(k*4))-1.96*t*t-Math.abs(w)*.45
          ];
          const n=small ? 4 : 7;
          for (let j=0;j<n;j++) {
            const t=j/n,b=(j+1)/n,w=.18*Math.sin((t+b)*1.57);
            panel(tip(t,-.026),tip(t,.026),tip(b,.023),tip(b,-.023),[.032,.049,.02]);
            for (const d of [-1,1]) panel(tip(t),tip(b),tip(b+.054,d*w*.42),tip(t+.078,d*w),
              [.031,.067,.023],.6+.24*d+.11*Math.cos(k+j));
          }
        }
      }
    }
    if(side<0 && (i===1 || i===4)){
      // Outer edge of the island, its canopy gutter and catenary over line 3.
      section(6.435,6.50,0,20,3.55,3.644,zinc);
      for(const t of [4.5,14.5]){
        section(5.9,6.49,t-.059,t+.059,3.45,3.535,iron);
        if(!small){
          section(6.48,6.53,t-.061,t+.061,-.16,-.13,zinc);
          for(const x of [7.61,8.73]) section(x-.041,x+.041,t,t+.16,-1.131,-1.113,silver);
        }
      }
      if(i===4)for(const t of [2,6,10,14,18]){
        section(3.028,3.372,t-.17,t+.17,.16,.21,zinc);
        face(3.048,t-.137,t+.137,1.2,2.23,[.019,.042,.12]);
        section(2.96,3.44,t-.188,t+.188,2.14,2.235,silver);
      }
    }
    // The road over Jurangmangu and Kebayoran's footbridge cross both tracks
    // just once. A negative U marks only the central instance for station.js.
    if (side > 0 && (i === 1 || i === 3)) {
      unique = true;
      const road = i === 3, a = road ? 6.5 : 7.8, b = road ? 17 : 12.4;
      const left = road ? -16.5 : -20.1, right = 9.26, deck = road ? 6.24 : 5.68;
      const concrete = road ? [.11,.103,.093] : [.24,.25,.235];
      section(left,right,a,b,deck-.34,deck,concrete);
      for (let t=a+.35;t<b;t+=road ? 2 : 1.3)
        section(left,right,t,t+.29,deck-1.02,deck-.34,iron);
      for (const x of [left+2.23,right-2.23]) {
        const d = x<0 ? -1 : 1;
        section(x-.32,x+.32,b-1.68,b-.88,-.33,deck-1.02,concrete);
        face(x+.32,b-1.68,b-.88,-.33,deck-1.02,concrete);
        section(x-.63,x+.63,a+.15,b-.15,deck-1.39,deck-1.02,iron);
        face(x+.63,a+.15,b-.15,deck-1.39,deck-1.02,iron);
        if (road || d<0) {
          section(x-.32,x+.32,a+.88,a+1.68,-.33,deck-1.02,concrete);
          face(x+.32,a+.88,a+1.68,-.33,deck-1.02,concrete);
        }
      }
      if(!road){
        for(const t of [a,b]){
          const frame=(x,y)=>[x,t,y];
          const arch=x=>deck+2.5+3.2*Math.sqrt(Math.max(0,1-((x+2)/10.7)**2));
          for(let j=0;j<26;j++){
            const x=-12.7+21.4*j/26, next=-12.7+21.4*(j+1)/26;
            const h=arch(x),hn=arch(next);
            panel(frame(x,h),frame(next,hn),frame(next,hn+.16),frame(x,h+.16),silver);
            panel(frame(x,h),frame(next,hn),frame(next,deck+1.18),frame(x,deck+1.18),[.028,.054,.067]);
            panel(frame(x,deck+.88),frame(x+.05,deck+.88),frame(x+.05,h),frame(x,h),zinc);
          }
        }
      }
      const guard = deck + (road ? 1.53 : 1.12);
      for (const t of [a,b]) {
        function rail(x0,x1,lo,hi,color) {
          panel([x0,t,lo],[x1,t,lo],[x1,t,hi],[x0,t,hi],color);
        }
        rail(left,right,deck,deck+.19,concrete);
        rail(left,right,guard-.055,guard,road ? iron : silver);
        rail(left,right,deck+.28,deck+.312,zinc);
        for (let x=left; x<right-.06; x+=road ? 2.14 : small ? .48 : .24) {
          rail(x,x+.045,deck+.19,guard-.055,road ? iron : silver);
          if (road && !small && x+2.14<=right)
            panel([x,t,deck+.31],[x+2.14,t,guard-.08],[x+2.14,t,guard-.05],[x,t,deck+.34],iron);
        }
      }
    }
  }
  for (const [name,more] of [['position',P],['uv',U],['kind',C]]) {
    const {array,itemSize} = geo.getAttribute(name);
    const data = new Float32Array(array.length + more.length);
    data.set(array); data.set(more,array.length);
    geo.setAttribute(name,new BufferAttribute(data,itemSize));
  }
  geo.setIndex([...geo.index.array,...I]);
}
