// 旅 Tabi – an automatic, cinematic journey through Japanese places. Twelve scenes, endless loop, each pass regenerated.
import * as THREE from 'three';
import { Post } from './post.js';
import { Sky } from './sky.js';
import { U } from './mats.js';
import { Audio } from './audio.js';
import { Hud } from './hud.js';
import { clamp, rng, disposeTree } from './util.js';
import fuji from './scenes/fuji.js';
import sakura from './scenes/sakura.js';
import onsen from './scenes/onsen.js';
import torii from './scenes/torii.js';
import bamboo from './scenes/bamboo.js';
import garden from './scenes/garden.js';
import train from './scenes/train.js';
import alley from './scenes/alley.js';
import neon from './scenes/neon.js';
import harbor from './scenes/harbor.js';
import ajisai from './scenes/ajisai.js';
import matsuri from './scenes/matsuri.js';

const SCENES = [fuji, harbor, torii, sakura, ajisai, bamboo, garden, train, matsuri, alley, neon, onsen];
const qs = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
window.addEventListener('error', (e) => { $('err').textContent += (e.message || e) + '\n'; });

// ---------- renderer ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
renderer.info.autoReset = false;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;

const QUAL = [
  { name: 'niedrig', scale: 0.6, samples: 0, shadow: 1024, refl: 0.33, paint: 0, ao: 0 },
  { name: 'mittel', scale: 0.8, samples: 2, shadow: 2048, refl: 0.45, paint: 1, ao: 1 },
  { name: 'hoch', scale: 1.0, samples: 4, shadow: 2048, refl: 0.5, paint: 1, ao: 1 },
];
let qi = clamp(+(qs.get('q') ?? localStorage.getItem('tabi.q') ?? 2), 0, 2);
let post = new Post(renderer, QUAL[qi].samples);
let dynScale = 1; // adaptive factor on top of the quality scale
const noAdapt = qs.has('noadapt');

const scene = new THREE.Scene();
const world = new THREE.Group(); scene.add(world);
const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 2500);
const sky = new Sky(); world.add(sky.mesh);
const hemi = new THREE.HemisphereLight('#bcd', '#443', 0.6); world.add(hemi);
const sun = new THREE.DirectionalLight('#fff', 2); sun.castShadow = true; world.add(sun); world.add(sun.target);
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
const setShadowSize = (s) => { sun.shadow.mapSize.set(s, s); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } };
setShadowSize(QUAL[qi].shadow);
scene.fog = new THREE.FogExp2('#888', 0.01);

let reflRT = null;
const reflPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  applySize();
}
function applySize() {
  const pr = renderer.getPixelRatio(), s = QUAL[qi].scale * dynScale;
  const w = Math.floor(window.innerWidth * pr * s), h = Math.floor(window.innerHeight * pr * s);
  post.setSize(w, h);
  U.uScreen.value.set(post.main.width, post.main.height);
  const rs = QUAL[qi].refl;
  const rw = Math.max(16, Math.floor(w * rs)), rh = Math.max(16, Math.floor(h * rs));
  if (!reflRT || reflRT.width !== rw || reflRT.height !== rh) {
    if (reflRT) reflRT.dispose();
    reflRT = new THREE.WebGLRenderTarget(rw, rh, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    U.uRefl.value = reflRT.texture;
  }
}
window.addEventListener('resize', resize);

// ---------- audio & overlay ----------
const audio = new Audio();
audio.muted = localStorage.getItem('tabi.mute') === '1';
audio.vol = +(localStorage.getItem('tabi.vol') || 0.8);
let titles = localStorage.getItem('tabi.titles') !== '0';
const toast = (msg) => { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 1800); };
function showTitle(def, on) {
  const el = $('title');
  if (on && titles && !qs.has('notitle')) {
    el.querySelector('.jp').textContent = def.title.jp; el.querySelector('.de').textContent = def.title.de;
    el.querySelector('.sub').textContent = def.title.sub || ''; el.querySelector('.hanko').textContent = def.title.hanko || '旅';
    el.classList.add('on');
  } else el.classList.remove('on');
}

