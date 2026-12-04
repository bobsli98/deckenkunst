// 0 · 逆さ富士 – dawn at a still lake: the snow cap of Fuji turns pink and is mirrored in the water.
// Along the shore past a photographer and his tripod, a couple on a bench, onto a wooden pier with moored boats,
// an angler at its end; a red torii stands in the shallows, a pagoda on the wooded headland, a rower crosses.
import * as THREE from 'three';
import { rng, Path, PathField, heightMesh, Builder, boxB, cylB, clamp, smooth, fbm, lerp, roundNormals, TAU, mergeGeometries } from '../util.js';
import { stdMat } from '../mats.js';
import { Rig } from '../camera.js';
import { instanced, toriiGeo, pagodaGeo, houseGeo, cedarGeos, crossQuads, COL } from '../props.js';
import { foliage, rockGeo, ridges, mistSheets, cloudTex } from '../scenery.js';
import { clumpTex, canvas, toTex, woodTex } from '../textures.js';
import { particleField } from '../fx.js';
import { personParts, personGeo, Crowd } from '../people.js';

const DECK = 0.55; // pier deck height above the water

// grass blades or a reed/pampas tuft on a transparent card
function tuftTex(seed, { blade = ['#b89a5a', '#c8ac6a', '#9a7e48'], plume = null, n = 60 } = {}) {
  const R = rng(seed), [c, x] = canvas(128, 128);
  for (let i = 0; i < n; i++) {
    const x0 = 64 + R.range(-26, 26), len = R.range(60, 120), bend = R.range(-30, 30), w = R.range(1.2, 2.6);
    x.strokeStyle = R.pick(blade); x.lineWidth = w; x.beginPath(); x.moveTo(x0, 128); x.quadraticCurveTo(x0 + bend * 0.3, 128 - len * 0.6, x0 + bend, 128 - len); x.stroke();
    if (plume && R() < 0.35) { // feathery head
      const px = x0 + bend, py = 128 - len;
      for (let k = 0; k < 18; k++) { x.strokeStyle = R.pick(plume); x.lineWidth = 1; x.beginPath(); x.moveTo(px, py + k * 1.4); x.lineTo(px + R.range(-8, 10), py + k * 1.4 + R.range(4, 9)); x.stroke(); }
    }
  }
  return toTex(c);
}

// a wooden rowboat (wasen), bow towards +z, origin at the waterline
function boatGeo(len = 4.2, col = '#6a4c32') {
  const b = new Builder(), w = 1.15;
  b.add(boxB(w * 0.7, 0.08, len * 0.86), col, [0, -0.25, -0.05]);
  for (const k of [-1, 1]) b.add(boxB(0.06, 0.48, len * 0.9), col, [k * w * 0.42, -0.27, -0.05], [0, 0, k * 0.28]);
  // bow: two converging boards
  for (const k of [-1, 1]) b.add(boxB(0.06, 0.5, 0.95), col, [k * 0.22, -0.25, len * 0.45], [0, -k * 0.55, k * 0.2]);
  b.add(boxB(w * 0.82, 0.46, 0.06), col, [0, -0.25, -len * 0.48]); // transom
  b.add(boxB(w * 0.85, 0.05, 0.28), '#8a6a48', [0, 0.02, 0.1]); // thwart
  b.add(boxB(w * 0.85, 0.05, 0.25), '#8a6a48', [0, 0.02, -len * 0.33]);
  for (const k of [-1, 1]) b.add(boxB(0.08, 0.05, len * 0.88), '#3a2a1c', [k * w * 0.5, 0.19, -0.05], [0, 0, k * 0.28]); // gunwale
  return b.build();
}

