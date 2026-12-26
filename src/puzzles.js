import { questions } from './js-questions.js'

function shuffle(values) {
  const choices = [...values]
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i+1))
    ;[choices[i],choices[j]] = [choices[j],choices[i]]
  }
  return choices
}

export function makePuzzle(cleared, question) {
  const base = { input:[], errors:0 }
  if (cleared === 3) {
    const answer = ['Kebayoran','Pondok Ranji','Jurangmangu']
    // Both decoys are real stops on this line, beyond Kai's destination.
    const choices = shuffle([...answer,'Rawa Buntu','Serpong'])
    return { ...base, id:'route', title:'Three missing stops',
      blurb:'Choose the three stops between Palmerah and Sudimara in the order you pass them. Check your ticket for a clue.',
      clue:'PALMERAH   →   ?   ?   ?   →   SUDIMARA',
      choices, answer, unique:true,
      hint:'Kebayoran comes first. Rawa Buntu and Serpong are past Sudimara.' }
  }
  if (cleared === 5) {
    // Ranked runs use the server's index. Previews and offline rides draw locally.
    question ??= Math.floor(Math.random()*questions.length)
    const item = questions[question]
    return { ...base, id:'javascript', question, title:'What does this code print?',
      blurb:'Kai’s work laptop is at home. So why is his code on the train door?',
      clue:item.code, choices:shuffle(item.choices), answer:[item.answer], hint:item.hint }
  }
  if (cleared === 6) return { ...base, id:'clock', title:'You forgot to clock out',
    blurb:'The time clock from your office is bolted to the door. Tomorrow’s card is already stamped. What time did you leave Palmerah tonight? Enter four digits.',
    clue:'KEBAYORAN    23:42\n6 MINUTES AFTER DEPARTURE',
    choices:[...'1234567890'], answer:[...'2336'], hint:'Subtract six minutes from 23:42. Enter the hour, then the minutes.' }
  return null
}
