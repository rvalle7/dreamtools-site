// Céu: atmosfera física (Rayleigh + Mie + ozônio), nuvens volumétricas, estrelas e lua.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { G, GLSL_SKY, GLSL_NOISE, rng, clamp } from './util.js';

const E0 = 14; // irradiância do sol no topo da atmosfera
const ATM = /* glsl */`
const float RP=6360e3,RA=6460e3;const vec3 BR=vec3(5.802,13.558,33.1)*1e-6;const float BM=3.0e-6;const vec3 BO=vec3(.650,1.881,.085)*1.7e-6;
vec2 sph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 dens(float h){return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.));}
vec3 ext(vec3 o){return BR*o.x+BM*1.11*o.y+BO*o.z;}
vec3 trans(vec3 o,vec3 d){vec2 g=sph(o,d,RP-3000.);if(g.x>0.&&g.x<1e8)return vec3(0);float L=sph(o,d,RA).y,s=L/10.;vec3 q=vec3(0);
 for(int i=0;i<10;i++){float t=(float(i)+.5)*s;q+=dens(max(0.,length(o+d*t)-RP))*s;}return exp(-ext(q));}`;

// Mesma conta na CPU, para a cor da luz do sol
export function transCPU(el, alt = 200) {
  const RP = 6360e3, RA = 6460e3, d = [Math.cos(el), Math.sin(el)], o = [0, RP + alt];
  const hit = r => { const b = o[1] * d[1], c = o[1] * o[1] - r * r, h = b * b - c; return h < 0 ? null : [-b - Math.sqrt(h), -b + Math.sqrt(h)]; };
  const g = hit(RP - 3000); if (g && g[0] > 0) return [0, 0, 0];
  const L = hit(RA)[1], s = L / 32; let r = 0, m = 0, z = 0;
  for (let i = 0; i < 32; i++) { const t = (i + .5) * s, h = Math.max(0, Math.hypot(o[0] + d[0] * t, o[1] + d[1] * t) - RP); r += Math.exp(-h / 8000) * s; m += Math.exp(-h / 1200) * s; z += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * s; }
  return [[5.802, .65], [13.558, 1.881], [33.1, .085]].map(([a, b]) => Math.exp(-(a * 1e-6 * r + 3.0e-6 * 1.11 * m + b * 1.7e-6 * z)));
}

function noise3D(N = 64) {
  const R = rng(7), data = new Uint8Array(N * N * N * 2), grids = {};
  const cells = n => grids[n] ??= Float32Array.from({ length: n * n * n * 3 }, R);
  const vals = {}; const vg = n => vals[n] ??= Float32Array.from({ length: n * n * n }, R);
  const worley = (x, y, z, n) => {
    const c = cells(n), X = x * n, Y = y * n, Z = z * n, i = X | 0, j = Y | 0, k = Z | 0; let m = 9;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) {
      const p = (((i + a + n) % n) + ((j + b + n) % n) * n + ((k + e + n) % n) * n * n) * 3;
      const dx = i + a + c[p] - X, dy = j + b + c[p + 1] - Y, dz = k + e + c[p + 2] - Z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d;
    } return 1 - Math.min(1, Math.sqrt(m));
  };
  const val = (x, y, z, n) => {
    const g = vg(n), X = x * n, Y = y * n, Z = z * n, i = X | 0, j = Y | 0, k = Z | 0, s = t => t * t * (3 - 2 * t), u = s(X - i), v = s(Y - j), w = s(Z - k);
    const q = (a, b, c) => g[(i + a) % n + ((j + b) % n) * n + ((k + c) % n) * n * n], L = (a, b, t) => a + (b - a) * t;
    return L(L(L(q(0, 0, 0), q(1, 0, 0), u), L(q(0, 1, 0), q(1, 1, 0), u), v), L(L(q(0, 0, 1), q(1, 0, 1), u), L(q(0, 1, 1), q(1, 1, 1), u), v), w);
  };
  let p = 0;
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N, z = k / N;
    const v = val(x, y, z, 4) * .55 + val(x, y, z, 8) * .3 + val(x, y, z, 16) * .15;
    const w = worley(x, y, z, 5) * .6 + worley(x, y, z, 10) * .4, w2 = worley(x, y, z, 14);
    data[p++] = clamp(v * .55 + w * .55) * 255; data[p++] = (w * .5 + w2 * .5) * 255;
  }
  const t = new THREE.Data3DTexture(data, N, N, N); t.format = THREE.RGFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

