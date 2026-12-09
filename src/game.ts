// Worry Walnuts / 盘它: a pair of collector's walnuts in a wooden dish on a stone chess table in the park.
// Circle a finger and the two chase each other round; let go and they coast. One lap is one day; the
// patina the days buy is kept on the device. Table: Canvas 2D (table.ts). Walnuts: one WebGL pass (gl.ts),
// or the same maths on the CPU (cpu.ts, lazy) without WebGL.
import { bakeInfo, makeNuts, type NutState, type Nuts } from './gl'
import { type Quat, TAU, W_MAX, chipHeal, patina, qmat, qnorm, roll, stage, stepCoast, stepDirect, stepRemote, wrap } from './model'
import { type Baked, type Scene, bakeTable, drawTable, leafOffset } from './table'
import { landing, live, offer, sharePeak, store as shareStore } from './share'
import { act, track } from './analytics'
import { haptic } from './engine/juice'
import { sound } from './sound'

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
  /** a line (spec section 5): its strings.ts key, variables, and how long it shows */
  onLine(key: string, vars: Record<string, number>, ms: number): void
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

/** the device's own record (localStorage); a shot or ?days= never writes */
const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v)
    } catch {
      /* private mode */
    }
  },
}
const today = () => Math.floor(Date.now() / 864e5)

/** A recipient's challenge (?y=<whole days>), parsed here so the main bundle need not load cards.ts. */
export function rivalDays(): number | null {
  if (!landing.recipient) return null
  const m = /^\d{1,5}$/.exec(new URLSearchParams(location.search).get('y') || '')
  return m ? Number(m[0]) : null
}

/** lines that show once per device (bit numbers in pan.lines) */
const ONCE = { l7: 0, s1: 1, s2: 2, s3: 3, fast: 4, crack: 5, d100: 6 } as const

