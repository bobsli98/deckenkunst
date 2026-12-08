// 雨音寺 – a June morning in the rainy season at a hillside temple: along a lane between hydrangea hedges, through
// the gate, past the flower-filled water basin, the jizō with their pinwheels and the koi pond, then up the
// hydrangea slope to a small pavilion with a view over the town in the rain. Everything is wet, puddles mirror the flowers.
import * as THREE from 'three';
import { Path, PathField, heightMesh, Builder, boxB, cylB, clamp, smooth, fbm, lerp, roundNormals, rng, TAU, mergeGeometries } from '../util.js';
import { stdMat, glowMat } from '../mats.js';
import { Rig } from '../camera.js';
import { stoneLanternGeo, cedarGeos, broadleafGeos, instanced, crossQuads, roofInto, houseGeo, umbrellaGeo, COL } from '../props.js';
import { ridges, foliage, mistSheets, rockGeo, cloudTex } from '../scenery.js';
import { clumpTex, mapleClumpTex, fernTex, shojiTex, smokeTex, canvas, toTex, htext, MINCHO } from '../textures.js';
import { particleField } from '../fx.js';
import { personParts, personGeo, outfit, Crowd } from '../people.js';
import { mapleGeos } from './garden.js';

const VALLEY = -8;   // the town below the temple hill
const RISE = 0.16;   // height of one stone step

// ---------- textures ----------
// hydrangea florets: many small four-petalled flowers, near white, tinted per head by the instance colour (tiles)
function floretTex(seed) {
  const R = rng(seed), [c, x] = canvas(256, 256);
  x.fillStyle = '#6c6e7c'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 340; i++) {
    const px = R() * 256, py = R() * 256, s = R.range(9, 14), a = R() * TAU, b = R.range(0.76, 1.0), tn = R.range(-0.05, 0.05);
    const col = `rgb(${Math.min(255, 248 * b * (1 + tn)) | 0},${(244 * b) | 0},${Math.min(255, 250 * b * (1 - tn)) | 0})`;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
      const cx = px + ox, cy = py + oy; if (cx < -20 || cx > 276 || cy < -20 || cy > 276) continue;
      x.save(); x.translate(cx, cy); x.rotate(a);
      for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.ellipse(s * 0.5, 0, s * 0.52, s * 0.42, 0, 0, TAU); x.fillStyle = col; x.fill(); x.strokeStyle = 'rgba(40,40,60,0.32)'; x.lineWidth = 1; x.stroke(); }
      x.fillStyle = 'rgba(110,110,140,0.9)'; x.beginPath(); x.arc(0, 0, s * 0.14, 0, TAU); x.fill();
      x.restore();
    }
  }
  return toTex(c, { repeat: true });
}
// big serrated hydrangea leaves with a pale midrib and veins (alpha cut-out)
function hydLeafTex(seed) {
  const R = rng(seed), [c, x] = canvas(256, 256);
  const pal = ['#3f6e30', '#4a7a36', '#3a6a2c', '#55863c', '#335f28', '#5a8e40'];
  for (let i = 0; i < 54; i++) {
    const a = R() * TAU, rr = Math.sqrt(R()) * 98, px = 128 + Math.cos(a) * rr, py = 128 + Math.sin(a) * rr;
    const len = R.range(38, 58), wid = len * R.range(0.52, 0.64), ang = R() * TAU;
    const cc = new THREE.Color(R.pick(pal)).multiplyScalar(R.range(0.85, 1.2));
    const css = (k) => `rgb(${Math.min(255, cc.r * 255 * k) | 0},${Math.min(255, cc.g * 255 * k) | 0},${Math.min(255, cc.b * 255 * k) | 0})`;
    x.save(); x.translate(px, py); x.rotate(ang);
    const side = [];
    for (let k = 1; k <= 18; k++) { const t = k / 18; side.push([(wid / 2) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.12)), 0.7) * (k % 2 ? 1 : 0.88), t * len]); }
    x.beginPath(); x.moveTo(0, 0); for (const [w, y] of side) x.lineTo(w, y); for (let k = side.length - 1; k >= 0; k--) x.lineTo(-side[k][0], side[k][1]); x.closePath();
    const gr = x.createLinearGradient(-wid / 2, 0, wid / 2, 0); gr.addColorStop(0, css(0.78)); gr.addColorStop(0.5, css(1.12)); gr.addColorStop(1, css(0.84));
    x.fillStyle = gr; x.fill();
    x.strokeStyle = css(1.5); x.lineWidth = 1.4; x.beginPath(); x.moveTo(0, 2); x.lineTo(0, len * 0.88); x.stroke();
    x.lineWidth = 0.8; for (let k = 1; k < 6; k++) { const y = (len * k) / 7; for (const sd of [-1, 1]) { x.beginPath(); x.moveTo(0, y); x.lineTo(sd * wid * 0.34, y + len * 0.12); x.stroke(); } }
    x.restore();
  }
  return toTex(c);
}
// ---------- geometry ----------
// a flower head: a slightly flattened, lumpy ball with planar uvs picked per face (no pinched poles)
function headGeo(detail) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position, n = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.07 * Math.sin(x * 6 + z * 4) * Math.cos(y * 5 + x * 3);
    n[i * 3] = x; n[i * 3 + 1] = y; n[i * 3 + 2] = z;
    p.setXYZ(i, x * k, (y > 0 ? y * 0.86 : y * 0.62) * k, z * k);
  }
  for (let f = 0; f < p.count; f += 3) {
    let ax = 0, ay = 0, az = 0; for (let j = 0; j < 3; j++) { ax += n[(f + j) * 3]; ay += n[(f + j) * 3 + 1]; az += n[(f + j) * 3 + 2]; }
    ax = Math.abs(ax); ay = Math.abs(ay); az = Math.abs(az);
    for (let j = 0; j < 3; j++) {
      const i = f + j, X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
      const [u, v] = ay >= ax && ay >= az ? [X, Z] : ax >= az ? [Z, Y] : [X, Y];
      uv[i * 2] = u * 0.5 + 0.5; uv[i * 2 + 1] = v * 0.5 + 0.5;
    }
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // drop the underside, it sits in the leaves
  const keep = [];
  for (let f = 0; f < p.count; f += 3) if (n[f * 3 + 1] + n[f * 3 + 4] + n[f * 3 + 7] > -1.6) keep.push(f, f + 1, f + 2);
  const out = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) { const sz = a.itemSize, arr = new Float32Array(keep.length * sz); keep.forEach((v, i) => { for (let c = 0; c < sz; c++) arr[i * sz + c] = a.array[v * sz + c]; }); out.setAttribute(k, new THREE.BufferAttribute(arr, sz)); }
  return out;
}
// a hydrangea bush: a dark leafy core and big leaf cards laid over it, facing outwards (flower heads are separate instances)
function bushGeos(R) {
  const core = new THREE.IcosahedronGeometry(1, 1), p = core.attributes.position, o = R() * 10;
  const nrm = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.82 + 0.36 * fbm(x * 1.3 + o, z * 1.3 + y * 1.1, 2);
    nrm[i * 3] = x; nrm[i * 3 + 1] = y; nrm[i * 3 + 2] = z;
    p.setXYZ(i, x * 0.66 * k, Math.max(y, -0.35) * 0.5 * k + 0.38, z * 0.66 * k);
  }
  core.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  const cb = new Builder(); cb.add(core, '#2e4c26');
  const cards = [], up = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion();
  for (let k = 0; k < 17; k++) {
    const el = k < 4 ? R.range(1.0, 1.45) : R.range(-0.05, 0.95), az = R() * TAU;
    const d = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const c = new THREE.Vector3(d.x * 0.6, 0.4 + d.y * 0.42, d.z * 0.6);
    const nd = d.clone().add(new THREE.Vector3(R.range(-0.6, 0.6), R.range(-0.2, 0.5), R.range(-0.6, 0.6))).normalize();
    const s = R.range(0.55, 0.8), g = new THREE.PlaneGeometry(s, s * 0.85);
    g.rotateZ(R() * TAU); g.applyQuaternion(q.setFromUnitVectors(up, nd)); g.translate(c.x, c.y, c.z);
    cards.push(g);
  }
  const leaves = mergeGeometries(cards); roundNormals(leaves, 0, 0, 0.6, 0.3);
  return { core: cb.build(), leaves };
}
// stone jizō with a red bib and a knitted red cap
function jizoGeo(R, { h = 0.75, bib = true } = {}) {
  const b = new Builder(), s = h / 0.75, st = new THREE.Color(COL.stone).lerp(new THREE.Color(COL.moss), R.range(0.1, 0.35)).getHex();
  b.add(boxB(0.42 * s, 0.12 * s, 0.36 * s), new THREE.Color(st).multiplyScalar(0.8).getHex(), [0, 0, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.1 });
  const prof = [[0.17, 0], [0.175, 0.12], [0.16, 0.3], [0.12, 0.42], [0.06, 0.47], [0.001, 0.48]].map(([r, y]) => new THREE.Vector2(r * s, y * s));
  const body = new THREE.LatheGeometry(prof, 12); body.scale(1, 1, 0.78); b.add(body, st, [0, 0.12 * s, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.06 });
  b.add(new THREE.SphereGeometry(0.1 * s, 12, 9), st, [0, 0.66 * s, 0.01 * s], [0, 0, 0], [1, 1.08, 1]);
  b.add(new THREE.SphereGeometry(0.035 * s, 8, 6), st, [0, 0.43 * s, 0.13 * s], [0, 0, 0], [1.3, 1.1, 0.8]); // hands folded
  if (bib) {
    const g = new THREE.ConeGeometry(0.17 * s, 0.22 * s, 14, 1, true); g.rotateX(Math.PI); g.scale(1, 1, 0.8);
    b.add(g, '#b81e1a', [0, 0.47 * s, 0.015 * s], [-0.18, 0, 0]);
    b.add(new THREE.SphereGeometry(0.103 * s, 12, 6, 0, TAU, 0, Math.PI * 0.55), '#c42a22', [0, 0.69 * s, 0.0], [-0.12, 0, 0], [1.02, 1.05, 1.04]);
    b.add(new THREE.SphereGeometry(0.03 * s, 8, 5), '#d8d0c4', [0, 0.79 * s, -0.01 * s]);
  }
  return b.build();
}
// a small four-blade pinwheel facing +z
function pinwheelGeo() {
  const b = new Builder(), cols = ['#e83a3a', '#f2c230', '#3a8ae8', '#3ac87a'];
  for (let k = 0; k < 4; k++) { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.1, 0.015); sh.quadraticCurveTo(0.08, 0.08, 0.015, 0.1); sh.lineTo(0, 0); const g = new THREE.ShapeGeometry(sh); g.rotateZ((k * Math.PI) / 2); b.add(g, cols[k]); }
  b.add(new THREE.SphereGeometry(0.013, 6, 4), '#f4f0e8');
  return b.build();
}
// a clump of japanese irises (hanashōbu, they flower in june): sword leaves and a few purple or white flowers
function irisGeo(R) {
  const b = new Builder();
  for (let i = 0; i < 11; i++) {
    const h = R.range(0.55, 0.95), lean = R.range(0.05, 0.3), g = new THREE.PlaneGeometry(0.04, h, 1, 4); g.translate(0, h / 2, 0);
    const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setZ(k, (y / h) ** 2 * lean * h); p.setX(k, p.getX(k) * (1 - 0.7 * y / h)); }
    g.computeVertexNormals(); b.add(g, R.pick(['#3e6a2a', '#4a7a32', '#36602a']), [R.range(-0.1, 0.1), 0, R.range(-0.1, 0.1)], [0, R() * TAU, 0]);
  }
  const col = R.pick(['#5a3a9a', '#6a48b0', '#7a5ac0', '#eeeaf4', '#5a3a9a']);
  for (let i = 0, n = R.int(2, 4); i < n; i++) {
    const h = R.range(0.75, 1.05), x = R.range(-0.1, 0.1), z = R.range(-0.1, 0.1), a0 = R() * TAU;
    b.add(cylB(0.006, 0.006, h, 4), '#4a7a30', [x, 0, z]);
    for (let k = 0; k < 3; k++) { const a = a0 + (k * TAU) / 3; b.add(new THREE.SphereGeometry(0.05, 7, 4), col, [x + Math.cos(a) * 0.045, h - 0.01, z + Math.sin(a) * 0.045], [0, -a, 0.55], [1.2, 0.28, 0.7]); }
    for (let k = 0; k < 3; k++) { const a = a0 + Math.PI / 3 + (k * TAU) / 3; b.add(new THREE.SphereGeometry(0.03, 6, 4), col, [x + Math.cos(a) * 0.02, h + 0.04, z + Math.sin(a) * 0.02], [0, -a, -0.9], [1, 0.3, 0.6]); }
    b.add(new THREE.SphereGeometry(0.012, 5, 4), '#f0c840', [x, h + 0.01, z]);
  }
  return b.build();
}
// split a height mesh into the flat, wet part (mirror) and the rest
function splitFlat(g, keep) {
  const idx = g.index.array, p = g.attributes.position, a = [], b = [];
  for (let i = 0; i < idx.length; i += 3) {
    const i0 = idx[i], i1 = idx[i + 1], i2 = idx[i + 2];
    const ys = [p.getY(i0), p.getY(i1), p.getY(i2)], cx = (p.getX(i0) + p.getX(i1) + p.getX(i2)) / 3, cz = (p.getZ(i0) + p.getZ(i1) + p.getZ(i2)) / 3;
    (keep(Math.min(...ys), Math.max(...ys), cx, cz) ? a : b).push(i0, i1, i2);
  }
  const ga = g.clone(); ga.setIndex(a); const gb = g.clone(); gb.setIndex(b);
  return [ga, gb];
}

