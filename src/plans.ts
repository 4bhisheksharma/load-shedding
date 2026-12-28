import type { Plan, Thing } from './evening.ts'
import { between, pick, seeded, shuffle } from './kit/maths.ts'
import { crowd } from './robot.ts'

/** "7:30" as minutes since noon. */
const at = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}
const spans = (text: string) => (text ? text.split(' ').map((span) => span.split('-').map(at) as [number, number]) : [])

export interface Step extends Plan {
  /** The one new thing to know. */
  says: string
}

const step = (says: string, list: string, fuse: number, busy: number, cuts: string, more: { match?: string; loose?: number; low?: string; hook?: string } = {}): Step => ({
  says,
  things: list.split(' ') as Thing[],
  fuse,
  busy,
  cuts: spans(cuts),
  match: more.match ? spans(more.match)[0] : undefined,
  loose: more.loose,
  low: more.low ? spans(more.low)[0] : undefined,
  hook: more.hook ? at(more.hook) : undefined,
})

export const ladder: Step[] = [
  step('Tap a thing to switch it on.', 'rice water', 8, 1.5, '6:10-7:20'),
  step('Phones charge slowly, but in as many goes as you like.', 'rice water phone', 8, 1.35, '6:30-7:50'),
  step('The fuse only takes 6 amps tonight. Add up before you tap.', 'rice water phone', 6, 1.3, '6:40-7:50 9:00-10:00'),
  step('Homework carries on by candle, only slower.', 'rice homework water', 6, 1.3, '6:00-7:20 8:40-9:20'),
  step('The match starts at 7:40. Nobody wants to miss it.', 'rice water match', 6, 1.25, '6:10-7:20 8:40-9:40', { match: '7:40-8:20' }),
  step('Switch the computer off before the power goes, or the work is lost.', 'computer rice phone', 6, 1.1, '5:50-6:40 7:30-8:20 9:10-9:40'),
  step('If the fridge gets warm, the milk is gone.', 'fridge rice water phone', 6, 1, '6:20-7:40 8:30-9:30'),
  step('The iron eats 5 amps. Switch it off when the shirt is done, or it burns.', 'iron rice water', 8, 1.4, '6:10-7:30 8:20-9:20'),
  step('Charge the battery while you can. In the dark it runs the small things.', 'battery match rice phone', 8, 1.95, '6:50-9:00', { match: '7:30-8:10' }),
  step('A busy one. Heavy things first?', 'iron water homework fridge phone', 7, 1.2, '6:20-7:30 8:10-9:10'),
  step('The timetable is only a guess tonight. Watch for the flicker.', 'computer rice water phone', 7, 1.2, '6:30-7:20 8:20-9:10', { loose: 20 }),
  step('Short of light and full of plans.', 'match homework iron rice', 8, 1.6, '5:50-7:00 8:20-9:30', { match: '7:20-8:00' }),
  step('Low voltage until 7. Everything takes twice as long.', 'rice water phone fridge', 7, 0.9, '7:10-8:20 9:10-9:50', { low: '5:00-7:00' }),
  step('Three cuts, and a computer that never saves by itself.', 'computer homework iron fridge', 7, 1.75, '5:45-6:30 7:15-8:00 8:50-9:30'),
  step('Somebody will hang a wire on yours. Tap it to pull it off.', 'water rice phone match', 7, 1.4, '6:30-7:20 8:30-9:20', { match: '7:40-8:20', hook: '5:40' }),
  step('Five amps, and that’s it.', 'rice water phone homework fridge', 5, 1.35, '6:40-7:30 9:00-9:40'),
  step('The match is in the dark. You’ll want a full battery.', 'battery match computer water rice', 8, 1.4, '7:00-9:00', { match: '7:40-8:20' }),
  step('Uniform, homework, dinner. School tomorrow.', 'iron homework rice water phone', 8, 0.95, '6:00-7:15 8:00-9:15', { loose: 15 }),
  step('Low voltage after 8, so don’t leave it late.', 'iron computer water fridge phone', 8, 1.25, '6:00-7:00 9:20-10:00', { low: '8:00-9:20' }),
  step('Off more than on tonight.', 'battery homework rice water phone', 9, 1, '5:50-7:10 7:50-9:00 9:35-10:00'),
  step('The neighbours are busy with their wires again.', 'computer iron rice match', 9, 1.7, '6:15-7:10 8:20-9:20', { match: '7:20-8:00', hook: '7:15' }),
  step('Everybody wants something.', 'battery match iron rice water phone', 9, 1.1, '6:20-7:50 8:50-9:40', { match: '7:10-7:50' }),
  step('Nobody knows when it goes. Keep an eye on the lights.', 'computer fridge water rice homework phone', 8, 1, '6:15-7:00 7:50-8:40', { loose: 35 }),
  step('The night before Dashain.', 'battery match computer iron rice water phone homework', 10, 1.2, '6:20-7:20 8:10-9:10', { match: '8:20-9:00', loose: 10 }),
]

/** A new evening from a seed, checked by a crowd of robots so that it can be done but isn't given away. */
export function made(seed: string, hard: number): Plan {
  const random = seeded(seed)
  let best: { plan: Plan; miss: number } | null = null
  const aim = 0.4 / (1 + hard * 0.42)
  for (let tries = 0; tries < 40; tries++) {
    const count = Math.min(7, 4 + Math.floor(random() * 2 + hard * 0.3))
    const list = shuffle(random, ['rice', 'water', 'phone', 'homework', 'match', 'computer', 'fridge', 'iron'] as Thing[]).slice(0, count)
    const cuts: Array<[number, number]> = []
    let time = 5 * 60 + between(random, 50, 100)
    while (time < 9 * 60 + 20) {
      const long = between(random, 45, 95)
      cuts.push([Math.round(time / 5) * 5, Math.min(600, Math.round((time + long) / 5) * 5)])
      time += long + between(random, 45, 85)
    }
    const plan: Plan = { things: list, fuse: pick(random, [6, 7, 8]), busy: Math.round(between(random, 0.9, 1.5) * 20) / 20, cuts }
    if (list.includes('match')) {
      const from = Math.round(between(random, 7 * 60, 8 * 60 + 20) / 5) * 5
      plan.match = [from, from + 40]
      if (cuts.some(([a, b]) => a < from + 34 && b > from + 6)) plan.things = ['battery', ...list]
    }
    if (random() < 0.3 + hard * 0.05) plan.loose = Math.round(between(random, 2, 6)) * 5
    else if (random() < 0.3) plan.low = [cuts[0][1], Math.min(600, cuts[0][1] + 60)]
    if (random() < 0.25 + hard * 0.05) plan.hook = Math.round(between(random, 5 * 60 + 20, 8 * 60))
    const { share, first } = crowd(plan, 90, `${seed} ${tries}`)
    if (!share || first > 585) continue
    const miss = Math.abs(Math.log(share / aim))
    if (!best || miss < best.miss) best = { plan, miss }
    if (miss < 0.35) break
  }
  return best?.plan ?? ladder[9]
}

export const planOf = (number: number): Plan & { says?: string } => ladder[number - 1] ?? made(`evening ${number}`, (number - ladder.length) / 4)

/** When a quick and careful household would be finished. */
export function parOf(plan: Plan) {
  const { first } = crowd(plan, 160, 'par')
  return Math.min(595, Math.ceil((first + 14) / 5) * 5)
}
