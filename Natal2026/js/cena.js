// Monta a cena, a direção do filme de 30 s e desenha cada quadro a partir do tempo.
import * as THREE from 'three';
import { G, clamp, lerp, smooth, rng } from './util.js';
import { Ceu } from './ceu.js';
import { criarTerreno, altura, estrada } from './terreno.js';
import { criarCasa } from './casa.js';
import { criarArvore } from './arvore.js';
import { criarCarro, animarCarro, carroSimples } from './carro.js';
import { criarLetreiro, criarFogos, criarRastro } from './efeitos.js';
import { Pos } from './pos.js';

export const DUR = 30;
// tabela [tempo, valor...] com interpolação suave (Catmull-Rom sem ultrapassar demais)
export function trilho(tab, t, out = []) {
  const n = tab.length; t = clamp(t, tab[0][0], tab[n - 1][0]); let i = 0; while (i < n - 2 && tab[i + 1][0] <= t) i++;
  const a = tab[Math.max(0, i - 1)], b = tab[i], c = tab[i + 1], d = tab[Math.min(n - 1, i + 2)], h = c[0] - b[0], u = (t - b[0]) / h, u2 = u * u, u3 = u2 * u;
  for (let k = 1; k < b.length; k++) { const m0 = i ? (c[k] - a[k]) / (c[0] - a[0]) * h : 0, m1 = i < n - 2 ? (d[k] - b[k]) / (d[0] - b[0]) * h : 0; out[k - 1] = (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * c[k] + (u3 - u2) * m1; } return out;
}
const EXPO = [[-18, 6.6], [-12, 6.2], [-8, 4.1], [-5, 2.45], [-2, 1.75], [1, 1.15], [5, .78], [12, .60], [30, .50], [60, .42]];
export const exposicao = el => trilho(EXPO, el)[0];

// Enquadramento por formato
const FORMATOS = {
  h: { fov: 40, tree: [34, 47], ts: 1, look: 0, pitch: 0, cx: 1, linhas: [{ s: 'Feliz Natal', y: 4.9, larg: 38 }, { s: 'e Próspero Ano Novo', y: -3.0, larg: 42 }], lp: [7.5, 37.3, 36], carro: 1 },
  q: { fov: 54, tree: [23, 46], ts: .86, look: -2.2, pitch: 1.5, cx: .55, linhas: [{ s: 'Feliz Natal', y: 7.0, larg: 39 }, { s: 'e Próspero Ano Novo', y: -2.4, larg: 39 }], lp: [1.2, 40.6, 36], carro: .62 },
  v: { fov: 67, tree: [20, 47], ts: .74, look: -3.0, pitch: 4, cx: .3, linhas: [{ s: 'Feliz', y: 18.6, larg: 20 }, { s: 'Natal', y: 9.4, larg: 24 }, { s: 'e Próspero', y: 2.0, larg: 22 }, { s: 'Ano Novo', y: -4.4, larg: 24 }], lp: [3.6, 38.8, 36], carro: .36 },
};
export const formatoDe = a => a > 1.25 ? 'h' : a > .8 ? 'q' : 'v';

const CAM = [[0, -5, 28.5, 20, -1.5, 18.2, -4], [2.6, 1, 28.2, 28, -1.2, 17.6, -2.5], [5.2, 9, 25, 48, .6, 17.6, 0], [8, 8, 24.4, 63, 2.5, 18.4, 0], [13, 4.6, 27.5, 82, 5, 20, 0], [18, 3, 30.5, 98, 8, 22, 0], [23, 2.2, 31.5, 103, 9, 22.6, 0], [30, 2, 31.8, 105.5, 9, 22.8, 0]];
const SOL = [[0, -7.5, -3], [2.5, -3.2, 0], [4.5, -.2, 2.5], [7, 4.6, 7], [10, 10.5, 13], [13, 12.6, 19], [16, 8.2, 25], [18.4, .6, 30], [19.6, -3.6, 32.5], [21, -7.2, 35], [24, -10, 38], [30, -12, 40]];
const CARRO = [[10, 26, 38, 142], [10.8, 14.5, 30, 98], [11.5, 9, 26.6, 56], [12.3, -10, 34, 8], [13.6, -62, 47, -74], [15.2, -52, 55, -150], [17.2, 44, 46, -96], [19.2, 84, 34, 2], [21, 64, 28, 58], [22.6, 36, 25.6, 81], [24.2, 15, 25.6, 89], [26, 7.2, 25.9, 90], [28, 5.2, 26.1, 90], [30, 4.6, 26.2, 89.8], [34, 4.2, 26.3, 89.6]];

export class Cena {
  constructor(canvas, hi) {
    this.hi = hi; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.autoClear = false; r.info.autoReset = true;
    this.s = new THREE.Scene(); this.s.fog = new THREE.Fog(0, 1, 2); this.cam = new THREE.PerspectiveCamera(40, 16 / 9, .4, 20000); this.fmt = 'h';
  }
  async montar(passo) {
    const { s, hi } = this; await passo('Pintando o céu', .08); this.ceu = new Ceu(this.r, hi); s.add(this.ceu.mesh); this.pos = new Pos(this.r, hi);
    await passo('Plantando as araucárias', .2); const evita = (x, z) => (Math.hypot(x, z) < 52 && x > 4 && x < 46 && z > 8) || (Math.hypot(x, z) < 38 && z > -4) || Math.hypot(x - 2, z) < 29 || Math.hypot(x - 27, z - 45) < 20 || (z > 78 && Math.abs(x) < 34) || (z > 20 && z < 80 && Math.abs(x - 4) < 11);
    const T = criarTerreno(hi, evita); s.add(T.group); this.barco = T.barco;
    await passo('Erguendo a Casa Torre', .55); this.casa = await criarCasa(T.folhas, hi); s.add(this.casa);
    await passo('Enfeitando a árvore', .75); this.arv = criarArvore({ H: 45, R: 12.5, ramos: hi ? 5200 : 2000, bolas: hi ? 420 : 220, luzes: hi ? 2300 : 1100, seed: 3, fase: [.05, .95], tam: .10, forca: 24, hi }); s.add(this.arv);
    await passo('Ligando as turbinas', .88); this.carro = criarCarro(hi); s.add(this.carro); this.rastro = criarRastro(hi); s.add(this.rastro);
    this.transito = Array.from({ length: 5 }, (_, i) => { const c = carroSimples(); c.userData.f = i / 5; s.add(c); return c; });
    this.let = {}; for (const k in FORMATOS) { const l = this.let[k] = criarLetreiro(FORMATOS[k].linhas); l.position.set(...FORMATOS[k].lp); l.rotation.y = -.05; l.visible = false; s.add(l); }
    const R = rng(4), F = [[21.0, -44, 74, -60, 40, 0, 0], [21.15, 104, 70, -80, 38, 1, 0], [21.9, -78, 60, -120, 36, 2, 0], [22.6, 138, 84, -150, 44, 0, 2], [23.3, -62, 90, -170, 40, 4, 0], [23.9, 100, 62, -120, 26, 3, 1], [24.6, -92, 78, -140, 42, 0, 2], [25.3, 126, 66, -110, 34, 5, 0], [26.0, -66, 66, -100, 32, 1, 0], [26.6, 124, 88, -200, 46, 0, 2], [27.0, -84, 88, -130, 42, 5, 0], [27.1, 134, 88, -130, 42, 0, 0], [27.3, -110, 62, -150, 34, 4, 1], [28.2, 140, 78, -160, 40, 2, 2], [28.8, -64, 76, -140, 40, 0, 2]];
    this.fogos = criarFogos(F.map(([t, x, y, z, r, cor, tipo]) => ({ t, p: [x, y, z], r, cor, tipo })), hi); s.add(this.fogos); this.fimFogos = 32;
    this.sol = new THREE.DirectionalLight(0xffffff, 1); this.sol.castShadow = true; const sh = this.sol.shadow; sh.mapSize.set(hi ? 4096 : 2048, hi ? 4096 : 2048); Object.assign(sh.camera, { left: -78, right: 78, top: 62, bottom: -62, near: 10, far: 520 }); sh.bias = -.0004; sh.normalBias = .12; sh.radius = 1.6; s.add(this.sol, this.sol.target);
    this.cheia = new THREE.HemisphereLight(0x9fb4ff, 0x4a3a2a, 0); s.add(this.cheia);
    this.ruaL = hi ? [.36, .43, .50, .57, .30].map(f => { const p = estrada.getPointAt(f), l = new THREE.PointLight(0xff9a3c, 0, 34, 1.5); l.position.set(p.x * .93, p.y + 5.5, p.z - 5); s.add(l); return l; }) : [];
    this.arvL = new THREE.PointLight(0xffa250, 0, 60, 1.5); s.add(this.arvL); this.formato('h');
  }
  formato(f) { this.fmt = f; const F = FORMATOS[f], [x, z] = F.tree; this.arv.scale.setScalar(F.ts); this.arv.position.set(x, altura(x, z) + (f === 'h' ? 0 : 2), z); this.arvL.position.set(x - 5, this.arv.position.y + 30 * F.ts, z + 17); for (const k in this.let) if (k !== f) this.let[k].visible = false; }
  tamanho(w, h, px = 1) { this.r.setPixelRatio(1); this.r.setSize(w * px | 0, h * px | 0, false); const W = this.r.domElement.width, H = this.r.domElement.height; this.pos.resize(W, H); this.ceu.resize(W, H); this.cam.aspect = W / H; const f = formatoDe(W / H); if (f !== this.fmt) this.formato(f); this.H = H; }

  carroEm(t, v) { const q = trilho(CARRO, t), F = FORMATOS[this.fmt], k = smooth(20.5, 23.5, t); v.set(lerp(q[0], 2.2 + (q[0] - 2.2) * F.carro - (1 - F.carro) * .6, k), q[1] + Math.sin(t * 1.3) * .10 * k - (1 - F.carro) * 1.2 * k, q[2]); return v; }
  poseCarro(t) {
    const a = this.carroEm(t, new THREE.Vector3()), b = this.carroEm(t + .12, new THREE.Vector3()), c = this.carroEm(t + .5, new THREE.Vector3()), d = b.clone().sub(a), vel = d.length() / .12, e = c.sub(b);
    const parado = smooth(24.6, 28.0, t), yawV = Math.atan2(d.x, d.z), y2 = Math.atan2(e.x, e.z); let dy = Math.atan2(Math.sin(y2 - yawV), Math.cos(y2 - yawV)); const alvo = -1.02; let yaw = yawV + Math.atan2(Math.sin(alvo - yawV), Math.cos(alvo - yawV)) * parado;
    this.carro.position.copy(a); this.carro.rotation.set(-Math.asin(clamp(d.y / (d.length() + 1e-6), -.6, .6)) * (1 - parado) + .05 * parado, yaw, -clamp(dy * 1.1, -.7, .7) * (1 - parado) + .07 * parado + .02 * Math.sin(t * 1.7), 'YXZ'); animarCarro(this.carro, t, vel / 45, 0);
  }
  // luz: 0..1 do nível das lâmpadas; on: onda de acendimento
  ambiente(el, az, { on, tempo, vento, dt, forca }) {
    G.uTime.value = tempo; const ex = exposicao(el); G.uLamp.value = 1 / ex * lerp(.10, 1, smooth(6, -4, el)); G.uOn.value = on; this.ceu.update(el, az, this.cam, this.s, vento, dt, forca);
    const dia = el > -1.2, S = this.sol, d = dia ? G.uSunDir.value : this.ceu.u.uMoon.value; S.target.position.set(8, 6, 28); S.position.copy(S.target.position).addScaledVector(dia ? d.clone().setY(Math.max(d.y, .012)).normalize() : new THREE.Vector3(-.5, .62, .55).normalize(), 240);
    if (dia) S.color.setRGB(...this.ceu.sun), S.intensity = 1; else S.color.setRGB(.42, .55, 1), S.intensity = .17 * smooth(-3.5, -8, el); S.shadow.normalBias = .12;
    this.cheia.intensity = lerp(.02, .32, smooth(-3, 9, el)); this.s.environmentIntensity = lerp(2.0, 1.75, smooth(-6, 6, el));
    const lu = G.uLamp.value * on; for (const l of this.casa.userData.luzes) l.intensity = lu * 95 * l.userData.k; this.arvL.intensity = lu * 260; for (const l of this.ruaL) l.intensity = lu * 210; this.carro.userData.spot.intensity = G.uLamp.value * 900; this.carro.userData.luzC.intensity = G.uLamp.value * 42;
    this.pos.u.ex.value = ex; this.pos.u.nt.value = smooth(2, -6, el); this.pos.u.tm.value = tempo; this.pos.u.sc.value.setRGB(...this.ceu.sun);
    this.transito.forEach((c, i) => { const k = (c.userData.f + tempo * (i % 2 ? .012 : .010)) % 1, f = i % 2 ? 1 - k : k, p = estrada.getPointAt(f), t = estrada.getTangentAt(f).multiplyScalar(i % 2 ? -1 : 1), y = Math.atan2(t.x, t.z), l = 1.7; c.position.set(p.x - Math.cos(y) * l, p.y + .12, p.z + Math.sin(y) * l); c.rotation.set(-Math.asin(t.y), y, 0, 'YXZ'); });
    this.barco.rotation.z = Math.sin(tempo * .7) * .03;
  }
  solNaTela() { const v = G.uSunDir.value, p = v.clone().multiplyScalar(5000).add(this.cam.position).project(this.cam), f = new THREE.Vector3(); this.cam.getWorldDirection(f); this.pos.sun.value.set(p.x * .5 + .5, p.y * .5 + .5, f.dot(v) > .1 ? smooth(-1.0, .3, THREE.MathUtils.radToDeg(Math.asin(v.y))) : 0); }
  lente(fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); G.uPx.value = this.H / (2 * Math.tan(fov * Math.PI / 360)); }
  desenhar(k = 1) { this.solNaTela(); this.ceu.clouds(this.cam); this.r.setRenderTarget(this.pos.hdr); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(this.s, this.cam); this.pos.soma(k); }

  prepararFilme(t, dt, forca) {
    const F = FORMATOS[this.fmt], c = trilho(CAM, t), k = smooth(3, 17, t); this.cam.position.set(c[0], c[1], c[2]); this.cam.lookAt(c[3] + F.look * k + (F.cx - 1) * 2 * (1 - k), c[4] + F.pitch * (.45 + .55 * k), c[5]);
    this.cam.rotateZ(Math.sin(t * .5) * .0015); this.lente(lerp(F.fov + (this.fmt === 'h' ? 4 : 0), F.fov, k));
    const [el, az] = trilho(SOL, t), on = t < 12 ? 1 - smooth(6.2, 9, t) : clamp((t - 17.6) / 3.2); this.ambiente(el, az, { on, tempo: t, vento: t * 52, dt, forca });
    this.poseCarro(t); this.carro.visible = t > 10; this.rastro.visible = t > 10.3; this.rastro.userData.u.uF.value = smooth(10.3, 11.5, t) * lerp(2.2, 1, smooth(17, 20, t)); if (this.rastro.visible) this.rastro.userData.anima((a, v) => this.carroEm(Math.max(10, t - a), v));
    this.let[this.fmt].userData.anima(t - 21, t); this.fogos.userData.u.uT.value = t; this.fogos.visible = t > 19.5; this.fogos.userData.u.uX.value = { h: 1, q: .8, v: .56 }[this.fmt];
    this.pos.u.fade.value = smooth(0, .7, t); this.pos.u.fl.value = 1;
  }
  // quadro final do vídeo: soma várias amostras dentro do obturador
  quadro(t, amostras = 1, fps = 30, obt = .5) {
    this.pos.inicio(); for (let i = 0; i < amostras; i++) {
      const u = amostras > 1 ? (i + .5) / amostras - .5 : 0; this.prepararFilme(clamp(t + u * obt / fps, 0, DUR + 1), i ? 0 : 1, i === 0);
      if (amostras > 1) { const h = (b, n) => { let f = 1, r = 0; while (n) { f /= b; r += f * (n % b); n = n / b | 0; } return r; }; this.cam.setViewOffset(this.pos.w, this.pos.h, h(2, i + 1) - .5, h(3, i + 1) - .5, this.pos.w, this.pos.h); this.cam.updateProjectionMatrix(); const S = this.sol, a = i * 2.4, rr = 1.1 * Math.sqrt(u + .5); S.position.x += Math.cos(a) * rr; S.position.y += Math.sin(a) * rr; }
      this.ceu.cloudU.uFr.value = i; this.desenhar(1 / amostras);
    } this.pos.fim(this.cam); this.cam.clearViewOffset(); this.ceu.cloudU.uFr.value = 0;
  }
}
