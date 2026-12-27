// The Blender bake has six segments per 460 mm seat. Use those vertices
// for uneven compression, preserving the piping, the ends and the baked UVs.
// Evaluate by position so duplicates at UV seams move together.
export function settleUpholstery(geometry) {
  const p=geometry.attributes.position
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i), a=Math.abs(x)
    const mid=Math.abs(z)>7.9 ? 8.76 : Math.abs(z)>2.4 ? 4.82 : 0
    const seat=(Math.abs(z)-mid)/.46, index=Math.round(seat)
    const load=.61+.39*Math.sin((mid+index)*8.34+Math.sign(x)*4.8+Math.sign(z)*6.75)
    const hollow=load*Math.cos(Math.PI*(seat-index))**2
    if(y>.375 && y<.45 && a<1.21) {
      const cushion=Math.max(0,1-((a-.94)/.29)**2)
      p.setY(i,y-.0023*hollow*cushion)
    } else if(y>.46 && y<.85 && a>1.21) {
      p.setX(i,x+.0012*Math.sign(x)*hollow*(1-((y-.65)/.21)**2))
    }
  }
}

// Two 1K non-colour material maps, shared by all the cars. XY is tangent
// slope, B is local wear, A is relief. See tools/blender/bake_saloon.py.
// Keep UVs continuous across the triangles and let hardware mips filter
// them. Only the faces within reach need the second height lookup.
const mapped = {
  floor: ['vKrlW.xz', 'vec3(s.x,0.,s.y)', 'xz','y', .0014],
  steel: ['vec2(pressZ,vKrlW.y)', 'vec3(0.,s.y,s.x)', 'zy','x', .00048],
  wall: ['vec2(vKrlW.z+vKrlW.x,vKrlW.y)', 'vec3(0.,s.y,s.x)', 'zy','x', .00062],
  board: ['vKrlW.xy', 'vec3(s.x,s.y,0.)', 'xy','z', .00068],
  ceil: ['vKrlW.xz', 'vec3(s.x,0.,s.y)', 'xz','y', .00036]
}
const fingerprints = `
  // A few partial fingertip swipes, 13–19 mm across. Density falls off
  // before a ridge can alias. Keep residue at the recess, off the windows.
  float edge=mod(surface.x,4.82)-2.41;
  float bay=floor(surface.x/4.82)+step(0.,edge)*3.2+sign(vKrlW.x)*.74;
  vec2 finger=vec2(abs(edge)-.106,surface.y-1.025);
  float turn=sin(13.63*bay);
  finger.x+=.011*turn+.27*finger.y;
  finger.y-=.036*sin(4.8*bay);
  float id=clamp(floor(finger.x/.017+.5),-1.,2.);
  finger-=vec2(.017*id,.010*sin(2.3*id+turn));
  float oval=length(finger*vec2(1.,.49));
  float ridge=1.-smoothstep(.00013,.00052,fwidth(oval));
  float mask=(1.-smoothstep(.003,.009,oval))*(.47+.27*turn+.20*sin(oval*10700.)*ridge);
  roughnessFactor+=mask*.21;
  diffuseColor.rgb*=1.-.155*mask;
  #ifndef KRL_COMPACT
    // A bag buckle grazed the lower panel. Integrate the narrow streak
    // over the pixel footprint so a moving camera cannot make it sparkle.
    float along=abs(edge)-(.32+.16*turn);
    float height=surface.y-(.58+.13*sin(5.3*bay))+along*(.22*turn+.07*along);
    float footprint=max(.00055,fwidth(height));
    float nick=1.-smoothstep(.0,footprint,abs(height));
    nick*=(1.-smoothstep(.026,.106+.046*turn,abs(along)))*.00055/footprint;
    nick*=smoothstep(.12,.56,wear)*smoothstep(-.62,.45,turn);
    roughnessFactor+=.19*nick;
    diffuseColor.rgb*=1.-.27*nick;
  #endif`
