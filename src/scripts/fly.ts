// The flight through the work on the home page.
//
// Every project is one picture (public/fly/<project>-l.webp) with a depth map
// (-d.webp). Each picture holds an opening: the gap between two salt packs, the
// lens of a pair of glasses, a seed packet, a train window. Openings that are not
// four-sided (a door left ajar, a bottle) have a mask (-m.webp): the distance to
// the edge of the opening, grey = the edge, darker = inside. Scrolling moves the
// camera through that opening into the next picture. The last one is a car park
// with real perspective, driven through until the daylight fills the screen.
//
// Positions live in src/data/fly.json, in pixels of the picture. Without WebGL 2,
// or with reduced motion, none of this runs and the pictures simply stack.
//
// The first picture is on the page as an ordinary image from the start, framed by
// window.__flyRest (in Fly.astro) exactly as the camera frames it, so the canvas
// can take over without anybody noticing.

type Vec = [number, number];
declare global { interface Window { __flyRest: (s: Scene, W: number, H: number) => { c: Vec; k: number }; __flySmall: boolean } }
interface Frame { c: Vec; span: number }
interface Scene {
  project: string; w: number; h: number; tone: string; foot?: string; fit?: Vec; wide: Frame; tall: Frame;
  door?: { quad: number[]; r: number; mask?: boolean; box?: number[] }; swing?: boolean; from?: number; open?: Vec;
  tunnel?: { at: Vec; far: number };
}

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;

const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes, uMouse, uP;            // uP: where the opening sits on screen, px from centre
uniform sampler2D uA, uB, uAd, uBd, uAm;
uniform vec2 uAs, uBs;                    // picture sizes in picture px
uniform vec2 uAc, uBc, uBo;               // camera centre in the picture; screen offset of B
uniform float uAk, uBk;                   // picture px per screen px
uniform float uHasB, uOpen, uMask, uBlur, uSwing, uTime, uTun, uFar, uLight, uTunB, uTunnel, uShade;
uniform vec2 uVp, uBvp;
uniform mat3 uDoor, uLeaf;                // picture px -> opening 0..1 ; screen px -> swinging leaf 0..1
uniform vec4 uQuad01, uQuad23;
uniform vec3 uDs;                         // opening w, h (screen px) and corner radius
uniform int uN;

float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }

