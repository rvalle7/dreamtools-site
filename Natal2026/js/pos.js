// Pós: acumulação (borrão de movimento), oclusão, brilho, raios de sol, reflexos de lente e revelação.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const V = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const Q = (u, f, o = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, vertexShader: V, fragmentShader: 'varying vec2 vUv;' + f, depthTest: false, depthWrite: false, ...o }));
const RT = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
export class Pos {
  constructor(r, hi) {
    this.r = r; this.hi = hi; this.n = 7;
    this.hdr = RT({ depthBuffer: true, samples: hi ? 4 : 2 }); this.hdr.depthTexture = new THREE.DepthTexture(4, 4); this.hdr.depthTexture.type = THREE.UnsignedIntType;
    this.acc = RT({ type: THREE.FloatType }); this.ao = RT(); this.rays = RT(); this.rays2 = RT(); this.mip = Array.from({ length: this.n }, () => RT()); this.up = Array.from({ length: this.n }, () => RT());
    this.qAcc = Q({ t: { value: null }, k: { value: 1 } }, 'uniform sampler2D t;uniform float k;void main(){vec4 c=min(texture2D(t,vUv),vec4(180.));gl_FragColor=vec4(c.rgb*k,clamp(c.a,0.,1.)*k);}', { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.qDown = Q({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 }, ex: { value: 1 } }, `uniform sampler2D t;uniform vec2 px;uniform float first,ex;vec3 s(float x,float y){vec3 c=texture2D(t,vUv+vec2(x,y)*px).rgb;if(first>.5){float l=max(c.r,max(c.g,c.b))*ex;c*=1./(1.+l*.045);}return c;}
      void main(){vec3 c=s(0.,0.)*.125+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125+(s(-2.,0.)+s(2.,0.)+s(0.,-2.)+s(0.,2.))*.0625+(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125;gl_FragColor=vec4(c,1.);}`);
    this.qUp = Q({ t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, w: { value: 1 } }, `uniform sampler2D t,b;uniform vec2 px;uniform float w;void main(){vec3 c=vec3(0);for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)c+=texture2D(t,vUv+vec2(x,y)*px).rgb*float((2-abs(x))*(2-abs(y)))/16.;gl_FragColor=vec4(texture2D(b,vUv).rgb+c*w,1.);}`);
    this.qAO = Q({ d: { value: null }, inv: { value: new THREE.Matrix4() }, prj: { value: new THREE.Matrix4() }, cam: { value: new THREE.Vector2() } }, `uniform highp sampler2D d;uniform mat4 inv,prj;
      vec3 P(vec2 u){vec4 p=inv*vec4(vec3(u,texture2D(d,u).r)*2.-1.,1.);return p.xyz/p.w;}
      void main(){vec3 p=P(vUv);if(-p.z>420.){gl_FragColor=vec4(1);return;}vec2 e=1./vec2(textureSize(d,0));vec3 a=P(vUv+vec2(e.x,0))-p,a2=p-P(vUv-vec2(e.x,0)),b=P(vUv+vec2(0,e.y))-p,b2=p-P(vUv-vec2(0,e.y));if(abs(a2.z)<abs(a.z))a=a2;if(abs(b2.z)<abs(b.z))b=b2;vec3 n=normalize(cross(a,b));
        float R=1.1+ -p.z*.012,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),o=0.;vec2 s=R*.5*vec2(prj[0][0],prj[1][1])/-p.z;
        for(int i=0;i<14;i++){float k=(float(i)+j)/14.,g=float(i)*2.39996+j*6.283;vec3 v=P(vUv+vec2(cos(g),sin(g))*s*sqrt(k))-p;float l=length(v);o+=max(0.,dot(v/l,n)-.12)*smoothstep(R*1.6,R*.3,l);}
        gl_FragColor=vec4(clamp(1.-o/14.*2.1,0.,1.));}`);
    const sun = this.sun = { value: new THREE.Vector3(.5, .5, 0) };
    this.qRay = Q({ t: { value: null }, sun, asp: { value: 1 } }, `uniform sampler2D t;uniform vec3 sun;uniform float asp;void main(){vec2 d=(sun.xy-vUv)/40.*.94;vec2 u=vUv;vec3 c=vec3(0);float w=1.,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));u+=d*j;
        for(int i=0;i<40;i++){vec4 s=texture2D(t,clamp(u,0.,1.));vec2 q=(u-sun.xy)*vec2(asp,1.);float in_=step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.);c+=min(s.rgb,vec3(30.))*(1.-clamp(s.a,0.,1.))*exp(-dot(q,q)*26.)*w*in_;w*=.965;u+=d;}gl_FragColor=vec4(c/40.*sun.z,1.);}`);
    this.u = { t: { value: null }, bl: { value: this.up[0].texture }, ao: { value: this.ao.texture }, ry: { value: this.rays2.texture }, sun, sc: { value: new THREE.Color() }, ex: { value: 1 }, asp: { value: 1 }, tm: { value: 0 }, fl: { value: 1 }, nt: { value: 0 }, fade: { value: 1 }, res: { value: new THREE.Vector2() } };
    this.qFim = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vUv;varying float vis;uniform sampler2D t;uniform vec3 sun;uniform float asp;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);float v=0.;for(int i=0;i<24;i++){float a=float(i)*2.39996,r=sqrt((float(i)+.5)/24.)*.014;vec2 q=sun.xy+vec2(cos(a)/asp,sin(a))*r;vec2 c=clamp(q,vec2(.002),vec2(.998));v+=1.-clamp(textureLod(t,c,0.).a,0.,1.);}
        vec2 o=max(abs(sun.xy-.5)-.5,0.);vis=v/24.*smoothstep(.22,0.,length(o))*sun.z;}`,
      fragmentShader: `varying vec2 vUv;varying float vis;uniform sampler2D t,bl,ao,ry;uniform vec3 sun,sc;uniform float ex,asp,tm,fl,nt,fade;uniform vec2 res;
        float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
        float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
        float hex(vec2 p,float r,float s){p=abs(p);float d=max(p.x*.866+p.y*.5,p.y)-r;return smoothstep(s,-s,d);}
        vec3 ghost(vec2 p,vec2 S,float k,float r,vec3 c,float s,float ring){vec2 q=p-S*k;float a=.35;q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;float g=hex(q,r,s);g*=mix(1.,.35+.65*smoothstep(.25,1.,length(q)/r),ring);return c*g;}
        float poeira(vec2 p){vec2 i=floor(p);float s=0.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){vec2 c=i+vec2(x,y);float k=h(c+7.);if(k<.45)continue;vec2 o=c+.2+.6*vec2(h(c+1.3),h(c+5.1));float r=.06+.22*k*h(c+2.7),d=length(p-o);s+=smoothstep(r,r*.8,d)*(.45+.55*smoothstep(r*.5,r,d))*(k-.4);}return s;}
        vec3 aces(vec3 v){v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
        void main(){vec2 c=vUv-.5;float r2=dot(c,c);vec2 ca=c*r2*.0022;vec4 k=texture2D(t,vUv);vec3 C=vec3(texture2D(t,vUv-ca).r,k.g,texture2D(t,vUv+ca).b);
          vec2 e=1.5/res;float A=(texture2D(ao,vUv+e*vec2(1,1)).r+texture2D(ao,vUv+e*vec2(-1,1)).r+texture2D(ao,vUv+e*vec2(1,-1)).r+texture2D(ao,vUv-e).r)*.25;C*=mix(1.,A,.8*clamp(k.a,0.,1.));
          vec3 B=texture2D(bl,vUv).rgb;C=C+B*mix(.030,.052,nt);C+=texture2D(ry,vUv).rgb*.26;
          if(vis>.001&&fl>0.){float ze=1./clamp(asp*1.05,.62,1.);vec2 p=c*vec2(asp,1.)*ze,S=(sun.xy-.5)*vec2(asp,1.)*ze;float I=vis*fl;vec3 w=mix(vec3(1.),sc/max(max(sc.r,sc.g),max(sc.b,.001)),.55);float br=min(1.,max(sc.r,max(sc.g,sc.b))*.22);vec3 g=vec3(0);
            g+=ghost(p,S,.62,.050,vec3(1.,.93,.80)*.34,.004,.25);g+=ghost(p,S,.30,.017,vec3(1.,.95,1.)*.30,.004,0.);g+=ghost(p,S,-.12,.030,vec3(1.,.72,.5)*.07,.006,.7);g+=ghost(p,S,-.34,.022,vec3(.7,.9,1.)*.10,.005,0.);
            g+=ghost(p,S,-.62,.062,vec3(.52,1.,.55)*.20,.005,.55);g+=ghost(p,S,-.80,.035,vec3(1.,.62,.45)*.08,.006,.6);g+=ghost(p,S,-1.18,.120,vec3(.66,.86,1.)*.17,.009,.6);g+=ghost(p,S,-1.55,.055,vec3(.8,.7,1.)*.10,.008,.4);
            vec2 q=p-S;float d=length(q);g+=vec3(1.,.55,.28)*.10*exp(-pow((d-.40)*22.,2.))*smoothstep(-.4,.4,dot(normalize(q),normalize(-S+1e-4)));float an=atan(q.y,q.x);
            float star=pow(abs(cos(an*3.+.35)),90.)*exp(-d*5.5)+.35*pow(abs(cos(an*9.+1.)),40.)*exp(-d*13.);g+=star*.55;g+=.55*exp(-d*d*260.)+.16*exp(-d*5.);g+=vec3(.7,.82,1.)*.16*exp(-abs(q.y)*150.)*exp(-abs(q.x)*2.2);
            g+=(poeira(p*7.)+.7*poeira(p*17.+4.))*w*.055*exp(-d*2.);C+=g*w*I*br/ex*2.3;}
          C*=ex;C*=1.-r2*.62;C=aces(C*1.25);float l=dot(C,vec3(.2126,.7152,.0722));C=mix(vec3(l),C,1.12);C=pow(max(C,0.),vec3(1./2.2));C=mix(C,C*C*(3.-2.*C),.22);
          C+=(h(gl_FragCoord.xy+fract(tm*7.13)*913.)-.5)*.016*(1.-l*.6);gl_FragColor=vec4(C*fade,1.);}` }));
  }
  resize(w, h) {
    this.w = w; this.h = h; this.hdr.setSize(w, h); this.acc.setSize(w, h); this.ao.setSize(w >> 1, h >> 1); this.rays.setSize(w >> 2, h >> 2); this.rays2.setSize(w >> 2, h >> 2);
    let a = w, b = h; for (let i = 0; i < this.n; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mip[i].setSize(a, b); this.up[i].setSize(a, b); }
    this.u.asp.value = this.qRay.material.uniforms.asp.value = w / h; this.u.res.value.set(w, h);
  }
  p(q, rt, clear = false) { this.r.setRenderTarget(rt); if (clear) this.r.clear(); q.render(this.r); }
  inicio() { this.r.setRenderTarget(this.acc); this.r.setClearColor(0, 0); this.r.clear(); }
  soma(k) { this.qAcc.material.uniforms.t.value = this.hdr.texture; this.qAcc.material.uniforms.k.value = k; this.p(this.qAcc, this.acc); }
  fim(cam, tela = null) {
    const T = this.acc.texture; this.u.t.value = T;
    const A = this.qAO.material.uniforms; A.d.value = this.hdr.depthTexture; A.inv.value.copy(cam.projectionMatrixInverse); A.prj.value.copy(cam.projectionMatrix); this.p(this.qAO, this.ao);
    const D = this.qDown.material.uniforms; let src = T, w = this.w, h = this.h; for (let i = 0; i < this.n; i++) { D.t.value = src; D.px.value.set(1 / w, 1 / h); D.first.value = i ? 0 : 1; D.ex.value = this.u.ex.value; this.p(this.qDown, this.mip[i]); src = this.mip[i].texture; w = this.mip[i].width; h = this.mip[i].height; }
    const U = this.qUp.material.uniforms; for (let i = this.n - 2; i >= 0; i--) { const t = i === this.n - 2 ? this.mip[i + 1] : this.up[i + 1]; U.t.value = t.texture; U.b.value = this.mip[i].texture; U.px.value.set(1 / t.width, 1 / t.height); U.w.value = .92; this.p(this.qUp, this.up[i]); }
    if (this.sun.value.z > .001) { this.qRay.material.uniforms.t.value = T; this.p(this.qRay, this.rays); this.qRay.material.uniforms.t.value = T; const u = this.qUp.material.uniforms; u.t.value = this.rays.texture; u.b.value = this.preto ??= new THREE.DataTexture(new Uint8Array(4), 1, 1); this.preto.needsUpdate = true; u.px.value.set(1.4 / this.rays.width, 1.4 / this.rays.height); u.w.value = 1; this.p(this.qUp, this.rays2); } else { this.r.setRenderTarget(this.rays2); this.r.clear(); }
    this.p(this.qFim, tela);
  }
}
