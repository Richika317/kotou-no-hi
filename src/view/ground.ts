// 地面と海
import * as THREE from 'three';
import { U, SKY, HUV, patch, type QCfg } from './gfx.ts';
import { GN, CS, HALF, SNOW, type World } from '../sim/world.ts';
export type Tex = Record<string, THREE.Texture>;
const CH = 32, NC = (GN - 1) / CH, CW = CH * CS, ST = [1, 2, 4, 8], FAR = 12, SEE = 620;
interface Chunk { ci: number; cj: number; x: number; z: number; m: THREE.Mesh; g: (THREE.BufferGeometry | null)[]; lod: number; old: number }
/** 近くは細かい升目を必要になってから作り、遠くは島全体を粗い1枚で見せる */
export class Ground {
  group = new THREE.Group(); water: THREE.Mesh; w: World; mat: THREE.Material; idx = ST.map(st => index(CH / st)); ch = new Map<number, Chunk | null>(); lx = 1e9; lz = 1e9; T = 0;
  constructor(w: World, T: Tex, q: QCfg) { this.w = w; this.mat = groundMat(T, q, false); this.water = water(T); this.group.add(this.water, this.coarse(T, q)); }
  H(i: number, j: number) { return this.w.h[Math.min(GN - 1, Math.max(0, j)) * GN + Math.min(GN - 1, Math.max(0, i))]; }
  geo(ci: number, cj: number, l: number) {
    const st = ST[l], n = CH / st, pos: number[] = [], nor: number[] = [], fo: number[] = [], w = this.w, sk = -1.6 * (l + 1); const add = (i: number, j: number, dy: number) => { const I = ci * CH + i, J = cj * CH + j, dx = this.H(I - 1, J) - this.H(I + 1, J), dz = this.H(I, J - 1) - this.H(I, J + 1), L = Math.hypot(dx, 2 * CS, dz); pos.push(I * CS - HALF, this.H(I, J) + dy, J * CS - HALF); nor.push(dx / L, 2 * CS / L, dz / L); fo.push(w.forest[Math.min(GN - 1, J) * GN + Math.min(GN - 1, I)]); };
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) add(i * st, j * st, 0); for (const [f, t] of [[0, 0], [0, 1], [1, 0], [1, 1]]) for (let i = 0; i <= n; i++) f ? add(t * CH, i * st, sk) : add(i * st, t * CH, sk);
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); b.setAttribute('aF', new THREE.Float32BufferAttribute(fo, 1)); b.setIndex(this.idx[l]); b.computeBoundingSphere(); return b;
  }
  coarse(T: Tex, q: QCfg) {
    const n = (GN - 1) / FAR, N = n + 1, pos: number[] = [], nor: number[] = [], fo: number[] = [], ix: number[] = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const I = i * FAR, J = j * FAR; let h = 0, f = 0, c = 0; for (const a of [-3, 0, 3]) for (const b of [-3, 0, 3]) { h += this.H(I + a, J + b); f += this.w.forest[Math.min(GN - 1, Math.max(0, J + b)) * GN + Math.min(GN - 1, Math.max(0, I + a))]; c++; } const dx = this.H(I - 6, J) - this.H(I + 6, J), dz = this.H(I, J - 6) - this.H(I, J + 6), L = Math.hypot(dx, 12 * CS, dz); h /= c; f /= c; pos.push(I * CS - HALF, h + (h > 2 ? f * 7 : 0), J * CS - HALF); nor.push(dx / L, 12 * CS / L, dz / L); fo.push(f); if (i < n && j < n) { const k = j * N + i; ix.push(k, k + N, k + 1, k + 1, k + N, k + N + 1); } }
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); b.setAttribute('aF', new THREE.Float32BufferAttribute(fo, 1)); b.setIndex(ix); const m = new THREE.Mesh(b, groundMat(T, q, true)); m.frustumCulled = false; return m;
  }
  update(x: number, z: number) {
    this.water.position.x = Math.round(x / 10) * 10; this.water.position.z = Math.round(z / 10) * 10; this.T++; const first = this.lx === 1e9 || Math.hypot(x - this.lx, z - this.lz) > 200; this.lx = x; this.lz = z; let budget = first ? 1e9 : 2; const R = Math.ceil((SEE + CW) / CW), ci0 = Math.floor((x + HALF) / CW), cj0 = Math.floor((z + HALF) / CW);
    for (let r = 0; r <= R; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const ci = ci0 + di, cj = cj0 + dj; if (ci < 0 || cj < 0 || ci >= NC || cj >= NC) continue; const key = cj * NC + ci; let c = this.ch.get(key); if (c === null) continue; if (!c) { let any = false; for (let j = 0; j <= CH && !any; j += 4) for (let i = 0; i <= CH; i += 4) if (this.H(ci * CH + i, cj * CH + j) > -8.5) { any = true; break; } if (!any) { this.ch.set(key, null); continue; } const m = new THREE.Mesh(undefined, this.mat); m.receiveShadow = true; m.visible = false; c = { ci, cj, x: (ci + .5) * CW - HALF, z: (cj + .5) * CW - HALF, m, g: [null, null, null, null], lod: -1, old: 0 }; this.ch.set(key, c); this.group.add(m); }
      c.old = this.T; const d = Math.max(Math.abs(c.x - x), Math.abs(c.z - z)) - CW / 2; if (d > SEE) { c.m.visible = false; continue; } const l = d < 34 ? 0 : d < 110 ? 1 : d < 260 ? 2 : 3; if (l !== c.lod) { if (!c.g[l]) { if (budget <= 0 && c.lod >= 0) continue; budget--; c.g[l] = this.geo(ci, cj, l); } c.lod = l; c.m.geometry = c.g[l]!; } c.m.visible = true; }
    if (this.T % 300 === 0) for (const [k, c] of this.ch) if (c && this.T - c.old > 600) { c.g.forEach(g => g?.dispose()); c.m.removeFromParent(); this.ch.delete(k); }
  }
}
function index(n: number) {
  const o: number[] = [], a = n + 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * a + i; o.push(k, k + a, k + 1, k + 1, k + a, k + a + 1); }
  let s = a * a; const edge = [(i: number) => i, (i: number) => n * a + i, (i: number) => i * a, (i: number) => i * a + n];
  edge.forEach((e, q) => { for (let i = 0; i < n; i++) { const p = e(i), r = e(i + 1), u = s + i, v = s + i + 1; (q === 0 || q === 3) ? o.push(p, r, u, r, v, u) : o.push(p, u, r, r, u, v); } s += a; }); return o;
}
function groundMat(T: Tex, q: QCfg, far: boolean) {
  const uni: any = {}; for (const k of ['sand', 'forest', 'grass', 'rock']) { uni['c_' + k] = { value: T[k + '_c'] }; uni['n_' + k] = { value: T[k + '_n'] }; }
  const lay = (k: string, uv: string, sc: string) => `if(w_${k}>.01){vec2 q=${uv}*${sc};vec2 gx=dFdx(q),gy=dFdy(q);vec3 c=textureGrad(c_${k},q,gx,gy).rgb;vec2 q2=mat2(.8,.6,-.6,.8)*q*.31;c=mix(c,textureGrad(c_${k},q2,gx*.31,gy*.31).rgb,.38);vec3 n=textureGrad(n_${k},q,gx,gy).xyz;float W=w_${k}*(.25+n.z*1.5);alb+=c*W;nn+=(n.xy*2.-1.)*W;ws+=W;}`;
  return patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), {
    key: 'ground' + q.detail + far, uni, vertHead: 'attribute float aF;varying float vF;varying vec3 vWN;', vert: 'vF=aF;vWN=normal;',
    fragHead: 'varying float vF;varying vec3 vWN;uniform sampler2D c_sand,n_sand,c_forest,n_forest,c_grass,n_grass,c_rock,n_rock;vec2 gN;float gWet,gAO,gSnow;\n',
    frag: `{${far ? `if(max(abs(vWP.x-uCam.x),abs(vWP.z-uCam.z))<${(SEE - CW * .5).toFixed(1)})discard;` : ''}vec3 p=vWP;vec3 N=normalize(vWN);float sl=1.-N.y;float nz=fbm(p.xz*.09),nf=fbm(p.xz*.55+9.);
 float w_rock=smoothstep(.17,.30,sl+(nf-.5)*.16);float w_sand=(1.-smoothstep(1.5,2.5,p.y+(nf-.5)*1.6))*(1.-w_rock*.9);
 float w_forest=smoothstep(.12,.5,vF+(nf-.5)*.45)*(1.-w_sand)*(1.-w_rock);float w_grass=max(0.,1.-w_sand-w_forest-w_rock);
 vec3 alb=vec3(0.);vec2 nn=vec2(0.);float ws=1e-4;vec2 side=vec2(dot(p.xz,normalize(vec2(-N.z,N.x)+1e-4)),p.y);
 ${lay('sand', 'p.xz', '.30')}${lay('forest', 'p.xz', '.36')}${lay('grass', 'p.xz', '.42')}${lay('rock', '(sl>.3?side:p.xz)', '.17')}
 alb/=ws;nn/=ws;float mac=fbm(p.xz*.021+3.);alb*=.95+.6*mac;alb=mix(alb,alb*vec3(1.18,1.05,.72),w_grass*smoothstep(.45,.7,nz)*.7);
 alb*=mix(1.,.80,w_sand);${far ? 'alb=mix(alb,vec3(.030,.050,.020),smoothstep(.25,.7,vF)*.85);' : ''}{float hi=p.y+(nz-.5)*16.+(nf-.5)*6.;alb=mix(alb,alb*vec3(.95,.90,.78)+.02,smoothstep(34.,58.,hi)*w_grass*.7);gSnow=smoothstep(${SNOW - 8}.,${SNOW + 5}.,hi)*smoothstep(.50,.28,sl+(nf-.5)*.14);alb=mix(alb,vec3(.78,.83,.90),gSnow);nn*=1.-gSnow*.75;}gWet=1.-smoothstep(.12,.62,p.y+(nz-.5)*.4);alb*=mix(1.,.46,gWet);gN=nn*1.15;gAO=1.-vF*.42;diffuseColor.rgb=alb;}`,
    normal: 'normal=normalize(normal+(viewMatrix*vec4(gN.x,0.,gN.y,0.)).xyz);roughnessFactor=mix(mix(.96,.30,gWet),.62,gSnow);',
    amb: 'reflectedLight.indirectDiffuse*=gAO;{float far=smoothstep(uSd*.75,uSd,length(vWP-uCam));reflectedLight.directDiffuse*=1.-far*smoothstep(.15,.7,vF)*.72;}',
  }) as THREE.Material;
}

