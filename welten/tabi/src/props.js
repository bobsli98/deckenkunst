// Reusable Japanese props, built as merged vertex-coloured geometries (good for instancing).
import * as THREE from 'three';
import { Builder, boxB, cylB, rng, TAU, mergeGeometries } from './util.js';

export const COL = {
  shu: '#ee6428', shuDark: '#a02c12', black: '#1b1714', stone: '#8d8a82', stoneDark: '#6c6a64', moss: '#5f7236',
  wood: '#6b4a30', woodDark: '#3b2a1e', woodLight: '#a98058', plaster: '#ece6d8', roof: '#3c4046', copper: '#5c8a78', straw: '#c9b07a', white: '#f2efe8',
};

// bent box (for kasagi lintels and roof ridges): y += k * x^2
function bentBox(w, h, d, k, segs = 16) {
  const g = new THREE.BoxGeometry(w, h, d, segs, 1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + k * x * x); }
  g.computeVertexNormals();
  return g;
}

// Inari-style torii (myojin). Size: pillar height h. Returns geometry with vertex colours, base at y=0, spanning x.
export function toriiGeo({ h = 2.7, span = 1.9, r = 0.13, black = COL.black, shu = COL.shu, seg = 10 } = {}) {
  const b = new Builder();
  for (const sx of [-1, 1]) {
    const lean = 0.015 * sx;
    b.add(cylB(r * 0.95, r, h, seg), shu, [sx * span / 2, 0, 0], [0, 0, -lean]);
    b.add(cylB(r * 1.25, r * 1.3, h * 0.13, seg), black, [sx * span / 2, 0, 0]); // nemaki
    b.add(cylB(r * 1.15, r * 1.15, 0.06, seg), black, [sx * span / 2 - lean * h * 0.15, h * 0.13, 0]);
  }
  // nuki (tie beam), passes through the pillars
  b.add(boxB(span + r * 5, r * 1.1, r * 0.9), shu, [0, h * 0.74, 0]);
  // gakuzuka (centre strut)
  b.add(boxB(r * 0.9, h * 0.13, r * 0.8), shu, [0, h * 0.78, 0]);
  // shimaki (lower lintel) and kasagi (upper, black, curved)
  b.add(bentBox(span + r * 7, r * 1.0, r * 1.4, 0.035), shu, [0, h * 0.94, 0]);
  b.add(bentBox(span + r * 9, r * 0.9, r * 1.7, 0.05), black, [0, h * 0.94 + r * 0.95, 0]);
  return b.build();
}

export function stoneLanternGeo(R, { h = 2.0, moss = 0.4 } = {}) {
  const b = new Builder(), s = h / 2.0, st = COL.stone, md = new THREE.Color(st).lerp(new THREE.Color(COL.moss), moss).getHex();
  b.add(cylB(0.42 * s, 0.48 * s, 0.18 * s, 6), md, [0, 0, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.1 });
  b.add(cylB(0.32 * s, 0.38 * s, 0.14 * s, 6), md, [0, 0.18 * s, 0]);
  b.add(cylB(0.12 * s, 0.14 * s, 0.75 * s, 8), st, [0, 0.32 * s, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.08 });
  b.add(cylB(0.32 * s, 0.2 * s, 0.12 * s, 6), st, [0, 1.07 * s, 0]);
  // fire box with openings (dark inset boxes)
  b.add(boxB(0.36 * s, 0.32 * s, 0.36 * s), st, [0, 1.19 * s, 0], [0, Math.PI / 4, 0]);
  b.add(boxB(0.2 * s, 0.18 * s, 0.38 * s), '#1d1a16', [0, 1.26 * s, 0], [0, Math.PI / 4, 0]);
  b.add(boxB(0.38 * s, 0.18 * s, 0.2 * s), '#1d1a16', [0, 1.26 * s, 0], [0, Math.PI / 4, 0]);
  // roof (kasa): flattened 6-sided cone with upturned feel
  const roof = new THREE.ConeGeometry(0.58 * s, 0.32 * s, 6, 1); roof.translate(0, 0.16 * s, 0);
  b.add(roof, md, [0, 1.5 * s, 0]);
  b.add(new THREE.SphereGeometry(0.09 * s, 8, 6), st, [0, 1.86 * s, 0], [0, 0, 0], [1, 1.4, 1]);
  return b.build();
}

