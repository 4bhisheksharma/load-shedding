import type { Evening } from './evening.ts'
import { box, dot, down, across, line, round, shape, type C, type RoomName, type Spot } from './house.ts'
import { clamp, lerp } from './kit/maths.ts'

/** Everything in the house that moves: the people, and the things that need electricity. */

export type Mood = 'calm' | 'happy' | 'oh' | 'tired'

interface Look {
  skin: string
  hair: string
  top: string
  trim: string
  style: 'boy' | 'girl' | 'mother' | 'father' | 'grandpa' | 'grandma'
  size: number
}

const looks = {
  boy: { skin: '#d9a06f', hair: '#2b1d18', top: '#5f9fc4', trim: '#f4efe2', style: 'boy', size: 0.86 },
  girl: { skin: '#d49a6a', hair: '#2a1b16', top: '#e2894f', trim: '#ffd98a', style: 'girl', size: 0.95 },
  mother: { skin: '#cf9464', hair: '#241712', top: '#b03a55', trim: '#f0c24a', style: 'mother', size: 1 },
  father: { skin: '#c98d5e', hair: '#221814', top: '#5d8068', trim: '#e9e2cf', style: 'father', size: 1.06 },
  grandpa: { skin: '#c48a5e', hair: '#e9e6e0', top: '#6b6f7c', trim: '#f4efe2', style: 'grandpa', size: 0.98 },
  grandma: { skin: '#cb9166', hair: '#dcd8d2', top: '#8c4a6e', trim: '#d8604a', style: 'grandma', size: 0.94 },
} satisfies Record<string, Look>

