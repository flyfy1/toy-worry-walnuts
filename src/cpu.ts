// The walnuts without WebGL (spec section 3): the same maths as gl.ts on the CPU, at half resolution,
// drawn onto the table canvas. Loaded lazily, only when WebGL is missing or ?nogl=1.
// Simplified where it does not show at half resolution: 14 march steps, nearest-texel lookups, no leaf light.
import { DMAX, DMIN, GMAX, bake } from './walnut'
import type { NutState } from './gl'

const S = [1, 1.08, 0.96]
const L = (() => {
  const v = [-0.52, 0.56, 0.64]
  const l = Math.hypot(v[0], v[1], v[2])
  return v.map((c) => c / l)
})()
const Hh = (() => {
  const v = [L[0], L[1], L[2] + 1]
  const l = Math.hypot(v[0], v[1], v[2])
  return v.map((c) => c / l)
})()
const sm = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const RAMP = [
  [0.788, 0.643, 0.42],
  [0.69, 0.455, 0.23],
  [0.478, 0.227, 0.133],
  [0.353, 0.165, 0.102],
]
function ramp(q: number, o: number[]) {
  const t1 = sm(0, 0.25, q)
  const t2 = sm(0.25, 0.6, q)
  const t3 = sm(0.6, 1, q)
  for (let i = 0; i < 3; i++) {
    let c = RAMP[0][i] + (RAMP[1][i] - RAMP[0][i]) * t1
    c += (RAMP[2][i] - c) * t2
    o[i] = c + (RAMP[3][i] - c) * t3
  }
}