export default {
  id: 'fuji', audio: 'fuji',
  title: { jp: '逆さ富士', de: 'Fuji im Spiegel', sub: 'Morgendämmerung am stillen See', hanko: '暁' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const sunDir = new THREE.Vector3(0.88, 0.1, 0.28).normalize();
    const FUJI = new THREE.Vector3(-70, 0, -1850);

    // ---------- path: along the shore, then out on the pier ----------
    const PX = -18, PZ0 = 3.5, PZ1 = -30;
    const pts = [[62, 0.75, 17], [44, 0.75, 13.5], [26, 0.72, 11.5], [10, 0.7, 10], [-3, 0.68, 8.2], [-12, 0.66, 6.6], [PX, DECK, PZ0 - 1], [PX, DECK, -10], [PX, DECK, -20], [PX, DECK, PZ1 + 1.5]];
    const path = new Path(pts, false, 0.5); const L = path.length;
    const PIER_S = path.nearest(PX, PZ0, 0.25).s;
    const field = new PathField(path, -150, -40, 150, 110, 1, 30);
    // shoreline wanders; the land rises gently towards wooded hills behind
    const shoreZ = (x) => 2.2 + (fbm(x * 0.03 + 5, 1.7, 3) - 0.5) * 9 + smooth(30, 120, Math.abs(x)) * 6;
    const groundH = (x, z) => {
      const d = z - shoreZ(x);
      let h = d > 0 ? 0.28 + Math.min(d, 12) * 0.045 + smooth(14, 80, d) * (6 + fbm(x * 0.02, z * 0.02, 3) * 26) : lerp(-1.8, 0.28, smooth(-9, 0, d));
      h += (fbm(x * 0.15, z * 0.15, 3) - 0.5) * 0.3 * smooth(-2, 3, d);
      const f = field.sample(x, z);
      if (f.s < PIER_S - 0.5) h = lerp(f.h - 0.08, h, smooth(1.4, 4, f.d));
      return h;
    };
    const cGrass = new THREE.Color('#8a8048'), cDry = new THREE.Color('#b0985c'), cGreen = new THREE.Color('#4e5c30'), cPath = new THREE.Color('#a49a88'), cSand = new THREE.Color('#857a68'), cBed = new THREE.Color('#3e4440');
    const g = heightMesh(-150, -40, 150, 110, 1, groundH, (x, z, y, c) => {
      const n = fbm(x * 0.2, z * 0.2, 3), m = fbm(x * 0.05 + 3, z * 0.05, 2), f = field.sample(x, z);
      c.copy(cGrass).lerp(cDry, n).lerp(cGreen, smooth(0.45, 0.7, m) * 0.7 + smooth(10, 40, z - shoreZ(x)) * 0.5);
      c.lerp(cSand, smooth(0.6, 0.1, y)).lerp(cBed, smooth(-0.1, -0.8, y));
      if (f.s < PIER_S - 0.5) c.lerp(cPath, smooth(1.5, 0.9, f.d));
    });
    const ground = new THREE.Mesh(g, stdMat({ detail: 0.6, detailScale: 1.6 })); ground.receiveShadow = true; root.add(ground);

    // ---------- the lake ----------
    const waterMat = stdMat({ vertexColors: false, color: '#1a2a36', roughness: 0.05, refl: 1.0, reflRough: 0.006, reflBase: 0.72 });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2000, 130, 100).rotateX(-Math.PI / 2), waterMat);
    water.position.set(0, 0, -900); water.userData.mirror = true; root.add(water);

    // ---------- Fuji: a real cone with a crater, erosion gullies and a snow cap that runs down the gullies ----------
    {
      const H = 440, RB = 1250, NR = 70, NA = 180;
      const pos = [], col = [], idx = [], c = new THREE.Color();
      const cSnow = new THREE.Color('#f4f2f0'), cRock = new THREE.Color('#4a4858'), cForest = new THREE.Color('#25302e'), cHaze = new THREE.Color('#8a90b0');
      for (let i = 0; i <= NR; i++) {
        const u = i / NR, r = u * RB;
        for (let j = 0; j <= NA; j++) {
          const a = (j / NA) * TAU;
          const gul = Math.pow(Math.abs(Math.sin(a * 23 + fbm(a * 3, u * 4, 2) * 4)), 0.5) * (fbm(a * 9, u * 2, 3) * 0.8 + 0.2);
          let h = H * Math.pow(1 - u, 2.05) * (1 + (fbm(a * 2 + 9, 1, 2) - 0.5) * 0.06);
          if (u < 0.035) h = H * Math.pow(1 - 0.035, 2.05) - (0.035 - u) * RB * 0.12; // crater
          h -= gul * 7 * smooth(0.04, 0.2, u) * (1 - smooth(0.5, 0.9, u));
          pos.push(FUJI.x + Math.cos(a) * r, FUJI.y + h - 20, FUJI.z + Math.sin(a) * r);
          const snowLine = 0.62 - gul * 0.16 + (fbm(a * 14, 3, 2) - 0.5) * 0.08; // snow lingers lower in the gullies
          const k = h / H;
          c.copy(cForest).lerp(cRock, smooth(0.18, 0.4, k)).lerp(cSnow, smooth(snowLine - 0.03, snowLine + 0.02, k));
          c.lerp(cHaze, 0.3 + 0.35 * (1 - smooth(0.1, 0.55, k)));
          col.push(c.r, c.g, c.b);
          if (i < NR && j < NA) { const q = i * (NA + 1) + j; idx.push(q, q + 1, q + NA + 1, q + 1, q + NA + 2, q + NA + 1); }
        }
      }
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); fg.setIndex(idx); fg.computeVertexNormals();
      const fm = stdMat({ roughness: 1, fog: false, emissive: new THREE.Color('#6a6a90'), emissiveIntensity: 0.55 });
      const fuji = new THREE.Mesh(fg, fm); fuji.renderOrder = -4; root.add(fuji);
    }
    // foothills and far shores: misty painted ridges (they hide Fuji's base)
    root.add(ridges({ cx: 0, cz: 0, dir: 0, spread: Math.PI * 1.25, base: -30, seed: R() * 10, layers: [
      { dist: 650, h: 38, freq: 9, top: '#2a3240', bot: '#7a7890' },
      { dist: 1000, h: 62, freq: 5, top: '#4a5268', bot: '#9a92a8' },
    ] }));
    root.add(ridges({ cx: 0, cz: 0, dir: Math.PI, spread: Math.PI * 0.9, base: -30, seed: R() * 10, layers: [{ dist: 700, h: 110, freq: 5, top: '#4a4a5a', bot: '#7a7080' }] }));

    // ---------- the wooded headland with the pagoda ----------
    const HC = new THREE.Vector2(120, -250);
    const headH = (x, z) => { const dx = (x - HC.x) / 95, dz = (z - HC.y) / 70, q = 1 - dx * dx - dz * dz; return (q > 0 ? Math.pow(q, 0.7) * 42 : q * 6) + (fbm(x * 0.03, z * 0.03, 3) - 0.5) * 8 - 1.5; };
    {
      const cA = new THREE.Color('#2a3a26'), cB = new THREE.Color('#40482a'), cC = new THREE.Color('#6a4a2a');
      const hg = heightMesh(HC.x - 110, HC.y - 85, HC.x + 110, HC.y + 85, 3, headH, (x, z, y, c) => { c.copy(cA).lerp(cB, fbm(x * 0.08, z * 0.08, 3)).lerp(cC, smooth(0.6, 0.75, fbm(x * 0.05 + 4, z * 0.05, 2)) * 0.6); });
      root.add(new THREE.Mesh(hg, stdMat({ detail: 0.5, detailScale: 0.4 })));
    }
    // ---------- trees: cedars and pines on the hills behind and on the headland ----------
    const cv = [0, 1].map(() => { const v = cedarGeos(R, { h: R.range(16, 22) }); roundNormals(v.crown, 0, 0, 0.9); return v; });
    const cf = foliage(clumpTex(R() * 1e3 | 0, ['#26381e', '#2e4424', '#3a4e2a', '#1e301a'], 'needle'), { wind: 0.12, windH: 20, emissive: 0.12 });
    const ced = [[], []];
    for (let i = 0; i < 4000 && ced[0].length + ced[1].length < 700; i++) {
      const x = R.range(-145, 145), z = R.range(-38, 108), d = z - shoreZ(x), f = field.sample(x, z);
      if (d < 16 || f.d < 6) continue; if (d < 30 && R.chance(0.6)) continue;
      ced[R.int(0, 1)].push({ x, y: groundH(x, z) - 0.3, z, ry: R() * TAU, s: R.range(0.7, 1.15) });
    }
    for (let i = 0; i < 3000; i++) {
      const x = HC.x + R.range(-100, 100), z = HC.y + R.range(-75, 75), y = headH(x, z);
      if (y < 2 || Math.hypot(x - 92, z + 205) < 16) continue; // leave the pagoda clearing open
      ced[R.int(0, 1)].push({ x, y: y - 0.5, z, ry: R() * TAU, s: R.range(0.8, 1.3) });
    }
    cv.forEach((v, i) => { root.add(instanced(v.trunk, stdMat({ color: '#7a6a68' }), ced[i], { shadow: false })); root.add(instanced(v.crown, cf.m, ced[i], { depth: cf.d, shadow: false })); });
    // a few pines leaning over the water along the shore (cast shadows on the path)
    {
      const pt = clumpTex(R() * 1e3 | 0, ['#34502a', '#40602e', '#2a4422', '#4c6a34'], 'needle');
      const pf = foliage(pt, { wind: 0.1, windH: 7, emissive: 0.2 });
      const tb = new Builder(), cards = [];
      let p = new THREE.Vector3(), dir = new THREE.Vector3(-0.1, 1, -0.32).normalize();
      for (let i = 0; i < 5; i++) {
        const len = 1.35; tb.add(cylB(0.2 - i * 0.03, 0.27 - i * 0.03, len, 7).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)).translate(p.x, p.y, p.z), '#4a3a30');
        p = p.clone().addScaledVector(dir, len); dir.x += R.range(-0.35, 0.35); dir.z += R.range(-0.3, 0.15); dir.y = 1; dir.normalize();
        if (i >= 1) {
          // cloud-pruned pads on short branches
          for (let b = 0; b < 2; b++) {
            const side = new THREE.Vector3(R.range(-1, 1), 0, R.range(-1, 0.6)).normalize(), pad = p.clone().addScaledVector(side, R.range(0.9, 1.9)); pad.y += R.range(-0.3, 0.2);
            const bg = cylB(0.04, 0.07, pad.distanceTo(p), 5); bg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pad.clone().sub(p).normalize())); bg.translate(p.x, p.y, p.z); tb.add(bg, '#4a3a30');
            for (let k = 0; k < 9; k++) { const s = R.range(0.9, 1.4), q = new THREE.PlaneGeometry(s * 1.5, s); q.rotateX(-Math.PI / 2 + R.range(-0.6, 0.6)); q.rotateY(R() * 6); q.translate(pad.x + R.range(-0.8, 0.8), pad.y + R.range(-0.1, 0.35), pad.z + R.range(-0.8, 0.8)); cards.push(q); }
          }
        }
      }
      for (let k = 0; k < 12; k++) { const s = R.range(1.0, 1.5), q = new THREE.PlaneGeometry(s * 1.5, s); q.rotateX(-Math.PI / 2 + R.range(-0.6, 0.6)); q.rotateY(R() * 6); q.translate(p.x + R.range(-0.9, 0.9), p.y + R.range(0, 0.4), p.z + R.range(-0.9, 0.9)); cards.push(q); }
      const crown = mergeGeometries(cards); roundNormals(crown, 0, 0, 1.1);
      const list = [];
      for (const x of [52, 30, 7, -34, -60, -85]) { const z = shoreZ(x) + R.range(1.5, 3.5); list.push({ x, y: groundH(x, z) - 0.1, z, ry: R.range(-0.4, 0.4), s: R.range(0.85, 1.2) }); }
      root.add(instanced(tb.build(), stdMat({ detail: 0.5, detailScale: 3 }), list)); root.add(instanced(crown, pf.m, list, { depth: pf.d }));
    }

    // ---------- pagoda on the headland, torii in the shallows ----------
    const pagodaPos = new THREE.Vector3(92, headH(92, -205) - 1, -205);
    { const pg = new THREE.Mesh(pagodaGeo({ h: 22 }), stdMat({ side: THREE.DoubleSide, selfLit: 0.15 })); pg.position.copy(pagodaPos); pg.rotation.y = 0.5; root.add(pg); }
    const toriiPos = new THREE.Vector3(-46, -0.7, -86);
    { const tg = new THREE.Mesh(toriiGeo({ h: 8.5, span: 5.6, r: 0.36, seg: 14 }), stdMat({ roughness: 0.6, selfLit: 0.2 })); tg.position.copy(toriiPos); tg.rotation.y = 0.15; tg.castShadow = true; root.add(tg); }

    // ---------- shore: stones at the waterline, reeds in the shallows, pampas and grass on land ----------
    {
      const rg = rockGeo(R, { r: 0.5, flat: 0.55, detail: 2 }), rocks = [];
      for (let i = 0; i < 900 && rocks.length < 260; i++) { const x = R.range(-145, 145), z = shoreZ(x) + R.range(-2.5, 1.2), f = field.sample(x, z); if (f.d < 1.5) continue; rocks.push({ x, y: groundH(x, z) - 0.05, z, ry: R() * 6, s: R.range(0.3, 1.1), color: new THREE.Color().setHSL(0.08, 0.08, R.range(0.3, 0.46)) }); }
      root.add(instanced(rg, stdMat({ vertexColors: false, detail: 0.8, detailScale: 3 }), rocks));
      const reedT = tuftTex(R() * 1e3 | 0, { blade: ['#a89060', '#bca46c', '#8a7448', '#c4b07a'], plume: ['#d8c8a8', '#e8dcc4'], n: 70 });
      const reedG = crossQuads(1.6, 1.9, 3, -0.2); roundNormals(reedG, 0, 0, 1.2);
      const rf = foliage(reedT, { wind: 0.25, windH: 1.6, emissive: 0.1, shadow: false });
      const reeds = [];
      for (let i = 0; i < 6000 && reeds.length < 420; i++) {
        const x = R.range(-150, 150), d = R.range(-8, 1.5), z = shoreZ(x) + d, f = field.sample(x, z);
        if (f.d < 2.5 || Math.abs(x - PX) < 6 && z < PZ0 + 2) continue;
        if (fbm(x * 0.06, 2, 2) < 0.5) continue; // in patches
        reeds.push({ x, y: Math.max(groundH(x, z), -0.15) - 0.1, z, ry: R() * 6, s: R.range(0.6, 1.1) });
      }
      root.add(instanced(reedG, rf.m, reeds, { shadow: false }));
      const grassT = tuftTex(R() * 1e3 | 0, { blade: ['#9a8a50', '#b49c5c', '#7a7a3c', '#c0a868'], plume: ['#efe6d4', '#e0d0b0', '#f6eee0'], n: 50 });
      const gq = crossQuads(1.2, 1.3, 3, -0.05); roundNormals(gq, 0, 0, 1.0);
      const gf = foliage(grassT, { wind: 0.3, windH: 1.2, emissive: 0.08, shadow: false });
      const grass = [];
      for (let i = 0; i < 9000 && grass.length < 1100; i++) { const x = R.range(-150, 150), z = R.range(-5, 60), d = z - shoreZ(x), f = field.sample(x, z); if (d < 0.6 || f.d < 2.4) continue; if (d > 20 && R.chance(0.6)) continue; if (f.d < 5 && R.chance(0.6)) continue; grass.push({ x, y: groundH(x, z), z, ry: R() * 6, s: R.range(0.4, 0.95) }); }
      root.add(instanced(gq, gf.m, grass, { shadow: false }));
    }

    // ---------- the pier, the boathouse, moored boats ----------
    const boatG = boatGeo();
    {
      const wt = woodTex(R() * 1e3 | 0, [128, 98, 70]); wt.repeat.set(1, 1);
      const b = new Builder();
      for (let z = PZ0; z > PZ1; z -= 0.32) b.add(boxB(2.2, 0.07, 0.28), new THREE.Color().setHSL(0.08, 0.25, R.range(0.27, 0.36)), [PX + R.range(-0.03, 0.03), DECK - 0.07, z], [0, R.range(-0.01, 0.01), 0]);
      for (const k of [-1, 1]) b.add(boxB(0.14, 0.16, PZ0 - PZ1), '#3a2a1e', [PX + k * 1.0, DECK - 0.22, (PZ0 + PZ1) / 2]);
      for (let z = PZ0 - 0.5; z > PZ1; z -= 2.6) for (const k of [-1, 1]) { b.add(cylB(0.1, 0.11, DECK + 2.0, 7), '#2e241c', [PX + k * 1.05, -2.0, z]); }
      for (const z of [PZ0 - 6, PZ0 - 15, PZ0 - 24, PZ1 + 0.4]) for (const k of [-1, 1]) b.add(cylB(0.09, 0.1, 0.55, 8), '#4a3626', [PX + k * 1.02, DECK - 0.02, z]); // bollards
      // boathouse on the shore
      const pier = new THREE.Mesh(b.build(), stdMat({ roughness: 0.8, detail: 0.6, detailScale: 4 })); pier.castShadow = pier.receiveShadow = true; root.add(pier);
      const hx = PX - 9, hz = shoreZ(hx) + 6;
      const hut = new THREE.Mesh(houseGeo(R, { w: 4.5, d: 3.6, h: 2.6, roof: '#4a4440', wall: '#a8957a', frame: '#3a2a1e' }), stdMat({ detail: 0.5, detailScale: 3, planks: 0.16 }));
      hut.position.set(hx, groundH(hx, hz) - 0.1, hz); hut.rotation.y = Math.PI + 0.2; hut.castShadow = hut.receiveShadow = true; root.add(hut);
      // boats: tied along the pier, two pulled up on the bank
      const boats = [{ x: PX + 1.9, y: 0.02, z: -8, ry: 0.04 }, { x: PX + 1.95, y: 0.02, z: -13.2, ry: -0.03 }, { x: PX - 1.95, y: 0.02, z: -18, ry: Math.PI + 0.05 }, { x: PX + 5.5, y: groundH(PX + 5.5, shoreZ(PX + 5.5) - 0.2) + 0.25, z: shoreZ(PX + 5.5) - 0.2, ry: 1.3, rz: 0.12 }, { x: PX + 8, y: groundH(PX + 8, shoreZ(PX + 8)) + 0.28, z: shoreZ(PX + 8), ry: 1.6, rz: -0.1 }];
      boats.forEach((o, i) => { o.s = 1; o.color = ['#7a5a3a', '#5a6a72', '#8a4a32', '#6a5a48', '#4a5a4a'][i]; });
      root.add(instanced(boatG, stdMat({ vertexColors: true, roughness: 0.7, detail: 0.5, detailScale: 5 }), boats));
    }
    // a bench at the root of the pier, facing the mountain
    const benchP = new THREE.Vector3(PX - 4.2, 0, shoreZ(PX - 4.2) + 1.3); benchP.y = groundH(benchP.x, benchP.z);
    {
      const b = new Builder();
      b.add(boxB(1.8, 0.06, 0.42), '#7a5a3c', [0, 0.42, 0]); b.add(boxB(1.8, 0.32, 0.05), '#7a5a3c', [0, 0.52, 0.22], [-0.15, 0, 0]);
      for (const k of [-1, 1]) { b.add(boxB(0.08, 0.42, 0.38), '#2e2a26', [k * 0.8, 0, 0]); }
      const m = new THREE.Mesh(b.build(), stdMat({ roughness: 0.7 })); m.position.copy(benchP); m.rotation.y = Math.PI; m.castShadow = true; root.add(m);
    }

    // ---------- people ----------
    const P = (o) => personParts(rng(R() * 1e6 | 0), o);
    const crowd = new Crowd([
      P({ outfit: R.pick(['coat', 'casual']), arms: ['photo', 'photo'], split: 'right', acc: { hat: 'beanie' } }), // 0 photographer
      P({ outfit: 'coat', pose: 'sit' }), P({ outfit: R.pick(['casual', 'office']), pose: 'sit' }), // 1, 2 couple
      P({ outfit: 'elder', pose: 'sit', arms: ['hold', 'hold'], acc: { hat: 'bucket' } }), // 3 angler
    ], stdMat({ roughness: 0.85 }));
    const photoP = new THREE.Vector3(24, 0, shoreZ(24) + 2.2); photoP.y = groundH(photoP.x, photoP.z);
    const toF = (x, z) => Math.atan2(FUJI.x - x, FUJI.z - z);
    crowd.add(0, { x: photoP.x, y: photoP.y - 0.02, z: photoP.z, ry: toF(photoP.x, photoP.z) + 0.1 }, 'wait');
    crowd.add(1, { x: benchP.x - 0.4, y: benchP.y + 0.0, z: benchP.z - 0.05, ry: Math.PI }, 'look');
    crowd.add(2, { x: benchP.x + 0.42, y: benchP.y + 0.0, z: benchP.z - 0.05, ry: Math.PI }, 'talk', { side: -1 });
    const angP = new THREE.Vector3(PX - 1.35, DECK - 0.47, PZ1 + 5);
    crowd.add(3, { x: angP.x, y: angP.y, z: angP.z, ry: -Math.PI / 2 }, 'wait');
    root.add(crowd.finish());
    {
      const b = new Builder();
      // tripod and camera in front of the photographer
      const ry = toF(photoP.x, photoP.z) + 0.1, fx = Math.sin(ry), fz = Math.cos(ry), tp = new THREE.Vector3(photoP.x + fx * 0.55, photoP.y, photoP.z + fz * 0.55);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.add(cylB(0.012, 0.016, 1.42, 5), '#1a1a1a', [tp.x + Math.cos(a) * 0.32, tp.y, tp.z + Math.sin(a) * 0.32], [Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22], [1, 1, 1], { order: 'XYZ' }); }
      b.add(boxB(0.14, 0.1, 0.09), '#141414', [tp.x, tp.y + 1.36, tp.z], [0, ry, 0]); b.add(cylB(0.035, 0.035, 0.1, 10), '#202020', [tp.x + fx * 0.08, tp.y + 1.41, tp.z + fz * 0.08], [Math.PI / 2, ry, 0], [1, 1, 1], { order: 'YXZ' });
      // fishing rod and line over the water
      const rod = new THREE.Vector3(angP.x - 0.35, angP.y + 0.8, angP.z), tip = new THREE.Vector3(angP.x - 3.6, angP.y + 2.0, angP.z + 0.3);
      const rg = cylB(0.008, 0.018, rod.distanceTo(tip), 5); rg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(rod).normalize())); rg.translate(rod.x, rod.y, rod.z); b.add(rg, '#2a2420');
      b.add(cylB(0.002, 0.002, tip.y, 3), '#d8d8d0', [tip.x, 0, tip.z]); b.add(new THREE.SphereGeometry(0.03, 6, 4), '#e04020', [tip.x, 0.02, tip.z]);
      b.add(boxB(0.3, 0.22, 0.22), '#3a5a7a', [angP.x + 0.6, DECK, angP.z - 0.3]); // cool box
      const m = new THREE.Mesh(b.build(), stdMat({ roughness: 0.6 })); m.castShadow = true; root.add(m);
    }
    // the rower crossing the lake
    const rower = new THREE.Group(); root.add(rower);
    {
      const bm = new THREE.Mesh(boatG, stdMat({ vertexColors: true, roughness: 0.7 })); bm.castShadow = true; rower.add(bm);
      const pm = new THREE.Mesh(personGeo(rng(R() * 1e6 | 0), { outfit: 'samue', pose: 'sit', arms: ['hold', 'hold'], acc: { hat: 'kasa' } }), stdMat({ roughness: 0.85 })); pm.position.set(0, -0.36, -0.25); pm.rotation.y = Math.PI; rower.add(pm);
      const og = cylB(0.025, 0.03, 2.6, 5); og.rotateZ(Math.PI / 2 - 0.25); og.translate(0, 0.25, 0);
      for (const k of [-1, 1]) { const o = new THREE.Mesh(og, stdMat({ vertexColors: false, color: '#6a5034' })); o.scale.x = k; o.position.set(k * 0.55, 0.1, -0.2); rower.add(o); rower.userData['oar' + k] = o; }
    }
    // ducks paddling near the shore
    const duckG = (() => { const b = new Builder(); b.add(new THREE.SphereGeometry(0.16, 10, 7), '#6a5a48', [0, 0.05, 0], [0, 0, 0], [0.75, 0.55, 1.2]); b.add(new THREE.SphereGeometry(0.075, 8, 6), '#1e5a3a', [0, 0.18, 0.15]); b.add(boxB(0.05, 0.025, 0.08), '#d8a030', [0, 0.16, 0.24]); b.add(boxB(0.12, 0.06, 0.12), '#2a2420', [0, 0.06, -0.18]); return b.build(); })();
    const ducks = []; for (let i = 0; i < 9; i++) ducks.push({ cx: R.range(-40, 10), cz: R.range(-22, -6), r: R.range(1.5, 6), sp: R.range(0.02, 0.06) * (R.chance(0.5) ? 1 : -1), ph: R() * TAU });
    const duckMesh = new THREE.InstancedMesh(duckG, stdMat({ roughness: 0.6 }), ducks.length); duckMesh.frustumCulled = false; duckMesh.castShadow = true; root.add(duckMesh);

    // ---------- air: morning mist over the water, a few gnats in the low sun ----------
    const ct = cloudTex(R() * 100 | 0);
    const mist = mistSheets([
      { x: -20, y: 0.6, z: -90, w: 260, d: 120, o: 0.2 }, { x: 60, y: 1.4, z: -160, w: 300, d: 160, o: 0.22, r: 0.6 },
      { x: -80, y: 2.2, z: -260, w: 400, d: 200, o: 0.25, r: 1.4 }, { x: 40, y: 4, z: -420, w: 700, d: 260, o: 0.3, r: 2.2 },
      { x: -40, y: 7, z: -600, w: 900, d: 300, o: 0.28, r: 0.3 },
    ], ct, '#ffd8d0');
    root.add(mist);
    const motes = particleField({ count: 400, box: [20, 8, 20], kind: 'motes', color: '#ffd0a8', size: 0.025, intensity: 2.0, drift: 0.4, fall: 0.01, seed: R() * 1e4 | 0 });
    root.add(motes);

    // ---------- camera ----------
    const keys = [[0, 0], [40, 16], [62, 24], [100, 27], [132, 44], [168, PIER_S - 3], [182, PIER_S + 1], [236, L - 6], [262, L - 1.5], [300, L - 0.8]];
    const fujiAt = [FUJI.x, FUJI.y + 230, FUJI.z];
    const looks = [
      { t0: -20, t1: 64, at: fujiAt, w: 0.85, ease: 12 },
      { t0: 58, t1: 104, at: [toriiPos.x, toriiPos.y + 5, toriiPos.z], w: 0.7, ease: 10 },
      { t0: 118, t1: 160, at: [benchP.x, benchP.y + 0.8, benchP.z - 3], w: 0.5, ease: 8 },
      { t0: 196, t1: 232, at: [angP.x - 3, 0.6, angP.z], w: 0.35, ease: 8 },
      { t0: 238, t1: 305, at: fujiAt, w: 0.9, ease: 14 },
    ];
    const rig = new Rig(path, keys, looks, { height: 1.62, ahead: 8, pitch: 0.0, wander: 0.8 });

    const o = new THREE.Object3D();
    return {
      root, fx: [motes],
      update(t, dt, cam) {
        const s = rig.apply(cam, t);
        crowd.update(t);
        // the rower: slow strokes, gliding between them
        const u = t * 0.7, glide = t * 0.55 + Math.sin(u) * 0.25;
        rower.position.set(-120 + glide, 0.02, -120 + glide * 0.12); rower.rotation.y = Math.PI / 2 - 0.12;
        for (const k of [-1, 1]) { const oar = rower.userData['oar' + k]; oar.rotation.set(0, Math.sin(u) * 0.6 * k, 0.15 * Math.cos(u) * k); }
        ducks.forEach((d, i) => { const a = d.ph + t * d.sp; o.position.set(d.cx + Math.cos(a) * d.r, 0, d.cz + Math.sin(a) * d.r * 0.6); o.rotation.set(0, Math.atan2(-Math.sin(a) * Math.sign(d.sp), Math.cos(a) * Math.sign(d.sp) * 0.6), 0); o.scale.setScalar(1); o.updateMatrix(); duckMesh.setMatrixAt(i, o.matrix); });
        duckMesh.instanceMatrix.needsUpdate = true;
        mist.children.forEach((m, i) => { m.position.x += dt * (0.3 + i * 0.15); });
        return { speed: rig.speed, wood: s > PIER_S, near: { water: clamp(1 - Math.abs(cam.position.z - shoreZ(cam.position.x)) / 12, 0.2, 1), rower: clamp(1 - rower.position.distanceTo(cam.position) / 120, 0, 1) } };
      },
      env(t) {
        const k = smooth(0, 300, t); // the sun climbs, the pink fades to gold
        const sd = sunDir.clone(); sd.y = 0.05 + k * 0.1; sd.normalize();
        return {
          sky: { top: '#14306c', hor: '#eeaa8c', bot: '#c89c94', sunDir: sd, sunCol: '#ffb078', sunGlow: 2.2 + k, halo: 1.3, cloud: 0.18, cloudCol: '#6a6890', cloudLit: '#ffb898', cloudH: 1.4, cum: 0.5, cumH: 0.06, cumCol: '#9a8aa0', cumLit: '#ffd8c0', cumSeed: 3.3, haze: 0.9, stars: 0.25 * (1 - smooth(0, 60, t)) },
          fog: { color: '#c8aeb0', density: 0.0026 },
          hemi: { sky: '#9aa6d0', ground: '#6a5a50', i: 1.7 + k * 0.4 },
          sun: { dir: sd, color: new THREE.Color('#ff9a70').lerp(new THREE.Color('#ffc890'), k), i: 2.8 + k * 1.2, range: 32 },
          exposure: 1.14, bloom: 0.35, thresh: 1.2, rays: 0.3, sat: 1.1, contrast: 1.04, tint: [1.02, 0.99, 1.0], lift: [0.012, 0.01, 0.02], vign: 0.42,
          shTint: [0.9, 0.95, 1.14], hiTint: [1.06, 0.99, 0.94],
          refl: { y: 0 }, wind: 0.35,
        };
      },
    };
  },
};
