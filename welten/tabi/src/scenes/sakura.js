// 2 · 花筏 – a spring morning along a canal lined with cherry trees in full bloom.
// Along the stone-walled canal under a tunnel of blossom and strings of paper lanterns, past a hanami picnic on a blue
// sheet, a dango stall, across a red wooden bridge; petals fall and drift on the water as rafts; a train crosses far ahead.
import * as THREE from 'three';
import { rng, Path, heightMesh, Builder, boxB, cylB, clamp, smooth, fbm, lerp, roundNormals, TAU, mergeGeometries } from '../util.js';
import { stdMat } from '../mats.js';
import { Rig } from '../camera.js';
import { instanced, houseGeo, parasolGeo, crossQuads } from '../props.js';
import { foliage, ridges } from '../scenery.js';
import { canvas, toTex, petalTex, norenTex, chochinTex, shojiTex, signTex } from '../textures.js';
import { particleField } from '../fx.js';
import { personParts, personGeo, outfit, Crowd } from '../people.js';

const HW = 4.2;      // half width of the canal (wall to wall)
const WY = -2.2;     // water level below the banks

// cherry blossom clump: a few dense balls of flowers (solid inside so the crown reads as a soft mass, bumpy at the edge),
// lighter on top, with a few twigs showing through
function blossomTex(seed) {
  const R = rng(seed), [c, x] = canvas(256, 256);
  const balls = []; for (let i = 0; i < 9; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 62; balls.push([128 + Math.cos(a) * r, 132 + Math.sin(a) * r * 0.8, R.range(30, 46)]); }
  const inside = (px, py) => balls.some(([bx, by, br]) => (px - bx) ** 2 + (py - by) ** 2 < br * br);
  const col = (h, k) => { const cc = new THREE.Color(h).multiplyScalar(k); return `rgb(${Math.min(255, cc.r * 255) | 0},${Math.min(255, cc.g * 255) | 0},${Math.min(255, cc.b * 255) | 0})`; };
  for (const [bx, by, br] of balls) { const g = x.createRadialGradient(bx - br * 0.3, by - br * 0.4, br * 0.1, bx, by, br); g.addColorStop(0, '#f6e2e6'); g.addColorStop(1, '#d6aab4'); x.fillStyle = g; x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill(); }
  x.strokeStyle = '#5a4442'; x.lineCap = 'round';
  for (let i = 0; i < 5; i++) { const a = R.range(0.3, 2.8); x.lineWidth = R.range(1.2, 2.2); x.beginPath(); x.moveTo(128 + R.range(-20, 20), 230); x.quadraticCurveTo(128 + Math.cos(a) * 40, 170 - Math.sin(a) * 30, 128 + Math.cos(a) * 95, 128 - Math.sin(a) * 70); x.stroke(); }
  const pal = ['#fdf2f4', '#fae4ea', '#f6d6de', '#ffffff', '#f0c4d0'];
  const flower = (px, py, s, k) => {
    x.fillStyle = col(R.pick(pal), k); const r0 = R() * TAU;
    for (let p = 0; p < 5; p++) { const pa = r0 + (p / 5) * TAU; x.beginPath(); x.arc(px + Math.cos(pa) * s * 0.55, py + Math.sin(pa) * s * 0.55, s * 0.5, 0, 7); x.fill(); }
    if (R() < 0.5) { x.fillStyle = R() < 0.7 ? '#d07088' : '#d8a050'; x.fillRect(px - 0.6, py - 0.6, 1.2, 1.2); }
  };
  for (let i = 0; i < 2600; i++) {
    const px = R() * 256, py = R() * 256; if (!inside(px, py)) continue;
    let k = 0.84 + (1 - py / 256) * 0.2; for (const [bx, by, br] of balls) { const d = Math.hypot(px - bx, py - by) / br; if (d < 1) k = Math.max(k, 0.86 + (by - py) / br * 0.1); }
    flower(px, py, R.range(2.4, 3.8), k);
  }
  // bumpy edge: flowers sitting on the rim of each ball
  for (const [bx, by, br] of balls) for (let i = 0; i < 60; i++) { const a = R() * TAU, r = br + R.range(-2, 4); const px = bx + Math.cos(a) * r, py = by + Math.sin(a) * r; if (px > 4 && px < 252 && py > 4 && py < 252) flower(px, py, R.range(2.4, 3.6), 0.9 - Math.sin(a) * 0.08); }
  return toTex(c, { aniso: 8 });
}

// petal rafts (hanaikada) drifting in streaks on the water; tiles along v
function raftTex(seed) {
  const R = rng(seed), [c, x] = canvas(256, 1024);
  const pal = ['#fbe8ee', '#f6d2dc', '#ffffff', '#f2c4d0'];
  for (let st = 0; st < 9; st++) {
    let u = R.range(20, 236); const w = R.range(6, 26), dens = R.range(0.4, 1);
    for (let v = 0; v < 1024; v += 2) {
      u += Math.sin(v * 0.012 + st) * 0.35 + R.range(-0.3, 0.3); u = clamp(u, 8, 248);
      const k = Math.pow(0.5 + 0.5 * Math.sin(v * 0.006 * Math.PI * 2 / 1.5 + st * 2), 2) * dens; // clumps along the streak (period divides 1024 closely)
      const n = Math.floor(k * 3.2 + R());
      for (let i = 0; i < n; i++) { x.fillStyle = R.pick(pal); x.beginPath(); x.ellipse(u + R.range(-w, w) * k, v + R.range(-2, 2), R.range(1.6, 3), R.range(1.1, 2), R() * 6, 0, 7); x.fill(); }
    }
  }
  for (let i = 0; i < 500; i++) { x.fillStyle = R.pick(pal); x.beginPath(); x.ellipse(R() * 256, R() * 1024, 2, 1.4, R() * 6, 0, 7); x.fill(); }
  return toTex(c, { repeat: true });
}

