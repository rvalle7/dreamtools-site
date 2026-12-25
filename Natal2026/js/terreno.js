// Morro, vale, rio, mar, estrada, cidadezinha e a floresta de araucárias.
import * as THREE from 'three';
import { G, GLSL_SKY, GLSL_NOISE, rng, lerp, smooth, fbm, clamp, std, Pecas, M4, canvasTex, luzinhas } from './util.js';
import { M } from './planta.js';

export const AGUA = -42;
export const rioX = z => 118 + 24 * Math.sin(z * .0085 + .9) - 78 * smooth(40, 430, -z) + 70 * smooth(560, 1300, -z);
function natural(x, z) {
  const r = Math.hypot(x, z), dr = Math.abs(x - rioX(z)), larg = 25 + 8 * Math.sin(z * .011) + 26 * smooth(120, 420, -z) + Math.max(0, -z - 500) * .06;
  const longe = smooth(120, 420, r);
  let m = -14 + 52 * (fbm(x * .0034 + 5, z * .0034 + 2, 4) - .42) + 10 * (fbm(x * .02, z * .02, 3) - .45) + 16 * smooth(200, 900, Math.abs(x - rioX(z)));
  const morro = -7.6 - 27 * smooth(24, 185, r) + 2.4 * (fbm(x * .05 + 9, z * .05, 3) - .45) * smooth(22, 50, r);
  let h = lerp(morro, m, longe);
  h = lerp(AGUA - 9, h, smooth(larg * .55, larg + 62 + 70 * longe, dr + 9 * (fbm(x * .03, z * .03, 2) - .4)));
  h = lerp(h, AGUA - 20, smooth(1500, 2100, -z + 260 * (fbm(x * .004, 3, 3) - .4)));
  return h;
}

// Rampa em espiral do projeto: pontos do asfalto (medidos) guardados numa grade para consulta rápida
const grade = new Map(), CEL = 8; for (let i = 0; i < M.asf.length; i += 3) { const k = Math.floor(M.asf[i] / CEL) + ',' + Math.floor(M.asf[i + 2] / CEL); (grade.get(k) ?? grade.set(k, []).get(k)).push(i); }
function rampa(x, z) { // [distância, altura] do asfalto mais próximo (o mais baixo, se houver dois níveis)
  if (x < -66 || x > 138 || z < -58 || z > 124) return null; const a = Math.floor(x / CEL), b = Math.floor(z / CEL); let s = 0, w = 0, m = 1e9;
  for (let i = a - 2; i <= a + 2; i++) for (let j = b - 2; j <= b + 2; j++) for (const k of grade.get(i + ',' + j) ?? []) { const d = Math.hypot(M.asf[k] - x, M.asf[k + 2] - z); if (d > 17) continue; if (d < m) m = d; const q = 1 / (.4 + d * d * d); s += q * M.asf[k + 1]; w += q; }
  return w ? [m, s / w] : null;
}
export function altura(x, z) {
  const h = natural(x, z), r = rampa(x, z); if (!r) return h; const alvo = r[1] - .95, w = 1 - smooth(3.2, 16, r[0]);
  if (h > alvo) return lerp(h, alvo, w); const falta = alvo - h; return falta < 4.5 ? lerp(h, alvo, w * smooth(4.5, 2, falta)) : h;
}
export const estrada = new THREE.CatmullRomCurve3(M.est[0].filter((_, i) => i % 4 === 0).map(p => new THREE.Vector3(...p)));
// a rodovia de onde a rampa sai: vem do sul e cruza o rio numa ponte
const via = (P, y0) => new THREE.CatmullRomCurve3(P.map((p, i) => new THREE.Vector3(p[0], i < 2 ? y0 : Math.max(altura(...p) + .9, -36.4), p[1])));
const rodovia = [via([[84.2, 97], [83.6, 106], [80, 135], [70, 190], [66, 260], [84, 330], [110, 420]], -37.2), via([[111, 61.8], [118, 58.5], [142, 47], [172, 34], [205, 10], [232, -40], [240, -110], [262, -190], [310, -270]], -36.9)];
const viaPts = rodovia.flatMap(c => c.getSpacedPoints(120));
const distEstrada = (x, z) => { const r = rampa(x, z); let m = r ? r[0] : 1e9; for (const p of viaPts) { const d = Math.hypot(p.x - x, p.z - z); if (d < m) m = d; } return m; };

