// 描画の土台。共有の光と霧、空、最後の画面処理。
import * as THREE from 'three';
import { GN, FN, BN, NB, SIZE, CS, BS, HALF, type World } from '../sim/world.ts';
import { DAY, NIGHT } from '../sim/data.ts';
import { lerp, smooth, clamp } from '../sim/rng.ts';
export type Quality = 'low' | 'mid' | 'high';
export const Q = {
  low: { px: 1, shadow: 1024, sdist: 26, msaa: 0, grass: 7000, gl: 25, tree: 26, far: 210, item: 30, bloom: 1, rays: 0, aniso: 2, detail: 0 },
  mid: { px: 1, shadow: 2048, sdist: 36, msaa: 2, grass: 21000, gl: 38, tree: 46, far: 340, item: 42, bloom: 1, rays: 1, aniso: 4, detail: 1 },
  high: { px: 1.5, shadow: 3072, sdist: 48, msaa: 4, grass: 46000, gl: 52, tree: 72, far: 460, item: 55, bloom: 1, rays: 1, aniso: 8, detail: 1 },
};
export type QCfg = typeof Q.low;
const v3 = (a = 0, b = 0, c = 0) => new THREE.Vector3(a, b, c), u = <T>(value: T) => ({ value });
export const U = { uT: u(0), uSun: u(v3(0, 1, 0)), uSunC: u(v3(1, 1, 1)), uZen: u(v3()), uHor: u(v3()), uGlow: u(v3()), uAmb: u(v3()), uMoon: u(v3(0, 1, 0)), uNight: u(0), uFog: u(.004), uH: u<THREE.Texture | null>(null), uCam: u(v3()), uWind: u(1), uBeam: u(0), uHn: u(new THREE.Vector2(CS, GN)), uB1: u<THREE.Texture | null>(null), uB2: u<THREE.Texture | null>(null), uTint: u(v3(1, 1, 1)), uMask: u<THREE.Texture | null>(null), uSd: u(40) };
export const SKY = /* glsl */`
uniform float uT,uNight,uFog,uWind,uSd; uniform vec3 uTint,uSun,uSunC,uZen,uHor,uGlow,uAmb,uMoon,uCam;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}
vec3 skyBase(vec3 d){float h=clamp(d.y,0.,1.);vec3 c=mix(uHor,uZen,1.-pow(1.-h,3.2));float m=max(dot(d,uSun),0.);
 c+=uGlow*(pow(m,5.)*.35*(1.-h*.7)+pow(m,48.)*.5);c+=vec3(.05,.07,.11)*uNight*pow(max(dot(d,uMoon),0.),14.)*.5;return c;}
vec3 applyFog(vec3 c,vec3 wp){vec3 v=wp-uCam;float d=length(v);vec3 r=v/max(d,.001);float hy=exp(-max(min(uCam.y,wp.y),0.)*.07);
 float f=1.-exp(-d*uFog*(.35+.9*hy)-pow(d*uFog*.55,2.));vec3 fc=skyBase(normalize(vec3(r.x,max(r.y,.0)+.03,r.z)));return mix(c,fc*mix(vec3(1.),uTint,.35+.65*f),f);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
const WP = `vec4 wp_=vec4(transformed,1.);
#ifdef USE_INSTANCING
wp_=instanceMatrix*wp_;
#endif
vWP=(modelMatrix*wp_).xyz;`;
export const NRM = THREE.ShaderChunk.normal_fragment_maps.replace(/vec3 mapN = texture2D\( normalMap, vNormalMapUv \)\.xyz \* 2\.0 - 1\.0;/, 'vec3 mapN; mapN.xy = texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0; mapN.z = sqrt(max(0.,1.-dot(mapN.xy,mapN.xy)));');
type Sh = { vertexShader: string; fragmentShader: string; uniforms: any };
/** 霧と共有の値を、どの材質にも足す */
export function patch<T extends THREE.Material>(m: T, o: { vert?: string; vertHead?: string; frag?: string; fragHead?: string; normal?: string; key?: string; uni?: any; end?: string; amb?: string } = {}): T {
  m.onBeforeCompile = (s: Sh) => {
    Object.assign(s.uniforms, U, o.uni ?? {});
    s.vertexShader = 'varying vec3 vWP;uniform float uT,uWind;uniform vec3 uCam;\n' + (o.vertHead ?? '') + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vert ?? '')).replace('#include <project_vertex>', '#include <project_vertex>\n' + WP);
    s.fragmentShader = 'varying vec3 vWP;\n' + SKY + '\n' + (o.fragHead ?? '') + '\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', o.normal ?? NRM).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + (o.end ?? '') + 'gl_FragColor.rgb=applyFog(gl_FragColor.rgb,vWP);');
    if (o.frag) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', o.frag);
    if (o.amb) s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', o.amb);
  };
  m.customProgramCacheKey = () => o.key ?? 'base'; return m;
}
/** 高さと森の濃さ。half のときは 4m ごとに間引く */
export function heightTexture(w: World, half: boolean) {
  const st = half ? 2 : 1, n = half ? FN : GN, d = new Uint16Array(n * n * 2), f = THREE.DataUtils.toHalfFloat; for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 2) { const h = w.h[j * st * GN + i * st]; d[k] = h === -9 ? 0xc880 : f(h); const I = half ? i : i >> 1, J = half ? j : j >> 1; d[k + 1] = f(half || !(i & 1) && !(j & 1) ? w.forest[J * FN + I] : (w.forest[J * FN + I] + w.forest[Math.min(FN - 1, J + (j & 1)) * FN + Math.min(FN - 1, I + (i & 1))]) / 2); }
  U.uH.value?.dispose(); const t = new THREE.DataTexture(d, n, n, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uH.value = t; U.uHn.value.set(CS * st, n);
  const bt = (l: number[]) => { const q = new Uint8Array(BN * BN * 4); for (let k = 0; k < BN * BN; k++) l.forEach((b, i) => { q[k * 4 + i] = w.bw[k * NB + b] * 255; }); const t = new THREE.DataTexture(q, BN, BN, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }; U.uB1.value?.dispose(); U.uB2.value?.dispose(); U.uB1.value = bt([5, 8, 7, 2]); U.uB2.value = bt([9, 6, 4, 10]);
}
/** 草を生やさない所（畑、床、焚き火）。0.5m ごと、128m でくり返す */
const MN = 256, mask = new Uint8Array(MN * MN); const mt = new THREE.DataTexture(mask, MN, MN, THREE.RedFormat); mt.wrapS = mt.wrapT = THREE.RepeatWrapping; mt.magFilter = mt.minFilter = THREE.NearestFilter; U.uMask.value = mt; let mkey = '';
export function grassMask(l: { k: string; x: number; z: number; rot: number }[], x: number, z: number) { const key = `${l.length},${l[l.length - 1]?.x ?? 0},${Math.round(x / 12)},${Math.round(z / 12)}`; if (key === mkey) return; mkey = key; mask.fill(0); for (const s of l) { const r = s.k === 'field' ? .95 : s.k === 'floor' ? 1.75 : s.k === 'fire' ? .9 : s.k === 'bed' ? .8 : 0; if (!r || Math.abs(s.x - x) > 60 || Math.abs(s.z - z) > 60) continue; const c = Math.cos(s.rot), q = Math.sin(s.rot), R = r * 1.42; for (let j = Math.floor((s.z - R) * 2); j <= (s.z + R) * 2; j++) for (let i = Math.floor((s.x - R) * 2); i <= (s.x + R) * 2; i++) { const dx = (i + .5) / 2 - s.x, dz = (j + .5) / 2 - s.z; if (Math.abs(dx * c - dz * q) < r && Math.abs(dx * q + dz * c) < r) mask[((j % MN + MN) % MN) * MN + (i % MN + MN) % MN] = 255; } } mt.needsUpdate = true; }
export const HUV = 'uniform sampler2D uH;uniform vec2 uHn;vec4 land(vec2 p){return vec4(texture2D(uH,(p/uHn.x+uHn.y*.5)/uHn.y).rg,0.,1.);}float steep(vec2 p){float e=uHn.x;return length(vec2(land(p+vec2(e,0.)).r-land(p-vec2(e,0.)).r,land(p+vec2(0.,e)).r-land(p-vec2(0.,e)).r))/(2.*e);}';
/** 土地の色分け。b1 = 雪山, 砂漠, 火山, 沼　b2 = 紅葉, 赤い谷, 高原, 黒い丘 */
export const BUV = `uniform sampler2D uB1,uB2;vec2 buv(vec2 p){return ((p+${HALF}.)/${BS}.+.5)/${BN}.;}`;
// ---- 時刻ごとの光の色
const K: [number, number[], number[], number[], number[], number[]][] = [ // 太陽の高さ, 天頂, 地平線, 太陽まわり, 直射光, 環境光
  [-.30, [.0035, .006, .015], [.007, .012, .024], [0, 0, 0], [.24, .34, .58], [.060, .084, .140]],
  [-.13, [.010, .017, .045], [.050, .042, .060], [.10, .03, .015], [.10, .14, .24], [.070, .082, .125]],
  [-.02, [.045, .075, .17], [.40, .20, .13], [.95, .34, .09], [.0, .0, .0], [.13, .13, .19]],
  [.06, [.10, .17, .34], [.72, .43, .26], [1.5, .68, .22], [2.5, 1.15, .42], [.26, .25, .31]],
  [.22, [.13, .27, .54], [.66, .62, .56], [1.0, .74, .42], [4.1, 2.95, 1.85], [.40, .44, .52]],
  [.8, [.11, .27, .62], [.50, .63, .78], [.65, .6, .5], [5.0, 4.5, 3.75], [.46, .55, .68]],
];
export const light = { e: 0, expo: 1, dir: v3(), int: 0 };
/** いまいる土地の空気の色と、霧の濃さ */
export const air = { tint: v3(1, 1, 1), fog: 0 };
export function setTime(tod: number, fogBoost = 0) {
  const day = tod < DAY, t = day ? tod / DAY : (tod - DAY) / NIGHT, e = day ? Math.sin(Math.PI * t) * .8 : -Math.sin(Math.PI * t) * .5, a = day ? lerp(-.3, Math.PI + .3, t) : lerp(Math.PI + .3, 2 * Math.PI - .3, t);
  light.e = e; const c = Math.sqrt(1 - e * e); U.uSun.value.set(Math.cos(a) * c, e, -.45 * c * (day ? 1 : .6)).normalize(); const me = .12 + Math.sin(Math.PI * clamp(day ? 0 : t, 0, 1)) * .62, ma = lerp(-.4, Math.PI + .2, t); U.uMoon.value.set(Math.cos(ma), me, .5).normalize();
  let i = 0; while (i < K.length - 2 && e > K[i + 1][0]) i++; const k = clamp((e - K[i][0]) / (K[i + 1][0] - K[i][0]), 0, 1), m = (j: 1 | 2 | 3 | 4 | 5, o: THREE.Vector3) => o.set(lerp(K[i][j][0], K[i + 1][j][0], k), lerp(K[i][j][1], K[i + 1][j][1], k), lerp(K[i][j][2], K[i + 1][j][2], k));
  m(1, U.uZen.value); m(2, U.uHor.value); m(3, U.uGlow.value); m(4, U.uSunC.value); m(5, U.uAmb.value);
  U.uNight.value = 1 - smooth(-.2, -.02, e); light.dir.copy(e > -.02 ? U.uSun.value : U.uMoon.value); if (e > -.02) light.dir.y = Math.max(light.dir.y, .06);
  light.expo = lerp(.78, 1.75, U.uNight.value); U.uFog.value = lerp(.0011, .0075, U.uNight.value) + .0035 * (1 - smooth(0, .3, Math.abs(e - .02))) + fogBoost + air.fog; U.uTint.value.copy(air.tint);
}
export function makeSky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U as any, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKY + /* glsl */`varying vec3 vD;
void main(){vec3 d=normalize(vD);vec3 c=skyBase(d);float m=dot(d,uSun);
 vec2 sp=vec2(atan(d.z,d.x)*60.,d.y*62.);vec2 id=floor(sp);float st=h21(id);vec2 o=fract(sp)-.5-(vec2(h21(id+3.),h21(id+7.))-.5)*.7;
 float star=step(.90,st)*smoothstep(.10,.0,length(o))*(.25+1.6*pow(h21(id+11.),6.))*(.75+.25*sin(uT*2.+st*99.));
 float mw=fbm(d.xz*3.+d.y*2.)*smoothstep(.45,.0,abs(d.x*.6+d.z*.5-d.y*.35));float dd=1.;
 float cl=0.;vec3 cc=vec3(0.);if(d.y>.005){vec2 p=d.xz/(d.y+.14)*1.15+uT*.0035;float q=fbm(p+fbm(p*1.7+uT*.004)*.55);float den=smoothstep(.46,.82,q);
  float q2=fbm(p+uSun.xz*.22+.5*fbm(p*1.7));float lit=clamp(1.15-(q2-.38)*2.1,.12,1.);
  cc=uHor*.62+uAmb*.55+uSunC*(.055+.16*pow(max(m,0.),6.))*lit*(.35+.65*lit)+uGlow*.25*pow(max(m,0.),3.)*lit;cc*=mix(.6,1.05,lit);cl=den*smoothstep(.005,.16,d.y)*.92;}
 c+=(star*vec3(.8,.9,1.)*.55+mw*vec3(.018,.02,.032))*uNight*smoothstep(.02,.25,d.y);
 float md=dot(d,uMoon);c+=uNight*vec3(1.3,1.35,1.4)*smoothstep(.99955,.99968,md)*(.55+.45*fbm(d.xy*130.));
 c+=uSunC*smoothstep(.99955,.99985,m)*9.*step(0.,d.y+.01);c=mix(c,cc,cl);c*=mix(vec3(1.),uTint,1.-.55*smoothstep(.05,.6,d.y));gl_FragColor=vec4(c,1.);}` });
  const o = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), m); o.frustumCulled = false; o.renderOrder = -10; return o;
}
// ---- 最後の画面処理
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  rt!: THREE.WebGLRenderTarget; a!: THREE.WebGLRenderTarget; b!: THREE.WebGLRenderTarget; c!: THREE.WebGLRenderTarget; d!: THREE.WebGLRenderTarget; cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); sc = new THREE.Scene(); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); r: THREE.WebGLRenderer; cfg!: QCfg;
  mk = (f: string, un: any) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 v;uniform sampler2D t;uniform vec2 px;' + f, uniforms: { t: u(null), px: u(new THREE.Vector2()), ...un }, depthTest: false, depthWrite: false });
  down = this.mk('void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i/2)*2.-1.,float(i-2*(i/2))*2.-1.);c+=min(texture2D(t,v+o*px).rgb,vec3(14.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.55,2.2,l),1.);}', {});
  blur = this.mk('uniform vec2 dir;void main(){vec3 c=texture2D(t,v).rgb*.2;for(int i=1;i<6;i++){float w=.4*exp(-float(i*i)/11.)*.52;vec2 o=dir*px*(float(i)*1.55);c+=(texture2D(t,v+o).rgb+texture2D(t,v-o).rgb)*w;}gl_FragColor=vec4(c,1.);}', { dir: u(new THREE.Vector2()) });
  rays = this.mk('uniform vec2 s;uniform float k;void main(){vec3 c=vec3(0.);vec2 d=(s-v)*.055;vec2 p=v;float w=1.;for(int i=0;i<15;i++){c+=texture2D(t,clamp(p,0.,1.)).rgb*w;p+=d;w*=.93;}gl_FragColor=vec4(c*.075*k,1.);}', { s: u(new THREE.Vector2()), k: u(0) });
  out = this.mk(`uniform sampler2D b1,b2,ry;uniform float ex,hurt,cold,hot,time,fade,night;
