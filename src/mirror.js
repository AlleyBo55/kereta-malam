import * as THREE from 'three';
/** What a lit carriage looks like in its own black windows: everything. Seats, poles, lamps, straps and the people, seen from the other side of the glass.
 *  The carriage is drawn once more from behind the pane, small, with the lighter bodies, only for a side whose windows are in the picture and never both sides in one frame.
 *  Each picture remembers from where it was taken, so it stays in place while you turn. */
export const PLATFORM_REFLECTION = 4;
const L = 3, X = 1.40, FLIP = new THREE.Matrix4().makeScale(-1, 1, 1), S = new THREE.Matrix4(), PV = new THREE.Matrix4(), PL = new THREE.Plane(), C4 = new THREE.Vector4(), Q = new THREE.Vector4(), FR = new THREE.Frustum(), SP = new THREE.Sphere(), SZ = new THREE.Vector2(), HOLD = new THREE.Color();
const presence = o => o.userData.u?.presence;
export const REFL = {
  f: 'uniform sampler2D uRa, uRb; uniform mat4 uMx[2]; uniform vec2 uRon;',
  // two faces of the same pane: a clear picture and a fainter one beside it. Little straight on, much more at a slant
  main: `{
    vec3 rn=normalize(cross(dFdx(vKrlW),dFdy(vKrlW)));
    bool rt=vKrlW.x>0.;
    if(vRow<.5&&abs(rn.x)>.8&&(rt?uRon.y:uRon.x)>.5){
      vec4 rp=(rt?uMx[1]:uMx[0])*vec4(vKrlW,1.);
      // During a turn the previous reflection may no longer cover this
      // pane. Avoid stretching the last bright texel across the window.
      vec2 ru=rp.xy/max(.001,rp.w)*.5+.5;
      vec2 margin=min(ru,1.-ru);
      float weight=step(.001,rp.w)*smoothstep(.004,.055,min(margin.x,margin.y));
      vec2 r2=ru+vec2(.0030,.0014);
      vec3 a=rt?texture2D(uRb,ru).rgb:texture2D(uRa,ru).rgb;
      vec3 b=rt?texture2D(uRb,r2).rgb:texture2D(uRa,r2).rgb;
      float nv=clamp(abs(dot(rn,normalize(cameraPosition-vKrlW))),0.,1.);
      float f1=mix(rt&&cameraPosition.x>1.49?.16:.04,1.,pow(1.-nv,5.)), f2=f1*(1.-f1)*(1.-f1);
      vec4 reflected=vec4((a*f1+b*f2)*vec3(.95,1.,.97)*uGl,max(opacity,min(.9,f1+f2)));
      gl_FragColor=mix(gl_FragColor,reflected,weight);
    }
  }`
};
export class Mirror {
  constructor(scene, R, ctx, rake, folk, small, type = THREE.HalfFloatType) {
    Object.assign(this, { scene, R, ctx, rake, folk, small }); this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false; this.cam.layers.set(L); this.t = 0; this.last = 1; this.rt = [0, 1].map(() => new THREE.WebGLRenderTarget(8, 8, { type, samples: small ? 0 : 4 }));
    this.box = [-1, 1].map(s => new THREE.Box3(new THREE.Vector3(Math.min(s * 1.36, s * 1.47), .80, -9.6), new THREE.Vector3(Math.max(s * 1.36, s * 1.47), 1.95, 9.6))); ctx.ra.value = this.rt[0].texture; ctx.rb.value = this.rt[1].texture;
    this.set = rake.meshes.filter(o => o !== rake.exterior && !['glass', 'acrylic'].includes(o.name)); for (const o of this.set) o.layers.enable(L); for (const p of folk.list) {
      p.body.layers.enable(L);
      for (const h of p.hair) if (!small || h.userData.lods[1]) h.layers.enable(L);
    }
    this.eye = new THREE.Vector3();
    this.drawn = 0;
    this.mobile = small;
    this.level = small ? 'low' : 'high';
    this.counts = new Uint32Array(this.set.length);
    this.restore = [];
  }
  setLite() { this.setQuality('low') }
  setQuality(level) {
    if (this.mobile && level === 'high') level = 'balanced';
    if (!level || this.level === level) return;
    this.level = level;
    this.small = level === 'low';
    this.ctx.ron.value.set(0, 0);
    const samples = level === 'high' ? 4 : 0;
    for (const rt of this.rt) {
      if (rt.samples === samples) continue;
      rt.dispose();
      rt.samples = samples;
    }
  }
  size() {
    this.R.getDrawingBufferSize(SZ);
    const balanced = this.level === 'balanced';
    const budget = balanced ? (this.mobile ? 400 : 512) : 760;
    const k = Math.min(this.small ? .30 : balanced ? .40 : .5,
      (this.small ? 336 : budget) / Math.max(SZ.x, SZ.y));
    const w = Math.max(8, Math.round(SZ.x * k)), h = Math.max(8, Math.round(SZ.y * k));
    for (const r of this.rt) if (Math.abs(r.width - w) > 2 || Math.abs(r.height - h) > 2) {
      r.setSize(w, h);
      this.ctx.ron.value.set(0, 0);
    }
  }
  update(cam, fr, on) {
    const U = this.ctx.ron.value;
    // On the platform the same render target reflects the station behind
    // Kai. Never reuse a view of the saloon on the outside of its own glass.
    const outside = !!this.rake.exterior?.visible;
    if (outside !== this.outside) {
      this.outside = outside;
      this.cam.layers.set(outside ? PLATFORM_REFLECTION : L);
      U.set(0, 0);
    }
    const left = on && !outside && fr.intersectsBox(this.box[0]), right = on && fr.intersectsBox(this.box[1]);
    for (const p of this.folk.list) p.mv = !!(p.on && (left || right));
    if (!left) U.x = 0;
    if (!right) U.y = 0;
    if (!left && !right) return;
    this.t++;
    const both = left && right;
    let i = both ? 1 - this.last : +right;
    if (this.level !== 'high') {
      // The figure exists on layer 3 even when there are no passengers.
      // Refresh immediately when it enters/leaves, at a cut or blackout.
      this.figure ||= this.scene.children.find(presence);
      const witness = this.figure?.visible && this.figure.userData.mode === 'mirror';
      const lit = this.ctx.dim.value;
      if (witness !== this.witness || this.car !== this.rake.k ||
          Math.abs(lit - this.lit) > .3 || cam.position.distanceToSquared(this.eye) > 1) {
        U.set(0, 0);
      }
      this.witness = witness;
      this.car = this.rake.k;
      this.lit = lit;
      this.eye.copy(cam.position);
      if (both && U.x !== U.y) i = U.x ? 1 : 0;
      else if (both && !U.y && witness) i = 1;
      const period = witness ? 2 : both ? (this.small ? 3 : 2) : this.small ? 4 : 3;
      if ((i ? U.y : U.x) && this.t - this.drawn < period) return;
      this.drawn = this.t;
    } else if (!both && (i ? U.y : U.x) && this.t % 2) return;
    this.draw(cam, i);
    this.last = i;
    if (this.level === 'high' && both && !(i ? U.x : U.y)) this.draw(cam, 1 - i);
  }
  draw(cam, i) {
    const s = i ? 1 : -1, V = this.cam, { R, scene, rake, folk } = this, U = this.ctx.ron.value; this.size();
    const pane = this.outside ? 1.445 : X;
    S.makeScale(-1, 1, 1).setPosition(2 * pane * s, 0, 0); V.matrixWorld.copy(S).multiply(cam.matrixWorld).multiply(FLIP); V.matrixWorldInverse.copy(V.matrixWorld).invert(); V.matrixWorld.decompose(V.position, V.quaternion, V.scale); V.projectionMatrix.copy(cam.projectionMatrix); this.ctx.rm.value[i].multiplyMatrices(V.projectionMatrix, V.matrixWorldInverse); FR.setFromProjectionMatrix(PV.copy(this.ctx.rm.value[i]));
    // nothing between the mirrored eye and the pane may be drawn: the near plane is laid onto the glass
    const facing = this.outside ? -1 : 1;
    PL.normal.set(-s * facing, 0, 0); PL.constant = facing * (pane - .012); PL.applyMatrix4(V.matrixWorldInverse); C4.set(PL.normal.x, PL.normal.y, PL.normal.z, PL.constant); const e = V.projectionMatrix.elements; Q.set((Math.sign(C4.x) + e[8]) / e[0], (Math.sign(C4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); C4.multiplyScalar(2 / C4.dot(Q)); e[2] = C4.x; e[6] = C4.y; e[10] = C4.z + 1; e[14] = C4.w; V.projectionMatrixInverse.copy(V.projectionMatrix).invert();
    // Reuse the scratch state. A passenger can join the cast mid-ride.
    for (let j=0; j<this.set.length; j++) {
      this.counts[j] = this.set[j].count;
      this.set[j].count = 1;
    }
    for (let j=0; j<folk.list.length; j++) {
      const p = folk.list[j];
      SP.center.set(p.root.position.x, .85, p.root.position.z);
      SP.radius = 1.1;
      const saved = this.restore[j] ||= { hair: [] };
      saved.visible = p.root.visible;
      saved.geo = p.body.geometry;
      saved.mat = p.body.material;
      p.root.visible = !!p.mv && FR.intersectsSphere(SP);
      if (!p.root.visible) continue;
      if (this.level !== 'high') {
        p.body.geometry = p.lods[2] || p.lods[1] || p.lods[0];
        if (p.far) p.body.material = p.far;
        for (let k=0; k<p.hair.length; k++) {
          const h = p.hair[k];
          saved.hair[k] = h.geometry;
          if (h.userData.lods[1]) h.geometry = h.userData.lods[1];
        }
      } else p.body.geometry = p.lods[Math.max(1, p.lods.indexOf(p.body.geometry))] || p.body.geometry;
      p.root.updateMatrixWorld(true);
    }
    const target = R.getRenderTarget(), bg = scene.background, au = scene.matrixWorldAutoUpdate;
    R.getClearColor(HOLD);
    const al = R.getClearAlpha();
    try {
      scene.background = null;
      scene.matrixWorldAutoUpdate = false;
      R.setClearColor(0, 1);
      R.setRenderTarget(this.rt[i]);
      R.clear();
      R.render(scene, V);
    } finally {
      R.setRenderTarget(target);
      R.setClearColor(HOLD, al);
      scene.background = bg;
      scene.matrixWorldAutoUpdate = au;
      for (let j=0; j<this.set.length; j++) this.set[j].count = this.counts[j];
      for (let j=0; j<folk.list.length; j++) {
        const p = folk.list[j], saved = this.restore[j];
        if (p.root.visible && this.level !== 'high') {
          for (let k=0; k<p.hair.length; k++) p.hair[k].geometry = saved.hair[k];
        }
        p.root.visible = saved.visible;
        p.body.geometry = saved.geo;
        p.body.material = saved.mat;
      }
    }
    if (i) U.y = 1;
    else U.x = 1;
  }
}
