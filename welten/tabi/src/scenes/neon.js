// 6 · 夢見通り – a neon street at night in the rain: stacked signs, glowing konbini and vending machines,
// clear umbrellas, taxis at the crossing, giant screens, and everything doubled in the wet asphalt.
import * as THREE from 'three';
import { Path, Builder, boxB, cylB, clamp, smooth, lerp, TAU, rng } from '../util.js';
import { stdMat, makeGlowMap } from '../mats.js';
import { Rig } from '../camera.js';
import { personGeo, umbrellaGeo, instanced } from '../props.js';
import { signTex, neonTex, windowsTex, posterTex, canvas, toTex, htext, vtext, GOTHIC, MINCHO } from '../textures.js';
import { particleField } from '../fx.js';
import { mergeGeometries } from '../util.js';

class Atlas {
  constructor(cols, rows, cw, ch) { this.cols = cols; this.rows = rows; [this.c, this.x] = canvas(cols * cw, rows * ch); this.cw = cw; this.ch = ch; this.n = 0; }
  add(tex) { const i = this.n++ % (this.cols * this.rows), cx = i % this.cols, cy = Math.floor(i / this.cols); this.x.drawImage(tex.image, cx * this.cw, cy * this.ch, this.cw, this.ch); tex.dispose(); return { u0: cx / this.cols, v0: 1 - (cy + 1) / this.rows, du: 1 / this.cols, dv: 1 / this.rows }; }
  tex() { return toTex(this.c, { aniso: 8 }); }
}
const remap = (g, c) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, c.u0 + uv.getX(i) * c.du, c.v0 + uv.getY(i) * c.dv); return g; };
const place = (g, p, ry = 0) => { g.rotateY(ry); g.translate(p[0], p[1], p[2]); return g; };

// shop interior seen through the glass
function storeTex(R, kind) {
  const [c, x] = canvas(512, 256);
  if (kind === 'konbini') {
    x.fillStyle = '#f6f8fa'; x.fillRect(0, 0, 512, 256);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 40; i++) { x.fillStyle = `hsl(${R() * 360},${50 + R() * 40}%,${45 + R() * 30}%)`; x.fillRect(i * 13 + 2, 60 + r * 48, 10, 30 + R() * 10); }
    x.fillStyle = '#e8ecf0'; for (let r = 0; r < 4; r++) x.fillRect(0, 98 + r * 48, 512, 6);
    x.fillStyle = '#2a9a5a'; x.fillRect(0, 0, 512, 18); x.fillStyle = '#2a6ab0'; x.fillRect(0, 18, 512, 12);
  } else if (kind === 'ramen') {
    x.fillStyle = '#f0c880'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#6a3a1a'; x.fillRect(0, 150, 512, 106);
    x.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { x.fillRect(20 + i * 82, 20, 66, 90); x.fillStyle = '#b01a10'; vtext(x, R.pick(['醤油', '味噌', '塩', '豚骨', '担々', '餃子']), 53 + i * 82, 28, 102, 34, MINCHO, '900'); x.fillStyle = '#fff'; }
  } else if (kind === 'game') {
    const g = x.createLinearGradient(0, 0, 512, 0); g.addColorStop(0, '#ff3a9a'); g.addColorStop(0.5, '#3a6aff'); g.addColorStop(1, '#ffda3a'); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    x.fillStyle = 'rgba(0,0,0,0.5)'; for (let i = 0; i < 8; i++) x.fillRect(10 + i * 63, 80, 50, 170);
    x.fillStyle = '#fff'; for (let i = 0; i < 8; i++) x.fillRect(16 + i * 63, 96, 38, 30);
  } else {
    x.fillStyle = '#fff4dc'; x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 30; i++) { x.fillStyle = `hsla(${R() * 60 + 10},60%,${40 + R() * 30}%,0.8)`; x.fillRect(R() * 512, 40 + R() * 200, 20 + R() * 40, 20 + R() * 40); }
  }
  return toTex(c);
}

