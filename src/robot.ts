import { Evening, kinds, PACE, type Plan, type Thing } from './evening.ts'
import { seeded, type Random } from './kit/maths.ts'

/** Plays an evening with a habit of its own: what it cares about most, and how careful it is. Used to check that a plan can be done. */
export function attempt(plan: Plan, random: Random) {
  const evening = new Evening(plan, random)
  const taste = {} as Record<Thing, number>
  for (const thing of plan.things) taste[thing] = random()
  const [chill, care, thrift] = [0.25 + random() * 0.6, 4 + random() * 8, random()]
  const pause = 0.5
  while (!evening.over) {
    if (evening.blown) evening.mend()
    if (evening.hooked) evening.unhook()
    const { jobs, now, plan } = evening
    const cut = evening.street ? evening.next - now : 0
    const wishes: Array<[Thing, number]> = []
    for (const thing of plan.things) {
      const job = jobs[thing]
      if (job.done) continue
      let want = taste[thing]
      const rest = (1 - job.level) * evening.long(thing)
      if (thing === 'match') want = now >= plan.match![0] - 2 ? 9 : -1
      if (thing === 'fridge') want = job.level < 0.16 ? 8 : job.level < chill ? 1.2 : job.level < 0.94 && job.on ? 0.9 : -1
      if (thing === 'computer') want = cut && cut < care + (plan.loose ?? 0) ? -1 : want
      if (thing === 'rice') want += job.level > 0 ? 0.8 : evening.street && rest > cut ? -0.6 : 0
      if (thing === 'battery') want = evening.street && job.level < 0.98 ? want + (thrift > 0.4 ? 0.7 : 0) : -1
      if (want > 0) wishes.push([thing, want])
    }
    wishes.sort((a, b) => b[1] - a[1])
    let room = evening.limit - (evening.hooked ? 2 : 0)
    const chosen = new Set<Thing>()
    for (const [thing] of wishes) {
      const { amps } = kinds[thing]
      if (evening.source === 'battery' && amps > 2) continue
      if (evening.source && amps <= room) {
        chosen.add(thing)
        room -= amps
      }
    }
    if (!evening.source && evening.has('homework')) chosen.add('homework')
    for (const thing of plan.things) if (jobs[thing].on !== chosen.has(thing)) evening.toggle(thing)
    evening.step(pause)
  }
  return { won: evening.over === 'won', over: evening.over, at: evening.now }
}

/** Share of a crowd of robots that manage it, and when the quickest and the usual one finish. */
export function crowd(plan: Plan, count: number, seed: number | string = 1) {
  const random = seeded(seed)
  const times: number[] = []
  const why: Record<string, number> = {}
  for (let i = 0; i < count; i++) {
    const { won, over, at } = attempt(plan, random)
    if (won) times.push(at)
    else why[over!] = (why[over!] ?? 0) + 1
  }
  times.sort((a, b) => a - b)
  return { share: times.length / count, first: times[0] ?? Infinity, middle: times[Math.floor(times.length / 2)] ?? Infinity, why }
}
export const secondsOf = (minutes: number) => minutes / PACE