function folhaTex(tipo) {
  return canvasTex(256, 256, (c, w) => {
    const R = rng(tipo === 'agulha' ? 3 : 5); c.clearRect(0, 0, w, w);
    const n = tipo === 'agulha' ? 420 : 210;
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, r = Math.sqrt(R()) * w * .40, x = w / 2 + Math.cos(a) * r, y = w / 2 + Math.sin(a) * r, l = 105 + R() * 105;
      c.save(); c.translate(x, y); c.rotate(tipo === 'agulha' ? a + (R() - .5) * 1.6 : R() * 6.283);
      c.fillStyle = `rgb(${l * .9 | 0},${l | 0},${l * .72 | 0})`; c.beginPath();
      if (tipo === 'agulha') c.ellipse(0, 0, 11 + R() * 7, 1.6, 0, 0, 7); else c.ellipse(0, 0, 7.5 + R() * 4, 3 + R() * 1.8, 0, 0, 7);
      c.fill(); c.restore();
    }
  });
}
const luzFolha = `vec3 Vd=normalize(vW-cameraPosition);float tr=pow(max(dot(Vd,uSunDir),0.),5.);reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.1,1.25,.5)*uSunCol*tr*.055;reflectedLight.directSpecular*=.2;reflectedLight.indirectSpecular*=.45;`;
export const matFolha = (tex, extra = {}) => std({ map: tex, alphaTest: .42, side: THREE.DoubleSide, roughness: .78, envMapIntensity: .75, ...extra }, {
  color: `float n=vnoise(vW*.35);diffuseColor.rgb*=mix(.62,1.28,n);diffuseColor.a*=1.25;`,
  normal: `if(!gl_FrontFacing)normal=-normal;`, light: luzFolha,
});
// Nuvem de cartões de folha com normais esféricas: copa cheia, sombreado macio
export function tufo(P, mat, R, cx, cy, cz, rx, ry, rz, n, s, m4, flat = 0) {
  const pos = [], nor = [], uv = [], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    d.set(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize().multiplyScalar(.45 + .55 * Math.cbrt(R()));
    const c = new THREE.Vector3(cx + d.x * rx, cy + d.y * ry, cz + d.z * rz), q = s * (.7 + R() * .6);
    e.set(R() * 6.28, R() * 6.28, R() * 6.28); a.set(1, 0, 0).applyEuler(e); b.set(0, 1, 0).applyEuler(e);
    if (flat) { a.y *= 1 - flat; b.y *= 1 - flat; a.normalize(); b.normalize(); }
    const N = new THREE.Vector3(d.x / rx, d.y / ry + .25 / ry, d.z / rz).normalize();
    for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      v.copy(c).addScaledVector(a, u * q * .5).addScaledVector(b, w * q * .5); pos.push(v.x, v.y, v.z);
      nor.push(N.x, N.y, N.z); uv.push(u * .5 + .5, w * .5 + .5);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  P.add(mat, g, m4);
}
export function galho(P, mat, a, b, r0, r1, seg = 5) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length(), g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, true); g.translate(0, L / 2, 0);
  P.add(mat, g, new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const casca = () => std({ color: 0x6b5140, roughness: .95 }, { color: `diffuseColor.rgb*=.55+.75*vnoise(vec3(vO.x*7.,vO.y*1.6,vO.z*7.));`, normal: `normal=bumpN(normal,vnoise(vec3(vO.x*9.,vO.y*2.,vO.z*9.))*.05);` });

function araucaria(seed, leaf, bark, cards) {
  const R = rng(seed), P = new Pecas(), H = 1;
  galho(P, bark, V3(0, -.1, 0), V3(.01, .5, 0), .02, .015, 7); galho(P, bark, V3(.01, .5, 0), V3(0, .93, .01), .015, .008, 6);
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + R(), y0 = .66 + .24 * (i / n), l = (.30 - .13 * (i / n)) * (.8 + R() * .4), e = V3(Math.cos(a) * l, y0 + .06 + R() * .05, Math.sin(a) * l);
    galho(P, bark, V3(0, y0, 0), e, .007, .003, 4);
    tufo(P, leaf, R, e.x, e.y + .02, e.z, .105, .042, .105, cards, .072, null, .45);
    tufo(P, leaf, R, e.x * .55, e.y + .03, e.z * .55, .08, .035, .08, cards * .5 | 0, .066, null, .45);
  }
  tufo(P, leaf, R, 0, .96, 0, .12, .04, .12, cards, .072, null, .4);
  return P;
}
function frondosa(seed, leaf, bark, cards) {
  const R = rng(seed), P = new Pecas(); galho(P, bark, V3(0, -.1, 0), V3(.02, .42, 0), .035, .024, 7);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, l = i < 6 ? .24 : .1, e = V3(Math.cos(a) * l, .52 + R() * .30 + (i > 5 ? .1 : 0), Math.sin(a) * l);
    galho(P, bark, V3(.02, .38, 0), e, .014, .005, 4); tufo(P, leaf, R, e.x, e.y, e.z, .19, .14, .19, cards, .078);
  } return P;
}
function longeGeo(seed, tronco, copa) {
  const P = new Pecas(), R = rng(seed); P.add(tronco, new THREE.CylinderGeometry(.009, .017, .9, 4, 1, true), M4(0, .42, 0));
  for (let k = 0; k < 4; k++) {
    const g = new THREE.IcosahedronGeometry(1, k ? 0 : 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = .72 + .5 * fbm(p.getX(i) * 3 + k * 9 + 50, p.getZ(i) * 3 + p.getY(i) + 50, 2); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); }
    g.computeVertexNormals(); const s = k ? .17 : .25; P.add(copa, g, M4(k ? (R() - .5) * .36 : 0, .82 + R() * .1, k ? (R() - .5) * .36 : 0, 0, R() * 6, 0, s, s * .42, s));
  } return P;
}
export function instancias(P, lista, { cast = true } = {}) {
  const g = new THREE.Group();
  for (const mesh of P.build().children) {
    const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, lista.length); im.castShadow = cast; im.receiveShadow = true;
    lista.forEach((l, i) => { im.setMatrixAt(i, l.m); im.setColorAt(i, l.c); }); im.computeBoundingSphere(); g.add(im);
  } return g;
}

