const el = id => document.getElementById(id)

// Render only text from the local bank. The game never runs the displayed code.
function showFile(code) {
  const file = document.createElement('div')
  file.className = 'fileStamp'
  const time = document.createElement('span')
  time.textContent = 'Last saved tomorrow at 06:00'
  file.append('pulang.js',time)
  const snippet = document.createElement('code')
  for (const line of code.split('\n')) {
    const row = document.createElement('span')
    for (const token of line.split(/("[^"]*"|\b(?:let|const|return|function|if|else|true|false|null|undefined|console|\d+)\b)/g)) {
      if (!token) continue
      if (/^(let|const|function|return|if|else|console)$/.test(token)) {
        const keyword = document.createElement('b')
        keyword.textContent = token
        row.append(keyword)
      } else if (/^("|\d|true$|false$|null$|undefined$)/.test(token)) {
        const value = document.createElement('i')
        value.textContent = token
        row.append(value)
      } else row.append(token)
    }
    snippet.append(row)
  }
  el('clue').replaceChildren(file,snippet)
}

export class PuzzlePanel {
  constructor(n) {
    this.n = n
    el('localClue').onclick = () => {
      const c = el('mapClue')
      c.hidden = !c.hidden
      el('localClue').setAttribute('aria-expanded',String(!c.hidden))
    }
    el('codeHint').onclick = () => {
      this.showHint = !this.showHint
      this.draw()
    }
    el('erase').onclick = () => this.undo()
  }
  key(e) {
    const p = this.p
    if (!p || e.metaKey || e.altKey || e.ctrlKey) return
    const key = e.key || e.code.replace(/Digit|Numpad/,'')
    if (key === 'Backspace') this.undo()
    else {
      if (!/^[0-9]$/.test(key)) return
      const v = p.id === 'clock' ? key : p.choices[Number(key)-1]
      if (!p.choices.includes(v)) return
      this.push(v)
    }
    e.preventDefault()
  }
  open(p) {
    this.p = p
    this.showHint = false
    const js = p.id === 'javascript'
    const box = el('puzzleBox')
    box.setAttribute('data-kind',p.id)
    box.hidden = false
    box.scrollTop = 0
    el('signalId').textContent = {route:'01   /   ROUTE MAP',javascript:'CAR 6   /   JAVASCRIPT',clock:'03   /   TIME CARD'}[p.id]
    el('puzzleTitle').textContent = p.title
    el('blurb').textContent = p.blurb
    if (js) showFile(p.clue)
    else el('clue').textContent = p.clue
    el('research').hidden = p.id !== 'route'
    el('mapClue').hidden = true
    el('localClue').setAttribute('aria-expanded','false')
    el('answer').hidden = el('erase').hidden = js
    el('codeHint').hidden = !js
    this.buttons = p.choices.map((v,i) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = v
      if (js) {
        b.dataset.shortcut = String(i+1)
        b.setAttribute('aria-keyshortcuts',b.dataset.shortcut)
      }
      b.onclick = () => this.push(v)
      return b
    })
    el('options').replaceChildren(...this.buttons)
    this.draw()
    this.buttons[0].focus({preventScroll:true})
    this.typeDelay = .1
    this.stroke = 0
  }
  tick(dt) {
    const p = this.n.puzzle
    if (!p) {
      if (this.p) {
        this.p = null
        el('puzzleBox').hidden = true
        el('c').focus({preventScroll:true})
        return 'solved'
      }
      return
    }
    if (p !== this.p) this.open(p)
    // A few unseen keystrokes across the aisle. No typing after the correct answer.
    if (p.id === 'javascript' && (this.typeDelay -= dt) <= 0) {
      const i=this.stroke++ % 7
      this.n.snd.play(i===6?'clack':'tick',{pan:-.45,g:i===6 ? .08 : .14,rate:1.34+i*.06,dur:.045,rev:.24})
      this.typeDelay = i===6 ? 3.8 : i===3 ? .42 : .075 + i*.024
    }
    return 'active'
  }
  draw() {
    const p = this.p
    if (p.id === 'javascript') {
      el('codeHint').hidden = !!p.errors
      el('codeHint').textContent = this.showHint ? 'Hide hint' : 'Show hint'
      el('codeHint').setAttribute('aria-expanded',String(this.showHint || !!p.errors))
      el('feedback').textContent = p.errors ? '−250 pts · Try again. '+p.hint : this.showHint ? p.hint : ''
    } else {
      el('answer').textContent = p.answer.map((_,i)=>p.input[i] ?? '＿').join(p.unique ? '  ·  ' : '  ')
      el('feedback').textContent = p.errors ? (p.input.length ? '' : '−250 pts. ') + p.hint : ''
      el('erase').disabled = !p.input.length
      if (p.unique) this.buttons.forEach((b,i) => { b.disabled = p.input.includes(p.choices[i]) })
    }
    el('bank').textContent = this.n.score.toLocaleString('en-US')+' pts'
  }
  undo() {
    if (!this.p || this.p.id === 'javascript') return
    this.p.input.pop()
    this.draw()
  }
  push(value) {
    const p = this.p
    if (!p || this.n.puzzle !== p) return
    const button = this.buttons[p.choices.indexOf(value)]
    if (!button || button.disabled) return
    this.n.snd.play('tick',{g:.1,rate:.95})
    if (this.n.answer(value)) return
    if (p.id === 'javascript') {
      button.disabled = true
      if (document.activeElement===button) this.buttons.find(b=>!b.disabled)?.focus({preventScroll:true})
    }
    this.draw()
  }
}
