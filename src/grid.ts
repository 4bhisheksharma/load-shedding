import { clamp, lerp, pick, seeded, type Random } from './kit/maths.ts'

/** A night runs from 6 in the evening to 6 in the morning, counted as hours 18 to 30. */
export const DUSK = 18
export const DAWN = 30
/** Seconds of play for each hour of the night. */
export const HOUR = 6.2
export const CHANCES = 3

export type PlaceName = 'thamel' | 'patan' | 'swayambhu' | 'baneshwor' | 'hospital' | 'balaju' | 'kirtipur' | 'bhaktapur'

export interface Place {
  id: PlaceName
  name: string
  /** Megawatts at an ordinary hour. */
  load: number
  /** Seconds in the dark before people lose patience. */
  patience: number
  /** How the load changes over the night, as [hour, share] points. */
  curve: ReadonlyArray<readonly [number, number]>
}

const homes = [[18, 0.85], [19, 1.15], [20.5, 1.2], [22, 0.95], [23.5, 0.6], [26, 0.45], [28, 0.55], [29, 0.95], [30, 1.05]] as const
const shrine = [[18, 1.2], [19.5, 1.1], [21, 0.8], [24, 0.5], [27, 0.55], [28.5, 1.1], [30, 1.25]] as const

export const places: readonly Place[] = [
  { id: 'patan', name: 'Patan', load: 10, patience: 16, curve: homes },
  { id: 'thamel', name: 'Thamel', load: 13, patience: 14, curve: [[18, 0.7], [20, 1.1], [22, 1.3], [24.5, 1.15], [26, 0.6], [28, 0.4], [30, 0.6]] },
  { id: 'swayambhu', name: 'Swayambhu', load: 7, patience: 19, curve: shrine },
  { id: 'baneshwor', name: 'Baneshwor', load: 15, patience: 15, curve: homes },
  { id: 'hospital', name: 'Hospital', load: 6, patience: 8, curve: [[18, 1.05], [24, 0.9], [30, 1.05]] },
  { id: 'balaju', name: 'Balaju', load: 18, patience: 22, curve: [[18, 1], [22, 1.05], [26, 0.8], [30, 1]] },
  { id: 'kirtipur', name: 'Kirtipur', load: 9, patience: 14, curve: [[18, 0.9], [20, 1.1], [23.5, 1.15], [25.5, 0.7], [28, 0.7], [30, 1]] },
  { id: 'bhaktapur', name: 'Bhaktapur', load: 11, patience: 17, curve: homes },
]

const along = (curve: Place['curve'], hour: number) => {
  for (let i = 1; i < curve.length; i++) if (hour <= curve[i][0]) return lerp(curve[i - 1][1], curve[i][1], (hour - curve[i - 1][0]) / (curve[i][0] - curve[i - 1][0]))
  return curve[curve.length - 1][1]
}

export interface Area {
  place: Place
  on: boolean
  /** From 1 (happy) down to 0 (on the phone to you). */
  patience: number
  /** Megawatts it uses, or would use, right now. */
  need: number
  /** Seconds before it can be switched again, after a fault. */
  stuck: number
  /** Every time it was switched, as [hour, on]. */
  diary: Array<[number, boolean]>
  lit: number
}

export type EventKind = 'wedding' | 'match' | 'rain' | 'turbine' | 'exam' | 'rice' | 'monkey'

export interface Happening {
  kind: EventKind
  from: number
  to: number
  /** Which area it happens in, if it's a local matter. */
  at: number
}

export interface News {
  kind: 'supply' | 'event' | 'blown' | 'back' | 'complaint' | 'lost' | 'morning'
  event?: EventKind
  area?: number
  up?: boolean
}

/** How much of what the city wants the river can give, through the night. */
const tight = [[18, 0.72], [19, 0.64], [20, 0.58], [22, 0.6], [24, 0.64], [26, 0.62], [28, 0.58], [30, 0.62]] as const

/** How far along the way from an easy night to a hard one, from 0 to 1. */
const strain = (number: number) => 1 - Math.exp(-(number - 1) / 6) + Math.max(0, number - 10) * 0.03

export class Night {
  areas: Area[]
  hour = DUSK
  supply = 0
  /** How close the main fuse is to blowing, from 0 to 1. */
  heat = 0
  /** Seconds of total darkness left after it blows. */
  blown = 0
  chances = CHANCES
  over: 'lost' | 'won' | null = null
  happenings: Happening[] = []
  readonly number: number
  private random: Random
  private told = new Set<Happening>()
  private nextSupply = 0

  constructor(number: number) {
    this.number = number
    this.random = seeded(number * 977 + 13)
    const count = Math.min(places.length, 3 + number)
    this.areas = places.slice(0, count).map((place) => ({ place, on: false, patience: 0.72 + this.random() * 0.2, need: 0, stuck: 0, diary: [], lit: 0 }))
    this.plan()
    this.measure()
    this.setSupply()
    // Start with a sensible share of the city already lit.
    let spare = this.supply
    for (const area of [...this.areas].sort((a, b) => a.place.patience - b.place.patience))
      if (Math.ceil(area.need) <= spare) {
        area.on = true
        spare -= Math.ceil(area.need)
      }
    for (const area of this.areas) area.diary.push([DUSK, area.on])
  }

  private find = (id: PlaceName) => this.areas.findIndex(({ place }) => place.id === id)

