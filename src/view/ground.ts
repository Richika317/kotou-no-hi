// 地面と海
import * as THREE from 'three';
import { U, SKY, HUV, patch, type QCfg } from './gfx.ts';
import { GN, SIZE, HALF, type World } from '../sim/world.ts';
export type Tex = Record<string, THREE.Texture>;
const CH = 32, NC = SIZE / CH;
export class Ground {
  group = new THREE.Group(); chunks: { x: number; z: number; m: THREE.Mesh; g: THREE.BufferGeometry[]; lod: number }[] = []; water: THREE.Mesh;
  constructor(w: World, T: Tex, q: QCfg) {
    const mat = groundMat(T, q), idx = [1, 2, 4].map(st => index(CH / st));
    const H = (i: number, j: number) => w.h[Math.min(GN - 1, Math.max(0, j)) * GN + Math.min(GN - 1, Math.max(0, i))];
    for (let cj = 0; cj < NC; cj++) for (let ci = 0; ci < NC; ci++) {
      let any = false; for (let j = 0; j <= CH && !any; j += 4) for (let i = 0; i <= CH; i += 4) if (H(ci * CH + i, cj * CH + j) > -8.5) { any = true; break; } if (!any) continue;
      const g = [1, 2, 4].map((st, l) => {
        const n = CH / st, pos: number[] = [], nor: number[] = [], fo: number[] = []; const add = (i: number, j: number, dy: number) => { const I = ci * CH + i, J = cj * CH + j, dx = H(I - 1, J) - H(I + 1, J), dz = H(I, J - 1) - H(I, J + 1), L = Math.hypot(dx, 2, dz); pos.push(I - HALF, H(I, J) + dy, J - HALF); nor.push(dx / L, 2 / L, dz / L); fo.push(w.forest[Math.min(GN - 1, J) * GN + Math.min(GN - 1, I)]); };
        for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) add(i * st, j * st, 0);
        for (const [f, t] of [[0, 0], [0, 1], [1, 0], [1, 1]]) for (let i = 0; i <= n; i++) f ? add(t * CH, i * st, -1.6) : add(i * st, t * CH, -1.6);
        const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); b.setAttribute('aF', new THREE.Float32BufferAttribute(fo, 1)); b.setIndex(idx[l]); b.computeBoundingSphere(); return b;
      });
      const m = new THREE.Mesh(g[2], mat); m.receiveShadow = true; this.group.add(m); this.chunks.push({ x: ci * CH + CH / 2 - HALF, z: cj * CH + CH / 2 - HALF, m, g, lod: 2 });
    }
    this.water = water(T); this.group.add(this.water);
  }
  update(x: number, z: number) { for (const c of this.chunks) { const d = Math.max(Math.abs(c.x - x), Math.abs(c.z - z)), l = d < 50 ? 0 : d < 115 ? 1 : 2; if (l !== c.lod) { c.lod = l; c.m.geometry = c.g[l]; } } this.water.position.x = Math.round(x / 10) * 10; this.water.position.z = Math.round(z / 10) * 10; }
}
function index(n: number) {
  const o: number[] = [], a = n + 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * a + i; o.push(k, k + a, k + 1, k + 1, k + a, k + a + 1); }
  let s = a * a; const edge = [(i: number) => i, (i: number) => n * a + i, (i: number) => i * a, (i: number) => i * a + n];
  edge.forEach((e, q) => { for (let i = 0; i < n; i++) { const p = e(i), r = e(i + 1), u = s + i, v = s + i + 1; (q === 0 || q === 3) ? o.push(p, r, u, r, v, u) : o.push(p, u, r, r, u, v); } s += a; }); return o;
}
function groundMat(T: Tex, q: QCfg) {
  const uni: any = {}; for (const k of ['sand', 'forest', 'grass', 'rock']) { uni['c_' + k] = { value: T[k + '_c'] }; uni['n_' + k] = { value: T[k + '_n'] }; }
  const lay = (k: string, uv: string, sc: string) => `if(w_${k}>.01){vec2 q=${uv}*${sc};vec2 gx=dFdx(q),gy=dFdy(q);vec3 c=textureGrad(c_${k},q,gx,gy).rgb;vec2 q2=mat2(.8,.6,-.6,.8)*q*.31;c=mix(c,textureGrad(c_${k},q2,gx*.31,gy*.31).rgb,.38);vec3 n=textureGrad(n_${k},q,gx,gy).xyz;float W=w_${k}*(.25+n.z*1.5);alb+=c*W;nn+=(n.xy*2.-1.)*W;ws+=W;}`;
  return patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), {
    key: 'ground' + q.detail, uni, vertHead: 'attribute float aF;varying float vF;varying vec3 vWN;', vert: 'vF=aF;vWN=normal;',
    fragHead: 'varying float vF;varying vec3 vWN;uniform sampler2D c_sand,n_sand,c_forest,n_forest,c_grass,n_grass,c_rock,n_rock;vec2 gN;float gWet,gAO;\n',
    frag: `{vec3 p=vWP;vec3 N=normalize(vWN);float sl=1.-N.y;float nz=fbm(p.xz*.09),nf=fbm(p.xz*.55+9.);
 float w_rock=smoothstep(.17,.30,sl+(nf-.5)*.16);float w_sand=(1.-smoothstep(1.5,2.5,p.y+(nf-.5)*1.6))*(1.-w_rock*.9);
 float w_forest=smoothstep(.12,.5,vF+(nf-.5)*.45)*(1.-w_sand)*(1.-w_rock);float w_grass=max(0.,1.-w_sand-w_forest-w_rock);
 vec3 alb=vec3(0.);vec2 nn=vec2(0.);float ws=1e-4;vec2 side=vec2(dot(p.xz,normalize(vec2(-N.z,N.x)+1e-4)),p.y);
 ${lay('sand', 'p.xz', '.30')}${lay('forest', 'p.xz', '.36')}${lay('grass', 'p.xz', '.42')}${lay('rock', '(sl>.3?side:p.xz)', '.17')}
 alb/=ws;nn/=ws;float mac=fbm(p.xz*.021+3.);alb*=.95+.6*mac;alb=mix(alb,alb*vec3(1.18,1.05,.72),w_grass*smoothstep(.45,.7,nz)*.7);
 alb*=mix(1.,.80,w_sand);gWet=1.-smoothstep(.12,.62,p.y+(nz-.5)*.4);alb*=mix(1.,.46,gWet);gN=nn*1.15;gAO=1.-vF*.42;diffuseColor.rgb=alb;}`,
    normal: 'normal=normalize(normal+(viewMatrix*vec4(gN.x,0.,gN.y,0.)).xyz);roughnessFactor=mix(.96,.30,gWet);',
    amb: 'reflectedLight.indirectDiffuse*=gAO;{float far=smoothstep(uSd*.75,uSd,length(vWP-uCam));reflectedLight.directDiffuse*=1.-far*smoothstep(.15,.7,vF)*.72;}',
  }) as THREE.Material;
}

function water(T: Tex) {
  const g = new THREE.CircleGeometry(2400, 96, 0); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uN: { value: T.water_n } } as any, vertexShader: 'varying vec3 vWP;void main(){vec4 p=modelMatrix*vec4(position,1.);vWP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: SKY + HUV + /* glsl */`varying vec3 vWP;uniform sampler2D uN;
void main(){vec2 p=vWP.xz;float o=max(abs(p.x),abs(p.y));float h=o<255.?land(p).r:-9.;float nz=vn(p*.12);float tide=.10*sin(uT*.75+nz*5.)+.05*sin(uT*1.7+p.x*.2);float d=tide-h;if(d<0.)discard;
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
