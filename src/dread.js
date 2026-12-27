import { closedEye, eyeShader, gangwayGlass, paneEyes } from './reflected-eyes.js'
import * as THREE from 'three'; import { patch } from './car.js'; import { SIL_F, SIL_WALL, passengerShadows, person, shades, wipe } from './shadow.js'; import { BLOOD_F, BLOOD, BLOOD_G } from './blood.js'; import { Water, WET } from './water.js'; import { ROOM_F, ROOM_0, ROOM, ROOM_P } from './rooms.js'; export { WET };
/** What the train does to you. No figures: only glass, water, and seats that should be empty. */
const canvas = (n, draw) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); draw(g, n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t };
const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 1 | 0) >>> 0) / 4294967296;
/** a pane hit from outside: long splits running away from the blow, short ones joining them, crushed glass in the middle */
export const cracks = () => canvas(1024, (g, n) => {
  g.scale(2, 2); n = 512; const r = rng(91), c = n / 2, N = 19, R = []; g.lineCap = 'round'; for (let i = 0; i < N; i++) { let a = (i + r() * .75) / N * 6.283, d = 5; const p = [[c + Math.cos(a) * d, c + Math.sin(a) * d]], far = c * (.55 + r() * .43); while (d < far) { d += 6 + r() * 16; a += (r() - .5) * .09; p.push([c + Math.cos(a) * d, c + Math.sin(a) * d]) } R.push(p) }
  const line = (a, b, w, l) => { g.strokeStyle = `rgba(255,255,255,${l})`; g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke() };
  for (const p of R) for (let i = 1; i < p.length; i++) { const k = 1 - i / p.length; line(p[i - 1], p[i], .28 + k * .55, .30 + k * .6); if (r() < .16) { const q = p[i], a = Math.atan2(q[1] - c, q[0] - c) + (r() - .5) * 1.5, l = 10 + r() * 34; line(q, [q[0] + Math.cos(a) * l, q[1] + Math.sin(a) * l], .3, .4) } }
  for (let k = 1; k < 7; k++) for (let i = 0; i < N; i++) { const a = R[i][Math.min(k + (r() < .3 ? 1 : 0), R[i].length - 1)], b = R[(i + 1) % N][Math.min(k, R[(i + 1) % N].length - 1)]; if (r() < .85 - k * .11) line(a, b, .42, .55 - k * .06) }
  for (let i = 0; i < 70; i++) { const a = r() * 6.283, d = r() * r() * 22, x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, s = 1 + r() * 4; g.fillStyle = `rgba(255,255,255,${.12 + r() * .5})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * s * 2, y + s); g.lineTo(x + s, y + (r() - .5) * s); g.fill() }
});
/** palms pressed on the outside of a fogged window. green: how clear the glass is wiped; blue / green: when it appears */
export const palms = () => canvas(512, (g, n) => {
  const r = rng(37); g.globalCompositeOperation = 'lighten'; g.lineCap = 'round'; const at = [[.22, .42, -.2], [.36, .40, .16], [.72, .55, -.1], [.56, .30, .3], [.85, .32, .1], [.14, .70, -.35], [.47, .72, .05], [.85, .74, .2]];
  at.forEach(([x, y, a], k) => { const id = (k + 1) / 10, s = n * .070, col = l => `rgb(0,${Math.round(l * 255)},${Math.round(l * 255 * id)})`; g.save(); g.translate(x * n, y * n); g.rotate(a); if (k % 2) g.scale(-1, 1);
    for (let q = 5; q >= 0; q--) { const l = .22 + (5 - q) * .15, w = q * 1.5; g.fillStyle = g.strokeStyle = col(l); g.beginPath(); g.ellipse(0, s * .30, s * .40 + w, s * .46 + w, 0, 0, 7); g.fill(); [[-.33, -.95, .15], [-.11, -1.18, .16], [.12, -1.12, .16], [.34, -.86, .14]].forEach(([fx, fy, fw]) => { g.lineWidth = s * fw + w * 1.4; g.beginPath(); g.moveTo(fx * s * .9, -s * .12); g.lineTo(fx * s * 1.25, fy * s); g.stroke() }); g.lineWidth = s * .17 + w * 1.4; g.beginPath(); g.moveTo(-s * .36, s * .30); g.lineTo(-s * .82, -s * .12); g.stroke() }
    g.restore(); for (let j = 0; j < 3; j++) { const dx = (r() - .5) * s, l = s * (1 + r() * 2.6); g.strokeStyle = col(.75); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x * n + dx, y * n + s * .5); g.lineTo(x * n + dx + (r() - .5) * 4, y * n + s * .5 + l); g.stroke() } })
});
/** GLSL for the window panes: vRow 0 is the carriage you stand in */
export const PANE = { f: 'uniform vec2 uDoor; uniform sampler2D uCk, uPm; uniform vec4 uHit[4]; uniform vec2 uFog; varying float vRow;' + eyeShader, main: `if(vRow<.5){ float sd=sign(vKrlW.x), ck=0.; for(int i=0;i<4;i++){ vec4 q=uHit[i]; if(q.w>0.&&sd==q.x){ vec2 d=vec2(vKrlW.z-q.y,vKrlW.y-q.z); if(length(d)<q.w*.86){ float a=float(i)*1.7, c=cos(a), s=sin(a); ck=max(ck,texture2D(uCk,mat2(c,-s,s,c)*d/1.7+.5).r); } } }
  ${paneEyes}
  // Keep beads and frost attached to sliding doors.
  vec2 pane=vKrlW.zy;
  float doorOffset=mod(pane.x,4.82)-2.41;
  bool door=abs(vKrlW.x)>1.44;
  if(door&&sd*uDoor.x>.5) pane.x-=sign(doorOffset)*.642*uDoor.y;
  if(uGl>1.01&&abs(vKrlW.x)>1.30){
    vec2 glass=pane+vec2(.27*sd,0.);
    float nearGlass=1.-smoothstep(1.9,4.6,distance(cameraPosition,vKrlW));
    vec2 cell=glass*vec2(41.,34.);
    vec3 rnd=textureLod(uNk,(floor(cell)+.5)/256.,0.).rgb;
    vec2 lcl=fract(cell)-.5-(rnd.xy-.5)*.53;
    lcl.x+=.08*lcl.y;
    vec2 p=lcl*vec2(1.,.92-.35*rnd.z);
    float radius=.039+.095*rnd.x*rnd.x;
    float aa=clamp(fwidth(p.x)+fwidth(p.y),.02,.45)*.41;
    float bead=step(.66,rnd.z)*(1.-smoothstep(radius-aa,radius+aa,length(p)));
    float rim=1.-smoothstep(.024,.05+aa,abs(length(p)-radius*.82));
    float shine=1.-smoothstep(.009,.029+aa,length(p+vec2(.27,-.52)*radius));
    // A few larger drops move in fits, leaving thin gravity streaks.
    float lane=floor(glass.x*8.);
    vec3 seed=textureLod(uNk,vec2((lane+.5)/256.,.23),0.).rgb;
    float age=uWl.y*(.046+.061*seed.r)+seed.g*17.;
    float fall=age-.051*sin(age*16.);
    float height=1.18*fract(fall)+glass.y-1.97;
    float bend=.0016*sin(glass.y*28.+lane)+.011*height;
    float dx=(fract(glass.x*8.)-.19-.62*seed.b)*.125+bend;
    float drip=step(.57,seed.r)*(1.-smoothstep(.0006,.0023,abs(dx)))*smoothstep(-.005,.004,height)*(1.-smoothstep(.05,.26,height));
    float drop=step(.57,seed.r)*(1.-smoothstep(.001,.0041,length(vec2(dx,height*.45))));
    float lamp=uPass.y*exp(-.23*(uPass.x-vKrlW.z)*(uPass.x-vKrlW.z));
    float sparkle=(bead*(.15*rim+.66*shine)+drip*.09+drop*.54)*nearGlass;
    gl_FragColor.rgb+=sparkle*(vec3(.20,.24,.26)*vLit+vec3(.44,.275,.14)*lamp);
    gl_FragColor.a+=nearGlass*(1.-gl_FragColor.a)*(.31*bead+.10*drip+.28*drop);
  }
  if(uFog.x>0.){
    vec2 w=vec2(fract(pane.x/1.72+.5+sd*.13),clamp((pane.y-.78)/1.02,0.,1.));
    vec3 pm=texture2D(uPm,w).rgb;
    float on=pm.g>.04?step(pm.b/pm.g,uFog.y):0.;
    // Frost grows inward from the cold gasket. Condensation runs down
    // the pane in uneven lanes; the clear parts retain the reflected car.
    vec2 q=pane+vec2(.31*sd,.0);
    vec3 cloud=texture2D(uNk,q*.021).rgb;
    vec3 crystal=texture2D(uNk,q*.22+cloud.rg*.008).rgb;
    float fine=texture2D(uNk,q*2.1).b;
    float run=texture2D(uNk,q*vec2(.43,.011)+cloud.r*.001).r;
    float frost=.43*cloud.r+.28*crystal.b+.17*run+.12*fine;
    // Match the three gasket sizes and the centre mullion in carriage.py.
    float bay=abs(mod(pane.x+2.41,4.82)-2.41);
    vec2 inset=vec2(min(bay,1.02-bay),.435-abs(pane.y-1.355));
    if(abs(pane.x)>8.) inset.x=.49-abs(abs(pane.x)-8.76);
    if(door) inset=vec2(.18-abs(2.41-bay-.325),.44-abs(pane.y-1.27));
    if(abs(vKrlW.x)<.3) inset=vec2(.25-abs(vKrlW.x),.45-abs(pane.y-1.32));
    float rim=1.-smoothstep(.0,door?.12:.21,min(inset.x,inset.y));
    float ice=smoothstep(.39,.81,frost+.20*rim+.13*(1.-w.y));
    float fg=uFog.x*(.16+.52*ice)*(1.-pm.g*on*.95);
    float scatter=(.13+.13*w.y+.21*ice)*(.72+.46*fine);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.89,.98,1.)*scatter*vLit,fg);
    gl_FragColor.a=mix(gl_FragColor.a,1.,fg);
  }
  gl_FragColor.rgb+=vec3(.62,.68,.66)*ck*(.06+.94*min(vLit,1.)); gl_FragColor.a=mix(gl_FragColor.a,1.,ck*.5); }
  ${BLOOD_G}
  ${ROOM_P}` };
/** GLSL for shadows with nobody in front of the light, blood on the floor, and a carriage that turns into yellow rooms */
export const SPOOK_F = `uniform vec4 uSh[4]; uniform vec4 uBl; uniform sampler2D uNk; varying vec4 vEv; varying float vRw; ${BLOOD_F}
  ${SIL_F}
  ${ROOM_F}`;
export const SPOOK = `${ROOM_0}${SIL_WALL}
  ${BLOOD}
  ${ROOM}`;
const V = new THREE.Vector2();
export class Dread {
  constructor(scene, ctx, environmentOnly = false) {
    this.ctx = ctx; this.hits = ctx.hit.value; this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g); this.level = 0; this.goal = 0;
    this.water = new Water(this.g, ctx);
    if (environmentOnly) {
      // Keep the ordinary cast shadows of the four seated commuters. No
      // apparition meshes, hair or face textures for this story.
      scene.add(this.eyeGlass = gangwayGlass(ctx))
      scene.add(this.blinkEye = closedEye(ctx))
      this.man = new THREE.Group()
      this.eyes = new THREE.Group()
      this.giant = new THREE.Group()
      this.man.visible = this.eyes.visible = this.giant.visible = false
      this.ready = passengerShadows(ctx.small)
      return
    }
    // eyes that are only there while the lights are out: they catch what little light there is
    { const n = 16, C = new Float32Array(n * 12), U = new Float32Array(n * 8), S = new Float32Array(n * 4), I = []; for (let i = 0; i < n; i++) { [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([a, b], k) => { U.set([a, b], (i * 4 + k) * 2); S[i * 4 + k] = i }); const o = i * 4; I.push(o, o + 1, o + 2, o, o + 2, o + 3) } const g = new THREE.BufferGeometry(); this.ec = new THREE.BufferAttribute(C, 3); g.setAttribute('position', this.ec); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('k', new THREE.BufferAttribute(S, 1)); g.setIndex(I);
      this.em = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, a: { value: 0 } }, vertexShader: 'attribute float k; varying vec2 q; varying float s; void main(){ s=k; q=uv*2.-1.; vec4 p=modelViewMatrix*vec4(position,1.); p.xy+=q*vec2(.090,.031); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec2 q; varying float s; uniform float t,a; void main(){ vec2 p=vec2(abs(q.x)*.075-.033,q.y*.026); float ph=fract(t*(.17+.05*fract(s*.37))+s*.618), lid=smoothstep(0.,.02,ph)*smoothstep(1.,.98,ph); float w=p.x/.0155, h=.0078*(1.-w*w)*lid*clamp(t*2.5-fract(s*.77),0.,1.); float in_=smoothstep(0.,.0016,h-abs(p.y+.0006*w)); float r=length(p); vec3 c=vec3(.050,.047,.042)*in_; c+=vec3(.55,.40,.26)*in_*smoothstep(.0066,.0030,r)*.55; c*=1.-.9*in_*smoothstep(.0068,.0064,r)*smoothstep(.0050,.0056,r); c+=vec3(1.5,1.35,1.1)*in_*smoothstep(.0013,.0005,length(p-vec2(.0012,.0016))); gl_FragColor=vec4(c*a*2.2,1.); }' }); const m = this.eyes = new THREE.Mesh(g, this.em); m.frustumCulled = false; m.visible = false; m.renderOrder = 8; scene.add(m) }
    // and one, once, that is far too big, right outside the window
    this.gm = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, look: { value: new THREE.Vector2() }, lid: { value: 0 }, pu: { value: .5 }, lamp: { value: 0 }, nz: { value: ctx.noise } }, vertexShader: 'varying vec2 p; void main(){ p=position.zy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 p; uniform vec2 look; uniform float t,lid,pu,lamp; uniform sampler2D nz;
      void main(){ vec2 q=p; float w=q.x/.98, up=(.50*(1.-w*w)+.02)*lid, lo=-(.40*(1.-w*w*.9)+.01)*lid; float in_=smoothstep(-.012,.02,min(up-q.y,q.y-lo)); vec2 e=q-look; float r=length(e), a=atan(e.y,e.x); float ve=textureLod(nz,vec2(a*.9+q.x*.5,r*.35)+textureLod(nz,q*.6,1.).rg*.12,0.).r; vec3 s=mix(vec3(.60,.52,.46),vec3(.50,.07,.05),smoothstep(.56,.74,ve)*smoothstep(.36,.95,r)); s*=1.-.55*smoothstep(.35,1.,abs(w));
        float f1=textureLod(nz,vec2(a*2.6,r*.22),0.).r, f2=textureLod(nz,vec2(a*7.,r*.5+.3),0.).g, R=.335, pr=mix(.21,.075,pu); vec3 ir=mix(vec3(.10,.045,.018),vec3(.42,.24,.09),f1*.8+f2*.5-.25)*(.55+.9*smoothstep(R,pr,r)); ir*=1.-.85*smoothstep(R-.05,R,r); s=mix(ir,s,smoothstep(R-.006,R+.02,r)); s*=smoothstep(pr-.010,pr+.014,r+(f2-.5)*.012);
        s*=mix(.25,1.,smoothstep(.0,.20,up-q.y)); float hl=smoothstep(.055,.02,length((e-vec2(-.11,.13))*vec2(1.,1.5)))+.35*smoothstep(.03,.01,length(e-vec2(.12,-.10)));
        float sk=.5+.8*textureLod(nz,q*vec2(.8,2.6),0.).r*textureLod(nz,q*3.,0.).g; vec3 c=mix(vec3(.13,.075,.055)*sk*(1.-.6*smoothstep(.12,.0,min(abs(q.y-up),abs(q.y-lo)))),s,in_)+vec3(1.,.9,.75)*hl*in_*.9; gl_FragColor=vec4(c*(.045+lamp*vec3(1.,.66,.36)),1.); }` }); const gp = this.giant = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25).rotateY(Math.PI / 2), this.gm); this.gm.side = 2; gp.visible = false; gp.frustumCulled = false; scene.add(gp);
    // someone in the aisle. Only ever seen against a passing lamp, and nearer each time
    scene.add(this.man = person(ctx));
  }
  reflectedEyes(strength, me, age = 0, entry = -1, glassTime = 0) {
    if (!this.eyeGlass) return
    // Share the existing glass uniform. Its y channel controls ink in water.
    const v = this.ctx.bl.value
    v.x = THREE.MathUtils.clamp(strength, 0, 1)
    v.z = v.x ? age : 0
    v.w = v.x ? Math.sin(me.yaw) * entry : 0
    this.eyeGlass.visible = v.x > .001
    const t = glassTime - 2.32
    this.blinkEye.visible = v.x > .001 && t > 0 && t < 2.39
    if (this.blinkEye.visible) this.blinkEye.material.uniforms.seconds.value = t
  }
  /** the lights are out for d seconds. n pairs of eyes open; shadows stand along the wall */
  dark(d, n, me, big, near) {
    const c = []; for (const z of [-5.9, -5, -4.1, -1.2, -.3, .7, 3.7, 4.6, 5.6]) for (const s of [-1, 1]) c.push([s * 1.02, 1.15 + Math.random() * .07, z + (Math.random() - .5) * .3]); for (const e of [-1, 1]) for (let i = 0; i < 4; i++) c.push([(Math.random() - .5) * .5, 1.42 + Math.random() * .2, e * (9.2 + i * 1.7)]);
    const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), l = c.map(p => { const dx = p[0] - me.x, dz = p[2] - me.z, r = Math.hypot(dx, dz); return [r < 1.3 ? 99 : r * .25 + 4 * (1 - (dx * fx + dz * fz) / r) + Math.random(), p] }).sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < 16; i++) { const p = i < n && l[i][0] < 90 ? l[i][1] : [0, -50, 0]; for (let k = 0; k < 4; k++) this.ec.setXYZ(i * 4 + k, ...p) } this.ec.needsUpdate = true; this.eyes.visible = n > 0; this.em.uniforms.t.value = 0; this.em.uniforms.a.value = 1; this.dk = d; this.d0 = d; this.me = me; this.near = near ? (fz > 0 ? 1 : -1) : 0; this.pace = -1;
    const s = fx > 0 ? 1 : -1; this.cast = near || big ? [] : [0, 1, 2].map(i => [me.z + fz * 1.2 + (i - 1) * 1.25 + (Math.random() - .5) * .5, i === 1 ? s : Math.random() < .7 ? s : -s, 1.58 + Math.random() * .16]);
    if (big) { this.giant.visible = true; const w = [-5.4, -4.2, -.85, .85, 4.2, 5.4].sort((a, b) => Math.abs(a - me.z - fz * .8) - Math.abs(b - me.z - fz * .8))[0]; this.giant.position.set(s * 1.52, 1.32, w); this.me = me }
  }
  /** eyes at the far end of a carriage whose tubes are dead. They go out when you come near */
  wait(e) { for (let i = 0; i < 16; i++) { const p = i < 7 ? [[-1.02, 1.17, 5.7], [1.02, 1.19, 4.9], [-1.02, 1.15, 3.9], [.1, 1.55, 8.9], [1.02, 1.16, 3.4], [-.24, 1.46, 9.3], [1.02, 1.2, 6.1]][i] : [0, -50, 0]; for (let k = 0; k < 4; k++) this.ec.setXYZ(i * 4 + k, p[0], p[1], p[2] * e) } this.ec.needsUpdate = true; this.em.uniforms.t.value = 0; this.em.uniforms.a.value = .8; this.eyes.visible = true; this.lurk = e }
  /** the glass of one carriage, so that it can be put back when you return */
  save() { return { h: this.hits.map(h => h.toArray()), w: (this.want || [0, 0, 0, 0]).slice(), f: this.fogTo || 0, p: this.palm || 0, s: (this.st || []).slice() } }
  put(o) { this.hits.forEach((h, i) => o ? h.fromArray(o.h[i]) : h.set(0, 0, 0, 0)); this.want = o ? o.w.slice() : [0, 0, 0, 0]; this.fogTo = o ? o.f : 0; this.palm = o ? o.p : 0; this.ctx.fog.value.set(this.fogTo, this.palm); this.st = o ? o.s.slice() : []; this.lurk = 0; if (this.dk <= 0) this.eyes.visible = false }
  /** a seated shadow stays on the wall where someone was */
  stain(i, z, s) { (this.st ||= [])[i] = [z, s] }
  /** a blow from outside, at height y on side s; grow it by calling again */
  hit(i, s, z, y, r) { const h = this.hits[i]; h.set(s, z, y, h.w); this.want ||= [0, 0, 0, 0]; this.want[i] = r }
  flood(goal, secs) {
    this.goal = goal; this.rate = goal / secs; this.g.visible = true; this.water.flood(this.me?.z)
  }
  clear() { this.reflectedEyes(0); this.level = this.goal = 0; this.g.visible = false; this.want = [0, 0, 0, 0]; this.hits.forEach(h => h.set(0, 0, 0, 0)); this.ctx.fog.value.set(0, 0); this.ctx.wl.value.x = 0; this.fogTo = 0; this.palm = 0; this.st = []; this.cast = []; this.lurk = 0; this.dk = 0; this.near = 0; this.man.visible = this.eyes.visible = this.giant.visible = false; this.ctx.bl.value.set(0, 0, 0, 0); this.ctx.sh.value.forEach(v => v.set(0, 0, 0, 0)); wipe() }
  update(dt, T) {
    const S = this.ctx.sh.value, lz = this.ctx.pass.value.x; if (this.dk > 0) {
      this.dk -= dt; const e = this.d0 - this.dk; if (this.near) { const k = Math.min(2, Math.floor(e / 1.2)), far = [4.6, 2.5, 1.05][k], m = this.man; if (k !== this.pace) { this.pace = k; this.onStep?.(k) } m.visible = true; m.position.set(this.me.x * (k > 1 ? .8 : .3), 0, this.me.z + this.near * far) } const U = this.gm.uniforms; this.em.uniforms.t.value += dt; S.forEach((v, i) => { const c = this.cast[i]; c ? v.set(c[0] + THREE.MathUtils.clamp((c[0] - lz) * .10, -.8, .8), c[1], .93, c[2]) : v.set(0, 0, 0, 0) });
      if (this.giant.visible) { const g = this.giant.position; U.t.value = e; U.lid.value = THREE.MathUtils.smoothstep(e, .35, 1.0) * (.03 + .97 * THREE.MathUtils.smoothstep(this.dk, .10, .28)) * (Math.abs(e - 2.05) < .07 ? .1 : 1); U.look.value.lerp(V.set(THREE.MathUtils.clamp((this.me.z - g.z) * .16, -.24, .24), THREE.MathUtils.clamp((this.me.eye - g.y) * .2, -.08, .08)), e < 1.35 ? 0 : 1 - Math.exp(-dt * 16)); U.pu.value += ((e > 1.4 ? 1 : .1) - U.pu.value) * Math.min(1, dt * 5); U.lamp.value = .34 + .95 * Math.exp(-((lz - g.z) ** 2) * .03) }
      if (this.dk <= 0) { this.near = 0; this.man.visible = this.eyes.visible = this.giant.visible = false; this.gm.uniforms.look.value.set(.12, .05) }
    } else { if (this.lurk) this.em.uniforms.t.value += dt; S.forEach((v, i) => { const c = this.st?.[i]; c ? v.set(c[0], c[1], .42, 1.27) : v.set(0, 0, 0, 0) }) }
    shades(this); this.level = Math.min(this.goal, this.level + (this.rate || 0) * dt); this.ctx.wl.value.set(this.level, T % 1000); if (this.g.visible) this.water.update(dt, T % 1000, this.level, this.goal); { const b = this.ctx.bl.value; b.y = THREE.MathUtils.smoothstep(this.level, .28, .70) } const w = this.want; if (w) this.hits.forEach((h, i) => { if (h.w < w[i]) h.w = Math.min(w[i], h.w + dt * (h.w < w[i] - .08 ? 9 : .02)) });
    const f = this.ctx.fog.value; f.x += ((this.fogTo || 0) - f.x) * Math.min(1, dt * .5); f.y = this.palm || 0
  }
}