// ---------- scene management ----------
const DUR = +(qs.get('dur') || 300);
let si = clamp(+(qs.get('scene') || 1) - 1, 0, SCENES.length - 1);
let cur = null, t = +(qs.get('t') || 0), fade = 0, phase = 'in', pending = null, paused = false, pass = 0;
let seed = +(qs.get('seed') || (Date.now() % 1e6));

function build(i) {
  if (cur) { world.remove(cur.root); disposeTree(cur.root); cur = null; }
  const def = SCENES[i];
  const R = rng(seed + i * 7919 + pass * 104729);
  cur = def.build({ R, renderer, quality: qi, sun, hemi, scene, camera, U, sfx: (what) => { const sc = audio.scape; if (sc && sc.def.station) sc.def.station(sc, what); } });
  cur.def = def; cur.duration = cur.duration || DUR;
  world.add(cur.root);
  sun.castShadow = cur.shadows !== false;
  U.uGlow.value = null; U.uGlowStr.value = 0;
  if (cur.glow) { U.uGlow.value = cur.glow.tex; U.uGlowBox.value.copy(cur.glow.box); U.uGlowH.value = cur.glow.h ?? 3.5; }
  else U.uGlow.value = blackTex;
  frame(0, true);
  try { renderer.compile(scene, camera); } catch (e) { /* */ }
  audio.play(def.audio);
  showTitle(def, false);
}
const blackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blackTex.needsUpdate = true; blackTex.userData.keep = true;

function go(i, quick = true) {
  if (phase === 'switch') return;
  pending = (i + SCENES.length) % SCENES.length;
  phase = 'out'; fadeSpeed = quick ? 1 / 1.0 : 1 / 3.5;
  audio.fadeOut(quick ? 1 : 3);
}
let fadeSpeed = 1 / 3;

// ---------- per-frame environment ----------
const _v = new THREE.Vector3(), _c = new THREE.Color();
let envCache = null;
function applyEnv(e) {
  envCache = e;
  sky.set(e.sky);
  scene.fog.color.set(e.fog.color); scene.fog.density = e.fog.density;
  hemi.color.set(e.hemi.sky); hemi.groundColor.set(e.hemi.ground); hemi.intensity = e.hemi.i;
  sun.color.set(e.sun.color); sun.intensity = e.sun.i;
  const d = _v.copy(e.sun.dir).normalize();
  const range = e.sun.range || 40;
  // shadow frustum follows the camera
  const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const c = camera.position.clone().addScaledVector(fwd, range * 0.45);
  const snap = range / 256; c.x = Math.round(c.x / snap) * snap; c.z = Math.round(c.z / snap) * snap;
  sun.target.position.copy(c); sun.position.copy(c).addScaledVector(d, 150);
  const sc = sun.shadow.camera; sc.left = -range; sc.right = range; sc.top = range; sc.bottom = -range; sc.near = 1; sc.far = 400; sc.updateProjectionMatrix();
  U.uWind.value = e.wind ?? 1; U.uRain.value = e.rain ?? 0;
  U.uGlowStr.value = e.glowStr ?? 0;
}

function frame(dt, force = false) {
  if (!cur) return;
  U.uTime.value += dt;
  const info = cur.update(t, dt, camera) || {};
  if (window.__dbgCam) { const d = window.__dbgCam; camera.position.set(...d.pos); camera.lookAt(...d.look); if (d.fov) { camera.fov = d.fov; camera.updateProjectionMatrix(); } }
  const e = cur.env(t);
  applyEnv(e);
  camera.updateMatrixWorld();
  sky.mesh.position.copy(camera.position);
  for (const o of cur.fx || []) o.userData.update && o.userData.update(camera);
  return { info, e };
}

