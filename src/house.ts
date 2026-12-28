import { between, lerp, pick, seeded, type Random } from './kit/maths.ts'

/** The inside of the house. Every room is 200 units wide and 130 high, with the floor in its bottom 26. */
export const ROOM = { wide: 200, high: 130, floor: 104 }

export type C = CanvasRenderingContext2D
export type Spot = readonly [x: number, y: number]
export type RoomName = 'study' | 'bedroom' | 'living' | 'kitchen' | 'door' | 'pump'

export function box(c: C, x: number, y: number, w: number, h: number, fill: string | CanvasGradient, r = 0) {
  c.fillStyle = fill
  if (!r) return c.fillRect(x, y, w, h)
  const k = Math.min(r, w / 2, h / 2)
  c.beginPath()
  c.moveTo(x + k, y)
  c.arcTo(x + w, y, x + w, y + h, k)
  c.arcTo(x + w, y + h, x, y + h, k)
  c.arcTo(x, y + h, x, y, k)
  c.arcTo(x, y, x + w, y, k)
  c.fill()
}
export function shape(c: C, points: readonly Spot[], fill: string | CanvasGradient) {
  c.fillStyle = fill
  c.beginPath()
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.fill()
}
export function line(c: C, points: readonly Spot[], colour: string, width: number) {
  c.strokeStyle = colour
  c.lineWidth = width
  c.lineCap = c.lineJoin = 'round'
  c.beginPath()
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.stroke()
}
export function dot(c: C, x: number, y: number, r: number, fill: string | CanvasGradient, tall = r) {
  c.fillStyle = fill
  c.beginPath()
  c.ellipse(x, y, r, tall, 0, 0, Math.PI * 2)
  c.fill()
}
export function down(c: C, y: number, y2: number, ...stops: string[]) {
  const g = c.createLinearGradient(0, y, 0, y2)
  stops.forEach((stop, i) => g.addColorStop(i / (stops.length - 1), stop))
  return g
}
export function across(c: C, x: number, x2: number, ...stops: string[]) {
  const g = c.createLinearGradient(x, 0, x2, 0)
  stops.forEach((stop, i) => g.addColorStop(i / (stops.length - 1), stop))
  return g
}
export function round(c: C, x: number, y: number, r: number, ...stops: string[]) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  stops.forEach((stop, i) => g.addColorStop(i / (stops.length - 1), stop))
  return g
}

/** The soft shadow under something that stands on the floor. */
function shade(c: C, x: number, y: number, w: number, strong = 0.34) {
  c.save()
  c.translate(x, y)
  c.scale(1, 0.16)
  dot(c, 0, 0, w, round(c, 0, 0, w, `rgb(30 14 8 / ${strong})`, `rgb(30 14 8 / ${strong * 0.6})`, 'rgb(30 14 8 / 0)'))
  c.restore()
}

/** Fine streaks, for wood. */
function grain(c: C, random: Random, x: number, y: number, w: number, h: number, colour = '60 30 14', upright = false) {
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  const count = Math.round((upright ? w : h) * 1.3)
  for (let i = 0; i < count; i++) {
    c.strokeStyle = `rgb(${colour} / ${between(random, 0.04, 0.16)})`
    c.lineWidth = between(random, 0.2, 0.6)
    c.beginPath()
    if (upright) {
      const at = x + random() * w
      c.moveTo(at, y)
      c.bezierCurveTo(at + between(random, -1, 1), y + h / 3, at + between(random, -1, 1), y + (h * 2) / 3, at, y + h)
    } else {
      const at = y + random() * h
      c.moveTo(x, at)
      c.bezierCurveTo(x + w / 3, at + between(random, -0.6, 0.6), x + (w * 2) / 3, at + between(random, -0.6, 0.6), x + w, at)
    }
    c.stroke()
  }
  c.restore()
}

