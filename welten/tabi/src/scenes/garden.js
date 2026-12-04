// 3 · 庭園 – a temple garden on an autumn afternoon: along the veranda past the raked rock garden, sit a while,
// then through the moss garden, past the shishi-odoshi, to the top of a red arched bridge over the koi pond.
import * as THREE from 'three';
import { Path, heightMesh, Builder, boxB, cylB, clamp, smooth, fbm, lerp, roundNormals, TAU, vnoise } from '../util.js';
import { stdMat } from '../mats.js';
import { Rig } from '../camera.js';
import { stoneLanternGeo, instanced, crossQuads, broadleafGeos, COL, roofInto, pagodaGeo } from '../props.js';
import { foliage, rockGeo } from '../scenery.js';
import { clumpTex, mapleClumpTex, mapleTex, shojiTex, woodTex, canvas, toTex, glowTex } from '../textures.js';
import { particleField } from '../fx.js';
import { mergeGeometries } from '../util.js';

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
    const pts = [[19, 0.7, 0.95], [8, 0.7, 0.95], [-4, 0.7, 0.95], [-9.5, 0.68, 1.1], [-12.2, 0.05, 3.2], [-15.5, 0, 2.2], [-20, 0, -2.5], [-26, 0, -6.2], [-33, 0, -7.4], [-40.5, 0, -4], [-44.5, 0, 2], [-41.5, 0.08, 6.2], [-38.5, 0.18, 7.6], [-35.8, 1.1, 9.4], [-33, 1.42, 11]];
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
    const tg = heightMesh(-75, -40, 45, 45, 0.5, groundH, (x, z, y, c) => {
      const n = fbm(x * 0.4, z * 0.4, 3), d = pondD(x, z);
      c.copy(cMoss).lerp(cMoss2, n);
      if (fbm(x * 0.6 + 7, z * 0.6, 2) > 0.62) c.lerp(cLeaf, 0.5);
      c.lerp(cMud, smooth(0.6, -0.4, d));
    });
    const ground = new THREE.Mesh(tg, stdMat({ detail: 0.5, detailScale: 2.5, roughness: 1 })); ground.receiveShadow = true; root.add(ground);

    // stepping stones along the garden path
    {
      const sg = new THREE.CylinderGeometry(0.42, 0.46, 0.14, 9); sg.scale(1, 1, 0.75);
      const list = [];
      for (let s = ENG + 3.2; s < L - 9; s += 0.85) { const p = path.at(s); list.push({ x: p.x + R.range(-0.12, 0.12), y: groundH(p.x, p.z) + 0.03, z: p.z + R.range(-0.12, 0.12), ry: R() * 6, s: R.range(0.85, 1.15), color: new THREE.Color().setHSL(0.1, 0.06, R.range(0.45, 0.6)) }); }
      root.add(instanced(sg, stdMat({ vertexColors: false, detail: 0.6, detailScale: 4 }), list));
    }

    // ---------- the hall with its veranda (engawa) ----------
    {
      const b = new Builder(), x0 = -11, x1 = 21, z0 = -9, zE = 0;
      b.add(boxB(x1 - x0, 0.66, zE - z0), '#5a4a3a', [(x0 + x1) / 2, 0, (z0 + zE) / 2]);
      // posts along the veranda edge and the wall line
      for (let x = x0; x <= x1 + 0.01; x += 4.0) { b.add(boxB(0.15, 3.3, 0.15), COL.woodDark, [x, 0, 1.85]); } for (let x = x0; x <= x1 + 0.01; x += 2.0) b.add(boxB(0.2, 2.7, 0.2), COL.woodDark, [x, 0.6, zE]);
      b.add(boxB(x1 - x0 + 0.3, 0.25, 0.25), COL.woodDark, [(x0 + x1) / 2, 3.3, 1.85]);
      b.add(boxB(x1 - x0 + 0.3, 0.3, 0.25), COL.woodDark, [(x0 + x1) / 2, 3.25, zE]);
      // interior: tatami floor and back wall
      b.add(boxB(x1 - x0, 0.04, 8.6), '#a89a5c', [(x0 + x1) / 2, 0.66, -4.4]);
      for (let x = x0; x < x1; x += 1.8) b.add(boxB(0.04, 0.045, 8.6), '#5a4c2c', [x, 0.66, -4.4]);
      b.add(boxB(x1 - x0, 2.6, 0.2), '#d8cdb4', [(x0 + x1) / 2, 0.66, z0 + 0.2]);
      // fusuma painting hint on the back wall: gold panels
      for (let x = x0 + 1; x < x1 - 1; x += 2) b.add(boxB(1.8, 1.8, 0.05), '#b8984e', [x + 1, 0.9, z0 + 0.32]);
      roofInto(b, { x: (x0 + x1) / 2, y: 3.45, z: -3.6, w: x1 - x0, d: 11, pitch: 0.42, over: 2.2, thick: 0.25, color: '#3a3e42' });
      const hall = new THREE.Mesh(b.build(), stdMat({ side: THREE.DoubleSide, detail: 0.3, detailScale: 2 })); hall.castShadow = hall.receiveShadow = true; root.add(hall);
      // veranda deck: wooden planks
      const wt = woodTex(R() * 1e3 | 0, [140, 100, 64]); wt.repeat.set(16, 1);
      const deck = new THREE.Mesh(boxB(x1 - x0 + 0.4, 0.1, 1.9), stdMat({ map: wt, vertexColors: false, roughness: 0.45, color: '#c8a888' }));
      deck.position.set((x0 + x1) / 2, 0.6, 0.95); deck.receiveShadow = true; root.add(deck);
      // shoji: some closed, some slid open
      const st = shojiTex(4, 6, true);
      const sm = stdMat({ map: st, vertexColors: false, roughness: 0.9, side: THREE.DoubleSide, emissive: new THREE.Color('#ffd9a0'), emissiveMap: st, emissiveIntensity: 0.25 });
      const panels = [];
      for (let x = x0 + 1; x < x1; x += 2) { if (R.chance(0.35)) continue; const o = R.chance(0.5) ? 0.9 : 0; panels.push({ x: x - 0.5 + o, y: 0.66, z: zE - 0.05, ry: 0, s: 1 }); panels.push({ x: x + 0.5, y: 0.66, z: zE - 0.12, ry: 0, s: 1 }); }
      const pg = new THREE.PlaneGeometry(1.0, 2.5); pg.translate(0, 1.25, 0);
      root.add(instanced(pg, sm, panels, { shadow: true }));
    }

    // ---------- rock garden: raked gravel with rock islands ----------
    const islands = [];
    {
      const X0 = -11, X1 = 21, Z0 = 1.95, Z1 = 15.6, W = X1 - X0, D = Z1 - Z0;
      const n = R.int(3, 5);
      for (let i = 0; i < n; i++) islands.push({ x: lerp(X0 + 3, X1 - 3, (i + R.range(0.2, 0.8)) / n), z: R.range(Z0 + 4.5, Z1 - 3), r: R.range(0.9, 2.0) });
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
      const gg = new THREE.PlaneGeometry(W, D); gg.rotateX(-Math.PI / 2);
      const gravel = new THREE.Mesh(gg, gm); gravel.position.set((X0 + X1) / 2, 0.02, (Z0 + Z1) / 2); gravel.receiveShadow = true; root.add(gravel);
      // the rocks with moss collars
      const rb = new Builder(), mb = new Builder();
      for (const is of islands) {
        const nr = R.int(1, 3);
        for (let j = 0; j < nr; j++) {
          const rg = rockGeo(R, { r: is.r * (j ? R.range(0.35, 0.55) : 0.7), flat: R.range(0.7, 1.2), detail: 2 });
          const a = R() * TAU, off = j ? is.r * 0.6 : 0;
          rb.add(rg, new THREE.Color().setHSL(0.08, 0.06, R.range(0.32, 0.45)), [is.x + Math.cos(a) * off, 0, is.z + Math.sin(a) * off], [0, R() * 6, 0]);
        }
        const moss = new THREE.CylinderGeometry(is.r + 0.15, is.r + 0.25, 0.12, 20); moss.translate(0, 0.06, 0);
        mb.add(moss, '#4f6e24', [is.x, 0, is.z], [0, 0, 0], [1, 1, 1], { jitter: 0.3 });
      }
      const rocks = new THREE.Mesh(rb.build(), stdMat({ detail: 0.8, detailScale: 2.5, roughness: 0.9 })); rocks.castShadow = rocks.receiveShadow = true; root.add(rocks);
      const mm = new THREE.Mesh(mb.build(), stdMat({ detail: 0.8, detailScale: 6 })); mm.receiveShadow = true; root.add(mm);
      // earthen wall with five white lines and a tiled cap
      const wb = new Builder();
      wb.add(boxB(W + 0.6, 2.3, 0.5), '#c99a58', [(X0 + X1) / 2, 0, Z1 + 0.3]);
      for (let i = 0; i < 5; i++) wb.add(boxB(W + 0.62, 0.05, 0.52), '#f0ead8', [(X0 + X1) / 2, 1.3 + i * 0.16, Z1 + 0.3]);
      wb.add(boxB(0.5, 2.3, D + 0.6), '#c99a58', [X1 + 0.3, 0, (Z0 + Z1) / 2]);
      roofInto(wb, { x: (X0 + X1) / 2, y: 2.3, z: Z1 + 0.3, w: W + 0.6, d: 0.6, pitch: 0.55, over: 0.35, thick: 0.1, color: '#3a3d40', hip: false });
      roofInto(wb, { x: X1 + 0.3, y: 2.3, z: (Z0 + Z1) / 2, w: D + 0.6, d: 0.6, pitch: 0.55, over: 0.35, thick: 0.1, color: '#3a3d40', hip: false, rotY: Math.PI / 2 });
      const wall = new THREE.Mesh(wb.build(), stdMat({ detail: 0.4, detailScale: 1.5, side: THREE.DoubleSide })); wall.castShadow = wall.receiveShadow = true; root.add(wall);
      // pagoda roof peeking over the wall, far away
      const pg = new THREE.Mesh(pagodaGeo({ h: 32 }), stdMat({ side: THREE.DoubleSide })); pg.position.set(2, -2, 75); root.add(pg);
    }

    // ---------- trees: maples, pines, clipped azaleas ----------
    const mapleTexs = [mapleClumpTex(R() * 1e3 | 0, ['#d23a16', '#e8502a', '#b81e12', '#f06a30']), mapleClumpTex(R() * 1e3 | 0, ['#f0a030', '#e88a20', '#f6c040', '#d86a18']), mapleClumpTex(R() * 1e3 | 0, ['#c42a20', '#d8402a', '#e86848', '#9a1a14'])];
    const mf = mapleTexs.map((t) => foliage(t, { wind: 0.22, windH: 6, emissive: 0.22 }));
    const mv = [0, 1, 2].map(() => { const v = broadleafGeos(R, { h: R.range(5, 7), spread: R.range(2.5, 3.6), lean: R.range(0.05, 0.25), branches: 6 }); roundNormals(v.crown, 0, 0, 0.7); return v; });
    const pineTex = clumpTex(R() * 1e3 | 0, ['#2e4a24', '#3a5a2a', '#24401e', '#46682e'], 'needle');
    const pf = foliage(pineTex, { wind: 0.1, windH: 5, emissive: 0.12 });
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
          for (let k = 0; k < 7; k++) { const s = R.range(0.8, 1.3), c = new THREE.PlaneGeometry(s * 1.4, s); c.rotateX(-Math.PI / 2 + R.range(-0.35, 0.35)); c.rotateY(R() * 6); c.translate(pad.x + R.range(-0.5, 0.5), pad.y + R.range(0, 0.25), pad.z + R.range(-0.5, 0.5)); cards.push(c); }
        }
      }
      for (let k = 0; k < 6; k++) { const s = R.range(0.9, 1.3), c = new THREE.PlaneGeometry(s * 1.4, s); c.rotateX(-Math.PI / 2 + R.range(-0.3, 0.3)); c.rotateY(R() * 6); c.translate(p.x + R.range(-0.4, 0.4), p.y + R.range(0, 0.2), p.z + R.range(-0.4, 0.4)); cards.push(c); }
      const crown = mergeGeometries(cards); roundNormals(crown, 0, 0, 2.5);
      return { trunk: tb.build(), crown };
    });
    const maples = [[], [], []], pines = [[], []], bushes = [];
    const free = (x, z, r = 1.5) => {
      if (x > -12 && z < 2.5 && z > -10) return false; // hall
      if (x > -11.5 && x < 21.5 && z > 1.5 && z < 16.5) return false; // rock garden
      if (pondD(x, z) < 0.6) return false;
      const n = path.curve; // keep the path clear
      for (let s = ENG; s <= L; s += 1.5) { const p = path.at(s); if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return false; }
      return true;
    };
    // behind the wall (seen over it) and around the stroll garden
    for (let i = 0; i < 1600 && maples.flat().length < 120; i++) {
      const x = R.range(-70, 40), z = R.range(-35, 40);
      const inStroll = x < -11; const behindWall = z > 17 && x > -14;
      if (!inStroll && !behindWall && !(x > 21.5)) continue;
      if (!free(x, z, 2.6)) continue;
      if (inStroll && R.chance(0.15) === false && Math.hypot(x + 30, z - 5) > 30) continue;
      maples[R.int(0, 2)].push({ x, y: groundH(x, z), z, ry: R() * 6, s: R.range(0.8, 1.35) });
    }
    for (let i = 0; i < 600 && pines.flat().length < 26; i++) { const x = R.range(-60, 30), z = R.range(-25, 35); if (!(x < -11 || z > 17 || x > 21.5)) continue; if (!free(x, z, 2.2)) continue; pines[R.int(0, 1)].push({ x, y: groundH(x, z), z, ry: R() * 6, s: R.range(0.9, 1.4) }); }
    // a special maple leaning over the pond near the bridge
    maples[0].push({ x: -29, y: 0, z: 14.5, ry: 2, s: 1.3, rz: 0.12 });
    maples[1].push({ x: -24, y: 0, z: -3.5, ry: 1, s: 1.2 });
    const bushG = new THREE.IcosahedronGeometry(1, 2); bushG.scale(1, 0.6, 1); bushG.translate(0, 0.35, 0);
    for (let i = 0; i < 900 && bushes.length < 90; i++) { const x = R.range(-55, -10), z = R.range(-20, 30); if (!free(x, z, 1.4)) continue; if (pondD(x, z) > 7) continue; bushes.push({ x, y: groundH(x, z), z, ry: R() * 6, s: R.range(0.5, 1.0), color: new THREE.Color().setHSL(R.range(0.24, 0.3), 0.45, R.range(0.22, 0.32)) }); }
    const trunkMat = stdMat({ detail: 0.6, detailScale: 3 });
    mv.forEach((v, i) => { root.add(instanced(v.trunk, trunkMat, maples[i])); root.add(instanced(v.crown, mf[i].m, maples[i], { depth: mf[i].d })); });
    pineGeos.forEach((v, i) => { root.add(instanced(v.trunk, trunkMat, pines[i])); root.add(instanced(v.crown, pf.m, pines[i], { depth: pf.d })); });
    root.add(instanced(bushG, stdMat({ vertexColors: false, detail: 1.0, detailScale: 5, roughness: 1 }), bushes));

    // ---------- lanterns ----------
    {
      const lg = stoneLanternGeo(R, { h: 2.0, moss: 0.5 });
      const lm = stdMat({ detail: 0.6, detailScale: 3 });
      const list = [];
      for (const s of [ENG + 6, ENG + 22, L - 16]) { const p = path.at(s), sd = path.side(s); const x = p.x + sd.x * 1.8, z = p.z + sd.z * 1.8; list.push({ x, y: groundH(x, z), z, ry: R() * 6, s: 1 }); }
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
      b.add(rockGeo(R, { r: 0.55, flat: 0.8 }), '#6e6a62', [0.6, 0, 0]);
      b.add(new THREE.CylinderGeometry(0.4, 0.45, 0.05, 16).translate(0, 0.25, 0), '#1e2a2a', [0.6, 0, 0]);
      for (const k of [-1, 1]) b.add(cylB(0.04, 0.04, 0.75, 6), '#8a8a50', [-0.2, 0, k * 0.12]);
      b.add(cylB(0.045, 0.045, 1.4, 6), '#8a8a50', [-0.9, 0, 0]); // spout post
      b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6).rotateZ(Math.PI / 2), '#8a8a50', [-0.65, 1.32, 0]);
      b.add(rockGeo(R, { r: 0.22, flat: 0.6 }), '#5d5a54', [0.75, 0, 0.0]);
      const base = new THREE.Mesh(b.build(), stdMat({ detail: 0.5, detailScale: 5 })); base.castShadow = true; g.add(base);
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
          if (i === 0 || i === N - 1) { b.add(new THREE.SphereGeometry(0.11, 10, 8), '#c9a646', [pp.x + side.x * W * k, pp.y + 1.03, pp.z + side.z * W * k], [0, 0, 0], [1, 1.3, 1]); }
        }
        // piers
        if (i === 6 || i === 17) for (const k of [-1, 1]) b.add(cylB(0.09, 0.09, 2.0, 8), COL.shuDark, [m.x + side.x * W * 0.7 * k, -1.2, m.z + side.z * W * 0.7 * k]);
      }
      const br = new THREE.Mesh(b.build(), stdMat({ roughness: 0.55, side: THREE.DoubleSide })); br.castShadow = br.receiveShadow = true; root.add(br);
      bridgeTop = at(0.5);
    }

    // ---------- water, koi, floating leaves ----------
    const waterMat = stdMat({ vertexColors: false, color: '#2c463c', roughness: 0.08, refl: 0.95, reflRough: 0.012, transparent: true, waterAlpha: 0.7, reflBase: 0.62 });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(40, 34).rotateX(-Math.PI / 2), waterMat);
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
    const uvs = lq.attributes.uv; // atlas handled with 4 meshes of one quarter each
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
    const rc = islands.reduce((a, b) => a.add(new THREE.Vector3(b.x, 0.3, b.z)), new THREE.Vector3()).multiplyScalar(1 / islands.length);
    const keys = [[0, 0], [30, 9.5], [40, 11.6], [96, 12.2], [112, 15.5], [140, ENG - 0.5], [156, ENG + 4], [175, ENG + 11], [196, ENG + 13.5], [255, L - 9], [282, L - 0.6], [300, L]];
    const looks = [
      { t0: 22, t1: 106, at: [rc.x + 2, 0.2, rc.z], w: 0.93, ease: 10 },
      { t0: 108, t1: 136, at: [-20, 2, -2], w: 0.25, ease: 8 },
      { t0: 166, t1: 200, at: [shishiPos.x, shishiPos.y + 0.8, shishiPos.z], w: 0.5, ease: 7 },
      { t0: 200, t1: 252, at: [-28, -0.4, 5], w: 0.55, ease: 10 },
      { t0: 268, t1: 305, at: [-4, 1.2, -1], w: 0.88, ease: 12 },
    ];
    const rig = new Rig(path, keys, looks, { height: 1.6, ahead: 6, pitch: -0.02, heightFn: (t) => 1.62 - 0.5 * smooth(40, 52, t) * (1 - smooth(90, 102, t)) });

    // shishi-odoshi animation state
    const period = 19;
    return {
      root, fx: [falling, motes],
      update(t, dt, cam) {
        const s = rig.apply(cam, t);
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
          sky: { top: '#5f8cc4', hor: '#f6cf9a', bot: '#c8b090', sunDir, sunCol: '#ffc88a', sunGlow: 2.4, halo: 1.1, cloud: 0.4, cloudCol: '#d0a890', cloudLit: '#fff0d8', haze: 0.6 },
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
