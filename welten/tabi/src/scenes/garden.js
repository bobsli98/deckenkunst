// 3 · 庭園 – a temple garden on an autumn afternoon: along the veranda past the raked rock garden, sit a while,
// then through the moss garden, past the shishi-odoshi, to the top of a red arched bridge over the koi pond.
import * as THREE from 'three';
import { rng, Path, heightMesh, Builder, boxB, cylB, clamp, smooth, fbm, lerp, roundNormals, TAU, mergeGeometries } from '../util.js';
import { stdMat } from '../mats.js';
import { Rig } from '../camera.js';
import { stoneLanternGeo, instanced, broadleafGeos, COL, roofInto, pagodaGeo } from '../props.js';
import { foliage, rockGeo } from '../scenery.js';
import { clumpTex, mapleClumpTex, mapleTex, shojiTex, woodTex, canvas, toTex } from '../textures.js';
import { particleField } from '../fx.js';
import { personParts, Crowd } from '../people.js';

// Japanese maple (momiji): a short trunk that splits low into a few spreading limbs, crown in soft horizontal tiers
export function mapleGeos(R, { h = 6, spread = 3.2, bark = '#5e5048' } = {}) {
  const tb = new Builder(), cards = [], up = new THREE.Vector3(0, 1, 0);
  const limb = (from, dir, len, r0, r1) => { const g = cylB(r1, r0, len, 6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir)); g.translate(from.x, from.y, from.z); tb.add(g, bark, [0, 0, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.1 }); return from.clone().addScaledVector(dir, len); };
  const lean = new THREE.Vector3(R.range(-0.2, 0.2), 1, R.range(-0.2, 0.2)).normalize();
  const fork = limb(new THREE.Vector3(0, -0.3, 0), lean, h * R.range(0.22, 0.32) + 0.3, 0.24, 0.17);
  const pad = (c, s, tilt = 0.45) => { const g = new THREE.PlaneGeometry(s, s * 0.8); g.rotateX(-Math.PI / 2 + R.range(-tilt, tilt)); g.rotateY(R() * TAU); g.translate(c.x, c.y, c.z); cards.push(g); };
  const n = R.int(3, 5), a0 = R() * TAU;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU + R.range(-0.3, 0.3), el = R.range(0.45, 0.95);
    const d = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const mid = limb(fork, d, spread * R.range(0.45, 0.6), 0.14, 0.08);
    for (const k of [-1, 1]) { // each limb forks again, flatter and outward
      const d2 = d.clone().applyAxisAngle(up, k * R.range(0.3, 0.6)); d2.y *= 0.6; d2.normalize();
      const end = limb(mid, d2, spread * R.range(0.35, 0.55), 0.08, 0.035);
      for (let j = 0; j < 5; j++) pad(end.clone().add(new THREE.Vector3(R.range(-0.9, 0.9), R.range(-0.4, 0.6), R.range(-0.9, 0.9))), R.range(1.8, 2.8));
      const v = new THREE.PlaneGeometry(R.range(1.4, 2), R.range(1.2, 1.6)); v.rotateY(R() * Math.PI); v.translate(end.x, end.y, end.z); cards.push(v);
    }
    pad(mid.clone().add(new THREE.Vector3(0, 0.4, 0)), R.range(1.6, 2.2));
  }
  // dome top: tiers of pads over the fork, and a few hanging at the rim
  const top = fork.y + h * 0.45;
  for (let k = 0; k < 16; k++) { const a = R() * TAU, r = Math.sqrt(R()) * spread * 0.8; pad(new THREE.Vector3(fork.x + Math.cos(a) * r, top - (r / spread) * h * 0.25 + R.range(-0.3, 0.3), fork.z + Math.sin(a) * r), R.range(2.0, 2.9), 0.3); }
  for (let k = 0; k < 6; k++) { const a = R() * TAU, r = spread * R.range(0.9, 1.15); pad(new THREE.Vector3(fork.x + Math.cos(a) * r, fork.y + h * R.range(0.05, 0.2), fork.z + Math.sin(a) * r), R.range(1.3, 1.9), 0.7); }
  return { trunk: tb.build(), crown: mergeGeometries(cards) };
}

// fallen maple leaves, densest in the middle, on a flat card laid under each tree
function litterTex(seed, palette) {
  const R = rng(seed), [c, x] = canvas(256, 256);
  for (let i = 0; i < 900; i++) {
    const a = R() * TAU, rr = Math.pow(R(), 0.8) * 124; if (R() > 1.15 - rr / 124) continue;
    const cc = new THREE.Color(R.pick(palette)).multiplyScalar(R.range(0.55, 0.95));
    x.fillStyle = `rgb(${(cc.r * 255) | 0},${(cc.g * 255) | 0},${(cc.b * 255) | 0})`;
    x.save(); x.translate(128 + Math.cos(a) * rr, 128 + Math.sin(a) * rr); x.rotate(R() * TAU); x.beginPath();
    const s = R.range(3, 5.5); for (let k = 0; k < 10; k++) { const aa = (k / 10) * TAU, r2 = k % 2 ? s * 0.45 : s; x.lineTo(Math.cos(aa) * r2, Math.sin(aa) * r2); }
    x.fill(); x.restore();
  }
  return toTex(c);
}

const WATER_Y = -0.25;

