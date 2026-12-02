// node --test test/  (Node 23+ strips the types). The coasting table of spec section 3 and the patina.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coast, patina, stage, wrap, yd, stepDirect, W_MAX, STEP, type Pair } from '../src/model.ts'

const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`)

test('coasting: 6 rad/s -> 4.3 s, 1.4 laps; 10 -> 5.2 s, 2.5; 14 -> 5.8 s, 3.7', () => {
  for (const [w, s, laps] of [[6, 4.3, 1.4], [10, 5.2, 2.5], [14, 5.8, 3.7]]) {
    const [t, l] = coast(w)
    near(t, s, 0.05, `time from ${w}`)
    near(l, laps, 0.05, `laps from ${w}`)
    const [t2, l2] = coast(-w)
    near(t2, t, 1e-9, 'symmetric time')
    near(l2, l, 1e-9, 'symmetric laps')
  }
})

test('patina: a quarter by day 30, 0.6 at a year, 1 at three years', () => {
  near(patina(0), 0, 1e-9, 'p0')
  near(patina(30), 0.25, 1e-9, 'p30')
  near(patina(365), 0.6, 1e-9, 'p365')
  near(patina(1095), 1, 1e-9, 'p1095')
  near(patina(9999), 1, 1e-9, 'cap')
  let last = -1
  for (let d = 0; d < 1200; d += 3) {
    assert.ok(patina(d) >= last)
    last = patina(d)
  }
  assert.deepEqual([0, 29, 30, 364, 365, 1094, 1095].map(stage), [0, 0, 1, 1, 2, 2, 3])
  assert.deepEqual(yd(402), [1, 37])
})

test('direct drive: the walnut follows a finger at 1.5 laps a second, lagging a little', () => {
  const p: Pair = { phi: 0, w: 0 }
  const rate = 1.5 * Math.PI * 2
  let t = 0
  for (; t < 3; t += STEP) stepDirect(p, rate * t, STEP)
  near(p.w, rate, 0.2, 'rate')
  const lag = wrap(rate * t - p.phi)
  near(lag, 0.1 * rate, 0.02, 'steady lag is 18/180 of the rate') // 54 degrees at 1.5 laps a second
  // a very fast finger is limited to 14 rad/s
  for (let i = 0; i < 2000; i++) stepDirect(p, p.phi + 3, STEP)
  near(p.w, W_MAX, 1e-9, 'limit')
})
