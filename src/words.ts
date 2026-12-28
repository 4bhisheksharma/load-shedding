import type { Evening, Loss, News, Thing } from './evening.ts'

/** "7:20", as people say it in the evening. */
export function clock(minutes: number) {
  const whole = Math.floor(minutes + 0.01)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

interface Words {
  /** On its label. */
  name: string
  /** On the list of things to do. */
  todo: string
  /** In "Still to do: ...". */
  left: string
  /** When it's finished. */
  done: string
  /** Read aloud by screen readers. */
  full: string
}

export const words: Record<Thing, Words> = {
  rice: { name: 'Rice', todo: 'Cook the rice', left: 'the rice', done: 'The rice is ready.', full: 'Rice cooker' },
  water: { name: 'Pump', todo: 'Fill the water tank', left: 'the water tank', done: 'The tank on the roof is full.', full: 'Water pump' },
  phone: { name: 'Phone', todo: 'Charge the phone', left: 'the phone', done: 'The phone is charged.', full: 'Phone charger' },
  homework: { name: 'Homework', todo: 'Finish the homework', left: 'the homework', done: 'The homework is finished.', full: 'Homework lamp' },
  match: { name: 'TV', todo: 'Watch the match', left: 'the match', done: 'What a match!', full: 'Television' },
  computer: { name: 'Computer', todo: 'Write the report', left: 'the report', done: 'The report is written, and saved.', full: 'Computer' },
  fridge: { name: 'Fridge', todo: 'Keep the fridge cold', left: 'the fridge', done: '', full: 'Fridge' },
  iron: { name: 'Iron', todo: 'Iron the school shirt', left: 'the school shirt', done: 'The shirt is done. Quick, switch the iron off!', full: 'Iron' },
  battery: { name: 'Battery', todo: 'Charge the battery', left: 'the battery', done: '', full: 'Battery charger' },
}

/** "the rice, the phone and the report" */
export function join(list: string[]) {
  return list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
}

export function describe(news: News, evening: Evening): string {
  const until = evening.next < 600 ? ` until ${clock(evening.next)}` : ''
  switch (news.kind) {
    case 'cut':
      return evening.source === 'battery' ? 'The power’s gone. You’re on the battery now, so small things only.' : `The power’s gone${evening.plan.loose ? '' : until}.`
    case 'back':
      return evening.plan.loose ? 'The power’s back!' : until ? `The power’s back,${until}.` : 'The power’s back, and it’s staying.'
    case 'flicker':
      return evening.has('computer') && evening.jobs.computer.on ? 'The lights are flickering. Switch the computer off!' : 'The lights are flickering. It’s about to go.'
    case 'blown':
      return evening.blown ? 'Too much at once! Push the fuse back up, by the front door.' : 'That’s too much for the battery.'
    case 'hooked':
      return 'Somebody’s hung a wire on yours, up by the roof. Tap it to pull it off.'
    case 'low':
      return 'Low voltage. Everything takes twice as long.'
    case 'normal':
      return 'The voltage is back to normal.'
    case 'kickoff':
      return evening.runs('match') ? 'And they’re off!' : 'The match has started. Switch the TV on!'
    case 'flat':
      return 'The battery is flat.'
    case 'done':
      return words[news.thing].done
    case 'spoiled':
      return 'The computer went off before anybody saved. The report has to start again.'
    default:
      return ''
  }
}

export function ending(why: Loss, evening: Evening): [title: string, text: string] {
  switch (why) {
    case 'match':
      return ['They missed the match', 'Grandfather isn’t speaking to anybody. The TV has to be on for most of it.']
    case 'fridge':
      return ['The milk has gone off', 'The fridge can’t go two hours without power. Cool it down before every cut.']
    case 'iron':
      return ['The shirt is burnt', 'Switch the iron off as soon as the shirt is done, even if the power’s out.']
    case 'bedtime': {
      const left = evening.plan.things.filter((thing) => thing !== 'fridge' && thing !== 'battery' && !evening.jobs[thing].done)
      return ['It’s ten o’clock', left.length ? `Bedtime, and there’s still ${join(left.map((thing) => words[thing].left))} to do.` : 'Bedtime, and the iron is still on.']
    }
  }
}
