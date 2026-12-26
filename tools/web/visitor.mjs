import { createRequire } from 'node:module'
import { isIP } from 'node:net'
import { fileURLToPath } from 'node:url'
import ipaddr from 'ipaddr.js'

// Coarse labels only. iPadOS can identify itself as macOS in desktop mode.
function deviceLabel(headers, hint) {
  const ua = (headers['user-agent'] || '').slice(0, 512)
  if (/iPad/i.test(ua) || (hint === 'tablet' && /Macintosh/i.test(ua))) return 'Tablet · iPad'
  if (/iPhone|iPod/i.test(ua)) return 'Phone · iPhone'
  if (/Android/i.test(ua)) {
    const phone = hint === 'phone' || (hint !== 'tablet' && /Mobile/i.test(ua))
    return phone ? 'Phone · Android' : 'Tablet · Android'
  }
  if (hint === 'tablet' || /Tablet|Kindle|Silk\//i.test(ua)) return 'Tablet'
  if (hint === 'phone' || /Mobile|Windows Phone/i.test(ua) || headers['sec-ch-ua-mobile'] === '?1') return 'Phone'
  if (/Windows NT/i.test(ua)) return 'Desktop · Windows'
  if (/Macintosh/i.test(ua)) return 'Desktop · macOS'
  if (/CrOS/i.test(ua)) return 'Desktop · ChromeOS'
  if (/Linux|X11/i.test(ua)) return 'Desktop · Linux'
  return hint === 'desktop' ? 'Desktop' : null
}

const countries = new Intl.DisplayNames('en', { type:'region', fallback:'none' })
let reader
function cityIndex() {
  if (reader !== undefined) return reader
  // Built with import-cities.py and kept out of client assets. The optional
  // read-only DB is never opened for loopback or private network players.
  const file = process.env.KRL_CITY_DB || fileURLToPath(new URL('../../.work/krl-cities.sqlite', import.meta.url))
  let db
  try {
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite')
    db = new DatabaseSync(file, { readOnly:true })
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA cache_size=-1024; PRAGMA busy_timeout=20')
    reader = db.prepare(`
      SELECT code,city FROM (
        SELECT last,code,city FROM ranges WHERE size=? AND first<=?
        ORDER BY first DESC LIMIT 1
      ) WHERE last>=?
    `)
  } catch {
    db?.close()
    reader = null
  }
  return reader
}

export function visitorInfo(req, hint) {
  const { headers, socket } = req
  const result = { device:deviceLabel(headers, hint), country:null, city:null }
  // Only trust a named direct proxy configured to overwrite X-Real-IP.
  const proxy = process.env.KRL_TRUST_PROXY
  const ip = proxy && proxy === socket.remoteAddress ? headers['x-real-ip'] : socket.remoteAddress
  if (typeof ip !== 'string' || !isIP(ip)) return result
  try {
    const address = ipaddr.process(ip)
    if (address.range() !== 'unicast') return result
    const key = Buffer.from(address.toByteArray())
    const place = cityIndex()?.get(key.length, key, key)
    if (place) {
      result.country = countries.of(place.code) || null
      result.city = place.city || null
    }
  } catch {
    // A failed location estimate must never interfere with boarding.
  }
  return result
}