export default {
  id: 'garden', audio: 'garden',
  title: { jp: '庭園', de: 'Der Tempelgarten', sub: 'Herbstnachmittag am Koi-Teich', hanko: '秋' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const sunDir = new THREE.Vector3(-0.72, 0.3, 0.62).normalize();

    // ---------- pond shape ----------
    const nz = (x, z) => (fbm(x * 0.15 + 3, z * 0.15, 3) - 0.5) * 2.2;
    const segD = (x, z, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1); return Math.hypot(x - ax - vx * t, z - az - vz * t); };
    const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };
    const pondD = (x, z) => {
      const a = Math.hypot(x + 27, (z - 4) * 1.15) - 8, b = Math.hypot(x + 38, z - 18) - 6.5, n = segD(x, z, -29.5, 7.5, -36.5, 15) - 2.4;
      return smin(smin(a, b, 2), n, 2) + nz(x, z) * 0.6;
    };

    // ---------- path ----------
    const pts = [[19, 0.7, 0.95], [8, 0.7, 0.95], [-4, 0.7, 0.95], [-9.6, 0.68, 0.95], [-12.5, 0.1, 1.15], [-15.5, 0, 2.2], [-20, 0, -2.5], [-26, 0, -6.2], [-33, 0, -7.4], [-40.5, 0, -4], [-44.5, 0, 2], [-41.5, 0.08, 6.2], [-38.5, 0.18, 7.6], [-35.8, 1.1, 9.4], [-33, 1.42, 11]];
    const path = new Path(pts, false, 0.5); const L = path.length;
    const ENG = 26.5; // end of the veranda along the path
    // ---------- ground ----------
    const groundH = (x, z) => {
      if (x > -11 && z < 1.95 && z > -9) return 0.0; // under the hall
      const d = pondD(x, z);
      let h = lerp(-1.1, 0.0, smooth(-1.6, 0.4, d));
      h += smooth(0.5, 6, d) * (fbm(x * 0.08, z * 0.08, 3) - 0.4) * 1.2 * smooth(2, 14, Math.hypot(x + 18, z - 3) * 0.6 + (x < -11 ? 6 : 0));
      if (x > -11.5 && z > 1.8 && z < 16) h = 0.0; // rock garden
      return h;
    };
    const cMoss = new THREE.Color('#4d6b26'), cMoss2 = new THREE.Color('#6f8a32'), cSoil = new THREE.Color('#5a4630'), cMud = new THREE.Color('#3a3224'), cLeaf = new THREE.Color('#a8401c');
    const tg = heightMesh(-75, -40, 45, 82, 0.6, groundH, (x, z, y, c) => {
      const n = fbm(x * 0.4, z * 0.4, 3), d = pondD(x, z);
      c.copy(cMoss).lerp(cMoss2, n);
      if (fbm(x * 0.6 + 7, z * 0.6, 2) > 0.62) c.lerp(cLeaf, 0.5);
      c.lerp(cMud, smooth(0.6, -0.4, d));
    });
    const ground = new THREE.Mesh(tg, stdMat({ detail: 0.5, detailScale: 2.5, roughness: 1 })); ground.receiveShadow = true; root.add(ground);

    // stepping stones along the garden path
    {
      // irregular flat field stones, sunk into the moss
      const sgs = [0, 1, 2].map(() => rockGeo(R, { r: 0.4, flat: 0.22, detail: 2, cut: 4 }));
      const lists = [[], [], []];
      for (let s = ENG + 3.2; s < L - 9; s += R.range(0.72, 0.95)) { const p = path.at(s); lists[R.int(0, 2)].push({ x: p.x + R.range(-0.14, 0.14), y: groundH(p.x, p.z) - 0.02, z: p.z + R.range(-0.14, 0.14), ry: R() * 6, s: R.range(0.95, 1.2), sy: 1, color: new THREE.Color().setHSL(R.range(0.07, 0.11), R.range(0.04, 0.08), R.range(0.2, 0.3)) }); }
      const sm = stdMat({ vertexColors: false, detail: 0.9, detailScale: 6, roughness: 0.95 });
      sgs.forEach((g, i) => root.add(instanced(g, sm, lists[i])));
    }

    // ---------- the hall with its veranda (engawa) ----------
    {
      const b = new Builder(), x0 = -11, x1 = 21, z0 = -9, zE = 0;
      b.add(boxB(x1 - x0, 0.66, zE - z0), '#5a4a3a', [(x0 + x1) / 2, 0, (z0 + zE) / 2]);
      // posts along the veranda edge and the wall line
      for (const x of [-11, -7, -3, 1, 3.6, 10.4, 14, 17.5, 21]) { b.add(boxB(0.15, 3.3, 0.15), COL.woodDark, [x, 0, 1.85]); } // wide bay where we sit
      for (let x = x0; x <= x1 + 0.01; x += 2.0) b.add(boxB(0.2, 2.7, 0.2), COL.woodDark, [x, 0.6, zE]); // wall-line posts framing the shoji bays
      b.add(boxB(x1 - x0, 0.12, 0.16), COL.woodDark, [(x0 + x1) / 2, 0.62, zE - 0.08]); // sill track
      b.add(boxB(x1 - x0, 0.14, 0.18), COL.woodDark, [(x0 + x1) / 2, 3.16, zE - 0.08]); // lintel (kamoi)
      b.add(boxB(x1 - x0 + 0.3, 0.25, 0.25), COL.woodDark, [(x0 + x1) / 2, 3.3, 1.85]);
      b.add(boxB(x1 - x0 + 0.3, 0.3, 0.25), COL.woodDark, [(x0 + x1) / 2, 3.25, zE]);
      // interior: three rooms of tatami behind the shoji, closed on all sides, under a board ceiling
      b.add(boxB(x1 - x0, 0.04, 8.6), '#b2a676', [(x0 + x1) / 2, 0.66, -4.4]);
      for (let r = 0; r * 0.9 < 8.6 - 0.01; r++) { // staggered mats with dark cloth borders (heri)
        const zr = -0.1 - r * 0.9; b.add(boxB(x1 - x0, 0.045, 0.045), '#3a3424', [(x0 + x1) / 2, 0.66, zr]);
        for (let x = x0 + (r % 2 ? 0.9 : 1.8); x < x1 - 0.1; x += 1.8) b.add(boxB(0.045, 0.045, 0.9), '#3a3424', [x, 0.66, zr - 0.45]);
      }
      b.add(boxB(x1 - x0 + 0.2, 2.66, 0.2), '#d8cdb4', [(x0 + x1) / 2, 0.66, z0 + 0.2]);
      for (const x of [x0, x1]) { // end walls: plaster between posts, with a tie beam band
        b.add(boxB(0.2, 2.66, zE - z0), '#d8cdb4', [x, 0.66, (z0 + zE) / 2]);
        for (const z of [z0 + 0.2, -6, -3, zE]) b.add(boxB(0.24, 2.66, 0.2), COL.woodDark, [x, 0.66, z]);
        b.add(boxB(0.26, 0.14, zE - z0), COL.woodDark, [x, 2.6, (z0 + zE) / 2]);
      }
      // frieze board above the wall line, closing the roof space off from the veranda
      b.add(boxB(x1 - x0 + 4.4, 1.9, 0.08), '#4a3828', [(x0 + x1) / 2, 3.28, zE + 0.02]);
      // the ceiling: dark boards on thin battens
      b.add(boxB(x1 - x0, 0.05, zE - z0), '#6a5238', [(x0 + x1) / 2, 3.3, (z0 + zE) / 2]);
      for (let z = z0 + 0.6; z < zE; z += 0.6) b.add(boxB(x1 - x0, 0.05, 0.05), '#3e2e20', [(x0 + x1) / 2, 3.25, z]);
      // fusuma partitions between the rooms, transom band above
      for (const x of [-1, 11]) {
        b.add(boxB(0.12, 2.5, zE - z0 - 0.4), '#e2d8c2', [x, 0.66, (z0 + zE) / 2 - 0.1]);
        for (const z of [-7.6, -5.4, -3.2, -1.0]) b.add(boxB(0.14, 0.07, 0.07), '#2e2418', [x, 1.6, z]); // pulls
        b.add(boxB(0.18, 0.16, zE - z0), COL.woodDark, [x, 3.16, (z0 + zE) / 2]);
      }
      // back wall: gold fusuma panels; in the middle room a tokonoma alcove with a hanging scroll
      for (let x = x0 + 1; x < x1 - 1; x += 2) { if (Math.abs(x + 1 - 5) < 2) continue; b.add(boxB(1.8, 1.8, 0.05), '#b8984e', [x + 1, 0.9, z0 + 0.32]); }
      b.add(boxB(3.6, 0.18, 0.9), '#4a3424', [5, 0.66, z0 + 0.75]); // tokonoma dais
      b.add(boxB(0.62, 1.5, 0.03), '#e8e0cc', [5, 1.25, z0 + 0.33]); b.add(boxB(0.5, 1.0, 0.035), '#6a6a5a', [5, 1.5, z0 + 0.33]); // scroll
      b.add(cylB(0.12, 0.09, 0.3, 10), '#3a4a5a', [5.9, 0.84, z0 + 0.7]); // vase
      // a low table and a few cushions in the middle room
      b.add(boxB(1.6, 0.06, 0.9), '#3a2618', [5, 0.98, -4.2]); for (const [dx, dz] of [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]]) b.add(boxB(0.06, 0.32, 0.06), '#3a2618', [5 + dx, 0.66, -4.2 + dz]);
      for (const [cx, cz] of [[4.4, -3.2], [5.6, -3.2], [5, -5.3]]) b.add(boxB(0.62, 0.08, 0.62), '#7a2e28', [cx, 0.68, cz]);
      roofInto(b, { x: (x0 + x1) / 2, y: 3.45, z: -3.6, w: x1 - x0, d: 11, pitch: 0.42, over: 2.2, thick: 0.25, color: '#3a3e42', bend: 0.0018 });
      // underside of the eave: board soffit, rafters (taruki) and a fascia board
      {
        const zE2 = -3.6 + 7.7, sl = 0.42, ang = Math.atan(sl), len = (zE2 - 0.1) / Math.cos(ang), ym = 3.45 + (zE2 - (zE2 + 0.1) / 2) * sl - 0.17;
        b.add(boxB(x1 - x0 + 4.4, 0.03, len), '#b08a62', [(x0 + x1) / 2, ym, (zE2 + 0.1) / 2], [ang, 0, 0]);
        for (let x = x0 - 2.1; x <= x1 + 2.1; x += 0.42) b.add(boxB(0.07, 0.09, len), '#8a6444', [x, ym - 0.09, (zE2 + 0.1) / 2], [ang, 0, 0]);
        b.add(boxB(x1 - x0 + 4.4, 0.26, 0.06), '#6a4c34', [(x0 + x1) / 2, 3.3, zE2 - 0.05]);
      }
      const hall = new THREE.Mesh(b.build(), stdMat({ side: THREE.DoubleSide, detail: 0.3, detailScale: 2 })); hall.castShadow = hall.receiveShadow = true; root.add(hall);
      // veranda deck: wooden planks
      const wt = woodTex(R() * 1e3 | 0, [140, 100, 64]); wt.repeat.set(16, 1);
      // a flat step stone (kutsunugi-ishi) where the path leaves the veranda at its west end
      { const ks = new THREE.Mesh(rockGeo(R, { r: 0.55, flat: 0.45, detail: 2, cut: 4 }), stdMat({ vertexColors: false, color: '#6a665e', detail: 0.8, detailScale: 5 })); ks.position.set(x0 - 0.9, 0.12, 0.95); ks.scale.set(1.3, 1, 0.9); ks.receiveShadow = ks.castShadow = true; root.add(ks); }
      const deck = new THREE.Mesh(boxB(x1 - x0 + 0.4, 0.1, 1.9), stdMat({ map: wt, vertexColors: false, roughness: 0.45, color: '#c8a888' }));
      deck.position.set((x0 + x1) / 2, 0.6, 0.95); deck.receiveShadow = true; root.add(deck);
      // shoji: some closed, some slid open
      const st = shojiTex(4, 6, true);
      const sm = stdMat({ map: st, vertexColors: false, roughness: 0.9, side: THREE.DoubleSide, emissive: new THREE.Color('#ffd9a0'), emissiveMap: st, emissiveIntensity: 0.25 });
      const panels = [];
      // every bay between two posts has two panels on two tracks; open bays have one slid behind the other
      for (let x = x0 + 1; x < x1; x += 2) { const o = Math.abs(x - 5) < 1.2 || R.chance(0.3) ? 0.98 : 0; panels.push({ x: x - 0.5 + o, y: 0.68, z: zE - 0.04, ry: 0, s: 1 }); panels.push({ x: x + 0.5, y: 0.68, z: zE - 0.13, ry: 0, s: 1 }); }
      const pg = new THREE.PlaneGeometry(0.98, 2.42); pg.translate(0, 1.21, 0);
      root.add(instanced(pg, sm, panels, { shadow: true }));
    }

    // ---------- rock garden: raked gravel with rock islands ----------
    const islands = [];
    {
      const X0 = -11, X1 = 21, Z0 = 1.95, Z1 = 15.6, W = X1 - X0, D = Z1 - Z0;
      const n = 5, rs = [2.0, 1.6, 1.3, 1.1, 0.9]; for (let i = rs.length - 1; i > 0; i--) { const j = R.int(0, i); [rs[i], rs[j]] = [rs[j], rs[i]]; }
      for (let i = 0; i < n; i++) islands.push({ x: lerp(X0 + 3, X1 - 3, (i + R.range(0.25, 0.75)) / n), z: lerp(Z0 + 4.5, Z1 - 3.2, (i % 2 ? 0.75 : 0.25) + R.range(-0.25, 0.25)), r: rs[i] });
      const PX = 2048, PY = Math.round(PX * D / W), k = PX / W;
      const [c, x] = canvas(PX, PY);
      x.fillStyle = '#d9d5cc'; x.fillRect(0, 0, PX, PY);
      const sp = 0.13 * k;
      x.lineWidth = sp * 0.4; x.filter = 'blur(1.5px)';
      for (let y = 0; y < PY; y += sp) { x.strokeStyle = 'rgba(90,85,75,0.55)'; x.beginPath(); x.moveTo(0, y); x.lineTo(PX, y); x.stroke(); x.strokeStyle = 'rgba(255,255,250,0.45)'; x.beginPath(); x.moveTo(0, y + sp * 0.45); x.lineTo(PX, y + sp * 0.45); x.stroke(); }
      for (const is of islands) {
        const cx = (is.x - X0) * k, cy = (is.z - Z0) * k, r0 = (is.r + 0.15) * k, r1 = (is.r + 1.1) * k;
        x.fillStyle = '#d9d5cc'; x.beginPath(); x.arc(cx, cy, r1 + sp * 0.5, 0, TAU); x.fill();
        for (let r = r0; r <= r1; r += sp) { x.strokeStyle = 'rgba(90,85,75,0.55)'; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke(); x.strokeStyle = 'rgba(255,255,250,0.45)'; x.beginPath(); x.arc(cx, cy, r + sp * 0.45, 0, TAU); x.stroke(); }
      }
      const tex = toTex(c, { aniso: 8 });
      const bump = toTex(c, { srgb: false, aniso: 8 });
      const gm = stdMat({ map: tex, bumpMap: bump, bumpScale: 1.0, vertexColors: false, roughness: 0.95, detail: 0.25, detailScale: 9 });
      const gg = new THREE.PlaneGeometry(W, D, 32, 14); gg.rotateX(-Math.PI / 2);
      const gravel = new THREE.Mesh(gg, gm); gravel.position.set((X0 + X1) / 2, 0.02, (Z0 + Z1) / 2); gravel.receiveShadow = true; root.add(gravel);
      // the rocks with moss collars
      const rb = new Builder(), mb = new Builder();
      for (const is of islands) {
        const nr = is.r > 1.5 ? 3 : R.int(1, 3), a0 = R() * TAU;
        for (let j = 0; j < nr; j++) {
          // one tall standing stone, its companions low and flat
          const rg = rockGeo(R, { r: is.r * (j ? R.range(0.3, 0.45) : 0.55), flat: j ? R.range(0.55, 0.9) : R.range(1.2, 1.75), detail: 3 });
          const a = a0 + j * 2.3, off = j ? is.r * R.range(0.55, 0.75) : 0;
          rb.add(rg, new THREE.Color().setHSL(R.range(0.06, 0.12), R.range(0.04, 0.1), R.range(0.3, 0.46)), [is.x + Math.cos(a) * off, -0.05, is.z + Math.sin(a) * off], [R.range(-0.12, 0.12), R() * 6, R.range(-0.12, 0.12)]);
        }
        const moss = rockGeo(R, { r: is.r + 0.45, flat: 0.16, detail: 3, cut: 0 });
        mb.add(moss, '#56762a', [is.x, -0.02, is.z], [0, R() * 6, 0], [1, 1, R.range(0.75, 0.95)], { jitter: 0.25 });
      }
      const rocks = new THREE.Mesh(rb.build(), stdMat({ detail: 0.8, detailScale: 2.5, roughness: 0.9 })); rocks.castShadow = rocks.receiveShadow = true; root.add(rocks);
      const mm = new THREE.Mesh(mb.build(), stdMat({ detail: 1.0, detailScale: 9, roughness: 1 })); mm.receiveShadow = true; root.add(mm);
      // oil-earthen wall (abura-dobei): ochre with stains that ran down over the decades, and a tiled cap
      {
        const PW = 2048, PH = 160, [c2, x2] = canvas(PW, PH), WR = rng(R() * 1e4 | 0);
        x2.fillStyle = '#c29457'; x2.fillRect(0, 0, PW, PH);
        for (let i = 0; i < 900; i++) { const px = WR() * PW, py = WR() * PH, r = 6 + WR() * 40; x2.fillStyle = `rgba(${WR() < 0.5 ? '120,80,40' : '220,180,120'},${0.03 + WR() * 0.06})`; x2.beginPath(); x2.ellipse(px, py, r * 1.6, r * 0.6, 0, 0, TAU); x2.fill(); }
        for (let i = 0; i < 70; i++) { // stains
          const px = WR() * PW, w = 10 + WR() * 70, y0 = WR() < 0.6 ? 0 : WR() * PH * 0.5, h = 30 + WR() * 120;
          const g = x2.createLinearGradient(0, y0, 0, y0 + h); const a = 0.08 + WR() * 0.22;
          g.addColorStop(0, `rgba(70,45,25,${a})`); g.addColorStop(1, 'rgba(70,45,25,0)');
          x2.fillStyle = g; x2.beginPath(); x2.moveTo(px, y0); x2.bezierCurveTo(px + w * 0.3, y0 + h * 0.6, px + w * 0.9, y0 + h * 0.5, px + w, y0); x2.fill();
        }
        for (let y = 8; y < PH; y += 12 + WR() * 6) { x2.fillStyle = 'rgba(90,60,30,0.08)'; x2.fillRect(0, y, PW, 1.5); }
        const gb = x2.createLinearGradient(0, PH * 0.75, 0, PH); gb.addColorStop(0, 'rgba(60,45,30,0)'); gb.addColorStop(1, 'rgba(60,45,30,0.45)'); x2.fillStyle = gb; x2.fillRect(0, 0, PW, PH);
        const wt2 = toTex(c2, { aniso: 8 });
        const wm = stdMat({ map: wt2, vertexColors: false, roughness: 0.95, detail: 0.5, detailScale: 3 });
        const front = new THREE.Mesh(boxB(W + 0.6, 2.3, 0.5), wm); front.position.set((X0 + X1) / 2, 0, Z1 + 0.3);
        const sideW = new THREE.Mesh(boxB(0.5, 2.3, D + 0.6), wm); sideW.position.set(X1 + 0.3, 0, (Z0 + Z1) / 2);
        for (const m of [front, sideW]) { m.castShadow = m.receiveShadow = true; root.add(m); }
      }
      const wb = new Builder();
      // straight tiled cap (a bent roof would sag over 30 m): two slabs, a ridge and rows of round tiles
      const cap = (cx, cz, len, ry) => {
        for (const sd of [-1, 1]) wb.add(boxB(len + 0.9, 0.07, 0.66), '#3a3d40', [cx + (ry ? sd * 0.27 : 0), 2.3, cz + (ry ? 0 : sd * 0.27)], [sd * 0.5, ry, 0], [1, 1, 1], { order: 'YXZ' });
        wb.add(boxB(len + 1.0, 0.16, 0.18), '#2e3134', [cx, 2.42, cz], [0, ry, 0]);
        for (let u = -len / 2 - 0.4; u <= len / 2 + 0.4; u += 0.24) for (const sd of [-1, 1]) {
          const tg = new THREE.CylinderGeometry(0.045, 0.045, 0.7, 5, 1, false, 0, Math.PI); tg.rotateX(Math.PI / 2); tg.rotateX(sd * 0.5);
          if (ry) tg.rotateY(ry);
          wb.add(tg, '#45494d', ry ? [cx + sd * 0.3, 2.33, cz + u] : [cx + u, 2.33, cz + sd * 0.3]);
        }
      };
      cap((X0 + X1) / 2, Z1 + 0.3, W + 0.6, 0);
      cap(X1 + 0.3, (Z0 + Z1) / 2, D + 0.6, Math.PI / 2);
      // a narrow strip of white sand and a drip line of pebbles along the wall foot
      wb.add(boxB(W, 0.04, 0.4), '#8a8378', [(X0 + X1) / 2, 0, Z1 - 0.15], [0, 0, 0], [1, 1, 1], { jitter: 0.15 });
      const wall = new THREE.Mesh(wb.build(), stdMat({ detail: 0.4, detailScale: 4, side: THREE.DoubleSide })); wall.castShadow = wall.receiveShadow = true; root.add(wall);
      // pagoda roof peeking over the wall, far away
      const pg = new THREE.Mesh(pagodaGeo({ h: 24 }), stdMat({ side: THREE.DoubleSide })); pg.position.set(2, groundH(2, 72) - 0.4, 72); root.add(pg);
    }

    // ---------- distant wooded hills (autumn mixed forest), so the horizon isn't a flat edge ----------
    {
      const hb = new Builder(), cols = ['#5a6e34', '#6e7a3a', '#a0502a', '#b8762e', '#4a5e30', '#8a3a22'];
      for (let i = 0; i < 15; i++) {
        const a = (i / 15) * TAU + R.range(-0.1, 0.1), d = R.range(95, 140), r = R.range(35, 60);
        const g = new THREE.SphereGeometry(1, 40, 14, 0, TAU, 0, Math.PI / 2), pp = g.attributes.position, v = new THREE.Vector3(), o = R() * 50;
        const col = new Float32Array(pp.count * 3), c = new THREE.Color();
        for (let k = 0; k < pp.count; k++) {
          v.fromBufferAttribute(pp, k); const n = fbm(v.x * 3 + o, v.z * 3 + v.y * 2, 3);
          v.multiplyScalar(1 + (n - 0.5) * 0.18); pp.setXYZ(k, v.x, v.y, v.z);
          c.set(cols[Math.floor(fbm(v.x * 9 + o, v.z * 9 + v.y * 5, 2) * 1.6 * cols.length) % cols.length]); c.multiplyScalar(0.8 + n * 0.4); col.set([c.r, c.g, c.b], k * 3);
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
        g.scale(r, r * R.range(0.32, 0.5), r * 0.8);
        hb.add(g, null, [Math.sin(a) * d - 10, -3, Math.cos(a) * d * 0.9 + 10], [0, R() * 6, 0], [1, 1, 1], { keepColor: true });
      }
      const hills = new THREE.Mesh(hb.build(), stdMat({ detail: 0.6, detailScale: 0.4, roughness: 1 })); root.add(hills);
    }

    // ---------- trees: maples, pines, clipped azaleas ----------
    // autumn mix: crimson and scarlet maples, orange, a few still green, yellow ginkgo; grey-brown bark
    const KINDS = [
      { pal: ['#d23a16', '#e8502a', '#b81e12', '#f06a30'], w: 0.26, h: [5, 7], sp: [2.5, 3.6], bark: '#5e5048' },
      { pal: ['#f0a030', '#e88a20', '#f6c040', '#d86a18'], w: 0.2, h: [5, 7], sp: [2.5, 3.4], bark: '#5e5048' },
      { pal: ['#c42a20', '#d8402a', '#e86848', '#9a1a14'], w: 0.2, h: [4.5, 6.5], sp: [2.6, 3.6], bark: '#55463e' },
      { pal: ['#f2cc34', '#e8b820', '#f8dc58', '#d8a818'], w: 0.12, h: [8, 10], sp: [1.8, 2.4], bark: '#6a5e52', br: 7 },
      { pal: ['#6a8a2c', '#8a9a34', '#c8902c', '#5a7a26'], w: 0.22, h: [5, 7], sp: [2.4, 3.4], bark: '#5e5048' },
    ];
    const mf = KINDS.map((k) => foliage(mapleClumpTex(R() * 1e3 | 0, k.pal), { wind: 0.22, windH: 6, emissive: 0.22 }));
    // two shapes per kind so neighbours don't repeat; ginkgos keep the tall, upright form
    const mv = KINDS.map((k) => [0, 1].map(() => { const v = k.br ? broadleafGeos(R, { h: R.range(...k.h), spread: R.range(...k.sp), lean: R.range(0.05, 0.2), branches: k.br, bark: k.bark }) : mapleGeos(R, { h: R.range(...k.h), spread: R.range(...k.sp) * 1.1, bark: k.bark }); roundNormals(v.crown, 0, 0, 0.7); return v; }));
    const pickKind = () => { let u = R(); for (let i = 0; i < KINDS.length; i++) { u -= KINDS[i].w; if (u <= 0) return i; } return 0; };
    const pineTex = clumpTex(R() * 1e3 | 0, ['#3a5a2a', '#4a6c32', '#2e4c24', '#5a7c3a'], 'needle');
    const pf = foliage(pineTex, { wind: 0.1, windH: 5, emissive: 0.32 });
    // cloud-pruned pine: crooked trunk and flat pads
    const pineGeos = [0, 1].map(() => {
      const tb = new Builder(), cards = [];
      let p = new THREE.Vector3(0, 0, 0), dir = new THREE.Vector3(R.range(-0.4, 0.4), 1, R.range(-0.4, 0.4)).normalize();
      for (let i = 0; i < 5; i++) {
        const len = R.range(0.9, 1.4), g = cylB(0.1 - i * 0.012, 0.14 - i * 0.012, len, 6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)); g.translate(p.x, p.y, p.z); tb.add(g, '#4a3a2e');
        p = p.clone().addScaledVector(dir, len); dir.x += R.range(-0.6, 0.6); dir.z += R.range(-0.6, 0.6); dir.y = 1; dir.normalize();
        if (i >= 1) {
          const side = new THREE.Vector3(R.range(-1, 1), 0, R.range(-1, 1)).normalize(), pad = p.clone().addScaledVector(side, R.range(0.6, 1.5)); pad.y += R.range(-0.2, 0.3);
          const bg = cylB(0.03, 0.05, pad.distanceTo(p), 5); bg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pad.clone().sub(p).normalize())); bg.translate(p.x, p.y, p.z); tb.add(bg, '#4a3a2e');
          for (let k = 0; k < 12; k++) { const s = R.range(0.6, 1.0), c = new THREE.PlaneGeometry(s * 1.3, s); c.rotateX(-Math.PI / 2 + R.range(-0.8, 0.8)); c.rotateY(R() * 6); c.translate(pad.x + R.range(-0.55, 0.55), pad.y + R.range(-0.05, 0.35), pad.z + R.range(-0.55, 0.55)); cards.push(c); }
        }
      }
      for (let k = 0; k < 12; k++) { const s = R.range(0.7, 1.1), c = new THREE.PlaneGeometry(s * 1.4, s); c.rotateX(-Math.PI / 2 + R.range(-0.8, 0.8)); c.rotateY(R() * 6); c.translate(p.x + R.range(-0.4, 0.4), p.y + R.range(0, 0.2), p.z + R.range(-0.4, 0.4)); cards.push(c); }
      const crown = mergeGeometries(cards); roundNormals(crown, 0, 0, 1.2);
      return { trunk: tb.build(), crown };
    });
    const maples = KINDS.map(() => []), pines = [[], []], bushes = [];
    const free = (x, z, r = 1.5) => {
      if (x > -12 && z < 2.5 && z > -10) return false; // hall
      if (x > -11.5 && x < 21.5 && z > 1.5 && z < 16.5) return false; // rock garden
      if (pondD(x, z) < 0.6) return false;
      if (Math.hypot(x + 15, z + 2) < 4) return false; // shishi-odoshi corner stays open
      const n = path.curve; // keep the path clear
      for (let s = ENG; s <= L; s += 1.5) { const p = path.at(s); if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return false; }
      return true;
    };
    // behind the wall (seen over it) and around the stroll garden
    for (let i = 0; i < 1600 && maples.flat().length < 150; i++) {
      const x = R.range(-70, 40), z = R.range(-35, 70);
      const inStroll = x < -11; const behindWall = z > 17 && x > -14;
      if (!inStroll && !behindWall && !(x > 21.5)) continue;
      if (!free(x, z, 2.6)) continue;
      if (behindWall && Math.abs(x - (7 - (z - 1) * 5 / 71)) < 5 + z * 0.06 && z < 80) continue; // keep the pagoda visible
      if (inStroll && R.chance(0.15) === false && Math.hypot(x + 30, z - 5) > 30) continue;
      // groves and glades instead of an even orchard: dense where the noise is high, open lawn where it is low
      const grove = fbm(x * 0.07 + 11, z * 0.07 - 4, 3); if (grove < 0.4 || R() > smooth(0.4, 0.62, grove)) continue;
      maples[pickKind()].push({ x, y: groundH(x, z), z, ry: R() * 6, s: R.range(0.65, 1.4), v: R.int(0, 1) });
    }
    for (let i = 0; i < 600 && pines.flat().length < 26; i++) { const x = R.range(-60, 30), z = R.range(-25, 35); if (!(x < -11 || z > 17 || x > 21.5)) continue; if (!free(x, z, 2.2)) continue; if (z > 17 && Math.abs(x - (7 - (z - 1) * 5 / 71)) < 5 + z * 0.06) continue; pines[R.int(0, 1)].push({ x, y: groundH(x, z), z, ry: R() * 6, s: R.range(0.9, 1.4) }); }
    // a special maple leaning over the pond near the bridge
    maples[0].push({ x: -29, y: 0, z: 14.5, ry: 2, s: 1.3, rz: 0.12 });
    maples[1].push({ x: -24, y: 0, z: -3.5, ry: 1, s: 1.2 });
    const bushGs = [0, 1, 2].map(() => {
      const parts = [], n = R.int(2, 4);
      for (let k = 0; k < n; k++) { const g = rockGeo(R, { r: R.range(0.55, 0.85), flat: 0.62, detail: 3, cut: 0 }); g.translate(R.range(-0.7, 0.7) * (k ? 1 : 0), 0.28, R.range(-0.5, 0.5) * (k ? 1 : 0)); parts.push(g); }
      return mergeGeometries(parts);
    });
    for (let i = 0; i < 900 && bushes.length < 90; i++) {
      const x = R.range(-55, -10), z = R.range(-20, 30); if (!free(x, z, 2.4)) continue; if (pondD(x, z) > 7) continue;
      const red = R.chance(0.3);
      const bs = R.range(0.55, 1.0); bushes.push({ x, y: groundH(x, z) - 0.05, z, ry: R() * 6, s: bs, sy: bs * R.range(0.8, 1.1), k: i % 3, color: red ? new THREE.Color().setHSL(R.range(0.96, 1.0), 0.5, R.range(0.2, 0.27)) : new THREE.Color().setHSL(R.range(0.22, 0.28), 0.42, R.range(0.2, 0.28)) });
    }
    const trunkMat = stdMat({ detail: 0.6, detailScale: 3 });
    mv.forEach((vs, i) => vs.forEach((v, j) => { const l = maples[i].filter((m) => (m.v ?? 0) === j); if (!l.length) return; root.add(instanced(v.trunk, trunkMat, l)); root.add(instanced(v.crown, mf[i].m, l, { depth: mf[i].d })); }));
    // fallen leaves under every maple
    {
      const lq = new THREE.PlaneGeometry(1, 1); lq.rotateX(-Math.PI / 2);
      KINDS.forEach((k, i) => {
        const l = maples[i].filter((m) => m.y > -0.2 && !(m.x > -11.5 && m.x < 21.5 && m.z > 1.5 && m.z < 16.5)).map((m) => ({ x: m.x + R.range(-0.5, 0.5), y: m.y + 0.03 + i * 0.004, z: m.z + R.range(-0.5, 0.5), ry: R() * 6, s: m.s * R.range(5, 7), sy: 1 }));
        if (l.length) root.add(instanced(lq, foliage(litterTex(R() * 1e3 | 0, k.pal), { wind: 0, emissive: 0.1, shadow: false }).m, l, { shadow: false }));
      });
    }
    pineGeos.forEach((v, i) => { root.add(instanced(v.trunk, trunkMat, pines[i])); root.add(instanced(v.crown, pf.m, pines[i], { depth: pf.d })); });
    const bushM = stdMat({ vertexColors: false, detail: 0.7, detailScale: 16, roughness: 1 });
    bushGs.forEach((g, k) => { const l = bushes.filter((b) => b.k === k); if (l.length) root.add(instanced(g, bushM, l)); });

    // ---------- lanterns ----------
    {
      const lg = stoneLanternGeo(R, { h: 2.0, moss: 0.5 });
      const lm = stdMat({ detail: 0.6, detailScale: 3 });
      const list = [];
      for (const s of [ENG + 7.5, ENG + 22, L - 16]) { const p = path.at(s), sd = path.side(s), off = s < ENG + 10 ? 2.8 : 1.8; const x = p.x + sd.x * off, z = p.z + sd.z * off; list.push({ x, y: groundH(x, z), z, ry: R() * 6, s: 1 }); }
      root.add(instanced(lg, lm, list));
      // snow-viewing lantern (yukimi-dōrō) standing at the water's edge
      const b = new Builder();
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; const leg = cylB(0.06, 0.08, 1.0, 6); b.add(leg, '#857f76', [Math.cos(a) * 0.45, -0.1, Math.sin(a) * 0.45], [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], [1, 1, 1], { order: 'XYZ' }); }
      b.add(cylB(0.38, 0.3, 0.12, 6), '#857f76', [0, 0.85, 0]); b.add(boxB(0.42, 0.36, 0.42), '#857f76', [0, 0.95, 0]); b.add(boxB(0.25, 0.22, 0.44), '#1e1b16', [0, 1.02, 0]);
      const roof = new THREE.ConeGeometry(1.05, 0.38, 6); roof.translate(0, 0.19, 0); b.add(roof, '#7d8070', [0, 1.3, 0]);
      b.add(new THREE.SphereGeometry(0.1, 8, 6), '#857f76', [0, 1.72, 0]);
      const yk = new THREE.Mesh(b.build(), stdMat({ detail: 0.8, detailScale: 4 })); yk.castShadow = true; yk.position.set(-31.5, -0.1, 3.5 - 7.6 + 7.4); root.add(yk);
      yk.position.set(-35.5, -0.2, 3.2);
    }

    // ---------- shishi-odoshi with stone basin ----------
    let arm = null; const shishiPos = new THREE.Vector3();
    {
      const s = ENG + 12, p = path.at(s), sd = path.side(s);
      shishiPos.set(p.x + sd.x * 3.4, 0, p.z + sd.z * 3.4); shishiPos.y = groundH(shishiPos.x, shishiPos.z);
      const g = new THREE.Group(); g.position.copy(shishiPos); g.rotation.y = Math.atan2(sd.x, sd.z) + Math.PI / 2; root.add(g);
      const b = new Builder();
      b.add(rockGeo(R, { r: 0.55, flat: 0.8, detail: 3 }), '#7e7a72', [0.6, 0, 0]);
      b.add(new THREE.CylinderGeometry(0.4, 0.45, 0.05, 16).translate(0, 0.25, 0), '#1e2a2a', [0.6, 0, 0]);
      for (const k of [-1, 1]) b.add(cylB(0.04, 0.04, 0.75, 6), '#8a8a50', [-0.2, 0, k * 0.12]);
      b.add(cylB(0.045, 0.045, 1.4, 6), '#8a8a50', [-0.9, 0, 0]); // spout post
      b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6).rotateZ(Math.PI / 2), '#8a8a50', [-0.65, 1.32, 0]);
      b.add(rockGeo(R, { r: 0.22, flat: 0.6 }), '#5d5a54', [0.75, 0, 0.0]);
      // yotsume-gaki bamboo fence behind, a mossy bed with stones and ferns
      for (let z = -2.2; z <= 2.21; z += 1.1) b.add(cylB(0.045, 0.045, 1.15, 6), '#7a6a48', [-1.7, 0, z]);
      for (const y of [0.35, 0.65, 0.95]) b.add(new THREE.CylinderGeometry(0.025, 0.025, 4.5, 6).rotateX(Math.PI / 2), '#a89858', [-1.65, y, 0]);
      for (let z = -2.0; z <= 2.0; z += 0.27) b.add(cylB(0.02, 0.02, 1.05, 5), '#9a8a50', [-1.72, 0, z]);
      for (let k = 0; k < 5; k++) b.add(rockGeo(R, { r: R.range(0.15, 0.32), flat: 0.6 }), '#68645c', [R.range(-1.4, 1.2), -0.02, R.range(-1.6, 1.6)]);
      b.add(rockGeo(R, { r: 2.0, flat: 0.06, detail: 2, cut: 0 }), '#4e6c26', [-0.2, -0.02, 0], [0, 0, 0], [1, 1, 1.15], { jitter: 0.25 });
      const base = new THREE.Mesh(b.build(), stdMat({ detail: 0.5, detailScale: 5 })); base.castShadow = true; g.add(base);
      {
        const [fc, fx] = canvas(128, 128);
        for (let f = 0; f < 7; f++) {
          const a0 = -Math.PI / 2 + (f - 3) * 0.32, len = 50 + (f % 3) * 8; fx.strokeStyle = '#3e5a1e'; fx.lineWidth = 2;
          const ex = 64 + Math.cos(a0) * len, ey = 124 + Math.sin(a0) * len; fx.beginPath(); fx.moveTo(64, 124); fx.quadraticCurveTo(64 + Math.cos(a0) * len * 0.5, 124 + Math.sin(a0) * len * 0.7, ex, ey); fx.stroke();
          for (let i = 2; i < 14; i++) { const u = i / 14, px = 64 + (ex - 64) * u, py = 124 + (ey - 124) * u, l = 10 * (1 - u * 0.7); fx.fillStyle = i % 2 ? '#7aae3a' : '#6a9e32'; for (const sg of [-1, 1]) { fx.beginPath(); fx.ellipse(px + Math.cos(a0 + sg * 1.3) * l * 0.5, py + Math.sin(a0 + sg * 1.3) * l * 0.5, l * 0.5, 2.2, a0 + sg * 1.3, 0, TAU); fx.fill(); } }
        }
        const ft = toTex(fc);
        const fg = mergeGeometries([0, 1, 2].map((i) => { const q = new THREE.PlaneGeometry(0.9, 0.9); q.translate(0, 0.42, 0); q.rotateY(i * Math.PI / 3); return q; }));
        const fl = []; for (let k = 0; k < 9; k++) fl.push({ x: R.range(-1.5, 0.2), y: 0, z: R.range(-1.9, 1.9), ry: R() * 6, s: R.range(0.7, 1.2) });
        g.add(instanced(fg, Object.assign(stdMat({ map: ft, vertexColors: false, alphaTest: 0.4, side: THREE.DoubleSide, wind: 0.3, windH: 1, roughness: 0.8 }), { emissive: new THREE.Color('#3a5a1c'), emissiveMap: ft }), fl));
      }
      const ag = new THREE.CylinderGeometry(0.055, 0.055, 1.3, 8); ag.rotateZ(Math.PI / 2); ag.translate(0.15, 0, 0);
      arm = new THREE.Mesh(ag, stdMat({ vertexColors: false, color: '#9aa050', roughness: 0.4 })); arm.position.set(-0.2, 0.72, 0); arm.castShadow = true; g.add(arm);
      const water = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.01, 16), new THREE.MeshStandardMaterial({ color: '#203436', roughness: 0.05 })); water.position.set(0.6, 0.27, 0); g.add(water);
    }

    // ---------- the red arched bridge ----------
    let bridgeTop = new THREE.Vector3();
    {
      const A = new THREE.Vector3(-38.5, 0.12, 7.6), B = new THREE.Vector3(-27.4, 0.12, 14.4), H = 1.3;
      const at = (u) => new THREE.Vector3().lerpVectors(A, B, u).setY(lerp(A.y, B.y, u) + H * (1 - (2 * u - 1) ** 2));
      const dir = B.clone().sub(A).setY(0).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x);
      const b = new Builder(), N = 24, W = 0.95;
      for (let i = 0; i < N; i++) {
        const u0 = i / N, u1 = (i + 1) / N, p0 = at(u0), p1 = at(u1), m = p0.clone().add(p1).multiplyScalar(0.5);
        const len = p0.distanceTo(p1), pitch = Math.atan2(p1.y - p0.y, Math.hypot(p1.x - p0.x, p1.z - p0.z));
        const ry = Math.atan2(dir.x, dir.z);
        b.add(new THREE.BoxGeometry(W * 2, 0.12, len + 0.02), '#6a4a30', [m.x, m.y - 0.06, m.z], [-pitch, ry, 0], [1, 1, 1], { order: 'YXZ' });
        for (const k of [-1, 1]) {
          b.add(new THREE.BoxGeometry(0.1, 0.1, len + 0.02), COL.shu, [m.x + side.x * W * k, m.y + 0.85, m.z + side.z * W * k], [-pitch, ry, 0], [1, 1, 1], { order: 'YXZ' });
          b.add(new THREE.BoxGeometry(0.07, 0.07, len + 0.02), COL.shu, [m.x + side.x * W * k, m.y + 0.4, m.z + side.z * W * k], [-pitch, ry, 0], [1, 1, 1], { order: 'YXZ' });
          b.add(new THREE.BoxGeometry(0.12, 0.25, len + 0.02), COL.shu, [m.x + side.x * W * k, m.y - 0.15, m.z + side.z * W * k], [-pitch, ry, 0], [1, 1, 1], { order: 'YXZ' });
        }
        if (i % 4 === 0 || i === N - 1) for (const k of [-1, 1]) {
          const pp = i === N - 1 ? p1 : p0;
          b.add(cylB(0.07, 0.07, 1.05, 8), COL.shu, [pp.x + side.x * W * k, pp.y - 0.1, pp.z + side.z * W * k]);
          if (i === 0 || i === N - 1) { b.add(new THREE.SphereGeometry(0.075, 10, 8), '#9a7a36', [pp.x + side.x * W * k, pp.y + 1.03, pp.z + side.z * W * k], [0, 0, 0], [1, 1.3, 1]); }
        }
        // piers
        if (i === 6 || i === 17) for (const k of [-1, 1]) b.add(cylB(0.09, 0.09, 2.0, 8), COL.shuDark, [m.x + side.x * W * 0.7 * k, -1.2, m.z + side.z * W * 0.7 * k]);
      }
      const br = new THREE.Mesh(b.build(), stdMat({ roughness: 0.55, side: THREE.DoubleSide })); br.castShadow = br.receiveShadow = true; root.add(br);
      bridgeTop = at(0.5);
    }

    // ---------- water, koi, floating leaves ----------
    const waterMat = stdMat({ vertexColors: false, color: '#2c463c', roughness: 0.08, refl: 0.95, reflRough: 0.012, transparent: true, waterAlpha: 0.7, reflBase: 0.62 });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(40, 34, 20, 17).rotateX(-Math.PI / 2), waterMat);
    water.position.set(-31, WATER_Y, 9); water.userData.mirror = true; water.renderOrder = 2; root.add(water);
    const koiG = (() => {
      const b = new Builder();
      b.add(new THREE.SphereGeometry(0.1, 10, 8), '#ffffff', [0, 0, 0], [0, 0, 0], [0.9, 0.55, 3.0]);
      const tail = new THREE.ConeGeometry(0.1, 0.22, 4); tail.rotateX(-Math.PI / 2); tail.scale(1, 0.2, 1);
      b.add(tail, '#ffffff', [0, 0, -0.36]);
      for (const k of [-1, 1]) { const fin = new THREE.PlaneGeometry(0.1, 0.07); fin.rotateX(-Math.PI / 2); b.add(fin, '#ffffff', [k * 0.1, -0.02, 0.08], [0, 0, k * 0.4]); }
      return b.build();
    })();
    const koiCols = ['#ff6a1a', '#f4f0e8', '#ff8c2a', '#e83a18', '#f2c040', '#ffffff', '#ff5010', '#1a1a1a'];
    const kois = [];
    for (let i = 0; i < 26; i++) {
      const lobe = R.chance(0.65) ? [-27, 4, 6] : [-38, 18, 4.5];
      kois.push({ cx: lobe[0] + R.range(-1.5, 1.5), cz: lobe[1] + R.range(-1.5, 1.5), r: R.range(1.5, lobe[2]), sp: R.range(0.08, 0.18) * (R.chance(0.5) ? 1 : -1), ph: R() * TAU, d: R.range(0.3, 0.55), s: R.range(0.8, 1.5), color: R.pick(koiCols), wob: R() * 10 });
    }
    const koiMesh = new THREE.InstancedMesh(koiG, stdMat({ roughness: 0.35, emissive: new THREE.Color('#200800') }), kois.length);
    kois.forEach((k, i) => koiMesh.setColorAt(i, new THREE.Color(k.color)));
    koiMesh.instanceColor.needsUpdate = true; koiMesh.frustumCulled = false; root.add(koiMesh);
    const leafT = mapleTex(['#d23a16', '#f0a030', '#c42a20', '#e8602a']);
    const fl = []; for (let i = 0; i < 140; i++) { let x, z; do { x = R.range(-45, -18); z = R.range(-3, 25); } while (pondD(x, z) > -0.6); fl.push({ x, z, a: R() * TAU, sp: R.range(0.02, 0.06), t: R.int(0, 3), s: R.range(0.09, 0.14) }); }
    const lq = new THREE.PlaneGeometry(1, 1); lq.rotateX(-Math.PI / 2);
    const leafMeshes = [0, 1, 2, 3].map((k) => {
      const g = lq.clone(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + k) / 4);
      const list = fl.filter((f) => f.t === k);
      const m = new THREE.InstancedMesh(g, stdMat({ map: leafT, vertexColors: false, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6 }), Math.max(1, list.length));
      m.userData.list = list; m.frustumCulled = false; root.add(m); return m;
    });

    // ---------- air ----------
    const falling = particleField({ count: 380, box: [30, 14, 30], kind: 'leaf', map: leafT, atlas: 4, size: 0.12, fall: 0.5, drift: 0.5, spin: 1.3, blending: THREE.NormalBlending, intensity: 1.1, seed: R() * 1e4 | 0 });
    const motes = particleField({ count: 500, box: [22, 10, 22], kind: 'motes', color: '#ffd8a0', size: 0.03, intensity: 2.2, drift: 0.5, fall: 0.01, seed: R() * 1e4 | 0 });
    root.add(falling, motes);

    // ---------- camera ----------
    const keys = [[0, 0], [30, 9.5], [40, 11.6], [96, 12.2], [112, 15.5], [140, ENG - 0.5], [156, ENG + 4], [175, ENG + 8.6], [196, ENG + 10.6], [255, L - 9], [282, L - 0.6], [300, L]];
    const looks = [
      { t0: 22, t1: 106, at: [6.6, 0.9, 10], w: 0.93, ease: 10 },
      { t0: 108, t1: 136, at: [-20, 2, -2], w: 0.25, ease: 8 },
      { t0: 162, t1: 204, at: [shishiPos.x, shishiPos.y + 0.6, shishiPos.z], w: 0.82, ease: 8 },
      { t0: 200, t1: 252, at: [-28, -0.4, 5], w: 0.55, ease: 10 },
      { t0: 268, t1: 305, at: [-4, 1.2, -1], w: 0.88, ease: 12 },
    ];
    const rig = new Rig(path, keys, looks, { height: 1.6, ahead: 6, pitch: -0.02, heightFn: (t) => 1.62 - 0.5 * smooth(40, 52, t) * (1 - smooth(90, 102, t)) });

    // ---------- people: a monk raking the gravel on the far side, a visitor sitting on the edge of the veranda ----------
    const P = (o) => personParts(rng(R() * 1e6 | 0), o);
    const crowd = new Crowd([P({ outfit: 'samue', tool: 'rake', arms: ['hold', 'hold'], split: 'arms' }), P({ outfit: R.pick(['elder', 'kimono', 'yukata']), pose: 'sit' })], stdMat({ roughness: 0.85 }));
    let monkX = 12;
    for (let i = 0; i < 40; i++) { const x = 8 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.5; if (islands.every((is) => Math.hypot(is.x - x, is.z - 14.3) > is.r + 1.6)) { monkX = x; break; } }
    crowd.add(0, { x: monkX, y: 0.02, z: 14.3, ry: Math.PI + 0.25 }, 'rake');
    crowd.add(1, { x: 2.0, y: 0.25, z: 1.85, ry: 0.35 }, 'look');
    root.add(crowd.finish());

    // shishi-odoshi animation state
    const period = 19;
    return {
      root, fx: [falling, motes],
      update(t, dt, cam) {
        const s = rig.apply(cam, t);
        crowd.members[0].x = monkX - 0.6 + 0.6 * Math.cos(t * 0.035); crowd.update(t);
        // arm slowly fills, tips, strikes, returns
        const ph = ((t + 13) % period) / period;
        const tilt = ph < 0.9 ? -0.32 + ph * 0.05 : lerp(-0.27, 0.5, Math.sin(((ph - 0.9) / 0.1) * Math.PI));
        arm.rotation.z = tilt;
        // koi swimming
        const o = new THREE.Object3D();
        kois.forEach((k, i) => {
          const a = k.ph + t * k.sp, w = Math.sin(t * 0.3 + k.wob) * 0.6;
          o.position.set(k.cx + Math.cos(a) * (k.r + w), WATER_Y - k.d, k.cz + Math.sin(a) * (k.r + w) * 0.8);
          o.rotation.set(0, Math.atan2(-Math.sin(a) * Math.sign(k.sp), Math.cos(a) * Math.sign(k.sp) * 0.8) + Math.sin(t * 3 + k.wob) * 0.15, 0);
          o.scale.setScalar(k.s); o.updateMatrix(); koiMesh.setMatrixAt(i, o.matrix);
        });
        koiMesh.instanceMatrix.needsUpdate = true;
        for (const m of leafMeshes) {
          m.userData.list.forEach((f, i) => { o.position.set(f.x + Math.sin(t * f.sp + f.a) * 0.6, WATER_Y + 0.01, f.z + Math.cos(t * f.sp * 0.8 + f.a) * 0.6); o.rotation.set(0, f.a + t * f.sp, 0); o.scale.setScalar(f.s * 1.6); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
          m.instanceMatrix.needsUpdate = true;
        }
        const near = { water: clamp(1 - (Math.hypot(cam.position.x + 30, cam.position.z - 9) - 6) / 14, 0.1, 1) };
        return { speed: rig.speed, near, wood: s < ENG };
      },
      env(t) {
        return {
          sky: { top: '#5f8cc4', hor: '#f6cf9a', bot: '#c8b090', sunDir, sunCol: '#ffc88a', sunGlow: 2.4, halo: 1.1, cloud: 0.25, cloudCol: '#d0a890', cloudLit: '#fff0d8', cum: 1, cumH: 0.15, cumCol: '#b8a0a8', cumLit: '#fff2de', cumSeed: 2.1, haze: 0.6 },
          fog: { color: '#e4cca8', density: 0.009 },
          hemi: { sky: '#c4cce0', ground: '#8a6a4c', i: 2.2 },
          sun: { dir: sunDir, color: '#ffc27c', i: 3.9, range: 28 },
          exposure: 1.08, bloom: 0.3, thresh: 1.25, rays: 0.35, sat: 1.12, contrast: 1.05, tint: [1.03, 1.0, 0.95], lift: [0.012, 0.008, 0.01], vign: 0.45,
          refl: { y: WATER_Y }, wind: 0.6,
        };
      },
    };
  },
};
