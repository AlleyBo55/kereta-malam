// Vite dev owns HMR. A standalone HTML export has no build marker or server.
const revision = document.querySelector('meta[name="krl-revision"]')?.content
if (!import.meta.hot && revision && !globalThis.__assets && /^https?:$/.test(location.protocol)) {
  let timer, busy = false, stopped = false
  async function check() {
    clearTimeout(timer)
    if (document.hidden || stopped || busy || document.body.classList.contains('in')) return
    busy = true
    try {
      const response = await fetch('./krl-revision.json', { cache: 'no-store', signal: AbortSignal.timeout(4000) })
      if (response.headers.get('X-KRL-Static')) stopped = true
      else if (response.ok) {
        const data = await response.json()
        if (!document.hidden && !document.body.classList.contains('in') && typeof data.revision === 'string' && data.revision && data.revision !== revision) {
          stopped = true
          location.reload()
        }
      }
    } catch { /* A build may be publishing or the server may be restarting. */ }
    finally {
      busy = false
      if (!document.hidden && !stopped) timer = setTimeout(check, 1500)
    }
  }
  document.addEventListener('visibilitychange', check)
  check()
}
