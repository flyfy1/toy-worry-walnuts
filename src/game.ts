// Worry Walnuts / 盘它: a pair of collector's walnuts in a wooden dish on a stone chess table in the park.
// Circle a finger and the two chase each other round; let go and they coast. One lap is one day; the
// patina the days buy is kept on the device. Table: Canvas 2D (table.ts). Walnuts: one WebGL pass (gl.ts),
// or the same maths on the CPU (cpu.ts, lazy) without WebGL.
import { bakeInfo, makeNuts, type NutState, type Nuts } from './gl'
import { type Quat, TAU, W_MAX, patina, qmat, qnorm, roll, stepCoast, stepDirect, stepRemote, wrap } from './model'
import { type Baked, type Scene, bakeTable, drawTable, leafOffset } from './table'
import { live } from './share'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')

// ?seed=<n> makes every random choice repeatable (dev, and the gate stills)
if (Q.has('seed') && (import.meta.env.DEV || SHOT)) {
  let a = Number(Q.get('seed')) >>> 0 || 1
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export type Hooks = {
  onReady(info: { gl: boolean }): void
  onDays(days: number): void
  onFirst(): void
}

/** a rotation whose object y (the tip) points along `y` and whose object x (the seam's normal) is as near `x` as it can be */
function qBasis(x: number[], y: number[]): Quat {
  const n = (v: number[]) => {
    const l = Math.hypot(v[0], v[1], v[2])
    return v.map((c) => c / l)
  }
  const Y = n(y)
  const d = x[0] * Y[0] + x[1] * Y[1] + x[2] * Y[2]
  const X = n([x[0] - d * Y[0], x[1] - d * Y[1], x[2] - d * Y[2]])
  const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]]
  // matrix columns X, Y, Z -> quaternion
  const [m00, m11, m22] = [X[0], Y[1], Z[2]]
  const tr = m00 + m11 + m22
  let q: Quat
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2
    q = [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, 0.25 * s]
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2
    q = [0.25 * s, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2
    q = [(Y[0] + X[1]) / s, 0.25 * s, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2
    q = [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, 0.25 * s, (X[1] - Y[0]) / s]
  }
  return qnorm(q)
}

/** the pose the stills use (world: x right, y up the screen, z toward the viewer). Nut 0: lying on its
 *  side, tip up-left and a little toward us, the seam a curve just off the middle. Nut 1: tip down-right,
 *  turned further, so its seam runs near the edge. */
function pose(i: number): Quat {
  return i === 0 ? qBasis([0.62, 0.42, 0.62], [-0.58, 0.72, 0.3]) : qBasis([-0.3, -0.2, 0.93], [0.7, -0.55, 0.42])
}