// cut-stone canal wall (ishigaki): rows of rough blocks with bevelled edges and dark joints
function stoneTex(seed) {
  const R = rng(seed), S = 512, [c, x] = canvas(S, S);
  x.fillStyle = '#3a3632'; x.fillRect(0, 0, S, S);
  let y = 0;
  while (y < S) {
    const h = Math.min(S - y, R.range(44, 80)); let xx = -R.range(0, 50);
    while (xx < S) {
      const w = R.range(60, 130), k = R.range(0.78, 1.12), b = [150 * k, 144 * k, 132 * k], j = () => R.range(-4, 4);
      const q = [[xx + 3 + j(), y + 3 + j()], [xx + w - 3 + j(), y + 3 + j()], [xx + w - 3 + j(), y + h - 3 + j()], [xx + 3 + j(), y + h - 3 + j()]];
      const poly = (o, col) => { x.fillStyle = col; x.beginPath(); q.forEach(([a, bb], i) => (i ? x.lineTo : x.moveTo).call(x, a + o, bb + o)); x.fill(); };
      poly(2, 'rgba(0,0,0,0.5)'); poly(0, `rgb(${b[0] | 0},${b[1] | 0},${b[2] | 0})`);
      x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(q[0][0], q[0][1], w - 6, 4);
      for (let i = 0; i < 50; i++) { x.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '20,20,10'},${R() * 0.08})`; x.fillRect(xx + R() * w, y + R() * h, R.range(2, 9), R.range(2, 7)); }
      if (R() < 0.25) { x.fillStyle = 'rgba(70,90,40,0.25)'; x.beginPath(); x.ellipse(xx + R() * w, y + h - 6, R.range(8, 22), R.range(3, 7), 0, 0, 7); x.fill(); }
      xx += w;
    }
    y += h;
  }
  return toTex(c, { repeat: true });
}

// one texture atlas (4×4 cells of 256²) for facade details and lanterns
function facadeAtlas(R) {
  const N = 4, C = 256, [c, x] = canvas(N * C, N * C);
  const cell = (i) => { const cx = i % N, cy = (i / N) | 0; return { u0: cx / N, v0: 1 - (cy + 1) / N, du: 1 / N, dv: 1 / N, px: cx * C, py: cy * C }; };
  const koshi = (i, wood, gap) => { const q = cell(i); x.fillStyle = gap; x.fillRect(q.px, q.py, C, C); x.fillStyle = wood; for (let s = 0; s < 24; s++) x.fillRect(q.px + s * (C / 24), q.py, C / 24 * 0.62, C); x.fillRect(q.px, q.py, C, 10); x.fillRect(q.px, q.py + C - 10, C, 10); x.fillRect(q.px, q.py + C * 0.55, C, 6); };
  koshi(0, '#4a3022', '#120c08'); koshi(1, '#8a6a48', '#2a1e16');
  { const q = cell(2); x.fillStyle = '#b89a62'; x.fillRect(q.px, q.py, C, C); for (let s = 0; s < C; s += 3) { x.fillStyle = `rgba(60,40,20,${0.25 + R() * 0.2})`; x.fillRect(q.px, q.py + s, C, 1); } x.fillStyle = '#5a3a22'; for (const u of [0.2, 0.5, 0.8]) x.fillRect(q.px + C * u, q.py, 2, C); }
  x.drawImage(shojiTex(4, 4, true).image, cell(3).px, cell(3).py, C, C);
  const shops = [['だんご', '#2a4a3a', '#f2ecdc'], ['甘味処', '#6a1a24', '#f4ecd8'], ['茶房', '#1d2a4a', '#efe8dc'], ['そば', '#2a2a2a', '#f4ecd8']];
  shops.forEach(([t, bg, fg], i) => x.drawImage(norenTex(t, { bg, fg, panels: 3 }).image, cell(4 + i).px, cell(4 + i).py, C, C));
  { const q = cell(8); const g = x.createLinearGradient(0, q.py, 0, q.py + C); g.addColorStop(0, '#2a2420'); g.addColorStop(1, '#5a4030'); x.fillStyle = g; x.fillRect(q.px, q.py, C, C); x.fillStyle = 'rgba(255,200,140,0.35)'; x.fillRect(q.px + 30, q.py + 60, 80, 120); x.fillRect(q.px + 150, q.py + 70, 60, 110); x.fillStyle = '#1a1614'; x.fillRect(q.px, q.py, C, 8); x.fillRect(q.px + C / 2 - 3, q.py, 6, C); x.fillRect(q.px, q.py + C - 8, C, 8); }
  x.drawImage(chochinTex('さくら', { bg: '#f7d6de', fg: '#c02a50' }).image, cell(9).px, cell(9).py, C, C);
  x.drawImage(chochinTex('花見', { bg: '#fbf3ea', fg: '#c02a50' }).image, cell(10).px, cell(10).py, C, C);
  // standing shop signs (narrow, drawn into the left half of a cell) and a vending machine front
  [['甘味', '#3a2414', '#f4ead4'], ['和菓子', '#f2ecdc', '#6a1a24'], ['抹茶', '#2a4a2a', '#f2ecdc']].forEach(([t, bg, fg], i) => { const q = cell(12 + i); x.drawImage(signTex(t, { bg, fg, border: fg }).image, q.px, q.py, C / 2, C); });
  { const q = cell(15); x.fillStyle = '#e8eaec'; x.fillRect(q.px, q.py, C, C); x.fillStyle = '#20242a'; x.fillRect(q.px + 14, q.py + 20, C - 28, 120);
    const dc = ['#c83a2a', '#e8c040', '#3a7ac8', '#2a8a4a', '#f2f2f2', '#8a4a2a', '#e86a2a'];
    for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) { x.fillStyle = dc[(r * 3 + k) % 7]; x.fillRect(q.px + 22 + k * 31, q.py + 30 + r * 38, 18, 28); x.fillStyle = '#f04030'; x.fillRect(q.px + 24 + k * 31, q.py + 60 + r * 38, 14, 3); }
    x.fillStyle = '#3a3e44'; x.fillRect(q.px + 30, q.py + 180, 100, 30); x.fillStyle = '#c8241a'; x.fillRect(q.px, q.py, C, 12); }
  { const q = cell(11); x.fillStyle = '#e8e2d6'; x.fillRect(q.px, q.py, C, C); for (let i = 0; i < 200; i++) { x.fillStyle = `rgba(80,60,40,${R() * 0.06})`; x.fillRect(q.px + R() * C, q.py + R() * C, R.range(3, 20), R.range(2, 8)); } }
  return { tex: toTex(c), cell };
}
const remap = (g, q) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, q.u0 + uv.getX(i) * q.du, q.v0 + uv.getY(i) * q.dv); return g; };

// a Somei-Yoshino cherry: short dark trunk leaning towards the water, long limbs that droop at the tips, blossom cards on every twig
function sakuraGeos(R, { lean = 0.32, size = 1 } = {}) {
  const tb = new Builder(), cards = [], bark = '#6e5e58', bark2 = '#7a6862';
  const seg = (a, b, r0, r1, col = bark) => { const d = b.clone().sub(a), g = cylB(r1, r0, d.length(), r0 > 0.12 ? 6 : 4); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); tb.add(g, col, [0, 0, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.1 }); };
  // a blossom spot: one lying and one standing card (reads from below and from the side); kept above head height over the path (local -x)
  const card = (p, s) => {
    const c = new THREE.Vector3(p.x + R.range(-0.4, 0.4), p.y + R.range(-0.2, 0.3), p.z + R.range(-0.4, 0.4));
    if (c.x < -0.6) c.y = Math.max(c.y, 2.9 + s * 0.3);
    const q1 = new THREE.PlaneGeometry(s, s * 0.85); q1.rotateX(-Math.PI / 2 + R.range(-0.35, 0.35)); q1.rotateY(R() * Math.PI); q1.translate(c.x, c.y, c.z); cards.push(q1);
    const q2 = new THREE.PlaneGeometry(s * 0.8, s * 0.7); q2.rotateX(R.range(-0.3, 0.3)); q2.rotateY(R() * Math.PI); q2.translate(c.x, c.y, c.z); cards.push(q2);
  };
  let p = new THREE.Vector3(0, -0.3, 0), dir = new THREE.Vector3(Math.sin(lean), 1, R.range(-0.1, 0.1)).normalize();
  for (let i = 0; i < 3; i++) { const n = p.clone().addScaledVector(dir, 0.95 * size); seg(p, n, 0.3 - i * 0.04, 0.26 - i * 0.04); p = n; dir.x += R.range(-0.1, 0.15); dir.z += R.range(-0.15, 0.15); dir.normalize(); }
  const top = p.clone(), limbs = R.int(6, 8);
  for (let l = 0; l < limbs; l++) {
    // limbs fan out, more of them towards the water (+x)
    const az = (l / limbs) * TAU * 0.85 - 0.95 + R.range(-0.25, 0.25), el = R.range(0.25, 0.8);
    let d = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), q = top.clone(), r = 0.17;
    const nseg = R.int(3, 4), len = R.range(1.2, 1.7) * size * (d.x > 0 ? 1.15 : 0.85);
    for (let s = 0; s < nseg; s++) {
      const n = q.clone().addScaledVector(d, len); seg(q, n, r, r * 0.7, s ? bark2 : bark); r *= 0.7;
      d.y -= R.range(0.12, 0.3); d.x += R.range(-0.2, 0.2); d.z += R.range(-0.2, 0.2); d.normalize(); // the tips droop
      // twigs and flowers along the limb
      for (let k = 0; k < (s ? 2 : 1); k++) {
        const td = new THREE.Vector3(R.range(-1, 1), R.range(-0.2, 0.7), R.range(-1, 1)).normalize(), tl = R.range(0.6, 1.2) * size, te = n.clone().addScaledVector(td, tl);
        card(te, R.range(1.3, 2.0) * size);
      }
      card(n, R.range(1.5, 2.2) * size);
      q = n;
    }
    for (let m = 0; m < 3; m++) card(q.clone().add(new THREE.Vector3(R.range(-0.5, 0.5), R.range(-0.6, 0.2), R.range(-0.5, 0.5))), R.range(1.4, 2.2) * size);
  }
  for (let m = 0; m < 4; m++) card(top.clone().add(new THREE.Vector3(R.range(-1, 1.5), R.range(0.6, 1.6), R.range(-1, 1))), R.range(1.8, 2.4) * size);
  const crown = mergeGeometries(cards); crown.computeBoundingBox(); const cc = crown.boundingBox.getCenter(new THREE.Vector3());
  roundNormals(crown, cc.x, cc.z, 0.9, cc.y);
  return { trunk: tb.build(), crown };
}

export default {
  id: 'sakura', audio: 'sakura',
  title: { jp: '花筏', de: 'Blütenflöße', sub: 'Frühlingsmorgen am Kirschblütenkanal', hanko: '春' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const sunDir = new THREE.Vector3(0.45, 0.55, -0.7).normalize();
    const Z0 = 70, Z1 = -430, ZB = [-70, -122, -190], VIA = -300; // canal extent, bridges, railway viaduct
    const nearBridge = (z, m = 3.2) => ZB.some((b) => Math.abs(z - b) < m);
    const atlas = facadeAtlas(R);

    // ---------- path: left bank, over the red bridge, on along the right bank ----------
    const BZ = ZB[1], deckY = (x) => 0.08 + 0.48 * (1 - (x / (HW + 1.4)) ** 2);
    const pts = [[-7.2, 0, 16], [-7.3, 0, -20], [-7.0, 0, -60], [-7.2, 0, -100], [-6.8, 0, -116.5], [-5.2, 0.1, -121.4], [-2.5, deckY(-2.5), BZ], [0, deckY(0), BZ], [2.5, deckY(2.5), BZ], [5.2, 0.1, BZ - 0.6], [6.9, 0, -127.5], [7.2, 0, -150], [7.2, 0, -215]];
    const path = new Path(pts, false, 0.5); const L = path.length;
    const sAt = (x, z) => path.nearest(x, z, 0.25).s;

    // ---------- ground: two banks with paved paths, petals swept into drifts ----------
    const PLAZA = { z0: -34, z1: -58, x: -10.2 }, YATAI = new THREE.Vector3(-12.2, 0, -100);
    const cPave = new THREE.Color('#b2aa9a'), cPave2 = new THREE.Color('#9a9284'), cPetal = new THREE.Color('#f0dcdc'), cEarth = new THREE.Color('#6e6252'), cGrass = new THREE.Color('#6a7a3a'), cGrass2 = new THREE.Color('#8a9048');
    const bankH = (x, z) => (fbm(x * 0.3, z * 0.3, 2) - 0.5) * 0.04;
    for (const k of [-1, 1]) {
      const g = heightMesh(k < 0 ? -48 : HW, Z1, k < 0 ? -HW : 48, Z0, 1.4, bankH, (x, z, y, c) => {
        const ax = Math.abs(x), n = fbm(x * 0.4, z * 0.4, 3), pet = smooth(0.55, 0.75, fbm(x * 0.15 + 7, z * 0.15, 3));
        c.copy(cPave).lerp(cPave2, n * 0.8);
        c.lerp(cPetal, pet * 0.75 + smooth(HW + 1.4, HW + 0.2, ax) * 0.5 + smooth(HW + 4.8, HW + 6.2, ax) * 0.35);
        if (ax > HW + 6.2) c.copy(cEarth).lerp(cGrass, n * 0.5);
        if (k < 0 && z < PLAZA.z0 && z > PLAZA.z1 && x < PLAZA.x) c.copy(cGrass).lerp(cGrass2, n).lerp(cPetal, pet * 0.6 + 0.15);
      });
      const m = new THREE.Mesh(g, stdMat({ detail: 0.7, detailScale: 2.2 })); m.receiveShadow = true; root.add(m);
    }

    // ---------- canal: stone walls, coping, water, petal rafts ----------
    {
      const st = stoneTex(R() * 1e3 | 0), pos = [], uv = [], col = [], idx = [];
      const rows = [[0.0, 1.0], [WY + 0.5, 0.82], [WY + 0.1, 0.5], [WY - 0.8, 0.35]];
      const mc = [new THREE.Color('#f2f0ea'), new THREE.Color('#d8d6cc'), new THREE.Color('#7a8a62'), new THREE.Color('#4a5a40')];
      for (const k of [-1, 1]) {
        const base = pos.length / 3, nz = Math.ceil((Z0 - Z1) / 2);
        for (let i = 0; i <= nz; i++) {
          const z = Z0 - i * 2;
          rows.forEach(([y], r) => { const x = k * (HW - (0 - y) * 0.08); pos.push(x, y, z); uv.push(z / 2.6 * k, y / 2.6); const cc = mc[r].clone().multiplyScalar(0.92 + fbm(z * 0.2, r, 2) * 0.16); col.push(cc.r, cc.g, cc.b); });
        }
        for (let i = 0; i < nz; i++) for (let r = 0; r < 3; r++) {
          const a = base + i * 4 + r, b = a + 4;
          if (k < 0) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); wg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); wg.setIndex(idx); wg.computeVertexNormals();
      const walls = new THREE.Mesh(wg, stdMat({ map: st, roughness: 0.9, detail: 0.4, detailScale: 3 })); walls.receiveShadow = true; root.add(walls);
    }
    const water = new THREE.Mesh(new THREE.PlaneGeometry(2 * HW + 0.4, Z0 - Z1, 4, 150).rotateX(-Math.PI / 2), stdMat({ vertexColors: false, color: '#26383a', roughness: 0.06, refl: 0.92, reflRough: 0.01, reflBase: 0.55 }));
    water.position.set(0, WY, (Z0 + Z1) / 2); water.userData.mirror = true; root.add(water);
    const rt = raftTex(R() * 1e3 | 0); rt.repeat.set(1, (Z0 - Z1) / 14);
    const rafts = new THREE.Mesh(new THREE.PlaneGeometry(2 * HW, Z0 - Z1).rotateX(-Math.PI / 2), stdMat({ vertexColors: false, map: rt, transparent: true, depthWrite: false, roughness: 0.7, emissive: new THREE.Color('#3a2228') }));
    rafts.position.set(0, WY + 0.015, (Z0 + Z1) / 2); rafts.userData.noRefl = true; rafts.renderOrder = 3; root.add(rafts);

    const sb = new Builder();   // static vertex-coloured bits
    const ab = new Builder();   // pieces textured from the facade atlas
    // coping stones, a low wooden railing, lantern poles and ropes along both edges
    const lanterns = [[], []];
    for (const k of [-1, 1]) {
      for (let z = Z0; z > Z1; z -= 1.2) sb.add(boxB(0.55, 0.16, 1.16), new THREE.Color('#b4aea2').multiplyScalar(R.range(0.85, 1.05)), [k * (HW + 0.22), -0.06, z - 0.6]);
      for (let z = Z0 - 1; z > Z1; z -= 2.4) {
        if (nearBridge(z) || Math.abs(z - VIA) < 3) continue;
        sb.add(boxB(0.12, 0.85, 0.12), '#4a3a2c', [k * (HW + 0.3), 0, z]);
        if (!nearBridge(z - 2.4) && z - 2.4 > Z1) for (const y of [0.42, 0.78]) sb.add(boxB(0.06, 0.07, 2.4), '#5a4634', [k * (HW + 0.3), y, z - 1.2]);
      }
      // lantern strings: poles every 7.2 m, rope sagging between them, a lantern every 1.8 m
      const lx = k * (HW + 0.55);
      for (let z = Z0 - 2; z > Z1 + 8; z -= 7.2) {
        if (nearBridge(z, 4) || nearBridge(z - 7.2, 4) || Math.abs(z - VIA) < 8) continue;
        sb.add(cylB(0.05, 0.06, 2.95, 6), '#5a4634', [lx, 0, z]);
        let prev = null;
        for (let i = 0; i <= 8; i++) {
          const u = i / 8, zz = z - u * 7.2, y = 2.85 - 0.32 * Math.sin(u * Math.PI), p = new THREE.Vector3(lx, y, zz);
          if (prev) { const d = p.clone().sub(prev), g = cylB(0.008, 0.008, d.length(), 3); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(prev.x, prev.y, prev.z); sb.add(g, '#2a2420'); }
          if (i % 2 === 1) lanterns[(i >> 1) % 2].push({ x: lx, y: y - 0.42, z: zz, ry: k > 0 ? Math.PI / 2 : -Math.PI / 2 });
          prev = p;
        }
      }
    }
    {
      const lp = []; for (let i = 0; i <= 7; i++) { const v = i / 7; lp.push(new THREE.Vector2(0.17 * Math.pow(Math.sin(v * Math.PI), 0.55) + 0.025, (v - 0.5) * 0.46)); }
      [9, 10].forEach((ci, j) => {
        const lg = new THREE.LatheGeometry(lp, 10); remap(lg, atlas.cell(ci));
        const cap = new Builder(); cap.add(cylB(0.1, 0.1, 0.04, 6), '#1a1412', [0, 0.22, 0]); cap.add(cylB(0.1, 0.1, 0.04, 6), '#1a1412', [0, -0.26, 0]); cap.add(cylB(0.006, 0.006, 0.2, 3), '#1a1412', [0, 0.24, 0]);
        root.add(instanced(lg, stdMat({ map: atlas.tex, vertexColors: false, roughness: 0.7, selfLit: 0.35, side: THREE.DoubleSide }), lanterns[j], { shadow: false }));
        root.add(instanced(cap.build(), stdMat({ roughness: 0.6 }), lanterns[j], { shadow: false }));
      });
    }

    // ---------- bridges ----------
    const stoneMat = stdMat({ map: stoneTex(R() * 1e3 | 0), roughness: 0.9 });
    { // A: stone arch bridge
      const S = HW + 1.6, sh = new THREE.Shape();
      sh.moveTo(-S, 0.15); for (let i = 1; i <= 16; i++) { const x = -S + (i / 16) * 2 * S; sh.lineTo(x, 0.15 + 0.6 * (1 - (x / S) ** 2)); }
      sh.lineTo(S, WY - 0.6); sh.lineTo(HW - 0.1, WY - 0.6);
      for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; sh.lineTo(Math.cos(a) * (HW - 0.1), WY - 0.6 + Math.sin(a) * (-WY + 0.25)); }
      sh.lineTo(-S, WY - 0.6); sh.closePath();
      const eg = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false, curveSegments: 1 }); eg.translate(0, 0, -1.5);
      const uv = eg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.6, uv.getY(i) / 2.6);
      const col = new Float32Array(eg.attributes.position.count * 3).fill(0.95); eg.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(eg, stoneMat); m.position.set(0, 0, ZB[0]); m.castShadow = m.receiveShadow = true; root.add(m);
      for (const e of [-1, 1]) for (let i = 0; i < 12; i++) { const x0 = -S + (i / 12) * 2 * S, x1 = x0 + (2 * S) / 12, y0 = 0.15 + 0.6 * (1 - (x0 / S) ** 2), y1 = 0.15 + 0.6 * (1 - (x1 / S) ** 2); sb.add(boxB(Math.hypot(x1 - x0, y1 - y0) + 0.02, 0.55, 0.26), '#a8a296', [(x0 + x1) / 2, (y0 + y1) / 2, ZB[0] + e * 1.4], [0, 0, Math.atan2(y1 - y0, x1 - x0)]); }
      for (const e of [-1, 1]) for (const x of [-S, S]) sb.add(boxB(0.4, 0.95, 0.4), '#b0aa9c', [x, 0.1, ZB[0] + e * 1.4]);
    }
    { // B: red wooden bridge the walk crosses
      const S = HW + 1.4, z = BZ, wcol = '#7a5a3e';
      for (let x = -S; x < S; x += 0.25) sb.add(boxB(0.24, 0.07, 2.6), new THREE.Color(wcol).multiplyScalar(R.range(0.85, 1.1)), [x + 0.12, deckY(x + 0.12) - 0.07, z]);
      for (const e of [-1, 1]) {
        for (let i = 0; i < 14; i++) { const x0 = -S + (i / 14) * 2 * S, x1 = x0 + (2 * S) / 14, y0 = deckY(x0), y1 = deckY(x1), a = Math.atan2(y1 - y0, x1 - x0), L2 = Math.hypot(x1 - x0, y1 - y0) + 0.03;
          sb.add(boxB(L2, 0.1, 0.12), '#b8321e', [(x0 + x1) / 2, (y0 + y1) / 2 + 0.95, z + e * 1.3], [0, 0, a]); sb.add(boxB(L2, 0.07, 0.07), '#b8321e', [(x0 + x1) / 2, (y0 + y1) / 2 + 0.45, z + e * 1.3], [0, 0, a]);
          sb.add(boxB(0.11, 1.0, 0.11), '#a82a1a', [x0, y0 - 0.02, z + e * 1.3]); sb.add(boxB(L2, 0.22, 0.1), '#5a3e2a', [(x0 + x1) / 2, (y0 + y1) / 2 - 0.3, z + e * 1.34], [0, 0, a]); }
        for (const x of [-S, S]) { sb.add(boxB(0.16, 1.1, 0.16), '#a82a1a', [x, deckY(x) - 0.05, z + e * 1.3]); sb.add(new THREE.SphereGeometry(0.1, 10, 6), '#3a3a3a', [x, deckY(x) + 1.12, z + e * 1.3], [0, 0, 0], [1, 1.4, 1]); }
        for (const x of [-1.7, 1.7]) sb.add(cylB(0.13, 0.15, deckY(x) - WY + 0.4, 8), '#4a3a2c', [x, WY - 0.5, z + e * 1.0]);
      }
      for (const x of [-1.7, 1.7]) sb.add(boxB(0.2, 0.25, 2.4), '#4a3a2c', [x, deckY(x) - 0.4, z]);
    }
    { // C: a plain stone slab bridge further on
      const z = ZB[2]; sb.add(boxB(2 * HW + 1.6, 0.4, 3.2), '#9a968c', [0, -0.3, z]);
      for (const e of [-1, 1]) for (let x = -HW - 0.6; x <= HW + 0.6; x += 1.3) { sb.add(boxB(0.18, 0.75, 0.18), '#b0aca0', [x, 0.05, z + e * 1.5]); if (x + 1.3 <= HW + 0.7) sb.add(boxB(1.3, 0.12, 0.12), '#b0aca0', [x + 0.65, 0.62, z + e * 1.5]); }
    }
    // the railway viaduct closing the view far ahead
    {
      sb.add(boxB(520, 1.1, 7), '#9a9890', [0, 8, VIA]); sb.add(boxB(520, 0.9, 0.25), '#8a8880', [0, 9.1, VIA - 3.4]); sb.add(boxB(520, 0.9, 0.25), '#8a8880', [0, 9.1, VIA + 3.4]);
      for (const x of [-HW - 1.2, HW + 1.2, -22, 22, -42, 42, -62, 62]) sb.add(boxB(1.6, 8.1, 3.8), '#a4a298', [x, -0.1, VIA]);
      for (let x = -110; x < 110; x += 9) sb.add(cylB(0.08, 0.08, 4.2, 5), '#5a5a5a', [x, 9.1, VIA - 3]); // catenary posts
      sb.add(boxB(240, 0.05, 0.05), '#3a3a3a', [0, 13.1, VIA]);
    }

    // ---------- houses: machiya facing the canal, cafés and shops, more roofs behind ----------
    const hb = new Builder();
    const walls = ['#e8e2d6', '#d8cfbe', '#4a3a2e', '#5a4636', '#3a302a', '#c8bca8', '#efe9de'];
    const facades = [];
    for (const k of [-1, 1]) {
      let z = Z0 - 2;
      while (z > Z1 + 10) {
        const w = R.range(5, 8.5), zc = z - w / 2;
        z -= w + R.range(0.2, 1.4);
        if (Math.abs(zc - VIA) < 9) continue;
        if (k < 0 && zc < PLAZA.z0 + 2 && zc > PLAZA.z1 - 2) continue;
        if (k < 0 && Math.abs(zc - YATAI.z) < 4.5) continue;
        const d = R.range(7, 10), floors = R() < 0.8 ? 2 : 1, h = R.range(2.8, 3.2), fx = k * (HW + 6.8), hx = fx + k * d / 2;
        const wall = R.pick(walls), dark = new THREE.Color(wall).getHSL({}).l < 0.4;
        hb.add(houseGeo(R, { w, d, h, floors, roof: R.pick(['#3a3e44', '#45484c', '#30343a', '#5a4a3e']), wall, frame: '#2a2018' }), '#fff', [hx, -0.05, zc], [0, k < 0 ? Math.PI / 2 : -Math.PI / 2, 0], [1, 1, 1], { keepColor: true });
        // ground floor front: lattice, shop with noren, or a café window; small eave above it
        const ry = k < 0 ? Math.PI / 2 : -Math.PI / 2, kind = R();
        const front = (ci, ww, hh, y, dz = 0) => { const g = new THREE.PlaneGeometry(ww, hh); remap(g, atlas.cell(ci)); ab.add(g, '#ffffff', [fx - k * 0.03, y + hh / 2, zc + dz], [0, ry, 0]); };
        if (kind < 0.4) front(dark ? 0 : 1, w - 0.6, 2.1, 0);
        else if (kind < 0.7) { front(dark ? 0 : 1, w * 0.3, 2.1, 0, -w * 0.33); front(8, w * 0.5, 2.1, 0, w * 0.12); const nz = zc + w * 0.12, ng = new THREE.PlaneGeometry(Math.min(2.2, w * 0.45), 0.75); remap(ng, atlas.cell(4 + R.int(0, 3))); ab.add(ng, '#fff', [fx - k * 0.22, 1.72, nz], [0, ry, 0]); }
        else front(8, w - 0.8, 2.2, 0);
        sb.add(boxB(0.9, 0.05, w + 0.2), R.pick(['#3a3e44', '#4a4038']), [fx - k * 0.35, 2.55, zc], [0, 0, k * 0.3]);
        if (floors === 2) front(R() < 0.5 ? 2 : (dark ? 0 : 3), Math.min(w - 1.6, 3.6), 1.1, h + 0.55, R.range(-0.5, 0.5));
        facades.push({ x: fx, z: zc, w });
        // life at the front: posts, potted plants, bicycles, a standing sign, AC units
        const out = (d) => fx - k * d;
        for (let j = 1; j < 3; j++) sb.add(boxB(0.14, 2.45, 0.14), '#2a2018', [out(0.06), 0, zc - w / 2 + (j * w) / 3]);
        if (floors === 2) { sb.add(boxB(0.5, 0.06, w * 0.7), '#3a2a1e', [out(0.25), h + 0.15, zc]); for (let q = -w * 0.35; q <= w * 0.35; q += 0.6) sb.add(boxB(0.04, 0.6, 0.04), '#3a2a1e', [out(0.48), h + 0.2, zc + q]); sb.add(boxB(0.04, 0.05, w * 0.7), '#3a2a1e', [out(0.48), h + 0.8, zc]); }
        for (let j = 0; j < R.int(0, 3); j++) { const pz = zc + R.range(-w / 2 + 0.4, w / 2 - 0.4); sb.add(cylB(0.2, 0.15, 0.36, 8), R.pick(['#6a4a3a', '#3a3a40', '#8a5a3a', '#4a5a6a']), [out(0.35), 0, pz]); for (let q = 0; q < 4; q++) sb.add(new THREE.IcosahedronGeometry(R.range(0.13, 0.22), 1), R.pick(['#2e5a26', '#3a6a2a', '#4a7a30']), [out(0.35) + R.range(-0.1, 0.1), 0.42 + R.range(0, 0.25), pz + R.range(-0.1, 0.1)]); if (R() < 0.5) for (let q = 0; q < 5; q++) sb.add(new THREE.IcosahedronGeometry(0.04, 0), R.pick(['#e8d040', '#e84a6a', '#f4f0f0']), [out(0.35) + R.range(-0.15, 0.15), 0.55 + R.range(0, 0.25), pz + R.range(-0.15, 0.15)]); }
        if (R() < 0.18) { // a bicycle leaning against the wall
          const bz = zc + R.range(-w / 3, w / 3), bx = out(0.45), bk = new Builder();
          for (const dz of [-0.52, 0.52]) bk.add(new THREE.TorusGeometry(0.32, 0.022, 5, 18), '#1a1a1a', [0, 0.33, dz], [0, Math.PI / 2, 0]);
          const fcol = R.pick(['#c8c8c4', '#2a3a6a', '#8a2a2a', '#e8e0c8']);
          bk.add(boxB(0.03, 0.03, 1.0), fcol, [0, 0.55, 0]); bk.add(boxB(0.03, 0.5, 0.03), fcol, [0, 0.33, -0.1], [0.25, 0, 0]); bk.add(boxB(0.03, 0.55, 0.03), fcol, [0, 0.33, 0.48], [-0.3, 0, 0]);
          bk.add(boxB(0.12, 0.04, 0.24), '#1a1a1a', [0, 0.84, -0.15]); bk.add(boxB(0.5, 0.025, 0.025), '#888', [0, 0.95, 0.46]); bk.add(boxB(0.3, 0.2, 0.25), '#8a8a86', [0, 0.78, 0.62]);
          sb.add(bk.build(), '#fff', [bx, 0, bz], [0, 0, k * 0.12], [1, 1, 1], { keepColor: true });
        }
        if (kind >= 0.4 && kind < 0.7 && R() < 0.8) { const sg = new THREE.PlaneGeometry(0.42, 1.1); remap(sg, { ...atlas.cell(12 + R.int(0, 2)), du: 0.125 }); for (const e of [1, -1]) ab.add(sg.clone(), '#fff', [out(0.9), 0.62, zc - w * 0.3 + e * 0.02], [0, ry + (e > 0 ? 0 : Math.PI), 0]); sb.add(boxB(0.06, 0.08, 0.5), '#2a1e14', [out(0.9), 0, zc - w * 0.3]); }
        if (floors === 2 && R() < 0.5) { const az = zc + R.range(-w / 3, w / 3); sb.add(boxB(0.3, 0.55, 0.75), '#dcdcd4', [out(-0.0) - k * 0.15, h + 1.3, az]); }
      }
      // a drinks machine and a red postbox at the path's edge
      for (const vz of k < 0 ? [-24, -148] : [-88, -210]) {
        const vx = k * (HW + 6.4), vm = new Builder(); vm.add(boxB(0.75, 1.82, 1.0), '#e4e6e8'); const fp = new THREE.PlaneGeometry(0.95, 1.7); remap(fp, atlas.cell(15)); ab.add(fp, '#fff', [vx - k * 0.385, 0.95, vz], [0, k < 0 ? Math.PI / 2 : -Math.PI / 2, 0]);
        sb.add(vm.build(), '#fff', [vx, 0, vz], [0, 0, 0], [1, 1, 1], { keepColor: true });
      }
      if (k > 0) { sb.add(cylB(0.2, 0.2, 1.0, 12), '#c8241a', [HW + 6.3, 0.25, -152]); sb.add(new THREE.SphereGeometry(0.2, 12, 6, 0, TAU, 0, Math.PI / 2), '#c8241a', [HW + 6.3, 1.25, -152]); sb.add(cylB(0.08, 0.08, 0.25, 8), '#3a3a3a', [HW + 6.3, 0, -152]); }
      // a second and third row of roofs behind
      for (let zz = Z0; zz > Z1 + 10; zz -= R.range(6, 10)) {
        if (Math.abs(zz - VIA) < 8) continue;
        const x = k * R.range(HW + 20, HW + 34), w = R.range(6, 10), d = R.range(7, 10);
        hb.add(houseGeo(R, { w, d, h: R.range(2.8, 3.3), floors: R() < 0.7 ? 2 : 3, roof: R.pick(['#3a3e44', '#45484c', '#5a4a3e']), wall: R.pick(walls), frame: '#2a2018' }), '#fff', [x, -0.1, zz], [0, R.range(-0.1, 0.1), 0], [1, 1, 1], { keepColor: true });
      }
    }
    { const m = new THREE.Mesh(hb.build(), stdMat({ detail: 0.5, detailScale: 3, planks: 0.12, selfLit: 0.05 })); m.castShadow = m.receiveShadow = true; root.add(m); }
    root.add(ridges({ cx: 0, cz: -150, dir: Math.PI, spread: Math.PI * 1.4, base: -10, seed: R() * 10, layers: [{ dist: 420, h: 40, freq: 7, top: '#8a96a8', bot: '#c8c4cc' }, { dist: 700, h: 80, freq: 4, top: '#a4acc0', bot: '#d4d0d8' }] }));

    // ---------- cherry trees along both edges, three big ones in the pocket park ----------
    const variants = [0, 1, 2, 3].map(() => sakuraGeos(R, { lean: R.range(0.16, 0.3), size: R.range(0.95, 1.1) }));
    const bt = blossomTex(R() * 1e3 | 0), bf = foliage(bt, { wind: 0.12, windH: 6, emissive: 0.32, alphaTest: 0.42 });
    const trees = [[], [], [], []];
    for (const k of [-1, 1]) for (let z = Z0 - R.range(0, 4); z > Z1 + 5; z -= R.range(5.6, 7.4)) {
      if (nearBridge(z, 3.5) || Math.abs(z - VIA) < 5) continue;
      trees[R.int(0, 3)].push({ x: k * (HW + R.range(0.75, 1.05)), y: 0, z, ry: (k < 0 ? 0 : Math.PI) + R.range(-0.35, 0.35), s: R.range(0.92, 1.12) });
    }
    for (const [x, z] of [[-14, -38], [-21, -47], [-13.5, -55.5]]) trees[R.int(0, 3)].push({ x, y: 0, z, ry: R() * TAU, s: 1.25, sy: 1.15 });
    trees.forEach((list, i) => {
      root.add(instanced(variants[i].trunk, stdMat({ roughness: 0.9, detail: 0.6, detailScale: 3 }), list));
      root.add(instanced(variants[i].crown, bf.m, list, { depth: bf.d }));
    });
    // park: grass tufts, a low hedge, the hanami sheet
    {
      const gt = (() => { const R2 = rng(77), [c, x] = canvas(128, 128); for (let i = 0; i < 70; i++) { const x0 = 64 + R2.range(-40, 40), len = R2.range(30, 70); x.strokeStyle = R2.pick(['#5a7a2a', '#6a8a34', '#4a6a24', '#7a9a3a']); x.lineWidth = R2.range(1.5, 3); x.beginPath(); x.moveTo(x0, 128); x.quadraticCurveTo(x0 + R2.range(-8, 8), 128 - len * 0.6, x0 + R2.range(-14, 14), 128 - len); x.stroke(); } for (let i = 0; i < 8; i++) { x.fillStyle = R2.pick(['#f4f0e0', '#f8e060']); x.beginPath(); x.arc(64 + R2.range(-40, 40), R2.range(60, 100), 3, 0, 7); x.fill(); } return toTex(c); })();
      const gq = crossQuads(0.5, 0.26, 3, -0.02); roundNormals(gq, 0, 0, 1.4);
      const gf = foliage(gt, { wind: 0.2, windH: 0.5, emissive: 0.06, shadow: false }), list = [];
      for (let i = 0; i < 3000 && list.length < 900; i++) { const x = R.range(-27, PLAZA.x - 0.3), z = R.range(PLAZA.z1, PLAZA.z0); if (Math.abs(x + 16) < 2.6 && Math.abs(z + 46) < 2.1) continue; list.push({ x, y: 0, z, ry: R() * 6, s: R.range(0.6, 1.2) }); }
      root.add(instanced(gq, gf.m, list, { shadow: false }));
      for (let z = PLAZA.z0; z > PLAZA.z1; z -= 0.7) sb.add(new THREE.IcosahedronGeometry(0.42, 1), R.pick(['#3a5a2a', '#44662e', '#365426']), [-27.5, 0.3, z], [0, R() * 6, 0], [1, 0.9, 1.3]);
    }
    const TP = new THREE.Vector3(-16, 0, -46);
    {
      const tg = new THREE.PlaneGeometry(4.6, 3.6, 10, 8); tg.rotateX(-Math.PI / 2); const p = tg.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, 0.02 + Math.max(0, fbm(p.getX(i) * 1.3, p.getZ(i) * 1.3, 2) - 0.45) * 0.08);
      tg.computeVertexNormals(); sb.add(tg, '#2f66c8', [TP.x, 0, TP.z], [0, 0.12, 0]);
      // food in the middle: jūbako boxes, cans, a bottle, paper plates, shoes left at the edge
      sb.add(boxB(0.32, 0.12, 0.32), '#1a1414', [TP.x - 0.2, 0.03, TP.z]); sb.add(boxB(0.3, 0.02, 0.3), '#b8241a', [TP.x - 0.2, 0.15, TP.z]); sb.add(boxB(0.3, 0.1, 0.3), '#1a1414', [TP.x + 0.25, 0.03, TP.z + 0.2]);
      for (let i = 0; i < 7; i++) sb.add(cylB(0.033, 0.033, 0.12, 8), R.pick(['#c8c8c8', '#d8b030', '#2a5a9a', '#c82a2a']), [TP.x + R.range(-0.8, 0.8), 0.03, TP.z + R.range(-0.6, 0.6)]);
      sb.add(cylB(0.05, 0.045, 0.3, 8), '#2a5a3a', [TP.x + 0.5, 0.03, TP.z - 0.3]);
      for (let i = 0; i < 5; i++) sb.add(cylB(0.1, 0.08, 0.015, 12), '#f4f2ec', [TP.x + R.range(-0.9, 0.9), 0.03, TP.z + R.range(-0.7, 0.7)]);
      for (let i = 0; i < 6; i++) sb.add(boxB(0.1, 0.07, 0.26), R.pick(['#e8e8e4', '#1a1a1a', '#6a4a3a']), [TP.x + 2.45 + (i % 2) * 0.14, 0, TP.z - 1.2 + i * 0.35]);
    }
    // the dango stall: cart with a little roof, red bench under a parasol
    {
      const Y = YATAI;
      sb.add(boxB(1.0, 0.9, 1.8), '#7a5a3a', [Y.x, 0, Y.z]); sb.add(boxB(1.1, 0.06, 1.9), '#a8865a', [Y.x, 0.9, Y.z]);
      for (const dx of [-0.45, 0.45]) for (const dz of [-0.85, 0.85]) sb.add(boxB(0.07, 2.2, 0.07), '#5a4028', [Y.x + dx, 0, Y.z + dz]);
      roofIntoSimple(sb, Y.x, 2.2, Y.z, 1.5, 2.3);
      for (const dz of [-0.85, 0.85]) sb.add(cylB(0.14, 0.14, 0.08, 10), '#3a2a20', [Y.x + 0.8, 0.35, Y.z + dz * 0.6]);
      // skewers of dango on the counter: pink, white, green
      for (let i = 0; i < 9; i++) { const zz = Y.z - 0.6 + i * 0.15; sb.add(cylB(0.005, 0.005, 0.22, 3), '#d8c8a0', [Y.x + 0.3, 0.94, zz], [0, 0, -1.4]); ['#f2a8b8', '#f4f2ea', '#8ab868'].forEach((c, j) => sb.add(new THREE.SphereGeometry(0.03, 8, 6), c, [Y.x + 0.28 - j * 0.065, 0.97, zz])); }
      const ng = new THREE.PlaneGeometry(1.8, 0.4); remap(ng, atlas.cell(4)); ab.add(ng, '#fff', [Y.x + 0.52, 1.98, Y.z], [0, Math.PI / 2, 0]);
      sb.add(boxB(0.42, 0.42, 1.8), '#7a5a3a', [Y.x + 1.3, 0, Y.z + 2.4]); sb.add(boxB(0.5, 0.03, 1.9), '#c82a22', [Y.x + 1.3, 0.42, Y.z + 2.4]);
      const pm = new THREE.Mesh(parasolGeo({ r: 1.5, h: 2.5, color: '#c8241a' }), stdMat({ side: THREE.DoubleSide, roughness: 0.7 })); pm.position.set(Y.x + 1.6, 0, Y.z + 3.6); pm.rotation.z = 0.08; pm.castShadow = true; root.add(pm);
    }
    // benches on the right bank
    const BENCH = new THREE.Vector3(HW + 6.4, 0, -140);
    for (const z of [BENCH.z, -176]) { sb.add(boxB(0.44, 0.05, 1.8), '#7a5a3c', [BENCH.x, 0.42, z]); sb.add(boxB(0.05, 0.4, 1.8), '#7a5a3c', [BENCH.x + 0.22, 0.48, z], [0, 0, -0.15]); for (const e of [-0.75, 0.75]) sb.add(boxB(0.4, 0.42, 0.07), '#2e2a26', [BENCH.x, 0, z + e]); }

    { const m = new THREE.Mesh(sb.build(), stdMat({ roughness: 0.8, detail: 0.4, detailScale: 3 })); m.castShadow = m.receiveShadow = true; root.add(m); }
    { const m = new THREE.Mesh(ab.build(), stdMat({ map: atlas.tex, roughness: 0.8, side: THREE.DoubleSide })); m.receiveShadow = true; root.add(m); }

    // ---------- people ----------
    const P = (o) => personParts(rng(R() * 1e6 | 0), o);
    const crowd = new Crowd([
      P({ outfit: 'casual', pose: 'sit' }), P({ outfit: 'office', pose: 'sit' }), P({ outfit: 'hoodie', pose: 'sit' }), P({ outfit: 'coat', pose: 'sit' }), P({ outfit: 'casual', pose: 'sit', h: 1.15 }), // 0-4 picnic
      P({ outfit: 'kimono', arms: ['photo', 'photo'], split: 'right' }), P({ outfit: 'kimono' }), // 5, 6 kimono friends
      P({ outfit: 'cook', acc: { hat: 'headband' } }), P({ outfit: 'kimono', pose: 'sit' }), P({ outfit: 'casual', pose: 'sit' }), // 7 stall keeper, 8, 9 at the bench
      P({ outfit: 'coat' }), P({ outfit: 'elder' }), P({ outfit: 'casual', acc: { hat: 'cap' } }), // 10-12 on the stone bridge
      P({ outfit: 'elder', pose: 'sit' }), P({ outfit: 'elder', pose: 'sit' }), // 13, 14 old couple on a bench
    ], stdMat({ roughness: 0.85 }));
    [[0, 'drink'], [1, 'talk'], [2, 'drink'], [3, 'talk'], [4, 'look'], [1, 'drink']].forEach(([vi, beh], i) => {
      const a = (i / 6) * TAU + 0.3, x = TP.x + Math.cos(a) * 1.55, z = TP.z + Math.sin(a) * 1.15;
      crowd.add(vi, { x, y: -0.36, z, ry: Math.atan2(TP.x - x, TP.z - z) + R.range(-0.2, 0.2) }, beh);
    });
    const KP = new THREE.Vector3(HW + 1.5, 0, -160.5), KF = new THREE.Vector3(HW + 1.2, 0, -164.2);
    crowd.add(5, { x: KP.x, z: KP.z, ry: Math.atan2(KF.x - KP.x, KF.z - KP.z) }, 'wait');
    crowd.add(6, { x: KF.x, z: KF.z, ry: Math.atan2(KP.x - KF.x, KP.z - KF.z) + 0.3 }, 'idle');
    crowd.add(7, { x: YATAI.x - 0.85, z: YATAI.z + 0.2, ry: Math.PI / 2 }, 'idle');
    crowd.add(8, { x: YATAI.x + 1.3, y: 0.0, z: YATAI.z + 2.0, ry: Math.PI / 2 }, 'drink');
    crowd.add(9, { x: YATAI.x + 1.3, y: 0.0, z: YATAI.z + 2.85, ry: Math.PI / 2 }, 'talk', { side: -1 });
    for (const [vi, x] of [[10, -1.6], [11, -0.7], [12, 1.4]]) crowd.add(vi, { x, y: 0.15 + 0.6 * (1 - (x / (HW + 1.6)) ** 2), z: ZB[0] + 1.05, ry: R.range(-0.3, 0.3) }, 'look');
    crowd.add(13, { x: BENCH.x - 0.02, z: BENCH.z - 0.4, ry: -Math.PI / 2 }, 'look');
    crowd.add(14, { x: BENCH.x - 0.02, z: BENCH.z + 0.45, ry: -Math.PI / 2 }, 'talk', { side: 1 });
    root.add(crowd.finish());

    // strollers on both banks (walking poses)
    const WST = [
      { outfit: 'kimono' }, { outfit: 'kimono' }, { outfit: 'casual', arms: ['down', 'phone'] }, { outfit: 'coat' }, { outfit: 'trench', arms: ['pocket', 'down'] },
      { outfit: 'office' }, { outfit: 'elder' }, { outfit: 'casual', h: 1.12 },
    ];
    const seedP = R() * 1e5 | 0;
    const wGeos = WST.map((st, i) => { const o = outfit(rng(seedP + i), st.outfit); return [-1, 0, 1].map((sd) => personGeo(rng(seedP + i), { ...st, outfit: o, pose: sd })); });
    const wMat = stdMat({ roughness: 0.85 }), NW = 40;
    const wMeshes = wGeos.map((ps) => ps.map((g) => { const m = new THREE.InstancedMesh(g, wMat, NW); m.count = 0; m.frustumCulled = false; m.castShadow = true; root.add(m); return m; }));
    const walkers = [];
    for (let i = 0; i < 54; i++) {
      const k = R() < 0.5 ? -1 : 1, dir = R() < 0.5 ? -1 : 1;
      walkers.push({ x: k * (HW + 4.8 + R.range(-0.3, 0.3)) + (dir > 0 ? 0.35 : -0.35) * k, z0: R.range(Z1, Z0), v: R.range(0.7, 1.05) * dir, b: R.int(0, WST.length - 1), ph: R() * 10 });
    }
    // ducks on the canal
    const duckG = (() => { const b = new Builder(); b.add(new THREE.SphereGeometry(0.16, 10, 7), '#6a5a48', [0, 0.05, 0], [0, 0, 0], [0.75, 0.55, 1.2]); b.add(new THREE.SphereGeometry(0.075, 8, 6), '#1e5a3a', [0, 0.18, 0.15]); b.add(boxB(0.05, 0.025, 0.08), '#d8a030', [0, 0.16, 0.24]); return b.build(); })();
    const ducks = [{ z: -30, x: 1.2, sp: -0.12 }, { z: -31.5, x: 0.6, sp: -0.12 }, { z: -150, x: -1.5, sp: 0.08 }];
    const duckMesh = new THREE.InstancedMesh(duckG, stdMat({ roughness: 0.6 }), ducks.length); duckMesh.frustumCulled = false; root.add(duckMesh);
    // a train crossing the viaduct now and then
    const train = new THREE.Group(); root.add(train);
    {
      const b = new Builder();
      for (let c = 0; c < 6; c++) {
        const x0 = c * 20.5; b.add(boxB(20, 2.9, 2.9), '#dcdcd6', [x0, 9.55, 0]); b.add(boxB(20.02, 0.75, 2.92), '#2a3038', [x0, 10.9, 0]); b.add(boxB(20.03, 0.18, 2.93), '#2e8a52', [x0, 10.4, 0]);
        b.add(boxB(20, 0.25, 2.6), '#8a8a88', [x0, 12.45, 0]); b.add(boxB(1.2, 0.5, 0.6), '#3a3a3a', [x0 + 4, 12.7, 0]);
      }
      const m = new THREE.Mesh(b.build(), stdMat({ roughness: 0.35, metalness: 0.2 })); m.castShadow = false; train.add(m);
      train.position.set(0, 0, VIA); train.visible = false;
    }
    const PASS = [[28, 1], [138, -1], [256, 1]], TV = 24;

    // ---------- air ----------
    const petals = particleField({ count: 1300, box: [26, 13, 26], kind: 'leaf', map: petalTex(), atlas: 4, size: 0.05, fall: 0.32, drift: 0.6, spin: 1.6, blending: THREE.NormalBlending, intensity: 1.25, seed: R() * 1e4 | 0 });
    const motes = particleField({ count: 300, box: [20, 8, 20], kind: 'motes', color: '#fff0d8', size: 0.025, intensity: 1.6, drift: 0.4, fall: 0.01, seed: R() * 1e4 | 0 });
    root.add(petals, motes);

    // ---------- camera ----------
    const sPic = sAt(-7.2, TP.z), sYat = sAt(-7.2, YATAI.z), sB0 = sAt(-5.2, BZ + 0.6), sBm = sAt(0, BZ), sKim = sAt(7.2, KP.z);
    const keys = [[0, 0], [30, 20], [52, sPic - 10], [70, sPic - 4], [96, sPic], [128, sPic + 26], [152, sYat - 3], [168, sYat + 4], [194, sB0], [204, sBm - 0.5], [232, sBm + 0.4], [250, sBm + 9], [276, sKim + 2], [300, Math.min(L - 1, sKim + 20)]];
    const looks = [
      { t0: 0, t1: 26, at: [0.5, 1.5, -40], w: 0.35, ease: 8 },
      { t0: 50, t1: 104, at: [TP.x, 0.7, TP.z], w: 0.8, ease: 10 },
      { t0: 106, t1: 126, at: [0, 1.0, ZB[0]], w: 0.4, ease: 8 },
      { t0: 128, t1: 156, at: [YATAI.x + 0.8, 1.1, YATAI.z + 1.5], w: 0.5, ease: 8 },
      { t0: 200, t1: 220, at: [0, WY + 1.2, -175], w: 0.92, ease: 10 },
      { t0: 218, t1: 240, at: [0.5, 6.5, BZ - 14], w: 0.8, ease: 8 },
      { t0: 258, t1: 284, at: [KF.x, 1.3, KF.z], w: 0.55, ease: 8 },
      { t0: 286, t1: 305, at: [0, 3, VIA], w: 0.5, ease: 10 },
    ];
    const rig = new Rig(path, keys, looks, { height: 1.62, ahead: 8, pitch: 0.0, wander: 0.8 });

    const o = new THREE.Object3D(), span = Z0 - Z1;
    return {
      root, fx: [petals, motes],
      update(t, dt, cam) {
        const s = rig.apply(cam, t);
        crowd.update(t, cam, 70);
        rt.offset.y = -t * 0.004; // petals drift slowly downstream
        // strollers
        const cnt = wMeshes.map((ps) => ps.map(() => 0)), cz = cam.position.z;
        for (const w of walkers) {
          const z = Z1 + ((((w.z0 + w.v * t - Z1) % span) + span) % span);
          if (Math.abs(z - cz) > 60) continue;
          const ph = Math.abs(w.v) * t * 1.8 + w.ph, pose = [0, 1, 2, 1][Math.floor(ph * 2) % 4], bob = Math.abs(Math.sin(ph * Math.PI)) * 0.02;
          o.position.set(w.x + Math.sin(t * 0.15 + w.ph) * 0.12, bob, z); o.rotation.set(0, w.v > 0 ? 0 : Math.PI, 0); o.scale.setScalar(1); o.updateMatrix();
          const m = wMeshes[w.b][pose]; if (cnt[w.b][pose] < NW) m.setMatrixAt(cnt[w.b][pose]++, o.matrix);
        }
        wMeshes.forEach((ps, i) => ps.forEach((m, j) => { m.count = cnt[i][j]; m.instanceMatrix.needsUpdate = true; }));
        ducks.forEach((d, i) => { const z = d.z + Math.sin(t * 0.05 + i) * 6 + d.sp * t * 0.2, x = d.x + Math.sin(t * 0.13 + i * 2) * 0.6; o.position.set(x, WY, z); o.rotation.set(0, d.sp < 0 ? Math.PI + Math.cos(t * 0.13 + i * 2) * 0.3 : Math.cos(t * 0.13 + i * 2) * 0.3, 0); o.updateMatrix(); duckMesh.setMatrixAt(i, o.matrix); });
        duckMesh.instanceMatrix.needsUpdate = true;
        let tr = 0; train.visible = false;
        for (const [t0, d] of PASS) { const u = (t - t0) / TV; if (u > 0 && u < 1) { train.visible = true; train.position.x = d > 0 ? lerp(-240, 120, u) : lerp(120, -240, u); tr = Math.sin(u * Math.PI); } }
        return {
          speed: rig.speed, wood: s > sB0 - 0.3 && s < sAt(5.2, BZ - 0.6),
          near: { water: 0.6, picnic: clamp(1 - cam.position.distanceTo(TP) / 25, 0, 1), stall: clamp(1 - cam.position.distanceTo(YATAI) / 14, 0, 1), train: tr * clamp(1 - Math.abs(cz - VIA) / 260, 0.15, 1) },
        };
      },
      env(t) {
        const k = smooth(0, 300, t);
        const sd = sunDir.clone(); sd.y += k * 0.08; sd.normalize();
        return {
          sky: { top: '#4f86d0', hor: '#e6e2ea', bot: '#d4ccd0', sunDir: sd, sunCol: '#fff0dc', sunGlow: 1.4, halo: 0.8, cloud: 0.32, cloudCol: '#c8ccd8', cloudLit: '#fff4ec', cloudH: 1.0, cum: 0.55, cumH: 0.12, cumCol: '#b8bccc', cumLit: '#fffaf2', cumSeed: 7.1, haze: 0.7 },
          fog: { color: '#dcd8de', density: 0.0055 },
          hemi: { sky: '#c8d4ee', ground: '#b8a49a', i: 1.9 },
          sun: { dir: sd, color: '#fff0dc', i: 3.0 + k * 0.4, range: 30 },
          exposure: 1.02, bloom: 0.38, thresh: 1.05, rays: 0.35, sat: 1.06, contrast: 1.03, tint: [1.02, 0.99, 1.0], lift: [0.012, 0.01, 0.014], vign: 0.38,
          shTint: [0.98, 0.98, 1.03], hiTint: [1.04, 1.0, 0.97],
          refl: { y: WY }, wind: 0.5,
        };
      },
    };
  },
};

// a simple gabled roof for the stall
function roofIntoSimple(b, x, y, z, w, d) {
  for (const e of [-1, 1]) b.add(boxB(w * 0.56, 0.05, d), '#4a3e34', [x + e * w * 0.24, y + 0.18, z], [0, 0, -e * 0.42]);
  b.add(boxB(0.1, 0.1, d + 0.05), '#2a2420', [x, y + 0.36, z]);
}
