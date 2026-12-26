import { fitGrip, dressPhone } from './grip.js'
import { fitBody, seatPassenger, addFootContact, avoidFeet } from './seating.js';
import * as THREE from 'three'; import { mesh, tex, bigTex, compact } from './load.js'; import { clothe } from './cloth.js'; import { patch } from './car.js'; import * as SK from './skin.js';
const V3 = THREE.Vector3, Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), t1 = new V3(), t2 = new V3(), sph = new THREE.Sphere();
const rnd = s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 1 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296);
// The current day and night bakes share their UVs. There is no matching
// small night atlas. Downsample before upload so all six people can stay
// resident, including the two riders who only appear after dark.
// Reflections and distant people on low-memory devices only need their
// baked light, movement and the colour of a passing lamp.
function distantMaterial(map, ctx) {
  const mat = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
  return patch(mat, {
    uniforms: { uDim: ctx.dim, uWindowPass: ctx.pass },
    preV: 'varying float vRiderZ;',
    extraV: 'vRiderZ=(modelMatrix*vec4(transformed,1.)).z;',
    preF: 'varying float vRiderZ; uniform float uDim; uniform vec2 uWindowPass;',
    extraF: f => f.replace('#include <opaque_fragment>', `
      float dz=uWindowPass.x-vRiderZ;
      float sweep=uWindowPass.y*exp(-dz*dz*(uWindowPass.y>.6?.12:.90));
      outgoingLight*=2.14*uDim+vec3(.32,.17,.075)*sweep;
      if(!gl_FrontFacing) outgoingLight*=.25;
      #include <opaque_fragment>`)
  });
}

// Each renderer pass requests the skeleton again. These rigs are detached
// from the train, so only a new local pose changes their bone texture.
class PoseSkeleton extends THREE.Skeleton {
  dirty = true;
  update() {
    if (!this.dirty) return;
    super.update();
    this.dirty = false;
  }
}

