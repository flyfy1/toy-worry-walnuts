// The park (spec section 4): a granite chess table seen from straight above, a turned rosewood dish,
// a steel thermos of goji tea with its lid, the corner of a newspaper, and the shadow of a bird cage.
// Sun through leaves: soft bright patches that drift a few px. Canvas 2D; the static parts are baked
// once per size, the light and the cage shadow move.
export type Scene = { w: number; h: number; dpr: number; s: number; cx: number; cy: number; R: number; days: number; t: number; reduced: boolean }

const TAU = Math.PI * 2

/** a small fixed PRNG: the table is the same table for everyone */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

// value noise for the granite's mottling
function vnoise(seed: number) {
  const r = rng(seed)
  const g = new Float32Array(64 * 64).map(() => r())
  return (x: number, y: number) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const fx = x - xi
    const fy = y - yi
    const ux = fx * fx * (3 - 2 * fx)
    const uy = fy * fy * (3 - 2 * fy)
    const at = (i: number, j: number) => g[(j & 63) * 64 + (i & 63)]
    return (at(xi, yi) * (1 - ux) + at(xi + 1, yi) * ux) * (1 - uy) + (at(xi, yi + 1) * (1 - ux) + at(xi + 1, yi + 1) * ux) * uy
  }
}

/** grey granite with speckle, per pixel */
function granite(W: number, H: number, k: number) {
  const c = canvas(W, H)
  const x = c.getContext('2d')!
  const img = x.createImageData(c.width, c.height)
  const d = img.data
  const n1 = vnoise(11)
  const n2 = vnoise(23)
  const r = rng(5)
  for (let j = 0; j < c.height; j++) {
    for (let i = 0; i < c.width; i++) {
      const u = i / k
      const v = j / k
      const m = n1(u / 90, v / 90) * 0.6 + n2(u / 23, v / 23) * 0.4
      let g = 136 + (m - 0.5) * 22
      // speckle: black mica, white feldspar, a few warm grains
      const s = r()
      let rr = g
      let gg = g + 1
      let bb = g + 3
      if (s < 0.05) {
        const t = 40 + r() * 50
        rr = gg = bb = g - t
      } else if (s < 0.085) {
        const t = 30 + r() * 40
        rr = g + t
        gg = g + t
        bb = g + t - 2
      } else if (s < 0.095) {
        rr = g + 18
        gg = g + 6
        bb = g - 4
      } else {
        const t = (r() - 0.5) * 14
        rr += t
        gg += t
        bb += t
      }
      const o = (j * c.width + i) * 4
      d[o] = rr
      d[o + 1] = gg
      d[o + 2] = bb
      d[o + 3] = 255
    }
  }
  x.putImageData(img, 0, 0)
  // grains are smaller than a device pixel on a phone: soften once by drawing down and back up
  return c
}

/** a carved line: a dark groove with a pale lip below it (light from the top left), worn in places */
function groove(x: CanvasRenderingContext2D, pts: [number, number][], s: number, wear: () => number) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i]
    const [bx, by] = pts[i + 1]
    const len = Math.hypot(bx - ax, by - ay)
    const n = Math.max(1, Math.round(len / (14 * s)))
    for (let k = 0; k < n; k++) {
      const t0 = k / n
      const t1 = (k + 1) / n
      const a = 0.55 + 0.45 * wear()
      const p0 = [ax + (bx - ax) * t0, ay + (by - ay) * t0]
      const p1 = [ax + (bx - ax) * t1, ay + (by - ay) * t1]
      x.strokeStyle = `rgba(40,42,46,${0.42 * a})`
      x.lineWidth = 2.6 * s
      x.beginPath()
      x.moveTo(p0[0], p0[1])
      x.lineTo(p1[0], p1[1])
      x.stroke()
      x.strokeStyle = `rgba(235,236,238,${0.2 * a})`
      x.lineWidth = 1.1 * s
      x.beginPath()
      x.moveTo(p0[0] + 1.3 * s, p0[1] + 1.3 * s)
      x.lineTo(p1[0] + 1.3 * s, p1[1] + 1.3 * s)
      x.stroke()
    }
  }
}