export function criarTerreno(hi, evita) {
  const g = new THREE.Group();
  // malha radial: densa perto da casa, larga no horizonte
  const A = hi ? 420 : 240, Rn = hi ? 300 : 170, pos = [], idx = [];
  for (let j = 0; j <= Rn; j++) { const r = 2700 * Math.pow(j / Rn, 2.3) + j * .15; for (let i = 0; i <= A; i++) { const a = i / A * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, altura(x, z), z); } }
  for (let j = 0; j < Rn; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + 1, c = a + A + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setIndex(idx); tg.computeVertexNormals();
  const chao = new THREE.Mesh(tg, std({ roughness: .97, envMapIntensity: .7 }, {
    color: `float D=length(vW-cameraPosition);float a=vfbm(vW*.045),b=vfbm(vW*.32+9.),c=D<420.?vfbm(vW*2.4):.47;
      vec3 terra=mix(vec3(.105,.048,.026),vec3(.20,.105,.055),b),mato=mix(vec3(.030,.048,.014),vec3(.115,.125,.035),b*.8+c*.5);
      float k=smoothstep(.36,.52,a+.25*(b-.47));vec3 q=mix(terra,mato,k);q*=.55+.95*c;
      float mar=smoothstep(-37.5,-41.,vW.y+3.*(b-.4));q=mix(q,vec3(.20,.165,.12)*(.6+.8*c),mar);
      q=mix(q,vec3(.028,.040,.017)*(.7+.7*b),smoothstep(320.,800.,D)*.75*(1.-mar));diffuseColor.rgb=q;H=c*.35+b*.5;`,
    normal: `float D=length(vW-cameraPosition);normal=normalize(mix(bumpN(normal,H*.5),normal,smoothstep(60.,260.,D)));`,
  })); chao.receiveShadow = true; g.add(chao);

  // água: reflexo do céu calculado direto da atmosfera, com ondas
  const agua = new THREE.Mesh(new THREE.CircleGeometry(16000, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: G, vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec3 vW;uniform float uTime;uniform vec3 uSunCol;${GLSL_SKY}${GLSL_NOISE}
      float w(vec2 p){float t=uTime*.55;return vnoise(vec3(p*.22+t*.25,t))*.55+vnoise(vec3(p*.6-t*.3,t*1.3))*.28+vnoise(vec3(p*1.9+t*.4,t*1.9))*.12;}
      void main(){vec3 v=vW-cameraPosition;float D=length(v);v/=D;float e=.35+D*.002,k=1.1/(1.+D*.0035);vec2 p=vW.xz;float h=w(p);
        vec3 N=normalize(vec3((h-w(p+vec2(e,0)))/e*k,1.,(h-w(p+vec2(0,e)))/e*k));vec3 R=reflect(v,N);R.y=abs(R.y)+.01;
        float F=.02+.98*pow(1.-max(dot(-v,N),0.),5.);F=min(F,.85);
        // margem refletida: perto do horizonte o reflexo pega o morro escuro
        float sombra=mix(.42,1.,smoothstep(.02,.22,R.y+.10*vfbm(vec3(p*.01,2.))));if(D>1500.)sombra=mix(sombra,1.,smoothstep(1500.,2500.,D));
        vec3 C=skyLUT(vec3(0,1,0))*vec3(.05,.10,.09)+skyLUT(normalize(R))*F*sombra;
        float s=max(dot(normalize(R),uSunDir),0.);C+=uSunCol*(pow(s,900.)*7.+pow(s,60.)*.10)*F;
        vec4 a=airLight(vW);gl_FragColor=vec4(mix(a.rgb,C,a.a),1.);}`,
  })); agua.position.y = AGUA; g.add(agua);

  // estrada
  const conc = std({ color: 0x8f8a82, roughness: .9 }, { color: 'diffuseColor.rgb*=.7+.55*vfbm(vW*vec3(.7,.25,.7));' });
  const asf = std({ color: 0x24242a, roughness: .85 }, { color: 'diffuseColor.rgb*=.75+.5*vnoise(vW*3.);' }), tinta = std({ color: 0xcfcabb, roughness: .7 }), amar = std({ color: 0xc99a2a, roughness: .7 });
  const P = new Pecas(), lz = []; conc.side = asf.side = tinta.side = amar.side = THREE.DoubleSide;
  for (const curva of rodovia) {
    const N = 180, est = curva.getSpacedPoints(N);
    const faixa = (perfil, m) => { // perfil: [[lado,alto],...]
      const p = [], id = []; est.forEach((q, i) => { const t = new THREE.Vector3().subVectors(est[Math.min(N, i + 1)], est[Math.max(0, i - 1)]).setY(0).normalize(); for (const [s, y] of perfil) p.push(q.x - t.z * s, q.y + y, q.z + t.x * s); });
      const k = perfil.length; for (let i = 0; i < N; i++) for (let j = 0; j < k - 1; j++) { const a = i * k + j; id.push(a, a + 1, a + k, a + 1, a + k + 1, a + k); }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(id); const n = q.toNonIndexed(); n.computeVertexNormals(); P.add(m, n);
    };
    faixa([[-3.6, 0], [3.6, 0]], asf); faixa([[-3.3, .02], [-3.15, .02]], tinta); faixa([[3.15, .02], [3.3, .02]], tinta); faixa([[-.1, .02], [.1, .02]], amar);
    for (const s of [-1, 1]) faixa([[s * 3.6, -.9], [s * 3.6, .85], [s * 3.95, .85], [s * 3.95, -.9], [s * 3.6, -.9]], conc); faixa([[-3.9, -.9], [3.9, -.9]], conc);
    est.forEach((q, i) => { if (i % 8 === 0) { const y = altura(q.x, q.z); if (q.y - y > 1.4) P.add(conc, new THREE.CylinderGeometry(.7, .9, q.y - y + 2, 12), M4(q.x, (q.y + y) / 2 - 1, q.z)); } });
    for (let i = 6; i < N; i += 7) { const s = (i / 7 | 0) % 2 ? 1 : -1, q = est[i], t = new THREE.Vector3().subVectors(est[Math.min(N, i + 1)], est[i - 1]).setY(0).normalize(), x = q.x - t.z * s * 3.78, z = q.z + t.x * s * 3.78; P.add(conc, new THREE.CylinderGeometry(.045, .06, 2.4, 6), M4(x, q.y + 1.9, z)); lz.push([x, q.y + 3.2, z, [1, .74, .42], .2 + .4 * i / N, 3.2]); }
  }
  // a rampa não tem pilares: é toda em balanço, presa ao eixo central da casa, como no projeto
  g.add(P.build());

  // cidadezinha no fundo do vale
  const C = new Pecas(), R = rng(21), tel = std({ color: 0x8a3b22, roughness: .9 }), par = std({ color: 0x8a7a62, roughness: .9 }), cid = [];
  const telhado = new THREE.ConeGeometry(.74, .5, 4).rotateY(Math.PI / 4);
  for (let i = 0; i < (hi ? 300 : 140); i++) {
    const z = -620 - R() * 420, x = rioX(z) - 40 - R() * R() * 330 - 34, y = altura(x, z); if (y < AGUA + 2) continue; const w = 8 + R() * 7, h = 6 + R() * 8, a = R() * 3;
    C.add(par, new THREE.BoxGeometry(1, 1, 1), M4(x, y + h / 2 - 1, z, 0, a, 0, w, h, w * .8)); C.add(tel, telhado, M4(x, y + h - 1 + w * .22, z, 0, a, 0, w * 1.05, w * .9, w * .9));
    for (let k = 0; k < 3; k++) cid.push([x + (R() - .5) * w, y + 2 + R() * h, z + w * .75, [1, .66 + R() * .14, .32], R(), 10 + R() * 9]);
  }
  { const z = -760, x = rioX(z) - 110, y = altura(x, z); C.add(par, new THREE.BoxGeometry(12, 34, 12), M4(x, y + 16, z)); C.add(tel, new THREE.ConeGeometry(9, 22, 4).rotateY(Math.PI / 4), M4(x, y + 44, z)); cid.push([x, y + 57, z, [1, .8, .5], .1, 22]); }
  g.add(C.build({ cast: false }));

  // floresta
  const tA = folhaTex('agulha'), tF = folhaTex('folha'), fA = matFolha(tA), fF = matFolha(tF), bark = casca(), perto = [[], [], [], []], longe = [[], []], r2 = rng(99), col = new THREE.Color();
  const tr = std({ color: 0x3a2c22, roughness: 1 }), cp = std({ roughness: .95, envMapIntensity: .7 }, { color: 'float n=vnoise(vW*.9);diffuseColor.rgb*=.45+1.1*n;', normal: 'float D=length(vW-cameraPosition);normal=normalize(mix(bumpN(normal,vfbm(vW*1.1)*1.2),normal,smoothstep(180.,520.,D)));', light: luzFolha });
  const quer = hi ? 21000 : 6500;
  for (let i = 0, t = 0; i < quer && t < quer * 4; t++) {
    const a = r2() * 6.283, r = 27 + 1650 * Math.pow(r2(), 1.55), x = Math.cos(a) * r, z = Math.sin(a) * r; if (z > 420 || (z > 150 && Math.abs(x) > 700)) continue;
    const y = altura(x, z); if (y < AGUA + 2.6 || evita(x, z)) continue; const dens = fbm(x * .012 + 3, z * .012, 3); if (dens < .30 + .1 * r2() || (r < 240 && r2() < .60)) continue;
    if (r < 240 && distEstrada(x, z) < 7) continue; if (r > 1500 && z < -1500) continue;
    const near = r < (hi ? 215 : 120), casaPerto = smooth(26, 75, r), ara = r2() < (near ? .80 : 1), s = (ara ? 16 + r2() * 9 : 10 + r2() * 6) * lerp(.66, 1.08, casaPerto);
    const m = M4(x, y - .3, z, (r2() - .5) * .07, r2() * 6.28, (r2() - .5) * .07, s * (.95 + r2() * .3), s, s * (.95 + r2() * .3));
    if (ara) col.setRGB(.085, .135, .042); else col.setRGB(.075, .125, .030); col.multiplyScalar(.7 + r2() * .65); if (r2() < .08) col.lerp(new THREE.Color(.22, .15, .03), .5); if (near) col.multiplyScalar(3.1);
    const L = near ? perto[(ara ? 0 : 2) + (i & 1)] : longe[i & 1]; L.push({ m: m.clone(), c: col.clone() }); i++;
    // algumas árvores perto da casa também ganham pisca-pisca
    if (r < 105 && z > -25 && r2() < .30) for (let k = 0; k < 130; k++) { const b = r2() * 6.283, u = r2() * 1.3 - .3, q = Math.sqrt(1 - Math.min(1, u * u)), R_ = s * (ara ? .36 : .39), h = s * (ara ? .10 : .27); lz.push([x + Math.cos(b) * q * R_, y + s * (ara ? .90 : .66) + u * h, z + Math.sin(b) * q * R_, [1, .55 + r2() * .1, .2], .15 + r2() * .6, .75]); }
  }
  const q = hi ? 30 : 11;
  [araucaria(1, fA, bark, q), araucaria(2, fA, bark, q), frondosa(3, fF, bark, q * 2.4 | 0), frondosa(4, fF, bark, q * 2.4 | 0)].forEach((p, i) => perto[i].length && g.add(instancias(p, perto[i])));
  [longeGeo(5, tr, cp), longeGeo(6, tr, cp)].forEach((p, i) => g.add(instancias(p, longe[i], { cast: false })));

  // capim e arbustos perto da casa
  const cap = canvasTex(128, 128, (c, w) => { const R = rng(8); for (let i = 0; i < 46; i++) { const x = R() * w, l = 100 + R() * 90; c.strokeStyle = `rgb(${l},${l},${l * .5})`; c.lineWidth = 2.2; c.beginPath(); c.moveTo(x, w); c.quadraticCurveTo(x + (R() - .5) * 20, w * .5, x + (R() - .5) * 60, R() * w * .5); c.stroke(); } });
  const mc = matFolha(cap), PG = new Pecas(); for (let k = 0; k < 3; k++) { const pl = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0); const n = pl.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); PG.add(mc, pl, new THREE.Matrix4().makeRotationY(k * 1.05)); }
  const lg = []; for (let i = 0; i < (hi ? 16000 : 3500); i++) { const a = r2() * 6.283, r = 8 + 120 * Math.sqrt(r2()), x = Math.cos(a) * r, z = Math.sin(a) * r, y = altura(x, z); if (y < AGUA + 3 || distEstrada(x, z) < 4.3) continue; const s = .8 + r2() * 1.3; lg.push({ m: M4(x, y - .1, z, 0, r2() * 6, 0, s * 1.4, s, s * 1.4).clone(), c: new THREE.Color(.30, .27, .08).multiplyScalar(.5 + r2() * .8) }); }
  const cm = instancias(PG, lg, { cast: false }); g.add(cm);

  // arbustos baixos em volta da casa, com luzinhas enroladas
  { const S = new Pecas(), Rs = rng(41), l = [], sl = []; tufo(S, fF, Rs, 0, .45, 0, .7, .5, .7, hi ? 90 : 36, .42); tufo(S, fF, Rs, .5, .3, .3, .5, .35, .5, hi ? 50 : 20, .4);
    for (let i = 0; i < (hi ? 210 : 90); i++) { const a = r2() * 6.283, r = 13 + 62 * Math.sqrt(r2()), x = Math.cos(a) * r, z = Math.sin(a) * r, y = altura(x, z); if (y < AGUA + 3 || distEstrada(x, z) < 6 || Math.hypot(x - 20, z - 60) < 13) continue; const s = 1 + r2() * 1.5; l.push({ m: M4(x, y - .1, z, 0, r2() * 6, 0, s).clone(), c: new THREE.Color(.20, .33, .08).multiplyScalar(.7 + r2() * .8) });
      if (i % 3 === 0) for (let k = 0; k < 34; k++) { const b = r2() * 6.283, u = r2(), q = Math.sqrt(1 - u * u); sl.push([x + Math.cos(b) * q * .85 * s, y + .3 * s + u * .7 * s, z + Math.sin(b) * q * .85 * s, [1, .56 + r2() * .1, .2], .1 + r2() * .5, .9]); } }
    g.add(instancias(S, l)); g.add(luzinhas(sl, { size: .06, power: 15 })); }

  // veleiro
  const B = new Pecas(), br = std({ color: 0xe8e6e0, roughness: .4 }), z0 = -30, x0 = rioX(z0) + 6; const casco = new THREE.SphereGeometry(1, 24, 12, 0, 6.3, Math.PI / 2, Math.PI / 2); B.add(br, casco, M4(0, 1, 0, 0, 0, 0, 1.6, 1.6, 5.6)); B.add(br, new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), M4(0, 1, 0, 0, 0, 0, 1.6, 1, 5.6)); B.add(br, new THREE.BoxGeometry(1.5, .7, 3), M4(0, 1.3, -.6)); B.add(br, new THREE.CylinderGeometry(.06, .08, 13, 6), M4(0, 7, .6));
  const barco = B.build(); barco.position.set(x0, AGUA - .2, z0); barco.rotation.y = .5; g.add(barco); for (let i = 0; i < 26; i++) { const k = i / 25; lz.push([x0 + Math.sin(.5) * lerp(5, -5, k), AGUA + lerp(2, 13.4, 1 - Math.abs(k * 2 - 1)), z0 + Math.cos(.5) * lerp(5, -5, k), [1, .7, .35], .3 + .3 * k, 1.6]); }
  const luzEstrada = () => luzinhas(lz, { size: .13, power: 16, twinkle: .25 }); g.add(luzEstrada(), luzinhas(cid, { size: .10, power: 7, twinkle: .25 }));
  return { group: g, folhas: { fA, fF: matFolha(tF, { color: 0x6f9440 }), bark }, barco };
}
