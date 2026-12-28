// The two gallery rooms. Each is a shape turned around a middle axis. The light in it was
// worked out beforehand (tools/gallery/light.cpp), so these measurements, in metres, have
// to stay the same as in that file.
type Pt = [r: number, y: number];
interface Group { p: Pt[]; c: number[]; rows: number; m?: number }

export const TAU = Math.PI * 2;
export const DOOR = { w: 1.7, h: 2.62, gap: 0.5 };
/** Angle 0 looks into the screen, and angles grow to the right. */
export const dir = (a: number): [number, number] => [Math.sin(a), -Math.cos(a)];

const curve = (a: Pt, b: Pt, c: Pt, d: Pt, n: number): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, s = 1 - t;
    const f = (k: 0 | 1) => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k];
    return [f(0), f(1)];
  });

export interface RoomSpec { R: number; slots: number; door: number; pic: number; sky: number; skyY: number; groups: Group[]; x: number; z: number; look: number; floor: number }

const R1 = 9.5, R2 = 10.4;
const wall1 = [0.84, 0.8, 0.74], ceil1 = [0.88, 0.86, 0.82], wall2 = [0.83, 0.81, 0.775];
const doorAt = -TAU / 6;
const [dx, dz] = dir(doorAt);

export const specs: RoomSpec[] = [
  {
    R: R1, slots: 12, door: 10, pic: 4.05, sky: 3.3, skyY: 7.5, x: 0, z: 0, look: 0, floor: 0,
    groups: [
      { p: [[0, 0.42], [1.36, 0.42]], c: [0.66, 0.65, 0.63], rows: 12 },
      { p: [[1.36, 0.42], [1.4, 0.38], [1.4, 0]], c: [0.8, 0.79, 0.77], rows: 16 },
      { p: [[1.4, 0], [R1, 0]], c: [0.3, 0.295, 0.285], rows: 160, m: 1 },
      { p: [[R1, 0], [R1, 4.95]], c: wall1, rows: 210, m: 3 },
      { p: [[R1, 4.95], [R1, 5.25], [R1 - 0.28, 5.25]], c: [0.05, 0.05, 0.05], rows: 8 },
      { p: curve([R1 - 0.28, 5.02], [7.6, 5.3], [5.6, 6.35], [3.75, 6.45], 12), c: ceil1, rows: 130 },
      { p: [[3.75, 6.45], [3.58, 6.52], [3.46, 6.7], [3.4, 7.5], [3.3, 7.5]], c: [0.6, 0.6, 0.6], rows: 24 },
    ],
  },
  {
    R: R2, slots: 14, door: 7, pic: 3.7, sky: 5.6, skyY: 5.75, look: doorAt, floor: 1,
    x: dx * (R1 + DOOR.gap + R2), z: dz * (R1 + DOOR.gap + R2),
    groups: [
      { p: [[0, 0.46], [1.42, 0.46]], c: [0.56, 0.46, 0.34], rows: 12 },
      { p: [[1.42, 0.46], [1.5, 0.38], [1.5, 0.1], [1.35, 0.1], [1.35, 0]], c: [0.5, 0.41, 0.3], rows: 24 },
      { p: [[1.35, 0], [R2, 0]], c: [0.7, 0.685, 0.65], rows: 160, m: 1 },
      { p: [[R2, 0], [R2, 4.7]], c: wall2, rows: 210, m: 3 },
      { p: [[R2, 4.7], [R2 - 0.5, 4.7], [R2 - 0.5, 5.05]], c: [0.86, 0.85, 0.82], rows: 20 },
      { p: curve([R2 - 0.5, 5.05], [8.8, 5.35], [7.3, 5.55], [5.72, 5.55], 10), c: ceil1, rows: 130 },
      { p: [[5.72, 5.55], [5.66, 5.6], [5.62, 5.75]], c: [0.9, 0.9, 0.9], rows: 12 },
    ],
  },
];

/** The world angle of a place on the wall. */
export const slotAngle = (s: RoomSpec, slot: number) => s.look + (slot * TAU) / s.slots;

export interface MeshData { v: Float32Array; i: Uint32Array; floorAt: number; floorCount: number }
export const STRIDE = 12; // position 3, normal 3, light 2, colour 3, material 1