export default {
  id: 'neon', audio: 'neon',
  title: { jp: '夢見通り', de: 'Neon im Regen', sub: 'Nachts in der Stadt', hanko: '夜' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const HW = 5.5, Z0 = 10, Z1 = -150, CROSS = -62, CW = 12; // half width, street ends, crossing z and width
    const lights = [];
    const sb = new Builder();
    const vSignA = new Atlas(16, 4, 128, 512), hSignA = new Atlas(4, 16, 512, 128), storeA = new Atlas(4, 8, 512, 256), winA = new Atlas(8, 1, 256, 512), adA = new Atlas(4, 4, 256, 192);
    const vSignG = [], hSignG = [], storeG = [], winG = [], adG = [], vendG = [];
    const words = ['カラオケ', '居酒屋', 'ラーメン', '焼肉', '寿司', 'ゲーム', '薬', 'カフェ', 'ホテル', '24時間', '漫画喫茶', '中華', '牛丼', 'バー', '麻雀', '占い', '古着', '映画館', '書店', 'たこ焼', '餃子', 'つけ麺', '焼鳥', 'スナック', 'ダーツ', '回転寿司', 'ホルモン', '天丼', 'お好み焼', '銀河', '夢', '月光', '桜', '星空', '歌', '酒場', '喫茶', '鉄板焼'];
    const latin = ['KARAOKE', 'HOTEL', 'BAR', 'GAME', 'CAFE', 'SUSHI', 'RAMEN', 'LIVE'];
    const neonCols = ['#ff2a7a', '#2af0ff', '#ffd02a', '#7a4aff', '#ff6a1a', '#3aff8a', '#ff3a3a', '#ffffff'];
    const signBg = [['#f4f0e6', '#c8141c'], ['#111', '#ffd020'], ['#c8141c', '#ffffff'], ['#f2d020', '#111'], ['#1a3a9a', '#ffffff'], ['#ffffff', '#1a3a9a'], ['#111', '#ff4a9a'], ['#2a8a4a', '#ffffff']];
    const ped = [];

    // ---------- buildings on both sides ----------
    let konbiniZ = null, vendZ = [];
    const facadeCols = ['#2a2a30', '#3a3632', '#4a4a50', '#5a5048', '#2e3440', '#6a6a70', '#3e3a44'];
    for (const k of [-1, 1]) {
      let z = Z0;
      while (z > Z1) {
        if (z < CROSS + CW / 2 && z > CROSS - CW / 2) { z = CROSS - CW / 2; continue; }
        const w = Math.min(R.range(6, 13), z - (z > CROSS ? CROSS + CW / 2 : Z1) + 0.01); if (w < 3) { z -= w + 0.1; continue; }
        const zc = z - w / 2, fx = k * HW, H = R.range(14, z < CROSS ? 48 : 30);
        sb.add(boxB(16, H, w - 0.1), R.pick(facadeCols), [fx + k * 8, 0, zc], [0, 0, 0], [1, 1, 1], { jitter: 0.05 });
        // window grid on the facade
        const wg = new THREE.PlaneGeometry(w - 0.8, H - 5); remap(wg, winA.add(windowsTex(R() * 1e5 | 0, { cols: Math.round(w / 1.6), rows: Math.round((H - 5) / 3), lit: R.range(0.3, 0.75), warm: R.chance(0.5) })));
        winG.push(place(wg, [fx - k * 0.02, 4.5 + (H - 5) / 2, zc], -k * Math.PI / 2));
        // ground floor storefront
        const kind = !konbiniZ && k < 0 && z < -10 ? 'konbini' : R.pick(['ramen', 'game', 'shop', 'shop', 'ramen']);
        const st = new THREE.PlaneGeometry(w - 1.0, 2.6); remap(st, storeA.add(storeTex(R, kind)));
        storeG.push(place(st, [fx - k * 0.03, 1.4, zc], -k * Math.PI / 2));
        sb.add(boxB(0.3, 0.6, w), '#1a1a1e', [fx - k * 0.1, 2.75, zc]);
        const sc = kind === 'konbini' ? [0.85, 0.95, 1.0] : kind === 'game' ? [1, 0.4, 0.8] : [1, 0.75, 0.45];
        lights.push({ x: fx - k * 1.0, z: zc - w * 0.25, r: 3.0, color: sc, i: kind === 'konbini' ? 2.2 : 1.3 }, { x: fx - k * 1.0, z: zc + w * 0.25, r: 3.0, color: sc, i: kind === 'konbini' ? 2.2 : 1.3 });
        if (kind === 'konbini') {
          konbiniZ = zc;
          const band = new THREE.PlaneGeometry(w - 0.4, 0.55); remap(band, hSignA.add(signTex('コンビニ　24H', { w: 512, h: 128, bg: '#ffffff', fg: '#2a9a5a', vertical: false })));
          hSignG.push(place(band, [fx - k * 0.27, 3.05, zc], -k * Math.PI / 2));
        } else if (R.chance(0.8)) {
          const band = new THREE.PlaneGeometry(w - 0.6, 0.55); const sc2 = R.pick(signBg); remap(band, hSignA.add(signTex(R.pick(words), { w: 512, h: 128, bg: sc2[0], fg: sc2[1], vertical: false })));
          hSignG.push(place(band, [fx - k * 0.27, 3.05, zc], -k * Math.PI / 2));
        }
        // vending machines in front of some buildings
        if (R.chance(0.35)) { const vz = zc + R.range(-w / 3, w / 3); for (let j = 0; j < R.int(1, 3); j++) { const vzz = vz + j * 1.05; vendZ.push(vzz); sb.add(boxB(0.75, 1.85, 1.0), R.pick(['#e83020', '#2a5ad0', '#f4f4f4', '#30a040']), [fx - k * 0.45, 0, vzz]); const f = new THREE.PlaneGeometry(0.85, 1.25); vendG.push(place(f, [fx - k * 0.84, 1.05, vzz], -k * Math.PI / 2)); lights.push({ x: fx - k * 1.2, z: vzz, r: 1.6, color: [0.85, 0.95, 1], i: 1.2 }); } }
        // vertical stacks of backlit signs on the building edge
        const ns = R.int(0, Math.min(8, Math.floor((H - 5) / 2.2)));
        const sz = zc + (R.chance(0.5) ? 1 : -1) * (w / 2 - 0.6);
        for (let j = 0; j < ns; j++) {
          const sh = R.range(1.6, 2.4), y = 4 + j * 2.4, c2 = R.pick(signBg);
          const g = new THREE.BoxGeometry(0.22, sh, 0.9); remap(g, vSignA.add(signTex(R.pick(words), { bg: c2[0], fg: c2[1], border: R.chance(0.4) ? c2[1] : null })));
          vSignG.push(place(g, [fx - k * 0.75, y + sh / 2, sz]));
          lights.push({ x: fx - k * 1.2, z: sz, r: 2.0, color: new THREE.Color(c2[0]).toArray().map((v) => v * 0.6 + 0.2), i: 0.35 });
        }
        // a big vertical neon on taller buildings
        if (H > 20 && R.chance(0.6)) {
          const col = R.pick(neonCols), nh = R.range(6, 11);
          const g = new THREE.BoxGeometry(0.25, nh, 1.4); remap(g, vSignA.add(neonTex(R.pick(words), { w: 128, h: 512, color: col, vertical: true })));
          vSignG.push(place(g, [fx - k * 0.9, R.range(9, H - nh - 1) + nh / 2, zc - (sz - zc) * 0.8]));
          lights.push({ x: fx - k * 2, z: zc, r: 4, color: new THREE.Color(col).toArray(), i: 0.6 });
        }
        // horizontal neon / billboard high up
        if (R.chance(0.45)) {
          const col = R.pick(neonCols), g = new THREE.PlaneGeometry(Math.min(w - 1, 7), 1.6);
          remap(g, hSignA.add(neonTex(R.chance(0.3) ? R.pick(latin) : R.pick(words), { color: col })));
          hSignG.push(place(g, [fx - k * 0.06, R.range(7, Math.max(8, H - 3)), zc], -k * Math.PI / 2));
        }
        if (H > 22 && R.chance(0.5)) {
          const g = new THREE.PlaneGeometry(w * 0.8, w * 0.55); remap(g, adA.add(posterTex(R() * 1e5 | 0, R.pick(['新作', '夏フェス', '限定', '発売中', 'ライブ', '東京']), { w: 256, h: 192 })));
          adG.push(place(g, [fx - k * 0.08, H - w * 0.4 - 1, zc], -k * Math.PI / 2));
        }
        z -= w;
      }
    }
    // ---------- ground: wet asphalt, crossing, sidewalks ----------
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, Z0 - Z1 + 80).rotateX(-Math.PI / 2), stdMat({ vertexColors: false, color: '#2a2a2e', roughness: 0.5, refl: 0.9, reflRough: 0.02, wet: 0.95, rainRipple: 1, detail: 0.4, detailScale: 2, glow: 1 }));
    floor.position.set(0, 0, (Z0 + Z1) / 2); floor.userData.mirror = true; root.add(floor);
    for (let x = -HW; x < HW; x += 1.0) sb.add(boxB(0.5, 0.012, 3.2), '#bdbdbd', [x + 0.25, 0, CROSS + CW / 2 - 1.8]);
    for (let x = -HW; x < HW; x += 1.0) sb.add(boxB(0.5, 0.012, 3.2), '#bdbdbd', [x + 0.25, 0, CROSS - CW / 2 + 1.8]);
    // the cross street, its far buildings
    for (const k of [-1, 1]) for (const side of [-1, 1]) for (let x = HW + 1; x < 90;) {
      const bw = R.range(7, 12), H = R.range(15, 42), cx = k * (x + bw / 2), fz = CROSS + side * (CW / 2 + 0.5), ry = side > 0 ? Math.PI : 0;
      sb.add(boxB(bw - 0.1, H, 12), R.pick(facadeCols), [cx, 0, fz + side * 6], [0, 0, 0], [1, 1, 1], { jitter: 0.05 });
      const wg = new THREE.PlaneGeometry(bw - 0.8, H - 5); remap(wg, winA.add(windowsTex(R() * 1e5 | 0, { cols: Math.round(bw / 1.6), rows: Math.round((H - 5) / 3), lit: R.range(0.35, 0.7), warm: R.chance(0.5) })));
      winG.push(place(wg, [cx, 4.5 + (H - 5) / 2, fz - side * 0.02], ry));
      const st = new THREE.PlaneGeometry(bw - 1, 2.6); remap(st, storeA.add(storeTex(R, R.pick(['ramen', 'game', 'shop']))));
      storeG.push(place(st, [cx, 1.4, fz - side * 0.03], ry));
      const sc2 = R.pick(signBg), band = new THREE.PlaneGeometry(bw - 0.8, 0.55); remap(band, hSignA.add(signTex(R.pick(words), { w: 512, h: 128, bg: sc2[0], fg: sc2[1], vertical: false })));
      hSignG.push(place(band, [cx, 3.05, fz - side * 0.05], ry));
      if (x < 40) { const col = R.pick(neonCols), g = new THREE.PlaneGeometry(Math.min(bw - 1, 7), 1.6); remap(g, hSignA.add(neonTex(R.chance(0.3) ? R.pick(latin) : R.pick(words), { color: col }))); hSignG.push(place(g, [cx, R.range(6, Math.min(H - 2, 14)), fz - side * 0.06], ry)); }
      if (x < 40) { const ns = R.int(2, 6), sx = cx + (R.chance(0.5) ? 1 : -1) * (bw / 2 - 0.6); for (let j = 0; j < ns; j++) { const sh = R.range(1.6, 2.4), c2 = R.pick(signBg); const g = new THREE.BoxGeometry(0.9, sh, 0.22); remap(g, vSignA.add(signTex(R.pick(words), { bg: c2[0], fg: c2[1] }))); vSignG.push(place(g, [sx, 4 + j * 2.4 + sh / 2, fz - side * 0.75])); } }
      lights.push({ x: cx, z: fz - side * 1.2, r: 3.5, color: [1, 0.75, 0.5], i: 1.2 });
      x += bw;
    }
    // street lamps along the cross street
    for (let x = -60; x <= 60; x += 15) for (const side of [-1, 1]) { const z = CROSS + side * (CW / 2 - 0.4); sb.add(cylB(0.07, 0.09, 6, 8), '#4a4a4a', [x, 0, z]); const l = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 4), toneMapped: false })); l.position.set(x, 6, z - side * 0.3); root.add(l); lights.push({ x, z: z - side * 1.5, r: 5, color: [1, 0.9, 0.8], i: 1.0 }); }
    // traffic and pedestrian lights at the crossing
    const pedLamps = [];
    for (const k of [-1, 1]) for (const zz of [CROSS + CW / 2 - 0.5, CROSS - CW / 2 + 0.5]) {
      sb.add(cylB(0.08, 0.08, 4.2, 8), '#5a5a5a', [k * (HW - 0.4), 0, zz]);
      sb.add(boxB(0.4, 0.9, 0.25), '#2a2a2a', [k * (HW - 0.4), 2.4, zz]);
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.5, 2.0), toneMapped: false }));
      lamp.position.set(k * (HW - 0.4), 2.6, zz + (zz > CROSS ? -0.13 : 0.13)); lamp.rotation.y = zz > CROSS ? Math.PI : 0; root.add(lamp); pedLamps.push(lamp);
    }
    // overhead wires
    {
      const wb = new Builder();
      for (let z = Z0; z > Z1; z -= R.range(8, 16)) for (let j = 0; j < R.int(1, 3); j++) {
        const a = new THREE.Vector3(-HW, R.range(7, 10), z), b = new THREE.Vector3(HW, R.range(7, 10), z + R.range(-3, 3));
        let prev = a; for (let i = 1; i <= 8; i++) { const u = i / 8, p = a.clone().lerp(b, u); p.y -= 0.7 * 4 * u * (1 - u); const len = prev.distanceTo(p), g = new THREE.CylinderGeometry(0.015, 0.015, len, 3); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().sub(prev).normalize())); g.translate(prev.x, prev.y, prev.z); wb.add(g, '#080808'); prev = p; }
      }
      root.add(new THREE.Mesh(wb.build(), stdMat({ roughness: 0.8 })));
    }
    // the gate over the street entrance
    {
      const gb = new Builder();
      for (const k of [-1, 1]) gb.add(cylB(0.25, 0.25, 7.5, 12), '#8a1a14', [k * (HW - 0.6), 0, 4]);
      gb.add(boxB(HW * 2 + 0.4, 0.4, 0.5), '#8a1a14', [0, 7.4, 4]);
      const gm = new THREE.Mesh(gb.build(), stdMat({ roughness: 0.4, glow: 1 })); root.add(gm);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(HW * 1.7, 1.5), new THREE.MeshBasicMaterial({ map: neonTex('夢見通り', { w: 1024, h: 192, color: '#ff3a4a', frame: true }), color: new THREE.Color(2.2, 2.2, 2.2), toneMapped: false, side: THREE.DoubleSide }));
      sign.position.set(0, 6.4, 4.0); root.add(sign);
      // bulbs along the gate
      const bb = new Builder(); for (let x = -HW + 0.6; x <= HW - 0.6; x += 0.35) bb.add(new THREE.SphereGeometry(0.06, 6, 4), '#fff', [x, 7.3, 3.72]);
      root.add(new THREE.Mesh(bb.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.5, 2.5), toneMapped: false })));
      lights.push({ x: 0, z: 3.5, r: 4, color: [1, 0.3, 0.3], i: 1.2 });
    }
    // a giant screen at the end of the street
    const screenMat = new THREE.ShaderMaterial({
      uniforms: { uTime: ctx.U.uTime }, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        void main(){ vec2 p = vUv * vec2(1.6, 1.0); float t = uTime * 0.25;
          float a = sin(p.x * 3.0 + t) + sin(p.y * 4.0 - t * 1.3) + sin((p.x + p.y) * 2.5 + t * 0.7);
          vec3 c = 0.5 + 0.5 * cos(a + vec3(0.0, 2.0, 4.0) + t);
          // a koi silhouette swimming across
          vec2 q = vUv - vec2(fract(t * 0.15) * 1.4 - 0.2, 0.5 + sin(t) * 0.15); q.x *= 2.0;
          float koi = smoothstep(0.08, 0.06, length(q * vec2(0.6, 2.0)));
          c = mix(c, vec3(1.0, 0.95, 0.9), koi);
          float scan = 0.9 + 0.1 * sin(vUv.y * 400.0);
          gl_FragColor = vec4(c * 2.2 * scan, 1.0); }`,
    });
    for (const [x, z, w, h, ry] of [[-HW - 0.1, Z1 + 12, 14, 8, Math.PI / 2], [HW + 0.1, Z1 + 30, 10, 6, -Math.PI / 2]]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMat); s.position.set(x, 16, z); s.rotation.y = ry; root.add(s); lights.push({ x: x * 0.6, z, r: 6, color: [0.6, 0.5, 1], i: 0.8 }); }
    // end of the street: a tall building with a screen facing us
    sb.add(boxB(60, 55, 10), '#2a2a32', [0, 0, Z1 - 12]);
    { const s = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), screenMat); s.position.set(0, 20, Z1 - 6.9); root.add(s); const wg = new THREE.PlaneGeometry(50, 40); remap(wg, winA.add(windowsTex(R() * 1e5 | 0, { cols: 14, rows: 14, lit: 0.5 }))); winG.push(place(wg, [0, 27, Z1 - 6.95])); }

    // ---------- assemble ----------
    const stat = new THREE.Mesh(sb.build(), stdMat({ roughness: 0.8, detail: 0.3, detailScale: 1.5, glow: 1 })); root.add(stat);
    const mk = (geos, tex, k) => { if (!geos.length) return; root.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(k, k, k), toneMapped: false }))); };
    mk(vSignG, vSignA.tex(), 1.7); mk(hSignG, hSignA.tex(), 1.9); mk(storeG, storeA.tex(), 1.15); mk(winG, winA.tex(), 1.1); mk(adG, adA.tex(), 1.6);
    if (vendG.length) { const vt = storeTex(R, 'konbini'); root.add(new THREE.Mesh(mergeGeometries(vendG), new THREE.MeshBasicMaterial({ map: vt, color: new THREE.Color(1.8, 1.8, 1.9), toneMapped: false }))); }
    const gmap = makeGlowMap(lights, -30, Z1 - 30, 30, Z0 + 20, 0.25);

    // ---------- pedestrians with umbrellas ----------
    const bodies = [personGeo(R, { coat: '#1e2028' }), personGeo(R, { coat: '#3a3a44', pants: '#222' }), personGeo(R, { coat: '#5a4a3a' }), personGeo(R, { coat: '#6a1e24' })];
    const umb = [umbrellaGeo({ color: '#dfe6ea', clear: true }), umbrellaGeo({ color: '#1a1a1e' }), umbrellaGeo({ color: '#2a3a7a' })];
    const walkers = [];
    for (let i = 0; i < 46; i++) walkers.push({ x: (R.chance(0.5) ? 1 : -1) * R.range(2.1, HW - 0.8), z: R.range(Z1 + 5, Z0), v: R.range(0.9, 1.4) * (R.chance(0.5) ? 1 : -1), b: R.int(0, 3), u: R.int(0, 2), ph: R() * 10, lane: R.range(-0.5, 0.5) });
    const bodyMeshes = bodies.map((g) => { const m = new THREE.InstancedMesh(g, stdMat({ roughness: 0.6, glow: 1 }), 46); m.count = 0; m.frustumCulled = false; root.add(m); return m; });
    const umbMats = [stdMat({ vertexColors: true, transparent: true, opacity: 0.55, roughness: 0.15, side: THREE.DoubleSide, glow: 1 }), stdMat({ roughness: 0.35, side: THREE.DoubleSide, glow: 1 }), stdMat({ roughness: 0.35, side: THREE.DoubleSide, glow: 1 })];
    const umbMeshes = umb.map((g, i) => { const m = new THREE.InstancedMesh(g, umbMats[i], 46); m.count = 0; m.frustumCulled = false; root.add(m); return m; });
    // taxis on the cross street
    const taxiG = (() => { const b = new Builder(); b.add(boxB(4.4, 0.75, 1.7), '#1e2a3a', [0, 0.3, 0]); b.add(boxB(2.4, 0.6, 1.55), '#1e2a3a', [-0.2, 1.05, 0]); b.add(boxB(2.3, 0.5, 1.58), '#0a0c10', [-0.2, 1.1, 0]); b.add(boxB(0.5, 0.25, 0.3), '#f2d060', [-0.2, 1.65, 0]); for (const sx of [-1.4, 1.4]) for (const sz of [-0.8, 0.8]) b.add(new THREE.CylinderGeometry(0.33, 0.33, 0.25, 12).rotateX(Math.PI / 2), '#111', [sx, 0.33, sz]); return b.build(); })();
    const taxis = [0, 1, 2].map((i) => { const g = new THREE.Group(); const m = new THREE.Mesh(taxiG, stdMat({ roughness: 0.25, metalness: 0.4, glow: 1 })); g.add(m); const hl = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 7, 5), toneMapped: false })); hl.position.set(2.21, 0.6, 0.6); hl.rotation.y = Math.PI / 2; g.add(hl); const hl2 = hl.clone(); hl2.position.z = -0.6; g.add(hl2); const tl = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.2, 0.1), toneMapped: false })); tl.position.set(-2.21, 0.65, 0.6); tl.rotation.y = -Math.PI / 2; g.add(tl); const tl2 = tl.clone(); tl2.position.z = -0.6; g.add(tl2); root.add(g); return { g, ph: i * 7.3, dir: i % 2 ? 1 : -1, lane: i % 2 ? -2 : 2 }; });

    // ---------- rain ----------
    const rain = particleField({ count: 7000, box: [26, 18, 26], kind: 'rain', color: '#c8d8ff', size: 0.012, intensity: 1.4, fall: 9, drift: 0.6, seed: R() * 1e4 | 0, opacity: 0.7 });
    const mist = particleField({ count: 300, box: [30, 12, 30], kind: 'motes', color: '#a0b0d0', size: 0.6, intensity: 0.08, drift: 0.8, fall: 0, seed: R() * 1e4 | 0, blending: THREE.AdditiveBlending });
    root.add(rain, mist);

    // ---------- camera ----------
    const pts = []; for (let i = 0; i <= 14; i++) { const z = Z0 + 4 - i * ((Z0 + 4 - (Z1 + 16)) / 14); pts.push([Math.sin(i * 0.9) * 0.5, 0, z]); }
    const path = new Path(pts); const L = path.length;
    const sCross = path.nearest(0, CROSS + CW / 2 + 1).s;
    const keys = [[0, 0], [30, 10], [110, sCross - 1], [150, sCross], [168, sCross + 8], [255, L - 10], [282, L - 2], [300, L - 1]];
    const looks = [
      { t0: 2, t1: 26, at: [0, 6.6, 4], w: 0.55, ease: 6 },
      { t0: 40, t1: 58, at: (t) => new THREE.Vector3(-HW, 12, rig.pos.z - 12), w: 0.5, ease: 5 },
      { t0: 66, t1: 86, at: (t) => new THREE.Vector3(HW, 9, rig.pos.z - 10), w: 0.5, ease: 5 },
      { t0: 112, t1: 150, at: (t) => new THREE.Vector3(Math.sin(t * 0.06) * 12, 4, CROSS - 4), w: 0.55, ease: 8 },
      { t0: 180, t1: 200, at: (t) => new THREE.Vector3(-HW, 14, rig.pos.z - 14), w: 0.5, ease: 5 },
      { t0: 205, t1: 225, at: (t) => new THREE.Vector3(HW, 10, rig.pos.z - 10), w: 0.45, ease: 5 },
      { t0: 262, t1: 305, at: [0, 20, Z1 - 7], w: 0.7, ease: 10 },
    ];
    var rig = new Rig(path, keys, looks, { height: 1.62, ahead: 8, pitch: 0.02, wander: 0.9 });

    return {
      root, shadows: false, glow: { tex: gmap.tex, box: gmap.box, h: 3.0 }, fx: [rain, mist],
      update(t, dt, cam) {
        rig.apply(cam, t);
        // pedestrians stop at the crossing when the light is red for them (we ignore that – it is always green here)
        const o = new THREE.Object3D(), cnt = [0, 0, 0, 0], uc = [0, 0, 0];
        for (const w of walkers) {
          const span = Z0 - Z1 - 5; let z = ((w.z - Z1 - 5 + w.v * t) % span + span) % span + Z1 + 5;
          const x = w.x + Math.sin(t * 0.2 + w.ph) * 0.3, bob = Math.abs(Math.sin(t * 5.5 * Math.abs(w.v) + w.ph)) * 0.03;
          o.position.set(x, bob, z); o.rotation.set(0, w.v > 0 ? 0 : Math.PI, Math.sin(t * 5.5 + w.ph) * 0.02); o.scale.setScalar(1); o.updateMatrix();
          bodyMeshes[w.b].setMatrixAt(cnt[w.b]++, o.matrix);
          o.position.set(x + 0.15, bob + 1.05, z); o.rotation.set(w.v > 0 ? -0.15 : 0.15, 0, 0.1); o.updateMatrix();
          umbMeshes[w.u].setMatrixAt(uc[w.u]++, o.matrix);
        }
        bodyMeshes.forEach((m, i) => { m.count = cnt[i]; m.instanceMatrix.needsUpdate = true; });
        umbMeshes.forEach((m, i) => { m.count = uc[i]; m.instanceMatrix.needsUpdate = true; });
        for (const tx of taxis) { const u = ((t + tx.ph) % 22) / 22; tx.g.position.set(tx.dir * lerp(-70, 70, u), 0, CROSS + tx.lane); tx.g.rotation.y = tx.dir > 0 ? 0 : Math.PI; }
        const near = { crossing: clamp(1 - Math.abs(cam.position.z - CROSS) / 18, 0, 1), konbini: konbiniZ !== null ? clamp(1 - Math.abs(cam.position.z - konbiniZ) / 10, 0, 1) : 0, vending: vendZ.length ? clamp(1 - Math.min(...vendZ.map((v) => Math.abs(cam.position.z - v))) / 5, 0, 1) : 0 };
        return { speed: rig.speed, near, rain: 1 };
      },
      env(t) {
        return {
          sky: { top: '#0a0c18', hor: '#3a2a40', sunDir: new THREE.Vector3(0, -1, 0), sunCol: '#000', halo: 0, cloud: 0.9, cloudCol: '#2a2030', cloudLit: '#5a3a4a', haze: 0.6, skyMul: 1.4 },
          fog: { color: '#1c1826', density: 0.016 },
          hemi: { sky: '#4a4a6a', ground: '#2a1a2a', i: 0.5 },
          sun: { dir: new THREE.Vector3(0, 1, 0), color: '#000', i: 0 },
          exposure: 1.25, bloom: 0.65, thresh: 0.85, rays: 0, sat: 1.15, contrast: 1.06, tint: [1.0, 0.98, 1.04], lift: [0.01, 0.008, 0.02], vign: 0.5,
          glowStr: 0.7, refl: { y: 0 }, rain: 1, wind: 0.5,
        };
      },
    };
  },
};
