// The gallery: two round rooms with the projects on their walls. It draws a picture only
// when something moves, so an open page costs nothing while the visitor looks at it.
import { program, viewProjection, unitBox, ROOM_VS, ROOM_FS, FLOOR_FS, ITEM_VS, ITEM_FS, type GL, type Pose } from './gl';
import { specs, buildRoom, slotAngle, dir, DOOR, STRIDE, TAU, type RoomSpec } from './rooms';

export interface Work { id: string; room: number; slot: number; kind: 'work' | 'reel' | 'free'; title: string; sub: string; text: string; href?: string; src: string; srcset: [number, string][]; ratio: number; film?: string; bg: string; accent: string }
export interface GalleryData { works: Work[]; rooms: string[]; name: string; line: string; role: string; light: string[] }

interface Item extends Work { a: number; X: number[]; Z: number[]; c: number[]; w: number; h: number; tex?: WebGLTexture; size: number; want: number; ready: number; lift: number; vid?: HTMLVideoElement; vtex?: WebGLTexture; vmix: number; vfit: number[]; frame: boolean }
interface Room { s: RoomSpec; vao: WebGLVertexArrayObject; floorAt: number; floorCount: number; light?: WebGLTexture; text?: WebGLTexture; labels?: WebGLTexture; items: Item[]; open: number }

const INK = [0.055, 0.052, 0.048];
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const near = (a: number) => a - TAU * Math.round(a / TAU);
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const soft = (t: number) => 1 - (1 - t) ** 3;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const Y = 2.5; // the middle of every picture

export type Hit = { kind: 'work'; item: Item } | { kind: 'door' } | null;
type Mode = { m: 'orbit' } | { m: 'close'; item: Item };

