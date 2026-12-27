import type { PlaceName } from './grid.ts'
import { compose } from './kit/compose.ts'
import { bell, degree, flute, madal, major5, pad, pluck, semitone, tick } from './kit/instruments.ts'
import { clamp, seeded } from './kit/maths.ts'
import { everyBeat, hiss, loopNoise, play, setUpSound, tone, whenSoundStarts, type Desk } from './kit/sound.ts'
import { say } from './voice.ts'

setUpSound({ tail: 1.9, brightness: 0.42 })

/** What the music listens to: which places have power, and how hot the fuse is. */
export const live = { on: new Set<PlaceName>(), heat: 0, dark: false }

const ROOT = -7
const note = (step: number) => degree(ROOT, major5, step)
/** The bass moves under the tune, one root for each bar. */
const roots = [0, 0, 5, 7, 0, 9, 5, 7]

/** Twelve quick steps to a bar, in the rolling six-eight of a village song. */
function bar(desk: Desk, at: number, count: number, melody: Array<number | null>, out: AudioNode) {
  const step = count % 12
  const which = Math.floor(count / 12) % roots.length
  const root = roots[which]
  const has = (id: PlaceName) => live.on.has(id)
  const strong = step === 0 || step === 6

  if (has('thamel') && [0, 3, 6, 10].includes(step)) pluck(desk, { freq: semitone(ROOT - 24 + root + (step === 3 ? 7 : step === 10 ? 12 : 0)), when: at, gain: step === 0 ? 0.42 : 0.28, out }, 0.988, 0.3)
  if (has('patan') && [0, 5, 6, 9].includes(step)) madal(desk, 'low', { when: at, gain: step === 0 ? 0.3 : 0.19, pan: -0.15, room: 0.1, out })
  if (has('baneshwor') && [2, 3, 8, 10, 11].includes(step)) madal(desk, step === 3 || step === 10 ? 'slap' : 'high', { when: at, gain: 0.17, pan: 0.2, room: 0.1, out })
  if (has('swayambhu') && (step === 0 || (step === 6 && which % 2))) bell(desk, { freq: note([10, 12, 14, 12, 10, 13, 12, 11][which]), when: at, gain: 0.05, pan: -0.45, room: 0.5, out }, 2.6)
  if (has('hospital') && strong) tone(desk, { freq: note(9), when: at, attack: 0.004, decay: 0.09, gain: 0.03, pan: 0.5, room: 0.2, out })
  if (has('balaju') && (step === 3 || step === 9)) {
    bell(desk, { freq: 620, when: at, gain: 0.028, pan: 0.55, room: 0.35, out }, 0.16, [1, 1.51, 2.63])
    hiss(desk, { freq: 3400, q: 1.5, when: at, decay: 0.07, gain: 0.04, pan: 0.55, out })
  }
  if (has('bhaktapur') && [0, 4, 6, 8, 10].includes(step)) for (const [i, up] of [0, 4, 7].entries()) pluck(desk, { freq: semitone(ROOT - 12 + root + up), when: at + i * 0.012, gain: strong ? 0.1 : 0.06, pan: -0.35, room: 0.15, out }, 0.985, 0.55)
  if (step % 2 === 0) {
    const tune = melody[(which * 6 + step / 2) % melody.length]
    if (tune !== null && has('kirtipur')) flute(desk, { freq: note(tune + 5), when: at, gain: 0.05, pan: 0.1, room: 0.45, out }, 0.32)
    // Someone always carries the tune, however few lights are on.
    else if (tune !== null && live.on.size) pluck(desk, { freq: note(tune + 5), when: at, gain: 0.085, pan: 0.1, room: 0.3, out }, 0.99, 0.75)
  }
  if (step === 0 && which % 2 === 0 && live.on.size > 1) pad(desk, [semitone(ROOT - 12 + root), semitone(ROOT - 5 + root), semitone(ROOT + 4 + root)], { when: at, length: 4.6, gain: 0.02, dark: 620, room: 0.3, out })
}