vec3 plate(sampler2D t, sampler2D d, vec2 size, vec2 q, float k){
  vec2 uv = q/size;
  float z = texture(d, clamp(uv,0.,1.)).r;
  uv += uMouse*(z-.38)*vec2(.022,.015)*vec2(k*uRes.x/size.x, k*uRes.y/size.y);
  return texture(t, clamp(uv, .0015, .9985)).rgb;
}
// A room with one vanishing point: floor, ceiling and walls slide past, the far end grows.
vec3 tunnel(sampler2D t, vec2 size, vec2 q, vec2 vp, float go){
  vec2 p = (q-vp)/size.x;
  float box = max(max(p.y*1.95, -p.y*3.2), abs(p.x)*1.15);
  float far = uFar/max(1.-go*uFar, .015);
  float w = max(box, far);
  p += -uMouse*vec2(.012,.006)*w;
  p /= 1.+go*w;
  vec2 lo = -vp/size.x, hi = (size-vp)/size.x;
  float f = 1.;                           // past the edge of the picture: carry on along the same ray
  if(p.y>hi.y*.985) f=min(f,hi.y*.985/p.y);
  if(p.y<lo.y*.985) f=min(f,lo.y*.985/p.y);
  if(p.x>hi.x*.985) f=min(f,hi.x*.985/p.x);
  if(p.x<lo.x*.985) f=min(f,lo.x*.985/p.x);
  vec3 c = texture(t,(p*f*size.x+vp)/size).rgb;
  return c*mix(1., pow(f,1.6), .8);
}
float door(vec2 q, out vec2 u){
  if(uMask>.5){ u=vec2(.5); return (texture(uAm,clamp(q/uAs,0.,1.)).r*255.-127.5)/255.*128./uAk; }
  vec3 h = uDoor*vec3(q,1.); u = h.xy/h.z;
  vec2 b = uDs.xy*.5; float r = uDs.z*min(uDs.x,uDs.y);
  vec2 d = abs((u-.5)*uDs.xy)-b+r;
  return length(max(d,0.))+min(max(d.x,d.y),0.)-r;   // in screen px, negative inside
}
vec3 scene(vec2 s){
  vec2 qa = uAc+s*uAk;
  vec3 a = uTunnel>.5 ? tunnel(uA,uAs,qa,uVp,uTun) : plate(uA,uAd,uAs,qa,uAk);
  if(uHasB<.5) return a;
  vec2 u; float sd = door(qa,u);
  float in0 = clamp(.5-sd,0.,1.)*uOpen;
  if(in0>0.){
    vec2 qb = uBc+(s-uBo)*uBk;
    vec3 b = uTunB>.5 ? tunnel(uB,uBs,qb,uBvp,0.) : plate(uB,uBd,uBs,qb,uBk);
    float edge = exp(sd/(.045*min(uDs.x,uDs.y)));
    b *= 1.-.55*edge*uShade;
    a = mix(a,b,in0);
  }
  if(uSwing>.001){
    vec3 l = uLeaf*vec3(s,1.); vec2 v = l.xy/l.z;
    if(l.z>0. && v.x>0. && v.x<1. && v.y>0. && v.y<1.){
      vec2 q = mix(mix(uQuad01.xy,uQuad01.zw,v.x), mix(uQuad23.zw,uQuad23.xy,v.x), v.y);
      vec3 c = uSwing<1.5707 ? texture(uA,q/uAs).rgb : vec3(.93,.89,.80)*(.86+.14*v.x);
      float e = min(min(v.x,1.-v.x)*uDs.x, min(v.y,1.-v.y)*uDs.y);
      a = mix(a, c*(.55+.45*abs(cos(uSwing))), clamp(e+.5,0.,1.));
    }
  }
  return a;
}
void main(){
  vec2 s = gl_FragCoord.xy-uRes*.5; s.y = -s.y;
  vec3 c = vec3(0.);
  if(uBlur<.004) c = scene(s);
  else {
    float j = hash(gl_FragCoord.xy+fract(uTime)*61.), tot = 0.;
    for(int i=0;i<uN;i++){
      float t = (float(i)+j)/float(uN);
      c += scene(uP+(s-uP)*(1.-uBlur*t)); tot += 1.;
    }
    c /= tot;
  }
  vec2 v = s/uRes; c *= 1.-.30*dot(v,v)*(1.-uLight);
  float ld = length(s-uP)/length(uRes);
  c = mix(c, vec3(1.), smoothstep(0.,1., clamp(uLight*1.9-ld*.9,0.,1.)));
  c += (hash(gl_FragCoord.xy+uTime)-.5)*.014*(1.-uLight);
  o = vec4(c,1.);
}`;

/* ---------- small maths ---------- */
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const norm = (v: number, a: number, b: number) => clamp((v - a) / (b - a || 1));
const smooth = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
// 0..1 square -> four corners (tl, tr, br, bl), column-major for WebGL
function square(q: number[]) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
  return [x1 - x0 + g * x1, y1 - y0 + g * y1, g, x3 - x0 + h * x3, y3 - y0 + h * y3, h, x0, y0, 1];
}
function invert(m: number[]) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, D = a * A + b * B + c * C;
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / D);
}

export function initFly(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!;
  const view = canvas.parentElement!;
  const touch = !matchMedia('(hover: hover) and (pointer: fine)').matches;
  const scenes: Scene[] = JSON.parse(root.dataset.fly!);
  const base = root.dataset.base!;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return false;
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const locs = new Map<string, WebGLUniformLocation | null>();
  const L = (n: string) => { if (!locs.has(n)) locs.set(n, gl.getUniformLocation(prog, n)); return locs.get(n)!; };
  const f1 = (n: string, v: number) => gl.uniform1f(L(n), v);
  const f2 = (n: string, v: Vec) => gl.uniform2f(L(n), v[0], v[1]);

  /* ---------- pictures ---------- */
  const small = window.__flySmall;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const tex: ({ c: WebGLTexture; d: WebGLTexture; m: WebGLTexture | null } | null)[] = scenes.map(() => null);
  const jobs: (Promise<void> | null)[] = scenes.map(() => null);
  // Handing a picture to the graphics card takes a moment, so it waits for a pause
  // in the scrolling unless the camera is about to need it.
  const calm = (i: number) => new Promise<void>((done) => {
    const ask = () => (Math.abs(target - pos) < 0.001 && blur < 0.004) || i <= Math.floor(Math.max(pos, target)) + 1 ? done() : setTimeout(ask, 90);
    ask();
  });
  const upload = async (url: string, i: number) => {
    const r = await fetch(url, { priority: i <= Math.floor(pos) + 1 ? 'high' : 'low' } as RequestInit); if (!r.ok) throw new Error(url);
    const bmp = await createImageBitmap(await r.blob());
    await calm(i);
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    bmp.close();
    return t;
  };
  const load = (i: number) => {
    if (i >= scenes.length) return Promise.resolve();
    return (jobs[i] ??= Promise.all([upload(`${base}${scenes[i].project}-${small ? 's' : 'l'}.webp`, i), upload(`${base}${scenes[i].project}-d.webp`, i), scenes[i].door?.mask ? upload(`${base}${scenes[i].project}-m.webp`, i) : null])
      .then(([c, d, m]) => { tex[i] = { c, d, m }; draw = true; })
      .catch((e) => { jobs[i] = null; throw e; }));
  };
  // Everything else is fetched one picture at a time, nearest first.
  let queued = false;
  const loadRest = async () => {
    if (queued) return;
    queued = true;
    let misses = 0;
    while (misses < 4) {
      const at = Math.floor(Math.max(pos, 0));
      const next = scenes.map((_, k) => k).filter((k) => !tex[k]).sort((a, b) => (a < at ? 50 : 0) + Math.abs(a - at) - ((b < at ? 50 : 0) + Math.abs(b - at)))[0];
      if (next === undefined) break;
      try { await load(next); } catch { misses++; await new Promise((r) => setTimeout(r, 1200 * misses)); }
    }
    queued = false;
  };

  /* ---------- camera ---------- */
  let W = 1, H = 1, dpr = 1, quality = 1, draw = true;
  const size = () => {
    dpr = Math.min(devicePixelRatio, small ? 2 : 1.6) * quality;
    // Very large screens: past about four megapixels nobody sees the difference, but the card feels it.
    dpr *= Math.min(1, Math.sqrt(4.2e6 / Math.max(1, canvas.clientWidth * canvas.clientHeight * dpr * dpr)));
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (w === W && h === H) return;           // phones report a resize whenever the address bar moves
    W = w; H = h;
    canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H); draw = true;
  };
  const rest = (s: Scene) => window.__flyRest(s, W, H);

  const n = scenes.length;
  const caps = [...root.querySelectorAll<HTMLElement>('[data-cap]')];
  const tabs = [...root.querySelectorAll<HTMLElement>('[data-tab]')];
  const html = document.documentElement;
  const mouse: Vec = [0, 0], look: Vec = [0, 0];
  let target = 0, pos = 0, last = performance.now(), blur = 0, prevZ = 0, prevI = -1, readyT = 0, shown = -1, step = 1;
  const progress = () => clamp(-root.getBoundingClientRect().top / Math.max(1, root.offsetHeight - view.offsetHeight)) * n;

  const frame = (p: number, now: number) => {
    const i = Math.min(n - 1, Math.floor(p)), f = clamp(p - i), s = scenes[i], A = tex[i];
    if (!A) return false;
    const r = rest(s);
    const e = smooth(norm(f, 0.2, 1));
    const breathe = 1 - 0.035 * norm(f, 0, 0.6) * (s.tunnel ? 0 : 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.c); gl.uniform1i(L('uA'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, A.d); gl.uniform1i(L('uAd'), 1);
    gl.uniform1i(L('uB'), 2); gl.uniform1i(L('uBd'), 3); gl.uniform1i(L('uAm'), 4);
    if (A.m) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, A.m); }
    f1('uMask', A.m ? 1 : 0);
    f2('uRes', [W, H]); f2('uMouse', look); f2('uAs', [s.w, s.h]); f1('uTime', (now / 1000) % 10);
    f1('uHasB', 0); f1('uSwing', 0); f1('uLight', 0); f1('uTunnel', s.tunnel ? 1 : 0); f1('uTun', 0); f1('uShade', 1);
    let z = 0;
    if (s.tunnel) {
      const T = 1 / s.tunnel.far, go = (1 - Math.pow(1 - norm(f, 0, 1), 2.1)) * T * 0.985;
      f2('uAc', r.c); f1('uAk', r.k); f2('uVp', s.tunnel.at); f1('uFar', s.tunnel.far); f1('uTun', go);
      f2('uP', [(s.tunnel.at[0] - r.c[0]) / r.k, (s.tunnel.at[1] - r.c[1]) / r.k]);
      f1('uLight', smooth(norm(f, 0.52, 0.95)));
      z = Math.log(1 + go * 0.35);
    } else {
      const next = scenes[i + 1], B = tex[i + 1];
      const q = s.door!.quad, cx = (q[0] + q[2] + q[4] + q[6]) / 4, cy = (q[1] + q[3] + q[5] + q[7]) / 4;
      const dw = Math.min(q[2] - q[0], q[4] - q[6]), dh = Math.min(q[7] - q[1], q[5] - q[3]);
      const full = Math.max((W * r.k) / dw, (H * r.k) / dh) * (s.door!.r ? 1.5 : 1.16);   // zoom at which the opening covers the screen
      z = Math.log(full) * e;
      const k = (r.k * breathe) / Math.exp(z);
      const p0: Vec = [(cx - r.c[0]) / (r.k * breathe), (cy - r.c[1]) / (r.k * breathe)];
      const pan = 1 - Math.pow(1 - e, 2.2);
      const P: Vec = [p0[0] * (1 - pan), p0[1] * (1 - pan)];
      const c: Vec = [cx - P[0] * k, cy - P[1] * k];
      f2('uAc', c); f1('uAk', k); f2('uP', P);
      const sw = dw / k, sh = dh / k;
      gl.uniform3f(L('uDs'), sw, sh, s.door!.r);
      gl.uniformMatrix3fv(L('uDoor'), false, invert(square(q)));
      f1('uOpen', s.open![1] ? smooth(norm(f, s.open![0], s.open![1])) : 1);
      f1('uShade', 1 - norm(e, 0.55, 0.9));
      if (B) {
        const rb = rest(next);
        let grow = Math.exp(Math.log(s.from!) * (1 - e));
        if (!next.tunnel) {
          // Never so small that the edge of the next picture shows inside the opening.
          const b = s.door!.box ?? [Math.min(q[0], q[6]), Math.min(q[1], q[3]), Math.max(q[2], q[4]), Math.max(q[5], q[7])];
          const need = (edge: number, screen: number, have: number) => (Math.min(edge, screen) * 1.03) / (have / rb.k);
          grow = Math.max(grow,
            need((cx - b[0]) / k, W / 2 + P[0], rb.c[0]), need((b[2] - cx) / k, W / 2 - P[0], next.w - rb.c[0]),
            need((cy - b[1]) / k, H / 2 + P[1], rb.c[1]), need((b[3] - cy) / k, H / 2 - P[1], next.h - rb.c[1]));
          grow = Math.min(grow, Math.max(1, lerp(1.2, 1, norm(e, 0.6, 1))));
        }
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, B.c);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, B.d);
        f1('uHasB', 1); f2('uBs', [next.w, next.h]); f2('uBc', rb.c); f1('uBk', rb.k / grow); f2('uBo', P);
        f1('uTunB', next.tunnel ? 1 : 0); if (next.tunnel) { f2('uBvp', next.tunnel.at); f1('uFar', next.tunnel.far); }
        if (s.swing) {
          // The packet opens like a cupboard door, hinged on its left edge, towards the viewer.
          const a = smooth(norm(f, 0.12, 0.62)) * 2.02;
          if (a < 0.002) f1('uHasB', 0);
          else {
            const pt = (x: number, y: number): Vec => [(x - c[0]) / k, (y - c[1]) / k];
            const tl = pt(q[0], q[1]), tr = pt(q[2], q[3]), br = pt(q[4], q[5]), bl = pt(q[6], q[7]);
            const D = Math.max(W, H) * 1.5, depth = Math.min(Math.sin(a) * sw, D * 0.8), m = D / (D - depth);
            const out = (h: Vec, v: Vec): Vec => { const x = h[0] + (v[0] - h[0]) * Math.cos(a), y = h[1] + (v[1] - h[1]) * Math.abs(Math.cos(a)); return [x * m, y * m]; };
            const TR = out(tl, tr), BR = out(bl, br);
            gl.uniformMatrix3fv(L('uLeaf'), false, invert(square([...tl, ...TR, ...BR, ...bl])));
            gl.uniform4f(L('uQuad01'), q[0], q[1], q[2], q[3]); gl.uniform4f(L('uQuad23'), q[4], q[5], q[6], q[7]);
            f1('uSwing', a);
          }
        }
      }
    }
    const v = i === prevI ? Math.abs(z - prevZ) / step : blur;      // per 1/60 s, whatever the screen's rate
    prevZ = z; prevI = i;
    blur = lerp(blur, clamp(v * 1.35, 0, 0.22), 1 - Math.pow(0.65, step));
    f1('uBlur', blur < 0.004 ? 0 : blur); gl.uniform1i(L('uN'), small ? 5 : 8);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };

  let visible = true;

  /* ---------- words over the picture ---------- */
  const words = (p: number) => {
    if (!visible) return;
    const i = Math.min(n - 1, Math.floor(p)), f = p - i;
    const cur = f > 0.72 && i < n - 1 ? i + 1 : i;
    caps.forEach((c, k) => {
      const d = p - k;                                   // 0 at rest, negative while arriving
      const on = d > -0.13 && d < (k === n - 1 ? 0.42 : 0.3);
      c.classList.toggle('is-on', on);
      if (on) c.style.setProperty('--gone', clamp((d - 0.06) / 0.24).toFixed(3));
    });
    const tone = i === n - 1 && f > 0.62 ? 'light' : f > 0.72 && i < n - 1 ? scenes[i + 1].tone : scenes[i].tone;
    if (html.dataset.hero !== tone) html.dataset.hero = tone;
    root.classList.toggle('is-leaving', i === n - 1 && f > 0.45);
    root.classList.toggle('is-day', i === n - 1 && f > 0.76);   // bright enough to read the introduction
    const foot = tone === scenes[cur].tone ? scenes[cur].foot ?? tone : tone;
    if (root.dataset.foot !== foot) root.dataset.foot = foot;
    if (cur !== shown) {
      shown = cur;
      tabs.forEach((t, k) => (k === cur ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current')));
      root.classList.toggle('is-first', cur === 0);
    }
  };

  /* ---------- loop ---------- */
  let raf = 0, slow = 16, resize = false, raw = -1, moved = 0, dir = 1, hold: number | null = null, soft = 0;
  const tick = (now: number) => {
    if (!visible || document.hidden) { raf = 0; return; }   // also keeps the menu's colour from being set again after leaving
    raf = requestAnimationFrame(tick);
    if (resize) { resize = false; size(); }     // before drawing, so the cleared canvas is never shown
    const dt = Math.min(64, now - last); last = now; step = Math.max(0.25, dt / 16.67);

    // Where the page is, and where the camera should go. When the scrolling stops between
    // two projects, the camera finishes the move (or goes back) by itself.
    const y = progress();
    if (raw < 0) raw = y;
    if (Math.abs(y - raw) > 0.0004) {
      dir = y > raw ? 1 : -1; moved = now;
      if (hold !== null && ((dir > 0 && y >= hold) || (dir < 0 && y <= hold) || (hold - y) * dir < 0)) { hold = null; soft = 1; }
      raw = y;
    } else if (hold === null && now - moved > 170) {
      const i = Math.floor(y), f = y - i;
      if (i < n - 1 && f > 0.24 && f < 0.995) hold = f > (dir > 0 ? 0.42 : 0.78) ? i + 1 : i + 0.12;
    }
    target = hold ?? y;
    // Never fly into a picture that has not arrived yet.
    const at = clamp(Math.floor(pos), 0, n - 1);
    if (target > at + 0.2 && at < n - 1 && !tex[at + 1]) target = Math.max(pos, at + 0.2);

    soft = Math.max(0, soft - dt / 700);
    const tau = hold !== null ? 230 : lerp(touch ? 85 : 55, 230, soft);
    pos += (target - pos) * (1 - Math.exp(-dt / tau));
    if (Math.abs(target - pos) < 0.0003) pos = target;

    const p = Math.min(pos, n - 0.0001);
    root.dataset.at = p.toFixed(3);
    const moving = pos !== target || blur > 0.002;
    if (!touch) {
      const breath: Vec = [Math.sin(now / 3100) * 0.16, Math.cos(now / 4300) * 0.12], grip = 1 - Math.pow(0.945, step);
      look[0] += (mouse[0] + breath[0] - look[0]) * grip; look[1] += (mouse[1] + breath[1] - look[1]) * grip;
    }
    // Phones draw only when something moves, which keeps them cool and saves the battery.
    if (!touch || moving || draw) { draw = false; frame(p, now); words(p); }

    // Slower machines get a smaller canvas rather than a stutter, changed while the picture is still.
    if (moving) slow = lerp(slow, dt, 0.05);
    if (slow > 23 && quality > 0.5 && !moving && readyT && now - readyT > 600) { quality *= slow > 34 ? 0.68 : 0.82; slow = 16; resize = true; }
  };
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { draw = true; wake(); } else { root.classList.add('is-day'); delete html.dataset.hero; } }).observe(root);
  document.addEventListener('visibilitychange', () => { draw = true; wake(); });
  addEventListener('resize', () => { resize = true; draw = true; });
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => { mouse[0] = (e.clientX / innerWidth - 0.5) * -2; mouse[1] = (e.clientY / innerHeight - 0.5) * -2; }, { passive: true });

  // Names jump straight to a scene; a click on the picture opens the project on screen.
  const goTo = (k: number) => {
    const y = root.getBoundingClientRect().top + scrollY + (k / n) * (root.offsetHeight - view.offsetHeight) + 1;
    const lenis = (window as unknown as { __lenis?: { scrollTo: (t: number, o?: object) => void } }).__lenis;
    if (lenis) lenis.scrollTo(y, { duration: Math.min(2.6, 1.1 + Math.abs(k - pos) * 0.3) }); else window.scrollTo({ top: y, behavior: 'smooth' });
  };
  tabs.forEach((t, k) => t.addEventListener('click', (e) => { e.preventDefault(); goTo(k); }));
  caps.forEach((c, k) => c.querySelectorAll('a').forEach((a) => a.addEventListener('focus', () => { if (a.matches(':focus-visible') && Math.abs(pos - k) > 0.2) goTo(k); })));
  canvas.addEventListener('click', () => { caps[clamp(Math.round(pos), 0, n - 1)].querySelector<HTMLAnchorElement>('[data-open]')?.click(); });

  size();
  const start = Math.min(n - 1, Math.floor(progress()));
  pos = progress();
  words(pos);
  // The still picture settles first; the canvas then takes its place, frame for frame.
  const settled = new Promise((r) => setTimeout(r, Math.max(0, 1500 - performance.now())));
  Promise.all([load(start), settled]).then(() => {
    resize = false; size(); pos = progress(); draw = true;
    requestAnimationFrame((t) => { frame(Math.min(pos, n - 0.0001), t); root.classList.add('is-ready'); readyT = t; });
    return loadRest();
  }).catch(() => { root.classList.remove('is-live'); delete html.dataset.hero; });
  addEventListener('online', () => { loadRest(); });
  wake();
  return true;
}