function render(e) {
  renderer.info.reset();
  scene.updateMatrixWorld();
  // planar reflection (water, wet street)
  if (e.refl) {
    const y = e.refl.y || 0;
    const hidden = [];
    world.traverse((o) => { if (o.visible && (o.userData.mirror || o.userData.noRefl)) { o.visible = false; hidden.push(o); } });
    world.scale.y = -1; world.position.y = 2 * y; world.updateMatrixWorld(true);
    reflPlane.constant = y + 0.02;
    renderer.clippingPlanes = [reflPlane];
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(reflRT); renderer.setClearColor(0x000000, 1); renderer.clear();
    renderer.render(scene, camera);
    renderer.clippingPlanes = [];
    world.scale.y = 1; world.position.y = 0; world.updateMatrixWorld(true);
    for (const o of hidden) o.visible = true;
  }
  renderer.shadowMap.autoUpdate = true;
  renderer.setRenderTarget(post.main); renderer.setClearColor(0x000000, 1); renderer.clear();
  renderer.render(scene, camera);
  // sun position on screen for the shafts
  let rays = e.rays || 0; const sunUV = new THREE.Vector2(0.5, 0.5);
  if (rays > 0) {
    const sp = _v.copy(e.sun.dir).normalize().multiplyScalar(800).add(camera.position).project(camera);
    if (sp.z > 1 || sp.z < -1) rays = 0;
    else { sunUV.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5); const off = Math.max(Math.abs(sp.x), Math.abs(sp.y)); rays *= clamp(1.6 - off * 0.6, 0, 1); }
  }
  const _m = post.main; if (window.__showRefl && e.refl) post.main = reflRT;
  post.render({ exposure: e.exposure, bloom: e.bloom, thresh: e.thresh, rays, sunUV, time: U.uTime.value, fade: fade * fade, sat: e.sat, contrast: e.contrast, tint: e.tint, lift: e.lift, vign: e.vign, fringe: e.fringe, shTint: e.shTint, hiTint: e.hiTint, cam: camera, ao: (qs.has('ao') ? +qs.get('ao') : (e.ao ?? 1)) * QUAL[qi].ao, aoRadius: e.aoRadius, aoStrength: e.aoStrength, aoDist: e.aoDist, paint: (qs.has('paint') ? +qs.get('paint') : (e.paint ?? 0)) * QUAL[qi].paint, spread: e.spread, ink: e.ink, paper: e.paper });
  post.main = _m;
  stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles; stats.geos = renderer.info.memory.geometries; stats.texs = renderer.info.memory.textures;
}

// ---------- main loop ----------
let last = performance.now(), started = false, frames = 0, ftAvg = 16, adaptT = 0, titleShown = false;
const stats = window.__stats = { frame: 0, fps: 0, scale: 1, busy: 0 };
let freeze = qs.has('freeze');
const hud = new Hud(renderer, () => ({ fps: stats.fps, w: post.main.width, h: post.main.height, q: QUAL[qi].name }), { on: qs.get('ui') !== '0' && (qs.get('hud') ?? localStorage.getItem('tabi.hud') ?? '1') !== '0' });
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!started && !qs.has('autostart')) { if (cur) { const r = frame(0); render(r.e); } return; }
  if (phase === 'switch') {
    // the screen is black now: build the next scene
    si = pending; if (si === 0) pass++; pending = null;
    t = 0; U.uTime.value = 0; build(si); phase = 'in'; fade = 0; titleShown = false;
    last = performance.now(); return;
  }
  if (paused || freeze) dt = 0;
  t += dt;
  if (phase === 'in') { fade = Math.min(1, fade + dt / 3); if (fade >= 1) phase = 'play'; }
  if (phase === 'out') { fade = Math.max(0, fade - dt * fadeSpeed); if (fade <= 0) { phase = 'switch'; } }
  if (phase === 'play' && cur && t > cur.duration - 3.5) go(si + 1, false);
  if (!titleShown && t > 2.5 && t < 14 && phase !== 'out') { showTitle(cur.def, true); titleShown = true; }
  if (titleShown && (t > 13 || phase === 'out')) showTitle(cur.def, false);
  const r = frame(dt);
  if (r) {
    audio.update(dt, { speed: r.info.speed || 0, ...r.info });
    render(r.e);
  }
  frames++; stats.frame = frames;
  // adaptive resolution
  ftAvg = ftAvg * 0.95 + (dt * 1000) * 0.05; adaptT += dt;
  if (!noAdapt && adaptT > 3 && dt > 0) {
    adaptT = 0;
    if (ftAvg > 22 && dynScale > 0.55) { dynScale = Math.max(0.55, dynScale - 0.1); applySize(); }
    else if (ftAvg < 14 && dynScale < 1) { dynScale = Math.min(1, dynScale + 0.05); applySize(); }
  }
  stats.fps = 1000 / ftAvg; stats.scene = si; stats.pass = pass; stats.phase = phase; stats.scale = QUAL[qi].scale * dynScale;
  hud.tick(now);
  if (window.__wantShot) { window.__wantShot = false; window.__shot = canvas.toDataURL('image/png'); }
}