function water(T: Tex) {
  const g = new THREE.CircleGeometry(5200, 128, 0); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uN: { value: T.water_n } } as any, vertexShader: 'varying vec3 vWP;void main(){vec4 p=modelMatrix*vec4(position,1.);vWP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: SKY + HUV + /* glsl */`varying vec3 vWP;uniform sampler2D uN;
void main(){vec2 p=vWP.xz;float o=max(abs(p.x),abs(p.y));float h=o<${HALF - 2}.?land(p).r:-9.;float nz=vn(p*.12);float tide=.10*sin(uT*.75+nz*5.)+.05*sin(uT*1.7+p.x*.2);float d=tide-h;if(d<0.)discard;
 vec3 V=uCam-vWP;float dist=length(V);V/=dist;float lod=1./(1.+dist*.018);
 vec2 n=(texture2D(uN,p*.11+uT*vec2(.016,.011)).xy-.5)+(texture2D(uN,p.yx*.047-uT*vec2(.009,.013)).xy-.5)*1.1+(texture2D(uN,p*.43+uT*vec2(-.03,.02)).xy-.5)*.5*lod;
 n*=(.34+.35*lod)*smoothstep(0.,1.2,d+.25);vec3 N=normalize(vec3(n.x,1.,n.y));float f=.02+.98*pow(clamp(1.-dot(N,V),0.,1.),5.);f=min(f,.85);
 vec3 R=reflect(-V,N);R.y=abs(R.y);vec3 sky=skyBase(normalize(R+vec3(0.,.02,0.)));
 float lum=dot(uAmb,vec3(.4))+dot(uSunC,vec3(.10))*max(uSun.y,uNight*.2);vec3 deep=mix(vec3(.16,.42,.40),vec3(.008,.055,.085),1.-exp(-d*.62))*lum;
 vec3 L=uNight>.6?uMoon:uSun;vec3 H=normalize(L+V);float s=pow(max(dot(N,H),0.),mix(90.,420.,lod));vec3 c=mix(deep,sky,f)+uSunC*s*(uNight>.6?3.:5.)*(.15+f*2.);
 float a=mix(clamp(1.-exp(-d*1.15),.0,1.),1.,f);
 float fw=vn(p*1.6+uT*.25)*.55+vn(p*5.1-uT*.4)*.45;float foam=smoothstep(.16,.0,d)*smoothstep(.25,.6,fw+.15)+smoothstep(.62,.86,sin(d*5.2+uT*.85+nz*7.)*.5+.5)*smoothstep(1.5,.2,d)*smoothstep(.44,.72,fw);
 c=mix(c,vec3(.92,.96,.98)*(uAmb*1.15+uSunC*.17*max(uSun.y+.1,0.)+uSunC*uNight*.3),clamp(foam,0.,.92));a=max(a,clamp(foam,0.,.9));a*=smoothstep(0.,.05,d);
 gl_FragColor=vec4(applyFog(c,vWP),a);}` });
  const o = new THREE.Mesh(g, m); o.renderOrder = 2; o.frustumCulled = false; return o;
}
