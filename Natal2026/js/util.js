// Base compartilhada: sorteio com semente, ruído, uniforms globais e o "remendo" de materiais.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v);
}
export const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= .5; } return s; };

// Uniforms que todos os materiais leem
export const G = {
  uTime: { value: 0 }, uSky: { value: null }, uSunDir: { value: new THREE.Vector3(0, .1, -1) },
  uSunCol: { value: new THREE.Color() }, uLamp: { value: 0 }, uOn: { value: 1 },
  uHaze: { value: .00026 }, uMist: { value: .0034 }, uPx: { value: 1000 },
};

export const GLSL_NOISE = /* glsl */`
float hash1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float vnoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash1(i),hash1(i+vec3(1,0,0)),f.x),mix(hash1(i+vec3(0,1,0)),hash1(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash1(i+vec3(0,0,1)),hash1(i+vec3(1,0,1)),f.x),mix(hash1(i+vec3(0,1,1)),hash1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float vfbm(vec3 p){return .5*vnoise(p)+.25*vnoise(p*2.03+7.1)+.125*vnoise(p*4.1+3.3)+.0625*vnoise(p*8.3+1.7);}
`;
export const GLSL_SKY = /* glsl */`
uniform sampler2D uSky; uniform vec3 uSunDir; uniform float uHaze,uMist;
vec3 skyLUT(vec3 d){
  vec2 a=normalize(d.xz+1e-5),b=normalize(uSunDir.xz+1e-5);
  float u=acos(clamp(dot(a,b),-1.,1.))/3.14159265;
  float e=asin(clamp(d.y,-1.,1.)); float v=.5+.5*sign(e)*sqrt(abs(e)/1.5707963);
  return texture2D(uSky,vec2(mix(.5/192.,1.-.5/192.,u),v)).rgb;}
float hfog(float y0,float dy,float H,float dist){float k=dy/H;float f=abs(k)<1e-3?1.:(1.-exp(-k))/k;return exp(-y0/H)*f*dist;}
// transmitância e cor do ar entre a câmera e o ponto: névoa geral + bruma presa no vale
vec4 airLight(vec3 w){
  vec3 v=w-cameraPosition;float L=length(v);vec3 d=v/L;
  float od=uHaze*hfog(cameraPosition.y+42.,v.y,420.,L)+uMist*hfog(cameraPosition.y+42.,v.y,15.,L);
  float T=exp(-od);
  vec3 s=skyLUT(normalize(vec3(d.x,max(d.y,0.)*.6+.035,d.z)));
  return vec4(s*.92,T);}
`;
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vW;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvW=cameraPosition+transpose(mat3(viewMatrix))*mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nvarying vec3 vW;\n' + GLSL_SKY + '\n#endif';
THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\n{vec4 a=airLight(vW);gl_FragColor.rgb=mix(a.rgb*gl_FragColor.a,gl_FragColor.rgb,a.a);}\n#endif';

const BUMP = /* glsl */`
vec3 bumpN(vec3 N,float h){vec3 p=-vViewPosition,dx=dFdx(p),dy=dFdy(p),r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);
 vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);vec3 r=abs(det)*N-g;float l=dot(r,r);return (l>1e-20&&l<1e20)?r/sqrt(l):N;}`;
// Injeta trechos GLSL em um material padrão. Trechos usam vW (mundo) e vO (local).
export function patch(m, { color = '', rough = '', normal = '', emissive = '', light = '', vert = '', vpars = '', pars = '', uniforms = {} } = {}) {
  const key = [color, rough, normal, emissive, light, vert, vpars, pars].join('|');
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO;uniform float uTime;' + vpars)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;\n' + vert);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO;uniform float uTime,uLamp,uOn;uniform vec3 uSunCol;' + GLSL_NOISE + pars)
      .replace('void main() {', (m.isMeshStandardMaterial ? BUMP : '') + '\nvoid main() {float H=0.;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n{' + color + '}')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n{' + rough + '}')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{' + normal + '}')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{' + emissive + '}')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{' + light + '}');
  };
  return m;
}
export const std = (o, p) => patch(new THREE.MeshStandardMaterial(o), p);
export const phys = (o, p) => patch(new THREE.MeshPhysicalMaterial(o), p);

// Junta muitas peças em poucas malhas, uma por material
export class Pecas {
  constructor() { this.map = new Map(); }
  add(mat, geo, m4) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.morphAttributes = {}; g.clearGroups();
    if (m4) g.applyMatrix4(m4);
    if (!this.map.has(mat)) this.map.set(mat, []);
    this.map.get(mat).push(g); return this;
  }
  build({ cast = true, receive = true } = {}) {
    const r = new THREE.Group();
    for (const [mat, l] of this.map) { const m = new THREE.Mesh(mergeGeometries(l), mat); m.castShadow = cast && !mat.transparent; m.receiveShadow = receive; r.add(m); }
    return r;
  }
}
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// Luzinhas: pontos com brilho em HDR. "fase" decide quando cada uma acende.
export function luzinhas(list, { size = .09, power = 26, twinkle = .45 } = {}) {
  const n = list.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), f = new Float32Array(n * 2);
  list.forEach((l, i) => { p.set([l[0], l[1], l[2]], i * 3); c.set(l[3], i * 3); f[i * 2] = l[4] ?? 0; f[i * 2 + 1] = l[5] ?? 1; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('cor', new THREE.BufferAttribute(c, 3)); g.setAttribute('fase', new THREE.BufferAttribute(f, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { ...G, uSize: { value: size }, uPow: { value: power }, uTw: { value: twinkle } },
    vertexShader: `attribute vec3 cor;attribute vec2 fase;varying vec3 vC;uniform float uSize,uPow,uTw,uTime,uLamp,uOn,uPx;
      float h(float n){return fract(sin(n)*43758.5453);}${GLSL_SKY}
      void main(){vec4 w=modelMatrix*vec4(position,1.);vec4 mv=viewMatrix*w;gl_Position=projectionMatrix*mv;
      float s=uSize*fase.y*uPx/-mv.z*2.6,k=max(s,1.8);gl_PointSize=min(k,90.);
      float id=dot(position,vec3(12.98,78.23,37.71));
      float tw=1.-uTw*.5+uTw*.5*sin(uTime*(1.5+3.*h(id))+h(id+2.)*6.283);
      float on=smoothstep(fase.x*.85,fase.x*.85+.15,uOn);
      float T=airLight(w.xyz).a;
      vC=cor*uPow*uLamp*tw*on*T*min(1.,(s*s)/(k*k)*1.6+.012);}`,
    fragmentShader: `varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);a=a*a*.5+smoothstep(.45,.25,d);if(a<.004)discard;gl_FragColor=vec4(vC*a,1.);}`,
  });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; return o;
}
