import { clamp } from './kit/maths.ts'

/** An evening runs from 5 to 10, counted in minutes since noon. */
export const START = 300
export const END = 600
/** Minutes of the evening that pass in one second of play. */
export const PACE = 4.4

export const things = ['rice', 'water', 'phone', 'homework', 'match', 'computer', 'fridge', 'iron', 'battery'] as const
export type Thing = (typeof things)[number]

/** Amps, and the minutes each one has to run for. */
export const kinds: Record<Thing, { amps: number; long: number }> = {
  rice: { amps: 3, long: 45 },
  water: { amps: 4, long: 60 },
  phone: { amps: 1, long: 110 },
  homework: { amps: 1, long: 100 },
  match: { amps: 2, long: 1 },
  computer: { amps: 2, long: 60 },
  fridge: { amps: 1, long: 1 },
  iron: { amps: 5, long: 22 },
  battery: { amps: 3, long: 70 },
}

/** The most that the battery can run at once in the dark, in amps, and how many minutes a full one lasts at that rate. */
export const BATTERY = { most: 3, lasts: 80 }
/** Minutes before milk turns, a shirt burns, and how much of the match you can miss. */
const WARM = 115
const SCORCH = 14
const MISS = 0.3

export interface Plan {
  things: Thing[]
  /** What the main fuse can take, in amps. */
  fuse: number
  /** How much there is to do of everything, where 1 is an ordinary day. */
  busy?: number
  cuts: Array<[from: number, to: number]>
  /** When the match is on. */
  match?: [from: number, to: number]
  /** The cut can come this many minutes before it should. */
  loose?: number
  /** Low voltage: everything takes twice as long. */
  low?: [from: number, to: number]
  /** Somebody hangs their wire on yours at this time. */
  hook?: number
}

export type Loss = 'match' | 'fridge' | 'iron' | 'bedtime'
export type News =
  | { kind: 'cut' | 'back' | 'blown' | 'mended' | 'flicker' | 'hooked' | 'unhooked' | 'low' | 'normal' | 'kickoff' | 'won' | 'flat' }
  | { kind: 'done' | 'spoiled'; thing: Thing }
  | { kind: 'lost'; why: Loss }

export interface Job {
  on: boolean
  /** From 0 to 1. For the fridge it's how cold it is, for the battery how full, for the match how much was seen. */
  level: number
  done: boolean
}

export const HOOK = 2

export class Evening {
  readonly plan: Plan
  now = START
  jobs = {} as Record<Thing, Job>
  /** The street has power. */
  street = true
  /** The main fuse has blown and nobody has pushed it back up. */
  blown = false
  /** How close the fuse is to blowing, from 0 to 1. */
  heat = 0
  hooked = false
  over: 'won' | Loss | null = null
  fuses = 0
  private cuts: Array<[number, number]>
  private scorch = 0
  private missed = 0
  private warned = false
  private hookDone = false
  private kicked = false
  private wasLow = false

  /** `random` decides how early the loose cuts come. */
  constructor(plan: Plan, random: () => number = Math.random) {
    this.plan = plan
    this.cuts = plan.cuts.map(([from, to]) => [from - (plan.loose ?? 0) * random(), to])
    for (const thing of plan.things) this.jobs[thing] = { on: false, level: thing === 'fridge' ? 1 : 0, done: false }
  }

  /** Minutes a thing has to run for tonight. */
  long(thing: Thing) {
    return kinds[thing].long * (this.plan.busy ?? 1)
  }

  has(thing: Thing) {
    return Boolean(this.jobs[thing])
  }

  get low() {
    const { low } = this.plan
    return Boolean(low && this.now >= low[0] && this.now < low[1])
  }

  /** Where the electricity comes from at this moment. */
  get source(): 'street' | 'battery' | null {
    if (this.blown) return null
    if (this.street) return 'street'
    return this.jobs.battery?.level > 0.001 ? 'battery' : null
  }

  /** Switched on, and getting electricity. */
  runs(thing: Thing) {
    const job = this.jobs[thing]
    if (!job?.on || !this.source) return false
    return this.source === 'street' || (thing !== 'battery' && kinds[thing].amps <= 2)
  }

  /** Homework goes on by candlelight when there's nothing better. */
  get candle() {
    return Boolean(this.jobs.homework?.on) && !this.jobs.homework.done && !this.runs('homework')
  }

  /** Amps in use. */
  get used() {
    let sum = this.hooked && this.street && !this.blown ? HOOK : 0
    for (const thing of this.plan.things) if (this.runs(thing)) sum += kinds[thing].amps
    return sum
  }

  get limit() {
    return this.source === 'battery' ? BATTERY.most : this.plan.fuse
  }

  /** Minutes until the street next changes. */
  get next(): number {
    for (const [from, to] of this.plan.cuts) {
      if (this.now < from && this.street) return from
      if (this.now < to) return to
    }
    return END
  }

  toggle(thing: Thing) {
    const job = this.jobs[thing]
    if (!job || this.over || (job.done && thing !== 'iron')) return false
    if (job.done && !job.on) return false
    job.on = !job.on
    return true
  }