// sitting fox (kitsune) on a pedestal, with a red bib
export function foxGeo({ h = 1.0 } = {}) {
  const b = new Builder(), s = h, st = '#9a968c', red = '#c22a18';
  b.add(boxB(0.55 * s, 0.5 * s, 0.4 * s), '#7d7a72', [0, 0, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.1 });
  b.add(boxB(0.62 * s, 0.08 * s, 0.47 * s), '#86837a', [0, 0.5 * s, 0]);
  const y0 = 0.58 * s;
  b.add(new THREE.SphereGeometry(0.17 * s, 10, 8), st, [0, y0 + 0.2 * s, -0.02 * s], [0.25, 0, 0], [0.9, 1.6, 1]); // body
  b.add(new THREE.SphereGeometry(0.13 * s, 8, 6), st, [0, y0 + 0.07 * s, 0.04 * s], [0, 0, 0], [1.3, 0.6, 1.4]); // haunches
  b.add(new THREE.SphereGeometry(0.1 * s, 10, 8), st, [0, y0 + 0.5 * s, 0.05 * s]); // head
  const snout = new THREE.ConeGeometry(0.055 * s, 0.17 * s, 8); snout.rotateX(Math.PI / 2);
  b.add(snout, st, [0, y0 + 0.47 * s, 0.17 * s]);
  for (const sx of [-1, 1]) { const ear = new THREE.ConeGeometry(0.04 * s, 0.13 * s, 4); b.add(ear, st, [sx * 0.055 * s, y0 + 0.62 * s, 0.03 * s], [0, 0, -sx * 0.25]); }
  for (const sx of [-1, 1]) b.add(cylB(0.03 * s, 0.035 * s, 0.32 * s, 6), st, [sx * 0.07 * s, y0, 0.1 * s], [0.1, 0, 0]);
  // tail curling up the back
  const tail = new THREE.TorusGeometry(0.14 * s, 0.06 * s, 6, 10, Math.PI * 1.1); tail.rotateY(Math.PI / 2);
  b.add(tail, st, [0, y0 + 0.16 * s, -0.12 * s], [0, 0, 0], [1, 1.3, 1]);
  // red bib
  const bib = new THREE.ConeGeometry(0.13 * s, 0.15 * s, 10, 1, true); bib.rotateX(Math.PI);
  b.add(bib, red, [0, y0 + 0.36 * s, 0.03 * s], [-0.25, 0, 0]);
  return b.build();
}

// shimenawa: thick straw rope sagging between two points (local x from -w/2..w/2), with shide paper zigzags
export function shimenawaGeo(w, sag = 0.2, r = 0.08) {
  const b = new Builder();
  const pts = []; for (let i = 0; i <= 16; i++) { const u = i / 16, x = (u - 0.5) * w; pts.push(new THREE.Vector3(x, -sag * (1 - (2 * u - 1) ** 2), 0)); }
  const curve = new THREE.CatmullRomCurve3(pts);
  b.add(new THREE.TubeGeometry(curve, 32, r, 8), COL.straw);
  b.add(new THREE.TubeGeometry(curve, 32, r * 0.6, 6), '#b49a62', [0, -r * 0.4, r * 0.4]);
  const n = Math.max(2, Math.round(w / 0.7));
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, p = curve.getPoint(u);
    for (let k = 0; k < 4; k++) b.add(new THREE.PlaneGeometry(0.06, 0.07), '#ffffff', [p.x + (k % 2 ? 0.03 : -0.03), p.y - r - 0.04 - k * 0.07, 0.01]);
  }
  return b.build();
}

