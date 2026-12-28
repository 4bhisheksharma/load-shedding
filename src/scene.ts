import { draw, HIGH, lights, WIDE, type PlaceName } from './city.ts'
import type { Evening, Thing } from './evening.ts'
import { actors, candle, type Mood } from './family.ts'
import { across, box, dot, down, line, ROOM, rooms, round, shape, type C, type RoomName, type Spot } from './house.ts'
import { calm, eachFrame, fitCanvas } from './kit/frame.ts'
import { between, clamp, ease, lerp, pick, portion, seeded, smooth } from './kit/maths.ts'
import { paintRange } from './kit/scenery.ts'

type Rgb = readonly [number, number, number]
const rgb = (hex: string): Rgb => {
  const n = Number.parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const css = (c: Rgb, alpha = 1) => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])} / ${alpha})`

/** The sky by the clock, in minutes since noon: top, middle, horizon, and how much daylight is left. */
const skies = (
  [
    [300, '#3c5f8c', '#c98a94', '#ffb98a', 1],
    [330, '#2b456f', '#8d6b8f', '#f0957a', 0.66],
    [365, '#16294b', '#43507a', '#9a6b7c', 0.24],
    [405, '#0b1830', '#1d3150', '#35506a', 0.04],
    [600, '#081226', '#142743', '#25405a', 0],
  ] as const
).map(([at, top, mid, low, day]) => ({ at, top: rgb(top), mid: rgb(mid), low: rgb(low), day }))
function skyAt(now: number) {
  let i = 1
  while (i < skies.length - 1 && now > skies[i].at) i++
  const [a, b] = [skies[i - 1], skies[i]]
  const t = portion(now, a.at, b.at)
  return { top: blend(a.top, b.top, t), mid: blend(a.mid, b.mid, t), low: blend(a.low, b.low, t), day: lerp(a.day, b.day, t) }
}

const plans: Record<'tall' | 'wide', RoomName[][]> = {
  tall: [
    ['study', 'bedroom'],
    ['living', 'kitchen'],
    ['door', 'pump'],
  ],
  wide: [
    ['study', 'bedroom', 'living'],
    ['door', 'kitchen', 'pump'],
  ],
}
const SLAB = 9
const WALL = 9
const GAP = 7
/** Room for the tank and the washing line on the roof. */
const ROOF = 64
const FOOT = 12

/** Where each switch sits in its room: the middle of the thing, and of its label. */
const spots: Record<Thing | 'fuse', { room: RoomName; from: Spot; to: Spot; label: Spot }> = {
  homework: { room: 'study', from: [58, 40], to: [112, 104], label: [80, 95] },
  computer: { room: 'study', from: [124, 46], to: [172, 104], label: [150, 95] },
  phone: { room: 'bedroom', from: [92, 62], to: [122, 116], label: [106, 105] },
  iron: { room: 'bedroom', from: [128, 62], to: [194, 116], label: [161, 105] },
  match: { room: 'living', from: [134, 52], to: [194, 116], label: [163, 106] },
  battery: { room: 'living', from: [4, 62], to: [40, 118], label: [24, 108] },
  rice: { room: 'kitchen', from: [60, 50], to: [104, 114], label: [82, 101] },
  fridge: { room: 'kitchen', from: [6, 36], to: [48, 118], label: [28, 109] },
  water: { room: 'pump', from: [66, 84], to: [130, 128], label: [98, 121] },
  fuse: { room: 'door', from: [84, 30], to: [124, 88], label: [104, 79] },
}

export interface Place {
  /** The part of the page that reacts to a tap. */
  left: number
  top: number
  width: number
  height: number
  /** The middle of the label, inside that part. */
  x: number
  y: number
}
export type Places = Partial<Record<Thing | 'fuse' | 'hook', Place>>

export interface Stage {
  /** Somebody in the house shouts. */
  shout: (text: string, where?: RoomName) => void
  /** Everybody cheers, or looks up. */
  feel: (mood: Mood, seconds: number) => void
  /** Which animal is there, if any. It answers. */
  pet: (x: number, y: number) => 'dog' | 'cat' | null
  dispose: () => void
}

interface Cry {
  text: string
  room: RoomName
  age: number
  at?: Spot
}

const heads: Record<RoomName, Spot> = { study: [99, 42], bedroom: [160, 42], living: [86, 54], kitchen: [160, 44], door: [94, 88], pump: [100, 80] }

export function createStage(canvas: HTMLCanvasElement, hole: HTMLElement, current: () => Evening, onPlace: (places: Places) => void, onFrame: (dt: number) => void): Stage {
  const c = canvas.getContext('2d')!
  const still = calm()
  const night = document.createElement('canvas')
  const n = night.getContext('2d')!
  let [width, height, ratio, made] = [1, 1, 1, '']
  let k = 1
  let time = 0
  let layout = plans.tall
  /** Top left corner of the first room, and the lines the outside is hung on. */
  let [ox, oy, horizon, ground] = [0, 0, 0, 0]
  /** Where the clock and the timetable end, and the open sky begins. */
  let above = 0
  const spot = (r: number, i: number): Spot => [ox + (WALL + i * (ROOM.wide + GAP)) * k, oy + r * (ROOM.high + SLAB) * k]
  const across_ = () => WALL * 2 + layout[0].length * ROOM.wide + (layout[0].length - 1) * GAP

  const house = document.createElement('canvas')
  const attic = document.createElement('canvas')
  const a = attic.getContext('2d')!
  const outside = { dusk: document.createElement('canvas'), night: document.createElement('canvas'), land: document.createElement('canvas') }
  const names: PlaceName[] = ['bhaktapur', 'kirtipur', 'thamel', 'patan', 'baneshwor', 'swayambhu', 'hospital', 'patan', 'thamel', 'bhaktapur']
  let city: Array<{ x: number; base: number; dark: HTMLCanvasElement; lit: HTMLCanvasElement; wide: number; high: number; glow: number; late: number }> = []

  const glow: Record<string, number> = {}
  const flame: Record<string, number> = {}
  let dark = 0
  let mood: Mood = 'calm'
  let moodFor = 0
  let cries: Cry[] = []
  const stars = Array.from({ length: 170 }, ((random) => () => [random(), random() ** 1.4, 0.4 + random() ** 4 * 1.3, random() * 7] as const)(seeded(4)))

  function lay() {
    const area = hole.getBoundingClientRect()
    const home = canvas.getBoundingClientRect()
    const key = [area.left, area.top, area.width, area.height, width, height, ratio].map(Math.round).join()
    if (key === made || area.width < 40 || area.height < 40) return
    made = key
    const [left, top] = [area.left - home.left, area.top - home.top]
    above = top
    let best = 0
    for (const plan of [plans.tall, plans.wide]) {
      const wide = WALL * 2 + plan[0].length * ROOM.wide + (plan[0].length - 1) * GAP
      const scale = Math.min(area.width / (wide + 4), area.height / (ROOF + plan.length * (ROOM.high + SLAB) + FOOT), 2.1)
      if (scale > best) [best, layout] = [scale, plan]
    }
    k = best
    const [wide, high] = [across_() * k, (ROOF + layout.length * (ROOM.high + SLAB) + FOOT) * k]
    ox = left + (area.width - wide) / 2
    const spare = area.height - high
    oy = top + spare * 0.72 + (ROOF + SLAB) * k
    ground = oy + layout.length * (ROOM.high + SLAB) * k
    horizon = Math.max(oy - (SLAB + (layout === plans.tall ? 34 : 20)) * k, height * 0.2)
    build()

    const places: Places = {}
    for (const [name, { room, from, to, label }] of Object.entries(spots) as Array<[Thing | 'fuse', (typeof spots)['fuse']]>) {
      const r = layout.findIndex((row) => row.includes(room))
      const [x, y] = spot(r, layout[r].indexOf(room))
      // Big enough for a finger, whatever the size of the house.
      const w = Math.max(42, (to[0] - from[0]) * k)
      const h = Math.max(48, (to[1] - from[1]) * k)
      const cx = x + ((from[0] + to[0]) / 2) * k
      const cy = y + ((from[1] + to[1]) / 2) * k
      places[name] = { left: cx - w / 2, top: cy - h / 2, width: w, height: h, x: x + label[0] * k - cx + w / 2, y: y + label[1] * k - cy + h / 2 }
    }
    const [hx, hy] = hookAt()
    places.hook = { left: hx - 28, top: hy - 28, width: 56, height: 56, x: 28, y: 28 }
    onPlace(places)
  }

  const corner = (): Spot => [ox + across_() * k - 6 * k, oy - (SLAB + 24) * k]
  const pole = (): Spot => [Math.min(width - 14, ox + across_() * k + Math.max(26, 60 * k)), oy - (SLAB + 74) * k]
  const hookAt = (): Spot => {
    const [a, b] = [corner(), pole()]
    return [Math.min(width - 30, lerp(a[0], b[0], 0.42)), lerp(a[1], b[1], 0.42) + 5 * k]
  }

  /** Paints everything that stands still, once for each size of page. */
  function build() {
    const px = k * ratio
    // The house, with holes where the windows are.
    const [wide, high] = [across_(), layout.length * (ROOM.high + SLAB)]
    house.width = Math.ceil((wide + 8) * px)
    house.height = Math.ceil((high + SLAB + FOOT + 4) * px)
    const h = house.getContext('2d')!
    h.setTransform(px, 0, 0, px, 4 * px, SLAB * px)
    const random = seeded('bricks')
    const bricks = (x: number, y: number, w: number, tall: number) => {
      box(h, x, y, w, tall, '#8f4c36')
      h.save()
      h.beginPath()
      h.rect(x, y, w, tall)
      h.clip()
      for (let row = 0; row * 4.6 < tall; row++) for (let i = -1; i * 9.4 < w + 9; i++) box(h, x + i * 9.4 + (row % 2) * 4.7, y + row * 4.6, 8.8, 4, pick(random, ['#b5654a', '#a75a41', '#c07458', '#9c523b']), 0.3)
      h.restore()
    }
    bricks(0, 0, wide, high)
    layout.forEach((row, r) =>
      row.forEach((id, i) => {
        const [x, y] = [WALL + i * (ROOM.wide + GAP), r * (ROOM.high + SLAB)]
        const tile = document.createElement('canvas')
        tile.width = Math.round(ROOM.wide * px)
        tile.height = Math.round(ROOM.high * px)
        const t = tile.getContext('2d')!
        t.scale(tile.width / ROOM.wide, tile.height / ROOM.high)
        rooms[id].paint(t)
        h.clearRect(x, y, ROOM.wide, ROOM.high)
        h.drawImage(tile, x, y, ROOM.wide, ROOM.high)
      }),
    )
    for (let r = 0; r <= layout.length; r++) {
      const y = r * (ROOM.high + SLAB) - SLAB
      box(h, -3, y, wide + 6, SLAB, down(h, y, y + SLAB, '#f0e4cc', '#cdbb9a'), 0.8)
      box(h, -3, y + SLAB - 1.6, wide + 6, 1.6, '#8f7a5c')
      for (let i = 0; i < wide / 8; i++) box(h, i * 8 + 1, y + SLAB - 3.4, 4, 1.8, '#b19a78')
    }
    box(h, -4, high, wide + 8, FOOT, down(h, high, high + FOOT, '#a59b8d', '#7f766a'))
    box(h, WALL + 8, high, 60, 4, '#c4baa9')

    // Far away: the mountains at dusk and at night, painted small and drawn large.
    const far = Math.min(1100, Math.round(width * 1.06))
    const tall = Math.round(clamp(Math.min(horizon * 0.62, (horizon - above) * 0.86 + 12), 76, 330) * (far / (width * 1.06)))
    for (const [name, colours] of [
      ['dusk', { sun: [255, 214, 190], shade: [150, 122, 158], rock: [186, 128, 128], rockShade: [104, 84, 122], haze: [214, 146, 142] }],
      ['night', { sun: [92, 122, 156], shade: [40, 62, 98], rock: [52, 74, 106], rockShade: [26, 42, 72], haze: [38, 62, 92] }],
    ] as const) {
      const sprite = paintRange(far, tall, { seed: 21, peaks: Math.max(3, Math.round(width / 210)), sharp: 0.86, tall: 0.94, far: 0.24, foot: 0.85, light: -1, ...colours })
      outside[name] = sprite
    }

    // The valley between the city and the house
    const land = outside.land
    land.width = Math.ceil(width * ratio)
    land.height = Math.ceil((height - horizon + 40) * ratio)
    const l = land.getContext('2d')!
    l.scale(ratio, ratio)
    const low = seeded('land')
    for (const [y, bump, colour, foot] of [[24, 12, '#5d7a62', '#3f5b4a'], [44, 14, '#49694f', '#2f4a3b']] as const) {
      l.fillStyle = down(l, y - bump, y + 90, colour, foot)
      l.beginPath()
      l.moveTo(0, height)
      for (let x = 0; x <= width + 20; x += 20) l.lineTo(x, y + Math.sin(x / 130 + y) * bump * 0.5 + Math.sin(x / 57 + y * 2) * bump * 0.22)
      l.lineTo(width, height)
      l.fill()
    }
    const floor = ground - horizon + 40
    l.fillStyle = down(l, floor - 24, floor + 90, '#4b5b47', '#33403a', '#262f2e')
    l.fillRect(0, floor - 4 * k, width, height)
    // A lane of old paving stones along the front
    for (let y = floor + FOOT * k, row = 0; y < land.height / ratio; row++) {
      const deep = 5 + row * 2.4
      const long = deep * 3.1
      for (let x = -low() * long; x < width; x += long) {
        l.fillStyle = pick(low, ['#5a6659', '#525e53', '#4c584f', '#5f6a5b'])
        l.beginPath()
        l.rect(x + 0.8, y + 0.8, long - 1.6, deep - 1.6)
        l.fill()
      }
      y += deep
    }
    for (let i = 0; i < width / 16; i++) {
      const [x, y, size] = [low() * width, 46 + low() ** 0.8 * Math.max(20, floor - 66), between(low, 5, 12)]
      const leaf = pick(low, ['#4a7350', '#3c6446', '#5a8055', '#34573f'])
      for (const [dx, dy, r] of [[-0.5, 0, 0.7], [0.5, 0.05, 0.66], [0, -0.5, 0.8]]) dot(l, x + dx * size, y + dy * size, r * size, round(l, x + dx * size - size * 0.2, y + dy * size - size * 0.3, r * size * 1.3, leaf, '#2b4636'))
    }

    // The rest of town
    const size = clamp(k * 0.5, 0.4, 0.72)
    const count = Math.ceil(width / (WIDE * size * 0.94)) + 1
    city = Array.from({ length: count }, (_, i) => {
      const art = draw(names[(i + (count > 4 ? 0 : 2)) % names.length])
      const sprites = [false, true].map((lit) => {
        const s = document.createElement('canvas')
        s.width = Math.ceil((WIDE + 16) * size * ratio)
        s.height = Math.ceil((HIGH + 12) * size * ratio)
        const p = s.getContext('2d')!
        p.setTransform(size * ratio, 0, 0, size * ratio, 8 * size * ratio, HIGH * size * ratio)
        art.paint(p, lit)
        if (lit)
          for (const pane of art.panes) {
            if (pane.turn > 0.74) continue
            p.fillStyle = lights[pane.colour]
            p.fillRect(pane.x, pane.y, pane.w, pane.h)
          }
        return s
      })
      const middle = (i - (count - 1) / 2) * WIDE * size * 0.94 + width / 2
      return { x: middle - (WIDE / 2 + 8) * size, base: horizon + 14 + (i % 2) * 7, dark: sprites[0], lit: sprites[1], wide: (WIDE + 16) * size, high: (HIGH + 12) * size, glow: 1, late: (i / count) * 0.7 + seeded(i)() * 0.3 }
    })
    attic.width = Math.ceil((across_() + 12) * k * ratio)
    attic.height = Math.ceil(72 * k * ratio)
    night.width = Math.ceil((across_() + 8) * k * 0.22)
    night.height = Math.ceil((ROOF + layout.length * (ROOM.high + SLAB) + FOOT + SLAB) * k * 0.22)
  }

  const unfit = fitCanvas(canvas, (w, h, r) => {
    ;[width, height, ratio, made] = [w, h, r, '']
  })

  /** Things on the roof, with y = 0 at the slab. */
  function roof(c: C, evening: Evening) {
    const wide = across_()
    const t = still ? 0 : time
    // Prayer flags first, behind everything else
    const colours = ['#3f74d6', '#f3efe4', '#d8463c', '#4f9b46', '#f0c13c']
    for (const [x1, y1, x2, y2] of [[36, -62, wide * 0.56, -34], [wide * 0.56, -34, wide - 10, -26]] as const) {
      const count = Math.round((x2 - x1) / 9)
      const at = (s: number): Spot => [lerp(x1, x2, s), lerp(y1, y2, s) + 34 * s * (1 - s)]
      line(c, Array.from({ length: 13 }, (_, i) => at(i / 12)), 'rgb(240 236 222 / 0.5)', 0.5)
      for (let i = 1; i < count; i++) {
        const [x, y] = at(i / count)
        const lean = Math.sin(t * 2 + i * 0.7) * 1.2
        shape(c, [[x - 3, y], [x + 3, y], [x + 3 + lean, y + 6.4], [x - 3 + lean, y + 6.4]], colours[i % 5])
      }
    }
    // The black tank that every house has
    line(c, [[36, -62], [36, -8]], '#8d979c', 1.4)
    for (const x of [16, 52]) box(c, x, -14, 3.4, 14, '#6b4630')
    box(c, 13, -16, 46, 3, '#8a5a3a')
    box(c, 15, -51, 42, 35, across(c, 15, 57, '#3c4348', '#15191b'), 4)
    for (let i = 0; i < 4; i++) box(c, 14.4, -46 + i * 8, 43.2, 2.2, 'rgb(0 0 0 / 0.34)', 1)
    box(c, 24, -55, 24, 5, '#23282b', 1.6)
    box(c, 20, -48, 2.4, 28, 'rgb(255 255 255 / 0.13)', 1)
    const water = evening.jobs.water
    if (water) {
      box(c, 48, -48, 4.6, 30, '#0c1113', 1)
      box(c, 48.8, -18.6 - 28.6 * water.level, 3, 28.6 * water.level, '#6cc3ea', 0.8)
      if (evening.runs('water')) dot(c, 50.3, -18.6 - 28.6 * water.level, 2.6, `rgb(180 232 255 / ${0.5 + Math.sin(t * 9) * 0.3})`)
    }
    // Washing
    const [from, to] = [wide * 0.3, wide * 0.66]
    for (const x of [from, to]) line(c, [[x, 0], [x, -31]], '#8d979c', 1.3)
    const sag = (x: number) => -30 + Math.sin(portion(x, from, to) * Math.PI) * 3
    line(c, Array.from({ length: 11 }, (_, i) => { const x = lerp(from, to, i / 10); return [x, sag(x)] as Spot }), '#d8d1c0', 0.6)
    const swing = (i: number) => Math.sin(t * 1.3 + i * 1.1) * 1.6
    const step = (to - from) / 6.4
    ;['#d8604a', '#f4efe2', '#5aa0c8', '#f0c24a', '#8c4a6e'].forEach((colour, i) => {
      const x = from + step * (i + 0.9)
      const y = sag(x)
      const s = swing(i)
      if (i % 2) shape(c, [[x - 6, y], [x + 6, y], [x + 7 + s, y + 19], [x - 7 + s, y + 19]], colour)
      else shape(c, [[x - 9, y + 3], [x - 5, y], [x + 5, y], [x + 9, y + 3], [x + 8 + s * 0.4, y + 8], [x + 5 + s * 0.3, y + 7], [x + 6 + s, y + 17], [x - 6 + s, y + 17], [x - 5 + s * 0.3, y + 7], [x - 8 + s * 0.4, y + 8]], colour)
      shape(c, [[x + 1, y + 1], [x + 6, y + 1], [x + 6.4 + s, y + 17], [x + 2 + s, y + 17]], 'rgb(40 16 10 / 0.12)')
    })
    // A dish, for the channels nobody watches
    const dx = wide * 0.76
    line(c, [[dx, 0], [dx, -14]], '#8d979c', 1.8)
    c.save()
    c.translate(dx, -20)
    c.rotate(-0.7)
    dot(c, 0, 0, 12, across(c, -12, 12, '#eef0ec', '#a9b4b8'), 9)
    dot(c, 1, 0.6, 10, across(c, -10, 10, '#b9c1c5', '#dfe4e6'), 7.4)
    line(c, [[0, 0], [2, -11]], '#59656b', 1)
    dot(c, 2, -11.4, 1.6, '#23282b')
    c.restore()
    // Marigolds and tulsi along the wall
    for (const [i, x] of [wide * 0.7, wide * 0.835, wide * 0.885, wide * 0.93].entries()) {
      for (let j = 0; j < 11; j++) {
        const a = -Math.PI * (0.12 + (j / 10) * 0.76)
        const long = 9 + ((j * 7) % 5)
        line(c, [[x, -9], [x + Math.cos(a) * long * 0.8 + Math.sin(t * 1.4 + i + j) * 0.3, -9 + Math.sin(a) * long]], j % 2 ? '#5f9150' : '#47743f', 1.3)
        if (i !== 1 && j % 2) dot(c, x + Math.cos(a) * long * 0.8, -9 + Math.sin(a) * long, 2, j % 4 === 1 ? '#f0912f' : '#ffc23f')
      }
      shape(c, [[x - 6, -9.6], [x + 6, -9.6], [x + 4.6, 0], [x - 4.6, 0]], across(c, x - 6, x + 6, '#c8744d', '#94482c'))
    }
    // The low wall round the edge
    box(c, -3, -7, wide + 6, 7.4, down(c, -7, 0, '#c07458', '#96503a'))
    box(c, -4, -9, wide + 8, 2.6, '#efe2c8', 0.6)
  }

  function wires(evening: Evening) {
    const t = still ? 0 : time
    const [px, py] = pole()
    const [cx, cy] = corner()
    const bottom = ground + 4 * k
    // A pole that has seen too many repairs
    box(c, px - 3 * k, py, 6 * k, bottom - py, across(c, px - 3 * k, px + 3 * k, '#8f887c', '#5c564d'), 1)
    for (const [i, y] of [10, 22].entries()) box(c, px - (26 - i * 6) * k, py + y * k, (52 - i * 12) * k, 3 * k, '#6b4630', 1)
    box(c, px - 11 * k, py + 34 * k, 22 * k, 27 * k, across(c, px - 11 * k, px + 11 * k, '#7f8b8a', '#4d5857'), 3 * k)
    for (let i = 0; i < 4; i++) box(c, px - (9 - i * 5) * k, py + 37 * k, 2 * k, 21 * k, 'rgb(0 0 0 / 0.2)')
    const random = seeded('wires')
    for (let i = 0; i < 11; i++) {
      c.strokeStyle = `rgb(20 22 26 / ${between(random, 0.6, 0.95)})`
      c.lineWidth = between(random, 0.6, 1.4)
      c.beginPath()
      const [sx, sy] = [px + between(random, -24, 24) * k, py + (i % 2 ? 11 : 23) * k]
      const side = i % 3 === 0 ? 1 : -1
      c.moveTo(sx, sy)
      c.quadraticCurveTo(px + side * width * 0.4, sy + between(random, 20, 90) * k, side < 0 ? -20 : width + 60, sy - between(random, -14, 30) * k)
      c.stroke()
    }
    for (let i = 0; i < 4; i++) {
      // Loops of spare cable
      c.strokeStyle = '#1b1d20'
      c.lineWidth = 1.2
      c.beginPath()
      c.ellipse(px + (i % 2 ? 7 : -7) * k, py + (30 + i * 3) * k, (7 + i) * k, (9 + i) * k, 0.3 * i, 0, 7)
      c.stroke()
    }
    // The line to this house
    c.strokeStyle = '#15171a'
    c.lineWidth = Math.max(1.4, 1.7 * k)
    c.beginPath()
    c.moveTo(px - 20 * k, py + 12 * k)
    c.quadraticCurveTo(lerp(cx, px, 0.5), lerp(cy, py, 0.4) + 16 * k, cx, cy)
    c.stroke()
    line(c, [[cx, cy - 4 * k], [cx, oy - SLAB * k]], '#8d979c', 1.6 * k)
    if (!evening.hooked) return
    const [hx, hy] = hookAt()
    c.strokeStyle = '#d957c4'
    c.lineWidth = Math.max(2, 2.2 * k)
    c.lineCap = 'round'
    c.beginPath()
    c.arc(hx, hy, 6 * k, Math.PI * 0.9, Math.PI * 2.4)
    c.moveTo(hx - 4 * k, hy + 4.5 * k)
    c.bezierCurveTo(hx - 10 * k, hy + 40 * k + Math.sin(t * 3) * 4, hx + 30 * k, hy + 60 * k, Math.min(width + 20, hx + 90 * k), hy + 26 * k)
    c.stroke()
    if (Math.sin(t * 13) > 0.3) for (let i = 0; i < 5; i++) line(c, [[hx + Math.cos(i * 1.3 + t) * 8 * k, hy + Math.sin(i * 1.3 + t) * 8 * k], [hx + Math.cos(i * 1.3 + t) * 13 * k, hy + Math.sin(i * 1.3 + t) * 13 * k]], '#ffe9a8', 1.4)
  }

  /** Works out how much light falls everywhere in the house, and lays it over the picture. */
  function light(evening: Evening, day: number) {
    const s = 0.22
    const [left, top] = [ox - 4 * k, oy - (ROOF + SLAB) * k]
    const at = (x: number, y: number): Spot => [(x - left) * s, (y - top) * s]
    n.globalCompositeOperation = 'source-over'
    // Outdoors: the roof and the walls
    const air = blend([66, 82, 128], [255, 236, 224], clamp(day * 1.15))
    n.fillStyle = css(air)
    n.fillRect(0, 0, night.width, night.height)
    layout.forEach((row, r) =>
      row.forEach((id, i) => {
        const [x, y] = spot(r, i)
        const [lx, ly] = at(x, y)
        const [lw, lh] = [ROOM.wide * k * s, ROOM.high * k * s]
        const { bulb, candle: wick } = rooms[id]
        n.save()
        n.beginPath()
        n.rect(lx - 0.5, ly - 0.5, lw + 1, lh + 1)
        n.clip()
        n.fillStyle = css(blend([40, 50, 92], [214, 190, 190], clamp(day * 1.1)))
        n.fillRect(lx, ly, lw, lh)
        n.globalCompositeOperation = 'lighter'
        const g = glow[id] ?? 0
        const beam = (px: number, py: number, reach: number, colour: Rgb, much: number) => {
          if (much <= 0.004) return
          const [gx, gy] = [lx + px * k * s, ly + py * k * s]
          n.fillStyle = round(n, gx, gy, reach * k * s, css(colour, clamp(much)), css(colour, clamp(much) * 0.55), css(colour, 0))
          n.fillRect(lx, ly, lw, lh)
        }
        if (g > 0) {
          n.fillStyle = css([236, 208, 168], g * 0.72)
          n.fillRect(lx, ly, lw, lh)
          beam(bulb[0], bulb[1] + 6, 150, [255, 232, 190], g * 0.8)
        }
        const f = flame[id] ?? 0
        if (f > 0) {
          const flick = still ? 1 : 0.92 + Math.sin(time * 9 + i * 3 + r) * 0.05 + Math.sin(time * 23 + i) * 0.03
          beam(wick[0], wick[1] - 10, 92 * flick, [255, 176, 92], f * 0.95)
          beam(wick[0], wick[1] - 10, 200, [150, 80, 40], f * 0.5)
        }
        if (id === 'study') {
          if (evening.runs('homework')) beam(92, 70, 52, [255, 236, 190], 0.8)
          if (evening.runs('computer')) beam(150, 66, 62, [150, 200, 240], 0.5)
        }
        if (id === 'living') {
          if (evening.runs('match')) beam(160, 74, 96, [140, 214, 170], 0.45 + (still ? 0 : Math.sin(time * 5) * 0.06))
          if (evening.source === 'battery') beam(22, 74, 40, [150, 240, 180], 0.4)
        }
        if (id === 'bedroom' && evening.runs('phone')) beam(106, 78, 36, [130, 240, 190], 0.4)
        if (id === 'kitchen' && evening.runs('rice')) beam(81, 74, 30, [255, 170, 90], 0.4)
        if (id === 'door' && (evening.blown || evening.heat > 0.3)) beam(104, 52, 60, [255, 90, 60], evening.blown ? 0.5 + (still ? 0 : Math.sin(time * 6) * 0.2) : evening.heat * 0.6)
        n.restore()
      }),
    )
    // Outdoors shows through the windows as it is.
    n.globalCompositeOperation = 'source-over'
    n.fillStyle = '#fff'
    for (const [id, x, y, w, h] of [['study', 27, 24, 16, 38], ['bedroom', 40, 20, 16, 34], ['pump', 18, 22, 28, 24]] as const) {
      const r = layout.findIndex((row) => row.includes(id))
      const [rx, ry] = spot(r, layout[r].indexOf(id))
      const [lx, ly] = at(rx + x * k, ry + y * k)
      n.fillRect(lx, ly, w * k * s, h * k * s)
    }
    c.save()
    c.globalCompositeOperation = 'multiply'
    c.imageSmoothingEnabled = true
    c.beginPath()
    c.rect(left, oy - SLAB * k, (across_() + 8) * k, ground - oy + (SLAB + FOOT) * k)
    c.clip()
    c.drawImage(night, left, top, night.width / s, night.height / s)
    c.restore()
  }

  const stop = eachFrame((dt, now) => {
    time = now
    onFrame(dt)
    lay()
    if (!made) return
    const evening = current()
    const { street, blown, low } = evening
    const sky = skyAt(evening.now)
    c.setTransform(ratio, 0, 0, ratio, 0, 0)
    dark = ease(dark, street ? 0 : 1, 3, dt)
    moodFor -= dt
    if (moodFor <= 0) mood = 'calm'

    // Sky, stars and a moon
    c.fillStyle = down(c, 0, horizon + 30, css(sky.top), css(sky.mid), css(sky.low))
    c.fillRect(0, 0, width, height)
    const clear = clamp((1 - sky.day * 2.2) * (0.42 + dark * 0.58))
    if (clear > 0.01) {
      c.fillStyle = '#fff'
      for (const [x, y, size, phase] of stars) {
        c.globalAlpha = clear * (still ? 0.7 : 0.62 + 0.3 * Math.sin(time * 1.1 + phase * 3))
        c.fillRect(x * width, y * horizon * 0.86, size, size)
      }
      c.globalAlpha = 1
    }
    const rise = portion(evening.now, 350, 600)
    const [mx, my, size] = [lerp(width * 0.1, width * 0.9, 0.18 + rise * 0.5), lerp(horizon * 0.84, Math.min(horizon * 0.6, above + clamp(width * 0.016, 10, 20) * 1.7), smooth(portion(rise, 0, 0.55))), clamp(width * 0.016, 10, 20)]
    if (rise > 0) {
      c.globalAlpha = portion(rise, 0, 0.1) * 0.95
      dot(c, mx, my, size * 4, round(c, mx, my, size * 4, 'rgb(255 244 214 / 0.3)', 'rgb(255 244 214 / 0)'))
      dot(c, mx, my, size, round(c, mx - size * 0.3, my - size * 0.3, size * 1.5, '#fffbe9', '#e9dfc0'))
      c.globalAlpha = 1
    }

    // Mountains, valley, town
    const far = outside.dusk
    const [fw, fh] = [width * 1.06, (far.height / far.width) * width * 1.06]
    const evenly = clamp(sky.day * 1.5)
    c.drawImage(outside.night, -width * 0.03, horizon - fh + 16, fw, fh)
    if (evenly > 0.01) {
      c.globalAlpha = evenly
      c.drawImage(far, -width * 0.03, horizon - fh + 16, fw, fh)
      c.globalAlpha = 1
    }
    c.drawImage(outside.land, 0, horizon - 40, width, outside.land.height / ratio)
    c.fillStyle = down(c, horizon - 40, height, css([10, 24, 48], 0.62 * (1 - sky.day)), css([8, 18, 34], 0.72 * (1 - sky.day)))
    c.fillRect(0, horizon + 4, width, height - horizon)
    for (const block of city) {
      const goal = street ? 1 : 0
      block.glow = ease(block.glow, goal, (street ? dark < 1 - block.late * 0.9 : dark > block.late * 0.9) ? 14 : 0, dt)
      const y = block.base - (HIGH / (HIGH + 12)) * block.high
      if (block.glow < 0.99) c.drawImage(block.dark, block.x, y, block.wide, block.high)
      if (block.glow > 0.01) {
        c.globalAlpha = block.glow
        c.drawImage(block.lit, block.x, y, block.wide, block.high)
        c.globalAlpha = 1
      }
    }
    wires(evening)

    // The house and everybody in it
    c.drawImage(house, ox - 4 * k, oy - SLAB * k, house.width / ratio, house.height / ratio)
    const flicker = evening.next - evening.now < 5 && street && !still ? (Math.sin(time * 31) > 0.1 ? 1 : 0.35) : 1
    layout.forEach((row, r) =>
      row.forEach((id, i) => {
        const [x, y] = spot(r, i)
        const power = street && !blown ? (low ? 0.5 + (still ? 0 : Math.sin(time * 4 + i) * 0.04) : 1) * flicker : evening.source === 'battery' && id === 'living' ? 0.28 : 0
        glow[id] = ease(glow[id] ?? 1, power * (evening.heat > 0.15 && !still ? 0.86 + Math.sin(time * 47 + i) * 0.14 * evening.heat : 1), power > (glow[id] ?? 1) ? 13 : 9, dt)
        flame[id] = ease(flame[id] ?? 0, !street && !blown && dark > 0.45 + ((i * 2 + r) % 3) * 0.17 ? 1 : 0, 5, dt)
        c.save()
        c.beginPath()
        c.rect(x, y, ROOM.wide * k, ROOM.high * k)
        c.clip()
        c.translate(x, y)
        c.scale(k, k)
        actors[id](c, { evening, time, mood, still })
        if (flame[id] > 0.02 || (id === 'study' && !street)) candle(c, rooms[id].candle, time, 0.8, flame[id] > 0.2)
        // The bulb
        const [bx, by] = rooms[id].bulb
        line(c, [[bx, 0], [bx, by - 2]], '#4a4038', 1)
        box(c, bx - 2, by - 3, 4, 3, '#4a4038', 0.6)
        dot(c, bx, by + 2.4, 3.6, glow[id] > 0.2 ? '#fff6d8' : '#c9c2b0')
        c.restore()
      }),
    )
    // The roof is outdoors, so evening falls on it like on the rest of the valley.
    const px = k * ratio
    a.setTransform(1, 0, 0, 1, 0, 0)
    a.globalCompositeOperation = 'source-over'
    a.clearRect(0, 0, attic.width, attic.height)
    a.setTransform(px, 0, 0, px, 6 * px, 70 * px)
    roof(a, evening)
    a.setTransform(1, 0, 0, 1, 0, 0)
    a.globalCompositeOperation = 'source-atop'
    a.fillStyle = css([12, 24, 56], 0.58 * (1 - sky.day))
    a.fillRect(0, 0, attic.width, attic.height)
    c.drawImage(attic, ox - 6 * k, oy - (SLAB + 70) * k, attic.width / ratio, attic.height / ratio)
    light(evening, sky.day)

    // Bulbs shine by themselves
    c.globalCompositeOperation = 'lighter'
    layout.forEach((row, r) =>
      row.forEach((id, i) => {
        const [x, y] = spot(r, i)
        const [bx, by] = rooms[id].bulb
        const g = glow[id]
        if (g > 0.05) {
          const [gx, gy] = [x + bx * k, y + (by + 2.4) * k]
          dot(c, gx, gy, 30 * k, round(c, gx, gy, 30 * k, `rgb(255 226 160 / ${0.55 * g})`, `rgb(255 200 120 / ${0.12 * g})`, 'rgb(255 190 110 / 0)'))
        }
        if (flame[id] > 0.05) {
          const [wx, wy] = [x + rooms[id].candle[0] * k, y + (rooms[id].candle[1] - 13) * k]
          dot(c, wx, wy, 20 * k, round(c, wx, wy, 20 * k, `rgb(255 200 110 / ${0.6 * flame[id]})`, `rgb(255 150 60 / ${0.14 * flame[id]})`, 'rgb(255 140 50 / 0)'))
        }
      }),
    )
    c.globalCompositeOperation = 'source-over'

    // What people shout when the lights go or come
    cries = cries.filter((cry) => (cry.age += dt) < 2.1)
    for (const { text, room, age, at: from } of cries) {
      const r = layout.findIndex((row) => row.includes(room))
      const [x, y] = spot(r, layout[r].indexOf(room))
      const [hx, hy] = from ?? heads[room]
      const pop = Math.min(1, age * 7)
      const fade = 1 - portion(age, 1.7, 2.1)
      const font = clamp(12.5 * k, 13, 21)
      c.save()
      c.globalAlpha = fade
      c.translate(x + hx * k, y + (hy - 12) * k - age * 3)
      c.scale(pop, pop)
      c.font = `600 ${font}px Mukta, sans-serif`
      const w = c.measureText(text).width + font * 1.3
      const left = clamp(-w / 2, 8 - x - hx * k, width - 8 - x - hx * k - w)
      box(c, left, -font * 1.8, w, font * 1.7, '#fffaf0', font * 0.7)
      shape(c, [[-font * 0.36, -font * 0.16], [font * 0.36, -font * 0.16], [0, font * 0.42]], '#fffaf0')
      c.fillStyle = '#3a211a'
      c.textBaseline = 'middle'
      c.fillText(text, left + font * 0.65, -font * 0.9)
      c.restore()
    }
  })

  return {
    shout: (text, room = pick(Math.random, ['study', 'bedroom', 'living', 'kitchen'] as RoomName[])) => {
      cries = [...cries.filter((cry) => cry.room !== room), { text, room, age: 0 }]
    },
    feel: (next, seconds) => {
      mood = next
      moodFor = seconds
    },
    pet: (px, py) => {
      const pets = [
        { name: 'dog', room: 'door', from: [80, 88], to: [134, 122], at: [92, 96], says: 'भौ भौ!' },
        { name: 'cat', room: 'bedroom', from: [44, 68], to: [82, 94], at: [54, 74], says: 'म्याउँ' },
      ] as const
      for (const { name, room, from, to, at, says } of pets) {
        const r = layout.findIndex((row) => row.includes(room))
        const [x, y] = spot(r, layout[r].indexOf(room))
        const [u, v] = [(px - x) / k, (py - y) / k]
        if (u < from[0] || u > to[0] || v < from[1] || v > to[1]) continue
        cries = [...cries.filter((cry) => cry.room !== room), { text: says, room, age: 0, at: [...at] }]
        return name
      }
      return null
    },
    dispose: () => {
      stop()
      unfit()
    },
  }
}
