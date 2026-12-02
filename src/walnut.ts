// The walnut shell (spec section 3): a displacement over the unit sphere in the walnut's own frame,
// stored as a longitude/latitude map. Every value is computed from the 3D direction (not from u, v),
// so there is no wrap seam and no pinching at the poles.
// Frame: +y is the tip (尖), -y the base (底, a flat scar); the seam (边) is the great circle x = 0.
// Texel layout (RGBA8): R, G, B = the surface gradient of the displacement as a 3D vector, square-root
// companded (for the normal; it interpolates cleanly where an 8-bit height would terrace); A = height.
//
// The same function exists twice: `shell` in TS (the CPU bake, used by the no-WebGL fallback and the
// tests) and SHELL_GLSL (gl.ts bakes the map on the GPU at 1024 x 512 in a few ms: a 512 x 256 map
// showed bilinear zigzags along the ridges once the nut is drawn large). Keep the two in step.

export const DMIN = -0.115
export const DMAX = 0.3
export const GMAX = 4

// ---------- 3D gradient noise (improved Perlin), fixed permutation so every pair is the same pair ----------
export const PERM = new Uint8Array(256)
const P = new Uint8Array(512)
{
  for (let i = 0; i < 256; i++) PERM[i] = i
  let s = 20261202
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    const j = s % (i + 1)
    const t = PERM[i]
    PERM[i] = PERM[j]
    PERM[j] = t
  }
  for (let i = 0; i < 512; i++) P[i] = PERM[i & 255]
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
function grad(h: number, x: number, y: number, z: number) {
  const k = h & 15
  const u = k < 8 ? x : y
  const v = k < 4 ? y : k === 12 || k === 14 ? x : z
  return ((k & 1) === 0 ? u : -u) + ((k & 2) === 0 ? v : -v)
}
export function noise(x: number, y: number, z: number) {
  const X = Math.floor(x)
  const Y = Math.floor(y)
  const Z = Math.floor(z)
  x -= X
  y -= Y
  z -= Z
  const xi = X & 255
  const yi = Y & 255
  const zi = Z & 255
  const u = fade(x)
  const v = fade(y)
  const w = fade(z)
  const A = P[xi] + yi
  const AA = P[A] + zi
  const AB = P[A + 1] + zi
  const B = P[xi + 1] + yi
  const BA = P[B] + zi
  const BB = P[B + 1] + zi
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  return l(
    l(l(grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z), u), l(grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z), u), v),
    l(l(grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1), u), l(grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1), u), v),
    w,
  )
}

const sm = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const acos1 = (x: number) => Math.acos(Math.max(-1, Math.min(1, x)))

/** displacement (units of radius) at unit direction (x, y, z) */
export function shell(x: number, y: number, z: number): number {
  // wrinkles: ridged noise at two scales, domain-warped, stretched 2:1 from tip to base
  const F = 4.0
  let qx = x * F
  let qy = y * F * 0.38
  let qz = z * F
  const wx = noise(qx * 0.6 + 11.3, qy * 0.6, qz * 0.6)
  const wy = noise(qx * 0.6, qy * 0.6 + 23.1, qz * 0.6)
  const wz = noise(qx * 0.6, qy * 0.6, qz * 0.6 + 37.7)
  qx += 0.32 * wx
  qy += 0.18 * wy
  qz += 0.32 * wz
  // ridged: sharp crests where the noise crosses zero, broad deep pits between
  const n1 = noise(qx, qy, qz) * 2.1
  const r1 = Math.max(0, 1 - Math.sqrt(n1 * n1 + 0.009))
  const r2 = Math.max(0, 1 - Math.abs(noise(qx * 2.2 + 5.1, qy * 2.2, qz * 2.2 + 2.7) * 2.0))
  const pit = sm(0.1, 0.45, noise(qx * 0.9 + 3.3, qy * 1.4, qz * 0.9 - 7.1))
  let w = (0.76 * r1 ** 2.1 + 0.24 * r2 ** 1.6) * (1 - 0.45 * pit)
  // the seam: a raised crest round the great circle x = 0, with a fine groove down its middle
  const ax = Math.abs(x)
  const band = Math.exp(-((ax / 0.16) ** 2))
  const crest = Math.exp(-((ax / 0.06) ** 2))
  const groove = Math.exp(-((ax / 0.016) ** 2))
  // the tip: a cone at +y with a sharp end; the base: a flat scar at -y
  const thT = acos1(y)
  const tip = Math.max(0, 1 - thT / 0.75) ** 1.6
  const spike = Math.max(0, 1 - thT / 0.2) ** 1.8
  const scarIn = 1 - sm(0.3, 0.5, acos1(-y))
  w *= sm(0.05, 0.2, ax) * (1 - 0.7 * tip) * (1 - 0.85 * scarIn)
  let d = 0.13 * (w - 0.45) + (0.045 * band + 0.09 * crest) * (1 - scarIn) - 0.045 * groove + 0.13 * tip + 0.13 * spike
  // flatten the base onto a plane, with a little roughness
  const flat = 0.9 / Math.max(0.05, -y) - 1 + 0.006 * noise(x * 30, y * 30, z * 30)
  const fb = sm(0.6, 0.8, -y)
  if (fb > 0) d += (Math.min(d, flat) - d) * fb
  return d
}