vec3 aces(vec3 x){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(b*x,0.,1.);}
void main(){vec3 c=texture2D(t,v).rgb;c+=texture2D(b1,v).rgb*.16+texture2D(b2,v).rgb*.22+texture2D(ry,v).rgb;c*=ex;
 float l=dot(c,vec3(.2126,.7152,.0722));c=mix(c,vec3(l)*vec3(.72,.92,1.25),night*.42*smoothstep(.28,.0,l));c=aces(c*1.18);
 vec2 q=v-.5;float vg=1.-dot(q,q)*.72;c*=vg;c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.1,.18,.12),hurt*smoothstep(.12,.62,length(q))*.85);
 c=mix(c,vec3(.62,.75,.86)*(.35+.4*dot(c,vec3(.4))),cold*smoothstep(.30,.75,length(q))*.6);c=mix(c,c*vec3(1.15,.72,.42)+vec3(.16,.05,.0),hot*smoothstep(.18,.75,length(q))*(.75+.25*sin(time*6.)));
 c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.22);float n=fract(sin(dot(v*vec2(913.1,571.7)+time,vec2(12.9898,78.233)))*43758.5453);c+=(n-.5)*.018;gl_FragColor=vec4(c*fade,1.);}`, { b1: u(null), b2: u(null), ry: u(null), ex: u(1), hurt: u(0), cold: u(0), hot: u(0), time: u(0), fade: u(1), night: u(0) });
  constructor(r: THREE.WebGLRenderer) { this.r = r; this.sc.add(this.quad); this.quad.frustumCulled = false; }
  size(w: number, h: number, cfg: QCfg) {
    this.cfg = cfg; for (const x of [this.rt, this.a, this.b, this.c, this.d]) x?.dispose(); const o = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: cfg.msaa }); const W = Math.max(2, w >> 2), H = Math.max(2, h >> 2);[this.a, this.b] = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, o));[this.c, this.d] = [0, 1].map(() => new THREE.WebGLRenderTarget(W >> 2 || 1, H >> 2 || 1, o));
  }
  pass(m: THREE.ShaderMaterial, src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget | null) { m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); this.quad.material = m; this.r.setRenderTarget(dst); this.r.render(this.sc, this.cam); }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.r; r.setRenderTarget(this.rt); r.render(scene, cam); const o = this.out.uniforms, B = this.blur.uniforms;
    this.pass(this.down, this.rt, this.a); const s = U.uSun.value.clone().multiplyScalar(500).add(cam.position).project(cam), vis = this.cfg.rays && s.z < 1 && Math.abs(s.x) < 1.6 && Math.abs(s.y) < 1.6 && light.e > -.02;
    if (vis) { this.rays.uniforms.s.value.set(s.x * .5 + .5, s.y * .5 + .5); this.rays.uniforms.k.value = (1 - smooth(.8, 1.6, Math.max(Math.abs(s.x), Math.abs(s.y)))) * (1 - smooth(.25, .6, light.e) * .7) * .5; this.pass(this.rays, this.a, this.d); B.dir.value.set(1, 0); this.pass(this.blur, this.d, this.c); B.dir.value.set(0, 1); this.pass(this.blur, this.c, this.d); }
    else { r.setRenderTarget(this.d); r.clear(); }
    B.dir.value.set(1, 0); this.pass(this.blur, this.a, this.b); B.dir.value.set(0, 1); this.pass(this.blur, this.b, this.a);
    B.dir.value.set(2.5, 0); this.pass(this.blur, this.a, this.b); B.dir.value.set(0, 2.5); this.pass(this.blur, this.b, this.c);
    o.b1.value = this.a.texture; o.b2.value = this.c.texture; o.ry.value = this.d.texture; o.time.value = U.uT.value % 7; o.night.value = U.uNight.value; this.pass(this.out, this.rt, null);
  }
}
