// 5 · 横丁 – a narrow alley of tiny izakaya at dusk: red paper lanterns, noren curtains, smoke from the grills,
// tangled wires overhead, wet ground, and at the end a train rumbling over the elevated tracks.
import * as THREE from 'three';
import { Path, Builder, boxB, cylB, clamp, smooth, lerp, TAU, rng } from '../util.js';
import { stdMat, makeGlowMap } from '../mats.js';
import { Rig } from '../camera.js';
import { instanced, roofInto } from '../props.js';
import { personParts, Crowd } from '../people.js';
import { chochinTex, norenTex, signTex, shelfTex, windowsTex, smokeTex, glowTex, canvas, toTex, GOTHIC, MINCHO } from '../textures.js';
import { particleField } from '../fx.js';
import { mergeGeometries } from '../util.js';

// a texture atlas: draw cells from canvases, remap geometry uvs into them
class Atlas {
  constructor(cols, rows, cw, ch) { this.cols = cols; this.rows = rows; [this.c, this.x] = canvas(cols * cw, rows * ch); this.cw = cw; this.ch = ch; this.n = 0; }
  add(tex) { const i = this.n++ % (this.cols * this.rows), cx = i % this.cols, cy = Math.floor(i / this.cols); this.x.drawImage(tex.image, cx * this.cw, cy * this.ch, this.cw, this.ch); tex.dispose(); return { u0: cx / this.cols, v0: 1 - (cy + 1) / this.rows, du: 1 / this.cols, dv: 1 / this.rows }; }
  tex() { return toTex(this.c, { aniso: 8 }); }
}
function remap(g, cell) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, cell.u0 + uv.getX(i) * cell.du, cell.v0 + uv.getY(i) * cell.dv); return g; }
function place(g, pos, ry = 0) { g.rotateY(ry); g.translate(pos[0], pos[1], pos[2]); return g; }