/** Two colours of paint, the lower one where hands and chairs touch, and a floor. */
function room(c: C, random: Random, top: [string, string], low: [string, string], floor: [string, string], line_ = '#fff8ea') {
  const { wide, floor: ground, high } = ROOM
  box(c, 0, 0, wide, 66, down(c, 0, 66, ...top))
  box(c, 0, 66, wide, ground - 66, down(c, 66, ground, ...low))
  box(c, 0, 65, wide, 1.6, line_)
  // Old plaster is never one even colour.
  for (let i = 0; i < 26; i++) {
    const [x, y, r] = [random() * wide, random() * ground, between(random, 8, 26)]
    dot(c, x, y, r, round(c, x, y, r, random() < 0.5 ? 'rgb(255 255 255 / 0.07)' : 'rgb(60 30 10 / 0.05)', 'rgb(255 255 255 / 0)'))
  }
  box(c, 0, ground - 3.4, wide, 3.6, 'rgb(70 36 20 / 0.5)')
  box(c, 0, ground, wide, high - ground, down(c, ground, high, ...floor))
  for (let i = 0; i <= 10; i++) line(c, [[i * 20 + (100 - i * 20) * 0.12, ground], [i * 20, high]], 'rgb(50 24 12 / 0.2)', 0.5)
  line(c, [[0, ground + 7], [wide, ground + 7]], 'rgb(50 24 12 / 0.12)', 0.4)
  line(c, [[0, ground + 15], [wide, ground + 15]], 'rgb(50 24 12 / 0.14)', 0.5)
  box(c, 0, 0, wide, 12, down(c, 0, 12, 'rgb(40 18 10 / 0.34)', 'rgb(40 18 10 / 0)'))
  box(c, 0, 0, 12, high, across(c, 0, 12, 'rgb(40 18 10 / 0.2)', 'rgb(40 18 10 / 0)'))
  box(c, wide - 12, 0, 12, high, across(c, wide - 12, wide, 'rgb(40 18 10 / 0)', 'rgb(40 18 10 / 0.2)'))
}

/** A window in a wooden frame. The glass is left out, so the evening outside shows through. */
function sash(c: C, random: Random, x: number, y: number, w: number, h: number, cloth?: string) {
  box(c, x - 4, y - 4, w + 8, h + 8, down(c, y - 4, y + h + 4, '#7b4d30', '#5b3520'), 0.8)
  grain(c, random, x - 4, y - 4, w + 8, h + 8)
  c.clearRect(x, y, w, h)
  box(c, x + w / 2 - 1, y, 2, h, '#6a4128')
  box(c, x, y + h * 0.34, w, 1.5, '#6a4128')
  box(c, x - 6, y + h + 3, w + 12, 3, down(c, y + h + 3, y + h + 6, '#8a5a3a', '#5b3520'), 0.6)
  if (!cloth) return
  for (const side of [0, 1]) {
    const from = side ? x + w + 3 : x - 3
    const inward = side ? -1 : 1
    c.fillStyle = across(c, from, from + inward * 13, cloth, cloth)
    c.beginPath()
    c.moveTo(from, y - 5)
    c.lineTo(from + inward * 13, y - 5)
    c.quadraticCurveTo(from + inward * 11, y + h * 0.55, from + inward * 5, y + h * 0.7)
    c.quadraticCurveTo(from + inward * 8, y + h * 0.9, from + inward * 7, y + h + 8)
    c.lineTo(from - inward * 1, y + h + 8)
    c.fill()
    for (let i = 1; i < 4; i++) line(c, [[from + inward * i * 2.9, y - 4], [from + inward * i * 1.4, y + h * 0.7], [from + inward * i * 1.9, y + h + 7]], 'rgb(40 16 10 / 0.16)', 0.9)
  }
  line(c, [[x - 7, y - 5.4], [x + w + 7, y - 5.4]], '#4a2a18', 1.4)
}

