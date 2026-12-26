import * as T from 'three'

// Local coordinates in mm across the display, along the display, and out of
// the glass. The last point on each chain is the pad, beyond the last joint.
// Fingers wrap UNDER the handset. Only the thumb crosses the lit side.
const twoHands = {
  thumb: [[57,-66,-21],[48,-42,9],[33,-29,17],[18,-17,14]],
  index: [[56,  0,-15],[31, 21,-15],[17, 24,-14],[ 5,24,-14]],
  middle:[[53,-14,-22],[30,  1,-15],[16,  4,-14],[ 4, 4,-14]],
  ring:  [[49,-29,-26],[29,-19,-15],[16,-16,-14],[ 5,-16,-14]],
  pinky: [[43,-44,-30],[29,-39,-19],[17,-36,-15],[ 7,-35,-13]]
}
const oneHand = {
  thumb: [[50,-58,-16],[44,-32,10],[26,-19,17],[11,-11,14]],
  index: [[39,  3,-18],[12,23,-15],[-10,27,-14],[-27,24,-14]],
  middle:[[33,-10,-24],[ 4, 4,-15],[-18, 6,-14],[-32, 4,-14]],
  ring:  [[26,-24,-28],[-1,-15,-16],[-20,-14,-14],[-32,-15,-13]],
  pinky: [[17,-40,-28],[-4,-36,-19],[-17,-35,-15],[-29,-35,-14]]
}
const vec=(...v)=>new T.Vector3(...v)
export function fitGrip(body,m,J) {
  if (!m.pose.includes('phone')) return
  const two = m.pose.includes('two'), B = m.bones, grip = two ? twoHands : oneHand
  const {position:P,normal:N,skinWeight:W,skinIndex:I,cloth:C} = body.lods[0].attributes
  const S = body.S, inv = S.clone().invert()
  const origin = two ? vec(0,.7968,.2216) : vec(-.048,.8597,.2217)
  const normal = (two ? vec(0,.8855,-.4646) : vec(.1206,.8696,-.4789)).normalize()
  const x = vec().crossVectors(vec(0,1,0),normal).normalize().negate()
  const y = vec().crossVectors(x,normal).normalize()
  const toPhone = new T.Matrix4().makeBasis(x,y,normal).setPosition(origin).invert()
  const centre = origin.clone().addScaledVector(y,-.018).addScaledVector(normal,.014).addScaledVector(x,two?0:.023)
  const back = new T.Matrix4().makeBasis(x,y,normal).setPosition(centre)
  const sides = two ? ['l','r'] : ['r'], changes = new Map()
  const v=vec(), a=vec(), t=vec(), out=vec(), rot=vec()
  const delta = origin.clone().sub(centre).transformDirection(toPhone).multiplyScalar(centre.distanceTo(origin))
  const old = J.map(j=>j.clone().applyMatrix4(toPhone))
  const point = (q,side) => vec(q[0]*(side==='l'?1:-1),q[1],q[2]).multiplyScalar(.001)
  for (const side of sides) {
    for (const [name,path] of Object.entries(grip)) {
      for (let k=0;k<3;k++) {
        const j=B.indexOf(name+'_0'+(k+1)+'_'+side)
        const dest = point(path[k],side)
        const from = k<2 ? old[j+1].clone().sub(old[j]) : old[j].clone().sub(old[j-1])
        const to = point(path[k+1],side).sub(dest)
        const q = new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize())
        changes.set(j,{dest, q, isThumb:name==='thumb'})
        J[j].copy(dest).applyMatrix4(back)
      }
    }
  }
  // Shared position buffer, including low-detail variants. The glass used to
  // inherit a different wrist from its case and would slide during breathing.
  const hand = B.indexOf('hand_r')
  const screen = new Float32Array(P.count*2)
  for (let i=0;i<P.count;i++) {
    const j=I.getX(i), bone=B[j]
    const palm = bone==='hand_r' || two && bone==='hand_l'
    if (!palm && !changes.has(j)) continue
    v.fromBufferAttribute(P,i).applyMatrix4(S).applyMatrix4(toPhone)
    if (palm && C?.getZ(i)===12) {
      I.setXYZW(i,hand,0,0,0)
      W.setXYZW(i,1,0,0,0)
      screen[2*i]=v.x/.068+.5
      screen[2*i+1]=v.y/.148+1.5
      out.copy(v)
    } else {
      a.fromBufferAttribute(N,i).transformDirection(toPhone)
      out.setScalar(0)
      rot.setScalar(0)
      let thumb = 0
      for(let k=0;k<4;k++) {
        const b=I.getComponent(i,k), w=W.getComponent(i,k)
        if(!w) continue
        const move=changes.get(b)
        if(move) {
          out.addScaledVector(t.copy(v).sub(old[b]).applyQuaternion(move.q).add(move.dest),w)
          rot.addScaledVector(t.copy(a).applyQuaternion(move.q),w)
          if(move.isThumb) thumb+=w
        } else {
          out.addScaledVector(t.copy(v).add(delta),w)
          rot.addScaledVector(a,w)
        }
      }
      // Clearance is measured against the near edge as well as the face.
      if(thumb>.35) {
        if(out.z < .009) out.x = Math.sign(out.x)*Math.max(.042,Math.abs(out.x))
        else if(Math.abs(out.x) < .040) out.z = Math.max(out.z,.0075)
        if(two && bone.startsWith('thumb_03_')) out.z=Math.max(out.z,.009)
        if(two && bone.startsWith('thumb_02_')) out.x=Math.sign(out.x)*Math.max(.038,Math.abs(out.x))
      } else if(Math.abs(out.x)<.040 && Math.abs(out.y)<.082) out.z = Math.min(out.z,-.0058)
      rot.normalize().transformDirection(back)
      N.setXYZ(i,rot.x,rot.y,rot.z)
    }
    out.applyMatrix4(back).applyMatrix4(inv)
    P.setXYZ(i,out.x,out.y,out.z)
  }
  const uv = new T.BufferAttribute(screen,2)
  for(const g of body.lods) g.setAttribute('aDisplay',uv)
}

// Replace the featureless white emissive rectangle with a dim reading view.
// The screen is in the passenger mesh and follows the same LOD as the hands.
export function dressPhone(mat) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey
  mat.onBeforeCompile = function(shader,r) {
    before.call(this,shader,r)
    shader.vertexShader = 'attribute vec2 aDisplay; varying vec2 vDisplay;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vDisplay=aDisplay;')
    shader.fragmentShader = 'varying vec2 vDisplay;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        if (vDisplay.y>.5 && krlL>.19) {
          vec2 q=vDisplay-vec2(0.,1.);
          float row=floor(q.y*8.);
          float left=mod(row,2.)*.20;
          float text=(1.-smoothstep(.15,.28,abs(fract(q.y*32.)-.5))) *
            step(.12+left,q.x)*step(q.x,.63+left)*step(.26,fract(q.y*8.));
          float bubble=step(.08+left,q.x)*step(q.x,.72+left)*step(.18,fract(q.y*8.));
          vec3 c=mix(vec3(.012,.024,.031),mix(vec3(.051,.086,.101),vec3(.022,.135,.11),left*5.),bubble);
          outgoingLight=c+vec3(.13,.16,.155)*text+vec3(.04,.095,.098)*step(.91,q.y);
        }
        #include <opaque_fragment>`)
  }
  mat.customProgramCacheKey = () => key.call(mat)+'|phone'
}
