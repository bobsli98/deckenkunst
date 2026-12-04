// 8 · 雪見風呂 – a winter night at a mountain inn: snow falls past lit shoji, stone lanterns glow along the path,
// a roofed wooden corridor leads to the outdoor rock bath. Steam rises into the moonlight, the valley lies white below.
import * as THREE from 'three';
import { rng, Path, heightMesh, Builder, boxB, cylB, clamp, smooth, fbm, lerp, roundNormals, TAU } from '../util.js';
import { stdMat, makeGlowMap, glowMat } from '../mats.js';
import { Rig } from '../camera.js';
import { instanced, houseGeo, cedarGeos, stoneLanternGeo, roofInto, umbrellaGeo } from '../props.js';
import { foliage, rockGeo, ridges, mistSheets, cloudTex } from '../scenery.js';
import { clumpTex, canvas, toTex, shojiTex, norenTex, chochinTex, smokeTex, glowTex } from '../textures.js';
import { particleField, glowSprites } from '../fx.js';
import { personParts, personGeo, outfit, Crowd } from '../people.js';

const SNOW = '#e6ecf6', ROOF = '#d8dfea';
const WALK_Y = 0.42;            // corridor floor
const BATH = new THREE.Vector2(2.5, -66), BW = -0.32; // bath centre, water level

// bath outline: a lumpy ellipse
const bathR = (a) => 1 + 0.13 * Math.sin(3 * a + 1) + 0.07 * Math.sin(5 * a + 2.5);
const bathD = (x, z) => { const dx = (x - BATH.x) / 5.6, dz = (z - BATH.y) / 4.4, a = Math.atan2(dz, dx); return Math.hypot(dx, dz) / bathR(a); }; // <1 inside

