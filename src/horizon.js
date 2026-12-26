import * as THREE from 'three'; import { TilesRenderer } from '3d-tiles-renderer'; import { CesiumIonAuthPlugin, GLTFExtensionsPlugin, ReorientationPlugin } from '3d-tiles-renderer/plugins'; import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
/** Real terrain on the horizon (Gunung Salak, Gunung Karang and the hills between), streamed live through Cesium ion.
 *  Only the distance is used: close up this data is a flat aerial photo, so the first kilometre comes from the mapped 3D world instead. */
const K = Math.PI / 180 * 6371008.8, la0 = -6.27, lo0 = 106.53, c0 = Math.cos(la0 * Math.PI / 180), r = Math.PI / 180;
export class Horizon {
  constructor(scene, token, view, ride) {
    this.view = view; this.ride = ride; this.cam = new THREE.PerspectiveCamera(75, 2, 500, 90000); this.far = { uNear: { value: 1000 } };
    const T = this.T = new TilesRenderer(); T.registerPlugin(new CesiumIonAuthPlugin({ apiToken: token, assetId: '2275207', autoRefreshToken: true })); T.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: this.dl = new DRACOLoader().setDecoderPath('/draco/') })); this.place = new ReorientationPlugin({ lat: la0 * r, lon: lo0 * r, height: 60 }); T.registerPlugin(this.place); T.errorTarget = 28; T.lruCache.maxBytesSize = 9e7; T.lruCache.minBytesSize = 5e7; T.downloadQueue.maxJobs = 6; T.parseQueue.maxJobs = 1;
    this.g = new THREE.Group(); this.g.add(T.group); scene.add(this.g); this.t = 9; this.s = -1e9; T.setCamera(this.cam); T.setResolution(this.cam, 1100, 480); T.addEventListener('load-error', e => { if (!this.warned) { this.warned = 1; console.warn('horizon layer', e.error?.message) } });
    T.addEventListener('load-model', ({ scene: m }) => m.traverse(o => { if (!o.isMesh) return; const map = o.material.map; o.material.dispose(); o.renderOrder = 7.5; o.material = new THREE.ShaderMaterial({ uniforms: { map: { value: map }, ...this.far }, vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u=uv; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; gl_Position.z=gl_Position.w*.99999; }', fragmentShader: 'varying vec2 u; varying vec3 w; uniform sampler2D map; uniform float uNear; void main(){ float d=length(w.xz); if(d<uNear) discard; vec3 c=texture2D(map,u).rgb; c=mix(c*vec3(1.2,1.35,1.3)+.05,vec3(1.30,1.50,1.74),1.-exp(-d/21000.)*.86); gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }) }));
    T.addEventListener('dispose-model', ({ scene: m }) => m.traverse(o => o.isMesh && (o.material.uniforms?.map?.value?.dispose(), o.material.dispose())));
  }
  update(dt, cam) {
    const f = this.view.frame(this.ride.at); if (Math.abs(this.ride.at - this.s) > 1500) { this.s = this.ride.at; this.o = [f.x, f.y]; this.place.transformLatLonHeightToOrigin((la0 + f.y / K) * r, (lo0 + f.x / (K * c0)) * r, 45) }
    const a = this.view.heading, c = Math.cos(a), s = Math.sin(a), x = this.o[0] - f.x, z = -(this.o[1] - f.y); this.g.rotation.y = a + Math.PI; this.g.position.set(c * x + s * z, 0, -s * x + c * z); this.g.updateMatrixWorld(true);
    this.t += dt; if (this.t > .4) { this.t = 0; this.cam.position.set(0, 2, 0); this.cam.quaternion.copy(cam.quaternion); this.cam.updateMatrixWorld(); this.T.update() }
  }
  credit() { const a = []; this.T.getAttributions(a); return [...new Set(a.filter(x => x.type === 'string').map(x => x.value))].join('; ').slice(0, 90) }
}
