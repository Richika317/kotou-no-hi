// 島の形と、置いてある物。同じ番号なら必ず同じ島になる。画面には触れない。
import { rng, noise2, clamp, lerp, smooth } from './rng.ts';
/** 一辺 SIZE m。高さは CS m ごとに持つ */
export const SIZE = 6144, HALF = SIZE / 2, CS = 2, GN = SIZE / CS + 1;
/** 森の濃さは FS m ごと、土地の割合は BS m ごと */
export const FS = 4, FN = SIZE / FS + 1, BS = 16, BN = SIZE / BS + 1;
export type NodeType = 'pine' | 'broad' | 'dead' | 'boulder' | 'iron' | 'coal' | 'berry' | 'stick' | 'stone' | 'tall' | 'mush' | 'shell' | 'wild' | 'cactus';
export const isTree = (t: NodeType) => t === 'pine' || t === 'broad' || t === 'dead', isRock = (t: NodeType) => t === 'boulder' || t === 'iron' || t === 'coal', isSolid = (t: NodeType) => isTree(t) || isRock(t) || t === 'cactus';
export interface WNode { id: number; t: NodeType; x: number; y: number; z: number; s: number; r: number; v: number; rad: number }
export interface Site { x: number; z: number; y: number; r: number; yaw: number }
export interface World {
  seed: number; h: Float32Array; forest: Float32Array; bw: Float32Array; top: Uint8Array; start: Site; hut: Site; light: Site; wreck: Site;
  /** 主のすみか。番号は土地の番号と同じ */ lairs: Site[]; /** 溶岩の池 */ lava: { x: number; y: number; z: number; r: number }[];
  /** 海岸からの距離（内側が＋） */ shore: (x: number, z: number) => number;
  /** 32m 四方の中の物。初めて近づいたときに作る */ cell(i: number, j: number): WNode[]; node(id: number): WNode | undefined; /** 島じゅうの物（確認用。重い） */ readonly nodes: WNode[]
}
/** 土地の番号。0 草原 1 貝の浜 2 沼 3 深い森 4 高原 5 雪山 6 赤い谷 7 火山 8 砂漠 9 紅葉の森 10 黒い丘 */
export const NB = 11, B = { meadow: 0, coast: 1, swamp: 2, forest: 3, high: 4, snow: 5, canyon: 6, volcano: 7, desert: 8, autumn: 9, core: 10 } as const;
const RING = [0, 2, 3, 4, 5, 6, 7, 8, 9, 1], CELL = 32, CN = SIZE / CELL, TA = 6.283185307179586;
/** 雪が積もる高さ（雪山の外） */
export const SNOW = 92;
const TREES = [.75, .35, .8, 1.5, .22, .75, .25, 0, 0, 1.4, .12];

