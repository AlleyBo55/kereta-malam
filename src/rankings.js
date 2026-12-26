import { GIFT_BONUS, timeBonus } from './score.js'

// Browsing the standings is independent of starting a ranked run.
const pageSize = 20
const offlineMessage = 'Open the game on the local server to use the leaderboard.'
const restartMessage = 'Restart the local Node server to enable scores.'
const offline = () => location.protocol === 'file:' || !!globalThis.__assets
const clock = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
let openScores

async function request(offset, controller) {
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch('/api/scores?offset=' + offset + '&limit=' + pageSize, {
      signal: controller.signal, cache: 'no-store'
    })
    if ([404, 405].includes(response.status) || response.headers.get('content-type')?.includes('text/html'))
      return { error: restartMessage }
    const data = await response.json()
    if (!response.ok) return { error: data.error || 'The leaderboard is unavailable. Try again later.' }
    if (!Array.isArray(data.scores)) throw Error()
    return data
  } catch {
    return { error: 'Couldn’t load the leaderboard. Check your connection.' }
  } finally {
    clearTimeout(timer)
  }
}

export function initRankings() {
  if (openScores) return
  const start = document.getElementById('showScores')
  const dialog = document.createElement('dialog')
  dialog.id = 'scoreDialog'
  dialog.setAttribute('aria-labelledby', 'rankTitle')
  dialog.innerHTML = `
    <header>
      <div><span>Palmerah → Sudimara</span><h2 id="rankTitle">Leaderboard <small>Top 200</small></h2></div>
      <button type="button" autofocus>Close</button>
      <p>Each run gets its own row. Ties favor faster times, then fewer mistakes, then earlier entries.</p>
    </header>
    <div class="rankList" hidden tabindex="0" aria-label="Scores" role="region">
      <table aria-label="Player rankings">
        <thead><tr><th scope="col" aria-label="Rank">#</th><th scope="col">Player</th><th scope="col">Mistakes</th><th scope="col">Time</th><th scope="col">Score</th></tr></thead>
        <tbody></tbody>
      </table>
    </div>
    <footer>
      <div class="rankInfo"><span role="status"></span></div>
      <nav hidden aria-label="Leaderboard pages">
        <button type="button" class="rankFirst" aria-label="First page" title="First page">«</button>
        <button type="button" class="rankPrev" aria-label="Previous page" aria-keyshortcuts="ArrowLeft" title="Previous page">‹</button>
        <select aria-label="Go to page"></select>
        <button type="button" class="rankNext" aria-label="Next page" aria-keyshortcuts="ArrowRight" title="Next page">›</button>
        <button type="button" class="rankLast" aria-label="Last page" title="Last page">»</button>
      </nav>
      <button type="button" class="rankRetry" hidden>Retry</button>
    </footer>`
  document.body.append(dialog)
  const find = q => dialog.querySelector(q)
  const list = find('.rankList'), rows = find('tbody'), status = find('[role=status]')
  const prev = find('.rankPrev'), next = find('.rankNext'), retry = find('.rankRetry')
  const nav = find('nav'), select = find('select'), first = find('.rankFirst'), last = find('.rankLast')
  if (!offline() && ['localhost', '127.0.0.1'].includes(location.hostname)) {
    const activity = document.createElement('a')
    activity.href = '/activity'
    activity.target = '_blank'
    activity.rel = 'noopener noreferrer'
    activity.textContent = 'Player activity'
    find('.rankInfo').append(activity)
  }
  let pending, mine
  dialog.onkeydown = e => {
    e.stopPropagation()
    if (nav.hidden || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      if (!pending) (e.key === 'ArrowLeft' ? prev : next).click()
    }
  }
  find('header button').onclick = () => dialog.close()
  dialog.onclose = () => { pending?.abort(); pending = null }

  async function page(offset, cached) {
    pending?.abort()
    retry.hidden = true
    status.removeAttribute('data-error')
    status.textContent = 'Loading…'
    const task = pending = new AbortController()
    const data = cached || await request(offset, task)
    if (task !== pending || !dialog.open) return
    pending = null
    if (data.error) {
      nav.hidden = list.hidden = true
      status.setAttribute('data-error', '')
      status.textContent = data.error
      retry.hidden = false
      retry.onclick = () => page(offset)
      return
    }
    const { scores, total, limit } = data
    rows.replaceChildren()
    for (const row of scores) {
      const tr = rows.insertRow()
      if (mine && row.rank === mine.rank && row.name === mine.name && row.score === mine.score) {
        tr.setAttribute('aria-current', 'true')
      }
      for (const value of [row.rank, row.name, row.mistakes, clock(row.seconds), row.score]) {
        tr.insertCell().textContent = value
      }
      tr.cells[1].dir = 'auto'
    }
    list.hidden = !scores.length
    list.scrollTop = 0
    status.textContent = total ? (offset + 1) + '–' + (offset + scores.length) + ' of ' + total : 'No scores yet.'
    nav.hidden = total <= limit
    if (nav.hidden) return
    const pages = Math.ceil(total / limit)
    if (select.options.length !== pages) {
      select.replaceChildren()
      for (let i = 0; i < pages; i++) {
        select.add(new Option('Page ' + (i + 1) + ' of ' + pages, i * limit))
      }
    }
    select.value = offset
    select.onchange = () => page(Number(select.value))
    const focused = document.activeElement
    first.disabled = prev.disabled = offset === 0
    last.disabled = next.disabled = offset + limit >= total
    if (nav.contains(focused) && focused.disabled) select.focus({ preventScroll:true })
    first.onclick = () => page(0)
    prev.onclick = () => page(offset - limit)
    next.onclick = () => page(offset + limit)
    last.onclick = () => page((pages - 1) * limit)
  }

  start.setAttribute('aria-haspopup', 'dialog')
  openScores = (result, firstPage) => {
    mine = result
    nav.hidden = retry.hidden = list.hidden = true
    dialog.showModal()
    if (offline()) { status.textContent = offlineMessage; return }
    const offset = mine && mine.rank <= 200 ? Math.floor((mine.rank - 1) / pageSize) * pageSize : 0
    page(offset, offset === 0 ? firstPage : null)
  }
  start.onclick = () => openScores()
}