/** the same function in GLSL ES 1.0; u_perm is PERM as a 256 x 1 texture */
export const SHELL_GLSL = `
uniform sampler2D u_perm;
float perm(float i){return floor(texture2D(u_perm,vec2((mod(i,256.)+.5)/256.,.5)).a*255.+.5);}
float grd(float h,vec3 p){
  float k=mod(h,16.);
  float u=k<8.?p.x:p.y;
  float v=k<4.?p.y:((k==12.||k==14.)?p.x:p.z);
  return (mod(k,2.)<.5?u:-u)+(mod(floor(k/2.),2.)<.5?v:-v);
}
float noise(vec3 p){
  vec3 I=floor(p);vec3 f=p-I;I=mod(I,256.);
  vec3 u=f*f*f*(f*(f*6.-15.)+10.);
  float A=perm(I.x)+I.y,AA=perm(A)+I.z,AB=perm(A+1.)+I.z;
  float B=perm(I.x+1.)+I.y,BA=perm(B)+I.z,BB=perm(B+1.)+I.z;
  return mix(
    mix(mix(grd(perm(AA),f),grd(perm(BA),f-vec3(1.,0.,0.)),u.x),mix(grd(perm(AB),f-vec3(0.,1.,0.)),grd(perm(BB),f-vec3(1.,1.,0.)),u.x),u.y),
    mix(mix(grd(perm(AA+1.),f-vec3(0.,0.,1.)),grd(perm(BA+1.),f-vec3(1.,0.,1.)),u.x),mix(grd(perm(AB+1.),f-vec3(0.,1.,1.)),grd(perm(BB+1.),f-vec3(1.,1.,1.)),u.x),u.y),
    u.z);
}
float shell(vec3 p){
  vec3 q=vec3(p.x*4.,p.y*1.52,p.z*4.);
  vec3 wv=vec3(noise(q*.6+vec3(11.3,0.,0.)),noise(q*.6+vec3(0.,23.1,0.)),noise(q*.6+vec3(0.,0.,37.7)));
  q+=vec3(.32,.18,.32)*wv;
  float n1=noise(q)*2.1;
  float r1=max(0.,1.-sqrt(n1*n1+.009));
  float r2=max(0.,1.-abs(noise(q*2.2+vec3(5.1,0.,2.7))*2.));
  float pit=smoothstep(.1,.45,noise(vec3(q.x*.9+3.3,q.y*1.4,q.z*.9-7.1)));
  float w=(.76*pow(r1,2.1)+.24*pow(r2,1.6))*(1.-.45*pit);
  float ax=abs(p.x);
  float band=exp(-pow(ax/.16,2.)),crest=exp(-pow(ax/.06,2.)),groove=exp(-pow(ax/.016,2.));
  float thT=acos(clamp(p.y,-1.,1.));
  float tip=pow(max(0.,1.-thT/.75),1.6),spike=pow(max(0.,1.-thT/.2),1.8);
  float scarIn=1.-smoothstep(.3,.5,acos(clamp(-p.y,-1.,1.)));
  w*=smoothstep(.05,.2,ax)*(1.-.7*tip)*(1.-.85*scarIn);
  float d=.13*(w-.45)+(.045*band+.09*crest)*(1.-scarIn)-.045*groove+.13*tip+.13*spike;
  float fl=.9/max(.05,-p.y)-1.+.006*noise(p*30.);
  float fb=smoothstep(.6,.8,-p.y);
  d+=(min(d,fl)-d)*fb;
  return d;
}
`

export type Baked = { data: Uint8Array; w: number; h: number; ms: number }

const enc = (g: number) => Math.round((Math.sign(g) * Math.sqrt(Math.min(1, Math.abs(g) / GMAX)) * 0.5 + 0.5) * 255)

/** the CPU bake (fallback without WebGL): 512 x 256 by default, gradient by central differences on the grid */
export function bake(W = 512, H = 256): Baked {
  const t0 = performance.now()
  const n = W * H
  const D = new Float32Array(n)
  for (let j = 0; j < H; j++) {
    const th = ((j + 0.5) / H) * Math.PI
    const st = Math.sin(th)
    const ct = Math.cos(th)
    for (let i = 0; i < W; i++) {
      const la = ((i + 0.5) / W) * Math.PI * 2
      D[j * W + i] = shell(st * Math.cos(la), ct, st * Math.sin(la))
    }
  }
  const data = new Uint8Array(n * 4)
  const dl = (Math.PI * 2) / W
  const dt = Math.PI / H
  for (let j = 0; j < H; j++) {
    const th = ((j + 0.5) / H) * Math.PI
    const st = Math.sin(th)
    const ct = Math.cos(th)
    const jn = Math.max(0, j - 1)
    const js = Math.min(H - 1, j + 1)
    for (let i = 0; i < W; i++) {
      const la = ((i + 0.5) / W) * Math.PI * 2
      const cl = Math.cos(la)
      const sl = Math.sin(la)
      const dTh = (D[js * W + i] - D[jn * W + i]) / ((js - jn) * dt)
      const dLa = (D[j * W + ((i + 1) % W)] - D[j * W + ((i + W - 1) % W)]) / (2 * dl) / Math.max(0.08, st)
      const k = (j * W + i) * 4
      data[k] = enc(dTh * ct * cl - dLa * sl)
      data[k + 1] = enc(-dTh * st)
      data[k + 2] = enc(dTh * ct * sl + dLa * cl)
      data[k + 3] = Math.round(Math.max(0, Math.min(1, (D[j * W + i] - DMIN) / (DMAX - DMIN))) * 255)
    }
  }
  return { data, w: W, h: H, ms: performance.now() - t0 }
}
