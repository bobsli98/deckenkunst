// Small helpers: seeded random, value noise, geometry building.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;

export function rng(seed) {
  let s = seed >>> 0 || 1;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => Math.floor(a + (b - a + 1) * f());
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  f.gauss = () => (f() + f() + f() - 1.5) * 1.15;
  return f;
}

// 2D value noise + fbm (deterministic, seedable through offsets)
function hash2(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; }

// ---- geometry building: collect parts with vertex colours, merge once ----
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export class Builder {
  constructor() { this.parts = []; }
  add(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], opts = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    _e.set(rot[0], rot[1], rot[2], opts.order || 'XYZ'); _q.setFromEuler(_e);
    _m.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(scale[0], scale[1], scale[2]));
    if (opts.pre) g.applyMatrix4(opts.pre);
    g.applyMatrix4(_m);
    if (opts.post) g.applyMatrix4(opts.post);
    const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    const jit = opts.jitter || 0;
    for (let i = 0; i < n; i++) { const j = jit ? 1 + (Math.random() - 0.5) * jit : 1; col[i * 3] = c.r * j; col[i * 3 + 1] = c.g * j; col[i * 3 + 2] = c.b * j; }
    if (!(opts.keepColor && g.attributes.color)) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
    this.parts.push(g);
    return g;
  }
  // add an already-prepared geometry under a matrix
  addMatrix(geo, color, matrix) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    if (!(opts.keepColor && g.attributes.color)) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
    this.parts.push(g);
    return g;
  }
  get empty() { return this.parts.length === 0; }
  build() { if (!this.parts.length) return new THREE.BufferGeometry(); const g = mergeGeometries(this.parts, false); this.parts = []; g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
export { mergeGeometries };

// box with its base at y=0
// world-scale planar uvs picked per face by the dominant normal axis (so textures don't stretch over long boxes)
export function planarUV(g, s = 1) {
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i) * s, y = p.getY(i) * s, z = p.getZ(i) * s;
    if (ay >= ax && ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = z; } else if (ax >= az) { uv[i * 2] = z; uv[i * 2 + 1] = y; } else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
export function boxB(w, h, d) { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); return g; }
export function cylB(rt, rb, h, seg = 10, open = false) { const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open); g.translate(0, h / 2, 0); return g; }

// matrix helper
export function mat(pos, rotY = 0, scale = 1, rotX = 0, rotZ = 0) {
  _e.set(rotX, rotY, rotZ, 'YXZ'); _q.setFromEuler(_e);
  const s = typeof scale === 'number' ? _s.set(scale, scale, scale) : _s.set(scale[0], scale[1], scale[2]);
  return new THREE.Matrix4().compose(new THREE.Vector3(pos[0], pos[1], pos[2]), _q.clone(), s.clone());
}

// a sampled path with arc-length lookup
export class Path {
  constructor(points, closed = false, tension = 0.5) {
    this.curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))), closed, 'centripetal', tension);
    this.length = this.curve.getLength();
    this.curve.arcLengthDivisions = Math.max(200, Math.ceil(this.length * 2));
    this.curve.updateArcLengths();
    this.length = this.curve.getLength();
  }
  at(s, out = new THREE.Vector3()) { return this.curve.getPointAt(clamp(s / this.length, 0, 1), out); }
  tangent(s, out = new THREE.Vector3()) { return this.curve.getTangentAt(clamp(s / this.length, 0, 1), out); }
  // side vector (to the right, horizontal)
  side(s, out = new THREE.Vector3()) { const t = this.tangent(s); return out.set(-t.z, 0, t.x).normalize(); }
  // nearest arc length (coarse) for a point
  nearest(x, z, step = 1) {
    let best = 0, bd = 1e9; const v = new THREE.Vector3();
    for (let s = 0; s <= this.length; s += step) { this.at(s, v); const d = (v.x - x) ** 2 + (v.z - z) ** 2; if (d < bd) { bd = d; best = s; } }
    return { s: best, d: Math.sqrt(bd) };
  }
}

// distance field of a polyline in xz (for path carving), sampled on a grid for speed
export class PathField {
  constructor(path, x0, z0, x1, z1, res = 1, R = 30) {
    this.x0 = x0; this.z0 = z0; this.res = res;
    this.nx = Math.ceil((x1 - x0) / res) + 1; this.nz = Math.ceil((z1 - z0) / res) + 1;
    this.d = new Float32Array(this.nx * this.nz).fill(1e6); this.s = new Float32Array(this.nx * this.nz); this.h = new Float32Array(this.nx * this.nz);
    const v = new THREE.Vector3();
    for (let s = 0; s <= path.length; s += res * 0.5) {
      path.at(s, v);
      const ci = Math.round((v.x - x0) / res), cj = Math.round((v.z - z0) / res), r = Math.ceil(R / res);
      for (let j = Math.max(0, cj - r); j <= Math.min(this.nz - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(this.nx - 1, ci + r); i++) {
        const px = x0 + i * res, pz = z0 + j * res, dd = Math.hypot(px - v.x, pz - v.z), k = j * this.nx + i;
        if (dd < this.d[k]) { this.d[k] = dd; this.s[k] = s; this.h[k] = v.y; }
      }
    }
  }
  sample(x, z) {
    const fx = (x - this.x0) / this.res, fz = (z - this.z0) / this.res;
    const i = clamp(Math.floor(fx), 0, this.nx - 2), j = clamp(Math.floor(fz), 0, this.nz - 2), u = clamp(fx - i, 0, 1), w = clamp(fz - j, 0, 1);
    const k = j * this.nx + i, n = this.nx;
    const bl = (a) => (a[k] * (1 - u) + a[k + 1] * u) * (1 - w) + (a[k + n] * (1 - u) + a[k + n + 1] * u) * w;
    return { d: bl(this.d), h: bl(this.h), s: this.s[k] };
  }
}

// a heightfield ground mesh with vertex colours
export function heightMesh(x0, z0, x1, z1, res, heightFn, colorFn) {
  const nx = Math.ceil((x1 - x0) / res), nz = Math.ceil((z1 - z0) / res);
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = heightFn(x, z); p.setY(i, y);
    colorFn(x, z, y, c); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function disposeTree(obj) {
  const seen = new Set();
  obj.traverse((o) => {
    if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      if (seen.has(m)) continue; seen.add(m);
      for (const k of Object.keys(m)) { const v = m[k]; if (v && v.isTexture && !v.userData.keep && !seen.has(v)) { seen.add(v); v.dispose(); } }
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u.value && u.value.isTexture && !u.value.userData.keep && !seen.has(u.value)) { seen.add(u.value); u.value.dispose(); }
      m.dispose();
    }
    if (o.isInstancedMesh) o.dispose();
  });
}

// make card normals point away from an axis (soft, rounded lighting for foliage)
export function roundNormals(geo, cx = 0, cz = 0, up = 0.6, cy = null) {
  const p = geo.attributes.position, n = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i) - cx, cy === null ? up * 2 : (p.getY(i) - cy), p.getZ(i) - cz);
    if (cy === null) v.y = Math.hypot(v.x, v.z) * 0 + up * Math.max(0.5, Math.hypot(v.x, v.z));
    v.normalize(); n[i * 3] = v.x; n[i * 3 + 1] = v.y; n[i * 3 + 2] = v.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  return geo;
}