// gabled/hipped roof made of two sloped slabs with an upturned ridge – returns into builder
export function roofInto(b, { x = 0, y = 0, z = 0, w = 6, d = 5, pitch = 0.5, over = 0.9, thick = 0.18, color = COL.roof, ridge = true, rotY = 0, hip = true }) {
  const half = d / 2 + over, rise = half * pitch, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  const m = new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z);
  for (const sd of [-1, 1]) {
    const g = bentBox(w + over * 2, thick, slope, 0.012);
    g.translate(0, 0, sd * slope / 2);
    g.rotateX(sd * ang);
    g.translate(0, rise, 0);
    b.add(g, color, [0, 0, 0], [0, 0, 0], [1, 1, 1], { post: m, jitter: 0.06 });
  }
  if (hip) for (const sx of [-1, 1]) {
    const tri = new THREE.BufferGeometry();
    const W = w / 2 + over;
    tri.setAttribute('position', new THREE.Float32BufferAttribute([sx * W, 0, -half, sx * W, 0, half, sx * (W - 0.01), rise * 0.95, 0], 3));
    tri.computeVertexNormals();
    b.add(tri, color, [0, 0, 0], [0, 0, 0], [1, 1, 1], { post: m });
    const tri2 = tri.clone(); tri2.scale(1, 1, 1); const idx = tri2.attributes.position.array; [idx[0], idx[3]] = [idx[3], idx[0]];
    b.add(tri2, color, [0, 0, 0], [0, 0, 0], [1, 1, 1], { post: m });
  }
  if (ridge) b.add(bentBox(w + over * 2.4, thick * 1.8, thick * 1.8, 0.02), '#2a2d31', [0, rise + thick * 0.6, 0], [0, 0, 0], [1, 1, 1], { post: m });
}

// small shrine hall (haiden): raised floor, vermilion posts, white walls, big roof
export function shrineGeo(R, { w = 6, d = 4.5, h = 3.0 } = {}) {
  const b = new Builder();
  b.add(boxB(w + 1, 0.5, d + 1), COL.stoneDark, [0, 0, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.08 });
  b.add(boxB(w + 0.4, 0.15, d + 0.4), COL.woodDark, [0, 0.5, 0]);
  const nx = 4, nz = 3;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if (j > 0 && j < nz - 1 && i > 0 && i < nx - 1) continue;
    b.add(cylB(0.14, 0.14, h, 10), COL.shu, [(i / (nx - 1) - 0.5) * w, 0.65, (j / (nz - 1) - 0.5) * d]);
  }
  // walls on back and sides (white), front open with lattice
  b.add(boxB(w, h * 0.8, 0.1), COL.plaster, [0, 0.65, -d / 2]);
  for (const sx of [-1, 1]) b.add(boxB(0.1, h * 0.8, d), COL.plaster, [sx * w / 2, 0.65, 0]);
  b.add(boxB(w, 0.18, 0.18), COL.shu, [0, 0.65 + h - 0.1, d / 2]);
  b.add(boxB(w, 0.12, 0.14), COL.shu, [0, 0.65 + h * 0.8, d / 2]);
  // interior dark
  b.add(boxB(w - 0.3, h * 0.8, d - 0.3), '#2b211a', [0, 0.65, 0]);
  // lattice doors
  for (let i = 0; i < 12; i++) b.add(boxB(0.04, h * 0.7, 0.04), COL.shu, [(i / 11 - 0.5) * (w - 0.6), 0.75, d / 2 - 0.05]);
  // offering box & steps
  b.add(boxB(1.2, 0.6, 0.6), COL.woodDark, [0, 0.65, d / 2 + 0.6]);
  for (let k = 0; k < 3; k++) b.add(boxB(2.2, 0.17, 0.35), COL.stone, [0, k * 0.17, d / 2 + 1.4 - k * 0.3]);
  roofInto(b, { y: 0.65 + h, w, d, pitch: 0.55, over: 1.1, color: '#40464a' });
  // suzu bell and rope
  b.add(new THREE.SphereGeometry(0.16, 10, 8), '#c9a646', [0, 0.65 + h - 0.45, d / 2 + 0.35]);
  b.add(cylB(0.04, 0.04, h - 0.8, 6), '#d24a3a', [0.03, 0.85, d / 2 + 0.35]);
  b.add(cylB(0.04, 0.04, h - 0.8, 6), '#f4f0e6', [-0.03, 0.85, d / 2 + 0.35]);
  return b.build();
}