/** the carved board of Chinese chess: 9 files, 10 ranks, the river with 楚河 and 漢界 at the edges */
function board(x: CanvasRenderingContext2D, sc: Scene) {
  const s = sc.s
  const g = 64 * s // one square
  const ox = sc.cx - 4 * g
  const riverY = sc.cy + 128 * s // the river's centre line
  const top = riverY - 4.5 * g
  const wear = rng(31)
  const ys = Array.from({ length: 10 }, (_, j) => top + j * g)
  // the outer frame, a double line just outside the board
  const f = 16 * s
  const L = ox - f
  const Rr = ox + 8 * g + f
  const T = ys[0] - f
  const B = ys[9] + f
  groove(x, [[L, T], [Rr, T], [Rr, B], [L, B], [L, T]], s * 1.3, wear)
  // ranks
  for (const y of ys) groove(x, [[ox, y], [ox + 8 * g, y]], s, wear)
  // files: the outer two cross the river, the inner seven stop at it
  for (let i = 0; i < 9; i++) {
    const X = ox + i * g
    if (i === 0 || i === 8) groove(x, [[X, ys[0]], [X, ys[9]]], s, wear)
    else {
      groove(x, [[X, ys[0]], [X, ys[4]]], s, wear)
      groove(x, [[X, ys[5]], [X, ys[9]]], s, wear)
    }
  }
  // the palaces
  groove(x, [[ox + 3 * g, ys[0]], [ox + 5 * g, ys[2]]], s, wear)
  groove(x, [[ox + 5 * g, ys[0]], [ox + 3 * g, ys[2]]], s, wear)
  groove(x, [[ox + 3 * g, ys[7]], [ox + 5 * g, ys[9]]], s, wear)
  groove(x, [[ox + 5 * g, ys[7]], [ox + 3 * g, ys[9]]], s, wear)
  // the little corner marks at the cannons' and soldiers' points
  const mark = (i: number, j: number) => {
    const X = ox + i * g
    const Y = ys[j]
    const a = 5 * s
    const b = 14 * s
    for (const sx of [-1, 1]) {
      if ((i === 0 && sx < 0) || (i === 8 && sx > 0)) continue
      for (const sy of [-1, 1]) {
        groove(x, [[X + sx * b, Y + sy * a], [X + sx * a, Y + sy * a], [X + sx * a, Y + sy * b]], s * 0.8, wear)
      }
    }
  }
  for (const i of [1, 7]) {
    mark(i, 2)
    mark(i, 7)
  }
  for (const i of [0, 2, 4, 6, 8]) {
    mark(i, 3)
    mark(i, 6)
  }
  // 楚河 漢界, carved, at the left and right edges, half off-screen
  const fs = 42 * s
  x.font = `600 ${fs}px "Kaiti SC","STKaiti","KaiTi","Songti SC","Noto Serif SC",serif`
  x.textBaseline = 'middle'
  const ry = (ys[4] + ys[5]) / 2
  const carve = (t: string, X: number, align: CanvasTextAlign) => {
    x.textAlign = align
    x.fillStyle = 'rgba(235,236,238,0.2)'
    x.fillText(t, X + 1.4 * s, ry + 1.4 * s)
    x.fillStyle = 'rgba(40,42,46,0.42)'
    x.fillText(t, X, ry)
  }
  // on a phone the board is wider than the screen and the words sit half off its edges; on a wide screen
  // they stay inside the river, at the board's ends
  carve('楚 河', Math.max(-fs * 0.9, ox + 0.35 * g), 'left')
  carve('漢 界', Math.min(sc.w + fs * 0.9, ox + 7.65 * g), 'right')
}

