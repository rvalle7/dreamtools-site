// Árvore de Natal: milhares de ramos de pinheiro, bolas, festão, estrela e pisca-pisca.
import * as THREE from 'three';
import { rng, lerp, std, phys, M4, Pecas, canvasTex, luzinhas, G } from './util.js';

let tex;
const ramoTex = () => tex ??= canvasTex(512, 256, (c, w, h) => {
  const R = rng(4);
  const fio = (x0, y0, a, L, d) => {
    const x1 = x0 + Math.cos(a) * L, y1 = y0 + Math.sin(a) * L; c.strokeStyle = '#6a5236'; c.lineWidth = d ? 2.5 : 5; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    for (let t = 0; t < L; t += 1.7) for (const s of [-1, 1]) { const l = 95 + R() * 130, x = x0 + Math.cos(a) * t, y = y0 + Math.sin(a) * t, b = a + s * (.65 + R() * .55), k = (d ? 21 : 26) * (.7 + R() * .5) * (1 - .35 * t / L); c.strokeStyle = `rgb(${l * .62 | 0},${l | 0},${l * .60 | 0})`; c.lineWidth = 1.7; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * k, y + Math.sin(b) * k); c.stroke(); }
  };
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const x = 50 + i * 66; fio(x, h / 2, s * (.62 + R() * .2), 135 - i * 15, 1); } fio(4, h / 2, 0, w - 40, 0);
});

