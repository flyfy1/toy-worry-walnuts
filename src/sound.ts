// Worry Walnuts' sound (spec section 6), synthesised with AudioEngine. The clicks are ridges catching:
// their rate follows the spin and their pitch rises with the patina (glazed walnuts click higher and
// cleaner, as collectors say). The rub is one looping noise whose level follows the spin.
import { audio } from './engine/AudioEngine'

const quiet = () => document.hidden
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

function click(p: number, gain = 1, delay = 0) {
  audio.noise({ dur: 0.012, gain: rnd(0.06, 0.12) * gain, filter: 'bandpass', freq: (1800 + 1000 * p) * rnd(0.85, 1.15), q: 8, attack: 0.001, delay })
}

let rub: { g: GainNode } | null = null
function ensureRub() {
  const ctx = audio.ctx
  if (rub || !ctx) return
  const len = ctx.sampleRate
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = 900
  f.Q.value = 1
  const g = ctx.createGain()
  g.gain.value = 0
  src.connect(f).connect(g).connect(ctx.destination)
  src.start()
  rub = { g }
}

export const sound = {
  unlock() {
    audio.unlock()
    ensureRub()
  },
  click(p: number) {
    if (quiet()) return
    click(p)
  },
  /** the rub's level: gain 0.004 |ω| */
  rub(w: number) {
    if (!rub || !audio.ctx) return
    rub.g.gain.setTargetAtTime(quiet() ? 0 : Math.min(0.06, 0.004 * Math.abs(w)), audio.ctx.currentTime, 0.05)
  },
  bump(p: number) {
    if (quiet()) return
    click(p, 3)
    click(p, 3, 0.025)
    audio.tone({ freq: 240, freqEnd: 200, type: 'sine', dur: 0.06, gain: 0.3, attack: 0.002 })
  },
  chip(p: number) {
    this.bump(p)
    if (quiet()) return
    audio.tone({ freq: 4000, type: 'square', dur: 0.008, gain: 0.05, attack: 0.001, delay: 0.06 })
  },
  creak() {
    if (quiet()) return
    const ctx = audio.ctx
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = 90
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 6
    f.frequency.setValueAtTime(600, t)
    f.frequency.linearRampToValueAtTime(900, t + 0.5)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.05)
    g.gain.setValueAtTime(0.05, t + 0.4)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55)
    o.connect(f).connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.6)
  },
  /** a knuckle on the porcelain dish: shorter and higher than knock's wooden fish */
  dish() {
    if (quiet()) return
    audio.tone({ freq: 320 * rnd(0.98, 1.02), type: 'sine', dur: 0.09, gain: 0.22, attack: 0.002 })
    audio.tone({ freq: 2300, type: 'sine', dur: 0.05, gain: 0.04, attack: 0.001 })
    audio.noise({ dur: 0.006, gain: 0.08, filter: 'highpass', freq: 3000, q: 0.7, attack: 0.001 })
  },
  stage(p: number) {
    if (quiet()) return
    click(p, 1.4)
    click(p, 1.4, 0.07)
    audio.tone({ freq: 1200, type: 'sine', dur: 0.3, gain: 0.08, attack: 0.01, delay: 0.12 })
  },
  chirp() {
    if (quiet()) return
    const up = Math.random() < 0.5
    audio.tone({ freq: up ? 3000 : 5000, freqEnd: up ? 5000 : 3000, type: 'sine', dur: 0.08, gain: 0.02, attack: 0.005 })
    if (Math.random() < 0.5) audio.tone({ freq: 4200, freqEnd: 3400, type: 'sine', dur: 0.07, gain: 0.015, attack: 0.005, delay: 0.14 })
  },
}
