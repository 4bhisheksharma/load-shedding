import { clamp, lerp, portion, seeded, smooth } from './maths.ts'

export type Rgb = readonly [number, number, number]

export interface Range {
  seed: number
  /** Peaks across the picture. */
  peaks?: number
  /** How many peaks along the range the picture begins. */
  start?: number
  /** 1 is all sharp ridges, 0 is rolling hills. */
  sharp?: number
  /** How much of the height the tallest peak takes. */
  tall?: number
  /** Colours in sun and in shade: snow or meadow on gentle ground, bare rock on steep ground. */
  sun: Rgb
  shade: Rgb
  rock: Rgb
  rockShade: Rgb
  /** How steep ground must be before it is bare. High numbers leave it all covered. */
  bare?: number
  /** Colour of the air, and how much of it lies in front of the far end and the foot. */
  haze: Rgb
  far?: number
  foot?: number
  /** Where the light comes from: -1 is left, 1 is right. */
  light?: number
}

/** Gradient noise, -1 to 1, the usual kind for land and clouds. */
export function noise(seed: number) {
  const random = seeded(seed)
  const order = Uint8Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const kept = order[i]
    order[i] = order[j]
    order[j] = kept
  }
  const turn = Float32Array.from({ length: 512 }, (_, i) => (i % 2 ? Math.sin : Math.cos)((Math.floor(i / 2) / 256) * Math.PI * 2))
  const slope = (ix: number, iy: number, x: number, y: number) => {
    const i = order[(order[ix & 255] + iy) & 255] * 2
    return turn[i] * x + turn[i + 1] * y
  }
  return (x: number, y: number) => {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const fx = x - ix
    const fy = y - iy
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    return lerp(lerp(slope(ix, iy, fx, fy), slope(ix + 1, iy, fx - 1, fy), u), lerp(slope(ix, iy + 1, fx, fy - 1), slope(ix + 1, iy + 1, fx - 1, fy - 1), u), v) * 1.5
  }
}

/**
 * Paints mountains from a real landscape, built from noise and lit from one side,
 * so the ridges, faces and gullies fall where they would on the ground.
 * The picture is see-through above the skyline.
 */
