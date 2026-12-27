// node tools/web/check-saloon-hardware.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Float32BufferAttribute, Vector3 } from 'three'
import { mesh, ready } from '../../src/load.js'
import { joinRails } from '../../src/grip-mesh.js'
import { fittings } from '../../src/carriage-print.js'
import { alignScreen, fitPanels, fitCollars } from '../../src/saloon-hardware.js'
import { settleUpholstery } from '../../src/saloon-surface.js'

const read=file=>readFileSync(new URL('../../public/a/'+file,import.meta.url))
const bin=read('car.bin')
await ready
for (const small of [true,false]) {
  const {car}=JSON.parse(read(small?'scene_s.json':'scene.json'))
  function unpack(name) {
    const {lods:[geo],S}=mesh(bin,car[name])
    const old=geo.attributes.position, p=new Float32BufferAttribute(new Float32Array(old.count*3),3)
    const v=new Vector3()
    for (let i=0;i<p.count;i++) p.setXYZ(i,...v.fromBufferAttribute(old,i).applyMatrix4(S).toArray())
    return geo.setAttribute('position',p)
  }
  for(const key of ['white','black','screen']) {
    const geo=unpack(key),p=geo.attributes.position,original=p.clone()
    alignScreen(geo,key)
    const moved=Array.from({length:p.count},(_,i)=>p.getZ(i)!==original.getZ(i))
    assert.ok(moved.some(Boolean))
    for (let i=0;i<p.count;i++) if (moved[i]) {
      const gap=(p.getZ(i)-.03)/1.38
      assert.ok(1.38*Math.abs(gap-Math.round(gap))<.043,'Panel overlaps fluorescent tray')
    }
    for(let i=0;i<geo.index.count;i+=3){
      const [a,b,c]=geo.index.array.subarray(i,i+3)
      assert.ok(moved[a]===moved[b] && moved[b]===moved[c],'Split triangle')
    }
  }
  const seat=unpack('moquette'), cloth=seat.attributes.position, before=cloth.clone()
  settleUpholstery(seat)
  let deepest=0
  for(let i=0;i<cloth.count;i++) {
    const loss=before.getY(i)-cloth.getY(i)
    assert.ok(loss>=0 && loss<=.00231)
    assert.ok(Math.abs(cloth.getX(i)-before.getX(i))<=.00121)
    assert.equal(cloth.getZ(i),before.getZ(i))
    deepest=Math.max(deepest,loss)
  }
  assert.ok(deepest>.002)
  const chrome=unpack('chrome')
  joinRails(chrome)
  let triangles=0
  for (const [geo,fit] of [[chrome,fitCollars],[fittings(null).geometry,fitPanels]]) {
    const original=geo.index.count,start=geo.attributes.position.count
    fit(geo,small)
    const p=geo.attributes.position
    for (const attr of Object.values(geo.attributes)) assert.equal(attr.count,p.count)
    for(const i of geo.index.array.subarray(original)) {
      assert.ok(i>=start && i<p.count)
      assert.ok(Math.abs(p.getX(i))>.42 || p.getY(i)>1.80,'Aisle obstructed')
      assert.ok(Math.abs(p.getX(i))<1.425,'Door movement obstructed')
    }
    triangles+=(geo.index.count-original)/3
  }
  assert.ok(triangles<(small?4500:8500))
  console.log(small?'Compact':'Full',triangles,'added triangles. Display clearance and carriage batches passed.')
}
