// Letreiro dourado, fogos de artifício e o rastro de brilho do carro.
import * as THREE from 'three';
import { LINHAS } from './letras.js';
import { G, GLSL_SKY, rng, std, clamp, luzinhas } from './util.js';

function glifo(cmds) {
  const sp = new THREE.ShapePath();
  for (const c of cmds.split(',')) { const [t, ...n] = c.split(' '), v = n.map(Number); if (t === 'M') sp.moveTo(...v); else if (t === 'L') sp.lineTo(...v); else if (t === 'Q') sp.quadraticCurveTo(...v); else if (t === 'C') sp.bezierCurveTo(...v); else sp.currentPath?.closePath?.(); }
  return sp.toShapes(false);
}
export function criarLetreiro(linhas) { // linhas: [{s, y, larg}]
  const g = new THREE.Group(), U = { uRev: { value: 0 }, uGlow: { value: 1 } }, letras = [], pts = [];
  const mat = std({ color: 0xffbf52, metalness: 1, roughness: .19, envMapIntensity: 1.5 }, { uniforms: U, pars: 'uniform float uGlow;', emissive: 'float n=pow(clamp(normalize(vNormal).z,0.,1.),3.);totalEmissiveRadiance+=vec3(1.,.56,.17)*uLamp*uGlow*(.16+.52*n);' });
  let k0 = 0; for (const l of linhas) {
    const d = LINHAS[l.s], esc = l.larg / d.w; d.g.forEach((c, i) => {
      const geo = new THREE.ExtrudeGeometry(glifo(c), { depth: 7, bevelEnabled: true, bevelThickness: 1.7, bevelSize: 1.15, bevelOffset: -.35, bevelSegments: 4, curveSegments: 9 });
      geo.computeBoundingBox(); const b = geo.boundingBox, cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2; geo.translate(-cx, -cy, -3.5);
      const m = new THREE.Mesh(geo, mat); m.position.set((cx - d.w / 2) * esc, l.y + cy * esc, 0); m.userData = { esc, k: k0 + i / d.g.length * .6, y: m.position.y }; m.castShadow = false; g.add(m); letras.push(m);
      for (const sh of glifo(c)) { const pp = sh.getSpacedPoints(Math.ceil(sh.getLength() / 5.5)); for (const p of pp) pts.push([(p.x - d.w / 2) * esc, l.y + p.y * esc, 4.4 * esc, [1, .72, .36], clamp(k0 * .8 + (p.x / d.w) * .3), 1]); }
    }); k0 += .45;
  }
  const luz = luzinhas(pts, { size: .06, power: 14, twinkle: .9 }); luz.material.uniforms.uOn = { value: 0 }; g.add(luz);
  g.userData.anima = (t, tempo) => { // t = segundos desde o estouro
    g.visible = t > 0; luz.material.uniforms.uOn.value = clamp(t / 2.6 - .1);
    for (const m of letras) { const x = clamp((t - m.userData.k * 1.5) / .9), e = 1 - Math.pow(1 - x, 3) * Math.cos(x * 7.5), s = Math.max(.0001, e) * m.userData.esc; m.scale.set(s, s, s); m.rotation.y = (1 - x) * (1 - x) * -1.6; m.position.y = m.userData.y + Math.sin(tempo * .9 + m.position.x * .12) * .07; }
    U.uGlow.value = 1 + 3.5 * Math.exp(-Math.max(0, t - .3) * 1.1);
  }; return g;
}

