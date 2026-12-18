// 木、草、岩、拾える物。近くだけを細かく描く。
import * as THREE from 'three';
import { U, HUV, patch, NRM, type QCfg } from './gfx.ts';
import { merge, at, loft, card, A, puff, scanRock, type G } from './geo.ts';
import { rng, noise2 } from '../sim/rng.ts';
import type { Sim } from '../sim/sim.ts';
import { near, type WNode } from '../sim/world.ts';
import type { Tex } from './ground.ts';
const SWAY = `{vec3 ip=vec3(0.);
#ifdef USE_INSTANCING
ip=instanceMatrix[3].xyz;
#endif
float a=max(position.y,0.);float w=sin(uT*1.1+ip.x*.13+ip.z*.11)+.5*sin(uT*2.7+ip.x*.7);transformed.x+=w*uWind*SW*a*a;transformed.z+=w*uWind*SW*.6*a*a;transformed+=normal*sin(uT*3.1+position.x*3.+position.y*2.+ip.x)*uWind*FL;}`;
const sway = (sw: number, fl: number) => SWAY.replaceAll('SW', sw.toFixed(5)).replace('FL', fl.toFixed(4));
export const DITHER = (near: string, far: string, inv: boolean) => `{float dd=length(vWP.xz-uCam.xz);float k=smoothstep(${near},${far},dd);if(${inv ? '1.-k' : 'k'}>ign(gl_FragCoord.xy)*.998+.001)discard;}`;
const LEAF = `float alm=1.+max(0.,log2(max(length(dFdx(vMapUv*vec2(2048.,1024.))),length(dFdy(vMapUv*vec2(2048.,1024.))))))*.22;diffuseColor.rgb*=1.12;diffuseColor.a=clamp((diffuseColor.a*alm-.45)/max(fwidth(diffuseColor.a),.08)+.5,0.,1.);if(diffuseColor.a<.35)discard;`;
// 葉ごしの光
const TRANS = `{vec3 V=normalize(vWP-uCam);float b=pow(max(dot(V,uSun),0.),3.)*(1.-uNight);outgoingLight+=diffuseColor.rgb*(diffuseColor.rgb*uSunC*b*1.2*vec3(1.1,1.2,.5)+uAmb*.42+uSunC*.030*vec3(.9,1.1,.6)*(1.-uNight));}`;
export function leafMat(T: Tex, key: string, sw: number, fl: number, dith: string, tint = 0xffffff, rough = .72, gray = false) {
  const m = new THREE.MeshStandardMaterial({ map: T.foliage, side: THREE.DoubleSide, roughness: rough, color: tint });
  patch(m, { key: 'leaf' + key, vert: sway(sw, fl), frag: '#include <map_fragment>\n' + LEAF + (gray ? 'diffuseColor.rgb=diffuse*(.35+1.3*dot(texture2D(map,vMapUv).rgb,vec3(.333)));' : '') + dith }); const b = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { b(s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', TRANS + '\n#include <opaque_fragment>').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); }; return m;
}
export function std(T: Tex, n: string, key: string, o: THREE.MeshStandardMaterialParameters = {}, p: Parameters<typeof patch>[1] = {}) { return patch(new THREE.MeshStandardMaterial({ map: T[n + '_c'], normalMap: T[n + '_n'], roughness: .92, ...o }), { key: 'std' + key, ...p }); }
/** 三方向から貼る岩の材質 */
export function rockMat(T: Tex, key: string, sc: string, moss: number, o: THREE.MeshStandardMaterialParameters = {}, dith = '', local = false) { const pos = local ? 'vLP' : 'vWP';
  return patch(new THREE.MeshStandardMaterial({ roughness: .93, ...o }), { key: 'rock' + key, uni: { c_rock: { value: T.rock_c }, n_rock: { value: T.rock_n }, c_moss: { value: T.grass_c } }, vertHead: 'varying vec3 vWN;varying vec3 vLP;varying mat3 uNM;', vert: `{vec3 q=objectNormal;vLP=position;uNM=normalMatrix;
#ifdef USE_INSTANCING
q=mat3(instanceMatrix)*q;
#endif
vWN=${local ? 'objectNormal' : 'normalize(mat3(modelMatrix)*q)'};}`, fragHead: 'varying vec3 vWN;varying vec3 vLP;varying mat3 uNM;uniform sampler2D c_rock,n_rock,c_moss;vec3 tN;\n',
    frag: `{vec3 N=normalize(vWN),p=${pos}*${sc},w=pow(abs(N),vec3(5.));w/=w.x+w.y+w.z;vec3 c=texture2D(c_rock,p.zy).rgb*w.x+texture2D(c_rock,p.xz).rgb*w.y+texture2D(c_rock,p.xy).rgb*w.z;
 vec2 a=texture2D(n_rock,p.zy).xy*2.-1.,b=texture2D(n_rock,p.xz).xy*2.-1.,d=texture2D(n_rock,p.xy).xy*2.-1.;tN=vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(d.x,d.y,0.)*w.z;
 float m=smoothstep(.45,.85,N.y+(fbm(vWP.xz*1.3)-.5)*.9)*${moss.toFixed(2)}*smoothstep(1.2,3.,vWP.y);c=mix(c,texture2D(c_moss,vWP.xz*.8).rgb*vec3(.85,.95,.6),m*.85);c*=mix(1.,.62,1.-smoothstep(.0,.35,vWP.y));diffuseColor.rgb*=c;}${dith}`,
    normal: local ? 'normal=normalize(normal+uNM*tN*.8);' : 'normal=normalize(normal+(viewMatrix*vec4(tN*1.05,0.)).xyz);' });
}
function pine(seed: number) {
  const r = rng(seed), H = 13.5 + r() * 2, wood: G[] = [], leaf: G[] = [], lo: G[] = []; const cx = (y: number) => Math.sin(y * .3 + seed) * .10 * y / 6, tr: number[][] = []; for (let i = 0; i <= 9; i++) { const t = i / 9, y = t * H - .4; tr.push([cx(y), y, cx(y + 3), (.34 * (1 - t) ** .85 + .025) * (i ? 1 : 1.5)]); } wood.push(loft(tr, 9, 2, .42));
  for (let i = 0; i < 7; i++) { const y = 2 + r() * 2.6, a = r() * 6.28, L = .5 + r() * 1.1; wood.push(at(loft([[0, 0, 0, .035], [0, L, 0, .008]], 4, 1, .5), cx(y), y, 0, 0, a, 1.45 + r() * .3)); }
  const W = 15; for (let i = 0; i < W; i++) { const t = i / (W - 1), y = 3.0 + t * (H - 3.9), n = 6 - Math.floor(t * 2.5), L = (3.5 * (1 - t) ** .8 + .65) * (.85 + r() * .3); for (let k = 0; k < n; k++) { const a = k / n * 6.283 + i * 2.4 + r() * .5, tilt = 1.36 + .42 * (1 - t) - .55 * t + r() * .16; const mk = (roll: number, l: number, dst: G[]) => { const g = card(l * .74, l, A.pine, .55 * (1 - t) + .2, 2); g.applyMatrix4(new THREE.Matrix4().makeRotationY(roll)); dst.push(puff(at(g, cx(y), y, cx(y + 3), tilt, a, 0), cx(y), y - 1.2, 0, .35, .75)); }; mk(0, L, leaf); if (k % 2 === 0) mk(1.25, L * .85, leaf); } }
  for (const a of [0, 1.57]) leaf.push(puff(at(card(1.1, 1.9, A.pine), cx(H), H - 1.9, 0, 0, a, 0), 0, H - 3, 0)); return { wood: merge(wood), leaf: merge(leaf), H: H + .4, W: 7.6 };
}
function broad(seed: number) {
  const r = rng(seed), wood: G[] = [], leaf: G[] = [], H = 8.2 + r() * 1.5; wood.push(loft([[0, -.4, 0, .55], [.02, .3, 0, .34], [.12, 2, .05, .27], [.05, 3.6, .12, .22], [.2, 5.4, .1, .13], [.25, H - 1.2, .05, .03]], 9, 2, .42));
  const C: number[][] = []; for (let i = 0; i < 9; i++) { const a = i * 2.4 + r(), y = 2.7 + i * .36, L = 2.1 + r() * 1.1 - i * .1, e = [Math.cos(a) * L, y + .9 + r() * 1.2, Math.sin(a) * L]; wood.push(loft([[.1, y, .08, .10], [e[0] * .5, y + .6, e[2] * .5, .065], [e[0], e[1], e[2], .02]], 5, 1, .5)); C.push(e, [e[0] * .6, e[1] + .7, e[2] * .6]); } C.push([.2, H - 1, 0], [.5, H - 1.8, .6], [-.5, H - 1.9, -.5]);
  for (const c of C) for (let k = 0; k < 8; k++) { const s = 1.35 + r() * .7, g = card(s, s * 1.05, A.broad, .4, 1); at(g, c[0] + (r() - .5) * 1.5, c[1] + (r() - .5) * 1.1 - .5, c[2] + (r() - .5) * 1.5, r() * 2.2 - .6, r() * 6.28, r() * .8 - .4); leaf.push(puff(g, 0, H * .52, 0, .25, .85)); } return { wood: merge(wood), leaf: merge(leaf), H: H + .6, W: 8.4 };
}
export function rockGeo(seed: number, det = 4) { const N = noise2(seed), r = rng(seed), g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, cuts = [...Array(9)].map(() => new THREE.Vector3(r() - .5, r() - .4, r() - .5).normalize().multiplyScalar(.62 + r() * .25)), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const c of cuts) { const l = c.length(), d = v.dot(c) / l; if (d > l) v.addScaledVector(c, (l - d) / l * .85); } const n = N.fbm(v.x * 1.6 + v.z, v.y * 1.6 - v.z * .7, 4); v.multiplyScalar(1 + n * .22); p.setXYZ(i, v.x, v.y * .78, v.z); } const m = smoothN(g); return m; }
function smoothN(g: G) { const p = g.attributes.position, m = new Map<string, THREE.Vector3>(), k = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; g.computeVertexNormals(); const n = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { const q = m.get(k(i)) ?? m.set(k(i), new THREE.Vector3()).get(k(i))!; q.add(v.fromBufferAttribute(n, i)); } for (let i = 0; i < p.count; i++) { v.copy(m.get(k(i))!).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; }
const solid = (g: G, u: number, v: number) => { const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, u, v); return g; };
export const itemGeo = {
  stick: () => merge([loft([[-.5, .03, 0, .022], [-.2, .05, .04, .026], [.15, .04, -.02, .022], [.5, .06, .05, .012]], 6, 1, 1).rotateZ(0), at(loft([[0, 0, 0, .012], [.06, .2, 0, .005]], 5), .05, .05, 0, 1.1, .6, 0)]),
};
const FARN = 5200, TREEK = (n: WNode) => n.t === 'pine' ? n.v % 2 : n.t === 'broad' ? 2 + n.v % 2 : -1;
interface Grp { im: THREE.InstancedMesh[]; types: (n: WNode) => boolean; range: number; hide: number; min?: number }
export class Plants {
  group = new THREE.Group(); trees: { near: THREE.InstancedMesh[]; far: THREE.InstancedMesh; g: ReturnType<typeof pine>; m: THREE.Material[]; k: number }[] = []; grps: Grp[] = []; lx = 1e9; lz = 1e9; fx = 1e9; fz = 1e9; grass: THREE.Mesh; q: QCfg; sim: Sim; falls: { o: THREE.Group; t: number; ax: THREE.Vector3 }[] = []; shakes = new Map<number, number>();
  constructor(sim: Sim, T: Tex, q: QCfg, gl: THREE.WebGLRenderer) {
    this.q = q; this.sim = sim; const N0 = (q.tree - 7).toFixed(1), N1 = q.tree.toFixed(1), dn = DITHER(N0, N1, false), df = DITHER(N0, N1, true);
    const bark = std(T, 'bark', 'bark' + q.tree, {}, { vert: sway(.00022, 0), frag: '#include <map_fragment>\n' + dn }), leaf = leafMat(T, 'tree' + q.tree, .00022, .018, dn); (leaf as any).envMapIntensity = 0;
    const dep = patchDepth(T, sway(.00022, .018)), depW = patchDepth(T, sway(.00022, 0), false);
    [pine(3), pine(11), broad(5), broad(9)].forEach((g, k) => {
      const cap = Math.ceil(q.tree * q.tree * .045), a = new THREE.InstancedMesh(g.wood, bark, cap), b = new THREE.InstancedMesh(g.leaf, leaf, cap); a.castShadow = b.castShadow = true; a.receiveShadow = b.receiveShadow = true; b.customDepthMaterial = dep; a.customDepthMaterial = depW;
      const far = new THREE.InstancedMesh(farGeo(g.W, g.H), farMat(bake(gl, g, T), df, q.tree), FARN); for (const m of [a, b, far]) { m.frustumCulled = false; this.group.add(m); } this.trees.push({ near: [a, b], far, g, m: [bark, leaf], k });
    });
    const rm = rockMat(T, 'b', '.42', .9), woodM = std(T, 'bark', 'plain', { roughness: .95 }), lm = leafMat(T, 'low', .012, .006, ''), dry = leafMat(T, 'dry', .03, 0, '', 0xfff2d0); const add = (types: Grp['types'], range: number, hide: number, parts: [G, THREE.Material, boolean?][], cap = 400) => { const im = parts.map(([g, m, c]) => { const i = new THREE.InstancedMesh(g, m, cap); i.castShadow = !!c; i.receiveShadow = true; i.frustumCulled = false; if (c && m instanceof THREE.MeshStandardMaterial && m.map === T.foliage) i.customDepthMaterial = patchDepth(T, ''); this.group.add(i); return i; }); this.grps.push({ im, types, range, hide }); };
    void rm; const BM = [1, 2].map(k => std(T, 'bould' + k, 'bould', { roughness: .9 }, { fragHead: 'uniform sampler2D c_moss;', uni: { c_moss: { value: T.grass_c } }, frag: '#include <map_fragment>\n{float u=normalize((vec4(normalize(vNormal),0.)*viewMatrix).xyz).y;float m=smoothstep(.5,.95,u+(fbm(vWP.xz*1.7)-.5)*1.1)*smoothstep(2.,4.,vWP.y)*.8;diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(c_moss,vWP.xz*.7).rgb*vec3(.8,.9,.6),m);diffuseColor.rgb*=mix(1.,.55,1.-smoothstep(0.,.4,vWP.y));}' })); for (let v = 0; v < 2; v++) { const t = (n: WNode) => n.t === 'boulder' && n.v % 2 === v; add(t, 38, 0, [[scanRock('bould' + (v + 1)), BM[v], true]], 80); add(t, 170, 0, [[scanRock('bould' + (v + 1) + 'L'), BM[v]]], 300); this.grps[this.grps.length - 1].min = 38; }
    const I = q.item; add(n => n.t === 'stick', I, 0, [[itemGeo.stick(), woodM, true]]); for (let v = 0; v < 2; v++) add(n => n.t === 'stone' && n.v % 2 === v, I, 0, [[rockGeo(40 + v, 2).scale(.15, .13, .13).translate(0, .05, 0), rockMat(T, 's', '2.2', 0, { color: 0xd8d4cc }), true]]);
    const tuft = (uv: any, w: number, h: number) => merge([0, 1.05, 2.1].map(a => puff(at(card(w, h, uv, .12), Math.cos(a) * .05, -.03, Math.sin(a) * .05, .06, a), 0, -.6, 0, .6, .5)));
    add(n => n.t === 'tall', I, 0, [[merge([tuft(A.dry, 1.0, 1.15), at(tuft(A.dry, .8, .95), .28, 0, .2, 0, .5), at(tuft(A.grass, .8, .8), -.25, 0, .1, 0, 1)]), dry, true]]);
    const R = rng(8), bl: G[] = [], be: G[] = []; for (let i = 0; i < 22; i++) { const a = R() * 6.28, g = card(.72, .78, A.broad, .3, 1); at(g, Math.cos(a) * R() * .35, R() * .35, Math.sin(a) * R() * .35, .2 + R() * .9, a, 0); bl.push(puff(g, 0, .1, 0, .3, .8)); } for (let i = 0; i < 34; i++) { const a = R() * 6.28, q2 = R(); be.push(at(new THREE.SphereGeometry(.026, 6, 5), Math.cos(a) * (.3 + q2 * .3), .35 + R() * .55 - q2 * .15, Math.sin(a) * (.3 + q2 * .3))); }
    add(n => n.t === 'berry', I + 15, 1, [[merge(bl), lm, true], [merge(be), patch(new THREE.MeshStandardMaterial({ color: 0x9c0d12, roughness: .25 }), { key: 'plain' })]]);
    const mg: G[] = []; for (const [x, z, s] of [[0, 0, 1], [.11, .05, .7], [-.06, .1, .55]]) { const p = [[0, 0], [.022, 0], [.018, .07], [.02, .09], [.075, .085], [.07, .11], [.045, .135], [0, .148]].map(a => new THREE.Vector2(a[0], a[1])); mg.push(at(new THREE.LatheGeometry(p, 12), x, 0, z, 0, 0, 0, s * 1.5)); } add(n => n.t === 'mush', I, 0, [[merge(mg), std(T, 'sand', 'mush', { color: 0xc98a5a, roughness: .6 }), true]]);
    add(n => n.t === 'wild', I + 6, 0, [[merge([tuft(A.grass, .55, .5), at(tuft(A.broad, .5, .55), .05, .02, 0, 0, .6), at(tuft(A.broad, .42, .45), -.12, 0, .1, 0, 2)]), lm, true]]);
    const sh = new THREE.SphereGeometry(.1, 20, 8, 0, 6.28, 0, 1.6), sp = sh.attributes.position; for (let i = 0; i < sp.count; i++) { const a = Math.atan2(sp.getZ(i), sp.getX(i)), k = 1 + .07 * Math.cos(a * 14); sp.setXYZ(i, sp.getX(i) * k, sp.getY(i) * .45, sp.getZ(i) * k * .85); } sh.computeVertexNormals(); add(n => n.t === 'shell', I, 0, [[sh, patch(new THREE.MeshStandardMaterial({ color: 0xe9d6c2, roughness: .35 }), { key: 'plain' }), true]]);
    this.grass = this.makeGrass(T, q); this.group.add(this.grass);
  }
  makeGrass(T: Tex, q: QCfg) {
    const L = q.gl * 2, n = q.grass, r = rng(99), g = new THREE.InstancedBufferGeometry(), b = merge((q.detail ? [0, 2.1, 4.2] : [0, 1.7]).map(a => at(card(1, 1, [0, 0, 1, 1], 0, 2), 0, 0, 0, 0, a))); g.setAttribute('position', b.attributes.position); g.setAttribute('normal', b.attributes.normal); g.setAttribute('uv', b.attributes.uv); const o = new Float32Array(n * 4); for (let i = 0; i < n; i++) { o[i * 4] = r() * L; o[i * 4 + 1] = r() * L; o[i * 4 + 2] = r(); o[i * 4 + 3] = r(); } g.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
    const m = leafMat(T, 'grass' + q.gl, 0, 0, '', 0xffffff, .85), base = m.onBeforeCompile; m.customProgramCacheKey = () => 'grass' + q.gl; m.onBeforeCompile = (s, R) => { base(s, R); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aO;varying vec3 vTint;uniform sampler2D uMask;' + HUV + 'float gh(vec2 p){return fract(sin(dot(floor(p*4.),vec2(12.98,78.23)))*43758.5);}float gvn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1.,0.)),f.x),mix(gh(i+vec2(0.,1.)),gh(i+vec2(1.,1.)),f.x),f.y);}')
      .replace('#include <uv_vertex>', '').replace('#include <begin_vertex>', `const float L=${L.toFixed(1)};vec2 w=mod(aO.xy-uCam.xz,L)-L*.5;vec2 P=w+uCam.xz;vec4 la=land(P);float dist=length(w)/(L*.5);float pt=gvn(P*.16);
 float forest=la.g;float ferny=step(.28,forest)*step(aO.z,.16+.2*pt);float dens=ferny>.5?1.:(1.-smoothstep(.25,.7,forest)*.82)*(.35+pt*.95);float ok=step(aO.w,dens)*step(1.75+pt*.7,la.r)*step(la.b,.62)*step(texture2D(uMask,P/128.).r,.5);float dryk=step(aO.z*1.1,pt*.55)*(1.-ferny);
 float sc=ok*(1.-smoothstep(.72,1.,dist));float hgt=ferny>.5?.42+aO.w*.36:(.28+.5*fract(aO.z*7.)*(.5+pt));float wid=ferny>.5?.50+aO.w*.35:.55+.4*fract(aO.z*13.);
 float an=aO.z*61.;float ca=cos(an),sa=sin(an);vec3 q=position;if(ferny>.5)q+=normal*(.35*q.y+.55*q.y*q.y)-vec3(0.,.28*q.y*q.y,0.);else q+=normal*.16*q.y*q.y;q=vec3(q.x*wid,q.y*hgt,q.z*hgt);q.xz=mat2(ca,-sa,sa,ca)*q.xz;float gust=sin(uT*1.6+P.x*.22+P.y*.17)+.6*sin(uT*3.7+P.x*.9);q.x+=gust*.07*uWind*q.y*position.y;q*=sc;
 vec3 transformed=vec3(P.x,la.r-.04,P.y)+q;vec2 tl=ferny>.5?vec2(.75,.5):dryk>.5?vec2(.75,0.):vec2(.5,0.);vMapUv=tl+vec2(uv.x*.25,uv.y*.5);vTint=vec3(.75+.4*pt)*mix(.55,1.,smoothstep(0.,.6,position.y))*(ferny>.5?vec3(.62,.60,.55):vec3(1.05,1.,.8));vNormal=normalize((viewMatrix*vec4(normalize(vec3(sa*.25,1.,ca*.25)),0.)).xyz);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace(LEAF, LEAF + 'diffuseColor.rgb*=vTint;'); };
    const o2 = new THREE.Mesh(g, m); o2.frustumCulled = false; o2.receiveShadow = true; return o2;
  }
  /** 位置が変わったとき、または物が減ったときに並べ直す */
  refresh(x: number, z: number, force = false) {
    if (!force && Math.hypot(x - this.lx, z - this.lz) < 3) return; this.lx = x; this.lz = z; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), S = this.sim; const set = (n: WNode, dy: number, tilt = 0) => { const k = this.shakes.get(n.id) ?? 0; e.set(tilt * Math.sin(n.r * 7) + k, n.r, tilt * Math.cos(n.r * 5)); m.compose(p.set(n.x, n.y + dy, n.z), q.setFromEuler(e), s.setScalar(n.s)); return m; };
    const R = this.q.tree, W = S.w, far = force || Math.hypot(x - this.fx, z - this.fz) > 14; for (const i of [...this.trees.flatMap(t => t.near), ...this.grps.flatMap(g => g.im)]) i.count = 0;
    near(W, x, z, R + 3, n => { const k = TREEK(n); if (k < 0 || !S.alive(n)) return; const t = this.trees[k], a = t.near[0].count; if (a >= t.near[0].instanceMatrix.count) return; set(n, 0, .035); for (const i of t.near) { i.setMatrixAt(a, m); i.count = a + 1; } });
    if (far) { this.fx = x; this.fz = z; for (const t of this.trees) t.far.count = 0; near(W, x, z, this.q.far, (n, d) => { if (d < R - 14) return; const k = TREEK(n); if (k < 0 || !S.alive(n)) return; const f = this.trees[k].far; if (f.count >= FARN) return; set(n, 0); f.setMatrixAt(f.count++, m); }); for (const t of this.trees) t.far.instanceMatrix.needsUpdate = true; }
    const rg = Math.max(...this.grps.map(g => g.range)); near(W, x, z, rg, (n, d) => { if (TREEK(n) >= 0) return; for (const g of this.grps) { if (d > g.range || g.min && d <= g.min || !g.types(n)) continue; const ok = S.alive(n), c = g.im[0].count; if (!ok && !g.hide || c >= g.im[0].instanceMatrix.count) continue; set(n, n.t === 'boulder' ? n.s * .12 : 0, n.t === 'boulder' ? .25 : 0); g.im[0].setMatrixAt(c, m); if (g.im[1]) { if (!ok) m.scale(p.set(0, 0, 0)); g.im[1].setMatrixAt(c, m); } for (const i of g.im) i.count = c + 1; } });
    for (const i of [...this.trees.flatMap(t => t.near), ...this.grps.flatMap(g => g.im)]) i.instanceMatrix.needsUpdate = true;
  }
  fell(id: number, dx: number, dz: number) { const n = this.sim.w.nodes[id - 1], t = this.trees[TREEK(n)]; if (!t) return; const o = new THREE.Group(), i = new THREE.Group(); t.near.forEach((m, k) => { const x = new THREE.Mesh(m.geometry, t.m[k]); x.castShadow = true; i.add(x); }); i.rotation.y = n.r; i.scale.setScalar(n.s); o.add(i); o.position.set(n.x, n.y, n.z); this.group.add(o); const l = Math.hypot(dx, dz) || 1; this.falls.push({ o, t: 0, ax: new THREE.Vector3(dz / l, 0, -dx / l) }); }
  tick(dt: number) { for (const f of this.falls) { f.t += dt; const a = Math.min(1.5, .04 * f.t + .62 * f.t ** 3.1); f.o.quaternion.setFromAxisAngle(f.ax, a); if (f.t > 4) f.o.position.y -= dt * .6; if (f.t > 8) this.group.remove(f.o); } this.falls = this.falls.filter(f => f.t <= 8); }
}
function patchDepth(T: Tex, vert: string, leaf = true) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leaf ? T.foliage : null, alphaTest: leaf ? .4 : 0, side: THREE.DoubleSide }); m.onBeforeCompile = (s: any) => { Object.assign(s.uniforms, U); s.vertexShader = 'uniform float uT,uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vert.replace('transformed+=normal*', 'transformed+=vec3(0.,1.,0.)*')); }; m.customProgramCacheKey = () => 'dep' + vert.length + leaf; return m; }
// ---- 遠くの木は、一度描いた絵を立てて見せる
function farGeo(W: number, H: number) { const g = new THREE.PlaneGeometry(W, H); g.translate(0, H / 2 - .4, 0); return g; }
function bake(gl: THREE.WebGLRenderer, t: ReturnType<typeof pine>, T: Tex) {
  const rt = new THREE.WebGLRenderTarget(256, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4, type: THREE.HalfFloatType }), s = new THREE.Scene(), c = new THREE.OrthographicCamera(-t.W / 2, t.W / 2, t.H - .4, -.4, -20, 20);
  s.add(new THREE.Mesh(t.wood, new THREE.MeshBasicMaterial({ map: T.bark_c }))); const lm = new THREE.MeshBasicMaterial({ map: T.foliage, alphaTest: .35, side: THREE.DoubleSide }); lm.onBeforeCompile = (q: any) => { q.vertexShader = 'varying vec3 vP;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;'); q.fragmentShader = 'varying vec3 vP;\n' + q.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\ndiffuseColor.rgb*=.65+.75*smoothstep(0.,${(t.W * .4).toFixed(2)},length(vP.xz))+.15*smoothstep(0.,${t.H.toFixed(1)},vP.y);`); }; s.add(new THREE.Mesh(t.leaf, lm));
  const cc = new THREE.Color(); gl.getClearColor(cc); const ca = gl.getClearAlpha(); gl.setClearColor(0x0c1408, 0); gl.setRenderTarget(rt); gl.clear(); gl.render(s, c); gl.setRenderTarget(null); gl.setClearColor(cc, ca); return rt.texture;
}
function farMat(tex: THREE.Texture, dith: string, k: number) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: .9, side: THREE.DoubleSide }); return patch(m, { key: 'far' + k, vertHead: 'varying vec2 vQ;', fragHead: 'varying vec2 vQ;', vert: `{vec3 ip=instanceMatrix[3].xyz;vec2 d=normalize(uCam.xz-ip.xz);float s=length(instanceMatrix[0].xyz);mat3 R=mat3(instanceMatrix)/s;vec3 side=vec3(d.y,0.,-d.x);vQ=vec2(uv.x*2.-1.,uv.y);vec3 w=side*position.x+vec3(0.,position.y,0.);transformed=transpose(R)*w;vec3 n=normalize(side*vQ.x*1.1+vec3(d.x,.45,d.y)*(1.-.5*abs(vQ.x)));vNormal=normalize((viewMatrix*vec4(n,0.)).xyz);}`,
    frag: `#include <map_fragment>\ndiffuseColor.a=clamp((diffuseColor.a-.4)/max(fwidth(diffuseColor.a),.06)+.5,0.,1.);if(diffuseColor.a<.4)discard;diffuseColor.rgb/=max(texture2D(map,vMapUv).a,.4);${dith}`, normal: 'normal=normalize(vNormal);', amb: 'reflectedLight.indirectDiffuse*=.45+.55*vQ.y;reflectedLight.directDiffuse*=.5+.5*smoothstep(.1,.7,vQ.y);' }) as THREE.Material;
}
