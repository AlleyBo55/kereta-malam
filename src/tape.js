import './tape.css'

// Clock and signal follow the scene clock. Pausing or reading a thought
// holds the frame. Leave the picture clean until Kai can see the anomaly.
export function updateTape(night, story) {
  if (!story || !night || night.wait || story.done) return
  const data = document.body.dataset
  const { kind, age, walker, scareAge, shock, snd } = night
  const audio = !snd.c ? 'locked' : snd.on ? 'on' : 'off'
  if (audio !== data.audio) data.audio = audio
  if (night.emptyCount && !data.emptyAisle) data.emptyAisle = 'true'
  else if (!night.emptyCount && data.emptyAisle) delete data.emptyAisle

  let signal = 'clean'
  if (!night.calm && !night.puzzle && !night.complete) {
    if (age-walker?.closeAt < .47) signal = 'rush'
    else if (night.crowd?.blink > .3) signal='slip'
    else if (shock && age - shock.start < .86) signal = 'slip'
    else if (scareAge > 0 && (kind === 'rooms' || kind === 'blackout')) signal = 'drift'
  }
  if (signal !== data.tape) data.tape = signal
}