// ---------- input ----------
function begin() {
  if (started) return;
  started = true; $('start').classList.add('hide'); document.body.classList.add('playing');
  audio.start(); audio.setMuted(audio.muted); audio.play(SCENES[si].audio);
  const el = document.documentElement; if (el.requestFullscreen && !qs.has('nofs')) el.requestFullscreen().catch(() => {});
  phase = 'in'; fade = 0; t = 0; last = performance.now();
  keepAwake();
}
// keep the screen from sleeping while the journey runs (where the browser allows it)
let wake = null;
async function keepAwake() { try { if ('wakeLock' in navigator && !wake && document.visibilityState === 'visible') { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { wake = null; } }
document.addEventListener('visibilitychange', () => { if (started && document.visibilityState === 'visible') { keepAwake(); last = performance.now(); } });
// if the GPU drops the context (driver reset, sleep), reload into the same place
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); toast('Grafik wird neu gestartet …'); });
canvas.addEventListener('webglcontextrestored', () => { const u = new URL(location.href); u.searchParams.set('scene', si + 1); location.replace(u.toString()); });
$('go').addEventListener('click', begin);
let digits = '', digitT = 0;
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (!started) { if (k === 'enter' || k === ' ') { e.preventDefault(); begin(); } return; }
  if (k === 'arrowright' || k === 'n') go(si + 1);
  else if (k === 'arrowleft') go(si - 1);
  else if (k >= '0' && k <= '9') {
    // digits pick a place: 0 = 10, two digits typed quickly = 11, 12, …
    digits += k; clearTimeout(digitT);
    const pick = () => { const n = +digits === 0 ? 10 : +digits; digits = ''; if (n >= 1 && n <= SCENES.length) go(n - 1); };
    if (digits === '0' || +digits * 10 > SCENES.length || digits.length > 1) pick(); else digitT = setTimeout(pick, 650);
  }
  else if (k === ' ') { paused = !paused; toast(paused ? 'Pause' : 'weiter'); e.preventDefault(); }
  else if (k === 'm') { audio.setMuted(!audio.muted); localStorage.setItem('tabi.mute', audio.muted ? '1' : '0'); toast(audio.muted ? 'Ton aus' : 'Ton an'); }
  else if (k === '+' || k === '=' || k === '-' || k === 'arrowup' || k === 'arrowdown') {
    const up = k === '+' || k === '=' || k === 'arrowup';
    audio.setVolume(Math.round((audio.vol + (up ? 0.1 : -0.1)) * 10) / 10); localStorage.setItem('tabi.vol', audio.vol);
    if (audio.muted && up) audio.setMuted(false);
    toast('Lautstärke ' + Math.round(audio.vol * 100 / 0.8) + ' %'); e.preventDefault();
  }
  else if (k === 'f') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
  else if (k === 'h') $('help').classList.toggle('on');
  else if (k === 'l') { const on = hud.toggle(); localStorage.setItem('tabi.hud', on ? '1' : '0'); toast(on ? 'Leistungsanzeige an' : 'Leistungsanzeige aus'); }
  else if (k === 't') { titles = !titles; localStorage.setItem('tabi.titles', titles ? '1' : '0'); toast(titles ? 'Ortstitel an' : 'Ortstitel aus'); if (!titles) showTitle(null, false); }
  else if (k === 'k') {
    qi = (qi + 2) % 3; localStorage.setItem('tabi.q', qi);
    post.dispose(); post = new Post(renderer, QUAL[qi].samples); setShadowSize(QUAL[qi].shadow); dynScale = 1; applySize();
    toast('Grafik: ' + QUAL[qi].name);
  }
});
// mouse move shows the cursor briefly
let curT; window.addEventListener('mousemove', () => { document.body.classList.remove('playing'); clearTimeout(curT); curT = setTimeout(() => started && document.body.classList.add('playing'), 2000); });

