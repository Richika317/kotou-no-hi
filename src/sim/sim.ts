// 生存ルールの本体。画面や音には触れず、命令(cmd)を受けて状態を進め、出来事(events)を返す。
// 通信対応のときは、これをそのままサーバーで動かす。
import { makeWorld, height, slope, near, woods, land, lands, isTree, isRock, isSolid, HALF, type World, type WNode } from './world.ts';
import { ITEMS, CRAFT, BUILD, FUEL, DISH, COOKER, REPAIR_NEED, CROPS, ANIMALS, LANDS, BOSSES, LORD, DAY, CYCLE, type Item, type Bag, type Build, type Kind } from './data.ts';
import { rng, clamp } from './rng.ts';
import { TALK, entry } from './story.ts';
import * as I from './inv.ts';
import * as H from './hearth.ts';
import { stepBosses, hurtBoss, type Boss, type Zone } from './boss.ts';

export interface Player { id: string; name?: string; off?: boolean; remote?: boolean; down: number; tired: boolean; rest: number; why?: string; x: number; y: number; z: number; yaw: number; pitch: number; hp: number; food: number; warm: number; /** ほてり。100で倒れる */ heat: number; stam: number; v: I.Inv; inv: Bag; sel: number; held: Item | null; mealT: number; cd: number; run: boolean; dead: boolean; bed: number | null; hurtT: number; sleep: boolean; fish?: Fish | null }
/** 釣り糸。w=待つ、b=食いついた */
export interface Fish { x: number; z: number; px: number; pz: number; t: number; st: 'w' | 'b' }
export interface Struct { id: number; k: Build; x: number; y: number; z: number; rot: number; hp: number; h?: H.Hearth; open?: boolean; key: string; /** 畑に植えた物と育ち具合、ぬれている残り秒数 */ c?: { i: Item; g: number } | null; wet?: number }
export interface Beast { id: number; x: number; z: number; yaw: number; hp: number; st: 'prowl' | 'stalk' | 'charge' | 'bite' | 'flee' | 'wall' | 'dead'; t: number; bold: number; dir: number; spd: number; stuck: number; big: boolean; watch: boolean; sid?: number; /** 夜の王が呼んだ獣 */ pet?: boolean }
export interface Animal { id: number; k: Kind; x: number; z: number; yaw: number; hp: number; st: 'graze' | 'walk' | 'flee' | 'charge' | 'dead'; t: number; spd: number; tx: number; tz: number }
export interface Shot { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dmg: number; p: string }
export interface Drop { id: number; x: number; y: number; z: number; items: I.Stack[] }
export type Ev = { t: string; [k: string]: any };
export type Look = { kind: 'node'; node: WNode; verb: string; tool?: boolean } | { kind: 'struct'; s: Struct; verb: string } | { kind: 'drop'; d: Drop; verb: string } | { kind: 'mate'; q: Player; verb: string } | { kind: 'elder' | 'chest' | 'light'; verb: string } | null;
const CELL = 3, INF = 1e9, LW: number[] = [], rise = (s: Sim) => s.stage === 8;
const PICK: Partial<Record<WNode['t'], { verb: string; get: (r: () => number) => Bag; back: number }>> = {
  stick: { verb: '枝を拾う', get: r => ({ stick: 1 + (r() < .5 ? 1 : 0) }), back: 900 }, stone: { verb: '石を拾う', get: r => ({ stone: 1 + (r() < .5 ? 1 : 0) }), back: 900 },
  tall: { verb: '草を刈る', get: r => ({ fiber: 2 + (r() < .5 ? 1 : 0) }), back: 800 }, berry: { verb: '赤い実を摘む', get: r => ({ berry: 2 + Math.floor(r() * 2) }), back: 1100 },
  wild: { verb: '掘り出す', get: r => (r() < .5 ? { imo: 1 + (r() < .5 ? 1 : 0) } : { carrot: 1 + (r() < .5 ? 1 : 0) }), back: 1500 },
  cactus: { verb: 'サボテンの実を採る', get: r => ({ cactus: 1 + Math.floor(r() * 2) }), back: 1000 },
  mush: { verb: 'きのこを採る', get: () => ({ mush: 1 }), back: 1100 }, shell: { verb: '貝を拾う', get: () => ({ shell: 1 }), back: 700 },
};
export const rotv = (x: number, z: number, a: number): [number, number] => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];

