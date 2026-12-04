// 4 · 電車 – a ride in a local train at sunset: towns, rice fields and level crossings, a stop at a small station,
// then the coast with the sea, tetrapods and Mount Fuji against the evening sky, until the lights come on.
import * as THREE from 'three';
import { Path, Builder, boxB, cylB, clamp, smooth, lerp, rng, TAU, roundNormals, planarUV } from '../util.js';
import { stdMat, glowMat } from '../mats.js';
import { Rig } from '../camera.js';
import { houseGeo, instanced, toriiGeo, broadleafGeos, COL, roofInto } from '../props.js';
import { personParts, Crowd } from '../people.js';
import { ridges, foliage } from '../scenery.js';
import { posterTex, ledTex, stationSignTex, windowsTex, clumpTex, glowTex, signTex, moquetteTex, vinylTex, GOTHIC } from '../textures.js';
import { glowSprites } from '../fx.js';

const FLOOR = 1.15; // car floor above rail top
const CHUNK = 100;

export default {
  id: 'train', audio: 'train',
  title: { jp: '各駅停車', de: 'Der Lokalzug', sub: 'Abendfahrt ans Meer', hanko: '夕' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const seedBase = R() * 1e6 | 0;

    // ---------- timeline of the ride ----------
    const STOP = [128, 158];
    const vAt = (t) => {
      if (t < 100) return 16;
      if (t < STOP[0]) return 16 * (0.5 + 0.5 * Math.cos(((t - 100) / (STOP[0] - 100)) * Math.PI));
      if (t < STOP[1]) return 0;
      if (t < 182) return 17 * (0.5 - 0.5 * Math.cos(((t - STOP[1]) / (182 - STOP[1])) * Math.PI));
      return 17;
    };
    const dtab = new Float32Array(3201); for (let i = 1; i <= 3200; i++) dtab[i] = dtab[i - 1] + vAt((i - 0.5) * 0.1) * 0.1;
    const X = (t) => { const f = clamp(t * 10, 0, 3199.999), i = Math.floor(f); return lerp(dtab[i], dtab[i + 1], f - i); };
    const xStop = X(STOP[0] + 1);
    const Z = { townEnd: X(38), riceEnd: X(104), stationEnd: X(178), coastEnd: X(266) };
    const zoneAt = (x) => (x < Z.townEnd ? 'town' : x < Z.riceEnd ? 'rice' : x < Z.stationEnd ? 'station' : x < Z.coastEnd ? 'coast' : 'rice2');
    const crossings = [X(22), X(70), X(92), X(275), X(292)];

    // ---------- the car interior (moves with the train) ----------
    const car = new THREE.Group(); root.add(car);
    const doors = [-7.5, -2.5, 2.5, 7.5], DW = 1.3, HL = 10, HW = 1.45;
    const doorPanels = [];
    {
      const b = new Builder(), wallC = '#d8d2c0', steel = '#c9ccd0', seatC = '#3a7a8a', floorC = '#8a8478';
      const seatB = new Builder(), floorB = new Builder();
      floorB.add(boxB(HL * 2, 0.08, HW * 2), '#ffffff', [0, -0.08, 0]);
      for (const d of doors) for (const k of [-1, 1]) floorB.add(boxB(DW, 0.005, 0.3), '#e8c040', [d, 0.001, k * (HW - 0.25)]);
      b.add(boxB(HL * 2, 0.1, HW * 2 + 0.2), wallC, [0, 2.35, 0]); // ceiling
      b.add(boxB(HL * 2, 0.06, 1.3), '#dedad0', [0, 2.29, 0]);
      // side walls with window openings: lower band, upper band, posts between windows
      for (const k of [-1, 1]) {
        const z = k * HW;
        const edges = [-HL, ...doors.flatMap((d) => [d - DW / 2, d + DW / 2]), HL];
        for (let i = 0; i < edges.length; i += 2) { const a = edges[i], c = edges[i + 1]; b.add(boxB(c - a, 0.88, 0.08), wallC, [(a + c) / 2, 0, z]); b.add(boxB(c - a, 0.5, 0.08), wallC, [(a + c) / 2, 1.88, z]); }
        for (let i = 0; i < edges.length; i += 2) {
          const a = edges[i], c = edges[i + 1], n = Math.max(1, Math.round((c - a) / 1.6));
          for (let j = 0; j <= n; j++) b.add(boxB(0.12, 1.0, 0.1), wallC, [a + ((c - a) * j) / n, 0.88, z]);
        }
        // doors: frames; the panels are separate (they slide)
        for (const d of doors) { b.add(boxB(0.08, 2.3, 0.12), steel, [d - DW / 2, 0, z]); b.add(boxB(0.08, 2.3, 0.12), steel, [d + DW / 2, 0, z]); b.add(boxB(DW, 0.3, 0.12), steel, [d, 2.0, z]); }
        // long bench seats between the doors
        for (let i = 0; i < edges.length; i += 2) {
          const a = edges[i] + 0.12, c = edges[i + 1] - 0.12, m = (a + c) / 2, w = c - a;
          seatB.add(boxB(w, 0.12, 0.52), '#ffffff', [m, 0.36, z - k * 0.3]);
          b.add(boxB(w, 0.36, 0.42), '#4a4a4c', [m, 0, z - k * 0.25]);
          seatB.add(boxB(w, 0.48, 0.1), '#ffffff', [m, 0.5, z - k * 0.1], [k * 0.12, 0, 0]);
          for (let x = a + 0.45; x < c - 0.2; x += 0.45) seatB.add(boxB(0.012, 0.13, 0.5), '#9ab0b4', [x, 0.36, z - k * 0.3]);
          b.add(boxB(0.06, 0.8, 0.6), steel, [a, 0.3, z - k * 0.3]); b.add(boxB(0.06, 0.8, 0.6), steel, [c, 0.3, z - k * 0.3]);
          // luggage rack
          b.add(boxB(w, 0.03, 0.32), steel, [m, 1.95, z - k * 0.22]);
        }
        // grab bars along the ceiling
        b.add(new THREE.CylinderGeometry(0.018, 0.018, HL * 2, 6).rotateZ(Math.PI / 2), steel, [0, 2.02, z - k * 0.62]);
      }
      // end walls with a gangway door window
      for (const k of [-1, 1]) { b.add(boxB(0.1, 2.4, HW * 2), wallC, [k * HL, 0, 0]); b.add(boxB(0.12, 1.0, 0.7), '#2a2e33', [k * HL, 0.95, 0]); }
      // vertical poles at the doors
      for (const d of doors) for (const k of [-1, 1]) b.add(cylB(0.02, 0.02, 2.3, 8), steel, [d + 0.5 * Math.sign(d || 1), 0, k * 0.85]);
      const interior = new THREE.Mesh(b.build(), stdMat({ roughness: 0.6, side: THREE.DoubleSide, detail: 0.12, detailScale: 3 }));
      interior.castShadow = interior.receiveShadow = true; car.add(interior);
      const seats = new THREE.Mesh(planarUV(seatB.build(), 1 / 0.45), stdMat({ map: moquetteTex(seedBase % 1000), roughness: 0.95, detail: 0.15, detailScale: 3 }));
      seats.castShadow = seats.receiveShadow = true; car.add(seats);
      const floor = new THREE.Mesh(planarUV(floorB.build(), 1 / 1.2), stdMat({ map: vinylTex(seedBase % 1000 + 1), roughness: 0.5 })); floor.receiveShadow = true; car.add(floor);
      // ceiling light strips
      const lb = new Builder();
      for (const z of [-0.45, 0.45]) for (let x = -9; x < 9; x += 1.9) lb.add(boxB(1.6, 0.04, 0.12), '#ffffff', [x + 0.95, 2.25, z]);
      const lights = new THREE.Mesh(lb.build(), glowMat('#eef4ff', 1.6)); car.add(lights);
      // door panels (both sides); right side (+z) opens at the station
      const dm = stdMat({ vertexColors: false, color: '#b9bcc0', roughness: 0.35, metalness: 0.6 });
      for (const k of [-1, 1]) for (const d of doors) for (const s of [-1, 1]) {
        const g = new Builder(); g.add(boxB(DW / 2, 0.85, 0.04), '#b9bcc0', [0, 0, 0]); g.add(boxB(DW / 2, 0.3, 0.04), '#b9bcc0', [0, 1.75, 0]); g.add(boxB(0.08, 0.9, 0.04), '#b9bcc0', [-DW / 4 + 0.04, 0.85, 0]); g.add(boxB(0.08, 0.9, 0.04), '#b9bcc0', [DW / 4 - 0.04, 0.85, 0]);
        const m = new THREE.Mesh(g.build(), dm); m.position.set(d + s * DW / 4, 0, k * (HW - 0.02)); m.castShadow = true; car.add(m);
        doorPanels.push({ m, base: d + s * DW / 4, s, k });
      }
      // hanging straps (they sway)
      const strapG = (() => { const sb = new Builder(); sb.add(boxB(0.03, 0.28, 0.012), '#eeeeee', [0, -0.28, 0]); const ring = new THREE.TorusGeometry(0.07, 0.012, 6, 16); sb.add(ring, '#f2f2f2', [0, -0.35, 0]); return sb.build(); })();
      const straps = new THREE.InstancedMesh(strapG, stdMat({ roughness: 0.4 }), 64); let n = 0;
      for (const k of [-1, 1]) for (let x = -9.4; x < 9.5 && n < 64; x += 0.6) { if (doors.some((d) => Math.abs(d - x) < 0.5)) continue; straps.userData[n] = [x, 2.02, k * (HW - 0.62)]; n++; }
      straps.count = n; straps.castShadow = true; car.add(straps);
      car.userData.straps = straps;
      // hanging ads in the middle and above the windows
      const ads = ['温泉の旅', '夏祭り', '新発売', '英会話', '鎌倉の寺', '花火大会', '駅弁フェア', '紅葉狩り', 'お茶', '美術館'];
      for (let x = -8.5; x < 9; x += 2.6) {
        const t = posterTex(seedBase + x * 10 | 0, R.pick(ads), { w: 256, h: 180 });
        const ad = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.42), stdMat({ map: t, vertexColors: false, side: THREE.DoubleSide, roughness: 0.7 }));
        ad.position.set(x, 2.06, 0); ad.rotation.y = Math.PI / 2; ad.rotation.z = 0; car.add(ad); ad.userData.sway = R() * 6;
        car.userData.ads = car.userData.ads || []; car.userData.ads.push(ad);
      }
      for (const k of [-1, 1]) for (let x = -8.8; x < 9; x += 3.2) {
        if (doors.some((d) => Math.abs(d - x) < 1.0)) continue;
        const t = posterTex(seedBase + 77 + x * 13 + k | 0, R.pick(ads), { w: 256, h: 96 });
        const ad = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.32), stdMat({ map: t, vertexColors: false, roughness: 0.7 }));
        ad.position.set(x, 2.13, k * (HW - 0.2)); ad.rotation.y = k > 0 ? Math.PI : 0; ad.rotation.x = k > 0 ? 0.5 : -0.5; car.add(ad);
      }
      // LED displays above the doors
      const led = ledTex('　次は　夕凪　Next: Yūnagi　　　この電車は　各駅停車　海岸線　行きです　　');
      for (const k of [-1, 1]) for (const d of doors) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.12), new THREE.MeshBasicMaterial({ map: led, color: new THREE.Color(2.2, 2.2, 2.2), toneMapped: false })); m.position.set(d, 2.18, k * (HW - 0.09)); m.rotation.y = k > 0 ? Math.PI : 0; car.add(m); }
      led.repeat.set(0.35, 1); car.userData.led = led;
      // glass with a faint tint
      const glass = new THREE.MeshBasicMaterial({ color: '#8fa8b0', transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide });
      for (const k of [-1, 1]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(HL * 2, 1.0), glass); g.position.set(0, 1.38, k * HW); g.userData.noRefl = true; car.add(g); }
      // interior lights
      car.userData.pls = []; for (const x of [-6, 0, 6]) { const l = new THREE.PointLight('#eef3ff', 9, 11, 1.3); l.position.set(x, 2.1, 0); car.add(l); car.userData.pls.push(l); }
      // other passengers
      // evening commuters: on the phone, dozing, reading, looking out of the window
      const kinds = [
        { outfit: 'suit', arms: ['lap', 'phone'], split: 'right', beh: 'phone' }, { outfit: 'office', arms: ['lap', 'phone'], split: 'right', beh: 'phone' },
        { outfit: 'sailor', arms: ['lap', 'phone'], split: 'right', beh: 'phone' }, { outfit: 'suit', beh: 'sleep' }, { outfit: 'elder', arms: ['book', 'book'], beh: 'read' },
        { outfit: 'casual', beh: 'look' }, { outfit: 'coat', beh: 'sleep' }, { outfit: 'gakuran', arms: ['lap', 'phone'], split: 'right', beh: 'phone' }, { outfit: 'trench', beh: 'look' },
      ];
      const order = R.shuffle ? R.shuffle(kinds.map((_, i) => i)) : kinds.map((_, i) => i).sort(() => R() - 0.5);
      const vars = order.map((i) => personParts(rng(R() * 1e6 | 0), { ...kinds[i], pose: 'sit' }));
      const crowd = new Crowd(vars, stdMat({ roughness: 0.8 }));
      const pseats = [];
      for (const k of [-1, 1]) for (const x of [-8.9, -7.9, -6.4, -5.4, -4.2, 4.5, 5.6, 6.6, 8.0, 9.0]) { if (k < 0 && x < -3 && x > -7) continue; pseats.push([k, x]); }
      pseats.sort(() => R() - 0.5);
      for (let i = 0; i < 7; i++) { const [k, x] = pseats[i]; crowd.add(i % vars.length, { x: x + R.range(-0.1, 0.1), y: 0.0, z: k * 1.18, ry: k > 0 ? Math.PI : 0 }, kinds[order[i % vars.length]].beh); }
      car.add(crowd.finish()); car.userData.crowd = crowd;
    }

    const stationCrowds = [];
    // ---------- exterior: streamed chunks ----------
    const world = new THREE.Group(); root.add(world);
    const M = {
      ground: stdMat({ detail: 0.5, detailScale: 0.3 }), house: stdMat({ detail: 0.35, detailScale: 1.5, side: THREE.DoubleSide, windows: { cell: [2.2, 2.9], y0: 0.45, lit: 0.12, str: 1.6, warm: 0.95 } }), bark: stdMat({ detail: 0.4, detailScale: 3 }),
      track: stdMat({ roughness: 0.9, detail: 0.5, detailScale: 2 }), steel: stdMat({ roughness: 0.4, metalness: 0.5 }),
      wire: stdMat({ vertexColors: false, color: '#111', roughness: 0.8 }), win: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc477'), toneMapped: false }),
      paddy: stdMat({ roughness: 0.55, detail: 0.6, detailScale: 0.8 }), sand: stdMat({ detail: 0.5, detailScale: 1.2 }), lamp: glowMat('#ff2a1a', 6),
    };
    const hv = [0, 1, 2, 3, 4, 5].map((k) => houseGeo(R, { w: R.range(6, 9), d: R.range(6, 10), h: 2.9, floors: R.int(1, 2), roof: R.pick(['#3a3f45', '#4a4d52', '#5a3a30', '#2f4a5a']), wall: R.pick(['#e8e2d4', '#d8d2c0', '#c8b8a0', '#b8c0c4', '#e0d8c8']) }));
    const treeTex = clumpTex(seedBase + 5, ['#2f4a24', '#3d5a2a', '#4a6a30', '#2a4020']);
    const tf = foliage(treeTex, { wind: 0.2, windH: 8, emissive: 0.1, shadow: false });
    const tv = broadleafGeos(R, { h: 8, spread: 3.5 }); roundNormals(tv.crown, 0, 0, 0.7);
    const torii = toriiGeo({ h: 3.2, span: 2.4, r: 0.15 });
    const tetra = (() => { const b = new Builder(); const dirs = [[0, 1, 0], [0.94, -0.33, 0], [-0.47, -0.33, 0.82], [-0.47, -0.33, -0.82]]; for (const d of dirs) { const g = new THREE.CylinderGeometry(0.25, 0.5, 1.6, 7); g.translate(0, 0.8, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d))); b.add(g, '#9c9a92'); } return b.build(); })();
    const chunks = new Map();
    const winGeo = new THREE.PlaneGeometry(1.1, 0.8);

    function wireSpan(b, a, c, sag, color = '#151515', r = 0.015) {
      const N = 8; let prev = a;
      for (let i = 1; i <= N; i++) {
        const u = i / N, p = new THREE.Vector3().lerpVectors(a, c, u); p.y -= sag * 4 * u * (1 - u);
        const len = prev.distanceTo(p), g = new THREE.CylinderGeometry(r, r, len, 3); g.translate(0, len / 2, 0);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().sub(prev).normalize())); g.translate(prev.x, prev.y, prev.z);
        b.add(g, color); prev = p;
      }
    }

    function buildChunk(ci) {
      const x0 = ci * CHUNK, x1 = x0 + CHUNK, cr = rng(seedBase + ci * 131), zone = zoneAt(x0 + CHUNK / 2);
      const g = new THREE.Group(); g.userData.ci = ci;
      const tb = new Builder(), wb = new Builder(), gb = new Builder();
      // track: ballast, sleepers, rails
      tb.add(boxB(CHUNK, 0.3, 3.4), '#7a7570', [x0 + CHUNK / 2, -0.32, 0]);
      for (let x = x0; x < x1; x += 0.62) tb.add(boxB(0.2, 0.12, 2.3), '#5a5550', [x, -0.12, 0]);
      for (const z of [-0.53, 0.53]) tb.add(boxB(CHUNK, 0.13, 0.07), '#8a8580', [x0 + CHUNK / 2, -0.12, z]);
      // catenary masts and the contact wire
      for (let x = Math.ceil(x0 / 50) * 50; x < x1; x += 50) { tb.add(boxB(0.25, 6.2, 0.25), '#6a6e72', [x, -0.3, -2.4]); tb.add(boxB(0.12, 0.12, 2.8), '#6a6e72', [x, 5.4, -1.1]); }
      tb.add(boxB(CHUNK, 0.03, 0.03), '#222', [x0 + CHUNK / 2, 5.15, 0]); tb.add(boxB(CHUNK, 0.025, 0.025), '#222', [x0 + CHUNK / 2, 5.75, 0]);
      // utility poles with sagging wires on the left side (and on the right outside the coast)
      const poleSides = zone === 'coast' ? [-7] : [-7, 9];
      for (const pz of poleSides) {
        for (let x = Math.ceil(x0 / 33) * 33; x < x1; x += 33) {
          tb.add(cylB(0.14, 0.18, 9, 7), '#7a7672', [x, -0.3, pz]); tb.add(boxB(0.12, 0.12, 1.8), '#5a5652', [x, 8.2, pz]);
          for (const [dz, dy] of [[-0.8, 8.3], [0, 8.3], [0.8, 8.3], [0, 7.0]]) wireSpan(wb, new THREE.Vector3(x, dy, pz + dz), new THREE.Vector3(x + 33, dy, pz + dz), 0.8 + cr() * 0.4);
        }
      }
      // ground strips beside the track (left is global; right ends at the beach on the coast)
      const right = zone === 'coast' ? 12 : 1400;
      gb.add(boxB(CHUNK, 0.2, right - 1.7), zone === 'rice' || zone === 'rice2' ? '#6a7a3a' : '#5e6a48', [x0 + CHUNK / 2, -0.35, 1.7 + (right - 1.7) / 2]);
      const houses = hv.map(() => []), wins = [], trees = [];
      const addHouse = (x, z, face) => { const k = cr.int(0, hv.length - 1); houses[k].push({ x, y: -0.25, z, ry: (face > 0 ? 0 : Math.PI) + (cr.chance(0.3) ? Math.PI / 2 : 0), s: cr.range(0.85, 1.15) }); if (cr.chance(0.75)) wins.push({ x: x + cr.range(-1.5, 1.5), y: cr.range(0.9, 1.4) + (cr.chance(0.4) ? 2.9 : 0), z: z - face * 3.6, ry: face > 0 ? Math.PI : 0, s: 1 }); };
      if (zone === 'town' || zone === 'station' || zone === 'rice2') {
        for (let x = x0 + 4; x < x1; x += cr.range(9, 13)) {
          if (crossings.some((c) => Math.abs(c - x) < 8)) continue;
          for (const side of [-1, 1]) { let z = side * cr.range(zone === 'station' && side > 0 ? 22 : 17, zone === 'station' && side > 0 ? 25 : 21); for (let r = 0; r < (zone === 'rice2' && side > 0 ? 1 : 4); r++) { if (cr.chance(0.8)) addHouse(x + cr.range(-1, 1), z, -side); z += side * cr.range(11, 15); } }
        }
      }
      if (zone === 'rice' || zone === 'rice2') {
        // paddies in a grid, alternating shades, separated by dikes
        for (let x = x0; x < x1; x += 20) for (let z = 12; z < 260; z += 14) {
          if (zone === 'rice2' && z < 40) continue;
          const c = new THREE.Color().setHSL(cr.range(0.17, 0.22), cr.range(0.45, 0.6), cr.range(0.32, 0.42));
          gb.add(boxB(19.2, 0.06, 13.2), c, [x + 10, -0.14, z + 7]);
          gb.add(boxB(19.2, 0.06, 13.2), c, [x + 10, -0.36, -z - 7]);
        }
        for (let i = 0; i < 3; i++) if (cr.chance(0.6)) { const x = cr.range(x0, x1), z = cr.range(40, 200) * (cr.chance(0.7) ? 1 : -1); addHouse(x, z, -Math.sign(z)); for (let j = 0; j < 3; j++) trees.push({ x: x + cr.range(-8, 8), y: -0.3, z: z + cr.range(-8, 8), ry: cr() * 6, s: cr.range(0.8, 1.3) }); }
        // a sacred grove with a torii among the fields
        if (cr.chance(0.35)) {
          const x = cr.range(x0 + 20, x1 - 20), z = cr.range(40, 90);
          for (let j = 0; j < 9; j++) trees.push({ x: x + cr.range(-9, 9), y: -0.3, z: z + cr.range(-6, 9), ry: cr() * 6, s: cr.range(1.1, 1.7) });
          const t = new THREE.Mesh(torii, stdMat({})); t.position.set(x, -0.3, z - 9); t.rotation.y = Math.PI / 2; g.add(t);
        }
      }
      if (zone === 'town') for (let i = 0; i < 6; i++) trees.push({ x: cr.range(x0, x1), y: -0.3, z: cr.range(14, 70) * (cr.chance(0.5) ? 1 : -1), ry: cr() * 6, s: cr.range(0.7, 1.1) });
      if (zone === 'coast') {
        // road, sea wall, sloping beach, tetrapods
        gb.add(boxB(CHUNK, 0.1, 5), '#4a4a4c', [x0 + CHUNK / 2, -0.3, 7]);
        for (let x = x0; x < x1; x += 4) gb.add(boxB(2, 0.11, 0.12), '#d8d4c8', [x + 1, -0.3, 7]);
        gb.add(boxB(CHUNK, 1.3, 0.5), '#a8a49a', [x0 + CHUNK / 2, -0.9, 12]);
        const beach = new THREE.PlaneGeometry(CHUNK, 26, 4, 4); beach.rotateX(-Math.PI / 2); beach.rotateX(0.05); beach.translate(x0 + CHUNK / 2, -1.25, 25);
        gb.add(beach, '#c8b08a');
        const tl = [];
        for (let x = x0; x < x1; x += 1.4) if ((Math.sin(x * 0.03) > -0.2)) for (let r = 0; r < 3; r++) tl.push({ x: x + cr.range(-0.5, 0.5), y: -1.4 + r * 0.5, z: 30 + r * 1.2 + cr.range(-0.5, 0.5), ry: cr() * 6, rx: cr() * 2, s: cr.range(0.9, 1.1) });
        g.add(instanced(tetra, stdMat({ detail: 0.6, detailScale: 3 }), tl, { shadow: false }));
        // houses on the inland side
        for (let x = x0 + 4; x < x1; x += cr.range(10, 14)) { let z = -cr.range(16, 20); for (let r = 0; r < 3; r++) { if (cr.chance(0.75)) addHouse(x, z, 1); z -= cr.range(11, 15); } }
      }
      // level crossing
      for (const cx of crossings) if (cx >= x0 && cx < x1) {
        gb.add(boxB(5, 0.08, 120), '#3e3e40', [cx, -0.2, 0]);
        for (const side of [-1, 1]) {
          tb.add(cylB(0.08, 0.08, 3.2, 8), '#eeeeee', [cx + side * 3.2, -0.3, side * 2.8]);
          for (let i = 0; i < 6; i++) tb.add(boxB(0.12, 0.08, 0.6), i % 2 ? '#111' : '#f2c400', [cx + side * 3.2, 0.8, side * 2.8 + side * (0.3 + i * 0.6)]);
          tb.add(boxB(0.6, 0.6, 0.06), '#f2c400', [cx + side * 3.2, 2.9, side * 2.8], [0, 0, Math.PI / 4]);
          const lamps = new THREE.Group();
          for (const lz of [-0.3, 0.3]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), M.lamp.clone()); l.position.set(cx + side * 3.25, 2.3, side * 2.8 + lz); lamps.add(l); }
          lamps.userData.blink = true; g.add(lamps);
        }
      }
      // station platform
      if (Math.abs(xStop - (x0 + CHUNK / 2)) < 160) {
        const p0 = Math.max(x0, xStop - 75), p1 = Math.min(x1, xStop + 75);
        if (p1 > p0) {
          const pm = (p0 + p1) / 2, pw = p1 - p0;
          tb.add(boxB(pw, FLOOR + 0.05, 4.5), '#a8a6a0', [pm, -0.3, 4.15]);
          tb.add(boxB(pw, 0.03, 0.3), '#f2c400', [pm, FLOOR - 0.25 + 0.01, 2.6]);
          for (let x = Math.ceil(p0 / 8) * 8; x < p1; x += 8) { tb.add(boxB(0.18, 3.0, 0.18), '#6a6e72', [x, FLOOR - 0.25, 5.2]); }
          tb.add(boxB(pw, 0.12, 3.6), '#5a5e62', [pm, FLOOR + 2.75, 4.4], [0.06, 0, 0]);
          for (let x = Math.ceil(p0 / 8) * 8 + 4; x < p1; x += 8) { const lm = new THREE.Mesh(boxB(1.2, 0.05, 0.12), glowMat('#f4f8ff', 3)); lm.position.set(x, FLOOR + 2.6, 4.0); g.add(lm); }
          if (xStop + 2 >= p0 && xStop + 2 < p1) {
            const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), stdMat({ map: stationSignTex('夕凪', 'ゆうなぎ', 'YŪNAGI', 'はなぞの', 'うみべ'), vertexColors: false, roughness: 0.6, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.25 }));
            sign.material.emissiveMap = sign.material.map; sign.position.set(xStop + 2.6, FLOOR + 1.55, 4.6); sign.rotation.y = Math.PI; g.add(sign);
            tb.add(boxB(0.1, 1.6, 0.1), '#555', [xStop + 1.5, FLOOR - 0.25, 4.62]); tb.add(boxB(0.1, 1.6, 0.1), '#555', [xStop + 3.7, FLOOR - 0.25, 4.62]);
            // bench, vending machine, waiting people
            tb.add(boxB(1.8, 0.45, 0.45), '#3a6aa0', [xStop - 4, FLOOR - 0.25, 5.4]);
            const vm = new THREE.Mesh(boxB(1.0, 1.8, 0.75), stdMat({ vertexColors: false, color: '#d8302a', roughness: 0.4 })); vm.position.set(xStop + 8, FLOOR - 0.25, 5.6); g.add(vm);
            const vf = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.0), new THREE.MeshBasicMaterial({ map: signTex('つめた〜い', { w: 128, h: 160, bg: '#e8f4ff', fg: '#1a4aa0', vertical: false }), color: new THREE.Color(2, 2, 2), toneMapped: false })); vf.position.set(xStop + 8, FLOOR + 0.75, 5.22); vf.rotation.y = Math.PI; g.add(vf);
            // the station house behind the platform: wooden walls, tiled roof, lit windows and its name board
            {
              const bx = xStop - 3, bz = 12.5;
              tb.add(boxB(16, 3.4, 6), '#e6dcc4', [bx, -0.3, bz], [0, 0, 0], [1, 1, 1], { jitter: 0.03 });
              tb.add(boxB(16.1, 1.1, 6.1), '#6a4a32', [bx, -0.3, bz]);
              for (let x = -8; x <= 8; x += 2) tb.add(boxB(0.16, 3.4, 0.16), '#4a3424', [bx + x, -0.3, bz - 3.02]);
              roofInto(tb, { x: bx, y: 3.1, z: bz, w: 16, d: 6, pitch: 0.48, over: 1.1, thick: 0.18, color: '#3e4a56', hip: true });
              for (let x = -6; x <= 6; x += 3) if (Math.abs(x) > 1) wins.push({ x: bx + x, y: 1.3, z: bz - 3.04, ry: Math.PI, s: 1 });
              tb.add(boxB(2.2, 2.4, 0.08), '#2a2018', [bx, -0.3, bz - 3.03]); // entrance
              const nb = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.8), new THREE.MeshBasicMaterial({ map: signTex('夕凪駅', { w: 512, h: 96, bg: '#f4efe2', fg: '#1a1a1a', vertical: false, border: '#3a2a1a' }), color: new THREE.Color(1.3, 1.25, 1.15), toneMapped: false }));
              nb.position.set(bx, 2.75, bz - 3.12); nb.rotation.y = Math.PI; g.add(nb);
              // low fence along the back of the platform, flower boxes, trees behind
              for (let x = p0 + 1; x < p1 - 1; x += 2) tb.add(boxB(0.08, 1.0, 0.08), '#e8e8e4', [x, FLOOR - 0.25, 6.3]);
              for (const y of [0.45, 0.9]) tb.add(boxB(p1 - p0 - 2, 0.06, 0.05), '#e8e8e4', [pm, FLOOR - 0.25 + y, 6.3]);
              for (let x = xStop - 30; x < xStop + 30; x += 7.5) { tb.add(boxB(1.6, 0.4, 0.45), '#8a6a4a', [x, FLOOR - 0.25, 5.95]); for (let f = 0; f < 7; f++) tb.add(new THREE.IcosahedronGeometry(0.11, 0), cr.pick(['#e83a3a', '#f4d040', '#f080b0', '#ffffff', '#3a7a2a']), [x - 0.65 + f * 0.22, FLOOR + 0.22, 5.95 + cr.range(-0.1, 0.1)]); }
              for (let j = 0; j < 10; j++) trees.push({ x: bx + cr.range(-22, 22), y: -0.3, z: cr.range(17, 24), ry: cr() * 6, s: cr.range(0.9, 1.4) });
            }
            // people waiting on the platform: students, an office worker, an old lady with her bag
            const pk = [{ outfit: 'sailor', beh: 'talk' }, { outfit: 'sailor', beh: 'talk', arms: ['down', 'phone'], split: 'right' }, { outfit: 'suit', beh: 'wait', arms: ['bag', 'pocket'] }, { outfit: 'elder', beh: 'wait' }, { outfit: 'gakuran', beh: 'phone', arms: ['pocket', 'phone'], split: 'right' }];
            const sc = new Crowd(pk.map((o) => personParts(rng(cr() * 1e6 | 0), o)), stdMat({ roughness: 0.8 }));
            const x0 = xStop + cr.range(-10, -4);
            sc.add(0, { x: x0, y: FLOOR - 0.25, z: 4.7, ry: Math.PI - 0.9 }, 'talk', { side: -1 }).add(1, { x: x0 + 0.75, y: FLOOR - 0.25, z: 4.5, ry: Math.PI + 1.0 }, 'talk', { side: 1 });
            sc.add(2, { x: xStop + cr.range(2, 6), y: FLOOR - 0.25, z: 4.4, ry: Math.PI + cr.range(-0.3, 0.3) }, 'wait');
            sc.add(3, { x: xStop - 4.3, y: FLOOR - 0.25 + 0.0, z: 5.5, ry: Math.PI }, 'wait');
            sc.add(4, { x: xStop + cr.range(9, 13), y: FLOOR - 0.25, z: 4.9, ry: Math.PI + cr.range(-0.4, 0.4) }, 'phone');
            g.add(sc.finish()); stationCrowds.push(sc);
          }
        }
      }
      if (!tb.empty) { const m = new THREE.Mesh(tb.build(), M.track); m.receiveShadow = true; m.castShadow = true; g.add(m); }
      if (!wb.empty) g.add(new THREE.Mesh(wb.build(), M.wire));
      if (!gb.empty) { const m = new THREE.Mesh(gb.build(), M.paddy); m.receiveShadow = true; g.add(m); }
      houses.forEach((l, i) => { if (l.length) g.add(instanced(hv[i], M.house, l, { shadow: false, receive: true })); });
      if (wins.length) g.add(instanced(winGeo, M.win, wins, { shadow: false, receive: false }));
      if (trees.length) { g.add(instanced(tv.trunk, M.bark, trees, { shadow: false })); g.add(instanced(tv.crown, tf.m, trees, { shadow: false })); }
      g.traverse((o) => { if (o.isMesh) o.frustumCulled = true; });
      return g;
    }
    function stream(x) {
      const a = Math.floor((x - 150) / CHUNK), b = Math.floor((x + 650) / CHUNK);
      for (const [ci, g] of chunks) if (ci < a - 1) { world.remove(g); g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && o.geometry !== winGeo && !hv.includes(o.geometry) && o.geometry !== tetra && o.geometry !== torii && o.geometry !== tv.trunk && o.geometry !== tv.crown) o.geometry.dispose(); }); chunks.delete(ci); }
      let built = 0;
      for (let ci = a; ci <= b; ci++) if (!chunks.has(ci)) { const g = buildChunk(ci); world.add(g); chunks.set(ci, g); built++; }
    }

    // the global left ground, the sea, distant hills and Fuji (follow the train along x)
    const far = new THREE.Group(); root.add(far);
    const leftG = new THREE.Mesh(new THREE.PlaneGeometry(4000, 3000).rotateX(-Math.PI / 2), stdMat({ vertexColors: false, color: '#56603e', detail: 0.5, detailScale: 0.2 }));
    leftG.position.set(0, -0.4, -1501.7); leftG.receiveShadow = true; far.add(leftG);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 3000).rotateX(-Math.PI / 2), stdMat({ vertexColors: false, color: '#1a3448', roughness: 0.12, metalness: 0.2, refl: 0.85, reflRough: 0.03, reflBase: 0.55 }));
    sea.position.set(0, -1.35, 1520); sea.userData.mirror = true; far.add(sea);
    far.add(ridges({ cx: 0, cz: 0, dir: Math.PI - 0.22, spread: 1.4, base: -40, seed: 3, layers: [
      { dist: 2300, h: 50, freq: 3, top: '#5a5470', bot: '#8a7a88', peak: { u: 0.5, w: 0.2, h: 330 }, snow: 0.25, snowCol: '#f0d6d6' },
    ] }));
    const leftHills = ridges({ cx: 0, cz: 0, dir: 0, spread: 2.6, base: -40, seed: 7, layers: [
      { dist: 900, h: 90, freq: 6, top: '#3a4050', bot: '#6a6a78' }, { dist: 1600, h: 160, freq: 4, top: '#4a4a62', bot: '#7a7486' },
    ] });
    far.add(leftHills);
    const island = (() => { const b = new Builder(); const hill = new THREE.SphereGeometry(40, 16, 8, 0, TAU, 0, Math.PI / 2); hill.scale(1.4, 0.7, 1); b.add(hill, '#2e3a2c'); b.add(cylB(1.5, 2, 20, 10), '#e8e8e4', [10, 24, 0]); b.add(cylB(2.2, 2.2, 3, 10), '#ffefc8', [10, 44, 0]); return b.build(); })();
    const isl = new THREE.Mesh(island, stdMat({ detail: 0.4, detailScale: 0.3 })); world.add(isl); isl.position.set(Z.stationEnd + 900, -1.3, 520);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(2.4, 10, 8), glowMat('#ffe2a0', 0)); beacon.position.set(Z.stationEnd + 910, 45.5, 520); world.add(beacon);

    // ---------- camera ----------
    const lp = [[-5, 0, -0.95], [-4.3, 0, -0.55], [-1.5, 0, 0.25], [2.2, 0, 0.88], [3.0, 0, 0.55], [4.6, 0, -0.35], [5.3, 0, -0.95]];
    const path = new Path(lp, false, 0.5);
    const sDoor = path.nearest(2.2, 0.88, 0.05).s, sEnd = path.length;
    const keys = [[0, 0], [54, 0.01], [80, sDoor], [176, sDoor + 0.02], [204, sEnd - 0.05], [212, sEnd], [300, sEnd]];
    const looks = [
      { t0: 0, t1: 60, at: (t) => new THREE.Vector3(-3.2 + Math.sin(t * 0.04) * 1.2, 1.3, 7), w: 0.96, ease: 3 },
      { t0: 76, t1: 180, at: (t) => new THREE.Vector3(3.8 - smooth(126, 136, t) * 1.5 + smooth(150, 160, t) * 1.5, 1.25, 8), w: 0.95, ease: 6 },
      { t0: 204, t1: 305, at: (t) => new THREE.Vector3(7 + Math.sin(t * 0.03) * 1.5, 1.4, 8), w: 0.96, ease: 7 },
    ];
    const seated = (t) => 1 - smooth(52, 58, t) + smooth(204, 212, t);
    const rig = new Rig(path, keys, looks, { ahead: 1.2, pitch: 0, wander: 0.6, bob: 0.6, roll: 0, heightFn: (t) => lerp(1.6, 1.12, seated(t)) });
    rig.fov = () => 55;

    const sfxAt = [[STOP[0] - 14, 'announce'], [STOP[0] + 2, 'doors'], [STOP[0] + 3, 'chime'], [STOP[1] - 9, 'melody'], [STOP[1] - 3.5, 'chime'], [STOP[1] - 2.5, 'doors']];
    let lastT = -1;
    const sunDir = new THREE.Vector3();
    const C = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);
    const doorOpen = (t) => smooth(STOP[0] + 2, STOP[0] + 4, t) * (1 - smooth(STOP[1] - 2.5, STOP[1] - 0.5, t));
    stream(0);

    return {
      root, shadows: true,
      update(t, dt, cam) {
        car.userData.crowd.update(t);
        for (const c of stationCrowds) if (c.group.parent && c.group.parent.parent) c.update(t);
        const x = X(t), v = vAt(t), acc = (vAt(t + 0.5) - vAt(t - 0.5));
        car.position.set(x, FLOOR, 0);
        // gentle rocking
        car.rotation.x = Math.sin(t * 1.7) * 0.003 * (v / 17) + Math.sin(t * 0.63) * 0.002 * (v / 17);
        stream(x);
        far.position.x = x;
        rig.apply(cam, t);
        cam.position.applyEuler(new THREE.Euler(car.rotation.x, 0, 0));
        cam.position.add(car.position);
        // doors
        const o = doorOpen(t);
        for (const d of doorPanels) d.m.position.x = d.base + (d.k > 0 ? d.s * o * DW * 0.5 : 0);
        // straps and hanging ads swing with acceleration and the track
        const st = car.userData.straps, ob = new THREE.Object3D();
        for (let i = 0; i < st.count; i++) { const p = st.userData[i]; ob.position.set(p[0], p[1], p[2]); ob.rotation.set(Math.sin(t * 1.9 + i * 0.7) * 0.05 * (v / 17), 0, -acc * 0.12 + Math.sin(t * 1.3 + i) * 0.02 * (v / 17)); ob.updateMatrix(); st.setMatrixAt(i, ob.matrix); }
        st.instanceMatrix.needsUpdate = true;
        for (const ad of car.userData.ads) ad.rotation.z = -acc * 0.08 + Math.sin(t * 1.5 + ad.userData.sway) * 0.02 * (v / 17);
        car.userData.led.offset.x = (t * 0.06) % 1;
        // crossing lamps blink
        const blink = Math.floor(t * 2.4) % 2;
        for (const g of chunks.values()) g.children.forEach((c) => { if (c.userData.blink) c.children.forEach((l, i) => { l.material.color.setRGB(i === blink ? 8 : 0.15, i === blink ? 1.2 : 0.02, i === blink ? 0.6 : 0.02); }); });
        // station sounds
        for (const [ts, w] of sfxAt) if (lastT < ts && t >= ts) ctx.sfx(w);
        lastT = t;
        let cross = null; for (const c of crossings) if (Math.abs(x - c) < 140) cross = x - c;
        return { speed: rig.speed * 0.3, trainSpeed: v, trainAcc: acc, crossing: cross };
      },
      env(t) {
        const k = smooth(0, 300, t), night = smooth(220, 300, t);
        const el = lerp(0.12, -0.035, k), az = 0.24;
        sunDir.set(Math.sin(az), el, Math.cos(az)).normalize();
        M.win.color.setRGB(1, 0.62, 0.3).multiplyScalar(lerp(0.15, 3.2, smooth(170, 260, t)));
        { const sh = M.house.userData.shader; if (sh) { sh.uniforms.uWinLit.value = lerp(0.08, 0.6, smooth(150, 260, t)); sh.uniforms.uWinStr.value = lerp(0.4, 2.2, smooth(150, 270, t)); } }
        for (const l of car.userData.pls) l.intensity = lerp(3.5, 9, smooth(150, 260, t));
        beacon.material.color.setRGB(4, 3.2, 2).multiplyScalar(smooth(220, 270, t) * (Math.sin(t * 3) > 0.6 ? 1 : 0.05));
        return {
          sky: { top: C('#4a6aa4', '#22306a', night).getStyle(), hor: C('#ffa868', '#e07a5a', night).getStyle(), bot: C('#7a6a70', '#2a2a40', night).getStyle(), sunDir, sunCol: C('#ffb070', '#ff6030', k).getStyle(), sunGlow: lerp(3.2, 1.0, night), halo: 1.4, sunSize: 0.9993,
            cum: 1, cumH: 0.14, cumCol: C('#9a7a96', '#3e2e56', night).getStyle(), cumLit: C('#ffd2a6', '#f0907a', night).getStyle(), cumSeed: 3.3, cloud: 0.45, cloudCol: C('#7a5a78', '#2a2440', night).getStyle(), cloudLit: C('#ffc898', '#e06a5a', night).getStyle(), haze: 0.7, stars: night * 0.4, skyMul: lerp(2.4, 1.8, night) },
          fog: { color: C('#f0b088', '#7a5a70', night).getStyle(), density: 0.0016 },
          hemi: { sky: C('#d0c0d8', '#5a5a90', night).getStyle(), ground: '#7a6050', i: lerp(1.7, 1.1, night) },
          sun: { dir: sunDir, color: C('#ffb27a', '#ff6a3a', k).getStyle(), i: lerp(3.4, 0, smooth(230, 285, t)), range: 16 },
          exposure: lerp(1.1, 1.35, night), bloom: 0.38, thresh: 1.2, rays: 0.4 * (1 - night), sat: 1.12, contrast: 1.04, tint: [1.03, 0.99, 0.97], lift: [0.012, 0.008, 0.016], vign: 0.42,
          refl: zoneAt(X(t) + 100) === 'coast' || zoneAt(X(t) - 50) === 'coast' ? { y: -1.35 } : null,
        };
      },
    };
  },
};
