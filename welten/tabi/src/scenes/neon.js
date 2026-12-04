// 6 · 夢見通り – a neon street at night in the rain: stacked signs, a glowing konbini and vending machines,
// clear umbrellas, utility poles and sagging cables, a crossing with a real light cycle (people wait, taxis
// pass, then everyone crosses to the "piyo piyo" signal), a giant screen, and everything doubled in the wet asphalt.
import * as THREE from 'three';
import { Path, Builder, boxB, cylB, clamp, lerp, rng, mergeGeometries } from '../util.js';
import { stdMat, makeGlowMap } from '../mats.js';
import { Rig, monotone } from '../camera.js';
import { umbrellaGeo } from '../props.js';
import { personGeo, outfit } from '../people.js';
import { signTex, neonTex, posterTex, smokeTex, canvas, toTex, htext, vtext, GOTHIC, MINCHO } from '../textures.js';
import { particleField } from '../fx.js';

class Atlas {
  constructor(cols, rows, cw, ch) { this.cols = cols; this.rows = rows; [this.c, this.x] = canvas(cols * cw, rows * ch); this.cw = cw; this.ch = ch; this.n = 0; }
  add(tex) {
    const N = this.cols * this.rows;
    if (this.n >= N) { tex.dispose(); const i = (this.n++ * 7919) % N; return this.uv(i); } // full: reuse an existing slot instead of overwriting one
    const i = this.n++, cx = i % this.cols, cy = Math.floor(i / this.cols); this.x.drawImage(tex.image, cx * this.cw, cy * this.ch, this.cw, this.ch); tex.dispose(); return this.uv(i);
  }
  uv(i) { const cx = i % this.cols, cy = Math.floor(i / this.cols); return { u0: cx / this.cols, v0: 1 - (cy + 1) / this.rows, du: 1 / this.cols, dv: 1 / this.rows }; }
  tex() { return toTex(this.c, { aniso: 8 }); }
}
const remap = (g, c) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, c.u0 + uv.getX(i) * c.du, c.v0 + uv.getY(i) * c.dv); return g; };
const place = (g, p, ry = 0) => { g.rotateY(ry); g.translate(p[0], p[1], p[2]); return g; };

// shop interior seen through the glass
function storeTex(R, kind) {
  const [c, x] = canvas(512, 256);
  if (kind === 'konbini') {
    x.fillStyle = '#f6f8fa'; x.fillRect(0, 0, 512, 256);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 40; i++) { x.fillStyle = `hsl(${R() * 360},${50 + R() * 40}%,${45 + R() * 30}%)`; x.fillRect(i * 13 + 2, 70 + r * 46, 10, 28 + R() * 10); }
    x.fillStyle = '#dfe4ea'; for (let r = 0; r < 4; r++) x.fillRect(0, 104 + r * 46, 512, 6);
    x.fillStyle = '#2a9a5a'; x.fillRect(0, 0, 512, 16); x.fillStyle = '#2a6ab0'; x.fillRect(0, 16, 512, 10);
    // magazine rack by the window and a shopper
    x.fillStyle = '#c8ccd2'; x.fillRect(0, 200, 512, 56); for (let i = 0; i < 24; i++) { x.fillStyle = `hsl(${R() * 360},60%,60%)`; x.fillRect(i * 21 + 3, 205, 17, 24); }
    x.fillStyle = 'rgba(30,30,40,0.85)'; x.beginPath(); x.ellipse(340, 120, 16, 18, 0, 0, 7); x.fill(); x.fillRect(318, 136, 44, 70);
  } else if (kind === 'ramen') {
    x.fillStyle = '#f2cc88'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#6a3a1a'; x.fillRect(0, 160, 512, 96);
    for (let i = 0; i < 6; i++) { x.fillStyle = '#fff'; x.fillRect(20 + i * 82, 20, 66, 90); x.fillStyle = '#b01a10'; vtext(x, R.pick(['醤油', '味噌', '塩', '豚骨', '担々', '餃子']), 53 + i * 82, 28, 102, 34, MINCHO, '900'); }
    x.fillStyle = 'rgba(30,24,20,0.9)'; for (let i = 0; i < 4; i++) { const px = 60 + i * 120 + R() * 30; x.beginPath(); x.ellipse(px, 128, 15, 17, 0, 0, 7); x.fill(); x.fillRect(px - 22, 142, 44, 40); }
  } else if (kind === 'game') {
    const g = x.createLinearGradient(0, 0, 512, 0); g.addColorStop(0, '#ff3a9a'); g.addColorStop(0.5, '#3a6aff'); g.addColorStop(1, '#ffda3a'); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 8; i++) { x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(10 + i * 63, 80, 50, 176); x.fillStyle = `hsl(${R() * 360},90%,70%)`; x.fillRect(16 + i * 63, 96, 38, 30); x.fillStyle = '#fff'; x.fillRect(20 + i * 63, 140, 30, 4); }
  } else if (kind === 'cafe') {
    x.fillStyle = '#e8c89a'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#5a3a24'; x.fillRect(0, 170, 512, 86);
    for (let i = 0; i < 5; i++) { x.fillStyle = '#fff8e8'; x.beginPath(); x.arc(50 + i * 100, 60, 26, 0, 7); x.fill(); }
    x.fillStyle = 'rgba(40,28,20,0.9)'; for (let i = 0; i < 3; i++) { const px = 90 + i * 150; x.beginPath(); x.ellipse(px, 140, 15, 17, 0, 0, 7); x.fill(); x.fillRect(px - 22, 154, 44, 30); }
  } else {
    x.fillStyle = '#fff4dc'; x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 30; i++) { x.fillStyle = `hsla(${R() * 60 + 10},60%,${40 + R() * 30}%,0.8)`; x.fillRect(R() * 512, 40 + R() * 200, 20 + R() * 40, 20 + R() * 40); }
  }
  // glass reflections
  const gg = x.createLinearGradient(0, 0, 512, 256); gg.addColorStop(0, 'rgba(255,255,255,0.0)'); gg.addColorStop(0.45, 'rgba(255,255,255,0.12)'); gg.addColorStop(0.5, 'rgba(255,255,255,0.0)'); x.fillStyle = gg; x.fillRect(0, 0, 512, 256);
  return toTex(c);
}

