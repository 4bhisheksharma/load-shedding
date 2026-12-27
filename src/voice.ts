import { noiseBuffer, place, type Desk } from './kit/sound.ts'

/** Voices. A buzz or a breath through three moving filters is enough to sound like people. */
const mouth = {
  a: [800, 1250, 2700],
  e: [480, 2000, 2700],
  i: [310, 2350, 3100],
  o: [470, 860, 2600],
  u: [340, 760, 2400],
} as const
export type Vowel = keyof typeof mouth

export interface Speech {
  pitch: number
  /** Each vowel with its pitch against the speaker's own. */
  words: Array<[Vowel, number]>
  beat?: number
  when?: number
  gain?: number
  pan?: number
  room?: number
  /** Runs the vowels together, like a shout. */
  joined?: boolean
  whisper?: boolean
}

export function say(desk: Desk, { pitch, words, beat = 0.13, when = 0, gain = 0.2, pan = 0, room = 0.18, joined = false, whisper = false }: Speech) {
  const { ctx } = desk
  const at = Math.max(when, ctx.currentTime)
  const end = at + words.length * beat + 0.2
  let source: OscillatorNode | AudioBufferSourceNode
  if (whisper) {
    source = ctx.createBufferSource()
    source.buffer = noiseBuffer(ctx, 'white')
    source.loop = true
    source.start(at, Math.random() * 3)
  } else {
    source = ctx.createOscillator()
    source.type = 'sawtooth'
    source.frequency.setValueAtTime(pitch * words[0][1] * 0.94, at)
    words.forEach(([, height], i) => (source as OscillatorNode).frequency.setTargetAtTime(pitch * height, at + i * beat, 0.035))
    source.start(at)
  }
  source.stop(end)
  const env = ctx.createGain()
  env.gain.setValueAtTime(0, at)
  words.forEach((_, i) => {
    env.gain.setTargetAtTime(gain, at + i * beat, 0.016)
    if (i === words.length - 1) env.gain.setTargetAtTime(0, at + i * beat + beat * 0.65, 0.04)
    else if (!joined) env.gain.setTargetAtTime(gain * 0.18, at + i * beat + beat * 0.62, 0.026)
  })
  for (const [i, level] of [1, 0.7, 0.32].entries()) {
    const shape = ctx.createBiquadFilter()
    shape.type = 'bandpass'
    shape.Q.value = whisper ? 5 : 7
    shape.frequency.setValueAtTime(mouth[words[0][0]][i], at)
    words.forEach(([vowel], step) => shape.frequency.setTargetAtTime(mouth[vowel][i], at + step * beat, joined ? 0.045 : 0.022))
    const part = ctx.createGain()
    part.gain.value = level
    source.connect(shape).connect(part).connect(env)
  }
  place(desk, env, { pan, room })
}