export function makeWorld(seed: number): World {
  const A = noise2(seed ^ 0x51ab), N = noise2(seed ^ 0x9e37), F = noise2(seed ^ 0x1234), C = noise2(seed ^ 0x77e1), r = rng(seed ^ 0x777);
  const CT = 8192, ct = new Float32Array(CT + 1); for (let k = 0; k <= CT; k++) { const a = k / CT * TA, c = Math.cos(a), s = Math.sin(a); ct[k] = 2480 + 230 * A.n(c * 1.3 + 7, s * 1.3 + 3) + 160 * A.n(c * 3.4 + 1, s * 3.4 + 9) + 62 * A.n(c * 11 + 1, s * 11 + 5) + 15 * A.n(c * 42 + 1, s * 42 + 5); } ct[CT] = ct[0];
  const coastR = (a: number) => { const u = ((a / TA) % 1 + 1) % 1 * CT, i = Math.min(CT - 1, Math.floor(u)); return lerp(ct[i], ct[i + 1], u - i); }, shore = (x: number, z: number) => coastR(Math.atan2(z, x)) - Math.hypot(x, z);
  const a0 = Math.PI / 2 + (r() - .5) * .6, flip = r() < .5 ? 1 : -1;              // 目覚める浜（南）
  const at = (a: number, c: number, rad: number): Site => { const R = coastR(a) - c; return { x: Math.cos(a) * R, z: Math.sin(a) * R, y: 0, r: rad, yaw: -a - Math.PI / 2 }; };
  const start = at(a0, 9, 5), hut = at(a0 + .0175, 46, 9), light = at(a0 - .135, 34, 11), wreck = at(a0 - .0375, 5, 10), sites = [hut, light, wreck, start];
  // 土地の中心
  const ax: number[] = [], az: number[] = []; RING.forEach((b, k) => { const a = a0 + flip * (k / 10 * TA + (k ? (r() - .5) * .16 : 0)), R = b === 0 ? 1750 : b === 1 ? 1900 : 1420 + r() * 260; ax[b] = Math.cos(a) * R; az[b] = Math.sin(a) * R; }); ax[10] = az[10] = 0;
  const lairs: Site[] = ax.map((x, b) => { let X = x, Z = az[b]; const l = Math.hypot(X, Z) || 1; if (b === 7) { X -= X / l * 330; Z -= Z / l * 330; } if (b === 0) { X -= X / l * 420; Z -= Z / l * 420; } if (b === 1) { const R = coastR(Math.atan2(Z, X)) - 75; X = X / l * R; Z = Z / l * R; } return { x: X, z: Z, y: 0, r: 19, yaw: Math.atan2(-X, -Z) || 0 }; });
  const bw = new Float32Array(BN * BN * NB), top = new Uint8Array(BN * BN), dd = new Float32Array(NB);
  for (let j = 0; j < BN; j++) for (let i = 0; i < BN; i++) {
    const x = i * BS - HALF, z = j * BS - HALF, wx = x + F.fbm(x / 520, z / 520 + 9, 3) * 300, wz = z + F.fbm(x / 520 + 30, z / 520, 3) * 300; let m = 1e9; for (let b = 0; b < NB; b++) { dd[b] = Math.hypot(wx - ax[b], wz - az[b]) + (b === 10 ? 330 : 0); m = Math.min(m, dd[b]); }
    let t = 0, bi = 0; const k = (j * BN + i) * NB; for (let b = 0; b < NB; b++) { const q = Math.max(0, 1 - (dd[b] - m) / 190), v = q * q * (3 - 2 * q); bw[k + b] = v; t += v; if (dd[b] === m) bi = b; } for (let b = 0; b < NB; b++) bw[k + b] /= t; top[j * BN + i] = bi;
  }
  const vx = ax[7], vz = az[7], CR = 62, RIM = 236, ox = ax[8] + 90, oz = az[8] - 60; // 火口と、砂漠の泉
  const L = new Float64Array(NB), wt: number[] = [];
  const W0 = { bw } as World; let amp = 0; // amp：細かいでこぼこの強さ
  const raw = (x: number, z: number) => {
    const c = shore(x, z); amp = 0; if (c < 0) return Math.max(-9, c * .075 - .02);
    const beach = 1.7 * (1 - Math.exp(-c / 17)), up = smooth(20, 130, c); lands(W0, x, z, wt);
    const hill = A.fbm(x / 170, z / 170, 4), mt = smooth(.02, .46, C.fbm(x / 640 + 3, z / 640 + 8, 3) + .10) * smooth(180, 620, c); const need = wt[5] + wt[0] * mt + wt[3] + wt[9] + wt[4] > 0, rid = need ? Math.max(0, 1 - Math.abs(N.fbm(x / 230 + 5, z / 230, 4)) * 2.1) ** 2 : 0;
    L[0] = 5 + hill * 8 + mt * (8 + rid * 26); L[1] = 2.4 + hill * 4; L[3] = 8 + hill * 22 + mt * (14 + rid * 52); L[4] = 44 + hill * 11 + rid * 5; L[9] = 7 + hill * 18 + mt * (12 + rid * 44); L[5] = 34 + hill * 26 + rid * 118;
    if (wt[2] > 0) L[2] = -.72 + C.fbm(x / 42, z / 42, 3) * 2.6; if (wt[6] > 0) { const v = Math.abs(N.fbm(x / 300 + 60, z / 300, 3)), h = lerp(4, 58 + hill * 9, smooth(.035, .13, v)), q = h / 9.5, f = Math.floor(q); L[6] = lerp(h, (f + smooth(.55, .95, q - f)) * 9.5, .72); }
    if (wt[7] > 0) { const d = Math.hypot(x - vx, z - vz), w = d * (1 + .10 * N.n(x / 90, z / 90)); L[7] = 10 + hill * 12 + Math.max(0, 1 - w / 660) ** 1.55 * 262 + Math.abs(N.n(x / 60, z / 60)) * 5 * smooth(90, 200, d); if (d < CR + 30) L[7] = lerp(RIM - 34, Math.min(L[7], RIM), smooth(CR - 18, CR + 10, d)); }
    if (wt[8] > 0) { const du = 1 - Math.abs(N.n((x + z * .4) / 74 + hill * .7, z / 190)); L[8] = 6 + hill * 7 + du * du * 10; L[8] = lerp(-1.8, L[8], smooth(16, 46, Math.hypot(x - ox, z - oz) * (1 + .2 * N.n(x / 20, z / 20)))); } if (wt[10] > 0) L[10] = 20 + hill * 8 + 52 * smooth(470, 34, Math.hypot(x, z)) + rid * 4;
    let l = 0; for (let b = 0; b < NB; b++) if (wt[b] > 0) l += L[b] * wt[b]; const tall = smooth(20, 150 + Math.max(0, l - 20) * 2.2, c); let h = beach + (l < 12 ? up : Math.min(up, tall)) * l;
    let nr = 1e9; for (const s of sites) nr = Math.min(nr, Math.hypot(x - s.x, z - s.z)); let keep = smooth(70, 150, nr); for (const s of lairs) { const d = Math.hypot(x - s.x, z - s.z); if (d < 160) keep *= smooth(60, 130, d); }
    // 川と湖は、海と同じ水面まで掘る
    const dry = clamp(1 - (wt[7] + wt[8] + wt[10]) * 2.2, 0, 1); let w = 1; if (dry > 0 && keep > 0) { const wb = A.fbm(x / 90 + 40, z / 90, 2) * .030, rv = Math.abs(C.n(x / 860 + 20, z / 860 + 31) + wb), k = smooth(.009, .070 + Math.max(0, h) * .0016, rv), q = 1 - smooth(.30, .44, C.fbm(x / 430 + 60, z / 430 + 12, 2)); w = Math.min(lerp(1, k, smooth(8, 40, c) * keep * dry), lerp(1, q, smooth(90, 170, c) * keep * dry)); if (w < 1) h = lerp(-2.6, h, w); }
    amp = w * smooth(14, 40, c) * (.35 + mt * .7 + wt[5] * .9 + wt[6] * .5 + wt[7] * .9 - wt[8] * .22 - wt[2] * .2); return h;
  };
  // 4m ごとに計算し、2m ごとへ滑らかに増やす
  const h = new Float32Array(GN * GN).fill(-9), am = new Float32Array(FN * FN), forest = new Float32Array(FN * FN);
  for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const x = i * FS - HALF, z = j * FS - HALF; if (x * x + z * z > 9.3e6) continue; h[j * 2 * GN + i * 2] = raw(x, z); am[j * FN + i] = amp; }
  const cub = (a: number, b: number, c: number, d: number) => (9 * (b + c) - a - d) / 16;
  for (let j = 0; j < GN; j += 2) for (let i = 3; i < GN - 3; i += 2) { const k = j * GN + i; h[k] = cub(h[k - 3], h[k - 1], h[k + 1], h[k + 3]); }
  for (let j = 3; j < GN - 3; j += 2) { const r0 = j * GN; for (let i = 0; i < GN; i++) { const k = r0 + i; h[k] = cub(h[k - 3 * GN], h[k - GN], h[k + GN], h[k + 3 * GN]); } }
  for (let j = 0; j < GN - 1; j++) for (let i = 0; i < GN - 1; i++) { const a = am[(j >> 1) * FN + (i >> 1)]; if (a > 0) { const x = i * CS, z = j * CS; h[j * GN + i] += (N.n(x / 13, z / 13) * .5 + (a > .6 ? N.n(x / 6.4 + 9, z / 6.4) * .25 : 0)) * a; } }
  const w = { seed, h, forest, bw, top, start, hut, light, wreck, lairs, lava: [], shore } as unknown as World;
  const patch = (s: { x: number; z: number }, R: number, fn: (d: number, v: number, x: number, z: number) => number) => { const i0 = Math.max(0, Math.floor((s.x - R + HALF) / CS)), j0 = Math.max(0, Math.floor((s.z - R + HALF) / CS)), n = Math.ceil(R * 2 / CS) + 1; for (let j = j0; j <= Math.min(GN - 1, j0 + n); j++) for (let i = i0; i <= Math.min(GN - 1, i0 + n); i++) { const x = i * CS - HALF, z = j * CS - HALF, d = Math.hypot(x - s.x, z - s.z); if (d < R) h[j * GN + i] = fn(d, h[j * GN + i], x, z); } };
  patch(light, 60, (d, v, x, z) => v + (12 * (1 - smooth(10, 46, d)) + N.fbm(x / 7, z / 7, 3) * 2.2 * smooth(9, 16, d) * (1 - smooth(30, 50, d))) * smooth(-25, 12, shore(x, z)));
  for (const s of [hut, light]) { s.y = height(w, s.x, s.z); const R = s.r * 1.9; patch(s, R, (d, v) => lerp(s.y, v, smooth(s.r * .62 + 1, R, d))); } // 平らにならす
  lairs.forEach((s, b) => { s.y = Math.max(b === 2 ? 1.1 : 2.2, height(w, s.x, s.z)); const R = s.r * (b === 5 || b === 7 || b === 6 ? 4 : 2.6); patch(s, R, (d, v) => lerp(s.y, v, smooth(s.r, R, d))); });
  w.lava.push({ x: vx, z: vz, y: RIM - 27, r: CR + 2 }); for (let k = 0; k < 5; k++) { const a = r() * TA, d = 250 + r() * 260, x = vx + Math.cos(a) * d, z = vz + Math.sin(a) * d; if (Math.hypot(x - lairs[7].x, z - lairs[7].z) < 70 || shore(x, z) < 120) continue; const R = 9 + r() * 8, y = height(w, x, z); patch({ x, z }, R + 7, (q, v) => lerp(y - 1.6, v, smooth(R - 3, R + 7, q))); w.lava.push({ x, z, y: y - .55, r: R + 1 }); }
  start.y = height(w, start.x, start.z); wreck.y = height(w, wreck.x, wreck.z);
  const all = [...sites, ...lairs];
  for (let j = 1; j < FN - 1; j++) for (let i = 1; i < FN - 1; i++) {
    const k = j * 2 * GN + i * 2, y = h[k]; if (y < .5) continue; const x = i * FS - HALF, z = j * FS - HALF, b = top[Math.round(j / 4) * BN + Math.round(i / 4)]; if (!TREES[b] || b === 7) continue; const sl = Math.hypot(h[k + 1] - h[k - 1], h[k + GN] - h[k - GN]) / (2 * CS), sw = b === 2, sn = b === 5;
    let f = (sw ? smooth(.5, 1.3, y) : smooth(1.6, 3.6, y)) * smooth(-.10, .12, F.fbm(x / 150, z / 150, 4) - .02 + (b === 3 ? .14 : b === 9 ? .08 : b === 4 || b === 6 ? -.16 : 0)) * (1 - smooth(.65, 1.0, sl)) * (1 - smooth(sn ? 86 : SNOW - 14, sn ? 122 : SNOW + 12, y));
    if (f > 0) for (const s of all) { const d = Math.abs(x - s.x) < 60 ? Math.hypot(x - s.x, z - s.z) : 99; if (d < s.r * 2.2) f *= smooth(s.r * .9, s.r * 1.9, d); } forest[j * FN + i] = f * Math.min(1, TREES[b] + .25);
  }
  // ---- 置く物
  const cells = new Map<number, WNode[]>(), none: WNode[] = [];
  w.cell = (ci, cj) => {
    if (ci < 0 || cj < 0 || ci >= CN || cj >= CN) return none; const key = cj * CN + ci, old = cells.get(key); if (old) return old; const o: WNode[] = []; cells.set(key, o); const X0 = ci * CELL - HALF, Z0 = cj * CELL - HALF; if (shore(X0 + 16, Z0 + 16) < -60) return o;
    const r = rng((seed ^ Math.imul(key + 1, 0x9e3779b1)) >>> 0), nearSite = all.filter(s => Math.abs(s.x - X0 - 16) < 60 && Math.abs(s.z - Z0 - 16) < 60);
    const put = (t: NodeType, x: number, z: number, y: number, s: number, rad: number) => { if (o.length < 250) o.push({ id: key * 256 + o.length + 1, t, x, y, z, s, r: r() * TA, v: Math.floor(r() * 4), rad: rad * s }); };
    const grid = (n: number, fn: (x: number, z: number, y: number, f: number, b: number) => void) => { const st = CELL / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = X0 + (i + r() * .92) * st, z = Z0 + (j + r() * .92) * st, y = height(w, x, z); if (y < .12) continue; let ok = true; for (const s of nearSite) if (s !== start && Math.hypot(x - s.x, z - s.z) < s.r * .95) ok = false; if (ok && w.lava.some(l => Math.hypot(l.x - x, l.z - z) < l.r + 1.5 && y < l.y + 5)) ok = false; if (ok) fn(x, z, y, woods(w, x, z), land(w, x, z)); } };
    grid(6, (x, z, y, f, b) => { const q = r(); if (b === 8) { if (y > 3 && q < .035) put('cactus', x, z, y, .75 + r() * .6, .3); else if (q > .992) put('dead', x, z, y, .5 + r() * .3, .3); return; } if (b === 7) { if (q < .018) put('dead', x, z, y, .55 + r() * .5, .3); return; }
      if (q < f * .56) { const br = F.n(x / 120 + 30, z / 120); put(b === 2 ? br > -.1 ? 'dead' : 'broad' : b === 10 ? 'dead' : b === 5 ? 'pine' : b === 9 ? br > -.28 ? 'broad' : 'pine' : br > .12 && y < 40 ? 'broad' : 'pine', x, z, y, .72 + r() * .62, .34); } else if (f < .1 && y > 3 && y < SNOW && b !== 5 && q > .9965) put('broad', x, z, y, .9 + r() * .6, .34); });
    grid(2, (x, z, y, f, b) => { const sl = slope(w, x, z), q = r(); if (q < .10 + smooth(.4, .9, sl) * .6 + (y < 2 ? .06 : 0) + (y > 50 ? .12 : 0) + (b === 6 || b === 7 ? .14 : 0)) { const u = r(), ore = b === 5 ? .30 : b === 6 ? .34 : b === 7 ? .30 : b === 4 ? .16 : b === 3 ? .05 : 0, cl = b === 7 ? .34 : b === 6 ? .18 : b === 3 || b === 9 ? .07 : b === 5 ? .10 : 0; put(u < ore ? 'iron' : u < ore + cl ? 'coal' : 'boulder', x, z, y, .7 + r() ** 2 * 1.7, .95); } });
    grid(3, (x, z, y, f, b) => { if (y > 2 && y < SNOW && b < 7 + (b === 9 ? 9 : 0) && b !== 5 && r() < (.12 + .2 * f * (1 - f)) * .68) put('berry', x, z, y, .8 + r() * .4, .1); });
    grid(4, (x, z, y, f, b) => { if (y < SNOW && r() < (y < 2.2 ? .12 : b === 7 || b === 8 ? .03 : .04 + f * .3)) put('stick', x, z, y, .8 + r() * .5, 0); });
    grid(4, (x, z, y, f, b) => { if (r() < (y < 2.2 ? .2 : .09 + slope(w, x, z) * .2) * .8) put('stone', x, z, y, .8 + r() * .5, 0); });
    grid(4, (x, z, y, f, b) => { if (y > (b === 2 ? .5 : 1.5) && y < SNOW - 8 && b !== 5 && b !== 7 && r() < (b === 8 ? .03 : b === 2 ? .42 : .26) * (1 - f * .75)) put('tall', x, z, y, .8 + r() * .5, 0); });
    grid(3, (x, z, y, f, b) => { if (f > .5 && b !== 5 && r() < (b === 2 || b === 9 ? .28 : .16)) put('mush', x, z, y, .8 + r() * .5, 0); });
    grid(5, (x, z, y, f, b) => { if (y < .8 && shore(x, z) < 60 && r() < (b === 1 ? .34 : .2)) put('shell', x, z, y, .8 + r() * .5, 0); });
    grid(2, (x, z, y, f, b) => { if (y > 2 && y < 60 && f < .6 && b !== 5 && b !== 7 && b !== 8 && b !== 10 && r() < .10) put('wild', x, z, y, .8 + r() * .4, 0); });
    return o;
  };
  w.node = id => w.cell(Math.floor((id - 1) / 256) % CN, Math.floor((id - 1) / 256 / CN))[(id - 1) % 256];
  let every: WNode[] | null = null; Object.defineProperty(w, 'nodes', { get: () => { if (!every) { every = []; for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) every.push(...w.cell(i, j)); } return every; } });
  return w;
}
export function sample(w: World, g: Float32Array, x: number, z: number) {
  const X = clamp((x + HALF) / CS, 0, GN - 1.001), Z = clamp((z + HALF) / CS, 0, GN - 1.001), i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, k = j * GN + i;
  // 三角形の面に合わせる（表示する地面と同じ高さにする）
  const a = g[k], b = g[k + 1], c = g[k + GN], d = g[k + GN + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export const height = (w: World, x: number, z: number) => sample(w, w.h, x, z);
/** 森の濃さ 0〜1 */
export const woods = (w: World, x: number, z: number) => { const X = clamp((x + HALF) / FS, 0, FN - 1.001), Z = clamp((z + HALF) / FS, 0, FN - 1.001), i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, k = j * FN + i, f = w.forest; return lerp(lerp(f[k], f[k + 1], u), lerp(f[k + FN], f[k + FN + 1], u), v); };
/** その場所の土地の割合（NB 個。合計1） */
export function lands(w: World, x: number, z: number, o: number[] = []): number[] { const X = clamp((x + HALF) / BS, 0, BN - 1.001), Z = clamp((z + HALF) / BS, 0, BN - 1.001), i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, k = (j * BN + i) * NB, b = w.bw, d = BN * NB; for (let n = 0; n < NB; n++) o[n] = lerp(lerp(b[k + n], b[k + NB + n], u), lerp(b[k + d + n], b[k + d + NB + n], u), v); return o; }
/** いちばん強い土地の番号 */
export function land(w: World, x: number, z: number): number { const i = clamp(Math.round((x + HALF) / BS), 0, BN - 1), j = clamp(Math.round((z + HALF) / BS), 0, BN - 1); return w.top[j * BN + i]; }
export const slope = (w: World, x: number, z: number) => Math.hypot(height(w, x + 1, z) - height(w, x - 1, z), height(w, x, z + 1) - height(w, x, z - 1)) / 2;
export function near(w: World, x: number, z: number, d: number, fn: (n: WNode, dist: number) => void) {
  const a = Math.floor((x - d + HALF) / CELL), b = Math.floor((x + d + HALF) / CELL), c = Math.floor((z - d + HALF) / CELL), e = Math.floor((z + d + HALF) / CELL);
  for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) for (const n of w.cell(i, j)) { const q = Math.hypot(n.x - x, n.z - z); if (q <= d) fn(n, q); }
}