// five-storey pagoda
// hip roof with upturned corners: square of side `size`, rising `rise` to the centre (base at y=0, open underneath)
export function hipRoofGeo(size, rise, curl = 0.35, segs = 14) {
  const g = new THREE.PlaneGeometry(size, size, segs, segs); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, h = size / 2;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / h, z = p.getZ(i) / h, d = Math.max(Math.abs(x), Math.abs(z));
    // concave slope (steeper near the ridge) plus corners that sweep upwards
    const y = rise * Math.pow(Math.max(0, 1 - d), 1.35) + rise * curl * Math.pow(Math.min(1, Math.abs(x) * Math.abs(z)), 2.2);
    p.setY(i, y);
  }
  g.computeVertexNormals();
  return g;
}

// five-storey pagoda: vermilion body, white panels, wide dark roofs with upturned eaves, bronze spire
export function pagodaGeo({ h = 30, color = '#b8401f', roof = '#2c3034' } = {}) {
  const b = new Builder(); const levels = 5, s = h / 30;
  b.add(boxB(11 * s, 1.3 * s, 11 * s), COL.stoneDark, [0, 0, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.06 });
  let y = 1.3 * s, w = 6.8 * s;
  const lh = 3.7 * s;
  for (let i = 0; i < levels; i++) {
    const bh = lh * 0.55;
    b.add(boxB(w, bh, w), color, [0, y, 0]);
    // white wall panels between the posts
    for (const [rx, rz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) b.add(boxB(rz ? w * 0.3 : 0.04, bh * 0.6, rx ? w * 0.3 : 0.04), '#ece4d4', [rx * (w / 2 + 0.01) + (rz ? w * 0.27 : 0), y + bh * 0.2, rz * (w / 2 + 0.01) + (rx ? w * 0.27 : 0)]);
    // bracket band and roof
    b.add(boxB(w * 1.12, lh * 0.1, w * 1.12), color, [0, y + bh, 0]);
    const rs = w * 2.25 + 1.6 * s;
    b.add(hipRoofGeo(rs, lh * 0.42, 0.55), roof, [0, y + bh + lh * 0.05, 0]);
    b.add(boxB(rs * 0.97, lh * 0.06, rs * 0.97), '#1c1f22', [0, y + bh + lh * 0.02, 0]); // roof underside
    y += lh; w *= 0.86;
  }
  // sorin spire with nine rings
  b.add(cylB(0.22 * s, 0.3 * s, h * 0.3, 8), '#6a5a34', [0, y - lh * 0.4, 0]);
  for (let k = 0; k < 9; k++) b.add(cylB(0.6 * s, 0.6 * s, 0.14 * s, 12), '#8a7848', [0, y + k * (h * 0.22 / 9), 0]);
  b.add(new THREE.SphereGeometry(0.4 * s, 10, 8), '#8a7848', [0, y + h * 0.25, 0]);
  return b.build();
}

// simple Japanese house (minka): walls, timber frame, tiled gable roof
export function houseGeo(R, { w = 6, d = 7, h = 3, floors = 1, roof = '#3d4247', wall = COL.plaster, frame = COL.woodDark } = {}) {
  const b = new Builder(), H = h * floors;
  b.add(boxB(w, H, d), wall, [0, 0, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.04 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(boxB(0.16, H, 0.16), frame, [sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05)]);
  for (let f = 1; f <= floors; f++) b.add(boxB(w + 0.04, 0.16, d + 0.04), frame, [0, f * h - 0.3, 0]);
  b.add(boxB(w * 0.5, h * 0.5, 0.05), '#2c2620', [0, h * 0.15, d / 2 + 0.01]);
  roofInto(b, { y: H, w, d, pitch: 0.5, over: 0.6, color: roof, hip: R() < 0.5 });
  return b.build();
}

// ---------- vegetation (geometries meant for alpha-tested foliage) ----------
// crossed quads cluster; returns geometry (uv 0..1 each), centered at origin
export function crossQuads(w, h, n = 3, yOff = 0) {
  const parts = [];
  for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2 + yOff, 0); g.rotateY((i / n) * Math.PI); parts.push(g); }
  return mergeGeometries(parts);
}