function moonTex() {
  const [c, x] = canvas(256, 256);
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(220,230,255,0.35)'); g.addColorStop(0.5, 'rgba(160,180,255,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.fillStyle = 'rgba(150,160,190,0.35)'; for (const [a, b, r] of [[112, 118, 9], [140, 132, 6], [124, 146, 7], [138, 110, 4]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
  return toTex(c);
}

export default {
  id: 'onsen', audio: 'onsen',
  title: { jp: '雪見風呂', de: 'Bad im Schnee', sub: 'Winternacht im Bergonsen', hanko: '冬' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const moonDir = new THREE.Vector3(0.22, 0.42, -0.88).normalize();
    const lights = [];
    const sb = new Builder();

    // ---------- path: snowy approach, the inn's entrance, the corridor, round the bath ----------
    const pts = [[0.6, 0, 26], [0, 0, 14], [-0.8, 0, 2], [-1.2, 0, -10], [-0.4, 0, -22], [0, WALK_Y, -30], [0, WALK_Y, -40], [0, WALK_Y, -51], [-1.4, 0.15, -56.5], [-4.6, 0.1, -60], [-5.6, 0.1, -65.5], [-4.2, 0.1, -71], [-1.5, 0.1, -73.5]];
    const path = new Path(pts, false, 0.5); const L = path.length;
    const sAt = (x, z) => path.nearest(x, z, 0.25).s;
    const CORR = [-29, -53];  // the corridor's z range

    // ---------- ground: deep snow, a trodden path, the hollow of the bath, the drop into the valley ----------
    const pathD = (x, z) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) { const [ax, , az] = pts[i], [bx, , bz] = pts[i + 1], vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1); d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t)); } return d; };
    const groundH = (x, z) => {
      let h = 0.12 + (fbm(x * 0.12, z * 0.12, 3) - 0.5) * 0.5 + smooth(10, 40, Math.abs(x)) * (fbm(x * 0.03, z * 0.03, 2) * 9);
      h = lerp(0.02, h, smooth(1.0, 2.2, pathD(x, z)));
      const bd = bathD(x, z); if (bd < 1.25) h = lerp(-1.0, h, smooth(0.92, 1.25, bd));
      h -= smooth(-76, -92, z) * 40 * (0.8 + fbm(x * 0.05, 1, 2) * 0.4); // the slope down into the valley
      return h;
    };
    const cSnow = new THREE.Color(SNOW), cBlue = new THREE.Color('#b8c4dc'), cTrod = new THREE.Color('#8a8e98'), cStone = new THREE.Color('#4a4a50');
    const g = heightMesh(-60, -110, 60, 40, 0.75, groundH, (x, z, y, c) => {
      c.copy(cSnow).lerp(cBlue, fbm(x * 0.2, z * 0.2, 3) * 0.6);
      c.lerp(cTrod, smooth(1.4, 0.5, pathD(x, z)) * 0.55);
      if (bathD(x, z) < 1.05) c.copy(cStone);
    });
    const ground = new THREE.Mesh(g, stdMat({ roughness: 0.75, detail: 0.35, detailScale: 3, glow: 1 })); ground.receiveShadow = true; root.add(ground);
    // stepping stones along the path, half buried in snow
    {
      const st = [];
      for (let s = 2; s < L; s += 0.75) { const p = path.at(s); if (p.z < CORR[0] + 1.5 && p.z > CORR[1] - 1) continue; st.push({ x: p.x + R.range(-0.15, 0.15), y: Math.max(groundH(p.x, p.z), 0) - 0.02, z: p.z, ry: R() * 6, s: R.range(0.55, 0.7), sy: 0.35 }); }
      root.add(instanced(rockGeo(R, { r: 0.5, flat: 0.3, detail: 1 }), stdMat({ vertexColors: false, color: '#8a8c94', roughness: 0.8, glow: 1 }), st));
    }

    // ---------- the inn: two storeys with lit shoji, snow on every roof ----------
    const winB = new Builder();
    const shoji = (x, y, z, w, h, ry) => { const p = new THREE.PlaneGeometry(w, h); winB.add(p, '#ffffff', [x, y, z], [0, ry, 0]); };
    { // main building along the left of the approach, facing +x
      const hx = -11, hz = -8, w = 26, d = 11;
      sb.add(houseGeo(R, { w, d, h: 3.1, floors: 2, roof: ROOF, wall: '#c8b89c', frame: '#2a1e16' }), '#fff', [hx, -0.1, hz], [0, Math.PI / 2, 0], [1, 1, 1], { keepColor: true });
      for (let i = 0; i < 9; i++) {
        const z = hz - w / 2 + 1.6 + i * 2.85;
        if (Math.abs(z - (-3)) > 2) { shoji(hx + d / 2 + 0.03, 1.4, z, 2.2, 1.6, Math.PI / 2); lights.push({ x: hx + d / 2 + 1, z, r: 2.4, color: [1, 0.7, 0.4], i: 1.1 }); }
        shoji(hx + d / 2 + 0.03, 4.55, z, 2.0, 1.3, Math.PI / 2); lights.push({ x: hx + d / 2 + 1.4, z, r: 2.2, color: [1, 0.72, 0.42], i: 0.6 });
        sb.add(boxB(0.12, 0.08, 2.3), '#2a1e16', [hx + d / 2 + 0.06, 3.8, z]); // balcony rail
      }
      // entrance: a porch roof, noren, two big lanterns
      const ez = -3, ex = hx + d / 2;
      roofInto(sb, { x: ex + 1.4, y: 2.7, z: ez, w: 3.2, d: 2.4, pitch: 0.45, over: 0.4, color: ROOF, rotY: Math.PI / 2 });
      for (const dz of [-1.5, 1.5]) sb.add(boxB(0.16, 2.75, 0.16), '#3a2a1e', [ex + 2.4, 0, ez + dz]);
      sb.add(boxB(3.0, 0.04, 3.2), '#3a2a1e', [ex + 1.4, 2.66, ez]);
      sb.add(boxB(0.05, 2.3, 2.6), '#2a1a12', [ex + 0.02, 0, ez]);
      { // noren in three strips with slits, swaying a little
        const nt = norenTex(' ゆ ', { bg: '#1d2a4a', fg: '#f2ece0', panels: 3 }), nmat = stdMat({ map: nt, vertexColors: false, side: THREE.DoubleSide, emissive: new THREE.Color('#ffb070'), emissiveIntensity: 0.12, glow: 1, wind: 0.08, windH: 1 }), nb = new Builder();
        for (let i = 0; i < 3; i++) { const pg = new THREE.PlaneGeometry(0.6, 0.95); const uv = pg.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setX(j, (i + 0.04 + uv.getX(j) * 0.92) / 3); nb.add(pg, '#fff', [(i - 1) * 0.64, 0, 0]); }
        const nm = new THREE.Mesh(nb.build(), nmat);
        nm.position.set(ex + 0.12, 1.85, ez); nm.rotation.y = Math.PI / 2; root.add(nm); sb.add(cylB(0.025, 0.025, 2.2, 6), '#5a4030', [ex + 0.14, 2.34, ez - 1.1], [Math.PI / 2, 0, 0]);
      }
      lights.push({ x: ex + 0.8, z: ez, r: 3, color: [1, 0.65, 0.35], i: 2.2 });
      const lt = chochinTex('雪月', { bg: '#f2e6cc', fg: '#2a1408' });
      for (const dz of [-1.9, 1.9]) {
        const lp = []; for (let i = 0; i <= 12; i++) { const v = i / 12; lp.push(new THREE.Vector2(0.3 * Math.pow(Math.sin(v * Math.PI), 0.55) + 0.04, (v - 0.5) * 0.9)); }
        const lm = new THREE.Mesh(new THREE.LatheGeometry(lp, 18), stdMat({ map: lt, vertexColors: false, emissive: new THREE.Color('#ffc080'), emissiveIntensity: 1.6, roughness: 0.8 })); lm.material.emissiveMap = lt;
        lm.position.set(ex + 2.2, 2.0, ez + dz); lm.rotation.y = Math.PI / 2; root.add(lm);
        lights.push({ x: ex + 2.2, z: ez + dz, r: 3.2, color: [1, 0.72, 0.4], i: 2.4 });
      }
    }
    { // annex across the path, and the bath house next to the pool
      sb.add(houseGeo(R, { w: 14, d: 8, h: 3.0, floors: 1, roof: ROOF, wall: '#b8a688', frame: '#2a1e16' }), '#fff', [12, -0.1, -14], [0, -Math.PI / 2, 0], [1, 1, 1], { keepColor: true });
      for (let i = 0; i < 4; i++) { const z = -19 + i * 3.3; shoji(8 - 0.03, 1.4, z, 2.2, 1.5, -Math.PI / 2); lights.push({ x: 7, z, r: 2.4, color: [1, 0.7, 0.4], i: 1.0 }); }
      sb.add(houseGeo(R, { w: 8, d: 6, h: 2.8, floors: 1, roof: ROOF, wall: '#a89878', frame: '#2a1e16' }), '#fff', [-9.5, -0.1, -58], [0, Math.PI / 2, 0], [1, 1, 1], { keepColor: true });
      shoji(-6.5 + 0.03, 1.3, -58, 3, 1.6, Math.PI / 2); lights.push({ x: -5.5, z: -58, r: 3, color: [1, 0.7, 0.4], i: 1.2 });
      // more inn buildings and village roofs further back
      for (const [x, z, w, d, ry] of [[-24, 8, 12, 9, 0.1], [-26, -22, 14, 9, -0.05], [22, 4, 12, 8, 0.2], [24, -30, 10, 8, -0.1], [-30, -45, 12, 10, 0.3]]) {
        sb.add(houseGeo(R, { w, d, h: 3, floors: R() < 0.5 ? 2 : 1, roof: ROOF, wall: '#a89878', frame: '#2a1e16' }), '#fff', [x, groundH(x, z) - 0.2, z], [0, ry, 0], [1, 1, 1], { keepColor: true });
        lights.push({ x: x + R.range(-3, 3), z: z + d / 2 + 1, r: 3, color: [1, 0.68, 0.38], i: 0.8 });
      }
    }
    { const sm = shojiTex(4, 4, true), m = new THREE.Mesh(winB.build(), stdMat({ map: sm, vertexColors: false, emissive: new THREE.Color('#ffb868'), emissiveIntensity: 1.25, roughness: 0.9, side: THREE.DoubleSide })); m.material.emissiveMap = sm; root.add(m); }

    // ---------- the roofed corridor ----------
    {
      const [z0, z1] = CORR, wcol = '#7a6a5a';
      for (let z = z0; z > z1; z -= 0.22) sb.add(boxB(2.4, 0.06, 0.2), new THREE.Color(wcol).multiplyScalar(R.range(0.85, 1.1)), [0, WALK_Y - 0.06, z - 0.11]);
      sb.add(boxB(2.6, WALK_Y - 0.06, z0 - z1), '#3a2a1e', [0, -0.05, (z0 + z1) / 2]);
      for (let z = z0 - 0.2; z >= z1; z -= 2.4) for (const k of [-1, 1]) { sb.add(boxB(0.14, 2.5, 0.14), '#4a3424', [k * 1.15, WALK_Y, z]); }
      for (const k of [-1, 1]) { sb.add(boxB(0.08, 0.08, z0 - z1), '#4a3424', [k * 1.15, WALK_Y + 0.8, (z0 + z1) / 2]); sb.add(boxB(0.18, 0.2, z0 - z1 + 0.4), '#3a2a1e', [k * 1.15, WALK_Y + 2.45, (z0 + z1) / 2]); }
      roofInto(sb, { x: 0, y: WALK_Y + 2.6, z: (z0 + z1) / 2, w: z0 - z1, d: 2.4, pitch: 0.42, over: 0.55, color: ROOF, rotY: Math.PI / 2, hip: false });
      sb.add(boxB(2.5, 0.04, z0 - z1 + 0.4), '#4a3828', [0, WALK_Y + 2.56, (z0 + z1) / 2]); // board ceiling
      for (const k of [-1, 1]) { sb.add(boxB(0.12, 0.05, z0 - z1), SNOW, [k * 1.15, WALK_Y + 0.84, (z0 + z1) / 2]); }
      const ice = new Builder();
      for (const k of [-1, 1]) for (let z = z0; z > z1; z -= R.range(0.2, 0.5)) if (R() < 0.6) { const l = R.range(0.08, 0.45); const c = new THREE.ConeGeometry(0.025, l, 5); c.rotateX(Math.PI); c.translate(0, -l / 2, 0); ice.add(c, '#dfeaff', [k * 1.76, WALK_Y + 2.58, z]); }
      for (let z = -8 - 13; z < -8 + 13; z += R.range(0.2, 0.5)) if (R() < 0.6) { const l = R.range(0.1, 0.6); const c = new THREE.ConeGeometry(0.03, l, 5); c.rotateX(Math.PI); c.translate(0, -l / 2, 0); ice.add(c, '#dfeaff', [-11 + 5.5 + 0.6, 6.18, z]); }
      const im = new THREE.Mesh(ice.build(), stdMat({ roughness: 0.1, transparent: true, opacity: 0.8, emissive: new THREE.Color('#304060'), glow: 1 })); root.add(im);
      // step up at both ends
      sb.add(boxB(1.6, 0.2, 0.5), '#6a6a70', [0, 0, z0 + 0.4]); sb.add(boxB(1.6, 0.2, 0.5), '#6a6a70', [-0.2, 0, z1 - 0.5]);
      // hanging lanterns along the corridor
      const lp = []; for (let i = 0; i <= 10; i++) { const v = i / 10; lp.push(new THREE.Vector2(0.15 * Math.pow(Math.sin(v * Math.PI), 0.55) + 0.025, (v - 0.5) * 0.4)); }
      const lt = chochinTex('ゆ', { bg: '#f4ead4', fg: '#9a2010' }), lg = new THREE.LatheGeometry(lp, 14), list = [];
      // hung from the side beams, alternating left and right, so they hang beside the walker's head, not in front of it
      for (let z = z0 - 2.5, k = 1; z > z1 + 1; z -= 4.8, k = -k) { const x = k * 0.92; list.push({ x, y: WALK_Y + 2.08, z, ry: Math.PI / 2 }); sb.add(cylB(0.006, 0.006, 0.2, 3), '#111', [x, WALK_Y + 2.28, z]); sb.add(boxB(0.3, 0.05, 0.05), '#3a2a1e', [k * 1.02, WALK_Y + 2.44, z]); lights.push({ x, z, r: 2.8, color: [1, 0.7, 0.42], i: 1.2 }); }
      const lm = stdMat({ map: lt, vertexColors: false, emissive: new THREE.Color('#ffc080'), emissiveIntensity: 1.5 }); lm.emissiveMap = lt;
      root.add(instanced(lg, lm, list, { shadow: false }));
      // snow banked against both sides
      for (const k of [-1, 1]) for (let z = z0; z > z1; z -= 1.2) sb.add(new THREE.SphereGeometry(0.9, 10, 6), SNOW, [k * R.range(1.6, 1.9), -0.35, z], [0, R() * 6, 0], [1.1, 0.7, 1.3]);
    }

    // ---------- the rock bath ----------
    {
      // water surface: an outline slightly larger than the rim's inner edge
      const sh = new THREE.Shape(); for (let i = 0; i <= 64; i++) { const a = (i / 64) * TAU, r = bathR(a) * 1.02; const x = Math.cos(a) * 5.6 * r, z = -Math.sin(a) * 4.4 * r; i ? sh.lineTo(x, z) : sh.moveTo(x, z); }
      const wg = new THREE.ShapeGeometry(sh, 6); wg.rotateX(-Math.PI / 2);
      const water = new THREE.Mesh(wg, stdMat({ vertexColors: false, color: '#1e3a40', roughness: 0.05, refl: 0.85, reflRough: 0.008, reflBase: 0.5, emissive: new THREE.Color('#0c2a2e'), emissiveIntensity: 1, glow: 1 }));
      water.position.set(BATH.x, BW, BATH.y); water.userData.mirror = true; root.add(water);
      // rim stones (wet and dark), snow caps on the outer ones
      const rg = rockGeo(R, { r: 0.6, flat: 0.55, detail: 2 }), rocks = [], caps = [];
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * TAU + R.range(-0.03, 0.03), r = bathR(a), x = BATH.x + Math.cos(a) * 5.6 * r * 1.05, z = BATH.y + Math.sin(a) * 4.4 * r * 1.05, s = R.range(0.6, 1.0);
        rocks.push({ x, y: -0.35, z, ry: R() * 6, s, sy: R.range(0.7, 1.1), color: new THREE.Color().setHSL(0.6, 0.05, R.range(0.16, 0.26)) });
        const ox = BATH.x + Math.cos(a) * 5.6 * r * 1.22, oz = BATH.y + Math.sin(a) * 4.4 * r * 1.22, s2 = R.range(0.7, 1.2);
        rocks.push({ x: ox, y: -0.2, z: oz, ry: R() * 6, s: s2, sy: R.range(0.8, 1.3), color: new THREE.Color().setHSL(0.6, 0.04, R.range(0.2, 0.3)) });
        if (R() < 0.7) caps.push({ x: ox, y: -0.2 + s2 * 0.5, z: oz, ry: R() * 6, s: s2 * 0.55, sy: 0.22 });
      }
      root.add(instanced(rg, stdMat({ vertexColors: false, roughness: 0.4, detail: 0.6, detailScale: 3, glow: 1 }), rocks));
      // a bamboo spout pouring hot water in at the back
      const sp = new THREE.Vector3(BATH.x + 3.8, 0.75, BATH.y - 3.2), dirS = new THREE.Vector3(-0.8, -0.12, 0.55).normalize();
      { const gg = cylB(0.07, 0.07, 2.2, 10); gg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirS)); gg.translate(sp.x - dirS.x * 2, sp.y - dirS.y * 2, sp.z - dirS.z * 2); sb.add(gg, '#6a7a3a'); }
      sb.add(boxB(0.12, 0.8, 0.12), '#4a3a28', [sp.x - dirS.x * 1.2, 0, sp.z - dirS.z * 1.2]);
      const fall = new THREE.Mesh(cylB(0.035, 0.05, sp.y + 0.25 - BW, 8, true), stdMat({ vertexColors: false, color: '#c8dce8', transparent: true, opacity: 0.55, emissive: new THREE.Color('#304850'), roughness: 0.1, depthWrite: false }));
      fall.position.set(sp.x + dirS.x * 0.25, BW, sp.z + dirS.z * 0.25); root.add(fall);
      // a little roof over the far half of the pool
      const ax = BATH.x + 3.2, az = BATH.y - 1;
      for (const dx of [-2, 2]) for (const dz of [-1.8, 1.8]) sb.add(boxB(0.16, 2.6, 0.16), '#3a2a1e', [ax + dx, -0.3, az + dz]);
      roofInto(sb, { x: ax, y: 2.25, z: az, w: 4.4, d: 3.8, pitch: 0.5, over: 0.5, color: ROOF, rotY: 0.08 });
      // bamboo fence closing the bath off on the right
      for (let z = -54; z > -76; z -= 0.09) sb.add(cylB(0.045, 0.045, R.range(1.85, 1.95), 6), new THREE.Color('#8a7a4a').multiplyScalar(R.range(0.75, 1.1)), [10.2 + Math.sin(z * 0.3) * 0.2, groundH(10, z) - 0.1, z]);
      for (const y of [0.5, 1.4]) sb.add(boxB(0.1, 0.08, 22), '#3a2e1e', [10.0, y, -65]);
      // the andon lamp standing by the bath, and lights reflected on the water
      for (const [x, z] of [[BATH.x - 3.7, BATH.y + 4.7], [BATH.x + 0.5, BATH.y - 5.6], [BATH.x + 6.2, BATH.y + 2.6]]) {
        const y = Math.max(groundH(x, z), 0);
        sb.add(cylB(0.04, 0.05, 0.7, 6), '#2a1e16', [x, y, z]); sb.add(boxB(0.36, 0.5, 0.36), '#2a1e16', [x, y + 0.68, z]);
        const lm = new THREE.Mesh(boxB(0.32, 0.46, 0.32), stdMat({ vertexColors: false, color: '#f4e4c4', emissive: new THREE.Color('#ffc070'), emissiveIntensity: 2.2 })); lm.position.set(x, y + 0.7, z); root.add(lm);
        lights.push({ x, z, r: 3.4, color: [1, 0.66, 0.34], i: 2.0 });
      }
    }

    // ---------- stone lanterns lining the approach ----------
    const slg = stoneLanternGeo(R, { h: 1.7, moss: 0.25 }), sll = [], fires = [];
    for (const [x, z] of [[2.2, 18], [-2.6, 12], [2.4, 4], [-3.0, -6], [2.2, -14], [-2.6, -20], [-2.8, -57], [-7.6, -66], [-0.6, -76.5]]) {
      const y = Math.max(groundH(x, z), 0) - 0.05; sll.push({ x, y, z, ry: R() * 6, s: 1 });
      { const c1 = new THREE.ConeGeometry(0.52, 0.2, 6, 1); c1.translate(0, 0.1, 0); sb.add(c1, SNOW, [x, y + 1.36, z], [0, R() * 6, 0], [1, 1, 1], { jitter: 0.05 }); sb.add(new THREE.SphereGeometry(0.3, 10, 6, 0, TAU, 0, Math.PI / 2), SNOW, [x, y + 1.48, z], [0, 0, 0], [1, 0.45, 1]); sb.add(boxB(0.4, 0.06, 0.4), SNOW, [x, y + 0.31, z], [0, Math.PI / 4, 0]); } // snow on roof and base
      fires.push({ x, y: y + 1.12, z, s: 0.9, color: '#ffb060', i: 0.9 }); lights.push({ x, z, r: 2.6, color: [1, 0.62, 0.3], i: 1.6 });
    }
    root.add(instanced(slg, stdMat({ roughness: 0.9, detail: 0.6, detailScale: 3, glow: 1 }), sll));
    {
      const fb = new Builder(); for (const f of fires) fb.add(boxB(0.2, 0.15, 0.2), '#fff', [f.x, f.y, f.z], [0, Math.PI / 4, 0]);
      root.add(new THREE.Mesh(fb.build(), stdMat({ vertexColors: false, color: '#ffd8a0', emissive: new THREE.Color('#ff9a40'), emissiveIntensity: 3 })));
    }
    root.add(glowSprites(fires, glowTex()));

    // ---------- snowy cedars and pines ----------
    {
      const cv = [0, 1].map(() => { const v = cedarGeos(R, { h: R.range(13, 19) }); roundNormals(v.crown, 0, 0, 0.9); return v; });
      const cf = foliage(clumpTex(R() * 1e3 | 0, ['#1a2a22', '#e4eaf4', '#22322a', '#c8d2e2', '#dce4f0'], 'needle'), { wind: 0.06, windH: 18, emissive: 0.08 });
      const ced = [[], []];
      for (let i = 0; i < 3000 && ced[0].length + ced[1].length < 220; i++) {
        const x = R.range(-58, 58), z = R.range(-100, 38); if (pathD(x, z) < 5 || bathD(x, z) < 1.6) continue;
        if (Math.abs(x) < 20 && z > -60 && z < 15) continue; // keep the inn compound open
        ced[R.int(0, 1)].push({ x, y: groundH(x, z) - 0.3, z, ry: R() * 6, s: R.range(0.7, 1.2) });
      }
      for (const [x, z] of [[5, -46], [-5.5, -38], [6.5, 10], [-6, 22], [8, -74]]) ced[R.int(0, 1)].push({ x, y: groundH(x, z) - 0.3, z, ry: R() * 6, s: 0.75 });
      cv.forEach((v, i) => { root.add(instanced(v.trunk, stdMat({ color: '#5a4a44' }), ced[i])); root.add(instanced(v.crown, cf.m, ced[i], { depth: cf.d })); });
    }
    // the far side of the valley: snowy ridges under the moon
    root.add(ridges({ cx: 0, cz: -60, dir: 0, spread: Math.PI * 1.9, base: -44, seed: R() * 10, layers: [
      { dist: 340, h: 34, freq: 9, top: '#1e2742', bot: '#0c1120' },
      { dist: 620, h: 150, freq: 13, top: '#5c6890', bot: '#141c30' },
    ] }));
    root.add(ridges({ cx: 0, cz: 0, dir: Math.PI, spread: Math.PI * 1.2, base: -10, seed: R() * 10, layers: [{ dist: 300, h: 90, freq: 5, top: '#8090b0', bot: '#1a2036' }] }));
    // the moon
    { const mm = new THREE.SpriteMaterial({ map: moonTex(), color: new THREE.Color(1.6, 1.6, 1.7), transparent: true, depthWrite: false, fog: false }); const mo = new THREE.Sprite(mm); mo.position.copy(moonDir).multiplyScalar(900); mo.scale.setScalar(130); mo.userData.noRefl = true; root.add(mo); root.userData.moon = mo; }
    // lights of a village far down in the valley
    { const vl = []; for (let i = 0; i < 60; i++) { const x = R.range(-160, 160), z = R.range(-170, -320); vl.push({ x, y: -40 + R.range(0, 3), z, s: R.range(5, 10), color: R() < 0.8 ? '#ffb060' : '#c8d8ff', i: R.range(0.5, 1.1) }); } root.add(glowSprites(vl, glowTex(), { fog: false }));
      const vf = new THREE.Mesh(new THREE.PlaneGeometry(1400, 700).rotateX(-Math.PI / 2), stdMat({ vertexColors: false, color: '#c8d0e4', roughness: 0.9 })); vf.position.set(0, -41.5, -460); root.add(vf); }

    // ---------- people ----------
    const P = (o) => personParts(rng(R() * 1e6 | 0), o);
    const bather = (fem) => { const o = outfit(rng(R() * 1e6 | 0), 'casual'); o.top = o.sleeve = o.lower = o.skin; o.details = []; o.acc = {}; o.fem = fem; o.hairKind = fem ? 'updo' : 'short'; return o; };
    const crowd = new Crowd([
      P({ outfit: 'kimono' }),                                  // 0 the okami bowing at the door
      P({ outfit: 'yukata', arms: ['down', 'umbrella'] }), P({ outfit: 'yukata' }), // 1, 2 guests in the snow
      P({ outfit: 'samue', tool: 'broom' }),                    // 3 clearing the corridor's steps
      P({ outfit: bather(false), pose: 'sit' }), P({ outfit: bather(true), pose: 'sit' }), // 4, 5 in the water
    ], stdMat({ roughness: 0.8, glow: 1 }));
    crowd.add(0, { x: -4.1, z: -3.4, ry: Math.PI / 2 }, 'pray');
    const G1 = new THREE.Vector3(2.0, 0, 8.5); crowd.add(1, { x: G1.x, z: G1.z, ry: -2.2 }, 'look'); crowd.add(2, { x: G1.x - 0.75, z: G1.z - 0.4, ry: -2.0 }, 'talk', { side: 1 });
    crowd.add(3, { x: 0.9, y: 0.0, z: -25.5, ry: -2.6 }, 'sweep');
    const B1 = new THREE.Vector3(BATH.x - 2.4, -1.08, BATH.y + 1.2), B2 = new THREE.Vector3(BATH.x - 0.9, -1.08, BATH.y + 2.3);
    crowd.add(4, { x: B1.x, y: B1.y, z: B1.z, ry: -2.3 }, 'look'); crowd.add(5, { x: B2.x, y: B2.y, z: B2.z, ry: -2.0 }, 'look');
    root.add(crowd.finish());
    lights.push({ x: (B1.x + B2.x) / 2, z: (B1.z + B2.z) / 2, r: 2.6, color: [1, 0.72, 0.45], i: 1.3 });
    { // a wagasa with snow on it for the guest, towels folded on the bathers' heads
      const um = new THREE.Mesh(umbrellaGeo({ color: '#8a2a24', r: 0.6 }), stdMat({ roughness: 0.6, side: THREE.DoubleSide, glow: 1 })); const ry = -2.2;
      um.position.set(G1.x + 0.2 * Math.cos(ry) + 0.28 * Math.sin(ry), 1.12, G1.z - 0.2 * Math.sin(ry) + 0.28 * Math.cos(ry)); um.rotation.set(0.12, ry, -0.08, 'YXZ'); root.add(um);
      for (const [b, ry2] of [[B2, -2.0]]) sb.add(boxB(0.2, 0.05, 0.14), '#f4f2ee', [b.x + Math.sin(ry2) * 0.02, b.y + 1.45, b.z + Math.cos(ry2) * 0.02], [0, ry2, 0]);
    }

    // ---------- static geometry ----------
    { const m = new THREE.Mesh(sb.build(), stdMat({ roughness: 0.85, detail: 0.4, detailScale: 3, glow: 1, planks: 0.14 })); m.castShadow = m.receiveShadow = true; root.add(m); }

    // ---------- air: falling snow, steam over the water, mist in the valley ----------
    const snow = particleField({ count: 3200, box: [30, 16, 30], kind: 'snow', color: '#ffffff', size: 0.045, intensity: 1.1, fall: 0.55, drift: 0.4, blending: THREE.NormalBlending, seed: R() * 1e4 | 0 });
    root.add(snow);
    const stex = smokeTex(R() * 1e3 | 0), steam = [];
    for (let i = 0; i < 46; i++) {
      const a = R() * TAU, r = Math.sqrt(R()) * 0.85, m = new THREE.SpriteMaterial({ map: stex, color: new THREE.Color(1.15, 1.08, 1.02), transparent: true, depthWrite: false, opacity: 0 });
      const sp = new THREE.Sprite(m); sp.userData = { x: BATH.x + Math.cos(a) * 5.4 * r, z: BATH.y + Math.sin(a) * 4.2 * r, ph: i / 46 + R() * 0.02, dx: R.range(-0.6, 0.6), sp: R.range(0.05, 0.08) }; root.add(sp); steam.push(sp);
    }
    const mist = mistSheets([{ x: 0, y: -22, z: -150, w: 400, d: 160, o: 0.35 }, { x: 40, y: -12, z: -240, w: 500, d: 200, o: 0.3, r: 0.4 }], cloudTex(R() * 100 | 0), '#8090b8');
    root.add(mist);

    const gm = makeGlowMap(lights, -45, -95, 45, 35, 0.25);

    // ---------- camera ----------
    const sEnt = sAt(-0.6, -3), sC0 = sAt(0, CORR[0]), sC1 = sAt(0, CORR[1]), sB = sAt(-5.6, -65.5);
    const keys = [[0, 0], [26, 8], [44, sEnt - 6], [58, sEnt - 1.5], [86, sEnt + 0.5], [112, sC0 - 2], [128, sC0 + 1], [160, sC1 - 2], [176, sC1 + 2], [204, sB - 2], [226, sB + 1.2], [262, L - 1.4], [300, L - 0.6]];
    const looks = [
      { t0: 4, t1: 36, at: [G1.x - 0.3, 1.3, G1.z], w: 0.55, ease: 8 },
      { t0: 44, t1: 94, at: [-4.5, 1.5, -3.2], w: 0.65, ease: 10 },
      { t0: 100, t1: 124, at: [0.9, 0.9, -25.5], w: 0.45, ease: 6 },
      { t0: 176, t1: 236, at: [B1.x + 0.8, 0.1, B1.z + 0.4], w: 0.6, ease: 12 },
      { t0: 240, t1: 305, at: moonDir.clone().multiplyScalar(300).add(new THREE.Vector3(0, -95, 0)).toArray(), w: 0.75, ease: 14 },
    ];
    const rig = new Rig(path, keys, looks, { height: 1.6, ahead: 7, pitch: 0.0, wander: 0.7 });

    return {
      root, glow: { tex: gm.tex, box: gm.box, h: 3.2 }, fx: [snow],
      update(t, dt, cam) {
        const s = rig.apply(cam, t);
        root.userData.moon.position.copy(cam.position).addScaledVector(moonDir, 900);
        crowd.update(t);
        for (const sp of steam) {
          const d = sp.userData, u = (t * d.sp + d.ph) % 1;
          sp.position.set(d.x + d.dx * u + u * 0.8, BW + 0.1 + u * 3.2, d.z + Math.sin(u * 5 + d.ph * 30) * 0.4);
          sp.scale.setScalar(0.8 + u * 2.6); sp.material.opacity = Math.sin(u * Math.PI) * 0.12;
        }
        mist.children.forEach((m, i) => { m.position.x += dt * (0.4 + i * 0.2); });
        const bd = Math.hypot(cam.position.x - BATH.x, cam.position.z - BATH.y);
        return { speed: rig.speed, wood: s > sC0 - 0.2 && s < sC1 + 0.4, near: { bath: clamp(1 - (bd - 4) / 22, 0, 1), inn: clamp(1 - Math.abs(cam.position.z + 3) / 18, 0, 1) } };
      },
      env(t) {
        return {
          sky: { top: '#040a1e', hor: '#1e2a4a', bot: '#141c30', sunDir: moonDir, sunCol: '#90a4d8', sunGlow: 0.0, halo: 0.35, cloud: 0.25, cloudCol: '#141a30', cloudLit: '#5a6890', cloudH: 1.2, stars: 0.55, haze: 0.4, skyMul: 1.3 },
          fog: { color: '#1a2238', density: 0.011 },
          hemi: { sky: '#5a6c9c', ground: '#2a2a3a', i: 0.75 },
          sun: { dir: moonDir, color: '#8aa0d8', i: 0.75, range: 26 },
          exposure: 1.28, bloom: 0.6, thresh: 0.85, rays: 0, sat: 1.05, contrast: 1.05, tint: [0.99, 0.99, 1.02], lift: [0.01, 0.012, 0.024], vign: 0.48,
          shTint: [0.92, 0.96, 1.12], hiTint: [1.05, 1.0, 0.94],
          glowStr: 0.6, refl: { y: BW }, wind: 0.15,
        };
      },
    };
  },
};
