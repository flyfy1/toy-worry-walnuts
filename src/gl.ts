// The two walnuts in one WebGL fragment pass (spec section 3). Orthographic, seen from straight above.
// For each pixel and each walnut: intersect the bounding sphere at the largest displacement, look the
// height up in the walnut's own frame, re-intersect at that radius, three more times, so the outline
// itself is bumpy. Shading: normal from the baked gradient, warm key light top left, sky fill, Fresnel
// rim; colour and shine from the patina, with the ridges polishing before the grooves.
// Plain WebGL 1, no dependencies. Output is premultiplied, over the Canvas 2D table.
import { DMAX, DMIN, GMAX, PERM, SHELL_GLSL, bake } from './walnut'

const VS = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`

// the shell map, baked on the GPU once: longitude across, latitude (from the tip) down
const BAKE_FS = `
precision highp float;
uniform vec2 u_size;
uniform float u_part;
${SHELL_GLSL}
void main(){
  vec2 uv=gl_FragCoord.xy/u_size;
  float la=uv.x*6.2831853,th=uv.y*3.14159265;
  vec3 p=vec3(sin(th)*cos(la),cos(th),sin(th)*sin(la));
  vec3 t1=normalize(cross(p,abs(p.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));
  vec3 t2=cross(p,t1);
  float e=.002;
  float d0=shell(p);
  vec3 g=(shell(normalize(p+t1*e))-d0)/e*t1+(shell(normalize(p+t2*e))-d0)/e*t2;
  vec3 c=sign(g)*sqrt(min(abs(g)/${GMAX.toFixed(3)},1.))*.5+.5;
  // the height in two bytes (part 0: gradient + high byte, part 1: low byte); bilinear filtering is
  // linear, so hi + lo / 255 filters exactly, and the outline has no 8-bit terraces
  float hn=clamp((d0-(${DMIN.toFixed(4)}))/${(DMAX - DMIN).toFixed(4)},0.,1.)*255.;
  gl_FragColor=u_part<.5?vec4(c,floor(hn)/255.):vec4(0.,0.,0.,fract(hn));
}
`

const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_map;
uniform sampler2D u_lo;
uniform sampler2D u_leaf;
uniform vec2 u_res;     // canvas, device px
uniform vec2 u_c0;      // walnut centres, device px (GL, y up)
uniform vec2 u_c1;
uniform float u_R;      // radius, device px
uniform mat3 u_m0;      // object -> world
uniform mat3 u_m1;
uniform float u_p;      // patina 0..1
uniform vec2 u_d;       // displacement: min, span (units of R)
uniform float u_g;      // gradient scale
uniform vec3 u_k0[5];   // chips, object-frame directions (zero = none)
uniform vec3 u_k1[5];
uniform float u_kh;     // chip colour regained 0..0.5
uniform vec4 u_leafT;   // leaf mask: scale.xy, offset.xy (canvas px -> mask uv)
uniform float u_leafOn;
const vec3 S=vec3(1.,1.08,.96);
#define NSTEPS 32
#define STEPS 32.
const vec3 L=vec3(-.52,.56,.64);

vec4 tex(vec3 w){
  float u=atan(w.z,w.x)*.15915494;
  float v=acos(clamp(w.y,-1.,1.))*.31830989;
  vec2 uv=vec2(u,v);
  vec4 t=texture2D(u_map,uv);
  t.a+=texture2D(u_lo,uv).a/255.;
  return t;
}
vec3 dec(vec3 c){vec3 s=c*2.-1.;return sign(s)*s*s*u_g;}

vec3 ramp(float q){
  vec3 a=vec3(.788,.643,.420),b=vec3(.690,.455,.230),c=vec3(.478,.227,.133),d=vec3(.353,.165,.102);
  vec3 col=mix(a,b,smoothstep(0.,.25,q));
  col=mix(col,c,smoothstep(.25,.6,q));
  return mix(col,d,smoothstep(.6,1.,q));
}

// one walnut: returns premultiplied colour, a = coverage; z = world height of the hit (for ordering)
vec4 nut(vec2 P,mat3 m,vec3 k[5],vec2 other,out float zw){
  zw=-9.;
  vec3 o=(vec3(P,4.)*m)/S;
  vec3 d=(vec3(0.,0.,-1.)*m)/S;
  float a=dot(d,d),b=dot(o,d),c0=dot(o,o);
  float dist=sqrt(max(c0-b*b/a,0.));
  float rM=1.+u_d.x+u_d.y,rm=1.+u_d.x;
  if(dist>rM)return vec4(0.);
  // march the ray from the bounding sphere (largest displacement) inward: f = |p| - (1 + D(dir)).
  // Starting outside the largest radius is what makes the outline itself bumpy.
  float sa=sqrt(a),tc=-b/a;
  float t0=tc-sqrt(max(rM*rM-dist*dist,0.))/sa;
  float t1=dist<rm?tc-sqrt(rm*rm-dist*dist)/sa:tc+.25*(tc-t0);
  float dt=(t1-t0)/STEPS;
  float tp=t0,th=t1,fmin=9.,tb=t0;
  bool hit=false;
  for(int i=0;i<NSTEPS;i++){
    float t=t0+dt*float(i+1);
    vec3 q=o+d*t;
    float lq=length(q);
    float f=lq-(1.+u_d.x+u_d.y*tex(q/lq).a);
    if(f<0.){hit=true;th=t;break;}
    if(f<fmin){fmin=f;tb=t;}
    tp=t;
  }
  float cov=1.;
  if(hit){
    for(int i=0;i<5;i++){
      float t=.5*(tp+th);
      vec3 q=o+d*t;
      float lq=length(q);
      if(lq-(1.+u_d.x+u_d.y*tex(q/lq).a)<0.)th=t;else tp=t;
    }
  }else{
    // a near miss: a soft fringe on the outline
    cov=clamp(.5-fmin*u_R*1.5,0.,1.);
    if(cov<=0.)return vec4(0.);
    th=tb;
  }
  vec3 p=o+d*th;
  vec3 w=normalize(p);
  vec4 tx=tex(w);
  float D=u_d.x+u_d.y*tx.a;
  // relief: 0 in the deepest pits, 1 on the wrinkle crests (the seam and the tip sit above that)
  float h=smoothstep(.1,.5,tx.a);
  // years of hands round the ridge tops off: the slope there flattens with the patina
  float wear=u_p*smoothstep(.35,.85,h);
  vec3 n0=normalize(w-dec(tx.rgb)*(1.-.65*wear)/(1.+D));
  vec3 n=normalize(m*(n0/S));
  vec3 pw=m*(S*w*(1.+D));
  zw=pw.z;
  // chips: a pale crater of fresh shell fixed in the walnut's own frame, with a ragged edge
  float chip=0.,chipRim=0.,chipDeep=0.;
  for(int i=0;i<5;i++){
    if(dot(k[i],k[i])<.5)continue;
    vec3 kk=normalize(k[i]);
    float ang=acos(clamp(dot(w,kk),-1.,1.));
    if(ang>.2)continue;
    vec3 a1=normalize(cross(kk,abs(kk.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));
    vec3 a2=cross(kk,a1);
    float ph=atan(dot(w,a2),dot(w,a1));
    float rad=.12*(1.+.13*sin(ph*3.+1.3)+.08*sin(ph*7.+.4)+.05*sin(ph*13.));
    float in_=1.-smoothstep(rad-.008,rad,ang);
    chip=max(chip,in_);
    chipDeep=max(chipDeep,in_*(1.-ang/rad));
    chipRim=max(chipRim,smoothstep(rad-.012,rad,ang)*(1.-smoothstep(rad,rad+.03,ang)));
    if(in_>0.){
      vec3 dn=w-kk*dot(w,kk);
      n=normalize(mix(n,normalize(m*(w-dn*3.)),in_));
    }
  }
  // colour: the body follows the patina (pale, then amber, then dark chestnut); the grooves gather
  // dirt and oil and go toward near-black brown with age, so the contrast grows with the years
  vec3 base=ramp(u_p*(.8+.2*h));
  base=mix(base,vec3(.13,.06,.035),pow(u_p,1.6)*pow(1.-h,1.3)*.85);
  vec3 rawc=vec3(.93,.82,.62)*mix(1.,.8,chipDeep)*(.94+.06*sin(dot(w,vec3(90.,140.,60.))));
  base=mix(base,mix(rawc,base,u_kh),chip);
  float ao=mix(.48,1.,h);
  // contact with the other walnut
  float toOther=length(pw-vec3(other,0.));
  ao*=mix(.45,1.,smoothstep(.95,1.6,toOther));
  ao*=1.-.6*chipRim;
  vec3 Ln=normalize(L);
  float dif=max(dot(n,Ln),0.);
  float wrap=max(dot(n,Ln)*.5+.5,0.);
  vec3 key=vec3(1.,.93,.80);
  vec3 sky=vec3(.70,.76,.86);
  float leaf=1.;
  if(u_leafOn>.5){
    vec2 lu=gl_FragCoord.xy*u_leafT.xy+u_leafT.zw;
    leaf=.85+.55*texture2D(u_leaf,lu).a;
  }
  // ambient: bounce from the pale celadon dish below, cool sky above
  vec3 amb=mix(vec3(.36,.34,.28),mix(vec3(.44,.46,.52),vec3(.42,.34,.30),u_p),.5+.5*n.y)*.62;
  vec3 col=base*(key*dif*leaf*1.08+amb+vec3(.05)*wrap)*ao;
  // shine lives on the polished ridge tops: sharp glints and a broad sheen, plus a faint canopy
  // reflection; the grooves stay matt
  vec3 Hh=normalize(Ln+vec3(0.,0.,1.));
  float qs=u_p*mix(.25,1.,h)*(1.-chip);
  float nh=max(dot(n,Hh),0.);
  float sp=pow(nh,mix(8.,120.,qs))*mix(.05,.75,qs)+pow(nh,mix(4.,26.,qs))*mix(0.,.22,qs);
  col+=key*sp*ao*leaf;
  float fr=pow(1.-max(n.z,0.),4.);
  col+=mix(sky,vec3(1.,.8,.65),u_p)*fr*mix(.04,.14,qs)*ao;
  vec3 rf=reflect(vec3(0.,0.,-1.),n);
  vec3 env=mix(vec3(.10,.08,.06),vec3(1.,.93,.82),smoothstep(.2,.95,dot(rf,Ln)));
  col+=env*mix(0.,.2,smoothstep(.2,1.,qs))*mix(.3,1.,fr)*ao;
  // jade: a translucent warm glow on the rim away from the light
  float jade=smoothstep(.6,1.,u_p)*.3;
  float away=max(0.,-dot(normalize(n.xy+1e-4),normalize(Ln.xy)));
  col+=vec3(.85,.32,.12)*jade*pow(1.-max(n.z,0.),1.5)*(.35+.65*away)*(1.-chip);
  return vec4(col*cov,cov);
}

void main(){
  vec2 F=gl_FragCoord.xy;
  vec2 P0=(F-u_c0)/u_R;
  vec2 P1=(F-u_c1)/u_R;
  float z0,z1;
  vec4 a=nut(P0,u_m0,u_k0,(u_c1-u_c0)/u_R,z0);
  vec4 b=nut(P1,u_m1,u_k1,(u_c0-u_c1)/u_R,z1);
  vec4 top=z0>=z1?a:b,bot=z0>=z1?b:a;
  vec4 c=top+bot*(1.-top.a);
  // soft shadows on the dish, cast down and right (the key light is top left)
  vec2 off=vec2(.16,-.2);
  float s0=1.-smoothstep(.55,1.35,length(P0-off));
  float s1=1.-smoothstep(.55,1.35,length(P1-off));
  float sh=1.-(1.-.5*s0)*(1.-.5*s1);
  // a tighter contact shadow right under each nut
  float t0=1.-smoothstep(.75,1.08,length(P0-off*.3));
  float t1=1.-smoothstep(.75,1.08,length(P1-off*.3));
  sh=1.-(1.-sh)*(1.-.35*t0)*(1.-.35*t1);
  gl_FragColor=c+vec4(0.,0.,0.,sh)*(1.-c.a);
}
`

export type NutState = {
  /** centres in canvas CSS px (y down) */
  c: [[number, number], [number, number]]
  R: number
  /** object -> world rotations, column-major, 2 x 9 */
  m: Float32Array
  p: number
  chips: [Float32Array, Float32Array] // 15 floats each
  heal: number
}

export type Nuts = {
  draw(s: NutState): void
  resize(w: number, h: number, dpr: number): void
  setLeaf(img: TexImageSource | null): void
  /** uv = (fragX * a + c, fragY * b + d) */
  setLeafT(a: number, b: number, c: number, d: number): void
  lost(): boolean
  dispose(): void
}

export function makeNuts(canvas: HTMLCanvasElement, mapW = 1024): Nuts | null {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false }) as WebGLRenderingContext | null
  if (!gl) return null
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(s))
      return null
    }
    return s
  }
  const vs = sh(gl.VERTEX_SHADER, VS)
  const fs = sh(gl.FRAGMENT_SHADER, FS)
  if (!vs || !fs) return null
  const pr = gl.createProgram()!
  gl.attachShader(pr, vs)
  gl.attachShader(pr, fs)
  gl.linkProgram(pr)
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null
  gl.useProgram(pr)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const al = gl.getAttribLocation(pr, 'a')
  gl.enableVertexAttribArray(al)
  gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0)
  const U = (n: string) => gl.getUniformLocation(pr, n)
  const u = {
    map: U('u_map'),
    leaf: U('u_leaf'),
    res: U('u_res'),
    c0: U('u_c0'),
    c1: U('u_c1'),
    R: U('u_R'),
    m0: U('u_m0'),
    m1: U('u_m1'),
    p: U('u_p'),
    d: U('u_d'),
    g: U('u_g'),
    k0: U('u_k0[0]'),
    k1: U('u_k1[0]'),
    kh: U('u_kh'),
    leafT: U('u_leafT'),
    leafOn: U('u_leafOn'),
  }
  const mapTex = (unit: number) => {
    const t = gl.createTexture()!
    gl.activeTexture(unit)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  const lo = mapTex(gl.TEXTURE3)
  const tex = mapTex(gl.TEXTURE0)
  const t0 = performance.now()
  const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)
  const gpu = !!hp && hp.precision >= 23 && gpuBake(gl, tex, lo, mapW, sh, buf!)
  if (!gpu) {
    const b = bake()
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, lo)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, b.w, b.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, b.data)
  }
  Object.assign(bakeInfo, { gpu, ms: performance.now() - t0, w: gpu ? mapW : 512 })
  gl.useProgram(pr)
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.enableVertexAttribArray(al)
  gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0)
  gl.uniform1i(u.map, 0)
  gl.uniform1i(U('u_lo'), 3)
  const leafTex = gl.createTexture()
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, leafTex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]))
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.uniform1i(u.leaf, 1)
  gl.uniform1f(u.leafOn, 0)
  gl.uniform2f(u.d, DMIN, DMAX - DMIN)
  gl.uniform1f(u.g, GMAX)
  let dpr = 1
  let H = 0
  return {
    resize(w, h, d) {
      dpr = d
      H = Math.round(h * d)
      canvas.width = Math.round(w * d)
      canvas.height = H
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(u.res, canvas.width, canvas.height)
    },
    setLeaf(img) {
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, leafTex)
      if (img) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      }
      gl.activeTexture(gl.TEXTURE0)
      gl.uniform1f(u.leafOn, img ? 1 : 0)
    },
    setLeafT(a, b, c, d) {
      gl.uniform4f(u.leafT, a, b, c, d)
    },
    draw(s) {
      gl.uniform2f(u.c0, s.c[0][0] * dpr, H - s.c[0][1] * dpr)
      gl.uniform2f(u.c1, s.c[1][0] * dpr, H - s.c[1][1] * dpr)
      gl.uniform1f(u.R, s.R * dpr)
      gl.uniformMatrix3fv(u.m0, false, s.m.subarray(0, 9))
      gl.uniformMatrix3fv(u.m1, false, s.m.subarray(9, 18))
      gl.uniform1f(u.p, s.p)
      gl.uniform3fv(u.k0, s.chips[0])
      gl.uniform3fv(u.k1, s.chips[1])
      gl.uniform1f(u.kh, s.heal)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    lost: () => gl.isContextLost(),
    // the context is not lost on dispose: React's StrictMode mounts twice on the same canvas
    dispose() {
      gl.deleteTexture(tex)
      gl.deleteTexture(lo)
      gl.deleteTexture(leafTex)
      gl.deleteProgram(pr)
    },
  }
}

