// 島の形と、置いてある物。同じ番号なら必ず同じ島になる。画面には触れない。
import { rng, noise2, clamp, lerp, smooth } from './rng.ts';
export const SIZE = 512, HALF = 256, GN = SIZE + 1;
export type NodeType = 'pine' | 'broad' | 'boulder' | 'berry' | 'stick' | 'stone' | 'tall' | 'mush' | 'shell';
export interface WNode { id: number; t: NodeType; x: number; y: number; z: number; s: number; r: number; v: number; rad: number }
export interface Site { x: number; z: number; y: number; r: number; yaw: number }
export interface World { seed: number; h: Float32Array; forest: Float32Array; nodes: WNode[]; cells: Map<number, WNode[]>; start: Site; hut: Site; light: Site; wreck: Site }
const cellKey = (x: number, z: number) => Math.floor((x + HALF) / 8) * 256 + Math.floor((z + HALF) / 8);

export function makeWorld(seed: number): World {
  const A = noise2(seed ^ 0x51ab), B = noise2(seed ^ 0x9e37), F = noise2(seed ^ 0x1234), r = rng(seed ^ 0x777);
  const coastR = (a: number) => 205 + 26 * A.n(Math.cos(a) * 1.3 + 7, Math.sin(a) * 1.3 + 3) + 9 * A.n(Math.cos(a) * 4 + 1, Math.sin(a) * 4 + 9);
  const a0 = Math.PI / 2 + (r() - .5) * .6;              // 目覚める浜（南）
  const at = (a: number, c: number, rad: number): Site => { const R = coastR(a) - c; return { x: Math.cos(a) * R, z: Math.sin(a) * R, y: 0, r: rad, yaw: -a - Math.PI / 2 }; };
  const start = at(a0, 9, 5), hut = at(a0 + .34, 40, 9), light = at(a0 - .85, 34, 11), wreck = at(a0 + Math.PI + (r() - .5) * .5, 5, 10);
  const raw = (x: number, z: number) => {
    const a = Math.atan2(z, x), c = coastR(a) - Math.hypot(x, z);
    if (c < 0) return Math.max(-9, c * .075 - .02);
    const beach = 1.7 * (1 - Math.exp(-c / 17)), up = smooth(20, 120, c);
    const hill = A.fbm(x / 115, z / 115, 5), rid = 1 - Math.abs(B.fbm(x / 85 + 5, z / 85, 4)) * 2.2;
    const peak = Math.exp(-((x * x + z * z) / (75 * 75)));
    return beach + up * (5 + hill * 15 + Math.max(0, rid) ** 2 * 7 * smooth(40, 130, c)) + peak * 17 + B.fbm(x / 9, z / 9, 2) * .35 * smooth(14, 40, c);
  };
  const h = new Float32Array(GN * GN), forest = new Float32Array(GN * GN);
  const crag = (x: number, z: number) => { const d = Math.hypot(x - light.x, z - light.z); return 12 * (1 - smooth(10, 46, d)) + B.fbm(x / 7, z / 7, 3) * 2.2 * smooth(9, 16, d) * (1 - smooth(30, 50, d)); };
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const x = i - HALF, z = j - HALF; h[j * GN + i] = raw(x, z) + crag(x, z) * smooth(-25, 12, coastR(Math.atan2(z, x)) - Math.hypot(x, z)); }
  const w = { seed, h, forest, nodes: [], cells: new Map(), start, hut, light, wreck } as World;
  for (const s of [hut, light]) {       // 平らにならす
    s.y = height(w, s.x, s.z);
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const d = Math.hypot(i - HALF - s.x, j - HALF - s.z); if (d < s.r * 1.9) h[j * GN + i] = lerp(s.y, h[j * GN + i], smooth(s.r * .62, s.r * 1.9, d)); }
  }
  start.y = height(w, start.x, start.z); wreck.y = height(w, wreck.x, wreck.z);
  const sites = [hut, light, wreck, start];
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const x = i - HALF, z = j - HALF, y = h[j * GN + i], sl = slope(w, x, z);
    let f = smooth(1.6, 3.6, y) * smooth(-.16, .14, F.fbm(x / 62, z / 62, 3) + .10) * (1 - smooth(.65, 1.0, sl)) * (1 - smooth(24, 34, y));
    for (const s of sites) f *= smooth(s.r * .9, s.r * 1.9, Math.hypot(x - s.x, z - s.z));
    forest[j * GN + i] = f;
  }
  // 置く物
  let id = 1;
  const put = (t: NodeType, x: number, z: number, s: number, rad: number) => { const y = height(w, x, z); const n: WNode = { id: id++, t, x, y, z, s, r: r() * 6.2832, v: Math.floor(r() * 4), rad: rad * s }; w.nodes.push(n); const k = cellKey(x, z); (w.cells.get(k) ?? w.cells.set(k, []).get(k)!).push(n); };
  const grid = (step: number, fn: (x: number, z: number, y: number, f: number, sl: number) => void) => {
    for (let z = -236; z < 236; z += step) for (let x = -236; x < 236; x += step) {
      const X = x + r() * step * .92, Z = z + r() * step * .92, y = height(w, X, Z); if (y < .12) continue;
      if (sites.some(s => s !== start && Math.hypot(X - s.x, Z - s.z) < s.r * .95)) continue;
      fn(X, Z, y, sample(w, forest, X, Z), slope(w, X, Z));
    }
  };
  grid(4.6, (x, z, y, f, sl) => { if (r() < f * .56) { const br = F.n(x / 40 + 30, z / 40) > .22 && y < 13; put(br ? 'broad' : 'pine', x, z, .72 + r() * .62, .34); } });
  grid(13, (x, z, y, f, sl) => { if (r() < .16 + smooth(.4, .9, sl) * .6 + (y < 2 ? .06 : 0)) put('boulder', x, z, .7 + r() ** 2 * 1.7, .95); });
  grid(11, (x, z, y, f) => { if (y > 2 && r() < .13 + .2 * f * (1 - f)) put('berry', x, z, .8 + r() * .4, .1); });
  grid(7, (x, z, y, f) => { if (r() < (y < 2.2 ? .12 : .08 + f * .3)) put('stick', x, z, .8 + r() * .5, 0); });
  grid(8, (x, z, y, f, sl) => { if (r() < (y < 2.2 ? .2 : .12 + sl * .2)) put('stone', x, z, .8 + r() * .5, 0); });
  grid(8, (x, z, y, f) => { if (y > 1.5 && r() < .34 * (1 - f * .75)) put('tall', x, z, .8 + r() * .5, 0); });
  grid(11, (x, z, y, f) => { if (f > .5 && r() < .2) put('mush', x, z, .8 + r() * .5, 0); });
  grid(6, (x, z, y) => { if (y < .8 && r() < .2) put('shell', x, z, .8 + r() * .5, 0); });
  return w;
}
export function sample(w: World, g: Float32Array, x: number, z: number) {
  const X = clamp(x + HALF, 0, SIZE - .001), Z = clamp(z + HALF, 0, SIZE - .001), i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, k = j * GN + i;
  // 三角形の面に合わせる（表示する地面と同じ高さにする）
  const a = g[k], b = g[k + 1], c = g[k + GN], d = g[k + GN + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export const height = (w: World, x: number, z: number) => sample(w, w.h, x, z);
export const slope = (w: World, x: number, z: number) => Math.hypot(height(w, x + 1, z) - height(w, x - 1, z), height(w, x, z + 1) - height(w, x, z - 1)) / 2;
export function near(w: World, x: number, z: number, d: number, fn: (n: WNode, dist: number) => void) {
  const c = Math.ceil(d / 8);
  for (let i = -c; i <= c; i++) for (let j = -c; j <= c; j++) for (const n of w.cells.get(cellKey(x + i * 8, z + j * 8)) ?? []) { const q = Math.hypot(n.x - x, n.z - z); if (q <= d) fn(n, q); }
}