// The brakes pull everybody toward the same end of the train. Convert
// that motion to each sitter's local axes and let the shoulders lag a
// little. No rotation is applied below the waist or at the sole plane.
function balance(p, set, sw, slow, br, dt) {
  const seated = !!p.seat;
  const side = Math.sign(p.root.position.x);
  const gain = 1 - Math.exp(-dt * (4.5 + p.nod * 4));
  const roll = seated ? side * sw.y * -.30 : -sw.x * .10;
  const lean = seated ? side * sw.x * -.23 : sw.y * .05;
  p.roll = (p.roll || 0) + (roll - (p.roll || 0)) * gain;
  p.lean = (p.lean || 0) + (lean - (p.lean || 0)) * gain;
  set('spine_01', Z, p.roll + slow * .006 + (p.gx_ || 0));
  set('spine_03', X, br * .0045 + p.lean + (p.gy_ || 0) * .55);
  set('spine_05', X, br * .010);
  // Both hands share the spine's breath when braced against one handset.
  const shoulder = p.m.pose === 'sit_phone_two' ? 0 : br * .010
  set('clavicle_l', Z, shoulder);
  set('clavicle_r', Z, -shoulder);
  // The shorter sitter rests her wrists on her knees. Compensate at
  // the wrists as the shoulders move so her folded fingers stay level.
  if (p.id === 'c04') {
    const bend = .18 - p.lean - br * .013;
    for (const s of ['l', 'r']) {
      set('lowerarm_' + s, X, bend);
      set('hand_' + s, X, -.10);
    }
  }
}
/** every passenger is a skinned mesh on a 56-bone skeleton: MetaHuman body joints, all fingers, eyes and eyelids */
export class People {
  constructor(scene, ctx) { this.scene = scene; this.ctx = ctx; this.list = []; this.hair = {} }
  fitSeat(p) { seatPassenger(p) }
  avoid(me) { avoidFeet(me, this.list) }
  /** each person was lit twice: under the tubes at night, and with the sun coming in */
  async skin(id, night = this.night) {
    const f = id + (night ? 'n' : '') + (this.fine && !this.small ? '_h' : '') + '.webp';
    const t = await bigTex(f, { aniso: this.small ? 2 : 8 });
    if (this.small) await compact(t, 1024);
    if (!this.tn?.[id]) (this.tn ||= {})[id] = SK.tiny(t.image, t.flipY);
    if (this.R) { this.R.initTexture(t); t.image.close?.() }
    return t;
  }
  /** fetch the other light in advance, then switch between two frames */
  async load(night) { for (const p of this.list) if (!p.extra || night) p.skin[+night] ||= await this.skin(p.id, night) }
  /** forget one half's pictures: they are by far the biggest thing in graphics memory */
  free(night) { for (const p of this.list) { p.skin[+night]?.dispose(); p.skin[+night] = null } }
  setNight(night) { this.night = !!night; this.ctx.hk.value = night ? 1 : 1.7; for (const p of this.list) if (p.skin[+night]) { p.mat.emissiveMap = p.mm.map = p.skin[+night]; if (p.far) p.far.map = p.skin[+night] } }
  /** the windows show the real people (mirror.js); this empty group only keeps old switches working */
  mirror(p) { p.mir = new THREE.Group(); p.mir.visible = false; p.mm = {}; if (p.far) for (const g of p.ghost) g.children[0].material = p.far }
  async add(id, m, bin, small, extra) {
    const map = await this.skin(id, this.night || extra), b = mesh(bin, m.body), root = new THREE.Group(), r = rnd(id.charCodeAt(0) * 977 + id.charCodeAt(1) * 131 + id.charCodeAt(2) * 17); root.position.set(m.pos[0], 0, -m.pos[1]); root.rotation.y = m.rot * Math.PI / 180;
    const J = m.joints.map(j => new V3(...j)), seat = m.stand ? null : fitBody(id, b, J);
    fitGrip(b,m,J)
    const bones = J.map((j, i) => { const q = new THREE.Bone(); q.name = m.bones[i]; q.position.copy(j); return q }), rig = new THREE.Group(); m.par.forEach((p, i) => { if (p < 0) rig.add(bones[i]); else { bones[p].add(bones[i]); bones[i].position.sub(J[p]) } }); rig.updateMatrixWorld(true);
    const sk = new PoseSkeleton(bones), F = new THREE.Vector4(...m.faceUV), mat = new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 2, roughness: .78 });
    const sku = SK.skin(b, m, J, this.tn?.[id], this.ctx); patch(mat, { noDiffuse: 1, uniforms: { ...sku, uFace: { value: F }, uNoise: { value: this.ctx.noise }, uDim: this.ctx.dim }, preV: SK.VP + 'varying float vEye;', extraV: SK.VM + 'vEye=skinIndex.x>51.5&&skinIndex.x<53.5?1.:0.;', preF: 'uniform float uDim; uniform vec4 uFace; uniform sampler2D uNoise; varying float vEye;' + SK.FP,
      extraF: f => SK.skinF(f).replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness; vec2 fu=vEmissiveMapUv; float inF=step(.5,vSk); vec3 nz=texture2D(uNoise,fu*22.).rgb; float near=clamp(1.6-length(vViewPosition)*.55,0.,1.); roughnessFactor=mix(.86,.43+nz.r*.17,inF); roughnessFactor=mix(roughnessFactor,.045,vEye);`)
        .replace('#include <normal_fragment_maps>', `normal=normalize(normal+(texture2D(uNoise,fu*(inF>.5?34.:60.)).rgb-.5)*near*(1.-vEye)*(inF>.5?.16:.30));`)
        .replace('#include <emissivemap_fragment>', `vec3 em=texture2D(emissiveMap,vEmissiveMapUv).rgb; em*=1.+inF*.42*(1.-smoothstep(.10,.55,dot(em,vec3(.33)))); totalEmissiveRadiance*=em*(1.+(nz.g-.5)*near*(inF>.5?.10:.22)); float krlL=dot(em,vec3(.33));`)
        .replace('#include <lights_fragment_end>', `float rim=pow(1.-clamp(dot(geometryNormal,geometryViewDir),0.,1.),3.); radiance*=clamp(krlL*7.,.08,1.)*(vEye>.5?1.9:inF>.5?1.1:.55); if(inF<.5) totalEmissiveRadiance*=1.+rim*.22; radiance*=uDim; totalEmissiveRadiance*=uDim;\n#include <lights_fragment_end>`) });
    const smile = SK.smileRig(mat, id)
    if (m.pose.includes('phone')) dressPhone(mat)
    if (small) mat.side = THREE.DoubleSide;
    else if (b.lods[0].attributes.cloth) clothe(mat, this.ctx.noise);
    const mk = (g, S, mt) => { const o = new THREE.SkinnedMesh(g, mt); o.bindMode = THREE.DetachedBindMode; o.bind(sk, S); o.matrixAutoUpdate = false; o.matrix.copy(S); o.frustumCulled = false; root.add(o); return o };
    mat.userData.base = map
    const body = mk(b.lods[0], b.S, mat), hair = []
    for (const h of m.hair) {
      const g = mesh(bin, h)
      if (seat) g.S.elements[13] -= seat.settle
      if (small && h.atlas.startsWith('Hair_')) SK.trimGroom(g, J[52].distanceTo(J[53]))
      const o = mk(g.lods[0], g.S, await this.hairMat(h, small))
      o.userData.min = /Hair/.test(h.atlas) ? 99 : !small ? 5 : /Lash/.test(h.atlas) ? 1.7 : 3.1
      o.userData.lods = g.lods
      hair.push(o)
    }
    this.scene.add(root); const ix = n => m.bones.indexOf(n), B = n => bones[ix(n)]; const [fw, la] = m.face.map(v => new V3(...v)), lid = -Math.sign(t1.crossVectors(la, fw).y) || 1;
    const p = { id, m, mat, smile, seat, extra, echo: false, skin: this.night || extra ? [null, map] : [map, null], turn: 0, root, bones, sk, body, hair, lods: b.lods, B, J, r, ph: r() * 40, next: r() * 4, bl: 0, look: 0, lookW: 0, lookT: r() * 14, la, fw, lid, side: r() < .5 ? -1 : 1, spd: .8 + r() * .5, head: J[ix('head')].clone().add(t2.set(0, .08, 0)), phone: m.pose.includes('phone'), sleep: m.pose === 'sit_cross', nod: r(), gx: 0, gy: 0, sc: 0, gz: sku.uGz.value };
    if (small) p.far = distantMaterial(map, this.ctx);
    p.phoneOffset = SK.phoneOffset(b, m, J); p.light = sku.uPhone.value;
    this.fitSeat(p); addFootContact(p);
    root.updateMatrixWorld(true); p.hw = root.localToWorld(p.head.clone()); this.list.push(p); return p;
  }
  async hairMat(h, small) {
    const k = h.atlas + h.color; if (this.hair[k]) return this.hair[k]; const p = this.hair[k] = (async () => {
      const a = await tex(h.atlas + '.webp', { data: 1, aniso: small ? 1 : 4 });
      if (small) await compact(a, 512);
      const m = new THREE.MeshStandardMaterial({ color: 0, roughness: .42, side: 2, alphaTest: .2 }); m.alphaMap = a; m.emissive.setRGB(1, 1, 1);
      return SK.hairMat(patch, m, h, this.ctx)
    })(); return p
  }
  /** natural idle life; only people in view are updated, far ones less often */
  update(t, dt, cam, fr, q, frame) {
    const sw0 = this.ctx.sway.value, H = this.poseState ||= {};
    const small = this.small || q.level === 'low', balanced = q.level === 'balanced';
    const hairNear = small ? 2.0 : balanced ? 3.0 : 4.5;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      let d = cam.position.distanceTo(p.hw);
      sph.center.copy(p.hw); sph.center.y = .85; sph.radius = 1.1;
      const vis = p.on !== false && fr.intersectsSphere(sph);
      p.root.visible = vis;
      if (!vis && !p.mv && !(p.cd < 99)) continue;
      for (const g of p.ghost || []) if (g.visible) {
        const e = g.userData.d;
        g.children[0].geometry = p.lods[e < q.l0 ? 0 : e < q.l1 ? 1 : 2];
        for (let j = 1; j < g.children.length; j++) {
          const c = g.children[j], lods = c.userData.lods;
          c.visible = e < c.userData.min;
          c.geometry = lods[e > hairNear && lods[1] ? 1 : 0];
        }
      }
      if (!vis) d = p.cd < 99 ? p.cd : Math.max(d, q.l0);
      p.dist = d;
      const L = d < q.l0 ? 0 : d < q.l1 ? 1 : 2;
      p.body.geometry = p.lods[L];
      p.body.material = p.far && L === 2 ? p.far : p.mat;
      for (const h of p.hair) {
        h.visible = d < h.userData.min;
        const lods = h.userData.lods;
        h.geometry = lods[d > hairNear && lods[1] ? 1 : 0];
      }
      // Stagger skeleton work, preserving nearby eye contact and key poses.
      const every = small ? (!vis || d > 7 ? 6 : d > 3.5 ? 3 : d > 2.3 ? 2 : 1)
        : balanced ? (!vis || d > 8 ? 6 : d > 4.5 ? 3 : d > 3 ? 2 : 1)
        : (d > 9 ? 6 : d > 5 ? 3 : 1);
      if ((i + frame) % every && p.t0 !== undefined) continue;
      const { a, br, still, sw } = SK.hold(p, this.stare && !p.turn, t, sw0, H), set = (n, ax, an) => { const b = p.B(n); b && b.quaternion.setFromAxisAngle(ax, an) }, slow = Math.sin(a * .31) * .6 + Math.sin(a * .173 + 1) * .4;
      const stand = p.m.stand; p.root.rotation.z = stand ? sw.x * -.10 : 0; p.root.rotation.x = stand ? sw.y * .08 : 0;
      balance(p, set, sw, slow, br, H.dt);
      // where to look: the phone, the window, now and then the person walking past (you)
      p.lookT -= H.dt; if (still) { p.look = 1; p.lookT = 1.5; p.next = 2; p.bl = 0 } else if (p.lookT < 0) { p.look = p.look ? 0 : (d < 2.6 && !p.sleep && p.r() < .62 ? 1 : p.r() < .5 && !p.phone && !p.sleep ? 2 : 0); p.lookT = p.look === 1 ? 1.4 + p.r() * 2.2 : p.look ? 2 + p.r() * 4 : 5 + p.r() * 11; p.gx = (p.r() - .5) * .9; p.gy = (p.r() - .5) * .2 }
      let yaw = 0, pit = 0; if (p.look === 1) { p.root.worldToLocal(t1.copy(cam.position)).sub(p.head).normalize(); yaw = Math.atan2(t1.x, t1.z) - Math.atan2(p.fw.x, p.fw.z); pit = Math.asin(p.fw.y) - Math.asin(THREE.MathUtils.clamp(t1.y, -1, 1)); yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); if (still) yaw = THREE.MathUtils.clamp(yaw, -1.6, 1.6); else if (Math.abs(yaw) > 1.5) { yaw = pit = 0; p.look = 0 } } else if (p.look === 2) { yaw = p.gx; pit = p.gy }
      const k = still ? 0 : 1 - Math.exp(-H.dt * 3.4); p.yy = (p.yy || 0) + (THREE.MathUtils.clamp(yaw * .72, -.8, .8) - (p.yy || 0)) * k; p.pp = (p.pp || 0) + (THREE.MathUtils.clamp(pit * .72, -.6, .5) - (p.pp || 0)) * k;
      if (still) SK.creep(p, yaw, pit, H.dt); let nod = p.sleep && !still ? Math.max(0, Math.sin(a * .42)) ** 3 * .16 : 0; const hy = p.yy + Math.sin(a * .53) * .018, hx = p.pp + nod + Math.sin(a * .77 + 2) * .012 - br * .006;
      const n = p.B('neck_01'), h = p.B('head'); n.quaternion.setFromAxisAngle(Y, hy * .42).multiply(Q.setFromAxisAngle(X, hx * .4)).multiply(Q.setFromAxisAngle(Z, sw.x * .12)); h.quaternion.setFromAxisAngle(Y, hy * .58).multiply(Q.setFromAxisAngle(X, hx * .6)); SK.tilt(p, h, still, H.dt);
      if (d < (small ? 3.5 : 6)) {
        SK.gaze(p, yaw, pit, still, dt); Q.setFromAxisAngle(Y, p.sx).multiply(Q2.setFromAxisAngle(p.la, p.sy * -p.lid * -1)); p.B('eye_l').quaternion.copy(Q); p.B('eye_r').quaternion.copy(Q);
        p.next -= H.dt; if (p.next < 0) { p.bl = 1; p.next = 1.8 + p.r() * 4.2 } p.bl = Math.max(0, p.bl - H.dt * 5.5); const c = SK.lids(p, p.sleep && !p.look ? 1 : p.phone && !p.look ? .22 : 0, still, dt); Q.setFromAxisAngle(p.la, p.lid * Math.min(1, c) * .62); p.B('lid_l').quaternion.copy(Q); p.B('lid_r').quaternion.copy(Q);
        const fing = (s, amp, sp) => { for (const f of ['index', 'middle', 'ring', 'pinky']) { const b = p.B(`${f}_01_${s}`); b && b.quaternion.setFromAxisAngle(X, Math.sin(a * sp + f.length) * amp) } }; if (d < (small ? 1.8 : 3.5)) { if (!p.phone) { fing('l', .022, .9); fing('r', .022, 1.1) } if (p.phone) {
          const c = a * 1.1 % 5, s = c < .5 && !p.look ? Math.sin(c / .5 * Math.PI) : 0;
          // A one-handed reader only moves the thumb holding the phone.
          const left = p.m.pose.includes('two') && Math.floor(a * 1.1 / 5) % 2;
          set('thumb_01_l', Y, left ? s * .08 : 0);
          set('thumb_01_r', Y, left ? 0 : -s * .08);
        } }
      }
      p.bones[0].parent.updateMatrixWorld(true);
      p.sk.dirty = true;
      SK.lightPhone(p, a, still);
    }
  }
}