export function criarArvore({ H = 40, R = 11, ramos = 3000, bolas = 260, luzes = 1500, seed = 1, fase = [0, .8], tam = .1, forca = 22, hi = true, presentes = true }) {
  const g = new THREE.Group(), r = rng(seed), perfil = k => R * Math.pow(1 - k, .86) * (1 + .05 * Math.sin(k * 60)) + .02 * R;
  // ramo: plano dobrado para baixo na ponta
  const rg = new THREE.PlaneGeometry(1, .62, 4, 2).rotateX(-Math.PI / 2).translate(.5, 0, 0), p = rg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, -.16 * x * x + .10 * x - .34 * z * z); } rg.computeVertexNormals();
  const mat = std({ map: ramoTex(), alphaTest: .35, side: THREE.DoubleSide, roughness: .72, envMapIntensity: .8 }, {
    color: 'diffuseColor.a*=1.2;', normal: 'if(!gl_FrontFacing)normal=-normal;',
    light: 'vec3 Vd=normalize(vW-cameraPosition);reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,1.2,.5)*uSunCol*pow(max(dot(Vd,uSunDir),0.),5.)*.05;',
    // luz das lampadinhas batendo nos ramos vizinhos
    emissive: `float a=vnoise(vW*${(9 / R).toFixed(2)}),b=vnoise(vW*${(26 / R).toFixed(2)}+4.);totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.58,.22)*uLamp*uOn*(.35+3.6*pow(a*.55+b*.6,4.));`,
  });
  const im = new THREE.InstancedMesh(rg, mat, ramos), col = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < ramos; i++) {
    const k = 1 - Math.pow(1 - (i + r()) / ramos * .998, .74), rr = perfil(k), a = i * 2.39996 + r() * .3, dentro = r() * .5, L = Math.max(R * .045, rr * (.55 + r() * .25)) * (1 - dentro * .25), base = Math.max(0, rr - L) * (1 - dentro * .6);
    e.set((r() - .5) * .9, -a, lerp(-.32, .55, Math.pow(k, 2.2)) + (r() - .5) * .3, 'YXZ'); q.setFromEuler(e);
    m.compose(new THREE.Vector3(Math.cos(a) * base, k * H * .965 + H * .02, Math.sin(a) * base), q, new THREE.Vector3(L * (1.02 + r() * .16), L, L * (.85 + r() * .4))); im.setMatrixAt(i, m);
    col.setRGB(.13, .42, .15).multiplyScalar(lerp(1.05, .4, dentro * 1.7) * (.75 + r() * .5)); im.setColorAt(i, col);
  }
  im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); g.add(im);
  const P = new Pecas(), tronco = std({ color: 0x3d2a1c, roughness: 1 }), escuro = std({ color: 0x06110a, roughness: 1 }), ouro = std({ color: 0xffc45a, metalness: 1, roughness: .22 }, { emissive: 'totalEmissiveRadiance+=vec3(1.,.62,.22)*uLamp*uOn*.5;' });
  P.add(tronco, new THREE.CylinderGeometry(R * .05, R * .07, H * .14, 10), M4(0, H * .02, 0)); P.add(escuro, new THREE.ConeGeometry(R * .5, H * .7, 14), M4(0, H * .39, 0));
  const est = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, d = i % 2 ? .42 : 1; est[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d); } est.closePath();
  const ep = [], ev = est.getPoints(); for (let i = 0; i < 10; i++) { const a = ev[i], b = ev[(i + 1) % 10]; ep.push(0, 0, .34, a.x, a.y, 0, b.x, b.y, 0, 0, 0, -.34, b.x, b.y, 0, a.x, a.y, 0); } const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3)); eg.computeVertexNormals(); const es = R * .16;
  const em = std({ color: 0xffd27a, metalness: 1, roughness: .18 }, { emissive: 'totalEmissiveRadiance+=vec3(1.,.60,.20)*uLamp*uOn*(.35+.9*pow(clamp(normalize(vNormal).x*.6+.55,0.,1.),2.));' });
  P.add(em, eg, M4(0, H * 1.012 + es * .75, 0, 0, .1, 0, es)); P.add(ouro, new THREE.CylinderGeometry(R * .006, R * .012, H * .05, 6), M4(0, H * .985, 0));

  // superfície: ponto na casca do cone
  const casca = (k, a, f = 1) => [Math.cos(a) * perfil(k) * f, k * H * .965 + H * .01, Math.sin(a) * perfil(k) * f];
  const bg = new THREE.SphereGeometry(1, hi ? 28 : 16, hi ? 18 : 10), bm = phys({ metalness: .95, roughness: .13, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.25 }, { emissive: 'float f=vnoise(vW*7.);totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.7,.4)*uLamp*uOn*(.16+.9*pow(f,6.));' });
  const bi = new THREE.InstancedMesh(bg, bm, bolas), CB = [0xd40d18, 0xd40d18, 0xf2a93a, 0xf2a93a, 0xdfe4ec, 0x9b0f3a], cap = [];
  for (let i = 0; i < bolas; i++) { const k = .985 * (1 - Math.pow(1 - (i + .5) / bolas * .985, .72)), a = i * 2.39996 * 1.7 + r(), s = R * lerp(.040, .017, k) * (.8 + r() * .55), c = casca(k, a, 1.0 + .02 * r()); m.compose(new THREE.Vector3(c[0], c[1] - s * 1.2, c[2]), q.identity(), new THREE.Vector3(s, s, s)); bi.setMatrixAt(i, m); bi.setColorAt(i, col.set(CB[r() * CB.length | 0])); P.add(ouro, new THREE.CylinderGeometry(.24, .24, .3, 8), M4(c[0], c[1] - s * .18, c[2], 0, 0, 0, s)); }
  bi.castShadow = true; bi.computeBoundingSphere(); g.add(bi);
  // festão prateado em espiral
  const fp = [], fn = []; const V = 9; for (let i = 0; i < (hi ? 9000 : 3000); i++) { const t = r(), k = t * .95, a = t * V * 6.283 + .8, c = casca(k, a, 1.01), s = R * .028 * (1.1 - k), d = [r() - .5, r() - .5, r() - .5], u = [r() - .5, r() - .5, r() - .5]; const y = c[1] - R * .03 * Math.abs(Math.sin(a * 6)); for (const w of [[0, 0], [1, 0], [1, .16]]) { fp.push(c[0] + (d[0] * w[0] * 2 + u[0] * w[1]) * s * 1.3, y + (d[1] * w[0] * 2 + u[1] * w[1]) * s * 1.3, c[2] + (d[2] * w[0] * 2 + u[2] * w[1]) * s * 1.3); fn.push(u[0], u[1] + .3, u[2]); } }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(fn, 3)); fg.normalizeNormals();
  g.add(new THREE.Mesh(fg, std({ color: 0xd8dde6, metalness: 1, roughness: .28, side: THREE.DoubleSide }, { emissive: 'totalEmissiveRadiance+=vec3(1.,.72,.45)*uLamp*uOn*.22*pow(vnoise(vW*5.),3.);' })));
  if (presentes) {
    const cx = [std({ color: 0xb3121c, roughness: .42 }), std({ color: 0x0f5a34, roughness: .42 }), std({ color: 0xe9e2d2, roughness: .5 })];
    for (let i = 0; i < 16; i++) { const a = i * .393 + r() * .3, d = R * (.92 + r() * .3), s = R * (.10 + r() * .09), h = s * (.6 + r() * .6), M = M4(Math.cos(a) * d, h / 2, Math.sin(a) * d, 0, r() * 3, 0), add = (mt, x, y, z, ox = 0, oy = 0, oz = 0) => P.add(mt, new THREE.BoxGeometry(x, y, z).translate(ox, oy, oz), M.clone()); add(cx[i % 3], s, h, s); add(ouro, s * 1.02, h * 1.02, s * .14); add(ouro, s * .14, h * 1.02, s * 1.02); for (const u of [-1, 1]) P.add(ouro, new THREE.TorusGeometry(s * .15, s * .035, 6, 14), M.clone().multiply(M4(u * s * .13, h / 2 + s * .1, 0, 0, 0, u * .6))); }
  }
  g.add(P.build());
  const L = []; for (let i = 0; i < luzes; i++) { const t = (i + .5) / luzes, k = .985 * (1 - Math.pow(1 - t * .992, .66)), a = i % 3 ? k * 15 * 6.283 + (i % 2) * .02 : r() * 6.283, c = casca(k, a, .97 + r() * .08); L.push([...c, r() < .84 ? [1, .60, .22] : [[1, .12, .06], [.25, .9, .35], [1, .9, .7], [.3, .5, 1]][r() * 4 | 0], lerp(fase[0], fase[1], k), .75 + r() * .5]); }
  g.add(luzinhas(L, { size: tam, power: forca })); g.add(luzinhas([[0, H * 1.012 + es * .75, 0, [1, .75, .4], fase[1] + .1, 1]], { size: R * .10, power: 5, twinkle: .2 }));
  g.userData.topo = H; return g;
}
