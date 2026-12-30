import { useEffect, useMemo, useRef, useState } from 'react'
import { END, Evening, kinds, START, things, type News, type Plan, type Thing } from './evening.ts'
import { Bar } from './kit/Bar.tsx'
import { Help } from './kit/Help.tsx'
import { Icon } from './kit/Icon.tsx'
import { recall, remember } from './kit/memory.ts'
import { Sheet } from './kit/Sheet.tsx'
import { share } from './kit/share.ts'
import { Lamp, Mark } from './Marks.tsx'
import { ladder, made, parOf, planOf } from './plans.ts'
import { createStage, type Places, type Stage } from './scene.ts'
import * as sound from './sound.ts'
import { clock, describe, ending, join, words } from './words.ts'

/** Evening 0 is tonight's timetable, the same for everybody and new every day. */
const TONIGHT = 0
const today = () => new Date().toLocaleDateString('en-CA')

const cheers = ['बत्ती आयो!', 'आयो! आयो!', 'ल, आयो!', 'बत्ती आयो!']
const groans = ['बत्ती गयो!', 'फेरि गयो!', 'मैनबत्ती खोइ?', 'बत्ती गयो!']

const across = (minutes: number) => `${((minutes - START) / (END - START)) * 100}%`

/** The evening's timetable: yellow while there's power, dark while there isn't. */
function Timetable({ plan, refs }: { plan: Plan; refs: React.RefObject<Record<string, HTMLElement | null>> }) {
  const keep = (name: string) => (element: HTMLElement | null) => {
    refs.current[name] = element
  }
  const cuts = plan.cuts.map(([from, to]) => `${clock(from)} to ${clock(to)}`)
  return (
    <div className="times" role="img" aria-label={`No power from ${join(cuts)}.${plan.match ? ` The match is from ${clock(plan.match[0])} to ${clock(plan.match[1])}.` : ''}`}>
      <div className="track">
        {plan.low && <i className="low" style={{ left: across(plan.low[0]), right: `calc(100% - ${across(plan.low[1])})` }} />}
        {plan.cuts.map(([from, to]) => (
          <i key={from} className="cut" style={{ left: across(from), right: `calc(100% - ${across(to)})` }} />
        ))}
        {plan.loose && plan.cuts.map(([from]) => <i key={from} className="loose" style={{ left: across(from - plan.loose!), right: `calc(100% - ${across(from)})` }} />)}
        <i className="past" ref={keep('past')} />
      </div>
      {plan.match && (
        <span className="kick" style={{ left: across(plan.match[0]), right: `calc(100% - ${across(plan.match[1])})` }}>
          <Mark of="match" />
        </span>
      )}
      {plan.things.map(
        (thing) =>
          thing !== 'match' &&
          thing !== 'fridge' && (
            <span key={thing} className="end" ref={keep(`end ${thing}`)}>
              <Mark of={thing} />
            </span>
          ),
      )}
      <i className="hand" ref={keep('hand')} />
      <div className="hours">
        {[5, 6, 7, 8, 9, 10].map((hour) => (
          <span key={hour}>{hour}</span>
        ))}
      </div>
    </div>
  )
}