// cedar (sugi): straight trunk + conical crown of foliage cards. Two geometries: trunk (vertex colour) and crown (uv'd cards)
export function cedarGeos(R, { h = 26 } = {}) {
  const tb = new Builder();
  tb.add(cylB(0.22, 0.45, h, 9), '#5a3a28', [0, -0.5, 0], [0, 0, 0], [1, 1, 1], { jitter: 0.12 });
  const cards = [];
  const n = 22;
  for (let i = 0; i < n; i++) {
    const u = i / n, y = h * (0.35 + u * 0.62), r = (1 - u) * 3.4 + 0.6, a = i * 2.4 + R() * 0.5;
    const s = 1.6 + (1 - u) * 2.4;
    const g = new THREE.PlaneGeometry(s * 1.4, s); g.rotateY(a + Math.PI / 2); g.rotateZ(0);
    g.translate(Math.cos(a) * r * 0.6, y, Math.sin(a) * r * 0.6);
    cards.push(g);
    const g2 = new THREE.PlaneGeometry(s * 1.2, s * 0.9); g2.rotateX(-Math.PI / 2 + 0.3); g2.rotateY(a);
    g2.translate(Math.cos(a) * r * 0.45, y + 0.3, Math.sin(a) * r * 0.45); cards.push(g2);
  }
  const top = new THREE.PlaneGeometry(1.6, 3); top.translate(0, h + 0.8, 0); cards.push(top); const top2 = top.clone(); top2.rotateY(Math.PI / 2); cards.push(top2);
  return { trunk: tb.build(), crown: mergeGeometries(cards) };
}
// broadleaf tree: trunk + branches + clumps of cards
export function broadleafGeos(R, { h = 9, spread = 4, lean = 0.1, branches = 5, bark = '#4a3a2c' } = {}) {
  const tb = new Builder(), cards = [];
  const trunkH = h * 0.55;
  tb.add(cylB(0.12, 0.25, trunkH, 7), bark, [0, -0.3, 0], [lean, 0, lean * 0.5], [1, 1, 1], { jitter: 0.1 });
  const top = new THREE.Vector3(Math.sin(lean * 0.5) * trunkH * 0.5, trunkH - 0.3, Math.sin(lean) * trunkH);
  for (let i = 0; i < branches; i++) {
    const a = (i / branches) * TAU + R() * 0.8, el = R.range(0.5, 1.0), len = R.range(spread * 0.5, spread);
    const dir = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const g = cylB(0.04, 0.1, len, 5); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.applyQuaternion(q); g.translate(top.x, top.y - 0.5, top.z);
    tb.add(g, bark);
    const end = top.clone().addScaledVector(dir, len);
    for (let k = 0; k < 4; k++) {
      const s = R.range(1.8, 3.0), c = end.clone().add(new THREE.Vector3(R.range(-1, 1), R.range(-0.4, 0.8), R.range(-1, 1)));
      const g1 = new THREE.PlaneGeometry(s, s); g1.rotateY(R() * Math.PI); g1.translate(c.x, c.y, c.z); cards.push(g1);
      const g2 = new THREE.PlaneGeometry(s, s); g2.rotateX(-Math.PI / 2); g2.rotateY(R() * Math.PI); g2.translate(c.x, c.y + 0.2, c.z); cards.push(g2);
    }
  }
  for (let k = 0; k < 6; k++) { const s = R.range(2.2, 3.2), g1 = new THREE.PlaneGeometry(s, s); g1.rotateY(R() * Math.PI); g1.translate(top.x + R.range(-1, 1), top.y + R.range(0.5, 2.5), top.z + R.range(-1, 1)); cards.push(g1); }
  return { trunk: tb.build(), crown: mergeGeometries(cards) };
}