/** A person from the waist up, with the bottom of the picture at x, y. `look` turns the face from -1 (left) to 1 (right). */
function person(c: C, who: keyof typeof looks, x: number, y: number, mood: Mood, turn: number, time: number, hands: readonly Spot[] = []) {
  const { skin, hair, top, trim, style, size } = looks[who]
  const breath = Math.sin(time * 1.5 + x) * 0.35
  c.save()
  c.translate(x, y + breath * 0.5)
  c.scale(size, size)
  const s = (px: number, py: number): Spot => [(px - x) / size, (py - y - breath * 0.5) / size]
  const headY = -29 - breath * 0.4 + (mood === 'tired' ? 1.6 : 0)

  // Long hair goes behind the shoulders.
  if (style === 'girl') box(c, -7.4, headY - 2, 14.8, 17, hair, 5)
  if (style === 'mother') dot(c, -turn * 6.2, headY - 1.5, 4.4, hair)

  // Shoulders
  c.fillStyle = across(c, -12, 12, top, top)
  c.beginPath()
  c.moveTo(-11.5, 1)
  c.bezierCurveTo(-12.5, -14, -9, -19, 0, -19.4)
  c.bezierCurveTo(9, -19, 12.5, -14, 11.5, 1)
  c.fill()
  c.fillStyle = across(c, -2, 13, 'rgb(40 16 10 / 0)', 'rgb(40 16 10 / 0.2)')
  c.fill()
  box(c, -2.9, headY + 5, 5.8, 7.4, skin, 2)
  box(c, -2.9, headY + 6.6, 5.8, 2.4, 'rgb(90 40 20 / 0.24)', 1)
  if (style === 'boy' || style === 'father') {
    shape(c, [[-4.6, -19], [0, -14.6], [4.6, -19], [3, -20.4], [0, -17.4], [-3, -20.4]], trim)
    if (style === 'boy') shape(c, [[-1.3, -15.6], [1.3, -15.6], [1.8, -6], [0, -3.6], [-1.8, -6]], '#c4412e')
    else for (const at of [-11.6, -7, -2.4]) dot(c, 0, at, 0.6, trim)
  }
  if (style === 'girl') for (let i = 0; i < 9; i++) dot(c, -8 + (i % 5) * 4, -12 + Math.floor(i / 5) * 6, 0.9, trim)
  if (style === 'mother') {
    shape(c, [[-10.6, -13], [-5, -19.4], [11, -2], [11.4, 1], [4, 1]], '#d2566c')
    line(c, [[-10.4, -12.4], [4.4, 0.8]], trim, 1)
    line(c, [[-5.2, -19], [11.2, -1.4]], trim, 1)
  }
  if (style === 'grandpa') {
    shape(c, [[-11, 1], [-10.6, -13], [-4.6, -19], [-2.4, -9], [-2.8, 1]], '#4d525f')
    shape(c, [[11, 1], [10.6, -13], [4.6, -19], [2.4, -9], [2.8, 1]], '#434854')
    shape(c, [[-3.4, -19], [0, -11], [3.4, -19]], trim)
  }
  if (style === 'grandma') {
    c.fillStyle = trim
    c.beginPath()
    c.moveTo(-12.6, -2)
    c.bezierCurveTo(-13, -16, -8, -21.4, 0, -20)
    c.bezierCurveTo(8, -21.4, 13, -16, 12.6, -2)
    c.quadraticCurveTo(6, -8, 0, -12)
    c.quadraticCurveTo(-6, -8, -12.6, -2)
    c.fill()
    for (let i = 0; i < 6; i++) dot(c, -9 + i * 3.6, -13 + Math.abs(i - 2.5) * 1.6, 0.7, '#ffd98a')
  }

  // Head
  const hx = turn * 0.8
  dot(c, hx - 7.2, headY + 0.6, 1.7, skin, 2.1)
  dot(c, hx + 7.2, headY + 0.6, 1.7, skin, 2.1)
  dot(c, hx, headY, 7.5, skin, 8)
  c.save()
  c.beginPath()
  c.ellipse(hx, headY, 7.5, 8, 0, 0, Math.PI * 2)
  c.clip()
  dot(c, hx + 5, headY + 5, 9, round(c, hx + 6, headY + 6, 10, 'rgb(120 50 20 / 0.2)', 'rgb(120 50 20 / 0)'))
  c.restore()

  // Hair
  c.fillStyle = hair
  c.beginPath()
  if (style === 'grandpa') {
    c.ellipse(hx, headY - 1, 7.9, 8, 0, Math.PI * 0.98, Math.PI * 2.02)
    c.fill()
  } else if (style === 'boy' || style === 'father') {
    c.moveTo(hx - 7.9, headY + 0.4)
    c.bezierCurveTo(hx - 9, headY - 10, hx + 9, headY - 11.4, hx + 7.9, headY + 0.4)
    c.bezierCurveTo(hx + 7, headY - 3.6, hx + 5, headY - 4.8, hx + 1, headY - 4.6)
    c.bezierCurveTo(hx - 3, headY - 4.4, hx - 6.4, headY - 5.6, hx - 7.9, headY + 0.4)
    c.fill()
  } else {
    c.moveTo(hx - 8, headY + 2)
    c.bezierCurveTo(hx - 9.4, headY - 11, hx + 9.4, headY - 11, hx + 8, headY + 2)
    c.bezierCurveTo(hx + 7.4, headY - 3, hx + 4, headY - 5.6, hx, headY - 6)
    c.bezierCurveTo(hx - 4, headY - 5.6, hx - 7.4, headY - 3, hx - 8, headY + 2)
    c.fill()
  }
  if (style === 'girl') dot(c, hx + 6.4, headY - 5, 1.8, '#f2577a')
  if (style === 'grandpa') {
    // A Dhaka topi
    shape(c, [[hx - 8, headY - 3.4], [hx - 6.4, headY - 11], [hx + 4.6, headY - 12.6], [hx + 8.2, headY - 4]], '#c94a3c')
    for (let i = 0; i < 7; i++) shape(c, [[hx - 6.4 + i * 2.1, headY - 5.6 - i * 0.12], [hx - 5.3 + i * 2.1, headY - 8.4 - i * 0.16], [hx - 4.2 + i * 2.1, headY - 5.6 - i * 0.12]], i % 2 ? '#f0c24a' : '#f4efe2')
    line(c, [[hx - 7.8, headY - 3.8], [hx + 8, headY - 4.4]], '#8c2f26', 1)
  }
  if (style === 'mother' || style === 'grandma') dot(c, hx + turn * 1.6, headY - 3, 0.75, '#c4212f')

  // Face
  const fx = hx + turn * 2
  const blink = (time * 0.31 + x * 0.17) % 1 > 0.965
  const ink = '#33211a'
  const eyes = headY + 0.2
  for (const side of [-1, 1]) {
    const ex = fx + side * 2.8
    if (mood === 'happy') {
      c.strokeStyle = ink
      c.lineWidth = 0.8
      c.beginPath()
      c.arc(ex, eyes + 0.8, 1.35, Math.PI * 1.1, Math.PI * 1.9)
      c.stroke()
    } else if (blink || mood === 'tired') line(c, [[ex - 1.2, eyes + 0.3], [ex + 1.2, eyes + 0.3]], ink, 0.8)
    else dot(c, ex + turn * 0.3, eyes, 0.95, ink, mood === 'oh' ? 1.25 : 1.05)
    line(c, [[ex - 1.5, eyes - 2.7 - (mood === 'oh' ? 0.9 : 0)], [ex + 1.5, eyes - 2.8 - (mood === 'oh' ? 0.9 : 0)]], style === 'grandpa' || style === 'grandma' ? '#b9b2a8' : hair, 0.7)
    dot(c, ex + side * 1.4, eyes + 2.7, 1.5, 'rgb(214 84 60 / 0.2)', 1.1)
  }
  c.strokeStyle = ink
  c.lineWidth = 0.75
  c.lineCap = 'round'
  if (mood === 'happy') {
    c.fillStyle = '#7d2a22'
    c.beginPath()
    c.arc(fx, headY + 3.1, 2.3, 0.05, Math.PI - 0.05)
    c.fill()
    box(c, fx - 1.7, headY + 3.1, 3.4, 0.9, '#fff', 0.3)
  } else if (mood === 'oh') dot(c, fx, headY + 4.2, 1.15, '#7d2a22', 1.5)
  else {
    c.beginPath()
    if (mood === 'tired') c.arc(fx, headY + 5.4, 1.7, Math.PI * 1.15, Math.PI * 1.85)
    else c.arc(fx, headY + 2.7, 2, Math.PI * 0.2, Math.PI * 0.8)
    c.stroke()
  }
  if (style === 'father') {
    c.fillStyle = hair
    c.beginPath()
    c.ellipse(fx, headY + 2.6, 2.7, 0.8, 0, 0, Math.PI * 2)
    c.fill()
  }
  if (style === 'grandpa') dot(c, fx, headY + 2.6, 2.7, '#e9e6e0', 0.85)
  if (style === 'grandma' || style === 'grandpa') {
    c.strokeStyle = '#5b4a40'
    c.lineWidth = 0.55
    for (const side of [-1, 1]) {
      c.beginPath()
      c.arc(fx + side * 2.8, eyes, 2.1, 0, Math.PI * 2)
      c.stroke()
    }
    line(c, [[fx - 0.8, eyes], [fx + 0.8, eyes]], '#5b4a40', 0.55)
  }

  // Arms. On a good day they go up in the air.
  const arms: Spot[] = mood === 'happy' && hands.length < 3 ? [[-15.4, -34 + Math.sin(time * 11 + x) * 1.8], [15.4, -34 + Math.sin(time * 11 + x + 2) * 1.8]] : hands.map(([hx, hy]) => s(hx, hy))
  arms.forEach(([ax, ay], i) => {
    const side = i ? 1 : -1
    const from: Spot = [side * 9.6, -13]
    const elbow: Spot = ay < -20 ? [side * 14.8, -19] : [lerp(from[0], ax, 0.5) + side * 3.4, Math.max(from[1], ay) + 2.4]
    c.strokeStyle = style === 'mother' && !i ? '#d2566c' : top
    c.lineWidth = 5
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(...from)
    c.quadraticCurveTo(...elbow, lerp(elbow[0], ax, 0.72), lerp(elbow[1], ay, 0.72))
    c.stroke()
    line(c, [[lerp(elbow[0], ax, 0.7), lerp(elbow[1], ay, 0.7)], [ax, ay]], skin, 3.4)
    dot(c, ax, ay, 2.1, skin)
  })
  c.restore()
}