export function paintRange(width: number, height: number, range: Range): HTMLCanvasElement {
  const { seed, peaks = 6, start = 0, sharp = 1, tall = 0.8, sun, shade, rock, rockShade, bare = 0.5, haze, far = 0.35, foot = 0.9, light = -0.7 } = range
  const w = Math.max(2, Math.round(width))
  const h = Math.max(2, Math.round(height))
  const depth = 120
  const at = noise(seed)
  const across = peaks / w
  const land = new Float32Array((w + 1) * (depth + 1))
  let top = 0
  for (let z = 0; z <= depth; z++) {
    const away = z / depth
    const rise = smooth(portion(away, 0, 0.62)) * (1 - 0.35 * portion(away, 0.7, 1))
    for (let x = 0; x <= w; x++) {
      const px = start + x * across
      const pz = away * 2.1
      // Bends the ridges, so they do not run straight.
      const bx = px + at(px * 0.7 + 9, pz * 0.7) * 0.34
      let sum = 0
      let strength = 1
      let share = 1
      let size = 1
      for (let i = 0; i < 5; i++) {
        const n = at(bx * size + i * 17.3, pz * size + i * 31.7)
        const crest = (1 - Math.abs(n)) ** 2
        const wave = 0.5 + 0.5 * n
        const value = lerp(wave, crest, sharp) * share
        share = lerp(1, clamp(value * 1.7), sharp)
        sum += value * strength
        strength *= lerp(0.36, 0.42, sharp)
        size *= 2.07
      }
      const value = (sum * 0.55 + (0.5 + 0.5 * at(px * 0.45 + 40, 7)) * 0.4) * rise
      land[z * (w + 1) + x] = value
      if (value > top) top = value
    }
  }

  const image = document.createElement('canvas')
  image.width = w
  image.height = h
  const c = image.getContext('2d')!
  const picture = c.createImageData(w, h)
  const { data } = picture
  const relief = (h * tall) / top
  // Ground is as steep as it would be with peaks of a natural width, whatever the shape of the picture.
  const lie = (w / peaks / h) * 0.69
  const back = h * (1 - tall) * 0.7
  const [lx, ly, lz] = [light, 0.5, -0.5]
  const long = Math.hypot(lx, ly, lz)
  // How much sun, bare rock and air there is at the last step and at this one.
  const last = [0, 0, 0]
  const now = [0, 0, 0]
  for (let x = 0; x < w; x++) {
    let filled = h
    let seen = false
    for (let z = 0; z < depth; z++) {
      const i = z * (w + 1) + x
      const y = h - (z / depth) * back - land[i] * relief
      const nx = (land[i] - land[i + 1]) * relief * lie
      const nz = ((land[i] - land[i + w + 1]) * relief * lie * depth * 0.5) / (w / peaks)
      const size = Math.hypot(nx, 1, nz)
      const speck = at(x * 0.17, z * 0.3) * 0.1 + at(x * 0.04, z * 0.08) * 0.12
      now[0] = smooth(portion((nx * lx + ly + nz * lz) / (size * long), 0.02, 0.8))
      now[1] = smooth(portion(1 - 1 / size + speck, bare, bare + 0.2))
      now[2] = far * (z / depth)
      if (y < filled) {
        const from = Math.max(0, Math.floor(y))
        const until = Math.ceil(filled)
        for (let row = from; row < until; row++) {
          const o = (row * w + x) * 4
          const t = seen ? clamp((filled - row) / Math.max(1, filled - y)) : 1
          const glow = lerp(last[0], now[0], t)
          const stone = lerp(last[1], now[1], t)
          const mist = clamp(lerp(last[2], now[2], t) + foot * portion(row, h * 0.42, h) ** 1.4)
          // A row shared with the ground in front keeps its share of it, which also softens the skyline.
          const cover = row === from ? 1 - (Math.max(0, y) - from) : 1
          const under = data[o + 3] / 255
          for (let k = 0; k < 3; k++) {
            const colour = lerp(lerp(lerp(shade[k], sun[k], glow), lerp(rockShade[k], rock[k], glow), stone), haze[k], mist)
            data[o + k] = under ? lerp(data[o + k], colour, cover * (row + 1 > filled ? 1 - (filled - Math.floor(filled)) : 1)) : colour
          }
          data[o + 3] = Math.max(data[o + 3], cover * 255)
        }
        filled = y
      }
      // Ground hidden behind a ridge is not joined to the ridge.
      seen = y <= filled
      last[0] = now[0]
      last[1] = now[1]
      last[2] = now[2]
    }
  }
  c.putImageData(picture, 0, 0)
  return image
}

const billow = (at: (x: number, y: number) => number, x: number, y: number) => {
  let sum = 0
  let strength = 0.5
  let size = 1
  for (let i = 0; i < 5; i++) {
    sum += (2.5 * Math.abs(at(x * size + i * 13.7, y * size + i * 7.9)) - 0.42) * strength
    strength *= 0.5
    size *= 2.03
  }
  return sum
}

export interface Cloud {
  seed: number
  sun?: Rgb
  shade?: Rgb
  /** Fills the whole width, like a sea of cloud seen from above, instead of one cloud. */
  sea?: boolean
}