export async function showResult({ ranked, score, mistakes, seconds, preview, gift = false, garpit = false }) {
  if (!openScores) return
  const box = document.getElementById('rankings')
  const stats = { score: Math.round(score), mistakes: Math.round(mistakes), seconds: Math.round(seconds), gift: gift === true, garpit: garpit === true }
  box.onkeydown = e => e.stopPropagation()
  box.innerHTML = `
    <div class="rankSummary">
      <div><span>Score</span><b></b></div>
      <div><span>Mistakes</span><b></b></div>
      <div><span>Time</span><b></b></div>
      <button type="button" aria-haspopup="dialog">Leaderboard</button>
    </div>
    <div class="rankBonus"></div>
    <form hidden>
      <label for="nickname">Public nickname <span>(optional)</span></label>
      <input id="nickname" autocomplete="off" maxlength="20" autocapitalize="off" spellcheck="false" aria-describedby="rankNotice">
      <button type="submit">Submit score</button>
    </form>
    <p id="rankNotice" role="status"></p>`
  const values = box.querySelectorAll('b')
  const bonus = box.querySelector('.rankBonus')
  function paint(result) {
    values[0].textContent = result.score
    values[1].textContent = result.mistakes
    values[2].textContent = clock(result.seconds)
    const points = ['Time bonus +' + timeBonus(result.seconds)]
    if (result.gift) points.push('Indomie +' + GIFT_BONUS)
    if (result.garpit) points.push('GarPit +' + GIFT_BONUS)
    bonus.textContent = points.join('  ·  ')
  }
  paint(stats)
  const ranks = box.querySelector('button'), notice = box.querySelector('p')
  ranks.onclick = () => openScores()
  if (offline() || preview) {
    notice.textContent = offline() ? offlineMessage : 'Preview runs do not count toward the leaderboard.'
    ranks.hidden = offline()
    return
  }
  const form = box.querySelector('form'), input = form.querySelector('input'), submit = form.querySelector('button')
  notice.textContent = 'Verifying your journey…'
  const result = await ranked?.result()
  if (!box.contains(form)) return
  if (!result || result.error) {
    notice.setAttribute('data-error', '')
    notice.textContent = result?.error || 'This run was not verified. Start a new journey to submit a score.'
    return
  }
  paint(result)
  notice.textContent = result.seconds !== stats.seconds || result.score !== stats.score
    ? 'Time and score updated from the server clock.' : ''
  form.hidden = false
  form.onsubmit = async e => {
    e.preventDefault()
    if (form.hidden || submit.disabled) return
    const name = input.value.normalize('NFC').trim().replace(/ +/g, ' ')
    if (!/^[\p{L}\p{M}\p{N} ._'-]{1,20}$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) {
      notice.setAttribute('data-error', '')
      notice.textContent = 'Use 1–20 characters with at least one letter or number. Spaces, periods, apostrophes, hyphens and underscores are allowed.'
      input.focus()
      return
    }
    input.readOnly = submit.disabled = true
    notice.removeAttribute('data-error')
    notice.textContent = 'Submitting score…'
    const data = await ranked.submit(name)
    if (!box.contains(form)) return
    if (data.error) {
      input.readOnly = submit.disabled = false
      notice.setAttribute('data-error', '')
      notice.textContent = data.error
      return
    }
    form.hidden = true
    notice.textContent = 'Score saved. Rank #' + data.rank + (data.rank > 200 ? '. The board shows the top 200.' : '.')
    ranks.onclick = () => openScores({ name, ...result, rank: data.rank }, data)
    if (!document.getElementById('scoreDialog').open) ranks.focus({ preventScroll: true })
  }
}