/** A wisp of steam or smoke. */
function wisps(c: C, x: number, y: number, time: number, colour: string, count = 3, tall = 20) {
  for (let i = 0; i < count; i++) {
    const t = (time * 0.36 + i / count) % 1
    const px = x + (i - (count - 1) / 2) * 5 + Math.sin(time * 1.4 + i * 2 + t * 5) * 2.6 * t
    const r = 2 + t * 5
    dot(c, px, y - t * tall, r, round(c, px, y - t * tall, r, `rgb(${colour} / ${0.42 * Math.sin(t * Math.PI)})`, `rgb(${colour} / 0)`))
  }
}

export interface Now {
  evening: Evening
  time: number
  mood: Mood
  /** Seconds since the fuse was last pushed up. */
  still: boolean
}

export const candle = (c: C, [x, y]: Spot, time: number, left = 1, lit = true) => {
  const tall = 4 + left * 7
  box(c, x - 3.6, y - 0.8, 7.2, 1.6, '#b9c1c5', 0.8)
  box(c, x - 1.3, y - tall, 2.6, tall, across(c, x - 1.3, x + 1.3, '#fffaf0', '#e8d9bc'), 0.7)
  if (!lit) return
  const lean = Math.sin(time * 7 + x) * 0.5 + Math.sin(time * 17) * 0.24
  c.fillStyle = round(c, x, y - tall - 2.4, 4.4, '#fffbe6', '#ffd257', '#ff9a2e')
  c.beginPath()
  c.moveTo(x + lean * 1.6, y - tall - 7.2)
  c.quadraticCurveTo(x + 2.4 + lean, y - tall - 2, x, y - tall - 0.3)
  c.quadraticCurveTo(x - 2.4 + lean, y - tall - 2, x + lean * 1.6, y - tall - 7.2)
  c.fill()
}