export class Sim {
  w: World; seed: number; clock = 50; stage = 0; trust = 0; flags: Record<string, any> = {}; repair: Bag = {};
  players = new Map<string, Player>(); structs: Struct[] = []; drops: Drop[] = []; beasts: Beast[] = []; animals: Animal[] = []; shots: Shot[] = []; bosses: Boss[] = []; zones: Zone[] = []; bossT = 0; aniT = 1; events: Ev[] = [];
  ns = new Map<number, { hp: number; back: number }>(); nid = 1; r: () => number; spawnT = 25; boldT = 40; secT = 0; nights = 0;
  constructor(seed: number) { this.seed = seed; this.w = makeWorld(seed); this.r = rng(seed ^ 0xabc); }
  get tod() { return this.clock % CYCLE; } get day() { return Math.floor(this.clock / CYCLE) + 1; } get night() { return this.tod >= DAY; }
  get lit() { return this.stage >= 8; }
  emit(e: Ev) { this.events.push(e); }
  flush() { const e = this.events; this.events = []; return e; }
  join(id: string): Player {
    const s = this.w.start, p: Player = { id, x: s.x, z: s.z, y: s.y, yaw: Math.atan2(-(this.elder.x - s.x), -(this.elder.z - s.z)) + .5, pitch: 0, hp: 78, food: 62, warm: 70, heat: 0, stam: 100, down: 0, tired: false, rest: 0, v: I.emptyInv(), inv: {}, sel: -1, held: null, mealT: 0, cd: 0, run: false, dead: false, bed: null, hurtT: 0, sleep: false, fish: null };
    this.players.set(id, p); return p;
  }
  /** もう一度入った人は、前の続きになる */
  enter(id: string, name: string) { const old = this.players.get(id), p = old ?? this.join(id); if (!old && this.players.size > 1) { const a = this.players.size * 1.3; p.x += Math.cos(a) * 1.6; p.z += Math.sin(a) * 1.6; p.y = height(this.w, p.x, p.z); } p.name = name; p.off = false; p.remote = true; if (!old && this.stage >= 1) this.give(p, 'torch', 1); return p; }
  leave(id: string) { const p = this.players.get(id); if (!p) return; p.off = true; p.sleep = false; p.run = false; if (p.down > 0) { p.down = 0; p.hp = 15; } }
  /** 動ける人 */
  get live() { return [...this.players.values()].filter(p => !p.dead && !p.off && p.down <= 0); }
  setStage(n: number) { if (n > this.stage) { this.stage = n; this.emit({ t: 'goal', n }); } }
  // ---- 持ち物
  uid = () => this.nid++;
  /** 持ち物が変わったら呼ぶ。数の合計と、手に持っている物を合わせる */
  recount(p: Player) { p.inv = I.count(p.v); if (p.sel >= 0 && !p.v.eq[p.sel]) p.sel = -1; const s = p.sel >= 0 ? p.v.eq[p.sel] : null; p.held = s && !ITEMS[s.i].worn ? s.i : null; }
  setInv(p: Player, b: Bag) { p.v = I.emptyInv(); p.sel = -1; for (const k of Object.keys(b) as Item[]) I.add(p.v, k, b[k]!, this.uid); this.recount(p); }
  /** 渡す。入りきらない分は足元に置く */
  give(p: Player, i: Item, n: number, d?: number, quiet = false) { const left = I.add(p.v, i, n, this.uid, d); this.recount(p); if (n > left && !quiet) this.emit({ t: 'get', p: p.id, i, n: n - left }); if (left > 0) { this.spill(p.x, p.z, [{ u: this.uid(), i, n: left, x: 0, y: 0, r: 0, d }]); this.emit({ t: 'full', p: p.id, i, n: left }); } }
  spill(x: number, z: number, items: I.Stack[]) { let d = this.drops.find(d => Math.hypot(d.x - x, d.z - z) < 2.5); if (!d) { const a = this.r() * 6.28; const X = x + Math.cos(a) * .9, Z = z + Math.sin(a) * .9; this.drops.push(d = { id: this.uid(), x: X, z: Z, y: Math.max(height(this.w, X, Z), this.floorAt(X, Z)?.y ?? -99), items: [] }); } for (const s of items) { const q = s.d === undefined ? d.items.find(q => q.i === s.i) : undefined; if (q) q.n += s.n; else d.items.push({ ...s, x: 0, y: 0, r: 0 }); } }
  has(p: Player, b: Bag) { return (Object.keys(b) as Item[]).every(k => (p.inv[k] ?? 0) >= b[k]!); }
  take(p: Player, b: Bag) { for (const k of Object.keys(b) as Item[]) I.remove(p.v, k, b[k]!, p.sel >= 0 ? p.v.eq[p.sel] : null); this.recount(p); }
  wear(p: Player, i: Item, n: number) { const s = p.v.eq[p.sel]; if (!s || s.i !== i) return; s.d = (s.d ?? ITEMS[i].tool!.dur) - n; if (s.d > 0) return; p.v.eq[p.sel] = null; this.emit({ t: 'break', p: p.id, i }); const b = p.v.bag.find(q => q.i === i); if (b) { p.v.bag = p.v.bag.filter(q => q !== b); p.v.eq[p.sel] = b; } this.recount(p); }
  alive(n: WNode) { const s = this.ns.get(n.id); return !s || s.back <= this.clock || s.back === INF; }
  nhp(n: WNode) { const s = this.ns.get(n.id); return s && s.back === INF ? s.hp : isRock(n.t) ? Math.round(5 + n.s * 3) : 6; }
  // ---- 位置
  get elder() { const h = this.w.hut, [x, z] = rotv(1.5, 5.1, h.yaw); return { x: h.x + x, z: h.z + z, here: !this.night }; }
  get hutFire() { const h = this.w.hut, [x, z] = rotv(0, 5.6, h.yaw); return { x: h.x + x, z: h.z + z, y: height(this.w, h.x + x, h.z + z), lit: !this.night }; }
  get chest() { const h = this.w.wreck, [x, z] = rotv(5.4, 3.1, h.yaw); return { x: h.x + x, z: h.z + z }; }
  get lampY() { return this.w.light.y + 15.2; }
  *boxes(): Generator<{ x: number; z: number; rot: number; hx: number; hz: number; s?: Struct; y0: number; top?: number }> {
    for (const s of this.structs) {
      if (s.k === 'wall') yield { x: s.x, z: s.z, rot: s.rot, hx: 1.55, hz: .12, s, y0: s.y };
      else if (s.k === 'fence' || s.k === 'swall' || s.k === 'gate' && !s.open) yield { x: s.x, z: s.z, rot: s.rot, hx: 1.02, hz: s.k === 'swall' ? .24 : .1, s, y0: s.y, top: 1.35 };
      else if (s.k === 'lamp' || s.k === 'slamp') yield { x: s.x, z: s.z, rot: s.rot, hx: .16, hz: .16, s, y0: s.y };
      else if (s.k === 'door') for (const [a, hw, d] of [[-1.05, .5, 0], [1.05, .5, 0], [0, .55, 1]]) { if (d && s.open) continue; const [x, z] = rotv(a, 0, s.rot); yield { x: s.x + x, z: s.z + z, rot: s.rot, hx: hw, hz: .12, s, y0: s.y }; }
    }
    const h = this.w.hut; yield { x: h.x, z: h.z, rot: h.yaw, hx: 2.9, hz: 2.5, y0: h.y };
    const k = this.w.wreck; for (const [a, b, hx, hz] of [[-7.5, -.2, 6.6, 3], [2.2, -.7, 3.4, 2.4]]) { const [x, z] = rotv(a, b, k.yaw); yield { x: k.x + x, z: k.z + z, rot: k.yaw, hx, hz, y0: k.y }; }
  }
  floorAt(x: number, z: number) { for (const s of this.structs) if (s.k === 'floor') { const [a, b] = rotv(x - s.x, z - s.z, -s.rot); if (Math.abs(a) <= 1.55 && Math.abs(b) <= 1.55) return s; } return null; }
  ground(x: number, z: number, y: number) { const g = height(this.w, x, z), f = this.floorAt(x, z); return f && y > f.y - .95 ? Math.max(g, f.y) : g; }
  /** 木、岩、壁から押し出した位置を返す */
  collide(x: number, z: number, y: number, r: number, hit?: (s?: Struct) => void): [number, number] {
    near(this.w, x, z, 4, n => {
      if (!isSolid(n.t) || !this.alive(n) && n.t !== 'cactus') return;
      const R = n.rad + r, dx = x - n.x, dz = z - n.z, d = Math.hypot(dx, dz); if (d < R && d > 1e-4 && y < n.y + n.s * 1.1 + (isRock(n.t) ? 0 : n.t === 'cactus' ? 2 : 9)) { x = n.x + dx / d * R; z = n.z + dz / d * R; hit?.(); }
    });
    for (const b of this.boxes()) {
      if (Math.abs(b.x - x) > 7 || Math.abs(b.z - z) > 7 || y > b.y0 + (b.top ?? 2.4) || y < b.y0 - 2.2) continue;
      let [a, c] = rotv(x - b.x, z - b.z, -b.rot); const px = b.hx + r - Math.abs(a), pz = b.hz + r - Math.abs(c);
      if (px > 0 && pz > 0) { if (pz < px) c += (c < 0 ? -pz : pz); else a += (a < 0 ? -px : px); const [wx, wz] = rotv(a, c, b.rot); x = b.x + wx; z = b.z + wz; hit?.(b.s); }
    }
    for (const [cx, cz, R] of [[this.w.light.x, this.w.light.z, 3.5], [this.elder.x, this.elder.z, this.elder.here ? .45 : -9]]) { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz); if (d < R + r && d > 1e-4) { x = cx + dx / d * (R + r); z = cz + dz / d * (R + r); hit?.(); } }
    return [x, z];
  }
  shelter(x: number, z: number) {
    const f = this.floorAt(x, z); if (!f) return 0; const roof = (s: Struct) => this.structs.some(q => q.k === 'roof' && Math.hypot(q.x - s.x, q.z - s.z) < .4);
    if (!roof(f)) return 0; let c = 0;
    for (let e = 0; e < 4; e++) { const [a, b] = rotv(0, 1.5, f.rot + e * Math.PI / 2); if (this.structs.some(q => (q.k === 'wall' || q.k === 'door') && Math.hypot(q.x - f.x - a, q.z - f.z - b) < .4) || this.structs.some(q => q.k === 'floor' && Math.hypot(q.x - f.x - a * 2, q.z - f.z - b * 2) < .5 && roof(q))) c++; }
    return c >= 4 ? 2 : c >= 3 ? 1.5 : 1;
  }
  fires() { const o: { x: number; z: number; y: number; big?: boolean }[] = this.structs.filter(s => (s.k === 'fire' || s.k === 'forge') && s.h!.on); const h = this.hutFire; return h.lit ? [...o, h] : o; }
  /** 灯っているランプまでの近さ。範囲の外は0 */
  lampAt(x: number, z: number) { if (!this.night) return false; for (const s of this.structs) if (s.k === 'lamp' && Math.hypot(s.x - x, s.z - z) < 13 || s.k === 'slamp' && Math.hypot(s.x - x, s.z - z) < 20) return true; return false; }
  /** 拠点の中か。建てた物の近くには、獣がわかない */
  isBase(x: number, z: number) { for (const s of this.structs) if (s.k !== 'field' && s.k !== 'fire' && Math.hypot(s.x - x, s.z - z) < (s.k === 'slamp' ? 48 : 36)) return true; return false; }
  /** 目の先の地面か水面 */
  aim(p: Player, max: number): { x: number; y: number; z: number; water: boolean } | null { const cp = Math.cos(p.pitch), fx = -Math.sin(p.yaw) * cp, fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * cp, ey = p.y + 1.62; for (let d = .5; d <= max; d += .15) { const x = p.x + fx * d, y = ey + fy * d, z = p.z + fz * d, g = height(this.w, x, z); if (y <= 0 && g < -.12) return { x, y: 0, z, water: g < -.12 }; if (y <= g) return { x, y: g, z, water: false }; } return null; }
  seeds(p: Player): Item | null { return p.v.bag.find(s => CROPS[s.i])?.i ?? null; }
  /** その場所の寒さと暑さ。草原の夜の寒さが 1 */
  clime(x: number, z: number) { const q = lands(this.w, x, z, LW), n = this.night ? 1 : 0; let cold = 0, heat = 0; for (let i = 0; i < q.length; i++) if (q[i] > 0) { cold += q[i] * LANDS[i].cold[n]; heat += q[i] * LANDS[i].heat[n]; } for (const l of this.w.lava) { const d = Math.hypot(l.x - x, l.z - z) - l.r; if (d < 14) heat += 1.2 * (1 - Math.max(0, d) / 14); } return { cold, heat }; }
  fireDist(x: number, z: number) { let d = 99; for (const f of this.fires()) d = Math.min(d, Math.hypot(f.x - x, f.z - z)); return d; }
  // ---- 見ている物
  look(p: Player): Look {
    const ey = p.y + 1.62, cp = Math.cos(p.pitch), fx = -Math.sin(p.yaw) * cp, fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * cp;
    let best: Look = null, bs = 1e9; const tool = p.held ? ITEMS[p.held].tool : undefined;
    const test = (x: number, y: number, z: number, reach: number, r: number, l: Look) => { const dx = x - p.x, dy = y - ey, dz = z - p.z, d = Math.hypot(dx, dy, dz); if (d - r > reach) return; const t = clamp(dx * fx + dy * fy + dz * fz, .01, reach + r), off = Math.hypot(dx - fx * t, dy - fy * t, dz - fz * t) - r; const lim = .12 + d * .16; if (off > lim) return; const s = Math.max(0, off) + d * .12; if (s < bs) { bs = s; best = l; } };
    near(this.w, p.x, p.z, 6, n => {
      if (!this.alive(n)) return; const k = PICK[n.t];
      if (k) test(n.x, n.y + (n.t === 'berry' ? .7 : n.t === 'tall' ? .5 : n.t === 'cactus' ? 1.2 * n.s : .1), n.z, 3, n.t === 'berry' || n.t === 'cactus' ? .5 : n.t === 'tall' ? .45 : .22, { kind: 'node', node: n, verb: k.verb });
      else if (isRock(n.t)) test(n.x, n.y + n.s * .4, n.z, 2.6, n.s * .95, { kind: 'node', node: n, verb: tool?.rock ? n.t === 'iron' ? '鉄鉱石を掘る' : n.t === 'coal' ? '石炭を掘る' : '岩を砕く' : 'つるはしが必要', tool: true });
      else { const y = clamp(ey + fy * 2, n.y, n.y + 4); test(n.x, y, n.z, 2.6, n.rad + .1, { kind: 'node', node: n, verb: tool?.tree ? '木を切る' : '斧が必要', tool: true }); }
    });
    for (const s of this.structs) {
      if (Math.abs(s.x - p.x) > 6 || Math.abs(s.z - p.z) > 6) continue;
      if (s.k === 'fire') test(s.x, s.y + .25, s.z, 3.2, .45, { kind: 'struct', s, verb: '焚き火を使う' }); else if (s.k === 'forge') test(s.x, s.y + .6, s.z, 3.3, .7, { kind: 'struct', s, verb: '炉を使う' });
      else if (s.k === 'field') { const c = s.c, C = c && CROPS[c.i], sd = this.seeds(p), verb = !c ? sd ? `${CROPS[sd]!.name}を植える` : '' : c.g >= 1 ? `${C!.name}を収穫する` : p.held === 'can' && !((s.wet ?? 0) > 30) ? '水をやる' : `${C!.name}　${Math.floor(c.g * 100)}%${(s.wet ?? 0) > 0 ? '' : '　かわいている'}`; if (verb) test(s.x, s.y + .1, s.z, 2.9, .35, { kind: 'struct', s, verb }); }
      else if (s.k === 'gate') test(s.x, s.y + .7, s.z, 3, .5, { kind: 'struct', s, verb: s.open ? '戸を閉める' : '戸を開ける' });
      else if (s.k === 'door') test(s.x, s.y + 1.1, s.z, 3, .6, { kind: 'struct', s, verb: s.open ? '扉を閉める' : '扉を開ける' });
      else if (s.k === 'bed') test(s.x, s.y + .2, s.z, 3, .7, { kind: 'struct', s, verb: '寝床を使う' });
    }
    for (const q of this.players.values()) if (q !== p && q.down > 0 && !q.off) test(q.x, q.y + .4, q.z, 3, .7, { kind: 'mate', q, verb: `${q.name ?? '仲間'}を助け起こす` });
    for (const d of this.drops) test(d.x, d.y + .25, d.z, 3.2, .4, { kind: 'drop', d, verb: '荷物を取り戻す' });
    const e = this.elder; if (e.here) test(e.x, height(this.w, e.x, e.z) + .9, e.z, 4, .75, { kind: 'elder', verb: '老人と話す' });
    if (this.stage >= 4 && !this.flags.chest) { const c = this.chest; test(c.x, height(this.w, c.x, c.z) + .4, c.z, 3.2, .5, { kind: 'chest', verb: '箱を調べる' }); }
    if (this.stage === 6 || this.stage === 7) { const l = this.w.light, dx = l.x - p.x, dz = l.z - p.z, d = Math.hypot(dx, dz); if (d < 7.5 && (dx * fx + dz * fz) / d > .5 && bs > .6) best = { kind: 'light', verb: this.stage === 6 ? '灯台を直す' : this.night ? '灯台に火を入れる' : '火を入れるのは夜' }; }
    return best;
  }
  // ---- 建てる場所
  snap(k: Build, p: Player, turn = 0): { x: number; y: number; z: number; rot: number; ok: boolean; why: string; key: string } {
    const dist = clamp(1.62 / Math.max(.2, -Math.tan(Math.min(p.pitch, -.2))), 1.6, 4.6), ax = p.x - Math.sin(p.yaw) * dist, az = p.z - Math.cos(p.yaw) * dist;
    const q = { x: ax, y: height(this.w, ax, az), z: az, rot: p.yaw + turn * Math.PI / 2, ok: true, why: '', key: '' };
    const bad = (why: string) => { q.ok = false; q.why = why; return q; }, floors = this.structs.filter(s => s.k === 'floor' && Math.hypot(s.x - ax, s.z - az) < 6.5);
    for (let n = 0; n < BOSSES.length; n++) { const l = this.w.lairs[n]; if (!this.flags['m_' + n] && Math.hypot(l.x - ax, l.z - az) < 34) return bad('主のすみかには建てられない'); } const mk = () => `${k === 'door' ? 'wall' : k}:${Math.round(q.x * 2)}:${Math.round(q.z * 2)}`;
    if (k === 'floor') {
      let bd = 2.3; for (const f of floors) for (let e = 0; e < 4; e++) { const [a, b] = rotv(0, CELL, f.rot + e * Math.PI / 2), d = Math.hypot(f.x + a - ax, f.z + b - az); if (d < bd && !this.structs.some(s => s.k === 'floor' && Math.hypot(s.x - f.x - a, s.z - f.z - b) < 1)) { bd = d; q.x = f.x + a; q.z = f.z + b; q.y = f.y; q.rot = f.rot; } }
      const ys: number[] = []; for (const a of [-1.5, 0, 1.5]) for (const b of [-1.5, 0, 1.5]) { const [x, z] = rotv(a, b, q.rot); ys.push(height(this.w, q.x + x, q.z + z)); }
      const hi = Math.max(...ys), lo = Math.min(...ys); q.key = mk();
      if (bd === 2.3) { q.y = hi + .12; if (floors.some(f => Math.hypot(f.x - q.x, f.z - q.z) < 3.4)) return bad('土台が重なっている'); }
      if (hi > q.y + .15) return bad('地面が高すぎる'); if (q.y - lo > 2.2) return bad('地面の傾きが急すぎる'); if (lo < .15) return bad('水に近すぎる');
      for (const s of [this.w.hut, this.w.light, this.w.wreck]) if (Math.hypot(s.x - q.x, s.z - q.z) < s.r) return bad('ここには建てられない');
      let tree = false; near(this.w, q.x, q.z, 3.2, n => { if (isSolid(n.t) && this.alive(n)) { const [a, b] = rotv(n.x - q.x, n.z - q.z, -q.rot); if (Math.abs(a) < 1.5 + n.rad && Math.abs(b) < 1.5 + n.rad) tree = true; } });
      if (tree) return bad('木や岩がじゃまをしている');
    } else if (k === 'wall' || k === 'door') {
      let bd = 2.4, f0: Struct | null = null; for (const f of floors) for (let e = 0; e < 4; e++) { const [a, b] = rotv(0, 1.5, f.rot + e * Math.PI / 2), d = Math.hypot(f.x + a - ax, f.z + b - az); if (d < bd) { bd = d; f0 = f; q.x = f.x + a; q.z = f.z + b; q.y = f.y; q.rot = f.rot + e * Math.PI / 2; } }
      if (!f0) return bad('土台の縁に近づく'); q.key = mk(); if (this.structs.some(s => (s.k === 'wall' || s.k === 'door') && Math.hypot(s.x - q.x, s.z - q.z) < .5)) return bad('もう壁がある');
    } else if (k === 'fence' || k === 'gate' || k === 'swall') {
      const bar = this.structs.filter(s => (s.k === 'fence' || s.k === 'gate' || s.k === 'swall') && Math.hypot(s.x - ax, s.z - az) < 4.5); let bd = 1.5; for (const s of bar) for (const e of [-1, 1]) { const [a, b] = rotv(e, 0, s.rot), ex = s.x + a, ez = s.z + b, d = Math.hypot(ex - ax, ez - az); if (d < bd + 1 && Math.hypot(ax - s.x, az - s.z) > .8) { const w = Math.atan2(-(az - ez), ax - ex), st = Math.PI / 4, r = s.rot + Math.round((w - s.rot) / st) * st, [cx, cz] = rotv(1, 0, r); if (d < bd + 1 && !bar.some(o => Math.hypot(o.x - ex - cx, o.z - ez - cz) < .7)) { bd = Math.max(0, d - 1); q.x = ex + cx; q.z = ez + cz; q.rot = r; } } }
      q.y = this.floorAt(q.x, q.z)?.y ?? height(this.w, q.x, q.z); q.key = mk(); if (q.y < -.5) return bad('水が深すぎる'); if (bar.some(o => Math.hypot(o.x - q.x, o.z - q.z) < .7)) return bad('もう囲いがある'); for (const s of [this.w.hut, this.w.light]) if (Math.hypot(s.x - q.x, s.z - q.z) < s.r * .6) return bad('ここには建てられない');
    } else if (k === 'roof') {
      let bd = 3, f0: Struct | null = null; for (const f of floors) { const d = Math.hypot(f.x - ax, f.z - az); if (d < bd) { bd = d; f0 = f; } }
      if (!f0) return bad('土台に近づく'); q.x = f0.x; q.z = f0.z; q.y = f0.y; q.rot = f0.rot + turn * Math.PI / 2; q.key = mk();
      if (this.structs.some(s => s.k === 'roof' && Math.hypot(s.x - q.x, s.z - q.z) < .5)) return bad('もう屋根がある');
      if (!this.structs.some(s => (s.k === 'wall' || s.k === 'door') && Math.hypot(s.x - q.x, s.z - q.z) < 1.8)) return bad('先に壁が必要');
    } else {
      const f = this.floorAt(q.x, q.z); if (f) { q.y = f.y; if (k === 'bed') q.rot = f.rot + Math.round((p.yaw - f.rot) / (Math.PI / 2) + turn) * Math.PI / 2; } else if (slope(this.w, q.x, q.z) > .75) return bad('傾きが急すぎる');
      if (q.y < .1) return bad('水に近すぎる'); q.key = mk(); if (this.structs.some(s => (s.k === 'fire' || s.k === 'bed' || s.k === 'lamp' || s.k === 'slamp' || s.k === 'forge' || s.k === 'field') && Math.hypot(s.x - q.x, s.z - q.z) < (k === 'lamp' || k === 'slamp' ? .8 : 1.2))) return bad('近すぎる');
    }
    if (!this.has(p, BUILD[k].need)) return bad('材料が足りない'); return q;
  }
  // ---- 命令
  cmd(pid: string, c: any): any {
    const p = this.players.get(pid); if (!p) return; if (p.dead && c.t !== 'respawn') return; if (p.down > 0 && c.t !== 'giveup' && c.t !== 'move') return;
    switch (c.t) {
      case 'move': Object.assign(p, { x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, run: c.run && !p.tired }); if (p.remote && Number.isFinite(c.stam)) { p.stam = clamp(c.stam, 0, 100); p.tired = !!c.tired; } if (p.sleep && c.act) p.sleep = false; return;
      case 'hold': { const n = c.i ? p.v.eq.findIndex(s => s?.i === c.i) : c.n ?? -1; p.sel = p.v.eq[n] ? n : -1; this.recount(p); return; }
      case 'mv': { const m = I.move(p.v, c.from, c.to); if (m.why) { this.emit({ t: 'no', p: pid, why: m.why }); return false; } p.v = m.v; this.recount(p); return true; }
      case 'sort': { if (!I.sort(p.v)) this.emit({ t: 'no', p: pid, why: 'これ以上は詰められない' }); this.recount(p); return; }
      case 'split': { const s = p.v.bag.find(s => s.u === c.u); if (!s || s.n < 2) return; const h = Math.floor(s.n / 2), q = I.spot(p.v, s.i, s.r); if (!q) { this.emit({ t: 'no', p: pid, why: '分けて置く空きがない' }); return; } s.n -= h; p.v.bag.push({ u: this.uid(), i: s.i, n: h, x: q[0], y: q[1], r: q[2] }); return; }
      case 'drop': { const s = I.at(p.v, c.from); if (!s) return; if (s.i === 'compass') { this.emit({ t: 'no', p: pid, why: '大切な物なので捨てられない' }); return; } if (c.from.k === 'pack') { const m = I.move(p.v, c.from, { k: 'bag' }); if (m.why) { this.emit({ t: 'no', p: pid, why: m.why }); return; } p.v = m.v; } const t = { ...s }; s.n = 0; for (const q of p.v.bag) if (q.u === t.u) q.n = 0; I.sweep(p.v); this.recount(p); this.spill(p.x, p.z, [t]); this.emit({ t: 'put' }); return; }
      case 'meal': { const s = p.v.meal; if (!s) { this.emit({ t: 'no', p: pid, why: '食事枠が空いている' }); return; } if (p.food > 96) { this.emit({ t: 'no', p: pid, why: '腹はいっぱいだ' }); return; } this.eat(p, s); return; }
      case 'giveup': if (p.down > 0) this.die(p); return;
      case 'swing': return this.swing(p);
      case 'calm': if (!p.remote) { this.flags.calm = !!c.on; if (c.on) this.beasts = []; } return;
      case 'shoot': return this.shoot(p, +c.pow);
      case 'use': return this.use(p);
      case 'eat': { const s = c.from ? I.at(p.v, c.from) : [...p.v.bag, p.v.meal, ...p.v.eq].find(s => s?.i === c.i); if (s && (ITEMS[s.i].food || ITEMS[s.i].hp)) this.eat(p, s); return; }
      case 'craft': { const r = CRAFT.find(r => r.out === c.i); if (!r || r.stage > this.stage || !this.has(p, r.need)) return; this.take(p, r.need); this.give(p, r.out, r.n ?? 1); this.flags['c_' + r.out] = true; if (ITEMS[r.out].tool && !p.held) this.cmd(pid, { t: 'hold', i: r.out }); if (c.i === 'axe') this.flags.axe = true; this.emit({ t: 'craft', p: pid, i: c.i }); return; }
      case 'build': { const k = c.k as Build; if (!BUILD[k] || BUILD[k].stage > this.stage) return; const q = this.snap(k, p, c.turn); if (!q.ok) { this.emit({ t: 'no', p: pid, why: q.why }); return; }
        this.take(p, BUILD[k].need); const s: Struct = { id: this.nid++, k, x: q.x, y: q.y, z: q.z, rot: q.rot, hp: BUILD[k].hp, key: q.key }; if (k === 'fire') { s.h = H.newHearth(120); this.flags.fire = true; } if (k === 'forge') s.h = H.newForge(); if (k === 'bed') p.bed = s.id; this.flags['b_' + k] = true; this.structs.push(s); this.emit({ t: 'built', k, x: s.x, y: s.y, z: s.z }); return s; }
      case 'fix': { const s = this.aimStruct(p); if (!s) return; const m = BUILD[s.k].hp; if (s.hp >= m) { this.emit({ t: 'no', p: pid, why: '傷んでいない' }); return; } if (!p.inv.wood) { this.emit({ t: 'no', p: pid, why: '直すには木材が1つ必要' }); return; } this.take(p, { wood: 1 }); s.hp = Math.min(m, s.hp + 45); this.emit({ t: 'repair', x: s.x, y: s.y + 1, z: s.z }); return; }
      case 'light': { const s = this.structs.find(s => s.id === c.id); if (!s?.h) return; if (s.h.on) { s.h.on = false; return; } if (s.h.fuel <= 0 && !H.burn(s.h)) { this.emit({ t: 'no', p: pid, why: '下の枠に薪を入れる' }); return; } s.h.on = true; this.emit({ t: 'fuel', x: s.x, y: s.y, z: s.z }); return; }
      case 'hput': return this.hput(p, c.id, c.from, c.to, c.one);
      case 'hget': return this.hget(p, c.id, c.at, c.n, c.one, c.to);
      case 'sleep': return this.trySleep(p, c.id);
      case 'scrap': { const s = this.aimStruct(p); if (!s) return; const b = BUILD[s.k].need; for (const k of Object.keys(b) as Item[]) { const n = Math.floor(b[k]! / 2); if (n) this.give(p, k, n); } this.breakStruct(s); return; }
      case 'respawn': return this.respawn(p);
    }
  }
  /** 持ち物から焚き火へ。to を省くと、合う枠へ入れる */
  hput(p: Player, id: number, from: I.Place, to?: { at: 'in' | 'fuel' | 'ck'; n: number }, one = false): boolean {
    const st = this.structs.find(s => s.id === id), h = st?.h, s = I.at(p.v, from), no = (why: string) => { this.emit({ t: 'no', p: p.id, why }); return false; }; if (!h || !s) return false; const a = to?.at ?? (s.i === 'pan' || s.i === 'pot' ? 'ck' : FUEL[s.i] ? 'fuel' : 'in');
    if (a === 'ck') { if (h.fg) return no('炉の上には置けない'); if (s.i !== 'pan' && s.i !== 'pot') return no('上に置けるのは、フライパンか鍋'); const old = h.ck, nk = s.i; s.n = 0; I.sweep(p.v); this.recount(p); const rest = H.setCooker(h, nk); if (old) this.give(p, old, 1, undefined, true); for (const r of rest) this.give(p, r.i, r.n, undefined, true); this.emit({ t: 'cook', x: st!.x, y: st!.y, z: st!.z }); return true; }
    if (a === 'fuel' && !FUEL[s.i]) return no('下の枠に入るのは、燃える物だけ'); if (a === 'in' && !DISH.some(d => d.at.includes(H.kind(h)) && s.i in d.need)) return no(H.rawFor(s.i) ? `${COOKER[H.kind(h)].name}では使えない` : '料理できない物は入れられない');
    const n = one ? 1 : s.n, l = H.put(a === 'fuel' ? h.fs : h.is, s.i, n, to?.n ?? -1); if (l === n) return no('枠がいっぱいだ'); s.n -= n - l; I.sweep(p.v); this.recount(p); this.emit({ t: 'pick' }); return true;
  }
  /** 焚き火から持ち物へ */
  hget(p: Player, id: number, a: 'in' | 'fuel' | 'out' | 'ck', n: number, one = false, to?: I.Place): boolean {
    const st = this.structs.find(s => s.id === id), h = st?.h, no = () => { this.emit({ t: 'no', p: p.id, why: '持ち物に空きがない' }); return false; }; if (!h) return false;
    const take = (i: Item, q: number) => { if (to?.k === 'bag' && to.x !== undefined && I.hits(p.v, i, to.x, to.y!, to.r ?? 0)?.length === 0) { p.v.bag.push({ u: this.uid(), i, n: q, x: to.x, y: to.y!, r: I.canTurn(i) ? to.r ?? 0 : 0 }); this.recount(p); return 0; } const l = I.add(p.v, i, q, this.uid); this.recount(p); return l; };
    if (a === 'ck') { if (!h.ck) return false; if (!I.room(p.v, h.ck)) return no(); take(h.ck, 1); for (const r of H.setCooker(h, null)) this.give(p, r.i, r.n, undefined, true); this.emit({ t: 'pick' }); return true; }
    if (a === 'out') { const i = h.os[n]; if (!i) return false; if (take(i, 1)) return no(); h.os[n] = null; this.emit({ t: 'pick' }); return true; }
    const ar = a === 'fuel' ? h.fs : h.is, c = ar[n]; if (!c) return false; const q = one ? 1 : c.n, l = take(c.i, q); if (l === q) return no(); c.n -= q - l; if (c.n <= 0) ar[n] = null; this.emit({ t: 'pick' }); return true;
  }
  eat(p: Player, s: I.Stack) { p.warm = clamp(p.warm + (ITEMS[s.i].warm ?? 0), 0, 100); p.heat = clamp(p.heat - (ITEMS[s.i].cool ?? 0), 0, 100); const d = ITEMS[s.i]; s.n--; I.sweep(p.v); this.recount(p); p.food = clamp(p.food + (d.food ?? 0), 0, 100); p.hp = clamp(p.hp + (d.hp ?? 0), 1, 100); this.flags['ate_' + s.i] = true; this.emit({ t: 'eat', p: p.id, i: s.i }); }
  aimStruct(p: Player) { let b: Struct | null = null, bd = 1.7; const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); for (const s of this.structs) { const d = clamp(Math.hypot(s.x - p.x, s.z - p.z), .5, 3.2), lift = s.k === 'roof' ? 3 : s.k === 'wall' || s.k === 'door' ? 1.2 : .1, o = Math.hypot(p.x + fx * d - s.x, p.z + fz * d - s.z) + Math.abs(p.y + 1.62 + Math.tan(p.pitch) * d - s.y - lift) * .6; if (o < bd) { bd = o; b = s; } } return b; }
  breakStruct(s: Struct) {
    this.structs = this.structs.filter(q => q !== s); this.emit({ t: 'broke', k: s.k, x: s.x, y: s.y, z: s.z }); if (s.h) { const c = H.contents(s.h); if (c.length) this.spill(s.x, s.z, c.map(q => ({ u: this.uid(), i: q.i, n: q.n, x: 0, y: 0, r: 0 }))); }
    if (s.k === 'floor') for (const q of [...this.structs]) if (q.k === 'roof' && Math.hypot(q.x - s.x, q.z - s.z) < .5 || (q.k === 'wall' || q.k === 'door') && Math.hypot(q.x - s.x, q.z - s.z) < 1.8 && !this.structs.some(f => f.k === 'floor' && Math.hypot(q.x - f.x, q.z - f.z) < 1.8) || (q.k === 'bed' || q.k === 'fire' || q.k === 'forge') && Math.abs(q.y - s.y) < .05 && Math.hypot(q.x - s.x, q.z - s.z) < 2.1) this.breakStruct(q);
    if (s.k === 'wall' || s.k === 'door') for (const q of [...this.structs]) if (q.k === 'roof' && Math.hypot(q.x - s.x, q.z - s.z) < 1.8 && !this.structs.some(f => (f.k === 'wall' || f.k === 'door') && Math.hypot(q.x - f.x, q.z - f.z) < 1.8)) this.breakStruct(q);
  }
  /** スタミナを使う。使い切ると息切れし、40まで戻るまで走れない */
  spend(p: Player, n: number) { p.stam = Math.max(0, p.stam - n); p.rest = .9; if (p.stam <= 0 && !p.tired) { p.tired = true; p.run = false; this.emit({ t: 'tired', p: p.id }); } }
  breathe(p: Player, dt: number) { if (p.run) this.spend(p, 10 * dt); else if ((p.rest -= dt) <= 0) { p.rest = 0; p.stam = Math.min(100, p.stam + dt * (p.tired ? 10 : 14) * (p.food > 0 ? 1 : .5)); } if (p.tired && p.stam >= 40) p.tired = false; }
  swing(p: Player) {
    if (p.cd > 0) return; if (p.held === 'bandage') { p.cd = 1.2; this.eat(p, p.v.eq[p.sel]!); return; } const tl = p.held ? ITEMS[p.held].tool : undefined, reach = tl?.reach ?? 2.3; p.cd = tl?.cd ?? .55; if (p.tired) p.cd *= 1.7; if (!p.remote) this.spend(p, 5); this.emit({ t: 'swing', p: p.id });
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); let hit: Beast | null = null, bd = 1e9;
    for (const b of this.beasts) { if (b.st === 'dead') continue; const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz); if (d < reach + .7 && (dx * fx + dz * fz) / (d + .01) > .72 && d < bd) { bd = d; hit = b; } }
    if (p.held === 'rod') return this.cast(p); if (p.held === 'can') return this.pour(p);
    let an: Animal | null = null; for (const b of this.animals) { if (b.st === 'dead') continue; const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz); if (d < reach + .5 && (dx * fx + dz * fz) / (d + .01) > .72 && d < bd) { bd = d; an = b; } }
    let bs: Boss | null = null; for (const b of this.bosses) { const R = BOSSES[b.n].r, dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz); if (b.st !== 'dead' && d - R < reach && (d < R + .6 || (dx * fx + dz * fz) / (d + .01) > .55) && d - R < bd) { bd = d - R; bs = b; } } if (bs) { hurtBoss(this, bs, tl?.dmg ?? 4); if (p.held && p.held !== 'torch' && p.held !== 'hammer') this.wear(p, p.held, 1); return; }
    if (an) { this.hurtAnimal(an, tl?.dmg ?? 4, p); if (p.held && p.held !== 'torch' && p.held !== 'hammer') this.wear(p, p.held, 1); return; }
    if (hit) { this.hurtBeast(hit, (tl?.dmg ?? 4), p); if (p.held && p.held !== 'torch' && p.held !== 'hammer') this.wear(p, p.held, 1); return; }
    if (p.held === 'hammer') { const s = this.aimStruct(p); if (s) { const m = BUILD[s.k].hp; if (s.hp < m && p.inv.wood) { this.take(p, { wood: 1 }); s.hp = Math.min(m, s.hp + 45); this.emit({ t: 'repair', x: s.x, y: s.y + 1, z: s.z }); } } return; }
    if (p.held === 'hoe') return this.till(p);
    const l = this.look(p); if (l?.kind !== 'node' || !l.tool) return; const n = l.node, tree = isTree(n.t), pw = (tree ? tl?.tree : tl?.rock) ?? 1;
    if (tree ? !tl?.tree : !tl?.rock) { this.emit({ t: 'thud', id: n.id, p: p.id }); return; }
    let hp = this.nhp(n) - pw; this.wear(p, p.held!, 1); this.emit({ t: tree ? 'chop' : 'mine', id: n.id });
    if (tree) { if (hp % 2 === 0 || pw > 1) this.give(p, 'wood', 1); if (hp <= 0) { this.give(p, 'wood', 2); this.give(p, 'stick', 2); if (n.t === 'pine' && this.r() < .6) this.give(p, 'resin', 1); } }
    else { this.give(p, 'stone', this.r() < .4 ? 2 : 1); if (n.t !== 'boulder' && (pw > 1 || this.r() < .6)) this.give(p, n.t === 'iron' ? 'iore' : 'coal', 1); if (hp <= 0 && n.t !== 'boulder') this.give(p, n.t === 'iron' ? 'iore' : 'coal', 2); }
    if (hp <= 0) { this.ns.set(n.id, { hp: 0, back: this.clock + CYCLE * 4 }); this.emit({ t: tree ? 'fell' : 'crumble', id: n.id, dx: n.x - p.x, dz: n.z - p.z }); } else this.ns.set(n.id, { hp, back: INF });
  }
  use(p: Player): any {
    const l = this.look(p); if (!l) return;
    if (l.kind === 'node') { const k = PICK[l.node.t]; if (!k) return; const b = k.get(this.r), i0 = Object.keys(b)[0] as Item, rm = I.room(p.v, i0); if (!rm) { this.emit({ t: 'no', p: p.id, why: '持ち物がいっぱいだ' }); return; } this.give(p, i0, Math.min(rm, b[i0]!)); this.ns.set(l.node.id, { hp: 0, back: this.clock + k.back }); if (l.node.t === 'tall' && this.r() < .34) this.give(p, 'seedw', 1); this.emit({ t: 'pick', p: p.id, id: l.node.id, nt: l.node.t }); return; }
    if (l.kind === 'mate') { l.q.down = 0; l.q.hp = 30; l.q.hurtT = 3; this.emit({ t: 'revived', p: l.q.id, by: p.name ?? '仲間' }); this.emit({ t: 'helped', p: p.id, who: l.q.name ?? '仲間' }); return; }
    if (l.kind === 'drop') { const rest: I.Stack[] = [], ord = [...l.d.items].sort((a, b) => (b.i === 'pack' ? 1 : 0) - (a.i === 'pack' ? 1 : 0) || ITEMS[b.i].size[0] * ITEMS[b.i].size[1] - ITEMS[a.i].size[0] * ITEMS[a.i].size[1]); for (const s of ord) { const left = I.add(p.v, s.i, s.n, this.uid, s.d); if (left < s.n) this.emit({ t: 'get', p: p.id, i: s.i, n: s.n - left }); if (left) rest.push({ ...s, n: left }); } this.recount(p); l.d.items = rest; if (rest.length) this.emit({ t: 'no', p: p.id, why: '持ちきれない分が残っている' }); else this.drops = this.drops.filter(d => d !== l.d); return; }
    if (l.kind === 'struct' && l.s.k === 'field') return this.tend(p, l.s);
    if (l.kind === 'struct') { if (l.s.k === 'door' || l.s.k === 'gate') { l.s.open = !l.s.open; this.emit({ t: 'door', x: l.s.x, y: l.s.y, z: l.s.z }); return; } return { open: l.s.k === 'forge' ? 'fire' : l.s.k, id: l.s.id }; }
    if (l.kind === 'elder') return { open: 'talk', node: entry(this) };
    if (l.kind === 'chest') { if (!I.room(p.v, 'compass')) { this.emit({ t: 'no', p: p.id, why: '持ち物がいっぱいだ。1マス空ける' }); return; } this.flags.chest = true; this.give(p, 'compass', 1); this.give(p, 'resin', 3); this.give(p, 'bandage', 2); this.give(p, 'fiber', 6); this.setStage(5); return; }
    if (l.kind === 'light') {
      if (this.stage === 6) { let any = false; for (const k of Object.keys(REPAIR_NEED) as Item[]) { const n = Math.min(p.inv[k] ?? 0, REPAIR_NEED[k]! - (this.repair[k] ?? 0)); if (n > 0) { any = true; this.take(p, { [k]: n }); this.repair[k] = (this.repair[k] ?? 0) + n; } }
        this.emit({ t: 'lightfix', any }); if ((Object.keys(REPAIR_NEED) as Item[]).every(k => (this.repair[k] ?? 0) >= REPAIR_NEED[k]!)) this.setStage(7); }
      else if (this.night) { this.setStage(8); this.emit({ t: 'lit' }); this.spawnT = 4; if (this.tod > CYCLE - 150) this.clock -= this.tod - (CYCLE - 150); }
    }
  }
  talk(p: Player, node: string, opt: number): string { const o = TALK[node](this).opts[opt]; o?.run?.(this, p); return o?.go ?? 'end'; }
  trySleep(p: Player, id: number) {
    p.bed = id; const no = (why: string) => this.emit({ t: 'no', p: p.id, why });
    this.emit({ t: 'bedset', p: p.id }); if (!this.night) return; if (this.stage === 8) return no('灯台の火を守らなければ'); if (this.shelter(p.x, p.z) < 2) return no('眠るには、四方の壁と屋根が必要');
    if (this.fireDist(p.x, p.z) > 9) return no('寒くて眠れない。近くに焚き火が必要'); if (this.beasts.some(b => b.st !== 'dead' && Math.hypot(b.x - p.x, b.z - p.z) < 16)) return no('近くに獣がいる'); p.sleep = true; this.emit({ t: 'sleep', p: p.id });
  }
  respawn(p: Player) {
    const b = this.structs.find(s => s.id === p.bed), s = this.w.start; const x = b ? b.x : s.x, z = b ? b.z : s.z; Object.assign(p, { x, z, y: b ? b.y : s.y, hp: 60, food: Math.max(35, p.food), warm: 70, heat: 0, stam: 100, tired: false, rest: 0, down: 0, dead: false, sleep: false });
    for (const q of this.beasts) if (Math.hypot(q.x - x, q.z - z) < 60) { q.st = 'flee'; q.t = 12; } this.spawnT = 45; this.emit({ t: 'spawned', p: p.id, x: p.x, y: p.y, z: p.z });
  }
  hurt(p: Player, n: number, why: string, from?: { x: number; z: number }) {
    if (p.dead || p.down > 0) return; if (from) { const a = I.armor(p.v).def; n = n * 18 / (18 + a); } p.hp -= n; p.hurtT = 5; p.sleep = false; this.emit({ t: 'hurt', p: p.id, n, why, from }); if (p.hp > 0) return; p.hp = 0; p.why = why;
    if (this.live.some(q => q !== p)) { p.down = 60; p.held = null; p.sel = -1; this.emit({ t: 'down', p: p.id, why }); return; } // 仲間がいれば、助けを待てる
    this.die(p); for (const q of this.players.values()) if (q.down > 0) this.die(q);
  }
  die(p: Player) {
    p.hp = 0; p.down = 0; p.dead = true; const all = [p.v.pack, ...p.v.eq, ...p.v.arm, p.v.meal, ...p.v.bag].filter(s => s && s.i !== 'compass') as I.Stack[], keep = p.v.bag.find(s => s.i === 'compass'); p.v = I.emptyInv(); if (keep) I.add(p.v, 'compass', 1, this.uid); p.sel = -1; this.recount(p);
    if (all.length) this.drops.push({ id: this.nid++, x: p.x, y: height(this.w, p.x, p.z), z: p.z, items: all });
    if (this.stage === 8 && !this.live.length) { this.stage = 7; this.emit({ t: 'goal', n: 7 }); this.emit({ t: 'out' }); } this.emit({ t: 'dead', p: p.id, why: p.why ?? '力尽きた' });
  }
  hurtBeast(b: Beast, n: number, p?: Player) {
    b.hp -= n; this.emit({ t: 'beasthit', id: b.id, x: b.x, z: b.z });
    if (b.hp <= 0) { b.st = 'dead'; b.t = 60; this.emit({ t: 'beastdie', id: b.id, x: b.x, z: b.z }); if (p) { this.give(p, 'hide', b.big ? 2 : 1 + (this.r() < .4 ? 1 : 0)); this.give(p, 'fang', b.big ? 2 : 1); } }
    else if (b.hp < 16 || this.r() < .45) { b.st = 'flee'; b.t = 2.5 + this.r() * 3; } else { b.st = 'stalk'; b.t = .6; }
  }
  // ---- 時間を進める（dt は 0.1 秒以下）
  step(dt: number) {
    const was = this.night, asleep = this.live; const skip = asleep.length > 0 && asleep.every(p => p.sleep);
    const k = skip ? 25 : 1; this.clock += dt * k;
    if (!was && this.night) { this.emit({ t: 'dusk' }); this.spawnT = 35; this.boldT = 60; }
    if (was && !this.night) { this.nights++; for (const p of this.players.values()) { if (p.sleep) { p.sleep = false; this.flags.slept = true; p.hp = Math.min(100, p.hp + 25); p.food = Math.max(5, p.food - 14); } } this.emit({ t: 'dawn', n: this.nights }); if (this.stage === 2) this.setStage(3); if (this.stage === 8) this.setStage(9); for (const b of this.beasts) if (b.st !== 'dead' && !b.pet) { b.st = 'flee'; b.t = 99; } }
    for (const s of this.structs) if (s.h) { const e = H.tick(s.h, dt * (skip ? 5 : 1)); if (e === 'out') this.emit({ t: 'fireout', x: s.x, y: s.y, z: s.z }); if (e === 'done' && s.h.fg) this.flags.smelt = true; if (e === 'done') this.emit({ t: 'cooked', id: s.id, x: s.x, y: s.y, z: s.z }); }
    for (const s of this.structs) if (s.k === 'field') { const g = dt * k; if (s.c && s.c.g < 1) s.c.g = Math.min(1, s.c.g + g / CROPS[s.c.i]!.t * ((s.wet ?? 0) > 0 ? 2 : 1)); if (s.wet) s.wet = Math.max(0, s.wet - g); }
    for (const p of this.live) this.stepPlayer(p, dt, skip); for (const p of this.players.values()) if (p.down > 0 && !p.off && (p.down -= dt) <= 0) this.die(p);
    if (!skip) { this.stepBeasts(dt); this.stepAnimals(dt); this.stepShots(dt); stepBosses(this, dt); }
  }
  /** 小さかった島のセーブを、大きな島へ移す。建物は材料に戻し、荷物といっしょに浜へ置く */
  moveIn() {
    const bag: I.Stack[] = [], add = (i: Item, n: number, d?: number) => { const q = d === undefined ? bag.find(b => b.i === i) : undefined; if (q) q.n += n; else if (n > 0) bag.push({ u: this.uid(), i, n, x: 0, y: 0, r: 0, d }); };
    for (const s of this.structs) { const b = BUILD[s.k].need; for (const k of Object.keys(b) as Item[]) add(k, b[k]!); if (s.h) for (const c of H.contents(s.h)) add(c.i, c.n); } for (const d of this.drops) for (const q of d.items) add(q.i, q.n, q.d); this.structs = []; this.drops = []; this.ns.clear(); this.beasts = [];
    const s = this.w.start; let k = 0; for (const p of this.players.values()) { const a = k++ * 1.3; p.x = s.x + (a ? Math.cos(a) * 1.6 : 0); p.z = s.z + (a ? Math.sin(a) * 1.6 : 0); p.y = height(this.w, p.x, p.z); p.bed = null; p.dead = false; p.down = 0; p.hp = Math.max(40, p.hp); } if (bag.length) this.drops.push({ id: this.uid(), x: s.x + 1.2, z: s.z + .6, y: height(this.w, s.x + 1.2, s.z + .6), items: bag }); if (this.stage === 8) this.stage = 7; this.flags.moved = true;
  }
  // ---- 畑
  till(p: Player) {
    const a = this.aim(p, 3.4), no = (why: string) => this.emit({ t: 'no', p: p.id, why }); if (!a) return; if (a.water) return no('水の上は耕せない'); const x = Math.round(a.x / 1.25) * 1.25, z = Math.round(a.z / 1.25) * 1.25, y = height(this.w, x, z); if (this.structs.some(s => s.k === 'field' && Math.hypot(s.x - x, s.z - z) < .6)) return;
    if (y < (land(this.w, x, z) === 2 ? .45 : 1.1)) return no('砂地は耕せない'); if (slope(this.w, x, z) > .42) return no('傾きが急すぎる'); const lf = LANDS[land(this.w, x, z)].farm; if (lf) return no(lf); if (this.floorAt(x, z) || this.structs.some(s => s.k !== 'field' && s.k !== 'roof' && Math.hypot(s.x - x, s.z - z) < .95)) return no('近くに建物がある'); let bad = false; near(this.w, x, z, 1.7, (n, d) => { if (this.alive(n) && isSolid(n.t) && d < n.rad + .7) bad = true; }); if (bad) return no('木や岩がじゃまをしている');
    this.wear(p, 'hoe', 1); near(this.w, x, z, .8, n => { if (n.t === 'tall' && this.alive(n)) this.ns.set(n.id, { hp: 0, back: this.clock + CYCLE * 6 }); }); this.flags.tilled = true; this.structs.push({ id: this.nid++, k: 'field', x, y, z, rot: 0, hp: 1, key: `field:${x}:${z}`, c: null, wet: 0 }); this.emit({ t: 'till', x, y, z });
  }
  tend(p: Player, s: Struct) {
    if (!s.c) { const i = this.seeds(p); if (!i) return; this.take(p, { [i]: 1 }); s.c = { i, g: 0 }; this.flags.sown = true; this.emit({ t: 'sow', x: s.x, y: s.y, z: s.z }); return; }
    if (s.c.g >= 1) { for (const [i, a, b] of CROPS[s.c.i]!.out) this.give(p, i, a + Math.floor(this.r() * (b - a + 1))); s.c = null; this.flags.reaped = true; this.emit({ t: 'pick', p: p.id }); return; } if (p.held === 'can') this.pour(p, s);
  }
  pour(p: Player, to?: Struct) {
    const t = p.v.eq[p.sel]!, a = this.aim(p, 3.6), no = (why: string) => this.emit({ t: 'no', p: p.id, why }); if (a?.water || p.y < -.25) { t.d = ITEMS.can.tool!.dur; this.recount(p); this.emit({ t: 'fill', p: p.id }); return; } if ((t.d ?? 0) < 1) return no('空だ。水辺でくむ');
    const f = to ?? (a && this.structs.filter(s => s.k === 'field').map(s => [s, Math.hypot(s.x - a.x, s.z - a.z)] as const).filter(q => q[1] < 1.1).sort((q, r) => q[1] - r[1])[0]?.[0]); if (!f) return; t.d! -= 1; this.recount(p); for (const s of this.structs) if (s.k === 'field' && Math.hypot(s.x - f.x, s.z - f.z) < 1.4) s.wet = 420; this.emit({ t: 'pour', x: f.x, y: f.y, z: f.z });
  }
  // ---- 釣り
  cast(p: Player) {
    const f = p.fish; if (f) { p.fish = null; if (f.st !== 'b') { this.emit({ t: 'reel', p: p.id }); return; } this.wear(p, 'rod', 1); const sea = this.w.shore(f.x, f.z) < 45, big = this.r() < (this.tod < 130 || this.tod > 590 ? .34 : .2), i: Item = sea ? big ? 'tai' : 'iwashi' : big ? 'koi' : 'ayu'; this.flags.fished = true; this.give(p, i, 1); this.emit({ t: 'catch', p: p.id, i, x: f.x, z: f.z }); return; }
    const a = this.aim(p, 40); if (!a?.water) { this.emit({ t: 'no', p: p.id, why: '水に向けて振る' }); return; } let d = clamp(Math.hypot(a.x - p.x, a.z - p.z), 2.5, 13); const ux = (a.x - p.x) / Math.hypot(a.x - p.x, a.z - p.z), uz = (a.z - p.z) / Math.hypot(a.x - p.x, a.z - p.z); while (d > 2 && height(this.w, p.x + ux * d, p.z + uz * d) > -.35) d -= .5; const x = p.x + ux * d, z = p.z + uz * d; if (height(this.w, x, z) > -.35) { this.emit({ t: 'no', p: p.id, why: '浅すぎる。もっと深い所へ' }); return; } p.fish = { x, z, px: p.x, pz: p.z, t: 4 + this.r() * 9, st: 'w' }; this.emit({ t: 'cast', p: p.id, x, z });
  }
  stepFish(p: Player, dt: number) { const f = p.fish!; if (p.held !== 'rod' || Math.hypot(p.x - f.px, p.z - f.pz) > 2.5 || p.hurtT > 4.8) { p.fish = null; return; } if ((f.t -= dt) > 0) return; if (f.st === 'w') { f.st = 'b'; f.t = 1.35; this.emit({ t: 'bite', p: p.id, x: f.x, z: f.z }); } else { f.st = 'w'; f.t = 3 + this.r() * 8; this.emit({ t: 'away', p: p.id }); } }
  // ---- 弓
  shoot(p: Player, pow: number) {
    if (p.held !== 'bow' || p.cd > 0 || !(pow > .15)) return; if (!p.inv.arrow) { this.emit({ t: 'no', p: p.id, why: '矢がない' }); return; } pow = Math.min(1, pow); p.cd = .45; this.take(p, { arrow: 1 }); const cp = Math.cos(p.pitch), fx = -Math.sin(p.yaw) * cp, fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * cp, v = 16 + pow * 30; const s: Shot = { id: this.uid(), x: p.x + fx * .5, y: p.y + 1.55 + fy * .5, z: p.z + fz * .5, vx: fx * v, vy: fy * v + .8, vz: fz * v, t: 4, dmg: 10 + pow * 26, p: p.id }; this.shots.push(s); this.wear(p, 'bow', 1); this.emit({ t: 'shot', p: p.id, s: { ...s } });
  }
  stepShots(dt: number) {
    for (const s of this.shots) { const n = 4, h = dt / n; for (let k = 0; k < n && s.t > 0; k++) { s.vy -= 11 * h; s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h; s.t -= h; const g = height(this.w, s.x, s.z), end = (kind: string) => { s.t = 0; if (s.dmg) this.emit({ t: 'shotend', id: s.id, x: s.x, y: s.y, z: s.z, kind }); }, p = this.players.get(s.p);
      const bo = this.bosses.find(b => b.st !== 'dead' && Math.abs(b.alt) < 3 && Math.hypot(b.x - s.x, b.z - s.z) < BOSSES[b.n].r && s.y < g + b.alt + BOSSES[b.n].r * 2.6); if (bo) { if (s.dmg) hurtBoss(this, bo, s.dmg); end('hit'); break; } const b = this.beasts.find(b => b.st !== 'dead' && Math.hypot(b.x - s.x, b.z - s.z) < .75 && s.y < g + 1.35); if (b) { if (s.dmg) this.hurtBeast(b, s.dmg, p); end('hit'); break; } const a = this.animals.find(b => b.st !== 'dead' && Math.hypot(b.x - s.x, b.z - s.z) < (b.k === 'gull' ? .5 : .75) && s.y < g + (b.k === 'deer' ? 1.7 : 1.1)); if (a) { if (s.dmg) this.hurtAnimal(a, s.dmg, p); end('hit'); break; }
      if (s.y < g || s.y < 0) { end(g < 0 ? 'water' : 'ground'); break; } let hit = false; this.collide(s.x, s.z, s.y - .2, .03, () => { hit = true; }); if (hit) { end('wood'); break; } } } this.shots = this.shots.filter(s => s.t > 0);
  }
  // ---- 動物
  hurtAnimal(a: Animal, n: number, p?: Player) { a.hp -= n; this.emit({ t: 'anihit', id: a.id, x: a.x, z: a.z, k: a.k }); if (a.hp > 0) { a.st = a.k === 'boar' ? 'charge' : 'flee'; a.t = a.k === 'boar' ? 12 : 9; return; } a.st = 'dead'; a.t = 30; this.flags.hunted = true; this.emit({ t: 'anidie', id: a.id, x: a.x, z: a.z, k: a.k }); if (p) for (const [i, lo, hi] of ANIMALS[a.k].loot) this.give(p, i, lo + Math.floor(this.r() * (hi - lo + 1))); }
  addAnimal(k: Kind, x: number, z: number) { const a: Animal = { id: this.nid++, k, x, z, yaw: this.r() * 6.28, hp: ANIMALS[k].hp, st: 'graze', t: 2 + this.r() * 5, spd: 0, tx: x, tz: z }; this.animals.push(a); return a; }
  stepAnimals(dt: number) {
    const ps = this.live; this.animals = this.animals.filter(a => a.st === 'dead' ? (a.t -= dt) > 0 : !ps.length || ps.some(p => Math.hypot(p.x - a.x, p.z - a.z) < 170));
    if ((this.aniT -= dt) <= 0 && ps.length) { this.aniT = 2.5; const p = ps[Math.floor(this.r() * ps.length)], n = this.animals.filter(a => Math.hypot(p.x - a.x, p.z - a.z) < 150).length; if (n < 11) for (let i = 0; i < 12; i++) { const g = this.r() * 6.283, d = (this.clock < 60 ? 28 : 60) + this.r() * 70, x = p.x + Math.cos(g) * d, z = p.z + Math.sin(g) * d, y = height(this.w, x, z); if (y < .2 || y > 120 || this.isBase(x, z) || this.w.lairs.some(l => Math.hypot(l.x - x, l.z - z) < 40) || slope(this.w, x, z) > .6 || Math.hypot(x - this.w.hut.x, z - this.w.hut.z) < 18) continue; const f = woods(this.w, x, z), r = this.r(), b = land(this.w, x, z); if (b === 7 || b === LORD || (b === 8 || b === 5) && r < .55) continue; const k: Kind = b === 8 ? 'fox' : b === 5 ? r < .8 ? 'fox' : 'deer' : y < 1.7 && b !== 2 ? 'gull' : f > .45 ? r < .45 ? 'boar' : r < .75 ? 'deer' : 'fox' : r < .75 ? 'deer' : 'fox'; const m = k === 'deer' || k === 'gull' ? 1 + Math.floor(this.r() * 3) : 1; for (let j = 0; j < m; j++) this.addAnimal(k, x + (this.r() - .5) * 7, z + (this.r() - .5) * 7); break; } }
    for (const a of this.animals) if (a.st !== 'dead') this.stepAnimal(a, dt, ps);
  }
  stepAnimal(a: Animal, dt: number, ps: Player[]) {
    const A = ANIMALS[a.k]; let p: Player | null = null, d = 1e9; for (const q of ps) { const e = Math.hypot(q.x - a.x, q.z - a.z); if (e < d) { d = e; p = q; } } a.t -= dt; if (!p) { a.spd = 0; return; } if (a.st !== 'flee' && a.st !== 'charge' && A.fear && d < A.fear * (p.run ? 1.5 : 1) * (this.night ? .7 : 1)) { a.st = 'flee'; a.t = 4 + this.r() * 3; }
    let gx = 0, gz = 0, sp = 0; switch (a.st) {
      case 'graze': if (a.t <= 0) { a.st = 'walk'; a.t = 3 + this.r() * 6; const g = this.r() * 6.283, r = 5 + this.r() * 14; a.tx = a.x + Math.cos(g) * r; a.tz = a.z + Math.sin(g) * r; } break;
      case 'walk': gx = a.tx - a.x; gz = a.tz - a.z; sp = A.walk; if (a.t <= 0 || Math.hypot(gx, gz) < .6) { a.st = 'graze'; a.t = 3 + this.r() * 8; sp = 0; } break;
      case 'flee': gx = a.x - p.x; gz = a.z - p.z; sp = A.run; { const w = Math.sin(this.clock * .9 + a.id) * .6;[gx, gz] = rotv(gx, gz, w); } if (a.t <= 0 && d > A.fear * 2) { a.st = 'graze'; a.t = 2; } break;
      case 'charge': gx = p.x - a.x; gz = p.z - a.z; sp = A.run; if (d < 1.5) { if (!this.blocked(a.x, a.z, p.x, p.z, p.y)) this.hurt(p, 9, 'いのししに突かれた', a); a.st = 'flee'; a.t = 2.2; } else if (a.t <= 0 || d > 40) { a.st = 'flee'; a.t = 3; } break;
    }
    if (!sp) { a.spd = 0; return; } const m = Math.hypot(gx, gz) || 1; gx /= m; gz /= m; const y0 = height(this.w, a.x, a.z); let done = false; for (const t of [0, .7, -.7, 1.5, -1.5, 2.6]) { const [ux, uz] = rotv(gx, gz, t), nx = a.x + ux * sp * dt, nz = a.z + uz * sp * dt; let hit = false; const [cx, cz] = this.collide(nx, nz, y0, .45, () => { hit = true; }), y = height(this.w, cx, cz); if (y < (a.k === 'gull' ? -.25 : .1) || y - y0 > 1.1 * sp * dt + .02 || hit && Math.hypot(cx - a.x, cz - a.z) < sp * dt * .4) continue; a.spd = Math.hypot(cx - a.x, cz - a.z) / dt; const w = Math.atan2(-(cx - a.x), -(cz - a.z)); a.yaw += Math.atan2(Math.sin(w - a.yaw), Math.cos(w - a.yaw)) * Math.min(1, dt * (sp > 3 ? 8 : 3.5)); a.x = cx; a.z = cz; done = true; break; } if (!done) { a.spd = 0; if (a.st === 'walk') { a.st = 'graze'; a.t = 2; } }
  }
  stepPlayer(p: Player, dt: number, skip: boolean) {
    if (p.fish) this.stepFish(p, dt);
    p.cd = Math.max(0, p.cd - dt); p.hurtT = Math.max(0, p.hurtT - dt);
    p.food = Math.max(0, p.food - dt * (p.run ? .105 : .07)); if (!p.remote) this.breathe(p, dt);
    const sh = this.shelter(p.x, p.z), fd = this.fireDist(p.x, p.z), wet = p.y < -.55, torch = p.held === 'torch', ar = I.armor(p.v), c = this.clime(p.x, p.z), cold = c.cold * (1 - Math.min(.97, ar.cold)), hot = c.heat * (1 - Math.min(.97, ar.heat));
    let rate = cold > .14 ? -.42 * cold : .55; if (sh > 0 && rate < 0) rate *= 1 - sh * .3; if (torch && rate < 0) rate += .12; if (wet) rate -= c.heat > 0 ? .2 : .9; if (fd < 6) rate += 2.6 * (1 - fd / 8); p.warm = clamp(p.warm + rate * dt, 0, 100);
    p.heat = clamp(p.heat + (wet ? -5 : hot > .14 ? .52 * hot * (sh >= 1 ? .3 : 1) : -1.6) * dt, 0, 100); for (const l of this.w.lava) if (Math.hypot(l.x - p.x, l.z - p.z) < l.r && p.y < l.y + .5) { p.heat = Math.min(100, p.heat + 30 * dt); this.drain(p, 26 * dt, '溶岩に落ちた'); if (p.hurtT < 4.4) { p.hurtT = 5; this.emit({ t: 'hurt', p: p.id, n: 5, why: '' }); } }
    if (torch) this.wear(p, 'torch', dt); p.mealT = Math.max(0, p.mealT - dt); if (p.v.meal && p.food < 45 && p.mealT <= 0) { p.mealT = 4; this.eat(p, p.v.meal); }
    if (p.food <= 0) this.drain(p, .5 * dt, '飢えて力尽きた'); if (p.warm <= 0) this.drain(p, .8 * dt, '寒さで力尽きた'); if (p.heat >= 100) this.drain(p, .9 * dt, '暑さで力尽きた');
    if (p.food > 25 && p.warm > 25 && p.heat < 75 && p.hurtT <= 0) p.hp = Math.min(100, p.hp + dt * (fd < 6 ? .9 : .35));
  }
  drain(p: Player, n: number, why: string) { p.hp -= n; if (p.hp <= 0) this.hurt(p, 1, why); }
  stepBeasts(dt: number) {
    const ps = this.live, rise = this.stage === 8;
    this.beasts = this.beasts.filter(b => { if (b.st === 'dead') return (b.t -= dt) > 0; if (b.pet) return this.bosses.some(q => q.n === LORD && q.st !== 'dead'); if (b.st === 'flee' && !this.night) return !ps.every(p => Math.hypot(p.x - b.x, p.z - b.z) > 45); return !ps.length || ps.some(p => Math.hypot(p.x - b.x, p.z - b.z) < 110); });
    if (this.night && ps.length && !this.flags.calm) {
      const live = this.beasts.filter(b => b.st !== 'dead').length, cap = (Math.min(1 + this.nights, 4) + (rise ? 2 : 0)) * (.6 + ps.length * .4);
      if ((this.spawnT -= dt) <= 0) { this.spawnT = (rise ? 14 : 38) + this.r() * 16; if (live < cap) this.spawn(ps[Math.floor(this.r() * ps.length)]); }
      if ((this.boldT -= dt) <= 0) { this.boldT = (rise ? 14 : Math.max(22, 44 - this.nights * 6)) + this.r() * 12; const c = this.beasts.filter(b => b.st === 'prowl' || b.st === 'stalk'); if (c.length) c[Math.floor(this.r() * c.length)].bold = 9; }
    }
    for (const b of this.beasts) if (b.st !== 'dead') this.stepBeast(b, dt, ps);
  }
  spawn(p: Player) {
    for (let i = 0; i < 24; i++) { const a = this.r() * 6.283, d = 38 + this.r() * 22, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (height(this.w, x, z) < .5 || Math.abs(x) > HALF - 8 || Math.abs(z) > HALF - 8 || this.fireDist(x, z) < 14 || this.isBase(x, z)) continue;
      const big = this.nights >= 2 && this.r() < .25; const b: Beast = { id: this.nid++, x, z, yaw: 0, hp: ((big ? 80 : 42) + this.nights * 4) * (.9 + this.live.length * .1), st: 'prowl', t: 5, bold: 0, dir: this.r() < .5 ? 1 : -1, spd: 0, stuck: 0, big, watch: false }; this.beasts.push(b); this.emit({ t: 'howl', x, z }); return b; }
  }
  stepBeast(b: Beast, dt: number, ps: Player[]) {
    let p: Player | null = null, d = 1e9; for (const q of ps) { const e = Math.hypot(q.x - b.x, q.z - b.z); if (e < d) { d = e; p = q; } } b.t -= dt; b.bold = Math.max(0, b.bold - dt);
    if (!p) { b.spd = 0; return; }
    const dx = (p.x - b.x) / d, dz = (p.z - b.z) / d, pf = this.fireDist(p.x, p.z), torch = p.held === 'torch', lamp = this.lampAt(p.x, p.z), safe = lamp || (pf < 7.5 || torch) && b.bold <= 0, inside = this.shelter(p.x, p.z) >= 1.5; let tx = 0, tz = 0, sp = 0;
    const face = () => { const a = Math.atan2(-dx, -dz); b.yaw += Math.atan2(Math.sin(a - b.yaw), Math.cos(a - b.yaw)) * Math.min(1, dt * 6); };
    if ((this.night || b.pet) && b.st !== 'flee' && b.st !== 'bite') { if (b.st === 'wall') { if (b.t <= -6 || !inside || safe && pf < 4) b.st = 'stalk'; } else if (d > 22) b.st = 'prowl'; else if (b.st === 'prowl') { b.st = 'stalk'; b.t = 3 + this.r() * 5; } }
    switch (b.st) {
      case 'prowl': tx = dx; tz = dz; sp = 3.1; break;
      case 'stalk': { const ring = safe ? Math.max(11, 10.5) : 9; const k = clamp((d - ring) / 3, -1, 1); tx = dx * k - dz * b.dir * .9; tz = dz * k + dx * b.dir * .9; sp = 2.3 + Math.abs(k) * 1.5; b.watch = true; if (this.r() < dt * .15) b.dir *= -1; if (b.t <= 0 && !lamp && (!safe || b.bold > 0) && this.beasts.filter(q => q.st === 'charge' || q.st === 'bite').length < Math.ceil(this.live.length / 2) + (rise(this) ? 1 : 0)) { b.st = 'charge'; b.t = 6; this.emit({ t: 'growl', x: b.x, z: b.z }); } break; }
      case 'charge': tx = dx; tz = dz; sp = b.big ? 6.6 : 7.1; if (safe) { b.st = 'stalk'; b.t = 4 + this.r() * 5; } else if (d < 2.1) { b.st = 'bite'; b.t = .42; this.emit({ t: 'lunge', x: b.x, z: b.z }); } else if (b.t <= 0) { b.st = 'stalk'; b.t = 3; } break;
      case 'bite': face(); if (b.t <= 0) { if (d < 2.7 && !this.blocked(b.x, b.z, p.x, p.z, p.y)) { this.hurt(p, (b.big ? 19 : 11) + Math.min(6, this.nights * 1.5), '獣に襲われた', b); } b.st = this.r() < .5 ? 'stalk' : 'charge'; b.t = 1.6 + this.r() * 2.2; if (b.bold > 0) { b.bold = 0; b.st = 'flee'; b.t = 2; } } break;
      case 'wall': { const s = this.structs.find(s => s.id === b.sid); if (!s) { b.st = 'charge'; b.t = 5; break; } const a = Math.atan2(b.x - s.x, b.z - s.z); b.yaw += Math.atan2(Math.sin(a - b.yaw), Math.cos(a - b.yaw)) * dt * 6; if ((b.stuck -= dt) <= 0) { b.stuck = 1.7; s.hp -= b.big ? 20 : 12; this.emit({ t: 'bash', id: s.id, x: s.x, y: s.y + 1, z: s.z }); if (s.hp <= 0) { this.breakStruct(s); b.st = 'charge'; b.t = 5; } } break; }
      case 'flee': tx = -dx; tz = -dz; sp = 7; if (b.t <= 0 && (this.night || b.pet)) { b.st = 'stalk'; b.t = 4 + this.r() * 4; } break;
    }
    if (sp) {
      let m = Math.hypot(tx, tz) || 1; tx /= m; tz /= m; for (const q of this.beasts) if (q !== b && q.st !== 'dead') { const e = Math.hypot(b.x - q.x, b.z - q.z); if (e < 2.2 && e > .01) { tx += (b.x - q.x) / e * .7; tz += (b.z - q.z) / e * .7; } }
      const nx = b.x + tx * sp * dt, nz = b.z + tz * sp * dt; let wall: Struct | undefined; let hit = false; const gy = height(this.w, b.x, b.z);
      let [cx, cz] = this.collide(nx, nz, Math.max(gy, this.floorAt(nx, nz)?.y ?? -99), .6, s => { hit = true; if (s) wall = s; });
      if (height(this.w, cx, cz) < -.3 || this.lampAt(cx, cz) && !this.lampAt(b.x, b.z) || height(this.w, cx, cz) - gy > 1.25 * Math.hypot(cx - b.x, cz - b.z) + .02) { cx = b.x; cz = b.z; b.dir *= -1; hit = true; }
      if (wall && b.st === 'charge') { b.st = 'stalk'; b.t = 2 + this.r() * 3; b.dir *= this.r() < .5 ? -1 : 1; } else if (hit && b.st !== 'wall') { b.stuck += dt; if (b.stuck > .5) { const [ox, oz] = [-tz * b.dir, tx * b.dir];[cx, cz] = this.collide(b.x + ox * sp * dt, b.z + oz * sp * dt, gy, .6); if (b.stuck > 1.6) { b.stuck = 0; b.dir *= -1; } } } else if (b.st !== 'wall') b.stuck = Math.max(0, b.stuck - dt);
      const mx = cx - b.x, mz = cz - b.z; b.spd = Math.hypot(mx, mz) / dt; if (b.spd > .2 && b.st !== 'wall') { const a = b.st === 'stalk' && b.spd < 1 ? Math.atan2(-dx, -dz) : Math.atan2(-mx, -mz); b.yaw += Math.atan2(Math.sin(a - b.yaw), Math.cos(a - b.yaw)) * Math.min(1, dt * 7); } b.x = cx; b.z = cz;
    } else b.spd = 0;
  }
  blocked(x0: number, z0: number, x1: number, z1: number, y: number) { for (let i = 1; i < 8; i++) { const x = x0 + (x1 - x0) * i / 8, z = z0 + (z1 - z0) * i / 8; let h = false; this.collide(x, z, y, .02, s => { if (s) h = true; }); if (h) return true; } return false; }
  // ---- 保存
  save() { return JSON.stringify({ v: 4, seed: this.seed, clock: this.clock, stage: this.stage, trust: this.trust, flags: this.flags, repair: this.repair, players: [...this.players.values()].map(p => ({ ...p, inv: undefined })), structs: this.structs, drops: this.drops, ns: [...this.ns].filter(([, s]) => s.back > this.clock), nid: this.nid, nights: this.nights }); }
  static load(json: string, make: (seed: number) => Sim = n => new Sim(n)) { const o = JSON.parse(json); if (![1, 2, 3, 4].includes(o.v) || !Number.isFinite(o.seed)) throw Error('bad save'); const s = make(o.seed); for (const k of ['clock', 'stage', 'trust', 'flags', 'repair', 'structs', 'drops', 'nid', 'nights'] as const) (s as any)[k] = o[k]; for (const q of s.structs as any[]) if (q.k === 'fire' && !q.h) { q.h = H.newHearth(q.fuel ?? 0); delete q.fuel; } if (o.v === 1) { // 前の形式から移す
      for (const d of s.drops as any[]) { d.items = Object.keys(d.inv).map(i => ({ u: s.uid(), i, n: d.inv[i], x: 0, y: 0, r: 0, d: ITEMS[i as Item].tool?.dur })); delete d.inv; }
      for (const p of o.players) { const inv = p.inv as Bag, dur = p.dur as Bag, held = p.held; delete p.dur; p.v = I.emptyInv(); p.sel = -1; p.mealT = 0; const rest: I.Stack[] = []; for (const i of (Object.keys(inv) as Item[]).sort((a, b) => ITEMS[b].size[0] * ITEMS[b].size[1] - ITEMS[a].size[0] * ITEMS[a].size[1])) { const d = ITEMS[i].tool ? dur[i] ?? ITEMS[i].tool!.dur : undefined, n = I.add(p.v, i, inv[i]!, s.uid, d); if (n) rest.push({ u: s.uid(), i, n, x: 0, y: 0, r: 0, d }); } if (rest.length) s.spill(p.x, p.z, rest); p.sel = p.v.eq.findIndex((q: I.Stack | null) => q?.i === held); }
    } s.players = new Map(o.players.map((p: Player) => [p.id, p])); for (const p of s.players.values()) { p.down ??= 0; p.tired ??= false; p.rest ??= 0; p.heat ??= 0; if (!p.v.arm) { p.v.arm = [null, null, null]; const k = p.v.eq.findIndex(q => q?.i === 'coat'); if (k >= 0) { p.v.arm[1] = p.v.eq[k]; p.v.eq[k] = null; } } for (const q of p.v.bag) if (!I.canTurn(q.i)) q.r = 0; p.fish = null; s.recount(p); } if (o.v < 4) { s.moveIn(); return s; } s.ns = new Map(o.ns.map(([k, v]: any) => [k, { hp: v.hp, back: v.back ?? INF }])); return s; }
}