export function startGame(table: HTMLCanvasElement, nutCanvas: HTMLCanvasElement, hooks: Hooks) {
  // the map's size: 1024 x 512 unless the nut is drawn very large (desktop zoom, the 4x stills)
  const Rdev = 58 * Math.min(innerWidth / 390, innerHeight / 844) * Math.min(devicePixelRatio || 1, 8)
  let nuts: Nuts | null = Q.get('nogl') === '1' ? null : makeNuts(nutCanvas, Rdev * Math.PI * 2 > 1400 ? 2048 : 1024)
  const scene: Scene = { w: 0, h: 0, dpr: 1, s: 1, cx: 0, cy: 0, R: 58, days: 0, t: 0, reduced: REDUCED }
  const tctx = table.getContext('2d', { alpha: false })!
  // without WebGL: the same maths on the CPU, at half resolution (a lazy chunk)
  let cpu: { draw(ctx: CanvasRenderingContext2D, s: NutState, bx: number, by: number, size: number, dpr: number): void } | null = null
  const cpuReady = nuts ? Promise.resolve() : import('./cpu').then((m) => void (cpu = m.makeCpuNuts())).catch(() => {})
  let bg: Baked | null = null
  // the walnut canvas covers the dish only (about a quarter of the screen)
  const box = { x: 0, y: 0, size: 0 }

  const st = {
    phi: -0.6,
    w: 0,
    q: [pose(0), pose(1)] as [Quat, Quat],
    days: Number(Q.get('days') ?? 0) || 0,
    chips: [new Float32Array(15), new Float32Array(15)] as [Float32Array, Float32Array],
    heal: 0,
  }
  const mats = new Float32Array(18)
  const ns: NutState = { c: [[0, 0], [0, 0]], R: 58, m: mats, p: 0, chips: st.chips, heal: 0 }

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, SHOT ? 8 : 2)
    const W = window.innerWidth
    const H = window.innerHeight
    table.width = Math.round(W * dpr)
    table.height = Math.round(H * dpr)
    table.style.width = W + 'px'
    table.style.height = H + 'px'
    const s = Math.min(W / 390, H / 844) * (W > H * 1.1 ? 1.05 : 1)
    Object.assign(scene, { w: W, h: H, dpr, s, cx: W / 2, cy: H / 2 + 18 * s, R: 58 * s })
    box.size = Math.ceil(176 * 2 * s)
    box.x = Math.round(scene.cx - box.size / 2)
    box.y = Math.round(scene.cy - box.size / 2)
    nutCanvas.style.left = box.x + 'px'
    nutCanvas.style.top = box.y + 'px'
    nutCanvas.style.width = box.size + 'px'
    nutCanvas.style.height = box.size + 'px'
    nuts?.resize(box.size, box.size, dpr)
    bg = bakeTable(scene)
    nuts?.setLeaf(bg.leaf.c)
  }
  resize()
  window.addEventListener('resize', resize)

  const render = () => {
    drawTable(tctx, scene, bg!)
    const R = scene.R
    for (let i = 0; i < 2; i++) {
      const sg = i === 0 ? 1 : -1
      ns.c[i][0] = scene.cx - box.x + sg * R * Math.cos(st.phi)
      ns.c[i][1] = scene.cy - box.y + sg * R * Math.sin(st.phi)
      qmat(st.q[i], mats, i * 9)
    }
    ns.R = R
    ns.p = patina(st.days)
    ns.heal = st.heal
    if (nuts && bg) {
      // the leaf light's patch canvas, mapped onto the walnut canvas (GL: y up, device px)
      const [ox, oy] = leafOffset(scene, bg)
      const LW = bg.leaf.c.width / scene.dpr
      const LH = bg.leaf.c.height / scene.dpr
      const k = 1 / scene.dpr
      nuts.setLeafT(k / LW, k / LH, (box.x - ox) / LW, 1 - (box.y - oy + box.size) / LH)
    }
    nuts?.draw(ns)
    cpu?.draw(tctx, ns, box.x, box.y, box.size, scene.dpr)
  }

  // ---------- input (phase 1: direct and remote drive, coasting) ----------
  let finger: { id: number; mode: 'direct' | 'remote'; x: number; y: number; t: number; head: number; rate: number } | null = null
  let first = true
  const local = (e: PointerEvent) => [e.clientX, e.clientY] as const
  const onDown = (e: PointerEvent) => {
    if (finger || SHOT) return
    const [x, y] = local(e)
    const d = Math.hypot(x - scene.cx, y - scene.cy)
    finger = { id: e.pointerId, mode: d < 170 * scene.s ? 'direct' : 'remote', x, y, t: e.timeStamp, head: NaN, rate: 0 }
    if (finger.mode === 'direct') {
      // take the nearer walnut: its target angle is the finger's angle (offset by π for the second)
      const a = Math.atan2(y - scene.cy, x - scene.cx)
      const d0 = Math.abs(wrap(a - st.phi))
      grabOff = d0 < Math.PI / 2 ? 0 : Math.PI
    }
    if (first) {
      first = false
      hooks.onFirst()
    }
  }
  let grabOff = 0
  const onMove = (e: PointerEvent) => {
    if (!finger || e.pointerId !== finger.id) return
    const [x, y] = local(e)
    const dt = Math.max(1, e.timeStamp - finger.t) / 1000
    const vx = (x - finger.x) / dt
    const vy = (y - finger.y) / dt
    const sp = Math.hypot(vx, vy) / scene.s
    if (sp > 60) {
      const h = Math.atan2(vy, vx)
      if (!Number.isNaN(finger.head)) {
        const r = wrap(h - finger.head) / dt
        const k = Math.min(1, dt / 0.09)
        finger.rate += (r - finger.rate) * k
      }
      finger.head = h
    }
    finger.x = x
    finger.y = y
    finger.t = e.timeStamp
  }
  const onUp = (e: PointerEvent) => {
    if (finger && e.pointerId === finger.id) finger = null
  }
  table.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)

  const step = (dt: number) => {
    const n = Math.max(1, Math.ceil(dt / (1 / 240)))
    const h = dt / n
    for (let i = 0; i < n; i++) {
      const before = st.phi
      if (finger?.mode === 'direct') {
        const d = Math.hypot(finger.x - scene.cx, finger.y - scene.cy)
        if (d > 30 * scene.s) stepDirect(st, Math.atan2(finger.y - scene.cy, finger.x - scene.cx) + grabOff, h)
        else stepCoast(st, h)
      } else if (finger) stepRemote(st, finger.rate, h)
      else stepCoast(st, h)
      const dphi = st.phi - before
      if (dphi) {
        roll(st.q, st.phi, dphi)
        st.days += Math.abs(dphi) / TAU
      }
    }
    if (Math.abs(st.w) > W_MAX) st.w = Math.sign(st.w) * W_MAX
  }

  let raf = 0
  let last = performance.now()
  const loop = (now: number) => {
    const dt = Math.min(0.033, (now - last) / 1000)
    last = now
    scene.t = now / 1000
    step(dt)
    scene.days = st.days
    render()
    hooks.onDays(st.days)
    raf = requestAnimationFrame(loop)
  }

  /** the peak's picture: the dish, square, drawn and copied in the same frame (the WebGL buffer is not kept) */
  function snapshot() {
    render()
    const d = scene.dpr
    const half = 150 * scene.s
    const x0 = Math.max(0, scene.cx - half)
    const y0 = Math.max(0, scene.cy - half)
    const w = Math.min(scene.w - x0, half * 2)
    const h = Math.min(scene.h - y0, half * 2)
    const c = document.createElement('canvas')
    c.width = Math.round(w * d)
    c.height = Math.round(h * d)
    const x = c.getContext('2d')!
    x.drawImage(table, x0 * d, y0 * d, w * d, h * d, 0, 0, c.width, c.height)
    if (nuts) x.drawImage(nutCanvas, (box.x - x0) * d, (box.y - y0) * d, box.size * d, box.size * d)
    return c
  }
  live.snap = snapshot

  // ---------- scripted stills (?shot=) ----------
  function runShot(name: string) {
    const fixed: Record<string, number> = { raw: 0, d30: 30, d365: 365, d1095: 1095, chip: 365, card: 365, turn: 0 }
    if (!Q.has('days')) st.days = fixed[name] ?? 0
    if (name === 'chip') {
      // a crater on the upper-left shoulder of the first walnut, facing the viewer
      const m = qmat(st.q[0], new Float32Array(9))
      // world direction toward the viewer and up-left, mapped into the object frame (transpose)
      const wd = [-0.35, 0.3, 0.89]
      for (let k = 0; k < 3; k++) st.chips[0][k] = m[k * 3] * wd[0] + m[k * 3 + 1] * wd[1] + m[k * 3 + 2] * wd[2]
    }
    if (name === 'turn') {
      // frame n (0, 1, 2) of the pair turning at 8 rad/s, 50 ms apart
      const f = Number(Q.get('f') ?? 0)
      st.w = 8
      const dphi = 8 * 0.05 * f
      const steps = 40
      for (let k = 0; k < steps; k++) {
        st.phi += dphi / steps
        roll(st.q, st.phi, dphi / steps)
      }
    }
    scene.days = st.days
    scene.t = 0
    render()
    hooks.onDays(st.days)
    requestAnimationFrame(() => requestAnimationFrame(() => hooks.onReady({ gl: !!nuts })))
  }

  if (SHOT) void cpuReady.then(() => runShot(SHOT))
  else {
    raf = requestAnimationFrame(loop)
    hooks.onReady({ gl: !!nuts })
  }
  if (import.meta.env.DEV) (window as unknown as { __pan: unknown }).__pan = { st, baked: bakeInfo }

  return {
    dispose() {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      table.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      nuts?.dispose()
      nuts = null
    },
  }
}