export function startMusic(night: number) {
  return whenSoundStarts((desk) => {
    const { ctx, bed } = desk
    const level = ctx.createGain()
    level.gain.value = 1
    level.connect(bed)
    const melody = compose(seeded(night * 7 + 2), 12, 0.62, 0, 8)
    const stop = everyBeat(desk, () => 0.158, (when, count) => bar(desk, when, count, melody, level), 0.2)

    // Crickets, which are all that's left when everything is off.
    const crickets = everyBeat(
      desk,
      () => 0.62,
      (when, count) => {
        for (const [side, freq, every] of [[-0.7, 4300, 2], [0.65, 4720, 3]])
          if (count % every === 0) for (let i = 0; i < 4; i++) tone(desk, { freq, when: when + i * 0.045, attack: 0.012, decay: 0.026, gain: live.dark ? 0.018 : 0.006, pan: side, out: bed })
      },
      0.4,
    )

    // The transformer. Nepal's mains run at 50 hertz, so it hums at twice that.
    const hum = ctx.createGain()
    hum.gain.value = 0
    const soft = ctx.createBiquadFilter()
    soft.type = 'lowpass'
    soft.frequency.value = 480
    hum.connect(soft).connect(bed)
    const buzz = [1, 2, 3.01, 4].map((ratio, i) => {
      const osc = ctx.createOscillator()
      osc.type = i > 1 ? 'square' : 'sawtooth'
      osc.frequency.value = 100 * ratio
      const part = ctx.createGain()
      part.gain.value = [0.5, 0.4, 0.16, 0.1][i]
      osc.connect(part).connect(hum)
      osc.start()
      return osc
    })
    const crackle = loopNoise(desk, 'white')
    const spit = ctx.createBiquadFilter()
    spit.type = 'bandpass'
    spit.frequency.value = 3600
    const spark = ctx.createGain()
    spark.gain.value = 0
    crackle.connect(spit).connect(spark).connect(bed)
    const timer = setInterval(() => {
      const heat = clamp(live.heat)
      hum.gain.setTargetAtTime(0.018 + heat ** 1.3 * 0.2, ctx.currentTime, 0.05)
      soft.frequency.setTargetAtTime(300 + heat * 1500, ctx.currentTime, 0.05)
      spark.gain.setTargetAtTime(heat > 0.4 && Math.random() < heat ? 0.16 * heat : 0, ctx.currentTime, 0.008)
    }, 60)

    return () => {
      stop()
      crickets()
      clearInterval(timer)
      crackle.stop()
      for (const osc of buzz) osc.stop()
      level.disconnect()
      hum.disconnect()
      spark.disconnect()
    }
  })
}

/** A big old switch. */
function clunk(desk: Desk, pan: number, up: boolean) {
  tone(desk, { freq: up ? 210 : 150, to: up ? 120 : 70, attack: 0.001, decay: 0.09, gain: 0.3, pan })
  hiss(desk, { freq: up ? 2600 : 1500, q: 1.1, decay: 0.03, gain: 0.26, pan })
  hiss(desk, { freq: 900, q: 2, decay: 0.05, gain: 0.18, pan, when: desk.ctx.currentTime + 0.035 })
}

/** "Batti aayo!" The whole street says it. */
export function powerOn(pan: number, happy: number) {
  play((desk) => {
    const now = desk.ctx.currentTime
    clunk(desk, pan, true)
    tone(desk, { type: 'triangle', freq: 90, to: 200, attack: 0.05, decay: 0.3, gain: 0.08, pan })
    // The longer they waited, the louder they cheer.
    const crowd = Math.round(2 + (1 - happy) * 5)
    for (let i = 0; i < crowd; i++)
      say(desk, {
        pitch: [190, 262, 150, 310, 225, 172, 280][i] * (0.96 + Math.random() * 0.08),
        words: [['a', 1], ['a', 1.32], ['i', 1.4], ['o', 1.18]],
        beat: 0.1,
        joined: true,
        gain: 0.09 + (1 - happy) * 0.05,
        pan: clamp(pan + (i % 3) * 0.24 - 0.24, -0.9, 0.9),
        room: 0.4,
        when: now + 0.1 + Math.random() * 0.12,
      })
  })
}

