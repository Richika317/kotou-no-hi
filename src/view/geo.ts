// 形づくりの道具
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export type G = THREE.BufferGeometry;
export const merge = (a: G[]): G => { const l = a.map(g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'aN'].includes(k)) n.deleteAttribute(k); return n; }); return mergeGeometries(l, false)!; };
export const mat4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
export const at = (g: G, ...a: Parameters<typeof mat4>) => g.applyMatrix4(mat4(...a));
/** 寸法に合わせて質感を貼った箱。v=true なら木目を縦にする */
export function box(w: number, h: number, d: number, sc = .5, v = false, jit = 0): G {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)) > .5, ay = Math.abs(n.getY(i)) > .5; let a = ax ? p.getZ(i) : p.getX(i), b = ay ? p.getZ(i) : p.getY(i); if (v) [a, b] = [b, a]; t.setXY(i, a * sc + jit, b * sc + jit * 1.7); } return g;
}
/** 輪切りをつないだ筒。rings: [x,y,z, 横半径, 縦半径] */
export function loft(rings: number[][], seg = 12, usc = 1, vsc = 1, axis: 'y' | 'z' = 'y', cap = true): G {
  const P: number[] = [], T: number[] = [], I: number[] = []; let L = 0;
  rings.forEach((r, i) => { if (i) L += Math.hypot(r[0] - rings[i - 1][0], r[1] - rings[i - 1][1], r[2] - rings[i - 1][2]); for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, c = Math.cos(a) * r[3], s = Math.sin(a) * (r[4] ?? r[3]); axis === 'y' ? P.push(r[0] + c, r[1], r[2] + s) : P.push(r[0] + c, r[1] + s, r[2]); T.push(k / seg * usc, L * vsc); } });
  const n = seg + 1; for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) { const a = i * n + k, b = a + n; I.push(a, b, a + 1, a + 1, b, b + 1); }
  if (cap) for (const e of [0, rings.length - 1]) { const r = rings[e], c = P.length / 3; P.push(r[0], r[1], r[2]); T.push(.5, .5); for (let k = 0; k < seg; k++) e ? I.push(e * n + k, c, e * n + k + 1) : I.push(e * n + k + 1, c, e * n + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals();
  // 継ぎ目の法線をそろえる。軸の向きしだいで裏返る
  const N = g.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < rings.length; i++) { const a = i * n, b = a + seg; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  if (axis === 'z' ? rings[0][2] < rings[rings.length - 1][2] : false) flip(g); return g;
}
export function flip(g: G) { const i = g.index!.array as any; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 2]; i[k + 2] = t; } const n = g.attributes.normal.array as any; for (let k = 0; k < n.length; k++) n[k] = -n[k]; return g; }
/** まとめ画像の一部を貼った、少し曲がる板。根元が原点、+y に伸びる */
export function card(w: number, h: number, uv: [number, number, number, number], bend = 0, seg = 2): G {
  const g = new THREE.PlaneGeometry(w, h, 1, seg), p = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + h / 2, k = y / h; p.setXYZ(i, p.getX(i), y - bend * bend * k * k * h * .25, -bend * k * k * h * .5); t.setXY(i, uv[0] + t.getX(i) * (uv[2] - uv[0]), uv[1] + t.getY(i) * (uv[3] - uv[1])); } g.computeVertexNormals(); return g;
}
export const A = { pine: [0, 0, .5, 1], broad: [.5, .5, .75, 1], fern: [.75, .5, 1, 1], grass: [.5, 0, .75, .5], dry: [.75, 0, 1, .5] } as Record<string, [number, number, number, number]>;
/** 法線を中心から外向きにして、葉のかたまりをやわらかく照らす */
export function puff(g: G, cx: number, cy: number, cz: number, up = .35, k = .8): G { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { let x = p.getX(i) - cx, y = p.getY(i) - cy, z = p.getZ(i) - cz; const l = Math.hypot(x, y, z) || 1; x = x / l * k + n.getX(i) * (1 - k); y = y / l * k + n.getY(i) * (1 - k) + up; z = z / l * k + n.getZ(i) * (1 - k); const m = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / m, y / m, z / m); } return g; }

import { MESH } from './meshes.ts';
/** 減らしておいた実物の形を取り出す */
export function scan(n: string): G { return unpack(MESH[n]); }
export function unpack(m: { v: number; lo: number[]; hi: number[]; d: string }): G { const b = Uint8Array.from(atob(m.d), c => c.charCodeAt(0)), d = new DataView(b.buffer), P = new Float32Array(m.v * 3), N = new Float32Array(m.v * 3), T = new Float32Array(m.v * 2); for (let i = 0; i < m.v; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = m.lo[k] + d.getUint16(i * 14 + k * 2, true) / 65535 * (m.hi[k] - m.lo[k]); N[i * 3 + k] = d.getInt8(i * 14 + 6 + k) / 127; } T[i * 2] = d.getUint16(i * 14 + 10, true) / 65535; T[i * 2 + 1] = 1 - d.getUint16(i * 14 + 12, true) / 65535; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); const I = new Uint16Array((b.length - m.v * 14) / 2); for (let i = 0; i < I.length; i++) I[i] = d.getUint16(m.v * 14 + i * 2, true); g.setIndex(new THREE.BufferAttribute(I, 1)); return g; }
/** 半径1ほどにそろえた岩 */
export function scanRock(n: string): G { const g = scan(n); g.computeBoundingBox(); const b = g.boundingBox!, s = 2.1 / Math.max(b.max.x - b.min.x, b.max.z - b.min.z); g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(s, s, s); g.translate(0, -.34, 0); return g; }
