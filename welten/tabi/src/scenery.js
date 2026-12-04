// Shared scenery: distant mountain ridges (painted, misty layers), foliage materials, mist sheets, rocks.
import * as THREE from 'three';
import { stdMat, foliageDepth } from './mats.js';
import { fbm, rng, TAU } from './util.js';

// Layers of mountain silhouettes on arcs around a centre. Unlit, coloured by layer and height (mist at the base).
export function ridges({ cx = 0, cz = 0, dir = 0, spread = Math.PI * 1.2, layers = [], seed = 1, base = -60 }) {
  const grp = new THREE.Group();
  layers.forEach((L, li) => {
    const n = 160, pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, a = dir - spread / 2 + u * spread;
      const x = cx + Math.sin(a) * L.dist, z = cz - Math.cos(a) * L.dist;
      let h = L.h * (0.35 + 0.65 * Math.pow(fbm(u * L.freq + li * 17.3 + seed, li * 3.1, 5), 1.4) * 1.3);
      if (L.peak) { const d = (u - L.peak.u) / L.peak.w; h = Math.max(h, L.peak.h * Math.max(0, 1 - Math.abs(d)) ** 1.15); }
      pos.push(x, base, z, x, h, z); uv.push(u, 0, u, h / Math.max(1, L.h));
      if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      uniforms: { cTop: { value: new THREE.Color(L.top) }, cBot: { value: new THREE.Color(L.bot) }, mist: { value: L.mist ?? 0.5 }, snow: { value: L.snow ?? 0 }, snowCol: { value: new THREE.Color(L.snowCol || '#ffffff') }, peakH: { value: L.peak ? L.peak.h : 1e5 }, base: { value: base }, lit: { value: new THREE.Color(L.lit || '#000000') } },
      side: THREE.DoubleSide, depthWrite: true, fog: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform vec3 cTop, cBot, snowCol, lit; uniform float mist, snow, peakH, base; varying vec3 vP;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          float k = clamp((vP.y - base) / max(1.0, peakH - base), 0.0, 1.0);
          float hh = smoothstep(base, base + (peakH - base) * 0.9, vP.y);
          vec3 c = mix(cBot, cTop, pow(clamp((vP.y - base) / 300.0, 0.0, 1.0), 0.7));
          if (snow > 0.0) { float sn = smoothstep(peakH * (1.0 - snow) - 15.0, peakH * (1.0 - snow) + 15.0, vP.y + (h21(floor(vP.xz * 0.05)) - 0.5) * 40.0); c = mix(c, snowCol, sn); }
          c += lit * smoothstep(0.0, 1.0, k);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -5; mesh.frustumCulled = false;
    grp.add(mesh);
  });
  return grp;
}

// alpha-tested foliage material + depth material for shadows
export function foliage(map, { wind = 0.25, windH = 10, windF = 1, color = '#ffffff', emissive = 0.06, alphaTest = 0.45, shadow = true } = {}) {
  const m = stdMat({ map, alphaTest, side: THREE.DoubleSide, vertexColors: false, color, wind, windH, windF, roughness: 0.9 });
  m.alphaToCoverage = true; // soft leaf edges when MSAA is on
  m.emissive = new THREE.Color(color).multiplyScalar(emissive); m.emissiveMap = map;
  const d = shadow ? foliageDepth(map, alphaTest, wind, windH, windF) : null;
  return { m, d };
}

// soft mist sheets: big horizontal planes with a cloudy texture
export function mistSheets(list, tex, color = '#ffffff') {
  const grp = new THREE.Group();
  for (const s of list) {
    const m = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(color).multiplyScalar(s.i ?? 1), transparent: true, opacity: s.o ?? 0.5, depthWrite: false, fog: s.fog ?? true });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.d), m); p.rotation.x = -Math.PI / 2; p.rotation.z = s.r || 0; p.position.set(s.x, s.y, s.z); p.renderOrder = 3; p.userData.noRefl = true;
    grp.add(p);
  }
  return grp;
}

// lumpy rock geometry
export function rockGeo(R, { r = 1, flat = 0.7, detail = 1, cut = 5 } = {}) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position, v = new THREE.Vector3(), o = R() * 100;
  const cuts = []; for (let i = 0; i < cut; i++) { const a = R() * Math.PI * 2, e = (R() - 0.3) * 1.2; cuts.push({ n: new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize(), d: 0.55 + R() * 0.3 }); }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm(v.x * 0.9 + o, v.z * 0.9 + v.y * 0.7, 3);
    v.multiplyScalar(0.75 + n * 0.55);
    // cleave with a few planes: broken faces and edges instead of an egg
    for (const c of cuts) { const k = v.dot(c.n) - c.d * r; if (k > 0) v.addScaledVector(c.n, -k * 0.92); }
    v.y *= flat; if (v.y < -r * 0.15) v.y = -r * 0.15 + (v.y + r * 0.15) * 0.2;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// big cloudy alpha texture (for mist)
export function cloudTex(seed = 1, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  const img = x.createImageData(size, size), R = rng(seed);
  const o = R() * 50;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = i / size, v = j / size;
    const edge = Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 4);
    const n = fbm(u * 5 + o, v * 5, 5);
    const a = Math.max(0, n - 0.35) * 2.2 * edge;
    const k = (j * size + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.min(255, a * 255);
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.needsUpdate = true; return t;
}