type Chip = { i: number; d: [number, number, number]; at: number }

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

  const SAVE = !SHOT && !Q.has('days')
  const saved = SAVE ? Number(store.get('pan.days')) || 0 : 0
  let chipList: Chip[] = []
  if (SAVE) {
    try {
      chipList = (JSON.parse(store.get('pan.chips') || '[]') as Chip[]).filter((c) => c && (c.i === 0 || c.i === 1) && Array.isArray(c.d)).slice(0, 5)
    } catch {
      chipList = []
    }
  }
  let lines = SAVE ? Number(store.get('pan.lines')) || 0 : 0
  let first0 = SAVE ? Number(store.get('pan.first')) || 0 : 0
  if (SAVE && !first0) store.set('pan.first', String((first0 = today())))
  const visits = SAVE ? (Number(store.get('pan.visits')) || 0) + 1 : 1
  if (SAVE) store.set('pan.visits', String(visits))

  const st = {
    phi: -0.6,
    w: 0,
    q: [pose(0), pose(1)] as [Quat, Quat],
    days: Q.has('days') ? Number(Q.get('days')) || 0 : saved,
    chips: [new Float32Array(15), new Float32Array(15)] as [Float32Array, Float32Array],
    heal: 0,
  }
  const loadChips = () => {
    st.chips[0].fill(0)
    st.chips[1].fill(0)
    const n = [0, 0]
    let latest = -1
    for (const c of chipList) {
      const k = n[c.i]++
      st.chips[c.i].set(c.d, k * 3)
      latest = Math.max(latest, c.at)
    }
    st.heal = latest >= 0 ? chipHeal(st.days - latest) : 0
  }
  loadChips()
  const mats = new Float32Array(18)
  const ns: NutState = { c: [[0, 0], [0, 0]], R: 58, m: mats, p: 0, chips: st.chips, heal: 0 }
  // the walnut canvas's own pixel ratio: drops to 1 if frames stay slow (spec section 3, budget)
  let nutDpr = 1
  let dropped = false

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, SHOT ? 8 : 2)
    const W = window.innerWidth
    const H = window.innerHeight
    table.width = Math.round(W * dpr)
    table.height = Math.round(H * dpr)
    table.style.width = W + 'px'
    table.style.height = H + 'px'
    const s = SHOT === 'og' ? H / 400 : Math.min(W / 390, H / 844) * (W > H * 1.1 ? 1.05 : 1)
    Object.assign(scene, { w: W, h: H, dpr, s, cx: SHOT === 'og' ? W * 0.69 : W / 2, cy: SHOT === 'og' ? H / 2 : H / 2 + 18 * s, R: 58 * s })
    box.size = Math.ceil(176 * 2 * s)
    box.x = Math.round(scene.cx - box.size / 2)
    box.y = Math.round(scene.cy - box.size / 2)
    nutCanvas.style.left = box.x + 'px'
    nutCanvas.style.top = box.y + 'px'
    nutCanvas.style.width = box.size + 'px'
    nutCanvas.style.height = box.size + 'px'
    nutDpr = dropped ? 1 : dpr
    nuts?.resize(box.size, box.size, nutDpr)
    bg = bakeTable(scene)
    nuts?.setLeaf(bg.leaf.c)
  }
  resize()
  window.addEventListener('resize', resize)

  // the pair's knock on the rim (a bump) and a jiggle from a tap on the dish, in CSS px
  const jolt = { x: 0, y: 0, t0: -1e9, amp: 0, ms: 150 }
  const render = (now = 0) => {
    drawTable(tctx, scene, bg!)
    const R = scene.R
    const k = (now - jolt.t0) / jolt.ms
    const j = k >= 0 && k < 1 ? Math.sin(Math.PI * k) * jolt.amp * scene.s : 0
    for (let i = 0; i < 2; i++) {
      const sg = i === 0 ? 1 : -1
      ns.c[i][0] = scene.cx - box.x + sg * R * Math.cos(st.phi) + jolt.x * j
      ns.c[i][1] = scene.cy - box.y + sg * R * Math.sin(st.phi) + jolt.y * j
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
      const kk = 1 / nutDpr
      nuts.setLeafT(kk / LW, kk / LH, (box.x - ox) / LW, 1 - (box.y - oy + box.size) / LH)
    }
    nuts?.draw(ns)
    cpu?.draw(tctx, ns, box.x, box.y, box.size, scene.dpr)
  }

  const nutAt = (i: number): [number, number] => {
    const sg = i === 0 ? 1 : -1
    return [scene.cx + sg * scene.R * Math.cos(st.phi), scene.cy + sg * scene.R * Math.sin(st.phi)]
  }
  const line = (key: string, vars: Record<string, number> = {}, ms = 3400) => hooks.onLine(key, vars, ms)
  const once = (bit: number) => {
    if (lines & (1 << bit)) return false
    lines |= 1 << bit
    if (SAVE) store.set('pan.lines', String(lines))
    return true
  }

  // ---------- input: direct (on the dish) and remote (anywhere else) drive; taps; the crack attempt ----------
  type Finger = { id: number; mode: 'direct' | 'remote'; x: number; y: number; t: number; head: number; rate: number; x0: number; y0: number; t0: number; still: number; nut: number; cracked: boolean }
  let finger: Finger | null = null
  let first = true
  let grabOff = 0
  /** this press, since the last check: how far the finger's path has turned and how far the pair has (rad) */
  let headTurn = 0
  let pairTurn = 0
  const onDown = (e: PointerEvent) => {
    if (finger || SHOT) return
    sound.unlock()
    const x = e.clientX
    const y = e.clientY
    const d = Math.hypot(x - scene.cx, y - scene.cy)
    const t = performance.now()
    finger = { id: e.pointerId, mode: d < 170 * scene.s ? 'direct' : 'remote', x, y, t, head: NaN, rate: 0, x0: x, y0: y, t0: t, still: t, nut: -1, cracked: false }
    headTurn = pairTurn = 0
    if (finger.mode === 'direct') {
      // take the nearer walnut: its target angle is the finger's angle (offset by π for the second)
      const a = Math.atan2(y - scene.cy, x - scene.cx)
      grabOff = Math.abs(wrap(a - st.phi)) < Math.PI / 2 ? 0 : Math.PI
      for (let i = 0; i < 2; i++) {
        const [nx, ny] = nutAt(i)
        if (Math.hypot(x - nx, y - ny) < scene.R * 1.05) finger.nut = i
      }
    }
    if (first) {
      first = false
      hooks.onFirst()
      track('play_start')
    }
  }
  const onMove = (e: PointerEvent) => {
    if (!finger || e.pointerId !== finger.id) return
    const x = e.clientX
    const y = e.clientY
    const t = performance.now()
    const dt = Math.max(1, t - finger.t) / 1000
    const vx = (x - finger.x) / dt
    const vy = (y - finger.y) / dt
    const sp = Math.hypot(vx, vy) / scene.s
    if (sp > 60) {
      const h = Math.atan2(vy, vx)
      if (!Number.isNaN(finger.head)) {
        const dh = wrap(h - finger.head)
        const r = dh / dt
        finger.rate += (r - finger.rate) * Math.min(1, dt / 0.09)
        // what the path itself has turned (only while it moves: a finger held still turns nothing)
        if (finger.mode === 'direct') headTurn += dh
      }
      finger.head = h
    } else if (sp < 20) finger.rate *= 0.8
    if (Math.hypot(x - finger.x, y - finger.y) > 1.5) finger.still = t
    finger.x = x
    finger.y = y
    finger.t = t
  }
  const onUp = (e: PointerEvent) => {
    if (!finger || e.pointerId !== finger.id) return
    const f = finger
    finger = null
    const t = performance.now()
    // a release above 13 rad/s knocks the rim
    if (Math.abs(st.w) > 13) bump(t)
    // a short tap on the rim or the dish floor away from the walnuts: a knuckle on porcelain
    if (t - f.t0 < 250 && Math.hypot(f.x - f.x0, f.y - f.y0) < 8 && f.mode === 'direct' && f.nut < 0) {
      const away = [0, 1].every((i) => {
        const [nx, ny] = nutAt(i)
        return Math.hypot(f.x - nx, f.y - ny) > scene.R * 1.15
      })
      if (away) {
        sound.dish()
        haptic(4)
        jolt.x = (Math.random() - 0.5) * 2
        jolt.y = (Math.random() - 0.5) * 2
        jolt.t0 = t
        jolt.amp = 2
        jolt.ms = 120
        const at = [f.x, f.y] as const
        offer('pan', 'dish', () => at)
      }
    }
  }
  table.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)

  // ---------- bumps and chips (spec section 3) ----------
  const hist: [number, number][] = [] // [ms, driven ω]
  let lastBump = -1e9
  function bump(t: number) {
    if (t - lastBump < 400) return
    lastBump = t
    // the pair swings out toward the leading walnut's side and knocks the rim
    const lead = st.w >= 0 ? 0 : 1
    const [nx, ny] = nutAt(lead)
    const dx = nx - scene.cx
    const dy = ny - scene.cy
    const l = Math.hypot(dx, dy) || 1
    jolt.x = dx / l
    jolt.y = dy / l
    jolt.t0 = t
    jolt.amp = 4
    jolt.ms = 150
    act('bump')
    const firstBump = SAVE ? !store.get('pan.bumped') : chipList.length === 0
    if (SAVE) store.set('pan.bumped', '1')
    const chip = chipList.length < 5 && (firstBump || Math.random() < 0.25)
    const p = patina(st.days)
    if (chip) {
      // the crater faces the rim, tipped a little up toward the viewer: world (dx, -dy) is the outward side
      const wx = (dx / l) * 0.8
      const wy = (-dy / l) * 0.8
      const wz = 0.6
      const m = qmat(st.q[lead], new Float32Array(9))
      const d: [number, number, number] = [0, 1, 2].map((k) => m[k * 3] * wx + m[k * 3 + 1] * wy + m[k * 3 + 2] * wz) as [number, number, number]
      chipList.push({ i: lead, d, at: Math.floor(st.days) })
      if (SAVE) store.set('pan.chips', JSON.stringify(chipList))
      loadChips()
      sound.chip(p)
      haptic([0, 16, 40, 8])
      line(chipList.length === 1 ? 'pan_chip1' : 'pan_chip', {}, 3000)
    } else {
      sound.bump(p)
      haptic(16)
    }
    track('bump', { chip: chip ? 1 : 0, n: chipList.length })
  }

  // ---------- days, stages, lines, peaks ----------
  let lapAcc = 0
  let lapsVisit = 0
  let fastFor = 0
  let fastSent = false
  const stageOf = () => stage(st.days)
  let lastStage = stageOf()
  const peak = () => {
    const d = Math.floor(st.days)
    const data = { d, g: stageOf(), c: chipList.length, r: Math.max(0, today() - (first0 || today())) }
    live.data = () => data
    sharePeak('pan', { snap: snapshot(), data })
  }
  function onLap() {
    lapsVisit++
    act('lap')
    if (SAVE) store.set('pan.days', st.days.toFixed(3))
    const d = Math.floor(st.days)
    const g = stageOf()
    if (g > lastStage) {
      lastStage = g
      sound.stage(patina(st.days))
      haptic(30)
      track('patina', { stage: g, days: d, visits })
      if (once([ONCE.s1, ONCE.s2, ONCE.s3][g - 1])) line(`pan_s${g}`, {}, 4200)
      peak()
    } else if (d >= 7 && once(ONCE.l7)) {
      line('pan_l7', {}, 4200)
      peak()
    } else if (d >= 100 && once(ONCE.d100)) line('pan_d100', {}, 4200)
    // keep the card's numbers (and the ?y= link) current between peaks; the sheet redraws with the peak's picture
    const data = { d, g, c: chipList.length, r: Math.max(0, today() - (first0 || today())) }
    live.data = () => data
    if (shareStore.peak && shareStore.toy === 'pan' && shareStore.peak.data.d !== d) shareStore.peak = { snap: shareStore.peak.snap, data }
  }

  const step = (dt: number, now: number) => {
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
      // A small circle drawn near the dish but not round its middle (beside the walnuts, so the finger does not
      // hide them) only rocked the pair: the finger's angle about the centre barely moves. When the finger's path
      // has turned half a circle and the pair has followed less than 40% of it, the press becomes a remote one.
      if (finger?.mode === 'direct') {
        pairTurn += dphi
        if (Math.abs(headTurn) > Math.PI) {
          if (Math.abs(pairTurn) < 0.4 * Math.abs(headTurn)) finger.mode = 'remote'
          headTurn = pairTurn = 0
        }
      }
      if (dphi) {
        roll(st.q, st.phi, dphi)
        st.days += Math.abs(dphi) / TAU
        lapAcc += Math.abs(dphi)
        if (lapAcc >= TAU) {
          lapAcc -= TAU
          onLap()
        }
      }
    }
    if (Math.abs(st.w) > W_MAX) st.w = Math.sign(st.w) * W_MAX
    // a bump: the driven rate flips sign by 10 rad/s or more inside 120 ms
    if (finger) {
      hist.push([now, st.w])
      while (hist.length && now - hist[0][0] > 120) hist.shift()
      for (const [, w] of hist) if (Math.sign(w) !== Math.sign(st.w) && Math.abs(w - st.w) >= 10) {
        bump(now)
        hist.length = 0
        break
      }
    } else hist.length = 0
    // too fast: above 12 rad/s for 2 s
    fastFor = Math.abs(st.w) > 12 ? fastFor + dt : 0
    if (fastFor > 2) {
      fastFor = -1e9
      if (once(ONCE.fast)) line('pan_fast', {}, 3800)
      if (!fastSent) {
        fastSent = true
        track('too_fast')
      }
    }
    // the crack attempt: a finger pressed on a walnut and held still for 1.2 s
    if (finger && finger.nut >= 0 && !finger.cracked && now - finger.still > 1200 && Math.abs(st.w) < 1.5) {
      finger.cracked = true
      sound.creak()
      haptic(20)
      act('crack')
      const show = once(ONCE.crack)
      if (show) line('pan_crack', {}, 2600)
      const i = finger.nut
      offer('pan', 'crack', () => {
        const [x, y] = nutAt(i)
        return [x, y - scene.R * 1.1]
      }, show ? 2600 : 0)
    }
  }

  // ---------- sound: clicks while rolling, the rub, birds ----------
  let clickIn = 0
  let clicks = 0
  let chirpAt = performance.now() + 4000 + Math.random() * 5000
  const sounds = (dt: number, now: number) => {
    const w = Math.abs(st.w)
    sound.rub(w)
    if (w > 0.3) {
      clickIn -= dt
      if (clickIn <= 0) {
        clickIn = (1 / (3 + 2.2 * w)) * (0.6 + Math.random() * 0.8)
        sound.click(patina(st.days))
        if (finger && ++clicks % 4 === 0) haptic(3)
      }
    }
    if (now > chirpAt) {
      chirpAt = now + 4000 + Math.random() * 5000
      sound.chirp()
    }
  }

  // ---------- frame budget: above 20 ms for 1.5 s, the walnut canvas drops to a pixel ratio of 1 ----------
  let slowFor = 0
  const budget = (ms: number) => {
    if (dropped || !nuts || nutDpr <= 1) return
    slowFor = ms > 20 ? slowFor + ms : 0
    if (slowFor > 1500) {
      dropped = true
      resize()
    }
  }

  let raf = 0
  let last = performance.now()
  const loop = (now: number) => {
    const ms = now - last
    const dt = Math.min(0.033, ms / 1000)
    last = now
    scene.t = now / 1000
    step(dt, now)
    scene.days = st.days
    render(now)
    sounds(dt, now)
    budget(ms)
    hooks.onDays(st.days)
    raf = requestAnimationFrame(loop)
  }

  // session_pan: on leaving, once per new count
  let sentLaps = -1
  const onVis = () => {
    if (document.visibilityState !== 'hidden' || SHOT) return
    if (SAVE) store.set('pan.days', st.days.toFixed(3))
    if (lapsVisit !== sentLaps) {
      sentLaps = lapsVisit
      track('session_pan', { laps: lapsVisit, days: Math.floor(st.days) })
    }
  }
  document.addEventListener('visibilitychange', onVis)

  /** the peak's picture: the dish, square, drawn and copied in the same frame (the WebGL buffer is not kept) */
  function snapshot() {
    render(performance.now())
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
  live.data = () => ({ d: Math.floor(st.days), g: stageOf(), c: chipList.length, r: Math.max(0, today() - (first0 || today())) })

  // ---------- scripted stills (?shot=) ----------
  function runShot(name: string) {
    const fixed: Record<string, number> = { raw: 0, d30: 30, d365: 365, d1095: 1095, chip: 365, card: 365, turn: 0, og: 400 }
    if (!Q.has('days')) st.days = fixed[name] ?? 0
    if (name === 'chip') {
      // a crater on the upper-left shoulder of the first walnut, facing the viewer
      const m = qmat(st.q[0], new Float32Array(9))
      const wd = [-0.35, 0.3, 0.89]
      chipList = [{ i: 0, d: [0, 1, 2].map((k) => m[k * 3] * wd[0] + m[k * 3 + 1] * wd[1] + m[k * 3 + 2] * wd[2]) as [number, number, number], at: 365 }]
      loadChips()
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
    // a recipient's challenge: someone else's count, and how it compares
    const rv = rivalDays()
    if (rv !== null) {
      const [y, d] = [Math.floor(rv / 365), rv % 365]
      setTimeout(() => line(st.days > rv ? 'pan_rival_more' : 'pan_rival', { y, d }, 5200), 900)
    }
  }
  if (import.meta.env.DEV) (window as unknown as { __pan: unknown }).__pan = { st, baked: bakeInfo, bump: () => bump(performance.now()), chips: () => chipList }

  return {
    dispose() {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      table.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.removeEventListener('visibilitychange', onVis)
      nuts?.dispose()
      nuts = null
    },
  }
}
