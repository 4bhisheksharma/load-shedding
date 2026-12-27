import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { CHANCES, DAWN, DUSK, Night, type News } from './grid.ts'
import { Bar } from './kit/Bar.tsx'
import { Icon } from './kit/Icon.tsx'
import { recall, remember } from './kit/memory.ts'
import { Sheet } from './kit/Sheet.tsx'
import { share } from './kit/share.ts'
import { createStage, type Cell, type Stage } from './scene.ts'
import * as sound from './sound.ts'

const intros = [
  'There isn’t enough power for everyone. Tap a place to switch it on or off. The night starts when you do.',
  'The hospital is on your line tonight. It can’t wait long in the dark.',
  'The factory in Balaju has started a night shift. It’s hungry.',
  'Kirtipur is full of students, and exams are close.',
  'Bhaktapur joins tonight. That’s everybody.',
]

const cheers = ['बत्ती आयो!', 'आयो! आयो!', 'बत्ती आयो!', 'ल, आयो!']
const groans = ['बत्ती गयो!', 'फेरि गयो!', 'बत्ती गयो!', 'मैनबत्ती खोइ?']

function clock(hour: number) {
  const minutes = Math.floor((hour * 60) / 10) * 10
  const h = Math.floor(minutes / 60) % 24
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

function long(hours: number) {
  const minutes = Math.round(hours * 60)
  const [h, m] = [Math.floor(minutes / 60), minutes % 60]
  return `${h} hour${h === 1 ? '' : 's'}${m ? ` ${m} minute${m === 1 ? '' : 's'}` : ''}`
}

function describe({ kind, event, area = 0, up }: News, night: Night): string | null {
  const name = night.areas[area].place.name
  switch (kind) {
    case 'supply':
      return up ? `The river is up. You have ${night.supply} megawatts.` : `The river has dropped. You have ${night.supply} megawatts.`
    case 'blown':
      return 'That was too much. The main fuse has blown.'
    case 'back':
      return 'The fuse is fixed. Switch them back on.'
    case 'complaint':
      return `${name === 'Hospital' ? 'The hospital' : name} is on the phone, and they’re not happy.`
    case 'event':
      switch (event!) {
        case 'wedding':
          return `There’s a wedding in ${name}. It needs a lot more power.`
        case 'match':
          return 'The match is on. Nobody will put up with a power cut now.'
        case 'rain':
          return 'It’s raining in the hills. You have more power for a while.'
        case 'turbine':
          return 'A turbine has stopped. You have less power for a while.'
        case 'exam':
          return 'Exams tomorrow. Kirtipur can’t study in the dark.'
        case 'rice':
          return 'Everybody is cooking rice at once.'
        case 'monkey':
          return 'There’s a monkey on the line in Swayambhu. Give it a minute.'
      }
  }
  return null
}

interface Cry {
  text: string
  kind: 'cheer' | 'groan' | 'call'
  id: number
}

function Shift({ number, best, onNext, onAgain, onDone }: { number: number; best: number; onNext: () => void; onAgain: () => void; onDone: (light: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const hole = useRef<HTMLDivElement>(null)
  const time = useRef<HTMLParagraphElement>(null)
  const power = useRef<HTMLDivElement>(null)
  const used = useRef<HTMLElement>(null)
  const supply = useRef<HTMLElement>(null)
  const buttons = useRef<Array<HTMLButtonElement | null>>([])
  const stage = useRef<Stage>(null)
  const running = useRef(false)
  const cries = useRef(0)

  const [night] = useState(() => new Night(number))
  const [cells, setCells] = useState<Cell[]>([])
  const [on, setOn] = useState(() => night.areas.map((area) => area.on))
  const [cry, setCry] = useState<Record<number, Cry>>({})
  const [message, setMessage] = useState(intros[number - 1] ?? 'The river is a little lower tonight.')
  const [chances, setChances] = useState(CHANCES)
  const [hot, setHot] = useState(false)
  const [over, setOver] = useState<Night['over']>(null)
  const [shared, setShared] = useState(false)

  const pan = (i: number) => {
    const cell = cells[i]
    return cell && canvas.current ? ((cell.left + cell.width / 2) / canvas.current.clientWidth) * 1.4 - 0.7 : 0
  }

  function shout(i: number, kind: Cry['kind'], text: string) {
    setCry((all) => ({ ...all, [i]: { text, kind, id: ++cries.current } }))
  }

  const hear = useRef<(news: News) => void>(null)
  useEffect(() => {
    hear.current = (item) => {
      const text = describe(item, night)
      if (text) setMessage(text)
      const sync = () => {
        setOn(night.areas.map((area) => area.on))
        night.areas.forEach((area, i) => stage.current?.switched(i, area.on))
      }
      if (item.kind === 'supply') sound.news(Boolean(item.up))
      if (item.kind === 'event') {
        if (item.event === 'monkey') {
          sync()
          sound.powerOff(pan(item.area!))
        } else sound.news(item.event === 'rain')
      }
      if (item.kind === 'blown') {
        sync()
        sound.blown()
      }
      if (item.kind === 'complaint') {
        setChances(Math.max(0, night.chances))
        shout(item.area!, 'call', 'बत्ती कहिले आउँछ?')
        sound.phone()
      }
      if (item.kind === 'morning' || item.kind === 'lost') {
        running.current = false
        setOver(night.over)
        setHot(false)
        if (item.kind === 'morning') sound.morning()
        else sound.lost()
        onDone(item.kind === 'morning' ? night.light : 0)
      }
    }
  })

  useEffect(() => {
    let [shownTime, shownUsed, shownSupply, wasHot] = ['', -1, -1, false]
    const levels: number[] = []
    const needs: number[] = []
    // The widest the meter ever has to be: everything switched on at the busiest hour.
    const most = night.areas.reduce((sum, { place }) => sum + place.load, 0) * 1.12
    const made = createStage(canvas.current!, hole.current!, night, setCells, (dt) => {
      if (running.current) for (const item of night.step(dt)) hear.current?.(item)
      sound.live.heat = night.blown > 0 ? 0 : night.heat
      sound.live.dark = night.areas.every((area) => !area.on)
      sound.live.on = new Set(night.areas.filter((area) => area.on).map((area) => area.place.id))
      const now = clock(night.hour)
      if (now !== shownTime) time.current!.textContent = shownTime = now
      if (night.used !== shownUsed) {
        used.current!.textContent = String((shownUsed = night.used))
        power.current!.style.setProperty('--used', String(Math.min(1, shownUsed / most)))
      }
      if (night.supply !== shownSupply) {
        supply.current!.textContent = String((shownSupply = night.supply))
        power.current!.style.setProperty('--supply', String(Math.min(1, shownSupply / most)))
      }
      const isHot = night.used > night.supply && night.blown <= 0 && !night.over
      if (isHot !== wasHot) setHot((wasHot = isHot))
      night.areas.forEach((area, i) => {
        const button = buttons.current[i]
        if (!button) return
        const level = Math.round(area.patience * 60) / 60
        if (levels[i] !== level) {
          levels[i] = level
          button.style.setProperty('--left', String(level))
          button.classList.toggle('cross', level < 0.3 && !area.on)
        }
        const need = Math.round(area.need)
        if (needs[i] !== need) {
          needs[i] = need
          button.querySelector('.need')!.textContent = String(need)
        }
      })
    })
    stage.current = made
    return () => {
      stage.current = null
      made.dispose()
    }
  }, [night])

  useEffect(() => sound.startMusic(number), [number])

  // The first night waits for you. After that you know the job, so it starts on its own.
  useEffect(() => {
    if (number === 1) return
    const wait = setTimeout(() => (running.current = !night.over), 4000)
    return () => clearTimeout(wait)
  }, [number, night])

  function flick(i: number) {
    if (night.over) return
    const before = night.areas[i].patience
    if (!night.toggle(i)) {
      sound.refused(pan(i))
      return
    }
    running.current = true
    const now = night.areas[i].on
    setOn(night.areas.map((area) => area.on))
    stage.current?.switched(i, now)
    const lines = now ? cheers : groans
    shout(i, now ? 'cheer' : 'groan', lines[(cries.current + i) % lines.length])
    if (now) sound.powerOn(pan(i), before)
    else sound.powerOff(pan(i))
  }

  async function pass() {
    const done = await share(over === 'won' ? `I kept Kathmandu lit for ${long(night.light)} on night ${number}. Can you do better?` : `I lasted until ${clock(night.hour)} on night ${number} of running Kathmandu’s power.`, location.href.split('#')[0])
    if (done === 'copied') {
      setShared(true)
      setTimeout(() => setShared(false), 2400)
    }
  }

  return (
    <>
      <div className="hud">
        <p className="clock" ref={time} role="timer" aria-label="Time">
          6:00 pm
        </p>
        <div className={`power ${hot ? 'hot' : ''}`} ref={power}>
          <p>
            Using <b ref={used}>{night.used}</b> of <b ref={supply}>{night.supply}</b> MW
          </p>
          <div className="meter" aria-hidden="true">
            <i className="used" />
            <i className="limit" />
          </div>
        </div>
        <p className="chances" role="img" aria-label={`${chances} of ${CHANCES} chances left`} title="Three complaints and you’re out">
          {Array.from({ length: CHANCES }, (_, i) => (
            <svg key={i} viewBox="0 0 24 32" className={i < chances ? 'good' : 'gone'}>
              <path className="glass" d="M12 2a9.5 9.5 0 0 1 5.6 17.2c-1 .8-1.4 1.8-1.4 3H7.8c0-1.2-.4-2.2-1.4-3A9.5 9.5 0 0 1 12 2Z" />
              <path className="wire" d="M9 21.5 8.2 13l2.3 2 1.5-2.3 1.5 2.3 2.3-2-.8 8.5" />
              <path className="cap" d="M8 25h8M8.8 28h6.4" />
            </svg>
          ))}
        </p>
      </div>

      <div className="hole" ref={hole} />

      {night.areas.map(({ place, need }, i) => {
        const cell = cells[i]
        const said = cry[i]
        return (
          cell && (
            <button
              key={place.id}
              type="button"
              ref={(element) => {
                buttons.current[i] = element
              }}
              className={`area ${on[i] ? 'on' : 'off'}`}
              aria-pressed={on[i]}
              disabled={Boolean(over)}
              aria-label={`${place.name}, ${Math.round(place.load)} megawatts`}
              style={{ left: cell.left, top: cell.top, width: cell.width, height: cell.height } as CSSProperties}
              onClick={() => flick(i)}
            >
              {said && (
                <span className={`cry ${said.kind}`} key={said.id} lang="ne" aria-hidden="true">
                  {said.text}
                </span>
              )}
              <span className="label">
                <span className="name">{place.name}</span>
                <span className="amount">
                  <span className="need">{Math.round(need)}</span>
                  <svg viewBox="0 0 12 18" aria-hidden="true">
                    <path d="M7.5 0 .8 10.4h4L3.9 18l7.3-10.8H6.9Z" />
                  </svg>
                </span>
                <span className="candle">
                  <i />
                </span>
              </span>
            </button>
          )
        )
      })}

      <p className="news" role="status" key={hot ? 'hot' : message}>
        {over ? '' : hot ? 'That’s more than you have. Switch something off.' : message}
      </p>

      {over && (
        <section className="report" aria-label="How the night went">
          <div>
            <h2>{over === 'won' ? 'Morning' : 'You’ve been transferred'}</h2>
            <p>
              {over === 'won'
                ? `Each place had ${long(night.light)} of light. ${night.light >= best && best > 0 ? 'That’s your best yet.' : best > night.light ? `Your best is ${long(best)}.` : ''}`
                : `Three complaints is the limit, and it’s only ${clock(night.hour)}. Your new office is very quiet and a long way up.`}
            </p>
            <table>
              <caption className="hush">When each place had power</caption>
              <tbody>
                {night.areas.map(({ place, diary, lit }) => (
                  <tr key={place.id}>
                    <th scope="row">{place.name}</th>
                    <td aria-label={long(lit)}>
                      {diary.map(([from, isOn], k) => {
                        const to = diary[k + 1]?.[0] ?? night.hour
                        return isOn && to > from ? <i key={k} style={{ left: `${((from - DUSK) / (DAWN - DUSK)) * 100}%`, width: `${((to - from) / (DAWN - DUSK)) * 100}%` }} /> : null
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot aria-hidden="true">
                <tr>
                  <th />
                  <td>
                    <span>6 pm</span>
                    <span>midnight</span>
                    <span>6 am</span>
                  </td>
                </tr>
              </tfoot>
            </table>
            <div className="buttons">
              {over === 'won' && (
                <button type="button" className="main" onClick={() => (sound.press(), onNext())}>
                  Night {number + 1}
                </button>
              )}
              <button type="button" className={over === 'won' ? '' : 'main'} onClick={() => (sound.press(), onAgain())}>
                {over === 'won' ? 'Play again' : 'Try again'}
              </button>
              <button type="button" className="round" aria-label={shared ? 'Copied' : 'Share'} title="Share" onClick={pass}>
                <Icon name={shared ? 'check' : 'share'} />
              </button>
            </div>
          </div>
        </section>
      )}
      <canvas ref={canvas} className="view" aria-hidden="true" />
    </>
  )
}

export default function App() {
  const [number, setNumber] = useState<number>(() => recall('load-night', 1))
  const [attempt, setAttempt] = useState(0)
  const [best, setBest] = useState<Record<number, number>>(() => recall('load-best', {}))
  const [about, setAbout] = useState(false)

  function go(next: number) {
    remember('load-night', next)
    setNumber(next)
    setAttempt((n) => n + 1)
  }

  return (
    <div className="page">
      <Bar name="Load Shedding">
        <button type="button" className="tool" aria-label="How to play" title="How to play" onClick={() => setAbout(true)}>
          <Icon name="help" />
        </button>
      </Bar>
      <main className="shift">
        <h2 className="hush">Night {number}</h2>
        <Shift
          key={`${number} ${attempt}`}
          number={number}
          best={best[number] ?? 0}
          onNext={() => go(number + 1)}
          onAgain={() => go(number)}
          onDone={(light) =>
            setBest((before) => {
              const after = { ...before, [number]: Math.max(before[number] ?? 0, light) }
              remember('load-best', after)
              return after
            })
          }
        />
      </main>

      <Sheet open={about} title="Who gets the light?" onClose={() => setAbout(false)}>
        <p>Tap a place to switch its power on or off. The number beside its name is how many megawatts it uses.</p>
        <p>Go over what the river gives you and the main fuse heats up. If it blows, everything goes dark.</p>
        <p>In the dark, a candle burns down. When it runs out, somebody phones to complain. Three complaints and you’re out.</p>
        <p>
          In dry winters, Nepal used to have power cuts for up to 18 hours a day. They ended in Kathmandu in 2016 and across the country in 2018. Until then, the whole street would shout the moment the lights came back: <span lang="ne">बत्ती आयो!</span> (batti aayo, “the power’s here”).
        </p>
        {number > 1 && (
          <button
            type="button"
            className="back"
            onClick={() => {
              setAbout(false)
              go(1)
            }}
          >
            Go back to night 1
          </button>
        )}
      </Sheet>
    </div>
  )
}
