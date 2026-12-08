// 1 · 鴎浜漁港 – a small fishing harbour in the morning: the boats are back, the catch is sorted in the market hall,
// big-catch flags hang slack, gulls circle and sit on every post. Along the quay past the moored boats, then out on
// the breakwater between tetrapods and the swell, anglers and harbour cats, to the red lighthouse at its tip;
// out at sea a rock with a little torii, and a boat leaves the harbour.
import * as THREE from 'three';
import { rng, Path, heightMesh, Builder, boxB, cylB, clamp, smooth, fbm, lerp, TAU, mergeGeometries, roundNormals } from '../util.js';
import { stdMat } from '../mats.js';
import { Rig } from '../camera.js';
import { instanced, toriiGeo, houseGeo, broadleafGeos, cedarGeos, shimenawaGeo, roofInto, crossQuads, COL } from '../props.js';
import { foliage, rockGeo, ridges, mistSheets, cloudTex } from '../scenery.js';
import { clumpTex, canvas, toTex, GOTHIC, MINCHO, htext, vtext } from '../textures.js';
import { particleField } from '../fx.js';
import { personParts, outfit, Crowd } from '../people.js';

const QY = 1.4;   // quay top above the water
const BY = 2.6;   // breakwater walkway
const BX = -56;   // breakwater centre line (x)
const BZ1 = -116; // breakwater tip

