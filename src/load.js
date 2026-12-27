import * as THREE from 'three'; import { MeshoptDecoder as D } from 'three/addons/libs/meshopt_decoder.module.js';
import { watchSceneResponse } from './scene-stream.js';
const A = globalThis.__A || '/a/'; export const url = f => A + f;
export async function bytes(f, on) {
  const r = await fetch(url(f));
  if (!r.ok) throw new Error(f + ' ' + r.status);
  if (!on) return new Uint8Array(await r.arrayBuffer());
  // Chunked responses may have no size. Signal activity without inventing
  // a percentage, and only report completion after consuming the full body.
  const total = +r.headers.get('content-length');
  let received = 0;
  const monitored = watchSceneResponse(r, undefined, n => {
    received += n;
    if (received < total) on(received / total);
    else if (received !== total) on(null);
  });
  const data = await monitored.arrayBuffer();
  on(1);
  return new Uint8Array(data);
}
/** decode one packed mesh into plain attributes (positions stay 16-bit; `m` maps them back to metres) */
export function mesh(bin, m, rawUV) {
  const v = new Uint8Array(m.n * m.size); D.decodeVertexBuffer(v, m.n, m.size, bin.subarray(m.v[0], m.v[0] + m.v[1])); const d = new DataView(v.buffer), n = m.n, g = new THREE.BufferGeometry(), P = new Uint16Array(n * 3), N = new Int8Array(n * 3), U = [], C = m.col && new Uint8Array(n * 3), J = m.skin && new Uint8Array(n * 4), W = m.skin && new Uint8Array(n * 4);
  for (let u = 0; u < m.uv; u++) U.push(new Float32Array(n * 2));
  for (let i = 0; i < n; i++) { let o = i * m.size; for (let k = 0; k < 3; k++) { P[i * 3 + k] = d.getUint16(o + k * 2, true); N[i * 3 + k] = d.getInt8(o + 8 + k) } o += 12; for (let u = 0; u < m.uv; u++) for (let k = 0; k < 2; k++) { const q = d.getUint16(o + u * 4 + k * 2, true) / 65535; U[u][i * 2 + k] = rawUV ? q : m.umn[u * 2 + k] + q * m.ur[u * 2 + k] } o += m.uv * 4; if (C) { for (let k = 0; k < 3; k++) C[i * 3 + k] = v[o + k]; o += 4 } if (J) for (let k = 0; k < 4; k++) { J[i * 4 + k] = v[o + k]; W[i * 4 + k] = v[o + 4 + k] } }
  const B = (n, a, s, z) => g.setAttribute(n, new THREE.BufferAttribute(a, s, z)); B('position', P, 3, true); B('normal', N, 3, true); B('uv', U[0], 2); if (m.cat) { const q = new Float32Array(n * 3); for (let i = 0; i < n; i++) { q[i * 3] = U[1][i * 2]; q[i * 3 + 1] = U[1][i * 2 + 1]; q[i * 3 + 2] = v[i * m.size + 11] } B('cloth', q, 3) } else if (U[1]) B('uv1', U[1], 2); if (C) B('light', C, 3, true); if (J) { B('skinIndex', J, 4); B('skinWeight', W, 4, true) }
  const lods = m.l.map(([c, o, len]) => { const t = new Uint8Array(c * 4); D.decodeIndexBuffer(t, c, 4, bin.subarray(o, o + len)); const i = new Uint32Array(t.buffer), a = n < 65536 ? new Uint16Array(i) : i, h = l0 => { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(new THREE.BufferAttribute(a, 1)); q.boundingSphere = new THREE.Sphere(new THREE.Vector3(.5, .5, .5), 1); return q }; return h() });
  return { lods, S: new THREE.Matrix4().makeScale(m.sc, m.sc, m.sc).setPosition(...m.mn) };
}
export const ready = D.ready; const TL = new THREE.TextureLoader();
/** big pictures are unpacked by a helper thread, so walking up to someone never stutters */
export async function bigTex(f, o = {}) { if (!window.createImageBitmap) return tex(f, o); const b = await fetch(url(f)).then(r => r.blob()), i = await createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch(() => null); if (!i) return tex(f, o); const t = new THREE.Texture(i); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = o.aniso || 4; t.needsUpdate = true; t.addEventListener('dispose', () => i.close()); return t }
const texture = (src, f, o = {}) => new Promise((res, rej) => TL.load(src, t => { t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace; if (o.tile) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = o.aniso || 4; if (o.ch) t.channel = o.ch; res(t) }, undefined, () => rej(new Error('texture ' + f))));
export const tex = (f, o) => texture(url(f), f, o);

// Scope cancellation to one scene. The title, stations and audio may still
// be fetching unrelated files. Check again after a read in case a cache or
// local response finished just as the caller abandoned this attempt.
export function sceneFiles(signal) {
  async function file(f) {
    const r = await fetch(url(f), { signal });
    if (!r.ok) throw Error(f + ' ' + r.status);
    return watchSceneResponse(r, signal);
  }
  if (!signal) return { bytes, tex, file };
  return {
    file,
    async bytes(f) {
      const data = await (await file(f)).arrayBuffer();
      signal.throwIfAborted();
      return new Uint8Array(data);
    },
    async tex(f, o) {
      // TextureLoader cannot cancel HTTP. Fetch once with the scene signal,
      // keeping the same decoder, colour space and Y orientation as before.
      // The standalone build already has its images in memory.
      if (url(f).startsWith('data:')) return tex(f, o);
      const blob = await (await file(f)).blob();
      signal.throwIfAborted();
      const src = URL.createObjectURL(blob);
      try {
        const t = await texture(src, f, o);
        signal.throwIfAborted();
        return t;
      } finally { URL.revokeObjectURL(src) }
    }
  };
}

// Downsample square atlases and baked lighting before upload.
export async function compact(t, size) {
  const image = t.image;
  if (!image || image.width <= size) return t;
  let resized;
  if (!t.flipY && globalThis.createImageBitmap) {
    resized = await createImageBitmap(image, {
      resizeWidth: size, resizeHeight: size, resizeQuality: 'high',
      premultiplyAlpha: 'none', colorSpaceConversion: 'none'
    }).catch(() => null);
  }
  if (resized?.width !== size) {
    resized?.close?.();
    resized = document.createElement('canvas');
    resized.width = resized.height = size;
    const c = resized.getContext('2d');
    if (!c) return t;
    c.imageSmoothingQuality = 'high';
    c.drawImage(image, 0, 0, size, size);
  }
  t.image = resized;
  t.needsUpdate = true;
  image.close?.();
  return t;
}
