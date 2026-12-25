// Carro voador: sedã clássico com quatro turbinas laranja. Frente = +Z.
import * as THREE from 'three';
import { rng, lerp, std, phys, M4, Pecas, luzinhas, G, clamp } from './util.js';

const curva = (tab, x) => { // interpolação suave monotônica em tabela [x,y]
  if (x <= tab[0][0]) return tab[0][1]; const n = tab.length; if (x >= tab[n - 1][0]) return tab[n - 1][1]; let i = 0; while (tab[i + 1][0] < x) i++;
  const d = k => k <= 0 ? (tab[1][1] - tab[0][1]) / (tab[1][0] - tab[0][0]) : k >= n - 1 ? (tab[n - 1][1] - tab[n - 2][1]) / (tab[n - 1][0] - tab[n - 2][0]) : (() => { const a = (tab[k][1] - tab[k - 1][1]) / (tab[k][0] - tab[k - 1][0]), b = (tab[k + 1][1] - tab[k][1]) / (tab[k + 1][0] - tab[k][0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); })();
  const h = tab[i + 1][0] - tab[i][0], t = (x - tab[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * tab[i][1] + (t3 - 2 * t2 + t) * h * d(i) + (3 * t2 - 2 * t3) * tab[i + 1][1] + (t3 - t2) * h * d(i + 1);
};
const LARG = [[-2.46, .50], [-2.38, .70], [-2.1, .84], [-1.4, .92], [0, .95], [1.2, .92], [1.9, .84], [2.28, .70], [2.44, .48]];
const TOPO = [[-2.46, .62], [-2.38, .74], [-2.1, .84], [-1.5, .90], [0, .92], [.9, .90], [1.5, .84], [2.0, .74], [2.3, .62], [2.44, .50]];
const BASE = [[-2.46, .40], [-2.38, .30], [-2.0, .20], [-1, .17], [1, .17], [2.0, .20], [2.3, .27], [2.44, .36]];
const TETO = [[-1.95, .86], [-1.55, 1.06], [-1.0, 1.29], [-.4, 1.40], [.15, 1.38], [.65, 1.17], [1.05, .96], [1.25, .87]];
const LCAB = [[-1.95, .66], [-1.0, .74], [0, .76], [.6, .75], [1.25, .70]];
function loft(z0, z1, nz, na, f) {
  const p = [], uv = [], id = []; for (let j = 0; j <= nz; j++) { const z = lerp(z0, z1, j / nz); for (let i = 0; i <= na; i++) { const [x, y] = f(z, i / na); p.push(x, y, z); uv.push(i / na, j / nz); } }
  for (let j = 0; j < nz; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i, b = a + 1, c = a + na + 1, d = c + 1; id.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals(); return g;
}
const sup = (c, e) => Math.sign(c) * Math.pow(Math.abs(c), e);
export function corpoGeo(nz = 80, na = 56) {
  return loft(-2.46, 2.44, nz, na, (z, u) => { const a = u * 6.28318 - Math.PI / 2, w = curva(LARG, z), t = curva(TOPO, z), b = curva(BASE, z), m = lerp(b, t, .56), c = Math.cos(a), s = Math.sin(a); return [w * sup(c, .52), s > 0 ? m + (t - m) * sup(s, .62) : m + (m - b) * sup(s, .5)]; });
}
const cab = (off, u0, u1) => (z, u) => { const a = lerp(u0, u1, u) * Math.PI, w = curva(LCAB, z) + off, t = curva(TETO, z) + off, b = curva(TOPO, z) - .06, c = Math.cos(a), s = Math.sin(a), y = sup(s, .62); return [w * sup(c, .55) * lerp(1, .80, clamp(y)), b + (t - b) * y]; };

let M;
function mats() {
  if (M) return M;
  const pint = phys({ color: 0xe9e8e4, roughness: .32, metalness: .0, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.1, side: THREE.DoubleSide }, {
    // vincos de porta, capô e porta-malas desenhados no próprio material
    color: `float l=1e3;float z=vO.z,y=vO.y,x=abs(vO.x);if(x>.6&&y>.26&&y<.93){l=min(l,abs(z-.92+.10*(y-.5)));l=min(l,abs(z+.12));l=min(l,abs(z+1.12-.25*(y-.5)));}if(x>.6&&z<.92&&z>-1.12)l=min(l,abs(y-.27));if(y>.6){if(z>1.05){l=min(l,abs(x-.62));l=min(l,abs(z-2.16));}if(z<-1.72){l=min(l,abs(x-.60));l=min(l,abs(z+2.26));}}
      float w=fwidth(l);diffuseColor.rgb*=mix(.10,1.,smoothstep(.004,.010+w,l));if(abs(y-.235)<.022&&x>.5&&abs(z)<1.5)diffuseColor.rgb=vec3(.8,.12,.01);`,
  });
  return M = {
    pint, vidro: phys({ color: 0x0b1016, roughness: .03, metalness: 0, transparent: true, opacity: .42, clearcoat: 1, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false }),
    preto: std({ color: 0x08090b, roughness: .5, side: THREE.DoubleSide }), laranja: std({ color: 0xff6a08, roughness: .38, side: THREE.DoubleSide }, { emissive: 'totalEmissiveRadiance+=vec3(1.,.22,.02)*uLamp*.10;' }),
    cromo: std({ color: 0xe8ecf2, metalness: 1, roughness: .12 }), farol: std({ color: 0xffffff, roughness: .2 }, { emissive: 'totalEmissiveRadiance+=vec3(1.,.93,.80)*uLamp*16.;' }), lant: std({ color: 0xa00808, roughness: .25 }, { emissive: 'totalEmissiveRadiance+=vec3(1.,.03,.01)*uLamp*5.;' }),
    verm: std({ color: 0xb00c14, roughness: .8, side: THREE.DoubleSide }), pele: std({ color: 0xc98a68, roughness: .6 }), branco: std({ color: 0xf4f2ee, roughness: .95 }), estof: std({ color: 0x5a2f1b, roughness: .6 }),
  };
}
export function criarCarro(hi = true) {
  const g = new THREE.Group(), m = mats(), P = new Pecas(), V = new Pecas();
  P.add(m.pint, corpoGeo(hi ? 120 : 60, hi ? 72 : 40));
  V.add(m.vidro, loft(-1.93, 1.23, 48, 40, cab(0, 0, 1)));
  P.add(m.pint, loft(-1.12, .34, 24, 24, cab(.014, .30, .70)));                       // teto
  for (const [a, b] of [[-1.93, -1.52], [-.44, -.32]]) for (const [u, v] of [[.0, .31], [.69, 1]]) P.add(b > -1 ? m.preto : m.pint, loft(a, b, 6, 12, cab(.012, u, v))); // colunas
  for (const [u, v] of [[.285, .315], [.685, .715]]) P.add(m.preto, loft(-1.75, 1.2, 40, 3, cab(.016, u, v)));
  for (const [u, v] of [[0, .05], [.95, 1]]) P.add(m.cromo, loft(-1.9, 1.2, 40, 3, cab(.017, u, v)));
  // interior e Papai Noel no volante
  P.add(m.estof, new THREE.BoxGeometry(1.2, .14, 2.2), M4(0, .5, -.35)); for (const [x, z] of [[-.34, -.5], [.34, -.5], [0, -1.35]]) P.add(m.estof, new THREE.BoxGeometry(x ? .5 : 1.2, .62, .14), M4(x, .82, z, -.2));
  P.add(m.preto, new THREE.BoxGeometry(1.25, .2, .35), M4(0, .82, .72)); P.add(m.preto, new THREE.TorusGeometry(.17, .02, 8, 24), M4(.34, .92, .42, -.5));
  { const x = .34, z = -.2, s = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 20, 14).scale(sx, sy, sz); P.add(m.verm, s(.23, 1, 1.15, .85), M4(x, .78, z)); P.add(m.pele, s(.105), M4(x, 1.11, z + .02)); P.add(m.branco, s(.105, 1, 1.15, .8), M4(x, .985, z + .075)); P.add(m.verm, new THREE.ConeGeometry(.105, .2, 18), M4(x, 1.225, z - .02, -.45)); P.add(m.branco, new THREE.TorusGeometry(.10, .028, 8, 20), M4(x, 1.165, z + .01, Math.PI / 2 - .2)); P.add(m.branco, s(.034), M4(x, 1.27, z - .12)); for (const k of [-1, 1]) { P.add(m.verm, new THREE.CapsuleGeometry(.055, .3, 4, 10), M4(x + k * .19, .87, z + .19, 1.25)); P.add(m.preto, s(.014), M4(x + k * .038, 1.13, z + .118)); } }
  { const r = rng(5), cs = [m.verm, m.branco, m.laranja]; for (let i = 0; i < 9; i++) P.add(cs[i % 3], new THREE.BoxGeometry(.2 + r() * .14, .2 + r() * .14, .2 + r() * .14), M4((r() - .5) * .9, .72 + r() * .2, -.95 - r() * .25, 0, r() * 3)); }
  // faróis, lanternas, para-choques, emblema
  for (const k of [-1, 1]) {
    P.add(m.cromo, new THREE.TorusGeometry(.115, .022, 10, 28), M4(k * .55, .56, 2.30, 0, k * .22)); P.add(m.farol, new THREE.SphereGeometry(.105, 20, 12).scale(1, 1, .45), M4(k * .55, .56, 2.30, 0, k * .22));
    P.add(m.lant, new THREE.CapsuleGeometry(.05, .26, 6, 12).rotateZ(Math.PI / 2), M4(k * .46, .60, -2.415)); P.add(m.cromo, new THREE.BoxGeometry(.16, .025, .03), M4(k * .955, .72, .1)); P.add(m.cromo, new THREE.BoxGeometry(.16, .025, .03), M4(k * .945, .72, -.92));
    P.add(m.pint, new THREE.SphereGeometry(.09, 16, 10).scale(1.1, .8, .6), M4(k * .93, .98, .84)); P.add(m.preto, new THREE.BoxGeometry(.16, .03, .05), M4(k * .84, .93, .83, 0, 0, k * .4));
  }
  P.add(m.cromo, new THREE.CapsuleGeometry(.035, 1.0, 6, 14).rotateZ(Math.PI / 2), M4(0, .36, 2.40)); P.add(m.cromo, new THREE.CapsuleGeometry(.035, 1.1, 6, 14).rotateZ(Math.PI / 2), M4(0, .40, -2.47));
  P.add(m.preto, new THREE.CapsuleGeometry(.05, .5, 6, 14).rotateZ(Math.PI / 2), M4(0, .47, 2.415)); P.add(m.cromo, new THREE.TorusGeometry(.07, .014, 8, 24), M4(0, .655, 2.27, -.7));

  // turbinas
  const perfil = [[.70, -.24], [.735, -.26], [.80, -.20], [.835, -.05], [.83, .10], [.785, .21], [.735, .23], [.70, .20]].map(a => new THREE.Vector2(...a));
  const fora = new THREE.LatheGeometry(new THREE.SplineCurve(perfil).getPoints(28), 64), dentro = new THREE.CylinderGeometry(.690, .690, .45, 64, 1, true);
  const pa = new THREE.BoxGeometry(.60, .018, .19, 14, 1, 3); { const p = pa.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + .38, tw = lerp(.85, .30, clamp((x - .08) / .6)), z = p.getZ(i) * lerp(.75, 1.1, clamp(x)), y = p.getY(i) + .35 * z * z; p.setXYZ(i, x, y * Math.cos(tw) + z * Math.sin(tw), z * Math.cos(tw) - y * Math.sin(tw)); } pa.computeVertexNormals(); }
  const rot = []; const turb = [];
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const T = new THREE.Group(), Q = new Pecas(); Q.add(m.pint, fora); Q.add(m.laranja, dentro); Q.add(m.preto, new THREE.TorusGeometry(.836, .009, 6, 64).rotateX(Math.PI / 2), M4(0, -.02, 0));
    Q.add(m.preto, new THREE.CylinderGeometry(.09, .11, .26, 24), M4(0, -.04, 0)); for (let i = 0; i < 3; i++) Q.add(m.preto, new THREE.BoxGeometry(.66, .05, .025), M4(0, -.16, 0, 0, i * 2.094).multiply(M4(.36, 0, 0)));
    const st = Q.build(); T.add(st); const B = new Pecas(); for (let i = 0; i < 5; i++) B.add(m.laranja, pa, new THREE.Matrix4().makeRotationY(i * 1.2566)); B.add(m.cromo, new THREE.SphereGeometry(.095, 20, 10).scale(1, .8, 1), M4(0, .1, 0)); const b = B.build(); b.userData.s = x * z; T.add(b); rot.push(b);
    T.position.set(x * 1.88, .50, z * 1.52); T.userData = { x, z }; g.add(T); turb.push(T);
    const br = new THREE.CapsuleGeometry(.10, .16, 6, 14).rotateZ(Math.PI / 2).scale(1, .7, 1.5); P.add(m.pint, br, M4(x * .95, .49, z * 1.50));
  }
  g.add(P.build(), V.build({ cast: false }));
  // fachos dos faróis
  const cone = new THREE.CylinderGeometry(.10, 2.6, 17, 40, 1, true).translate(0, -8.5, 0).rotateX(-Math.PI / 2), fm = new THREE.ShaderMaterial({
    uniforms: G, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'varying vec3 vN,vP;varying float vL;void main(){vN=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);vP=p.xyz;vL=position.z/17.;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec3 vN,vP;varying float vL;uniform float uLamp;void main(){float f=abs(dot(normalize(vN),normalize(vP)));float a=pow(f,2.2)*pow(1.-vL,3.)*smoothstep(0.,.03,vL);gl_FragColor=vec4(vec3(1.,.90,.72)*a*uLamp*.11,1.);}',
  });
  for (const k of [-1, 1]) { const c = new THREE.Mesh(cone, fm); c.position.set(k * .55, .56, 2.36); c.rotation.set(.07, k * .05, 0); c.renderOrder = 6; g.add(c); }
  const luzC = new THREE.PointLight(0xffd2a0, 0, 16, 1.6); luzC.position.set(1.5, 4.2, 4.5); g.add(luzC);
  const spot = new THREE.SpotLight(0xffe6c0, 0, 90, .38, .6, 1.4); spot.position.set(0, .56, 2.5); spot.target.position.set(0, -2.6, 24); g.add(spot, spot.target);
  g.add(luzinhas([[.55, .56, 2.40, [1, .92, .78], 0, 1.4], [-.55, .56, 2.40, [1, .92, .78], 0, 1.4], [.46, .6, -2.47, [1, .05, .02], 0, .8], [-.46, .6, -2.47, [1, .05, .02], 0, .8]], { size: .16, power: 14, twinkle: 0 }));
  g.userData = { rot, turb, spot, luzC };
  return g;
}
// inclina as turbinas conforme a velocidade e gira as hélices
export function animarCarro(c, t, vel = 1, curva_ = 0) {
  const { rot, turb } = c.userData; rot.forEach(b => b.rotation.y = b.userData.s * t * 31);
  turb.forEach(T => { const { x, z } = T.userData; T.rotation.set(lerp(.15, .95, clamp(vel)) + (z < 0 ? .06 : 0), 0, -x * (.22 + .1 * curva_ * x), 'YXZ'); });
}
export function carroSimples() { // para a estrada e o estacionamento
  const m = mats(), P = new Pecas(); P.add(m.pint, corpoGeo(26, 24)); P.add(m.preto, loft(-1.93, 1.23, 14, 14, cab(0, 0, 1))); P.add(m.pint, loft(-1.12, .34, 6, 10, cab(.014, .28, .72)));
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { P.add(m.preto, new THREE.CylinderGeometry(.32, .32, .22, 18).rotateZ(Math.PI / 2), M4(x * .84, .2, z * 1.45)); P.add(m.cromo, new THREE.CylinderGeometry(.19, .19, .24, 14).rotateZ(Math.PI / 2), M4(x * .84, .2, z * 1.45)); }
  const g = P.build(); g.add(luzinhas([[.55, .56, 2.42, [1, .92, .78], 0, 1], [-.55, .56, 2.42, [1, .92, .78], 0, 1], [.5, .6, -2.5, [1, .05, .02], 0, .8], [-.5, .6, -2.5, [1, .05, .02], 0, .8]], { size: .2, power: 14, twinkle: 0 })); return g;
}
