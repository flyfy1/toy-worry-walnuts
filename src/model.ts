// Worry Walnuts' numbers (spec section 3), pure so they can be tested: the pair angle and its rate,
// the coast after release, the day count and the patina it buys. No DOM here.

export const TAU = Math.PI * 2
export const W_MAX = 14 // rad/s, 2.2 laps a second
export const STEP = 1 / 240 // fixed physics step, s

/** wrap an angle difference to (-π, π] */
export function wrap(a: number) {
  a = (a + Math.PI) % TAU
  if (a < 0) a += TAU
  return a - Math.PI
}

export type Pair = { phi: number; w: number }

const clampW = (w: number) => Math.max(-W_MAX, Math.min(W_MAX, w))

/** direct drive: the taken walnut is pulled toward the finger's angle (a damped spring on φ) */
export function stepDirect(p: Pair, target: number, dt: number) {
  const a = 180 * wrap(target - p.phi) - 18 * p.w
  p.w = clampW(p.w + a * dt)
  p.phi += p.w * dt
}

/** remote drive: ω follows the finger's turning rate */
export function stepRemote(p: Pair, wTarget: number, dt: number) {
  p.w = clampW(p.w + (clampW(wTarget) - p.w) * Math.min(1, dt * 12))
  p.phi += p.w * dt
}

/** released: ω' = -0.5 ω - 0.4 sign(ω); stops dead rather than reversing */
export function stepCoast(p: Pair, dt: number) {
  if (p.w === 0) return
  const s = Math.sign(p.w)
  const w = p.w + (-0.5 * p.w - 0.4 * s) * dt
  p.w = Math.sign(w) === s ? w : 0
  p.phi += p.w * dt
}

/** coast from ω0 until stopped: [seconds, laps] (the spec's table) */
export function coast(w0: number): [number, number] {
  const p: Pair = { phi: 0, w: w0 }
  let t = 0
  while (p.w !== 0 && t < 60) {
    stepCoast(p, STEP)
    t += STEP
  }
  return [t, Math.abs(p.phi) / TAU]
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

/** patina 0..1 from days (laps) */
export function patina(d: number) {
  return 0.25 * Math.min(1, d / 30) + 0.35 * clamp01((d - 30) / 335) + 0.4 * clamp01((d - 365) / 730)
}

/** 0 白茬 Raw, 1 上色 Coloured, 2 挂瓷 Glazed, 3 玉化 Jade */
export function stage(d: number) {
  return d >= 1095 ? 3 : d >= 365 ? 2 : d >= 30 ? 1 : 0
}

/** whole days as years (365 laps) and days */
export function yd(d: number): [number, number] {
  const n = Math.floor(d)
  return [Math.floor(n / 365), n % 365]
}

/** a chip regains half its colour over 200 days after it happened: 0 = raw, 0.5 = at most */
export function chipHeal(daysSince: number) {
  return 0.5 * clamp01(daysSince / 200)
}

// ---------- orientation: a unit quaternion [x, y, z, w] per walnut ----------
export type Quat = [number, number, number, number]

export function qmul(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ]
}

export function qaxis(x: number, y: number, z: number, ang: number): Quat {
  const l = Math.hypot(x, y, z) || 1
  const s = Math.sin(ang / 2) / l
  return [x * s, y * s, z * s, Math.cos(ang / 2)]
}

export function qnorm(q: Quat): Quat {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]
}

/** column-major 3x3 rotation (object -> world), as WebGL's uniformMatrix3fv wants */
export function qmat(q: Quat, out: Float32Array, o = 0) {
  const [x, y, z, w] = q
  out[o] = 1 - 2 * (y * y + z * z)
  out[o + 1] = 2 * (x * y + z * w)
  out[o + 2] = 2 * (x * z - y * w)
  out[o + 3] = 2 * (x * y - z * w)
  out[o + 4] = 1 - 2 * (x * x + z * z)
  out[o + 5] = 2 * (y * z + x * w)
  out[o + 6] = 2 * (x * z + y * w)
  out[o + 7] = 2 * (y * z - x * w)
  out[o + 8] = 1 - 2 * (x * x + y * y)
  return out
}

/**
 * Roll both walnuts for a change dφ of the pair angle (spec section 3). World frame: x right,
 * y up the screen, z toward the viewer. Each centre moves along the tangent of its orbit; it turns
 * by dφ about the horizontal axis at right angles to that motion (rolling on the dish), and by
 * -0.5 dφ about the vertical axis (the two rub like gears, with slip).
 */
export function roll(q: [Quat, Quat], phi: number, dphi: number) {
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? 1 : -1
    // centre = C + s R (cos φ, sin φ) in screen terms; screen y is down, world y is up
    const tx = -s * Math.sin(phi)
    const ty = -s * Math.cos(phi) // d/dφ of s(cos φ, -sin φ) in world coords
    // rolling on a floor below (−z): axis = up × motion = (0,0,1) × (tx, ty, 0) = (−ty, tx, 0)
    const r = qaxis(-ty, tx, 0, dphi)
    const g = qaxis(0, 0, 1, -0.5 * dphi)
    q[i] = qnorm(qmul(g, qmul(r, q[i])))
  }
}
