import * as THREE from 'three';
/** ten coupled cars: the one you stand in is always the origin, its neighbours hang on through the gangways and swing with the curves */
export const CARS = 10, PITCH = 20.1, END = 9.75; const M4 = THREE.Matrix4, V3 = THREE.Vector3, W = 24, H = 176, HALF = .42, TOP = 1.92;
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
export class Train {
  constructor(view, ride, small, still) {
    this.view = view; this.ride = ride; this.still = still; this.k = 4; this.D = small ? 2 : 3; this.K = this.D + 2; this.M = Array.from({ length: this.K }, () => new M4()); this.car = new Int16Array(this.K).fill(-1); this.n = 1; this.key = '';
    this.inst = new THREE.InstancedBufferAttribute(new Float32Array(16 * this.K), 16); this.inst.setUsage(THREE.DynamicDrawUsage); this.row = new THREE.InstancedBufferAttribute(new Float32Array(this.K).map((_, i) => i), 1);
    // Only the far portal can reveal a second neighbouring carriage.
    this.farDoor=[-1,1].map(e=>new THREE.Box3(
      new V3(-.67,-.12,e*(END+PITCH)-.4),new V3(.67,2.2,e*(END+PITCH)+.4)))
    this.occ = new THREE.DataTexture(new Uint8Array(W * H * this.K).fill(255), W, H * this.K, THREE.RedFormat); this.occ.unpackAlignment = 1; this.occ.magFilter = this.occ.minFilter = THREE.LinearFilter; this.occ.needsUpdate = true; this.meshes = []; this.plans = {}; this.box = [-1, 1].map(e => new THREE.Box3(new V3(-.52, 0, e > 0 ? 9.6 : -10.5), new V3(.52, 2.05, e > 0 ? 10.5 : -9.6))); this.move()
  }
  move() { this.ride.off = (4.5 - this.k) * PITCH }
  /** who sits where in car c: everyone keeps to their own side of the aisle so the baked light stays right */
  plan(c) {
    if (this.plans[c]) return this.plans[c]; const L = this.folk.list, r = rng(c * 7717 + 5), on = L.map(p => !this.empty && !this.gone?.has(p.id) && (this.at?.[p.id] ?? (p.extra ? 1e4 : 4)) === c)   /* a handful of people, each only once in the whole train */, slot = L.map((_, i) => i);
    if (false) for (const sd of [-1, 1]) { const g = L.map((p, i) => i).filter(i => !L[i].m.stand && Math.sign(L[i].m.pos[0]) === sd && Math.abs(L[i].m.pos[1]) < 7), s = g.slice(); for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [s[i], s[j]] = [s[j], s[i]] } g.forEach((i, j) => slot[i] = s[j]) }
    const full = L.map(() => 0); on.forEach((o, i) => { if (o && !L[i].extra && !L[i].moved) full[slot[i]] = 1 }); return this.plans[c] = { on, slot, full }
  }
  /** once the passengers are loaded: prepare floor/seat occupancy, strap holders and the people seen through the gangway */
  start(folk, L, straps) {
    this.folk = folk; this.straps = straps; const P = folk.list; this.w = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = ((i + .5) / W - .5) * 2.8, z = ((j + .5) / H - .5) * PITCH, a = []; let s = 0; P.forEach((p, k) => { const g = p.m.stand ? .30 : .21, d = ((x - p.m.pos[0]) ** 2 + (z + p.m.pos[1]) ** 2) / (2 * g * g), w = Math.exp(-Math.min(d, 60)) + 1e-9 / (1 + d); a.push([k, w]); s += w }); this.w.push(a.sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, w]) => [k, w / s])) }
    this.holder = L.straps.map(s => { if (!s[3]) return -1; let b = -1, m = .9; P.forEach((p, k) => { if (!p.m.stand) return; const d = Math.hypot(p.m.pos[0] - s[0], p.m.pos[1] - s[1]); if (d < m) { m = d; b = k } }); return b });
    for (const p of P) { p.ghost = []; for (let j = 1; j < this.K; j++) { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.visible = false; for (const o of [p.body, ...p.hair]) { const c = new THREE.SkinnedMesh(o.geometry, o.material); c.bindMode = THREE.DetachedBindMode; c.bind(p.sk, o.matrix); c.matrixAutoUpdate = false; c.matrix.copy(o.matrix); c.frustumCulled = false; c.userData = o.userData; g.add(c) } folk.scene.add(g); p.ghost.push(g) } }
    for (const p of P) folk.mirror(p); this.d = new THREE.Object3D(); this.seat()
  }
  seat() { const q = this.plan(this.k), L = this.folk.list; L.forEach((p, i) => { const s = L[q.slot[i]].m; p.on = q.on[i]; p.root.position.set(s.pos[0], 0, -s.pos[1]); p.root.rotation.y = s.rot * Math.PI / 180 + p.turn; this.folk.fitSeat(p); p.root.updateMatrixWorld(true); p.hw = p.root.localToWorld(p.head.clone()) }) }
  head(k) { if (this.loop) return 0; const f = this.view.frame(this.ride.s + (4.5 - k) * PITCH); return Math.atan2(f.tx, f.ty) }
  roll(k, t) { return this.still ? 0 : Math.sin(t * 1.1 + k * 1.9) * .0045 * this.ride.v / 23.5 }
  /** from car k to its neighbour k+e (e = -1 is towards Jakarta) */
  joint(k, e, t, out) { let d = this.head(k) - this.head(k + e); d = THREE.MathUtils.clamp(Math.atan2(Math.sin(d), Math.cos(d)), -.045, .045); this.bend = d; return out.makeTranslation(0, 0, e * PITCH / 2).multiply(A.makeRotationY(d)).multiply(A.makeRotationZ(this.roll(k + e, t) - this.roll(k, t))).multiply(A.makeTranslation(0, 0, e * PITCH / 2)) }
  /** step into the next car when the middle of the gangway is passed */
  cross(me, t) { const e = me.z < -PITCH / 2 ? -1 : me.z > PITCH / 2 ? 1 : 0; if (!e || !this.loop && (this.k + e < 0 || this.k + e >= CARS)) return false; this.joint(this.k, e, t, B).invert(); v.set(me.x, 0, me.z).applyMatrix4(B); me.x = v.x; me.z = v.z; me.yaw -= this.bend; me.ty -= this.bend; this.k += e; this.onCross?.(e); this.move(); this.seat(); this.key = ''; return true }
  update(t, cam, fr, level='high') {
    const outside=cam.position.x>1.49
    if (this.exterior) this.exterior.visible=outside
    this.M[0].identity()
    this.car[0]=this.k
    let n=1, tail=0, end=0
    for(let side=0;side<2;side++){
      if(!fr.intersectsBox(this.box[side])) continue
      const e=side*2-1
      // Keep the car next door intact, including its gangway. Beyond it
      // the only view is through a second narrow door, over 20 m away.
      const deep=!this.loop || outside ? this.D :
        level!=='low' && fr.intersectsBox(this.farDoor[side]) ? 2 : 1
      let q=0,k=this.k
      for(let i=0;i<deep && n<this.K;i++){
        if(!this.loop && (k+e<0 || k+e>=CARS))break
        this.joint(k,e,t,B)
        this.M[n].copy(this.M[q]).multiply(B)
        q=n
        k+=e
        this.car[n++]=k
      }
      if(q && (!tail || deep>1)){tail=q;end=e}
    }
    const last=[tail,end]
    this.n=n
    for(let i=0;i<n;i++)this.M[i].toArray(this.inst.array,i*16)
    this.inst.needsUpdate=true
    const fine=this.loop && !outside ? Math.min(n,2) : n
    for(const m of this.meshes)m.count=FINE.has(m.name)?fine:n
    const key=this.car.slice(0,n).join()
    if(key!==this.key){this.key=key;this.fill()}
    // Strap and ring meshes share the transforms. At the second portal
    // a handle is subpixel and entirely above the normal eye line.
    const S=this.straps, count=(fine-1)*S.n
    for(const m of S.far){m.count=count;m.visible=count>0}
    if(count){
      const matrices=S.far[0].instanceMatrix
      for(let i=1;i<fine;i++)for(let j=0;j<S.n;j++)
        B.multiplyMatrices(this.M[i],S.base[j]).toArray(matrices.array,((i-1)*S.n+j)*16)
      matrices.needsUpdate=true
    }
    // closed cab door at both ends of the train, and the far end of what is drawn
    for (const [i, e] of [[0, -1], [1, 1]]) { const g = this.leaf[i], c = e < 0 ? 0 : CARS - 1; let q = -1; for (let j = 0; j < n; j++) if (!this.loop && this.car[j] === c) q = j; g.visible = q >= 0; if (q >= 0) { g.matrix.copy(this.M[q]); g.matrixWorldNeedsUpdate = true } }
    { const [q, e] = last, k = this.car[q]; this.cap.visible = !!e && q > 0 && (this.loop || k + e >= 0 && k + e < CARS); if (this.cap.visible) { this.cap.matrix.copy(this.M[q]).multiply(A.makeTranslation(0, .96, e * 10.03)); this.cap.matrixWorldNeedsUpdate = true } }
    // people in the other cars: only those really visible through the doorways
    const L = this.folk.list, d = this.d; for (const p of L) { p.cd = 99; for (const g of p.ghost) g.visible = false }
    for (let i = 1; i < n; i++) { const q = this.plan(this.car[i]), inv = B.copy(this.M[i]).invert(), c = u.copy(cam.position).applyMatrix4(inv), e = Math.sign(c.z), zp = e * END; if (Math.abs(c.z) < END) continue;
      for (let j = 0; j < L.length; j++) { if (!q.on[j]) continue; const p = L[j], s = L[q.slot[j]].m, px = p.root.position.x, pz = p.root.position.z, f = (c.z - zp) / (c.z - pz), r = .55 * f; if (Math.abs(c.x + (px - c.x) * f) > HALF + r) continue; const y1 = c.y + (1.75 - c.y) * f; if (y1 < 0) continue; const g = p.ghost[i - 1]; d.position.set(px, p.root.position.y, pz); d.rotation.set(p.root.rotation.x, s.rot * Math.PI / 180 + p.turn, p.root.rotation.z); d.updateMatrix(); g.matrix.multiplyMatrices(this.M[i], d.matrix); g.matrixWorldNeedsUpdate = true; w.set(px, .9, pz).applyMatrix4(this.M[i]); sph.center.copy(w); sph.radius = 1.1; if (!fr.intersectsSphere(sph)) continue; g.visible = true; const D = Math.hypot(px - c.x, pz - c.z); p.cd = Math.min(p.cd, D); g.userData.d = D } }
  }
  fill() {
    const a = this.occ.image.data, h = this.straps; for (let i = 0; i < this.n; i++) { const f = this.plan(this.car[i]).full; for (let j = 0; j < W * H; j++) { let s = 0; for (const [k, w] of this.w[j]) s += f[k] * w; a[i * W * H + j] = Math.min(255, s * 255) } for (let j = 0; j < h.n; j++) h.hold.array[i * h.n + j] = this.holder[j] >= 0 && f[this.holder[j]] ? 1 : 0 } this.occ.needsUpdate = true; h.hold.needsUpdate = true
  }
  /** rubber bellows, tread plate and door surround of a gangway, half belonging to each car */
  gangway(scene, plate, wrap = m => m) {
    const pos = [], col = [], ix = [], prof = []; const w = .50, h = 2.03, r = .12; for (const [cx, cy, a0] of [[w - r, h - r, 0], [-w + r, h - r, 1], [-w + r, r - .03, 2], [w - r, r - .03, 3]]) for (let i = 0; i <= 4; i++) { const a = (a0 + i / 4) * Math.PI / 2; prof.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]) }
    const push = (p, c) => (pos.push(...p), col.push(c, c, c * .97), pos.length / 3 - 1);
    for (const e of [-1, 1]) {
      const F = 4, z0 = 9.765, z1 = 10.065, n = prof.length; for (let f = 0; f < F; f++) for (let s = 0; s < 2; s++) { const za = z0 + (f + s / 2) / F * (z1 - z0), zb = z0 + (f + s / 2 + .5) / F * (z1 - z0), oa = s ? .055 : 0, ob = s ? 0 : .055; for (let i = 0; i < n; i++) { const p = prof[i], q = prof[(i + 1) % n], C = (o, y) => (o ? .012 : .075) * (.55 + .45 * Math.min(1, y / 1.4)) * (s ? 1.25 : .8), k = [push([p[0] + p[2] * oa, p[1] + p[3] * oa, e * za], C(oa, p[1])), push([q[0] + q[2] * oa, q[1] + q[3] * oa, e * za], C(oa, q[1])), push([q[0] + q[2] * ob, q[1] + q[3] * ob, e * zb], C(ob, q[1])), push([p[0] + p[2] * ob, p[1] + p[3] * ob, e * zb], C(ob, p[1]))]; ix.push(k[0], k[1], k[2], k[0], k[2], k[3]) } }
      for (const [x0, x1, y0, y1] of [[-.62, -.42, 0, 2.15], [.42, .62, 0, 2.15], [-.42, .42, 1.92, 2.15]]) { const k = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => push([x, y, e * 9.785], (.045 + .035 * y) * (Math.abs(x) > .5 ? .35 : 1))); ix.push(k[0], k[1], k[2], k[0], k[2], k[3]) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); this.add(scene, g, wrap(new THREE.MeshBasicMaterial({ vertexColors: true, side: 2 })));
    const b = [-1, 1].map(e => { const q = new THREE.PlaneGeometry(.86, .36, 1, 1).rotateX(-Math.PI / 2).translate(0, .012, e * 9.90); return q }), pg = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv']) pg.setAttribute(n, new THREE.Float32BufferAttribute([...b[0].attributes[n].array, ...b[1].attributes[n].array], n === 'uv' ? 2 : 3)); pg.setIndex([...b[0].index.array, ...[...b[1].index.array].map(i => i + 4)]); this.add(scene, pg, plate);
    this.cap = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2), new THREE.MeshBasicMaterial({ color: 0x5c564f, side: 2 })); this.cap.matrixAutoUpdate = false; this.cap.frustumCulled = false; scene.add(this.cap)
  }
  add(scene, geo, mat, order = 0) { const o = new THREE.InstancedMesh(geo, mat, this.K); o.instanceMatrix = this.inst; geo.setAttribute('aCar', this.row); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; o.count = 1; scene.add(o); this.meshes.push(o); return o }
}
const FINE=new Set(['chrome','mesh','fittings','led','acrylic','blind'])
const A = new M4(), B = new M4(), v = new V3(), u = new V3(), w = new V3(), sph = new THREE.Sphere();
// The full bake has black shoe silhouettes at the old seat coordinates.
// Blend it in only above floor level. The soles use their own fitted contacts.
export const OCC = K => `uniform sampler2D uFull, uOcc; varying float vCar; float krlOcc(){ return texture2D(uOcc,vec2(vKrlW.x/2.8+.5,(clamp(vKrlW.z/${PITCH}+.5,.004,.996)+vCar)/${K}.)).r; } vec4 krlLight(sampler2D e,vec2 q){ return mix(texture2D(e,q),texture2D(uFull,q),krlOcc()*smoothstep(.012,.18,vKrlW.y)); }`;