const V = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,1.,1.);}';
export class Ceu {
  constructor(renderer, hi) {
    this.r = renderer; this.hi = hi;
    this.lut = new THREE.WebGLRenderTarget(192, 128, { type: THREE.HalfFloatType, depthBuffer: false });
    G.uSky.value = this.lut.texture;
    this.lutQ = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { uSunDir: G.uSunDir }, vertexShader: V, depthTest: false,
      fragmentShader: ATM + `varying vec2 vUv;uniform vec3 uSunDir;void main(){
        float az=clamp((vUv.x*192.-.5)/191.,0.,1.)*3.14159265,s=vUv.y*2.-1.,e=sign(s)*s*s*1.5707963;e=max(e,-.0);
        float se=asin(uSunDir.y);vec3 S=vec3(cos(se),sin(se),0.),d=vec3(cos(e)*cos(az),sin(e),cos(e)*sin(az));
        vec3 o=vec3(0.,RP+300.,0.);float L=sph(o,d,RA).y;const int N=22;vec3 q=vec3(0),C=vec3(0);float mu=dot(S,d),t0=0.;
        float pr=.0596831*(1.+mu*mu),g=.78,pm=.1193662*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
        for(int i=0;i<N;i++){float t1=L*pow((float(i)+1.)/float(N),2.),ds=t1-t0,t=.5*(t0+t1);t0=t1;vec3 p=o+d*t;float h=max(0.,length(p)-RP);vec3 r=dens(h);
          q+=r*ds;vec3 T=exp(-ext(q)),Ts=trans(p,S);float up=dot(normalize(p),S);
          C+=ds*T*(Ts*(BR*r.x*pr+BM*r.y*pm)+(BR*r.x+BM*r.y)*.05*smoothstep(-.2,.15,up)*mix(vec3(.9,.75,1.05),vec3(1),smoothstep(-.05,.2,up)));}
        C*=${E0.toFixed(1)};
        // hora azul: o violeta que sobra depois do sol, mais o fundo da noite
        float el=degrees(se),tw=smoothstep(-16.,-3.,el)*smoothstep(5.,-3.,el),y=max(d.y,0.);
        float side=.5+.5*cos(az);
        C+=tw*(vec3(.010,.013,.046)*(1.-.45*y)+vec3(.20,.070,.022)*exp(-y*10.)*side*side+vec3(.024,.010,.026)*exp(-pow((y-.15)*6.,2.))*side);
        C+=vec3(.0030,.0050,.0145)*(1.15-.6*y);
        gl_FragColor=vec4(C,1.);}`,
    }));
    this.cloudU = { ...G, uN: { value: noise3D() }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uSC: { value: new THREE.Color() }, uWind: { value: 0 }, uCov: { value: .535 }, uFr: { value: 0 } };
    this.cloudRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.cloudQ = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: this.cloudU, vertexShader: V, depthTest: false,
      fragmentShader: `precision highp sampler3D;varying vec2 vUv;uniform sampler3D uN;uniform mat4 uInv;uniform vec3 uCam,uSC;uniform float uWind,uCov,uFr;
        ${GLSL_SKY.replaceAll('cameraPosition', 'uCam')}
        const float Y0=820.,Y1=1750.;
        float den(vec3 p,bool fine){float h=(p.y-Y0)/(Y1-Y0);if(h<0.||h>1.)return 0.;vec3 q=p+vec3(uWind,0.,uWind*.25);
          float b=texture(uN,q/vec3(7400.,5200.,7400.)).r,big=texture(uN,q/31000.).r;
          float g=smoothstep(0.,.10,h)*pow(1.-h,.55);float d=b*mix(.72,1.12,smoothstep(.35,.7,big))-(1.-uCov)-(1.-g)*.34;
          if(fine&&d>-.02)d-=texture(uN,q/1150.+vec3(0,uWind*.0001,0)).g*.27*(1.-.35*h);return clamp(d*8.5,0.,1.);}
        void main(){vec4 f=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(f.xyz/f.w-uCam);if(d.y<.006){gl_FragColor=vec4(0,0,0,1);return;}
          float a=(Y0-uCam.y)/d.y,b=min((Y1-uCam.y)/d.y,a+16000.);const int N=${hi ? 44 : 24};float ds=(b-a)/float(N);
          float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));j=fract(j+uFr*.618034);float t=a+ds*j,T=1.;vec3 C=vec3(0);
          vec3 S=normalize(vec3(uSunDir.x,max(uSunDir.y,-.03)+.02,uSunDir.z));float mu=dot(d,S);
          float ph=mix((1.-.49)/pow(1.49-1.4*mu,1.5),(1.-.04)/pow(1.04+.4*mu,1.5),.45)*.0796*3.1;
          vec3 top=skyLUT(vec3(0,1,0)),hor=skyLUT(normalize(vec3(d.x,.12,d.z)));
          for(int i=0;i<N;i++){vec3 p=uCam+d*t;float r=den(p,true);if(r>.003){float h=(p.y-Y0)/(Y1-Y0),l=0.,s=70.;vec3 q=p;for(int k=0;k<4;k++){q+=S*s;l+=den(q,false)*s;s*=1.9;}
              float k=l*.0062;float be=exp(-k)+.28*exp(-k*.22);float pw=1.-.6*exp(-r*ds*.012);
              vec3 li=uSC*be*ph*pw*1.35+(top*.85+hor*.55)*mix(.55,1.1,h);float dT=exp(-r*min(ds,170.)*.017);C+=T*(1.-dT)*li;T*=dT;if(T<.02)break;}t+=ds;}
          float D=a,fade=exp(-D*.000052);vec3 air=skyLUT(normalize(vec3(d.x,max(d.y,.02),d.z)));
          C=mix(air*(1.-T),C,fade);gl_FragColor=vec4(C,T);}`,
    }));
    const skyFrag = clouds => `varying vec3 vD;uniform float uTime,uSunVis,uStars;uniform vec3 uSC,uMoon;${clouds ? 'uniform sampler2D uCl;uniform vec2 uRes;' : ''}${GLSL_SKY}${GLSL_NOISE}
      void main(){vec3 d=normalize(vD);vec3 C=skyLUT(vec3(d.x,max(d.y,.004),d.z));
      ${clouds ? `
        if(d.y>0.){vec3 p=d*170.;vec3 c=floor(p);float n=hash1(c+3.);vec3 o=vec3(hash1(c+11.),hash1(c+23.),hash1(c+37.))*.6+.2;float r=length(fract(p)-o);
          float st=step(.955,n)*smoothstep(.16,.0,r)*pow(hash1(c+51.),3.)*(.75+.25*sin(uTime*3.+n*900.));
          float mw=vfbm(d*3.+vec3(4.))*exp(-pow(dot(d,normalize(vec3(.75,.35,.55)))*2.6,2.));
          C+=uStars*smoothstep(.02,.25,d.y)*(st*vec3(.85,.92,1.1)*.9+mw*vec3(.010,.011,.020));}
        float m=dot(d,uMoon);vec3 mu=normalize(cross(uMoon,vec3(0,1,0))),mv=cross(mu,uMoon);vec2 q=vec2(dot(d,mu),dot(d,mv))/.017;float r2=dot(q,q);
        if(m>0.){C+=uStars*vec3(.55,.62,.85)*(.05*exp(-(1.-m)*900.)+.012*exp(-(1.-m)*60.));
          if(r2<1.){float z=sqrt(1.-r2);float lit=smoothstep(-.1,.5,dot(vec3(q,z),normalize(vec3(.75,.25,.6))));C+=uStars*lit*vec3(1.,.95,.85)*1.1*(.7+.45*vfbm(vec3(q*2.4,3.)));}}
        float s=dot(d,uSunDir);C+=uSC*(smoothstep(.99990,.99996,s)*55.+.35*exp(-(1.-s)*5200.))*smoothstep(-.006,.003,d.y);
        vec4 k=texture2D(uCl,gl_FragCoord.xy/uRes);C=C*k.a+k.rgb;` : `
        if(d.y<0.)C=mix(C,skyLUT(vec3(0,1,0))*vec3(.32,.30,.24),smoothstep(0.,-.25,d.y));
        C+=uSC*.10*exp(-(1.-dot(d,uSunDir))*90.);`}
      gl_FragColor=vec4(C,0.);}`;
    const vs = 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}';
    this.u = { ...G, uSC: this.cloudU.uSC, uSunVis: { value: 1 }, uStars: { value: 0 }, uMoon: { value: new THREE.Vector3(-.42, .34, -.84).normalize() }, uCl: { value: this.cloudRT.texture }, uRes: { value: new THREE.Vector2() } };
    const mk = c => new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vs, fragmentShader: skyFrag(c), side: THREE.BackSide, depthWrite: false, blending: THREE.NoBlending }));
    this.mesh = mk(true); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    this.envScene = new THREE.Scene(); this.envScene.add(mk(false));
    this.pm = new THREE.PMREMGenerator(renderer); this.env = null; this.lastEl = 99; this.wait = 0;
  }
  resize(w, h) { this.u.uRes.value.set(w, h); const k = this.hi ? .5 : .36; this.cloudRT.setSize(Math.ceil(w * k), Math.ceil(h * k)); }
  update(el, az, cam, scene, wind, dt, force) {
    const e = THREE.MathUtils.degToRad(el), a = THREE.MathUtils.degToRad(az);
    G.uSunDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    const T = transCPU(e), T2 = transCPU(e + .008, 1600);
    this.sun = T.map(v => v * E0); G.uSunCol.value.setRGB(...this.sun);
    this.cloudU.uSC.value.setRGB(...T2.map(v => v * E0));
    this.u.uStars.value = clamp((-el - 4) / 7); this.cloudU.uWind.value = wind;
    this.lutQ.material.needsUpdate = false;
    this.r.setRenderTarget(this.lut); this.lutQ.render(this.r);
    this.wait -= dt;
    if (force || (Math.abs(el - this.lastEl) > .35 && this.wait <= 0)) {
      this.lastEl = el; this.wait = .12; const old = this.env; this.env = this.pm.fromScene(this.envScene, 0, .1, 10, { size: 128 });
      scene.environment = this.env.texture; old?.dispose();
    }
  }
  clouds(cam) {
    this.cloudU.uCam.value.copy(cam.position); this.cloudU.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    this.r.setRenderTarget(this.cloudRT); this.cloudQ.render(this.r);
  }
}
