// 1 · 千本鳥居 – a morning walk up a mountain through tunnels of vermilion torii, past a fox shrine, to a view over the city.
import * as THREE from 'three';
import { Path, PathField, heightMesh, Builder, boxB, cylB, clamp, smooth, fbm, lerp, roundNormals, rng } from '../util.js';
import { personParts, Crowd } from '../people.js';
import { glowMat, stdMat } from '../mats.js';
import { Rig } from '../camera.js';
import { toriiGeo, stoneLanternGeo, foxGeo, shrineGeo, shimenawaGeo, pagodaGeo, houseGeo, cedarGeos, broadleafGeos, instanced, crossQuads, parasolGeo, COL } from '../props.js';
import { ridges, foliage, mistSheets, rockGeo, cloudTex } from '../scenery.js';
import { clumpTex, fernTex, pavingTex, shaftTex, petalTex, glowTex } from '../textures.js';
import { particleField, shafts } from '../fx.js';

export default {
  id: 'torii', audio: 'torii',
  title: { jp: '千本鳥居', de: 'Tausend Tore', sub: 'Morgen am Berg der Füchse', hanko: '朝' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const sunDir = new THREE.Vector3(0.78, 0.34, -0.52).normalize();

    // ---------------- path ----------------
    const pts = [[0, 0, 14], [0, 0, -6], [1, 0.4, -24], [4, 1.5, -40], [8, 3.5, -60], [6, 5.8, -80], [0, 8, -98], [-6, 10, -114], [-9, 11.2, -130], [-8, 12, -146],
      [-3, 14, -164], [4, 16.5, -182], [7, 19, -200], [4, 21.5, -218], [-1, 23.4, -234], [-3, 24, -246], [-3.5, 24, -254]];
    // jitter the inner control points a little each pass
    for (let i = 2; i < pts.length - 2; i++) { pts[i][0] += R.range(-2.5, 2.5); }
    const path = new Path(pts);
    const L = path.length;
    const field = new PathField(path, -130, -330, 130, 60, 1.5, 70);
    const endP = path.at(L), endT = path.tangent(L);

    const pagodaAt = new THREE.Vector3();
    const tun1 = [34, L * 0.48], clear = [L * 0.48, L * 0.58], tun2 = [L * 0.58 + 4, L - 16];
    const sideOf = (s) => path.side(s);

    // ---------------- terrain ----------------
    const valleyY = -6;
    const groundH = (x, z) => {
      const f = field.sample(x, z);
      let h = f.h + Math.min(f.d, 60) * 0.32 + (fbm(x * 0.04, z * 0.04, 4) - 0.5) * 6 * smooth(3, 14, f.d);
      h = lerp(f.h - 0.12, h, smooth(1.6, 6, f.d));
      // the drop beyond the viewpoint
      const ex = x - endP.x, ez = z - endP.z, ahead = ex * endT.x + ez * endT.z;
      if (ahead > -12) h = lerp(h, Math.min(h, endP.y - 0.15 + Math.max(0, -ahead) * 0.05), smooth(-12, -2, ahead));
      if (ahead > 5.2) h = Math.max(valleyY, Math.min(h, endP.y - 0.15 - (ahead - 5.2) * 2.6 - (ahead - 5.2) ** 2 * 0.015));
      return h;
    };
    const cG = new THREE.Color(), cMoss = new THREE.Color('#4d5e2c'), cDirt = new THREE.Color('#5a4a36'), cLeaf = new THREE.Color('#6b5434'), cStone = new THREE.Color('#8f8a80');
    const tg = heightMesh(-130, -330, 130, 60, 1.5, groundH, (x, z, y, c) => {
      const f = field.sample(x, z), n = fbm(x * 0.15, z * 0.15, 3);
      c.copy(cMoss).lerp(cLeaf, n * 0.8).lerp(cDirt, smooth(5, 2, f.d) * 0.8);
      if (y < valleyY + 6) c.lerp(new THREE.Color('#566048'), 0.6);
    });
    const ground = new THREE.Mesh(tg, stdMat({ detail: 0.5, detailScale: 0.7, roughness: 1 }));
    ground.receiveShadow = true; root.add(ground);
    // valley floor far below
    const vf = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), stdMat({ vertexColors: false, color: '#4e5a44', detail: 0.4, detailScale: 0.02 }));
    vf.position.set(0, valleyY - 0.5, -600); root.add(vf);

    // paved path ribbon
    {
      const segs = Math.ceil(L / 0.6), pos = [], uv = [], idx = [], W = 1.15;
      const p = new THREE.Vector3(), sd = new THREE.Vector3();
      for (let i = 0; i <= segs; i++) {
        const s = (i / segs) * L; path.at(s, p); path.side(s, sd);
        const w = s > L - 14 ? W + smooth(L - 14, L - 6, s) * 5 : s < 30 ? W + 0.8 : W;
        pos.push(p.x - sd.x * w, p.y + 0.02, p.z - sd.z * w, p.x + sd.x * w, p.y + 0.02, p.z + sd.z * w);
        uv.push(0, s / 2.2, w / 1.1, s / 2.2);
        if (i < segs) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const pm = stdMat({ map: pavingTex(R() * 1000 | 0), vertexColors: false, color: '#c9c2b4', roughness: 0.95, detail: 0.3, detailScale: 1.5 });
      const ribbon = new THREE.Mesh(g, pm); ribbon.receiveShadow = true; root.add(ribbon);
    }

    // ---------------- torii tunnels ----------------
    const tGeo = toriiGeo({ h: 2.75, span: 1.95, r: 0.12 });
    const tMat = stdMat({ roughness: 0.6, detail: 0.35, detailScale: 2.2, side: THREE.DoubleSide, selfLit: 0.2 });
    const tl = [];
    const shu = [new THREE.Color('#ffffff'), new THREE.Color('#fff2e6'), new THREE.Color('#ffe6d6'), new THREE.Color('#f2e4dc')];
    for (const [a, b] of [tun1, tun2]) {
      let s = a, nextGap = a + R.range(18, 34);
      while (s < b) {
        if (s > nextGap) { s += R.range(2.5, 6); nextGap = s + R.range(16, 36); continue; }
        const p = path.at(s), tt = path.tangent(s);
        const c = R.pick(shu).clone().multiplyScalar(R.range(0.88, 1.08));
        tl.push({ x: p.x, y: p.y - 0.05, z: p.z, ry: Math.atan2(tt.x, tt.z), s: R.range(0.97, 1.04), color: c });
        s += R.range(0.62, 0.78);
      }
    }
    root.add(instanced(tGeo, tMat, tl));
    // big entrance torii
    const bigS = 13, bp = path.at(bigS), bt = path.tangent(bigS);
    const big = new THREE.Mesh(toriiGeo({ h: 7.2, span: 5.6, r: 0.36, seg: 16 }), stdMat({ roughness: 0.55, detail: 0.3, detailScale: 1.2, selfLit: 0.4 }));
    big.position.set(bp.x, bp.y - 0.1, bp.z); big.rotation.y = Math.atan2(bt.x, bt.z); big.castShadow = big.receiveShadow = true; root.add(big);
    // plaque on the big torii
    {
      const pl = new THREE.Mesh(boxB(0.9, 1.3, 0.12), stdMat({ vertexColors: false, color: '#1d1a17' })); pl.position.set(0, 7.2 * 0.81, 0.18); big.add(pl);
      const gold = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.05), new THREE.MeshStandardMaterial({ color: '#c9a646', metalness: 0.8, roughness: 0.35 })); gold.position.set(0, 7.2 * 0.81 + 0.65, 0.25); big.add(gold);
    }

    // ---------------- stone lanterns, foxes ----------------
    const lanternGeos = [0, 1, 2].map(() => stoneLanternGeo(R, { h: R.range(1.6, 2.2), moss: R.range(0.2, 0.6) }));
    const lmat = stdMat({ detail: 0.6, detailScale: 3, roughness: 0.95 });
    const lanterns = [[], [], []];
    const addLantern = (s, off, rot = 0) => { const p = path.at(s), sd = path.side(s); const x = p.x + sd.x * off, z = p.z + sd.z * off; lanterns[R.int(0, 2)].push({ x, y: groundH(x, z) - 0.05, z, ry: rot + R.range(-0.2, 0.2), s: R.range(0.9, 1.1) }); };
    for (let s = 2; s < 30; s += 5.5) { addLantern(s, -2.6); addLantern(s, 2.6); }
    for (let s = tun1[1] + 2; s < clear[1] - 2; s += 4) { addLantern(s, -2.4); addLantern(s, 2.6); }
    for (let s = tun2[0] + 6; s < tun2[1]; s += R.range(10, 22)) addLantern(s, R.chance(0.5) ? -2.3 : 2.3);
    for (let s = L - 12; s < L; s += 4) { addLantern(s, -5); }
    lanterns.forEach((list, i) => root.add(instanced(lanternGeos[i], lmat, list)));

    const fox = foxGeo({ h: 1.15 }), foxes = [];
    const fmat = stdMat({ detail: 0.7, detailScale: 4, roughness: 0.9 });
    const addFoxPair = (s, off, h = 1) => { const p = path.at(s), sd = path.side(s), tt = path.tangent(s); for (const k of [-1, 1]) { const x = p.x + sd.x * off * k, z = p.z + sd.z * off * k; foxes.push({ x, y: groundH(x, z) - 0.05, z, ry: Math.atan2(-sd.x * k, -sd.z * k) * 0.5 + Math.atan2(-tt.x, -tt.z) * 0.5, s: h }); } };
    addFoxPair(bigS + 3.5, 3.6, 1.3); addFoxPair(tun1[1] + 3, 2.5); addFoxPair(tun2[0] - 1.5, 2.4);
    root.add(instanced(fox, fmat, foxes));

    // ---------------- fox shrine in the clearing ----------------
    const shS = (clear[0] + clear[1]) / 2, shP = path.at(shS), shSide = path.side(shS);
    const shrinePos = new THREE.Vector3(shP.x - shSide.x * 9, 0, shP.z - shSide.z * 9);
    shrinePos.y = groundH(shrinePos.x, shrinePos.z) - 0.2;
    {
      const g = shrineGeo(R, { w: 5.5, d: 4.2, h: 2.8 });
      const m = new THREE.Mesh(g, stdMat({ detail: 0.3, detailScale: 2, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true;
      m.position.copy(shrinePos); m.rotation.y = Math.atan2(shSide.x, shSide.z); root.add(m);
      // warm light from two hanging lanterns under the eave lifts the shaded front
      { const fl = new THREE.PointLight('#ffc890', 30, 14, 1.4); fl.position.set(0, 2.6, 4.6); m.add(fl);
        for (const k of [-1, 1]) { const lt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 12), glowMat('#ffcf8a', 2.4)); lt.position.set(k * 1.6, 2.65, 2.45); m.add(lt); } }
      const rope = new THREE.Mesh(shimenawaGeo(5.2, 0.3, 0.09), stdMat({ side: THREE.DoubleSide })); rope.position.set(0, 0.65 + 2.75, 4.2 / 2 + 0.12); m.add(rope);
      // piles of small offered torii
      const small = []; const sGeo = toriiGeo({ h: 1, span: 0.7, r: 0.05, seg: 6 });
      for (let i = 0; i < 70; i++) {
        const a = R.range(-1.3, 1.3), rr = R.range(4.5, 7.5);
        const lx = Math.sin(a) * rr, lz = Math.cos(a) * rr * 0.6 + 1.5;
        const wp = new THREE.Vector3(lx, 0, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), m.rotation.y).add(shrinePos);
        if (Math.abs(lx) < 1.6 && lz > 2) continue;
        small.push({ x: wp.x, y: groundH(wp.x, wp.z) - 0.05, z: wp.z, ry: m.rotation.y + R.range(-0.4, 0.4), s: R.range(0.3, 1.1), color: R.pick(shu) });
      }
      root.add(instanced(sGeo, tMat, small));
      // ema rack with fox-faced boards
      const eb = new Builder();
      eb.add(boxB(0.08, 1.7, 0.08), COL.woodDark, [-1.3, 0, 0]); eb.add(boxB(0.08, 1.7, 0.08), COL.woodDark, [1.3, 0, 0]);
      eb.add(boxB(2.8, 0.12, 0.3), COL.woodDark, [0, 1.7, 0]);
      for (const y of [0.85, 1.3]) eb.add(boxB(2.6, 0.04, 0.04), COL.woodDark, [0, y, 0]);
      for (let i = 0; i < 46; i++) { const y = i % 2 ? 0.62 : 1.07; eb.add(boxB(0.16, 0.2, 0.012), R.chance(0.5) ? '#e9dfc6' : '#d6c4a0', [-1.2 + (i / 46) * 2.4 + R.range(-0.02, 0.02), y + R.range(-0.03, 0.03), R.range(-0.03, 0.03)], [R.range(-0.1, 0.1), 0, R.range(-0.15, 0.15)]); }
      const ema = new THREE.Mesh(eb.build(), stdMat({ side: THREE.DoubleSide })); ema.castShadow = true;
      ema.position.set(4.2, 0.5, 3.6); ema.rotation.y = -0.5; m.add(ema);
    }

    // ---------------- viewpoint terrace ----------------
    {
      const sd = path.side(L), ry = Math.atan2(endT.x, endT.z);
      const fb = new Builder();
      // a low stone kerb at the edge and one last torii that frames the view
      for (let i = -9; i <= 9; i++) if (Math.abs(i) > 2 || R.chance(0.3)) fb.add(new THREE.IcosahedronGeometry(R.range(0.35, 0.7), 1), R.pick(['#3c5424', '#46602a', '#5a5a4a', '#4a5a30']), [i * 1.0 + R.range(-0.3, 0.3), 0.05, R.range(-0.4, 0.4)], [0, R.range(0, 3), 0], [1.2, R.range(0.35, 0.6), 1], { jitter: 0.25 });
      const fence = new THREE.Mesh(fb.build(), stdMat({ detail: 0.5, detailScale: 3 })); fence.castShadow = fence.receiveShadow = true;
      const fp = endP.clone().addScaledVector(endT, 5.3); fence.position.set(fp.x, endP.y - 0.05, fp.z); fence.rotation.y = ry; root.add(fence);
      { const pv = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), stdMat({ map: pavingTex(R() * 1000 | 0), vertexColors: false, color: '#c9c2b4', roughness: 0.95, detail: 0.3, detailScale: 1.5 }));
        pv.material.map.repeat.set(4, 4); const c0 = endP.clone().addScaledVector(endT, 0.6); pv.position.set(c0.x, endP.y + 0.025, c0.z); pv.rotation.y = ry; pv.receiveShadow = true; root.add(pv); }
      const lastT = new THREE.Mesh(toriiGeo({ h: 4.3, span: 3.7, r: 0.19, seg: 14 }), stdMat({ roughness: 0.55, detail: 0.3, detailScale: 2, selfLit: 0.4 })); lastT.castShadow = true;
      const tp = endP.clone().addScaledVector(endT, 3.3); lastT.position.set(tp.x, endP.y - 0.05, tp.z); lastT.rotation.y = ry; root.add(lastT);
      // tea bench with red cloth and parasol
      const bb = new Builder();
      bb.add(boxB(2.2, 0.45, 0.85), COL.woodDark); bb.add(boxB(2.3, 0.05, 0.95), '#b5261c', [0, 0.45, 0]); bb.add(boxB(0.18, 0.4, 0.97), '#b5261c', [1.08, 0.12, 0]);
      const bench = new THREE.Mesh(bb.build(), stdMat({})); bench.castShadow = true;
      const bpos = endP.clone().addScaledVector(sd, -4.6).addScaledVector(endT, -5); bench.position.set(bpos.x, endP.y, bpos.z); bench.rotation.y = ry + Math.PI / 2 + 0.2; root.add(bench);
      const para = new THREE.Mesh(parasolGeo({ r: 1.8, h: 2.6 }), stdMat({ side: THREE.DoubleSide, roughness: 0.7 })); para.castShadow = true;
      para.position.set(bpos.x - sd.x * 0.6, endP.y, bpos.z - sd.z * 0.6); para.rotation.z = 0.08; root.add(para);
    }

    // ---------------- forest ----------------
    const cedarTex = clumpTex(R() * 1e4 | 0, ['#25391f', '#2d4424', '#1f321c', '#36502a'], 'needle');
    const broadTex = clumpTex(R() * 1e4 | 0, ['#3f6a2a', '#4f7c30', '#5a8a36', '#365c24']);
    const sakuraTex = clumpTex(R() * 1e4 | 0, ['#f4c4cf', '#f8d6de', '#eeb2c0', '#fbe4e8']);
    const cf = foliage(cedarTex, { wind: 0.12, windH: 25, emissive: 0.16 }), bf = foliage(broadTex, { wind: 0.25, windH: 9, emissive: 0.16 }), sf = foliage(sakuraTex, { wind: 0.2, windH: 8, emissive: 0.12 });
    const trunkMat = stdMat({ detail: 0.6, detailScale: 1.8, roughness: 1 });
    const cedarV = [0, 1, 2].map(() => cedarGeos(R, { h: R.range(22, 30) }));
    cedarV.forEach((v) => roundNormals(v.crown, 0, 0, 0.5));
    const broadV = [0, 1].map(() => broadleafGeos(R, { h: R.range(7, 10), spread: R.range(3, 4.5) }));
    broadV.forEach((v) => roundNormals(v.crown, 0, 0, 0.7));
    const cedars = [[], [], []], broads = [[], []], sakuras = [];
    const vista = (x, z) => { const ex = x - endP.x, ez = z - endP.z; return ex * endT.x + ez * endT.z > -2; };
    const shrineClear = (x, z) => Math.hypot(x - shrinePos.x, z - shrinePos.z) < 9;
    for (let i = 0; i < 1400 && cedars.flat().length < 380; i++) {
      const x = R.range(-110, 110), z = R.range(-300, 40), f = field.sample(x, z);
      if (f.d < 3.2 || f.d > 75 || vista(x, z) || shrineClear(x, z)) continue;
      if (f.d > 20 && R.chance(0.5)) continue;
      cedars[R.int(0, 2)].push({ x, y: groundH(x, z), z, ry: R.range(0, 6.28), s: R.range(0.75, 1.15), color: new THREE.Color().setHSL(0.25, 0.25, R.range(0.42, 0.55)) });
    }
    for (let i = 0; i < 900 && broads.flat().length < 140; i++) {
      const x = R.range(-90, 90), z = R.range(-290, 40), f = field.sample(x, z);
      if (f.d < 3.5 || f.d > 45 || vista(x, z) || shrineClear(x, z)) continue;
      broads[R.int(0, 1)].push({ x, y: groundH(x, z), z, ry: R.range(0, 6.28), s: R.range(0.8, 1.3), color: new THREE.Color().setHSL(R.range(0.22, 0.3), 0.4, R.range(0.45, 0.6)) });
    }
    // cherry trees near the shrine and the terrace
    for (const [c, n, r0, r1] of [[shrinePos, 5, 6, 13], [endP, 6, 5, 14]]) for (let i = 0; i < n; i++) {
      const a = R.range(0, 6.28), rr = R.range(r0, r1), x = c.x + Math.cos(a) * rr, z = c.z + Math.sin(a) * rr;
      if (field.sample(x, z).d < 3) continue;
      if (c === endP && vista(x, z) && Math.hypot(x - endP.x, z - endP.z) > 6) continue;
      sakuras.push({ x, y: groundH(x, z), z, ry: R.range(0, 6.28), s: R.range(0.8, 1.1) });
    }
    cedarV.forEach((v, i) => { root.add(instanced(v.trunk, trunkMat, cedars[i])); root.add(instanced(v.crown, cf.m, cedars[i], { depth: cf.d })); });
    broadV.forEach((v, i) => { root.add(instanced(v.trunk, trunkMat, broads[i])); root.add(instanced(v.crown, bf.m, broads[i], { depth: bf.d })); });
    root.add(instanced(broadV[0].trunk, trunkMat, sakuras)); root.add(instanced(broadV[0].crown, sf.m, sakuras, { depth: sf.d }));

    // undergrowth: ferns and rocks
    const fernG = crossQuads(1.4, 1.0, 3, -0.08); roundNormals(fernG, 0, 0, 1.2);
    const ff = foliage(fernTex(R() * 1e4 | 0), { wind: 0.08, windH: 1, emissive: 0.2, shadow: false });
    const ferns = [];
    for (let i = 0; i < 4000 && ferns.length < 1100; i++) {
      const s = R.range(0, L - 8), p = path.at(s), sd = path.side(s), off = (R.chance(0.5) ? 1 : -1) * R.range(1.5, 14);
      const x = p.x + sd.x * off + R.range(-1, 1), z = p.z + sd.z * off + R.range(-1, 1);
      if (field.sample(x, z).d < 1.5 || shrineClear(x, z)) continue;
      ferns.push({ x, y: groundH(x, z), z, ry: R.range(0, 6.28), s: R.range(0.6, 1.4), color: new THREE.Color().setHSL(R.range(0.2, 0.28), 0.4, R.range(0.4, 0.6)) });
    }
    root.add(instanced(fernG, ff.m, ferns, { shadow: false }));
    const rg = rockGeo(R, { r: 1, flat: 0.6 }), rocks = [];
    for (let i = 0; i < 200; i++) { const x = R.range(-60, 60), z = R.range(-280, 30), f = field.sample(x, z); if (f.d < 2.5 || f.d > 30 || vista(x, z)) continue; rocks.push({ x, y: groundH(x, z), z, ry: R.range(0, 6.28), s: R.range(0.3, 1.2), color: new THREE.Color().setHSL(0.2, 0.15, R.range(0.35, 0.5)) }); }
    root.add(instanced(rg, stdMat({ detail: 0.8, detailScale: 2, vertexColors: false, color: '#ffffff' }), rocks));

    // ---------------- the city in the valley ----------------
    {
      const hv = [0, 1, 2, 3].map((k) => houseGeo(R, { w: R.range(6, 10), d: R.range(7, 12), h: 3, floors: R.int(1, 2), roof: k % 2 ? '#3a3f45' : '#4a4d52' }));
      const lists = [[], [], [], []];
      const fwd = new THREE.Vector3(endT.x, 0, endT.z).normalize(), rt = new THREE.Vector3(-fwd.z, 0, fwd.x);
      for (let i = 0; i < 1300; i++) {
        const a = R.range(-1.2, 1.2), d = R.range(70, 750);
        const gx = Math.round((Math.sin(a) * d) / 14) * 14, gz = Math.round((Math.cos(a) * d) / 14) * 14;
        const x = endP.x + rt.x * gx + fwd.x * gz, z = endP.z + rt.z * gx + fwd.z * gz;
        if (groundH(x, z) > valleyY + 1) continue;
        lists[R.int(0, 3)].push({ x: x + R.range(-2, 2), y: valleyY, z: z + R.range(-2, 2), ry: Math.atan2(fwd.x, fwd.z) + (R.chance(0.5) ? 0 : Math.PI / 2), s: R.range(0.9, 1.2) });
      }
      const hm = stdMat({ detail: 0.3, detailScale: 0.5, side: THREE.DoubleSide });
      const tt2 = []; for (let i = 0; i < 500; i++) { const a = R.range(-1.2, 1.2), d = R.range(90, 700); const x = endP.x + rt.x * Math.sin(a) * d + fwd.x * Math.cos(a) * d, z = endP.z + rt.z * Math.sin(a) * d + fwd.z * Math.cos(a) * d; tt2.push({ x, y: valleyY, z, ry: R() * 6, s: R.range(1.5, 2.6), color: new THREE.Color().setHSL(R.range(0.22, 0.32), 0.35, R.range(0.35, 0.5)) }); }
      root.add(instanced(broadV[0].trunk, trunkMat, tt2, { shadow: false, receive: false })); root.add(instanced(broadV[0].crown, bf.m, tt2, { shadow: false, receive: false }));
      lists.forEach((l, i) => root.add(instanced(hv[i], hm, l, { shadow: false, receive: false })));
      const pg = new THREE.Mesh(pagodaGeo({ h: 38 }), stdMat({ side: THREE.DoubleSide })); pg.castShadow = true;
      const pp = endP.clone().addScaledVector(fwd, 88).addScaledVector(rt, -12), hillTop = valleyY + 13;
      pg.position.set(pp.x, hillTop - 0.5, pp.z); pg.rotation.y = 0.3; root.add(pg);
      pagodaAt.copy(pg.position).add(new THREE.Vector3(0, 15, 0));
      // the temple hill: a wooded mound with a hall beside the pagoda
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), stdMat({ vertexColors: false, color: '#5a6a3a', detail: 0.6, detailScale: 0.15 }));
      hill.scale.set(46, 13.5, 38); hill.position.set(pp.x, valleyY - 0.5, pp.z); root.add(hill);
      const ht = [];
      for (let i = 0; i < 90; i++) { const a = R.range(0, 6.28), r = Math.sqrt(R()) * 0.95; const x = pp.x + Math.cos(a) * r * 46, z = pp.z + Math.sin(a) * r * 38; if (Math.hypot(x - pp.x, z - pp.z) < 19) continue; const y = valleyY - 0.5 + 13.5 * Math.sqrt(Math.max(0, 1 - r * r)); ht.push({ x, y, z, ry: R() * 6, s: R.range(0.8, 1.25), color: new THREE.Color().setHSL(R.range(0.2, 0.3), 0.4, R.range(0.4, 0.55)) }); }
      root.add(instanced(broadV[1].trunk, trunkMat, ht, { shadow: false })); root.add(instanced(broadV[1].crown, bf.m, ht, { shadow: false }));
      { const hb = new Builder(); hb.add(boxB(14, 5, 10), '#7a4a30'); hb.add(boxB(14.4, 0.6, 10.4), '#ece6d8', [0, 1.2, 0]); const hm2 = new THREE.Mesh(hb.build(), stdMat({}));
        const hp = pp.clone().addScaledVector(rt, 13).addScaledVector(fwd, 4); hm2.position.set(hp.x, hillTop - 1, hp.z); hm2.rotation.y = Math.atan2(fwd.x, fwd.z); root.add(hm2);
        const rb = new Builder(); roofInto2(rb, 14, 10); const rm = new THREE.Mesh(rb.build(), stdMat({})); rm.position.set(hp.x, hillTop + 4, hp.z); rm.rotation.y = hm2.rotation.y; root.add(rm); }
      // big temple roofs among the houses
      for (let k = 0; k < 4; k++) {
        const b = new Builder(); const tw = R.range(16, 26), td = R.range(12, 18);
        b.add(boxB(tw, 7, td), '#6b4a34');
        const tp = endP.clone().addScaledVector(fwd, R.range(260, 600)).addScaledVector(rt, R.range(-250, 250));
        const tm = new THREE.Mesh(b.build(), hm); tm.position.set(tp.x, valleyY, tp.z); root.add(tm);
        const rb = new Builder(); roofInto2(rb, tw, td);
        const rm = new THREE.Mesh(rb.build(), hm); rm.position.set(tp.x, valleyY + 7, tp.z); root.add(rm);
      }
      root.add(ridges({ cx: endP.x, cz: endP.z, dir: Math.atan2(fwd.x, -fwd.z), spread: Math.PI * 1.3, base: valleyY - 20, seed: R() * 10, layers: [
        { dist: 900, h: 140, freq: 5, top: '#7d93a6', bot: '#b8c4cc', mist: 0.6 },
        { dist: 1300, h: 230, freq: 4, top: '#93a8ba', bot: '#c9d2d8' },
        { dist: 1800, h: 320, freq: 3, top: '#adbccb', bot: '#d6dde2' },
      ] }));
      const ct = cloudTex(R() * 100 | 0);
      root.add(mistSheets([
        { x: endP.x + fwd.x * 420, y: valleyY + 8, z: endP.z + fwd.z * 420, w: 900, d: 500, o: 0.1 },
        { x: endP.x + fwd.x * 500 - rt.x * 200, y: valleyY + 18, z: endP.z + fwd.z * 500, w: 900, d: 600, o: 0.12, r: 1 },
        { x: endP.x + fwd.x * 260 + rt.x * 160, y: valleyY + 4, z: endP.z + fwd.z * 260 + rt.z * 160, w: 400, d: 300, o: 0.08, r: 2 },
      ], ct, '#f4ece4'));
    }

    // ---------------- light & air ----------------
    const sh = [];
    for (let i = 0; i < 70; i++) {
      const s = R.range(0, L - 10), p = path.at(s), sd = path.side(s), off = R.range(-14, 14);
      sh.push({ x: p.x + sd.x * off + sunDir.x * 18, y: p.y + 20, z: p.z + sd.z * off + sunDir.z * 18, w: R.range(0.6, 2.2), h: R.range(18, 30), spin: R.range(0, 3) });
    }
    root.add(shafts(sh, shaftTex(), '#ffe0b0', 0.22, sunDir));
    const motes = particleField({ count: 900, box: [26, 12, 26], kind: 'motes', color: '#ffe2b8', size: 0.035, intensity: 2.5, drift: 0.6, fall: 0.01, seed: R() * 1e4 | 0 });
    const petals = particleField({ count: 700, box: [30, 16, 30], kind: 'leaf', map: petalTex(), atlas: 4, size: 0.035, fall: 0.45, drift: 0.5, spin: 1.5, blending: THREE.NormalBlending, intensity: 1.4, seed: R() * 1e4 | 0 });
    root.add(motes, petals);

    // ---------------- camera ----------------
    const keys = [[0, 0], [14, 6], [38, 20], [52, 32], [145, tun1[1] - 2], [158, shS - 5], [192, shS - 1], [204, shS + 8], [262, L - 14], [282, L - 2.5], [300, L - 1.5]];
    const endRt = new THREE.Vector3(-endT.z, 0, endT.x).normalize();
    const fox1 = path.at(bigS + 3.5).add(new THREE.Vector3(0, 1.5, 0));
    const looks = [
      { t0: 3, t1: 24, at: [bp.x, bp.y + 4.2, bp.z], w: 0.45, ease: 7 },
      { t0: 30, t1: 44, at: [fox1.x, fox1.y, fox1.z], w: 0.35, ease: 5 },
      { t0: 150, t1: 200, at: [shrinePos.x, shrinePos.y + 1.6, shrinePos.z], w: 0.85, ease: 9 },
      { t0: 262, t1: 305, at: () => pagodaAt.clone().addScaledVector(endRt, 8).add(new THREE.Vector3(0, -2, 0)), w: 0.85, ease: 12 },
    ];
    const rig = new Rig(path, keys, looks, { height: 1.62, ahead: 7, pitch: -0.01, wander: 1, fov: [[0, 50], [262, 50], [290, 57], [300, 57]] });

    // ---------------- people: a miko sweeping by the gate, two visitors praying at the fox shrine, someone taking a photo of the view
    const P = (o) => personParts(rng(R() * 1e6 | 0), o);
    const crowd = new Crowd([
      P({ outfit: 'miko', tool: 'broom', arms: ['hold', 'hold'], split: 'arms' }),
      P({ outfit: 'kimono', arms: ['pray', 'pray'] }), P({ outfit: R.chance(0.5) ? 'yukata' : 'coat', arms: ['pray', 'pray'] }),
      P({ outfit: R.pick(['casual', 'trench', 'coat']), arms: ['photo', 'photo'], split: 'right' }),
    ], stdMat({ roughness: 0.8 }));
    { const s = bigS + 7, p = path.at(s), sd = path.side(s), x = p.x + sd.x * 2.4, z = p.z + sd.z * 2.4, tt = path.tangent(s); crowd.add(0, { x, y: groundH(x, z) - 0.04, z, ry: Math.atan2(-tt.x, -tt.z) + 0.6 }, 'sweep'); }
    { const dx = shSide.x, dz = shSide.z, ry = Math.atan2(-dx, -dz);
      for (const [vi, off] of [[1, -0.45], [2, 0.45]]) { const x = shrinePos.x + dx * 3.6 + dz * off, z = shrinePos.z + dz * 3.6 - dx * off; crowd.add(vi, { x, y: groundH(x, z) - 0.04, z, ry }, 'pray'); } }
    { const p = path.at(L), x = p.x + endT.x * 4.7 + endRt.x * 0.9, z = p.z + endT.z * 4.7 + endRt.z * 0.9, tgt = pagodaAt.clone().addScaledVector(endRt, 8);
      crowd.add(3, { x, y: Math.max(groundH(x, z) - 0.04, endP.y - 0.02), z, ry: Math.atan2(tgt.x - x, tgt.z - z) }, 'look'); }
    root.add(crowd.finish());
    const fogAt = (t) => lerp(0.0095, 0.0011, smooth(250, 280, t));

    return {
      root, fx: [motes, petals], glow: null,
      update(t, dt, cam) {
        const s = rig.apply(cam, t);
        crowd.update(t);
        petals.userData.u.uOpacity.value = 0.25 + smooth(L * 0.4, L * 0.6, s) * 0.4 + smooth(L - 30, L - 10, s) * 0.5;
        const near = { shrine: clamp(1 - Math.abs(s - shS) / 14, 0, 1), water: 0 };
        return { speed: rig.speed, near };
      },
      env(t) {
        return {
          sky: { top: '#4f7fbf', hor: '#f0d2b4', bot: '#c9c0b4', sunDir, sunCol: '#ffd9a8', sunGlow: 2.2, halo: 1.0, cloud: 0.25, cloudCol: '#c9b6a8', cloudLit: '#fff2e0', cum: 1, cumH: 0.17, cumCol: '#a8aec4', cumLit: '#fff8ee', cumSeed: 0.4, haze: 0.6 },
          fog: { color: '#d6c8ae', density: fogAt(t) },
          hemi: { sky: '#b4c6d6', ground: '#7a7250', i: 2.3 },
          sun: { dir: sunDir, color: '#ffd8a6', i: 4.2, range: 32 },
          exposure: 1.3, bloom: 0.3, thresh: 1.3, rays: 0.65, sat: 1.12, contrast: 1.04, tint: [1.02, 1.0, 0.97], lift: [0.012, 0.008, 0.012], vign: 0.45,
          wind: 0.8,
        };
      },
    };
  },
};

// wide temple roof (local helper)
function roofInto2(b, w, d) {
  const half = d / 2 + 2, rise = half * 0.55;
  for (const sd of [-1, 1]) {
    const g = new THREE.BoxGeometry(w + 4, 0.4, Math.hypot(half, rise)); g.translate(0, 0, sd * Math.hypot(half, rise) / 2); g.rotateX(sd * Math.atan2(rise, half)); g.translate(0, rise, 0);
    b.add(g, '#3b3f44');
  }
}
