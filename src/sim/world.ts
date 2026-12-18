// 島の形と、置いてある物。同じ番号なら必ず同じ島になる。画面には触れない。
import { rng, noise2, clamp, lerp, smooth } from './rng.ts';
/** 一辺 SIZE m。高さは CS m ごとに持つ */
export const SIZE = 3072, HALF = SIZE / 2, CS = 2, GN = SIZE / CS + 1;
export type NodeType = 'pine' | 'broad' | 'boulder' | 'berry' | 'stick' | 'stone' | 'tall' | 'mush' | 'shell' | 'wild';
export interface WNode { id: number; t: NodeType; x: number; y: number; z: number; s: number; r: number; v: number; rad: number }
export interface Site { x: number; z: number; y: number; r: number; yaw: number }
export interface World { seed: number; h: Float32Array; forest: Float32Array; nodes: WNode[]; cells: Map<number, WNode[]>; start: Site; hut: Site; light: Site; wreck: Site; /** 海岸からの距離（内側が＋） */ shore: (x: number, z: number) => number }
const cellKey = (x: number, z: number) => Math.floor((x + HALF) / 8) * 1024 + Math.floor((z + HALF) / 8);
/** 雪が積もる高さ */
export const SNOW = 74;

export function makeWorld(seed: number): World {
  const A = noise2(seed ^ 0x51ab), B = noise2(seed ^ 0x9e37), F = noise2(seed ^ 0x1234), C = noise2(seed ^ 0x77e1), r = rng(seed ^ 0x777);
  const coastR = (a: number) => 1250 + 170 * A.n(Math.cos(a) * 1.3 + 7, Math.sin(a) * 1.3 + 3) + 130 * A.n(Math.cos(a) * 3.4 + 1, Math.sin(a) * 3.4 + 9) + 52 * A.n(Math.cos(a) * 9 + 1, Math.sin(a) * 9 + 5) + 14 * A.n(Math.cos(a) * 26 + 1, Math.sin(a) * 26 + 5);
  const shore = (x: number, z: number) => coastR(Math.atan2(z, x)) - Math.hypot(x, z);
  const a0 = Math.PI / 2 + (r() - .5) * .6;              // 目覚める浜（南）
  const at = (a: number, c: number, rad: number): Site => { const R = coastR(a) - c; return { x: Math.cos(a) * R, z: Math.sin(a) * R, y: 0, r: rad, yaw: -a - Math.PI / 2 }; };
  const start = at(a0, 9, 5), hut = at(a0 + .035, 46, 9), light = at(a0 - .27, 34, 11), wreck = at(a0 - .075, 5, 10), sites = [hut, light, wreck, start];
  const raw = (x: number, z: number) => {
    const c = shore(x, z); if (c < 0) return Math.max(-9, c * .075 - .02);
    const beach = 1.7 * (1 - Math.exp(-c / 17)), up = smooth(20, 130, c), mt = smooth(.02, .46, C.fbm(x / 640 + 3, z / 640 + 8, 3) + .10) * smooth(180, 620, c);   // mt：山地
    const hill = A.fbm(x / 170, z / 170, 4), rid = 1 - Math.abs(B.fbm(x / 210 + 5, z / 210, 4)) * 2.1;
    let h = beach + up * (4.5 + hill * lerp(7, 24, mt) + mt * (30 + Math.max(0, rid) ** 2 * 92)) + B.fbm(x / 13, z / 13, 2) * lerp(.35, 1.5, mt) * smooth(14, 40, c);
    let near = 1e9; for (const s of sites) near = Math.min(near, Math.hypot(x - s.x, z - s.z)); const keep = smooth(70, 150, near);
    // 川と湖は、海と同じ水面まで掘る
    const wb = A.fbm(x / 90 + 40, z / 90, 2) * .035, rv = Math.abs(C.n(x / 760 + 20, z / 760 + 31) + wb), k = smooth(.010, .085 + mt * .04, rv), lake = C.fbm(x / 430 + 60, z / 430 + 12, 2), q = 1 - smooth(.30, .44, lake);
    const w = Math.min(lerp(1, k, smooth(8, 40, c) * keep), lerp(1, q, smooth(90, 170, c) * keep)); if (w < 1) h = lerp(-2.6, h, w); return h;
  };
  const h = new Float32Array(GN * GN), forest = new Float32Array(GN * GN);
  const crag = (x: number, z: number) => { const d = Math.hypot(x - light.x, z - light.z); return d > 60 ? 0 : 12 * (1 - smooth(10, 46, d)) + B.fbm(x / 7, z / 7, 3) * 2.2 * smooth(9, 16, d) * (1 - smooth(30, 50, d)); };
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const x = i * CS - HALF, z = j * CS - HALF; if (x * x + z * z > 2.4e6) { h[j * GN + i] = -9; continue; } const v = raw(x, z), k = crag(x, z); h[j * GN + i] = k ? v + k * smooth(-25, 12, shore(x, z)) : v; }
  const w = { seed, h, forest, nodes: [], cells: new Map(), start, hut, light, wreck, shore } as World;
  for (const s of [hut, light]) {       // 平らにならす
    s.y = height(w, s.x, s.z); const R = s.r * 1.9, i0 = Math.floor((s.x - R + HALF) / CS), j0 = Math.floor((s.z - R + HALF) / CS), n = Math.ceil(R * 2 / CS) + 1;
    for (let j = j0; j <= j0 + n; j++) for (let i = i0; i <= i0 + n; i++) { const d = Math.hypot(i * CS - HALF - s.x, j * CS - HALF - s.z); if (d < R) h[j * GN + i] = lerp(s.y, h[j * GN + i], smooth(s.r * .62 + 1, R, d)); }
  }
  start.y = height(w, start.x, start.z); wreck.y = height(w, wreck.x, wreck.z);
  for (let j = 1; j < GN - 1; j++) for (let i = 1; i < GN - 1; i++) {
    const k = j * GN + i, y = h[k]; if (y < 1.6) continue; const x = i * CS - HALF, z = j * CS - HALF, sl = Math.hypot(h[k + 1] - h[k - 1], h[k + GN] - h[k - GN]) / (2 * CS);
    let f = smooth(1.6, 3.6, y) * smooth(-.10, .12, F.fbm(x / 150, z / 150, 4) - .02) * (1 - smooth(.65, 1.0, sl)) * (1 - smooth(SNOW - 14, SNOW + 12, y));
    if (f > 0) for (const s of sites) { const d = Math.hypot(x - s.x, z - s.z); if (d < s.r * 2.2) f *= smooth(s.r * .9, s.r * 1.9, d); } forest[k] = f;
  }
  // 置く物
  let id = 1;
  const put = (t: NodeType, x: number, z: number, s: number, rad: number) => { const y = height(w, x, z); const n: WNode = { id: id++, t, x, y, z, s, r: r() * 6.2832, v: Math.floor(r() * 4), rad: rad * s }; w.nodes.push(n); const k = cellKey(x, z), c = w.cells.get(k); if (c) c.push(n); else w.cells.set(k, [n]); };
  const E = 1500, grid = (step: number, fn: (x: number, z: number, y: number, f: number, sl: number) => void) => {
    for (let z = -E; z < E; z += step) for (let x = -E; x < E; x += step) {
      const X = x + r() * step * .92, Z = z + r() * step * .92; if (X * X + Z * Z > 2.25e6) continue; const y = height(w, X, Z); if (y < .12) continue;
      if (Math.abs(X - hut.x) + Math.abs(Z - hut.z) < 900 && sites.some(s => s !== start && Math.hypot(X - s.x, Z - s.z) < s.r * .95)) continue;
      fn(X, Z, y, sample(w, forest, X, Z), slope(w, X, Z));
    }
  };
  grid(5, (x, z, y, f) => { if (r() < f * .56) { const br = F.n(x / 120 + 30, z / 120) > .12 && y < 26; put(br ? 'broad' : 'pine', x, z, .72 + r() * .62, .34); } else if (f < .1 && y > 3 && y < SNOW && r() < .0035) put('broad', x, z, .9 + r() * .6, .34); });
  grid(15, (x, z, y, f, sl) => { if (r() < .10 + smooth(.4, .9, sl) * .6 + (y < 2 ? .06 : 0) + (y > 50 ? .12 : 0)) put('boulder', x, z, .7 + r() ** 2 * 1.7, .95); });
  grid(13, (x, z, y, f) => { if (y > 2 && y < SNOW && r() < .12 + .2 * f * (1 - f)) put('berry', x, z, .8 + r() * .4, .1); });
  grid(8, (x, z, y, f) => { if (y < SNOW && r() < (y < 2.2 ? .12 : .04 + f * .3)) put('stick', x, z, .8 + r() * .5, 0); });
  grid(9, (x, z, y, f, sl) => { if (r() < (y < 2.2 ? .2 : .09 + sl * .2)) put('stone', x, z, .8 + r() * .5, 0); });
  grid(9, (x, z, y, f) => { if (y > 1.5 && y < SNOW - 8 && r() < .32 * (1 - f * .75)) put('tall', x, z, .8 + r() * .5, 0); });
  grid(12, (x, z, y, f) => { if (f > .5 && r() < .2) put('mush', x, z, .8 + r() * .5, 0); });
  grid(6, (x, z, y) => { if (y < .8 && shore(x, z) < 60 && r() < .2) put('shell', x, z, .8 + r() * .5, 0); });
  grid(16, (x, z, y, f) => { if (y > 2 && y < 40 && f < .6 && r() < .10) put('wild', x, z, .8 + r() * .4, 0); });
  return w;
}
export function sample(w: World, g: Float32Array, x: number, z: number) {
  const X = clamp((x + HALF) / CS, 0, GN - 1.001), Z = clamp((z + HALF) / CS, 0, GN - 1.001), i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, k = j * GN + i;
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
