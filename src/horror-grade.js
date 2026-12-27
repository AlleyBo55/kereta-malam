import { MathUtils } from 'three'

// Late-1990s Japanese horror. These values are for the night camera's
// display curve, after lamp rolloff and before the grain and wet glass.
// Each row holds shadow RGB, lamp RGB, desaturation, contrast, grain,
// black lift, white compression and protection for warm colors.
const stock = {
  train:   [-.041, .005,-.009,  -.026,.004,-.051,  .365,.018,1.77,  .019,.074,.42],
  water:   [-.056, .004, .032,  -.056,.013,-.014,  .390,.013,1.69,  .018,.079,.44],
  ghost:   [-.054, .000,-.019,  -.040,.005,-.074,  .570,.036,1.94,  .015,.097,.37],
  glass:   [-.037,-.005, .006,  -.040,.004,-.030,  .520,.024,1.94,  .018,.084,.41],
  blood:   [-.042,-.013,-.019,  -.011,.002,-.051,  .590,.077,2.02,  .013,.080,.74],
  crowd:   [-.044, .000,-.031,  -.012,.015,-.080,  .490,.012,1.91,  .021,.089,.39],
  office:  [-.018, .004,-.003,   .039,.017,-.048,  .216,.002,1.51,  .017,.046,.54],
  outside: [-.014, .001, .000,   .025,.011,-.028,  .140,.015,1.31,  .011,.018,.63]
}
const { smoothstep } = MathUtils
const blend = (a,b,t) => a+(b-a)*t

// Use the same uniforms on all devices. The shader never changes at a cut.
export function applyHorrorGrade(u,n) {
  const a = stock.train
  let b = a, t = 0
  // The office remains visible through the first half of the exit blink,
  // even when the train has already reached Sudimara.
  if (u.lens.value.w) {
    b = stock.office
    t = 1
  } else if (n.home) {
    b = stock.outside
    t = smoothstep(n.me.x,.51,2.72)
  } else if (!n.wait && !n.puzzle && n.started) {
    // Follow visible events so the next car never gives itself away.
    switch (n.kind) {
      case 'flood':
        b = stock.water
        t = smoothstep(n.wade || 0,0,1)
        break
      case 'shadow':
        b = stock.ghost
        t = n.revealed && !n.walker?.guide ? 1 : 0
        break
      case 'glass':
        b = stock.glass
        t = n.ctx.dream.value.y
        break
      case 'blood':
        b = stock.blood
        t = n.ctx.dream.value.y
        if (n.pocong?.anchor.visible && n.garpit?.given) t *= .32
        break
      case 'crowd':
        b = stock.crowd
        t = smoothstep(n.crowd?.time || 0,.87,1.91)
        if (n.crowd?.vanished) t *= 1-smoothstep(n.glassTime || 0,0,1.1)
        break
    }
  }
  u.shadowTint.value.set(blend(a[0],b[0],t),blend(a[1],b[1],t),blend(a[2],b[2],t))
  u.lampTint.value.set(blend(a[3],b[3],t),blend(a[4],b[4],t),blend(a[5],b[5],t))
  u.printControls.value.set(1,blend(a[6],b[6],t),blend(a[7],b[7],t),blend(a[8],b[8],t))
  u.density.value.set(blend(a[9],b[9],t),blend(a[10],b[10],t),blend(a[11],b[11],t))
}