function pot(c: C, random: Random, x: number, y: number, size: number, flower?: string) {
  shape(c, [[x - size * 0.42, y - size * 0.62], [x + size * 0.42, y - size * 0.62], [x + size * 0.3, y], [x - size * 0.3, y]], across(c, x - size * 0.4, x + size * 0.4, '#c8744d', '#94482c'))
  box(c, x - size * 0.48, y - size * 0.72, size * 0.96, size * 0.16, '#b7633f', 0.6)
  for (let i = 0; i < 15; i++) {
    const a = lerp(-2.9, -0.24, i / 14) + between(random, -0.1, 0.1)
    const long = size * between(random, 0.7, 1.15)
    const [ex, ey] = [x + Math.cos(a) * long * 0.8, y - size * 0.66 + Math.sin(a) * long]
    c.strokeStyle = pick(random, ['#4c7f45', '#64994f', '#3b6a3f'])
    c.lineWidth = size * 0.09
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(x, y - size * 0.66)
    c.quadraticCurveTo(x + Math.cos(a) * long * 0.2, ey, ex, ey)
    c.stroke()
    if (flower && i % 2) for (let k = 0; k < 6; k++) dot(c, ex + Math.cos(k) * size * 0.07, ey + Math.sin(k) * size * 0.07, size * 0.075, k % 2 ? flower : '#ffc64a')
  }
}

export interface Room {
  paint: (c: C) => void
  /** Where the ceiling light hangs, and where a candle stands in the dark. */
  bulb: Spot
  candle: Spot
}