// ---------------------------------------------------------------- textures
// big-catch flag (tairyō-bata): bright bands, a rising sun, the words 大漁 and a boat name
function flagTex(seed, name) {
  const R = rng(seed), [c, x] = canvas(256, 160);
  const pal = R.pick([['#1a5ab8', '#f4f0e6', '#e8282a', '#f2c81a'], ['#e8282a', '#f4f0e6', '#1a5ab8', '#2a9a4a'], ['#f2c81a', '#e8282a', '#1a3a8a', '#f4f0e6'], ['#2a9a4a', '#f2c81a', '#e8282a', '#f4f0e6']]);
  x.fillStyle = pal[0]; x.fillRect(0, 0, 256, 160);
  // sun rays from the left corner
  x.save(); x.translate(40, 120);
  for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? pal[1] : pal[0]; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 320, -Math.PI / 2 + i * 0.16, -Math.PI / 2 + (i + 1) * 0.16); x.fill(); }
  x.fillStyle = pal[2]; x.beginPath(); x.arc(0, 0, 34, 0, TAU); x.fill(); x.restore();
  // waves along the bottom
  x.fillStyle = pal[3];
  for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(i * 32, 168, 30, Math.PI, 0); x.fill(); }
  x.fillStyle = '#ffffff'; x.strokeStyle = '#111'; x.lineWidth = 6;
  x.font = `900 62px ${MINCHO}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.strokeText('大漁', 168, 62); x.fillText('大漁', 168, 62);
  x.fillStyle = '#111'; htext(x, name, 168, 118, 150, 26, GOTHIC, '900');
  return toTex(c);
}
// boat name painted on the bow (transparent background)
function nameTex(name) {
  const [c, x] = canvas(256, 64);
  x.fillStyle = '#16181c'; htext(x, name, 128, 34, 240, 46, GOTHIC, '900');
  return toTex(c);
}
// fishing net mesh on a transparent card
function netTex(col = 'rgba(30,60,50,0.95)') {
  const [c, x] = canvas(128, 128);
  x.strokeStyle = col; x.lineWidth = 1.4;
  for (let i = -128; i < 256; i += 10) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 128, 128); x.stroke(); x.beginPath(); x.moveTo(i + 128, 0); x.lineTo(i, 128); x.stroke(); }
  const t = toTex(c, { repeat: true }); return t;
}
// streaky sea foam
function foamTex(seed) {
  const R = rng(seed), [c, x] = canvas(256, 128);
  const img = x.createImageData(256, 128), o = R() * 50;
  for (let j = 0; j < 128; j++) for (let i = 0; i < 256; i++) {
    const u = i / 256, v = j / 128, edge = Math.min(1, Math.min(u, 1 - u) * 6) * Math.min(1, Math.min(v, 1 - v) * 5);
    const n = fbm(u * 14 + o, v * 5, 4), n2 = fbm(u * 40 + o, v * 16, 3);
    const a = Math.max(0, n * 0.9 + n2 * 0.5 - 0.62) * 3.2 * edge;
    const k = (j * 256 + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.min(255, a * 255);
  }
  x.putImageData(img, 0, 0);
  return toTex(c, { srgb: false });
}
function signBoard(text, { w = 512, h = 96, bg = '#f4f0e6', fg = '#1a3a6a' } = {}) {
  const [c, x] = canvas(w, h); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; htext(x, text, w / 2, h / 2 + 2, w * 0.9, h * 0.7, GOTHIC, '900');
  x.strokeStyle = fg; x.lineWidth = 4; x.strokeRect(5, 5, w - 10, h - 10); return toTex(c);
}

// ---------------------------------------------------------------- geometry
// hull lofted from sections; bow towards +z, origin on the waterline amidships. Colour bands as separate strips.
function hullInto(b, { L = 14, B = 3.6, F = 1.0, T = 0.8, accent = '#1a4a9a', anti = '#8a2a22' }) {
  const N = 22, bands = [[0, 1, accent], [1, 2, '#f2f0ea'], [2, 3, '#26282c'], [3, 4, anti], [4, 5, anti]];
  const sec = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, z = (u - 0.5) * L;
    const hb = B / 2 * (u < 0.55 ? 0.84 + 0.16 * Math.sin(u / 0.55 * Math.PI / 2) : Math.pow(Math.max(0, Math.cos((u - 0.55) / 0.45 * Math.PI / 2)), 0.75));
    const top = F + 0.75 * Math.pow(smooth(0.55, 1, u), 2) + 0.1 * (1 - smooth(0, 0.15, u));
    const bot = -T * (u < 0.8 ? 1 : 1 - (u - 0.8) / 0.2 * 0.75);
    const p = [[hb, top], [hb * 0.995, top - 0.22], [hb * 0.98, 0.04], [hb * 0.975, -0.04], [hb * 0.72, bot * 0.75], [0, bot]];
    sec.push({ z, p });
  }
  const pos = [], col = [], c = new THREE.Color();
  const quad = (a, bb, cc, d, color) => { c.set(color); for (const v of [a, bb, cc, a, cc, d]) { pos.push(...v); col.push(c.r, c.g, c.b); } };
  for (let i = 0; i < N; i++) for (const sd of [-1, 1]) for (const [k0, k1, color] of bands) {
    const A = sec[i], Bs = sec[i + 1];
    const v = (S, k) => [sd * S.p[k][0], S.p[k][1], S.z];
    if (sd > 0) quad(v(A, k0), v(A, k1), v(Bs, k1), v(Bs, k0), color); else quad(v(A, k0), v(Bs, k0), v(Bs, k1), v(A, k1), color);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  b.add(g, '#fff', [0, 0, 0], [0, 0, 0], [1, 1, 1], { keepColor: true });
  // transom and deck
  const S0 = sec[0], hb0 = S0.p[0][0];
  b.add(new THREE.PlaneGeometry(hb0 * 2, S0.p[0][1] + T * 0.6), '#f2f0ea', [0, (S0.p[0][1] - T * 0.6) / 2, S0.z], [0, Math.PI, 0]);
  b.add(boxB(hb0 * 2.02, 0.2, 0.06), accent, [0, S0.p[0][1] - 0.2, S0.z - 0.03]);
  const deckY = F - 0.45;
  const sh = new THREE.Shape(); sec.forEach((S, i) => { const x = S.p[0][0] * 0.97; if (i === 0) sh.moveTo(x, S.z); else sh.lineTo(x, S.z); });
  for (let i = N; i >= 0; i--) sh.lineTo(-sec[i].p[0][0] * 0.97, sec[i].z);
  const dg = new THREE.ShapeGeometry(sh); dg.rotateX(Math.PI / 2); dg.scale(1, 1, -1);
  b.add(dg, '#58706a', [0, deckY, 0]);
  return { deckY, sec };
}

function boatGeo(R, { L = 14, B = 3.6, kind = 'trawl', accent = '#1a4a9a', name = '', flags = 0 } = {}) {
  const b = new Builder(), F = 1.0 + L * 0.015;
  const { deckY, sec } = hullInto(b, { L, B, F, accent, anti: R.pick(['#8a2a22', '#2a5a3a', '#7a2a2a']) });
  // wheelhouse amidships-aft
  const cz = -L * R.range(0.08, 0.2), cw = B * 0.62, cd = L * 0.2, ch = 1.9;
  b.add(boxB(cw, ch, cd), '#f4f2ec', [0, deckY, cz]);
  b.add(boxB(cw + 0.04, 0.55, cd + 0.04), '#1e262c', [0, deckY + ch - 0.85, cz]);                // window band
  for (let i = -1; i <= 1; i++) b.add(boxB(0.06, 0.56, 0.02), '#f4f2ec', [i * cw / 3, deckY + ch - 0.85, cz + cd / 2 + 0.02]);
  b.add(boxB(cw + 0.3, 0.1, cd + 0.4), '#e8e6e0', [0, deckY + ch, cz]);                            // roof
  b.add(boxB(cw * 0.5, 0.06, 0.4), '#2a2c30', [0, deckY + ch - 0.32, cz + cd / 2 + 0.2], [0.3, 0, 0]); // visor
  // mast on the roof: radar, lamps, antennas, a horn
  const my = deckY + ch + 0.1;
  b.add(cylB(0.06, 0.08, 3.4, 8), '#e8e6e0', [0, my, cz - cd * 0.2]);
  b.add(boxB(1.4, 0.08, 0.12), '#e8e6e0', [0, my + 2.2, cz - cd * 0.2]);
  b.add(boxB(1.2, 0.08, 0.16), '#f4f2ec', [0, my + 2.9, cz - cd * 0.2]); // radar bar
  b.add(cylB(0.12, 0.12, 0.25, 8), '#f4f2ec', [0, my + 2.7, cz - cd * 0.2]);
  for (const k of [-1, 1]) { b.add(cylB(0.015, 0.02, 2.6, 4), '#d8d8d8', [k * 0.4, my, cz + cd * 0.3]); b.add(new THREE.SphereGeometry(0.07, 6, 4), k > 0 ? '#2a8a3a' : '#c8281e', [k * 0.65, my + 2.25, cz - cd * 0.2]); }
  b.add(new THREE.ConeGeometry(0.12, 0.35, 8, 1, true), '#e8e6e0', [0.3, my + 0.2, cz + cd * 0.3], [Math.PI / 2, 0, 0]);
  // gunwale rail, bitts and tyres as fenders
  for (const S of sec) if (S.p[0][0] > 0.3) for (const k of [-1, 1]) b.add(cylB(0.03, 0.03, 0.35, 4), '#c8c8c4', [k * S.p[0][0] * 0.96, S.p[0][1], S.z]);
  for (const zz of [-0.35, -0.1, 0.15]) for (const k of [-1, 1]) {
    const S = sec[Math.round((zz + 0.5) * (sec.length - 1))];
    b.add(new THREE.TorusGeometry(0.28, 0.1, 6, 10), '#1a1a1a', [k * (S.p[1][0] + 0.12), S.p[1][1] - 0.15, S.z], [0, Math.PI / 2, 0]);
  }
  for (const zz of [-0.45, 0.35]) { const S = sec[Math.round((zz + 0.5) * (sec.length - 1))]; b.add(cylB(0.1, 0.12, 0.45, 8), '#2a2c30', [0, deckY, S.z]); }
  if (kind === 'squid') {
    // the line of big lamp bulbs from bow to stern
    const zA = -L * 0.45, zB = L * 0.42, h = deckY + 2.6;
    b.add(cylB(0.05, 0.06, 2.8, 6), '#e8e6e0', [0, deckY, zB]); b.add(cylB(0.05, 0.06, 2.8, 6), '#e8e6e0', [0, deckY, zA]);
    const wire = new THREE.CylinderGeometry(0.012, 0.012, zB - zA, 3); wire.rotateX(Math.PI / 2); b.add(wire, '#222', [0, h + 0.15, (zA + zB) / 2]);
    for (let z = zA + 0.6; z < zB - 0.4; z += 0.75) { if (Math.abs(z - cz) < cd * 0.6) continue; b.add(cylB(0.06, 0.06, 0.16, 6), '#3a3a3a', [0, h - 0.02, z]); b.add(new THREE.SphereGeometry(0.17, 10, 8), '#f0efe8', [0, h - 0.18, z], [0, 0, 0], [1, 1.25, 1]); }
    // reels along the rail
    for (let i = 0; i < 6; i++) for (const k of [-1, 1]) { const S = sec[4 + i * 2]; b.add(boxB(0.25, 0.35, 0.3), '#3a5a8a', [k * S.p[0][0] * 0.85, S.p[0][1] - 0.05, S.z]); }
  } else {
    // a net drum aft and a pile of net with floats
    b.add(new THREE.CylinderGeometry(0.55, 0.55, B * 0.55, 14).rotateZ(Math.PI / 2), '#2a6a5a', [0, deckY + 0.75, -L * 0.38]);
    for (const k of [-1, 1]) b.add(boxB(0.12, 1.2, 0.3), '#e8e6e0', [k * B * 0.3, deckY, -L * 0.38]);
    for (let i = 0; i < 9; i++) b.add(new THREE.SphereGeometry(R.range(0.35, 0.6), 8, 6), R.pick(['#2a5a4a', '#1e4a5a', '#3a6a3a']), [R.range(-0.5, 0.5), deckY + 0.15, L * R.range(0.12, 0.3)], [0, 0, 0], [1.4, 0.55, 1.2]);
    for (let i = 0; i < 7; i++) b.add(new THREE.SphereGeometry(0.13, 8, 6), '#e86a1a', [R.range(-0.7, 0.7), deckY + 0.45, L * R.range(0.1, 0.3)]);
    // a small crane boom
    const bm = cylB(0.05, 0.07, 3.6, 6); bm.rotateZ(-0.9); b.add(bm, '#e8e6e0', [0.2, deckY + 0.4, cz + cd / 2 + 0.6]);
  }
  // fish boxes on deck
  for (let i = 0; i < R.int(2, 6); i++) b.add(boxB(0.6, 0.28, 0.4), R.pick(['#2a6ab8', '#e8c41a', '#f0eee8']), [R.range(-B * 0.25, B * 0.25), deckY + (i > 3 ? 0.28 : 0), cz + cd / 2 + R.range(0.5, 1.6)], [0, R.range(-0.2, 0.2), 0]);
  // flag poles at the bow (flags are separate textured planes)
  const flagPos = [];
  if (flags) { const S = sec[sec.length - 4]; b.add(cylB(0.03, 0.04, 4.2, 5), '#c8b080', [0, S.p[0][1] - 0.3, S.z]); for (let i = 0; i < flags; i++) flagPos.push(new THREE.Vector3(0.62, S.p[0][1] + 3.2 - i * 0.95, S.z)); }
  const geo = b.build();
  // name plates on both sides of the bow
  const S = sec[Math.round(sec.length * 0.78)], nb = [];
  if (name) for (const k of [-1, 1]) { const p = new THREE.PlaneGeometry(1.8, 0.45); p.rotateY(k * Math.PI / 2); p.translate(k * (S.p[1][0] + 0.02), S.p[1][1] - 0.32, S.z); nb.push(p); }
  return { geo, flagPos, names: nb, deckY, len: L };
}

function tetrapodGeo() {
  const b = new Builder(), dirs = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  for (const d of dirs) {
    const v = new THREE.Vector3(...d).normalize(), g = cylB(0.32, 0.55, 1.35, 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v));
    b.add(g, '#ffffff');
  }
  b.add(new THREE.IcosahedronGeometry(0.62, 1), '#ffffff');
  return b.build();
}

// gull: body + head + tail (one mesh) and a wing (instanced twice, mirrored)
function gullGeos() {
  const b = new Builder(), W = '#f4f4f0', G = '#a8b0b8';
  b.add(new THREE.SphereGeometry(0.13, 10, 7), W, [0, 0, 0], [0, 0, 0], [0.75, 0.7, 1.9]);
  b.add(new THREE.SphereGeometry(0.075, 8, 6), W, [0, 0.07, 0.25]);
  b.add(new THREE.ConeGeometry(0.022, 0.09, 5), '#e8c020', [0, 0.06, 0.34], [Math.PI / 2, 0, 0]);
  b.add(new THREE.SphereGeometry(0.012, 4, 3), '#111', [0.045, 0.09, 0.29]); b.add(new THREE.SphereGeometry(0.012, 4, 3), '#111', [-0.045, 0.09, 0.29]);
  b.add(boxB(0.12, 0.015, 0.14), '#2a2a2a', [0, 0.02, -0.28], [-0.1, 0, 0]);
  b.add(boxB(0.15, 0.02, 0.12), G, [0, 0.055, -0.18]);
  const w = new Builder();
  const sh = new THREE.Shape(); sh.moveTo(0, 0.09); sh.lineTo(0.38, 0.06); sh.lineTo(0.72, -0.02); sh.lineTo(0.66, -0.1); sh.lineTo(0.3, -0.1); sh.lineTo(0, -0.08);
  const wg = new THREE.ShapeGeometry(sh); wg.rotateX(Math.PI / 2);
  w.add(wg, G); const tip = new THREE.PlaneGeometry(0.16, 0.12).rotateX(-Math.PI / 2); w.add(tip, '#1a1a1c', [0.63, 0.002, 0.05]);
  // a standing gull's legs
  const legs = new Builder(); for (const k of [-1, 1]) legs.add(cylB(0.008, 0.008, 0.16, 4), '#e8b090', [k * 0.04, -0.16, 0]);
  return { body: b.build(), wing: w.build(), legs: legs.build() };
}

// a harbour cat, lying or sitting; origin on the ground
function catGeo(col, sit) {
  const b = new Builder(), c2 = new THREE.Color(col).multiplyScalar(0.7).getStyle();
  if (sit) {
    b.add(new THREE.SphereGeometry(0.11, 10, 8), col, [0, 0.13, 0], [0, 0, 0], [0.9, 1.3, 1.1]);
    b.add(new THREE.SphereGeometry(0.075, 10, 8), col, [0, 0.31, 0.05]);
    for (const k of [-1, 1]) { b.add(new THREE.ConeGeometry(0.025, 0.05, 4), c2, [k * 0.04, 0.38, 0.05]); b.add(cylB(0.018, 0.018, 0.12, 5), col, [k * 0.04, 0, 0.08]); }
    b.add(new THREE.TorusGeometry(0.1, 0.018, 5, 10, Math.PI), col, [0, 0.02, -0.02], [Math.PI / 2, 0, 0]);
  } else {
    b.add(new THREE.SphereGeometry(0.1, 10, 8), col, [0, 0.08, 0], [0, 0, 0], [1, 0.75, 2.0]);
    b.add(new THREE.SphereGeometry(0.075, 10, 8), col, [0.02, 0.1, 0.22]);
    for (const k of [-1, 1]) b.add(new THREE.ConeGeometry(0.025, 0.05, 4), c2, [0.02 + k * 0.04, 0.17, 0.22]);
    b.add(cylB(0.016, 0.014, 0.3, 5), col, [0.05, 0.03, -0.2], [Math.PI / 2 + 0.2, 0.4, 0]);
  }
  return b.build();
}

function lighthouseGeo(color) {
  const b = new Builder();
  b.add(cylB(1.6, 1.8, 0.6, 16), '#b8b4aa');
  b.add(cylB(1.05, 1.3, 9, 16), color, [0, 0.6, 0]);
  b.add(cylB(1.5, 1.5, 0.15, 16), '#2a2a2a', [0, 9.6, 0]);
  for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; b.add(cylB(0.025, 0.025, 0.8, 4), '#2a2a2a', [Math.cos(a) * 1.45, 9.75, Math.sin(a) * 1.45]); }
  b.add(new THREE.TorusGeometry(1.45, 0.03, 4, 24).rotateX(Math.PI / 2), '#2a2a2a', [0, 10.55, 0]);
  b.add(cylB(0.75, 0.75, 1.3, 12), '#dfe8ea', [0, 9.75, 0]);
  b.add(new THREE.ConeGeometry(0.9, 0.7, 12), color, [0, 11.4, 0]);
  b.add(new THREE.SphereGeometry(0.15, 6, 4), color, [0, 11.8, 0]);
  b.add(boxB(0.9, 1.8, 0.05), '#3a3a3a', [0, 0.6, 1.3], [0, 0, 0]); // door
  return b.build();
}

export default {
  id: 'harbor', audio: 'harbor',
  title: { jp: '鴎浜漁港', de: 'Der Fischerhafen', sub: 'Morgens, wenn die Boote zurück sind', hanko: '港' },
  build(ctx) {
    const R = ctx.R, root = new THREE.Group();
    const sunDir = new THREE.Vector3(0.72, 0.3, -0.52).normalize();

    // ---------- land: the quay apron, the village on the slope behind, rocky shore to the west ----------
    const shoreZ = (x) => (x < -60 ? 6 + (fbm(x * 0.05, 3, 3) - 0.5) * 8 + smooth(-60, -140, x) * 10 : x > 62 ? 4 + smooth(62, 120, x) * 12 : 0);
    const groundH = (x, z) => {
      const sz = shoreZ(x), d = z - sz;
      if (x >= -60 && x <= 62) { if (z < 0) return -4; return z < 34 ? QY : QY + Math.pow(smooth(34, 190, z), 1.15) * 46 + (fbm(x * 0.03, z * 0.03, 3) - 0.5) * 10 * smooth(40, 90, z); }
      let h = d < 0 ? -2 + d * 0.15 : 0.4 + d * 0.12 + Math.pow(smooth(20, 190, d), 1.1) * 52;
      h += (fbm(x * 0.05, z * 0.05, 4) - 0.5) * 3 * smooth(-4, 8, d) + (fbm(x * 0.02, z * 0.02, 3) - 0.5) * 12 * smooth(30, 80, d);
      // the quay level runs out a little beyond the harbour ends
      if (z > 2 && z < 34) h = lerp(h, QY, smooth(-90, -62, x) * (1 - smooth(62, 90, x)));
      return h;
    };
    // two wooded headlands frame the bay, ending in cliffs
    const cape = (x, z, ax, az, bx, bz, w, h, seed) => {
      const dx = bx - ax, dz = bz - az, t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), tc = clamp(t, 0, 1);
      const d = Math.hypot(x - ax - dx * tc, z - az - dz * tc), n = fbm(x * 0.011 + seed, z * 0.011, 4);
      const ww = w * (1 - 0.5 * tc) * (0.7 + 0.6 * n), hh = h * (1 - Math.pow(tc, 1.5) * 0.75) * (0.75 + 0.5 * n);
      const k = smooth(ww, ww * 0.3, d) * smooth(1.1, 0.9, t) * smooth(-0.4, 0, t);
      return -7 + (hh + 7) * Math.pow(k, 0.55) + (fbm(x * 0.06, z * 0.06, 3) - 0.5) * 6 * k;
    };
    const capeH = (x, z) => Math.max(cape(x, z, -235, 40, -500, -320, 110, 72, 3.1), cape(x, z, 265, 40, 540, -280, 120, 60, 7.7));
    const groundH2 = (x, z) => Math.max(groundH(x, z), capeH(x, z));
    {
      const cQ = new THREE.Color('#9a968c'), cW = new THREE.Color('#7e7a72'), cG = new THREE.Color('#56683a'), cF = new THREE.Color('#2e3e24'), cR = new THREE.Color('#6a645a'), cS = new THREE.Color('#8a8070');
      const colF = (x, z, y, c) => {
        const n = fbm(x * 0.08, z * 0.08, 3), steep = Math.abs(groundH2(x + 1.5, z) - y) + Math.abs(groundH2(x, z + 1.5) - y);
        if (y < QY + 0.05 && y > QY - 0.05 && z > -1 && z < 36 && x > -90 && x < 90) c.copy(cQ).multiplyScalar(0.92 + n * 0.16).lerp(cW, smooth(0.55, 0.75, fbm(x * 0.15 + 4, z * 0.15, 3)) * 0.7);
        else c.copy(cG).lerp(cF, smooth(3, 12, y) * 0.95 + n * 0.05).lerp(cR, smooth(4, 0.5, y) * 0.8 + smooth(3.5, 6, steep) * 0.7).lerp(cS, smooth(1.2, 0, y));
      };
      const gm = stdMat({ detail: 0.5, detailScale: 1.2 });
      const ground = new THREE.Mesh(heightMesh(-260, -10, 260, 300, 2, groundH2, colF), gm); ground.receiveShadow = true; root.add(ground);
      // the capes beyond the main ground: south of it (out into the sea) and to either side
      for (const [x0, z0, x1, z1] of [[-680, -460, -96, -8], [-680, -10, -256, 170], [116, -430, 690, -8], [256, -10, 690, 170]]) root.add(new THREE.Mesh(heightMesh(x0, z0, x1, z1, 6, groundH2, colF), gm));
    }
    const sb = new Builder(); // static vertex-coloured
    // quay wall and its edge stone, rubber fenders on the face
    sb.add(boxB(122, 6, 1.2), '#8e8a80', [1, -4.6, -0.6]);
    sb.add(boxB(122, 0.25, 0.5), '#b0aca2', [1, QY - 0.2, -0.25]);
    for (let x = -58; x <= 60; x += 6) sb.add(boxB(0.5, 1.2, 0.3), '#1a1a1a', [x, -0.4, -1.3]);
    // bollards along the edge
    const bollards = [];
    for (let x = -50; x <= 58; x += R.range(7, 9)) bollards.push([x, -0.55]);
    for (const [x, z] of bollards) { sb.add(cylB(0.16, 0.2, 0.45, 10), '#26282a', [x, QY, z]); sb.add(cylB(0.24, 0.24, 0.07, 10), '#26282a', [x, QY + 0.45, z]); }

    // ---------- the breakwater: walkway, low kerb on the sea side, tetrapods below ----------
    const bwLen = BZ1;
    sb.add(boxB(7, BY + 5, 9 - bwLen), '#a29e94', [BX, -5, (9 + bwLen) / 2]);
    sb.add(boxB(0.6, 0.5, 9 - bwLen), '#b4b0a6', [BX - 3.2, BY, (9 + bwLen) / 2]);
    sb.add(boxB(0.4, 0.12, -1 - bwLen), '#b4b0a6', [BX + 3.3, BY, (-1 + bwLen) / 2]);
    for (let z = -4; z > bwLen + 4; z -= 10) { sb.add(cylB(0.14, 0.18, 0.4, 8), '#26282a', [BX + 2.9, BY, z]); sb.add(cylB(0.2, 0.2, 0.06, 8), '#26282a', [BX + 2.9, BY + 0.4, z]); }
    // ramp from the quay up to the breakwater
    { const g = new THREE.BoxGeometry(5, 1, 8.6, 4, 1, 1), x0 = BX + 3.5, x1 = BX + 8.5, gp = g.attributes.position;
      for (let i = 0; i < gp.count; i++) { const x = gp.getX(i) + (x0 + x1) / 2; gp.setY(i, gp.getY(i) > 0 ? lerp(BY, QY, (x - x0) / (x1 - x0)) + 0.02 : QY - 1); }
      g.computeVertexNormals(); sb.add(g, '#a8a49a', [(x0 + x1) / 2, 0, 3.6]); }
    // the east breakwater (two legs) with a white lighthouse
    const eastA = new THREE.Vector2(58, 2), eastB = new THREE.Vector2(58, -58), eastC = new THREE.Vector2(14, -94);
    const legs = [[eastA, eastB], [eastB, eastC]];
    for (const [a, b] of legs) { const len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5), ang = Math.atan2(b.x - a.x, b.y - a.y); sb.add(boxB(6, BY + 5, len + 3), '#a29e94', [mid.x, -5, mid.y], [0, ang, 0]); }
    // tetrapods: outside both breakwaters, piled in two layers, half under water
    const tps = [];
    const tpAlong = (ax, az, bx, bz, nx, nz, n, nl = 3) => { for (let i = 0; i < n; i++) { const u = (i + R()) / n, x = lerp(ax, bx, u), z = lerp(az, bz, u); for (let l = 0; l < nl; l++) { const off = 4.3 + l * 1.85 + R.range(-0.35, 0.35), y = 2.35 - l * 1.3 + R.range(-0.3, 0.2); tps.push({ x: x + nx * off, y, z: z + nz * off, rx: R() * 6.28, ry: R() * 6.28, rz: R() * 6.28, s: R.range(0.95, 1.15), color: new THREE.Color().setHSL(0.1, 0.06, (0.66 - l * 0.09) * R.range(0.9, 1.05)) }); } } };
    tpAlong(BX, 6, BX, bwLen - 2, -1, 0, 66, 4);
    for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + i / 11 * Math.PI, r = 5.5 + R.range(0, 1.5); tps.push({ x: BX + Math.sin(a) * r, y: R.range(-0.8, 0.5), z: bwLen - Math.cos(a) * r, rx: R() * 6, ry: R() * 6, rz: R() * 6, s: 1.05, color: '#9a968a' }); }
    tpAlong(eastA.x, eastA.y, eastB.x, eastB.y, 1, 0, 28); tpAlong(eastB.x, eastB.y, eastC.x, eastC.y, 0.63, -0.77, 26);
    root.add(instanced(tetrapodGeo(), stdMat({ detail: 0.6, detailScale: 2.2, roughness: 0.95, vertexColors: false }), tps));

    // ---------- the sea ----------
    const calm = [1.5, -46, 54.5, 46], waveArea = [-30, -110, 120, 200];
    const seaMat = stdMat({ vertexColors: false, color: '#14465a', roughness: 0.16, refl: 0.75, reflRough: 0.014, reflBase: 0.3, waves: 0.55, ripple: 1, calm, waveArea });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 420, 240, 240).rotateX(-Math.PI / 2), seaMat); sea.position.set(-30, 0, -110); sea.userData.mirror = true; root.add(sea);
    { // the open sea beyond the wave patch: a big flat ring around it
      const sh = new THREE.Shape([new THREE.Vector2(-2400, -400), new THREE.Vector2(2400, -400), new THREE.Vector2(2400, 3600), new THREE.Vector2(-2400, 3600)]);
      sh.holes.push(new THREE.Path([new THREE.Vector2(-239, -99), new THREE.Vector2(-239, 319), new THREE.Vector2(179, 319), new THREE.Vector2(179, -99)]));
      const fg = new THREE.ShapeGeometry(sh); fg.rotateX(-Math.PI / 2);
      const far = new THREE.Mesh(fg, seaMat); far.position.y = -0.01; far.userData.mirror = true; root.add(far); }
    // foam where the swell breaks on the tetrapods and the rocks
    const fTex = foamTex(R() * 1e4 | 0), foams = [];
    const foamAt = (x, z, w, d, ry, ph) => { const m = new THREE.MeshBasicMaterial({ map: fTex, color: '#f4f8f8', transparent: true, depthWrite: false, opacity: 0 }); const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); p.position.set(x, 0.12, z); p.rotation.y = ry; p.renderOrder = 2; p.userData = { ph, noRefl: true }; root.add(p); foams.push(p); };
    for (let z = 2; z > bwLen; z -= 9) foamAt(BX - 9.2 + R.range(-0.5, 0.5), z, 6, 11, R.range(-0.1, 0.1), z * 0.24);
    for (let z = 0; z > -56; z -= 9) foamAt(eastA.x + 9.2, z, 6, 11, 0, z * 0.24 + 1);

    // ---------- the islet with a small torii, out at sea ----------
    const ISL = new THREE.Vector3(-112, 0, -192);
    {
      const rb = new Builder();
      const big = rockGeo(R, { r: 7, flat: 1.25, detail: 2, cut: 7 });
      rb.add(big, '#6a6258', [0, -1, 0], [0, R() * 6, 0], [1.25, 1, 1]);
      for (let i = 0; i < 9; i++) { const a = R() * TAU, r = R.range(7, 12); rb.add(rockGeo(R, { r: R.range(1, 2.6), flat: 0.9 }), '#5a544c', [Math.cos(a) * r, -0.6, Math.sin(a) * r * 0.8], [0, R() * 6, 0]); }
      const rm = new THREE.Mesh(rb.build(), stdMat({ detail: 0.8, detailScale: 0.6, roughness: 1 })); rm.position.copy(ISL); rm.castShadow = true; root.add(rm);
      // pines clinging to the top
      const pv = broadleafGeos(R, { h: 5, spread: 2.4, lean: 0.25, bark: '#3a2a20' }), pt = clumpTex(R() * 1e4 | 0, ['#3e5c34', '#4a6a3a', '#34502c'], 'needle'), pf = foliage(pt, { wind: 0.15, windH: 5, emissive: 0.18 });
      const pines = []; for (let i = 0; i < 5; i++) pines.push({ x: ISL.x + R.range(-4, 4), y: ISL.y + 5.2 + R.range(-0.5, 0.5), z: ISL.z + R.range(-3, 1), ry: R() * 6, s: R.range(0.7, 1.1) });
      root.add(instanced(pv.trunk, stdMat({}), pines)); root.add(instanced(pv.crown, pf.m, pines, { depth: pf.d }));
      const tg = new THREE.Mesh(toriiGeo({ h: 3.2, span: 2.6, r: 0.16, seg: 12 }), stdMat({ roughness: 0.6, selfLit: 0.3 })); tg.position.set(ISL.x + 2, ISL.y + 4.6, ISL.z + 5.2); tg.rotation.y = 0.45; tg.castShadow = true; root.add(tg);
      const hk = new Builder(); hk.add(boxB(1.0, 0.9, 0.8), '#7a5a3a'); roofInto(hk, { y: 0.9, w: 1.0, d: 0.8, pitch: 0.6, over: 0.2, thick: 0.06, color: '#4a4f54', hip: false, bend: 0.01 });
      const hm = new THREE.Mesh(hk.build(), stdMat({})); hm.position.set(ISL.x + 0.6, ISL.y + 5.4, ISL.z + 1.6); hm.rotation.y = 0.45; root.add(hm);
      const rope = new THREE.Mesh(shimenawaGeo(4.6, 0.5, 0.1), stdMat({ side: THREE.DoubleSide })); rope.position.set(ISL.x + 5.5, ISL.y + 2.8, ISL.z + 6); rope.rotation.y = 0.45; root.add(rope);
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; foamAt(ISL.x + Math.cos(a) * 11, ISL.z + Math.sin(a) * 9, 9, 6, -a, i * 0.9); }
    }

    // ---------- the village: houses up the slope, warehouses and the market by the quay ----------
    const hv = [0, 1, 2, 3, 4].map((k) => houseGeo(R, { w: R.range(6, 9), d: R.range(6, 9), h: 2.9, floors: k < 2 ? 2 : 1, roof: R.pick(['#3a3f45', '#4a4d52', '#5a3a34', '#3a4a5a']), wall: R.pick(['#ece6d8', '#d8d0c0', '#c8c0b0', '#e0dcd4', '#b8b0a0']) }));
    const hl = hv.map(() => []);
    for (let i = 0; i < 1600 && hl.flat().length < 170; i++) {
      const x = R.range(-170, 170), z = R.range(40, 175);
      if (Math.abs(x) > 140 - z * 0.25) continue;
      const y = groundH2(x, z); if (y > 46) continue;
      if (hl.flat().some((h) => Math.abs(h.x - x) < 9 && Math.abs(h.z - z) < 9)) continue;
      hl[R.int(0, 4)].push({ x, y: y - 0.3, z, ry: R.range(-0.15, 0.15) + (R.chance(0.3) ? Math.PI / 2 : 0), s: R.range(0.9, 1.1) });
    }
    // a row along the harbour road
    for (let x = -88; x < 90; x += R.range(9, 13)) { if (x > -40 && x < 10) continue; hl[R.int(0, 4)].push({ x, y: groundH2(x, 31) - 0.2, z: 31 + R.range(-1, 1), ry: R.range(-0.05, 0.05), s: R.range(0.95, 1.1) }); }
    const houseMat = stdMat({ detail: 0.35, detailScale: 0.8, side: THREE.DoubleSide });
    hv.forEach((g, i) => root.add(instanced(g, houseMat, hl[i])));
    // hillside forest
    const fv = [0, 1].map(() => broadleafGeos(R, { h: R.range(8, 11), spread: R.range(3, 4.5) })), cv = cedarGeos(R, { h: 20 });
    const bt = clumpTex(R() * 1e4 | 0, ['#3a5a2a', '#4a6a30', '#2e4a24', '#56743a']), bfo = foliage(bt, { wind: 0.2, windH: 9, emissive: 0.12 });
    const ct2 = clumpTex(R() * 1e4 | 0, ['#25391f', '#2d4424', '#1f321c'], 'needle'), cfo = foliage(ct2, { wind: 0.1, windH: 20, emissive: 0.12 });
    const fl = [[], []], cl = [];
    for (let i = 0; i < 9000 && fl.flat().length + cl.length < 1150; i++) {
      const near = i % 3 !== 0, x = near ? R.range(-260, 260) : R.range(-560, 580), z = near ? R.range(-10, 220) : R.range(-380, 290), y = groundH2(x, z);
      if (y < 4 || (y < 8 && Math.abs(x) < 120 && z < 120)) continue;
      if (z < 30 && Math.abs(groundH2(x + 3, z) - y) + Math.abs(groundH2(x, z + 3) - y) > 4) continue; // not on the cliffs
      if (hl.flat().some((h) => Math.abs(h.x - x) < 7 && Math.abs(h.z - z) < 7)) continue;
      const col = new THREE.Color().setHSL(R.range(0.2, 0.3), 0.35, R.range(0.4, 0.55));
      if (R.chance(0.35)) cl.push({ x, y, z, ry: R() * 6, s: R.range(0.8, 1.2), color: col }); else fl[R.int(0, 1)].push({ x, y, z, ry: R() * 6, s: R.range(0.9, 1.4), color: col });
    }
    for (let i = 0; i < 2500 && fl.flat().length + cl.length < 1500; i++) {
      const x = R.range(-230, -58), z = R.range(-10, 140), y = groundH2(x, z);
      if (y < 3.5 || Math.abs(groundH2(x + 3, z) - y) + Math.abs(groundH2(x, z + 3) - y) > 5) continue;
      const col = new THREE.Color().setHSL(R.range(0.2, 0.3), 0.35, R.range(0.38, 0.52));
      if (R.chance(0.3)) cl.push({ x, y, z, ry: R() * 6, s: R.range(0.7, 1.1), color: col }); else fl[R.int(0, 1)].push({ x, y, z, ry: R() * 6, s: R.range(0.8, 1.3), color: col });
    }
    {
      const bushG = roundNormals(crossQuads(3.4, 2.4, 3, -0.4), 0, 0, 1.1); const bl = [];
      for (let i = 0; i < 6000 && bl.length < 2200; i++) {
        const x = R.range(-300, 300), z = R.range(-200, 200), y = groundH2(x, z);
        if (y < 2.5 || (y < 9 && Math.abs(x) < 110 && z < 120 && z > -12)) continue;
        bl.push({ x, y, z, ry: R() * 6, s: R.range(0.7, 1.5), color: new THREE.Color().setHSL(R.range(0.2, 0.3), 0.4, R.range(0.35, 0.5)) });
      }
      const bm = instanced(bushG, bfo.m, bl, { shadow: false }); bm.userData.noRefl = true; root.add(bm);
    }
    const trunkM = stdMat({ detail: 0.5, detailScale: 2 });
    // the hillside forest is left out of the reflection pass (the hills themselves still mirror in the harbour)
    const forest = new THREE.Group(); forest.userData.noRefl = true; root.add(forest);
    fv.forEach((v, i) => { forest.add(instanced(v.trunk, trunkM, fl[i], { shadow: false })); forest.add(instanced(v.crown, bfo.m, fl[i], { depth: bfo.d, shadow: false })); });
    forest.add(instanced(cv.trunk, trunkM, cl, { shadow: false })); forest.add(instanced(cv.crown, cfo.m, cl, { depth: cfo.d, shadow: false }));
    root.add(ridges({ cx: 0, cz: 0, dir: Math.PI, spread: Math.PI * 1.1, base: -20, seed: R() * 10, layers: [
      { dist: 520, h: 110, freq: 4, top: '#6e7c7a', bot: '#a8b2b0', mist: 0.5 }, { dist: 820, h: 170, freq: 3, top: '#8a96a0', bot: '#bcc4c6' },
    ] }));

    // ---------- the fish market hall (open towards the harbour) ----------
    const MK = { x0: -30, x1: 6, z0: 6.5, z1: 20 };
    {
      for (let x = MK.x0; x <= MK.x1 + 0.1; x += 6) for (const z of [MK.z0, MK.z1]) sb.add(boxB(0.3, 6.2, 0.3), '#5a7a8a', [x, QY, z]);
      sb.add(boxB(MK.x1 - MK.x0 + 0.4, 0.5, 0.35), '#5a7a8a', [(MK.x0 + MK.x1) / 2, QY + 6.0, MK.z0]);
      // corrugated roof: a ribbed sheet with a slight pitch
      const rg = new THREE.PlaneGeometry(MK.x1 - MK.x0 + 3, MK.z1 - MK.z0 + 4, 120, 1); const rp = rg.attributes.position;
      for (let i = 0; i < rp.count; i++) rp.setZ(i, Math.abs(Math.sin(rp.getX(i) * Math.PI / 0.38)) * 0.05);
      rg.computeVertexNormals(); rg.rotateX(-Math.PI / 2 - 0.12);
      sb.add(rg, '#b8c0c4', [(MK.x0 + MK.x1) / 2, QY + 6.9, (MK.z0 + MK.z1) / 2]);
      for (let x = MK.x0 + 3; x < MK.x1; x += 6) sb.add(boxB(0.2, 0.3, MK.z1 - MK.z0), '#7a8a94', [x, QY + 6.15, (MK.z0 + MK.z1) / 2]);
      const lb = new Builder(); for (let x = MK.x0 + 4; x < MK.x1 - 2; x += 7) for (const z of [9.5, 12.5, 15.5]) lb.add(boxB(1.3, 0.06, 0.14), '#fff', [x, QY + 5.6, z]);
      root.add(new THREE.Mesh(lb.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.3, 3.4), toneMapped: false })));
      { const ml = new THREE.PointLight('#e8f0ff', 22, 22, 1.4); ml.position.set((MK.x0 + MK.x1) / 2, QY + 5, 12.5); root.add(ml); }
      // back wall with shutters, a sign over the front
      sb.add(boxB(MK.x1 - MK.x0, 6.5, 0.2), '#d8d4ca', [(MK.x0 + MK.x1) / 2, QY, MK.z1 + 0.4]);
      for (let x = MK.x0 + 4; x < MK.x1 - 2; x += 8) sb.add(boxB(4, 3.6, 0.05), '#8a9094', [x, QY, MK.z1 + 0.28]);
      // sorting tables, crates, styrofoam boxes, a little forklift
      for (let x = MK.x0 + 4; x < MK.x1 - 3; x += 7) { sb.add(boxB(4.5, 0.85, 1.3), '#c8ccd0', [x, QY, 12.5]); sb.add(boxB(4.6, 0.06, 1.4), '#dfe2e4', [x, QY + 0.85, 12.5]); }
      const crates = [];
      // blocks of stacked crates along the back wall and between the tables, a few loose ones by the tables
      for (let bi = 0; bi < 9; bi++) {
        const bx = MK.x0 + 2 + bi * 3.9 + R.range(-0.3, 0.3), bz = R.chance(0.7) ? R.range(16.5, 18.8) : R.range(8.3, 9.0), col = R.pick(['#2a6ab8', '#2a6ab8', '#e8c41a', '#f0eee8', '#d8402a']);
        const nx = R.int(2, 3), nz = R.int(1, 3), h = R.int(2, 6);
        for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) { const hh = h - (R.chance(0.3) ? R.int(1, 2) : 0); for (let k = 0; k < hh; k++) crates.push({ x: bx + ix * 0.64, y: QY + k * 0.3, z: bz + iz * 0.44, ry: R.range(-0.04, 0.04), color: col }); }
      }
      for (let x = MK.x0 + 4; x < MK.x1 - 3; x += 7) for (let i = 0; i < 5; i++) crates.push({ x: x + R.range(-2.2, 2.2), y: QY, z: R.chance(0.5) ? 11.2 : 13.8, ry: R.range(-0.3, 0.3), color: R.pick(['#2a6ab8', '#f0eee8']) });
      root.add(instanced(boxB(0.62, 0.3, 0.42), stdMat({ roughness: 0.6, vertexColors: false }), crates));
      // fish laid out in shallow trays on the tables: silver backs, a few red sea bream
      const fishG = new THREE.SphereGeometry(0.07, 8, 5); fishG.scale(0.55, 0.45, 2.6);
      const fish = [];
      for (let x = MK.x0 + 4; x < MK.x1 - 3; x += 7) for (let i = 0; i < 90; i++) fish.push({ x: x + R.range(-2.1, 2.1), y: QY + 0.92, z: 12.5 + R.range(-0.55, 0.55), ry: R.range(-0.4, 0.4) + (R.chance(0.5) ? Math.PI : 0), rz: R.range(-0.3, 0.3), s: R.range(0.8, 1.4), color: R.chance(0.12) ? '#d85a4a' : R.chance(0.3) ? '#5a6a7a' : '#b8c4cc' });
      root.add(instanced(fishG, stdMat({ roughness: 0.25, metalness: 0.4, vertexColors: false }), fish, { shadow: false }));
      const fk = new Builder(); fk.add(boxB(1.1, 1.0, 1.8), '#e88a1a', [0, 0.25, 0]); fk.add(boxB(1.0, 1.0, 0.8), '#2a2a2a', [0, 1.25, -0.4]); fk.add(boxB(0.06, 2.4, 0.06), '#2a2a2a', [-0.4, 0.2, 1.0]); fk.add(boxB(0.06, 2.4, 0.06), '#2a2a2a', [0.4, 0.2, 1.0]);
      for (const k of [-1, 1]) for (const z of [-0.6, 0.6]) fk.add(new THREE.CylinderGeometry(0.25, 0.25, 0.2, 10).rotateZ(Math.PI / 2), '#1a1a1a', [k * 0.55, 0.25, z]);
      fk.add(boxB(0.9, 0.05, 1.0), '#3a3a3a', [0, 0.1, 1.5]);
      const fkm = new THREE.Mesh(fk.build(), stdMat({ roughness: 0.5 })); fkm.position.set(MK.x1 - 5, QY, 16.5); fkm.rotation.y = -0.6; fkm.castShadow = true; root.add(fkm);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.3), stdMat({ map: signBoard('鴎浜漁協 荷さばき所'), vertexColors: false, roughness: 0.7 }));
      sign.position.set((MK.x0 + MK.x1) / 2, QY + 5.4, MK.z0 - 0.2); sign.rotation.y = Math.PI; root.add(sign);
    }
    // ice plant and a warehouse east of the market, an old wooden shed to the west
    sb.add(boxB(14, 9, 10), '#c8c4ba', [20, QY, 17]); sb.add(boxB(3, 4, 3), '#c8c4ba', [24, QY + 9, 15]);
    sb.add(boxB(2, 5, 0.2), '#3a6aa8', [15, QY + 2, 11.9]);
    sb.add(boxB(16, 7, 11), '#8a8e90', [44, QY, 16]);
    roofInto(sb, { x: 44, y: QY + 7, z: 16, w: 16, d: 11, pitch: 0.25, over: 0.4, color: '#6a7074', hip: false, bend: 0.0005 });
    sb.add(boxB(10, 3.6, 7), '#5a4636', [-41, QY, 23.5]);
    roofInto(sb, { x: -41, y: QY + 3.6, z: 23.5, w: 10, d: 7, pitch: 0.5, over: 0.5, color: '#3a3f45', hip: false, bend: 0.002 });
    { const ice = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.1), stdMat({ map: signBoard('製氷', { w: 256, h: 96, bg: '#1a3a6a', fg: '#f4f0e6' }), vertexColors: false })); ice.position.set(20, QY + 7.6, 11.95); ice.rotation.y = Math.PI; root.add(ice); }
    // drying racks with fish (himono) and squid on lines, near the shed
    {
      const nt = netTex(), racks = new Builder(), nets = [];
      for (let i = 0; i < 3; i++) {
        const x = -46 + i * 3.2, z = 9.5;
        for (const dx of [-1.3, 1.3]) for (const dz of [-0.6, 0.6]) racks.add(cylB(0.03, 0.03, 0.9, 4), '#8a7a5a', [x + dx, QY, z + dz]);
        const p = new THREE.PlaneGeometry(2.8, 1.4).rotateX(-Math.PI / 2); p.translate(x, QY + 0.9, z); nets.push(p);
      }
      sb.add(racks.build(), '#ffffff', [0, 0, 0], [0, 0, 0], [1, 1, 1], { keepColor: true });
      const nm = new THREE.Mesh(mergeGeometries(nets), stdMat({ map: nt, alphaTest: 0.4, vertexColors: false, side: THREE.DoubleSide, color: '#8a9a90' })); root.add(nm);
      const fg2 = new THREE.SphereGeometry(0.07, 7, 4); fg2.scale(0.9, 0.25, 2.2);
      const dry = []; for (let i = 0; i < 3; i++) for (let r = 0; r < 6; r++) for (let c = 0; c < 11; c++) dry.push({ x: -46 + i * 3.2 - 1.25 + c * 0.25, y: QY + 0.93, z: 9.5 - 0.55 + r * 0.22, ry: Math.PI / 2 + R.range(-0.1, 0.1), color: R.pick(['#c89a6a', '#b88a5a', '#d4aa7a']) });
      root.add(instanced(fg2, stdMat({ roughness: 0.5, vertexColors: false }), dry, { shadow: false }));
      // squid hanging on two lines
      const sq = new THREE.ConeGeometry(0.09, 0.42, 6); sq.translate(0, -0.21, 0);
      const squid = []; for (const z of [13, 13.6]) { sb.add(new THREE.CylinderGeometry(0.008, 0.008, 9, 3).rotateZ(Math.PI / 2), '#222', [-45, QY + 2.0, z]); for (const x of [-49.4, -40.6]) sb.add(cylB(0.04, 0.04, 2.05, 5), '#6a5a3a', [x, QY, z]); for (let x = -49; x < -41; x += 0.32) squid.push({ x, y: QY + 1.98, z, ry: R.range(-0.4, 0.4), rx: Math.PI, s: R.range(0.9, 1.1), color: R.pick(['#f0dcc8', '#e8c8b0', '#f4e4d4']) }); }
      root.add(instanced(sq, stdMat({ roughness: 0.6, vertexColors: false }), squid, { shadow: false }));
    }
    // clutter on the quay apron: net piles, coiled ropes, buoys, a kei truck, a vending machine, poles
    {
      const clutter = new Builder();
      for (let i = 0; i < 7; i++) {
        const x = R.range(-48, 54), z = R.chance(0.5) ? R.range(0.2, 1.2) : R.range(5.6, 7); if (x > MK.x0 - 2 && x < MK.x1 + 2 && z > 2) continue;
        const g = new THREE.IcosahedronGeometry(1, 3), gp = g.attributes.position, o = R() * 50, col = R.pick(['#2f6a52', '#25586a', '#3e6e36', '#2a5a5a']);
        for (let k = 0; k < gp.count; k++) { const vx = gp.getX(k), vy = gp.getY(k), vz = gp.getZ(k), n = fbm(vx * 2 + o, vz * 2 + vy, 3); const r = 0.7 + n * 0.6 + Math.sin(vx * 9 + vz * 7) * 0.04; gp.setXYZ(k, vx * r * 1.3, Math.max(-0.1, vy * r * 0.42), vz * r); }
        g.computeVertexNormals(); clutter.add(g, col, [x, QY + 0.02, z], [0, R() * 3, 0], [1, 1, 1], { jitter: 0.35 });
        for (let k = 0; k < 7; k++) { const a = R() * TAU, r = R.range(0.3, 0.9); clutter.add(new THREE.SphereGeometry(0.09, 8, 6), '#e8621a', [x + Math.cos(a) * r, QY + 0.36 - r * 0.12, z + Math.sin(a) * r * 0.75]); }
      }
      for (let i = 0; i < 10; i++) { const x = R.range(-48, 55); if (x > MK.x0 && x < MK.x1) continue; const z = R.chance(0.5) ? R.range(0.3, 1.2) : R.range(5.5, 7); clutter.add(new THREE.TorusGeometry(0.32, 0.07, 5, 14).rotateX(Math.PI / 2), R.pick(['#c8b080', '#3a6aa8', '#e86a1a']), [x, QY + 0.07, z]); clutter.add(new THREE.TorusGeometry(0.22, 0.07, 5, 12).rotateX(Math.PI / 2), R.pick(['#c8b080', '#3a6aa8']), [x, QY + 0.17, z]); }
      for (let i = 0; i < 22; i++) { const x = R.range(-48, 55); if (x > MK.x0 && x < MK.x1) continue; clutter.add(new THREE.SphereGeometry(R.range(0.18, 0.3), 10, 8), R.pick(['#e86a1a', '#e86a1a', '#f2c81a', '#e8e4dc']), [x, QY + 0.25, R.range(5.4, 7.2)]); }
      // kei truck
      const kt = (x, z, ry) => { const t = new Builder(); t.add(boxB(1.45, 1.25, 1.3), '#eeeeea', [0, 0.45, 1.0]); t.add(boxB(1.4, 0.5, 0.05), '#1e262c', [0, 1.05, 1.66]); t.add(boxB(1.45, 0.45, 2.0), '#eeeeea', [0, 0.45, -0.7]); t.add(boxB(1.35, 0.06, 1.9), '#8a8e90', [0, 0.9, -0.7]); for (const k of [-1, 1]) for (const zz of [-1.1, 1.0]) t.add(new THREE.CylinderGeometry(0.27, 0.27, 0.18, 12).rotateZ(Math.PI / 2), '#1a1a1a', [k * 0.65, 0.27, zz]); t.add(boxB(0.6, 0.3, 0.45), '#2a6ab8', [0.2, 0.9, -0.8]); t.add(boxB(0.6, 0.3, 0.45), '#2a6ab8', [0.2, 1.2, -0.8]); const g = t.build(); g.rotateY(ry); g.translate(x, QY, z); clutter.add(g, '#fff', [0, 0, 0], [0, 0, 0], [1, 1, 1], { keepColor: true }); };
      kt(26, 8.4, Math.PI / 2 + 0.1); kt(-31, 25, 0.3);
      clutter.add(boxB(1.0, 1.85, 0.75), '#e8e8e4', [-24, QY, 22]); clutter.add(boxB(0.8, 1.0, 0.04), '#b8d0e0', [-24, QY + 0.7, 22.4]);
      for (let x = -44; x < 60; x += 22) { clutter.add(cylB(0.14, 0.17, 9, 8), '#8a8478', [x, QY, 25.5]); clutter.add(boxB(0.1, 0.1, 1.6), '#5a5a5a', [x, QY + 8.2, 25.5]); }
      sb.add(clutter.build(), '#fff', [0, 0, 0], [0, 0, 0], [1, 1, 1], { keepColor: true });
      // utility wires along the road
      const wb = new Builder(); for (let x = -44; x < 38; x += 22) for (const k of [-0.6, 0, 0.6]) { const a = new THREE.Vector3(x, QY + 8.2, 25.5 + k), b = new THREE.Vector3(x + 22, QY + 8.2, 25.5 + k); let prev = a; for (let i = 1; i <= 6; i++) { const u = i / 6, p = a.clone().lerp(b, u); p.y -= 0.6 * 4 * u * (1 - u); const len = prev.distanceTo(p), g = new THREE.CylinderGeometry(0.012, 0.012, len, 3); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().sub(prev).normalize())); g.translate(prev.x, prev.y, prev.z); wb.add(g, '#111'); prev = p; } }
      root.add(new THREE.Mesh(wb.build(), stdMat({})));
    }

    // ---------- lighthouses ----------
    const lhR = new THREE.Mesh(lighthouseGeo('#d8382a'), stdMat({ roughness: 0.6, selfLit: 0.15 })); lhR.position.set(BX + 1.2, BY - 0.6, BZ1 + 2.2); lhR.rotation.y = Math.PI; lhR.castShadow = true; root.add(lhR);
    const lhW = new THREE.Mesh(lighthouseGeo('#f2f0ea'), stdMat({ roughness: 0.6 })); lhW.position.set(eastC.x - 2, BY - 0.6, eastC.y - 1.5); lhW.castShadow = true; root.add(lhW);

    // ---------- boats ----------
    const names = ['第一 鴎丸', '第三 福栄丸', '第八 明神丸', '海王丸', '第五 大和丸', '幸栄丸', '清福丸', '第二 千鳥丸', '浜吉丸', '第七 恵比寿丸', '光洋丸', '第十 若潮丸', '宝珠丸', '第六 早瀬丸'];
    const flagTexs = [0, 1, 2, 3].map((i) => flagTex(R() * 1e4 | 0, R.pick(names)));
    const boats = [], flagG = [[], [], [], []], nameT = [];
    const boatMat = stdMat({ roughness: 0.45, detail: 0.15, detailScale: 3, side: THREE.DoubleSide });
    const addBoat = (x, z, ry, opts) => {
      const name = names[boats.length % names.length];
      const bg = boatGeo(rng(R() * 1e6 | 0), { ...opts, name });
      const m = new THREE.Mesh(bg.geo, boatMat); m.castShadow = true; m.receiveShadow = true;
      const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry; grp.add(m); root.add(grp);
      // flags hang from the pole on the bow
      bg.flagPos.forEach((p, i) => { const fi = R.int(0, 3), g = new THREE.PlaneGeometry(1.2, 0.75, 6, 1); const ps = g.attributes.position; for (let k = 0; k < ps.count; k++) ps.setZ(k, Math.sin(ps.getX(k) * 4 + i) * 0.06); g.translate(0.6, 0, 0); const fm = new THREE.Mesh(g, flagMats[fi]); fm.position.copy(p); fm.rotation.y = R.range(-0.6, 0.6) + Math.PI / 2; grp.add(fm); });
      if (bg.names.length) { const nt = nameTex(name); const nm = new THREE.Mesh(mergeGeometries(bg.names), new THREE.MeshStandardMaterial({ map: nt, transparent: true, alphaTest: 0.3, roughness: 0.5, depthWrite: false })); grp.add(nm); nameT.push(nt); }
      boats.push({ g: grp, x, z, ry, ph: R() * 10, len: bg.len, deckY: bg.deckY, quay: !!opts.quay });
      return grp;
    };
    var flagMats = flagTexs.map((t) => stdMat({ map: t, vertexColors: false, side: THREE.DoubleSide, roughness: 0.8, wind: 0.08, windH: 1.2, windF: 2 }));
    // along the quay: side-on, bows alternating; along the inside of the breakwater: bow out
    for (let x = -44; x < 52;) {
      const L = R.range(11, 16), B = L * 0.26, kind = R.chance(0.45) ? 'squid' : 'trawl';
      addBoat(x + L / 2, -1.6 - B / 2 - 0.15, R.chance(0.5) ? Math.PI / 2 : -Math.PI / 2, { L, B, kind, accent: R.pick(['#1a4a9a', '#1a4a9a', '#c8281e', '#2a7a4a', '#1a6a8a']), flags: R.chance(0.5) ? R.int(1, 3) : 0, quay: true });
      x += L + R.range(1.0, 3.5);
      if (R.chance(0.25)) x += R.range(5, 12);
    }
    for (let z = -10; z > -66;) {
      const L = R.range(10, 14), B = L * 0.26;
      addBoat(BX + 3.5 + 0.2 + B / 2, z - L / 2, Math.PI, { L, B, kind: R.chance(0.5) ? 'squid' : 'trawl', accent: R.pick(['#1a4a9a', '#c8281e', '#2a7a4a']), flags: R.chance(0.35) ? R.int(1, 2) : 0 });
      z -= L + R.range(2, 5);
    }
    // mooring lines: bollard to bow and stern
    {
      const lb = new Builder();
      for (const b of boats) {
        const fwd = new THREE.Vector3(Math.sin(b.ry), 0, Math.cos(b.ry));
        for (const e of [-0.42, 0.42]) {
          const p = new THREE.Vector3(b.x, b.deckY + 0.5, b.z).addScaledVector(fwd, b.len * e);
          const q = b.quay ? new THREE.Vector3(p.x + fwd.x * 2.5 * Math.sign(e), QY + 0.4, -0.6) : new THREE.Vector3(BX + 2.9, BY + 0.35, p.z + fwd.z * 2.5 * Math.sign(e));
          let prev = p; for (let i = 1; i <= 6; i++) { const u = i / 6, r = p.clone().lerp(q, u); r.y -= 0.35 * 4 * u * (1 - u); const len = prev.distanceTo(r), g = new THREE.CylinderGeometry(0.02, 0.02, len, 3); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), r.clone().sub(prev).normalize())); g.translate(prev.x, prev.y, prev.z); lb.add(g, '#c8b890'); prev = r; }
        }
      }
      root.add(new THREE.Mesh(lb.build(), stdMat({ roughness: 0.9 })));
    }
    // the boat that leaves the harbour during the walk
    const leaver = (() => { const bg = boatGeo(rng(R() * 1e6 | 0), { L: 15, B: 4, kind: 'trawl', accent: '#c8281e', name: '第三 鴎丸', flags: 2 }); const grp = new THREE.Group(); const m = new THREE.Mesh(bg.geo, boatMat); m.castShadow = true; grp.add(m);
      bg.flagPos.forEach((p, i) => { const g = new THREE.PlaneGeometry(1.2, 0.75, 6, 1); g.translate(0.6, 0, 0); const fm = new THREE.Mesh(g, flagMats[i % 4]); fm.position.copy(p); fm.rotation.y = Math.PI / 2 + Math.PI * 0.95; grp.add(fm); });
      root.add(grp); return grp; })();
    const leavePath = new THREE.CatmullRomCurve3([new THREE.Vector3(30, 0, -14), new THREE.Vector3(18, 0, -40), new THREE.Vector3(-12, 0, -82), new THREE.Vector3(-26, 0, -112), new THREE.Vector3(-40, 0, -170), new THREE.Vector3(-30, 0, -320), new THREE.Vector3(10, 0, -560)]);
    const wakeM = new THREE.MeshBasicMaterial({ map: fTex, color: '#f4f8f8', transparent: true, depthWrite: false, opacity: 0.0 });
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(9, 34).rotateX(-Math.PI / 2).translate(0, 0.14, -17), wakeM); wake.userData.noRefl = true; wake.renderOrder = 2; leaver.add(wake);

    // ---------- people ----------
    const fisher = (Rr) => { const o = outfit(Rr, 'casual'); o.fem = false; o.w = 1; o.h = Rr.range(1.62, 1.76); o.shoes = 'boots'; o.shoeCol = Rr.pick(['#e8e6de', '#e8e6de', '#2a2a2a']); o.top = Rr.pick(['#3a4a5a', '#5a5a5a', '#2a3a4a', '#6a4a3a', '#e8e4d8']); o.lower = Rr.pick(['#2a3040', '#3a3a40']); o.details = ['apron:' + Rr.pick(['1e3a5a', '2a2a2a', 'c86a2a', '2a5a3a'])]; o.acc = { hat: Rr.pick(['headband', 'cap', 'cap', null]) }; o.hairKind = Rr.pick(['short', 'buzz']); o.sleeve = o.top; return o; };
    const P = (o, opts) => personParts(rng(R() * 1e6 | 0), { outfit: o, ...opts });
    const vars = [
      P(fisher(rng(R() * 1e6 | 0)), { arms: ['counter', 'counter'], split: 'arms' }), P(fisher(rng(R() * 1e6 | 0)), { arms: ['counter', 'counter'], split: 'arms' }),
      P(fisher(rng(R() * 1e6 | 0)), { arms: ['counter', 'counter'], split: 'arms' }), P('elder', { arms: ['pocket', 'down'] }), P('elder', { arms: ['down', 'down'] }),
      P(fisher(rng(R() * 1e6 | 0)), { pose: 'sit', arms: ['lap', 'lap'] }), P(fisher(rng(R() * 1e6 | 0)), { arms: ['down', 'pocket'] }),
      P('casual', { arms: ['hold', 'hold'] }), P('elder', { pose: 'sit', arms: ['hold', 'hold'] }), P('hoodie', { arms: ['hold', 'pocket'] }),
    ];
    const crowd = new Crowd(vars, stdMat({ roughness: 0.8 }));
    // workers sorting at the tables, two buyers watching, the auctioneer
    { let k = 0; for (let x = MK.x0 + 4; x < MK.x1 - 3; x += 7) { for (const dx of [-1.3, 1.2]) crowd.add(k++ % 3, { x: x + dx + R.range(-0.3, 0.3), y: QY, z: 13.55, ry: Math.PI }, R.pick(['rake', 'look'])); if (R.chance(0.6)) crowd.add(k++ % 3, { x: x + R.range(-1, 1), y: QY, z: 11.45, ry: 0 }, 'rake'); } }
    crowd.add(3, { x: MK.x0 + 9, y: QY, z: 10.2, ry: -0.3 }, 'look'); crowd.add(4, { x: MK.x0 + 10, y: QY, z: 9.8, ry: 0.5 }, 'talk');
    crowd.add(6, { x: MK.x1 - 9, y: QY, z: 10.3, ry: 0.2 }, 'talk');
    // an old fisherman mending a net on a crate, two men talking by a boat
    const mendP = new THREE.Vector3(-30, QY, 0.6);
    crowd.add(5, { x: mendP.x, y: QY - 0.02, z: mendP.z, ry: Math.PI / 2 + 0.3 }, 'read');
    sb.add(boxB(0.62, 0.45, 0.42), '#2a6ab8', [mendP.x, QY, mendP.z]);
    crowd.add(6, { x: 26, y: QY, z: 1.0, ry: 0.4 }, 'talk', { side: 1 }); crowd.add(3, { x: 27, y: QY, z: 1.6, ry: Math.PI + 0.9 }, 'talk', { side: -1 });
    // anglers on the breakwater (sea side) with rods and lines
    const anglers = [{ z: -46, v: 7, sit: false }, { z: -71, v: 8, sit: true }, { z: -94, v: 9, sit: false }];
    const rodB = new Builder();
    for (const a of anglers) {
      const x = BX - 2.2, ry = -Math.PI / 2 + R.range(-0.2, 0.2);
      if (a.sit) { sb.add(boxB(0.55, 0.4, 0.38), '#e8e8e4', [x, BY, a.z]); }
      crowd.add(a.v, { x, y: BY + (a.sit ? -0.02 : 0), z: a.z, ry }, 'look');
      const f = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)), h = new THREE.Vector3(x, BY + (a.sit ? 0.75 : 1.05), a.z).addScaledVector(f, 0.38);
      const tip = h.clone().addScaledVector(f, 3.6).add(new THREE.Vector3(0, 2.6, 0));
      const g = cylB(0.012, 0.025, h.distanceTo(tip), 5); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(h).normalize())); g.translate(h.x, h.y, h.z); rodB.add(g, '#1a1a1a');
      const wpt = tip.clone().addScaledVector(f, 4.5); wpt.y = 0; const lg = cylB(0.003, 0.003, tip.distanceTo(wpt), 3); lg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), wpt.clone().sub(tip).normalize())); lg.translate(tip.x, tip.y, tip.z); rodB.add(lg, '#d8d8d8');
      rodB.add(boxB(0.5, 0.35, 0.32), R.pick(['#e8e8e4', '#3a6aa8']), [x + 0.9, BY, a.z + 0.6]); rodB.add(cylB(0.14, 0.14, 0.3, 8), '#3a6aa8', [x + 0.5, BY, a.z - 0.7]);
    }
    root.add(new THREE.Mesh(rodB.build(), stdMat({ roughness: 0.5 })));
    root.add(crowd.finish());
    // harbour cats
    const cats = new Builder();
    for (const [x, y, z, ry, sit, col] of [[-27.5, QY, 0.9, 0.5, false, '#e8e0d0'], [-44.8, QY + 0.93, 9.5, -0.4, true, '#3a3430'], [BX + 2.3, BY, -30, 2.4, false, '#d8a060'], [BX - 1.6, BY, -72, 1.0, true, '#e8e4dc']]) {
      const g = catGeo(col, sit); g.rotateY(ry); g.translate(x, y, z); cats.add(g, '#fff', [0, 0, 0], [0, 0, 0], [1, 1, 1], { keepColor: true });
    }
    { const cm = new THREE.Mesh(cats.build(), stdMat({ roughness: 0.9 })); cm.castShadow = true; root.add(cm); }
    const stat = new THREE.Mesh(sb.build(), stdMat({ detail: 0.45, detailScale: 1.6, roughness: 0.9, side: THREE.DoubleSide })); stat.castShadow = stat.receiveShadow = true; root.add(stat);

    // ---------- gulls: circling overhead, a few perched on bollards and roofs ----------
    const GG = gullGeos(), gullMat = stdMat({ roughness: 0.7, side: THREE.DoubleSide });
    const NG = 26, NP = 9;
    const gBody = new THREE.InstancedMesh(GG.body, gullMat, NG + NP), gWing = new THREE.InstancedMesh(GG.wing, gullMat, NG * 2 + NP * 2), gLegs = new THREE.InstancedMesh(GG.legs, gullMat, NP);
    for (const m of [gBody, gWing, gLegs]) { m.frustumCulled = false; m.castShadow = true; root.add(m); }
    const flyers = []; for (let i = 0; i < NG; i++) flyers.push({ cx: R.range(-70, 40), cz: R.range(-110, 10), cy: R.range(11, 28), r: R.range(10, 34), sp: R.range(0.1, 0.22) * (R.chance(0.5) ? 1 : -1), ph: R() * TAU, fl: R() * 10 });
    const perched = [];
    for (const [x, z] of bollards.slice(1).filter(() => R.chance(0.5)).slice(0, 5)) perched.push({ x, y: QY + 0.68, z, ry: R() * 6 });
    perched.push({ x: (MK.x0 + MK.x1) / 2 + 6, y: QY + 7.55, z: MK.z0 + 0.6, ry: 2 }, { x: (MK.x0 + MK.x1) / 2 - 3, y: QY + 7.6, z: MK.z0 + 0.9, ry: 0.4 });
    for (let z = -8; z > -60 && perched.length < NP; z -= 23) perched.push({ x: BX + 2.9, y: BY + 0.62, z, ry: R() * 6 });
    gBody.count = NG + perched.length; gWing.count = gBody.count * 2; gLegs.count = perched.length;
    const o3 = new THREE.Object3D(), oW = new THREE.Object3D();
    const setGull = (i, p, ry, pitch, flap, perch, pi) => {
      o3.position.copy(p); o3.rotation.set(pitch, ry, 0, 'YXZ'); o3.scale.setScalar(perch ? 1 : 1.15); o3.updateMatrix(); gBody.setMatrixAt(i, o3.matrix);
      for (const k of [-1, 1]) {
        if (perch) { oW.position.set(k * 0.075, 0.08, 0.1); oW.rotation.set(0.12, k * 1.48, k * 0.25); oW.scale.set(k * 0.62, 1, 0.8); }
        else { oW.position.set(k * 0.06, 0.05, 0.02); oW.rotation.set(0, 0, k * flap); oW.scale.set(k, 1, 1); }
        oW.updateMatrix();
        oW.matrix.premultiply(o3.matrix); gWing.setMatrixAt(i * 2 + (k > 0 ? 1 : 0), oW.matrix);
      }
      if (perch) { gLegs.setMatrixAt(pi, o3.matrix); }
    };

    // ---------- air ----------
    const ct = cloudTex(R() * 100 | 0);
    root.add(mistSheets([{ x: -40, y: 3, z: -420, w: 1400, d: 300, o: 0.12 }, { x: 60, y: 7, z: -700, w: 1600, d: 400, o: 0.14, r: 1.2 }], ct, '#fff4e8'));
    const motes = particleField({ count: 260, box: [20, 8, 20], kind: 'motes', color: '#ffe0b8', size: 0.02, intensity: 1.6, drift: 0.5, fall: 0.01, seed: R() * 1e4 | 0 });
    root.add(motes);

    // ---------- camera: through the market, along the quay, up onto the breakwater to the red lighthouse ----------
    const pts = [[16, QY, 3.4], [4, QY, 3.6], [-10, QY, 3.4], [-24, QY, 3.2], [-38, QY, 3.4], [-45.5, QY, 3.6], [-50, (QY + BY) / 2, 3.5], [-54.6, BY, 1.6], [-56.3, BY, -6], [-56.2, BY, -20], [-55.8, BY, -40], [-56.2, BY, -70], [-56.2, BY, -94], [-57, BY, -103]];
    const path = new Path(pts); const L = path.length;
    const sRamp = path.nearest(-50, 3.5).s, sBw = path.nearest(-56.3, -6).s;
    const keys = [[0, 0], [24, 4], [60, 22], [92, 40], [112, sRamp - 2], [126, sBw + 2], [170, sBw + 36], [214, sBw + 66], [246, L - 12], [270, L - 3], [300, L - 2]];
    const mid = [(MK.x0 + MK.x1) / 2, QY + 1.2, 12.5];
    const looks = [
      { t0: 0, t1: 30, at: mid, w: 0.55, ease: 8 },
      { t0: 38, t1: 62, at: [-14, 2.4, -6], w: 0.55, ease: 8 },
      { t0: 66, t1: 86, at: [mendP.x, QY + 0.7, mendP.z], w: 0.45, ease: 6 },
      { t0: 92, t1: 108, at: [-45, QY + 1.4, 11], w: 0.4, ease: 6 },
      { t0: 132, t1: 160, at: [BX - 16, 0.6, -34], w: 0.42, ease: 8 },
      { t0: 172, t1: 200, at: [BX - 30, 0, -60], w: 0.4, ease: 8 },
      { t0: 204, t1: 236, at: () => leaver.position.clone().add(new THREE.Vector3(0, 2, 0)), w: 0.45, ease: 10 },
      { t0: 248, t1: 305, at: [ISL.x + 2, 4, ISL.z + 6], w: 0.85, ease: 12 },
    ];
    const rig = new Rig(path, keys, looks, { height: 1.62, ahead: 7, pitch: -0.01, wander: 0.8, fov: [[0, 50], [250, 50], [285, 46], [300, 46]] });

    const sw = (x, z, t) => { // swell height at a point (same waves as the shader) for bobbing boats
      let h = 0; const W = [[0.12, 1, 26, 1, 0], [-0.35, 1, 15, 0.45, 1.3], [0.6, 0.8, 8.5, 0.18, 4.1]];
      for (const [dx, dz, len, a, p0] of W) { const l = Math.hypot(dx, dz), k = TAU / len; h += a * Math.sin((dx * x + dz * z) / l * k - t * Math.sqrt(9.81 * k) + p0); }
      const dX = Math.abs(x - calm[0]) - calm[2], dZ = Math.abs(z - calm[1]) - calm[3], m = lerp(0.07, 1, smooth(-4, 14, Math.max(dX, dZ)));
      return h * 0.6 * 0.55 * m;
    };
    let lastT = 0;
    return {
      root, fx: [motes],
      update(t, dt, cam) {
        const s = rig.apply(cam, t);
        crowd.update(t, cam, 120);
        const T = ctx.U.uTime.value;
        for (const b of boats) {
          const h = sw(b.x, b.z, T), hf = sw(b.x + Math.sin(b.ry) * 4, b.z + Math.cos(b.ry) * 4, T);
          b.g.position.y = h + Math.sin(T * 0.8 + b.ph) * 0.02; b.g.rotation.set((h - hf) * 0.08, b.ry, Math.sin(T * 0.6 + b.ph) * 0.012, 'YXZ');
        }
        // the departing boat: starts at 118 s, ~3.6 m/s through the mouth, then out to sea
        const u = clamp((t - 118) / 230, 0, 1), ue = u * u * (3 - 2 * u) * 0.6 + u * 0.4;
        const lp = leavePath.getPointAt(ue), lt = leavePath.getTangentAt(Math.min(0.999, ue));
        leaver.position.set(lp.x, sw(lp.x, lp.z, T) * 0.6, lp.z); leaver.rotation.set(0, Math.atan2(lt.x, lt.z), Math.sin(T * 0.7) * 0.03, 'YXZ');
        wakeM.opacity = clamp((t - 120) / 10, 0, 1) * 0.55 * (0.85 + 0.15 * Math.sin(T * 3));
        // foam breathes with the swell
        for (const f of foams) { const k = Math.sin(T * 0.95 + f.userData.ph); f.position.y = sw(f.position.x, f.position.z, T) + 0.06; f.material.opacity = Math.max(0, k) ** 1.5 * 0.55 + 0.08; f.scale.setScalar(0.9 + 0.15 * Math.max(0, k)); }
        // gulls
        flyers.forEach((g, i) => {
          const a = g.ph + T * g.sp, r = g.r * (1 + 0.15 * Math.sin(T * 0.13 + g.ph));
          const p = new THREE.Vector3(g.cx + Math.cos(a) * r, g.cy + Math.sin(T * 0.3 + g.ph) * 2, g.cz + Math.sin(a) * r * 0.8);
          const ry = Math.atan2(-Math.sin(a) * Math.sign(g.sp), Math.cos(a) * 0.8 * Math.sign(g.sp));
          const fp = (T * 0.25 + g.fl) % 7, flap = fp < 1.4 ? Math.sin(fp * 14) * 0.55 : 0.12 + Math.sin(T * 1.3 + i) * 0.05;
          setGull(i, p, ry, 0, flap, false);
        });
        perched.forEach((g, i) => setGull(NG + i, new THREE.Vector3(g.x, g.y + 0.16, g.z), g.ry + Math.sin(T * 0.4 + i * 3) * 0.6, -0.15, 0, true, i));
        gBody.instanceMatrix.needsUpdate = gWing.instanceMatrix.needsUpdate = gLegs.instanceMatrix.needsUpdate = true;
        lastT = t;
        const cp = cam.position;
        const near = {
          market: clamp(1 - Math.hypot(cp.x - (MK.x0 + MK.x1) / 2, cp.z - 12) / 30, 0, 1),
          surf: clamp(1 - Math.abs(cp.x - (BX - 7)) / 25, 0, 1) * smooth(4, -10, cp.z) + 0.15,
          boat: clamp(1 - leaver.position.distanceTo(cp) / 140, 0, 1) * (t > 116 ? 1 : 0),
          water: clamp(1 - Math.abs(cp.z) / 8, 0, 1) + clamp(1 - Math.abs(cp.x - BX) / 8, 0, 1) * smooth(0, -8, cp.z),
        };
        return { speed: rig.speed, near };
      },
      env(t) {
        const k = smooth(0, 300, t);
        const sd = sunDir.clone(); sd.y += k * 0.06; sd.normalize();
        return {
          sky: { top: '#2a5cac', hor: '#eedcc2', bot: '#a8b8c0', sunDir: sd, sunCol: '#ffe2b0', sunGlow: 2.0, halo: 1.1, cloud: 0.22, cloudCol: '#9aa8bc', cloudLit: '#fff2e0', cloudH: 1.2, cum: 0.9, cumH: 0.1, cumCol: '#9aa4b8', cumLit: '#fff6ea', cumSeed: 2.1, haze: 0.7 },
          fog: { color: '#c4ccd0', density: 0.0021 },
          hemi: { sky: '#b4c8dc', ground: '#7a7062', i: 2.0 },
          sun: { dir: sd, color: '#ffe0b4', i: 4.0, range: 40 },
          exposure: 1.18, bloom: 0.32, thresh: 1.25, rays: 0.4, sat: 1.1, contrast: 1.04, tint: [1.02, 1.0, 0.98], lift: [0.01, 0.012, 0.018], vign: 0.4,
          shTint: [0.92, 0.97, 1.1], hiTint: [1.05, 1.0, 0.95],
          refl: { y: 0 }, wind: 0.7,
        };
      },
    };
  },
};
