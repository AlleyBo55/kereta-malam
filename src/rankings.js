import { GIFT_BONUS, timeBonus } from './score.js'

// Browsing the standings is independent of starting a ranked run.
const pageSize = 20, top = 200, freshness = 15000
const offlineMessage = 'Open the game on the local server to use the leaderboard.'
const restartMessage = 'Restart the local Node server to enable scores.'
const offline = () => location.protocol === 'file:' || !!globalThis.__assets
const clock = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
let openScores

// One bounded snapshot keeps ties stable while paging. Never cache errors or
// persist nicknames on disk. A submission supersedes any earlier read.
let snapshot, inFlight, savedAt
function remember(data) {
  inFlight = null
  snapshot = data?.offset === 0 && Array.isArray(data.scores) && data.scores.length === data.total ? data : null
  savedAt = performance.now()
}
function standings() {
  if (snapshot && performance.now() - savedAt < freshness) return snapshot
  if (!inFlight) {
    const task = inFlight = request().then(data => {
      if (task === inFlight) remember(data)
      return data
    })
  }
  return inFlight
}
function warmOnIntent(button) {
  if (offline()) return
  for (const event of ['pointerenter', 'focus', 'pointerdown'])
    button.addEventListener(event, standings)
}

async function request() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch('/api/scores?offset=0&limit=' + top, {
      signal: controller.signal, cache: 'no-store'
    })
    if ([404, 405].includes(response.status) || response.headers.get('content-type')?.includes('text/html'))
      return { error: restartMessage }
    const data = await response.json()
    if (!response.ok) return { error: data.error || 'The leaderboard is unavailable. Try again later.' }
    if (!Array.isArray(data.scores) || data.scores.length !== data.total || data.total > top) throw Error()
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
      <button type="button" aria-label="Close leaderboard" autofocus>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M5 19 19 5"/></svg>
      </button>
    </header>
    <div class="rankList" hidden tabindex="0" aria-label="Scores" role="region">
      <table aria-label="Player rankings">
        <caption>Ties go to faster runs, then fewer mistakes, then earlier entries.</caption>
        <thead><tr><th scope="col" aria-label="Rank">#</th><th scope="col">Player</th><th scope="col">Mistakes</th><th scope="col">Time</th><th scope="col">Score</th></tr></thead>
        <tbody></tbody>
      </table>
    </div>
    <footer>
      <div class="rankInfo"><span role="status"></span></div>
      <nav hidden aria-label="Leaderboard pages">
        <button type="button" class="rankFirst" aria-label="First page" title="First page">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14m12-14-7 7 7 7"/></svg>
        </button>
        <button type="button" class="rankPrev" aria-label="Previous page" aria-keyshortcuts="ArrowLeft" title="Previous page">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>
        </button>
        <select aria-label="Go to page"></select>
        <button type="button" class="rankNext" aria-label="Next page" aria-keyshortcuts="ArrowRight" title="Next page">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
        </button>
        <button type="button" class="rankLast" aria-label="Last page" title="Last page">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14M6 5l7 7-7 7"/></svg>
        </button>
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
  let generation = 0, mine
  dialog.onkeydown = e => {
    e.stopPropagation()
    if (nav.hidden || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const button = e.key === 'ArrowLeft' ? prev : next
      button.click()
    }
  }
  find('header button').onclick = () => dialog.close()
  async function load(offset) {
    const id = ++generation
    retry.hidden = nav.hidden = list.hidden = true
    status.removeAttribute('data-error')
    status.textContent = 'Loading…'
    const data = await standings()
    if (id !== generation || !dialog.open) return
    if (data.error) {
      status.setAttribute('data-error', '')
      status.textContent = data.error
      retry.hidden = false
      retry.onclick = () => load(offset)
      return
    }
    page(data, offset < data.total ? offset : 0)
  }

  function page(data, offset) {
    const { total } = data, limit = pageSize
    const scores = data.scores.slice(offset, offset + limit)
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
        const option = new Option((i + 1) + ' / ' + pages, i * limit)
        option.setAttribute('aria-label', 'Page ' + (i + 1) + ' of ' + pages)
        select.add(option)
      }
    }
    select.value = offset
    select.onchange = () => page(data, Number(select.value))
    const focused = document.activeElement
    first.disabled = prev.disabled = offset === 0
    last.disabled = next.disabled = offset + limit >= total
    if (nav.contains(focused) && focused.disabled) select.focus({ preventScroll:true })
    first.onclick = () => page(data, 0)
    prev.onclick = () => page(data, offset - limit)
    next.onclick = () => page(data, offset + limit)
    last.onclick = () => page(data, (pages - 1) * limit)
  }

  start.setAttribute('aria-haspopup', 'dialog')
  warmOnIntent(start)
  openScores = result => {
    mine = result
    nav.hidden = retry.hidden = list.hidden = true
    dialog.showModal()
    if (offline()) { status.textContent = offlineMessage; return }
    const offset = mine && mine.rank <= top ? Math.floor((mine.rank - 1) / pageSize) * pageSize : 0
    load(offset)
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
    <div class="scoreEntry" role="group" aria-label="Post to the leaderboard" hidden>
      <label for="nickname">Public nickname <span>· Required to post</span></label>
      <input id="nickname" autocomplete="off" maxlength="20" autocapitalize="off" spellcheck="false" enterkeyhint="send" aria-describedby="rankNotice">
      <button type="button">Submit score</button>
    </div>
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
  warmOnIntent(ranks)
  ranks.onclick = () => openScores()
  if (offline() || preview) {
    notice.textContent = offline() ? offlineMessage : 'Preview runs do not count toward the leaderboard.'
    ranks.hidden = offline()
    return
  }
  const entry = box.querySelector('.scoreEntry'), input = entry.querySelector('input'), submit = entry.querySelector('button')
  notice.textContent = 'Verifying your journey…'
  let result
  try { result = await ranked?.result() } catch { result = null }
  if (!box.contains(entry)) return
  if (!result || result.error) {
    notice.setAttribute('data-error', '')
    notice.textContent = result?.error || 'This run was not verified. Start a new journey to submit a score.'
    return
  }
  paint(result)
  notice.textContent = result.seconds !== stats.seconds || result.score !== stats.score
    ? 'Time and score updated from the server clock.' : ''
  entry.hidden = false
  // A sandboxed browser may suppress the form submit event altogether.
  // Handle activation directly, including the mobile keyboard's Send key.
  submit.onclick = save
  input.onkeydown = e => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return
    e.preventDefault()
    if (!e.repeat) save()
  }
  input.oninput = () => {
    if (input.hasAttribute('aria-invalid')) {
      input.removeAttribute('aria-invalid')
      notice.removeAttribute('data-error')
      notice.textContent = ''
    }
  }
  function problem(text) {
    notice.setAttribute('data-error', '')
    notice.textContent = text
    notice.scrollIntoView({block:'nearest'})
  }
  async function save() {
    if (entry.hidden || submit.disabled) return
    const name = input.value.normalize('NFC').trim().replace(/ +/g, ' ')
    if (!/^[\p{L}\p{M}\p{N} ._'-]{1,20}$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) {
      input.setAttribute('aria-invalid', 'true')
      input.focus()
      problem(name ? "Use letters or numbers. Spaces and . _ ' - are allowed." : 'Enter a nickname to post your score, or skip to stay anonymous.')
      return
    }
    input.readOnly = submit.disabled = true
    entry.setAttribute('aria-busy', 'true')
    submit.textContent = 'Saving…'
    notice.removeAttribute('data-error')
    notice.textContent = 'Saving your score…'
    try {
      const data = await ranked.submit(name)
      if (!box.contains(entry)) return
      if (data?.error) return problem(data.error)
      if (!Number.isSafeInteger(data?.rank) || data.rank < 1) throw Error()
      remember(data)
      entry.hidden = true
      notice.textContent = 'Score saved. Rank #' + data.rank + (data.rank > top ? '. The board shows the top 200.' : '.')
      const mine = { name, ...result, rank: data.rank }
      ranks.onclick = () => openScores(mine)
      if (document.getElementById('scoreDialog').open) openScores(mine)
      else {
        ranks.focus({ preventScroll: true })
        notice.scrollIntoView({ block: 'nearest' })
      }
    } catch {
      if (box.contains(entry) && !entry.hidden)
        problem('Couldn’t confirm your score. Check your connection and try again.')
    } finally {
      entry.removeAttribute('aria-busy')
      if (!entry.hidden) {
        input.readOnly = submit.disabled = false
        submit.textContent = 'Try again'
      }
    }
  }
}
