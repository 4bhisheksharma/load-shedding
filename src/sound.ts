import { between } from './kit/maths.ts'
import { degree, mellow, semitone } from './kit/instruments.ts'
import { glow, soothe } from './kit/music.ts'
import { crickets } from './kit/nature.ts'
import { hiss, loopNoise, place, play, setUpSound, tone, whenSoundStarts, type Desk } from './kit/sound.ts'

setUpSound({ tail: 4.6, brightness: 0.24 })

/** What the house sounds like at the moment. */
export const live = { dark: false, day: 1, pump: false, rice: false, match: false, iron: false, heat: 0 }

const scale = [0, 2, 4, 7, 9]
const note = (step: number) => degree(-9, scale, step)

/** A wall switch, soft enough to hear a hundred times. */
export const flick = (on: boolean, pan: number) =>
  play((desk) => {
    const now = desk.ctx.currentTime
    hiss(desk, { freq: on ? 1500 : 1100, q: 1.2, gain: 0.09, attack: 0.002, decay: 0.03, pan, when: now, room: 0.1 })
    tone(desk, { freq: on ? 210 : 160, gain: 0.11, attack: 0.002, decay: 0.05, pan, when: now, room: 0.1 })
    if (on) mellow(desk, { freq: note(6), gain: 0.04, pan, room: 0.5, when: now + 0.02 }, 0.9)
  })

export const refused = () => play((desk) => tone(desk, { freq: 130, gain: 0.09, attack: 0.006, decay: 0.12, room: 0.1 }))

/** Everything in the street winds down at once. */
export const cut = () =>
  play((desk) => {
    const now = desk.ctx.currentTime
    for (const [freq, pan] of [[196, -0.4], [147, 0.4], [98, 0]]) tone(desk, { freq, to: freq * 0.32, gain: 0.12, attack: 0.02, decay: 1.5, pan, room: 0.6, when: now })
    hiss(desk, { colour: 'pink', freq: 900, to: 120, q: 0.5, gain: 0.12, attack: 0.02, decay: 1.1, room: 0.6, when: now })
  })

/** And there it is again, all over town. */
export const back = () =>
  play((desk) => {
    const now = desk.ctx.currentTime
    tone(desk, { freq: 60, to: 180, gain: 0.12, attack: 0.3, decay: 0.8, room: 0.5, when: now })
    hiss(desk, { colour: 'pink', freq: 300, to: 1500, q: 0.4, gain: 0.07, attack: 0.5, decay: 1.6, room: 1, when: now })
    ;[0, 2, 4, 5, 7].forEach((step, i) => mellow(desk, { freq: note(step + 3), gain: 0.085, pan: (i - 2) * 0.24, room: 1, when: now + 0.12 + i * 0.09 }, 2.8))
  })

export const flicker = () =>
  play((desk) => {
    const now = desk.ctx.currentTime
    for (const at of [0, 0.13, 0.31]) hiss(desk, { freq: 2100, q: 3, gain: 0.035, attack: 0.004, decay: 0.05, when: now + at, room: 0.2 })
    tone(desk, { freq: 100, gain: 0.07, attack: 0.05, decay: 0.5, when: now, room: 0.2 })
  })

export const blown = () =>
  play((desk) => {
    const now = desk.ctx.currentTime
    tone(desk, { freq: 120, to: 44, gain: 0.34, attack: 0.004, decay: 0.42, when: now, room: 0.4 })
    hiss(desk, { colour: 'pink', freq: 1400, to: 260, q: 0.5, gain: 0.2, attack: 0.003, decay: 0.35, when: now, room: 0.4 })
  })

export const done = (pan = 0) =>
  play((desk) => {
    const now = desk.ctx.currentTime
    ;[4, 6, 9].forEach((step, i) => mellow(desk, { freq: note(step), gain: 0.085, pan, room: 0.8, when: now + i * 0.11 }, 1.9))
  })

export const spoiled = () =>
  play((desk) => {
    const now = desk.ctx.currentTime
    ;[3, 1, 0].forEach((step, i) => mellow(desk, { freq: note(step - 1), gain: 0.08, room: 0.6, when: now + i * 0.16 }, 1.2))
  })

export const hooked = () =>
  play((desk) => {
    const now = desk.ctx.currentTime
    for (const at of [0, 0.09, 0.2, 0.26]) hiss(desk, { freq: between(Math.random, 1500, 2600), q: 2, gain: 0.05, attack: 0.002, decay: 0.05, pan: 0.6, when: now + at, room: 0.3 })
  })

export const won = () =>
  play((desk) => {
    const now = desk.ctx.currentTime
    ;[0, 2, 4, 7, 9].forEach((step, i) => mellow(desk, { freq: note(step + 1), gain: 0.09, pan: (i - 2) * 0.22, room: 1, when: now + i * 0.15 }, 3.4))
    glow(desk, { freq: note(12), gain: 0.04, when: now + 0.7, room: 1.2 })
  })