export function makeCpuNuts() {
  const b = bake()
  const W = b.w
  const H = b.h
  const data = b.data
  const span = DMAX - DMIN
  const off = document.createElement('canvas')
  const ox = off.getContext('2d')!
  let img: ImageData | null = null
  const texel = (x: number, y: number, z: number) => {
    let u = Math.atan2(z, x) / (Math.PI * 2)
    if (u < 0) u += 1
    const v = Math.acos(Math.max(-1, Math.min(1, y))) / Math.PI
    const i = Math.min(W - 1, (u * W) | 0)
    const j = Math.min(H - 1, (v * H) | 0)
    return (j * W + i) * 4
  }
  const dec = (c: number) => {
    const s = (c / 255) * 2 - 1
    return Math.sign(s) * s * s * GMAX
  }
  const base = [0, 0, 0]

  /** shade one walnut at P (R units, y up); returns coverage, writes premultiplied rgb and world z */
  function nut(px: number, py: number, m: Float32Array, mo: number, chips: Float32Array, other: [number, number], p: number, heal: number, out: number[]) {
    // object-frame ray: o = Mᵀ (P, 4) / S, d = Mᵀ (0, 0, -1) / S
    const T = (x: number, y: number, z: number, k: number) => (m[mo + k * 3] * x + m[mo + k * 3 + 1] * y + m[mo + k * 3 + 2] * z) / S[k]
    const o = [T(px, py, 4, 0), T(px, py, 4, 1), T(px, py, 4, 2)]
    const d = [T(0, 0, -1, 0), T(0, 0, -1, 1), T(0, 0, -1, 2)]
    const a = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]
    const bb = o[0] * d[0] + o[1] * d[1] + o[2] * d[2]
    const c0 = o[0] * o[0] + o[1] * o[1] + o[2] * o[2]
    const dist = Math.sqrt(Math.max(c0 - (bb * bb) / a, 0))
    const rM = 1 + DMAX
    const rm = 1 + DMIN
    if (dist > rM) return 0
    const sa = Math.sqrt(a)
    const tc = -bb / a
    const t0 = tc - Math.sqrt(Math.max(rM * rM - dist * dist, 0)) / sa
    const t1 = dist < rm ? tc - Math.sqrt(rm * rm - dist * dist) / sa : tc + 0.25 * (tc - t0)
    const N = 14
    const dt = (t1 - t0) / N
    let tp = t0
    let th = t1
    let fmin = 9
    let tb = t0
    let hit = false
    const f = (t: number) => {
      const x = o[0] + d[0] * t
      const y = o[1] + d[1] * t
      const z = o[2] + d[2] * t
      const l = Math.hypot(x, y, z)
      return l - (1 + DMIN + (span * data[texel(x / l, y / l, z / l) + 3]) / 255)
    }
    for (let i = 1; i <= N; i++) {
      const t = t0 + dt * i
      const v = f(t)
      if (v < 0) {
        hit = true
        th = t
        break
      }
      if (v < fmin) {
        fmin = v
        tb = t
      }
      tp = t
    }
    let cov = 1
    if (hit) {
      for (let i = 0; i < 4; i++) {
        const t = (tp + th) / 2
        if (f(t) < 0) th = t
        else tp = t
      }
    } else {
      cov = Math.max(0, Math.min(1, 0.5 - fmin * 40))
      if (cov <= 0) return 0
      th = tb
    }
    let wx = o[0] + d[0] * th
    let wy = o[1] + d[1] * th
    let wz = o[2] + d[2] * th
    const wl = Math.hypot(wx, wy, wz)
    wx /= wl
    wy /= wl
    wz /= wl
    const k = texel(wx, wy, wz)
    const hgt = data[k + 3] / 255
    const D = DMIN + span * hgt
    let nx = wx - dec(data[k]) / (1 + D)
    let ny = wy - dec(data[k + 1]) / (1 + D)
    let nz = wz - dec(data[k + 2]) / (1 + D)
    nx /= S[0]
    ny /= S[1]
    nz /= S[2]
    // to world
    let Nx = m[mo] * nx + m[mo + 3] * ny + m[mo + 6] * nz
    let Ny = m[mo + 1] * nx + m[mo + 4] * ny + m[mo + 7] * nz
    let Nz = m[mo + 2] * nx + m[mo + 5] * ny + m[mo + 8] * nz
    const nl = Math.hypot(Nx, Ny, Nz)
    Nx /= nl
    Ny /= nl
    Nz /= nl
    const sx = wx * S[0] * (1 + D)
    const sy = wy * S[1] * (1 + D)
    const sz = wz * S[2] * (1 + D)
    const pwx = m[mo] * sx + m[mo + 3] * sy + m[mo + 6] * sz
    const pwy = m[mo + 1] * sx + m[mo + 4] * sy + m[mo + 7] * sz
    const pwz = m[mo + 2] * sx + m[mo + 5] * sy + m[mo + 8] * sz
    out[3] = pwz
    const h = sm(0.1, 0.5, hgt)
    let chip = 0
    for (let i = 0; i < 5; i++) {
      const cx = chips[i * 3]
      const cy = chips[i * 3 + 1]
      const cz = chips[i * 3 + 2]
      if (cx * cx + cy * cy + cz * cz < 0.5) continue
      const ang = Math.acos(Math.max(-1, Math.min(1, wx * cx + wy * cy + wz * cz)))
      chip = Math.max(chip, 1 - sm(0.11, 0.12, ang))
    }
    const q = p * (0.25 + 0.75 * h)
    ramp(p * (0.8 + 0.2 * h), base)
    const dirt = p ** 1.6 * (1 - h) ** 1.3 * 0.85
    for (let i = 0; i < 3; i++) {
      base[i] += ([0.13, 0.06, 0.035][i] - base[i]) * dirt
      const raw = [0.93, 0.82, 0.62][i]
      base[i] += (raw + (base[i] - raw) * heal - base[i]) * chip
    }
    let ao = 0.48 + 0.52 * h
    const toOther = Math.hypot(pwx - other[0], pwy - other[1], pwz)
    ao *= 0.45 + 0.55 * sm(0.95, 1.6, toOther)
    const dif = Math.max(0, Nx * L[0] + Ny * L[1] + Nz * L[2])
    const wrap = Math.max(0, (Nx * L[0] + Ny * L[1] + Nz * L[2]) * 0.5 + 0.5)
    const qs = q * (1 - chip)
    const nh = Math.max(0, Nx * Hh[0] + Ny * Hh[1] + Nz * Hh[2])
    const sp = (nh ** (8 + 112 * qs) * (0.05 + 0.55 * qs) + nh ** (4 + 18 * qs) * 0.14 * qs) * ao
    const fr = (1 - Math.max(Nz, 0)) ** 4
    const up = 0.5 + 0.5 * Ny
    const key = [1, 0.93, 0.8]
    const warm = [0.4, 0.27, 0.19]
    const sky = [0.44 + (0.5 - 0.44) * q, 0.46 + (0.36 - 0.46) * q, 0.52 + (0.3 - 0.52) * q]
    const away = Math.max(0, -(Nx * L[0] + Ny * L[1]) / (Math.hypot(Nx, Ny) * Math.hypot(L[0], L[1]) + 1e-4))
    const jade = sm(0.6, 1, p) * 0.25 * (1 - Math.max(Nz, 0)) ** 1.2 * away * (1 - chip)
    const glow = [0.95, 0.3, 0.1]
    for (let i = 0; i < 3; i++) {
      const amb = (warm[i] + (sky[i] - warm[i]) * up) * 0.62
      let c = base[i] * (key[i] * dif * 1.08 + amb + 0.05 * wrap) * ao
      c *= 1 - 0.22 * qs
      c += key[i] * sp + [0.7, 0.76, 0.86][i] * fr * (0.04 + 0.12 * qs) * ao + glow[i] * jade
      out[i] = c * cov
    }
    return cov
  }

  const a = [0, 0, 0, 0]
  const bcol = [0, 0, 0, 0]
  return {
    /** draw onto ctx (device px, identity transform) over the box at (bx, by), size in CSS px */
    draw(ctx: CanvasRenderingContext2D, s: NutState, bx: number, by: number, size: number, dpr: number) {
      const k = dpr / 2 // half resolution
      const N = Math.max(1, Math.round(size * k))
      if (off.width !== N) {
        off.width = N
        off.height = N
        img = ox.createImageData(N, N)
      }
      const px = img!.data
      const R = s.R * k
      const c0 = [s.c[0][0] * k, N - s.c[0][1] * k]
      const c1 = [s.c[1][0] * k, N - s.c[1][1] * k]
      const o01: [number, number] = [(c1[0] - c0[0]) / R, (c1[1] - c0[1]) / R]
      const o10: [number, number] = [-o01[0], -o01[1]]
      const lim = (1 + DMAX) * 1.1 + 0.5
      for (let j = 0; j < N; j++) {
        const fy = N - j - 0.5
        for (let i = 0; i < N; i++) {
          const fx = i + 0.5
          const p0x = (fx - c0[0]) / R
          const p0y = (fy - c0[1]) / R
          const p1x = (fx - c1[0]) / R
          const p1y = (fy - c1[1]) / R
          const o = (j * N + i) * 4
          if (Math.hypot(p0x, p0y) > lim && Math.hypot(p1x, p1y) > lim) {
            px[o + 3] = 0
            continue
          }
          const ca = Math.hypot(p0x, p0y) < 1.4 ? nut(p0x, p0y, s.m, 0, s.chips[0], o01, s.p, s.heal, a) : 0
          const cb = Math.hypot(p1x, p1y) < 1.4 ? nut(p1x, p1y, s.m, 9, s.chips[1], o10, s.p, s.heal, bcol) : 0
          if (!ca) a[3] = -9
          if (!cb) bcol[3] = -9
          const topA = a[3] >= bcol[3]
          const tc = topA ? ca : cb
          const bc = topA ? cb : ca
          const T = topA ? a : bcol
          const B = topA ? bcol : a
          let r = (tc ? T[0] : 0) + (bc ? B[0] : 0) * (1 - tc)
          let g = (tc ? T[1] : 0) + (bc ? B[1] : 0) * (1 - tc)
          let bl = (tc ? T[2] : 0) + (bc ? B[2] : 0) * (1 - tc)
          const cv = tc + bc * (1 - tc)
          // shadows
          const s0 = 1 - sm(0.55, 1.35, Math.hypot(p0x - 0.16, p0y + 0.2))
          const s1 = 1 - sm(0.55, 1.35, Math.hypot(p1x - 0.16, p1y + 0.2))
          let sh = 1 - (1 - 0.5 * s0) * (1 - 0.5 * s1)
          const q0 = 1 - sm(0.75, 1.08, Math.hypot(p0x - 0.048, p0y + 0.06))
          const q1 = 1 - sm(0.75, 1.08, Math.hypot(p1x - 0.048, p1y + 0.06))
          sh = 1 - (1 - sh) * (1 - 0.35 * q0) * (1 - 0.35 * q1)
          const al = cv + sh * (1 - cv)
          if (al <= 0) {
            px[o + 3] = 0
            continue
          }
          // ImageData is not premultiplied
          r /= al
          g /= al
          bl /= al
          px[o] = Math.min(255, r * 255)
          px[o + 1] = Math.min(255, g * 255)
          px[o + 2] = Math.min(255, bl * 255)
          px[o + 3] = al * 255
        }
      }
      ox.putImageData(img!, 0, 0)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(off, bx * dpr, by * dpr, size * dpr, size * dpr)
    },
  }
}