type Paint = (c: C, now: Now) => void

const show = (evening: Evening, thing: Parameters<Evening['runs']>[0]) => ({ job: evening.jobs[thing], runs: evening.runs(thing) })

export const actors: Record<RoomName, Paint> = {
  study(c, { evening, time, mood, still }) {
    const t = still ? 0 : time
    const lamp = show(evening, 'homework')
    const pc = show(evening, 'computer')
    const writing = lamp.runs || evening.candle
    person(c, 'boy', 99, 81, mood === 'calm' && !writing && lamp.job && !lamp.job.done ? 'tired' : mood, writing ? 0.2 : -0.4, t, [[90, 78.6], [103 + (writing ? Math.sin(t * 9) * 1.5 : 0), 78.4 + (writing ? Math.cos(t * 13) * 0.4 : 0)]])
    if (lamp.job) {
      // The lamp, bent over the book
      dot(c, 74, 79.6, 6.4, '#8e3427', 1.6)
      line(c, [[74, 79], [70.6, 66], [79, 55]], '#c9d1d4', 1.5)
      shape(c, [[76, 52], [83, 53.4], [91, 64], [77, 66]], across(c, 76, 91, '#e0634c', '#a83c2c'))
      dot(c, 84, 65, 7.2, lamp.runs ? '#fff6cf' : '#7f3528', 1.7)
    }
    if (pc.job) {
      const { runs, job } = pc
      box(c, 143, 75, 10, 5, '#3a4247')
      box(c, 138, 78.6, 20, 1.6, '#4a5358', 0.8)
      box(c, 129, 50, 38, 26, '#2b3236', 1.8)
      box(c, 131, 52, 34, 21.4, runs ? down(c, 52, 73, '#eaf4f8', '#cfe3ec') : down(c, 52, 73, '#1c2226', '#0e1315'), 0.8)
      if (runs) {
        box(c, 131, 52, 34, 3, '#4d86a8', 0.6)
        const lines = job.level * 6
        for (let i = 0; i < 6; i++) {
          const long = clamp(lines - i) * (i % 3 === 2 ? 16 : 27)
          if (long) box(c, 134, 57 + i * 2.6, long, 1.3, '#5b7685', 0.4)
        }
        if (Math.floor(time * 2) % 2) box(c, 134 + clamp(lines % 1) * 27, 57 + Math.min(5, Math.floor(lines)) * 2.6 - 0.3, 0.8, 2, '#d2553b')
      } else shape(c, [[133, 53], [148, 53], [139, 72], [133, 72]], 'rgb(255 255 255 / 0.05)')
      box(c, 134, 78.8, 26, 1.8, '#dfe4e6', 0.6)
      person(c, 'girl', 178, 82, mood === 'calm' && !runs && !job.done ? 'tired' : mood, -0.9, t + 3, [[159 + (runs ? Math.sin(t * 15) : 0), 78.6], [164 + (runs ? Math.cos(t * 12) : 0), 79]])
    } else person(c, 'girl', 160, 82, mood, -0.4, t + 3, [[151, 79], [166, 79]])
  },

  bedroom(c, { evening, time, mood, still }) {
    const t = still ? 0 : time
    const phone = show(evening, 'phone')
    const iron = show(evening, 'iron')
    // The cat has the best place in the house.
    const purr = Math.sin(t * 1.7) * 0.5
    c.fillStyle = '#e8a860'
    c.beginPath()
    c.ellipse(64, 83 - purr * 0.4, 12, 6.4 + purr * 0.4, 0, 0, Math.PI * 2)
    c.fill()
    dot(c, 53, 80, 5.2, '#e8a860')
    shape(c, [[49, 77], [49.4, 71.6], [53, 75.4]], '#e8a860')
    shape(c, [[53.6, 75.4], [57.4, 72], [57.4, 77.4]], '#e8a860')
    for (const x of [59, 63.4, 67.8]) line(c, [[x, 77.6], [x + 1, 81.4]], '#c77f3c', 1.2)
    line(c, [[50.4, 80], [52, 80.5]], '#5b3520', 0.6)
    line(c, [[53.8, 80.5], [55.4, 80]], '#5b3520', 0.6)
    c.strokeStyle = '#e8a860'
    c.lineWidth = 3
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(74, 86)
    c.quadraticCurveTo(78, 90 + purr, 66, 89.4)
    c.stroke()

    if (phone.job) {
      c.strokeStyle = '#4a3a30'
      c.lineWidth = 0.8
      c.beginPath()
      c.moveTo(115.6, 73.6)
      c.bezierCurveTo(124, 80, 116, 89, 107, 87.4)
      c.stroke()
      c.save()
      c.translate(106, 88)
      c.rotate(-0.1)
      box(c, -6, -20, 12, 20, '#23282b', 2)
      box(c, -4.8, -18, 9.6, 15.4, phone.runs || phone.job.done ? '#123a34' : '#171c1f', 0.8)
      box(c, -2.8, -14.4, 5.6, 9.4, 'rgb(255 255 255 / 0.22)', 0.8)
      box(c, -1.2, -15.6, 2.4, 1.2, 'rgb(255 255 255 / 0.22)', 0.3)
      const full = Math.max(0.06, phone.job.level) * 8.4
      box(c, -2.3, -5.5 - full, 4.6, full, phone.job.level > 0.25 ? '#63d98a' : '#ff6a4d', 0.5)
      if (phone.runs && Math.sin(t * 5) > -0.2) shape(c, [[0.8, -13], [-1.7, -9], [-0.2, -9], [-0.8, -6], [1.8, -10.2], [0.2, -10.2]], '#fff')
      c.restore()
    }

    if (iron.job) {
      const { runs, job } = iron
      const glide = runs && !job.done ? Math.sin(t * 2.6) * 9 : -10
      person(c, 'father', 160, 86, mood, 0.2, t + 1, [[146, 82], [160 + glide, 77]])
      if (!job.done || job.on) {
        // The school shirt, a little crumpled until it isn't.
        c.fillStyle = evening.smoke > 0.4 ? '#c9b08c' : '#cfe6f2'
        c.beginPath()
        c.moveTo(138, 85.4)
        c.quadraticCurveTo(140, 81.6 - (1 - job.level) * 1.8, 150, 82.6)
        c.quadraticCurveTo(160, 80.4 + job.level * 2, 172, 82.4)
        c.quadraticCurveTo(182, 81.6 - (1 - job.level) * 2, 186, 85.4)
        c.fill()
        line(c, [[140, 85], [185, 85]], '#8fb6ca', 0.7)
        if (evening.smoke > 0) wisps(c, 160 + glide, 76, t * 2, '90 80 76', 4, 30)
      }
      const ix = 160 + glide
      const flat = job.on || !job.done
      if (flat) {
        shape(c, [[ix - 10, 82.4], [ix - 6, 76.4], [ix + 7, 76.4], [ix + 8.6, 82.4]], '#4d86a8')
        box(c, ix - 10.4, 81.6, 19.4, 1.8, '#c9d1d4', 0.6)
        c.strokeStyle = '#23282b'
        c.lineWidth = 2.2
        c.beginPath()
        c.moveTo(ix - 4, 76)
        c.quadraticCurveTo(ix, 70.6, ix + 6, 75.4)
        c.stroke()
        dot(c, ix + 4.6, 79, 0.9, runs ? '#ff5a3c' : '#2b3a42')
        if (runs && !job.done) wisps(c, ix - 6, 78, t * 1.6, '255 255 255', 3, 16)
      }
      if (job.done) hanger(c, 156)
    }
    else {
      person(c, 'father', 160, 86, mood, -0.3, t + 1, [[150, 84], [170, 84]])
      hanger(c, 156)
    }
  },

  living(c, { evening, time, mood, still }) {
    const t = still ? 0 : time
    const tv = show(evening, 'match')
    const battery = evening.jobs.battery
    const watching = tv.runs
    person(c, 'grandma', 70, 98, mood, watching ? 0.9 : 0.4, t + 5, [[64, 96], [77, 96]])
    person(c, 'grandpa', 101, 98, mood, watching ? 0.9 : -0.3, t + 7, [[95, 96], [108, 95]])
    // Tea on a low table
    box(c, 70, 109, 32, 2.6, '#a97650', 0.8)
    for (const x of [73, 97]) box(c, x, 111, 2, 9, '#7b4d30')
    for (const x of [79, 90]) {
      box(c, x - 2.4, 103, 4.8, 6, 'rgb(255 255 255 / 0.5)', 0.8)
      box(c, x - 2, 104.6, 4, 4.2, '#b9743c', 0.6)
      wisps(c, x, 102, t * 0.8 + x, '255 255 255', 1, 11)
    }
    // Television
    box(c, 158, 87, 10, 5, '#23282b')
    box(c, 139, 56, 48, 32, '#23282b', 1.8)
    c.save()
    c.beginPath()
    c.rect(141, 58, 44, 27)
    c.clip()
    if (!watching) {
      box(c, 141, 58, 44, 27, down(c, 58, 85, '#20282c', '#0e1315'))
      shape(c, [[143, 58], [160, 58], [148, 85], [141, 85]], 'rgb(255 255 255 / 0.05)')
    } else pitch(c, evening, t)
    c.restore()
    if (tv.job) dot(c, 183, 86.6, 0.7, watching ? '#63d98a' : '#ff5a3c')
    // The battery, under its inverter
    if (battery) {
      box(c, 10, 66, 24, 18, down(c, 66, 84, '#eef0ec', '#c3c9c6'), 1.4)
      box(c, 13, 69, 18, 5, '#22302c', 0.6)
      for (let i = 0; i < 5; i++) box(c, 14 + i * 3.4, 70, 2.6, 3, battery.level * 5 > i ? (battery.level > 0.3 ? '#63d98a' : '#ffb84d') : '#3a4a45', 0.3)
      dot(c, 16, 79, 1.2, evening.runs('battery') && Math.sin(t * 6) > 0 ? '#63d98a' : '#5b6a64')
      dot(c, 21, 79, 1.2, evening.source === 'battery' ? '#ffb84d' : '#5b6a64')
      line(c, [[17, 84], [17, 96]], '#c4412e', 1.2)
      line(c, [[27, 84], [27, 96]], '#23282b', 1.2)
      box(c, 9, 96, 27, 21, down(c, 96, 117, '#3b4a52', '#232c31'), 1.6)
      for (let i = 0; i < 6; i++) box(c, 11 + i * 3.9, 99, 2.4, 14, 'rgb(255 255 255 / 0.07)', 1)
      box(c, 14, 94, 5, 2.6, '#c4412e', 0.4)
      box(c, 25, 94, 5, 2.6, '#8d979c', 0.4)
    }
  },

  kitchen(c, { evening, time, mood, still }) {
    const t = still ? 0 : time
    const rice = show(evening, 'rice')
    const fridge = show(evening, 'fridge')
    person(c, 'mother', 160, 82, mood, -0.6, t + 2, [[140, 65 + Math.sin(t * 2.4) * 1.4], [171, 78]])
    line(c, [[140, 65 + Math.sin(t * 2.4) * 1.4], [130 + Math.sin(t * 2.4) * 2.4, 70]], '#a9754c', 1.6)
    wisps(c, 126, 64, t * 0.9, '255 255 255', 2, 16)
    if (rice.job) {
      const { runs, job } = rice
      const shake = runs ? Math.sin(t * 38) * 0.18 : 0
      c.save()
      c.translate(shake, 0)
      box(c, 68, 62.4, 27, 18, across(c, 68, 95, '#fbfaf5', '#d6d2c8'), 5)
      box(c, 68, 72, 27, 5, '#c4412e')
      c.fillStyle = 'rgb(214 228 232 / 0.86)'
      c.beginPath()
      c.ellipse(81.5, 62.8, 13, 6.4 + (runs ? Math.abs(Math.sin(t * 7)) * 0.5 : 0), 0, Math.PI, 0)
      c.fill()
      dot(c, 81.5, 56, 1.8, '#23282b')
      box(c, 66, 68, 3, 4, '#23282b', 1)
      box(c, 94, 68, 3, 4, '#23282b', 1)
      box(c, 76, 73, 11, 3, '#7d2a22', 0.8)
      dot(c, 79, 74.5, 0.9, runs ? '#ffd257' : '#5b241d')
      dot(c, 84, 74.5, 0.9, job.done ? '#63d98a' : '#5b241d')
      c.restore()
      if (runs || job.done) wisps(c, 81.5, 55, t * (runs ? 1.4 : 0.6), '255 255 255', runs ? 4 : 2, 24)
    }
    // The fridge
    const { job } = fridge
    box(c, 10, 38, 34, 77, across(c, 10, 44, '#f4f6f6', '#c3ccd0'), 3)
    box(c, 10, 64, 34, 1.4, 'rgb(40 60 70 / 0.35)')
    box(c, 13, 50, 2, 10, '#8d979c', 1)
    box(c, 13, 70, 2, 16, '#8d979c', 1)
    box(c, 12, 115, 5, 2.6, '#23282b')
    box(c, 37, 115, 5, 2.6, '#23282b')
    for (const [x, y, colour] of [[32, 74, '#f2b84a'], [36, 80, '#c4412e'], [31, 84, '#4d86a8']] as const) dot(c, x, y, 1.7, colour)
    box(c, 23, 44, 13, 11, '#fbf5e6', 0.4)
    dot(c, 29.5, 49, 2.6, '#f2b84a')
    if (job) {
      // A thermometer: blue is good.
      const cold = job.level
      box(c, 21, 92, 18, 5.6, '#22302c', 1)
      box(c, 22, 93, 16 * Math.max(0.04, cold), 3.6, cold > 0.5 ? '#6ec8f0' : cold > 0.25 ? '#ffb84d' : '#ff5a3c', 0.6)
      if (cold < 0.45) {
        dot(c, 26, 118.4, (0.45 - cold) * 32, 'rgb(150 205 226 / 0.7)', (0.45 - cold) * 5)
        const drop = (t * 0.9) % 1
        dot(c, 17, 112 + drop * 6, 0.9, '#a6d9ec', 1.3)
      }
    }
  },

  door(c, { evening, time, mood, still }) {
    const t = still ? 0 : time
    // The main fuse
    line(c, [[102, 0], [102, 36]], '#4a4440', 2)
    line(c, [[106, 0], [106, 36]], '#6a625c', 1.3)
    box(c, 87, 35, 34, 34, down(c, 35, 69, '#c3ccd0', '#8f9ba0'), 2)
    box(c, 90, 38, 28, 28, '#2b3438', 1.2)
    for (const i of [0, 1, 2]) {
      box(c, 92 + i * 8.4, 42, 7, 20, '#e9ede9', 0.8)
      const up = !evening.blown
      box(c, 93.4 + i * 8.4, up ? 45 : 52, 4.2, 7, up ? '#3d7c62' : '#d2452f', 0.8)
    }
    dot(c, 116, 40, 1, evening.source ? '#63d98a' : '#7d2a22')
    if (evening.heat > 0.02) {
      const g = round(c, 104, 52, 26, `rgb(255 90 50 / ${evening.heat * 0.6})`, 'rgb(255 90 50 / 0)')
      dot(c, 104, 52, 26, g)
    }
    if (evening.blown) wisps(c, 104, 36, t * 1.5, '80 76 74', 4, 26)
    // The dog hears the lights come back before anybody.
    const up = mood === 'happy' || mood === 'oh'
    const wag = mood === 'happy' ? Math.sin(t * 16) * 5 : Math.sin(t * 1.3) * 0.8
    c.strokeStyle = '#b9824f'
    c.lineWidth = 3
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(120, 113)
    c.quadraticCurveTo(128, 110 - (up ? 5 : 0), 129 + wag, up ? 101 : 113)
    c.stroke()
    dot(c, 108, 112, 14, '#c8935e', 6.4 + Math.sin(t * 1.6) * 0.3)
    dot(c, 108, 114.4, 10, '#e4bd8f', 3.4)
    const hy = up ? 99 : 109
    dot(c, 94, hy, 6.6, '#c8935e', 6)
    dot(c, 88.6, hy + 2, 3.6, '#e4bd8f', 2.7)
    dot(c, 85.8, hy + 1, 1.3, '#33211a')
    shape(c, up ? [[95, hy - 4], [97, hy - 10], [100, hy - 3]] : [[95, hy - 3], [101, hy - 3], [100, hy + 4]], '#8f5f38')
    if (up) dot(c, 92, hy - 1.4, 0.9, '#33211a')
    else line(c, [[91, hy - 0.8], [93.4, hy - 0.4]], '#33211a', 0.7)
    if (up) line(c, [[97, hy + 4], [100, 110]], '#c8935e', 7)
  },

  pump(c, { evening, time, still }) {
    const t = still ? 0 : time
    const water = show(evening, 'water')
    // The tap drips for ever.
    const drip = (t * 0.7) % 1
    if (drip < 0.62) dot(c, 58.2, 79 + (drip / 0.62) ** 2 * 19, 0.9, '#a6d9ec', 1.4)
    else {
      c.save()
      c.beginPath()
      c.ellipse(52, 99, (drip - 0.62) * 18, (drip - 0.62) * 3, 0, 0, 7)
      c.strokeStyle = `rgb(255 255 255 / ${1 - drip})`
      c.lineWidth = 0.6
      c.stroke()
      c.restore()
    }
    const { runs } = water
    const shake = runs ? Math.sin(t * 44) * 0.35 : 0
    c.save()
    c.translate(shake, 0)
    box(c, 72, 113, 52, 4, '#4a5358', 0.8)
    box(c, 76, 95, 28, 18, down(c, 95, 113, '#5aa0c8', '#2c6388'), 4)
    for (let i = 0; i < 6; i++) box(c, 80 + i * 3.8, 95.6, 1.2, 16.6, 'rgb(12 40 60 / 0.34)')
    box(c, 70, 97, 7, 14, '#23485e', 2)
    c.save()
    c.translate(73.4, 104)
    c.rotate(runs ? t * 24 : 0.4)
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2)
      box(c, -0.6, 0, 1.2, 5, '#9fc4d6', 0.5)
    }
    c.restore()
    box(c, 84, 91, 12, 5, '#d8604a', 1)
    dot(c, 112, 104, 9.4, round(c, 109, 100, 14, '#6fb2d6', '#2c6388'))
    dot(c, 112, 104, 4, '#23485e')
    box(c, 119, 96, 8, 4.4, '#8d979c', 0.8)
    c.restore()
    // A gauge that shows how full the tank is.
    if (water.job) {
      box(c, 142, 26, 12, 40, '#e9ede9', 2.4)
      box(c, 144.4, 29, 7.2, 34, '#233a44', 1.4)
      const full = 34 * water.job.level
      box(c, 144.4, 63 - full, 7.2, full, '#5fb6e0', 1.2)
      for (let i = 1; i < 4; i++) box(c, 144.4, 29 + i * 8.5, 3, 0.7, 'rgb(255 255 255 / 0.6)')
    }
  },
}

