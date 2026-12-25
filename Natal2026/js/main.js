// Página: abertura, filme, exploração livre, voo e controles.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Cena, DUR } from './cena.js';
import { animarCarro } from './carro.js';
import { altura } from './terreno.js';
import { clamp, lerp, smooth, G } from './util.js';

// placa de vídeo integrada ou de entrada (notebooks simples), celular e poucos núcleos recebem a versão leve; ?leve e ?alta na URL forçam uma delas
const placa = (() => { try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'), n = g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER); g.getExtension('WEBGL_lose_context')?.loseContext(); return String(n); } catch { return ''; } })();
const modesta = /Intel(?!.*Arc\(TM\) [AB]\d)|Radeon(\(TM\))?( Vega \d+| \d{3}M)? Graphics|Radeon(\(TM\))? \d{3}M|GeForce (MX|GT |GTX (9|10[56]|16)|RTX [23]050)|Quadro|Radeon(\(TM\))? RX (4|5|64|65)\d\d\b|Radeon(\(TM\))? R\d |SwiftShader|llvmpipe|Basic Render/i.test(placa);
const $ = i => document.getElementById(i), toque = matchMedia('(pointer:coarse)').matches, hi = /[?&]alta\b/.test(location.search) || (!/[?&]leve\b/.test(location.search) && !toque && !modesta && (navigator.hardwareConcurrency || 4) >= 6), som = $('som'), cv = $('c');
let C, modo = 'abre', ini = 0, comSom = true, luz = true, hora = 19.7, escala = 1, onda = 1, tFogos = 99, orb, relogio = 0, ult = performance.now(), media = 16, ajuste = 0;
const teclas = new Set(), voo = { p: new THREE.Vector3(), yaw: 0, arf: 0, rol: 0, v: 0, joy: [0, 0], ativo: false, hist: [] };

const dica = (t, s = 6) => { const d = $('dica'); d.textContent = t; d.classList.remove('some'); clearTimeout(dica.k); dica.k = setTimeout(() => d.classList.add('some'), s * 1000); };
function tamanho() { const px = Math.min(devicePixelRatio || 1, hi ? 2 : 1.5) * escala, m = Math.min(1, (hi ? 2560 : 1280) / (Math.max(innerWidth, innerHeight) * px)); C.tamanho(innerWidth, innerHeight, px * m); }
const solDaHora = h => { const a = (h - 6) / 12 * Math.PI, el = Math.sin(a) * (Math.sin(a) > 0 ? 34 : 16); return [el, h < 12 ? lerp(-8, 14, clamp((h - 5) / 7)) : lerp(14, 40, clamp((h - 12) / 7))]; };

function trocar(m) {
  modo = m; $('abre').classList.add('some'); $('abre').inert = true; $('barra').classList.toggle('some', m === 'filme');
  for (const [b, k] of [['bFilme', 'filme'], ['bExp', 'explorar'], ['bVoo', 'voar']]) $(b).setAttribute('aria-pressed', m === k);
  $('hora').hidden = $('bLuz').hidden = m === 'filme'; orb.enabled = m === 'explorar'; C.casa.userData.pousado.visible = m !== 'voar'; tFogos = 99; onda = luz ? 1 : 0;
  if (m === 'filme') { ini = performance.now(); som.currentTime = 0; som.muted = !comSom; som.play().catch(() => {}); return; }
  som.pause(); C.pos.u.fade.value = 1; C.let[C.fmt].userData.anima(9, 0);
  if (m === 'explorar') { C.cam.position.set(2, 34, 112); orb.target.set(5, 21, 0); dica(toque ? 'Arraste para girar, use dois dedos para aproximar' : 'Arraste para girar, role para aproximar, botão direito para deslocar'); }
  else { voo.p.copy(C.carro.position); if (voo.p.lengthSq() < 1 || voo.p.y > 90) voo.p.set(5, 28, 92); voo.yaw = Math.PI; voo.arf = voo.rol = 0; voo.v = 12; voo.hist = []; C.cam.position.copy(voo.p).add(new THREE.Vector3(0, 3, 12)); cv.focus(); dica(toque ? 'Arraste o dedo para guiar. Segurar acelera.' : 'W e S aceleram e freiam, A e D viram, setas sobem e descem, Shift é turbo. Tente pousar no heliponto!', 9); }
}
function voar(dt) {
  const k = (...n) => n.some(x => teclas.has(x)) ? 1 : 0, dirX = clamp(k('KeyA', 'ArrowLeft') - k('KeyD', 'ArrowRight') - voo.joy[0], -1, 1), dirY = clamp(k('ArrowUp', 'KeyE', 'Space') - k('ArrowDown', 'KeyQ') - voo.joy[1], -1, 1), ac = k('KeyW') || voo.ativo ? 1 : k('KeyS') ? -1 : 0, s = x => 1 - Math.exp(-dt * x);
  const alvo = ac > 0 ? (k('ShiftLeft', 'ShiftRight') ? 74 : 38) : ac < 0 ? 0 : 14; voo.v += (alvo - voo.v) * s(ac < 0 ? 1.8 : 1.1);
  voo.rol += (-dirX * .62 - voo.rol) * s(3); voo.arf += (dirY * .55 - voo.arf) * s(2.6); voo.yaw += dirX * dt * 1.25;
  const y0 = voo.p.y, d = new THREE.Vector3(Math.sin(voo.yaw) * Math.cos(voo.arf), Math.sin(voo.arf), Math.cos(voo.yaw) * Math.cos(voo.arf)); voo.p.addScaledVector(d, voo.v * dt); if (voo.v < 9) voo.p.y += dirY * dt * 9;
  const r = Math.hypot(voo.p.x, voo.p.z); if (r > 1300) { voo.p.x *= 1300 / r; voo.p.z *= 1300 / r; } voo.p.y = clamp(voo.p.y, Math.max(altura(voo.p.x, voo.p.z), -42) + 2.2, 340);
  // a casa é sólida: por cima dá para pousar (o heliponto está livre no modo de voo), pelos lados o carro é empurrado para fora
  for (const [x, z, R, a, b] of [[3.2, .6, 24.5, 4.6, 14.1], [-.1, -.9, 15.6, 13, 19.5], [-16.6, -3, 4.2, 4, 25.8], [-15, -8.5, 4.2, 4, 25.8], [-12.4, -12.4, 4.2, 4, 25.8], [-.4, -.8, 5, -9, 5]]) if (voo.p.y > a && voo.p.y < b) { const dx = voo.p.x - x, dz = voo.p.z - z, q = Math.hypot(dx, dz); if (q >= R) continue; if (y0 >= b - .05) { voo.p.y = b; if (voo.v < 9) voo.arf *= .8; } else { voo.p.x = x + dx / (q || 1) * R; voo.p.z = z + dz / (q || 1) * R; voo.v *= .96; } }
  const nopad = Math.hypot(voo.p.x + 4.04, voo.p.z - 4.18) < 5.5 && voo.p.y < 19.8 && voo.v < 2; if (nopad && !voo.pousou) { tFogos = 0; dica('Pouso perfeito! Feliz Natal!', 5); } voo.pousou = nopad || (voo.pousou && voo.p.y < 23);
  C.carro.position.copy(voo.p); C.carro.rotation.set(-voo.arf, voo.yaw, voo.rol, 'YXZ'); animarCarro(C.carro, relogio, voo.v / 45);
  voo.hist.unshift([relogio, voo.p.clone()]); if (voo.hist.length > 500) voo.hist.pop();
  const c = voo.p.clone().addScaledVector(new THREE.Vector3(Math.sin(voo.yaw), Math.sin(voo.arf) * .6, Math.cos(voo.yaw)), -(10.5 + voo.v * .05)); c.y = Math.max(c.y + 3.2, altura(c.x, c.z) + 2); C.cam.position.lerp(c, s(5.5)); C.cam.up.set(0, 1, 0); C.cam.lookAt(voo.p.clone().addScaledVector(d, 7).add(new THREE.Vector3(0, 1, 0))); C.cam.rotateZ(voo.rol * -.18); C.lente(lerp(52, 66, smooth(20, 74, voo.v)) * (C.fmt === 'v' ? 1.25 : 1));
}
const passado = (a, v) => { const h = voo.hist, t = relogio - a; let i = 0; if (!h.length) return v.copy(voo.p); while (i < h.length - 1 && h[i][0] > t) i++; if (!i) return v.copy(h[0][1]); const A = h[i - 1], B = h[i]; return v.lerpVectors(A[1], B[1], clamp((A[0] - t) / (A[0] - B[0] + 1e-6))); };

function quadro(agora) {
  requestAnimationFrame(quadro); const dt = Math.min(.1, (agora - ult) / 1000); ult = agora; relogio += dt;
  // resolução adaptativa: mede o ritmo e ajusta de vez em quando
  media += (dt * 1000 - media) * .05; if ((ajuste += dt) > 2.5 && !document.hidden) { ajuste = 0; const n = clamp(media > 27 ? escala * .84 : media < 13 ? escala * 1.1 : escala, .4, 1); if (Math.abs(n - escala) > .03) { escala = n; tamanho(); } }
  C.pos.inicio();
  if (modo === 'abre') { C.prepararFilme(1.2 + Math.sin(relogio * .1) * .4, dt); C.pos.u.fade.value = smooth(0, 1.2, relogio); G.uTime.value = relogio; }
  else if (modo === 'filme') { let t = (agora - ini) / 1000; if (!som.paused && som.currentTime > .05) { const e = som.currentTime - t; if (Math.abs(e) > .06) { ini -= e * 1000 * (Math.abs(e) > .4 ? 1 : .1); t = (agora - ini) / 1000; } } if (t >= DUR) { hora = 19.7; $('hr').value = hora; rotulo(); trocar('explorar'); tFogos = 5.5; } else C.prepararFilme(t, dt); }
  if (modo === 'explorar' || modo === 'voar') {
    const [el, az] = solDaHora(hora), alvo = luz && el < 7 ? 1 : 0; onda += clamp(alvo - onda, -dt / 2.2, dt / 2.2); C.ambiente(el, az, { on: onda, tempo: relogio, vento: relogio * 14 + 900, dt });
    C.carro.visible = C.rastro.visible = true; C.rastro.userData.u.uF.value = lerp(1.8, 1, smooth(4, -4, el)); C.let[C.fmt].userData.anima(9, relogio);
    tFogos += dt; C.fogos.visible = tFogos < 13; C.fogos.userData.u.uT.value = 20 + tFogos; C.fogos.userData.u.uX.value = C.fmt === 'v' ? .56 : 1;
    if (modo === 'explorar') { C.poseCarro(30 + Math.sin(relogio * .4) * .5); C.rastro.userData.anima((a, v) => C.carroEm(30 - a * .4, v)); orb.update(); const y = Math.max(altura(C.cam.position.x, C.cam.position.z), -42) + 2; if (C.cam.position.y < y) C.cam.position.y = y; C.lente(C.fmt === 'v' ? 62 : 42); }
    else { voar(dt); C.rastro.userData.anima(passado); }
  }
  C.desenhar(); C.pos.fim(C.cam);
}
const rotulo = () => { const h = Math.floor(hora) % 24, m = Math.floor(hora % 1 * 60); $('ho').textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };

try {
  C = new Cena(cv, hi);
  await C.montar(async (t, p) => { $('ver').textContent = t + ' ' + Math.round(p * 100) + '%'; await new Promise(r => setTimeout(r, 30)); });
  tamanho(); orb = new OrbitControls(C.cam, cv); Object.assign(orb, { enableDamping: true, dampingFactor: .06, minDistance: 8, maxDistance: 420, maxPolarAngle: 1.62, enabled: false, autoRotate: !matchMedia('(prefers-reduced-motion:reduce)').matches, autoRotateSpeed: .25 }); orb.addEventListener('start', () => orb.autoRotate = false);
  // primeiro desenho escondido: compila os materiais antes de liberar o botão
  $('ver').textContent = 'Acendendo as luzes'; await new Promise(r => setTimeout(r, 30)); for (const t of [28, 1.2]) { C.pos.inicio(); C.prepararFilme(t, 1, true); C.desenhar(); C.pos.fim(C.cam); } C.r.getContext().finish(); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
  addEventListener('resize', tamanho); rotulo(); $('ver').disabled = false; $('ver').textContent = 'Assistir com som'; $('livre').hidden = false; $('barra').inert = false; ult = performance.now(); relogio = 0; requestAnimationFrame(quadro);
} catch (e) { console.error(e); $('ver').textContent = 'Não abriu'; $('txt').textContent = 'Este navegador não conseguiu ligar o 3D (WebGL 2). Tente no Chrome do computador, com a aceleração de hardware ligada.'; }
$('ver').onclick = () => trocar('filme'); $('livre').onclick = () => trocar('explorar'); $('bFilme').onclick = () => trocar('filme'); $('bExp').onclick = () => trocar('explorar'); $('bVoo').onclick = () => trocar('voar');
$('hr').oninput = e => { hora = +e.target.value; rotulo(); }; $('bLuz').onclick = e => { luz = !luz; e.target.setAttribute('aria-pressed', luz); }; $('bFogos').onclick = () => { if (modo !== 'filme') tFogos = 0; };
$('bSom').onclick = e => { comSom = !comSom; som.muted = !comSom; e.target.setAttribute('aria-pressed', comSom); };
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (modo === 'voar' && /^(Arrow|Space|Key[WASDQE])/.test(e.code)) e.preventDefault(); teclas.add(e.code); if (e.code === 'Escape' && modo !== 'abre') trocar('explorar'); }); addEventListener('keyup', e => teclas.delete(e.code)); addEventListener('blur', () => teclas.clear());
let p0; cv.addEventListener('pointerdown', e => { if (modo === 'filme') { $('barra').classList.toggle('some'); return; } if (modo !== 'voar') return; p0 = [e.clientX, e.clientY]; voo.ativo = true; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (!voo.ativo) return; voo.joy = [clamp((e.clientX - p0[0]) / 110, -1, 1), clamp((e.clientY - p0[1]) / 110, -1, 1)]; }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { voo.ativo = false; voo.joy = [0, 0]; });
