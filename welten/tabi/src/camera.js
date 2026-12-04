// Cinematic camera rig: moves along a path with a smooth speed profile, looks ahead and turns towards points of interest.
import * as THREE from 'three';
import { clamp, smooth, vnoise } from './util.js';

// monotone cubic interpolation through [t, v] keys (Fritsch–Carlson)
export function monotone(keys) {
  const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / Math.max(1e-6, xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  // the first and last key start and end at rest
  m[0] = 0; m[n - 1] = 0;
  return (x) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);

export class Rig {
  /**
   * path: Path; keys: [[time, arcLength], ...]
   * looks: [{ t0, t1, at: [x,y,z] | (t)=>Vector3, w = 1, ease = 4 }]
   * opts: height, ahead (look-ahead distance), pitch (look down), wander (amount of idle head motion), bob, fov keys [[t, fov]]
   */
  constructor(path, keys, looks = [], opts = {}) {
    this.path = path; this.s = monotone(keys); this.looks = looks;
    this.h = opts.height ?? 1.6; this.ahead = opts.ahead ?? 8; this.pitch = opts.pitch ?? -0.04; this.wander = opts.wander ?? 1; this.bob = opts.bob ?? 1;
    this.fov = opts.fov ? monotone(opts.fov) : () => 50; this.heightFn = opts.heightFn || null; this.roll = opts.roll ?? 1;
    this.speed = 0; this.pos = new THREE.Vector3();
  }
  apply(cam, t) {
    const s = this.s(t), s2 = this.s(t + 0.25);
    this.speed = Math.abs(s2 - s) / 0.25;
    const P = this.path.at(s, _p);
    const h = this.heightFn ? this.heightFn(t, s) : this.h;
    // walking bob: tied to distance travelled
    const ph = s * 1.25;
    const bobA = this.bob * clamp(this.speed / 1.2, 0, 1);
    P.y += h + Math.abs(Math.sin(ph * Math.PI)) * 0.025 * bobA;
    P.x += vnoise(t * 0.11, 3.1) * 0.12 * this.wander - 0.06 * this.wander;
    // look ahead along the path
    const A = this.path.at(Math.min(this.path.length, s + this.ahead), _a);
    if (s + this.ahead > this.path.length) { const tg = this.path.tangent(this.path.length); A.addScaledVector(tg, s + this.ahead - this.path.length); }
    A.y += h + this.pitch * this.ahead * 2;
    _d.subVectors(A, P).normalize();
    // points of interest
    const dir = _d.clone();
    for (const L of this.looks) {
      if (t < L.t0 - 0.01 || t > L.t1 + 0.01) continue;
      const e = L.ease ?? 4, w = (L.w ?? 1) * smooth(L.t0, L.t0 + e, t) * (1 - smooth(L.t1 - e, L.t1, t));
      if (w <= 0) continue;
      const at = typeof L.at === 'function' ? L.at(t) : _t.set(L.at[0], L.at[1], L.at[2]);
      const ld = at.clone().sub(P).normalize();
      dir.lerp(ld, Math.min(1, w)).normalize();
    }
    // idle head wander
    const wy = (vnoise(t * 0.05, 1.7) - 0.5) * 0.22 * this.wander, wp = (vnoise(t * 0.07, 8.3) - 0.5) * 0.08 * this.wander;
    const yaw = Math.atan2(dir.x, dir.z) + wy, pit = Math.asin(clamp(dir.y, -1, 1)) + wp;
    dir.set(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit));
    cam.position.copy(P);
    _m.lookAt(P, _t.copy(P).add(dir), _up);
    cam.quaternion.setFromRotationMatrix(_m);
    // slight roll from path curvature
    if (this.roll) { const t1 = this.path.tangent(s), t2 = this.path.tangent(Math.min(this.path.length, s + 3)); const curv = t1.x * t2.z - t1.z * t2.x; cam.rotateZ(clamp(curv * 0.15, -0.03, 0.03)); }
    const f = this.fov(t); if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    this.pos.copy(P);
    return s;
  }
}