function Home({ number, plan, says, lamps, again, onDone, onNext, onAgain, onList }: { number: number; plan: Plan; says?: string; lamps: number; /** Not the first evening since the page opened. */ again: boolean; onDone: (lamps: number) => void; onNext: () => void; onAgain: () => void; onList: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const hole = useRef<HTMLDivElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  const amps = useRef<HTMLElement>(null)
  const limit = useRef<HTMLElement>(null)
  const meter = useRef<HTMLDivElement>(null)
  const buttons = useRef<Partial<Record<Thing, HTMLButtonElement | null>>>({})
  const marks = useRef<Record<string, HTMLElement | null>>({})
  const stage = useRef<Stage>(null)
  const playing = useRef(false)
  const main = useRef<HTMLButtonElement>(null)

  const [evening] = useState(() => new Evening(plan))
  const par = useMemo(() => parOf(plan), [plan])
  const [phase, setPhase] = useState<'ready' | 'on' | 'over'>('ready')
  const [places, setPlaces] = useState<Places>({})
  const [message, setMessage] = useState('')
  const [, redraw] = useState(0)
  const [shared, setShared] = useState(false)
  const mute = useRef<ReturnType<typeof setTimeout>>(undefined)

  function tell(text: string) {
    if (!text) return
    setMessage(text)
    clearTimeout(mute.current)
    mute.current = setTimeout(() => setMessage(''), 5200)
  }

  const pan = (thing: Thing) => {
    const place = places[thing]
    return place && canvas.current ? ((place.left + place.width / 2) / canvas.current.clientWidth) * 1.2 - 0.6 : 0
  }

  const hear = useRef<(news: News) => void>(null)
  useEffect(() => {
    hear.current = (item) => {
      tell(describe(item, evening))
      redraw((n) => n + 1)
      const room = Math.floor(Math.random() * 4)
      switch (item.kind) {
        case 'cut':
          sound.cut()
          stage.current?.feel('oh', 1.8)
          stage.current?.shout(groans[room])
          break
        case 'back':
          sound.back()
          stage.current?.feel('happy', 2)
          stage.current?.shout(cheers[room])
          setTimeout(() => stage.current?.shout(cheers[(room + 1) % 4]), 420)
          break
        case 'flicker':
          sound.flicker()
          break
        case 'blown':
          sound.blown()
          stage.current?.feel('oh', 1.6)
          break
        case 'hooked':
          sound.hooked()
          break
        case 'done':
          sound.done(pan(item.thing))
          if (item.thing === 'rice') stage.current?.shout('भात पाक्यो!', 'kitchen')
          break
        case 'spoiled':
          sound.spoiled()
          stage.current?.shout('ओहो!', 'study')
          stage.current?.feel('oh', 1.4)
          break
        case 'kickoff':
          if (evening.runs('match')) stage.current?.shout('गोल!', 'living')
          break
        case 'won':
        case 'lost': {
          playing.current = false
          const won = item.kind === 'won'
          if (won) sound.won()
          else sound.lost()
          stage.current?.feel(won ? 'happy' : 'tired', 6)
          onDone(won ? 1 + (evening.fuses ? 0 : 1) + (evening.now <= par ? 1 : 0) : 0)
          setTimeout(() => setPhase('over'), won ? 900 : 700)
          break
        }
      }
    }
  })

  useEffect(() => {
    const shown: Record<string, string | number | boolean> = {}
    const once = (name: string, value: string | number | boolean, act: () => void) => {
      if (shown[name] === value) return
      shown[name] = value
      act()
    }
    const made = createStage(canvas.current!, hole.current!, () => evening, setPlaces, (dt) => {
      if (playing.current) for (const item of evening.step(dt)) hear.current?.(item)
      const { now, used, jobs } = evening
      const cap = evening.limit
      Object.assign(sound.live, { dark: !evening.street, day: Math.max(0, 1 - (now - START) / 80), pump: evening.runs('water'), rice: evening.runs('rice'), match: evening.runs('match'), iron: evening.runs('iron'), heat: evening.heat })
      once('time', clock(Math.floor(now / 5) * 5), () => (time.current!.textContent = clock(Math.floor(now / 5) * 5)))
      once('used', used, () => (amps.current!.textContent = String(used)))
      once('cap', cap, () => (limit.current!.textContent = String(cap)))
      once('meter', `${used} ${cap} ${evening.hooked}`, () => {
        meter.current!.classList.toggle('over', used > cap)
        ;[...meter.current!.children].forEach((block, i) => {
          block.className = i < used ? (evening.hooked && i < 2 ? 'theirs' : i < cap ? 'full' : 'extra') : i < cap ? '' : 'none'
        })
      })
      const { past, hand } = marks.current
      const at = ((now - START) / (END - START)) * 100
      if (past && hand) {
        past.style.width = `${at}%`
        hand.style.left = `${at}%`
      }
      for (const thing of plan.things) {
        const { level, done, on } = jobs[thing]
        const runs = evening.runs(thing)
        const button = buttons.current[thing]
        if (button) {
          once(`${thing} level`, Math.round(level * 100), () => button.style.setProperty('--level', String(level)))
          const state = done ? (thing === 'iron' && on ? 'hot' : 'done') : runs ? 'on' : on ? (thing === 'homework' ? 'candle' : 'waiting') : 'off'
          once(`${thing} state`, state, () => (button.dataset.state = state))
          const low = (thing === 'fridge' && level < 0.34) || (thing === 'match' && !runs && !done && now > plan.match![0] - 4)
          once(`${thing} alarm`, low, () => button.classList.toggle('alarm', low))
        }
        // When it'll be done, if it carries on like this.
        const end = marks.current[`end ${thing}`]
        if (end) {
          const finish = now + (1 - level) * evening.long(thing) * (evening.low ? 2 : 1)
          const seen = runs && !done && finish < END + 4
          once(`${thing} seen`, seen, () => end.classList.toggle('seen', seen))
          if (seen) {
            end.style.left = `${((Math.min(END, finish) - START) / (END - START)) * 100}%`
            const late = plan.cuts.some(([from]) => from > now && finish > from + 1)
            once(`${thing} late`, late, () => end.classList.toggle('late', late))
          }
        }
      }
    })
    stage.current = made
    return () => {
      stage.current = null
      made.dispose()
      clearTimeout(mute.current)
    }
  }, [evening, plan])

  useEffect(() => sound.startMusic(), [])

  // Whoever plays with the keyboard keeps their place when a card comes or goes.
  useEffect(() => {
    if (phase === 'ready' && !again) return
    const next = phase === 'on' ? plan.things.map((thing) => buttons.current[thing]).find(Boolean) : main.current
    next?.focus({ preventScroll: true })
  }, [phase, plan, again])

  function begin() {
    playing.current = true
    setPhase('on')
    sound.press()
    tell(number === 1 ? 'Tap the rice cooker and the pump.' : plan.loose ? 'Off you go. The cuts may come early.' : `Off you go. There’s power until ${clock(evening.next)}.`)
  }

  function flick(thing: Thing) {
    if (phase !== 'on' || evening.over) return
    if (!evening.toggle(thing)) {
      if (!evening.jobs[thing].done) sound.refused()
      return
    }
    const { on } = evening.jobs[thing]
    sound.flick(on, pan(thing))
    redraw((n) => n + 1)
    if (!on) return
    if (evening.blown) tell('Nothing works until you push the fuse up.')
    else if (!evening.source && thing !== 'homework') tell('Nothing happens. It’ll start when the power’s back.')
    else if (evening.source === 'battery' && kinds[thing].amps > 2 && thing !== 'battery') tell('That’s too big for the battery.')
    else if (evening.used > evening.limit) tell(`That’s ${evening.used} amps, and the ${evening.source === 'battery' ? 'battery' : 'fuse'} takes ${evening.limit}. Switch something off!`)
  }

  function mend() {
    if (!evening.mend()) return
    sound.flick(true, 0)
    tell('Everything’s off now. Switch on what you need.')
    redraw((n) => n + 1)
  }

  function unhook() {
    if (!evening.unhook()) return
    sound.hooked()
    tell('Off it comes.')
    redraw((n) => n + 1)
  }

  async function pass() {
    const what = number === TONIGHT ? 'tonight’s load shedding' : `evening ${number} of load shedding`
    const done = await share(evening.over === 'won' ? `I got everything done by ${clock(evening.now)} in ${what}. Can you?` : `I ran out of evening in ${what}. Can you do better?`, location.href.split('#')[0])
    if (done !== 'copied') return
    setShared(true)
    setTimeout(() => setShared(false), 2400)
  }

  const todo = plan.things.filter((thing) => thing !== 'fridge' && thing !== 'battery' && !evening.jobs[thing].done)
  const quiet = phase === 'on' && !message ? (todo.length ? `Still to do: ${join(todo.map((thing) => words[thing].left))}.` : '') : message
  const won = evening.over === 'won'
  const earned = won ? [true, !evening.fuses, evening.now <= par] : [false, false, false]
  const [title, text] = phase === 'over' && !won ? ending(evening.over as Exclude<Evening['over'], 'won' | null>, evening) : ['', '']
  const name = number === TONIGHT ? 'Tonight' : `Evening ${number}`
  // On the very first evening, the things to tap say so.
  const show = number === 1 && phase === 'on' && evening.street && evening.now < 345

  return (
    <>
      <canvas ref={canvas} className="view" aria-hidden="true" />
      <div className="hud">
        <p className="clock">
          <span ref={time}>5:00</span> <small>pm</small>
        </p>
        <div className="amps">
          <p>
            <b ref={amps}>0</b> of <b ref={limit}>{plan.fuse}</b> amps
          </p>
          <div className="meter" ref={meter} aria-hidden="true">
            {Array.from({ length: plan.fuse + 3 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
        </div>
        <Timetable plan={plan} refs={marks} />
      </div>

      <div
        className="hole"
        ref={hole}
        onClick={(event) => {
          const { left, top } = canvas.current!.getBoundingClientRect()
          const pet = stage.current?.pet(event.clientX - left, event.clientY - top)
          if (pet) sound[pet === 'dog' ? 'bark' : 'purr']()
        }}
      />

      {things.map((thing) => {
        const place = places[thing]
        if (!place || !plan.things.includes(thing)) return null
        const { on, done, level } = evening.jobs[thing]
        const { amps: need } = kinds[thing]
        return (
          <button
            key={thing}
            type="button"
            ref={(element) => {
              buttons.current[thing] = element
            }}
            className={`thing ${show && !on && !done ? 'here' : ''}`}
            data-thing={thing}
            aria-pressed={on}
            aria-label={`${words[thing].full}, ${need} amp${need > 1 ? 's' : ''}${done ? ', done' : thing === 'fridge' ? `, ${Math.round(level * 100)}% cold` : `, ${Math.round(level * 100)}%`}`}
            style={{ left: place.left, top: place.top, width: place.width, height: place.height }}
            disabled={phase !== 'on'}
            onClick={() => flick(thing)}
          >
            <span className="tag" style={{ left: place.x, top: place.y }}>
              <i className="fill" />
              <span className="word">{words[thing].name}</span>
              <span className="need">{need}A</span>
              <Icon name="check" />
            </span>
          </button>
        )
      })}
      {evening.blown && places.fuse && (
        <button type="button" className="thing fuse here" aria-label="Push the fuse back up" style={{ left: places.fuse.left, top: places.fuse.top, width: places.fuse.width, height: places.fuse.height }} onClick={mend}>
          <span className="tag" style={{ left: places.fuse.x, top: places.fuse.y }}>
            <span className="word">Fuse</span>
          </span>
        </button>
      )}
      {evening.hooked && places.hook && (
        <button type="button" className="thing hook here" aria-label="Pull the wire off" style={{ left: places.hook.left, top: places.hook.top, width: places.hook.width, height: places.hook.height }} onClick={unhook}>
          <span className="tag" style={{ left: places.hook.x, top: places.hook.y }}>
            <span className="word">2A</span>
          </span>
        </button>
      )}

      <p className="news" role="status">
        {phase === 'on' && <span key={quiet}>{quiet}</span>}
      </p>

      {phase === 'ready' && (
        <section className="card" aria-label={name}>
          <h2>
            {name}
            {lamps > 0 && (
              <span className="lamps" role="img" aria-label={`${lamps} of 3 lamps`}>
                {[0, 1, 2].map((i) => (
                  <Lamp key={i} lit={i < lamps} />
                ))}
              </span>
            )}
          </h2>
          <p>{says ?? (plan.loose ? 'The timetable is only a guess. Watch for the flicker.' : plan.low ? 'Low voltage for part of the evening. Everything takes twice as long then.' : `The first cut is at ${clock(plan.cuts[0][0])}. Get what you can done before it.`)}</p>
          <ul className="todo" aria-label="To do before ten">
            {plan.things.map((thing) =>
              thing === 'battery' ? null : (
                <li key={thing}>
                  <Mark of={thing} />
                  {words[thing].todo}
                  {thing === 'match' && ` at ${clock(plan.match![0])}`}
                </li>
              ),
            )}
          </ul>
          <div className="buttons">
            <button type="button" className="main" ref={main} onClick={begin}>
              Start
            </button>
            <button type="button" className="quiet" onClick={onList}>
              All evenings
            </button>
          </div>
        </section>
      )}

      {phase === 'over' && (
        <section className="card" aria-label="How the evening went">
          <h2>{won ? `Done by ${clock(evening.now)}` : title}</h2>
          {won ? (
            <ul className="earned">
              {['Everything done', 'Fuse never blew', `Done by ${clock(par)}`].map((why, i) => (
                <li key={why} className={earned[i] ? 'got' : ''}>
                  <Lamp lit={earned[i]} />
                  {why}
                </li>
              ))}
            </ul>
          ) : (
            <p>{text}</p>
          )}
          <div className="buttons">
            {won ? (
              <button type="button" className="main" ref={main} onClick={() => (sound.press(), onNext())}>
                {number === TONIGHT ? 'All evenings' : `Evening ${number + 1}`}
              </button>
            ) : (
              <button type="button" className="main" ref={main} onClick={() => (sound.press(), onAgain())}>
                Try again
              </button>
            )}
            {won ? (
              <button type="button" className="quiet" onClick={() => (sound.press(), onAgain())}>
                Play again
              </button>
            ) : (
              <button type="button" className="quiet" onClick={onList}>
                All evenings
              </button>
            )}
            <button type="button" className="round" aria-label={shared ? 'Copied' : 'Share'} title="Share" onClick={pass}>
              <Icon name={shared ? 'check' : 'share'} />
            </button>
          </div>
        </section>
      )}
    </>
  )
}

export default function App() {
  const [number, setNumber] = useState<number>(() => recall('load-evening', 1))
  const [attempt, setAttempt] = useState(0)
  const [lamps, setLamps] = useState<Record<string, number>>(() => recall('load-lamps', {}))
  const [sheet, setSheet] = useState<'about' | 'list' | null>(null)
  const [day] = useState(today)

  const plan = useMemo(() => (number === TONIGHT ? made(day, 0.8) : planOf(number)), [number, day])
  const key = (evening: number) => (evening === TONIGHT ? day : String(evening))
  const reached = Math.max(1, ...Object.keys(lamps).filter((name) => /^\d+$/.test(name) && lamps[name]).map((name) => Number(name) + 1))

  function go(next: number) {
    remember('load-evening', next)
    setNumber(next)
    setAttempt((n) => n + 1)
    setSheet(null)
  }

  return (
    <div className="page">
      <Bar name="Load Shedding">
        <button type="button" className="tool" aria-label="All evenings" title="All evenings" onClick={() => setSheet('list')}>
          <Icon name="timer" />
        </button>
        <button type="button" className="tool" aria-label="Help" title="Help" onClick={() => setSheet('about')}>
          <Icon name="help" />
        </button>
      </Bar>
      <main className="home-page">
        <Home
          key={`${number} ${attempt}`}
          number={number}
          plan={plan}
          says={'says' in plan ? (plan.says as string) : undefined}
          lamps={lamps[key(number)] ?? 0}
          again={attempt > 0}
          onNext={() => (number === TONIGHT ? setSheet('list') : go(number + 1))}
          onAgain={() => go(number)}
          onList={() => setSheet('list')}
          onDone={(won) =>
            setLamps((before) => {
              const after = { ...before, [key(number)]: Math.max(before[key(number)] ?? 0, won) }
              remember('load-lamps', after)
              return after
            })
          }
        />
      </main>

      <Sheet open={sheet === 'list'} title="Evenings" onClose={() => setSheet(null)}>
        <button type="button" className="tonight" aria-current={number === TONIGHT || undefined} onClick={() => go(TONIGHT)}>
          <span>
            <b>Tonight</b>
            <small>A new timetable every day</small>
          </span>
          <span className="lamps">
            {[0, 1, 2].map((i) => (
              <Lamp key={i} lit={i < (lamps[day] ?? 0)} />
            ))}
          </span>
        </button>
        <ol className="list">
          {Array.from({ length: Math.max(ladder.length, reached) }, (_, i) => i + 1).map((n) => (
            <li key={n}>
              <button type="button" disabled={n > reached} aria-current={n === number || undefined} aria-label={`Evening ${n}, ${n > reached ? 'locked' : `${lamps[n] ?? 0} of 3 lamps`}`} onClick={() => go(n)}>
                <b>{n}</b>
                <span className="lamps">
                  {[0, 1, 2].map((k) => (
                    <Lamp key={k} lit={k < (lamps[n] ?? 0)} />
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </Sheet>

      <Help
        open={sheet === 'about'}
        title="How to play"
        onClose={() => setSheet(null)}
        steps={[
          ['Your goal', 'Get everything done by ten.'],
          ['The bar at the top', 'Yellow means there’s power. Dark means there’s none.'],
          ['Switch things on', 'Tap a thing to turn it on or off. A red mark means the power goes before it’s done.'],
          ['The fuse', 'Too many things at once and it blows. Tap it, by the front door, to fix it.'],
        ]}
        more={
          <p>
              In dry winters, Nepal had power cuts for up to 18 hours a day. They ended in Kathmandu in 2016 and across the country in 2018. Until then, everybody planned their evenings around the timetable, and the whole street shouted when the lights came back: <span lang="ne">बत्ती आयो!</span> (batti aayo, “the power’s here”).
            </p>
        }
      >
        <dl className="rules">
          {(
            [
              ['rice', 'goes cold if it stops halfway'],
              ['homework', 'carries on by candlelight, at half speed'],
              ['computer', 'loses its work if it’s on when the power goes'],
              ['fridge', 'gets warm in about two hours'],
              ['iron', 'burns the shirt if you leave it on'],
              ['battery', 'runs small things in the dark, up to 3 amps'],
            ] as Array<[Thing, string]>
          ).map(([thing, rule]) => (
            <div key={thing}>
              <dt>
                <Mark of={thing} />
                {words[thing].name}
              </dt>
              <dd>{rule}</dd>
            </div>
          ))}
        </dl>
      </Help>
    </div>
  )
}