const treatment = {
  floor: `
    // Polished shoe tracks give way to dull grit beneath the seats.
    float edge=abs(surface.x), entrance=1.-smoothstep(.48,.82,abs(mod(surface.y,4.82)-2.41));
    float polish=(1.-smoothstep(.06,.58,abs(edge-.245)))*(.69+.31*zone);
    float path=max(polish,entrance*.7);
    float gutter=smoothstep(.55,.86,edge)*(1.-entrance);
    float soil=gutter*smoothstep(.22,.78,wear+.19*zone);
    roughnessFactor=clamp(roughnessFactor+.12*(wear-.5)+.095*gutter-.048*path,.21,.83);
    diffuseColor.rgb*=(1.+.24*(wear-.5)+.15*(zone-.5))*(1.-vec3(.20,.24,.28)*soil);`,
  steel: `
    float hem=min(abs(abs(mod(surface.x,4.82)-2.41)-.64),abs(surface.y-.053));
    float scale=1.-smoothstep(.006,.065,hem);
    float stain=scale*smoothstep(.61,.86,wear+.13*(zone-.5));
    diffuseColor.rgb*=mix(vec3(1.),vec3(.66,.43,.25),stain)*(.92+.13*zone);
    roughnessFactor=clamp(roughnessFactor+.23*(wear-.5)+.16*stain,.23,.77);
    ${fingerprints}`,
  wall: `
    float trim=min(abs(abs(mod(surface.x,4.82)-2.41)-.754),abs(surface.y-.895));
    float contact=1.-smoothstep(.002,.036,trim);
    float chip=contact*smoothstep(.66,.85,wear+.08*zone);
    diffuseColor.rgb*=mix(vec3(.986+.038*zone),vec3(.39,.33,.26),chip);
    roughnessFactor+=.135*(wear-.5)+.09*contact;`,
  board: `
    float trim=min(abs(surface.y-.303),abs(surface.y-.676));
    float chip=(1.-smoothstep(.004,.044,trim))*smoothstep(.66,.88,wear+.094*zone);
    diffuseColor.rgb*=mix(vec3(.89+.16*zone),vec3(.47,.32,.22),chip);
    roughnessFactor+=.14*(wear-.5)+.045;`,
  ceil: `
    float vent=1.-smoothstep(.07,.205,abs(surface.x));
    diffuseColor.rgb*=1.-vec3(.14,.145,.19)*vent*zone;
    roughnessFactor+=.095*(wear-.5);`
}
export function applySaloonSurface(shader,key,map) {
  const config=mapped[key]
  if(!config || !map)return
  const [plane,slope,axes,side,range]=config
  const floor=key==='floor'
  const steel=key==='steel'
  shader.uniforms.uFinish={value:map}
  shader.fragmentShader='uniform sampler2D uFinish;\n'+shader.fragmentShader
    .replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      vec2 surface=${plane};
      vec2 finishUV=surface*${floor?'.5025':'.50'}+vec2(.083,.213)*vCarOffset;
      ${steel||key==='wall'?'finishUV+=sign(vKrlW.x)*vec2(.118,.211);':''}
      vec4 patina=texture2D(uFinish,finishUV);
      #ifndef KRL_COMPACT
        vec3 incident=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
        vec2 stepUV=incident.${axes}*(${range}*.5)/max(.23,abs(incident.${side}));
        float nearFade=1.-smoothstep(2.,4.5,vViewPosition.z);
        // One parallax step in metres, no silhouette tessellation.
        vec2 gradX=dFdx(finishUV),gradY=dFdy(finishUV);
        if(nearFade>0.) patina=textureGrad(uFinish,finishUV+stepUV*((patina.a-.5)*nearFade),gradX,gradY);
      #endif
      float zone=texture2D(uNk,surface*vec2(.034,.021)+vec2(.24,.31)*vCarOffset).b;
      float wear=patina.b;
      {
        ${treatment[key]}
      }
    `)
    .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      {
        vec2 s=(patina.rg-.5)*${floor?'.51':steel?'.29':'.18'};
        vec3 change=mat3(viewMatrix)*${slope};
        normal=normalize(normal+change-normal*dot(normal,change));
      }
    `)
}