export function createGallery(canvas: HTMLCanvasElement, gl: GL, data: GalleryData, opt: { calm: boolean; saving: boolean; free: () => { r: number; b: number; t: number }; onChange: () => void; start?: { room: number; yaw: number }; intro: boolean }) {
  const room = program(gl, ROOM_VS, ROOM_FS), floor = program(gl, ROOM_VS, FLOOR_FS), item = program(gl, ITEM_VS, ITEM_FS);
  [room, floor, item].forEach((p) => p.ok());
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  /* ---------- Shapes ---------- */
  const buffer = (type: number, d: BufferSource) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, d, gl.STATIC_DRAW); };
  const attrs = (stride: number, ...sizes: number[]) => { let o = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, o * 4); o += n; }); };
  const rooms: Room[] = specs.map((s, r) => {
    const m = buildRoom(s), vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    buffer(gl.ARRAY_BUFFER, m.v); attrs(STRIDE, 3, 3, 2, 4);
    buffer(gl.ELEMENT_ARRAY_BUFFER, m.i);
    const items = data.works.filter((w) => w.room === r).map((w): Item => {
      const a = slotAngle(s, w.slot), [ox, oz] = dir(a), width = s.pic, h = width / w.ratio, d = Math.sqrt(s.R * s.R - (width / 2) ** 2) - 0.035;
      return { ...w, a, X: [-oz, 0, ox], Z: [-ox, 0, -oz], c: [s.x + ox * d, Y, s.z + oz * d], w: width, h, size: 0, want: 0, ready: 0, lift: 0, vmix: 0, vfit: [1, 1], frame: false };
    });
    return { s, vao, floorAt: m.floorAt, floorCount: m.floorCount, items, open: 0 };
  });
  const boxVao = gl.createVertexArray()!, box = unitBox();
  gl.bindVertexArray(boxVao);
  buffer(gl.ARRAY_BUFFER, box.v); attrs(8, 3, 3, 2);
  buffer(gl.ELEMENT_ARRAY_BUFFER, box.i);
  gl.bindVertexArray(null);

  /* ---------- Pictures of light, lettering and work ---------- */
  const texture = (src: TexImageSource, wrap: boolean, mips = true) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mips) { gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    return t;
  };
  const load = async (src: string, first = false) => { const i = new Image(); if (first) i.fetchPriority = 'high'; i.src = src; await i.decode(); return i; };

  // Concrete and plaster: soft noise that repeats without a seam.
  const grain = (() => {
    const N = 256, f = new Float32Array(N * N);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let o = 4, amp = 1; o <= 128; o *= 2, amp *= 0.56) {
      const g = Array.from({ length: o * o }, rnd), st = N / o;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const gx = x / st, gy = y / st, x0 = gx | 0, y0 = gy | 0, u = gx - x0, v = gy - y0, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), x1 = (x0 + 1) % o, y1 = (y0 + 1) % o;
        f[y * N + x] += amp * mix(mix(g[y0 * o + x0], g[y0 * o + x1], su), mix(g[y1 * o + x0], g[y1 * o + x1], su), sv);
      }
    }
    let lo = 1e9, hi = -1e9;
    f.forEach((n) => { lo = Math.min(lo, n); hi = Math.max(hi, n); });
    const px = new Uint8ClampedArray(N * N * 4);
    f.forEach((n, i) => { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = ((n - lo) / (hi - lo)) * 255; px[i * 4 + 3] = 255; });
    const t = texture(new ImageData(px, N, N), true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return t;
  })();

  /* Lettering is drawn once with the site's own typeface. One metre is PX pixels. */
  const PX = innerWidth < 760 ? 150 : 220;
  const sheet = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.round(w * PX); c.height = Math.round(h * PX); const x = c.getContext('2d')!; x.scale(PX, PX); x.textBaseline = 'alphabetic'; return { c, x }; };
  const say = (x: CanvasRenderingContext2D, t: string, px: number, py: number, size: number, weight: number, alpha: number, track = -0.03, max = 99) => {
    // Canvas lettering below one unit is not reliable everywhere, so it is drawn large and scaled.
    x.save(); x.translate(px, py); x.scale(size / 100, size / 100);
    x.font = `${weight} 100px Mona, "Mona Fallback", Arial, sans-serif`;
    if ('letterSpacing' in x) x.letterSpacing = `${track * 100}px`;
    x.fillStyle = `rgba(0,0,0,${alpha})`;
    const lines: string[] = [];
    let line = '';
    t.split(' ').forEach((w) => { const n = line ? `${line} ${w}` : w; if (line && x.measureText(n).width > (max * 100) / size) { lines.push(line); line = w; } else line = n; });
    lines.push(line);
    lines.forEach((l, i) => x.fillText(l, 0, i * 124));
    const wide = Math.max(...lines.map((l) => x.measureText(l).width)) * (size / 100);
    x.restore();
    return { lines: lines.length, wide };
  };
  const LW = 4.1, LH = 0.72; // a label
  const letter = () => rooms.forEach((R, r) => {
    const t = sheet(4.4, 2.6);
    if (r === 0) {
      say(t.x, data.name, 0, 0.78, 0.74, 760, 1, -0.05);
      const l = say(t.x, data.line, 0.03, 1.27, 0.3, 640, 1, -0.03, 4.3);
      say(t.x, data.role, 0.03, 1.27 + l.lines * 0.372 + 0.06, 0.19, 480, 0.66, -0.01, 4.2);
    } else {
      const l = say(t.x, data.rooms[1], 0, 0.62, 0.62, 760, 1, -0.045, 4.4);
      say(t.x, `${R.items.filter((i) => i.kind === 'work').length} projects on this wall`, 0.03, 0.62 + (l.lines - 1) * 0.77 + 0.42, 0.24, 520, 0.7, -0.02);
    }
    R.text = texture(t.c, false);
    const L = sheet(LW, LH * (R.items.length + 3));
    R.items.forEach((w, i) => {
      if (w.kind === 'free') { say(L.x, w.title, 0.01, LH * i + 0.3, 0.32, 720, 1, -0.035); say(L.x, w.sub, 0.02, LH * i + 0.58, 0.18, 500, 0.75, -0.015); return; }
      say(L.x, w.title, 0.01, LH * i + 0.2, 0.2, 720, 1, -0.025);
      say(L.x, w.sub, 0.012, LH * i + 0.41, 0.128, 480, 0.72, -0.008, 3.9);
    });
    // Beside the door: what the other room holds.
    const n = R.items.length;
    say(L.x, 'Next room', 0.01, LH * n + 0.16, 0.13, 520, 0.7, -0.005);
    say(L.x, data.rooms[1 - r], 0.005, LH * n + 0.44, 0.24, 720, 1, -0.035, 1.6);
    R.labels = texture(L.c, false);
  });

  const queue: (() => void)[] = [];
  /* A picture first arrives small and is replaced by a sharper one when it is needed. */
  const need = (it: Item, width: number) => {
    if (it.kind === 'free') return;
    const pick = it.srcset.find(([w]) => w >= width) ?? it.srcset[it.srcset.length - 1];
    if (it.want >= pick[0]) return;
    it.want = pick[0];
    load(pick[1]).then((img) => {
      if (it.size > pick[0]) return;
      queue.push(() => { const old = it.tex; it.tex = texture(img, false); it.size = pick[0]; if (old) gl.deleteTexture(old); });
      wake();
    }).catch(() => { it.want = 0; });
  };
  const stock = (r: number) => {
    const R = rooms[r];
    if (!R.light) load(data.light[r], true).then((img) => { queue.push(() => { R.light = texture(img, true); }); wake(); });
    const first = [...R.items].sort((p, q) => Math.abs(near(p.a - yaw)) - Math.abs(near(q.a - yaw)));
    first.forEach((it, i) => setTimeout(() => need(it, 480), i < 6 ? 0 : 400 + i * 60));
    if (r === at || walk) sharpen(r);
  };
  /* What hangs in view gets a sharp picture, the rest waits. */
  const sharpen = (r: number) => { if (opt.saving) return; const s = specs[r], a = walk ? s.look : aim; rooms[r].items.forEach((it) => { if (Math.abs(near(it.a - a)) < (narrow ? 1.2 : 3.3) * (TAU / s.slots)) need(it, 960); }); };

  /* ---------- Where the visitor stands ---------- */
  let at = opt.start?.room ?? 0;
  let yaw = opt.start?.yaw ?? specs[at].look, aim = yaw, vel = 0;
  let mode: Mode = { m: 'orbit' };
  let W = 1, H = 1, dpr = 1, aspect = 1, narrow = false;
  let from: Pose | null = null, t0 = 0, span = 0, curveT = ease;
  let mx = 0, my = 0, px = 0, py = 0;
  let walk: { from: Pose; t0: number; to: number; turn: number; span: number } | null = null;
  let dim = 1;

  const orbit = (r: number, a: number): Pose => {
    const s = specs[r], back = s.R * (narrow ? 0.62 : 0.71), [dx, dz] = dir(a);
    const tan = narrow ? clamp(0.455 + (aspect - 0.46) * 0.3, 0.42, 0.56) : 0.56;
    return { x: s.x - dx * back, y: 1.85, z: s.z - dz * back, yaw: a, pitch: narrow ? 0.06 : 0.105, tan, sx: 0, sy: 0 };
  };
  const closeUp = (it: Item): Pose => {
    const f = opt.free(), w = 1 - f.r / W, h = 1 - (f.b + f.t) / H, tan = 0.42;
    const d = Math.max((it.w * (narrow ? 1.06 : 1.12)) / (2 * tan * aspect * w), (it.h * 1.16) / (2 * tan * h));
    const max = specs[it.room].R * 1.6, D = Math.min(d, max);
    return { x: it.c[0] + it.Z[0] * D, y: Y, z: it.c[2] + it.Z[2] * D, yaw: it.a, pitch: 0, tan, sx: -f.r / W, sy: (f.b - f.t) / H };
  };
  const goal = (): Pose => {
    if (mode.m === 'close') return closeUp(mode.item);
    const p = orbit(at, yaw);
    p.yaw += px * 0.05; p.pitch -= py * 0.03;
    return p;
  };
  const blend = (a: Pose, b: Pose, t: number): Pose => {
    const o = {} as Pose;
    (Object.keys(b) as (keyof Pose)[]).forEach((k) => { o[k] = k === 'yaw' ? a.yaw + near(b.yaw - a.yaw) * t : mix(a[k], b[k], t); });
    return o;
  };
  let pose: Pose = orbit(at, yaw);
  const glide = (ms: number, c = ease) => { from = { ...pose }; t0 = performance.now(); span = opt.calm ? 1 : ms; curveT = c; wake(); };

  /* ---------- Drawing ---------- */
  let mirror: { f: WebGLFramebuffer; t: WebGLTexture; w: number; h: number } | null = null;
  const setMirror = () => {
    const w = Math.max(2, Math.round(canvas.width / 2)), h = Math.max(2, Math.round(canvas.height / 2));
    if (mirror?.w === w && mirror.h === h) return;
    if (mirror) { gl.deleteFramebuffer(mirror.f); gl.deleteTexture(mirror.t); }
    const t = gl.createTexture()!, f = gl.createFramebuffer()!, z = gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.floor(Math.log2(Math.max(w, h))), gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.bindRenderbuffer(gl.RENDERBUFFER, z);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    mirror = { f, t, w, h };
  };
  const bind = (unit: number, t?: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t ?? null); };

  const put = (c: number[], X: number[], Z: number[], S: number[], kind: number, col: number[], a = 1, count = 36) => {
    gl.uniform3f(item.u('uC'), c[0], c[1], c[2]); gl.uniform3f(item.u('uX'), X[0], X[1], X[2]); gl.uniform3f(item.u('uZ'), Z[0], Z[1], Z[2]); gl.uniform3f(item.u('uS'), S[0], S[1], S[2]);
    gl.uniform1i(item.u('uKind'), kind); gl.uniform4f(item.u('uCol'), col[0], col[1], col[2], a);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  };

  const drawRoom = (R: Room, vp: Float32Array, flip: number) => {
    const s = R.s, step = TAU / s.slots, [dx, dz] = dir(s.look + s.door * step);
    gl.useProgram(room.p);
    gl.uniformMatrix4fv(room.u('uVP'), false, vp);
    gl.uniform3f(room.u('uAt'), s.x, 0, s.z); gl.uniform1f(room.u('uFlip'), flip); gl.uniform1f(room.u('uSky'), s.floor); gl.uniform1f(room.u('uDim'), dim);
    gl.uniform4f(room.u('uDoor'), dx, dz, DOOR.w / 2, DOOR.h);
    gl.uniform1i(room.u('uLight'), 0); gl.uniform1i(room.u('uGrain'), 1);
    bind(0, R.light); bind(1, grain);
    gl.frontFace(flip > 0 ? gl.CW : gl.CCW);
    gl.bindVertexArray(R.vao);
    gl.drawElements(gl.TRIANGLES, R.floorAt, gl.UNSIGNED_INT, 0);
    if (flip > 0 && mirror) {
      gl.useProgram(floor.p);
      gl.uniformMatrix4fv(floor.u('uVP'), false, vp);
      gl.uniform3f(floor.u('uAt'), s.x, 0, s.z); gl.uniform1f(floor.u('uFlip'), 1); gl.uniform1f(floor.u('uSky'), s.floor); gl.uniform1f(floor.u('uDim'), dim);
      gl.uniform3f(floor.u('uEye'), pose.x - s.x, pose.y, pose.z - s.z); gl.uniform2f(floor.u('uRes'), canvas.width, canvas.height);
      gl.uniform1f(floor.u('uR'), s.R); gl.uniform1f(floor.u('uLod'), 6);
      gl.uniform1i(floor.u('uLight'), 0); gl.uniform1i(floor.u('uGrain'), 1); gl.uniform1i(floor.u('uMirror'), 2);
      bind(2, mirror.t);
      gl.drawElements(gl.TRIANGLES, R.floorCount, gl.UNSIGNED_INT, R.floorAt * 4);
    }
  };

  const drawItems = (R: Room, vp: Float32Array, flip: number) => {
    const s = R.s, step = TAU / s.slots, close = mode.m === 'close' ? mode.item : null;
    gl.useProgram(item.p);
    gl.uniformMatrix4fv(item.u('uVP'), false, vp); gl.uniform1f(item.u('uFlip'), flip); gl.uniform1f(item.u('uDim'), 1);
    gl.uniform1i(item.u('uA'), 0); gl.uniform1i(item.u('uB'), 2);
    gl.frontFace(flip > 0 ? gl.CCW : gl.CW);
    gl.bindVertexArray(boxVao);
    const shown = R.items.filter((it) => { const fx = Math.sin(pose.yaw), fz = -Math.cos(pose.yaw); return (it.c[0] - pose.x) * fx + (it.c[2] - pose.z) * fz > -3; });

    // The door of the first room is the door of both.
    if (R === rooms[0]) {
      const a = s.look + s.door * step, [ox, oz] = dir(a), X = [-oz, 0, ox], r = Math.sqrt(s.R * s.R - 0.7) + 0.1, turn = R.open * 1.62, cs = Math.cos(turn), sn = Math.sin(turn), hw = DOOR.w / 2;
      const lx = [X[0] * cs + ox * sn, 0, X[2] * cs + oz * sn], lz = [-ox * cs + X[0] * sn, 0, -oz * cs + X[2] * sn], hinge = [s.x + ox * r - X[0] * hw, s.z + oz * r - X[2] * hw];
      const on = (d: number, y: number, z: number) => [hinge[0] + lx[0] * d + lz[0] * z, y, hinge[1] + lx[2] * d + lz[2] * z];
      gl.uniform1f(item.u('uDim'), dim);
      put(on(hw, DOOR.h / 2 + 0.005, 0), lx, lz, [DOOR.w - 0.02, DOOR.h - 0.02, 0.055], 3, [0.92, 0.88, 0.82]);
      for (const z of [0.07, -0.07]) { put(on(DOOR.w - 0.14, 1.08, z), lx, lz, [0.03, 0.03, 0.08], 3, [0.2, 0.2, 0.2]); put(on(DOOR.w - 0.21, 1.08, z * 1.45), lx, lz, [0.19, 0.032, 0.03], 3, [0.2, 0.2, 0.2]); }
      gl.uniform1f(item.u('uDim'), 1);
    }

    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    if (flip > 0) shown.forEach((it) => {
      if (it.kind === 'free') return;
      const g = 0.62;
      gl.uniform4f(item.u('uCut'), it.w / (it.w + g) - 0.05, it.h / (it.h + g) - 0.08, 0, 0);
      put([it.c[0] - it.Z[0] * 0.012, Y - 0.12 - it.lift * 0.03, it.c[2] - it.Z[2] * 0.012], it.X, it.Z, [it.w + g, it.h + g, 0], 1, [0.1, 0.075, 0.05], 0.5, 6);
    });
    gl.disable(gl.BLEND); gl.depthMask(true);
    shown.forEach((it) => {
      if (it.kind === 'free') {
        // An empty frame.
        const b = 0.045, black = [0.05, 0.05, 0.05], bar = (x: number, y: number, w: number, h: number) => put([it.c[0] + it.X[0] * x + it.Z[0] * 0.03, Y + y, it.c[2] + it.X[2] * x + it.Z[2] * 0.03], it.X, it.Z, [w, h, 0.06], 3, black);
        for (const q of [-1, 1]) { bar(0, (q * (it.h - b)) / 2, it.w, b); bar((q * (it.w - b)) / 2, 0, b, it.h - 2 * b); }
        return;
      }
      const d = 0.06 + it.lift * 0.05, k = 1 + it.lift * 0.025;
      bind(0, it.tex); bind(2, it.vtex);
      gl.uniform3f(item.u('uMix'), it.tex ? it.ready : 0, it.vtex ? it.vmix : 0, it.lift); gl.uniform2f(item.u('uFit'), it.vfit[0], it.vfit[1]);
      gl.uniform1f(item.u('uDim'), close && it !== close ? mix(1, dim, 0.8) : 1);
      put([it.c[0] + it.Z[0] * d * 0.5, Y, it.c[2] + it.Z[2] * d * 0.5], it.X, it.Z, [it.w * k, it.h * k, d], 0, rgb(it.vmix > 0.5 ? it.bg : it.accent));
    });
    gl.uniform1f(item.u('uDim'), 1);

    // Lettering on the wall.
    gl.enable(gl.BLEND); gl.depthMask(false);
    const plate = (a: number, side: number, y: number, w: number, h: number, cut: number[], alpha = 1) => {
      const [ox, oz] = dir(a), X = [-oz, 0, ox], r = Math.sqrt(s.R * s.R - Math.max(Math.abs(side - w / 2), Math.abs(side + w / 2)) ** 2) - 0.02;
      gl.uniform4f(item.u('uCut'), cut[0], cut[1], cut[2], cut[3]);
      put([s.x + ox * r + X[0] * side, y, s.z + oz * r + X[2] * side], X, [-ox, 0, -oz], [w, h, 0], 2, INK, alpha, 6);
    };
    const rows = R.items.length + 3, cell = (i: number, x = 1, tall = 1) => [0, 1 - (i + tall) / rows, x, 1 - i / rows];
    if (R.text) { bind(0, R.text); plate(s.look, 0.12, 2.62, 4.4, 2.6, [0, 0, 1, 1]); }
    if (R.labels) {
      bind(0, R.labels);
      shown.forEach((it) => { if (it.kind === 'free') plate(it.a, (LW - it.w) / 2 + 0.34, Y + 0.02, LW, LH, cell(R.items.indexOf(it))); else plate(it.a, (LW - it.w) / 2, Y - it.h / 2 - 0.16 - LH / 2, LW, LH, cell(R.items.indexOf(it)), it === close ? clamp((dim - 0.8) * 5, 0, 1) : 1); });
      const w = 1.8;
      plate(s.look + s.door * step, DOOR.w / 2 + 0.3 + w / 2, 1.55, w, LH * 2, cell(R.items.length, w / LW, 2));
    }
    gl.disable(gl.BLEND); gl.depthMask(true);
  };

  const draw = () => {
    const vp = viewProjection(pose, aspect);
    const other = walk || rooms[0].open > 0.002;
    const seen = other ? rooms : [rooms[at]];
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
    setMirror();
    for (const flip of [-1, 1]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, flip < 0 ? mirror!.f : null);
      gl.viewport(0, 0, flip < 0 ? mirror!.w : canvas.width, flip < 0 ? mirror!.h : canvas.height);
      gl.clearColor(0.86, 0.84, 0.8, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      seen.forEach((R) => drawRoom(R, vp, flip));
      seen.forEach((R) => drawItems(R, vp, flip));
      if (flip < 0) { bind(2, mirror!.t); gl.generateMipmap(gl.TEXTURE_2D); }
    }
  };

  /* ---------- One step in time ---------- */
  let raf = 0, last = 0, running = true, hover: Hit = null, slow = 0, scale = 1, shown = false;
  const isReady = () => !!rooms[at].light && !!rooms[at].text;
  const frame = (now: number) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016), fresh = now - last < 100;
    last = now;
    let busy = false;
    const job = queue.shift();
    if (job) { job(); busy = true; }
    const go = (v: number, to: number, speed: number) => { const n = to + (v - to) * Math.exp(-speed * dt); if (Math.abs(n - to) > 0.0008) { busy = true; return n; } return to; };

    if (walk) {
      busy = true;
      const T = (now - walk.t0) / walk.span, door = specs[0].look + (specs[0].door * TAU) / specs[0].slots, facing = walk.to === 1 ? door : door + Math.PI;
      const turn = ease(clamp(T / walk.turn, 0, 1)), go2 = clamp((T - walk.turn * 0.72) / (1 - walk.turn * 0.72), 0, 1), u = go2 < 0.5 ? 2 * go2 * go2 : 1 - (-2 * go2 + 2) ** 2 / 2;
      const start = blend(walk.from, orbit(1 - walk.to, facing), turn), end = orbit(walk.to, facing);
      pose = blend(start, end, u);
      rooms[0].open = ease(clamp((T - walk.turn * 0.55) / 0.34, 0, 1));
      if (T >= 1) { at = walk.to; yaw = aim = facing; walk = null; pose = end; opt.onChange(); }
    } else {
      const was = yaw;
      if (Math.abs(aim - yaw) > 0.0002) { yaw = opt.calm ? aim : aim + (yaw - aim) * Math.exp(-dt * (held ? 26 : 7.5)); busy = true; } else yaw = aim;
      vel = (yaw - was) / dt;
      px = go(px, mx, 5); py = go(py, my, 5);
      rooms[0].open = go(rooms[0].open, hover?.kind === 'door' && !opt.calm ? 0.2 : 0, 6);
      let p = goal();
      if (from) { const t = (now - t0) / span; if (t >= 1) from = null; else { p = blend(from, p, curveT(t)); busy = true; } }
      pose = p;
    }
    dim = go(dim, mode.m === 'close' ? 0.8 : 1, 5);
    rooms.forEach((R) => R.items.forEach((it) => {
      if (it.tex) it.ready = go(it.ready, 1, 6);
      it.lift = go(it.lift, hover?.kind === 'work' && hover.item === it && mode.m === 'orbit' ? 1 : 0, 11);
      const v = it.vid;
      if (v) {
        if (it.frame) {
          it.frame = false;
          if (!it.vtex) { it.vtex = texture(v, false, false); const r = v.videoWidth / v.videoHeight / (it.w / it.h); it.vfit = r > 1 ? [1, r] : [1 / r, 1]; }
          else { bind(2, it.vtex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); }
          busy = true;
        }
        it.vmix = go(it.vmix, it === playing && it.vtex ? 1 : 0, 7);
        if (it === playing) busy = true;
      }
    }));
    if (isReady()) {
      // A canvas goes blank when its size changes, so that happens just before it is drawn again.
      const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      draw();
      if (!shown) { shown = true; canvas.dispatchEvent(new Event('ready')); if (opt.intro) { pose = wide(); glide(2600, soft); busy = true; } }
    }
    // A weak graphics chip gets fewer pixels instead of a slow picture.
    if (fresh && busy && shown && !job) { slow = dt > 0.026 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 24 && scale > 0.55) { scale *= 0.8; slow = 0; size(); } }
    if ((busy || queue.length) && running) wake();
    tell();
  };
  const wake = () => { if (!raf && running) raf = requestAnimationFrame(frame); };
  const wide = (): Pose => { const p = orbit(at, yaw), [dx, dz] = dir(yaw); return { ...p, x: p.x - dx * specs[at].R * 0.16, z: p.z - dz * specs[at].R * 0.16, y: 2.3, pitch: narrow ? 0.1 : 0.2, tan: p.tan * 1.12 }; };

  /* The picture that the visitor is facing. */
  let faced = '';
  const facing = () => { const L = rooms[at].items; return L.reduce((b, i) => (Math.abs(near(i.a - aim)) < Math.abs(near(b.a - aim)) ? i : b), L[0]); };
  /* The place on the wall straight ahead: a project, the lettering, the door. */
  const ahead = () => { const s = specs[at], n = ((Math.round((aim - s.look) / (TAU / s.slots)) % s.slots) + s.slots) % s.slots; return { slot: n, door: n === s.door, item: rooms[at].items.find((i) => i.slot === n) }; };
  const tell = () => { const k = `${at}|${mode.m}|${mode.m === 'close' ? mode.item.id : Math.round((aim - specs[at].look) / (TAU / specs[at].slots))}`; if (k !== faced) { faced = k; sharpen(at); opt.onChange(); } };

  /* ---------- Films ---------- */
  let playing: Item | null = null;
  const play = (it: Item | null) => {
    if (playing === it) return;
    if (playing?.vid) { const v = playing.vid; v.pause(); }
    playing = it?.film ? it : null;
    if (!playing || opt.calm || opt.saving) { playing = null; wake(); return; }
    const me = playing;
    if (!me.vid) {
      const v = (me.vid = Object.assign(document.createElement('video'), { src: me.film!, muted: true, loop: true, playsInline: true }));
      const next = () => { me.frame = true; wake(); if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(next); };
      if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(next);
      else { (v as HTMLVideoElement).addEventListener('timeupdate', () => { me.frame = true; wake(); }); }
    }
    me.vid.currentTime = 0;
    me.vid.play().catch(() => {});
    wake();
  };

  /* ---------- What is under the pointer ---------- */
  const ray = (cx: number, cy: number) => {
    const u = ((cx / W) * 2 - 1 - pose.sx) * pose.tan * aspect, v = (1 - (cy / H) * 2 - pose.sy) * pose.tan, [fx, fz] = dir(pose.yaw), cp = Math.cos(pose.pitch), sp = Math.sin(pose.pitch);
    return [fx * cp - fx * sp * v - fz * u, sp + cp * v, fz * cp - fz * sp * v + fx * u];
  };
  const probe = (cx: number, cy: number): Hit => {
    const d = ray(cx, cy), R = rooms[at], s = R.s;
    for (const it of R.items) {
      const k = d[0] * it.Z[0] + d[2] * it.Z[2];
      if (k >= 0) continue;
      const t = ((it.c[0] - pose.x) * it.Z[0] + (it.c[2] - pose.z) * it.Z[2]) / k, x = (pose.x + d[0] * t - it.c[0]) * it.X[0] + (pose.z + d[2] * t - it.c[2]) * it.X[2], y = pose.y + d[1] * t - Y;
      if (t > 0 && Math.abs(x) < it.w / 2 && y < it.h / 2 && y > -it.h / 2 - 0.8) return { kind: 'work', item: it };
    }
    const [ox, oz] = dir(s.look + (s.door * TAU) / s.slots), k = d[0] * ox + d[2] * oz;
    if (k > 0) { const t = (s.R - (pose.x - s.x) * ox - (pose.z - s.z) * oz) / k, x = (pose.x + d[0] * t - s.x) * -oz + (pose.z + d[2] * t - s.z) * ox, y = pose.y + d[1] * t; if (x > -DOOR.w / 2 - 0.1 && x < DOOR.w / 2 + 2.6 && y > 0 && y < DOOR.h + 0.1) return { kind: 'door' }; }
    return null;
  };

  const size = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    W = r.width; H = r.height; aspect = W / H; narrow = aspect < 0.95;
    dpr = Math.min(devicePixelRatio || 1, W < 760 ? 2 : W * H > 2.4e6 ? 1.25 : 1.75) * scale;
    wake();
  };

  /* ---------- What the page can ask for ---------- */
  let held = false, grab = 0;
  const slotStep = () => TAU / specs[at].slots;
  const snap = (a: number) => specs[at].look + Math.round((a - specs[at].look) / slotStep()) * slotStep();
  const api = {
    size, wake, probe, play, facing, ahead,
    get room() { return at; }, get heading() { return walk ? walk.to : at; }, get yaw() { return aim; }, get mode() { return mode; }, get walking() { return !!walk; }, get narrow() { return narrow; }, get rooms() { return rooms; },
    /** The still pictures that stand in until the room is ready are made with this (see docs/MAINTENANCE.md). */
    still(far: boolean) { from = null; pose = far ? wide() : orbit(at, yaw); rooms.forEach((R) => R.items.forEach((i) => { i.ready = 1; })); draw(); return canvas.toDataURL('image/png'); },
    start() { size(); letter(); stock(at); setTimeout(() => stock(1 - at), 2600); },
    run(on: boolean) { running = on; if (on) { last = 0; wake(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; } },
    pointer(x: number, y: number) { mx = x; my = y; wake(); },
    hover(h: Hit) { if (h?.kind === hover?.kind && (h?.kind !== 'work' || h.item === (hover as { item: Item }).item)) return; hover = h; wake(); },
    /** Turn by a distance on the screen, so that the wall stays under the finger. */
    drag(d: number) { if (!held) grab = aim; held = true; const s = specs[at]; aim -= d / ((H / (2 * s.R * (narrow ? 1.62 : 1.71) * pose.tan)) * s.R); wake(); },
    drop(speed: number) { held = false; const s = specs[at]; aim -= clamp((speed * 260) / ((H / (2 * s.R * 1.7 * pose.tan)) * s.R), -1.1, 1.1); // On a phone a short swipe is enough for the next picture, and it always stops at one.
      if (narrow) { const n = (aim - grab) / slotStep(); aim = snap(snap(grab) + (Math.abs(n) > 0.14 ? Math.sign(n) * Math.max(1, Math.round(Math.abs(n))) : 0) * slotStep()); }
      wake(); },
    turn(n: number) { aim = snap(aim) + n * slotStep(); wake(); },
    face(it: Item) { aim = yaw + near(it.a - yaw); wake(); },
    enter(r: number) {
      if (walk || r === at) return;
      mode = { m: 'orbit' }; hover = null; play(null); from = null;
      if (opt.calm) { at = r; yaw = aim = specs[r].look; stock(r); wake(); return; }
      const door = specs[0].look + (specs[0].door * TAU) / specs[0].slots, f = r === 1 ? door : door + Math.PI, off = Math.abs(near(f - pose.yaw)), turn = 0.1 + off * 0.1;
      walk = { from: { ...pose }, t0: performance.now(), to: r, turn, span: 2300 + off * 380 };
      stock(r);
      opt.onChange();
      wake();
    },
    close(it: Item) { if (walk) return; const was = mode; mode = { m: 'close', item: it }; aim = yaw + near(it.a - yaw); need(it, W * dpr > 1100 ? 1600 : 960); play(it); const far = was.m === 'close'; glide(far ? 950 : 1150); if (far || opt.calm) yaw = aim; },
    back() { if (mode.m !== 'close') return; aim = yaw = mode.item.a; mode = { m: 'orbit' }; play(null); glide(950); },
    step(n: number) { const L = rooms[at].items.filter((i) => i.kind === 'work').sort((a, b) => ((a.slot + 99) % specs[at].slots) - ((b.slot + 99) % specs[at].slots)); if (mode.m !== 'close') return; const cur = mode.item; api.close(L[(L.findIndex((i) => i === cur) + n + L.length) % L.length]); },
  };
  return api;
}