export default {
  id: 'alley', audio: 'alley',
  title: { jp: '思い出横丁', de: 'Die Gasse der Erinnerungen', sub: 'Abends, wenn die Laternen angehen', hanko: '宵' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const W = 1.35, Z0 = 4, Z1 = -112, BRIDGE = -117;
    const lights = [];
    const sb = new Builder();                 // static vertex-coloured geometry
    const ub = new Builder();                 // upper floors (procedural windows)
    const signA = new Atlas(16, 4, 128, 512), lanA = new Atlas(8, 8, 256, 256), norA = new Atlas(5, 8, 384, 256), shelfA = new Atlas(4, 8, 512, 256);
    const signG = [], lanG = [], norG = [], shelfG = [], winG = [];
    const people = [], cooks = [];
    const grills = [];
    const lanternWords = ['焼鳥', '酒', 'おでん', '居酒屋', 'やきとり', '大衆酒場', '串焼', 'もつ焼', '生ビール', '炉端', '酒処', '赤ちょうちん'];
    const shopNames = ['鳥貴', 'ささや', 'みつ', '花子', '大吉', '朝日屋', '一番', 'きよし', '竹の家', 'ふくろう', '日の出', 'まるや', '藤', '桃太郎', '松竹', '小町'];
    const signWords = ['焼鳥', 'ラーメン', '餃子', '寿司', '天ぷら', 'うどん', '定食', '居酒屋', '立ち飲み', 'スナック', '喫茶', 'もつ煮込み', '炭火焼', '中華そば', '酒場'];
    const lanColors = [['#d02a1a', '#1a0d08'], ['#d02a1a', '#1a0d08'], ['#e8dcc0', '#1a1410'], ['#c8241a', '#f4e8c8'], ['#e0b040', '#2a1008']];
    const bodyCols = ['#4a3a2c', '#5a4632', '#3a3430', '#6a6258', '#5c5048', '#40382e', '#7a6e60', '#8a8478', '#6e5a4a', '#5a6066', '#7a4a36'];

    // ---------- shops along both sides ----------
    let grillPos = null;
    for (const k of [-1, 1]) {
      let z = Z0;
      while (z > Z1 + 2) {
        const w = R.range(2.4, 4.0), zc = z - w / 2, fx = k * W; // facade plane x
        const H = R.range(5.4, 7.2), col = R.pick(bodyCols);
        // upper floors above the open shop, back and party walls of the shop itself
        ub.add(boxB(5, H - 2.5, w - 0.05), col, [fx + k * 2.5, 2.5, zc], [0, 0, 0], [1, 1, 1], { jitter: 0.08 });
        if (R.chance(0.5)) ub.add(boxB(0.06, H - 2.6, 0.08), '#2a2a2a', [fx - k * 0.03, 2.55, zc + w / 2 - 0.2]); // drain pipe
        ub.add(boxB(0.12, 0.12, w - 0.05), '#2a2420', [fx - k * 0.04, H - 0.12, zc]);
        sb.add(boxB(0.1, 2.5, w - 0.05), '#4a3a2a', [fx + k * 2.45, 0, zc]);
        for (const e of [-1, 1]) sb.add(boxB(2.4, 2.5, 0.1), '#5a4530', [fx + k * 1.2, 0, zc + e * (w / 2 - 0.05)]);
        lights.push({ x: fx + k * 1.4, z: zc, r: 2.2, color: [1.0, 0.72, 0.42], i: 1.5 });
        // ground floor: side posts, lintel, eave
        sb.add(boxB(0.16, 2.3, 0.16), '#2a2018', [fx + k * 0.05, 0, zc - w / 2 + 0.1]); sb.add(boxB(0.16, 2.3, 0.16), '#2a2018', [fx + k * 0.05, 0, zc + w / 2 - 0.1]);
        sb.add(boxB(0.3, 0.5, w), '#2e241a', [fx + k * 0.05, 2.25, zc]);
        sb.add(boxB(0.7, 0.05, w), R.pick(['#5a5a5a', '#6a4a2a', '#3a4a5a']), [fx - k * 0.25, 2.62, zc], [0, 0, k * 0.25]);
        // interior: recessed room with counter, stools, back shelves
        const depth = 2.4;
        sb.add(boxB(depth, 0.05, w - 0.3), '#3a2a1c', [fx + k * depth / 2, 0.01, zc]);
        sb.add(boxB(depth, 0.05, w - 0.3), '#2a2018', [fx + k * depth / 2, 2.25, zc]);
        sb.add(boxB(0.5, 1.0, w - 0.4), '#7a5a3a', [fx + k * 1.6, 0, zc]);
        sb.add(boxB(0.6, 0.06, w - 0.35), '#b08a5a', [fx + k * 1.6, 1.0, zc]);
        for (let j = 0; j < Math.floor(w / 0.7); j++) sb.add(cylB(0.15, 0.13, 0.65, 8), '#6a2a1a', [fx + k * 1.05, 0, zc - w / 2 + 0.5 + j * 0.7]);
        const sh = new THREE.PlaneGeometry(w - 0.4, 2.0); remap(sh, shelfA.add(shelfTex(R() * 1e4 | 0)));
        shelfG.push(place(sh, [fx + k * (depth - 0.02), 1.15, zc], -k * Math.PI / 2));
        // customers at the counter (seen from behind)
        const n = R.int(0, Math.floor(w / 0.8));
        if (R.chance(0.8)) cooks.push({ x: fx + k * 2.08, z: zc + R.range(-w / 4, w / 4), ry: k > 0 ? -Math.PI / 2 : Math.PI / 2 });
        for (let j = 0; j < n; j++) people.push({ x: fx + k * 1.15, y: 0.18, z: zc - w / 2 + 0.5 + j * 0.75 + R.range(-0.1, 0.1), ry: (k > 0 ? Math.PI / 2 : -Math.PI / 2) + R.range(-0.25, 0.25), s: R.range(0.95, 1.05), v: R.int(0, 5) });
        lights.push({ x: fx + k * 0.3, z: zc, r: 2.0, color: [1.0, 0.6, 0.3], i: 1.3 });
        // noren across the door opening
        const nw = Math.min(w - 0.5, 2.2), nor = new THREE.PlaneGeometry(nw, 0.62);
        const nc = R.pick([['#1d2a4a', '#efe8dc'], ['#efe8dc', '#1d2a4a'], ['#7a1a14', '#f4ecd8'], ['#2a2a2a', '#f4ecd8'], ['#3a5a3a', '#f4ecd8']]);
        remap(nor, norA.add(norenTex(R.pick(shopNames).padEnd(3, '屋'), { bg: nc[0], fg: nc[1], panels: 3 })));
        norG.push(place(nor, [fx + k * 0.12, 1.93, zc], -k * Math.PI / 2));
        // paper lanterns hanging at the eave
        const nl = w > 3 ? 2 : 1;
        for (let j = 0; j < nl; j++) {
          const lz = zc + (nl === 2 ? (j ? 1 : -1) * w * 0.3 : (R() < 0.5 ? 1 : -1) * w * 0.3);
          const big = R.chance(0.3), s = big ? 1.4 : 1;
          const pts = []; for (let i = 0; i <= 12; i++) { const v = i / 12; pts.push(new THREE.Vector2(0.2 * s * Math.pow(Math.sin(v * Math.PI), 0.55) + 0.03, (v - 0.5) * 0.62 * s)); }
          const lg = new THREE.LatheGeometry(pts, 18); lg.rotateY(-Math.PI / 2);
          const cl = R.pick(lanColors); remap(lg, lanA.add(chochinTex(R.pick(lanternWords), { bg: cl[0], fg: cl[1] })));
          const ly = 2.05 - (big ? 0.15 : 0);
          lanG.push(place(lg, [fx - k * 0.35, ly, lz], k > 0 ? 0 : Math.PI));
          sb.add(cylB(0.12 * s, 0.12 * s, 0.06, 10), '#151210', [fx - k * 0.35, ly + 0.31 * s, lz]); sb.add(cylB(0.12 * s, 0.12 * s, 0.06, 10), '#151210', [fx - k * 0.35, ly - 0.37 * s, lz]);
          sb.add(cylB(0.008, 0.008, 2.6 - ly - 0.3 * s, 4), '#111', [fx - k * 0.35, ly + 0.3 * s, lz]);
          lights.push({ x: fx - k * 0.35, z: lz, r: 1.8, color: cl[0] === '#e8dcc0' ? [1, 0.8, 0.55] : [1, 0.3, 0.12], i: 2.4 });
        }
        // vertical lit signboard sticking out over the alley, on the upper floor
        if (R.chance(0.75)) {
          const sw = R.pick(signWords), scol = R.pick([['#f4f0e6', '#b0141c'], ['#f4f0e6', '#111'], ['#c8141c', '#fff'], ['#f2d020', '#111'], ['#1a3a8a', '#fff'], ['#111', '#f4c020']]);
          const sz = zc + R.range(-w * 0.3, w * 0.3), sh2 = R.range(1.3, 2.2), sy = R.range(2.9, 3.6);
          const g1 = new THREE.BoxGeometry(0.14, sh2, 0.42); const cell = signA.add(signTex(sw, { bg: scol[0], fg: scol[1], border: R.chance(0.5) ? scol[1] : null }));
          remap(g1, cell); signG.push(place(g1, [fx - k * 0.32, sy + sh2 / 2, sz]));
          sb.add(boxB(0.5, 0.05, 0.05), '#333', [fx - k * 0.1, sy + sh2 - 0.1, sz]); sb.add(boxB(0.5, 0.05, 0.05), '#333', [fx - k * 0.1, sy + 0.1, sz]);
          lights.push({ x: fx - k * 0.4, z: sz, r: 1.6, color: new THREE.Color(scol[0]).toArray().map((v) => v * 0.7 + 0.15), i: 0.7 });
        }
        // upper floor: window, AC unit, meter boxes
        if (R.chance(0.7)) { const wg = new THREE.PlaneGeometry(Math.min(1.6, w - 0.6), 1.0); winG.push(place(wg, [fx - k * 0.01, 4.1, zc + R.range(-0.3, 0.3)], -k * Math.PI / 2)); }
        if (R.chance(0.6)) { const az = zc + R.range(-w / 3, w / 3); sb.add(boxB(0.32, 0.6, 0.8), '#d8d8d0', [fx - k * 0.17, R.range(3.0, 4.8), az]); sb.add(boxB(0.02, 0.4, 0.4), '#555', [fx - k * 0.34, R.range(3.1, 3.2), az]); }
        // clutter at the foot of the shops
        if (R.chance(0.18)) { const cc = R.pick(['#6a5a3a', '#3e4a3c', '#4a4a52', '#7a6a2a']); for (let c = 0; c < R.int(1, 3); c++) sb.add(boxB(0.4, 0.3, 0.32), cc, [fx - k * 0.25, c * 0.3, zc + R.range(-w / 3, w / 3)]); }
        if (R.chance(0.35)) { const pz = zc + R.range(-w / 3, w / 3); sb.add(cylB(0.17, 0.13, 0.35, 10), '#6a4a3a', [fx - k * 0.25, 0, pz]); for (let q = 0; q < 4; q++) sb.add(new THREE.IcosahedronGeometry(R.range(0.14, 0.22), 2), R.pick(['#2e5a26', '#3a6a2a', '#28501e']), [fx - k * 0.25 + R.range(-0.12, 0.12), 0.45 + R.range(0, 0.3), pz + R.range(-0.12, 0.12)]); }
        if (R.chance(0.3)) sb.add(cylB(0.2, 0.2, 0.55, 10), '#5a7a8a', [fx - k * 0.3, 0, zc + R.range(-w / 3, w / 3)]);
        // a yakitori grill counter open to the alley
        if (!grillPos && k > 0 && z < -18) {
          grillPos = new THREE.Vector3(fx - 0.25, 1.05, zc);
          sb.add(boxB(0.45, 1.0, 1.6), '#3a3a3a', [fx - 0.25, 0, zc]); sb.add(boxB(0.5, 0.06, 1.7), '#555', [fx - 0.25, 1.0, zc]);
          for (let j = 0; j < 9; j++) sb.add(boxB(0.32, 0.03, 0.03), '#a85a2a', [fx - 0.25, 1.08, zc - 0.65 + j * 0.16]);
          lights.push({ x: fx - 0.3, z: zc, r: 1.2, color: [1, 0.35, 0.08], i: 3 });
          grills.push(grillPos); cooks.push({ x: fx + 0.42, z: zc + 0.2, ry: -Math.PI / 2, beh: 'fan' });
        }
        z -= w;
      }
    }
    // the alley floor (wet) and gutters
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, Z0 - BRIDGE + 30).rotateX(-Math.PI / 2), stdMat({ vertexColors: false, color: '#34302c', roughness: 0.7, refl: 0.6, reflRough: 0.03, wet: 0.6, detail: 0.5, detailScale: 3, glow: 1 }));
    floor.position.set(0, 0, (Z0 + BRIDGE - 30) / 2); floor.userData.mirror = true; root.add(floor);
    for (const k of [-1, 1]) sb.add(boxB(0.25, 0.03, Z0 - Z1), '#1a1816', [k * (W - 0.15), 0, (Z0 + Z1) / 2]);
    // tangled wires overhead
    const wb = new Builder();
    for (let z = Z0; z > Z1; z -= R.range(2, 5)) for (let j = 0; j < R.int(1, 3); j++) {
      const a = new THREE.Vector3(-W - 0.1, R.range(4.2, 6.2), z + R.range(-1, 1)), b = new THREE.Vector3(W + 0.1, R.range(4.2, 6.2), z + R.range(-1.5, 1.5));
      let prev = a; for (let i = 1; i <= 8; i++) { const u = i / 8, p = a.clone().lerp(b, u); p.y -= 0.5 * 4 * u * (1 - u); const len = prev.distanceTo(p), g = new THREE.CylinderGeometry(0.012, 0.012, len, 3); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().sub(prev).normalize())); g.translate(prev.x, prev.y, prev.z); wb.add(g, '#0c0c0c'); prev = p; }
    }
    for (const k of [-1, 1]) for (let j = 0; j < 3; j++) { const y = 5 + j * 0.25; const g = new THREE.CylinderGeometry(0.015, 0.015, Z0 - Z1, 3); g.rotateX(Math.PI / 2); wb.add(g, '#0c0c0c', [k * (W - 0.05), y, (Z0 + Z1) / 2]); }
    root.add(new THREE.Mesh(wb.build(), stdMat({ vertexColors: true, roughness: 0.8 })));

    // ---------- elevated railway at the end: brick arches with little bars underneath, a lit street beyond ----------
    const trainG = new THREE.Group(); root.add(trainG);
    const PW = 3.0; // half width of the passage under the tracks
    const extraGlow = new Builder(), streetG = [];
    {
      sb.add(boxB(300, 1.4, 8), '#3a3a3c', [0, 5.6, BRIDGE]);
      sb.add(boxB(300, 0.25, 8.4), '#2a2a2c', [0, 5.45, BRIDGE]);
      sb.add(boxB(300, 1.1, 0.3), '#4a4a4c', [0, 7.0, BRIDGE - 3.9]);
      // the near side only has a railing, so the lit train windows show from the alley
      sb.add(boxB(300, 0.25, 0.3), '#4a4a4c', [0, 7.0, BRIDGE + 3.9]); sb.add(boxB(300, 0.06, 0.06), '#5a5a5c', [0, 7.9, BRIDGE + 3.9]);
      for (let x = -40; x <= 40; x += 2) sb.add(boxB(0.05, 0.9, 0.05), '#5a5a5c', [x, 7.0, BRIDGE + 3.9]);
      // catenary masts on the bridge
      for (let x = -60; x <= 60; x += 15) { sb.add(boxB(0.2, 4.2, 0.2), '#555a5e', [x, 7.0, BRIDGE - 3.6]); sb.add(boxB(0.12, 0.12, 7.4), '#555a5e', [x, 10.9, BRIDGE]); }
      sb.add(new THREE.CylinderGeometry(0.015, 0.015, 300, 3).rotateZ(Math.PI / 2), '#111', [0, 10.4, BRIDGE]);
      // brick piers; the passage stays wide open
      for (let x = -66; x <= 66; x += 12) { if (Math.abs(x) < PW + 6) continue; ub.add(boxB(1.6, 5.45, 7), '#6a3e30', [x, 0, BRIDGE]); }
      for (const k of [-1, 1]) {
        ub.add(boxB(6, 5.45, 7.6), '#6a3e30', [k * (PW + 3), 0, BRIDGE]);
        // a small bar built into each arch, facing the passage
        const fx = k * PW;
        const sh = new THREE.PlaneGeometry(5.4, 2.0); remap(sh, shelfA.add(shelfTex(R() * 1e4 | 0))); shelfG.push(place(sh, [fx + k * 0.02, 1.2, BRIDGE], -k * Math.PI / 2));
        sb.add(boxB(0.5, 1.0, 5.6), '#7a5a3a', [fx - k * 0.6, 0, BRIDGE]); sb.add(boxB(0.6, 0.06, 5.7), '#b08a5a', [fx - k * 0.6, 1.0, BRIDGE]);
        for (let j = 0; j < 6; j++) sb.add(cylB(0.15, 0.13, 0.65, 8), '#6a2a1a', [fx - k * 1.15, 0, BRIDGE - 2.4 + j * 0.95]);
        cooks.push({ x: fx - k * 0.2, z: BRIDGE + R.range(-1.5, 1.5), ry: k > 0 ? -Math.PI / 2 : Math.PI / 2 });
        for (let j = 0; j < 4; j++) people.push({ x: fx - k * 1.15, y: 0.18, z: BRIDGE - 2.2 + j * 1.3 + R.range(-0.2, 0.2), ry: (k > 0 ? Math.PI / 2 : -Math.PI / 2) + R.range(-0.2, 0.2), s: 1, v: R.int(0, 5) });
        const nor = new THREE.PlaneGeometry(5.4, 0.6); remap(nor, norA.add(norenTex('ガード下', { bg: '#7a1a14', fg: '#f4ecd8', panels: 6 })));
        norG.push(place(nor, [fx - k * 0.05, 2.35, BRIDGE], -k * Math.PI / 2));
        for (let j = -1; j <= 1; j++) {
          const lz = BRIDGE + j * 2.2, pts = []; for (let i = 0; i <= 12; i++) { const v = i / 12; pts.push(new THREE.Vector2(0.2 * Math.pow(Math.sin(v * Math.PI), 0.55) + 0.03, (v - 0.5) * 0.62)); }
          const lg = new THREE.LatheGeometry(pts, 18); lg.rotateY(-Math.PI / 2); remap(lg, lanA.add(chochinTex(R.pick(lanternWords), { bg: '#d02a1a', fg: '#1a0d08' })));
          lanG.push(place(lg, [fx - k * 0.4, 3.0, lz], k > 0 ? 0 : Math.PI));
          lights.push({ x: fx - k * 0.4, z: lz, r: 1.8, color: [1, 0.3, 0.12], i: 2.2 });
        }
        lights.push({ x: fx - k * 0.8, z: BRIDGE, r: 3, color: [1, 0.7, 0.4], i: 1.6 });
      }
      // the street beyond: four-storey buildings with lit shop fronts and signs
      const SZ = BRIDGE - 14; // front line of the far buildings
      for (let x = -36; x < 36;) {
        const w = R.range(5, 9), H = R.range(9, 18), xc = x + w / 2;
        ub.add(boxB(w - 0.1, H, 8), R.pick(bodyCols), [xc, 0, SZ - 4], [0, 0, 0], [1, 1, 1], { jitter: 0.08 });
        const sp = new THREE.PlaneGeometry(w - 0.8, 2.4); remap(sp, shelfA.add(shelfTex(R() * 1e4 | 0))); streetG.push(place(sp, [xc, 1.3, SZ + 0.02], 0));
        sb.add(boxB(w - 0.4, 0.06, 1.0), R.pick(['#7a1a14', '#1d2a4a', '#2a5a3a', '#5a5a5a']), [xc, 2.75, SZ + 0.5], [-0.25, 0, 0]);
        if (R.chance(0.8)) {
          const g1 = new THREE.BoxGeometry(0.5, R.range(3, 5), 0.14), cell = signA.add(signTex(R.pick(signWords), { bg: R.pick(['#f4f0e6', '#c8141c', '#f2d020', '#1a3a8a']), fg: '#111' }));
          remap(g1, cell); signG.push(place(g1, [x + 0.6, 6, SZ + 0.6]));
        }
        lights.push({ x: xc, z: SZ + 1.5, r: 4, color: [1, 0.85, 0.65], i: 1.2 });
        x += w;
      }
      // street lamps along the far pavement
      for (let x = -30; x <= 30; x += 10) { sb.add(cylB(0.06, 0.08, 5, 8), '#3a3c40', [x, 0, SZ + 3]); extraGlow.add(boxB(0.5, 0.12, 0.25), '#ffffff', [x, 5, SZ + 3.2]); lights.push({ x, z: SZ + 3, r: 5, color: [0.85, 0.9, 1.0], i: 0.8 }); }
      const cb = new Builder();
      for (let i = 0; i < 4; i++) { cb.add(boxB(19.5, 3.2, 2.9), '#c8ccd0', [i * 20, 0, 0]); cb.add(boxB(19.5, 0.25, 2.92), '#2a7a4a', [i * 20, 1.0, 0]); cb.add(boxB(19.5, 0.1, 2.92), '#e86a20', [i * 20, 1.3, 0]); }
      const cars = new THREE.Mesh(cb.build(), stdMat({ roughness: 0.4, metalness: 0.3 })); trainG.add(cars);
      const wbb = new Builder(); for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) for (const k of [-1, 1]) wbb.add(new THREE.PlaneGeometry(1.6, 0.9), '#ffffff', [i * 20 - 8 + j * 2.6, 2.0, k * 1.47], [0, k > 0 ? 0 : Math.PI, 0]);
      trainG.add(new THREE.Mesh(wbb.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.7, 3.0), toneMapped: false })));
      trainG.position.set(-400, 7.0, BRIDGE);
    }
    // fluorescent tubes under the deck, a lit sign on the girder
    for (let x = -PW + 0.8; x <= PW - 0.8; x += 1.5) for (const dz of [-2.5, 0, 2.5]) { extraGlow.add(boxB(1.0, 0.05, 0.12), '#ffffff', [x, 5.38, BRIDGE + dz]); }
    lights.push({ x: 0, z: BRIDGE, r: 4, color: [0.85, 0.95, 1.0], i: 1.0 });
    const gsign = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.0), new THREE.MeshBasicMaterial({ map: signTex('ガード下 飲食街', { w: 1024, h: 200, bg: '#f4f0e6', fg: '#b0141c', vertical: false, border: '#b0141c' }), color: new THREE.Color(1.8, 1.8, 1.8), toneMapped: false }));
    gsign.position.set(0, 6.3, BRIDGE + 4.25); root.add(gsign);
    root.add(new THREE.Mesh(extraGlow.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4.2, 4.6), toneMapped: false })));

    // ---------- assemble ----------
    const upper = new THREE.Mesh(ub.build(), stdMat({ roughness: 0.85, detail: 0.5, detailScale: 1.4, glow: 1, windows: { cell: [1.2, 1.9], y0: 2.6, lit: 0.5, str: 0.9, warm: 0.85 } })); root.add(upper);
    const stat = new THREE.Mesh(sb.build(), stdMat({ roughness: 0.85, detail: 0.35, detailScale: 2.2, glow: 1, side: THREE.DoubleSide, planks: 0.17 })); stat.receiveShadow = true; root.add(stat);
    const lanTex = lanA.tex(), sigTex = signA.tex(), norTex = norA.tex(), shTex = shelfA.tex();
    root.add(new THREE.Mesh(mergeGeometries(lanG), new THREE.MeshBasicMaterial({ map: lanTex, color: new THREE.Color(2.4, 2.1, 1.9), toneMapped: false })));
    root.add(new THREE.Mesh(mergeGeometries(signG), new THREE.MeshBasicMaterial({ map: sigTex, color: new THREE.Color(1.5, 1.5, 1.5), toneMapped: false })));
    const norM = stdMat({ map: norTex, vertexColors: false, side: THREE.DoubleSide, roughness: 0.9, glow: 1, wind: 0.05, windH: 1, emissive: new THREE.Color('#ffa060'), emissiveIntensity: 0.05 }); norM.emissiveMap = norTex;
    root.add(new THREE.Mesh(mergeGeometries(norG), norM));
    root.add(new THREE.Mesh(mergeGeometries([...shelfG, ...streetG]), new THREE.MeshBasicMaterial({ map: shTex, color: new THREE.Color(1.3, 1.1, 0.9), toneMapped: false })));
    const wt = windowsTex(R() * 1e4 | 0, { cols: 2, rows: 1, lit: 0.6 });
    root.add(new THREE.Mesh(mergeGeometries(winG), new THREE.MeshBasicMaterial({ map: wt, color: new THREE.Color(1.6, 1.4, 1.2), toneMapped: false })));
    // guests at the counters (drinking, talking with the neighbour, watching the cook) and cooks behind them
    const gk = ['suit', 'suit', 'suit', 'office', 'casual', 'coat', 'trench', 'elder'];
    const drinks = ['#e8a830', '#e8a830', '#d8c890', '#c8d8e0'];
    const vars = gk.map((k, i) => personParts(rng(R() * 1e6 | 0), { outfit: k, pose: 'sit', arms: ['counter', 'counter'], split: 'right', drink: drinks[i % drinks.length] }));
    const nC = vars.length; for (let i = 0; i < 3; i++) vars.push(personParts(rng(R() * 1e6 | 0), { outfit: 'cook', arms: ['counter', 'counter'], split: 'right' }));
    const crowd = new Crowd(vars, stdMat({ roughness: 0.8, glow: 0.55 }), { shadow: false });
    people.forEach((p, i) => { const prev = people[i - 1], beh = R.pick(['drink', 'drink', 'talk', 'idle']); crowd.add(R.int(0, nC - 1), p, beh, { side: prev && Math.abs(prev.z - p.z) < 1 && prev.x === p.x ? -1 : 1 }); });
    cooks.forEach((c) => crowd.add(nC + R.int(0, 2), { ...c, y: 0 }, c.beh || R.pick(['look', 'idle', 'rake'])));
    root.add(crowd.finish());

    // glow map
    const gm = makeGlowMap(lights, -40, BRIDGE - 30, 40, Z0 + 6, 0.2);

    // smoke rising from the grill
    const smoke = []; const stex = smokeTex(R() * 1e3 | 0);
    for (const gp of grills) for (let i = 0; i < 18; i++) { const m = new THREE.SpriteMaterial({ map: stex, color: new THREE.Color(1.2, 1.0, 0.85), transparent: true, depthWrite: false, opacity: 0 }); const sp = new THREE.Sprite(m); sp.userData = { gp, ph: i / 18, dx: R.range(-0.3, 0.3) }; root.add(sp); smoke.push(sp); }
    // dust/steam motes
    const motes = particleField({ count: 400, box: [6, 6, 20], kind: 'motes', color: '#ffc080', size: 0.025, intensity: 1.6, drift: 0.3, fall: 0.02, seed: R() * 1e3 | 0 });
    root.add(motes);

    // ---------- camera ----------
    const pts = []; for (let i = 0; i <= 12; i++) { const z = Z0 - 2 - i * ((Z0 - 2 - (BRIDGE + 4)) / 12); pts.push([Math.sin(i * 1.3) * 0.18, 0, z]); }
    const path = new Path(pts); const L = path.length;
    const gS = grillPos ? path.nearest(0, grillPos.z).s : L * 0.3;
    const keys = [[0, 0], [70, gS - 6], [82, gS - 4.2], [112, gS - 3.6], [124, gS - 1], [252, L - 14], [272, L - 11], [300, L - 9.5]];
    const looks = [];
    // glance at shop fronts on alternating sides
    for (let t = 8, side = 1; t < 250; t += R.range(13, 20), side = -side) {
      if (t > 64 && t < 128) continue;
      looks.push({ t0: t, t1: t + R.range(8, 12), at: ((tt) => (time) => { const s = keys.length && rig ? rig.s(time) : 0; const p = path.at(Math.min(L, s + 3.5)); return new THREE.Vector3(side * 1.7, 1.75, p.z); })(t), w: 0.45, ease: 4 });
    }
    if (grillPos) looks.push({ t0: 70, t1: 126, at: [grillPos.x + 0.6, 1.5, grillPos.z], w: 0.6, ease: 8 });
    looks.push({ t0: 258, t1: 305, at: [0, 6.2, BRIDGE - 6], w: 0.72, ease: 10 });
    var rig = new Rig(path, keys, looks, { height: 1.6, ahead: 6, pitch: 0.01, wander: 0.8 });
    // overhead trains
    const trains = [{ t: 150, dir: 1 }, { t: 262, dir: -1 }, { t: 284, dir: 1 }];
    let lastT = -1;

    return {
      root, shadows: false, glow: { tex: gm.tex, box: gm.box, h: 2.6 }, fx: [motes],
      update(t, dt, cam) {
        const s = rig.apply(cam, t);
        crowd.update(t, cam, 55);
        for (const sp of smoke) {
          const u = (t * 0.22 + sp.userData.ph) % 1, gp = sp.userData.gp;
          sp.position.set(gp.x - u * 0.6 + sp.userData.dx * u, gp.y + u * 3.2, gp.z + Math.sin(u * 6 + sp.userData.ph * 20) * 0.3);
          sp.scale.setScalar(0.4 + u * 1.8); sp.material.opacity = Math.sin(u * Math.PI) * 0.18;
        }
        // trains: sound 3 s early, then 80 m of train at 35 m/s
        let tx = -400, dir = 1;
        for (const tr of trains) {
          if (lastT < tr.t - 3 && t >= tr.t - 3) ctx.sfx('train');
          const u = t - tr.t; if (u > -2 && u < 10) { tx = tr.dir > 0 ? -150 + u * 35 : 150 - u * 35 - 80; dir = tr.dir; }
        }
        trainG.position.x = tx; lastT = t;
        const near = { crowd: 0.8, grill: grillPos ? clamp(1 - Math.abs(cam.position.z - grillPos.z) / 10, 0, 1) : 0 };
        return { speed: rig.speed, near };
      },
      env(t) {
        const k = smooth(0, 200, t);
        return {
          sky: { top: '#0a1230', hor: k < 1 ? new THREE.Color('#4a5a90').lerp(new THREE.Color('#202848'), k).getStyle() : '#202848', sunDir: new THREE.Vector3(0, -0.2, -1), sunCol: '#000000', halo: 0, cloud: 0.4, cloudCol: '#1a2040', cloudLit: '#3a3a5a', stars: 0.2, haze: 0.4, skyMul: 1.5 },
          fog: { color: '#16182a', density: 0.022 },
          hemi: { sky: '#5a6a9a', ground: '#3a2418', i: lerp(0.9, 0.5, k) },
          sun: { dir: new THREE.Vector3(0, 1, 0), color: '#000000', i: 0 },
          exposure: 1.3, bloom: 0.55, thresh: 0.9, rays: 0, sat: 1.12, contrast: 1.05, tint: [1.03, 0.98, 0.98], lift: [0.008, 0.008, 0.02], vign: 0.5,
          glowStr: 0.55, refl: { y: 0 },
        };
      },
    };
  },
};