const CORES = [[1, .72, .30], [1, .25, .12], [.35, 1, .45], [.45, .62, 1], [1, .45, .85], [1, .9, .7]];
export function criarFogos(lista, hi) { // lista: [{t, p:[x,y,z], r, cor, tipo}]
  const N = hi ? 420 : 200, K = hi ? 16 : 9, R = rng(77), o = [], v = [], c = [], a = [];
  for (const b of lista) {
    const c1 = CORES[b.cor], c2 = CORES[(b.cor * 2 + 3) % 6];
    for (let i = 0; i < N; i++) {
      const u = 1 - 2 * (i + .5) / N, f = i * 2.39996, q = Math.sqrt(1 - u * u), s = b.r * (b.tipo === 1 ? 1 : i % 4 ? .92 + R() * .12 : .5) * (b.tipo === 2 ? .55 + .6 * R() : 1), d = b.tipo === 1 ? [Math.cos(f), .12 * (R() - .5), Math.sin(f)] : [Math.cos(f) * q, u, Math.sin(f) * q], cc = i % 4 ? c1 : c2, id = R();
      for (let k = 0; k < K; k++) { o.push(...b.p); v.push(d[0] * s, d[1] * s, d[2] * s); c.push(...(b.tipo === 1 ? cc.map(x => x * .3) : cc)); a.push(b.t, k / K, id, b.tipo === 2 ? 1 : 0); }
    }
    for (let k = 0; k < 60; k++) { o.push(b.p[0], b.p[1], b.p[2]); v.push(0, -1, 0); c.push(1, .7, .4); a.push(b.t, k / 60, R(), 9); } // foguete subindo
  }
  const g = new THREE.BufferGeometry(), at = (n, d, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(d, s)); at('position', o, 3); at('vel', v, 3); at('cor', c, 3); at('inf', a, 4);
  const u = { ...G, uT: { value: -1 }, uX: { value: 1 } }, m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec3 vel,cor;attribute vec4 inf;uniform float uT,uPx,uLamp,uX;varying vec3 vC;${GLSL_SKY}
      void main(){float t=uT-inf.x;vec3 p=position*vec3(uX,1.,1.);float b=0.,s=.32;
      if(inf.w>8.){float r=t+1.25-inf.y*.5;b=(r>0.&&t<.1)?pow(1.-inf.y,2.)*step(r,1.25)*.8:0.;p.y-=(1.-r/1.25)*(1.-r/1.25)*62.;p.x+=sin(r*20.)*.15+(inf.z-.5)*inf.y*1.2;s=.22;}
      else{float q=t-inf.y*(.34+.5*inf.w)*min(1.,t*1.2);float kk=1.7;if(t>0.&&q>=0.&&t<4.4){p+=vel*(1.-exp(-kk*q))/kk*1.75;p.y-=(2.6+2.2*inf.w)*q*q*.55;float vida=2.3+inf.z*.8+inf.w*1.1;b=pow(1.-inf.y,1.6)*smoothstep(vida,vida*.45,t)*(1.+2.6*exp(-t*8.));
        b*=mix(1.,.35+1.3*step(.5,fract(inf.z*91.+t*9.)),smoothstep(1.1,1.7,t));}}
      vec4 w=modelMatrix*vec4(p,1.);vec4 mv=viewMatrix*w;gl_Position=b>0.?projectionMatrix*mv:vec4(2,2,2,1);float z=s*uPx/-mv.z*2.4,k=max(z,1.7);gl_PointSize=min(k,60.);
      vC=mix(cor,vec3(1.,.95,.85),exp(-max(t,0.)*6.)*.7)*b*uLamp*3.6*min(1.,z*z/(k*k)*1.5);}`,
    fragmentShader: 'varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);gl_FragColor=vec4(vC*a*a,1.);}',
  });
  const P = new THREE.Points(g, m); P.frustumCulled = false; P.renderOrder = 4; P.userData.u = u; return P;
}

export function criarRastro(hi) {
  const n = hi ? 1500 : 600, R = rng(31), g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), id = new Float32Array(n * 2), off = [];
  for (let i = 0; i < n; i++) { id[i * 2] = Math.pow(i / n, 1.35); id[i * 2 + 1] = R(); off.push([(R() - .5), (R() - .5), (R() - .5), R()]); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('inf', new THREE.BufferAttribute(id, 2));
  const u = { ...G, uF: { value: 1 } }, P = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec2 inf;uniform float uPx,uLamp,uF,uTime;varying vec3 vC;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;float tw=pow(.5+.5*sin(uTime*(6.+9.*inf.y)+inf.y*80.),3.);
      float s=.055*uPx/-mv.z*(1.+1.4*tw),k=max(s,1.6);gl_PointSize=min(k,40.);vC=mix(vec3(1.,.70,.28),vec3(1.,.95,.8),inf.y*inf.y)*pow(1.-inf.x,1.6)*(.15+1.6*tw)*(uLamp*7.*uF)*min(1.,s*s/(k*k)*1.4);}`,
    fragmentShader: 'varying vec3 vC;void main(){vec2 q=abs(gl_PointCoord-.5)*2.;float d=length(q);float a=smoothstep(1.,0.,d);a=a*a*a+.6*smoothstep(.10,0.,min(q.x,q.y))*smoothstep(1.,.2,d);gl_FragColor=vec4(vC*a,1.);}',
  })); P.frustumCulled = false; P.renderOrder = 5;
  const v = new THREE.Vector3(); P.userData.u = u;
  P.userData.anima = (ponto, dur = 3.2) => { for (let i = 0; i < n; i++) { const a = id[i * 2] * dur, o = off[i]; ponto(a, v); const s = .7 + a * .75; pos[i * 3] = v.x + o[0] * s * 2.2; pos[i * 3 + 1] = v.y + .3 + o[1] * s - a * a * .16 * (1 + o[3]); pos[i * 3 + 2] = v.z + o[2] * s * 2.2; } g.attributes.position.needsUpdate = true; };
  return P;
}