  private plan() {
    const { random, number } = this
    if (number < 2) return
    const kinds: EventKind[] = ['rain', 'turbine', 'wedding']
    if (number >= 3) kinds.push('match', 'rice')
    if (number >= 4) kinds.push('exam', 'monkey')
    const count = Math.min(5, 1 + Math.floor(number / 2))
    let at = DUSK + 1.2 + random()
    for (let i = 0; i < count && at < DAWN - 2; i++) {
      const left = kinds.filter((kind) => !this.happenings.some((one) => one.kind === kind) && (kind !== 'rice' || at < 21) && (kind !== 'match' || at < 24) && (kind !== 'exam' || at < 24.5))
      if (!left.length) break
      const kind = pick(random, left)
      const long = { wedding: 2.4, match: 1.8, rain: 2.2, turbine: 1.6, exam: 2.4, rice: 1.3, monkey: 1.1 }[kind]
      const homesOnly = this.areas.map((_, index) => index).filter((index) => !['hospital', 'balaju'].includes(this.areas[index].place.id))
      const where = kind === 'exam' ? this.find('kirtipur') : kind === 'monkey' ? this.find('swayambhu') : pick(random, homesOnly)
      if (where >= 0) this.happenings.push({ kind, from: at, to: at + long, at: where })
      at += Math.max(1.4, (DAWN - DUSK - 3) / count) * (0.8 + random() * 0.4)
    }
  }

  active(kind: EventKind, area = -1) {
    return this.happenings.some((one) => one.kind === kind && this.hour >= one.from && this.hour < one.to && (area < 0 || one.at === area))
  }

  /** Megawatts wanted by everything that's switched on. */
  get used() {
    return this.areas.reduce((sum, area) => sum + (area.on ? Math.round(area.need) : 0), 0)
  }

  private measure() {
    this.areas.forEach((area, i) => {
      let need = area.place.load * along(area.place.curve, this.hour)
      if (this.active('wedding', i)) need *= 1.6
      if (this.active('rice') && area.place.curve === homes) need *= 1.25
      area.need = Math.max(2, need)
    })
  }

  private setSupply() {
    const total = this.areas.reduce((sum, { place }) => sum + place.load * along(place.curve, this.hour), 0)
    let share = along(tight, this.hour) + lerp(0.14, -0.04, strain(this.number))
    if (this.active('rain')) share += 0.16
    if (this.active('turbine')) share -= 0.12
    const least = Math.max(...this.areas.map(({ need }) => Math.round(need)))
    this.supply = Math.max(least, Math.round(total * share))
    this.nextSupply = this.hour + 1.5
  }

  toggle(i: number) {
    const area = this.areas[i]
    if (this.over || this.blown > 0 || area.stuck > 0) return false
    area.on = !area.on
    area.diary.push([this.hour, area.on])
    return true
  }

  private cut(area: Area) {
    if (area.on) area.diary.push([this.hour, false])
    area.on = false
  }

  /** Moves the night on. Returns anything worth telling people about. */
  step(dt: number): News[] {
    const news: News[] = []
    if (this.over) return news
    this.hour += dt / HOUR
    for (const one of this.happenings) {
      if (this.hour >= one.from && !this.told.has(one)) {
        this.told.add(one)
        news.push({ kind: 'event', event: one.kind, area: one.at })
        if (one.kind === 'monkey') {
          this.cut(this.areas[one.at])
          this.areas[one.at].stuck = (one.to - one.from) * HOUR
        }
        if (one.kind === 'rain' || one.kind === 'turbine') this.nextSupply = 0
      }
    }
    this.measure()
    if (this.hour >= this.nextSupply) {
      const before = this.supply
      const events = news.length
      this.setSupply()
      if (!events && Math.abs(this.supply - before) >= 3) news.push({ kind: 'supply', up: this.supply > before })
    }

    if (this.blown > 0) {
      this.blown -= dt
      if (this.blown <= 0) {
        this.blown = 0
        news.push({ kind: 'back' })
      }
    } else {
      const extra = this.used - this.supply
      this.heat = clamp(this.heat + (extra > 0 ? (0.22 + (extra / this.supply) * 1.1) * dt : -0.55 * dt))
      if (this.heat >= 1) {
        for (const area of this.areas) this.cut(area)
        this.blown = 2.6
        this.heat = 0
        news.push({ kind: 'blown' })
      }
    }

    const quick = lerp(0.52, 1, strain(this.number))
    this.areas.forEach((area, i) => {
      if (area.stuck > 0) area.stuck = Math.max(0, area.stuck - dt)
      if (area.on) {
        area.lit += dt / HOUR
        area.patience = clamp(area.patience + dt / 5.5)
        return
      }
      let rate = quick / area.place.patience
      if (this.active('match')) rate *= 1.6
      if (this.active('exam', i)) rate *= 1.8
      area.patience -= rate * dt
      if (area.patience <= 0) {
        this.chances--
        // They've said their piece. It buys a little time.
        area.patience = 0.55
        news.push({ kind: 'complaint', area: i })
      }
    })

    if (this.chances <= 0) {
      this.over = 'lost'
      news.push({ kind: 'lost' })
    } else if (this.hour >= DAWN) {
      this.hour = DAWN
      this.over = 'won'
      news.push({ kind: 'morning' })
    }
    return news
  }

  /** Average hours of light each area has had. */
  get light() {
    return this.areas.reduce((sum, area) => sum + area.lit, 0) / this.areas.length
  }
}
