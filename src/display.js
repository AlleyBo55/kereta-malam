// Panel and narrow amber ticker have independent refresh rates. The very
// legible station name stays sharp even across a carriage full of straps.
const two = value => String(value).padStart(2, '0')
const white = '#f4f6ef', pale = '#b0c2cb', lime = '#43cc88', gold = '#ffd451'
const lastPanel = new WeakMap()

// Dream indices match Commute. The first glimpse lasts long enough to read
// from the aisle. Quantise the fade to the LCD's own 12 Hz refresh cadence.
function cardOpacity(dream) {
  if (!dream || (dream.x !== 3 && dream.x !== 6) || !(dream.y > 0)) return 0
  const t = dream.z % 11
  const f = Math.max(0, Math.min(1, (t-1.1)/1.65, (7.85-t)/1.55))
  return Math.round(24 * f*f*(3-2*f) * dream.y) / 24
}

function timeCard(c, opacity) {
  const ink = '#18232a', stamp = '#942b24', rule = '#817d6a'
  const line = (x,y,w,h,color) => { c.fillStyle = color; c.fillRect(x,y,w,h) }
  const print = (s,x,y,size,width,color = ink) => {
    c.font = 'bold ' + size + 'px "Courier New", monospace'
    c.fillStyle = color
    c.fillText(s,x,y,width)
  }
  c.save()
  c.globalAlpha = opacity
  c.textBaseline = 'alphabetic'
  c.textAlign = 'center'
  line(0,0,1024,276,'#ded8bb')
  line(0,0,1024,80,ink)
  print('OFFICE TIME CARD',264,56,47,465,'#f5ebd1')
  print('DATE',589,54,34,90,'#d7cead')
  print('TOMORROW',813,57,52,325,'#ff977e')
  for (const x of [284,645]) line(x,80,3,178,rule)
  line(23,144,978,3,rule)
  line(23,257,978,3,rule)
  print('NAME',154,129,38,221)
  print('CLOCK IN',465,129,38,326)
  print('CLOCK OUT',823,129,38,326)
  print('KAI',154,236,99,218)
  print('06:00',465,236,99,324)
  print('23:36',823,236,99,324,stamp)
  c.restore()
}

function panel(c, { clock, title, value, labels, progress, destination, speed, train, car }) {
  const route = Math.min(4, Math.max(0, progress))
  const active = Math.ceil(route)
  const rect = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h) }
  const dot = (x, y, r, color) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  const text = (str, x, y, px, width, color, align = 'left', weight = 700) => {
    c.font = weight + ' ' + px + 'px Arial, sans-serif'
    c.fillStyle = color
    c.textAlign = align
    c.fillText(str, x, y, width)
  }
  c.save()
  c.textBaseline = 'alphabetic'
  rect(0, 0, 1024, 276, '#081724')
  rect(0, 0, 1024, 54, '#00683f')
  dot(39, 27, 20, white)
  text('R', 39, 38, 30, 35, '#00683f', 'center')
  text('To', 75, 37, 25, 83, '#c2ead2', 'left', 500)
  text(destination, 168, 38, 32, 384, white)
  text(train, 799, 37, 25, 190, white, 'right')
  rect(825, 0, 199, 54, '#e8eee8')
  text(two(clock.getHours()) + ':' + two(clock.getMinutes()), 937, 40, 36, 103, '#102530', 'right')
  text('WIB', 948, 38, 19, 57, '#394c50')
  text(title, 27, 89, 27, 615, '#a3d9bd', 'left', 500)
  text(value, 24, 155, 70, 706, white)
  rect(755, 73, 2, 88, '#3d4b54')
  text('Car  ' + two(car), 991, 106, 30, 210, white, 'right')
  text(Math.round(speed) + ' km/h', 991, 148, 29, 210, pale, 'right', 500)
  rect(0, 179, 1024, 97, '#112432')
  // The segment ends at the edge of the LCD, as the service continues
  // beyond the player's stop. Pale commuter line, green travelled section.
  const spacing = 205, left = 101
  rect(0, 203, 1024, 8, '#607a7d')
  rect(0, 203, left + spacing * route, 8, lime)
  labels.forEach((name, i) => {
    const x = left + spacing * i, current = i === active
    dot(x, 207, current ? 16 : 11, current ? gold : i < active ? lime : pale)
    dot(x, 207, current ? 8 : 6, '#112432')
    text(name, x, 256, current ? 27 : 25, 192, current ? gold : i < active ? pale : white, 'center', current ? 700 : 500)
  })
  if (route % 1 > .11 && route % 1 < .87) {
    const x = left + spacing * route
    c.beginPath()
    c.moveTo(x + 10, 207)
    c.lineTo(x - 8, 197)
    c.lineTo(x - 8, 217)
    c.closePath()
    c.fillStyle = white
    c.fill()
  }
  c.restore()
}

export function drawDisplay(c, lx, info) {
  const { clock, title, value, labels, progress, destination, speed, train, led, car, time } = info
  const count = info.emptyCount
  const opacity = cardOpacity(info.dream)
  const key = count ? 'empty'+count : opacity === 1 ? 'card' : [clock.getHours(), clock.getMinutes(), title, value, labels.join(), Math.round(progress * 205), Math.ceil(progress), destination, Math.round(speed), train, car, opacity].join('|')
  const changed = lastPanel.get(c) !== key
  if (changed) {
    if (count) {
      c.save()
      c.fillStyle = '#04110e'
      c.fillRect(0,0,1024,276)
      c.fillStyle = count === 1 ? '#d2f3c1' : '#ff7440'
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.font = '700 244px monospace'
      c.fillText('0'+count,35,147)
      c.font = '700 100px monospace'
      c.fillText('PENUMPANG',375,145,620)
      c.restore()
    } else {
      if (opacity < 1) panel(c, info)
      if (opacity > 0) timeCard(c, opacity)
    }
    lastPanel.set(c, key)
  }

  lx.save()
  lx.fillStyle = '#0e0806'
  lx.fillRect(0, 0, 512, 80)
  lx.font = '700 52px "Courier New", monospace'
  lx.textAlign = 'left'
  lx.textBaseline = 'alphabetic'
  lx.fillStyle = '#ff6527'
  const str = led.trim() + '     '
  const span = Math.max(1, lx.measureText(str).width)
  if (count) lx.fillText('0'+count+' PENUMPANG',41,57,430)
  else for (let x = -Math.floor(time * 70 % span); x < 512; x += span) lx.fillText(str, x, 57)
  lx.fillStyle = '#1504019c'
  for (let x = 0; x < 512; x += 4) lx.fillRect(x, 0, 1, 80)
  for (let y = 0; y < 80; y += 4) lx.fillRect(0, y, 512, 1)
  lx.restore()
  return changed
}
