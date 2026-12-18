export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** 種つきの滑らかな2次元ノイズ（-1〜1くらい） */
export function noise2(seed: number) {
  const r = rng(seed), P = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256);
  const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { const a = r() * 6.2831853; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const n = (x: number, y: number) => {
    const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = X & 255, b = Y & 255;
    const g = (i: number, j: number, dx: number, dy: number) => { const h = P[P[(a + i) & 255] + ((b + j) & 255)]; return gx[h] * dx + gy[h] * dy; };
    const s = f(u), t = f(v);
    return 1.5 * lerp(lerp(g(0, 0, u, v), g(1, 0, u - 1, v), s), lerp(g(0, 1, u, v - 1), g(1, 1, u - 1, v - 1), s), t);
  };
  return { n, fbm: (x: number, y: number, o = 4) => { let s = 0, a = .5, k = 1; for (let i = 0; i < o; i++) { s += a * n(x * k, y * k); a *= .5; k *= 2.03; } return s; } };
}
