import { between, pick, seeded, type Random } from './kit/maths.ts'

export type PlaceName = 'thamel' | 'patan' | 'swayambhu' | 'baneshwor' | 'hospital' | 'balaju' | 'kirtipur' | 'bhaktapur'

/** Every neighbourhood is drawn 200 units wide, standing on y = 0. */
export const WIDE = 200
export const HIGH = 136

export interface Pane {
  x: number
  y: number
  w: number
  h: number
  colour: number
  /** From 0 to 1: how soon it comes on, and how late people stay up. */
  turn: number
}

export interface Drawing {
  /** Paints the walls and roofs, either in the dark or with the street lit. */
  paint: (c: CanvasRenderingContext2D, lit: boolean) => void
  panes: Pane[]
  /** Chimney tops, for smoke. */
  chimneys: Array<[number, number]>
  /** Where a wire can be tied. */
  top: [number, number]
}

/** Window light: bulbs, tube lights and televisions. */
export const lights = ['#ffd27a', '#ffb84f', '#e9f7ff', '#8cc4ff', '#ff6fae', '#58dbe6', '#8ce872', '#fff0c2'] as const

type Rgb = [number, number, number]
const rgb = (hex: string): Rgb => {
  const n = Number.parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
const mix = (a: Rgb, b: Rgb, t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(' ')})`
const NIGHT = rgb('#0b2124')
const LAMP = rgb('#ffb45c')

type Step = (c: CanvasRenderingContext2D, shade: (hex: string, light?: number) => string, lit: boolean) => void

class Sketch {
  steps: Step[] = []
  panes: Pane[] = []
  chimneys: Array<[number, number]> = []
  readonly random: Random
  constructor(random: Random) {
    this.random = random
  }

  /** Something solid, which hides any windows behind it. */
  box(x: number, y: number, w: number, h: number, colour: string, light = 0) {
    this.panes = this.panes.filter((p) => p.x + p.w < x || p.x > x + w || p.y + p.h < y || p.y > y + h)
    this.steps.push((c, shade) => {
      c.fillStyle = shade(colour, light)
      c.fillRect(x, y, w, h)
    })
  }

  shape(points: Array<[number, number]>, colour: string, light = 0) {
    this.steps.push((c, shade) => {
      c.fillStyle = shade(colour, light)
      c.beginPath()
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
      c.fill()
    })
  }

  line(points: Array<[number, number]>, colour: string, width: number) {
    this.steps.push((c, shade) => {
      c.strokeStyle = shade(colour)
      c.lineWidth = width
      c.lineCap = 'round'
      c.beginPath()
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
      c.stroke()
    })
  }

  pane(x: number, y: number, w: number, h: number, colour = -1) {
    const roll = this.random()
    this.steps.push((c) => {
      c.fillStyle = '#081618'
      c.fillRect(x, y, w, h)
    })
    this.panes.push({ x, y, w, h, colour: colour >= 0 ? colour : roll < 0.5 ? 0 : roll < 0.74 ? 1 : roll < 0.93 ? 2 : 3, turn: this.random() })
  }

  tree(x: number, size: number) {
    const lean = between(this.random, -1, 1)
    this.steps.push((c, shade) => {
      c.fillStyle = shade('#4a3524')
      c.fillRect(x - 0.8, -size * 0.5, 1.6, size * 0.5)
      for (const [dx, dy, r, light] of [
        [-0.25, 0.72, 0.36, -0.12],
        [0.26, 0.68, 0.34, -0.06],
        [0.02 + lean * 0.05, 1, 0.42, 0.04],
      ]) {
        c.fillStyle = shade('#3f7a53', light)
        c.beginPath()
        c.arc(x + dx * size, -dy * size, r * size, 0, Math.PI * 2)
        c.fill()
      }
    })
  }

  /** A street lamp. Its light only shows when the power's on. */
  lamp(x: number, height = 17) {
    this.steps.push((c, shade, lit) => {
      if (lit) {
        const pool = c.createRadialGradient(x + 4, -height + 1, 0, x + 4, -height + 1, height * 1.3)
        pool.addColorStop(0, 'rgb(255 214 130 / 0.85)')
        pool.addColorStop(0.15, 'rgb(255 190 95 / 0.35)')
        pool.addColorStop(1, 'rgb(255 170 70 / 0)')
        c.fillStyle = pool
        c.fillRect(x - height * 1.4, -height * 2.3, height * 3, height * 2.5)
      }
      c.strokeStyle = shade('#53605f')
      c.lineWidth = 1
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x, -height)
      c.lineTo(x + 4, -height - 0.6)
      c.stroke()
    })
  }

  /** The black water tank on every roof. */
  tank(x: number, y: number) {
    this.box(x, y - 7, 7, 7, '#1b2224')
    this.box(x + 1.5, y - 8.4, 4, 1.6, '#1b2224')
    this.line([[x + 1, y - 4.6], [x + 6, y - 4.6]], '#46565a', 0.6)
  }

  flags(x1: number, y1: number, x2: number, y2: number, sag = 6) {
    const colours = ['#3f74d6', '#f3efe4', '#d8463c', '#4f9b46', '#f0c13c']
    const count = Math.max(4, Math.round(Math.hypot(x2 - x1, y2 - y1) / 5))
    const at = (t: number): [number, number] => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + sag * 4 * t * (1 - t)]
    this.line(Array.from({ length: 11 }, (_, i) => at(i / 10)), '#8b8f86', 0.4)
    for (let i = 1; i < count; i++) {
      const [x, y] = at(i / count)
      this.steps.push((c, shade) => {
        c.fillStyle = shade(colours[i % 5], 0.12)
        c.fillRect(x - 1.5, y, 3, 3.6)
      })
    }
  }

  /** A brick or plastered house with a flat roof, the way most of the valley is built. */
  house(x: number, w: number, floors: number, colour: string, extras = true) {
    const { random } = this
    const floor = 13
    const height = floors * floor + 4
    this.box(x, -height, w, height, colour)
    this.box(x + w * 0.84, -height, w * 0.16, height, colour, -0.14)
    const count = Math.max(1, Math.floor((w - 3) / 8.4))
    const gap = (w - 3) / count
    for (let f = 0; f < floors; f++) {
      const y = -f * floor - floor
      this.box(x - 0.6, y - 1, w + 1.2, 1.6, '#b9b2a2')
      const shop = f === 0 && random() < 0.5
      if (shop) {
        this.pane(x + 2.5, y + 4, w * 0.44, 9, 0)
        this.box(x + w * 0.58, y + 3.6, w * 0.24, 9.4, '#4c3a2f')
        continue
      }
      for (let i = 0; i < count; i++) this.pane(x + 1.5 + gap * i + gap / 2 - 2.4, y + 3.4, 4.8, 6.4)
    }
    const top = -height
    this.box(x - 0.8, top - 1.2, w + 1.6, 2, '#b9b2a2')
    if (!extras) return
    const roll = random()
    if (w > 18 && roll < 0.75) {
      this.box(x + 2, top - 9, 9, 9, colour, -0.06)
      this.tank(x + 3, top - 9)
    } else this.tank(x + between(random, 2, w - 9), top - 1)
    if (roll > 0.35 && w > 21) this.shape([[x + w - 9, top - 1], [x + w - 1.5, top - 1], [x + w - 3.5, top - 6]], '#2b4a63')
    if (roll > 0.6) this.line([[x + w - 3, top], [x + w - 3, top - 11], [x + w - 6, top - 11]], '#8b8f86', 0.6)
  }

  /** A tiered temple. */
  temple(x: number, tiers: number, base: number, steps: number, scale = 1) {
    let y = 0
    for (let i = 0; i < steps; i++) {
      const w = base * 1.5 - i * (base * 0.62) / Math.max(1, steps)
      this.box(x - w / 2, y - 3.4 * scale, w, 3.4 * scale + 0.3, '#a56a4e', i % 2 ? 0.03 : -0.05)
      y -= 3.4 * scale
    }
    let w = base * 0.62
    for (let t = 0; t < tiers; t++) {
      const wall = (t ? 6.5 : 11) * scale
      this.box(x - w / 2, y - wall, w, wall, '#9a4f38')
      const doors = Math.max(1, Math.round(w / (9 * scale)))
      for (let i = 0; i < doors; i++) this.pane(x - w / 2 + (w / doors) * (i + 0.5) - 1.9 * scale, y - wall + 1.4 * scale, 3.8 * scale, wall - 1.8 * scale, 1)
      y -= wall
      const eave = w * 0.5 + 8.4 * scale
      const ridge = w * 0.36
      const rise = 8 * scale
      this.shape([[x - eave, y + 2.2 * scale], [x - eave - 1.6 * scale, y + 0.2 * scale], [x - ridge, y - rise], [x + ridge, y - rise], [x + eave + 1.6 * scale, y + 0.2 * scale], [x + eave, y + 2.2 * scale]], '#83432f')
      this.shape([[x + ridge * 0.2, y - rise], [x + ridge, y - rise], [x + eave + 1.6 * scale, y + 0.2 * scale], [x + eave, y + 2.2 * scale]], '#83432f', -0.12)
      this.line([[x - eave - 1.6 * scale, y + 0.4 * scale], [x - eave, y + 2.2 * scale], [x + eave, y + 2.2 * scale], [x + eave + 1.6 * scale, y + 0.4 * scale]], '#d9a441', 0.8 * scale)
      y -= rise - 0.4
      w *= 0.76
    }
    this.shape([[x - 2.4 * scale, y + 0.5], [x + 2.4 * scale, y + 0.5], [x + 1.1 * scale, y - 4 * scale], [x, y - 9 * scale], [x - 1.1 * scale, y - 4 * scale]], '#e8b84a', 0.1)
    return y
  }
}

const walls = ['#a8573d', '#b8674a', '#c9c0ac', '#d99a83', '#7fa6ad', '#d8b36a', '#93ad84', '#9c5a48']

const makers: Record<PlaceName, (s: Sketch) => [number, number]> = {
  patan(s) {
    s.house(4, 30, 3, walls[0])
    s.house(166, 30, 4, walls[2])
    s.house(140, 25, 3, walls[1])
    s.house(28, 24, 2, walls[5])
    s.tree(196, 14)
    s.temple(112, 2, 34, 2)
    s.temple(72, 3, 42, 3)
    s.lamp(136)
    s.lamp(38)
    return [181, -66]
  },
  thamel(s) {
    const rows: Array<[number, number, number, string]> = [[6, 27, 5, walls[2]], [34, 24, 7, walls[7]], [59, 30, 5, walls[3]], [90, 23, 8, walls[4]], [114, 28, 6, walls[5]], [143, 24, 7, walls[0]], [168, 27, 5, walls[6]]]
    for (const [x, w, f, colour] of rows) s.house(x, w, f, colour)
    // Signboards, stuck out over the street.
    const { random } = s
    for (const [i, [x, w, f]] of rows.entries())
      for (let k = 0; k < 2; k++) {
        const y = -between(random, 14, f * 13 - 14)
        const tall = random() < 0.55
        const [sw, sh] = tall ? [5.4, between(random, 15, 23)] : [between(random, 13, 18), 6]
        const sx = k ? x + w - (tall ? 3 : 13) : x - (tall ? 2 : -2)
        s.box(sx - 0.7, y - 0.7, sw + 1.4, sh + 1.4, '#222c2e')
        s.pane(sx, y, sw, sh, 4 + ((i + k * 2) % 4))
      }
    s.flags(47, -95, 102, -108, 9)
    s.flags(102, -108, 156, -95, 9)
    return [101, -112]
  },
  swayambhu(s) {
    // The hill, its trees, and the stupa on top.
    s.shape([[14, 0], [30, -17], [54, -33], [78, -41], [122, -41], [146, -32], [170, -17], [188, 0]], '#2f5a41')
    for (const [x, y, size] of [[30, -12, 15], [45, -23, 16], [58, -31, 14], [147, -28, 16], [160, -19, 15], [173, -10, 14], [38, -8, 13], [165, -6, 13], [52, -14, 14], [150, -11, 14]] as const) {
      const at = s.steps.length
      s.tree(x, size)
      const draw = s.steps[at]
      s.steps[at] = (c, shade, lit) => {
        c.save()
        c.translate(0, y)
        draw(c, shade, lit)
        c.restore()
      }
    }
    // Three hundred and sixty-five steps, more or less.
    s.shape([[95, 0], [105, 0], [102.5, -41], [97.5, -41]], '#8d8577')
    for (let i = 1; i < 14; i++) s.line([[95.4 + i * 0.18, -i * 2.9], [104.6 - i * 0.18, -i * 2.9]], '#5f594e', 0.6)
    s.box(70, -46, 60, 5.4, '#d8d1c0')
    s.steps.push((c, shade) => {
      c.fillStyle = shade('#f4efe3')
      c.beginPath()
      c.ellipse(100, -46, 26, 21, 0, Math.PI, 0)
      c.fill()
      c.fillStyle = shade('#f4efe3', -0.14)
      c.beginPath()
      c.ellipse(100, -46, 26, 21, 0, -Math.PI * 0.36, 0)
      c.lineTo(112, -46)
      c.fill()
    })
    s.box(90, -78, 20, 12, '#e2ac3f')
    s.steps.push((c, shade) => {
      for (const side of [-1, 1]) {
        c.fillStyle = shade('#fffaf0', 0.1)
        c.beginPath()
        c.ellipse(100 + side * 4.8, -72.6, 3.4, 1.7, 0, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = shade('#1d3f8a')
        c.beginPath()
        c.arc(100 + side * 4.8, -72.4, 1.3, 0, Math.PI * 2)
        c.fill()
      }
      c.strokeStyle = shade('#1b2224')
      c.lineWidth = 0.8
      c.beginPath()
      c.arc(100.4, -69.4, 1, -2.4, 1.6)
      c.moveTo(91.5, -75)
      c.quadraticCurveTo(95, -77, 98.6, -75)
      c.moveTo(101.4, -75)
      c.quadraticCurveTo(105, -77, 108.5, -75)
      c.stroke()
    })
    for (let i = 0; i < 13; i++) s.box(100 - (8.2 - i * 0.54), -80 - i * 2.1, (8.2 - i * 0.54) * 2, 1.8, '#e8b84a', i % 2 ? 0.04 : -0.1)
    s.shape([[97, -107], [103, -107], [100, -117]], '#e8b84a', 0.1)
    s.flags(100, -106, 40, -40, 9)
    s.flags(100, -106, 160, -38, 9)
    s.house(2, 25, 2, walls[1])
    s.house(172, 26, 3, walls[2])
    s.house(28, 22, 1, walls[5], false)
    for (const x of [74, 82, 90, 110, 118, 126]) s.pane(x - 1.2, -45, 2.4, 3.4, 1)
    s.lamp(62)
    s.lamp(132)
    return [185, -52]
  },
  baneshwor(s) {
    const { random } = s
    const tower = (x: number, w: number, floors: number, colour: string) => {
      const h = floors * 9.4 + 6
      s.box(x, -h, w, h, colour)
      s.box(x + w * 0.8, -h, w * 0.2, h, colour, -0.13)
      s.box(x - 1, -h - 1.6, w + 2, 2.4, '#b9b2a2')
      const count = Math.floor((w - 3) / 6.4)
      const gap = (w - 3) / count
      for (let f = 0; f < floors; f++) {
        for (let i = 0; i < count; i++) s.pane(x + 1.5 + gap * i + gap / 2 - 1.9, -f * 9.4 - 9.4, 3.8, 5.4)
        s.line([[x + 1, -f * 9.4 - 2.6], [x + w - 1, -f * 9.4 - 2.6]], '#8f8b80', 0.5)
      }
      s.tank(x + 3, -h - 1.4)
      if (random() < 0.7) s.line([[x + w - 5, -h], [x + w - 5, -h - 13]], '#8b8f86', 0.7)
    }
    s.house(3, 25, 3, walls[5])
    tower(30, 33, 10, '#b7c0bd')
    tower(98, 30, 12, '#c9b99c')
    tower(66, 29, 8, '#9db0b6')
    tower(131, 34, 9, '#c4a08e')
    s.house(168, 28, 4, walls[3])
    s.box(150, -40, 29, 17, '#222c2e')
    s.pane(151.4, -38.6, 26.2, 14.2, 5)
    s.lamp(24)
    s.lamp(163)
    return [113, -121]
  },
  hospital(s) {
    s.house(4, 26, 3, walls[1])
    s.house(170, 27, 3, walls[4])
    s.box(38, -74, 124, 74, '#dfe4df')
    s.box(143, -74, 19, 74, '#dfe4df', -0.12)
    s.box(36, -76.4, 128, 3.4, '#b9c4c0')
    for (let f = 0; f < 4; f++) for (let i = 0; i < 13; i++) if (Math.abs(i - 6) > 1.5 || f < 1 || f > 3) s.pane(42.5 + i * 8.9, -f * 17 - 15, 6.2, 8.6, 2)
    s.box(80, -98, 40, 98, '#eef2ec')
    s.box(78.5, -100, 43, 3, '#b9c4c0')
    s.box(88, -92, 24, 24, '#17704f')
    s.pane(97, -89.5, 6, 19, 7)
    s.pane(90.5, -83, 19, 6, 7)
    for (let f = 0; f < 3; f++) for (let i = 0; i < 3; i++) s.pane(84.5 + i * 11.6, -f * 15 - 33, 8, 8.6, 2)
    s.box(82, -15, 36, 3, '#17704f')
    s.pane(90, -12, 20, 12, 7)
    // An ambulance outside.
    s.box(126, -11, 22, 8.6, '#eef2ec', 0.05)
    s.box(143, -9.6, 5, 5, '#2b4a63')
    s.box(126, -6.4, 22, 1.8, '#d8463c')
    s.steps.push((c, shade) => {
      c.fillStyle = shade('#14191a')
      for (const x of [131, 143]) {
        c.beginPath()
        c.arc(x, -2.2, 2.3, 0, Math.PI * 2)
        c.fill()
      }
    })
    s.pane(133, -13, 4, 2, 5)
    s.tree(33, 17)
    s.tree(167, 15)
    return [120, -100]
  },
  balaju(s) {
    s.house(172, 25, 3, walls[7])
    // Chimneys behind the sheds.
    for (const [x, h] of [[42, 116], [62, 100]] as const) {
      s.shape([[x - 5, 0], [x + 5, 0], [x + 3.4, -h], [x - 3.4, -h]], '#b08a78')
      for (const y of [0.97, 0.85]) s.shape([[x - 3.7, -h * y], [x + 3.7, -h * y], [x + 4, -h * (y - 0.06)], [x - 4, -h * (y - 0.06)]], '#c2473a')
      s.chimneys.push([x, -h])
    }
    s.box(12, -44, 150, 44, '#8fa09c')
    s.box(12, -44, 150, 3, '#c3ccc6')
    for (let i = 0; i < 5; i++) {
      const x = 12 + i * 30
      s.shape([[x, -44], [x, -62], [x + 30, -44]], '#768985', i % 2 ? 0.03 : -0.04)
      s.pane(x + 1.5, -58, 3.4, 13, 7)
      s.pane(x + 4, -35, 9.6, 15, 0)
      s.pane(x + 16.4, -35, 9.6, 15, 0)
      s.line([[x + 8.8, -35], [x + 8.8, -20]], '#5b6b68', 0.8)
      s.line([[x + 21.2, -35], [x + 21.2, -20]], '#5b6b68', 0.8)
    }
    s.box(76, -16, 24, 16, '#4b5a5a')
    s.pane(78, -13, 20, 13, 1)
    s.box(4, -20, 12, 20, '#a8573d')
    s.lamp(168, 21)
    s.lamp(20, 21)
    return [160, -62]
  },
  kirtipur(s) {
    s.house(2, 24, 3, walls[0])
    s.house(24, 21, 4, walls[2])
    s.house(172, 26, 3, walls[5])
    s.box(48, -46, 122, 46, '#b8674a')
    s.box(155, -46, 15, 46, '#b8674a', -0.12)
    s.box(45, -49, 128, 3.6, '#d8d1c0')
    for (let f = 0; f < 3; f++) for (let i = 0; i < 11; i++) if (i !== 5) s.pane(52 + i * 10.6, -f * 14.6 - 13, 6.2, 8.4)
    // The clock tower.
    s.box(101, -92, 18, 92, '#c9b99c')
    s.box(114.5, -92, 4.5, 92, '#c9b99c', -0.14)
    s.shape([[98, -92], [122, -92], [110, -108]], '#83432f')
    s.steps.push((c, shade, lit) => {
      c.fillStyle = lit ? '#fff4d0' : shade('#e9e2d0')
      c.beginPath()
      c.arc(109, -79, 6.4, 0, Math.PI * 2)
      c.fill()
      c.strokeStyle = '#1b2224'
      c.lineWidth = 1
      c.beginPath()
      c.moveTo(109, -83)
      c.lineTo(109, -79)
      c.lineTo(112.4, -77.4)
      c.stroke()
    })
    s.pane(105.5, -62, 7, 11, 0)
    s.pane(105.5, -13, 7, 13, 0)
    s.tree(48, 16)
    s.tree(168, 18)
    s.tree(140, 11)
    s.lamp(86)
    s.lamp(128)
    return [110, -108]
  },
  bhaktapur(s) {
    s.house(3, 26, 3, walls[1])
    s.house(29, 23, 2, walls[7])
    s.house(172, 26, 3, walls[0])
    s.house(147, 26, 2, walls[2])
    s.temple(42, 1, 24, 1)
    s.temple(100, 5, 50, 5, 0.96)
    s.tree(142, 13)
    s.lamp(66)
    s.lamp(130)
    return [185, -52]
  },
}

export function draw(id: PlaceName): Drawing {
  const sketch = new Sketch(seeded(id))
  const top = makers[id](sketch)
  return {
    panes: sketch.panes,
    chimneys: sketch.chimneys,
    top,
    paint(c, lit) {
      const shade = (hex: string, light = 0) => {
        const base = rgb(hex).map((v) => Math.max(0, Math.min(255, v * (1 + light)))) as Rgb
        if (!lit) return mix(base, NIGHT, 0.76)
        const warm = base.map((v, i) => v * 0.8 + LAMP[i] * 0.2) as Rgb
        return mix(warm, NIGHT, 0.4)
      }
      for (const step of sketch.steps) step(c, shade, lit)
    },
  }
}

/** For places that are picked by chance, such as which windows have a candle. */
export const chance = (id: string) => {
  const random = seeded(id)
  return { random, one: <T>(list: readonly T[]) => pick(random, list) }
}
