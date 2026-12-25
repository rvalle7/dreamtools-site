// Casa Torre: a casa do projeto, reconstruída a partir das medidas do modelo original (planta.js),
// com materiais, jardim, gente, piscina e luzinhas feitos em código.
import * as THREE from 'three';
import { rng, lerp, std, phys, M4, Pecas, canvasTex, luzinhas, smooth } from './util.js';
import { tufo, galho, matFolha } from './terreno.js';
import { criarArvore } from './arvore.js';
import { carroSimples, criarCarro } from './carro.js';
import { M, B } from './planta.js';

const D = Math.PI / 180, V3 = (x, y, z) => new THREE.Vector3(x, y, z), CX = -.1, CZ = -.9;
export const PISO = { jardim: 12.13, sacada: 15.9, terraco: 19.13, heliponto: 19.45 };

// Descompacta a planta: posições, normais, cor e quanto de céu cada ponto enxerga (o resto é luz de dentro)
async function abrirPlanta() {
  const bin = Uint8Array.from(atob(B), c => c.charCodeAt(0)), b = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), out = {}; let o = 0;
  const lin = Float32Array.from({ length: 256 }, (_, i) => { const x = i / 255; return x < .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; });
  for (const h of M.head) {
    const n = h.n, P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Float32Array(n * 3), A = new Float32Array(n);
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++, o += 2) P[i * 3 + k] = (b[o] | b[o + 1] << 8) / 65535 * h.s[k] + h.lo[k];
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++, o++) N[i * 4 + k] = b[o] << 24 >> 24;
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++, o++) C[i * 3 + k] = lin[b[o]];
    for (let i = 0; i < n; i++, o++) A[i] = b[o] / 255;
    const I = new Uint32Array(h.i), q = h.i; let a = 0; for (let i = 0; i < q; i++) { const z = (b[o + i] | b[o + q + i] << 8 | b[o + 2 * q + i] << 16 | b[o + 3 * q + i] << 24) >>> 0; a += (z >>> 1) ^ -(z & 1); I[i] = a; } o += q * 4;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('ceu', new THREE.BufferAttribute(A, 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); out[h.c] = g;
  } return out;
}
// caminho de pontos com espaçamento constante
function passos(L, d) { const o = []; let s = 0; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); while (s < l) { const k = s / l; o.push([lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]); s += d; } s -= l; } return o; }
function contorno(tab, ok, dr = 0) { const seg = []; let c = []; for (const [a, r, h] of [...tab, ...tab.map(q => [q[0] + 360, q[1], q[2]])]) { const p = ok(a % 360, r, h) ? [CX + Math.sin(a * D) * (r + dr), h, CZ + Math.cos(a * D) * (r + dr)] : null, u = c[c.length - 1]; if (!p || (u && Math.hypot(p[0] - u[0], p[2] - u[2]) > 2.4)) { if (c.length > 3) seg.push(c); c = p ? [p] : []; } else c.push(p); } if (c.length > 3) seg.push(c); seg.sort((x, y) => y.length - x.length); return seg[0] ?? []; }

const folhaPalma = () => canvasTex(256, 512, (c, w, h) => { const R = rng(6); c.strokeStyle = '#c9c48a'; c.lineWidth = 7; c.beginPath(); c.moveTo(w / 2, h); c.lineTo(w / 2, 8); c.stroke(); for (let i = 0; i < 78; i++) { const t = i / 78, y = h * (.97 - .95 * t), l = w * .48 * Math.pow(Math.sin(Math.PI * Math.min(1, .16 + t * .86)), .6), v = 130 + R() * 110; for (const s of [-1, 1]) { c.fillStyle = `rgb(${v * .86 | 0},${v | 0},${v * .5 | 0})`; c.beginPath(); c.moveTo(w / 2, y + 3); c.quadraticCurveTo(w / 2 + s * l * .5, y - 12, w / 2 + s * l, y - 30 - R() * 14); c.quadraticCurveTo(w / 2 + s * l * .5, y - 1, w / 2, y - 5); c.fill(); } } });

