// 2 · 竹林 – a path through a towering bamboo grove at midday: swaying culms, dappled light, brushwood fences, a rickshaw.
import * as THREE from 'three';
import { Path, PathField, heightMesh, Builder, boxB, cylB, clamp, smooth, fbm, lerp, roundNormals, TAU } from '../util.js';
import { stdMat } from '../mats.js';
import { Rig } from '../camera.js';
import { stoneLanternGeo, toriiGeo, instanced, crossQuads, broadleafGeos, COL, roofInto } from '../props.js';
import { foliage, rockGeo } from '../scenery.js';
import { bambooLeafTex, culmTex, brushTex, shaftTex, petalTex, clumpTex, fernTex } from '../textures.js';
import { particleField, shafts } from '../fx.js';
import { mergeGeometries, rng } from '../util.js';
import { personParts, Crowd } from '../people.js';

export default {
  id: 'bamboo', audio: 'bamboo',
  title: { jp: '竹林の小径', de: 'Der Bambushain', sub: 'Mittag, wenn der Wind durch die Halme geht', hanko: '昼' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const sunDir = new THREE.Vector3(0.3, 0.88, -0.36).normalize();

    // path: gently winding, slight ups and downs
    const pts = []; const ph = R.range(0, 6);
    for (let i = 0; i <= 12; i++) { const z = 16 - i * 17; pts.push([Math.sin(i * 0.7 + ph) * 5 + Math.sin(i * 0.31) * 3, Math.sin(i * 0.5 + ph) * 0.8 + i * 0.12, z]); }
    pts[0][0] = pts[1][0]; pts[12][0] = pts[11][0];
    const path = new Path(pts); const L = path.length;
    const field = new PathField(path, -80, -220, 80, 40, 1, 40);
    const groundH = (x, z) => { const f = field.sample(x, z); const n = (fbm(x * 0.05, z * 0.05, 3) - 0.5) * 2.5; return lerp(f.h - 0.05, f.h + n + Math.min(f.d, 40) * 0.05, smooth(1.3, 4, f.d)); };
    const cSoil = new THREE.Color('#4a3a26'), cLitter = new THREE.Color('#8a7444'), cPath = new THREE.Color('#a8987a'), cMoss = new THREE.Color('#566a30');
    const g = heightMesh(-80, -220, 80, 40, 1, groundH, (x, z, y, c) => {
      const f = field.sample(x, z), n = fbm(x * 0.3, z * 0.3, 3), m = fbm(x * 0.07 + 9, z * 0.07, 3);
      c.copy(cSoil).lerp(cLitter, n * 0.9).lerp(cMoss, smooth(0.5, 0.7, m) * 0.6 + smooth(L - 8, L + 4, f.s) * 0.8).lerp(cPath, smooth(1.6, 1.0, f.d));
    });
    const ground = new THREE.Mesh(g, stdMat({ detail: 0.6, detailScale: 1.4 })); ground.receiveShadow = true; root.add(ground);

    // ---------- bamboo ----------
    const H = 17;
    const culm = new THREE.CylinderGeometry(0.06, 0.075, H, 7, 10, true); culm.translate(0, H / 2 - 0.2, 0);
    const ct = culmTex(R() * 1e3 | 0); ct.repeat.set(1, H / 0.42);
    const culmMat = stdMat({ map: ct, vertexColors: false, roughness: 0.42, wind: 0.55, windH: H, windF: 0.7, detail: 0.15, detailScale: 3 });
    // leaf crown: cards along the upper part
    const cards = [];
    for (let i = 0; i < 34; i++) {
      const y = H * R.range(0.5, 1.0), a = R() * TAU, r = R.range(0.3, 1.8) * (1.1 - (y / H) * 0.5), s = R.range(1.2, 2.2);
      const c = new THREE.PlaneGeometry(s, s); c.rotateX(R.range(-0.9, 0.9)); c.rotateY(a); c.translate(Math.cos(a) * r, y, Math.sin(a) * r); cards.push(c);
    }
    const crown = mergeGeometries(cards); roundNormals(crown, 0, 0, 0.8);
    const lf = foliage(bambooLeafTex(R() * 1e3 | 0), { wind: 0.55, windH: H, windF: 0.7, emissive: 0.18, alphaTest: 0.4 });
    const culms = [];
    for (let i = 0; i < 12000 && culms.length < 3400; i++) {
      const x = R.range(-60, 60), z = R.range(-215, 35), f = field.sample(x, z);
      if (f.d < 2.3 || f.d > 48) continue;
      if (f.d > 15 && R.chance(0.45)) continue;
      // clumps: bamboo grows in groups
      const k = R.int(1, 4);
      for (let j = 0; j < k; j++) {
        const xx = x + R.range(-0.8, 0.8), zz = z + R.range(-0.8, 0.8); if (field.sample(xx, zz).d < 2.2) continue;
        const lean = R.range(0, 0.09) + smooth(4, 2.3, f.d) * 0.05, la = R() * TAU;
        culms.push({ x: xx, y: groundH(xx, zz) - 0.1, z: zz, ry: R() * TAU, rx: Math.cos(la) * lean, rz: Math.sin(la) * lean, s: R.range(0.75, 1.25), color: new THREE.Color().setHSL(R.range(0.18, 0.26), R.range(0.2, 0.5), R.range(0.55, 0.85)) });
      }
    }
    root.add(instanced(culm, culmMat, culms));
    root.add(instanced(crown, lf.m, culms, { depth: lf.d }));
    // a few fallen culms lying in the grove
    const fallen = [];
    for (let i = 0; i < 40; i++) { const x = R.range(-30, 30), z = R.range(-200, 20), f = field.sample(x, z); if (f.d < 7) continue; fallen.push({ x, y: groundH(x, z) + 0.06, z, ry: R() * TAU, rz: Math.PI / 2 - R.range(0.0, 0.04), s: R.range(0.2, 0.32), color: new THREE.Color('#b8a868') }); }
    root.add(instanced(culm, stdMat({ map: ct, vertexColors: false, roughness: 0.6 }), fallen));

    // ---------- brushwood fences along the path ----------
    {
      const panel = new Builder();
      const bt = brushTex(R() * 1e3 | 0);
      const pg = new THREE.BoxGeometry(2.02, 1.3, 0.14); pg.translate(0, 0.62, 0);
      const fenceMat = stdMat({ map: bt, vertexColors: false, roughness: 0.95, color: '#ffffff', alphaTest: 0.5, side: THREE.DoubleSide }); fenceMat.alphaToCoverage = true;
      const railG = new THREE.CylinderGeometry(0.035, 0.035, 2.02, 6); railG.rotateZ(Math.PI / 2);
      const pb = new Builder(); pb.add(railG, '#a6a060', [0, 1.0, -0.08]); pb.add(railG, '#a6a060', [0, 1.0, 0.08]); pb.add(cylB(0.05, 0.05, 1.15, 6), '#5a4228', [1.0, 0, 0]);
      const railGeo = pb.build();
      const list = [];
      for (let s = 3; s < L - 4; s += 2.0) {
        if (Math.abs(s - L * 0.68) < 3) continue; // opening for the rickshaw spot
        const p = path.at(s), t = path.tangent(s), sd = path.side(s);
        for (const k of [-1, 1]) { const off = 1.85; list.push({ x: p.x + sd.x * off * k, y: path.at(s).y - 0.05, z: p.z + sd.z * off * k, ry: Math.atan2(t.x, t.z) + Math.PI / 2, s: 1, sy: R.range(0.92, 1.06) }); }
      }
      root.add(instanced(pg, fenceMat, list));
      root.add(instanced(railGeo, stdMat({ roughness: 0.5 }), list));
    }

    // ---------- stone lanterns, small shrine, rickshaw ----------
    const lmat = stdMat({ detail: 0.6, detailScale: 3 });
    const lg = stoneLanternGeo(R, { h: 1.9, moss: 0.6 }), lan = [];
    for (const s of [6, L * 0.3, L * 0.55, L - 12]) { const p = path.at(s), sd = path.side(s); const k = R.chance(0.5) ? 1 : -1; const x = p.x + sd.x * 2.7 * k, z = p.z + sd.z * 2.7 * k; lan.push({ x, y: groundH(x, z), z, ry: R() * 6, s: 1 }); }
    root.add(instanced(lg, lmat, lan));
    // hokora: a tiny roofed shrine with a mini torii
    {
      const s = L * 0.42, p = path.at(s), sd = path.side(s), t = path.tangent(s);
      const b = new Builder();
      b.add(boxB(1.2, 0.7, 1.0), COL.stoneDark); b.add(boxB(0.8, 0.8, 0.7), COL.wood, [0, 0.7, 0]); b.add(boxB(0.5, 0.5, 0.02), '#1f1812', [0, 0.82, 0.36]);
      roofInto(b, { y: 1.5, w: 0.8, d: 0.7, pitch: 0.6, over: 0.25, thick: 0.06, color: '#3d3a33' });
      const m = new THREE.Mesh(b.build(), stdMat({ side: THREE.DoubleSide, detail: 0.4, detailScale: 4 })); m.castShadow = true;
      const x = p.x - sd.x * 4.2, z = p.z - sd.z * 4.2; m.position.set(x, groundH(x, z), z); m.rotation.y = Math.atan2(sd.x, sd.z); root.add(m);
      const tr = new THREE.Mesh(toriiGeo({ h: 1.3, span: 0.9, r: 0.05, seg: 6 }), stdMat({})); tr.position.set(0, 0, 1.4); m.add(tr);
    }
    const rickPos = new THREE.Vector3(); let rickRy = 0;
    {
      const s = L * 0.68, p = path.at(s), sd = path.side(s), t = path.tangent(s);
      const b = new Builder();
      const wheel = new THREE.TorusGeometry(0.62, 0.035, 6, 28);
      for (const k of [-1, 1]) {
        b.add(wheel, '#1c1a18', [k * 0.55, 0.65, 0], [0, Math.PI / 2, 0]);
        for (let i = 0; i < 12; i++) b.add(boxB(0.015, 0.6, 0.015), '#3a2618', [k * 0.55, 0.65, 0], [(i / 12) * Math.PI * 2, 0, 0], [1, 1, 1], { pre: new THREE.Matrix4().makeTranslation(0, -0.0, 0) });
        b.add(cylB(0.06, 0.06, 0.1, 8), '#c9a646', [k * 0.5, 0.65, 0], [0, 0, Math.PI / 2]);
      }
      b.add(boxB(1.05, 0.35, 0.75), '#151313', [0, 0.85, 0.05]); // body
      b.add(boxB(0.95, 0.1, 0.6), '#b0201a', [0, 1.2, 0.05]); // seat cushion
      b.add(boxB(1.0, 0.65, 0.08), '#151313', [0, 1.2, -0.3], [-0.25, 0, 0]); // back
      const hood = new THREE.CylinderGeometry(0.6, 0.6, 1.05, 12, 1, true, 0, Math.PI); hood.rotateZ(Math.PI / 2); hood.rotateX(Math.PI * 0.62);
      b.add(hood, '#1d1b1a', [0, 1.75, -0.25]);
      for (const k of [-1, 1]) b.add(boxB(0.05, 0.05, 2.3), '#2a1c12', [k * 0.45, 0.82, 1.3], [0.32, 0, 0]);
      b.add(boxB(0.95, 0.05, 0.05), '#2a1c12', [0, 0.45, 2.35]);
      const rk = new THREE.Mesh(b.build(), stdMat({ roughness: 0.4, side: THREE.DoubleSide })); rk.castShadow = true;
      const x = p.x + sd.x * 3.3, z = p.z + sd.z * 3.3; rk.position.set(x, groundH(x, z) - 0.02, z); rk.rotation.y = Math.atan2(-sd.x, -sd.z) + 0.6; root.add(rk);
      rickPos.set(x, groundH(x, z) + 1.0, z);
      rickRy = rk.rotation.y;
    }
    // ---------- people: the rickshaw runner waiting for a fare, a couple in yukata photographing the canopy ----------
    const P = (o) => personParts(rng(R() * 1e6 | 0), o);
    const crowd = new Crowd([P({ outfit: 'shafu', arms: ['down', 'down'] }), P({ outfit: 'yukata', arms: ['photo', 'photo'], split: 'right' }), P({ outfit: 'yukata', arms: ['down', 'down'] })], stdMat({ roughness: 0.8 }));
    { const c = Math.cos(rickRy), s = Math.sin(rickRy), lx = 0.95, lz = 1.7, x = rickPos.x + lx * c + lz * s, z = rickPos.z - lx * s + lz * c;
      crowd.add(0, { x, y: groundH(x, z) - 0.02, z, ry: rickRy - 0.9 }, 'wait'); }
    { const s = L - 5.5, p = path.at(s), sd = path.side(s), tt = path.tangent(s), ry = Math.atan2(tt.x, tt.z) - 0.35;
      for (const [vi, off, fw] of [[1, -0.9, 0], [2, -1.35, 0.55]]) { const x = p.x + sd.x * off + tt.x * fw, z = p.z + sd.z * off + tt.z * fw; crowd.add(vi, { x, y: groundH(x, z) - 0.02, z, ry: ry + (vi === 2 ? 0.7 : 0) }, vi === 1 ? 'look' : 'talk', { side: -1 }); } }
    root.add(crowd.finish());

    // ---------- the gate at the end (thatched roof) and a glimpse of a moss garden ----------
    const gatePos = new THREE.Vector3();
    {
      const p = path.at(L - 1), t = path.tangent(L - 1);
      const b = new Builder();
      for (const k of [-1, 1]) { b.add(cylB(0.14, 0.16, 3.1, 10), COL.woodDark, [k * 1.35, 0, 0]); b.add(boxB(0.8, 0.2, 0.25), COL.stoneDark, [k * 1.35, 0, 0]); }
      b.add(boxB(3.4, 0.2, 0.2), COL.woodDark, [0, 2.6, 0]);
      b.add(boxB(3.6, 0.18, 0.24), COL.woodDark, [0, 3.0, 0]);
      // thick thatch
      roofInto(b, { y: 3.1, w: 3.2, d: 1.6, pitch: 0.9, over: 0.9, thick: 0.5, color: '#9a8458', hip: false });
      for (const k of [-1, 1]) { b.add(boxB(3.2, 1.6, 0.12), '#7a6444', [k * 3.6, 0, 0]); b.add(boxB(3.3, 0.1, 0.3), '#3a2c1c', [k * 3.6, 1.6, 0]); b.add(cylB(0.08, 0.08, 1.8, 8), COL.woodDark, [k * 5.2, 0, 0]); }
      // moss on the thatch ridge
      b.add(boxB(4.6, 0.25, 0.5), '#4f6a2c', [0, 3.1 + (0.8 + 0.9) * 0.9 + 0.15, 0]);
      for (const k of [-1, 1]) b.add(boxB(0.9, 1.0, 0.1), '#6e5a3a', [k * 1.85, 0, 0]);
      const gm = new THREE.Mesh(b.build(), stdMat({ side: THREE.DoubleSide, detail: 0.6, detailScale: 3 })); gm.castShadow = gm.receiveShadow = true;
      gm.position.set(p.x, groundH(p.x, p.z) - 0.05, p.z); gm.rotation.y = Math.atan2(t.x, t.z); root.add(gm);
      gatePos.copy(gm.position).add(new THREE.Vector3(0, 2.2, 0));
      // maples beyond the gate (autumn colours, a hint of the next scene)
      const mt = clumpTex(R() * 1e3 | 0, ['#c8401c', '#e0642a', '#b02a18', '#e88a3a']);
      const mf = foliage(mt, { wind: 0.2, windH: 6, emissive: 0.2 });
      const bv = broadleafGeos(R, { h: 6, spread: 3 }); roundNormals(bv.crown, 0, 0, 0.7);
      const ml = [];
      for (let i = 0; i < 4; i++) { const q = p.clone().addScaledVector(t, R.range(6, 14)).addScaledVector(path.side(L), R.range(-6, 6)); ml.push({ x: q.x, y: groundH(q.x, q.z), z: q.z, ry: R() * 6, s: R.range(0.8, 1.1) }); }
      root.add(instanced(bv.trunk, stdMat({}), ml)); root.add(instanced(bv.crown, mf.m, ml, { depth: mf.d }));
    }

    // ground cover: ferns and rocks near the fences
    const fernG = crossQuads(1.2, 0.8, 3, -0.06); roundNormals(fernG, 0, 0, 1.2);
    const ff = foliage(fernTex(R() * 1e3 | 0), { wind: 0.08, windH: 1, emissive: 0.2, shadow: false });
    const ferns = [];
    for (let i = 0; i < 9000 && ferns.length < 1600; i++) { const x = R.range(-40, 40), z = R.range(-210, 30), f = field.sample(x, z); if (f.d < 2.2 || f.d > 20) continue; ferns.push({ x, y: groundH(x, z), z, ry: R() * 6, s: R.range(0.5, 1.2), color: new THREE.Color().setHSL(R.range(0.2, 0.28), 0.45, R.range(0.45, 0.65)) }); }
    root.add(instanced(fernG, ff.m, ferns, { shadow: false }));
    // dwarf bamboo (sasa) and young shoots under the tall culms
    {
      const sasaG = crossQuads(1.4, 0.9, 3, -0.05); roundNormals(sasaG, 0, 0, 1.0);
      const sf = foliage(bambooLeafTex(R() * 1e3 | 0), { wind: 0.12, windH: 1, emissive: 0.22, alphaTest: 0.4, shadow: false });
      const sasa = [];
      for (let i = 0; i < 9000 && sasa.length < 1400; i++) { const x = R.range(-45, 45), z = R.range(-212, 32), f = field.sample(x, z); if (f.d < 2.4 || f.d > 26) continue; if (fbm(x * 0.12 + 4, z * 0.12, 2) < 0.45) continue; sasa.push({ x, y: groundH(x, z), z, ry: R() * 6, s: R.range(0.6, 1.3) }); }
      root.add(instanced(sasaG, sf.m, sasa, { shadow: false }));
    }
    const rg = rockGeo(R, { r: 0.5, flat: 0.6 }), rocks = [];
    for (let i = 0; i < 160; i++) { const x = R.range(-40, 40), z = R.range(-210, 30), f = field.sample(x, z); if (f.d < 2.1 || f.d > 25) continue; rocks.push({ x, y: groundH(x, z), z, ry: R() * 6, s: R.range(0.4, 1.2), color: new THREE.Color().setHSL(0.18, 0.2, R.range(0.32, 0.45)) }); }
    root.add(instanced(rg, stdMat({ vertexColors: false, detail: 0.8, detailScale: 3 }), rocks));

    // light & air
    const sh = [];
    for (let i = 0; i < 60; i++) { const s = R.range(0, L), p = path.at(s), sd = path.side(s), off = R.range(-10, 10); sh.push({ x: p.x + sd.x * off + sunDir.x * 16, y: p.y + 17, z: p.z + sd.z * off + sunDir.z * 16, w: R.range(0.5, 1.6), h: R.range(16, 22), spin: R() * 3 }); }
    root.add(shafts(sh, shaftTex(), '#f4ffd0', 0.16, sunDir));
    const motes = particleField({ count: 700, box: [24, 10, 24], kind: 'motes', color: '#f0ffc8', size: 0.03, intensity: 2.2, drift: 0.5, fall: 0.01, seed: R() * 1e4 | 0 });
    const leaves = particleField({ count: 260, box: [28, 18, 28], kind: 'leaf', map: petalTex(['#a8b85a', '#c8c070', '#8aa448', '#d0b466']), atlas: 4, size: 0.09, fall: 0.6, drift: 0.6, spin: 1.2, blending: THREE.NormalBlending, intensity: 1.1, seed: R() * 1e4 | 0 });
    root.add(motes, leaves);

    // camera: walk, stop to look up into the canopy, pass the shrine and the rickshaw, stop at the gate
    const keys = [[0, 0], [88, 54], [98, 59], [132, 61], [142, 67], [196, L * 0.62], [214, L * 0.68], [226, L * 0.71], [286, L - 10.5], [300, L - 10]];
    let rig;
    const hok = path.at(L * 0.42).addScaledVector(path.side(L * 0.42), -4.2);
    const looks = [
      { t0: 95, t1: 136, at: (t) => path.at(rig.s(t)).add(new THREE.Vector3(Math.sin(t * 0.05) * 3, 30, -3 + Math.cos(t * 0.05) * 3)), w: 0.92, ease: 10 },
      { t0: 150, t1: 172, at: [hok.x, hok.y + 1.0, hok.z], w: 0.55, ease: 6 },
      { t0: 182, t1: 214, at: [rickPos.x, rickPos.y, rickPos.z], w: 0.6, ease: 7 },
      { t0: 266, t1: 305, at: [gatePos.x, gatePos.y - 0.4, gatePos.z], w: 0.6, ease: 10 },
    ];
    rig = new Rig(path, keys, looks, { height: 1.6, ahead: 7, pitch: 0.0, wander: 1 });

    return {
      root, fx: [motes, leaves],
      update(t, dt, cam) { rig.apply(cam, t); crowd.update(t); return { speed: rig.speed }; },
      env(t) {
        return {
          sky: { top: '#7eaad6', hor: '#e2ead2', sunDir, sunCol: '#fff2d6', sunGlow: 1.6, halo: 0.8, cloud: 0.2, cloudCol: '#c8d2c8', cloudLit: '#ffffff', cum: 0.9, cumH: 0.22, cumCol: '#b4c2cc', cumLit: '#ffffff', cumSeed: 5.0, haze: 0.5 },
          fog: { color: '#c2cfa6', density: 0.021 },
          hemi: { sky: '#d6e6b8', ground: '#6a5a38', i: 2.0 },
          sun: { dir: sunDir, color: '#fff0d0', i: 3.6, range: 26 },
          exposure: 1.1, bloom: 0.3, thresh: 1.3, rays: 0.45, sat: 1.1, contrast: 1.05, tint: [0.98, 1.02, 0.96], lift: [0.008, 0.014, 0.008], vign: 0.45,
          wind: 0.9 + Math.sin(t * 0.09) * Math.sin(t * 0.23 + 2) * 0.6,
        };
      },
    };
  },
};
