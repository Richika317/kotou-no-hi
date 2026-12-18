// みんなで遊ぶための通信。部屋を作った人のブラウザでルールを動かし、ほかの人は命令を送って状態を受け取る。
import { Peer, type DataConnection, type PeerOptions } from 'peerjs';
import { Sim, type Animal, type Player, type Ev, type Struct, type Drop, type Beast } from './sim/sim.ts';
import type { Boss, Zone } from './sim/boss.ts';
import * as H from './sim/hearth.ts';
import * as I from './sim/inv.ts';
import { ITEMS, ANIMALS, CROPS, BOSSES } from './sim/data.ts';
import { TALK, entry } from './sim/story.ts';
import { HALF } from './sim/world.ts';
export const VER = 3, MAX = 8, PRE = 'kotou-no-hi-3-';
const OPT = (): PeerOptions => (globalThis as any).PEER_OPT ?? {};
export const cleanName = (s: unknown) => String(s ?? '').replace(/[\p{C}<>&"']/gu, '').trim().slice(0, 10) || '名なし';
const num = (v: unknown, a: number, b: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : null;
/** 相手から来た持ち物を、形の決まった物だけにする */
const safeInv = (v: any): I.Inv => { const st = (s: any): I.Stack | null => s && typeof s.i === 'string' && Object.hasOwn(ITEMS, s.i) ? { u: +s.u || 0, i: s.i, n: +s.n || 0, x: +s.x || 0, y: +s.y || 0, r: s.r ? 1 : 0, ...(s.d === undefined ? {} : { d: +s.d || 0 }) } : null; return { bag: (v?.bag ?? []).map(st).filter(Boolean), eq: [0, 1, 2, 3].map(k => st(v?.eq?.[k])), arm: [0, 1, 2].map(k => st(v?.arm?.[k])), pack: st(v?.pack), meal: st(v?.meal) }; };
const r2 = (v: number) => Math.round(v * 100) / 100;
export type Say = (t: string, bad?: boolean) => void;
const pub = (p: Player) => [p.id, p.name ?? '', r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), r2(p.pitch), p.held, (p.run ? 1 : 0) | (p.dead ? 2 : 0) | (p.sleep ? 4 : 0) | (p.off ? 8 : 0), Math.round(p.hp), Math.ceil(p.down)] as const;
const priv = (p: Player) => ({ v: p.v, sel: p.sel, food: r2(p.food), warm: r2(p.warm), heat: r2(p.heat), hp: r2(p.hp), bed: p.bed, dead: p.dead, down: r2(p.down), sleep: p.sleep, hurtT: p.hurtT > 0 ? 1 : 0, fish: p.fish ? { x: r2(p.fish.x), z: r2(p.fish.z), st: p.fish.st } : null });
const still = (s: Struct) => JSON.stringify(s.k === 'field' ? { ...s, wet: (s.wet ?? 0) > 0, c: s.c && { i: s.c.i, g: Math.floor(s.c.g * 20) } } : s.h ? { ...s, h: { ...s.h, fuel: 0, prog: 0 } } : s);
/** 前に送ったものとの違いだけを取り出す */
class Diff { m = new Map<number, string>(); of<T>(l: T[], id: (t: T) => number, key: (t: T) => string) { const set: T[] = [], seen = new Set<number>(); for (const t of l) { const i = id(t), k = key(t); seen.add(i); if (this.m.get(i) !== k) { this.m.set(i, k); set.push(t); } } const del = [...this.m.keys()].filter(i => !seen.has(i)); for (const i of del) this.m.delete(i); return set.length || del.length ? { set, del } : null; } }
interface Guest { c: DataConnection; pid: string; seen: number; last: string }
const OKCMD = new Set(['move', 'hold', 'mv', 'sort', 'split', 'drop', 'meal', 'eat', 'craft', 'build', 'fix', 'light', 'hput', 'hget', 'sleep', 'scrap', 'respawn', 'giveup', 'swing', 'use', 'shoot']);

export class Host {
  kind = 'host' as const; peer!: Peer; code = ''; gs = new Map<string, Guest>(); ds = new Diff(); dd = new Diff(); dn = new Diff(); meta = ''; tf = 0; tw = 0; say: Say; get: () => Sim; joined: (n: string, on: boolean) => void; dead = false;
  constructor(get: () => Sim, say: Say, joined: Host['joined']) { this.get = get; this.say = say; this.joined = joined; }
  open(): Promise<string> { return new Promise((ok, ng) => { let tries = 0; const go = () => { this.code = String(Math.floor(100000 + Math.random() * 900000)); const p = this.peer = new Peer(PRE + this.code, OPT()); p.on('open', () => { this.world(true); ok(this.code); }); p.on('connection', c => this.guest(c)); p.on('disconnected', () => { if (!this.dead) setTimeout(() => { if (!this.dead && !p.destroyed) p.reconnect(); }, 2000); }); p.on('error', e => { if ((e as any).type === 'unavailable-id' && tries++ < 4) { p.destroy(); go(); } else if (!p.open && !this.gs.size) ng(e); }); }; go(); }); }
  send(g: Guest, o: any) { if (g.c.open) g.c.send(JSON.stringify(o)); } all(o: any) { const s = JSON.stringify(o); for (const g of this.gs.values()) if (g.c.open) g.c.send(s); }
  guest(c: DataConnection) {
    let g: Guest | null = null; const bye = () => { if (!g || this.gs.get(g.pid) !== g) return; this.gs.delete(g.pid); const p = this.get().players.get(g.pid); this.get().leave(g.pid); this.joined(p?.name ?? '', false); g = null; }; c.on('close', bye); c.on('error', bye); (c as any).bye = bye;
    c.on('data', raw => {
      let m: any; try { m = JSON.parse(String(raw)); } catch { return; } const S = this.get();
      if (!g) { const no = (why: string) => { c.send(JSON.stringify({ k: 'no', why })); setTimeout(() => c.close(), 500); }; if (m?.k !== 'hi') return; if (m.ver !== VER) return no('ゲームの版が違う。2人とも、ページを開き直してほしい'); if (typeof m.pid !== 'string' || !/^[\w-]{8,40}$/.test(m.pid)) return no('入れなかった'); const old = this.gs.get(m.pid); if (old) { this.gs.delete(m.pid); old.c.close(); } if (this.gs.size >= MAX - 1) return no('部屋がいっぱいだ（最大8人）'); const p = S.enter(m.pid, cleanName(m.name)); g = { c, pid: m.pid, seen: performance.now(), last: '' }; this.gs.set(m.pid, g); this.world(); this.send(g, { k: 'full', s: S.save(), beasts: S.beasts, animals: S.animals }); this.joined(p.name!, true); return; }
      g.seen = performance.now(); const p = S.players.get(g.pid); if (!p) return;
      if (m.k === 't') { const n = m.node, e = S.elder; if (typeof n === 'string' && Object.hasOwn(TALK, n) && Number.isInteger(m.opt) && e.here && Math.hypot(e.x - p.x, e.z - p.z) < 8 && (n === entry(S) || (g as any).node === n)) (g as any).node = S.talk(p, n, m.opt); return; }
      if (m.k !== 'c' || !m.c || !OKCMD.has(m.c.t)) return; const q = m.c; if (q.t === 'move') { for (const [k, a] of [['x', HALF], ['y', 400], ['z', HALF], ['yaw', 1e5], ['pitch', 1.6]] as const) { const v = num(q[k], -a, a); if (v === null) return; q[k] = v; } if (p.down > 0 || p.dead) return; } if (q.t === 'swing' && p.cd < .3) p.cd = 0; try { S.cmd(g.pid, q); } catch (x) { console.warn(x); }
    });
  }
  world(reset = false) { const S = this.get(), o: any = { k: 'w' }, a = this.ds.of(S.structs, s => s.id, still), b = this.dd.of(S.drops, d => d.id, d => JSON.stringify(d)), n = this.dn.of([...S.ns].filter(([, s]) => s.back > S.clock), x => x[0], x => JSON.stringify(x)), m = JSON.stringify([S.stage, S.trust, S.flags, S.repair, S.nights]); if (a) o.s = a; if (b) o.d = b; if (n) o.n = n; if (m !== this.meta) { this.meta = m; o.m = JSON.parse(m); } if (!reset && (a || b || n || o.m)) this.all(o); }
  tick(dt: number, ev: Ev[]) {
    const S = this.get(), now = performance.now(); if (ev.length) this.all({ k: 'e', e: ev }); if ((this.tf -= dt) <= 0) { this.tf = .09; this.all({ k: 'f', c: r2(S.clock), p: [...S.players.values()].map(pub), b: S.beasts.map(b => [b.id, r2(b.x), r2(b.z), r2(b.yaw), b.st, r2(b.spd), b.big ? 1 : 0]), o: S.bosses.map(b => [b.id, b.n, r2(b.x), r2(b.z), r2(b.yaw), b.st, r2(b.hp), b.max, b.a, r2(b.spd), r2(b.alt), r2(b.t)]), z: S.zones.map(z => [z.id, z.n, r2(z.x), r2(z.y), r2(z.z), r2(z.r), r2(z.t), r2(z.T), z.k, z.f.map(r2)]), a: S.animals.filter(b => [...this.gs.values()].some(g => { const p = S.players.get(g.pid); return p && Math.hypot(p.x - b.x, p.z - b.z) < 150; })).map(b => [b.id, b.k, r2(b.x), r2(b.z), r2(b.yaw), b.st, r2(b.spd)]) }); }
    if ((this.tw -= dt) <= 0) { this.tw = .2; this.world(); for (const g of [...this.gs.values()]) { const p = S.players.get(g.pid)!, s = JSON.stringify(priv(p)); if (s !== g.last) { g.last = s; this.send(g, { k: 'me', d: priv(p) }); } if (now - g.seen > 15000) { (g.c as any).bye(); g.c.close(); } } }
  }
  close() { this.dead = true; this.all({ k: 'bye' }); const S = this.get(); for (const g of this.gs.values()) S.leave(g.pid); this.gs.clear(); setTimeout(() => this.peer.destroy(), 300); }
}

/** 部屋に入った側の写し。命令は部屋の主へ送り、答えは状態で受け取る */
export class Mirror extends Sim {
  up!: (o: any) => void; me = ''; mt = 0; pend: any = null;
  flushMove() { if (this.pend) { this.up({ k: 'c', c: this.pend }); this.pend = null; this.mt = .08; } }
  override cmd(pid: string, c: any): any {
    const p = this.players.get(pid); if (!p) return; if (p.dead && c.t !== 'respawn') return; if (p.down > 0 && c.t !== 'giveup') return;
    if (c.t === 'move') { Object.assign(p, { x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, run: c.run && !p.tired }); this.pend = { ...c, x: r2(c.x), y: r2(c.y), z: r2(c.z), yaw: r2(c.yaw), pitch: r2(c.pitch), run: p.run, stam: r2(p.stam), tired: p.tired }; return; }
    const go = (r: any = true) => { this.flushMove(); this.up({ k: 'c', c }); return r; }; switch (c.t) {
      case 'hold': { const n = c.i ? p.v.eq.findIndex(s => s?.i === c.i) : c.n ?? -1; p.sel = p.v.eq[n] ? n : -1; this.recount(p); return go(); }
      case 'swing': { if (p.cd > 0) return; p.cd = (p.held ? ITEMS[p.held].tool?.cd ?? 1 : .55) * (p.tired ? 1.7 : 1); this.spend(p, 5); this.emit({ t: 'swing', p: pid }); return go(); }
      case 'use': { const l = this.look(p); if (l?.kind === 'struct' && (l.s.k === 'fire' || l.s.k === 'forge' || l.s.k === 'bed')) return { open: l.s.k === 'forge' ? 'fire' : l.s.k, id: l.s.id }; if (l?.kind === 'elder') { this.flushMove(); return { open: 'talk', node: entry(this) }; } return l ? go(undefined) : undefined; }
      case 'build': { const q = this.snap(c.k, p, c.turn); if (!q.ok) { this.emit({ t: 'no', p: pid, why: q.why }); return; } return go(); }
      case 'mv': { const m = I.move(p.v, c.from, c.to); if (m.why) { this.emit({ t: 'no', p: pid, why: m.why }); return false; } p.v = m.v; this.recount(p); return go(); }
      default: return go();
    }
  }
  override talk(p: Player, node: string, opt: number) { this.up({ k: 't', node, opt }); return TALK[node](this).opts[opt]?.go ?? 'end'; }
  override step(dt: number) { this.clock += dt; const p = this.players.get(this.me); for (const s of this.structs) { if (s.h) H.tick(s.h, dt); if (s.c && s.c.g < 1 && Object.hasOwn(CROPS, s.c.i)) s.c.g = Math.min(1, s.c.g + dt / CROPS[s.c.i]!.t * (s.wet ? 2 : 1)); } this.stepShots(dt); for (const z of this.zones) z.t -= dt; if (p) { p.cd = Math.max(0, p.cd - dt); p.down = Math.max(0, p.down - dt); if (!p.dead && p.down <= 0) this.breathe(p, dt); } this.mt -= dt; if (this.mt <= 0) { if (this.pend) this.flushMove(); else if (this.mt < -2) { this.mt = 0; this.up({ k: 'p' }); } } }
}
export class Client {
  kind = 'client' as const; peer!: Peer; c!: DataConnection; sim!: Mirror; code: string; pid: string; heard = 0; done = false; lost: (why: string) => void;
  constructor(code: string, pid: string, lost: Client['lost']) { this.code = code; this.pid = pid; this.lost = lost; }
  join(name: string): Promise<Mirror> {
    return new Promise((ok, ng) => {
      const p = this.peer = new Peer(OPT()), fail = (e: any) => { if (this.sim) return this.end('部屋との通信が切れた'); this.done = true; p.destroy(); ng(e); }, tm = setTimeout(() => fail({ type: 'timeout' }), 20000); p.on('error', e => { if (!this.sim) { clearTimeout(tm); fail(e); } });
      p.on('open', () => { const c = this.c = p.connect(PRE + this.code, { reliable: true }); c.on('open', () => c.send(JSON.stringify({ k: 'hi', ver: VER, pid: this.pid, name }))); c.on('close', () => { clearTimeout(tm); this.sim ? this.end('部屋との通信が切れた') : !this.done && fail({ type: 'closed' }); }); c.on('data', raw => { let m: any; try { m = JSON.parse(String(raw)); } catch { return; } this.heard = performance.now(); if (m.k === 'no') { clearTimeout(tm); this.done = true; p.destroy(); ng({ type: 'no', why: String(m.why) }); } else if (m.k === 'full') { clearTimeout(tm); const s = Sim.load(m.s, n => new Mirror(n)) as Mirror; s.me = this.pid; for (const q of s.players.values()) { q.v = safeInv(q.v); q.name = cleanName(q.name); s.recount(q); } s.up = o => { if (c.open) c.send(JSON.stringify(o)); }; s.beasts = m.beasts; s.animals = m.animals ?? []; s.bosses = []; this.sim = s; ok(s); } else if (this.sim) this.take(m); }); });
    });
  }
  take(m: any) {
    const S = this.sim, me = S.players.get(this.pid)!; switch (m.k) {
      case 'f': { if (Math.abs(S.clock - m.c) > .25) S.clock = m.c; for (const [id, name, x, y, z, yaw, pitch, held, f, hp, down] of m.p) { let p = S.players.get(id); if (!p) { p = S.join(id); } p.name = cleanName(name); p.off = !!(f & 8); if (id === this.pid) continue; Object.assign(p, { x, y, z, yaw, pitch, held: held && Object.hasOwn(ITEMS, held) ? held : null, run: !!(f & 1), dead: !!(f & 2), sleep: !!(f & 4), hp, down }); }
        const old = new Map(S.beasts.map(b => [b.id, b])); S.beasts = m.b.map(([id, x, z, yaw, st, spd, big]: any) => Object.assign(old.get(id) ?? ({ id, hp: 1, t: 0, bold: 0, dir: 1, stuck: 0, watch: false } as any as Beast), { x, z, yaw, st, spd, big: !!big })); const ob = new Map(S.bosses.map(b => [b.id, b])); S.bosses = (m.o ?? []).filter((q: any) => BOSSES[q[1]]).map(([id, n, x, z, yaw, st, hp, max, a, spd, alt, t]: any) => Object.assign(ob.get(id) ?? ({ id, n, tx: 0, tz: 0, hit: false } as any as Boss), { x, z, yaw, st, hp, max, a, spd, alt, t })); S.zones = (m.z ?? []).filter((q: any) => BOSSES[q[1]]).map(([id, n, x, y, z, r, t, T, k, f]: any) => ({ id, n, x, y, z, r, t, T, k, f, hit: 0 }) as Zone); const oa = new Map(S.animals.map(b => [b.id, b])); S.animals = (m.a ?? []).filter((q: any) => Object.hasOwn(ANIMALS, q[1])).map(([id, k, x, z, yaw, st, spd]: any) => Object.assign(oa.get(id) ?? ({ id, k, hp: 1, t: 0, tx: 0, tz: 0 } as any as Animal), { x, z, yaw, st, spd })); break; }
      case 'me': { const d = m.d; me.v = safeInv(d.v); me.sel = +d.sel; me.food = +d.food; me.warm = +d.warm; me.heat = +d.heat || 0; me.hp = +d.hp; me.bed = d.bed; me.dead = d.dead; me.down = d.down; me.sleep = d.sleep; me.hurtT = d.hurtT; me.fish = d.fish ? { x: +d.fish.x, z: +d.fish.z, px: me.x, pz: me.z, t: 9, st: d.fish.st === 'b' ? 'b' : 'w' } : null; S.recount(me); break; }
      case 'w': { const ap = <T extends { id: number }>(l: T[], o: { set: T[]; del: number[] }) => { const g = new Set([...o.del, ...o.set.map(t => t.id)]); return [...l.filter(t => !g.has(t.id)), ...o.set]; }; if (m.s) S.structs = ap<Struct>(S.structs, m.s); if (m.d) S.drops = ap<Drop>(S.drops, m.d); if (m.n) { for (const i of m.n.del) S.ns.delete(i); for (const [i, s] of m.n.set) S.ns.set(i, { hp: s.hp, back: s.back ?? 1e9 }); S.emit({ t: 'nodes' }); } if (m.m) { const was = S.stage;[S.stage, S.trust, S.flags, S.repair, S.nights] = m.m; S.stage = +S.stage || 0; for (const k of Object.keys(S.repair)) (S.repair as any)[k] = +(S.repair as any)[k] || 0; void was; } break; }
      case 'e': for (const e of m.e) { if (e.t === 'shot' && e.s) S.shots.push({ ...e.s, dmg: 0 }); S.events.push(e); } break; case 'bye': this.end('部屋の主が、部屋を閉じた'); break;
    }
  }
  tick() { if (this.sim && !this.done && performance.now() - this.heard > 15000) this.end('部屋との通信が切れた'); }
  end(why: string) { if (this.done) return; this.done = true; this.peer.destroy(); this.lost(why); }
  close() { this.done = true; this.peer?.destroy(); }
}
export const why = (e: any): string => ({ 'peer-unavailable': 'その番号の部屋が見つからない。番号と、部屋が開いているかを確かめる', timeout: '相手のブラウザとつながらなかった。どちらかの回線が、直接の通信を止めているのかもしれない', closed: '相手のブラウザとつながらなかった', network: '通信の仲介サーバーにつながらない。時間をおいて試す', 'server-error': '通信の仲介サーバーにつながらない。時間をおいて試す', 'socket-error': '通信の仲介サーバーにつながらない。時間をおいて試す', 'browser-incompatible': 'このブラウザでは、みんなで遊ぶ機能を使えない', no: e?.why } as Record<string, string>)[e?.type] ?? 'つながらなかった。時間をおいて試す';
