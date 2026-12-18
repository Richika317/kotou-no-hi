// マス目の持ち物。ここだけで置けるかどうかを決める。
import { ITEMS, type Item, type Bag } from './data.ts';
export const GW = 10, GH = 5, POUCH = 6; // ポーチ 6×5=30マス、リュックで 10×5=50マス
export interface Stack { u: number; i: Item; n: number; x: number; y: number; r: number; d?: number }
export interface Inv { bag: Stack[]; eq: (Stack | null)[]; /** 防具。頭、胴、足 */ arm: (Stack | null)[]; pack: Stack | null; meal: Stack | null }
export type Place = { k: 'bag'; u?: number; x?: number; y?: number; r?: number } | { k: 'eq'; n: number } | { k: 'arm'; n: number } | { k: 'pack' } | { k: 'meal' };
export const emptyInv = (): Inv => ({ bag: [], eq: [null, null, null, null], arm: [null, null, null], pack: null, meal: null });
export const width = (v: Inv) => (v.pack ? GW : POUCH);
export const dims = (i: Item, r: number): [number, number] => { const [w, h] = ITEMS[i].size; return r ? [h, w] : [w, h]; };
/** 縦と横が同じ物は、回しても変わらないので回さない */
export const canTurn = (i: Item) => ITEMS[i].size[0] !== ITEMS[i].size[1];
export const canWear = (i: Item) => !!(ITEMS[i].tool || ITEMS[i].worn || i === 'bandage');
/** その枠に入るか */
export const fits = (i: Item, p: Place) => p.k === 'eq' ? canWear(i) : p.k === 'arm' ? ITEMS[i].arm?.at === p.n : p.k === 'meal' ? canMeal(i) : p.k === 'pack' ? i === 'pack' : true;
export const canMeal = (i: Item) => !!ITEMS[i].food && (ITEMS[i].hp ?? 0) >= 0;
export function hits(v: Inv, i: Item, x: number, y: number, r: number, skip = 0): Stack[] | null { const [w, h] = dims(i, r); if (x < 0 || y < 0 || x + w > width(v) || y + h > GH) return null; return v.bag.filter(s => { if (s.u === skip) return false; const [a, b] = dims(s.i, s.r); return x < s.x + a && s.x < x + w && y < s.y + b && s.y < y + h; }); }
export function spot(v: Inv, i: Item, pref = 0): [number, number, number] | null { const sq = ITEMS[i].size[0] === ITEMS[i].size[1]; for (const r of sq ? [0] : [pref, 1 - pref]) for (let x = 0; x < width(v); x++) for (let y = 0; y < GH; y++) if (hits(v, i, x, y, r)?.length === 0) return [x, y, r]; return null; }
const places = (v: Inv) => [...v.bag, ...v.eq, ...v.arm, v.pack, v.meal].filter(Boolean) as Stack[];
export function count(v: Inv): Bag { const o: Bag = {}; for (const s of places(v)) o[s.i] = (o[s.i] ?? 0) + s.n; return o; }
/** 並べ直す。入りきらなければ何も変えずに false */
export function sort(v: Inv, w = width(v)): boolean {
  const m = new Map<Item, Stack[]>(); for (const s of v.bag) { const l = m.get(s.i) ?? m.set(s.i, []).get(s.i)!; let n = s.n; if (s.d === undefined) for (const q of l) { const k = Math.min(n, ITEMS[s.i].stack - q.n); q.n += k; n -= k; } if (n > 0) l.push({ ...s, n }); }
  const all = [...m.values()].flat(), area = (s: Stack) => ITEMS[s.i].size[0] * ITEMS[s.i].size[1], long = (s: Stack) => Math.max(...ITEMS[s.i].size);
  for (const order of [(a: Stack, b: Stack) => area(b) - area(a) || long(b) - long(a) || (a.i < b.i ? -1 : a.i > b.i ? 1 : 0), (a: Stack, b: Stack) => long(b) - long(a) || area(b) - area(a) || (a.i < b.i ? -1 : a.i > b.i ? 1 : 0)]) for (const pref of [0, 1]) {
    const t: Inv = { bag: [], eq: [], arm: [], pack: w > POUCH ? ({} as Stack) : null, meal: null }; let ok = true; for (const s of [...all].sort(order)) { const q = spot(t, s.i, pref); if (!q) { ok = false; break; } t.bag.push({ ...s, x: q[0], y: q[1], r: q[2] }); } if (ok) { v.bag = t.bag; return true; }
  } return false;
}
/** 入れられた残りの数を返す */
export function add(v: Inv, i: Item, n: number, id: () => number, d?: number): number {
  const D = ITEMS[i], dur = D.tool ? d ?? D.tool.dur : undefined;
  if (dur === undefined) for (const s of [v.meal, ...v.eq, ...v.bag]) if (s && s.i === i && n > 0) { const k = Math.min(n, D.stack - s.n); s.n += k; n -= k; }
  while (n > 0) { const s: Stack = { u: id(), i, n: Math.min(n, D.stack), x: 0, y: 0, r: 0 }; if (dur !== undefined) s.d = dur; if (i === 'pack' && !v.pack) { v.pack = s; n -= s.n; continue; } if (D.arm && !v.arm[D.arm.at]) { v.arm[D.arm.at] = s; n -= s.n; continue; } const e = v.eq.indexOf(null); if ((D.tool || D.worn) && e >= 0) { v.eq[e] = s; n -= s.n; continue; } const q = spot(v, i); if (!q) break;[s.x, s.y, s.r] = q; v.bag.push(s); n -= s.n; }
  return n;
}
/** あといくつ入るか（数えるだけ） */
export function room(v: Inv, i: Item): number { const c: Inv = structuredClone(v); let id = 1e9; return 400 - add(c, i, 400, () => id++); }
export function remove(v: Inv, i: Item, n: number, keep?: Stack | null): number {
  const ls = places(v).filter(s => s.i === i).sort((a, b) => (a === keep ? 1 : 0) - (b === keep ? 1 : 0) || (v.bag.includes(b) ? 1 : 0) - (v.bag.includes(a) ? 1 : 0) || a.n - b.n); for (const s of ls) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (!n) break; } sweep(v); return n;
}
export function sweep(v: Inv) { v.bag = v.bag.filter(s => s.n > 0); v.eq = v.eq.map(s => (s && s.n > 0 ? s : null)); v.arm = v.arm.map(s => (s && s.n > 0 ? s : null)); if (v.meal && v.meal.n <= 0) v.meal = null; if (v.pack && v.pack.n <= 0) v.pack = null; }
export const at = (v: Inv, p: Place): Stack | null => (p.k === 'bag' ? v.bag.find(s => s.u === p.u) ?? null : p.k === 'eq' || p.k === 'arm' ? v[p.k][p.n] ?? null : v[p.k]);
function set(v: Inv, p: Place, s: Stack | null) { if (p.k === 'eq' || p.k === 'arm') v[p.k][p.n] = s; else if (p.k !== 'bag') v[p.k] = s; }
/** 動かす。できたら空文字、できなければ理由 */
export function move(v0: Inv, from: Place, to: Place): { v: Inv; why: string } {
  const v: Inv = structuredClone(v0), s = at(v, from); if (s && to.k === 'bag' && !canTurn(s.i)) to = { ...to, r: 0 }; const no = (why: string) => ({ v: v0, why }); if (!s) return no('もう手元にない');
  if (to.k === 'eq' && !canWear(s.i)) return no(ITEMS[s.i].arm ? '防具は、頭、胴、足の枠に入れる' : '装備枠に入るのは、道具と包帯'); if (to.k === 'arm' && ITEMS[s.i].arm?.at !== to.n) return no(ITEMS[s.i].arm ? `${['頭', '胴', '足'][ITEMS[s.i].arm!.at]}の枠に入れる` : 'ここに入るのは、防具だけ'); if (to.k === 'pack' && s.i !== 'pack') return no('ここはリュック専用'); if (to.k === 'meal' && !canMeal(s.i)) return no(ITEMS[s.i].food ? '生のままでは入れられない。焼いてから' : '食事枠に入るのは、食べ物だけ');
  if (from.k === 'bag') v.bag = v.bag.filter(q => q !== s); else set(v, from, null);
  if (from.k === 'pack') { if (to.k !== 'bag') return no('ここには入れられない'); const w = v.bag.some(q => q.x + dims(q.i, q.r)[0] > POUCH); if (w && !sort(v, POUCH)) return no('荷物が多くて、リュックを外せない'); const r = to.r ?? 0; if (to.x !== undefined && hits(v, s.i, to.x, to.y!, r)?.length === 0) { s.x = to.x; s.y = to.y!; s.r = r; v.bag.push(s); return { v, why: '' }; } let q = spot(v, s.i); if (!q && sort(v, POUCH)) q = spot(v, s.i); if (!q) { const c = { ...v, bag: [...v.bag, { ...s, x: 0, y: 0, r: 0 }] }; if (!sort(c, POUCH)) return no('リュックをしまう空きがない'); v.bag = c.bag; return { v, why: '' }; }[s.x, s.y, s.r] = q; v.bag.push(s); return { v, why: '' }; }
  if (to.k === 'bag') {
    const back = (b: Stack): boolean => { if ((from.k === 'eq' || from.k === 'arm' || from.k === 'meal') && fits(b.i, from)) { set(v, from, b); return true; } if (from.k === 'bag' && hits(v, b.i, s0.x, s0.y, b.r)?.length === 0) { b.x = s0.x; b.y = s0.y; v.bag.push(b); return true; } const q = spot(v, b.i, b.r); if (!q) return false;[b.x, b.y, b.r] = q; v.bag.push(b); return true; }, s0 = { x: s.x, y: s.y };
    if (to.x === undefined) { const q = spot(v, s.i, s.r); if (!q) return no('空きがない。整理すると入ることがある');[s.x, s.y, s.r] = q; v.bag.push(s); return { v, why: '' }; }
    const r = to.r ?? s.r, h = hits(v, s.i, to.x, to.y!, r); if (!h) return no('はみ出している'); const same = h.find(q => q.i === s.i && q.d === undefined && q.n < ITEMS[q.i].stack); if (same) { const k = Math.min(s.n, ITEMS[s.i].stack - same.n); same.n += k; s.n -= k; if (s.n > 0) { if (from.k === 'bag') v.bag.push(s); else set(v, from, s); } return { v, why: '' }; }
    if (h.length > 1) return no('ほかの物とぶつかる'); if (h[0]) v.bag = v.bag.filter(q => q !== h[0]); s.x = to.x; s.y = to.y!; s.r = r; v.bag.push(s); if (h[0] && !back(h[0])) return no('入れかえる空きがない'); return { v, why: '' };
  }
  const old = at(v, to); if (old && old.i === s.i && s.d === undefined && old.n < ITEMS[s.i].stack) { const k = Math.min(s.n, ITEMS[s.i].stack - old.n); old.n += k; s.n -= k; if (s.n > 0) { if (from.k === 'bag') v.bag.push(s); else set(v, from, s); } return { v, why: '' }; }
  set(v, to, s); const sx = s.x, sy = s.y; if (old) { if ((from.k === 'eq' || from.k === 'arm') && fits(old.i, from)) set(v, from, old); else if (from.k === 'bag' && hits(v, old.i, sx, sy, old.r)?.length === 0) { old.x = sx; old.y = sy; v.bag.push(old); } else { const q = spot(v, old.i, old.r); if (!q) return no('入れかえる空きがない');[old.x, old.y, old.r] = q; v.bag.push(old); } } return { v, why: '' };
}
/** 身につけた防具の合計 */
export function armor(v: Inv) { const o = { def: 0, cold: 0, heat: 0 }; for (const s of v.arm) { const a = s && ITEMS[s.i].arm; if (a) { o.def += a.def; o.cold += a.cold; o.heat += a.heat; } } return o; }
