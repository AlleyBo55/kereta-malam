import './tape.css'

// Keep the recorder state current without drawing light bands over the ride.
export function updateTape(night, story) {
  if (!story || !night || night.wait || story.done) return
  const data = document.body.dataset
  const { snd } = night
  const audio = !snd.c ? 'locked' : snd.on ? 'on' : 'off'
  if (audio !== data.audio) data.audio = audio
  if (night.emptyCount && !data.emptyAisle) data.emptyAisle = 'true'
  else if (!night.emptyCount && data.emptyAisle) delete data.emptyAisle
}