function hanger(c: C, x: number) {
  line(c, [[x, 16], [x, 20], [x - 9, 25], [x + 9, 25], [x, 20]], '#8d99a0', 0.8)
  shape(c, [[x - 10, 25], [x - 4, 22.4], [x, 25.4], [x + 4, 22.4], [x + 10, 25], [x + 14, 36], [x + 9.6, 38], [x + 8, 32], [x + 8.4, 50], [x - 8.4, 50], [x - 8, 32], [x - 9.6, 38], [x - 14, 36]], '#cfe6f2')
  shape(c, [[x - 1.3, 26], [x + 1.3, 26], [x + 1.8, 39], [x, 41.4], [x - 1.8, 39]], '#c4412e')
  line(c, [[x + 4, 34], [x + 7, 34]], '#8fb6ca', 0.8)
}

/** Football, or whatever comes on before it. */
function pitch(c: C, evening: Evening, t: number) {
  const { match } = evening.plan
  if (!match || evening.now < match[0]) {
    box(c, 141, 58, 44, 27, down(c, 58, 85, '#e98a4f', '#c4523f'))
    dot(c, 163 + Math.sin(t) * 3, 70, 8, '#ffd257')
    box(c, 141, 79, 44, 6, '#2b3a55')
    for (let i = 0; i < 3; i++) box(c, 143 + ((i * 17 - t * 9) % 51 + 51) % 51 - 4, 81, 12, 2, '#fff4d8', 0.6)
    return
  }
  for (let i = 0; i < 6; i++) box(c, 141 + i * 7.4, 58, 7.6, 27, i % 2 ? '#4f9b4f' : '#458c47')
  line(c, [[163, 58], [163, 85]], 'rgb(255 255 255 / 0.7)', 0.6)
  c.strokeStyle = 'rgb(255 255 255 / 0.7)'
  c.lineWidth = 0.6
  c.beginPath()
  c.ellipse(163, 71.5, 5, 5, 0, 0, 7)
  c.stroke()
  for (let i = 0; i < 10; i++) {
    const [x, y] = [163 + Math.sin(t * 0.5 + i * 1.9) * 18 + Math.sin(t * 1.3 + i) * 2, 71.5 + Math.cos(t * 0.43 + i * 2.7) * 9.5]
    box(c, x - 0.8, y - 1.6, 1.6, 2.4, i % 2 ? '#d2452f' : '#f4f6f6', 0.5)
    dot(c, x, y - 2.2, 0.8, '#7a5233')
  }
  dot(c, 163 + Math.sin(t * 1.1) * 17, 71.5 + Math.sin(t * 1.7) * 9, 0.8, '#fff')
  box(c, 142.4, 59.4, 13, 3.4, 'rgb(20 26 30 / 0.7)', 0.6)
}
