import { chance, draw, HIGH, lights, WIDE, type Drawing, type Pane } from './city.ts'
import type { Night } from './grid.ts'
import { calm, eachFrame, fitCanvas } from './kit/frame.ts'
import { clamp, ease, lerp, portion, seeded, smooth } from './kit/maths.ts'

export interface Cell {
  left: number
  top: number
  width: number
  height: number
}

export interface Stage {
  night: Night
  dispose: () => void
  /** Makes one place flicker, as it does when the power comes back. */
  switched: (area: number, on: boolean) => void
}

type Rgb = readonly [number, number, number]
const rgb = (hex: string): Rgb => {
  const n = Number.parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const css = (c: Rgb, alpha = 1) => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])} / ${alpha})`

/** The sky from dusk to dawn: hour, top, middle, horizon, mountain shadow, mountain light, daylight. */
const skies = (
  [
    [18, '#2f4a69', '#99678a', '#f4a27a', '#6c5a7c', '#ffc09a', 0.62],
    [18.8, '#1d3650', '#6a4f74', '#c97a72', '#4f4b6b', '#d99a8e', 0.36],
    [19.8, '#0c2230', '#1f3f4c', '#4b5563', '#24404c', '#58707a', 0.1],
    [21, '#07171c', '#0f2b33', '#1b434a', '#17363e', '#335860', 0],
    [27, '#07171c', '#0f2b33', '#1b434a', '#17363e', '#335860', 0],
    [28.4, '#10293a', '#2d5163', '#7a7381', '#33505f', '#7b8b97', 0.1],
    [29.3, '#28506a', '#8f7f91', '#f0a183', '#6b6c89', '#ffc7a3', 0.36],
    [30, '#3d7490', '#9fb6b8', '#ffd3a1', '#7d8ba3', '#fff0d2', 0.7],
  ] as const
).map(([hour, top, mid, low, shadow, light, day]) => ({ hour, top: rgb(top), mid: rgb(mid), low: rgb(low), shadow: rgb(shadow), light: rgb(light), day }))

function skyAt(hour: number) {
  let i = 1
  while (i < skies.length - 1 && hour > skies[i].hour) i++
  const [a, b] = [skies[i - 1], skies[i]]
  const t = portion(hour, a.hour, b.hour)
  return { top: blend(a.top, b.top, t), mid: blend(a.mid, b.mid, t), low: blend(a.low, b.low, t), shadow: blend(a.shadow, b.shadow, t), light: blend(a.light, b.light, t), day: lerp(a.day, b.day, t) }
}

const peaks = [
  [-0.03, 0.3], [0.05, 0.52], [0.1, 0.4], [0.17, 0.74], [0.235, 0.48], [0.3, 0.6], [0.355, 0.42], [0.43, 0.9], [0.5, 0.54], [0.56, 0.68], [0.61, 0.46], [0.7, 1], [0.775, 0.58], [0.84, 0.76], [0.905, 0.44], [0.97, 0.62], [1.05, 0.36],
] as const

/** Splits the places into rows that make each one as large as possible. */
function arrange(count: number, width: number, height: number, label: number) {
  let best = { across: 1, scale: 0 }
  for (let across = 1; across <= 4; across++) {
    const down = Math.ceil(count / across)
    const scale = Math.min(width / across / (WIDE + 14), (height / down - label) / (HIGH + 6), 2.3)
    if (scale > best.scale + 0.02) best = { across, scale }
  }
  const down = Math.ceil(count / best.across)
  const rows: number[][] = []
  let next = 0
  for (let r = 0; r < down; r++) {
    // Any gap goes at the back, where the hills are.
    const here = r === 0 ? count - best.across * (down - 1) : best.across
    rows.push(Array.from({ length: here }, () => next++))
  }
  return { rows, scale: best.scale }
}

interface Block {
  art: Drawing
  byColour: Pane[][]
  candles: Pane[]
  dark: HTMLCanvasElement
  lit: HTMLCanvasElement
  glow: number
  /** Seconds since it was last switched. */
  since: number
  on: boolean
  x: number
  base: number
}

export function createStage(canvas: HTMLCanvasElement, hole: HTMLElement, night: Night, onPlace: (cells: Cell[]) => void, onFrame: (dt: number) => void): Stage {
  const c = canvas.getContext('2d')!
  const still = calm()
  let width = 1
  let height = 1
  let ratio = 1
  let made = ''
  let scale = 1
  let label = 44
  /** Where the clock and meter end, so the moon can stay below them. */
  let clear = 0
  let rows: Array<{ areas: number[]; base: number }> = []
  let time = 0
  const stars = Array.from({ length: 150 }, ((random) => () => [random(), random() ** 1.5, 0.4 + random() * 1.1, random() * 7] as const)(seeded(4)))
  const halo = document.createElement('canvas')
  halo.width = halo.height = 128
  const h = halo.getContext('2d')!
  const soft = h.createRadialGradient(64, 64, 0, 64, 64, 64)
  soft.addColorStop(0, 'rgb(255 190 105 / 0.55)')
  soft.addColorStop(0.45, 'rgb(255 170 85 / 0.2)')
  soft.addColorStop(1, 'rgb(255 160 70 / 0)')
  h.fillStyle = soft
  h.fillRect(0, 0, 128, 128)

  const blocks: Block[] = night.areas.map(({ place, on }) => {
    const art = draw(place.id)
    const { random } = chance(place.id + ' candles')
    const small = art.panes.filter((pane) => pane.w < 7 && pane.h < 11 && pane.colour < 4)
    return {
      art,
      byColour: lights.map((_, i) => art.panes.filter((pane) => pane.colour === i)),
      candles: Array.from({ length: 5 }, () => small[Math.floor(random() * small.length)]),
      dark: document.createElement('canvas'),
      lit: document.createElement('canvas'),
      glow: on ? 1 : 0,
      since: 9,
      on,
      x: 0,
      base: 0,
    }
  })

  const unfit = fitCanvas(canvas, (w, high, r) => {
    width = w
    height = high
    ratio = r
    made = ''
  })

  function lay() {
    const box = hole.getBoundingClientRect()
    const home = canvas.getBoundingClientRect()
    const key = `${box.left} ${box.top} ${box.width} ${box.height} ${width} ${height} ${ratio}`
    if (key === made || box.width < 20 || box.height < 20) return
    made = key
    const [left, top] = [box.left - home.left, box.top - home.top]
    clear = top
    label = box.height < 330 ? 40 : box.height > 700 ? 54 : 48
    const plan = arrange(night.areas.length, box.width, box.height, label)
    scale = plan.scale
    const down = plan.rows.length
    const deep = box.height / down
    const cells: Cell[] = []
    rows = plan.rows.map((areas, r) => {
      const base = top + deep * (r + 1) - label
      // Rows with fewer places in them keep the same spacing, centred.
      const across = Math.max(...plan.rows.map((row) => row.length))
      const wide = Math.min(box.width / across, WIDE * scale * 1.32)
      areas.forEach((area, i) => {
        const x = left + box.width / 2 + (i - (areas.length - 1) / 2) * wide
        blocks[area].x = x
        blocks[area].base = base
        cells[area] = { left: x - wide / 2, top: base - Math.min(deep - label, (HIGH + 4) * scale), width: wide, height: Math.min(deep - label, (HIGH + 4) * scale) + label }
      })
      return { areas, base }
    })
    const px = scale * ratio
    for (const block of blocks) {
      for (const lit of [false, true]) {
        const sprite = lit ? block.lit : block.dark
        sprite.width = Math.ceil((WIDE + 16) * px)
        sprite.height = Math.ceil((HIGH + 12) * px)
        const s = sprite.getContext('2d')!
        s.setTransform(px, 0, 0, px, 8 * px, HIGH * px)
        block.art.paint(s, lit)
      }
    }
    onPlace(cells)
  }

  const stop = eachFrame((dt, now) => {
    time = now
    onFrame(dt)
    lay()
    if (!rows.length) return
    const { hour, heat, blown } = night
    const sky = skyAt(hour)
    c.setTransform(ratio, 0, 0, ratio, 0, 0)

    // Sky
    const horizon = rows[0].base
    const back = c.createLinearGradient(0, 0, 0, horizon)
    back.addColorStop(0, css(sky.top))
    back.addColorStop(0.55, css(sky.mid))
    back.addColorStop(1, css(sky.low))
    c.fillStyle = back
    c.fillRect(0, 0, width, horizon + 2)
    const dark = 1 - portion(sky.day, 0, 0.22)
    if (dark > 0.01) {
      c.fillStyle = '#fff'
      for (const [x, y, size, phase] of stars) {
        c.globalAlpha = dark * (still ? 0.6 : 0.45 + 0.35 * Math.sin(time * 1.3 + phase * 3))
        c.fillRect(x * width, y * horizon * 0.8, size, size)
      }
      // The moon crosses from left to right during the night.
      const t = portion(hour, 19.2, 29)
      const size = clamp(width * 0.018, 9, 19)
      const [mx, my] = [lerp(-0.05, 1.05, t) * width, lerp(horizon - 20, clear + size + 6, Math.sin(t * Math.PI) ** 0.6)]
      c.globalAlpha = dark * 0.95
      c.beginPath()
      c.arc(mx, my, size, -Math.PI * 0.62, Math.PI * 0.38)
      c.ellipse(mx, my, size * 0.55, size, -Math.PI * 0.12, Math.PI * 0.5, -Math.PI * 0.5, true)
      c.fillStyle = '#f6f1d8'
      c.fill()
      c.globalAlpha = 1
    }

    // Mountains
    const tall = clamp(horizon * 0.62, 60, 340)
    const wide = Math.max(width, tall * 3.4)
    const shift = (width - wide) / 2
    const at = ([x, y]: readonly [number, number]) => [shift + x * wide, horizon - y * tall] as const
    c.fillStyle = css(sky.shadow)
    c.beginPath()
    c.moveTo(shift - 40, horizon + 4)
    for (const peak of peaks) c.lineTo(...at(peak))
    c.lineTo(shift + wide + 40, horizon + 4)
    c.fill()
    const west = hour < 24
    c.fillStyle = css(sky.light, 0.85)
    for (let i = 1; i < peaks.length - 1; i++) {
      const [px, py] = peaks[i]
      if (py < peaks[i - 1][1] || py < peaks[i + 1][1]) continue
      const side = west ? peaks[i - 1] : peaks[i + 1]
      const [x, y] = at(peaks[i])
      const [sx, sy] = at(side)
      const [dx, dy] = [sx - x, sy - y]
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(sx, sy)
      c.lineTo(x + dx * 0.72, y + dy * 1.02)
      c.lineTo(x + dx * 0.6, y + dy * 0.8)
      c.lineTo(x + dx * 0.4, y + dy * 0.98)
      c.lineTo(x + dx * 0.26, y + dy * 0.6)
      c.lineTo(x - dx * 0.03, y + dy * (0.62 + 0.1 * Math.sin(px * 40)))
      c.fill()
    }
    // Haze where the hills begin.
    const haze = c.createLinearGradient(0, horizon - tall * 0.5, 0, horizon)
    haze.addColorStop(0, css(sky.low, 0))
    haze.addColorStop(1, css(sky.low, 0.75))
    c.fillStyle = haze
    c.fillRect(0, horizon - tall * 0.5, width, tall * 0.5 + 2)

    const awake = hour < 22 ? 1 : hour < 26 ? lerp(1, 0.34, smooth(portion(hour, 22, 26))) : lerp(0.34, 1, smooth(portion(hour, 27.5, 30)))
    const shaking = heat > 0.05 ? heat : 0

    rows.forEach(({ areas, base }, r) => {
      const depth = rows.length < 2 ? 0.7 : r / (rows.length - 1)

      // Poles and wires run behind the houses.
      const spacing = areas.length > 1 ? blocks[areas[1]].x - blocks[areas[0]].x : WIDE * scale * 1.3
      const first = blocks[areas[0]].x - spacing / 2
      const reach = Math.ceil(first / spacing) + 1
      const poleTop = base - 66 * scale
      c.strokeStyle = css(blend([12, 28, 30], sky.shadow, 0.25))
      c.lineWidth = Math.max(1, scale * 1.1)
      c.beginPath()
      for (let p = -reach; p < areas.length + reach + 1; p++) {
        const x = first + p * spacing
        c.moveTo(x, base + 6)
        c.lineTo(x, poleTop - 4 * scale)
        c.moveTo(x - 8 * scale, poleTop)
        c.lineTo(x + 8 * scale, poleTop)
        c.moveTo(x - 6 * scale, poleTop + 6 * scale)
        c.lineTo(x + 6 * scale, poleTop + 6 * scale)
      }
      c.stroke()
      c.lineWidth = Math.max(0.6, scale * 0.55)
      c.beginPath()
      for (let p = -reach; p < areas.length + reach; p++) {
        const [x1, x2] = [first + p * spacing, first + (p + 1) * spacing]
        for (const [dx, dy, sag] of [[-7, 0, 15], [7, 0, 17], [-5, 6, 19], [5, 6, 14]]) {
          c.moveTo(x1 + dx * scale, poleTop + dy * scale)
          c.quadraticCurveTo((x1 + x2) / 2, poleTop + (dy + sag * 2 + (still ? 0 : Math.sin(time * 0.8 + p + dy) * 0.8)) * scale, x2 + dx * scale, poleTop + dy * scale)
        }
      }
      c.stroke()

      for (const i of areas) {
        const block = blocks[i]
        const { art, x } = block
        const area = night.areas[i]
        block.since += dt
        const { since } = block
        // Tube lights never come on first time.
        const target = !block.on ? 0 : still || since > 0.42 ? 1 : since < 0.07 ? 0.8 : since < 0.15 ? 0.08 : since < 0.24 ? 0.9 : since < 0.31 ? 0.2 : 0.75
        block.glow = ease(block.glow, target, block.on ? 34 : 15, dt)
        let glow = block.glow
        if (shaking && glow > 0.1 && !still) glow *= 1 - shaking * 0.42 * (0.5 + 0.5 * Math.sin(time * 41 + i * 2.1)) * (0.6 + 0.4 * Math.sin(time * 67))
        const [left, top, w, high] = [x - (WIDE / 2 + 8) * scale, base - HIGH * scale, block.dark.width / ratio, block.dark.height / ratio]
        if (glow > 0.02) {
          c.globalCompositeOperation = 'lighter'
          c.globalAlpha = glow * 0.62
          c.drawImage(halo, x - WIDE * 0.86 * scale, base - HIGH * 1.02 * scale, WIDE * 1.72 * scale, HIGH * 1.5 * scale)
          c.globalCompositeOperation = 'source-over'
        }
        c.globalAlpha = 1
        c.drawImage(block.dark, left, top, w, high)
        const seen = Math.max(glow, sky.day * 0.6)
        if (seen > 0.01) {
          c.globalAlpha = seen
          c.drawImage(block.lit, left, top, w, high)
        }

        c.save()
        c.translate(x - (WIDE / 2) * scale, base)
        c.scale(scale, scale)
        if (glow > 0.12) {
          const late = Math.floor(time * 6)
          block.byColour.forEach((panes, colour) => {
            if (!panes.length) return
            // Televisions flicker, and signs stay on all night.
            c.globalAlpha = glow * (colour === 3 ? 0.62 + 0.38 * Math.abs(Math.sin(late * 1.7 + i)) : 1)
            c.fillStyle = lights[colour]
            c.beginPath()
            const share = colour > 3 ? 1 : awake
            for (const pane of panes) if (pane.turn <= share && glow > pane.turn * 0.7) c.rect(pane.x, pane.y, pane.w, pane.h)
            c.fill()
          })
        }
        if (glow < 0.4 && since > 0.5) {
          c.fillStyle = '#ff9d42'
          const shown = clamp((since - 0.5) / 1.5) * block.candles.length
          block.candles.forEach((pane, k) => {
            if (k > shown) return
            c.globalAlpha = (still ? 0.6 : 0.5 + 0.2 * Math.sin(time * 9 + k * 5) + 0.14 * Math.sin(time * 23 + k)) * (1 - glow)
            c.fillRect(pane.x + pane.w * 0.18, pane.y + pane.h * 0.3, pane.w * 0.64, pane.h * 0.7)
          })
          // People out with torches.
          c.globalCompositeOperation = 'lighter'
          for (let k = 0; k < 2; k++) {
            const walk = still ? 0.3 + k * 0.4 : 0.5 + 0.42 * Math.sin(time * (0.16 + k * 0.05) + k * 2.6 + i * 1.7)
            c.globalAlpha = 0.75 * clamp(since - 0.8)
            c.drawImage(halo, walk * WIDE - 9, -12, 18, 18)
            c.fillStyle = '#fff3cf'
            c.fillRect(walk * WIDE - 0.7, -3.6, 1.4, 1.4)
          }
          c.globalCompositeOperation = 'source-over'
        }
        for (const [k, [sx, sy]] of art.chimneys.entries()) {
          if (glow < 0.1) break
          for (let puff = 0; puff < 5; puff++) {
            const t = still ? puff / 5 : (time * 0.16 + puff / 5 + k * 0.13) % 1
            c.globalAlpha = 0.2 * (1 - t) * glow
            c.fillStyle = '#b9c4c0'
            c.beginPath()
            c.arc(sx + 3 + t * 34, sy - 4 - t * 20, 2.6 + t * 8, 0, Math.PI * 2)
            c.fill()
          }
        }
        if (night.active('monkey', i) && area.stuck > 0) drawMonkey(c, 146, -58, still ? 0 : Math.sin(time * 3) * 0.16)
        c.restore()
        c.globalAlpha = 1
      }

      // The slope in front, cut into terraces.
      const ground = blend(blend([31, 74, 68], [13, 38, 37], depth), sky.low, sky.day * 0.16)
      const lower = r + 1 < rows.length ? rows[r + 1].base : height
      const slope = c.createLinearGradient(0, base, 0, lower)
      slope.addColorStop(0, css(ground))
      slope.addColorStop(1, css(blend(ground, [8, 26, 27], 0.55)))
      const ridge = (x: number, drop: number) => base + drop - (0.5 - 0.5 * Math.cos(((x - first) / spacing) * Math.PI * 2 + Math.PI)) ** 3 * -1.5 * scale - Math.max(0, Math.cos(((x - first) / spacing) * Math.PI * 2)) ** 6 * 9 * scale
      c.fillStyle = slope
      c.beginPath()
      c.moveTo(-2, height)
      for (let x = -2; x <= width + 8; x += 8) c.lineTo(x, ridge(x, 0))
      c.lineTo(width + 2, height)
      c.fill()
      // Trees gather round the foot of each pole, and here and there down the slope.
      const random = seeded(r * 31 + areas.length)
      for (let k = 0; k < 46; k++) {
        const near = k < 26
        const p = Math.floor(random() * (areas.length + reach * 2 + 1)) - reach
        const x = near ? first + p * spacing + (random() - 0.5) * spacing * 0.3 : random() * width
        const y = near ? ridge(x, 2 * scale) : ridge(x, 0) + (0.22 + random() * 0.6) * Math.min(lower - base, 130 * scale)
        const size = (near ? 6 + random() * 6 : 3 + random() * 3) * scale
        const tint = random()
        // Keep the words clear.
        if (!near && areas.some((area) => Math.abs(blocks[area].x - x) < 74 * scale + 20 && y < base + label + 16)) continue
        c.fillStyle = css(near ? blend(ground, [66, 128, 96], 0.16 + tint * 0.16) : blend(ground, [6, 24, 24], 0.34 + tint * 0.2))
        c.beginPath()
        c.arc(x, y - size * 0.7, size, 0, Math.PI * 2)
        c.arc(x + size * 0.8, y - size * 0.3, size * 0.72, 0, Math.PI * 2)
        c.arc(x - size * 0.9, y - size * 0.2, size * 0.6, 0, Math.PI * 2)
        c.fill()
      }
      c.strokeStyle = css(blend(ground, [150, 200, 175], 0.3), 0.3)
      c.lineWidth = 1
      for (let k = 1; k * 13 < Math.min(lower - base, 150); k++) {
        c.beginPath()
        for (let x = -2; x <= width + 12; x += 12) {
          const y = ridge(x, k * 13 + Math.sin(x * 0.011 + k * 1.3 + r) * 3)
          if (x < 0) c.moveTo(x, y)
          else c.lineTo(x, y)
        }
        c.stroke()
      }
    })

    // Sparks fly when the fuse is close to going.
    if ((heat > 0.45 || blown > 2.2) && !still) {
      c.globalCompositeOperation = 'lighter'
      c.strokeStyle = '#d6f4ff'
      const seed = Math.floor(time * 18)
      if (seed % 3 || blown > 2.2) {
        const random = seeded(seed)
        const row = rows[Math.floor(random() * rows.length)]
        const block = blocks[row.areas[Math.floor(random() * row.areas.length)]]
        const spacing = row.areas.length > 1 ? blocks[row.areas[1]].x - blocks[row.areas[0]].x : WIDE * scale * 1.3
        const [sx, sy] = [block.x + (random() < 0.5 ? -0.5 : 0.5) * spacing, row.base - 64 * scale]
        c.lineWidth = 1.6
        c.beginPath()
        for (let k = 0; k < 9; k++) {
          const angle = random() * Math.PI * 2
          const far = (8 + random() * 22) * Math.max(0.7, scale)
          c.moveTo(sx, sy)
          c.lineTo(sx + Math.cos(angle) * far * 0.5 + (random() - 0.5) * 7, sy + Math.sin(angle) * far * 0.5 + (random() - 0.5) * 7)
          c.lineTo(sx + Math.cos(angle) * far, sy + Math.sin(angle) * far)
        }
        c.stroke()
        c.drawImage(halo, sx - 40 * scale, sy - 40 * scale, 80 * scale, 80 * scale)
      }
      c.globalCompositeOperation = 'source-over'
    }
  })

  return {
    night,
    switched(area, on) {
      blocks[area].on = on
      blocks[area].since = 0
    },
    dispose() {
      stop()
      unfit()
    },
  }
}

/** Hangs from the wire by one hand, looking pleased. */
function drawMonkey(c: CanvasRenderingContext2D, x: number, y: number, swing: number) {
  c.save()
  c.translate(x, y)
  c.rotate(swing)
  c.globalAlpha = 1
  c.strokeStyle = '#8a6242'
  c.lineCap = 'round'
  c.lineWidth = 3
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(-1, 13)
  c.moveTo(-3, 15)
  c.lineTo(-9, 21)
  c.moveTo(-3, 26)
  c.lineTo(-7, 33)
  c.moveTo(2, 26)
  c.lineTo(5, 33)
  c.stroke()
  c.lineWidth = 1.8
  c.beginPath()
  c.moveTo(3, 26)
  c.bezierCurveTo(14, 30, 16, 20, 11, 17)
  c.stroke()
  c.fillStyle = '#8a6242'
  c.beginPath()
  c.ellipse(-0.5, 20, 5, 8, 0, 0, Math.PI * 2)
  c.arc(3.6, 9.6, 5.6, 0, Math.PI * 2)
  c.arc(-2, 9.4, 2, 0, Math.PI * 2)
  c.arc(9.2, 9.4, 2, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#f0c9a4'
  c.beginPath()
  c.ellipse(3.6, 11, 4, 3.6, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#1b1410'
  c.beginPath()
  c.arc(2.2, 9.8, 0.8, 0, Math.PI * 2)
  c.arc(5, 9.8, 0.8, 0, Math.PI * 2)
  c.fill()
  c.strokeStyle = '#1b1410'
  c.lineWidth = 0.7
  c.beginPath()
  c.arc(3.6, 11.2, 1.8, 0.3, Math.PI - 0.3)
  c.stroke()
  c.restore()
}