export function buildRoom(s: RoomSpec): MeshData {
  const v: number[] = [], idx: number[] = [], floor: number[] = [];
  const total = s.groups.reduce((n, g) => n + g.rows, 0), N = 168;
  let at = 0, wallStart = 0;
  // The picture of the light holds one place on the wall and repeats around the room.
  const put = (r: number, y: number, a: number, nr: number, ny: number, vv: number, c: number[], m: number) => {
    const [x, z] = dir(a + s.look);
    v.push(r * x, y, r * z, nr * x, ny, nr * z, (a / TAU) * s.slots + 0.5, vv, c[0], c[1], c[2], m);
  };
  for (const g of s.groups) {
    if (g.m === 3) wallStart = at;
    const len = [0];
    for (let i = 1; i < g.p.length; i++) len.push(len[i - 1] + Math.hypot(g.p[i][0] - g.p[i - 1][0], g.p[i][1] - g.p[i - 1][1]));
    const L = len[len.length - 1], rowAt = (d: number) => 1 - (at + 0.6 + (g.rows - 1.2) * (d / L)) / total;
    for (let i = 1; i < g.p.length; i++) {
      const [ra, ya] = g.p[i - 1], [rb, yb] = g.p[i], l = len[i] - len[i - 1], nr = -(yb - ya) / l, ny = (rb - ra) / l;
      const base = v.length / STRIDE;
      for (let k = 0; k <= N; k++) {
        const a = (k / N) * TAU;
        put(ra, ya, a, nr, ny, rowAt(len[i - 1]), g.c, g.m ?? 0);
        put(rb, yb, a, nr, ny, rowAt(len[i]), g.c, g.m ?? 0);
      }
      const out = g.m === 1 ? floor : idx;
      for (let k = 0; k < N; k++) { const b = base + k * 2; out.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    at += g.rows;
  }
  // The skylight.
  const c0 = v.length / STRIDE;
  put(0, s.skyY, 0, 0, -1, 0, [1, 1, 1], 2);
  for (let k = 0; k <= N; k++) put(s.sky, s.skyY, (k / N) * TAU, 0, -1, 0, [1, 1, 1], 2);
  for (let k = 0; k < N; k++) idx.push(c0, c0 + k + 2, c0 + k + 1);

  // Square things that stand at the wall take their light from the wall beside them.
  const wallRow = (y: number) => 1 - (wallStart + 0.6 + 208.8 * Math.min(1, Math.max(0, y / (s.R === R1 ? 4.95 : 4.7)))) / total;
  const box = (a: number, side: number, hw: number, r0: number, r1: number, y0: number, y1: number, c: number[], lightAt = a) => {
    const [ox, oz] = dir(a + s.look), sx = -oz, sz = ox;
    const face = (q: [number, number, number][], n: [number, number, number], k: number) => {
      const b = v.length / STRIDE;
      for (const [t, r, y] of q) v.push(ox * r + sx * (side + t), y, oz * r + sz * (side + t), ox * n[1] + sx * n[0], n[2], oz * n[1] + sz * n[0], (lightAt / TAU) * s.slots + 0.5, wallRow(y), c[0] * k, c[1] * k, c[2] * k, 0);
      idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    };
    face([[-hw, r0, y0], [hw, r0, y0], [hw, r0, y1], [-hw, r0, y1]], [0, -1, 0], 1);
    face([[hw, r0, y0], [hw, r1, y0], [hw, r1, y1], [hw, r0, y1]], [1, 0, 0], 0.86);
    face([[-hw, r1, y0], [-hw, r0, y0], [-hw, r0, y1], [-hw, r1, y1]], [-1, 0, 0], 0.86);
    face([[-hw, r0, y1], [hw, r0, y1], [hw, r1, y1], [-hw, r1, y1]], [0, 0, 1], 1.05);
    face([[-hw, r1, y0], [hw, r1, y0], [hw, r0, y0], [-hw, r0, y0]], [0, 0, -1], 0.45);
  };
  const step = TAU / s.slots;
  if (s.floor) {
    for (let i = 0; i < s.slots; i++) box((i + 0.5) * step, 0, 0.2, s.R - 0.22, s.R + 0.1, 0, 4.7, [0.86, 0.85, 0.82], (i + 0.5) * step + step * 0.16);
    // The rail and its lamps.
    const dark = [0.035, 0.035, 0.035], r = s.R - 2.6;
    for (let i = 0; i < 84; i++) box((i / 84) * TAU, 0, (r * TAU) / 168 + 0.01, r - 0.03, r + 0.03, 5.12, 5.18, dark);
    for (let i = 0; i < s.slots * 2; i++) { const a = (i * step) / 2; box(a, 0, 0.055, r - 0.02, r + 0.2, 4.84, 4.98, dark); box(a, 0, 0.015, r - 0.015, r + 0.015, 4.96, 5.14, dark); }
  }
  // The door: its frame, and the short passage behind it.
  const a = s.door * step, w = DOOR.w / 2, c = s.floor ? [0.7, 0.68, 0.64] : [0.62, 0.6, 0.57], near = a + step * 0.3;
  const deep = Math.sqrt(s.R * s.R - w * w) - 0.05;
  box(a, -w - 0.05, 0.05, deep, s.R + DOOR.gap / 2 + 0.02, 0, DOOR.h + 0.1, c, near);
  box(a, w + 0.05, 0.05, deep, s.R + DOOR.gap / 2 + 0.02, 0, DOOR.h + 0.1, c, near);
  box(a, 0, w + 0.1, deep, s.R + DOOR.gap / 2 + 0.02, DOOR.h, DOOR.h + 0.1, c, near);
  box(a, 0, w, deep, s.R + DOOR.gap / 2 + 0.02, -0.1, 0.004, s.floor ? [0.5, 0.49, 0.47] : [0.3, 0.3, 0.29], near);

  const floorAt = idx.length;
  return { v: new Float32Array(v), i: new Uint32Array([...idx, ...floor]), floorAt, floorCount: floor.length };
}
