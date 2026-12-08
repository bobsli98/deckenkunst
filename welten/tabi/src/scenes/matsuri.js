// 灯川夏祭り – a summer festival by the river. Dusk at a small shrine, a lane of food stalls under strings of
// paper lanterns, bon-odori around the drum tower, then down the stepped embankment to the water for the
// fireworks: they bloom over the far bank, mirror in the river, and end with a curtain of sparks from the bridge.
import * as THREE from 'three';
import { Path, Builder, boxB, cylB, clamp, smooth, lerp, rng, TAU, mergeGeometries, heightMesh, fbm } from '../util.js';
import { stdMat, glowMat, makeGlowMap } from '../mats.js';
import { Rig } from '../camera.js';
import { toriiGeo, shrineGeo, stoneLanternGeo, broadleafGeos, instanced, roofInto } from '../props.js';
import { ridges, foliage } from '../scenery.js';
import { clumpTex, chochinTex, signTex, smokeTex, canvas, toTex, htext, vtext, MINCHO } from '../textures.js';
import { personParts, personGeo, outfit, Crowd } from '../people.js';

// a texture atlas: draw cells from canvases, remap geometry uvs into them
class Atlas {
  constructor(cols, rows, cw, ch) { this.cols = cols; this.rows = rows; [this.c, this.x] = canvas(cols * cw, rows * ch); this.cw = cw; this.ch = ch; this.n = 0; }
  add(tex) { const i = this.n++ % (this.cols * this.rows), cx = i % this.cols, cy = Math.floor(i / this.cols); this.x.drawImage(tex.image, cx * this.cw, cy * this.ch, this.cw, this.ch); tex.dispose(); return { u0: cx / this.cols, v0: 1 - (cy + 1) / this.rows, du: 1 / this.cols, dv: 1 / this.rows }; }
  tex() { return toTex(this.c, { aniso: 8 }); }
}
function remap(g, cell) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, cell.u0 + uv.getX(i) * cell.du, cell.v0 + uv.getY(i) * cell.dv); return g; }
function place(g, pos, ry = 0) { g.rotateY(ry); g.translate(pos[0], pos[1], pos[2]); return g; }

// traditional festival masks (fox, okame, hyottoko, oni, tengu) painted on a board
function maskTex(seed) {
  const R = rng(seed), [c, x] = canvas(512, 512);
  x.fillStyle = '#2a2420'; x.fillRect(0, 0, 512, 512);
  const cell = 128;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const cx = i * cell + 64, cy = j * cell + 66, k = R.int(0, 4);
    x.save(); x.translate(cx, cy);
    const face = (col, rx = 40, ry = 50) => { x.fillStyle = col; x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2; x.stroke(); };
    const eyes = (col, w = 9, h = 4, dy = -8, sl = 0) => { x.fillStyle = col; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 15, dy, w, h, s * sl, 0, 7); x.fill(); } };
    if (k === 0) { // fox
      x.fillStyle = '#f4f2ec'; x.beginPath(); x.moveTo(-36, -20); x.lineTo(-30, -58); x.lineTo(-10, -34); x.lineTo(10, -34); x.lineTo(30, -58); x.lineTo(36, -20); x.quadraticCurveTo(30, 30, 0, 56); x.quadraticCurveTo(-30, 30, -36, -20); x.fill();
      x.strokeStyle = '#c8141c'; x.lineWidth = 4; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 6, -10); x.quadraticCurveTo(s * 20, -22, s * 32, -12); x.stroke(); }
      eyes('#1a1410', 8, 2.5, -9, 0.35); x.fillStyle = '#c8141c'; x.fillRect(-3, -40, 6, 14); x.beginPath(); x.arc(0, 48, 5, 0, 7); x.fill();
      x.fillStyle = '#e0a030'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 30, -54); x.lineTo(s * 24, -36); x.lineTo(s * 14, -36); x.fill(); }
    } else if (k === 1) { // okame
      face('#f8f4ee', 44, 48); x.fillStyle = '#1a1410'; x.beginPath(); x.ellipse(0, -44, 34, 12, 0, 3.3, 6.1); x.fill();
      for (const s of [-1, 1]) { x.fillStyle = '#1a1410'; x.fillRect(s * 22 - 6, -30, 12, 3); x.fillStyle = 'rgba(230,90,100,0.55)'; x.beginPath(); x.arc(s * 24, 14, 11, 0, 7); x.fill(); }
      eyes('#1a1410', 7, 2, -10); x.fillStyle = '#c8141c'; x.beginPath(); x.ellipse(0, 26, 6, 4, 0, 0, 7); x.fill();
    } else if (k === 2) { // hyottoko
      face('#f0d8a8', 38, 48); x.fillStyle = '#1a1410'; x.beginPath(); x.arc(-15, -10, 7, 0, 7); x.fill(); x.beginPath(); x.arc(15, -10, 4, 0, 7); x.fill();
      x.fillStyle = '#d87050'; x.beginPath(); x.ellipse(10, 26, 10, 9, 0, 0, 7); x.fill(); x.fillStyle = '#5a1a10'; x.beginPath(); x.arc(12, 26, 4, 0, 7); x.fill();
      x.fillStyle = '#2a4aa0'; x.fillRect(-40, -38, 80, 10); x.fillStyle = '#f4f2ec'; for (let d = -34; d < 40; d += 12) { x.beginPath(); x.arc(d, -33, 2.5, 0, 7); x.fill(); }
    } else if (k === 3) { // oni
      face(R() < 0.5 ? '#c8281e' : '#2a5ab0', 42, 48);
      x.fillStyle = '#f2ead0'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 18, -40); x.lineTo(s * 30, -66); x.lineTo(s * 32, -38); x.fill(); }
      x.fillStyle = '#f8e040'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 16, -10, 10, 7, s * 0.4, 0, 7); x.fill(); } eyes('#1a1410', 4, 4, -10);
      x.fillStyle = '#1a1410'; x.fillRect(-20, 20, 40, 12); x.fillStyle = '#f4f2ec'; x.beginPath(); x.moveTo(-16, 20); x.lineTo(-12, 32); x.lineTo(-8, 20); x.moveTo(8, 20); x.lineTo(12, 32); x.lineTo(16, 20); x.fill();
    } else { // tengu
      face('#b8201a', 38, 48); x.fillStyle = '#f2ece2'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 17, -22, 14, 5, s * -0.3, 0, 7); x.fill(); }
      eyes('#f8e040', 8, 5, -8); x.fillStyle = '#8a1410'; x.beginPath(); x.ellipse(0, 8, 9, 26, 0, 0, 7); x.fill();
      x.fillStyle = '#e8e2d8'; x.beginPath(); x.moveTo(-26, 28); x.quadraticCurveTo(0, 70, 26, 28); x.fill();
    }
    x.restore();
    x.strokeStyle = '#8a7a5a'; x.lineWidth = 1; x.beginPath(); x.moveTo(cx, j * cell + 2); x.lineTo(cx, j * cell + 14); x.stroke();
  }
  return toTex(c, { aniso: 8 });
}
// the shaved-ice banner: a big red 氷 over blue waves and plovers
function koriTex() {
  const [c, x] = canvas(128, 192);
  x.fillStyle = '#f6f4ee'; x.fillRect(0, 0, 128, 192);
  x.fillStyle = '#1e56b0'; x.fillRect(0, 140, 128, 52);
  x.strokeStyle = '#f6f4ee'; x.lineWidth = 3; for (let i = -1; i < 6; i++) { x.beginPath(); x.arc(i * 26 + 13, 152, 13, Math.PI, 0); x.stroke(); }
  x.fillStyle = '#d0141c'; htext(x, '氷', 64, 78, 110, 92, MINCHO, '900');
  x.strokeStyle = '#d0141c'; x.lineWidth = 2.5; for (const [px, py] of [[22, 128], [96, 122], [60, 134]]) { x.beginPath(); x.moveTo(px - 7, py - 3); x.quadraticCurveTo(px - 2, py + 3, px, py); x.quadraticCurveTo(px + 2, py + 3, px + 7, py - 3); x.stroke(); }
  return toTex(c);
}

const G = 3.2;                                   // festival ground; the river is at y = 0
const HW = 2.8, SD = 2.4;                        // half width of the stall lane, depth of a stall
const LANE0 = 1.0, LANE1 = -81;
const SQ = new THREE.Vector3(0, G, -106), RING = 6.2;
const ZT = -128, NST = 8, STD = 1.7, STH = (G - 0.6) / NST;   // embankment steps: top, risers, tread depth and height
const ZF = ZT - (NST - 1) * STD;                 // foot of the steps; a walkway at 0.6 runs on to the water's edge
const ZE = -145.4, ZFAR = -300;                  // water's edge on both banks
const BX = 55, DECK = 8.2;                       // the road bridge downstream
const UP = new THREE.Vector3(0, 1, 0);

const TYPES = [
  { k: 'tako', name: 'たこ焼', bg: '#f2d020', fg: '#c8141c' }, { k: 'soba', name: 'やきそば', bg: '#f4f0e6', fg: '#c8141c' },
  { k: 'kori', name: 'かき氷', bg: '#2a6ad0', fg: '#ffffff' }, { k: 'kingyo', name: '金魚すくい', bg: '#f4f0e6', fg: '#d82020' },
  { k: 'ringo', name: 'りんご飴', bg: '#d8141c', fg: '#ffffff' }, { k: 'wata', name: 'わたあめ', bg: '#f8c8d8', fg: '#c8145a' },
  { k: 'shateki', name: '射的', bg: '#1a1a1a', fg: '#f2d020' }, { k: 'omen', name: 'お面', bg: '#f4f0e6', fg: '#1a1a1a' },
  { k: 'yoyo', name: 'ヨーヨー釣り', bg: '#30a8d8', fg: '#ffffff' }, { k: 'banana', name: 'チョコバナナ', bg: '#5a3420', fg: '#f8e0a0' },
  { k: 'corn', name: '焼きとうもろこし', bg: '#f2d020', fg: '#1a1a1a' }, { k: 'ika', name: 'いか焼', bg: '#f4f0e6', fg: '#1a3a8a' },
  { k: 'ramune', name: 'ラムネ', bg: '#3ab8e0', fg: '#ffffff' }, { k: 'castella', name: 'ベビーカステラ', bg: '#f8e8c0', fg: '#a8401a' },
  { k: 'kuji', name: 'くじ引き', bg: '#e83a8a', fg: '#ffffff' }, { k: 'kara', name: 'からあげ', bg: '#f08a20', fg: '#ffffff' },
];
const CANOPY = [
  { cols: ['#d8201e', '#f2eee6'], w: 4 }, { cols: ['#d8201e', '#f2eee6'], w: 4 }, { cols: ['#d8201e', '#f2eee6'], w: 3 }, { cols: ['#1e4ea8', '#f2eee6'], w: 2 },
  { cols: ['#c81e1a'], w: 1.5 }, { cols: ['#2a5ab8'], w: 1.2 }, { cols: ['#e8b818'], w: 1 }, { cols: ['#f0ece4'], w: 1.5 }, { cols: ['#2a8a4a'], w: 0.6 },
];
const FWC = { red: [1, 0.16, 0.1], gold: [1, 0.6, 0.2], green: [0.3, 1, 0.32], blue: [0.28, 0.42, 1], purple: [0.72, 0.32, 1], silver: [0.85, 0.9, 1], pink: [1, 0.42, 0.68], orange: [1, 0.4, 0.08], cyan: [0.3, 0.9, 1] };
const FWK = Object.keys(FWC);