export const bakeInfo = { gpu: false, ms: 0, w: 0, drawMs: 0 }

/** draw the shell map into `tex` (RGBA8, mapW x mapW/2) with one pass; false if anything is missing */
function gpuBake(gl: WebGLRenderingContext, tex: WebGLTexture, lo: WebGLTexture, W: number, sh: (t: number, s: string) => WebGLShader | null, buf: WebGLBuffer) {
  const H = W / 2
  const fb = gl.createFramebuffer()
  const done = (ok: boolean) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.deleteFramebuffer(fb)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    return ok
  }
  const vs = sh(gl.VERTEX_SHADER, VS)
  const fs = sh(gl.FRAGMENT_SHADER, BAKE_FS)
  if (!vs || !fs) return done(false)
  const pr = gl.createProgram()!
  gl.attachShader(pr, vs)
  gl.attachShader(pr, fs)
  gl.linkProgram(pr)
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return done(false)
  gl.useProgram(pr)
  const perm = gl.createTexture()
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D, perm)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, 256, 1, 0, gl.ALPHA, gl.UNSIGNED_BYTE, PERM)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.uniform1i(gl.getUniformLocation(pr, 'u_perm'), 2)
  gl.uniform2f(gl.getUniformLocation(pr, 'u_size'), W, H)
  const part = gl.getUniformLocation(pr, 'u_part')
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  const al = gl.getAttribLocation(pr, 'a')
  gl.enableVertexAttribArray(al)
  gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0)
  gl.viewport(0, 0, W, H)
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
  let ok = true
  let drawMs = 0
  const px = new Uint8Array(4)
  for (const [i, t, unit] of [[0, tex, gl.TEXTURE0], [1, lo, gl.TEXTURE3]] as const) {
    gl.activeTexture(unit)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      ok = false
      break
    }
    // unbind the target from its sampler unit while drawing into it
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.uniform1f(part, i)
    const t0 = performance.now()
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    // read one pixel back so the time covers the GPU's work, not just the submission
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
    drawMs += performance.now() - t0
    gl.bindTexture(gl.TEXTURE_2D, t)
  }
  bakeInfo.drawMs = drawMs
  gl.deleteProgram(pr)
  gl.deleteTexture(perm)
  return done(ok && gl.getError() === gl.NO_ERROR)
}
