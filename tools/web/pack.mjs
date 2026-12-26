// Turns raw Blender arrays into small quantised, meshopt-compressed files + webp textures.
// node tools/web/pack.mjs <rawDir> <texDir> <hairAtlasDir>
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { MeshoptEncoder as E, MeshoptSimplifier as S } from 'meshoptimizer';
const [raw, tex, hairDir] = process.argv.slice(2), OUT = 'public/a'; fs.mkdirSync(OUT, { recursive: true }); await E.ready; await S.ready;
const f32 = n => { const b = fs.readFileSync(`${raw}/${n}.v`); return new Float32Array(b.buffer, b.byteOffset, b.length / 4) }, u32 = n => { const b = fs.readFileSync(`${raw}/${n}.i`); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) };
const chunks = []; let at = 0; const push = u8 => { const o = at; chunks.push(u8); at += u8.length; const pad = (4 - at % 4) % 4; if (pad) { chunks.push(new Uint8Array(pad)); at += pad } return [o, u8.length] };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), i8 = x => Math.round(clamp(x, -1, 1) * 127);
function pack(name, m, { uv = 1, col = 0, skin = 0, lods = [], base = 1, cards = [] }) {
  let V = f32(name), I = u32(name), s = m.s, n = m.n;
  const pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = V[i * s + k];
  if (base < 1) [I] = S.simplify(I, pos, 3, Math.floor(I.length * base / 3) * 3, .02, ['LockBorder']); const idx = [I]; for (const r of lods) { const [q] = S.simplify(I, pos, 3, Math.floor(I.length * r / 3) * 3, .035, ['LockBorder']); idx.push(q.length < I.length * .97 ? q : S.simplifySloppy ? q : q) }
  if (cards.length) { const all = I; idx.length = 0; for (const c of cards) idx.push(c < 1 ? thin(all, c) : all) } const [remap, uniq] = E.reorderMesh(idx[0], true, true); for (let l = 1; l < idx.length; l++) idx[l] = idx[l].map(i => remap[i]);
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < n * 3; i++) { mn[i % 3] = Math.min(mn[i % 3], pos[i]); mx[i % 3] = Math.max(mx[i % 3], pos[i]) }
  const sc = Math.max(...mx.map((x, i) => x - mn[i])) || 1, size = 8 + 4 + 4 * uv + (col ? 4 : 0) + (skin ? 8 : 0), B = new ArrayBuffer(uniq * size), D = new DataView(B);
  let umn = Array(uv * 2).fill(1e9), umx = Array(uv * 2).fill(-1e9); for (let i = 0; i < n; i++) for (let k = 0; k < uv * 2; k++) { umn[k] = Math.min(umn[k], V[i * s + 6 + k]); umx[k] = Math.max(umx[k], V[i * s + 6 + k]) }
  for (let i = 0; i < n; i++) {
    const r = remap[i]; if (r === 0xffffffff) continue; let o = r * size, v = i * s;
    for (let k = 0; k < 3; k++) D.setUint16(o + k * 2, Math.round((V[v + k] - mn[k]) / sc * 65535), true); o += 8;
    for (let k = 0; k < 3; k++) D.setInt8(o + k, i8(V[v + 3 + k])); o += 4;
    for (let k = 0; k < uv * 2; k++) D.setUint16(o + k * 2, Math.round((V[v + 6 + k] - umn[k]) / ((umx[k] - umn[k]) || 1) * 65535), true); o += uv * 4; let c = v + 6 + uv * 2;
    if (col) { for (let k = 0; k < 3; k++) D.setUint8(o + k, Math.round(Math.sqrt(clamp(V[c + k] / 4, 0, 1)) * 255)); o += 4; c += 3 }
    if (skin) { let sum = 0, w = []; for (let k = 0; k < 4; k++) { D.setUint8(o + k, V[c + k]); w[k] = Math.round(V[c + 4 + k] * 255); sum += w[k] } w[0] += 255 - sum; for (let k = 0; k < 4; k++) D.setUint8(o + 4 + k, w[k]) }
  }
  return { n: uniq, size, v: push(E.encodeVertexBuffer(new Uint8Array(B), uniq, size)), l: idx.map(q => [q.length, ...push(E.encodeIndexBuffer(new Uint8Array(Uint32Array.from(q).buffer), q.length, 4))]), mn, sc, umn, ur: umx.map((x, i) => x - umn[i]), uv, col, skin };
}
// hair for the distance: whole cards are left out, the rest keep their shape
const thin = (I, keep) => { const p = new Map(), F = a => { let r = a; while (p.get(r) !== r) r = p.get(r); while (p.get(a) !== r) { const q = p.get(a); p.set(a, r); a = q } return r }; for (const i of I) if (!p.has(i)) p.set(i, i); for (let i = 0; i < I.length; i += 3) { const a = F(I[i]); p.set(F(I[i + 1]), a); p.set(F(I[i + 2]), a) } const o = []; for (let i = 0; i < I.length; i += 3) { const h = Math.imul(F(I[i]) + 7, 2654435761) >>> 0; if (h / 4294967296 < keep) o.push(I[i], I[i + 1], I[i + 2]) } return Uint32Array.from(o.length ? o : I) };
const save = f => { fs.writeFileSync(`${OUT}/${f}`, Buffer.concat(chunks.map(c => Buffer.from(c.buffer, c.byteOffset, c.length)))); chunks.length = 0; const n = at; at = 0; return n };
const webp = (src, dst, q, size) => execFileSync('cwebp', ['-quiet', '-q', q, '-m', '6', ...(size ? ['-resize', size, 0] : []), src, '-o', `${OUT}/${dst}`]);
const M = { car: {}, people: {}, hair: [] }, rd = f => JSON.parse(fs.readFileSync(`${raw}/${f}`));
for (const [k, m] of Object.entries(rd('car.json'))) M.car[k] = { ...pack('car_' + k, m, { uv: m.lm ? 2 : 1 }), lm: m.lm }; let sz = { car: save('car.bin') };
const sexOf = Object.fromEntries(JSON.parse(fs.readFileSync('tools/blender/cast.json')).map(p => [p.id, p.sex])), P = rd('people.json'), atl = new Set();
for (const [id, m] of Object.entries(P)) {
  const { body, hair, ...rest } = m; M.people[id] = { ...rest, body: pack(id, body, { skin: 1, lods: [.5, .22] }), hair: (hair || []).map((h, i) => { atl.add(h.atlas); return { atlas: h.atlas, color: h.color, ...pack(`${id}_h${i}`, h, { col: 1, skin: 1, cards: /Hair/.test(h.atlas) ? [1, .5] : [1] }) } }), sex: sexOf[id] };
  for (const n of ['', 'n']) if (fs.existsSync(`${raw}/${id}${n}.png`)) { webp(`${raw}/${id}${n}.png`, `${id}${n}_h.webp`, 82); webp(`${raw}/${id}${n}.png`, `${id}${n}.webp`, 84, 2048) }
}
sz.people = save('people.bin');
// phones: 45% of the triangles up front, everything else the same
const MS = {}; for (const [id, m] of Object.entries(P)) MS[id] = { ...M.people[id], body: pack(id, m.body, { skin: 1, base: .26, lods: [.6, .3] }), hair: (m.hair || []).map((h, i) => ({ atlas: h.atlas, color: h.color, ...pack(`${id}_h${i}`, h, { col: 1, skin: 1, cards: /Hair/.test(h.atlas) ? [.36, .2] : [.5] }) })) }; sz.people_s = save('people_s.bin');
for (const a of atl) { const p = `${raw}/${a}_a.png`; execFileSync('magick', [`${hairDir}/${a}.png`, '-channel', 'R', '-separate', '-filter', 'Box', '-resize', '1024x1024', p]); webp(p, `${a}.webp`, 80) } M.hair = [...atl];
for (const l of ['big', 'rest', 'big_e', 'rest_e', 'big_n', 'rest_n', 'big_p', 'rest_p']) if (fs.existsSync(`${raw}/lm_${l}.png`)) webp(`${raw}/lm_${l}.png`, `lm_${l}.webp`, 90);
for (const t of ['floor', 'floor_r', 'wall', 'ceil', 'moquette', 'steel', 'steel_r', 'grey', 'tan', 'prints']) webp(`${tex}/${t}.png`, `${t}.webp`, 86); fs.copyFileSync(`${tex}/mesh.png`, `${OUT}/mesh.png`);
if (fs.existsSync(`${raw}/env_n.hdr`)) fs.copyFileSync(`${raw}/env_n.hdr`, `${OUT}/env_n.hdr`); if (fs.existsSync(`${raw}/env.hdr`)) fs.copyFileSync(`${raw}/env.hdr`, `${OUT}/env.hdr`); fs.copyFileSync(path.join(tex, '../layout.json'), `${OUT}/layout.json`); fs.writeFileSync(`${OUT}/scene.json`, JSON.stringify(M)); fs.writeFileSync(`${OUT}/scene_s.json`, JSON.stringify({ ...M, people: MS }));
console.log(sz, 'people', Object.keys(M.people).length, 'total MB', (fs.readdirSync(OUT).reduce((s, f) => s + fs.statSync(`${OUT}/${f}`).size, 0) / 1e6).toFixed(1));