/** the turned rosewood dish, its shadow and its polished track */
function dish(x: CanvasRenderingContext2D, sc: Scene) {
  const s = sc.s
  const { cx, cy } = sc
  const ri = 156 * s
  const ro = 170 * s
  // shadow on the stone, down and right
  x.save()
  x.fillStyle = 'rgba(20,22,26,0.32)'
  x.filter = `blur(${10 * s}px)`
  x.beginPath()
  x.arc(cx + 9 * s, cy + 12 * s, ro, 0, TAU)
  x.fill()
  x.restore()
  // the rim
  let g = x.createLinearGradient(cx - ro, cy - ro, cx + ro, cy + ro)
  g.addColorStop(0, '#8A4A30')
  g.addColorStop(0.45, '#5E2C1B')
  g.addColorStop(1, '#2E130B')
  x.fillStyle = g
  x.beginPath()
  x.arc(cx, cy, ro, 0, TAU)
  x.fill()
  // turning rings on the rim
  const r = rng(77)
  x.save()
  x.beginPath()
  x.arc(cx, cy, ro, 0, TAU)
  x.arc(cx, cy, ri, 0, TAU, true)
  x.clip()
  for (let k = 0; k < 14; k++) {
    x.strokeStyle = r() < 0.5 ? `rgba(255,210,170,${0.04 + r() * 0.06})` : `rgba(20,6,2,${0.08 + r() * 0.1})`
    x.lineWidth = (0.6 + r()) * s
    x.beginPath()
    x.arc(cx, cy, ri + (ro - ri) * r(), 0, TAU)
    x.stroke()
  }
  // the rim's rounded top: light on the upper left edge, dark on the lower right
  g = x.createRadialGradient(cx - 0.3 * ro, cy - 0.3 * ro, ri * 0.9, cx, cy, ro)
  g.addColorStop(0, 'rgba(255,220,190,0)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.restore()
  x.lineWidth = 2 * s
  x.strokeStyle = 'rgba(255,214,180,0.35)'
  x.beginPath()
  x.arc(cx, cy, ro - 1.2 * s, Math.PI * 0.85, Math.PI * 1.65)
  x.stroke()
  x.strokeStyle = 'rgba(255,214,180,0.18)'
  x.beginPath()
  x.arc(cx, cy, ri + 1 * s, -Math.PI * 0.2, Math.PI * 0.6)
  x.stroke()
  // the floor: dished, darker toward the wall
  x.save()
  x.beginPath()
  x.arc(cx, cy, ri, 0, TAU)
  x.clip()
  g = x.createRadialGradient(cx - 20 * s, cy - 24 * s, 0, cx, cy, ri)
  g.addColorStop(0, '#6A3321')
  g.addColorStop(0.7, '#55271A')
  g.addColorStop(1, '#2C1009')
  x.fillStyle = g
  x.fillRect(cx - ri, cy - ri, ri * 2, ri * 2)
  // grain: long streaks across the dish, wavy, some dark, some pale
  for (let k = 0; k < 90; k++) {
    const y0 = cy - ri + r() * ri * 2
    const dark = r() < 0.7
    x.strokeStyle = dark ? `rgba(25,8,3,${0.05 + r() * 0.12})` : `rgba(200,120,80,${0.03 + r() * 0.05})`
    x.lineWidth = (0.5 + r() * 1.8) * s
    x.beginPath()
    const amp = (2 + r() * 5) * s
    const ph = r() * TAU
    for (let X = cx - ri; X <= cx + ri; X += 6 * s) {
      const Y = y0 + Math.sin((X / s) * 0.018 + ph) * amp + Math.sin((X / s) * 0.05 + ph * 2) * amp * 0.3
      if (X === cx - ri) x.moveTo(X, Y)
      else x.lineTo(X, Y)
    }
    x.stroke()
  }
  // the inner wall's shadow (light from the top left: the wall's shade falls on the upper left floor)
  g = x.createRadialGradient(cx + 10 * s, cy + 12 * s, ri * 0.82, cx + 10 * s, cy + 12 * s, ri * 1.08)
  g.addColorStop(0, 'rgba(10,3,1,0)')
  g.addColorStop(1, 'rgba(10,3,1,0.55)')
  x.fillStyle = g
  x.fillRect(cx - ri, cy - ri, ri * 2, ri * 2)
  // faint turning rings on the floor
  for (let k = 0; k < 6; k++) {
    x.strokeStyle = `rgba(255,200,160,${0.02 + r() * 0.03})`
    x.lineWidth = 0.8 * s
    x.beginPath()
    x.arc(cx, cy, ri * (0.25 + r() * 0.7), 0, TAU)
    x.stroke()
  }
  x.restore()
}

/** the polished ring where the walnuts ride (after 100 days) */
function track(x: CanvasRenderingContext2D, sc: Scene) {
  const a = Math.min(1, Math.max(0, (sc.days - 100) / 600))
  if (a <= 0) return
  const s = sc.s
  const g = x.createRadialGradient(sc.cx, sc.cy, sc.R - 26 * s, sc.cx, sc.cy, sc.R + 26 * s)
  g.addColorStop(0, 'rgba(255,190,150,0)')
  g.addColorStop(0.5, `rgba(255,190,150,${0.11 * a})`)
  g.addColorStop(1, 'rgba(255,190,150,0)')
  x.fillStyle = g
  x.beginPath()
  x.arc(sc.cx, sc.cy, sc.R + 26 * s, 0, TAU)
  x.arc(sc.cx, sc.cy, Math.max(0, sc.R - 26 * s), 0, TAU, true)
  x.fill()
}

/** a steel thermos of goji tea, open, seen from above, with its cup-lid beside it */
function thermos(x: CanvasRenderingContext2D, X: number, Y: number, s: number) {
  const r = rng(91)
  const R = 40 * s
  // shadow
  x.save()
  x.filter = `blur(${8 * s}px)`
  x.fillStyle = 'rgba(15,17,20,0.4)'
  x.beginPath()
  x.arc(X + 10 * s, Y + 13 * s, R + 2 * s, 0, TAU)
  x.fill()
  x.restore()
  // brushed steel body (only the shoulder shows from above)
  let g = x.createLinearGradient(X - R, Y - R, X + R, Y + R)
  g.addColorStop(0, '#F2F4F6')
  g.addColorStop(0.35, '#AEB4BA')
  g.addColorStop(0.55, '#E2E6EA')
  g.addColorStop(1, '#6C737A')
  x.fillStyle = g
  x.beginPath()
  x.arc(X, Y, R, 0, TAU)
  x.fill()
  // the neck ring
  x.fillStyle = '#3F454B'
  x.beginPath()
  x.arc(X, Y, R * 0.74, 0, TAU)
  x.fill()
  g = x.createLinearGradient(X - R, Y - R, X + R, Y + R)
  g.addColorStop(0, '#D9DDE1')
  g.addColorStop(1, '#7A8188')
  x.strokeStyle = g
  x.lineWidth = 3 * s
  x.beginPath()
  x.arc(X, Y, R * 0.7, 0, TAU)
  x.stroke()
  // the tea, dark amber, with goji berries and a few leaves floating
  x.save()
  x.beginPath()
  x.arc(X, Y, R * 0.66, 0, TAU)
  x.clip()
  g = x.createRadialGradient(X - 6 * s, Y - 6 * s, 2 * s, X, Y, R * 0.66)
  g.addColorStop(0, '#9A5A1C')
  g.addColorStop(1, '#4A2408')
  x.fillStyle = g
  x.fillRect(X - R, Y - R, 2 * R, 2 * R)
  for (let k = 0; k < 4; k++) {
    const a = r() * TAU
    const d = r() * R * 0.45
    x.save()
    x.translate(X + Math.cos(a) * d, Y + Math.sin(a) * d)
    x.rotate(r() * TAU)
    x.fillStyle = `rgba(${90 + r() * 30},${80 + r() * 20},30,0.85)`
    x.beginPath()
    x.ellipse(0, 0, 6 * s, 2.4 * s, 0, 0, TAU)
    x.fill()
    x.restore()
  }
  for (let k = 0; k < 7; k++) {
    const a = r() * TAU
    const d = r() * R * 0.5
    const bx = X + Math.cos(a) * d
    const by = Y + Math.sin(a) * d
    x.save()
    x.translate(bx, by)
    x.rotate(r() * TAU)
    x.fillStyle = '#C8281A'
    x.beginPath()
    x.ellipse(0, 0, 4.6 * s, 2.6 * s, 0, 0, TAU)
    x.fill()
    x.fillStyle = 'rgba(255,200,180,0.6)'
    x.beginPath()
    x.ellipse(-1.4 * s, -0.8 * s, 1.4 * s, 0.7 * s, 0, 0, TAU)
    x.fill()
    x.restore()
  }
  // the surface catches the sky
  g = x.createLinearGradient(X - R, Y - R, X, Y)
  g.addColorStop(0, 'rgba(255,255,255,0.22)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(X - R, Y - R, 2 * R, 2 * R)
  x.restore()
  // the lid, upside down as a cup, to the left
  const lx = X - 66 * s
  const ly = Y - 18 * s
  const lr = 25 * s
  x.save()
  x.filter = `blur(${6 * s}px)`
  x.fillStyle = 'rgba(15,17,20,0.35)'
  x.beginPath()
  x.arc(lx + 7 * s, ly + 9 * s, lr, 0, TAU)
  x.fill()
  x.restore()
  g = x.createLinearGradient(lx - lr, ly - lr, lx + lr, ly + lr)
  g.addColorStop(0, '#EEF1F3')
  g.addColorStop(0.5, '#A9B0B6')
  g.addColorStop(1, '#5E656C')
  x.fillStyle = g
  x.beginPath()
  x.arc(lx, ly, lr, 0, TAU)
  x.fill()
  g = x.createRadialGradient(lx + 4 * s, ly + 4 * s, 2 * s, lx, ly, lr * 0.85)
  g.addColorStop(0, '#8F969C')
  g.addColorStop(1, '#4D5359')
  x.fillStyle = g
  x.beginPath()
  x.arc(lx, ly, lr * 0.84, 0, TAU)
  x.fill()
  // a little tea left in it
  x.fillStyle = 'rgba(110,60,20,0.75)'
  x.beginPath()
  x.arc(lx + 2 * s, ly + 2 * s, lr * 0.5, 0, TAU)
  x.fill()
}

/** the corner of a folded newspaper, bottom left, columns of type */
function newspaper(x: CanvasRenderingContext2D, sc: Scene) {
  const s = sc.s
  const r = rng(57)
  x.save()
  x.translate(-30 * s, sc.h - 70 * s)
  x.rotate(-0.21)
  x.save()
  x.filter = `blur(${5 * s}px)`
  x.fillStyle = 'rgba(15,17,20,0.35)'
  x.fillRect(6 * s, 8 * s, 220 * s, 200 * s)
  x.restore()
  x.fillStyle = '#E9E4D6'
  x.fillRect(0, 0, 220 * s, 200 * s)
  // the fold
  const g = x.createLinearGradient(0, 0, 0, 22 * s)
  g.addColorStop(0, 'rgba(120,110,90,0.25)')
  g.addColorStop(1, 'rgba(120,110,90,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 220 * s, 22 * s)
  // a headline and columns of type (vertical, as Chinese papers set some pieces)
  x.fillStyle = 'rgba(40,36,30,0.8)'
  x.fillRect(46 * s, 14 * s, 120 * s, 12 * s)
  x.fillStyle = 'rgba(170,40,30,0.7)'
  x.fillRect(46 * s, 30 * s, 54 * s, 5 * s)
  for (let c = 0; c < 9; c++) {
    for (let k = 0; k < 14; k++) {
      if (r() < 0.12) continue
      x.fillStyle = `rgba(50,46,40,${0.35 + r() * 0.25})`
      x.fillRect(40 * s + c * 15 * s, 44 * s + k * 9.5 * s, 10 * s, 6.5 * s)
    }
  }
  x.strokeStyle = 'rgba(60,55,45,0.35)'
  x.lineWidth = 1 * s
  x.strokeRect(36 * s, 40 * s, 140 * s, 150 * s)
  x.restore()
}

/** the bird cage's shadow: a dome of bars seen from above, soft, swung by the cage on its hook */
function cageShadow(w: number, h: number, s: number, dpr: number) {
  const c = canvas(w * dpr, h * dpr)
  const x = c.getContext('2d')!
  x.scale(dpr, dpr)
  const X = 70 * s
  const Y = 120 * s
  const R = 100 * s
  x.strokeStyle = 'rgba(0,0,0,1)'
  x.lineCap = 'round'
  // bars, slightly fanned (the sun is not overhead)
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * TAU
    x.lineWidth = 2.4 * s
    x.beginPath()
    x.moveTo(X + Math.cos(a) * R * 0.08, Y + Math.sin(a) * R * 0.08)
    x.lineTo(X + Math.cos(a) * R, Y + Math.sin(a) * R * 0.92)
    x.stroke()
  }
  for (const k of [0.35, 0.97]) {
    x.lineWidth = (k > 0.9 ? 6 : 3) * s
    x.beginPath()
    x.ellipse(X, Y, R * k, R * k * 0.92, 0, 0, TAU)
    x.stroke()
  }
  // the hook and the cord running off the top
  x.lineWidth = 4 * s
  x.beginPath()
  x.moveTo(X, Y)
  x.lineTo(X + 40 * s, -10 * s)
  x.stroke()
  const out = canvas(w * dpr, h * dpr)
  const o = out.getContext('2d')!
  o.filter = `blur(${3.5 * s * dpr}px)`
  o.globalAlpha = 0.24
  o.drawImage(c, 0, 0)
  return out
}

/** sun through leaves: soft warm patches, drawn once and moved */
function leaves(w: number, h: number, s: number, dpr: number) {
  const pad = 20 * s
  const c = canvas((w + pad * 2) * dpr, (h + pad * 2) * dpr)
  const x = c.getContext('2d')!
  x.scale(dpr, dpr)
  const r = rng(19)
  const spots: [number, number, number][] = [
    [0.18, 0.62, 70],
    [0.78, 0.36, 60],
    [0.62, 0.58, 46],
    [0.3, 0.3, 40],
    [0.88, 0.8, 66],
    [0.12, 0.92, 44],
    [0.5, 0.84, 38],
    [0.42, 0.47, 30],
  ]
  for (const [u, v, rad] of spots) {
    const X = pad + u * w
    const Y = pad + v * h
    // each patch is a cluster of overlapping blobs, as light through gaps in leaves is
    for (let k = 0; k < 9; k++) {
      const bx = X + (r() - 0.5) * rad * s * 1.1
      const by = Y + (r() - 0.5) * rad * s * 0.8
      const br = rad * s * (0.18 + r() * 0.26)
      const g = x.createRadialGradient(bx, by, 0, bx, by, br)
      g.addColorStop(0, 'rgba(255,236,200,1)')
      g.addColorStop(0.7, 'rgba(255,236,200,0.9)')
      g.addColorStop(1, 'rgba(255,236,200,0)')
      x.fillStyle = g
      x.beginPath()
      x.arc(bx, by, br, 0, TAU)
      x.fill()
    }
  }
  return { c, pad }
}

export type Baked = { bg: HTMLCanvasElement; cage: HTMLCanvasElement; leaf: { c: HTMLCanvasElement; pad: number } }

export function bakeTable(sc: Scene): Baked {
  const W = sc.w * sc.dpr
  const H = sc.h * sc.dpr
  const c = granite(W, H, sc.dpr)
  const x = c.getContext('2d')!
  x.scale(sc.dpr, sc.dpr)
  // the table is in light shade overall; the leaf light brightens patches of it
  x.fillStyle = 'rgba(30,36,42,0.2)'
  x.fillRect(0, 0, sc.w, sc.h)
  board(x, sc)
  newspaper(x, sc)
  thermos(x, sc.w - 46 * sc.s, 92 * sc.s, sc.s)
  dish(x, sc)
  return { bg: c, cage: cageShadow(sc.w, sc.h, sc.s, sc.dpr), leaf: leaves(sc.w, sc.h, sc.s, sc.dpr) }
}

/** the frame: the baked table, the cage shadow swinging 3 px, the leaf light drifting */
export function drawTable(ctx: CanvasRenderingContext2D, sc: Scene, b: Baked) {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(b.bg, 0, 0)
  ctx.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0)
  track(ctx, sc)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const t = sc.reduced ? 0 : sc.t
  const d = sc.dpr
  ctx.drawImage(b.cage, Math.sin(t * 1.3) * 3 * sc.s * d, Math.sin(t * 1.3 + 0.6) * 1 * sc.s * d)
  const p = b.leaf.pad * d
  // overlay with white: base * (1 + a) on the darks, so the dish and the stone brighten in their own colour
  ctx.globalCompositeOperation = 'overlay'
  ctx.globalAlpha = 0.5
  ctx.drawImage(b.leaf.c, -p + Math.sin(t * 0.23) * 6 * sc.s * d, -p + Math.sin(t * 0.17 + 1) * 4 * sc.s * d)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

/** where the leaf light is now, for the walnut shader (CSS px offset of the patch canvas) */
export function leafOffset(sc: Scene, b: Baked): [number, number] {
  const t = sc.reduced ? 0 : sc.t
  return [-b.leaf.pad + Math.sin(t * 0.23) * 6 * sc.s, -b.leaf.pad + Math.sin(t * 0.17 + 1) * 4 * sc.s]
}
