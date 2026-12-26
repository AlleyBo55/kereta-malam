// No network or production data. Exercise lookup boundaries and coarse device
// labels against a tiny synthetic City Lite index.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { visitorInfo } from './visitor.mjs'

const dir = mkdtempSync(join(tmpdir(),'krl-cities-'))
try {
  delete process.env.KRL_TRUST_PROXY
  const file = process.env.KRL_CITY_DB = join(dir, 'test.sqlite')
  const db = new DatabaseSync(file)
  db.exec(`
    CREATE TABLE ranges(size INTEGER,first BLOB,last BLOB,code TEXT,city TEXT,
                      PRIMARY KEY(size,first)) WITHOUT ROWID;
    INSERT INTO ranges VALUES
      (4, X'01000000', X'010000ff', 'ID', 'Jakarta'),
      (4, X'01000200', X'010002ff', 'ID', NULL),
      (4, X'0a000000', X'ffffffff', 'ZZ', 'Invalid'),
      (16,X'26000000000000000000000000000000', X'2600ffffffffffffffffffffffffffff', 'JP','Tokyo');
  `)
  db.close()
  const visit = (remoteAddress, headers={}, hint) => visitorInfo({ headers, socket:{remoteAddress} },hint)
  const unknown = {device:null, country:null, city:null}
  const jakarta = {device:null, country:'Indonesia', city:'Jakarta'}
  for(const ip of [undefined, '', 'invalid', 'localhost', '127.0.0.1', '::1', '::ffff:127.0.0.1',
    '192.168.2.10', '10.0.0.3', '172.20.0.3', '100.64.0.1', '169.254.1.2', 'fe80::1',
    'fdab::1', '::', '192.0.2.1', '2001:db8::1', '1.0.1.0','1.0.1.255','2601::1']) {
    assert.deepEqual(visit(ip), unknown, ip)
  }
  assert.deepEqual(visit('1.0.0.0'), jakarta)
  assert.deepEqual(visit('1.0.0.255'), jakarta)
  assert.deepEqual(visit('::ffff:1.0.0.1'), jakarta)
  assert.deepEqual(visit('1.0.2.1'), {...jakarta, city:null})
  assert.deepEqual(visit('2600::123'), {device:null, country:'Japan',city:'Tokyo'})

  const forwarded={'x-real-ip':'1.0.0.1', 'x-forwarded-for':'1.0.0.2'}
  assert.deepEqual(visit('127.0.0.1',forwarded), unknown)
  process.env.KRL_TRUST_PROXY='127.0.0.1'
  assert.deepEqual(visit('127.0.0.1',forwarded), jakarta)
  assert.deepEqual(visit('127.0.0.2',forwarded), unknown)
  assert.deepEqual(visit('127.0.0.1',{'x-real-ip':'1.0.0.1, 1.0.0.2'}),unknown)
  delete process.env.KRL_TRUST_PROXY
  for(const [ua,hint,device] of [
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile','phone','Phone · iPhone'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)','tablet','Tablet · iPad'],
    ['Mozilla/5.0 (iPad; CPU OS 15_0 like Mac OS X) Mobile',null,'Tablet · iPad'],
    ['Mozilla/5.0 (Linux; Android 14; Pixel) Chrome Mobile',null,'Phone · Android'],
    ['Mozilla/5.0 (Linux; Android 14; Pixel) Chrome',null,'Tablet · Android'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)',null,'Desktop · Windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)','desktop','Desktop · macOS'],
    ['unknown','desktop','Desktop'], ['unrecognized','bad hint',null]
  ]) assert.deepEqual(visit('127.0.0.1',{'user-agent':ua},hint), {...unknown,device})
  process.env.KRL_CITY_DB=join(dir,'missing.sqlite')
  const missing=await import('./visitor.mjs?missing')
  assert.deepEqual(missing.visitorInfo({headers:{},socket:{remoteAddress:'1.0.0.1'}}),unknown)
  console.log('Passed private networks, proxy opt-in, IP range boundaries, missing index and device labels.')
} finally {
  rmSync(dir,{recursive:true,force:true})
}