export const lost = () =>
  play((desk) => {
    const now = desk.ctx.currentTime
    ;[4, 2, 1, -1].forEach((step, i) => mellow(desk, { freq: note(step), gain: 0.085, room: 0.9, when: now + i * 0.24 }, 2.4))
  })

export const press = () => play((desk) => mellow(desk, { freq: note(5), gain: 0.06, room: 0.6 }, 0.9))

export const bark = () =>
  play((desk) => {
    const now = desk.ctx.currentTime
    for (const at of [0, 0.24]) {
      tone(desk, { type: 'triangle', freq: 330, to: 150, gain: 0.2, attack: 0.008, decay: 0.13, pan: -0.4, when: now + at, room: 0.3 })
      hiss(desk, { colour: 'pink', freq: 700, q: 1.4, gain: 0.1, attack: 0.008, decay: 0.09, pan: -0.4, when: now + at, room: 0.3 })
    }
  })

export const purr = () =>
  play((desk) => {
    const { ctx } = desk
    const now = ctx.currentTime
    const level = ctx.createGain()
    level.gain.setValueAtTime(0, now)
    level.gain.linearRampToValueAtTime(0.42, now + 0.3)
    level.gain.setTargetAtTime(0, now + 1.5, 0.25)
    const flutter = ctx.createGain()
    flutter.gain.value = 0.5
    const beat = ctx.createOscillator()
    beat.type = 'triangle'
    beat.frequency.value = 25
    const depth = ctx.createGain()
    depth.gain.value = 0.5
    beat.connect(depth).connect(flutter.gain)
    const soft = ctx.createBiquadFilter()
    soft.type = 'lowpass'
    soft.frequency.value = 460
    const air = loopNoise(desk, 'pink')
    air.connect(soft).connect(flutter).connect(level)
    place(desk, level, { pan: 0.1, room: 0.15 })
    beat.start(now)
    beat.stop(now + 2.8)
    air.stop(now + 2.8)
  })

/** A low hum that comes and goes with whatever is running. */
function motor(desk: Desk, freqs: number[], colour: 'pink' | 'brown', band: number, much: number, pan: number) {
  const { ctx, bed } = desk
  const level = ctx.createGain()
  level.gain.value = 0
  const side = ctx.createStereoPanner?.()
  if (side) {
    side.pan.value = pan
    level.connect(side).connect(bed)
  } else level.connect(bed)
  const soft = ctx.createBiquadFilter()
  soft.type = 'lowpass'
  soft.frequency.value = band
  soft.connect(level)
  const parts = freqs.map((freq, i) => {
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = freq
    const part = ctx.createGain()
    part.gain.value = 0.5 / (i + 1)
    osc.connect(part).connect(soft)
    osc.start()
    return osc
  })
  const air = loopNoise(desk, colour)
  const thin = ctx.createGain()
  thin.gain.value = 0.35
  air.connect(thin).connect(soft)
  return {
    set: (on: boolean) => level.gain.setTargetAtTime(on ? much : 0, ctx.currentTime, on ? 0.35 : 0.2),
    stop: () => {
      for (const osc of parts) osc.stop()
      air.stop()
      level.disconnect()
    },
  }
}

export const startMusic = () =>
  whenSoundStarts((desk) => {
    const { ctx, bed } = desk
    const music = soothe(desk, {
      root: -21,
      chords: [
        [0, 7, 11, 16],
        [-3, 4, 12, 19],
        [-7, 5, 9, 16],
        [-5, 7, 11, 14],
      ],
      slow: 9,
      gain: 0.036,
      hum: 0.036,
      air: 0.012,
      glow: { gain: 0.02, rest: [3, 7] },
      open: 0.5,
    })
    const insects = crickets(desk, { gain: 0 })
    const pump = motor(desk, [100, 200.6], 'brown', 420, 0.055, 0.4)
    const rice = motor(desk, [], 'pink', 900, 0.05, -0.1)
    const crowd = motor(desk, [], 'pink', 1300, 0.045, 0.2)
    const steam = motor(desk, [], 'pink', 2200, 0.02, 0.3)
    const strain = ctx.createOscillator()
    strain.type = 'triangle'
    strain.frequency.value = 100
    const buzz = ctx.createGain()
    buzz.gain.value = 0
    strain.connect(buzz).connect(bed)
    strain.start()
    const timer = setInterval(() => {
      const now = ctx.currentTime
      // In the dark the music steps back and the night comes in.
      music.level.gain.setTargetAtTime(live.dark ? 0.62 : 1, now, 0.9)
      insects.gain.setTargetAtTime(live.dark ? 0.5 : 0.12 * (1 - live.day), now, 0.8)
      pump.set(live.pump)
      rice.set(live.rice)
      crowd.set(live.match)
      steam.set(live.iron)
      buzz.gain.setTargetAtTime(live.heat * 0.09, now, 0.05)
      strain.frequency.setTargetAtTime(semitone(-29) * (1 + live.heat * 0.4), now, 0.08)
    }, 90)
    return () => {
      clearInterval(timer)
      music.stop()
      insects.stop()
      for (const one of [pump, rice, crowd, steam]) one.stop()
      strain.stop()
    }
  })