export default {
  id: 'ajisai', audio: 'ajisai',
  title: { jp: '雨音寺', de: 'Hortensienweg', sub: 'Ein Regentag im Juni', hanko: '雨' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const sunDir = new THREE.Vector3(0.3, 0.86, -0.4).normalize(); // high and diffuse, somewhere behind the clouds

    // ---------- the walk: lane → gate → courtyard → three flights of steps → terrace ----------
    const C = [[0, 14], [0.3, 0], [-0.4, -14], [0, -26], [0, -36], [0.8, -46], [2.2, -54], [2.6, -62], [1.6, -70], [0.5, -78], [0, -90], [-1.2, -100], [-1.8, -110], [-1, -120], [0.4, -126.5], [3.2, -131.2], [6.6, -133.4], [9.6, -134.2]];
    const flat = new Path(C.map(([x, z]) => [x, 0, z]));
    const sF = (z) => { let best = 0, bd = 1e9; const v = new THREE.Vector3(); for (let s = 0; s <= flat.length; s += 0.2) { flat.at(s, v); const d = Math.abs(v.z - z); if (d < bd) { bd = d; best = s; } } return best; };
    const FL = [[-80, -93, 32], [-97, -109, 29], [-113, -125, 29]].map(([z0, z1, n]) => ({ s0: sF(z0), s1: sF(z1), n }));
    { let acc = 0; for (const f of FL) { f.y0 = acc; acc += f.n * RISE; f.y1 = acc; } }
    const TOPY = FL[2].y1;
    const floorY = (s) => { for (const f of FL) { if (s <= f.s0) return f.y0; if (s < f.s1) return lerp(f.y0, f.y1, (s - f.s0) / (f.s1 - f.s0)); } return TOPY; };
    const pts = []; for (let s = 0; s < flat.length; s += 1) { const p = flat.at(s); pts.push([p.x, floorY(s), p.z]); }
    { const p = flat.at(flat.length); pts.push([p.x, TOPY, p.z]); }
    const path = new Path(pts); const L = path.length;
    const s3 = (z) => { const p = flat.at(sF(z)); return path.nearest(p.x, p.z, 0.2).s; };
    const sTop3 = s3(-125.2);
    const endP = path.at(L), viewDir = new THREE.Vector3(1, 0, -0.38).normalize(), viewSide = new THREE.Vector3(-viewDir.z, 0, viewDir.x);

    // ---------- places ----------
    const GATE_Z = -36, CY = { x0: -19, x1: 19, z0: -37.6, z1: -79 };
    const POND = { x: 10.6, z: -66.5, rx: 5.0, rz: 7.2 };
    const HALL = { x: -13.5, z: -58, w: 11, d: 8 }; // front (towards +x) at x + d/2
    const BELL = { x: 12.5, z: -45 }, BASIN = { x: 5.4, z: -51.2 }, INC = { x: -5.6, z: -58 }, JIZO = { x: -1.7, z0: -63.6, z1: -71.2 };
    const courtD = (x, z) => Math.hypot(Math.max(CY.x0 - x, x - CY.x1, 0), Math.max(z - CY.z0, CY.z1 - z, 0));
    const pondD = (x, z) => (Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz) - 1) * Math.min(POND.rx, POND.rz) + (fbm(x * 0.3, z * 0.3, 2) - 0.5) * 1.2;

    // ---------- terrain ----------
    const field = new PathField(path, -140, -260, 180, 44, 1, 62);
    const groundH = (x, z) => {
      const f = field.sample(x, z), dc = courtD(x, z);
      const flatW = f.s > sTop3 - 0.5 ? 4.2 : z < -79.2 ? 1.45 : 4.6;
      const d = Math.max(0, Math.min(f.d, 62) - flatW);
      let h = f.h + Math.pow(d, 1.25) * 0.42 + (fbm(x * 0.045, z * 0.045, 4) - 0.5) * 6 * smooth(2, 14, d) + (fbm(x * 0.35, z * 0.35, 2) - 0.5) * 0.3 * smooth(0.3, 2.5, d);
      h *= smooth(0, 3.5, dc);
      if (dc === 0) { const pd = pondD(x, z); h = pd >= 0 ? 0.3 * smooth(0, 0.5, pd) * (1 - smooth(1.0, 1.8, pd)) : -0.05 - 0.75 * smooth(0, -1.8, pd); }
      // the hill falls away below the terrace, opening a wedge-shaped view over the valley
      const ex = x - endP.x, ez = z - endP.z, ahead = ex * viewDir.x + ez * viewDir.z, lat = Math.abs(ex * viewSide.x + ez * viewSide.z);
      if (ahead > 2) {
        const drop = Math.max(VALLEY, TOPY - 0.4 - (ahead - 2) * 0.55 - Math.pow(Math.max(0, ahead - 8), 1.3) * 0.5);
        const k = smooth(2, 7, ahead) * (1 - smooth(ahead * 0.9 + 25, ahead * 0.9 + 60, lat));
        h = lerp(h, Math.min(h, drop), k);
      }
      return h;
    };
    const cGravel = new THREE.Color('#64635c'), cMoss = new THREE.Color('#3f4e26'), cSoil = new THREE.Color('#363226'), cForest = new THREE.Color('#2f3820'), cField = new THREE.Color('#4c5a40'), cMud = new THREE.Color('#2c2a22');
    const tg = heightMesh(-140, -260, 180, 44, 1.5, groundH, (x, z, y, c) => {
      const f = field.sample(x, z), n = fbm(x * 0.18, z * 0.18, 3), dc = courtD(x, z);
      if (dc === 0) { c.copy(cGravel).multiplyScalar(0.85 + n * 0.3); if (pondD(x, z) < 0.3) c.copy(cMud); else if (pondD(x, z) < 1.8) c.copy(cMoss).multiplyScalar(0.85).lerp(cSoil, n * 0.5); }
      else { c.copy(cMoss).lerp(cSoil, n * 0.7).lerp(cGravel, smooth(2.0, 1.2, f.d) * (z > -79 ? 0.9 : 0)); c.lerp(cForest, smooth(6, 16, f.d)); }
      if (y < VALLEY + 1.5) c.copy(cField).multiplyScalar(0.9 + n * 0.25);
      const de = Math.hypot(x - endP.x, z - endP.z); if (de < 5.2 && y > TOPY - 0.5) c.copy(cGravel).multiplyScalar(0.8 + n * 0.3).lerp(cMoss, smooth(3.6, 5.2, de));
    });
    const [flatG, hillG] = splitFlat(tg, (y0, y1, x, z) => y1 < 0.14 && y0 > -1.2 && z > -81 && z < 30);
    const groundFlat = new THREE.Mesh(flatG, stdMat({ detail: 0.7, detailScale: 1.6, roughness: 0.92, refl: 0.26, reflRough: 0.03, wet: 0.1, rainRipple: 1, reflBase: 0.05 }));
    groundFlat.userData.mirror = true; groundFlat.receiveShadow = true; root.add(groundFlat);
    const groundHill = new THREE.Mesh(hillG, stdMat({ detail: 0.5, detailScale: 0.7, roughness: 1 }));
    groundHill.receiveShadow = true; root.add(groundHill);
    { const vf = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), stdMat({ vertexColors: false, color: '#4c5844', roughness: 1, detail: 0.4, detailScale: 0.03 }));
      vf.position.set(endP.x + viewDir.x * 900, VALLEY - 0.12, endP.z + viewDir.z * 900); vf.userData.noRefl = true; root.add(vf); }

    const sb = new Builder();                 // static stone, wood and plaster
    const stoneCols = ['#8e8a82', '#7f7b74', '#96918a', '#85827c', '#7a776f', '#8a8678'];
    // ---------- paving: slabs of granite laid across the walk (lane, courtyard, landings, terrace) ----------
    const pave = new Builder();
    const layPaving = (sA, sB, W) => {
      let s = sA;
      while (s < sB - 0.2) {
        const len = Math.min(R.range(0.45, 1.05), sB - s);
        const sm = s + len / 2, p = flat.at(sm), t = flat.tangent(sm), sd = flat.side(sm), y = floorY(sm), ry = Math.atan2(t.x, t.z);
        let u = -W / 2;
        while (u < W / 2 - 0.12) {
          const w = Math.min(R.range(0.32, 1.0), W / 2 - u); if (w < 0.16) break;
          const cx = p.x + sd.x * (u + w / 2), cz = p.z + sd.z * (u + w / 2);
          pave.add(boxB(w - 0.045, 0.12, len - 0.045), R.pick(stoneCols), [cx, y - 0.085 + R.range(0, 0.012), cz], [R.range(-0.012, 0.012), ry, R.range(-0.012, 0.012)], [1, 1, 1], { order: 'YXZ', jitter: 0.06 });
          u += w;
        }
        s += len;
      }
    };
    const sGate = sF(GATE_Z), sFoot = FL[0].s0;
    layPaving(0, sGate - 1.4, 2.3); layPaving(sGate - 1.4, sGate + 1.4, 3.0); layPaving(sGate + 1.4, sFoot, 1.9);
    layPaving(FL[0].s1, FL[1].s0, 3.0); layPaving(FL[1].s1, FL[2].s0, 3.0); layPaving(FL[2].s1, flat.length + 0.6, 3.4);
    {
      const g = pave.build();
      const low = new THREE.Mesh(g, stdMat({ detail: 0.5, detailScale: 2.6, roughness: 0.55, refl: 0.6, reflRough: 0.02, wet: 0.35, rainRipple: 1, reflBase: 0.18 }));
      low.userData.mirror = true; low.receiveShadow = true; root.add(low);
    }
    // ---------- the steps, with kerb stones and moss in the corners ----------
    const stairB = new Builder();
    for (const f of FL) {
      const run = (f.s1 - f.s0) / f.n;
      for (let i = 0; i < f.n; i++) {
        const sm = f.s0 + run * (i + 0.5), p = flat.at(sm), t = flat.tangent(sm), sd = flat.side(sm), top = f.y0 + (i + 1) * RISE, ry = Math.atan2(t.x, t.z);
        const W = 2.3 + R.range(-0.06, 0.06);
        stairB.add(boxB(W, 0.55, run + 0.04), R.pick(stoneCols), [p.x + R.range(-0.03, 0.03), top - 0.55, p.z], [0, ry, 0], [1, 1, 1], { jitter: 0.07 });
        for (const k of [-1, 1]) if (R.chance(0.55)) stairB.add(boxB(R.range(0.12, 0.4), 0.012, run * R.range(0.4, 0.8)), R.pick(['#4a5a28', '#55682e', '#3e4e24']), [p.x + sd.x * k * (W / 2 - 0.16), top, p.z + sd.z * k * (W / 2 - 0.16)], [0, ry, 0]);
        if (i % 2 === 0) for (const k of [-1, 1]) {
          const kx = p.x + sd.x * k * (W / 2 + 0.17) + t.x * run * 0.5, kz = p.z + sd.z * k * (W / 2 + 0.17) + t.z * run * 0.5;
          stairB.add(boxB(0.34, 0.75, run * 2 + 0.02), R.pick(stoneCols), [kx, top - 0.5, kz], [0, ry, 0], [1, 1, 1], { jitter: 0.08 });
        }
      }
    }
    { const m = new THREE.Mesh(stairB.build(), stdMat({ detail: 0.6, detailScale: 3, roughness: 0.6, wet: 0.22, color: new THREE.Color(1.15, 1.15, 1.12) })); m.castShadow = m.receiveShadow = true; root.add(m); }

    // ---------- the gate and the five-line wall ----------
    {
      const gb = new Builder(), wood = '#4a3224', dark = '#2e2018';
      for (const k of [-1, 1]) {
        gb.add(cylB(0.17, 0.18, 3.5, 10), wood, [k * 1.75, 0, GATE_Z + 0.2]);
        gb.add(cylB(0.12, 0.12, 3.2, 8), wood, [k * 1.75, 0, GATE_Z - 1.2]);
        gb.add(boxB(0.5, 0.16, 0.5), '#6f6b64', [k * 1.75, 0, GATE_Z + 0.2]);
        gb.add(boxB(0.14, 0.2, 1.4), wood, [k * 1.75, 2.9, GATE_Z - 0.5]);
        // the door leaves stand open against the back posts
        gb.add(boxB(0.08, 2.75, 1.5), '#3a281c', [k * 1.62, 0.08, GATE_Z - 0.55]);
        for (let j = 0; j < 4; j++) gb.add(boxB(0.1, 0.06, 1.5), '#2a1c14', [k * 1.6, 0.4 + j * 0.7, GATE_Z - 0.55]);
      }
      gb.add(boxB(4.1, 0.32, 0.36), wood, [0, 3.3, GATE_Z + 0.2]); gb.add(boxB(4.1, 0.24, 0.24), wood, [0, 3.0, GATE_Z - 1.2]);
      gb.add(boxB(3.5, 0.18, 0.3), dark, [0, 2.75, GATE_Z + 0.2]);
      gb.add(boxB(3.4, 0.12, 0.3), '#5a554e', [0, 0, GATE_Z - 0.5]);
      roofInto(gb, { x: 0, y: 3.55, z: GATE_Z - 0.5, w: 4.2, d: 2.4, pitch: 0.62, over: 0.85, thick: 0.2, color: '#40454a', bend: 0.02 });
      // walls: ochre plaster with five white lines (a temple of standing), stone footing, tiled cap
      const wallSeg = (x0, z0, x1, z1) => {
        const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        gb.add(boxB(len, 0.4, 0.62), '#6c6860', [cx, 0, cz], [0, ry, 0], [1, 1, 1], { jitter: 0.06 });
        gb.add(boxB(len, 1.95, 0.52), '#b89460', [cx, 0.4, cz], [0, ry, 0], [1, 1, 1], { jitter: 0.03 });
        for (let j = 0; j < 5; j++) gb.add(boxB(len, 0.035, 0.54), '#f0ece2', [cx, 1.45 + j * 0.13, cz], [0, ry, 0]);
        roofInto(gb, { x: cx, y: 2.35, z: cz, w: len - 0.4, d: 0.5, pitch: 0.5, over: 0.24, thick: 0.1, color: '#3e4246', hip: false, rotY: ry, bend: 0 });
      };
      wallSeg(-19, GATE_Z - 0.3, -2.0, GATE_Z - 0.3); wallSeg(2.0, GATE_Z - 0.3, 19, GATE_Z - 0.3);
      wallSeg(-19, GATE_Z - 0.3, -19, -61); wallSeg(19, GATE_Z - 0.3, 19, -56);
      const gm = new THREE.Mesh(gb.build(), stdMat({ detail: 0.35, detailScale: 2, roughness: 0.75, side: THREE.DoubleSide })); gm.castShadow = gm.receiveShadow = true; root.add(gm);
      // name board on the gate
      const [c, x] = canvas(512, 192); x.fillStyle = '#2a1e16'; x.fillRect(0, 0, 512, 192); x.strokeStyle = '#8a6a3a'; x.lineWidth = 10; x.strokeRect(8, 8, 496, 176);
      x.fillStyle = '#e2c27a'; htext(x, '雨音寺', 256, 100, 420, 130, MINCHO, '900');
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.42), new THREE.MeshStandardMaterial({ map: toTex(c), roughness: 0.6 })); pl.position.set(0, 3.0, GATE_Z + 0.39); root.add(pl);
    }

    // ---------- the main hall ----------
    const hallGroup = new THREE.Group(); hallGroup.position.set(HALL.x, 0, HALL.z); hallGroup.rotation.y = Math.PI / 2; root.add(hallGroup);
    {
      const hb = new Builder(), W = HALL.w, D = HALL.d, wood = '#4a3426', fl = 0.72;
      hb.add(boxB(W + 1.6, 0.6, D + 2.2), '#77736b', [0, 0, 0.3], [0, 0, 0], [1, 1, 1], { jitter: 0.05 });
      hb.add(boxB(W + 1.2, 0.12, D + 1.8), '#5a4030', [0, 0.6, 0.4]);
      const xs = [-W / 2, -W / 2 + 2.2, -1.1, 1.1, W / 2 - 2.2, W / 2];
      for (const x of xs) for (const z of [-D / 2, D / 2]) hb.add(cylB(0.16, 0.16, 3.4, 10), wood, [x, fl, z]);
      for (const z of [-D / 4, D / 4]) for (const x of [-W / 2, W / 2]) hb.add(cylB(0.16, 0.16, 3.4, 10), wood, [x, fl, z]);
      hb.add(boxB(W, 3.3, 0.12), '#e9e3d4', [0, fl, -D / 2]);
      for (const x of [-W / 2, W / 2]) hb.add(boxB(0.12, 3.3, D), '#e9e3d4', [x, fl, 0]);
      for (const y of [fl + 2.6, fl + 3.25]) { hb.add(boxB(W + 0.3, 0.22, 0.22), wood, [0, y, D / 2]); hb.add(boxB(W + 0.3, 0.22, 0.22), wood, [0, y, -D / 2]); for (const x of [-W / 2, W / 2]) hb.add(boxB(0.22, 0.22, D + 0.3), wood, [x, y, 0]); }
      // the open middle bay: dim interior, an altar and candles
      hb.add(boxB(2.2, 3.0, 0.1), '#1c1410', [0, fl, D / 2 - 2.6]);
      hb.add(boxB(1.6, 0.9, 0.7), '#6a4a24', [0, fl, D / 2 - 2.2]); hb.add(boxB(0.9, 1.2, 0.5), '#a88a40', [0, fl + 0.9, D / 2 - 2.3]);
      hb.add(boxB(W, 0.05, D), '#3a2c22', [0, fl + 0.01, 0]);
      // veranda railing and front steps
      for (let i = 0; i < 5; i++) hb.add(boxB(2.6 - i * 0.05, 0.15, 0.36), R.pick(stoneCols), [0, 0.6 - (i + 1) * 0.15, D / 2 + 1.35 + i * 0.32]);
      for (const k of [-1, 1]) { hb.add(boxB(W / 2 - 1.6, 0.08, 0.08), wood, [k * (W / 4 + 0.8), fl + 0.75, D / 2 + 1.25]); for (let i = 0; i < 4; i++) hb.add(boxB(0.08, 0.75, 0.08), wood, [k * (1.6 + i * (W / 2 - 1.6) / 3.2), fl, D / 2 + 1.25]); }
      hb.add(boxB(1.3, 0.6, 0.55), '#3a2a1e', [0, fl, D / 2 + 0.45]); hb.add(boxB(1.36, 0.06, 0.6), '#2a1c14', [0, fl + 0.6, D / 2 + 0.45]); // offertory box
      roofInto(hb, { y: fl + 3.4, w: W, d: D, pitch: 0.64, over: 1.9, thick: 0.26, color: '#454a4f', bend: 0.024 });
      const hm = new THREE.Mesh(hb.build(), stdMat({ detail: 0.35, detailScale: 2, roughness: 0.8, side: THREE.DoubleSide })); hm.castShadow = hm.receiveShadow = true; hallGroup.add(hm);
      // lattice doors in the other bays, lit softly from inside
      const sho = shojiTex(4, 9, true);
      const dm = new THREE.MeshStandardMaterial({ map: sho, emissiveMap: sho, emissive: new THREE.Color(0.45, 0.32, 0.18), roughness: 0.9 });
      for (const [a, b2] of [[-W / 2, -W / 2 + 2.2], [-W / 2 + 2.2, -1.1], [1.1, W / 2 - 2.2], [W / 2 - 2.2, W / 2]]) {
        const pnl = new THREE.Mesh(new THREE.PlaneGeometry(b2 - a - 0.3, 2.55), dm); pnl.position.set((a + b2) / 2, fl + 1.28, D / 2 - 0.02); hallGroup.add(pnl);
      }
      const cand = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), glowMat('#ffb868', 0.5)); cand.position.set(0, fl + 1.7, D / 2 - 2.53); hallGroup.add(cand);
      for (const x of [-0.5, 0.5]) { const fl2 = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), glowMat('#ffcf80', 6)); fl2.position.set(x, fl + 1.05, D / 2 - 1.8); hallGroup.add(fl2); }
      // two big paper lanterns under the eave
      const lg = new THREE.CylinderGeometry(0.32, 0.32, 0.8, 14); const lm = new THREE.MeshStandardMaterial({ color: '#f4ecd8', emissive: new THREE.Color(0.9, 0.62, 0.32), roughness: 0.8 });
      for (const k of [-1, 1]) { const l = new THREE.Mesh(lg, lm); l.position.set(k * 2.2, fl + 2.15, D / 2 + 0.9); hallGroup.add(l); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 12), new THREE.MeshStandardMaterial({ color: '#2a2018' })); cap.position.set(k * 2.2, fl + 2.6, D / 2 + 0.9); hallGroup.add(cap); }
      const pl = new THREE.PointLight('#ffc890', 14, 9, 1.6); pl.position.set(0, fl + 2.2, D / 2 + 1.6); hallGroup.add(pl);
    }
    // incense burner with smoke
    const smoke = [];
    {
      const ib = new Builder(), br = '#3e3c32';
      for (let k = 0; k < 3; k++) ib.add(cylB(0.06, 0.05, 0.45, 6), br, [Math.cos((k * TAU) / 3) * 0.42, 0.3, Math.sin((k * TAU) / 3) * 0.42]);
      ib.add(cylB(0.62, 0.45, 0.55, 18), br, [0, 0.62, 0]); ib.add(cylB(0.6, 0.6, 0.05, 18), '#6a6250', [0, 1.12, 0]);
      for (let k = 0; k < 4; k++) ib.add(cylB(0.03, 0.03, 0.8, 5), br, [Math.cos((k * TAU) / 4 + 0.78) * 0.5, 1.15, Math.sin((k * TAU) / 4 + 0.78) * 0.5]);
      const cone = new THREE.ConeGeometry(0.85, 0.45, 18); cone.translate(0, 0.22, 0); ib.add(cone, br, [0, 1.92, 0]); ib.add(new THREE.SphereGeometry(0.1, 8, 6), br, [0, 2.42, 0]);
      ib.add(boxB(1.6, 0.2, 1.6), '#6c6860', [0, 0, 0]);
      const m = new THREE.Mesh(ib.build(), stdMat({ roughness: 0.45, metalness: 0.4, detail: 0.4, detailScale: 4 })); m.position.set(INC.x, 0, INC.z); m.castShadow = true; root.add(m);
      const st = smokeTex(R() * 1e3 | 0);
      for (let i = 0; i < 12; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, color: new THREE.Color(0.9, 0.9, 0.92), transparent: true, depthWrite: false, opacity: 0 })); sp.userData = { ph: i / 12, dx: R.range(-0.3, 0.3) }; sp.userData.noRefl = true; root.add(sp); smoke.push(sp); }
    }
    // bell tower
    {
      const bb = new Builder(), wood = '#4a3426';
      bb.add(boxB(3.6, 0.55, 3.6), '#77736b', [0, 0, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.05 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bb.add(cylB(0.13, 0.16, 3.9, 9), wood, [sx * 1.35, 0.55, sz * 1.35], [sz * 0.03, 0, -sx * 0.03]);
      for (const y of [1.2, 4.2]) for (const k of [-1, 1]) { bb.add(boxB(3.1, 0.18, 0.18), wood, [0, y, k * 1.35]); bb.add(boxB(0.18, 0.18, 3.1), wood, [k * 1.35, y, 0]); }
      const prof = [[0.001, 0], [0.42, 0], [0.5, 0.06], [0.47, 0.25], [0.44, 0.85], [0.36, 1.05], [0.12, 1.12], [0.001, 1.14]].map(([r, y]) => new THREE.Vector2(r, y));
      bb.add(new THREE.LatheGeometry(prof, 20), '#4a4a3a', [0, 2.95, 0]);
      bb.add(cylB(0.06, 0.06, 0.2, 6), '#2a2a24', [0, 4.08, 0]);
      bb.add(new THREE.CylinderGeometry(0.11, 0.11, 1.7, 9).rotateZ(Math.PI / 2), '#8a6a48', [0.2, 2.75, 0.95]);
      for (const k of [-0.6, 0.6]) bb.add(cylB(0.015, 0.015, 1.4, 4), '#d8cca8', [0.2 + k, 2.8, 0.95]);
      roofInto(bb, { y: 4.4, w: 3.1, d: 3.1, pitch: 0.75, over: 1.0, thick: 0.18, color: '#454a4f', bend: 0.03 });
      const m = new THREE.Mesh(bb.build(), stdMat({ detail: 0.35, detailScale: 2, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide })); m.position.set(BELL.x, 0, BELL.z); m.rotation.y = 0.2; m.castShadow = m.receiveShadow = true; root.add(m);
    }
    // water pavilion with the flower basin (hanachōzu)
    const floating = [];
    {
      const cb = new Builder(), wood = '#5a3e2a';
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cb.add(cylB(0.09, 0.1, 2.25, 8), wood, [sx * 1.0, 0, sz * 0.85]);
      for (const k of [-1, 1]) { cb.add(boxB(2.2, 0.14, 0.14), wood, [0, 2.15, k * 0.85]); cb.add(boxB(0.14, 0.14, 1.9), wood, [k * 1.0, 2.15, 0]); }
      roofInto(cb, { y: 2.25, w: 2.0, d: 1.7, pitch: 0.62, over: 0.45, thick: 0.12, color: '#40454a', bend: 0.03 });
      // the basin: a hollow block of stone
      const st = '#7c7870';
      cb.add(boxB(0.9, 0.12, 1.6), st, [0, 0, 0]);
      for (const k of [-1, 1]) { cb.add(boxB(0.1, 0.72, 1.6), st, [k * 0.4, 0.08, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.06 }); cb.add(boxB(0.9, 0.72, 0.1), st, [0, 0.08, k * 0.75], [0, 0, 0], [1, 1, 1], { jitter: 0.06 }); }
      cb.add(boxB(0.72, 0.5, 1.42), '#3a3a34', [0, 0.1, 0]);
      // bamboo spout and ladles
      cb.add(cylB(0.045, 0.045, 1.25, 8), '#7a8a4a', [0.62, 0, 0.55]);
      cb.add(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 8).rotateZ(Math.PI / 2 + 0.25), '#7a8a4a', [0.36, 1.18, 0.55]);
      cb.add(new THREE.CylinderGeometry(0.012, 0.012, 1.35, 4).rotateX(Math.PI / 2), '#9a8a5a', [-0.2, 0.86, 0]);
      for (let i = 0; i < 3; i++) { cb.add(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4).rotateZ(Math.PI / 2 - 0.25), '#b89a6a', [-0.05, 0.88, -0.4 + i * 0.4]); cb.add(cylB(0.045, 0.04, 0.07, 10), '#c8aa78', [-0.32, 0.84, -0.4 + i * 0.4]); }
      const m = new THREE.Mesh(cb.build(), stdMat({ detail: 0.45, detailScale: 3, roughness: 0.6, side: THREE.DoubleSide })); m.position.set(BASIN.x, 0, BASIN.z); m.castShadow = m.receiveShadow = true; root.add(m);
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.4).rotateX(-Math.PI / 2), stdMat({ vertexColors: false, color: '#1c2a2a', roughness: 0.06 })); w.position.set(BASIN.x, 0.7, BASIN.z); root.add(w);
      const trickle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.01, 0.42, 5), new THREE.MeshBasicMaterial({ color: '#dfe8ee', transparent: true, opacity: 0.55 })); trickle.position.set(BASIN.x + 0.07, 0.9, BASIN.z + 0.55); root.add(trickle);
      // the water is covered with floating flower heads
      for (let i = 0; i < 30; i++) floating.push({ x: BASIN.x + R.range(-0.28, 0.28), z: BASIN.z + R.range(-0.62, 0.62), s: R.range(0.09, 0.13) });
    }
    // jizō on a stone ledge, pinwheels in front
    const pinwheels = [];
    {
      const n = 7, jv = [0, 1, 2].map(() => jizoGeo(R, { h: R.range(0.68, 0.82) })), lists = [[], [], []];
      sb.add(boxB(0.9, 0.3, JIZO.z0 - JIZO.z1 + 0.6), '#6f6b63', [JIZO.x, 0, (JIZO.z0 + JIZO.z1) / 2], [0, 0, 0], [1, 1, 1], { jitter: 0.06 });
      for (let i = 0; i < n; i++) {
        const z = lerp(JIZO.z0, JIZO.z1, i / (n - 1)) + R.range(-0.08, 0.08);
        lists[i % 3].push({ x: JIZO.x - 0.05, y: 0.3, z, ry: Math.PI / 2 + R.range(-0.12, 0.12), s: R.range(0.92, 1.08) });
        const px = JIZO.x + 0.6, pz = z + R.range(-0.25, 0.25), ph = R.range(0.75, 0.95);
        sb.add(cylB(0.006, 0.006, ph, 4), '#d8d0b8', [px, 0, pz]);
        pinwheels.push({ x: px, y: ph, z: pz, sp: R.range(2.2, 4), ph: R() * TAU });
      }
      jv.forEach((g, i) => root.add(instanced(g, stdMat({ detail: 0.6, detailScale: 5, roughness: 0.85 }), lists[i])));
    }
    const pinG = pinwheelGeo(), pinMesh = new THREE.InstancedMesh(pinG, stdMat({ side: THREE.DoubleSide, roughness: 0.5 }), pinwheels.length);
    pinMesh.frustumCulled = false; root.add(pinMesh);

    // ---------- the pond: water at y = 0 under a mossy bank, stones, lilies, koi and frogs ----------
    const kois = [];
    {
      const wm = stdMat({ vertexColors: false, color: '#25403a', roughness: 0.08, refl: 0.95, reflRough: 0.012, transparent: true, waterAlpha: 0.74, reflBase: 0.58, rainRipple: 1 });
      const water = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), wm); water.scale.set(POND.rx + 1.4, 1, POND.rz + 1.4);
      water.position.set(POND.x, 0, POND.z); water.userData.mirror = true; water.renderOrder = 2; root.add(water);
      const rg = [0, 1, 2].map(() => rockGeo(R, { r: 1, flat: 0.55 })), rl = [[], [], []];
      for (let a = 0; a < TAU; a += R.range(0.1, 0.22)) {
        // walk outward from the centre to the waterline
        let r = 0.4; const dx = Math.cos(a), dz = Math.sin(a);
        while (r < 12 && pondD(POND.x + dx * r * POND.rx / 6, POND.z + dz * r * POND.rz / 6) < 0) r += 0.1;
        const x = POND.x + dx * r * POND.rx / 6, z = POND.z + dz * r * POND.rz / 6;
        rl[R.int(0, 2)].push({ x, y: R.range(-0.12, 0.0), z, ry: R() * TAU, s: R.range(0.3, 0.6), color: new THREE.Color().setHSL(0.18, 0.1, R.range(0.45, 0.62)) });
      }
      rg.forEach((g, i) => root.add(instanced(g, stdMat({ detail: 0.7, detailScale: 3, vertexColors: false, color: '#8c8a80', roughness: 0.8 }), rl[i])));
      // irises along the bank that faces the walk, some standing in the shallow water
      const iv = [0, 1, 2, 3].map(() => irisGeo(R)), il = [[], [], [], []];
      for (let a = Math.PI - 1.25; a < Math.PI + 1.25; a += R.range(0.07, 0.14)) {
        let r = 0.4; const dx = Math.cos(a), dz = Math.sin(a);
        while (r < 12 && pondD(POND.x + dx * r * POND.rx / 6, POND.z + dz * r * POND.rz / 6) < 0) r += 0.1;
        const rr = r * R.range(0.93, 1.1), x = POND.x + dx * rr * POND.rx / 6, z = POND.z + dz * rr * POND.rz / 6;
        il[R.int(0, 3)].push({ x, y: Math.max(-0.12, groundH(x, z)) - 0.04, z, ry: R() * TAU, s: R.range(0.85, 1.15) });
      }
      const im = stdMat({ side: THREE.DoubleSide, roughness: 0.6, wind: 0.04, windH: 1 });
      iv.forEach((g, i) => { if (il[i].length) root.add(instanced(g, im, il[i], { shadow: false })); });
      // water lilies
      const lb = new Builder();
      for (let i = 0; i < 34; i++) {
        let x, z, k = 0; do { x = POND.x + R.range(-POND.rx, POND.rx); z = POND.z + R.range(-POND.rz, POND.rz); k++; } while (pondD(x, z) > -0.6 && k < 50);
        const r = R.range(0.16, 0.28), g = new THREE.CircleGeometry(r, 14, 0.25, TAU - 0.5); g.rotateX(-Math.PI / 2);
        lb.add(g, R.pick(['#3a6a2a', '#447430', '#2f5a24']), [x, 0.012, z], [0, R() * TAU, 0]);
        if (R.chance(0.2)) { const fl2 = new THREE.ConeGeometry(0.07, 0.07, 8, 1, true); fl2.rotateX(Math.PI); lb.add(fl2, R.pick(['#f6f2ee', '#f2b8c8']), [x + 0.05, 0.08, z], [0, 0, 0]); lb.add(new THREE.SphereGeometry(0.025, 6, 4), '#f0c840', [x + 0.05, 0.06, z]); }
      }
      // three frogs: on a stone, on a leaf, on the bank
      for (const [fx, fy, fz, ry] of [[POND.x - 4.9, 0.06, POND.z + 1.2, -1.3], [POND.x + 1.2, 0.03, POND.z - 2.5, 0.6], [POND.x - 4.6, 0.12, POND.z - 3.4, -1.8]]) {
        lb.add(new THREE.SphereGeometry(0.05, 8, 6), '#5a8a2a', [fx, fy + 0.03, fz], [0, ry, 0], [1, 0.62, 1.25]);
        for (const k of [-1, 1]) { lb.add(new THREE.SphereGeometry(0.018, 6, 4), '#4a7a24', [fx + Math.cos(ry) * k * 0.025 + Math.sin(ry) * 0.035, fy + 0.07, fz - Math.sin(ry) * k * 0.025 + Math.cos(ry) * 0.035]); lb.add(new THREE.SphereGeometry(0.022, 6, 4), '#4a7a24', [fx + Math.cos(ry) * k * 0.045 - Math.sin(ry) * 0.03, fy + 0.015, fz - Math.sin(ry) * k * 0.045 - Math.cos(ry) * 0.03], [0, 0, 0], [1, 0.6, 1.6]); }
      }
      const lm = new THREE.Mesh(lb.build(), stdMat({ roughness: 0.4, side: THREE.DoubleSide })); lm.userData.noRefl = true; root.add(lm);
      for (let i = 0; i < 9; i++) kois.push({ r: R.range(0.25, 0.7), sp: R.range(0.06, 0.13) * (R.chance(0.5) ? 1 : -1), ph: R() * TAU, d: R.range(0.2, 0.38), s: R.range(0.9, 1.4), wob: R() * 10, color: R.pick(['#ff6a1a', '#f4f0e8', '#ff8c2a', '#e83a18', '#f2c040', '#ffffff', '#1a1a1a']) });
    }
    const koiG = (() => {
      const b = new Builder();
      b.add(new THREE.SphereGeometry(0.1, 10, 8), '#ffffff', [0, 0, 0], [0, 0, 0], [0.9, 0.55, 3.0]);
      const tail = new THREE.ConeGeometry(0.1, 0.22, 4); tail.rotateX(-Math.PI / 2); tail.scale(1, 0.2, 1); b.add(tail, '#ffffff', [0, 0, -0.36]);
      for (const k of [-1, 1]) { const fin = new THREE.PlaneGeometry(0.1, 0.07); fin.rotateX(-Math.PI / 2); b.add(fin, '#ffffff', [k * 0.1, -0.02, 0.08], [0, 0, k * 0.4]); }
      return b.build();
    })();
    const koiMesh = new THREE.InstancedMesh(koiG, stdMat({ roughness: 0.35, emissive: new THREE.Color('#1a0800') }), kois.length);
    kois.forEach((k, i) => koiMesh.setColorAt(i, new THREE.Color(k.color))); koiMesh.instanceColor.needsUpdate = true; koiMesh.frustumCulled = false; koiMesh.userData.noRefl = true; root.add(koiMesh);

    // ---------- stone lanterns ----------
    {
      const lv = [0, 1, 2].map(() => stoneLanternGeo(R, { h: R.range(1.7, 2.2), moss: R.range(0.35, 0.7) })), ll = [[], [], []];
      const at = (s, off) => { const p = flat.at(s), sd = flat.side(s), x = p.x + sd.x * off, z = p.z + sd.z * off; ll[R.int(0, 2)].push({ x, y: groundH(x, z) - 0.04, z, ry: R() * TAU, s: R.range(0.9, 1.05) }); };
      at(2, -1.9); at(2, 1.9); at(sGate - 3, -2.1); at(sGate - 3, 2.1); at(sFoot - 1.2, -1.75); at(sFoot - 1.2, 1.75);
      at((FL[0].s1 + FL[1].s0) / 2, -1.85); at((FL[1].s1 + FL[2].s0) / 2, 1.85);
      for (const [x, z] of [[-3, -46], [8.2, -40.5], [-6.5, -66], [4.4, -57.4]]) ll[R.int(0, 2)].push({ x, y: -0.04, z, ry: R() * TAU, s: 1 });
      const lm = stdMat({ detail: 0.6, detailScale: 3, roughness: 0.8 });
      lv.forEach((g, i) => { const m = instanced(g, lm, ll[i]); root.add(m); });
    }

    // ---------- where people stand (decided before planting, so the bushes leave room) ----------
    const spots = [];
    const spot = (vi, x, z, ry, beh, o = {}) => { spots.push({ vi, x, z, ry, beh, ...o }); };
    { const p = flat.at(sF(-10)), sd = flat.side(sF(-10)); spot(0, p.x - sd.x * 1.75, p.z - sd.z * 1.75, -Math.PI / 2 - 0.15, 'phone', { umb: 0 }); }
    { const p = flat.at(sF(-24)), sd = flat.side(sF(-24)); spot(1, p.x - sd.x * 1.85, p.z - sd.z * 1.85, -Math.PI / 2 + 0.2, 'look', { umb: 3 }); spot(2, p.x - sd.x * 1.85, p.z - sd.z * 1.85 + 0.55, -Math.PI / 2 + 0.1, 'talk', { extra: { side: -1 } }); }
    spot(3, HALL.x + HALL.d / 2 + 0.6, HALL.z + 3.2, Math.PI / 2 - 0.4, 'sweep', { y: 0.72 });
    spot(4, BASIN.x + 0.05, BASIN.z - 1.22, 0.1, 'look'); spot(5, BASIN.x + 1.75, BASIN.z + 1.0, -Math.PI / 2 - 0.5, 'talk', { umb: 4, extra: { side: 1 } });
    spot(6, HALL.x + HALL.d / 2 + 1.05, HALL.z - 0.42, -Math.PI / 2, 'pray', { y: 0.72 }); spot(7, HALL.x + HALL.d / 2 + 1.05, HALL.z + 0.42, -Math.PI / 2, 'pray', { y: 0.72 });
    spot(8, JIZO.x + 1.0, JIZO.z1 - 1.0, -Math.PI / 2 - 0.5, 'idle', { umb: 2 });
    spot(9, POND.x - POND.rx - 0.8, POND.z - 2.2, Math.PI / 2 + 0.2, 'read', { umb: 5, us: 0.72 }); spot(10, POND.x - POND.rx - 1.5, POND.z - 3.1, Math.PI / 2 + 0.3, 'look', { umb: 1 });
    { const s = (FL[0].s1 + FL[1].s0) / 2 - 1.2, p = flat.at(s), sd = flat.side(s); spot(11, p.x - sd.x * 1.3, p.z - sd.z * 1.3, Math.atan2(-sd.x, -sd.z) + 0.5, 'look', { y: FL[0].y1, umb: 1 }); }
    const pavP = endP.clone().addScaledVector(viewSide, -3.6).addScaledVector(viewDir, -1.2);
    { const ry = Math.atan2(viewDir.x, viewDir.z); for (const [vi, u] of [[12, -0.45], [13, 0.45]]) { const lx = u, lz = -0.95, x = pavP.x + Math.cos(ry) * lx + Math.sin(ry) * lz, z = pavP.z - Math.sin(ry) * lx + Math.cos(ry) * lz; spot(vi, x, z, ry, vi === 12 ? 'look' : 'talk', { y: TOPY + 0.05, extra: { side: -1 } }); } }
    { const p = endP.clone().addScaledVector(viewSide, 2.3).addScaledVector(viewDir, 1.7); spot(14, p.x, p.z, Math.atan2(viewDir.x, viewDir.z) + 0.25, 'phone', { y: TOPY, umb: 0 }); }

    // ---------- hydrangeas ----------
    const FAM = {
      blue: ['#7c98e8', '#8aa8f0', '#93b2f4', '#6f8ce0'], lblue: ['#a8c4f4', '#b8d0f6', '#9ab8ec'], violet: ['#9a84dc', '#a48ce2', '#8c78d4', '#9480d0'],
      purple: ['#b884c8', '#c690cc', '#aa74bc'], pink: ['#f0a0c0', '#f4b4cc', '#e690b4'], white: ['#f2f4f4', '#e8f0de', '#f6f4f0'],
    };
    const NEXT = { blue: 'violet', lblue: 'blue', violet: 'purple', purple: 'pink', pink: 'purple', white: 'lblue' };
    const zoneW = { lane: [['blue', 32], ['lblue', 16], ['violet', 22], ['purple', 10], ['pink', 8], ['white', 12]], court: [['pink', 24], ['white', 20], ['blue', 24], ['violet', 20], ['purple', 12]], hill: [['blue', 30], ['violet', 25], ['lblue', 14], ['purple', 12], ['pink', 11], ['white', 8]] };
    const pickFam = (z) => { const ws = zoneW[z]; let u = R() * ws.reduce((a, w) => a + w[1], 0); for (const [f, w] of ws) { u -= w; if (u <= 0) return f; } return ws[0][0]; };
    const bushes = [], grid = new Map();
    const key = (x, z) => `${Math.floor(x / 1.2)},${Math.floor(z / 1.2)}`;
    const blocked = (x, z) => {
      if (x > HALL.x - HALL.d / 2 - 1.2 && x < HALL.x + HALL.d / 2 + 2.8 && z > HALL.z - HALL.w / 2 - 1.4 && z < HALL.z + HALL.w / 2 + 1.4) return true;
      if (Math.abs(x - BELL.x) < 2.6 && Math.abs(z - BELL.z) < 2.6) return true;
      if (Math.abs(x - BASIN.x) < 1.6 && Math.abs(z - BASIN.z) < 1.5) return true;
      if (Math.hypot(x - INC.x, z - INC.z) < 2.6) return true;
      if (x > JIZO.x - 0.6 && x < JIZO.x + 1.3 && z < JIZO.z0 + 0.8 && z > JIZO.z1 - 0.8) return true;
      if (Math.abs(z - (GATE_Z - 0.3)) < 1.0 && Math.abs(x) < 19.5) return true;
      if (Math.abs(Math.abs(x) - 19) < 0.9 && z < GATE_Z && z > -62) return true;
      if (courtD(x, z) === 0 && pondD(x, z) < 0.9) return true;
      for (const p of spots) if (Math.hypot(x - p.x, z - p.z) < 1.05) return true;
      // the open gravel in front of the hall and around the walk inside the court
      if (courtD(x, z) === 0 && x > HALL.x + HALL.d / 2 && x < 1 && z > -63 && z < -51) return true;
      return false;
    };
    const addBush = (x, z, zone, s = R.range(0.8, 1.25)) => {
      if (blocked(x, z)) return false;
      const f = field.sample(x, z), minD = f.s > sTop3 ? 2.1 : z < -79.2 ? 1.45 + 0.62 * s : 1.5 + 0.6 * s;
      if (f.d < minD) return false;
      const ex = x - endP.x, ez = z - endP.z; if (Math.hypot(ex, ez) < 4.6) return false;
      const k = key(x, z); if ((grid.get(k) || 0) >= 1) return false;
      grid.set(k, 1);
      bushes.push({ x, y: groundH(x, z) - 0.05, z, s, ry: R() * TAU, fam: pickFam(zone), far: f.d > 4.6 });
      return true;
    };
    // lane: both sides, densest near the paving, thinning up the banks
    for (let i = 0; i < 2600; i++) { const s = R.range(-2, sGate - 1.2), p = flat.at(Math.max(0, s)), sd = flat.side(Math.max(0, s)), k = R.chance(0.5) ? 1 : -1, d = 1.9 + Math.pow(R(), 1.6) * 7.5; addBush(p.x + sd.x * k * d + R.range(-0.4, 0.4), p.z + sd.z * k * d + (s < 0 ? s : 0), 'lane'); }
    // court: beds along the front wall, around the pond, behind the jizō, along the walk to the steps, by the side walls
    for (let i = 0; i < 1800; i++) {
      const r = R(); let x, z;
      if (r < 0.2) { x = R.range(-18, 18); z = R.range(-38.6, -40.8); }
      else if (r < 0.45) { const a = R.range(-1.9, 1.9), rr = R.range(1.05, 1.0 + 2.6 / Math.min(POND.rx, POND.rz)); x = POND.x + Math.cos(a) * POND.rx * rr; z = POND.z + Math.sin(a) * POND.rz * rr; }
      else if (r < 0.58) { x = R.range(-6.5, -2.3); z = R.range(-61.5, -74); }
      else if (r < 0.8) { const s = R.range(sF(-73.5), sFoot), p = flat.at(s), sd = flat.side(s), k = R.chance(0.5) ? 1 : -1, d = R.range(1.9, 3.6); x = p.x + sd.x * k * d; z = p.z + sd.z * k * d; }
      else { x = (R.chance(0.5) ? 1 : -1) * R.range(16.6, 18.3); z = R.range(-40, -78); }
      addBush(x, z, 'court');
    }
    // the hydrangea slope: both sides of the steps, all the way up, and below the terrace
    for (let i = 0; i < 5200; i++) { const s = R.range(sFoot - 1, flat.length), p = flat.at(s), sd = flat.side(s), k = R.chance(0.5) ? 1 : -1, d = 1.6 + Math.pow(R(), 1.35) * 9.5; addBush(p.x + sd.x * k * d + R.range(-0.4, 0.4), p.z + sd.z * k * d + R.range(-0.4, 0.4), 'hill', R.range(0.85, 1.35)); }
    for (let i = 0; i < 400; i++) { const a = R.range(-1.2, 1.2), d = R.range(3.2, 9), dir = viewDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a); addBush(endP.x + dir.x * d, endP.z + dir.z * d, 'hill', R.range(0.9, 1.3)); }

    const leafT = hydLeafTex(R() * 1e4 | 0);
    const bf = foliage(leafT, { wind: 0.02, windH: 1.2, emissive: 0.16, alphaTest: 0.42 });
    const coreMat = stdMat({ detail: 0.5, detailScale: 6, roughness: 0.8 });
    const bv = [0, 1, 2].map(() => bushGeos(R));
    const headMat = stdMat({ map: floretTex(R() * 1e4 | 0), vertexColors: false, roughness: 0.62, detail: 0.25, detailScale: 9 });
    const hHi = headGeo(1), hLo = headGeo(0);
    const heads = { lowHi: [], lowLo: [], hiHi: [], hiLo: [] }; // (reflected low ground | up the hill) × (near | far)
    const bushL = [[[], [], []], [[], [], []]];
    const up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
    const headCol = (fam) => {
      const c = new THREE.Color(R.pick(FAM[fam]));
      if (R.chance(0.35)) c.lerp(new THREE.Color(R.pick(FAM[NEXT[fam]])), R.range(0.2, 0.6));
      if (R.chance(0.07)) c.lerp(new THREE.Color('#c8dca8'), 0.55);
      return c.multiplyScalar(R.range(0.86, 1.08));
    };
    for (const b of bushes) {
      const low = b.y < 0.6 ? 0 : 1;
      bushL[low][R.int(0, 2)].push({ x: b.x, y: b.y, z: b.z, ry: b.ry, s: b.s, sy: b.s * R.range(0.85, 1.1), color: new THREE.Color().setHSL(R.range(0.22, 0.3), 0.25, R.range(0.72, 0.9)) });
      const n = Math.round(R.range(6, 10) * b.s), list = heads[(low ? 'hi' : 'low') + (b.far ? 'Lo' : 'Hi')];
      for (let i = 0; i < n; i++) {
        const az = R() * TAU, el = R.range(0.12, 1.25);
        tmp.set(Math.cos(az) * Math.cos(el) * 0.64, 0.4 + Math.sin(el) * 0.46, Math.sin(az) * Math.cos(el) * 0.64).multiplyScalar(R.range(1.0, 1.1)).multiplyScalar(b.s).applyAxisAngle(up, b.ry);
        const hs = b.s * R.range(0.1, 0.145);
        list.push({ x: b.x + tmp.x, y: b.y + tmp.y + 0.02, z: b.z + tmp.z, ry: R() * TAU, rx: Math.cos(az) * Math.cos(el) * 0.4, rz: -Math.sin(az) * Math.cos(el) * 0.4, s: hs, color: headCol(b.fam) });
      }
    }
    for (const f of floating) heads.lowHi.push({ x: f.x, y: 0.71, z: f.z, ry: R() * TAU, s: f.s, sy: f.s * 0.55, color: headCol(R.pick(Object.keys(FAM))) });
    bushL.forEach((lists, low) => lists.forEach((l, i) => {
      if (!l.length) return;
      const c = instanced(bv[i].core, coreMat, l, { shadow: false }), lv = instanced(bv[i].leaves, bf.m, l, { depth: bf.d });
      if (low) { c.userData.noRefl = true; lv.userData.noRefl = true; }
      root.add(c, lv);
    }));
    for (const [k, list] of Object.entries(heads)) {
      if (!list.length) continue;
      const m = instanced(k.endsWith('Hi') ? hHi : hLo, headMat, list, { shadow: false });
      if (k.startsWith('hi')) m.userData.noRefl = true;
      root.add(m);
    }

    // ---------- trees: green maples over the walk, cedars and broadleaves on the hills ----------
    {
      const mapleT = mapleClumpTex(R() * 1e4 | 0, ['#5a8a34', '#6a9a3c', '#4f7e2e', '#78a844', '#629236']);
      const mf = foliage(mapleT, { wind: 0.12, windH: 7, emissive: 0.18 });
      const trunkMat = stdMat({ detail: 0.6, detailScale: 1.8, roughness: 1 });
      const mv = [0, 1, 2].map(() => mapleGeos(R, { h: R.range(6.5, 8), spread: R.range(3.0, 3.6) }));
      mv.forEach((v) => roundNormals(v.crown, 0, 0, 0.6));
      const ml = [[], [], []];
      const treeOK = (x, z, minD) => { const f = field.sample(x, z); if (f.d < minD || blocked(x, z)) return false; const ex = x - endP.x, ez = z - endP.z, ah = ex * viewDir.x + ez * viewDir.z; return !(ah > -3 && Math.abs(ex * viewSide.x + ez * viewSide.z) < ah * 1.4 + 8); };
      for (let s = 3, k = 1; s < flat.length - 6; s += R.range(5, 8), k = -k) {
        const p = flat.at(s), sd = flat.side(s), d = s > sFoot ? R.range(3.6, 5.5) : R.range(5.0, 6.6), x = p.x + sd.x * k * d, z = p.z + sd.z * k * d;
        if (courtD(x, z) === 0 && (z > -76 || blocked(x, z))) continue;
        if (!treeOK(x, z, 3.4)) continue;
        ml[R.int(0, 2)].push({ x, y: groundH(x, z) - 0.1, z, ry: R() * TAU, s: R.range(0.85, 1.05), color: new THREE.Color().setHSL(R.range(0.22, 0.28), 0.3, R.range(0.6, 0.75)) });
      }
      for (const [x, z] of [[-16.5, -42], [16.2, -50], [-16, -73], [15.5, -76.5], [7, -40.6]]) ml[R.int(0, 2)].push({ x, y: groundH(x, z) - 0.1, z, ry: R() * TAU, s: R.range(0.9, 1.1), color: new THREE.Color().setHSL(0.25, 0.3, 0.7) });
      mv.forEach((v, i) => { root.add(instanced(v.trunk, trunkMat, ml[i])); root.add(instanced(v.crown, mf.m, ml[i], { depth: mf.d })); });

      const cedarT = clumpTex(R() * 1e4 | 0, ['#25391f', '#2d4424', '#1f321c', '#36502a'], 'needle'), broadT = clumpTex(R() * 1e4 | 0, ['#3f6a2a', '#4f7c30', '#5a8a36', '#365c24']);
      const cf = foliage(cedarT, { wind: 0.08, windH: 25, emissive: 0.1 }), brf = foliage(broadT, { wind: 0.15, windH: 9, emissive: 0.1 });
      const cv = [0, 1, 2].map(() => cedarGeos(R, { h: R.range(20, 28) })); cv.forEach((v) => roundNormals(v.crown, 0, 0, 0.5));
      const brv = [0, 1].map(() => broadleafGeos(R, { h: R.range(8, 11), spread: R.range(3.5, 4.8) })); brv.forEach((v) => roundNormals(v.crown, 0, 0, 0.7));
      const cl = [[], [], []], bl = [[], []];
      for (let i = 0; i < 6000 && cl.flat().length < 560; i++) {
        let x = R.range(-130, 170), z = R.range(-250, 40);
        if (i % 2) { const s = R.range(0, flat.length), p = flat.at(s), sd = flat.side(s), k = R.chance(0.5) ? 1 : -1, d = R.range(10, 34); x = p.x + sd.x * k * d; z = p.z + sd.z * k * d; }
        const f = field.sample(x, z);
        if (f.d < 10 || courtD(x, z) < 2 || !treeOK(x, z, 10)) continue;
        const y = groundH(x, z); if (y < VALLEY + 2) continue;
        cl[R.int(0, 2)].push({ x, y: y - 0.3, z, ry: R() * TAU, s: R.range(0.8, 1.15), color: new THREE.Color().setHSL(0.26, 0.25, R.range(0.48, 0.6)) });
      }
      for (let i = 0; i < 4000 && bl.flat().length < 240; i++) {
        let x = R.range(-90, 120), z = R.range(-220, 40);
        if (i % 3 === 0) { const s = R.range(0, flat.length), p = flat.at(s), sd = flat.side(s), k = R.chance(0.5) ? 1 : -1, d = R.range(8, 20); x = p.x + sd.x * k * d; z = p.z + sd.z * k * d; }
        const f = field.sample(x, z);
        if (f.d < 7 || courtD(x, z) < 1.5 || !treeOK(x, z, 7)) continue;
        const y = groundH(x, z); if (y < VALLEY + 2) continue;
        bl[R.int(0, 1)].push({ x, y: y - 0.2, z, ry: R() * TAU, s: R.range(0.85, 1.3), color: new THREE.Color().setHSL(R.range(0.22, 0.3), 0.35, R.range(0.5, 0.62)) });
      }
      // an old camphor tree by the bell tower
      bl[0].push({ x: 16.4, y: -0.1, z: -55.5, ry: 1.2, s: 1.6, color: new THREE.Color('#9aa880') });
      cv.forEach((v, i) => { const a = instanced(v.trunk, trunkMat, cl[i]), b = instanced(v.crown, cf.m, cl[i], { depth: cf.d }); a.userData.noRefl = b.userData.noRefl = true; root.add(a, b); });
      brv.forEach((v, i) => { root.add(instanced(v.trunk, trunkMat, bl[i])); root.add(instanced(v.crown, brf.m, bl[i], { depth: brf.d })); });

      // ferns along the edges, mossy rocks on the slopes
      const fernG = crossQuads(1.2, 0.85, 3, -0.06); roundNormals(fernG, 0, 0, 1.2);
      const ff = foliage(fernTex(R() * 1e4 | 0), { wind: 0.05, windH: 1, emissive: 0.14, shadow: false });
      const ferns = [];
      for (let i = 0; i < 5000 && ferns.length < 900; i++) {
        const s = R.range(0, flat.length), p = flat.at(s), sd = flat.side(s), k = R.chance(0.5) ? 1 : -1, d = R.range(1.35, 12), x = p.x + sd.x * k * d, z = p.z + sd.z * k * d;
        const f = field.sample(x, z); if (f.d < (z < -79.2 ? 1.38 : 1.6) || blocked(x, z) || (courtD(x, z) === 0 && z > -76)) continue;
        if (Math.hypot(x - endP.x, z - endP.z) < 4.2) continue;
        ferns.push({ x, y: groundH(x, z) - 0.03, z, ry: R() * TAU, s: R.range(0.6, 1.2), color: new THREE.Color().setHSL(R.range(0.2, 0.28), 0.45, R.range(0.42, 0.6)) });
      }
      root.add(instanced(fernG, ff.m, ferns, { shadow: false }));
      const rk = rockGeo(R, { r: 1, flat: 0.6 }), rocks = [];
      for (let i = 0; i < 300 && rocks.length < 90; i++) { const s = R.range(sFoot, flat.length), p = flat.at(s), sd = flat.side(s), k = R.chance(0.5) ? 1 : -1, d = R.range(1.9, 10), x = p.x + sd.x * k * d, z = p.z + sd.z * k * d; if (Math.hypot(x - endP.x, z - endP.z) < 4.5) continue; rocks.push({ x, y: groundH(x, z) - 0.15, z, ry: R() * TAU, s: R.range(0.3, 0.8), color: new THREE.Color().setHSL(0.2, 0.18, R.range(0.36, 0.48)) }); }
      const rm = instanced(rk, stdMat({ detail: 0.8, detailScale: 2, vertexColors: false, color: '#ffffff' }), rocks); rm.userData.noRefl = true; root.add(rm);
      // a few more jizō watching from among the flowers on the slope
      const jg = jizoGeo(R, { h: 0.7 }), jl = [];
      for (let i = 0; i < 6; i++) { const s = lerp(FL[0].s0 + 3, FL[2].s1 - 2, i / 5) + R.range(-1, 1), p = flat.at(s), sd = flat.side(s), t = flat.tangent(s), k = i % 2 ? 1 : -1, x = p.x + sd.x * k * 1.68, z = p.z + sd.z * k * 1.68; jl.push({ x, y: groundH(x, z) + 0.02, z, ry: Math.atan2(-sd.x * k, -sd.z * k) + R.range(-0.2, 0.2), s: 1 }); }
      const jm = instanced(jg, stdMat({ detail: 0.6, detailScale: 5, roughness: 0.85 }), jl); jm.userData.noRefl = true; root.add(jm);
    }

    // ---------- the terrace: a small pavilion, a bench, a railing ----------
    {
      const ab = new Builder(), wood = '#4e3a2a', ry = Math.atan2(viewDir.x, viewDir.z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) ab.add(cylB(0.1, 0.11, 2.6, 8), wood, [sx * 1.3, 0, sz * 1.3]);
      for (const k of [-1, 1]) { ab.add(boxB(2.8, 0.14, 0.14), wood, [0, 2.5, k * 1.3]); ab.add(boxB(0.14, 0.14, 2.8), wood, [k * 1.3, 2.5, 0]); }
      roofInto(ab, { y: 2.62, w: 2.6, d: 2.6, pitch: 0.8, over: 0.75, thick: 0.14, color: '#3f444a', bend: 0.03 });
      ab.add(boxB(2.4, 0.08, 0.45), '#6a4c34', [0, 0.45, -0.95]); for (const k of [-1, 1]) ab.add(boxB(0.08, 0.45, 0.4), wood, [k * 1.05, 0, -0.95]);
      ab.add(boxB(3.0, 0.1, 3.0), '#77736b', [0, -0.06, 0]);
      const m = new THREE.Mesh(ab.build(), stdMat({ detail: 0.35, detailScale: 2.5, roughness: 0.75, side: THREE.DoubleSide })); m.position.set(pavP.x, TOPY, pavP.z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; root.add(m);
      // railing along the edge of the terrace
      const rb = new Builder(), c0 = endP.clone().addScaledVector(viewDir, 2.5);
      for (let u = -4.6; u <= 4.61; u += 1.15) rb.add(boxB(0.1, 1.0, 0.1), wood, [c0.x + viewSide.x * u, TOPY - 0.2, c0.z + viewSide.z * u]);
      for (const y of [0.45, 0.85]) { const g = new THREE.BoxGeometry(9.3, 0.07, 0.06); g.rotateY(ry); rb.add(g, '#5a4432', [c0.x, TOPY + y - 0.03, c0.z]); }
      const rm = new THREE.Mesh(rb.build(), stdMat({ roughness: 0.8, detail: 0.3, detailScale: 3 })); rm.castShadow = true; rm.userData.noRefl = true; root.add(rm);
    }

    // ---------- the town in the valley, flooded rice fields, hills beyond (only drawn once the view opens) ----------
    const town = new THREE.Group(); root.add(town);
    {
      const hv = [0, 1, 2, 3, 4].map((k) => houseGeo(R, { w: R.range(6, 10), d: R.range(7, 11), h: 3, floors: R.int(1, 2), wall: R.pick(['#f0ece2', '#e2dccf', '#d4ccbc', '#c4c0b8']), roof: ['#2e3338', '#3a3d42', '#4a3a30', '#2e3a4a', '#3a3430'][k] }));
      const lists = [[], [], [], [], []], paddy = new Builder(), ry0 = Math.atan2(viewDir.x, viewDir.z);
      for (let i = 0; i < 2600; i++) {
        const ah = R.range(45, 460), la = R.range(-1, 1) * (ah * 0.85 + 15);
        const x = endP.x + viewDir.x * ah + viewSide.x * la, z = endP.z + viewDir.z * ah + viewSide.z * la;
        if (x > -140 && x < 180 && z > -260 && z < 44 && groundH(x, z) > VALLEY + 0.3) continue;
        const town = Math.exp(-Math.pow((la - 40) / 140, 2)) * (ah < 300 ? 1 : 0.5);
        if (R() < town) { if (lists.flat().length < 700) lists[R.int(0, 4)].push({ x, y: VALLEY, z, ry: ry0 + (R.chance(0.5) ? 0 : Math.PI / 2) + R.range(-0.05, 0.05), s: R.range(0.9, 1.15) }); }
        else if (ah > 90 && paddy.parts.length < 160) {
          const w = R.range(14, 28), d = R.range(9, 16), c = new THREE.Color('#8c9898').lerp(new THREE.Color('#5a7a48'), R.range(0, 0.6));
          paddy.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), c.getHex(), [x, VALLEY + 0.02, z], [0, ry0, 0]);
          paddy.add(boxB(w + 0.8, 0.25, 0.8), '#4a5a3a', [x, VALLEY - 0.1, z], [0, ry0, 0]);
        }
      }
      const hm = stdMat({ detail: 0.3, detailScale: 0.5, side: THREE.DoubleSide });
      lists.forEach((l, i) => { if (!l.length) return; const m = instanced(hv[i], hm, l, { shadow: false, receive: false }); m.userData.noRefl = true; town.add(m); });
      const pm = new THREE.Mesh(paddy.build(), stdMat({ roughness: 0.15, metalness: 0.1, emissive: new THREE.Color('#26302e') })); pm.userData.noRefl = true; town.add(pm);
      const rd = ridges({ cx: endP.x, cz: endP.z, dir: Math.atan2(viewDir.x, -viewDir.z), spread: Math.PI * 1.1, base: VALLEY - 10, seed: R() * 10, layers: [
        { dist: 520, h: 90, freq: 5, top: '#7e8a86', bot: '#a4acaa', mist: 0.7 },
        { dist: 800, h: 150, freq: 4, top: '#949e9c', bot: '#b2b8b6', mist: 0.8 },
      ] });
      rd.userData.noRefl = true; root.add(rd);
      const ct = cloudTex(R() * 100 | 0);
      const ms = mistSheets([
        { x: endP.x + viewDir.x * 160, y: VALLEY + 14, z: endP.z + viewDir.z * 160, w: 600, d: 300, o: 0.16 },
        { x: endP.x + viewDir.x * 320 + viewSide.x * 80, y: VALLEY + 30, z: endP.z + viewDir.z * 320 + viewSide.z * 80, w: 700, d: 400, o: 0.2, r: 1 },
        { x: -30, y: 26, z: -90, w: 260, d: 220, o: 0.1, r: 2 },
        { x: 40, y: 34, z: -20, w: 260, d: 200, o: 0.1, r: 0.6 },
      ], ct, '#d8dcdc');
      root.add(ms);
    }

    // ---------- people ----------
    const P = (o) => personParts(rng(R() * 1e6 | 0), o);
    const raincoat = (() => { const o = outfit(rng(R() * 1e6 | 0), 'hoodie'); o.top = '#f2c820'; o.sleeve = '#f2c820'; o.h = 1.12; o.acc = { ...o.acc, backpack: null, headphones: null, hat: 'bucket', hatCol: '#f2c820' }; o.shoes = 'boots'; o.shoeCol = '#e83a2a'; return o; })();
    const crowd = new Crowd([
      P({ outfit: 'casual', arms: ['phone', 'umbrella'] }),            // 0 photographs the hedge with a phone
      P({ outfit: 'elder', arms: ['down', 'umbrella'] }), P({ outfit: 'elder', arms: ['pocket', 'down'] }), // 1, 2 old couple under one umbrella
      P({ outfit: 'samue', tool: 'broom', arms: ['hold', 'hold'], split: 'arms' }), // 3 sweeping the veranda
      P({ outfit: 'kimono', arms: ['photo', 'photo'], split: 'right' }), P({ outfit: 'casual', arms: ['down', 'umbrella'] }), // 4, 5 at the flower basin
      P({ outfit: 'coat', arms: ['pray', 'pray'] }), P({ outfit: 'office', arms: ['pray', 'pray'] }), // 6, 7 praying at the hall
      P({ outfit: 'elder', arms: ['down', 'umbrella'] }),                // 8 by the jizō
      P({ outfit: raincoat, arms: ['down', 'down'] }), P({ outfit: 'trench', arms: ['down', 'umbrella'] }), // 9, 10 child and parent at the pond
      P({ outfit: 'hoodie', arms: ['pocket', 'umbrella'] }),             // 11 resting on the first landing
      P({ outfit: 'elder', pose: 'sit' }), P({ outfit: 'elder', pose: 'sit' }), // 12, 13 in the pavilion
      P({ outfit: 'coat', arms: ['phone', 'umbrella'] }),                // 14 at the railing
    ], stdMat({ roughness: 0.8 }));
    const umbSpots = []; // umbrellas held by the people who stand still
    for (const p of spots) {
      const y = p.y ?? groundH(p.x, p.z) - 0.02; crowd.add(p.vi, { x: p.x, y, z: p.z, ry: p.ry }, p.beh, p.extra || {});
      if (p.umb !== undefined) umbSpots.push({ x: p.x, y, z: p.z, ry: p.ry, u: p.umb, s: p.us || 1 });
    }
    root.add(crowd.finish());
    const umbCols = [{ color: '#dfe8ec', clear: true }, { color: '#24305a' }, { color: '#1a1a1e' }, { color: '#c8b89a' }, { color: '#8a2030' }, { color: '#e8c020' }];
    const umbGeos = umbCols.map((o) => umbrellaGeo(o));
    const umbMats = umbCols.map((o) => o.clear ? stdMat({ transparent: true, opacity: 0.42, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }) : stdMat({ roughness: 0.32, side: THREE.DoubleSide }));
    const o3 = new THREE.Object3D();
    const umbPose = (x, y, z, ry, s = 1) => {
      // the umbrella is held in the right hand, a little forward, tipped back over the head
      const lx = 0.2 * s, lz = 0.26 * s;
      o3.position.set(x + Math.cos(ry) * lx + Math.sin(ry) * lz, y + 1.12 * s, z - Math.sin(ry) * lx + Math.cos(ry) * lz);
      o3.rotation.set(0.12, ry, -0.08, 'YXZ'); o3.scale.setScalar(s); o3.updateMatrix(); return o3.matrix;
    };
    umbCols.forEach((_, i) => {
      const l = umbSpots.filter((u) => u.u === i); if (!l.length) return;
      const m = new THREE.InstancedMesh(umbGeos[i], umbMats[i], l.length); l.forEach((u, j) => m.setMatrixAt(j, umbPose(u.x, u.y, u.z, u.ry, u.s))); m.castShadow = !umbCols[i].clear; root.add(m);
    });

    // walkers coming down from the terrace to the lane, keeping to their left
    const WST = [
      { outfit: 'casual', arms: ['down', 'umbrella'] }, { outfit: 'coat', arms: ['bag', 'umbrella'] }, { outfit: 'office', arms: ['down', 'umbrella'] }, { outfit: 'elder', arms: ['down', 'umbrella'] },
      { outfit: 'trench', arms: ['pocket', 'umbrella'] }, { outfit: 'kimono', arms: ['down', 'umbrella'] }, { outfit: 'hoodie', arms: ['phone', 'umbrella'], headPitch: 0.35 }, { outfit: 'sailor', arms: ['down', 'umbrella'] },
    ];
    const seedP = R() * 1e5 | 0;
    const wGeos = WST.map((st, i) => { const o = outfit(rng(seedP + i), st.outfit); return [-1, 0, 1].map((sd) => personGeo(rng(seedP + i), { ...st, outfit: o, pose: sd })); });
    const NW = 8, wMat = stdMat({ roughness: 0.8 });
    const wMeshes = wGeos.map((ps) => ps.map((g) => { const m = new THREE.InstancedMesh(g, wMat, NW); m.count = 0; m.frustumCulled = false; m.castShadow = true; root.add(m); return m; }));
    const wUmb = umbGeos.map((g, i) => { const m = new THREE.InstancedMesh(g, umbMats[i], 16); m.count = 0; m.frustumCulled = false; root.add(m); return m; });
    const SPAN = flat.length + 40, walkers = [];
    for (let i = 0; i < 17; i++) walkers.push({ u0: R() * SPAN, v: R.range(0.75, 1.0), b: R.int(0, WST.length - 1), u: R.int(0, umbCols.length - 1), ph: R() * 10, off: R.range(0.85, 1.05) });

    // ---------- rain ----------
    const rain = particleField({ count: 6500, box: [24, 14, 24], kind: 'rain', color: '#d0d8e0', size: 0.009, intensity: 1.15, fall: 7.5, drift: 0.25, seed: R() * 1e4 | 0, opacity: 0.55 });
    root.add(rain);

    // ---------- camera ----------
    const keys = [[0, 0], [10, 2.6], [66, s3(-30)], [80, s3(-40)], [96, s3(-48.6)], [112, s3(-49.4)], [128, s3(-57)], [146, s3(-65)], [166, s3(-71)], [182, s3(-78.6)],
      [206, s3(-93.6)], [214, s3(-95)], [238, s3(-109.6)], [244, s3(-111)], [266, s3(-125.6)], [286, L - 1.3], [300, L - 1.0]];
    const viewAt = endP.clone().addScaledVector(viewDir, 140).setY(VALLEY + 6);
    const looks = [
      { t0: 2, t1: 20, at: [2.8, 0.9, 3], w: 0.35, ease: 6 },
      { t0: 26, t1: 42, at: [-2.6, 1.0, -13], w: 0.4, ease: 6 },
      { t0: 50, t1: 70, at: [0, 3.1, GATE_Z], w: 0.55, ease: 7 },
      { t0: 74, t1: 90, at: [BELL.x, 3.2, BELL.z], w: 0.45, ease: 6 },
      { t0: 90, t1: 116, at: [BASIN.x, 0.72, BASIN.z], w: 0.85, ease: 7 },
      { t0: 116, t1: 138, at: [HALL.x + 4, 2.4, HALL.z], w: 0.7, ease: 7 },
      { t0: 138, t1: 156, at: [JIZO.x, 0.55, -67.4], w: 0.75, ease: 6 },
      { t0: 154, t1: 176, at: [POND.x - 1.5, 0, POND.z - 1.5], w: 0.65, ease: 7 },
      { t0: 178, t1: 196, at: [0, TOPY + 3, -127], w: 0.3, ease: 6 },
      { t0: 204, t1: 218, at: [6, 6.2, -97], w: 0.6, ease: 5 },
      { t0: 236, t1: 248, at: [-7, 11.2, -111], w: 0.55, ease: 5 },
      { t0: 262, t1: 305, at: () => viewAt, w: 0.92, ease: 12 },
    ];
    const rig = new Rig(path, keys, looks, { height: 1.58, ahead: 6, pitch: -0.012, wander: 0.8, fov: [[0, 50], [262, 50], [290, 55], [300, 55]] });

    const o = new THREE.Object3D(), fwd = new THREE.Vector3();
    let camY = 0;
    return {
      root, fx: [rain], glow: null, shadows: false,
      update(t, dt, cam) {
        const s = rig.apply(cam, t); camY = cam.position.y;
        town.visible = camY > 9;
        crowd.update(t, cam, 80);
        // pinwheels turning in the gusts
        pinwheels.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, -Math.PI / 2, t * p.sp * (0.7 + 0.5 * Math.sin(t * 0.37 + p.ph)) + p.ph); o.scale.setScalar(1); o.updateMatrix(); pinMesh.setMatrixAt(i, o.matrix); });
        pinMesh.instanceMatrix.needsUpdate = true;
        kois.forEach((k, i) => { const a = k.ph + t * k.sp, x = POND.x + Math.cos(a) * k.r * POND.rx * 0.8, z = POND.z + Math.sin(a) * k.r * POND.rz * 0.8; o.position.set(x, -k.d, z); o.rotation.set(0, Math.atan2(-Math.sin(a) * Math.sign(k.sp) * POND.rx, Math.cos(a) * Math.sign(k.sp) * POND.rz) + Math.sin(t * 2 + k.wob) * 0.15, 0); o.scale.setScalar(k.s); o.updateMatrix(); koiMesh.setMatrixAt(i, o.matrix); });
        koiMesh.instanceMatrix.needsUpdate = true;
        smoke.forEach((sp) => { const u = (t * 0.12 + sp.userData.ph) % 1; sp.position.set(INC.x + sp.userData.dx * u + u * 0.5, 1.3 + u * 3.2, INC.z + Math.sin(u * 5 + sp.userData.ph * 9) * 0.25); sp.scale.setScalar(0.35 + u * 1.8); sp.material.opacity = Math.sin(u * Math.PI) * 0.22; });
        // walkers: each cycle starts on the terrace; cycles that would start after we get there are skipped
        const cnt = wMeshes.map((ps) => ps.map(() => 0)), uc = wUmb.map(() => 0), lenF = flat.length;
        for (const w of walkers) {
          const u = (w.u0 + w.v * t) % SPAN, sw = lenF - 0.5 - u;
          if (sw < -3 || t - u / w.v > 236) continue;
          const sc = Math.max(0, sw), p = flat.at(Math.min(lenF, sc)), tg = flat.tangent(Math.min(lenF, sc)), sd = flat.side(Math.min(lenF, sc));
          const off = sc > sFoot && sc < FL[2].s1 + 0.5 ? 0.72 : w.off, x = p.x + sd.x * off + (sw < 0 ? -tg.x * sw : 0), z = p.z + sd.z * off + (sw < 0 ? -tg.z * sw : 0);
          if (Math.abs(x - cam.position.x) + Math.abs(z - cam.position.z) > 70) continue;
          const ph = w.v * t * 1.8 + w.ph, pose = [0, 1, 2, 1][Math.floor(ph * 2) % 4], bob = Math.abs(Math.sin(ph * Math.PI)) * 0.022, y = floorY(sc) + 0.03 + bob, ry = Math.atan2(-tg.x, -tg.z);
          const m = wMeshes[w.b][pose]; if (cnt[w.b][pose] >= NW) continue;
          o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.setScalar(1); o.updateMatrix(); m.setMatrixAt(cnt[w.b][pose]++, o.matrix);
          if (uc[w.u] < 16) wUmb[w.u].setMatrixAt(uc[w.u]++, umbPose(x, y, z, ry));
        }
        wMeshes.forEach((ps, i) => ps.forEach((m, j) => { m.count = cnt[i][j]; m.instanceMatrix.needsUpdate = true; }));
        wUmb.forEach((m, i) => { m.count = uc[i]; m.instanceMatrix.needsUpdate = true; });
        const near = {
          basin: clamp(1 - cam.position.distanceTo(new THREE.Vector3(BASIN.x, 1, BASIN.z)) / 9, 0, 1),
          pond: clamp(1 - Math.hypot(cam.position.x - POND.x, cam.position.z - POND.z) / 16, 0, 1),
          hall: clamp(1 - Math.hypot(cam.position.x - HALL.x, cam.position.z - HALL.z) / 22, 0, 1),
          top: smooth(L - 30, L - 8, s),
        };
        return { speed: rig.speed, near, rain: 1, stairs: camY > 0.3 && s < sTop3 };
      },
      env(t) {
        const k = smooth(248, 282, t);
        return {
          sky: { top: '#7c868e', hor: '#b7bfbf', bot: '#a6aeac', sunDir, sunCol: '#e8e6e0', sunGlow: 0, halo: 0, cloud: 1.0, cloudCol: '#8a9194', cloudLit: '#b3b9ba', cloudH: 1.4, haze: 1.0 },
          fog: { color: '#a6aeac', density: lerp(0.016, 0.0042, k) },
          hemi: { sky: '#d2d8dc', ground: '#6a7058', i: 3.4 },
          sun: { dir: sunDir, color: '#eceef0', i: 2.3, range: 30 },
          exposure: 1.32, bloom: 0.22, thresh: 1.2, rays: 0, sat: 1.1, contrast: 1.05, tint: [0.98, 1.0, 1.02], lift: [0.01, 0.012, 0.015], vign: 0.42,
          shTint: [0.96, 1.0, 1.04], hiTint: [1.0, 1.0, 0.99],
          refl: camY < 7 ? { y: 0 } : null, rain: 1, wind: 0.35,
        };
      },
    };
  },
};