export const rooms: Record<RoomName, Room> = {
  study: {
    bulb: [104, 9],
    candle: [113, 78],
    paint(c) {
      const random = seeded('study')
      room(c, random, ['#d2e6d3', '#bfdac6'], ['#92bda4', '#7fae95'], ['#a9744b', '#875533'])
      sash(c, random, 14, 21, 40, 42, '#e2a64e')
      pot(c, random, 46, 66, 9)
      // A map of the world.
      box(c, 72, 16, 40, 24, '#f6efdc', 0.6)
      box(c, 74, 18, 36, 20, '#a9cfd8')
      for (const [x, y, w, h] of [[78, 21, 7, 6], [82, 28, 3, 7], [91, 21, 6, 4], [91, 26, 6, 8], [98, 21, 10, 7], [103, 31, 5, 4], [101, 27, 3, 4]] as const) dot(c, x + w / 2, y + h / 2, w / 2, '#d9b271', h / 2)
      line(c, [[72, 40.4], [112, 40.4]], '#7b4d30', 1.2)
      // Books, and a globe.
      box(c, 122, 38, 66, 2.6, '#8a5a3a')
      box(c, 122, 40.6, 66, 1, 'rgb(40 18 10 / 0.24)')
      let x = 124
      for (const colour of ['#c4523f', '#e0b04c', '#3f6f8f', '#f1e6cf', '#5b8a5f', '#c4523f', '#274a63', '#d98b4a', '#7d5a8c', '#e9d9b0']) {
        const [w, h] = [between(random, 3, 5), between(random, 10, 15.5)]
        box(c, x, 38 - h, w, h, across(c, x, x + w, colour, colour), 0.3)
        box(c, x, 38 - h, 0.8, h, 'rgb(255 255 255 / 0.2)')
        box(c, x + 0.4, 38 - h * 0.76, w - 0.8, 0.8, 'rgb(255 244 210 / 0.7)')
        x += w + 0.2
      }
      dot(c, 178, 29.5, 6.4, round(c, 176, 27, 9, '#8fc6d6', '#3c7d99'))
      dot(c, 177, 28, 2.8, '#79ab63', 2.2)
      dot(c, 180, 32, 1.8, '#79ab63', 1.5)
      line(c, [[178, 36], [178, 38]], '#6a4128', 1.4)
      line(c, [[174.6, 37.7], [181.4, 37.7]], '#6a4128', 1)
      // One long desk for two.
      shade(c, 126, 119, 78)
      for (const leg of [66, 184]) box(c, leg, 84, 4.4, 34, '#7b4d30')
      box(c, 150, 85, 30, 26, down(c, 85, 111, '#9a6843', '#7d4f31'), 0.6)
      for (const y of [87.5, 99.5]) {
        box(c, 152, y, 26, 9.4, '#a97650', 0.5)
        dot(c, 165, y + 4.8, 1.2, '#e8c987')
      }
      box(c, 60, 80, 132, 5, down(c, 80, 85, '#c28d5f', '#96643f'), 0.8)
      grain(c, random, 60, 80, 132, 5)
      box(c, 86, 78.4, 20, 1.8, '#fbf5e6')
      box(c, 97, 77.8, 9, 0.8, '#fff')
      box(c, 118, 75.6, 9, 4.4, '#d25a45', 0.6)
      for (const [dx, colour] of [[2, '#f0c24a'], [4.4, '#4d86a8'], [6.6, '#5b8a5f']] as const) line(c, [[118 + dx, 76], [118 + dx + 0.8, 70.4]], colour, 0.9)
      // School bag
      shade(c, 40, 119, 13)
      box(c, 30, 98, 20, 20, down(c, 98, 118, '#4f7fa6', '#33597a'), 4)
      box(c, 33, 107, 14, 8.4, '#3d6b90', 1.6)
      line(c, [[36, 98], [38, 94], [42, 94], [44, 98]], '#33597a', 1.4)
    },
  },

  bedroom: {
    bulb: [100, 9],
    candle: [115, 88.6],
    paint(c) {
      const random = seeded('bedroom')
      room(c, random, ['#f7dccb', '#efc9b5'], ['#dba48f', '#c98c78'], ['#9b6a48', '#7b4c30'])
      sash(c, random, 28, 18, 40, 38, '#6f9fb0')
      // Calendar and a mirror
      box(c, 90, 20, 18, 24, '#fbf5e6', 0.5)
      box(c, 90, 20, 18, 9, '#c4523f', 0.5)
      shape(c, [[91.5, 28.6], [96, 22.6], [99, 26], [102, 21.8], [106.5, 28.6]], '#f1e6cf')
      for (let i = 0; i < 20; i++) box(c, 92 + (i % 5) * 3, 31.4 + Math.floor(i / 5) * 3, 1.6, 1.4, i === 12 ? '#c4523f' : '#9b8f80')
      // Bed
      shade(c, 48, 120, 56)
      box(c, 5, 66, 5, 52, down(c, 66, 118, '#8a5a3a', '#643c24'), 1.6)
      box(c, 86, 86, 4.4, 32, '#7b4d30', 1.4)
      box(c, 9, 100, 78, 9, '#7b4d30')
      box(c, 9, 90, 78, 12, down(c, 90, 102, '#fbf3e4', '#e4d3bb'), 2.4)
      box(c, 11, 83, 19, 9, down(c, 83, 92, '#ffffff', '#e4dccf'), 4)
      c.fillStyle = down(c, 86, 106, '#5c8bb0', '#3c668b')
      c.beginPath()
      c.moveTo(29, 88)
      c.quadraticCurveTo(48, 81, 86, 87)
      c.lineTo(87.5, 106)
      c.quadraticCurveTo(58, 109, 29, 105.6)
      c.fill()
      for (let i = 0; i < 34; i++) {
        const [x, y] = [33 + (i % 9) * 6.1 + (Math.floor(i / 9) % 2) * 3, 90 + Math.floor(i / 9) * 4.4]
        shape(c, [[x, y - 1.3], [x + 1.3, y], [x, y + 1.3], [x - 1.3, y]], i % 3 ? '#e8c987' : '#e98a6a')
      }
      // Bedside table and a socket
      shade(c, 106, 119, 15)
      box(c, 95, 88, 23, 3, '#a97650', 0.6)
      box(c, 97, 91, 19, 26, down(c, 91, 117, '#8f6040', '#6f452c'), 0.6)
      box(c, 99, 94, 15, 8, '#a06e4a', 0.5)
      dot(c, 106.5, 98, 1, '#e8c987')
      box(c, 112, 70, 7, 7, '#fbf5e6', 1)
      dot(c, 114, 73.6, 0.7, '#4a3a30')
      dot(c, 117, 73.6, 0.7, '#4a3a30')
      // Ironing board
      shade(c, 160, 120, 36)
      line(c, [[136, 90], [178, 118]], '#8d99a0', 1.8)
      line(c, [[182, 90], [140, 118]], '#8d99a0', 1.8)
      c.fillStyle = down(c, 85, 91, '#8db3c4', '#6890a4')
      c.beginPath()
      c.moveTo(128, 88)
      c.quadraticCurveTo(132, 85, 142, 85)
      c.lineTo(193, 85)
      c.lineTo(193, 90.6)
      c.lineTo(140, 90.6)
      c.quadraticCurveTo(131, 90.6, 128, 88)
      c.fill()
      // A rail for what's been ironed
      line(c, [[134, 16], [192, 16]], '#8d99a0', 1.2)
    },
  },

  living: {
    bulb: [92, 9],
    candle: [85, 109.6],
    paint(c) {
      const random = seeded('living')
      room(c, random, ['#c6e4df', '#aed5d1'], ['#7fb5b2', '#69a09f'], ['#a06a45', '#7f4e31'])
      // Family portraits with garlands
      for (const [x, y] of [[48, 16], [72, 13], [96, 16]] as const) {
        box(c, x, y, 17, 21, '#7b4d30', 0.6)
        box(c, x + 2, y + 2, 13, 17, '#f1e6cf')
        dot(c, x + 8.5, y + 8, 3, '#b98260')
        shape(c, [[x + 3.6, y + 19], [x + 8.5, y + 12], [x + 13.4, y + 19]], '#6a7f8c')
        for (let i = 0; i <= 16; i++) {
          const t = i / 16
          dot(c, x - 0.6 + t * 18.2, y + 1 + Math.sin(t * Math.PI) ** 0.7 * 17.4, 1.35, i % 2 ? '#f0912f' : '#ffc23f')
        }
      }
      // A rug
      c.save()
      c.translate(86, 120)
      c.scale(1, 0.15)
      dot(c, 0, 0, 60, '#a8473c')
      dot(c, 0, 0, 52, '#e2b866')
      dot(c, 0, 0, 47, '#8c3a34')
      c.restore()
      // Sofa
      shade(c, 86, 116, 52)
      box(c, 46, 66, 80, 40, down(c, 66, 106, '#c25f4c', '#9c4237'), 6)
      box(c, 50, 90, 72, 18, down(c, 90, 108, '#cf6f59', '#a84b3e'), 4)
      line(c, [[86, 91], [86, 107]], 'rgb(70 18 12 / 0.3)', 1)
      for (const x of [40, 118]) box(c, x, 80, 14, 33, across(c, x, x + 14, '#c9654f', '#96402f'), 5)
      // The cover that every grandmother makes
      for (let i = 0; i < 9; i++) shape(c, [[48 + i * 8.6, 66], [56.4 + i * 8.6, 66], [52.2 + i * 8.6, 75]], 'rgb(255 250 238 / 0.92)')
      box(c, 48, 65, 77, 2.4, '#fffaf0', 1)
      for (let i = 0; i < 9; i++) dot(c, 52.2 + i * 8.6, 69.4, 1.1, '#d9897a')
      // Cabinet for the television
      shade(c, 163, 119, 34)
      box(c, 134, 93, 58, 24, down(c, 93, 117, '#96643f', '#71472c'), 1)
      box(c, 132, 91, 62, 3.4, '#b17d54', 0.8)
      for (const x of [137, 164.6]) box(c, x, 96.4, 24.6, 17, '#a5734c', 0.8)
      for (const x of [158, 168]) dot(c, x, 105, 1, '#e8c987')
      // Shelf for the inverter
      box(c, 8, 84, 28, 2.4, '#8a5a3a')
    },
  },

  kitchen: {
    bulb: [112, 9],
    candle: [103, 80.6],
    paint(c) {
      const random = seeded('kitchen')
      room(c, random, ['#fbecbf', '#f3dc9f'], ['#e9dcc0', '#d8c7a5'], ['#b08a66', '#8c6645'])
      // Tiles behind the counter
      for (let y = 0; y < 3; y++)
        for (let x = 0; x < 15; x++) {
          const [tx, ty] = [52 + x * 9.8, 52 + y * 9.8]
          box(c, tx, ty, 9.2, 9.2, (x + y) % 3 ? '#f7f3e8' : '#e6ecea', 0.6)
          if ((x * 2 + y * 5) % 7 === 0) {
            shape(c, [[tx + 4.6, ty + 1.6], [tx + 7.6, ty + 4.6], [tx + 4.6, ty + 7.6], [tx + 1.6, ty + 4.6]], '#6fa3b5')
            dot(c, tx + 4.6, ty + 4.6, 1.2, '#f2b84a')
          }
        }
      // Steel plates and jars of spice
      box(c, 58, 38, 134, 2.8, '#8a5a3a')
      box(c, 58, 40.8, 134, 1.2, 'rgb(40 18 10 / 0.24)')
      for (let i = 0; i < 6; i++) {
        const x = 66 + i * 8.4
        dot(c, x, 29.4, 8.2, round(c, x - 3, 26, 13, '#ffffff', '#c4ccd0', '#8f9aa0'))
        dot(c, x, 29.4, 5.4, round(c, x + 2, 32, 9, '#f4f6f6', '#b4bec3'))
      }
      for (const [i, colour] of ['#e2a02c', '#b9402c', '#7a5233', '#8a9a4c', '#e8dcc2', '#3f2c22'].entries()) {
        const x = 122 + i * 11.4
        box(c, x, 25, 9, 13, 'rgb(255 255 255 / 0.66)', 1.4)
        box(c, x + 0.9, 29, 7.2, 8.4, colour, 1)
        box(c, x + 0.4, 23, 8.2, 3, '#a9b4b8', 0.8)
        box(c, x + 1.4, 26, 1.1, 10, 'rgb(255 255 255 / 0.55)')
      }
      // Counter
      shade(c, 122, 119, 78)
      box(c, 54, 85, 138, 32, down(c, 85, 117, '#9c6a45', '#7a4c30'))
      for (let i = 0; i < 4; i++) {
        box(c, 57 + i * 34, 89, 31, 25, '#ad7a52', 1)
        box(c, 59.4 + i * 34, 91.4, 26.2, 20.2, '#a26f49', 0.8)
        box(c, 57 + i * 34 + (i % 2 ? 3 : 25), 99, 1.6, 6, '#e8c987', 0.8)
      }
      box(c, 52, 80, 142, 5.4, down(c, 80, 85, '#eef0ec', '#b9bfba'), 1)
      // Stove and a wide pan
      box(c, 111, 76, 30, 4.4, '#59656b', 1)
      line(c, [[118, 75.6], [134, 75.6]], '#2e373b', 1.6)
      c.fillStyle = down(c, 66, 76, '#4a555b', '#262d31')
      c.beginPath()
      c.moveTo(114, 67)
      c.quadraticCurveTo(126, 82, 138, 67)
      c.fill()
      dot(c, 126, 67, 12, '#33393c', 1.8)
      dot(c, 126, 67, 10, '#d99a35', 1.2)
      for (const [x, y] of [[121, 66.8], [127, 67.4], [131, 66.7]] as const) dot(c, x, y, 1.4, '#6c9a4c', 0.8)
      // Vegetables
      dot(c, 176, 77.6, 3, '#c4412e')
      dot(c, 182, 77.8, 2.8, '#d2553b')
      dot(c, 188, 77.2, 3.4, '#8a4a7c', 2.6)
      // Garlic and chillies hung up to dry
      line(c, [[56, 41], [56, 52]], '#8f7a5a', 0.6)
      for (let i = 0; i < 6; i++) line(c, [[56, 43 + i * 1.8], [i % 2 ? 53 : 59, 46.6 + i * 1.8]], '#b9402c', 1.3)
    },
  },

  door: {
    bulb: [84, 9],
    candle: [152, 106],
    paint(c) {
      const random = seeded('door')
      room(c, random, ['#f1e2c6', '#e6d2ae'], ['#c48466', '#ae6b50'], ['#9f9488', '#7f746a'])
      // Low wall of brick
      for (let y = 0; y < 7; y++) for (let x = -1; x < 15; x++) box(c, x * 14.2 + (y % 2) * 7.1, 68 + y * 5.1, 13.4, 4.4, pick(random, ['#bd7153', '#b0634a', '#c67d5f', '#a95d45']), 0.4)
      // A carved door with marigolds above it
      box(c, 12, 30, 46, 74, down(c, 30, 104, '#6f4429', '#4f2e1b'), 1)
      box(c, 16, 34, 38, 70, '#8a5636')
      for (const x of [17, 35.6]) {
        box(c, x, 35, 17.4, 69, down(c, 35, 104, '#9a6440', '#74472b'))
        grain(c, random, x, 35, 17.4, 69, '60 30 14', true)
        for (let i = 0; i < 4; i++) {
          box(c, x + 2.4, 38 + i * 16.4, 12.6, 13.4, '#84522f', 0.6)
          shape(c, [[x + 8.7, 40 + i * 16.4], [x + 13, 44.7 + i * 16.4], [x + 8.7, 49.4 + i * 16.4], [x + 4.4, 44.7 + i * 16.4]], '#a8744c')
        }
      }
      dot(c, 33, 72, 1.5, '#e8b84a')
      dot(c, 37.4, 72, 1.5, '#e8b84a')
      for (let i = 0; i <= 26; i++) dot(c, 11 + i * 1.86, 30 + Math.sin((i / 26) * Math.PI * 3) ** 2 * 4.4, 1.9, i % 3 ? '#f0912f' : '#ffc23f')
      for (const x of [11, 59]) for (let i = 0; i < 5; i++) dot(c, x, 32 + i * 3.4, 1.8, i % 2 ? '#f0912f' : '#ffc23f')
      // Stairs
      for (let i = 0; i < 9; i++) {
        const [x, y] = [138 + i * 7.6, 116 - (i + 1) * 10.4]
        box(c, x, y, 70, 11, down(c, y, y + 11, '#d9c7a8', '#b19a78'))
        box(c, x, y, 70, 1.6, '#efe2c8')
        box(c, x - 0.6, y, 1.4, 11, 'rgb(60 34 18 / 0.35)')
      }
      line(c, [[136, 84], [200, -4]], '#7b4d30', 2.4)
      for (let i = 0; i < 6; i++) line(c, [[139 + i * 11.4, 80 - i * 15.6], [139 + i * 11.4, 106 - i * 15.6]], '#8a5636', 1.1)
      // Shoes, always more than there are people
      for (const [i, colour] of ['#3a2c26', '#b9402c', '#4f7fa6', '#e8dcc2'].entries()) {
        for (const k of [0, 4.6]) {
          dot(c, 70 + i * 13 + k, 112.6 + (i % 2) * 2, 3, colour, 1.6)
          dot(c, 71 + i * 13 + k, 111.6 + (i % 2) * 2, 1.4, 'rgb(20 10 6 / 0.5)', 0.7)
        }
      }
      // Coats on hooks
      line(c, [[64, 34], [80, 34]], '#7b4d30', 2)
      shape(c, [[65, 36], [73, 36], [75, 60], [63, 60]], across(c, 63, 75, '#6a7f5c', '#4c5f43'))
      shape(c, [[74, 36], [80, 36], [81.4, 54], [73.6, 54]], '#b98a4a')
    },
  },

  pump: {
    bulb: [70, 9],
    candle: [18, 78.6],
    paint(c) {
      const random = seeded('pump')
      room(c, random, ['#c98a6c', '#ba7557'], ['#ad664b', '#965440'], ['#8f8a80', '#6d685f'], 'rgb(0 0 0 / 0)')
      for (let y = 0; y < 21; y++) for (let x = -1; x < 15; x++) box(c, x * 14.2 + (y % 2) * 7.1, y * 5.1, 13.5, 4.5, pick(random, ['#c07a5b', '#b26a4e', '#ca8767', '#a96048', '#bd7456']), 0.4)
      for (let i = 0; i < 40; i++) dot(c, random() * 200, 104 - random() ** 3 * 26, between(random, 2, 6), 'rgb(74 110 62 / 0.13)')
      box(c, 0, 0, 200, 12, down(c, 0, 12, 'rgb(40 18 10 / 0.4)', 'rgb(40 18 10 / 0)'))
      sash(c, random, 18, 22, 28, 24)
      // Pipes to the tank on the roof
      for (const [x, wide] of [[121, 5], [130.6, 3]] as const) {
        box(c, x, 0, wide, 98, across(c, x, x + wide, '#dfe6e8', '#9ba8ad'))
        for (const y of [20, 58]) box(c, x - 1, y, wide + 2, 3, '#7d8a90', 0.6)
      }
      dot(c, 123.5, 44, 6.4, 'rgb(0 0 0 / 0)')
      c.strokeStyle = '#c4412e'
      c.lineWidth = 1.6
      c.beginPath()
      c.arc(123.5, 42, 5, 0, 7)
      c.stroke()
      line(c, [[118.6, 42], [128.4, 42]], '#c4412e', 1.2)
      line(c, [[123.5, 37], [123.5, 47]], '#c4412e', 1.2)
      // Drums and buckets
      shade(c, 34, 119, 34)
      box(c, 10, 78, 28, 39, across(c, 10, 38, '#4f94bd', '#2c6388'), 4)
      for (const y of [87, 98]) box(c, 9.4, y, 29.2, 1.8, 'rgb(20 50 74 / 0.35)')
      dot(c, 24, 79, 13.6, '#3d7ba1', 2.6)
      shape(c, [[42, 99], [61, 99], [58.4, 117], [44.6, 117]], across(c, 42, 61, '#d8604a', '#a83c2c'))
      dot(c, 51.5, 99, 9.5, '#8f3022', 1.7)
      dot(c, 51.5, 99.2, 8, '#9fd0e0', 1.2)
      c.strokeStyle = '#c9d1d4'
      c.lineWidth = 0.8
      c.beginPath()
      c.arc(51.5, 99, 9.4, Math.PI * 1.08, Math.PI * 1.92)
      c.stroke()
      // A tap that never quite closes
      line(c, [[52, 66], [52, 74], [58, 74]], '#9ba8ad', 2.2)
      box(c, 56.6, 73, 3.2, 5, '#8c989d', 0.8)
      line(c, [[56, 71], [61, 71]], '#c4412e', 1.4)
      bike(c, 166, 117)
    },
  },
}

