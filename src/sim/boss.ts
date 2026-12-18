// 島の主。ふだんは、すみかで眠っている。近づくか、傷つけると起きる。
import type { Sim, Player } from './sim.ts';
import { BOSSES, LORD, type Atk } from './data.ts';
import { height, slope } from './world.ts';
import { clamp } from './rng.ts';
/** alt は地面からの高さ。地中にいるときは負 */
export interface Boss { id: number; n: number; x: number; z: number; yaw: number; hp: number; max: number; st: 'sleep' | 'walk' | 'tell' | 'act' | 'rest' | 'home' | 'dead'; a: number; t: number; spd: number; alt: number; tx: number; tz: number; hit: boolean }
/** これから攻撃が当たる円。t が 0 で当たる。f は飛んでくる物の出どころ */
export interface Zone { id: number; n: number; x: number; y: number; z: number; r: number; t: number; T: number; hit: number; k: 'slam' | 'ball' | 'body'; f: [number, number, number] }
const WAKE = 17, LEASH = 46, SEE = 150;
export const beaten = (s: Sim) => BOSSES.reduce((a, _, n) => a + (n < LORD && s.flags['m_' + n] ? 1 : 0), 0);
export const alive = (s: Sim, n: number) => !s.flags['m_' + n] && (n !== LORD || beaten(s) >= LORD);
const add = (s: Sim, b: Boss, x: number, z: number, r: number, T: number, hit: number, k: Zone['k'], up = 2) => { s.zones.push({ id: s.uid(), n: b.n, x, y: height(s.w, x, z), z, r, t: T, T, hit, k, f: [b.x, height(s.w, b.x, b.z) + b.alt + up, b.z] }); };
export function stepBosses(s: Sim, dt: number) {
  const ps = s.live;
  for (const z of s.zones) if ((z.t -= dt) <= 0) { s.emit({ t: 'zone', n: z.n, k: z.k, x: z.x, y: z.y, z: z.z, r: z.r }); for (const p of ps) if (Math.hypot(p.x - z.x, p.z - z.z) < z.r + .25 && Math.abs(p.y - z.y) < 3) s.hurt(p, z.hit, `${BOSSES[z.n].name}に倒された`, z); } s.zones = s.zones.filter(z => z.t > 0);
  if (s.bossT-- <= 0) { s.bossT = 12; s.w.lairs.forEach((l, n) => { if (!alive(s, n) || s.bosses.some(b => b.n === n)) return; if (ps.some(p => Math.hypot(p.x - l.x, p.z - l.z) < SEE)) s.bosses.push({ id: s.uid(), n, x: l.x, z: l.z, yaw: l.yaw, hp: BOSSES[n].hp, max: BOSSES[n].hp, st: 'sleep', a: -1, t: 0, spd: 0, alt: 0, tx: l.x, tz: l.z, hit: false }); }); }
  s.bosses = s.bosses.filter(b => b.st === 'dead' ? (b.t -= dt) > 0 : ps.some(p => Math.hypot(p.x - b.x, p.z - b.z) < SEE + 40));
  for (const b of s.bosses) if (b.st !== 'dead') step(s, b, dt, ps);
}
function wake(s: Sim, b: Boss) { if (b.st !== 'sleep') return; const D = BOSSES[b.n], n = s.live.filter(p => Math.hypot(p.x - b.x, p.z - b.z) < 70).length; b.max = Math.round(D.hp * (1 + .55 * Math.max(0, n - 1))); b.hp = b.max; b.st = 'rest'; b.t = 1.7; s.emit({ t: 'bossup', n: b.n, x: b.x, z: b.z }); }
export function hurtBoss(s: Sim, b: Boss, n: number) {
  if (b.st === 'dead' || b.alt > 3 || b.alt < -1.5) return; wake(s, b); b.hp -= n; s.emit({ t: 'bosshit', n: b.n, x: b.x, z: b.z }); if (b.hp > 0) return; b.hp = 0; b.st = 'dead'; b.t = 9; b.alt = 0; s.zones = []; s.flags['m_' + b.n] = true; const D = BOSSES[b.n];
  for (const p of s.players.values()) if (!p.off && !p.dead && Math.hypot(p.x - b.x, p.z - b.z) < 80) { if (p.down > 0) { p.down = 0; p.hp = 30; } if (b.n === LORD) s.give(p, 'mark', 1); else { s.give(p, 'bone', b.n ? 4 : 3); s.give(p, 'iron', D.iron); } } if (b.n === LORD) s.flags.calm = true; s.emit({ t: 'bossdie', n: b.n, x: b.x, z: b.z, left: LORD - beaten(s) });
}
function step(s: Sim, b: Boss, dt: number, ps: Player[]) {
  const D = BOSSES[b.n], L = s.w.lairs[b.n]; let p: Player | null = null, d = 1e9; for (const q of ps) { if (Math.hypot(q.x - L.x, q.z - L.z) > LEASH + 14) continue; const e = Math.hypot(q.x - b.x, q.z - b.z); if (e < d) { d = e; p = q; } }
  b.t -= dt; b.spd = 0; if (b.st === 'sleep') { if (p && d < WAKE && !s.flags.calm) wake(s, b); return; }
  const home = Math.hypot(b.x - L.x, b.z - L.z); if (!p && b.st !== 'home') { b.st = 'home'; b.alt = 0; } if (b.st === 'home') { if (p) { b.st = 'walk'; b.t = 1; return; } b.hp = Math.min(b.max, b.hp + b.max * .05 * dt); if (home > 1.5) go(s, b, L.x - b.x, L.z - b.z, D.spd * 1.5, dt, true); else if (b.hp >= b.max) b.st = 'sleep'; return; } if (!p) return;
  const dx = (p.x - b.x) / (d || 1), dz = (p.z - b.z) / (d || 1), mad = b.hp < b.max * .5 ? .66 : 1, A = D.atk[b.a] as Atk | undefined, face = (k: number) => { const a = Math.atan2(-dx, -dz); b.yaw += Math.atan2(Math.sin(a - b.yaw), Math.cos(a - b.yaw)) * Math.min(1, dt * k); };
  if (b.st === 'rest') { if (b.alt) b.alt *= Math.max(0, 1 - dt * 5); if (Math.abs(b.alt) < .05) b.alt = 0; if (b.t <= 0) { b.st = 'walk'; b.t = D.gap * mad * (.7 + s.r() * .6); b.alt = 0; } face(1.5); return; }
  if (b.st === 'walk') {
    if (d > D.r + 1.6) go(s, b, dx, dz, D.spd * (d > 14 ? 1.5 : 1), dt); else face(5); if (b.t > 0) return;
    const ok = D.atk.map((a, i) => [i, a.m === 'bite' ? (d < D.r + 3 ? a.w * 1.6 : 0) : a.m === 'slam' ? (d < D.r + (a.d ?? 4) ? a.w : 0) : a.m === 'charge' ? (d > 5 && d < 28 ? a.w : 0) : a.m === 'throw' ? (d > 6 ? a.w : a.w * .2) : a.m === 'call' ? (mad < 1 && s.beasts.filter(q => q.st !== 'dead').length < 3 ? a.w : 0) : a.w] as const).filter(q => q[1] > 0), t = ok.reduce((a, q) => a + q[1], 0); let k = s.r() * t; const c = ok.find(q => (k -= q[1]) <= 0) ?? ok[0]; if (!c) return; b.a = c[0]; b.st = 'tell'; b.hit = false;
    const m = D.atk[b.a]; b.t = ({ bite: .5, slam: 1.15, charge: .95, throw: .6, dig: .8, dive: 1, rain: .8, call: 1.2 } as Record<string, number>)[m.m] * (mad < 1 ? .85 : 1); if (m.m === 'slam') { const f = D.r * .8; add(s, b, b.x + dx * f, b.z + dz * f, m.d! , b.t, m.hit, 'slam'); } s.emit({ t: 'bosstell', n: b.n, m: m.m, x: b.x, z: b.z }); return;
  }
  if (!A) { b.st = 'walk'; return; }
  if (b.st === 'tell') {
    if (A.m !== 'slam') face(A.m === 'charge' ? 4 : 7); if (A.m === 'dig') b.alt = -4.5 * clamp(1 - b.t / .8, 0, 1); if (A.m === 'dive') b.alt = 13 * clamp(1 - b.t, 0, 1) ** 2; if (b.t > 0) return; const rest = (t: number) => { b.st = 'rest'; b.t = t; };
    switch (A.m) {
      case 'slam': return rest(1.0);
      case 'bite': if (d < D.r + 3.1) s.hurt(p, A.hit, `${D.name}に倒された`, b); s.emit({ t: 'bossbite', n: b.n, x: b.x, z: b.z }); return rest(.75);
      case 'throw': for (let i = 0; i < A.n!; i++) { const q = ps[Math.floor(s.r() * ps.length)], T = .95 + i * .28, near = Math.hypot(q.x - b.x, q.z - b.z) < 50 ? q : p, sp = i ? 3.4 : .5; add(s, b, near.x + (s.r() - .5) * sp * 2, near.z + (s.r() - .5) * sp * 2, A.d!, T, A.hit, 'ball', D.r * 1.8); } s.emit({ t: 'bossthrow', n: b.n, x: b.x, z: b.z }); return rest(1.1);
      case 'rain': for (let i = 0; i < A.n!; i++) { const a = s.r() * 6.283, e = i < 2 ? s.r() * 2 : 2.5 + s.r() * 8; add(s, b, p.x + Math.cos(a) * e, p.z + Math.sin(a) * e, A.d!, 1.2 + i * .13, A.hit, 'ball', 24); } s.emit({ t: 'bossthrow', n: b.n, x: b.x, z: b.z }); return rest(1.6);
      case 'call': for (let i = 0; i < A.n!; i++) { const a = s.r() * 6.283; s.beasts.push({ id: s.uid(), x: b.x + Math.cos(a) * 9, z: b.z + Math.sin(a) * 9, yaw: 0, hp: 60, st: 'stalk', t: 2, bold: 9, dir: 1, spd: 0, stuck: 0, big: false, watch: false, pet: true }); } return rest(1.2);
      case 'charge': b.st = 'act'; b.t = 1.5; b.tx = dx; b.tz = dz; return;
      default: b.st = 'act'; b.t = 1.9; b.tx = p.x; b.tz = p.z; return;
    }
  }
  if (b.st === 'act') {
    if (A.m === 'charge') { const v = 12.5, ox = b.x, oz = b.z; go(s, b, b.tx, b.tz, v, dt); if (!b.hit) for (const q of ps) if (Math.hypot(q.x - b.x, q.z - b.z) < D.r + .9) { b.hit = true; s.hurt(q, A.hit, `${D.name}に倒された`, b); } if (b.t <= 0 || Math.hypot(b.x - ox, b.z - oz) < v * dt * .3) { b.st = 'rest'; b.t = 1.5; } return; }
    // 潜る、舞い上がる：狙いを定めてから、円の中に現れる
    b.alt = A.m === 'dig' ? -4.5 : 13; const left = b.t; if (left > .95) { b.tx += (p.x - b.tx) * Math.min(1, dt * 5); b.tz += (p.z - b.tz) * Math.min(1, dt * 5); const e = LEASH / Math.max(LEASH, Math.hypot(b.tx - L.x, b.tz - L.z)); b.tx = L.x + (b.tx - L.x) * e; b.tz = L.z + (b.tz - L.z) * e; } else { if (!b.hit) { b.hit = true; add(s, b, b.tx, b.tz, A.d!, .95, A.hit, 'body'); } if (A.m === 'dive') b.alt = 13 * clamp(left / .55, 0, 1); }
    b.x += (b.tx - b.x) * Math.min(1, dt * 4); b.z += (b.tz - b.z) * Math.min(1, dt * 4); b.spd = 4; face(6); if (b.t <= 0) { b.x = b.tx; b.z = b.tz; b.alt = A.m === 'dig' ? -1.4 : 0; b.st = 'rest'; b.t = 2.1; }
  }
}
function go(s: Sim, b: Boss, dx: number, dz: number, v: number, dt: number, free = false) {
  const m = Math.hypot(dx, dz) || 1, L = s.w.lairs[b.n], R = BOSSES[b.n].r; for (const t of [0, .6, -.6, 1.2, -1.2]) { const c = Math.cos(t), q = Math.sin(t), ux = (dx * c - dz * q) / m, uz = (dx * q + dz * c) / m, x = b.x + ux * v * dt, z = b.z + uz * v * dt, h = height(s.w, x, z); if (h < (b.n === 1 || b.n === 2 ? -.8 : -.1) || !free && Math.hypot(x - L.x, z - L.z) > LEASH && Math.hypot(x - L.x, z - L.z) > Math.hypot(b.x - L.x, b.z - L.z) || slope(s.w, x, z) > 1.5 && h > height(s.w, b.x, b.z)) continue; const a = Math.atan2(-ux, -uz); b.yaw += Math.atan2(Math.sin(a - b.yaw), Math.cos(a - b.yaw)) * Math.min(1, dt * (v > 8 ? 12 : 4)); b.x = x; b.z = z; b.spd = v; void R; return; }
}