// four adverts for the giant screen, stacked in one texture
function adsTex() {
  const [c, x] = canvas(1024, 2304), H = 576;
  // 1: spring, the street's name
  let g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffb0c8'); g.addColorStop(1, '#7a3aa0'); x.fillStyle = g; x.fillRect(0, 0, 1024, H);
  const R = rng(5);
  for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(255,${200 + R() * 55},${220 + R() * 35},${0.5 + R() * 0.5})`; x.beginPath(); x.ellipse(R() * 1024, R() * H, 8 + R() * 10, 5 + R() * 6, R() * 3, 0, 7); x.fill(); }
  x.fillStyle = '#fff'; htext(x, '夢見通り', 512, 250, 860, 190, MINCHO, '900'); x.font = `bold 48px ${GOTHIC}`; x.textAlign = 'center'; x.fillText('YUMEMI-DŌRI', 512, 430);
  // 2: ramen
  g = x.createRadialGradient(512, H + 300, 50, 512, H + 300, 600); g.addColorStop(0, '#ffcf6a'); g.addColorStop(1, '#a02010'); x.fillStyle = g; x.fillRect(0, H, 1024, H);
  x.fillStyle = '#1a1a1a'; x.beginPath(); x.ellipse(640, H + 370, 260, 110, 0, 0, Math.PI); x.fill(); x.fillStyle = '#e8a050'; x.beginPath(); x.ellipse(640, H + 370, 250, 60, 0, 0, 7); x.fill();
  x.fillStyle = '#f4e0a0'; for (let i = 0; i < 12; i++) { x.fillRect(430 + i * 34, H + 340, 10, 40); } x.fillStyle = '#fff'; x.beginPath(); x.arc(720, H + 350, 40, 0, 7); x.fill(); x.fillStyle = '#f0b020'; x.beginPath(); x.arc(720, H + 350, 18, 0, 7); x.fill();
  x.fillStyle = '#fff'; vtext(x, 'ラーメン', 170, H + 50, H + 540, 120, GOTHIC, '900');
  // 3: new drink
  g = x.createLinearGradient(0, 2 * H, 1024, 3 * H); g.addColorStop(0, '#20e0ff'); g.addColorStop(1, '#2040c0'); x.fillStyle = g; x.fillRect(0, 2 * H, 1024, H);
  for (let i = 0; i < 40; i++) { x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = 3; x.beginPath(); x.arc(R() * 1024, 2 * H + R() * H, 6 + R() * 20, 0, 7); x.stroke(); }
  x.fillStyle = '#fff'; x.fillRect(700, 2 * H + 110, 150, 380); x.fillStyle = '#ff4a6a'; x.fillRect(700, 2 * H + 220, 150, 140);
  x.fillStyle = '#fff'; htext(x, '新発売', 360, 2 * H + 240, 560, 170, GOTHIC, '900'); htext(x, 'しゅわっと冷たい', 360, 2 * H + 420, 560, 64, GOTHIC, 'bold');
  // 4: cat café
  x.fillStyle = '#ffe08a'; x.fillRect(0, 3 * H, 1024, H);
  x.fillStyle = '#2a2a2a'; x.beginPath(); x.ellipse(300, 3 * H + 330, 170, 150, 0, 0, 7); x.fill();
  x.beginPath(); x.moveTo(160, 3 * H + 260); x.lineTo(190, 3 * H + 120); x.lineTo(270, 3 * H + 200); x.fill(); x.beginPath(); x.moveTo(440, 3 * H + 260); x.lineTo(410, 3 * H + 120); x.lineTo(330, 3 * H + 200); x.fill();
  x.fillStyle = '#ffe08a'; x.beginPath(); x.ellipse(240, 3 * H + 320, 22, 30, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(360, 3 * H + 320, 22, 30, 0, 0, 7); x.fill();
  x.fillStyle = '#c0302a'; htext(x, 'ねこカフェ', 720, 3 * H + 260, 520, 130, GOTHIC, '900'); x.fillStyle = '#5a3a1a'; htext(x, 'にゃー', 720, 3 * H + 420, 400, 80, GOTHIC, 'bold');
  return toTex(c, { aniso: 4 });
}

export default {
  id: 'neon', audio: 'neon',
  title: { jp: '夢見通り', de: 'Neon im Regen', sub: 'Nachts in der Stadt', hanko: '夜' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const HW = 5.5, Z0 = 10, Z1 = -150, CROSS = -62, CW = 12; // half width, street ends, crossing z and width
    const CURB_N = CROSS + CW / 2, CURB_S = CROSS - CW / 2;
    const lights = [];
    const sb = new Builder(), bb = new Builder();
    const vSignA = new Atlas(16, 4, 128, 512), hSignA = new Atlas(4, 20, 512, 128), storeA = new Atlas(8, 12, 384, 192), adA = new Atlas(4, 4, 256, 192);
    const vSignG = [], hSignG = [], storeG = [], adG = [], vendG = [], standG = [];
    const words = ['カラオケ', '居酒屋', 'ラーメン', '焼肉', '寿司', 'ゲーム', '薬', 'カフェ', 'ホテル', '24時間', '漫画喫茶', '中華', '牛丼', 'バー', '麻雀', '占い', '古着', '映画館', '書店', 'たこ焼', '餃子', 'つけ麺', '焼鳥', 'スナック', 'ダーツ', '回転寿司', 'ホルモン', '天丼', 'お好み焼', '銀河', '夢', '月光', '桜', '星空', '歌', '酒場', '喫茶', '鉄板焼'];
    const latin = ['KARAOKE', 'HOTEL', 'BAR', 'GAME', 'CAFE', 'SUSHI', 'RAMEN', 'LIVE'];
    const neonCols = ['#ff2a7a', '#2af0ff', '#ffd02a', '#7a4aff', '#ff6a1a', '#3aff8a', '#ff3a3a', '#ffffff'];
    const signBg = [['#f4f0e6', '#c8141c'], ['#111', '#ffd020'], ['#c8141c', '#ffffff'], ['#f2d020', '#111'], ['#1a3a9a', '#ffffff'], ['#ffffff', '#1a3a9a'], ['#111', '#ff4a9a'], ['#2a8a4a', '#ffffff']];
    const facadeCols = ['#55565c', '#6a645c', '#4a4e58', '#7a6e62', '#5e5a66', '#8a8478', '#4e4a48', '#6e7680'];

    // a shop front: glass with the interior, frame, awning or sign band, light spilling onto the street
    const storefront = (fx, k, zc, w, kind) => {
      const st = new THREE.PlaneGeometry(w - 1.0, 2.5); remap(st, storeA.add(storeTex(R, kind)));
      storeG.push(place(st, [fx - k * 0.03, 1.35, zc], -k * Math.PI / 2));
      for (const dz of [-(w - 1) / 2, 0, (w - 1) / 2]) sb.add(boxB(0.12, 2.6, 0.1), '#1a1a1e', [fx - k * 0.06, 0, zc + dz]);
      sb.add(boxB(0.18, 0.25, w - 0.8), '#2a2a2e', [fx - k * 0.06, 0, zc]);
      const sc = kind === 'konbini' ? [0.85, 0.95, 1.0] : kind === 'game' ? [1, 0.45, 0.85] : [1, 0.75, 0.45];
      for (const dz of [-0.25, 0.25]) lights.push({ x: fx - k * 1.1, z: zc + w * dz, r: 3.0, color: sc, i: kind === 'konbini' ? 2.4 : 1.4 });
      if (kind !== 'konbini' && R.chance(0.45)) { // fabric awning
        const col = R.pick(['#8a1a1a', '#1a3a6a', '#2a5a2a', '#5a2a5a', '#7a5a1a']);
        sb.add(boxB(1.1, 0.06, w - 0.6), col, [fx - k * 0.55, 2.95, zc], [0, 0, k * 0.28]);
        sb.add(boxB(0.04, 0.3, w - 0.6), col, [fx - k * 1.08, 2.62, zc]);
      }
    };

    // ---------- buildings on both sides of the main street ----------
    let konbiniZ = null; const vendZ = [], steamAt = [];
    for (const k of [-1, 1]) {
      let z = Z0;
      while (z > Z1) {
        if (z < CURB_N && z > CURB_S) { z = CURB_S; continue; }
        const w = Math.min(R.range(6, 12), z - (z > CROSS ? CURB_N : Z1) + 0.01); if (w < 3) { z -= w + 0.1; continue; }
        const zc = z - w / 2, fx = k * HW, H = R.range(13, z < CROSS ? 44 : 32);
        bb.add(boxB(16, H, w - 0.12), R.pick(facadeCols), [fx + k * 8, 0, zc], [0, 0, 0], [1, 1, 1], { jitter: 0.08 });
        // cornice and a few roof things
        bb.add(boxB(0.5, 0.35, w - 0.1), '#3a3a3e', [fx + k * 0.1, H - 0.35, zc]);
        if (R.chance(0.5)) bb.add(cylB(0.9, 0.9, 1.6, 10), '#8a8a90', [fx + k * R.range(3, 8), H, zc + R.range(-w / 4, w / 4)]);
        if (R.chance(0.4)) { // rooftop billboard frame with a lit panel
          const bw2 = Math.min(w - 1, 8);
          for (const dz of [-bw2 / 2 + 0.3, bw2 / 2 - 0.3]) bb.add(boxB(0.15, 3, 0.15), '#2a2a2a', [fx + k * 1.5, H, zc + dz]);
          const g = new THREE.PlaneGeometry(bw2, 2.6); remap(g, hSignA.add(neonTex(R.chance(0.5) ? R.pick(latin) : R.pick(words), { color: R.pick(neonCols) })));
          hSignG.push(place(g, [fx + k * 1.4, H + 1.6, zc], -k * Math.PI / 2));
        }
        // ground floor
        const kind = konbiniZ === null && k < 0 && z >= -15 && z - w <= -15 ? 'konbini' : R.pick(['ramen', 'game', 'shop', 'cafe', 'ramen', 'shop']);
        storefront(fx, k, zc, w, kind);
        if (kind === 'konbini') {
          konbiniZ = zc;
          const band = new THREE.PlaneGeometry(w - 0.4, 0.6); remap(band, hSignA.add(signTex('コンビニ　24H', { w: 512, h: 128, bg: '#ffffff', fg: '#2a9a5a', vertical: false })));
          hSignG.push(place(band, [fx - k * 0.37, 3.05, zc], -k * Math.PI / 2));
          sb.add(boxB(0.5, 0.7, w), '#f4f4f4', [fx - k * 0.1, 2.7, zc]);
        } else {
          sb.add(boxB(0.3, 0.6, w), '#1a1a1e', [fx - k * 0.1, 2.75, zc]);
          if (R.chance(0.85)) { const band = new THREE.PlaneGeometry(w - 0.6, 0.55); const sc2 = R.pick(signBg); remap(band, hSignA.add(signTex(R.pick(words), { w: 512, h: 128, bg: sc2[0], fg: sc2[1], vertical: false }))); hSignG.push(place(band, [fx - k * 0.27, 3.05, zc], -k * Math.PI / 2)); }
        }
        // standing signboard on the pavement
        if (R.chance(0.5)) {
          const sz2 = zc + R.range(-w / 3, w / 3), c2 = R.pick(signBg);
          const g = new THREE.BoxGeometry(0.35, 1.1, 0.5); remap(g, vSignA.add(signTex(R.pick(words), { bg: c2[0], fg: c2[1], border: c2[1] })));
          standG.push(place(g, [fx - k * 0.9, 0.62, sz2], k > 0 ? 0 : Math.PI));
          lights.push({ x: fx - k * 1.2, z: sz2, r: 1.2, color: new THREE.Color(c2[0]).toArray(), i: 0.5 });
        }
        // vending machines
        if (R.chance(0.3)) { const vz = zc + R.range(-w / 3, w / 3 - 1); for (let j = 0, nj = R.int(1, 3); j < nj; j++) { const vzz = vz + j * 1.05; vendZ.push(vzz); sb.add(boxB(0.75, 1.85, 1.0), R.pick(['#e83020', '#2a5ad0', '#f4f4f4', '#30a040']), [fx - k * 0.45, 0, vzz]); const f = new THREE.PlaneGeometry(0.85, 1.25); vendG.push(place(f, [fx - k * 0.84, 1.05, vzz], -k * Math.PI / 2)); lights.push({ x: fx - k * 1.3, z: vzz, r: 1.8, color: [0.85, 0.95, 1], i: 1.3 }); } }
        if (R.chance(0.15)) steamAt.push([fx - k * 0.5, zc]);
        // vertical stacks of backlit signs on the building edge
        const ns = R.int(1, Math.min(8, Math.floor((H - 5) / 2.4)));
        const sz = zc + (R.chance(0.5) ? 1 : -1) * (w / 2 - 0.6);
        for (let j = 0; j < ns; j++) {
          const sh = R.range(1.6, 2.3), y = 4 + j * 2.45, c2 = R.pick(signBg);
          const g = new THREE.BoxGeometry(0.22, sh, 0.9); remap(g, vSignA.add(signTex(R.pick(words), { bg: c2[0], fg: c2[1], border: R.chance(0.4) ? c2[1] : null })));
          vSignG.push(place(g, [fx - k * 0.75, y + sh / 2, sz]));
          sb.add(boxB(0.6, 0.06, 0.06), '#222', [fx - k * 0.3, y + sh - 0.1, sz]);
          lights.push({ x: fx - k * 1.3, z: sz, r: 2.0, color: new THREE.Color(c2[0]).toArray().map((v) => v * 0.6 + 0.2), i: 0.35 });
        }
        // a big vertical neon on taller buildings
        if (H > 20 && R.chance(0.6)) {
          const col = R.pick(neonCols), nh = R.range(6, 11);
          const g = new THREE.BoxGeometry(0.25, nh, 1.4); remap(g, vSignA.add(neonTex(R.pick(words), { w: 128, h: 512, color: col, vertical: true })));
          vSignG.push(place(g, [fx - k * 0.9, R.range(9, H - nh - 1) + nh / 2, zc - (sz - zc) * 0.8]));
          lights.push({ x: fx - k * 2, z: zc, r: 4, color: new THREE.Color(col).toArray(), i: 0.6 });
        }
        if (R.chance(0.4)) {
          const col = R.pick(neonCols), g = new THREE.PlaneGeometry(Math.min(w - 1, 7), 1.6);
          remap(g, hSignA.add(neonTex(R.chance(0.3) ? R.pick(latin) : R.pick(words), { color: col })));
          hSignG.push(place(g, [fx - k * 0.06, R.range(7, Math.max(8, H - 3)), zc], -k * Math.PI / 2));
        }
        if (H > 22 && R.chance(0.45)) {
          const g = new THREE.PlaneGeometry(w * 0.8, w * 0.55); remap(g, adA.add(posterTex(R() * 1e5 | 0, R.pick(['新作', '夏フェス', '限定', '発売中', 'ライブ', '東京']), { w: 256, h: 192 })));
          adG.push(place(g, [fx - k * 0.08, H - w * 0.4 - 1, zc], -k * Math.PI / 2));
        }
        z -= w;
      }
    }
    // ---------- the cross street: wider, with cars, its own shops ----------
    for (const k of [-1, 1]) for (const side of [-1, 1]) for (let x = HW + 0.5; x < 90;) {
      const bw = R.range(7, 12), H = R.range(15, 42), cx = k * (x + bw / 2), fz = CROSS + side * (CW / 2 + 0.5), ry = side > 0 ? Math.PI : 0;
      bb.add(boxB(bw - 0.12, H, 12), R.pick(facadeCols), [cx, 0, fz + side * 6], [0, 0, 0], [1, 1, 1], { jitter: 0.08 });
      const st = new THREE.PlaneGeometry(bw - 1, 2.5); remap(st, storeA.add(storeTex(R, R.pick(['ramen', 'game', 'shop', 'cafe']))));
      storeG.push(place(st, [cx, 1.35, fz - side * 0.03], ry));
      const sc2 = R.pick(signBg), band = new THREE.PlaneGeometry(bw - 0.8, 0.55); remap(band, hSignA.add(signTex(R.pick(words), { w: 512, h: 128, bg: sc2[0], fg: sc2[1], vertical: false })));
      hSignG.push(place(band, [cx, 3.05, fz - side * 0.05], ry));
      if (x < 40) { const col = R.pick(neonCols), g = new THREE.PlaneGeometry(Math.min(bw - 1, 7), 1.6); remap(g, hSignA.add(neonTex(R.chance(0.3) ? R.pick(latin) : R.pick(words), { color: col }))); hSignG.push(place(g, [cx, R.range(6, Math.min(H - 2, 14)), fz - side * 0.06], ry)); }
      if (x < 40) { const ns = R.int(2, 6), sx = cx + (R.chance(0.5) ? 1 : -1) * (bw / 2 - 0.6); for (let j = 0; j < ns; j++) { const sh = R.range(1.6, 2.4), c2 = R.pick(signBg); const g = new THREE.BoxGeometry(0.9, sh, 0.22); remap(g, vSignA.add(signTex(R.pick(words), { bg: c2[0], fg: c2[1] }))); vSignG.push(place(g, [sx, 4 + j * 2.4 + sh / 2, fz - side * 0.75])); } }
      lights.push({ x: cx, z: fz - side * 1.2, r: 3.5, color: [1, 0.75, 0.5], i: 1.2 });
      x += bw;
    }
    // street lamps along the cross street
    for (let x = -60; x <= 60; x += 15) for (const side of [-1, 1]) {
      if (Math.abs(x) < HW + 1.5) continue; // not in the middle of the main street, where we walk across
      const z = CROSS + side * (CW / 2 - 0.4); sb.add(cylB(0.07, 0.09, 6, 8), '#4a4a4a', [x, 0, z]); sb.add(boxB(0.12, 0.12, 1.2), '#4a4a4a', [x, 5.9, z - side * 0.6]);
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 0.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 4), toneMapped: false })); l.position.set(x, 5.85, z - side * 1.1); root.add(l);
      lights.push({ x, z: z - side * 1.5, r: 5, color: [1, 0.9, 0.8], i: 1.0 });
    }
    // the giant screen above the crossing, on the corner building ahead-left, facing the street
    const adMap = adsTex();
    const screenMat = new THREE.ShaderMaterial({
      uniforms: { uTime: ctx.U.uTime, uMap: { value: adMap } }, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; uniform sampler2D uMap; varying vec2 vUv;
        vec3 card(float i, vec2 uv){ return texture2D(uMap, vec2(uv.x, (3.0 - mod(i, 4.0) + uv.y) / 4.0)).rgb; }
        void main(){
          float T = uTime / 9.0, i = floor(T), f = fract(T);
          float wipe = smoothstep(0.9, 1.0, f);
          vec2 uv = vUv; uv.x += sin(uv.y * 3.0 + uTime) * 0.002;
          vec3 c = mix(card(i, uv), card(i + 1.0, uv), step(1.0 - wipe, uv.x) * step(0.001, wipe));
          // subtle zoom / pulse and LED grid
          c *= 0.92 + 0.08 * sin(uTime * 2.0);
          vec2 px = fract(vUv * vec2(320.0, 180.0)); c *= 0.75 + 0.25 * smoothstep(0.0, 0.25, px.x) * smoothstep(0.0, 0.25, px.y);
          gl_FragColor = vec4(c * 1.6, 1.0); }`,
    });
    {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(18, 10.1), screenMat); s.position.set(-HW - 10, 15, CURB_S + 0.14); root.add(s); bb.add(boxB(18.8, 10.9, 0.3), '#1a1a1e', [-HW - 10, 9.55, CURB_S - 0.03]);
      lights.push({ x: -HW - 4, z: CURB_S + 4, r: 9, color: [0.8, 0.6, 1], i: 0.9 });
    }
    // end of the street: a tall building with a second screen and lit shops at its foot
    bb.add(boxB(60, 55, 10), '#4a4a52', [0, 0, Z1 - 12]);
    { const s = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), screenMat); s.position.set(0, 20, Z1 - 6.9); root.add(s);
      for (const x of [-6, 0, 6]) { const st = new THREE.PlaneGeometry(5.6, 2.5); remap(st, storeA.add(storeTex(R, R.pick(['game', 'cafe', 'shop'])))); storeG.push(place(st, [x, 1.35, Z1 - 6.95])); lights.push({ x, z: Z1 - 5.5, r: 3, color: [1, 0.7, 0.5], i: 1.4 }); }
      const g = new THREE.PlaneGeometry(14, 1.8); remap(g, hSignA.add(neonTex('GAME CENTER', { color: '#ff3a9a' }))); hSignG.push(place(g, [0, 4, Z1 - 6.95]));
    }

    // ---------- ground: wet asphalt with crossings and kerbs ----------
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, Z0 - Z1 + 80, 40, 60).rotateX(-Math.PI / 2), stdMat({ vertexColors: false, color: '#2a2a2e', roughness: 0.5, refl: 0.9, reflRough: 0.02, wet: 0.95, rainRipple: 1, detail: 0.4, detailScale: 2, glow: 1 }));
    floor.position.set(0, 0, (Z0 + Z1) / 2); floor.userData.mirror = true; root.add(floor);
    const paint = new Builder();
    for (let x = -HW + 0.3; x < HW - 0.3; x += 1.0) for (const zz of [CURB_N - 1.8, CURB_S + 1.8]) paint.add(new THREE.PlaneGeometry(0.5, 3.2).rotateX(-Math.PI / 2), '#9a9a9a', [x + 0.25, 0.006, zz]);
    // stop lines and lane markings on the cross street
    for (const k of [-1, 1]) paint.add(new THREE.PlaneGeometry(0.3, CW / 2 - 0.6).rotateX(-Math.PI / 2), '#9a9a9a', [k * (HW + 1.2), 0.006, CROSS - k * CW / 4]);
    for (let x = -80; x < 80; x += 6) if (Math.abs(x) > HW + 2) paint.add(new THREE.PlaneGeometry(3, 0.15).rotateX(-Math.PI / 2), '#9a8a40', [x, 0.006, CROSS]);
    { const pm = new THREE.Mesh(paint.build(), stdMat({ roughness: 0.4, refl: 0.6, reflRough: 0.03, wet: 0.6, rainRipple: 1, glow: 1 })); pm.userData.mirror = true; root.add(pm); }
    // main street: painted 止まれ before the crossing
    { const [c, x] = canvas(256, 512); x.fillStyle = 'rgba(0,0,0,0)'; x.fillRect(0, 0, 256, 512); x.fillStyle = '#f0f0f0'; vtext(x, '止まれ', 128, 20, 492, 190, GOTHIC, '900');
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: toTex(c), transparent: true, opacity: 0.55, depthWrite: false })); m.position.set(1.8, 0.012, CURB_N + 5); m.rotation.y = Math.PI; root.add(m); }

    // ---------- traffic signals ----------
    const pedLamps = [], carLamps = [];
    const lampMat = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
    for (const k of [-1, 1]) for (const zz of [CURB_N - 0.5, CURB_S + 0.5]) {
      const x = k * (HW - 0.4), face = zz > CROSS ? 1 : -1;
      sb.add(cylB(0.08, 0.08, 4.2, 8), '#5a5a5a', [x, 0, zz]);
      sb.add(boxB(0.42, 0.9, 0.25), '#2a2a2a', [x, 2.3, zz - face * 0.15]);
      // pedestrian light: faces the opposite kerb (north lamps face south, south lamps face north)
      const red = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), lampMat(new THREE.Color(2, 0.12, 0.08))), green = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), lampMat(new THREE.Color(0.1, 1.6, 1.1)));
      for (const [m, y] of [[red, 2.98], [green, 2.58]]) { m.position.set(x, y, zz - face * 0.29); m.rotation.y = face > 0 ? Math.PI : 0; root.add(m); }
      pedLamps.push({ red, green });
      // car signal (horizontal, on an arm over the cross street)
      sb.add(boxB(0.1, 0.1, 3.5), '#5a5a5a', [x, 4.1, zz + face * 1.75]);
      sb.add(boxB(0.3, 0.35, 1.1), '#2a2a2a', [x, 4.25, zz + face * 3.3]);
      const cl = [['#3f3', 0], ['#fa0', 1], ['#f22', 2]].map(([c, i]) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), lampMat(new THREE.Color(c).multiplyScalar(3))); m.position.set(x - k * 0.16, 4.42, zz + face * (2.95 + i * 0.35)); m.rotation.y = -k * Math.PI / 2; root.add(m); return m; });
      carLamps.push(cl);
    }

    // ---------- utility poles and cables along the street ----------
    {
      const pb = new Builder(), wb = new Builder(), poles = [];
      for (const k of [-1, 1]) for (let z = Z0 - 4 + (k > 0 ? 8 : 0); z > Z1 + 4; z -= R.range(16, 22)) {
        if (z < CURB_N + 1 && z > CURB_S - 1) continue;
        const x = k * (HW - 0.35), h = R.range(9.5, 11);
        pb.add(cylB(0.13, 0.17, h, 9), '#8a8780', [x, 0, z]);
        for (const y of [h - 0.6, h - 1.4]) pb.add(boxB(0.12, 0.1, 1.6), '#5a5a5a', [x, y, z]);
        if (R.chance(0.6)) { pb.add(cylB(0.22, 0.22, 0.8, 10), '#9a9a98', [x - k * 0.35, h - 3, z]); pb.add(cylB(0.22, 0.22, 0.8, 10), '#9a9a98', [x - k * 0.35, h - 4, z + 0.5]); }
        pb.add(boxB(0.02, 0.6, 0.3), '#e8d020', [x - k * 0.15, 2.2, z]); // the yellow-black stripe guard
        poles.push({ x, z, h, k });
      }
      root.add(new THREE.Mesh(pb.build(), stdMat({ roughness: 0.8, glow: 1, detail: 0.3, detailScale: 3 })));
      const wire = (a, b, sag, r = 0.012) => { let prev = a; for (let i = 1; i <= 10; i++) { const u = i / 10, p = a.clone().lerp(b, u); p.y -= sag * 4 * u * (1 - u); const len = prev.distanceTo(p), g = new THREE.CylinderGeometry(r, r, len, 3); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().sub(prev).normalize())); g.translate(prev.x, prev.y, prev.z); wb.add(g, '#060606'); prev = p; } };
      for (const k of [-1, 1]) {
        const ps = poles.filter((p) => p.k === k).sort((a, b) => b.z - a.z);
        for (let i = 0; i + 1 < ps.length; i++) { const a = ps[i], b2 = ps[i + 1]; if (a.z > CROSS && b2.z < CROSS) continue; for (const [dy, dx] of [[-0.6, 0.6], [-0.6, -0.6], [-1.4, 0.4], [-1.4, -0.5], [-2.5, 0]]) wire(new THREE.Vector3(a.x + dx, a.h + dy, a.z), new THREE.Vector3(b2.x + dx, b2.h + dy, b2.z), R.range(0.4, 0.9), dy < -2 ? 0.03 : 0.012); }
        // service drops to the buildings and across the street
        for (const p of ps) { if (R.chance(0.7)) wire(new THREE.Vector3(p.x, p.h - 2, p.z), new THREE.Vector3(p.k * (HW + 0.05), R.range(5, 8), p.z + R.range(-4, 4)), 0.3); if (R.chance(0.5)) wire(new THREE.Vector3(p.x, p.h - 1.4, p.z), new THREE.Vector3(-p.x, R.range(7, 9), p.z + R.range(-6, 6)), 0.6); }
      }
      root.add(new THREE.Mesh(wb.build(), stdMat({ roughness: 0.8 })));
    }
    // the gate over the street entrance
    {
      const gb = new Builder();
      for (const k of [-1, 1]) gb.add(cylB(0.25, 0.25, 7.5, 12), '#8a1a14', [k * (HW - 0.6), 0, 4]);
      gb.add(boxB(HW * 2 + 0.4, 0.4, 0.5), '#8a1a14', [0, 7.4, 4]);
      root.add(new THREE.Mesh(gb.build(), stdMat({ roughness: 0.4, glow: 1 })));
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(HW * 1.7, 1.5), new THREE.MeshBasicMaterial({ map: neonTex('夢見通り', { w: 1024, h: 192, color: '#ff3a4a', frame: true }), color: new THREE.Color(2.2, 2.2, 2.2), toneMapped: false, side: THREE.DoubleSide }));
      sign.position.set(0, 6.4, 4.0); root.add(sign);
      const lb = new Builder(); for (let x = -HW + 0.6; x <= HW - 0.6; x += 0.35) lb.add(new THREE.SphereGeometry(0.06, 6, 4), '#fff', [x, 7.3, 3.72]);
      root.add(new THREE.Mesh(lb.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.5, 2.5), toneMapped: false })));
      lights.push({ x: 0, z: 3.5, r: 4, color: [1, 0.3, 0.3], i: 1.2 });
    }

    // ---------- assemble static parts ----------
    root.add(new THREE.Mesh(bb.build(), stdMat({ roughness: 0.75, detail: 0.35, detailScale: 0.8, glow: 1, windows: { lit: 0.42, str: 1.15, warm: 0.55 } })));
    root.add(new THREE.Mesh(sb.build(), stdMat({ roughness: 0.7, detail: 0.3, detailScale: 1.5, glow: 1 })));
    const mk = (geos, tex, k) => { if (!geos.length) return; root.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(k, k, k), toneMapped: false }))); };
    mk(vSignG.concat(standG), vSignA.tex(), 1.6); mk(hSignG, hSignA.tex(), 1.8); mk(storeG, storeA.tex(), 1.05); mk(adG, adA.tex(), 1.5);
    if (vendG.length) { const vt = storeTex(R, 'konbini'); root.add(new THREE.Mesh(mergeGeometries(vendG), new THREE.MeshBasicMaterial({ map: vt, color: new THREE.Color(1.6, 1.6, 1.7), toneMapped: false }))); }
    const gmap = makeGlowMap(lights, -30, Z1 - 30, 30, Z0 + 20, 0.25);

    // ---------- steam from vents ----------
    const steam = [], stx = smokeTex(R() * 1e3 | 0);
    for (const [x, z] of steamAt.slice(0, 4)) for (let i = 0; i < 10; i++) { const m = new THREE.SpriteMaterial({ map: stx, color: new THREE.Color(0.9, 0.85, 1.0), transparent: true, depthWrite: false, opacity: 0 }); const sp = new THREE.Sprite(m); sp.userData = { x, z, ph: i / 10, dx: R.range(-0.4, 0.4) }; root.add(sp); steam.push(sp); }

    // ---------- the light cycle ----------
    // pedestrians on the main street have green for 26 s every 64 s; one green phase starts when the camera has waited a while
    const GREEN0 = 136, PERIOD = 64, GREEN = 26;
    const walkGreen = (t) => { const u = ((t - GREEN0) % PERIOD + PERIOD) % PERIOD; return u < GREEN; };
    const blink = (t) => { const u = ((t - GREEN0) % PERIOD + PERIOD) % PERIOD; return u > GREEN - 5 && u < GREEN && Math.floor(u * 2) % 2 === 0; };
    const carPhase = (t) => { const u = ((t - GREEN0) % PERIOD + PERIOD) % PERIOD; return u < GREEN + 3 ? 2 : u < PERIOD - 4 ? 0 : 1; }; // 0 green, 1 amber, 2 red

    // ---------- pedestrians (simulated; re-simulated from 0 when time jumps) ----------
    const seedP = R() * 1e5 | 0;
    // Tokyo at night in the rain: salarymen, office workers, students, a couple in yukata, one on the phone
    const styles = [
      { outfit: 'suit', arms: ['bag', 'umbrella'] }, { outfit: 'suit', arms: ['down', 'umbrella'] }, { outfit: 'office', arms: ['down', 'umbrella'] }, { outfit: 'trench', arms: ['pocket', 'umbrella'] },
      { outfit: 'coat', arms: ['down', 'umbrella'] }, { outfit: 'casual', arms: ['phone', 'umbrella'], headPitch: 0.4 }, { outfit: 'hoodie', arms: ['pocket', 'umbrella'] }, { outfit: 'sailor', arms: ['down', 'umbrella'] },
      { outfit: 'yukata', arms: ['down', 'umbrella'] }, { outfit: 'gakuran', arms: ['phone', 'umbrella'], headPitch: 0.35 },
    ];
    const STRIDES = [-1, 0, 1];
    const bodyGeos = styles.map((st, i) => { const o = outfit(rng(100 + i + seedP), st.outfit); return STRIDES.map((sd) => personGeo(rng(100 + i), { ...st, outfit: o, pose: sd })); });
    const umbGeos = [umbrellaGeo({ color: '#dfe8ec', clear: true }), umbrellaGeo({ color: '#1a1a1e' }), umbrellaGeo({ color: '#2a3a7a' }), umbrellaGeo({ color: '#7a2030' })];
    const NW = 64;
    const bodyMat = stdMat({ roughness: 0.6, glow: 1 });
    const bodyMeshes = bodyGeos.map((poses) => poses.map((g) => { const m = new THREE.InstancedMesh(g, bodyMat, NW); m.count = 0; m.frustumCulled = false; root.add(m); return m; }));
    const umbMats = [stdMat({ transparent: true, opacity: 0.45, roughness: 0.1, side: THREE.DoubleSide, glow: 1, depthWrite: false }), stdMat({ roughness: 0.35, side: THREE.DoubleSide, glow: 1 }), stdMat({ roughness: 0.35, side: THREE.DoubleSide, glow: 1 }), stdMat({ roughness: 0.35, side: THREE.DoubleSide, glow: 1 })];
    const umbMeshes = umbGeos.map((g, i) => { const m = new THREE.InstancedMesh(g, umbMats[i], NW); m.count = 0; m.frustumCulled = false; root.add(m); return m; });
    const seedW = R() * 1e6 | 0;
    const initWalkers = () => {
      const r = rng(seedW), list = [];
      for (let i = 0; i < NW; i++) {
        const dir = r() < 0.5 ? 1 : -1;
        list.push({ x: dir * r.range(2.0, HW - 0.9) * (r() < 0.85 ? 1 : -1), z: r.range(Z1 + 5, Z0), v: r.range(0.95, 1.4) * dir, b: r.int(0, styles.length - 1), u: r() < 0.55 ? 0 : r.int(1, 3), ph: r() * 10, wait: r.range(0.3, 2.5), walk: 0 });
      }
      return list;
    };
    let walkers = initWalkers(), simT = 0;
    const stepWalkers = (t, dt) => {
      const green = walkGreen(t);
      for (const w of walkers) {
        let nz = w.z + w.v * dt;
        // stop at the kerb when the light is red
        if (!green) {
          if (w.v < 0 && w.z >= CURB_N + w.wait && nz < CURB_N + w.wait) nz = CURB_N + w.wait;
          if (w.v > 0 && w.z <= CURB_S - w.wait && nz > CURB_S - w.wait) nz = CURB_S - w.wait;
        }
        const moved = Math.abs(nz - w.z) > 1e-4;
        w.walk = moved ? w.walk + Math.abs(w.v) * dt * 1.8 : w.walk;
        w.moving = moved;
        w.z = nz;
        if (w.z < Z1 + 3) w.z = Z0 + 2; if (w.z > Z0 + 2) w.z = Z1 + 3;
      }
    };
    const simTo = (t) => {
      if (t < simT - 0.01 || t - simT > 2) { walkers = initWalkers(); simT = 0; }
      while (simT < t) { const d = Math.min(0.1, t - simT); stepWalkers(simT, d); simT += d; }
    };
    // taxis on the cross street (also simulated: they stop at the stop line when the pedestrians have green)
    const taxiG = (() => {
      const b = new Builder();
      b.add(boxB(4.5, 0.62, 1.7), '#ffffff', [0, 0.3, 0]); b.add(boxB(2.5, 0.58, 1.56), '#ffffff', [-0.15, 0.92, 0]);
      b.add(boxB(2.4, 0.46, 1.6), '#0a0c10', [-0.15, 0.98, 0]); b.add(boxB(0.42, 0.22, 0.24), '#f2e0a0', [-0.1, 1.6, 0]);
      b.add(boxB(0.12, 0.25, 1.72), '#d0d0d0', [2.25, 0.4, 0]); b.add(boxB(0.12, 0.25, 1.72), '#d0d0d0', [-2.25, 0.4, 0]);
      for (const sx of [-1.45, 1.45]) for (const sz of [-0.8, 0.8]) b.add(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12).rotateX(Math.PI / 2), '#111', [sx, 0.33, sz]);
      return b.build();
    })();
    const taxiCols = ['#1a1c22', '#e0b020', '#2a6a3a', '#c85a1a', '#1a1c22', '#e8e8e8'];
    const taxis = taxiCols.map((c, i) => {
      const g = new THREE.Group(), m = new THREE.Mesh(taxiG, stdMat({ vertexColors: true, roughness: 0.25, metalness: 0.3, glow: 1, color: new THREE.Color(c) })); g.add(m);
      const hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8, 6), toneMapped: false }), tm = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.2, 0.1), toneMapped: false });
      for (const z of [-0.6, 0.6]) { const hl = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.14), hm); hl.position.set(2.32, 0.55, z); hl.rotation.y = Math.PI / 2; g.add(hl); const tl = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.12), tm); tl.position.set(-2.32, 0.6, z); tl.rotation.y = -Math.PI / 2; g.add(tl); }
      root.add(g);
      return { g, dir: i % 2 ? 1 : -1, lane: i % 2 ? -1.9 : 1.9, x0: (i % 3) * 45 - 60, x: 0, v: 0 };
    });
    let taxiT = -1;
    const simTaxis = (t) => {
      // on a time jump re-simulate from the start (like the pedestrians), so a recording or a jump shows exactly what
      // continuous playback shows; a shorter warm-up let cars start mid-intersection and run the red light
      if (t < taxiT - 0.01 || t - taxiT > 2) { taxiT = 0; for (const c of taxis) { c.x = c.x0 * c.dir; c.v = 9; } }
      while (taxiT < t) {
        const d = Math.min(0.1, t - taxiT), stop = carPhase(taxiT) !== 0;
        for (const c of taxis) {
          // distance to the stop line ahead (cars drive along +x when dir>0)
          const line = -c.dir * (HW + 1.6), ahead = (line - c.x) * c.dir;
          let target = 9;
          if (stop && ahead > -0.5 && ahead < 25) target = Math.max(0, (ahead - 2.4) * 0.9);
          // keep distance to the car in front in the same lane
          for (const o of taxis) if (o !== c && o.dir === c.dir) { const gap = (o.x - c.x) * c.dir; if (gap > 0 && gap < 9) target = Math.min(target, Math.max(0, (gap - 6) * 1.2)); }
          c.v += clamp(target - c.v, -6 * d, 3 * d);
          c.x += c.v * c.dir * d;
          if (c.x * c.dir > 80) c.x = -80 * c.dir;
        }
        taxiT += d;
      }
    };

    // ---------- rain ----------
    const rain = particleField({ count: 7000, box: [26, 18, 26], kind: 'rain', color: '#c8d8ff', size: 0.012, intensity: 1.4, fall: 9, drift: 0.6, seed: R() * 1e4 | 0, opacity: 0.7 });
    const mist = particleField({ count: 300, box: [30, 12, 30], kind: 'motes', color: '#a0b0d0', size: 0.6, intensity: 0.08, drift: 0.8, fall: 0, seed: R() * 1e4 | 0, blending: THREE.AdditiveBlending });
    root.add(rain, mist);

    // ---------- camera ----------
    const pts = []; for (let i = 0; i <= 16; i++) { const z = Z0 + 4 - i * ((Z0 + 4 - (Z1 + 16)) / 16); pts.push([Math.sin(i * 0.9) * 0.45 * (Math.abs(z - CROSS) < 12 ? 0.2 : 1), 0, z]); }
    const path = new Path(pts); const L = path.length;
    const sAt = (z) => path.nearest(0, z).s;
    const sCurb = sAt(CURB_N + 1.3), sFar = sAt(CURB_S - 2);
    const keys = [[0, 0], [30, 10], [100, sCurb - 1.2], [108, sCurb], [138, sCurb + 0.05], [153, sFar], [255, L - 10], [282, L - 2], [300, L - 1]];
    const kz = konbiniZ ?? -20, sOfT = monotone(keys);
    const tOfS = (s) => { let a = 0, b = 300; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (sOfT(m) < s) a = m; else b = m; } return a; };
    const tK = tOfS(sAt(kz));
    const looks = [
      { t0: 2, t1: 26, at: [0, 6.6, 4], w: 0.55, ease: 6 },
      { t0: Math.min(tK - 12, 50), t1: Math.min(tK + 5, 62), at: () => new THREE.Vector3(-HW, 1.8, kz), w: 0.6, ease: 6 },
      { t0: 64, t1: 82, at: () => new THREE.Vector3(-HW, 12, rig.pos.z - 12), w: 0.5, ease: 5 },
      { t0: 84, t1: 100, at: () => new THREE.Vector3(HW, 9, rig.pos.z - 10), w: 0.45, ease: 5 },
      { t0: 108, t1: 120, at: () => new THREE.Vector3(-14, 1.2, CROSS + 1), w: 0.6, ease: 4 },
      { t0: 119, t1: 133, at: [-HW - 10, 14, CURB_S], w: 0.7, ease: 5 },
      { t0: 131, t1: 138, at: () => new THREE.Vector3(12, 1.2, CROSS - 1), w: 0.5, ease: 3 },
      { t0: 165, t1: 182, at: () => new THREE.Vector3(-HW, 13, rig.pos.z - 14), w: 0.5, ease: 5 },
      { t0: 188, t1: 202, at: () => new THREE.Vector3(HW, 1.6, rig.pos.z - 4), w: 0.45, ease: 4 },
      { t0: 208, t1: 226, at: () => new THREE.Vector3(HW, 10, rig.pos.z - 10), w: 0.45, ease: 5 },
      { t0: 258, t1: 305, at: [0, 19, Z1 - 7], w: 0.7, ease: 10 },
    ];
    var rig = new Rig(path, keys, looks, { height: 1.62, ahead: 8, pitch: 0.02, wander: 0.8 });

    const o = new THREE.Object3D();
    return {
      root, shadows: false, glow: { tex: gmap.tex, box: gmap.box, h: 3.0 }, fx: [rain, mist],
      update(t, dt, cam) {
        rig.apply(cam, t);
        simTo(t); simTaxis(t);
        const green = walkGreen(t), bl = blink(t), cp = carPhase(t);
        for (const p of pedLamps) { p.green.visible = green && !bl; p.red.visible = !green; }
        for (const cl of carLamps) cl.forEach((m, i) => { m.visible = i === cp; });
        // people
        const cnt = bodyMeshes.map((ps) => ps.map(() => 0)), uc = umbMeshes.map(() => 0);
        for (const w of walkers) {
          if (Math.abs(w.z - cam.position.z) > 70) continue;
          const ph = w.walk + w.ph, pose = w.moving ? [0, 1, 2, 1][Math.floor(ph * 2) % 4] : 1;
          const x = w.x + Math.sin(t * 0.2 + w.ph) * 0.15, bob = w.moving ? Math.abs(Math.sin(ph * Math.PI)) * 0.025 : 0;
          const ry = w.v > 0 ? 0 : Math.PI;
          o.position.set(x, bob, w.z); o.rotation.set(0, ry, 0); o.scale.setScalar(1); o.updateMatrix();
          bodyMeshes[w.b][pose].setMatrixAt(cnt[w.b][pose]++, o.matrix);
          const f = w.v > 0 ? 1 : -1;
          o.position.set(x + 0.2 * f, bob + 1.12, w.z + 0.28 * f); o.rotation.set(0.12 * f, 0, -0.08 * f); o.updateMatrix();
          umbMeshes[w.u].setMatrixAt(uc[w.u]++, o.matrix);
        }
        bodyMeshes.forEach((ps, i) => ps.forEach((m, j) => { m.count = cnt[i][j]; m.instanceMatrix.needsUpdate = true; }));
        umbMeshes.forEach((m, i) => { m.count = uc[i]; m.instanceMatrix.needsUpdate = true; });
        for (const c of taxis) { c.g.position.set(c.x, 0, CROSS + c.lane); c.g.rotation.y = c.dir > 0 ? 0 : Math.PI; }
        for (const sp of steam) { const u = (t * 0.25 + sp.userData.ph) % 1; sp.position.set(sp.userData.x + sp.userData.dx * u, 0.2 + u * 3.5, sp.userData.z + Math.sin(u * 4 + sp.userData.ph * 9) * 0.3); sp.scale.setScalar(0.6 + u * 2.2); sp.material.opacity = Math.sin(u * Math.PI) * 0.16; }
        const near = {
          crossing: clamp(1 - Math.abs(cam.position.z - CROSS) / 18, 0, 1) * (green ? 1 : 0),
          traffic: clamp(1 - Math.abs(cam.position.z - CROSS) / 30, 0, 1) * (cp === 0 ? 1 : 0.3),
          konbini: konbiniZ !== null ? clamp(1 - Math.abs(cam.position.z - konbiniZ) / 10, 0, 1) : 0,
          vending: vendZ.length ? clamp(1 - Math.min(...vendZ.map((v) => Math.abs(cam.position.z - v))) / 5, 0, 1) : 0,
        };
        return { speed: rig.speed, near, rain: 1 };
      },
      env(t) {
        return {
          sky: { top: '#0a0c18', hor: '#3a2a40', sunDir: new THREE.Vector3(0, -1, 0), sunCol: '#000', halo: 0, cloud: 0.9, cloudCol: '#2a2030', cloudLit: '#5a3a4a', haze: 0.6, skyMul: 1.4 },
          fog: { color: '#1e1a28', density: 0.014 },
          hemi: { sky: '#5a5a7a', ground: '#2a1a2a', i: 0.6 },
          sun: { dir: new THREE.Vector3(0, 1, 0), color: '#000', i: 0 },
          exposure: 1.25, bloom: 0.65, thresh: 0.85, rays: 0, sat: 1.15, contrast: 1.06, tint: [1.0, 0.98, 1.04], lift: [0.01, 0.008, 0.02], vign: 0.5,
          glowStr: 0.75, refl: { y: 0 }, rain: 1, wind: 0.5,
        };
      },
    };
  },
};