// instancing helper: list of {x,y,z,ry,s,sy?,rx?,rz?, color?}
export function instanced(geo, material, list, { shadow = true, receive = true, depth = null } = {}) {
  const m = new THREE.InstancedMesh(geo, material, Math.max(1, list.length));
  const o = new THREE.Object3D();
  let colors = false;
  list.forEach((p, i) => {
    o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ');
    const s = p.s ?? 1; o.scale.set(p.sx ?? s, p.sy ?? s, p.sz ?? s); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    if (p.color) { m.setColorAt(i, new THREE.Color(p.color)); colors = true; }
  });
  m.count = list.length;
  if (colors && m.instanceColor) m.instanceColor.needsUpdate = true;
  m.castShadow = shadow; m.receiveShadow = receive;
  if (depth) m.customDepthMaterial = depth;
  m.computeBoundingSphere();
  return m;
}

// wagasa / nodate-gasa (big red parasol): open cone with ribs
export function parasolGeo({ r = 1.6, h = 2.4, color = '#c8241a' } = {}) {
  const b = new Builder();
  b.add(cylB(0.035, 0.035, h, 6), '#6b4a2a');
  const c = new THREE.ConeGeometry(r, r * 0.42, 24, 1, true); c.translate(0, r * 0.21, 0);
  b.add(c, color, [0, h - 0.1, 0]);
  const c2 = c.clone(); c2.scale(0.98, 0.98, 0.98); const idx = c2.index ? c2.toNonIndexed() : c2; const p = idx.attributes.position.array; for (let i = 0; i < p.length; i += 9) { [p[i], p[i + 3]] = [p[i + 3], p[i]]; [p[i + 1], p[i + 4]] = [p[i + 4], p[i + 1]]; [p[i + 2], p[i + 5]] = [p[i + 5], p[i + 2]]; }
  idx.computeVertexNormals(); b.add(idx, '#e8d2a0', [0, h - 0.12, 0]);
  return b.build();
}

