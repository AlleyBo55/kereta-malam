// The game owns the simulation clock. This dialog owns focus and suspends
// the audio clock too, so queued sounds keep their positions in the scene.
export class Pause {
  constructor({getStory, snd, resetControls}) {
    this.active = false
    const doc = globalThis.document
    if (!doc?.body?.append || !doc.createElement) return

    const trigger = doc.createElement('button')
    trigger.type = 'button'
    trigger.id = 'pauseButton'
    trigger.title = 'Pause (Esc)'
    trigger.setAttribute('aria-label','Pause game')
    trigger.setAttribute('aria-haspopup','dialog')
    trigger.setAttribute('aria-controls','pauseMenu')
    trigger.setAttribute('aria-keyshortcuts','Escape')

    const menu = doc.createElement('dialog')
    if (!menu.querySelector) return
    menu.id = 'pauseMenu'
    menu.setAttribute('role','dialog')
    menu.setAttribute('aria-modal','true')
    menu.setAttribute('aria-labelledby','pauseTitle')
    menu.innerHTML = `
      <header><span>KA 1804</span><span id="pauseJourney"></span></header>
      <h2 id="pauseTitle">Paused</h2>
      <small id="rankClock" hidden>The leaderboard timer keeps running while the game is paused.</small>
      <div id="pauseActions">
        <button type="button" id="resumeGame" autofocus>Resume <kbd>Esc</kbd></button>
        <button type="button" id="pauseSound" aria-pressed="true">Sound <span></span></button>
        <div id="pauseMix">
          <label>Music <input type="range" data-mix="music" min="0" max="100"><span aria-hidden="true"></span></label>
          <label>Voice <input type="range" data-mix="voice" min="0" max="100"><span aria-hidden="true"></span></label>
        </div>
        <button type="button" id="pauseHelp" aria-expanded="false" aria-controls="pauseRules">How to play</button>
        <div id="pauseRules" hidden><p></p><p></p></div>
        <footer>
          <button type="button" id="restartGame">Restart</button>
          <button type="button" id="mainMenu">Main menu</button>
        </footer>
      </div>
      <div id="pauseConfirm" hidden>
        <p id="pauseWarning">You’ll lose all progress in this run.</p>
        <footer>
          <button type="button" id="keepGame">Cancel</button>
          <button type="button" id="leaveGame" aria-describedby="pauseWarning"></button>
        </footer>
      </div>`
    const find = selector => menu.querySelector(selector)
    const resume = find('#resumeGame')
    if (!resume) return
    doc.body.append(trigger,menu)

    const sound = doc.getElementById('snd')
    // Sound on, Sound off and Tap for sound have different widths.
    if (sound && globalThis.ResizeObserver) {
      new ResizeObserver(() => {
        if (sound.offsetWidth) trigger.style.setProperty('--sound-width', sound.offsetWidth + 'px')
      }).observe(sound)
    }
    const actions = find('#pauseActions'), confirm = find('#pauseConfirm')
    const help = find('#pauseHelp'), rules = find('#pauseRules')
    const audio = find('#pauseSound'), title = find('#pauseTitle')
    const levels = menu.querySelectorAll('#pauseMix input')
    const showLevel = input => {
      const percent = input.value + '%'
      input.nextElementSibling.textContent = percent
      input.setAttribute('aria-valuetext',percent)
    }
    for (const input of levels) {
      input.oninput = () => {
        snd.setMix(input.dataset.mix,input.valueAsNumber)
        showLevel(input)
      }
    }
    let story, prior, choice, soundOn
    const showSound = () => {
      audio.setAttribute('aria-pressed',String(soundOn))
      find('#pauseSound span').textContent = soundOn ? 'On' : 'Off'
      for (const input of levels) {
        input.disabled = !soundOn
        input.value = snd.mix[input.dataset.mix]
        showLevel(input)
      }
    }
    const showHelp = visible => {
      rules.hidden = !visible
      help.setAttribute('aria-expanded',String(visible))
    }
    const showActions = () => {
      confirm.hidden = true
      actions.hidden = false
      title.textContent = 'Paused'
      choice?.focus()
      choice = null
    }
    const open = () => {
      const current = getStory()
      if (this.active || !current || current.done || !doc.body.classList.contains('in')) return
      story = current
      this.active = story.paused = snd.paused = true
      story.n.ranked?.setPaused(true)
      resetControls()
      prior = doc.activeElement
      soundOn = snd.on
      showSound()
      showHelp(false)
      showActions()
      const n = story.n
      find('#rankClock').hidden=!n?.ranked || n.complete
      find('#pauseJourney').textContent = n?.preview ? 'Scene preview' : (n?.cleared ?? 0) + ' / 7 cars cleared'
      find('#pauseRules p').textContent = doc.getElementById('rules')?.textContent || ''
      find('#pauseRules p + p').textContent = doc.getElementById('how')?.textContent || ''
      if (menu.showModal) menu.showModal()
      else menu.setAttribute('open','')
      menu.scrollTop = 0
      resume.focus({preventScroll:true})
      if (snd.pauseAudio) snd.pauseAudio()
      else if (snd.c && !snd.offline) snd.c.suspend?.()?.catch?.(() => {})
    }
    const close = () => {
      if (!this.active) return
      this.active = story.paused = snd.paused = false
      story.n.ranked?.setPaused(false)
      resetControls()
      if (menu.close) menu.close()
      else menu.removeAttribute('open')
      const target = prior?.isConnected && prior !== doc.body && prior !== trigger ? prior : doc.getElementById('c')
      target?.focus?.({preventScroll:true})
      // Apply the choice only now. Toggling sound inside the menu must
      // never play a test chime or wake a suspended AudioContext.
      if (!snd.c && soundOn) sound?.click()
      else if (snd.c) {
        if (soundOn !== snd.on) snd.toggle()
        if (soundOn) snd.resume()
        else if (!snd.offline) snd.c.resume?.()?.catch?.(() => {})
        if (sound) sound.textContent = soundOn ? 'Sound on' : 'Sound off'
      }
    }
    const leave = button => {
      choice = button
      const restart = button.id === 'restartGame'
      title.textContent = restart ? 'Restart this run?' : 'Return to the main menu?'
      find('#leaveGame').textContent = restart ? 'Restart' : 'Main menu'
      actions.hidden = true
      confirm.hidden = false
      menu.scrollTop = 0
      find('#keepGame').focus()
    }
    trigger.onclick = open
    resume.onclick = close
    audio.onclick = () => { soundOn = !soundOn; showSound() }
    help.onclick = () => {
      showHelp(rules.hidden)
      if (!rules.hidden) rules.scrollIntoView?.({block:'nearest'})
    }
    find('#restartGame').onclick = e => leave(e.currentTarget)
    find('#mainMenu').onclick = e => leave(e.currentTarget)
    find('#keepGame').onclick = showActions
    find('#leaveGame').onclick = () => {
      const url = new URL(location.href)
      if (choice?.id === 'restartGame') url.searchParams.set('go','')
      else {
        url.searchParams.delete('go')
        url.searchParams.delete('preview')
      }
      url.searchParams.delete('realtime')
      if (url.href === location.href) location.reload()
      else location.replace(url.href)
    }

    const back = () => choice ? showActions() : close()
    menu.oncancel = e => { e.preventDefault(); back() }
    // Capture before the story or a puzzle handles the key. Keep native
    // button activation and tab navigation working inside the modal.
    globalThis.addEventListener('keydown', e => {
      if (e.key === 'Escape' || e.code === 'Escape') {
        if (!this.active && (!getStory() || getStory().done || !doc.body.classList.contains('in'))) return
        e.preventDefault()
        e.stopImmediatePropagation()
        if (!e.repeat) this.active ? back() : open()
      } else if (this.active) {
        e.stopImmediatePropagation()
      }
    },true)
  }
}
