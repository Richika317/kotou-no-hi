// 焚き火まわり。上に材料、下に薪、右にできあがり。
import { COOKER, DISH, FUEL, ITEMS, type Cooker, type Item, type Bag } from './data.ts';
export interface Cell { i: Item; n: number }
export interface Hearth { on: boolean; fuel: number; fs: (Cell | null)[]; is: (Cell | null)[]; os: (Item | null)[]; ck: 'pan' | 'pot' | null; prog: number; /** 鉄を溶かす炉 */ fg?: boolean }
export const newHearth = (fuel: number): Hearth => ({ on: fuel > 0, fuel, fs: [null, null], is: [null, null], os: [null, null], ck: null, prog: 0 });
export const newForge = (): Hearth => ({ ...newHearth(0), os: [null, null, null, null, null, null], fg: true });
export const kind = (h: Hearth): Cooker => h.fg ? 'forge' : h.ck ?? 'fire';
export const rawFor = (i: Item) => DISH.some(d => i in d.need);
export function dish(h: Hearth) { const have: Bag = {}; for (const c of h.is) if (c) have[c.i] = (have[c.i] ?? 0) + c.n; const k = kind(h), size = (b: Bag) => Object.values(b).reduce((a, n) => a + n, 0); return DISH.filter(d => d.at.includes(k) && (Object.keys(d.need) as Item[]).every(i => (have[i] ?? 0) >= d.need[i]!)).sort((a, b) => Object.keys(b.need).length - Object.keys(a.need).length || size(b.need) - size(a.need))[0] ?? null; }
export const left = (h: Hearth) => h.fuel + h.fs.reduce((a, c) => a + (c ? FUEL[c.i]! * c.n : 0), 0);
export function burn(h: Hearth): boolean { const k = h.fs.findIndex(c => c); if (k < 0) return false; const c = h.fs[k]!; h.fuel += FUEL[c.i]!; if (--c.n <= 0) h.fs[k] = null; return true; }
export type HEv = 'out' | 'done' | 'full' | '';
export function tick(h: Hearth, dt: number, cook = dt): HEv {
  if (!h.on) return ''; h.fuel -= dt; if (h.fuel <= 0) { const over = h.fuel; h.fuel = 0; if (burn(h)) h.fuel += over; if (h.fuel <= 0) { h.fuel = 0; h.on = false; return 'out'; } }
  const d = dish(h); if (!d || h.os.filter(o => !o).length < d.n) { h.prog = 0; return ''; } h.prog += cook; if (h.prog < d.t) return ''; h.prog = 0;
  for (const i of Object.keys(d.need) as Item[]) { let n = d.need[i]!; for (let k = 0; k < h.is.length; k++) { const c = h.is[k]; if (!c || c.i !== i) continue; const m = Math.min(n, c.n); c.n -= m; n -= m; if (c.n <= 0) h.is[k] = null; } } for (let k = 0; k < d.n; k++) h.os[h.os.indexOf(null)] = d.out; return 'done';
}
/** 枠に入れる。残った数を返す */
export function put(a: (Cell | null)[], i: Item, n: number, at = -1): number { const ks = at >= 0 ? [at] : [...a.keys()]; for (const k of ks) { const c = a[k]; if (n > 0 && c && c.i === i) { const m = Math.min(n, ITEMS[i].stack - c.n); c.n += m; n -= m; } } for (const k of ks) if (n > 0 && !a[k]) { const m = Math.min(n, ITEMS[i].stack); a[k] = { i, n: m }; n -= m; } return n; }
/** 上に置く物を替える。枠からあふれた物を返す */
export function setCooker(h: Hearth, ck: Hearth['ck']): Cell[] { h.ck = ck; h.prog = 0; const c = COOKER[kind(h)], rest: Cell[] = []; const is = h.is.filter(Boolean) as Cell[], os = h.os.filter(Boolean) as Item[]; rest.push(...is.slice(c.ins), ...os.slice(c.outs).map(i => ({ i, n: 1 }))); h.is = [...Array(c.ins)].map((_, k) => is[k] ?? null); h.os = [...Array(c.outs)].map((_, k) => os[k] ?? null); return rest; }
export const contents = (h: Hearth): Cell[] => [...h.fs, ...h.is, ...h.os.map(i => i && { i, n: 1 }), h.ck && { i: h.ck as Item, n: 1 }].filter(Boolean) as Cell[];
