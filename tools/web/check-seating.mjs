// node tools/web/check-seating.mjs — no browser or development server needed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { mesh, ready } from '../../src/load.js';
import { avoidFeet, fitBody, seatPassenger } from '../../src/seating.js';

const read = name => readFileSync(new URL('../../public/a/' + name, import.meta.url));
const data = name => JSON.parse(read(name));
const { Box3, Matrix4, Vector3, Ray, Group } = THREE;
await ready;
const car = read('car.bin'), meta = data('scene.json').car;
const point = new Vector3(), ray = new Ray(), face = new Box3();

// Test the packed mesh, not a second copy of the fit equations. Index the
// car triangles by their positions down the aisle, then check both sets
// of triangle edges against the opposite face.
const rows = new Map();
for (const name of ['moquette', 'board', 'acrylic', 'chrome', 'grey', 'alu']) {
  const { S, lods: [g] } = mesh(car, meta[name]);
  const p = g.attributes.position, idx = g.index.array;
  const vertices = Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i).applyMatrix4(S));
  for (let i = 0; i < idx.length; i += 3) {
    const a = vertices[idx[i]], b = vertices[idx[i + 1]], c = vertices[idx[i + 2]];
    const box = new Box3().setFromPoints([a, b, c]);
    if (box.min.y > 1.55 || box.max.x < -1.32 || box.min.x > 1.32) continue;
    const entry = { a, b, c, box, name };
    for (let k = Math.floor(box.min.z * 10); k <= Math.floor(box.max.z * 10); k++) {
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k).push(entry);
    }
  }
}
function segment(a, b, x, y, z) {
  ray.origin.copy(a);
  ray.direction.subVectors(b, a).normalize();
  return ray.intersectTriangle(x, y, z, false, point) && point.distanceToSquared(a) <= b.distanceToSquared(a);
}
function cuts(a, b, c, x, y, z) {
  return segment(a, b, x, y, z) || segment(b, c, x, y, z) || segment(c, a, x, y, z);
}
function verify(a, b, c) {
  face.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
  for (let k = Math.floor(face.min.z * 10); k <= Math.floor(face.max.z * 10); k++) {
    for (const t of rows.get(k) || []) {
      if (face.intersectsBox(t.box) && (cuts(a, b, c, t.a, t.b, t.c) || cuts(t.a, t.b, t.c, a, b, c))) return t.name;
    }
  }
}
// Include all centres used by Night.place, reflected and exchanged seats,
// and their opposite-side counterparts.
const seats = new Set([0, .92, -.92, 3.9, -3.9, -5.4, -4.4, -1, 1, 4.4, 5.4]);
for (const [a, b] of [[-6.2, -3.4], [-1.4, 1.4], [3.4, 6.2]]) {
  for (let z = a; z <= b; z += .46) seats.add(Number(z.toFixed(2)));
}
const placements = [...seats].flatMap(z => [[-1, z], [1, z]]);
let poses = 0, tested = 0;
for (const suffix of ['', '_s']) {
  const bin = read('people' + suffix + '.bin');
  for (const [id, m] of Object.entries(data('scene' + suffix + '.json').people)) {
    if (m.stand) continue;
    const b = mesh(bin, m.body), positions = b.lods[0].attributes.position;
    const p = { root: new Group(), on: true, seat: fitBody(id, b, m.joints.map(j => new Vector3(...j))) };
    assert(p.seat, 'missing fit for ' + id);
    const v = Array.from({ length: positions.count }, () => new Vector3());
    for (const [s, z] of placements) {
      p.root.position.set(s * 1.13, 0, z);
      p.root.rotation.y = -s * Math.PI / 2;
      seatPassenger(p); p.root.updateMatrix();
      const matrix = new Matrix4().multiplyMatrices(p.root.matrix, b.S);
      v.forEach((q, i) => q.fromBufferAttribute(positions, i).applyMatrix4(matrix));
      for (const foot of p.seat.feet) {
        assert(Math.abs(foot.min.y) < .001, 'sole is off floor');
        const me = { x: s * .52, vx: s, z: p.root.position.z + s * foot.getCenter(point).x };
        avoidFeet(me, [p]);
        assert(me.x * s > .1 && me.x * s <= p.seat.depth - foot.max.z - .13, 'foot collision');
      }
      for (const g of b.lods) {
        const idx = g.index.array;
        for (let i = 0; i < idx.length; i += 3) {
          const a = v[idx[i]], b = v[idx[i + 1]], c = v[idx[i + 2]];
          const hit = verify(a, b, c);
          if (hit) throw Error(`${id}${suffix} side ${s} z ${z}: collision with ${hit} at ${a.toArray()}`);
        }
        tested += idx.length / 3;
      }
      poses++;
    }
  }
}
console.log(`Checked ${poses} placements and ${tested.toLocaleString('en-US')} triangles across both model packs and all detail levels.`);