/** Everybody has one, and it lives indoors. */
function bike(c: C, x: number, y: number) {
  shade(c, x, y + 2, 36)
  for (const side of [-1, 1]) {
    const wx = x + side * 20.6
    dot(c, wx, y - 11.4, 11.6, '#23272a')
    dot(c, wx, y - 11.4, 8.8, '#8d979c')
    dot(c, wx, y - 11.4, 7.6, '#4a5257')
    for (let i = 0; i < 6; i++) line(c, [[wx, y - 11.4], [wx + Math.cos(i * 1.047) * 8, y - 11.4 + Math.sin(i * 1.047) * 8]], '#a4adb1', 0.7)
    dot(c, wx, y - 11.4, 2, '#cdd4d7')
  }
  line(c, [[x - 20.6, y - 11.4], [x - 13, y - 35], [x - 15, y - 40]], '#b9c1c5', 2.2)
  line(c, [[x + 20.6, y - 11.4], [x + 2, y - 13], [x - 11, y - 28]], '#33393d', 2.4)
  line(c, [[x + 20.6, y - 11.4], [x + 12, y - 27]], '#b9c1c5', 1.8)
  box(c, x - 8, y - 22, 16, 13, '#6d777c', 2.4)
  for (let i = 0; i < 4; i++) box(c, x - 7, y - 20 + i * 2.6, 14, 1, '#495156')
  line(c, [[x + 4, y - 9], [x + 28, y - 8.6]], '#c3cbce', 2.8)
  c.fillStyle = down(c, y - 38, y - 26, '#dd5a45', '#a83325')
  c.beginPath()
  c.moveTo(x - 13, y - 33)
  c.quadraticCurveTo(x - 6, y - 41, x + 5, y - 35)
  c.lineTo(x + 7, y - 28)
  c.lineTo(x - 11, y - 27)
  c.fill()
  c.fillStyle = '#2a2421'
  c.beginPath()
  c.moveTo(x + 4, y - 34)
  c.quadraticCurveTo(x + 14, y - 33, x + 26, y - 36)
  c.quadraticCurveTo(x + 27, y - 31, x + 22, y - 29)
  c.lineTo(x + 6, y - 28.4)
  c.fill()
  line(c, [[x - 15, y - 40], [x - 9, y - 43]], '#23272a', 1.8)
  dot(c, x - 17.6, y - 36, 3.6, '#c9d1d4')
  dot(c, x - 18.8, y - 36, 2.5, '#fff3cf')
  dot(c, x - 8, y - 46.4, 2.6, '#33393d', 1.9)
}