export function powerOff(pan: number) {
  play((desk) => {
    const now = desk.ctx.currentTime
    clunk(desk, pan, false)
    tone(desk, { type: 'triangle', freq: 220, to: 48, attack: 0.01, decay: 0.42, gain: 0.12, pan })
    for (let i = 0; i < 2; i++) say(desk, { pitch: [178, 132][i], words: [['o', 1.1], ['o', 0.86]], beat: 0.17, joined: true, gain: 0.07, pan, room: 0.35, when: now + 0.1 + i * 0.07 })
  })
}

export function refused(pan: number) {
  play((desk) => {
    hiss(desk, { freq: 1300, q: 2, decay: 0.03, gain: 0.2, pan })
    tone(desk, { type: 'square', freq: 110, attack: 0.002, decay: 0.09, gain: 0.05, pan })
  })
}

export function blown() {
  play((desk) => {
    const now = desk.ctx.currentTime
    hiss(desk, { colour: 'white', filter: 'lowpass', freq: 5000, to: 300, attack: 0.001, decay: 0.5, gain: 0.5, room: 0.6 })
    tone(desk, { freq: 130, to: 30, attack: 0.002, decay: 0.8, gain: 0.5 })
    tone(desk, { type: 'sawtooth', freq: 300, to: 24, attack: 0.01, decay: 1.1, gain: 0.1, room: 0.3 })
    // Then, in the quiet, a dog.
    for (const wait of [1.1, 1.36, 1.95]) {
      say(desk, { pitch: 330, words: [['a', 1.25], ['u', 0.7]], beat: 0.055, joined: true, gain: 0.12, pan: -0.6, room: 0.7, when: now + wait })
      hiss(desk, { freq: 900, q: 1.5, decay: 0.06, gain: 0.05, pan: -0.6, room: 0.6, when: now + wait })
    }
  })
}

/** An old telephone. */
export function phone() {
  play((desk) => {
    const now = desk.ctx.currentTime
    for (const start of [0, 0.62]) for (let i = 0; i < 11; i++) for (const [freq, pan] of [[1180, 0.1], [1390, 0.2]]) tone(desk, { freq, when: now + start + i * 0.036, attack: 0.001, decay: 0.07, gain: 0.05, pan, room: 0.12 })
  })
}

export function news(good: boolean) {
  play((desk) => {
    const now = desk.ctx.currentTime
    for (const [i, step] of (good ? [5, 7, 9] : [7, 5]).entries()) bell(desk, { freq: note(step), when: now + i * 0.1, gain: 0.06, room: 0.4 }, 0.9)
  })
}

export function morning() {
  play((desk) => {
    const now = desk.ctx.currentTime
    // A rooster, a temple bell and the first birds.
    say(desk, { pitch: 520, words: [['u', 0.9], ['u', 0.9]], beat: 0.12, gain: 0.1, pan: -0.4, room: 0.5, when: now + 0.2 })
    say(desk, { pitch: 640, words: [['u', 1], ['o', 1.35], ['o', 1.3], ['u', 0.8]], beat: 0.24, joined: true, gain: 0.12, pan: -0.4, room: 0.5, when: now + 0.52 })
    for (const [i, step] of [0, 2, 4, 5, 7, 9].entries()) pluck(desk, { freq: note(step + 5), when: now + 0.1 + i * 0.12, gain: 0.16, room: 0.4 }, 0.996, 0.6)
    bell(desk, { freq: 392, when: now + 1.5, gain: 0.12, room: 0.6 }, 3.6, [1, 2.02, 2.74, 4.1])
    for (let i = 0; i < 9; i++) tone(desk, { freq: 2600 + Math.random() * 1500, to: 2300 + Math.random() * 2200, when: now + 1.2 + Math.random() * 2.2, attack: 0.012, decay: 0.07, gain: 0.03, pan: Math.random() * 1.6 - 0.8, room: 0.4 })
  })
}

export function lost() {
  play((desk) => {
    const now = desk.ctx.currentTime
    for (const [i, step] of [4, 3, 2, 0].entries()) pluck(desk, { freq: note(step), when: now + 0.3 + i * 0.26, gain: 0.2, room: 0.4 }, 0.994, 0.4)
    tone(desk, { type: 'triangle', freq: 180, to: 40, when: now + 0.2, attack: 0.05, decay: 1.6, gain: 0.12 })
  })
}

export const press = () => play((desk) => tick(desk))