// A stylised person, base at y=0, facing +z.
//  style: 'coat' (long coat), 'jacket', 'skirt'; pose: 'stand', 'sit' (on a seat at y≈0.45) or a walk phase -1..1 (stride)
//  bag: shoulder bag; arm: 'down' | 'umbrella' (right forearm raised forward to hold an umbrella)
export function personGeo(R, { coat = '#2a2c33', pants = '#1c1d22', skin = '#c99c82', hair = '#16120f', shoes = '#121214', h = 1.7, style = null, pose = 'stand', bag = null, arm = 'down', longHair = null } = {}) {
  const b = new Builder(), s = h / 1.7, sit = pose === 'sit', stride = typeof pose === 'number' ? pose : 0;
  style = style || (R() < 0.3 ? 'skirt' : R() < 0.5 ? 'jacket' : 'coat');
  longHair = longHair ?? (style === 'skirt' ? R() < 0.7 : R() < 0.1);
  const hipY = 0.86 * s;
  // legs: thigh + shin as tapered cylinders, rotated at the hip (and knee when seated)
  for (const side of [-1, 1]) {
    const x = side * 0.09 * s;
    if (sit) {
      const thigh = cylB(0.075 * s, 0.065 * s, 0.44 * s, 7); thigh.rotateX(Math.PI / 2);
      b.add(thigh, pants, [x, 0.45, 0.0]);
      b.add(cylB(0.055 * s, 0.065 * s, 0.45, 7), pants, [x, 0.0, 0.42 * s]);
      b.add(boxB(0.09 * s, 0.07, 0.24 * s), shoes, [x, 0, 0.48 * s]);
    } else {
      const a = stride * side * 0.32;
      const leg = new Builder();
      leg.add(cylB(0.055 * s, 0.075 * s, hipY, 7), pants, [0, 0, 0]);
      leg.add(boxB(0.095 * s, 0.07 * s, 0.25 * s), shoes, [0, 0, 0.05 * s]);
      const lg = leg.build(); lg.translate(0, -hipY, 0); lg.rotateX(-a); lg.translate(x, hipY, 0);
      b.add(lg, '#ffffff', [0, 0, 0], [0, 0, 0], [1, 1, 1], { keepColor: true });
    }
  }
  // torso as a lathe: hip – waist – chest – shoulders – neck
  const coatLen = style === 'coat' ? 0.45 : style === 'skirt' ? 0.32 : 0.05;
  const pts = [[0.001, hipY - coatLen * s], [(style === 'coat' ? 0.2 : style === 'skirt' ? 0.24 : 0.17) * s, hipY - coatLen * s], [0.17 * s, hipY], [0.155 * s, hipY + 0.17 * s], [0.18 * s, hipY + 0.38 * s], [0.2 * s, hipY + 0.5 * s], [0.13 * s, hipY + 0.57 * s], [0.05 * s, hipY + 0.6 * s], [0.001, hipY + 0.6 * s]];
  const torso = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 10);
  torso.scale(1, 1, 0.66);
  if (sit) { torso.translate(0, 0.45 - hipY, -0.02); }
  b.add(torso, style === 'skirt' ? coat : coat);
  if (style === 'skirt') b.add(cylB(0.19 * s, 0.25 * s, 0.32 * s, 10), pants === '#1c1d22' ? '#3a3040' : pants, [0, (sit ? 0.45 : hipY) - 0.32 * s, sit ? 0.12 : 0], [sit ? 1.2 : 0, 0, 0], [1, 1, 0.75]);
  const top = (sit ? 0.45 : hipY) + 0.6 * s;
  // arms: upper + forearm, swinging opposite to the legs
  for (const side of [-1, 1]) {
    const arm2 = new Builder(), L1 = 0.3 * s, L2 = 0.28 * s;
    arm2.add(cylB(0.05 * s, 0.06 * s, L1, 6), coat, [0, -L1, 0]);
    const raise = arm === 'umbrella' && side === 1;
    const fore = new Builder(); fore.add(cylB(0.04 * s, 0.05 * s, L2, 6), coat, [0, -L2, 0]); fore.add(new THREE.SphereGeometry(0.038 * s, 7, 6), skin, [0, -L2 - 0.03 * s, 0], [0, 0, 0], [0.8, 1.2, 1]);
    const fg = fore.build(); fg.rotateX(raise ? -1.45 : sit ? -1.2 : -0.15); fg.translate(0, -L1, 0);
    arm2.add(fg, '#fff', [0, 0, 0], [0, 0, 0], [1, 1, 1], { keepColor: true });
    const ag = arm2.build(); ag.rotateZ(side * 0.09); ag.rotateX(raise ? -0.35 : stride * side * -0.35 + (sit ? -0.3 : 0)); ag.translate(side * 0.2 * s, top - 0.06 * s, 0);
    b.add(ag, '#fff', [0, 0, 0], [0, 0, 0], [1, 1, 1], { keepColor: true });
  }
  // neck, collar, head and hair (hair has volume: the back of the head is what we mostly see)
  b.add(cylB(0.042 * s, 0.048 * s, 0.1 * s, 8), skin, [0, top - 0.03 * s, 0]);
  if (style !== 'skirt') { const col = new THREE.TorusGeometry(0.07 * s, 0.028 * s, 6, 14); col.rotateX(Math.PI / 2); col.scale(1, 1, 0.8); b.add(col, new THREE.Color(coat).multiplyScalar(0.75), [0, top - 0.005 * s, 0]); }
  const hy = top + 0.16 * s;
  b.add(new THREE.SphereGeometry(0.095 * s, 14, 11), skin, [0, hy, 0.012 * s], [0, 0, 0], [0.86, 1.1, 0.98]);
  const kind = longHair ? 'long' : R() < 0.25 ? 'bob' : R() < 0.15 ? 'cap' : 'short';
  if (kind === 'cap') {
    b.add(new THREE.SphereGeometry(0.106 * s, 14, 8, 0, TAU, 0, Math.PI * 0.52), R.pick(['#2a2a2e', '#5a4a3a', '#3a4a5a', '#7a2a2a']), [0, hy + 0.02 * s, 0], [-0.12, 0, 0], [0.95, 1.0, 1.02]);
  } else {
    // skull cover: sphere cap tilted back so it reaches low at the nape, with a fringe at the front
    b.add(new THREE.SphereGeometry(0.104 * s, 14, 11, 0, TAU, 0, Math.PI * 0.62), hair, [0, hy + 0.012 * s, -0.008 * s], [-0.55, 0, 0], [0.93, 1.08, 1.04]);
    b.add(new THREE.SphereGeometry(0.1 * s, 12, 8, 0, TAU, 0, Math.PI * 0.5), hair, [0, hy + 0.035 * s, 0.01 * s], [0.2, 0, 0], [0.92, 0.9, 1.02]);
    if (kind === 'bob') b.add(cylB(0.1 * s, 0.11 * s, 0.13 * s, 12), hair, [0, hy - 0.11 * s, -0.012 * s], [0, 0, 0], [1, 1, 0.92]);
    if (kind === 'long') { b.add(cylB(0.095 * s, 0.115 * s, 0.3 * s, 12), hair, [0, hy - 0.27 * s, -0.035 * s], [0.08, 0, 0], [1, 1, 0.62]); }
  }
  if (bag) { const bg = boxB(0.08 * s, 0.24 * s, 0.3 * s); b.add(bg, bag, [-0.24 * s, (sit ? 0.45 : hipY) - 0.05 * s, 0.02]); }
  return b.build();
}
export function umbrellaGeo({ color = '#e8e8ea', r = 0.55, clear = false } = {}) {
  const b = new Builder();
  b.add(cylB(0.008, 0.008, 0.95, 5), '#2a2a2a', [0, 0, 0]);
  b.add(new THREE.TorusGeometry(0.035, 0.008, 4, 8, Math.PI), '#2a2a2a', [0.035, 0, 0], [0, 0, Math.PI]);
  // canopy: 8 panels sagging between the ribs
  const N = 8, prof = [];
  for (let i = 0; i <= 6; i++) { const u = i / 6; prof.push(new THREE.Vector2(r * u, 0.3 * (1 - u * u) - 0.02)); }
  const c = new THREE.LatheGeometry(prof.reverse(), N); c.translate(0, 0.66, 0);
  b.add(c, color);
  for (let i = 0; i < N; i++) { const a = (i / N) * TAU; b.add(cylB(0.006, 0.006, 0.04, 3), '#222', [Math.cos(a) * r, 0.62, Math.sin(a) * r]); }
  b.add(cylB(0.012, 0.004, 0.08, 5), '#222', [0, 0.96, 0]);
  return b.build();
}