export async function criarCasa(folhas, hi) {
  const g = new THREE.Group(), P = new Pecas(), L = [], R = rng(12), geo = await abrirPlanta();
  const vpars = 'attribute float ceu;varying float vA;', pars = 'varying float vA;', vert = 'vA=ceu;';
  // luz dos ambientes: aparece onde o ponto não enxerga o céu
  const dentro = k => `float ins=(1.-smoothstep(.10,.66,vA))*smoothstep(5.3,6.6,vW.y)*smoothstep(21.,18.4,length(vW.xz-vec2(0.,-1.)));float sala=vnoise(vec3(vW.xz*.16,floor((vW.y-.6)/3.7)*7.));totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(1.,.60,.27),vec3(1.,.80,.55),sala)*uLamp*uOn*ins*(.45+1.1*sala)*${k.toFixed(2)};`;
  const sombra = 'float ab=mix(.16,1.,smoothstep(0.,.85,vA));reflectedLight.indirectDiffuse*=ab;reflectedLight.indirectSpecular*=ab;';
  const comCeu = (o, p = {}, k = 1.9) => std({ side: THREE.DoubleSide, ...o }, { vpars, pars, vert, ...p, emissive: (p.emissive ?? '') + dentro(k), light: sombra + (p.light ?? '') });
  const conc = comCeu({ color: 0xb3aca1, roughness: .86 }, {
    // concreto com a marca das tábuas da fôrma, manchas de chuva e furos de ancoragem
    color: `float b=vW.y/.24,i=floor(b),f=fract(b);float ang=atan(vW.x,vW.z)*17.;float junta=floor(ang/3.4+hash1(vec3(i,2.,1.))*3.);
      float tom=hash1(vec3(i,junta,4.));float veio=vnoise(vec3(vW.x*.9,vW.y*26.,vW.z*.9));float man=vfbm(vW*vec3(.28,.10,.28));float esc=vfbm(vec3(ang*.9,vW.y*.16,3.));
      float fw=fwidth(b),lin=mix(smoothstep(0.,.05+fw,f)*smoothstep(1.,.95-fw,f),.9,clamp(fw*2.2,0.,1.));veio=mix(veio,.5,clamp(fw*3.,0.,1.));float fora=smoothstep(.1,.35,vA);
      diffuseColor.rgb*=mix(1.12,(.93+.09*tom)*(.94+.10*veio)*mix(.86,1.,lin)*mix(.62,1.30,man)*mix(1.,.66,smoothstep(.46,.72,esc)*.85),fora);diffuseColor.rgb*=mix(vec3(1.03,1.,.95),vec3(.96,1.,1.03),man);
      H=man*.05+vnoise(vW*3.)*.012+vnoise(vW*11.)*.004;`, normal: 'float D=length(vW-cameraPosition);normal=normalize(mix(bumpN(normal,H),normal,smoothstep(30.,110.,D)));', rough: 'roughnessFactor*=.9+.2*vnoise(vW*6.);',
  });
  const cor = comCeu({ vertexColors: true, roughness: .62 }), metal = comCeu({ color: 0x9aa0a8, metalness: .9, roughness: .3 }, { // o brasão da frente é dourado
    color: 'if(vW.y>5.5&&vW.y<12.4&&length(vW.xz)>19.)diffuseColor.rgb=vec3(.72,.33,.05);', emissive: 'if(vW.y>5.5&&vW.y<12.4&&length(vW.xz)>19.)totalEmissiveRadiance+=vec3(1.,.42,.07)*uLamp*uOn*.40;' }, .5);
  const hex = comCeu({ color: 0xa8a69f, roughness: .7 }, { // piso sextavado do terraço
    color: `vec2 p=vW.xz*2.6,s=vec2(1.,1.7320508);vec2 a=mod(p,s)-s*.5,b2=mod(p-s*.5,s)-s*.5;vec2 q=dot(a,a)<dot(b2,b2)?a:b2;vec2 id=p-q;vec2 r=abs(q);float d=.5-max(dot(r,vec2(.5,.8660254)),r.x);float fw=fwidth(p.x)+fwidth(p.y);float t=hash1(vec3(floor(id*4.+.5),2.));diffuseColor.rgb*=mix(1.,mix(.55,1.28,t),1.-clamp(fw*.8,0.,.75))*mix(1.,smoothstep(0.,.05+fw*.4,d)*.45+.55,1.-clamp(fw*1.2,0.,1.));` });
  const grama = comCeu({ color: 0x4b6a22, roughness: 1 }, { color: 'float n=vfbm(vW*2.5),m=vnoise(vW*vec3(16.,3.,16.));diffuseColor.rgb*=.40+.85*n+.45*m;H=m*.05;', normal: 'float D=length(vW-cameraPosition);normal=normalize(mix(bumpN(normal,H),normal,smoothstep(12.,50.,D)));' }, 1);
  const asf = comCeu({ color: 0x26262c, roughness: .82 }, { color: 'diffuseColor.rgb*=.7+.4*vnoise(vW*3.)+.35*vfbm(vW*.4);' }, 1);
  const vidro = phys({ color: 0x9fc4c0, roughness: .03, transparent: true, opacity: .15, envMapIntensity: 1.7, side: THREE.DoubleSide, depthWrite: false });
  const agua = phys({ color: 0x1a7f94, roughness: .04, envMapIntensity: 1.5, side: THREE.DoubleSide }, { color: 'float az=vnoise(vW*vec3(.5,1.,.5));diffuseColor.rgb*=.7+.6*az;H=vnoise(vec3(vW.xz*2.2+uTime*.3,uTime*.7))*.05+vnoise(vec3(vW.xz*6.-uTime*.4,uTime))*.015;', normal: 'normal=bumpN(normal,H);',
    emissive: 'vec2 c=vW.xz*1.7;float w1=abs(vnoise(vec3(c,uTime*.5))-.5),w2=abs(vnoise(vec3(c*1.9+3.,uTime*.7))-.5);float ca=pow(1.-min(1.,(w1+w2)*2.),4.);totalEmissiveRadiance+=vec3(.03,.52,.72)*uLamp*uOn*(.55+2.2*ca);' });
  for (const [k, m] of Object.entries({ conc, cor, metal, hex, grama, asf, vidro, agua })) { const q = new THREE.Mesh(geo[k], m); q.castShadow = k !== 'vidro' && k !== 'agua'; q.receiveShadow = true; if (k === 'vidro') q.renderOrder = 2; g.add(q); }

  const liso = std({ color: 0xd8d3c8, roughness: .7, side: THREE.DoubleSide }), met = std({ color: 0x9aa0a8, metalness: .9, roughness: .35 }), preto = std({ color: 0x17181b, roughness: .5, metalness: .4 });
  const globo = std({ color: 0xfff4e0, roughness: .4 }, { emissive: 'totalEmissiveRadiance+=vec3(1.,.80,.52)*uLamp*9.;' });
  const quente = () => [1, .58 + R() * .07, .22], S = PISO;

  // ---- vegetação: trepadeiras, frutíferas e palmeiras nos lugares do projeto
  const fr = { maca: 0xc2121c, manga: 0xe08a1c, laranja: 0xf07a12, limao: 0xd6d43a, rosas: 0xd42a4a, amarelas: 0xf2b820 }, fm = {}; for (const k in fr) fm[k] = std({ color: fr[k], roughness: .45 }); const bola = new THREE.IcosahedronGeometry(1, 1);
  for (const [id, tipo, m, q] of M.tufos) {
    const arv = /^d[2-5]$/.test(id); for (let i = 0; i < q.length; i += 3) {
      const x = q[i], y = q[i + 1], z = q[i + 2];
      if (tipo === 'L') { if (!hi && i % 2) continue; arv ? tufo(P, folhas.fF, R, x, y, z, .55, .42, .55, hi ? 5 : 3, .52) : tufo(P, folhas.fF, R, x, y, z, .16, .2, .16, 2, .34); if (arv ? i % 4 === 0 : i % 7 === 0) L.push([x + (R() - .5) * .5, y + .1, z + (R() - .5) * .5, quente(), .15 + R() * .5, arv ? .8 : .6]); }
      else { const s = arv ? .12 : .085; P.add(fm[m] ?? fm.amarelas, bola, M4(x, y, z, 0, 0, 0, s)); }
    }
  }
  const palma = matFolha(folhaPalma(), { color: 0xb4d455, alphaTest: .3 }), fronde = new THREE.PlaneGeometry(1, 1, 2, 7).translate(0, .5, 0);
  { const p = fronde.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x * .46, y * (1 - .30 * y * y), .72 * y * y + Math.abs(x) * -.22); } const n = fronde.attributes.normal; for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i) * 1.2, 1, .15 + p.getY(i) * .5).normalize(); n.setXYZ(i, v.x, v.y, v.z); } }
  const palmeira = (x, y, z, s) => { const n = hi ? 11 : 8; for (let i = 0; i < n; i++) { const a = i * 2.4 + R(), e = .05 + .55 * (i / n) + R() * .15, l = s * (.8 + R() * .5); P.add(palma, fronde, M4(x + Math.sin(a) * .12, y, z + Math.cos(a) * .12, e, a, 0, l)); } if (!(x < -9 && y > 20.5)) for (let k = 0; k < 4; k++) P.add(folhas.bark, new THREE.CylinderGeometry(.03, .045, s * .5, 5, 1, true), M4(x + (R() - .5) * .25, y + s * .15, z + (R() - .5) * .25, (R() - .5) * .2, 0, (R() - .5) * .2)); };
  const ilha = [7.7, 7.1]; // canteiro ao lado do heliponto: palmeiras e a árvore de Natal do terraço
  for (const [x, y, z, s] of M.arb) { if (y < -10) { tufo(P, folhas.fF, R, x, y, z, s * .5, s * .45, s * .5, hi ? 40 : 18, .6); continue; } if (Math.hypot(x - ilha[0], z - ilha[1]) < 2.5) continue; const y0 = y - s * .5; if (s > 1.25) { palmeira(x, y0 - .1, z, s * 1.15); if (s > 1.9) tufo(P, folhas.fF, R, x, y0 + .3, z, .7, .35, .7, 14, .45); } else tufo(P, folhas.fF, R, x, y, z, s * .55, s * .5, s * .55, hi ? 26 : 12, s * .42); if (R() < .6) for (let k = 0; k < 9; k++) { const a = R() * 6.28; L.push([x + Math.cos(a) * s * .5, y + (R() - .2) * s * .6, z + Math.sin(a) * s * .5, quente(), .2 + R() * .5, .7]); } }

  // cerca-viva do terraço e flores no gramado
  const flor = [fm.rosas, fm.amarelas, fm.laranja, std({ color: 0xf2eef4, roughness: .6 }), std({ color: 0x8a4ad0, roughness: .6 })];
  const _t = contorno(M.terr, (a, r, h) => h > 19.8, -.55), _j = contorno(M.jar, (a, r, h) => r > 17.2 && h < 13.9);
  for (const [x, y, z] of passos(_t, .5)) { const a = Math.atan2(x, z) / D; if (a > -62 && a < 62 && R() < .75) continue; tufo(P, folhas.fF, R, x, 19.75 + R() * .15, z, .34, .5, .34, hi ? 9 : 4, .42); if (R() < .3) P.add(flor[R() * 5 | 0], bola, M4(x + (R() - .5) * .4, 20.1 + R() * .2, z + (R() - .5) * .4, 0, 0, 0, .07)); }
  for (const [x, y, z] of passos(_j, 1.1)) { const q = Math.hypot(x, z), ux = x / q, uz = z / q; if (x > 14 && z < 9) continue; for (let k = 0; k < 3; k++) { const d = .8 + R() * 1.5, X = x - ux * d + (R() - .5), Z = z - uz * d + (R() - .5); tufo(P, folhas.fF, R, X, S.jardim + .18, Z, .28, .22, .28, hi ? 6 : 3, .3); if (R() < .8) P.add(flor[R() * 5 | 0], bola, M4(X + (R() - .5) * .3, S.jardim + .38, Z + (R() - .5) * .3, 0, 0, 0, .065)); } }

  // ---- churrasqueira acesa: brasa, grelha, espetos e a travessa no balcão
  { const cx = -15.95, cz = -1.78, y = 20.08, brasa = std({ color: 0x1a0e0a, roughness: 1 }, { emissive: 'totalEmissiveRadiance+=vec3(1.,.17,.02)*(.12+1.1*smoothstep(.45,.75,vnoise(vW*14.)));' }), aco = std({ color: 0xb8bcc0, roughness: .3, metalness: .9 }), carne = std({ color: 0x6a2c16, roughness: .55 }), pao = std({ color: 0xd09a4a, roughness: .7 });
    P.add(brasa, new THREE.BoxGeometry(.56, .07, 1.5), M4(cx, y, cz)); for (let k = 0; k < 60; k++) P.add(brasa, bola, M4(cx + (R() - .5) * .5, y + .05, cz + (R() - .5) * 1.4, R(), R(), R(), .035 + R() * .03));
    for (const q of [-.3, .3]) P.add(aco, new THREE.CylinderGeometry(.012, .012, 1.56, 6), M4(cx + q, y + .22, cz, Math.PI / 2)); for (let k = 0; k < 7; k++) { const z = cz - .66 + k * .22; P.add(aco, new THREE.CylinderGeometry(.008, .008, .95, 5), M4(cx + .1, y + .24, z, 0, 0, Math.PI / 2)); for (let i = 0; i < 4; i++) P.add(i === 3 && k % 2 ? pao : carne, new THREE.SphereGeometry(1, 8, 6), M4(cx - .24 + i * .15, y + .25, z, 0, R(), 0, .075, .055, .065)); }
    P.add(aco, new THREE.CylinderGeometry(.24, .2, .03, 20), M4(-14.6, 20.16, -3.1)); for (let k = 0; k < 9; k++) P.add(k % 3 ? carne : pao, bola, M4(-14.6 + (R() - .5) * .3, 20.21, -3.1 + (R() - .5) * .3, 0, R(), 0, .06)); }

  // ---- postes-globo, placas solares, biruta e bandeira
  const terr = contorno(M.terr, (a, r, h) => h > 19.8), jar = contorno(M.jar, (a, r, h) => r > 17.2 && h < 13.9), torre = contorno(M.terr, (a, r, h) => r > 17.4 && h < 19.5);
  for (const [x, y, z] of passos(terr, 6.1)) { const k = .985; P.add(met, new THREE.CylinderGeometry(.03, .04, 1.7, 8), M4(x * k, y + .75, z * k)); P.add(globo, new THREE.SphereGeometry(.15, 16, 10), M4(x * k, y + 1.7, z * k)); L.push([x * k, y + 1.7, z * k, [1, .82, .56], 0, 2.6]); }
  for (const [x, z] of [[-9.5, 13.6], [4.8, 19.6], [15.8, 15.2], [21.5, 6.5], [-4.6, 15.6]]) { P.add(met, new THREE.CylinderGeometry(.04, .06, 2.0, 10), M4(x, S.jardim + 1, z)); P.add(globo, new THREE.SphereGeometry(.18, 18, 12), M4(x, S.jardim + 2.1, z)); L.push([x, S.jardim + 2.1, z, [1, .8, .5], 0, 3]); }
  // placas solares no alto da torre
  { const pl = phys({ color: 0x0c1424, roughness: .12, metalness: .3, clearcoat: 1, side: THREE.DoubleSide }, { color: 'vec2 q=abs(fract(vO.xz*vec2(3.1,3.1))-.5);diffuseColor.rgb+=.10*step(.47,max(q.x,q.y));' }); const am = torre.map(p => Math.atan2(p[0] - CX, p[2] - CZ)), a0 = Math.min(...am.map(a => a < 0 ? a + 6.283 : a)), a1 = Math.max(...am.map(a => a < 0 ? a + 6.283 : a)); for (let i = 0; i < 9; i++) { const a = lerp(a0 + .22, a1 - .05, (i + .5) / 9); P.add(pl, new THREE.BoxGeometry(1.15, .05, 2.05), M4(CX + Math.sin(a) * 16.7, 25.36, CZ + Math.cos(a) * 16.7, .05, a, 0)); } }
  const mastro = V3(-16.9, 25.2, -1.9); P.add(met, new THREE.CylinderGeometry(.04, .07, 4.4, 8), M4(mastro.x, mastro.y + 2.2, mastro.z)); g.userData.biruta = mastro.clone().add(V3(0, 4.2, 0));
  const bx = 11.9, bz = -9.3; P.add(met, new THREE.CylinderGeometry(.035, .05, 4.6, 8), M4(bx, 21.4, bz));
  const band = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.6, 26, 10).translate(1.15, 0, 0), std({ side: THREE.DoubleSide, roughness: .8 }, { vert: 'float k=position.x/2.3;transformed.z+=sin(uTime*4.2-position.x*3.2+position.y)*.17*k;transformed.y+=sin(uTime*2.1-position.x*1.5)*.06*k-.12*k*k;', color: 'vec2 p=vec2(vO.x-1.15,vO.y);vec3 c=vec3(.0,.24,.05);if(abs(p.x)/.95+abs(p.y)/.62<1.)c=vec3(.90,.62,.0);float r=length(p);if(r<.36){c=vec3(.005,.02,.20);if(abs(length(p-vec2(-.12,-.72))-.80)<.035)c=vec3(.8);}diffuseColor.rgb=c;' })); band.position.set(bx, 22.8, bz); band.rotation.y = -.5; band.castShadow = true; g.add(band);

  // gente na varanda e no jardim
  const peles = [0xc68d6c, 0x8d5a3d, 0xe0ac8a].map(color => std({ color, roughness: .6 })), cabelos = [0x1b120c, 0x5a3a1e, 0x8d8d8d].map(color => std({ color, roughness: .9 }));
  const sap = std({ color: 0x1c1512, roughness: .5 }), gorro = std({ color: 0xc01018, roughness: .8 });
  const gente = (x, y, z, ry, c1, c2_, h = 1) => { const M = M4(x, y, z, 0, ry, 0, h), a = (m, geo, X, Y, Z, rx = 0, rz = 0) => P.add(m, geo, M.clone().multiply(M4(X, Y, Z, rx, 0, rz))), pe = peles[R() * 3 | 0], cb = cabelos[R() * 3 | 0]; for (const s of [-1, 1]) { a(c2_, new THREE.CapsuleGeometry(.075, .68, 4, 10), s * .1, .42, 0); a(c1, new THREE.CapsuleGeometry(.05, .5, 4, 8), s * .25, 1.12, .06, -.25, s * .16); } a(c1, new THREE.CapsuleGeometry(.165, .42, 6, 14).scale(1, 1, .7), 0, 1.13, 0); a(pe, new THREE.SphereGeometry(.105, 16, 12).scale(.9, 1.12, 1), 0, 1.63, 0); a(cb, new THREE.SphereGeometry(.112, 16, 10, 0, 6.3, 0, 1.6).scale(.95, 1.1, 1.05), 0, 1.655, -.015); for (const s of [-1, 1]) { a(pe, new THREE.SphereGeometry(.05, 10, 8).scale(.8, 1.3, .9), s * .295, .84, .135); a(sap, new THREE.CapsuleGeometry(.055, .12, 4, 8).rotateX(Math.PI / 2), s * .1, .045, .05); } a(pe, new THREE.CylinderGeometry(.05, .055, .12, 10), 0, 1.5, 0);
    if (R() < .55) { a(gorro, new THREE.ConeGeometry(.115, .26, 14), 0, 1.84, -.05, -.45); a(liso, new THREE.TorusGeometry(.108, .03, 8, 18).rotateX(Math.PI / 2), 0, 1.735, -.005); a(liso, new THREE.SphereGeometry(.036, 10, 8), 0, 1.955, -.115); } };
  const rp = [0xe9e6df, 0xb01824, 0x27405f, 0x2f6a4a, 0xd48a2a].map(c => std({ color: c, roughness: .85 })), ca = [0x23252b, 0x4a3c2e].map(c => std({ color: c, roughness: .9 }));
  const T = S.terraco, J = S.jardim, SC = S.sacada;
  for (const [x, y, z, ry, a, b, h] of [
    [-6.3, SC, 15.0, .4, 0, 0], [-4.6, SC, 15.3, -1.0, 3, 1], [-.9, SC, 16.0, .5, 1, 0], [.8, SC, 15.7, -.7, 0, 1], [11.0, SC, 11.4, .9, 2, 0],           // sacadas
    [-10.6, T, 8.6, 1.9, 1, 0], [-9.7, T, 8.9, -1.6, 2, 1], [-12.3, T, -1.6, -1.6, 0, 0], [-12.0, T, -3.2, -1.9, 4, 1], [3.6, T, 10.9, .1, 3, 0], [4.5, T, 10.9, -.3, 1, 1], [-1.2, T, 11.6, .1, 4, 0, .68], [11.9, T, -.4, -1.2, 0, 1], [6.6, T, -11.2, .4, 2, 0], [-7.6, T, -9.6, .8, 1, 1], // terraço
    [-9.3, J, 13.0, 1.3, 1, 0], [-8.4, J, 13.2, -1.4, 2, 1], [3.2, J, 17.9, .2, 4, 0, .68], [4.0, J, 18.3, -.9, 1, 1, .7], [9.8, J, 17.2, .5, 0, 0], [10.6, J, 16.9, -.8, 3, 1], [18.5, J, 10.8, .9, 2, 0], [17.3, 12.12, -6.5, 2.4, 0, 0]]) gente(x, y, z, ry, rp[a], ca[b], h ?? 1);

  // ---- luzinhas: cascatas nos parapeitos, linhas na torre, varais sobre a piscina e o jardim, e a rampa inteira
  const linha = (pts, passo, f0, f1, casc, dy = .02) => { const q = passos(pts, passo); q.forEach(([x, y, z], i) => { const f = lerp(f0, f1, i / q.length); L.push([x, y + dy, z, quente(), f, 1]); if (casc) { const n = 1 + (Math.sin(i * 12.9) * .5 + .5) * casc | 0; for (let j = 1; j <= n; j++) L.push([x + (R() - .5) * .04, y - j * .17, z, quente(), f + .04 * j, .8]); } }); };
  linha(jar.map(p => { const a = Math.atan2(p[0] - 3, p[2] + 1); return [p[0] + Math.sin(a) * .07, p[1], p[2] + Math.cos(a) * .07]; }), .30, 0, .55, 5);
  linha(contorno(M.terr, (a, r, h) => h > 19.8, .07), .30, .25, .75, 3);
  const to = contorno(M.terr, (a, r, h) => r > 17.4 && h < 19.5, .07); if (to.length) { linha(to.map(p => [p[0], 25.36, p[2]]), .28, .4, .8, 4); }
  for (const b of M.bor) linha(b, .62, .05, .6, 0, .05);
  // postes baixos na mureta da rampa, como no projeto
  for (const b of M.bor) for (const [x, y, z] of passos(b, 9)) { P.add(met, new THREE.CylinderGeometry(.045, .05, .9, 8), M4(x, y + .45, z)); P.add(globo, new THREE.CylinderGeometry(.075, .075, .22, 10), M4(x, y + .98, z)); L.push([x, y + .98, z, [1, .76, .45], .1, 2.6]); }
  const varal = (A, C, n, bar, f) => { for (let i = 1; i < n; i++) { const k = i / n, p = A.clone().lerp(C, k); p.y -= Math.sin(k * Math.PI) * bar; L.push([p.x, p.y, p.z, i % 2 ? quente() : [[1, .15, .08], [.2, .9, .3], [1, .62, .22]][i % 3], f + .3 * k, 1]); } };
  for (let v = 0; v < 9; v++) { const a = (-52 + v * 19) * D, i = jar[Math.min(jar.length - 1, Math.round(v / 8 * (jar.length - 1)))]; varal(V3(CX + Math.sin(a) * 14.9, 20.1, CZ + Math.cos(a) * 14.9), V3(i[0], i[1] + .15, i[2]), 24, 1.0, .4); }
  for (let v = 0; v < 7; v++) { const a = (150 + v * 22) * D; varal(V3(-15 + v * .1, 24.6, -6), V3(CX + Math.sin(a) * 14.3, 21.7, CZ + Math.cos(a) * 14.3), 34, 1.5, .45); }

  g.add(P.build(), luzinhas(L, { size: .06, power: 20 }));
  const ar = criarArvore({ H: 6.6, R: 2.0, ramos: hi ? 1100 : 500, bolas: 110, luzes: 520, seed: 7, fase: [.1, .8], tam: .05, forca: 18, hi }); ar.position.set(ilha[0], T + .35, ilha[1]); g.add(ar);
  // carro voador pousado no heliponto e carros na chegada
  { const c = criarCarro(false), fora = []; c.traverse(o => { if (o.isLight || o.isPoints || (o.isMesh && o.material.isShaderMaterial)) fora.push(o); }); fora.forEach(o => o.parent.remove(o)); c.position.set(-4.04, S.heliponto + .02, 4.18); c.rotation.y = .75; g.add(c); g.userData.pousado = c; }
  for (const [x, y, z, a] of [[17.2, 12.12, -10.5, 2.7], [6.2, -5.9, 8.4, 1.1], [-2.6, -5.9, 12.6, 2.9]]) { const c = carroSimples(); c.position.set(x, y, z); c.rotation.y = a; g.add(c); }
  // biruta ao vento
  const bi = new THREE.CylinderGeometry(.34, .16, 2.4, 18, 12, true).rotateZ(Math.PI / 2).translate(1.25, 0, 0), bm = std({ side: THREE.DoubleSide, roughness: .8 }, { vert: 'float k=position.x/2.4;transformed.y+=sin(uTime*5.-position.x*2.2)*.16*k-.45*k*k;transformed.z+=sin(uTime*3.3-position.x*1.7)*.22*k;', color: 'diffuseColor.rgb=fract(vO.x/.96)<.5?vec3(.72,.02,.02):vec3(.85);' });
  const biruta = new THREE.Mesh(bi, bm); biruta.position.copy(g.userData.biruta); biruta.rotation.y = -.35; biruta.castShadow = true; g.add(biruta);
  // luzes de verdade
  const pl = [[-3, 14.4, 15.5, 0xff9a48, .9], [12, 15.0, 14.5, 0xffa858, .8], [-3, 18.4, 19.5, 0xffb066, .45], [-6, 23.0, -4, 0xffb870, 1.1], [3, -1.5, 9, 0xffa050, .8]].map(([x, y, z, c, k]) => { const l = new THREE.PointLight(c, 0, 26, 1.7); l.position.set(x, y, z); l.userData.k = k; g.add(l); return l; });
  g.userData.luzes = pl; return g;
}