  /** Pushes the main fuse back up. Everything stays off until it's switched on again. */
  mend() {
    if (!this.blown || this.over) return false
    this.blown = false
    this.heat = 0
    for (const thing of this.plan.things) this.jobs[thing].on = false
    return true
  }

  unhook() {
    if (!this.hooked) return false
    this.hooked = false
    return true
  }

  /** The computer forgets everything since it was last switched off properly. */
  private crash(news: News[]) {
    const job = this.jobs.computer
    if (!job?.on || job.done || job.level === 0) return
    job.level = 0
    job.on = false
    news.push({ kind: 'spoiled', thing: 'computer' })
  }

  private end(news: News[], how: 'won' | Loss) {
    this.over = how
    news.push(how === 'won' ? { kind: 'won' } : { kind: 'lost', why: how })
  }

  /** Moves the evening on by some seconds of play. Returns anything worth mentioning. */
  step(seconds: number): News[] {
    const news: News[] = []
    if (this.over) return news
    const { plan, jobs } = this
    const before = this.source
    // Nothing happens in the dark, so it goes by faster.
    const quiet = !before && !this.blown
    const minutes = seconds * PACE * (quiet ? (this.candle ? 1.5 : 2.6) : 1)
    this.now += minutes

    const cut = this.cuts.find(([from, to]) => this.now >= from && this.now < to)
    const soon = this.cuts.some(([from]) => this.now >= from - 5 && this.now < from)
    if (soon && !this.warned) news.push({ kind: 'flicker' })
    this.warned = soon
    if (this.street === Boolean(cut)) {
      this.street = !cut
      news.push({ kind: cut ? 'cut' : 'back' })
      this.heat = 0
    }
    if (before === 'street' && this.source !== 'street') this.crash(news)
    if (before === 'battery' && !this.source) {
      news.push({ kind: 'flat' })
      this.crash(news)
    }
    if (this.low !== this.wasLow) {
      this.wasLow = this.low
      news.push({ kind: this.low ? 'low' : 'normal' })
    }
    if (plan.hook && !this.hookDone && this.now >= plan.hook && this.street) {
      this.hookDone = this.hooked = true
      news.push({ kind: 'hooked' })
    }

    // The fuse
    const extra = this.used - this.limit
    this.heat = clamp(this.heat + seconds * (extra > 0 ? 0.42 + extra * 0.09 : -0.8))
    if (this.heat >= 1) {
      this.heat = 0
      this.crash(news)
      if (this.source === 'battery') {
        // The battery just gives up on whatever is plugged in.
        for (const thing of plan.things) if (this.runs(thing)) jobs[thing].on = false
      } else {
        this.blown = true
        this.fuses++
      }
      news.push({ kind: 'blown' })
    }

    const pace = minutes * (this.low ? 0.5 : 1)
    if (this.source === 'battery') jobs.battery.level = clamp(jobs.battery.level - (minutes * (this.used / BATTERY.most)) / BATTERY.lasts)
    for (const thing of plan.things) {
      const job = jobs[thing]
      const runs = this.runs(thing)
      const step = pace / this.long(thing)
      switch (thing) {
        case 'match': {
          const [from, to] = plan.match!
          if (this.now < from || job.done) break
          if (!this.kicked) {
            this.kicked = true
            news.push({ kind: 'kickoff' })
          }
          const share = minutes / (to - from)
          if (runs) job.level = clamp(job.level + share)
          else if ((this.missed += share) > MISS) return this.end(news, 'match'), news
          if (this.now >= to) {
            job.done = true
            job.on = false
            job.level = 1
            news.push({ kind: 'done', thing })
          }
          break
        }
        case 'fridge':
          job.level = clamp(job.level + (runs ? pace / 34 : -minutes / WARM))
          if (job.level <= 0) return this.end(news, 'fridge'), news
          break
        case 'battery':
          if (runs) job.level = clamp(job.level + step)
          if (job.level >= 1 && job.on && this.street) job.on = false
          break
        case 'iron':
          if (!runs) break
          if (job.done) {
            this.scorch += pace
            if (this.scorch > SCORCH) return this.end(news, 'iron'), news
            break
          }
          job.level = clamp(job.level + step)
          if (job.level >= 1) {
            job.done = true
            news.push({ kind: 'done', thing })
          }
          break
        default: {
          if (job.done) break
          if (runs) job.level += step
          else if (thing === 'homework' && job.on) job.level += (minutes * 0.55) / this.long(thing)
          else if (thing === 'rice') job.level = Math.max(0, job.level - (minutes * 0.45) / this.long(thing))
          if (job.level >= 1) {
            job.level = 1
            job.done = true
            job.on = false
            news.push({ kind: 'done', thing })
          }
        }
      }
    }

    if (this.left === 0) this.end(news, 'won')
    else if (this.now >= END) this.end(news, 'bedtime')
    return news
  }

  /** How burnt the shirt is, from 0 to 1. */
  get smoke() {
    return clamp(this.scorch / SCORCH)
  }

  /** Jobs still to do. The fridge and the battery only have to keep going, and the iron has to be put away. */
  get left() {
    return this.plan.things.filter((thing) => thing !== 'fridge' && thing !== 'battery' && (!this.jobs[thing].done || (thing === 'iron' && this.jobs[thing].on))).length
  }
}