// test hooks
window.__root = () => cur && cur.root;
window.__pick = (nx, ny) => { const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(nx, ny), camera); rc.camera = camera; return rc.intersectObject(cur.root, true).slice(0, 4).map((h) => { const o = h.object, chain = []; for (let q = o; q && q !== cur.root; q = q.parent) chain.push(q.type); return { d: +h.distance.toFixed(2), type: o.type, chain: chain.join("<"), mat: o.material && o.material.type, col: o.material && o.material.color ? o.material.color.getHexString() : null, op: o.material && o.material.opacity, vis: o.visible, verts: o.geometry && o.geometry.attributes.position.count, wp: o.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(1)), p: h.point.toArray().map((v) => +v.toFixed(2)), vc: o.geometry.attributes.color && h.face ? [0, 1, 2].map((k) => +o.geometry.attributes.color.getComponent(h.face.a, k).toFixed(3)) : null, tri: h.face ? ["a", "b", "c"].map((k) => new THREE.Vector3().fromBufferAttribute(o.geometry.attributes.position, h.face[k]).toArray().map((v) => +v.toFixed(2))) : null }; }); };
window.__campos = () => [camera.position.toArray(), camera.getWorldDirection(new THREE.Vector3()).toArray(), camera.fov, camera.near];
// camera clearance probe: renders a small distance image from the camera along the whole flight and reports how
// close the nearest surface gets (alpha-tested foliage keeps its holes; particles, sprites and see-through sheets are skipped)
window.__probe = ({ scene: sc, t0 = 0, t1 = 300, step = 0.5, fov = 70, res = 96, thresh = 0.35, all = false, cut = 1.5 }) => {
  if (sc !== si) { si = sc; build(si); }
  const W = res, H = Math.round(res * 9 / 16), rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType }), buf = new Float32Array(W * H * 4);
  const pc = new THREE.PerspectiveCamera(fov, 16 / 9, 0.01, 50), tmp = new THREE.Scene(), cache = new Map(), swaps = [], keep = [];
  const dmat = (m) => {
    if (!cache.has(m)) cache.set(m, new THREE.ShaderMaterial({
      uniforms: { map: { value: m.alphaTest > 0 && m.map ? m.map : null }, alphaTest: { value: m.alphaTest > 0 && m.map ? m.alphaTest : 0 } }, side: m.side,
      vertexShader: '#include <common>\nvarying vec2 vUv; varying vec3 vP;\nvoid main(){ vUv = uv;\n#include <begin_vertex>\n#include <project_vertex>\nvP = mvPosition.xyz; }',
      fragmentShader: 'uniform sampler2D map; uniform float alphaTest; varying vec2 vUv; varying vec3 vP;\nvoid main(){ if (alphaTest > 0.0 && texture2D(map, vUv).a < alphaTest) discard; gl_FragColor = vec4(length(vP), 0.0, 0.0, 1.0); }',
    }));
    const d = cache.get(m); d.color = new THREE.Color(); d.emissive = new THREE.Color(); d.opacity = 1; // scenes animate these
    return d;
  };
  cur.root.traverse((o) => {
    if (o.isPoints || o.isSprite || (o.isLine && !all)) { if (o.visible) { o.visible = false; swaps.push([o, null]); } return; }
    if (!o.isMesh || Array.isArray(o.material)) return;
    const m = o.material;
    if (!all && m.transparent && !(m.alphaTest > 0) || o.userData.mirror) { if (o.visible) { o.visible = false; swaps.push([o, null]); } return; }
    swaps.push([o, m]); o.material = dmat(m); if (o.visible) keep.push(o);
  });
  const parent = cur.root.parent; tmp.add(cur.root);
  const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(); renderer.setClearColor(new THREE.Color(1000, 0, 0), 1);
  const out = [], rc = new THREE.Raycaster();
  for (let tt = t0; tt <= t1; tt += step) {
    try { cur.update(tt, step, camera); } catch (e) { if (!window.__pe) { window.__pe = 1; console.log("probe update error: " + e.message + " " + (e.stack || "").split("\n")[1]); } } camera.updateMatrixWorld();
    pc.position.copy(camera.position); pc.quaternion.copy(camera.quaternion); pc.updateMatrixWorld();
    renderer.setRenderTarget(rt); renderer.render(tmp, pc); renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf);
    // robust minimum: the 6th-nearest pixel, so a stray pixel doesn't count but anything the camera brushes does
    const near = [];
    for (let i = 0; i < W * H; i++) { const d = buf[i * 4]; if (d < cut) near.push([d, i]); }
    near.sort((a, b) => a[0] - b[0]);
    const close = near.filter((n) => n[0] < thresh).length, pick = near[Math.min(5, near.length - 1)] || [8, 0], mn = near.length > 5 ? pick[0] : 8, mi = pick[1];
    const r = { t: +tt.toFixed(2), min: +mn.toFixed(3), close, cam: camera.position.toArray().map((v) => +v.toFixed(2)), dir: camera.getWorldDirection(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)) };
    if (mn < thresh) {
      const px = mi % W, py = Math.floor(mi / W);
      rc.setFromCamera(new THREE.Vector2((px + 0.5) / W * 2 - 1, (py + 0.5) / H * 2 - 1), pc);
      const hit = rc.intersectObjects(keep, false)[0];
      if (hit) {
        const o = hit.object, m = swaps.find((s) => s[0] === o)[1];
        r.hit = { p: hit.point.toArray().map((v) => +v.toFixed(2)), type: o.isInstancedMesh ? 'inst' + o.count : 'mesh', verts: o.geometry.attributes.position.count, map: !!(m && m.map), color: m && m.color ? '#' + m.color.getHexString() : null, op: o.position.toArray().map((v) => +v.toFixed(1)), inst: hit.instanceId };
      }
    }
    if (window.__probeDump) r.buf = Array.from(buf);
    out.push(r);
  }
  renderer.setRenderTarget(null); renderer.setClearColor(old, oa); rt.dispose();
  parent.add(cur.root);
  for (const [o, m] of swaps) { if (m) o.material = m; else o.visible = true; }
  for (const m of cache.values()) m.dispose();
  return out;
};
window.__set = (o) => {
  if (o.scene !== undefined && o.scene !== si) { si = o.scene; build(si); }
  if (o.t !== undefined) t = o.t;
  if (o.utime !== undefined) U.uTime.value = o.utime;
  window.__dbgCam = o.cam || null;
  started = true; phase = 'play'; fade = 1; $('start').classList.add('hide');
};

resize();
build(si);
if (qs.has('autostart')) { started = true; phase = qs.has('freeze') ? 'play' : 'in'; fade = qs.has('freeze') ? 1 : 0; $('start').classList.add('hide'); }
if (qs.get('ui') === '0') { $('start').style.display = 'none'; $('title').style.display = 'none'; }
requestAnimationFrame(loop);