/** A cloud: billows that catch the light on top, over a flat grey base. */
export function paintCloud(width: number, height: number, { seed, sun = [255, 255, 255], shade = [168, 192, 220], sea = false }: Cloud): HTMLCanvasElement {
  const w = Math.max(2, Math.round(width))
  const h = Math.max(2, Math.round(height))
  const at = noise(seed)
  const image = document.createElement('canvas')
  image.width = w
  image.height = h
  const c = image.getContext('2d')!
  const picture = c.createImageData(w, h)
  const { data } = picture
  const thick = new Float32Array(w * h)
  const zoom = (sea ? 2.6 : 3.1) / h
  for (let y = 0; y < h; y++) {
    const up = 1 - y / h
    for (let x = 0; x < w; x++) {
      const px = x * zoom
      const puffs = billow(at, px + 5, y * zoom * (sea ? 1.7 : 1.15))
      let body: number
      if (sea) body = portion(y / h, 0.02, 0.4) * 1.5 - 0.62 + at(px * 0.5, 3) * 0.3
      else {
        const across = (x / w) * 2 - 1
        const heap = Math.sqrt(1 - across * across) * (0.72 + 0.5 * at(px * 0.9 + 20, 1))
        body = (heap - up) * 1.5 - 0.16 - smooth(portion(up, 0.14, 0)) * 1.2
      }
      // Nothing reaches the edge of the picture, so nothing is cut off by it.
      const edge = Math.min(portion(y, 0, h * 0.12), sea ? 1 : Math.min(portion(x, 0, w * 0.07), portion(w - x, 0, w * 0.07)))
      thick[y * w + x] = body + puffs * 0.85 - (1 - edge) * 1.6
    }
  }
  const reach = Math.max(2, Math.round(h * 0.055))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const alpha = smooth(portion(thick[i], 0, 0.34))
      if (!alpha) continue
      // Brighter where there is less cloud between here and the sun, up and to the left.
      const toSun = thick[Math.max(0, y - reach) * w + Math.max(0, x - Math.round(reach * 0.6))]
      const low = sea ? portion(y / h, 0.3, 1) * 0.45 : portion(y / h, 0.42, 1) * 0.62
      const glow = clamp(0.82 + (thick[i] - toSun) * 0.95 - low)
      for (let k = 0; k < 3; k++) data[i * 4 + k] = lerp(shade[k], sun[k], glow)
      data[i * 4 + 3] = alpha * 255
    }
  }
  c.putImageData(picture, 0, 0)
  return image
}

/**
 * A square of ground seen from above and lit from the upper left, which repeats without a seam.
 * It holds only light and shade, to lay over whatever colour the ground is.
 */
export function paintRelief(size: number, { seed, sharp = 0.7, folds = 3, deep = 0.5, shade = [28, 48, 92] }: { seed: number; sharp?: number; folds?: number; deep?: number; shade?: Rgb }): HTMLCanvasElement {
  const at = noise(seed)
  const land = new Float32Array(size * size)
  // Blends four copies, each a full square apart, so that opposite edges meet.
  const wrapped = (x: number, y: number, period: number) => {
    const u = x / period
    const v = y / period
    return lerp(lerp(at(x, y), at(x - period, y), u), lerp(at(x, y - period), at(x - period, y - period), u), v)
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0
      let strength = 1
      let grow = 1
      for (let i = 0; i < 5; i++) {
        const n = wrapped((x / size) * folds * grow, (y / size) * folds * grow, folds * grow)
        sum += lerp(n, 1 - 2 * Math.abs(n), sharp) * strength
        strength *= 0.46
        grow *= 2
      }
      land[y * size + x] = sum
    }
  }
  const image = document.createElement('canvas')
  image.width = image.height = size
  const c = image.getContext('2d')!
  const picture = c.createImageData(size, size)
  const { data } = picture
  const steep = size / folds / 7
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const right = land[y * size + ((x + 1) % size)]
      const under = land[((y + 1) % size) * size + x]
      const lit = clamp(((right - land[i]) * 0.8 + (under - land[i]) * 0.6) * steep, -1, 1) * -1
      for (let k = 0; k < 3; k++) data[i * 4 + k] = lit > 0 ? 255 : shade[k]
      data[i * 4 + 3] = Math.abs(lit) ** 0.85 * (lit > 0 ? 0.62 : 1) * deep * 255
    }
  }
  c.putImageData(picture, 0, 0)
  return image
}