export default {
  id: 'matsuri', audio: 'matsuri',
  title: { jp: '灯川夏祭り', de: 'Sommerfest am Fluss', sub: 'Ein Abend im August', hanko: '祭' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const sb = new Builder(), bulbB = new Builder(), lampB = new Builder(), wireB = new Builder(), riverB = new Builder();
    const lights = [];
    const lanA = new Atlas(8, 4, 256, 256), signA = new Atlas(4, 16, 512, 128);
    const lanG = [], signG = [], koriG = [], maskG = [], poolG = [];
    const people = [], vendors = [], kids = [], fishSpots = [];
    const SPH = new THREE.SphereGeometry(1, 7, 5);
    const noR = (o) => { o.userData.noRefl = true; return o; };
    const seg = (p, q, B = wireB, r = 0.008, col = '#141210') => { const len = p.distanceTo(q); if (len < 1e-3) return; const g = new THREE.CylinderGeometry(r, r, len, 3); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, q.clone().sub(p).normalize())); g.translate(p.x, p.y, p.z); B.add(g, col); };

    // ---------- the camera path (flat), needed early to keep things off it ----------
    const C = [[0, 17], [0, 9], [0.15, 1], [-0.25, -18], [0.25, -38], [-0.2, -58], [0.1, -73], [0.9, -80.5], [4.2, -88.2], [9.4, -95.6], [11.4, -105], [10.2, -114.2], [5.6, -121.2], [1.4, -126], [0.6, -129.6], [0.5, -136], [0.6, -141.2], [0.9, -143.3]];
    const flat = new Path(C.map(([x, z]) => [x, 0, z]));
    const camFloor = (z) => (z > ZT + 0.85 ? G : clamp(G - STH * ((ZT - z) / STD + 0.5), 0.6, G));
    const P3 = []; for (let s = 0; s <= flat.length; s += 0.5) { const p = flat.at(s); P3.push([p.x, camFloor(p.z), p.z]); }
    const path = new Path(P3), L = path.length;
    const camPts = []; for (let s = 0; s <= flat.length; s += 0.5) camPts.push(flat.at(s));
    const camD = (x, z) => { let d = 1e9; for (const p of camPts) d = Math.min(d, (p.x - x) ** 2 + (p.z - z) ** 2); return Math.sqrt(d); };
    const sAt = (x, z) => path.nearest(x, z, 0.25).s;
    // walkers stroll down the lane on the left, round the west side of the square, and back up on the other side
    const WL = new Path([[0, 0, 32], ...[14, -4, -22, -40, -58].map((z) => [0, 0, z]), [0, 0, -75], [-3.6, 0, -85.5], [-9.6, 0, -94], [-13.4, 0, -103], [-13.6, 0, -110]]);
    const wlPts = []; for (let s = 0; s <= WL.length; s += 0.5) wlPts.push(WL.at(s));
    const walkD = (x, z) => { let d = 1e9; for (const p of wlPts) d = Math.min(d, (p.x - x) ** 2 + (p.z - z) ** 2); return Math.sqrt(d); };

    // ---------- lanterns ----------
    const LAN = [['祭', '#f4ecd8', '#c8141c'], ['祭', '#c8241a', '#f4ecd8'], ['奉納', '#f4ecd8', '#1a1410'], ['灯川', '#f4ecd8', '#c8141c'], ['夏祭', '#c8241a', '#1a0d08'], ['御神燈', '#f4ecd8', '#1a1410'], ['祭禮', '#e8b030', '#1a0d08'], ['氏子中', '#f4ecd8', '#1a1410']]
      .map(([t, bg, fg]) => ({ cell: lanA.add(chochinTex(t, { bg, fg })), warm: bg !== '#c8241a' }));
    const NAMES = ['山田', '佐藤', '中村', '小林', '加藤', '吉田', '松本', '井上', '木村', '清水', '森', '池田', '橋本', '石川', '前田', '藤田'];
    const KEN = NAMES.map((n) => ({ cell: lanA.add(chochinTex(n, { bg: '#f4ecd8', fg: '#1a1410' })), warm: true }));
    const lanPts = []; for (let i = 0; i <= 8; i++) { const v = i / 8; lanPts.push(new THREE.Vector2(0.2 * Math.pow(Math.sin(v * Math.PI), 0.55) + 0.03, (v - 0.5) * 0.62)); }
    const lanBase = new THREE.LatheGeometry(lanPts, 10); lanBase.rotateY(-Math.PI / 2);
    const addLan = (x, y, z, ry, st, s = 1, gi = 0.55) => {
      const g = lanBase.clone(); if (s !== 1) g.scale(s, s, s); remap(g, st.cell); g.rotateY(ry); g.translate(x, y, z); lanG.push(g);
      if (gi > 0) lights.push({ x, z, r: 1.8 * s, color: st.warm ? [1, 0.76, 0.48] : [1, 0.32, 0.14], i: gi });
    };
    // a string of lanterns between two points
    const rope = (a, b, sag, spacing, pick, s = 1, gi = 0.55) => {
      let prev = a; for (let i = 1; i <= 12; i++) { const u = i / 12, p = a.clone().lerp(b, u); p.y -= sag * 4 * u * (1 - u); seg(prev, p); prev = p; }
      const n = Math.max(1, Math.round(a.distanceTo(b) / spacing)), ry = Math.atan2(-(b.z - a.z), b.x - a.x);
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, p = a.clone().lerp(b, u); p.y -= sag * 4 * u * (1 - u); addLan(p.x, p.y - 0.36 * s, p.z, ry, pick(i), s, gi); }
    };

    // ---------- ground ----------
    const inLane = (x, z) => Math.abs(x) < HW + SD + 0.4 && z < LANE0 + 1 && z > LANE1 - 2;
    const groundG = heightMesh(-70, ZT, 70, 44, 1.0, () => G, (x, z, y, c) => {
      const n = fbm(x * 0.15, z * 0.15, 3);
      const dSq = Math.hypot(x - SQ.x, z - SQ.z);
      if (z < ZT + 3.6) c.set('#7c7a72').multiplyScalar(0.85 + n * 0.25);
      else if (Math.abs(x) < HW + 0.1 && z < LANE0 + 1 && z > LANE1 - 3) c.set('#6e6250').multiplyScalar(0.85 + n * 0.3);
      else if (inLane(x, z)) c.set('#5a5042').multiplyScalar(0.85 + n * 0.3);
      else if (z > LANE0 && Math.abs(x) < 6.5 && z < 40) c.set('#7a766c').multiplyScalar(0.85 + n * 0.3);
      else if (dSq < 21) c.set('#6a5e4c').multiplyScalar(0.82 + n * 0.3).lerp(new THREE.Color('#33402a'), smooth(17, 21, dSq) * 0.8);
      else c.set('#2c3624').multiplyScalar(0.8 + n * 0.45);
    });
    const ground = new THREE.Mesh(groundG, stdMat({ detail: 0.55, detailScale: 1.6, roughness: 0.95, glow: 1 })); ground.receiveShadow = true; root.add(noR(ground));
    { const g = new THREE.PlaneGeometry(1400, 700).rotateX(-Math.PI / 2); g.translate(0, G - 0.03, ZT + 350); root.add(noR(new THREE.Mesh(g, stdMat({ vertexColors: false, color: '#1c2218', roughness: 1 })))); }

    // ---------- the shrine precinct: stone torii, nobori banners, racks of donated lanterns ----------
    {
      const tm = new THREE.Mesh(toriiGeo({ h: 4.8, span: 4.4, r: 0.26, black: '#6e6a62', shu: '#8a867c' }), stdMat({ detail: 0.6, detailScale: 3, glow: 1 })); tm.position.set(0, G, 2.6); root.add(noR(tm));
      const pl = signTex('灯川神社', { w: 128, h: 320, bg: '#2a2622', fg: '#e8dcc0', border: '#8a7a5a', font: MINCHO });
      for (const sd of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.2), stdMat({ map: pl, vertexColors: false, glow: 1 })); m.position.set(0, G + 4.0, 2.6 + sd * 0.17); m.rotation.y = sd > 0 ? 0 : Math.PI; root.add(noR(m)); }
      const sh = new THREE.Mesh(shrineGeo(R, { w: 7, d: 5.5, h: 3.4 }), stdMat({ detail: 0.4, detailScale: 2, glow: 1 })); sh.position.set(0, G, 38); sh.rotation.y = Math.PI; root.add(noR(sh));
      for (const sd of [-1, 1]) addLan(sd * 1.7, G + 3.6, 34.6, 0, LAN[0], 1.5, 1.2);
      const sl = stoneLanternGeo(R, { h: 2.2, moss: 0.3 });
      root.add(noR(instanced(sl, stdMat({ detail: 0.6, detailScale: 4, glow: 1 }), [[-3, 21], [3, 21], [-3, 28], [3, 28]].map(([x, z]) => ({ x, y: G, z, ry: R() * 0.3 })), { shadow: false })));
      // nobori: tall vertical banners on bamboo poles, swaying a little
      const nA = new Atlas(4, 1, 128, 768), nG = [];
      const nb = [['奉納 灯川神社 夏祭', '#f4f0e6', '#1a1a1a', '#c8241a'], ['奉納 灯川神社 夏祭', '#c8241a', '#f4f0e6', '#f4f0e6'], ['奉納 御神燈', '#f4f0e6', '#1a1a1a', '#1a3a8a'], ['祈願 家内安全', '#f4f0e6', '#c8141c', '#c8241a']];
      const ncells = nb.map(([t, bg, fg, bd]) => nA.add(signTex(t, { w: 128, h: 768, bg, fg, border: bd, font: MINCHO })));
      [[-4.0, 5.5], [4.0, 5.5], [-4.0, 11.5], [4.0, 11.5]].forEach(([x, z], i) => {
        sb.add(cylB(0.04, 0.05, 5.4, 6), '#b8a070', [x, G, z]); sb.add(cylB(0.015, 0.015, 0.72, 4), '#b8a070', [x - Math.sign(x) * 0.34, G + 5.1, z], [0, 0, Math.PI / 2]);
        const g = new THREE.PlaneGeometry(0.64, 3.8); remap(g, ncells[i]); g.translate(x - Math.sign(x) * 0.36, G + 3.15, z); nG.push(g);
      });
      root.add(noR(new THREE.Mesh(mergeGeometries(nG), stdMat({ map: nA.tex(), vertexColors: false, side: THREE.DoubleSide, wind: 0.12, windH: 3, glow: 1 }))));
      // kentō racks
      for (const sd of [-1, 1]) for (const z0 of [5, 11.5]) {
        const x = sd * 4.7, z1 = z0 + 5.2;
        for (const z of [z0, z1]) sb.add(boxB(0.12, 2.9, 0.12), '#4a3828', [x, G, z]);
        for (const y of [1.3, 1.95, 2.6]) {
          sb.add(boxB(0.06, 0.06, z1 - z0 + 0.1), '#4a3828', [x, G + y + 0.05, (z0 + z1) / 2]);
          for (let i = 0; i < 9; i++) addLan(x, G + y - 0.2, z0 + 0.4 + i * (z1 - z0 - 0.8) / 8, Math.PI / 2, KEN[R.int(0, KEN.length - 1)], 0.5, 0.32);
        }
        roofInto(sb, { x, y: G + 2.9, z: (z0 + z1) / 2, w: z1 - z0 + 0.6, d: 0.7, pitch: 0.4, over: 0.15, thick: 0.06, color: '#3a3c40', rotY: Math.PI / 2 });
      }
      lights.push({ x: 0, z: 34, r: 5, color: [1, 0.8, 0.55], i: 0.8 });
    }

    // ---------- the stall lane ----------
    const stalls = [];
    const stall = (k, zc, w, T) => {
      const X = (u) => k * (HW + u), fr = 2.55, bk = 2.85, top = G + 0.9;
      const pool = T.k === 'kingyo' || T.k === 'yoyo';
      for (const u of [0.08, SD - 0.08]) for (const e of [-1, 1]) sb.add(cylB(0.024, 0.024, u < 1 ? fr : bk, 5), '#9a9ca0', [X(u), G, zc + e * (w / 2 - 0.06)]);
      // canopy: striped or plain, falling towards the front, with a valance that carries the name
      let wsum = CANOPY.reduce((a, c) => a + c.w, 0) * R(), st = CANOPY[0]; for (const c of CANOPY) { wsum -= c.w; if (wsum <= 0) { st = c; break; } }
      const slope = Math.atan2(bk - fr, SD + 0.3), len = Math.hypot(SD + 0.3, bk - fr), n = st.cols.length > 1 ? Math.max(4, Math.round(w / 0.42)) : 1;
      for (let i = 0; i < n; i++) sb.add(boxB(len, 0.03, w / n + 0.004), st.cols[i % st.cols.length], [X((SD - 0.3) / 2), G + (fr + bk) / 2 - 0.015, zc - w / 2 + (i + 0.5) * w / n], [0, 0, k * slope]);
      sb.add(boxB(0.03, 0.44, w + 0.02), st.cols[0], [X(-0.3), G + fr - 0.44, zc]);
      const sg = new THREE.PlaneGeometry(w * 0.94, 0.36); remap(sg, signA.add(signTex(T.name, { w: 512, h: 128, bg: T.bg, fg: T.fg, vertical: false, border: R.chance(0.5) ? T.fg : null })));
      signG.push(place(sg, [X(-0.325), G + fr - 0.22, zc], -k * Math.PI / 2));
      // back and side tarps
      const tarp = R.pick(['#2a5ab8', '#2a5ab8', '#e8e6e0', '#3a7a4a', '#c8c4b8']);
      sb.add(boxB(0.03, bk - 0.05, w), tarp, [X(SD), G, zc]);
      if (R.chance(0.6)) sb.add(boxB(SD, 2.2, 0.03), tarp, [X(SD / 2), G, zc + R.pick([-1, 1]) * (w / 2 - 0.03)]);
      // bulbs under the canopy edge, a tube at the back
      const nb = w > 3 ? 3 : 2;
      for (let i = 0; i < nb; i++) { const z = zc + (i - (nb - 1) / 2) * w / nb; bulbB.add(SPH, '#fff', [X(0.12), G + fr - 0.62, z], [0, 0, 0], [0.05, 0.065, 0.05]); seg(new THREE.Vector3(X(0.12), G + fr - 0.57, z), new THREE.Vector3(X(0.12), G + fr - 0.05, z)); }
      if (R.chance(0.6)) bulbB.add(boxB(0.04, 0.04, w * 0.6), '#fff', [X(SD - 0.25), G + bk - 0.3, zc]);
      lights.push({ x: X(-0.3), z: zc, r: 2.5, color: [1, 0.8, 0.55], i: 1.5 }, { x: X(1.1), z: zc, r: 2.0, color: [1, 0.88, 0.72], i: 1.4 });
      // counter, cloth skirt
      if (!pool) {
        sb.add(boxB(0.55, 0.86, w - 0.16), '#c8c0b0', [X(0.3), G, zc]); sb.add(boxB(0.62, 0.04, w - 0.1), '#ebe7df', [X(0.3), G + 0.86, zc]);
        sb.add(boxB(0.02, 0.8, w - 0.14), R.pick(['#c8201e', '#f2eee6', '#1e4ea8', '#c8201e']), [X(0.01), G + 0.04, zc]);
      }
      const cu = 0.3, cz = (f) => zc + f * (w - 0.5) / 2;
      switch (T.k) {
        case 'tako': sb.add(boxB(0.46, 0.06, w * 0.5), '#262422', [X(cu), top - 0.04, zc]); for (let r = 0; r < 3; r++) for (let c = 0; c < Math.floor(w * 0.5 / 0.075); c++) sb.add(SPH, '#b87228', [X(cu - 0.13 + r * 0.13), top + 0.035, zc - w * 0.25 + 0.04 + c * 0.075], [0, 0, 0], [0.03, 0.026, 0.03]);
          for (let i = 0; i < 5; i++) sb.add(boxB(0.12, 0.035, 0.2), '#f2eee4', [X(0.12), top - 0.04, cz(R.range(-1, 1))]); break;
        case 'soba': sb.add(boxB(0.5, 0.05, w * 0.62), '#1e1e1e', [X(cu), top - 0.04, zc]); sb.add(SPH, '#b07434', [X(cu), top + 0.02, zc], [0, 0, 0], [0.2, 0.05, w * 0.22]);
          for (let i = 0; i < 14; i++) sb.add(boxB(0.03, 0.02, 0.03), R.pick(['#5a9a3a', '#c83a2a', '#e8d8a8']), [X(cu + R.range(-0.15, 0.15)), top + 0.05, zc + R.range(-w * 0.2, w * 0.2)]); break;
        case 'kori': sb.add(cylB(0.09, 0.1, 0.28, 10), '#d8d8d8', [X(0.4), top - 0.04, cz(-0.7)]); sb.add(cylB(0.13, 0.13, 0.08, 10), '#2a6ad0', [X(0.4), top + 0.24, cz(-0.7)]);
          ['#e8203a', '#3ab040', '#2a7ae8', '#f0d020'].forEach((col, i) => sb.add(cylB(0.035, 0.035, 0.24, 8), col, [X(0.15), top - 0.04, cz(0.2 + i * 0.15)]));
          for (let i = 0; i < 6; i++) { const z = cz(-0.3 + i * 0.12); sb.add(cylB(0.042, 0.032, 0.08, 8), '#f4f4f2', [X(0.1), top - 0.04, z]); sb.add(SPH, R.pick(['#ff3a4a', '#4ad04a', '#3a8aff', '#f8f4ee']), [X(0.1), top + 0.06, z], [0, 0, 0], [0.05, 0.045, 0.05]); }
          { const g = new THREE.PlaneGeometry(0.44, 0.66); koriG.push(place(g, [X(-0.33), G + fr - 0.78, zc + (w / 2 - 0.4)], -k * Math.PI / 2)); } break;
        case 'kingyo': case 'yoyo': {
          const pz = w * 0.74, pu = 0.85;
          const pc = T.k === 'kingyo' ? '#2a70c8' : '#e8e8e4';
          sb.add(boxB(1.3, 0.03, pz), T.k === 'kingyo' ? '#5aa0e0' : '#d8e8f0', [X(pu), G, zc]);
          for (const e of [-1, 1]) { sb.add(boxB(1.3, 0.24, 0.05), pc, [X(pu), G, zc + e * (pz / 2 - 0.025)]); sb.add(boxB(0.05, 0.24, pz), pc, [X(pu + e * 0.625), G, zc]); }
          const pg = new THREE.PlaneGeometry(1.2, pz - 0.1).rotateX(-Math.PI / 2); pg.translate(X(pu), G + 0.17, zc); poolG.push(pg);
          if (T.k === 'kingyo') fishSpots.push({ x: X(pu), z: zc, rx: 0.48, rz: pz / 2 - 0.12, n: 22 });
          else for (let i = 0; i < 22; i++) sb.add(SPH, R.pick(['#e83a6a', '#f8d030', '#3ac0e8', '#a84ae8', '#f8f4ee', '#58d058', '#f87a30']), [X(pu + R.range(-0.48, 0.48)), G + 0.21, zc + R.range(-pz / 2 + 0.12, pz / 2 - 0.12)], [0, 0, 0], [0.065, 0.06, 0.065]);
          // stools in front, children crouched over the pool with paper scoops; the keeper sits at the back
          const nk = Math.max(2, Math.floor(pz / 0.62));
          for (let i = 0; i < nk; i++) { const z = zc - pz / 2 + 0.3 + i * (pz - 0.6) / Math.max(1, nk - 1); if (R.chance(0.78)) { sb.add(boxB(0.26, 0.24, 0.26), '#3a6ac8', [X(-0.18), G, z]); kids.push({ x: X(-0.16), y: G - 0.22, z, ry: k * Math.PI / 2 }); } }
          sb.add(boxB(0.3, 0.3, 0.3), '#8a6a4a', [X(1.85), G, zc]); vendors.push({ x: X(1.85), y: G - 0.16, z: zc, ry: -k * Math.PI / 2, beh: 'look', sit: true });
          break;
        }
        case 'ringo': for (let r = 0; r < 3; r++) { sb.add(boxB(0.14, 0.04 + r * 0.07, w * 0.7), '#ebe7df', [X(0.15 + r * 0.13), top - 0.04, zc]); for (let c = 0; c < Math.floor(w * 0.7 / 0.1); c++) { const z = zc - w * 0.35 + 0.05 + c * 0.1, y = top + r * 0.07 + 0.04; sb.add(cylB(0.004, 0.004, 0.16, 3), '#e8dcc0', [X(0.15 + r * 0.13), y, z]); sb.add(SPH, R.chance(0.12) ? '#3aa84a' : R.chance(0.1) ? '#e83a5a' : '#c00a14', [X(0.15 + r * 0.13), y + 0.2, z], [0, 0, 0], [0.042, 0.04, 0.042]); } } break;
        case 'wata': sb.add(cylB(0.28, 0.24, 0.32, 12), '#d8d8dc', [X(0.4), top - 0.04, cz(0.6)]); for (let r = 0; r < 2; r++) for (let c = 0; c < Math.floor(w / 0.3); c++) sb.add(boxB(0.02, 0.42, 0.26), R.pick(['#f8b8d0', '#b8d8f8', '#f8f0a0', '#c8f0c0', '#f8d8b0', '#d8c0f8']), [X(-0.2 + r * 0.05), G + fr - 0.98 - r * 0.46, zc - w / 2 + 0.2 + c * 0.3]); break;
        case 'omen': { const g = new THREE.PlaneGeometry(w * 0.86, 1.6); maskG.push(place(g, [X(SD - 0.06), G + 1.65, zc], -k * Math.PI / 2)); const g2 = new THREE.PlaneGeometry(w * 0.6, 0.45); g2.attributes.uv.array.forEach((v, i, a) => { a[i] = i % 2 ? 0.75 + v * 0.25 : v * 0.6; }); maskG.push(place(g2, [X(0.05), top + 0.32, zc], -k * Math.PI / 2 + 0.0)); break; }
        case 'shateki': for (let r = 0; r < 3; r++) { sb.add(boxB(0.35, 0.03, w - 0.3), '#c83a2a', [X(SD - 0.25), G + 0.9 + r * 0.45, zc]); for (let c = 0; c < Math.floor((w - 0.4) / 0.22); c++) sb.add(boxB(0.1, R.range(0.12, 0.3), 0.14), R.pick(['#e8d030', '#3a8ae8', '#e83a3a', '#f4f0e6', '#2ac08a', '#e87ac0', '#4a4a4a']), [X(SD - 0.25), G + 0.93 + r * 0.45, zc - w / 2 + 0.3 + c * 0.22]); }
          for (let i = 0; i < 3; i++) sb.add(boxB(0.6, 0.04, 0.05), '#3a2a1a', [X(0.3), top, cz(-0.5 + i * 0.5)], [0, 0.15, 0]); break;
        case 'banana': sb.add(boxB(0.3, 0.12, w * 0.6), '#f4f0e6', [X(cu), top - 0.04, zc]); for (let r = 0; r < 2; r++) for (let c = 0; c < Math.floor(w * 0.6 / 0.08); c++) { const z = zc - w * 0.3 + 0.04 + c * 0.08; sb.add(cylB(0.022, 0.026, 0.2, 6), '#3e2010', [X(cu - 0.06 + r * 0.12), top + 0.08, z]); sb.add(SPH, R.pick(['#f080b0', '#f8f4ee', '#f0e060', '#8ad0f0']), [X(cu - 0.06 + r * 0.12), top + 0.28, z], [0, 0, 0], [0.024, 0.03, 0.024]); } break;
        case 'corn': case 'ika': case 'kara': case 'castella':
          sb.add(boxB(0.5, 0.1, w * 0.62), '#2a2a2a', [X(cu), top - 0.04, zc]);
          for (let c = 0; c < Math.floor(w * 0.62 / 0.12); c++) {
            const z = zc - w * 0.31 + 0.06 + c * 0.12;
            if (T.k === 'corn') sb.add(cylB(0.035, 0.035, 0.22, 8), R.chance(0.4) ? '#a8701e' : '#e0b030', [X(cu - 0.11), top + 0.1, z], [0, 0, Math.PI / 2]);
            else if (T.k === 'ika') sb.add(SPH, '#c07038', [X(cu), top + 0.08, z], [0, 0, 0], [0.18, 0.02, 0.05]);
            else sb.add(SPH, T.k === 'kara' ? '#a8601e' : '#d89a48', [X(cu + R.range(-0.12, 0.12)), top + 0.08, z], [0, 0, 0], [0.035, 0.03, 0.035]);
          }
          for (let i = 0; i < 4; i++) sb.add(boxB(0.1, 0.12, 0.14), '#f4efe2', [X(0.08), top - 0.04, cz(R.range(-1, 1))]); break;
        case 'ramune': sb.add(cylB(0.32, 0.3, 0.3, 12), '#2a7ad0', [X(0.35), top - 0.04, cz(-0.3)]); sb.add(cylB(0.3, 0.3, 0.02, 12), '#9ad8f0', [X(0.35), top + 0.22, cz(-0.3)]);
          for (let i = 0; i < 12; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 0.24; sb.add(cylB(0.028, 0.03, 0.2, 7), '#6ad8e8', [X(0.35) + Math.cos(a) * r, top + 0.12, cz(-0.3) + Math.sin(a) * r]); } break;
        case 'kuji': for (let r = 0; r < 4; r++) for (let c = 0; c < Math.floor((w - 0.4) / 0.28); c++) sb.add(boxB(0.08, 0.3, 0.24), R.pick(['#e8d030', '#3a8ae8', '#e83a3a', '#f4f0e6', '#2ac08a', '#e87ac0', '#f08a20']), [X(SD - 0.1), G + 0.5 + r * 0.42, zc - w / 2 + 0.3 + c * 0.28]);
          for (let i = 0; i < 40; i++) seg(new THREE.Vector3(X(0.1), top + 0.9, zc), new THREE.Vector3(X(0.1 + R.range(-0.05, 0.1)), top, zc + R.range(-0.4, 0.4)), sb, 0.003, R.pick(['#e8e0c8', '#f0a0a0', '#a0c0f0'])); break;
      }
      if (!pool) vendors.push({ x: X(1.15), y: G, z: zc + R.range(-w / 5, w / 5), ry: -k * Math.PI / 2, beh: ['tako', 'soba', 'corn', 'ika', 'kara', 'castella'].includes(T.k) ? R.pick(['fan', 'rake']) : R.pick(['look', 'idle', 'wait']) });
      // customers waiting at the counter
      if (!pool) { const nc = R.int(0, 2); for (let i = 0; i < nc; i++) people.push({ x: X(-0.58 - R() * 0.25), y: G, z: zc + R.range(-w / 3, w / 3), ry: k * Math.PI / 2 + R.range(-0.3, 0.3), kind: R.chance(0.2) ? 'kid' : 'stand' }); }
      stalls.push({ k, zc, w, T });
    };
    // lay out the stalls; a few must-see stalls go where the camera stops
    const want = { '1:-13': 'kingyo', '-1:-27': 'omen', '1:-43': 'ringo', '-1:-58': 'kori', '1:-70': 'yoyo', '-1:-6': 'wata', '-1:-40': 'shateki' };
    const fixed = Object.entries(want).map(([key, t]) => { const [k, z] = key.split(':').map(Number); return { k, z, t }; });
    const rest = TYPES.filter((t) => !Object.values(want).includes(t.k));
    for (const k of [-1, 1]) {
      let z = LANE0, cnt = 0; const order = []; for (let i = 0; i < 4; i++) order.push(...rest.slice().sort(() => R() - 0.5));
      while (z > LANE1 + 2.5) {
        const w = R.range(2.6, 3.5), zc = z - w / 2;
        const f = fixed.find((o) => o.k === k && Math.abs(o.z - zc) < w / 2 + 0.01 && !o.used);
        const T = f ? (f.used = true, TYPES.find((t) => t.k === f.t)) : order[cnt++ % order.length];
        stall(k, zc, w, T);
        z -= w + (R.chance(0.15) ? R.range(0.9, 1.6) : 0.3);
      }
    }
    // poles and strings of lanterns along both sides, and across the lane now and then
    for (const k of [-1, 1]) {
      const poles = []; for (let z = LANE0 + 0.2; z > LANE1 - 1; z -= R.range(8, 10)) poles.push(z);
      for (const z of poles) sb.add(cylB(0.05, 0.06, 4.0, 7), '#5a4a3a', [k * (HW + 0.02), G, z]);
      for (let i = 0; i < poles.length - 1; i++) rope(new THREE.Vector3(k * (HW + 0.02), G + 3.95, poles[i]), new THREE.Vector3(k * (HW + 0.02), G + 3.95, poles[i + 1]), 0.28, 1.15, (j) => LAN[(i + j) % 2 ? 0 : (j % 4 === 0 ? 3 : 1)], 1, 0.45);
    }
    for (let z = LANE0 - 6; z > LANE1 + 4; z -= R.range(14, 18)) {
      for (const k of [-1, 1]) sb.add(cylB(0.06, 0.07, 4.7, 7), '#5a4a3a', [k * (HW + 0.02), G, z]);
      rope(new THREE.Vector3(-HW - 0.02, G + 4.6, z), new THREE.Vector3(HW + 0.02, G + 4.6, z), 0.55, 1.05, (j) => LAN[[2, 5, 6, 7][j % 4]], 1, 0.4);
    }
    // a few lights on poles at the far end
    // trees behind the stalls
    const treeList = [[], [], []];
    const addTree = (x, z, s) => treeList[R.int(0, 2)].push({ x, y: G, z, ry: R() * TAU, s });
    for (const k of [-1, 1]) for (let z = 20; z > LANE1 - 2; z -= R.range(5, 8)) addTree(k * R.range(7.4, 12), z + R.range(-1.5, 1.5), R.range(0.9, 1.3));
    for (let i = 0; i < 30; i++) { const a = R() * TAU, r = R.range(21, 30), x = SQ.x + Math.cos(a) * r, z = SQ.z + Math.sin(a) * r; if (z > ZT + 5 && !(Math.abs(x) < 7 && z > -88)) addTree(x, z, R.range(1, 1.4)); }
    for (let i = 0; i < 14; i++) addTree(R.range(-30, 30) + (R() < 0.5 ? -40 : 40), R.range(ZT + 6, 30), R.range(1, 1.4));
    {
      const tv = [0, 1, 2].map(() => broadleafGeos(R, { h: R.range(8, 11), spread: 3.6, branches: 6, bark: '#3a2e24' }));
      const leafT = clumpTex(R() * 1e4 | 0, ['#2a4a22', '#335a28', '#2e5024', '#3a6230']), lf = foliage(leafT, { wind: 0.05, windH: 8, emissive: 0.04, shadow: false });
      const trunkM = stdMat({ detail: 0.4, detailScale: 3, glow: 0.6 });
      tv.forEach((v, i) => { if (!treeList[i].length) return; root.add(noR(instanced(v.trunk, trunkM, treeList[i], { shadow: false }))); root.add(noR(instanced(v.crown, lf.m, treeList[i], { shadow: false }))); });
    }

    // ---------- the square: drum tower, lantern strings radiating from its mast, dancers ----------
    const DR = { x: SQ.x, y: G + 2.66, z: SQ.z - 0.62 };
    {
      const yb = new Builder(), H0 = 2.5, Y = (y) => G + y;
      for (const ex of [-1.9, 1.9]) for (const ez of [-1.9, 1.9]) yb.add(boxB(0.18, 4.6, 0.18), '#6a5038', [SQ.x + ex, G, SQ.z + ez]);
      yb.add(boxB(4.3, 0.16, 4.3), '#7a5c40', [SQ.x, Y(H0), SQ.z]);
      for (const e of [-1, 1]) { yb.add(boxB(4.2, 0.06, 0.06), '#6a5038', [SQ.x, Y(H0 + 0.8), SQ.z + e * 2.1]); yb.add(boxB(0.06, 0.06, 4.2), '#6a5038', [SQ.x + e * 2.1, Y(H0 + 0.8), SQ.z]); }
      // red-and-white cloth round the stage
      const per = 0.34;
      for (const side of [0, 1, 2, 3]) for (let i = 0; i < Math.round(4.3 / per); i++) {
        const u = -2.15 + (i + 0.5) * per, col = i % 2 ? '#f2eee6' : '#c8201e';
        const [x, z, ry] = side === 0 ? [u, 2.16, 0] : side === 1 ? [u, -2.16, 0] : side === 2 ? [2.16, u, Math.PI / 2] : [-2.16, u, Math.PI / 2];
        yb.add(boxB(per, H0 - 0.05, 0.02), col, [SQ.x + x, G + 0.05, SQ.z + z], [0, ry, 0]);
      }
      roofInto(yb, { x: SQ.x, y: Y(4.6), z: SQ.z, w: 4.8, d: 4.8, pitch: 0.42, over: 0.2, thick: 0.1, color: '#3a3c40' });
      yb.add(cylB(0.08, 0.1, 3.0, 8), '#6a5038', [SQ.x, Y(5.4), SQ.z]);
      // the taiko on its stand
      yb.add(boxB(0.9, 0.5, 0.5), '#4a3020', [SQ.x, Y(H0 + 0.16), SQ.z + 0.15]);
      const dg = new THREE.CylinderGeometry(0.42, 0.42, 0.62, 18); dg.rotateX(Math.PI / 2); yb.add(dg, '#7a3a1e', [SQ.x, Y(H0 + 1.04), SQ.z + 0.15]);
      for (const e of [-1, 1]) { const g = new THREE.CylinderGeometry(0.44, 0.44, 0.02, 18); g.rotateX(Math.PI / 2); yb.add(g, '#e8dcc0', [SQ.x, Y(H0 + 1.04), SQ.z + 0.15 + e * 0.32]); }
      // ladder at the back
      for (const e of [-0.25, 0.25]) yb.add(boxB(0.06, 2.9, 0.06), '#6a5038', [SQ.x + e, G, SQ.z + 2.5], [0.3, 0, 0]);
      root.add(noR(new THREE.Mesh(yb.build(), stdMat({ detail: 0.4, detailScale: 3, glow: 1, roughness: 0.8 }))));
      // lanterns round the stage
      for (let side = 0; side < 4; side++) for (let i = 0; i < 6; i++) {
        const u = -1.8 + i * 0.72, [x, z, ry] = side === 0 ? [u, 2.25, 0] : side === 1 ? [u, -2.25, 0] : side === 2 ? [2.25, u, Math.PI / 2] : [-2.25, u, Math.PI / 2];
        addLan(SQ.x + x, Y(H0 + 1.2), SQ.z + z, ry, LAN[i % 2 ? 0 : 3], 0.75, 0.3);
      }
      lights.push({ x: SQ.x, z: SQ.z, r: 5, color: [1, 0.75, 0.5], i: 0.5 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; lights.push({ x: SQ.x + Math.cos(a) * 7.5, z: SQ.z + Math.sin(a) * 7.5, r: 4.5, color: [1, 0.72, 0.5], i: 0.7 }); }
      // strings from the mast to poles round the square
      for (let i = 0; i < 10; i++) {
        let a = (i / 10) * TAU + 0.2, px = 0, pz = 0;
        for (let tries = 0; tries < 8; tries++) { px = SQ.x + Math.cos(a) * 18.5; pz = SQ.z + Math.sin(a) * 18.5; if (camD(px, pz) > 2 && walkD(px, pz) > 1.6) break; a += 0.07; }
        sb.add(cylB(0.07, 0.09, 5.4, 7), '#5a4a3a', [px, G, pz]);
        rope(new THREE.Vector3(SQ.x, Y(7.5), SQ.z), new THREE.Vector3(px, Y(5.3), pz), 1.2, 1.3, (j) => LAN[j % 2 ? 0 : 1], 1, 0.5);
      }
      // the festival office tent and bins
      const TX = -15.5, TZ = -121;
      for (const ex of [-1.8, 1.8]) for (const ez of [-1.3, 1.3]) sb.add(cylB(0.025, 0.025, 2.3, 5), '#c8c8c8', [TX + ex, G, TZ + ez]);
      sb.add(boxB(3.8, 0.05, 2.8), '#f2f0ea', [TX, G + 2.3, TZ]); sb.add(boxB(3.8, 0.3, 0.02), '#f2f0ea', [TX, G + 2.02, TZ + 1.4]);
      sb.add(boxB(1.8, 0.72, 0.6), '#d8d4c8', [TX, G, TZ + 0.5]);
      const hs = new THREE.PlaneGeometry(0.9, 0.3); remap(hs, signA.add(signTex('本部', { w: 512, h: 128, bg: '#f4f0e6', fg: '#1a1a1a', vertical: false, font: MINCHO }))); signG.push(place(hs, [TX, G + 2.17, TZ + 1.42], 0));
      for (let i = 0; i < 3; i++) { sb.add(boxB(0.4, 0.44, 0.4), '#3a3a3a', [TX - 0.6 + i * 0.6, G, TZ - 0.1]); people.push({ x: TX - 0.6 + i * 0.6, y: G - 0.02, z: TZ - 0.12, ry: 0, kind: 'staff' }); }
      lights.push({ x: TX, z: TZ, r: 3, color: [0.9, 0.95, 1], i: 1.0 }); bulbB.add(boxB(1.2, 0.04, 0.06), '#fff', [TX, G + 2.25, TZ]);
      for (let i = 0; i < 4; i++) sb.add(boxB(0.5, 0.8, 0.5), ['#2a6ac8', '#e8e4dc', '#2a9a4a', '#e8b818'][i], [-19 + i * 0.6, G, -112]);
    }
    // spectators round the dance ring, keeping clear of the camera and the strolling crowd
    for (let i = 0; i < 70; i++) {
      const a = R() * TAU, r = R.range(9.2, 12), x = SQ.x + Math.cos(a) * r, z = SQ.z + Math.sin(a) * r;
      const ang = Math.atan2(z - SQ.z, x - SQ.x);
      if (ang > -1.45 && ang < 1.05) continue;   // the camera walks round the east side: keep its view of the dancers open
      if (camD(x, z) < 1.7 || walkD(x, z) < 1.3 || people.some((p) => Math.hypot(p.x - x, p.z - z) < 0.6)) continue;
      people.push({ x, y: G, z, ry: Math.atan2(SQ.x - x, SQ.z - z) + R.range(-0.3, 0.3), kind: R.chance(0.15) ? 'kid' : 'stand' });
    }

    // ---------- the embankment: steps down to a walkway at the water, lanterns along the top ----------
    {
      for (let k = 1; k < NST; k++) riverB.add(boxB(320, G - k * STH + 2, STD), '#7a7872', [0, -2, ZT - (k - 0.5) * STD], [0, 0, 0], [1, 1, 1], { jitter: 0.04 });
      riverB.add(boxB(320, 2.6, ZF - ZE), '#6e6c66', [0, -2, (ZF + ZE) / 2]);
      riverB.add(boxB(320, 0.05, 0.12), '#5a5852', [0, 0.6, ZE + 0.06]);
      for (let x = -60; x <= 60; x += 10) { riverB.add(cylB(0.05, 0.06, 3.3, 7), '#5a4a3a', [x, G, ZT + 1.3]); }
      // paper floor lamps along the walkway at the foot of the steps
      for (let x = -58; x <= 58; x += 6.5) { if (Math.abs(x - 0.6) < 2) continue; riverB.add(boxB(0.3, 0.06, 0.3), '#2a2420', [x, 0.6, ZF - 0.5]); lampB.add(boxB(0.24, 0.62, 0.24), '#fff', [x, 0.66, ZF - 0.5]); riverB.add(boxB(0.3, 0.05, 0.3), '#2a2420', [x, 1.28, ZF - 0.5]); lights.push({ x, z: ZF - 0.5, r: 3.4, color: [1, 0.78, 0.5], i: 1.0 }); }
      for (let x = -59; x <= 59; x += 7) { if (Math.abs(x - 0.6) < 4.5) continue; const z = ZE + 0.85; riverB.add(boxB(0.26, 0.05, 0.26), '#2a2420', [x, 0.6, z]); lampB.add(boxB(0.2, 0.5, 0.2), '#fff', [x, 0.65, z]); riverB.add(boxB(0.26, 0.04, 0.26), '#2a2420', [x, 1.15, z]); lights.push({ x, z, r: 4.2, color: [1, 0.78, 0.5], i: 1.2 }); }
      for (let x = -60; x < 60; x += 10) rope(new THREE.Vector3(x, G + 3.25, ZT + 1.3), new THREE.Vector3(x + 10, G + 3.25, ZT + 1.3), 0.3, 1.25, (j) => LAN[j % 3 === 0 ? 3 : j % 2 ? 0 : 1], 1, 0.55);
    }
    // people sitting along the steps and at the water's edge
    const stepSeats = [], edgeSeats = [];
    for (let k = 1; k < NST - 1; k++) {
      const yTop = G - k * STH, z = ZT - k * STD + 0.14 + R.range(0, 0.1);
      for (let x = -40; x < 40;) {
        x += R.chance(0.22) ? R.range(1.5, 4) : R.range(0.6, 1.05);
        if (Math.abs(x - 0.6) < 1.5 || Math.abs(x - BX) < 7) continue;
        stepSeats.push({ x, y: yTop - 0.4, z: z + R.range(-0.04, 0.04), ry: Math.PI + R.range(-0.25, 0.25), kind: R.chance(0.15) ? 'kidsit' : 'sit' });
      }
    }
    for (let x = -34; x < 34;) { x += R.chance(0.25) ? R.range(2, 5) : R.range(0.65, 1.2); if (Math.abs(x - 0.7) < 1.1) continue; edgeSeats.push({ x, y: 0.6 - 0.43, z: ZE + 0.16, ry: Math.PI + R.range(-0.2, 0.2), kind: R.chance(0.15) ? 'kidsit' : 'sit' }); }
    for (let i = 0; i < 26; i++) { const x = R.range(-40, 40), z = R.range(ZE + 1.2, ZF - 0.6); if (Math.abs(x - 0.9) < 4) continue; people.push({ x, y: 0.6, z, ry: Math.PI + R.range(-0.6, 0.6), kind: 'stand' }); }

    // ---------- river, far bank, bridge, houseboats, the town across ----------
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, ZE - ZFAR + 12).rotateX(-Math.PI / 2), stdMat({ vertexColors: false, color: '#0c1820', roughness: 0.08, refl: 0.92, reflRough: 0.012, reflBase: 0.5, waves: 0.22, ripple: 1 }));
    water.position.set(0, 0, (ZE + ZFAR) / 2 + 1); water.userData.mirror = true; root.add(water);
    {
      riverB.add(boxB(1600, 4, 8), '#3a3c38', [0, -1, ZFAR - 4]);
      riverB.add(boxB(1600, 0.2, 34), '#1e261a', [0, 2.9, ZFAR - 20]);
      riverB.add(boxB(1600, 3.1, 4), '#222a1e', [0, 2.9, ZFAR - 39]);
      riverB.add(boxB(1600, 0.2, 600), '#1a1c1e', [0, 5.9, ZFAR - 340]);
      // the bridge: deck on piers, railings, lamps
      riverB.add(boxB(12, 1.3, 230), '#3a4440', [BX, DECK - 1.3, -232]);
      riverB.add(boxB(12.6, 0.15, 230), '#4a4e4c', [BX, DECK - 0.05, -232]);
      for (const e of [-1, 1]) { riverB.add(boxB(0.12, 1.0, 230), '#5a6260', [BX + e * 6.1, DECK, -232]); }
      riverB.add(new THREE.BoxGeometry(12, 1.2, 26.5), '#4a4a46', [BX, (G + DECK) / 2 - 0.6, -112], [Math.atan2(DECK - G, 26), 0, 0]);
      for (let z = -165; z >= -300; z -= 30) riverB.add(boxB(3, DECK - 1.3 + 2, 9), '#4a4c48', [BX, -2, z]);
      for (let z = -132; z >= -340; z -= 16) for (const e of [-1, 1]) { riverB.add(cylB(0.08, 0.1, 5.5, 7), '#5a6260', [BX + e * 6.0, DECK, z]); bulbB.add(boxB(0.6, 0.14, 0.3), '#fff', [BX + e * 5.75, DECK + 5.4, z]); }
    }
    const riverM = new THREE.Mesh(riverB.build(), stdMat({ detail: 0.5, detailScale: 2, glow: 1, roughness: 0.9 })); root.add(riverM);
    // the town across the river: blocks with lit windows, a few towers with blinking red lights
    const blocks = [], towers = [];
    for (let i = 0; i < 170; i++) {
      const x = R.range(-520, 520), z = R.range(-352, -760), d = -z - 352, h = R.chance(0.08) ? R.range(36, 70) : R.range(7, 22) + d * 0.02;
      if (Math.abs(x - BX) < 14 && z > -400) continue;
      blocks.push({ x, y: 6, z, sx: R.range(10, 26), sy: h, sz: R.range(10, 22), ry: R.range(-0.08, 0.08) });
      if (h > 50) towers.push(new THREE.Vector3(x, 6 + h + 1, z));
    }
    root.add(instanced(boxB(1, 1, 1), stdMat({ roughness: 0.8, selfLit: 0.06, windows: { cell: [2.6, 3.0], y0: 7.2, lit: 0.2, str: 0.95, warm: 0.8 } }), blocks, { shadow: false }));
    const aviation = new THREE.InstancedMesh(new THREE.SphereGeometry(0.9, 8, 6), glowMat('#ff2010', 7), Math.max(1, towers.length)); towers.forEach((p, i) => { const o = new THREE.Object3D(); o.position.copy(p); o.updateMatrix(); aviation.setMatrixAt(i, o.matrix); }); aviation.count = towers.length; root.add(aviation);
    // work lights at the launch site on the far riverbed
    for (let i = 0; i < 9; i++) bulbB.add(SPH, '#fff', [R.range(-80, 40), 3.6, R.range(-322, -312)], [0, 0, 0], [0.4, 0.4, 0.4]);
    {
      const rd = ridges({ cx: 0, cz: -143, dir: 0, spread: Math.PI * 1.2, base: -20, seed: R() * 10, layers: [
        { dist: 1300, h: 140, freq: 4, top: '#0e1424', bot: '#141a2a', mist: 0.4 },
        { dist: 1900, h: 240, freq: 3, top: '#121a2e', bot: '#182036', mist: 0.6 },
      ] });
      root.add(rd);
    }
    // yakatabune: roofed houseboats with lanterns along the eaves
    const boats = [];
    {
      const hb = new Builder(), lg = new Builder(), wg = new Builder();
      hb.add(boxB(16, 0.9, 4.2), '#2a1e16', [0, -0.3, 0]); hb.add(boxB(16.4, 0.12, 4.4), '#4a3424', [0, 0.6, 0]);
      hb.add(boxB(12.5, 1.6, 3.6), '#3a2a1e', [-0.8, 0.7, 0]);
      roofInto(hb, { x: -0.8, y: 2.3, z: 0, w: 13.4, d: 4.2, pitch: 0.22, over: 0.3, thick: 0.1, color: '#2a2a2c' });
      for (const e of [-1, 1]) { wg.add(boxB(11.6, 0.7, 0.02), '#fff', [-0.8, 1.2, e * 1.81]); for (let i = 0; i < 12; i++) lg.add(SPH, '#fff', [-6.6 + i * 1.05, 2.05, e * 2.15], [0, 0, 0], [0.13, 0.18, 0.13]); }
      const hull = hb.build(), lan = lg.build(), win = wg.build(), hm = stdMat({ roughness: 0.7 }), lm = glowMat('#ff4020', 5), wm = glowMat('#ffc080', 2.4);
      for (const [x, z, ry] of [[-34, -205, 0.1], [22, -236, -0.06], [-86, -252, 0.04]]) {
        const g = new THREE.Group(); g.add(new THREE.Mesh(hull, hm), new THREE.Mesh(lan, lm), new THREE.Mesh(win, wm)); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g); boats.push({ g, ph: R() * 10, x });
      }
    }

    // ---------- static meshes ----------
    root.add(noR(new THREE.Mesh(sb.build(), stdMat({ roughness: 0.85, detail: 0.3, detailScale: 2.2, glow: 1, side: THREE.DoubleSide }))));
    root.add(noR(new THREE.Mesh(wireB.build(), stdMat({ roughness: 0.8, glow: 0.5 }))));
    root.add(new THREE.Mesh(bulbB.build(), glowMat('#ffd8a8', 4.5)));
    root.add(new THREE.Mesh(lampB.build(), glowMat('#ffc890', 1.6)));
    root.add(noR(new THREE.Mesh(mergeGeometries(lanG), new THREE.MeshBasicMaterial({ map: lanA.tex(), color: new THREE.Color(2.3, 2.0, 1.75), toneMapped: false }))));
    root.add(noR(new THREE.Mesh(mergeGeometries(signG), new THREE.MeshBasicMaterial({ map: signA.tex(), color: new THREE.Color(1.25, 1.2, 1.1), toneMapped: false }))));
    if (koriG.length) root.add(noR(new THREE.Mesh(mergeGeometries(koriG), new THREE.MeshBasicMaterial({ map: koriTex(), color: new THREE.Color(1.1, 1.08, 1.04), side: THREE.DoubleSide, toneMapped: false }))));
    if (maskG.length) root.add(noR(new THREE.Mesh(mergeGeometries(maskG), new THREE.MeshBasicMaterial({ map: maskTex(R() * 1e4 | 0), color: new THREE.Color(1.05, 1.0, 0.95), toneMapped: false }))));
    if (poolG.length) { const pm = new THREE.Mesh(mergeGeometries(poolG), stdMat({ vertexColors: false, color: '#4a9ad8', roughness: 0.08, transparent: true, opacity: 0.32, depthWrite: false, glow: 1 })); pm.renderOrder = 1; root.add(noR(pm)); }
    // goldfish
    const fish = [];
    for (const f of fishSpots) for (let i = 0; i < f.n; i++) fish.push({ f, a: R() * TAU, r: R.range(0.2, 1), sp: R.range(0.3, 0.9) * (R() < 0.5 ? -1 : 1), s: R.range(0.8, 1.2), col: R.chance(0.15) ? '#1a1a1a' : R.chance(0.2) ? '#f4f0e6' : R.pick(['#ff5a10', '#f04010', '#ff7a20']) });
    const fishG = new THREE.SphereGeometry(0.028, 7, 5); fishG.scale(1, 0.55, 2.2);
    const fishM = new THREE.InstancedMesh(fishG, stdMat({ vertexColors: false, roughness: 0.4, glow: 1, emissive: new THREE.Color('#5a1800') }), Math.max(1, fish.length));
    fish.forEach((f, i) => fishM.setColorAt(i, new THREE.Color(f.col))); fishM.count = fish.length; root.add(noR(fishM));

    // ---------- people ----------
    const PP = (o) => personParts(rng(R() * 1e6 | 0), o);
    const V = [], vi = (o) => (V.push(PP(o)), V.length - 1);
    const STAND = [vi({ outfit: 'yukata' }), vi({ outfit: 'yukata' }), vi({ outfit: 'yukata', arms: ['down', 'phone'], split: 'right' }), vi({ outfit: 'yukata', arms: ['hold', 'down'] }),
      vi({ outfit: 'casual' }), vi({ outfit: 'casual', arms: ['down', 'phone'], split: 'right' }), vi({ outfit: 'office' }), vi({ outfit: 'elder' }), vi({ outfit: 'yukata' })];
    const KID = [vi({ outfit: 'yukata', h: 1.2 }), vi({ outfit: 'casual', h: 1.25 }), vi({ outfit: 'yukata', h: 1.08 })];
    const KIDSIT = [vi({ outfit: 'yukata', h: 1.15, pose: 'sit', arms: ['hold', 'hold'] }), vi({ outfit: 'casual', h: 1.2, pose: 'sit', arms: ['hold', 'hold'] })];
    const SIT = [vi({ outfit: 'yukata', pose: 'sit' }), vi({ outfit: 'yukata', pose: 'sit' }), vi({ outfit: 'yukata', pose: 'sit', arms: ['lap', 'phone'], split: 'right' }), vi({ outfit: 'casual', pose: 'sit' }), vi({ outfit: 'casual', pose: 'sit' }), vi({ outfit: 'elder', pose: 'sit' }), vi({ outfit: 'office', pose: 'sit' })];
    const VEND = [vi({ outfit: 'cook', arms: ['counter', 'counter'], split: 'right' }), vi({ outfit: 'cook', arms: ['counter', 'counter'], split: 'right' }), vi({ outfit: 'shafu', arms: ['counter', 'counter'], split: 'right' })];
    const VSIT = vi({ outfit: 'shafu', pose: 'sit' });
    const STAFF = vi({ outfit: 'shafu', pose: 'sit', arms: ['counter', 'counter'], split: 'right' });
    const DRUM = vi({ outfit: 'shafu', arms: ['hold', 'hold'], split: 'arms' });
    const crowdMat = stdMat({ roughness: 0.8, glow: 0.6 });
    const crowd = new Crowd(V, crowdMat, { shadow: false });
    const beh = () => R.pick(['idle', 'idle', 'look', 'talk', 'wait']);
    for (const p of people) {
      if (p.kind === 'staff') crowd.add(STAFF, p, R.pick(['talk', 'idle']));
      else if (p.kind === 'kid') crowd.add(R.pick(KID), p, 'look');
      else { const v = R.pick(STAND); crowd.add(v, p, v === STAND[2] || v === STAND[5] ? 'phone' : beh()); }
    }
    for (const p of kids) crowd.add(R.pick(KIDSIT), p, 'phone');
    for (const p of vendors) crowd.add(p.sit ? VSIT : R.pick(VEND), p, p.beh);
    for (const p of edgeSeats) crowd.add(p.kind === 'kidsit' ? R.pick(KIDSIT) : R.pick(SIT), p, R.pick(['look', 'idle', 'talk']));
    crowd.add(DRUM, { x: DR.x, y: DR.y, z: DR.z, ry: 0 }, 'drum');
    root.add(noR(crowd.finish()));
    const stepCrowd = new Crowd(V, crowdMat, { shadow: false });
    for (const p of stepSeats) stepCrowd.add(p.kind === 'kidsit' ? R.pick(KIDSIT) : R.pick(SIT), p, R.pick(['look', 'look', 'idle', 'talk']));
    root.add(noR(stepCrowd.finish()));

    // walkers in yukata and summer clothes, some with a fan or a phone
    const WST = [
      { outfit: 'yukata', arms: ['down', 'hold'] }, { outfit: 'yukata', arms: ['hold', 'down'] }, { outfit: 'yukata', arms: ['down', 'phone'] }, { outfit: 'yukata', arms: ['down', 'down'] },
      { outfit: 'casual', arms: ['down', 'down'] }, { outfit: 'casual', arms: ['down', 'phone'], headPitch: 0.3 }, { outfit: 'office', arms: ['bag', 'down'] }, { outfit: 'yukata', h: 1.15, arms: ['down', 'hold'] },
    ];
    const seedP = R() * 1e5 | 0, NW = 14;
    const wGeos = WST.map((st, i) => [-1, 0, 1].map((sd) => personGeo(rng(seedP + i), { ...st, pose: sd })));
    const wMat = stdMat({ roughness: 0.8, glow: 0.6 });
    const wMeshes = wGeos.map((ps) => ps.map((g) => { const m = new THREE.InstancedMesh(g, wMat, NW); m.count = 0; m.frustumCulled = false; root.add(noR(m)); return m; }));
    const WLL = WL.length, walkers = [];
    for (let i = 0; i < 64; i++) walkers.push({ u0: R() * 2 * WLL, v: R.range(0.65, 0.95), b: R.int(0, WST.length - 1), ph: R() * 10, off: R.range(1.15, 1.6) });
    const seedD0 = R() * 1e5 | 0;
    // bon-odori dancers: everybody in step, a four-beat figure (reach, clap, reach, clap)
    const DST = [['#1e2a4a', '#e87aa0'], ['#ece6f0', '#c83a50'], ['#3a2a5a', '#e8c040']].map(([top, obi], i) => { const o = outfit(rng(seedD0 + i * 17), 'yukata'); return { outfit: { ...o, top, lower: top, sleeve: top, obi, details: o.details.map((d) => d.startsWith('eri:') ? 'eri:' + top.slice(1) : d) } }; });
    const DPOSE = [{ arms: ['umbrella', 'hold'], pose: 1 }, { arms: ['pray', 'pray'], pose: 0 }, { arms: ['hold', 'umbrella'], pose: -1 }];
    const seedD = R() * 1e5 | 0;
    const dMeshes = DST.map((st, i) => DPOSE.map((dp) => { const m = new THREE.InstancedMesh(personGeo(rng(seedD + i), { ...st, ...dp }), wMat, 12); m.count = 0; m.frustumCulled = false; root.add(noR(m)); return m; }));
    const ND = 24, dancers = []; for (let i = 0; i < ND; i++) dancers.push({ a0: (i / ND) * TAU + R.range(-0.08, 0.08), st: i % 3, r: RING + R.range(-0.25, 0.25) });

    // ---------- glow map ----------
    const gm = makeGlowMap(lights, -45, -150, 45, 44, 0.25);

    // ---------- fireworks: every spark is a point animated on the GPU from its burst time ----------
    const A = [], B = [], Cc = [], D = [], E = [];
    const vtx = (o, t0, dir, k, c1, life, c2, g, lag, kind, seed, size) => { A.push(o[0], o[1], o[2], t0); B.push(dir[0], dir[1], dir[2], k); Cc.push(c1[0], c1[1], c1[2], life); D.push(c2[0], c2[1], c2[2], g); E.push(lag, kind, seed, size); };
    const shells = [];
    const sphereDirs = (n, flat = 1) => { const out = [], q = new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * TAU, R() * TAU, 0)); for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; const v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyQuaternion(q); v.multiplyScalar(R.range(0.9, 1.04)); v.y *= flat; out.push(v); } return out; };
    const shell = (t0, type, o = {}) => {
      const x = o.x ?? R.range(-75, 38), z = o.z ?? R.range(-327, -312);
      const h = o.h ?? (type === 'small' ? R.range(28, 52) : type === 'salute' ? R.range(48, 62) : R.range(62, 88));
      const Rr = o.R ?? (type === 'small' ? R.range(11, 17) : type === 'salute' ? 5 : type === 'ring' ? R.range(20, 25) : type === 'kamuro' ? R.range(32, 38) : type === 'yanagi' ? R.range(26, 32) : R.range(22, 30));
      const c1 = FWC[o.c1 ?? R.pick(FWK)], c2 = FWC[o.c2 ?? (R.chance(0.55) ? R.pick(FWK) : null)] || c1;
      const org = [x, h, z], seed = () => R();
      const S = { t0, x, y: h, z, R: Rr, type, c: type === 'kamuro' || type === 'yanagi' ? [1, 0.6, 0.25] : c1, big: type === 'kamuro' ? 1.6 : type === 'small' ? 0.5 : type === 'salute' ? 0.9 : 1 };
      const add = (dirs, R0, k, life, g, lags, kind, size, a = c1, b = c2) => { for (const d of dirs) { const s = seed(); for (const lag of lags) vtx(org, t0, [d.x * R0, d.y * R0, d.z * R0], k, a, life * R.range(0.9, 1.08), b, g, lag, kind, s, size); } };
      const gold = [1, 0.62, 0.26], ember = [0.9, 0.36, 0.1];
      if (type === 'kiku') add(sphereDirs(110), Rr, 1.7, 2.5, 7, [0, 0.04, 0.08, 0.12, 0.16, 0.2], 0, 1.15);
      else if (type === 'botan') add(sphereDirs(100), Rr, 2.2, 2.0, 6, [0, 0.04], 0, 1.3);
      else if (type === 'double') { add(sphereDirs(100), Rr, 1.8, 2.4, 7, [0, 0.05, 0.1], 0, 1.15); add(sphereDirs(50), Rr * 0.45, 1.8, 2.0, 6, [0, 0.05], 0, 1.1, FWC[R.pick(FWK)], FWC.silver); }
      else if (type === 'yanagi') add(sphereDirs(64), Rr, 1.3, 4.6, 11, [0, 0.07, 0.14, 0.21, 0.28, 0.35, 0.42, 0.5, 0.58], 1, 0.95, gold, ember);
      else if (type === 'kamuro') add(sphereDirs(110), Rr, 1.45, 5.4, 8, [0, 0.07, 0.14, 0.21, 0.28, 0.35, 0.42], 1, 1.05, gold, ember);
      else if (type === 'senrin') { add(sphereDirs(36), Rr * 0.7, 2.0, 1.2, 4, [0, 0.05], 0, 1.0, gold, gold); add(sphereDirs(170), Rr, 1.6, 2.6, 5, [0], 2, 0.9, FWC.silver, gold); }
      else if (type === 'ring') { const n = 64, nrm = new THREE.Vector3(R.range(-0.4, 0.4), R.range(-0.3, 0.5), 1).normalize(), u = new THREE.Vector3().crossVectors(nrm, UP).normalize(), v = new THREE.Vector3().crossVectors(nrm, u); const dirs = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; dirs.push(u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a))); } add(dirs, Rr, 1.9, 2.3, 5, [0, 0.05], 0, 1.25); add(sphereDirs(14), Rr * 0.2, 2, 1.6, 4, [0], 0, 1.1, FWC.gold, FWC.gold); }
      else if (type === 'small') add(sphereDirs(52), Rr, 2.4, 1.5, 6, [0, 0.05], R.chance(0.25) ? 3 : 0, 0.95);
      else if (type === 'salute') add(sphereDirs(30), Rr, 4, 0.35, 0, [0], 0, 3.0, [1, 0.95, 0.85], [1, 0.9, 0.8]);
      // the rising trail
      const rise = 1.5 + h / 50, lx = o.lx ?? x + R.range(-2, 2), lz = z + R.range(-1, 1), ly = 3.2, s0 = R();
      for (let j = 0; j < 8; j++) vtx([lx, ly, lz], t0 - rise, [x - lx, h - ly, z - lz], 0, [1, 0.66, 0.36], rise, [1, 0.4, 0.15], 0, j * 0.045, 4, s0, type === 'small' ? 0.5 : 0.6);
      S.rise = rise; shells.push(S);
    };
    // programme: signal salutes, single shells, then pairs, a star mine with the waterfall, a golden finale
    [150, 151.4, 152.8].forEach((t) => shell(t, 'salute', { x: -20 + R.range(-6, 6) }));
    let ft = 158; const pickT = () => R.pick(['kiku', 'kiku', 'botan', 'double', 'yanagi', 'ring', 'senrin', 'kiku']);
    while (ft < 206) { shell(ft, R.pick(['kiku', 'botan', 'kiku', 'double', 'yanagi'])); ft += R.range(3.2, 4.8); }
    while (ft < 262) { const n = R.chance(0.45) ? 2 : 1; for (let i = 0; i < n; i++) shell(ft + i * R.range(0.15, 0.6), pickT()); ft += R.range(2.0, 3.4); }
    for (ft = 264; ft < 284; ft += R.range(0.16, 0.45)) { const lx = R.pick([-60, -30, 0, 25]), h = R.range(26, 54), a = R.range(-0.5, 0.5); shell(ft, 'small', { lx, x: lx + Math.tan(a) * h, h, c1: R.pick(FWK) }); }
    for (let i = 0; i < 7; i++) shell(285.5 + i * 1.5, 'kamuro', { x: -55 + i * 14 + R.range(-4, 4), h: R.range(78, 92) });
    for (let i = 0; i < 4; i++) shell(287 + i * 2.2, 'senrin', { x: R.range(-60, 30), h: R.range(55, 70) });
    // the waterfall: emitters along the bridge, lit by a fuse that runs along it
    const NIA0 = 267, NIA1 = 299.5;
    for (let z = -168, j = 0; z >= -296; z -= 0.7, j++) for (let p = 0; p < 7; p++) vtx([BX - 6.25, DECK - 1.35, z], NIA0 + j * 0.028, [R.range(-0.9, -0.3), R.range(-0.4, 0.2), R.range(-0.2, 0.2)], 1.7, [1, 0.8, 0.5], NIA1 - NIA0 - j * 0.028, [1, 0.5, 0.18], 3.4, p * (1.7 / 7) + R() * 0.2, 5, R(), 0.42);
    const fwG = new THREE.BufferGeometry();
    fwG.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(A.length / 4 * 3), 3));
    [['aA', A], ['aB', B], ['aC', Cc], ['aD', D], ['aE', E]].forEach(([n, a]) => fwG.setAttribute(n, new THREE.Float32BufferAttribute(a, 4)));
    fwG.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 60, -280), 600);
    const fwU = { uT: { value: 0 }, uH: { value: 1080 }, uI: { value: 7 } };
    const fwM = new THREE.ShaderMaterial({
      uniforms: fwU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: /* glsl */`
        attribute vec4 aA, aB, aC, aD, aE; uniform float uT, uH; varying vec3 vCol; varying float vA;
        float h11(float x){ return fract(sin(x * 91.7) * 43758.5453); }
        void main(){
          float lag = aE.x, kind = aE.y, seed = aE.z, size = aE.w, life = aC.w;
          float age = uT - aA.w - lag;
          vA = 0.0; vCol = vec3(0.0);
          if (kind > 4.5) { // waterfall: a looping stream from each emitter
            if (age < 0.0 || uT > aA.w + life) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); gl_PointSize = 0.0; return; }
            float per = aB.w, lt = mod(age, per);
            vec3 p = aA.xyz + aB.xyz * lt; p.y -= 0.5 * aD.w * lt * lt + 1.1 * lt;
            float b = (1.0 - lt / per) * (0.55 + 0.45 * step(0.4, h11(seed + floor(uT * 18.0)))) * smoothstep(0.0, 1.5, age) * (1.0 - smoothstep(life - 2.0, life, age));
            vCol = mix(aC.rgb, aD.rgb, lt / per); vA = b;
            vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
            float px = size * uH * 0.5 * projectionMatrix[1][1] / max(1.0, -mv.z); vA *= min(1.0, px / 1.5); gl_PointSize = max(px, 1.5);
            return;
          }
          if (age < 0.0 || age > life) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); gl_PointSize = 0.0; return; }
          vec3 p; float b; vec3 col;
          if (kind > 3.5) { // rising trail
            float u = age / life; p = aA.xyz + aB.xyz * (1.0 - (1.0 - u) * (1.0 - u)); p.x += sin(age * 17.0 + seed * 30.0) * 0.25;
            b = 0.35 * exp(-lag * 18.0) * (0.6 + 0.4 * h11(seed + floor(uT * 30.0))); col = mix(aC.rgb, aD.rgb, lag * 8.0);
          } else {
            float k = aB.w, e = exp(-k * age), s = (1.0 - e) / k;
            p = aA.xyz + aB.xyz * k * s; p.y -= aD.w * (age - s) / k;
            float u = age / life;
            b = smoothstep(0.0, 0.04, age + lag) * (1.0 - smoothstep(0.55, 1.0, u));
            b *= exp(-lag * (kind > 0.5 && kind < 1.5 ? 2.6 : 9.0));
            col = mix(aC.rgb, aD.rgb, smoothstep(0.38, 0.55, u));
            col = mix(vec3(1.0, 0.92, 0.78) * 1.05, col, smoothstep(0.0, 0.14, age));
            if (kind > 1.5 && kind < 2.5) { float fl = step(0.7, h11(seed * 13.0 + floor(age * 22.0))); b *= mix(1.0, 0.2 + 2.6 * fl, smoothstep(0.3, 0.45, u)); }
            if (kind > 2.5) b *= 0.25 + 0.75 * step(0.5, fract(age * 8.0 + seed));
          }
          vCol = col; vA = b;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          float px = size * uH * 0.5 * projectionMatrix[1][1] / max(1.0, -mv.z);
          vA *= min(1.0, px / 1.5); gl_PointSize = max(px, 1.5);
        }`,
      fragmentShader: /* glsl */`
        uniform float uI; varying vec3 vCol; varying float vA;
        void main(){ vec2 q = gl_PointCoord - 0.5; float d = dot(q, q) * 4.0; if (d > 1.0) discard; float a = exp(-d * 3.0); gl_FragColor = vec4(vCol * vA * a * uI, 1.0); }`,
    });
    const fw = new THREE.Points(fwG, fwM); fw.frustumCulled = false; root.add(fw);
    // smoke left behind by the bursts, drifting downstream and lit by the next ones
    const smG = new THREE.InstancedBufferGeometry(); const pq = new THREE.PlaneGeometry(1, 1); smG.index = pq.index; smG.attributes.position = pq.attributes.position; smG.attributes.uv = pq.attributes.uv;
    const sA = [], sB = []; for (const S of shells) { if (S.type === 'small' && R() < 0.6) continue; sA.push(S.x, S.y, S.z, S.t0); sB.push(S.R * (S.type === 'salute' ? 3 : 1.5), R(), S.big, 0); }
    smG.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(sA), 4)); smG.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(sB), 4)); smG.instanceCount = sA.length / 4;
    const smU = { uT: { value: 0 }, uMap: { value: smokeTex(R() * 1e3 | 0) }, uBase: { value: new THREE.Color('#1c1a22') }, uFlash: { value: new THREE.Color(0, 0, 0) } };
    const smM = new THREE.ShaderMaterial({
      uniforms: smU, transparent: true, depthWrite: false, fog: false,
      vertexShader: /* glsl */`
        attribute vec4 aA, aB; uniform float uT; varying vec2 vUv; varying float vO;
        void main(){
          float age = uT - aA.w; vUv = uv;
          vO = 0.17 * smoothstep(0.3, 2.5, age) * (1.0 - smoothstep(10.0, 55.0, age)) * aB.z;
          if (age < 0.0) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
          vec3 c = aA.xyz + vec3(1.3, 0.25, 0.35) * age + vec3(0.0, -3.0, 0.0);
          float s = aB.x * (1.0 + age * 0.02);
          vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          float a = aB.y * 6.28; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(c + (cr * q.x + cu * q.y * 0.7) * s, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap; uniform vec3 uBase, uFlash; varying vec2 vUv; varying float vO;
        void main(){ vec4 t = texture2D(uMap, vUv); gl_FragColor = vec4(uBase + uFlash, t.a * vO); }`,
    });
    const smoke = new THREE.Mesh(smG, smM); smoke.frustumCulled = false; smoke.renderOrder = 2; root.add(smoke);

    // ---------- camera ----------
    const sK = sAt(5, -48);
    const at = (k, z) => { const s = stalls.filter((o) => o.k === k).sort((a, b) => Math.abs(a.zc - z) - Math.abs(b.zc - z))[0]; return s; };
    const sKin = at(1, -13), sOmen = at(-1, -27), sRingo = at(1, -43), sKori = at(-1, -58), sYoyo = at(1, -70);
    const zs = (st, d = 0) => sAt(0, st.zc + d);
    const keys = [[0, 0], [10, 1.6], [28, sAt(0, 3)], [44, zs(sKin, 5)], [50, zs(sKin, 1.2)], [58, zs(sKin, 0.2)], [72, zs(sOmen, 1)], [80, zs(sOmen, -0.6)], [94, zs(sRingo, 0.5)], [100, zs(sRingo, -0.6)],
      [114, zs(sKori, 0.4)], [121, zs(sKori, -0.8)], [136, sAt(1, -79)], [150, sAt(9.4, -95.6)], [162, sAt(11.3, -103.5)], [170, sAt(11.2, -106.5)], [184, sAt(5.6, -121.2)], [198, sAt(0.6, -129.2)], [212, sAt(0.6, -129.9)],
      [238, sAt(0.55, -137.6)], [254, sAt(0.6, -140.4)], [300, sAt(0.6, -140.9)]];
    const FWAT = new THREE.Vector3(-12, 38, -318);
    const looks = [
      { t0: 3, t1: 14, at: [4.7, G + 1.9, 8], w: 0.22, ease: 5 },
      { t0: 18, t1: 30, at: [0, G + 4.0, 2.6], w: 0.5, ease: 5 },
      { t0: 32, t1: 40, at: [-2.2, G + 3.5, -14], w: 0.35, ease: 4 },
      { t0: 42, t1: 64, at: [HW + 0.85, G + 0.25, sKin.zc], w: 0.85, ease: 7 },
      { t0: 66, t1: 84, at: [-(HW + SD - 0.2), G + 1.6, sOmen.zc], w: 0.75, ease: 6 },
      { t0: 88, t1: 104, at: [HW + 0.3, G + 1.0, sRingo.zc], w: 0.75, ease: 6 },
      { t0: 108, t1: 124, at: [-(HW + 0.3), G + 1.3, sKori.zc], w: 0.7, ease: 6 },
      { t0: 126, t1: 136, at: [HW + 0.85, G + 0.3, sYoyo.zc], w: 0.4, ease: 4 },
      { t0: 138, t1: 152, at: [SQ.x, G + 6, SQ.z], w: 0.55, ease: 6 },
      { t0: 150, t1: 178, at: [SQ.x, G + 1.9, SQ.z], w: 0.88, ease: 8 },
      { t0: 176, t1: 196, at: () => FWAT, w: 0.45, ease: 6 },
      { t0: 196, t1: 222, at: [-8, -14, -318], w: 0.85, ease: 8 },
      { t0: 222, t1: 244, at: [-4, 6, -318], w: 0.6, ease: 6 },
      { t0: 244, t1: 305, at: (t) => new THREE.Vector3(2 + 10 * smooth(266, 276, t) * (1 - smooth(282, 288, t)), 30 + 12 * smooth(284, 290, t), -318), w: 0.95, ease: 12 },
    ];
    const rig = new Rig(path, keys, looks, { height: 1.58, ahead: 6, pitch: -0.005, wander: 0.7, fov: [[0, 50], [190, 50], [230, 56], [300, 56]] });

    const o3 = new THREE.Object3D(), fwd = new THREE.Vector3(), rt = new THREE.Vector3(), tmp = new THREE.Vector3(), flash = new THREE.Color();
    let lastT = -1, flashI = 0;
    return {
      root, shadows: false, glow: { tex: gm.tex, box: gm.box, h: G + 3.2 }, fx: [],
      update(t, dt, cam) {
        const s = rig.apply(cam, t);
        crowd.update(t, cam, 52);
        stepCrowd.group.visible = cam.position.z > ZF - 0.5; if (stepCrowd.group.visible) stepCrowd.update(t, cam, 30);
        // goldfish
        fish.forEach((f, i) => { const a = f.a + t * f.sp, x = f.f.x + Math.cos(a) * f.r * f.f.rx, z = f.f.z + Math.sin(a) * f.r * f.f.rz; o3.position.set(x, G + 0.08 + (i % 3) * 0.02, z); o3.rotation.set(0, Math.atan2(-Math.sin(a) * Math.sign(f.sp) * f.f.rx, Math.cos(a) * Math.sign(f.sp) * f.f.rz) + Math.sin(t * 5 + i) * 0.25, 0); o3.scale.setScalar(f.s); o3.updateMatrix(); fishM.setMatrixAt(i, o3.matrix); });
        fishM.instanceMatrix.needsUpdate = true;
        // walkers
        const cnt = wMeshes.map((ps) => ps.map(() => 0));
        for (const w of walkers) {
          const u = (w.u0 + w.v * t) % (2 * WLL), back = u >= WLL, sc = back ? 2 * WLL - u : u;
          const p = WL.at(sc), tg = WL.tangent(sc), sd = WL.side(sc);
          const turn = Math.min(1, Math.min(sc, WLL - sc) / 1.5), off = (back ? 1 : -1) * w.off * turn;
          const x = p.x + sd.x * off, z = p.z + sd.z * off;
          if (Math.abs(x - cam.position.x) + Math.abs(z - cam.position.z) > 60) continue;
          const ph = w.v * t * 1.8 + w.ph, pose = [0, 1, 2, 1][Math.floor(ph * 2) % 4], bob = Math.abs(Math.sin(ph * Math.PI)) * 0.02;
          const m = wMeshes[w.b][pose]; if (cnt[w.b][pose] >= NW) continue;
          o3.position.set(x, G + bob, z); o3.rotation.set(0, back ? Math.atan2(-tg.x, -tg.z) : Math.atan2(tg.x, tg.z), 0); o3.scale.setScalar(1); o3.updateMatrix(); m.setMatrixAt(cnt[w.b][pose]++, o3.matrix);
        }
        wMeshes.forEach((ps, i) => ps.forEach((m, j) => { m.count = cnt[i][j]; m.instanceMatrix.needsUpdate = true; }));
        // dancers
        const dc = dMeshes.map((ps) => ps.map(() => 0)), beat = Math.floor(t / 0.95), fig = [0, 1, 2, 1][beat % 4];
        for (const d of dancers) {
          const a = d.a0 + t * 0.045, x = SQ.x + Math.cos(a) * d.r, z = SQ.z + Math.sin(a) * d.r;
          const face = Math.atan2(-Math.sin(a), Math.cos(a)) + (fig === 1 ? -0.5 : 0.15 * (fig - 1));
          o3.position.set(x, G, z); o3.rotation.set(0, face, 0); o3.scale.setScalar(1); o3.updateMatrix(); dMeshes[d.st][fig].setMatrixAt(dc[d.st][fig]++, o3.matrix);
        }
        dMeshes.forEach((ps, i) => ps.forEach((m, j) => { m.count = dc[i][j]; m.instanceMatrix.needsUpdate = true; }));
        // houseboats bob; aviation lights blink
        boats.forEach((b) => { b.g.position.y = Math.sin(t * 0.6 + b.ph) * 0.05; b.g.rotation.z = Math.sin(t * 0.45 + b.ph) * 0.01; b.g.position.x = b.x + t * 0.08; });
        aviation.visible = (t % 2) < 1.1;
        // fireworks: uniforms, light from the bursts, sounds with the delay of a few hundred metres of air
        fwU.uT.value = t; fwU.uH.value = ctx.U.uScreen.value.y; smU.uT.value = t;
        cam.getWorldDirection(fwd); rt.crossVectors(fwd, UP).normalize();
        flash.setRGB(0, 0, 0); flashI = 0;
        for (const S of shells) {
          const age = t - S.t0;
          if (age > 0 && age < 3) { const f = S.big * Math.exp(-age * (S.type === 'salute' ? 6 : 2.0)) * Math.min(1, age / 0.06); flash.r += S.c[0] * f; flash.g += S.c[1] * f; flash.b += S.c[2] * f; flashI += f; }
          const d = tmp.set(S.x, S.y, S.z).distanceTo(cam.position), delay = d / 343;
          const v = S.big * clamp(260 / d, 0.4, 1.6), pan = clamp(tmp.sub(cam.position).normalize().dot(rt), -1, 1) * 0.8;
          const due = (x) => lastT < x && t >= x && t - x < 0.5;
          if (due(S.t0 - S.rise + delay * 0.97)) ctx.sfx({ k: 'launch', v: v * (S.type === 'small' ? 0.5 : 1), pan, whistle: S.type !== 'small' && R() < 0.35 });
          if (due(S.t0 + delay)) ctx.sfx({ k: S.type === 'salute' ? 'salute' : 'boom', v, pan, size: S.type });
          if ((S.type === 'senrin' || S.type === 'kamuro') && due(S.t0 + 1.0 + delay)) ctx.sfx({ k: 'crackle', v, pan });
        }
        smU.uFlash.value.copy(flash).multiplyScalar(0.22);
        lastT = t;
        const near = {
          stalls: clamp(1 - Math.abs(cam.position.z - (LANE0 + LANE1) / 2) / 48, 0, 1) * (cam.position.z > LANE1 - 6 ? 1 : 0.4),
          yagura: clamp(1 - Math.hypot(cam.position.x - SQ.x, cam.position.z - SQ.z) / 40, 0, 1),
          river: smooth(-112, -132, cam.position.z),
          shrine: clamp(1 - Math.abs(cam.position.z - 14) / 22, 0, 1),
          niagara: t > NIA0 && t < NIA1 + 1 ? smooth(NIA0, NIA0 + 5, t) * (1 - smooth(NIA1 - 2, NIA1, t)) : 0,
        };
        return { speed: rig.speed, near, fire: t > 148 };
      },
      env(t) {
        const k = smooth(0, 175, t), riv = smooth(176, 210, t);
        return {
          sky: { top: new THREE.Color('#24346a').lerp(new THREE.Color('#070b1c'), k).getStyle(), hor: new THREE.Color('#d8845a').lerp(new THREE.Color('#1a2038'), smooth(0, 140, t)).getStyle(), bot: '#0a0c14',
            sunDir: new THREE.Vector3(0.2, -0.05, -1), sunCol: new THREE.Color('#ff8a50').multiplyScalar(1 - smooth(0, 120, t)).getStyle(), halo: 0.6, cloud: 0.32, cloudCol: new THREE.Color('#4a3a52').lerp(new THREE.Color('#0e1020'), k).getStyle(), cloudLit: new THREE.Color('#f0a070').lerp(new THREE.Color('#1a1a2c'), smooth(0, 130, t)).getStyle(), stars: smooth(90, 200, t) * 0.6, haze: 0.5, skyMul: 1.4 },
          fog: { color: new THREE.Color('#4a4258').lerp(new THREE.Color('#0e1020'), k).getStyle(), density: lerp(0.011, 0.0016, riv) },
          hemi: { sky: '#7a84b8', ground: '#3a2a20', i: lerp(2.5, 0.8, k) + Math.min(1.6, flashI * 0.45) },
          sun: { dir: new THREE.Vector3(0, 1, 0), color: '#000000', i: 0 },
          exposure: 1.3, bloom: 0.6, thresh: 0.85, rays: 0, sat: 1.12, contrast: 1.05, tint: [1.02, 0.99, 1.0], lift: [0.008, 0.008, 0.02], vign: 0.45,
          glowStr: 0.72, refl: rig.pos.z < -116 ? { y: 0 } : null, wind: 0.4,
        };
      },
    };
  },
};
